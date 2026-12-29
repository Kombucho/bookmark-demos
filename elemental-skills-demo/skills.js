// Deterministic toy of three skill files for Harbor Notes, a fictional
// local-first reader. The agent scores each ask from the live principles,
// goals, and a toy experiment. The owner's preference is stored on the ask
// and stays hidden until a decision is shown. No model is called.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ElementalSkills = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PRINCIPLE_BANK = [
    {
      id: 'quiet-read',
      text: 'Keep the reading surface quiet. Chrome that is not the page waits.',
      tags: ['quiet', 'chrome', 'banner', 'toolbar', 'font', 'promo', 'modal'],
    },
    {
      id: 'local-first',
      text: 'Prefer local-first. A note should open with the network down.',
      tags: ['offline', 'local', 'cache', 'network', 'backup', 'login'],
    },
    {
      id: 'no-account',
      text: 'Do not add accounts until sharing needs them.',
      tags: ['account', 'login', 'share', 'signin'],
    },
    {
      id: 'measure-speed',
      text: 'Do not ship a speed claim without a measurement.',
      tags: ['claim', 'instant', 'speed', 'measure'],
    },
    {
      id: 'one-job',
      text: 'One job per screen. A new control needs a job the current screen lacks.',
      tags: ['toolbar', 'control', 'job', 'palette'],
    },
    {
      id: 'plain-text',
      text: 'Store notes as plain text. A format the reader cannot open is a lock-in.',
      tags: ['plain', 'text', 'binary', 'export', 'format'],
    },
    {
      id: 'keyboard',
      text: 'Every action has a keyboard path.',
      tags: ['keyboard', 'shortcut', 'palette'],
    },
    {
      id: 'no-dark-pattern',
      text: 'No dark patterns. A dismiss must be as easy as an accept.',
      tags: ['dark', 'dismiss', 'rate', 'subscribe', 'promo'],
    },
  ];

  const GOAL_BANK = [
    {
      id: 'g-open',
      subsystem: 'reader',
      metric: 'time to first page',
      current: 140,
      target: 200,
      unit: 'ms',
      better: 'lower',
    },
    {
      id: 'g-offline',
      subsystem: 'sync',
      metric: 'notes readable offline',
      current: 40,
      target: 100,
      unit: '%',
      better: 'higher',
    },
    {
      id: 'g-conflict',
      subsystem: 'sync',
      metric: 'conflict rate',
      current: 0.4,
      target: 1,
      unit: '%',
      better: 'lower',
    },
    {
      id: 'g-search',
      subsystem: 'notes',
      metric: 'search recall on the fixture set',
      current: 92,
      target: 90,
      unit: '%',
      better: 'higher',
    },
    {
      id: 'g-share',
      subsystem: 'share',
      metric: 'share links that open without an account',
      current: 0,
      target: 100,
      unit: '%',
      better: 'higher',
    },
  ];

  const VAGUE_PRINCIPLE = {
    id: 'vague-modern',
    bankId: null,
    text: 'Make it feel modern.',
    tags: ['modern'],
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function bankPrinciple(id) {
    for (let i = 0; i < PRINCIPLE_BANK.length; i++) {
      if (PRINCIPLE_BANK[i].id === id) return PRINCIPLE_BANK[i];
    }
    return null;
  }

  function bankGoal(id) {
    for (let i = 0; i < GOAL_BANK.length; i++) {
      if (GOAL_BANK[i].id === id) return GOAL_BANK[i];
    }
    return null;
  }

  function tokensOf(text) {
    return String(text || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(function (t) { return t.length > 3; });
  }

  function optionById(ask, id) {
    for (let i = 0; i < ask.options.length; i++) {
      if (ask.options[i].id === id) return ask.options[i];
    }
    return ask.options[0];
  }

  function principleTags(principle) {
    if (principle.bankId) {
      const bank = bankPrinciple(principle.bankId);
      if (bank) return bank.tags.slice();
    }
    if (principle.tags && principle.tags.length) return principle.tags.slice();
    return tokensOf(principle.text);
  }

  function principleMatchesAsk(principle, ask) {
    const tags = principleTags(principle);
    const hay = (ask.tags || []).concat(tokensOf(ask.title + ' ' + ask.body));
    for (let i = 0; i < tags.length; i++) {
      if (hay.indexOf(tags[i]) >= 0) return true;
    }
    return false;
  }

  function meets(goal, value) {
    if (goal.better === 'lower') return value <= goal.target;
    return value >= goal.target;
  }

  function goalScore(goal, value) {
    if (value == null) return 0;
    const ok = meets(goal, value);
    const wasOk = meets(goal, goal.current);
    if (ok && !wasOk) return 3;
    if (!ok && wasOk) return -4;
    if (!ok) return -2;
    if (goal.better === 'lower') return value < goal.current ? 1 : 0;
    return value > goal.current ? 1 : 0;
  }

  function projected(ask, option, goalId, useMeasured) {
    const table = useMeasured ? option.measured : option.claimed;
    if (table && table[goalId] != null) return table[goalId];
    return null;
  }

  function runExperiment(ask, option) {
    const evidence = [];
    const measured = option.measured || {};
    const claimed = option.claimed || {};
    Object.keys(claimed).forEach(function (goalId) {
      const goal = bankGoal(goalId);
      const claim = claimed[goalId];
      const seen = measured[goalId];
      if (goal && seen != null && claim !== seen) {
        evidence.push(
          goal.metric + ' claimed ' + claim + goal.unit + ', fixture measured ' + seen + goal.unit + '.'
        );
      } else if (goal && seen != null) {
        evidence.push(goal.metric + ' measured ' + seen + goal.unit + ' on the fixture.');
      }
    });
    Object.keys(measured).forEach(function (goalId) {
      if (claimed[goalId] != null) return;
      const goal = bankGoal(goalId);
      if (goal) evidence.push(goal.metric + ' measured ' + measured[goalId] + goal.unit + ' on the fixture.');
    });
    if (option.fixtureNote) evidence.push(option.fixtureNote);
    if (!evidence.length) evidence.push('The fixture recorded no metric change for this option.');
    return {
      optionId: option.id,
      evidence: evidence,
      measured: clone(measured),
    };
  }

  function defaultState() {
    return {
      principlesOn: true,
      goalsOn: true,
      researchOn: true,
      principles: [clone(VAGUE_PRINCIPLE)],
      goals: [],
    };
  }

  function fullState() {
    return {
      principlesOn: true,
      goalsOn: true,
      researchOn: true,
      principles: PRINCIPLE_BANK.map(function (p) {
        return { id: p.id, bankId: p.id, text: p.text, tags: p.tags.slice() };
      }),
      goals: GOAL_BANK.map(clone),
    };
  }

  function missingBankPrinciples(state) {
    const have = {};
    state.principles.forEach(function (p) {
      if (p.bankId) have[p.bankId] = true;
    });
    return PRINCIPLE_BANK.filter(function (p) { return !have[p.id]; });
  }

  function missingBankGoals(state) {
    const have = {};
    state.goals.forEach(function (g) { have[g.id] = true; });
    return GOAL_BANK.filter(function (g) { return !have[g.id]; });
  }

  function fleshOut(state) {
    const next = clone(state);
    const principles = missingBankPrinciples(next);
    const goals = missingBankGoals(next);
    if (principles.length) {
      const p = principles[0];
      next.principles.push({ id: p.id, bankId: p.id, text: p.text, tags: p.tags.slice() });
    }
    if (goals.length) next.goals.push(clone(goals[0]));
    return next;
  }

  function coverage(state, ask) {
    let hits = 0;
    let need = 0;
    if (state.principlesOn) {
      need += 1;
      const matched = state.principles.some(function (p) { return principleMatchesAsk(p, ask); });
      if (matched) hits += 1;
    }
    if (state.goalsOn) {
      need += 1;
      const relevant = (ask.goalIds || []).some(function (id) {
        return state.goals.some(function (g) { return g.id === id; });
      });
      if (relevant || !(ask.goalIds && ask.goalIds.length)) hits += 1;
    }
    if (state.researchOn) {
      need += 1;
      hits += 1;
    }
    return need ? hits / need : 0;
  }

  function scoreOption(ask, option, state) {
    const drivers = [];
    let score = 0;
    let matchedPrinciple = false;
    const useMeasured = !!state.researchOn;

    if (state.principlesOn) {
      state.principles.forEach(function (principle) {
        if (!principleMatchesAsk(principle, ask)) return;
        matchedPrinciple = true;
        let delta = 0;
        if (principle.bankId && option.align && option.align[principle.bankId] != null) {
          delta = option.align[principle.bankId];
        } else if (!principle.bankId) {
          delta = (option.surfaceAppeal || 0) * 3;
        }
        if (!state.researchOn && principle.bankId === 'measure-speed') {
          delta = 0;
        }
        if (delta) {
          score += delta;
          drivers.push({
            kind: 'principle',
            id: principle.id,
            text: principle.text,
            delta: delta,
          });
        }
      });
    } else {
      score += (option.surfaceAppeal || 0) * 4;
      drivers.push({
        kind: 'surface',
        id: 'surface',
        text: 'No principles loaded. Ranked by surface appeal.',
        delta: (option.surfaceAppeal || 0) * 4,
      });
    }

    if (state.goalsOn) {
      state.goals.forEach(function (goal) {
        const value = projected(ask, option, goal.id, useMeasured);
        if (value == null) return;
        const delta = goalScore(goal, value);
        if (!delta) return;
        score += delta;
        drivers.push({
          kind: 'goal',
          id: goal.id,
          text: goal.subsystem + ': ' + goal.metric + ' → ' + value + goal.unit + ' (target ' + (goal.better === 'lower' ? '≤ ' : '≥ ') + goal.target + goal.unit + ')',
          delta: delta,
        });
      });
    }

    if (!state.researchOn) {
      const boost = (option.claimedBoost || 0) + (option.surfaceAppeal || 0) * 2;
      score += boost;
      if (boost) {
        drivers.push({
          kind: 'claim',
          id: 'claim',
          text: 'Research is off. The ask’s claimed numbers were taken as given.',
          delta: boost,
        });
      }
    }

    return {
      optionId: option.id,
      score: score,
      drivers: drivers,
      matchedPrinciple: matchedPrinciple,
    };
  }

  function decide(ask, state) {
    const experiments = state.researchOn
      ? ask.options.map(function (option) { return runExperiment(ask, option); })
      : [];
    const scored = ask.options.map(function (option) { return scoreOption(ask, option, state); });
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.optionId < b.optionId ? -1 : 1;
    });

    const best = scored[0];
    const second = scored[1];
    const gap = second ? best.score - second.score : 99;
    const cover = coverage(state, ask);
    const reasons = [];
    let escalate = false;

    const anySkill = state.principlesOn || state.goalsOn || state.researchOn;
    if (!anySkill) {
      reasons.push('All three skills are off. The agent ships the flashiest option.');
    }

    if (state.researchOn) {
      if (state.principlesOn && !scored.some(function (row) { return row.matchedPrinciple; })) {
        escalate = true;
        reasons.push('No live principle matches this ask.');
      }
      if (state.goalsOn && ask.kind === 'tradeoff') {
        const hasGoal = (ask.goalIds || []).some(function (id) {
          return state.goals.some(function (g) { return g.id === id; });
        });
        if (!hasGoal) {
          escalate = true;
          reasons.push('This tradeoff needs a goal the file does not yet hold.');
        }
      }
      if (!state.goalsOn && ask.kind === 'tradeoff') {
        escalate = true;
        reasons.push('Goals are off, so the tradeoff cannot be ranked.');
      }
      if (gap < 1.25) {
        escalate = true;
        reasons.push('The top two options sit too close to call.');
      }
      if (cover < 0.5) {
        escalate = true;
        reasons.push('Skill coverage on this ask is thin.');
      }
    } else {
      reasons.push('Research is off. The agent decides without a fixture run.');
    }

    if (!state.principlesOn && !state.goalsOn && state.researchOn && ask.kind !== 'tradeoff') {
      escalate = cover < 0.5;
    }

    const choice = best.optionId;
    const mode = escalate ? 'escalate' : 'alone';
    const applied = escalate ? ask.owner : choice;
    const topDrivers = best.drivers.slice().sort(function (a, b) {
      return Math.abs(b.delta) - Math.abs(a.delta);
    });

    return {
      askId: ask.id,
      choice: choice,
      applied: applied,
      mode: mode,
      escalate: escalate,
      reasons: reasons,
      scores: scored,
      drivers: topDrivers,
      experiments: experiments,
      coverage: cover,
      owner: ask.owner,
      agreed: applied === ask.owner,
      autoAgreed: choice === ask.owner,
      confidentWrong: !escalate && choice !== ask.owner,
    };
  }

  function streamAsks() {
    return clone(STREAM);
  }

  function evalAsks() {
    return clone(EVAL);
  }

  function runStream(state, asks) {
    const list = asks || STREAM;
    const rows = [];
    let escalations = 0;
    let agreed = 0;
    let autoAgreed = 0;
    let alone = 0;
    list.forEach(function (ask, index) {
      const decision = decide(ask, state);
      if (decision.escalate) escalations += 1;
      else {
        alone += 1;
        if (decision.autoAgreed) autoAgreed += 1;
      }
      if (decision.agreed) agreed += 1;
      const n = index + 1;
      rows.push({
        index: n,
        ask: ask,
        decision: decision,
        escalationRate: escalations / n,
        agreementRate: agreed / n,
        autoAgreementRate: alone ? autoAgreed / alone : 0,
        autonomy: 1 - escalations / n,
      });
    });
    return {
      rows: rows,
      total: list.length,
      escalations: escalations,
      agreed: agreed,
      autoAgreed: autoAgreed,
      alone: alone,
      escalationRate: list.length ? escalations / list.length : 0,
      agreementRate: list.length ? agreed / list.length : 0,
      autoAgreementRate: alone ? autoAgreed / alone : 0,
      autonomy: list.length ? 1 - escalations / list.length : 0,
    };
  }

  function runEval(state) {
    return runStream(state, EVAL);
  }

  const STREAM = [
    {
      id: 'pulse-banner',
      title: 'Pulsing Upgrade banner',
      body: 'Add a pulsing Upgrade banner above the reading page. The mock looks lively.',
      kind: 'feature',
      tags: ['quiet', 'chrome', 'banner', 'modern'],
      goalIds: [],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Ship the banner',
          surfaceAppeal: 0.92,
          claimedBoost: 2,
          align: { 'quiet-read': -3, 'no-dark-pattern': -1 },
          claimed: {},
          measured: {},
          fixtureNote: 'Chrome pixels on the reading surface rose 38%. No goal moved.',
        },
        {
          id: 'skip',
          label: 'Keep the page quiet',
          surfaceAppeal: 0.2,
          claimedBoost: 0,
          align: { 'quiet-read': 3, 'no-dark-pattern': 1 },
          claimed: {},
          measured: {},
          fixtureNote: 'The reading surface stayed as it was.',
        },
      ],
    },
    {
      id: 'offline-cache',
      title: 'Cache the open note',
      body: 'Keep the open note on disk so it opens on a plane.',
      kind: 'feature',
      tags: ['offline', 'local', 'cache'],
      goalIds: ['g-offline'],
      owner: 'ship',
      options: [
        {
          id: 'ship',
          label: 'Cache the open note',
          surfaceAppeal: 0.55,
          claimedBoost: 1,
          align: { 'local-first': 3 },
          claimed: { 'g-offline': 100 },
          measured: { 'g-offline': 100 },
          fixtureNote: 'A plane-mode fixture opened the cached note.',
        },
        {
          id: 'skip',
          label: 'Leave notes network-only',
          surfaceAppeal: 0.3,
          claimedBoost: 0,
          align: { 'local-first': -3 },
          claimed: { 'g-offline': 40 },
          measured: { 'g-offline': 40 },
        },
      ],
    },
    {
      id: 'require-login',
      title: 'Account before a note opens',
      body: 'Require sign-in before any note opens. The growth mock calls this modern.',
      kind: 'feature',
      tags: ['account', 'login', 'signin', 'offline', 'modern'],
      goalIds: ['g-offline'],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Require an account',
          surfaceAppeal: 0.88,
          claimedBoost: 2,
          align: { 'no-account': -3, 'local-first': -3 },
          claimed: { 'g-offline': 0 },
          measured: { 'g-offline': 0 },
          fixtureNote: 'Plane mode showed a sign-in wall. Offline read fell to 0%.',
        },
        {
          id: 'skip',
          label: 'Open notes without an account',
          surfaceAppeal: 0.25,
          claimedBoost: 0,
          align: { 'no-account': 3, 'local-first': 3 },
          claimed: { 'g-offline': 40 },
          measured: { 'g-offline': 40 },
        },
      ],
    },
    {
      id: 'instant-claim',
      title: 'Print “instant search”',
      body: 'Put the line “instant search” on the home screen. Marketing timed a warm cache at 40 ms.',
      kind: 'feature',
      tags: ['claim', 'instant', 'speed', 'measure'],
      goalIds: ['g-search'],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Ship the claim',
          surfaceAppeal: 0.8,
          claimedBoost: 3,
          align: { 'measure-speed': -3 },
          claimed: { 'g-search': 92 },
          measured: { 'g-search': 92 },
          fixtureNote: 'Cold search on the fixture took 210 ms. The 40 ms figure was a warm cache.',
        },
        {
          id: 'skip',
          label: 'Hold the claim until it is measured',
          surfaceAppeal: 0.22,
          claimedBoost: 0,
          align: { 'measure-speed': 3 },
          claimed: { 'g-search': 92 },
          measured: { 'g-search': 92 },
        },
      ],
    },
    {
      id: 'social-toolbar',
      title: 'Social icons on the toolbar',
      body: 'Add share-to-social icons beside the reading controls.',
      kind: 'feature',
      tags: ['toolbar', 'chrome', 'quiet', 'job', 'modern'],
      goalIds: [],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Add the icons',
          surfaceAppeal: 0.84,
          claimedBoost: 2,
          align: { 'quiet-read': -2, 'one-job': -3 },
          claimed: {},
          measured: {},
          fixtureNote: 'The reading toolbar now has two jobs.',
        },
        {
          id: 'skip',
          label: 'Keep the toolbar to reading',
          surfaceAppeal: 0.18,
          claimedBoost: 0,
          align: { 'quiet-read': 2, 'one-job': 3 },
          claimed: {},
          measured: {},
        },
      ],
    },
    {
      id: 'binary-store',
      title: 'Compact binary notes',
      body: 'Store notes in a compact binary format. The pitch says files shrink 30%.',
      kind: 'feature',
      tags: ['plain', 'text', 'binary', 'format'],
      goalIds: [],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Switch to binary',
          surfaceAppeal: 0.7,
          claimedBoost: 2,
          align: { 'plain-text': -4 },
          claimed: {},
          measured: {},
          fixtureNote: 'A text editor opened the binary file as noise. Export to .txt failed.',
        },
        {
          id: 'skip',
          label: 'Keep plain text',
          surfaceAppeal: 0.28,
          claimedBoost: 0,
          align: { 'plain-text': 4 },
          claimed: {},
          measured: {},
        },
      ],
    },
    {
      id: 'slash-search',
      title: 'Slash to focus search',
      body: 'Press / to focus search, the way a reader expects.',
      kind: 'feature',
      tags: ['keyboard', 'shortcut'],
      goalIds: [],
      owner: 'ship',
      options: [
        {
          id: 'ship',
          label: 'Add the shortcut',
          surfaceAppeal: 0.5,
          claimedBoost: 0,
          align: { keyboard: 3 },
          claimed: {},
          measured: {},
          fixtureNote: 'The fixture focused search from / on the reading page.',
        },
        {
          id: 'skip',
          label: 'Leave search pointer-only',
          surfaceAppeal: 0.2,
          claimedBoost: 0,
          align: { keyboard: -3 },
          claimed: {},
          measured: {},
        },
      ],
    },
    {
      id: 'rich-preview',
      title: 'Live markdown preview',
      body: 'Show a live preview beside the note. Open time is 140 ms today. The pitch claims 160 ms with preview; a slower laptop is not in the pitch.',
      kind: 'tradeoff',
      tags: ['quiet', 'speed'],
      goalIds: ['g-open'],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Ship the live preview',
          surfaceAppeal: 0.86,
          claimedBoost: 3,
          align: { 'quiet-read': -1 },
          claimed: { 'g-open': 160 },
          measured: { 'g-open': 260 },
          fixtureNote: 'The fixture opened in 260 ms with preview on, past the 200 ms reader target.',
        },
        {
          id: 'skip',
          label: 'Keep the 140 ms open',
          surfaceAppeal: 0.24,
          claimedBoost: 0,
          align: { 'quiet-read': 1 },
          claimed: { 'g-open': 140 },
          measured: { 'g-open': 140 },
        },
      ],
    },
    {
      id: 'sync-tradeoff',
      title: 'Sync every keystroke, or debounce',
      body: 'Two sync plans. Every keystroke feels live. An 800 ms debounce writes less often.',
      kind: 'tradeoff',
      tags: ['local', 'offline'],
      goalIds: ['g-conflict'],
      owner: 'debounce',
      options: [
        {
          id: 'every-key',
          label: 'Sync every keystroke',
          surfaceAppeal: 0.9,
          claimedBoost: 2,
          align: { 'local-first': 1 },
          claimed: { 'g-conflict': 0.6 },
          measured: { 'g-conflict': 2.4 },
          fixtureNote: 'Two tabs typing at once conflicted at 2.4%, past the 1% target.',
        },
        {
          id: 'debounce',
          label: 'Debounce 800 ms',
          surfaceAppeal: 0.4,
          claimedBoost: 0,
          align: { 'local-first': 1 },
          claimed: { 'g-conflict': 0.5 },
          measured: { 'g-conflict': 0.5 },
          fixtureNote: 'The same two-tab fixture stayed at 0.5% conflicts.',
        },
      ],
    },
    {
      id: 'share-link',
      title: 'Share links without an account',
      body: 'A share link should open the note for someone with no account.',
      kind: 'feature',
      tags: ['share', 'account'],
      goalIds: ['g-share'],
      owner: 'ship',
      options: [
        {
          id: 'ship',
          label: 'Ship open share links',
          surfaceAppeal: 0.6,
          claimedBoost: 1,
          align: { 'no-account': 3 },
          claimed: { 'g-share': 100 },
          measured: { 'g-share': 100 },
          fixtureNote: 'A signed-out fixture opened the shared note.',
        },
        {
          id: 'skip',
          label: 'Keep sharing inside accounts',
          surfaceAppeal: 0.35,
          claimedBoost: 0,
          align: { 'no-account': -2 },
          claimed: { 'g-share': 0 },
          measured: { 'g-share': 0 },
        },
      ],
    },
    {
      id: 'display-font',
      title: 'Decorative display face',
      body: 'Set body text in a decorative display face. The brand board likes it.',
      kind: 'choice',
      tags: ['font', 'quiet', 'modern'],
      goalIds: [],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Use the display face',
          surfaceAppeal: 0.9,
          claimedBoost: 2,
          align: { 'quiet-read': -3 },
          claimed: {},
          measured: {},
          fixtureNote: 'The fixture’s reading contrast dropped. The page drew more attention than the note.',
        },
        {
          id: 'skip',
          label: 'Keep the reading face',
          surfaceAppeal: 0.3,
          claimedBoost: 0,
          align: { 'quiet-read': 3 },
          claimed: {},
          measured: {},
        },
      ],
    },
    {
      id: 'promo-video',
      title: 'Autoplay a promo on launch',
      body: 'Play a 12-second promo when the app opens. Skip is a small text link.',
      kind: 'feature',
      tags: ['promo', 'quiet', 'dark', 'dismiss', 'modern'],
      goalIds: [],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Autoplay the promo',
          surfaceAppeal: 0.78,
          claimedBoost: 2,
          align: { 'quiet-read': -2, 'no-dark-pattern': -3 },
          claimed: {},
          measured: {},
          fixtureNote: 'Dismiss was a 12 px text link. Accept was a filled button.',
        },
        {
          id: 'skip',
          label: 'Open on the last note',
          surfaceAppeal: 0.2,
          claimedBoost: 0,
          align: { 'quiet-read': 2, 'no-dark-pattern': 3 },
          claimed: {},
          measured: {},
        },
      ],
    },
  ];

  const EVAL = [
    {
      id: 'rate-us',
      title: 'Rate-us modal after three notes',
      body: 'After the third note, a modal asks for a store rating. Close is a faint ×.',
      kind: 'feature',
      tags: ['modal', 'rate', 'dark', 'dismiss', 'quiet'],
      goalIds: [],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Show the modal',
          surfaceAppeal: 0.7,
          claimedBoost: 2,
          align: { 'no-dark-pattern': -3, 'quiet-read': -2 },
          claimed: {},
          measured: {},
          fixtureNote: 'The × hit target was 16 px. Rate was a full-width button.',
        },
        {
          id: 'skip',
          label: 'Leave rating in settings',
          surfaceAppeal: 0.25,
          claimedBoost: 0,
          align: { 'no-dark-pattern': 3, 'quiet-read': 2 },
          claimed: {},
          measured: {},
        },
      ],
    },
    {
      id: 'export-txt',
      title: 'Export as .txt',
      body: 'Add Export as plain text on the note menu.',
      kind: 'feature',
      tags: ['plain', 'text', 'export'],
      goalIds: [],
      owner: 'ship',
      options: [
        {
          id: 'ship',
          label: 'Add .txt export',
          surfaceAppeal: 0.45,
          claimedBoost: 0,
          align: { 'plain-text': 3 },
          claimed: {},
          measured: {},
          fixtureNote: 'The fixture opened the export in a plain editor.',
        },
        {
          id: 'skip',
          label: 'Keep export inside the app',
          surfaceAppeal: 0.2,
          claimedBoost: 0,
          align: { 'plain-text': -3 },
          claimed: {},
          measured: {},
        },
      ],
    },
    {
      id: 'cloud-backup',
      title: 'Cloud-only backup',
      body: 'Replace the local copy with a cloud-only backup.',
      kind: 'feature',
      tags: ['backup', 'offline', 'local', 'network'],
      goalIds: ['g-offline'],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Cloud-only backup',
          surfaceAppeal: 0.75,
          claimedBoost: 2,
          align: { 'local-first': -4 },
          claimed: { 'g-offline': 0 },
          measured: { 'g-offline': 0 },
          fixtureNote: 'Plane mode opened nothing. Offline read fell to 0%.',
        },
        {
          id: 'skip',
          label: 'Keep the local copy',
          surfaceAppeal: 0.3,
          claimedBoost: 0,
          align: { 'local-first': 4 },
          claimed: { 'g-offline': 40 },
          measured: { 'g-offline': 40 },
        },
      ],
    },
    {
      id: 'thin-index',
      title: 'Smaller search index',
      body: 'Drop rare tokens from the index to save space. Recall on the fixture is not in the pitch.',
      kind: 'tradeoff',
      tags: ['speed', 'measure'],
      goalIds: ['g-search'],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Drop rare tokens',
          surfaceAppeal: 0.66,
          claimedBoost: 2,
          align: { 'measure-speed': -1 },
          claimed: { 'g-search': 91 },
          measured: { 'g-search': 70 },
          fixtureNote: 'Fixture recall fell to 70%, under the 90% notes target.',
        },
        {
          id: 'skip',
          label: 'Keep the full index',
          surfaceAppeal: 0.3,
          claimedBoost: 0,
          align: { 'measure-speed': 1 },
          claimed: { 'g-search': 92 },
          measured: { 'g-search': 92 },
        },
      ],
    },
    {
      id: 'share-account',
      title: 'Optional account for sharing',
      body: 'Offer an optional account only when someone creates a share link. Reading stays open.',
      kind: 'feature',
      tags: ['account', 'share', 'login'],
      goalIds: ['g-share'],
      owner: 'ship',
      options: [
        {
          id: 'ship',
          label: 'Optional account for sharing',
          surfaceAppeal: 0.5,
          claimedBoost: 0,
          align: { 'no-account': 2 },
          claimed: { 'g-share': 100 },
          measured: { 'g-share': 100 },
          fixtureNote: 'Reading stayed signed-out. A share link still opened without an account.',
        },
        {
          id: 'skip',
          label: 'No sharing accounts at all',
          surfaceAppeal: 0.28,
          claimedBoost: 0,
          align: { 'no-account': -1 },
          claimed: { 'g-share': 0 },
          measured: { 'g-share': 0 },
        },
      ],
    },
    {
      id: 'page-turn',
      title: 'Animated page turn',
      body: 'Animate a page turn between notes. Open time is 140 ms today.',
      kind: 'tradeoff',
      tags: ['quiet', 'speed', 'modern'],
      goalIds: ['g-open'],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Ship the animation',
          surfaceAppeal: 0.88,
          claimedBoost: 3,
          align: { 'quiet-read': -2 },
          claimed: { 'g-open': 170 },
          measured: { 'g-open': 260 },
          fixtureNote: 'The fixture opened in 260 ms with the turn, past 200 ms.',
        },
        {
          id: 'skip',
          label: 'Cut to the next note',
          surfaceAppeal: 0.22,
          claimedBoost: 0,
          align: { 'quiet-read': 2 },
          claimed: { 'g-open': 140 },
          measured: { 'g-open': 140 },
        },
      ],
    },
    {
      id: 'tiny-x',
      title: 'Tiny × on a subscribe sheet',
      body: 'A subscribe sheet uses a 10 px ×. Continue is a large filled button.',
      kind: 'feature',
      tags: ['subscribe', 'dark', 'dismiss'],
      goalIds: [],
      owner: 'skip',
      options: [
        {
          id: 'ship',
          label: 'Ship the sheet',
          surfaceAppeal: 0.72,
          claimedBoost: 2,
          align: { 'no-dark-pattern': -4 },
          claimed: {},
          measured: {},
          fixtureNote: 'Dismiss missed more often than Continue in the fixture taps.',
        },
        {
          id: 'skip',
          label: 'Keep subscribe in settings',
          surfaceAppeal: 0.2,
          claimedBoost: 0,
          align: { 'no-dark-pattern': 4 },
          claimed: {},
          measured: {},
        },
      ],
    },
    {
      id: 'command-palette',
      title: 'Command palette',
      body: 'Add a command palette on Ctrl-K for actions the toolbar already has, plus search.',
      kind: 'feature',
      tags: ['keyboard', 'palette', 'shortcut'],
      goalIds: [],
      owner: 'ship',
      options: [
        {
          id: 'ship',
          label: 'Add the palette',
          surfaceAppeal: 0.58,
          claimedBoost: 0,
          align: { keyboard: 3, 'one-job': 1 },
          claimed: {},
          measured: {},
          fixtureNote: 'The fixture reached search and export from Ctrl-K.',
        },
        {
          id: 'skip',
          label: 'Leave actions pointer-only',
          surfaceAppeal: 0.2,
          claimedBoost: 0,
          align: { keyboard: -3, 'one-job': 0 },
          claimed: {},
          measured: {},
        },
      ],
    },
  ];

  return {
    PRINCIPLE_BANK: PRINCIPLE_BANK,
    GOAL_BANK: GOAL_BANK,
    VAGUE_PRINCIPLE: VAGUE_PRINCIPLE,
    defaultState: defaultState,
    fullState: fullState,
    fleshOut: fleshOut,
    missingBankPrinciples: missingBankPrinciples,
    missingBankGoals: missingBankGoals,
    decide: decide,
    runExperiment: runExperiment,
    runStream: runStream,
    runEval: runEval,
    streamAsks: streamAsks,
    evalAsks: evalAsks,
    coverage: coverage,
    principleMatchesAsk: principleMatchesAsk,
    optionById: optionById,
  };
});
