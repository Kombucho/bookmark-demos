// A synthetic forest and a toy airborne lidar.
// Terrain, trees, and returns are generated here. This is not USGS 3DEP
// and it is not NASA's map of California.

(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.DigitalForest = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const PATCH = 80;
  const SWATH = 16;
  const MATURE = 16;
  const SMALL = 10;

  function hashString(value) {
    const text = String(value == null ? "ridge-stand" : value);
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function terrainHeight(x, z) {
    const nx = x / PATCH;
    const nz = z / PATCH;
    const ridge = nz * 8.5 + nx * 2.4;
    const roll = Math.sin(nx * Math.PI * 2.2) * 1.35 + Math.sin(nz * Math.PI * 1.65 + 0.7) * 1.05;
    return ridge + roll;
  }

  function grow(seed) {
    const rand = mulberry32(hashString(seed));
    const trees = [];
    function trySpot(x, z, minDist) {
      for (let k = 0; k < 24; k++) {
        const px = clamp(x + (rand() - 0.5) * 2.2, 7, 73);
        const pz = clamp(z + (rand() - 0.5) * 2.2, 7, 73);
        let clear = true;
        for (let i = 0; i < trees.length; i++) {
          if (Math.hypot(trees[i].x - px, trees[i].z - pz) < minDist) clear = false;
        }
        if (clear) return { x: px, z: pz };
      }
      return { x: x, z: z };
    }
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        const spot = trySpot(11 + i * 18, 11 + j * 18, 14);
        const height = 16 + rand() * 12;
        const crownRadius = 3.4 + rand() * 1.8;
        const crownBase = 5 + rand() * 2.5;
        trees.push({
          id: "m" + trees.length,
          kind: "mature",
          x: spot.x,
          z: spot.z,
          height: height,
          crownRadius: crownRadius,
          crownBase: crownBase,
          ladder: (i + j) % 2 === 0,
        });
      }
    }
    const smallBases = [
      [20, 20], [38, 20], [56, 20],
      [20, 38], [38, 38], [56, 38],
      [20, 56], [38, 56], [56, 56],
      [72, 38],
    ];
    smallBases.forEach(function (base, index) {
      const spot = trySpot(base[0], base[1], 7);
      trees.push({
        id: "s" + index,
        kind: "small",
        x: spot.x,
        z: spot.z,
        height: 3.4 + rand() * 2.4,
        crownRadius: 0.95 + rand() * 0.45,
        crownBase: 1.3 + rand() * 0.4,
        ladder: false,
      });
    });
    return { seed: String(seed == null ? "ridge-stand" : seed), patch: PATCH, trees: trees };
  }

  function scanOptions(density, lines) {
    const d = clamp(Math.round(Number(density) || 1), 1, 8);
    const n = clamp(Math.round(Number(lines) || 2), 2, 12);
    const alongStep = 6.4 / d;
    const across = Math.max(3, Math.round(d * 2.2));
    const lineSpacing = PATCH / n;
    return {
      density: d,
      lines: n,
      alongStep: alongStep,
      across: across,
      swath: SWATH,
      lineSpacing: lineSpacing,
      gap: Math.max(0, lineSpacing - SWATH),
    };
  }

  function hash01(x, z, salt) {
    let n = Math.imul(Math.round(x * 50) + 8192, 374761393) ^ Math.imul(Math.round(z * 50) + 4096, 668265263) ^ Math.imul(salt + 3, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    return n / 4294967296;
  }

  function treeHit(forest, x, z) {
    let best = null;
    forest.trees.forEach(function (tree) {
      const dist = Math.hypot(tree.x - x, tree.z - z);
      if (dist <= tree.crownRadius && (!best || tree.height > best.tree.height)) best = { tree: tree, dist: dist };
    });
    return best;
  }

  function canopyHeight(tree, dist) {
    const t = dist / tree.crownRadius;
    const dome = Math.sqrt(Math.max(0, 1 - t * t));
    return tree.crownBase + (tree.height - tree.crownBase) * dome;
  }

  function makePoint(x, z, y, truth, treeId) {
    return { x: x, y: y, z: z, truth: truth, treeId: treeId };
  }

  function pulse(forest, x, z) {
    const ground = terrainHeight(x, z);
    const hit = treeHit(forest, x, z);
    if (!hit) return [makePoint(x, z, ground, "ground", "")];
    const hag = canopyHeight(hit.tree, hit.dist);
    const points = [makePoint(x, z, ground + hag, "vegetation", hit.tree.id)];
    if (hit.tree.ladder && hit.dist < hit.tree.crownRadius * 0.78) {
      const band = 1.3 + hash01(x, z, 1) * 2.3;
      if (band + 0.7 < hag) points.push(makePoint(x, z, ground + band, "vegetation", hit.tree.id));
    }
    // A last return reaches the ground. The toy always records it so the
    // classifier has a floor under the crown; real lidar misses some of these.
    points.push(makePoint(x, z, ground + 0.04, "ground", ""));
    return points;
  }

  function flightPath(density, lines) {
    const opt = scanOptions(density, lines);
    const path = [];
    for (let i = 0; i < opt.lines; i++) {
      const z = (i + 0.5) * opt.lineSpacing;
      const forward = i % 2 === 0;
      path.push({ x: forward ? 0 : PATCH, z: z, line: i });
      path.push({ x: forward ? PATCH : 0, z: z, line: i });
    }
    return path;
  }

  function scan(forest, density, lines) {
    const opt = scanOptions(density, lines);
    const points = [];
    const pulsesPerLine = Math.max(1, Math.ceil(PATCH / opt.alongStep));
    const total = opt.lines * pulsesPerLine * opt.across;
    let pulseIndex = 0;
    for (let i = 0; i < opt.lines; i++) {
      const z0 = (i + 0.5) * opt.lineSpacing;
      const forward = i % 2 === 0;
      for (let s = 0; s < pulsesPerLine; s++) {
        const u = (s + 0.5) / pulsesPerLine;
        const x = forward ? u * PATCH : (1 - u) * PATCH;
        for (let b = 0; b < opt.across; b++) {
          const tt = opt.across === 1 ? 0.5 : b / (opt.across - 1);
          const z = z0 + (tt - 0.5) * opt.swath;
          const progress = pulseIndex / total;
          pulseIndex += 1;
          if (z < 0.4 || z >= PATCH - 0.4 || x < 0.4 || x >= PATCH - 0.4) continue;
          pulse(forest, x, z).forEach(function (point) {
            point.progress = progress;
            point.line = i;
            points.push(point);
          });
        }
      }
    }
    points.sort(function (a, b) { return a.progress - b.progress; });
    return { points: points, options: opt };
  }

  function cellKey(x, z, cell) {
    return Math.floor(x / cell) + "," + Math.floor(z / cell);
  }

  function classify(points, cellSize) {
    const cell = cellSize || 2;
    const bins = new Map();
    points.forEach(function (point) {
      const key = cellKey(point.x, point.z, cell);
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push(point);
    });
    const stats = new Map();
    bins.forEach(function (list, key) {
      let low = list[0].y;
      let high = list[0].y;
      for (let i = 1; i < list.length; i++) {
        if (list[i].y < low) low = list[i].y;
        if (list[i].y > high) high = list[i].y;
      }
      const parts = key.split(",");
      stats.set(key, { min: low, max: high, ix: Number(parts[0]), iz: Number(parts[1]) });
    });
    const envelope = new Map();
    stats.forEach(function (stat, key) {
      let ground = stat.min;
      // A thin layer sitting well above a neighbor is canopy with no floor.
      if (stat.max - stat.min < 1) {
        let neigh = null;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const other = stats.get((stat.ix + dx) + "," + (stat.iz + dz));
            if (!other) continue;
            if (neigh == null || other.min < neigh) neigh = other.min;
          }
        }
        if (neigh != null && stat.min - neigh > 2.5) ground = neigh;
      }
      envelope.set(key, ground);
    });
    return points.map(function (point) {
      const key = cellKey(point.x, point.z, cell);
      const ground = envelope.get(key);
      const klass = point.y - ground <= 0.7 ? "ground" : "vegetation";
      return {
        x: point.x,
        y: point.y,
        z: point.z,
        truth: point.truth,
        treeId: point.treeId,
        progress: point.progress,
        line: point.line,
        klass: klass,
      };
    });
  }

  function chm(classified, cellSize) {
    const cell = cellSize || 2;
    const grid = new Map();
    classified.forEach(function (point) {
      const ix = Math.floor(point.x / cell);
      const iz = Math.floor(point.z / cell);
      const key = ix + "," + iz;
      if (!grid.has(key)) grid.set(key, { ix: ix, iz: iz, ground: [], veg: [] });
      const bin = grid.get(key);
      if (point.klass === "ground") bin.ground.push(point.y);
      else bin.veg.push(point.y);
    });
    function minOf(list) {
      let low = list[0];
      for (let i = 1; i < list.length; i++) if (list[i] < low) low = list[i];
      return low;
    }
    function neighborGround(ix, iz) {
      let low = null;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bin = grid.get((ix + dx) + "," + (iz + dz));
          if (!bin || !bin.ground.length) continue;
          const y = minOf(bin.ground);
          if (low == null || y < low) low = y;
        }
      }
      return low;
    }
    const cells = [];
    grid.forEach(function (bin) {
      const ground = bin.ground.length ? minOf(bin.ground) : neighborGround(bin.ix, bin.iz);
      const canopy = bin.veg.length ? bin.veg.reduce(function (max, y) { return y > max ? y : max; }, bin.veg[0]) : null;
      const height = canopy == null || ground == null ? 0 : Math.max(0, canopy - ground);
      cells.push({
        ix: bin.ix,
        iz: bin.iz,
        x: (bin.ix + 0.5) * cell,
        z: (bin.iz + 0.5) * cell,
        height: height,
        ground: ground,
      });
    });
    return { cell: cell, cells: cells };
  }

  function segment(model, minHeight, windowCells) {
    const minH = minHeight == null ? 2 : minHeight;
    const win = windowCells == null ? 1 : windowCells;
    const byKey = new Map();
    model.cells.forEach(function (cell) { byKey.set(cell.ix + "," + cell.iz, cell); });
    const peaks = [];
    model.cells.forEach(function (cell) {
      if (cell.height < minH) return;
      let isMax = true;
      for (let dx = -win; dx <= win && isMax; dx++) {
        for (let dz = -win; dz <= win; dz++) {
          if (!dx && !dz) continue;
          const neighbor = byKey.get((cell.ix + dx) + "," + (cell.iz + dz));
          if (neighbor && neighbor.height > cell.height) isMax = false;
        }
      }
      if (isMax) peaks.push({ x: cell.x, z: cell.z, height: cell.height });
    });
    peaks.sort(function (a, b) { return b.height - a.height; });
    const kept = [];
    // One crown can leave several isolated cells when the pulses are far apart.
    // Seven metres keeps those fragments together and still separates the planted trees.
    peaks.forEach(function (peak) {
      const near = kept.some(function (other) { return Math.hypot(other.x - peak.x, other.z - peak.z) < 7; });
      if (!near) kept.push(peak);
    });
    return kept;
  }

  function scoreTrees(forest, peaks) {
    const used = {};
    const missed = [];
    let matched = 0;
    let smallMissed = 0;
    let matureMissed = 0;
    forest.trees.forEach(function (tree) {
      let best = -1;
      let bestD = Infinity;
      const limit = Math.max(2.4, tree.crownRadius * 0.9);
      peaks.forEach(function (peak, index) {
        if (used[index]) return;
        const dist = Math.hypot(peak.x - tree.x, peak.z - tree.z);
        if (dist <= limit && dist < bestD) {
          best = index;
          bestD = dist;
        }
      });
      if (best >= 0) {
        used[best] = true;
        matched += 1;
      } else {
        missed.push({ id: tree.id, kind: tree.kind, x: tree.x, z: tree.z, height: tree.height });
        if (tree.kind === "small") smallMissed += 1;
        else matureMissed += 1;
      }
    });
    let falseAlarms = 0;
    peaks.forEach(function (peak, index) { if (!used[index]) falseAlarms += 1; });
    const smallTotal = forest.trees.filter(function (tree) { return tree.kind === "small"; }).length;
    return {
      found: peaks.length,
      trueCount: forest.trees.length,
      matched: matched,
      smallMissed: smallMissed,
      matureMissed: matureMissed,
      smallTotal: smallTotal,
      falseAlarms: falseAlarms,
      missed: missed,
    };
  }

  function combineRisk(ladder, gap, slope) {
    const fuel = clamp(ladder, 0, 1);
    const opening = gap ? 1 : 0;
    const grade = clamp(slope, 0, 1);
    return Math.min(1, 0.55 * fuel + 0.25 * opening + 0.2 * grade);
  }

  function risk(classified, model) {
    const cell = model.cell;
    const vegBy = new Map();
    classified.forEach(function (point) {
      if (point.klass !== "vegetation") return;
      const key = cellKey(point.x, point.z, cell);
      if (!vegBy.has(key)) vegBy.set(key, []);
      vegBy.get(key).push(point);
    });
    const heightAt = new Map();
    model.cells.forEach(function (item) { heightAt.set(item.ix + "," + item.iz, item); });
    return model.cells.map(function (item) {
      const key = item.ix + "," + item.iz;
      const veg = vegBy.get(key) || [];
      const ground = item.ground;
      let ladderCount = 0;
      let canopy = false;
      veg.forEach(function (point) {
        if (ground == null) return;
        const hag = point.y - ground;
        if (hag >= 8) canopy = true;
        if (hag >= 1 && hag <= 4) ladderCount += 1;
      });
      let under = canopy;
      if (!under) {
        for (let dx = -1; dx <= 1 && !under; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const neighbor = heightAt.get((item.ix + dx) + "," + (item.iz + dz));
            if (neighbor && neighbor.height >= 8) under = true;
          }
        }
      }
      const ladder = under ? Math.min(1, ladderCount / 3) : 0;
      let gap = 0;
      if (item.height < 2) {
        for (let dx = -1; dx <= 1 && !gap; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const neighbor = heightAt.get((item.ix + dx) + "," + (item.iz + dz));
            if (neighbor && neighbor.height > 10) gap = 1;
          }
        }
      }
      const h0 = terrainHeight(item.x, item.z);
      const hx = terrainHeight(Math.min(PATCH - 0.1, item.x + cell), item.z);
      const hz = terrainHeight(item.x, Math.min(PATCH - 0.1, item.z + cell));
      const slope = Math.min(1, Math.hypot(hx - h0, hz - h0) / cell / 0.45);
      return {
        x: item.x,
        z: item.z,
        ix: item.ix,
        iz: item.iz,
        ladder: ladder,
        gap: gap,
        slope: slope,
        score: combineRisk(ladder, gap, slope),
      };
    });
  }

  function meanSmallCrown(forest) {
    const small = forest.trees.filter(function (tree) { return tree.kind === "small"; });
    if (!small.length) return 0;
    const sum = small.reduce(function (total, tree) { return total + tree.crownRadius * 2; }, 0);
    return sum / small.length;
  }

  function densityNote(options, forest) {
    const crown = meanSmallCrown(forest);
    return {
      alongStep: options.alongStep,
      acrossStep: options.swath / Math.max(1, options.across - 1),
      meanSmallCrown: crown,
      gap: options.gap,
      missesSmall: options.alongStep > crown || options.swath / Math.max(1, options.across - 1) > crown,
    };
  }

  function analyze(forest, density, lines) {
    const scanned = scan(forest, density, lines);
    const classified = classify(scanned.points, 2);
    const model = chm(classified, 2);
    const peaks = segment(model, 2, 1);
    const score = scoreTrees(forest, peaks);
    const riskCells = risk(classified, model);
    return {
      scan: scanned,
      classified: classified,
      model: model,
      peaks: peaks,
      score: score,
      risk: riskCells,
      note: densityNote(scanned.options, forest),
    };
  }

  return {
    PATCH: PATCH,
    SWATH: SWATH,
    MATURE: MATURE,
    SMALL: SMALL,
    hashString: hashString,
    terrainHeight: terrainHeight,
    grow: grow,
    scanOptions: scanOptions,
    flightPath: flightPath,
    scan: scan,
    classify: classify,
    chm: chm,
    segment: segment,
    scoreTrees: scoreTrees,
    combineRisk: combineRisk,
    risk: risk,
    densityNote: densityNote,
    analyze: analyze,
  };
});
