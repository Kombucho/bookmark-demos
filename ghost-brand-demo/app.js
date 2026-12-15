(function () {
  const Ghost = window.GhostBrand;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const taskInput = document.getElementById("task");
  const menuEl = document.getElementById("menu");
  const treeEl = document.getElementById("tree");
  const readerEl = document.getElementById("reader");
  const readerTitle = document.getElementById("reader-title");
  const transcriptEl = document.getElementById("transcript");
  const statusEl = document.getElementById("status");
  const gatherBtn = document.getElementById("gather");
  const pullBtn = document.getElementById("pull");
  const compareEl = document.getElementById("compare");
  const waitEl = document.getElementById("compare-wait");
  const checksEl = document.getElementById("checks");

  let timers = [];
  let selection = {};
  let menu = [];
  let pulled = false;
  let busy = false;
  let openId = "brand";

  function clearTimers() {
    timers.forEach(function (id) { clearTimeout(id); });
    timers = [];
  }

  function later(fn, ms) {
    if (reduce || ms <= 0) {
      fn();
      return;
    }
    timers.push(window.setTimeout(fn, ms));
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function currentIds() {
    return menu.map(function (row) { return row.id; }).filter(function (id) { return selection[id]; });
  }

  function chipFor(text) {
    document.querySelectorAll(".chips button").forEach(function (button) {
      button.setAttribute("aria-pressed", button.getAttribute("data-task") === text ? "true" : "false");
    });
  }

  function buildTree() {
    const groups = [
      { label: ".ghost/", ids: ["manifest", "brand", "glossary", "voice", "pay", "price", "empty"] },
      { label: "materials/", ids: ["tokens", "examples"] },
      { label: "checks/", ids: ["check-voice", "check-glossary", "check-situation", "check-tokens"] },
    ];
    groups.forEach(function (group) {
      const folder = document.createElement("p");
      folder.className = "folder";
      folder.textContent = group.label;
      treeEl.appendChild(folder);
      group.ids.forEach(function (id) {
        const file = Ghost.fileById(id);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "file" + (group.label === ".ghost/" ? "" : " nested");
        button.textContent = file.path.split("/").pop();
        button.dataset.id = id;
        button.addEventListener("click", function () { showFile(id); });
        treeEl.appendChild(button);
      });
    });
    showFile("brand");
  }

  function showFile(id) {
    const file = Ghost.fileById(id);
    if (!file) return;
    openId = id;
    readerTitle.textContent = file.path;
    readerEl.textContent = file.body;
    treeEl.querySelectorAll(".file").forEach(function (button) {
      if (button.dataset.id === id) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
  }

  function writeTranscript() {
    const lines = ["$ ghost gather"];
    menu.forEach(function (row) {
      lines.push((selection[row.id] ? "  [x] " : "  [ ] ") + row.path);
    });
    lines.push("  menu is complete — no rank");
    if (pulled) {
      lines.push("$ ghost pull");
      currentIds().forEach(function (id) {
        lines.push("  delivered " + Ghost.fileById(id).path);
      });
      lines.push("  no model call");
    }
    transcriptEl.textContent = lines.join("\n");
  }

  function paintMenu(visibleThrough) {
    menuEl.replaceChildren();
    menu.forEach(function (row, index) {
      const label = document.createElement("label");
      label.className = "node" + (index > visibleThrough ? " pending" : "");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !!selection[row.id];
      input.disabled = busy;
      input.addEventListener("change", function () {
        selection[row.id] = input.checked;
        writeTranscript();
        if (pulled) paintOutput();
        setStatus((input.checked ? "Ticked " : "Unticked ") + row.path + ". " + row.reason);
      });
      const path = document.createElement("span");
      path.className = "file-path";
      path.textContent = row.path;
      const reason = document.createElement("span");
      reason.className = "reason";
      reason.textContent = row.reason;
      label.append(input, path, reason);
      menuEl.appendChild(label);
    });
  }

  function paintCard(host, art, label, sub) {
    host.replaceChildren();
    const heading = document.createElement("p");
    heading.className = "stage-label";
    heading.textContent = label;
    const note = document.createElement("p");
    note.className = "stage-sub";
    note.textContent = sub;
    const spec = document.createElement("div");
    spec.className = "specimen " + (art.style.font === "serif" ? "serif" : "sans") + (art.style.shadow ? " shadow" : "");
    spec.style.setProperty("--paper-art", art.style.paper);
    spec.style.setProperty("--ink-art", art.style.ink);
    spec.style.setProperty("--accent", art.style.accent);
    spec.style.setProperty("--action", art.style.action);
    spec.style.setProperty("--line-art", art.style.line);
    spec.style.setProperty("--radius", art.style.radius + "px");

    function line(className, text) {
      if (!text) return;
      const el = document.createElement("p");
      el.className = className;
      el.textContent = text;
      spec.appendChild(el);
    }

    line("spec-kicker", art.kicker);
    if (art.badge) {
      const badge = document.createElement("p");
      badge.className = "badge";
      badge.textContent = art.badge;
      spec.appendChild(badge);
    }
    const title = document.createElement("h3");
    title.className = "spec-title";
    title.textContent = art.title;
    spec.appendChild(title);
    line("price", art.price);
    line("extra", art.extra);
    line("body", art.body);
    if (art.features && art.features.length) {
      const list = document.createElement("ul");
      list.className = "features";
      art.features.forEach(function (feature) {
        const item = document.createElement("li");
        item.textContent = feature;
        list.appendChild(item);
      });
      spec.appendChild(list);
    }
    line("example", art.exampleNote);
    if (art.illustration) {
      const picture = document.createElement("div");
      picture.className = "picture";
      picture.textContent = "Illustration of an empty box";
      spec.appendChild(picture);
    }
    const action = document.createElement("span");
    action.className = "action";
    action.textContent = art.action;
    spec.appendChild(action);
    line("meta", art.meta);
    line("signoff", art.signoff);
    if (art.stamps && art.stamps.length) {
      const stamps = document.createElement("ul");
      stamps.className = "stamps";
      art.stamps.forEach(function (id) {
        const item = document.createElement("li");
        const file = Ghost.fileById(id);
        item.textContent = file ? file.path : id;
        stamps.appendChild(item);
      });
      spec.appendChild(stamps);
    }
    if (art.applied && art.applied.length) line("applied", "Pulled: " + art.applied.join(", "));
    if (art.unused && art.unused.length) {
      const names = art.unused.map(function (id) { return Ghost.fileById(id).path; });
      line("unused", "Not used for this task: " + names.join(", "));
    }
    host.append(heading, note, spec);
  }

  function paintChecks(checks) {
    checksEl.replaceChildren();
    checks.forEach(function (check) {
      const item = document.createElement("li");
      item.className = check.pass ? "pass" : "fail";
      const mark = document.createElement("em");
      mark.textContent = check.pass ? "Pass" : "Fail";
      const name = document.createElement("strong");
      name.textContent = check.name;
      const detail = document.createElement("span");
      detail.textContent = check.detail;
      item.append(mark, name, detail);
      checksEl.appendChild(item);
    });
  }

  function paintOutput() {
    const result = Ghost.render(taskInput.value, currentIds());
    compareEl.hidden = false;
    waitEl.hidden = true;
    paintCard(document.getElementById("without"), result.without, "Without ghost", "The likeliest thing. Simulated.");
    paintCard(document.getElementById("with"), result.withGhost, "With ghost", "Restyled from the pull. Simulated.");
    paintChecks(result.checks);
    const failed = result.checks.filter(function (check) { return !check.pass; }).length;
    setStatus("ghost pull delivered " + result.pulled.length + " files. " + (failed ? failed + " checks fail." : "All four checks pass.") + " Both artifacts are simulated.");
  }

  function finishGather(pullAfter) {
    busy = false;
    paintMenu(menu.length);
    writeTranscript();
    pullBtn.disabled = false;
    gatherBtn.disabled = false;
    const n = currentIds().length;
    setStatus("Gather finished. The agent ticked " + n + " of " + menu.length + " files. ghost did not rank them.");
    if (pullAfter) doPull();
  }

  function runGather(pullAfter) {
    clearTimers();
    busy = true;
    pulled = false;
    compareEl.hidden = true;
    waitEl.hidden = false;
    checksEl.replaceChildren();
    gatherBtn.disabled = true;
    pullBtn.disabled = true;
    menu = Ghost.gather(taskInput.value);
    selection = {};
    menu.forEach(function (row) { selection[row.id] = false; });
    chipFor(taskInput.value.trim());
    paintMenu(-1);
    writeTranscript();
    setStatus("ghost gather is listing the whole menu. It does not rank.");
    const step = reduce ? 0 : 42;
    menu.forEach(function (row, index) {
      later(function () {
        const node = menuEl.children[index];
        if (node) node.classList.remove("pending");
      }, index * step);
    });
    let ticks = 0;
    const tickBase = menu.length * step + (reduce ? 0 : 70);
    menu.forEach(function (row, index) {
      if (!row.selected) return;
      const delay = tickBase + ticks * (reduce ? 0 : 110);
      ticks += 1;
      later(function () {
        selection[row.id] = true;
        const node = menuEl.children[index];
        if (node) {
          node.classList.add("live");
          const input = node.querySelector("input");
          if (input) input.checked = true;
        }
        writeTranscript();
        setStatus("Agent: " + row.reason);
      }, delay);
    });
    later(function () { finishGather(pullAfter); }, tickBase + ticks * (reduce ? 0 : 110) + 30);
  }

  function doPull() {
    if (!menu.length) return;
    pulled = true;
    writeTranscript();
    paintOutput();
  }

  document.querySelectorAll(".chips button").forEach(function (button) {
    button.addEventListener("click", function () {
      taskInput.value = button.getAttribute("data-task");
      runGather(false);
    });
  });

  taskInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") runGather(false);
  });

  gatherBtn.addEventListener("click", function () { runGather(false); });
  pullBtn.addEventListener("click", doPull);

  buildTree();
  runGather(true);
})();
