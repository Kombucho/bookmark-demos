(function () {
  const harness = window.EvalHarness;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ver1 = document.getElementById('ver-v1');
  const ver2 = document.getElementById('ver-v2');
  const seedInput = document.getElementById('seed');
  const seedDec = document.getElementById('seed-dec');
  const seedInc = document.getElementById('seed-inc');
  const trialsInput = document.getElementById('trials');
  const trialsVal = document.getElementById('trials-val');
  const kInput = document.getElementById('k');
  const kVal = document.getElementById('k-val');
  const replayBtn = document.getElementById('replay');
  const statusEl = document.getElementById('status');
  const passRateEl = document.getElementById('pass-rate');
  const passSubEl = document.getElementById('pass-sub');
  const flakesEl = document.getElementById('flakes');
  const flakesSubEl = document.getElementById('flakes-sub');
  const diffNumEl = document.getElementById('diff-num');
  const diffSubEl = document.getElementById('diff-sub');
  const atkLabel = document.getElementById('atk-label');
  const atkEl = document.getElementById('atk');
  const atkSubEl = document.getElementById('atk-sub');
  const casesEl = document.getElementById('cases');
  const suiteCount = document.getElementById('suite-count');
  const suiteBox = document.getElementById('suite-json');
  const suiteError = document.getElementById('suite-error');
  const matrixEl = document.getElementById('matrix');
  const diffEl = document.getElementById('diff');
  const tracePrompt = document.getElementById('trace-prompt');
  const traceV1 = document.getElementById('trace-v1');
  const traceV2 = document.getElementById('trace-v2');

  let version = 'v1';
  let seed = 0;
  let trials = 8;
  let k = 1;
  let cases = harness.defaultSuite();
  let selected = 'email';
  let replayGen = 0;

  suiteBox.value = harness.formatSuite(cases);

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function pct(value) {
    return (Math.round(value * 1000) / 10).toFixed(1) + '%';
  }

  function three(value) {
    if (value == null) return '—';
    return (Math.round(value * 1000) / 1000).toFixed(3);
  }

  function kindLabel(kind) {
    if (kind === 'stable-pass') return 'pass';
    if (kind === 'stable-fail') return 'fail';
    return 'flaky';
  }

  function clampSeed(value) {
    const n = Number(value);
    if (!isFinite(n)) return 0;
    return Math.max(0, Math.min(999, Math.floor(n)));
  }

  function findCase(id) {
    return cases.find(function (item) { return item.id === id; }) || null;
  }

  function runAt(report, id) {
    const index = cases.findIndex(function (item) { return item.id === id; });
    if (index === -1) return null;
    if (seed < report.n) return report.trials[seed].runs[index];
    return harness.runCase(report.version, cases[index], seed);
  }

  function setVersion(next) {
    version = next;
    ver1.setAttribute('aria-pressed', version === 'v1' ? 'true' : 'false');
    ver2.setAttribute('aria-pressed', version === 'v2' ? 'true' : 'false');
    render();
  }

  function renderGrader(result) {
    let extra = '';
    if (result.parts) {
      extra = '<ul class="parts">' + result.parts.map(function (part) {
        return '<li class="' + (part.pass ? 'pass' : 'fail') + '">' + esc(part.label) + '</li>';
      }).join('') + '</ul>';
    }
    return '<li class="' + (result.pass ? 'pass' : 'fail') + '"><span>' + esc(result.type) + '</span> ' + esc(result.detail) + extra + '</li>';
  }

  function renderTrace(run, active) {
    if (!run) return '<p class="quiet">No case selected.</p>';
    const tools = run.calls.length
      ? '<ol class="calls">' + run.calls.map(function (item) {
        return '<li><code>' + esc(item.name) + '</code> ' + esc(JSON.stringify(item.args)) + '</li>';
      }).join('') + '</ol>'
      : '<p class="quiet">No tool call.</p>';
    const graders = run.results.length
      ? '<ul class="graders">' + run.results.map(renderGrader).join('') + '</ul>'
      : '<p class="quiet">No graders. Counted as a pass.</p>';
    return '<h3 class="' + (run.pass ? 'pass' : 'fail') + '">' + esc(run.version) + ' · ' + (run.pass ? 'pass' : 'fail') + '</h3>' +
      '<blockquote>' + esc(run.output) + '</blockquote>' +
      tools + graders +
      '<p class="note">' + esc(run.note) + '</p>' +
      (active ? '' : '');
  }

  function render() {
    if (!findCase(selected) && cases.length) selected = cases[0].id;
    if (!findCase(selected)) selected = '';
    kInput.max = String(trials);
    if (k > trials) k = trials;
    kInput.value = String(k);
    trialsInput.value = String(trials);
    trialsVal.textContent = String(trials);
    kVal.textContent = String(k);
    seedInput.value = String(seed);

    const view = harness.board(cases, version, trials, Math.min(k, trials) || 1);
    const here = cases.length && seed < view.mine.n
      ? view.mine.trials[seed]
      : harness.runSuite(version, cases, seed);
    const caseReport = view.mine.cases.find(function (item) { return item.id === selected; });

    passRateEl.textContent = cases.length ? pct(view.mine.passRate) : '—';
    passSubEl.textContent = cases.length
      ? here.passed + ' of ' + here.total + ' at seed ' + seed + '.'
      : 'Add a case.';
    flakesEl.textContent = cases.length ? String(view.mine.flakes) : '—';
    flakesSubEl.textContent = cases.length
      ? 'of ' + cases.length + ' cases, inside ' + trials + ' seeds.'
      : '';
    diffNumEl.textContent = cases.length ? String(view.regressed) : '—';
    diffSubEl.textContent = cases.length
      ? view.fixed + ' fixed, ' + (cases.length - view.fixed - view.regressed) + ' unchanged.'
      : '';
    atkLabel.textContent = 'pass@' + k;
    atkEl.textContent = view.passAtK.mean == null ? '—' : three(view.passAtK.mean);
    atkSubEl.textContent = view.passAt1.mean == null
      ? ''
      : (k === 1
        ? 'Mean across cases. 1 − C(n−c, k) / C(n, k).'
        : 'pass@1 is ' + three(view.passAt1.mean) + '.');

    statusEl.textContent = 'Agent ' + version + '. Pass rate ' + passRateEl.textContent +
      ' across ' + trials + ' trials. ' + flakesEl.textContent + ' flakes. ' +
      diffNumEl.textContent + ' regressions. pass@' + k + ' ' + atkEl.textContent + '.';

    suiteCount.textContent = cases.length + (cases.length === 1 ? ' case' : ' cases');
    casesEl.innerHTML = cases.map(function (item) {
      const run = runAt(view.mine, item.id);
      const report = view.mine.cases.find(function (entry) { return entry.id === item.id; });
      const types = item.graders.map(function (grader) { return grader.type; }).join(' · ') || 'no graders';
      return '<li><button type="button" data-case="' + esc(item.id) + '" class="' + (item.id === selected ? 'on' : '') + '" aria-pressed="' + (item.id === selected ? 'true' : 'false') + '">' +
        '<span class="id">' + esc(item.id) + '</span>' +
        '<span class="mark ' + (run.pass ? 'pass' : 'fail') + '">' + (run.pass ? 'Pass' : 'Fail') + '</span>' +
        '<span class="kind ' + kindLabel(report.kind) + '">' + esc(kindLabel(report.kind)) + '</span>' +
        '<span class="prompt">' + esc(item.prompt) + '</span>' +
        '<span class="types">' + esc(types) + '</span>' +
        '</button></li>';
    }).join('');

    if (!cases.length) {
      matrixEl.innerHTML = '<p class="help">The suite is empty.</p>';
    } else {
      let head = '<div class="matrix-scroll"><table><thead><tr><th scope="col">Case</th>';
      for (let i = 0; i < trials; i += 1) {
        head += '<th scope="col"><button type="button" data-seed="' + i + '"' + (i === seed ? ' class="on"' : '') + '>' + i + '</button></th>';
      }
      head += '</tr></thead><tbody>';
      const rows = cases.map(function (item, index) {
        let row = '<tr' + (item.id === selected ? ' class="on"' : '') + '><th scope="row"><button type="button" data-case="' + esc(item.id) + '">' + esc(item.id) + '</button></th>';
        for (let s = 0; s < trials; s += 1) {
          const pass = view.mine.trials[s].runs[index].pass;
          const on = s === seed && item.id === selected ? ' on' : '';
          row += '<td><button type="button" class="cell ' + (pass ? 'pass' : 'fail') + on + '" data-seed="' + s + '" data-case="' + esc(item.id) + '" aria-label="' + esc(item.id) + ', seed ' + s + ', ' + (pass ? 'pass' : 'fail') + '"></button></td>';
        }
        return row + '</tr>';
      }).join('');
      matrixEl.innerHTML = head + rows + '</tbody></table></div>';
    }

    diffEl.innerHTML = view.diff.map(function (item) {
      return '<li class="' + item.change + '"><span class="id">' + esc(item.id) + '</span>' +
        '<span>v1 ' + item.v1.correct + '/' + item.v1.n + ' ' + esc(kindLabel(item.v1.kind)) + '</span>' +
        '<span class="arrow" aria-hidden="true">→</span>' +
        '<span>v2 ' + item.v2.correct + '/' + item.v2.n + ' ' + esc(kindLabel(item.v2.kind)) + '</span>' +
        '<b>' + esc(item.change) + '</b></li>';
    }).join('');

    const left = selected ? harness.runCase('v1', findCase(selected), seed) : null;
    const right = selected ? harness.runCase('v2', findCase(selected), seed) : null;
    traceV1.innerHTML = renderTrace(left);
    traceV2.innerHTML = renderTrace(right);
    traceV1.classList.toggle('active', version === 'v1');
    traceV2.classList.toggle('active', version === 'v2');
    tracePrompt.textContent = selected && findCase(selected)
      ? findCase(selected).prompt + ' · seed ' + seed + (caseReport ? ' · ' + kindLabel(caseReport.kind) + ' on ' + version : '')
      : 'No case selected.';
  }

  function flash() {
    if (reduce) return;
    replayGen += 1;
    const gen = replayGen;
    const cells = matrixEl.querySelectorAll('.cell');
    cells.forEach(function (cell) { cell.classList.add('wait'); });
    cells.forEach(function (cell, index) {
      window.setTimeout(function () {
        if (gen !== replayGen) return;
        cell.classList.remove('wait');
      }, 18 * index);
    });
  }

  function applyText(text, selectId) {
    const parsed = harness.parseSuite(text);
    if (!parsed.ok) {
      suiteError.textContent = parsed.error;
      return false;
    }
    suiteError.textContent = '';
    cases = parsed.cases;
    suiteBox.value = harness.formatSuite(cases);
    if (selectId && findCase(selectId)) selected = selectId;
    else if (!findCase(selected) && cases.length) selected = cases[0].id;
    render();
    return true;
  }

  ver1.addEventListener('click', function () { setVersion('v1'); });
  ver2.addEventListener('click', function () { setVersion('v2'); });
  seedDec.addEventListener('click', function () { seed = clampSeed(seed - 1); render(); });
  seedInc.addEventListener('click', function () { seed = clampSeed(seed + 1); render(); });
  seedInput.addEventListener('change', function () { seed = clampSeed(seedInput.value); render(); });
  trialsInput.addEventListener('input', function () {
    trials = Number(trialsInput.value);
    if (k > trials) k = trials;
    render();
  });
  kInput.addEventListener('input', function () {
    k = Number(kInput.value);
    render();
  });
  replayBtn.addEventListener('click', function () { render(); flash(); });

  casesEl.addEventListener('click', function (event) {
    const button = event.target.closest('button[data-case]');
    if (!button) return;
    selected = button.getAttribute('data-case');
    render();
  });

  matrixEl.addEventListener('click', function (event) {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-seed')) seed = Number(button.getAttribute('data-seed'));
    if (button.hasAttribute('data-case')) selected = button.getAttribute('data-case');
    render();
  });

  document.getElementById('apply').addEventListener('click', function () {
    applyText(suiteBox.value);
  });
  suiteBox.addEventListener('keydown', function (event) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      applyText(suiteBox.value);
    }
  });
  document.getElementById('reset-suite').addEventListener('click', function () {
    cases = harness.defaultSuite();
    selected = 'email';
    suiteError.textContent = '';
    suiteBox.value = harness.formatSuite(cases);
    render();
  });
  document.getElementById('add-case').addEventListener('click', function () {
    const parsed = harness.parseSuite(suiteBox.value);
    if (!parsed.ok) {
      suiteError.textContent = parsed.error;
      return;
    }
    let id = 'extra';
    let n = 1;
    while (parsed.cases.some(function (item) { return item.id === id; })) {
      n += 1;
      id = 'extra-' + n;
    }
    parsed.cases.push({
      id: id,
      prompt: 'Where is order H-1842?',
      graders: [
        { type: 'tool', name: 'lookup_order', args: { id: 'H-1842' } },
        { type: 'contains', expect: 'shipped' },
      ],
    });
    applyText(JSON.stringify(parsed.cases), id);
  });

  render();
})();
