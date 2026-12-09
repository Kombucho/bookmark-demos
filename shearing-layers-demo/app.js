(function () {
  const model = window.ShearingLayers;
  const whenEl = document.getElementById("when");
  const slider = document.getElementById("day");
  const playBtn = document.getElementById("play");
  const buildingEl = document.getElementById("building");
  const brandEl = document.getElementById("brand");
  const countEl = document.getElementById("count");
  const costEl = document.getElementById("cost-line");
  const quarterEl = document.getElementById("quarter");
  const diffEl = document.getElementById("diff");
  const seamNote = document.getElementById("seam-note");
  const filesEl = document.getElementById("files");
  const gridEl = document.getElementById("grid");
  const handoffBtn = document.getElementById("mode-handoff");
  const tokensBtn = document.getElementById("mode-tokens");
  const seamsBtn = document.getElementById("seams");
  const leaksBtn = document.getElementById("leaks");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let day = 0;
  let mode = "handoff";
  let showSeams = false;
  let leaks = false;
  let playing = false;
  let timer = 0;

  slider.max = String(model.SPAN_DAYS);
  slider.setAttribute("aria-valuemax", String(model.SPAN_DAYS));

  const buildingNodes = mount(buildingEl, model.BUILDING, "building");
  const brandNodes = mount(brandEl, model.BRAND, "brand");
  const cells = mountGrid();

  function el(name, className) {
    const node = document.createElement(name);
    if (className) node.className = className;
    return node;
  }

  function mount(root, layers, kind) {
    const nodes = {};
    layers.forEach(function (layer, index) {
      const band = el("article", "band");
      band.dataset.id = layer.id;
      const name = el("div", "band-name");
      const title = el("h3");
      title.textContent = layer.name;
      const pace = el("p", "pace");
      pace.textContent = layer.pace;
      name.appendChild(title);
      name.appendChild(pace);
      if (layer.maps) {
        const maps = el("p", "maps");
        maps.textContent = layer.maps;
        name.appendChild(maps);
      }
      const drawing = el("div", "drawing");
      drawing.dataset.motif = layer.id;
      fillDrawing(drawing, kind, layer.id);
      const caption = el("p", "caption");
      const changes = el("p", "changes");
      const num = el("b", "num");
      const unit = el("span", "unit");
      changes.appendChild(num);
      changes.appendChild(unit);
      band.appendChild(name);
      band.appendChild(drawing);
      band.appendChild(caption);
      band.appendChild(changes);
      root.appendChild(band);
      nodes[layer.id] = { band: band, drawing: drawing, caption: caption, num: num, unit: unit };
      if (kind === "brand" && index < layers.length - 1) {
        const joint = el("p", "joint");
        joint.dataset.after = layer.id;
        joint.hidden = true;
        root.appendChild(joint);
        nodes[layer.id].joint = joint;
      }
    });
    return nodes;
  }

  function fillDrawing(drawing, kind, id) {
    if (kind === "building" && id === "stuff") {
      for (let i = 0; i < 5; i++) drawing.appendChild(el("i", "object"));
      return;
    }
    if (kind === "building" && id === "space") {
      const rooms = el("div", "rooms");
      for (let i = 0; i < 3; i++) rooms.appendChild(el("i"));
      drawing.appendChild(rooms);
      return;
    }
    if (kind === "building" && id === "services") {
      drawing.appendChild(el("div", "pipes"));
      return;
    }
    if (kind === "building" && id === "structure") {
      drawing.appendChild(el("div", "bay"));
      drawing.appendChild(el("div", "bay"));
      return;
    }
    if (kind === "building" && id === "site") {
      drawing.appendChild(el("div", "ground"));
      return;
    }
    if (kind === "brand" && id === "identity") {
      drawing.appendChild(el("div", "mark"));
      drawing.appendChild(el("p", "wordmark"));
      return;
    }
    if (kind === "brand" && id === "tokens") {
      const row = el("div", "swatches");
      row.appendChild(el("span", "chip ink"));
      row.appendChild(el("span", "chip accent"));
      row.appendChild(el("span", "chip paper"));
      drawing.appendChild(row);
      drawing.appendChild(el("span", "fake-btn"));
      return;
    }
    if (kind === "brand" && id === "pages") {
      const wire = el("div", "wire");
      for (let i = 0; i < 4; i++) wire.appendChild(el("i"));
      drawing.appendChild(wire);
      return;
    }
    if (kind === "brand" && id === "content") {
      drawing.appendChild(el("p", "headline"));
    }
  }

  function mountGrid() {
    const list = [];
    for (let i = 0; i < model.PAGE_COUNT; i++) {
      const cell = el("div", "cell");
      cell.setAttribute("role", "listitem");
      const num = el("span", "cell-num");
      num.textContent = String(i + 1);
      const flag = el("span", "cell-flag");
      cell.appendChild(num);
      cell.appendChild(flag);
      gridEl.appendChild(cell);
      list.push({ cell: cell, flag: flag, file: model.pageFile(i) });
    }
    return list;
  }

  function paintBuilding(layer) {
    const node = buildingNodes[layer.id];
    const face = layer.face;
    node.caption.textContent = face.caption;
    node.num.textContent = String(layer.changes);
    node.unit.textContent = layer.changes === 1 ? " swap" : " swaps";
    node.drawing.dataset.phase = String(face.phase);
    if (layer.id === "skin") {
      node.drawing.style.background = face.swatch;
      node.band.style.boxShadow = "inset 4px 0 " + face.swatch;
    }
    if (layer.id === "site") node.drawing.style.background = face.swatch;
    if (layer.id === "services") {
      const pipes = node.drawing.querySelector(".pipes");
      pipes.style.backgroundPositionX = (face.phase * 18) + "px";
    }
    if (layer.id === "space" && face.rooms) {
      const bars = node.drawing.querySelectorAll(".rooms i");
      face.rooms.forEach(function (grow, index) { bars[index].style.flexGrow = String(grow); });
    }
    if (layer.id === "stuff" && face.objects) {
      const bits = node.drawing.querySelectorAll(".object");
      face.objects.forEach(function (slot, index) {
        bits[index].style.left = slot.x + "%";
        bits[index].style.top = slot.y + "%";
      });
    }
  }

  function paintBrand(layer) {
    const node = brandNodes[layer.id];
    const face = layer.face;
    node.caption.textContent = face.caption;
    node.num.textContent = String(layer.changes);
    node.unit.textContent = layer.changes === 1 ? " swap" : " swaps";
    if (layer.id === "identity") {
      node.drawing.querySelector(".mark").dataset.mark = face.mark;
      node.drawing.querySelector(".wordmark").textContent = face.nameplate;
    }
    if (layer.id === "tokens") {
      node.drawing.style.setProperty("--ink", face.ink);
      node.drawing.style.setProperty("--accent", face.accent);
      node.drawing.style.setProperty("--paper", face.paper);
      node.band.style.boxShadow = "inset 4px 0 " + face.accent;
      const button = node.drawing.querySelector(".fake-btn");
      button.textContent = face.caption.split(",")[0];
    }
    if (layer.id === "pages") node.drawing.querySelector(".wire").dataset.layout = face.layout;
    if (layer.id === "content") node.drawing.querySelector(".headline").textContent = face.headline;
    if (node.joint) {
      const joint = model.joints(mode, leaks).find(function (item) { return item.after === layer.id; });
      node.joint.hidden = false;
      node.joint.dataset.state = joint.state;
      node.joint.textContent = joint.text;
    }
  }

  function fileLine(report) {
    if (report.mode === "handoff") {
      return "pages/01.html\n  " + report.pageLine + "\n\nThe same declaration is in the other 39 pages. The PDF and the PNGs are the source the pages were copied from.";
    }
    let text = "tokens.css\n  " + report.line + "\n\npages/01.html\n  " + report.pageLine;
    report.seams.forEach(function (seam) {
      text += "\n\n" + seam.file + "\n  " + report.hardLine + "  /* pasted */";
    });
    text += "\n\nComponents read var(--ink). They are not in the edit count.";
    return text;
  }

  function paintCost(report) {
    const noun = report.count === 1 ? "file" : "files";
    const modeName = report.mode === "handoff" ? "Skin-only handoff" : "Brand-as-code kit";
    const label = report.count + " " + noun;
    if (countEl.textContent !== label) countEl.textContent = label;
    quarterEl.textContent = report.palette.name + " · " + report.ink;
    if (report.mode === "handoff") {
      costEl.textContent = "The colour " + report.ink + " is written into each of the forty pages. Shipping this quarter means editing every one of them.";
    } else if (report.seams.length) {
      costEl.textContent = "The token line carries " + report.ink + ". Three pages still paste the hex, so they are edited too.";
    } else {
      costEl.textContent = "The token line carries " + report.ink + ". The forty pages read var(--ink). Shipping this quarter means editing that one line.";
    }
    diffEl.textContent = fileLine(report);
    const joint = model.joints(mode, leaks).find(function (item) { return item.after === "pages"; });
    if (showSeams && report.seams.length) seamNote.textContent = joint.text + " The seams are marked on the files below.";
    else if (showSeams) seamNote.textContent = joint.text + " The pages below read the token.";
    else seamNote.textContent = joint.text;
    filesEl.replaceChildren();
    report.touched.forEach(function (file) {
      const item = el("li");
      item.textContent = file;
      const seam = report.seams.some(function (entry) { return entry.file === file; });
      if (showSeams && (report.mode === "handoff" || seam)) item.className = "marked";
      filesEl.appendChild(item);
    });
    const seamSet = {};
    report.seams.forEach(function (seam) { seamSet[seam.file] = true; });
    cells.forEach(function (entry) {
      const touched = report.touched.indexOf(entry.file) !== -1;
      const seam = !!seamSet[entry.file] || (showSeams && report.mode === "handoff");
      entry.cell.classList.toggle("touched", touched);
      entry.cell.classList.toggle("seam", showSeams && (seam || (report.mode === "tokens" && touched && entry.file !== "tokens.css")));
      entry.cell.style.setProperty("--swatch", report.ink);
      if (showSeams && report.mode === "handoff") entry.flag.textContent = "seam";
      else if (showSeams && seamSet[entry.file]) entry.flag.textContent = "seam";
      else if (touched) entry.flag.textContent = "edit";
      else entry.flag.textContent = "";
      entry.cell.setAttribute("aria-label", entry.file + (entry.flag.textContent ? ", " + entry.flag.textContent : ""));
    });
    countEl.setAttribute("aria-label", modeName + ". " + report.count + " " + noun + " touched.");
  }

  function paint() {
    const picture = model.frame(day);
    const report = model.rebrand(day, mode, { leaks: leaks });
    whenEl.textContent = picture.label;
    whenEl.setAttribute("aria-live", playing ? "off" : "polite");
    slider.value = String(picture.day);
    slider.setAttribute("aria-valuenow", String(picture.day));
    slider.setAttribute("aria-valuetext", picture.label);
    picture.building.forEach(paintBuilding);
    picture.brand.forEach(paintBrand);
    paintCost(report);
    document.body.classList.toggle("seams-on", showSeams);
  }

  function stop() {
    playing = false;
    if (timer) window.clearInterval(timer);
    timer = 0;
    playBtn.setAttribute("aria-pressed", "false");
    playBtn.textContent = "Play";
  }

  function setDay(next) {
    day = model.clampDay(next);
    paint();
  }

  slider.addEventListener("input", function () {
    stop();
    setDay(slider.value);
  });

  document.querySelectorAll("[data-step]").forEach(function (button) {
    button.addEventListener("click", function () {
      stop();
      setDay(day + Number(button.getAttribute("data-step")));
    });
  });

  playBtn.addEventListener("click", function () {
    if (playing) {
      stop();
      return;
    }
    if (day >= model.SPAN_DAYS) setDay(0);
    playing = true;
    playBtn.setAttribute("aria-pressed", "true");
    playBtn.textContent = "Pause";
    const wait = reduce ? 220 : 90;
    timer = window.setInterval(function () {
      if (day >= model.SPAN_DAYS) {
        stop();
        return;
      }
      setDay(day + 30);
    }, wait);
  });

  function setMode(next) {
    mode = next;
    handoffBtn.setAttribute("aria-pressed", next === "handoff" ? "true" : "false");
    tokensBtn.setAttribute("aria-pressed", next === "tokens" ? "true" : "false");
    paint();
  }

  handoffBtn.addEventListener("click", function () { setMode("handoff"); });
  tokensBtn.addEventListener("click", function () { setMode("tokens"); });

  seamsBtn.addEventListener("click", function () {
    showSeams = !showSeams;
    seamsBtn.setAttribute("aria-pressed", showSeams ? "true" : "false");
    paint();
  });

  leaksBtn.addEventListener("click", function () {
    leaks = !leaks;
    leaksBtn.setAttribute("aria-pressed", leaks ? "true" : "false");
    paint();
  });

  window.addEventListener("pagehide", stop);
  paint();
})();
