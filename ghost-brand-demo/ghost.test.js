const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Ghost = require("./ghost.js");

test("gather lists the whole menu and does not rank or select checks", function () {
  const menu = Ghost.gather("payment failed email");
  const files = Ghost.files();
  assert.equal(files.length, 13);
  assert.equal(files[0].id, "manifest");
  assert.match(files[0].body, /makes no model calls/);
  assert.deepEqual(menu.map(function (row) { return row.id; }), files.filter(function (file) { return file.kind !== "manifest"; }).map(function (file) { return file.id; }));
  menu.forEach(function (row) {
    assert.equal(Object.prototype.hasOwnProperty.call(row, "rank"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(row, "score"), false);
    assert.match(row.reason, /\S/);
  });
  assert.equal(menu[0].id, "brand");
  assert.equal(menu[0].selected, true);
  assert.match(menu[0].reason, /every task/);
  const checks = menu.filter(function (row) { return row.kind === "check"; });
  assert.equal(checks.length, 4);
  checks.forEach(function (row) {
    assert.equal(row.selected, false);
    assert.match(row.reason, /does not rank/);
  });
  const pay = menu.find(function (row) { return row.id === "pay"; });
  const price = menu.find(function (row) { return row.id === "price"; });
  const empty = menu.find(function (row) { return row.id === "empty"; });
  assert.equal(pay.selected, true);
  assert.match(pay.reason, /payment-recovery\.md/);
  assert.equal(price.selected, false);
  assert.equal(empty.selected, false);
  assert.ok(menu.findIndex(function (row) { return row.id === "glossary"; }) < menu.findIndex(function (row) { return row.selected && row.kind === "situation"; }));
});

test("preset tasks select one situation, and a logo does not", function () {
  assert.equal(Ghost.matchTask("pricing card").id, "pricing");
  assert.equal(Ghost.matchTask("payment failed email").id, "payment");
  assert.equal(Ghost.matchTask("empty state for inbox").id, "empty");
  assert.equal(Ghost.matchTask("logo sketch").id, "note");
  assert.equal(Ghost.matchTask("").id, "note");

  const pricing = Ghost.agentIds("pricing card");
  assert.ok(pricing.indexOf("price") !== -1);
  assert.ok(pricing.indexOf("pay") === -1);
  assert.ok(pricing.indexOf("brand") !== -1);
  assert.ok(pricing.indexOf("tokens") !== -1);
  assert.ok(pricing.indexOf("examples") !== -1);
  assert.ok(pricing.indexOf("check-voice") === -1);

  const logo = Ghost.gather("logo sketch");
  assert.deepEqual(logo.filter(function (row) { return row.selected; }).map(function (row) { return row.id; }), ["brand", "voice"]);
  const blank = Ghost.gather("   ");
  assert.deepEqual(blank.filter(function (row) { return row.selected; }).map(function (row) { return row.id; }), ["brand"]);
});

test("a full pull restyles the letter and an untick fails the matching check", function () {
  const full = Ghost.render("payment failed email");
  assert.equal(full.simulated, true);
  assert.match(full.without.title, /Oops!/);
  assert.equal(full.without.style.accent, "#2563eb");
  assert.equal(full.without.style.radius, 16);
  assert.equal(full.withGhost.title, "Postage didn't clear");
  assert.match(full.withGhost.body, /The letter is held until the card is updated/);
  assert.match(full.withGhost.body, /March folio/);
  assert.equal(full.withGhost.style.accent, "#2f5d50");
  assert.equal(full.withGhost.style.radius, 2);
  assert.equal(full.withGhost.style.paper, "#f4efe6");
  assert.equal(full.withGhost.signoff, "— The Marlowe desk");
  full.checks.forEach(function (check) { assert.equal(check.pass, true, check.detail); });

  const noVoice = Ghost.render("payment failed email", full.pulled.filter(function (id) { return id !== "voice"; }));
  assert.match(noVoice.withGhost.title, /Oops!/);
  const voice = noVoice.checks.find(function (check) { return check.id === "check-voice"; });
  assert.equal(voice.pass, false);

  const noGlossary = Ghost.render("payment failed email", full.pulled.filter(function (id) { return id !== "glossary"; }));
  assert.doesNotMatch(noGlossary.withGhost.price + noGlossary.withGhost.title + noGlossary.withGhost.body, /\bpostage\b/i);
  assert.equal(noGlossary.checks.find(function (check) { return check.id === "check-glossary"; }).pass, false);

  const noTokens = Ghost.render("payment failed email", full.pulled.filter(function (id) { return id !== "tokens"; }));
  assert.equal(noTokens.withGhost.style.radius, 16);
  assert.equal(noTokens.withGhost.style.accent, "#2563eb");
  assert.equal(noTokens.checks.find(function (check) { return check.id === "check-tokens"; }).pass, false);

  const noSituation = Ghost.render("payment failed email", full.pulled.filter(function (id) { return id !== "pay"; }));
  assert.equal(noSituation.withGhost.body.indexOf("The letter is held until the card is updated."), -1);
  assert.equal(noSituation.checks.find(function (check) { return check.id === "check-situation"; }).pass, false);

  const noExamples = Ghost.render("payment failed email", full.pulled.filter(function (id) { return id !== "examples"; }));
  assert.equal(noExamples.withGhost.exampleNote, "");
  assert.doesNotMatch(noExamples.withGhost.body, /March folio/);
});

test("ticking a check repairs that part of the artifact", function () {
  const bare = Ghost.render("pricing card", ["brand"]);
  assert.equal(bare.withGhost.title, "Pro");
  assert.match(bare.withGhost.body, /Unlock/);
  assert.equal(bare.withGhost.badge, "Most popular");
  assert.equal(bare.checks.filter(function (check) { return check.pass; }).length, 0);

  const held = Ghost.render("pricing card", ["brand", "check-voice", "check-glossary", "check-situation", "check-tokens"]);
  assert.equal(held.withGhost.style.accent, "#2f5d50");
  assert.match(held.withGhost.body, /Studio holds one press/);
  assert.match(held.withGhost.price, /postage/);
  assert.equal(held.withGhost.badge, "");
  held.checks.forEach(function (check) { assert.equal(check.pass, true, check.detail); });
  assert.deepEqual(held.withGhost.stamps, ["check-voice", "check-glossary", "check-situation", "check-tokens"]);

  const empty = Ghost.render("empty state for inbox");
  assert.equal(empty.withGhost.illustration, false);
  assert.match(empty.withGhost.title, /The desk is clear/);
  assert.match(empty.withGhost.body, /member/);
  const pictured = Ghost.render("empty state for inbox", empty.pulled.filter(function (id) { return id !== "examples"; }));
  assert.equal(pictured.withGhost.illustration, true);
});

test("the page credits the post and says the agent is simulated", function () {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/pages.yml"), "utf8");
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.match(html, /2130673788492607988/);
  assert.match(html, /github\.com\/block\/ghost/);
  assert.match(html, /Simulated/i);
  assert.match(html, /no model/i);
  assert.match(html, /ghost gather/);
  assert.match(html, /ghost pull/);
  assert.match(html, /Without ghost/);
  assert.match(html, /With ghost/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="ghost-brand-demo\/"/);
  require("../catalog-count").assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(ghost-brand-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/writesdavid\/status\/2130673788492607988/);
  assert.match(readme, /https:\/\/github\.com\/block\/ghost/);
  assert.match(workflow, /ghost-brand-demo\/ghost\.test\.js/);
  assert.match(workflow, /ghost-brand-demo\/index\.html/);
  assert.match(workflow, /ghost-brand-demo\/ghost\.js/);
});
