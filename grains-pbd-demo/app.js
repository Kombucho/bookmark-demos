(function () {
  if (typeof document === 'undefined') return;
  const G = window.GrainsPBD;
  const canvas = document.getElementById('view');
  const ctx = canvas.getContext('2d');
  const sim = G.createSim({ width: 720, height: 520, radius: 3.15 });

  const els = {
    wetness: document.getElementById('wetness'),
    iterations: document.getElementById('iterations'),
    friction: document.getElementById('friction'),
    wetOut: document.getElementById('wet-out'),
    iterOut: document.getElementById('iter-out'),
    fricOut: document.getElementById('fric-out'),
    overlay: document.getElementById('overlay'),
    drop: document.getElementById('drop'),
    tiltLeft: document.getElementById('tilt-left'),
    tiltRight: document.getElementById('tilt-right'),
    reset: document.getElementById('reset'),
    angle: document.getElementById('angle'),
    pairs: document.getElementById('pairs'),
    naive: document.getElementById('naive'),
    stats: document.getElementById('stats'),
    status: document.getElementById('status'),
    hoverNote: document.getElementById('hover-note'),
  };

  let overlay = false;
  let hover = { x: 0, y: 0, inside: false };
  let pointer = null;
  let fps = 60;
  let lastFrame = performance.now();
  let frames = 0;
  let fpsStamp = lastFrame;
  let pouring = false;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 720;
    const cssH = cssW * (sim.height / sim.width);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.height = cssH + 'px';
    ctx.setTransform(dpr * (cssW / sim.width), 0, 0, dpr * (cssH / sim.height), 0, 0);
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (sim.width / rect.width),
      y: (event.clientY - rect.top) * (sim.height / rect.height),
    };
  }

  function syncControls() {
    sim.setWetness(Number(els.wetness.value));
    sim.setIterations(Number(els.iterations.value));
    sim.setFriction(Number(els.friction.value));
    els.wetOut.textContent = Number(els.wetness.value).toFixed(2);
    els.iterOut.textContent = String(els.iterations.value);
    els.fricOut.textContent = Number(els.friction.value).toFixed(2);
  }

  function grainColor(i, wet) {
    const h = sim.hue[i];
    const dry = [214, 168, 86];
    const damp = [168, 112, 52];
    const t = wet;
    const r = dry[0] + (damp[0] - dry[0]) * t + (h - 0.5) * 18;
    const g = dry[1] + (damp[1] - dry[1]) * t + (h - 0.5) * 12;
    const b = dry[2] + (damp[2] - dry[2]) * t;
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }

  function draw() {
    const w = sim.width;
    const h = sim.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#efe4cf';
    ctx.fillRect(0, 0, w, h);

    const b = sim.bounds;
    ctx.fillStyle = '#e4d3b4';
    ctx.fillRect(b.left, b.top, b.right - b.left, b.floor - b.top);
    ctx.strokeStyle = '#8a7048';
    ctx.lineWidth = 3;
    ctx.strokeRect(b.left, b.top, b.right - b.left, b.floor - b.top);

    if (sim.box) {
      ctx.fillStyle = '#5c4a32';
      ctx.fillRect(sim.box.x, sim.box.y, sim.box.w, sim.box.h);
    }

    const wet = sim.wetness;
    const r = sim.radius;
    if (overlay) {
      const grid = sim.grid();
      ctx.strokeStyle = 'rgba(90, 70, 40, 0.18)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= grid.cols; x++) {
        ctx.beginPath();
        ctx.moveTo(x * grid.size, 0);
        ctx.lineTo(x * grid.size, h);
        ctx.stroke();
      }
      for (let y = 0; y <= grid.rows; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * grid.size);
        ctx.lineTo(w, y * grid.size);
        ctx.stroke();
      }
    }

    let info = null;
    if (overlay && hover.inside) {
      const idx = sim.nearestGrain(hover.x, hover.y);
      if (idx >= 0) info = sim.neighborsOf(idx);
    } else if (overlay && pointer) {
      const idx = sim.nearestGrain(pointer.x, pointer.y);
      if (idx >= 0) info = sim.neighborsOf(idx);
    }

    if (info) {
      const grid = sim.grid();
      ctx.fillStyle = 'rgba(196, 92, 38, 0.12)';
      info.cells.forEach(function (cell) {
        ctx.fillRect(cell.cx * grid.size, cell.cy * grid.size, grid.size, grid.size);
      });
    }

    for (let i = 0; i < sim.count; i++) {
      ctx.beginPath();
      ctx.fillStyle = grainColor(i, wet);
      if (overlay) {
        const cell = sim.cellOf[i] || 0;
        const shade = 70 + (cell * 37) % 90;
        ctx.fillStyle = 'rgb(' + (150 + shade / 4) + ',' + shade + ', 48)';
      }
      ctx.arc(sim.px[i], sim.py[i], r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (info) {
      ctx.strokeStyle = 'rgba(140, 48, 24, 0.7)';
      ctx.lineWidth = 1;
      info.neighbors.forEach(function (j) {
        ctx.beginPath();
        ctx.moveTo(sim.px[info.index], sim.py[info.index]);
        ctx.lineTo(sim.px[j], sim.py[j]);
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.fillStyle = '#9b2f2f';
      ctx.arc(sim.px[info.index], sim.py[info.index], r + 1.4, 0, Math.PI * 2);
      ctx.fill();
      els.hoverNote.hidden = false;
      els.hoverNote.textContent = 'Grain ' + info.index + ' checks ' + info.checks + ' neighbours in ' + info.cells.length + ' cells, ' + info.neighbors.length + ' inside the search radius.';
    } else {
      els.hoverNote.hidden = true;
    }

    const angle = sim.measureAngle();
    if (angle.degrees > 1) {
      ctx.strokeStyle = 'rgba(92, 48, 24, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(angle.leftX, angle.leftY);
      ctx.lineTo(angle.peakX, angle.peakY);
      ctx.lineTo(angle.rightX, angle.rightY);
      ctx.stroke();
    }

    els.angle.textContent = angle.degrees.toFixed(1) + '°';
    els.pairs.textContent = sim.pairChecks.toLocaleString();
    els.naive.textContent = Math.round(sim.naivePairs()).toLocaleString();
    els.stats.textContent = sim.count + ' · ' + fps.toFixed(0);
  }

  function tick(now) {
    const dt = Math.min(0.033, (now - lastFrame) / 1000);
    lastFrame = now;
    frames++;
    if (now - fpsStamp > 400) {
      fps = frames * 1000 / (now - fpsStamp);
      frames = 0;
      fpsStamp = now;
    }
    if (pouring && pointer) {
      sim.spawnDisk(pointer.x, pointer.y, 10, 16);
    }
    sim.step(1 / 60);
    draw();
    requestAnimationFrame(tick);
  }

  function onPointerDown(event) {
    canvas.setPointerCapture(event.pointerId);
    const p = canvasPoint(event);
    pointer = { x: p.x, y: p.y, id: event.pointerId, dragged: false, sx: p.x, sy: p.y };
    pouring = true;
    event.preventDefault();
  }

  function onPointerMove(event) {
    const p = canvasPoint(event);
    hover.x = p.x;
    hover.y = p.y;
    hover.inside = true;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = p.x - pointer.x;
    const dy = p.y - pointer.y;
    if (Math.hypot(p.x - pointer.sx, p.y - pointer.sy) > 8) {
      pointer.dragged = true;
      pouring = false;
      sim.push(p.x, p.y, dx, dy, 28);
    }
    pointer.x = p.x;
    pointer.y = p.y;
    event.preventDefault();
  }

  function onPointerUp(event) {
    if (pointer && pointer.id === event.pointerId) {
      if (!pointer.dragged) sim.spawnDisk(pointer.x, pointer.y, 18, 18);
      pointer = null;
      pouring = false;
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', function () { hover.inside = false; });
  canvas.addEventListener('pointerenter', function (event) {
    const p = canvasPoint(event);
    hover.x = p.x;
    hover.y = p.y;
    hover.inside = true;
  });

  ['input', 'change'].forEach(function (name) {
    els.wetness.addEventListener(name, syncControls);
    els.iterations.addEventListener(name, syncControls);
    els.friction.addEventListener(name, syncControls);
  });
  els.overlay.addEventListener('change', function () {
    overlay = els.overlay.checked;
    els.status.textContent = overlay
      ? 'Neighbour search is on. Hover or tap a grain to see the cells it checks.'
      : 'Overlay off. Hold to pour, drag to push.';
  });
  els.drop.addEventListener('click', function () {
    sim.dropBox();
    els.status.textContent = 'A box drops into the pile.';
  });
  els.tiltLeft.addEventListener('click', function () {
    sim.nudgeTilt(-0.12);
    els.status.textContent = 'Container tilted. Gravity now leans left.';
  });
  els.tiltRight.addEventListener('click', function () {
    sim.nudgeTilt(0.12);
    els.status.textContent = 'Container tilted. Gravity now leans right.';
  });
  els.reset.addEventListener('click', function () {
    els.wetness.value = '0';
    els.iterations.value = '5';
    els.friction.value = '0.55';
    syncControls();
    sim.reset();
    els.status.textContent = 'Pile reset. Dry sand is settling again.';
  });

  window.addEventListener('resize', resize);
  syncControls();
  resize();
  requestAnimationFrame(tick);
})();
