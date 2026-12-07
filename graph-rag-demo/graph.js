// A toy imitation of Microsoft GraphRAG (github.com/microsoft/graphrag).
// Documents are fictional. Entities and relations come from a dictionary and
// cue phrases, communities from synchronous label propagation, vector RAG
// from bag-of-words cosine. No model is called.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.GraphRag = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DOCS = [
    {
      id: 'ferry-board',
      title: 'North berth board',
      text: [
        'The chalk board at the north berth is wiped at dusk.',
        'The Kestrel signals the Harbor Bell.',
        'Ada Venn rings the Harbor Bell.',
        'Ada Venn collects fees for the Kestrel.',
        'The Plover docks beside the Harbor Bell.',
        'Departures are written in pencil and smudged by spray.'
      ].join(' ')
    },
    {
      id: 'bell-ledger',
      title: 'Customs loft slip',
      text: [
        'A tin box in the customs loft holds the casting slip from 1911.',
        'The Harbor Bell is cast from tide-brass.',
        'Marrow Foundry cast the Harbor Bell.',
        'The slip names the year and the yard, then stops.'
      ].join(' ')
    },
    {
      id: 'foundry-card',
      title: 'Copper Lane card',
      text: [
        'The yard on Copper Lane stamps a gull under every rim.',
        'Ivo Pell smelts tide-brass.',
        'Ivo Pell works at Marrow Foundry.',
        'Tide-brass contains kelp ash.',
        'The card does not mention crossings or curtains.'
      ].join(' ')
    },
    {
      id: 'map-room',
      title: 'Cartography loft',
      text: [
        'Curtains cover the west window of the loft.',
        'The map room is dyed with lantern indigo.',
        'Hemming notes from 1920 sit in a drawer.',
        'Charts are rolled, tied, and left on the long table.'
      ].join(' ')
    },
    {
      id: 'glasshouse',
      title: 'Pier 4 panes',
      text: [
        'Glass panes face the afternoon light on pier 4.',
        'The Pier 4 glasshouse grows lantern indigo.',
        'Watering is done by hand with a copper can.',
        'The panes fog when the door stays shut.'
      ].join(' ')
    },
    {
      id: 'tender-card',
      title: 'Tender card',
      text: [
        'A pencil card is pinned inside the potting shed.',
        'Nia Sol tends the Pier 4 glasshouse.',
        'Nia Sol sells lantern indigo.',
        'The card lists gloves, shears, and a spare wick.'
      ].join(' ')
    },
    {
      id: 'pier-notes',
      title: 'Lease notes',
      text: [
        'The lease folder is thin and tied with cotton tape.',
        'The Lumen Co-op leases the Pier 4 glasshouse.',
        'The Kestrel pays the Lumen Co-op.',
        'Late fees are entered in the margin in red.'
      ].join(' ')
    },
    {
      id: 'chapel',
      title: 'Chapel notice',
      text: [
        'The chapel bell rings on Sundays for the village.',
        'Inland smiths poured it from iron.',
        'Visitors who hear a bell often walk to the chapel first.',
        'The chapel bell is never moved to the customs loft.'
      ].join(' ')
    }
  ];

  const ENTITIES = [
    { id: 'harbor-bell', name: 'Harbor Bell', forms: ['harbor bell'] },
    { id: 'chapel-bell', name: 'chapel bell', forms: ['chapel bell'] },
    { id: 'marrow', name: 'Marrow Foundry', forms: ['marrow foundry'] },
    { id: 'glasshouse', name: 'Pier 4 glasshouse', forms: ['pier 4 glasshouse'] },
    { id: 'lumen', name: 'Lumen Co-op', forms: ['lumen co-op'] },
    { id: 'tide-brass', name: 'tide-brass', forms: ['tide-brass'] },
    { id: 'kelp-ash', name: 'kelp ash', forms: ['kelp ash'] },
    { id: 'lantern', name: 'lantern indigo', forms: ['lantern indigo'] },
    { id: 'map-room', name: 'map room', forms: ['map room'] },
    { id: 'ivo', name: 'Ivo Pell', forms: ['ivo pell'] },
    { id: 'ada', name: 'Ada Venn', forms: ['ada venn'] },
    { id: 'nia', name: 'Nia Sol', forms: ['nia sol'] },
    { id: 'kestrel', name: 'Kestrel', forms: ['kestrel'] },
    { id: 'plover', name: 'Plover', forms: ['plover'] }
  ];

  const CUES = [
    { phrase: 'collects fees for', label: 'collects fees for' },
    { phrase: 'is cast from', label: 'cast from' },
    { phrase: 'is dyed with', label: 'dyed with' },
    { phrase: 'docks beside', label: 'docks beside' },
    { phrase: 'works at', label: 'works at' },
    { phrase: 'contains', label: 'contains' },
    { phrase: 'signals', label: 'signals' },
    { phrase: 'smelts', label: 'smelts' },
    { phrase: 'leases', label: 'leases' },
    { phrase: 'grows', label: 'grows' },
    { phrase: 'tends', label: 'tends' },
    { phrase: 'sells', label: 'sells' },
    { phrase: 'rings', label: 'rings' },
    { phrase: 'pays', label: 'pays' },
    { phrase: 'cast', label: 'cast' }
  ];

  const STOP = new Set('a an the is of and to for when it by from on in with that this are was were be its as at or not who what which into across then stops'.split(' '));

  const QUESTIONS = [
    {
      id: 'alloy',
      kind: 'multihop',
      label: 'Bell alloy',
      text: 'What alloy is the bell that the Kestrel signals, and who smelts that alloy?',
      path: ['kestrel', 'harbor-bell', 'tide-brass', 'ivo']
    },
    {
      id: 'dye',
      kind: 'multihop',
      label: 'Map-room dye',
      text: 'Who tends the glasshouse that grows the dye in the map room?',
      path: ['map-room', 'lantern', 'glasshouse', 'nia']
    },
    {
      id: 'local',
      kind: 'local',
      label: 'Local smelter',
      text: 'Who smelts tide-brass?',
      path: ['ivo', 'tide-brass']
    },
    {
      id: 'global',
      kind: 'global',
      label: 'Global themes',
      text: 'What are the main themes across this archive?',
      path: null
    }
  ];

  function entityById(id) {
    for (let i = 0; i < ENTITIES.length; i++) if (ENTITIES[i].id === id) return ENTITIES[i];
    return null;
  }

  function sentencesOf(text) {
    return text.split(/(?<=[.?!])\s+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function isBoundary(text, start, end) {
    const before = start === 0 ? ' ' : text.charAt(start - 1);
    const after = end >= text.length ? ' ' : text.charAt(end);
    return /[^a-z0-9]/.test(before) && /[^a-z0-9]/.test(after);
  }

  function findEntities(sentence) {
    const lower = sentence.toLowerCase();
    const forms = [];
    ENTITIES.forEach(function (entity) {
      entity.forms.forEach(function (form) {
        forms.push({ id: entity.id, form: form.toLowerCase() });
      });
    });
    forms.sort(function (a, b) { return b.form.length - a.form.length; });
    const used = [];
    const hits = [];
    forms.forEach(function (form) {
      let from = 0;
      while (from < lower.length) {
        const at = lower.indexOf(form.form, from);
        if (at < 0) break;
        const end = at + form.form.length;
        const overlap = used.some(function (span) { return at < span.end && end > span.start; });
        if (!overlap && isBoundary(lower, at, end)) {
          used.push({ start: at, end: end });
          hits.push({ id: form.id, start: at, end: end });
        }
        from = at + form.form.length;
      }
    });
    hits.sort(function (a, b) { return a.start - b.start; });
    return hits;
  }

  function extract(docs) {
    const relations = [];
    const mentions = [];
    const seen = {};
    (docs || DOCS).forEach(function (doc) {
      sentencesOf(doc.text).forEach(function (sentence) {
        const hits = findEntities(sentence);
        hits.forEach(function (hit) {
          mentions.push({ docId: doc.id, entityId: hit.id, sentence: sentence });
        });
        for (let i = 0; i < hits.length - 1; i++) {
          const between = sentence.slice(hits[i].end, hits[i + 1].start).toLowerCase();
          const cue = CUES.filter(function (item) { return between.indexOf(item.phrase) >= 0; })[0];
          if (!cue) continue;
          const key = hits[i].id + '|' + cue.label + '|' + hits[i + 1].id + '|' + doc.id;
          if (seen[key]) continue;
          seen[key] = true;
          relations.push({
            from: hits[i].id,
            to: hits[i + 1].id,
            label: cue.label,
            docId: doc.id,
            sentence: sentence
          });
        }
      });
    });
    const mentioned = {};
    mentions.forEach(function (m) { mentioned[m.entityId] = true; });
    const nodes = ENTITIES.filter(function (entity) { return mentioned[entity.id]; }).map(function (entity) {
      return { id: entity.id, name: entity.name };
    });
    return { nodes: nodes, relations: relations, mentions: mentions };
  }

  function adjacency(nodes, relations) {
    const ids = nodes.map(function (node) { return node.id; });
    const adj = {};
    ids.forEach(function (id) { adj[id] = []; });
    relations.forEach(function (rel) {
      if (!adj[rel.from] || !adj[rel.to]) return;
      if (adj[rel.from].indexOf(rel.to) < 0) adj[rel.from].push(rel.to);
      if (adj[rel.to].indexOf(rel.from) < 0) adj[rel.to].push(rel.from);
    });
    const degree = {};
    ids.forEach(function (id) { degree[id] = adj[id].length; });
    return { ids: ids, adj: adj, degree: degree };
  }

  function dominantLabel(id, labels, adj, degree) {
    const group = [id].concat(adj[id]);
    let best = id;
    group.forEach(function (nb) {
      const higher = degree[nb] > degree[best];
      const tie = degree[nb] === degree[best] && nb < best;
      if (higher || tie) best = nb;
    });
    return labels[best];
  }

  function labelPropagation(nodes, relations) {
    const graph = adjacency(nodes, relations);
    const labels = {};
    graph.ids.forEach(function (id) { labels[id] = id; });
    const steps = [{ labels: Object.assign({}, labels) }];
    for (let iter = 0; iter < 12; iter++) {
      const next = {};
      graph.ids.forEach(function (id) {
        next[id] = dominantLabel(id, labels, graph.adj, graph.degree);
      });
      const changed = graph.ids.some(function (id) { return next[id] !== labels[id]; });
      graph.ids.forEach(function (id) { labels[id] = next[id]; });
      steps.push({ labels: Object.assign({}, labels) });
      if (!changed) break;
    }
    return { steps: steps, labels: labels, degree: graph.degree, adj: graph.adj };
  }

  function communityTitle(label, members) {
    if (label === 'harbor-bell' || members.indexOf('harbor-bell') >= 0 && label === 'harbor-bell') return 'Harbor watch';
    if (label === 'glasshouse') return 'Dye loft';
    if (label === 'chapel-bell') return 'Unlinked bell';
    const entity = entityById(label);
    return entity ? entity.name : label;
  }

  function communitiesFrom(labels) {
    const groups = {};
    Object.keys(labels).forEach(function (id) {
      const label = labels[id];
      if (!groups[label]) groups[label] = [];
      groups[label].push(id);
    });
    return Object.keys(groups).sort().map(function (label) {
      const members = groups[label].slice().sort();
      return {
        label: label,
        title: communityTitle(label, members),
        members: members
      };
    });
  }

  function summarize(community, relations) {
    const names = community.members.map(function (id) { return entityById(id).name; });
    const lines = [];
    relations.forEach(function (rel) {
      if (community.members.indexOf(rel.from) < 0 || community.members.indexOf(rel.to) < 0) return;
      if (lines.indexOf(rel.sentence) >= 0) return;
      lines.push(rel.sentence);
    });
    if (!lines.length) {
      return community.title + '. The ' + names.join(', ') + ' is mentioned, and no note ties it to another entity.';
    }
    return community.title + '. Members: ' + names.join(', ') + '. ' + lines.join(' ');
  }

  function tokenize(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9-]+/g, ' ').split(/\s+/).filter(function (word) {
      return word && word.length > 1 && !STOP.has(word);
    });
  }

  function buildIndex(docs) {
    return (docs || DOCS).map(function (doc) {
      const tf = new Map();
      tokenize(doc.text).forEach(function (word) {
        tf.set(word, (tf.get(word) || 0) + 1);
      });
      return { id: doc.id, title: doc.title, text: doc.text, tf: tf };
    });
  }

  function idf(term, index) {
    let df = 0;
    index.forEach(function (doc) { if (doc.tf.has(term)) df += 1; });
    return Math.log((index.length + 1) / (df + 1)) + 1;
  }

  function vector(tf, index) {
    const weights = new Map();
    let norm = 0;
    tf.forEach(function (count, term) {
      const weight = count * idf(term, index);
      weights.set(term, weight);
      norm += weight * weight;
    });
    return { weights: weights, norm: Math.sqrt(norm) };
  }

  function cosine(a, b) {
    if (!a.norm || !b.norm) return 0;
    let dot = 0;
    a.weights.forEach(function (weight, term) {
      if (b.weights.has(term)) dot += weight * b.weights.get(term);
    });
    return dot / (a.norm * b.norm);
  }

  function vectorSearch(query, k, docs) {
    const index = buildIndex(docs || DOCS);
    const qtf = new Map();
    tokenize(query).forEach(function (word) { qtf.set(word, (qtf.get(word) || 0) + 1); });
    const qv = vector(qtf, index);
    const ranked = index.map(function (doc) {
      return {
        docId: doc.id,
        title: doc.title,
        text: doc.text,
        score: cosine(qv, vector(doc.tf, index))
      };
    }).sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.docId < b.docId ? -1 : 1;
    });
    const positive = ranked.filter(function (row) { return row.score > 0; });
    return {
      queryTerms: Array.from(qtf.keys()),
      ranked: ranked,
      hits: positive.slice(0, k == null ? 2 : k)
    };
  }

  function pathHops(relations, sequence) {
    if (!sequence) return [];
    const hops = [];
    for (let i = 0; i < sequence.length - 1; i++) {
      const a = sequence[i];
      const b = sequence[i + 1];
      const edge = relations.filter(function (rel) {
        return (rel.from === a && rel.to === b) || (rel.from === b && rel.to === a);
      })[0] || null;
      hops.push(edge);
    }
    return hops;
  }

  function hopLine(rel) {
    if (!rel) return 'missing hop';
    return entityById(rel.from).name + ' —' + rel.label + '→ ' + entityById(rel.to).name;
  }

  function answerQuestion(question, extracted, communities, search) {
    const relations = extracted.relations;
    if (question.kind === 'global') {
      const summaries = communities.map(function (community) {
        return { title: community.title, text: summarize(community, relations) };
      });
      const bridge = relations.filter(function (rel) {
        const fromLabel = communities.filter(function (c) { return c.members.indexOf(rel.from) >= 0; })[0];
        const toLabel = communities.filter(function (c) { return c.members.indexOf(rel.to) >= 0; })[0];
        return fromLabel && toLabel && fromLabel.label !== toLabel.label;
      });
      const bridgeLine = bridge.length
        ? 'One link crosses them: ' + hopLine(bridge[0]) + '.'
        : 'No cross-community link was extracted.';
      const reached = search.hits.length > 0;
      return {
        vector: {
          reached: false,
          hops: [],
          text: reached
            ? 'Top chunks share a word with the question, and still are not a survey of the archive.'
            : 'No content word in the question appears in any note. Cosine is zero everywhere, so there is no chunk to answer from.'
        },
        graph: {
          reached: true,
          hops: bridge,
          summaries: summaries,
          text: summaries.map(function (item) { return item.text; }).join(' ') + ' ' + bridgeLine
        }
      };
    }
    const hops = pathHops(relations, question.path);
    const hitIds = search.hits.map(function (hit) { return hit.docId; });
    const covered = hops.map(function (hop) { return !!(hop && hitIds.indexOf(hop.docId) >= 0); });
    const reached = hops.length > 0 && hops.every(Boolean) && covered.every(Boolean);
    const have = hops.filter(function (hop, index) { return hop && covered[index]; });
    const missing = hops.filter(function (hop, index) { return hop && !covered[index]; });
    let vectorText;
    if (reached) {
      vectorText = 'The top chunks include every hop. ' + have.map(function (hop) { return hop.sentence; }).join(' ');
    } else if (!have.length) {
      vectorText = 'None of the top chunks contain a hop on this chain.';
    } else {
      const missingTitles = missing.map(function (hop) {
        const doc = DOCS.filter(function (item) { return item.id === hop.docId; })[0];
        return doc ? doc.title : hop.docId;
      });
      vectorText = 'These chunks support: ' + have.map(hopLine).join('; ') + '. They leave out ' + missingTitles.join(' and ') + ', so the chain is not complete.';
    }
    const graphReached = hops.length > 0 && hops.every(Boolean);
    return {
      vector: { reached: reached, hops: have, text: vectorText },
      graph: {
        reached: graphReached,
        hops: hops.filter(Boolean),
        text: graphReached
          ? hops.map(function (hop) { return hop.sentence; }).join(' ')
          : 'The extracted graph does not contain this chain.'
      }
    };
  }

  function build() {
    const extracted = extract(DOCS);
    const propagated = labelPropagation(extracted.nodes, extracted.relations);
    const communities = communitiesFrom(propagated.labels);
    return {
      docs: DOCS,
      entities: ENTITIES,
      extracted: extracted,
      propagated: propagated,
      communities: communities,
      questions: QUESTIONS
    };
  }

  function ask(questionId, k) {
    const model = build();
    const question = QUESTIONS.filter(function (item) { return item.id === questionId; })[0];
    const search = vectorSearch(question.text, k == null ? 2 : k, DOCS);
    const answer = answerQuestion(question, model.extracted, model.communities, search);
    return {
      question: question,
      search: search,
      answer: answer,
      communities: model.communities,
      extracted: model.extracted,
      propagated: model.propagated
    };
  }

  return {
    DOCS: DOCS,
    ENTITIES: ENTITIES,
    QUESTIONS: QUESTIONS,
    STOP: STOP,
    tokenize: tokenize,
    extract: extract,
    labelPropagation: labelPropagation,
    communitiesFrom: communitiesFrom,
    summarize: summarize,
    vectorSearch: vectorSearch,
    pathHops: pathHops,
    answerQuestion: answerQuestion,
    build: build,
    ask: ask,
    entityById: entityById
  };
});
