// Illustrative ingredient check for a draft research definition.
// The lexicon is a keyword list for this page. It is not an FDA list.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Upf = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const NOTE = 'Illustrative keyword lexicon. Not an FDA list, and not a determination.';

  const ENTRIES = [
    {
      id: 'certified-color',
      phrases: [
        'fd&c blue no. 1', 'fd&c blue no. 2', 'fd&c green no. 3', 'fd&c red no. 3', 'fd&c red no. 40',
        'fd&c yellow no. 5', 'fd&c yellow no. 6', 'citrus red no. 2', 'citrus red 2',
        'blue 1', 'blue no. 1', 'blue 2', 'blue no. 2', 'green 3', 'green no. 3',
        'red 3', 'red no. 3', 'red 40', 'red no. 40', 'yellow 5', 'yellow no. 5', 'yellow 6', 'yellow no. 6',
        'brilliant blue', 'indigo carmine', 'fast green', 'erythrosine', 'allura red',
        'tartrazine', 'sunset yellow', 'orange b',
      ],
      prong: 'a',
      role: 'color',
      safety: false,
      cfr: '21 CFR part 74',
      label: 'Certified color',
    },
    {
      id: 'nns',
      phrases: [
        'acesulfame potassium', 'acesulfame-k', 'acesulfame k', 'acesulfame',
        'aspartame', 'sucralose', 'saccharin', 'neotame', 'advantame',
        'steviol glycosides', 'rebaudioside', 'reb a', 'stevia',
        'monk fruit', 'mogroside', 'cyclamate', 'alitame', 'thaumatin',
        'non-nutritive sweetener', 'nonnutritive sweetener',
      ],
      prong: 'a',
      role: 'sweetener-nns',
      safety: false,
      cfr: '21 CFR 170.3(o)(19)',
      label: 'Non-nutritive sweetener',
    },
    {
      id: 'preservative',
      phrases: [
        'potassium benzoate', 'sodium benzoate', 'benzoic acid',
        'potassium sorbate', 'sorbic acid',
        'calcium propionate', 'sodium propionate',
        'sodium nitrite', 'sodium nitrate',
        'sodium metabisulfite', 'potassium metabisulfite', 'sulfur dioxide', 'sodium sulfite',
        'propylparaben', 'bha', 'bht', 'tbhq', 'sulfites',
      ],
      prong: 'b',
      role: 'preservative',
      safety: false,
      cfr: '21 CFR 101.22(a)(5)',
      label: 'Chemical preservative',
    },
    {
      id: 'citric-acid',
      phrases: ['citric acid'],
      prong: 'b',
      role: 'preservative',
      safety: true,
      cfr: '21 CFR 101.22(a)(5)',
      label: 'Chemical preservative',
    },
    {
      id: 'lactic-acid',
      phrases: ['lactic acid'],
      prong: 'b',
      role: 'preservative',
      safety: true,
      cfr: '21 CFR 101.22(a)(5)',
      label: 'Chemical preservative',
    },
    {
      id: 'calcium-chloride',
      phrases: ['calcium chloride'],
      prong: 'b',
      role: 'texture',
      safety: true,
      cfr: '21 CFR 170.3(o)(10)',
      label: 'Firming agent',
    },
    {
      id: 'added-sugar',
      phrases: [
        'high fructose corn syrup', 'glucose syrup', 'corn syrup', 'cane sugar', 'brown sugar',
        'invert sugar', 'powdered sugar', 'confectioners sugar', 'maple syrup', 'rice syrup',
        'malt syrup', 'cane juice', 'sugar', 'fructose', 'dextrose', 'glucose', 'maltose',
        'sucrose', 'honey', 'molasses', 'agave', 'lactose',
      ],
      prong: 'b',
      role: 'sweetness',
      safety: false,
      cfr: '21 CFR 170.3(o)(21)',
      label: 'Added sweetener',
    },
    {
      id: 'flavor',
      phrases: [
        'artificial flavors', 'artificial flavor', 'natural flavors', 'natural flavor',
        'natural and artificial flavors', 'natural and artificial flavor',
        'yeast extract', 'vanilla extract', 'flavours', 'flavour', 'flavors', 'flavor',
      ],
      prong: 'b',
      role: 'flavor',
      safety: false,
      cfr: '21 CFR 170.3(o)(12)',
      label: 'Flavor',
    },
    {
      id: 'flavor-enhancer',
      phrases: ['monosodium glutamate', 'msg'],
      prong: 'b',
      role: 'flavor',
      safety: false,
      cfr: '21 CFR 170.3(o)(11)',
      label: 'Flavor enhancer',
    },
    {
      id: 'emulsifier',
      phrases: [
        'sodium stearoyl lactylate', 'mono and diglycerides', 'mono- and diglycerides',
        'monoglycerides', 'diglycerides', 'polysorbate 80', 'polysorbate',
        'soy lecithin', 'sunflower lecithin', 'lecithin', 'datem',
      ],
      prong: 'b',
      role: 'texture',
      safety: false,
      cfr: '21 CFR 170.3(o)(8)',
      label: 'Emulsifier',
    },
    {
      id: 'thickener',
      phrases: [
        'modified corn starch', 'modified food starch', 'locust bean gum', 'cellulose gum',
        'xanthan gum', 'guar gum', 'gellan gum', 'carrageenan', 'pectin', 'gelatin', 'agar',
      ],
      prong: 'b',
      role: 'texture',
      safety: false,
      cfr: '21 CFR 170.3(o)(28)',
      label: 'Stabilizer or thickener',
    },
    {
      id: 'exempt-color',
      phrases: [
        'fruit and vegetable juice', 'vegetable juice', 'caramel color', 'beta carotene',
        'annatto', 'turmeric', 'paprika', 'beet juice',
      ],
      prong: null,
      role: 'exempt-color',
      safety: false,
      cfr: '21 CFR part 73',
      label: 'Color, not a certified color',
    },
    {
      id: 'not-preservative-salt',
      phrases: ['sea salt', 'salt'],
      prong: null,
      role: 'excluded',
      safety: false,
      cfr: '21 CFR 101.22(a)(5)',
      label: 'Salt, not a chemical preservative',
    },
    {
      id: 'not-preservative-vinegar',
      phrases: ['vinegar'],
      prong: null,
      role: 'excluded',
      safety: false,
      cfr: '21 CFR 101.22(a)(5)',
      label: 'Vinegar, not a chemical preservative',
    },
    {
      id: 'not-preservative-spice',
      phrases: ['spices', 'spice'],
      prong: null,
      role: 'excluded',
      safety: false,
      cfr: '21 CFR 101.22(a)(5)',
      label: 'Spice, not a chemical preservative',
    },
    {
      id: 'yeast',
      phrases: ['yeast'],
      prong: null,
      role: 'leavening',
      safety: false,
      cfr: '21 CFR 170.3(o)(17)',
      label: 'Leavening, not prong (b) here',
    },
    {
      id: 'ascorbic',
      phrases: ['ascorbic acid'],
      prong: null,
      role: 'nutrient',
      safety: false,
      cfr: '21 CFR 170.3(o)(20)',
      label: 'Nutrient supplement, not sweetness, flavor, or texture',
    },
  ];

  const PRESETS = [
    {
      id: 'diet-soda',
      name: 'Diet soda',
      ingredients: 'Carbonated water, caramel color, phosphoric acid, aspartame, potassium benzoate (preservative), natural flavors, citric acid, caffeine',
      exceptions: { infant: false, medical: false, healthy: false, whole: false, single: false },
    },
    {
      id: 'plain-yogurt',
      name: 'Plain Greek yogurt',
      ingredients: 'Cultured pasteurized nonfat milk, live active cultures (S. thermophilus, L. bulgaricus, L. acidophilus, Bifidus, L. casei)',
      exceptions: { infant: false, medical: false, healthy: false, whole: true, single: false },
    },
    {
      id: 'flavored-yogurt',
      name: 'Flavored yogurt',
      ingredients: 'Cultured grade A milk, sugar, strawberries, water, modified corn starch, natural flavors, pectin, citric acid, fruit and vegetable juice (for color), vitamin D',
      exceptions: { infant: false, medical: false, healthy: false, whole: false, single: false },
    },
    {
      id: 'bread',
      name: 'Sliced bread',
      ingredients: 'Enriched flour (wheat flour, malted barley flour, niacin, reduced iron, thiamin mononitrate, riboflavin, folic acid), water, high fructose corn syrup, yeast, soybean oil, salt, calcium propionate (preservative), monoglycerides, sodium stearoyl lactylate, soy lecithin',
      exceptions: { infant: false, medical: false, healthy: false, whole: false, single: false },
    },
    {
      id: 'tomatoes',
      name: 'Canned tomatoes',
      ingredients: 'Tomatoes, tomato juice, salt, citric acid',
      exceptions: { infant: false, medical: false, healthy: false, whole: true, single: false },
    },
    {
      id: 'candy',
      name: 'Candy',
      ingredients: 'Sugar, corn syrup, water, citric acid, artificial flavor, Red 40, Yellow 5, Blue 1',
      exceptions: { infant: false, medical: false, healthy: false, whole: false, single: false },
    },
    {
      id: 'formula',
      name: 'Infant formula',
      ingredients: 'Water, nonfat milk, lactose, high oleic safflower oil, soy oil, coconut oil, whey protein concentrate, soy lecithin, natural flavor, ascorbic acid',
      exceptions: { infant: true, medical: false, healthy: false, whole: false, single: false },
    },
    {
      id: 'peas',
      name: 'Frozen peas',
      ingredients: 'Peas',
      exceptions: { infant: false, medical: false, healthy: false, whole: false, single: true },
    },
  ];

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const PHRASES = [];
  ENTRIES.forEach(function (entry) {
    entry.phrases.forEach(function (phrase) {
      const norm = normalize(phrase);
      if (norm) PHRASES.push({ phrase: norm, entry: entry });
    });
  });
  PHRASES.sort(function (a, b) { return b.phrase.length - a.phrase.length; });

  function splitIngredients(text) {
    const src = String(text || '').replace(/contains\s+2\s*%\s*or\s+less\s+of\s*:?/gi, '\n');
    const parts = [];
    let buf = '';
    let depth = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '(' || ch === '[') depth += 1;
      else if ((ch === ')' || ch === ']') && depth > 0) depth -= 1;
      if (depth === 0 && (ch === ',' || ch === ';' || ch === '\n')) {
        if (buf.trim()) parts.push(buf.trim());
        buf = '';
      } else {
        buf += ch;
      }
    }
    if (buf.trim()) parts.push(buf.trim());
    return parts;
  }

  function chipText(entry) {
    const safety = entry.safety ? ' · food-safety' : '';
    if (entry.prong === 'a') return entry.label + ' · prong (a) · ' + entry.cfr;
    if (entry.prong === 'b') return entry.label + ' · prong (b) · ' + entry.cfr + safety;
    return entry.label + ' · does not trigger · ' + entry.cfr;
  }

  function matchIngredient(text) {
    const norm = ' ' + normalize(text) + ' ';
    const used = [];
    const hits = [];
    const seen = Object.create(null);
    PHRASES.forEach(function (row) {
      if (seen[row.entry.id]) return;
      const needle = ' ' + row.phrase + ' ';
      const at = norm.indexOf(needle);
      if (at < 0) return;
      const start = at;
      const end = at + needle.length;
      const overlap = used.some(function (range) { return start < range.end && end > range.start; });
      if (overlap) return;
      used.push({ start: start, end: end });
      seen[row.entry.id] = true;
      hits.push({
        id: row.entry.id,
        prong: row.entry.prong,
        role: row.entry.role,
        safety: !!row.entry.safety,
        cfr: row.entry.cfr,
        label: row.entry.label,
        text: chipText(row.entry),
        phrase: row.phrase,
      });
    });
    return hits;
  }

  function flagsOf(input) {
    const src = input || {};
    return {
      infant: !!src.infant,
      medical: !!src.medical,
      healthy: !!src.healthy,
      whole: !!src.whole,
      single: !!src.single,
    };
  }

  function names(flags, pairs) {
    return pairs.filter(function (pair) { return flags[pair[0]]; }).map(function (pair) { return pair[1]; });
  }

  function evaluate(text, exceptionInput) {
    const flags = flagsOf(exceptionInput);
    const items = splitIngredients(text).map(function (line) {
      return { text: line, hits: matchIngredient(line) };
    });
    const hits = items.reduce(function (all, item) { return all.concat(item.hits); }, []);
    const hitsA = hits.filter(function (hit) { return hit.prong === 'a'; });
    const hitsB = hits.filter(function (hit) { return hit.prong === 'b'; });
    const notes = hits.filter(function (hit) { return !hit.prong; });
    const broad = names(flags, [
      ['infant', 'infant formula'],
      ['medical', 'medical food'],
      ['healthy', 'meets the FDA “healthy” definition (21 CFR 101.65)'],
    ]);
    const narrow = names(flags, [
      ['whole', 'a whole food or combination of whole foods'],
      ['single', 'a single-ingredient food'],
    ]);
    const trace = [];
    trace.push('The draft starts from a processed food, FFDCA section 201(gg). This page only reads the ingredient list against a bundled lexicon.');
    if (!items.length) {
      trace.push('There is no ingredient list to check.');
      return {
        items: [],
        hitsA: [],
        hitsB: [],
        notes: [],
        flags: flags,
        verdict: 'empty',
        headline: 'No ingredient list',
        summary: 'Paste or pick a label.',
        trace: trace,
      };
    }
    trace.push('Parsed ' + items.length + (items.length === 1 ? ' line.' : ' lines.'));
    if (hitsA.length) {
      trace.push('Prong (a) matches: ' + uniqueLabels(hitsA) + '. Prong (a) is a certified color (21 CFR part 74) or a non-nutritive sweetener (21 CFR 170.3(o)(19)).');
    } else {
      trace.push('Prong (a): no certified color and no non-nutritive sweetener in this lexicon.');
    }
    if (hitsB.length) {
      trace.push('Prong (b) matches: ' + uniqueLabels(hitsB) + '. Prong (b) is a chemical preservative (21 CFR 101.22(a)(5)) or an added ingredient whose functional effect imparts sweetness, flavor, or texture.');
    } else {
      trace.push('Prong (b): no chemical preservative and no sweetness, flavor, or texture ingredient in this lexicon.');
    }
    if (notes.length) {
      trace.push('Noted, and not counted as a prong: ' + uniqueLabels(notes) + '.');
    }
    trace.push('Lines with no chip are absent from this lexicon. That is not a finding that the ingredient is exempt.');

    let verdict = 'not';
    let headline = 'Not ultra-processed';
    let summary = '';

    if (hitsA.length) {
      verdict = 'upf';
      headline = 'Ultra-processed';
      summary = 'Prong (a) is met. Exceptions apply only to prong (b), so they do not change this result.';
      if (broad.length || narrow.length) {
        trace.push('Checked: ' + broad.concat(narrow).join('; ') + '. Exceptions in the draft apply only to prong (b). They do not lift a certified color or a non-nutritive sweetener.');
      } else {
        trace.push('No exception is checked. Exceptions would not lift prong (a) anyway. They apply only to prong (b).');
      }
    } else if (!hitsB.length) {
      verdict = 'not';
      headline = 'Not ultra-processed';
      summary = 'Nothing in this list matches prong (a) or prong (b) in the lexicon.';
      if (broad.length || narrow.length) {
        trace.push('An exception is checked, and it is not needed: there is no prong (b) match to rescue. Exceptions apply only to prong (b).');
      } else {
        trace.push('No exception is checked, and none is needed for this list.');
      }
    } else if (broad.length) {
      verdict = 'not';
      headline = 'Not ultra-processed';
      summary = 'Prong (b) is met, and the exception you checked applies to prong (b) only.';
      trace.push(broad.join('; ') + ' rescues prong (b). There is no prong (a) match. The exception does not reach prong (a), and there is nothing there to reach.');
    } else if (narrow.length && hitsB.every(function (hit) { return hit.safety; })) {
      verdict = 'not';
      headline = 'Not ultra-processed';
      summary = 'Prong (b) is met only by ingredients this lexicon marks as food-safety, and a whole-food or single-ingredient exception is checked.';
      trace.push(narrow.join('; ') + ' can keep ingredients necessary for food safety. Every prong (b) match here is marked that way (' + uniqueLabels(hitsB) + '). The exception still applies only to prong (b).');
    } else if (narrow.length) {
      verdict = 'upf';
      headline = 'Ultra-processed';
      const blocking = hitsB.filter(function (hit) { return !hit.safety; });
      summary = 'A whole-food or single-ingredient exception is checked, and it does not cover every prong (b) match.';
      trace.push(narrow.join('; ') + ' excuses only ingredients marked here as food-safety. Still in prong (b): ' + uniqueLabels(blocking) + '. Exceptions do not apply to prong (a), and they do not erase these other prong (b) ingredients.');
    } else {
      verdict = 'upf';
      headline = 'Ultra-processed';
      summary = 'Prong (b) is met, and no exception is checked.';
      trace.push('Exceptions apply only to prong (b). None is checked, so prong (b) stands. A whole or single-ingredient exception would still leave any prong (b) ingredient that is not marked as food-safety.');
    }

    trace.push(verdict === 'upf' ? 'Verdict: ultra-processed for this illustration.' : 'Verdict: not ultra-processed for this illustration.');

    return {
      items: items,
      hitsA: hitsA,
      hitsB: hitsB,
      notes: notes,
      flags: flags,
      verdict: verdict,
      headline: headline,
      summary: summary,
      trace: trace,
    };
  }

  function uniqueLabels(hits) {
    const seen = Object.create(null);
    const out = [];
    hits.forEach(function (hit) {
      const key = hit.label + ' ' + hit.cfr;
      if (seen[key]) return;
      seen[key] = true;
      out.push(hit.label + ' (' + hit.cfr + ')');
    });
    return out.join('; ');
  }

  function preset(id) {
    for (let i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].id === id) return PRESETS[i];
    }
    return null;
  }

  return {
    NOTE: NOTE,
    ENTRIES: ENTRIES,
    PRESETS: PRESETS,
    normalize: normalize,
    splitIngredients: splitIngredients,
    matchIngredient: matchIngredient,
    evaluate: evaluate,
    preset: preset,
  };
});
