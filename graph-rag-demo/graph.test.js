const test = require('node:test');
const assert = require('node:assert/strict');
const nodeFs = require('node:fs');
const path = require('node:path');
const g = require('./graph.js');

test('rule extraction finds the hops and leaves the chapel bell unlinked', () => {
  const extracted = g.extract(g.DOCS);
  function has(from, label, to) {
    return extracted.relations.some(function (rel) {
      return rel.from === from && rel.label === label && rel.to === to;
    });
  }
  assert.equal(has('kestrel', 'signals', 'harbor-bell'), true);
  assert.equal(has('harbor-bell', 'cast from', 'tide-brass'), true);
  assert.equal(has('marrow', 'cast', 'harbor-bell'), true);
  assert.equal(has('ivo', 'smelts', 'tide-brass'), true);
  assert.equal(has('map-room', 'dyed with', 'lantern'), true);
  assert.equal(has('glasshouse', 'grows', 'lantern'), true);
  assert.equal(has('nia', 'tends', 'glasshouse'), true);
  assert.equal(has('kestrel', 'pays', 'lumen'), true);
  assert.equal(extracted.relations.some(function (rel) { return rel.docId === 'chapel' && rel.from !== rel.to; }), false);
  assert.ok(extracted.mentions.some(function (m) { return m.entityId === 'chapel-bell' && m.docId === 'chapel'; }));
  assert.equal(g.DOCS.length, 8);
});

test('label propagation settles on two clusters and an unlinked bell', () => {
  const extracted = g.extract(g.DOCS);
  const propagated = g.labelPropagation(extracted.nodes, extracted.relations);
  assert.ok(propagated.steps.length >= 2);
  assert.notDeepEqual(propagated.steps[0].labels, propagated.steps[propagated.steps.length - 1].labels);
  const communities = g.communitiesFrom(propagated.labels);
  const byTitle = {};
  communities.forEach(function (community) { byTitle[community.title] = community.members.slice().sort(); });
  assert.deepEqual(byTitle['Harbor watch'], [
    'ada', 'harbor-bell', 'ivo', 'kelp-ash', 'kestrel', 'marrow', 'plover', 'tide-brass'
  ]);
  assert.deepEqual(byTitle['Dye loft'], ['glasshouse', 'lantern', 'lumen', 'map-room', 'nia']);
  assert.deepEqual(byTitle['Unlinked bell'], ['chapel-bell']);
  const harbor = communities.filter(function (c) { return c.title === 'Harbor watch'; })[0];
  assert.match(g.summarize(harbor, extracted.relations), /Ivo Pell smelts tide-brass/);
});

test('vector top-2 misses a hop that the graph chain contains', () => {
  const alloy = g.ask('alloy', 2);
  assert.equal(alloy.answer.graph.reached, true);
  assert.equal(alloy.answer.graph.hops.length, 3);
  assert.equal(alloy.answer.vector.reached, false);
  const hitIds = alloy.search.hits.map(function (hit) { return hit.docId; });
  assert.equal(hitIds.length, 2);
  assert.ok(hitIds.indexOf('bell-ledger') < 0);
  assert.match(alloy.answer.vector.text, /Customs loft slip/);
  assert.match(alloy.answer.graph.text, /tide-brass/);
  assert.match(alloy.answer.graph.text, /Ivo Pell/);

  const dye = g.ask('dye', 2);
  assert.equal(dye.answer.graph.reached, true);
  assert.equal(dye.answer.graph.hops.length, 3);
  assert.equal(dye.answer.vector.reached, false);
  assert.equal(dye.search.hits.length, 2);
});

test('a local question is in one note, and a global question has no cosine', () => {
  const local = g.ask('local', 2);
  assert.equal(local.answer.vector.reached, true);
  assert.equal(local.answer.graph.reached, true);
  assert.equal(local.search.hits[0].docId, 'foundry-card');
  assert.match(local.answer.vector.text, /Ivo Pell smelts tide-brass/);

  const global = g.ask('global', 2);
  assert.equal(global.search.hits.length, 0);
  assert.equal(global.answer.vector.reached, false);
  assert.match(global.answer.vector.text, /Cosine is zero/);
  assert.equal(global.answer.graph.reached, true);
  assert.match(global.answer.graph.text, /Harbor watch/);
  assert.match(global.answer.graph.text, /Dye loft/);
  assert.match(global.answer.graph.text, /Kestrel —pays→ Lumen Co-op/);
  assert.equal(global.answer.graph.summaries.length, 3);
});

test('the page stays local and credits the post', () => {
  const html = nodeFs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = nodeFs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = nodeFs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = nodeFs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = nodeFs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = nodeFs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /2129393222158000367/);
  assert.match(html, /github\.com\/microsoft\/graphrag/);
  assert.match(html, /toy imitation/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="graph-rag-demo\/"/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(graph-rag-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/EthanLinAI\/status\/2129393222158000367/);
  assert.match(workflow, /graph-rag-demo\/graph\.test\.js/);
  assert.match(workflow, /graph-rag-demo\/index\.html/);
  assert.match(workflow, /graph-rag-demo\/graph\.js/);
});
