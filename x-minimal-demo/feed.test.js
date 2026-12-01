const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const feed = require('./feed.js');

test('the slider turns the rules on in order and a gap is a custom mix', function () {
  const off = feed.rulesFromLevel(0);
  assert.deepEqual(Object.keys(off).filter(function (id) { return off[id]; }), []);
  assert.equal(feed.levelFromRules(off), 0);
  const mid = feed.rulesFromLevel(2);
  assert.equal(mid.quiet, true);
  assert.equal(mid.column, true);
  assert.equal(mid.words, false);
  assert.equal(feed.levelFromRules(mid), 2);
  const on = feed.rulesFromLevel(5);
  feed.RULES.forEach(function (rule) { assert.equal(on[rule.id], true); });
  assert.equal(feed.levelFromRules(on), 5);
  const custom = Object.assign({}, off, { font: true });
  assert.equal(feed.levelFromRules(custom), -1);
});

test('X–Minimal drops chrome elements and chrome pixels against the same posts', function () {
  const messy = feed.preview(feed.rulesFromLevel(0));
  const clean = feed.preview(feed.rulesFromLevel(5));
  assert.ok(messy.chromeCount > clean.chromeCount);
  assert.ok(messy.chromePx > clean.chromePx);
  assert.ok(clean.contentShare > messy.contentShare);
  assert.ok(clean.contentCount >= 4);
  const quiet = feed.preview(Object.assign(feed.rulesFromLevel(0), { quiet: true }));
  assert.ok(quiet.chromePx < messy.chromePx);
  assert.equal(feed.visiblePosts('home', feed.rulesFromLevel(0)).some(function (post) { return post.promoted; }), true);
  assert.equal(feed.visiblePosts('home', feed.rulesFromLevel(5)).some(function (post) { return post.promoted; }), false);
});

test('the palette filters places and fictional posts', function () {
  const all = feed.filterPalette('', feed.PLACES, feed.POSTS);
  assert.equal(all.places.length, feed.PLACES.length);
  assert.equal(all.posts.length, feed.POSTS.length);
  const home = feed.filterPalette('home', feed.PLACES, feed.POSTS);
  assert.deepEqual(home.places.map(function (place) { return place.id; }), ['home']);
  const moth = feed.filterPalette('@moth', feed.PLACES, feed.POSTS);
  assert.equal(moth.posts.length, 1);
  assert.equal(moth.posts[0].handle, '@mothglass');
  assert.equal(moth.places.length, 0);
  const none = feed.filterPalette('zzzz-no-such', feed.PLACES, feed.POSTS);
  assert.equal(none.places.length, 0);
  assert.equal(none.posts.length, 0);
  const crates = feed.filterPalette('crates', feed.PLACES, feed.POSTS);
  assert.ok(crates.posts.some(function (post) { return post.id === 'crates'; }));
  feed.POSTS.forEach(function (post) {
    assert.match(post.handle, /^@[a-z]+$/);
    assert.equal(post.promoted === true, post.id === 'lantern');
  });
  assert.match(feed.actionLine(feed.POSTS[0]), /reply 4 · repost 1 · like 18/);
});

test('the index links this demo', function () {
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.match(index, /href="x-minimal-demo\/"/);
});
