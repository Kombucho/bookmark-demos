const assert = require('node:assert/strict');
const test = require('node:test');
const grains = require('./sim.js');

function emptySim(extra) {
  const sim = grains.createSim(Object.assign({ width: 480, height: 360, radius: 4, seed: false }, extra || {}));
  sim.clear();
  return sim;
}

test('two overlapping grains separate after a solver step', function () {
  const sim = emptySim({ iterations: 6, wetness: 0, friction: 0.2 });
  sim.spawnOne(200, 200, 0, 0);
  sim.spawnOne(204, 200, 0, 0);
  sim.step(1 / 60);
  const dx = sim.px[1] - sim.px[0];
  const dy = sim.py[1] - sim.py[0];
  const dist = Math.hypot(dx, dy);
  assert.ok(dist >= sim.radius * 2 - 0.35, 'dist ' + dist);
});

test('spatial sort keeps a grain from checking the whole set', function () {
  const sim = emptySim({ wetness: 0, iterations: 4 });
  for (let i = 0; i < 360; i++) {
    sim.spawnOne(40 + (i % 24) * 9, 30 + Math.floor(i / 24) * 9, 0, 0);
  }
  sim.rebuildHash();
  const info = sim.neighborsOf(90);
  assert.ok(info.checks < 40, 'neighbor checks ' + info.checks);
  assert.ok(info.checks < sim.count - 1);
  assert.ok(sim.naivePairs() > 10000);
  sim.step(1 / 60);
  assert.ok(sim.pairChecks < sim.naivePairs() / 3, 'pair checks ' + sim.pairChecks + ' naive ' + sim.naivePairs());
  assert.ok(info.checks * 8 < sim.naivePairs());
});

test('counting sort packs grains that share a cell', function () {
  const sim = emptySim();
  sim.spawnOne(80, 80, 0, 0);
  sim.spawnOne(81, 80.5, 0, 0);
  sim.spawnOne(300, 240, 0, 0);
  sim.rebuildHash();
  assert.equal(sim.cellOf[0], sim.cellOf[1]);
  assert.notEqual(sim.cellOf[0], sim.cellOf[2]);
});

test('wet grains stay in a tighter heap than dry grains', function () {
  function heap(wetness) {
    const sim = emptySim({ wetness: wetness, friction: 0.35, iterations: 5 });
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 8; col++) {
        sim.spawnOne(220 + col * 8.2 + ((row + col) % 3) * 0.35, 80 + row * 8.2, 0, 0);
      }
    }
    for (let i = 0; i < 90; i++) sim.step(1 / 60);
    return sim.footprint();
  }
  const dry = heap(0);
  const wet = heap(0.85);
  assert.ok(wet.width < dry.width, 'wet ' + wet.width + ' dry ' + dry.width);
  assert.ok(wet.peakY < dry.peakY, 'wet peak ' + wet.peakY + ' dry peak ' + dry.peakY);
});

test('grains stay inside the container', function () {
  const sim = emptySim();
  sim.spawnDisk(240, 80, 40, 18);
  for (let i = 0; i < 40; i++) sim.step(1 / 60);
  for (let i = 0; i < sim.count; i++) {
    assert.ok(sim.px[i] >= sim.bounds.left + sim.radius - 0.2);
    assert.ok(sim.px[i] <= sim.bounds.right - sim.radius + 0.2);
    assert.ok(sim.py[i] <= sim.bounds.floor - sim.radius + 0.2);
  }
});

test('angle of repose is a finite degree reading on a settled pile', function () {
  const sim = grains.createSim({ width: 720, height: 520, radius: 3.15 });
  sim.warmup(40);
  assert.ok(sim.count > 800);
  assert.ok(sim.measureAngle().degrees > 16);
  const angle = sim.measureAngle();
  assert.ok(Number.isFinite(angle.degrees));
  assert.ok(angle.degrees >= 0);
  assert.ok(angle.degrees < 80);
});
