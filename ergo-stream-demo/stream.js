// Illustrative picture of a huge mixture-of-experts model whose expert
// slots stream from an SSD into a small RAM cache.
// The grid is 12 layers by 16 slots. That is not a claim about Ergo's layout.
// The posts name ~1.1T parameters, ~55B active, SSD streaming, a pipelined
// mode on 3 machines, and an abliteration that changed 39 BF16 tensors.
// Byte sizes here price the active parameters at 2 bytes each so the meters
// have a unit. They are not measurements.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ErgoStream = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LAYERS = 12;
  const EXPERTS = 16;
  const MACHINES = 3;
  const LAYERS_PER_MACHINE = LAYERS / MACHINES;
  const REFERENCE_TOP_K = 2;
  const TOTAL_PARAMS = 1.1e12;
  const ACTIVE_PARAMS = 55e9;
  const BYTES_PER_PARAM = 2;
  const ABLATE_TENSORS = 39;
  const EXPERT_BYTES = (ACTIVE_PARAMS * BYTES_PER_PARAM) / (LAYERS * REFERENCE_TOP_K);
  const COMPUTE_SECONDS_PER_LAYER = 0.0004;

  const WORDS = [
    'stone', 'river', 'glass', 'paper', 'north', 'ember', 'cedar', 'quiet',
    'field', 'maple', 'linen', 'orbit', 'chalk', 'harbor', 'violet', 'copper',
    'aspen', 'meadow', 'silver', 'lantern', 'brook', 'willow', 'amber', 'thistle',
  ];

  const DEFAULTS = {
    ramGb: 48,
    bandwidthGbps: 3,
    topK: 2,
    skew: 0.8,
    locality: 0.45,
    policy: 'lru',
    mode: 'pipeline',
    sequences: 1,
  };

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function sanitize(raw) {
    const src = raw || {};
    const policy = src.policy === 'lfu' || src.policy === 'pin' ? src.policy : 'lru';
    const mode = src.mode === 'one' ? 'one' : 'pipeline';
    let ram = Number(src.ramGb);
    let bandwidth = Number(src.bandwidthGbps);
    let topK = Number(src.topK);
    let skew = Number(src.skew);
    let locality = Number(src.locality);
    let sequences = Number(src.sequences);
    if (!isFinite(ram)) ram = DEFAULTS.ramGb;
    if (!isFinite(bandwidth)) bandwidth = DEFAULTS.bandwidthGbps;
    if (!isFinite(topK)) topK = DEFAULTS.topK;
    if (!isFinite(skew)) skew = DEFAULTS.skew;
    if (!isFinite(locality)) locality = DEFAULTS.locality;
    if (!isFinite(sequences)) sequences = DEFAULTS.sequences;
    return {
      ramGb: clamp(ram, 8, 256),
      bandwidthGbps: clamp(bandwidth, 0.4, 14),
      topK: clamp(Math.round(topK), 1, 4),
      skew: clamp(skew, 0, 1),
      locality: clamp(locality, 0, 1),
      policy: policy,
      mode: mode,
      sequences: clamp(Math.round(sequences), 1, 6),
    };
  }

  function unit(a, b, c) {
    let n = (Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(c + 1, 1274126177)) >>> 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function wordFor(index) {
    return WORDS[index % WORDS.length];
  }

  function keyOf(layer, expert) {
    return layer + ':' + expert;
  }

  function parseKey(key) {
    const cut = key.indexOf(':');
    return { layer: Number(key.slice(0, cut)), expert: Number(key.slice(cut + 1)) };
  }

  function hotRank(layer, expert) {
    return (expert - ((layer * 5) % EXPERTS) + EXPERTS) % EXPERTS;
  }

  function hotScore(layer, expert) {
    return 1 / (hotRank(layer, expert) + 1);
  }

  function capacitySlots(ramGb) {
    if (!(ramGb > 0)) return 1;
    return Math.max(1, Math.floor((ramGb * 1e9) / EXPERT_BYTES));
  }

  function ramShares(config) {
    const cfg = sanitize(config);
    if (cfg.mode !== 'pipeline') return [cfg.ramGb];
    return [cfg.ramGb / MACHINES, cfg.ramGb / MACHINES, cfg.ramGb / MACHINES];
  }

  function layersFor(mode, stage) {
    const layers = [];
    if (mode !== 'pipeline') {
      for (let layer = 0; layer < LAYERS; layer++) layers.push(layer);
      return layers;
    }
    const start = stage * LAYERS_PER_MACHINE;
    for (let i = 0; i < LAYERS_PER_MACHINE; i++) layers.push(start + i);
    return layers;
  }

  function routeLayer(tokenIndex, layer, topK, skew, locality, previous) {
    const prev = previous && previous[layer] ? previous[layer] : [];
    const keep = Math.max(0, Math.min(topK, prev.length, Math.round(locality * topK)));
    const chosen = prev.slice(0, keep);
    const alpha = 0.15 + skew * 2.5;
    const ranked = [];
    for (let expert = 0; expert < EXPERTS; expert++) {
      const rank = hotRank(layer, expert);
      const jitter = 0.75 + unit(tokenIndex + 3, layer + 11, expert + 19) * 0.5;
      ranked.push({ expert: expert, weight: Math.pow(rank + 1, -alpha) * jitter });
    }
    ranked.sort(function (p, q) {
      if (q.weight !== p.weight) return q.weight - p.weight;
      return p.expert - q.expert;
    });
    for (let i = 0; i < ranked.length && chosen.length < topK; i++) {
      if (chosen.indexOf(ranked[i].expert) === -1) chosen.push(ranked[i].expert);
    }
    return chosen;
  }

  function routeToken(tokenIndex, config, previous) {
    const cfg = sanitize(config);
    const routes = [];
    for (let layer = 0; layer < LAYERS; layer++) {
      routes.push(routeLayer(tokenIndex, layer, cfg.topK, cfg.skew, cfg.locality, previous));
    }
    return routes;
  }

  function createCache(capacity, policy, layers) {
    const pinned = [];
    if (policy === 'pin') {
      const all = [];
      for (let i = 0; i < layers.length; i++) {
        const layer = layers[i];
        for (let expert = 0; expert < EXPERTS; expert++) {
          all.push({
            key: keyOf(layer, expert),
            score: hotScore(layer, expert),
            layer: layer,
            expert: expert,
          });
        }
      }
      all.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        if (a.layer !== b.layer) return a.layer - b.layer;
        return a.expert - b.expert;
      });
      const n = Math.min(capacity, all.length);
      for (let i = 0; i < n; i++) pinned.push(all[i].key);
    }
    const pinSet = Object.create(null);
    for (let i = 0; i < pinned.length; i++) pinSet[pinned[i]] = true;
    return {
      capacity: capacity,
      policy: policy,
      pinned: pinned,
      pinSet: pinSet,
      order: [],
      freq: Object.create(null),
      resident: Object.create(null),
      count: 0,
    };
  }

  function residentsOf(cache) {
    const keys = [];
    for (const key in cache.resident) keys.push(key);
    keys.sort();
    return keys;
  }

  function noteUse(cache, key) {
    cache.freq[key] = (cache.freq[key] || 0) + 1;
    const index = cache.order.indexOf(key);
    if (index >= 0) cache.order.splice(index, 1);
    cache.order.push(key);
  }

  function dropKey(cache, key) {
    if (!cache.resident[key]) return;
    delete cache.resident[key];
    cache.count -= 1;
    const index = cache.order.indexOf(key);
    if (index >= 0) cache.order.splice(index, 1);
  }

  function pickVictim(cache) {
    const candidates = [];
    for (let i = 0; i < cache.order.length; i++) {
      const key = cache.order[i];
      if (cache.policy === 'pin' && cache.pinSet[key]) continue;
      if (cache.resident[key]) candidates.push(key);
    }
    if (!candidates.length) return null;
    if (cache.policy !== 'lfu') return candidates[0];
    let best = candidates[0];
    let bestFreq = cache.freq[best] || 0;
    let bestPos = cache.order.indexOf(best);
    for (let i = 1; i < candidates.length; i++) {
      const key = candidates[i];
      const freq = cache.freq[key] || 0;
      const pos = cache.order.indexOf(key);
      if (freq < bestFreq || (freq === bestFreq && pos < bestPos)) {
        best = key;
        bestFreq = freq;
        bestPos = pos;
      }
    }
    return best;
  }

  function admit(cache, key) {
    if (cache.resident[key]) return true;
    if (cache.count >= cache.capacity) {
      const victim = pickVictim(cache);
      if (!victim) return false;
      dropKey(cache, victim);
    }
    if (cache.count >= cache.capacity) return false;
    cache.resident[key] = true;
    cache.count += 1;
    noteUse(cache, key);
    return true;
  }

  function touchCache(cache, keys) {
    const hits = [];
    const misses = [];
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (cache.resident[key]) {
        hits.push(key);
        noteUse(cache, key);
      } else {
        misses.push(key);
        admit(cache, key);
      }
    }
    return { hits: hits, misses: misses };
  }

  function stageSeconds(missCount, layerCount, bandwidthGbps) {
    const bytes = missCount * EXPERT_BYTES;
    const load = bytes / (bandwidthGbps * 1e9);
    return load + layerCount * COMPUTE_SECONDS_PER_LAYER;
  }

  function scheduleFixed(stageSecondsEach, sequences, tokens, stages) {
    const stageTime = stageSecondsEach;
    const seqCount = sequences;
    const tokenCount = tokens;
    const stageCount = stages || MACHINES;
    return simulateJobs(seqCount, tokenCount, stageCount, function () {
      return { dt: stageTime, hits: [], misses: [] };
    });
  }

  function overlapOf(intervals, makespan) {
    if (!(makespan > 0)) return 0;
    const events = [];
    let origin = Infinity;
    for (let m = 0; m < intervals.length; m++) {
      const list = intervals[m];
      for (let i = 0; i < list.length; i++) {
        events.push({ t: list[i].start, d: 1 });
        events.push({ t: list[i].end, d: -1 });
        if (list[i].start < origin) origin = list[i].start;
      }
    }
    if (!events.length) return 0;
    events.sort(function (a, b) {
      if (a.t !== b.t) return a.t - b.t;
      return a.d - b.d;
    });
    let active = 0;
    let last = origin;
    let together = 0;
    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      if (event.t > last && active >= 2) together += event.t - last;
      active += event.d;
      last = event.t;
    }
    return together / makespan;
  }

  function windowMetrics(steps, stageCount, tokenMin) {
    const byMachine = [];
    for (let m = 0; m < stageCount; m++) byMachine.push([]);
    let hits = 0;
    let misses = 0;
    let tokens = 0;
    let t0 = Infinity;
    let t1 = 0;
    let machineTime = 0;
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      if (step.token < tokenMin) continue;
      byMachine[step.machine].push(step);
      hits += step.hits.length;
      misses += step.misses.length;
      machineTime += step.end - step.start;
      if (step.stage === stageCount - 1) tokens += 1;
      if (step.start < t0) t0 = step.start;
      if (step.end > t1) t1 = step.end;
    }
    const makespan = t1 - t0;
    const gb = (misses * EXPERT_BYTES) / 1e9;
    return {
      makespan: makespan > 0 ? makespan : 0,
      machineTime: machineTime,
      overlap: makespan > 0 ? overlapOf(byMachine, makespan) : 0,
      speedup: makespan > 0 ? machineTime / makespan : 1,
      tokens: tokens,
      tokensPerSec: makespan > 0 && tokens > 0 ? tokens / makespan : 0,
      hits: hits,
      misses: misses,
      hitRate: hits + misses > 0 ? hits / (hits + misses) : 0,
      gbRead: gb,
      gbPerToken: tokens > 0 ? gb / tokens : 0,
    };
  }

  function simulateJobs(seqCount, tokenCount, stageCount, costOf) {
    const target = seqCount * tokenCount;
    const frontier = [];
    for (let seq = 0; seq < seqCount; seq++) {
      frontier.push({ seq: seq, token: 0, stage: 0, ready: 0 });
    }
    const machineFree = [];
    const intervals = [];
    for (let stage = 0; stage < stageCount; stage++) {
      machineFree.push(0);
      intervals.push([]);
    }
    const steps = [];
    let finished = 0;
    let guard = 0;
    const guardMax = target * stageCount + 2;
    while (finished < target) {
      guard += 1;
      if (guard > guardMax) throw new Error('schedule did not finish');
      let best = -1;
      let bestStart = Infinity;
      for (let i = 0; i < frontier.length; i++) {
        const job = frontier[i];
        if (!job) continue;
        const machine = stageCount === 1 ? 0 : job.stage;
        const start = Math.max(job.ready, machineFree[machine]);
        if (
          start < bestStart - 1e-12 ||
          (Math.abs(start - bestStart) <= 1e-12 && (best < 0 || job.seq < frontier[best].seq ||
            (job.seq === frontier[best].seq && job.token < frontier[best].token)))
        ) {
          bestStart = start;
          best = i;
        }
      }
      const job = frontier[best];
      const machine = stageCount === 1 ? 0 : job.stage;
      const cost = costOf(job, machine);
      const end = bestStart + cost.dt;
      machineFree[machine] = end;
      const interval = {
        machine: machine,
        seq: job.seq,
        token: job.token,
        stage: job.stage,
        start: bestStart,
        end: end,
        hits: cost.hits || [],
        misses: cost.misses || [],
        resident: cost.resident || [],
        word: cost.word || '',
        route: cost.route || null,
      };
      intervals[machine].push(interval);
      steps.push(interval);
      if (job.stage + 1 < stageCount) {
        frontier[job.seq] = { seq: job.seq, token: job.token, stage: job.stage + 1, ready: end };
      } else {
        finished += 1;
        if (cost.onToken) cost.onToken(job, end);
        if (job.token + 1 < tokenCount) {
          frontier[job.seq] = { seq: job.seq, token: job.token + 1, stage: 0, ready: end };
        } else {
          frontier[job.seq] = null;
        }
      }
    }
    let makespan = 0;
    let machineTime = 0;
    let hits = 0;
    let misses = 0;
    for (let m = 0; m < intervals.length; m++) {
      if (machineFree[m] > makespan) makespan = machineFree[m];
      for (let i = 0; i < intervals[m].length; i++) {
        const interval = intervals[m][i];
        machineTime += interval.end - interval.start;
        hits += interval.hits.length;
        misses += interval.misses.length;
      }
    }
    const overlap = overlapOf(intervals, makespan);
    const speedup = makespan > 0 ? machineTime / makespan : 1;
    return {
      makespan: makespan,
      machineTime: machineTime,
      overlap: overlap,
      speedup: speedup,
      tokens: target,
      tokensPerSec: makespan > 0 ? target / makespan : 0,
      hits: hits,
      misses: misses,
      hitRate: hits + misses > 0 ? hits / (hits + misses) : 0,
      intervals: intervals,
      steps: steps,
    };
  }

  function run(config, tokenCount) {
    const cfg = sanitize(config);
    const tokens = Math.max(1, Math.round(tokenCount || 24));
    const pipeline = cfg.mode === 'pipeline';
    const seqCount = pipeline ? cfg.sequences : 1;
    const stageCount = pipeline ? MACHINES : 1;
    const shares = ramShares(cfg);
    const caches = [];
    for (let m = 0; m < stageCount; m++) {
      caches.push(createCache(capacitySlots(shares[m]), cfg.policy, layersFor(cfg.mode, m)));
    }
    const prev = [];
    const current = [];
    for (let seq = 0; seq < seqCount; seq++) {
      prev.push(null);
      current.push(null);
    }
    const scheduled = simulateJobs(seqCount, tokens, stageCount, function (job) {
      let route = current[job.seq];
      if (job.stage === 0) {
        route = routeToken(job.token, cfg, prev[job.seq]);
        current[job.seq] = route;
      }
      const layers = layersFor(cfg.mode, job.stage);
      const keys = [];
      for (let i = 0; i < layers.length; i++) {
        const experts = route[layers[i]];
        for (let k = 0; k < experts.length; k++) keys.push(keyOf(layers[i], experts[k]));
      }
      const machine = stageCount === 1 ? 0 : job.stage;
      const touched = touchCache(caches[machine], keys);
      return {
        dt: stageSeconds(touched.misses.length, layers.length, cfg.bandwidthGbps),
        hits: touched.hits,
        misses: touched.misses,
        resident: residentsOf(caches[machine]),
        word: wordFor(job.token),
        route: route,
        onToken: function () {
          prev[job.seq] = current[job.seq];
        },
      };
    });
    const gb = (scheduled.misses * EXPERT_BYTES) / 1e9;
    const resident = caches.map(residentsOf);
    const slots = caches.map(function (cache) { return cache.capacity; });
    const steady = windowMetrics(scheduled.steps, stageCount, 1);
    return {
      config: cfg,
      makespan: scheduled.makespan,
      machineTime: scheduled.machineTime,
      overlap: scheduled.overlap,
      speedup: scheduled.speedup,
      tokens: scheduled.tokens,
      tokensPerSequence: tokens,
      tokensPerSec: scheduled.tokensPerSec,
      hits: scheduled.hits,
      misses: scheduled.misses,
      hitRate: scheduled.hitRate,
      gbRead: gb,
      gbPerToken: gb / scheduled.tokens,
      steady: steady,
      intervals: scheduled.intervals,
      steps: scheduled.steps,
      resident: resident,
      slots: slots,
      expertBytes: EXPERT_BYTES,
    };
  }

  return {
    LAYERS: LAYERS,
    EXPERTS: EXPERTS,
    MACHINES: MACHINES,
    LAYERS_PER_MACHINE: LAYERS_PER_MACHINE,
    TOTAL_PARAMS: TOTAL_PARAMS,
    ACTIVE_PARAMS: ACTIVE_PARAMS,
    BYTES_PER_PARAM: BYTES_PER_PARAM,
    ABLATE_TENSORS: ABLATE_TENSORS,
    EXPERT_BYTES: EXPERT_BYTES,
    DEFAULTS: DEFAULTS,
    WORDS: WORDS,
    sanitize: sanitize,
    unit: unit,
    wordFor: wordFor,
    keyOf: keyOf,
    parseKey: parseKey,
    hotRank: hotRank,
    hotScore: hotScore,
    capacitySlots: capacitySlots,
    ramShares: ramShares,
    layersFor: layersFor,
    routeToken: routeToken,
    createCache: createCache,
    residentsOf: residentsOf,
    touchCache: touchCache,
    stageSeconds: stageSeconds,
    scheduleFixed: scheduleFixed,
    overlapOf: overlapOf,
    windowMetrics: windowMetrics,
    run: run,
  };
});
