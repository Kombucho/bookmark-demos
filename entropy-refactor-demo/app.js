(function () {
  const model = window.EntropyRefactor;
  const svg = document.getElementById('graph');
  const scoreEl = document.getElementById('score');
  const scoreRead = document.getElementById('score-read');
  const costEl = document.getElementById('cost');
  const costRead = document.getElementById('cost-read');
  const conceptsEl = document.getElementById('concepts');
  const stageEl = document.getElementById('stage');
  const checksEl = document.getElementById('checks');
  const optionsEl = document.getElementById('options');
  const deletionEl = document.getElementById('deletion');
  const guardsEl = document.getElementById('guards');
  const guardsEmpty = document.getElementById('guards-empty');
  const filesEl = document.getElementById('files');
  const logEl = document.getElementById('log');
  const logEmpty = document.getElementById('log-empty');
  const stepBtn = document.getElementById('step');
  const playBtn = document.getElementById('play');
  const resetBtn = document.getElementById('reset');
  const regressBtn = document.getElementById('regress');

  const ORDER = ['scan', 'find', 'analyse', 'propose', 'baseline', 'migrate', 'delete', 'verify', 'guard'];
  const WAIT = { scan: 240, find: 420, analyse: 380, propose: 560, baseline: 280, migrate: 640, delete: 480, verify: 280, guard: 360 };
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let graph = model.create();
  let concept = 'currency-format';
  let selected = null;
  let stage = 'idle';
  let hot = [];
  let callers = [];
  let dying = [];
  let travel = [];
  let options = [];
  let checkItems = [];
  let flashGuard = null;
  let busy = false;
  let playing = false;
  let runId = 0;

  function svgEl(name, attrs) {
    const node = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(function (key) {
      if (attrs[key] != null) node.setAttribute(key, String(attrs[key]));
    });
    return node;
  }

  function delay(ms) {
    if (reduce) return Promise.resolve();
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function kindOf(node) {
    if (node.cross) return 'cross-layer';
    if (node.cycleCut) return 'cycle bridge';
    if (node.shallow) return 'wrapper';
    if (node.kind === 'duplicate') return 'duplicate';
    if (node.kind === 'config') return 'config copy';
    if (node.kind === 'canonical' || node.kind === 'deep') return 'deep';
    return 'screen';
  }

  function status(text) {
    stageEl.textContent = text;
  }

  function checksLine(list) {
    const bad = list.filter(function (item) { return !item.ok; });
    if (!bad.length) return 'Checks hold: ' + list.map(function (item) { return item.name; }).join('; ') + '.';
    return 'A check failed: ' + bad.map(function (item) { return item.name; }).join('; ') + '.';
  }

  function setBusy(next) {
    busy = next;
    stepBtn.disabled = next;
    resetBtn.disabled = false;
    regressBtn.disabled = next;
  }

  function renderScores() {
    const score = model.entropy(graph);
    const files = model.changeSet(graph, concept);
    scoreEl.textContent = String(score.score);
    scoreRead.textContent = score.extra + ' extra implementations · ' + score.cycles + ' cycles · ' + score.shallow + ' shallow wrappers · ' + score.cross + ' cross-layer reach. The score is 3 per extra, 5 per cycle, 2 per wrapper, and 4 per cross-layer reach.';
    costEl.textContent = String(files.length);
    costRead.textContent = model.conceptLabel(concept) + (files.length === 1 ? ' is written in 1 file: ' : ' is written in ' + files.length + ' files: ') + (files.map(function (file) { return file.id; }).join(', ') || 'nowhere') + '.';
    conceptsEl.querySelectorAll('button').forEach(function (button) {
      button.setAttribute('aria-pressed', button.dataset.concept === concept ? 'true' : 'false');
    });
  }

  function renderLoop() {
    const index = ORDER.indexOf(stage);
    document.querySelectorAll('#loop li').forEach(function (item) {
      const at = ORDER.indexOf(item.dataset.stage);
      item.classList.toggle('is-on', index >= 0 && at <= index);
    });
  }

  function renderChecks() {
    checksEl.hidden = !checkItems.length;
    checksEl.replaceChildren();
    checkItems.forEach(function (item) {
      const li = document.createElement('li');
      li.className = item.ok ? 'is-ok' : 'is-bad';
      li.textContent = (item.ok ? 'Pass. ' : 'Fail. ') + item.name;
      checksEl.append(li);
    });
  }

  function renderOptions() {
    optionsEl.replaceChildren();
    if (!options.length) {
      optionsEl.append(document.createTextNode('Three cards appear when a round reaches Propose. The lowest complexity is the one that lands.'));
      return;
    }
    options.forEach(function (option) {
      const card = document.createElement('article');
      card.className = 'option' + (option.picked ? ' is-picked' : '');
      const title = document.createElement('h3');
      title.textContent = option.title + (option.picked ? ' · lowest' : '');
      const complexity = document.createElement('p');
      complexity.className = 'complexity';
      complexity.textContent = 'Complexity ' + option.complexity;
      const detail = document.createElement('p');
      detail.textContent = option.detail;
      card.append(title, complexity, detail);
      optionsEl.append(card);
    });
  }

  function renderDeletion() {
    deletionEl.className = 'panel';
    if (!selected) {
      deletionEl.textContent = 'Click a wrapper or a deep module. If the layer only forwards, complexity vanishes. If it hides real behavior, that behavior spreads to the callers.';
      return;
    }
    const result = model.deletionTest(graph, selected);
    deletionEl.replaceChildren();
    if (!result) {
      deletionEl.textContent = 'That file is already gone.';
      return;
    }
    deletionEl.classList.add(result.verdict === 'vanishes' ? 'is-vanishes' : 'is-spreads');
    const title = document.createElement('strong');
    title.textContent = result.title;
    const body = document.createElement('p');
    body.textContent = result.detail;
    const who = document.createElement('p');
    who.textContent = result.callers.length ? 'Callers: ' + result.callers.join(', ') + '.' : 'No live callers.';
    deletionEl.append(title, body, who);
  }

  function renderGuards() {
    guardsEl.replaceChildren();
    guardsEmpty.hidden = graph.guards.length > 0;
    graph.guards.forEach(function (guard) {
      const li = document.createElement('li');
      li.id = 'guard-' + guard.id;
      li.textContent = guard.text;
      if (guard.id === flashGuard) li.classList.add('is-hit');
      guardsEl.append(li);
    });
    if (flashGuard) {
      const hit = document.getElementById('guard-' + flashGuard);
      if (hit && hit.scrollIntoView) hit.scrollIntoView({ block: 'nearest' });
    }
  }

  function renderFiles() {
    filesEl.replaceChildren();
    graph.nodes.filter(function (node) { return node.alive; }).forEach(function (node) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'file';
      button.setAttribute('aria-pressed', node.id === selected ? 'true' : 'false');
      const name = document.createElement('span');
      name.textContent = node.id;
      const kind = document.createElement('small');
      kind.textContent = kindOf(node);
      button.append(name, kind);
      button.addEventListener('click', function () { select(node.id); });
      filesEl.append(button);
    });
  }

  function renderLog() {
    logEl.replaceChildren();
    logEmpty.hidden = graph.log.length > 0;
    graph.log.forEach(function (entry) {
      const li = document.createElement('li');
      li.textContent = 'Round ' + entry.round + '. ' + entry.finding + ' Picked “' + entry.picked + '” at complexity ' + entry.complexity + '.' + (entry.removed.length ? ' Deleted ' + entry.removed.join(', ') + '.' : '') + (entry.guard ? ' Guard: ' + entry.guard : '');
      logEl.append(li);
    });
  }

  function renderGraph() {
    const laid = model.layout(graph);
    const score = model.entropy(graph);
    const conceptIds = new Set(model.changeSet(graph, concept).map(function (node) { return node.id; }));
    const pos = new Map(laid.nodes.map(function (node) { return [node.id, node]; }));
    svg.setAttribute('viewBox', '0 0 ' + laid.width + ' ' + laid.height);
    svg.setAttribute('width', laid.width);
    svg.setAttribute('height', laid.height);
    svg.replaceChildren();
    laid.layers.forEach(function (layer) {
      const label = svgEl('text', { x: layer.x, y: 22, class: 'layer-label' });
      label.textContent = layer.label;
      svg.append(label);
    });
    laid.edges.forEach(function (edge) {
      const from = pos.get(edge.from);
      const to = pos.get(edge.to);
      if (!from || !to) return;
      const cycle = score.cycleNodes.indexOf(edge.from) !== -1 && score.cycleNodes.indexOf(edge.to) !== -1;
      svg.append(svgEl('path', {
        d: model.edgePath(from, to),
        class: cycle ? 'edge is-cycle' : 'edge',
      }));
    });
    laid.nodes.forEach(function (node) {
      const group = svgEl('g', {
        class: 'node kind-' + node.kind
          + (hot.indexOf(node.id) !== -1 ? ' is-hot' : '')
          + (callers.indexOf(node.id) !== -1 ? ' is-caller' : '')
          + (conceptIds.has(node.id) ? ' is-concept' : '')
          + (dying.indexOf(node.id) !== -1 ? ' is-dying' : ''),
        tabindex: '0',
        role: 'button',
        'aria-label': node.id + '. ' + kindOf(graph.nodes.find(function (item) { return item.id === node.id; }) || node),
      });
      group.append(svgEl('rect', { x: node.x, y: node.y, width: node.w, height: node.h, rx: 6 }));
      const title = svgEl('text', { x: node.x + 8, y: node.y + 20 });
      title.textContent = node.title;
      const file = svgEl('text', { x: node.x + 8, y: node.y + 36, class: 'file-name' });
      file.textContent = node.id.split('/').pop();
      group.append(title, file);
      group.addEventListener('click', function () { select(node.id); });
      group.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select(node.id);
        }
      });
      svg.append(group);
    });
    if (!reduce) {
      travel.forEach(function (hop) {
        const from = pos.get(hop.from);
        const to = pos.get(hop.to);
        if (!from || !to) return;
        const path = model.edgePath(from, to);
        const dot = svgEl('circle', { r: 4, class: 'travel' });
        const motion = svgEl('animateMotion', { dur: '0.6s', repeatCount: '1', path: path, fill: 'freeze' });
        dot.append(motion);
        svg.append(dot);
      });
    }
  }

  function render() {
    renderScores();
    renderLoop();
    renderChecks();
    renderOptions();
    renderDeletion();
    renderGuards();
    renderFiles();
    renderLog();
    renderGraph();
  }

  function select(id) {
    selected = id;
    renderDeletion();
    renderFiles();
    renderGraph();
  }

  function finishPlay() {
    playing = false;
    playBtn.setAttribute('aria-pressed', 'false');
    playBtn.textContent = 'Autoplay';
  }

  async function playRound() {
    if (busy) return;
    const plan = model.planRound(graph);
    if (!plan) {
      status('Nothing left that this loop can remove safely.');
      stage = 'idle';
      finishPlay();
      renderLoop();
      return;
    }
    const mine = ++runId;
    setBusy(true);
    if (reduce) {
      graph = plan.next;
      options = plan.options;
      checkItems = plan.after;
      stage = 'guard';
      hot = [];
      callers = [];
      dying = [];
      travel = [];
      flashGuard = plan.guard ? plan.guard.id : null;
      status('Round ' + graph.round + '. ' + plan.finding.title + ' Picked “' + plan.picked.title + '”. ' + (plan.guard ? plan.guard.text : ''));
      render();
      setBusy(false);
      if (playing && mine === runId) playRound();
      return;
    }
    const frames = [
      function () {
        stage = 'scan';
        hot = [];
        callers = [];
        travel = [];
        dying = [];
        checkItems = [];
        status('Scan ' + graph.nodes.filter(function (node) { return node.alive; }).length + ' live files. Entropy is ' + plan.scoreBefore + '.');
      },
      function () {
        stage = 'find';
        hot = plan.finding.nodeIds.slice();
        status(plan.finding.title + '. ' + plan.finding.detail);
      },
      function () {
        stage = 'analyse';
        callers = plan.finding.callerIds.slice();
        status(callers.length ? 'Callers: ' + callers.join(', ') + '.' : 'No outside caller. The copies point at each other, or the rule is inlined.');
      },
      function () {
        stage = 'propose';
        options = plan.options;
        status('Three refactors. Lowest complexity is ' + plan.picked.complexity + ': ' + plan.picked.title + '.');
      },
      function () {
        stage = 'baseline';
        checkItems = plan.before;
        status(checksLine(plan.before));
      },
      function () {
        stage = 'migrate';
        const seen = [];
        travel = [];
        if (plan.target) {
          plan.removed.concat(plan.finding.callerIds).forEach(function (id) {
            if (id !== plan.target && seen.indexOf(id) === -1) {
              seen.push(id);
              travel.push({ from: id, to: plan.target });
            }
          });
        }
        status(plan.picked.detail);
      },
      function () {
        stage = 'delete';
        travel = [];
        dying = plan.removed.slice();
        status(plan.removed.length ? 'Delete ' + plan.removed.join(', ') + '.' : 'Drop the extra edges.');
      },
      function () {
        graph = plan.next;
        stage = 'verify';
        dying = [];
        hot = [];
        callers = [];
        checkItems = plan.after;
        status(checksLine(plan.after) + ' Entropy is now ' + plan.scoreAfter + '.');
      },
      function () {
        stage = 'guard';
        flashGuard = plan.guard ? plan.guard.id : null;
        status(plan.guard ? plan.guard.text : 'No new rule on this round.');
      },
    ];
    for (let i = 0; i < frames.length; i++) {
      if (mine !== runId) {
        setBusy(false);
        return;
      }
      frames[i]();
      render();
      await delay(WAIT[ORDER[i]]);
    }
    if (mine !== runId) {
      setBusy(false);
      return;
    }
    setBusy(false);
    if (playing) playRound();
  }

  model.CONCEPTS.forEach(function (item) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.concept = item.id;
    button.textContent = item.label;
    button.addEventListener('click', function () {
      concept = item.id;
      renderScores();
      renderGraph();
    });
    conceptsEl.append(button);
  });

  stepBtn.addEventListener('click', function () { playRound(); });
  playBtn.addEventListener('click', function () {
    playing = !playing;
    playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    playBtn.textContent = playing ? 'Pause' : 'Autoplay';
    if (playing) playRound();
  });
  resetBtn.addEventListener('click', function () {
    runId += 1;
    graph = model.create();
    selected = null;
    stage = 'idle';
    hot = [];
    callers = [];
    dying = [];
    travel = [];
    options = [];
    checkItems = [];
    flashGuard = null;
    concept = 'currency-format';
    finishPlay();
    setBusy(false);
    status('Back to the planted graph. Entropy is ' + model.entropy(graph).score + '.');
    render();
  });
  regressBtn.addEventListener('click', function () {
    if (busy) return;
    const result = model.regress(graph);
    if (result.blocked) {
      flashGuard = result.guard.id;
      status('CI blocked utils/formatDateCopy.ts. ' + result.guard.text);
      renderGuards();
      return;
    }
    graph = result.graph;
    flashGuard = null;
    status(result.already ? 'That duplicate is already in the graph.' : 'utils/formatDateCopy.ts landed. Date format has no CI rule yet, so the copy stays and entropy goes up.');
    render();
  });

  status('Step runs one round. Autoplay keeps going until the score is zero.');
  render();
})();
