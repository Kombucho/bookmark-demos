const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const gain = require("./gain.js");

function close(actual, expected, tol) {
  const limit = tol == null ? 1e-9 : tol;
  assert.ok(Math.abs(actual - expected) < limit, actual + " vs " + expected);
}

test("process gain starts high and is zero at full capability", function () {
  assert.equal(gain.PHASES.length, 6);
  assert.equal(gain.processGain(0), gain.GAIN_SCALE);
  assert.equal(gain.processGain(1), 0);
  assert.equal(gain.gainFraction(0), 1);
  assert.equal(gain.gainFraction(1), 0);
  close(gain.scaffoldScore(0), gain.bareScore(0) + gain.processGain(0));
  close(gain.scaffoldScore(1), gain.bareScore(1));
  let prev = gain.processGain(0);
  let prevScaffold = gain.scaffoldScore(0);
  let prevBare = gain.bareScore(0);
  for (let i = 1; i <= 40; i++) {
    const c = i / 40;
    const g = gain.processGain(c);
    const scaffold = gain.scaffoldScore(c);
    const bare = gain.bareScore(c);
    assert.ok(g <= prev + 1e-12);
    assert.ok(scaffold + 1e-12 >= bare);
    assert.ok(scaffold + 1e-12 >= prevScaffold);
    assert.ok(bare + 1e-9 >= 0);
    assert.ok(bare + 1e-12 >= prevBare);
    prev = g;
    prevScaffold = scaffold;
    prevBare = bare;
  }
  const end = gain.series(20);
  assert.equal(end[0].gain, gain.GAIN_SCALE);
  assert.equal(end[end.length - 1].gain, 0);
  close(end[end.length - 1].scaffold, end[end.length - 1].bare);
});

test("the handoff stays up while the process phases expire", function () {
  const start = gain.phaseRows(0);
  const end = gain.phaseRows(1);
  assert.equal(start.length, 6);
  start.forEach(function (row) { assert.equal(row.remain, 1); });
  end.forEach(function (row) {
    if (row.kind === "gate") assert.ok(row.remain >= 0.4);
    else assert.equal(row.remain, 0);
  });
  assert.equal(end.find(function (row) { return row.id === "visuals"; }).remain, 0);
  assert.ok(gain.remain(gain.PHASES.find(function (p) { return p.id === "gate"; }), 1) >= 0.4);
});

test("the readout tells you when to stop, and the bands are distinct", function () {
  assert.equal(gain.verdict(0).id, "build");
  assert.match(gain.verdict(0).title, /Keep building scaffolding/);
  assert.equal(gain.verdict(0.5).id, "maintain");
  assert.equal(gain.verdict(0.85).id, "stop");
  assert.equal(gain.verdict(1).id, "stop");
  assert.match(gain.verdict(1).title, /Stop building scaffolding/);
  assert.match(gain.verdict(1).body, /zero/);
  const stop = gain.stopCapability();
  assert.ok(stop > 0.4 && stop < 0.9);
  assert.equal(gain.verdict(stop).id, "stop");
  assert.notEqual(gain.verdict(stop - 0.02).id, "stop");
  assert.match(gain.vignette(0), /broken meshes/);
  assert.match(gain.vignette(1), /Neon Breach/);
});

test("release cards expire in calendar order at illustration thresholds", function () {
  assert.deepEqual(gain.expiredReleases(0).map(function (r) { return r.id; }), []);
  assert.deepEqual(gain.expiredReleases(0.18).map(function (r) { return r.id; }), ["images"]);
  assert.equal(gain.expiredReleases(1).length, 5);
  for (let i = 1; i < gain.RELEASES.length; i++) {
    assert.ok(gain.RELEASES[i].at > gain.RELEASES[i - 1].at);
  }
  assert.match(gain.RELEASES[2].note, /Unity/);
  assert.match(gain.RELEASES[0].note, /GameScout/);
});

test("the page stays local and labels the chart as an illustration", function () {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/pages.yml"), "utf8");
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /illustration/i);
  assert.match(html, /not the lab.s measurements/);
  assert.match(html, /When to stop building scaffolding/);
  assert.match(html, /emollick\/status\/2130337565706420430/);
  assert.match(html, /gail\.wharton\.upenn\.edu\/research-and-insights\/pre-obsoleted-report-1/);
  assert.match(html, /wharton-generative-ai-labs\/gamedev-skillset/);
  assert.match(html, /scaffolding/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="pre-obsoleted-demo\/"/);
  require("../catalog-count").assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(pre-obsoleted-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/emollick\/status\/2130337565706420430/);
  assert.match(workflow, /pre-obsoleted-demo\/gain\.test\.js/);
  assert.match(workflow, /pre-obsoleted-demo\/index\.html/);
  assert.match(workflow, /pre-obsoleted-demo\/gain\.js/);
});
