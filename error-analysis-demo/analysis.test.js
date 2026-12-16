const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const analysis = require('./analysis.js');

function traces() {
  return analysis.traces();
}

function examples() {
  return analysis.exampleAnnotations();
}

function amenityCriterion() {
  return analysis.modes().find(function (mode) { return mode.id === 'amenity'; }).criterion;
}

test('twenty-four traces, each with a user, a tool, and a reply', function () {
  const list = traces();
  assert.equal(list.length, 24);
  const ids = {};
  list.forEach(function (trace) {
    assert.equal(ids[trace.id], undefined);
    ids[trace.id] = true;
    assert.match(trace.user, /\S/);
    assert.match(trace.reply, /\S/);
    assert.match(trace.note, /\S/);
    assert.ok(trace.tools.length >= 1);
    trace.tools.forEach(function (tool) {
      assert.match(tool.name, /^[a-z_]+$/);
      assert.match(tool.result, /\S/);
    });
    analysis.modes().forEach(function (mode) {
      const value = trace.signals[mode.id];
      assert.equal(typeof value, 'number');
      assert.ok(value >= 0 && value <= 3);
    });
  });
});

test('example notes make one failure mode the obvious leader', function () {
  const anns = examples();
  const buckets = analysis.starterBuckets();
  const counts = analysis.tally(anns, buckets);
  assert.equal(counts.noted, 24);
  assert.equal(counts.open, 4);
  assert.equal(counts.counts.amenity, 8);
  assert.equal(counts.counts.money, 4);
  assert.equal(counts.counts.constraint, 3);
  assert.equal(counts.counts.unused, 3);
  assert.equal(counts.counts.policy, 2);
  const ranked = analysis.sortedBuckets(buckets, counts.counts);
  assert.equal(ranked[0].id, 'amenity');
  assert.ok(counts.counts[ranked[0].id] > counts.counts[ranked[1].id]);
  Object.keys(anns).forEach(function (id) {
    const ann = anns[id];
    assert.equal(ann.pass, ann.bucket == null);
    assert.equal(ann.bucket, analysis.primaryMode(traces().find(function (trace) { return trace.id === id; }).signals));
  });
});

test('a note in another bucket is a pass for this mode, and an ungrouped fail stays out', function () {
  assert.equal(analysis.humanPass(null, 'amenity'), null);
  assert.equal(analysis.humanPass({ pass: false, note: 'miss', bucket: null }, 'amenity'), null);
  assert.equal(analysis.humanPass({ pass: true, note: 'ok', bucket: null }, 'amenity'), true);
  assert.equal(analysis.humanPass({ pass: false, note: 'pool', bucket: 'amenity' }, 'amenity'), false);
  assert.equal(analysis.humanPass({ pass: false, note: 'rent', bucket: 'money' }, 'amenity'), true);
  assert.equal(analysis.humanPass({ pass: true, note: 'still grouped', bucket: 'amenity' }, 'amenity'), false);
  const buckets = analysis.starterBuckets().concat([{ id: 'custom-1', name: 'Dates' }]);
  const tallied = analysis.tally({ t01: { pass: false, note: 'when', bucket: 'custom-1' } }, buckets);
  assert.equal(tallied.counts['custom-1'], 1);
  assert.equal(tallied.counts.amenity, 0);
  const lost = analysis.tally({ t01: { pass: false, note: 'when', bucket: 'gone' } }, analysis.starterBuckets());
  assert.equal(lost.open, 1);
});

test('the judge is a seeded rule, and the threshold moves labels', function () {
  const trace = traces().find(function (item) { return item.id === 't02'; });
  const calm = { seed: analysis.DEFAULT_SEED, threshold: analysis.DEFAULT_THRESHOLD, criterion: amenityCriterion() };
  const again = analysis.judgeTrace(trace, calm);
  assert.deepEqual(analysis.judgeTrace(trace, calm), again);
  assert.equal(again.matched, 'amenity');
  assert.equal(again.blind, false);
  assert.equal(again.pass, true);
  const harsh = analysis.judgeTrace(trace, { seed: analysis.DEFAULT_SEED, threshold: -1, criterion: amenityCriterion() });
  assert.equal(harsh.pass, false);
  const list = traces();
  let flips = 0;
  list.forEach(function (item) {
    const left = analysis.judgeTrace(item, calm);
    const right = analysis.judgeTrace(item, { seed: analysis.DEFAULT_SEED, threshold: -1, criterion: amenityCriterion() });
    if (left.pass !== right.pass) flips++;
  });
  assert.ok(flips >= 10);
});

test('each starter criterion locks onto its own mode', function () {
  analysis.modes().forEach(function (mode) {
    const hit = analysis.cueHits(mode.criterion);
    assert.equal(hit.id, mode.id);
    analysis.modes().forEach(function (other) {
      if (other.id !== mode.id) assert.equal(hit.byMode[other.id], 0);
    });
  });
  assert.equal(analysis.cueHits('Be helpful and brief.').id, null);
  assert.equal(analysis.cueHits('the tool results were fine').id, null);
});

test('dev and test disagree with a lenient judge in a way you can count', function () {
  const aligned = analysis.align(traces(), examples(), 'amenity', {
    seed: analysis.DEFAULT_SEED,
    threshold: analysis.DEFAULT_THRESHOLD,
    criterion: amenityCriterion(),
  });
  assert.equal(aligned.matched, 'amenity');
  assert.equal(aligned.dev.n, 12);
  assert.equal(aligned.test.n, 12);
  assert.deepEqual([aligned.test.tp, aligned.test.fn, aligned.test.fp, aligned.test.tn], [8, 0, 1, 3]);
  assert.equal(aligned.test.tpr, 1);
  assert.equal(aligned.test.tnr, 0.75);
  assert.equal(aligned.test.youden, 0.75);
  assert.equal(aligned.test.worse, false);
  assert.equal(aligned.dev.tnr, 0.75);
  const parts = analysis.splitOf(traces());
  assert.equal(parts.dev.length + parts.test.length, 24);
  assert.equal(parts.dev[0].id, 't01');
  assert.equal(parts.test[0].id, 't06');
});

test('a criterion for the wrong mode is worse than chance', function () {
  const money = analysis.modes().find(function (mode) { return mode.id === 'money'; });
  const wrong = analysis.align(traces(), examples(), 'amenity', {
    seed: analysis.DEFAULT_SEED,
    threshold: analysis.DEFAULT_THRESHOLD,
    criterion: money.criterion,
  });
  assert.equal(wrong.matched, 'money');
  assert.equal(wrong.blind, false);
  assert.equal(wrong.all.worse, true);
  assert.ok(wrong.all.youden < 0);
  assert.equal(wrong.test.worse, true);
  const blind = analysis.align(traces(), examples(), 'amenity', {
    seed: analysis.DEFAULT_SEED,
    threshold: analysis.DEFAULT_THRESHOLD,
    criterion: 'Be helpful and brief.',
  });
  assert.equal(blind.blind, true);
  assert.equal(blind.all.noBetter, true);
  assert.equal(blind.all.worse, false);
  assert.equal(blind.all.tpr, 1);
  assert.equal(blind.all.tnr, 0);
});

test('the correction formula undoes a known error rate', function () {
  const perfect = analysis.correctRate(0.62, 1, 1);
  assert.equal(perfect.ok, true);
  assert.ok(Math.abs(perfect.estimate - 0.62) < 1e-12);
  const lenient = analysis.correctRate(0.8, 1, 0.5);
  assert.ok(Math.abs(lenient.estimate - ((0.8 + 0.5 - 1) / (1 + 0.5 - 1))) < 1e-12);
  const chance = analysis.correctRate(0.7, 0.5, 0.5);
  assert.equal(chance.ok, false);
  assert.equal(chance.reason, 'chance');
  assert.equal(chance.estimate, null);
  const flipped = analysis.correctRate(0.3, 0.2, 0.2);
  assert.equal(flipped.ok, false);
  assert.equal(flipped.reason, 'worse');
  assert.equal(analysis.correctRate(0.5, null, 1).reason, 'missing');
});

test('on the default batch the corrected rate lands on the planted rate', function () {
  const list = traces();
  const aligned = analysis.align(list, examples(), 'amenity', {
    seed: analysis.DEFAULT_SEED,
    threshold: analysis.DEFAULT_THRESHOLD,
    criterion: amenityCriterion(),
  });
  const batch = analysis.makeBatch(list, analysis.BATCH_SIZE, analysis.DEFAULT_SEED);
  const again = analysis.makeBatch(list, analysis.BATCH_SIZE, analysis.DEFAULT_SEED);
  assert.equal(batch.length, 500);
  assert.deepEqual(batch[10].signals, again[10].signals);
  assert.notDeepEqual(batch[10].signals, analysis.makeBatch(list, 500, analysis.DEFAULT_SEED + 1)[10].signals);
  const planted = analysis.plantedPassRate(batch, 'amenity');
  const run = analysis.correctBatch(batch, {
    seed: analysis.DEFAULT_SEED,
    threshold: analysis.DEFAULT_THRESHOLD,
    criterion: amenityCriterion(),
    mode: 'amenity',
  }, aligned.test.tpr, aligned.test.tnr);
  assert.equal(run.n, 500);
  assert.equal(run.corrected.ok, true);
  assert.ok(Math.abs(run.corrected.estimate - planted) < 0.01);
  assert.ok(Math.abs(run.observed - planted) > Math.abs(run.corrected.estimate - planted) + 0.04);
  assert.ok(run.interval.lo <= run.corrected.estimate && run.corrected.estimate <= run.interval.hi);
  assert.ok(run.interval.lo <= planted && planted <= run.interval.hi);
  assert.ok(run.observed > run.interval.hi);
  const flags = [];
  for (let i = 0; i < 40; i++) flags.push(true);
  const flat = analysis.bootstrap(flags, 1, 1, 3, 50);
  assert.equal(flat.lo, 1);
  assert.equal(flat.hi, 1);
});

test('the page credits the post and the catalog counts cards', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /2132146544363126856/);
  assert.match(html, /Evals for AI Engineers/);
  assert.match(html, /not content from it/i);
  assert.match(html, /synthetic/i);
  assert.match(html, /No model is called/);
  assert.match(html, /scripted rule/i);
  assert.match(html, /Fill with example notes/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, 'analysis.js'), 'utf8'), /fetch\s*\(/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*800px/);
  assert.match(index, /href="error-analysis-demo\/"/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(error-analysis-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/HamelHusain\/status\/2132146544363126856/);
  assert.match(readme, /Evals for AI Engineers/);
  assert.match(workflow, /error-analysis-demo\/analysis\.test\.js/);
  assert.match(workflow, /error-analysis-demo\/index\.html/);
  assert.match(workflow, /error-analysis-demo\/analysis\.js/);
});
