(function () {
  const api = window.AdrBands;
  const seedInput = document.querySelector('#seed');
  const warnEl = document.querySelector('#warn');
  const chartEl = document.querySelector('#chart');
  const plotEl = document.querySelector('#plot');
  const readoutEl = document.querySelector('#readout');
  const notesEl = document.querySelector('#notes');
  const pacesEl = document.querySelector('#paces');
  const claimEl = document.querySelector('#claim');
  const rowsEl = document.querySelector('#rows');
  const dayInput = document.querySelector('#day');
  const dayOut = document.querySelector('#day-out');
  const lookbackInput = document.querySelector('#lookback');
  const lookbackOut = document.querySelector('#lookback-out');
  const lookaheadInput = document.querySelector('#lookahead');
  const lookaheadOut = document.querySelector('#lookahead-out');
  const playBtn = document.querySelector('#play');
  const pauseBtn = document.querySelector('#pause');
  const sessionNote = document.querySelector('#session-note');

  const shown = { 1: true, 2: true };
  let run = null;
  let dayIndex = 0;
  let timer = null;
  let hoverBar = -1;

  document.querySelectorAll('input[name="regime"]').forEach(function (input) {
    input.addEventListener('change', rebuild);
  });
  document.querySelector('#show1').addEventListener('click', function () {
    shown[1] = !shown[1];
    this.setAttribute('aria-pressed', shown[1] ? 'true' : 'false');
    paint();
  });
  document.querySelector('#show2').addEventListener('click', function () {
    shown[2] = !shown[2];
    this.setAttribute('aria-pressed', shown[2] ? 'true' : 'false');
    paint();
  });
  lookbackInput.addEventListener('input', rebuild);
  lookaheadInput.addEventListener('input', rebuild);
  dayInput.addEventListener('input', function () {
    dayIndex = clampDay(Number(dayInput.value) - 1);
    paint();
  });
  seedInput.addEventListener('change', rebuild);
  seedInput.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') rebuild();
  });
  document.querySelector('#reroll').addEventListener('click', function () {
    seedInput.value = String(Math.floor(Math.random() * 90000000) + 10000000);
    rebuild();
  });
  playBtn.addEventListener('click', play);
  pauseBtn.addEventListener('click', pause);
  document.querySelector('#step').addEventListener('click', function () {
    pause();
    advance();
  });
  plotEl.addEventListener('pointermove', function (event) {
    if (!run) return;
    const rect = chartEl.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 800;
    const session = run.sessions[dayIndex];
    const slot = (800 - 56) / session.bars.length;
    hoverBar = Math.max(0, Math.min(session.bars.length - 1, Math.floor((x - 44) / slot)));
    paintReadout();
  });
  plotEl.addEventListener('pointerleave', function () {
    hoverBar = -1;
    paintReadout();
  });

  rebuild();

  function regime() {
    const picked = document.querySelector('input[name="regime"]:checked');
    return picked ? picked.value : 'calm';
  }

  function clampDay(index) {
    if (!run) return 0;
    return Math.max(0, Math.min(run.sessions.length - 1, index));
  }

  function rebuild() {
    const seed = Number(String(seedInput.value).replace(/[^\d-]/g, ''));
    if (!Number.isFinite(seed)) {
      warnEl.textContent = 'Enter a numeric seed.';
      return;
    }
    warnEl.textContent = '';
    const cfg = api.sanitize({
      seed: seed,
      lookback: Number(lookbackInput.value),
      lookahead: Number(lookaheadInput.value),
      regime: regime(),
    });
    lookbackOut.textContent = String(cfg.lookback);
    lookaheadOut.textContent = String(cfg.lookahead);
    run = api.generate(cfg);
    dayInput.max = String(run.sessions.length);
    dayIndex = clampDay(dayIndex);
    hoverBar = -1;
    paint();
  }

  function play() {
    if (timer) return;
    playBtn.setAttribute('aria-pressed', 'true');
    pauseBtn.disabled = false;
    timer = window.setInterval(advance, 420);
  }

  function pause() {
    if (timer) window.clearInterval(timer);
    timer = null;
    playBtn.setAttribute('aria-pressed', 'false');
    pauseBtn.disabled = true;
  }

  function advance() {
    if (!run) return;
    dayIndex = (dayIndex + 1) % run.sessions.length;
    hoverBar = -1;
    paint();
  }

  function visible(mult) {
    if (mult === 0.5) return true;
    return !!shown[mult];
  }

  function paint() {
    if (!run) return;
    dayInput.value = String(dayIndex + 1);
    dayOut.textContent = String(dayIndex + 1);
    const session = run.sessions[dayIndex];
    sessionNote.textContent = 'Day ' + (dayIndex + 1) + ' of ' + run.sessions.length +
      '. ADR ' + api.formatUsd(session.adr) + ' from the prior ' + run.config.lookback +
      ' days. Open ' + api.formatUsd(session.open) + '.';
    draw(session);
    notes(session);
    stats();
    paintReadout();
  }

  function yScale(session) {
    let lo = session.low;
    let hi = session.high;
    session.touches.forEach(function (touch) {
      if (!visible(touch.mult)) return;
      if (touch.price < lo) lo = touch.price;
      if (touch.price > hi) hi = touch.price;
    });
    if (!(hi > lo)) {
      lo -= 1;
      hi += 1;
    }
    const pad = (hi - lo) * 0.08;
    return { lo: lo - pad, hi: hi + pad };
  }

  function yOf(price, scale) {
    const top = 18;
    const height = 360;
    return top + (scale.hi - price) / (scale.hi - scale.lo) * height;
  }

  function draw(session) {
    const scale = yScale(session);
    const width = 800;
    const height = 400;
    const left = 44;
    const slot = (width - 56) / session.bars.length;
    const parts = [];
    parts.push(rect(0, 0, width, height, 'none'));
    function touchAt(mult, side) {
      return session.touches.filter(function (touch) { return touch.mult === mult && touch.side === side; })[0];
    }
    function shade(outer, inner, fill) {
      if (!outer || !inner) return;
      const y1 = yOf(outer.price, scale);
      const y2 = yOf(inner.price, scale);
      parts.push(rect(left, Math.min(y1, y2), width - left - 12, Math.abs(y2 - y1), fill));
    }
    ['up', 'down'].forEach(function (side) {
      if (visible(2)) shade(touchAt(2, side), visible(1) ? touchAt(1, side) : touchAt(0.5, side), 'rgba(239, 230, 200, 0.95)');
      if (visible(1)) shade(touchAt(1, side), touchAt(0.5, side), 'rgba(63, 127, 122, 0.2)');
    });
    const openY = yOf(session.open, scale);
    parts.push('<line x1="' + left + '" y1="' + openY + '" x2="' + (width - 12) + '" y2="' + openY + '" stroke="#14213d" stroke-width="1.5" stroke-dasharray="4 4"/>');
    session.touches.forEach(function (touch) {
      if (!visible(touch.mult) || touch.mult === 0.5) return;
      const y = yOf(touch.price, scale);
      const color = touch.mult === 2 ? '#a6843d' : '#3f7f7a';
      parts.push('<line x1="' + left + '" y1="' + y + '" x2="' + (width - 12) + '" y2="' + y + '" stroke="' + color + '" stroke-width="1"/>');
    });
    session.bars.forEach(function (bar, index) {
      const x = left + index * slot + slot * 0.5;
      const up = bar.close >= bar.open;
      const color = up ? '#3f7f7a' : '#1d4a34';
      const yHigh = yOf(bar.high, scale);
      const yLow = yOf(bar.low, scale);
      const yOpen = yOf(bar.open, scale);
      const yClose = yOf(bar.close, scale);
      const body = Math.max(1.5, Math.abs(yClose - yOpen));
      const top = Math.min(yOpen, yClose);
      parts.push('<line x1="' + x + '" y1="' + yHigh + '" x2="' + x + '" y2="' + yLow + '" stroke="' + color + '" stroke-width="1.2"/>');
      parts.push(rect(x - Math.max(2, slot * 0.28), top, Math.max(4, slot * 0.56), body, color));
    });
    session.touches.forEach(function (touch) {
      if (!visible(touch.mult) || touch.bar < 0) return;
      const x = left + touch.bar * slot + slot * 0.5;
      const y = yOf(touch.price, scale);
      const fill = touch.mult === 2 ? '#a6843d' : (touch.mult === 1 ? '#3f7f7a' : '#8aa39a');
      parts.push('<circle cx="' + x + '" cy="' + y + '" r="3.5" fill="' + fill + '" stroke="#fbf7ef" stroke-width="1"/>');
    });
    [scale.hi, session.open, scale.lo].forEach(function (price) {
      const y = yOf(price, scale);
      parts.push('<text x="4" y="' + (y + 4) + '" fill="#5c6570" font-size="11" font-family="Segoe UI, sans-serif">' + Math.round(price).toLocaleString('en-US') + '</text>');
    });
    chartEl.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    chartEl.innerHTML = parts.join('');
  }

  function rect(x, y, w, h, fill) {
    return '<rect x="' + x + '" y="' + y + '" width="' + Math.max(0, w) + '" height="' + Math.max(0, h) + '" fill="' + fill + '"/>';
  }

  function notes(session) {
    notesEl.replaceChildren();
    const order = [
      { mult: 1, side: 'up' },
      { mult: 1, side: 'down' },
      { mult: 2, side: 'up' },
      { mult: 2, side: 'down' },
    ];
    order.forEach(function (item) {
      if (!visible(item.mult)) return;
      const touch = session.touches.filter(function (row) {
        return row.mult === item.mult && row.side === item.side;
      })[0];
      if (!touch) return;
      const klass = 'note' + (item.side === 'down' ? ' down' : '') + (item.mult === 2 ? ' extreme' : '');
      const label = (item.side === 'up' ? '+' : '−') + item.mult + 'D';
      const state = touch.bar < 0 ? 'No touch' : (touch.outcome === 'revert' ? 'Back' : touch.outcome === 'continue' ? 'Further' : touch.outcome === 'flat' ? 'Still there' : 'Too late to score');
      const article = el('article', { class: klass },
        el('p', { class: 'year' }, label),
        el('p', { class: 'pct' }, state),
        el('p', {}, touch.bar < 0 ? 'Price stayed inside ' + api.formatUsd(touch.price) + '.' : 'First print on bar ' + (touch.bar + 1) + ' at ' + api.formatUsd(touch.price) + '.'));
      notesEl.appendChild(article);
    });
    if (!notesEl.childNodes.length) {
      notesEl.appendChild(el('article', { class: 'note' }, el('p', {}, 'Turn a band on to mark its touches.')));
    }
  }

  function stats() {
    const one = run.summary[1];
    const two = run.summary[2];
    pacesEl.replaceChildren(
      pace('pace-one', '±1D days', api.formatPct(one.dayRate), one.days + ' of ' + run.sessions.length),
      pace('pace-two', '±2D days', api.formatPct(two.dayRate), two.days + ' of ' + run.sessions.length)
    );
    claimEl.textContent = run.lesson;
    rowsEl.replaceChildren();
    run.summary.forEach(function (row) {
      if (row.mult !== 0.5 && !visible(row.mult)) return;
      const tr = document.createElement('tr');
      [sign(row.mult), api.formatPct(row.dayRate), row.counted ? api.formatPct(row.revertRate) : '—', row.counted ? api.formatPct(row.continueRate) : '—'].forEach(function (text, index) {
        const cell = document.createElement(index === 0 ? 'th' : 'td');
        if (index === 0) cell.scope = 'row';
        cell.textContent = text;
        tr.appendChild(cell);
      });
      rowsEl.appendChild(tr);
    });
  }

  function sign(mult) {
    return '±' + (mult === 0.5 ? '0.5' : String(mult)) + ' ADR';
  }

  function pace(klass, kicker, num, unit) {
    return el('div', { class: 'pace ' + klass },
      el('p', { class: 'pace-kicker' }, kicker),
      el('p', { class: 'pace-num' }, num),
      el('p', { class: 'pace-unit' }, unit));
  }

  function paintReadout() {
    const session = run.sessions[dayIndex];
    if (hoverBar < 0) {
      readoutEl.textContent = 'Day ' + (dayIndex + 1) + ' closed at ' + api.formatUsd(session.close) + '. Range ' + api.formatUsd(session.range) + '.';
      return;
    }
    const bar = session.bars[hoverBar];
    readoutEl.textContent = 'Bar ' + (hoverBar + 1) + '  O ' + api.formatUsd(bar.open) + '  H ' + api.formatUsd(bar.high) + '  L ' + api.formatUsd(bar.low) + '  C ' + api.formatUsd(bar.close);
  }

  function el(tag, props) {
    const node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (key) {
      if (key === 'class') node.className = props[key];
      else node.setAttribute(key, props[key]);
    });
    for (let i = 2; i < arguments.length; i++) {
      const kid = arguments[i];
      if (kid == null) continue;
      node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return node;
  }
})();
