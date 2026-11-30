(function () {
  const api = window.PercolatorSim;
  const oracle = document.querySelector('#oracle');
  const oracleOut = document.querySelector('#oracle-out');
  const draw = document.querySelector('#draw');
  const drawOut = document.querySelector('#draw-out');
  const front = document.querySelector('#front');
  const frontOut = document.querySelector('#front-out');
  const size = document.querySelector('#size');
  const sizeOut = document.querySelector('#size-out');
  const stale = document.querySelector('#stale');
  const auto = document.querySelector('#auto');
  const markLine = document.querySelector('#mark-line');
  const chart = document.querySelector('#chart');
  const quoteLine = document.querySelector('#quote-line');
  const bucketsEl = document.querySelector('#buckets');
  const checksEl = document.querySelector('#checks');
  const bookEl = document.querySelector('#book');
  const logEl = document.querySelector('#log');

  let state = api.createInitial();
  const history = [state.mark];

  oracle.addEventListener('input', function () {
    apply(api.crank(state, dollars(oracle.value)).state);
  });
  draw.addEventListener('input', function () {
    state = api.setRisk(state, { maxInsDrawBps: Number(draw.value) });
    render();
  });
  front.addEventListener('input', function () {
    state = api.setRisk(state, { maxFrontBps: Number(front.value) });
    render();
  });
  size.addEventListener('input', render);
  stale.addEventListener('change', function () {
    state = api.setRisk(state, { feedFresh: !stale.checked });
    render();
  });

  document.querySelector('#crank').addEventListener('click', function () {
    apply(api.crank(state, dollars(oracle.value)).state);
  });
  document.querySelector('#walk').addEventListener('click', function () {
    const target = dollars(oracle.value);
    let guard = 0;
    let cursor = state;
    while (cursor.mark !== target && guard < 40) {
      const step = api.crank(cursor, target);
      if (step.state.mark === cursor.mark) break;
      cursor = step.state;
      guard += 1;
    }
    apply(cursor);
  });
  document.querySelector('#wick-down').addEventListener('click', function () {
    oracle.value = String(Math.round(state.mark / 100 * 0.7));
    apply(api.crank(state, dollars(oracle.value)).state);
  });
  document.querySelector('#wick-up').addEventListener('click', function () {
    oracle.value = String(Math.round(state.mark / 100 * 1.3));
    apply(api.crank(state, dollars(oracle.value)).state);
  });
  document.querySelector('#reset').addEventListener('click', function () {
    state = api.createInitial();
    history.length = 0;
    history.push(state.mark);
    oracle.value = '95000';
    draw.value = '0';
    front.value = '0';
    stale.checked = false;
    render();
  });
  document.querySelector('#buy').addEventListener('click', function () {
    take(true, qty());
  });
  document.querySelector('#sell').addEventListener('click', function () {
    take(false, qty());
  });
  document.querySelector('#oversize').addEventListener('click', function () {
    take(true, api.POS);
  });
  document.querySelector('#refresh').addEventListener('click', function () {
    const step = api.refresh(state);
    state = step.state;
    render();
  });
  document.querySelector('#liquidate').addEventListener('click', function () {
    state = api.liquidateAll(state).state;
    render();
  });
  document.querySelector('#front-btn').addEventListener('click', function () {
    const step = api.frontWinners(state);
    state = step.state;
    render();
  });
  document.querySelector('#flatten').addEventListener('click', function () {
    const step = api.flatten(state);
    state = step.state;
    render();
  });
  document.querySelector('#resolve').addEventListener('click', function () {
    const step = api.resolve(state);
    state = step.state;
    render();
  });
  document.querySelector('#raid').addEventListener('click', function () {
    const step = api.attackRaid(state, 'ada');
    state = step.state;
    render();
  });

  render();

  function dollars(value) {
    return Math.round(Number(value) * 100);
  }

  function qty() {
    return Math.round(Number(size.value) * 1000);
  }

  function take(isLong, amount) {
    const step = api.trade(state, 'dee', isLong, amount);
    state = step.state;
    render();
  }

  function apply(next) {
    state = next;
    if (auto.checked) state = api.liquidateAll(state).state;
    if (history[history.length - 1] !== state.mark) history.push(state.mark);
    if (history.length > 80) history.shift();
    render();
  }

  function render() {
    oracleOut.textContent = api.money(dollars(oracle.value));
    drawOut.textContent = draw.value;
    frontOut.textContent = front.value;
    sizeOut.textContent = (Number(size.value) / 1000).toFixed(3);
    const view = api.view(state);
    markLine.textContent = 'Mark ' + api.money(state.mark) + ' · feed ' + api.money(state.feed) +
      (state.feedFresh ? '' : ' · stale') + (state.deficit ? ' · deficit mode' : ' · healthy market') +
      ' · slot ' + state.slot;
    drawChart();
    const quoted = api.quote(state, true, qty());
    if (!quoted.ok) quoteLine.textContent = 'Buy quote refused: ' + quoted.reason;
    else quoteLine.textContent = 'Buy ' + (qty() / api.POS).toFixed(3) + ' BTC at ' + api.money(quoted.exec) +
      ' (' + quoted.edge + ' bp' + (quoted.clamped ? ', size clamped to ' + (quoted.fill / api.POS).toFixed(3) : '') + ').';
    bucketsEl.replaceChildren();
    [
      ['C', view.buckets.C, 'Capital'],
      ['I', view.buckets.I, 'Insurance'],
      ['R', view.buckets.R, 'Realized'],
      ['S', view.buckets.S, 'Surplus'],
      ['F', view.buckets.F, 'Rewards'],
      ['V', view.buckets.V, 'Vault'],
    ].forEach(function (row) {
      const node = document.createElement('p');
      node.className = 'bucket';
      const label = document.createElement('span');
      label.textContent = row[0] + ' ' + row[2];
      const value = document.createElement('strong');
      value.textContent = api.money(row[1]);
      node.appendChild(label);
      node.appendChild(value);
      bucketsEl.appendChild(node);
    });
    checksEl.replaceChildren();
    view.invariants.checks.forEach(function (check) {
      const li = document.createElement('li');
      li.className = check.ok ? 'good' : 'bad';
      li.textContent = (check.ok ? 'Holds. ' : 'Broken. ') + check.name + '. ' + check.detail;
      checksEl.appendChild(li);
    });
    bookEl.replaceChildren();
    view.accounts.forEach(function (account) {
      const klass = account.health === 'bankrupt' ? 'note broke' : (account.health === 'liquidatable' || account.health === 'below initial' ? 'note bad' : 'note healthy');
      const article = document.createElement('article');
      article.className = klass;
      article.appendChild(line('p', 'year', account.name + ' · ' + account.health));
      const side = account.side === 'flat' ? 'Flat' : account.side + ' ' + (account.qty / api.POS).toFixed(3);
      article.appendChild(line('p', 'pct', side));
      article.appendChild(line('p', '', 'Equity ' + api.money(account.equity) + ' · free ' + api.money(account.capital) + ' · locked ' + api.money(account.lockedMm)));
      const extra = account.otherLocked ? ' Other leg ' + api.money(account.otherLocked) + '.' : '';
      const pnl = ' Unrealized ' + api.money(account.unrealized) + ' · escrow ' + api.money(account.posPnl) + '.' + extra;
      article.appendChild(line('p', '', pnl));
      bookEl.appendChild(article);
    });
    logEl.replaceChildren();
    state.log.forEach(function (text) {
      const li = document.createElement('li');
      li.textContent = text;
      logEl.appendChild(li);
    });
  }

  function line(tag, klass, text) {
    const node = document.createElement(tag);
    if (klass) node.className = klass;
    node.textContent = text;
    return node;
  }

  function drawChart() {
    const width = 800;
    const height = 280;
    const left = 16;
    const right = 16;
    const top = 16;
    const bottom = 24;
    const rows = history.length ? history.slice() : [state.mark];
    let lo = rows[0];
    let hi = rows[0];
    rows.forEach(function (price) {
      if (price < lo) lo = price;
      if (price > hi) hi = price;
    });
    const cap = Math.floor(state.mark * state.maxMoveBps / api.BPS);
    lo = Math.min(lo, state.mark - cap);
    hi = Math.max(hi, state.mark + cap);
    if (hi === lo) { lo -= 100; hi += 100; }
    const span = hi - lo;
    function x(i) {
      if (rows.length === 1) return (left + width - right) / 2;
      return left + (width - left - right) * i / (rows.length - 1);
    }
    function y(price) {
      return top + (hi - price) / span * (height - top - bottom);
    }
    const bandTop = y(state.mark + cap);
    const bandBot = y(state.mark - cap);
    let d = '';
    rows.forEach(function (price, i) {
      d += (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(price).toFixed(1);
    });
    chart.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    chart.innerHTML = [
      '<rect x="0" y="0" width="' + width + '" height="' + height + '" fill="#fbf7ef"/>',
      '<rect x="' + left + '" y="' + Math.min(bandTop, bandBot).toFixed(1) + '" width="' + (width - left - right) + '" height="' + Math.abs(bandBot - bandTop).toFixed(1) + '" fill="rgba(239,230,200,0.9)"/>',
      '<line x1="' + left + '" y1="' + y(state.mark).toFixed(1) + '" x2="' + (width - right) + '" y2="' + y(state.mark).toFixed(1) + '" stroke="#14213d" stroke-dasharray="4 4"/>',
      '<path d="' + d + '" fill="none" stroke="#3f7f7a" stroke-width="2.5"/>',
    ].join('');
  }
})();
