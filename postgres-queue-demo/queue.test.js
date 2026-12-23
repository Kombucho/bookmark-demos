const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const queue = require('./queue.js');

test('the article 15-minute figures stay on the article', function () {
  assert.equal(queue.ARTICLE.disabled.backlog, 155000);
  assert.equal(queue.ARTICLE.enabled.backlog, 0);
  assert.equal(queue.ARTICLE.disabled.lock, '300ms+');
  assert.equal(queue.ARTICLE.enabled.lock, '2ms');
  assert.equal(queue.ARTICLE.disabled.deadEnd, 383000);
  assert.equal(queue.ARTICLE.enabled.deadEnd, '0–23,000 cycling');
  assert.equal(queue.ARTICLE.analyticsCompletedOn, 15);
  assert.equal(queue.ARTICLE.jobsPerSec, 800);
  assert.equal(queue.ARTICLE.baselineLockMs, 2);
});

test('a live tuple has xmax 0 and a delete sets xmax', function () {
  const state = queue.createState({ analyticsConcurrency: 0, jobRate: 0 });
  const live = state.tuples.find(function (t) { return t.xmax === 0; });
  assert.ok(live);
  assert.equal(queue.classify(live, queue.horizonOf(state)), 'live');
  live.xmax = state.xid + 1;
  assert.equal(live.xmax > 0, true);
});

test('overlapping analytics pin the horizon so vacuum reclaims nothing', function () {
  const state = queue.createState({
    trafficControl: false,
    analyticsConcurrency: 3,
    analyticsDuration: 8,
    jobRate: 8,
    naptime: 40,
  });
  for (let i = 0; i < 40; i++) queue.step(state, 0.25);
  const before = queue.counts(state);
  assert.ok(before.dead > 0);
  assert.ok(before.pinned > 0);
  const vac = queue.vacuum(state, true);
  const after = queue.counts(state);
  assert.ok(after.pinned > 0);
  assert.equal(after.reclaimable, 0);
  assert.equal(vac.pinnedLeft, after.pinned);
});

test('a gap after analytics lets vacuum reclaim dead tuples', function () {
  const state = queue.createState({
    trafficControl: true,
    analyticsConcurrency: 1,
    analyticsDuration: 3,
    jobRate: 8,
    naptime: 40,
  });
  for (let i = 0; i < 20; i++) queue.step(state, 0.25);
  state.analytics.forEach(function (q) { q.active = false; });
  const vac = queue.vacuum(state, true);
  assert.ok(vac.reclaimed > 0);
  assert.equal(queue.counts(state).reclaimable, 0);
});

test('the index scan steps over dead leaf pointers before a live job', function () {
  const state = queue.createState({ analyticsConcurrency: 0, jobRate: 0, naptime: 40 });
  for (let i = 0; i < 12; i++) queue.step(state, 0.3);
  const scan = queue.scanIndex(state);
  assert.ok(scan.deadStepped >= 1);
  if (scan.found) assert.equal(scan.found.dead, false);
});

test('traffic control caps analytics concurrency at one', function () {
  const state = queue.createState({
    trafficControl: true,
    analyticsConcurrency: 3,
    analyticsDuration: 8,
    jobRate: 4,
  });
  for (let i = 0; i < 16; i++) queue.step(state, 0.25);
  const pic = queue.picture(state);
  assert.equal(pic.effectiveConcurrency, 1);
  const active = pic.analytics.filter(function (q) { return q.active; }).length;
  assert.ok(active <= 1);
  assert.ok(pic.retrying >= 1);
});

test('lock time rises as dead leaf pointers pile up', function () {
  const clean = queue.createState({ analyticsConcurrency: 0, jobRate: 0, naptime: 40 });
  const dirty = queue.createState({
    trafficControl: false,
    analyticsConcurrency: 3,
    analyticsDuration: 10,
    jobRate: 10,
    naptime: 40,
  });
  for (let i = 0; i < 50; i++) queue.step(dirty, 0.25);
  assert.ok(queue.lockTime(dirty) > queue.lockTime(clean));
  assert.ok(queue.lockTime(clean) >= 2);
});

test('the page is static, local, and linked from the catalog', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /Keeping a Postgres queue healthy/);
  assert.match(html, /2135419989230309610/);
  assert.match(html, /155,000/);
  assert.match(html, /383,000/);
  assert.match(html, /300ms\+/);
  assert.match(html, /simulated/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.match(app, /\}\)\(\);\s*$/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*900px/);
  assert.match(index, /href="postgres-queue-demo\/"/);
  assert.match(readme, /\(postgres-queue-demo\/\)/);
  assert.match(workflow, /postgres-queue-demo\/queue\.test\.js/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
});
