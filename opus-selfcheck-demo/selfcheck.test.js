const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const check = require('./selfcheck.js');

test('the guide race figures stay on the guide', function () {
  assert.equal(check.GUIDE.markdown.opus55.sec, 3.96);
  assert.equal(check.GUIDE.markdown.opus56.sec, 0.03);
  assert.equal(check.GUIDE.markdown.opus55.found, 2);
  assert.equal(check.GUIDE.markdown.opus56.found, 5);
  assert.equal(check.GUIDE.markdown.squares, 1000);
  assert.equal(check.filledSquares(1), 1000);
  assert.equal(check.filledSquares(0), 0);
  assert.ok(check.GUIDE.markdown.openPrompt.indexOf('Measure it first') !== -1);
});

test('the hole grows from 12 mm to 22 mm and the mount shifts', function () {
  const a = check.holeShift(12);
  const b = check.holeShift(22);
  assert.equal(a.diameterMm, 12);
  assert.equal(b.diameterMm, 22);
  assert.ok(b.mountShiftMm > a.mountShiftMm);
});

test('an unverified board fails the 16 white-line connections and a verified board clears 70', function () {
  const raw = check.drcSummary('raw', 22);
  const ok = check.drcSummary('verified', 22);
  assert.equal(raw.checks.length, 70);
  assert.equal(ok.checks.length, 70);
  assert.equal(raw.missingWhite, 16);
  assert.ok(raw.failed >= 16);
  assert.equal(ok.failed, 0);
  assert.equal(ok.passed, 70);
  assert.equal(check.GUIDE.pcb.opus56Max.pass, 3);
  assert.equal(check.GUIDE.pcb.opus56Review.pass, 4);
  assert.equal(check.GUIDE.pcb.opus55.pass, 0);
});

test('CLAUDE.md rules shrink the illustrative self-check share', function () {
  const allOn = { changed: true, suite: true, nobench: true, extra: true };
  const allOff = { changed: false, suite: false, nobench: false, extra: false };
  const capped = check.budget('feature', allOn, 0);
  const loose = check.budget('feature', allOff, 0);
  assert.equal(capped.model, 'Opus 5.6 at medium');
  assert.ok(capped.checkMin < loose.checkMin);
  assert.equal(capped.illustrative, true);
  const open = check.budget('open', allOn, 2);
  assert.equal(open.model, 'Opus 5.6');
  assert.match(open.why, /Fable 5\.2/);
  assert.equal(check.GUIDE.api.maxTokens, 128000);
  assert.equal(check.GUIDE.api.compact, 16000);
  assert.equal(check.GUIDE.api.compactHigh, 64000);
});

test('the page is static, local, and linked from the catalog', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /Getting the most out of Opus 5.6/);
  assert.match(html, /2135116570699657491/);
  assert.match(html, /3\.96/);
  assert.match(html, /0\.03/);
  assert.match(html, /128,000/);
  assert.match(html, /illustrative/);
  assert.match(html, /No model is called/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.match(app, /\}\)\(\);\s*$/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*900px/);
  assert.match(index, /href="opus-selfcheck-demo\/"/);
  assert.match(readme, /\(opus-selfcheck-demo\/\)/);
  assert.match(workflow, /opus-selfcheck-demo\/selfcheck\.test\.js/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
});
