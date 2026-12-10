(function () {
  const engine = window.TinyEngine;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const source = document.getElementById('source');
  const presetsEl = document.getElementById('presets');
  const viewportInput = document.getElementById('viewport');
  const viewportVal = document.getElementById('viewport-val');
  const errorsEl = document.getElementById('errors');
  const paintCanvas = document.getElementById('paint');
  const overlay = document.getElementById('overlay');
  const frame = document.getElementById('frame');
  const boxesInput = document.getElementById('boxes');
  const tokensEl = document.getElementById('tokens');
  const domEl = document.getElementById('dom');
  const styleEl = document.getElementById('style-panel');
  const layoutEl = document.getElementById('layout');
  const logEl = document.getElementById('log');
  const form = document.getElementById('console-form');
  const cmdInput = document.getElementById('cmd');
  const paintCtx = paintCanvas.getContext('2d');

  const counts = {
    tokens: document.getElementById('n-tokens'),
    dom: document.getElementById('n-dom'),
    style: document.getElementById('n-style'),
    layout: document.getElementById('n-layout'),
    paint: document.getElementById('n-paint'),
  };

  let session = null;
  let selectedId = null;
  let showBoxes = true;
  let walkGen = 0;
  const history = [];
  let historyAt = -1;

  engine.PRESETS.forEach(function (preset) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = preset.name;
    button.setAttribute('aria-pressed', preset.id === 'card' ? 'true' : 'false');
    button.addEventListener('click', function () {
      source.value = preset.html;
      render();
    });
    presetsEl.appendChild(button);
  });

  source.value = engine.PRESETS[0].html;

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function num(value) {
    return String(Math.round(value * 10) / 10);
  }

  function fontOf(style) {
    const weight = style && style.fontWeight === '700' ? '700' : '400';
    const size = style && style.fontSize ? style.fontSize : 16;
    return weight + ' ' + size + 'px system-ui, sans-serif';
  }

  function findNode(id) {
    let found = null;
    if (!session) return null;
    engine.walk(session.doc, function (node) {
      if (node.nodeId === id) found = node;
    });
    return found;
  }

  function elementFor(id) {
    let node = findNode(id);
    while (node && node.type !== 'element') node = node.parent;
    return node;
  }

  function defaultSelection() {
    let pick = null;
    engine.walk(session.doc, function (node) {
      if (pick) return;
      if (node.type === 'element' && node.box && node.tag !== 'body' && node.tag !== 'html') pick = node.nodeId;
    });
    return pick;
  }

  function countElements() {
    let n = 0;
    engine.walk(session.doc, function (node) {
      if (node.type === 'element') n += 1;
    });
    return n;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    ctx.beginPath();
    if (!radius) {
      ctx.rect(x, y, Math.max(0, w), Math.max(0, h));
      return;
    }
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function paint() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.ceil(session.width * dpr));
    const height = Math.max(1, Math.ceil(session.height * dpr));
    paintCanvas.width = width;
    paintCanvas.height = height;
    overlay.width = width;
    overlay.height = height;
    frame.style.setProperty('--page-w', session.width + 'px');
    const ctx = paintCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, session.width, session.height);
    session.paint.forEach(function (cmd) {
      if (cmd.op === 'fill') {
        ctx.fillStyle = cmd.color;
        roundRect(ctx, cmd.x, cmd.y, cmd.w, cmd.h, cmd.radius);
        ctx.fill();
        return;
      }
      if (cmd.op === 'stroke') {
        ctx.strokeStyle = cmd.color;
        ctx.lineWidth = cmd.width;
        const inset = cmd.width / 2;
        roundRect(ctx, cmd.x + inset, cmd.y + inset, Math.max(0, cmd.w - cmd.width), Math.max(0, cmd.h - cmd.width), cmd.radius);
        ctx.stroke();
        return;
      }
      if (cmd.op === 'text' && cmd.text && cmd.text !== ' ') {
        ctx.fillStyle = cmd.color;
        ctx.font = (cmd.fontWeight === '700' ? '700' : '400') + ' ' + cmd.fontSize + 'px system-ui, sans-serif';
        ctx.textBaseline = 'top';
        ctx.fillText(cmd.text, cmd.x, cmd.y + Math.max(0, (cmd.h - cmd.fontSize) / 2));
      }
    });
    drawOverlay(dpr);
  }

  function drawOverlay(dpr) {
    const ctx = overlay.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, session.width, session.height);
    if (showBoxes) {
      engine.targets(session.root).forEach(function (target) {
        if (target.kind === 'text') return;
        ctx.strokeStyle = 'rgba(36, 87, 74, 0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(target.x + 0.5, target.y + 0.5, Math.max(0, target.w - 1), Math.max(0, target.h - 1));
      });
    }
    const node = findNode(selectedId);
    if (node && node.box) {
      ctx.strokeStyle = '#9a4030';
      ctx.lineWidth = 2;
      ctx.strokeRect(node.box.x + 1, node.box.y + 1, Math.max(0, node.box.w - 2), Math.max(0, node.box.h - 2));
    }
  }

  function treeHtml(node) {
    if (node.type === 'text') {
      const text = node.text.replace(/\s+/g, ' ').trim();
      if (!text) return '';
      return '<li class="text">' + esc(text.slice(0, 48)) + '</li>';
    }
    if (node.type === 'document') {
      return '<ul class="tree">' + (node.children || []).map(treeHtml).join('') + '</ul>';
    }
    const bits = [];
    if (node.idAttr) bits.push('#' + node.idAttr);
    if (node.classes && node.classes.length) bits.push('.' + node.classes.join('.'));
    const on = node.nodeId === selectedId;
    const kids = (node.children || []).map(treeHtml).join('');
    return '<li><button type="button" data-node="' + node.nodeId + '"' + (on ? ' class="on" aria-current="true"' : '') + '>' +
      esc(node.tag) + (bits.length ? ' <span>' + esc(bits.join('')) + '</span>' : '') +
      '</button>' + (kids ? '<ul>' + kids + '</ul>' : '') + '</li>';
  }

  function styleHtml(node) {
    if (!node || !node.style) return '<p class="quiet">Select a node in the tree, a token, or the canvas.</p>';
    const style = node.style;
    const rows = [
      ['display', style.display],
      ['color', style.color],
      ['background', style.backgroundColor],
      ['font-size', style.fontSize + 'px'],
      ['font-weight', style.fontWeight],
      ['line-height', num(style.lineHeight) + 'px'],
      ['margin', [style.marginTop, style.marginRight, style.marginBottom, style.marginLeft].map(function (n) { return n + 'px'; }).join(' ')],
      ['padding', [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map(function (n) { return n + 'px'; }).join(' ')],
      ['width', style.width == null ? 'auto' : style.width + 'px'],
      ['height', style.height == null ? 'auto' : style.height + 'px'],
      ['border', style.borderWidth ? style.borderWidth + 'px solid ' + style.borderColor : 'none'],
      ['radius', style.borderRadius + 'px'],
      ['text-align', style.textAlign],
    ];
    const rules = (node.matched || []).map(function (rule) {
      return '<li><code>' + esc(rule.selector) + '</code><span class="origin">' + esc(rule.origin) + ' ' + rule.spec.join(',') + '</span></li>';
    }).join('');
    const warnings = [];
    (node.matched || []).forEach(function (rule) {
      (rule.warnings || []).forEach(function (warning) { warnings.push(rule.selector + ': ' + warning); });
    });
    return '<p class="quiet">' + esc(node.tag) + (node.idAttr ? '#' + esc(node.idAttr) : '') + '</p>' +
      '<ul class="style-list">' + rows.map(function (row) {
        return '<li><span>' + esc(row[0]) + '</span><code>' + esc(row[1]) + '</code></li>';
      }).join('') + '</ul>' +
      (rules ? '<p class="quiet">Matched</p><ul class="rules">' + rules + '</ul>' : '<p class="quiet">No matching rules.</p>') +
      (warnings.length ? '<p class="warn">' + esc(warnings[0]) + '</p>' : '');
  }

  function render() {
    const viewport = Number(viewportInput.value) || 420;
    viewportVal.textContent = String(viewport);
    try {
      session = engine.openPage(source.value, {
        viewport: viewport,
        measure: function (text, style) {
          paintCtx.font = fontOf(style);
          return paintCtx.measureText(text).width;
        },
      });
    } catch (error) {
      errorsEl.innerHTML = '<li>' + esc(error.message) + '</li>';
      return;
    }
    if (!findNode(selectedId)) selectedId = defaultSelection();
    const selected = elementFor(selectedId);
    if (selected) selectedId = selected.nodeId;

    const active = engine.PRESETS.find(function (preset) { return preset.html === source.value; });
    Array.prototype.forEach.call(presetsEl.children, function (button) {
      const preset = engine.PRESETS.find(function (item) { return item.name === button.textContent; });
      button.setAttribute('aria-pressed', active && preset && preset.id === active.id ? 'true' : 'false');
    });

    counts.tokens.textContent = String(session.tokens.length);
    counts.dom.textContent = String(countElements());
    counts.style.textContent = String(session.rules.length);
    const boxes = engine.targets(session.root).filter(function (target) { return target.kind !== 'text'; });
    counts.layout.textContent = String(boxes.length);
    counts.paint.textContent = String(session.paint.length);

    errorsEl.innerHTML = session.errors.length
      ? session.errors.slice(0, 6).map(function (error) { return '<li>' + esc(error.message) + '</li>'; }).join('')
      : '<li class="ok">No tokenizer or CSS errors.</li>';

    tokensEl.innerHTML = session.tokens.map(function (token) {
      let label = token.raw || '';
      if (token.type === 'text') label = token.text.replace(/\s+/g, ' ');
      if (token.type === 'comment') label = '<!-- ' + token.text.replace(/\s+/g, ' ').trim() + ' -->';
      label = label.trim() || '·';
      const node = engineTokenNode(token.index);
      const on = node && node.nodeId === selectedId ? ' on' : '';
      return '<button type="button" class="tok ' + token.type + on + '" data-token="' + token.index + '">' + esc(label.slice(0, 56)) + '</button>';
    }).join('');

    domEl.innerHTML = treeHtml(session.doc);
    styleEl.innerHTML = styleHtml(selected);
    layoutEl.innerHTML = boxes.map(function (target) {
      const on = target.nodeId === selectedId ? ' class="on"' : '';
      return '<button type="button" data-node="' + target.nodeId + '"' + on + '><span>' + esc(target.tag) + '</span><span>' +
        num(target.x) + ', ' + num(target.y) + ' · ' + num(target.w) + ' × ' + num(target.h) +
        (target.kind === 'inline' ? ' inline' : '') + '</span></button>';
    }).join('') || '<p class="quiet">Nothing to lay out.</p>';

    paint();
  }

  function engineTokenNode(index) {
    let found = null;
    engine.walk(session.doc, function (node) {
      if (node.tokenIndex === index && node.type === 'element') found = node;
    });
    return found;
  }

  function select(id, scroll) {
    const node = elementFor(id) || findNode(id);
    if (!node) return;
    selectedId = node.type === 'element' ? node.nodeId : id;
    render();
    if (scroll) {
      const button = domEl.querySelector('button.on');
      if (button && !reduce) button.scrollIntoView({ block: 'nearest' });
    }
  }

  function focusStage(stage) {
    document.querySelectorAll('.pipeline button').forEach(function (button) {
      button.setAttribute('aria-current', button.getAttribute('data-stage') === stage ? 'true' : 'false');
    });
    document.querySelectorAll('.stages section, #panel-paint').forEach(function (panel) {
      panel.classList.toggle('lit', panel.id === 'panel-' + stage);
    });
    const panel = document.getElementById('panel-' + stage);
    if (panel) panel.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
  }

  function showJson(value) {
    const copy = JSON.parse(JSON.stringify(value));
    if (copy.result && typeof copy.result.data === 'string' && copy.result.data.length > 80) {
      const full = copy.result.data.length;
      copy.result.data = copy.result.data.slice(0, 64) + '… (' + full + ' chars)';
    }
    return JSON.stringify(copy, null, 2);
  }

  function send(text) {
    const command = String(text || '').trim();
    if (!command || !session) return;
    history.push(command);
    historyAt = history.length;
    const response = engine.cdp(session, command);
    if (response.result && response.result.format === 'png') {
      try {
        const url = paintCanvas.toDataURL('image/png');
        response.result.data = url.indexOf(',') === -1 ? url : url.split(',')[1];
      } catch (error) {
        response.result.data = '';
      }
    }
    const item = document.createElement('li');
    const who = document.createElement('p');
    who.className = 'who';
    who.textContent = '> ' + command;
    const pre = document.createElement('pre');
    pre.textContent = showJson(response);
    item.appendChild(who);
    item.appendChild(pre);
    if (response.result && response.result.data) {
      const img = document.createElement('img');
      img.alt = 'Painted page from Page.captureScreenshot';
      img.src = 'data:image/png;base64,' + response.result.data;
      item.appendChild(img);
    }
    logEl.appendChild(item);
    while (logEl.children.length > 12) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
    cmdInput.value = command;
  }

  source.addEventListener('input', render);
  viewportInput.addEventListener('input', render);
  boxesInput.addEventListener('change', function () {
    showBoxes = boxesInput.checked;
    if (session) drawOverlay(Math.min(window.devicePixelRatio || 1, 2));
  });

  tokensEl.addEventListener('click', function (event) {
    const button = event.target.closest('button[data-token]');
    if (!button) return;
    const node = engineTokenNode(Number(button.getAttribute('data-token')));
    if (node) select(node.nodeId, true);
  });
  domEl.addEventListener('click', function (event) {
    const button = event.target.closest('button[data-node]');
    if (!button) return;
    select(Number(button.getAttribute('data-node')), false);
  });
  layoutEl.addEventListener('click', function (event) {
    const button = event.target.closest('button[data-node]');
    if (!button) return;
    select(Number(button.getAttribute('data-node')), true);
  });

  overlay.addEventListener('click', function (event) {
    if (!session) return;
    const rect = overlay.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) * (session.width / rect.width);
    const y = (event.clientY - rect.top) * (session.height / rect.height);
    const hits = engine.targets(session.root).filter(function (target) {
      return x >= target.x && y >= target.y && x <= target.x + target.w && y <= target.y + target.h;
    });
    if (!hits.length) return;
    hits.sort(function (a, b) { return (a.w * a.h) - (b.w * b.h); });
    select(hits[0].nodeId, true);
  });

  document.querySelectorAll('.pipeline button').forEach(function (button) {
    button.addEventListener('click', function () {
      focusStage(button.getAttribute('data-stage'));
    });
  });

  document.getElementById('walk').addEventListener('click', function () {
    const stages = ['tokens', 'dom', 'style', 'layout', 'paint'];
    walkGen += 1;
    const gen = walkGen;
    let index = 0;
    function step() {
      if (gen !== walkGen) return;
      focusStage(stages[index]);
      index += 1;
      if (index < stages.length) window.setTimeout(step, reduce ? 0 : 420);
    }
    step();
  });

  document.querySelectorAll('.quick button').forEach(function (button) {
    button.addEventListener('click', function () { send(button.getAttribute('data-cmd')); });
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    send(cmdInput.value);
  });

  cmdInput.addEventListener('keydown', function (event) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    if (!history.length) return;
    event.preventDefault();
    if (event.key === 'ArrowUp') historyAt = Math.max(0, historyAt - 1);
    else historyAt = Math.min(history.length, historyAt + 1);
    cmdInput.value = history[historyAt] || '';
  });

  document.getElementById('clear-log').addEventListener('click', function () {
    logEl.innerHTML = '';
  });

  render();
})();
