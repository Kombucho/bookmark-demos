const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const proof = require('./proof.js');

test('Vec::at discharges when the caller keeps the guard and the index is in range', function () {
  const snap = proof.snapshot({ program: 'vec', mode: 'verified', requires: 'full', guard: true, index: 2 });
  assert.equal(snap.proof.ok, true);
  assert.equal(snap.proof.skipped, false);
  assert.equal(snap.code.length, 2);
  assert.equal(snap.lowering.title, 'Bounds-check elimination');
  assert.ok(snap.unverifiedCode.length > snap.verifiedCode.length);
  const done = proof.runMachine(snap.code, snap.machine);
  assert.equal(done.halted, true);
  assert.equal(done.rax, 33);
});

test('an out-of-range index with the guard skips the call', function () {
  const snap = proof.snapshot({ program: 'vec', guard: true, index: 6, mode: 'verified', requires: 'full' });
  assert.equal(snap.proof.skipped, true);
  assert.equal(snap.proof.ok, true);
});

test('dropping the guard fails the call-site obligation with a counterexample', function () {
  const snap = proof.snapshot({ program: 'vec', guard: false, index: 6, mode: 'verified', requires: 'full' });
  assert.equal(snap.proof.ok, false);
  assert.equal(snap.code.length, 0);
  assert.equal(snap.proof.counterexample.index, 6);
  assert.match(snap.lowering.title, /refused/i);
});

test('weakening requires fails even for an in-range index', function () {
  const snap = proof.snapshot({ program: 'vec', guard: true, index: 1, mode: 'verified', requires: 'weak' });
  assert.equal(snap.proof.ok, false);
  assert.equal(snap.proof.counterexample.index, 4);
});

test('unverified Vec::at keeps a compare and panics on a bad index', function () {
  const snap = proof.snapshot({ program: 'vec', mode: 'unverified', guard: false, index: 6 });
  assert.equal(snap.proof.ok, true);
  assert.ok(snap.code.some(function (ins) { return ins.op === 'cmp_len'; }));
  assert.ok(snap.code.some(function (ins) { return ins.op === 'ud2'; }));
  const done = proof.runMachine(snap.code, snap.machine);
  assert.equal(done.panicked, true);
});

test('RingBuf::push writes the wrap slot when len < cap and the guard is on', function () {
  const snap = proof.snapshot({ program: 'ring', mode: 'verified', requires: 'full', guard: true, len: 2, head: 3, value: 17 });
  assert.equal(snap.proof.ok, true);
  assert.equal(snap.slot, 1);
  const done = proof.runMachine(snap.code, snap.machine);
  assert.equal(done.halted, true);
  assert.equal(done.mem[1], 17);
  assert.equal(done.rcx, 3);
});

test('a full ring with no guard fails requires', function () {
  const snap = proof.snapshot({ program: 'ring', mode: 'verified', requires: 'full', guard: false, len: 4, head: 0 });
  assert.equal(snap.proof.ok, false);
  assert.equal(snap.proof.counterexample.len, 4);
});

test('exprc folds (3 + 4) * 5 - 2 to 33 and the machine prints the interpreter', function () {
  const tree = proof.parseExpr('(3 + 4) * 5 - 2');
  assert.equal(proof.evalExpr(tree), 33);
  assert.equal(proof.evalExpr(proof.foldExpr(tree)), 33);
  const snap = proof.snapshot({ program: 'exprc', expr: '(3 + 4) * 5 - 2', mode: 'verified' });
  assert.equal(snap.interpreted, 33);
  assert.ok(snap.verifiedCode.length < snap.unverifiedCode.length);
  const done = proof.runMachine(snap.code, snap.machine);
  assert.equal(done.printed, '33');
  assert.equal(Number(done.printed), snap.interpreted);
});

test('exprc rejects a broken expression', function () {
  const snap = proof.snapshot({ program: 'exprc', expr: '(3 +' });
  assert.ok(snap.error);
  assert.equal(snap.proof.ok, false);
});

test('the page is static, local, and linked from the catalog', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /No compiler or theorem prover runs on a server/);
  assert.match(html, /Trusted Computing Base|trusted computing base/i);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*900px/);
  assert.match(index, /href="rattle-proof-demo\/"/);
  assert.match(readme, /\(rattle-proof-demo\/\)/);
  assert.match(workflow, /rattle-proof-demo\/proof\.test\.js/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
});
