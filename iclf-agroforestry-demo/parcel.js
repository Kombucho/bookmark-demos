// Illustrative ecological/agronomic simulation of a 100-hectare farm.
// Grounded in the themes of the MDPI Agriculture Special Issue
// "Integrated Crop–Livestock Systems and Agroforestry for Sustainable
// Agriculture" (Guest Editor Dr. Caio Seiti Takiya). Equations on this
// page are a browser sandbox, not field coefficients from a published paper.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IclfParcel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const AREA_HA = 100;
  const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const PRESETS = {
    monoculture: {
      id: 'monoculture',
      name: 'Monoculture Crop',
      shade: 0,
      stocking: 0,
      noTill: false,
      trees: false,
      forageShare: 0,
    },
    pasture: {
      id: 'pasture',
      name: 'Open Pasture',
      shade: 0,
      stocking: 1.6,
      noTill: false,
      trees: false,
      forageShare: 1,
    },
    icls: {
      id: 'icls',
      name: 'ICLS (Crop–Livestock Rotation)',
      shade: 0,
      stocking: 1.15,
      noTill: true,
      trees: false,
      forageShare: 0.45,
    },
    iclf: {
      id: 'iclf',
      name: 'ICLF (Crop–Livestock–Forestry)',
      shade: 24,
      stocking: 1.0,
      noTill: true,
      trees: true,
      forageShare: 0.4,
    },
  };

  const SEASON_CLIMATE = {
    Spring: { temp: 22, rh: 68, forage: 1.05, crop: 0.95 },
    Summer: { temp: 31, rh: 55, forage: 0.92, crop: 1.08 },
    Autumn: { temp: 24, rh: 62, forage: 0.98, crop: 0.88 },
    Winter: { temp: 16, rh: 74, forage: 0.7, crop: 0.55 },
  };

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function createState(presetId) {
    const preset = PRESETS[presetId] || PRESETS.iclf;
    return {
      preset: preset.id,
      shade: preset.shade,
      stocking: preset.stocking,
      noTill: preset.noTill,
      season: 'Summer',
      heatwave: false,
      year: 0,
    };
  }

  function applyPreset(state, presetId) {
    const next = createState(presetId);
    next.season = state.season;
    next.heatwave = state.heatwave;
    return next;
  }

  function setControl(state, patch) {
    const next = Object.assign({}, state, patch);
    next.shade = clamp(Number(next.shade) || 0, 0, 45);
    next.stocking = clamp(Number(next.stocking) || 0, 0, 3);
    next.noTill = !!next.noTill;
    next.heatwave = !!next.heatwave;
    if (SEASONS.indexOf(next.season) < 0) next.season = 'Summer';
    if (!PRESETS[next.preset]) next.preset = 'iclf';
    return next;
  }

  function thiOf(tempC, rh) {
    return tempC + 0.36 * (tempC * rh / 100) + 41.2;
  }

  function shadeCooling(shade) {
    return shade * 0.12;
  }

  function yieldFactor(shade, heatwave) {
    // Moderate shade helps during heat; over-shading past ~32% cuts light.
    const sweet = heatwave ? 26 : 18;
    const width = heatwave ? 16 : 20;
    const light = 1 - Math.max(0, shade - 32) * 0.028;
    const heatHelp = heatwave ? Math.exp(-Math.pow((shade - sweet) / width, 2)) * 0.22 : 0;
    const mildHelp = !heatwave && shade > 0 ? Math.exp(-Math.pow((shade - sweet) / width, 2)) * 0.06 : 0;
    return clamp((0.92 + heatHelp + mildHelp) * light, 0.35, 1.2);
  }

  function metrics(state) {
    const climate = SEASON_CLIMATE[state.season];
    const heatBump = state.heatwave ? 6.5 : 0;
    const drought = state.heatwave ? 0.78 : 1;
    const airTemp = climate.temp + heatBump - shadeCooling(state.shade);
    const thi = thiOf(airTemp, climate.rh);
    const comfort = thi < 72 ? 'comfortable' : thi < 79 ? 'mild stress' : thi < 89 ? 'stress' : 'severe';
    const comfortScore = clamp(100 - Math.max(0, thi - 68) * 4.2, 8, 100);

    const yf = yieldFactor(state.shade, state.heatwave);
    const cover = state.noTill ? 1.08 : 0.94;
    const forage = 8.4 * climate.forage * yf * drought * cover * (state.stocking > 0 || state.preset !== 'monoculture' ? 1 : 0.15);
    const cropShare = state.preset === 'pasture' ? 0.08 : state.preset === 'monoculture' ? 1 : 0.55;
    const crop = 6.1 * climate.crop * yf * drought * cover * cropShare * (1 - state.shade / 180);
    const overgraze = state.stocking > 2.1 ? (state.stocking - 2.1) * 0.18 : 0;
    const forageNet = Math.max(0.4, forage * (1 - overgraze));

    const enteric = state.stocking * 1.85;
    const n2o = state.stocking * (state.noTill ? 0.22 : 0.31) + (state.preset === 'monoculture' ? 0.28 : 0.12);
    const treeSeq = (state.shade / 45) * 2.4;
    const soilSeq = (state.noTill ? 0.55 : 0.12) + (state.shade / 45) * 0.35 + (state.stocking > 0 && state.stocking < 1.8 ? 0.18 : 0);
    const ghg = enteric + n2o - treeSeq - soilSeq;

    const products = (crop > 1 ? 1 : 0) + (state.stocking > 0.2 ? 1 : 0) + (state.shade > 8 ? 1 : 0);
    const shock = state.heatwave ? (state.shade > 12 ? 0.18 : 0.42) : 0.08;
    const income = clamp(38 + products * 16 + forageNet * 1.4 + crop * 2.1 - shock * 40 - overgraze * 20, 12, 96);

    return {
      areaHa: AREA_HA,
      airTemp: Math.round(airTemp * 10) / 10,
      thi: Math.round(thi * 10) / 10,
      comfort: comfort,
      comfortScore: Math.round(comfortScore),
      forage: Math.round(forageNet * 100) / 100,
      crop: Math.round(crop * 100) / 100,
      yieldIndex: Math.round(((forageNet + crop) / 12) * 100),
      enteric: Math.round(enteric * 100) / 100,
      n2o: Math.round(n2o * 100) / 100,
      sequestration: Math.round((treeSeq + soilSeq) * 100) / 100,
      ghg: Math.round(ghg * 100) / 100,
      income: Math.round(income),
      yieldFactor: Math.round(yf * 1000) / 1000,
    };
  }

  function socSeries(state) {
    const years = [];
    let soc = 38;
    const m = metrics(state);
    const annual = (state.noTill ? 0.85 : 0.18)
      + (state.shade / 45) * 0.7
      + (state.stocking > 0.3 && state.stocking < 1.9 ? 0.35 : 0)
      - (state.stocking > 2.2 ? 0.4 : 0)
      - (state.heatwave ? 0.12 : 0)
      - (state.preset === 'monoculture' && !state.noTill ? 0.25 : 0);
    for (let y = 0; y <= 10; y += 1) {
      years.push({
        year: y,
        soc: Math.round(soc * 10) / 10,
        ghg: Math.round((m.ghg - annual * 0.15 * y) * 100) / 100,
      });
      soc = clamp(soc + annual, 22, 78);
    }
    return years;
  }

  function yieldCurve(state) {
    const points = [];
    for (let shade = 0; shade <= 45; shade += 3) {
      const probe = setControl(state, { shade: shade });
      const m = metrics(probe);
      points.push({ shade: shade, forage: m.forage, crop: m.crop, index: m.yieldIndex });
    }
    return points;
  }

  function parcelLayout(state) {
    const alleys = state.shade <= 0 ? 0 : Math.round(3 + state.shade / 8);
    const cattle = Math.round(state.stocking * 6);
    return {
      alleys: alleys,
      cattle: cattle,
      cropBands: state.preset === 'pasture' ? 1 : 4,
      forageBands: state.preset === 'monoculture' ? 0 : 3,
      roots: state.shade > 0 ? [0.4, 0.9, 1.6, 2.4] : [0.25, 0.55],
      socDepth: 0.18 + (state.noTill ? 0.08 : 0) + state.shade / 400,
    };
  }

  function picture(state) {
    return {
      metrics: metrics(state),
      soc: socSeries(state),
      curve: yieldCurve(state),
      layout: parcelLayout(state),
      preset: PRESETS[state.preset],
    };
  }

  return {
    AREA_HA: AREA_HA,
    SEASONS: SEASONS,
    PRESETS: PRESETS,
    createState: createState,
    applyPreset: applyPreset,
    setControl: setControl,
    thiOf: thiOf,
    yieldFactor: yieldFactor,
    metrics: metrics,
    socSeries: socSeries,
    yieldCurve: yieldCurve,
    parcelLayout: parcelLayout,
    picture: picture,
  };
});
