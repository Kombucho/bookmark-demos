const assert = require('node:assert/strict');
const test = require('node:test');
const style = require('./style.js');

test('opinionated rules have an opposite, and truisms collapse nothing', function () {
  const sharp = style.RULES.filter(function (rule) { return !rule.bland; });
  const bland = style.RULES.filter(function (rule) { return rule.bland; });
  assert.equal(sharp.length, 6);
  assert.equal(bland.length, 3);
  sharp.forEach(function (rule) { assert.ok(rule.opposite.length > 10); });
  bland.forEach(function (rule) { assert.equal(rule.opposite, ''); });
  assert.deepEqual(bland.map(function (rule) { return rule.text; }), [
    'Make it great.',
    'Be user-friendly.',
    'Focus on quality.',
  ]);
});

test('the year collapses under opinionated rules and not under truisms', function () {
  const deck = style.yearDeck();
  assert.equal(deck.length, 12);
  const on = style.defaultToggles();
  const full = style.preview(deck, on);
  assert.equal(full.total, 12);
  assert.equal(full.collapsed, 11);
  assert.equal(full.forks, 2);
  assert.equal(full.breaks, 11);

  const off = style.preview(deck, style.toggles([]));
  assert.equal(off.collapsed, 0);
  assert.equal(off.forks, 24);
  assert.equal(off.breaks, 0);

  const blandOn = style.toggles(['great', 'friendly', 'quality']);
  const bland = style.preview(deck, blandOn);
  assert.equal(bland.collapsed, off.collapsed);
  assert.equal(bland.forks, off.forks);

  const withTruisms = style.defaultToggles();
  withTruisms.great = true;
  withTruisms.friendly = true;
  withTruisms.quality = true;
  const diluted = style.preview(deck, withTruisms);
  assert.equal(diluted.collapsed, full.collapsed);
  assert.equal(diluted.forks, full.forks);

  const plain = style.disagreeability(on);
  const weak = style.disagreeability(withTruisms);
  assert.equal(plain.score, 1);
  assert.equal(weak.score, 6 / 9);
  assert.equal(style.disagreeability(blandOn).score, 0);
  assert.equal(style.disagreeability(style.toggles([])).score, 0);
});

test('a single rule collapses only the decisions it can see', function () {
  const deck = style.yearDeck();
  const dates = style.toggles(['dates']);
  const january = style.classify(deck[0], dates);
  const tags = style.classify(deck[2], dates);
  assert.equal(january.collapsed, true);
  assert.deepEqual(january.broken, ['dates']);
  assert.equal(tags.collapsed, false);
  assert.equal(tags.forks, 2);
  assert.deepEqual(tags.broken, []);

  const onlyTags = style.toggles(['tags']);
  assert.equal(style.classify(deck[0], onlyTags).collapsed, false);
  assert.equal(style.classify(deck[2], onlyTags).collapsed, true);
  assert.equal(style.classify(deck[2], onlyTags).canonical.text, '#people');

  const april = style.classify(deck[3], style.defaultToggles());
  assert.equal(april.collapsed, false);
  assert.equal(april.forks, 2);
  assert.deepEqual(april.broken, []);
});

test('enforce rewrites, an exception is not drift, and stepping past a break is', function () {
  const session = style.startSession(style.yearDeck());
  const drifted = style.resolve(session, 'step', style.defaultToggles());
  assert.equal(drifted.outcome, 'drift');
  assert.equal(session.drift, 1);
  assert.equal(session.exceptions, 0);
  assert.equal(session.collapsed, 1);
  assert.equal(session.conforming, 0);

  const kept = style.resolve(session, 'exception', style.defaultToggles());
  assert.equal(kept.outcome, 'exception');
  assert.equal(session.drift, 1);
  assert.equal(session.exceptions, 1);
  assert.equal(kept.text, 'Feb 14, 2026');

  const fixed = style.resolve(session, 'enforce', style.defaultToggles());
  assert.equal(fixed.outcome, 'enforced');
  assert.equal(fixed.text, '#people');
  assert.equal(session.enforced, 1);
  assert.equal(session.drift, 1);

  const rest = style.finish(session, style.defaultToggles());
  assert.equal(session.index, 12);
  assert.equal(session.drift, 1);
  assert.equal(session.exceptions, 1);
  assert.ok(rest.length === 9);
  assert.equal(style.counts(session).consistency, session.conforming / 12);
  assert.ok(style.counts(session).consistency < 1);
});

test('a clean finish has no drift, and a custom draft rewrites onto the rules', function () {
  const clean = style.startSession(style.yearDeck());
  style.finish(clean, style.defaultToggles());
  assert.equal(clean.drift, 0);
  assert.equal(clean.exceptions, 0);
  assert.equal(clean.processed, 12);
  assert.equal(style.counts(clean).consistency, 1);

  const samples = [
    ['January 5 sync.docx', 'filename', '2026-01-05-sync.md'],
    ['#person', 'tag', '#people'],
    ['meeting/', 'folder', 'meetings/'],
    ['Notion: July 1 note', 'storage', 'vault/2026-07-01-note.md'],
    ['Notes, tasks, and chat', 'tool', 'Notes'],
    ['Logo on a purple field', 'card', 'Ink only, no mark.'],
    ['next week', 'date', '2026-12-16'],
    ['14/02/2026', 'date', '2026-02-14'],
  ];
  samples.forEach(function (sample) {
    const item = style.customItem(sample[0], sample[1], 1);
    assert.equal(item.options[1].text, sample[2]);
    assert.deepEqual(item.options[1].breaks, []);
    assert.ok(item.options[0].breaks.length > 0);
    const again = style.inspect(style.rewrite(sample[2], sample[1]), sample[1]);
    assert.deepEqual(again, []);
  });

  const draft = style.longDraft();
  assert.equal(style.wordsOf(draft), 520);
  assert.deepEqual(style.inspect(draft, 'essay'), ['essays']);
  const cut = style.rewrite(draft, 'essay');
  assert.equal(style.wordsOf(cut), 500);
  assert.deepEqual(style.inspect(cut, 'essay'), []);

  const session = style.startSession(style.yearDeck());
  const injected = style.inject(session, '#person', 'tag');
  assert.equal(session.deck[0].id, injected.id);
  const spans = style.violationSpans('#person', ['tags'], 'tag');
  assert.equal(spans.length, 1);
  assert.equal(spans[0].rule, 'tags');
  assert.equal('#person'.slice(spans[0].start, spans[0].end), '#person');

  const fileSpans = style.violationSpans('January 5 sync.docx', ['dates', 'plaintext'], 'filename');
  assert.ok(fileSpans.length >= 2);
});
