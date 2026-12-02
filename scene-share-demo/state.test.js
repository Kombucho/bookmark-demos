const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Scene = require('./state.js');

function memory() {
  const map = new Map();
  return {
    getItem: function (key) { return map.has(key) ? map.get(key) : null; },
    setItem: function (key, value) { map.set(key, String(value)); },
  };
}

test('a scene round-trips through compact JSON and the URL hash', function () {
  const state = Scene.defaultState();
  state.stage = 'wood';
  state.light = 'spot';
  state.glow = false;
  state.particles = false;
  const clean = Scene.sanitize(state);
  const back = Scene.decodeHash('#' + Scene.encodeHash(clean));
  assert.deepEqual(back, clean);
  assert.equal(back.stage, 'wood');
  assert.equal(back.light, 'spot');
  assert.equal(back.glow, false);
  assert.equal(back.particles, false);
  assert.equal(back.figures.length, 3);
  assert.equal(back.figures[1].motion, 'bounce');
  assert.equal(back.figures[1].accessory, 'ponytail');
  assert.equal(Scene.decodeHash(''), null);
  assert.equal(Scene.decodeHash('#not-json'), null);
  assert.equal(Scene.expand(null), null);
});

test('sanitize drops bad figures and keeps the link exact for the rest', function () {
  const clean = Scene.sanitize({
    stage: 'moon',
    light: 'laser',
    glow: 0,
    particles: false,
    nextId: 2,
    figures: [
      { id: 'f3', motion: 'spin', accessory: 'ponytail', color: '#ABCDEF', x: 9, z: -0.2 },
      { id: 'f3', motion: 'wave', accessory: 'scarf', color: '#112233', x: 0, z: 0 },
      { id: 'bad id', motion: 'idle', accessory: 'scarf', color: '#112233', x: 0, z: 0 },
      { id: 'f1', motion: 'nope', accessory: 'cape', color: 'red', x: 'x', z: 1 },
    ],
  });
  assert.equal(clean.stage, 'neon');
  assert.equal(clean.light, 'night');
  assert.equal(clean.glow, false);
  assert.equal(clean.particles, false);
  assert.equal(clean.figures.length, 2);
  assert.equal(clean.figures[0].id, 'f3');
  assert.equal(clean.figures[0].color, '#abcdef');
  assert.equal(clean.figures[0].x, 6);
  assert.equal(clean.figures[1].motion, 'idle');
  assert.equal(clean.figures[1].accessory, 'scarf');
  assert.equal(clean.figures[1].color, Scene.PALETTE[1]);
  assert.ok(clean.nextId > 3);
  const again = Scene.decodeHash(Scene.encodeHash(clean));
  assert.deepEqual(again, clean);
});

test('add and remove keep ids stable and stop at six figures', function () {
  let state = Scene.defaultState();
  const first = state.figures.map(function (fig) { return fig.id + '@' + fig.x; });
  state = Scene.addFigure(state);
  assert.equal(state.figures.length, 4);
  assert.equal(state.figures[3].id, 'f4');
  assert.deepEqual(state.figures.slice(0, 3).map(function (fig) { return fig.id + '@' + fig.x; }), first);
  state = Scene.updateFigure(state, 'f4', { motion: 'spin', accessory: 'ponytail' });
  assert.equal(state.figures[3].motion, 'spin');
  assert.equal(state.figures[3].accessory, 'ponytail');
  state = Scene.removeFigure(state, 'f2');
  assert.deepEqual(state.figures.map(function (fig) { return fig.id; }), ['f1', 'f3', 'f4']);
  while (state.figures.length < Scene.MAX_FIGURES) state = Scene.addFigure(state);
  const full = Scene.addFigure(state);
  assert.equal(full.figures.length, Scene.MAX_FIGURES);
  assert.equal(Scene.setField(state, 'stage', 'void').stage, 'void');
  assert.equal(Scene.setField(state, 'stage', 'nowhere').stage, 'neon');
});

test('local storage keeps the compact scene', function () {
  const store = memory();
  const state = Scene.setField(Scene.defaultState(), 'stage', 'wood');
  assert.equal(Scene.saveLocal(store, state), true);
  const loaded = Scene.loadLocal(store);
  assert.equal(loaded.stage, 'wood');
  assert.equal(loaded.figures.length, 3);
  assert.equal(Scene.loadLocal(memory()), null);
  store.setItem(Scene.KEY, '{');
  assert.equal(Scene.loadLocal(store), null);
});

test('verlet cloth keeps its pins, sags, and lags a moving anchor', function () {
  const tail = Scene.makePonytail({ x: 0, y: 1.6, z: 0 });
  assert.equal(tail.points.length, 7);
  assert.deepEqual(tail.pins, [0]);
  assert.equal(tail.points[0].pinned, true);
  const y0 = tail.points[3].y;
  for (let i = 0; i < 20; i += 1) Scene.stepStrand(tail, 1 / 60);
  assert.equal(tail.points[0].y, 1.6);
  assert.ok(tail.points[3].y < y0);
  tail.links.forEach(function (link) {
    const a = tail.points[link.a];
    const b = tail.points[link.b];
    const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    assert.ok(Math.abs(dist - link.rest) < 0.03, dist);
  });

  const swing = Scene.makePonytail({ x: 0, y: 1.4, z: 0 });
  for (let frame = 0; frame < 25; frame += 1) {
    const pin = swing.points[0];
    pin.x = frame * 0.08;
    Scene.stepStrand(swing, 1 / 60);
  }
  const tip = swing.points[swing.points.length - 1];
  assert.ok(tip.x < swing.points[0].x - 0.15, tip.x + ' vs ' + swing.points[0].x);

  const scarf = Scene.makeScarf({ x: -0.1, y: 1.2, z: 0 }, { x: 0.1, y: 1.2, z: 0 });
  assert.equal(scarf.points.length, 12);
  assert.deepEqual(scarf.pins, [0, 1]);
  assert.equal(scarf.points.filter(function (p) { return p.pinned; }).length, 2);
  const before = scarf.points[4].y;
  for (let i = 0; i < 12; i += 1) Scene.stepStrand(scarf, 1 / 60);
  assert.ok(scarf.points[4].y < before);
  assert.equal(scarf.points[0].x, -0.1);
});

test('the page credits the post and keeps the scene in the hash', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const scene = fs.readFileSync(path.join(__dirname, 'scene.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /2127704260301459789/);
  assert.match(html, /Saved locally/);
  assert.match(html, /Copy share link/);
  assert.match(html, /Viewer mode/);
  assert.match(html, /does not export video/i);
  assert.match(html, /does not call an agent/i);
  assert.match(html, /three@0\.170\.0/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.match(scene, /OrbitControls/);
  assert.match(scene, /stepStrand/);
  assert.match(scene, /encodeHash/);
  assert.match(scene, /localStorage/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*800px/);
  assert.match(index, /href="scene-share-demo\/"/);
  assert.match(readme, /\(scene-share-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/dextune\/status\/2127704260301459789/);
  assert.match(workflow, /scene-share-demo\/state\.test\.js/);
  assert.match(workflow, /scene-share-demo\/index\.html/);
});
