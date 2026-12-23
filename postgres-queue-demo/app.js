(function () {
  if (typeof document === 'undefined') return;
  const Q = window.PostgresQueue;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let state = Q.createState({
    trafficControl: false,
    analyticsConcurrency: 3,
    analyticsDuration: 8,
    jobRate: 6,
    naptime: 4,
  });
  let playing = false;
  let timer = null;
  let selected = null;

  const heapEl = document.getElementById('heap');
  const leafEl = document.getElementById('leaf');
  const spark = document.getElementById('spark');
  const sctx = spark.getContext('2d');

  function fmt(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  function renderHeap(pic) {
    const scanIds = {};
    (pic.scan.visited || []).forEach(function (e) { scanIds[e.id] = true; });
    const maxSlot = Math.min(63, pic.tuples.reduce(function (m, t) { return Math.max(m, t.slot); }, 7));
    const cells = [];
    for (let slot = 0; slot <= maxSlot; slot++) {
      const tuple = pic.tuples.find(function (t) { return t.slot === slot; });
      if (!tuple) {
        cells.push('<button type="button" class="cell" data-slot="' + slot + '" disabled><small>' +
          '(' + Math.floor(slot / Q.PAGE_SIZE) + ',' + ((slot % Q.PAGE_SIZE) + 1) + ')</small><b>—</b></button>');
        continue;
      }
      const kind = Q.classify(tuple, pic.counts.horizon);
      const cls = ['cell', kind];
      if (tuple.lockedBy) cls.push('locked');
      if (scanIds[tuple.id]) cls.push('scanned');
      cells.push('<button type="button" class="' + cls.join(' ') + '" data-slot="' + slot +
        '" role="listitem"><small>' + tuple.ctid + '</small><b>#' + tuple.id +
        '</b><small>xmax ' + tuple.xmax + '</small></button>');
    }
    if (pic.tuples.length > 64) {
      cells.push('<p class="fine">+' + (pic.tuples.length - 64) + ' more tuples on later pages</p>');
    }
    heapEl.innerHTML = cells.join('');
  }

  function renderLeaf(pic) {
    const foundId = pic.scan.found ? pic.scan.found.id : null;
    const walked = {};
    (pic.scan.visited || []).forEach(function (e) { walked[e.id] = true; });
    const shown = pic.leaf.slice(0, 48);
    leafEl.innerHTML = shown.map(function (e) {
      const cls = ['ptr'];
      if (e.dead) cls.push('dead');
      else cls.push('live');
      if (walked[e.id]) cls.push('walk');
      if (e.id === foundId) cls.push('hit');
      return '<span class="' + cls.join(' ') + '">' + e.ctid + '</span>';
    }).join('') + (pic.leaf.length > 48 ? '<span class="ptr">+' + (pic.leaf.length - 48) + '</span>' : '');
    const dead = pic.scan.deadStepped;
    const hit = pic.scan.found ? 'live job ' + pic.scan.found.id : 'no live pending job';
    document.getElementById('scan-note').textContent =
      'Index scan stepped over ' + dead + ' dead leaf pointer' + (dead === 1 ? '' : 's') +
      ' before ' + hit + '.';
  }

  function renderInspect() {
    const body = document.getElementById('inspect-body');
    if (selected == null) return;
    const row = Q.inspect(state, selected);
    if (!row) {
      body.textContent = 'That slot is empty.';
      return;
    }
    body.innerHTML = '<code>ctid</code> ' + row.ctid +
      ' · <code>xmin</code> ' + row.xmin +
      ' · <code>xmax</code> ' + row.xmax +
      ' · id ' + row.id +
      ' · ' + row.kind +
      (row.lockedBy ? ' · locked by worker ' + row.lockedBy : '') +
      ' · horizon ' + row.horizon;
  }

  function renderLanes(pic) {
    document.getElementById('workers').innerHTML = pic.workers.map(function (w) {
      const job = w.jobId ? 'job ' + w.jobId : 'idle';
      return '<li>Worker ' + w.id + ' · ' + w.phase + ' · ' + job + '</li>';
    }).join('');
    const active = pic.analytics.filter(function (q) { return q.active; });
    document.getElementById('analytics').innerHTML = (active.length ? active : [{ id: 0, xid: '—', started: 0 }]).map(function (q) {
      if (!q.xid || q.xid === '—') return '<li>No analytics query running</li>';
      const left = Math.max(0, q.duration - (pic.t - q.started));
      return '<li>Query xid ' + q.xid + ' · ' + left.toFixed(1) + ' s left</li>';
    }).join('');
    document.getElementById('retry-note').textContent = pic.retrying
      ? pic.retrying + ' analytics quer' + (pic.retrying === 1 ? 'y' : 'ies') + ' retrying. Effective concurrency ' + pic.effectiveConcurrency + '.'
      : 'Effective concurrency ' + pic.effectiveConcurrency + '. Completed ' + pic.analyticsDone + '.';
    const vac = pic.lastVacuum;
    let vacText = 'Sleeping. Next nap in ' + pic.napLeft.toFixed(1) + ' s.';
    if (vac) {
      vacText = (vac.manual ? 'Manual VACUUM' : 'Autovacuum') + ' reclaimed ' + vac.reclaimed +
        ' at horizon ' + vac.horizon + '. Pinned left: ' + vac.pinnedLeft + '. ' + vacText;
    }
    document.getElementById('vac-note').textContent = vacText;
  }

  function drawSpark(pic) {
    const w = spark.width;
    const h = spark.height;
    sctx.clearRect(0, 0, w, h);
    sctx.fillStyle = '#173044';
    sctx.fillRect(0, 0, w, h);
    const hist = pic.history;
    if (hist.length < 2) return;
    function line(key, color, max) {
      sctx.beginPath();
      hist.forEach(function (p, i) {
        const x = (i / (hist.length - 1)) * (w - 16) + 8;
        const y = h - 10 - (Math.min(p[key], max) / max) * (h - 20);
        if (i === 0) sctx.moveTo(x, y);
        else sctx.lineTo(x, y);
      });
      sctx.strokeStyle = color;
      sctx.lineWidth = 2;
      sctx.stroke();
    }
    const maxBack = Math.max(8, ...hist.map(function (p) { return p.backlog; }));
    const maxLock = Math.max(20, ...hist.map(function (p) { return p.lockMs; }));
    const maxDead = Math.max(8, ...hist.map(function (p) { return p.dead; }));
    line('backlog', '#7dcea0', maxBack);
    line('lockMs', '#f0b429', maxLock);
    line('dead', '#ff8a7a', maxDead);
    sctx.fillStyle = 'rgba(231,243,251,0.7)';
    sctx.font = '11px Segoe UI, sans-serif';
    sctx.fillText('backlog', 10, 14);
    sctx.fillStyle = '#f0b429';
    sctx.fillText('lock', 70, 14);
    sctx.fillStyle = '#ff8a7a';
    sctx.fillText('dead', 104, 14);
  }

  function render() {
    const pic = Q.picture(state);
    renderHeap(pic);
    renderLeaf(pic);
    renderInspect();
    renderLanes(pic);
    drawSpark(pic);
    document.getElementById('m-backlog').textContent = fmt(pic.counts.pending);
    document.getElementById('m-lock').textContent = pic.lockMs.toFixed(1) + ' ms';
    document.getElementById('m-dead').textContent = fmt(pic.counts.dead);
    document.getElementById('m-xid').textContent = pic.counts.horizon + ' / ' + pic.counts.xid;
    document.getElementById('dead-split').textContent =
      pic.counts.pinned + ' pinned · ' + pic.counts.reclaimable + ' reclaimable · ' +
      pic.counts.live + ' live';
    document.getElementById('horizon-label').textContent =
      'oldest active XID ' + pic.counts.horizon + ' · current XID ' + pic.counts.xid;
    const pinned = pic.counts.horizon <= pic.counts.xid && pic.analytics.some(function (q) { return q.active; });
    document.getElementById('heap-status').textContent = pinned
      ? 'Horizon pinned at ' + pic.counts.horizon + '. Dead tuples with xmax ≥ that XID stay.'
      : 'No analytics snapshot holds the horizon. Vacuum can reclaim dead tuples.';
    document.getElementById('lane-status').textContent =
      (state.cfg.trafficControl ? 'Traffic Control on. ' : 'Traffic Control off. ') +
      'Toy time ' + pic.t.toFixed(1) + ' s.';
    document.getElementById('log').innerHTML = pic.log.slice().reverse().map(function (e) {
      return '<li>' + e.t.toFixed(1) + ' · ' + e.line + '</li>';
    }).join('');
  }

  function tick() {
    Q.step(state, 0.2);
    render();
  }

  function setPlaying(on) {
    playing = on;
    document.getElementById('play').setAttribute('aria-pressed', on ? 'true' : 'false');
    document.getElementById('play').textContent = on ? 'Pause' : 'Play';
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (on) timer = setInterval(tick, reduce ? 400 : 200);
  }

  document.getElementById('play').addEventListener('click', function () {
    setPlaying(!playing);
  });
  document.getElementById('step').addEventListener('click', function () {
    Q.step(state, 0.4);
    render();
  });
  document.getElementById('vacuum').addEventListener('click', function () {
    Q.vacuum(state, true);
    render();
  });
  document.getElementById('reset').addEventListener('click', function () {
    setPlaying(false);
    selected = null;
    state = Q.createState({
      trafficControl: document.getElementById('traffic').checked,
      analyticsConcurrency: currentConc(),
      analyticsDuration: Number(document.getElementById('dur').value),
      jobRate: Number(document.getElementById('rate').value),
      naptime: Number(document.getElementById('nap').value),
    });
    render();
  });

  function currentConc() {
    const pressed = document.querySelector('[data-conc][aria-pressed="true"]');
    return pressed ? Number(pressed.getAttribute('data-conc')) : 3;
  }

  document.getElementById('traffic').addEventListener('change', function (e) {
    Q.setConfig(state, { trafficControl: e.target.checked });
    render();
  });

  document.querySelectorAll('[data-conc]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('[data-conc]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      Q.setConfig(state, { analyticsConcurrency: Number(btn.getAttribute('data-conc')) });
      render();
    });
  });

  document.getElementById('dur').addEventListener('input', function (e) {
    document.getElementById('dur-out').textContent = e.target.value;
    Q.setConfig(state, { analyticsDuration: Number(e.target.value) });
  });
  document.getElementById('rate').addEventListener('input', function (e) {
    document.getElementById('rate-out').textContent = e.target.value;
    Q.setConfig(state, { jobRate: Number(e.target.value) });
  });
  document.getElementById('nap').addEventListener('input', function (e) {
    document.getElementById('nap-out').textContent = e.target.value;
    Q.setConfig(state, { naptime: Number(e.target.value) });
  });

  heapEl.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-slot]');
    if (!btn || btn.disabled) return;
    selected = Number(btn.getAttribute('data-slot'));
    renderInspect();
  });

  render();
})();
