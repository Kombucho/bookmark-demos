const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const outlook = require('./outlook.js');

test('the five chart crops keep the VGS-380 October–November percents', function () {
  const byId = {};
  outlook.FRESH.forEach(function (crop) { byId[crop.id] = crop; });
  assert.equal(byId.iceberg.shipments, 2.9);
  assert.equal(byId.iceberg.price, 9.6);
  assert.equal(byId.romaine.shipments, -17.9);
  assert.equal(byId.romaine.price, -29.0);
  assert.equal(byId.broccoli.shipments, 16.5);
  assert.equal(byId.broccoli.price, -41.0);
  assert.equal(byId.cauliflower.shipments, 0.3);
  assert.equal(byId.cauliflower.price, -22.6);
  assert.equal(byId.jalapeno.shipments, 14.0);
  assert.equal(byId.jalapeno.price, 6.4);
});

test('quadrants follow shipment and price signs', function () {
  assert.equal(outlook.quadrant(2.9, 9.6), 'Demand Surge');
  assert.equal(outlook.quadrant(16.5, -41.0), 'Supply Glut');
  assert.equal(outlook.quadrant(-17.9, -29.0), 'Demand Slump');
  assert.equal(outlook.quadrant(-8, 12), 'Tight Supply');
  assert.equal(outlook.quadrant(null, null), 'Callout');
});

test('sector cards keep the report production figures', function () {
  assert.match(outlook.SECTORS.tomatoes.lines.join(' '), /10\.0 million tons/);
  assert.match(outlook.SECTORS.potatoes.lines.join(' '), /387\.8 million cwt/);
  assert.match(outlook.SECTORS.mushrooms.lines.join(' '), /636\.2 million pounds/);
  assert.match(outlook.SECTORS.peas.lines.join(' '), /\+13 percent/);
  assert.match(outlook.SECTORS.lentils.lines.join(' '), /−23 percent/);
});

test('the what-if model scales the report baseline and labels El Niño as a model', function () {
  const base = outlook.whatIf({ crop: 'tomatoes', acreage: 1, yieldFactor: 1, elNino: 'normal' });
  assert.equal(base.reportOutput, 10.0);
  assert.equal(base.modelOutput, 10.0);
  const cut = outlook.whatIf({ crop: 'tomatoes', acreage: 0.9, yieldFactor: 1.05, elNino: 'normal' });
  assert.ok(Math.abs(cut.modelOutput - 10.0 * 0.9 * 1.05) < 1e-9);
  const wet = outlook.whatIf({ crop: 'potatoes', acreage: 1, yieldFactor: 1, elNino: 'strong' });
  assert.equal(wet.delayDays, 12);
  assert.equal(wet.pricePressure, 1.18);
  assert.match(wet.label, /Not a VGS-380 forecast/);
});

test('the page is static, local, and linked from the catalog', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /VGS-380/);
  assert.match(html, /what-if model/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*900px/);
  assert.match(index, /href="veggie-pulses-demo\/"/);
  assert.match(readme, /\(veggie-pulses-demo\/\)/);
  assert.match(workflow, /veggie-pulses-demo\/outlook\.test\.js/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
});
