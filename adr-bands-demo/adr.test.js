const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const adr = require('./adr.js');

test('the same seed replays the same sessions', function () {
  const a = adr.generate();
  const b = adr.generate();
  assert.equal(a.sessions.length, adr.SAMPLE_DAYS);
  assert.equal(a.sessions[0].bars.length, adr.BARS);
  assert.deepEqual(a.sessions.map(function (day) { return day.close; }), b.sessions.map(function (day) { return day.close; }));
  assert.equal(a.config.lookback, 14);
});

test('sanitize keeps the controls inside their ranges', function () {
  const wild = adr.sanitize({ seed: 'nope', days: 3, lookback: 99, lookahead: 0, regime: 'moon' });
  assert.equal(wild.seed, adr.DEFAULTS.seed);
  assert.equal(wild.days, 24);
  assert.equal(wild.lookback, 20);
  assert.equal(wild.lookahead, adr.DEFAULTS.lookahead);
  assert.equal(wild.regime, 'calm');
  assert.equal(adr.sanitize({ lookback: 5, lookahead: 12, regime: 'volatile' }).regime, 'volatile');
});

test('ADR is the mean of the previous N ranges, and the bands sit on the open', function () {
  const days = [];
  for (let i = 0; i < 6; i++) {
    days.push({ high: 10 + i, low: i, open: 5, bars: [] });
  }
  assert.equal(adr.averageRange(days, 5, 5), (10 + 10 + 10 + 10 + 10) / 5);
  assert.equal(adr.averageRange(days, 2, 5), null);
  assert.equal(adr.bandPrice(100, 4, 2, 'up'), 108);
  assert.equal(adr.bandPrice(100, 4, 0.5, 'down'), 98);
  const run = adr.generate({ days: 30, lookback: 5 });
  const day = run.sessions[3];
  day.touches.forEach(function (touch) {
    const sign = touch.side === 'up' ? 1 : -1;
    assert.ok(Math.abs(touch.price - (day.open + sign * touch.mult * day.adr)) < 1e-6);
  });
});

test('a tagged band is scored only when the lookahead fits', function () {
  const bars = [];
  for (let i = 0; i < 8; i++) {
    const close = i < 3 ? 100 + i : 100 - (i - 3);
    bars.push({ open: close, high: close + 0.2, low: close - 0.2, close: close });
  }
  const day = { open: 100, bars: bars };
  assert.equal(adr.firstTouch(day, 102), 2);
  assert.equal(adr.firstTouch(day, 110), -1);
  assert.equal(adr.outcome(day, 2, 102, 4), 'revert');
  assert.equal(adr.outcome(day, 6, 102, 4), null);
  const push = { open: 100, bars: bars.map(function (_, i) {
    const close = 100 + i;
    return { open: close, high: close, low: close, close: close };
  }) };
  assert.equal(adr.outcome(push, 1, 101, 4), 'continue');
});

test('on the default calm seed ±1 prints more often than ±2, and ±2 comes back more often', function () {
  const run = adr.generate();
  const one = run.summary[1];
  const two = run.summary[2];
  assert.equal(one.mult, 1);
  assert.equal(two.mult, 2);
  assert.ok(one.dayRate > two.dayRate * 2, one.dayRate + ' vs ' + two.dayRate);
  assert.ok(two.counted >= 4, '±2 samples ' + two.counted);
  assert.ok(two.revertRate > one.revertRate + 0.12, two.revertRate + ' vs ' + one.revertRate);
  assert.ok(one.revertRate > 0.35 && one.revertRate < 0.8);
  assert.match(run.lesson, /±1D was touched/);
  const trend = adr.generate({ regime: 'trending' });
  assert.ok(trend.summary[1].continueRate + trend.summary[1].flatRate > trend.summary[1].revertRate);
});

test('the page stays local and names the source', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /not trading advice/i);
  assert.match(html, /2126891857900884159/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="adr-bands-demo\/"/);
  assert.match(readme, /\(adr-bands-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/Oncha1nd\/status\/2126891857900884159/);
});
