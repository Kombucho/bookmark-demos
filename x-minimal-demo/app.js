(function () {
  const feed = window.XMinimalFeed;
  const mock = document.getElementById('mock');
  const rail = document.getElementById('rail');
  const feedEl = document.getElementById('feed');
  const side = document.getElementById('side');
  const blend = document.getElementById('blend');
  const blendRead = document.getElementById('blend-read');
  const rulesEl = document.getElementById('rules');
  const themeBtn = document.getElementById('theme');
  const shareEl = document.getElementById('share');
  const meterRead = document.getElementById('meter-read');
  const meterCounts = document.getElementById('meter-counts');
  const seg = document.getElementById('seg-content');
  const palette = document.getElementById('palette');
  const paletteQ = document.getElementById('palette-q');
  const hitsEl = document.getElementById('hits');
  const paletteEmpty = document.getElementById('palette-empty');
  const announce = document.getElementById('announce');

  const PATHS = {
    home: '<path d="M4 11 12 4l8 7"/><path d="M7 10.5V20h10v-9.5"/>',
    explore: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
    notifications: '<path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 7H3s3 0 3-7"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    chat: '<path d="M5 6h14v9H8l-3 3z"/>',
    bookmarks: '<path d="M7 4h10v16l-5-3-5 3z"/>',
    profile: '<circle cx="12" cy="8" r="3"/><path d="M5 19c1.6-3 3.6-4.5 7-4.5S17.4 16 19 19"/>',
    reply: '<path d="M5 12a6 6 0 0 1 6-6h3"/><path d="m11 3 3 3-3 3"/>',
    repost: '<path d="M7 7h9l-2-2"/><path d="M16 5v4"/><path d="M17 17H8l2 2"/><path d="M8 19v-4"/>',
    like: '<path d="M12 19s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z"/>',
    save: '<path d="M7 4h10v16l-5-3-5 3z"/>',
    share: '<path d="M12 16V5"/><path d="m8 8 4-4 4 4"/><path d="M6 14v5h12v-5"/>',
  };

  let rules = feed.rulesFromLevel(0);
  let theme = 'dark';
  let view = 'home';
  let openId = null;
  let paletteItems = [];
  let paletteIndex = 0;
  let returnFocus = null;
  let watchUntil = 0;

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('ico');
    svg.setAttribute('data-ink', 'chrome');
    svg.innerHTML = PATHS[name] || PATHS.home;
    return svg;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function initials(name) {
    return name.split(/\s+/).slice(0, 2).map(function (part) { return part[0]; }).join('').toUpperCase();
  }

  function paintRules() {
    feed.RULES.forEach(function (rule) {
      mock.classList.toggle('rule-' + rule.id, !!rules[rule.id]);
      const button = rulesEl.querySelector('[data-rule="' + rule.id + '"]');
      if (button) button.setAttribute('aria-pressed', rules[rule.id] ? 'true' : 'false');
    });
    const level = feed.levelFromRules(rules);
    if (level >= 0) {
      blend.value = String(level);
      blend.setAttribute('aria-valuenow', String(level));
    }
    if (level < 0) blendRead.textContent = 'Custom mix. Move the slider to set a prefix, or keep mixing the rules.';
    else if (level === 0) blendRead.textContent = 'X default. Icons, cards, a trends rail, and a promoted post.';
    else if (level === 5) blendRead.textContent = 'X–Minimal. One column, words with counts, hairlines, and the system sans.';
    else blendRead.textContent = 'Through “' + feed.RULES[level - 1].label + '”. ' + feed.RULES[level - 1].hint;
    const trends = side.querySelector('[data-slot="trends"]');
    if (trends) trends.classList.toggle('is-collapsed', !!(rules.quiet || rules.column));
    feedEl.querySelectorAll('[data-slot="promoted"]').forEach(function (slot) {
      slot.classList.toggle('is-collapsed', !!rules.quiet && !slot.classList.contains('is-open'));
    });
    watchMeasure();
  }

  function paintMeter(result) {
    const share = Math.round(result.contentShare * 100);
    shareEl.textContent = share + '%';
    seg.style.width = share + '%';
    meterCounts.textContent = result.chromeCount + ' chrome elements · ' + result.chromePx.toLocaleString() + ' px    ' + result.contentCount + ' content elements · ' + result.contentPx.toLocaleString() + ' px';
    meterRead.textContent = result.elements
      ? 'Post text is ' + share + '% of the measured boxes. Chrome is the rail, the cards, the icons, and the side widgets.'
      : 'Nothing in the mock has a measurable box yet.';
  }

  function watchMeasure() {
    watchUntil = performance.now() + 760;
    function frame() {
      paintMeter(feed.measure(mock));
      if (performance.now() < watchUntil) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function avatar(name, measure) {
    const node = el('div', 'avatar', initials(name));
    if (measure !== false) node.setAttribute('data-ink', 'chrome');
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  function actions(post) {
    const row = el('div', 'actions');
    [
      ['reply', 'reply', post.reply],
      ['repost', 'repost', post.repost],
      ['like', 'like', post.like],
      ['save', 'save', null],
      ['share', 'share', null],
    ].forEach(function (spec) {
      const act = el('span', 'act');
      if (spec[0] === 'like' && post.liked) act.classList.add('is-liked');
      act.append(icon(spec[1]));
      if (spec[2] != null) act.append(document.createTextNode(String(spec[2])));
      act.setAttribute('aria-hidden', 'true');
      row.append(act);
    });
    const line = el('span', 'wordline');
    line.setAttribute('data-ink', 'chrome');
    [
      ['reply ' + post.reply, false],
      ['repost ' + post.repost, false],
      ['like ' + post.like, !!post.liked],
      ['save', false],
      ['share', false],
    ].forEach(function (bit, index) {
      if (index) line.append(document.createTextNode(' · '));
      const part = el('span', bit[1] ? 'is-liked' : '', bit[0]);
      line.append(part);
    });
    row.append(line);
    return row;
  }

  function postArticle(post, open) {
    const article = el('article', 'post slot' + (post.promoted ? ' promoted' : '') + (open ? ' is-open' : ''));
    article.id = 'post-' + post.id;
    if (post.promoted) article.dataset.slot = 'promoted';
    const inner = el('div', 'slot-inner');
    if (post.promoted) {
      const badge = el('p', 'badge', 'Promoted');
      badge.setAttribute('data-ink', 'chrome');
      inner.append(badge);
    }
    const row = el('div', 'post-row');
    row.append(avatar(post.name));
    const body = el('div', 'body-wrap');
    body.setAttribute('data-ink', 'content');
    const meta = el('p', 'meta');
    meta.append(el('span', 'name', post.name), document.createTextNode(' '), el('span', 'handle', post.handle + ' · ' + post.time));
    body.append(meta, el('p', 'body', post.text));
    if (open) body.append(el('p', 'views', post.views + ' views · fictional'));
    row.append(body);
    inner.append(row, actions(post));
    article.append(inner);
    if (rules.quiet && post.promoted && !open) article.classList.add('is-collapsed');
    return article;
  }

  function renderFeed() {
    feedEl.replaceChildren();
    rail.querySelectorAll('.rail-btn').forEach(function (button) {
      button.setAttribute('aria-current', button.dataset.place === view ? 'page' : 'false');
    });
    if (view === 'post' && openId) {
      const post = feed.POSTS.find(function (item) { return item.id === openId; });
      const back = el('button', 'back', 'Back to home');
      back.type = 'button';
      back.addEventListener('click', function () {
        view = 'home';
        openId = null;
        renderFeed();
      });
      feedEl.append(back);
      if (post) feedEl.append(postArticle(post, true));
      watchMeasure();
      return;
    }
    if (view === 'notifications') {
      feed.NOTES.forEach(function (note) {
        const row = el('article', 'note');
        row.append(avatar(note.name));
        const body = el('div');
        body.setAttribute('data-ink', 'content');
        body.append(el('p', null, note.name + ' ' + note.text), el('p', 'handle', note.handle));
        row.append(body);
        feedEl.append(row);
      });
      watchMeasure();
      return;
    }
    if (view === 'chat') {
      feed.CHATS.forEach(function (chat) {
        const row = el('article', 'thread');
        row.append(avatar(chat.name));
        const body = el('div');
        body.setAttribute('data-ink', 'content');
        body.append(el('p', 'name', chat.name), el('p', 'handle', chat.handle), el('p', null, chat.text));
        row.append(body);
        feedEl.append(row);
      });
      watchMeasure();
      return;
    }
    if (view === 'home') {
      const composer = el('div', 'composer');
      composer.setAttribute('data-ink', 'chrome');
      composer.append(el('p', null, 'Write a fictional post. This mock does not send it.'));
      feedEl.append(composer);
    }
    if (view === 'profile') {
      const card = el('header', 'profile');
      const body = el('div');
      body.setAttribute('data-ink', 'content');
      body.append(el('h2', null, feed.PROFILE.name), el('p', 'handle', feed.PROFILE.handle), el('p', null, feed.PROFILE.bio), el('p', 'facts', feed.PROFILE.facts));
      card.append(body);
      feedEl.append(card);
    }
    const posts = feed.postsFor(view === 'profile' || view === 'explore' || view === 'bookmarks' ? view : 'home');
    if (!posts.length) feedEl.append(el('p', 'composer', 'Nothing in this view.'));
    posts.forEach(function (post) { feedEl.append(postArticle(post, false)); });
    watchMeasure();
  }

  function renderSide() {
    side.replaceChildren();
    const search = el('div', 'search');
    search.setAttribute('data-ink', 'chrome');
    search.append(el('p', null, 'Search is the palette. Press K.'));
    const trends = el('section', 'trends slot');
    trends.dataset.slot = 'trends';
    const trendsInner = el('div', 'slot-inner');
    trendsInner.setAttribute('data-ink', 'chrome');
    trendsInner.append(el('h2', null, 'Trends'));
    feed.TRENDS.forEach(function (trend) {
      const block = el('div', 'trend');
      block.append(el('strong', null, trend.topic), el('p', null, trend.detail));
      trendsInner.append(block);
    });
    trends.append(trendsInner);
    const who = el('section', 'who');
    const whoInner = el('div');
    whoInner.setAttribute('data-ink', 'chrome');
    whoInner.append(el('h2', null, 'Who to follow'));
    feed.WHO.forEach(function (person) {
      const row = el('div', 'who-row');
      row.append(avatar(person.name, false));
      const copy = el('div');
      copy.append(el('strong', null, person.name), el('p', 'handle', person.handle), el('p', null, person.bio));
      row.append(copy);
      whoInner.append(row);
    });
    who.append(whoInner);
    side.append(search, trends, who);
  }

  function renderRail() {
    rail.replaceChildren();
    feed.PLACES.forEach(function (place) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rail-btn';
      button.dataset.place = place.id;
      button.append(icon(place.id), el('span', 'word', place.label));
      const word = button.querySelector('.word');
      word.setAttribute('data-ink', 'chrome');
      button.addEventListener('click', function () {
        view = place.id;
        openId = null;
        renderFeed();
        announce.textContent = place.hint;
      });
      rail.append(button);
    });
  }

  function buildRuleButtons() {
    feed.RULES.forEach(function (rule) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.rule = rule.id;
      button.textContent = rule.label;
      button.setAttribute('aria-pressed', 'false');
      button.title = rule.hint;
      button.addEventListener('click', function () {
        rules = Object.assign({}, rules, (function () {
          const patch = {};
          patch[rule.id] = !rules[rule.id];
          return patch;
        })());
        paintRules();
      });
      rulesEl.append(button);
    });
  }

  function openPalette(from) {
    if (palette.open) return;
    returnFocus = from || document.activeElement;
    paletteQ.value = '';
    renderHits();
    palette.showModal();
    paletteQ.focus();
  }

  function closePalette() {
    if (!palette.open) return;
    palette.close();
    if (returnFocus && returnFocus.focus) returnFocus.focus();
  }

  function renderHits() {
    const found = feed.filterPalette(paletteQ.value, feed.PLACES, feed.POSTS);
    paletteItems = found.places.map(function (place) {
      return { kind: 'place', id: place.id, title: place.label, meta: 'Rail · ' + place.hint };
    }).concat(found.posts.map(function (post) {
      return { kind: 'post', id: post.id, title: post.name + ' ' + post.handle, meta: post.text };
    }));
    if (paletteIndex >= paletteItems.length) paletteIndex = 0;
    hitsEl.replaceChildren();
    paletteEmpty.hidden = paletteItems.length > 0;
    paletteItems.forEach(function (item, index) {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'hit';
      button.id = 'hit-' + index;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', index === paletteIndex ? 'true' : 'false');
      button.append(el('span', null, item.title), el('small', null, item.meta));
      button.addEventListener('click', function () { choose(index); });
      li.append(button);
      hitsEl.append(li);
    });
    const current = document.getElementById('hit-' + paletteIndex);
    paletteQ.setAttribute('aria-activedescendant', current ? current.id : '');
  }

  function choose(index) {
    const item = paletteItems[index];
    if (!item) return;
    if (item.kind === 'place') {
      view = item.id;
      openId = null;
      announce.textContent = item.title;
    } else {
      view = 'post';
      openId = item.id;
      announce.textContent = item.title;
    }
    closePalette();
    renderFeed();
    const target = document.getElementById('post-' + (openId || ''));
    if (target && target.scrollIntoView) target.scrollIntoView({ block: 'nearest' });
  }

  function movePalette(delta) {
    if (!paletteItems.length) return;
    paletteIndex = (paletteIndex + delta + paletteItems.length) % paletteItems.length;
    renderHits();
    const current = document.getElementById('hit-' + paletteIndex);
    if (current && current.scrollIntoView) current.scrollIntoView({ block: 'nearest' });
  }

  function typingInField(target) {
    const field = target && target.closest ? target.closest('input, textarea') : null;
    if (!field) return false;
    const type = field.type || 'text';
    return type === 'text' || type === 'search' || type === 'email' || type === 'url';
  }

  blend.addEventListener('input', function () {
    rules = feed.rulesFromLevel(Number(blend.value));
    paintRules();
  });

  themeBtn.addEventListener('click', function () {
    theme = theme === 'dark' ? 'light' : 'dark';
    mock.dataset.theme = theme;
    const light = theme === 'light';
    themeBtn.textContent = light ? 'Theme: light' : 'Theme: dark';
    themeBtn.setAttribute('aria-pressed', light ? 'true' : 'false');
    announce.textContent = light ? 'Light theme' : 'Dark theme';
  });

  document.getElementById('palette-open').addEventListener('click', function () { openPalette(this); });
  document.getElementById('mock-palette').addEventListener('click', function () { openPalette(this); });
  document.getElementById('palette-close').addEventListener('click', closePalette);

  paletteQ.addEventListener('input', function () {
    paletteIndex = 0;
    renderHits();
  });

  palette.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      movePalette(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      movePalette(-1);
    } else if (event.key === 'Enter' && event.target === paletteQ) {
      event.preventDefault();
      choose(paletteIndex);
    }
  });

  palette.addEventListener('click', function (event) {
    if (event.target === palette) closePalette();
  });

  document.addEventListener('keydown', function (event) {
    if (palette.open) return;
    const key = event.key === 'k' || event.key === 'K';
    if (!key) return;
    if (event.altKey) return;
    if ((event.metaKey || event.ctrlKey) || !typingInField(event.target)) {
      if (typingInField(event.target) && !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      openPalette(event.target);
    }
  });

  buildRuleButtons();
  renderRail();
  renderSide();
  renderFeed();
  paintRules();
  window.addEventListener('resize', watchMeasure);
})();
