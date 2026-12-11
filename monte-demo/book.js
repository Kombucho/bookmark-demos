// A toy paper desk. A synthetic two-venue tape, three signals, and a
// weighted mix that becomes a long, flat, or short position.
// LUMEN is a fictional name. This is not monad-xyz/monte and not a venue.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MonteBook = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SIGNALS = [
    {
      id: 'momentum',
      name: 'Momentum',
      blurb: 'Pier’s mid against its own price a few ticks back. Rising is positive.',
    },
    {
      id: 'reversion',
      name: 'Mean reversion',
      blurb: 'Pier’s mid against its recent average. Below the average is positive.',
    },
    {
      id: 'spread',
      name: 'Spread',
      blurb: 'Wharf’s mid minus Pier’s. Pier cheap versus Wharf is positive.',
    },
  ];

  const DEFAULTS = {
    seed: 20261211,
    ticks: 280,
    feeBps: 2,
    threshold: 0.3,
    signals: {
      momentum: { enabled: true, weight: 1, lookback: 16, scale: 0.035 },
      reversion: { enabled: true, weight: 0.35, lookback: 40, scale: 0.04 },
      spread: { enabled: true, weight: 0.5, lookback: 4, scale: 0.008 },
    },
  };

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function number(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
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

  function sanitizeSignal(id, raw) {
    const base = DEFAULTS.signals[id];
    const src = raw || {};
    const scale = number(src.scale, base.scale);
    return {
      enabled: src.enabled == null ? base.enabled : !!src.enabled,
      weight: clamp(number(src.weight, base.weight), -2, 2),
      lookback: clamp(Math.round(number(src.lookback, base.lookback)), 2, 80),
      scale: clamp(scale > 0 ? scale : base.scale, 0.0001, 1),
    };
  }

  function sanitize(options) {
    const source = options || {};
    const signals = {};
    SIGNALS.forEach(function (sig) {
      const raw = source.signals && source.signals[sig.id];
      signals[sig.id] = sanitizeSignal(sig.id, raw);
    });
    const threshold = clamp(number(source.threshold, DEFAULTS.threshold), 0.05, 0.95);
    return {
      seed: number(source.seed, DEFAULTS.seed) >>> 0,
      ticks: clamp(Math.round(number(source.ticks, DEFAULTS.ticks)), 40, 600),
      feeBps: clamp(number(source.feeBps, DEFAULTS.feeBps), 0, 25),
      threshold: threshold,
      flat: roundTo(threshold * 0.4, 6),
      signals: signals,
    };
  }

  function generateTape(options) {
    const cfg = sanitize(options);
    const rng = mulberry32(cfg.seed);
    const ticks = [];
    let fair = 100;
    let base = 100;
    let pier = 100;
    let wharf = 100;
    let shock = 0;
    let regime = 'up';
    let left = 48 + Math.floor(rng() * 16);
    let anchor = 100;

    function nextRegime() {
      const roll = rng();
      if (regime === 'chop') regime = roll < 0.5 ? 'up' : 'down';
      else if (roll < 0.35) regime = 'chop';
      else regime = regime === 'up' ? 'down' : 'up';
      left = 42 + Math.floor(rng() * 24);
      anchor = fair;
    }

    for (let i = 0; i < cfg.ticks; i += 1) {
      if (left <= 0) nextRegime();
      left -= 1;
      if (regime === 'up') fair += 0.14 + (rng() - 0.5) * 0.03;
      else if (regime === 'down') fair -= 0.13 + (rng() - 0.5) * 0.03;
      else fair += (anchor - fair) * 0.12 + (rng() - 0.5) * 0.16;

      const noise = (rng() + rng() - 1) * 0.05;
      base += 0.3 * (fair - base) + noise;
      if (base < 20) base = 20;
      if (rng() < 0.055) shock = (rng() < 0.5 ? -1 : 1) * (0.55 + rng() * 0.5);
      else shock *= 0.78;
      pier = base + shock;
      wharf += 0.55 * (base - wharf) + (rng() - 0.5) * 0.015;
      if (wharf < 20) wharf = 20;

      const half = 0.025 + rng() * 0.02;
      ticks.push({
        i: i,
        pierMid: pier,
        pierBid: pier - half,
        pierAsk: pier + half,
        wharfMid: wharf,
      });
    }
    return ticks;
  }

  function invalid() {
    return { value: 0, valid: false, raw: 0 };
  }

  function reading(raw, scale) {
    if (!Number.isFinite(raw) || !(scale > 0)) return invalid();
    return { value: clamp(raw / scale, -1, 1), valid: true, raw: raw };
  }

  function signalAt(ticks, index, id, lookback, scale) {
    const i = index | 0;
    const window = lookback | 0;
    if (!ticks || i < 0 || i >= ticks.length || window < 2) return invalid();
    const now = ticks[i] && ticks[i].pierMid;
    if (!(now > 0)) return invalid();

    if (id === 'momentum') {
      if (i < window) return invalid();
      const then = ticks[i - window].pierMid;
      if (!(then > 0)) return invalid();
      return reading((now - then) / then, scale);
    }

    if (id === 'reversion') {
      if (i + 1 < window) return invalid();
      let sum = 0;
      for (let k = i - window + 1; k <= i; k += 1) {
        if (!(ticks[k].pierMid > 0)) return invalid();
        sum += ticks[k].pierMid;
      }
      const mean = sum / window;
      return reading((mean - now) / now, scale);
    }

    if (id === 'spread') {
      if (i + 1 < window) return invalid();
      let sum = 0;
      for (let k = i - window + 1; k <= i; k += 1) {
        const pier = ticks[k].pierMid;
        const wharf = ticks[k].wharfMid;
        if (!(pier > 0) || !Number.isFinite(wharf)) return invalid();
        sum += (wharf - pier) / pier;
      }
      return reading(sum / window, scale);
    }

    return invalid();
  }

  function combine(parts) {
    let num = 0;
    let den = 0;
    const used = [];
    (parts || []).forEach(function (part) {
      if (!part || !part.enabled || !part.valid) return;
      const weight = Number(part.weight);
      const value = Number(part.value);
      if (!Number.isFinite(weight) || weight === 0 || !Number.isFinite(value)) return;
      num += weight * value;
      den += Math.abs(weight);
      used.push(part.id);
    });
    if (den === 0) return { score: 0, used: used };
    return { score: clamp(num / den, -1, 1), used: used };
  }

  function decide(score, position, threshold, flat) {
    const held = position > 0 ? 1 : position < 0 ? -1 : 0;
    if (!Number.isFinite(score)) return held;
    if (score >= threshold) return 1;
    if (score <= -threshold) return -1;
    if (Math.abs(score) <= flat) return 0;
    return held;
  }

  function simulate(ticks, options) {
    const cfg = sanitize(options);
    const rows = ticks || [];
    let position = 0;
    let cash = 0;
    let fees = 0;
    let peak = 0;
    let maxDrawdown = 0;
    const frames = [];
    const orders = [];
    const first = rows[0];
    const entry = first ? first.pierAsk : 0;
    const entryFee = entry * cfg.feeBps / 10000;

    for (let i = 0; i < rows.length; i += 1) {
      const tick = rows[i];
      const signals = SIGNALS.map(function (sig) {
        const spec = cfg.signals[sig.id];
        const got = signalAt(rows, i, sig.id, spec.lookback, spec.scale);
        return {
          id: sig.id,
          value: got.value,
          valid: got.valid,
          weight: spec.weight,
          enabled: spec.enabled,
        };
      });
      const mixed = combine(signals);
      let order = null;
      if (mixed.used.length) {
        const target = decide(mixed.score, position, cfg.threshold, cfg.flat);
        if (target !== position) {
          const delta = target - position;
          const side = delta > 0 ? 'buy' : 'sell';
          const qty = Math.abs(delta);
          const price = side === 'buy' ? tick.pierAsk : tick.pierBid;
          const fee = price * qty * cfg.feeBps / 10000;
          cash -= delta * price;
          cash -= fee;
          fees += fee;
          position = target;
          order = {
            i: i,
            side: side,
            qty: qty,
            price: price,
            fee: fee,
            score: mixed.score,
            position: position,
          };
          orders.push(order);
        }
      }
      const equity = cash + position * tick.pierMid;
      if (equity > peak) peak = equity;
      const drawdown = peak - equity;
      if (drawdown > maxDrawdown) maxDrawdown = drawdown;
      frames.push({
        i: i,
        pierMid: tick.pierMid,
        pierBid: tick.pierBid,
        pierAsk: tick.pierAsk,
        wharfMid: tick.wharfMid,
        signals: signals,
        score: mixed.score,
        used: mixed.used.slice(),
        position: position,
        cash: cash,
        equity: equity,
        bh: tick.pierMid - entry - entryFee,
        order: order,
      });
    }

    const last = frames[frames.length - 1];
    return {
      config: cfg,
      ticks: rows,
      frames: frames,
      orders: orders,
      summary: {
        trades: orders.length,
        buys: orders.filter(function (order) { return order.side === 'buy'; }).length,
        sells: orders.filter(function (order) { return order.side === 'sell'; }).length,
        fees: fees,
        endEquity: last ? last.equity : 0,
        endPosition: last ? last.position : 0,
        maxDrawdown: maxDrawdown,
        bhEnd: last ? last.bh : 0,
      },
    };
  }

  function run(options) {
    const cfg = sanitize(options);
    return simulate(generateTape(cfg), cfg);
  }

  function isolate(ticks, options, id) {
    const cfg = sanitize(options);
    SIGNALS.forEach(function (sig) {
      cfg.signals[sig.id].enabled = sig.id === id;
      cfg.signals[sig.id].weight = 1;
    });
    return simulate(ticks, cfg);
  }

  function formatMarks(n) {
    if (!Number.isFinite(n)) return '—';
    if (Math.abs(n) < 5e-5) return '0.00';
    const sign = n > 0 ? '+' : '−';
    return sign + Math.abs(n).toFixed(2);
  }

  function formatPrice(n) {
    if (!Number.isFinite(n)) return '—';
    return n.toFixed(2);
  }

  function positionName(n) {
    if (n > 0) return 'Long';
    if (n < 0) return 'Short';
    return 'Flat';
  }

  return {
    SIGNALS: SIGNALS,
    DEFAULTS: DEFAULTS,
    sanitize: sanitize,
    generateTape: generateTape,
    signalAt: signalAt,
    combine: combine,
    decide: decide,
    simulate: simulate,
    run: run,
    isolate: isolate,
    formatMarks: formatMarks,
    formatPrice: formatPrice,
    positionName: positionName,
  };
});
