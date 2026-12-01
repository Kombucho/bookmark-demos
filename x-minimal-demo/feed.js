// Sample timeline and the rules for the X–Minimal simulation.
// The posts are fiction. This is not the extension and it does not call X.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.XMinimalFeed = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const RULES = [
    { id: 'quiet', label: 'Hide promoted and trends', hint: 'The paid post and the trends block leave the page.' },
    { id: 'column', label: 'One column', hint: 'The right rail collapses. The feed sits in one column.' },
    { id: 'words', label: 'Words, not icons', hint: 'The rail and the action row spell the action, with the count beside it.' },
    { id: 'hairline', label: 'Hairlines', hint: 'Boxes and shadows become a single rule between posts.' },
    { id: 'font', label: 'System font', hint: 'Interface type switches to the system sans. The serif is only a stand-in so the swap is visible.' },
  ];

  const PLACES = [
    { id: 'home', label: 'home', hint: 'Home' },
    { id: 'explore', label: 'explore', hint: 'Explore' },
    { id: 'notifications', label: 'notifications', hint: 'Notifications' },
    { id: 'chat', label: 'chat', hint: 'Chat' },
    { id: 'bookmarks', label: 'bookmarks', hint: 'Bookmarks' },
    { id: 'profile', label: 'profile', hint: 'Profile' },
  ];

  const POSTS = [
    {
      id: 'crates',
      name: 'Northline Desk',
      handle: '@northline',
      time: '2h',
      text: 'Twelve fictional crates came in on the morning sheet. The kettle is still on. None of this left the harbor.',
      reply: 4,
      repost: 1,
      like: 18,
      views: '1,204',
      bookmarked: false,
      promoted: false,
      tags: ['home', 'profile'],
    },
    {
      id: 'lantern',
      name: 'Mothglass',
      handle: '@mothglass',
      time: '3h',
      text: 'A lantern that does not exist, pushed into the feed. This card is the paid slot. The wick is fiction.',
      reply: 0,
      repost: 0,
      like: 2,
      views: '8,440',
      bookmarked: false,
      promoted: true,
      tags: ['home'],
    },
    {
      id: 'index',
      name: 'Fieldglass Notes',
      handle: '@fieldglass',
      time: '5h',
      text: 'The doc index is a prop: eleven pages, no server, and a search box that never leaves the tab.',
      reply: 3,
      repost: 2,
      like: 27,
      views: '640',
      bookmarked: true,
      promoted: false,
      tags: ['home', 'explore', 'bookmarks'],
    },
    {
      id: 'cups',
      name: 'Harbor Cups',
      handle: '@harborcups',
      time: '8h',
      text: 'Example cup counts for four stalls. Not a shop, and not a survey. The chart can lose the junk around it.',
      reply: 1,
      repost: 0,
      like: 11,
      views: '402',
      bookmarked: false,
      promoted: false,
      tags: ['explore'],
    },
    {
      id: 'specimen',
      name: 'Paper Desk',
      handle: '@paperdesk',
      time: '1d',
      text: 'A type specimen that is not a release. Weight, a slashed zero, and a note that the font file is not on this page.',
      reply: 6,
      repost: 3,
      like: 40,
      views: '2,018',
      bookmarked: true,
      liked: true,
      promoted: false,
      tags: ['home', 'bookmarks'],
    },
    {
      id: 'hours',
      name: 'Kettle Hour',
      handle: '@kettlehour',
      time: '1d',
      text: 'Planetary hours for a sunrise that was invented this morning. The kettle is the only instrument.',
      reply: 2,
      repost: 1,
      like: 9,
      views: '220',
      bookmarked: false,
      promoted: false,
      tags: ['explore', 'profile'],
    },
  ];

  const NOTES = [
    { id: 'n1', name: 'Ada Quill', handle: '@adaquill', text: 'liked the fictional crate count.' },
    { id: 'n2', name: 'Lantern Ops', handle: '@lanternops', text: 'followed a list that is not real.' },
    { id: 'n3', name: 'Crate & Co', handle: '@crateco', text: 'reposted a cup count that was never counted.' },
  ];

  const CHATS = [
    { id: 'c1', name: 'Ada Quill', handle: '@adaquill', text: 'The crate count is made up. Leave it in the demo.' },
    { id: 'c2', name: 'Lantern Ops', handle: '@lanternops', text: 'No lanterns shipped. This thread is a prop.' },
  ];

  const WHO = [
    { name: 'Ada Quill', handle: '@adaquill', bio: 'Fictional editor. Not a person you can follow.' },
    { name: 'Crate & Co', handle: '@crateco', bio: 'Not a company. The crates are a counting exercise.' },
    { name: 'Lantern Ops', handle: '@lanternops', bio: 'No products. The lantern was the promoted card.' },
  ];

  const TRENDS = [
    { topic: 'Fictional crates', detail: '2,104 posts · sample' },
    { topic: 'Harbor ledger', detail: '818 posts · sample' },
    { topic: 'Example cups', detail: '440 posts · sample' },
  ];

  const PROFILE = {
    name: 'Northline Desk',
    handle: '@northline',
    bio: 'A fictional desk that counts crates. Not a company, and not on X.',
    facts: 'fictional harbor · joined a date that is not real · 12 crates',
  };

  function rulesFromLevel(level) {
    const rules = {};
    const clamped = Math.max(0, Math.min(RULES.length, level | 0));
    RULES.forEach(function (rule, index) {
      rules[rule.id] = index < clamped;
    });
    return rules;
  }

  function levelFromRules(rules) {
    let level = 0;
    for (let i = 0; i < RULES.length; i++) {
      if (!rules[RULES[i].id]) break;
      level = i + 1;
    }
    const custom = RULES.some(function (rule, index) {
      return rules[rule.id] && index >= level;
    });
    return custom ? -1 : level;
  }

  function filterPalette(query, places, posts) {
    const q = String(query || '').trim().toLowerCase();
    const placeHits = (places || PLACES).filter(function (place) {
      if (!q) return true;
      return place.label.indexOf(q) !== -1 || place.hint.toLowerCase().indexOf(q) !== -1;
    });
    const postHits = (posts || POSTS).filter(function (post) {
      if (!q) return true;
      const hay = (post.name + ' ' + post.handle + ' ' + post.text).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    return { places: placeHits, posts: postHits };
  }

  function postsFor(view) {
    if (view === 'explore') return POSTS.filter(function (post) { return post.tags.indexOf('explore') !== -1; });
    if (view === 'bookmarks') return POSTS.filter(function (post) { return post.bookmarked; });
    if (view === 'profile') return POSTS.filter(function (post) { return post.handle === PROFILE.handle; });
    if (view === 'home') return POSTS.filter(function (post) { return post.tags.indexOf('home') !== -1; });
    return POSTS.slice();
  }

  function visiblePosts(view, rules) {
    return postsFor(view).filter(function (post) {
      if (post.promoted && rules.quiet) return false;
      return true;
    });
  }

  function catalog(rules) {
    const parts = [
      { id: 'topbar', ink: 'chrome', area: 3200, show: function () { return true; } },
      { id: 'compose', ink: 'chrome', area: 880, show: function () { return true; } },
    ];
    PLACES.forEach(function (place) {
      parts.push({
        id: 'icon-' + place.id,
        ink: 'chrome',
        area: 420,
        show: function (active) { return !active.words; },
      });
      parts.push({
        id: 'word-' + place.id,
        ink: 'chrome',
        area: 220,
        show: function (active) { return active.words; },
      });
    });
    parts.push(
      { id: 'search', ink: 'chrome', area: 1680, show: function (active) { return !active.column; } },
      { id: 'trends', ink: 'chrome', area: 5400, show: function (active) { return !active.column && !active.quiet; } },
      { id: 'who', ink: 'chrome', area: 4600, show: function (active) { return !active.column; } }
    );
    POSTS.forEach(function (post) {
      const hidden = post.promoted && rules.quiet;
      parts.push({ id: post.id + '-avatar', ink: 'chrome', area: 480, show: function () { return !hidden; } });
      parts.push({ id: post.id + '-body', ink: 'content', area: 2100, show: function () { return !hidden; } });
      if (!rules.words) {
        ['reply', 'repost', 'like', 'save', 'share'].forEach(function (action) {
          parts.push({ id: post.id + '-' + action, ink: 'chrome', area: 220, show: function () { return !hidden; } });
        });
      } else {
        parts.push({ id: post.id + '-words', ink: 'chrome', area: 360, show: function () { return !hidden; } });
      }
      if (post.promoted) {
        parts.push({ id: 'promoted-badge', ink: 'chrome', area: 640, show: function () { return !hidden; } });
      }
    });
    return parts.filter(function (part) { return part.show(rules); }).map(function (part) {
      return { id: part.id, ink: part.ink, area: part.area };
    });
  }

  function tally(list) {
    const out = { chromeCount: 0, contentCount: 0, chromePx: 0, contentPx: 0 };
    list.forEach(function (part) {
      if (!part || part.area < 2) return;
      if (part.ink === 'content') {
        out.contentCount += 1;
        out.contentPx += part.area;
      } else {
        out.chromeCount += 1;
        out.chromePx += part.area;
      }
    });
    const total = out.chromePx + out.contentPx;
    out.elements = out.chromeCount + out.contentCount;
    out.contentShare = total ? out.contentPx / total : 0;
    return out;
  }

  function preview(rules) {
    return tally(catalog(rules));
  }

  function shown(el) {
    if (!el || el.hidden) return false;
    let node = el;
    while (node && node.nodeType === 1) {
      if (node.hidden) return false;
      const style = window.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
      const rect = node.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return false;
      if (node.getAttribute && node.getAttribute('data-measure-root') === 'true') break;
      node = node.parentElement;
    }
    return true;
  }

  function measure(root) {
    const list = [];
    if (!root || !root.querySelectorAll) return tally(list);
    root.querySelectorAll('[data-ink]').forEach(function (el) {
      if (!shown(el)) return;
      const rect = el.getBoundingClientRect();
      list.push({
        ink: el.getAttribute('data-ink') === 'content' ? 'content' : 'chrome',
        area: Math.round(rect.width * rect.height),
      });
    });
    return tally(list);
  }

  function actionLine(post) {
    return 'reply ' + post.reply + ' · repost ' + post.repost + ' · like ' + post.like + ' · save · share';
  }

  return {
    RULES: RULES,
    PLACES: PLACES,
    POSTS: POSTS,
    NOTES: NOTES,
    CHATS: CHATS,
    WHO: WHO,
    TRENDS: TRENDS,
    PROFILE: PROFILE,
    rulesFromLevel: rulesFromLevel,
    levelFromRules: levelFromRules,
    filterPalette: filterPalette,
    postsFor: postsFor,
    visiblePosts: visiblePosts,
    preview: preview,
    tally: tally,
    measure: measure,
    actionLine: actionLine,
  };
});
