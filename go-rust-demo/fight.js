// A toy of the comparison in PlanetScale's "Go vs Rust: What happens under the hood".
// Laravel rates, cold-build times, the sub-millisecond freeze, the two-minute
// collection, GOGC, and the stack sizes are the article's. Assist stalls, the
// cache-scan spike, queueing, and the service curve are simulated.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.GoRust = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STEP_MS = 50;
  const QUEUE_SEC = 1;
  const BASE_LIVE = 48 * 1000 * 1000;
  const CACHE_LIVE = 480 * 1000 * 1000;
  const RUST_FRAG = 1.02;
  const ASSIST_BYTES_PER_SEC = 80 * 1000 * 1000;
  const FORCED_MS = 120000;
  const SAMPLE_CAP = 500;
  const HIST_EDGES = [2, 5, 10, 25, 50, 100, 250];

  const ARTICLE = {
    laravelRps: { php: 97, go: 1294, rust: 1774 },
    coldBuildSec: { go: 64, rust: 181 },
    coldBuildWords: '3x',
    anthropic: { from: 'python', to: 'rust', cpuDrop: 0.70, memoryDrop: 0.80 },
    gogcDefault: 100,
    forcedEveryMs: FORCED_MS,
    goroutineStackKb: 2,
    rustOsThreadStackMb: 2,
    osThreadMbRange: [1, 8],
    tokioBytes: 'a few hundred',
    stwUnderMs: 1,
    names: { go: ['Neki', 'Vitess'], rust: ['TIN', 'Lead'] },
  };

  const PAUSE = {
    stw: { ms: 0.6, source: 'under-1ms' },
    timer: { ms: 0.6, source: 'under-1ms' },
    assist: { ms: 18, source: 'simulated' },
    spike: { ms: 28, source: 'simulated' },
  };

  const COMPILE = {
    leaves: {
      rust: { ok: false, error: 'E0515', detail: 'cannot return reference to local variable `s`' },
      go: { ok: true, note: 'moved to heap: s' },
    },
    twoWriters: {
      rust: { ok: false, error: 'E0499', detail: 'cannot borrow `user.age` as mutable more than once at a time' },
      go: { ok: true, race: true, note: 'compiles; catch it with go test -race' },
    },
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function gcThreshold(live, gogc) {
    return live * (1 + gogc / 100);
  }

  function clock(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + 'm ' + (s < 10 ? '0' : '') + s + 's';
  }

  function buildPicture(mode) {
    if (mode === 'check') {
      return {
        measured: false,
        goSec: ARTICLE.coldBuildSec.go,
        rustSec: null,
        note: 'cargo check skips LLVM and finishes way faster. The article gives no time.',
      };
    }
    return {
      measured: true,
      goSec: ARTICLE.coldBuildSec.go,
      rustSec: ARTICLE.coldBuildSec.rust,
      goLabel: clock(ARTICLE.coldBuildSec.go),
      rustLabel: clock(ARTICLE.coldBuildSec.rust),
      words: ARTICLE.coldBuildWords,
    };
  }

  function stackFor(tasks) {
    const n = Math.max(0, tasks | 0);
    return {
      tasks: n,
      goBytes: n * ARTICLE.goroutineStackKb * 1000,
      goMb: n * ARTICLE.goroutineStackKb / 1000,
      rustOsBytes: n * ARTICLE.rustOsThreadStackMb * 1000 * 1000,
      rustOsGb: n * ARTICLE.rustOsThreadStackMb / 1000,
      tokioEach: ARTICLE.tokioBytes,
      tokioMbLow: n * 200 / 1e6,
      tokioMbHigh: n * 500 / 1e6,
      osThreadWarning: n >= 2000,
    };
  }

  function recommend(prefs) {
    const rust = [];
    const go = [];
    const p = prefs || {};
    if (p.strictP99) rust.push('strict p99 latency');
    if (p.tightRam) rust.push('tight RAM');
    if (p.heavyCpu) rust.push('heavy CPU work');
    if (p.embedC) rust.push('embedding in a C program such as Postgres');
    if (p.network) go.push('network services, APIs, CLIs, proxies');
    if (p.fastBuilds) go.push('fast builds');
    let pick = 'either';
    if (rust.length && go.length) pick = 'both';
    else if (rust.length) pick = 'rust';
    else if (go.length) pick = 'go';
    return { pick: pick, rust: rust, go: go };
  }

  function lane() {
    return {
      backlog: 0,
      served: 0,
      shed: 0,
      garbage: 0,
      heap: 0,
      live: 0,
      samples: [],
      gcCount: 0,
      sinceGcMs: 0,
      lastPauseMs: 0,
      lastPauseKind: null,
      peakHeap: 0,
      armTimer: false,
    };
  }

  function create(seed) {
    const live = BASE_LIVE;
    const state = {
      tMs: 0,
      rng: mulberry32(seed == null ? 1 : seed),
      seed: seed == null ? 1 : seed,
      go: lane(),
      rust: lane(),
      live: live,
      limit: gcThreshold(live, ARTICLE.gogcDefault),
      events: [],
    };
    state.go.heap = live;
    state.go.live = live;
    state.go.peakHeap = live;
    state.rust.heap = live * RUST_FRAG;
    state.rust.live = live;
    state.rust.peakHeap = state.rust.heap;
    return state;
  }

  function pushSample(row, ms) {
    row.samples.push(ms);
    if (row.samples.length > SAMPLE_CAP) row.samples.shift();
  }

  function admit(row, arrivals, capRps) {
    const dt = STEP_MS / 1000;
    const capacity = capRps * dt;
    const maxBacklog = capRps * QUEUE_SEC;
    let backlog = row.backlog + arrivals;
    const served = Math.min(backlog, capacity);
    backlog -= served;
    let shed = 0;
    if (backlog > maxBacklog) {
      shed = backlog - maxBacklog;
      backlog = maxBacklog;
    }
    row.backlog = backlog;
    row.served += served;
    row.shed += shed;
    const waitMs = capRps > 0 ? (row.backlog / capRps) * 1000 : 0;
    return { served: served, waitMs: waitMs };
  }

  function sample(row, served, waitMs, extraMs, rng) {
    if (served <= 0) return;
    const n = Math.max(1, Math.min(24, Math.ceil(served)));
    for (let i = 0; i < n; i++) {
      pushSample(row, 1.2 + rng() * 1.2 + waitMs + extraMs);
    }
  }

  function normalize(input) {
    const src = input || {};
    return {
      loadRps: clamp(Number(src.loadRps) || 0, 0, 2200),
      allocBytes: clamp(Number(src.allocBytes) || 0, 0, 2 * 1000 * 1000),
      gogc: clamp(Number(src.gogc) || ARTICLE.gogcDefault, 50, 400),
      cache: !!src.cache,
    };
  }

  function step(state, input) {
    const opts = normalize(input);
    const dt = STEP_MS / 1000;
    const arrivals = opts.loadRps * dt;
    const live = BASE_LIVE + (opts.cache ? CACHE_LIVE : 0);
    const limit = gcThreshold(live, opts.gogc);
    state.live = live;
    state.limit = limit;
    state.go.live = live;
    state.rust.live = live;

    const goTake = admit(state.go, arrivals, ARTICLE.laravelRps.go);
    const rustTake = admit(state.rust, arrivals, ARTICLE.laravelRps.rust);

    state.go.garbage += goTake.served * opts.allocBytes;
    state.go.sinceGcMs += STEP_MS;
    const heapBefore = live + state.go.garbage;
    if (heapBefore > state.go.peakHeap) state.go.peakHeap = heapBefore;

    const allocPerSec = dt > 0 ? (goTake.served / dt) * opts.allocBytes : 0;
    const timerDue = state.go.armTimer || state.go.sinceGcMs >= FORCED_MS;
    const heapFull = heapBefore >= limit;
    const fast = allocPerSec >= ASSIST_BYTES_PER_SEC;
    let kind = null;
    if (timerDue && opts.cache) kind = 'spike';
    else if (heapFull && fast) kind = 'assist';
    else if (timerDue) kind = 'timer';
    else if (heapFull) kind = 'stw';

    let pauseMs = 0;
    if (kind) {
      pauseMs = PAUSE[kind].ms;
      state.go.garbage = 0;
      state.go.sinceGcMs = 0;
      state.go.armTimer = false;
      state.go.gcCount += 1;
      state.go.lastPauseMs = pauseMs;
      state.go.lastPauseKind = kind;
      state.events.push({ tMs: state.tMs + STEP_MS, kind: kind, ms: pauseMs, source: PAUSE[kind].source });
      if (state.events.length > 40) state.events.shift();
    }

    state.go.heap = live + state.go.garbage;
    state.rust.heap = live * RUST_FRAG;
    if (state.rust.heap > state.rust.peakHeap) state.rust.peakHeap = state.rust.heap;

    sample(state.rust, rustTake.served, rustTake.waitMs, 0, state.rng);
    sample(state.go, goTake.served, goTake.waitMs, pauseMs, state.rng);
    state.tMs += STEP_MS;
    return state;
  }

  function advance(state, input, ms) {
    const steps = Math.max(0, Math.round((Number(ms) || 0) / STEP_MS));
    for (let i = 0; i < steps; i++) step(state, input);
    return state;
  }

  function armTimer(state) {
    state.go.armTimer = true;
    return state;
  }

  function percentile(samples, p) {
    if (!samples.length) return 0;
    const s = samples.slice().sort(function (a, b) { return a - b; });
    const rank = Math.ceil((p / 100) * s.length);
    const idx = Math.min(s.length - 1, Math.max(0, rank - 1));
    return s[idx];
  }

  function histogram(samples) {
    const buckets = HIST_EDGES.map(function (edge) { return { edge: edge, n: 0 }; });
    buckets.push({ edge: Infinity, n: 0 });
    samples.forEach(function (ms) {
      let i = 0;
      while (i < HIST_EDGES.length && ms >= HIST_EDGES[i]) i += 1;
      buckets[i].n += 1;
    });
    return buckets;
  }

  function rates(state) {
    const sec = state.tMs / 1000;
    if (!sec) return { go: 0, rust: 0, shedGo: 0, shedRust: 0 };
    return {
      go: state.go.served / sec,
      rust: state.rust.served / sec,
      shedGo: state.go.shed / sec,
      shedRust: state.rust.shed / sec,
    };
  }

  function summary(state) {
    const r = rates(state);
    return {
      tMs: state.tMs,
      live: state.live,
      limit: state.limit,
      go: {
        heap: state.go.heap,
        live: state.go.live,
        garbage: state.go.garbage,
        peakHeap: state.go.peakHeap,
        p50: percentile(state.go.samples, 50),
        p99: percentile(state.go.samples, 99),
        gc: state.go.gcCount,
        lastPauseMs: state.go.lastPauseMs,
        lastKind: state.go.lastPauseKind,
        rps: r.go,
        shed: r.shedGo,
        backlog: state.go.backlog,
      },
      rust: {
        heap: state.rust.heap,
        live: state.rust.live,
        peakHeap: state.rust.peakHeap,
        p50: percentile(state.rust.samples, 50),
        p99: percentile(state.rust.samples, 99),
        rps: r.rust,
        shed: r.shedRust,
        backlog: state.rust.backlog,
      },
    };
  }

  return {
    ARTICLE: ARTICLE,
    PAUSE: PAUSE,
    COMPILE: COMPILE,
    STEP_MS: STEP_MS,
    QUEUE_SEC: QUEUE_SEC,
    BASE_LIVE: BASE_LIVE,
    CACHE_LIVE: CACHE_LIVE,
    RUST_FRAG: RUST_FRAG,
    ASSIST_BYTES_PER_SEC: ASSIST_BYTES_PER_SEC,
    FORCED_MS: FORCED_MS,
    HIST_EDGES: HIST_EDGES,
    gcThreshold: gcThreshold,
    clock: clock,
    buildPicture: buildPicture,
    stackFor: stackFor,
    recommend: recommend,
    create: create,
    advance: advance,
    armTimer: armTimer,
    percentile: percentile,
    histogram: histogram,
    rates: rates,
    summary: summary,
  };
});
