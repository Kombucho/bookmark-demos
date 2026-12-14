const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const run = require("./run.js");

function close(actual, expected, tol) {
  const limit = tol == null ? 1e-9 : tol;
  assert.ok(Math.abs(actual - expected) < limit, actual + " vs " + expected);
}

test("the curve is pinned to the documented ends", function () {
  assert.equal(run.STEPS * run.TOKENS_PER_STEP, run.BUDGET);
  assert.equal(run.BUDGET, 6399983616);
  close(run.START_LOSS, Math.log(16384), 1e-12);
  close(run.START_LOSS, 9.70406, 1e-4);
  close(run.trueLoss(0), run.START_LOSS, 1e-12);
  close(run.trueLoss(run.BUDGET), run.END_LOSS, 1e-12);
  close(Math.exp(run.END_LOSS), 10.19, 0.01);
  close(run.hoursAt(run.BUDGET), 177.78, 0.02);
  assert.equal(run.kwhAt(run.BUDGET), 57);
  let prev = run.trueLoss(0);
  for (let i = 1; i <= 20; i++) {
    const loss = run.trueLoss((i / 20) * run.BUDGET);
    assert.ok(loss < prev);
    prev = loss;
  }
});

test("the dashboard spike is eight times a 4.4 validation loss", function () {
  close(run.trueLoss(run.illusionAt), 4.4, 1e-6);
  close(run.displayedLoss(run.illusionAt, false), 35.2, 1e-6);
  close(run.displayedLoss(run.illusionAt, true), 4.4, 1e-6);
  assert.equal(run.ACCUM, 8);
  assert.equal(run.activeAt(run.illusionAt).id, "illusion");
  close(run.displayedLoss(0, false), run.trueLoss(0), 1e-12);
  close(run.displayedLoss(run.BUDGET, false), run.trueLoss(run.BUDGET), 1e-12);
});

test("the nine ledger marks fit on the axis without overlapping", function () {
  assert.deepEqual(run.layoutProblems(), []);
  assert.equal(run.LEDGER.length, 9);
  const nums = run.LEDGER.map(function (entry) { return entry.n; }).sort();
  assert.deepEqual(nums, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(run.entryById("data").seek, 645e6);
  assert.equal(run.entryById("data").tokenSource, "documented");
  assert.equal(run.CUDA_TOKENS, 2 * run.TOKENS_PER_STEP);
  assert.equal(run.entryById("markers").phase, "sft");
  assert.equal(run.entryById("shapes").phase, "sft");
  assert.ok(run.entryById("markers").start > run.BUDGET);
});

test("resume from best.pt rewinds 20,000 steps and last.pt does not", function () {
  const end = run.entryById("rewind").end;
  const best = run.resumeFrom(end, "best");
  assert.equal(best.rewound, true);
  assert.equal(best.lostSteps, 20000);
  assert.equal(best.lostTokens, 20000 * 32768);
  assert.equal(best.tokens, run.entryById("rewind").start);
  assert.equal(best.lostHoursStated, 10);
  close(best.lostHoursAtRate, 18.2, 0.05);
  const kept = run.resumeFrom(end, "last");
  assert.equal(kept.rewound, false);
  assert.equal(kept.tokens, end);
  const early = run.resumeFrom(run.entryById("rewind").start - 1, "best");
  assert.equal(early.rewound, false);
});

test("the capital line is Luxembourg at 1.5B and a simulated Paris at the end", function () {
  const drunk = run.answerAt(run.DRUNK_TOKENS);
  assert.equal(run.DRUNK_TOKENS, 1.5e9);
  assert.equal(drunk.source, "documented");
  assert.match(drunk.text, /Luxembourg/);
  assert.ok(drunk.fluency > 0.8);
  assert.equal(drunk.fact, 0);
  const snapped = run.indexToTokens(run.tokensToIndex(run.DRUNK_TOKENS));
  assert.match(run.answerAt(snapped).text, /Luxembourg/);
  const before = run.answerAt(run.DRUNK_TOKENS - run.AXIS_END / run.UI_STEPS - 1);
  assert.equal(before.source, "simulated");
  assert.doesNotMatch(before.text, /Luxembourg/);
  const end = run.answerAt(run.BUDGET);
  assert.equal(end.source, "simulated");
  assert.match(end.text, /Paris/);
  const endStop = run.snapshot(run.indexToTokens(run.tokensToIndex(run.BUDGET)));
  assert.equal(endStop.pretrain, true);
  assert.match(endStop.beat.text, /Paris/);
  assert.doesNotMatch(end.text, /Luxembourg/);
  assert.ok(end.fact > drunk.fact);
  const soup = run.stage(run.entryById("markers").seek);
  assert.equal(soup.kind, "soup");
  assert.equal(soup.text, "⁇ user|> |||||||||");
  const buckets = run.stage(run.entryById("shapes").seek);
  assert.equal(buckets.kind, "buckets");
  assert.deepEqual(buckets.buckets, [128, 256, 384, 512, 768, 1024]);
  assert.equal(buckets.shapesAfter, 6);
  assert.equal(buckets.shapesBefore, 240);
});

test("fixed validation seeds remove the jitter", function () {
  const loose = run.valPoints(false);
  const fixed = run.valPoints(true);
  assert.equal(loose.length, 36);
  assert.equal(fixed.length, 36);
  let moved = 0;
  fixed.forEach(function (pt, i) {
    close(pt.loss, run.trueLoss(pt.tokens), 1e-12);
    if (Math.abs(loose[i].loss - pt.loss) > 1e-6) moved += 1;
  });
  assert.ok(moved > 10);
  assert.equal(run.valPoints(false)[0].loss, loose[0].loss);
});

test("the page stays local and credits the repo", function () {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/pages.yml"), "utf8");
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /simulated/i);
  assert.match(html, /35\.2/);
  assert.match(html, /Luxembourg/);
  assert.match(html, /Apache-2\.0/);
  assert.match(html, /CC0/);
  assert.match(html, /1,000/);
  assert.match(html, /github\.com\/luka0x12\/Lyra/);
  assert.match(html, /docs\/architecture\.md/);
  assert.match(html, /SantiTorAI/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="lyra-ledger-demo\/"/);
  require("../catalog-count").assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(lyra-ledger-demo\/\)/);
  assert.match(readme, /https:\/\/github\.com\/luka0x12\/Lyra/);
  assert.match(workflow, /lyra-ledger-demo\/run\.test\.js/);
  assert.match(workflow, /lyra-ledger-demo\/index\.html/);
  assert.match(workflow, /lyra-ledger-demo\/run\.js/);
});
