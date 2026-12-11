const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Yosegi = require('./patch.js');

test('the bundled lists are offline words, not a feed', function () {
  assert.ok(Yosegi.ENGLISH.length >= 300);
  assert.ok(Yosegi.KANA.length >= 60);
  assert.ok(Yosegi.KANA.length < 250);
  assert.equal(new Set(Yosegi.ENGLISH).size, Yosegi.ENGLISH.length);
  assert.equal(new Set(Yosegi.KANA).size, Yosegi.KANA.length);
  Yosegi.ENGLISH.forEach(function (word) {
    assert.match(word, /^[a-z]{3,}$/);
  });
  Yosegi.KANA.forEach(function (word) {
    assert.match(word, /^[\u3041-\u3096]{2,}$/);
    assert.notEqual(word[0], 'ん');
  });
});

test('kana split into morae and a word ending in ん stops the chain', function () {
  assert.deepEqual(Yosegi.tokens('きょう', 'kana').map(function (part) { return part.text; }), ['きょ', 'う']);
  assert.deepEqual(Yosegi.tokens('がっこう', 'kana').map(function (part) { return part.text; }), ['が', 'っ', 'こ', 'う']);
  assert.deepEqual(Yosegi.tokens('しゃしん', 'kana').map(function (part) { return part.text; }), ['しゃ', 'し', 'ん']);
  assert.equal(Yosegi.headKey('きょう', 1, 'kana'), 'きょ');
  assert.equal(Yosegi.tailKey('きょう', 1, 'kana'), 'う');
  assert.equal(Yosegi.endsChain('みかん', 'kana'), true);
  assert.equal(Yosegi.endsChain('しゃしん', 'kana'), true);
  assert.equal(Yosegi.endsChain('りんご', 'kana'), false);
  assert.equal(Yosegi.endsChain('stone', 'en'), false);
  assert.equal(Yosegi.tailKey('stone', 1, 'en'), 'e');
  assert.equal(Yosegi.tailKey('stone', 2, 'en'), 'ne');
  assert.equal(Yosegi.tailKey('stone', 3, 'en'), 'one');
  assert.equal(Yosegi.headKey('nest', 2, 'en'), 'ne');
});

test('linking glyphs are the shared edge, and a break is not a stitch', function () {
  const run = Yosegi.glyphRun(['stone', 'nest'], 'en', 1, false, false, []);
  assert.equal(run.filter(function (glyph) { return glyph.ch; }).map(function (glyph) { return glyph.ch; }).join(''), 'stonenest');
  assert.equal(run[4].ch, 'e');
  assert.equal(run[4].edge, 'tail');
  assert.equal(run[5].gap, true);
  assert.equal(run[6].ch, 'n');
  assert.equal(run[6].edge, 'head');
  const opened = Yosegi.glyphRun(['stone', 'nest'], 'en', 1, false, false, [1]);
  assert.equal(opened[4].edge, '');
  assert.equal(opened[6].edge, '');
  assert.equal(opened[5].break, true);
  const loom = Yosegi.createLoom({ seed: '1', lang: 'en', nEnd: 1, minLen: 15, maxLen: 40 });
  const column = loom.next().upper;
  const glyphs = Yosegi.glyphRun(column.words, 'en', 1, column.chained, false, column.breaks);
  assert.equal(glyphs.length, column.cells);
});

test('each next word starts with the last N letters, and the two bands sum', function () {
  for (let i = 0; i < 36; i++) {
    const band = Yosegi.bandTargets(i, 0.37, 32, 60, 15);
    assert.equal(band.upper + band.lower, band.lo + band.hi);
    assert.ok(band.upper >= 15 && band.upper <= 60);
    assert.ok(band.lower >= 15 && band.lower <= 60);
  }

  function walk(lang, nEnd, seed, columns) {
    const loom = Yosegi.createLoom({ seed: seed, lang: lang, nEnd: nEnd, minLen: 15, maxLen: 42 });
    let links = 0;
    let short = 0;
    for (let i = 0; i < columns; i++) {
      const column = loom.next();
      assert.equal(column.targets.upper + column.targets.lower, column.targets.lo + column.targets.hi);
      ['upper', 'lower'].forEach(function (band) {
        const part = column[band];
        if (part.cells < part.target * 0.72) short += 1;
        const opened = new Set(part.breaks);
        part.links.forEach(function (link) {
          links += 1;
          assert.equal(Yosegi.tailKey(link.from, nEnd, lang), link.letters);
          assert.equal(Yosegi.headKey(link.to, nEnd, lang), link.letters);
          assert.equal(link.letters.length >= nEnd || lang === 'kana', true);
        });
        for (let w = 1; w < part.words.length; w++) {
          if (opened.has(w) || Yosegi.endsChain(part.words[w - 1], lang)) continue;
          assert.equal(Yosegi.tailKey(part.words[w - 1], nEnd, lang), Yosegi.headKey(part.words[w], nEnd, lang));
        }
        if (part.chained) {
          assert.equal(part.restart, false);
          assert.equal(part.head, Yosegi.headKey(part.words[0], nEnd, lang));
        }
      });
    }
    return { links: links, short: short };
  }

  const en = walk('en', 1, '20261204', 12);
  assert.equal(en.short, 0);
  assert.ok(en.links > 20);
  const en2 = walk('en', 2, '20261204', 8);
  assert.equal(en2.short, 0);
  assert.ok(en2.links > 8);
  const kana = walk('kana', 1, 'kana', 8);
  assert.equal(kana.short, 0);
  assert.ok(kana.links > 8);

  const left = Yosegi.createLoom({ seed: 'abc', lang: 'en', nEnd: 1, minLen: 15, maxLen: 40 }).next().upper.words.join(',');
  const again = Yosegi.createLoom({ seed: 'abc', lang: 'en', nEnd: 1, minLen: 15, maxLen: 40 }).next().upper.words.join(',');
  const other = Yosegi.createLoom({ seed: 'xyz', lang: 'en', nEnd: 1, minLen: 15, maxLen: 40 }).next().upper.words.join(',');
  assert.equal(left, again);
  assert.notEqual(left, other);
});

test('a missing tail breaks the column and the fitted lengths still sit in the frame', function () {
  const loom = Yosegi.createLoom({ seed: 'z9', lang: 'en', nEnd: 3, minLen: 8, maxLen: 12 });
  let broken = false;
  for (let i = 0; i < 40; i++) {
    const column = loom.next();
    if (column.upper.broken || column.lower.broken) broken = true;
  }
  assert.equal(broken, true);

  const fit = Yosegi.fitLengths(15, 60, 2, 14, 640, 28);
  assert.equal(fit.shrunk, true);
  assert.ok((fit.lo + fit.hi + fit.gap) * fit.cell <= 640 - 56 + 0.01);
  const wide = Yosegi.fitLengths(15, 60, 2, 14, 2000, 28);
  assert.equal(wide.lo, 15);
  assert.equal(wide.hi, 60);
  assert.equal(wide.gap, 2);
  assert.equal(wide.shrunk, false);
  const swapped = Yosegi.bandTargets(2, 0, 32, 60, 15);
  assert.equal(swapped.lo, 15);
  assert.equal(swapped.hi, 60);
});

test('the page stays local and credits the post', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /2128431549280555159/);
  assert.match(html, /ogrew\.github\.io\/nagori/);
  assert.match(html, /MIN_LEN/);
  assert.match(html, /MAX_LEN/);
  assert.match(html, /COL_SPACE/);
  assert.match(html, /N_END/);
  assert.match(html, /Export PNG/);
  assert.match(html, /independent/i);
  assert.match(app, /Yosegi/);
  assert.match(app, /toDataURL/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="yosegi-demo\/"/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(yosegi-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/dn0t_\/status\/2128431549280555159/);
  assert.match(workflow, /yosegi-demo\/patch\.test\.js/);
  assert.match(workflow, /yosegi-demo\/index\.html/);
  assert.match(workflow, /yosegi-demo\/patch\.js/);
});
