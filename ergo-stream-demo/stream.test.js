const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Sim = require('./stream.js');
const Ablate = require('./ablate.js');

test('expert bytes price the active parameters, not a measured GGUF', function () {
  assert.equal(Sim.LAYERS, 12);
  assert.equal(Sim.EXPERTS, 16);
  assert.equal(Sim.MACHINES, 3);
  assert.equal(Sim.EXPERT_BYTES * Sim.LAYERS * 2, Sim.ACTIVE_PARAMS * Sim.BYTES_PER_PARAM);
  assert.equal(Sim.TOTAL_PARAMS, 1.1e12);
  assert.equal(Sim.ACTIVE_PARAMS, 55e9);
  assert.equal(Sim.ABLATE_TENSORS, 39);
  assert.equal(Sim.capacitySlots(Sim.EXPERT_BYTES / 1e9), 1);
  assert.equal(Sim.capacitySlots(Sim.EXPERT_BYTES / 1e9 * 2.2), 2);
});

test('sanitize keeps the controls inside their ranges', function () {
  const wild = Sim.sanitize({
    ramGb: 9999,
    bandwidthGbps: 0,
    topK: 9,
    skew: -2,
    locality: 4,
    policy: 'mru',
    mode: 'cluster',
    sequences: 40,
  });
  assert.equal(wild.ramGb, 256);
  assert.equal(wild.bandwidthGbps, 0.4);
  assert.equal(wild.topK, 4);
  assert.equal(wild.skew, 0);
  assert.equal(wild.locality, 1);
  assert.equal(wild.policy, 'lru');
  assert.equal(wild.mode, 'pipeline');
  assert.equal(wild.sequences, 6);
  assert.deepEqual(Sim.sanitize({}).ramGb, Sim.DEFAULTS.ramGb);
  assert.equal(Sim.sanitize({ policy: 'pin', mode: 'one', topK: 1.4 }).policy, 'pin');
  assert.equal(Sim.sanitize({ mode: 'one' }).mode, 'one');
  assert.equal(Sim.sanitize({ topK: 1.4 }).topK, 1);
});

test('high skew always picks the hottest slots, and locality keeps the previous route', function () {
  const hot = { topK: 2, skew: 1, locality: 0, policy: 'lru', mode: 'one', ramGb: 32, bandwidthGbps: 2, sequences: 1 };
  const first = Sim.routeToken(0, hot, null);
  const later = Sim.routeToken(7, hot, null);
  assert.deepEqual(first, later);
  assert.deepEqual(first[0], [0, 1]);
  assert.deepEqual(first[1], [5, 6]);
  first.forEach(function (experts) {
    assert.equal(experts.length, 2);
    assert.equal(new Set(experts).size, 2);
  });
  const flat = { topK: 2, skew: 0, locality: 0 };
  const varied = new Set();
  for (let token = 0; token < 24; token++) varied.add(Sim.routeToken(token, flat, null)[0].join(','));
  assert.ok(varied.size > 1);
  const again = Sim.routeToken(4, { topK: 2, skew: 0, locality: 1 }, first);
  assert.deepEqual(again, first);
  const none = Sim.routeToken(4, { topK: 2, skew: 0, locality: 0 }, first);
  assert.equal(none[0].length, 2);
});

test('LRU evicts the stale slot, LFU evicts the rare one, and pins stay', function () {
  const lru = Sim.createCache(2, 'lru', [0]);
  Sim.touchCache(lru, ['0:0', '0:1', '0:0', '0:2']);
  assert.deepEqual(Sim.residentsOf(lru), ['0:0', '0:2']);
  const lfu = Sim.createCache(2, 'lfu', [0]);
  Sim.touchCache(lfu, ['0:0', '0:0', '0:1', '0:2']);
  assert.deepEqual(Sim.residentsOf(lfu), ['0:0', '0:2']);
  const pin = Sim.createCache(1, 'pin', [0]);
  assert.deepEqual(pin.pinned, ['0:0']);
  Sim.touchCache(pin, ['0:0', '0:4', '0:0']);
  assert.deepEqual(Sim.residentsOf(pin), ['0:0']);
  const second = Sim.touchCache(pin, ['0:0', '0:4']);
  assert.deepEqual(second.hits, ['0:0']);
  assert.deepEqual(second.misses, ['0:4']);
});

test('a repeated scan keeps pinned hot experts and thrashes LRU', function () {
  const base = { mode: 'one', sequences: 4, ramGb: 16, topK: 1, skew: 1, locality: 0, bandwidthGbps: 2 };
  const pinned = Sim.run(Object.assign({ policy: 'pin' }, base), 12);
  const lru = Sim.run(Object.assign({ policy: 'lru' }, base), 12);
  assert.equal(pinned.slots[0], Sim.capacitySlots(16));
  assert.ok(pinned.hitRate > lru.hitRate);
  assert.equal(pinned.resident[0].length, pinned.slots[0]);
  pinned.resident[0].forEach(function (key) {
    const slot = Sim.parseKey(key);
    assert.equal(Sim.hotRank(slot.layer, slot.expert), 0);
  });
});

test('one sequence never overlaps the three boxes, and three sequences do', function () {
  const solo = Sim.scheduleFixed(1, 1, 30, 3);
  assert.equal(solo.makespan, 90);
  assert.equal(solo.overlap, 0);
  assert.ok(Math.abs(solo.speedup - 1) < 1e-9);
  assert.ok(Math.abs(solo.tokensPerSec - 30 / 90) < 1e-9);
  const many = Sim.scheduleFixed(1, 3, 30, 3);
  assert.ok(many.overlap > 0.5);
  assert.ok(many.speedup > 2.5);
  assert.ok(many.tokensPerSec > solo.tokensPerSec * 2.5);

  const cfg = { mode: 'pipeline', ramGb: 96, topK: 2, skew: 0.8, locality: 0.4, policy: 'lru', bandwidthGbps: 3 };
  const one = Sim.run(Object.assign({ sequences: 1 }, cfg), 10);
  const three = Sim.run(Object.assign({ sequences: 3 }, cfg), 10);
  assert.ok(one.overlap < 1e-9);
  assert.ok(Math.abs(one.speedup - 1) < 1e-6);
  assert.equal(one.tokens, 10);
  assert.ok(three.overlap > 0);
  assert.ok(three.speedup > 1.2);
  assert.equal(three.tokens, 30);
  assert.equal(Sim.run(Object.assign({ sequences: 5 }, cfg, { mode: 'one' }), 6).tokens, 6);

  const missing = { mode: 'pipeline', ramGb: 48, topK: 2, skew: 0.4, locality: 0.2, policy: 'lru', bandwidthGbps: 3 };
  const missOne = Sim.run(Object.assign({ sequences: 1 }, missing), 8);
  const missThree = Sim.run(Object.assign({ sequences: 3 }, missing), 8);
  assert.ok(missOne.steady.overlap < 1e-9);
  assert.ok(Math.abs(missOne.steady.speedup - 1) < 1e-6);
  assert.ok(missThree.steady.overlap > 0.5);
  assert.ok(missThree.steady.speedup > 2);
  assert.ok(missThree.steady.tokensPerSec > missOne.steady.tokensPerSec * 2);

  const hitting = { mode: 'pipeline', ramGb: 160, topK: 2, skew: 1, locality: 1, policy: 'lru', bandwidthGbps: 3 };
  const hitOne = Sim.run(Object.assign({ sequences: 1 }, hitting), 8);
  const hitThree = Sim.run(Object.assign({ sequences: 3 }, hitting), 8);
  assert.ok(hitOne.steady.hitRate > 0.99);
  assert.ok(hitOne.steady.overlap < 1e-9);
  assert.ok(hitThree.steady.speedup > 2);
  assert.ok(hitThree.steady.tokensPerSec > hitOne.steady.tokensPerSec * 2);
  assert.ok(hitOne.steady.gbPerToken < missOne.steady.gbPerToken);
});

test('a larger LRU cache does not miss more, and bandwidth changes time only', function () {
  const base = { mode: 'one', policy: 'lru', topK: 2, skew: 0.2, locality: 0.1, bandwidthGbps: 2, sequences: 1 };
  const small = Sim.run(Object.assign({ ramGb: 32 }, base), 16);
  const mid = Sim.run(Object.assign({ ramGb: 96 }, base), 16);
  const large = Sim.run(Object.assign({ ramGb: 200 }, base), 16);
  assert.ok(small.hitRate <= mid.hitRate + 1e-12);
  assert.ok(mid.hitRate <= large.hitRate + 1e-12);
  const slow = Sim.run(Object.assign({}, base, { ramGb: 48, bandwidthGbps: 0.5 }), 8);
  const fast = Sim.run(Object.assign({}, base, { ramGb: 48, bandwidthGbps: 8 }), 8);
  assert.ok(fast.tokensPerSec > slow.tokensPerSec * 2);
  assert.ok(Math.abs(fast.hitRate - slow.hitRate) < 1e-12);
  assert.ok(Math.abs(fast.gbPerToken - slow.gbPerToken) < 1e-6);
  assert.ok(Math.abs(slow.gbPerToken - (slow.misses * Sim.EXPERT_BYTES / 1e9 / slow.tokens)) < 1e-6);
  assert.ok(Math.abs(slow.tokensPerSec - slow.tokens / slow.makespan) < 1e-9);
  assert.deepEqual(Sim.ramShares({ mode: 'pipeline', ramGb: 90 }), [30, 30, 30]);
  assert.deepEqual(Sim.layersFor('pipeline', 1), [4, 5, 6, 7]);
  assert.equal(Sim.layersFor('one', 0).length, 12);
});

test('the refusal direction is the difference of the means, and only selected tensors change', function () {
  const clouds = Ablate.toyClouds();
  const direction = Ablate.refusalDirection(clouds.harmless, clouds.harmful);
  assert.ok(Math.abs(Math.hypot(direction[0], direction[1]) - 1) < 1e-9);
  const from = Ablate.mean(clouds.harmless);
  const to = Ablate.mean(clouds.harmful);
  const raw = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(raw[0], raw[1]);
  assert.ok(Math.abs(direction[0] - raw[0] / length) < 1e-9);
  assert.ok(Math.abs(direction[1] - raw[1] / length) < 1e-9);
  assert.ok(direction[0] > 0.9);
  const tensors = Ablate.toyTensors();
  const before = tensors[0][0].slice();
  const which = [true, false, true, false, false, false];
  const next = Ablate.ablate(tensors, direction, which);
  assert.equal(Ablate.changedTensors(tensors, next), 2);
  assert.deepEqual(next[1], tensors[1]);
  assert.deepEqual(next[3], tensors[3]);
  next[0].forEach(function (row) {
    assert.ok(Math.abs(Ablate.dot(row, direction)) < 1e-9);
  });
  next[2].forEach(function (row) {
    assert.ok(Math.abs(Ablate.dot(row, direction)) < 1e-9);
  });
  assert.deepEqual(tensors[0][0], before);
  const sample = clouds.harmful[0];
  const moved = Ablate.projectOut(sample, direction);
  assert.ok(Math.abs(Ablate.dot(moved, direction)) < 1e-9);
  assert.ok(Math.hypot(moved[0] - sample[0], moved[1] - sample[1]) > 0.2);
});

test('the page stays local and names both posts', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /illustrative/i);
  assert.match(html, /2128107259175600525/);
  assert.match(html, /2127929490601078930/);
  assert.match(html, /39/);
  assert.match(html, /1\.1/);
  assert.match(html, /55/);
  assert.match(html, /LRU/);
  assert.match(html, /LFU/);
  assert.match(html, /pipelin/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="ergo-stream-demo\/"/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(ergo-stream-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/antirez\/status\/2128107259175600525/);
  assert.match(readme, /https:\/\/x\.com\/crazyMLguy\/status\/2127929490601078930/);
  assert.match(workflow, /ergo-stream-demo\/stream\.test\.js/);
  assert.match(workflow, /ergo-stream-demo\/index\.html/);
  assert.match(workflow, /ergo-stream-demo\/ablate\.js/);
});
