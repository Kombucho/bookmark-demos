// Directory tree, squarified treemap, and nested-card layout.
// Paths stay in memory. Nothing in this file talks to the network.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.DirCanvas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const FILE_W = 168;
  const FILE_H = 58;
  const PAD = 12;
  const GAP = 8;
  const HEADER = 32;
  const MAX_FILES = 20000;
  const SKIP = { node_modules: true, '.git': true, dist: true };

  const CATEGORIES = {
    code: ['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'c', 'h', 'cpp', 'cc', 'java', 'kt', 'swift', 'sh'],
    style: ['css', 'scss', 'sass', 'less'],
    markup: ['html', 'htm', 'md', 'markdown', 'svg', 'xml'],
    data: ['json', 'yml', 'yaml', 'toml', 'csv', 'tsv'],
    image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'avif', 'bmp'],
    font: ['woff', 'woff2', 'ttf', 'otf', 'eot'],
    text: ['txt', 'log'],
  };

  const CATEGORY_COLOR = {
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

  const SAMPLE_PLAN = [
    { section: 'src', folders: 20, files: 40, exts: ['js', 'ts', 'css', 'json'] },
    { section: 'lib', folders: 16, files: 30, exts: ['js', 'ts', 'json'] },
    { section: 'docs', folders: 12, files: 24, exts: ['md', 'md', 'svg'] },
    { section: 'assets', folders: 10, files: 36, exts: ['png', 'jpg', 'svg', 'webp', 'woff2'] },
    { section: 'tests', folders: 18, files: 28, exts: ['js', 'json'] },
    { section: 'notes', folders: 8, files: 16, exts: ['md', 'txt'] },
    { section: 'data', folders: 6, files: 40, exts: ['json', 'csv', 'yml'] },
  ];

  function splitPath(path) {
    return String(path || '').split(/[/\\]/).filter(Boolean);
  }

  function extOf(name) {
    const dot = name.lastIndexOf('.');
    if (dot <= 0 || dot === name.length - 1) return '';
    return name.slice(dot + 1).toLowerCase();
  }

  function categoryOf(ext) {
    const key = String(ext || '').toLowerCase();
    const names = Object.keys(CATEGORIES);
    for (let i = 0; i < names.length; i++) {
      if (CATEGORIES[names[i]].indexOf(key) !== -1) return names[i];
    }
    return 'other';
  }

  function shouldSkip(path) {
    const parts = splitPath(path);
    for (let i = 0; i < parts.length; i++) {
      if (SKIP[parts[i]]) return true;
    }
    return false;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    const units = ['KB', 'MB', 'GB', 'TB'];
    let value = n / 1024;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit += 1;
    }
    return value.toFixed(value >= 10 ? 0 : 1) + ' ' + units[unit];
  }

  function compareName(a, b) {
    if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
    if (a.name < b.name) return -1;
    if (a.name > b.name) return 1;
    return 0;
  }

  function rollup(node) {
    if (node.kind === 'file') {
      node.fileCount = 1;
      node.dirCount = 0;
      node.size = node.size || 0;
      return node;
    }
    let size = 0;
    let files = 0;
    let dirs = 0;
    const children = node.children || [];
    children.sort(compareName);
    for (let i = 0; i < children.length; i++) {
      const child = rollup(children[i]);
      size += child.size;
      files += child.fileCount;
      dirs += child.kind === 'dir' ? 1 + child.dirCount : 0;
    }
    node.size = size;
    node.fileCount = files;
    node.dirCount = dirs;
    return node;
  }

  function makeDir(name, path) {
    return {
      name: name,
      path: path,
      id: path,
      kind: 'dir',
      children: [],
      size: 0,
      fileCount: 0,
      dirCount: 0,
    };
  }

  function makeFile(name, path, size) {
    const ext = extOf(name);
    return {
      name: name,
      path: path,
      id: path,
      kind: 'file',
      ext: ext,
      category: categoryOf(ext),
      size: size || 0,
      fileCount: 1,
      dirCount: 0,
      children: null,
    };
  }

  function buildFromPaths(entries, rootName) {
    const list = entries || [];
    let trim = 0;
    let name = rootName || 'folder';
    if (!rootName && list.length) {
      const firsts = list.map(function (entry) { return splitPath(entry.path); });
      const head = firsts[0][0];
      if (head && firsts.every(function (parts) { return parts.length > 1 && parts[0] === head; })) {
        name = head;
        trim = 1;
      }
    }
    const root = makeDir(name, name);
    const dirs = Object.create(null);
    dirs[name] = root;
    for (let i = 0; i < list.length; i++) {
      const parts = splitPath(list[i].path);
      if (parts.length <= trim) continue;
      let parent = root;
      let acc = name;
      for (let p = trim; p < parts.length; p++) {
        acc += '/' + parts[p];
        const last = p === parts.length - 1;
        if (last && !list[i].dir) {
          parent.children.push(makeFile(parts[p], acc, Number(list[i].size) || 0));
        } else {
          let child = dirs[acc];
          if (!child) {
            child = makeDir(parts[p], acc);
            dirs[acc] = child;
            parent.children.push(child);
          }
          parent = child;
        }
      }
    }
    return rollup(root);
  }

  function sampleEntries() {
    const entries = [];
    for (let s = 0; s < SAMPLE_PLAN.length; s++) {
      const plan = SAMPLE_PLAN[s];
      for (let f = 0; f < plan.folders; f++) {
        for (let i = 0; i < plan.files; i++) {
          const ext = plan.exts[i % plan.exts.length];
          const size = 180 + ((f * 97 + i * 13 + s * 17) % 90000);
          entries.push({
            path: 'field-notes/' + plan.section + '/part-' + f + '/file-' + i + '.' + ext,
            size: size,
          });
        }
      }
    }
    return entries;
  }

  function sampleTree() {
    return buildFromPaths(sampleEntries());
  }

  function sampleFileCount() {
    let n = 0;
    for (let i = 0; i < SAMPLE_PLAN.length; i++) n += SAMPLE_PLAN[i].folders * SAMPLE_PLAN[i].files;
    return n;
  }

  function searchTree(root, query) {
    const q = String(query || '').trim().toLowerCase();
    const hits = [];
    const hitSet = Object.create(null);
    const ancestors = Object.create(null);
    if (!q || !root) return { hits: hits, hitSet: hitSet, ancestors: ancestors, query: q };
    function walk(node, chain) {
      const nameHit = node.name.toLowerCase().indexOf(q) !== -1;
      if (nameHit) {
        hits.push(node.id);
        hitSet[node.id] = true;
        for (let i = 0; i < chain.length; i++) ancestors[chain[i]] = true;
      }
      const children = node.children || [];
      const next = chain.concat(node.id);
      for (let i = 0; i < children.length; i++) walk(children[i], next);
    }
    walk(root, []);
    return { hits: hits, hitSet: hitSet, ancestors: ancestors, query: q };
  }

  function effectiveExpanded(userExpanded, search) {
    const set = Object.create(null);
    if (userExpanded && typeof userExpanded.forEach === 'function') {
      userExpanded.forEach(function (id) { set[id] = true; });
    } else if (userExpanded) {
      Object.keys(userExpanded).forEach(function (id) {
        if (userExpanded[id]) set[id] = true;
      });
    }
    if (search && search.ancestors) {
      Object.keys(search.ancestors).forEach(function (id) { set[id] = true; });
    }
    return set;
  }

  function defaultExpanded(root) {
    const set = new Set();
    if (!root) return set;
    set.add(root.id);
    const children = root.children || [];
    for (let i = 0; i < children.length; i++) {
      if (children[i].kind === 'dir') set.add(children[i].id);
    }
    return set;
  }

  function metaOf(node, depth, match) {
    return {
      id: node.id,
      name: node.name,
      path: node.path,
      kind: node.kind,
      ext: node.ext || '',
      category: node.kind === 'dir' ? 'dir' : (node.category || 'other'),
      size: node.size || 0,
      fileCount: node.fileCount || 0,
      dirCount: node.dirCount || 0,
      depth: depth,
      match: match,
    };
  }

  function matchFlag(node, search) {
    if (!search || !search.query) return 'none';
    if (search.hitSet[node.id]) return 'hit';
    return 'dim';
  }

  function shownInSearch(node, search) {
    if (!search || !search.query) return true;
    return !!(search.hitSet[node.id] || search.ancestors[node.id]);
  }

  function visibleChildren(node, search) {
    const children = node.children || [];
    if (!search || !search.query) return children;
    return children.filter(function (child) { return shownInSearch(child, search); });
  }

  function innerWidth(count) {
    const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
    return Math.min(720, cols * (FILE_W + GAP));
  }

  function measureNode(node, open, search) {
    const kids = visibleChildren(node, search);
    if (node.kind !== 'dir' || !open[node.id] || !kids.length) {
      return { w: FILE_W, h: FILE_H };
    }
    const sizes = [];
    for (let i = 0; i < kids.length; i++) sizes.push(measureNode(kids[i], open, search));
    const maxInner = innerWidth(kids.length);
    let cx = 0;
    let cy = 0;
    let rowH = 0;
    let usedW = 0;
    for (let i = 0; i < sizes.length; i++) {
      const sz = sizes[i];
      if (cx > 0 && cx + sz.w > maxInner) {
        cx = 0;
        cy += rowH + GAP;
        rowH = 0;
      }
      cx += sz.w + GAP;
      rowH = Math.max(rowH, sz.h);
      usedW = Math.max(usedW, cx - GAP);
    }
    return { w: Math.max(FILE_W, usedW + PAD * 2), h: HEADER + cy + rowH + PAD };
  }

  function layoutTree(root, expanded, search) {
    const open = effectiveExpanded(expanded, search);
    const rects = [];
    if (!root) return { rects: rects, bounds: { x: 0, y: 0, w: 0, h: 0 } };
    function place(node, x, y, depth) {
      const flag = matchFlag(node, search);
      const kids = visibleChildren(node, search);
      const opened = node.kind === 'dir' && open[node.id] && kids.length;
      if (!opened) {
        const rect = Object.assign({ x: x, y: y, w: FILE_W, h: FILE_H, expanded: false }, metaOf(node, depth, flag));
        rects.push(rect);
        return rect;
      }
      const maxInner = innerWidth(kids.length);
      let cx = x + PAD;
      let cy = y + HEADER;
      let rowH = 0;
      let maxX = x + FILE_W;
      for (let i = 0; i < kids.length; i++) {
        const childSize = measureNode(kids[i], open, search);
        if (cx > x + PAD && cx + childSize.w > x + PAD + maxInner) {
          cx = x + PAD;
          cy += rowH + GAP;
          rowH = 0;
        }
        const child = place(kids[i], cx, cy, depth + 1);
        cx = child.x + child.w + GAP;
        rowH = Math.max(rowH, child.h);
        maxX = Math.max(maxX, child.x + child.w);
      }
      const rect = Object.assign({
        x: x,
        y: y,
        w: Math.max(FILE_W, maxX - x + PAD),
        h: cy + rowH + PAD - y,
        expanded: true,
      }, metaOf(node, depth, flag));
      rects.push(rect);
      return rect;
    }
    place(root, 32, 32, 0);
    let maxX = 0;
    let maxY = 0;
    let minX = Infinity;
    let minY = Infinity;
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      minX = Math.min(minX, rect.x);
      minY = Math.min(minY, rect.y);
      maxX = Math.max(maxX, rect.x + rect.w);
      maxY = Math.max(maxY, rect.y + rect.h);
    }
    return {
      rects: rects,
      bounds: {
        x: minX === Infinity ? 0 : minX,
        y: minY === Infinity ? 0 : minY,
        w: minX === Infinity ? 0 : maxX - minX,
        h: minY === Infinity ? 0 : maxY - minY,
      },
    };
  }

  function squarify(items, rect) {
    if (!items || !items.length || !(rect.w > 0) || !(rect.h > 0)) return [];
    const values = items.map(function (item) { return Math.max(0, Number(item.value) || 0); });
    let total = 0;
    for (let i = 0; i < values.length; i++) total += values[i];
    if (total <= 0) {
      for (let i = 0; i < values.length; i++) values[i] = 1;
      total = values.length;
    }
    const area = rect.w * rect.h;
    const nodes = items.map(function (item, index) {
      return { item: item, area: (values[index] / total) * area };
    });
    nodes.sort(function (a, b) { return b.area - a.area; });
    const out = [];
    let box = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
    let row = [];

    function worst(rowItems, side) {
      if (!rowItems.length || !(side > 0)) return Infinity;
      let sum = 0;
      let max = 0;
      let min = Infinity;
      for (let i = 0; i < rowItems.length; i++) {
        sum += rowItems[i].area;
        max = Math.max(max, rowItems[i].area);
        min = Math.min(min, rowItems[i].area);
      }
      const sum2 = sum * sum;
      const side2 = side * side;
      return Math.max((side2 * max) / sum2, sum2 / (side2 * min));
    }

    function layoutRow(rowItems, target) {
      let sum = 0;
      for (let i = 0; i < rowItems.length; i++) sum += rowItems[i].area;
      if (target.w >= target.h) {
        const width = sum / target.h;
        let y = target.y;
        for (let i = 0; i < rowItems.length; i++) {
          const height = rowItems[i].area / width;
          out.push({
            item: rowItems[i].item,
            x: target.x,
            y: y,
            w: width,
            h: height,
          });
          y += height;
        }
        return { x: target.x + width, y: target.y, w: Math.max(0, target.w - width), h: target.h };
      }
      const height = sum / target.w;
      let x = target.x;
      for (let i = 0; i < rowItems.length; i++) {
        const width = rowItems[i].area / height;
        out.push({
          item: rowItems[i].item,
          x: x,
          y: target.y,
          w: width,
          h: height,
        });
        x += width;
      }
      return { x: target.x, y: target.y + height, w: target.w, h: Math.max(0, target.h - height) };
    }

    while (nodes.length) {
      const side = Math.min(box.w, box.h);
      const next = row.concat(nodes[0]);
      if (!row.length || worst(next, side) <= worst(row, side) + 1e-9) {
        row.push(nodes.shift());
      } else {
        box = layoutRow(row, box);
        row = [];
      }
    }
    if (row.length) layoutRow(row, box);
    return out;
  }

  function layoutTreemap(root, expanded, rect, search) {
    const open = effectiveExpanded(expanded, search);
    const rects = [];
    const frame = rect || { x: 32, y: 32, w: 960, h: 640 };
    if (!root) return { rects: rects, bounds: { x: frame.x, y: frame.y, w: 0, h: 0 } };

    function walk(node, box, depth) {
      const flag = matchFlag(node, search);
      const kids = visibleChildren(node, search);
      const opened = node.kind === 'dir' && open[node.id] && kids.length && box.w > 28 && box.h > 36;
      const tile = Object.assign({
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        expanded: !!opened,
      }, metaOf(node, depth, flag));
      rects.push(tile);
      if (!opened) return;
      const header = Math.min(HEADER, Math.max(16, box.h * 0.18));
      const inner = {
        x: box.x + 4,
        y: box.y + header,
        w: Math.max(0, box.w - 8),
        h: Math.max(0, box.h - header - 4),
      };
      if (inner.w < 4 || inner.h < 4) return;
      const items = kids.map(function (child) {
        return { node: child, value: Math.max(1, child.size || 0) };
      });
      const tiles = squarify(items, inner);
      for (let i = 0; i < tiles.length; i++) {
        walk(tiles[i].item.node, tiles[i], depth + 1);
      }
    }

    walk(root, frame, 0);
    return {
      rects: rects,
      bounds: { x: frame.x, y: frame.y, w: frame.w, h: frame.h },
    };
  }

  function layoutOf(root, mode, expanded, search, frame) {
    if (mode === 'treemap') return layoutTreemap(root, expanded, frame, search);
    return layoutTree(root, expanded, search);
  }

  function hitTest(rects, x, y) {
    let best = null;
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h) {
        if (!best || rect.depth >= best.depth) best = rect;
      }
    }
    return best;
  }

  function zoomAt(cam, sx, sy, factor, minScale, maxScale) {
    const lo = minScale == null ? 0.04 : minScale;
    const hi = maxScale == null ? 3 : maxScale;
    const scale = clamp(cam.scale * factor, lo, hi);
    const wx = (sx - cam.x) / cam.scale;
    const wy = (sy - cam.y) / cam.scale;
    return { scale: scale, x: sx - wx * scale, y: sy - wy * scale };
  }

  function fitCamera(bounds, viewW, viewH, pad) {
    const margin = pad == null ? 28 : pad;
    const bw = Math.max(bounds.w, 1);
    const bh = Math.max(bounds.h, 1);
    const scale = clamp(Math.min((viewW - margin * 2) / bw, (viewH - margin * 2) / bh), 0.04, 3);
    return {
      scale: scale,
      x: (viewW - bw * scale) / 2 - bounds.x * scale,
      y: (viewH - bh * scale) / 2 - bounds.y * scale,
    };
  }

  function cull(rects, cam, viewW, viewH) {
    const visible = [];
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      const x = rect.x * cam.scale + cam.x;
      const y = rect.y * cam.scale + cam.y;
      const w = rect.w * cam.scale;
      const h = rect.h * cam.scale;
      if (x + w >= 0 && y + h >= 0 && x <= viewW && y <= viewH) visible.push(rect);
    }
    return visible;
  }

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function findById(root, id) {
    if (!root || root.id === id) return root;
    const children = root.children || [];
    for (let i = 0; i < children.length; i++) {
      const found = findById(children[i], id);
      if (found) return found;
    }
    return null;
  }

  return {
    FILE_W: FILE_W,
    FILE_H: FILE_H,
    MAX_FILES: MAX_FILES,
    SKIP: SKIP,
    CATEGORIES: CATEGORIES,
    CATEGORY_COLOR: CATEGORY_COLOR,
    SAMPLE_PLAN: SAMPLE_PLAN,
    splitPath: splitPath,
    extOf: extOf,
    categoryOf: categoryOf,
    shouldSkip: shouldSkip,
    formatBytes: formatBytes,
    rollup: rollup,
    buildFromPaths: buildFromPaths,
    sampleEntries: sampleEntries,
    sampleTree: sampleTree,
    sampleFileCount: sampleFileCount,
    searchTree: searchTree,
    effectiveExpanded: effectiveExpanded,
    defaultExpanded: defaultExpanded,
    layoutTree: layoutTree,
    layoutTreemap: layoutTreemap,
    layoutOf: layoutOf,
    squarify: squarify,
    hitTest: hitTest,
    zoomAt: zoomAt,
    fitCamera: fitCamera,
    cull: cull,
    findById: findById,
  };
});
