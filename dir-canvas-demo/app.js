(function () {
  const Tree = window.DirCanvas;
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const queryInput = document.getElementById('query');
  const folderInput = document.getElementById('folder');
  const nativeButton = document.getElementById('native');
  const statusEl = document.getElementById('status');

  const FILL = {
    code: '#e7eef6',
    style: '#e5f1ef',
    markup: '#f6eee4',
    data: '#f3eaf6',
    image: '#e7f2ea',
    font: '#f8ecec',
    text: '#f3f0ea',
    other: '#eeeae3',
    dir: '#fbf7ef',
  };
  const INK = {
    code: '#2c4a6e',
    style: '#3f7f7a',
    markup: '#8a5a2a',
    data: '#6b4c7a',
    image: '#1d4a34',
    font: '#8d4a4a',
    text: '#5c6570',
    other: '#6e675c',
    dir: '#14213d',
  };

  let root = Tree.sampleTree();
  let expanded = Tree.defaultExpanded(root);
  let mode = 'tree';
  let query = '';
  let cam = { x: 40, y: 40, scale: 1 };
  let selectedId = root.id;
  let layout = null;
  let sourceLabel = 'Sample tree';
  let note = 'Fictional files, generated in this page.';
  let drag = null;
  let hoverId = null;

  if (typeof window.showDirectoryPicker !== 'function') nativeButton.hidden = true;

  function viewSize() {
    const rect = canvas.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  }

  function searchNow() {
    return Tree.searchTree(root, query);
  }

  function fitTo(bounds) {
    const view = viewSize();
    const gutter = view.w > 860 ? 300 : 16;
    return Tree.fitCamera(bounds, Math.max(160, view.w - gutter), view.h, 36);
  }

  function relayout(shouldFit) {
    const frame = { x: 32, y: 32, w: 1280, h: 820 };
    layout = Tree.layoutOf(root, mode, expanded, searchNow(), frame);
    const view = viewSize();
    if (shouldFit && view.w > 0 && view.h > 0) cam = fitTo(layout.bounds);
    renderStatus();
    renderDetail();
    draw();
  }

  function renderStatus() {
    const search = searchNow();
    const bits = [
      sourceLabel,
      Tree.formatBytes(root.size),
      root.fileCount.toLocaleString('en-US') + ' files',
      root.dirCount.toLocaleString('en-US') + ' folders',
    ];
    if (search.query) bits.push(search.hits.length.toLocaleString('en-US') + ' matches');
    if (note) bits.push(note);
    statusEl.textContent = bits.join(' · ');
  }

  function renderDetail() {
    const node = Tree.findById(root, selectedId) || root;
    document.getElementById('detail-kicker').textContent = node.kind === 'dir' ? 'Folder' : 'File';
    document.getElementById('detail-name').textContent = node.name;
    document.getElementById('detail-path').textContent = node.path;
    document.getElementById('detail-size').textContent = Tree.formatBytes(node.size);
    document.getElementById('detail-type').textContent = node.kind === 'dir'
      ? 'Folder'
      : ((node.ext || 'file') + ' · ' + (node.category || 'other'));
    document.getElementById('detail-count').textContent = node.kind === 'dir'
      ? node.fileCount.toLocaleString('en-US') + ' files, ' + node.dirCount.toLocaleString('en-US') + ' folders'
      : '—';
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    draw();
  }

  function roundRect(x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function ellipsis(text, max) {
    if (ctx.measureText(text).width <= max) return text;
    let out = text;
    while (out.length > 1 && ctx.measureText(out + '…').width > max) out = out.slice(0, -1);
    return out + '…';
  }

  function drawDots(width, height) {
    let step = 28;
    while (step * cam.scale < 14) step *= 2;
    const left = (0 - cam.x) / cam.scale;
    const top = (0 - cam.y) / cam.scale;
    const right = (width - cam.x) / cam.scale;
    const bottom = (height - cam.y) / cam.scale;
    const x0 = Math.floor(left / step) * step;
    const y0 = Math.floor(top / step) * step;
    ctx.save();
    ctx.setTransform(cam.scale, 0, 0, cam.scale, cam.x, cam.y);
    ctx.fillStyle = 'rgba(20, 33, 61, 0.16)';
    const radius = Math.max(0.6, 1.1 / cam.scale);
    for (let x = x0; x <= right; x += step) {
      for (let y = y0; y <= bottom; y += step) {
        ctx.fillRect(x, y, radius, radius);
      }
    }
    ctx.restore();
  }

  function draw() {
    const view = viewSize();
    const dpr = canvas.width / Math.max(view.w, 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    ctx.fillStyle = '#fbf7ef';
    ctx.fillRect(0, 0, view.w, view.h);
    if (!layout) return;
    drawDots(view.w, view.h);
    const visible = Tree.cull(layout.rects, cam, view.w, view.h);
    visible.sort(function (a, b) { return a.depth - b.depth; });
    ctx.save();
    ctx.setTransform(dpr * cam.scale, 0, 0, dpr * cam.scale, dpr * cam.x, dpr * cam.y);
    visible.forEach(function (rect) {
      const screenH = rect.h * cam.scale;
      const screenW = rect.w * cam.scale;
      if (screenW < 1.2 || screenH < 1.2) return;
      const fill = rect.match === 'hit' ? '#efe6c8' : (FILL[rect.category] || FILL.other);
      ctx.globalAlpha = rect.match === 'dim' ? 0.28 : 1;
      ctx.fillStyle = fill;
      roundRect(rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fill();
      ctx.lineWidth = (rect.id === selectedId ? 2.4 : 1) / cam.scale;
      ctx.strokeStyle = rect.id === selectedId ? '#14213d' : (rect.id === hoverId ? '#8d8376' : '#e0d6c6');
      ctx.stroke();
      if (rect.kind === 'file') {
        ctx.fillStyle = INK[rect.category] || INK.other;
        ctx.fillRect(rect.x, rect.y, Math.max(3 / cam.scale, 4), rect.h);
      }
      if (screenH > 22 && screenW > 48) {
        ctx.fillStyle = '#14213d';
        const font = Math.min(15, Math.max(11, rect.kind === 'dir' && rect.expanded ? 15 : 13));
        ctx.font = font + 'px "Iowan Old Style", Palatino, Georgia, serif';
        const label = ellipsis(rect.name, rect.w - 16);
        const textY = rect.kind === 'dir' && rect.expanded ? rect.y + 20 : rect.y + Math.min(24, rect.h * 0.46);
        ctx.fillText(label, rect.x + 10, textY);
        if (screenH > 40) {
          ctx.font = '11px "Segoe UI", sans-serif';
          ctx.fillStyle = '#5c6570';
          const meta = rect.kind === 'dir'
            ? rect.fileCount.toLocaleString('en-US') + ' · ' + Tree.formatBytes(rect.size)
            : Tree.formatBytes(rect.size);
          ctx.fillText(ellipsis(meta, rect.w - 16), rect.x + 10, textY + 16);
        }
      }
    });
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function worldPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - cam.x) / cam.scale,
      y: (event.clientY - rect.top - cam.y) / cam.scale,
    };
  }

  function adopt(entries, label, extra) {
    root = Tree.buildFromPaths(entries);
    expanded = Tree.defaultExpanded(root);
    selectedId = root.id;
    sourceLabel = label;
    note = extra || '';
    query = '';
    queryInput.value = '';
    relayout(true);
  }

  canvas.addEventListener('pointerdown', function (event) {
    canvas.focus();
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      camX: cam.x,
      camY: cam.y,
      moved: false,
    };
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', function (event) {
    if (!drag || drag.id !== event.pointerId) {
      const point = worldPoint(event);
      const hit = layout && Tree.hitTest(layout.rects, point.x, point.y);
      const next = hit ? hit.id : null;
      if (next !== hoverId) {
        hoverId = next;
        canvas.style.cursor = hit ? 'pointer' : 'grab';
        draw();
      }
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (dx * dx + dy * dy > 16) drag.moved = true;
    cam.x = drag.camX + dx;
    cam.y = drag.camY + dy;
    draw();
  });

  canvas.addEventListener('pointerup', function (event) {
    if (!drag || drag.id !== event.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (moved) {
      canvas.style.cursor = 'grab';
      return;
    }
    const point = worldPoint(event);
    const hit = layout && Tree.hitTest(layout.rects, point.x, point.y);
    if (!hit) return;
    selectedId = hit.id;
    if (hit.kind === 'dir') {
      if (expanded.has(hit.id)) expanded.delete(hit.id);
      else expanded.add(hit.id);
      relayout(false);
      return;
    }
    renderDetail();
    draw();
  });

  canvas.addEventListener('pointercancel', function () { drag = null; });

  canvas.addEventListener('wheel', function (event) {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const factor = event.deltaY < 0 ? 1.08 : 1 / 1.08;
    cam = Tree.zoomAt(cam, event.clientX - rect.left, event.clientY - rect.top, factor);
    draw();
  }, { passive: false });

  canvas.addEventListener('keydown', function (event) {
    const view = viewSize();
    if (event.key === 'ArrowLeft') cam.x += 40;
    else if (event.key === 'ArrowRight') cam.x -= 40;
    else if (event.key === 'ArrowUp') cam.y += 40;
    else if (event.key === 'ArrowDown') cam.y -= 40;
    else if (event.key === '+' || event.key === '=') cam = Tree.zoomAt(cam, view.w / 2, view.h / 2, 1.1);
    else if (event.key === '-' || event.key === '_') cam = Tree.zoomAt(cam, view.w / 2, view.h / 2, 1 / 1.1);
    else if (event.key === '0') {
      cam = fitTo(layout.bounds);
    } else return;
    event.preventDefault();
    draw();
  });

  document.getElementById('zoom-in').addEventListener('click', function () {
    const view = viewSize();
    cam = Tree.zoomAt(cam, view.w / 2, view.h / 2, 1.15);
    draw();
  });
  document.getElementById('zoom-out').addEventListener('click', function () {
    const view = viewSize();
    cam = Tree.zoomAt(cam, view.w / 2, view.h / 2, 1 / 1.15);
    draw();
  });
  document.getElementById('fit').addEventListener('click', function () {
    cam = fitTo(layout.bounds);
    draw();
  });
  document.getElementById('collapse').addEventListener('click', function () {
    expanded = new Set([root.id]);
    relayout(true);
  });

  function setLayout(next) {
    mode = next;
    document.getElementById('layout-tree').setAttribute('aria-pressed', next === 'tree' ? 'true' : 'false');
    document.getElementById('layout-map').setAttribute('aria-pressed', next === 'treemap' ? 'true' : 'false');
    relayout(true);
  }
  document.getElementById('layout-tree').addEventListener('click', function () { setLayout('tree'); });
  document.getElementById('layout-map').addEventListener('click', function () { setLayout('treemap'); });

  queryInput.addEventListener('input', function () {
    query = queryInput.value;
    relayout(false);
  });

  document.getElementById('sample').addEventListener('click', function () {
    root = Tree.sampleTree();
    expanded = Tree.defaultExpanded(root);
    selectedId = root.id;
    sourceLabel = 'Sample tree';
    note = 'Fictional files, generated in this page.';
    query = '';
    queryInput.value = '';
    relayout(true);
  });

  folderInput.addEventListener('change', function () {
    const files = folderInput.files || [];
    const entries = [];
    let skipped = 0;
    let capped = false;
    for (let i = 0; i < files.length; i++) {
      const rel = files[i].webkitRelativePath || files[i].name;
      if (Tree.shouldSkip(rel)) {
        skipped += 1;
        continue;
      }
      if (entries.length >= Tree.MAX_FILES) {
        capped = true;
        break;
      }
      entries.push({ path: rel, size: files[i].size });
    }
    const extra = [
      skipped ? skipped + ' paths skipped' : '',
      capped ? 'Stopped at ' + Tree.MAX_FILES.toLocaleString('en-US') + ' files' : '',
    ].filter(Boolean).join('. ');
    adopt(entries, 'This computer', extra);
  });

  async function walkHandle(handle, prefix, entries, skipped) {
    for await (const entry of handle.values()) {
      const path = prefix ? prefix + '/' + entry.name : entry.name;
      if (Tree.shouldSkip(path)) {
        skipped.dirs += 1;
        continue;
      }
      if (entry.kind === 'directory') {
        await walkHandle(entry, path, entries, skipped);
        if (skipped.capped) return;
      } else {
        if (entries.length >= Tree.MAX_FILES) {
          skipped.capped = true;
          return;
        }
        try {
          const file = await entry.getFile();
          entries.push({ path: path, size: file.size });
        } catch (error) {
          skipped.files += 1;
        }
        if (entries.length % 500 === 0) {
          statusEl.textContent = 'Reading ' + entries.length.toLocaleString('en-US') + ' files…';
          await new Promise(function (resolve) { setTimeout(resolve, 0); });
        }
      }
    }
  }

  nativeButton.addEventListener('click', async function () {
    if (typeof window.showDirectoryPicker !== 'function') {
      folderInput.click();
      return;
    }
    let handle;
    try {
      handle = await window.showDirectoryPicker({ mode: 'read' });
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      statusEl.textContent = 'The folder was not opened. You can use Choose a folder instead.';
      return;
    }
    const entries = [];
    const skipped = { dirs: 0, files: 0, capped: false };
    statusEl.textContent = 'Reading ' + handle.name + '…';
    try {
      await walkHandle(handle, handle.name, entries, skipped);
    } catch (error) {
      statusEl.textContent = 'The folder could not be read.';
      return;
    }
    const extra = [
      skipped.dirs ? skipped.dirs + ' heavy folders skipped' : '',
      skipped.files ? skipped.files + ' files unreadable' : '',
      skipped.capped ? 'Stopped at ' + Tree.MAX_FILES.toLocaleString('en-US') + ' files' : '',
    ].filter(Boolean).join('. ');
    adopt(entries, handle.name, extra);
  });

  window.addEventListener('resize', resize);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(function () { resize(); });
    observer.observe(canvas.parentElement);
  }
  resize();
  relayout(true);
})();
