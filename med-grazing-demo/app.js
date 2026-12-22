(function () {
  if (typeof document === 'undefined') return;
  const M = window.MedGrazing;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let state = M.createState({ strategy: 'rotation', herd: 'mixed', stocking: 0.42 });
  let playing = false;
  let playTimer = null;
  let fireTimer = null;

  const map = document.getElementById('map');
  const spark = document.getElementById('sparkline');
  const ctx = map.getContext('2d');
  const sctx = spark.getContext('2d');

  function pct(n) {
    return Math.round(n * 100) + '';
  }

  function parcelColor(cell) {
    if (cell.burning) return '#ff7a2a';
    if (cell.burned) return '#3a2a22';
    const g = cell.grass;
    const s = cell.shrub;
    const d = cell.dry;
    if (cell.parcel === 'pasture') {
      const r = Math.round(150 + d * 70 - g * 40);
      const gg = Math.round(140 + g * 50 - d * 50);
      return 'rgb(' + r + ',' + gg + ',70)';
    }
    if (cell.parcel === 'forest') {
      const r = Math.round(40 + s * 50 + d * 30);
      const gg = Math.round(70 + g * 40 - d * 20);
      return 'rgb(' + r + ',' + gg + ',42)';
    }
    if (cell.parcel === 'firebreak') {
      const r = Math.round(190 + d * 30 - g * 20);
      const gg = Math.round(175 + g * 30 - d * 40);
      return 'rgb(' + r + ',' + gg + ',110)';
    }
    const r = Math.round(90 + s * 40);
    const gg = Math.round(78 + g * 20 - s * 10);
    return 'rgb(' + r + ',' + gg + ',48)';
  }

  function drawMap() {
    const w = map.width;
    const h = map.height;
    ctx.clearRect(0, 0, w, h);
    const cells = state.fire ? state.fire.cells : null;
    const cw = w / M.GRID_W;
    const ch = h / M.GRID_H;
    for (let y = 0; y < M.GRID_H; y++) {
      for (let x = 0; x < M.GRID_W; x++) {
        const id = M.cellParcel(x, y);
        const parcel = state.parcels[id];
        const cell = cells ? cells[y * M.GRID_W + x] : {
          parcel: id,
          grass: parcel.grass,
          shrub: parcel.shrub,
          dry: parcel.dry,
          burning: false,
          burned: parcel.burned > 0.45,
        };
        ctx.fillStyle = parcelColor(cell);
        ctx.fillRect(x * cw, y * ch, cw + 0.4, ch + 0.4);
        if (cell.parcel === 'forest' && !cell.burned && !cell.burning) {
          ctx.fillStyle = 'rgba(20, 36, 22, 0.28)';
          ctx.beginPath();
          ctx.arc(x * cw + cw * 0.5, y * ch + ch * 0.45, Math.min(cw, ch) * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
        if (cell.shrub > 0.45 && cell.parcel !== 'forest' && !cell.burned) {
          ctx.fillStyle = 'rgba(70, 52, 28, ' + (0.15 + cell.shrub * 0.35) + ')';
          ctx.fillRect(x * cw + 1, y * ch + ch * 0.55, cw - 2, ch * 0.35);
        }
      }
    }
    ctx.fillStyle = 'rgba(42, 36, 24, 0.82)';
    ctx.font = '12px Segoe UI, sans-serif';
    ctx.fillText('Maquis edge', 10, 18);
    ctx.fillText('Open pasture', 70, h * 0.42);
    ctx.fillText('Firebreak', w * 0.38, h * 0.52);
    ctx.fillText('Oak / pine understory', w * 0.58, h * 0.28);
    if (state.stocking > 0.05) {
      const n = Math.round(4 + state.stocking * 10);
      ctx.fillStyle = '#f4efe4';
      for (let i = 0; i < n; i++) {
        const px = 80 + (i * 37) % (w * 0.5);
        const py = 90 + (i * 23) % (h * 0.45);
        ctx.beginPath();
        ctx.ellipse(px, py, 5, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawSpark() {
    const w = spark.width;
    const h = spark.height;
    sctx.clearRect(0, 0, w, h);
    sctx.fillStyle = '#efe4cc';
    sctx.fillRect(0, 0, w, h);
    const hist = state.history;
    sctx.strokeStyle = '#d4c4a4';
    sctx.beginPath();
    sctx.moveTo(0, h * 0.5);
    sctx.lineTo(w, h * 0.5);
    sctx.stroke();
    if (!hist.length) return;
    sctx.strokeStyle = '#5c6b3a';
    sctx.lineWidth = 2;
    sctx.beginPath();
    hist.forEach(function (row, i) {
      const x = hist.length === 1 ? 8 : (i / (hist.length - 1)) * (w - 16) + 8;
      const y = h - 10 - row.multi * (h - 20);
      if (i === 0) sctx.moveTo(x, y);
      else sctx.lineTo(x, y);
    });
    sctx.stroke();
    sctx.lineWidth = 1;
  }

  function paintParcels() {
    const root = document.getElementById('parcels');
    root.replaceChildren();
    M.PARCELS.forEach(function (p) {
      const parcel = state.parcels[p.id];
      const card = document.createElement('article');
      card.className = 'parcel';
      card.innerHTML = '<h3>' + p.name + '</h3>' +
        '<p>Grass ' + pct(parcel.grass) + ' · shrub ' + pct(parcel.shrub) +
        '<br>Soil open ' + pct(parcel.soil) + ' · dry fuel ' + pct(parcel.fuel) + '</p>';
      root.appendChild(card);
    });
  }

  function paint() {
    const info = M.describe(state);
    document.getElementById('season-status').textContent =
      (state.fire && !state.fire.done ? 'Summer' : (state.viewSeason || state.season)) + ' · year ' + (state.viewYear || state.year) +
      (state.fire && !state.fire.done ? ' · fire running' : '');
    document.getElementById('story').textContent = info.text;
    document.getElementById('m-live').textContent = pct(info.scores.livestock);
    document.getElementById('m-safe').textContent = pct(info.scores.safety);
    document.getElementById('m-bio').textContent = pct((info.scores.biodiversity + info.scores.woodland) / 2);
    document.getElementById('m-multi').textContent = pct(info.scores.multi);
    document.getElementById('stock-out').textContent = state.stocking.toFixed(2);
    document.getElementById('stock').value = String(state.stocking);
    document.querySelectorAll('[data-strategy]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.strategy === state.strategy ? 'true' : 'false');
    });
    document.querySelectorAll('[data-herd]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.herd === state.herd ? 'true' : 'false');
    });
    paintParcels();
    drawMap();
    drawSpark();
  }

  function stopPlay() {
    playing = false;
    if (playTimer) clearTimeout(playTimer);
    playTimer = null;
    document.getElementById('play').setAttribute('aria-pressed', 'false');
    document.getElementById('play').textContent = 'Play';
  }

  function stopFire() {
    if (fireTimer) clearTimeout(fireTimer);
    fireTimer = null;
  }

  function tickPlay() {
    if (!playing) return;
    M.stepSeason(state);
    paint();
    playTimer = setTimeout(tickPlay, reduce ? 40 : 900);
  }

  function runFireAnim() {
    stopPlay();
    stopFire();
    while (state.viewSeason !== 'Summer') M.stepSeason(state);
    M.ignite(state);
    paint();
    if (reduce) {
      while (state.fire && !state.fire.done) M.stepFire(state);
      paint();
      return;
    }
    function tick() {
      if (!state.fire || state.fire.done) {
        fireTimer = null;
        paint();
        return;
      }
      M.stepFire(state);
      paint();
      fireTimer = setTimeout(tick, 120);
    }
    fireTimer = setTimeout(tick, 120);
  }

  document.getElementById('play').addEventListener('click', function () {
    if (playing) {
      stopPlay();
      return;
    }
    playing = true;
    document.getElementById('play').setAttribute('aria-pressed', 'true');
    document.getElementById('play').textContent = 'Pause';
    tickPlay();
  });

  document.getElementById('step').addEventListener('click', function () {
    stopPlay();
    stopFire();
    M.stepSeason(state);
    paint();
  });

  document.getElementById('spark').addEventListener('click', runFireAnim);

  document.getElementById('reset').addEventListener('click', function () {
    stopPlay();
    stopFire();
    const strategy = state.strategy;
    const herd = state.herd;
    state = M.createState({ strategy: strategy, herd: herd, stocking: M.STRATEGIES[strategy].stocking });
    paint();
  });

  document.querySelectorAll('[data-strategy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      M.applyPreset(state, btn.dataset.strategy);
      if (btn.dataset.strategy !== 'abandonment') {
        state.stocking = M.STRATEGIES[btn.dataset.strategy].stocking;
      }
      paint();
    });
  });

  document.querySelectorAll('[data-herd]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.herd = btn.dataset.herd;
      paint();
    });
  });

  document.getElementById('stock').addEventListener('input', function (ev) {
    state.stocking = Number(ev.target.value);
    if (state.stocking <= 0.001) state.strategy = 'abandonment';
    else if (state.strategy === 'abandonment') state.strategy = 'continuous';
    paint();
  });

  paint();
})();
