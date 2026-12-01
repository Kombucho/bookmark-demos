// A toy module graph with planted architecture entropy, and one step of the
// scan → pick the cheapest refactor → migrate callers → delete → guard loop.
// The files are fictional. Nothing is read from a repository.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.EntropyRefactor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LAYERS = [
    { id: 'ui', label: 'UI' },
    { id: 'domain', label: 'Domain' },
    { id: 'state', label: 'State' },
    { id: 'api', label: 'API' },
    { id: 'cache', label: 'Cache' },
    { id: 'config', label: 'Config' },
    { id: 'utils', label: 'Utils' },
  ];

  const CONCEPTS = [
    { id: 'currency-format', label: 'Currency format' },
    { id: 'formatDate', label: 'Date format' },
    { id: 'http', label: 'HTTP client' },
    { id: 'currency-code', label: 'Currency code' },
    { id: 'order-cache', label: 'Order cache' },
    { id: 'orders-api', label: 'Orders API' },
  ];

  const COL_W = 148;
  const ROW_H = 64;
  const PAD_X = 18;
  const PAD_Y = 40;

  function node(spec) {
    return {
      title: spec.title,
      layer: spec.layer,
      col: spec.col,
      row: spec.row,
      kind: spec.kind,
      semantics: spec.semantics ? spec.semantics.slice() : [],
      canonicalFor: spec.canonicalFor || null,
      deletable: !!spec.deletable,
      shallow: !!spec.shallow,
      cross: !!spec.cross,
      cycleCut: !!spec.cycleCut,
      wraps: spec.wraps || null,
      complexity: spec.complexity || 3,
      blurb: spec.blurb,
      alive: true,
      id: spec.id,
    };
  }

  function seedNodes() {
    return [
      node({ id: 'ui/App.tsx', title: 'App', layer: 'ui', col: 0, row: 0, kind: 'component', complexity: 4, blurb: 'The screen shell. Deleting it would push the whole page onto its caller.' }),
      node({ id: 'ui/PriceCard.tsx', title: 'PriceCard', layer: 'ui', col: 0, row: 1, kind: 'component', semantics: ['currency-format'], complexity: 3, blurb: 'A real screen that also inlines a currency formatter.' }),
      node({ id: 'ui/OrderForm.tsx', title: 'OrderForm', layer: 'ui', col: 0, row: 2, kind: 'component', complexity: 3, blurb: 'The order form. It should talk to state, not to the cache.' }),
      node({ id: 'ui/DateLabel.tsx', title: 'DateLabel', layer: 'ui', col: 0, row: 3, kind: 'component', complexity: 2, blurb: 'Prints a date by calling two formatters that are not the canonical one.' }),
      node({ id: 'ui/format.ts', title: 'formatMoney', layer: 'ui', col: 0, row: 4, kind: 'duplicate', semantics: ['currency-format'], deletable: true, complexity: 2, wraps: 'domain/money.ts', blurb: 'A second currency formatter living in the UI layer.' }),
      node({ id: 'ui/constants.ts', title: 'CURRENCY', layer: 'ui', col: 0, row: 5, kind: 'config', semantics: ['currency-code'], deletable: true, complexity: 1, wraps: 'config/env.ts', blurb: 'The currency code, copied into a UI constants file.' }),
      node({ id: 'ui/cachePeek.ts', title: 'cachePeek', layer: 'ui', col: 0, row: 6, kind: 'cross', cross: true, shallow: true, deletable: true, wraps: 'state/store.ts', complexity: 1, blurb: 'A UI file that reaches into the cache. The hop adds nothing.' }),
      node({ id: 'domain/money.ts', title: 'Money', layer: 'domain', col: 1, row: 0, kind: 'canonical', semantics: ['currency-format'], canonicalFor: 'currency-format', complexity: 6, blurb: 'Deep module. Minor units, symbol, and rounding live here.' }),
      node({ id: 'domain/order.ts', title: 'Order', layer: 'domain', col: 1, row: 1, kind: 'deep', complexity: 5, blurb: 'The order rules. Callers should not reimplement them.' }),
      node({ id: 'domain/dates.ts', title: 'formatDate', layer: 'domain', col: 1, row: 2, kind: 'duplicate', semantics: ['formatDate'], deletable: true, complexity: 2, wraps: 'utils/date.ts', blurb: 'A date formatter that drifted into the domain layer.' }),
      node({ id: 'state/store.ts', title: 'Store', layer: 'state', col: 2, row: 0, kind: 'deep', complexity: 4, blurb: 'Owns order state. The cycle runs through the bridge back into here.' }),
      node({ id: 'state/selectors.ts', title: 'selectors', layer: 'state', col: 2, row: 1, kind: 'shallow', shallow: true, deletable: true, wraps: 'state/store.ts', complexity: 1, blurb: 'Returns store.get() and nothing else.' }),
      node({ id: 'state/ordersBridge.ts', title: 'ordersBridge', layer: 'state', col: 2, row: 2, kind: 'cycle', cycleCut: true, shallow: true, deletable: true, complexity: 1, blurb: 'Forwards a write from the API back into the store, which closes the cycle.' }),
      node({ id: 'api/client.ts', title: 'HttpClient', layer: 'api', col: 3, row: 0, kind: 'canonical', semantics: ['http'], canonicalFor: 'http', complexity: 5, blurb: 'The one HTTP client. Timeouts and headers live here.' }),
      node({ id: 'api/fetch.ts', title: 'FetchClient', layer: 'api', col: 3, row: 1, kind: 'duplicate', semantics: ['http'], deletable: true, complexity: 3, wraps: 'api/client.ts', blurb: 'A second HTTP client, kept beside the first.' }),
      node({ id: 'api/orders.ts', title: 'OrdersApi', layer: 'api', col: 3, row: 2, kind: 'shallow', shallow: true, semantics: ['orders-api'], canonicalFor: 'orders-api', deletable: true, wraps: 'api/client.ts', complexity: 1, blurb: 'Calls the HTTP client and returns the body. No rule of its own.' }),
      node({ id: 'api/legacy.ts', title: 'LegacyOrders', layer: 'api', col: 3, row: 3, kind: 'duplicate', semantics: ['orders-api'], deletable: true, complexity: 3, wraps: 'api/orders.ts', blurb: 'The old orders client, still mounted from App.' }),
      node({ id: 'api/endpoints.ts', title: 'CURRENCY', layer: 'api', col: 3, row: 4, kind: 'config', semantics: ['currency-code'], deletable: true, complexity: 1, wraps: 'config/env.ts', blurb: 'The same currency code, written out again next to the paths.' }),
      node({ id: 'cache/memory.ts', title: 'MemoryCache', layer: 'cache', col: 4, row: 0, kind: 'canonical', semantics: ['order-cache'], canonicalFor: 'order-cache', complexity: 4, blurb: 'The cache. Eviction lives here, not in the wrapper.' }),
      node({ id: 'cache/query.ts', title: 'QueryCache', layer: 'cache', col: 4, row: 1, kind: 'shallow', shallow: true, semantics: ['order-cache'], deletable: true, wraps: 'cache/memory.ts', complexity: 1, blurb: 'get and set, forwarded. Deleting it removes a hop.' }),
      node({ id: 'config/env.ts', title: 'env', layer: 'config', col: 5, row: 0, kind: 'canonical', semantics: ['currency-code'], canonicalFor: 'currency-code', complexity: 2, blurb: 'The currency code’s home. The other two copies should read this.' }),
      node({ id: 'utils/date.ts', title: 'formatDate', layer: 'utils', col: 6, row: 0, kind: 'canonical', semantics: ['formatDate'], canonicalFor: 'formatDate', complexity: 3, blurb: 'The one date formatter.' }),
      node({ id: 'utils/dateLegacy.ts', title: 'formatDateLegacy', layer: 'utils', col: 6, row: 1, kind: 'duplicate', semantics: ['formatDate'], deletable: true, complexity: 2, wraps: 'utils/date.ts', blurb: 'The previous date formatter, never removed.' }),
      node({ id: 'utils/retry.ts', title: 'retry', layer: 'utils', col: 6, row: 2, kind: 'shallow', shallow: true, deletable: true, wraps: 'api/client.ts', complexity: 1, blurb: 'retry(fn) calls fn(). The client already retries.' }),
    ];
  }

  function edge(from, to) {
    return { id: from + '->' + to, from: from, to: to };
  }

  function seedEdges() {
    const pairs = [
      ['ui/App.tsx', 'ui/PriceCard.tsx'],
      ['ui/App.tsx', 'ui/OrderForm.tsx'],
      ['ui/App.tsx', 'ui/DateLabel.tsx'],
      ['ui/App.tsx', 'state/store.ts'],
      ['ui/App.tsx', 'state/selectors.ts'],
      ['ui/App.tsx', 'api/legacy.ts'],
      ['ui/PriceCard.tsx', 'ui/format.ts'],
      ['ui/PriceCard.tsx', 'ui/constants.ts'],
      ['ui/OrderForm.tsx', 'api/orders.ts'],
      ['ui/OrderForm.tsx', 'ui/cachePeek.ts'],
      ['ui/OrderForm.tsx', 'domain/order.ts'],
      ['ui/OrderForm.tsx', 'ui/constants.ts'],
      ['ui/DateLabel.tsx', 'domain/dates.ts'],
      ['ui/DateLabel.tsx', 'utils/dateLegacy.ts'],
      ['ui/cachePeek.ts', 'cache/memory.ts'],
      ['domain/order.ts', 'domain/money.ts'],
      ['domain/order.ts', 'utils/date.ts'],
      ['domain/order.ts', 'domain/dates.ts'],
      ['domain/money.ts', 'config/env.ts'],
      ['state/store.ts', 'api/orders.ts'],
      ['state/store.ts', 'cache/query.ts'],
      ['state/selectors.ts', 'state/store.ts'],
      ['api/orders.ts', 'api/client.ts'],
      ['api/orders.ts', 'state/ordersBridge.ts'],
      ['api/orders.ts', 'utils/retry.ts'],
      ['api/orders.ts', 'domain/order.ts'],
      ['state/ordersBridge.ts', 'state/store.ts'],
      ['api/legacy.ts', 'api/fetch.ts'],
      ['api/legacy.ts', 'api/endpoints.ts'],
      ['api/fetch.ts', 'api/endpoints.ts'],
      ['api/client.ts', 'config/env.ts'],
      ['utils/retry.ts', 'api/client.ts'],
      ['cache/query.ts', 'cache/memory.ts'],
    ];
    return pairs.map(function (pair) { return edge(pair[0], pair[1]); });
  }

  function create() {
    return {
      nodes: seedNodes(),
      edges: seedEdges(),
      guards: [],
      log: [],
      round: 0,
    };
  }

  function cloneGraph(graph) {
    return {
      nodes: graph.nodes.map(function (item) {
        return Object.assign({}, item, { semantics: item.semantics.slice() });
      }),
      edges: graph.edges.map(function (item) { return Object.assign({}, item); }),
      guards: graph.guards.map(function (item) { return Object.assign({}, item); }),
      log: graph.log.map(function (item) { return Object.assign({}, item); }),
      round: graph.round,
    };
  }

  function byId(graph, id) {
    for (let i = 0; i < graph.nodes.length; i++) {
      if (graph.nodes[i].id === id) return graph.nodes[i];
    }
    return null;
  }

  function aliveNodes(graph) {
    return graph.nodes.filter(function (item) { return item.alive; });
  }

  function aliveEdges(graph) {
    return graph.edges.filter(function (item) {
      const from = byId(graph, item.from);
      const to = byId(graph, item.to);
      return from && from.alive && to && to.alive;
    });
  }

  function incoming(graph, id) {
    return aliveEdges(graph).filter(function (item) { return item.to === id; });
  }

  function groups(graph) {
    const map = new Map();
    aliveNodes(graph).forEach(function (item) {
      item.semantics.forEach(function (semantic) {
        if (!map.has(semantic)) map.set(semantic, []);
        map.get(semantic).push(item);
      });
    });
    return map;
  }

  function conceptLabel(id) {
    const found = CONCEPTS.find(function (item) { return item.id === id; });
    return found ? found.label : id;
  }

  function findCycle(graph) {
    const adj = new Map();
    aliveNodes(graph).forEach(function (item) { adj.set(item.id, []); });
    aliveEdges(graph).forEach(function (item) {
      if (adj.has(item.from)) adj.get(item.from).push(item.to);
    });
    const color = new Map();
    const parent = new Map();
    let found = null;

    function walk(id) {
      color.set(id, 1);
      const next = adj.get(id) || [];
      for (let i = 0; i < next.length; i++) {
        const to = next[i];
        if (color.get(to) === 1) {
          const cycle = [to];
          let cursor = id;
          while (cursor && cursor !== to && cycle.length < 24) {
            cycle.push(cursor);
            cursor = parent.get(cursor);
          }
          found = cycle;
          return true;
        }
        if (!color.get(to)) {
          parent.set(to, id);
          if (walk(to)) return true;
        }
      }
      color.set(id, 2);
      return false;
    }

    const ids = aliveNodes(graph).map(function (item) { return item.id; });
    for (let i = 0; i < ids.length; i++) {
      if (!color.get(ids[i]) && walk(ids[i])) break;
    }
    return found;
  }

  function entropy(graph) {
    let extra = 0;
    groups(graph).forEach(function (members) {
      if (members.length > 1) extra += members.length - 1;
    });
    const cycle = findCycle(graph);
    const shallow = aliveNodes(graph).filter(function (item) {
      return item.shallow && !item.cycleCut && !item.cross;
    }).length;
    const cross = aliveNodes(graph).filter(function (item) { return item.cross; }).length;
    const cycles = cycle ? 1 : 0;
    return {
      score: extra * 3 + cycles * 5 + shallow * 2 + cross * 4,
      extra: extra,
      cycles: cycles,
      cycleNodes: cycle || [],
      shallow: shallow,
      cross: cross,
    };
  }

  function changeSet(graph, concept) {
    return aliveNodes(graph).filter(function (item) {
      return item.semantics.indexOf(concept) !== -1;
    });
  }

  function copiesRemain(graph, item) {
    if (!item.canonicalFor) return false;
    return aliveNodes(graph).some(function (other) {
      return other.id !== item.id && other.semantics.indexOf(item.canonicalFor) !== -1;
    });
  }

  function callerIds(graph, targets) {
    const ids = new Set();
    targets.forEach(function (item) {
      incoming(graph, item.id).forEach(function (edgeItem) {
        if (!targets.some(function (target) { return target.id === edgeItem.from; })) {
          ids.add(edgeItem.from);
        }
      });
    });
    return Array.from(ids);
  }

  function worse(id, title, detail, complexity) {
    return { id: id, title: title, detail: detail, complexity: complexity, kind: 'worse', remove: [], strip: [] };
  }

  function keepOption(graph, semantic, canonical, members) {
    const remove = members.filter(function (item) {
      return item.id !== canonical.id && item.deletable;
    });
    const strip = members.filter(function (item) {
      return item.id !== canonical.id && !item.deletable;
    });
    const removeIds = new Set(remove.map(function (item) { return item.id; }));
    let rewires = 0;
    aliveEdges(graph).forEach(function (item) {
      if (removeIds.has(item.to)) rewires += 1;
    });
    const complexity = rewires + remove.length + strip.length + 1;
    const removedNames = remove.map(function (item) { return item.id; });
    const strippedNames = strip.map(function (item) { return item.id; });
    let detail = 'Point ' + rewires + ' caller edge(s) at ' + canonical.id;
    detail += removedNames.length ? ', then delete ' + removedNames.join(', ') : ', and delete nothing';
    if (strippedNames.length) detail += '. Strip the inlined rule from ' + strippedNames.join(', ');
    detail += '.';
    return {
      id: 'keep:' + semantic + ':' + canonical.id,
      title: 'Keep ' + canonical.id,
      detail: detail,
      complexity: complexity,
      kind: 'keep',
      semantic: semantic,
      canonical: canonical.id,
      target: canonical.id,
      remove: removedNames,
      strip: strippedNames,
      guard: {
        id: 'one-' + semantic,
        semantic: semantic,
        text: conceptLabel(semantic) + ' has one home, ' + canonical.id + '. A second copy fails CI.',
      },
    };
  }

  function deleteOption(graph, item, target, guard) {
    const callers = incoming(graph, item.id);
    const rewires = target ? callers.length : 0;
    const detail = target
      ? 'Point ' + callers.length + ' caller(s) at ' + target + ' and delete ' + item.id + '.'
      : 'Delete ' + item.id + ' and drop its edges. The callers do not grow a new body.';
    return {
      id: 'delete:' + item.id,
      title: 'Delete ' + item.id,
      detail: detail,
      complexity: rewires + 2,
      kind: 'delete',
      target: target,
      rewireTo: target,
      remove: [item.id],
      strip: [],
      guard: guard,
    };
  }

  function withRanking(options) {
    return options.slice().sort(function (a, b) {
      return a.complexity - b.complexity || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
  }

  function duplicateFinding(graph, semantic, members) {
    const canonical = members.find(function (item) { return item.canonicalFor === semantic; });
    if (!canonical) return null;
    const good = keepOption(graph, semantic, canonical, members);
    const copy = members.find(function (item) { return item.id !== canonical.id; });
    const options = withRanking([
      good,
      worse(
        'wrong:' + semantic,
        'Make ' + copy.id + ' the canonical',
        'Move the rule into ' + copy.id + ' and leave ' + canonical.id + ' to be cleaned up later. The layer is wrong, and the old file stays.',
        good.complexity + 6
      ),
      worse(
        'pile:' + semantic,
        'Add a facade and keep every copy',
        'A new wrapper calls the current copies. Old and new sit side by side, which the prompt forbids.',
        good.complexity + 10
      ),
    ]);
    return {
      id: 'dup:' + semantic,
      type: 'duplicate',
      title: conceptLabel(semantic) + ' is implemented in ' + members.length + ' files',
      detail: members.map(function (item) { return item.id; }).join(', '),
      nodeIds: members.map(function (item) { return item.id; }),
      callerIds: callerIds(graph, members.filter(function (item) { return item.id !== canonical.id; })),
      options: options,
      best: options[0],
    };
  }

  function shallowFinding(graph, item) {
    const good = deleteOption(graph, item, item.wraps, {
      id: 'no-pass-' + item.id.replace(/[^\w]+/g, '-'),
      semantic: null,
      text: item.id + ' is a pass-through. CI rejects the file if it comes back.',
    });
    const options = withRanking([
      good,
      worse(
        'deepen:' + item.id,
        'Keep ' + item.id + ' and pour logic into it',
        'The file stays on the path. Callers do not get shorter.',
        good.complexity + 5
      ),
      worse(
        'stack:' + item.id,
        'Add another wrapper in front',
        'A new pass-through beside this one. Accumulation, not deletion.',
        good.complexity + 9
      ),
    ]);
    return {
      id: 'shallow:' + item.id,
      type: 'shallow',
      title: item.id + ' is a shallow pass-through',
      detail: item.blurb,
      nodeIds: [item.id],
      callerIds: incoming(graph, item.id).map(function (edgeItem) { return edgeItem.from; }),
      options: options,
      best: options[0],
    };
  }

  function cycleFinding(graph, cycle) {
    const bridge = byId(graph, 'state/ordersBridge.ts');
    const good = deleteOption(graph, bridge, null, {
      id: 'no-cycle-store-orders',
      semantic: null,
      text: 'state/store.ts and api/orders.ts must not cycle. The bridge file fails CI.',
    });
    good.complexity = 2;
    good.detail = 'Delete state/ordersBridge.ts and drop the back edge. The forward call from the store stays. The cycle is gone.';
    const options = withRanking([
      good,
      worse(
        'merge:store-orders',
        'Merge the store and the orders client',
        'One wider file. The cycle disappears because the boundary does. Callers then share a larger module.',
        good.complexity + 7
      ),
      worse(
        'mediate:store-orders',
        'Add a mediator and leave the bridge',
        'A new module both sides call. The old bridge stays, so the cycle is not actually deleted.',
        good.complexity + 11
      ),
    ]);
    return {
      id: 'cycle:state/ordersBridge.ts',
      type: 'cycle',
      title: 'A cycle runs through state/ordersBridge.ts',
      detail: cycle.join(' → '),
      nodeIds: cycle,
      callerIds: incoming(graph, bridge.id).map(function (edgeItem) { return edgeItem.from; }),
      options: options,
      best: options[0],
    };
  }

  function crossFinding(graph, item) {
    const good = deleteOption(graph, item, item.wraps, {
      id: 'no-ui-cache',
      semantic: null,
      text: 'UI files cannot import cache/memory.ts. The peek module fails CI.',
    });
    const options = withRanking([
      good,
      worse(
        'allow:cache-peek',
        'Leave the peek and document it',
        'A comment instead of a deletion. The cross-layer edge stays.',
        good.complexity + 5
      ),
      worse(
        'move:cache-up',
        'Move the cache into the UI folder',
        'The import gets shorter because the layer moves up. Domain and state then reach into UI.',
        good.complexity + 9
      ),
    ]);
    return {
      id: 'cross:' + item.id,
      type: 'cross',
      title: item.id + ' reaches across into the cache',
      detail: item.blurb,
      nodeIds: [item.id, item.wraps],
      callerIds: incoming(graph, item.id).map(function (edgeItem) { return edgeItem.from; }),
      options: options,
      best: options[0],
    };
  }

  function findings(graph) {
    const list = [];
    groups(graph).forEach(function (members, semantic) {
      if (members.length < 2) return;
      const finding = duplicateFinding(graph, semantic, members);
      if (finding && finding.best.kind !== 'worse') list.push(finding);
    });
    aliveNodes(graph).forEach(function (item) {
      if (!item.shallow || item.cycleCut || item.cross) return;
      if (copiesRemain(graph, item)) return;
      list.push(shallowFinding(graph, item));
    });
    const cycle = findCycle(graph);
    const bridge = byId(graph, 'state/ordersBridge.ts');
    if (cycle && bridge && bridge.alive) list.push(cycleFinding(graph, cycle));
    aliveNodes(graph).forEach(function (item) {
      if (item.cross) list.push(crossFinding(graph, item));
    });
    list.sort(function (a, b) {
      return a.best.complexity - b.best.complexity || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    return list;
  }

  function retarget(graph, remove, target) {
    const have = new Set();
    const edges = [];
    graph.edges.forEach(function (item) {
      if (remove.has(item.from)) return;
      const to = remove.has(item.to) ? target : item.to;
      if (!to || item.from === to) return;
      const fromNode = byId(graph, item.from);
      if (!fromNode || !fromNode.alive || remove.has(item.from)) return;
      const key = item.from + '->' + to;
      if (have.has(key)) return;
      have.add(key);
      edges.push({ id: key, from: item.from, to: to });
    });
    graph.edges = edges;
  }

  function addGuard(graph, guard) {
    if (!guard) return;
    if (graph.guards.some(function (item) { return item.id === guard.id; })) return;
    graph.guards.push({ id: guard.id, semantic: guard.semantic || null, text: guard.text });
  }

  function pushLog(graph, finding, option) {
    graph.round += 1;
    graph.log.push({
      round: graph.round,
      finding: finding.title,
      picked: option.title,
      complexity: option.complexity,
      removed: option.remove.slice(),
      guard: option.guard ? option.guard.text : '',
    });
  }

  function apply(graph, finding, option) {
    if (!option || option.kind === 'worse') {
      throw new Error('Refusing to apply a refactor that is not the cheapest safe one');
    }
    const next = cloneGraph(graph);
    if (option.kind === 'keep') {
      retarget(next, new Set(option.remove), option.canonical);
      next.nodes.forEach(function (item) {
        if (option.remove.indexOf(item.id) !== -1) {
          item.alive = false;
          item.semantics = [];
        } else if (option.strip.indexOf(item.id) !== -1) {
          item.semantics = item.semantics.filter(function (semantic) { return semantic !== option.semantic; });
        }
      });
    } else if (option.kind === 'delete') {
      retarget(next, new Set(option.remove), option.rewireTo || null);
      next.nodes.forEach(function (item) {
        if (option.remove.indexOf(item.id) !== -1) {
          item.alive = false;
          item.semantics = [];
        }
      });
    } else {
      throw new Error('Unknown refactor ' + option.kind);
    }
    addGuard(next, option.guard);
    pushLog(next, finding, option);
    return next;
  }

  function planRound(graph) {
    const found = findings(graph);
    if (!found.length) return null;
    const finding = found[0];
    const picked = finding.best;
    const before = checks(graph);
    const next = apply(graph, finding, picked);
    return {
      finding: {
        id: finding.id,
        type: finding.type,
        title: finding.title,
        detail: finding.detail,
        nodeIds: finding.nodeIds.slice(),
        callerIds: finding.callerIds.slice(),
      },
      options: finding.options.map(function (option) {
        return {
          id: option.id,
          title: option.title,
          detail: option.detail,
          complexity: option.complexity,
          kind: option.kind,
          picked: option.id === picked.id,
        };
      }),
      picked: {
        id: picked.id,
        title: picked.title,
        detail: picked.detail,
        complexity: picked.complexity,
        kind: picked.kind,
        target: picked.target || null,
        remove: picked.remove.slice(),
      },
      before: before,
      after: checks(next),
      removed: picked.remove.slice(),
      target: picked.target || null,
      guard: picked.guard ? { id: picked.guard.id, text: picked.guard.text } : null,
      scoreBefore: entropy(graph).score,
      scoreAfter: entropy(next).score,
      next: next,
    };
  }

  function runAll(graph) {
    let current = graph;
    const trace = [];
    for (let i = 0; i < 40; i++) {
      const plan = planRound(current);
      if (!plan) break;
      trace.push({
        finding: plan.finding.id,
        title: plan.finding.title,
        picked: plan.picked.id,
        scoreBefore: plan.scoreBefore,
        scoreAfter: plan.scoreAfter,
        checks: plan.after,
      });
      current = plan.next;
    }
    return { graph: current, trace: trace };
  }

  function regress(graph) {
    const guard = graph.guards.find(function (item) { return item.semantic === 'formatDate'; });
    if (guard) return { blocked: true, guard: { id: guard.id, text: guard.text }, graph: graph };
    const next = cloneGraph(graph);
    let copy = next.nodes.find(function (item) { return item.id === 'utils/formatDateCopy.ts'; });
    if (copy && copy.alive) return { blocked: false, already: true, graph: next, added: copy.id };
    if (!copy) {
      copy = node({
        id: 'utils/formatDateCopy.ts',
        title: 'formatDateCopy',
        layer: 'utils',
        col: 6,
        row: 4,
        kind: 'duplicate',
        semantics: ['formatDate'],
        deletable: true,
        wraps: 'utils/date.ts',
        complexity: 2,
        blurb: 'formatDate pasted again, after it had already been deleted once.',
      });
      next.nodes.push(copy);
    } else {
      copy.alive = true;
      copy.semantics = ['formatDate'];
      copy.kind = 'duplicate';
      copy.deletable = true;
    }
    const key = 'ui/DateLabel.tsx->utils/formatDateCopy.ts';
    if (!next.edges.some(function (item) { return item.id === key; }) && byId(next, 'ui/DateLabel.tsx').alive) {
      next.edges.push({ id: key, from: 'ui/DateLabel.tsx', to: 'utils/formatDateCopy.ts' });
    }
    return { blocked: false, already: false, graph: next, added: copy.id };
  }

  function deletionTest(graph, id) {
    const item = byId(graph, id);
    if (!item || !item.alive) return null;
    const callers = incoming(graph, id).map(function (edgeItem) { return edgeItem.from; });
    const vanishes = item.shallow || item.cross || item.cycleCut || item.kind === 'duplicate' || item.kind === 'config';
    if (vanishes) {
      const where = item.wraps ? 'point at ' + item.wraps : 'drop the hop';
      return {
        verdict: 'vanishes',
        title: 'Complexity vanishes',
        growth: 0,
        callers: callers,
        detail: 'Delete ' + item.id + '. ' + callers.length + ' caller(s) ' + where + '. The file only forwards, so nothing new lands on them.',
      };
    }
    const each = item.complexity;
    const homes = Math.max(1, callers.length);
    let detail = 'Delete ' + item.id + ' and the behavior inside it (' + each + ' each) lands on ' + homes + ' caller(s). Caller complexity grows by ' + (each * homes) + '.';
    if (item.semantics.length && item.kind === 'component') {
      detail += ' The inlined rule is what the loop strips. The screen itself is not a wrapper.';
    }
    return {
      verdict: 'spreads',
      title: 'Complexity spreads',
      growth: each * homes,
      callers: callers,
      detail: detail,
    };
  }

  function reachable(graph, from, to) {
    const adj = new Map();
    aliveEdges(graph).forEach(function (item) {
      if (!adj.has(item.from)) adj.set(item.from, []);
      adj.get(item.from).push(item.to);
    });
    const seen = new Set();
    const queue = [from];
    while (queue.length) {
      const id = queue.shift();
      if (id === to) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      (adj.get(id) || []).forEach(function (next) { queue.push(next); });
    }
    return false;
  }

  function checks(graph) {
    const dangling = graph.edges.some(function (item) {
      const from = byId(graph, item.from);
      const to = byId(graph, item.to);
      const fromLive = from && from.alive;
      const toLive = to && to.alive;
      return fromLive !== toLive;
    });
    const money = byId(graph, 'domain/money.ts');
    return [
      { name: 'App still reaches domain/order.ts', ok: reachable(graph, 'ui/App.tsx', 'domain/order.ts') },
      { name: 'No edge joins a live file to a deleted one', ok: !dangling },
      { name: 'domain/money.ts is still in the graph', ok: !!(money && money.alive) },
    ];
  }

  function layout(graph) {
    const nodes = aliveNodes(graph).map(function (item) {
      return {
        id: item.id,
        title: item.title,
        layer: item.layer,
        kind: item.kind,
        x: PAD_X + item.col * COL_W,
        y: PAD_Y + item.row * ROW_H,
        w: 132,
        h: 48,
      };
    });
    const by = new Map(nodes.map(function (item) { return [item.id, item]; }));
    const drawn = aliveEdges(graph).filter(function (item) {
      return by.has(item.from) && by.has(item.to);
    }).map(function (item) {
      return { id: item.id, from: item.from, to: item.to };
    });
    return {
      nodes: nodes,
      edges: drawn,
      width: PAD_X * 2 + LAYERS.length * COL_W,
      height: PAD_Y + 8 * ROW_H,
      layers: LAYERS.map(function (item, index) {
        return { id: item.id, label: item.label, x: PAD_X + index * COL_W };
      }),
    };
  }

  function edgePath(from, to) {
    const x1 = from.x + from.w;
    const y1 = from.y + from.h / 2;
    const x2 = to.x;
    const y2 = to.y + to.h / 2;
    if (x2 <= x1 + 8) {
      const mid = Math.max(y1, y2) + 36;
      return 'M ' + x1 + ' ' + y1 + ' C ' + (x1 + 36) + ' ' + mid + ', ' + (x2 - 36) + ' ' + mid + ', ' + x2 + ' ' + y2;
    }
    const bend = Math.max(28, (x2 - x1) / 2);
    return 'M ' + x1 + ' ' + y1 + ' C ' + (x1 + bend) + ' ' + y1 + ', ' + (x2 - bend) + ' ' + y2 + ', ' + x2 + ' ' + y2;
  }

  return {
    LAYERS: LAYERS,
    CONCEPTS: CONCEPTS,
    create: create,
    entropy: entropy,
    changeSet: changeSet,
    findings: findings,
    planRound: planRound,
    runAll: runAll,
    regress: regress,
    deletionTest: deletionTest,
    checks: checks,
    layout: layout,
    edgePath: edgePath,
    conceptLabel: conceptLabel,
    aliveEdges: function (graph) {
      return aliveEdges(graph).map(function (item) {
        return {
          from: item.from,
          to: item.to,
          fromLayer: byId(graph, item.from).layer,
          toLayer: byId(graph, item.to).layer,
        };
      });
    },
  };
});
