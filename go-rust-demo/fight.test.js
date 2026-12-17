const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const fight = require('./fight.js');

const CALM = { loadRps: 400, allocBytes: 1000, gogc: 100, cache: false };
const OVER = { loadRps: 1600, allocBytes: 1000, gogc: 100, cache: false };
const ASSIST = { loadRps: 400, allocBytes: 250000, gogc: 100, cache: false };
const SLOW = { loadRps: 200, allocBytes: 20000, gogc: 100, cache: false };

test('the article numbers stay on the article', function () {
  assert.deepEqual(fight.ARTICLE.laravelRps, { php: 97, go: 1294, rust: 1774 });
  assert.equal(fight.ARTICLE.coldBuildSec.go, 64);
  assert.equal(fight.ARTICLE.coldBuildSec.rust, 181);
  assert.equal(Math.round(181 / 64), 3);
  assert.equal(fight.ARTICLE.coldBuildWords, '3x');
  assert.equal(fight.clock(64), '1m 04s');
  assert.equal(fight.clock(181), '3m 01s');
  assert.equal(fight.ARTICLE.anthropic.from, 'python');
  assert.equal(fight.ARTICLE.anthropic.to, 'rust');
  assert.equal(fight.ARTICLE.anthropic.cpuDrop, 0.70);
  assert.equal(fight.ARTICLE.anthropic.memoryDrop, 0.80);
  assert.equal(fight.gcThreshold(10, 100), 20);
  assert.equal(fight.ARTICLE.forcedEveryMs, 120000);
  assert.ok(fight.PAUSE.stw.ms < fight.ARTICLE.stwUnderMs);
  assert.equal(fight.PAUSE.stw.source, 'under-1ms');
  assert.equal(fight.PAUSE.assist.source, 'simulated');
  assert.equal(fight.PAUSE.spike.source, 'simulated');
  const cold = fight.buildPicture('cold');
  assert.equal(cold.measured, true);
  assert.equal(cold.goLabel, '1m 04s');
  assert.equal(cold.rustLabel, '3m 01s');
  const check = fight.buildPicture('check');
  assert.equal(check.measured, false);
  assert.equal(check.rustSec, null);
  assert.match(check.note, /way faster/);
  assert.match(check.note, /no time/i);
});

test('ten thousand tasks match the article stacks', function () {
  const n = fight.stackFor(10000);
  assert.equal(n.goMb, 20);
  assert.equal(n.rustOsGb, 20);
  assert.equal(n.goBytes, 20 * 1000 * 1000);
  assert.equal(n.tokioEach, 'a few hundred');
  assert.equal(n.tokioMbLow, 2);
  assert.equal(n.tokioMbHigh, 5);
  assert.equal(n.osThreadWarning, true);
  assert.equal(fight.stackFor(100).osThreadWarning, false);
  assert.deepEqual(fight.ARTICLE.osThreadMbRange, [1, 8]);
});

test('the recommendation follows the article, and a race is a compile error only in Rust', function () {
  assert.equal(fight.recommend({ strictP99: true, tightRam: true }).pick, 'rust');
  assert.equal(fight.recommend({ network: true, fastBuilds: true }).pick, 'go');
  assert.equal(fight.recommend({ strictP99: true, network: true }).pick, 'both');
  assert.equal(fight.recommend({}).pick, 'either');
  assert.equal(fight.COMPILE.leaves.rust.error, 'E0515');
  assert.equal(fight.COMPILE.leaves.go.ok, true);
  assert.match(fight.COMPILE.leaves.go.note, /moved to heap/);
  assert.equal(fight.COMPILE.twoWriters.rust.error, 'E0499');
  assert.equal(fight.COMPILE.twoWriters.go.race, true);
  assert.equal(fight.COMPILE.twoWriters.rust.ok, false);
});

test('under both ceilings the queues stay empty', function () {
  const state = fight.advance(fight.create(1), CALM, 5000);
  const again = fight.advance(fight.create(1), CALM, 5000);
  assert.deepEqual(state.go.samples, again.go.samples);
  const view = fight.summary(state);
  assert.ok(Math.abs(view.go.rps - 400) < 1);
  assert.ok(Math.abs(view.rust.rps - 400) < 1);
  assert.ok(view.go.backlog < 1);
  assert.ok(view.rust.backlog < 1);
  assert.ok(view.go.p99 < 5);
  assert.ok(view.rust.p99 < 5);
  assert.equal(view.go.gc, 0);
});

test('past the Go ceiling the Go queue waits and Rust still accepts the load', function () {
  const state = fight.advance(fight.create(2), OVER, 5000);
  const view = fight.summary(state);
  assert.ok(Math.abs(view.go.rps - 1294) < 1, String(view.go.rps));
  assert.ok(Math.abs(view.rust.rps - 1600) < 1, String(view.rust.rps));
  assert.ok(view.go.p99 > 500, String(view.go.p99));
  assert.ok(view.rust.p99 < 5, String(view.rust.p99));
  assert.ok(view.go.backlog > 1200, String(view.go.backlog));
  assert.ok(state.go.shed > 200, String(state.go.shed));
  assert.ok(view.rust.shed < 1);
});

test('fast allocation gives Go an assist stall and a sawtooth Rust does not have', function () {
  const state = fight.advance(fight.create(3), ASSIST, 3000);
  const view = fight.summary(state);
  assert.ok(state.events.some(function (event) { return event.kind === 'assist'; }));
  assert.equal(view.go.lastKind, 'assist');
  assert.equal(view.go.lastPauseMs, fight.PAUSE.assist.ms);
  assert.ok(view.go.p99 > 15, String(view.go.p99));
  assert.ok(view.rust.p99 < 3, String(view.rust.p99));
  assert.ok(view.go.peakHeap >= fight.gcThreshold(fight.BASE_LIVE, 100) * 0.99);
  assert.ok(view.rust.peakHeap < fight.BASE_LIVE * fight.RUST_FRAG * 1.01);
  const bars = fight.histogram(state.go.samples);
  const total = bars.reduce(function (sum, bucket) { return sum + bucket.n; }, 0);
  assert.equal(total, state.go.samples.length);
});

test('a slow fill collects with a sub-millisecond freeze once the heap doubles', function () {
  const state = fight.advance(fight.create(4), SLOW, 15000);
  const view = fight.summary(state);
  const stw = state.events.filter(function (event) { return event.kind === 'stw'; });
  assert.ok(stw.length >= 1);
  stw.forEach(function (event) {
    assert.ok(event.ms < 1);
    assert.equal(event.source, 'under-1ms');
  });
  assert.ok(view.go.peakHeap >= fight.BASE_LIVE * 1.9);
  assert.ok(view.rust.heap <= fight.BASE_LIVE * fight.RUST_FRAG + 1);
});

test('the two-minute collection fires even with no garbage, and a cache makes it a spike', function () {
  const quiet = { loadRps: 0, allocBytes: 0, gogc: 100, cache: false };
  const early = fight.advance(fight.create(5), quiet, 119950);
  assert.equal(early.go.gcCount, 0);
  const timed = fight.advance(fight.create(5), quiet, 120000);
  assert.equal(timed.go.gcCount, 1);
  assert.equal(timed.go.lastPauseKind, 'timer');
  assert.ok(timed.go.lastPauseMs < 1);
  const twice = fight.advance(fight.create(5), quiet, 240000);
  assert.equal(twice.go.gcCount, 2);

  const cached = fight.advance(fight.create(6), { loadRps: 0, allocBytes: 0, gogc: 100, cache: true }, 120000);
  assert.equal(cached.go.gcCount, 1);
  assert.equal(cached.go.lastPauseKind, 'spike');
  assert.equal(cached.go.lastPauseMs, fight.PAUSE.spike.ms);
  assert.equal(cached.events[0].source, 'simulated');
  assert.ok(cached.go.peakHeap < fight.summary(cached).live * 1.05);

  const armed = fight.armTimer(fight.create(7));
  fight.advance(armed, { loadRps: 0, allocBytes: 0, gogc: 100, cache: true }, 50);
  assert.equal(armed.go.gcCount, 1);
  assert.equal(armed.go.lastPauseKind, 'spike');
});

test('percentiles use a sorted rank', function () {
  assert.equal(fight.percentile([4, 1, 3, 2], 50), 2);
  assert.equal(fight.percentile([1, 2, 3, 4, 100], 99), 100);
  assert.equal(fight.percentile([], 99), 0);
});

test('the page credits the post and the catalog counts cards', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /2133264227485823314/);
  assert.match(html, /planetscale\.com\/blog\/go-vs-rust/);
  assert.match(html, /1,294/);
  assert.match(html, /1,774/);
  assert.match(html, /97/);
  assert.match(html, /1m 04s/);
  assert.match(html, /3m 01s/);
  assert.match(html, /Python/);
  assert.match(html, /~70%/);
  assert.match(html, /over 80%/);
  assert.match(html, /simulated/i);
  assert.match(html, /E0499/);
  assert.match(html, /E0515/);
  assert.match(html, /two minutes/i);
  assert.match(html, /GOGC/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*800px/);
  assert.match(index, /href="go-rust-demo\/"/);
  assert.match(readme, /\(go-rust-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/PlanetScale\/status\/2133264227485823314/);
  assert.match(readme, /https:\/\/planetscale\.com\/blog\/go-vs-rust/);
  assert.match(workflow, /go-rust-demo\/fight\.test\.js/);
  assert.match(workflow, /go-rust-demo\/index\.html/);
  assert.match(workflow, /go-rust-demo\/fight\.js/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
});
