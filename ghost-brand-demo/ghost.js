// A toy of block/ghost: a versioned .ghost/ package, a gather menu, and a pull.
// The agent is a keyword rule. It does not rank files, and it does not call a model.
// Marlowe, the press, and both artifacts are simulated.

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.GhostBrand = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const GENERIC_STYLE = {
    paper: "#ffffff",
    ink: "#0f172a",
    accent: "#2563eb",
    action: "#2563eb",
    line: "#e2e8f0",
    radius: 16,
    font: "sans",
    shadow: true,
  };

  const BRAND_STYLE = {
    paper: "#f4efe6",
    ink: "#1e2430",
    accent: "#2f5d50",
    action: "#c46a4a",
    line: "#d9d1c3",
    radius: 2,
    font: "serif",
    shadow: false,
  };

  const FILES = [
    {
      id: "manifest",
      path: "manifest.yml",
      kind: "manifest",
      title: "Manifest",
      body: [
        "name: marlowe",
        "version: 3",
        "always:",
        "  - brand.md",
        "guidance:",
        "  - glossary.md",
        "  - foundation.voice.md",
        "  - payment-recovery.md",
        "  - pricing-card.md",
        "  - empty-desk.md",
        "materials:",
        "  - materials/tokens.md",
        "  - materials/examples.md",
        "checks:",
        "  - checks/voice.check.md",
        "  - checks/glossary.check.md",
        "  - checks/situation.check.md",
        "  - checks/tokens.check.md",
        "cli: makes no model calls",
        "gather: lists every file and does not rank or select",
      ].join("\n"),
    },
    {
      id: "brand",
      path: "brand.md",
      kind: "brand",
      title: "Brand",
      body: [
        "# Marlowe",
        "",
        "Marlowe is the letter desk for a small press.",
        "Every task receives this file.",
        "",
        "Promise: one desk, letters you can finish.",
        "Name on the work: Marlowe",
        "Sign-off: — The Marlowe desk",
      ].join("\n"),
    },
    {
      id: "glossary",
      path: "glossary.md",
      kind: "glossary",
      title: "Glossary",
      body: [
        "# Glossary",
        "",
        "Say postage, not subscription.",
        "Say letter, not email or message.",
        "Say member, not user.",
        "Say desk, not inbox or dashboard.",
        "Say press, not account.",
        "The desks are Studio and Atelier, not Pro and Basic.",
      ].join("\n"),
    },
    {
      id: "voice",
      path: "foundation.voice.md",
      kind: "voice",
      title: "Voice",
      body: [
        "# Voice",
        "",
        "Second person. Present tense.",
        "No exclamation marks. No emoji.",
        "Do not say oops, unlock, or just.",
        "Name the object. Do not sell a feeling.",
        "Keep each sentence short.",
      ].join("\n"),
    },
    {
      id: "pay",
      path: "payment-recovery.md",
      kind: "situation",
      task: "payment",
      title: "Payment recovery",
      body: [
        "# Payment recovery",
        "",
        "The postage did not clear. The letter waits.",
        "Subject: Postage didn't clear",
        "Name the folio that was held.",
        "One action: Update the card.",
        "Do not threaten the press.",
        "Required line: The letter is held until the card is updated.",
      ].join("\n"),
    },
    {
      id: "price",
      path: "pricing-card.md",
      kind: "situation",
      task: "pricing",
      title: "Pricing card",
      body: [
        "# Pricing card",
        "",
        "Two desks.",
        "Studio is $18 postage and holds one press.",
        "Atelier is $42 postage and holds a shared desk.",
        "Required line: Studio holds one press.",
        "No badge. No most popular.",
      ].join("\n"),
    },
    {
      id: "empty",
      path: "empty-desk.md",
      kind: "situation",
      task: "empty",
      title: "Empty desk",
      body: [
        "# Empty desk",
        "",
        "Title: The desk is clear.",
        "Required line: Write the first letter.",
        "The next act is to write, not to invite a team.",
      ].join("\n"),
    },
    {
      id: "tokens",
      path: "materials/tokens.md",
      kind: "material",
      title: "Tokens",
      body: [
        "# Tokens",
        "",
        "paper: #f4efe6",
        "ink: #1e2430",
        "pine: #2f5d50",
        "clay: #c46a4a",
        "line: #d9d1c3",
        "radius: 2",
        "type: Iowan Old Style, then Palatino, then Georgia",
        "shadow: none",
      ].join("\n"),
    },
    {
      id: "examples",
      path: "materials/examples.md",
      kind: "material",
      title: "Examples",
      body: [
        "# Examples",
        "",
        "Payment: name the March folio.",
        "Pricing: one hairline between Studio and Atelier. No badge. No illustration.",
        "Empty: no picture of a box. The sentence is the whole state.",
      ].join("\n"),
    },
    {
      id: "check-voice",
      path: "checks/voice.check.md",
      kind: "check",
      title: "Voice check",
      fixes: "voice",
      body: [
        "# Voice check",
        "",
        "Fail if the copy has an exclamation mark, oops, or unlock.",
        "This check reviews the work. ghost does not run a model to write it.",
      ].join("\n"),
    },
    {
      id: "check-glossary",
      path: "checks/glossary.check.md",
      kind: "check",
      title: "Glossary check",
      fixes: "glossary",
      body: [
        "# Glossary check",
        "",
        "Fail on user, email, subscription, inbox, dashboard, or unlock.",
        "Payment and pricing need the word postage. An empty desk needs member.",
      ].join("\n"),
    },
    {
      id: "check-situation",
      path: "checks/situation.check.md",
      kind: "check",
      title: "Situation check",
      fixes: "situation",
      body: [
        "# Situation check",
        "",
        "Payment: The letter is held until the card is updated.",
        "Pricing: Studio holds one press.",
        "Empty desk: Write the first letter.",
      ].join("\n"),
    },
    {
      id: "check-tokens",
      path: "checks/tokens.check.md",
      kind: "check",
      title: "Token check",
      fixes: "tokens",
      body: [
        "# Token check",
        "",
        "Pass when the surface uses paper #f4efe6, pine #2f5d50, and a 2px radius.",
        "Fail when it is still generic blue with a 16px radius.",
      ].join("\n"),
    },
  ];

  const SITUATION_LINE = {
    payment: "The letter is held until the card is updated.",
    pricing: "Studio holds one press.",
    empty: "Write the first letter.",
  };

  const SITUATION_ID = { payment: "pay", pricing: "price", empty: "empty" };

  const PRESETS = [
    { id: "payment", label: "Payment failed email", text: "payment failed email" },
    { id: "pricing", label: "Pricing card", text: "pricing card" },
    { id: "empty", label: "Empty state for inbox", text: "empty state for inbox" },
  ];

  function files() {
    return FILES.map(copyFile);
  }

  function copyFile(file) {
    return {
      id: file.id,
      path: file.path,
      kind: file.kind,
      title: file.title,
      task: file.task || "",
      body: file.body,
    };
  }

  function fileById(id) {
    for (let i = 0; i < FILES.length; i++) {
      if (FILES[i].id === id) return copyFile(FILES[i]);
    }
    return null;
  }

  function menuFiles() {
    return FILES.filter(function (file) { return file.kind !== "manifest"; });
  }

  function matchTask(text) {
    const raw = String(text || "");
    const t = raw.toLowerCase();
    let id = "note";
    let cue = "";
    if (/pric|plan|tier|\bcost\b/.test(t)) {
      id = "pricing";
      cue = firstCue(t, ["pricing", "price", "plan", "tier", "cost"]);
    } else if (/empty|inbox|zero state|no mail|blank/.test(t)) {
      id = "empty";
      cue = firstCue(t, ["empty", "inbox", "blank"]);
    } else if (/pay|fail|invoice|bill|charge|postage/.test(t)) {
      id = "payment";
      cue = firstCue(t, ["payment", "failed", "invoice", "billing", "charge", "postage"]);
    }
    return { id: id, text: raw, cue: cue, label: labelFor(id) };
  }

  function labelFor(id) {
    if (id === "payment") return "Payment letter";
    if (id === "pricing") return "Pricing card";
    if (id === "empty") return "Empty desk";
    return "Note";
  }

  function firstCue(text, words) {
    for (let i = 0; i < words.length; i++) {
      if (text.indexOf(words[i]) !== -1) return words[i];
    }
    return "";
  }

  function glossaryCue(text) {
    return firstCue(String(text || "").toLowerCase(), [
      "payment", "failed", "postage", "pricing", "price", "plan",
      "empty", "inbox", "email", "user", "subscription", "letter", "desk", "member",
    ]);
  }

  function namesSurface(text) {
    return /email|card|state|inbox|screen|page|\bui\b|pricing|empty|payment|banner|button|letter|desk/.test(String(text || "").toLowerCase());
  }

  function gather(text) {
    const task = matchTask(text);
    const cue = glossaryCue(text);
    const writing = String(text || "").trim().length > 0;
    const situation = task.id === "payment" || task.id === "pricing" || task.id === "empty";
    return menuFiles().map(function (file) {
      const decision = decide(file, task, cue, writing, situation);
      return {
        id: file.id,
        path: file.path,
        kind: file.kind,
        title: file.title,
        task: file.task || "",
        selected: decision.selected,
        reason: decision.reason,
      };
    });
  }

  function decide(file, task, cue, writing, situation) {
    if (file.id === "brand") {
      return { selected: true, reason: "brand.md is delivered with every task." };
    }
    if (file.id === "voice") {
      return writing
        ? { selected: true, reason: "The task asks for words a member will read, so foundation.voice.md applies." }
        : { selected: false, reason: "An empty task has no words, so foundation.voice.md stays unticked." };
    }
    if (file.id === "glossary") {
      return cue
        ? { selected: true, reason: "The task says “" + cue + "”, which glossary.md renames." }
        : { selected: false, reason: "Nothing in the task is renamed by glossary.md." };
    }
    if (file.kind === "situation") {
      return task.id === file.task
        ? { selected: true, reason: "The task says “" + task.cue + "”, the cue for " + file.path + "." }
        : { selected: false, reason: "No cue in the task matches " + file.path + "." };
    }
    if (file.id === "tokens") {
      return namesSurface(task.text)
        ? { selected: true, reason: "The task names a surface, so materials/tokens.md applies." }
        : { selected: false, reason: "The task does not name a surface, so materials/tokens.md stays unticked." };
    }
    if (file.id === "examples") {
      return situation
        ? { selected: true, reason: "A situation applies, so materials/examples.md comes with it." }
        : { selected: false, reason: "No situation applies, so materials/examples.md stays unticked." };
    }
    return {
      selected: false,
      reason: "Checks are for the review after the work. The agent does not tick them, and ghost does not rank them.",
    };
  }

  function agentIds(text) {
    return gather(text).filter(function (row) { return row.selected; }).map(function (row) { return row.id; });
  }

  function normalizeIds(ids) {
    const list = Array.isArray(ids) ? ids : [];
    const seen = {};
    const out = [];
    list.forEach(function (id) {
      if (seen[id] || !fileById(id) || id === "manifest") return;
      seen[id] = true;
      out.push(id);
    });
    return out;
  }

  function flagsFrom(task, ids) {
    const has = function (id) { return ids.indexOf(id) !== -1; };
    const situationId = SITUATION_ID[task.id] || "";
    const unused = ids.filter(function (id) {
      const file = fileById(id);
      return file && file.kind === "situation" && id !== situationId;
    });
    return {
      brand: has("brand"),
      voice: has("voice") || has("check-voice"),
      glossary: has("glossary") || has("check-glossary"),
      situation: situationId ? (has(situationId) || has("check-situation")) : false,
      tokens: has("tokens") || has("check-tokens"),
      examples: has("examples"),
      stamps: ["check-voice", "check-glossary", "check-situation", "check-tokens"].filter(has),
      unused: unused,
    };
  }

  function styleFor(flags) {
    const style = flags.tokens ? BRAND_STYLE : GENERIC_STYLE;
    const copy = {};
    Object.keys(style).forEach(function (key) { copy[key] = style[key]; });
    return copy;
  }

  function paymentArt(flags) {
    const bare = !flags.voice && !flags.glossary && !flags.situation && !flags.examples;
    let body;
    if (bare) {
      body = "Hi user, we could not process your subscription. Update your payment method to keep your account active!";
    } else if (flags.voice && flags.glossary) {
      body = "Postage didn't clear.";
    } else if (flags.voice) {
      body = "The payment didn't clear for this user.";
    } else if (flags.glossary) {
      body = "Oops! Postage didn't clear for this member.";
    } else {
      body = "Oops! Hi user, we could not process your subscription.";
    }
    if (!bare && flags.situation) body += " The letter is held until the card is updated.";
    if (!bare && flags.examples) body += " The March folio stays on the desk.";
    let title = "Oops! Your payment failed";
    if (flags.voice && flags.glossary) title = "Postage didn't clear";
    else if (flags.voice) title = "The payment didn't clear";
    return {
      kind: "email",
      kicker: flags.brand ? "Marlowe" : "Billing alert",
      title: title,
      body: body,
      action: flags.voice && flags.glossary ? "Update the card" : (flags.voice ? "Update the card on file" : "Update payment method"),
      signoff: flags.brand ? "— The Marlowe desk" : "",
      meta: flags.glossary ? "To a member of the press" : "user@example.com",
      price: "",
      extra: "",
      badge: "",
      exampleNote: flags.examples ? "March folio" : "",
      features: [],
      illustration: false,
    };
  }

  function pricingArt(flags) {
    const features = flags.examples ? [] : ["Shared workspaces", "Priority support", "More seats"];
    let body = "Unlock powerful features for growing teams!";
    if (flags.situation) body = "Studio holds one press. Atelier holds a shared desk.";
    else if (flags.voice) body = "A larger desk for the work you already do.";
    let extra = "Basic $9 · Enterprise custom";
    if (flags.situation && flags.glossary) extra = "Atelier · $42 postage";
    else if (flags.situation) extra = "Atelier · $42 a month";
    return {
      kind: "card",
      kicker: flags.brand ? "Marlowe" : "Pricing",
      title: flags.situation ? "Studio" : "Pro",
      body: body,
      action: flags.voice ? (flags.situation ? "Choose Studio" : "Choose this") : "Start free trial",
      signoff: flags.brand ? "— The Marlowe desk" : "",
      meta: "",
      price: flags.glossary ? "$18 postage" : "$29/mo",
      extra: extra,
      badge: (!flags.voice && !flags.examples) ? "Most popular" : "",
      exampleNote: flags.examples ? "One hairline. No badge. No illustration." : "",
      features: features,
      illustration: false,
    };
  }

  function emptyArt(flags) {
    const parts = [];
    parts.push(flags.glossary ? "A member has the desk." : "Your inbox is ready for users.");
    if (flags.situation) parts.push("Write the first letter.");
    else if (!flags.voice) parts.push("Invite your team to get started!");
    let title = "No messages yet!";
    if (flags.situation) title = "The desk is clear.";
    else if (flags.voice) title = "Nothing is waiting.";
    let action = "Invite teammates!";
    if (flags.situation && flags.voice) action = "Write the first letter.";
    else if (flags.situation) action = "Get started!";
    else if (flags.voice) action = "Write something";
    return {
      kind: "empty",
      kicker: flags.brand ? "Marlowe" : "Inbox",
      title: title,
      body: parts.join(" "),
      action: action,
      signoff: flags.brand ? "— The Marlowe desk" : "",
      meta: "",
      price: "",
      extra: "",
      badge: "",
      exampleNote: flags.examples ? "No picture. The sentence is the state." : "",
      features: [],
      illustration: !flags.examples,
    };
  }

  function noteArt(flags) {
    return {
      kind: "note",
      kicker: flags.brand ? "Marlowe" : "Draft",
      title: flags.voice ? "A short note" : "Quick update!",
      body: flags.glossary ? "A member can read this when they want." : "Here is a quick note so users stay in the loop.",
      action: flags.voice ? "Leave it on the desk" : "Learn more!",
      signoff: flags.brand ? "— The Marlowe desk" : "",
      meta: "",
      price: "",
      extra: flags.situation ? "" : "",
      badge: "",
      exampleNote: flags.examples ? "One example line, kept short." : "",
      features: [],
      illustration: false,
    };
  }

  function buildArt(task, flags) {
    let art;
    if (task.id === "payment") art = paymentArt(flags);
    else if (task.id === "pricing") art = pricingArt(flags);
    else if (task.id === "empty") art = emptyArt(flags);
    else art = noteArt(flags);
    art.style = styleFor(flags);
    art.stamps = flags.stamps.slice();
    art.unused = flags.unused.slice();
    art.simulated = true;
    return art;
  }

  function blob(art) {
    return [
      art.kicker, art.title, art.body, art.action, art.signoff, art.meta,
      art.price, art.extra, art.badge, art.exampleNote, (art.features || []).join(" "),
    ].join(" ");
  }

  function review(task, art) {
    const text = blob(art);
    const checks = [];
    if (/!/.test(text)) checks.push({ id: "check-voice", name: "Voice", pass: false, detail: "An exclamation mark is still in the copy." });
    else if (/oops/i.test(text)) checks.push({ id: "check-voice", name: "Voice", pass: false, detail: "The copy says oops." });
    else if (/unlock/i.test(text)) checks.push({ id: "check-voice", name: "Voice", pass: false, detail: "The copy says unlock." });
    else checks.push({ id: "check-voice", name: "Voice", pass: true, detail: "No exclamation, no oops, and no unlock." });

    const forbidden = text.match(/\b(users?|emails?|subscription|inbox|dashboard|unlock)\b/i);
    const need = task.id === "payment" || task.id === "pricing" ? /\bpostage\b/i : /\bmember\b/i;
    if (forbidden) {
      checks.push({ id: "check-glossary", name: "Glossary", pass: false, detail: "The glossary forbids “" + forbidden[1] + "”." });
    } else if (!need.test(text)) {
      checks.push({ id: "check-glossary", name: "Glossary", pass: false, detail: "A glossary term is missing from the copy." });
    } else {
      checks.push({ id: "check-glossary", name: "Glossary", pass: true, detail: "The glossary terms are in the copy." });
    }

    const line = SITUATION_LINE[task.id];
    if (!line) {
      checks.push({ id: "check-situation", name: "Situation", pass: true, detail: "This task has no situation file." });
    } else if (text.indexOf(line) === -1) {
      checks.push({ id: "check-situation", name: "Situation", pass: false, detail: "The situation line is missing." });
    } else {
      checks.push({ id: "check-situation", name: "Situation", pass: true, detail: "The situation line is in the copy." });
    }

    const style = art.style;
    if (style.paper === "#f4efe6" && style.accent === "#2f5d50" && style.radius === 2 && style.font === "serif") {
      checks.push({ id: "check-tokens", name: "Tokens", pass: true, detail: "Paper, pine, and a 2px radius are in use." });
    } else {
      checks.push({ id: "check-tokens", name: "Tokens", pass: false, detail: "The surface is still the generic blue with a 16px radius." });
    }
    return checks;
  }

  function appliedPaths(ids, flags) {
    return ids.filter(function (id) {
      if (flags.unused.indexOf(id) !== -1) return false;
      if (id.indexOf("check-") === 0) return false;
      return true;
    }).map(function (id) { return fileById(id).path; });
  }

  function render(text, ids) {
    const task = matchTask(text);
    const pulled = ids == null ? agentIds(text) : normalizeIds(ids);
    const flags = flagsFrom(task, pulled);
    const none = {
      brand: false, voice: false, glossary: false, situation: false,
      tokens: false, examples: false, stamps: [], unused: [],
    };
    const withGhost = buildArt(task, flags);
    withGhost.applied = appliedPaths(pulled, flags);
    return {
      task: task,
      pulled: pulled,
      without: buildArt(task, none),
      withGhost: withGhost,
      checks: review(task, withGhost),
      simulated: true,
    };
  }

  return {
    PRESETS: PRESETS,
    GENERIC_STYLE: GENERIC_STYLE,
    BRAND_STYLE: BRAND_STYLE,
    files: files,
    fileById: fileById,
    matchTask: matchTask,
    gather: gather,
    agentIds: agentIds,
    render: render,
  };
});
