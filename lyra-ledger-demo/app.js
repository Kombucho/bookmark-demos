(function () {
  const Run = window.LyraRun;
  const chart = document.getElementById("chart");
  const scrub = document.getElementById("scrub");
  const scrubOut = document.getElementById("scrub-out");
  const meters = document.getElementById("meters");
  const stage = document.getElementById("stage");
  const ledger = document.getElementById("ledger");
  const statusEl = document.getElementById("status");
  const bannerEl = document.getElementById("banner");
  const playBtn = document.getElementById("play");
  const NS = "http://www.w3.org/2000/svg";

  const PAD = { l: 44, r: 14, t: 16, b: 32 };

  let index = 0;
  let divideFixed = false;
  let fileMode = "best";
  let valFixed = false;
  let playing = false;
  let timer = null;
  let lastEntry = "";
  let banner = "";

  function svg(name, attrs) {
    const node = document.createElementNS(NS, name);
    Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  function grouped(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function tokensLabel(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return Math.round(n / 1e6) + "M";
    return grouped(n);
  }

  function lossLabel(n) {
    if (n >= 10) return n.toFixed(1);
    return n.toFixed(2);
  }

  function tokensNow() {
    return Run.indexToTokens(index);
  }

  function opts() {
    return { divideFixed: divideFixed };
  }

  function xOf(tokens, width) {
    return PAD.l + (tokens / Run.AXIS_END) * (width - PAD.l - PAD.r);
  }

  function yMax() {
    return divideFixed ? 11 : 40;
  }

  function yOf(loss, height) {
    const max = yMax();
    const clipped = Math.max(0, Math.min(max, loss));
    return PAD.t + (1 - clipped / max) * (height - PAD.t - PAD.b);
  }

  function line(points) {
    return points.map(function (p, i) {
      return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1);
    }).join("");
  }

  function renderChart(snap) {
    const width = 800;
    const height = 300;
    while (chart.firstChild) chart.removeChild(chart.firstChild);
    chart.appendChild(svg("rect", {
      x: PAD.l, y: PAD.t,
      width: width - PAD.l - PAD.r,
      height: height - PAD.t - PAD.b,
      fill: "#2c241c",
    }));

    const sftX = xOf(Run.BUDGET, width);
    chart.appendChild(svg("rect", {
      x: sftX, y: PAD.t,
      width: Math.max(0, width - PAD.r - sftX),
      height: height - PAD.t - PAD.b,
      fill: "#3a2e24",
    }));

    (divideFixed ? [2, 4, 6, 8, 10] : [10, 20, 30, 40]).forEach(function (tick) {
      const y = yOf(tick, height);
      chart.appendChild(svg("line", {
        x1: PAD.l, x2: width - PAD.r, y1: y, y2: y,
        stroke: "#4a3d32", "stroke-width": 1,
      }));
      const label = svg("text", {
        x: PAD.l - 8, y: y + 4, "text-anchor": "end",
        fill: "#e4d5c3", "font-size": 11, "font-family": "ui-monospace, monospace",
      });
      label.textContent = String(tick);
      chart.appendChild(label);
    });

    const truth = [];
    const steps = 200;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Run.BUDGET;
      truth.push([xOf(t, width), yOf(Run.trueLoss(t), height)]);
    }
    chart.appendChild(svg("path", {
      d: line(truth), fill: "none", stroke: "#8fd0c6", "stroke-width": 2.4,
      "stroke-linejoin": "round", "stroke-linecap": "round",
    }));

    if (!divideFixed) {
      const entry = Run.entryById("illusion");
      const spike = [];
      for (let i = 0; i <= 28; i++) {
        const t = entry.start + (i / 28) * (entry.end - entry.start);
        spike.push([xOf(t, width), yOf(Run.displayedLoss(t, false), height)]);
      }
      chart.appendChild(svg("path", {
        d: line(spike), fill: "none", stroke: "#ff8b6a", "stroke-width": 2.6,
        "stroke-linejoin": "round", "stroke-linecap": "round",
      }));
      const label = svg("text", {
        x: xOf(Run.illusionAt, width),
        y: yOf(35.2, height) - 8,
        "text-anchor": "middle",
        fill: "#ff8b6a", "font-size": 13, "font-family": "ui-monospace, monospace",
      });
      label.textContent = "35.2";
      chart.appendChild(label);
    }

    Run.valPoints(valFixed).forEach(function (pt) {
      chart.appendChild(svg("circle", {
        cx: xOf(pt.tokens, width),
        cy: yOf(pt.loss, height),
        r: 2.3,
        fill: "#e7c98a",
      }));
    });

    Run.LEDGER.forEach(function (entry) {
      const active = snap.entry && snap.entry.id === entry.id;
      chart.appendChild(svg("circle", {
        cx: xOf(entry.seek, width),
        cy: height - PAD.b,
        r: active ? 5 : 3,
        fill: active ? "#ff8b6a" : "#e4d5c3",
      }));
    });

    const dx = xOf(Run.DRUNK_TOKENS, width);
    const dy = yOf(Run.trueLoss(Run.DRUNK_TOKENS), height);
    chart.appendChild(svg("path", {
      d: "M " + dx + " " + (dy - 6) + " L " + (dx + 5) + " " + dy + " L " + dx + " " + (dy + 6) + " L " + (dx - 5) + " " + dy + " Z",
      fill: "#f6f1e8",
    }));

    const cx = xOf(snap.tokens, width);
    chart.appendChild(svg("line", {
      x1: cx, x2: cx, y1: PAD.t, y2: height - PAD.b,
      stroke: "#f6f1e8", "stroke-width": 1.2, "stroke-dasharray": "3 4",
    }));

    const xLabels = [
      [0, "0", "middle"],
      [Run.DRUNK_TOKENS, "1.50B", "middle"],
      [Run.BUDGET, "6.40B", "end"],
    ];
    xLabels.forEach(function (pair) {
      const node = svg("text", {
        x: pair[2] === "end" ? xOf(pair[0], width) - 4 : xOf(pair[0], width),
        y: height - 8,
        "text-anchor": pair[2],
        fill: "#e4d5c3",
        "font-size": 11,
        "font-family": "ui-monospace, monospace",
      });
      node.textContent = pair[1];
      chart.appendChild(node);
    });
    const sftLabel = svg("text", {
      x: (xOf(Run.BUDGET, width) + (width - PAD.r)) / 2,
      y: PAD.t + 14,
      "text-anchor": "middle",
      fill: "#e4d5c3",
      "font-size": 11,
      "font-family": "ui-monospace, monospace",
    });
    sftLabel.textContent = "SFT";
    chart.appendChild(sftLabel);

    const hot = snap.illusion && !divideFixed;
    chart.setAttribute("aria-label", hot
      ? "Simulated loss curve. Dashboard reads " + lossLabel(snap.shown) + " while the true loss is " + lossLabel(snap.truth) + "."
      : "Simulated loss curve. True loss " + lossLabel(snap.truth) + " at " + tokensLabel(Math.min(snap.tokens, Run.BUDGET)) + " tokens.");
  }

  function meter(label, value, sub, hot, ok) {
    const card = document.createElement("div");
    card.className = "meter" + (hot ? " is-hot" : "") + (ok ? " is-ok" : "");
    const name = document.createElement("span");
    name.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = value;
    const em = document.createElement("em");
    em.textContent = sub;
    card.append(name, strong, em);
    return card;
  }

  function renderMeters(snap) {
    meters.replaceChildren();
    const hot = Math.abs(snap.shown - snap.truth) > 0.05;
    if (snap.pretrain) {
      meters.append(
        meter("Tokens", tokensLabel(snap.tokens), "of 6.40B", false, false),
        meter("Step", grouped(snap.step), "of " + grouped(Run.STEPS), false, false),
        meter("True loss", lossLabel(snap.truth), "ppl " + snap.perplexity.toFixed(2), false, false),
        meter("Dashboard", lossLabel(snap.shown), hot ? "8× the micro-steps" : "matches validation", hot, !hot && snap.illusion),
        meter("Hours", snap.hours.toFixed(1), "at 10,000 tok/s", false, false),
        meter("Energy", snap.kwh.toFixed(1) + " kWh", "57 spread evenly", false, false)
      );
    } else {
      meters.append(
        meter("Phase", "SFT", "after the 6.4B budget", false, false),
        meter("Pretrain", "done", lossLabel(snap.truth) + " nats held", false, false),
        meter("Dashboard", lossLabel(snap.shown), "pretrain figure", false, false),
        meter("Hours", snap.hours.toFixed(1), "pretrain, at the stated rate", false, false),
        meter("Energy", snap.kwh.toFixed(1) + " kWh", "the stated 57, fully counted", false, false),
        meter("Tail", "story", "not more pretrain tokens", false, false)
      );
    }
  }

  function bar(label, value, kind) {
    const row = document.createElement("div");
    row.className = "bar-row";
    const name = document.createElement("span");
    name.textContent = label;
    const track = document.createElement("div");
    track.className = "track " + kind;
    const fill = document.createElement("span");
    fill.style.width = Math.round(value * 100) + "%";
    track.appendChild(fill);
    const num = document.createElement("span");
    num.textContent = Math.round(value * 100) + "";
    row.append(name, track, num);
    return row;
  }

  function renderStage(view) {
    stage.replaceChildren();
    const ask = document.createElement("p");
    ask.className = "ask";
    ask.textContent = view.kind === "buckets"
      ? "SFT batch shapes"
      : "What is the capital of France?";
    const sample = document.createElement("p");
    sample.className = "sample" + (view.kind === "soup" ? " soup" : "");
    if (view.kind === "soup") sample.textContent = view.text;
    else if (view.kind === "buckets") sample.textContent = view.shapesBefore + " shapes, then " + view.shapesAfter + " buckets";
    else sample.textContent = view.beat.text;
    stage.append(ask, sample);

    if (view.kind === "buckets") {
      const row = document.createElement("div");
      row.className = "buckets";
      view.buckets.forEach(function (n) {
        const pill = document.createElement("span");
        pill.textContent = String(n);
        row.appendChild(pill);
      });
      stage.appendChild(row);
    }

    const chip = document.createElement("span");
    const documented = view.kind === "answer" && view.beat.source === "documented";
    const soupDoc = view.kind === "soup";
    chip.className = "chip " + (documented || soupDoc ? "doc" : "sim");
    chip.textContent = documented ? "README example" : soupDoc ? "Docs page output" : "Simulated";
    const note = document.createElement("p");
    note.className = "note";
    if (view.kind === "soup") note.textContent = view.entry.summary + " " + view.entry.fix;
    else if (view.kind === "buckets") note.textContent = "The six widths are the ledger’s buckets. " + view.shapesBefore + " is a simulated stand-in for “hundreds.” " + view.entry.fix;
    else note.textContent = view.beat.note;
    stage.append(chip, note);

    if (view.kind === "answer") {
      const bars = document.createElement("div");
      bars.className = "bars";
      bars.append(
        bar("Fluency", view.beat.fluency, "fluency"),
        bar("Fact", view.beat.fact, "fact")
      );
      const cap = document.createElement("p");
      cap.className = "note";
      cap.textContent = "Fluency and fact are simulated scores, so the drift is easy to see. They are not a benchmark.";
      stage.append(bars, cap);
    }
  }

  function renderLedger(snap) {
    ledger.replaceChildren();
    const ordered = Run.LEDGER.slice().sort(function (a, b) { return a.seek - b.seek; });
    ordered.forEach(function (entry) {
      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      if (snap.entry && snap.entry.id === entry.id) button.setAttribute("aria-current", "true");
      const num = document.createElement("span");
      num.className = "num";
      num.textContent = String(entry.n).padStart(2, "0");
      const title = document.createElement("strong");
      title.textContent = entry.title;
      const summary = document.createElement("p");
      summary.textContent = entry.summary;
      const where = document.createElement("p");
      where.className = "where";
      where.textContent = entry.placement;
      button.append(num, title, summary, where);
      button.addEventListener("click", function () {
        index = Run.tokensToIndex(entry.seek);
        banner = "";
        setPlaying(false);
        render();
      });
      li.appendChild(button);
      ledger.appendChild(li);
    });
  }

  function statusFor(snap, view) {
    if (view.kind === "soup") return "Punctuation soup, quoted from the docs page. Reserved ids 3 and 4 were skipped.";
    if (view.kind === "buckets") return "Six static lengths. The count of 240 shapes is simulated.";
    if (snap.illusion && !divideFixed) {
      return "Dashboard " + lossLabel(snap.shown) + ", true loss " + lossLabel(snap.truth) + ". The accumulator counted eight micro-steps and the UI divided once.";
    }
    if (snap.entry && snap.entry.id === "rewind") {
      return "Flat stretch. Resume from best.pt jumps back 20,000 steps. last.pt stays.";
    }
    if (snap.entry) return snap.entry.title + ". " + snap.entry.placement;
    if (!snap.pretrain) return "Story space after the 6.4B budget, for the two SFT bugs.";
    if (snap.beat && snap.beat.source === "documented") return "1.5B tokens. The README’s Luxembourg line.";
    return "Between marks. The line is the simulated curve.";
  }

  function render() {
    const snap = Run.snapshot(tokensNow(), opts());
    const view = Run.stage(snap.tokens);
    scrub.value = String(index);
    scrub.setAttribute("aria-valuenow", String(index));
    scrub.setAttribute("aria-valuetext", snap.pretrain ? tokensLabel(snap.tokens) + " tokens" : "SFT band");
    scrubOut.textContent = snap.pretrain ? tokensLabel(snap.tokens) : "SFT band";
    renderChart(snap);
    renderMeters(snap);
    renderStage(view);
    renderLedger(snap);
    statusEl.textContent = statusFor(snap, view);
    bannerEl.hidden = !banner;
    bannerEl.textContent = banner;
  }

  function setPlaying(next) {
    playing = next;
    if (timer) clearTimeout(timer);
    timer = null;
    playBtn.setAttribute("aria-pressed", playing ? "true" : "false");
    playBtn.textContent = playing ? "Pause" : "Play";
    if (playing) {
      if (index >= Run.UI_STEPS) index = 0;
      lastEntry = (Run.snapshot(tokensNow(), opts()).entry || {}).id || "";
      timer = setTimeout(tick, 40);
    }
  }

  function tick() {
    if (!playing) return;
    if (index >= Run.UI_STEPS) {
      setPlaying(false);
      render();
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    index = Math.min(Run.UI_STEPS, index + (reduce ? 100 : 5));
    const id = (Run.activeAt(tokensNow()) || {}).id || "";
    render();
    const pause = !reduce && id && id !== lastEntry;
    if (id) lastEntry = id;
    timer = setTimeout(tick, pause ? 700 : (reduce ? 260 : 36));
  }

  function press(id, on) {
    document.getElementById(id).setAttribute("aria-pressed", on ? "true" : "false");
  }

  scrub.addEventListener("input", function () {
    index = Number(scrub.value);
    banner = "";
    setPlaying(false);
    render();
  });

  playBtn.addEventListener("click", function () { setPlaying(!playing); });

  document.getElementById("reset").addEventListener("click", function () {
    index = 0;
    divideFixed = false;
    fileMode = "best";
    valFixed = false;
    banner = "";
    press("bug-on", true);
    press("bug-off", false);
    press("file-best", true);
    press("file-last", false);
    press("val-fresh", true);
    press("val-fixed", false);
    setPlaying(false);
    render();
  });

  document.getElementById("bug-on").addEventListener("click", function () {
    divideFixed = false;
    press("bug-on", true);
    press("bug-off", false);
    render();
  });
  document.getElementById("bug-off").addEventListener("click", function () {
    divideFixed = true;
    press("bug-on", false);
    press("bug-off", true);
    render();
  });
  document.getElementById("file-best").addEventListener("click", function () {
    fileMode = "best";
    press("file-best", true);
    press("file-last", false);
  });
  document.getElementById("file-last").addEventListener("click", function () {
    fileMode = "last";
    press("file-best", false);
    press("file-last", true);
  });
  document.getElementById("val-fresh").addEventListener("click", function () {
    valFixed = false;
    press("val-fresh", true);
    press("val-fixed", false);
    render();
  });
  document.getElementById("val-fixed").addEventListener("click", function () {
    valFixed = true;
    press("val-fresh", false);
    press("val-fixed", true);
    render();
  });
  document.getElementById("resume").addEventListener("click", function () {
    const result = Run.resumeFrom(tokensNow(), fileMode);
    index = Run.tokensToIndex(result.tokens);
    if (result.rewound) {
      banner = "best.pt rewound " + grouped(result.lostSteps) + " steps, " + tokensLabel(result.lostTokens) + " tokens. The write-up says " + result.lostHoursStated + " hours. At 10,000 tok/s those steps are " + result.lostHoursAtRate.toFixed(1) + " hours.";
    } else if (fileMode === "last") {
      banner = "last.pt keeps this step. The docs page says that file is written every 500 steps, and resume prefers it.";
    } else {
      banner = "best.pt is current here, so resume stays on this step.";
    }
    setPlaying(false);
    render();
  });

  render();
})();
