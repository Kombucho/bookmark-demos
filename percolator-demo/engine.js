// Simplified Percolator vault. Integer cents, one market, no network.
// The rules that are implemented are named in the footnotes of the page
// and checked by engine.test.js. Funding, the 8-leg batch, and CPI are omitted.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.PercolatorSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const POS = 1000000;
  const BPS = 10000;
  const FLOW_ZERO = 1000000;
  const FLOW_MAX = 2000000;

  function idiv(n, d) {
    if (!d) return 0;
    return n < 0 ? -Math.floor((-n) / d) : Math.floor(n / d);
  }

  function mulDivUp(a, b, d) {
    if (!d || a <= 0 || b <= 0) return 0;
    return Math.floor((a * b + d - 1) / d);
  }

  function clone(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function haircutPayout(p, realizedPool, posPnlTot) {
    if (!posPnlTot || p <= 0) return 0;
    return Math.floor(p * Math.min(realizedPool, posPnlTot) / posPnlTot);
  }

  function applyFirewallLoss(freeCap, legLock, legPosPnl, loss) {
    const pnlBurned = Math.min(loss, Math.max(0, legPosPnl));
    let rem = loss - pnlBurned;
    const freeDeb = Math.min(rem, Math.max(0, freeCap));
    rem -= freeDeb;
    const lockDeb = Math.min(rem, Math.max(0, legLock));
    rem -= lockDeb;
    return {
      freeCap: freeCap - freeDeb,
      legLock: legLock - lockDeb,
      legPosPnl: legPosPnl - pnlBurned,
      freeDeb: freeDeb,
      lockDeb: lockDeb,
      pnlBurned: pnlBurned,
      shortfall: rem,
    };
  }

  function confPad(feedConf, confMultBps) {
    return Math.floor((feedConf * confMultBps + 9999) / BPS);
  }

  function refBuy(mark, feed, feedConf, confMultBps) {
    return Math.max(mark, feed) + confPad(feedConf, confMultBps);
  }

  function refSell(mark, feed, feedConf, confMultBps) {
    const lo = Math.min(mark, feed);
    const pad = confPad(feedConf, confMultBps);
    return lo > pad ? lo - pad : 1;
  }

  function skewBps(inv, maxInv, maxSkew) {
    if (!maxInv) return 0;
    return Math.min(maxSkew, Math.floor(Math.abs(inv) * maxSkew / maxInv));
  }

  function quadImpactBps(postInv, maxInv, quad) {
    if (!maxInv || !quad) return 0;
    const u = Math.min(BPS, Math.floor(postInv * BPS / maxInv));
    return Math.floor(Math.floor(u * u / BPS) * quad / BPS);
  }

  function toxicFlowBps(flowBiased, takerIsLong, toxicMax) {
    const mag = takerIsLong
      ? (flowBiased > FLOW_ZERO ? flowBiased - FLOW_ZERO : 0)
      : (flowBiased < FLOW_ZERO ? FLOW_ZERO - flowBiased : 0);
    return Math.min(toxicMax, Math.floor(mag * toxicMax / FLOW_ZERO));
  }

  function signedQty(account) {
    if (!account || account.side === 'flat' || !account.qty) return 0;
    return account.side === 'short' ? -account.qty : account.qty;
  }

  function unrealized(account, mark) {
    const qty = account.qty;
    if (!qty || account.side === 'flat') return 0;
    const diff = account.side === 'long' ? mark - account.entry : account.entry - mark;
    return idiv(qty * diff, POS);
  }

  function notional(qty, mark) {
    return mulDivUp(qty, mark, POS);
  }

  function margin(qty, mark, bps) {
    return mulDivUp(notional(qty, mark), bps, BPS);
  }

  function equity(account, mark) {
    return account.capital + account.lockedMm + account.posPnl + unrealized(account, mark);
  }

  function healthOf(account, mark, mmBps, imBps) {
    if (!account.qty || account.side === 'flat') return 'flat';
    const eq = equity(account, mark);
    const mm = margin(account.qty, mark, mmBps);
    const im = margin(account.qty, mark, imBps);
    if (eq < 0) return 'bankrupt';
    if (eq < mm) return 'liquidatable';
    if (eq < im) return 'below initial';
    return 'healthy';
  }

  function byId(state, id) {
    for (let i = 0; i < state.accounts.length; i++) {
      if (state.accounts[i].id === id) return state.accounts[i];
    }
    return null;
  }

  function pushLog(state, text) {
    state.log.unshift(text);
    if (state.log.length > 14) state.log.length = 14;
  }

  function createInitial() {
    const mark = 9500000;
    function book(id, name, side, qty, capital, locked, otherLocked) {
      return {
        id: id, name: name, side: side, qty: qty, entry: side === 'flat' ? 0 : mark,
        capital: capital, lockedMm: locked, otherLocked: otherLocked, posPnl: 0,
      };
    }
    const adaLocked = margin(200000, mark, 500);
    const camLocked = margin(50000, mark, 500);
    const benLocked = margin(250000, mark, 500);
    const accounts = [
      book('ada', 'Ada', 'long', 200000, 100000, adaLocked, 40000),
      book('cam', 'Cam', 'long', 50000, 250000, camLocked, 0),
      book('ben', 'Ben', 'short', 250000, 150000, benLocked, 0),
      book('amm', 'AMM', 'flat', 0, 800000, 0, 0),
      book('dee', 'You', 'flat', 0, 500000, 0, 0),
    ];
    let vault = 200000;
    accounts.forEach(function (account) {
      vault += account.capital + account.lockedMm + account.otherLocked;
    });
    return {
      mark: mark,
      feed: mark,
      feedFresh: true,
      feedConf: 0,
      slot: 1,
      maxMoveBps: 100,
      imBps: 1000,
      mmBps: 500,
      liqFeeBps: 50,
      tradeFeeBps: 2,
      maxInsDrawBps: 0,
      maxFrontBps: 0,
      insurance: 200000,
      insFronted: 0,
      realized: 0,
      surplus: 0,
      rewards: 0,
      vault: vault,
      deficit: false,
      lastOracleBps: 0,
      lastFeeFromInsurance: 0,
      amm: {
        baseSpreadBps: 13,
        reduceSpreadBps: 8,
        maxSkewBps: 3,
        impactBps: 25,
        quadImpactBps: 20,
        toxicFlowMaxBps: 8,
        basisSurchargeBps: 10000,
        volMultBps: 10000,
        confMultBps: 10000,
        maxUtilBps: 8000,
        maxInvQty: 500000,
        maxFillQty: 20000,
        volEwmaBps: 0,
        flowEwmaBiased: FLOW_ZERO,
      },
      accounts: accounts,
      log: ['Book opened at $95,000. Ada is long 0.20, Cam 0.05, Ben short 0.25. The AMM is flat.'],
    };
  }

  function buckets(state) {
    let capital = 0;
    state.accounts.forEach(function (account) {
      capital += account.capital + account.lockedMm + account.otherLocked;
    });
    const sum = capital + state.insurance + state.realized + state.surplus + state.rewards;
    return {
      C: capital,
      I: state.insurance,
      R: state.realized,
      S: state.surplus,
      F: state.rewards,
      V: state.vault,
      sum: sum,
    };
  }

  function netQty(state) {
    let net = 0;
    state.accounts.forEach(function (account) { net += signedQty(account); });
    return net;
  }

  function faceClaims(state) {
    let face = 0;
    state.accounts.forEach(function (account) {
      if (account.posPnl > 0) face += account.posPnl;
    });
    return face;
  }

  function invariants(state, opened) {
    const book = buckets(state);
    const origin = opened || createInitial();
    const checks = [];
    checks.push({
      id: 'vault',
      name: 'C + I + R + S + F = V',
      ok: book.sum === book.V,
      detail: 'Buckets ' + book.sum + ', vault ' + book.V,
    });
    checks.push({
      id: 'net',
      name: 'Longs and shorts net to zero',
      ok: netQty(state) === 0,
      detail: 'Net qty ' + netQty(state),
    });
    let firewall = true;
    state.accounts.forEach(function (account) {
      const was = byId(origin, account.id);
      if (!was || account.otherLocked !== was.otherLocked) firewall = false;
      if (account.capital < 0 || account.lockedMm < 0 || account.otherLocked < 0) firewall = false;
    });
    checks.push({
      id: 'firewall',
      name: 'Another leg’s locked margin is untouched',
      ok: firewall,
      detail: firewall ? 'Ada’s other leg is still locked here.' : 'A locked balance moved.',
    });
    checks.push({
      id: 'fee',
      name: 'Liquidation fee did not come from insurance',
      ok: state.lastFeeFromInsurance === 0,
      detail: 'Fee taken from insurance: ' + state.lastFeeFromInsurance,
    });
    checks.push({
      id: 'oracle',
      name: 'Last oracle step stayed inside maxMoveBps',
      ok: state.lastOracleBps <= state.maxMoveBps,
      detail: state.lastOracleBps + ' bps versus a ' + state.maxMoveBps + ' bp cap',
    });
    const face = faceClaims(state);
    checks.push({
      id: 'claims',
      name: 'Escrowed winner claims are not spent twice',
      ok: book.sum === book.V && face >= 0 && state.insurance >= 0 && state.realized >= 0,
      detail: face
        ? 'Face ' + face + ' against realized ' + state.realized + '. Payable is the smaller one.'
        : 'No escrowed winner claims.',
    });
    return { ok: checks.every(function (check) { return check.ok; }), checks: checks, buckets: book, face: face };
  }

  function clampOracle(mark, target, maxMoveBps) {
    const cap = Math.floor(mark * maxMoveBps / BPS);
    let next = target;
    let clamped = false;
    if (next > mark + cap) {
      next = mark + cap;
      clamped = true;
    }
    if (next < mark - cap) {
      next = Math.max(1, mark - cap);
      clamped = true;
    }
    if (next < 1) next = 1;
    const diff = Math.abs(next - mark);
    const bps = mark ? Math.floor(diff * BPS / mark) : 0;
    return { price: next, clamped: clamped, bps: bps };
  }

  function crank(state, target) {
    const next = clone(state);
    const step = clampOracle(next.mark, target, next.maxMoveBps);
    const before = buckets(next);
    next.mark = step.price;
    next.slot += 1;
    next.lastOracleBps = step.bps;
    const after = buckets(next);
    pushLog(next, (step.clamped ? 'Oracle clamped' : 'Oracle') + ' to ' + money(step.price) + ' (' + step.bps + ' bp). Vault unchanged.');
    return {
      ok: true,
      state: next,
      clamped: step.clamped,
      vaultSame: before.V === after.V && before.sum === after.sum,
    };
  }

  function syncMargin(state, account) {
    if (!account.qty || account.side === 'flat') {
      account.capital += account.lockedMm;
      account.lockedMm = 0;
      return;
    }
    const need = margin(account.qty, state.mark, state.mmBps);
    if (account.lockedMm > need) {
      account.capital += account.lockedMm - need;
      account.lockedMm = need;
    } else if (account.lockedMm < need) {
      const top = Math.min(need - account.lockedMm, account.capital);
      account.capital -= top;
      account.lockedMm += top;
    }
  }

  function settle(state, allowShortfall) {
    const mark = state.mark;
    let pot = 0;
    const winners = [];
    for (let i = 0; i < state.accounts.length; i++) {
      const account = state.accounts[i];
      const u = unrealized(account, mark);
      if (u < 0) {
        const applied = applyFirewallLoss(account.capital, account.lockedMm, account.posPnl, -u);
        if (applied.shortfall > 0 && !allowShortfall) {
          return { ok: false, code: 107, who: account.id };
        }
        account.capital = applied.freeCap;
        account.lockedMm = applied.legLock;
        account.posPnl = applied.legPosPnl;
        account.entry = account.qty ? mark : account.entry;
        pot += applied.freeDeb + applied.lockDeb;
        account._shortfall = applied.shortfall;
      } else if (u > 0) {
        winners.push({ id: account.id, gain: u });
        account.entry = mark;
        account._shortfall = 0;
      } else {
        account._shortfall = 0;
      }
    }
    let insure = 0;
    if (allowShortfall && state.maxInsDrawBps > 0) {
      state.accounts.forEach(function (account) {
        if (!account._shortfall) return;
        if (account.capital !== 0 || account.lockedMm !== 0) return;
        const cap = Math.floor(state.insurance * state.maxInsDrawBps / BPS);
        const draw = Math.min(account._shortfall, cap, state.insurance);
        state.insurance -= draw;
        insure += draw;
        account._shortfall -= draw;
      });
    }
    pot += insure;
    const repay = Math.min(pot, state.insFronted);
    state.insFronted -= repay;
    state.insurance += repay;
    const toPool = pot - repay;
    state.realized += toPool;
    let face = 0;
    winners.forEach(function (row) { face += row.gain; });
    const dustCap = state.accounts.length;
    if (face > state.realized && face - state.realized <= dustCap) {
      let shave = face - state.realized;
      winners.sort(function (a, b) { return b.gain - a.gain; });
      winners.forEach(function (row) {
        const cut = Math.min(row.gain, shave);
        row.gain -= cut;
        shave -= cut;
      });
      face = 0;
      winners.forEach(function (row) { face += row.gain; });
    }
    const short = face > state.realized;
    if (short) {
      state.deficit = true;
      winners.forEach(function (row) {
        byId(state, row.id).posPnl += row.gain;
      });
    } else {
      winners.forEach(function (row) {
        byId(state, row.id).capital += row.gain;
      });
      state.realized -= face;
      state.accounts.forEach(function (account) {
        if (account.posPnl <= 0 || state.realized <= 0 || state.deficit) return;
        const pay = Math.min(account.posPnl, state.realized);
        account.posPnl -= pay;
        account.capital += pay;
        state.realized -= pay;
      });
    }
    state.accounts.forEach(function (account) { syncMargin(state, account); });
    return { ok: true, pot: pot, face: face, short: short, insure: insure };
  }

  function shortAccount(state) {
    for (let i = 0; i < state.accounts.length; i++) {
      const account = state.accounts[i];
      const u = unrealized(account, state.mark);
      if (u >= 0) continue;
      const applied = applyFirewallLoss(account.capital, account.lockedMm, account.posPnl, -u);
      if (applied.shortfall > 0) return account.id;
    }
    return null;
  }

  function refresh(state) {
    const who = shortAccount(state);
    if (who) {
      const next = clone(state);
      pushLog(next, byId(next, who).name + ' cannot be refreshed: the loss is past this leg. Liquidate instead (107).');
      return { ok: false, code: 107, who: who, state: next };
    }
    const next = clone(state);
    settle(next, false);
    next.accounts.forEach(function (account) { delete account._shortfall; });
    pushLog(next, 'Refresh settled mark-to-market. ' + (next.deficit ? 'Deficit: winner claims are escrowed.' : 'Winners were paid from what losers could pay.'));
    return { ok: true, state: next };
  }

  function reduceOthers(state, side, qty) {
    const other = side === 'long' ? 'short' : 'long';
    let left = qty;
    const rows = state.accounts.filter(function (account) {
      return account.side === other && account.qty > 0;
    }).sort(function (a, b) { return b.qty - a.qty; });
    rows.forEach(function (account) {
      if (!left) return;
      const cut = Math.min(account.qty, left);
      account.qty -= cut;
      left -= cut;
      if (!account.qty) {
        account.side = 'flat';
        account.entry = 0;
        account.capital += account.lockedMm;
        account.lockedMm = 0;
      }
    });
    return left === 0;
  }

  function liquidate(state, id) {
    const peek = byId(state, id);
    if (!peek) return { ok: false, code: 103, state: state };
    const status = healthOf(peek, state.mark, state.mmBps, state.imBps);
    if (status !== 'liquidatable' && status !== 'bankrupt') {
      return { ok: false, code: 103, state: state, reason: peek.name + ' is ' + status + '.' };
    }
    const next = clone(state);
    const victim = byId(next, id);
    const closingSide = victim.side;
    const closingQty = victim.qty;
    const notion = notional(closingQty, next.mark);
    const settled = settle(next, true);
    if (!settled.ok) return { ok: false, code: settled.code, state: state };
    const live = byId(next, id);
    const feeCap = mulDivUp(notion, next.liqFeeBps, BPS);
    let fee = Math.min(feeCap, live.capital + live.lockedMm);
    const fromCapital = Math.min(fee, live.capital);
    live.capital -= fromCapital;
    live.lockedMm -= fee - fromCapital;
    next.vault -= fee;
    next.lastFeeFromInsurance = 0;
    live.capital += live.lockedMm;
    live.lockedMm = 0;
    live.qty = 0;
    live.side = 'flat';
    live.entry = 0;
    reduceOthers(next, closingSide, closingQty);
    next.accounts.forEach(function (account) {
      delete account._shortfall;
      syncMargin(next, account);
    });
    pushLog(next, 'Liquidated ' + live.name + '. Fee ' + money(fee) + ' left the vault from collateral. Insurance draw ' + money(settled.insure) + '.');
    return { ok: true, state: next, fee: fee, insure: settled.insure };
  }

  function liquidateAll(state) {
    let cursor = state;
    let guard = 0;
    let count = 0;
    while (guard < 6) {
      guard += 1;
      let worst = null;
      cursor.accounts.forEach(function (account) {
        const status = healthOf(account, cursor.mark, cursor.mmBps, cursor.imBps);
        if (status !== 'liquidatable' && status !== 'bankrupt') return;
        const eq = equity(account, cursor.mark);
        if (!worst || eq < worst.eq) worst = { id: account.id, eq: eq };
      });
      if (!worst) break;
      const step = liquidate(cursor, worst.id);
      if (!step.ok) break;
      cursor = step.state;
      count += 1;
    }
    return { ok: true, state: cursor, count: count };
  }

  function flatten(state) {
    const next = clone(state);
    const settled = settle(next, true);
    if (!settled.ok) return { ok: false, state: state };
    next.accounts.forEach(function (account) {
      account.capital += account.lockedMm;
      account.lockedMm = 0;
      account.qty = 0;
      account.side = 'flat';
      account.entry = 0;
      delete account._shortfall;
    });
    pushLog(next, 'Flattened every position at the mark. Escrowed claims stay put until resolve.');
    return { ok: true, state: next };
  }

  function resolve(state) {
    const next = clone(state);
    if (next.accounts.some(function (account) { return account.qty > 0; })) {
      return { ok: false, state: state, reason: 'Positions are still open. Flatten, then resolve.' };
    }
    const face = faceClaims(next);
    if (!face) return { ok: false, state: state, reason: 'Nothing is escrowed.' };
    const pool = next.realized;
    next.accounts.forEach(function (account) {
      if (account.posPnl <= 0) return;
      const pay = haircutPayout(account.posPnl, pool, face);
      account.capital += pay;
      account.posPnl = 0;
      next.realized -= pay;
    });
    if (next.realized > 0) {
      next.surplus += next.realized;
      next.realized = 0;
    }
    next.deficit = false;
    const ratio = face ? Math.min(pool, face) / face : 1;
    pushLog(next, 'Resolved escrow at ' + Math.round(ratio * 100) + '% of face. Remainder of the pool, if any, is surplus.');
    return { ok: true, state: next, ratio: ratio };
  }

  function frontWinners(state) {
    const next = clone(state);
    if (!(next.maxFrontBps > 0)) {
      return { ok: false, state: state, reason: 'maxFrontBps is 0, so insurance does not front. Round-4 markets use 0.' };
    }
    if (next.deficit) return { ok: false, state: state, reason: 'Deficit mode escrows claims instead of fronting them.' };
    let roomNav = next.insurance + next.insFronted;
    let room = Math.min(next.insurance, Math.max(0, Math.floor(roomNav * next.maxFrontBps / BPS) - next.insFronted));
    let paid = 0;
    next.accounts.forEach(function (account) {
      if (account.id === 'amm') return;
      const gain = unrealized(account, next.mark);
      if (gain <= 0 || room <= 0) return;
      const fromR = Math.min(gain, next.realized);
      const fromI = Math.min(gain - fromR, room);
      const pay = fromR + fromI;
      if (!pay) return;
      account.capital += pay;
      account.posPnl += gain - pay;
      account.entry = next.mark;
      next.realized -= fromR;
      next.insurance -= fromI;
      next.insFronted += fromI;
      room -= fromI;
      paid += pay;
    });
    if (!paid) return { ok: false, state: state, reason: 'No winner gain can be fronted from the cap.' };
    pushLog(next, 'Fronted ' + money(paid) + ' of winner PnL. Insurance reserved ' + money(next.insFronted) + '.');
    return { ok: true, state: next, paid: paid };
  }

  function quote(state, takerIsLong, qtyRequested) {
    if (!state.feedFresh) return { ok: false, code: 300, reason: 'Feed is stale. The AMM fails closed.' };
    const amm = byId(state, 'amm');
    const params = state.amm;
    const signed = signedQty(amm);
    const requested = Math.max(0, Math.floor(qtyRequested));
    if (!requested) return { ok: false, code: 103, reason: 'Quantity is zero.' };
    const fill = Math.min(requested, params.maxFillQty);
    const nextSigned = signed + (takerIsLong ? -fill : fill);
    if (Math.abs(nextSigned) > params.maxInvQty) {
      return { ok: false, code: 602, reason: 'That fill would pass the AMM inventory cap.' };
    }
    const increasing = Math.abs(nextSigned) > Math.abs(signed);
    const pad = confPad(state.feedConf, params.confMultBps);
    const reference = takerIsLong
      ? refBuy(state.mark, state.feed, state.feedConf, params.confMultBps)
      : refSell(state.mark, state.feed, state.feedConf, params.confMultBps);
    const postInv = Math.abs(nextSigned);
    const postNotional = notional(postInv, reference);
    const eq = Math.max(0, equity(amm, state.mark));
    if (params.maxUtilBps > 0 && postNotional > Math.floor(eq * params.maxUtilBps / BPS)) {
      return { ok: false, code: 603, reason: 'That fill would pass the AMM utilization cap.' };
    }
    const skew = increasing ? skewBps(Math.abs(signed), params.maxInvQty, params.maxSkewBps) : 0;
    const linear = params.maxInvQty ? Math.floor(postInv * params.impactBps / params.maxInvQty) : 0;
    const quad = increasing ? quadImpactBps(postInv, params.maxInvQty, params.quadImpactBps) : 0;
    const toxic = increasing ? toxicFlowBps(params.flowEwmaBiased, takerIsLong, params.toxicFlowMaxBps) : 0;
    const volPad = increasing ? Math.floor(params.volEwmaBps * params.volMultBps / BPS) : 0;
    const basisBps = state.feed ? Math.floor(Math.abs(state.mark - state.feed) * BPS / state.feed) : 0;
    const basisPad = increasing ? Math.floor(basisBps * params.basisSurchargeBps / BPS) : 0;
    const feePad = increasing ? state.tradeFeeBps : 0;
    const base = increasing ? params.baseSpreadBps : params.reduceSpreadBps;
    const edge = base + skew + linear + quad + toxic + volPad + basisPad + feePad;
    let exec;
    if (takerIsLong) exec = reference + Math.floor(reference * edge / BPS);
    else {
      const delta = Math.floor(reference * edge / BPS);
      exec = reference > delta ? reference - delta : 1;
    }
    return {
      ok: true,
      exec: exec,
      fill: fill,
      requested: requested,
      clamped: fill < requested,
      edge: edge,
      increasing: increasing,
      reference: reference,
      pad: pad,
    };
  }

  function applyFill(account, takerIsLong, fill, exec) {
    const incoming = takerIsLong ? fill : -fill;
    const have = signedQty(account);
    if (!have) {
      account.side = incoming > 0 ? 'long' : 'short';
      account.qty = Math.abs(incoming);
      account.entry = exec;
      return { cash: 0 };
    }
    const same = (have > 0 && incoming > 0) || (have < 0 && incoming < 0);
    if (same) {
      const added = Math.abs(incoming);
      const next = account.qty + added;
      account.entry = Math.floor((account.entry * account.qty + exec * added) / next);
      account.qty = next;
      return { cash: 0 };
    }
    const closeQty = Math.min(account.qty, Math.abs(incoming));
    const diff = account.side === 'long' ? exec - account.entry : account.entry - exec;
    const cash = idiv(closeQty * diff, POS);
    account.qty -= closeQty;
    const residual = Math.abs(incoming) - closeQty;
    if (!account.qty) {
      account.side = 'flat';
      account.entry = 0;
      account.capital += account.lockedMm;
      account.lockedMm = 0;
    }
    if (residual) {
      account.side = incoming > 0 ? 'long' : 'short';
      account.qty = residual;
      account.entry = exec;
    }
    return { cash: cash };
  }

  function trade(state, id, takerIsLong, qtyRequested) {
    const quoted = quote(state, takerIsLong, qtyRequested);
    if (!quoted.ok) return { ok: false, code: quoted.code, reason: quoted.reason, state: state, quote: quoted };
    const next = clone(state);
    const taker = byId(next, id);
    const amm = byId(next, 'amm');
    if (!taker || taker.id === 'amm') return { ok: false, code: 103, state: state, reason: 'Pick a trader who is not the AMM.' };
    const fill = quoted.fill;
    const feeBase = notional(fill, next.mark);
    const fee = mulDivUp(feeBase, next.tradeFeeBps, BPS);
    if (taker.capital < fee || amm.capital < fee) {
      return { ok: false, code: 107, state: state, reason: 'Not enough free capital for the trade fee.' };
    }
    const takerHad = taker.side;
    const takerQty = taker.qty;
    const takerFill = applyFill(taker, takerIsLong, fill, quoted.exec);
    const ammFill = applyFill(amm, !takerIsLong, fill, quoted.exec);
    // Book each leg's own close pnl once. A new open has cash 0. A close's
    // two figures are mirrors when both entries match, and both must move or
    // the closed quantity's pnl disappears from the book.
    function book(gain, payer, receiver) {
      if (gain > 0) {
        const pay = Math.min(gain, payer.capital);
        payer.capital -= pay;
        receiver.capital += pay;
        if (pay < gain) {
          receiver.posPnl += gain - pay;
          next.deficit = true;
        }
      } else if (gain < 0) {
        const owe = -gain;
        const pay = Math.min(owe, receiver.capital);
        receiver.capital -= pay;
        payer.capital += pay;
        if (pay < owe) {
          payer.posPnl += owe - pay;
          next.deficit = true;
        }
      }
    }
    if (takerFill.cash !== 0 || ammFill.cash !== 0) {
      if (ammFill.cash === -takerFill.cash) book(takerFill.cash, amm, taker);
      else {
        book(takerFill.cash, amm, taker);
        book(ammFill.cash, taker, amm);
      }
    }
    taker.capital -= fee;
    amm.capital -= fee;
    next.rewards += fee * 2;
    syncMargin(next, taker);
    syncMargin(next, amm);
    const paying = (takerIsLong && quoted.exec > next.mark) || (!takerIsLong && quoted.exec < next.mark);
    const opened = taker.side !== 'flat' && (takerHad === 'flat' || taker.qty > takerQty);
    if (paying && opened) {
      const eq = equity(taker, next.mark);
      const im = margin(taker.qty, next.mark, next.imBps);
      if (eq < im) {
        return { ok: false, code: 107, state: state, reason: 'The spread would leave the account under initial margin (107).' };
      }
    }
    const moved = Math.floor(Math.abs(quoted.exec - next.mark) * BPS / next.mark);
    next.amm.volEwmaBps = Math.min(BPS, Math.floor(next.amm.volEwmaBps * 3 / 4) + moved);
    if (takerIsLong) next.amm.flowEwmaBiased = Math.min(FLOW_MAX, next.amm.flowEwmaBiased + 80000);
    else next.amm.flowEwmaBiased = Math.max(0, next.amm.flowEwmaBiased - 80000);
    pushLog(next, taker.name + (takerIsLong ? ' bought ' : ' sold ') + (fill / POS).toFixed(3) + ' at ' + money(quoted.exec) + (quoted.clamped ? ' (size clamped).' : '.'));
    return { ok: true, state: next, quote: quoted };
  }

  function setFeed(state, feed, fresh) {
    const next = clone(state);
    next.feed = Math.max(1, Math.floor(feed));
    next.feedFresh = !!fresh;
    return next;
  }

  function setRisk(state, patch) {
    const next = clone(state);
    if (patch.maxInsDrawBps != null) next.maxInsDrawBps = Math.max(0, Math.min(BPS, Math.floor(patch.maxInsDrawBps)));
    if (patch.maxFrontBps != null) next.maxFrontBps = Math.max(0, Math.min(BPS, Math.floor(patch.maxFrontBps)));
    if (patch.feedFresh != null) next.feedFresh = !!patch.feedFresh;
    return next;
  }

  function attackRaid(state, id) {
    const account = byId(state, id);
    if (!account || !account.otherLocked) {
      return { ok: false, state: state, reason: 'That account has no other-leg margin to raid.' };
    }
    const next = clone(state);
    pushLog(next, 'Raid rejected. ' + account.name + '’s other leg stays locked. This market cannot spend it.');
    return { ok: false, code: 'firewall', state: next, reason: 'Rejected. Other-leg locked margin is not spendable.' };
  }

  function money(cents) {
    const sign = cents < 0 ? '-' : '';
    const abs = Math.abs(cents);
    return sign + '$' + (abs / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function view(state) {
    return {
      mark: state.mark,
      feed: state.feed,
      feedFresh: state.feedFresh,
      deficit: state.deficit,
      slot: state.slot,
      buckets: buckets(state),
      face: faceClaims(state),
      net: netQty(state),
      invariants: invariants(state),
      accounts: state.accounts.map(function (account) {
        return {
          id: account.id,
          name: account.name,
          side: account.side,
          qty: account.qty,
          entry: account.entry,
          capital: account.capital,
          lockedMm: account.lockedMm,
          otherLocked: account.otherLocked,
          posPnl: account.posPnl,
          unrealized: unrealized(account, state.mark),
          equity: equity(account, state.mark),
          health: healthOf(account, state.mark, state.mmBps, state.imBps),
          maintenance: account.qty ? margin(account.qty, state.mark, state.mmBps) : 0,
        };
      }),
      log: state.log.slice(),
    };
  }

  return {
    POS: POS,
    BPS: BPS,
    FLOW_ZERO: FLOW_ZERO,
    haircutPayout: haircutPayout,
    applyFirewallLoss: applyFirewallLoss,
    clampOracle: clampOracle,
    refBuy: refBuy,
    refSell: refSell,
    skewBps: skewBps,
    quadImpactBps: quadImpactBps,
    toxicFlowBps: toxicFlowBps,
    unrealized: unrealized,
    equity: equity,
    healthOf: healthOf,
    createInitial: createInitial,
    buckets: buckets,
    invariants: invariants,
    crank: crank,
    refresh: refresh,
    liquidate: liquidate,
    liquidateAll: liquidateAll,
    flatten: flatten,
    resolve: resolve,
    frontWinners: frontWinners,
    quote: quote,
    trade: trade,
    setFeed: setFeed,
    setRisk: setRisk,
    attackRaid: attackRaid,
    money: money,
    view: view,
    netQty: netQty,
  };
});
