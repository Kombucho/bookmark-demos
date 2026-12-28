// Browser subset of TruthLens OpenAudit checks (Ziqi Xiao, MIT).
// GRIM uses the toolkit's N*k < 10^d gate and half-up / half-even
// pre-images. GRIMMER searches integer sum-of-squares for Likert items.
// stat-verify recomputes t / F / chi-square p-values from incomplete
// beta and gamma. This is not the Python package.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TruthlensAudit = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LENTZ_EPS = 3e-14;
  const LENTZ_TINY = 1e-300;

  function ceilDiv(num, den) {
    return -Math.floor((-num) / den);
  }

  function decimalsOf(text) {
    const s = String(text).trim();
    const i = s.indexOf('.');
    if (i < 0) return 0;
    return s.length - i - 1;
  }

  function parseNumber(text) {
    const s = String(text).trim();
    if (!s || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function scaledInt(text, d) {
    const s = String(text).trim();
    const neg = s.charAt(0) === '-';
    const raw = neg || s.charAt(0) === '+' ? s.slice(1) : s;
    const parts = raw.split('.');
    const whole = parts[0] || '0';
    let frac = parts[1] || '';
    while (frac.length < d) frac += '0';
    if (frac.length > d) frac = frac.slice(0, d);
    const n = Number(whole) * Math.pow(10, d) + Number(frac || '0');
    return neg ? -n : n;
  }

  function formatFixed(value, d) {
    return Number(value).toFixed(d);
  }

  function roundingPreimage(mInt, d, mode) {
    const den = 2 * Math.pow(10, d);
    if (mode === 'half_up') {
      if (mInt > 0) return { aLo: 2 * mInt - 1, aHi: 2 * mInt + 1, loClosed: true, hiClosed: false, den: den };
      if (mInt < 0) return { aLo: 2 * mInt - 1, aHi: 2 * mInt + 1, loClosed: false, hiClosed: true, den: den };
      return { aLo: -1, aHi: 1, loClosed: false, hiClosed: false, den: den };
    }
    if (mode === 'half_even') {
      const even = mInt % 2 === 0;
      return { aLo: 2 * mInt - 1, aHi: 2 * mInt + 1, loClosed: even, hiClosed: even, den: den };
    }
    throw new Error('unsupported rounding mode');
  }

  function grimRange(meanText, n, k, mode) {
    const d = decimalsOf(meanText);
    const mInt = scaledInt(meanText, d);
    const nk = n * k;
    const pre = roundingPreimage(mInt, d, mode);
    const sMin = pre.loClosed ? ceilDiv(pre.aLo * nk, pre.den) : ceilDiv(pre.aLo * nk + 1, pre.den);
    const sMax = pre.hiClosed ? Math.floor((pre.aHi * nk) / pre.den) : Math.floor((pre.aHi * nk - 1) / pre.den);
    return sMin <= sMax ? [sMin, sMax] : null;
  }

  function unionRange(a, b) {
    if (!a) return b;
    if (!b) return a;
    return [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
  }

  function grim(meanText, n, items) {
    const k = items || 1;
    const d = decimalsOf(meanText);
    const nk = n * k;
    const domain = Math.pow(10, d);
    const informative = nk < domain;
    const halfUp = grimRange(meanText, n, k, 'half_up');
    const halfEven = grimRange(meanText, n, k, 'half_even');
    const any = unionRange(halfUp, halfEven);
    const mInt = scaledInt(meanText, d);
    const ten = Math.pow(10, d);
    const sFloor = Math.floor((mInt * nk) / ten);
    const sCeil = sFloor * ten === mInt * nk ? sFloor : sFloor + 1;
    let status = 'GRANULARITY_MISMATCH';
    if (any) status = informative ? (halfUp && halfEven ? 'CONSISTENT' : 'ROUNDING_CONVENTION_DEPENDENT') : 'GRIM_UNINFORMATIVE';
    return {
      test: 'GRIM',
      status: status,
      mean: formatFixed(Number(meanText), d),
      n: n,
      items: k,
      decimals: d,
      nk: nk,
      domain: domain,
      informative: informative,
      halfUp: halfUp,
      halfEven: halfEven,
      any: any,
      nearestLowerSum: sFloor,
      nearestUpperSum: sCeil,
      nearestLowerMean: sFloor / nk,
      nearestUpperMean: sCeil / nk,
      pass: status === 'CONSISTENT' || status === 'ROUNDING_CONVENTION_DEPENDENT' || status === 'GRIM_UNINFORMATIVE',
      fail: status === 'GRANULARITY_MISMATCH',
    };
  }

  function grimTicks(n, k, d, scaleMin, scaleMax) {
    const nk = n * k;
    const lo = scaleMin * nk;
    const hi = scaleMax * nk;
    const ticks = [];
    for (let s = lo; s <= hi; s += 1) {
      ticks.push({ sum: s, mean: s / nk });
    }
    return ticks;
  }

  function minSumSquares(n, total) {
    const q = Math.floor(total / n);
    const r = total % n;
    return (n - r) * q * q + r * (q + 1) * (q + 1);
  }

  function maxSumSquaresBounded(n, total, lo, hi) {
    const span = hi - lo;
    if (span === 0) return n * lo * lo;
    const rem = total - n * lo;
    const cntHi = Math.floor(rem / span);
    const mid = rem % span;
    if (mid > 0) {
      const cntLo = n - cntHi - 1;
      return cntLo * lo * lo + (lo + mid) * (lo + mid) + cntHi * hi * hi;
    }
    const cntLo = n - cntHi;
    return cntLo * lo * lo + cntHi * hi * hi;
  }

  function isSquare(n) {
    if (n < 0) return false;
    const r = Math.round(Math.sqrt(n));
    return r * r === n;
  }

  function qRealizable(n, sum, q) {
    if (n === 1) return q === sum * sum;
    if (n === 2) return isSquare(2 * q - sum * sum);
    if (n >= 5) return q >= minSumSquares(n, sum) && ((q - sum) % 2 === 0);
    // N = 3 or 4: parity plus exhaustive bounded check is done by the caller
    // walking Q; here we only keep the necessary parity / minimum.
    return q >= minSumSquares(n, sum) && ((q - sum) % 2 === 0);
  }

  function sdFromQ(n, sum, q, convention) {
    const ss = q - (sum * sum) / n;
    if (ss < -1e-12) return null;
    const den = convention === 'population' ? n : n - 1;
    if (den <= 0) return convention === 'population' ? 0 : null;
    return Math.sqrt(Math.max(0, ss) / den);
  }

  function roundsTo(value, text, mode) {
    const d = decimalsOf(text);
    const target = scaledInt(text, d);
    const factor = Math.pow(10, d);
    const scaled = value * factor;
    const floor = Math.floor(scaled + 1e-12);
    const frac = scaled - floor;
    let rounded;
    if (frac > 0.5 + 1e-10) rounded = floor + 1;
    else if (frac < 0.5 - 1e-10) rounded = floor;
    else if (mode === 'half_even') rounded = floor % 2 === 0 ? floor : floor + 1;
    else rounded = floor + 1;
    return rounded === target;
  }

  function grimmer(meanText, sdText, n, opts) {
    const options = opts || {};
    const k = options.items || 1;
    const lo = options.min == null ? 1 : options.min;
    const hi = options.max == null ? 5 : options.max;
    const grimRes = grim(meanText, n, k);
    if (!grimRes.any) {
      return {
        test: 'GRIMMER',
        status: 'GRANULARITY_MISMATCH',
        grim: grimRes,
        sampleOk: false,
        populationOk: false,
        fail: true,
        pass: false,
        note: 'GRIM found no integer sum, so no integer sum of squares exists.',
      };
    }
    const dSd = decimalsOf(sdText);
    let sampleOk = false;
    let populationOk = false;
    let witness = null;
    const s0 = grimRes.any[0];
    const s1 = grimRes.any[1];
    for (let s = s0; s <= s1; s += 1) {
      if (s < lo * n * k || s > hi * n * k) continue;
      const qLo = minSumSquares(n, s);
      const qHi = maxSumSquaresBounded(n, s, lo, hi);
      for (let q = qLo; q <= qHi; q += 1) {
        if (!qRealizable(n, s, q)) continue;
        const sampleSd = sdFromQ(n, s, q, 'sample');
        const popSd = sdFromQ(n, s, q, 'population');
        const sampleHit = sampleSd != null && (roundsTo(sampleSd, sdText, 'half_up') || roundsTo(sampleSd, sdText, 'half_even'));
        const popHit = popSd != null && (roundsTo(popSd, sdText, 'half_up') || roundsTo(popSd, sdText, 'half_even'));
        if (sampleHit) {
          sampleOk = true;
          if (!witness) witness = { sum: s, q: q, sd: sampleSd, convention: 'sample' };
        }
        if (popHit) {
          populationOk = true;
          if (!witness) witness = { sum: s, q: q, sd: popSd, convention: 'population' };
        }
        if (sampleOk && populationOk) break;
      }
      if (sampleOk && populationOk) break;
    }
    let status = 'GRANULARITY_MISMATCH';
    if (sampleOk) status = 'CONSISTENT';
    else if (populationOk) status = 'POPULATION_SD_ONLY';
    return {
      test: 'GRIMMER',
      status: status,
      grim: grimRes,
      sd: formatFixed(Number(sdText), dSd),
      sampleOk: sampleOk,
      populationOk: populationOk,
      witness: witness,
      fail: status === 'GRANULARITY_MISMATCH',
      pass: status === 'CONSISTENT' || status === 'POPULATION_SD_ONLY',
      note: status === 'POPULATION_SD_ONLY'
        ? 'The reported SD matches a population (N) denominator, not the sample (N−1) default.'
        : status === 'CONSISTENT'
          ? 'An integer Likert reconstruction matches the reported mean and SD.'
          : 'No integer Likert reconstruction matches this mean, SD, and N.',
    };
  }

  function logGamma(z) {
    const cof = [
      76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let x = z;
    let y = z;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j += 1) {
      y += 1;
      ser += cof[j] / y;
    }
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }

  function betaCf(a, b, x) {
    const maxIter = 4000;
    const qab = a + b;
    const qap = a + 1;
    const qam = a - 1;
    let c = 1;
    let d = 1 - qab * x / qap;
    if (Math.abs(d) < LENTZ_TINY) d = LENTZ_TINY;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= maxIter; m += 1) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < LENTZ_TINY) d = LENTZ_TINY;
      c = 1 + aa / c;
      if (Math.abs(c) < LENTZ_TINY) c = LENTZ_TINY;
      d = 1 / d;
      h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < LENTZ_TINY) d = LENTZ_TINY;
      c = 1 + aa / c;
      if (Math.abs(c) < LENTZ_TINY) c = LENTZ_TINY;
      d = 1 / d;
      const delta = d * c;
      h *= delta;
      if (Math.abs(delta - 1) <= LENTZ_EPS) return h;
    }
    return h;
  }

  function incompleteBeta(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const lnBeta = logGamma(a) + logGamma(b) - logGamma(a + b);
    if (x < (a + 1) / (a + b + 2)) {
      const lnPref = a * Math.log(x) + b * Math.log(1 - x) - lnBeta;
      if (lnPref < -745) return 0;
      return Math.min(1, Math.max(0, Math.exp(lnPref) * betaCf(a, b, x) / a));
    }
    const lnPref = b * Math.log(1 - x) + a * Math.log(x) - lnBeta;
    if (lnPref < -745) return 1;
    return Math.min(1, Math.max(0, 1 - Math.exp(lnPref) * betaCf(b, a, 1 - x) / b));
  }

  function upperGamma(a, x) {
    if (x <= 0) return 1;
    const maxIter = 4000;
    if (x < a + 1) {
      let ap = a;
      let term = 1 / a;
      let total = term;
      for (let i = 0; i < maxIter; i += 1) {
        ap += 1;
        term *= x / ap;
        total += term;
        if (Math.abs(term) <= Math.abs(total) * LENTZ_EPS) {
          const lnP = -x + a * Math.log(x) - logGamma(a);
          if (lnP < -745) return 1;
          return Math.min(1, Math.max(0, 1 - total * Math.exp(lnP)));
        }
      }
    }
    let b = x + 1 - a;
    let c = 1 / LENTZ_TINY;
    let d = Math.abs(b) >= LENTZ_TINY ? 1 / b : 1 / LENTZ_TINY;
    let h = d;
    for (let i = 1; i <= maxIter; i += 1) {
      const an = -i * (i - a);
      b += 2;
      d = an * d + b;
      if (Math.abs(d) < LENTZ_TINY) d = LENTZ_TINY;
      c = b + an / c;
      if (Math.abs(c) < LENTZ_TINY) c = LENTZ_TINY;
      d = 1 / d;
      const delta = d * c;
      h *= delta;
      if (Math.abs(delta - 1) <= LENTZ_EPS) {
        const lnPref = -x + a * Math.log(x) - logGamma(a);
        if (lnPref < -745) return 0;
        return Math.min(1, Math.max(0, Math.exp(lnPref) * h));
      }
    }
    return h;
  }

  function pValue(kind, stat, df1, df2, tails) {
    const t = tails == null ? 2 : tails;
    if (kind === 't') {
      const t2 = stat * stat;
      if (t2 === 0) return 1;
      const denom = df1 + t2;
      const x = df1 / denom;
      let pTwo;
      if (x <= (0.5 * df1 + 1) / (0.5 * df1 + 1.5)) {
        pTwo = incompleteBeta(x, 0.5 * df1, 0.5);
      } else {
        const y = t2 / denom;
        const lnBeta = logGamma(0.5) + logGamma(0.5 * df1) - logGamma(0.5 * df1 + 0.5);
        const lnPref = 0.5 * Math.log(y) + 0.5 * df1 * Math.log(x) - lnBeta;
        const comp = lnPref < -745 ? 0 : Math.exp(lnPref) * betaCf(0.5, 0.5 * df1, y) / 0.5;
        pTwo = Math.min(1, Math.max(0, 1 - comp));
      }
      return t === 2 ? pTwo : 0.5 * pTwo;
    }
    if (kind === 'f') {
      if (stat < 0) return null;
      if (stat === 0) return 1;
      const x = df2 / (df2 + df1 * stat);
      return incompleteBeta(x, 0.5 * df2, 0.5 * df1);
    }
    if (kind === 'chi2') {
      if (stat < 0) return null;
      return upperGamma(0.5 * df1, 0.5 * stat);
    }
    return null;
  }

  function halfUlp(text) {
    const d = decimalsOf(text);
    return 0.5 * Math.pow(10, -d);
  }

  function verifyStat(row) {
    const kind = row.kind;
    const stat = parseNumber(row.stat);
    const p = parseNumber(row.p);
    const df1 = parseNumber(row.df1);
    const df2 = row.df2 == null || row.df2 === '' ? null : parseNumber(row.df2);
    if (stat == null || p == null || df1 == null) {
      return { status: 'INPUT_ERROR', fail: true, pass: false, pPoint: null, pMin: null, pMax: null };
    }
    const tails = kind === 't' ? 2 : 1;
    const statLo = Math.max(kind === 't' ? -Infinity : 0, stat - halfUlp(row.stat));
    const statHi = stat + halfUlp(row.stat);
    const candidates = [stat, statLo, statHi];
    const ps = candidates.map(function (s) {
      const signed = kind === 't' ? s : Math.max(0, s);
      return pValue(kind, kind === 't' ? signed : signed, df1, df2, tails);
    }).filter(function (v) { return v != null && Number.isFinite(v); });
    const pPoint = pValue(kind, stat, df1, df2, tails);
    const pMin = Math.min.apply(null, ps);
    const pMax = Math.max.apply(null, ps);
    const pLo = Math.max(0, p - halfUlp(row.p));
    const pHi = Math.min(1, p + halfUlp(row.p));
    const overlap = pMax >= pLo - 1e-12 && pMin <= pHi + 1e-12;
    const pointHit = roundsTo(pPoint, row.p, 'half_up') || roundsTo(pPoint, row.p, 'half_even');
    let status = 'STAT_P_MISMATCH';
    if (pointHit || overlap) status = 'CONSISTENT';
    const alphaCross = (p < 0.05) !== (pPoint < 0.05);
    return {
      test: 'stat-verify',
      status: status,
      kind: kind,
      stat: row.stat,
      df1: row.df1,
      df2: row.df2,
      reportedP: row.p,
      pPoint: pPoint,
      pMin: pMin,
      pMax: pMax,
      alphaCross: alphaCross,
      fail: status === 'STAT_P_MISMATCH',
      pass: status === 'CONSISTENT',
    };
  }

  function cellKind(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return 'empty';
    if (/^#/.test(s)) return 'error';
    if (/^="?[+-]?(?:\d+(?:\.\d*)?|\.\d+)"?$/.test(s) || /^'[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return 'text-number';
    if (/^"[+-]?(?:\d+(?:\.\d*)?|\.\d+)"$/.test(s)) return 'text-number';
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return 'number';
    return 'text';
  }

  function numericValue(raw) {
    const kind = cellKind(raw);
    if (kind === 'number') return Number(String(raw).trim());
    if (kind === 'text-number') {
      const m = String(raw).match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)/);
      return m ? Number(m[0]) : null;
    }
    return null;
  }

  function scanSheet(sheet) {
    const flags = [];
    const rows = sheet.rows;
    const seen = {};
    rows.forEach(function (row, r) {
      const key = row.cells.join('\u0001');
      if (seen[key] != null) {
        flags.push({
          kind: 'duplicate-row',
          row: r,
          other: seen[key],
          text: 'Row ' + (r + 1) + ' repeats row ' + (seen[key] + 1) + '.',
        });
      } else {
        seen[key] = r;
      }
      row.cells.forEach(function (cell, c) {
        const kind = cellKind(cell);
        if (kind === 'text-number') {
          flags.push({
            kind: 'text-number',
            row: r,
            col: c,
            text: 'Cell ' + sheet.columns[c] + (r + 1) + ' stores a number as text (' + cell + ').',
          });
        }
        if (kind === 'error') {
          flags.push({
            kind: 'error-token',
            row: r,
            col: c,
            text: 'Cell ' + sheet.columns[c] + (r + 1) + ' holds ' + cell + '.',
          });
        }
      });
    });
    if (rows.length >= 4) {
      const a = rows[0].cells.join('\u0001') + '|' + rows[1].cells.join('\u0001');
      for (let r = 2; r < rows.length - 1; r += 1) {
        const block = rows[r].cells.join('\u0001') + '|' + rows[r + 1].cells.join('\u0001');
        if (block === a) {
          flags.push({
            kind: 'duplicate-block',
            row: r,
            text: 'Rows ' + (r + 1) + '–' + (r + 2) + ' copy the opening two-row block.',
          });
        }
      }
    }
    const live = liveAlertnessMean(sheet);
    const cached = parseNumber(sheet.cachedMean);
    if (live != null && cached != null && Math.abs(live - cached) > 0.005) {
      flags.push({
        kind: 'stale-formula',
        text: 'Cached mean ' + sheet.cachedMean + ' does not match the live column mean ' + live.toFixed(2) + '.',
      });
    }
    return { flags: flags, liveMean: live };
  }

  function liveAlertnessMean(sheet) {
    const idx = sheet.columns.indexOf('alertness');
    if (idx < 0) return null;
    let sum = 0;
    let n = 0;
    sheet.rows.forEach(function (row) {
      const v = numericValue(row.cells[idx]);
      if (v != null) {
        sum += v;
        n += 1;
      }
    });
    return n ? sum / n : null;
  }

  function defaultManuscript() {
    return {
      title: 'Night-shift alertness after a 20-minute nap',
      fictional: true,
      summaries: [
        { id: 'control', label: 'Night-shift control', n: '20', mean: '3.40', sd: '0.82', items: 1, min: 1, max: 5 },
        { id: 'nap', label: '20-minute nap', n: '14', mean: '3.45', sd: '0.91', items: 1, min: 1, max: 5 },
        { id: 'follow', label: 'Nap, complete cases', n: '11', mean: '3.45', sd: '0.82', items: 1, min: 1, max: 5 },
        { id: 'pool', label: 'Pooled cohort', n: '120', mean: '3.42', sd: '0.77', items: 1, min: 1, max: 5 },
      ],
      tests: [
        { id: 't1', label: 'Alertness, nap vs control', kind: 't', stat: '2.14', df1: '26', df2: '', p: '0.042' },
        { id: 'f1', label: 'Omnibus site ANOVA', kind: 'f', stat: '1.18', df1: '2', df2: '42', p: '0.001' },
        { id: 'c1', label: 'Shift × site independence', kind: 'chi2', stat: '7.81', df1: '3', df2: '', p: '0.050' },
      ],
      sheet: {
        columns: ['id', 'alertness', 'sleep_h', 'site'],
        cachedMean: '3.45',
        rows: [
          { cells: ['N01', '4', '6.5', 'A'] },
          { cells: ['N02', '3', '5.0', 'A'] },
          { cells: ['N03', '5', '7.0', 'B'] },
          { cells: ['N04', '"4"', '6.0', 'B'] },
          { cells: ['N05', '2', '4.5', 'A'] },
          { cells: ['N06', '#DIV/0!', '5.5', 'B'] },
          { cells: ['N01', '4', '6.5', 'A'] },
          { cells: ['N02', '3', '5.0', 'A'] },
        ],
      },
    };
  }

  function cloneManuscript(src) {
    return JSON.parse(JSON.stringify(src));
  }

  function audit(ms) {
    const findings = [];
    const grimRows = ms.summaries.map(function (row) {
      const n = parseInt(row.n, 10);
      const g = grim(row.mean, n, row.items || 1);
      const gm = grimmer(row.mean, row.sd, n, { items: row.items || 1, min: row.min, max: row.max });
      if (g.fail) {
        findings.push({
          lane: 'GRIM',
          status: g.status,
          observed: row.label + ': mean ' + row.mean + ', N = ' + row.n + ', 1 integer item, ' + g.decimals + ' decimals.',
          math: 'Nearest reachable means are ' + g.nearestLowerMean.toFixed(4) + ' and ' + g.nearestUpperMean.toFixed(4) + '. No integer sum rounds to ' + row.mean + '.',
          benign: 'Unreported missing items, a multi-item composite, or a mistyped N can move the lattice.',
        });
      } else if (!g.informative) {
        findings.push({
          lane: 'GRIM',
          status: g.status,
          observed: row.label + ': N × k = ' + g.nk + ' is not below 10^' + g.decimals + '.',
          math: 'The lattice is denser than the reported precision, so GRIM is uninformative.',
          benign: 'A pass here is not counted as an informative consistency check.',
        });
      }
      if (gm.fail && g.informative) {
        findings.push({
          lane: 'GRIMMER',
          status: gm.status,
          observed: row.label + ': SD ' + row.sd + ' with mean ' + row.mean + ' and N = ' + row.n + '.',
          math: gm.note,
          benign: 'A population SD, a different rounding rule, or dropped cases can change the dispersion.',
        });
      }
      return { row: row, grim: g, grimmer: gm };
    });
    const statRows = ms.tests.map(function (row) {
      const v = verifyStat(row);
      if (v.fail) {
        findings.push({
          lane: 'stat-verify',
          status: v.status,
          observed: row.label + ': ' + row.kind + ' = ' + row.stat + ', reported p = ' + row.p + '.',
          math: 'Recomputed p ≈ ' + (v.pPoint == null ? '—' : v.pPoint.toFixed(4)) + ' over the rounding interval [' + (v.pMin == null ? '—' : v.pMin.toFixed(4)) + ', ' + (v.pMax == null ? '—' : v.pMax.toFixed(4)) + '].',
          benign: 'A one-tailed test, a pasted neighbouring p, or a transcription slip in the statistic can produce this gap.',
        });
      }
      return { row: row, verify: v };
    });
    const sheet = scanSheet(ms.sheet);
    sheet.flags.forEach(function (flag) {
      findings.push({
        lane: 'spreadsheet',
        status: flag.kind,
        observed: flag.text,
        math: 'Duplicate rows, numbers stored as text, error tokens, and a stale cached mean are structural, not sampling noise.',
        benign: 'A copy-paste during revision, an Excel text prefix, or a formula cache that was not refreshed.',
      });
    });
    const fails = findings.filter(function (f) {
      return f.status !== 'GRIM_UNINFORMATIVE' && f.status !== 'POPULATION_SD_ONLY';
    });
    return {
      grimRows: grimRows,
      statRows: statRows,
      sheet: sheet,
      findings: findings,
      receipt: fails.length ? 'PREFLIGHT_DISCREPANCY_FOUND' : 'PREFLIGHT_PASS',
      failCount: fails.length,
    };
  }

  return {
    decimalsOf: decimalsOf,
    parseNumber: parseNumber,
    grim: grim,
    grimTicks: grimTicks,
    grimmer: grimmer,
    pValue: pValue,
    verifyStat: verifyStat,
    scanSheet: scanSheet,
    liveAlertnessMean: liveAlertnessMean,
    defaultManuscript: defaultManuscript,
    cloneManuscript: cloneManuscript,
    audit: audit,
    incompleteBeta: incompleteBeta,
    upperGamma: upperGamma,
  };
});
