const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const catalog = require('./catalog-count');

test('the spelled count follows the number of demo cards', function () {
  assert.equal(catalog.spell(0), 'zero');
  assert.equal(catalog.spell(8), 'eight');
  assert.equal(catalog.spell(17), 'seventeen');
  assert.equal(catalog.spell(20), 'twenty');
  assert.equal(catalog.spell(98), 'ninety-eight');
  assert.equal(catalog.catalogLabel(98), 'Ninety-eight');
  assert.equal(catalog.spell(100), 'one hundred');
  assert.equal(catalog.catalogLabel(100), 'One hundred');
  assert.equal(catalog.spell(101), 'one hundred one');
  assert.equal(catalog.spell(102), 'one hundred two');
  assert.equal(catalog.catalogLabel(102), 'One hundred two');
  assert.equal(catalog.spell(103), 'one hundred three');
  assert.equal(catalog.catalogLabel(103), 'One hundred three');
  assert.equal(catalog.spell(104), 'one hundred four');
  assert.equal(catalog.spell(105), 'one hundred five');
  assert.equal(catalog.catalogLabel(105), 'One hundred five');
  assert.equal(catalog.spell(106), 'one hundred six');
  assert.equal(catalog.spell(107), 'one hundred seven');
  assert.equal(catalog.catalogLabel(107), 'One hundred seven');
  assert.equal(catalog.spell(108), 'one hundred eight');
  assert.equal(catalog.spell(109), 'one hundred nine');
  assert.equal(catalog.catalogLabel(109), 'One hundred nine');
  assert.equal(catalog.spell(110), 'one hundred ten');
  assert.equal(catalog.spell(111), 'one hundred eleven');
  assert.equal(catalog.catalogLabel(111), 'One hundred eleven');
  assert.throws(function () { catalog.spell(200); }, RangeError);

  const index = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8');
  catalog.assertCatalogCount(assert, index, readme);
});
