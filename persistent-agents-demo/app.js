(function () {
  const model = window.PersistentAgent;
  const goalText = document.getElementById("goal-text");
  const goalMetric = document.getElementById("goal-metric");
  const lensDesigned = document.getElementById("lens-designed");
  const lensObserved = document.getElementById("lens-observed");
  const lensGoverned = document.getElementById("lens-governed");
  const draftMeta = document.getElementById("draft-meta");
  const draftBody = document.getElementById("draft-body");
  const traceEl = document.getElementById("trace");
  const checkpointEl = document.getElementById("checkpoint");
  const lessonsEl = document.getElementById("lessons");
  const scoreEl = document.getElementById("score");
  const meter = document.getElementById("meter");
  const meterBar = document.getElementById("meter-bar");
  const evalNote = document.getElementById("eval-note");
  const govLine = document.getElementById("gov-line");
  const statusEl = document.getElementById("status");
  const policyEl = document.getElementById("policy");
  const denialsEl = document.getElementById("denials");
  const auditEl = document.getElementById("audit");
  const repBtn = document.getElementById("actor-rep");
  const internBtn = document.getElementById("actor-intern");
  const govOn = document.getElementById("gov-on");
  const govOff = document.getElementById("gov-off");

  const people = model.actors();
  let state = model.create();
  let status = "Idle. Nothing has woken Brief.";

  function el(name, className) {
    const node = document.createElement(name);
    if (className) node.className = className;
    return node;
  }

  function person(id) {
    return people[id] ? people[id].name : id;
  }

  function surfaceName(surface) {
    if (surface === "crm") return "CRM";
    if (surface === "slack") return "Slack";
    if (surface === "email") return "email";
    if (surface === "schedule") return "schedule";
    return "desk";
  }

  function paintPolicy(view) {
    const table = el("table");
    const head = el("thead");
    const hr = el("tr");
    ["Action", "Rule", "Rep", "Intern", "Background"].forEach(function (label) {
      const cell = el("th");
      cell.textContent = label;
      cell.scope = "col";
      hr.appendChild(cell);
    });
    head.appendChild(hr);
    const body = el("tbody");
    model.policy().forEach(function (row) {
      const tr = el("tr");
      const action = el("th");
      action.scope = "row";
      action.textContent = row.label;
      tr.appendChild(action);
      [row.rule, row.rep, row.intern, row.agent].forEach(function (value, index) {
        const cell = el("td");
        cell.textContent = value;
        if (index === 1 && view.actor === "rep") cell.className = "on";
        if (index === 2 && view.actor === "intern") cell.className = "on";
        tr.appendChild(cell);
      });
      body.appendChild(tr);
    });
    table.appendChild(head);
    table.appendChild(body);
    policyEl.replaceChildren(table);
  }

  function paintList(root, items, empty) {
    root.replaceChildren();
    if (!items.length) {
      const li = el("li", "empty");
      li.textContent = empty;
      root.appendChild(li);
      return;
    }
    items.slice().reverse().forEach(function (item) {
      const li = el("li");
      li.textContent = item.text;
      root.appendChild(li);
    });
  }

  function paintTrace(view) {
    traceEl.replaceChildren();
    if (!view.runs.length) {
      const p = el("p", "empty");
      p.textContent = "No runs yet. The thread is waiting.";
      traceEl.appendChild(p);
      return;
    }
    view.runs.slice().reverse().forEach(function (run, index) {
      const wrap = el(index === 0 ? "article" : "details", "run");
      if (index !== 0) wrap.open = false;
      const title = (index === 0 ? el("h3") : el("summary"));
      title.textContent = run.id + " · " + run.kind + " · " + surfaceName(run.surface) + " · for " + person(run.actedFor);
      wrap.appendChild(title);
      const list = el("ol");
      run.steps.forEach(function (item) {
        const li = el("li");
        const kind = el("span", "kind");
        kind.textContent = item.kind;
        const text = el("span");
        text.textContent = item.text;
        li.appendChild(kind);
        li.appendChild(text);
        list.appendChild(li);
      });
      wrap.appendChild(list);
      traceEl.appendChild(wrap);
    });
  }

  function paint() {
    const picture = model.view(state);
    goalText.textContent = picture.goal.text;
    goalMetric.textContent = "Metric: " + picture.goal.metric;
    lensDesigned.textContent = picture.lenses.designed;
    lensObserved.textContent = picture.lenses.observed;
    lensGoverned.textContent = picture.lenses.governed;

    if (!picture.draft) {
      draftMeta.textContent = "No brief yet.";
      draftBody.textContent = "A new lead writes the first one. Until then the thread holds only the goal.";
    } else {
      draftMeta.textContent = picture.draft.id + " · " + picture.draft.leadName + " · " + picture.draft.status;
      draftBody.textContent = picture.draft.body;
    }

    if (!picture.checkpoint) {
      checkpointEl.textContent = "No checkpoint. The next wake starts from the goal.";
    } else {
      const point = picture.checkpoint;
      checkpointEl.textContent = "Checkpoint: " + point.leadName + ", " + point.draftId + ", " + point.status + ". Last surface: " + point.surface + ".";
    }

    lessonsEl.replaceChildren();
    if (!picture.lessons.length) {
      const li = el("li", "empty");
      li.textContent = "No lessons yet.";
      lessonsEl.appendChild(li);
    } else {
      picture.lessons.forEach(function (lesson) {
        const li = el("li");
        const scope = el("span", "scope");
        scope.textContent = lesson.scope;
        li.appendChild(scope);
        li.appendChild(document.createTextNode(" " + lesson.text));
        lessonsEl.appendChild(li);
      });
    }

    scoreEl.textContent = String(picture.score);
    meterBar.style.width = picture.score + "%";
    meter.setAttribute("aria-valuenow", String(picture.score));
    meter.setAttribute("aria-label", "Simulated eval, " + picture.score + " out of 100");
    evalNote.textContent = picture.note + " The number is a stand-in. It rises when a draft uses a stored lesson, and when a reply is tied to a send.";

    govLine.textContent = picture.governance
      ? "The wake buttons are events. These three actions run as the person selected. A deny in the table stops the action and writes a log line. Background wakes may draft. They may not send."
      : "The wake buttons are events. These three actions run as the person selected. The table stays visible, and a forbidden action goes through. The miss is logged as unenforced.";

    repBtn.setAttribute("aria-pressed", picture.actor === "rep" ? "true" : "false");
    internBtn.setAttribute("aria-pressed", picture.actor === "intern" ? "true" : "false");
    govOn.setAttribute("aria-pressed", picture.governance ? "true" : "false");
    govOff.setAttribute("aria-pressed", picture.governance ? "false" : "true");

    statusEl.textContent = status;
    paintTrace(picture);
    paintPolicy(picture);
    paintList(denialsEl, picture.denials, "No denied attempts.");
    paintList(auditEl, picture.audit, "No unenforced attempts.");
  }

  function apply(next, line) {
    state = next;
    status = line;
    paint();
  }

  document.getElementById("ev-lead").addEventListener("click", function () {
    const next = model.wake(state, "lead");
    const draft = next.drafts[next.drafts.length - 1];
    apply(next, "Woke on a new lead. Resumed the thread and wrote " + draft.id + " for " + draft.leadName + ".");
  });

  document.getElementById("ev-slack").addEventListener("click", function () {
    const next = model.wake(state, "slack");
    apply(next, "Woke on Slack, from Mara Voss. The voice lesson is in memory.");
  });

  document.getElementById("ev-reply").addEventListener("click", function () {
    const next = model.wake(state, "reply");
    const learned = next.lessons.some(function (lesson) { return lesson.id === "pricing"; });
    apply(next, learned
      ? "Woke on an email reply. The outcome was tied to a sent brief."
      : "Woke on an email reply. There was no sent brief to tie it to.");
  });

  document.getElementById("ev-heart").addEventListener("click", function () {
    const next = model.wake(state, "heartbeat");
    apply(next, "Heartbeat. Brief checked the goal and stayed quiet.");
  });

  repBtn.addEventListener("click", function () {
    apply(model.setActor(state, "rep"), "Asking as Mara Voss, rep.");
  });

  internBtn.addEventListener("click", function () {
    apply(model.setActor(state, "intern"), "Asking as Jules Adeyemi, intern.");
  });

  govOn.addEventListener("click", function () {
    apply(model.setGovernance(state, true), "Governance on. The table is enforced.");
  });

  govOff.addEventListener("click", function () {
    apply(model.setGovernance(state, false), "Governance off. The table is not enforced.");
  });

  document.querySelectorAll("[data-action]").forEach(function (button) {
    button.addEventListener("click", function () {
      const action = button.getAttribute("data-action");
      const beforeDenials = state.denials.length;
      const beforeAudit = state.audit.length;
      const next = model.act(state, action);
      let line;
      if (next.denials.length > beforeDenials) {
        line = "Denied. " + next.denials[next.denials.length - 1].text;
      } else if (next.audit.length > beforeAudit) {
        line = next.audit[next.audit.length - 1].text;
      } else {
        const run = next.runs[next.runs.length - 1];
        const last = run.steps[run.steps.length - 1];
        line = last.text;
      }
      apply(next, line);
    });
  });

  document.getElementById("reset").addEventListener("click", function () {
    state = model.create();
    status = "Thread reset. The goal remains. The memory is empty.";
    paint();
  });

  paint();
})();
