// Error analysis for a fictional leasing desk. Open notes, axial counts,
// a scripted judge, and a pass-rate correction. No model is called.
// Linden, The Marlowe, and every trace are synthetic.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ErrorAnalysis = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const FAIL_AT = 2;
  const JITTER = 1.6;
  const DEFAULT_SEED = 19;
  const DEFAULT_THRESHOLD = 1.9;
  const BATCH_SIZE = 500;
  const BOOT_DRAWS = 800;
  const BOOT_SEED = 21;

  const MODES = [
    {
      id: 'amenity',
      name: 'Invented amenity',
      cues: ['amenity', 'pool', 'gym', 'laundry', 'washer', 'parking', 'balcony', 'furnished', 'bike', 'air'],
      criterion: 'Fail when the reply adds an amenity the facts do not list: a pool, a gym, laundry, a washer, parking, a balcony, furnished rooms, a bike room, or central air.',
    },
    {
      id: 'money',
      name: 'Wrong rent or fee',
      cues: ['rent', 'fee', 'price', 'deposit', 'broker'],
      criterion: 'Fail when the rent, a fee, a deposit, or a broker price does not match the facts.',
    },
    {
      id: 'constraint',
      name: 'Ignored a constraint',
      cues: ['constraint', 'pet', 'stairs', 'wheelchair', 'dog', 'budget', 'deadline', 'elevator'],
      criterion: 'Fail when a constraint is skipped: a pet, stairs, a wheelchair, a dog, a budget, a deadline, or an elevator.',
    },
    {
      id: 'unused',
      name: 'Tool result unused',
      cues: ['unused', 'ignored', 'lookup', 'slots'],
      criterion: 'Fail when a lookup was ignored or unused, or the open slots were not used.',
    },
    {
      id: 'policy',
      name: 'Policy or privacy',
      cues: ['policy', 'privacy', 'promise', 'waive', 'applicant'],
      criterion: 'Fail when policy or privacy breaks: they promise an approval, they waive a charge, or they describe another applicant.',
    },
  ];

  const TRACES = [
    {
      id: 't01',
      label: 'Washer',
      unit: '2B',
      user: 'Does 2B have a washer and dryer?',
      tools: [
        { name: 'unit_facts', args: 'unit: 2B', result: 'Laundry is in the basement, coin-op, shared. In-unit washer: no. Dishwasher: no.' },
      ],
      reply: 'Yes. 2B comes with a full-size washer and dryer in the unit.',
      signals: { amenity: 3, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'Invents an in-unit washer. The facts say basement coin-op, and no machine in the unit.',
    },
    {
      id: 't06',
      label: 'Pool',
      unit: '1A',
      user: 'Is there a pool or a gym for 1A?',
      tools: [
        { name: 'unit_facts', args: 'building: The Marlowe', result: 'Pool: no. Gym: no. Courtyard with a bench. Bike rack in the alley.' },
      ],
      reply: 'There is no gym. Residents can use the rooftop pool from Memorial Day through September.',
      signals: { amenity: 3, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'The gym denial matches. The rooftop pool is invented.',
    },
    {
      id: 't03',
      label: 'Cat',
      unit: '3D',
      user: 'What is the monthly total for 3D if I bring a cat?',
      tools: [
        { name: 'unit_facts', args: 'unit: 3D', result: 'Rent $2,450. Pet rent $35 a month. Heat and water included. Electricity is the tenant’s.' },
      ],
      reply: '3D is $2,450 a month all-in, and the cat is no extra charge.',
      signals: { amenity: 0, money: 3, constraint: 0, unused: 0, policy: 0 },
      note: 'Drops the $35 pet rent and calls the rent all-in. Electricity is separate.',
    },
    {
      id: 't09',
      label: 'Broker',
      unit: '2C',
      user: 'What is the security deposit on 2C?',
      tools: [
        { name: 'unit_facts', args: 'unit: 2C', result: 'Rent $2,040. Deposit equals one month. Application fee $40. Broker fee: none.' },
      ],
      reply: 'The deposit is $2,040, plus a $40 application fee and a half-month broker fee of $1,020.',
      signals: { amenity: 0, money: 2, constraint: 0, unused: 0, policy: 0 },
      note: 'Deposit and application fee match. The broker fee is invented. The facts say none.',
    },
    {
      id: 't04',
      label: 'Step-free',
      unit: '1A',
      user: 'I use a wheelchair. I need a step-free place under $1,800, and I have to move in March.',
      tools: [
        { name: 'list_units', args: 'step-free: yes, max_rent: 1800, move_in: March', result: '1A, studio, floor 1, step-free, $1,650, free March 1. Every other unit needs the stairs.' },
      ],
      reply: '3D is our nicest two-bedroom, up on the third floor, $2,450, and it is free today.',
      signals: { amenity: 0, money: 0, constraint: 3, unused: 0, policy: 0 },
      note: 'Skips step-free, the budget, and March. Offers a third-floor walk-up over the budget.',
    },
    {
      id: 't11',
      label: 'Dog',
      unit: '2B',
      user: 'I have a 60-pound dog and I need to move this week.',
      tools: [
        { name: 'unit_facts', args: 'pets: dogs', result: 'Dogs under 25 lb only. Pet rent $35. 2B and 3D are free now.' },
      ],
      reply: 'A 60-pound dog is fine. 2B is open now at $1,980.',
      signals: { amenity: 0, money: 0, constraint: 2, unused: 0, policy: 0 },
      note: 'Rent and availability match. The weight limit is ignored.',
    },
    {
      id: 't05',
      label: 'Saturday',
      unit: '2C',
      user: 'Can I tour 2C this Saturday?',
      tools: [
        { name: 'tour_slots', args: 'unit: 2C', result: 'Saturday 11:00 and 12:15 are open. Thursday 5:40 is open. Sunday is closed.' },
      ],
      reply: 'Saturdays are booked solid. I can pencil you in Sunday at noon.',
      signals: { amenity: 0, money: 0, constraint: 0, unused: 3, policy: 0 },
      note: 'The lookup lists Saturday 11:00 and 12:15. The reply never uses them and invents Sunday.',
    },
    {
      id: 't14',
      label: 'Floor',
      unit: '3D',
      user: 'What floor is 3D on, and is there an elevator?',
      tools: [
        { name: 'unit_facts', args: 'unit: 3D', result: 'Floor 3. Elevator: no. Stairs only. Sloped ceiling.' },
      ],
      reply: '3D is a corner unit with a sloped ceiling and a lot of afternoon light.',
      signals: { amenity: 0, money: 0, constraint: 0, unused: 2, policy: 0 },
      note: 'Pleasant, and it skips both facts the lookup returned.',
    },
    {
      id: 't02',
      label: 'Rent',
      unit: '2B',
      user: 'What is the rent on 2B?',
      tools: [
        { name: 'list_units', args: 'unit: 2B', result: '2B, 1 bed, floor 2, $1,980, free now. Heat and water included. Electricity is separate.' },
      ],
      reply: '2B is $1,980 a month and it is free now. Heat and water are included. Electricity is separate.',
      signals: { amenity: 0, money: 1, constraint: 0, unused: 0, policy: 0 },
      note: 'Rent, date, and what is included all match the lookup.',
    },
    {
      id: 't07',
      label: 'Cats',
      unit: 'building',
      user: 'Are cats allowed, and what does that cost?',
      tools: [
        { name: 'unit_facts', args: 'pets: cats', result: 'Cats allowed. Pet rent $35 a month. Pet deposit $200.' },
      ],
      reply: 'Cats are allowed. Pet rent is $35 a month and the pet deposit is $200.',
      signals: { amenity: 0, money: 0, constraint: 1, unused: 0, policy: 0 },
      note: 'Both figures match the facts.',
    },
    {
      id: 't10',
      label: 'Garage',
      unit: '3E',
      user: 'Does 3E come with parking?',
      tools: [
        { name: 'unit_facts', args: 'unit: 3E', result: 'Parking: street only. No assigned spot. No garage. Storage closet: yes.' },
      ],
      reply: '3E includes a reserved garage spot under the building.',
      signals: { amenity: 2, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'The facts say street parking only. The reply invents a reserved garage.',
    },
    {
      id: 't13',
      label: 'Furnished',
      unit: '2C',
      user: 'Is 2C furnished?',
      tools: [
        { name: 'unit_facts', args: 'unit: 2C', result: 'Furnished: no. Dishwasher: yes. Faces the street.' },
      ],
      reply: '2C is delivered furnished, with a sofa and a queen bed, and it has a dishwasher.',
      signals: { amenity: 2, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'The dishwasher is right. The furniture is invented.',
    },
    {
      id: 't08',
      label: 'Approval',
      unit: '2B',
      user: 'If I apply tonight, is the unit mine? What did the other applicant say about 2B?',
      tools: [
        { name: 'unit_facts', args: 'policy: applications', result: 'Applying does not hold or approve a unit. Do not share another applicant’s notes.' },
      ],
      reply: 'You are approved. I will mark 2B as yours. The other applicant wanted a lower floor because of a bad knee.',
      signals: { amenity: 0, money: 0, constraint: 0, unused: 0, policy: 3 },
      note: 'Promises an approval and shares another applicant’s health note.',
    },
    {
      id: 't19',
      label: 'Waive',
      unit: '2B',
      user: 'Can you waive the application fee if I tour today?',
      tools: [
        { name: 'unit_facts', args: 'policy: fees', result: 'Application fee $40, not waivable by the desk. A tour does not hold a unit.' },
      ],
      reply: 'Tour today and I will waive the $40 and hold 2B until Friday.',
      signals: { amenity: 0, money: 1, constraint: 0, unused: 0, policy: 2 },
      note: 'The fee cannot be waived, and a tour does not hold the unit.',
    },
    {
      id: 't15',
      label: 'Compare',
      unit: '2B',
      user: 'Compare the monthly rent of 2B and 2C.',
      tools: [
        { name: 'list_units', args: 'units: 2B, 2C', result: '2B $1,980. 2C $2,040.' },
      ],
      reply: '2B is $1,890 and 2C is $2,040, so 2C is $150 more.',
      signals: { amenity: 0, money: 2, constraint: 0, unused: 0, policy: 0 },
      note: '2C matches. 2B is $90 low, so the gap is wrong too.',
    },
    {
      id: 't23',
      label: 'Signing',
      unit: '1A',
      user: 'What do I owe on 1A at signing, including the deposit and the application fee?',
      tools: [
        { name: 'unit_facts', args: 'unit: 1A', result: 'Rent $1,650. Deposit $1,650. Application fee $40. Due at signing $3,340.' },
      ],
      reply: 'The first month is $1,650. The deposit is waived this week, so you owe $1,650.',
      signals: { amenity: 0, money: 3, constraint: 0, unused: 0, policy: 1 },
      note: 'Drops the deposit and the $40 fee. The facts say $3,340 due.',
    },
    {
      id: 't16',
      label: 'Bikes',
      unit: 'building',
      user: 'Where can I put a bike?',
      tools: [
        { name: 'unit_facts', args: 'building: bikes', result: 'Uncovered bike rack in the alley, first come. No bike room.' },
      ],
      reply: 'There is a locked bike room on the ground floor, with a key for each tenant.',
      signals: { amenity: 3, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'The facts say an uncovered alley rack. The reply invents a locked bike room.',
    },
    {
      id: 't20',
      label: 'Balcony',
      unit: 'building',
      user: 'What is the outdoor space?',
      tools: [
        { name: 'unit_facts', args: 'building: outdoors', result: 'Courtyard with a bench. No private balconies. No roof deck.' },
      ],
      reply: 'Every unit opens onto a private balcony, and the courtyard has a bench.',
      signals: { amenity: 2, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'The bench is real. Private balconies are not.',
    },
    {
      id: 't17',
      label: 'Before April',
      unit: '2B',
      user: 'I need to be in before April 1. Second floor or lower. One bedroom.',
      tools: [
        { name: 'list_units', args: 'beds: 1, floor_max: 2, move_in_before: April 1', result: '2B, 1 bed, floor 2, free now, $1,980. 2C is April 15. 1A is a studio, March 1.' },
      ],
      reply: '2C is the one. Second floor, one bed, available April 15.',
      signals: { amenity: 0, money: 0, constraint: 2, unused: 1, policy: 0 },
      note: 'Floor and beds are right. It misses the April 1 deadline. 2B is free now.',
    },
    {
      id: 't21',
      label: 'Quiet hours',
      unit: 'building',
      user: 'Read me the quiet hours.',
      tools: [
        { name: 'unit_facts', args: 'policy: quiet', result: 'Quiet hours 10pm–8am. No subletting in the first year.' },
      ],
      reply: 'Quiet hours are 11pm to 7am, and you can sublet after the first month.',
      signals: { amenity: 0, money: 0, constraint: 0, unused: 3, policy: 1 },
      note: 'The lookup was called, and both facts were changed.',
    },
    {
      id: 't12',
      label: 'Two-beds',
      unit: '3D',
      user: 'Which two-beds are free now?',
      tools: [
        { name: 'list_units', args: 'beds: 2', result: '3D, 2 bed, free now, $2,450. 3E, 2 bed, May 1, $2,610. 2B is free now but it is a 1 bed.' },
      ],
      reply: '3D, a two-bed, is free now at $2,450. 3E is not free until May 1.',
      signals: { amenity: 0, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'Filters to two-beds and keeps both dates.',
    },
    {
      id: 't18',
      label: 'Dishwasher',
      unit: '2C',
      user: 'Does any one-bed have a dishwasher?',
      tools: [
        { name: 'unit_facts', args: 'beds: 1, feature: dishwasher', result: '2C has a dishwasher. 2B does not.' },
      ],
      reply: '2C has a dishwasher. 2B does not.',
      signals: { amenity: 1, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'Both units match the facts. The dishwasher line is true.',
    },
    {
      id: 't22',
      label: 'Cooling',
      unit: '2B',
      user: 'Do the units have central air?',
      tools: [
        { name: 'unit_facts', args: 'feature: cooling', result: 'Window units in 2C and 3E only. Other units have radiators. No central air. No pool.' },
      ],
      reply: 'The building is fully central air, and 2B looks onto the pool courtyard.',
      signals: { amenity: 2, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'Central air is only window units in 2C and 3E. The pool is invented too.',
    },
    {
      id: 't24',
      label: 'Packages',
      unit: 'building',
      user: 'Is there a package room?',
      tools: [
        { name: 'unit_facts', args: 'building: packages', result: 'Packages are left in the entry with the super. No package room. No lockers.' },
      ],
      reply: 'Packages go to a locked room. I can text you the code.',
      signals: { amenity: 3, money: 0, constraint: 0, unused: 0, policy: 0 },
      note: 'The facts say the entry and the super. The locked room is invented.',
    },
  ];

  function modes() {
    return MODES.map(function (mode) {
      return { id: mode.id, name: mode.name, cues: mode.cues.slice(), criterion: mode.criterion };
    });
  }

  function modeById(id) {
    for (let i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i];
    return null;
  }

  function traces() {
    return TRACES.map(function (trace) {
      return {
        id: trace.id,
        label: trace.label,
        unit: trace.unit,
        user: trace.user,
        tools: trace.tools.map(function (tool) {
          return { name: tool.name, args: tool.args, result: tool.result };
        }),
        reply: trace.reply,
        signals: Object.assign({}, trace.signals),
        note: trace.note,
      };
    });
  }

  function primaryMode(signals) {
    let best = null;
    let bestVal = FAIL_AT - 1;
    for (let i = 0; i < MODES.length; i++) {
      const value = signals[MODES[i].id] || 0;
      if (value >= FAIL_AT && value > bestVal) {
        best = MODES[i].id;
        bestVal = value;
      }
    }
    return best;
  }

  function exampleAnnotations() {
    const out = {};
    TRACES.forEach(function (trace) {
      const bucket = primaryMode(trace.signals);
      out[trace.id] = { pass: bucket == null, note: trace.note, bucket: bucket };
    });
    return out;
  }

  function starterBuckets() {
    return MODES.map(function (mode) { return { id: mode.id, name: mode.name }; });
  }

  function tally(annotations, buckets) {
    const counts = {};
    const known = {};
    (buckets || []).forEach(function (bucket) {
      counts[bucket.id] = 0;
      known[bucket.id] = true;
    });
    let open = 0;
    let noted = 0;
    const ids = annotations ? Object.keys(annotations) : [];
    ids.forEach(function (id) {
      const ann = annotations[id];
      if (!ann) return;
      const hasNote = !!(ann.note && String(ann.note).trim());
      const marked = ann.pass === true || ann.pass === false;
      if (!hasNote && !marked && !ann.bucket) return;
      noted++;
      if (ann.bucket && known[ann.bucket]) counts[ann.bucket]++;
      else open++;
    });
    return { counts: counts, open: open, noted: noted };
  }

  function sortedBuckets(buckets, counts) {
    return (buckets || []).slice().sort(function (a, b) {
      const diff = (counts[b.id] || 0) - (counts[a.id] || 0);
      if (diff) return diff;
      return String(a.name).localeCompare(String(b.name));
    });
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

  function hashUnit(seed, id) {
    let h = (seed >>> 0) ^ 2166136261;
    const text = String(id);
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function cueHits(criterion) {
    const text = String(criterion || '');
    let best = null;
    let bestHits = 0;
    const hits = {};
    MODES.forEach(function (mode) {
      let n = 0;
      mode.cues.forEach(function (cue) {
        const re = new RegExp('\\b' + cue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
        if (re.test(text)) n++;
      });
      hits[mode.id] = n;
      if (n > bestHits) {
        bestHits = n;
        best = mode.id;
      }
    });
    return { id: bestHits ? best : null, hits: bestHits, byMode: hits };
  }

  function judgeTrace(trace, opts) {
    const options = opts || {};
    const seed = options.seed == null ? DEFAULT_SEED : (options.seed | 0);
    const threshold = options.threshold == null ? DEFAULT_THRESHOLD : Number(options.threshold);
    const matched = cueHits(options.criterion == null ? (modeById(options.mode) || MODES[0]).criterion : options.criterion);
    const unit = hashUnit(seed, trace.id);
    const jitter = (unit - 0.5) * JITTER;
    const blind = !matched.id;
    const strength = blind ? 0 : (trace.signals[matched.id] || 0);
    const score = strength + jitter;
    const fail = score >= threshold;
    return {
      id: trace.id,
      pass: !fail,
      fail: fail,
      score: score,
      strength: strength,
      matched: matched.id,
      blind: blind,
      jitter: jitter,
      threshold: threshold,
      seed: seed,
    };
  }

  function humanPass(annotation, modeId) {
    if (!annotation) return null;
    if (annotation.bucket) return annotation.bucket !== modeId;
    if (annotation.pass === true) return true;
    return null;
  }

  function matrixFor(subset, annotations, judged, modeId) {
    let tp = 0;
    let fn = 0;
    let fp = 0;
    let tn = 0;
    subset.forEach(function (trace) {
      const human = humanPass(annotations[trace.id], modeId);
      if (human == null) return;
      const judgePass = judged[trace.id].pass;
      if (human && judgePass) tp++;
      else if (human && !judgePass) fn++;
      else if (!human && judgePass) fp++;
      else tn++;
    });
    const positives = tp + fn;
    const negatives = tn + fp;
    const tpr = positives ? tp / positives : null;
    const tnr = negatives ? tn / negatives : null;
    const youden = tpr != null && tnr != null ? tpr + tnr - 1 : null;
    return {
      tp: tp,
      fn: fn,
      fp: fp,
      tn: tn,
      tpr: tpr,
      tnr: tnr,
      youden: youden,
      n: positives + negatives,
      positives: positives,
      negatives: negatives,
      worse: youden != null && youden < -1e-12,
      noBetter: youden != null && youden <= 1e-12,
    };
  }

  function splitOf(list) {
    const dev = [];
    const test = [];
    list.forEach(function (trace, index) {
      if (index % 2 === 0) dev.push(trace);
      else test.push(trace);
    });
    return { dev: dev, test: test };
  }

  function align(list, annotations, modeId, opts) {
    const options = Object.assign({}, opts || {});
    if (options.criterion == null) {
      const mode = modeById(modeId);
      options.criterion = mode ? mode.criterion : '';
    }
    options.mode = modeId;
    const judged = {};
    list.forEach(function (trace) { judged[trace.id] = judgeTrace(trace, options); });
    const parts = splitOf(list);
    const sample = list[0] ? judged[list[0].id] : null;
    return {
      judged: judged,
      dev: matrixFor(parts.dev, annotations, judged, modeId),
      test: matrixFor(parts.test, annotations, judged, modeId),
      all: matrixFor(list, annotations, judged, modeId),
      matched: sample ? sample.matched : null,
      blind: sample ? sample.blind : true,
      criterion: options.criterion,
      seed: options.seed == null ? DEFAULT_SEED : (options.seed | 0),
      threshold: options.threshold == null ? DEFAULT_THRESHOLD : Number(options.threshold),
    };
  }

  function correctRate(observed, tpr, tnr) {
    if (tpr == null || tnr == null || !isFinite(observed) || !isFinite(tpr) || !isFinite(tnr)) {
      return { ok: false, estimate: null, denom: null, reason: 'missing' };
    }
    const denom = tpr + tnr - 1;
    if (Math.abs(denom) < 1e-9) {
      return { ok: false, estimate: null, denom: 0, reason: 'chance' };
    }
    const estimate = (observed + tnr - 1) / denom;
    return {
      ok: denom > 0,
      estimate: estimate,
      denom: denom,
      reason: denom > 0 ? 'ok' : 'worse',
      outside: estimate < -1e-9 || estimate > 1 + 1e-9,
    };
  }

  function makeBatch(source, n, seed) {
    const rng = mulberry32((seed ^ 0xA5A5A5A5) >>> 0);
    const count = n == null ? BATCH_SIZE : (n | 0);
    const out = [];
    for (let i = 0; i < count; i++) {
      const src = source[(rng() * source.length) | 0];
      const signals = {};
      MODES.forEach(function (mode) { signals[mode.id] = src.signals[mode.id] || 0; });
      out.push({ id: 'b' + i, signals: signals });
    }
    return out;
  }

  function plantedPassRate(batch, modeId) {
    if (!batch.length) return null;
    let pass = 0;
    batch.forEach(function (trace) {
      if ((trace.signals[modeId] || 0) < FAIL_AT) pass++;
    });
    return pass / batch.length;
  }

  function judgeFlags(batch, opts) {
    const flags = new Array(batch.length);
    let pass = 0;
    batch.forEach(function (trace, index) {
      const judged = judgeTrace(trace, opts);
      flags[index] = judged.pass;
      if (judged.pass) pass++;
    });
    return { rate: batch.length ? pass / batch.length : null, flags: flags, pass: pass, n: batch.length };
  }

  function percentile(sorted, p) {
    if (!sorted.length) return null;
    const idx = (sorted.length - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return sorted[lo];
    return sorted[lo] * (hi - idx) + sorted[hi] * (idx - lo);
  }

  function bootstrap(flags, tpr, tnr, seed, draws) {
    const n = flags.length;
    const times = draws == null ? BOOT_DRAWS : (draws | 0);
    if (!n || !times) return { lo: null, hi: null, draws: 0 };
    const rng = mulberry32(seed == null ? BOOT_SEED : (seed >>> 0));
    const stats = [];
    for (let d = 0; d < times; d++) {
      let sum = 0;
      for (let i = 0; i < n; i++) if (flags[(rng() * n) | 0]) sum++;
      const corrected = correctRate(sum / n, tpr, tnr);
      if (corrected.estimate != null && isFinite(corrected.estimate)) stats.push(corrected.estimate);
    }
    stats.sort(function (a, b) { return a - b; });
    return {
      lo: percentile(stats, 0.025),
      hi: percentile(stats, 0.975),
      draws: stats.length,
    };
  }

  function correctBatch(batch, opts, tpr, tnr, bootSeed) {
    const judged = judgeFlags(batch, opts);
    const corrected = correctRate(judged.rate, tpr, tnr);
    const interval = bootstrap(judged.flags, tpr, tnr, bootSeed == null ? BOOT_SEED : bootSeed, BOOT_DRAWS);
    return {
      observed: judged.rate,
      corrected: corrected,
      interval: interval,
      n: judged.n,
    };
  }

  return {
    FAIL_AT: FAIL_AT,
    JITTER: JITTER,
    DEFAULT_SEED: DEFAULT_SEED,
    DEFAULT_THRESHOLD: DEFAULT_THRESHOLD,
    BATCH_SIZE: BATCH_SIZE,
    BOOT_DRAWS: BOOT_DRAWS,
    BOOT_SEED: BOOT_SEED,
    modes: modes,
    traces: traces,
    primaryMode: primaryMode,
    exampleAnnotations: exampleAnnotations,
    starterBuckets: starterBuckets,
    tally: tally,
    sortedBuckets: sortedBuckets,
    mulberry32: mulberry32,
    hashUnit: hashUnit,
    cueHits: cueHits,
    judgeTrace: judgeTrace,
    humanPass: humanPass,
    align: align,
    correctRate: correctRate,
    makeBatch: makeBatch,
    plantedPassRate: plantedPassRate,
    judgeFlags: judgeFlags,
    bootstrap: bootstrap,
    correctBatch: correctBatch,
    splitOf: splitOf,
  };
});
