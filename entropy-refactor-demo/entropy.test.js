const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const entropy = require('./entropy.js');

test('the seed plants duplicates, a cycle, shallow wrappers, and a cross-layer peek', function () {
  const graph = entropy.create();
  const score = entropy.entropy(graph);
  assert.ok(score.score > 20);
  assert.equal(score.cycles, 1);
  assert.ok(score.shallow >= 3);
  assert.equal(score.cross, 1);
  assert.equal(entropy.changeSet(graph, 'formatDate').length, 3);
  assert.equal(entropy.changeSet(graph, 'http').length, 2);
  assert.equal(entropy.changeSet(graph, 'currency-code').length, 3);
  assert.ok(entropy.changeSet(graph, 'currency-format').length >= 3);
  assert.equal(graph.nodes.filter(function (node) { return node.alive; }).length, 24);
});

test('each round offers three refactors and applies the cheapest', function () {
  const plan = entropy.planRound(entropy.create());
  assert.equal(plan.options.length, 3);
  assert.equal(plan.finding.id, 'cycle:state/ordersBridge.ts');
  const cheapest = Math.min.apply(null, plan.options.map(function (option) { return option.complexity; }));
  assert.equal(plan.picked.complexity, cheapest);
  assert.equal(plan.picked.kind, 'delete');
  assert.ok(plan.scoreAfter < plan.scoreBefore);
  assert.equal(entropy.entropy(plan.next).cycles, 0);
  plan.options.forEach(function (option) {
    assert.ok(option.complexity >= cheapest);
  });
});

test('the loop deletes the planted entropy and the change cost falls', function () {
  const graph = entropy.create();
  const before = entropy.changeSet(graph, 'currency-format').map(function (node) { return node.id; });
  assert.ok(before.indexOf('ui/PriceCard.tsx') !== -1);
  assert.ok(before.indexOf('ui/format.ts') !== -1);
  const run = entropy.runAll(graph);
  const score = entropy.entropy(run.graph);
  assert.equal(score.score, 0);
  assert.equal(score.extra, 0);
  assert.equal(score.cycles, 0);
  assert.equal(score.shallow, 0);
  assert.equal(score.cross, 0);
  assert.ok(run.trace.length >= 8);
  run.trace.forEach(function (step) {
    assert.ok(step.scoreAfter < step.scoreBefore, step.finding);
    step.checks.forEach(function (check) {
      assert.equal(check.ok, true, check.name + ' after ' + step.finding);
    });
  });
  assert.deepEqual(entropy.changeSet(run.graph, 'currency-format').map(function (node) { return node.id; }), ['domain/money.ts']);
  assert.deepEqual(entropy.changeSet(run.graph, 'formatDate').map(function (node) { return node.id; }), ['utils/date.ts']);
  assert.deepEqual(entropy.changeSet(run.graph, 'currency-code').map(function (node) { return node.id; }), ['config/env.ts']);
  assert.deepEqual(entropy.changeSet(run.graph, 'http').map(function (node) { return node.id; }), ['api/client.ts']);
  entropy.aliveEdges(run.graph).forEach(function (edge) {
    assert.notEqual(edge.fromLayer + '>' + edge.toLayer, 'ui>cache');
  });
  assert.equal(entropy.planRound(run.graph), null);
  assert.ok(run.graph.guards.length >= 8);
});

test('the deletion test vanishes on a wrapper and spreads on a deep module', function () {
  const graph = entropy.create();
  const wrapper = entropy.deletionTest(graph, 'cache/query.ts');
  assert.equal(wrapper.verdict, 'vanishes');
  assert.equal(wrapper.growth, 0);
  assert.ok(wrapper.callers.indexOf('state/store.ts') !== -1);
  const deep = entropy.deletionTest(graph, 'domain/money.ts');
  assert.equal(deep.verdict, 'spreads');
  assert.ok(deep.growth > 0);
  const screen = entropy.deletionTest(graph, 'ui/PriceCard.tsx');
  assert.equal(screen.verdict, 'spreads');
  assert.match(screen.detail, /screen/);
  const copy = entropy.deletionTest(graph, 'utils/dateLegacy.ts');
  assert.equal(copy.verdict, 'vanishes');
});

test('regress pastes a date formatter back until the CI rule exists', function () {
  const open = entropy.regress(entropy.create());
  assert.equal(open.blocked, false);
  assert.equal(open.added, 'utils/formatDateCopy.ts');
  assert.ok(entropy.entropy(open.graph).score > entropy.entropy(entropy.create()).score);
  assert.equal(entropy.changeSet(open.graph, 'formatDate').length, 4);
  const again = entropy.regress(open.graph);
  assert.equal(again.already, true);
  const cleaned = entropy.runAll(open.graph).graph;
  assert.equal(entropy.entropy(cleaned).score, 0);
  const blocked = entropy.regress(cleaned);
  assert.equal(blocked.blocked, true);
  assert.match(blocked.guard.text, /formatDate|Date format/);
  assert.equal(blocked.graph, cleaned);
  assert.equal(entropy.changeSet(blocked.graph, 'formatDate').length, 1);
});

test('the index links this demo', function () {
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.match(index, /href="entropy-refactor-demo\/"/);
});
