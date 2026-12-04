const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Upf = require('./check.js');

const ALL = { infant: true, medical: true, healthy: true, whole: true, single: true };

function preset(id) {
  const found = Upf.preset(id);
  assert.ok(found, id);
  return found;
}

test('commas inside parentheses stay one ingredient', function () {
  assert.deepEqual(
    Upf.splitIngredients('Enriched flour (wheat flour, niacin, iron), water, salt'),
    ['Enriched flour (wheat flour, niacin, iron)', 'water', 'salt']
  );
  const quiet = Upf.splitIngredients('Water, sugar, contains 2% or less of: salt, yeast');
  assert.ok(quiet.some(function (line) { return /salt/.test(line); }));
  assert.ok(quiet.every(function (line) { return !/contains/i.test(line); }));
  assert.deepEqual(Upf.splitIngredients('   '), []);
  assert.deepEqual(Upf.splitIngredients('Peas'), ['Peas']);
});

test('certified colors and non-nutritive sweeteners are prong (a), and exempt colors are not', function () {
  function prongs(line) {
    return Upf.matchIngredient(line).map(function (hit) { return hit.prong + ':' + hit.id; });
  }
  assert.deepEqual(prongs('Red 40'), ['a:certified-color']);
  assert.deepEqual(prongs('FD&C Yellow No. 5'), ['a:certified-color']);
  assert.ok(prongs('tartrazine').indexOf('a:certified-color') !== -1);
  assert.deepEqual(prongs('aspartame'), ['a:nns']);
  assert.deepEqual(prongs('stevia'), ['a:nns']);
  assert.deepEqual(prongs('caramel color'), ['null:exempt-color']);
  const caramel = Upf.matchIngredient('caramel color');
  assert.equal(caramel.length, 1);
  assert.equal(caramel[0].prong, null);
  assert.match(caramel[0].cfr, /part 73/);
  const salt = Upf.matchIngredient('sea salt');
  assert.equal(salt.length, 1);
  assert.equal(salt[0].prong, null);
  assert.match(salt[0].text, /does not trigger/);
  const sugar = Upf.matchIngredient('brown sugar');
  assert.equal(sugar.length, 1);
  assert.equal(sugar[0].prong, 'b');
  assert.match(sugar[0].cfr, /170\.3\(o\)\(21\)/);
  const hfcs = Upf.matchIngredient('high fructose corn syrup');
  assert.equal(hfcs.length, 1);
  assert.equal(hfcs[0].id, 'added-sugar');
});

test('exceptions rescue only prong (b), and safety ingredients are the narrow case', function () {
  const soda = preset('diet-soda');
  const diet = Upf.evaluate(soda.ingredients, {});
  assert.equal(diet.verdict, 'upf');
  assert.ok(diet.hitsA.some(function (hit) { return hit.id === 'nns'; }));
  assert.equal(Upf.evaluate(soda.ingredients, ALL).verdict, 'upf');
  assert.match(Upf.evaluate(soda.ingredients, ALL).trace.join(' '), /only to prong \(b\)/i);

  const candy = Upf.evaluate(preset('candy').ingredients, ALL);
  assert.equal(candy.verdict, 'upf');
  assert.ok(candy.hitsA.some(function (hit) { return hit.id === 'certified-color'; }));
  assert.match(candy.summary, /only to prong \(b\)/i);

  const tomatoes = preset('tomatoes').ingredients;
  assert.equal(Upf.evaluate(tomatoes, {}).verdict, 'upf');
  assert.equal(Upf.evaluate(tomatoes, { whole: true }).verdict, 'not');
  assert.equal(Upf.evaluate(tomatoes, { single: true }).verdict, 'not');
  assert.equal(Upf.evaluate(tomatoes + ', sugar', { whole: true }).verdict, 'upf');
  const saved = Upf.evaluate(tomatoes, { whole: true });
  assert.match(saved.trace.join(' '), /food safety/i);
  assert.ok(saved.hitsB.every(function (hit) { return hit.safety; }));
  assert.ok(saved.notes.some(function (hit) { return hit.id === 'not-preservative-salt'; }));

  const formula = preset('formula').ingredients;
  assert.equal(Upf.evaluate(formula, {}).verdict, 'upf');
  assert.equal(Upf.evaluate(formula, { infant: true }).verdict, 'not');
  assert.equal(Upf.evaluate(formula, { medical: true }).verdict, 'not');
  assert.equal(Upf.evaluate(formula, { healthy: true }).verdict, 'not');
  assert.equal(Upf.evaluate(formula + ', Red 40', { infant: true }).verdict, 'upf');

  const flavored = preset('flavored-yogurt').ingredients;
  assert.equal(Upf.evaluate(flavored, {}).verdict, 'upf');
  assert.equal(Upf.evaluate(flavored, { healthy: true }).verdict, 'not');
  assert.equal(Upf.evaluate(flavored, { whole: true }).verdict, 'upf');

  const bread = Upf.evaluate(preset('bread').ingredients, {});
  assert.equal(bread.verdict, 'upf');
  assert.ok(bread.hitsB.some(function (hit) { return hit.id === 'preservative'; }));
  assert.ok(bread.hitsB.some(function (hit) { return hit.id === 'emulsifier'; }));
  assert.ok(bread.notes.some(function (hit) { return hit.id === 'yeast'; }));
  assert.equal(Upf.evaluate(preset('bread').ingredients, { whole: true }).verdict, 'upf');

  assert.equal(Upf.evaluate(preset('plain-yogurt').ingredients, {}).verdict, 'not');
  assert.equal(Upf.evaluate(preset('peas').ingredients, {}).verdict, 'not');
  assert.equal(Upf.evaluate('   ', {}).verdict, 'empty');
});

test('the eight examples and the lexicon are labelled as an illustration', function () {
  assert.equal(Upf.PRESETS.length, 8);
  assert.match(Upf.NOTE, /not an FDA list/i);
  const ids = Upf.PRESETS.map(function (item) { return item.id; });
  ['diet-soda', 'plain-yogurt', 'flavored-yogurt', 'bread', 'tomatoes', 'candy', 'formula', 'peas'].forEach(function (id) {
    assert.ok(ids.indexOf(id) !== -1);
    assert.ok(Upf.preset(id).ingredients.length > 3);
  });
  const tomatoes = Upf.preset('tomatoes');
  assert.equal(tomatoes.exceptions.whole, true);
  assert.equal(Upf.preset('formula').exceptions.infant, true);
  assert.equal(Upf.preset('peas').exceptions.single, true);
  assert.equal(Upf.preset('diet-soda').exceptions.infant, false);
});

test('the page stays local and names the draft', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /unofficial/i);
  assert.match(html, /not legal or health advice/i);
  assert.match(html, /illustrative/i);
  assert.match(html, /2128592824173990061/);
  assert.match(html, /hhs-and-usda-propose-research-definition-of-ultraprocessed-food/);
  assert.match(html, /4 January 2027/);
  assert.match(html, /2 December 2026/);
  assert.match(html, /21 CFR part 74/);
  assert.match(html, /21 CFR 170\.3\(o\)\(19\)/);
  assert.match(html, /21 CFR 101\.22\(a\)\(5\)/);
  assert.match(html, /21 CFR 101\.65/);
  assert.match(html, /201\(gg\)/);
  assert.match(html, /Diet soda/);
  assert.match(html, /Frozen peas/);
  assert.match(html, /Infant formula/);
  assert.match(app, /Upf\.evaluate/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(css, /#14213d|#f3efe4|#f4efe4|#f6f1e7/);
  assert.match(index, /href="upf-check-demo\/"/);
  assert.match(readme, /\(upf-check-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/HHSGov\/status\/2128592824173990061/);
  assert.match(workflow, /upf-check-demo\/check\.test\.js/);
  assert.match(workflow, /upf-check-demo\/index\.html/);
  assert.match(workflow, /upf-check-demo\/check\.js/);
});
