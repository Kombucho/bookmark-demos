// Simulated scrubber for the Lyra-326M pretrain described in luka0x12/Lyra.
// Endpoints, the 35.2 dashboard figure, the 20,000-step rewind, the 645M-token
// data crash, and the Luxembourg line are taken from that repo. The curve
// between the endpoints, and any mark the ledger does not timestamp, is simulated.

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.LyraRun = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const VOCAB = 16384;
  const START_LOSS = Math.log(VOCAB);
  const END_LOSS = 2.3213;
  const STEPS = 195312;
  const TOKENS_PER_STEP = 32768;
  const BUDGET = STEPS * TOKENS_PER_STEP;
  const ACCUM = 8;
  const DECAY = 3.2;
  const TOK_PER_SEC = 10000;
  const KWH = 57;
  const REWIND_STEPS = 20000;
  const REWIND_TOKENS = REWIND_STEPS * TOKENS_PER_STEP;
  const LOST_HOURS_STATED = 10;
  const DRUNK_TOKENS = 1.5e9;
  const DATA_TOKENS = 645e6;
  const CUDA_TOKENS = 2 * TOKENS_PER_STEP;
  const UI_STEPS = 1000;
  const SFT_TAIL = 5e8;
  const AXIS_END = BUDGET + SFT_TAIL;
  const SOUP = "⁇ user|> |||||||||";
  const BUCKETS = [128, 256, 384, 512, 768, 1024];
  const SIMULATED_SHAPES = 240;
  const ILLUSION_TARGET = 4.4;
  const ILLUSION_HALF = 1.1e8;

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function trueLoss(tokens) {
    const u = clamp(tokens, 0, BUDGET) / BUDGET;
    const span = START_LOSS - END_LOSS;
    const e0 = Math.exp(-DECAY);
    const w = (Math.exp(-DECAY * u) - e0) / (1 - e0);
    return END_LOSS + span * w;
  }

  function tokenAtLoss(target) {
    const span = START_LOSS - END_LOSS;
    const w = (target - END_LOSS) / span;
    if (w <= 0 || w >= 1) throw new RangeError("loss is outside the curve");
    const e0 = Math.exp(-DECAY);
    const expTerm = w * (1 - e0) + e0;
    const u = -Math.log(expTerm) / DECAY;
    return u * BUDGET;
  }

  const illusionAt = tokenAtLoss(ILLUSION_TARGET);
  const noiseAt = illusionAt - 4.5e8;
  const rewindEnd = illusionAt + 9e8;
  const rewindStart = rewindEnd - REWIND_TOKENS;
  const leakAt = rewindEnd + 1.05e9;

  function point(fields, at, half) {
    return Object.assign({
      seek: at,
      start: at - half,
      end: at + half,
      tokenSource: "simulated",
    }, fields);
  }

  const LEDGER = [
    point({
      id: "cuda",
      n: 4,
      title: "CUDA graph collision",
      phase: "pretrain",
      summary: "torch.compile(mode=\"max-autotune\") keeps CUDA graphs, which need fixed addresses. Gradient accumulation with set_to_none=True frees .grad and allocates it again inside the graph.",
      fix: "The run went back to mode=\"default\". The docs page says this crashed on step 2.",
      placement: "The mark is step 2 of this axis. That is a reading of “step 2,” not a timestamp from the log.",
    }, CUDA_TOKENS, 9e7),
    point({
      id: "ce",
      n: 5,
      title: "The 134 MB cast",
      phase: "pretrain",
      summary: "A manual .float() on the logits built a 134 MB fp32 tensor before the loss kernel. The card has 8 GB.",
      fix: "Drop the cast. F.cross_entropy accepts bf16 and upcasts inside the kernel.",
      placement: "Simulated placement. The ledger does not say when the cast first ran.",
    }, 3e8, 7e7),
    point({
      id: "data",
      n: 3,
      title: "Data prep OOM",
      phase: "data",
      tokenSource: "documented",
      summary: "Token ids sat in Python lists, about 36 bytes each. The OS killed the builder at 645M tokens on a 32 GB machine.",
      fix: "Stream the documents and flush raw int32 chunks. The docs page says the flush is every 4M tokens and the peak then stays under 1 GB.",
      placement: "645M is the documented corpus count. It is the builder dying, not a training step on this curve.",
    }, DATA_TOKENS, 7e7),
    point({
      id: "noise",
      n: 9,
      title: "Random validation",
      phase: "pretrain",
      summary: "evaluate() drew new windows on every call, so the dots bounced and a real drop was hard to see.",
      fix: "Draw the seeds once and score those same windows every time.",
      placement: "Simulated placement. The ledger does not give a step for this one.",
    }, noiseAt, 8e7),
    point({
      id: "illusion",
      n: 1,
      title: "The 8× loss illusion",
      phase: "pretrain",
      summary: "The dashboard showed 35.2 in the README, and about 35 while validation was about 4.4 in the architecture note. The accumulator added one mean per micro-step, eight per optimizer step, and the readout divided only by the optimizer steps.",
      fix: "Divide by optimizer steps times 8. The model was fine. The UI math was wrong.",
      placement: "4.4 and 35.2 are the ledger’s numbers. The token where this curve passes through 4.4 is simulated.",
    }, illusionAt, ILLUSION_HALF),
    {
      id: "rewind",
      n: 2,
      title: "The resume rewind",
      phase: "pretrain",
      seek: rewindEnd,
      start: rewindStart,
      end: rewindEnd,
      tokenSource: "simulated",
      summary: "best.pt updated only when validation improved. On a flat stretch, --resume loaded the stale file. The README says 20,000 steps and about 10 hours.",
      fix: "last.pt saves on a timer. The docs page says every 500 steps, and resume prefers that file.",
      placement: "The 20,000 steps and the 10 hours are from the write-up. Where the stretch sits on this axis is simulated. At 10,000 tok/s those steps are about 18.2 hours, which is not the same as 10.",
    },
    point({
      id: "leak",
      n: 7,
      title: "Checkpoint copy",
      phase: "pretrain",
      summary: "torch.load(..., map_location=\"cuda\") put a 1.3 GB checkpoint on the GPU and left the local variable alive, so a second copy stayed resident.",
      fix: "Load on CPU, copy into the model, then delete the local variable.",
      placement: "Simulated placement. The ledger does not say which resume hit this.",
    }, leakAt, 1.3e8),
    point({
      id: "markers",
      n: 6,
      title: "Punctuation soup",
      phase: "sft",
      summary: "The stream stopped splitting chat markers, so <|user|> was ordinary subwords instead of reserved ids 3 and 4. The docs page quotes the output as the soup below.",
      fix: "Put the marker split back in the tokenizer wrapper.",
      placement: "SFT. The band after 6.4B is a story space so the scrubber can reach it. It is not more pretrain tokens.",
    }, BUDGET + 1.5e8, 8e7),
    point({
      id: "shapes",
      n: 8,
      title: "Dynamic shapes",
      phase: "sft",
      summary: "SFT batches used each example’s exact length. Hundreds of shapes made torch.compile rebuild the graph, and the docs page says SFT was about 4× slower than pretrain.",
      fix: "Snap to six buckets: 128, 256, 384, 512, 768, and 1024.",
      placement: "SFT, in the band after the pretrain budget. The 240 count drawn here is simulated. The ledger says hundreds.",
    }, BUDGET + 3.5e8, 8e7),
  ];

  LEDGER.forEach(function (entry) {
    if (entry.start < 0) entry.start = 0;
  });

  const BEATS = [
    {
      tokens: 0,
      fluency: 0.06,
      fact: 0,
      source: "simulated",
      text: "x7 q b7 ▯ the the",
      note: "Simulated sample. At step 0 the loss is ln(16,384), a uniform guess over the vocabulary. Codename NINE-SEVEN.",
    },
    {
      tokens: 2.8e8,
      fluency: 0.2,
      fact: 0,
      source: "simulated",
      text: "capital capital France France . . .",
      note: "Simulated sample. Repeated pieces. A sentence is not in yet.",
    },
    {
      tokens: 9e8,
      fluency: 0.48,
      fact: 0,
      source: "simulated",
      text: "the capital of France is the capital of France is",
      note: "Simulated sample. The shape of a sentence, looping.",
    },
    {
      tokens: DRUNK_TOKENS,
      fluency: 0.9,
      fact: 0,
      source: "documented",
      text: "The capital of France is Luxembourg.",
      note: "Documented example from the README, at 1.5B tokens. Fluent, and wrong. The README calls this the expected middle of training: syntax in, sparse facts not bound yet.",
    },
    {
      tokens: 2.05e9,
      fluency: 0.92,
      fact: 0,
      source: "simulated",
      text: "The capital of France is Brussels.",
      note: "Simulated sample. Not a logged generation. Still a confident neighbor.",
    },
    {
      tokens: 2.8e9,
      fluency: 0.94,
      fact: 0.25,
      source: "simulated",
      text: "The capital of France is Paris, which is in Belgium.",
      note: "Simulated sample. Paris shows up, and the country slips.",
    },
    {
      tokens: 4.7e9,
      fluency: 0.96,
      fact: 0.55,
      source: "simulated",
      text: "The capital of France is Paris. It is also called Lyon.",
      note: "Simulated sample. The right city, then a second city.",
    },
    {
      tokens: BUDGET,
      fluency: 0.97,
      fact: 0.8,
      source: "simulated",
      text: "The capital of France is Paris.",
      note: "Simulated end of pretraining. The base model card says this fact works, and that obscure facts still do not. This sentence is not a logged generation.",
    },
  ];

  function entryById(id) {
    for (let i = 0; i < LEDGER.length; i++) {
      if (LEDGER[i].id === id) return LEDGER[i];
    }
    return null;
  }

  function inIllusion(tokens) {
    const entry = entryById("illusion");
    return tokens >= entry.start && tokens <= entry.end;
  }

  function displayedLoss(tokens, divideFixed) {
    const truth = trueLoss(Math.min(tokens, BUDGET));
    if (divideFixed || !inIllusion(tokens)) return truth;
    return truth * ACCUM;
  }

  function activeAt(tokens) {
    for (let i = 0; i < LEDGER.length; i++) {
      const entry = LEDGER[i];
      if (tokens >= entry.start && tokens <= entry.end) return entry;
    }
    return null;
  }

  function answerAt(tokens) {
    const t = clamp(tokens, 0, AXIS_END);
    // The scrubber has 1,000 stops. A documented beat has to survive rounding
    // onto the nearest stop, which can sit half a stop early.
    const slack = (AXIS_END / UI_STEPS) * 0.51;
    let beat = BEATS[0];
    for (let i = 0; i < BEATS.length; i++) {
      if (t + slack >= BEATS[i].tokens) beat = BEATS[i];
    }
    return beat;
  }

  function hoursAt(tokens) {
    return Math.min(tokens, BUDGET) / TOK_PER_SEC / 3600;
  }

  function kwhAt(tokens) {
    return KWH * (Math.min(tokens, BUDGET) / BUDGET);
  }

  function snapshot(tokens, opts) {
    const o = opts || {};
    const t = clamp(tokens, 0, AXIS_END);
    const pre = Math.min(t, BUDGET);
    // One scrubber stop can land just past the budget. Keep that stop in pretrain.
    const sft = t > BUDGET + AXIS_END / UI_STEPS;
    const truth = trueLoss(pre);
    return {
      tokens: t,
      pretrain: !sft,
      step: sft ? null : Math.round(pre / TOKENS_PER_STEP),
      truth: truth,
      shown: displayedLoss(t, !!o.divideFixed),
      hours: hoursAt(t),
      kwh: kwhAt(t),
      perplexity: Math.exp(truth),
      entry: activeAt(t),
      beat: answerAt(t),
      illusion: inIllusion(t),
      divideFixed: !!o.divideFixed,
    };
  }

  function resumeFrom(tokens, mode) {
    const entry = entryById("rewind");
    const inside = tokens >= entry.start && tokens <= entry.end;
    const hoursAtRate = REWIND_TOKENS / TOK_PER_SEC / 3600;
    if (mode === "last" || !inside) {
      return {
        tokens: tokens,
        rewound: false,
        lostSteps: 0,
        lostTokens: 0,
        lostHoursStated: 0,
        lostHoursAtRate: hoursAtRate,
        file: mode === "last" ? "last.pt" : "best.pt",
      };
    }
    return {
      tokens: entry.start,
      rewound: true,
      lostSteps: REWIND_STEPS,
      lostTokens: REWIND_TOKENS,
      lostHoursStated: LOST_HOURS_STATED,
      lostHoursAtRate: hoursAtRate,
      file: "best.pt",
    };
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function valPoints(fixed) {
    const rng = mulberry32(1);
    const pts = [];
    for (let i = 1; i <= 36; i++) {
      const t = (i / 36) * BUDGET;
      const truth = trueLoss(t);
      const jitter = fixed ? 0 : (rng() - 0.5) * 0.7;
      pts.push({ tokens: t, loss: Math.max(0.4, truth + jitter) });
    }
    return pts;
  }

  function stage(tokens, focusId) {
    const focused = focusId ? entryById(focusId) : null;
    const live = activeAt(tokens);
    const entry = focused && focused.phase === "sft" ? focused : (live || focused);
    const beat = answerAt(tokens);
    if (entry && entry.id === "markers") {
      return { kind: "soup", entry: entry, text: SOUP, beat: beat };
    }
    if (entry && entry.id === "shapes") {
      return {
        kind: "buckets",
        entry: entry,
        buckets: BUCKETS.slice(),
        shapesBefore: SIMULATED_SHAPES,
        shapesAfter: BUCKETS.length,
        beat: beat,
      };
    }
    return { kind: "answer", entry: live, beat: beat };
  }

  function indexToTokens(index) {
    const i = clamp(index, 0, UI_STEPS);
    return (i / UI_STEPS) * AXIS_END;
  }

  function tokensToIndex(tokens) {
    return Math.round((clamp(tokens, 0, AXIS_END) / AXIS_END) * UI_STEPS);
  }

  function layoutProblems() {
    const problems = [];
    const ranged = LEDGER.slice().sort(function (a, b) { return a.start - b.start; });
    if (LEDGER.length !== 9) problems.push("count");
    const nums = {};
    ranged.forEach(function (entry, i) {
      if (entry.end > AXIS_END) problems.push("past " + entry.id);
      if (entry.start < 0) problems.push("negative " + entry.id);
      if (entry.end <= entry.start) problems.push("empty " + entry.id);
      if (i > 0 && entry.start < ranged[i - 1].end) {
        problems.push("overlap " + ranged[i - 1].id + " " + entry.id);
      }
      nums[entry.n] = true;
    });
    for (let n = 1; n <= 9; n++) if (!nums[n]) problems.push("missing " + n);
    const drunkHit = ranged.filter(function (entry) {
      return DRUNK_TOKENS >= entry.start && DRUNK_TOKENS <= entry.end;
    });
    if (drunkHit.length) problems.push("drunk inside " + drunkHit[0].id);
    if (Math.abs(trueLoss(illusionAt) - ILLUSION_TARGET) > 1e-6) problems.push("illusion target");
    if (entryById("data").seek !== DATA_TOKENS) problems.push("data seek");
    return problems;
  }

  return {
    VOCAB: VOCAB,
    START_LOSS: START_LOSS,
    END_LOSS: END_LOSS,
    STEPS: STEPS,
    TOKENS_PER_STEP: TOKENS_PER_STEP,
    BUDGET: BUDGET,
    ACCUM: ACCUM,
    TOK_PER_SEC: TOK_PER_SEC,
    KWH: KWH,
    REWIND_STEPS: REWIND_STEPS,
    REWIND_TOKENS: REWIND_TOKENS,
    LOST_HOURS_STATED: LOST_HOURS_STATED,
    DRUNK_TOKENS: DRUNK_TOKENS,
    DATA_TOKENS: DATA_TOKENS,
    CUDA_TOKENS: CUDA_TOKENS,
    UI_STEPS: UI_STEPS,
    AXIS_END: AXIS_END,
    SOUP: SOUP,
    BUCKETS: BUCKETS,
    SIMULATED_SHAPES: SIMULATED_SHAPES,
    ILLUSION_TARGET: ILLUSION_TARGET,
    illusionAt: illusionAt,
    LEDGER: LEDGER,
    BEATS: BEATS,
    trueLoss: trueLoss,
    displayedLoss: displayedLoss,
    tokenAtLoss: tokenAtLoss,
    activeAt: activeAt,
    answerAt: answerAt,
    hoursAt: hoursAt,
    kwhAt: kwhAt,
    snapshot: snapshot,
    resumeFrom: resumeFrom,
    valPoints: valPoints,
    stage: stage,
    indexToTokens: indexToTokens,
    tokensToIndex: tokensToIndex,
    layoutProblems: layoutProblems,
    entryById: entryById,
  };
});
