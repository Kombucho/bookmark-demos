// A scaled toy of a Postgres jobs queue: MVCC heap tuples, a B-tree leaf
// on run_at, an MVCC horizon, and autovacuum. The 15-minute figures in
// ARTICLE are from Simeon Griggs, "Keeping a Postgres queue healthy"
// (PlanetScale, 10 April 2026). Heap sizes, lock times, and backlog on
// this page are simulated.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.PostgresQueue = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ARTICLE = {
    durationMin: 15,
    jobsPerSec: 800,
    analyticsSec: 120,
    analyticsWorkersOff: 3,
    analyticsWorkersOn: 1,
    analyticsRetryingOn: 2,
    analyticsCompletedOn: 15,
    disabled: {
      backlog: 155000,
      lock: '300ms+',
      deadEnd: 383000,
      analytics: '3 concurrent, overlapping',
      vacuum: 'Blocked (horizon always pinned)',
      outcome: 'Death spiral',
    },
    enabled: {
      backlog: 0,
      lock: '2ms',
      deadEnd: '0–23,000 cycling',
      analytics: '1 at a time, 2 retrying',
      vacuum: 'Normal (windows between queries)',
      outcome: 'Completely stable',
    },
    baselineLockMs: 2,
    skipLockedLockMs: [1.3, 3.0],
  };

  const PAGE_SIZE = 8;
  const WORKERS = 3;
  const HISTORY = 80;

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function defaults(opts) {
    const o = opts || {};
    return {
      trafficControl: !!o.trafficControl,
      analyticsConcurrency: o.analyticsConcurrency == null ? 3 : o.analyticsConcurrency,
      analyticsDuration: o.analyticsDuration == null ? 8 : o.analyticsDuration,
      jobRate: o.jobRate == null ? 6 : o.jobRate,
      naptime: o.naptime == null ? 4 : o.naptime,
    };
  }

  function createState(opts) {
    const cfg = defaults(opts);
    const state = {
      t: 0,
      xid: 1000,
      nextId: 1,
      nextSlot: 0,
      cfg: cfg,
      tuples: [],
      workers: [],
      analytics: [],
      retrying: 0,
      analyticsDone: 0,
      nextAnalyticsAt: 0,
      overlapAnchor: 0,
      producerAcc: 0,
      napAcc: 0,
      lastVacuum: null,
      vacuumFlash: 0,
      scan: null,
      lockMs: ARTICLE.baselineLockMs,
      history: [],
      playing: false,
      log: [],
    };
    for (let i = 0; i < WORKERS; i++) {
      state.workers.push({ id: i + 1, jobId: null, until: 0, phase: 'idle' });
    }
    spawnAnalytics(state);
    seed(state);
    snapshot(state);
    return state;
  }

  function seed(state) {
    for (let i = 0; i < 6; i++) enqueue(state);
    for (let i = 0; i < 4; i++) {
      const job = claim(state, 1);
      if (job) finish(state, job, 1);
    }
  }

  function ctidOf(slot) {
    return '(' + Math.floor(slot / PAGE_SIZE) + ',' + ((slot % PAGE_SIZE) + 1) + ')';
  }

  function allocSlot(state) {
    const used = {};
    state.tuples.forEach(function (t) { used[t.slot] = true; });
    let slot = 0;
    while (used[slot]) slot++;
    return slot;
  }

  function nextXid(state) {
    state.xid += 1;
    return state.xid;
  }

  function enqueue(state) {
    const xmin = nextXid(state);
    const slot = allocSlot(state);
    const tuple = {
      slot: slot,
      ctid: ctidOf(slot),
      xmin: xmin,
      xmax: 0,
      id: state.nextId++,
      status: 'pending',
      runAt: state.t + (state.nextId % 7) * 0.01,
      lockedBy: 0,
    };
    state.tuples.push(tuple);
    return tuple;
  }

  function livePending(state) {
    return state.tuples.filter(function (t) {
      return t.xmax === 0 && t.status === 'pending';
    });
  }

  function deadTuples(state) {
    return state.tuples.filter(function (t) { return t.xmax > 0; });
  }

  function horizonOf(state) {
    const active = state.analytics.filter(function (q) { return q.active; });
    if (!active.length) {
      state.overlapAnchor = 0;
      return state.xid + 1;
    }
    if (effectiveConcurrency(state) > 1) {
      if (!state.overlapAnchor) {
        state.overlapAnchor = active.reduce(function (m, q) { return Math.min(m, q.xid); }, active[0].xid);
      }
      return state.overlapAnchor;
    }
    state.overlapAnchor = 0;
    let h = state.xid + 1;
    active.forEach(function (q) {
      if (q.xid < h) h = q.xid;
    });
    return h;
  }

  function classify(tuple, horizon) {
    if (tuple.xmax === 0) return 'live';
    if (tuple.xmax < horizon) return 'reclaimable';
    return 'pinned';
  }

  function counts(state) {
    const horizon = horizonOf(state);
    let live = 0;
    let reclaimable = 0;
    let pinned = 0;
    let pending = 0;
    state.tuples.forEach(function (t) {
      const kind = classify(t, horizon);
      if (kind === 'live') {
        live++;
        if (t.status === 'pending') pending++;
      } else if (kind === 'reclaimable') reclaimable++;
      else pinned++;
    });
    return {
      live: live,
      pending: pending,
      reclaimable: reclaimable,
      pinned: pinned,
      dead: reclaimable + pinned,
      horizon: horizon,
      xid: state.xid,
    };
  }

  function leaf(state) {
    return state.tuples.slice().sort(function (a, b) {
      if (a.runAt !== b.runAt) return a.runAt - b.runAt;
      return a.id - b.id;
    }).map(function (t) {
      return {
        id: t.id,
        ctid: t.ctid,
        runAt: t.runAt,
        xmax: t.xmax,
        live: t.xmax === 0 && t.status === 'pending' && !t.lockedBy,
        locked: !!t.lockedBy,
        dead: t.xmax > 0,
      };
    });
  }

  function scanIndex(state) {
    const entries = leaf(state);
    const visited = [];
    let found = null;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      visited.push(e);
      if (e.dead || e.locked) continue;
      if (e.live) {
        found = e;
        break;
      }
    }
    const deadStepped = visited.filter(function (e) { return e.dead; }).length;
    return {
      visited: visited,
      found: found,
      deadStepped: deadStepped,
      steps: visited.length,
    };
  }

  function lockTime(state) {
    const scan = scanIndex(state);
    const dead = counts(state).dead;
    const ms = ARTICLE.baselineLockMs + scan.deadStepped * 0.35 + dead * 2.35;
    return Math.round(ms * 10) / 10;
  }

  function effectiveConcurrency(state) {
    const want = state.cfg.analyticsConcurrency | 0;
    if (want <= 0) return 0;
    if (state.cfg.trafficControl) return 1;
    return want;
  }

  function spawnAnalytics(state) {
    const cap = effectiveConcurrency(state);
    const want = state.cfg.analyticsConcurrency | 0;
    const active = state.analytics.filter(function (q) { return q.active; }).length;
    if (cap <= 0) {
      state.retrying = 0;
      return;
    }
    const overlapping = cap > 1;
    const gap = overlapping ? 0 : Math.max(0.8, state.cfg.analyticsDuration * 0.18);
    function startOne() {
      const xid = nextXid(state);
      state.analytics.push({
        id: state.analyticsDone + state.analytics.length + 1,
        xid: xid,
        started: state.t,
        duration: state.cfg.analyticsDuration,
        active: true,
      });
      pushLog(state, 'analytics xid ' + xid + ' started');
    }
    if (overlapping) {
      let n = state.analytics.filter(function (q) { return q.active; }).length;
      while (n < cap) {
        startOne();
        n++;
      }
      state.nextAnalyticsAt = state.t;
    } else if (active < cap && state.t + 1e-9 >= state.nextAnalyticsAt) {
      startOne();
      state.nextAnalyticsAt = state.t + state.cfg.analyticsDuration + gap;
    }
    const nowActive = state.analytics.filter(function (q) { return q.active; }).length;
    state.retrying = Math.max(0, want - nowActive);
  }

  function tickAnalytics(state, dt) {
    state.analytics.forEach(function (q) {
      if (!q.active) return;
      if (state.t - q.started >= q.duration) {
        q.active = false;
        state.analyticsDone += 1;
        pushLog(state, 'analytics xid ' + q.xid + ' finished');
      }
    });
    state.analytics = state.analytics.filter(function (q) {
      return q.active || state.t - (q.started + q.duration) < 1.2;
    });
    spawnAnalytics(state);
  }

  function claim(state, workerId) {
    const scan = scanIndex(state);
    state.scan = scan;
    state.lockMs = lockTime(state);
    if (!scan.found) return null;
    const tuple = state.tuples.find(function (t) { return t.id === scan.found.id; });
    if (!tuple || tuple.xmax !== 0 || tuple.lockedBy) return null;
    tuple.lockedBy = workerId;
    tuple.status = 'running';
    return tuple;
  }

  function finish(state, tuple, workerId) {
    if (!tuple) return;
    tuple.xmax = nextXid(state);
    tuple.status = 'dead';
    tuple.lockedBy = 0;
    pushLog(state, 'worker ' + workerId + ' deleted job ' + tuple.id + ' xmax ' + tuple.xmax);
  }

  function tickWorkers(state, dt) {
    const work = 0.08 + state.lockMs / 250;
    state.workers.forEach(function (w) {
      if (w.phase === 'work' && state.t >= w.until) {
        const tuple = state.tuples.find(function (t) { return t.id === w.jobId; });
        finish(state, tuple, w.id);
        w.jobId = null;
        w.xid = 0;
        w.phase = 'idle';
      }
      if (w.phase === 'idle') {
        const tuple = claim(state, w.id);
        if (tuple) {
          w.jobId = tuple.id;
          w.phase = 'work';
          w.until = state.t + work;
        }
        w.xid = 0;
      }
    });
  }

  function produce(state, dt) {
    state.producerAcc += state.cfg.jobRate * dt;
    while (state.producerAcc >= 1) {
      enqueue(state);
      state.producerAcc -= 1;
    }
  }

  function vacuum(state, manual) {
    const horizon = horizonOf(state);
    const before = counts(state);
    const keep = [];
    let reclaimed = 0;
    state.tuples.forEach(function (t) {
      if (t.xmax > 0 && t.xmax < horizon) reclaimed++;
      else keep.push(t);
    });
    state.tuples = keep;
    const after = counts(state);
    state.lastVacuum = {
      t: state.t,
      manual: !!manual,
      horizon: horizon,
      reclaimed: reclaimed,
      pinnedLeft: after.pinned,
      reclaimableLeft: after.reclaimable,
      beforeDead: before.dead,
    };
    state.vacuumFlash = 0.8;
    const who = manual ? 'VACUUM' : 'autovacuum';
    if (reclaimed === 0) {
      pushLog(state, who + ' reclaimed 0; horizon pinned at ' + horizon);
    } else {
      pushLog(state, who + ' reclaimed ' + reclaimed + ' dead tuples');
    }
    return state.lastVacuum;
  }

  function tickVacuum(state, dt) {
    state.napAcc += dt;
    if (state.vacuumFlash > 0) state.vacuumFlash = Math.max(0, state.vacuumFlash - dt);
    if (state.napAcc >= state.cfg.naptime) {
      state.napAcc = 0;
      vacuum(state, false);
    }
  }

  function pushLog(state, line) {
    state.log.push({ t: state.t, line: line });
    if (state.log.length > 24) state.log.shift();
  }

  function snapshot(state) {
    const c = counts(state);
    state.history.push({
      t: state.t,
      backlog: c.pending,
      lockMs: state.lockMs,
      dead: c.dead,
      pinned: c.pinned,
      reclaimable: c.reclaimable,
      horizon: c.horizon,
      xid: c.xid,
    });
    if (state.history.length > HISTORY) state.history.shift();
  }

  function step(state, dt) {
    const d = dt == null ? 0.2 : dt;
    state.t += d;
    produce(state, d);
    tickAnalytics(state, d);
    tickWorkers(state, d);
    tickVacuum(state, d);
    state.lockMs = lockTime(state);
    snapshot(state);
    return state;
  }

  function setConfig(state, patch) {
    Object.keys(patch).forEach(function (k) {
      state.cfg[k] = patch[k];
    });
    if (state.cfg.analyticsConcurrency < 0) state.cfg.analyticsConcurrency = 0;
    spawnAnalytics(state);
    return state;
  }

  function inspect(state, slot) {
    const tuple = state.tuples.find(function (t) { return t.slot === slot; });
    if (!tuple) return null;
    const horizon = horizonOf(state);
    return {
      ctid: tuple.ctid,
      xmin: tuple.xmin,
      xmax: tuple.xmax,
      id: tuple.id,
      status: tuple.status,
      runAt: tuple.runAt,
      lockedBy: tuple.lockedBy,
      kind: classify(tuple, horizon),
      horizon: horizon,
    };
  }

  function picture(state) {
    const c = counts(state);
    return {
      t: state.t,
      counts: c,
      lockMs: state.lockMs,
      scan: state.scan || scanIndex(state),
      leaf: leaf(state),
      tuples: state.tuples.slice().sort(function (a, b) { return a.slot - b.slot; }),
      workers: state.workers,
      analytics: state.analytics,
      retrying: state.retrying,
      analyticsDone: state.analyticsDone,
      lastVacuum: state.lastVacuum,
      vacuumFlash: state.vacuumFlash,
      history: state.history,
      log: state.log,
      napLeft: Math.max(0, state.cfg.naptime - state.napAcc),
      effectiveConcurrency: effectiveConcurrency(state),
      trafficControl: state.cfg.trafficControl,
    };
  }

  return {
    ARTICLE: ARTICLE,
    PAGE_SIZE: PAGE_SIZE,
    WORKERS: WORKERS,
    createState: createState,
    step: step,
    vacuum: vacuum,
    setConfig: setConfig,
    inspect: inspect,
    picture: picture,
    counts: counts,
    horizonOf: horizonOf,
    classify: classify,
    scanIndex: scanIndex,
    lockTime: lockTime,
    leaf: leaf,
    clamp: clamp,
  };
});
