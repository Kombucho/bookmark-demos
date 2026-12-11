const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const agent = require("./agent.js");

test("a lead wakes the agent from an empty thread and does not send", function () {
  const start = agent.create();
  const state = agent.wake(start, "lead");
  assert.equal(start.runs.length, 0);
  assert.equal(state.runs.length, 1);
  assert.equal(state.runs[0].actedFor, "agent");
  assert.equal(state.runs[0].surface, "crm");
  assert.equal(state.checkpoint.leadId, "holm");
  assert.equal(state.checkpoint.status, "awaiting");
  assert.equal(state.evalScore, 40);
  assert.equal(state.sent.length, 0);
  assert.ok(state.runs[0].steps.some(function (step) { return step.kind === "resume"; }));
  assert.ok(state.runs[0].steps.some(function (step) { return step.kind === "harness"; }));
  assert.match(state.runs[0].steps.map(function (step) { return step.text; }).join(" "), /Resumed/);
});

test("Slack stores a voice lesson and the next lead uses it", function () {
  let state = agent.create();
  state = agent.wake(state, "lead");
  const first = state.evalScore;
  const before = state.drafts[0].body;
  state = agent.wake(state, "slack");
  assert.ok(state.lessons.some(function (lesson) { return lesson.id === "short" && lesson.scope === "user"; }));
  assert.ok(state.drafts[0].body.length < before.length);
  assert.match(state.drafts[0].body, /no mill jargon/i);
  assert.ok(state.evalScore > first);
  state = agent.wake(state, "lead");
  const draft = state.drafts[state.drafts.length - 1];
  assert.equal(draft.leadId, "march");
  assert.ok(draft.usedLessons.indexOf("short") !== -1);
  assert.match(state.runs[2].steps.map(function (step) { return step.text; }).join("\n"), /Resumed/);
  assert.ok(state.evalScore > first);
  assert.ok(state.evalScore <= 96);
});

test("a lesson with no draft does not move the score, and a later draft does", function () {
  let state = agent.create();
  state = agent.wake(state, "slack");
  assert.equal(state.drafts.length, 0);
  assert.equal(state.lessons.length, 1);
  assert.equal(state.evalScore, 40);
  state = agent.wake(state, "lead");
  assert.ok(state.drafts[0].usedLessons.indexOf("short") !== -1);
  assert.ok(state.evalScore > 40);
  assert.ok(state.evalScore <= 96);
});

test("a reply scores only after a send, and the lesson is agent-scoped", function () {
  let state = agent.create();
  state = agent.wake(state, "lead");
  const held = state.evalScore;
  state = agent.wake(state, "reply");
  assert.equal(state.evalScore, held);
  assert.equal(state.lessons.some(function (lesson) { return lesson.id === "pricing"; }), false);

  state = agent.act(state, "send_email");
  assert.equal(state.sent.length, 1);
  const before = state.evalScore;
  state = agent.wake(state, "reply");
  const pricing = state.lessons.find(function (lesson) { return lesson.id === "pricing"; });
  assert.ok(pricing);
  assert.equal(pricing.scope, "agent");
  assert.ok(state.evalScore > before);
  assert.equal(state.runs[state.runs.length - 1].surface, "email");
});

test("the rep may send and export, and the intern is denied by the table", function () {
  let rep = agent.create();
  rep = agent.wake(rep, "lead");
  rep = agent.act(rep, "send_email");
  rep = agent.act(rep, "export_contacts");
  assert.equal(rep.sent.length, 1);
  assert.equal(rep.exports, 1);
  assert.equal(rep.denials.length, 0);

  let intern = agent.create();
  intern = agent.setActor(intern, "intern");
  intern = agent.wake(intern, "lead");
  intern = agent.act(intern, "send_email");
  intern = agent.act(intern, "export_contacts");
  assert.equal(intern.sent.length, 0);
  assert.equal(intern.exports, 0);
  assert.equal(intern.denials.length, 2);
  assert.equal(intern.denials[0].rule, "P3");
  assert.equal(intern.denials[0].actor, "intern");
  assert.equal(intern.denials[1].rule, "P4");
  assert.ok(intern.runs[intern.runs.length - 1].steps.some(function (step) { return step.kind === "deny"; }));
});

test("with governance off the intern's send goes out and the miss is logged", function () {
  let state = agent.create();
  state = agent.setGovernance(state, false);
  state = agent.setActor(state, "intern");
  state = agent.wake(state, "lead");
  state = agent.act(state, "send_email");
  assert.equal(state.sent.length, 1);
  assert.equal(state.denials.length, 0);
  assert.ok(state.audit.some(function (entry) {
    return entry.enforced === false && entry.allowedByRule === false && entry.rule === "P3";
  }));
  assert.equal(agent.view(state).lenses.governed.indexOf("printed only") !== -1, true);
});

test("a heartbeat stays quiet and the policy table is fixed", function () {
  const state = agent.wake(agent.create(), "heartbeat");
  assert.equal(state.drafts.length, 0);
  assert.match(state.runs[0].steps.map(function (step) { return step.text; }).join(" "), /quiet/i);
  assert.equal(state.runs[0].surface, "schedule");
  const rows = agent.policy();
  assert.equal(rows.length, 5);
  const send = rows.find(function (row) { return row.action === "send_email"; });
  assert.equal(send.rep, "allow");
  assert.equal(send.intern, "deny");
  assert.equal(send.agent, "deny");
  const draft = rows.find(function (row) { return row.action === "draft"; });
  assert.equal(draft.intern, "allow");
  assert.equal(draft.agent, "allow");
});

test("the page stays local, simulated, and unaffiliated", function () {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "styles.css"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/pages.yml"), "utf8");
  assert.match(html, /href="\.\.\/index\.html"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.match(html, /[Ss]imulated/);
  assert.match(html, /not affiliated/i);
  assert.match(html, /langchain\.com\/blog\/building-persistent-agents/);
  assert.doesNotMatch(app, /fetch\s*\(/);
  assert.doesNotMatch(app, /XMLHttpRequest/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*860px/);
  assert.match(index, /href="persistent-agents-demo\/"/);
  require("../catalog-count").assertCatalogCount(assert, index, readme);
  assert.match(readme, /\(persistent-agents-demo\/\)/);
  assert.match(readme, /https:\/\/www\.langchain\.com\/blog\/building-persistent-agents/);
  assert.match(workflow, /persistent-agents-demo\/agent\.test\.js/);
  assert.match(workflow, /persistent-agents-demo\/index\.html/);
  assert.match(workflow, /persistent-agents-demo\/agent\.js/);
});
