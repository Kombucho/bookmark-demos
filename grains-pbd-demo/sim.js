// Original 2D position-based grain solver.
// Each step predicts positions, counting-sorts grains into cells,
// solves contact, friction, and wetness cohesion against nearby cells,
// then writes velocities from the corrected motion.
// Independent of any third-party grains library.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.GrainsPBD = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_GRAINS = 4000;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function createSim(options) {
    const opts = options || {};
    const width = opts.width || 720;
    const height = opts.height || 520;
    const radius = opts.radius || 3.15;
    const maxGrains = Math.min(opts.maxGrains || MAX_GRAINS, MAX_GRAINS);
    const pad = opts.pad || 18;

    const px = new Float32Array(maxGrains);
    const py = new Float32Array(maxGrains);
    const vx = new Float32Array(maxGrains);
    const vy = new Float32Array(maxGrains);
    const predX = new Float32Array(maxGrains);
    const predY = new Float32Array(maxGrains);
    const startX = new Float32Array(maxGrains);
    const startY = new Float32Array(maxGrains);
    const cellOf = new Int32Array(maxGrains);
    const sorted = new Int32Array(maxGrains);
    const hue = new Float32Array(maxGrains);

    let count = 0;
    let wetness = opts.wetness == null ? 0 : opts.wetness;
    let iterations = opts.iterations == null ? 5 : opts.iterations;
    let friction = opts.friction == null ? 0.55 : opts.friction;
    let tilt = 0;
    let pairChecks = 0;
    let neighborChecks = 0;
    let lastDt = 1 / 60;
    let box = null;

    const bounds = {
      left: pad,
      right: width - pad,
      top: pad,
      floor: height - pad,
    };

    function diameter() {
      return radius * 2;
    }

    function cohesionRange() {
      return diameter() * (1.02 + wetness * 1.45);
    }

    function cellSize() {
      return diameter() * 1.05;
    }

    function searchRange() {
      return wetness > 0.02 ? cohesionRange() : diameter() * 1.02;
    }

    function neighborSpan() {
      return Math.max(1, Math.ceil(searchRange() / cellSize()));
    }

    function gridShape() {
      const size = cellSize();
      const cols = Math.max(1, Math.ceil(width / size));
      const rows = Math.max(1, Math.ceil(height / size));
      return { size: size, cols: cols, rows: rows, cells: cols * rows };
    }

    let grid = gridShape();
    let cellCount = new Int32Array(grid.cells + 1);
    let cellStart = new Int32Array(grid.cells + 1);
    let cursor = new Int32Array(grid.cells);

    function ensureGrid() {
      const next = gridShape();
      if (next.cells !== grid.cells) {
        cellCount = new Int32Array(next.cells + 1);
        cellStart = new Int32Array(next.cells + 1);
        cursor = new Int32Array(next.cells);
      }
      grid = next;
    }

    function cellIndex(x, y) {
      const cx = clamp(Math.floor(x / grid.size), 0, grid.cols - 1);
      const cy = clamp(Math.floor(y / grid.size), 0, grid.rows - 1);
      return cy * grid.cols + cx;
    }

    function cellCoord(x, y) {
      return {
        cx: clamp(Math.floor(x / grid.size), 0, grid.cols - 1),
        cy: clamp(Math.floor(y / grid.size), 0, grid.rows - 1),
      };
    }

    function rebuildHash() {
      ensureGrid();
      cellCount.fill(0);
      for (let i = 0; i < count; i++) {
        const c = cellIndex(predX[i], predY[i]);
        cellOf[i] = c;
        cellCount[c]++;
      }
      cellStart[0] = 0;
      for (let c = 0; c < grid.cells; c++) {
        cellStart[c + 1] = cellStart[c] + cellCount[c];
        cursor[c] = cellStart[c];
      }
      for (let i = 0; i < count; i++) {
        const c = cellOf[i];
        sorted[cursor[c]++] = i;
      }
    }

    function spawnOne(x, y, svx, svy) {
      if (count >= maxGrains) return -1;
      const i = count++;
      px[i] = x;
      py[i] = y;
      predX[i] = x;
      predY[i] = y;
      startX[i] = x;
      startY[i] = y;
      vx[i] = svx || 0;
      vy[i] = svy || 0;
      hue[i] = (i * 0.6180339887) % 1;
      return i;
    }

    function spawnDisk(x, y, n, spread) {
      const added = [];
      const s = spread == null ? radius * 4.4 : spread;
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * s;
        const i = spawnOne(
          clamp(x + Math.cos(a) * r, bounds.left + radius, bounds.right - radius),
          clamp(y + Math.sin(a) * r, bounds.top + radius, bounds.floor - radius),
          (Math.random() - 0.5) * 16,
          10 + Math.random() * 18
        );
        if (i < 0) break;
        added.push(i);
      }
      return added;
    }

    function seedPile() {
      count = 0;
      box = null;
      const gap = diameter() * 1.04;
      const cols = 16;
      const rows = 28;
      const originX = width * 0.5 - ((cols - 1) * gap) / 2;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const jitter = (Math.random() - 0.5) * radius * 0.45;
          spawnOne(
            originX + col * gap + jitter,
            bounds.top + radius + 6 + row * gap,
            (Math.random() - 0.5) * 6,
            12
          );
        }
      }
    }

    function gravity() {
      const g = 1650;
      return { x: Math.sin(tilt) * g, y: Math.cos(tilt) * g };
    }

    function solveWalls(i) {
      const r = radius;
      if (predX[i] < bounds.left + r) {
        predX[i] = bounds.left + r;
        const slide = predY[i] - startY[i];
        predY[i] -= slide * friction * 0.65;
      }
      if (predX[i] > bounds.right - r) {
        predX[i] = bounds.right - r;
        const slide = predY[i] - startY[i];
        predY[i] -= slide * friction * 0.65;
      }
      if (predY[i] < bounds.top + r) predY[i] = bounds.top + r;
      if (predY[i] > bounds.floor - r) {
        predY[i] = bounds.floor - r;
        const slide = predX[i] - startX[i];
        predX[i] -= slide * Math.min(1, friction * 0.9);
      }
    }

    function closestOnBox(x, y, b) {
      return {
        x: clamp(x, b.x, b.x + b.w),
        y: clamp(y, b.y, b.y + b.h),
      };
    }

    function solveBox(i) {
      if (!box) return;
      const r = radius;
      const inside =
        predX[i] > box.x &&
        predX[i] < box.x + box.w &&
        predY[i] > box.y &&
        predY[i] < box.y + box.h;
      if (inside) {
        const dl = predX[i] - box.x;
        const dr = box.x + box.w - predX[i];
        const dt = predY[i] - box.y;
        const db = box.y + box.h - predY[i];
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) predX[i] = box.x - r;
        else if (m === dr) predX[i] = box.x + box.w + r;
        else if (m === dt) predY[i] = box.y - r;
        else predY[i] = box.y + box.h + r;
        return;
      }
      const c = closestOnBox(predX[i], predY[i], box);
      const dx = predX[i] - c.x;
      const dy = predY[i] - c.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r || d2 < 1e-10) return;
      const d = Math.sqrt(d2);
      const push = (r - d) / d;
      predX[i] += dx * push;
      predY[i] += dy * push;
    }

    function solvePair(i, j, countPairs, includeWet) {
      if (countPairs) pairChecks++;
      let dx = predX[j] - predX[i];
      let dy = predY[j] - predY[i];
      let d2 = dx * dx + dy * dy;
      const minD = diameter();
      const range = cohesionRange();
      if (d2 > range * range) return;
      if (d2 < 1e-12) {
        dx = 0.01;
        dy = 0;
        d2 = 1e-4;
      }
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;

      if (d < minD) {
        const overlap = minD - d;
        const corr = overlap * 0.52;
        predX[i] -= nx * corr;
        predY[i] -= ny * corr;
        predX[j] += nx * corr;
        predY[j] += ny * corr;

        const rvx = (predX[j] - startX[j]) - (predX[i] - startX[i]);
        const rvy = (predY[j] - startY[j]) - (predY[i] - startY[i]);
        const vn = rvx * nx + rvy * ny;
        const tx = rvx - nx * vn;
        const ty = rvy - ny * vn;
        const tLen = Math.hypot(tx, ty);
        if (tLen > 1e-8) {
          const stick = friction * overlap;
          const scale = tLen < stick ? 1 : stick / tLen;
          const cx = tx * scale * 0.5;
          const cy = ty * scale * 0.5;
          predX[i] += cx;
          predY[i] += cy;
          predX[j] -= cx;
          predY[j] -= cy;
        }
      } else if (includeWet !== false && wetness > 0.02 && d < range) {
        const gap = d - minD;
        const span = Math.max(1e-4, range - minD);
        const falloff = 1 - gap / span;
        const pull = Math.min(gap * 0.35, radius * 0.08) * wetness * falloff;
        predX[i] += nx * pull;
        predY[i] += ny * pull;
        predX[j] -= nx * pull;
        predY[j] -= ny * pull;
      }
    }

    function solveNeighbors(includeWet) {
      const cols = grid.cols;
      const rows = grid.rows;
      const span = includeWet === false ? 1 : neighborSpan();
      for (let i = 0; i < count; i++) {
        const cx = clamp(Math.floor(predX[i] / grid.size), 0, cols - 1);
        const cy = clamp(Math.floor(predY[i] / grid.size), 0, rows - 1);
        for (let oy = -span; oy <= span; oy++) {
          const ny = cy + oy;
          if (ny < 0 || ny >= rows) continue;
          for (let ox = -span; ox <= span; ox++) {
            const nx = cx + ox;
            if (nx < 0 || nx >= cols) continue;
            const c = ny * cols + nx;
            const begin = cellStart[c];
            const end = cellStart[c + 1];
            for (let k = begin; k < end; k++) {
              const j = sorted[k];
              if (j <= i) continue;
              solvePair(i, j, true, includeWet);
            }
          }
        }
      }
    }

    function applyVelocityFriction() {
      const minD = diameter() * 1.02;
      const cols = grid.cols;
      const rows = grid.rows;
      for (let i = 0; i < count; i++) {
        predX[i] = px[i];
        predY[i] = py[i];
      }
      rebuildHash();
      for (let i = 0; i < count; i++) {
        const cx = clamp(Math.floor(px[i] / grid.size), 0, cols - 1);
        const cy = clamp(Math.floor(py[i] / grid.size), 0, rows - 1);
        for (let oy = -1; oy <= 1; oy++) {
          const ny = cy + oy;
          if (ny < 0 || ny >= rows) continue;
          for (let ox = -1; ox <= 1; ox++) {
            const nxCell = cx + ox;
            if (nxCell < 0 || nxCell >= cols) continue;
            const c = ny * cols + nxCell;
            for (let k = cellStart[c]; k < cellStart[c + 1]; k++) {
              const j = sorted[k];
              if (j <= i) continue;
              const dx = px[j] - px[i];
              const dy = py[j] - py[i];
              const d = Math.hypot(dx, dy);
              if (d < 1e-8 || d > minD) continue;
              const nx = dx / d;
              const nyv = dy / d;
              const rvx = vx[j] - vx[i];
              const rvy = vy[j] - vy[i];
              const vn = rvx * nx + rvy * nyv;
              const tx = rvx - nx * vn;
              const ty = rvy - nyv * vn;
              const tLen = Math.hypot(tx, ty);
              if (tLen < 1e-6) continue;
              const damp = Math.min(1, friction * 0.4);
              const cxv = tx * damp * 0.5;
              const cyv = ty * damp * 0.5;
              vx[i] += cxv;
              vy[i] += cyv;
              vx[j] -= cxv;
              vy[j] -= cyv;
            }
          }
        }
      }
    }

    function stepBox(dt) {
      if (!box) return;
      const g = gravity();
      box.vy += g.y * dt;
      box.vx += g.x * dt;
      box.x += box.vx * dt;
      box.y += box.vy * dt;
      if (box.x < bounds.left) {
        box.x = bounds.left;
        box.vx *= -0.1;
      }
      if (box.x + box.w > bounds.right) {
        box.x = bounds.right - box.w;
        box.vx *= -0.1;
      }
      if (box.y + box.h > bounds.floor) {
        box.y = bounds.floor - box.h;
        box.vy = 0;
        box.vx *= 0.7;
      }
      if (box.y < bounds.top) {
        box.y = bounds.top;
        box.vy = 0;
      }
    }

    function substep(h) {
      const g = gravity();
      for (let i = 0; i < count; i++) {
        vx[i] += g.x * h;
        vy[i] += g.y * h;
        startX[i] = px[i];
        startY[i] = py[i];
        predX[i] = px[i] + vx[i] * h;
        predY[i] = py[i] + vy[i] * h;
      }
      rebuildHash();
      const n = clamp(iterations | 0, 1, 12);
      for (let iter = 0; iter < n; iter++) {
        if (iter > 0) rebuildHash();
        solveNeighbors(wetness <= 0.02 || iter === n - 1 || iter % 2 === 0);
        for (let i = 0; i < count; i++) {
          solveWalls(i);
          solveBox(i);
        }
      }
      const inv = 1 / h;
      for (let i = 0; i < count; i++) {
        let dx = predX[i] - px[i];
        let dy = predY[i] - py[i];
        const move = Math.hypot(dx, dy);
        const maxMove = radius * 2.4;
        if (move > maxMove) {
          dx *= maxMove / move;
          dy *= maxMove / move;
          predX[i] = px[i] + dx;
          predY[i] = py[i] + dy;
        }
        vx[i] = dx * inv;
        vy[i] = dy * inv;
        const damp = wetness > 0.05 ? 0.97 : 0.988;
        vx[i] *= damp;
        vy[i] *= damp;
        px[i] = predX[i];
        py[i] = predY[i];
      }
      if (wetness <= 0.02) applyVelocityFriction();
    }

    function step(dt) {
      const frame = dt == null ? 1 / 60 : dt;
      lastDt = frame;
      pairChecks = 0;
      substep(frame * 0.5);
      const firstPairs = pairChecks;
      substep(frame * 0.5);
      pairChecks += firstPairs;
      stepBox(frame);
    }

    function warmup(steps) {
      const n = steps == null ? 80 : steps;
      for (let i = 0; i < n; i++) step(1 / 60);
    }

    function push(x, y, dx, dy, brush) {
      const r = brush || radius * 9;
      const r2 = r * r;
      for (let i = 0; i < count; i++) {
        const ox = px[i] - x;
        const oy = py[i] - y;
        const d2 = ox * ox + oy * oy;
        if (d2 > r2) continue;
        const falloff = 1 - Math.sqrt(d2) / r;
        px[i] += dx * falloff * 0.9;
        py[i] += dy * falloff * 0.9;
        predX[i] = px[i];
        predY[i] = py[i];
        vx[i] += dx * falloff * 10;
        vy[i] += dy * falloff * 10;
      }
    }

    function dropBox() {
      box = {
        x: width * 0.5 - 46,
        y: bounds.top + 8,
        w: 92,
        h: 28,
        vx: 0,
        vy: 0,
      };
    }

    function setTilt(next) {
      tilt = clamp(next, -0.42, 0.42);
    }

    function nudgeTilt(delta) {
      setTilt(tilt + delta);
    }

    function nearestGrain(x, y) {
      let best = -1;
      let bestD = radius * 8;
      bestD *= bestD;
      for (let i = 0; i < count; i++) {
        const dx = px[i] - x;
        const dy = py[i] - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) {
          bestD = d2;
          best = i;
        }
      }
      return best;
    }

    function neighborsOf(index) {
      neighborChecks = 0;
      const found = [];
      if (index < 0 || index >= count) {
        return { index: index, neighbors: found, cells: [], checks: 0 };
      }
      for (let i = 0; i < count; i++) {
        predX[i] = px[i];
        predY[i] = py[i];
      }
      rebuildHash();
      const { cx, cy } = cellCoord(px[index], py[index]);
      const cells = [];
      const range = searchRange();
      const range2 = range * range;
      const span = neighborSpan();
      for (let oy = -span; oy <= span; oy++) {
        const ny = cy + oy;
        if (ny < 0 || ny >= grid.rows) continue;
        for (let ox = -span; ox <= span; ox++) {
          const nx = cx + ox;
          if (nx < 0 || nx >= grid.cols) continue;
          const c = ny * grid.cols + nx;
          cells.push({ cx: nx, cy: ny, index: c });
          for (let k = cellStart[c]; k < cellStart[c + 1]; k++) {
            const j = sorted[k];
            if (j === index) continue;
            neighborChecks++;
            const dx = px[j] - px[index];
            const dy = py[j] - py[index];
            if (dx * dx + dy * dy <= range2) found.push(j);
          }
        }
      }
      return {
        index: index,
        neighbors: found,
        cells: cells,
        checks: neighborChecks,
        cell: { cx: cx, cy: cy },
      };
    }

    function naivePairs() {
      return count * (count - 1) / 2;
    }

    function measureAngle() {
      if (count < 12) {
        return { degrees: 0, left: 0, right: 0, peakX: 0, peakY: 0, leftX: 0, rightX: 0, floor: bounds.floor };
      }
      const binW = Math.max(6, radius * 2.2);
      const bins = Math.ceil(width / binW);
      const surface = new Float32Array(bins);
      surface.fill(bounds.floor);
      for (let i = 0; i < count; i++) {
        const b = clamp(Math.floor(px[i] / binW), 0, bins - 1);
        const top = py[i] - radius;
        if (top < surface[b]) surface[b] = top;
      }
      let peak = 0;
      for (let b = 1; b < bins; b++) {
        if (surface[b] < surface[peak]) peak = b;
      }
      const floorCut = bounds.floor - radius * 3.2;
      function walk(dir) {
        let edge = peak;
        for (let b = peak; b >= 0 && b < bins; b += dir) {
          if (surface[b] >= floorCut) break;
          edge = b;
        }
        return edge;
      }
      const left = walk(-1);
      const right = walk(1);
      const peakX = (peak + 0.5) * binW;
      const peakY = surface[peak];
      const leftX = (left + 0.5) * binW;
      const rightX = (right + 0.5) * binW;
      const leftRun = Math.max(1, peakX - leftX);
      const rightRun = Math.max(1, rightX - peakX);
      const leftRise = Math.max(0, surface[left] - peakY);
      const rightRise = Math.max(0, surface[right] - peakY);
      const leftDeg = Math.atan2(leftRise, leftRun) * 180 / Math.PI;
      const rightDeg = Math.atan2(rightRise, rightRun) * 180 / Math.PI;
      return {
        degrees: (leftDeg + rightDeg) / 2,
        left: leftDeg,
        right: rightDeg,
        peakX: peakX,
        peakY: peakY,
        leftX: leftX,
        leftY: surface[left],
        rightX: rightX,
        rightY: surface[right],
        floor: bounds.floor,
      };
    }

    function footprint() {
      if (!count) return { minX: 0, maxX: 0, width: 0, peakY: bounds.floor };
      let minX = Infinity;
      let maxX = -Infinity;
      let peakY = Infinity;
      for (let i = 0; i < count; i++) {
        if (px[i] < minX) minX = px[i];
        if (px[i] > maxX) maxX = px[i];
        if (py[i] < peakY) peakY = py[i];
      }
      return { minX: minX, maxX: maxX, width: maxX - minX, peakY: peakY };
    }

    function clear() {
      count = 0;
      box = null;
      pairChecks = 0;
    }

    function reset() {
      tilt = 0;
      seedPile();
      warmup(24);
      for (let wave = 0; wave < 6; wave++) {
        const gap = diameter() * 1.04;
        const cols = 14;
        const originX = width * 0.5 - ((cols - 1) * gap) / 2;
        for (let row = 0; row < 12; row++) {
          for (let col = 0; col < cols; col++) {
            spawnOne(
              originX + col * gap + (Math.random() - 0.5) * radius * 0.4,
              bounds.top + radius + 6 + row * gap,
              (Math.random() - 0.5) * 6,
              14
            );
          }
        }
        warmup(18);
      }
      warmup(50);
    }

    if (opts.seed === false) {
      count = 0;
      box = null;
    } else {
      reset();
    }

    return {
      maxGrains: maxGrains,
      width: width,
      height: height,
      radius: radius,
      bounds: bounds,
      get count() { return count; },
      get wetness() { return wetness; },
      get iterations() { return iterations; },
      get friction() { return friction; },
      get tilt() { return tilt; },
      get pairChecks() { return pairChecks; },
      get box() { return box; },
      get lastDt() { return lastDt; },
      px: px,
      py: py,
      vx: vx,
      vy: vy,
      hue: hue,
      cellOf: cellOf,
      sorted: sorted,
      setWetness: function (v) { wetness = clamp(v, 0, 1); },
      setIterations: function (v) { iterations = clamp(v | 0, 1, 12); },
      setFriction: function (v) { friction = clamp(v, 0, 1); },
      setTilt: setTilt,
      nudgeTilt: nudgeTilt,
      spawnDisk: spawnDisk,
      spawnOne: spawnOne,
      clear: clear,
      push: push,
      dropBox: dropBox,
      step: step,
      warmup: warmup,
      reset: reset,
      nearestGrain: nearestGrain,
      neighborsOf: neighborsOf,
      naivePairs: naivePairs,
      measureAngle: measureAngle,
      footprint: footprint,
      grid: function () { return grid; },
      cellSize: cellSize,
      cohesionRange: cohesionRange,
      rebuildHash: rebuildHash,
    };
  }

  return {
    MAX_GRAINS: MAX_GRAINS,
    createSim: createSim,
  };
});
