(function () {
  const Sim = window.ErgoStream;
  const Ablate = window.ErgoAblate;
  const SAMPLE = 12;
  const SEQ_COLORS = ['#3f7f7a', '#8a5a2a', '#2c4a6e', '#6b4c7a', '#1d4a34', '#8d4a4a'];

  const ram = document.getElementById('ram');
  const bandwidth = document.getElementById('bandwidth');
  const topk = document.getElementById('topk');
  const skew = document.getElementById('skew');
  const locality = document.getElementById('locality');
  const sequences = document.getElementById('sequences');
  const speed = document.getElementById('speed');
  const machinesEl = document.getElementById('machines');
  const lanesEl = document.getElementById('lanes');
  const tensorsEl = document.getElementById('tensors');

  const cells = [];
  let policy = 'lru';
  let mode = 'pipeline';
  let result = null;
  let compare = null;
  let cursor = 0;
  let timer = null;
  let frame = 0;
  const shown = [new Set(), new Set(), new Set()];
  const selected = [true, false, true, false, true, false];
  const clouds = Ablate.toyClouds();
  const tensors = Ablate.toyTensors();
  const direction = Ablate.refusalDirection(clouds.harmless, clouds.harmful);

  function config() {
    return Sim.sanitize({
      ramGb: Number(ram.value),
      bandwidthGbps: Number(bandwidth.value),
      topK: Number(topk.value),
      skew: Number(skew.value),
      locality: Number(locality.value),
      sequences: Number(sequences.value),
      policy: policy,
      mode: mode,
    });
  }

  function fmtTok(n) {
    if (!(n > 0)) return '0';
    if (n >= 100) return n.toFixed(0);
    if (n >= 10) return n.toFixed(1);
    if (n >= 1) return n.toFixed(2);
    return n.toFixed(3);
  }

  function fmtGb(n) {
    if (!(n > 0.05)) return '0';
    if (n >= 10) return n.toFixed(0);
    return n.toFixed(1);
  }

  function steadySteps() {
    if (!result) return [];
    return result.steps.filter(function (step) { return step.token >= 1; });
  }

  function buildGrid() {
    machinesEl.replaceChildren();
    cells.length = 0;
    const cfg = config();
    const boxes = cfg.mode === 'pipeline' ? Sim.MACHINES : 1;
    for (let box = 0; box < boxes; box++) {
      const card = document.createElement('div');
      card.className = 'box';
      card.dataset.box = String(box);
      const label = document.createElement('p');
      label.className = 'box-label';
      const layers = Sim.layersFor(cfg.mode, box);
      const first = layers[0] + 1;
      const last = layers[layers.length - 1] + 1;
      const slots = result ? result.slots[box] : Sim.capacitySlots(Sim.ramShares(cfg)[box]);
      label.textContent = boxes === 1
        ? 'One box · layers 1–12 · ' + slots + ' slots'
        : 'Box ' + (box + 1) + ' · layers ' + first + '–' + last + ' · ' + slots + ' slots';
      const grid = document.createElement('div');
      grid.className = 'grid';
      layers.forEach(function (layer) {
        for (let expert = 0; expert < Sim.EXPERTS; expert++) {
          const cell = document.createElement('i');
          cell.className = 'cell';
          cell.dataset.key = Sim.keyOf(layer, expert);
          cell.dataset.box = String(box);
          grid.appendChild(cell);
          cells.push(cell);
        }
      });
      card.append(label, grid);
      machinesEl.appendChild(card);
    }
  }

  function paint(step) {
    const hits = Object.create(null);
    const misses = Object.create(null);
    if (step) {
      step.hits.forEach(function (key) { hits[key] = true; });
      step.misses.forEach(function (key) { misses[key] = true; });
      shown[step.machine] = new Set(step.resident);
    }
    cells.forEach(function (cell) {
      const key = cell.dataset.key;
      const box = Number(cell.dataset.box);
      let name = 'cell';
      if (shown[box] && shown[box].has(key)) name += ' ram';
      if (hits[key]) name += ' hit';
      if (misses[key]) name += ' load';
      cell.className = name;
    });
    const cards = machinesEl.querySelectorAll('.box');
    cards.forEach(function (card, index) {
      card.classList.toggle('busy', !!(step && step.machine === index));
    });
    const line = document.getElementById('token-line');
    if (!step) {
      line.textContent = 'Press Play. Each step is one box working on one token.';
      return;
    }
    const where = config().mode === 'pipeline' ? 'Box ' + (step.machine + 1) : 'One box';
    line.textContent = 'Token ' + (step.token + 1) + ' · ' + step.word +
      ' · sequence ' + (step.seq + 1) + ' · ' + where +
      ' · ' + step.hits.length + ' from RAM, ' + step.misses.length + ' from the SSD.';
  }

  function drawLanes() {
    lanesEl.replaceChildren();
    const steps = steadySteps();
    if (!steps.length) return;
    let t0 = Infinity;
    let t1 = 0;
    steps.forEach(function (step) {
      if (step.start < t0) t0 = step.start;
      if (step.end > t1) t1 = step.end;
    });
    const span = Math.max(t1 - t0, 1e-9);
    const boxes = config().mode === 'pipeline' ? Sim.MACHINES : 1;
    const used = [];
    for (let box = 0; box < boxes; box++) {
      const name = document.createElement('p');
      name.className = 'lane-name';
      name.textContent = boxes === 1 ? 'One box' : 'Box ' + (box + 1);
      const lane = document.createElement('div');
      lane.className = 'lane';
      steps.forEach(function (step) {
        if (step.machine !== box) return;
        const bar = document.createElement('i');
        bar.style.left = ((step.start - t0) / span * 100) + '%';
        bar.style.width = Math.max(0.6, (step.end - step.start) / span * 100) + '%';
        bar.style.background = SEQ_COLORS[step.seq % SEQ_COLORS.length];
        bar.title = 'Sequence ' + (step.seq + 1) + ', token ' + (step.token + 1);
        lane.appendChild(bar);
        used[step.seq] = true;
      });
      lanesEl.append(name, lane);
    }
    const key = document.getElementById('lane-key');
    key.replaceChildren();
    used.forEach(function (on, seq) {
      if (!on) return;
      const item = document.createElement('span');
      const swatch = document.createElement('i');
      swatch.className = 'swatch';
      swatch.style.background = SEQ_COLORS[seq % SEQ_COLORS.length];
      swatch.style.borderColor = SEQ_COLORS[seq % SEQ_COLORS.length];
      item.append(swatch, document.createTextNode('Sequence ' + (seq + 1)));
      key.appendChild(item);
    });
  }

  function renderMeters() {
    const steady = result.steady;
    const cfg = result.config;
    document.getElementById('tok-num').textContent = fmtTok(steady.tokensPerSec);
    document.getElementById('hit-num').textContent = Math.round(steady.hitRate * 100) + '%';
    document.getElementById('gb-num').textContent = fmtGb(steady.gbPerToken);
    document.getElementById('overlap-num').textContent = '×' + steady.speedup.toFixed(2);
    const shares = Sim.ramShares(cfg);
    const slotText = result.slots.map(function (n) { return n; }).join(' + ');
    const expertGb = (Sim.EXPERT_BYTES / 1e9).toFixed(2);
    document.getElementById('setup-line').textContent =
      'Each slot stands in for ' + expertGb + ' GB. This RAM holds ' + slotText +
      ' slots' + (cfg.mode === 'pipeline' ? ', split across the boxes (' + shares[0].toFixed(0) + ' GB each).' : '.') +
      ' Meters skip the first token of each sequence. ' +
      (cfg.mode === 'one' ? 'The sequences slider applies once three boxes are on.' : 'Sequences in flight: ' + cfg.sequences + '.');

    const compareLine = document.getElementById('compare-line');
    if (cfg.mode !== 'pipeline' || !compare) {
      compareLine.textContent = 'One box walks every layer on its own SSD. Turn on three boxes to split the layers. With one sequence, pipelining does not raise throughput: the other boxes wait.';
      return;
    }
    const solo = compare.one.steady;
    const triple = compare.three.steady;
    compareLine.textContent =
      'Same settings, after the first token. One sequence: ' + fmtTok(solo.tokensPerSec) +
      ' tok/s, overlap ×' + solo.speedup.toFixed(2) +
      '. Three sequences: ' + fmtTok(triple.tokensPerSec) +
      ' tok/s, overlap ×' + triple.speedup.toFixed(2) +
      '. The boxes are busy together ' + Math.round(triple.overlap * 100) +
      '% of that sample. One sequence stays at ×1, because a token still has to leave box 1 before box 2 can start it.';
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    document.getElementById('play').textContent = 'Play';
    document.getElementById('play').setAttribute('aria-pressed', 'false');
  }

  function showCursor() {
    const steps = steadySteps();
    if (!steps.length) return;
    cursor = ((cursor % steps.length) + steps.length) % steps.length;
    paint(steps[cursor]);
  }

  function play() {
    stop();
    const steps = steadySteps();
    if (!steps.length) return;
    document.getElementById('play').textContent = 'Pause';
    document.getElementById('play').setAttribute('aria-pressed', 'true');
    const pace = Math.max(1, Number(speed.value) || 1);
    timer = setInterval(function () {
      cursor += 1;
      if (cursor >= steps.length) cursor = 0;
      showCursor();
    }, Math.max(40, Math.round(220 / pace)));
  }

  function rerun() {
    const token = ++frame;
    const cfg = config();
    result = Sim.run(cfg, SAMPLE);
    compare = cfg.mode === 'pipeline'
      ? {
        one: cfg.sequences === 1 ? result : Sim.run(Object.assign({}, cfg, { sequences: 1 }), SAMPLE),
        three: cfg.sequences === 3 ? result : Sim.run(Object.assign({}, cfg, { sequences: 3 }), SAMPLE),
      }
      : null;
    if (token !== frame) return;
    shown.forEach(function (set) { set.clear(); });
    result.resident.forEach(function (keys, index) {
      shown[index] = new Set(keys);
    });
    buildGrid();
    cursor = 0;
    const steps = steadySteps();
    paint(steps.length ? steps[0] : null);
    drawLanes();
    renderMeters();
    if (document.getElementById('play').getAttribute('aria-pressed') === 'true') play();
  }

  function outputs() {
    const cfg = config();
    const shares = Sim.ramShares(cfg);
    document.getElementById('ram-out').textContent = cfg.ramGb + ' GB';
    document.getElementById('bandwidth-out').textContent = cfg.bandwidthGbps.toFixed(1) + ' GB/s';
    document.getElementById('topk-out').textContent = String(cfg.topK);
    document.getElementById('skew-out').textContent = cfg.skew.toFixed(2);
    document.getElementById('locality-out').textContent = cfg.locality.toFixed(2);
    document.getElementById('sequences-out').textContent = String(cfg.sequences);
    document.getElementById('speed-out').textContent = speed.value + '×';
    document.getElementById('mode-pipeline').setAttribute('aria-pressed', cfg.mode === 'pipeline' ? 'true' : 'false');
    document.getElementById('mode-one').setAttribute('aria-pressed', cfg.mode === 'one' ? 'true' : 'false');
    document.querySelectorAll('[data-policy]').forEach(function (button) {
      button.setAttribute('aria-pressed', button.dataset.policy === cfg.policy ? 'true' : 'false');
    });
    void shares;
  }

  function schedule() {
    outputs();
    if (schedule.pending) return;
    schedule.pending = true;
    requestAnimationFrame(function () {
      schedule.pending = false;
      rerun();
    });
  }

  [ram, bandwidth, topk, skew, locality, sequences].forEach(function (input) {
    input.addEventListener('input', function () {
      stop();
      schedule();
    });
  });
  speed.addEventListener('input', function () {
    outputs();
    if (timer) play();
  });

  document.getElementById('mode-pipeline').addEventListener('click', function () {
    mode = 'pipeline';
    stop();
    schedule();
  });
  document.getElementById('mode-one').addEventListener('click', function () {
    mode = 'one';
    stop();
    schedule();
  });
  document.querySelectorAll('[data-policy]').forEach(function (button) {
    button.addEventListener('click', function () {
      policy = button.dataset.policy;
      stop();
      schedule();
    });
  });
  document.getElementById('play').addEventListener('click', function () {
    if (timer) stop();
    else play();
  });
  document.getElementById('step').addEventListener('click', function () {
    stop();
    cursor += 1;
    showCursor();
  });
  document.getElementById('reset').addEventListener('click', function () {
    stop();
    ram.value = Sim.DEFAULTS.ramGb;
    bandwidth.value = Sim.DEFAULTS.bandwidthGbps;
    topk.value = Sim.DEFAULTS.topK;
    skew.value = Sim.DEFAULTS.skew;
    locality.value = Sim.DEFAULTS.locality;
    sequences.value = Sim.DEFAULTS.sequences;
    speed.value = 2;
    policy = Sim.DEFAULTS.policy;
    mode = Sim.DEFAULTS.mode;
    schedule();
  });

  document.addEventListener('keydown', function (event) {
    if (event.target.matches('input, textarea, button')) return;
    if (event.key === ' ') {
      event.preventDefault();
      if (timer) stop();
      else play();
    }
  });

  function mapX(x) { return 160 + x * 52; }
  function mapY(y) { return 110 - y * 52; }

  function drawClouds() {
    const group = document.getElementById('clouds');
    const arrow = document.getElementById('arrow');
    group.replaceChildren();
    arrow.replaceChildren();
    function dots(points, color) {
      points.forEach(function (point) {
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', mapX(point[0]).toFixed(1));
        dot.setAttribute('cy', mapY(point[1]).toFixed(1));
        dot.setAttribute('r', '4');
        dot.setAttribute('fill', color);
        group.appendChild(dot);
      });
    }
    dots(clouds.harmless, '#3f7f7a');
    dots(clouds.harmful, '#8c3a32');
    const from = Ablate.mean(clouds.harmless);
    const to = Ablate.mean(clouds.harmful);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', mapX(from[0]).toFixed(1));
    line.setAttribute('y1', mapY(from[1]).toFixed(1));
    line.setAttribute('x2', mapX(to[0]).toFixed(1));
    line.setAttribute('y2', mapY(to[1]).toFixed(1));
    line.setAttribute('stroke', '#14213d');
    line.setAttribute('stroke-width', '2');
    arrow.appendChild(line);
    const sample = clouds.harmful[0];
    const moved = Ablate.projectOut(sample, direction);
    const before = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    before.setAttribute('cx', mapX(sample[0]).toFixed(1));
    before.setAttribute('cy', mapY(sample[1]).toFixed(1));
    before.setAttribute('r', '6');
    before.setAttribute('fill', 'none');
    before.setAttribute('stroke', '#14213d');
    before.setAttribute('stroke-width', '1.5');
    const after = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    after.setAttribute('cx', mapX(moved[0]).toFixed(1));
    after.setAttribute('cy', mapY(moved[1]).toFixed(1));
    after.setAttribute('r', '6');
    after.setAttribute('fill', '#14213d');
    const hop = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    hop.setAttribute('x1', mapX(sample[0]).toFixed(1));
    hop.setAttribute('y1', mapY(sample[1]).toFixed(1));
    hop.setAttribute('x2', mapX(moved[0]).toFixed(1));
    hop.setAttribute('y2', mapY(moved[1]).toFixed(1));
    hop.setAttribute('stroke', '#14213d');
    hop.setAttribute('stroke-dasharray', '3 3');
    arrow.append(hop, before, after);
  }

  function tensorSvg(matrix, edited) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 80 56');
    matrix.forEach(function (row, index) {
      const x = 12 + (index % 2) * 36;
      const y = 14 + Math.floor(index / 2) * 26;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', String(x));
      line.setAttribute('y1', String(y));
      line.setAttribute('x2', (x + row[0] * 14).toFixed(1));
      line.setAttribute('y2', (y - row[1] * 14).toFixed(1));
      line.setAttribute('stroke', edited ? '#3f7f7a' : '#14213d');
      line.setAttribute('stroke-width', '1.6');
      svg.appendChild(line);
    });
    return svg;
  }

  function drawTensors() {
    const edited = Ablate.ablate(tensors, direction, selected);
    const changed = Ablate.changedTensors(tensors, edited);
    tensorsEl.replaceChildren();
    edited.forEach(function (matrix, index) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tensor';
      button.setAttribute('aria-pressed', selected[index] ? 'true' : 'false');
      button.append(tensorSvg(matrix, selected[index]), document.createTextNode('W' + (index + 1)));
      button.addEventListener('click', function () {
        selected[index] = !selected[index];
        drawTensors();
      });
      tensorsEl.appendChild(button);
    });
    document.getElementById('tensor-count').textContent =
      changed + ' of these 6 tensors change. The post says the abliteration changed 39 BF16 tensors. Matrices left off are copied through unchanged.';
  }

  drawClouds();
  drawTensors();
  schedule();
})();
