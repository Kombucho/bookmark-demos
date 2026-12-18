(function () {
  if (typeof document === 'undefined') return;
  const S = window.ScalingAgents;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const playBtn = document.getElementById('play');
  const stepBtn = document.getElementById('step');
  const resetBtn = document.getElementById('reset');
  const reseedBtn = document.getElementById('reseed');
  const seedInput = document.getElementById('seed');
  const coord = document.getElementById('coord');
  const open = document.getElementById('open');
  const speed = document.getElementById('speed');
  const mapCanvas = document.getElementById('map');
  const chartCanvas = document.getElementById('chart');
  const teamButtons = Array.prototype.slice.call(document.querySelectorAll('[data-team]'));

  const COLORS = { 1: '#1b1814', 10: '#1f6f6a', 100: '#a33b24', 50: '#8a5a12', 1000: '#2c4a7a' };
  const DRAW_CAP = 42;

  let team = 100;
  let map = null;
  let run = null;
  let cmp = null;
  let live = null;
  let playing = false;
  let timer = null;

  function formatInt(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function times(n) {
    if (!(n > 0) || !isFinite(n)) return '—';
    if (Math.abs(n - 1) < 0.05) return '1×';
    return (n >= 10 ? n.toFixed(1) : n.toFixed(2)) + '×';
  }

  function params() {
    return {
      seed: clampSeed(seedInput.value),
      openness: Number(open.value) / 100,
      coordination: Number(coord.value) / 100,
    };
  }

  function clampSeed(value) {
    const n = Math.round(Number(value));
    if (!n || n < 1) return 1;
    if (n > 999999) return 999999;
    return n;
  }

  function stop() {
    playing = false;
    if (timer) clearInterval(timer);
    timer = null;
    playBtn.textContent = reduce ? 'Run 8 ticks' : 'Run';
    playBtn.setAttribute('aria-pressed', 'false');
  }

  function rebuild() {
    stop();
    const p = params();
    seedInput.value = String(p.seed);
    document.getElementById('coord-out').textContent = String(coord.value);
    document.getElementById('open-out').textContent = String(open.value);
    map = S.buildMap(p.seed, p.openness);
    run = S.createRun(map);
    cmp = S.compare(map, p.coordination);
    live = S.race(map, p.coordination, team);
    paint();
  }

  function advance(steps) {
    const p = params();
    for (let i = 0; i < steps; i++) {
      if (run.done) break;
      S.step(run, map, team, p.coordination);
    }
    paint();
    if (run.done) stop();
  }

  function play() {
    if (reduce) {
      advance(8);
      return;
    }
    if (playing) {
      stop();
      return;
    }
    if (run.done) rebuild();
    playing = true;
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
    const every = 180;
    timer = setInterval(function () {
      advance(Number(speed.value) || 1);
    }, every);
  }

  function paint() {
    drawMap();
    drawChart();
    fillTable();
    const target = Math.max(1, Math.round(run.target));
    const score = Math.round(run.score);
    let line = 'Tick ' + run.tick + '. Score ' + score + ' / ' + target + '. ';
    line += run.finds + (run.finds === 1 ? ' find, ' : ' finds, ');
    line += run.dead.length + (run.dead.length === 1 ? ' dead end. ' : ' dead ends. ');
    if (run.tick === 0) {
      line = formatInt(team) + ' agents ready. Target ' + target + ', 70% of the quality on this map. ';
    } else if (run.lastWorked.length) {
      line += run.lastWorked.length + (run.lastWorked.length === 1 ? ' path' : ' paths') + ' this tick';
      if (run.lastIdle) line += ', ' + formatInt(run.lastIdle) + ' with nothing new';
      line += '. Compute +' + formatInt(run.lastSpend) + '. ';
    }
    if (run.done && run.score + 1e-9 >= run.target) {
      line += 'Target reached. A team of 1 reaches the same score later on the chart.';
    } else if (run.done) {
      line += 'The scope is used up.';
    }
    document.getElementById('status').textContent = line;
    const shown = Math.min(team, DRAW_CAP);
    let drawn = 'Toy paths. ' + map.nodes.length + ' nodes on this seed.';
    if (run.tick > 0 && team > shown) {
      drawn = formatInt(team) + ' agents. ' + shown + ' are drawn.';
    }
    document.getElementById('drawn').textContent = drawn;
    document.getElementById('fit').textContent = fitLine();
  }

  function fitLine() {
    if (cmp.lambda == null) return 'Not enough of a run to fit λ.';
    const lambda = Math.abs(cmp.lambda) < 0.005 ? 0 : cmp.lambda;
    const ten = S.speedupFactor(10, lambda);
    let line = 'Toy fit of T(N) = W / N^λ. λ = ' + lambda.toFixed(2) + '. ';
    line += 'A team 10× as large is about ' + ten.toFixed(2) + '× as fast in this fit. ';
    const coordination = Number(coord.value) / 100;
    if (lambda < 0.05) {
      line += 'The paths are in a line, so extra agents do not shorten the clock. ';
    } else if (coordination < 0.35) {
      line += 'With little sharing, agents repeat paths and the compute climbs. ';
    } else if (cmp.overhead100vs1 != null && cmp.overhead100vs1 < 3) {
      line += 'Shared finds keep the extra compute modest next to the speedup. ';
    } else {
      line += 'Part of the team has no new path, so the compute rises faster than the clock falls. ';
    }
    line += '100 vs 1 on this map: ' + times(cmp.speedup100vs1) + ' faster, ' + times(cmp.overhead100vs1) + ' the compute. ';
    line += '100 vs 10: ' + times(cmp.speedup100vs10) + ' faster, ' + times(cmp.overhead100vs10) + ' the compute.';
    return line;
  }

  function point(node, width, height) {
    const pad = 18;
    return {
      x: pad + node.x * (width - pad * 2),
      y: pad + node.y * (height - pad * 2),
    };
  }

  function drawMap() {
    const cssW = mapCanvas.clientWidth || 640;
    const cssH = mapCanvas.clientHeight || 440;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    mapCanvas.width = Math.floor(cssW * dpr);
    mapCanvas.height = Math.floor(cssH * dpr);
    const ctx = mapCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#17140f';
    ctx.fillRect(0, 0, cssW, cssH);

    const worked = { 0: true };
    run.worked.forEach(function (id) { worked[id] = true; });
    const frontier = {};
    run.frontier.forEach(function (id) { frontier[id] = true; });
    const dead = {};
    run.dead.forEach(function (id) { dead[id] = true; });

    const scope = point({ x: 0.145, y: 0.04 }, cssW, cssH);
    const scopeEnd = point({ x: 0.985, y: 0.97 }, cssW, cssH);
    ctx.strokeStyle = 'rgba(243,234,219,0.38)';
    ctx.setLineDash([4, 5]);
    ctx.strokeRect(scope.x, scope.y, scopeEnd.x - scope.x, scopeEnd.y - scope.y);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(243,234,219,0.55)';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('SCOPE', scope.x + 10, scope.y + 16);

    map.nodes.forEach(function (node) {
      if (node.parent == null) return;
      const parent = map.nodes[node.parent];
      const a = point(parent, cssW, cssH);
      const b = point(node, cssW, cssH);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (dead[node.id]) {
        ctx.strokeStyle = '#e07a64';
        ctx.lineWidth = 1.6;
      } else if (worked[node.id]) {
        ctx.strokeStyle = 'rgba(243,234,219,0.92)';
        ctx.lineWidth = 1.5;
      } else {
        ctx.strokeStyle = 'rgba(243,234,219,0.28)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 4]);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    });

    map.nodes.forEach(function (node) {
      const p = point(node, cssW, cssH);
      if (node.id === 0) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#f3eadb';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#e0b15a';
        ctx.stroke();
        ctx.fillStyle = '#f3eadb';
        ctx.font = '12px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('Researcher', p.x - 30, p.y - 14);
        return;
      }
      if (dead[node.id]) {
        ctx.strokeStyle = '#e07a64';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x - 4, p.y - 4);
        ctx.lineTo(p.x + 4, p.y + 4);
        ctx.moveTo(p.x + 4, p.y - 4);
        ctx.lineTo(p.x - 4, p.y + 4);
        ctx.stroke();
        return;
      }
      ctx.beginPath();
      if (node.kind === 'find' && worked[node.id]) {
        ctx.fillStyle = '#e0b15a';
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      if (worked[node.id]) {
        ctx.fillStyle = '#f3eadb';
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      if (frontier[node.id]) {
        ctx.strokeStyle = 'rgba(243,234,219,0.85)';
        ctx.lineWidth = 1;
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.stroke();
        return;
      }
      ctx.fillStyle = 'rgba(243,234,219,0.38)';
      ctx.arc(p.x, p.y, 1.7, 0, Math.PI * 2);
      ctx.fill();
    });

    const edges = run.lastWorked;
    const shown = Math.min(team, DRAW_CAP);
    for (let i = 0; i < shown && edges.length; i++) {
      const node = map.nodes[edges[i % edges.length]];
      const parent = map.nodes[node.parent];
      const slot = Math.floor(i / edges.length);
      const along = Math.max(0.28, 0.7 - slot * 0.14);
      const x = parent.x + (node.x - parent.x) * along;
      const y = parent.y + (node.y - parent.y) * along;
      const p = point({ x: x, y: y }, cssW, cssH);
      const dx = node.x - parent.x;
      const dy = node.y - parent.y;
      const len = Math.hypot(dx, dy) || 1;
      const side = slot % 2 === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.arc(p.x + (-dy / len) * side * 5, p.y + (dx / len) * side * 5, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#3dbeb4';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#e7fffb';
      ctx.stroke();
    }
  }

  function series() {
    const rows = cmp.runs.slice();
    if (S.COMPARE_SIZES.indexOf(team) === -1) rows.push(live);
    return rows;
  }

  function drawChart() {
    const cssW = chartCanvas.clientWidth || 640;
    const cssH = chartCanvas.clientHeight || 280;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    chartCanvas.width = Math.floor(cssW * dpr);
    chartCanvas.height = Math.floor(cssH * dpr);
    const ctx = chartCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, cssW, cssH);

    const rows = series();
    let maxT = 1;
    let maxC = 1;
    rows.forEach(function (row) {
      row.trace.forEach(function (pt) {
        maxT = Math.max(maxT, pt.tick);
        maxC = Math.max(maxC, pt.compute);
      });
    });
    maxT *= 1.08;
    maxC *= 1.12;
    const left = 48;
    const right = 16;
    const top = 16;
    const bottom = 32;
    function X(tick) { return left + (tick / maxT) * (cssW - left - right); }
    function Y(compute) { return cssH - bottom - (compute / maxC) * (cssH - top - bottom); }

    ctx.strokeStyle = '#e4d9c8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left, cssH - bottom);
    ctx.lineTo(cssW - right, cssH - bottom);
    ctx.stroke();
    ctx.fillStyle = '#5e574c';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('ticks', cssW - right - 28, cssH - 10);
    ctx.fillText('compute', 4, top + 4);

    rows.forEach(function (row) {
      const color = COLORS[row.teamSize] || '#1b1814';
      ctx.strokeStyle = color;
      ctx.lineWidth = row.teamSize === team ? 2.4 : 1.5;
      ctx.beginPath();
      row.trace.forEach(function (pt, i) {
        const x = X(pt.tick);
        const y = Y(pt.compute);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.stroke();
      const end = row.trace[row.trace.length - 1];
      ctx.beginPath();
      ctx.arc(X(end.tick), Y(end.compute), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.fillStyle = color;
      ctx.font = '12px "Segoe UI", system-ui, sans-serif';
      const label = formatInt(row.teamSize);
      const lx = Math.min(X(end.tick) + 8, cssW - 52);
      ctx.fillText(label, lx, Y(end.compute) - 6);
    });

    if (run.tick > 0) {
      ctx.beginPath();
      ctx.arc(X(run.tick), Y(run.compute), 6.5, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS[team] || '#1b1814';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function fillTable() {
    const body = document.getElementById('rows');
    body.replaceChildren();
    const one = cmp.runs[0];
    series().forEach(function (row) {
      const tr = document.createElement('tr');
      const cells = [
        formatInt(row.teamSize) + (row.teamSize === team ? ' · live' : ''),
        row.reached ? row.ticks + ' ticks' : row.ticks + ' ticks, short',
        formatInt(row.compute),
        times(row.ticks > 0 ? one.ticks / row.ticks : null),
        times(one.compute > 0 ? row.compute / one.compute : null),
      ];
      cells.forEach(function (text) {
        const td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }

  function selectTeam(next) {
    team = next;
    teamButtons.forEach(function (button) {
      const on = Number(button.getAttribute('data-team')) === team;
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const p = params();
    live = S.race(map, p.coordination, team);
    run = S.createRun(map);
    stop();
    paint();
  }

  teamButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      selectTeam(Number(button.getAttribute('data-team')));
    });
  });

  playBtn.addEventListener('click', play);
  stepBtn.addEventListener('click', function () {
    stop();
    advance(1);
  });
  resetBtn.addEventListener('click', rebuild);
  coord.addEventListener('input', rebuild);
  open.addEventListener('input', rebuild);
  seedInput.addEventListener('change', rebuild);
  reseedBtn.addEventListener('click', function () {
    seedInput.value = String(1 + Math.floor(Math.random() * 999998));
    rebuild();
  });
  window.addEventListener('resize', paint);
  rebuild();
})();
