// Figures from Addy Osmani, "Getting the most out of Opus 5.6"
// (claude.dev Blog, 21 December 2026). Race times, run counts, DRC
// pass rates, and the CLAUDE.md / API notes are the guide's. Timelines
// on this page are illustrative.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.OpusSelfcheck = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const GUIDE = {
    markdown: {
      library: 'Python-Markdown 3.11.4',
      baselineSec: 4,
      opus55: { sec: 3.96, found: 2, runs: 5 },
      opus56: { sec: 0.03, found: 5, runs: 5 },
      squares: 1000,
      openPrompt: "Measure it first, then fix the biggest cause. Keep a change only if it's clearly faster and every test still passes, and show me the times before and after.",
      fullOpenPrompt: 'Converting long documents with this library is slow. Find out why. Measure it first, then fix the biggest cause. Keep a change only if it\'s clearly faster and every test still passes, and show me the times before and after.',
      prescriptivePrompt: 'Open markdown/inlinepatterns.py. Find the LinkPattern loop. After each link, stop re-reading the whole paragraph. Cache the paragraph text. Then run the tests.',
    },
    pcb: {
      holeFromMm: 12,
      holeToMm: 22,
      checks: 70,
      missingWhite: 16,
      opus56Max: { pass: 3, runs: 5 },
      opus56Review: { pass: 4, runs: 5 },
      opus55: { pass: 0, runs: 5 },
    },
    claudeMd: [
      { id: 'changed', text: 'Run the tests for what you changed, once.' },
      { id: 'suite', text: 'Run the full suite once at the end.' },
      { id: 'nobench', text: "Don't benchmark, compare old and new, or re-run passing tests unless I ask." },
      { id: 'extra', text: 'Do what I asked. If you notice other work worth doing, list it at the end and leave it alone.' },
    ],
    api: {
      maxTokens: 128000,
      compact: 16000,
      compactHigh: 64000,
      cachePauseMin: 5,
    },
  };

  const PROFILES = {
    copy: {
      id: 'copy',
      name: 'One-line copy edit',
      model: 'Opus 5.6',
      effort: 'low',
      why: 'Fast back-and-forth, where you read every response. The guide says try low effort, since you are doing the checking. Sonnet 5.6 is the other start.',
      codeMin: 2,
      checkMin: 6,
    },
    feature: {
      id: 'feature',
      name: 'Feature / bug fix',
      model: 'Opus 5.6 at medium',
      effort: 'medium',
      why: 'Common features and bug fixes. Start with medium effort, the default. Cap the testing in CLAUDE.md if you are waiting for it.',
      codeMin: 12,
      checkMin: 18,
    },
    migration: {
      id: 'migration',
      name: 'Risky DB migration',
      model: 'Opus 5.6',
      effort: 'high',
      why: 'A risky change. The CLAUDE.md note says check as much as you need to. Ask for a second round if people will live with the result.',
      codeMin: 20,
      checkMin: 35,
    },
    open: {
      id: 'open',
      name: 'Open problem with a score',
      model: 'Opus 5.6',
      effort: 'max',
      why: 'Open problems with a score to beat: a chess engine, a 3D scene, a 144-piece puzzle. The guide starts with Opus 5.6. Fable 5.2 remains the pick for leading other agents and for days of unattended work.',
      codeMin: 40,
      checkMin: 80,
    },
  };

  function raceProgress(elapsedSec, durationSec) {
    if (durationSec <= 0) return 1;
    return Math.max(0, Math.min(1, elapsedSec / durationSec));
  }

  function filledSquares(progress, total) {
    const n = total == null ? GUIDE.markdown.squares : total;
    return Math.round(Math.max(0, Math.min(1, progress)) * n);
  }

  function holeShift(diameterMm) {
    const d = Math.max(GUIDE.pcb.holeFromMm, Math.min(GUIDE.pcb.holeToMm, diameterMm));
    const t = (d - GUIDE.pcb.holeFromMm) / (GUIDE.pcb.holeToMm - GUIDE.pcb.holeFromMm);
    return {
      diameterMm: d,
      t: t,
      mountShiftMm: 4 + t * 6,
    };
  }

  function drcChecks(mode, diameterMm) {
    const hole = holeShift(diameterMm);
    const verified = mode === 'verified';
    const checks = [];
    for (let i = 1; i <= GUIDE.pcb.checks; i++) {
      let pass = true;
      let name = 'Check ' + i;
      if (i <= 16) name = 'White-line connection ' + i;
      else if (i <= 28) name = 'Clearance around the ' + hole.diameterMm.toFixed(0) + ' mm bore, rule ' + (i - 16);
      else if (i <= 40) name = 'Copper coil continuity ' + (i - 28);
      else if (i <= 52) name = 'Mounting hole keep-out ' + (i - 40);
      else if (i <= 61) name = 'Annular ring / drill ' + (i - 52);
      else name = 'Silk, courtyard, or net ' + (i - 61);
      if (!verified) {
        if (i <= GUIDE.pcb.missingWhite) pass = false;
        else if (hole.t > 0.35 && i > 16 && i <= 28) pass = false;
        else if (hole.t > 0.7 && i > 40 && i <= 46) pass = false;
      }
      checks.push({ id: i, name: name, pass: pass });
    }
    return checks;
  }

  function drcSummary(mode, diameterMm) {
    const checks = drcChecks(mode, diameterMm);
    const failed = checks.filter(function (c) { return !c.pass; }).length;
    return {
      checks: checks,
      failed: failed,
      passed: checks.length - failed,
      missingWhite: mode === 'verified' ? 0 : GUIDE.pcb.missingWhite,
    };
  }

  function budget(profileId, rulesOn, rounds) {
    const profile = PROFILES[profileId] || PROFILES.feature;
    const onCount = GUIDE.claudeMd.filter(function (r) { return rulesOn[r.id]; }).length;
    const r = Math.max(0, Math.min(2, rounds | 0));
    let check = profile.checkMin;
    if (onCount === 4) check *= 0.45;
    else if (onCount >= 2) check *= 0.7;
    else if (onCount === 0) check *= 1.35;
    check += r * (profile.id === 'copy' ? 3 : 12);
    const code = profile.codeMin;
    const total = code + check;
    return {
      profile: profile,
      rulesOn: onCount,
      rounds: r,
      codeMin: Math.round(code * 10) / 10,
      checkMin: Math.round(check * 10) / 10,
      totalMin: Math.round(total * 10) / 10,
      codeShare: code / total,
      checkShare: check / total,
      model: profile.model,
      why: profile.why,
      illustrative: true,
    };
  }

  return {
    GUIDE: GUIDE,
    PROFILES: PROFILES,
    raceProgress: raceProgress,
    filledSquares: filledSquares,
    holeShift: holeShift,
    drcChecks: drcChecks,
    drcSummary: drcSummary,
    budget: budget,
  };
});
