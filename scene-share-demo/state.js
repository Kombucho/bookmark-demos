// Scene share: a small stage of figures, motions, and a cloth strand.
// The compact JSON is the URL hash. A copy also sits in localStorage.
// No video export and no model call.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SceneShare = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const KEY = 'bookmark-demos.scene-share';
  const MAX_FIGURES = 6;
  const STAGES = ['neon', 'wood', 'void'];
  const LIGHTS = ['warm', 'cool', 'night', 'spot'];
  const MOTIONS = ['idle', 'bounce', 'spin', 'wave'];
  const ACCESSORIES = ['scarf', 'ponytail'];
  const PALETTE = ['#e07a5f', '#f2cc8f', '#81b29a', '#7eb6d9', '#c08497', '#f4f1de'];

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function defaultState() {
    return {
      version: 1,
      stage: 'neon',
      light: 'night',
      glow: true,
      particles: true,
      nextId: 4,
      figures: [
        { id: 'f1', motion: 'idle', accessory: 'scarf', color: '#e07a5f', x: -1.7, z: 0.2 },
        { id: 'f2', motion: 'bounce', accessory: 'ponytail', color: '#f2cc8f', x: 0, z: -0.35 },
        { id: 'f3', motion: 'wave', accessory: 'scarf', color: '#81b29a', x: 1.7, z: 0.15 },
      ],
    };
  }

  function validId(id) {
    return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,16}$/.test(id);
  }

  function validColor(color) {
    return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color);
  }

  function sanitize(options) {
    const source = options || {};
    const stage = STAGES.includes(source.stage) ? source.stage : 'neon';
    const light = LIGHTS.includes(source.light) ? source.light : 'night';
    const seen = new Set();
    const figures = [];
    const incoming = Array.isArray(source.figures) ? source.figures : [];
    incoming.forEach(function (fig) {
      if (!fig || figures.length >= MAX_FIGURES) return;
      const id = validId(fig.id) ? fig.id : '';
      if (!id || seen.has(id)) return;
      seen.add(id);
      const x = Number(fig.x);
      const z = Number(fig.z);
      figures.push({
        id: id,
        motion: MOTIONS.includes(fig.motion) ? fig.motion : 'idle',
        accessory: ACCESSORIES.includes(fig.accessory) ? fig.accessory : 'scarf',
        color: validColor(fig.color) ? fig.color.toLowerCase() : PALETTE[figures.length % PALETTE.length],
        x: round2(clamp(Number.isFinite(x) ? x : 0, -6, 6)),
        z: round2(clamp(Number.isFinite(z) ? z : 0, -6, 6)),
      });
    });
    let nextId = Math.round(Number(source.nextId));
    if (!Number.isFinite(nextId)) nextId = figures.length + 1;
    nextId = clamp(nextId, 1, 9999);
    figures.forEach(function (fig) {
      const match = /^f(\d+)$/.exec(fig.id);
      if (match) nextId = Math.max(nextId, Number(match[1]) + 1);
    });
    return {
      version: 1,
      stage: stage,
      light: light,
      glow: source.glow !== false && source.glow !== 0,
      particles: source.particles !== false && source.particles !== 0,
      nextId: nextId,
      figures: figures,
    };
  }

  function compact(state) {
    const clean = sanitize(state);
    return {
      v: 1,
      s: clean.stage,
      l: clean.light,
      g: clean.glow ? 1 : 0,
      p: clean.particles ? 1 : 0,
      n: clean.nextId,
      f: clean.figures.map(function (fig) {
        return {
          i: fig.id,
          m: fig.motion,
          a: fig.accessory,
          c: fig.color,
          x: fig.x,
          z: fig.z,
        };
      }),
    };
  }

  function expand(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (!('v' in raw) && !('s' in raw) && !('f' in raw)) return null;
    return sanitize({
      version: raw.v,
      stage: raw.s,
      light: raw.l,
      glow: raw.g === 1 || raw.g === true,
      particles: raw.p === 1 || raw.p === true,
      nextId: raw.n,
      figures: Array.isArray(raw.f) ? raw.f.map(function (fig) {
        return {
          id: fig && fig.i,
          motion: fig && fig.m,
          accessory: fig && fig.a,
          color: fig && fig.c,
          x: fig && fig.x,
          z: fig && fig.z,
        };
      }) : [],
    });
  }

  function encodeHash(state) {
    return encodeURIComponent(JSON.stringify(compact(state)));
  }

  function decodeHash(hash) {
    const text = String(hash || '').replace(/^#/, '').trim();
    if (!text) return null;
    try {
      return expand(JSON.parse(decodeURIComponent(text)));
    } catch (err) {
      try {
        return expand(JSON.parse(text));
      } catch (err2) {
        return null;
      }
    }
  }

  function saveLocal(storage, state) {
    try {
      storage.setItem(KEY, JSON.stringify(compact(state)));
      return true;
    } catch (err) {
      return false;
    }
  }

  function loadLocal(storage) {
    try {
      const raw = storage.getItem(KEY);
      if (!raw) return null;
      return expand(JSON.parse(raw));
    } catch (err) {
      return null;
    }
  }

  function nextSlot(figures) {
    if (!figures.length) return 0;
    const xs = figures.map(function (fig) { return fig.x; }).sort(function (a, b) { return a - b; });
    const right = round2(xs[xs.length - 1] + 1.45);
    if (right <= 6) return right;
    const left = round2(xs[0] - 1.45);
    if (left >= -6) return left;
    return 0;
  }

  function addFigure(state) {
    const clean = sanitize(state);
    if (clean.figures.length >= MAX_FIGURES) return clean;
    const index = clean.figures.length;
    const fig = {
      id: 'f' + clean.nextId,
      motion: MOTIONS[index % MOTIONS.length],
      accessory: index % 2 === 0 ? 'scarf' : 'ponytail',
      color: PALETTE[index % PALETTE.length],
      x: nextSlot(clean.figures),
      z: round2((index % 2 === 0 ? 1 : -1) * 0.25),
    };
    return sanitize({
      version: 1,
      stage: clean.stage,
      light: clean.light,
      glow: clean.glow,
      particles: clean.particles,
      nextId: clean.nextId + 1,
      figures: clean.figures.concat(fig),
    });
  }

  function removeFigure(state, id) {
    const clean = sanitize(state);
    return sanitize({
      version: 1,
      stage: clean.stage,
      light: clean.light,
      glow: clean.glow,
      particles: clean.particles,
      nextId: clean.nextId,
      figures: clean.figures.filter(function (fig) { return fig.id !== id; }),
    });
  }

  function updateFigure(state, id, patch) {
    const clean = sanitize(state);
    return sanitize({
      version: 1,
      stage: clean.stage,
      light: clean.light,
      glow: clean.glow,
      particles: clean.particles,
      nextId: clean.nextId,
      figures: clean.figures.map(function (fig) {
        if (fig.id !== id) return fig;
        return {
          id: fig.id,
          motion: patch.motion || fig.motion,
          accessory: patch.accessory || fig.accessory,
          color: patch.color || fig.color,
          x: patch.x != null ? patch.x : fig.x,
          z: patch.z != null ? patch.z : fig.z,
        };
      }),
    });
  }

  function setField(state, key, value) {
    const clean = sanitize(state);
    const next = {
      version: 1,
      stage: clean.stage,
      light: clean.light,
      glow: clean.glow,
      particles: clean.particles,
      nextId: clean.nextId,
      figures: clean.figures,
    };
    if (key === 'stage' || key === 'light' || key === 'glow' || key === 'particles') next[key] = value;
    return sanitize(next);
  }

  function point(x, y, z, pinned) {
    return { x: x, y: y, z: z, px: x, py: y, pz: z, pinned: !!pinned };
  }

  function makePonytail(origin) {
    const gap = 0.14;
    const points = [];
    for (let i = 0; i < 7; i += 1) {
      points.push(point(origin.x, origin.y - i * gap, origin.z, i === 0));
    }
    const links = [];
    for (let i = 0; i < 6; i += 1) links.push({ a: i, b: i + 1, rest: gap });
    return { points: points, links: links, pins: [0], floor: 0.02 };
  }

  function makeScarf(left, right) {
    const rows = 6;
    const gap = 0.08;
    const points = [];
    for (let r = 0; r < rows; r += 1) {
      const drape = r * 0.025;
      points.push(point(left.x, left.y - r * gap, left.z + drape, r === 0));
      points.push(point(right.x, right.y - r * gap, right.z + drape, r === 0));
    }
    const links = [];
    function rest(a, b) {
      const pa = points[a];
      const pb = points[b];
      return Math.hypot(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z);
    }
    for (let r = 0; r < rows; r += 1) {
      links.push({ a: r * 2, b: r * 2 + 1, rest: rest(r * 2, r * 2 + 1) });
      if (r + 1 < rows) {
        links.push({ a: r * 2, b: (r + 1) * 2, rest: rest(r * 2, (r + 1) * 2) });
        links.push({ a: r * 2 + 1, b: (r + 1) * 2 + 1, rest: rest(r * 2 + 1, (r + 1) * 2 + 1) });
      }
    }
    return { points: points, links: links, pins: [0, 1], floor: 0.02, cols: 2, rows: rows };
  }

  function stepStrand(strand, dt) {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 1 / 60;
    const gravity = 22;
    const damping = 0.985;
    const iterations = 6;
    const drop = gravity * step * step;
    const points = strand.points;
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      if (p.pinned) continue;
      const vx = (p.x - p.px) * damping;
      const vy = (p.y - p.py) * damping;
      const vz = (p.z - p.pz) * damping;
      p.px = p.x;
      p.py = p.y;
      p.pz = p.z;
      p.x += vx;
      p.y += vy - drop;
      p.z += vz;
    }
    for (let n = 0; n < iterations; n += 1) {
      strand.links.forEach(function (link) {
        const a = points[link.a];
        const b = points[link.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dy, dz) || 1e-8;
        const diff = (dist - link.rest) / dist;
        const invA = a.pinned ? 0 : 1;
        const invB = b.pinned ? 0 : 1;
        const inv = invA + invB || 1;
        const cx = dx * diff;
        const cy = dy * diff;
        const cz = dz * diff;
        if (!a.pinned) {
          a.x += cx * (invA / inv);
          a.y += cy * (invA / inv);
          a.z += cz * (invA / inv);
        }
        if (!b.pinned) {
          b.x -= cx * (invB / inv);
          b.y -= cy * (invB / inv);
          b.z -= cz * (invB / inv);
        }
      });
    }
    if (strand.floor != null) {
      points.forEach(function (p) {
        if (p.pinned || p.y >= strand.floor) return;
        p.y = strand.floor;
        p.py = strand.floor;
      });
    }
    return strand;
  }

  return {
    KEY: KEY,
    MAX_FIGURES: MAX_FIGURES,
    STAGES: STAGES,
    LIGHTS: LIGHTS,
    MOTIONS: MOTIONS,
    ACCESSORIES: ACCESSORIES,
    PALETTE: PALETTE,
    defaultState: defaultState,
    sanitize: sanitize,
    compact: compact,
    expand: expand,
    encodeHash: encodeHash,
    decodeHash: decodeHash,
    saveLocal: saveLocal,
    loadLocal: loadLocal,
    addFigure: addFigure,
    removeFigure: removeFigure,
    updateFigure: updateFigure,
    setField: setField,
    makePonytail: makePonytail,
    makeScarf: makeScarf,
    stepStrand: stepStrand,
  };
});
