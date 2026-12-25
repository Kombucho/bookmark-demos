const assert = require('node:assert/strict');
const test = require('node:test');
const graph = require('./graph.js');

test('open-record figures stay on the record', function () {
  assert.equal(graph.RECORD.nodes, 231);
  assert.equal(graph.RECORD.links, 441);
  assert.equal(graph.RECORD.speedrunFrom, 45.0);
  assert.equal(graph.RECORD.speedrunTo, 0.665);
  assert.equal(graph.RECORD.speedrunTarget, 3.28);
  assert.equal(graph.RECORD.kernelFrontier, '0.88×');
  assert.equal(graph.RECORD.weightbenchFrontier, 0.568);
});

test('seven flagship nodes seed the graph with the named statuses', function () {
  const state = graph.createState();
  assert.equal(state.nodes.length, 7);
  const byId = {};
  state.nodes.forEach(function (n) { byId[n.id] = n; });
  assert.equal(byId.nanogpt.type, 'method');
  assert.equal(byId.nanogpt.status, 'VERIFIED');
  assert.equal(byId.skw0009.type, 'discover');
  assert.equal(byId.skw0009.status, 'UNREPLICATED');
  assert.equal(byId.skw0009.author, '@cybe');
  assert.equal(byId.rlvr.type, 'benchmark');
  assert.equal(byId.scaling.type, 'benchmark');
  assert.equal(byId.online.type, 'claim');
  assert.equal(byId.online.status, 'UNSUPPORTED');
  assert.equal(byId.weightbench.type, 'benchmark');
  assert.equal(byId.kernels.type, 'benchmark');
});

test('filters hide nodes by type and status', function () {
  let state = graph.createState();
  state = graph.setFilter(state, 'type', 'benchmark', false);
  const vis = graph.visibleNodes(state).map(function (n) { return n.id; });
  assert.deepEqual(vis.sort(), ['nanogpt', 'online', 'skw0009'].sort());
  state = graph.setFilter(state, 'status', 'UNREPLICATED', false);
  assert.equal(graph.visibleNodes(state).some(function (n) { return n.id === 'skw0009'; }), false);
});

test('speedrun is 45.0 min empty and 0.665 min with every named contribution', function () {
  const empty = {
    rope: false, qknorm: false, relu2: false, muon: false,
    value: false, unet: false, flex: false,
  };
  const full = {
    rope: true, qknorm: true, relu2: true, muon: true,
    value: true, unet: true, flex: true,
  };
  assert.equal(graph.speedrunMinutes(empty), 45.0);
  assert.equal(graph.speedrunMinutes(full), 0.665);
  const ropeOnly = Object.assign({}, empty, { rope: true });
  assert.ok(graph.speedrunMinutes(ropeOnly) < 45.0);
  assert.ok(graph.speedrunMinutes(ropeOnly) > 0.665);
});

test('same-seed SKW-0009 audit stays UNREPLICATED', function () {
  let state = graph.createState();
  state = graph.selectNode(state, 'skw0009');
  state = graph.setAuditOption(state, { seedShard: false, hiddenDist: true });
  state = graph.runAudit(state);
  assert.equal(graph.nodeById(state, 'skw0009').status, 'UNREPLICATED');
  assert.equal(state.auditLog[0].verdict, 'inconclusive');
  assert.equal(state.auditLog[0].simulated, true);
});

test('independent SKW-0009 audit with hidden check becomes VERIFIED and writes a replicates edge', function () {
  let state = graph.createState();
  state = graph.selectNode(state, 'skw0009');
  state = graph.setAuditOption(state, { seedShard: true, hiddenDist: true });
  state = graph.runAudit(state);
  assert.equal(graph.nodeById(state, 'skw0009').status, 'VERIFIED');
  const edge = state.edges.find(function (e) { return e.id === 'audit-edge-skw0009'; });
  assert.ok(edge);
  assert.equal(edge.kind, 'replicates');
  assert.equal(state.auditLog[0].nodeId, 'skw0009');
});

test('RLVR sharpening-only disputes the joint pass@1 and pass@32 frontier', function () {
  let state = graph.createState();
  state = graph.selectNode(state, 'rlvr');
  state = graph.setAuditOption(state, { seedShard: true, hiddenDist: true, rlvrMode: 'sharpen' });
  state = graph.runAudit(state);
  assert.equal(graph.nodeById(state, 'rlvr').status, 'DISPUTED');
  assert.equal(state.auditLog[0].verdict, 'refute');
  assert.ok(state.auditLog[0].pass32 < 0.71);
  const edge = state.edges.find(function (e) { return e.id === 'audit-edge-rlvr'; });
  assert.equal(edge.kind, 'refutes');
});

test('kernel audit without the hidden distribution is disputed', function () {
  let state = graph.createState();
  state = graph.selectNode(state, 'kernels');
  state = graph.setAuditOption(state, { seedShard: true, hiddenDist: false });
  state = graph.runAudit(state);
  assert.equal(graph.nodeById(state, 'kernels').status, 'DISPUTED');
});

test('independent online-weight audit leaves the claim DISPUTED, not verified', function () {
  let state = graph.createState();
  state = graph.selectNode(state, 'online');
  state = graph.setAuditOption(state, { seedShard: true, hiddenDist: true });
  state = graph.runAudit(state);
  assert.equal(graph.nodeById(state, 'online').status, 'DISPUTED');
  assert.equal(state.auditLog[0].verdict, 'refute');
});
