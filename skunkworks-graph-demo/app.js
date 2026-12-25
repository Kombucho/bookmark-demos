(function () {
  if (typeof document === 'undefined') return;
  const G = window.SkunkworksGraph;
  const canvas = document.getElementById('graph');
  const ctx = canvas.getContext('2d');
  const curve = document.getElementById('curve');
  const cctx = curve.getContext('2d');

  let state = G.createState();

  const TYPE_COLOR = {
    claim: '#fbbf24',
    method: '#c4b5fd',
    benchmark: '#7dd3fc',
    discover: '#86efac',
  };
  const STATUS_RING = {
    VERIFIED: '#86efac',
    UNREPLICATED: '#fbbf24',
    UNSUPPORTED: '#9ca3af',
    DISPUTED: '#fb7185',
  };
  const EDGE_COLOR = {
    replicates: '#86efac',
    refutes: '#fb7185',
    'builds-on': '#c4b5fd',
    benchmarks: '#7dd3fc',
  };

  function pressed(selector, attr, value) {
    document.querySelectorAll(selector).forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute(attr) === value ? 'true' : 'false');
    });
  }

  function nodePos(node) {
    const pad = 56;
    return {
      x: pad + node.x * (canvas.width - pad * 2),
      y: pad + node.y * (canvas.height - pad * 2),
    };
  }

  function drawGraph() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#08080c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const visible = {};
    G.visibleNodes(state).forEach(function (n) { visible[n.id] = n; });

    state.edges.forEach(function (edge) {
      if (edge.loop) {
        const node = visible[edge.to] || visible[edge.from];
        if (!node) return;
        const p = nodePos(node);
        ctx.beginPath();
        ctx.strokeStyle = EDGE_COLOR[edge.kind] || '#666';
        ctx.lineWidth = 2;
        ctx.arc(p.x + 22, p.y - 22, 16, 0.2, Math.PI * 1.6);
        ctx.stroke();
        return;
      }
      const a = visible[edge.from];
      const b = visible[edge.to];
      if (!a || !b) return;
      const pa = nodePos(a);
      const pb = nodePos(b);
      ctx.beginPath();
      ctx.strokeStyle = EDGE_COLOR[edge.kind] || '#555';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.6;
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x);
      const hx = pb.x - Math.cos(ang) * 22;
      const hy = pb.y - Math.sin(ang) * 22;
      ctx.beginPath();
      ctx.fillStyle = EDGE_COLOR[edge.kind] || '#555';
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - Math.cos(ang - 0.4) * 8, hy - Math.sin(ang - 0.4) * 8);
      ctx.lineTo(hx - Math.cos(ang + 0.4) * 8, hy - Math.sin(ang + 0.4) * 8);
      ctx.fill();
    });

    state.nodes.forEach(function (node) {
      const on = !!visible[node.id];
      const p = nodePos(node);
      ctx.beginPath();
      ctx.fillStyle = on ? TYPE_COLOR[node.type] : '#2a2a32';
      ctx.globalAlpha = on ? 1 : 0.35;
      ctx.arc(p.x, p.y, node.id === state.selectedId ? 18 : 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = node.id === state.selectedId ? 3 : 2;
      ctx.strokeStyle = STATUS_RING[node.status];
      ctx.stroke();
      ctx.globalAlpha = on ? 1 : 0.4;
      const label = node.short || node.title;
      ctx.font = '12px Segoe UI, system-ui, sans-serif';
      ctx.textAlign = 'center';
      const tw = ctx.measureText(label).width;
      const above = node.y > 0.62;
      const ly = above ? p.y - 26 : p.y + 32;
      ctx.fillStyle = 'rgba(8, 8, 12, 0.88)';
      ctx.fillRect(p.x - tw / 2 - 5, ly - 12, tw + 10, 16);
      ctx.fillStyle = '#ececf1';
      ctx.fillText(label, p.x, ly);
      ctx.globalAlpha = 1;
    });
  }

  function hitNode(evt) {
    const rect = canvas.getBoundingClientRect();
    const x = (evt.clientX - rect.left) * (canvas.width / rect.width);
    const y = (evt.clientY - rect.top) * (canvas.height / rect.height);
    let best = null;
    let bestD = 28;
    G.visibleNodes(state).forEach(function (node) {
      const p = nodePos(node);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    });
    return best;
  }

  function fillList(el, items, empty) {
    el.innerHTML = '';
    if (!items.length) {
      const li = document.createElement('li');
      li.textContent = empty;
      el.appendChild(li);
      return;
    }
    items.forEach(function (text) {
      const li = document.createElement('li');
      li.textContent = text;
      el.appendChild(li);
    });
  }

  function renderInspect() {
    const node = G.nodeById(state, state.selectedId);
    const title = document.getElementById('inspect-title');
    const body = document.getElementById('inspect-body');
    const kicker = document.getElementById('inspect-kicker');
    const badge = document.getElementById('inspect-status');
    if (!node) {
      title.textContent = 'Select a node';
      body.textContent = 'Click a node.';
      return;
    }
    kicker.textContent = node.type + ' · ' + node.author + ' · ' + node.date;
    title.textContent = node.title;
    badge.textContent = node.status;
    badge.className = 'badge ' + node.status;
    body.textContent = node.summary;
    fillList(
      document.getElementById('inspect-runs'),
      node.runs.map(function (r) { return r.title + ' · ' + r.metric + ' · ' + r.status; }),
      'No runs logged.'
    );
    const edges = G.edgesFor(state, node.id);
    const edgeLines = [];
    edges.outgoing.forEach(function (e) {
      const other = G.nodeById(state, e.to);
      edgeLines.push('out · ' + e.kind + ' → ' + (other ? other.title : e.to));
    });
    edges.incoming.forEach(function (e) {
      const other = G.nodeById(state, e.from);
      edgeLines.push('in · ' + e.kind + ' ← ' + (other ? other.title : e.from));
    });
    state.edges.filter(function (e) { return e.loop && (e.to === node.id || e.from === node.id); }).forEach(function (e) {
      edgeLines.push('audit · ' + e.kind);
    });
    fillList(document.getElementById('inspect-edges'), edgeLines, 'No edges.');
    fillList(document.getElementById('inspect-anti'), node.antiGaming, 'No criteria listed.');
  }

  function renderAuditLog() {
    const rows = state.auditLog.filter(function (row) { return row.nodeId === state.selectedId; });
    fillList(
      document.getElementById('audit-log'),
      rows.map(function (row) {
        return 'Simulated · ' + row.verdict + ' · ' + row.status + ' · ' + row.note;
      }),
      'No simulated audits on this node yet.'
    );
  }

  function drawCurve() {
    const pic = G.picture(state);
    const minutes = pic.speedrun.minutes;
    document.getElementById('m-time').textContent = minutes.toFixed(minutes >= 10 ? 1 : 3) + ' min';
    document.getElementById('m-speedup').textContent = (45.0 / minutes).toFixed(1) + '×';

    cctx.clearRect(0, 0, curve.width, curve.height);
    cctx.fillStyle = '#08080c';
    cctx.fillRect(0, 0, curve.width, curve.height);
    const pad = 28;
    const w = curve.width - pad * 2;
    const h = curve.height - pad * 2;
    const maxM = 45;
    const minM = 0.665;
    function yOf(m) {
      const t = (Math.log(m) - Math.log(minM)) / (Math.log(maxM) - Math.log(minM));
      return pad + (1 - t) * h;
    }
    cctx.strokeStyle = '#2a2a32';
    cctx.beginPath();
    cctx.moveTo(pad, pad);
    cctx.lineTo(pad, pad + h);
    cctx.lineTo(pad + w, pad + h);
    cctx.stroke();

    const pts = [{ x: pad, y: yOf(45), on: true, label: '45.0' }];
    let running = 45;
    G.CONTRIBUTIONS.forEach(function (c, i) {
      if (state.contributions[c.id]) running *= G.FACTORS[c.id];
      const allOn = G.CONTRIBUTIONS.every(function (item) { return state.contributions[item.id]; });
      const m = allOn && i === G.CONTRIBUTIONS.length - 1 ? 0.665 : running;
      pts.push({
        x: pad + ((i + 1) / G.CONTRIBUTIONS.length) * w,
        y: yOf(Math.max(minM, m)),
        on: !!state.contributions[c.id],
        label: c.name,
      });
    });

    cctx.beginPath();
    cctx.strokeStyle = '#c4b5fd';
    cctx.lineWidth = 2;
    pts.forEach(function (p, i) {
      if (i === 0) cctx.moveTo(p.x, p.y);
      else cctx.lineTo(p.x, p.y);
    });
    cctx.stroke();
    pts.forEach(function (p) {
      cctx.beginPath();
      cctx.fillStyle = p.on ? '#86efac' : '#4b4b58';
      cctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      cctx.fill();
    });
    cctx.fillStyle = '#9a9aa6';
    cctx.font = '11px Segoe UI, system-ui, sans-serif';
    cctx.textAlign = 'left';
    cctx.fillText('45.0 min', pad, pad - 8);
    cctx.textAlign = 'right';
    cctx.fillText(minutes.toFixed(3) + ' min', pad + w, pad + h + 16);
  }

  function renderContribs() {
    const box = document.getElementById('contribs');
    if (!box.childElementCount) {
      G.CONTRIBUTIONS.forEach(function (c) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.dataset.contrib = c.id;
        const text = document.createElement('span');
        text.innerHTML = c.name + '<small>' + c.note + '</small>';
        label.appendChild(input);
        label.appendChild(text);
        box.appendChild(label);
      });
      box.addEventListener('change', function (evt) {
        const id = evt.target && evt.target.dataset ? evt.target.dataset.contrib : null;
        if (!id) return;
        state = G.setContribution(state, id, evt.target.checked);
        render();
      });
    }
    box.querySelectorAll('input[data-contrib]').forEach(function (input) {
      input.checked = !!state.contributions[input.dataset.contrib];
    });
  }

  function render() {
    const vis = G.visibleNodes(state);
    document.getElementById('graph-status').textContent =
      vis.length + ' of ' + state.nodes.length + ' nodes visible. Selected: ' +
      ((G.nodeById(state, state.selectedId) || {}).title || 'none') + '.';
    document.getElementById('seed-shard').checked = !!state.audit.seedShard;
    document.getElementById('hidden-dist').checked = !!state.audit.hiddenDist;
    pressed('[data-rlvr]', 'data-rlvr', state.audit.rlvrMode);
    G.TYPES.forEach(function (t) {
      const btn = document.querySelector('[data-type="' + t + '"]');
      if (btn) btn.setAttribute('aria-pressed', state.typeFilter[t] ? 'true' : 'false');
    });
    G.STATUSES.forEach(function (s) {
      const btn = document.querySelector('[data-status="' + s + '"]');
      if (btn) btn.setAttribute('aria-pressed', state.statusFilter[s] ? 'true' : 'false');
    });
    renderContribs();
    renderInspect();
    renderAuditLog();
    drawGraph();
    drawCurve();
  }

  canvas.addEventListener('click', function (evt) {
    const node = hitNode(evt);
    if (!node) return;
    state = G.selectNode(state, node.id);
    render();
  });

  document.querySelectorAll('[data-type]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const key = btn.getAttribute('data-type');
      state = G.setFilter(state, 'type', key, !state.typeFilter[key]);
      render();
    });
  });
  document.querySelectorAll('[data-status]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const key = btn.getAttribute('data-status');
      state = G.setFilter(state, 'status', key, !state.statusFilter[key]);
      render();
    });
  });
  document.querySelectorAll('[data-rlvr]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state = G.setAuditOption(state, { rlvrMode: btn.getAttribute('data-rlvr') });
      render();
    });
  });
  document.getElementById('seed-shard').addEventListener('change', function (evt) {
    state = G.setAuditOption(state, { seedShard: evt.target.checked });
  });
  document.getElementById('hidden-dist').addEventListener('change', function (evt) {
    state = G.setAuditOption(state, { hiddenDist: evt.target.checked });
  });
  document.getElementById('run-audit').addEventListener('click', function () {
    state = G.runAudit(state);
    const last = state.auditLog[0];
    document.getElementById('audit-status').textContent =
      last ? ('Simulated · ' + last.verdict + ' · badge now ' + last.status) : 'Simulated.';
    render();
  });
  document.getElementById('reset-graph').addEventListener('click', function () {
    state = G.createState();
    document.getElementById('audit-status').textContent = 'Simulated. Not a live sknk.ai audit.';
    render();
  });
  document.getElementById('all-on').addEventListener('click', function () {
    G.CONTRIBUTIONS.forEach(function (c) {
      state = G.setContribution(state, c.id, true);
    });
    render();
  });
  document.getElementById('all-off').addEventListener('click', function () {
    G.CONTRIBUTIONS.forEach(function (c) {
      state = G.setContribution(state, c.id, false);
    });
    render();
  });

  render();
})();
