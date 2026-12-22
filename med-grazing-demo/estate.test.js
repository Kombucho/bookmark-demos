const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const estate = require('./estate.js');

function runYears(state, years) {
  const steps = years * 4;
  for (let i = 0; i < steps; i++) estate.stepSeason(state);
  return state;
}

test('abandonment piles shrub and fuel while rotation keeps firebreaks shorter', function () {
  const abandoned = runYears(estate.createState({ strategy: 'abandonment', stocking: 0 }), 4);
  const rotated = runYears(estate.createState({ strategy: 'firebreak', herd: 'mixed', stocking: 0.48 }), 4);
  assert.ok(abandoned.parcels.maquis.shrub > rotated.parcels.maquis.shrub);
  assert.ok(abandoned.parcels.firebreak.fuel > rotated.parcels.firebreak.fuel);
  assert.ok(abandoned.parcels.pasture.shrub > 0.28);
});

test('sheep browse more shrub than cattle on the maquis edge', function () {
  const sheep = estate.createState({ strategy: 'continuous', herd: 'sheep', stocking: 0.55 });
  const cattle = estate.createState({ strategy: 'continuous', herd: 'cattle', stocking: 0.55 });
  for (let i = 0; i < 8; i++) {
    estate.stepSeason(sheep);
    estate.stepSeason(cattle);
  }
  assert.ok(sheep.parcels.maquis.shrub < cattle.parcels.maquis.shrub);
  assert.ok(cattle.parcels.pasture.grass <= sheep.parcels.pasture.grass + 0.08);
});

test('a summer spark crosses an abandoned estate farther than a firebreak-priority estate', function () {
  const abandoned = estate.createState({ strategy: 'abandonment', stocking: 0 });
  const kept = estate.createState({ strategy: 'firebreak', herd: 'sheep', stocking: 0.5 });
  runYears(abandoned, 5);
  runYears(kept, 5);
  while (abandoned.season !== 'Summer') estate.stepSeason(abandoned);
  while (kept.season !== 'Summer') estate.stepSeason(kept);
  const aFire = estate.runFire(abandoned);
  const kFire = estate.runFire(kept);
  assert.ok(aFire.burned > kFire.burned);
  assert.ok(aFire.burned > 8);
  assert.ok(abandoned.parcels.firebreak.fuel > kept.parcels.firebreak.fuel);
});

test('heavy continuous stocking opens soil on the pasture', function () {
  const heavy = runYears(estate.createState({ strategy: 'continuous', herd: 'cattle', stocking: 1.2 }), 3);
  const light = runYears(estate.createState({ strategy: 'rotation', herd: 'mixed', stocking: 0.4 }), 3);
  assert.ok(heavy.parcels.pasture.soil > light.parcels.pasture.soil);
});

test('the page is static, local, and linked from the catalog', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /illustrative browser model inspired by Pardini et al/);
  assert.match(html, /not measured field coefficients/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*900px/);
  assert.match(index, /href="med-grazing-demo\/"/);
  assert.match(readme, /\(med-grazing-demo\/\)/);
  assert.match(workflow, /med-grazing-demo\/estate\.test\.js/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
});
