// Interactive inventory screen for the UI-smells list.
// Copy is a paraphrase of the gist, not a reprint.

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.SmellLab = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const QUESTION = "Does this communicate a state change or guide attention to a high-priority action?";

  const LEAK = "100% Client-Side Processing · Built with vanilla JS · Real services, no mocks";

  const SMELLS = [
    {
      id: "eyebrows",
      name: "Monospace eyebrows",
      explain: "A tiny uppercase monospace stamp above the title, there to make a plain screen look technical.",
      verdict: "No. Cut it. The heading already names the screen.",
    },
    {
      id: "leak",
      name: "Leaked context",
      explain: "“100% Client-Side Processing” describes the build. A person counting stock is already looking at the screen.",
      verdict: "No. Cut it. The line is about the architecture, which this task does not need.",
    },
    {
      id: "badges",
      name: "Fake telemetry",
      explain: "ACTIVE, SYNCED, and SYSTEM READY pulse on a page where nothing is in flight.",
      verdict: "No. Cut them. A badge earns its place when the state is exceptional, or a job is still running.",
    },
    {
      id: "aurora",
      name: "Purple aurora",
      explain: "An indigo wash, a violet blob, and a gradient button: the palette of a generic template.",
      verdict: "No. Cut it. The color does not mark low stock, and it does not point at the reorder.",
    },
    {
      id: "cards",
      name: "Card inception",
      explain: "A card around the page, a card around the list, and a card around every row, with a tab poking out of each one.",
      verdict: "No. Cut them. Space and a hairline already separate the rows.",
    },
    {
      id: "emoji",
      name: "Emoji decoration",
      explain: "A box, a sparkle, and a rocket sitting on the title, the tip, and the button.",
      verdict: "No. Cut them. The words already say what the control does.",
    },
    {
      id: "marketing",
      name: "Marketing copy",
      explain: "“Supercharge” and “command center,” where the screen could say Inventory.",
      verdict: "No. Cut it. The sentence does not say which stock is short, or what to press.",
    },
    {
      id: "overcorrect",
      name: "Over-corrected",
      explain: "Parchment, a display serif, and a druggist’s ledger. The slop is gone, and a costume has taken its place.",
      verdict: "No. Cut the costume. An enterprise inventory tracker should not look like a 19th-century apothecary catalogue.",
    },
  ];

  const ITEMS = [
    { sku: "NL-104", name: "Cedar oil", bin: "A-14", onHand: 12, reorder: 8, unit: "bottles" },
    { sku: "NL-221", name: "Linen tape", bin: "B-02", onHand: 4, reorder: 10, unit: "rolls" },
    { sku: "NL-118", name: "Beeswax", bin: "A-03", onHand: 2, reorder: 6, unit: "blocks" },
    { sku: "NL-340", name: "Cotton wicks", bin: "C-19", onHand: 80, reorder: 24, unit: "packs" },
    { sku: "NL-087", name: "Ink, black", bin: "B-11", onHand: 15, reorder: 6, unit: "bottles" },
    { sku: "NL-256", name: "Kraft mailers", bin: "D-04", onHand: 3, reorder: 20, unit: "bundles" },
    { sku: "NL-412", name: "Glass vials", bin: "A-22", onHand: 46, reorder: 12, unit: "boxes" },
    { sku: "NL-073", name: "Twine", bin: "C-08", onHand: 9, reorder: 8, unit: "spools" },
  ];

  function defaultFlags() {
    const flags = {};
    SMELLS.forEach(function (smell) {
      flags[smell.id] = smell.id !== "overcorrect";
    });
    return flags;
  }

  function isLow(item) {
    return item.onHand < item.reorder;
  }

  function visibleItems(items, query, lowOnly) {
    const q = String(query || "").trim().toLowerCase();
    return items.filter(function (item) {
      if (lowOnly && !isLow(item)) return false;
      if (!q) return true;
      return (item.name + " " + item.sku + " " + item.bin).toLowerCase().indexOf(q) !== -1;
    });
  }

  function statusOf(item, ordered, flags) {
    const costume = flags && flags.overcorrect;
    if (ordered && ordered[item.sku]) {
      return { id: "sent", label: costume ? "Sent for" : "Reorder sent" };
    }
    if (isLow(item)) return { id: "low", label: costume ? "Short" : "Low" };
    return { id: "ok", label: costume ? "On the shelf" : "In stock" };
  }

  function titleFor(flags) {
    if (flags.overcorrect) return "A catalogue of stores";
    if (flags.marketing) return "Supercharge your stockroom";
    return "Inventory";
  }

  function actionLabel(flags) {
    if (flags.overcorrect) return "Send for more";
    if (flags.marketing) return "Unlock replenishment";
    return "Reorder";
  }

  function tipFor(flags) {
    if (flags.marketing) return "It’s not just inventory — it’s your command center for operational excellence.";
    if (flags.overcorrect) return "Entered this day in the ledger, for the shop and for the cellar.";
    return "";
  }

  function stockLine(items, ordered, flags) {
    const needs = items.filter(function (item) { return isLow(item) && !(ordered && ordered[item.sku]); }).length;
    const sent = items.filter(function (item) { return ordered && ordered[item.sku]; }).length;
    const place = flags && flags.overcorrect ? "Northline & Co., druggists" : "Northline warehouse";
    let line = place + " · " + needs + " below reorder";
    if (sent) line += " · " + sent + " sent";
    return line;
  }

  function headersFor(flags) {
    if (flags.overcorrect) return ["Mark", "Article", "Place", "Count", "State"];
    return ["SKU", "Item", "Bin", "On hand", "Status"];
  }

  function scoreOf(flags) {
    const on = SMELLS.filter(function (smell) { return !!flags[smell.id]; });
    return {
      on: on.length,
      total: SMELLS.length,
      clear: on.length === 0,
      ids: on.map(function (smell) { return smell.id; }),
    };
  }

  function smellById(id) {
    return SMELLS.filter(function (smell) { return smell.id === id; })[0];
  }

  return {
    QUESTION: QUESTION,
    LEAK: LEAK,
    SMELLS: SMELLS,
    ITEMS: ITEMS,
    defaultFlags: defaultFlags,
    isLow: isLow,
    visibleItems: visibleItems,
    statusOf: statusOf,
    titleFor: titleFor,
    actionLabel: actionLabel,
    tipFor: tipFor,
    stockLine: stockLine,
    headersFor: headersFor,
    scoreOf: scoreOf,
    smellById: smellById,
  };
});
