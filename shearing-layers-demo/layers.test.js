const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const layers = require("./layers.js");

function byId(list, id) {
  return list.find(function (layer) { return layer.id === id; });
}

test("day zero has no swaps, and the clock clamps", function () {
  const frame = layers.frame(0);
  frame.building.forEach(function (layer) { assert.equal(layer.changes, 0, layer.id); });
  frame.brand.forEach(function (layer) { assert.equal(layer.changes, 0, layer.id); });
  assert.equal(frame.label, "Year 0, day 0");
  assert.equal(layers.frame(-5).day, 0);
  assert.equal(layers.frame(99999).day, layers.SPAN_DAYS);
  assert.equal(layers.SPAN_DAYS, 24 * 365);
});

test("the rates shear apart on one clock", function () {
  const day = 4 * 365;
  const frame = layers.frame(day);
  const brand = {};
  frame.brand.forEach(function (layer) { brand[layer.id] = layer.changes; });
  assert.equal(brand.identity, 0);
  assert.equal(brand.tokens, Math.floor(day / 91));
  assert.equal(brand.pages, Math.floor(day / 7));
  assert.equal(brand.content, day);
  assert.ok(brand.content > brand.pages);
  assert.ok(brand.pages > brand.tokens);
  assert.ok(brand.tokens > brand.identity);

  const building = {};
  frame.building.forEach(function (layer) { building[layer.id] = layer.changes; });
  assert.equal(building.site, 0);
  assert.equal(building.structure, 0);
  assert.equal(building.skin, 0);
  assert.equal(building.services, 0);
  assert.equal(building.space, 1);
  assert.equal(building.stuff, day);
});

test("skin, services, and structure keep Brand's pace", function () {
  const skinBefore = byId(layers.frame(20 * 365 - 1).building, "skin");
  const skinAfter = byId(layers.frame(20 * 365).building, "skin");
  assert.equal(skinBefore.changes, 0);
  assert.equal(skinAfter.changes, 1);
  assert.notEqual(skinBefore.face.swatch, skinAfter.face.swatch);

  const servicesBefore = byId(layers.frame(10 * 365 - 1).building, "services");
  const servicesAfter = byId(layers.frame(10 * 365).building, "services");
  assert.equal(servicesBefore.changes, 0);
  assert.equal(servicesAfter.changes, 1);

  assert.equal(byId(layers.frame(24 * 365).building, "structure").changes, 0);
  assert.equal(byId(layers.frame(24 * 365).building, "site").changes, 0);
});

test("identity moves at twelve years and the name stays Halden", function () {
  const before = byId(layers.frame(12 * 365 - 1).brand, "identity");
  const after = byId(layers.frame(12 * 365).brand, "identity");
  assert.equal(before.changes, 0);
  assert.equal(after.changes, 1);
  assert.equal(before.face.nameplate, "Halden");
  assert.equal(after.face.nameplate, "Halden");
  assert.equal(before.face.mark, "square");
  assert.equal(after.face.mark, "thread");
});

test("content moves daily and pages move weekly", function () {
  const day0 = layers.frame(0);
  const day1 = layers.frame(1);
  const day6 = layers.frame(6);
  const day7 = layers.frame(7);
  assert.notEqual(byId(day0.brand, "content").face.headline, byId(day1.brand, "content").face.headline);
  assert.equal(byId(day0.brand, "pages").face.layout, byId(day6.brand, "pages").face.layout);
  assert.notEqual(byId(day0.brand, "pages").face.layout, byId(day7.brand, "pages").face.layout);
});

test("a hard-coded colour touches forty pages, a token touches one line", function () {
  const hand = layers.rebrand(100, "handoff", { leaks: false });
  const kit = layers.rebrand(100, "tokens", { leaks: false });
  assert.equal(hand.count, 40);
  assert.equal(hand.touched.length, 40);
  assert.equal(new Set(hand.touched).size, 40);
  assert.equal(hand.touched[0], "pages/01.html");
  assert.equal(hand.touched[39], "pages/40.html");
  assert.equal(hand.seams.length, 40);
  assert.ok(hand.seams.every(function (seam) { return seam.fast === "pages" && seam.slow === "tokens"; }));
  assert.match(hand.pageLine, /^color: #/);

  assert.equal(kit.count, 1);
  assert.deepEqual(kit.touched, ["tokens.css"]);
  assert.equal(kit.seams.length, 0);
  assert.match(kit.line, /^--ink: #/);
  assert.equal(kit.pageLine, "color: var(--ink);");
});

test("three pasted pages are seams in the kit, and a new quarter does not add files", function () {
  const kit = layers.rebrand(100, "tokens", { leaks: true });
  assert.equal(kit.count, 4);
  assert.equal(kit.seams.length, 3);
  assert.deepEqual(kit.seams.map(function (seam) { return seam.file; }), [
    "pages/07.html",
    "pages/19.html",
    "pages/34.html",
  ]);
  assert.ok(kit.seams.every(function (seam) { return seam.fast === "pages" && seam.slow === "tokens"; }));

  const early = layers.rebrand(0, "tokens", { leaks: false });
  const next = layers.rebrand(91, "tokens", { leaks: false });
  assert.notEqual(early.ink, next.ink);
  assert.equal(early.count, next.count);
  assert.equal(layers.joints(next.mode, false).find(function (joint) { return joint.after === "pages"; }).state, "slip");
  assert.equal(layers.joints("handoff", false).find(function (joint) { return joint.after === "pages"; }).state, "glued");
});

test("the page stays local and the index counts the catalog", function () {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/pages.yml"), "utf8");
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /interpretation/i);
  assert.match(html, /2130358578259296342/);
  assert.match(html, /How Buildings Learn/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="shearing-layers-demo\/"/);
  require("../catalog-count").assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(shearing-layers-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/stackedlol\/status\/2130358578259296342/);
  assert.match(workflow, /shearing-layers-demo\/layers\.test\.js/);
  assert.match(workflow, /shearing-layers-demo\/index\.html/);
  assert.match(workflow, /shearing-layers-demo\/layers\.js/);
});
