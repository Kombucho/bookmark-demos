const assert = require('node:assert/strict');
const test = require('node:test');
const bench = require('./bench.js');

test('the published figures stay on the report and the post', function () {
  const a = bench.ARTICLE;
  assert.equal(a.agentHoursFold, 500);
  assert.equal(a.agentsRunning, 43000);
  assert.equal(a.employees, 5300);
  assert.equal(a.medianAgents, 10);
  assert.equal(a.teamsOf100Share, 0.38);
  assert.equal(a.teamsOf10October, 0.72);
  assert.equal(a.teamsOf10March, 0.01);
  assert.equal(a.messagesPost, 0.99);
  assert.equal(a.messagesOctober, 0.993);
  assert.equal(a.weekPlusMarch, 0.04);
  assert.equal(a.weekPlusOctober, 0.70);
  assert.equal(a.openEndedMarch, 0.05);
  assert.equal(a.openEndedOctober, 0.41);
  assert.equal(a.antibodySpeedup, 2);
  assert.equal(a.antibodyLambda, 0.3);
  assert.equal(a.lambdaLow, 0.38);
  assert.equal(a.lambdaHigh, 0.91);
  assert.equal(a.formula, 'T(N) = W / N^λ');
  assert.ok(Math.abs(bench.speedupFactor(10, a.antibodyLambda) - a.antibodySpeedup) < 0.02);
  assert.ok(Math.abs(bench.speedupFactor(4, 0.5) - 2) < 1e-9);
  assert.equal(a.tokensAt95, 1.14);
  assert.equal(a.speedAt95, 10);
});

test('the power-law fit recovers lambda', function () {
  const flat = bench.fitLambda([
    { n: 1, t: 40 },
    { n: 10, t: 40 },
    { n: 100, t: 40 },
  ]);
  assert.ok(Math.abs(flat.lambda) < 1e-6);

  const linear = bench.fitLambda([
    { n: 1, t: 100 },
    { n: 10, t: 10 },
    { n: 100, t: 1 },
  ]);
  assert.ok(Math.abs(linear.lambda - 1) < 1e-6);
  assert.ok(Math.abs(linear.w - 100) < 1e-6);

  const half = bench.fitLambda([
    { n: 10, t: 20 },
    { n: 100, t: 10 },
  ]);
  assert.ok(Math.abs(half.lambda - bench.ARTICLE.antibodyLambda) < 0.02);
});

test('coordination changes how many paths a tick actually walks', function () {
  assert.equal(bench.uniqueClaims(100, 40, 1, true), 1);
  assert.equal(bench.uniqueClaims(100, 40, 1, false), 40);
  assert.equal(bench.uniqueClaims(1, 40, 0, false), 1);
  assert.ok(bench.uniqueClaims(100, 40, 0, false) < 15);
  assert.ok(bench.uniqueClaims(100, 40, 0, false) > 1);
  assert.equal(bench.spend(1, 1, 0), bench.spend(1, 1, 1));
  assert.equal(bench.spend(100, 100, 1), 110);
  assert.equal(bench.spend(100, 8, 0), 100);
  assert.ok(bench.spend(100, 8, 1) < bench.spend(100, 8, 0));
});

test('a closed task does not get faster with a larger team', function () {
  const map = bench.buildMap(1, 0);
  assert.ok(map.nodes.every(function (node) { return node.children.length <= 1; }));
  assert.ok(map.nodes.length > 10);
  const shared = bench.compare(map, 1);
  const herded = bench.compare(map, 0);
  assert.equal(shared.runs[0].ticks, shared.runs[2].ticks);
  assert.equal(shared.runs[0].ticks, herded.runs[0].ticks);
  assert.ok(shared.runs[0].reached);
  assert.ok(shared.runs[2].reached);
  assert.equal(shared.runs[0].crossed, shared.runs[2].crossed);
  assert.ok(shared.overhead100vs1 < 2.5);
  assert.ok(herded.overhead100vs1 > 20);
  assert.ok(Math.abs(shared.lambda) < 0.05);
});

test('a partly open map still has room to explore', function () {
  const map = bench.buildMap(7, 0.45);
  assert.ok(map.nodes.length > 12);
  assert.ok(map.nodes.some(function (node) { return node.kind === 'dead'; }));
  assert.ok(map.nodes.some(function (node) { return node.kind === 'find'; }));
});

test('an open task is faster for a large team, and sharing keeps the compute close', function () {
  const map = bench.buildMap(3, 1);
  assert.ok(map.nodes.length > 40);
  const shared = bench.compare(map, 1);
  const herded = bench.compare(map, 0);
  assert.ok(shared.runs[2].ticks < shared.runs[1].ticks);
  assert.ok(shared.runs[1].ticks < shared.runs[0].ticks);
  assert.ok(shared.speedup100vs1 > 3);
  assert.ok(shared.overhead100vs1 < herded.overhead100vs1);
  assert.ok(shared.runs[2].ticks <= herded.runs[2].ticks);
  assert.equal(shared.runs[0].ticks, herded.runs[0].ticks);
  assert.ok(shared.runs.every(function (row) { return row.reached && row.score >= row.target; }));
  const run = bench.createRun(map);
  bench.step(run, map, 100, 1);
  assert.equal(run.lastWorked.length, 1);
  bench.step(run, map, 100, 1);
  assert.ok(run.lastWorked.length > 1);
});

test('the same seed rebuilds the same map', function () {
  const a = bench.buildMap(11, 0.4);
  const b = bench.buildMap(11, 0.4);
  assert.deepEqual(a.nodes.map(function (node) {
    return [node.kind, node.quality, node.children.join('.')];
  }), b.nodes.map(function (node) {
    return [node.kind, node.quality, node.children.join('.')];
  }));
  assert.notDeepEqual(
    bench.buildMap(12, 0.4).nodes.map(function (node) { return node.quality; }),
    a.nodes.map(function (node) { return node.quality; })
  );
});
