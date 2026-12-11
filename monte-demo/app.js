(function () {
  const api = window.MonteBook;
  const playBtn = document.querySelector('#play');
  const pauseBtn = document.querySelector('#pause');
  const stepBtn = document.querySelector('#step');
  const resetBtn = document.querySelector('#reset');
  const rerollBtn = document.querySelector('#reroll');
  const seedInput = document.querySelector('#seed');
  const thresholdInput = document.querySelector('#threshold');
  const feeInput = document.querySelector('#fee');
  const thresholdOut = document.querySelector('#threshold-out');
  const feeOut = document.querySelector('#fee-out');
  const canvas = document.querySelector('#chart');
  const chartLabel = document.querySelector('#chart-label');
  const hoverRead = document.querySelector('#hover-read');
  const compareEl = document.querySelector('#compare');
  const blotterBody = document.querySelector('#blotter');
  const statusEl = document.querySelector('#status');
  const motionNote = document.querySelector('#motion-note');
  const presetButtons = Array.prototype.slice.call(document.querySelectorAll('[data-preset]'));
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const IDS = ['momentum', 'reversion', 'spread'];
  let run = null;
  let cursor = 0;
  let playing = false;
  let timer = null;
  let speed = 4;
  let announced = '';
  let solos = null;

  document.querySelector('.speeds').addEventListener('change', function (event) {
    const input = event.target.closest('input[name="speed"]');
    if (!input) return;
    speed = Number(input.value) || 1;
    if (playing) startTimer();
  });

  playBtn.addEventListener('click', play);
  pauseBtn.addEventListener('click', function () { pause(true); });
  stepBtn.addEventListener('click', step);
  resetBtn.addEventListener('click', reset);
  rerollBtn.addEventListener('click', function () {
    pause(false);
    seedInput.value = String((Number(seedInput.value) + 997) >>> 0);
    rebuild(true);
  });
  seedInput.addEventListener('change', function () { rebuild(true); });
  thresholdInput.addEventListener('input', function () { rebuild(false); });
  feeInput.addEventListener('input', function () { rebuild(false); });

  IDS.forEach(function (id) {
    document.getElementById('on-' + id).addEventListener('change', function () {
      clearPresets();
      rebuild(false);
    });
    document.getElementById('weight-' + id).addEventListener('input', function () {
      clearPresets();
      rebuild(false);
    });
    document.getElementById('window-' + id).addEventListener('input', function () {
      clearPresets();
      rebuild(false);
    });
  });

  presetButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      applyPreset(button.getAttribute('data-preset'));
    });
  });

  canvas.addEventListener('pointerdown', function (event) {
    pause(false);
    scrub(event);
  });
  canvas.addEventListener('pointermove', function (event) {
    if (playing) return;
    if (event.buttons) scrub(event);
  });
  window.addEventListener('resize', paint);
  window.addEventListener('keydown', onKey);
  reduceQuery.addEventListener('change', syncMotion);

  syncMotion();
  rebuild(true);

  function onKey(event) {
    const tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.key === ' ' || event.code === 'Space') {
      event.preventDefault();
      if (playing) pause(true);
      else play();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      step();
    }
  }

  function syncMotion() {
    motionNote.hidden = !reduceQuery.matches;
    if (reduceQuery.matches) pause(false);
  }

  function delay() {
    return Math.max(16, Math.round(360 / speed));
  }

  function startTimer() {
    if (timer) clearInterval(timer);
    timer = setInterval(tick, delay());
  }

  function play() {
    if (!run || !run.frames.length) return;
    if (reduceQuery.matches) {
      step();
      return;
    }
    if (cursor >= run.frames.length - 1) cursor = 0;
    playing = true;
    playBtn.setAttribute('aria-pressed', 'true');
    startTimer();
    show(false);
  }

  function pause(announce) {
    playing = false;
    playBtn.setAttribute('aria-pressed', 'false');
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (announce) show(true);
  }

  function step() {
    pause(false);
    if (!run || !run.frames.length) return;
    if (cursor >= run.frames.length - 1) cursor = 0;
    else cursor += 1;
    paint();
    show(true);
  }

  function reset() {
    pause(false);
    cursor = reduceQuery.matches && run ? run.frames.length - 1 : 0;
    paint();
    show(true);
  }

  function tick() {
    if (!run) return;
    if (cursor >= run.frames.length - 1) {
      pause(true);
      return;
    }
    cursor += 1;
    paint();
    show(false);
  }

  function clearPresets() {
    presetButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', 'false');
    });
  }

  function applyPreset(name) {
    const weights = {
      mix: { momentum: 1, reversion: 0.35, spread: 0.5 },
      momentum: { momentum: 1, reversion: 0.35, spread: 0.5 },
      reversion: { momentum: 1, reversion: 1, spread: 0.5 },
      spread: { momentum: 1, reversion: 0.35, spread: 1 },
    };
    const on = {
      mix: { momentum: true, reversion: true, spread: true },
      momentum: { momentum: true, reversion: false, spread: false },
      reversion: { momentum: false, reversion: true, spread: false },
      spread: { momentum: false, reversion: false, spread: true },
    };
    const chosen = on[name] || on.mix;
    const weight = weights[name] || weights.mix;
    IDS.forEach(function (id) {
      document.getElementById('on-' + id).checked = chosen[id];
      if (chosen[id]) document.getElementById('weight-' + id).value = String(weight[id]);
    });
    presetButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-preset') === name ? 'true' : 'false');
    });
    rebuild(false);
  }

  function readConfig() {
    const signals = {};
    IDS.forEach(function (id) {
      signals[id] = {
        enabled: document.getElementById('on-' + id).checked,
        weight: Number(document.getElementById('weight-' + id).value),
        lookback: Number(document.getElementById('window-' + id).value),
      };
    });
    return {
      seed: seedInput.value,
      feeBps: Number(feeInput.value),
      threshold: Number(thresholdInput.value),
      signals: signals,
    };
  }

  function formatWeight(n) {
    const value = Number(n);
    if (!Number.isFinite(value) || Math.abs(value) < 0.001) return '0';
    const sign = value > 0 ? '+' : '−';
    return sign + Math.abs(value).toFixed(2);
  }

  function syncKnobs() {
    thresholdOut.textContent = Number(thresholdInput.value).toFixed(2);
    const fee = Number(feeInput.value);
    feeOut.textContent = (Math.round(fee * 2) / 2).toString();
    IDS.forEach(function (id) {
      document.getElementById('weight-' + id + '-out').textContent = formatWeight(document.getElementById('weight-' + id).value);
      document.getElementById('window-' + id + '-out').textContent = document.getElementById('window-' + id).value;
      document.getElementById('card-' + id).classList.toggle('off', !document.getElementById('on-' + id).checked);
    });
  }

  function rebuild(fromStart) {
    syncKnobs();
    run = api.run(readConfig());
    if (!run.frames.length) return;
    solos = {
      momentum: api.isolate(run.ticks, run.config, 'momentum'),
      reversion: api.isolate(run.ticks, run.config, 'reversion'),
      spread: api.isolate(run.ticks, run.config, 'spread'),
    };
    if (fromStart) cursor = reduceQuery.matches ? run.frames.length - 1 : 0;
    if (cursor > run.frames.length - 1) cursor = run.frames.length - 1;
    if (cursor < 0) cursor = 0;
    paint();
    show(false);
    if (!fromStart && playing) return;
    if (!reduceQuery.matches && fromStart) play();
  }

  function frame() {
    return run && run.frames[cursor];
  }

  function scrub(event) {
    if (!run) return;
    const rect = canvas.getBoundingClientRect();
    const border = (rect.width - canvas.clientWidth) / 2;
    const pane = layout(canvas.clientWidth, canvas.clientHeight).price;
    const x = event.clientX - rect.left - border;
    if (x < pane.x || x > pane.x + pane.w) return;
    const t = (x - pane.x) / pane.w;
    cursor = clamp(Math.round(t * (run.frames.length - 1)), 0, run.frames.length - 1);
    paint();
    show(false);
  }

  function show(announce) {
    const row = frame();
    if (!row) return;
    const summary = drawdownTo(cursor);
    setText('#stat-tick', (row.i + 1) + ' / ' + run.frames.length);
    setText('#stat-score', api.formatMarks(row.score));
    setText('#stat-pos', api.positionName(row.position));
    setText('#stat-equity', api.formatMarks(row.equity));
    setText('#stat-bh', api.formatMarks(row.bh));
    setText('#stat-fees', api.formatMarks(summary.fees));
    setText('#stat-trades', String(summary.trades));
    setText('#stat-dd', api.formatMarks(-summary.maxDrawdown));
    paintStat('#stat-pos', row.position);
    paintStat('#stat-equity', row.equity);
    paintStat('#stat-score', row.score);

    IDS.forEach(function (id) {
      const reading = row.signals.filter(function (item) { return item.id === id; })[0];
      const out = document.getElementById('val-' + id);
      const bar = document.getElementById('bar-' + id);
      if (!reading || !reading.valid || !reading.enabled) {
        out.textContent = reading && reading.enabled ? '…' : 'off';
        bar.style.visibility = 'hidden';
      } else {
        out.textContent = api.formatMarks(reading.value);
        bar.style.visibility = 'visible';
        bar.style.left = ((clamp(reading.value, -1, 1) + 1) / 2 * 100) + '%';
      }
    });

    const used = row.used.length;
    setText('#pipe-feed', 'Pier ' + api.formatPrice(row.pierMid));
    setText('#pipe-wharf', 'Wharf ' + api.formatPrice(row.wharfMid));
    setText('#pipe-signals', used ? used + ' live' : 'waiting');
    setText('#pipe-score', api.formatMarks(row.score));
    setText('#pipe-band', 'band ±' + run.config.threshold.toFixed(2));
    if (row.order) {
      const side = row.order.side === 'buy' ? 'Buy' : 'Sell';
      setText('#pipe-order', side + ' ' + row.order.qty);
      setText('#pipe-fill', api.formatPrice(row.order.price) + ' on Pier');
    } else {
      setText('#pipe-order', api.positionName(row.position));
      setText('#pipe-fill', 'no fill on this tick');
    }

    const mom = solos.momentum;
    const fade = solos.reversion;
    const gap = solos.spread;
    compareEl.textContent = 'Same tape, weight 1, one signal at a time. Momentum finishes ' +
      api.formatMarks(mom.summary.endEquity) + ', mean reversion ' +
      api.formatMarks(fade.summary.endEquity) + ', the spread ' +
      api.formatMarks(gap.summary.endEquity) + '. The weights above finish at ' +
      api.formatMarks(run.summary.endEquity) + '.';

    const seen = run.orders.filter(function (order) { return order.i <= cursor; }).slice().reverse();
    blotterBody.replaceChildren();
    if (!seen.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7;
      td.className = 'empty';
      td.textContent = 'No paper order yet. The mix has not crossed the band.';
      tr.appendChild(td);
      blotterBody.appendChild(tr);
    } else {
      seen.forEach(function (order) {
        const tr = document.createElement('tr');
        const cells = [
          String(order.i + 1),
          order.side === 'buy' ? 'Buy' : 'Sell',
          String(order.qty),
          api.formatPrice(order.price),
          order.fee.toFixed(3),
          api.formatMarks(order.score),
          api.positionName(order.position),
        ];
        cells.forEach(function (text, index) {
          const td = document.createElement('td');
          td.textContent = text;
          if (index === 1) td.className = order.side;
          tr.appendChild(td);
        });
        blotterBody.appendChild(tr);
      });
    }

    const line = 'Tick ' + (row.i + 1) + ', score ' + api.formatMarks(row.score) +
      ', ' + api.positionName(row.position) + ', paper book ' + api.formatMarks(row.equity) + '.';
    chartLabel.textContent = 'Synthetic Pier and Wharf tape. ' + line;
    hoverRead.textContent = line + ' Drag the tape to move the playhead. Space plays. Right arrow steps.';
    if (announce || (row.order && announced !== line)) {
      statusEl.textContent = line;
      announced = line;
    }
  }

  function drawdownTo(index) {
    let peak = 0;
    let maxDrawdown = 0;
    let fees = 0;
    let trades = 0;
    for (let i = 0; i <= index && i < run.frames.length; i += 1) {
      const row = run.frames[i];
      if (row.equity > peak) peak = row.equity;
      const dd = peak - row.equity;
      if (dd > maxDrawdown) maxDrawdown = dd;
      if (row.order) {
        fees += row.order.fee;
        trades += 1;
      }
    }
    return { maxDrawdown: maxDrawdown, fees: fees, trades: trades };
  }

  function setText(selector, text) {
    document.querySelector(selector).textContent = text;
  }

  function paintStat(selector, value) {
    const node = document.querySelector(selector);
    node.classList.remove('up', 'down');
    if (value > 0) node.classList.add('up');
    else if (value < 0) node.classList.add('down');
  }

  function layout(width, height) {
    const left = 58;
    const right = 16;
    const top = 28;
    const gap = 36;
    const bottom = 16;
    const inner = Math.max(120, width - left - right);
    const plot = Math.max(160, height - top - bottom - gap);
    const priceH = Math.round(plot * 0.62);
    const equityH = plot - priceH;
    return {
      price: { x: left, y: top, w: inner, h: priceH },
      equity: { x: left, y: top + priceH + gap, w: inner, h: equityH },
    };
  }

  function paint() {
    if (!run || !run.frames.length) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width < 40 || height < 40) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#fbf7ef';
    ctx.fillRect(0, 0, width, height);

    const panes = layout(width, height);
    const frames = run.frames;
    const last = cursor;
    const priceExt = extent(frames, function (row) { return [row.pierBid, row.pierAsk, row.wharfMid]; });
    const bookExt = extent(frames, function (row) { return [row.equity, row.bh, 0]; });

    box(ctx, panes.price);
    box(ctx, panes.equity);
    axis(ctx, panes.price, priceExt.lo, priceExt.hi, 2, '');
    axis(ctx, panes.equity, bookExt.lo, bookExt.hi, 2, '');
    zeroLine(ctx, panes.equity, bookExt);

    band(ctx, panes.price, frames, last, priceExt);
    line(ctx, panes.price, frames, last, priceExt, 'wharfMid', '#2c3d66', 1.25, [4, 3]);
    line(ctx, panes.price, frames, last, priceExt, 'pierMid', '#14213d', 1.8, []);
    line(ctx, panes.equity, frames, last, bookExt, 'bh', '#8d7349', 1.25, [3, 3]);
    area(ctx, panes.equity, frames, last, bookExt);
    line(ctx, panes.equity, frames, last, bookExt, 'equity', '#1d4a34', 2, []);
    marks(ctx, panes.price, frames, last, priceExt);
    playhead(ctx, panes, last, frames.length);
    legend(ctx, panes.price);
    captions(ctx, panes);
  }

  function extent(frames, pick) {
    let lo = Infinity;
    let hi = -Infinity;
    frames.forEach(function (row) {
      pick(row).forEach(function (value) {
        if (!Number.isFinite(value)) return;
        if (value < lo) lo = value;
        if (value > hi) hi = value;
      });
    });
    if (!Number.isFinite(lo) || lo === hi) {
      lo = (Number.isFinite(lo) ? lo : 0) - 1;
      hi = lo + 2;
    }
    const pad = (hi - lo) * 0.08;
    return { lo: lo - pad, hi: hi + pad };
  }

  function xAt(pane, index, count) {
    if (count <= 1) return pane.x;
    return pane.x + (index / (count - 1)) * pane.w;
  }

  function yAt(pane, value, ext) {
    const span = ext.hi - ext.lo || 1;
    return pane.y + pane.h - ((value - ext.lo) / span) * pane.h;
  }

  function box(ctx, pane) {
    ctx.strokeStyle = '#e0d6c6';
    ctx.lineWidth = 1;
    ctx.strokeRect(pane.x, pane.y, pane.w, pane.h);
  }

  function axis(ctx, pane, lo, hi, digits) {
    ctx.fillStyle = '#5c6570';
    ctx.font = '11px "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let t = 0; t <= 3; t += 1) {
      const value = lo + ((hi - lo) * t) / 3;
      const y = pane.y + pane.h - (t / 3) * pane.h;
      ctx.strokeStyle = 'rgba(224, 214, 198, 0.85)';
      ctx.beginPath();
      ctx.moveTo(pane.x, y);
      ctx.lineTo(pane.x + pane.w, y);
      ctx.stroke();
      ctx.fillText(value.toFixed(digits), pane.x - 6, y);
    }
  }

  function zeroLine(ctx, pane, ext) {
    const y = yAt(pane, 0, ext);
    if (y < pane.y || y > pane.y + pane.h) return;
    ctx.save();
    ctx.strokeStyle = '#14213d';
    ctx.globalAlpha = 0.35;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(pane.x, y);
    ctx.lineTo(pane.x + pane.w, y);
    ctx.stroke();
    ctx.restore();
  }

  function band(ctx, pane, frames, last, ext) {
    ctx.beginPath();
    for (let i = 0; i <= last; i += 1) {
      const x = xAt(pane, i, frames.length);
      const y = yAt(pane, frames[i].pierAsk, ext);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = last; i >= 0; i -= 1) {
      ctx.lineTo(xAt(pane, i, frames.length), yAt(pane, frames[i].pierBid, ext));
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(63, 127, 122, 0.13)';
    ctx.fill();
  }

  function line(ctx, pane, frames, last, ext, key, color, width, dash) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= last; i += 1) {
      const x = xAt(pane, i, frames.length);
      const y = yAt(pane, frames[i][key], ext);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();
  }

  function area(ctx, pane, frames, last, ext) {
    const zero = clamp(yAt(pane, 0, ext), pane.y, pane.y + pane.h);
    ctx.beginPath();
    ctx.moveTo(xAt(pane, 0, frames.length), zero);
    for (let i = 0; i <= last; i += 1) {
      ctx.lineTo(xAt(pane, i, frames.length), yAt(pane, frames[i].equity, ext));
    }
    ctx.lineTo(xAt(pane, last, frames.length), zero);
    ctx.closePath();
    ctx.fillStyle = 'rgba(29, 74, 52, 0.12)';
    ctx.fill();
  }

  function marks(ctx, pane, frames, last, ext) {
    for (let i = 0; i <= last; i += 1) {
      const order = frames[i].order;
      if (!order) continue;
      const x = xAt(pane, i, frames.length);
      const mid = yAt(pane, frames[i].pierMid, ext);
      ctx.fillStyle = order.side === 'buy' ? '#1d4a34' : '#8c3a32';
      triangle(ctx, x, order.side === 'buy' ? mid + 11 : mid - 11, order.side === 'buy' ? 1 : -1);
    }
  }

  function triangle(ctx, x, y, dir) {
    const s = 5;
    ctx.beginPath();
    if (dir > 0) {
      ctx.moveTo(x, y - s);
      ctx.lineTo(x - s, y + 3);
      ctx.lineTo(x + s, y + 3);
    } else {
      ctx.moveTo(x, y + s);
      ctx.lineTo(x - s, y - 3);
      ctx.lineTo(x + s, y - 3);
    }
    ctx.closePath();
    ctx.fill();
  }

  function playhead(ctx, panes, index, count) {
    const x = xAt(panes.price, index, count);
    ctx.save();
    ctx.strokeStyle = 'rgba(20, 33, 61, 0.45)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, panes.price.y);
    ctx.lineTo(x, panes.equity.y + panes.equity.h);
    ctx.stroke();
    ctx.restore();
  }

  function legend(ctx, pane) {
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    const items = [
      ['#14213d', 'Pier', false],
      ['#2c3d66', 'Wharf', true],
      ['#1d4a34', 'Buy', false],
      ['#8c3a32', 'Sell', false],
    ];
    let x = pane.x + 10;
    const y = pane.y + 14;
    items.forEach(function (item) {
      ctx.strokeStyle = item[0];
      ctx.fillStyle = item[0];
      ctx.lineWidth = 2;
      ctx.setLineDash(item[2] ? [3, 2] : []);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 16, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#14213d';
      ctx.textAlign = 'left';
      ctx.fillText(item[1], x + 20, y);
      x += ctx.measureText(item[1]).width + 36;
    });
  }

  function captions(ctx, panes) {
    ctx.fillStyle = '#5c6570';
    ctx.font = '11px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Paper book', panes.equity.x + 8, panes.equity.y - 8);
    ctx.fillStyle = '#8d7349';
    ctx.fillText('Hold one from the open', panes.equity.x + 86, panes.equity.y - 8);
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }
})();
