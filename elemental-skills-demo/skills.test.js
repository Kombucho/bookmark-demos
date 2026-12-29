const assert = require('node:assert/strict');
const test = require('node:test');
const skills = require('./skills.js');

test('the same state and ask always produce the same decision', function () {
  const state = skills.fullState();
  const ask = skills.streamAsks()[0];
  const a = skills.decide(ask, state);
  const b = skills.decide(ask, state);
  assert.deepEqual(a, b);
});

test('a thin starter skill set escalates most of the training stream', function () {
  const thin = skills.runStream(skills.defaultState());
  const full = skills.runStream(skills.fullState());
  assert.ok(thin.escalationRate > 0.5, 'thin escalation ' + thin.escalationRate);
  assert.ok(full.escalationRate < thin.escalationRate, 'full ' + full.escalationRate + ' thin ' + thin.escalationRate);
  assert.ok(full.autoAgreementRate > thin.autoAgreementRate);
  assert.ok(full.autonomy > thin.autonomy);
});

test('full skills decide the pulsing banner from the quiet-read principle', function () {
  const ask = skills.streamAsks().find(function (row) { return row.id === 'pulse-banner'; });
  const decision = skills.decide(ask, skills.fullState());
  assert.equal(decision.choice, 'skip');
  assert.equal(decision.escalate, false);
  assert.equal(decision.autoAgreed, true);
  assert.ok(decision.drivers.some(function (d) { return d.id === 'quiet-read'; }));
});

test('turning principles off lets surface appeal ship the banner', function () {
  const ask = skills.streamAsks().find(function (row) { return row.id === 'pulse-banner'; });
  const state = skills.fullState();
  state.principlesOn = false;
  const decision = skills.decide(ask, state);
  assert.equal(decision.choice, 'ship');
  assert.equal(decision.autoAgreed, false);
});

test('turning goals off escalates a tradeoff the goals would have ranked', function () {
  const ask = skills.streamAsks().find(function (row) { return row.id === 'rich-preview'; });
  const withGoals = skills.decide(ask, skills.fullState());
  assert.equal(withGoals.choice, 'skip');
  assert.equal(withGoals.escalate, false);
  const state = skills.fullState();
  state.goalsOn = false;
  const without = skills.decide(ask, state);
  assert.equal(without.escalate, true);
  assert.ok(without.reasons.some(function (line) { return /tradeoff cannot be ranked/.test(line); }));
});

test('turning research off ships the instant-search claim the fixture would have caught', function () {
  const ask = skills.streamAsks().find(function (row) { return row.id === 'instant-claim'; });
  const checked = skills.decide(ask, skills.fullState());
  assert.equal(checked.choice, 'skip');
  assert.ok(checked.experiments.length > 0);
  const state = skills.fullState();
  state.researchOn = false;
  const blind = skills.decide(ask, state);
  assert.equal(blind.escalate, false);
  assert.equal(blind.choice, 'ship');
  assert.equal(blind.confidentWrong, true);
  assert.equal(blind.experiments.length, 0);
});

test('research reports claimed versus measured open time on the preview tradeoff', function () {
  const ask = skills.streamAsks().find(function (row) { return row.id === 'rich-preview'; });
  const ship = ask.options.find(function (o) { return o.id === 'ship'; });
  const experiment = skills.runExperiment(ask, ship);
  assert.ok(experiment.evidence.some(function (line) { return /160ms/.test(line) && /260ms/.test(line); }));
});

test('held-out eval with full skills agrees more than the thin starter', function () {
  const thin = skills.runEval(skills.defaultState());
  const full = skills.runEval(skills.fullState());
  assert.equal(full.total, 8);
  assert.ok(full.autoAgreementRate >= 0.75, 'full eval auto agreement ' + full.autoAgreementRate);
  assert.ok(full.escalationRate < thin.escalationRate);
});

test('fleshOut adds one missing principle and one missing goal', function () {
  const next = skills.fleshOut(skills.defaultState());
  assert.equal(next.principles.length, 2);
  assert.equal(next.goals.length, 1);
  assert.equal(next.principles[1].bankId, 'quiet-read');
  assert.equal(next.goals[0].id, 'g-open');
});

test('full skills on the training stream stay mostly autonomous and in agreement', function () {
  const full = skills.runStream(skills.fullState());
  assert.equal(full.total, 12);
  assert.ok(full.escalationRate <= 0.25, 'escalation ' + full.escalationRate);
  assert.ok(full.autoAgreementRate >= 0.8, 'auto agreement ' + full.autoAgreementRate);
});
