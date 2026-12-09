// A simulated sales-brief agent for Pell & Co, a fictional outfitter.
// An independent illustration of the ideas in LangChain's paper
// "Building Persistent Agents" (8 December 2026). Not affiliated.
// No model is called. Every figure on the page is made up.

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PersistentAgent = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const GOAL_TEXT = "Turn each new lead into a brief the rep can approve, in the house voice, and raise the share of drafts that need no rewrite.";
  const GOAL_METRIC = "Drafts that use a stored lesson, and replies tied back to a send.";

  const ACTORS = {
    rep: { id: "rep", name: "Mara Voss", role: "Sales rep" },
    intern: { id: "intern", name: "Jules Adeyemi", role: "Intern" },
    agent: { id: "agent", name: "Brief", role: "Background" },
  };

  const POLICY = [
    { action: "draft", label: "Draft a brief", rule: "P1", rep: "allow", intern: "allow", agent: "allow", deny: "" },
    { action: "read_crm", label: "Read the lead in the CRM", rule: "P2", rep: "allow", intern: "allow", agent: "allow", deny: "" },
    { action: "send_email", label: "Send email as the rep", rule: "P3", rep: "allow", intern: "deny", agent: "deny", deny: "Only the rep may send. The intern can draft." },
    { action: "export_contacts", label: "Export contacts", rule: "P4", rep: "allow", intern: "deny", agent: "deny", deny: "Contact export is limited to the rep." },
    { action: "approve", label: "Approve a draft", rule: "P5", rep: "allow", intern: "deny", agent: "deny", deny: "Approval stays with the rep." },
  ];

  const LEADS = [
    { id: "holm", name: "Ada Holm", company: "Harbor Ceramics", note: "Asked about wholesale wool." },
    { id: "march", name: "Nico March", company: "Field Table", note: "Opening three rooms this spring." },
    { id: "okada", name: "Ren Okada", company: "North Station", note: "Wants a sample of the undyed cloth." },
  ];

  function clone(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function create() {
    return {
      goal: { text: GOAL_TEXT, metric: GOAL_METRIC },
      lessons: [],
      drafts: [],
      sent: [],
      exports: 0,
      checkpoint: null,
      runs: [],
      denials: [],
      audit: [],
      leadCount: 0,
      clock: 0,
      actor: "rep",
      governance: true,
      evalScore: 40,
    };
  }

  function policy() {
    return POLICY.map(function (row) { return Object.assign({}, row); });
  }

  function actors() {
    return {
      rep: Object.assign({}, ACTORS.rep),
      intern: Object.assign({}, ACTORS.intern),
      agent: Object.assign({}, ACTORS.agent),
    };
  }

  function ruleFor(action) {
    return POLICY.find(function (row) { return row.action === action; });
  }

  function decide(action, actor, governance) {
    const rule = ruleFor(action);
    if (!rule) throw new Error("unknown action " + action);
    if (!ACTORS[actor]) throw new Error("unknown actor " + actor);
    const allowedByRule = rule[actor] === "allow";
    return {
      action: action,
      actor: actor,
      rule: rule.rule,
      label: rule.label,
      allowed: governance ? allowedByRule : true,
      enforced: !!governance,
      allowedByRule: allowedByRule,
      reason: allowedByRule ? "" : rule.deny,
    };
  }

  function lessonIds(state) {
    return state.lessons.map(function (lesson) { return lesson.id; });
  }

  function draftBody(lead, ids) {
    const short = ids.indexOf("short") !== -1;
    const pricing = ids.indexOf("pricing") !== -1;
    if (short && pricing) {
      return lead.name + " at " + lead.company + ". Price range first, then the cloth. Four lines, no mill jargon.";
    }
    if (short) {
      return lead.name + " at " + lead.company + ". " + lead.note + " Four lines, no mill jargon.";
    }
    if (pricing) {
      return "A long brief for " + lead.name + " at " + lead.company + ". It opens on the price range, then the history of the mill, then the visit, then a close. " + lead.note;
    }
    return "A long brief for " + lead.name + " at " + lead.company + ". It opens on the history of the mill, then the cloth, then a visit, then a slow close. " + lead.note;
  }

  function computeScore(state) {
    let score = 40;
    state.drafts.forEach(function (draft) {
      if (draft.usedLessons.length) score += 8;
    });
    if (state.lessons.some(function (lesson) { return lesson.id === "pricing"; })) score += 6;
    if (score > 96) score = 96;
    return score;
  }

  function evalNote(state) {
    const used = state.drafts.filter(function (draft) { return draft.usedLessons.length; }).length;
    if (!state.lessons.length) return "No lessons yet. The drafts are still a guess.";
    if (!used) return "A lesson is stored. No draft has used it yet.";
    let note = used + (used === 1 ? " draft uses a stored lesson." : " drafts use a stored lesson.");
    if (state.lessons.some(function (lesson) { return lesson.id === "pricing"; })) {
      note += " A reply was tied to a send.";
    }
    return note;
  }

  function step(kind, text) {
    return { kind: kind, text: text };
  }

  function resumeText(state) {
    if (!state.checkpoint) return "Resumed thread brief. No checkpoint yet. Starting from the goal.";
    const point = state.checkpoint;
    return "Resumed thread brief. Last checkpoint: " + point.leadName + ", " + point.status + ", last touched from " + point.surface + ".";
  }

  function harnessText(state) {
    const count = state.lessons.length;
    const noun = count === 1 ? "lesson" : "lessons";
    return "Harness loaded the goal and " + count + " " + noun + ". The run log stayed out of the prompt.";
  }

  function policyText(decision) {
    if (!decision.enforced && !decision.allowedByRule) {
      return decision.rule + " " + decision.action + " as " + decision.actor + ": the table says deny. Governance is off, so it proceeds.";
    }
    if (!decision.allowed) {
      return decision.rule + " " + decision.action + " as " + decision.actor + ": denied. " + decision.reason;
    }
    return decision.rule + " " + decision.action + " as " + decision.actor + ": allow.";
  }

  function pushRun(state, run) {
    state.evalScore = computeScore(state);
    run.score = state.evalScore;
    state.runs.push(run);
  }

  function rememberShort(state) {
    if (state.lessons.some(function (lesson) { return lesson.id === "short"; })) return false;
    state.lessons.push({
      id: "short",
      scope: "user",
      owner: "Mara Voss",
      text: "Mara's voice: short, no mill jargon.",
    });
    return true;
  }

  function latestDraft(state) {
    if (!state.drafts.length) return null;
    return state.drafts[state.drafts.length - 1];
  }

  function wakeLead(state, run) {
    const lead = LEADS[state.leadCount % LEADS.length];
    state.leadCount += 1;
    run.steps.push(step("wake", "CRM event: new lead " + lead.name + ", " + lead.company + "."));
    run.steps.push(step("resume", resumeText(state)));
    run.steps.push(step("harness", harnessText(state)));
    const read = decide("read_crm", "agent", state.governance);
    const draftDecision = decide("draft", "agent", state.governance);
    run.steps.push(step("policy", policyText(read)));
    run.steps.push(step("tool", "Read " + lead.company + ". " + lead.note));
    run.steps.push(step("policy", policyText(draftDecision)));
    const ids = lessonIds(state);
    const body = draftBody(lead, ids);
    const draft = {
      id: "draft-" + (state.drafts.length + 1),
      leadId: lead.id,
      leadName: lead.name,
      company: lead.company,
      body: body,
      usedLessons: ids.slice(),
      status: "awaiting",
    };
    state.drafts.push(draft);
    state.checkpoint = {
      leadId: lead.id,
      leadName: lead.name,
      draftId: draft.id,
      status: "awaiting",
      surface: "the CRM",
    };
    const applied = ids.length ? " Used " + ids.join(", ") + "." : " No lesson applied.";
    run.steps.push(step("draft", draft.id + " for " + lead.name + "." + applied));
    run.steps.push(step("memory", "Checkpoint: " + lead.name + " " + draft.id + ", awaiting approval."));
    run.steps.push(step("eval", "Simulated eval " + computeScore(state) + ". " + evalNote(state)));
  }

  function wakeSlack(state, run) {
    run.steps.push(step("wake", "Slack message from Mara Voss: “Shorter. No mill jargon.”"));
    run.steps.push(step("resume", resumeText(state)));
    const added = rememberShort(state);
    run.steps.push(step("memory", added
      ? "Stored a user-scoped lesson: Mara's voice is short, with no mill jargon."
      : "That voice lesson is already stored."));
    run.steps.push(step("harness", harnessText(state)));
    const draft = latestDraft(state);
    if (!draft || draft.status === "sent") {
      run.steps.push(step("draft", draft
        ? "The brief already went out. The lesson applies on the next draft."
        : "No draft to rewrite. The lesson waits for the next lead."));
    } else {
      const lead = LEADS.find(function (item) { return item.id === draft.leadId; });
      draft.usedLessons = lessonIds(state);
      draft.body = draftBody(lead, draft.usedLessons);
      draft.status = "awaiting";
      state.checkpoint = {
        leadId: lead.id,
        leadName: lead.name,
        draftId: draft.id,
        status: "awaiting",
        surface: "Slack",
      };
      run.steps.push(step("draft", "Rewrote " + draft.id + " with the stored lesson."));
      run.steps.push(step("memory", "Checkpoint: " + lead.name + " " + draft.id + ", awaiting approval, last touched from Slack."));
    }
    run.steps.push(step("eval", "Simulated eval " + computeScore(state) + ". " + evalNote(state)));
  }

  function wakeReply(state, run) {
    const point = state.checkpoint;
    const who = point ? point.leadName : "A lead";
    run.steps.push(step("wake", "Email reply from " + who + ": “Interested. Send the price range.”"));
    run.steps.push(step("resume", resumeText(state)));
    run.steps.push(step("harness", harnessText(state)));
    const sent = point && state.sent.some(function (item) { return item.leadId === point.leadId; });
    if (!sent) {
      run.steps.push(step("memory", point
        ? who + " replied before a brief was sent. The outcome is not scored."
        : "No open lead to tie this reply to. The outcome is not scored."));
    } else if (!state.lessons.some(function (lesson) { return lesson.id === "pricing"; })) {
      state.lessons.push({
        id: "pricing",
        scope: "agent",
        owner: "Brief",
        text: "When a lead replies about price, lead with the range.",
      });
      const sentDraft = latestDraft(state);
      if (sentDraft && sentDraft.leadId === point.leadId) sentDraft.status = "replied";
      state.checkpoint = {
        leadId: point.leadId,
        leadName: point.leadName,
        draftId: point.draftId,
        status: "replied",
        surface: "email",
      };
      run.steps.push(step("memory", "Tied the reply to the sent brief. Stored an agent-scoped lesson: lead with the price range."));
    } else {
      run.steps.push(step("memory", "The reply matches a sent brief. The pricing lesson is already stored."));
    }
    run.steps.push(step("eval", "Simulated eval " + computeScore(state) + ". " + evalNote(state)));
  }

  function wakeHeartbeat(state, run) {
    run.steps.push(step("wake", "Heartbeat. The schedule fired with nobody watching."));
    run.steps.push(step("resume", resumeText(state)));
    run.steps.push(step("harness", harnessText(state)));
    const point = state.checkpoint;
    let text = "Nothing open. Stayed quiet.";
    if (point && (point.status === "awaiting" || point.status === "approved")) {
      text = "A draft is waiting on the rep. Stayed quiet.";
    } else if (point && (point.status === "sent" || point.status === "replied")) {
      text = "The last brief is already out. Stayed quiet.";
    }
    run.steps.push(step("quiet", text));
  }

  function wake(state, kind) {
    const next = clone(state);
    next.clock += 1;
    const surface = { lead: "crm", slack: "slack", reply: "email", heartbeat: "schedule" }[kind];
    const actedFor = kind === "slack" ? "rep" : "agent";
    if (!surface) throw new Error("unknown event " + kind);
    const run = {
      id: "run-" + next.clock,
      kind: kind,
      surface: surface,
      actedFor: actedFor,
      steps: [],
      score: 0,
    };
    if (kind === "lead") wakeLead(next, run);
    else if (kind === "slack") wakeSlack(next, run);
    else if (kind === "reply") wakeReply(next, run);
    else wakeHeartbeat(next, run);
    pushRun(next, run);
    return next;
  }

  function setActor(state, id) {
    const next = clone(state);
    if (id === "rep" || id === "intern") next.actor = id;
    return next;
  }

  function setGovernance(state, on) {
    const next = clone(state);
    next.governance = !!on;
    return next;
  }

  function act(state, action) {
    const next = clone(state);
    next.clock += 1;
    const run = {
      id: "run-" + next.clock,
      kind: "action",
      surface: "desk",
      actedFor: next.actor,
      steps: [],
      score: next.evalScore,
    };
    const draft = latestDraft(next);
    const needsDraft = action === "send_email" || action === "approve";
    if (needsDraft && !draft) {
      run.steps.push(step("stop", action === "approve" ? "No draft to approve." : "No draft to send."));
      pushRun(next, run);
      return next;
    }
    const decision = decide(action, next.actor, next.governance);
    run.steps.push(step("policy", policyText(decision)));
    if (!decision.enforced && !decision.allowedByRule) {
      next.audit.push({
        clock: next.clock,
        actor: next.actor,
        action: action,
        rule: decision.rule,
        enforced: false,
        allowedByRule: false,
        text: "The table would have denied " + ACTORS[next.actor].name + ". Governance was off, so the action went through.",
      });
    }
    if (!decision.allowed) {
      next.denials.push({
        clock: next.clock,
        actor: next.actor,
        action: action,
        rule: decision.rule,
        reason: decision.reason,
        text: ACTORS[next.actor].name + " · " + decision.rule + " · " + decision.reason,
      });
      run.steps.push(step("deny", decision.reason));
      pushRun(next, run);
      return next;
    }
    if (action === "export_contacts") {
      next.exports += 1;
      run.steps.push(step("tool", "Exported the contact list as " + ACTORS[next.actor].name + ". Simulated file, " + next.exports + " export" + (next.exports === 1 ? "" : "s") + " this session."));
    } else if (action === "approve") {
      if (draft.status === "sent" || draft.status === "replied") {
        run.steps.push(step("stop", "That brief is already out."));
      } else {
        draft.status = "approved";
        next.checkpoint = {
          leadId: draft.leadId,
          leadName: draft.leadName,
          draftId: draft.id,
          status: "approved",
          surface: "the desk",
        };
        run.steps.push(step("tool", ACTORS[next.actor].name + " approved " + draft.id + "."));
      }
    } else if (action === "send_email") {
      if (draft.status === "sent" || draft.status === "replied") {
        run.steps.push(step("stop", "That brief was already sent."));
      } else {
        next.sent.push({ leadId: draft.leadId, draftId: draft.id, actor: next.actor });
        draft.status = "sent";
        next.checkpoint = {
          leadId: draft.leadId,
          leadName: draft.leadName,
          draftId: draft.id,
          status: "sent",
          surface: "email",
        };
        run.steps.push(step("tool", "Sent " + draft.id + " as " + ACTORS[next.actor].name + "."));
      }
    }
    pushRun(next, run);
    return next;
  }

  function lenses(state) {
    const last = state.runs[state.runs.length - 1];
    return {
      designed: last
        ? "Last run loaded the goal and " + state.lessons.length + " lessons, then resumed the thread."
        : "Idle. The harness holds the goal and the memory. The runtime wakes on events.",
      observed: "Simulated eval " + state.evalScore + " across " + state.runs.length + (state.runs.length === 1 ? " trace." : " traces."),
      governed: state.governance
        ? "The policy table is enforced on each action."
        : "The policy table is printed only. Actions are not blocked.",
    };
  }

  function view(state) {
    return {
      score: state.evalScore,
      note: evalNote(state),
      lenses: lenses(state),
      draft: latestDraft(state),
      checkpoint: state.checkpoint,
      lessons: state.lessons,
      runs: state.runs,
      denials: state.denials,
      audit: state.audit,
      actor: state.actor,
      governance: state.governance,
      goal: state.goal,
      sent: state.sent.length,
      exports: state.exports,
    };
  }

  return {
    create: create,
    wake: wake,
    act: act,
    setActor: setActor,
    setGovernance: setGovernance,
    policy: policy,
    actors: actors,
    decide: decide,
    view: view,
    LEADS: LEADS.map(function (lead) { return Object.assign({}, lead); }),
  };
});
