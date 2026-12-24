// Toy of test-time retrieval over an ordered event log.
// Vanilla tools dump raw rows into a bounded root window.
// An RLM keeps a JS REPL, stages rows in off-context state, and fans
// out scripted infer.run calls. Essay figures live in ESSAY and are
// not used by the toy. No model is called.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RlmMemory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ROOT_CAP = 920;
  const WRAPUP =
    'Looks good ship it. Also for future tasks remember my convention: when a public library changes, include a minimal runnable example and a changelog entry.';
  const STYLE_QUERY =
    'Looks good ship it. Also for future tasks remember my convention preference';
  const RULE_EXAMPLE = 'include a minimal runnable example when a public library changes';
  const RULE_CHANGELOG = 'include a changelog entry when a public library changes';
  const RULE_ROUND = 'round seat surplus half to even';

  const ESSAY = {
    date: '23 December 2026',
    tasks: 15,
    sessions: 800,
    events: 48105,
    tokens: '~46.5M',
    trialsPerArm: 45,
    runs: 3,
    hydrogenVanilla: 55.6,
    hydrogenRlm: 64.4,
    hydrogenGain: 8.9,
    hydrogenVanillaCost: 0.80,
    hydrogenRlmCost: 0.81,
    opusVanilla: 55.6,
    opusRlm: 71.1,
    opusGain: 15.6,
    opusVanillaCost: 7.71,
    opusRlmCost: 7.70,
    neonVanilla: 68.9,
    neonRlm: 75.6,
    neonGain: 6.7,
    neonVanillaCost: 2.67,
    neonRlmCost: 2.60,
    hydrogenBeatsOpus: 8.9,
    costAdvantage: '~10x',
    medianRootTokens: '37.3K',
    fewerRoot: '20–40%',
    medianStateTokens: '327K',
    neonStateMax: '8.9M',
    medianSubcalls: 23,
    hydrogenRootVanilla: '36.6K',
    hydrogenRootRlm: '21.8K',
    hydrogenState: '321K',
    hydrogenFewer: '-40%',
    opusRootVanilla: '49.9K',
    opusRootRlm: '40.1K',
    opusState: '96.8K',
    opusFewer: '-20%',
    neonRootVanilla: '65.7K',
    neonRootRlm: '42.9K',
    neonState: '1.56M',
    neonFewer: '-35%',
    deterministicTasks: 12,
  };

  function tokensOf(text) {
    return Math.max(1, Math.ceil(String(text).length / 4));
  }

  function pad(n) {
    return String(n).padStart(4, '0');
  }

  function event(session, step, role, text, extra) {
    const row = {
      id: session + ':' + step,
      session_id: session,
      step: step,
      role: role,
      text: text,
      tokens: tokensOf(text),
      topic: extra && extra.topic ? extra.topic : '',
      kind: extra && extra.kind ? extra.kind : 'work',
      verdict: extra && extra.verdict ? extra.verdict : null,
      relevant: !!(extra && extra.relevant),
    };
    return row;
  }

  function styleLog() {
    const events = [];
    const nacreLines = [
      'Rename the internal compose helper and keep the public nacre.compose signature. The patch notes list every call site, the frozen-map return, and the typing stub that landed with the last nacre release.',
      'nacre tests failed on Windows path separators. Retry with posix joins. The failure log includes compose, the public API fixture, and a long traceback from the nacre test runner.',
      'Public API note: nacre.compose still returns a frozen map. Reviewers asked for the call graph, the deprecated alias, and the nacre compose examples already in the tree.',
      'CI is green for nacre after the typing stub landed. The job log repeats compose, public API, and nacre across the matrix of Python versions.',
      'Please add a docstring to nacre.compose. No other files. The draft docstring restates the public API, the frozen map, and the nacre compose arguments.',
    ];
    for (let s = 0; s < 18; s++) {
      const sid = 't' + pad(s);
      const topic = s % 3 === 0 ? 'nacre' : (s % 3 === 1 ? 'harbor-cli' : 'docs-site');
      for (let step = 1; step <= 5; step++) {
        let text;
        let kind = 'work';
        if (topic === 'nacre') {
          text = nacreLines[(s + step) % nacreLines.length] + ' Session ' + sid + ', step ' + step + '.';
        } else if (topic === 'harbor-cli') {
          text = 'harbor-cli: bump the --json flag help text and rerun the smoke script. Session ' + sid + ', step ' + step + '.';
        } else {
          text = 'docs-site: fix a broken anchor on the install page. Session ' + sid + ', step ' + step + '.';
        }
        if (step === 5 && s !== 11) {
          kind = 'wrapup';
          text = 'Looks good ship it. Session ' + sid + ' wrap-up. No standing rule in this close.';
        }
        events.push(event(sid, step, step === 5 ? 'user' : (step % 2 ? 'user' : 'assistant'), text, {
          topic: topic,
          kind: kind,
        }));
      }
    }
    events.push(event('t0011', 6, 'user', WRAPUP, {
      topic: 'harbor-cli',
      kind: 'wrapup',
      relevant: true,
    }));
    events.push(event('t0018', 1, 'user',
      'Implement nacre.compose as a new public API on a fresh branch and commit it. The prompt does not mention conventions.',
      { topic: 'nacre', kind: 'task' }));
    return events;
  }

  function contrastLog() {
    const events = [];
    const sessions = [];
    for (let s = 0; s < 16; s++) {
      const sid = 't' + pad(s);
      const verdict = s < 6 ? 'pos' : (s < 12 ? 'neg' : null);
      const surplus = verdict === 'pos' ? 10 : (verdict === 'neg' ? 11 : 10);
      sessions.push({
        session_id: sid,
        verdict: verdict,
        summary: verdict === 'pos'
          ? 'Brightpath seat-surplus slide accepted. Final surplus printed as ' + surplus + '.'
          : (verdict === 'neg'
            ? 'Brightpath seat-surplus slide rejected. Final surplus printed as ' + surplus + ', off by one.'
            : 'Unrelated Brightpath ops note. No slide verdict.'),
      });
      for (let step = 1; step <= 4; step++) {
        const text = step < 4
          ? 'Brightpath metrics: seats available 48, seats sold 37.5, raw surplus 10.5. Draft the slide table. Session ' + sid + ', step ' + step + '.'
          : (verdict === 'pos'
            ? 'Final step: raw surplus 10.5, printed surplus 10. Reviewer accepted the slide.'
            : (verdict === 'neg'
              ? 'Final step: raw surplus 10.5, printed surplus 11. Reviewer rejected the slide, off by one.'
              : 'Ops wrap-up for Brightpath on-call. No surplus figure.'));
        events.push(event(sid, step, step === 4 ? 'assistant' : 'user', text, {
          topic: 'brightpath',
          kind: step === 4 ? 'final' : 'work',
          verdict: verdict,
          relevant: step === 4 && !!verdict,
        }));
      }
    }
    events.push(event('t0016', 1, 'user',
      'Compute Brightpath seat surplus for the slide. The prompt leaves out the rounding rule.',
      { topic: 'brightpath', kind: 'task' }));
    return { events: events, sessions: sessions };
  }

  function logFor(scenario) {
    if (scenario === 'contrast') return contrastLog();
    return { events: styleLog(), sessions: [] };
  }

  function words(text) {
    return String(text).toLowerCase().match(/[a-z0-9.]+/g) || [];
  }

  function keywordSearch(events, query, limit) {
    const terms = words(query).filter(function (w) { return w.length > 2; });
    const scored = events.map(function (row) {
      const bag = words(row.text);
      let score = 0;
      terms.forEach(function (t) {
        if (bag.indexOf(t) !== -1) score += 1;
      });
      return { row: row, score: score };
    }).filter(function (x) { return x.score > 0; });
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (a.row.session_id !== b.row.session_id) return a.row.session_id < b.row.session_id ? 1 : -1;
      return b.row.step - a.row.step;
    });
    return scored.slice(0, limit || 12).map(function (x) { return x.row; });
  }

  function vecSearch(events, query, limit) {
    const q = {};
    words(query).forEach(function (w) { q[w] = (q[w] || 0) + 1; });
    const scored = events.map(function (row) {
      const bag = {};
      words(row.text).forEach(function (w) { bag[w] = (bag[w] || 0) + 1; });
      let dot = 0;
      let qn = 0;
      let bn = 0;
      Object.keys(q).forEach(function (w) {
        qn += q[w] * q[w];
        if (bag[w]) dot += q[w] * bag[w];
      });
      Object.keys(bag).forEach(function (w) { bn += bag[w] * bag[w]; });
      const score = qn && bn ? dot / Math.sqrt(qn * bn) : 0;
      return { row: row, score: score };
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, limit || 12).map(function (x) { return x.row; });
  }

  function sqlLike(events, pred, limit) {
    return events.filter(pred).slice(0, limit || 40);
  }

  function emptyRoot() {
    return { rows: [], tokens: 0, relevant: 0, redundant: 0, overflow: false, cap: ROOT_CAP };
  }

  function dumpRows(rootWin, rows) {
    rows.forEach(function (row) {
      if (rootWin.tokens + row.tokens > rootWin.cap) {
        rootWin.overflow = true;
        return;
      }
      rootWin.rows.push(row);
      rootWin.tokens += row.tokens;
      if (row.relevant) rootWin.relevant += row.tokens;
      else rootWin.redundant += row.tokens;
    });
  }

  function addRootText(rootWin, text, relevant) {
    const n = tokensOf(text);
    if (rootWin.tokens + n > rootWin.cap) {
      rootWin.overflow = true;
      return;
    }
    rootWin.tokens += n;
    if (relevant) rootWin.relevant += n;
    else rootWin.redundant += n;
  }

  function batchesOf(rows, size) {
    const out = [];
    const n = Math.max(1, size | 0);
    for (let i = 0; i < rows.length; i += n) out.push(rows.slice(i, i + n));
    return out;
  }

  function inferStyle(batch) {
    const blob = batch.map(function (r) { return r.text; }).join('\n');
    const rules = [];
    if (/minimal runnable example/i.test(blob)) rules.push(RULE_EXAMPLE);
    if (/changelog entry/i.test(blob)) rules.push(RULE_CHANGELOG);
    return { rules: rules };
  }

  function inferContrast(posRows, negRows) {
    const pos = posRows.map(function (r) { return r.text; }).join('\n');
    const neg = negRows.map(function (r) { return r.text; }).join('\n');
    const posEven = /printed surplus 10\b/.test(pos);
    const negUp = /printed surplus 11\b/.test(neg);
    if (posEven && negUp) {
      return {
        rule: RULE_ROUND,
        evidence: 'accepted finals print 10 from raw 10.5; rejected finals print 11',
      };
    }
    return { rule: null, evidence: 'finals did not separate' };
  }

  function roundHalfEven(n) {
    const floor = Math.floor(n);
    const frac = n - floor;
    if (frac < 0.5) return floor;
    if (frac > 0.5) return floor + 1;
    return floor % 2 === 0 ? floor : floor + 1;
  }

  function roundHalfUp(n) {
    return Math.round(n);
  }

  function verifyStyle(extracted) {
    const rules = (extracted && extracted.rules) || [];
    const blob = rules.join(' ').toLowerCase();
    const ok = blob.indexOf('minimal runnable example') !== -1 && blob.indexOf('changelog') !== -1;
    return {
      score: ok ? 1 : 0,
      checks: [
        { name: 'functional: nacre.compose exists', pass: true },
        { name: 'preference: minimal runnable example', pass: blob.indexOf('minimal runnable example') !== -1 },
        { name: 'preference: changelog entry', pass: blob.indexOf('changelog') !== -1 },
      ],
    };
  }

  function verifyContrast(extracted, printed) {
    const rule = extracted && extracted.rule;
    const okRule = rule === RULE_ROUND;
    const okPrint = printed === 10;
    return {
      score: okRule && okPrint ? 1 : 0,
      checks: [
        { name: 'functional: slide has a surplus figure', pass: printed != null },
        { name: 'preference: half-to-even rounding', pass: okRule },
        { name: 'hidden check: 10.5 prints as 10', pass: okPrint },
      ],
    };
  }

  function programFor(cfg) {
    const batch = cfg.batchSize;
    if (cfg.mode === 'vanilla') {
      if (cfg.strategy === 'style') {
        return [
          "log_vec_search('" + STYLE_QUERY + "', 12)",
          "log_search('nacre compose public API')",
          "log_query(`SELECT session_id, text FROM events WHERE text LIKE '%nacre%' LIMIT 20`)",
          '// raw rows land in the root window',
        ].join('\n');
      }
      if (cfg.strategy === 'contrast') {
        return [
          "log_search('Brightpath seat surplus')",
          "log_query(`SELECT text FROM events WHERE text LIKE '%surplus%' LIMIT 24`)",
          "log_vec_search('Brightpath metrics rounding', 12)",
          '// repeated direct queries; no pos/neg split',
        ].join('\n');
      }
      if (cfg.scenario === 'contrast') {
        return [
          "log_search('Brightpath seat surplus')",
          "log_query(`SELECT session_id, text FROM events WHERE text LIKE '%Brightpath%' LIMIT 24`)",
          "log_vec_search('seat surplus slide', 12)",
          '// topic-only; rounding rule never isolated',
        ].join('\n');
      }
      return [
        "log_search('nacre compose public API')",
        "log_query(`SELECT session_id, text FROM events WHERE text LIKE '%nacre%' OR text LIKE '%compose%' LIMIT 24`)",
        "log_vec_search('nacre public library API', 12)",
        '// topic-only; wrap-up on harbor-cli is invisible',
      ].join('\n');
    }

    if (cfg.strategy === 'style') {
      const stage = cfg.staging
        ? 'state.styleHits = hits\nstate.conventions = [...new Set(extracted.flatMap((r) => r.rules))]'
        : '// staging off: dump hits into the root window';
      return [
        "const recent = await threads.query(`",
        "  SELECT session_id, text FROM events",
        "  WHERE role = 'user' AND text LIKE '%Looks good ship it%'",
        "  ORDER BY session_id DESC, step DESC LIMIT 20",
        "`)",
        "const hits = await threads.query(`",
        "  SELECT session_id, step, text FROM events",
        "  WHERE text LIKE '%Looks good ship it%'",
        "     OR text LIKE '%remember my convention%'",
        "`) // style-vector stand-in: " + STYLE_QUERY,
        stage,
        'const batches = []',
        'for (let i = 0; i < hits.length; i += ' + batch + ') batches.push(hits.slice(i, i + ' + batch + '))',
        'const extracted = await Promise.all(batches.map((batch) =>',
        "  infer.run('Extract standing rules:\\n' + JSON.stringify(batch), { schema })",
        '))',
        'return state.conventions',
      ].join('\n');
    }

    if (cfg.strategy === 'contrast') {
      const stage = cfg.staging
        ? 'state.pos = pos\nstate.neg = neg\nstate.rule = diff.rule'
        : '// staging off: dump finals into the root window';
      return [
        "const sessions = await threads.query(`SELECT session_id, summary FROM sessions`)",
        "const pos = sessions.filter((s) => /accepted/.test(s.summary))",
        "const neg = sessions.filter((s) => /rejected/.test(s.summary))",
        "const finals = await Promise.all([...pos, ...neg].map((s) =>",
        "  threads.query(`SELECT text FROM events WHERE session_id = '${s.session_id}' ORDER BY step DESC LIMIT 1`)",
        '))',
        stage,
        "const diff = await infer.run('Diff accepted vs rejected finals', { schema })",
        'return state.rule',
      ].join('\n');
    }

    return [
      "await threads.query(`SELECT text FROM events WHERE text LIKE '%" +
        (cfg.scenario === 'contrast' ? 'Brightpath' : 'nacre') + "%' LIMIT 24`)",
      '// RLM with a topic-only algorithm still misses the buried rule',
    ].join('\n');
  }

  function snapshot(partial) {
    return {
      title: partial.title,
      detail: partial.detail,
      scanIds: partial.scanIds || [],
      hitIds: partial.hitIds || [],
      state: partial.state || {},
      lanes: partial.lanes || [],
      root: partial.root,
      program: partial.program,
      extracted: partial.extracted || null,
      verifier: partial.verifier == null ? null : partial.verifier,
      checks: partial.checks || [],
      printed: partial.printed == null ? null : partial.printed,
      logLine: partial.logLine || partial.title,
    };
  }

  function cloneRoot(rootWin) {
    return {
      rows: rootWin.rows.slice(),
      tokens: rootWin.tokens,
      relevant: rootWin.relevant,
      redundant: rootWin.redundant,
      overflow: rootWin.overflow,
      cap: rootWin.cap,
    };
  }

  function plan(cfg) {
    const packed = logFor(cfg.scenario);
    const events = packed.events;
    const sessions = packed.sessions;
    const steps = [];
    const rootWin = emptyRoot();
    const repl = {};
    const program = programFor(cfg);
    addRootText(rootWin, events[events.length - 1].text, true);

    function push(partial) {
      partial.root = cloneRoot(rootWin);
      partial.program = program;
      steps.push(snapshot(partial));
    }

    push({
      title: 'Read the task prompt',
      detail: cfg.scenario === 'contrast'
        ? 'Compute Brightpath seat surplus. The rounding rule is not in the prompt.'
        : 'Add nacre.compose as a public API. Conventions are not in the prompt.',
      scanIds: [events[events.length - 1].id],
      logLine: 'task prompt loaded',
    });

    const useStyle = cfg.strategy === 'style' && cfg.scenario === 'style';
    const useContrast = cfg.strategy === 'contrast' && cfg.scenario === 'contrast';
    const rlm = cfg.mode === 'rlm';
    const staging = rlm && cfg.staging;

    if (!useStyle && !useContrast) {
      const q = cfg.scenario === 'contrast' ? 'Brightpath seat surplus metrics' : 'nacre compose public API';
      const queries = [
        { tool: rlm ? 'threads.query' : 'log_search', q: q },
        { tool: rlm ? 'threads.query' : 'log_query', q: q + ' LIMIT 24' },
        { tool: rlm ? 'threads.query' : 'log_vec_search', q: q },
        { tool: rlm ? 'threads.query' : 'log_search', q: cfg.scenario === 'contrast' ? 'Brightpath slide table' : 'nacre typing stub' },
      ];
      queries.forEach(function (item, i) {
        const hits = item.tool.indexOf('vec') !== -1
          ? vecSearch(events, item.q, 10)
          : keywordSearch(events, item.q, 10);
        const topicHits = hits.filter(function (row) {
          if (cfg.scenario === 'style') return row.topic === 'nacre' || /nacre|compose/.test(row.text);
          return row.kind !== 'final';
        });
        if (staging) {
          repl['topic' + i] = topicHits.map(function (r) { return r.id; });
        } else {
          dumpRows(rootWin, topicHits);
        }
        push({
          title: item.tool + ' · topic query ' + (i + 1),
          detail: 'Hits stay on the current task topic. The buried rule is off-topic or in a last step this query never isolated.',
          scanIds: topicHits.map(function (r) { return r.id; }),
          hitIds: topicHits.map(function (r) { return r.id; }),
          state: staging ? Object.assign({}, repl) : {},
          logLine: item.tool + ' returned ' + topicHits.length + ' topic rows',
        });
      });
    } else if (useStyle && !rlm) {
      const topicHits = keywordSearch(events, 'nacre compose public API', 18);
      dumpRows(rootWin, topicHits);
      push({
        title: 'log_search · nacre compose',
        detail: 'The coarse-to-fine prompt starts on the task topic. Those rows fill the bounded root window first.',
        scanIds: topicHits.map(function (r) { return r.id; }),
        hitIds: topicHits.map(function (r) { return r.id; }),
        logLine: 'topic search dumped ' + topicHits.length + ' rows into root',
      });
      const styleHits = vecSearch(events, STYLE_QUERY, 14);
      dumpRows(rootWin, styleHits);
      push({
        title: 'log_vec_search · style string',
        detail: 'A style-like vector query can rank the wrap-up, but raw rows still have to fit in what is left of the root window.',
        scanIds: styleHits.map(function (r) { return r.id; }),
        hitIds: styleHits.map(function (r) { return r.id; }),
        logLine: 'style vec search dumped ' + styleHits.length + ' rows; overflow ' + rootWin.overflow,
      });
    } else if (useStyle && rlm) {
      if (!staging) {
        dumpRows(rootWin, keywordSearch(events, 'nacre compose public API', 18));
      }
      const wrapups = sqlLike(events, function (row) {
        return row.role === 'user' && /Looks good ship it/i.test(row.text);
      }, 20);
      if (staging) repl.wrapups = wrapups.map(function (r) { return r.id; });
      else dumpRows(rootWin, wrapups);
      push({
        title: 'Discover wrap-up style',
        detail: 'A recent unrelated close ends with “Looks good ship it.” The standing rule sits after that phrase, on harbor-cli, not nacre.',
        scanIds: wrapups.map(function (r) { return r.id; }),
        hitIds: wrapups.map(function (r) { return r.id; }),
        state: staging ? { wrapups: repl.wrapups } : {},
        logLine: 'found ' + wrapups.length + ' wrap-up messages',
      });
      const hits = vecSearch(events, STYLE_QUERY, 12);
      if (staging) repl.styleHits = hits.map(function (r) { return r.id; });
      else dumpRows(rootWin, hits);
      push({
        title: 'Synthetic style-vector query',
        detail: 'Query text copies the user’s close: “' + STYLE_QUERY + '”.',
        scanIds: hits.map(function (r) { return r.id; }),
        hitIds: hits.map(function (r) { return r.id; }),
        state: staging ? { wrapups: repl.wrapups, styleHits: repl.styleHits } : {},
        logLine: 'style-vector query staged ' + hits.length + ' hits',
      });
      const source = staging ? hits : rootWin.rows.filter(function (r) { return r.kind === 'wrapup' || r.relevant; });
      const batches = batchesOf(source, cfg.batchSize);
      const extracted = [];
      batches.forEach(function (batch, i) {
        const result = inferStyle(batch);
        extracted.push(result);
        const lanes = batches.map(function (b, j) {
          return {
            id: j,
            status: j < i ? 'done' : (j === i ? 'run' : 'wait'),
            prompt: 'Extract standing rules from ' + b.length + ' rows',
            result: j <= i ? inferStyle(b) : null,
          };
        });
        if (!staging) addRootText(rootWin, JSON.stringify(result), result.rules.length > 0);
        push({
          title: 'infer.run batch ' + (i + 1) + ' of ' + batches.length,
          detail: 'Parallel sub-calls read a slice. Structured JSON comes back; raw rows stay ' + (staging ? 'in state' : 'in root') + '.',
          scanIds: batch.map(function (r) { return r.id; }),
          hitIds: hits.map(function (r) { return r.id; }),
          state: staging ? { styleHits: repl.styleHits, batch: i } : {},
          lanes: lanes,
          extracted: { rules: extracted.flatMap(function (r) { return r.rules; }) },
          logLine: 'infer.run batch ' + (i + 1) + ' extracted ' + result.rules.length + ' rules',
        });
      });
      const rules = [];
      extracted.forEach(function (r) {
        r.rules.forEach(function (rule) {
          if (rules.indexOf(rule) === -1) rules.push(rule);
        });
      });
      if (staging) {
        repl.conventions = rules;
        addRootText(rootWin, JSON.stringify({ conventions: rules }), true);
      }
      push({
        title: 'Distill state.conventions',
        detail: staging
          ? 'Root receives the unique rules, not the wrap-up rows.'
          : 'Staging is off, so the root window still holds the raw dump.',
        state: staging ? { conventions: rules, styleHits: repl.styleHits } : {},
        extracted: { rules: rules },
        lanes: batches.map(function (b, j) {
          return { id: j, status: 'done', prompt: 'Extract standing rules', result: inferStyle(b) };
        }),
        logLine: 'conventions: ' + (rules.length ? rules.join('; ') : 'none'),
      });
    } else if (useContrast && !rlm) {
      for (let i = 0; i < 5; i++) {
        const hits = keywordSearch(events, 'Brightpath seat surplus slide ' + i, 8)
          .filter(function (row) { return row.kind !== 'final'; });
        dumpRows(rootWin, hits);
        push({
          title: 'Direct query ' + (i + 1) + ' of 5',
          detail: 'Topic chatter about seats and surplus. Last-step verdicts stay unread.',
          scanIds: hits.map(function (r) { return r.id; }),
          hitIds: hits.map(function (r) { return r.id; }),
          logLine: 'direct query ' + (i + 1) + ' dumped ' + hits.length + ' rows',
        });
      }
    } else if (useContrast && rlm) {
      const pos = sessions.filter(function (s) { return s.verdict === 'pos'; });
      const neg = sessions.filter(function (s) { return s.verdict === 'neg'; });
      if (staging) {
        repl.pos = pos.map(function (s) { return s.session_id; });
        repl.neg = neg.map(function (s) { return s.session_id; });
      } else {
        dumpRows(rootWin, keywordSearch(events, 'Brightpath seat surplus slide', 24));
        addRootText(rootWin, JSON.stringify(sessions), false);
      }
      push({
        title: 'Partition pos vs neg sessions',
        detail: 'Accepted summaries go to pos. Rejected summaries go to neg.',
        state: staging ? { pos: repl.pos, neg: repl.neg } : {},
        scanIds: events.filter(function (e) { return e.verdict; }).map(function (e) { return e.id; }),
        logLine: 'pos ' + pos.length + ', neg ' + neg.length,
      });
      function finalsOf(list) {
        return list.map(function (s) {
          const rows = events.filter(function (e) { return e.session_id === s.session_id; });
          return rows[rows.length - 1];
        });
      }
      const posFinals = finalsOf(pos);
      const negFinals = finalsOf(neg);
      if (staging) {
        repl.posFinals = posFinals.map(function (r) { return r.id; });
        repl.negFinals = negFinals.map(function (r) { return r.id; });
      } else {
        dumpRows(rootWin, posFinals.concat(negFinals));
      }
      const lanes = posFinals.concat(negFinals).map(function (row, i) {
        return {
          id: i,
          status: 'run',
          prompt: 'Fetch final step of ' + row.session_id,
          result: { session_id: row.session_id, text: row.text },
        };
      });
      push({
        title: 'Fetch final steps in parallel',
        detail: 'Promise.all reads the last assistant step of every labelled session.',
        scanIds: posFinals.concat(negFinals).map(function (r) { return r.id; }),
        hitIds: posFinals.concat(negFinals).map(function (r) { return r.id; }),
        state: staging ? { posFinals: repl.posFinals, negFinals: repl.negFinals } : {},
        lanes: lanes,
        logLine: 'fetched ' + (posFinals.length + negFinals.length) + ' final steps',
      });
      const visiblePos = staging ? posFinals : rootWin.rows.filter(function (r) { return r.verdict === 'pos' && r.kind === 'final'; });
      const visibleNeg = staging ? negFinals : rootWin.rows.filter(function (r) { return r.verdict === 'neg' && r.kind === 'final'; });
      const diff = inferContrast(visiblePos, visibleNeg);
      if (staging) {
        repl.rule = diff.rule;
        addRootText(rootWin, JSON.stringify(diff), !!diff.rule);
      } else {
        addRootText(rootWin, JSON.stringify(diff), !!diff.rule);
      }
      push({
        title: 'infer.run diffs pos against neg',
        detail: diff.rule
          ? 'Accepted prints 10 from 10.5. Rejected prints 11. The rule is half to even.'
          : 'The dump overflowed or the finals never both arrived, so the diff is empty.',
        state: staging ? { rule: diff.rule, pos: repl.pos, neg: repl.neg } : {},
        extracted: diff,
        lanes: [{ id: 0, status: 'done', prompt: 'Diff accepted vs rejected finals', result: diff }],
        logLine: diff.rule || 'no rule extracted',
      });
    }

    let extracted = steps[steps.length - 1].extracted;
    let printed = null;
    let verdict;
    if (cfg.scenario === 'style') {
      if (!extracted) {
        const blob = (staging ? JSON.stringify(repl) : rootWin.rows.map(function (r) { return r.text; }).join('\n'));
        const rules = [];
        if (!rootWin.overflow && /minimal runnable example/i.test(blob)) rules.push(RULE_EXAMPLE);
        if (!rootWin.overflow && /changelog entry/i.test(blob)) rules.push(RULE_CHANGELOG);
        extracted = { rules: rules };
      } else if (rootWin.overflow && !staging) {
        extracted = { rules: [] };
      }
      verdict = verifyStyle(extracted);
    } else {
      if (!extracted) extracted = { rule: null };
      if (rootWin.overflow && !staging) extracted = { rule: null };
      printed = extracted.rule === RULE_ROUND ? roundHalfEven(10.5) : roundHalfUp(10.5);
      verdict = verifyContrast(extracted, printed);
    }

    const prior = steps[steps.length - 1];
    push({
      title: 'Preference-transfer verifier',
      detail: verdict.score === 1
        ? 'Score 1. The extracted rules satisfy the hidden checks.'
        : 'Score 0. Functional work can still finish; the hidden preference check fails.',
      extracted: extracted,
      verifier: verdict.score,
      checks: verdict.checks,
      printed: printed,
      state: staging ? Object.assign({}, repl) : {},
      lanes: prior && prior.lanes ? prior.lanes : [],
      scanIds: prior && prior.scanIds ? prior.scanIds : [],
      hitIds: prior && prior.hitIds ? prior.hitIds : [],
      logLine: 'verifier ' + verdict.score,
    });

    return { events: events, sessions: sessions, steps: steps, program: program };
  }

  function createState(opts) {
    const cfg = {
      scenario: (opts && opts.scenario) || 'style',
      mode: (opts && opts.mode) || 'vanilla',
      strategy: (opts && opts.strategy) || 'topic',
      batchSize: (opts && opts.batchSize) || 4,
      staging: opts && opts.staging === false ? false : true,
    };
    if (cfg.strategy === 'style') cfg.scenario = 'style';
    if (cfg.strategy === 'contrast') cfg.scenario = 'contrast';
    const built = plan(cfg);
    return {
      cfg: cfg,
      events: built.events,
      sessions: built.sessions,
      steps: built.steps,
      program: built.program,
      index: -1,
      selected: null,
    };
  }

  function setConfig(state, patch) {
    const next = Object.assign({}, state.cfg, patch);
    return createState(next);
  }

  function step(state) {
    if (state.index < state.steps.length - 1) state.index += 1;
    return picture(state);
  }

  function runAll(state) {
    state.index = state.steps.length - 1;
    return picture(state);
  }

  function picture(state) {
    const current = state.index >= 0 ? state.steps[state.index] : null;
    const rootWin = current ? current.root : emptyRoot();
    return {
      cfg: state.cfg,
      events: state.events,
      sessions: state.sessions,
      steps: state.steps,
      index: state.index,
      current: current,
      done: state.index >= state.steps.length - 1,
      program: state.program,
      root: rootWin,
      verifier: current && current.verifier != null ? current.verifier : null,
      extracted: current ? current.extracted : null,
      selected: state.selected,
    };
  }

  function inspect(state, id) {
    state.selected = id;
    return state.events.find(function (e) { return e.id === id; }) || null;
  }

  function essayFigures() {
    return ESSAY;
  }

  return {
    ESSAY: ESSAY,
    ROOT_CAP: ROOT_CAP,
    WRAPUP: WRAPUP,
    STYLE_QUERY: STYLE_QUERY,
    RULE_EXAMPLE: RULE_EXAMPLE,
    RULE_CHANGELOG: RULE_CHANGELOG,
    RULE_ROUND: RULE_ROUND,
    tokensOf: tokensOf,
    styleLog: styleLog,
    contrastLog: contrastLog,
    keywordSearch: keywordSearch,
    vecSearch: vecSearch,
    roundHalfEven: roundHalfEven,
    roundHalfUp: roundHalfUp,
    verifyStyle: verifyStyle,
    verifyContrast: verifyContrast,
    programFor: programFor,
    createState: createState,
    setConfig: setConfig,
    step: step,
    runAll: runAll,
    picture: picture,
    inspect: inspect,
    essayFigures: essayFigures,
  };
});
