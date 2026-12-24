const assert = require('node:assert/strict');
const test = require('node:test');
const engine = require('./engine.js');

function finish(opts) {
  const state = engine.createState(opts);
  engine.runAll(state);
  return engine.picture(state);
}

test('essay figures stay on the essay', function () {
  const e = engine.ESSAY;
  assert.equal(e.tasks, 15);
  assert.equal(e.sessions, 800);
  assert.equal(e.events, 48105);
  assert.equal(e.tokens, '~46.5M');
  assert.equal(e.trialsPerArm, 45);
  assert.equal(e.runs, 3);
  assert.equal(e.hydrogenVanilla, 55.6);
  assert.equal(e.hydrogenRlm, 64.4);
  assert.equal(e.hydrogenGain, 8.9);
  assert.equal(e.hydrogenVanillaCost, 0.80);
  assert.equal(e.hydrogenRlmCost, 0.81);
  assert.equal(e.opusVanilla, 55.6);
  assert.equal(e.opusRlm, 71.1);
  assert.equal(e.opusGain, 15.6);
  assert.equal(e.opusVanillaCost, 7.71);
  assert.equal(e.neonGain, 6.7);
  assert.equal(e.medianRootTokens, '37.3K');
  assert.equal(e.medianStateTokens, '327K');
  assert.equal(e.neonStateMax, '8.9M');
  assert.equal(e.medianSubcalls, 23);
  assert.equal(e.fewerRoot, '20–40%');
});

test('style wrap-up is buried off the nacre topic', function () {
  const events = engine.styleLog();
  const wrap = events.find(function (row) { return row.text === engine.WRAPUP; });
  assert.ok(wrap);
  assert.equal(wrap.topic, 'harbor-cli');
  assert.equal(/nacre|compose/.test(wrap.text), false);
  const topicHits = engine.keywordSearch(events, 'nacre compose public API', 24);
  assert.equal(topicHits.some(function (row) { return row.id === wrap.id; }), false);
  const styleHits = engine.vecSearch(events, engine.STYLE_QUERY, 8);
  assert.equal(styleHits.some(function (row) { return row.id === wrap.id; }), true);
});

test('vanilla topic-only misses the style convention', function () {
  const pic = finish({ mode: 'vanilla', strategy: 'topic', scenario: 'style' });
  assert.equal(pic.verifier, 0);
  assert.equal(pic.extracted.rules.length, 0);
});

test('RLM style-vector with off-context state transfers the convention', function () {
  const pic = finish({ mode: 'rlm', strategy: 'style', staging: true, batchSize: 4 });
  assert.equal(pic.verifier, 1);
  assert.ok(pic.extracted.rules.indexOf(engine.RULE_EXAMPLE) !== -1);
  assert.ok(pic.extracted.rules.indexOf(engine.RULE_CHANGELOG) !== -1);
  assert.ok(pic.root.tokens < engine.ROOT_CAP);
  assert.equal(pic.root.overflow, false);
});

test('RLM style-vector that dumps raw rows overflows and fails', function () {
  const pic = finish({ mode: 'rlm', strategy: 'style', staging: false, batchSize: 4 });
  assert.equal(pic.root.overflow, true);
  assert.equal(pic.verifier, 0);
});

test('vanilla style dump fills the root window and misses transfer', function () {
  const pic = finish({ mode: 'vanilla', strategy: 'style' });
  assert.equal(pic.root.overflow, true);
  assert.equal(pic.verifier, 0);
});

test('half to even and half up disagree on 10.5', function () {
  assert.equal(engine.roundHalfEven(10.5), 10);
  assert.equal(engine.roundHalfUp(10.5), 11);
});

test('vanilla contrast queries miss the rounding rule', function () {
  const pic = finish({ mode: 'vanilla', strategy: 'contrast' });
  assert.equal(pic.verifier, 0);
  assert.equal(pic.current.printed, 11);
});

test('RLM pos-vs-neg contrast extracts half-to-even', function () {
  const pic = finish({ mode: 'rlm', strategy: 'contrast', staging: true });
  assert.equal(pic.verifier, 1);
  assert.equal(pic.extracted.rule, engine.RULE_ROUND);
  assert.equal(pic.current.printed, 10);
});

test('RLM contrast without staging dumps raw rows and fails', function () {
  const pic = finish({ mode: 'rlm', strategy: 'contrast', staging: false });
  assert.equal(pic.root.overflow, true);
  assert.equal(pic.verifier, 0);
});

test('RLM topic-only still misses both hidden checks', function () {
  const style = finish({ mode: 'rlm', strategy: 'topic', scenario: 'style', staging: true });
  const contrast = finish({ mode: 'rlm', strategy: 'topic', scenario: 'contrast', staging: true });
  assert.equal(style.verifier, 0);
  assert.equal(contrast.verifier, 0);
});

test('batch size changes how many infer lanes the style program uses', function () {
  const small = engine.createState({ mode: 'rlm', strategy: 'style', staging: true, batchSize: 2 });
  const large = engine.createState({ mode: 'rlm', strategy: 'style', staging: true, batchSize: 8 });
  const smallBatches = small.steps.filter(function (s) { return /infer\.run batch/.test(s.title); }).length;
  const largeBatches = large.steps.filter(function (s) { return /infer\.run batch/.test(s.title); }).length;
  assert.ok(smallBatches > largeBatches);
});

test('step walks the plan and runAll finishes it', function () {
  const state = engine.createState({ mode: 'rlm', strategy: 'style', staging: true });
  assert.equal(engine.picture(state).index, -1);
  engine.step(state);
  assert.equal(engine.picture(state).index, 0);
  engine.runAll(state);
  assert.equal(engine.picture(state).done, true);
  assert.equal(engine.picture(state).verifier, 1);
});
