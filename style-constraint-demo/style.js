// A toy of the idea in Steph Ango's essay "Style is consistent constraint"
// and kepano's note that a manifesto collapses decisions only if someone
// could legitimately disagree with it. The deck is invented.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.StyleConstraint = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const RULES = [
    {
      id: 'dates',
      title: 'YYYY-MM-DD',
      text: 'Dates are YYYY-MM-DD everywhere.',
      opposite: 'Write 5 March 2026, or 03/05/2026.',
      bland: false,
    },
    {
      id: 'tags',
      title: 'Plural tags',
      text: 'Tags and folders are plural. #people, not #person.',
      opposite: 'Use the singular. #person, not #people.',
      bland: false,
    },
    {
      id: 'plaintext',
      title: 'Plain text, local',
      text: 'Writing lives in plain-text files on local disk.',
      opposite: 'Keep the source in a cloud document.',
      bland: false,
    },
    {
      id: 'essays',
      title: 'Under 500 words',
      text: 'Essays stay under 500 words.',
      opposite: 'Let an essay run as long as it needs.',
      bland: false,
    },
    {
      id: 'mono',
      title: 'Monochrome, no logo',
      text: 'Monochrome, and no logo.',
      opposite: 'Use a full palette and a logomark.',
      bland: false,
    },
    {
      id: 'narrow',
      title: 'One job',
      text: 'A tool does one job.',
      opposite: 'One app for notes, tasks, and chat.',
      bland: false,
    },
    {
      id: 'great',
      title: 'Make it great',
      text: 'Make it great.',
      opposite: '',
      bland: true,
    },
    {
      id: 'friendly',
      title: 'Be user-friendly',
      text: 'Be user-friendly.',
      opposite: '',
      bland: true,
    },
    {
      id: 'quality',
      title: 'Focus on quality',
      text: 'Focus on quality.',
      opposite: '',
      bland: true,
    },
  ];

  const KINDS = ['filename', 'date', 'tag', 'folder', 'essay', 'card', 'storage', 'tool'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTH_ABBR = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
  };
  const IRREGULAR = { person: 'people', child: 'children', mouse: 'mice' };
  const JOBS = ['notes', 'tasks', 'chat', 'calendar', 'mail', 'email'];
  const STOP = { and: 1, the: 1, a: 1, an: 1, of: 1, for: 1, in: 1, on: 1, to: 1, or: 1 };

  const DECK = [
    {
      id: 'jan-file',
      month: 'January',
      kind: 'filename',
      title: 'Name the Tuesday note',
      detail: 'A sync on 5 January 2026.',
      incoming: 'January 5 sync.docx',
      options: [
        { id: 'iso', text: '2026-01-05-sync.md', breaks: [] },
        { id: 'prose', text: 'January 5 sync.docx', breaks: ['dates', 'plaintext'] },
        { id: 'slash', text: '01/05/2026-sync.txt', breaks: ['dates'] },
      ],
    },
    {
      id: 'feb-date',
      month: 'February',
      kind: 'date',
      title: 'Date the journal line',
      detail: 'The entry is for 14 February 2026.',
      incoming: 'Feb 14, 2026',
      options: [
        { id: 'iso', text: '2026-02-14', breaks: [] },
        { id: 'prose', text: 'Feb 14, 2026', breaks: ['dates'] },
        { id: 'slash', text: '02/14/2026', breaks: ['dates'] },
      ],
    },
    {
      id: 'mar-tag',
      month: 'March',
      kind: 'tag',
      title: 'Tag the person note',
      detail: 'A page about one person.',
      incoming: '#person',
      options: [
        { id: 'plural', text: '#people', breaks: [] },
        { id: 'singular', text: '#person', breaks: ['tags'] },
        { id: 'one', text: '#individual', breaks: ['tags'] },
      ],
    },
    {
      id: 'apr-short',
      month: 'April',
      kind: 'essay',
      title: 'A short essay',
      detail: 'Three lengths, all under 500 words. No rule names one of them.',
      incoming: '420 words. A note on files.',
      options: [
        { id: 'a', text: '420 words. A note on files.', breaks: [] },
        { id: 'b', text: '180 words. A note on files.', breaks: [] },
        { id: 'c', text: '90 words. A note on files.', breaks: [] },
      ],
    },
    {
      id: 'may-long',
      month: 'May',
      kind: 'essay',
      title: 'An essay that runs long',
      detail: 'The draft is past 500 words.',
      incoming: '640 words. A draft that keeps going.',
      options: [
        { id: 'cut', text: '420 words. A draft that stops.', breaks: [] },
        { id: 'long', text: '640 words. A draft that keeps going.', breaks: ['essays'] },
        { id: 'longer', text: '800 words. A draft that keeps going.', breaks: ['essays'] },
      ],
    },
    {
      id: 'jun-card',
      month: 'June',
      kind: 'card',
      title: 'A product card',
      detail: 'The card for a small tool.',
      incoming: 'Purple gradient, logomark',
      options: [
        { id: 'ink', text: 'Ink only, no mark.', breaks: [] },
        { id: 'grad', text: 'Purple gradient, logomark', breaks: ['mono'] },
        { id: 'color', text: 'Full color, no logo', breaks: ['mono'] },
      ],
    },
    {
      id: 'jul-store',
      month: 'July',
      kind: 'storage',
      title: 'Where the draft lives',
      detail: 'The July note has to sit somewhere.',
      incoming: 'Notion: July 1 note',
      options: [
        { id: 'local', text: 'vault/2026-07-01-note.md', breaks: [] },
        { id: 'notion', text: 'Notion: July 1 note', breaks: ['plaintext', 'dates'] },
        { id: 'drive', text: 'notes.docx in Drive', breaks: ['plaintext'] },
      ],
    },
    {
      id: 'aug-tool',
      month: 'August',
      kind: 'tool',
      title: 'What the tool is for',
      detail: 'Someone asks for notes, tasks, and chat in one place.',
      incoming: 'Notes, tasks, and chat',
      options: [
        { id: 'one', text: 'Notes', breaks: [] },
        { id: 'three', text: 'Notes, tasks, and chat', breaks: ['narrow'] },
        { id: 'suite', text: 'An all-in-one suite', breaks: ['narrow'] },
      ],
    },
    {
      id: 'sep-folder',
      month: 'September',
      kind: 'folder',
      title: 'Name the folder',
      detail: 'A folder for meeting notes.',
      incoming: 'meeting/',
      options: [
        { id: 'plural', text: 'meetings/', breaks: [] },
        { id: 'singular', text: 'meeting/', breaks: ['tags'] },
        { id: 'person', text: 'person/', breaks: ['tags'] },
      ],
    },
    {
      id: 'oct-invoice',
      month: 'October',
      kind: 'date',
      title: 'Date on the invoice',
      detail: '2 October 2026.',
      incoming: '10/02/2026',
      options: [
        { id: 'iso', text: '2026-10-02', breaks: [] },
        { id: 'slash', text: '10/02/2026', breaks: ['dates'] },
        { id: 'prose', text: 'October 2, 2026', breaks: ['dates'] },
      ],
    },
    {
      id: 'nov-relative',
      month: 'November',
      kind: 'date',
      title: 'When the draft is due',
      detail: 'A date, not a gesture.',
      incoming: 'next week',
      options: [
        { id: 'iso', text: '2026-11-18', breaks: [] },
        { id: 'rel', text: 'next week', breaks: ['dates'] },
        { id: 'yest', text: 'yesterday', breaks: ['dates'] },
      ],
    },
    {
      id: 'dec-banner',
      month: 'December',
      kind: 'card',
      title: 'The banner',
      detail: 'A strip across the top of the page.',
      incoming: 'Logo on a purple field',
      options: [
        { id: 'ink', text: 'Ink only, no mark.', breaks: [] },
        { id: 'logo', text: 'Logo on a purple field', breaks: ['mono'] },
        { id: 'hex', text: '#6D28D9 band', breaks: ['mono'] },
      ],
    },
  ];

  function ruleById(id) {
    for (let i = 0; i < RULES.length; i++) {
      if (RULES[i].id === id) return RULES[i];
    }
    return null;
  }

  function defaultToggles() {
    const toggles = {};
    RULES.forEach(function (rule) { toggles[rule.id] = !rule.bland; });
    return toggles;
  }

  function toggles(onIds) {
    const set = {};
    const on = {};
    onIds.forEach(function (id) { on[id] = true; });
    RULES.forEach(function (rule) { set[rule.id] = !!on[rule.id]; });
    return set;
  }

  function activeSharp(togglesOn) {
    const ids = [];
    RULES.forEach(function (rule) {
      if (togglesOn[rule.id] && !rule.bland) ids.push(rule.id);
    });
    return ids;
  }

  function disagreeability(togglesOn) {
    let sharp = 0;
    let bland = 0;
    RULES.forEach(function (rule) {
      if (!togglesOn[rule.id]) return;
      if (rule.bland) bland += 1;
      else sharp += 1;
    });
    const active = sharp + bland;
    return {
      sharp: sharp,
      bland: bland,
      active: active,
      score: active ? sharp / active : 0,
    };
  }

  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function monthIndex(name) {
    const lower = String(name || '').toLowerCase();
    const full = MONTHS.findIndex(function (month) { return month.toLowerCase() === lower; });
    if (full !== -1) return full;
    return Object.prototype.hasOwnProperty.call(MONTH_ABBR, lower) ? MONTH_ABBR[lower] : -1;
  }

  function pluralTag(raw) {
    const lower = String(raw || '').toLowerCase();
    if (IRREGULAR[lower]) return IRREGULAR[lower];
    if (lower === 'people' || lower === 'children' || lower === 'mice') return lower;
    if (/[^aeiou]y$/i.test(lower)) return lower.slice(0, -1) + 'ies';
    if (/s$/i.test(lower)) return lower;
    return lower + 's';
  }

  function tagBreaks(raw) {
    return String(raw) !== pluralTag(raw);
  }

  function wordsOf(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }

  function matchAll(source, flags, text) {
    const re = new RegExp(source, flags.indexOf('g') === -1 ? flags + 'g' : flags);
    const out = [];
    let match;
    while ((match = re.exec(text))) {
      out.push(match);
      if (match.index === re.lastIndex) re.lastIndex += 1;
    }
    return out;
  }

  const MONTH_RE = '(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)';

  function dateSpans(text) {
    const spans = [];
    matchAll('\\b(?:yesterday|tomorrow|next week)\\b', 'i', text).forEach(function (match) {
      spans.push([match.index, match.index + match[0].length]);
    });
    matchAll('\\b\\d{1,2}/\\d{1,2}/\\d{4}\\b', '', text).forEach(function (match) {
      spans.push([match.index, match.index + match[0].length]);
    });
    matchAll('\\b' + MONTH_RE + '\\s+\\d{1,2}(?:,\\s*\\d{4})?\\b', 'i', text).forEach(function (match) {
      spans.push([match.index, match.index + match[0].length]);
    });
    return spans;
  }

  function hasNonIsoDate(text) {
    return dateSpans(text).length > 0;
  }

  function breaksPlain(text) {
    return /\.(?:docx|doc|gdoc|pages|rtf)\b/i.test(text) ||
      /\b(?:notion|google doc|google drive|confluence|dropbox|onedrive|drive)\b/i.test(text);
  }

  function breaksMono(text) {
    return /\b(?:logo|logomark|logotype|purple|gradient)\b/i.test(text) ||
      /brand color/i.test(text) ||
      /#[0-9a-fA-F]{6}\b/.test(text);
  }

  function jobHits(text) {
    return JOBS.filter(function (job) {
      return new RegExp('\\b' + job + '\\b', 'i').test(text);
    });
  }

  function breaksNarrow(text) {
    if (/\ball-in-one\b|\bsuite\b/i.test(text)) return true;
    return jobHits(text).length >= 2;
  }

  function badTagSpans(text, kind) {
    const spans = [];
    matchAll('#([A-Za-z][\\w-]*)', '', text).forEach(function (match) {
      if (tagBreaks(match[1])) spans.push([match.index, match.index + match[0].length]);
    });
    if (kind === 'tag' || kind === 'folder') {
      matchAll('\\b([A-Za-z][\\w-]*)\\b', '', text).forEach(function (match) {
        const word = match[1];
        if (STOP[word.toLowerCase()]) return;
        if (tagBreaks(word)) spans.push([match.index, match.index + match[0].length]);
      });
    }
    return spans;
  }

  function inspect(text, kind) {
    const breaks = [];
    const body = String(text || '');
    if (hasNonIsoDate(body)) breaks.push('dates');
    if (badTagSpans(body, kind).length) breaks.push('tags');
    if (breaksPlain(body)) breaks.push('plaintext');
    if (breaksMono(body)) breaks.push('mono');
    if (breaksNarrow(body)) breaks.push('narrow');
    if (wordsOf(body) > 500) breaks.push('essays');
    return breaks;
  }

  function rewriteDates(text) {
    let out = text.replace(/\b(?:yesterday|tomorrow|next week)\b/gi, '2026-12-16');
    out = out.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, function (full, a, b, year) {
      const n1 = Number(a);
      const n2 = Number(b);
      let month = n1;
      let day = n2;
      if (n1 > 12 && n2 <= 12) {
        day = n1;
        month = n2;
      }
      if (month < 1 || month > 12 || day < 1 || day > 31) return full;
      return year + '-' + pad(month) + '-' + pad(day);
    });
    out = out.replace(new RegExp('\\b(' + MONTH_RE + ')\\s+(\\d{1,2})(?:,\\s*(\\d{4}))?\\b', 'gi'), function (full, mon, day, year) {
      const index = monthIndex(mon);
      if (index < 0) return full;
      return (year || '2026') + '-' + pad(index + 1) + '-' + pad(Number(day));
    });
    return out;
  }

  function rewriteTags(text, kind) {
    let out = text.replace(/#([A-Za-z][\w-]*)/g, function (_, word) {
      return '#' + pluralTag(word);
    });
    if (kind === 'tag' || kind === 'folder') {
      out = out.replace(/\b([A-Za-z][\w-]*)\b/g, function (word) {
        if (STOP[word.toLowerCase()]) return word;
        if (!tagBreaks(word)) return word;
        return pluralTag(word);
      });
    }
    return out;
  }

  function rewritePlain(text) {
    let out = text.replace(/\bnotion\b\s*:?\s*/gi, 'vault/');
    out = out.replace(/\s+in\s+drive\b/gi, '');
    out = out.replace(/\b(?:google doc|google drive|confluence|dropbox|onedrive)\b/gi, 'local file');
    out = out.replace(/\.(?:docx|doc|gdoc|pages|rtf)\b/gi, '.md');
    return out;
  }

  function hyphenateFile(text) {
    let out = text.trim().replace(/\s+/g, '-').replace(/-+/g, '-');
    if (!/\.(?:md|txt)$/i.test(out)) out += '.md';
    return out;
  }

  function rewriteMono(text, kind) {
    if (!breaksMono(text)) return text;
    if (kind === 'card') return 'Ink only, no mark.';
    const stripped = text
      .replace(/\b(?:logo|logomark|logotype|purple|gradient)\b/gi, '')
      .replace(/brand color/gi, '')
      .replace(/#[0-9a-fA-F]{6}\b/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+,/g, ',')
      .trim();
    return stripped || 'Ink only, no mark.';
  }

  function rewriteNarrow(text) {
    if (!breaksNarrow(text)) return text;
    const jobs = jobHits(text);
    if (jobs.length) return jobs[0].charAt(0).toUpperCase() + jobs[0].slice(1);
    return 'One job';
  }

  function rewrite(text, kind) {
    let out = rewriteDates(String(text || ''));
    out = rewriteTags(out, kind);
    out = rewritePlain(out);
    if (kind === 'filename' || kind === 'storage') out = hyphenateFile(out);
    out = rewriteMono(out, kind);
    out = rewriteNarrow(out);
    if (wordsOf(out) > 500) out = out.trim().split(/\s+/).slice(0, 500).join(' ');
    return out.replace(/[ \t]{2,}/g, ' ').trim();
  }

  function rangesFor(text, ruleId, kind) {
    if (ruleId === 'dates') return dateSpans(text);
    if (ruleId === 'tags') return badTagSpans(text, kind);
    if (ruleId === 'plaintext') {
      const spans = [];
      matchAll('\\.(?:docx|doc|gdoc|pages|rtf)\\b', 'i', text).forEach(function (match) {
        spans.push([match.index, match.index + match[0].length]);
      });
      matchAll('\\b(?:notion|google doc|google drive|confluence|dropbox|onedrive|drive)\\b', 'i', text).forEach(function (match) {
        spans.push([match.index, match.index + match[0].length]);
      });
      return spans;
    }
    if (ruleId === 'mono') {
      const spans = [];
      matchAll('\\b(?:logo|logomark|logotype|purple|gradient)\\b|brand color|#[0-9a-fA-F]{6}\\b', 'i', text).forEach(function (match) {
        spans.push([match.index, match.index + match[0].length]);
      });
      return spans;
    }
    if (ruleId === 'narrow') {
      const spans = [];
      matchAll('\\b(?:' + JOBS.join('|') + '|all-in-one|suite)\\b', 'i', text).forEach(function (match) {
        spans.push([match.index, match.index + match[0].length]);
      });
      return spans;
    }
    if (ruleId === 'essays') {
      const match = String(text).match(/\b\d+\s+words\b/);
      return match ? [[match.index, match.index + match[0].length]] : [];
    }
    return [];
  }

  function violationSpans(text, ruleIds, kind) {
    const spans = [];
    ruleIds.forEach(function (ruleId) {
      rangesFor(text, ruleId, kind).forEach(function (range) {
        spans.push({ start: range[0], end: range[1], rule: ruleId });
      });
    });
    spans.sort(function (a, b) { return a.start - b.start || a.end - b.end; });
    const merged = [];
    spans.forEach(function (span) {
      const prev = merged[merged.length - 1];
      if (prev && span.start < prev.end) {
        prev.end = Math.max(prev.end, span.end);
        return;
      }
      merged.push({ start: span.start, end: span.end, rule: span.rule });
    });
    return merged;
  }

  function classify(item, togglesOn) {
    const sharp = activeSharp(togglesOn);
    const sharpSet = {};
    sharp.forEach(function (id) { sharpSet[id] = true; });
    const survivors = item.options.filter(function (option) {
      return option.breaks.every(function (ruleId) { return !sharpSet[ruleId]; });
    });
    const canonical = item.options.filter(function (option) { return option.breaks.length === 0; })[0] || survivors[0] || item.options[0];
    const incoming = item.options.filter(function (option) { return option.text === item.incoming; })[0] || item.options[0];
    const broken = incoming.breaks.filter(function (ruleId) { return !!sharpSet[ruleId]; });
    return {
      survivors: survivors,
      collapsed: survivors.length === 1,
      forks: survivors.length > 1 ? survivors.length - 1 : 0,
      canonical: canonical,
      incoming: incoming,
      broken: broken,
    };
  }

  function yearDeck() {
    return DECK.map(function (item) {
      return {
        id: item.id,
        month: item.month,
        kind: item.kind,
        title: item.title,
        detail: item.detail,
        incoming: item.incoming,
        options: item.options.map(function (option) {
          return { id: option.id, text: option.text, breaks: option.breaks.slice() };
        }),
      };
    });
  }

  function preview(items, togglesOn) {
    let collapsed = 0;
    let forks = 0;
    let breaks = 0;
    items.forEach(function (item) {
      const view = classify(item, togglesOn);
      if (view.collapsed) collapsed += 1;
      forks += view.forks;
      if (view.broken.length) breaks += 1;
    });
    return { collapsed: collapsed, forks: forks, breaks: breaks, total: items.length };
  }

  function longDraft() {
    const sentences = [
      'A note is a file.',
      'The date is part of the name.',
      'A tag names a set.',
      'The essay stops before it wanders.',
      'The card is ink on paper.',
      'The tool does one job.',
    ];
    const words = [];
    let guard = 0;
    while (words.length < 520 && guard < 40) {
      sentences.forEach(function (sentence) {
        sentence.split(/\s+/).forEach(function (word) { words.push(word); });
      });
      guard += 1;
    }
    return words.slice(0, 520).join(' ');
  }

  function customItem(text, kind, id) {
    const incoming = String(text || '').trim();
    if (!incoming) return null;
    const safeKind = KINDS.indexOf(kind) === -1 ? 'filename' : kind;
    const broken = inspect(incoming, safeKind);
    const styled = rewrite(incoming, safeKind);
    const styledBreaks = inspect(styled, safeKind);
    const options = [{ id: 'incoming', text: incoming, breaks: broken }];
    if (styled !== incoming) options.push({ id: 'style', text: styled, breaks: styledBreaks });
    return {
      id: 'custom-' + id,
      month: 'Custom',
      kind: safeKind,
      title: 'Custom ' + safeKind,
      detail: 'Injected into the stream.',
      incoming: incoming,
      options: options,
      custom: true,
    };
  }

  function startSession(deck) {
    return {
      deck: deck,
      index: 0,
      log: [],
      drift: 0,
      exceptions: 0,
      enforced: 0,
      collapsed: 0,
      manual: 0,
      conforming: 0,
      processed: 0,
      nextId: 1,
    };
  }

  function counts(session) {
    return {
      drift: session.drift,
      exceptions: session.exceptions,
      enforced: session.enforced,
      collapsed: session.collapsed,
      manual: session.manual,
      conforming: session.conforming,
      processed: session.processed,
      consistency: session.processed ? session.conforming / session.processed : null,
    };
  }

  function resolve(session, action, togglesOn) {
    const item = session.deck[session.index];
    if (!item) return { ok: false };
    const view = classify(item, togglesOn);
    let outcome;
    let text = item.incoming;
    if (view.broken.length && action === 'enforce') {
      outcome = 'enforced';
      text = view.canonical.text;
      session.enforced += 1;
      session.conforming += 1;
    } else if (view.broken.length && action === 'exception') {
      outcome = 'exception';
      session.exceptions += 1;
    } else if (view.broken.length) {
      outcome = 'drift';
      session.drift += 1;
    } else {
      outcome = view.collapsed ? 'collapsed' : 'manual';
      session.conforming += 1;
    }
    if (view.collapsed) session.collapsed += 1;
    else session.manual += view.forks;
    session.processed += 1;
    session.log.push({
      id: item.id,
      title: item.title,
      month: item.month,
      outcome: outcome,
      text: text,
      breaks: view.broken.slice(),
    });
    session.index += 1;
    return { ok: true, outcome: outcome, text: text, breaks: view.broken.slice() };
  }

  function finish(session, togglesOn) {
    const outcomes = [];
    while (session.index < session.deck.length) {
      const item = session.deck[session.index];
      const view = classify(item, togglesOn);
      outcomes.push(resolve(session, view.broken.length ? 'enforce' : 'step', togglesOn));
    }
    return outcomes;
  }

  function inject(session, text, kind) {
    const item = customItem(text, kind, session.nextId);
    if (!item) return null;
    session.nextId += 1;
    session.deck.splice(session.index, 0, item);
    return item;
  }

  return {
    RULES: RULES,
    KINDS: KINDS,
    ruleById: ruleById,
    defaultToggles: defaultToggles,
    toggles: toggles,
    disagreeability: disagreeability,
    pluralTag: pluralTag,
    wordsOf: wordsOf,
    inspect: inspect,
    rewrite: rewrite,
    violationSpans: violationSpans,
    classify: classify,
    yearDeck: yearDeck,
    preview: preview,
    longDraft: longDraft,
    customItem: customItem,
    startSession: startSession,
    counts: counts,
    resolve: resolve,
    finish: finish,
    inject: inject,
  };
});
