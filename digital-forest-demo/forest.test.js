const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Forest = require("./forest.js");

function close(actual, expected, tol) {
  assert.ok(Math.abs(actual - expected) < tol, actual + " vs " + expected);
}

test("the stand is a seeded slope with mature trees and smaller ones", function () {
  const forest = Forest.grow("ridge-stand");
  assert.equal(forest.patch, 80);
  assert.equal(forest.trees.length, Forest.MATURE + Forest.SMALL);
  assert.equal(forest.trees.filter(function (tree) { return tree.kind === "mature"; }).length, 16);
  assert.equal(forest.trees.filter(function (tree) { return tree.kind === "small" && tree.ladder; }).length, 0);
  assert.equal(forest.trees.filter(function (tree) { return tree.ladder; }).length, 8);
  forest.trees.forEach(function (tree) {
    assert.ok(tree.x > 5 && tree.x < 75);
    assert.ok(tree.z > 5 && tree.z < 75);
    if (tree.kind === "small") {
      assert.ok(tree.height < 8);
      assert.ok(tree.crownRadius < 1.6);
    } else {
      assert.ok(tree.height > 12);
      assert.ok(tree.crownRadius > 3);
    }
  });
  for (let i = 0; i < forest.trees.length; i++) {
    for (let j = i + 1; j < forest.trees.length; j++) {
      const dist = Math.hypot(forest.trees[i].x - forest.trees[j].x, forest.trees[i].z - forest.trees[j].z);
      const floor = forest.trees[i].kind === "mature" && forest.trees[j].kind === "mature" ? 12 : 6;
      assert.ok(dist >= floor, dist);
    }
  }
  assert.ok(Forest.terrainHeight(40, 70) > Forest.terrainHeight(40, 8) + 4);
  const again = Forest.grow("ridge-stand");
  assert.equal(again.trees[0].x, forest.trees[0].x);
  assert.equal(again.trees[20].height, forest.trees[20].height);
  assert.notEqual(Forest.grow("other-stand").trees[0].x, forest.trees[0].x);
});

test("classify, the canopy model, and the risk score read a small cloud", function () {
  const points = [
    { x: 1, y: 0, z: 1, truth: "ground", treeId: "" },
    { x: 1.2, y: 18, z: 1.1, truth: "vegetation", treeId: "m0" },
    { x: 1.4, y: 2.2, z: 1.3, truth: "vegetation", treeId: "m0" },
    { x: 6, y: 0.2, z: 6, truth: "ground", treeId: "" },
  ];
  const classified = Forest.classify(points, 2);
  assert.equal(classified.find(function (point) { return point.y === 18; }).klass, "vegetation");
  assert.equal(classified.find(function (point) { return point.y === 2.2; }).klass, "vegetation");
  assert.equal(classified.find(function (point) { return point.y === 0; }).klass, "ground");
  const model = Forest.chm(classified, 2);
  const tall = model.cells.find(function (cell) { return cell.height > 10; });
  assert.ok(tall);
  close(tall.height, 18, 0.01);

  const peaks = Forest.segment({
    cell: 2,
    cells: [
      { ix: 0, iz: 0, x: 1, z: 1, height: 1, ground: 0 },
      { ix: 1, iz: 0, x: 3, z: 1, height: 14, ground: 0 },
      { ix: 2, iz: 0, x: 5, z: 1, height: 5, ground: 0 },
      { ix: 6, iz: 0, x: 13, z: 1, height: 3.2, ground: 0 },
    ],
  }, 2, 1);
  assert.equal(peaks.length, 2);
  assert.equal(peaks[0].height, 14);

  assert.equal(Forest.combineRisk(0, 0, 0), 0);
  assert.ok(Forest.combineRisk(1, 0, 0) > Forest.combineRisk(0, 0, 0.2));
  const risk = Forest.risk(classified, model);
  const fueled = risk.find(function (cell) { return cell.ladder > 0; });
  assert.ok(fueled);
  assert.ok(fueled.score > 0);
});

test("a coarse pulse grid misses small trees that a dense grid still counts", function () {
  const forest = Forest.grow("ridge-stand");
  const dense = Forest.analyze(forest, 8, 12);
  const sparse = Forest.analyze(forest, 1, 12);
  const gappy = Forest.analyze(forest, 8, 2);
  assert.ok(dense.scan.points.length > sparse.scan.points.length * 3);
  assert.equal(dense.note.missesSmall, false);
  assert.equal(sparse.note.missesSmall, true);
  assert.ok(sparse.note.alongStep > sparse.note.meanSmallCrown);
  assert.ok(dense.score.smallMissed <= 3, "dense missed " + dense.score.smallMissed);
  assert.ok(dense.score.matureMissed <= 2, "dense mature missed " + dense.score.matureMissed);
  assert.ok(sparse.score.smallMissed >= 6, "sparse missed " + sparse.score.smallMissed);
  assert.ok(sparse.score.smallMissed > dense.score.smallMissed);
  assert.ok(sparse.score.falseAlarms <= 2, "sparse false " + sparse.score.falseAlarms);
  assert.ok(sparse.score.found <= sparse.score.trueCount);
  assert.equal(dense.score.falseAlarms, 0);
  assert.ok(gappy.scan.options.gap > 10);
  assert.ok(gappy.score.matureMissed + gappy.score.smallMissed > dense.score.smallMissed + dense.score.matureMissed);
  let groundOk = 0;
  let groundN = 0;
  let vegOk = 0;
  let vegN = 0;
  dense.classified.forEach(function (point) {
    if (point.truth === "ground") {
      groundN += 1;
      if (point.klass === "ground") groundOk += 1;
    } else {
      vegN += 1;
      if (point.klass === "vegetation") vegOk += 1;
    }
  });
  assert.ok(groundOk / groundN > 0.85, groundOk + "/" + groundN);
  assert.ok(vegOk / vegN > 0.85, vegOk + "/" + vegN);
  assert.ok(dense.risk.some(function (cell) { return cell.ladder > 0; }));
  assert.ok(dense.risk.some(function (cell) { return cell.slope > 0.15; }));
  const path = Forest.flightPath(8, 4);
  assert.equal(path.length, 8);
  assert.equal(path[0].x, 0);
  assert.equal(path[1].x, 80);
  assert.equal(path[2].x, 80);
  assert.equal(path[3].x, 0);
  let prev = -1;
  dense.scan.points.forEach(function (point) {
    assert.ok(point.progress >= prev);
    prev = point.progress;
  });
});

test("the page credits NASA Earth and says the forest is synthetic", function () {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/pages.yml"), "utf8");
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /2127969225881042979/);
  assert.match(html, /2127818925807145387/);
  assert.match(html, /Synthetic/i);
  assert.match(html, /USGS/);
  assert.match(html, /NASA/);
  assert.match(html, /three@0\.170\.0/);
  assert.match(html, /ladder/i);
  assert.match(app, /OrbitControls/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*800px/);
  assert.match(index, /href="digital-forest-demo\/"/);
  require("../catalog-count").assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(digital-forest-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/matthewwmullin\/status\/2127969225881042979/);
  assert.match(readme, /https:\/\/x\.com\/NASAEarth\/status\/2127818925807145387/);
  assert.match(workflow, /digital-forest-demo\/forest\.test\.js/);
  assert.match(workflow, /digital-forest-demo\/index\.html/);
  assert.match(workflow, /digital-forest-demo\/forest\.js/);
});
