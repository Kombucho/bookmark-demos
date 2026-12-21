const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const sandbox = require('./sandbox.js');

test('the post figures stay on the post', function () {
  assert.equal(sandbox.POST.sbxPlusMonthly, 20);
  assert.equal(sandbox.POST.inferenceCredit, 30);
  assert.equal(sandbox.POST.vcpuHour, 0.07);
  assert.equal(sandbox.POST.computeCredit, 250);
  assert.deepEqual(sandbox.POST.models, ['GLM 5.3', 'GLM 5.3 Flash', 'Kimi K3.1 Pro', 'DeepSeek 4.1 Flash']);
  assert.deepEqual(sandbox.POST.agents, ['Claude Code', 'Codex', 'Hermes', 'OpenCode']);
});

test('local compute is free and extra cloud sandboxes meter at seven cents', function () {
  assert.equal(sandbox.computeCost('flex', 'local', 8, 0), 0);
  assert.equal(sandbox.computeCost('flex', 'cloud', 1, 3), 0.28);
  const m = sandbox.meter({ plan: 'flex', mode: 'cloud', hours: 1, extra: 3, model: 'GLM 5.3 Flash' });
  assert.equal(m.compute, 0.28);
});

test('sbx+ inference pauses at thirty dollars unless auto top-up is on', function () {
  const under = sandbox.inferenceBill('sbxplus', 12, false);
  assert.equal(under.paused, false);
  const over = sandbox.inferenceBill('sbxplus', 31, false);
  assert.equal(over.paused, true);
  const topped = sandbox.inferenceBill('sbxplus', 31, true);
  assert.equal(topped.paused, false);
  assert.equal(topped.topped, true);
});

test('closing the lid pauses local overnight work and not cloud 24/7', function () {
  const local = sandbox.scenario('overnight', { agent: 'Codex', mode: 'local', lidClosed: true });
  assert.ok(local.some(function (step) { return step.pause; }));
  assert.ok(!local.some(function (step) { return /finishes/.test(step.text); }));
  const cloud = sandbox.scenario('overnight', { agent: 'Codex', mode: 'cloud', lidClosed: true });
  assert.ok(!cloud.some(function (step) { return step.pause; }));
  assert.ok(cloud.some(function (step) { return /kept running/.test(step.text); }));
});

test('the microVM wall blocks the injected audit, and the unsandboxed host leaks', function () {
  const safe = sandbox.scenario('audit', { model: 'GLM 5.3', unsandboxed: false });
  assert.ok(safe.filter(function (step) { return step.blocked; }).length >= 3);
  assert.ok(!safe.some(function (step) { return step.leak; }));
  const leak = sandbox.scenario('audit', { model: 'GLM 5.3', unsandboxed: true });
  assert.ok(leak.some(function (step) { return step.leak; }));
  const byok = sandbox.scenario('audit', { model: 'BYOK', unsandboxed: false });
  assert.ok(byok.some(function (step) { return step.warn; }));
});

test('the swarm names the extra sandboxes and the hourly rate', function () {
  const steps = sandbox.scenario('swarm', { agent: 'Hermes', extra: 2 });
  assert.equal(steps.filter(function (step) { return step.extra; }).length, 2);
  assert.match(steps[steps.length - 1].text, /\$0\.14/);
});

test('the page is static, local, and linked from the catalog', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /17 December 2026/);
  assert.match(html, /simulated/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*900px/);
  assert.match(index, /href="docker-sandbox-demo\/"/);
  assert.match(readme, /\(docker-sandbox-demo\/\)/);
  assert.match(workflow, /docker-sandbox-demo\/sandbox\.test\.js/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
});
