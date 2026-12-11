const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const lab = require("./smells.js");

test("three items start below reorder, and a sent reorder changes the status", () => {
  const low = lab.ITEMS.filter(lab.isLow);
  assert.equal(low.length, 3);
  assert.deepEqual(low.map(function (item) { return item.sku; }), ["NL-221", "NL-118", "NL-256"]);
  const tape = low[0];
  assert.equal(lab.statusOf(tape, {}, {}).label, "Low");
  assert.equal(lab.statusOf(tape, { "NL-221": true }, {}).id, "sent");
  assert.equal(lab.statusOf(tape, { "NL-221": true }, { overcorrect: true }).label, "Sent for");
  const stock = lab.stockLine(lab.ITEMS, { "NL-221": true }, {});
  assert.match(stock, /2 below reorder/);
  assert.match(stock, /1 sent/);
});

test("search and the low-stock filter narrow the list", () => {
  assert.equal(lab.visibleItems(lab.ITEMS, "cedar", false).length, 1);
  assert.equal(lab.visibleItems(lab.ITEMS, "a-22", false)[0].name, "Glass vials");
  assert.equal(lab.visibleItems(lab.ITEMS, "", true).length, 3);
  assert.equal(lab.visibleItems(lab.ITEMS, "tape", true).length, 1);
  assert.equal(lab.visibleItems(lab.ITEMS, "cedar", true).length, 0);
});

test("the score counts each smell, and the title follows the switches", () => {
  const flags = lab.defaultFlags();
  assert.equal(lab.scoreOf(flags).on, 7);
  assert.equal(lab.scoreOf(flags).clear, false);
  assert.equal(flags.overcorrect, false);
  assert.equal(lab.titleFor(flags), "Supercharge your stockroom");
  flags.marketing = false;
  assert.equal(lab.titleFor(flags), "Inventory");
  flags.overcorrect = true;
  assert.equal(lab.titleFor(flags), "A catalogue of stores");
  assert.equal(lab.scoreOf(flags).on, 7);
  LabAllOff(flags);
  assert.equal(lab.scoreOf(flags).clear, true);
  assert.equal(lab.tipFor(flags), "");
  assert.equal(lab.actionLabel({}), "Reorder");
  assert.match(lab.actionLabel({ marketing: true }), /Unlock/);
  assert.match(lab.LEAK, /100% Client-Side Processing/);
  assert.equal(lab.SMELLS.length, 8);
  assert.match(lab.QUESTION, /state change/);
  assert.match(lab.smellById("overcorrect").verdict, /apothecary catalogue/);
});

function LabAllOff(flags) {
  lab.SMELLS.forEach(function (smell) { flags[smell.id] = false; });
}

test("the page stays local and credits the gist", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/pages.yml"), "utf8");
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /100% Client-Side Processing/);
  assert.match(html, /gist\.github\.com\/birep\/bb865b2799d3f86d55fde62d7911afbb/);
  assert.match(html, /news\.ycombinator\.com\/item\?id=50783703/);
  assert.match(html, /apothecary catalogue/);
  assert.match(html, /state change/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="ui-smells-demo\/"/);
  require("../catalog-count").assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(ui-smells-demo\/\)/);
  assert.match(readme, /https:\/\/gist\.github\.com\/birep\/bb865b2799d3f86d55fde62d7911afbb/);
  assert.match(workflow, /ui-smells-demo\/smells\.test\.js/);
  assert.match(workflow, /ui-smells-demo\/index\.html/);
  assert.match(workflow, /ui-smells-demo\/smells\.js/);
});
