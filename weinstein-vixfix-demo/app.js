(function () {
  const Lab = window.WeinsteinLab;
  const STAGE_COLOR = { 1: '#8d7349', 2: '#1f6a45', 3: '#a15c32', 4: '#2c3d66' };
  const NOTE_LABEL = {
    'selling-climax': 'Selling climax',
    'dry-up': 'Volume dry-up',
    markup: 'Markup',
    distribution: 'Distribution',
  };

  const canvas = document.getElementById('chart');
  const wrap = document.getElementById('chart-wrap');
  const seedInput = document.getElementById('seed');
  const readout = document.getElementById('readout');
  const sliders = [
    ['ma', 'ma-out', function (v) { return String(v); }],
    ['vix', 'vix-out', function (v) { return String(v); }],
    ['band', 'band-out', function (v) { return String(v); }],
    ['mult', 'mult-out', function (v) { return Number(v).toFixed(1) + 'σ'; }],
  ];

  let run = null;
  let hover = -1;
  let lastSeed = Lab.DEFAULTS.seed;
  let view = { w: 640, h: 560, dpr: 1 };

  function num(id) {
    return Number(document.getElementById(id).value);
  }

  function currentSeed() {
    const text = seedInput.value.trim();
    if (/^\d+$/.test(text)) {
      lastSeed = Number(text);
      return lastSeed;
    }
    return lastSeed;
  }

  function options() {
    return {
      seed: currentSeed(),
      maLength: num('ma'),
      vixLength: num('vix'),
      bandLength: num('band'),
      bandMult: num('mult'),
    };
  }

  function layout(w, h) {
    const padL = 56;
    const padR = 14;
    const padT = 8;
    const ribbonH = 24;
    const mid = 26;
    const padB = 22;
    const plotW = Math.max(10, w - padL - padR);
    const body = Math.max(80, h - padT - ribbonH - mid - padB);
    const priceH = Math.round(body * 0.66);
    const x = padL;
    const ribbon = { x: x, y: padT, w: plotW, h: ribbonH };
    const price = { x: x, y: ribbon.y + ribbon.h + 6, w: plotW, h: priceH };
    const vix = { x: x, y: price.y + price.h + mid, w: plotW, h: Math.max(48, h - padB - (price.y + price.h + mid)) };
    return { ribbon: ribbon, price: price, vix: vix };
  }

  function slotX(pane, index, count) {
    return pane.x + ((index + 0.5) / count) * pane.w;
  }

  function makeScale(min, max, pane) {
    const span = (max - min) || 1;
    return function (value) {
      return pane.y + pane.h - ((value - min) / span) * pane.h;
    };
  }

  function extents(rows) {
    let lo = Infinity;
    let hi = -Infinity;
    let vfHi = 10;
    rows.forEach(function (row) {
      lo = Math.min(lo, row.low);
      hi = Math.max(hi, row.high);
      if (row.ma != null) {
        lo = Math.min(lo, row.ma);
        hi = Math.max(hi, row.ma);
      }
      [row.vf, row.upper, row.pct].forEach(function (value) {
        if (value != null && value > vfHi) vfHi = value;
      });
    });
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo === hi) {
      lo = 0;
      hi = 1;
    }
    const pad = (hi - lo) * 0.08;
    return { lo: lo - pad, hi: hi + pad * 0.45, vfHi: vfHi * 1.08 };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawRibbon(ctx, pane, rows) {
    const n = rows.length;
    let i = 0;
    ctx.font = '12px Georgia, serif';
    ctx.textBaseline = 'middle';
    while (i < n) {
      const stage = rows[i].stage;
      let j = i + 1;
      while (j < n && rows[j].stage === stage) j += 1;
      const x = pane.x + (i / n) * pane.w;
      const w = ((j - i) / n) * pane.w;
      ctx.fillStyle = stage ? STAGE_COLOR[stage] : '#d9d0c2';
      ctx.globalAlpha = stage ? 0.9 : 0.5;
      ctx.fillRect(x, pane.y, Math.max(1, w), pane.h);
      ctx.globalAlpha = 1;
      const label = stage ? Lab.STAGES[stage] : '';
      if (label && w > ctx.measureText(label).width + 12) {
        ctx.fillStyle = '#fbf7ef';
        ctx.fillText(label, x + 6, pane.y + pane.h / 2 + 1);
      }
      i = j;
    }
  }

  function drawCandles(ctx, pane, rows, yOf) {
    const n = rows.length;
    const bodyW = Math.max(1.4, (pane.w / n) * 0.62);
    rows.forEach(function (row, index) {
      const x = slotX(pane, index, n);
      const color = row.stage ? STAGE_COLOR[row.stage] : '#8a8175';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, yOf(row.high));
      ctx.lineTo(x, yOf(row.low));
      ctx.stroke();
      const top = Math.min(yOf(row.open), yOf(row.close));
      const height = Math.max(1, Math.abs(yOf(row.close) - yOf(row.open)));
      ctx.fillStyle = color;
      ctx.globalAlpha = row.close >= row.open ? 1 : 0.78;
      ctx.fillRect(x - bodyW / 2, top, bodyW, height);
      ctx.globalAlpha = 1;
      if (index === hover) {
        ctx.strokeStyle = '#14213d';
        ctx.strokeRect(x - bodyW / 2 - 1, top - 1, bodyW + 2, height + 2);
      }
    });
  }

  function drawLine(ctx, pane, rows, yOf, key, color, width, dash) {
    ctx.save();
    ctx.beginPath();
    let started = false;
    rows.forEach(function (row, index) {
      if (row[key] == null) return;
      const x = slotX(pane, index, rows.length);
      const y = yOf(row[key]);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.restore();
  }

  function drawMarkers(ctx, pane, rows, yOf) {
    const n = rows.length;
    rows.forEach(function (row, index) {
      if (!row.signal) return;
      const x = slotX(pane, index, n);
      const y = Math.min(pane.y + pane.h - 4, yOf(row.low) + 11);
      ctx.fillStyle = '#3f7f7a';
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.lineTo(x + 5, y + 2);
      ctx.lineTo(x - 5, y + 2);
      ctx.closePath();
      ctx.fill();
    });
  }

  function drawNotes(ctx, pane, rows, yOf, notes) {
    const boxes = [];
    ctx.font = '13px Georgia, serif';
    ctx.textBaseline = 'middle';
    notes.forEach(function (note) {
      const row = rows[note.index];
      if (!row) return;
      const label = NOTE_LABEL[note.tag] || note.tag;
      const tw = ctx.measureText(label).width;
      const w = tw + 16;
      const h = 22;
      const cx = slotX(pane, note.index, rows.length);
      let x = Math.max(pane.x + 2, Math.min(cx - w / 2, pane.x + pane.w - w - 2));
      let y = yOf(row.high) - h - 8;
      if (y < pane.y + 2) y = Math.min(yOf(row.high) + 10, pane.y + pane.h - h - 2);
      for (let guard = 0; guard < 5; guard += 1) {
        const hit = boxes.some(function (box) {
          return !(x + w < box.x || box.x + box.w < x || y + h < box.y || box.y + box.h < y);
        });
        if (!hit) break;
        y -= h + 3;
      }
      y = Math.max(pane.y + 2, Math.min(y, pane.y + pane.h - h - 2));
      boxes.push({ x: x, y: y, w: w, h: h });
      ctx.fillStyle = 'rgba(239, 230, 200, 0.94)';
      ctx.strokeStyle = '#d9cba8';
      roundRect(ctx, x, y, w, h, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#14213d';
      ctx.fillText(label, x + 8, y + h / 2 + 0.5);
    });
  }

  function drawVix(ctx, pane, rows, yOf) {
    const n = rows.length;
    const bw = Math.max(1, (pane.w / n) * 0.72);
    const base = yOf(0);
    rows.forEach(function (row, index) {
      if (row.vf == null) return;
      const x = slotX(pane, index, n);
      const y = yOf(row.vf);
      ctx.fillStyle = row.hot ? '#8c3a32' : '#7aa9a4';
      ctx.fillRect(x - bw / 2, y, bw, Math.max(1, base - y));
    });
  }

  function drawTicks(ctx, pane, min, max, digits, suffix) {
    ctx.fillStyle = '#5c6570';
    ctx.font = '11px "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let t = 0; t <= 3; t += 1) {
      const value = min + ((max - min) * t) / 3;
      const y = pane.y + pane.h - (t / 3) * pane.h;
      ctx.strokeStyle = 'rgba(224, 214, 198, 0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pane.x, y);
      ctx.lineTo(pane.x + pane.w, y);
      ctx.stroke();
      const text = value.toFixed(digits) + (suffix || '');
      ctx.fillText(text, pane.x - 6, y);
    }
    ctx.textAlign = 'left';
  }

  function drawWeeks(ctx, pane, count) {
    ctx.fillStyle = '#5c6570';
    ctx.font = '11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const steps = Math.min(6, count);
    for (let s = 0; s < steps; s += 1) {
      const index = Math.round((s / (steps - 1)) * (count - 1));
      ctx.fillText(String(index + 1), slotX(pane, index, count), pane.y + pane.h + 6);
    }
  }

  function draw() {
    if (!run) return;
    const ctx = canvas.getContext('2d');
    const w = view.w;
    const h = view.h;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fbf7ef';
    ctx.fillRect(0, 0, w, h);
    const panes = layout(w, h);
    const rows = run.rows;
    if (!rows.length) return;
    const ext = extents(rows);
    const yPrice = makeScale(ext.lo, ext.hi, panes.price);
    const yVix = makeScale(0, ext.vfHi, panes.vix);

    ctx.strokeStyle = '#e0d6c6';
    ctx.strokeRect(panes.price.x, panes.price.y, panes.price.w, panes.price.h);
    ctx.strokeRect(panes.vix.x, panes.vix.y, panes.vix.w, panes.vix.h);
    drawTicks(ctx, panes.price, ext.lo, ext.hi, ext.hi > 200 ? 0 : 1, '');
    drawTicks(ctx, panes.vix, 0, ext.vfHi, 0, '');
    drawRibbon(ctx, panes.ribbon, rows);
    drawCandles(ctx, panes.price, rows, yPrice);
    drawLine(ctx, panes.price, rows, yPrice, 'ma', '#1d4a34', 1.75);
    drawMarkers(ctx, panes.price, rows, yPrice);
    drawNotes(ctx, panes.price, rows, yPrice, run.notes);
    drawVix(ctx, panes.vix, rows, yVix);
    drawLine(ctx, panes.vix, rows, yVix, 'upper', '#1d4a34', 1.4);
    drawLine(ctx, panes.vix, rows, yVix, 'pct', '#14213d', 1.15, [4, 3]);
    drawWeeks(ctx, panes.vix, rows.length);

    if (hover >= 0 && hover < rows.length) {
      const x = slotX(panes.price, hover, rows.length);
      ctx.save();
      ctx.strokeStyle = 'rgba(20, 33, 61, 0.55)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, panes.ribbon.y);
      ctx.lineTo(x, panes.vix.y + panes.vix.h);
      ctx.stroke();
      ctx.restore();
    }
    view.panes = panes;
  }

  function money(n) {
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function signedPct(n) {
    if (n == null || !Number.isFinite(n)) return '—';
    const value = n * 100;
    return (value > 0 ? '+' : '') + value.toFixed(1) + '%';
  }

  function volumeText(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(2) + 'm';
    if (n >= 1000) return Math.round(n / 1000) + 'k';
    return String(n);
  }

  function slopeWord(rows, index) {
    const now = rows[index].ma;
    const then = index >= Lab.SLOPE_WEEKS ? rows[index - Lab.SLOPE_WEEKS].ma : null;
    if (now == null || then == null || !(now > 0)) return 'average not ready';
    const rel = ((now - then) / Lab.SLOPE_WEEKS) / now;
    if (rel > Lab.FLAT) return 'average rising';
    if (rel < -Lab.FLAT) return 'average falling';
    return 'average flat';
  }

  function writeReadout() {
    const rows = run ? run.rows : [];
    if (hover < 0 || hover >= rows.length) {
      readout.textContent = 'Hover the chart, or focus it and use the arrow keys. The line is the week.';
      return;
    }
    const row = rows[hover];
    const stage = row.stage ? 'Stage ' + row.stage + ', ' + Lab.STAGES[row.stage] : 'Stage not ready';
    const ma = row.ma == null ? 'average not ready' : 'MA ' + money(row.ma) + ', ' + slopeWord(rows, hover);
    const vf = row.vf == null ? 'VixFix not ready' : 'VixFix ' + row.vf.toFixed(1);
    const upper = row.upper == null ? 'band not ready' : 'upper band ' + row.upper.toFixed(1);
    const pct = row.pct == null ? 'percentile not ready' : 'percentile ' + row.pct.toFixed(1);
    let flag = 'No bottom flag.';
    if (row.signal) {
      const via = row.trigger === 'both' ? 'band and percentile' : row.trigger === 'percentile' ? 'percentile' : 'band';
      const signal = run.signals.filter(function (item) { return item.index === hover; })[0];
      flag = 'Bottom flag, ' + via + '. Next 4 weeks ' + signedPct(signal && signal.ret4) + '. Next 12 weeks ' + signedPct(signal && signal.ret12) + '.';
    } else if (row.hot) flag = 'Spike bar, inside a run whose peak is marked.';
    readout.textContent = 'Week ' + row.week + ' of ' + rows.length
      + '. Open ' + money(row.open) + ', high ' + money(row.high) + ', low ' + money(row.low) + ', close ' + money(row.close)
      + '. Volume ' + volumeText(row.volume) + '. ' + stage + '. ' + ma + '. ' + vf + ', ' + upper + ', ' + pct + '. ' + flag;
  }

  function fillStats() {
    const stats = run.stats;
    document.getElementById('sig-count').textContent = String(stats.signals);
    document.getElementById('ret4').textContent = signedPct(stats.avg4);
    document.getElementById('ret12').textContent = signedPct(stats.avg12);
    const cfg = run.config;
    document.getElementById('stat-note').textContent = stats.signals
      ? stats.n4 + ' of ' + stats.signals + ' flags have a 4-week window, and ' + stats.n12 + ' have a 12-week window. MA ' + cfg.maLength + ', VixFix ' + cfg.vixLength + ', band ' + cfg.bandLength + ' × ' + cfg.bandMult.toFixed(1) + '.'
      : 'No week in this sample clears the spike rule. MA ' + cfg.maLength + ', VixFix ' + cfg.vixLength + ', band ' + cfg.bandLength + ' × ' + cfg.bandMult.toFixed(1) + '.';
    const meter = document.getElementById('meter');
    const list = document.getElementById('stage-list');
    meter.replaceChildren();
    list.replaceChildren();
    [1, 2, 3, 4].forEach(function (stage) {
      const weeks = stats.weeks[stage];
      const seg = document.createElement('span');
      seg.style.flexGrow = String(weeks || 0);
      seg.style.background = STAGE_COLOR[stage];
      seg.title = Lab.STAGES[stage] + ', ' + weeks + ' weeks';
      meter.appendChild(seg);
      const item = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = 'Stage ' + stage + ', ' + Lab.STAGES[stage];
      const count = document.createElement('b');
      count.textContent = weeks + (weeks === 1 ? ' week' : ' weeks');
      item.append(name, count);
      list.appendChild(item);
    });
    const ready = stats.classified;
    const pending = stats.total - ready;
    const item = document.createElement('li');
    item.textContent = pending
      ? ready + ' classified of ' + stats.total + ' weeks. The rest are still inside the first average.'
      : 'All ' + stats.total + ' weeks are classified.';
    list.appendChild(item);
  }

  function paint() {
    sliders.forEach(function (spec) {
      document.getElementById(spec[1]).textContent = spec[2](document.getElementById(spec[0]).value);
    });
    run = Lab.analyze(options());
    if (hover >= run.rows.length) hover = run.rows.length - 1;
    document.getElementById('seed-line').textContent = 'Seed ' + run.config.seed + ' · ' + run.stats.total + ' weeks';
    draw();
    writeReadout();
    fillStats();
  }

  function indexAt(x) {
    if (!run || !view.panes) return -1;
    const pane = view.panes.price;
    if (x < pane.x || x > pane.x + pane.w) return -1;
    const index = Math.floor(((x - pane.x) / pane.w) * run.rows.length);
    return Math.max(0, Math.min(run.rows.length - 1, index));
  }

  function resize() {
    const width = Math.max(280, wrap.clientWidth);
    const height = Math.max(420, Math.min(680, Math.round(width * 0.62)));
    canvas.style.height = height + 'px';
    view.w = width;
    view.h = height;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * view.dpr);
    canvas.height = Math.floor(height * view.dpr);
    draw();
  }

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const next = indexAt(x);
    if (next !== hover) {
      hover = next;
      draw();
      writeReadout();
    }
  }

  canvas.addEventListener('pointermove', pointer);
  canvas.addEventListener('pointerdown', pointer);
  canvas.addEventListener('keydown', function (event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    if (!run || !run.rows.length) return;
    if (hover < 0) hover = 0;
    hover += event.key === 'ArrowRight' ? 1 : -1;
    hover = Math.max(0, Math.min(run.rows.length - 1, hover));
    draw();
    writeReadout();
  });

  document.getElementById('reroll').addEventListener('click', function () {
    const buf = new Uint32Array(1);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(buf);
    const seed = buf[0] || Math.floor(Math.random() * 900000000) + 1;
    seedInput.value = String(seed);
    lastSeed = seed;
    hover = -1;
    paint();
  });

  seedInput.addEventListener('input', function () {
    hover = -1;
    paint();
  });
  sliders.forEach(function (spec) {
    document.getElementById(spec[0]).addEventListener('input', paint);
  });

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(wrap);
  resize();
  paint();
})();
