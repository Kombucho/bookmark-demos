const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Lab = require('./weinstein.js');

test('the same seed replays the same weeks', function () {
  const a = Lab.analyze();
  const b = Lab.analyze();
  assert.equal(a.config.seed, Lab.DEFAULTS.seed);
  assert.equal(a.config.maLength, 30);
  assert.equal(a.config.vixLength, 22);
  assert.ok(a.rows.length > 160);
  assert.deepEqual(a.rows.map(function (row) { return row.close; }), b.rows.map(function (row) { return row.close; }));
  assert.deepEqual(a.rows.map(function (row) { return row.volume; }), b.rows.map(function (row) { return row.volume; }));
  assert.equal(a.rows.filter(function (row) { return row.preamble; }).length, 0);
});

test('sanitize keeps the controls inside their ranges', function () {
  const wild = Lab.sanitize({ seed: 'nope', maLength: 2, vixLength: 90, bandLength: 1, bandMult: 9 });
  assert.equal(wild.seed, Lab.DEFAULTS.seed);
  assert.equal(wild.maLength, 8);
  assert.equal(wild.vixLength, 52);
  assert.equal(wild.bandLength, 5);
  assert.equal(wild.bandMult, 3.5);
  assert.equal(Lab.sanitize({ seed: 42.8, maLength: 30, bandMult: 1.25 }).seed, 43);
  assert.equal(Lab.sanitize({ bandMult: 1.25 }).bandMult, 1.3);
});

test('the moving average, the fix, and the band match the formulas', function () {
  assert.deepEqual(Lab.sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
  const bars = [
    { close: 10, low: 9 },
    { close: 12, low: 11 },
    { close: 11, low: 10 },
    { close: 15, low: 13 },
    { close: 14, low: 8 },
  ];
  const fix = Lab.vixFix(bars, 3);
  assert.equal(fix[0], null);
  assert.ok(Math.abs(fix[2] - ((12 - 10) / 12) * 100) < 1e-9);
  assert.ok(Math.abs(fix[4] - ((15 - 8) / 15) * 100) < 1e-9);
  const band = Lab.bollinger([1, 2, 3, 4, 5], 5, 2);
  const stdev = Math.sqrt(2);
  assert.ok(Math.abs(band.mid[4] - 3) < 1e-9);
  assert.ok(Math.abs(band.upper[4] - (3 + 2 * stdev)) < 1e-9);
  const pct = Lab.percentileLine([null, 10, 40, 20], 3, 0.85);
  assert.equal(pct[0], null);
  assert.equal(pct[2], null);
  assert.ok(Math.abs(pct[3] - 40 * 0.85) < 1e-9);
});

test('stage follows the slope and the side of the average, and a pullback stays in stage 2', function () {
  assert.equal(Lab.stageAt(null, 110, 100, 90), 2);
  assert.equal(Lab.stageAt(null, 80, 100, 110), 4);
  assert.equal(Lab.stageAt(4, 100, 100, 100), 1);
  assert.equal(Lab.stageAt(2, 100, 100, 100), 3);
  assert.equal(Lab.stageAt(2, 99, 100, 96), 2);
  assert.equal(Lab.stageAt(1, 99, 100, 96), 1);
  assert.equal(Lab.stageAt(4, 105, 100, 110), 4);
  assert.equal(Lab.stageAt(2, 105, 100, 110), 3);
  const flatMa = [100, 100, 100, 100, 100, 100];
  const flat = Lab.classifySeries(flatMa, flatMa);
  assert.equal(flat[3], null);
  assert.equal(flat[4], 3);
});

test('a spike run is marked on its highest week, and a quiet fix is ignored', function () {
  const vf = [5, 25, 40, 22, 8, 30];
  const upper = [10, 10, 10, 10, 10, 10];
  const pct = [10, 10, 10, 10, 10, 10];
  const marked = Lab.flags(vf, upper, pct);
  assert.deepEqual(marked.hot, [false, true, true, true, false, true]);
  assert.deepEqual(marked.signal, [false, false, true, false, false, true]);
  const quiet = Lab.flags([3, 4, 3.5], [2, 2, 2], [2, 2, 2]);
  assert.deepEqual(quiet.signal, [false, false, false]);
});

test('forward returns stop at the end of the series', function () {
  const bars = [100, 110, 120, 130, 140].map(function (close) {
    return { close: close };
  });
  assert.ok(Math.abs(Lab.forwardReturn(bars, 0, 4) - 0.4) < 1e-9);
  assert.equal(Lab.forwardReturn(bars, 2, 4), null);
  assert.equal(Lab.forwardReturn(bars, 0, 0), 0);
});

test('Wyckoff tags use volume, range, and the stage', function () {
  const down = { open: 10, close: 9, high: 10.2, low: 8.2, volume: 200 };
  const up = { open: 9, close: 10, high: 10.1, low: 8.9, volume: 200 };
  const quiet = { open: 10, close: 10.1, high: 10.2, low: 9.9, volume: 40 };
  assert.equal(Lab.wyckoffTag(down, 4, 100, 100), 'selling-climax');
  assert.equal(Lab.wyckoffTag(quiet, 1, 100, 80), 'dry-up');
  assert.equal(Lab.wyckoffTag(up, 2, 100, 100), 'markup');
  assert.equal(Lab.wyckoffTag(down, 3, 100, 100), 'distribution');
  assert.equal(Lab.wyckoffTag(down, 2, 100, 100), null);
});

test('the default series spends weeks in every stage and flags capitulation lows', function () {
  const run = Lab.analyze();
  [1, 2, 3, 4].forEach(function (stage) {
    assert.ok(run.stats.weeks[stage] > 8, 'stage ' + stage + ' has ' + run.stats.weeks[stage]);
  });
  assert.equal(run.stats.weeks[1] + run.stats.weeks[2] + run.stats.weeks[3] + run.stats.weeks[4], run.stats.classified);
  assert.ok(run.stats.classified <= run.stats.total);
  assert.ok(run.stats.signals >= 1);
  run.signals.forEach(function (signal) {
    const row = run.rows[signal.index];
    assert.equal(row.signal, true);
    assert.ok(row.vf >= Lab.MIN_FIX);
    assert.ok(row.hot);
  });
  assert.ok(run.rows.some(function (row) { return row.shock && row.signal; }));
  const tags = run.notes.map(function (note) { return note.tag; });
  assert.ok(tags.includes('selling-climax'));
  assert.ok(tags.includes('dry-up'));
  assert.ok(tags.includes('markup'));
  assert.ok(tags.includes('distribution'));
  assert.equal(new Set(tags).size, tags.length);
});

test('the page stays local and names the source', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /not financial advice/i);
  assert.match(html, /VixFix = \(highest close over N/);
  assert.match(html, /2127642550400111012/);
  assert.match(html, /Synthetic data/);
  assert.match(app, /WeinsteinLab/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(css, /#f4efe4|#fbf7ef/);
  assert.match(index, /href="weinstein-vixfix-demo\/"/);
  assert.match(readme, /\(weinstein-vixfix-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/_zheergen\/status\/2127642550400111012/);
  assert.match(workflow, /weinstein-vixfix-demo\/weinstein\.test\.js/);
  assert.match(workflow, /weinstein-vixfix-demo\/index\.html/);
});
