// Figures from USDA ERS, Vegetables and Pulses Outlook: December 2026
// (VGS-380, 17 December 2026). What-if acreage, yield, and El Niño outputs
// on this page are a browser model, not ERS forecasts.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.VeggiePulses = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const REPORT = {
    id: 'VGS-380',
    date: '17 December 2026',
    authors: 'Wilma V. Davis, Catharine Weber, Helen Wakefield, and Seth Wechsler',
    title: 'Vegetables and Pulses Outlook: December 2026',
  };

  const FRESH = [
    {
      id: 'iceberg',
      name: 'Iceberg lettuce',
      shipments: 2.9,
      price: 9.6,
      plotted: true,
      story: 'October–November 2026 total shipments rose 2.9 percent from the same months of 2025, and shipping-point prices rose 9.6 percent. Both series moved up together.',
    },
    {
      id: 'romaine',
      name: 'Romaine lettuce',
      shipments: -17.9,
      price: -29.0,
      plotted: true,
      story: 'Romaine shipments fell 17.9 percent and shipping-point prices fell 29.0 percent. October supplies tightened in California, then Arizona took the lead by mid-November. Conventional prices later dropped roughly 75 percent from their late-October peaks.',
    },
    {
      id: 'broccoli',
      name: 'Broccoli',
      shipments: 16.5,
      price: -41.0,
      plotted: true,
      story: 'Broccoli shipments rose 16.5 percent while shipping-point prices fell 41.0 percent. More volume arrived with a much lower price.',
    },
    {
      id: 'cauliflower',
      name: 'Cauliflower',
      shipments: 0.3,
      price: -22.6,
      plotted: true,
      story: 'Total cauliflower shipments rose 0.3 percent. A drop in import shipments nearly offset the domestic increase. Shipping-point prices fell 22.6 percent.',
    },
    {
      id: 'jalapeno',
      name: 'Jalapeño peppers',
      shipments: 14.0,
      price: 6.4,
      plotted: true,
      story: 'Jalapeño shipments rose 14.0 percent. Imports drove most of that increase. Shipping-point prices rose 6.4 percent.',
    },
    {
      id: 'roma',
      name: 'Roma (plum) tomatoes',
      shipments: null,
      price: null,
      plotted: false,
      callout: 'Reduced shipments; shipping-point prices more than doubled.',
      story: 'The report does not print a single October–November percent for Roma on the five-crop chart. It does say reduced plum shipments coincided with shipping-point prices more than doubling. Domestic plum shipments fell 35 percent in those two months.',
    },
    {
      id: 'onion',
      name: 'Yellow onions',
      shipments: null,
      price: null,
      plotted: false,
      callout: 'Yellow onion prices nearly doubled despite increased total dry onion shipments.',
      story: 'Yellow onion prices nearly doubled even though total dry onion shipments increased. January–November 2026 domestic dry onion shipments were about 9 percent above 2025. The chart callout is yellow onions; the 9 percent figure is all dry onions.',
    },
  ];

  const SECTORS = {
    peas: {
      group: 'Pulses',
      name: 'Dry edible peas',
      kind: 'report',
      lines: [
        '2026 production forecast +13 percent versus 2025.',
        'Higher yields and higher harvested acreage.',
        'NASS: 2.09 billion pounds, 1.08 million harvested acres, 1,927 pounds per acre.',
        'Grower prices through November of 2026/27 remained below year-earlier levels.',
      ],
    },
    beans: {
      group: 'Pulses',
      name: 'Dry edible beans, excluding chickpeas',
      kind: 'report',
      lines: [
        '2026 production forecast −20 percent versus 2025.',
        'Grower prices through November of 2026/27 averaged above year-earlier levels.',
        'September–November AMS average $38.56/cwt, nearly 18 percent above $32.74 a year earlier.',
      ],
    },
    lentils: {
      group: 'Pulses',
      name: 'Lentils',
      kind: 'report',
      lines: [
        '2026 production forecast −23 percent versus 2025.',
        'Lower acreage despite higher yields. Harvested acreage −38 percent; yield 1,389 lb/acre, +25 percent.',
        'Forecast production 812 million pounds.',
        'Grower prices remained below year-earlier levels.',
      ],
    },
    chickpeas: {
      group: 'Pulses',
      name: 'Chickpeas',
      kind: 'report',
      lines: [
        '2026 production forecast −15 percent versus 2025.',
        'Lower acreage despite higher yields. Harvested area 416,700 acres, −20 percent.',
        'Forecast production 585 million pounds.',
        'Large chickpea prices remained below year-earlier levels.',
      ],
    },
    tomatoes: {
      group: 'Processing',
      name: 'Processing tomatoes, California',
      kind: 'report',
      lines: [
        'Acreage at multi-decade lows: 182,000 contracted harvested acres, lowest since 1972.',
        'Yield 54.9 tons per acre, second-highest on record, 6 percent below the 2025 record of 58.4.',
        'Expected production 10.0 million tons, −10 percent versus 2025.',
        'The near-record yield cushions the acreage cut. It does not erase it.',
      ],
      baseline: { acres: 182000, yield: 54.9, output: 10.0, unit: 'million tons' },
    },
    potatoes: {
      group: 'Potatoes',
      name: 'Potatoes',
      kind: 'report',
      lines: [
        '2026 production forecast 387.8 million cwt, −7 percent year over year.',
        'National average yield 440 cwt/acre, −5 percent versus the 2025 record of 462.',
        'September–October 2026/27 fresh grower prices rose to a 3-year nominal high.',
      ],
      baseline: { acres: 387.8 / 440 * 1e6, yield: 440, output: 387.8, unit: 'million cwt' },
    },
    mushrooms: {
      group: 'Mushrooms',
      name: 'Mushrooms, 2025/26 July–June',
      kind: 'report',
      lines: [
        'Sales volume −5 percent to 636.2 million pounds.',
        'Average grower price −11 percent to $1.45 per pound.',
        'Total sales −16 percent to $921.5 million.',
        'Certified organic +10 percent to 62.4 million pounds, nearly 10 percent of volume.',
        'Fresh per-capita availability 2.2 pounds per person, −5 percent.',
      ],
    },
  };

  const EL_NINO = {
    source: 'NOAA, as cited in VGS-380',
    text: 'El Niño conditions have strengthened since spring 2026. The current event could become the strongest recorded since 1950. NOAA’s winter outlook favors above-average precipitation across much of the southern United States, including southern California and eastern Florida. Persistent wet conditions can waterlog soils and delay planting and harvesting.',
  };

  function quadrant(shipments, price) {
    if (shipments == null || price == null) return 'Callout';
    if (shipments >= 0 && price < 0) return 'Supply Glut';
    if (shipments >= 0 && price >= 0) return 'Demand Surge';
    if (shipments < 0 && price < 0) return 'Demand Slump';
    return 'Tight Supply';
  }

  function cropById(id) {
    return FRESH.find(function (c) { return c.id === id; }) || FRESH[0];
  }

  function sectorById(id) {
    return SECTORS[id] || SECTORS.peas;
  }

  function whatIf(opts) {
    opts = opts || {};
    const crop = opts.crop === 'potatoes' ? 'potatoes' : 'tomatoes';
    const base = SECTORS[crop].baseline;
    const acreage = opts.acreage == null ? 1 : Number(opts.acreage);
    const yieldFactor = opts.yieldFactor == null ? 1 : Number(opts.yieldFactor);
    const elNino = opts.elNino === 'strong' ? 'strong' : 'normal';
    const output = base.output * acreage * yieldFactor;
    const delayDays = elNino === 'strong' ? 12 : 0;
    const pricePressure = elNino === 'strong' ? 1.18 : 1;
    const delayedOutput = output * (elNino === 'strong' ? 0.94 : 1);
    return {
      crop: crop,
      unit: base.unit,
      reportOutput: base.output,
      reportAcres: base.acres,
      reportYield: base.yield,
      acreage: acreage,
      yieldFactor: yieldFactor,
      modelOutput: output,
      elNino: elNino,
      delayDays: delayDays,
      pricePressure: pricePressure,
      delayedOutput: delayedOutput,
      label: 'What-if model. Not a VGS-380 forecast.',
    };
  }

  function axisRange() {
    return { xMin: -24, xMax: 22, yMin: -48, yMax: 16 };
  }

  return {
    REPORT: REPORT,
    FRESH: FRESH,
    SECTORS: SECTORS,
    EL_NINO: EL_NINO,
    quadrant: quadrant,
    cropById: cropById,
    sectorById: sectorById,
    whatIf: whatIf,
    axisRange: axisRange,
  };
});
