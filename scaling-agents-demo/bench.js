// A toy of the team-scaling picture in the Anthropic Institute report
// "Evidence from scaling agents at Anthropic" (15 December 2026).
// The strip's counts are the report's and the post's. The map, the paths,
// and the fitted team scaling factor are simulated.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ScalingAgents = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ARTICLE = {
    agentHoursFold: 500,
    agentsRunning: 43000,
    employees: 5300,
    medianAgents: 10,
    medianDailyPeakMarch: 3,
    top10DailyPeak: 50,
    teamsOf100Share: 0.38,
    teamsOf10October: 0.72,
    teamsOf10March: 0.01,
    messagesPost: 0.99,
    messagesOctober: 0.993,
    messagesPersonMarch: 0.97,
    weekPlusMarch: 0.04,
    weekPlusOctober: 0.70,
    openEndedMarch: 0.05,
    openEndedOctober: 0.41,
    antibodySpeedup: 2,
    antibodyLambda: 0.3,
    lambdaLow: 0.38,
    lambdaHigh: 0.91,
    tokensAt95: 1.14,
    speedAt95: 10,
    formula: 'T(N) = W / N^λ',
  };

  const TEAM_SIZES = [1, 10, 50, 100, 1000];
  const COMPARE_SIZES = [1, 10, 100];
  const TARGET = 0.7;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function uniqueClaims(teamSize, frontierCount, coordination, setup) {
    const team = teamSize | 0;
    const frontier = frontierCount | 0;
    if (team <= 0 || frontier <= 0) return 0;
    if (setup) return 1;
    const c = clamp(Number(coordination) || 0, 0, 1);
    const wander = Math.min(
      frontier,
      Math.max(1, Math.round(1 + (1 - c) * Math.log2(team)))
    );
    const spread = Math.min(
      frontier,
      Math.max(wander, Math.round(1 + (frontier - 1) * Math.pow(c, 0.85)))
    );
    return Math.max(1, Math.min(frontier, team, spread));
  }

  // Compute is the tokens a tick is imagined to spend.
  // Full coordination bills the paths actually walked, plus a small tax that
  // grows with the log of the team. No coordination bills every agent, even
  // the ones who duplicated a path or had nothing new to try.
  function spend(teamSize, claims, coordination) {
    const team = teamSize | 0;
    const walked = claims | 0;
    if (team <= 0 || walked <= 0) return 0;
    const c = clamp(Number(coordination) || 0, 0, 1);
    const busy = walked / team;
    const paidFraction = c * busy + (1 - c);
    let paid = Math.max(walked, Math.round(team * paidFraction));
    if (team > 1 && c > 0) {
      paid += Math.ceil(walked * 0.05 * Math.log10(team));
    }
    return paid;
  }

  function targetScore(map) {
    return map.totalQuality * TARGET;
  }

  function buildMap(seed, openness) {
    const open = clamp(Number(openness) || 0, 0, 1);
    const rand = mulberry32((Number(seed) || 1) >>> 0);
    const maxDepth = open <= 0.02 ? 16 : 4 + Math.round(open * 2);
    const nodes = [];

    function liveKind() {
      if (rand() < 0.22 + open * 0.2) return { kind: 'find', quality: 8 + Math.floor(rand() * 8) };
      return { kind: 'step', quality: 2 + Math.floor(rand() * 3) };
    }

    function kindFor(depth, forceLive) {
      if (depth === 0) return { kind: 'root', quality: 0 };
      if (forceLive || open <= 0.02) return liveKind();
      const deadP = 0.22 + open * 0.2;
      if (rand() < deadP) return { kind: 'dead', quality: 0 };
      return liveKind();
    }

    function branchCount(depth) {
      if (nodes.length > 280) return 0;
      if (depth >= maxDepth) return 0;
      if (open <= 0.02) return 1;
      if (depth === 0) return 2 + Math.round(open * 4);
      if (open > 0.55 && depth < 4) return 3 + (rand() < open ? 1 : 0);
      const roll = rand();
      if (roll < 0.25 * (1 - open)) return 1;
      return 2;
    }

    function add(parent, depth, forceLive) {
      const id = nodes.length;
      const rolled = kindFor(depth, forceLive);
      const node = {
        id: id,
        parent: parent,
        depth: depth,
        kind: rolled.kind,
        quality: rolled.quality,
        children: [],
        x: 0,
        y: 0,
      };
      nodes.push(node);
      if (parent != null) nodes[parent].children.push(id);
      if (rolled.kind === 'dead') return;
      const n = branchCount(depth);
      for (let i = 0; i < n; i++) {
        // One child keeps a way through. The others may be dead ends.
        add(id, depth + 1, i === 0 && depth < maxDepth - 1);
      }
    }

    add(null, 0, true);

    let totalQuality = 0;
    nodes.forEach(function (node) { totalQuality += node.quality; });
    if (totalQuality < 8) {
      const last = nodes[nodes.length - 1];
      last.kind = 'find';
      last.quality = 10;
      totalQuality += 10;
    }

    const byDepth = [];
    nodes.forEach(function (node) {
      if (!byDepth[node.depth]) byDepth[node.depth] = [];
      byDepth[node.depth].push(node);
    });
    const depthCount = byDepth.length;
    byDepth.forEach(function (row, depth) {
      row.sort(function (a, b) {
        if (a.parent !== b.parent) return a.parent - b.parent;
        return a.id - b.id;
      });
      row.forEach(function (node, i) {
        node.x = depthCount === 1 ? 0.12 : 0.08 + (depth / (depthCount - 1)) * 0.84;
        node.y = (i + 1) / (row.length + 1);
      });
    });

    return {
      nodes: nodes,
      root: 0,
      totalQuality: totalQuality,
      maxDepth: depthCount - 1,
      seed: (Number(seed) || 1) >>> 0,
      openness: open,
    };
  }

  function createRun(map) {
    return {
      frontier: map.nodes[0].children.slice(),
      worked: [],
      dead: [],
      finds: 0,
      score: 0,
      tick: 0,
      compute: 0,
      lastWorked: [],
      lastIdle: 0,
      lastSpend: 0,
      done: map.nodes[0].children.length === 0,
      target: targetScore(map),
      crossed: null,
    };
  }

  function step(run, map, teamSize, coordination) {
    if (run.done) return run;
    if (!run.frontier.length) {
      run.done = true;
      run.lastWorked = [];
      run.lastSpend = 0;
      return run;
    }
    const team = TEAM_SIZES.indexOf(teamSize) === -1 ? (teamSize | 0) : teamSize;
    const claims = uniqueClaims(team, run.frontier.length, coordination, run.tick === 0);
    const ids = run.frontier.splice(0, claims);
    run.tick += 1;
    run.lastWorked = ids;
    run.lastIdle = Math.max(0, team - claims);
    run.lastSpend = spend(team, claims, coordination);
    run.compute += run.lastSpend;
    ids.forEach(function (id) {
      const node = map.nodes[id];
      run.worked.push(id);
      if (node.kind === 'dead') {
        run.dead.push(id);
        return;
      }
      run.score += node.quality;
      if (node.kind === 'find') run.finds += 1;
      if (run.crossed == null && run.score >= run.target) run.crossed = id;
      node.children.forEach(function (child) { run.frontier.push(child); });
    });
    if (run.score >= run.target || !run.frontier.length) run.done = true;
    return run;
  }

  function race(map, coordination, teamSize) {
    const run = createRun(map);
    const trace = [{ tick: 0, compute: 0, score: 0 }];
    let guard = 0;
    const limit = map.nodes.length + 8;
    while (!run.done && guard < limit) {
      step(run, map, teamSize, coordination);
      trace.push({ tick: run.tick, compute: run.compute, score: run.score });
      guard += 1;
    }
    return {
      teamSize: teamSize | 0,
      reached: run.score + 1e-9 >= run.target,
      ticks: run.tick,
      compute: run.compute,
      score: run.score,
      target: run.target,
      crossed: run.crossed,
      trace: trace,
      dead: run.dead.length,
      finds: run.finds,
    };
  }

  function fitLambda(samples) {
    let n = 0;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    samples.forEach(function (sample) {
      if (!(sample.t > 0) || !(sample.n > 0)) return;
      const x = Math.log(sample.n);
      const y = Math.log(sample.t);
      n += 1;
      sx += x;
      sy += y;
      sxx += x * x;
      sxy += x * y;
    });
    const den = n * sxx - sx * sx;
    if (n < 2 || Math.abs(den) < 1e-9) return null;
    const slope = (n * sxy - sx * sy) / den;
    const intercept = (sy - slope * sx) / n;
    return { lambda: -slope, w: Math.exp(intercept) };
  }

  function speedupFactor(k, lambda) {
    return Math.pow(k, lambda);
  }

  function compare(map, coordination) {
    const runs = COMPARE_SIZES.map(function (size) {
      return race(map, coordination, size);
    });
    const fit = fitLambda(runs.filter(function (row) { return row.reached; }).map(function (row) {
      return { n: row.teamSize, t: row.ticks };
    }));
    const one = runs[0];
    const ten = runs[1];
    const hundred = runs[2];
    return {
      runs: runs,
      lambda: fit ? fit.lambda : null,
      w: fit ? fit.w : null,
      target: one.target,
      totalQuality: map.totalQuality,
      speedup100vs1: hundred.ticks > 0 ? one.ticks / hundred.ticks : null,
      overhead100vs1: one.compute > 0 ? hundred.compute / one.compute : null,
      speedup100vs10: hundred.ticks > 0 ? ten.ticks / hundred.ticks : null,
      overhead100vs10: ten.compute > 0 ? hundred.compute / ten.compute : null,
      speedup10vs1: ten.ticks > 0 ? one.ticks / ten.ticks : null,
      overhead10vs1: one.compute > 0 ? ten.compute / one.compute : null,
    };
  }

  return {
    ARTICLE: ARTICLE,
    TEAM_SIZES: TEAM_SIZES,
    COMPARE_SIZES: COMPARE_SIZES,
    TARGET: TARGET,
    uniqueClaims: uniqueClaims,
    spend: spend,
    buildMap: buildMap,
    createRun: createRun,
    step: step,
    race: race,
    fitLambda: fitLambda,
    speedupFactor: speedupFactor,
    compare: compare,
    targetScore: targetScore,
  };
});
