(function () {
  const Lab = window.SmellLab;
  const app = document.getElementById("app");
  const checks = document.getElementById("checks");
  const titleText = document.getElementById("title-text");
  const sub = document.getElementById("app-sub");
  const tip = document.getElementById("app-tip");
  const tipText = document.getElementById("tip-text");
  const head = document.getElementById("head");
  const rows = document.getElementById("rows");
  const empty = document.getElementById("empty");
  const count = document.getElementById("count");
  const query = document.getElementById("q");
  const lowOnly = document.getElementById("low");
  const scoreNum = document.getElementById("score-num");
  const scoreBar = document.getElementById("score-bar");
  const scoreRead = document.getElementById("score-read");
  const smellName = document.getElementById("smell-name");
  const smellExplain = document.getElementById("smell-explain");
  const smellVerdict = document.getElementById("smell-verdict");

  const flags = Lab.defaultFlags();
  const ordered = {};
  let hot = "eyebrows";

  function buildChecks() {
    Lab.SMELLS.forEach(function (smell) {
      if (smell.id === "overcorrect") {
        const label = document.createElement("li");
        label.className = "trap-label";
        label.textContent = "The trap";
        checks.appendChild(label);
      }
      const li = document.createElement("li");
      li.dataset.id = smell.id;
      const box = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !!flags[smell.id];
      input.dataset.id = smell.id;
      const name = document.createElement("span");
      name.textContent = smell.name;
      box.appendChild(input);
      box.appendChild(name);
      li.appendChild(box);
      li.addEventListener("pointerenter", function () {
        hot = smell.id;
        paintDetail();
      });
      li.addEventListener("focusin", function () {
        hot = smell.id;
        paintDetail();
      });
      input.addEventListener("change", function () {
        flags[smell.id] = input.checked;
        hot = smell.id;
        paint();
      });
      checks.appendChild(li);
    });
  }

  function syncChecks() {
    checks.querySelectorAll("input").forEach(function (input) {
      input.checked = !!flags[input.dataset.id];
    });
    checks.querySelectorAll("li[data-id]").forEach(function (li) {
      li.classList.toggle("is-hot", li.dataset.id === hot);
      li.classList.toggle("is-on", !!flags[li.dataset.id]);
    });
  }

  function paintDetail() {
    const smell = Lab.smellById(hot);
    smellName.textContent = smell.name;
    let explain = smell.explain;
    if (smell.id === "aurora" && flags.aurora && flags.overcorrect) {
      explain += " The purple sits under the catalogue skin while that switch is on.";
    }
    if (!flags[smell.id]) explain += " This one is off the screen.";
    smellExplain.textContent = explain;
    smellVerdict.textContent = smell.verdict;
    app.dataset.hot = hot;
    syncChecks();
  }

  function paintRows() {
    const items = Lab.visibleItems(Lab.ITEMS, query.value, lowOnly.checked);
    const headers = Lab.headersFor(flags);
    head.innerHTML = "";
    headers.forEach(function (label) {
      const span = document.createElement("span");
      span.textContent = label;
      head.appendChild(span);
    });
    head.appendChild(document.createElement("span"));

    rows.innerHTML = "";
    items.forEach(function (item) {
      const status = Lab.statusOf(item, ordered, flags);
      const row = document.createElement("article");
      row.className = "row";
      row.dataset.status = status.id;

      const sku = document.createElement("span");
      sku.className = "sku";
      sku.textContent = item.sku;
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = item.name;
      const bin = document.createElement("span");
      bin.className = "bin";
      bin.textContent = item.bin;
      const qty = document.createElement("span");
      qty.className = "qty";
      qty.textContent = item.onHand + " " + item.unit;
      const state = document.createElement("span");
      state.className = "status";
      state.dataset.state = status.id;
      state.textContent = status.label;

      row.appendChild(sku);
      row.appendChild(name);
      row.appendChild(bin);
      row.appendChild(qty);
      row.appendChild(state);

      if (status.id === "low") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "reorder";
        button.dataset.sku = item.sku;
        const emo = document.createElement("span");
        emo.className = "emo";
        emo.dataset.smell = "emoji";
        emo.setAttribute("aria-hidden", "true");
        emo.textContent = "🚀 ";
        const label = document.createElement("span");
        label.textContent = Lab.actionLabel(flags);
        button.appendChild(emo);
        button.appendChild(label);
        row.appendChild(button);
      } else {
        const pad = document.createElement("span");
        pad.className = "pad";
        row.appendChild(pad);
      }
      rows.appendChild(row);
    });

    const noun = items.length === 1 ? "item" : "items";
    count.textContent = items.length + " " + noun;
    empty.hidden = items.length !== 0;
  }

  function paint() {
    Lab.SMELLS.forEach(function (smell) {
      app.classList.toggle("is-" + smell.id, !!flags[smell.id]);
    });
    app.classList.toggle("is-aurora", !!flags.aurora && !flags.overcorrect);

    titleText.textContent = Lab.titleFor(flags);
    sub.textContent = Lab.stockLine(Lab.ITEMS, ordered, flags);
    const tipCopy = Lab.tipFor(flags);
    tipText.textContent = tipCopy;
    tip.hidden = !tipCopy;

    const score = Lab.scoreOf(flags);
    scoreNum.textContent = score.clear ? "Clear" : score.on + " of " + score.total;
    scoreBar.style.width = (score.clear ? 0 : (score.on / score.total) * 100) + "%";
    scoreRead.textContent = score.clear
      ? "Clear. The screen names the stock and the reorder."
      : score.on + (score.on === 1 ? " smell is" : " smells are") + " still on the screen.";

    paintRows();
    paintDetail();
    fitDock();
  }

  function setFlags(next) {
    Lab.SMELLS.forEach(function (smell) {
      flags[smell.id] = !!next[smell.id];
    });
    paint();
  }

  document.getElementById("show-slop").addEventListener("click", function () {
    const next = Lab.defaultFlags();
    setFlags(next);
  });

  document.getElementById("show-clean").addEventListener("click", function () {
    const next = {};
    Lab.SMELLS.forEach(function (smell) { next[smell.id] = false; });
    setFlags(next);
  });

  document.getElementById("show-trap").addEventListener("click", function () {
    const next = {};
    Lab.SMELLS.forEach(function (smell) { next[smell.id] = smell.id === "overcorrect"; });
    hot = "overcorrect";
    setFlags(next);
  });

  query.addEventListener("input", paintRows);
  lowOnly.addEventListener("change", paintRows);

  rows.addEventListener("click", function (event) {
    const button = event.target.closest("button[data-sku]");
    if (!button) return;
    ordered[button.dataset.sku] = true;
    paint();
  });

  function fitDock() {
    const dock = document.querySelector(".dock");
    const narrow = window.matchMedia("(max-width: 860px)").matches;
    document.body.style.paddingBottom = narrow ? (dock.offsetHeight + 12) + "px" : "";
  }

  window.addEventListener("resize", fitDock);
  buildChecks();
  paint();
})();
