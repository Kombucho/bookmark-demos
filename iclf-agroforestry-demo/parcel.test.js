const assert = require('node:assert/strict');
const test = require('node:test');
const parcel = require('./parcel.js');

test('the farm is 100 hectares and four presets exist', function () {
  assert.equal(parcel.AREA_HA, 100);
  assert.equal(parcel.PRESETS.monoculture.name, 'Monoculture Crop');
  assert.equal(parcel.PRESETS.pasture.name, 'Open Pasture');
  assert.equal(parcel.PRESETS.icls.name, 'ICLS (Crop–Livestock Rotation)');
  assert.equal(parcel.PRESETS.iclf.name, 'ICLF (Crop–Livestock–Forestry)');
});

test('ICLF preset plants shade and no-till; monoculture does not', function () {
  const iclf = parcel.createState('iclf');
  const mono = parcel.createState('monoculture');
  assert.equal(iclf.shade, 24);
  assert.equal(iclf.noTill, true);
  assert.ok(iclf.stocking > 0);
  assert.equal(mono.shade, 0);
  assert.equal(mono.stocking, 0);
  assert.equal(mono.noTill, false);
});

test('shade lowers cattle THI, especially in a heatwave', function () {
  let open = parcel.createState('pasture');
  open = parcel.setControl(open, { season: 'Summer', heatwave: true, shade: 0 });
  let shaded = parcel.setControl(open, { shade: 30 });
  const hot = parcel.metrics(open);
  const cool = parcel.metrics(shaded);
  assert.ok(cool.thi < hot.thi);
  assert.ok(cool.comfortScore > hot.comfortScore);
});

test('moderate shade beats open ground on the heatwave yield factor, over-shade falls', function () {
  const mid = parcel.yieldFactor(24, true);
  const open = parcel.yieldFactor(0, true);
  const dense = parcel.yieldFactor(45, true);
  assert.ok(mid > open);
  assert.ok(dense < mid);
});

test('ICLF stores more soil carbon over 10 years than tilled monoculture', function () {
  const iclf = parcel.socSeries(parcel.createState('iclf'));
  const mono = parcel.socSeries(parcel.createState('monoculture'));
  assert.equal(iclf.length, 11);
  assert.ok(iclf[10].soc > iclf[0].soc);
  assert.ok(iclf[10].soc > mono[10].soc);
});

test('trees and no-till pull net GHG down versus open pasture at the same stocking', function () {
  let pasture = parcel.createState('pasture');
  pasture = parcel.setControl(pasture, { stocking: 1.0, shade: 0, noTill: false, heatwave: false });
  let iclf = parcel.setControl(pasture, { shade: 24, noTill: true, preset: 'iclf' });
  assert.ok(parcel.metrics(iclf).ghg < parcel.metrics(pasture).ghg);
  assert.ok(parcel.metrics(iclf).income > parcel.metrics(parcel.createState('monoculture')).income);
});

test('shade is clamped to 0–45 and stocking to 0–3', function () {
  const state = parcel.setControl(parcel.createState('iclf'), { shade: 90, stocking: 9 });
  assert.equal(state.shade, 45);
  assert.equal(state.stocking, 3);
});
