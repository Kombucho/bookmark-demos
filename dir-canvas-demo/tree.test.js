const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Tree = require('./tree.js');

function overlaps(a, b) {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return x > 0.05 && y > 0.05;
}

test('paths become a nested tree and sizes roll up', function () {
  const tree = Tree.buildFromPaths([
    { path: 'proj/src/app.js', size: 10 },
    { path: 'proj\\src\\app.css', size: 4 },
    { path: 'proj/readme.md', size: 2 },
  ]);
  assert.equal(tree.name, 'proj');
  assert.equal(tree.fileCount, 3);
  assert.equal(tree.size, 16);
  assert.equal(tree.dirCount, 1);
  const src = tree.children.filter(function (child) { return child.name === 'src'; })[0];
  assert.equal(src.kind, 'dir');
  assert.equal(src.fileCount, 2);
  assert.equal(src.children[0].kind, 'file');
  assert.equal(src.children[0].name, 'app.css');
  assert.equal(src.children[1].name, 'app.js');
  assert.equal(src.children[0].category, 'style');
  assert.equal(src.children[1].category, 'code');
  assert.equal(Tree.categoryOf('js'), 'code');
  assert.equal(Tree.categoryOf('png'), 'image');
  assert.equal(Tree.categoryOf('weird'), 'other');
  assert.equal(Tree.formatBytes(0), '0 B');
  assert.equal(Tree.formatBytes(1024), '1.0 KB');
  assert.equal(Tree.formatBytes(1536), '1.5 KB');
  assert.equal(Tree.shouldSkip('proj/node_modules/left-pad/index.js'), true);
  assert.equal(Tree.shouldSkip('proj/.git/config'), true);
  assert.equal(Tree.shouldSkip('proj/src/app.js'), false);
  const empty = Tree.buildFromPaths([]);
  assert.equal(empty.fileCount, 0);
  assert.equal(empty.children.length, 0);
});

test('the sample tree is a few thousand fictional files', function () {
  assert.equal(Tree.sampleFileCount(), 2800);
  const sample = Tree.sampleTree();
  assert.equal(sample.name, 'field-notes');
  assert.equal(sample.fileCount, 2800);
  assert.equal(sample.children.length, Tree.SAMPLE_PLAN.length);
  let bytes = 0;
  Tree.sampleEntries().forEach(function (entry) { bytes += entry.size; });
  assert.equal(sample.size, bytes);
  const open = Tree.defaultExpanded(sample);
  assert.equal(open.has(sample.id), true);
  assert.equal(open.has('field-notes/src'), true);
  assert.equal(open.has('field-notes/src/part-0'), false);
});

test('search names the file and the folders above it', function () {
  const tree = Tree.buildFromPaths([
    { path: 'proj/src/app.js', size: 10 },
    { path: 'proj/src/app.css', size: 4 },
    { path: 'proj/readme.md', size: 2 },
  ]);
  const found = Tree.searchTree(tree, 'App.JS');
  assert.deepEqual(found.hits, ['proj/src/app.js']);
  assert.equal(found.ancestors['proj'], true);
  assert.equal(found.ancestors['proj/src'], true);
  assert.equal(found.hitSet['proj/src/app.css'], undefined);
  const none = Tree.searchTree(tree, '   ');
  assert.equal(none.hits.length, 0);
  const opened = Tree.effectiveExpanded(new Set(['proj']), found);
  assert.equal(opened['proj/src'], true);
  assert.equal(opened['proj'], true);
});

test('nested cards keep children inside an expanded folder', function () {
  const tree = Tree.buildFromPaths([
    { path: 'proj/src/app.js', size: 10 },
    { path: 'proj/src/app.css', size: 4 },
    { path: 'proj/readme.md', size: 2 },
  ]);
  const collapsed = Tree.layoutTree(tree, new Set());
  assert.equal(collapsed.rects.length, 1);
  assert.equal(collapsed.rects[0].id, 'proj');
  const laid = Tree.layoutTree(tree, new Set(['proj', 'proj/src']));
  const byId = Object.create(null);
  laid.rects.forEach(function (rect) { byId[rect.id] = rect; });
  const parent = byId['proj/src'];
  const child = byId['proj/src/app.js'];
  assert.ok(child);
  assert.ok(child.x >= parent.x);
  assert.ok(child.y >= parent.y);
  assert.ok(child.x + child.w <= parent.x + parent.w + 0.01);
  assert.ok(child.y + child.h <= parent.y + parent.h + 0.01);
  assert.equal(Tree.hitTest(laid.rects, child.x + 4, child.y + 4).id, child.id);
  assert.equal(Tree.hitTest(laid.rects, parent.x + 2, parent.y + 2).id, parent.id);
  const found = Tree.searchTree(tree, 'app.js');
  const searched = Tree.layoutTree(tree, new Set(['proj']), found);
  const ids = searched.rects.map(function (rect) { return rect.id; });
  assert.ok(ids.includes('proj/src/app.js'));
  assert.equal(ids.includes('proj/src/app.css'), false);
  assert.equal(ids.includes('proj/readme.md'), false);
});

test('a squarified treemap tiles the rectangle with near-square equal weights', function () {
  const tiles = Tree.squarify(
    [
      { id: 'a', value: 1 },
      { id: 'b', value: 1 },
      { id: 'c', value: 1 },
      { id: 'd', value: 1 },
    ],
    { x: 0, y: 0, w: 100, h: 100 }
  );
  assert.equal(tiles.length, 4);
  let area = 0;
  tiles.forEach(function (tile, index) {
    area += tile.w * tile.h;
    const aspect = Math.max(tile.w, tile.h) / Math.min(tile.w, tile.h);
    assert.ok(aspect < 1.2, aspect);
    assert.ok(tile.x >= -0.01 && tile.y >= -0.01);
    assert.ok(tile.x + tile.w <= 100.05);
    assert.ok(tile.y + tile.h <= 100.05);
    for (let other = index + 1; other < tiles.length; other++) {
      assert.equal(overlaps(tile, tiles[other]), false);
    }
  });
  assert.ok(Math.abs(area - 10000) < 1);
  const one = Tree.squarify([{ id: 'a', value: 5 }], { x: 2, y: 3, w: 10, h: 20 });
  assert.equal(one.length, 1);
  assert.ok(Math.abs(one[0].w - 10) < 1e-6);
  assert.ok(Math.abs(one[0].h - 20) < 1e-6);
  assert.ok(Math.abs(one[0].x - 2) < 1e-6);
  assert.ok(Math.abs(one[0].y - 3) < 1e-6);

  const tree = Tree.buildFromPaths([
    { path: 'proj/a.js', size: 30 },
    { path: 'proj/b.js', size: 10 },
  ]);
  const map = Tree.layoutTreemap(tree, new Set(['proj']), { x: 0, y: 0, w: 400, h: 300 });
  const files = map.rects.filter(function (rect) { return rect.kind === 'file'; });
  assert.equal(files.length, 2);
  const folder = map.rects.filter(function (rect) { return rect.id === 'proj'; })[0];
  files.forEach(function (file) {
    assert.ok(file.x >= folder.x - 0.01);
    assert.ok(file.y >= folder.y - 0.01);
    assert.ok(file.x + file.w <= folder.x + folder.w + 0.05);
    assert.ok(file.y + file.h <= folder.y + folder.h + 0.05);
  });
  const big = files.filter(function (file) { return file.name === 'a.js'; })[0];
  const small = files.filter(function (file) { return file.name === 'b.js'; })[0];
  assert.ok(big.w * big.h > small.w * small.h * 2);
});

test('zoom keeps the point under the cursor, and offscreen cards drop out', function () {
  const cam = { x: 20, y: -10, scale: 1 };
  const next = Tree.zoomAt(cam, 80, 40, 2, 0.04, 3);
  assert.ok(Math.abs(next.scale - 2) < 1e-9);
  const beforeX = (80 - cam.x) / cam.scale;
  const beforeY = (40 - cam.y) / cam.scale;
  assert.ok(Math.abs((80 - next.x) / next.scale - beforeX) < 1e-9);
  assert.ok(Math.abs((40 - next.y) / next.scale - beforeY) < 1e-9);
  const capped = Tree.zoomAt({ x: 0, y: 0, scale: 2.5 }, 0, 0, 4, 0.04, 3);
  assert.equal(capped.scale, 3);
  const rects = [
    { x: 0, y: 0, w: 10, h: 10 },
    { x: 500, y: 500, w: 10, h: 10 },
  ];
  const visible = Tree.cull(rects, { x: 0, y: 0, scale: 1 }, 100, 100);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].x, 0);
  const fitted = Tree.fitCamera({ x: 32, y: 32, w: 200, h: 100 }, 400, 300, 20);
  assert.ok(fitted.scale > 0);
  const left = fitted.x + 32 * fitted.scale;
  const right = fitted.x + (32 + 200) * fitted.scale;
  assert.ok(left >= 19);
  assert.ok(right <= 381);
});

test('a few thousand files lay out quickly in both modes', function () {
  const sample = Tree.sampleTree();
  const open = new Set();
  function collect(node) {
    if (node.kind === 'dir') open.add(node.id);
    (node.children || []).forEach(collect);
  }
  collect(sample);
  const started = Date.now();
  const tree = Tree.layoutTree(sample, open);
  const map = Tree.layoutTreemap(sample, open, { x: 0, y: 0, w: 2400, h: 1800 });
  const elapsed = Date.now() - started;
  assert.ok(tree.rects.length > 2800);
  assert.ok(map.rects.length > 2800);
  assert.ok(elapsed < 1000, 'layout took ' + elapsed + 'ms');
});

test('the page stays local and credits the post, not the original tool', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /webkitdirectory/);
  assert.match(html, /independent/i);
  assert.match(html, /2128191067959042546/);
  assert.match(html, /volund\.design\/releases/);
  assert.match(html, /uploaded/i);
  assert.match(app, /showDirectoryPicker/);
  assert.match(app, /webkitRelativePath/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="dir-canvas-demo\/"/);
  assert.match(readme, /\(dir-canvas-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/stackedlol\/status\/2128191067959042546/);
  assert.match(workflow, /dir-canvas-demo\/tree\.test\.js/);
  assert.match(workflow, /dir-canvas-demo\/index\.html/);
  assert.match(workflow, /dir-canvas-demo\/tree\.js/);
});
