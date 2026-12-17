(function () {
  if (typeof document === 'undefined') return;
  const G = window.GoRust;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const load = document.getElementById('load');
  const alloc = document.getElementById('alloc');
  const gogc = document.getElementById('gogc');
  const cache = document.getElementById('cache');
  const speed = document.getElementById('speed');
  const playBtn = document.getElementById('play');
  const canvas = document.getElementById('mem');

  let state = null;
  let points = [];
  let prevGc = 0;
  let timer = null;
  let playing = false;
  let seed = 1;

  function opts() {
    return {
      loadRps: Number(load.value),
      allocBytes: Number(alloc.value) * 1000,
      gogc: Number(gogc.value),
      cache: cache.checked,
    };
  }

  function mb(n) {
    if (n >= 1000 * 1000 * 1000) return (n / 1e9).toFixed(2) + ' GB';
    return (n / 1e6).toFixed(1) + ' MB';
  }

  function ms(n) {
    if (!n) return '0 ms';
    if (n >= 100) return Math.round(n) + ' ms';
    return n.toFixed(1) + ' ms';
  }

  function snap() {
    const view = G.summary(state);
    const fired = view.go.gc !== prevGc;
    prevGc = view.go.gc;
    points.push({
      go: view.go.heap,
      rust: view.rust.heap,
      limit: view.limit,
      kind: fired ? view.go.lastKind : null,
    });
    if (points.length > 180) points.shift();
    return view;
  }

  function preview() {
    stop();
    state = G.create(seed);
    points = [];
    prevGc = 0;
    for (let i = 0; i < 40; i++) {
      G.advance(state, opts(), 50);
      snap();
    }
    render();
  }

  function stop() {
    playing = false;
    if (timer) clearInterval(timer);
    timer = null;
    playBtn.textContent = reduce ? 'Play 1s' : 'Play';
    playBtn.setAttribute('aria-pressed', 'false');
  }

  function tick() {
    const steps = Number(speed.value) || 1;
    let view = null;
    for (let i = 0; i < steps; i++) {
      G.advance(state, opts(), 50);
      view = snap();
    }
    render(view);
  }

  function play() {
    if (reduce) {
      G.advance(state, opts(), 1000);
      for (let i = 0; i < 20; i++) snap();
      render();
      return;
    }
    if (playing) {
      stop();
      return;
    }
    playing = true;
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
    timer = setInterval(tick, 50);
  }

  function mountHist(id) {
    const host = document.getElementById(id);
    const edges = G.HIST_EDGES.concat([Infinity]);
    let prev = 0;
    edges.forEach(function (edge) {
      const col = document.createElement('span');
      const bar = document.createElement('i');
      const label = document.createElement('b');
      label.textContent = edge === Infinity ? '≥' + prev : '<' + edge;
      col.append(bar, label);
      host.appendChild(col);
      prev = edge === Infinity ? prev : edge;
    });
  }

  function paintHist(id, samples) {
    const buckets = G.histogram(samples);
    const max = buckets.reduce(function (m, bucket) { return Math.max(m, bucket.n); }, 1);
    const cols = document.getElementById(id).children;
    buckets.forEach(function (bucket, i) {
      const bar = cols[i].querySelector('i');
      bar.style.height = Math.max(2, (bucket.n / max) * 72) + 'px';
      cols[i].title = bucket.n + ' samples';
    });
  }

  function pauseCopy(view) {
    const kind = view.go.lastKind;
    if (!kind) return 'No collection in this window yet. The heap is still climbing, or the load is idle.';
    if (kind === 'stw' || kind === 'timer') {
      const why = kind === 'timer'
        ? 'Safety collection. The heap had not doubled. The article’s two-minute cadence, drawn under 1 ms.'
        : 'Heap reached the GOGC limit. Freeze drawn under 1 ms, inside the article’s usual bound.';
      return ms(view.go.lastPauseMs) + ' · ' + why + ' 0.6 ms is a stand-in, not a measured pause.';
    }
    if (kind === 'assist') {
      return ms(view.go.lastPauseMs) + ' · Simulated assist. The article says a fast allocator makes Go pause its own code to help mark, and does not time that pause.';
    }
    return ms(view.go.lastPauseMs) + ' · Simulated spike on the two-minute scan of a large pointer cache. Discord’s cadence is the article’s. This height is not.';
  }

  function saturation(loadRps) {
    if (loadRps > G.ARTICLE.laravelRps.rust) {
      return 'Both lanes are past the Laravel ceilings. Rust still accepts more than Go. Those ceilings are one benchmark.';
    }
    if (loadRps > G.ARTICLE.laravelRps.go) {
      return 'Go is at 1,294 rps and shedding. Rust is still inside 1,774. The ceilings are the Laravel Cloud numbers.';
    }
    if (loadRps > G.ARTICLE.laravelRps.php) {
      return 'Above the article’s PHP mark of 97 rps. Both compiled lanes still have room at these ceilings.';
    }
    return 'Under every mark in the article, including PHP at 97 rps.';
  }

  function draw() {
    const cssW = canvas.clientWidth || 640;
    const cssH = canvas.clientHeight || 220;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    if (!points.length) return;
    let max = 1;
    points.forEach(function (p) { max = Math.max(max, p.go, p.rust, p.limit); });
    max *= 1.08;
    function x(i) { return (i / Math.max(1, points.length - 1)) * (cssW - 8) + 4; }
    function y(v) { return cssH - 10 - (v / max) * (cssH - 24); }
    ctx.strokeStyle = 'rgba(243,234,219,0.35)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    points.forEach(function (p, i) {
      if (i) ctx.lineTo(x(i), y(p.limit));
      else ctx.moveTo(x(i), y(p.limit));
    });
    ctx.stroke();
    ctx.setLineDash([]);
    function stroke(key, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      points.forEach(function (p, i) {
        if (i) ctx.lineTo(x(i), y(p[key]));
        else ctx.moveTo(x(i), y(p[key]));
      });
      ctx.stroke();
    }
    stroke('rust', '#e07048');
    stroke('go', '#3dbeb4');
    points.forEach(function (p, i) {
      if (!p.kind) return;
      ctx.fillStyle = p.kind === 'spike' || p.kind === 'assist' ? '#e2b657' : 'rgba(243,234,219,0.85)';
      ctx.fillRect(x(i), 8, 2, cssH - 16);
    });
  }

  function render(existing) {
    const view = existing || G.summary(state);
    document.getElementById('load-out').textContent = load.value;
    document.getElementById('alloc-out').textContent = alloc.value + ' KB';
    document.getElementById('gogc-out').textContent = gogc.value;
    const perSec = Number(load.value) * Number(alloc.value) * 1000;
    const allocNote = (perSec / 1e6).toFixed(1) + ' MB/s if every request is accepted';
    document.getElementById('alloc-note').textContent = perSec >= G.ASSIST_BYTES_PER_SEC
      ? allocNote + '. Past the simulated 80 MB/s assist line.'
      : allocNote + '. Under the simulated 80 MB/s assist line. GOGC limit is ' + (1 + Number(gogc.value) / 100).toFixed(1) + '× live.';
    document.getElementById('sat').textContent = saturation(Number(load.value));
    document.getElementById('clock').textContent = 'Service clock ' + (view.tMs / 1000).toFixed(1) + 's · live ' + mb(view.live) + ' · limit ' + mb(view.limit);
    document.getElementById('go-pause').textContent = pauseCopy(view);
    document.getElementById('go-p50').textContent = ms(view.go.p50);
    document.getElementById('go-p99').textContent = ms(view.go.p99);
    document.getElementById('rust-p50').textContent = ms(view.rust.p50);
    document.getElementById('rust-p99').textContent = ms(view.rust.p99);
    document.getElementById('go-rps').textContent = Math.round(view.go.rps) + ' rps';
    document.getElementById('rust-rps').textContent = Math.round(view.rust.rps) + ' rps';
    document.getElementById('go-heap').textContent = mb(view.go.heap);
    document.getElementById('rust-heap').textContent = mb(view.rust.heap);
    document.getElementById('go-gc').textContent = String(view.go.gc);
    paintHist('hist-go', state.go.samples);
    paintHist('hist-rust', state.rust.samples);
    draw();
    paintStacks();
    paintBuild();
    paintPick();
  }

  function paintStacks() {
    const n = G.stackFor(Number(document.getElementById('tasks').value));
    document.getElementById('tasks-out').textContent = String(n.tasks);
    const host = document.getElementById('stacks');
    host.textContent = '';
    const cards = [
      ['Goroutines', n.goMb >= 1 ? n.goMb.toFixed(1) + ' MB' : Math.round(n.goBytes / 1000) + ' KB', '2 KB each, from the article. Decimal MB.'],
      ['Rust OS threads', n.rustOsGb.toFixed(1) + ' GB', '2 MB each. At 10,000 that is the article’s 20 GB of virtual stack.'],
      ['Tokio tasks', n.tokioMbLow.toFixed(1) + '–' + n.tokioMbHigh.toFixed(1) + ' MB', 'A few hundred bytes each. The band is 200–500, a reading, not a published size.'],
    ];
    cards.forEach(function (card) {
      const article = document.createElement('article');
      const title = document.createElement('p');
      title.textContent = card[0];
      const strong = document.createElement('strong');
      strong.textContent = card[1];
      const copy = document.createElement('p');
      copy.textContent = card[2];
      article.append(title, strong, copy);
      host.appendChild(article);
    });
    const warn = document.getElementById('stack-warn');
    warn.hidden = !n.osThreadWarning;
    warn.textContent = n.osThreadWarning
      ? 'That many OS threads is the case the article says you will not get. The process hits the thread limit first.'
      : '';
  }

  function showCompile(which) {
    const row = G.COMPILE[which];
    const host = document.getElementById('compile-out');
    host.textContent = '';
    [['Rust', 'rust', row.rust], ['Go', 'go', row.go]].forEach(function (pair) {
      const article = document.createElement('article');
      article.className = pair[1];
      const h = document.createElement('h3');
      h.textContent = pair[0];
      const p = document.createElement('p');
      const item = pair[2];
      p.textContent = item.ok
        ? item.note
        : item.error + ' — ' + item.detail;
      article.append(h, p);
      host.appendChild(article);
    });
  }

  function paintBuild() {
    const mode = document.getElementById('check').checked ? 'check' : 'cold';
    const picture = G.buildPicture(mode);
    const host = document.getElementById('builds');
    host.textContent = '';
    const max = G.ARTICLE.coldBuildSec.rust;
    const rows = [
      ['Go', picture.goLabel || G.clock(picture.goSec), picture.goSec / max, false, 'article'],
      ['Rust', mode === 'check' ? 'way faster, no time given' : picture.rustLabel, mode === 'check' ? 0.18 : picture.rustSec / max, mode === 'check', mode === 'check' ? 'not a measurement' : 'article'],
    ];
    rows.forEach(function (row) {
      const line = document.createElement('div');
      line.className = 'build ' + (row[0] === 'Go' ? 'go' : 'rust') + (row[3] ? ' unmeasured' : '');
      const name = document.createElement('span');
      name.textContent = row[0];
      const track = document.createElement('span');
      const bar = document.createElement('b');
      bar.style.width = Math.max(8, row[2] * 100) + '%';
      track.appendChild(bar);
      const label = document.createElement('span');
      label.textContent = row[1] + ' · ' + row[4];
      line.append(name, track, label);
      host.appendChild(line);
    });
  }

  function paintPick() {
    const prefs = {};
    document.querySelectorAll('[data-pref]').forEach(function (box) {
      prefs[box.getAttribute('data-pref')] = box.checked;
    });
    const result = G.recommend(prefs);
    const names = { rust: 'Rust', go: 'Go', both: 'Both, which is what PlanetScale does', either: 'Either' };
    const why = result.rust.concat(result.go);
    document.getElementById('pick-out').textContent = names[result.pick] + (why.length ? ' — ' + why.join(', ') + '.' : ' — the article does not pick a winner from an empty list.');
  }

  mountHist('hist-go');
  mountHist('hist-rust');
  if (reduce) playBtn.textContent = 'Play 1s';

  ['load', 'alloc', 'gogc', 'cache'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', function () {
      if (!playing) preview();
      else render();
    });
  });
  document.getElementById('tasks').addEventListener('input', paintStacks);
  document.getElementById('check').addEventListener('change', paintBuild);
  document.querySelectorAll('[data-pref]').forEach(function (box) {
    box.addEventListener('change', paintPick);
  });
  playBtn.addEventListener('click', play);
  document.getElementById('step').addEventListener('click', function () {
    G.advance(state, opts(), 1000);
    for (let i = 0; i < 20; i++) snap();
    render();
  });
  document.getElementById('arm').addEventListener('click', function () {
    G.armTimer(state);
    G.advance(state, opts(), 50);
    snap();
    render();
  });
  document.getElementById('reset').addEventListener('click', function () {
    seed += 1;
    preview();
  });
  document.getElementById('try-leaves').addEventListener('click', function () { showCompile('leaves'); });
  document.getElementById('try-race').addEventListener('click', function () { showCompile('twoWriters'); });
  window.addEventListener('resize', draw);
  preview();
})();
