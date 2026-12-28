const assert = require('node:assert/strict');
const test = require('node:test');
const audit = require('./audit.js');

test('GRIM rejects 3.45 at N=14 and accepts it at N=11', function () {
  const bad = audit.grim('3.45', 14, 1);
  assert.equal(bad.status, 'GRANULARITY_MISMATCH');
  assert.equal(bad.nearestLowerSum, 48);
  assert.equal(bad.nearestUpperSum, 49);
  assert.equal(Number(bad.nearestLowerMean.toFixed(2)), 3.43);
  assert.equal(Number(bad.nearestUpperMean.toFixed(2)), 3.5);
  const ok = audit.grim('3.45', 11, 1);
  assert.equal(ok.status, 'CONSISTENT');
  assert.deepEqual(ok.halfUp, [38, 38]);
});

test('GRIM is uninformative when N × k is not below 10^d', function () {
  const row = audit.grim('3.42', 120, 1);
  assert.equal(row.informative, false);
  assert.equal(row.status, 'GRIM_UNINFORMATIVE');
});

test('GRIM accepts an exact two-decimal mean', function () {
  const row = audit.grim('3.40', 20, 1);
  assert.equal(row.status, 'CONSISTENT');
  assert.deepEqual(row.halfUp, [68, 68]);
});

test('GRIMMER accepts the control SD and flags an unreachable SD', function () {
  const ok = audit.grimmer('3.40', '0.82', 20, { min: 1, max: 5 });
  assert.equal(ok.status, 'CONSISTENT');
  const bad = audit.grimmer('3.45', '0.80', 11, { min: 1, max: 5 });
  assert.equal(bad.status, 'GRANULARITY_MISMATCH');
});

test('stat-verify matches a consistent t and flags the planted F mismatch', function () {
  const t = audit.verifyStat({ kind: 't', stat: '2.14', df1: '26', df2: '', p: '0.042' });
  assert.equal(t.status, 'CONSISTENT');
  assert.ok(Math.abs(t.pPoint - 0.0419) < 0.001);
  const f = audit.verifyStat({ kind: 'f', stat: '1.18', df1: '2', df2: '42', p: '0.001' });
  assert.equal(f.status, 'STAT_P_MISMATCH');
  assert.ok(f.pPoint > 0.3);
  const chi = audit.verifyStat({ kind: 'chi2', stat: '7.81', df1: '3', df2: '', p: '0.050' });
  assert.equal(chi.status, 'CONSISTENT');
});

test('the default fictional sheet lights duplicates, text numbers, errors, and a stale mean', function () {
  const sheet = audit.scanSheet(audit.defaultManuscript().sheet);
  const kinds = sheet.flags.map(function (f) { return f.kind; });
  assert.ok(kinds.indexOf('duplicate-row') >= 0);
  assert.ok(kinds.indexOf('duplicate-block') >= 0);
  assert.ok(kinds.indexOf('text-number') >= 0);
  assert.ok(kinds.indexOf('error-token') >= 0);
  assert.ok(kinds.indexOf('stale-formula') >= 0);
  assert.equal(kinds.filter(function (k) { return k === 'text-number'; }).length, 1);
});

test('editing the nap mean to a reachable value can clear that GRIM flag', function () {
  const ms = audit.cloneManuscript(audit.defaultManuscript());
  const before = audit.audit(ms);
  assert.equal(before.receipt, 'PREFLIGHT_DISCREPANCY_FOUND');
  ms.summaries[1].mean = '3.43';
  const after = audit.audit(ms);
  const nap = after.grimRows[1];
  assert.equal(nap.grim.status, 'CONSISTENT');
});
