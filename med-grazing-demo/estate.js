// An illustrative browser model of Mediterranean multi-use grazing, inspired by
// Pardini, Argenti, Staglianò, and Sabatini (1999), "Grazing system management
// for land multiple-use in an Italian Mediterranean environment." Seasonal
// growth, browsing, and fire-spread figures on this page are not measured
// field coefficients from that paper.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MedGrazing = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const PARCELS = [
    { id: 'pasture', name: 'Open Pasture', grazeable: true },
    { id: 'forest', name: 'Oak/Pine Forest Understory', grazeable: true },
    { id: 'firebreak', name: 'Grazed Firebreak Strips', grazeable: true },
    { id: 'maquis', name: 'Maquis/Shrub Edge', grazeable: true },
  ];
  const STRATEGIES = {
    abandonment: { id: 'abandonment', name: 'Abandonment', stocking: 0 },
    continuous: { id: 'continuous', name: 'Continuous Grazing', stocking: 0.55 },
    rotation: { id: 'rotation', name: 'Seasonal Rotation', stocking: 0.42 },
    firebreak: { id: 'firebreak', name: 'Multi-Use Firebreak Priority', stocking: 0.48 },
  };
  const HERDS = {
    sheep: { id: 'sheep', name: 'Sheep', grass: 0.72, shrub: 0.58 },
    cattle: { id: 'cattle', name: 'Cattle', grass: 1.05, shrub: 0.18 },
    mixed: { id: 'mixed', name: 'Mixed', grass: 0.88, shrub: 0.4 },
  };
  const GROWTH = {
    Spring: { grass: 0.3, shrub: 0.05, dry: -0.22 },
    Summer: { grass: -0.08, shrub: 0.03, dry: 0.34 },
    Autumn: { grass: 0.16, shrub: 0.04, dry: -0.1 },
    Winter: { grass: 0.05, shrub: 0.015, dry: -0.06 },
  };
  const GRID_W = 36;
  const GRID_H = 22;

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function parcelById(id) {
    return PARCELS.find(function (p) { return p.id === id; });
  }

  function blankParcel(id) {
    const start = {
      pasture: { grass: 0.72, shrub: 0.12, soil: 0.08, dry: 0.18 },
      forest: { grass: 0.48, shrub: 0.22, soil: 0.1, dry: 0.2 },
      firebreak: { grass: 0.64, shrub: 0.1, soil: 0.12, dry: 0.16 },
      maquis: { grass: 0.28, shrub: 0.62, soil: 0.1, dry: 0.34 },
    }[id];
    return {
      id: id,
      grass: start.grass,
      shrub: start.shrub,
      soil: start.soil,
      dry: start.dry,
      fuel: 0,
      burned: 0,
    };
  }

  function fuelOf(parcel) {
    const dryGrass = parcel.grass * parcel.dry;
    const shrubFuel = parcel.shrub * (0.55 + 0.45 * parcel.dry);
    const litter = parcel.id === 'forest' ? parcel.shrub * 0.25 + dryGrass * 0.35 : 0;
    return clamp(dryGrass * 0.7 + shrubFuel * 0.85 + litter, 0, 1);
  }

  function refreshFuel(parcel) {
    parcel.fuel = fuelOf(parcel);
    parcel.soil = clamp(1 - parcel.grass * 0.72 - parcel.shrub * 0.55, 0, 1);
    return parcel;
  }

  function createState(opts) {
    opts = opts || {};
    const strategy = STRATEGIES[opts.strategy] ? opts.strategy : 'rotation';
    const herd = HERDS[opts.herd] ? opts.herd : 'mixed';
    const stocking = opts.stocking == null ? STRATEGIES[strategy].stocking : Number(opts.stocking);
    const parcels = {};
    PARCELS.forEach(function (p) {
      parcels[p.id] = refreshFuel(blankParcel(p.id));
    });
    return {
      year: 1,
      seasonIndex: 0,
      season: SEASONS[0],
      viewSeason: SEASONS[0],
      viewYear: 1,
      strategy: strategy,
      herd: herd,
      stocking: clamp(stocking, 0, 1.4),
      parcels: parcels,
      history: [],
      fire: null,
      lastFire: null,
    };
  }

  function applyPreset(state, strategyId) {
    const preset = STRATEGIES[strategyId] || STRATEGIES.rotation;
    state.strategy = preset.id;
    if (preset.id === 'abandonment') state.stocking = 0;
    else if (state.stocking === 0) state.stocking = preset.stocking;
    return state;
  }

  function allocation(state) {
    const season = state.season;
    const strategy = state.strategy;
    const stock = state.stocking;
    const weights = { pasture: 0, forest: 0, firebreak: 0, maquis: 0 };
    if (strategy === 'abandonment' || stock <= 0.001) return weights;

    if (strategy === 'continuous') {
      weights.pasture = 0.46;
      weights.forest = 0.22;
      weights.firebreak = 0.18;
      weights.maquis = 0.14;
    } else if (strategy === 'rotation') {
      if (season === 'Spring') {
        weights.pasture = 0.62;
        weights.maquis = 0.18;
        weights.firebreak = 0.14;
        weights.forest = 0.06;
      } else if (season === 'Summer') {
        weights.firebreak = 0.48;
        weights.forest = 0.28;
        weights.pasture = 0.16;
        weights.maquis = 0.08;
      } else if (season === 'Autumn') {
        weights.pasture = 0.5;
        weights.maquis = 0.22;
        weights.firebreak = 0.18;
        weights.forest = 0.1;
      } else {
        weights.forest = 0.46;
        weights.pasture = 0.28;
        weights.firebreak = 0.16;
        weights.maquis = 0.1;
      }
    } else {
      weights.firebreak = season === 'Summer' ? 0.52 : 0.34;
      weights.forest = season === 'Winter' || season === 'Summer' ? 0.28 : 0.16;
      weights.pasture = 0.28;
      weights.maquis = 0.1;
      if (season === 'Spring') {
        weights.pasture = 0.4;
        weights.firebreak = 0.32;
        weights.forest = 0.14;
        weights.maquis = 0.14;
      }
    }
    return weights;
  }

  function grazeParcel(parcel, pressure, herd) {
    const eatGrass = pressure * herd.grass;
    const eatShrub = pressure * herd.shrub * (parcel.id === 'maquis' || parcel.id === 'forest' ? 1.15 : 0.85);
    parcel.grass = clamp(parcel.grass - eatGrass * 0.42, 0.02, 1);
    parcel.shrub = clamp(parcel.shrub - eatShrub * 0.38, 0.01, 1);
    if (pressure > 0.85) {
      parcel.grass = clamp(parcel.grass - 0.08, 0.02, 1);
      parcel.soil = clamp(parcel.soil + 0.1, 0, 1);
    }
    refreshFuel(parcel);
  }

  function growParcel(parcel, season) {
    const g = GROWTH[season];
    const open = 1 - parcel.shrub * 0.55;
    parcel.grass = clamp(parcel.grass + g.grass * open * (parcel.id === 'maquis' ? 0.45 : 1), 0.02, 1);
    const shrubPush = g.shrub * (parcel.grass < 0.35 ? 1.35 : 1) * (parcel.id === 'forest' ? 0.7 : 1);
    parcel.shrub = clamp(parcel.shrub + shrubPush, 0.01, 0.98);
    if (parcel.id === 'maquis') parcel.shrub = clamp(parcel.shrub + 0.03, 0.01, 0.98);
    parcel.dry = clamp(parcel.dry + g.dry, 0.05, 0.98);
    if (parcel.burned > 0) {
      parcel.burned = clamp(parcel.burned - (season === 'Autumn' || season === 'Winter' ? 0.28 : 0.12), 0, 1);
      parcel.grass = clamp(parcel.grass + 0.04, 0.02, 1);
    }
    refreshFuel(parcel);
  }

  function snapshotScores(state) {
    const p = state.parcels;
    const forage = (p.pasture.grass * 0.5 + p.firebreak.grass * 0.25 + p.forest.grass * 0.15 + p.maquis.grass * 0.1);
    const livestock = clamp(forage * (0.35 + state.stocking * 0.9) * (state.strategy === 'abandonment' ? 0.05 : 1), 0, 1);
    const meanFuel = (p.pasture.fuel + p.forest.fuel + p.firebreak.fuel + p.maquis.fuel) / 4;
    const firebreakHold = 1 - p.firebreak.fuel;
    const understory = 1 - p.forest.fuel;
    const safety = clamp(0.18 + firebreakHold * 0.38 + understory * 0.22 + (1 - meanFuel) * 0.28, 0, 1);
    const mosaic = 1 - Math.abs(p.pasture.shrub - 0.18) - Math.abs(p.forest.shrub - 0.28) * 0.6;
    const overgraze = state.stocking > 0.85 ? (state.stocking - 0.85) * 0.8 : 0;
    const bare = (p.pasture.soil + p.forest.soil + p.firebreak.soil) / 3;
    const wood = clamp(0.72 - overgraze - p.forest.soil * 0.45 - (state.strategy === 'continuous' && state.stocking > 0.6 ? 0.18 : 0) + (state.season === 'Winter' && state.strategy === 'rotation' ? 0.04 : 0), 0, 1);
    const biodiversity = clamp(0.28 + mosaic * 0.28 + wood * 0.28 - bare * 0.35 - (p.maquis.shrub > 0.85 ? 0.12 : 0) + (state.stocking > 0.15 && state.stocking < 0.7 ? 0.12 : 0), 0, 1);
    const multi = clamp(livestock * 0.28 + safety * 0.3 + biodiversity * 0.22 + wood * 0.2, 0, 1);
    return {
      forage: forage,
      livestock: livestock,
      safety: safety,
      biodiversity: biodiversity,
      woodland: wood,
      multi: multi,
      meanFuel: meanFuel,
    };
  }

  function stepSeason(state) {
    PARCELS.forEach(function (p) {
      growParcel(state.parcels[p.id], state.season);
    });
    const weights = allocation(state);
    const herd = HERDS[state.herd];
    PARCELS.forEach(function (p) {
      const pressure = state.stocking * (weights[p.id] || 0) * 2.15;
      if (pressure > 0) grazeParcel(state.parcels[p.id], pressure, herd);
      else refreshFuel(state.parcels[p.id]);
    });
    if (state.season === 'Summer') {
      PARCELS.forEach(function (p) {
        state.parcels[p.id].dry = clamp(state.parcels[p.id].dry + 0.08, 0.05, 0.99);
        refreshFuel(state.parcels[p.id]);
      });
    }
    state.fire = null;
    state.viewSeason = state.season;
    state.viewYear = state.year;
    const scores = snapshotScores(state);
    state.history.push({
      year: state.year,
      season: state.season,
      multi: scores.multi,
      livestock: scores.livestock,
      safety: scores.safety,
      biodiversity: scores.biodiversity,
    });
    if (state.history.length > 48) state.history.shift();
    state.seasonIndex = (state.seasonIndex + 1) % 4;
    if (state.seasonIndex === 0) state.year += 1;
    state.season = SEASONS[state.seasonIndex];
    return state;
  }

  function cellParcel(x, y) {
    if (x <= 4 || y <= 2 || y >= GRID_H - 3) return 'maquis';
    if (x === 14 || x === 15 || y === 10 || y === 11) return 'firebreak';
    if (x < 14) return 'pasture';
    return 'forest';
  }

  function buildGrid(state) {
    const cells = [];
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const id = cellParcel(x, y);
        const parcel = state.parcels[id];
        cells.push({
          x: x,
          y: y,
          parcel: id,
          fuel: parcel.fuel,
          grass: parcel.grass,
          shrub: parcel.shrub,
          dry: parcel.dry,
          burning: false,
          burned: parcel.burned > 0.4,
        });
      }
    }
    return cells;
  }

  function ignite(state, origin) {
    const summerish = state.season === 'Summer' || state.parcels.pasture.dry > 0.55;
    const cells = buildGrid(state);
    const start = origin || { x: 1, y: 6 };
    let lit = 0;
    for (let y = start.y - 2; y <= start.y + 2; y++) {
      if (y < 0 || y >= GRID_H) continue;
      const idx = y * GRID_W + start.x;
      if (!cells[idx]) continue;
      cells[idx].burning = true;
      cells[idx].fuel = Math.max(cells[idx].fuel, summerish ? 0.55 : 0.28);
      lit += 1;
    }
    state.fire = {
      cells: cells,
      tick: 0,
      burning: lit,
      burned: 0,
      contained: false,
      crossedFirebreak: false,
      reachedForest: false,
      summerish: summerish,
      done: false,
    };
    return state.fire;
  }

  function neighbors(x, y) {
    return [
      [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1],
      [x + 1, y + 1], [x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1],
    ];
  }

  function stepFire(state) {
    const fire = state.fire;
    if (!fire || fire.done) return fire;
    const next = fire.cells.map(function (c) { return Object.assign({}, c); });
    let ignited = 0;
    fire.cells.forEach(function (cell) {
      if (!cell.burning) return;
      neighbors(cell.x, cell.y).forEach(function (pair) {
        const nx = pair[0];
        const ny = pair[1];
        if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) return;
        const dest = next[ny * GRID_W + nx];
        if (dest.burning || dest.burned) return;
        const barrier = dest.parcel === 'firebreak' && dest.fuel < 0.34;
        const understoryClear = dest.parcel === 'forest' && dest.fuel < 0.36;
        let chance = dest.fuel * (fire.summerish ? 1.05 : 0.5) * (dest.dry > 0.45 ? 1.1 : 0.75);
        if (dest.parcel === 'maquis' && fire.summerish) chance = Math.max(chance, 0.62);
        if (barrier || understoryClear) return;
        if (chance > 0.3) {
          dest.burning = true;
          ignited += 1;
          if (dest.parcel === 'forest') fire.reachedForest = true;
          if (cell.parcel === 'firebreak' || dest.parcel === 'forest' && cell.parcel === 'pasture') {
            fire.crossedFirebreak = dest.parcel === 'forest';
          }
        }
      });
    });
    let burning = 0;
    let burned = 0;
    next.forEach(function (cell, i) {
      if (fire.cells[i].burning) {
        cell.burning = false;
        cell.burned = true;
        burned += 1;
      } else if (cell.burning) {
        burning += 1;
      }
      if (cell.burned) burned += fire.cells[i].burned ? 0 : 0;
    });
    burning = next.filter(function (c) { return c.burning; }).length;
    burned = next.filter(function (c) { return c.burned; }).length;
    fire.cells = next;
    fire.tick += 1;
    fire.burning = burning;
    fire.burned = burned;
    fire.crossedFirebreak = next.some(function (c) {
      return c.parcel === 'forest' && c.burned;
    }) && next.some(function (c) {
      return c.parcel === 'pasture' && c.burned;
    });
    fire.reachedForest = next.some(function (c) { return c.parcel === 'forest' && (c.burned || c.burning); });
    if (burning === 0 || fire.tick > 48) {
      fire.done = true;
      fire.contained = !fire.reachedForest || burned < GRID_W * GRID_H * 0.28;
      PARCELS.forEach(function (p) {
        const subset = next.filter(function (c) { return c.parcel === p.id; });
        const share = subset.filter(function (c) { return c.burned; }).length / subset.length;
        state.parcels[p.id].burned = share;
        if (share > 0.15) {
          state.parcels[p.id].grass = clamp(state.parcels[p.id].grass * (1 - share * 0.7), 0.02, 1);
          state.parcels[p.id].shrub = clamp(state.parcels[p.id].shrub * (1 - share * 0.55), 0.01, 1);
          refreshFuel(state.parcels[p.id]);
        }
      });
      state.lastFire = {
        burned: burned,
        reachedForest: fire.reachedForest,
        contained: fire.contained,
        share: burned / next.length,
      };
    }
    return fire;
  }

  function runFire(state) {
    ignite(state);
    while (state.fire && !state.fire.done) stepFire(state);
    return state.lastFire;
  }

  function describe(state) {
    const scores = snapshotScores(state);
    const bits = [];
    bits.push((state.viewSeason || state.season) + ', year ' + (state.viewYear || state.year) + '.');
    bits.push(STRATEGIES[state.strategy].name + ' at ' + state.stocking.toFixed(2) + ' LU/ha, ' + HERDS[state.herd].name.toLowerCase() + '.');
    if (state.strategy === 'abandonment' || state.stocking < 0.08) {
      bits.push('No herd is on the estate. Shrubs and dry fuel keep climbing.');
    } else if (state.stocking > 0.9) {
      bits.push('Stocking is heavy. Cover thins and woodland regeneration suffers.');
    } else if (state.strategy === 'firebreak') {
      bits.push('The herd is keeping the firebreak strips short before the other parcels.');
    } else if (state.strategy === 'rotation') {
      bits.push('The herd follows the season: pasture in the flush, firebreaks and forest when the grass is dry.');
    }
    if (state.lastFire) {
      bits.push(state.lastFire.reachedForest
        ? 'The last spark reached the forest understory.'
        : 'The last spark stayed out of the forest understory.');
    }
    return { text: bits.join(' '), scores: scores };
  }

  return {
    SEASONS: SEASONS,
    PARCELS: PARCELS,
    STRATEGIES: STRATEGIES,
    HERDS: HERDS,
    GRID_W: GRID_W,
    GRID_H: GRID_H,
    createState: createState,
    applyPreset: applyPreset,
    allocation: allocation,
    stepSeason: stepSeason,
    snapshotScores: snapshotScores,
    ignite: ignite,
    stepFire: stepFire,
    runFire: runFire,
    describe: describe,
    fuelOf: fuelOf,
    cellParcel: cellParcel,
    clamp: clamp,
  };
});
