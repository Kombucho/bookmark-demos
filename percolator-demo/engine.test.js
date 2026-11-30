const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sim = require('./engine.js');

function walk(state, fraction) {
  const target = Math.floor(state.mark * fraction);
  let cursor = state;
  for (let i = 0; i < 40 && cursor.mark !== target; i++) {
    const step = sim.crank(cursor, target);
    if (step.state.mark === cursor.mark) break;
    cursor = step.state;
  }
  return cursor;
}

test('haircut, firewall loss, and the oracle clamp match the spec formulas', function () {
  assert.equal(sim.haircutPayout(110, 200, 220), 100);
  assert.equal(sim.haircutPayout(110, 50, 220), 25);
  assert.equal(sim.haircutPayout(0, 50, 220), 0);
  const loss = sim.applyFirewallLoss(100, 40, 15, 120);
  assert.equal(loss.pnlBurned, 15);
  assert.equal(loss.freeDeb, 100);
  assert.equal(loss.lockDeb, 5);
  assert.equal(loss.shortfall, 0);
  assert.equal(loss.freeCap, 0);
  assert.equal(loss.legLock, 35);
  const broke = sim.applyFirewallLoss(10, 5, 0, 40);
  assert.equal(broke.shortfall, 25);
  assert.equal(broke.freeCap, 0);
  assert.equal(broke.legLock, 0);
  const step = sim.clampOracle(10000, 100, 100);
  assert.equal(step.price, 9900);
  assert.equal(step.clamped, true);
  assert.ok(step.bps <= 100);
  assert.equal(sim.refBuy(100, 110, 0, 10000), 110);
  assert.equal(sim.refSell(100, 110, 0, 10000), 100);
  assert.equal(sim.refSell(100, 110, 50, 10000), 50);
});

test('the opening book balances and a wick cannot jump the oracle', function () {
  const open = sim.createInitial();
  const again = sim.createInitial();
  assert.deepEqual(open.accounts.map(function (account) { return account.capital; }), again.accounts.map(function (account) { return account.capital; }));
  assert.equal(sim.netQty(open), 0);
  assert.equal(sim.invariants(open).ok, true);
  const before = sim.buckets(open);
  const wick = sim.crank(open, Math.floor(open.mark * 0.5));
  assert.equal(wick.clamped, true);
  assert.ok(wick.state.mark > open.mark * 0.98);
  assert.equal(wick.vaultSame, true);
  assert.deepEqual(sim.buckets(wick.state), before);
  assert.equal(sim.invariants(wick.state).ok, true);
});

test('a bankrupt long is socialized, and insurance stays put when the draw cap is zero', function () {
  let state = walk(sim.createInitial(), 0.85);
  const insurance = state.insurance;
  const hit = sim.liquidate(state, 'ada');
  assert.equal(hit.ok, true);
  assert.equal(hit.insure, 0);
  assert.equal(hit.state.insurance, insurance);
  assert.equal(hit.state.lastFeeFromInsurance, 0);
  assert.equal(sim.netQty(hit.state), 0);
  assert.equal(sim.invariants(hit.state).ok, true);
  const ben = hit.state.accounts.filter(function (account) { return account.id === 'ben'; })[0];
  assert.ok(ben.posPnl > 0);
  const flat = sim.flatten(hit.state);
  const resolved = sim.resolve(flat.state);
  assert.equal(resolved.ok, true);
  assert.ok(resolved.ratio < 1);
  assert.equal(sim.invariants(resolved.state).buckets.sum, sim.invariants(resolved.state).buckets.V);
  assert.equal(resolved.state.accounts.every(function (account) { return account.posPnl === 0; }), true);
});

test('raising the insurance draw cap moves I into the payable pool, and the rest is haircut', function () {
  let state = sim.setRisk(sim.createInitial(), { maxInsDrawBps: 1000 });
  const insurance = state.insurance;
  state = walk(state, 0.85);
  const hit = sim.liquidateAll(state);
  const cap = Math.floor(insurance * 1000 / 10000);
  assert.equal(hit.state.insurance, insurance - cap);
  assert.ok(sim.view(hit.state).face > hit.state.realized);
  const resolved = sim.resolve(sim.flatten(hit.state).state);
  assert.ok(resolved.ratio < 1);
  assert.equal(sim.invariants(resolved.state).ok, true);
});

test('the AMM clamps size, rejects a stale feed, and keeps the vault identity', function () {
  const open = sim.createInitial();
  const quote = sim.quote(open, true, 10000);
  assert.equal(quote.ok, true);
  assert.ok(quote.edge >= 13);
  assert.ok(quote.exec > open.mark);
  const huge = sim.trade(open, 'dee', true, 1000000);
  assert.equal(huge.ok, true);
  assert.equal(huge.quote.clamped, true);
  assert.equal(huge.quote.fill, open.amm.maxFillQty);
  assert.equal(sim.netQty(huge.state), 0);
  assert.equal(sim.invariants(huge.state).ok, true);
  const stale = sim.trade(sim.setRisk(open, { feedFresh: false }), 'dee', true, 10000);
  assert.equal(stale.ok, false);
  assert.equal(stale.code, 300);
  const bought = sim.trade(open, 'dee', true, 10000);
  const sold = sim.trade(bought.state, 'dee', false, 10000);
  assert.equal(sold.ok, true);
  assert.equal(sim.netQty(sold.state), 0);
  assert.equal(sim.invariants(sold.state).ok, true);
  assert.ok(sold.state.rewards > 0);
  const dee = sold.state.accounts.filter(function (account) { return account.id === 'dee'; })[0];
  assert.ok(dee.capital < 500000);
});

test('raiding another leg is rejected and the margin does not move', function () {
  const open = sim.createInitial();
  const raid = sim.attackRaid(open, 'ada');
  assert.equal(raid.ok, false);
  assert.equal(raid.code, 'firewall');
  assert.equal(raid.state.accounts[0].otherLocked, 40000);
  assert.equal(raid.state.accounts[0].capital, open.accounts[0].capital);
  assert.equal(sim.invariants(raid.state).ok, true);
});

test('the page stays local and names the repos', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /simplified simulation/i);
  assert.match(html, /2126747376102859008/);
  assert.match(html, /percolator-lean/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="percolator-demo\/"/);
  assert.match(readme, /\(percolator-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/toly\/status\/2126747376102859008/);
});
