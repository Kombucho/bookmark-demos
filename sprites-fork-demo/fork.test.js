const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const fork = require('./fork.js');

test('cold boot uses the article parts, and a fork does not wait them out', function () {
  const low = fork.coldBoot(60);
  const high = fork.coldBoot(120);
  assert.equal(low.sec, 66.5);
  assert.equal(high.sec, 126.5);
  assert.deepEqual(low.parts.map(function (part) { return part.sec; }), [1, 0.5, 5, 60]);
  assert.equal(low.parts[0].label, 'Sanity checks');
  assert.equal(low.parts[2].sec, 5);
  assert.equal(low.source, 'article');
  assert.throws(function () { fork.coldBoot(30); }, RangeError);
  assert.throws(function () { fork.coldBoot(121); }, RangeError);
  const instant = fork.forkTiming();
  assert.equal(instant.sec, 0);
  assert.equal(instant.source, 'simulated');
  assert.equal(instant.label, 'instant-on');
  assert.ok(low.sec > fork.WAKE.diskMove.ms / 1000);
  assert.ok(fork.WAKE.diskMove.ms > fork.WAKE.nomad.ms);
  assert.ok(fork.WAKE.nomad.ms > fork.WAKE.porter.ms);
  assert.equal(fork.WAKE.porter.source, 'simulated');
  assert.equal(fork.WAKE.diskMove.source, 'simulated');
});

test('stars and the post instance line are different claims of the same magnitude', function () {
  assert.equal(fork.FIGURES.stars.atLeast, 260000);
  assert.equal(fork.FIGURES.instances.atLeast, 260000);
  assert.equal(fork.FIGURES.stars.kind, 'github-stars');
  assert.equal(fork.FIGURES.instances.kind, 'agent-instances');
  assert.equal(fork.FIGURES.stars.source, 'article');
  assert.equal(fork.FIGURES.instances.source, 'post');
  assert.notEqual(fork.FIGURES.stars.kind, fork.FIGURES.instances.kind);
});

test('a checkpoint forks copy-on-write, and a later template write stays behind', function () {
  const yard = fork.createYard();
  assert.equal(fork.forkAgent(yard, 'Ada').ok, false);
  fork.checkpoint(yard);
  const a = fork.forkAgent(yard, 'Ada').agent;
  const b = fork.forkAgent(yard, 'Bo').agent;
  assert.equal(a.born, 'fork');
  assert.equal(a.boot.sec, 0);
  assert.equal(fork.samePage(a, b, 'hermes'), true);
  assert.equal(fork.samePage(a, b, 'sqlite'), true);
  assert.equal(fork.pageView(a, yard.checkpoint)[0].shared, true);
  const before = a.pages.hermes.id;
  fork.writeTemplate(yard, 'hermes', 'Hermes, retuned after the checkpoint.');
  assert.equal(a.pages.hermes.id, before);
  assert.notEqual(yard.template.pages.hermes.id, before);
  assert.equal(fork.samePage(a, b, 'skills'), true);
});

test('a sqlite write copies one page and stays inside that agent database', function () {
  const yard = fork.createYard();
  fork.checkpoint(yard);
  const a = fork.forkAgent(yard, 'Ada').agent;
  const b = fork.forkAgent(yard, 'Bo').agent;
  const cold = fork.coldStart(yard, 'Cy', 90);
  assert.equal(cold.timing.sec, 96.5);
  assert.equal(cold.agent.born, 'cold');
  assert.equal(fork.samePage(cold.agent, a, 'hermes'), false);

  assert.equal(fork.remember(yard, a, 'ada was here').ok, true);
  assert.equal(fork.samePage(a, b, 'sqlite'), false);
  assert.equal(fork.samePage(a, b, 'hermes'), true);
  assert.deepEqual(a.db.rows, ['ada was here']);
  assert.deepEqual(b.db.rows, []);
  assert.match(a.pages.sqlite.text, /ada was here/);
  assert.match(b.pages.sqlite.text, /Empty SQLite/);
  assert.equal(fork.pageView(a, yard.checkpoint).find(function (page) { return page.key === 'sqlite'; }).shared, false);

  assert.equal(fork.readDb(yard, a, a.db.id).ok, true);
  assert.equal(fork.readDb(yard, a, b.db.id).ok, false);
  assert.equal(fork.readDb(yard, a, b.db.id).reason, 'isolated');
  const scope = a.connector.scope;
  const widened = fork.widenFromInside(a, b.db.id);
  assert.equal(widened.ok, false);
  assert.match(widened.reason, /outside the VM/);
  assert.equal(a.connector.scope, scope);
  assert.equal(a.connector.keysInsideVm, false);
  assert.equal(yard.control.keysOutsideVm, true);
  assert.equal(fork.setScope(a, b.db.id).keysInsideVm, false);
  const crossed = fork.readDb(yard, a, b.db.id);
  assert.equal(crossed.ok, true);
  assert.deepEqual(crossed.rows, []);
  assert.equal(crossed.own, false);
});

test('idle agents wake through the porter, cron, a nomad sprite, or a disk move', function () {
  const yard = fork.createYard();
  fork.checkpoint(yard);
  const agent = fork.forkAgent(yard, 'Dee').agent;
  assert.equal(fork.deliver(agent, {}).wake, null);
  fork.idle(agent);
  assert.equal(agent.websocket, false);
  const porter = fork.deliver(agent, { monthsGone: false, generation: 'sprite2' });
  assert.equal(porter.wake, 'porter');
  assert.equal(porter.ms, 300);
  assert.equal(porter.source, 'simulated');
  assert.equal(agent.awake, true);

  fork.idle(agent);
  const nomad = fork.deliver(agent, { monthsGone: true, generation: 'sprite2' });
  assert.equal(nomad.wake, 'nomad');
  assert.equal(nomad.ms, 1500);

  fork.idle(agent);
  const moved = fork.deliver(agent, { monthsGone: true, generation: 'machine' });
  assert.equal(moved.wake, 'diskMove');
  assert.equal(moved.ms, 45000);
  assert.match(moved.mechanism, /disk/);

  fork.idle(agent);
  const job = fork.cron(agent);
  assert.equal(job.woke, true);
  assert.equal(job.reason, 'cron');
  assert.equal(agent.websocket, true);
  assert.equal(fork.cron(agent).woke, false);
});

test('the fleet counter can reach the post claim without a card per instance', function () {
  const yard = fork.createYard();
  fork.checkpoint(yard);
  fork.forkAgent(yard, 'Ada');
  fork.forkAgent(yard, 'Bo');
  fork.idle(yard.agents[1]);
  const scaled = fork.scaleTo(yard, fork.FIGURES.instances.atLeast);
  assert.equal(scaled.total, 260000);
  assert.equal(scaled.visible, 2);
  assert.equal(scaled.awake, 1);
  assert.equal(scaled.sleeping, 259999);
  assert.equal(yard.agents.length, 2);
  const held = fork.scaleTo(yard, 1);
  assert.equal(held.total, 2);
});

test('memory bills actual use up to 16 GB and stops at 32', function () {
  const used = fork.memoryBill(16, 3);
  assert.equal(used.billedGb, 3);
  assert.equal(used.rule, 'actual');
  assert.equal(used.source, 'article');
  assert.equal(fork.memoryBill(32, 8).billedGb, 8);
  const upper = fork.memoryBill(32, 24);
  assert.equal(upper.ok, true);
  assert.equal(upper.billedGb, null);
  assert.equal(upper.rule, 'above-16-not-stated');
  assert.equal(fork.memoryBill(32, 32).ok, true);
  assert.equal(fork.memoryBill(40, 8).ok, false);
  assert.equal(fork.memoryBill(8, 10).reason, 'actual above reserved');
  assert.equal(fork.MEMORY.capGb, 32);
  assert.equal(fork.MEMORY.billedActualUpToGb, 16);
});

test('the page credits the post and the catalog counts cards', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /2133234590383055080/);
  assert.match(html, /fly\.io\/blog\/raising-agents-with-nous-research/);
  assert.match(html, /260,000/);
  assert.match(html, /stars/);
  assert.match(html, /instances/);
  assert.match(html, /gateway-gateway/);
  assert.match(html, /32 GB/);
  assert.match(html, /16 GB/);
  assert.match(html, /SQLite/);
  assert.match(html, /copy-on-write/i);
  assert.match(html, /simulated/i);
  assert.match(html, /Sanity checks/);
  assert.match(html, /one to two minutes/i);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*800px/);
  assert.match(index, /href="sprites-fork-demo\/"/);
  assert.match(readme, /\(sprites-fork-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/flydotio\/status\/2133234590383055080/);
  assert.match(readme, /https:\/\/fly\.io\/blog\/raising-agents-with-nous-research\//);
  assert.match(workflow, /sprites-fork-demo\/fork\.test\.js/);
  assert.match(workflow, /sprites-fork-demo\/index\.html/);
  assert.match(workflow, /sprites-fork-demo\/fork\.js/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
});
