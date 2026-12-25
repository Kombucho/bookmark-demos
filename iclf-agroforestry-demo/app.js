(function () {
  if (typeof document === 'undefined') return;
  const P = window.IclfParcel;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const farm = document.getElementById('farm');
  const fctx = farm.getContext('2d');
  const yieldCanvas = document.getElementById('yield');
  const yctx = yieldCanvas.getContext('2d');
  const socCanvas = document.getElementById('soc');
  const sctx = socCanvas.getContext('2d');

  let state = P.createState('iclf');
  let tick = 0;
  let raf = 0;

  function pressed(selector, attr, value) {
    document.querySelectorAll(selector).forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute(attr) === value ? 'true' : 'false');
    });
  }

  function drawFarm() {
    const pic = P.picture(state);
    const layout = pic.layout;
    const w = farm.width;
    const h = farm.height;
    fctx.clearRect(0, 0, w, h);

    const sky = state.heatwave ? '#f0c9a0' : state.season === 'Winter' ? '#d5e0ea' : '#cfe4f2';
    fctx.fillStyle = sky;
    fctx.fillRect(0, 0, w, 168);

    fctx.fillStyle = '#8fb56a';
    fctx.fillRect(0, 150, w, 70);

    const bands = 8;
    for (let i = 0; i < bands; i += 1) {
      const x = 20 + i * ((w - 40) / bands);
      const crop = i % 2 === 0 && state.preset !== 'pasture';
      fctx.fillStyle = crop ? '#d4b56a' : '#7da35a';
      if (state.preset === 'monoculture') fctx.fillStyle = '#d4b56a';
      fctx.fillRect(x, 156, (w - 40) / bands - 6, 58);
    }

    const alleys = Math.max(layout.alleys, state.shade > 0 ? 3 : 0);
    for (let i = 0; i < alleys; i += 1) {
      const x = 50 + i * ((w - 100) / Math.max(1, alleys - 1 || 1));
      fctx.fillStyle = 'rgba(20, 40, 18, ' + (0.08 + state.shade / 180) + ')';
      fctx.beginPath();
      fctx.ellipse(x, 168, 28 + state.shade * 0.4, 16, 0, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = '#5a3a22';
      fctx.fillRect(x - 3, 118, 6, 40);
      fctx.fillStyle = '#2f6b3a';
      fctx.beginPath();
      fctx.arc(x, 108, 16 + state.shade * 0.25, 0, Math.PI * 2);
      fctx.fill();
    }

    const cattle = layout.cattle;
    for (let i = 0; i < cattle; i += 1) {
      const cx = 70 + ((i * 97 + tick * (reduce ? 0 : 0.4)) % (w - 140));
      const cy = 188 + (i % 3) * 8;
      fctx.fillStyle = '#8a4b2f';
      fctx.beginPath();
      fctx.ellipse(cx, cy, 12, 6.5, 0, 0, Math.PI * 2);
      fctx.fill();
      fctx.beginPath();
      fctx.ellipse(cx + 11, cy - 3, 5, 3.5, 0.2, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillRect(cx - 8, cy + 4, 2, 5);
      fctx.fillRect(cx + 4, cy + 4, 2, 5);
    }

    // cross-section
    fctx.fillStyle = '#cbb48a';
    fctx.fillRect(0, 220, w, 28);
    fctx.fillStyle = '#8a6844';
    fctx.fillRect(0, 248, w, 70);
    const socH = 18 + layout.socDepth * 80;
    fctx.fillStyle = '#3d2a1c';
    fctx.fillRect(0, 248, w, socH);
    fctx.fillStyle = '#5a4030';
    fctx.fillRect(0, 318, w, 102);

    fctx.strokeStyle = '#d9c7a2';
    fctx.lineWidth = 2;
    layout.roots.forEach(function (depth, i) {
      const x = 80 + i * 180;
      fctx.beginPath();
      fctx.moveTo(x, 220);
      fctx.quadraticCurveTo(x + 12, 220 + depth * 40, x - 8, 220 + depth * 70);
      fctx.stroke();
    });

    if (!reduce) {
      const flows = [
        { color: '#c4a15a', y: 236, label: 'manure N/P' },
        { color: '#2f6b3a', y: 200, label: 'litterfall' },
        { color: '#7dd3fc', y: 280, label: 'root exudates' },
        { color: '#86efac', y: 168, label: 'forage uptake' },
      ];
      flows.forEach(function (flow, fi) {
        for (let k = 0; k < 7; k += 1) {
          const x = ((tick * (1.2 + fi * 0.3) + k * 130) % (w + 20)) - 10;
          fctx.fillStyle = flow.color;
          fctx.beginPath();
          fctx.arc(x, flow.y + Math.sin((tick + k) / 8) * 4, 3.2, 0, Math.PI * 2);
          fctx.fill();
        }
      });
    }

    fctx.fillStyle = '#1c2418';
    fctx.font = '12px Segoe UI, system-ui, sans-serif';
    fctx.fillText('Parcel plan · ' + P.AREA_HA + ' ha · ' + state.season, 16, 22);
    fctx.fillText('Cross-section · roots and SOC', 16, 242);
    if (state.heatwave) {
      fctx.fillStyle = '#b4332a';
      fctx.fillText('Heatwave / drought', w - 150, 22);
    }
  }

  function drawYield() {
    const pic = P.picture(state);
    const w = yieldCanvas.width;
    const h = yieldCanvas.height;
    yctx.clearRect(0, 0, w, h);
    yctx.fillStyle = '#eef5e8';
    yctx.fillRect(0, 0, w, h);
    const pad = 28;
    const maxY = 12;
    yctx.strokeStyle = '#c5d2bc';
    yctx.beginPath();
    yctx.moveTo(pad, pad);
    yctx.lineTo(pad, h - pad);
    yctx.lineTo(w - pad, h - pad);
    yctx.stroke();
    function plot(key, color) {
      yctx.beginPath();
      yctx.strokeStyle = color;
      yctx.lineWidth = 2;
      pic.curve.forEach(function (pt, i) {
        const x = pad + (pt.shade / 45) * (w - pad * 2);
        const y = h - pad - (pt[key] / maxY) * (h - pad * 2);
        if (i === 0) yctx.moveTo(x, y);
        else yctx.lineTo(x, y);
      });
      yctx.stroke();
    }
    plot('forage', '#2f6b3a');
    plot('crop', '#c4a15a');
    const mx = pad + (state.shade / 45) * (w - pad * 2);
    yctx.strokeStyle = '#1c2418';
    yctx.beginPath();
    yctx.moveTo(mx, pad);
    yctx.lineTo(mx, h - pad);
    yctx.stroke();
    yctx.fillStyle = '#5b6754';
    yctx.font = '11px Segoe UI, system-ui, sans-serif';
    yctx.fillText('0%', pad, h - 8);
    yctx.fillText('45%', w - pad - 24, h - 8);
    yctx.fillStyle = '#2f6b3a';
    yctx.fillText('forage', pad + 8, pad + 4);
    yctx.fillStyle = '#8a6a28';
    yctx.fillText('crop', pad + 58, pad + 4);
  }

  function drawSoc() {
    const series = P.socSeries(state);
    const w = socCanvas.width;
    const h = socCanvas.height;
    sctx.clearRect(0, 0, w, h);
    sctx.fillStyle = '#eef5e8';
    sctx.fillRect(0, 0, w, h);
    const pad = 28;
    sctx.strokeStyle = '#c5d2bc';
    sctx.beginPath();
    sctx.moveTo(pad, pad);
    sctx.lineTo(pad, h - pad);
    sctx.lineTo(w - pad, h - pad);
    sctx.stroke();
    const socMin = 20;
    const socMax = 80;
    sctx.beginPath();
    sctx.strokeStyle = '#3d2a1c';
    sctx.lineWidth = 2;
    series.forEach(function (pt, i) {
      const x = pad + (pt.year / 10) * (w - pad * 2);
      const y = h - pad - ((pt.soc - socMin) / (socMax - socMin)) * (h - pad * 2);
      if (i === 0) sctx.moveTo(x, y);
      else sctx.lineTo(x, y);
    });
    sctx.stroke();
    sctx.beginPath();
    sctx.strokeStyle = '#2a6f8f';
    series.forEach(function (pt, i) {
      const x = pad + (pt.year / 10) * (w - pad * 2);
      const g = Math.max(-2, Math.min(6, pt.ghg));
      const y = h - pad - ((g + 2) / 8) * (h - pad * 2);
      if (i === 0) sctx.moveTo(x, y);
      else sctx.lineTo(x, y);
    });
    sctx.stroke();
    sctx.fillStyle = '#3d2a1c';
    sctx.font = '11px Segoe UI, system-ui, sans-serif';
    sctx.fillText('SOC t/ha', pad + 8, pad + 4);
    sctx.fillStyle = '#2a6f8f';
    sctx.fillText('net GHG', pad + 78, pad + 4);
    sctx.fillStyle = '#5b6754';
    sctx.fillText('year 0', pad, h - 8);
    sctx.fillText('year 10', w - pad - 40, h - 8);
  }

  function renderMeters() {
    const m = P.metrics(state);
    document.getElementById('m-thi').textContent = m.thi.toFixed(1);
    document.getElementById('m-forage').textContent = m.forage.toFixed(2);
    document.getElementById('m-crop').textContent = m.crop.toFixed(2);
    document.getElementById('m-ghg').textContent = m.ghg.toFixed(2);
    document.getElementById('m-comfort').textContent = m.comfortScore + ' · ' + m.comfort;
    document.getElementById('m-income').textContent = String(m.income);
    document.getElementById('m-temp').textContent = m.airTemp.toFixed(1) + '°C';
    document.getElementById('m-yield').textContent = String(m.yieldIndex);
    document.getElementById('story').textContent =
      state.heatwave
        ? 'Heatwave on. Shade is doing thermal work; watch the yield marker against the sweet spot.'
        : m.comfort + ' cattle under ' + state.shade + '% shade in ' + state.season + '.';
    document.getElementById('parcel-status').textContent =
      P.PRESETS[state.preset].name + ' · ' + state.stocking.toFixed(2) + ' AU/ha · ' +
      (state.noTill ? 'no-till' : 'tilled');
  }

  function renderControls() {
    pressed('[data-preset]', 'data-preset', state.preset);
    pressed('[data-season]', 'data-season', state.season);
    document.getElementById('shade').value = String(state.shade);
    document.getElementById('shade-out').textContent = String(state.shade);
    document.getElementById('stock').value = String(state.stocking);
    document.getElementById('stock-out').textContent = state.stocking.toFixed(2);
    document.getElementById('notill').checked = !!state.noTill;
    document.getElementById('heat').checked = !!state.heatwave;
  }

  function render() {
    renderControls();
    renderMeters();
    drawFarm();
    drawYield();
    drawSoc();
  }

  function loop() {
    tick += 1;
    drawFarm();
    raf = window.requestAnimationFrame(loop);
  }

  document.querySelectorAll('[data-preset]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state = P.applyPreset(state, btn.getAttribute('data-preset'));
      render();
    });
  });
  document.querySelectorAll('[data-season]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state = P.setControl(state, { season: btn.getAttribute('data-season') });
      render();
    });
  });
  document.getElementById('shade').addEventListener('input', function (evt) {
    state = P.setControl(state, { shade: Number(evt.target.value) });
    render();
  });
  document.getElementById('stock').addEventListener('input', function (evt) {
    state = P.setControl(state, { stocking: Number(evt.target.value) });
    render();
  });
  document.getElementById('notill').addEventListener('change', function (evt) {
    state = P.setControl(state, { noTill: evt.target.checked });
    render();
  });
  document.getElementById('heat').addEventListener('change', function (evt) {
    state = P.setControl(state, { heatwave: evt.target.checked });
    render();
  });

  render();
  if (!reduce) loop();
})();
