(function () {
  const g = window.GraphRag;
  const model = g.build();
  const canvas = document.getElementById('graph');
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const COLORS = {
    'harbor-bell': '#1f6f6a',
    glasshouse: '#9a4d24',
    'chapel-bell': '#6e675e'
  };

  let stepIndex = model.propagated.steps.length - 1;
  let questionId = 'alloy';
  let selectedId = null;
  let hoverId = null;
  let dragId = null;
  let raf = 0;
  let energy = 1;

  const groups = {};
  model.extracted.nodes.forEach(function (node) {
    const label = model.propagated.labels[node.id];
    if (!groups[label]) groups[label] = [];
    groups[label].push(node.id);
  });
  const nodes = model.extracted.nodes.map(function (node) {
    const label = model.propagated.labels[node.id];
    const mates = groups[label];
    const index = mates.indexOf(node.id);
    const column = label === 'glasshouse' ? 0.73 : label === 'chapel-bell' ? 0.5 : 0.28;
    const row = label === 'chapel-bell' ? 0.84 : 0.46;
    const angle = (index / Math.max(mates.length, 1)) * Math.PI * 2 - Math.PI / 2;
    const ring = label === 'chapel-bell' ? 0 : 78;
    return {
      id: node.id,
      name: node.name,
      x: column * 880 + Math.cos(angle) * ring,
      y: row * 520 + Math.sin(angle) * ring * 0.72,
      vx: 0,
      vy: 0
    };
  });

  const nodeById = {};
  nodes.forEach(function (node) { nodeById[node.id] = node; });

  function currentLabels() {
    return model.propagated.steps[stepIndex].labels;
  }

  function colorFor(label) {
    if (COLORS[label]) return COLORS[label];
    let hash = 0;
    for (let i = 0; i < label.length; i++) hash = (hash * 33 + label.charCodeAt(i)) >>> 0;
    return 'hsl(' + (hash % 360) + ' 38% 34%)';
  }

  function homeX(id) {
    const label = model.propagated.labels[id];
    const width = canvas.clientWidth || 880;
    if (label === 'glasshouse') return width * 0.72;
    if (label === 'chapel-bell') return width * 0.5;
    return width * 0.3;
  }

  function homeY(id) {
    const label = model.propagated.labels[id];
    const height = canvas.clientHeight || 520;
    if (label === 'chapel-bell') return height * 0.78;
    return height * 0.48;
  }

  function tick() {
    const width = canvas.clientWidth || 880;
    const height = canvas.clientHeight || 520;
    let heat = 0;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let dist = Math.hypot(dx, dy) || 0.01;
        const force = 2800 / (dist * dist);
        dx /= dist;
        dy /= dist;
        if (a.id !== dragId) { a.vx += dx * force; a.vy += dy * force; }
        if (b.id !== dragId) { b.vx -= dx * force; b.vy -= dy * force; }
      }
    }
    model.extracted.relations.forEach(function (rel) {
      const a = nodeById[rel.from];
      const b = nodeById[rel.to];
      if (!a || !b || a === b) return;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const pull = (dist - 108) * 0.008;
      if (a.id !== dragId) { a.vx += dx / dist * pull; a.vy += dy / dist * pull; }
      if (b.id !== dragId) { b.vx -= dx / dist * pull; b.vy -= dy / dist * pull; }
    });
    nodes.forEach(function (node) {
      if (node.id === dragId) { node.vx = 0; node.vy = 0; return; }
      node.vx += (homeX(node.id) - node.x) * 0.003;
      node.vy += (homeY(node.id) - node.y) * 0.0015;
      node.vx *= 0.78;
      node.vy *= 0.78;
      const speed = Math.hypot(node.vx, node.vy);
      if (speed > 7) { node.vx = node.vx / speed * 7; node.vy = node.vy / speed * 7; }
      node.x = Math.max(36, Math.min(width - 36, node.x + node.vx));
      node.y = Math.max(32, Math.min(height - 36, node.y + node.vy));
      heat += speed;
    });
    energy = heat;
  }

  function activeHops() {
    const question = g.QUESTIONS.filter(function (item) { return item.id === questionId; })[0];
    if (!question || question.kind === 'global') return [];
    return g.pathHops(model.extracted.relations, question.path).filter(Boolean);
  }

  function edgeKey(rel) {
    return rel.from + '|' + rel.label + '|' + rel.to;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(320, Math.round(rect.width));
    const height = Math.max(280, Math.round(rect.height));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    const width = canvas.clientWidth || 880;
    const height = canvas.clientHeight || 520;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(28, 25, 23, 0.045)';
    for (let x = 18; x < width; x += 22) {
      for (let y = 18; y < height; y += 22) ctx.fillRect(x, y, 1.2, 1.2);
    }
    const hops = activeHops();
    const hopKeys = {};
    const hopNodes = {};
    hops.forEach(function (rel) {
      hopKeys[edgeKey(rel)] = true;
      hopNodes[rel.from] = true;
      hopNodes[rel.to] = true;
    });
    const dim = questionId !== 'global' && hops.length > 0;
    const labels = currentLabels();

    model.extracted.relations.forEach(function (rel) {
      const a = nodeById[rel.from];
      const b = nodeById[rel.to];
      if (!a || !b) return;
      const onPath = !!hopKeys[edgeKey(rel)];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = onPath ? '#9a7420' : 'rgba(28, 25, 23, 0.28)';
      ctx.globalAlpha = !dim || onPath ? 1 : 0.18;
      ctx.lineWidth = onPath ? 2.6 : 1.1;
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (onPath) {
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const mx = (a.x + b.x) / 2 + (-(b.y - a.y) / len) * 12;
        const my = (a.y + b.y) / 2 + ((b.x - a.x) / len) * 12;
        ctx.font = '11px "Segoe UI", system-ui, sans-serif';
        const text = rel.label;
        const pad = 4;
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = '#fffdf8';
        roundRect(mx - tw / 2 - pad, my - 8, tw + pad * 2, 16, 4);
        ctx.fill();
        ctx.fillStyle = '#6b4510';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, mx, my);
      }
    });

    nodes.forEach(function (node) {
      const onPath = !!hopNodes[node.id];
      const hot = node.id === selectedId || node.id === hoverId;
      ctx.globalAlpha = !dim || onPath || hot ? 1 : 0.28;
      ctx.beginPath();
      ctx.arc(node.x, node.y, hot ? 13 : 10, 0, Math.PI * 2);
      ctx.fillStyle = colorFor(labels[node.id]);
      ctx.fill();
      if (onPath || hot) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = onPath ? '#c4a15a' : '#1c1917';
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.font = '12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#fffdf8';
      ctx.strokeText(node.name, node.x, node.y + 16);
      ctx.fillStyle = '#1c1917';
      ctx.fillText(node.name, node.x, node.y + 16);
    });
  }

  function loop() {
    tick();
    draw();
    if (energy > 0.35 && !reduce) raf = requestAnimationFrame(loop);
    else raf = 0;
  }

  function wake() {
    if (reduce) {
      for (let i = 0; i < 180; i++) tick();
      draw();
      return;
    }
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function hitNode(x, y) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      if (Math.hypot(node.x - x, node.y - y) <= 16) return node;
    }
    return null;
  }

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', function (event) {
    const pos = pointerPos(event);
    const node = hitNode(pos.x, pos.y);
    if (!node) return;
    dragId = node.id;
    selectedId = node.id;
    canvas.setPointerCapture(event.pointerId);
    renderNode();
    draw();
  });

  canvas.addEventListener('pointermove', function (event) {
    const pos = pointerPos(event);
    if (dragId) {
      const node = nodeById[dragId];
      node.x = pos.x;
      node.y = pos.y;
      node.vx = 0;
      node.vy = 0;
      draw();
      return;
    }
    const node = hitNode(pos.x, pos.y);
    const next = node ? node.id : null;
    if (next !== hoverId) {
      hoverId = next;
      canvas.style.cursor = next ? 'pointer' : 'grab';
      draw();
    }
  });

  function endDrag() {
    if (!dragId) return;
    dragId = null;
    wake();
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  function renderPipeline() {
    const items = [
      [String(g.DOCS.length), 'notes in the archive'],
      [String(model.extracted.nodes.length), 'entities named'],
      [String(model.extracted.relations.length), 'relations extracted'],
      [String(g.communitiesFrom(model.propagated.labels).length), 'communities once labels settle']
    ];
    const list = document.getElementById('pipeline');
    list.replaceChildren();
    items.forEach(function (item) {
      const li = document.createElement('li');
      const strong = document.createElement('b');
      strong.textContent = item[0];
      const span = document.createElement('span');
      span.textContent = item[1];
      li.appendChild(strong);
      li.appendChild(span);
      list.appendChild(li);
    });
  }

  function renderStep() {
    const labels = currentLabels();
    const distinct = new Set(Object.keys(labels).map(function (id) { return labels[id]; })).size;
    const last = stepIndex === model.propagated.steps.length - 1;
    document.getElementById('step-note').textContent = last
      ? 'Labels settled on step ' + stepIndex + '. A node copies the label held by the highest-degree node among itself and its neighbors.'
      : 'Step ' + stepIndex + ' of ' + (model.propagated.steps.length - 1) + '. ' + distinct + ' labels still in play. Each node copies the label of its highest-degree neighbor.';
    document.getElementById('step').disabled = last;
    document.getElementById('rewind').disabled = stepIndex === 0;
  }

  function renderCommunities() {
    const host = document.getElementById('communities');
    const communities = g.communitiesFrom(currentLabels()).slice().sort(function (a, b) {
      return b.members.length - a.members.length;
    });
    host.replaceChildren();
    const settled = stepIndex === model.propagated.steps.length - 1;
    communities.forEach(function (community) {
      const block = document.createElement('div');
      block.className = 'community';
      const title = document.createElement('strong');
      title.textContent = settled ? community.title : community.members.length + ' with one label';
      block.appendChild(title);
      const members = document.createElement('div');
      members.className = 'members';
      community.members.forEach(function (id) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = g.entityById(id).name;
        button.addEventListener('click', function () {
          selectedId = id;
          renderNode();
          draw();
        });
        members.appendChild(button);
      });
      block.appendChild(members);
      if (settled) {
        const p = document.createElement('p');
        p.textContent = g.summarize(community, model.extracted.relations);
        block.appendChild(p);
      }
      host.appendChild(block);
    });
  }

  function renderNode() {
    const card = document.getElementById('node-card');
    card.replaceChildren();
    if (!selectedId) {
      card.textContent = 'Click a node. Its sentences are the ones the rules kept.';
      return;
    }
    const entity = g.entityById(selectedId);
    const title = document.createElement('strong');
    title.textContent = entity.name;
    card.appendChild(title);
    const rels = model.extracted.relations.filter(function (rel) {
      return rel.from === selectedId || rel.to === selectedId;
    });
    if (!rels.length) {
      const p = document.createElement('p');
      p.textContent = 'Named in a note, with no second entity beside it. Nothing to traverse.';
      card.appendChild(p);
      return;
    }
    const list = document.createElement('ul');
    rels.forEach(function (rel) {
      const li = document.createElement('li');
      li.textContent = rel.sentence;
      list.appendChild(li);
    });
    card.appendChild(list);
  }

  function stamp(reached, yes, no) {
    const p = document.createElement('p');
    p.className = 'stamp ' + (reached ? 'yes' : 'no');
    p.textContent = reached ? yes : no;
    return p;
  }

  function renderAnswers() {
    const pack = g.ask(questionId, 2);
    const vector = document.getElementById('vector-body');
    const graph = document.getElementById('graph-body');
    vector.replaceChildren();
    graph.replaceChildren();

    const globalQ = pack.question.kind === 'global';
    vector.appendChild(stamp(
      pack.answer.vector.reached,
      'The top notes cover every hop',
      globalQ ? 'No chunk answers a question about the whole archive' : 'A hop is missing from the top 2'
    ));
    const vText = document.createElement('p');
    vText.className = 'prose';
    vText.textContent = pack.answer.vector.text;
    vector.appendChild(vText);
    if (!pack.search.hits.length) {
      const empty = document.createElement('p');
      empty.className = 'snippet';
      empty.textContent = 'Query words: ' + (pack.search.queryTerms.join(', ') || 'none') + '.';
      vector.appendChild(empty);
    }
    const top = pack.search.hits[0] ? pack.search.hits[0].score : 1;
    pack.search.hits.forEach(function (hit) {
      const block = document.createElement('div');
      block.className = 'hit';
      const title = document.createElement('b');
      title.textContent = hit.title + '  ·  ' + hit.score.toFixed(2);
      block.appendChild(title);
      const bar = document.createElement('div');
      bar.className = 'score';
      const fill = document.createElement('span');
      fill.style.width = Math.max(8, Math.round((hit.score / top) * 100)) + '%';
      bar.appendChild(fill);
      block.appendChild(bar);
      const snip = document.createElement('p');
      snip.className = 'snippet';
      snip.textContent = hit.text;
      block.appendChild(snip);
      vector.appendChild(block);
    });

    graph.appendChild(stamp(
      pack.answer.graph.reached,
      globalQ ? 'Both communities, then the cross link' : 'Every hop is an extracted edge',
      'The chain is not in the graph'
    ));
    if (!globalQ) {
      const list = document.createElement('ol');
      list.className = 'hops';
      pack.answer.graph.hops.forEach(function (hop, index) {
        const li = document.createElement('li');
        const doc = g.DOCS.filter(function (item) { return item.id === hop.docId; })[0];
        li.textContent = 'Hop ' + (index + 1) + ': ' + hop.sentence + ' (' + doc.title + ')';
        list.appendChild(li);
      });
      graph.appendChild(list);
    }
    const gText = document.createElement('p');
    gText.className = 'prose';
    gText.textContent = pack.answer.graph.text;
    graph.appendChild(gText);
    if (globalQ && pack.answer.graph.summaries) {
      pack.answer.graph.summaries.forEach(function (summary) {
        const block = document.createElement('div');
        block.className = 'summary';
        const title = document.createElement('b');
        title.textContent = summary.title;
        const p = document.createElement('p');
        p.textContent = summary.text;
        block.appendChild(title);
        block.appendChild(p);
        graph.appendChild(block);
      });
    }

    const desc = document.getElementById('graph-desc');
    if (globalQ) {
      desc.textContent = 'Global question. Both communities stay lit. The cross link is the Kestrel paying the Lumen Co-op.';
    } else {
      desc.textContent = pack.answer.graph.hops.map(function (hop, index) {
        return 'Hop ' + (index + 1) + ': ' + g.entityById(hop.from).name + ' ' + hop.label + ' ' + g.entityById(hop.to).name;
      }).join('. ');
    }
    draw();
  }

  function renderQuestions() {
    const host = document.getElementById('questions');
    host.replaceChildren();
    const current = g.QUESTIONS.filter(function (item) { return item.id === questionId; })[0];
    document.getElementById('question-text').textContent = current ? current.text : '';
    g.QUESTIONS.forEach(function (question) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = question.label;
      button.setAttribute('aria-pressed', question.id === questionId ? 'true' : 'false');
      button.addEventListener('click', function () {
        questionId = question.id;
        renderQuestions();
        renderAnswers();
        wake();
      });
      host.appendChild(button);
    });
  }

  function renderDocs() {
    const host = document.getElementById('docs');
    host.replaceChildren();
    const edged = {};
    model.extracted.relations.forEach(function (rel) { edged[rel.sentence] = true; });
    g.DOCS.forEach(function (doc) {
      const article = document.createElement('article');
      article.className = 'doc';
      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'doc-head';
      head.setAttribute('aria-expanded', 'false');
      const small = document.createElement('small');
      small.textContent = doc.id;
      const strong = document.createElement('strong');
      strong.textContent = doc.title;
      head.appendChild(small);
      head.appendChild(document.createTextNode(' '));
      head.appendChild(strong);
      const body = document.createElement('p');
      body.className = 'doc-body';
      body.hidden = true;
      doc.text.split(/(?<=[.?!])\s+/).forEach(function (sentence, index) {
        if (index) body.appendChild(document.createTextNode(' '));
        if (edged[sentence]) {
          const mark = document.createElement('mark');
          mark.textContent = sentence;
          body.appendChild(mark);
        } else body.appendChild(document.createTextNode(sentence));
      });
      head.addEventListener('click', function () {
        body.hidden = !body.hidden;
        head.setAttribute('aria-expanded', body.hidden ? 'false' : 'true');
      });
      article.appendChild(head);
      article.appendChild(body);
      host.appendChild(article);
    });
  }

  document.getElementById('rewind').addEventListener('click', function () {
    stepIndex = 0;
    renderStep();
    renderCommunities();
    draw();
  });

  document.getElementById('step').addEventListener('click', function () {
    if (stepIndex < model.propagated.steps.length - 1) stepIndex += 1;
    renderStep();
    renderCommunities();
    draw();
  });

  window.addEventListener('resize', function () { resize(); wake(); });
  renderPipeline();
  renderStep();
  renderCommunities();
  renderNode();
  renderQuestions();
  renderDocs();
  renderAnswers();
  resize();
  wake();
})();
