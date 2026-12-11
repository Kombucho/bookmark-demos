const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const book = require('./book.js');

function close(actual, expected, tol) {
  const limit = tol == null ? 1e-9 : tol;
  assert.ok(Math.abs(actual - expected) < limit, actual + ' vs ' + expected);
}

function tape(pier, wharf, half) {
  const spread = half == null ? 0.1 : half;
  return pier.map(function (mid, i) {
    const other = wharf ? wharf[i] : mid;
    return {
      i: i,
      pierMid: mid,
      pierBid: mid - spread,
      pierAsk: mid + spread,
      wharfMid: other,
    };
  });
}

function quietConfig(extra) {
  return Object.assign({
    feeBps: 0,
    threshold: 0.5,
    signals: {
      momentum: { enabled: false, weight: 1, lookback: 3, scale: 0.01 },
      reversion: { enabled: false, weight: 1, lookback: 4, scale: 0.01 },
      spread: { enabled: false, weight: 1, lookback: 2, scale: 0.01 },
    },
  }, extra || {});
}

test('the same seed reprints the tape, and another seed does not', function () {
  const a = book.generateTape({ seed: 7, ticks: 80 });
  const b = book.generateTape({ seed: 7, ticks: 80 });
  const c = book.generateTape({ seed: 8, ticks: 80 });
  assert.equal(a.length, 80);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.map(function (row) { return row.pierMid; }), c.map(function (row) { return row.pierMid; }));
  a.forEach(function (row) {
    assert.ok(row.pierBid < row.pierMid && row.pierMid < row.pierAsk);
    assert.ok(row.pierMid > 0 && row.wharfMid > 0);
  });
});

test('momentum, reversion, and the spread take the sign the desk claims', function () {
  const rising = tape([100, 100, 100, 100, 101]);
  const mom = book.signalAt(rising, 4, 'momentum', 3, 0.01);
  close(mom.value, 1);
  assert.equal(mom.valid, true);
  assert.equal(book.signalAt(rising, 2, 'momentum', 3, 0.01).valid, false);

  const spiked = tape([100, 100, 100, 110]);
  const fade = book.signalAt(spiked, 3, 'reversion', 4, 0.01);
  assert.ok(fade.value < 0, 'a print above its average is a negative fade');
  close(fade.raw, (102.5 - 110) / 110);

  const cheap = tape([100], [101]);
  const gap = book.signalAt(cheap, 0, 'spread', 2, 0.01);
  assert.equal(gap.valid, false);
  const gapOk = book.signalAt(tape([100, 100], [101, 101]), 1, 'spread', 2, 0.01);
  close(gapOk.value, 1);
  close(gapOk.raw, 0.01);

  assert.equal(book.signalAt(rising, 4, 'nope', 3, 0.01).valid, false);
  assert.equal(book.signalAt(tape([0, 0, 0, 0]), 3, 'momentum', 2, 0.01).valid, false);
});

test('the mix ignores a disabled, invalid, or zero-weight signal', function () {
  const faded = book.combine([
    { id: 'momentum', value: 1, valid: true, weight: 0, enabled: true },
    { id: 'reversion', value: -0.5, valid: true, weight: 2, enabled: true },
  ]);
  close(faded.score, -0.5);
  assert.deepEqual(faded.used, ['reversion']);

  const one = book.combine([
    { id: 'momentum', value: 1, valid: true, weight: 1, enabled: false },
    { id: 'spread', value: 0.25, valid: true, weight: 1, enabled: true },
    { id: 'reversion', value: -1, valid: false, weight: 1, enabled: true },
  ]);
  close(one.score, 0.25);

  const flipped = book.combine([
    { id: 'momentum', value: 1, valid: true, weight: -1, enabled: true },
  ]);
  close(flipped.score, -1);
  assert.deepEqual(book.combine([]).used, []);
});

test('the position holds inside the band and flattens inside the quiet part', function () {
  assert.equal(book.decide(0.5, 0, 0.4, 0.16), 1);
  assert.equal(book.decide(0.2, 1, 0.4, 0.16), 1);
  assert.equal(book.decide(0.05, 1, 0.4, 0.16), 0);
  assert.equal(book.decide(-0.5, 0, 0.4, 0.16), -1);
  assert.equal(book.decide(0.2, -1, 0.4, 0.16), -1);
  assert.equal(book.decide(Number.NaN, 1, 0.4, 0.16), 1);
});

test('a rising tape with only momentum buys at the ask and marks the open gain', function () {
  const pier = [];
  for (let i = 0; i < 8; i += 1) pier.push(100);
  pier[4] = 101;
  pier[5] = 102;
  pier[6] = 103;
  pier[7] = 104;
  const run = book.simulate(tape(pier, null, 0.1), quietConfig({
    signals: {
      momentum: { enabled: true, weight: 1, lookback: 3, scale: 0.01 },
    },
  }));
  assert.equal(run.orders.length, 1);
  assert.equal(run.orders[0].side, 'buy');
  assert.equal(run.orders[0].qty, 1);
  assert.equal(run.orders[0].i, 4);
  close(run.orders[0].price, 101.1);
  close(run.frames[4].equity, -0.1);
  close(run.frames[7].equity, 2.9);
  assert.equal(run.summary.endPosition, 1);
  close(run.summary.fees, 0);
});

test('a negative weight shorts the same rise, and a round trip pays the fee', function () {
  const pier = [];
  for (let i = 0; i < 12; i += 1) pier.push(100 + i * 0.4);
  for (let i = 0; i < 12; i += 1) pier.push(104.4 - i * 0.5);
  const up = book.simulate(tape(pier, null, 0.05), quietConfig({
    feeBps: 10,
    threshold: 0.4,
    signals: { momentum: { enabled: true, weight: -1, lookback: 4, scale: 0.004 } },
  }));
  assert.equal(up.orders[0].side, 'sell');
  assert.ok(up.summary.fees > 0);
  assert.ok(up.orders.length >= 2);

  const off = book.simulate(tape(pier), quietConfig());
  assert.equal(off.orders.length, 0);
  assert.equal(off.summary.endEquity, 0);
  assert.equal(off.summary.endPosition, 0);
  off.frames.forEach(function (frame) { close(frame.equity, 0); });
});

test('each signal alone is a different book, and the defaults stay finite', function () {
  const full = book.run({ seed: 3, ticks: 120, feeBps: 2, threshold: 0.42 });
  const mom = book.isolate(full.ticks, full.config, 'momentum');
  const fade = book.isolate(full.ticks, full.config, 'reversion');
  const gap = book.isolate(full.ticks, full.config, 'spread');
  assert.equal(mom.orders.length > 0, true);
  assert.ok(fade.summary.trades + gap.summary.trades > 0);
  const signatures = [mom, fade, gap].map(function (run) {
    return run.orders.map(function (order) { return order.i + order.side; }).join(',');
  });
  assert.equal(new Set(signatures).size, 3);
  assert.equal(Number.isFinite(full.summary.endEquity), true);
  assert.ok(full.summary.maxDrawdown >= 0);
  assert.ok(full.summary.fees >= 0);
  full.frames.forEach(function (frame) {
    assert.ok(frame.position === -1 || frame.position === 0 || frame.position === 1);
    assert.equal(Number.isFinite(frame.score), true);
  });
});

test('sanitize clamps the knobs and keeps the quiet band inside the entry band', function () {
  const cfg = book.sanitize({
    seed: -4,
    ticks: 9,
    feeBps: 80,
    threshold: 0,
    signals: { momentum: { weight: 9, lookback: 1, scale: 0 } },
  });
  assert.equal(cfg.ticks, 40);
  assert.equal(cfg.feeBps, 25);
  assert.equal(cfg.threshold, 0.05);
  close(cfg.flat, 0.02);
  assert.equal(cfg.signals.momentum.weight, 2);
  assert.equal(cfg.signals.momentum.lookback, 2);
  assert.equal(cfg.signals.momentum.scale, book.DEFAULTS.signals.momentum.scale);
  assert.equal(cfg.signals.reversion.enabled, true);
  assert.equal(book.formatMarks(1.2), '+1.20');
  assert.equal(book.formatMarks(-0.5), '−0.50');
  assert.equal(book.formatMarks(0), '0.00');
  assert.equal(book.formatPrice(100.256), '100.26');
  assert.equal(book.positionName(1), 'Long');
  assert.equal(book.positionName(-1), 'Short');
  assert.equal(book.positionName(0), 'Flat');
});

test('the page says the tape is synthetic, names monte, and is linked from the index', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /[Ss]ynthetic/);
  assert.match(html, /[Nn]ot (financial )?advice/);
  assert.match(html, /https:\/\/github\.com\/monad-xyz\/monte/);
  assert.match(html, /https:\/\/x\.com\/keoneHD\/status\/2130471115718074863/);
  assert.match(html, /not the Rust engine|does not speak to a venue|Not that engine/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(app, /MonteBook/);
  assert.match(index, /href="monte-demo\/"/);
  assert.match(readme, /\[Monte desk\]\(monte-demo\/\)/);
  assert.match(workflow, /monte-demo\/book\.js/);
  assert.match(workflow, /monte-demo\/book\.test\.js/);
});
