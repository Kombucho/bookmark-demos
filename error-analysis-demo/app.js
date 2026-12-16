(function () {
  const EA = window.ErrorAnalysis;
  const TRACES = EA.traces();
  const MODE_LIST = EA.modes();

  const state = {
    index: 0,
    anns: {},
    buckets: EA.starterBuckets(),
    nextCustom: 1,
    modeId: 'amenity',
    criteria: {},
    seed: EA.DEFAULT_SEED,
    threshold: EA.DEFAULT_THRESHOLD,
    tpr: 0.9,
    tnr: 0.8,
    ratesTouched: false,
  };
  MODE_LIST.forEach(function (mode) { state.criteria[mode.id] = mode.criterion; });

  const el = {};

  function cache() {
    [
      'status', 'progress', 'fill', 'clear', 'rail', 'trace', 'mark-pass', 'mark-fail', 'note',
      'prev', 'next', 'open-notes', 'open-count', 'buckets', 'chart', 'chart-lead', 'add-bucket',
      'bucket-name', 'add-error', 'mode', 'criterion', 'seed', 'threshold', 'threshold-val',
      'wrong', 'judge-flag', 'matrices', 'stats', 'track', 'formula', 'bias', 'tpr', 'tnr',
      'tpr-val', 'tnr-val', 'use-measured', 'rate-note', 'board',
    ].forEach(function (id) { el[id] = document.getElementById(id); });
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ann(id) {
    if (!state.anns[id]) state.anns[id] = { pass: null, note: '', bucket: null };
    return state.anns[id];
  }

  function say(text) {
    el.status.textContent = text;
  }

  function pct(value) {
    if (value == null || !isFinite(value)) return '—';
    const n = Math.round(value * 1000) / 10;
    if (Math.abs(n - Math.round(n)) < 0.05) return String(Math.round(n)) + '%';
    return n.toFixed(1) + '%';
  }

  function num(value) {
    if (value == null || !isFinite(value)) return '—';
    return (Math.round(value * 1000) / 1000).toFixed(3);
  }

  function bucketName(id) {
    const found = state.buckets.find(function (bucket) { return bucket.id === id; });
    return found ? found.name : id;
  }

  function modeName() {
    return bucketName(state.modeId);
  }

  function judgeOptions() {
    return {
      seed: state.seed,
      threshold: state.threshold,
      criterion: state.criteria[state.modeId] || '',
      mode: state.modeId,
    };
  }

  function alignment() {
    return EA.align(TRACES, state.anns, state.modeId, judgeOptions());
  }

  function markedCount() {
    let n = 0;
    TRACES.forEach(function (trace) {
      const row = state.anns[trace.id];
      if (row && (row.pass === true || row.pass === false)) n++;
    });
    return n;
  }

  function step(delta) {
    const next = state.index + delta;
    if (next < 0 || next >= TRACES.length) return;
    state.index = next;
    renderReader();
    const trace = TRACES[state.index];
    say('Trace ' + (state.index + 1) + ', ' + trace.label + '.');
  }

  function mark(pass) {
    const trace = TRACES[state.index];
    const row = ann(trace.id);
    row.pass = pass;
    if (pass) row.bucket = null;
    say(trace.label + ' marked ' + (pass ? 'pass' : 'fail') + '.');
    renderReader({ keepNote: true });
    renderBoard();
    renderChart();
    renderJudge();
    renderRate();
  }

  function assign(id, bucket) {
    const row = ann(id);
    row.bucket = bucket || null;
    if (bucket) row.pass = false;
    renderReader({ keepNote: document.activeElement === el.note });
    renderBoard();
    renderChart();
    renderJudge();
    renderRate();
  }

  function fillExamples() {
    state.anns = EA.exampleAnnotations();
    state.ratesTouched = false;
    renderAll();
    const counts = EA.tally(state.anns, state.buckets);
    const top = EA.sortedBuckets(state.buckets, counts.counts)[0];
    say('Example notes filled. ' + top.name + ' leads with ' + counts.counts[top.id] + '.');
  }

  function clearLabels() {
    state.anns = {};
    state.ratesTouched = false;
    renderAll();
    say('Labels cleared.');
  }

  function pointWrong() {
    const index = MODE_LIST.findIndex(function (mode) { return mode.id === state.modeId; });
    const other = MODE_LIST[(index + 1) % MODE_LIST.length];
    state.criteria[state.modeId] = other.criterion;
    state.ratesTouched = false;
    if (document.activeElement !== el.criterion) el.criterion.value = state.criteria[state.modeId];
    renderJudge();
    renderRate();
    say('The rule is now aimed at ' + other.name + '.');
  }

  function renderReader(opts) {
    const keepNote = opts && opts.keepNote;
    const current = TRACES[state.index];
    el.progress.textContent = markedCount() + ' of ' + TRACES.length + ' marked';
    el.rail.innerHTML = TRACES.map(function (trace, index) {
      const row = state.anns[trace.id];
      let markClass = '';
      let markText = '—';
      if (row && row.pass === true) { markClass = 'pass'; markText = 'Pass'; }
      else if (row && row.pass === false) { markClass = 'fail'; markText = 'Fail'; }
      const half = index % 2 === 0 ? 'dev' : 'test';
      return '<button type="button" role="listitem" data-index="' + index + '" aria-current="' + (index === state.index ? 'true' : 'false') + '" aria-label="Trace ' + (index + 1) + ', ' + esc(trace.label) + ', ' + markText + ', ' + half + ' half">' +
        '<span>' + (index + 1) + ' ' + esc(trace.label) + '</span>' +
        '<span class="mark ' + markClass + '">' + markText + '</span></button>';
    }).join('');

    const row = state.anns[current.id];
    const half = state.index % 2 === 0 ? 'Dev half' : 'Test half';
    const tools = current.tools.map(function (tool) {
      return '<div class="tool"><p class="name">' + esc(tool.name) + '(' + esc(tool.args) + ')</p><p>' + esc(tool.result) + '</p></div>';
    }).join('');
    el.trace.innerHTML =
      '<p class="half">' + half + ' · ' + esc(current.unit) + '</p>' +
      '<p class="who">Ask</p><p class="ask">' + esc(current.user) + '</p>' +
      '<div class="tools">' + tools + '</div>' +
      '<p class="who">Linden</p><p class="reply">' + esc(current.reply) + '</p>';

    const pass = !!(row && row.pass === true);
    const fail = !!(row && row.pass === false);
    el['mark-pass'].setAttribute('aria-pressed', pass ? 'true' : 'false');
    el['mark-fail'].setAttribute('aria-pressed', fail ? 'true' : 'false');
    if (!keepNote) el.note.value = row && row.note ? row.note : '';
    el.prev.disabled = state.index === 0;
    el.next.disabled = state.index === TRACES.length - 1;
  }

  function slipHtml(trace) {
    const row = ann(trace.id);
    const pill = row.pass === true ? '<span class="pill pass">Pass</span>' : (row.pass === false ? '<span class="pill fail">Fail</span>' : '<span class="pill">Open</span>');
    const options = '<option value="">Open notes</option>' + state.buckets.map(function (bucket) {
      return '<option value="' + esc(bucket.id) + '"' + (row.bucket === bucket.id ? ' selected' : '') + '>' + esc(bucket.name) + '</option>';
    }).join('');
    const text = row.note && row.note.trim() ? row.note.trim() : 'No note yet.';
    return '<article class="slip">' +
      '<div class="slip-head"><button type="button" class="grip" draggable="true" data-drag="' + esc(trace.id) + '">' + esc(trace.label) + '</button>' + pill + '</div>' +
      '<p class="slip-note">' + esc(text) + '</p>' +
      '<label>Group <select data-assign="' + esc(trace.id) + '">' + options + '</select></label>' +
      '</article>';
  }

  function notedTraces() {
    return TRACES.filter(function (trace) {
      const row = state.anns[trace.id];
      if (!row) return false;
      return (row.note && String(row.note).trim()) || row.pass === true || row.pass === false || row.bucket;
    });
  }

  function renderBoard() {
    const counts = EA.tally(state.anns, state.buckets);
    const notes = notedTraces();
    const open = notes.filter(function (trace) {
      const row = state.anns[trace.id];
      return !row.bucket || !state.buckets.some(function (bucket) { return bucket.id === row.bucket; });
    });
    el['open-count'].textContent = String(counts.open);
    el['open-notes'].innerHTML = open.length ? open.map(slipHtml).join('') : '<p class="empty">Notes you have not grouped sit here.</p>';
    el.buckets.innerHTML = state.buckets.map(function (bucket) {
      const members = notes.filter(function (trace) { return state.anns[trace.id].bucket === bucket.id; });
      const planted = MODE_LIST.some(function (mode) { return mode.id === bucket.id; });
      const remove = planted ? '' : '<button type="button" data-delete="' + esc(bucket.id) + '">Remove</button>';
      return '<section class="bucket" data-drop="' + esc(bucket.id) + '" aria-label="' + esc(bucket.name) + ', ' + (counts.counts[bucket.id] || 0) + ' notes">' +
        '<div class="bucket-head"><input data-rename="' + esc(bucket.id) + '" value="' + esc(bucket.name) + '" maxlength="48" aria-label="Rename ' + esc(bucket.name) + '">' +
        '<span class="count">' + (counts.counts[bucket.id] || 0) + '</span></div>' +
        remove +
        '<div class="slips">' + (members.length ? members.map(slipHtml).join('') : '<p class="empty">Drop notes here.</p>') + '</div></section>';
    }).join('');
  }

  function renderChart() {
    const counts = EA.tally(state.anns, state.buckets);
    const ranked = EA.sortedBuckets(state.buckets, counts.counts);
    const max = ranked.reduce(function (best, bucket) { return Math.max(best, counts.counts[bucket.id] || 0); }, 0);
    if (!counts.noted) {
      el.chart.innerHTML = '';
      el['chart-lead'].textContent = 'No notes yet. Mark a trace, or fill the example notes.';
      return;
    }
    el.chart.innerHTML = ranked.map(function (bucket, index) {
      const count = counts.counts[bucket.id] || 0;
      const width = max ? Math.round((count / max) * 100) : 0;
      return '<li class="' + (index === 0 && count > 0 ? 'lead' : '') + '">' +
        '<span class="bar-name">' + esc(bucket.name) + '</span>' +
        '<span class="bar"><span style="width:' + width + '%"></span></span>' +
        '<span class="bar-count">' + count + '</span></li>';
    }).join('');
    const top = ranked[0];
    const topCount = counts.counts[top.id] || 0;
    if (!topCount) el['chart-lead'].textContent = 'No notes grouped yet. ' + counts.open + ' still open.';
    else el['chart-lead'].textContent = top.name + ' leads with ' + topCount + ' of ' + counts.noted + ' notes.';
  }

  function renderModeSelect() {
    const planted = state.buckets.filter(function (bucket) {
      return MODE_LIST.some(function (mode) { return mode.id === bucket.id; });
    });
    el.mode.innerHTML = planted.map(function (bucket) {
      return '<option value="' + esc(bucket.id) + '"' + (bucket.id === state.modeId ? ' selected' : '') + '>' + esc(bucket.name) + '</option>';
    }).join('');
  }

  function cellText(matrix) {
    if (!matrix.n) return '<p class="empty">Nothing labeled in this half yet.</p>';
    const tpr = matrix.positives ? matrix.tp + '/' + matrix.positives + ' · ' + pct(matrix.tpr) : '—';
    const tnr = matrix.negatives ? matrix.tn + '/' + matrix.negatives + ' · ' + pct(matrix.tnr) : '—';
    const youden = matrix.youden == null ? '—' : num(matrix.youden);
    return '<table><thead><tr><th scope="col">You</th><th scope="col">Judge pass</th><th scope="col">Judge fail</th></tr></thead><tbody>' +
      '<tr><th scope="row">Pass</th><td>' + matrix.tp + '</td><td>' + matrix.fn + '</td></tr>' +
      '<tr><th scope="row">Fail</th><td>' + matrix.fp + '</td><td>' + matrix.tn + '</td></tr>' +
      '</tbody></table><p class="rates">TPR ' + tpr + '. TNR ' + tnr + '. Youden J ' + youden + '. ' + matrix.n + ' labeled.</p>';
  }

  function renderJudge() {
    const aligned = alignment();
    renderModeSelect();
    if (document.activeElement !== el.criterion) el.criterion.value = state.criteria[state.modeId] || '';
    if (document.activeElement !== el.seed) el.seed.value = String(state.seed);
    if (document.activeElement !== el.threshold) el.threshold.value = String(state.threshold);
    el['threshold-val'].textContent = Number(state.threshold).toFixed(2);

    const locked = aligned.blind ? 'no planted signal' : bucketName(aligned.matched);
    let tone = 'ok';
    let message = 'The rule is scoring ' + locked + '. Pass is the positive class: TPR is how often the judge passes what you passed, and TNR is how often it fails what you put in this bucket. The corrected rate below uses the test half.';
    if (aligned.blind) {
      tone = 'warn';
      message = 'The criterion names none of the planted modes, so the rule sees strength 0 on every trace. That is no better than chance.';
    } else if (aligned.matched !== state.modeId) {
      tone = 'bad';
      message = 'You picked ' + modeName() + ', but the criterion locked onto ' + bucketName(aligned.matched) + '.';
    }
    if (aligned.test.worse || (aligned.matched !== state.modeId && aligned.all.worse)) {
      tone = 'bad';
      message += ' Worse than chance. Youden’s J is negative, so flipping the rule would agree with you more often. Do not correct a pass rate with it.';
    } else if (aligned.test.noBetter) {
      tone = 'warn';
      message += ' No better than chance on the test half. TPR + TNR − 1 is zero, and the correction is undefined.';
    } else if (aligned.test.youden != null && aligned.test.youden < 0.1) {
      tone = 'warn';
      message += ' Barely above chance on the test half. The correction will swing on small changes.';
    }
    el['judge-flag'].className = 'flag ' + tone;
    el['judge-flag'].textContent = message;
    el.matrices.innerHTML =
      '<article class="matrix"><h3>Dev</h3>' + cellText(aligned.dev) + '<p class="rates">The half you would retune on.</p></article>' +
      '<article class="matrix held"><h3>Test, held out</h3>' + cellText(aligned.test) + '<p class="rates">TPR and TNR from this half correct the batch.</p></article>';
    return aligned;
  }

  function assumedRates(testMatrix) {
    if (state.ratesTouched) return { tpr: state.tpr, tnr: state.tnr, source: 'slider' };
    if (testMatrix.tpr != null && testMatrix.tnr != null) return { tpr: testMatrix.tpr, tnr: testMatrix.tnr, source: 'test' };
    return { tpr: state.tpr, tnr: state.tnr, source: 'assumed' };
  }

  function place(value) {
    if (value == null || !isFinite(value)) return null;
    return Math.max(0, Math.min(100, value * 100));
  }

  function renderRate(opts) {
    const keepSliders = opts && opts.keepSliders;
    const aligned = alignment();
    const rates = assumedRates(aligned.test);
    if (!keepSliders) {
      el.tpr.value = String(rates.tpr);
      el.tnr.value = String(rates.tnr);
    }
    el['tpr-val'].textContent = pct(Number(el.tpr.value));
    el['tnr-val'].textContent = pct(Number(el.tnr.value));
    const tpr = Number(el.tpr.value);
    const tnr = Number(el.tnr.value);

    const batch = EA.makeBatch(TRACES, EA.BATCH_SIZE, state.seed);
    const planted = EA.plantedPassRate(batch, state.modeId);
    const run = EA.correctBatch(batch, judgeOptions(), tpr, tnr, EA.BOOT_SEED);
    const estimate = run.corrected.estimate;
    const lo = run.interval.lo;
    const hi = run.interval.hi;

    let interval = 'No interval. The correction is undefined at these error rates.';
    if (lo != null && hi != null) {
      interval = '95% bootstrap ' + pct(lo) + ' to ' + pct(hi) + '. ' + EA.BOOT_DRAWS + ' resamples of the batch. TPR and TNR stay fixed.';
    }
    let correctedFigure = '—';
    if (estimate != null && isFinite(estimate)) correctedFigure = pct(estimate);

    el.stats.innerHTML =
      '<article><p class="label">Raw judge pass rate</p><p class="figure">' + pct(run.observed) + '</p><p class="sub">' + run.n + ' traces. The script’s count.</p></article>' +
      '<article><p class="label">Corrected estimate</p><p class="figure">' + correctedFigure + '</p><p class="sub">' + esc(interval) + '</p></article>' +
      '<article class="planted"><p class="label">Planted pass rate</p><p class="figure">' + pct(planted) + '</p><p class="sub">Synthetic truth for ' + esc(modeName()) + '. Strength under 2. Hidden from the rule.</p></article>';

    const rawLeft = place(run.observed);
    const estLeft = place(estimate);
    const plantLeft = place(planted);
    let band = '';
    if (lo != null && hi != null && isFinite(lo) && isFinite(hi)) {
      const a = place(lo);
      const b = place(hi);
      const left = Math.min(a, b);
      const width = Math.max(0.6, Math.abs(b - a));
      band = '<span class="band" style="left:' + left + '%;width:' + width + '%"></span>';
    }
    function tick(cls, left) {
      if (left == null) return '';
      return '<span class="tick ' + cls + '" style="left:calc(' + left + '% - 1px)"></span>';
    }
    el.track.innerHTML = band + tick('raw', rawLeft) + tick('est', estLeft) + tick('plant', plantLeft);
    el.track.setAttribute('aria-label', 'Raw ' + pct(run.observed) + ', corrected ' + correctedFigure + ', planted ' + pct(planted) + '.');

    const legend = document.getElementById('legend');
    if (!legend) {
      const node = document.createElement('p');
      node.id = 'legend';
      node.className = 'legend';
      node.innerHTML = '<span class="raw"><i></i>Raw</span><span class="est"><i></i>Corrected</span><span class="plant"><i></i>Planted</span><span>The band is the bootstrap interval.</span>';
      el.track.parentNode.appendChild(node);
    }

    el.formula.textContent = 'Estimated true pass rate = (' + num(run.observed) + ' + ' + num(tnr) + ' − 1) / (' + num(tpr) + ' + ' + num(tnr) + ' − 1)' +
      (estimate == null ? '. Undefined.' : ' = ' + num(estimate) + '.');

    let bias = '';
    if (run.corrected.reason === 'chance') bias = 'TPR + TNR − 1 is zero. A judge no better than chance cannot be corrected.';
    else if (run.corrected.reason === 'worse') bias = 'These error rates are worse than chance, so the algebra flips the estimate. Do not quote it.';
    else if (run.corrected.outside) bias = 'The formula leaves 0–1. These error rates do not describe the batch. Treat the figure as a warning, not a rate.';
    else if (estimate != null) {
      const gap = (run.observed - estimate) * 100;
      const points = Math.abs(gap).toFixed(1);
      if (gap > 0.05) bias = 'The raw pass rate is ' + points + ' points more generous than the corrected estimate.';
      else if (gap < -0.05) bias = 'The raw pass rate is ' + points + ' points harsher than the corrected estimate.';
      else bias = 'At these error rates the raw pass rate and the corrected estimate match.';
      if (run.observed > hi + 1e-9 || run.observed < lo - 1e-9) bias += ' The raw figure sits outside the corrected interval.';
    }
    el.bias.textContent = bias;

    if (rates.source === 'test') el['rate-note'].textContent = 'The sliders are the test-split rates. Drag them to assume a different TPR or TNR. The 500 labels do not change.';
    else if (rates.source === 'slider') el['rate-note'].textContent = 'You are assuming these error rates. The raw count is still the script on this batch. Use the test-split rates to put the measured ones back.';
    else el['rate-note'].textContent = 'The test half does not have both a pass and a fail yet, so these rates are assumed. Fill the notes, or group a failure mode, and the sliders can follow the measurement.';
  }

  function renderAll() {
    renderReader();
    renderBoard();
    renderChart();
    renderJudge();
    renderRate();
  }

  function onKey(event) {
    const tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (event.target && event.target.isContentEditable)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
    else if (event.key === 'p' || event.key === 'P') { event.preventDefault(); mark(true); }
    else if (event.key === 'f' || event.key === 'F') { event.preventDefault(); mark(false); }
    else if (event.key === 'n' || event.key === 'N') { event.preventDefault(); el.note.focus(); }
  }

  function boot() {
    cache();
    el.fill.addEventListener('click', fillExamples);
    el.clear.addEventListener('click', clearLabels);
    el.prev.addEventListener('click', function () { step(-1); });
    el.next.addEventListener('click', function () { step(1); });
    el['mark-pass'].addEventListener('click', function () { mark(true); });
    el['mark-fail'].addEventListener('click', function () { mark(false); });
    el.rail.addEventListener('click', function (event) {
      const button = event.target.closest('[data-index]');
      if (!button) return;
      state.index = Number(button.getAttribute('data-index'));
      renderReader();
    });
    el.note.addEventListener('input', function () {
      const id = TRACES[state.index].id;
      const row = ann(id);
      row.note = el.note.value;
      const still = (row.note && row.note.trim()) || row.pass === true || row.pass === false || row.bucket;
      if (!still) {
        delete state.anns[id];
        renderBoard();
        renderChart();
        return;
      }
      const existing = el.board.querySelector('[data-drag="' + id + '"]');
      if (!existing) {
        renderBoard();
        renderChart();
        return;
      }
      const paragraph = existing.closest('.slip').querySelector('.slip-note');
      paragraph.textContent = el.note.value.trim() || 'No note yet.';
      renderChart();
    });
    el.board.addEventListener('change', function (event) {
      const select = event.target.closest('select[data-assign]');
      if (!select) return;
      assign(select.getAttribute('data-assign'), select.value);
    });
    el.board.addEventListener('input', function (event) {
      const input = event.target.closest('[data-rename]');
      if (!input) return;
      const bucket = state.buckets.find(function (item) { return item.id === input.getAttribute('data-rename'); });
      if (!bucket) return;
      bucket.name = input.value.slice(0, 48);
      renderChart();
      renderJudge();
      renderRate();
    });
    el.board.addEventListener('click', function (event) {
      const button = event.target.closest('[data-delete]');
      if (!button) return;
      const id = button.getAttribute('data-delete');
      state.buckets = state.buckets.filter(function (bucket) { return bucket.id !== id; });
      Object.keys(state.anns).forEach(function (traceId) {
        if (state.anns[traceId].bucket === id) state.anns[traceId].bucket = null;
      });
      renderBoard();
      renderChart();
      renderJudge();
      renderRate();
    });
    el.board.addEventListener('dragstart', function (event) {
      const grip = event.target.closest('[data-drag]');
      if (!grip || !event.dataTransfer) return;
      event.dataTransfer.setData('text/plain', grip.getAttribute('data-drag'));
      event.dataTransfer.effectAllowed = 'move';
    });
    el.board.addEventListener('dragover', function (event) {
      const zone = event.target.closest('[data-drop]');
      if (!zone) return;
      event.preventDefault();
      zone.classList.add('over');
    });
    el.board.addEventListener('dragleave', function (event) {
      const zone = event.target.closest('[data-drop]');
      if (zone) zone.classList.remove('over');
    });
    el.board.addEventListener('drop', function (event) {
      const zone = event.target.closest('[data-drop]');
      if (!zone || !event.dataTransfer) return;
      event.preventDefault();
      zone.classList.remove('over');
      const id = event.dataTransfer.getData('text/plain');
      if (id) assign(id, zone.getAttribute('data-drop') || '');
    });
    el['add-bucket'].addEventListener('submit', function (event) {
      event.preventDefault();
      const name = el['bucket-name'].value.trim();
      if (!name) {
        el['add-error'].textContent = 'Name the failure mode first.';
        el['bucket-name'].focus();
        return;
      }
      const id = 'custom-' + state.nextCustom;
      state.nextCustom += 1;
      state.buckets.push({ id: id, name: name.slice(0, 48) });
      el['bucket-name'].value = '';
      el['add-error'].textContent = '';
      renderBoard();
      renderChart();
      const field = el.board.querySelector('[data-rename="' + id + '"]');
      if (field) field.focus();
      say('Added ' + name + '. The scripted judge has no planted signal for a bucket you add.');
    });
    el.mode.addEventListener('change', function () {
      state.modeId = el.mode.value;
      state.ratesTouched = false;
      el.criterion.value = state.criteria[state.modeId] || '';
      renderJudge();
      renderRate();
    });
    el.criterion.addEventListener('input', function () {
      state.criteria[state.modeId] = el.criterion.value;
      state.ratesTouched = false;
      renderJudge();
      renderRate();
    });
    el.seed.addEventListener('input', function () {
      const value = Number(el.seed.value);
      if (!isFinite(value)) return;
      state.seed = Math.max(0, Math.min(9999, Math.round(value)));
      state.ratesTouched = false;
      renderJudge();
      renderRate();
    });
    el.threshold.addEventListener('input', function () {
      state.threshold = Number(el.threshold.value);
      state.ratesTouched = false;
      renderJudge();
      renderRate();
    });
    el.wrong.addEventListener('click', pointWrong);
    function slide() {
      state.ratesTouched = true;
      state.tpr = Number(el.tpr.value);
      state.tnr = Number(el.tnr.value);
      renderRate({ keepSliders: true });
    }
    el.tpr.addEventListener('input', slide);
    el.tnr.addEventListener('input', slide);
    el['use-measured'].addEventListener('click', function () {
      state.ratesTouched = false;
      renderRate();
      say('Using the test-split TPR and TNR.');
    });
    document.addEventListener('keydown', onKey);
    renderAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
