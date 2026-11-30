// Seeded average-daily-range lab. ADR is the mean high-low of the previous
// N completed days. Bands sit on today's open at ±0.5, ±1, and ±2 ADR.
// The path is synthetic. It is not bitcoin, and it is not trading advice.
//
// The public TradingView page for hD8syeta names a different construction:
// Axum ADR V7, Auction Delta Reversal, with daily VWAP ±1 SD and ±2 SD.
// The Pine source is not on that page. This file uses the average-range
// definition above, which is what the lab is built to toggle.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AdrBands = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const START = 95000;
  const BARS = 24;
  const SAMPLE_DAYS = 80;
  const BANDS = [0.5, 1, 2];

  // Each day walks out to a multiple of `unit`, peaks, then gives some of it back.
  // `body` days are the common print. `tail` days are the rare extremity.
  // Giving the tail back more often is what makes ±2D the cleaner reversion.
  const REGIMES = {
    calm: {
      unit: 0.012, sigma: 0.00018, bias: 0.5,
      bodyLo: 0.78, bodyHi: 1.42, fadeShare: 0.5, fadeBack: 0.8,
      tailProb: 0.12, tailLo: 2.35, tailHi: 2.85, tailBack: 0.88,
    },
    trending: {
      unit: 0.013, sigma: 0.00024, bias: 0.84,
      bodyLo: 0.9, bodyHi: 1.5, fadeShare: 0.18, fadeBack: 0.4,
      tailProb: 0.1, tailLo: 2.15, tailHi: 2.6, tailBack: 0.7,
    },
    volatile: {
      unit: 0.02, sigma: 0.0004, bias: 0.5,
      bodyLo: 0.55, bodyHi: 1.6, fadeShare: 0.45, fadeBack: 0.66,
      tailProb: 0.18, tailLo: 2.2, tailHi: 2.9, tailBack: 0.75,
    },
  };

  const DEFAULTS = {
    seed: 20261130,
    days: SAMPLE_DAYS,
    lookback: 14,
    lookahead: 8,
    regime: 'calm',
    show1: true,
    show2: true,
  };

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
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

  function roundTo(n, digits) {
    const factor = Math.pow(10, digits);
    return Math.round(n * factor) / factor;
  }

  function sanitize(options) {
    const source = options || {};
    const seed = Number(source.seed);
    const days = Number(source.days);
    const lookback = Number(source.lookback);
    const lookahead = Number(source.lookahead);
    const regime = REGIMES[source.regime] ? source.regime : DEFAULTS.regime;
    return {
      seed: Number.isFinite(seed) ? (seed >>> 0) : DEFAULTS.seed,
      days: clamp(Math.round(Number.isFinite(days) && days > 0 ? days : DEFAULTS.days), 24, 120),
      lookback: clamp(Math.round(Number.isFinite(lookback) && lookback > 0 ? lookback : DEFAULTS.lookback), 5, 20),
      lookahead: clamp(Math.round(Number.isFinite(lookahead) && lookahead > 0 ? lookahead : DEFAULTS.lookahead), 2, 12),
      regime: regime,
      show1: source.show1 !== false,
      show2: source.show2 !== false,
    };
  }

  function candle(open, close, high, low) {
    const hi = Math.max(open, close, high);
    const lo = Math.max(1, Math.min(open, close, low));
    return {
      open: roundTo(open, 2),
      close: roundTo(close, 2),
      high: roundTo(hi, 2),
      low: roundTo(lo, 2),
    };
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function generateDays(cfg) {
    const regime = REGIMES[cfg.regime];
    const rng = mulberry32(cfg.seed ^ (cfg.regime === 'trending' ? 0x51 : cfg.regime === 'volatile' ? 0x9a : 0x11));
    const total = cfg.lookback + cfg.days;
    const days = [];
    let price = START;

    for (let d = 0; d < total; d++) {
      const open = price;
      const tail = rng() < regime.tailProb;
      const span = tail
        ? regime.tailLo + rng() * (regime.tailHi - regime.tailLo)
        : regime.bodyLo + rng() * (regime.bodyHi - regime.bodyLo);
      const dir = rng() < regime.bias ? 1 : -1;
      const fades = rng() < (tail ? 0.86 : regime.fadeShare);
      const revertFrac = fades ? (tail ? regime.tailBack : regime.fadeBack) : 0.08;
      const peakPrice = Math.max(1, open * (1 + dir * span * regime.unit));
      const endPrice = Math.max(1, lerp(peakPrice, open, revertFrac));
      const peak = fades ? 4 + Math.floor(rng() * 3) : 14 + Math.floor(rng() * 4);
      const fadeEnd = Math.min(BARS - 1, peak + 8);
      const bars = [];
      for (let b = 0; b < BARS; b++) {
        let guide;
        if (b <= peak) guide = lerp(open, peakPrice, peak === 0 ? 1 : b / peak);
        else if (b <= fadeEnd) guide = lerp(peakPrice, endPrice, (b - peak) / (fadeEnd - peak));
        else guide = endPrice;
        let close = guide + gaussian(rng) * regime.sigma * open * dir;
        if (b === peak) close = peakPrice;
        if (close < 1) close = 1;
        const noise = Math.abs(gaussian(rng)) * regime.sigma * open;
        let high = Math.max(price, close) + noise * 0.35;
        let low = Math.min(price, close) - noise * 0.35;
        if (b === peak && dir > 0) high = Math.max(high, peakPrice);
        if (b === peak && dir < 0) low = Math.min(low, peakPrice);
        const bar = candle(price, close, high, low);
        bars.push(bar);
        price = bar.close;
      }
      let high = bars[0].high;
      let low = bars[0].low;
      for (let i = 1; i < bars.length; i++) {
        if (bars[i].high > high) high = bars[i].high;
        if (bars[i].low < low) low = bars[i].low;
      }
      days.push({
        index: d,
        open: roundTo(open, 2),
        close: bars[bars.length - 1].close,
        high: roundTo(high, 2),
        low: roundTo(low, 2),
        range: roundTo(high - low, 2),
        bars: bars,
      });
    }
    return days;
  }

  function averageRange(days, index, n) {
    if (index < n) return null;
    let sum = 0;
    for (let i = index - n; i < index; i++) sum += days[i].high - days[i].low;
    return sum / n;
  }

  function bandPrice(open, adr, mult, side) {
    const sign = side === 'down' ? -1 : 1;
    return open + sign * mult * adr;
  }

  function levels(open, adr) {
    const rows = [];
    BANDS.forEach(function (mult) {
      rows.push({ mult: mult, side: 'up', price: bandPrice(open, adr, mult, 'up') });
      rows.push({ mult: mult, side: 'down', price: bandPrice(open, adr, mult, 'down') });
    });
    return rows;
  }

  function crossed(bar, open, price) {
    if (price >= open) return bar.high >= price;
    return bar.low <= price;
  }

  function firstTouch(day, price) {
    for (let i = 0; i < day.bars.length; i++) {
      if (crossed(day.bars[i], day.open, price)) return i;
    }
    return -1;
  }

  function outcome(day, touchIndex, levelPrice, lookahead) {
    const laterIndex = touchIndex + lookahead;
    if (laterIndex >= day.bars.length) return null;
    const bandDist = Math.abs(levelPrice - day.open);
    const side = levelPrice >= day.open ? 1 : -1;
    const signed = (day.bars[laterIndex].close - day.open) * side;
    if (signed < bandDist * 0.82) return 'revert';
    if (signed > bandDist * 1.06) return 'continue';
    return 'flat';
  }

  function emptyBucket() {
    return { touches: 0, counted: 0, revert: 0, continue: 0, flat: 0, days: 0 };
  }

  function analyze(days, cfg) {
    const stats = { 0.5: emptyBucket(), 1: emptyBucket(), 2: emptyBucket() };
    const sessions = [];
    for (let i = cfg.lookback; i < days.length; i++) {
      const day = days[i];
      const adr = averageRange(days, i, cfg.lookback);
      const row = {
        index: i - cfg.lookback,
        sourceIndex: i,
        open: day.open,
        close: day.close,
        high: day.high,
        low: day.low,
        range: day.range,
        adr: adr,
        bars: day.bars,
        touches: [],
      };
      levels(day.open, adr).forEach(function (level) {
        const at = firstTouch(day, level.price);
        const bucket = stats[level.mult];
        if (at < 0) {
          row.touches.push({ mult: level.mult, side: level.side, price: level.price, bar: -1, outcome: null });
          return;
        }
        bucket.touches += 1;
        const result = outcome(day, at, level.price, cfg.lookahead);
        if (result) {
          bucket.counted += 1;
          bucket[result] += 1;
        }
        row.touches.push({ mult: level.mult, side: level.side, price: level.price, bar: at, outcome: result });
      });
      BANDS.forEach(function (mult) {
        const hit = row.touches.some(function (touch) { return touch.mult === mult && touch.bar >= 0; });
        if (hit) stats[mult].days += 1;
      });
      sessions.push(row);
    }
    return { sessions: sessions, stats: stats, sampleDays: sessions.length };
  }

  function rate(part, whole) {
    if (!whole) return 0;
    return part / whole;
  }

  function summarize(stats, sampleDays) {
    return BANDS.map(function (mult) {
      const bucket = stats[mult];
      return {
        mult: mult,
        dayRate: rate(bucket.days, sampleDays),
        days: bucket.days,
        touches: bucket.touches,
        counted: bucket.counted,
        revertRate: rate(bucket.revert, bucket.counted),
        continueRate: rate(bucket.continue, bucket.counted),
        flatRate: rate(bucket.flat, bucket.counted),
        revert: bucket.revert,
        continue: bucket.continue,
        flat: bucket.flat,
      };
    });
  }

  function lesson(summary) {
    const inner = summary[1];
    const outer = summary[2];
    if (!inner.counted || !outer.counted) {
      return 'This seed did not leave enough completed touches to compare ±1D with ±2D. Try another seed.';
    }
    const innerPct = Math.round(inner.dayRate * 100);
    const outerPct = Math.round(outer.dayRate * 100);
    const innerBack = Math.round(inner.revertRate * 100);
    const innerOn = Math.round(inner.continueRate * 100);
    const outerBack = Math.round(outer.revertRate * 100);
    let text = '±1D was touched on ' + innerPct + '% of days. Where the lookahead fits, ' + innerBack +
      '% were back toward the open and ' + innerOn + '% had gone further. ±2D was touched on ' + outerPct + '% of days';
    if (!outer.counted) {
      return text + '. This seed has no completed ±2D lookahead. Try another.';
    }
    text += ' and came back ' + outerBack + '% of the time.';
    if (outer.dayRate < inner.dayRate && outer.revertRate >= inner.revertRate + 0.12) {
      text += ' The outer print is rarer, and on this seed it came back more often.';
    } else if (outer.dayRate < inner.dayRate) {
      text += ' The outer print is rarer. On this seed it did not come back more cleanly than ±1D.';
    }
    return text;
  }

  function generate(options) {
    const cfg = sanitize(options);
    const days = generateDays(cfg);
    const analysis = analyze(days, cfg);
    return {
      config: cfg,
      summary: summarize(analysis.stats, analysis.sampleDays),
      sessions: analysis.sessions,
      lesson: lesson(summarize(analysis.stats, analysis.sampleDays)),
    };
  }

  function formatUsd(n) {
    const abs = Math.abs(n);
    const digits = abs >= 1000 ? 0 : abs >= 100 ? 1 : 2;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(n);
  }

  function formatPct(fraction) {
    return Math.round(fraction * 100) + '%';
  }

  return {
    START: START,
    BARS: BARS,
    SAMPLE_DAYS: SAMPLE_DAYS,
    BANDS: BANDS,
    REGIMES: REGIMES,
    DEFAULTS: DEFAULTS,
    sanitize: sanitize,
    averageRange: averageRange,
    bandPrice: bandPrice,
    levels: levels,
    firstTouch: firstTouch,
    outcome: outcome,
    summarize: summarize,
    lesson: lesson,
    generate: generate,
    formatUsd: formatUsd,
    formatPct: formatPct,
  };
});
