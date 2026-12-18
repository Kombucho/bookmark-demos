(function () {
  if (typeof document === 'undefined') return;
  const Style = window.StyleConstraint;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const rulesEl = document.getElementById('rules');
  const card = document.getElementById('card');
  const detector = document.getElementById('detector');
  const breaksEl = document.getElementById('breaks');
  const enforceBtn = document.getElementById('enforce');
  const exceptBtn = document.getElementById('except');
  const stepBtn = document.getElementById('step');
  const runBtn = document.getElementById('run');
  const restBtn = document.getElementById('rest');
  const resetBtn = document.getElementById('reset');
  const form = document.getElementById('inject');
  const kindInput = document.getElementById('kind');
  const textInput = document.getElementById('custom-text');
  const countEl = document.getElementById('custom-count');
  const pips = document.getElementById('pips');
  const logEl = document.getElementById('log');

  let toggles = Style.defaultToggles();
  let session = Style.startSession(Style.yearDeck());
  let running = false;
  let resume = false;
  let timer = null;

  function stop() {
    running = false;
    if (timer) clearTimeout(timer);
    timer = null;
    runBtn.textContent = 'Run year';
    runBtn.setAttribute('aria-pressed', 'false');
  }

  function renderRules() {
    rulesEl.replaceChildren();
    Style.RULES.forEach(function (rule) {
      const label = document.createElement('label');
      label.className = 'rule' + (rule.bland ? ' bland' : '');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!toggles[rule.id];
      input.addEventListener('change', function () {
        toggles[rule.id] = input.checked;
        render();
      });
      const title = document.createElement('strong');
      title.append(input, document.createTextNode(rule.title));
      const text = document.createElement('span');
      text.className = 'text';
      text.textContent = rule.text;
      label.append(title, text);
      const extra = document.createElement('span');
      if (rule.bland) {
        extra.className = 'zero';
        extra.textContent = 'Collapses 0 decisions.';
      } else {
        extra.className = 'opposite';
        extra.textContent = 'Opposite: ' + rule.opposite;
      }
      label.append(extra);
      rulesEl.appendChild(label);
    });
  }

  function fillMarked(el, text, spans) {
    el.replaceChildren();
    let cursor = 0;
    spans.forEach(function (span) {
      const start = Math.max(span.start, cursor);
      if (start > cursor) el.append(document.createTextNode(text.slice(cursor, start)));
      if (span.end > start) {
        const mark = document.createElement('mark');
        const rule = Style.ruleById(span.rule);
        mark.title = rule ? rule.title : span.rule;
        mark.textContent = text.slice(start, span.end);
        el.append(mark);
        cursor = span.end;
      }
    });
    if (cursor < text.length) el.append(document.createTextNode(text.slice(cursor)));
  }

  function renderMeters() {
    const view = Style.preview(session.deck, toggles);
    const score = Style.disagreeability(toggles);
    const stats = Style.counts(session);
    document.getElementById('m-collapsed').textContent = view.collapsed + ' / ' + view.total;
    document.getElementById('m-forks').textContent = String(view.forks);
    document.getElementById('m-consist').textContent = stats.consistency == null
      ? '—'
      : Math.round(stats.consistency * 100) + '%';
    document.getElementById('m-drift').textContent = stats.processed
      ? 'Drift ' + stats.drift + ' · exceptions ' + stats.exceptions + ' · enforced ' + stats.enforced
      : 'Drift is counted when you step past a break.';
    document.getElementById('m-disagree').textContent = Math.round(score.score * 100) + '%';
    const active = score.active || 1;
    document.getElementById('bar-sharp').style.width = (score.sharp / active * 100) + '%';
    document.getElementById('bar-bland').style.width = (score.bland / active * 100) + '%';
    const bar = document.getElementById('bar');
    bar.setAttribute('aria-label',
      score.active
        ? Math.round(score.score * 100) + ' percent of the lines that are on could be disagreed with'
        : 'No lines are on');
    const note = document.getElementById('meter-note');
    if (!score.active) {
      note.textContent = 'Nothing is switched on. Every fork is still yours.';
    } else if (score.bland) {
      note.textContent = 'Bland lines are on. Disagreeability falls. The collapse count does not move.';
    } else if (view.forks === 0) {
      note.textContent = 'Every decision in the year has one fork left.';
    } else {
      note.textContent = view.collapsed + ' decisions have a single legal fork. ' + view.forks + ' forks are still open. ' + view.breaks + ' drafts break a rule that is on.';
    }
  }

  function renderPips() {
    pips.replaceChildren();
    session.deck.forEach(function (item, index) {
      const li = document.createElement('li');
      if (index === session.index) li.className = 'now';
      else if (index < session.log.length) li.className = session.log[index].outcome;
      li.title = item.month + ' · ' + item.title;
      pips.appendChild(li);
    });
  }

  function renderLog() {
    logEl.replaceChildren();
    if (!session.log.length) {
      const li = document.createElement('li');
      li.textContent = 'Nothing resolved yet.';
      logEl.appendChild(li);
      return;
    }
    session.log.forEach(function (entry) {
      const li = document.createElement('li');
      li.className = entry.outcome;
      const names = entry.breaks.map(function (id) {
        const rule = Style.ruleById(id);
        return rule ? rule.title : id;
      });
      let words = entry.month + ' · ' + entry.title + ' · ' + entry.outcome;
      if (names.length) words += ' · ' + names.join(', ');
      li.textContent = words;
      logEl.appendChild(li);
    });
  }

  function renderCard() {
    const item = session.deck[session.index];
    document.getElementById('progress').textContent = item
      ? (session.index + 1) + ' of ' + session.deck.length
      : 'Year complete';
    card.replaceChildren();
    if (!item) {
      detector.hidden = true;
      const h = document.createElement('h3');
      h.textContent = 'End of the year';
      const p = document.createElement('p');
      const stats = Style.counts(session);
      p.textContent = stats.processed + ' drafts. ' +
        stats.enforced + ' enforced, ' +
        stats.exceptions + ' exceptions, ' +
        stats.drift + ' left as drift.';
      card.append(h, p);
      return;
    }
    const view = Style.classify(item, toggles);
    const kicker = document.createElement('p');
    kicker.className = 'kicker';
    kicker.textContent = item.month + ' · ' + item.kind;
    const title = document.createElement('h3');
    title.textContent = item.title;
    const detail = document.createElement('p');
    detail.textContent = item.detail;
    const forksH = document.createElement('h3');
    forksH.textContent = 'Forks';
    const list = document.createElement('ul');
    list.className = 'forks';
    item.options.forEach(function (option) {
      const kept = view.survivors.some(function (survivor) { return survivor.id === option.id; });
      const li = document.createElement('li');
      li.className = kept ? 'kept' : 'out';
      const text = document.createElement('span');
      text.textContent = option.text;
      if (!kept) text.className = 'struck';
      li.appendChild(text);
      const why = document.createElement('small');
      if (!kept) {
        const names = option.breaks.filter(function (id) { return toggles[id]; }).map(function (id) {
          return Style.ruleById(id).title;
        });
        why.textContent = names.length ? 'Breaks ' + names.join(', ') : '';
      } else if (view.collapsed) {
        why.textContent = 'Kept';
      } else {
        why.textContent = 'Still open';
      }
      li.appendChild(why);
      list.appendChild(li);
    });
    const note = document.createElement('p');
    if (view.collapsed && view.broken.length) {
      note.textContent = 'The decision is collapsed, and the draft that arrived does not follow it.';
    } else if (view.collapsed) {
      note.textContent = 'Collapsed. One fork left, so you do not decide this.';
    } else {
      note.textContent = 'These forks are still open. The manifesto does not choose.';
    }
    const draftH = document.createElement('h3');
    draftH.textContent = 'Draft that arrived';
    const artifact = document.createElement('p');
    artifact.className = 'artifact';
    fillMarked(artifact, item.incoming, Style.violationSpans(item.incoming, view.broken, item.kind));
    card.append(kicker, title, detail, forksH, list, note, draftH, artifact);

    detector.hidden = false;
    detector.classList.toggle('quiet', !view.broken.length);
    breaksEl.replaceChildren();
    if (!view.broken.length) {
      const li = document.createElement('li');
      li.textContent = 'This draft follows the rules that are on.';
      breaksEl.appendChild(li);
      enforceBtn.disabled = true;
      exceptBtn.disabled = true;
      enforceBtn.textContent = 'Enforce rule';
      return;
    }
    view.broken.forEach(function (id) {
      const rule = Style.ruleById(id);
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = rule.title + '. ';
      li.append(strong, document.createTextNode(rule.text + ' Opposite: ' + rule.opposite));
      breaksEl.appendChild(li);
    });
    enforceBtn.disabled = false;
    exceptBtn.disabled = false;
    enforceBtn.textContent = view.broken.length > 1 ? 'Enforce rules' : 'Enforce rule';
  }

  function render() {
    renderMeters();
    renderPips();
    renderCard();
    renderLog();
  }

  function choose(action) {
    const result = Style.resolve(session, action, toggles);
    if (!result.ok) {
      stop();
      resume = false;
      render();
      return;
    }
    render();
    if (resume) {
      resume = false;
      runYear();
    }
  }

  function runYear() {
    if (running) {
      resume = false;
      stop();
      return;
    }
    running = true;
    runBtn.textContent = 'Pause';
    runBtn.setAttribute('aria-pressed', 'true');
    function tick() {
      if (!running) return;
      const item = session.deck[session.index];
      if (!item) {
        stop();
        render();
        return;
      }
      const view = Style.classify(item, toggles);
      if (view.broken.length) {
        resume = true;
        stop();
        render();
        return;
      }
      Style.resolve(session, 'step', toggles);
      if (reduce) {
        tick();
        return;
      }
      render();
      if (!running) return;
      timer = setTimeout(tick, 220);
    }
    tick();
    if (reduce) render();
  }

  stepBtn.addEventListener('click', function () {
    if (running) {
      stop();
      resume = false;
    }
    choose('step');
  });
  enforceBtn.addEventListener('click', function () { choose('enforce'); });
  exceptBtn.addEventListener('click', function () { choose('exception'); });
  runBtn.addEventListener('click', runYear);
  restBtn.addEventListener('click', function () {
    resume = false;
    stop();
    Style.finish(session, toggles);
    render();
  });
  resetBtn.addEventListener('click', function () {
    resume = false;
    stop();
    session = Style.startSession(Style.yearDeck());
    render();
  });
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const item = Style.inject(session, textInput.value, kindInput.value);
    if (!item) return;
    textInput.value = '';
    countEl.textContent = '';
    resume = false;
    stop();
    render();
  });
  document.getElementById('long').addEventListener('click', function () {
    textInput.value = Style.longDraft();
    kindInput.value = 'essay';
    countEl.textContent = Style.wordsOf(textInput.value) + ' words. Over 500 breaks the essay rule.';
  });
  textInput.addEventListener('input', function () {
    const n = Style.wordsOf(textInput.value);
    countEl.textContent = n ? n + (n === 1 ? ' word' : ' words') : '';
  });

  renderRules();
  render();
})();
