(function () {
  if (typeof document === 'undefined') return;
  const A = window.TruthlensAudit;
  const lattice = document.getElementById('lattice');
  const lctx = lattice.getContext('2d');
  let ms = A.defaultManuscript();
  let selected = 1;
  let built = false;

  function shortStatus(status) {
    if (status === 'GRANULARITY_MISMATCH') return 'MISMATCH';
    if (status === 'GRIM_UNINFORMATIVE') return 'UNINFORMATIVE';
    if (status === 'CONSISTENT') return 'OK';
    return status;
  }

  function flagClass(status) {
    if (status === 'CONSISTENT') return 'flag-ok';
    if (status === 'GRIM_UNINFORMATIVE' || status === 'ROUNDING_CONVENTION_DEPENDENT' || status === 'POPULATION_SD_ONLY') return 'flag-warn';
    return 'flag-fail';
  }

  function rowClass(grimStatus, extraFail) {
    if (grimStatus === 'GRANULARITY_MISMATCH' || extraFail) return 'fail';
    if (grimStatus === 'GRIM_UNINFORMATIVE') return 'warn';
    return '';
  }

  function inputCell(value, onChange) {
    const td = document.createElement('td');
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.addEventListener('input', function () { onChange(input.value); });
    td.appendChild(input);
    return td;
  }

  function buildSummaries() {
    const body = document.querySelector('#summaries tbody');
    body.replaceChildren();
    ms.summaries.forEach(function (row, i) {
      const tr = document.createElement('tr');
      tr.dataset.row = String(i);
      tr.addEventListener('click', function (evt) {
        if (evt.target.tagName === 'INPUT') return;
        selected = i;
        paint();
      });
      const name = document.createElement('td');
      name.textContent = row.label;
      const mobileFlags = document.createElement('div');
      mobileFlags.className = 'mobile-flags';
      mobileFlags.dataset.flag = 'mobile';
      name.appendChild(mobileFlags);
      tr.appendChild(name);
      tr.appendChild(inputCell(row.n, function (v) { ms.summaries[i].n = v; paint(); }));
      tr.appendChild(inputCell(row.mean, function (v) { ms.summaries[i].mean = v; paint(); }));
      tr.appendChild(inputCell(row.sd, function (v) { ms.summaries[i].sd = v; paint(); }));
      const g = document.createElement('td');
      g.dataset.flag = 'grim';
      tr.appendChild(g);
      const gm = document.createElement('td');
      gm.dataset.flag = 'grimmer';
      tr.appendChild(gm);
      body.appendChild(tr);
    });
  }

  function paintSummaries(result) {
    const rows = document.querySelectorAll('#summaries tbody tr');
    result.grimRows.forEach(function (item, i) {
      const tr = rows[i];
      tr.className = rowClass(item.grim.status, item.grimmer.fail && item.grim.informative);
      if (i === selected) tr.classList.add('pick');
      const g = tr.querySelector('[data-flag="grim"]');
      g.className = flagClass(item.grim.status);
      g.textContent = item.grim.status;
      const gm = tr.querySelector('[data-flag="grimmer"]');
      gm.className = flagClass(item.grimmer.status);
      gm.textContent = item.grimmer.status;
      const mobile = tr.querySelector('[data-flag="mobile"]');
      mobile.textContent = 'GRIM ' + shortStatus(item.grim.status) + ' · GRIMMER ' + shortStatus(item.grimmer.status);
      mobile.className = 'mobile-flags ' + flagClass(item.grim.fail || item.grimmer.fail ? 'GRANULARITY_MISMATCH' : item.grim.status);
    });
    const nap = result.grimRows[1];
    document.getElementById('sum-status').textContent =
      nap.grim.fail
        ? 'Nap mean ' + nap.row.mean + ' at N = ' + nap.row.n + ' sits between ' + nap.grim.nearestLowerMean.toFixed(2) + ' and ' + nap.grim.nearestUpperMean.toFixed(2) + '.'
        : 'Selected lattice: ' + result.grimRows[selected].row.label + '.';
  }

  function drawLattice(result) {
    const item = result.grimRows[selected];
    const n = parseInt(item.row.n, 10) || 1;
    const ticks = A.grimTicks(n, item.row.items || 1, item.grim.decimals, item.row.min, item.row.max);
    const cssW = Math.max(280, Math.floor(lattice.clientWidth || 960));
    const cssH = 160;
    const dpr = window.devicePixelRatio || 1;
    lattice.width = Math.floor(cssW * dpr);
    lattice.height = Math.floor(cssH * dpr);
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = cssW;
    const h = cssH;
    lctx.clearRect(0, 0, w, h);
    lctx.fillStyle = '#e7eef0';
    lctx.fillRect(0, 0, w, h);
    const minM = item.row.min;
    const maxM = item.row.max;
    function xOf(mean) {
      return 36 + ((mean - minM) / (maxM - minM)) * (w - 72);
    }
    lctx.strokeStyle = '#9aadb4';
    lctx.beginPath();
    lctx.moveTo(36, 88);
    lctx.lineTo(w - 36, 88);
    lctx.stroke();
    ticks.forEach(function (tick) {
      const x = xOf(tick.mean);
      lctx.strokeStyle = '#5b7c84';
      lctx.beginPath();
      lctx.moveTo(x, 78);
      lctx.lineTo(x, 98);
      lctx.stroke();
    });
    const reported = Number(item.row.mean);
    if (Number.isFinite(reported)) {
      const x = xOf(Math.min(maxM, Math.max(minM, reported)));
      lctx.fillStyle = item.grim.fail ? '#a33b32' : '#0f6e6b';
      lctx.beginPath();
      lctx.moveTo(x, 52);
      lctx.lineTo(x - 7, 38);
      lctx.lineTo(x + 7, 38);
      lctx.closePath();
      lctx.fill();
      lctx.fillStyle = '#1b242c';
      lctx.font = '14px Segoe UI, sans-serif';
      lctx.fillText('reported ' + item.row.mean, Math.min(w - 140, Math.max(36, x - 40)), 28);
    }
    lctx.fillStyle = '#5b6770';
    lctx.fillText(String(minM), 28, 124);
    lctx.fillText(String(maxM), w - 48, 124);
    document.getElementById('grid-caption').textContent =
      item.row.label + ': possible means as ticks for N = ' + n + '. Marker is the reported mean. Status ' + item.grim.status + '.';
  }

  function buildTests() {
    const body = document.querySelector('#tests tbody');
    body.replaceChildren();
    ms.tests.forEach(function (row, i) {
      const tr = document.createElement('tr');
      const label = document.createElement('td');
      label.textContent = row.label;
      tr.appendChild(label);
      const kind = document.createElement('td');
      kind.textContent = row.kind;
      tr.appendChild(kind);
      tr.appendChild(inputCell(row.stat, function (v) { ms.tests[i].stat = v; paint(); }));
      tr.appendChild(inputCell(row.df1, function (v) { ms.tests[i].df1 = v; paint(); }));
      tr.appendChild(inputCell(row.df2, function (v) { ms.tests[i].df2 = v; paint(); }));
      tr.appendChild(inputCell(row.p, function (v) { ms.tests[i].p = v; paint(); }));
      const rec = document.createElement('td');
      rec.dataset.flag = 'p';
      tr.appendChild(rec);
      const flag = document.createElement('td');
      flag.dataset.flag = 'stat';
      tr.appendChild(flag);
      body.appendChild(tr);
    });
  }

  function paintTests(result) {
    const rows = document.querySelectorAll('#tests tbody tr');
    result.statRows.forEach(function (item, i) {
      const tr = rows[i];
      tr.className = item.verify.fail ? 'fail' : '';
      tr.querySelector('[data-flag="p"]').textContent =
        item.verify.pPoint == null ? '—' : item.verify.pPoint.toFixed(4);
      const flag = tr.querySelector('[data-flag="stat"]');
      flag.className = flagClass(item.verify.status);
      flag.textContent = item.verify.status;
    });
  }

  function buildSheet() {
    const table = document.getElementById('sheet');
    const head = table.querySelector('thead');
    const body = table.querySelector('tbody');
    head.replaceChildren();
    body.replaceChildren();
    const hr = document.createElement('tr');
    ms.sheet.columns.forEach(function (col) {
      const th = document.createElement('th');
      th.textContent = col;
      hr.appendChild(th);
    });
    head.appendChild(hr);
    ms.sheet.rows.forEach(function (row, r) {
      const tr = document.createElement('tr');
      row.cells.forEach(function (cell, c) {
        tr.appendChild(inputCell(cell, function (v) { ms.sheet.rows[r].cells[c] = v; paint(); }));
      });
      body.appendChild(tr);
    });
    document.getElementById('cached-mean').value = ms.sheet.cachedMean;
  }

  function paintSheet(result) {
    const hot = {};
    result.sheet.flags.forEach(function (flag) {
      if (flag.row != null && flag.col != null) hot[flag.row + ':' + flag.col] = true;
      if (flag.kind === 'duplicate-row' || flag.kind === 'duplicate-block') {
        ms.sheet.columns.forEach(function (_c, c) { hot[flag.row + ':' + c] = true; });
        if (flag.kind === 'duplicate-block') {
          ms.sheet.columns.forEach(function (_c, c) { hot[(flag.row + 1) + ':' + c] = true; });
        }
      }
    });
    document.querySelectorAll('#sheet tbody tr').forEach(function (tr, r) {
      tr.querySelectorAll('td').forEach(function (td, c) {
        td.classList.toggle('hot', Boolean(hot[r + ':' + c]));
      });
    });
    document.getElementById('live-mean').textContent =
      result.sheet.liveMean == null ? '—' : result.sheet.liveMean.toFixed(2);
    document.getElementById('sheet-status').textContent =
      result.sheet.flags.length + ' spreadsheet flag' + (result.sheet.flags.length === 1 ? '' : 's') + '.';
  }

  function paintReceipt(result) {
    const box = document.querySelector('.receipt');
    box.classList.toggle('pass', result.receipt === 'PREFLIGHT_PASS');
    box.classList.toggle('fail', result.receipt !== 'PREFLIGHT_PASS');
    document.getElementById('receipt-code').textContent = result.receipt + ' · ' + result.failCount + ' discrepancies';
    const list = document.getElementById('findings');
    list.replaceChildren();
    result.findings.forEach(function (finding) {
      const li = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = finding.lane + ' · ' + finding.status;
      const obs = document.createElement('p');
      obs.textContent = 'Observed: ' + finding.observed;
      const math = document.createElement('p');
      math.textContent = 'Check: ' + finding.math;
      const benign = document.createElement('p');
      benign.textContent = 'Benign candidate: ' + finding.benign;
      li.appendChild(title);
      li.appendChild(obs);
      li.appendChild(math);
      li.appendChild(benign);
      list.appendChild(li);
    });
  }

  function paint() {
    const result = A.audit(ms);
    paintSummaries(result);
    drawLattice(result);
    paintTests(result);
    paintSheet(result);
    paintReceipt(result);
  }

  function rebuild() {
    buildSummaries();
    buildTests();
    buildSheet();
    built = true;
    paint();
  }

  document.getElementById('cached-mean').addEventListener('input', function (evt) {
    ms.sheet.cachedMean = evt.target.value;
    paint();
  });
  document.getElementById('reset').addEventListener('click', function () {
    ms = A.defaultManuscript();
    selected = 1;
    rebuild();
  });
  window.addEventListener('resize', function () { paint(); });

  rebuild();
  if (!built) paint();
})();
