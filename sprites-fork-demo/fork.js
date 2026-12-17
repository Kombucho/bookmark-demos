// A toy of Fly's Sprites 2.0 story with Nous Research and Hermes.
// Cold-boot parts, the 32 GB cap, billing up to 16 GB, stars, and the
// checkpoint-then-fork idea are from the article. The post's 260k+ instances
// are the post's claim, not the star count. Wake milliseconds, the fleet
// past the cards you can see, and this copy-on-write page picture are simulated.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SpriteFork = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PAGE_KEYS = ['hermes', 'skills', 'sqlite'];

  const FIGURES = {
    stars: {
      atLeast: 260000,
      kind: 'github-stars',
      source: 'article',
      text: 'well over 260,000 GitHub stars',
    },
    instances: {
      atLeast: 260000,
      kind: 'agent-instances',
      source: 'post',
      text: '260k+ Hermes agent instances',
    },
  };

  const WAKE = {
    porter: { ms: 300, source: 'simulated', mechanism: 'night porter handshake' },
    nomad: { ms: 1500, source: 'simulated', mechanism: 'sprite starts where there is capacity' },
    diskMove: { ms: 45000, source: 'simulated', mechanism: 'the whole disk has to move' },
    cron: { ms: 300, source: 'simulated', mechanism: 'sprites have cron' },
  };

  const MEMORY = { capGb: 32, billedActualUpToGb: 16 };

  function coldBoot(readySec) {
    const ready = Number(readySec);
    if (ready < 60 || ready > 120) {
      throw new RangeError('ready time is outside the article range of one to two minutes');
    }
    const parts = [
      { id: 'sanity', sec: 1, label: 'Sanity checks', source: 'article' },
      { id: 'records', sec: 0.5, label: 'Database records', source: 'article' },
      { id: 'machine', sec: 5, label: 'Creating the Machine', source: 'article' },
      { id: 'ready', sec: ready, label: 'Ready inside the Machine', source: 'article-range' },
    ];
    const sec = parts.reduce(function (sum, part) { return sum + part.sec; }, 0);
    return { sec: sec, parts: parts, source: 'article' };
  }

  function forkTiming() {
    return {
      sec: 0,
      source: 'simulated',
      label: 'instant-on',
      note: 'The article describes a fork of a checkpoint so the customer does not wait out provisioning. It does not publish a fork latency. This toy uses none.',
    };
  }

  function memoryBill(reservedGb, actualGb) {
    const reserved = Number(reservedGb);
    const actual = Number(actualGb);
    if (reserved > MEMORY.capGb || actual > MEMORY.capGb) {
      return { ok: false, reason: 'cap', capGb: MEMORY.capGb };
    }
    if (actual > reserved) {
      return { ok: false, reason: 'actual above reserved', capGb: MEMORY.capGb };
    }
    if (actual <= MEMORY.billedActualUpToGb) {
      return { ok: true, reservedGb: reserved, actualGb: actual, billedGb: actual, rule: 'actual', source: 'article' };
    }
    return {
      ok: true,
      reservedGb: reserved,
      actualGb: actual,
      billedGb: null,
      rule: 'above-16-not-stated',
      source: 'article-cap',
      note: 'Up to 16 GB the article bills the memory actually used. It states a 32 GB cap and does not give the price between them.',
    };
  }

  function templatePages(yard) {
    return {
      hermes: { id: 'p' + (yard.seq++), text: 'Hermes is installed and ready.' },
      skills: { id: 'p' + (yard.seq++), text: 'Skills that shipped with the checkpoint.' },
      sqlite: { id: 'p' + (yard.seq++), text: 'Empty SQLite file.' },
    };
  }

  function createYard() {
    const yard = { seq: 1, checkpoint: null, agents: [], total: 0, next: 1, dbs: {}, control: { keysOutsideVm: true } };
    yard.template = { pages: templatePages(yard) };
    return yard;
  }

  function checkpoint(yard) {
    yard.checkpoint = { pages: Object.assign({}, yard.template.pages) };
    return yard.checkpoint;
  }

  function writeTemplate(yard, key, text) {
    if (PAGE_KEYS.indexOf(key) === -1) return { ok: false, reason: 'unknown page' };
    yard.template.pages = Object.assign({}, yard.template.pages);
    yard.template.pages[key] = { id: 'p' + (yard.seq++), text: String(text), copied: true };
    return { ok: true, page: yard.template.pages[key] };
  }

  function makeAgent(yard, name, born, pages, boot) {
    const id = 'sprite-' + yard.next++;
    const dbId = 'db-' + id;
    const agent = {
      id: id,
      name: name,
      born: born,
      pages: pages,
      awake: true,
      websocket: true,
      writes: 0,
      db: { id: dbId, rows: [] },
      connector: { scope: dbId, keysInsideVm: false },
      boot: boot || null,
    };
    yard.dbs[dbId] = agent.db;
    yard.agents.push(agent);
    yard.total += 1;
    return agent;
  }

  function forkAgent(yard, name) {
    if (!yard.checkpoint) return { ok: false, reason: 'checkpoint' };
    const timing = forkTiming();
    const agent = makeAgent(
      yard,
      name || ('Customer ' + (yard.agents.length + 1)),
      'fork',
      Object.assign({}, yard.checkpoint.pages),
      timing
    );
    return { ok: true, agent: agent, timing: timing };
  }

  function coldStart(yard, name, readySec) {
    const timing = coldBoot(readySec);
    const pages = {};
    PAGE_KEYS.forEach(function (key) {
      pages[key] = {
        id: 'p' + (yard.seq++),
        text: yard.template.pages[key].text,
        copied: false,
      };
    });
    const agent = makeAgent(yard, name || ('Customer ' + (yard.agents.length + 1)), 'cold', pages, timing);
    return { ok: true, agent: agent, timing: timing };
  }

  function writePage(yard, agent, key, text) {
    if (PAGE_KEYS.indexOf(key) === -1) return { ok: false, reason: 'unknown page' };
    agent.writes += 1;
    agent.pages = Object.assign({}, agent.pages);
    agent.pages[key] = { id: 'p' + (yard.seq++), text: String(text), copied: true };
    return { ok: true, page: agent.pages[key] };
  }

  function remember(yard, agent, text) {
    const note = String(text || '').slice(0, 80);
    if (!note) return { ok: false, reason: 'empty' };
    const rows = agent.db.rows.concat(note);
    agent.db.rows = rows;
    writePage(yard, agent, 'sqlite', 'SQLite rows: ' + rows.join(' | '));
    return { ok: true, rows: rows.slice() };
  }

  function samePage(a, b, key) {
    return !!(a && b && a.pages[key] && b.pages[key] && a.pages[key] === b.pages[key]);
  }

  function pageView(agent, checkpoint) {
    return PAGE_KEYS.map(function (key) {
      const page = agent.pages[key];
      return {
        key: key,
        id: page.id,
        text: page.text,
        shared: !!(checkpoint && checkpoint.pages[key] === page),
      };
    });
  }

  function readDb(yard, agent, dbId) {
    if (agent.connector.keysInsideVm !== false) {
      return { ok: false, reason: 'keys must stay outside the VM' };
    }
    if (agent.connector.scope !== dbId) {
      return { ok: false, reason: 'isolated', scope: agent.connector.scope };
    }
    const db = yard.dbs[dbId];
    if (!db) return { ok: false, reason: 'missing' };
    return { ok: true, rows: db.rows.slice(), own: dbId === agent.db.id };
  }

  function widenFromInside(agent, dbId) {
    return {
      ok: false,
      reason: 'keys live outside the VM',
      scope: agent.connector.scope,
      asked: dbId,
    };
  }

  function setScope(agent, dbId) {
    agent.connector.scope = dbId;
    agent.connector.keysInsideVm = false;
    return { ok: true, scope: agent.connector.scope, keysInsideVm: false };
  }

  function idle(agent) {
    agent.awake = false;
    agent.websocket = false;
    return agent;
  }

  function deliver(agent, opts) {
    const o = opts || {};
    if (agent.awake && agent.websocket) {
      return { delivered: true, wake: null, ms: 0, source: 'article' };
    }
    let mode = 'porter';
    if (o.monthsGone && o.generation === 'machine') mode = 'diskMove';
    else if (o.monthsGone && o.generation === 'sprite2') mode = 'nomad';
    agent.awake = true;
    agent.websocket = true;
    return {
      delivered: true,
      wake: mode,
      ms: WAKE[mode].ms,
      source: WAKE[mode].source,
      mechanism: WAKE[mode].mechanism,
    };
  }

  function cron(agent) {
    const was = agent.awake;
    agent.awake = true;
    agent.websocket = true;
    return { woke: !was, reason: 'cron', ms: WAKE.cron.ms, source: WAKE.cron.source };
  }

  function counts(yard) {
    const awake = yard.agents.filter(function (agent) { return agent.awake; }).length;
    const extra = yard.total - yard.agents.length;
    return {
      total: yard.total,
      awake: awake,
      sleeping: (yard.agents.length - awake) + extra,
      visible: yard.agents.length,
    };
  }

  function scaleTo(yard, n) {
    const target = Math.max(yard.agents.length, n | 0);
    yard.total = target;
    return counts(yard);
  }

  return {
    PAGE_KEYS: PAGE_KEYS,
    FIGURES: FIGURES,
    WAKE: WAKE,
    MEMORY: MEMORY,
    coldBoot: coldBoot,
    forkTiming: forkTiming,
    memoryBill: memoryBill,
    createYard: createYard,
    checkpoint: checkpoint,
    writeTemplate: writeTemplate,
    forkAgent: forkAgent,
    coldStart: coldStart,
    writePage: writePage,
    remember: remember,
    samePage: samePage,
    pageView: pageView,
    readDb: readDb,
    widenFromInside: widenFromInside,
    setScope: setScope,
    idle: idle,
    deliver: deliver,
    cron: cron,
    counts: counts,
    scaleTo: scaleTo,
  };
});
