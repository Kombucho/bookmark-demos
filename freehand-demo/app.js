(function () {
  const Sim = window.FreehandSim;
  const columns = {
    preset: document.getElementById("col-preset"),
    freehand: document.getElementById("col-freehand"),
  };
  const tasksEl = document.getElementById("tasks");
  const briefEl = document.getElementById("brief");
  const strengthEl = document.getElementById("strength");
  const strengthName = document.getElementById("strength-name");
  const strengthHint = document.getElementById("strength-hint");
  const lessonEl = document.getElementById("lesson");
  const versusEl = document.getElementById("versus");
  const stepBtn = document.getElementById("step");
  const playBtn = document.getElementById("play");
  const resetBtn = document.getElementById("reset");

  const SCALE = { tokens: 10000, cost: 0.8, sec: 200 };
  let taskId = Sim.TASKS[0].id;
  let step = 0;
  let timer = null;
  let runs = {};

  function money(n) {
    return "$" + n.toFixed(2);
  }

  function clock(sec) {
    if (sec < 60) return sec + "s";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + "m " + (s < 10 ? "0" : "") + s + "s";
  }

  function pct(value, max) {
    return Math.max(0, Math.min(100, (value / max) * 100));
  }

  function opsLine(turn) {
    if (!turn) return "";
    let added = 0;
    let dropped = 0;
    let summarized = 0;
    turn.ops.forEach(function (op) {
      if (op.op === "add") added += 1;
      if (op.op === "drop") dropped += op.ids.length;
      if (op.op === "summarize") {
        summarized += op.ids.length;
        added += 1;
      }
    });
    const parts = [];
    if (added) parts.push("added " + added);
    if (summarized) parts.push("summarized " + summarized);
    if (dropped) parts.push("dropped " + dropped);
    return parts.join(" · ");
  }

  function shell(harness, titleId, kicker, title, blurb) {
    const article = columns[harness];
    article.innerHTML = "";
    const head = document.createElement("header");
    head.className = "col-head";
    head.innerHTML =
      '<p class="kicker"></p><h2></h2><p class="blurb"></p><p class="outcome" data-outcome></p>';
    head.querySelector(".kicker").textContent = kicker;
    const h2 = head.querySelector("h2");
    h2.id = titleId;
    h2.textContent = title;
    head.querySelector(".blurb").textContent = blurb;
    article.appendChild(head);

    const meters = document.createElement("div");
    meters.className = "meters";
    meters.innerHTML =
      '<p class="meter"><span>Context</span><strong data-tokens>0</strong><i data-bar="tokens"></i></p>' +
      '<p class="meter"><span>Cost</span><strong data-cost>$0.00</strong><i data-bar="cost"></i></p>' +
      '<p class="meter"><span>Time</span><strong data-sec>0s</strong><i data-bar="sec"></i></p>';
    article.appendChild(meters);

    const tools = document.createElement("ul");
    tools.className = "tools";
    tools.setAttribute("data-tools", "");
    article.appendChild(tools);

    const term = document.createElement("div");
    term.className = "term";
    term.innerHTML =
      '<p class="who" data-who>Waiting</p>' +
      '<p class="say" data-say></p>' +
      '<pre class="cmd" data-cmd></pre>' +
      '<pre class="result" data-result></pre>';
    article.appendChild(term);

    const contextHead = document.createElement("div");
    contextHead.className = "context-head";
    contextHead.innerHTML = "<h3>Context</h3><p data-ops></p>";
    article.appendChild(contextHead);

    const context = document.createElement("ol");
    context.className = "context";
    context.setAttribute("data-context", "");
    article.appendChild(context);

    const details = document.createElement("details");
    details.className = "prompt";
    const summary = document.createElement("summary");
    summary.textContent = "Prompt";
    const prompt = document.createElement("p");
    prompt.setAttribute("data-prompt", "");
    details.appendChild(summary);
    details.appendChild(prompt);
    article.appendChild(details);
  }

  shell(
    "preset",
    "preset-title",
    "Preset workflow",
    "Plan, then search, edit, test",
    "Eight tools sit in the prompt. The steps are required. Past a budget, the harness summarizes context itself."
  );
  shell(
    "freehand",
    "free-title",
    "Freehand",
    "One bash tool",
    "A short prompt, a shell, and a transcript the model can delete, shorten, or reorder."
  );

  function loadRuns() {
    runs = {
      preset: Sim.buildRun(taskId, "preset", Number(strengthEl.value)),
      freehand: Sim.buildRun(taskId, "freehand", Number(strengthEl.value)),
    };
  }

  function renderTasks() {
    tasksEl.innerHTML = "";
    Sim.TASKS.forEach(function (task) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = task.name;
      button.setAttribute("aria-pressed", task.id === taskId ? "true" : "false");
      button.addEventListener("click", function () {
        taskId = task.id;
        stop();
        step = 0;
        loadRuns();
        renderTasks();
        paint();
      });
      tasksEl.appendChild(button);
    });
  }

  function fillColumn(harness) {
    const run = runs[harness];
    const frame = Sim.play(run, step);
    const root = columns[harness];
    const outcome = root.querySelector("[data-outcome]");
    if (!frame.done) {
      outcome.textContent = frame.step === 0 ? "Not started" : "Turn " + frame.step + " of " + frame.total;
      outcome.dataset.state = "run";
    } else if (frame.outcome.solved) {
      outcome.textContent = "Solved · " + frame.outcome.score;
      outcome.dataset.state = "solved";
    } else {
      outcome.textContent = "Missed · " + frame.outcome.score;
      outcome.dataset.state = "missed";
    }

    root.querySelector("[data-tokens]").textContent = frame.tokens.toLocaleString("en-US");
    root.querySelector("[data-cost]").textContent = money(frame.cost);
    root.querySelector("[data-sec]").textContent = clock(frame.sec);
    root.querySelector('[data-bar="tokens"]').style.width = pct(frame.tokens, SCALE.tokens) + "%";
    root.querySelector('[data-bar="cost"]').style.width = pct(frame.cost, SCALE.cost) + "%";
    root.querySelector('[data-bar="sec"]').style.width = pct(frame.sec, SCALE.sec) + "%";

    const tools = root.querySelector("[data-tools]");
    tools.innerHTML = "";
    run.tools.forEach(function (name) {
      const li = document.createElement("li");
      li.textContent = name;
      tools.appendChild(li);
    });

    const who = root.querySelector("[data-who]");
    const say = root.querySelector("[data-say]");
    const cmd = root.querySelector("[data-cmd]");
    const result = root.querySelector("[data-result]");
    if (!frame.turn) {
      who.textContent = "Before the task";
      say.textContent = "The blocks below are what the model can see. Nothing has run.";
      cmd.textContent = "";
      result.textContent = "";
    } else {
      who.textContent = frame.turn.actor === "harness" ? "Harness" : "Model · " + frame.turn.call;
      say.textContent = frame.turn.say;
      cmd.textContent = frame.turn.cmd ? (frame.turn.call === "bash" ? "$ " : "") + frame.turn.cmd : "";
      result.textContent = frame.turn.result;
    }

    root.querySelector("[data-ops]").textContent = frame.turn
      ? opsLine(frame.turn) || "Context unchanged"
      : "Starts at " + Sim.tokensOf(run.blocks).toLocaleString("en-US") + " tokens";

    const list = root.querySelector("[data-context]");
    list.innerHTML = "";
    frame.blocks.forEach(function (block) {
      const li = document.createElement("li");
      li.dataset.kind = block.kind;
      if (frame.freshIds.indexOf(block.id) !== -1) li.className = "is-new";
      const top = document.createElement("div");
      top.className = "block-top";
      const kind = document.createElement("span");
      kind.className = "kind";
      kind.textContent = block.kind;
      const title = document.createElement("strong");
      title.textContent = block.title;
      const tokens = document.createElement("b");
      tokens.textContent = block.tokens.toLocaleString("en-US");
      top.appendChild(kind);
      top.appendChild(title);
      top.appendChild(tokens);
      const text = document.createElement("p");
      text.textContent = block.text;
      li.appendChild(top);
      li.appendChild(text);
      list.appendChild(li);
    });

    root.querySelector("[data-prompt]").textContent = run.prompt;
    if (frame.done) {
      const note = document.createElement("li");
      note.className = "end-note";
      note.textContent = frame.outcome.note;
      list.appendChild(note);
    }
    const fresh = list.querySelector(".is-new") || (frame.done ? list.querySelector(".end-note") : null);
    if (fresh) {
      const listRect = list.getBoundingClientRect();
      const freshRect = fresh.getBoundingClientRect();
      list.scrollTop += freshRect.top - listRect.top - 8;
    }
  }

  function paint() {
    const level = Sim.STRENGTHS[Number(strengthEl.value)];
    strengthName.textContent = level.name;
    strengthEl.setAttribute("aria-valuenow", String(level.value));
    strengthHint.textContent = level.hint;
    const task = Sim.TASKS.filter(function (item) { return item.id === taskId; })[0];
    briefEl.textContent = task.brief;
    lessonEl.textContent = level.name + ". " + runs.preset.lesson;
    fillColumn("preset");
    fillColumn("freehand");

    const maxStep = Math.max(runs.preset.turns.length, runs.freehand.turns.length);
    const done = step >= maxStep;
    stepBtn.disabled = done;
    playBtn.textContent = done ? "Replay" : timer ? "Pause" : "Play";
    playBtn.setAttribute("aria-pressed", timer ? "true" : "false");

    const left = Sim.play(runs.preset, step);
    const right = Sim.play(runs.freehand, step);
    if (left.done && right.done) {
      versusEl.textContent =
        "Preset " + (left.outcome.solved ? "solved" : "missed") + " in " + clock(left.sec) + " at " + money(left.cost) +
        ", " + left.tokens.toLocaleString("en-US") + " tokens in context. Freehand " +
        (right.outcome.solved ? "solved" : "missed") + " in " + clock(right.sec) + " at " + money(right.cost) +
        ", " + right.tokens.toLocaleString("en-US") + " tokens.";
    } else {
      versusEl.textContent =
        "Preset turn " + Math.min(step, left.total) + " of " + left.total +
        ". Freehand turn " + Math.min(step, right.total) + " of " + right.total + ".";
    }
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function advance() {
    const maxStep = Math.max(runs.preset.turns.length, runs.freehand.turns.length);
    if (step >= maxStep) return false;
    step += 1;
    paint();
    return step < maxStep;
  }

  stepBtn.addEventListener("click", function () {
    stop();
    advance();
    paint();
  });

  playBtn.addEventListener("click", function () {
    const maxStep = Math.max(runs.preset.turns.length, runs.freehand.turns.length);
    if (step >= maxStep) {
      step = 0;
      paint();
    }
    if (timer) {
      stop();
      paint();
      return;
    }
    timer = setInterval(function () {
      if (!advance()) {
        stop();
        paint();
      }
    }, 750);
    paint();
  });

  resetBtn.addEventListener("click", function () {
    stop();
    step = 0;
    loadRuns();
    paint();
  });

  strengthEl.addEventListener("input", function () {
    stop();
    step = 0;
    loadRuns();
    paint();
  });

  renderTasks();
  loadRuns();
  paint();
})();
