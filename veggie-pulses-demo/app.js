(function () {
  if (typeof document === 'undefined') return;
  const V = window.VeggiePulses;

  const state = {
    crop: 'iceberg',
    sector: 'peas',
    lab: 'tomatoes',
    acreage: 1,
    yieldFactor: 1,
    rain: 'normal',
  };

  const svg = document.getElementById('chart');
  const NS = 'http://www.w3.org/2000/svg';

  function el(name, attrs) {
    const node = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }

  function xScale(x) {
    const r = V.axisRange();
    return 56 + ((x - r.xMin) / (r.xMax - r.xMin)) * 552;
  }

  function yScale(y) {
    const r = V.axisRange();
    return 28 + ((r.yMax - y) / (r.yMax - r.yMin)) * 340;
  }

  function drawChart() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const r = V.axisRange();
    const x0 = xScale(0);
    const y0 = yScale(0);
    svg.appendChild(el('rect', { x: 56, y: 28, width: x0 - 56, height: y0 - 28, fill: '#d9e4ef' }));
    svg.appendChild(el('rect', { x: x0, y: 28, width: 608 - x0, height: y0 - 28, fill: '#f3e2b8' }));
    svg.appendChild(el('rect', { x: 56, y: y0, width: x0 - 56, height: 368 - y0, fill: '#ead9d4' }));
    svg.appendChild(el('rect', { x: x0, y: y0, width: 608 - x0, height: 368 - y0, fill: '#dcead4' }));
    svg.appendChild(el('line', { x1: 56, y1: y0, x2: 608, y2: y0, stroke: '#1c2418', 'stroke-width': 1 }));
    svg.appendChild(el('line', { x1: x0, y1: 28, x2: x0, y2: 368, stroke: '#1c2418', 'stroke-width': 1 }));

    function label(text, x, y) {
      const t = el('text', { x: x, y: y, fill: '#5a6454', 'font-size': 11 });
      t.textContent = text;
      svg.appendChild(t);
    }
    label('Tight Supply', 64, 44);
    label('Demand Surge', x0 + 8, 44);
    label('Demand Slump', 64, 360);
    label('Supply Glut', x0 + 8, 360);
    label('Shipments %', 500, 400);
    const yLab = el('text', { x: 16, y: 210, fill: '#5a6454', 'font-size': 11, transform: 'rotate(-90 16 210)' });
    yLab.textContent = 'Price %';
    svg.appendChild(yLab);

    V.FRESH.filter(function (c) { return c.plotted; }).forEach(function (crop) {
      const cx = xScale(crop.shipments);
      const cy = yScale(crop.price);
      const g = el('g', { tabindex: 0, role: 'button', 'aria-label': crop.name });
      const circ = el('circle', {
        cx: cx,
        cy: cy,
        r: state.crop === crop.id ? 9 : 7,
        fill: state.crop === crop.id ? '#b4332a' : '#2f6b3a',
        stroke: '#1c2418',
        'stroke-width': 1,
      });
      const offsets = {
        iceberg: { dx: -8, dy: 18 },
        jalapeno: { dx: 10, dy: 16 },
        cauliflower: { dx: 10, dy: -10 },
        broccoli: { dx: 10, dy: 14 },
        romaine: { dx: 10, dy: -10 },
      };
      const off = offsets[crop.id] || { dx: 10, dy: -8 };
      const t = el('text', { x: cx + off.dx, y: cy + off.dy, fill: '#1c2418', 'font-size': 11 });
      t.textContent = crop.name.replace(' lettuce', '').replace(' peppers', '');
      g.appendChild(circ);
      g.appendChild(t);
      g.addEventListener('click', function () { state.crop = crop.id; paint(); });
      g.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          state.crop = crop.id;
          paint();
        }
      });
      svg.appendChild(g);
    });
  }

  function paintCards() {
    const root = document.getElementById('crop-cards');
    root.replaceChildren();
    V.FRESH.forEach(function (crop) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card';
      btn.setAttribute('aria-pressed', state.crop === crop.id ? 'true' : 'false');
      if (crop.plotted) {
        btn.textContent = crop.name + ' · ship ' + (crop.shipments > 0 ? '+' : '') + crop.shipments.toFixed(1) + '% · price ' + (crop.price > 0 ? '+' : '') + crop.price.toFixed(1) + '%';
      } else {
        btn.textContent = crop.name + ' · ' + crop.callout;
      }
      btn.addEventListener('click', function () { state.crop = crop.id; paint(); });
      root.appendChild(btn);
    });
  }

  function paintDetail() {
    const crop = V.cropById(state.crop);
    document.getElementById('detail-tag').textContent = crop.plotted
      ? 'VGS-380 chart · ' + V.quadrant(crop.shipments, crop.price)
      : 'VGS-380 callout';
    document.getElementById('detail-name').textContent = crop.name;
    document.getElementById('detail-story').textContent = crop.story;
  }

  function paintSector() {
    const sector = V.sectorById(state.sector);
    document.querySelectorAll('[data-sector]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.sector === state.sector ? 'true' : 'false');
    });
    document.getElementById('sector-group').textContent = sector.group + ' · VGS-380';
    document.getElementById('sector-name').textContent = sector.name;
    const list = document.getElementById('sector-lines');
    list.replaceChildren();
    sector.lines.forEach(function (line) {
      const li = document.createElement('li');
      li.textContent = line;
      list.appendChild(li);
    });
  }

  function paintLab() {
    document.querySelectorAll('[data-lab]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.lab === state.lab ? 'true' : 'false');
    });
    document.querySelectorAll('[data-rain]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.rain === state.rain ? 'true' : 'false');
    });
    document.getElementById('acre-out').textContent = Math.round(state.acreage * 100) + '%';
    document.getElementById('yield-out').textContent = Math.round(state.yieldFactor * 100) + '%';
    const result = V.whatIf({
      crop: state.lab,
      acreage: state.acreage,
      yieldFactor: state.yieldFactor,
      elNino: state.rain,
    });
    document.getElementById('m-base').textContent = result.reportOutput.toFixed(1);
    document.getElementById('m-out').textContent = result.delayedOutput.toFixed(2);
    document.getElementById('m-delay').textContent = result.delayDays + ' d';
    document.getElementById('m-price').textContent = result.pricePressure.toFixed(2) + '×';
    document.getElementById('lab-note').textContent =
      'Report baseline ' + result.reportOutput.toFixed(1) + ' ' + result.unit +
      '. What-if output uses acreage × yield against that baseline' +
      (result.elNino === 'strong' ? ', then a 6 percent field-delay haircut from the model.' : '.') +
      ' Figures are in ' + result.unit + '.';
    document.getElementById('m-base').title = result.unit;
    document.getElementById('nino-note').textContent = V.EL_NINO.text +
      (result.elNino === 'strong'
        ? ' Strong El Niño on this page adds a modelled 12-day field delay and 1.18× price pressure for southern California and eastern Florida winter vegetables. Those two numbers are not in VGS-380.'
        : ' Normal keeps the what-if delay at zero.');
  }

  function paint() {
    drawChart();
    paintCards();
    paintDetail();
    paintSector();
    paintLab();
  }

  document.querySelectorAll('[data-sector]').forEach(function (btn) {
    btn.addEventListener('click', function () { state.sector = btn.dataset.sector; paint(); });
  });
  document.querySelectorAll('[data-lab]').forEach(function (btn) {
    btn.addEventListener('click', function () { state.lab = btn.dataset.lab; paint(); });
  });
  document.querySelectorAll('[data-rain]').forEach(function (btn) {
    btn.addEventListener('click', function () { state.rain = btn.dataset.rain; paint(); });
  });
  document.getElementById('acre').addEventListener('input', function (ev) {
    state.acreage = Number(ev.target.value);
    paint();
  });
  document.getElementById('yield').addEventListener('input', function (ev) {
    state.yieldFactor = Number(ev.target.value);
    paint();
  });

  paint();
})();
