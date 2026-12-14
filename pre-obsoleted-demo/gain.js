// Illustration of the argument in Wharton's Pre-Obsoleted Report 1.
// The report does not publish a scaffolding-versus-capability series.
// Every score here was chosen so the process gap is visible and ends at zero.

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.Preobsol = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const GAIN_SCALE = 0.48;

  const PHASES = [
    { id: "vision", name: "Vision", detail: "Concept, references, scope", kind: "process", expires: 0.74 },
    { id: "graybox", name: "Graybox feel", detail: "Primitives only. Is the loop fun?", kind: "process", expires: 0.86 },
    { id: "content", name: "Content and shell", detail: "Levels, menus, progression", kind: "process", expires: 0.62 },
    { id: "visuals", name: "Visuals", detail: "Model, UV unwrap, texture", kind: "process", expires: 0.48 },
    { id: "juice", name: "Juice and audio", detail: "Particles, sound, impact", kind: "process", expires: 1 },
    { id: "gate", name: "Handoff", detail: "A person certifies the feel", kind: "gate", expires: null },
  ];

  const RELEASES = [
    { id: "images", name: "Image models", when: "April 2026", at: 0.18, note: "The report says image models replaced most of GameScout." },
    { id: "fable", name: "Claude Fable", when: "June 2026", at: 0.34, note: "The report says a prompt was enough for a familiar genre." },
    { id: "unity", name: "Unity CLI", when: "July 2026", at: 0.46, note: "The report says Unity’s CLI replaced their custom bridge." },
    { id: "astra", name: "GPT-6 Astra", when: "September 2026", at: 0.64, note: "The report says Astra built Blender scenes from a short prompt." },
    { id: "spark", name: "Playground and Spark", when: "October 2026", at: 0.78, note: "The report says both are building game pipelines of their own." },
  ];

  function clamp01(x) {
    return Math.min(1, Math.max(0, x));
  }

  function smoothstep(edge0, edge1, x) {
    if (edge1 === edge0) return x >= edge1 ? 1 : 0;
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function remain(phase, capability) {
    const x = clamp01(capability);
    if (phase.kind === "gate") return 0.4 + 0.6 * (1 - smoothstep(0, 0.8, x));
    return 1 - smoothstep(0, phase.expires, x);
  }

  function processPhases() {
    return PHASES.filter(function (phase) { return phase.kind === "process"; });
  }

  function processGain(capability) {
    const phases = processPhases();
    let sum = 0;
    for (let i = 0; i < phases.length; i++) sum += remain(phases[i], capability);
    return GAIN_SCALE * (sum / phases.length);
  }

  function scaffoldScore(capability) {
    const x = clamp01(capability);
    const s = x * x * (3 - 2 * x);
    return 0.66 + 0.16 * s;
  }

  function bareScore(capability) {
    return scaffoldScore(capability) - processGain(capability);
  }

  function gainFraction(capability) {
    const base = processGain(0);
    if (base === 0) return 0;
    return processGain(capability) / base;
  }

  function verdict(capability) {
    const frac = gainFraction(capability);
    if (frac <= 0.000001) {
      return {
        id: "stop",
        title: "Stop building scaffolding",
        body: "Process gain on this chart is zero. Stop writing new skills for gaps a prompt now covers. In the report, a full pipeline still made stranger games than a prompt, and knowing what is fun did not expire.",
      };
    }
    if (frac <= 0.12) {
      return {
        id: "stop",
        title: "Stop building scaffolding",
        body: "The process gain left is small, and the rest of this slider takes it to zero. Keep the playtest. Do not start another bridge.",
      };
    }
    if (frac <= 0.62) {
      return {
        id: "maintain",
        title: "Stop extending the scaffold",
        body: "New instruction files are expiring inside this slide. Keep the loop you have. Unity’s CLI and stronger image models already ate tools the report had just written.",
      };
    }
    return {
      id: "build",
      title: "Keep building scaffolding",
      body: "A prompt still produces broken meshes, stretched textures, and a checklist that passes a game that is not fun. The phases are doing work the model does not.",
    };
  }

  function vignette(capability) {
    const id = verdict(capability).id;
    const frac = gainFraction(capability);
    if (id === "build") {
      return "Early in the report, agents wrote scripts and still shipped broken meshes, stretched textures, and games that cleared a checklist without being fun.";
    }
    if (id === "maintain") {
      return "Midway, the report’s custom Unity bridge was overtaken by Unity’s CLI, and generated images took over from asset search. A human playtest is what made BrickBreaker fun.";
    }
    if (frac <= 0.000001) {
      return "At the right edge the process gap is gone. The report’s late games still split: Neon Breach from a prompt, QUIPU from the pipeline, GustHolm playable after a person watched.";
    }
    return "Late in the report, Fable built Neon Breach from a prompt. The pipeline still built QUIPU, a stranger mechanic. GustHolm became playable after a person watched the footage.";
  }

  function expiredReleases(capability) {
    const x = clamp01(capability);
    return RELEASES.filter(function (release) { return x >= release.at; });
  }

  function series(count) {
    const n = count | 0;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const c = n === 0 ? 0 : i / n;
      const bare = bareScore(c);
      const gain = processGain(c);
      pts.push({ c: c, bare: bare, scaffold: bare + gain, gain: gain });
    }
    return pts;
  }

  function stopCapability() {
    for (let i = 0; i <= 1000; i++) {
      const c = i / 1000;
      if (verdict(c).id === "stop") return c;
    }
    return 1;
  }

  function phaseRows(capability) {
    return PHASES.map(function (phase) {
      return {
        id: phase.id,
        name: phase.name,
        detail: phase.detail,
        kind: phase.kind,
        remain: remain(phase, capability),
      };
    });
  }

  return {
    GAIN_SCALE: GAIN_SCALE,
    PHASES: PHASES,
    RELEASES: RELEASES,
    remain: remain,
    processGain: processGain,
    bareScore: bareScore,
    scaffoldScore: scaffoldScore,
    gainFraction: gainFraction,
    verdict: verdict,
    vignette: vignette,
    expiredReleases: expiredReleases,
    series: series,
    stopCapability: stopCapability,
    phaseRows: phaseRows,
  };
});
