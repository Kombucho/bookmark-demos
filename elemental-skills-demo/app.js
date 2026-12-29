(function () {
  if (typeof document === 'undefined') return;
  const S = window.ElementalSkills;
  const chart = document.getElementById('chart');
  const ctx = chart.getContext('2d');

  let state = S.defaultState();
  let asks = S.streamAsks();
  let cursor = 0;
  let history = [];
  let pending = null;
  let viewing = null;
  let playing = false;

  const els = {
    principles: document.getElementById('principle-list'),
    goals: document.getElementById('goal-list'),
    principleBank: document.getElementById('principle-bank'),
    goalBank: document.getElementById('goal-bank'),
    research: document.getElementById('research-panel'),
    askKicker: document.getElementById('ask-kicker'),
    askHeading: document.getElementById('ask-heading'),
    askBody: document.getElementById('ask-body'),
    askMeta: document.getElementById('ask-meta'),
    decision: document.getElementById('decision'),
    human: document.getElementById('human'),
    humanOptions: document.getElementById('human-options'),
    log: document.getElementById('log'),
    progress: document.getElementById('progress'),
    next: document.getElementById('next'),
    meterNote: document.getElementById('meter-note'),
    evalResult: document.getElementById('eval-result'),
    evalList: document.getElementById('eval-list'),
    autonomyVal: document.getElementById('autonomy-val'),
    escalateVal: document.getElementById('escalate-val'),
    agreeVal: document.getElementById('agree-val'),
    autonomyBar: document.getElementById('autonomy-bar'),
    escalateBar: document.getElementById('escalate-bar'),
    agreeBar: document.getElementById('agree-bar'),
  };

  function pct(n) {
    return Math.round(n * 100) + '%';
  }

  function currentAsk() {
    return asks[cursor] || null;
  }

  function fillBanks() {
    els.principleBank.innerHTML = '';
    S.missingBankPrinciples(state).forEach(function (p) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.id + ': ' + p.text;
      els.principleBank.appendChild(opt);
    });
    if (!els.principleBank.options.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Bank is empty';
      els.principleBank.appendChild(opt);
    }
    els.goalBank.innerHTML = '';
    S.missingBankGoals(state).forEach(function (g) {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = g.subsystem + ': ' + g.metric;
      els.goalBank.appendChild(opt);
    });
    if (!els.goalBank.options.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Bank is empty';
      els.goalBank.appendChild(opt);
    }
  }

  function renderPrinciples() {
    els.principles.innerHTML = '';
    state.principles.forEach(function (principle, index) {
      const li = document.createElement('li');
      const area = document.createElement('textarea');
      area.value = principle.text;
      area.setAttribute('aria-label', 'Principle ' + (index + 1));
      area.addEventListener('input', function () {
        principle.text = area.value;
        if (!principle.bankId) principle.tags = null;
      });
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.textContent = 'Remove';
      drop.addEventListener('click', function () {
        state.principles.splice(index, 1);
        renderAll();
      });
      li.appendChild(area);
      li.appendChild(drop);
      els.principles.appendChild(li);
    });
    document.querySelector('[data-skill="principles"]').classList.toggle('off', !state.principlesOn);
  }

  function renderGoals() {
    els.goals.innerHTML = '';
    if (!state.goals.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No goals yet. Tradeoffs will escalate.';
      els.goals.appendChild(empty);
    }
    state.goals.forEach(function (goal, index) {
      const li = document.createElement('li');
      const wrap = document.createElement('div');
      wrap.className = 'goal-edit';
      const label = document.createElement('small');
      label.textContent = goal.subsystem + ' · ' + goal.metric + ' · now ' + goal.current + goal.unit;
      const input = document.createElement('input');
      input.type = 'number';
      input.step = goal.unit === '%' && goal.target < 5 ? '0.1' : '1';
      input.value = goal.target;
      input.setAttribute('aria-label', goal.metric + ' target');
      input.addEventListener('input', function () {
        const n = Number(input.value);
        if (Number.isFinite(n)) goal.target = n;
      });
      wrap.appendChild(label);
      wrap.appendChild(input);
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.textContent = 'Remove';
      drop.addEventListener('click', function () {
        state.goals.splice(index, 1);
        renderAll();
      });
      li.appendChild(wrap);
      li.appendChild(drop);
      els.goals.appendChild(li);
    });
    document.querySelector('[data-skill="goals"]').classList.toggle('off', !state.goalsOn);
  }

  function renderResearch(decision) {
    document.querySelector('[data-skill="research"]').classList.toggle('off', !state.researchOn);
    if (!state.researchOn) {
      els.research.innerHTML = '<p>Research is off. Claimed numbers are taken as given, and the agent does not escalate for missing evidence.</p>';
      return;
    }
    if (!decision || !decision.experiments.length) {
      els.research.innerHTML = '<p>Step an ask to run the fixture.</p>';
      return;
    }
    els.research.innerHTML = '';
    decision.experiments.forEach(function (exp) {
      const block = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = exp.optionId;
      const ul = document.createElement('ul');
      exp.evidence.forEach(function (line) {
        const li = document.createElement('li');
        li.textContent = line;
        ul.appendChild(li);
      });
      block.appendChild(title);
      block.appendChild(ul);
      els.research.appendChild(block);
    });
  }

  function rates() {
    const n = history.length;
    if (!n) return { autonomy: 0, escalation: 0, autoAgree: 0, alone: 0 };
    let escalations = 0;
    let alone = 0;
    let autoAgreed = 0;
    history.forEach(function (row) {
      if (row.decision.escalate) escalations += 1;
      else {
        alone += 1;
        if (row.decision.choice === row.ask.owner) autoAgreed += 1;
      }
    });
    return {
      autonomy: 1 - escalations / n,
      escalation: escalations / n,
      autoAgree: alone ? autoAgreed / alone : 0,
      alone: alone,
    };
  }

  function renderMeters() {
    const r = rates();
    if (!history.length) {
      els.autonomyVal.textContent = '—';
      els.escalateVal.textContent = '—';
      els.agreeVal.textContent = '—';
      els.autonomyBar.style.width = '0';
      els.escalateBar.style.width = '0';
      els.agreeBar.style.width = '0';
    } else {
      els.autonomyVal.textContent = pct(r.autonomy);
      els.escalateVal.textContent = pct(r.escalation);
      els.agreeVal.textContent = r.alone ? pct(r.autoAgree) : '—';
      els.autonomyBar.style.width = pct(r.autonomy);
      els.escalateBar.style.width = pct(r.escalation);
      els.agreeBar.style.width = r.alone ? pct(r.autoAgree) : '0';
    }
    const bits = [];
    bits.push(state.principles.length + ' principle' + (state.principles.length === 1 ? '' : 's'));
    bits.push(state.goals.length + ' goal' + (state.goals.length === 1 ? '' : 's'));
    bits.push(state.researchOn ? 'research on' : 'research off');
    els.meterNote.textContent = bits.join(' · ') + '. Thin files escalate. Full files decide more asks alone.';
    els.progress.textContent = history.length + ' of ' + asks.length + ' asks in this run.';
  }

  function drawChart() {
    const cssW = Math.max(280, Math.floor(chart.clientWidth || 640));
    const cssH = Math.max(180, Math.floor(chart.clientHeight || 220));
    const dpr = window.devicePixelRatio || 1;
    chart.width = Math.floor(cssW * dpr);
    chart.height = Math.floor(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = cssW;
    const h = cssH;
    const left = 42;
    const right = 12;
    const top = 28;
    const bottom = 28;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f7f1e6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d5cbbd';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = top + ((h - top - bottom) * i) / 4;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(w - right, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#655c52';
    ctx.font = '13px Segoe UI, sans-serif';
    ctx.fillText('100%', 6, top + 4);
    ctx.fillText('0%', 14, h - bottom + 4);

    function series(rows, key, color) {
      if (!rows.length) return;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      rows.forEach(function (row, i) {
        const x = left + ((w - left - right) * (i + 1)) / Math.max(asks.length, 1);
        const y = top + (h - top - bottom) * (1 - row[key]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      rows.forEach(function (row, i) {
        const x = left + ((w - left - right) * (i + 1)) / Math.max(asks.length, 1);
        const y = top + (h - top - bottom) * (1 - row[key]);
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    let escalations = 0;
    let agreedAlone = 0;
    let alone = 0;
    const points = history.map(function (row, i) {
      if (row.decision.escalate) escalations += 1;
      else {
        alone += 1;
        if (row.decision.choice === row.ask.owner) agreedAlone += 1;
      }
      return {
        escalation: escalations / (i + 1),
        agreement: alone ? agreedAlone / alone : 0,
      };
    });
    series(points, 'escalation', '#9a6b12');
    series(points, 'agreement', '#1f7a45');

    ctx.fillStyle = '#9a6b12';
    ctx.fillText('escalation', left, 18);
    ctx.fillStyle = '#1f7a45';
    ctx.fillText('alone agreement', left + 88, 18);
  }

  function optionLabel(ask, id) {
    const opt = S.optionById(ask, id);
    return opt ? opt.label : id;
  }

  function renderAsk(ask, decision, humanChoice) {
    if (!ask) {
      els.askKicker.textContent = 'Stream finished';
      els.askHeading.textContent = 'No more asks';
      els.askBody.textContent = 'Eval the held-out set, flesh the files out, or reset.';
      els.askMeta.textContent = '';
      els.decision.innerHTML = '';
      els.human.hidden = true;
      renderResearch(null);
      return;
    }
    let askNumber = cursor + 1;
    for (let i = 0; i < asks.length; i++) {
      if (asks[i].id === ask.id) askNumber = i + 1;
    }
    els.askKicker.textContent = 'Ask ' + askNumber + ' of ' + asks.length + ' · ' + ask.kind;
    els.askHeading.textContent = ask.title;
    els.askBody.textContent = ask.body;
    els.askMeta.textContent = 'Owner preference stays hidden until a decision is recorded.';
    els.decision.innerHTML = '';
    els.human.hidden = true;
    if (!decision) {
      renderResearch(null);
      return;
    }
    const mode = document.createElement('p');
    mode.innerHTML = decision.escalate
      ? '<span class="chip escalate">Escalated</span>'
      : '<span class="chip alone">Decided alone</span>';
    const pick = document.createElement('p');
    pick.textContent = 'Agent would pick: ' + optionLabel(ask, decision.choice);
    els.decision.appendChild(mode);
    els.decision.appendChild(pick);
    if (decision.reasons.length) {
      const why = document.createElement('p');
      why.className = 'fine';
      why.textContent = decision.reasons.join(' ');
      els.decision.appendChild(why);
    }
    if (decision.drivers.length) {
      const drive = document.createElement('p');
      drive.className = 'fine';
      drive.textContent = 'Drove the score: ' + decision.drivers.slice(0, 3).map(function (d) { return d.text; }).join(' · ');
      els.decision.appendChild(drive);
    }
    renderResearch(decision);

    if (decision.escalate && humanChoice == null) {
      els.human.hidden = false;
      els.humanOptions.innerHTML = '';
      ask.options.forEach(function (opt) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = opt.label;
        btn.addEventListener('click', function () { resolveHuman(opt.id); });
        els.humanOptions.appendChild(btn);
      });
      return;
    }

    const applied = humanChoice != null ? humanChoice : decision.applied;
    els.askMeta.textContent = 'Owner preference is shown with the decision.';
    const reveal = document.createElement('p');
    const agreed = applied === ask.owner;
    reveal.innerHTML = (agreed ? '<span class="chip ok">Agreed</span> ' : '<span class="chip miss">Disagreed</span> ') +
      'Owner preference: ' + optionLabel(ask, ask.owner) +
      (humanChoice != null ? '. You picked: ' + optionLabel(ask, humanChoice) + '.' : '.');
    els.decision.appendChild(reveal);
  }

  function renderLog() {
    els.log.innerHTML = '';
    history.forEach(function (row) {
      const li = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = row.ask.title;
      const line = document.createElement('span');
      const applied = row.humanChoice != null ? row.humanChoice : row.decision.applied;
      line.textContent = (row.decision.escalate ? 'Escalated. ' : 'Alone. ') +
        optionLabel(row.ask, row.decision.choice) +
        (applied === row.ask.owner ? ' · agreed' : ' · disagreed');
      li.appendChild(title);
      li.appendChild(line);
      els.log.appendChild(li);
    });
  }

  function renderAll(decision) {
    fillBanks();
    renderPrinciples();
    renderGoals();
    renderMeters();
    drawChart();
    renderLog();
    if (pending) {
      els.next.textContent = 'Waiting on you';
      els.next.disabled = true;
      renderAsk(pending.ask, pending.decision, pending.humanChoice);
      return;
    }
    els.next.disabled = false;
    if (viewing) {
      els.next.textContent = currentAsk() ? 'Next ask' : 'Stream finished';
      els.next.disabled = !currentAsk();
      renderAsk(viewing.ask, viewing.decision, viewing.humanChoice);
      return;
    }
    els.next.textContent = currentAsk() ? 'Decide this ask' : 'Stream finished';
    els.next.disabled = !currentAsk();
    renderAsk(currentAsk(), decision || null, null);
  }

  function record(ask, decision, humanChoice) {
    history.push({ ask: ask, decision: decision, humanChoice: humanChoice });
    cursor += 1;
    pending = null;
    viewing = { ask: ask, decision: decision, humanChoice: humanChoice };
    renderAll();
  }

  function step() {
    if (pending) return;
    if (viewing) viewing = null;
    const ask = currentAsk();
    if (!ask) {
      renderAll();
      return;
    }
    const decision = S.decide(ask, state);
    if (decision.escalate && !playing) {
      pending = { ask: ask, decision: decision, humanChoice: null };
      renderAll(decision);
      return;
    }
    record(ask, decision, decision.escalate ? ask.owner : null);
  }

  function resolveHuman(choice) {
    if (!pending) return;
    record(pending.ask, pending.decision, choice);
  }

  function runStream() {
    playing = true;
    pending = null;
    viewing = null;
    while (currentAsk()) {
      const ask = currentAsk();
      const decision = S.decide(ask, state);
      record(ask, decision, decision.escalate ? ask.owner : null);
    }
    playing = false;
    renderAll();
  }

  document.getElementById('toggle-principles').addEventListener('change', function (ev) {
    state.principlesOn = ev.target.checked;
    renderAll();
  });
  document.getElementById('toggle-goals').addEventListener('change', function (ev) {
    state.goalsOn = ev.target.checked;
    renderAll();
  });
  document.getElementById('toggle-research').addEventListener('change', function (ev) {
    state.researchOn = ev.target.checked;
    renderAll();
  });
  document.getElementById('add-principle').addEventListener('click', function () {
    const id = els.principleBank.value;
    const bank = S.PRINCIPLE_BANK.find(function (p) { return p.id === id; });
    if (!bank) return;
    state.principles.push({ id: bank.id, bankId: bank.id, text: bank.text, tags: bank.tags.slice() });
    renderAll();
  });
  document.getElementById('add-goal').addEventListener('click', function () {
    const id = els.goalBank.value;
    const bank = S.GOAL_BANK.find(function (g) { return g.id === id; });
    if (!bank) return;
    state.goals.push(JSON.parse(JSON.stringify(bank)));
    renderAll();
  });
  document.getElementById('next').addEventListener('click', step);
  document.getElementById('run-stream').addEventListener('click', runStream);
  document.getElementById('flesh').addEventListener('click', function () {
    state = S.fleshOut(state);
    renderAll();
  });
  document.getElementById('load-full').addEventListener('click', function () {
    const on = {
      principlesOn: state.principlesOn,
      goalsOn: state.goalsOn,
      researchOn: state.researchOn,
    };
    state = S.fullState();
    state.principlesOn = on.principlesOn;
    state.goalsOn = on.goalsOn;
    state.researchOn = on.researchOn;
    renderAll();
  });
  document.getElementById('eval').addEventListener('click', function () {
    const result = S.runEval(state);
    els.evalResult.textContent = 'Held-out: decided alone ' + pct(result.autonomy) +
      ', escalated ' + pct(result.escalationRate) +
      ', alone agreement ' + (result.alone ? pct(result.autoAgreementRate) : '—') +
      '. Score ' + result.autoAgreed + '/' + result.total + ' autonomous matches.';
    els.evalList.innerHTML = '';
    result.rows.forEach(function (row) {
      const li = document.createElement('li');
      li.textContent = row.ask.title + ' — ' + (row.decision.escalate ? 'escalate' : 'alone') +
        ', agent ' + optionLabel(row.ask, row.decision.choice) +
        ', owner ' + optionLabel(row.ask, row.ask.owner);
      els.evalList.appendChild(li);
    });
  });
  document.getElementById('reset').addEventListener('click', function () {
    state = S.defaultState();
    asks = S.streamAsks();
    cursor = 0;
    history = [];
    pending = null;
    viewing = null;
    playing = false;
    document.getElementById('toggle-principles').checked = true;
    document.getElementById('toggle-goals').checked = true;
    document.getElementById('toggle-research').checked = true;
    els.evalResult.textContent = 'No eval yet.';
    els.evalList.innerHTML = '';
    renderAll();
    renderAsk(currentAsk(), null, null);
  });

  window.addEventListener('resize', function () { drawChart(); });

  renderAll();
  renderAsk(currentAsk(), null, null);
})();
