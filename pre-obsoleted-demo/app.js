(function () {
  const Gain = window.Preobsol;
  const chart = document.getElementById("chart");
  const cap = document.getElementById("cap");
  const capOut = document.getElementById("cap-out");
  const figure = document.getElementById("gain-figure");
  const title = document.getElementById("verdict-title");
  const body = document.getElementById("verdict-body");
  const readout = document.querySelector(".readout");
  const phases = document.getElementById("phases");
  const releases = document.getElementById("release-list");
  const vignette = document.getElementById("vignette");
  const playBtn = document.getElementById("play");
  const NS = "http://www.w3.org/2000/svg";

  const PAD = { l: 40, r: 16, t: 16, b: 32 };
  let value = 0;
  let playing = false;
  let timer = null;

  function svg(name, attrs) {
    const node = document.createElementNS(NS, name);
    Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  function xOf(c, width) {
    return PAD.l + c * (width - PAD.l - PAD.r);
  }

  function yOf(score, height) {
    const s = Math.max(0, Math.min(1, score));
    return PAD.t + (1 - s) * (height - PAD.t - PAD.b);
  }

  function renderChart(c) {
    const width = 800;
    const height = 340;
    while (chart.firstChild) chart.removeChild(chart.firstChild);
    const pts = Gain.series(80);
    const top = [];
    const bottom = [];
    pts.forEach(function (pt) {
      top.push([xOf(pt.c, width), yOf(pt.scaffold, height)]);
      bottom.push([xOf(pt.c, width), yOf(pt.bare, height)]);
    });
    const poly = top.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ")
      + " " + bottom.slice().reverse().map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
    chart.appendChild(svg("polygon", { points: poly, fill: "rgba(31, 111, 106, 0.18)" }));

    function path(pairs) {
      return pairs.map(function (p, i) {
        return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1);
      }).join("");
    }
    chart.appendChild(svg("path", {
      d: path(bottom), fill: "none", stroke: "#8a5a44", "stroke-width": 2.4,
      "stroke-linejoin": "round", "stroke-linecap": "round",
    }));
    chart.appendChild(svg("path", {
      d: path(top), fill: "none", stroke: "#1f6f6a", "stroke-width": 2.4,
      "stroke-linejoin": "round", "stroke-linecap": "round",
    }));

    const stop = Gain.stopCapability();
    const sx = xOf(stop, width);
    chart.appendChild(svg("line", {
      x1: sx, x2: sx, y1: PAD.t, y2: height - PAD.b,
      stroke: "#1c1915", "stroke-width": 1, "stroke-dasharray": "3 4",
    }));
    const stopLabel = svg("text", {
      x: sx + 6, y: PAD.t + 14,
      fill: "#1c1915", "font-size": 12, "font-family": "Segoe UI, system-ui, sans-serif",
    });
    stopLabel.textContent = "Stop";
    chart.appendChild(stopLabel);

    [0, 0.5, 1].forEach(function (tick) {
      const y = yOf(tick, height);
      chart.appendChild(svg("line", {
        x1: PAD.l, x2: width - PAD.r, y1: y, y2: y,
        stroke: "#eadfce", "stroke-width": 1,
      }));
      const label = svg("text", {
        x: PAD.l - 8, y: y + 4, "text-anchor": "end",
        fill: "#5c534a", "font-size": 11, "font-family": "ui-monospace, monospace",
      });
      label.textContent = tick.toFixed(1);
      chart.appendChild(label);
    });

    const cx = xOf(c, width);
    chart.appendChild(svg("line", {
      x1: cx, x2: cx, y1: PAD.t, y2: height - PAD.b,
      stroke: "#1c1915", "stroke-width": 1.4,
    }));
    chart.appendChild(svg("circle", {
      cx: cx, cy: yOf(Gain.scaffoldScore(c), height), r: 4.5, fill: "#1f6f6a",
    }));
    chart.appendChild(svg("circle", {
      cx: cx, cy: yOf(Gain.bareScore(c), height), r: 4.5, fill: "#8a5a44",
    }));

    const pct = Math.round(Gain.gainFraction(c) * 100);
    chart.setAttribute("aria-label", "Illustrative chart. Scaffolding gain is " + pct + " percent of the starting gap.");
  }

  function renderPhases(c) {
    phases.replaceChildren();
    Gain.phaseRows(c).forEach(function (row) {
      const li = document.createElement("li");
      li.className = "phase" + (row.kind === "gate" ? " gate" : "");
      const text = document.createElement("div");
      const name = document.createElement("b");
      name.textContent = row.name;
      const detail = document.createElement("span");
      detail.textContent = row.detail;
      text.append(name, detail);
      const track = document.createElement("div");
      track.className = "track";
      track.setAttribute("role", "img");
      track.setAttribute("aria-label", row.name + " " + Math.round(row.remain * 100) + " percent remaining");
      const fill = document.createElement("i");
      fill.style.width = Math.round(row.remain * 100) + "%";
      track.appendChild(fill);
      li.append(text, track);
      phases.appendChild(li);
    });
  }

  function renderReleases(c) {
    releases.replaceChildren();
    Gain.RELEASES.forEach(function (release) {
      const li = document.createElement("li");
      const past = c + 1e-9 >= release.at;
      li.className = "release" + (past ? " is-past" : "");
      const name = document.createElement("strong");
      name.textContent = release.name;
      const when = document.createElement("em");
      when.textContent = past ? "Overtaken · " + release.when : release.when;
      const note = document.createElement("p");
      note.textContent = release.note;
      li.append(name, when, note);
      releases.appendChild(li);
    });
  }

  function render() {
    const c = value / 100;
    const call = Gain.verdict(c);
    const pct = Math.round(Gain.gainFraction(c) * 100);
    cap.value = String(value);
    cap.setAttribute("aria-valuenow", String(value));
    cap.setAttribute("aria-valuetext", call.title + ", gain " + pct + " percent");
    capOut.textContent = pct + "% gain";
    figure.textContent = pct + "%";
    title.textContent = call.title;
    body.textContent = call.body;
    readout.dataset.state = call.id;
    vignette.textContent = Gain.vignette(c);
    renderChart(c);
    renderPhases(c);
    renderReleases(c);
  }

  function setPlaying(next) {
    playing = next;
    if (timer) clearTimeout(timer);
    timer = null;
    playBtn.setAttribute("aria-pressed", playing ? "true" : "false");
    playBtn.textContent = playing ? "Pause" : "Play";
    if (playing) {
      if (value >= 100) value = 0;
      timer = setTimeout(tick, 30);
    }
  }

  function tick() {
    if (!playing) return;
    if (value >= 100) {
      setPlaying(false);
      render();
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    value = Math.min(100, value + (reduce ? 25 : 1));
    render();
    timer = setTimeout(tick, reduce ? 280 : 40);
  }

  cap.addEventListener("input", function () {
    value = Number(cap.value);
    setPlaying(false);
    render();
  });
  playBtn.addEventListener("click", function () { setPlaying(!playing); });
  document.getElementById("reset").addEventListener("click", function () {
    value = 0;
    setPlaying(false);
    render();
  });

  render();
})();
