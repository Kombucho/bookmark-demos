const test = require('node:test');
const assert = require('node:assert/strict');
const nodeFs = require('node:fs');
const path = require('node:path');
const fs = require('./fs.js');

test('the mount follows mcpfs names', () => {
  const session = fs.createSession();
  const root = fs.runLine(session, 'ls /mnt/harbor');
  assert.equal(root.code, 0);
  assert.match(root.stdout, /resources\//);
  assert.match(root.stdout, /skills\//);
  assert.match(root.stdout, /tools\//);
  assert.match(root.stdout, /search\*/);

  const tools = fs.runLine(session, 'ls /mnt/harbor/tools');
  assert.match(tools.stdout, /get_forecast/);
  assert.match(tools.stdout, /search_issues/);

  const tree = fs.runLine(fs.createSession(), 'tree /mnt/harbor/skills');
  assert.match(tree.stdout, /└── field-brief\//);
  assert.match(tree.stdout, /├── SKILL\.md/);
  assert.match(tree.stdout, /└── ports\.txt/);
  assert.match(tree.stdout, /references/);
  assert.match(tree.stdout, /ports\.txt/);

  assert.ok(fs.FILES['/mnt/harbor/resources/weather/cities/lisbon']);
  assert.equal(
    fs.FILES['/mnt/harbor/resources/skill/field-brief/SKILL.md'].body,
    fs.FILES['/mnt/harbor/skills/field-brief/SKILL.md'].body
  );
});

test('cat and --help read one schema, and the upfront bundle is every schema', () => {
  const upfront = fs.upfrontTokens();
  assert.ok(upfront > 400);
  fs.TOOLS.forEach(function (tool) {
    assert.ok(fs.upfrontText().indexOf(tool.name) >= 0);
    assert.ok(fs.upfrontText().indexOf(tool.description) >= 0);
  });

  const session = fs.createSession();
  fs.EXAMPLES[0].lines.forEach(function (line) { fs.runLine(session, line); });
  assert.ok(session.readTokens > 0);
  assert.ok(session.readTokens < upfront / 2);
  assert.deepEqual(session.opened, ['/mnt/harbor/skills/field-brief/SKILL.md']);
  assert.equal(session.resultTokens, 0);

  const manual = fs.createSession();
  fs.runLine(manual, '/mnt/harbor/tools/get_forecast --help');
  assert.deepEqual(manual.opened, ['/mnt/harbor/tools/get_forecast']);
  assert.ok(manual.readTokens < upfront / 2);
  assert.match(fs.FILES['/mnt/harbor/tools/get_forecast'].body, /inputSchema/);
});

test('tools take named args, and pipes filter the result the agent sees', () => {
  const forecast = fs.runLine(fs.createSession(), '/mnt/harbor/tools/get_forecast --city lisbon');
  assert.equal(forecast.code, 0);
  assert.match(forecast.stdout, /lisbon/);
  assert.match(forecast.stdout, /NW/);
  assert.equal(forecast.kind, 'result');

  const missing = fs.runLine(fs.createSession(), 'get_forecast');
  assert.equal(missing.code, 1);
  assert.match(missing.stderr, /missing --city/);

  const piped = fs.runLine(
    fs.createSession(),
    '/mnt/harbor/tools/search_issues --label crane --state open | grep berth | head -n 2'
  );
  assert.equal(piped.code, 0);
  const lines = piped.stdout.trim().split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0], /north berth/i);
  assert.match(lines[1], /North berth/);
  assert.equal(piped.kind, 'result');

  const session = fs.createSession();
  const jq = fs.runLine(session, '/mnt/harbor/tools/get_forecast --city porto --pretty | jq-lite .wind.dir');
  assert.equal(jq.stdout, '"N"\n');
  assert.ok(session.resultTokens > 0);
  assert.equal(session.readTokens, 0);

  const sorted = fs.runLine(fs.createSession(), 'list_notes --tag dock | sort -r | wc -l');
  assert.equal(sorted.stdout, '2\n');

  const badJson = fs.runLine(fs.createSession(), 'get_forecast --city faro | jq-lite .city');
  assert.equal(badJson.code, 1);
  assert.match(badJson.stderr, /not JSON/);
});

test('cd, relative paths, search, and a failed command leave the meter alone', () => {
  const session = fs.createSession();
  assert.equal(fs.runLine(session, 'cd tools').code, 0);
  assert.equal(session.cwd, '/mnt/harbor/tools');
  const listed = fs.runLine(session, 'ls');
  assert.match(listed.stdout, /read_note/);
  fs.runLine(session, 'cd ..');
  const found = fs.runLine(session, 'search --tools forecast');
  assert.equal(found.code, 0);
  assert.match(found.stdout, /^tools\/get_forecast$/m);
  const before = session.readTokens;
  const nope = fs.runLine(session, 'cat /mnt/harbor/nope');
  assert.equal(nope.code, 1);
  assert.equal(session.readTokens, before);

  const again = fs.complete(session, 'cat ski');
  assert.ok(again.matches.indexOf('skills') >= 0);
});

test('the page stays local and credits the post', () => {
  const html = nodeFs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const css = nodeFs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8');
  const app = nodeFs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const index = nodeFs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const readme = nodeFs.readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const workflow = nodeFs.readFileSync(path.join(__dirname, '../.github/workflows/pages.yml'), 'utf8');
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /2128986533965525300/);
  assert.match(html, /github\.com\/openai\/mcpfs/);
  assert.match(html, /\/mnt\/harbor/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="mcpfs-demo\/"/);
  require('../catalog-count').assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(mcpfs-demo\/\)/);
  assert.match(readme, /https:\/\/x\.com\/mathieu_brglt\/status\/2128986533965525300/);
  assert.match(workflow, /mcpfs-demo\/fs\.test\.js/);
  assert.match(workflow, /mcpfs-demo\/index\.html/);
  assert.match(workflow, /mcpfs-demo\/fs\.js/);
});
