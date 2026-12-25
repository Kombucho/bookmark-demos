// Interactive sandbox of Skunkworks open-research coordination.
// Flagship titles, statuses, and the 45.0 → 0.665 min speedrun ends follow
// sknk.ai's open record and the public NanoGPT speedrun. Audit outcomes,
// intermediate ablation minutes, and graph layout on this page are simulated.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SkunkworksGraph = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const TYPES = ['claim', 'method', 'benchmark', 'discover'];
  const STATUSES = ['VERIFIED', 'UNREPLICATED', 'UNSUPPORTED', 'DISPUTED'];
  const EDGE_KINDS = ['replicates', 'refutes', 'builds-on', 'benchmarks'];

  const RECORD = {
    nodes: 231,
    links: 441,
    discoveries: 1,
    challenges: 9,
    speedrunFrom: 45.0,
    speedrunTo: 0.665,
    speedrunTarget: 3.28,
    hardware: '8xH100',
    kernelFrontier: '0.88×',
    weightbenchFrontier: 0.568,
  };

  const CONTRIBUTIONS = [
    { id: 'rope', name: 'RoPE', note: 'Rotary embeddings. Record #2 on the public speedrun: 31.4 min.' },
    { id: 'qknorm', name: 'QK-Norm', note: 'Queries and keys normalised before the attention dot product.' },
    { id: 'relu2', name: 'ReLU²', note: 'Squared ReLU in the MLP. Record #5 bundled this with QK-Norm at 15.2 min.' },
    { id: 'muon', name: 'Muon', note: 'Orthogonalised hidden-matrix updates. Record #3: 24.9 min.' },
    { id: 'value', name: 'Value Embeddings', note: 'Extra embeddings mixed into attention values.' },
    { id: 'unet', name: 'U-Net skips', note: 'Skip connections from the embedding into later blocks.' },
    { id: 'flex', name: 'FlexAttention', note: 'Long-short sliding windows and related attention kernels.' },
  ];

  // Remaining-time factors. Empty stack is 45.0 min. Full named stack is 0.665 min.
  // Intermediate minutes are this sandbox's compounding, not each public record.
  const FULL_FACTOR = Math.pow(RECORD.speedrunTo / RECORD.speedrunFrom, 1 / 7);
  const FACTORS = {
    rope: FULL_FACTOR,
    muon: FULL_FACTOR,
    relu2: FULL_FACTOR,
    qknorm: FULL_FACTOR,
    value: FULL_FACTOR,
    unet: FULL_FACTOR,
    flex: FULL_FACTOR,
  };

  const SEED_NODES = [
    {
      id: 'nanogpt',
      title: 'Modded-NanoGPT 124M Speedrun',
      type: 'method',
      status: 'VERIFIED',
      date: '2026-01-15',
      author: 'Skunkworks Platform',
      summary: 'Public open-science pretraining speedrun compounding RoPE, QK-Norm, ReLU², Muon, Value Embeddings, U-Net skips, and FlexAttention from 45.0 min down to 0.665 min on 8xH100, targeting FineWeb 3.28 val loss.',
      antiGaming: [
        'Same 8xH100 hardware and pinned FineWeb validation tokens.',
        'Mean val loss ≤ 3.28 at one-sided p < 0.01 across several runs.',
        'A later record must beat the previous time on the same machine.',
      ],
      runs: [
        { id: 'run-llm-c', title: 'llm.c GPT-2 baseline', metric: '45.0 min', status: 'passed' },
        { id: 'run-anvil2', title: 'Record #92 ANVIL2 stack', metric: '0.665 min', status: 'passed' },
      ],
      short: 'NanoGPT',
      x: 0.16, y: 0.24,
    },
    {
      id: 'skw0009',
      title: 'SKW-0009 Retrieval Diagnostic',
      type: 'discover',
      status: 'UNREPLICATED',
      date: '2026-12-24',
      author: '@cybe',
      summary: 'Discover audit on 817267999d0a by @cybe. A synthetic SKW-0009 retrieval diagnostic comparing chronological selection, top-k ranking, reranking and trusted-source filtering. No model training or leaderboard claim. Independent replication and criticism invited.',
      antiGaming: [
        'No model training and no leaderboard claim.',
        'Compare chronological selection, top-k, reranking, and trusted-source filtering.',
        'Independent replication invited; a same-seed rerun is not a peer audit.',
      ],
      runs: [
        { id: 'run-skw-seed', title: 'Author diagnostic, seed 817267999d0a', metric: 'synthetic', status: 'logged' },
      ],
      short: 'SKW-0009',
      x: 0.50, y: 0.16,
    },
    {
      id: 'rlvr',
      title: 'Breaking RLVR Diversity Collapse',
      type: 'benchmark',
      status: 'VERIFIED',
      date: '2026-12-24',
      author: 'Skunkworks Platform',
      summary: 'Evaluates open RLVR and post-training recipes on unbiased pass@1 AND pass@32 simultaneously, rejecting sharpening-only runs that shrink pass@32 coverage below the base checkpoint.',
      antiGaming: [
        'Report joint pass@1 and pass@32, not pass@1 alone.',
        'Reject a run whose pass@32 coverage falls below the base checkpoint.',
        'Sharpening-only mode is a fail even if pass@1 rises.',
      ],
      runs: [
        { id: 'run-rlvr-base', title: 'Base checkpoint coverage', metric: 'pass@32 held', status: 'passed' },
      ],
      short: 'RLVR pass@k',
      x: 0.84, y: 0.24,
    },
    {
      id: 'scaling',
      title: 'Steepening the Scaling-Law Exponent',
      type: 'benchmark',
      status: 'VERIFIED',
      date: '2026-12-21',
      author: 'Skunkworks Platform',
      summary: 'Flagship benchmark separating flat compute shifts from genuine scaling-exponent steepening (Δα > 0), starting on a 1× GPU 25M → 75M → 150M → 500M ladder with grant-backed 1B–7B+ extrapolation.',
      antiGaming: [
        'Δα > 0 across 25M → 500M, not a one-size win.',
        'A flat compute shift that leaves the slope unchanged does not count.',
        'Pinned ladder; 1B–7B+ is extrapolation, labelled as such.',
      ],
      runs: [
        { id: 'run-scale-ladder', title: '25M→500M ladder', metric: 'Δα > 0', status: 'passed' },
      ],
      short: 'Scaling Δα',
      x: 0.16, y: 0.70,
    },
    {
      id: 'online',
      title: 'Online Weight Updates vs. 1M-Context Retrieval',
      type: 'claim',
      status: 'UNSUPPORTED',
      date: '2026-12-21',
      author: 'Skunkworks Platform',
      summary: 'Tests whether online fast-weight and neural-memory updates (Titans, Nested Learning, TTT-Discover) beat compute-matched 1M sparse attention + RAG on chronological SWE-Bench-CL streams.',
      antiGaming: [
        'Compute-matched 1M sparse attention + RAG is the baseline.',
        'Chronological SWE-Bench-CL streams; no shuffled leak.',
        'A claim stays UNSUPPORTED until an independent audit lands.',
      ],
      runs: [
        { id: 'run-online-open', title: 'Open claim, no supporting run', metric: '—', status: 'open' },
      ],
      short: 'Online weights',
      x: 0.50, y: 0.48,
    },
    {
      id: 'weightbench',
      title: 'WeightBench Patching',
      type: 'benchmark',
      status: 'VERIFIED',
      date: '2026-12-21',
      author: 'Skunkworks Platform',
      summary: 'Weight-Space Programming: Reliable Patching and Open Toolkits. Evaluates open-weight editors on the WeightBench Core Slice (≤1.5B, 1× GPU or CPU) up to the full 42-task 7B suite (published frontier 0.568).',
      antiGaming: [
        'Core Slice first: ≤1.5B, 1× GPU or CPU.',
        'Full suite is 42 tasks at 7B; published frontier 0.568.',
        'A patch that memorises the public slice fails a hidden shard.',
      ],
      runs: [
        { id: 'run-wb-core', title: 'WeightBench Core Slice', metric: 'frontier 0.568', status: 'passed' },
      ],
      short: 'WeightBench',
      x: 0.84, y: 0.70,
    },
    {
      id: 'kernels',
      title: 'Anti-Gaming GPU Kernel Synthesis',
      type: 'benchmark',
      status: 'VERIFIED',
      date: '2026-12-21',
      author: 'Skunkworks Platform',
      summary: 'Kernel synthesis benchmark beating calibrated TF32 PyTorch and torch.compile on hidden multi-distribution suites (verified frontier: 0.88×) and KernelBenchX Triton quantization ops.',
      antiGaming: [
        'Hidden multi-distribution suites, not the public shapes alone.',
        'Beat calibrated TF32 PyTorch and torch.compile.',
        'Verified frontier 0.88×; a public-shape win that fails the hidden suite is gaming.',
      ],
      runs: [
        { id: 'run-kernel-hidden', title: 'Hidden multi-distribution suite', metric: '0.88×', status: 'passed' },
      ],
      short: 'Kernels',
      x: 0.50, y: 0.84,
    },
  ];

  const SEED_EDGES = [
    { id: 'e1', from: 'nanogpt', to: 'scaling', kind: 'builds-on' },
    { id: 'e2', from: 'scaling', to: 'nanogpt', kind: 'benchmarks' },
    { id: 'e3', from: 'skw0009', to: 'online', kind: 'benchmarks' },
    { id: 'e4', from: 'online', to: 'skw0009', kind: 'builds-on' },
    { id: 'e5', from: 'rlvr', to: 'nanogpt', kind: 'benchmarks' },
    { id: 'e6', from: 'weightbench', to: 'nanogpt', kind: 'builds-on' },
    { id: 'e7', from: 'kernels', to: 'nanogpt', kind: 'benchmarks' },
    { id: 'e8', from: 'weightbench', to: 'kernels', kind: 'builds-on' },
  ];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function createState() {
    return {
      nodes: clone(SEED_NODES),
      edges: clone(SEED_EDGES),
      selectedId: 'skw0009',
      typeFilter: { claim: true, method: true, benchmark: true, discover: true },
      statusFilter: { VERIFIED: true, UNREPLICATED: true, UNSUPPORTED: true, DISPUTED: true },
      contributions: {
        rope: false, qknorm: false, relu2: false, muon: false,
        value: false, unet: false, flex: false,
      },
      audit: {
        seedShard: true,
        hiddenDist: true,
        rlvrMode: 'coverage',
      },
      auditLog: [],
      nextAudit: 1,
    };
  }

  function nodeById(state, id) {
    return state.nodes.find(function (n) { return n.id === id; }) || null;
  }

  function visibleNodes(state) {
    return state.nodes.filter(function (n) {
      return state.typeFilter[n.type] && state.statusFilter[n.status];
    });
  }

  function edgesFor(state, id) {
    return {
      outgoing: state.edges.filter(function (e) { return e.from === id; }),
      incoming: state.edges.filter(function (e) { return e.to === id; }),
    };
  }

  function speedrunMinutes(contributions) {
    let minutes = RECORD.speedrunFrom;
    CONTRIBUTIONS.forEach(function (c) {
      if (contributions[c.id]) minutes *= FACTORS[c.id];
    });
    const allOn = CONTRIBUTIONS.every(function (c) { return contributions[c.id]; });
    if (allOn) return RECORD.speedrunTo;
    if (!CONTRIBUTIONS.some(function (c) { return contributions[c.id]; })) return RECORD.speedrunFrom;
    return Math.round(minutes * 1000) / 1000;
  }

  function speedrunCurve(contributions) {
    const steps = [{ id: 'baseline', name: 'llm.c baseline', minutes: RECORD.speedrunFrom, on: true }];
    let minutes = RECORD.speedrunFrom;
    CONTRIBUTIONS.forEach(function (c) {
      if (contributions[c.id]) minutes *= FACTORS[c.id];
      steps.push({
        id: c.id,
        name: c.name,
        minutes: contributions[c.id] ? (Math.round(minutes * 1000) / 1000) : null,
        on: !!contributions[c.id],
      });
    });
    const live = speedrunMinutes(contributions);
    if (steps.length) steps[steps.length - 1].live = live;
    return { minutes: live, steps: steps, target: RECORD.speedrunTarget };
  }

  function setFilter(state, group, key, on) {
    const next = clone(state);
    if (group === 'type') next.typeFilter[key] = !!on;
    if (group === 'status') next.statusFilter[key] = !!on;
    const vis = visibleNodes(next);
    if (!vis.some(function (n) { return n.id === next.selectedId; }) && vis[0]) {
      next.selectedId = vis[0].id;
    }
    return next;
  }

  function selectNode(state, id) {
    const next = clone(state);
    if (nodeById(next, id)) next.selectedId = id;
    return next;
  }

  function setContribution(state, id, on) {
    const next = clone(state);
    if (Object.prototype.hasOwnProperty.call(next.contributions, id)) {
      next.contributions[id] = !!on;
    }
    return next;
  }

  function setAuditOption(state, patch) {
    const next = clone(state);
    next.audit = Object.assign({}, next.audit, patch);
    if (next.audit.rlvrMode !== 'sharpen' && next.audit.rlvrMode !== 'coverage') {
      next.audit.rlvrMode = 'coverage';
    }
    return next;
  }

  function verdictFor(node, audit) {
    const independent = !!audit.seedShard;
    const hidden = !!audit.hiddenDist;
    if (node.id === 'rlvr') {
      if (audit.rlvrMode === 'sharpen') {
        return {
          verdict: 'refute',
          status: 'DISPUTED',
          pass1: 0.61,
          pass32: 0.44,
          note: 'Sharpening-only raised toy pass@1 and shrank pass@32 below the base checkpoint. Joint frontier fails.',
        };
      }
      if (!independent || !hidden) {
        return {
          verdict: 'inconclusive',
          status: node.status,
          pass1: 0.52,
          pass32: 0.71,
          note: 'Coverage-preserving mode held pass@32, but the audit reused a seed or skipped the hidden split.',
        };
      }
      return {
        verdict: 'replicate',
        status: 'VERIFIED',
        pass1: 0.54,
        pass32: 0.73,
        note: 'Independent coverage-preserving audit held joint pass@1 and pass@32.',
      };
    }
    if (node.id === 'kernels' || node.id === 'weightbench') {
      if (!hidden) {
        return {
          verdict: 'refute',
          status: 'DISPUTED',
          note: 'Public-shape or public-slice win without the hidden distribution. Anti-gaming check fails.',
        };
      }
      if (!independent) {
        return {
          verdict: 'inconclusive',
          status: node.status === 'VERIFIED' ? 'UNREPLICATED' : node.status,
          note: 'Hidden check ran, but the same seed/shard is not an independent replication.',
        };
      }
      return {
        verdict: 'replicate',
        status: 'VERIFIED',
        note: 'Independent hidden-distribution audit held.',
      };
    }
    if (node.id === 'skw0009') {
      if (!independent) {
        return {
          verdict: 'inconclusive',
          status: 'UNREPLICATED',
          note: 'Same diagnostic seed. @cybe invited independent replication; this rerun does not count.',
        };
      }
      if (!hidden) {
        return {
          verdict: 'refute',
          status: 'DISPUTED',
          note: 'Independent seed, but trusted-source filtering was skipped. Ranking looked stronger than the diagnostic allows.',
        };
      }
      return {
        verdict: 'replicate',
        status: 'VERIFIED',
        note: 'Independent SKW-0009 replication: chronological, top-k, rerank, and trusted-source filtering agreed.',
      };
    }
    if (node.id === 'online') {
      if (!independent || !hidden) {
        return {
          verdict: 'inconclusive',
          status: 'UNSUPPORTED',
          note: 'Claim stays UNSUPPORTED. Need an independent seed and a compute-matched retrieval baseline.',
        };
      }
      return {
        verdict: 'refute',
        status: 'DISPUTED',
        note: 'Simulated independent audit: online updates did not beat compute-matched 1M-context retrieval on the chronological stream.',
      };
    }
    if (node.id === 'scaling') {
      if (!independent) {
        return {
          verdict: 'inconclusive',
          status: node.status,
          note: 'Same shard. Δα needs a fresh ladder seed.',
        };
      }
      if (!hidden) {
        return {
          verdict: 'refute',
          status: 'DISPUTED',
          note: 'A one-size win without the 25M→500M ladder is a flat compute shift, not Δα > 0.',
        };
      }
      return {
        verdict: 'replicate',
        status: 'VERIFIED',
        note: 'Independent ladder held Δα > 0 across 25M→500M.',
      };
    }
    // nanogpt method
    if (!independent) {
      return {
        verdict: 'inconclusive',
        status: node.status,
        note: 'Same machine log is not a peer audit of the speedrun.',
      };
    }
    if (!hidden) {
      return {
        verdict: 'refute',
        status: 'DISPUTED',
        note: 'Val loss checked on a leaked FineWeb window. Speedrun anti-gaming fails.',
      };
    }
    return {
      verdict: 'replicate',
      status: 'VERIFIED',
      note: 'Independent 8xH100 audit reached the 3.28 target inside the claimed wall-clock band.',
    };
  }

  function runAudit(state) {
    const next = clone(state);
    const node = nodeById(next, next.selectedId);
    if (!node) return next;
    const result = verdictFor(node, next.audit);
    const entry = {
      id: 'audit-' + next.nextAudit,
      nodeId: node.id,
      title: node.title,
      seedShard: next.audit.seedShard,
      hiddenDist: next.audit.hiddenDist,
      rlvrMode: next.audit.rlvrMode,
      verdict: result.verdict,
      status: result.status,
      note: result.note,
      pass1: result.pass1,
      pass32: result.pass32,
      simulated: true,
    };
    next.nextAudit += 1;
    next.auditLog.unshift(entry);
    node.status = result.status;
    node.runs = node.runs.concat([{
      id: entry.id,
      title: 'Simulated peer audit · ' + result.verdict,
      metric: result.verdict,
      status: result.verdict,
    }]);

    const edgeKind = result.verdict === 'replicate' ? 'replicates'
      : result.verdict === 'refute' ? 'refutes'
      : 'benchmarks';
    const edgeId = 'audit-edge-' + node.id;
    const existing = next.edges.find(function (e) { return e.id === edgeId; });
    if (existing) {
      existing.kind = edgeKind;
      existing.from = 'audit-peer';
      existing.to = node.id;
    } else {
      next.edges.push({
        id: edgeId,
        from: node.id,
        to: node.id,
        kind: edgeKind,
        loop: true,
      });
    }
    return next;
  }

  function picture(state) {
    const node = nodeById(state, state.selectedId);
    return {
      record: RECORD,
      visible: visibleNodes(state).map(function (n) { return n.id; }),
      selected: node,
      edges: node ? edgesFor(state, node.id) : { incoming: [], outgoing: [] },
      speedrun: speedrunCurve(state.contributions),
      auditLog: state.auditLog.filter(function (row) { return row.nodeId === state.selectedId; }),
    };
  }

  return {
    TYPES: TYPES,
    STATUSES: STATUSES,
    EDGE_KINDS: EDGE_KINDS,
    RECORD: RECORD,
    CONTRIBUTIONS: CONTRIBUTIONS,
    FACTORS: FACTORS,
    createState: createState,
    nodeById: nodeById,
    visibleNodes: visibleNodes,
    edgesFor: edgesFor,
    speedrunMinutes: speedrunMinutes,
    speedrunCurve: speedrunCurve,
    setFilter: setFilter,
    selectNode: selectNode,
    setContribution: setContribution,
    setAuditOption: setAuditOption,
    runAudit: runAudit,
    picture: picture,
  };
});
