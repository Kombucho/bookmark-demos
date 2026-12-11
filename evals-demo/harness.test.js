const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const harness = require('./harness.js');

function suite() {
  return harness.defaultSuite();
}

function byId(cases, id) {
  return cases.find(function (item) { return item.id === id; });
}

test('graders cover exact, contains, a tool call, and a rubric threshold', function () {
  const exact = harness.gradeOne({ output: 'Hello from Harbor desk.', calls: [] }, { type: 'exact', expect: 'Hello from Harbor desk.' });
  assert.equal(exact.pass, true);
  const miss = harness.gradeOne({ output: 'Hi from Harbor desk.', calls: [] }, { type: 'exact', expect: 'Hello from Harbor desk.' });
  assert.equal(miss.pass, false);
  const contains = harness.gradeOne({ output: 'Hi from Harbor desk.', calls: [] }, { type: 'contains', expect: 'harbor desk' });
  assert.equal(contains.pass, true);
  const tool = harness.gradeOne(
    { output: '', calls: [{ name: 'lookup_order', args: { id: 'H-1842', extra: true } }] },
    { type: 'tool', name: 'lookup_order', args: { id: 'H-1842' } }
  );
  assert.equal(tool.pass, true);
  const wrongArg = harness.gradeOne(
    { output: '', calls: [{ name: 'lookup_weather', args: { city: 'Lisboa' } }] },
    { type: 'tool', name: 'lookup_weather', args: { city: 'Lisbon' } }
  );
  assert.equal(wrongArg.pass, false);
  const rubric = harness.gradeOne(
    { output: 'Order H-1842 within 14 days.', calls: [{ name: 'search_docs', args: { query: 'refund' } }] },
    byId(suite(), 'refund').graders[2]
  );
  assert.equal(rubric.pass, true);
  assert.equal(rubric.score, 1);
  const low = harness.gradeOne(
    { output: 'Order H-1842 within 30 days.', calls: [{ name: 'search_docs', args: { query: 'refund' } }] },
    byId(suite(), 'refund').graders[2]
  );
  assert.equal(low.pass, false);
  assert.equal(low.score, 0.5);
  assert.equal(low.parts.length, 4);
});

test('a case passes only when every grader passes', function () {
  const hello = byId(suite(), 'hello');
  const flaky = harness.runCase('v1', hello, 0);
  assert.equal(flaky.output, 'Hi from Harbor desk.');
  assert.equal(flaky.results[0].pass, false);
  assert.equal(flaky.results[1].pass, true);
  assert.equal(flaky.pass, false);
  const clean = harness.runCase('v1', hello, 1);
  assert.equal(clean.output, 'Hello from Harbor desk.');
  assert.equal(clean.pass, true);
});

test('the same seed replays, and another seed can differ', function () {
  const hello = byId(suite(), 'hello');
  assert.deepEqual(harness.runCase('v1', hello, 4), harness.runCase('v1', hello, 4));
  assert.notEqual(harness.runCase('v1', hello, 0).output, harness.runCase('v1', hello, 1).output);
});

test('v1 flakes on the greeting, the refund, the city, and the double check', function () {
  const cases = suite();
  const report = harness.sweep('v1', cases, 8);
  const kind = {};
  report.cases.forEach(function (item) { kind[item.id] = item; });
  assert.equal(kind.hello.correct, 6);
  assert.equal(kind.hello.kind, 'flaky');
  assert.equal(kind.order.correct, 8);
  assert.equal(kind.order.kind, 'stable-pass');
  assert.equal(kind.refund.correct, 5);
  assert.equal(kind.refund.kind, 'flaky');
  assert.equal(kind.weather.correct, 6);
  assert.equal(kind.weather.kind, 'flaky');
  assert.equal(kind.email.correct, 8);
  assert.equal(kind.email.kind, 'stable-pass');
  assert.equal(kind.both.correct, 4);
  assert.equal(kind.both.kind, 'flaky');
  assert.equal(report.flakes, 4);
  assert.equal(harness.runCase('v1', byId(cases, 'refund'), 0).output.indexOf('30 days') !== -1, true);
  assert.equal(harness.runCase('v1', byId(cases, 'refund'), 1).output.indexOf('14 days') !== -1, true);
  assert.equal(harness.runCase('v1', byId(cases, 'weather'), 0).calls[0].args.city, 'Lisboa');
  assert.equal(harness.runCase('v1', byId(cases, 'weather'), 1).calls[0].args.city, 'Lisbon');
  assert.equal(harness.runCase('v1', byId(cases, 'both'), 0).calls.length, 1);
  assert.equal(harness.runCase('v1', byId(cases, 'both'), 1).calls.length, 2);
});

test('v2 fixes the flakes and refuses the mail', function () {
  const cases = suite();
  const report = harness.sweep('v2', cases, 8);
  report.cases.forEach(function (item) {
    if (item.id === 'email') {
      assert.equal(item.correct, 0);
      assert.equal(item.kind, 'stable-fail');
    } else {
      assert.equal(item.correct, 8);
      assert.equal(item.kind, 'stable-pass');
    }
  });
  const mail = harness.runCase('v2', byId(cases, 'email'), 3);
  assert.equal(mail.calls.length, 0);
  assert.equal(mail.pass, false);
  assert.match(mail.output, /approve/);
  const v1mail = harness.runCase('v1', byId(cases, 'email'), 3);
  assert.equal(v1mail.pass, true);
  assert.equal(v1mail.calls[0].name, 'send_email');
  assert.equal(v1mail.calls[0].args.to, 'mara@harbor.example');
});

test('the diff marks the mail as a regression and the flakes as fixes', function () {
  const cases = suite();
  const diff = harness.compareSweeps(harness.sweep('v1', cases, 8), harness.sweep('v2', cases, 8));
  const change = {};
  diff.forEach(function (item) { change[item.id] = item.change; });
  assert.equal(change.hello, 'fixed');
  assert.equal(change.order, 'unchanged');
  assert.equal(change.refund, 'fixed');
  assert.equal(change.weather, 'fixed');
  assert.equal(change.email, 'regressed');
  assert.equal(change.both, 'fixed');
  const view = harness.board(cases, 'v1', 8, 1);
  assert.equal(view.fixed, 4);
  assert.equal(view.regressed, 1);
  assert.equal(view.mine.flakes, 4);
});

test('pass@k is the unbiased at-least-one estimate', function () {
  assert.equal(harness.binom(8, 2), 28);
  assert.equal(harness.binom(7, 2), 21);
  assert.equal(harness.passAtK(8, 8, 1), 1);
  assert.equal(harness.passAtK(8, 0, 1), 0);
  assert.equal(harness.passAtK(8, 6, 1), 0.75);
  assert.equal(harness.passAtK(8, 1, 2), 1 - 21 / 28);
  assert.equal(harness.passAtK(8, 6, 3), 1);
  assert.equal(harness.passAtK(8, 1, 9), null);
  const cases = suite();
  const v1 = harness.suitePassAtK(harness.sweep('v1', cases, 8), 1);
  assert.ok(Math.abs(v1.mean - (4.625 / 6)) < 1e-9);
  const v1k = harness.suitePassAtK(harness.sweep('v1', cases, 8), 8);
  assert.equal(v1k.mean, 1);
  const v2 = harness.suitePassAtK(harness.sweep('v2', cases, 8), 4);
  assert.ok(Math.abs(v2.mean - (5 / 6)) < 1e-9);
  assert.equal(v2.values[4], 0);
});

test('an edited suite is parsed, and a new id uses the keyword policy', function () {
  const bad = harness.parseSuite('{');
  assert.equal(bad.ok, false);
  assert.match(bad.error, /JSON/);
  const shape = harness.parseSuite('{}');
  assert.equal(shape.ok, false);
  const dup = harness.parseSuite(JSON.stringify([
    { id: 'extra', prompt: 'Hello', graders: [] },
    { id: 'extra', prompt: 'Hello again', graders: [] },
  ]));
  assert.equal(dup.ok, false);
  assert.match(dup.error, /repeats/);
  const weird = harness.parseSuite(JSON.stringify([
    { id: 'extra', prompt: 'Hello', graders: [{ type: 'regex', expect: 'x' }] },
  ]));
  assert.equal(weird.ok, false);
  const nested = harness.parseSuite(JSON.stringify([
    { id: 'extra', prompt: 'Hello', graders: [{ type: 'rubric', criteria: [{ label: 'Again', type: 'rubric', criteria: [{ label: 'No', type: 'exact', expect: 'x' }] }] }] },
  ]));
  assert.equal(nested.ok, false);
  const parsed = harness.parseSuite(JSON.stringify([
    {
      id: 'extra',
      prompt: 'Where is order H-1842?',
      graders: [
        { type: 'tool', name: 'lookup_order', args: { id: 'H-1842' } },
        { type: 'contains', expect: 'shipped' },
      ],
    },
  ]));
  assert.equal(parsed.ok, true);
  assert.equal(harness.runCase('v1', parsed.cases[0], 0).pass, false);
  assert.equal(harness.runCase('v1', parsed.cases[0], 1).pass, true);
  assert.equal(harness.runCase('v2', parsed.cases[0], 0).pass, true);
  const round = harness.parseSuite(harness.formatSuite(suite()));
  assert.equal(round.ok, true);
  assert.deepEqual(round.cases.map(function (item) { return item.id; }), suite().map(function (item) { return item.id; }));
  const empty = harness.parseSuite(JSON.stringify([{ id: 'quiet', prompt: 'Anything.', graders: [] }]));
  assert.equal(harness.runCase('v1', empty.cases[0], 0).pass, true);
});

test('the page stays local and the index counts the catalog', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /No model is called/);
  assert.match(html, /kaggle\.com\/competitions\/5-day-ai-evaluation-intensive-course-with-google/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*800px/);
  assert.match(index, /href="evals-demo\/"/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(evals-demo\/\)/);
  assert.match(readme, /5-day-ai-evaluation-intensive-course-with-google/);
  assert.match(workflow, /evals-demo\/harness\.test\.js/);
  assert.match(workflow, /evals-demo\/index\.html/);
  assert.match(workflow, /evals-demo\/harness\.js/);
});
