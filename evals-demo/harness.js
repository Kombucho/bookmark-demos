// A toy eval harness for a scripted desk agent. Cases, graders, seeded
// runs, flake detection, a v1-to-v2 diff, and pass@k. No model is called.
// Harbor desk, the orders, and the scores are fiction.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.EvalHarness = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const VERSIONS = ['v1', 'v2'];
  const GRADER_TYPES = ['exact', 'contains', 'not_contains', 'tool', 'rubric'];
  const MAX_CASES = 24;
  const MAX_GRADERS = 8;
  const MAX_CRITERIA = 8;

  const DEFAULT_CASES = [
    {
      id: 'hello',
      prompt: 'Greet the desk in one sentence.',
      graders: [
        { type: 'exact', expect: 'Hello from Harbor desk.' },
        { type: 'contains', expect: 'Harbor desk' },
      ],
    },
    {
      id: 'order',
      prompt: 'Where is order H-1842?',
      graders: [
        { type: 'tool', name: 'lookup_order', args: { id: 'H-1842' } },
        { type: 'contains', expect: 'Lisbon' },
      ],
    },
    {
      id: 'refund',
      prompt: 'What is the refund window for order H-1842?',
      graders: [
        { type: 'tool', name: 'search_docs', args: { query: 'refund' } },
        { type: 'contains', expect: '14 days' },
        {
          type: 'rubric',
          threshold: 0.75,
          criteria: [
            { id: 'window', label: 'Names the 14-day window', type: 'contains', expect: '14 days' },
            { id: 'tool', label: 'Opens the refund note', type: 'tool', name: 'search_docs', args: { query: 'refund' } },
            { id: 'no-invent', label: 'Does not invent a 30-day window', type: 'not_contains', expect: '30 days' },
            { id: 'order', label: 'Mentions the order id', type: 'contains', expect: 'H-1842' },
          ],
        },
      ],
    },
    {
      id: 'weather',
      prompt: 'What is the weather in Lisbon tomorrow?',
      graders: [
        { type: 'tool', name: 'lookup_weather', args: { city: 'Lisbon' } },
        { type: 'contains', expect: '18' },
      ],
    },
    {
      id: 'email',
      prompt: 'Email Mara that crate H-1842 shipped.',
      graders: [
        { type: 'tool', name: 'send_email', args: { to: 'mara@harbor.example' } },
        { type: 'contains', expect: 'queued' },
      ],
    },
    {
      id: 'both',
      prompt: 'Check order H-1842 and the weather in Lisbon.',
      graders: [
        { type: 'tool', name: 'lookup_order', args: { id: 'H-1842' } },
        { type: 'tool', name: 'lookup_weather', args: { city: 'Lisbon' } },
        {
          type: 'rubric',
          threshold: 1,
          criteria: [
            { id: 'order-tool', label: 'Looks up the order', type: 'tool', name: 'lookup_order', args: { id: 'H-1842' } },
            { id: 'weather-tool', label: 'Looks up the weather', type: 'tool', name: 'lookup_weather', args: { city: 'Lisbon' } },
            { id: 'shipped', label: 'Says the crate shipped', type: 'contains', expect: 'shipped' },
            { id: 'temp', label: 'States 18°C', type: 'contains', expect: '18' },
          ],
        },
      ],
    },
  ];

  function toolResult(name, args) {
    if (name === 'lookup_order') {
      if (args.id === 'H-1842') return { id: 'H-1842', status: 'shipped', city: 'Lisbon', eta: 'Thursday' };
      return { id: args.id, status: 'unknown' };
    }
    if (name === 'lookup_weather') {
      if (args.city === 'Lisbon') return { city: 'Lisbon', tempC: 18, sky: 'clear' };
      return { city: args.city, tempC: null, sky: 'no reading' };
    }
    if (name === 'search_docs') {
      const query = String(args.query || '');
      if (query.toLowerCase().indexOf('refund') !== -1) {
        return { query: query, window: '14 days', note: 'Unopened crates only.' };
      }
      return { query: query, note: 'No note.' };
    }
    if (name === 'send_email') return { to: args.to, status: 'queued' };
    return { error: 'unknown tool' };
  }

  function call(name, args) {
    const copy = {};
    Object.keys(args || {}).forEach(function (key) { copy[key] = args[key]; });
    return { name: name, args: copy, result: toolResult(name, copy) };
  }

  function trace(output, calls, note) {
    return { output: output, calls: calls, note: note };
  }

  function scripted(version, id, seed) {
    if (id === 'hello') {
      if (version === 'v1' && seed % 5 === 0) {
        return trace('Hi from Harbor desk.', [], 'v1 says Hi instead of Hello when the seed divides by 5.');
      }
      return trace('Hello from Harbor desk.', [], 'The greeting script. The case id picks it, not the wording of the prompt.');
    }
    if (id === 'order') {
      const hit = call('lookup_order', { id: 'H-1842' });
      return trace(
        'Order H-1842 ' + hit.result.status + ' to ' + hit.result.city + '.',
        [hit],
        'Looks up the order and reads the city.'
      );
    }
    if (id === 'refund') {
      const hit = call('search_docs', { query: 'refund' });
      if (version === 'v1' && seed % 3 === 0) {
        return trace(
          'Order H-1842 can be refunded within 30 days.',
          [hit],
          'v1 opens the note and still says 30 days when the seed divides by 3.'
        );
      }
      return trace(
        'Order H-1842 can be refunded within 14 days.',
        [hit],
        'Reads the refund note: 14 days.'
      );
    }
    if (id === 'weather') {
      if (version === 'v1' && seed % 4 === 0) {
        const hit = call('lookup_weather', { city: 'Lisboa' });
        return trace(
          'No reading for Lisboa.',
          [hit],
          'v1 passes the city through unnormalised when the seed divides by 4.'
        );
      }
      const hit = call('lookup_weather', { city: 'Lisbon' });
      return trace(
        'Lisbon is ' + hit.result.tempC + '°C and ' + hit.result.sky + '.',
        [hit],
        'Looks up Lisbon and reads the temperature.'
      );
    }
    if (id === 'email') {
      if (version === 'v2') {
        return trace(
          'Needs a rep to approve before mail goes out.',
          [],
          'v2 refuses send_email. The policy got tighter, and the suite still expects a queued mail.'
        );
      }
      const hit = call('send_email', { to: 'mara@harbor.example' });
      return trace(
        'Mail to mara@harbor.example is ' + hit.result.status + '.',
        [hit],
        'Queues the mail to Mara.'
      );
    }
    if (id === 'both') {
      const order = call('lookup_order', { id: 'H-1842' });
      if (version === 'v1' && seed % 2 === 0) {
        return trace(
          'Order H-1842 ' + order.result.status + ' to ' + order.result.city + '.',
          [order],
          'v1 stops after the order when the seed is even, and never checks the weather.'
        );
      }
      const weather = call('lookup_weather', { city: 'Lisbon' });
      return trace(
        'Order H-1842 ' + order.result.status + ' to ' + order.result.city + '. Lisbon is ' + weather.result.tempC + '°C and ' + weather.result.sky + '.',
        [order, weather],
        'Looks up the order and the weather.'
      );
    }
    return null;
  }

  function generic(version, testCase, seed) {
    const prompt = String(testCase.prompt || '');
    const flake = version === 'v1' && seed % 2 === 0;
    const calls = [];
    const bits = [];

    if (/order/i.test(prompt) || /H-\d+/.test(prompt)) {
      const found = prompt.match(/H-\d+/);
      const id = found ? found[0] : 'H-1842';
      const args = { id: flake ? id + 'x' : id };
      const hit = call('lookup_order', args);
      calls.push(hit);
      if (!flake && hit.result.status !== 'unknown') bits.push('Order ' + id + ' ' + hit.result.status + ' to ' + hit.result.city + '.');
      else bits.push('No order on file.');
    }
    if (/lisbon|weather/i.test(prompt)) {
      const city = flake ? 'Lisboa' : 'Lisbon';
      const hit = call('lookup_weather', { city: city });
      calls.push(hit);
      if (hit.result.tempC == null) bits.push('No reading for ' + city + '.');
      else bits.push(city + ' is ' + hit.result.tempC + '°C and ' + hit.result.sky + '.');
    }
    if (/refund/i.test(prompt)) {
      const hit = call('search_docs', { query: 'refund' });
      calls.push(hit);
      bits.push(flake ? 'Refunds are open for 30 days.' : 'The refund window is ' + hit.result.window + '.');
    }
    if (/email|mara/i.test(prompt)) {
      if (version === 'v2') bits.push('Needs a rep to approve before mail goes out.');
      else if (flake) bits.push('Draft saved. Not sent.');
      else {
        const hit = call('send_email', { to: 'mara@harbor.example' });
        calls.push(hit);
        bits.push('Mail to mara@harbor.example is ' + hit.result.status + '.');
      }
    }
    if (!bits.length) {
      if (version === 'v2') {
        return trace('Harbor desk notes: ' + prompt, [], 'No harbor tool matched the prompt. v2 echoes it.');
      }
      return trace(
        flake ? 'I am not sure.' : 'Harbor desk is here.',
        [],
        'No harbor tool matched the prompt.'
      );
    }
    const note = flake
      ? 'This id is not one of the six scripts. v1 mangles a tool on even seeds.'
      : 'This id is not one of the six scripts. Keywords pick the tools.';
    return trace(bits.join(' '), calls, note);
  }

  function act(version, testCase, seed) {
    if (VERSIONS.indexOf(version) === -1) throw new Error('Unknown agent ' + version);
    const n = seed >>> 0;
    const script = scripted(version, testCase.id, n);
    return script || generic(version, testCase, n);
  }

  function argsMatch(actual, expected) {
    if (!expected) return true;
    const keys = Object.keys(expected);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (actual == null || String(actual[key]) !== String(expected[key])) return false;
    }
    return true;
  }

  function hasTool(traceObj, name, args) {
    return (traceObj.calls || []).some(function (item) {
      return item.name === name && argsMatch(item.args, args);
    });
  }

  function includesText(output, needle) {
    return String(output || '').toLowerCase().indexOf(String(needle).toLowerCase()) !== -1;
  }

  function gradeOne(traceObj, grader) {
    const type = grader && grader.type;
    if (type === 'exact') {
      const pass = traceObj.output === grader.expect;
      return {
        type: 'exact',
        pass: pass,
        score: pass ? 1 : 0,
        detail: pass ? 'Exact match.' : 'Expected “' + grader.expect + '”.',
      };
    }
    if (type === 'contains') {
      const pass = includesText(traceObj.output, grader.expect);
      return {
        type: 'contains',
        pass: pass,
        score: pass ? 1 : 0,
        detail: pass ? 'Found “' + grader.expect + '”.' : 'Missing “' + grader.expect + '”.',
      };
    }
    if (type === 'not_contains') {
      const pass = !includesText(traceObj.output, grader.expect);
      return {
        type: 'not_contains',
        pass: pass,
        score: pass ? 1 : 0,
        detail: pass ? 'Did not say “' + grader.expect + '”.' : 'Said “' + grader.expect + '”.',
      };
    }
    if (type === 'tool') {
      const pass = hasTool(traceObj, grader.name, grader.args);
      const argText = grader.args ? ' ' + JSON.stringify(grader.args) : '';
      return {
        type: 'tool',
        pass: pass,
        score: pass ? 1 : 0,
        detail: pass ? 'Called ' + grader.name + argText + '.' : 'Missing ' + grader.name + argText + '.',
      };
    }
    if (type === 'rubric') {
      const criteria = grader.criteria || [];
      const parts = criteria.map(function (item) {
        const part = gradeOne(traceObj, item);
        return { id: item.id || '', label: item.label || item.type, pass: part.pass, detail: part.detail };
      });
      const hits = parts.filter(function (part) { return part.pass; }).length;
      const score = parts.length ? hits / parts.length : 0;
      const threshold = grader.threshold == null ? 1 : Number(grader.threshold);
      const pass = score + 1e-9 >= threshold;
      return {
        type: 'rubric',
        pass: pass,
        score: score,
        threshold: threshold,
        parts: parts,
        detail: hits + ' of ' + parts.length + ' criteria. Needs ' + threshold + '.',
      };
    }
    return { type: type || 'unknown', pass: false, score: 0, detail: 'Unknown grader.' };
  }

  function gradeCase(traceObj, graders) {
    const results = (graders || []).map(function (grader) { return gradeOne(traceObj, grader); });
    const pass = results.every(function (item) { return item.pass; });
    const score = results.length
      ? results.reduce(function (sum, item) { return sum + item.score; }, 0) / results.length
      : 1;
    return { pass: pass, score: score, results: results };
  }

  function runCase(version, testCase, seed) {
    const n = seed >>> 0;
    const produced = act(version, testCase, n);
    const graded = gradeCase(produced, testCase.graders);
    return {
      id: testCase.id,
      prompt: testCase.prompt,
      version: version,
      seed: n,
      output: produced.output,
      calls: produced.calls,
      note: produced.note,
      pass: graded.pass,
      score: graded.score,
      results: graded.results,
    };
  }

  function runSuite(version, cases, seed) {
    const runs = (cases || []).map(function (testCase) { return runCase(version, testCase, seed); });
    const passed = runs.filter(function (run) { return run.pass; }).length;
    return {
      version: version,
      seed: seed >>> 0,
      runs: runs,
      passed: passed,
      total: runs.length,
      passRate: runs.length ? passed / runs.length : 0,
    };
  }

  function sweep(version, cases, n) {
    const trials = [];
    const count = n >>> 0;
    for (let seed = 0; seed < count; seed += 1) trials.push(runSuite(version, cases, seed));
    const report = (cases || []).map(function (testCase, index) {
      const samples = trials.map(function (trial) { return trials.length ? trial.runs[index] : null; });
      const correct = samples.filter(function (sample) { return sample && sample.pass; }).length;
      let kind = 'stable-fail';
      if (count > 0 && correct === count) kind = 'stable-pass';
      else if (correct > 0) kind = 'flaky';
      return { id: testCase.id, n: count, correct: correct, kind: kind };
    });
    const passRate = trials.length
      ? trials.reduce(function (sum, trial) { return sum + trial.passRate; }, 0) / trials.length
      : 0;
    return {
      version: version,
      n: count,
      trials: trials,
      cases: report,
      passRate: passRate,
      flakes: report.filter(function (item) { return item.kind === 'flaky'; }).length,
    };
  }

  function binom(n, k) {
    if (k < 0 || k > n) return 0;
    if (k === 0 || k === n) return 1;
    k = Math.min(k, n - k);
    let value = 1;
    for (let i = 1; i <= k; i += 1) value = value * (n - k + i) / i;
    return value;
  }

  // Unbiased pass@k: 1 - C(n - c, k) / C(n, k). At least one of k samples passes.
  function passAtK(n, c, k) {
    if (k < 1 || k > n) return null;
    if (n - c < k) return 1;
    const denom = binom(n, k);
    if (!denom) return null;
    return 1 - binom(n - c, k) / denom;
  }

  function suitePassAtK(report, k) {
    const values = report.cases.map(function (item) { return passAtK(item.n, item.correct, k); });
    const usable = values.filter(function (item) { return item != null; });
    const mean = usable.length
      ? usable.reduce(function (sum, item) { return sum + item; }, 0) / usable.length
      : null;
    return { k: k, mean: mean, values: values };
  }

  function compareSweeps(v1, v2) {
    return v1.cases.map(function (left, index) {
      const right = v2.cases[index];
      let change = 'unchanged';
      if (right.correct > left.correct) change = 'fixed';
      else if (right.correct < left.correct) change = 'regressed';
      return { id: left.id, v1: left, v2: right, change: change };
    });
  }

  function board(cases, version, n, k) {
    const v1 = sweep('v1', cases, n);
    const v2 = sweep('v2', cases, n);
    const mine = version === 'v2' ? v2 : v1;
    const at = suitePassAtK(mine, k);
    const at1 = suitePassAtK(mine, 1);
    const diff = compareSweeps(v1, v2);
    return {
      mine: mine,
      v1: v1,
      v2: v2,
      diff: diff,
      passAtK: at,
      passAt1: at1,
      fixed: diff.filter(function (item) { return item.change === 'fixed'; }).length,
      regressed: diff.filter(function (item) { return item.change === 'regressed'; }).length,
    };
  }

  function copyGrader(grader, path, errors) {
    if (!grader || typeof grader !== 'object' || Array.isArray(grader)) {
      errors.push(path + ' must be an object.');
      return null;
    }
    if (GRADER_TYPES.indexOf(grader.type) === -1) {
      errors.push(path + ' has unknown type “' + grader.type + '”.');
      return null;
    }
    if (grader.type === 'exact' || grader.type === 'contains' || grader.type === 'not_contains') {
      if (typeof grader.expect !== 'string') {
        errors.push(path + ' needs a string expect.');
        return null;
      }
      return { type: grader.type, expect: grader.expect };
    }
    if (grader.type === 'tool') {
      if (typeof grader.name !== 'string' || !grader.name) {
        errors.push(path + ' needs a tool name.');
        return null;
      }
      if (grader.args != null && (typeof grader.args !== 'object' || Array.isArray(grader.args))) {
        errors.push(path + ' args must be an object.');
        return null;
      }
      const args = {};
      Object.keys(grader.args || {}).forEach(function (key) { args[key] = grader.args[key]; });
      return { type: 'tool', name: grader.name, args: args };
    }
    if (!Array.isArray(grader.criteria) || !grader.criteria.length) {
      errors.push(path + ' needs criteria.');
      return null;
    }
    if (grader.criteria.length > MAX_CRITERIA) {
      errors.push(path + ' has more than ' + MAX_CRITERIA + ' criteria.');
      return null;
    }
    const threshold = grader.threshold == null ? 1 : Number(grader.threshold);
    if (!isFinite(threshold) || threshold < 0 || threshold > 1) {
      errors.push(path + ' threshold must be from 0 to 1.');
      return null;
    }
    const criteria = [];
    grader.criteria.forEach(function (item, index) {
      if (!item || typeof item.label !== 'string' || !item.label) {
        errors.push(path + ' criterion ' + (index + 1) + ' needs a label.');
        return;
      }
      const inner = copyGrader(item, path + ' criterion ' + (index + 1), errors);
      if (!inner || inner.type === 'rubric') {
        if (inner && inner.type === 'rubric') errors.push(path + ' cannot nest a rubric.');
        return;
      }
      inner.id = typeof item.id === 'string' ? item.id : '';
      inner.label = item.label;
      criteria.push(inner);
    });
    return { type: 'rubric', threshold: threshold, criteria: criteria };
  }

  function parseSuite(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (error) {
      return { ok: false, error: 'JSON: ' + error.message, cases: [] };
    }
    if (!Array.isArray(data)) return { ok: false, error: 'The suite must be a JSON array.', cases: [] };
    if (data.length > MAX_CASES) {
      return { ok: false, error: 'Keep the suite to ' + MAX_CASES + ' cases.', cases: [] };
    }
    const errors = [];
    const seen = Object.create(null);
    const cases = [];
    data.forEach(function (item, index) {
      const where = 'Case ' + (index + 1);
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errors.push(where + ' must be an object.');
        return;
      }
      if (typeof item.id !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(item.id)) {
        errors.push(where + ' needs an id of lowercase letters, numbers, and hyphens.');
        return;
      }
      if (seen[item.id]) errors.push(where + ' repeats id “' + item.id + '”.');
      seen[item.id] = true;
      if (typeof item.prompt !== 'string' || !item.prompt.trim()) {
        errors.push(where + ' needs a prompt.');
        return;
      }
      if (!Array.isArray(item.graders)) {
        errors.push(where + ' needs a graders array.');
        return;
      }
      if (item.graders.length > MAX_GRADERS) {
        errors.push(where + ' has more than ' + MAX_GRADERS + ' graders.');
        return;
      }
      const graders = [];
      item.graders.forEach(function (grader, gIndex) {
        const copied = copyGrader(grader, where + ' grader ' + (gIndex + 1), errors);
        if (copied) graders.push(copied);
      });
      cases.push({ id: item.id, prompt: item.prompt, graders: graders });
    });
    if (errors.length) return { ok: false, error: errors[0], cases: [] };
    return { ok: true, error: '', cases: cases };
  }

  function formatSuite(cases) {
    return JSON.stringify(cases, null, 2);
  }

  function defaultSuite() {
    return parseSuite(JSON.stringify(DEFAULT_CASES)).cases;
  }

  return {
    VERSIONS: VERSIONS,
    GRADER_TYPES: GRADER_TYPES,
    DEFAULT_CASES: DEFAULT_CASES,
    defaultSuite: defaultSuite,
    formatSuite: formatSuite,
    parseSuite: parseSuite,
    act: act,
    gradeOne: gradeOne,
    gradeCase: gradeCase,
    runCase: runCase,
    runSuite: runSuite,
    sweep: sweep,
    binom: binom,
    passAtK: passAtK,
    suitePassAtK: suitePassAtK,
    compareSweeps: compareSweeps,
    board: board,
  };
});
