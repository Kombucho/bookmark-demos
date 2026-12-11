const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sim = require("./sim.js");

function finals(taskId, strength) {
  return sim.finals(taskId, strength);
}

test("every scripted run keeps its context ids consistent", () => {
  sim.TASKS.forEach(function (task) {
    for (let strength = 0; strength <= 4; strength++) {
      ["preset", "freehand"].forEach(function (harness) {
        const run = sim.buildRun(task.id, harness, strength);
        const problems = sim.audit(run);
        assert.deepEqual(problems, [], task.id + " " + harness + " " + strength + " " + problems.join("; "));
        const frame = sim.play(run, run.turns.length);
        assert.equal(frame.done, true);
        assert.ok(frame.tokens > 0);
        assert.ok(frame.sec > 0);
        assert.ok(frame.cost > 0);
      });
    }
  });
});

test("the preset starts with eight tools and a fatter prompt", () => {
  const preset = sim.buildRun("last-row", "preset", 0);
  const freehand = sim.buildRun("last-row", "freehand", 4);
  assert.equal(preset.tools.length, 8);
  assert.deepEqual(freehand.tools, ["bash"]);
  assert.ok(sim.tokensOf(preset.blocks) > sim.tokensOf(freehand.blocks));
  assert.ok(sim.tokensOf(freehand.blocks) < 500);
  assert.match(freehand.prompt, /bash/);
  assert.match(preset.prompt, /Do not skip a step/);
});

test("weak models finish on the preset and miss in freehand", () => {
  sim.TASKS.forEach(function (task) {
    const end = finals(task.id, 0);
    assert.equal(end.preset.outcome.solved, true, task.id);
    assert.equal(end.freehand.outcome.solved, false, task.id);
    assert.ok(end.preset.outcome.score > end.freehand.outcome.score);
    const low = finals(task.id, 1);
    assert.equal(low.preset.outcome.solved, true);
    assert.equal(low.freehand.outcome.solved, false);
  });
});

test("a middle model finishes both, with the preset a little more reliable and freehand cheaper", () => {
  sim.TASKS.forEach(function (task) {
    const end = finals(task.id, 2);
    assert.equal(end.preset.outcome.solved, true, task.id);
    assert.equal(end.freehand.outcome.solved, true, task.id);
    assert.ok(end.preset.outcome.score > end.freehand.outcome.score);
    assert.ok(end.freehandFrame.cost < end.presetFrame.cost);
    assert.ok(end.freehandFrame.sec < end.presetFrame.sec);
  });
});

test("a frontier model is held back by the preset and ahead on freehand", () => {
  sim.TASKS.forEach(function (task) {
    [3, 4].forEach(function (strength) {
      const end = finals(task.id, strength);
      assert.equal(end.preset.outcome.solved, true, task.id);
      assert.equal(end.freehand.outcome.solved, true, task.id);
      assert.ok(end.freehand.outcome.score > end.preset.outcome.score, task.id + " score");
      assert.ok(end.freehandFrame.cost < end.presetFrame.cost, task.id + " cost");
      assert.ok(end.freehandFrame.sec < end.presetFrame.sec, task.id + " time");
      assert.ok(end.freehandFrame.tokens < end.presetFrame.tokens, task.id + " tokens");
    });
  });
});

test("freehand frontier prunes context and the preset summarizes on its own", () => {
  sim.TASKS.forEach(function (task) {
    const free = sim.buildRun(task.id, "freehand", 4);
    const mid = sim.buildRun(task.id, "freehand", 2);
    const peak = sim.play(free, free.turns.length - 1);
    const end = sim.play(free, free.turns.length);
    assert.ok(end.tokens < peak.tokens, task.id);
    const dropped = free.turns[free.turns.length - 1].ops.some(function (op) { return op.op === "drop"; });
    assert.equal(dropped, true);
    const preset = sim.buildRun(task.id, "preset", 4);
    const compacted = preset.turns.some(function (turn) {
      return turn.actor === "harness" && turn.ops.some(function (op) { return op.op === "summarize"; });
    });
    assert.equal(compacted, true, task.id);
    assert.ok(end.tokens < sim.play(mid, mid.turns.length).tokens);
  });
});

test("stepping matches the final frame", () => {
  const run = sim.buildRun("dry-run", "preset", 2);
  let frame = sim.play(run, 0);
  assert.equal(frame.done, false);
  assert.equal(frame.outcome, null);
  assert.equal(frame.tokens, sim.tokensOf(run.blocks));
  for (let i = 1; i <= run.turns.length; i++) frame = sim.play(run, i);
  const end = sim.play(run, 99);
  assert.equal(frame.tokens, end.tokens);
  assert.equal(frame.cost, end.cost);
  assert.equal(frame.done, true);
  assert.equal(end.outcome.solved, true);
});

test("the page stays local and credits Freehand", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/pages.yml"), "utf8");
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /illustrative/i);
  assert.match(html, /github\.com\/microsoft\/FreeHand/);
  assert.match(html, /microsoft\.github\.io\/FreeHand/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="freehand-demo\/"/);
  require("../catalog-count").assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(freehand-demo\/\)/);
  assert.match(readme, /https:\/\/github\.com\/microsoft\/FreeHand/);
  assert.match(workflow, /freehand-demo\/sim\.test\.js/);
  assert.match(workflow, /freehand-demo\/index\.html/);
  assert.match(workflow, /freehand-demo\/sim\.js/);
});
