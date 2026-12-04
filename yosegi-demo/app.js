(function () {
  const canvas = document.getElementById('sheet');
  if (!canvas || !window.Yosegi) return;
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ui = {
    play: document.getElementById('play'),
    step: document.getElementById('step'),
    reseed: document.getElementById('reseed'),
    exportPng: document.getElementById('export'),
    langEn: document.getElementById('lang-en'),
    langKana: document.getElementById('lang-kana'),
    seed: document.getElementById('seed'),
    minLen: document.getElementById('min-len'),
    maxLen: document.getElementById('max-len'),
    colSpace: document.getElementById('col-space'),
    nEnd: document.getElementById('n-end'),
    speed: document.getElementById('speed'),
    ink: document.getElementById('ink'),
    bg: document.getElementById('bg'),
    status: document.getElementById('status'),
    detail: document.getElementById('detail'),
  };

  const state = {
    playing: !reduced,
    reveal: 0,
    flow: 0,
    base: 0,
    loom: null,
    columns: [],
    sig: '',
    fit: null,
    selected: null,
    boxes: [],
    view: { w: 1, h: 1 },
  };

  function num(input, fallback) {
    const value = Number(input && input.value);
    return Number.isFinite(value) ? value : fallback;
  }

  function read() {
    return {
      seed: (ui.seed.value || '20261204').trim() || '20261204',
      lang: ui.langKana.getAttribute('aria-pressed') === 'true' ? 'kana' : 'en',
      nEnd: num(ui.nEnd, 1),
      minLen: num(ui.minLen, 15),
      maxLen: num(ui.maxLen, 60),
      colSpace: num(ui.colSpace, 1.3),
      speed: num(ui.speed, 110),
      ink: ui.ink.value || '#1e1e1e',
      bg: ui.bg.value || '#ffffff',
    };
  }

  function syncOutputs() {
    document.getElementById('min-len-out').textContent = ui.minLen.value;
    document.getElementById('max-len-out').textContent = ui.maxLen.value;
    document.getElementById('col-space-out').textContent = Number(ui.colSpace.value).toFixed(2);
    document.getElementById('n-end-out').textContent = ui.nEnd.value;
    document.getElementById('speed-out').textContent = ui.speed.value;
    ui.play.textContent = state.playing ? 'Pause' : 'Play';
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.view.w = w;
    state.view.h = h;
  }

  function margin() {
    return state.view.w < 640 ? 16 : 26;
  }

  function ensure(settings) {
    const pad = margin();
    const fit = Yosegi.fitLengths(settings.minLen, settings.maxLen, 2, 18, state.view.h, pad);
    state.fit = fit;
    const sig = [settings.seed, settings.lang, settings.nEnd, fit.lo, fit.hi, fit.gap].join('|');
    if (sig === state.sig) return;
    state.sig = sig;
    state.loom = Yosegi.createLoom({
      seed: settings.seed,
      lang: settings.lang,
      nEnd: settings.nEnd,
      minLen: fit.lo,
      maxLen: fit.hi,
    });
    state.columns = [];
    state.reveal = 0;
    state.flow = 0;
    state.base = 0;
    state.selected = null;
    if (reduced) {
      const pitch = Math.max(8, fit.cell * settings.colSpace);
      state.reveal = Math.max(6, Math.ceil((state.view.w - pad * 2) / pitch));
    }
  }

  function fontStack(lang) {
    if (lang === 'kana') {
      return '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Source Han Serif JP", "Droid Sans Fallback", "WenQuanYi Micro Hei", serif';
    }
    return '"Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif';
  }

  function suture(from, to, ink) {
    const mid = (from.x + to.x) / 2;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(mid, from.y);
    ctx.lineTo(mid, to.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    const steps = 3;
    for (let i = 1; i <= steps; i++) {
      const y = from.y + (to.y - from.y) * (i / (steps + 1));
      ctx.beginPath();
      ctx.moveTo(mid - 3.5, y - 2.5);
      ctx.lineTo(mid + 3.5, y + 2.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function columnShift(index, pitch) {
    let shift = 0;
    const last = Math.min(index, state.columns.length - 1);
    for (let i = 1; i <= last; i++) {
      const column = state.columns[i];
      if (column && (column.upper.restart || column.lower.restart)) shift += pitch * 0.7;
    }
    return shift;
  }

  function draw(settings) {
    const view = state.view;
    const fit = state.fit;
    const pad = margin();
    const cell = fit.cell;
    const pitch = Math.max(cell, cell * settings.colSpace);
    const ink = settings.ink;
    const bg = settings.bg;
    const lang = settings.lang;
    const floor = Math.floor(state.reveal);
    while (state.columns.length < floor + 5) state.columns.push(state.loom.next());

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, Math.max(0, view.w - pad * 2), Math.max(0, view.h - pad * 2));
    ctx.clip();

    const boxH = (fit.lo + fit.hi + fit.gap) * cell;
    const y0 = pad + Math.max(0, (view.h - pad * 2 - boxH) / 2);
    if (state.columns.length > 220) {
      const drop = state.columns.length - 140;
      state.columns.splice(0, drop);
      state.base += drop;
      state.reveal = Math.max(0, state.reveal - drop);
      if (state.selected) state.selected.index -= drop;
      if (state.selected && state.selected.index < 0) state.selected = null;
    }
    const lead = Math.max(0, Math.min(floor, state.columns.length - 1));
    const occupied = (state.base + lead + 1) * pitch + columnShift(lead, pitch);
    const want = Math.max(0, occupied - (view.w - pad * 2));
    if (reduced || !state.playing) state.flow = want;
    state.boxes = [];
    const anchors = { upper: null, lower: null };
    const face = fontStack(lang);

    for (let i = 0; i <= floor && i < state.columns.length; i++) {
      const column = state.columns[i];
      const shift = columnShift(i, pitch);
      const xr = view.w - pad - (state.base + i) * pitch - shift + state.flow;
      const cx = xr - pitch / 2;
      if (cx + pitch < pad || cx - pitch > view.w - pad) {
        anchors.upper = null;
        anchors.lower = null;
        continue;
      }
      const frac = i < floor ? 1 : state.reveal - floor;
      ['upper', 'lower'].forEach(function (band) {
        const part = column[band];
        const next = state.columns[i + 1];
        const linkOut = !!(next && i < floor && next[band].chained);
        const glyphs = Yosegi.glyphRun(part.words, lang, settings.nEnd | 0, part.chained, linkOut, part.breaks);
        const count = i < floor ? glyphs.length : Math.max(0, Math.floor(glyphs.length * frac));
        if (!count) return;
        const yStart = band === 'upper' ? y0 : y0 + boxH - part.cells * cell;
        let headAt = null;
        let tailAt = null;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let g = 0; g < count; g++) {
          const glyph = glyphs[g];
          const y = yStart + (g + 0.5) * cell;
          if (glyph.gap) {
            if (glyph.break) {
              ctx.save();
              ctx.globalAlpha = 0.45;
              ctx.strokeStyle = ink;
              ctx.beginPath();
              ctx.moveTo(cx - cell * 0.22, y);
              ctx.lineTo(cx + cell * 0.22, y);
              ctx.stroke();
              ctx.restore();
            }
            continue;
          }
          ctx.fillStyle = ink;
          ctx.font = (glyph.small ? cell * 0.55 : cell * 0.82) + 'px ' + face;
          ctx.fillText(glyph.ch, cx + (glyph.small ? cell * 0.08 : 0), y + (glyph.small ? -cell * 0.1 : 0));
          if (glyph.edge) {
            ctx.strokeStyle = ink;
            ctx.lineWidth = 1;
            ctx.strokeRect(cx - cell * 0.36, y - cell * 0.36, cell * 0.72, cell * 0.72);
          }
          if (glyph.edge === 'head' || glyph.edge === 'both') headAt = { x: cx + cell * 0.46, y: y };
          if (glyph.edge === 'tail' || glyph.edge === 'both') tailAt = { x: cx - cell * 0.46, y: y };
        }
        const selected = state.selected && state.selected.index === i && state.selected.band === band;
        ctx.save();
        ctx.strokeStyle = ink;
        ctx.globalAlpha = selected ? 0.9 : 0.28;
        ctx.lineWidth = selected ? 1.5 : 1;
        ctx.strokeRect(cx - cell * 0.5, yStart, cell, count * cell);
        ctx.restore();
        if (part.chained && anchors[band] && headAt) suture(anchors[band], headAt, ink);
        anchors[band] = tailAt;
        state.boxes.push({
          x: cx - pitch / 2,
          y: yStart,
          w: pitch,
          h: count * cell,
          index: i,
          band: band,
        });
      });
    }

    ctx.restore();
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.55;
    ctx.strokeRect(pad + 0.5, pad + 0.5, Math.max(0, view.w - pad * 2 - 1), Math.max(0, view.h - pad * 2 - 1));
    ctx.restore();
  }

  function columnText(column, band) {
    const part = column[band];
    if (!part) return '';
    const opened = new Set(part.breaks || []);
    return part.words.map(function (word, index) {
      if (index === 0) return word;
      return (opened.has(index) ? ' / ' : ' · ') + word;
    }).join('');
  }

  function publish(settings) {
    const fit = state.fit;
    const floor = Math.max(0, Math.min(Math.floor(state.reveal), state.columns.length - 1));
    const column = state.columns[floor];
    let line = 'LEN ' + fit.lo + '–' + fit.hi + (fit.shrunk ? ' fitted' : '') + '   COL ' + (floor + 1) + '   N_END ' + (settings.nEnd | 0);
    if (column) {
      const link = column.upper.links[column.upper.links.length - 1];
      if (link) line += '   link ' + link.letters;
    }
    if (ui.status.textContent !== line) ui.status.textContent = line;
    if (!state.selected || !state.columns[state.selected.index]) return;
    const chosen = state.columns[state.selected.index];
    const text = (state.selected.band === 'lower' ? 'Lower' : 'Upper') + '  ' + columnText(chosen, state.selected.band);
    if (ui.detail.textContent !== text) ui.detail.textContent = text;
  }

  function hitTest(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let found = null;
    state.boxes.forEach(function (box) {
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) found = box;
    });
    return found;
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - (frame.last || now)) / 1000);
    frame.last = now;
    resize();
    const settings = read();
    if (state.view.h > 2) ensure(settings);
    if (state.loom && state.playing && !reduced) state.reveal += dt * (settings.speed / 22);
    if (state.loom) {
      draw(settings);
      publish(settings);
    }
    requestAnimationFrame(frame);
  }

  function setLang(lang) {
    ui.langEn.setAttribute('aria-pressed', lang === 'en' ? 'true' : 'false');
    ui.langKana.setAttribute('aria-pressed', lang === 'kana' ? 'true' : 'false');
  }

  ui.play.addEventListener('click', function () {
    state.playing = !state.playing;
    syncOutputs();
  });
  ui.step.addEventListener('click', function () {
    state.playing = false;
    state.reveal = Math.floor(state.reveal) + 1;
    syncOutputs();
  });
  ui.reseed.addEventListener('click', function () {
    ui.seed.value = String(Math.floor(Math.random() * 900000000) + 100000000);
    syncOutputs();
  });
  ui.exportPng.addEventListener('click', function () {
    const link = document.createElement('a');
    link.download = 'yosegi-' + (ui.seed.value || 'sheet') + '.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  });
  ui.langEn.addEventListener('click', function () { setLang('en'); });
  ui.langKana.addEventListener('click', function () { setLang('kana'); });
  [ui.minLen, ui.maxLen, ui.colSpace, ui.nEnd, ui.speed, ui.seed].forEach(function (input) {
    input.addEventListener('input', syncOutputs);
  });
  canvas.addEventListener('pointerdown', function (event) {
    const found = hitTest(event);
    state.selected = found ? { index: found.index, band: found.band } : null;
    if (!found) {
      ui.detail.textContent = 'Click a column to read its chain. A dot is a shiritori link. A slash is a new chain inside the strip.';
    }
  });
  document.addEventListener('keydown', function (event) {
    if (event.code !== 'Space' || event.repeat) return;
    const tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
    event.preventDefault();
    state.playing = !state.playing;
    syncOutputs();
  });

  syncOutputs();
  requestAnimationFrame(frame);
})();
