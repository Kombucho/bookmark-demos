const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const engine = require('./engine.js');

function el(doc, pred) {
  let found = null;
  engine.walk(doc, function (node) {
    if (!found && node.type === 'element' && pred(node)) found = node;
  });
  return found;
}

test('the tokenizer keeps tags, text, and comments', function () {
  const scanned = engine.tokenize('<div class="card"><!-- note --><p>Hi</p></div>');
  const types = scanned.tokens.map(function (token) { return token.type; });
  assert.deepEqual(types, ['start', 'comment', 'start', 'text', 'end', 'end']);
  assert.equal(scanned.tokens[0].name, 'div');
  assert.equal(scanned.tokens[0].attrs.class, 'card');
  assert.equal(scanned.tokens[1].text, ' note ');
  assert.equal(scanned.errors.length, 0);
  const open = engine.tokenize('<div>Hi');
  assert.equal(open.errors.length, 0);
  const parsed = engine.parseDocument('<div>Hi');
  assert.ok(parsed.errors.some(function (error) { return /Unclosed <div>/.test(error.message); }));
});

test('an unclosed paragraph is closed when the next one starts', function () {
  const page = engine.openPage(engine.PRESETS[3].html, { viewport: 320 });
  const paragraphs = [];
  engine.walk(page.doc, function (node) {
    if (node.type === 'element' && node.tag === 'p') paragraphs.push(node);
  });
  assert.equal(paragraphs.length, 2);
  assert.equal(paragraphs[0].parent, paragraphs[1].parent);
  assert.ok(page.errors.some(function (error) { return /Implied <\/p>/.test(error.message); }));
  assert.equal(engine.textContent(paragraphs[1]).indexOf('sibling') !== -1, true);
});

test('specificity lets an id beat a class and an element, and source order breaks ties', function () {
  const page = engine.openPage(engine.PRESETS[1].html, { viewport: 360 });
  const lead = el(page.doc, function (node) { return node.idAttr === 'lead'; });
  const note = el(page.doc, function (node) { return node.classes.indexOf('note') !== -1 && node.idAttr !== 'lead'; });
  const plain = el(page.doc, function (node) { return node.tag === 'p' && !node.idAttr && node.classes.length === 0; });
  assert.equal(lead.style.color, '#9a4030');
  assert.equal(note.style.color, '#24574a');
  assert.equal(plain.style.color, '#5c564c');
  const tied = engine.openPage('<style>p { color: #111111; } p { color: #222222; }</style><p>Hi</p>');
  assert.equal(el(tied.doc, function (node) { return node.tag === 'p'; }).style.color, '#222222');
  const descendant = engine.openPage('<style>strong { color: #111111; } .card strong { color: #9a4030; }</style><div class="card"><p>A <strong>B</strong></p></div>');
  const strong = el(descendant.doc, function (node) { return node.tag === 'strong'; });
  const paragraph = el(descendant.doc, function (node) { return node.tag === 'p'; });
  assert.equal(strong.style.color, '#9a4030');
  assert.equal(paragraph.style.color, '#1c1917');
});

test('color inherits, and a later declaration on the child replaces it', function () {
  const page = engine.openPage('<style>.card { color: #123456; } strong { color: #abcdef; }</style><div class="card"><p>A <strong>B</strong></p></div>');
  assert.equal(el(page.doc, function (node) { return node.tag === 'p'; }).style.color, '#123456');
  assert.equal(el(page.doc, function (node) { return node.tag === 'strong'; }).style.color, '#abcdef');
  const bare = engine.openPage('<style>.card { color: #123456; }</style><div class="card"><p>A <strong>B</strong></p></div>');
  assert.equal(el(bare.doc, function (node) { return node.tag === 'strong'; }).style.color, '#123456');
});

test('blocks stack, padding and border add to the border box, and a long line wraps', function () {
  const stacked = engine.openPage(
    '<style>body { margin: 0; } .a { height: 20px; margin: 0; } .b { height: 30px; margin: 10px 0 0; }</style><body><div class="a"></div><div class="b"></div></body>',
    { viewport: 200 }
  );
  const a = el(stacked.doc, function (node) { return node.classes.indexOf('a') !== -1; });
  const b = el(stacked.doc, function (node) { return node.classes.indexOf('b') !== -1; });
  assert.equal(a.box.y, 0);
  assert.equal(a.box.h, 20);
  assert.equal(b.box.y, 30);
  assert.equal(b.box.h, 30);

  const sized = engine.openPage(
    '<style>body { margin: 0; padding: 0; } .box { width: 100px; padding: 10px; border: 2px solid #000000; margin: 5px; }</style><body><div class="box"></div></body>',
    { viewport: 200 }
  );
  const box = el(sized.doc, function (node) { return node.classes.indexOf('box') !== -1; });
  assert.equal(box.box.x, 5);
  assert.equal(box.box.w, 124);
  assert.equal(box.box.h, 24);
  assert.equal(box.style.borderColor, '#000000');

  const wrapped = engine.openPage(
    '<style>body { margin: 0; padding: 0; font-size: 16px; } p { margin: 0; }</style><body><p>abcd efgh ijkl</p></body>',
    { viewport: 80 }
  );
  const paragraph = el(wrapped.doc, function (node) { return node.tag === 'p'; });
  const texts = paragraph.lines.map(function (seg) { return seg.text; });
  assert.deepEqual(texts, ['abcd', ' ', 'efgh', 'ijkl']);
  assert.ok(paragraph.lines[3].y > paragraph.lines[0].y);
  assert.equal(paragraph.lines[0].x, paragraph.lines[3].x);
});

test('an inline stays on the first line, and display none is not painted', function () {
  const page = engine.openPage(
    '<style>body { margin: 0; } p { margin: 0; } .hide { display: none; }</style><body><p class="hide">secret</p><p>Hi <strong>there</strong></p></body>',
    { viewport: 300 }
  );
  const strong = el(page.doc, function (node) { return node.tag === 'strong'; });
  const shown = el(page.doc, function (node) { return node.tag === 'p' && node.classes.indexOf('hide') === -1; });
  assert.equal(strong.box.inline, true);
  assert.ok(strong.box.x > shown.box.x);
  assert.equal(strong.box.y, shown.lines[0].y);
  const painted = page.paint.filter(function (cmd) { return cmd.op === 'text'; }).map(function (cmd) { return cmd.text; });
  assert.equal(painted.indexOf('secret'), -1);
  assert.ok(painted.indexOf('there') !== -1);
  const again = engine.openPage(page.html, { viewport: 300 });
  assert.deepEqual(again.paint, page.paint);
});

test('CDP reads the document, evaluates a selector, and describes the screenshot', function () {
  const page = engine.openPage(engine.PRESETS[0].html, { viewport: 420 });
  const doc = engine.cdp(page, 'DOM.getDocument');
  assert.equal(doc.result.root.nodeType, 9);
  assert.equal(doc.result.root.nodeName, '#document');
  assert.ok(doc.result.root.children.length > 0);
  const shallow = engine.cdp(page, { id: 7, method: 'DOM.getDocument', params: { depth: 0 } });
  assert.equal(shallow.id, 7);
  assert.equal(shallow.result.root.children, undefined);

  const title = engine.cdp(page, 'Runtime.evaluate document.title');
  assert.equal(title.result.result.value, 'Harbor');
  const heading = engine.cdp(page, 'Runtime.evaluate document.querySelector("h1").textContent');
  assert.equal(heading.result.result.value, 'Harbor');
  const ident = engine.cdp(page, 'Runtime.evaluate document.querySelector("#quay").id');
  assert.equal(ident.result.result.value, 'quay');
  const count = engine.cdp(page, { method: 'Runtime.evaluate', params: { expression: 'document.querySelectorAll("p").length' } });
  assert.equal(count.result.result.value, 1);
  const missing = engine.cdp(page, 'Runtime.evaluate document.querySelector("h2").textContent');
  assert.match(missing.result.exceptionDetails.text, /null/);
  const width = engine.cdp(page, 'Runtime.evaluate window.innerWidth');
  assert.equal(width.result.result.value, 420);

  const shot = engine.cdp(page, 'Page.captureScreenshot');
  assert.equal(shot.result.format, 'png');
  assert.equal(shot.result.width, 420);
  assert.ok(shot.result.height > 0);
  assert.ok(shot.result.paintOps > 1);
  assert.ok(page.paint.some(function (cmd) { return cmd.op === 'text' && cmd.text === 'Harbor'; }));
  const jpeg = engine.cdp(page, { method: 'Page.captureScreenshot', params: { format: 'jpeg' } });
  assert.equal(jpeg.error.code, -32602);
  const nope = engine.cdp(page, 'DOM.getOuterHTML');
  assert.equal(nope.error.code, -32601);
  const broken = engine.cdp(page, '{');
  assert.equal(broken.error.code, -32700);
});

test('unsupported selectors are reported and do not paint a rule', function () {
  const page = engine.openPage('<style>p:hover { color: #ff0000; } p { color: #123456; }</style><p>Hi</p>');
  assert.ok(page.errors.some(function (error) { return /Unsupported selector/.test(error.message); }));
  assert.equal(el(page.doc, function (node) { return node.tag === 'p'; }).style.color, '#123456');
});

test('the page stays local and says it is not tinybrowser', function () {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /not tinybrowser/i);
  assert.match(html, /2128929343074443642/);
  assert.match(html, /ericc\.ch\/posts\/introducing-tinybrowser/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*800px/);
  assert.match(index, /href="tinybrowser-demo\/"/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(tinybrowser-demo\/\)/);
  assert.match(readme, /https:\/\/github\.com\/tinybrowser-dev\/tinybrowser/);
  assert.match(workflow, /tinybrowser-demo\/engine\.test\.js/);
  assert.match(workflow, /tinybrowser-demo\/index\.html/);
  assert.match(workflow, /tinybrowser-demo\/engine\.js/);
});
