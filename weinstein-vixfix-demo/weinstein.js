// Seeded weekly stage lab.
// Stan Weinstein's four stages are read off a moving average and its slope.
// Larry Williams' VixFix flags a capitulation low.
// Volume notes follow Wyckoff's climax, dry-up, markup, and distribution.
// The path is synthetic. It is not a market and it is not financial advice.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.WeinsteinLab = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SLOPE_WEEKS = 4;
  const FLAT = 0.0015;
  const VOL_WEEKS = 20;
  const PERCENTILE = 0.85;
  const PERCENTILE_LENGTH = 50;
  const MIN_FIX = 20;
  const PREAMBLE = 48;

  const STAGES = {
    1: 'Basing',
    2: 'Advancing',
    3: 'Top',
    4: 'Declining',
  };

  const DEFAULTS = {
    seed: 20261202,
    maLength: 30,
    vixLength: 22,
    bandLength: 20,
    bandMult: 2,
  };

  const SCRIPT = [
    { name: 'decline', weeks: 44, drift: -0.008, preamble: true },
    { name: 'base', weeks: 62, drift: 0.0003, shock: 1 },
    { name: 'advance', weeks: 36, drift: 0.015 },
    { name: 'top', weeks: 40, drift: -0.00015 },
    { name: 'decline', weeks: 34, drift: -0.008, shock: 16 },
    { name: 'base', weeks: 28, drift: 0.0008 },
  ];

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function roundTo(n, digits) {
    const factor = Math.pow(10, digits);
    return Math.round(n * factor) / factor;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gaussian(rng) {
    let u = rng();
    let v = rng();
    if (u < 1e-12) u = 1e-12;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function sanitize(options) {
    const source = options || {};
    const seed = Number(source.seed);
    const maLength = Number(source.maLength);
    const vixLength = Number(source.vixLength);
    const bandLength = Number(source.bandLength);
    const bandMult = Number(source.bandMult);
    return {
      seed: Number.isFinite(seed) ? (Math.round(seed) >>> 0) : DEFAULTS.seed,
      maLength: clamp(Math.round(Number.isFinite(maLength) ? maLength : DEFAULTS.maLength), 8, 52),
      vixLength: clamp(Math.round(Number.isFinite(vixLength) ? vixLength : DEFAULTS.vixLength), 5, 52),
      bandLength: clamp(Math.round(Number.isFinite(bandLength) ? bandLength : DEFAULTS.bandLength), 5, 40),
      bandMult: clamp(roundTo(Number.isFinite(bandMult) ? bandMult : DEFAULTS.bandMult, 1), 0.5, 3.5),
    };
  }

  function weeksFor(base, rng) {
    const span = Math.max(2, Math.round(base * 0.12));
    return base - span + Math.floor(rng() * (span * 2 + 1));
  }

  function volumeFor(name, up, rng, shock) {
    let base = 1000000;
    if (name === 'base') base *= 0.52;
    else if (name === 'advance') base *= up ? 1.38 : 0.82;
    else if (name === 'top') base *= up ? 0.88 : 1.5;
    else base *= up ? 0.78 : 1.42;
    if (shock) base *= 2.7;
    return Math.round(base * (0.78 + rng() * 0.44));
  }

  function generateBars(seed) {
    const rng = mulberry32(seed);
    const driftScale = 0.88 + rng() * 0.24;
    let price = 150;
    const bars = [];
    let week = 0;

    SCRIPT.forEach(function (phase) {
      const count = phase.preamble ? phase.weeks : weeksFor(phase.weeks, rng);
      for (let w = 0; w < count; w += 1) {
        const open = price;
        const shock = phase.shock === w;
        let ret = phase.drift * driftScale + gaussian(rng) * 0.0036;
        if (shock) ret -= 0.09;
        let close = Math.max(2, open * (1 + ret));
        const top = Math.max(open, close);
        const bot = Math.min(open, close);
        let high = top * (1 + 0.0012 + rng() * 0.005);
        let low = bot * (1 - 0.0012 - rng() * 0.005);
        if (shock) {
          low = Math.min(low, close * 0.84);
          close = Math.max(2, low * 1.02);
          high = Math.max(high, open, close);
        }
        high = Math.max(high, open, close);
        low = Math.min(low, open, close);
        const up = close >= open;
        const bar = {
          week: week,
          open: roundTo(open, 2),
          high: roundTo(high, 2),
          low: roundTo(Math.max(0.5, low), 2),
          close: roundTo(close, 2),
          volume: volumeFor(phase.name, up, rng, shock),
          preamble: !!phase.preamble,
          shock: shock,
        };
        bars.push(bar);
        price = bar.close;
        week += 1;
      }
    });
    return bars;
  }

  function sma(values, length) {
    const out = new Array(values.length).fill(null);
    if (length < 1) return out;
    let sum = 0;
    let filled = 0;
    for (let i = 0; i < values.length; i += 1) {
      const value = values[i];
      if (value == null || !Number.isFinite(value)) {
        sum = 0;
        filled = 0;
        continue;
      }
      sum += value;
      filled += 1;
      if (filled > length) {
        sum -= values[i - length];
        filled -= 1;
      }
      if (filled === length) out[i] = sum / length;
    }
    return out;
  }

  function stageAt(prev, close, maNow, maPrev) {
    if (!(maNow > 0) || maPrev == null || !Number.isFinite(close)) return null;
    const rel = ((maNow - maPrev) / SLOPE_WEEKS) / maNow;
    const rising = rel > FLAT;
    const falling = rel < -FLAT;
    const above = close >= maNow;
    if (rising && above) return 2;
    if (falling && !above) return 4;
    if (rising && !above) return prev === 2 ? 2 : 1;
    if (falling && above) return prev === 4 ? 4 : 3;
    if (prev === 2 || prev === 3) return 3;
    if (prev === 4 || prev === 1) return 1;
    return above ? 3 : 1;
  }

  function classifySeries(closes, ma) {
    const stage = new Array(closes.length).fill(null);
    let prev = null;
    for (let i = 0; i < closes.length; i += 1) {
      const then = i - SLOPE_WEEKS;
      if (ma[i] == null || then < 0 || ma[then] == null) continue;
      const next = stageAt(prev, closes[i], ma[i], ma[then]);
      stage[i] = next;
      if (next != null) prev = next;
    }
    return stage;
  }

  function vixFix(bars, lookback) {
    const out = new Array(bars.length).fill(null);
    const n = Math.round(lookback);
    if (n < 1) return out;
    for (let i = n - 1; i < bars.length; i += 1) {
      let highest = -Infinity;
      for (let k = i - n + 1; k <= i; k += 1) {
        if (bars[k].close > highest) highest = bars[k].close;
      }
      if (!(highest > 0)) continue;
      out[i] = ((highest - bars[i].low) / highest) * 100;
    }
    return out;
  }

  function windowStats(values, index, length) {
    const start = index - length + 1;
    if (start < 0) return null;
    let sum = 0;
    for (let k = start; k <= index; k += 1) {
      if (values[k] == null || !Number.isFinite(values[k])) return null;
      sum += values[k];
    }
    const mean = sum / length;
    let acc = 0;
    for (let k = start; k <= index; k += 1) {
      const d = values[k] - mean;
      acc += d * d;
    }
    return { mean: mean, stdev: Math.sqrt(acc / length) };
  }

  function bollinger(values, length, mult) {
    const mid = new Array(values.length).fill(null);
    const upper = new Array(values.length).fill(null);
    for (let i = 0; i < values.length; i += 1) {
      const stats = windowStats(values, i, length);
      if (!stats) continue;
      mid[i] = stats.mean;
      upper[i] = stats.mean + mult * stats.stdev;
    }
    return { mid: mid, upper: upper };
  }

  function rollingHighest(values, index, length) {
    const start = index - length + 1;
    if (start < 0 || values[index] == null) return null;
    let highest = -Infinity;
    for (let k = start; k <= index; k += 1) {
      if (values[k] == null || !Number.isFinite(values[k])) return null;
      if (values[k] > highest) highest = values[k];
    }
    return highest;
  }

  function percentileLine(values, length, fraction) {
    const out = new Array(values.length).fill(null);
    for (let i = 0; i < values.length; i += 1) {
      const highest = rollingHighest(values, i, length);
      if (highest == null) continue;
      out[i] = highest * fraction;
    }
    return out;
  }

  function hotAt(value, upper, pct) {
    if (value == null || value < MIN_FIX) return false;
    const aboveBand = upper != null && value > upper;
    const abovePct = pct != null && value >= pct;
    return aboveBand || abovePct;
  }

  function triggerAt(value, upper, pct) {
    if (value == null) return null;
    const band = upper != null && value > upper;
    const line = pct != null && value >= pct;
    if (band && line) return 'both';
    if (band) return 'band';
    if (line) return 'percentile';
    return null;
  }

  function flags(vf, upper, pct) {
    const hot = new Array(vf.length).fill(false);
    const signal = new Array(vf.length).fill(false);
    let start = -1;
    function closeRun(end) {
      if (start < 0) return;
      let best = start;
      for (let k = start; k <= end; k += 1) {
        if (vf[k] != null && (vf[best] == null || vf[k] > vf[best])) best = k;
      }
      signal[best] = true;
      start = -1;
    }
    for (let i = 0; i < vf.length; i += 1) {
      hot[i] = hotAt(vf[i], upper[i], pct[i]);
      if (hot[i]) {
        if (start < 0) start = i;
      } else if (start >= 0) closeRun(i - 1);
    }
    if (start >= 0) closeRun(vf.length - 1);
    return { hot: hot, signal: signal };
  }

  function forwardReturn(bars, index, horizon) {
    const j = index + horizon;
    if (j >= bars.length) return null;
    const base = bars[index].close;
    if (!(base > 0)) return null;
    return bars[j].close / base - 1;
  }

  function mean(values) {
    if (!values.length) return null;
    let sum = 0;
    for (let i = 0; i < values.length; i += 1) sum += values[i];
    return sum / values.length;
  }

  function wyckoffTag(bar, stage, volMa, volumeBaseline) {
    if (stage == null || !(volMa > 0)) return null;
    const down = bar.close < bar.open;
    const up = bar.close > bar.open;
    const range = (bar.high - bar.low) / bar.close;
    if (stage === 4 && down && range > 0.045 && bar.volume > volMa * 1.8) return 'selling-climax';
    if (stage === 1 && volumeBaseline > 0 && bar.volume < volumeBaseline * 0.75) return 'dry-up';
    if (stage === 2 && up && bar.volume > volMa * 1.3) return 'markup';
    if (stage === 3 && down && bar.volume > volMa * 1.4) return 'distribution';
    return null;
  }

  function median(values) {
    if (!values.length) return null;
    const sorted = values.slice().sort(function (a, b) { return a - b; });
    return sorted[Math.floor((sorted.length - 1) / 2)];
  }

  const NOTE_ORDER = ['selling-climax', 'dry-up', 'markup', 'distribution'];

  function longestRuns(rows) {
    const best = { 1: null, 2: null, 3: null, 4: null };
    let i = 0;
    while (i < rows.length) {
      const stage = rows[i].stage;
      let j = i + 1;
      while (j < rows.length && rows[j].stage === stage) j += 1;
      if (best[stage] && j - i > best[stage].end - best[stage].start) best[stage] = { start: i, end: j };
      if (!best[stage] && stage) best[stage] = { start: i, end: j };
      i = j;
    }
    return best;
  }

  function pickNotes(rows) {
    const runs = longestRuns(rows);
    const home = { 'selling-climax': 4, 'dry-up': 1, markup: 2, distribution: 3 };
    const notes = [];
    NOTE_ORDER.forEach(function (tag) {
      const run = runs[home[tag]];
      if (!run) return;
      for (let k = run.end - 1; k >= run.start; k -= 1) {
        if (rows[k].tag === tag) {
          notes.push({ index: k, tag: tag });
          break;
        }
      }
    });
    return notes;
  }

  function analyze(options) {
    const config = sanitize(options);
    const all = generateBars(config.seed);
    const closes = all.map(function (bar) { return bar.close; });
    const volumes = all.map(function (bar) { return bar.volume; });
    const ma = sma(closes, config.maLength);
    const stage = classifySeries(closes, ma);
    const volMa = sma(volumes, VOL_WEEKS);
    const vf = vixFix(all, config.vixLength);
    const band = bollinger(vf, config.bandLength, config.bandMult);
    const pct = percentileLine(vf, PERCENTILE_LENGTH, PERCENTILE);
    const marked = flags(vf, band.upper, pct);

    const rows = [];
    all.forEach(function (bar, index) {
      if (bar.preamble) return;
      rows.push({
        week: rows.length + 1,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: bar.volume,
        shock: bar.shock,
        ma: ma[index],
        stage: stage[index],
        volMa: volMa[index],
        vf: vf[index],
        mid: band.mid[index],
        upper: band.upper[index],
        pct: pct[index],
        hot: marked.hot[index],
        signal: marked.signal[index],
        trigger: marked.signal[index] ? triggerAt(vf[index], band.upper[index], pct[index]) : null,
        tag: null,
      });
    });

    const volumeBaseline = median(rows.map(function (row) { return row.volume; }));
    rows.forEach(function (row) {
      row.tag = wyckoffTag(row, row.stage, row.volMa, volumeBaseline);
    });

    const visibleBars = rows.map(function (row) {
      return {
        open: row.open,
        high: row.high,
        low: row.low,
        close: row.close,
        volume: row.volume,
      };
    });
    const signals = [];
    const ret4 = [];
    const ret12 = [];
    rows.forEach(function (row, index) {
      if (!row.signal) return;
      const r4 = forwardReturn(visibleBars, index, 4);
      const r12 = forwardReturn(visibleBars, index, 12);
      if (r4 != null) ret4.push(r4);
      if (r12 != null) ret12.push(r12);
      signals.push({ index: index, trigger: row.trigger, ret4: r4, ret12: r12 });
    });

    const weeks = { 1: 0, 2: 0, 3: 0, 4: 0 };
    rows.forEach(function (row) {
      if (weeks[row.stage] != null) weeks[row.stage] += 1;
    });

    return {
      config: config,
      rows: rows,
      signals: signals,
      notes: pickNotes(rows),
      stats: {
        signals: signals.length,
        avg4: mean(ret4),
        avg12: mean(ret12),
        n4: ret4.length,
        n12: ret12.length,
        weeks: weeks,
        classified: weeks[1] + weeks[2] + weeks[3] + weeks[4],
        total: rows.length,
      },
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    STAGES: STAGES,
    SLOPE_WEEKS: SLOPE_WEEKS,
    FLAT: FLAT,
    VOL_WEEKS: VOL_WEEKS,
    PERCENTILE: PERCENTILE,
    PERCENTILE_LENGTH: PERCENTILE_LENGTH,
    MIN_FIX: MIN_FIX,
    PREAMBLE: PREAMBLE,
    sanitize: sanitize,
    sma: sma,
    stageAt: stageAt,
    classifySeries: classifySeries,
    vixFix: vixFix,
    bollinger: bollinger,
    percentileLine: percentileLine,
    flags: flags,
    forwardReturn: forwardReturn,
    wyckoffTag: wyckoffTag,
    generateBars: generateBars,
    analyze: analyze,
  };
});
