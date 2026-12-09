// Shearing layers for a fictional mill, Halden.
// The six building rates are Stewart Brand's, from How Buildings Learn.
// The four brand rates are this page's reading of @stackedlol's
// "Design in 4D", not a quotation of it. The pages are made up.

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ShearingLayers = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const DAYS = 365;
  const SPAN_YEARS = 24;
  const SPAN_DAYS = SPAN_YEARS * DAYS;
  const QUARTER = 91;
  const PAGE_COUNT = 40;
  const LEAK_INDEXES = [6, 18, 33];

  const PALETTES = [
    { id: "wool", name: "Wool", ink: "#1c1915", accent: "#8c6239", paper: "#f3efe6" },
    { id: "kiln", name: "Kiln", ink: "#241816", accent: "#9a4030", paper: "#f6f0e8" },
    { id: "tide", name: "Tide", ink: "#1a2744", accent: "#2f5d73", paper: "#eef2f1" },
    { id: "moss", name: "Moss", ink: "#14281f", accent: "#3f6b4e", paper: "#f2f4ef" },
  ];

  const LAYOUTS = [
    { id: "stack", name: "Single column" },
    { id: "split", name: "Split feature" },
    { id: "grid", name: "Four-up grid" },
    { id: "index", name: "Index list" },
  ];

  const HEADLINES = [
    "The mill is open Thursday.",
    "Undyed wool, this week only.",
    "A note on the new loom.",
    "Visiting hours, cut short.",
    "Cloth for three restaurants.",
    "The dye vats are cold.",
    "Samples left at the desk.",
    "A Thursday tour is full.",
    "Repairing the north frame.",
    "Two bales, spoken for.",
    "The shop cloth is back.",
    "Rain, and the yard is shut.",
  ];

  const MARKS = ["square", "thread", "round"];

  const ROOM_PATTERNS = [
    [2, 1, 1],
    [1, 2, 1],
    [1, 1, 2],
    [3, 1, 1],
    [1, 1, 1],
    [2, 2, 1],
    [1, 3, 1],
    [4, 1, 2],
    [1, 2, 2],
  ];

  const FACADES = ["#cfc3b0", "#8d8f86", "#6e4b3a"];

  // Fast layers first, so the picture reads from today down to the ground.
  const BUILDING = [
    { id: "stuff", name: "Stuff", pace: "Daily", periodDays: 1, note: "Furniture, pictures, whatever moved today." },
    { id: "space", name: "Space plan", pace: "About 3 years", periodDays: 3 * DAYS, note: "Walls, doors, the rooms." },
    { id: "services", name: "Services", pace: "7–15 years", periodDays: 10 * DAYS, note: "Pipes, wires, heat. This drawing uses 10 years, inside Brand's band." },
    { id: "skin", name: "Skin", pace: "About 20 years", periodDays: 20 * DAYS, note: "The facade. Paint, cladding, the public face." },
    { id: "structure", name: "Structure", pace: "30–300 years", periodDays: 60 * DAYS, note: "The frame. This drawing uses 60 years, inside Brand's band." },
    { id: "site", name: "Site", pace: "Forever", periodDays: null, note: "The ground. It does not move." },
  ];

  const BRAND = [
    { id: "content", name: "Content", pace: "Daily", periodDays: 1, maps: "Stuff", note: "Headlines and posts. They are allowed to move every day." },
    { id: "pages", name: "Pages", pace: "Weekly", periodDays: 7, maps: "Space plan", note: "Layouts. They should be free to change without a new colour." },
    { id: "tokens", name: "Tokens & components", pace: "Every quarter", periodDays: QUARTER, maps: "Services, treated as a kit", note: "Colour, type, and the components that read them." },
    { id: "identity", name: "Name & identity", pace: "Slow, 12 years", periodDays: 12 * DAYS, maps: "Site, structure, skin", note: "The name holds. The mark is allowed to move, rarely." },
  ];

  function clampDay(day) {
    const n = Math.floor(Number(day) || 0);
    if (n < 0) return 0;
    if (n > SPAN_DAYS) return SPAN_DAYS;
    return n;
  }

  function changesFor(periodDays, day) {
    if (periodDays == null) return 0;
    return Math.floor(day / periodDays);
  }

  function pageFile(index) {
    const n = index + 1;
    const label = n < 10 ? "0" + n : String(n);
    return "pages/" + label + ".html";
  }

  function paletteAt(day) {
    const generation = Math.floor(clampDay(day) / QUARTER);
    const palette = PALETTES[generation % PALETTES.length];
    return {
      id: palette.id,
      name: palette.name,
      ink: palette.ink,
      accent: palette.accent,
      paper: palette.paper,
      generation: generation,
    };
  }

  function labelFor(day) {
    const year = Math.floor(day / DAYS);
    const into = day % DAYS;
    if (day === 0) return "Year 0, day 0";
    if (into === 0) return year + (year === 1 ? " year" : " years");
    return "Year " + year + ", day " + into;
  }

  function faceFor(id, changes, day) {
    if (id === "site") {
      return { caption: "Ground line. Same place.", phase: 0, swatch: "#8a7a64", rooms: null, objects: 0 };
    }
    if (id === "structure") {
      return {
        caption: changes === 0 ? "Frame holding. The pace here is 60 years." : "A bay was added.",
        phase: changes,
        swatch: "#4a453f",
        rooms: null,
        objects: 0,
      };
    }
    if (id === "skin") {
      return {
        caption: changes === 0 ? "Limestone facade." : "The cladding has been replaced.",
        phase: changes,
        swatch: FACADES[Math.min(changes, FACADES.length - 1)],
        rooms: null,
        objects: 0,
      };
    }
    if (id === "services") {
      return {
        caption: changes === 0 ? "Original pipes and wires." : "Services replaced, generation " + (changes + 1) + ".",
        phase: changes,
        swatch: "#3d4c55",
        rooms: null,
        objects: 0,
      };
    }
    if (id === "space") {
      return {
        caption: "Rooms, arrangement " + ((changes % ROOM_PATTERNS.length) + 1) + ".",
        phase: changes % ROOM_PATTERNS.length,
        swatch: "#1c1914",
        rooms: ROOM_PATTERNS[changes % ROOM_PATTERNS.length],
        objects: 0,
      };
    }
    const slots = [];
    for (let i = 0; i < 5; i++) {
      slots.push({
        x: ((day * (i + 3) + i * 17) % 78) + 8,
        y: 18 + ((day + i * 5) % 5) * 14,
      });
    }
    return {
      caption: HEADLINES[day % HEADLINES.length],
      phase: day % 6,
      swatch: "#1c1914",
      rooms: null,
      objects: slots,
    };
  }

  function brandFace(id, changes, day) {
    if (id === "identity") {
      return {
        nameplate: "Halden",
        mark: MARKS[Math.min(changes, MARKS.length - 1)],
        caption: changes === 0 ? "The name Halden, with a square mark." : "The name is still Halden. The mark has moved.",
        layout: null,
        headline: null,
        swatches: null,
      };
    }
    if (id === "tokens") {
      const palette = paletteAt(day);
      return {
        nameplate: null,
        mark: null,
        caption: palette.name + ", quarter " + (changes + 1) + ".",
        layout: null,
        headline: null,
        swatches: [palette.ink, palette.accent, palette.paper],
        ink: palette.ink,
        accent: palette.accent,
        paper: palette.paper,
      };
    }
    if (id === "pages") {
      const layout = LAYOUTS[changes % LAYOUTS.length];
      return {
        nameplate: null,
        mark: null,
        caption: layout.name + ".",
        layout: layout.id,
        headline: null,
        swatches: null,
      };
    }
    return {
      nameplate: null,
      mark: null,
      caption: "Today's line.",
      layout: null,
      headline: HEADLINES[day % HEADLINES.length],
      swatches: null,
    };
  }

  function layerView(layer, day, face) {
    return {
      id: layer.id,
      name: layer.name,
      pace: layer.pace,
      maps: layer.maps || "",
      note: layer.note,
      changes: changesFor(layer.periodDays, day),
      face: face,
    };
  }

  function frame(day) {
    const clamped = clampDay(day);
    return {
      day: clamped,
      year: clamped / DAYS,
      label: labelFor(clamped),
      building: BUILDING.map(function (layer) {
        const changes = changesFor(layer.periodDays, clamped);
        return layerView(layer, clamped, faceFor(layer.id, changes, clamped));
      }),
      brand: BRAND.map(function (layer) {
        const changes = changesFor(layer.periodDays, clamped);
        return layerView(layer, clamped, brandFace(layer.id, changes, clamped));
      }),
    };
  }

  function rebrand(day, mode, options) {
    const leaks = !!(options && options.leaks);
    const palette = paletteAt(day);
    const pages = [];
    for (let i = 0; i < PAGE_COUNT; i++) pages.push(pageFile(i));
    const leakFiles = LEAK_INDEXES.map(pageFile);
    const hardLine = "color: " + palette.ink + ";";
    if (mode === "handoff") {
      return {
        mode: mode,
        palette: palette,
        ink: palette.ink,
        count: PAGE_COUNT,
        touched: pages,
        seams: pages.map(function (file) {
          return { file: file, fast: "pages", slow: "tokens", note: "The page stores the colour." };
        }),
        line: "--ink: " + palette.ink + ";",
        pageLine: hardLine,
        hardLine: hardLine,
        tokenFile: "tokens.css",
      };
    }
    if (mode === "tokens") {
      const seamFiles = leaks ? leakFiles : [];
      return {
        mode: mode,
        palette: palette,
        ink: palette.ink,
        count: 1 + seamFiles.length,
        touched: ["tokens.css"].concat(seamFiles),
        seams: seamFiles.map(function (file) {
          return { file: file, fast: "pages", slow: "tokens", note: "This page still pastes the hex." };
        }),
        line: "--ink: " + palette.ink + ";",
        pageLine: "color: var(--ink);",
        hardLine: hardLine,
        tokenFile: "tokens.css",
      };
    }
    throw new Error("unknown mode " + mode);
  }

  function joints(mode, leaks) {
    const glued = mode === "handoff" || !!leaks;
    let tokenJoint;
    if (mode === "handoff") {
      tokenJoint = "Glued. Each page file holds the colour, so a new quarter edits the page.";
    } else if (leaks) {
      tokenJoint = "Three pages still hold the colour. The rest read the token.";
    } else {
      tokenJoint = "Slip. The page reads the token. A new quarter edits one line.";
    }
    return [
      {
        after: "content",
        state: "slip",
        text: "Content moves daily. The layout moves weekly. They are allowed to differ.",
      },
      {
        after: "pages",
        state: glued ? "glued" : "slip",
        text: tokenJoint,
      },
      {
        after: "tokens",
        state: "slip",
        text: "Tokens move every quarter. The name stays Halden.",
      },
    ];
  }

  return {
    DAYS: DAYS,
    SPAN_DAYS: SPAN_DAYS,
    SPAN_YEARS: SPAN_YEARS,
    QUARTER: QUARTER,
    PAGE_COUNT: PAGE_COUNT,
    LEAK_INDEXES: LEAK_INDEXES.slice(),
    BUILDING: BUILDING,
    BRAND: BRAND,
    clampDay: clampDay,
    pageFile: pageFile,
    paletteAt: paletteAt,
    frame: frame,
    rebrand: rebrand,
    joints: joints,
  };
});
