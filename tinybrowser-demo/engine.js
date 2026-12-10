// A toy page pipeline: tokens, a DOM tree, a small cascade, block layout,
// and paint commands. The CDP methods answer that tree. This is not
// tinybrowser. Nothing is fetched and nothing is compiled.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TinyEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const VOID = { br: 1, img: 1, hr: 1, meta: 1, link: 1, input: 1, source: 1, wbr: 1 };
  const RAW = { style: 1, script: 1 };
  const NAMES = {
    black: '#000000',
    white: '#ffffff',
    transparent: 'transparent',
    red: '#ff0000',
    green: '#008000',
    blue: '#0000ff',
  };

  const UA_CSS = [
    'head, style, script, title { display: none; }',
    'html, body, div, p, h1, h2, h3, ul, ol, li, section, header, footer, article, main, nav, blockquote { display: block; }',
    'body { margin: 8px; color: #1c1917; font-size: 16px; line-height: 1.4; }',
    'h1 { font-size: 28px; font-weight: 700; margin: 0 0 8px; }',
    'h2 { font-size: 22px; font-weight: 700; margin: 0 0 8px; }',
    'h3 { font-size: 18px; font-weight: 700; margin: 0 0 8px; }',
    'p, ul, ol { margin: 0 0 8px; }',
    'ul, ol { padding: 0 0 0 20px; }',
    'strong, b { font-weight: 700; }',
    'a { color: #24574a; }',
  ].join('\n');

  const CARD = [
    '<title>Harbor</title>',
    '<style>',
    '  body { margin: 16px; background: #f4efe4; color: #1c1917; font-size: 16px; }',
    '  .card { background: #fffdf8; padding: 16px; border: 1px solid #cfc3b0; border-radius: 12px; }',
    '  h1 { font-size: 26px; margin: 0 0 8px; }',
    '  p { margin: 0; color: #5c564c; }',
    '  .card strong { color: #9a4030; }',
    '</style>',
    '<body>',
    '  <div class="card">',
    '    <h1 id="quay">Harbor</h1>',
    '    <p>Crate <strong>H-1842</strong> is on the quay.</p>',
    '  </div>',
    '</body>',
  ].join('\n');

  const CASCADE = [
    '<style>',
    '  body { margin: 16px; background: #f4efe4; font-size: 18px; }',
    '  p { color: #5c564c; }',
    '  .note { color: #24574a; }',
    '  #lead { color: #9a4030; }',
    '</style>',
    '<body>',
    '  <p id="lead" class="note">The id wins.</p>',
    '  <p class="note">The class wins.</p>',
    '  <p>The element wins.</p>',
    '</body>',
  ].join('\n');

  const LIST = [
    '<style>',
    '  body { margin: 12px; background: #f4efe4; font-size: 16px; }',
    '  ul { background: #fffdf8; padding: 8px 8px 8px 28px; margin: 0; }',
    '  li { margin: 0 0 4px; }',
    '</style>',
    '<body>',
    '  <ul>',
    '    <li>Quay</li>',
    '    <li>Crate</li>',
    '    <li>Tide</li>',
    '  </ul>',
    '</body>',
  ].join('\n');

  const BROKEN = [
    '<style>',
    '  body { margin: 12px; background: #f4efe4; }',
    '  div { background: #fffdf8; padding: 12px; }',
    '  p { margin: 0 0 8px; }',
    '</style>',
    '<body>',
    '  <div>',
    '    <p>This paragraph never closes.',
    '    <p>The next one is still a sibling.</p>',
    '  </div>',
    '</body>',
  ].join('\n');

  const PRESETS = [
    { id: 'card', name: 'Card', html: CARD },
    { id: 'cascade', name: 'Cascade', html: CASCADE },
    { id: 'list', name: 'List', html: LIST },
    { id: 'broken', name: 'Broken', html: BROKEN },
  ];

  function defaultMeasure(text, style) {
    const size = style && style.fontSize ? style.fontSize : 16;
    return String(text).length * size * 0.5;
  }

  function classList(attrs) {
    if (!attrs || !attrs.class) return [];
    return String(attrs.class).split(/\s+/).filter(Boolean);
  }

  function parseStart(inner) {
    let source = inner.trim();
    if (!source) return null;
    let selfClosing = false;
    if (source.charAt(source.length - 1) === '/') {
      selfClosing = true;
      source = source.slice(0, -1).trim();
    }
    const nameMatch = source.match(/^([A-Za-z][\w:-]*)/);
    if (!nameMatch) return null;
    const name = nameMatch[1].toLowerCase();
    const rest = source.slice(nameMatch[0].length);
    const attrs = {};
    const re = /([^\s=\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let match;
    while ((match = re.exec(rest))) {
      const key = match[1].toLowerCase();
      let value = '';
      if (match[2] != null) value = match[2];
      else if (match[3] != null) value = match[3];
      else if (match[4] != null) value = match[4];
      attrs[key] = value;
    }
    return { name: name, attrs: attrs, selfClosing: selfClosing };
  }

  function tokenize(html) {
    const tokens = [];
    const errors = [];
    const src = String(html || '');
    let i = 0;
    while (i < src.length) {
      if (src.charAt(i) === '<') {
        if (src.slice(i, i + 4) === '<!--') {
          const end = src.indexOf('-->', i + 4);
          if (end === -1) {
            tokens.push({ type: 'comment', raw: src.slice(i), text: src.slice(i + 4), index: tokens.length });
            errors.push({ message: 'Comment never closes.', index: tokens.length - 1 });
            break;
          }
          tokens.push({ type: 'comment', raw: src.slice(i, end + 3), text: src.slice(i + 4, end), index: tokens.length });
          i = end + 3;
          continue;
        }
        const gt = src.indexOf('>', i + 1);
        if (gt === -1) {
          tokens.push({ type: 'text', raw: src.slice(i), text: src.slice(i), index: tokens.length });
          errors.push({ message: 'Tag never closes.', index: tokens.length - 1 });
          break;
        }
        const raw = src.slice(i, gt + 1);
        const closing = src.charAt(i + 1) === '/';
        const inner = src.slice(i + (closing ? 2 : 1), gt).trim();
        if (closing) {
          const name = (inner.split(/\s+/)[0] || '').toLowerCase().replace(/\/$/, '');
          if (!name) errors.push({ message: 'Empty end tag.', index: tokens.length });
          tokens.push({ type: 'end', name: name, raw: raw, index: tokens.length });
        } else {
          const parsed = parseStart(inner);
          if (!parsed) {
            tokens.push({ type: 'text', raw: raw, text: raw, index: tokens.length });
            errors.push({ message: 'Could not read a tag.', index: tokens.length - 1 });
          } else {
            tokens.push({
              type: 'start',
              name: parsed.name,
              attrs: parsed.attrs,
              selfClosing: parsed.selfClosing,
              raw: raw,
              index: tokens.length,
            });
          }
        }
        i = gt + 1;
        continue;
      }
      const next = src.indexOf('<', i);
      const end = next === -1 ? src.length : next;
      tokens.push({ type: 'text', raw: src.slice(i, end), text: src.slice(i, end), index: tokens.length });
      i = end;
    }
    return { tokens: tokens, errors: errors };
  }

  function linkParents(node, parent) {
    node.parent = parent || null;
    (node.children || []).forEach(function (child) { linkParents(child, node); });
  }

  function parseDocument(html) {
    const scanned = tokenize(html);
    const doc = { type: 'document', nodeName: '#document', children: [], nodeId: 1, tokenIndex: -1 };
    let nextId = 2;
    const stack = [doc];
    const errors = scanned.errors.slice();
    let raw = null;
    let rawText = '';

    function top() { return stack[stack.length - 1]; }

    function pushElement(token) {
      const el = {
        type: 'element',
        nodeId: nextId++,
        tag: token.name,
        nodeName: token.name.toUpperCase(),
        attrs: token.attrs || {},
        classes: classList(token.attrs),
        idAttr: (token.attrs && token.attrs.id) || '',
        children: [],
        tokenIndex: token.index,
      };
      top().children.push(el);
      if (!VOID[token.name] && !token.selfClosing) {
        stack.push(el);
        if (RAW[token.name]) raw = token.name;
      }
      return el;
    }

    scanned.tokens.forEach(function (token) {
      if (raw) {
        if (token.type === 'end' && token.name === raw) {
          if (rawText) {
            top().children.push({
              type: 'text',
              nodeName: '#text',
              nodeId: nextId++,
              text: rawText,
              tokenIndex: token.index,
            });
          }
          raw = null;
          rawText = '';
          stack.pop();
        } else rawText += token.raw;
        return;
      }
      if (token.type === 'comment') return;
      if (token.type === 'text') {
        top().children.push({
          type: 'text',
          nodeName: '#text',
          nodeId: nextId++,
          text: token.text,
          tokenIndex: token.index,
        });
        return;
      }
      if (token.type === 'start') {
        if ((token.name === 'p' || token.name === 'li') && top().tag === token.name) {
          errors.push({
            message: 'Implied </' + token.name + '> before another <' + token.name + '>.',
            index: token.index,
          });
          stack.pop();
        }
        pushElement(token);
        return;
      }
      if (token.type === 'end') {
        let found = -1;
        for (let i = stack.length - 1; i >= 1; i -= 1) {
          if (stack[i].tag === token.name) { found = i; break; }
        }
        if (found === -1) {
          errors.push({ message: 'Unexpected </' + token.name + '>.', index: token.index });
          return;
        }
        while (stack.length - 1 > found) {
          const dropped = stack.pop();
          errors.push({
            message: 'Implied </' + dropped.tag + '> before </' + token.name + '>.',
            index: token.index,
          });
        }
        stack.pop();
      }
    });

    while (stack.length > 1) {
      const dropped = stack.pop();
      errors.push({ message: 'Unclosed <' + dropped.tag + '>.', index: dropped.tokenIndex });
      if (raw && dropped.tag === raw && rawText) {
        dropped.children.push({
          type: 'text',
          nodeName: '#text',
          nodeId: nextId++,
          text: rawText,
          tokenIndex: dropped.tokenIndex,
        });
        raw = null;
        rawText = '';
      }
    }
    linkParents(doc, null);
    return { doc: doc, tokens: scanned.tokens, errors: errors };
  }

  function parseColor(value) {
    const text = String(value || '').trim().toLowerCase();
    if (NAMES[text]) return NAMES[text];
    if (/^#[0-9a-f]{3}$/.test(text)) return '#' + text.charAt(1) + text.charAt(1) + text.charAt(2) + text.charAt(2) + text.charAt(3) + text.charAt(3);
    if (/^#[0-9a-f]{6}$/.test(text)) return text;
    const rgb = text.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
    if (!rgb) return null;
    return '#' + [rgb[1], rgb[2], rgb[3]].map(function (part) {
      const n = Math.max(0, Math.min(255, Number(part)));
      const hex = n.toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    }).join('');
  }

  function lengthPx(value) {
    const text = String(value == null ? '' : value).trim();
    if (text === '0') return 0;
    const match = text.match(/^(-?\d+(?:\.\d+)?)px$/);
    if (!match) return null;
    return Number(match[1]);
  }

  function boxSides(value) {
    const parts = String(value).trim().split(/\s+/);
    if (!parts.length || parts.length > 4) return null;
    const nums = parts.map(lengthPx);
    if (nums.some(function (n) { return n == null; })) return null;
    if (parts.length === 1) return { top: nums[0], right: nums[0], bottom: nums[0], left: nums[0] };
    if (parts.length === 2) return { top: nums[0], right: nums[1], bottom: nums[0], left: nums[1] };
    if (parts.length === 3) return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[1] };
    return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[3] };
  }

  function applyProp(prop, value, out, warnings) {
    if (prop === 'margin' || prop === 'padding') {
      const sides = boxSides(value);
      if (!sides) {
        warnings.push(prop + ' needs px lengths.');
        return;
      }
      const prefix = prop === 'margin' ? 'margin' : 'padding';
      out[prefix + 'Top'] = sides.top;
      out[prefix + 'Right'] = sides.right;
      out[prefix + 'Bottom'] = sides.bottom;
      out[prefix + 'Left'] = sides.left;
      return;
    }
    if (prop === 'margin-top' || prop === 'margin-right' || prop === 'margin-bottom' || prop === 'margin-left' ||
        prop === 'padding-top' || prop === 'padding-right' || prop === 'padding-bottom' || prop === 'padding-left') {
      const n = lengthPx(value);
      if (n == null) {
        warnings.push(prop + ' needs a px length.');
        return;
      }
      const bits = prop.split('-');
      out[bits[0] + bits[1].charAt(0).toUpperCase() + bits[1].slice(1)] = n;
      return;
    }
    if (prop === 'color' || prop === 'background' || prop === 'background-color' || prop === 'border-color') {
      if (prop === 'background' && (value === 'none' || value === 'transparent')) {
        out.backgroundColor = 'transparent';
        return;
      }
      const color = parseColor(value);
      if (!color) {
        warnings.push(prop + ' is not a color this page reads.');
        return;
      }
      if (prop === 'color') out.color = color;
      else if (prop === 'border-color') out.borderColor = color;
      else out.backgroundColor = color;
      return;
    }
    if (prop === 'font-size' || prop === 'width' || prop === 'height' || prop === 'border-radius' || prop === 'border-width') {
      if ((prop === 'width' || prop === 'height') && value === 'auto') {
        out[prop === 'width' ? 'width' : 'height'] = null;
        return;
      }
      const n = lengthPx(value);
      if (n == null) {
        warnings.push(prop + ' needs a px length.');
        return;
      }
      if (prop === 'font-size') out.fontSize = n;
      else if (prop === 'width') out.width = n;
      else if (prop === 'height') out.height = n;
      else if (prop === 'border-radius') out.borderRadius = n;
      else out.borderWidth = n;
      return;
    }
    if (prop === 'font-weight') {
      const text = String(value).trim().toLowerCase();
      if (text === 'bold' || text === '700') out.fontWeight = '700';
      else if (text === 'normal' || text === '400') out.fontWeight = '400';
      else warnings.push('font-weight only reads 400, 700, normal, and bold.');
      return;
    }
    if (prop === 'line-height') {
      const text = String(value).trim();
      if (/^\d+(?:\.\d+)?$/.test(text)) out.lineHeightSpec = { unit: 'num', value: Number(text) };
      else {
        const n = lengthPx(text);
        if (n == null) warnings.push('line-height needs a number or px.');
        else out.lineHeightSpec = { unit: 'px', value: n };
      }
      return;
    }
    if (prop === 'text-align') {
      if (value === 'left' || value === 'center' || value === 'right') out.textAlign = value;
      else warnings.push('text-align reads left, center, and right.');
      return;
    }
    if (prop === 'display') {
      if (value === 'block' || value === 'inline' || value === 'none') out.display = value;
      else warnings.push('display reads block, inline, and none.');
      return;
    }
    if (prop === 'border') {
      const match = String(value).trim().match(/^(\d+(?:\.\d+)?)px\s+solid\s+(.+)$/i);
      const color = match ? parseColor(match[2]) : null;
      if (!match || !color) {
        warnings.push('border reads “1px solid #ccc”.');
        return;
      }
      out.borderWidth = Number(match[1]);
      out.borderColor = color;
      return;
    }
    warnings.push('Skipped ' + prop + '.');
  }

  function parseCompound(compound) {
    const out = { tag: null, id: null, classes: [], raw: compound, ok: false };
    let i = 0;
    if (compound.charAt(0) === '*') {
      out.tag = '*';
      i = 1;
    } else if (/[A-Za-z]/.test(compound.charAt(0))) {
      const match = compound.match(/^[A-Za-z][\w-]*/);
      out.tag = match[0].toLowerCase();
      i = match[0].length;
    }
    while (i < compound.length) {
      const mark = compound.charAt(i);
      if (mark !== '#' && mark !== '.') break;
      const match = compound.slice(i + 1).match(/^[\w-]+/);
      if (!match) break;
      if (mark === '#') out.id = match[0];
      else out.classes.push(match[0]);
      i += 1 + match[0].length;
    }
    out.ok = i === compound.length && (out.tag || out.id || out.classes.length > 0);
    out.spec = [out.id ? 1 : 0, out.classes.length, out.tag && out.tag !== '*' ? 1 : 0];
    return out;
  }

  function parseSelector(selector) {
    const parts = String(selector || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return null;
    const compounds = parts.map(parseCompound);
    if (compounds.some(function (item) { return !item.ok; })) return null;
    const spec = compounds.reduce(function (sum, item) {
      return [sum[0] + item.spec[0], sum[1] + item.spec[1], sum[2] + item.spec[2]];
    }, [0, 0, 0]);
    return { compounds: compounds, spec: spec };
  }

  function parseCss(css, origin, orderStart) {
    const stripped = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [];
    const errors = [];
    const open = (stripped.match(/\{/g) || []).length;
    const close = (stripped.match(/\}/g) || []).length;
    if (open !== close) errors.push({ message: 'Unbalanced braces in CSS.' });
    const re = /([^{}]+)\{([^{}]*)\}/g;
    let match;
    let order = orderStart;
    while ((match = re.exec(stripped))) {
      const blockOrder = order;
      order += 1;
      match[1].split(',').forEach(function (piece) {
        const selector = piece.trim();
        if (!selector) return;
        const parsed = parseSelector(selector);
        const warnings = [];
        if (!parsed) {
          errors.push({ message: 'Unsupported selector “' + selector + '”.' });
          return;
        }
        const decls = {};
        String(match[2]).split(';').forEach(function (part) {
          const bit = part.trim();
          if (!bit) return;
          const colon = bit.indexOf(':');
          if (colon === -1) {
            warnings.push('Missing colon in “' + bit + '”.');
            return;
          }
          applyProp(bit.slice(0, colon).trim().toLowerCase(), bit.slice(colon + 1).trim(), decls, warnings);
        });
        rules.push({
          selector: selector,
          compounds: parsed.compounds,
          spec: parsed.spec,
          order: blockOrder,
          origin: origin,
          decls: decls,
          warnings: warnings,
        });
      });
    }
    return { rules: rules, errors: errors, nextOrder: order };
  }

  function compoundMatches(el, compound) {
    if (!el || el.type !== 'element') return false;
    if (compound.tag && compound.tag !== '*' && el.tag !== compound.tag) return false;
    if (compound.id && el.idAttr !== compound.id) return false;
    for (let i = 0; i < compound.classes.length; i += 1) {
      if (el.classes.indexOf(compound.classes[i]) === -1) return false;
    }
    return true;
  }

  function selectorMatches(el, compounds) {
    let node = el;
    for (let i = compounds.length - 1; i >= 0; i -= 1) {
      if (i === compounds.length - 1) {
        if (!compoundMatches(node, compounds[i])) return false;
      } else {
        let parent = node.parent;
        let found = false;
        while (parent) {
          if (parent.type === 'element' && compoundMatches(parent, compounds[i])) {
            found = true;
            node = parent;
            break;
          }
          parent = parent.parent;
        }
        if (!found) return false;
      }
    }
    return true;
  }

  function initialStyle() {
    return {
      display: 'inline',
      color: '#1c1917',
      backgroundColor: 'transparent',
      fontSize: 16,
      fontWeight: '400',
      textAlign: 'left',
      lineHeightSpec: { unit: 'num', value: 1.4 },
      lineHeight: 22.4,
      marginTop: 0,
      marginRight: 0,
      marginBottom: 0,
      marginLeft: 0,
      paddingTop: 0,
      paddingRight: 0,
      paddingBottom: 0,
      paddingLeft: 0,
      width: null,
      height: null,
      borderWidth: 0,
      borderColor: 'transparent',
      borderRadius: 0,
    };
  }

  function finishStyle(style) {
    style.lineHeight = style.lineHeightSpec.unit === 'px'
      ? style.lineHeightSpec.value
      : style.fontSize * style.lineHeightSpec.value;
    return style;
  }

  function inheritedFrom(parent) {
    const style = initialStyle();
    style.color = parent.color;
    style.fontSize = parent.fontSize;
    style.fontWeight = parent.fontWeight;
    style.textAlign = parent.textAlign;
    style.lineHeightSpec = { unit: parent.lineHeightSpec.unit, value: parent.lineHeightSpec.value };
    return style;
  }

  function applyDecls(style, decls) {
    Object.keys(decls).forEach(function (key) {
      style[key] = decls[key];
    });
  }

  function cmpSpec(a, b) {
    if (a[0] !== b[0]) return a[0] - b[0];
    if (a[1] !== b[1]) return a[1] - b[1];
    return a[2] - b[2];
  }

  function cssText(doc) {
    let text = '';
    function visit(node) {
      if (node.type === 'element' && node.tag === 'style') {
        (node.children || []).forEach(function (child) {
          if (child.type === 'text') text += child.text;
        });
      }
      (node.children || []).forEach(visit);
    }
    visit(doc);
    return text;
  }

  function applyStyles(doc) {
    const ua = parseCss(UA_CSS, 'ua', -1000);
    const author = parseCss(cssText(doc), 'author', 0);
    const rules = ua.rules.concat(author.rules);
    function visit(node, parentStyle) {
      if (node.type === 'text') return;
      if (node.type === 'document') {
        (node.children || []).forEach(function (child) { visit(child, parentStyle); });
        return;
      }
      const style = inheritedFrom(parentStyle);
      const matched = rules.filter(function (rule) { return selectorMatches(node, rule.compounds); });
      matched.sort(function (a, b) {
        const spec = cmpSpec(a.spec, b.spec);
        if (spec) return spec;
        return a.order - b.order;
      });
      matched.forEach(function (rule) { applyDecls(style, rule.decls); });
      node.style = finishStyle(style);
      node.matched = matched.map(function (rule) {
        return { selector: rule.selector, spec: rule.spec.slice(), order: rule.order, origin: rule.origin, warnings: rule.warnings.slice() };
      });
      (node.children || []).forEach(function (child) { visit(child, node.style); });
    }
    visit(doc, finishStyle(initialStyle()));
    return { errors: author.errors, rules: rules, authorRules: author.rules };
  }

  function textForInline(raw) {
    if (!raw || !/\S/.test(raw)) return '';
    const lead = /^\s/.test(raw) ? ' ' : '';
    const trail = /\s$/.test(raw) ? ' ' : '';
    return lead + raw.replace(/\s+/g, ' ').trim() + trail;
  }

  function wrapRuns(runs, maxW, measure) {
    const lines = [];
    let current = [];
    let width = 0;
    function pushLine() {
      if (!current.length) return;
      const height = current.reduce(function (max, seg) { return Math.max(max, seg.style.lineHeight); }, 0);
      const lineWidth = current.reduce(function (sum, seg) { return sum + seg.w; }, 0);
      lines.push({ segs: current, w: lineWidth, h: height });
      current = [];
      width = 0;
    }
    function dropTrailingSpace() {
      while (current.length && current[current.length - 1].text === ' ') width -= current.pop().w;
    }
    runs.forEach(function (run) {
      String(run.text).split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          if (!current.length) return;
          const spaceW = measure(' ', run.style);
          if (width + spaceW > maxW) return;
          current.push({ text: ' ', style: run.style, nodeId: run.nodeId, w: spaceW, background: run.background });
          width += spaceW;
          return;
        }
        const wordW = measure(part, run.style);
        if (current.length && width + wordW > maxW) {
          dropTrailingSpace();
          pushLine();
        }
        if (wordW > maxW && !current.length) {
          let rest = part;
          while (rest) {
            let take = rest.length;
            while (take > 1 && measure(rest.slice(0, take), run.style) > maxW) take -= 1;
            const slice = rest.slice(0, take);
            const sliceW = measure(slice, run.style);
            current.push({ text: slice, style: run.style, nodeId: run.nodeId, w: sliceW, background: run.background });
            width += sliceW;
            rest = rest.slice(take);
            if (rest) pushLine();
          }
          return;
        }
        current.push({ text: part, style: run.style, nodeId: run.nodeId, w: wordW, background: run.background });
        width += wordW;
      });
    });
    dropTrailingSpace();
    pushLine();
    return lines;
  }

  function collectInline(el, runs) {
    (el.children || []).forEach(function (child) {
      if (child.type === 'text') {
        const text = textForInline(child.text);
        if (text) {
          runs.push({
            text: text,
            style: el.style,
            nodeId: el.nodeId,
            background: el.style.backgroundColor,
          });
        }
        return;
      }
      if (child.type === 'element' && child.style.display !== 'none' && child.tag !== 'br') collectInline(child, runs);
    });
  }

  function layoutBlock(el, x, y, containing, measure) {
    const style = el.style;
    if (!style || style.display === 'none') {
      el.box = null;
      el.lines = [];
      return { outerH: 0 };
    }
    const avail = containing - style.marginLeft - style.marginRight;
    let contentW;
    let borderW;
    if (style.width == null) {
      borderW = Math.max(0, avail);
      contentW = Math.max(0, borderW - style.paddingLeft - style.paddingRight - style.borderWidth * 2);
    } else {
      contentW = Math.max(0, style.width);
      borderW = contentW + style.paddingLeft + style.paddingRight + style.borderWidth * 2;
    }
    const borderX = x + style.marginLeft;
    const borderY = y + style.marginTop;
    const contentX = borderX + style.borderWidth + style.paddingLeft;
    const contentY = borderY + style.borderWidth + style.paddingTop;
    const flow = layoutFlow(el, contentX, contentY, contentW, measure);
    const contentH = style.height == null ? flow.height : style.height;
    const borderH = contentH + style.paddingTop + style.paddingBottom + style.borderWidth * 2;
    el.box = {
      x: borderX,
      y: borderY,
      w: borderW,
      h: borderH,
      contentX: contentX,
      contentY: contentY,
      contentW: contentW,
      contentH: contentH,
      inline: false,
    };
    el.lines = flow.segments;
    return { outerH: style.marginTop + borderH + style.marginBottom };
  }

  function layoutFlow(el, contentX, contentY, contentW, measure) {
    const segments = [];
    let cursorY = contentY;
    let inlineRuns = [];

    function flush() {
      if (!inlineRuns.length) return;
      const lines = wrapRuns(inlineRuns, contentW, measure);
      lines.forEach(function (line) {
        let offset = 0;
        if (el.style.textAlign === 'center') offset = Math.max(0, (contentW - line.w) / 2);
        if (el.style.textAlign === 'right') offset = Math.max(0, contentW - line.w);
        let cursorX = contentX + offset;
        line.segs.forEach(function (seg) {
          segments.push({
            x: cursorX,
            y: cursorY,
            w: seg.w,
            h: line.h,
            text: seg.text,
            color: seg.style.color,
            fontSize: seg.style.fontSize,
            fontWeight: seg.style.fontWeight,
            background: seg.background,
            nodeId: seg.nodeId,
          });
          cursorX += seg.w;
        });
        cursorY += line.h;
      });
      inlineRuns = [];
    }

    (el.children || []).forEach(function (child) {
      if (child.type === 'text') {
        const text = textForInline(child.text);
        if (text) {
          inlineRuns.push({
            text: text,
            style: el.style,
            nodeId: child.nodeId,
            background: 'transparent',
          });
        }
        return;
      }
      if (child.type !== 'element') return;
      if (child.style.display === 'none') return;
      if (child.tag === 'br') {
        flush();
        cursorY += el.style.lineHeight;
        return;
      }
      if (child.style.display === 'inline') {
        collectInline(child, inlineRuns);
        return;
      }
      flush();
      const laid = layoutBlock(child, contentX, cursorY, contentW, measure);
      cursorY += laid.outerH;
    });
    flush();
    return { height: cursorY - contentY, segments: segments };
  }

  function findTag(node, tag) {
    let found = null;
    function visit(current) {
      if (found) return;
      if (current.type === 'element' && current.tag === tag) {
        found = current;
        return;
      }
      (current.children || []).forEach(visit);
    }
    visit(node);
    return found;
  }

  function layoutDocument(doc, viewport, measure) {
    const body = findTag(doc, 'body');
    const root = body || doc;
    if (!body) doc.style = finishStyle(initialStyle());
    if (doc.style) doc.style.display = 'block';
    const laid = layoutBlock(root, 0, 0, viewport, measure);
    return { root: root, outerH: laid.outerH };
  }

  function assignInlineBoxes(node, groups) {
    (node.lines || []).forEach(function (seg) {
      if (!groups[seg.nodeId]) groups[seg.nodeId] = [];
      groups[seg.nodeId].push(seg);
    });
    (node.children || []).forEach(function (child) { assignInlineBoxes(child, groups); });
  }

  function applyGroups(node, groups) {
    if (node.type === 'element' && !node.box && groups[node.nodeId] && node.style && node.style.display !== 'none') {
      const segs = groups[node.nodeId];
      const x = Math.min.apply(null, segs.map(function (seg) { return seg.x; }));
      const y = Math.min.apply(null, segs.map(function (seg) { return seg.y; }));
      const right = Math.max.apply(null, segs.map(function (seg) { return seg.x + seg.w; }));
      const bottom = Math.max.apply(null, segs.map(function (seg) { return seg.y + seg.h; }));
      node.box = { x: x, y: y, w: right - x, h: bottom - y, inline: true };
    }
    (node.children || []).forEach(function (child) { applyGroups(child, groups); });
  }

  function collectPaint(root, width, height) {
    const cmds = [];
    const page = root.style && root.style.backgroundColor && root.style.backgroundColor !== 'transparent'
      ? root.style.backgroundColor
      : '#f7f3ea';
    cmds.push({ op: 'fill', x: 0, y: 0, w: width, h: height, color: page, radius: 0, nodeId: root.nodeId || null });
    function visit(node) {
      if (node.type !== 'element' || !node.box || node.style.display === 'none') {
        if (node.type === 'element' && node.style && node.style.display === 'none') return;
      }
      if (node.type === 'element' && node.box && node.style.display !== 'none') {
        if (node.style.backgroundColor && node.style.backgroundColor !== 'transparent') {
          cmds.push({
            op: 'fill',
            x: node.box.x,
            y: node.box.y,
            w: node.box.w,
            h: node.box.h,
            color: node.style.backgroundColor,
            radius: node.style.borderRadius || 0,
            nodeId: node.nodeId,
          });
        }
        if (node.style.borderWidth > 0) {
          cmds.push({
            op: 'stroke',
            x: node.box.x,
            y: node.box.y,
            w: node.box.w,
            h: node.box.h,
            color: node.style.borderColor,
            width: node.style.borderWidth,
            radius: node.style.borderRadius || 0,
            nodeId: node.nodeId,
          });
        }
        (node.lines || []).forEach(function (seg) {
          if (seg.nodeId !== node.nodeId && seg.background && seg.background !== 'transparent') {
            cmds.push({
              op: 'fill',
              x: seg.x,
              y: seg.y,
              w: seg.w,
              h: seg.h,
              color: seg.background,
              radius: 0,
              nodeId: seg.nodeId,
            });
          }
          if (seg.text) {
            cmds.push({
              op: 'text',
              x: seg.x,
              y: seg.y,
              w: seg.w,
              h: seg.h,
              text: seg.text,
              color: seg.color,
              fontSize: seg.fontSize,
              fontWeight: seg.fontWeight,
              nodeId: seg.nodeId,
            });
          }
        });
      }
      (node.children || []).forEach(visit);
    }
    visit(root);
    return cmds;
  }

  function targets(node, list) {
    const out = list || [];
    if (node.type === 'element' && node.box) {
      out.push({
        kind: node.box.inline ? 'inline' : 'box',
        nodeId: node.nodeId,
        tag: node.tag,
        x: node.box.x,
        y: node.box.y,
        w: node.box.w,
        h: node.box.h,
      });
    }
    (node.lines || []).forEach(function (seg) {
      if (!seg.text || seg.text === ' ') return;
      out.push({
        kind: 'text',
        nodeId: seg.nodeId,
        tag: '',
        x: seg.x,
        y: seg.y,
        w: seg.w,
        h: seg.h,
        text: seg.text,
      });
    });
    (node.children || []).forEach(function (child) { targets(child, out); });
    return out;
  }

  function openPage(html, options) {
    const opts = options || {};
    const viewport = opts.viewport > 0 ? opts.viewport : 420;
    const measure = opts.measure || defaultMeasure;
    const parsed = parseDocument(html);
    const styled = applyStyles(parsed.doc);
    const laid = layoutDocument(parsed.doc, viewport, measure);
    const groups = {};
    assignInlineBoxes(laid.root, groups);
    applyGroups(parsed.doc, groups);
    const height = Math.max(1, Math.ceil(laid.outerH));
    const paint = collectPaint(laid.root, viewport, height);
    return {
      html: String(html || ''),
      viewport: viewport,
      width: viewport,
      height: height,
      tokens: parsed.tokens,
      errors: parsed.errors.concat(styled.errors),
      doc: parsed.doc,
      root: laid.root,
      paint: paint,
      rules: styled.authorRules,
    };
  }

  function cdpNode(node, depth) {
    const base = {
      nodeId: node.nodeId,
      nodeType: node.type === 'document' ? 9 : node.type === 'text' ? 3 : 1,
      nodeName: node.nodeName,
    };
    if (node.type === 'text') {
      base.nodeValue = node.text;
      return base;
    }
    if (node.type === 'element') {
      base.localName = node.tag;
      base.attributes = [];
      Object.keys(node.attrs || {}).forEach(function (key) {
        base.attributes.push(key, node.attrs[key]);
      });
    }
    if (depth === 0) return base;
    const next = depth == null ? null : depth - 1;
    base.children = (node.children || []).map(function (child) { return cdpNode(child, next); });
    return base;
  }

  function textContent(node) {
    if (!node) return '';
    if (node.type === 'text') return node.text;
    if (node.tag === 'style' || node.tag === 'script') return '';
    return (node.children || []).map(textContent).join('');
  }

  function innerText(node) {
    if (!node) return '';
    const parts = [];
    function visit(current) {
      if (current.type === 'text') {
        const text = textForInline(current.text);
        if (text) parts.push(text);
        return;
      }
      if (current.type !== 'element' && current.type !== 'document') return;
      if (current.type === 'element' && current.style && current.style.display === 'none') return;
      if (current.tag === 'br') {
        parts.push('\n');
        return;
      }
      const block = current.type === 'element' && current.style && current.style.display === 'block';
      if (block && parts.length) parts.push('\n');
      (current.children || []).forEach(visit);
    }
    visit(node);
    return parts.join('').replace(/[ \t]+\n/g, '\n').trim();
  }

  function documentTitle(doc) {
    const title = findTag(doc, 'title');
    return title ? textContent(title).replace(/\s+/g, ' ').trim() : '';
  }

  function eachElement(node, fn) {
    if (node.type === 'element') fn(node);
    (node.children || []).forEach(function (child) { eachElement(child, fn); });
  }

  function queryAll(doc, selector) {
    const parsed = parseSelector(selector);
    if (!parsed) return null;
    const found = [];
    eachElement(doc, function (el) {
      if (selectorMatches(el, parsed.compounds)) found.push(el);
    });
    return found;
  }

  function exception(text) {
    return { exceptionDetails: { text: text } };
  }

  function evaluate(session, expression) {
    const expr = String(expression || '').trim().replace(/;$/, '');
    if (!expr) return exception('Empty expression.');
    if (expr === 'document.title') return { result: { type: 'string', value: documentTitle(session.doc) } };
    if (expr === 'document.body.innerText') {
      const body = findTag(session.doc, 'body') || session.root;
      return { result: { type: 'string', value: innerText(body) } };
    }
    if (expr === 'window.innerWidth') return { result: { type: 'number', value: session.width } };
    if (expr === 'window.innerHeight') return { result: { type: 'number', value: session.height } };
    let match = expr.match(/^document\.querySelector\((["'])(.*)\1\)\.(textContent|id|className|tagName)$/);
    if (match) {
      const found = queryAll(session.doc, match[2]);
      if (!found) return exception('Unsupported selector.');
      const el = found[0];
      if (!el) return exception("TypeError: Cannot read properties of null (reading '" + match[3] + "')");
      let value = '';
      if (match[3] === 'textContent') value = textContent(el);
      else if (match[3] === 'id') value = el.idAttr || '';
      else if (match[3] === 'className') value = el.classes.join(' ');
      else value = el.tag;
      return { result: { type: 'string', value: value } };
    }
    match = expr.match(/^document\.querySelectorAll\((["'])(.*)\1\)\.length$/);
    if (match) {
      const found = queryAll(session.doc, match[2]);
      if (!found) return exception('Unsupported selector.');
      return { result: { type: 'number', value: found.length } };
    }
    match = expr.match(/^document\.querySelector\((["'])(.*)\1\)$/);
    if (match) {
      const found = queryAll(session.doc, match[2]);
      if (!found) return exception('Unsupported selector.');
      if (!found[0]) return { result: { type: 'object', subtype: 'null', value: null } };
      const el = found[0];
      return { result: { type: 'object', subtype: 'node', description: el.nodeName + (el.idAttr ? '#' + el.idAttr : '') } };
    }
    return exception('This simulation evaluates document.title, document.body.innerText, window.innerWidth, window.innerHeight, document.querySelector(selector).textContent, and document.querySelectorAll(selector).length.');
  }

  function normalizeMessage(raw) {
    if (raw && typeof raw === 'object') {
      if (!raw.method) return { error: 'JSON needs a method.' };
      return { id: raw.id, method: String(raw.method), params: raw.params || {} };
    }
    const text = String(raw || '').trim();
    if (!text) return { error: 'Empty command.' };
    if (text.charAt(0) === '{') {
      try {
        return normalizeMessage(JSON.parse(text));
      } catch (error) {
        return { error: 'JSON: ' + error.message };
      }
    }
    const space = text.indexOf(' ');
    if (space === -1) return { method: text, params: {} };
    const method = text.slice(0, space);
    const rest = text.slice(space + 1).trim();
    if (method === 'Runtime.evaluate') return { method: method, params: { expression: rest } };
    if (rest.charAt(0) === '{') {
      try {
        return { method: method, params: JSON.parse(rest) };
      } catch (error) {
        return { error: 'JSON: ' + error.message };
      }
    }
    return { method: method, params: {} };
  }

  function cdp(session, raw) {
    const message = normalizeMessage(raw);
    const id = message.id == null ? 1 : message.id;
    if (message.error) return { id: id, error: { code: -32700, message: message.error } };
    const params = message.params || {};
    if (message.method === 'DOM.getDocument') {
      const depth = params.depth == null ? null : Number(params.depth);
      return { id: id, result: { root: cdpNode(session.doc, depth) } };
    }
    if (message.method === 'Page.captureScreenshot') {
      if (params.format && params.format !== 'png') {
        return { id: id, error: { code: -32602, message: 'Only png is painted here.' } };
      }
      return {
        id: id,
        result: {
          format: 'png',
          width: session.width,
          height: session.height,
          paintOps: session.paint.length,
        },
      };
    }
    if (message.method === 'Runtime.evaluate') {
      return { id: id, result: evaluate(session, params.expression) };
    }
    return {
      id: id,
      error: {
        code: -32601,
        message: 'Method not found: ' + message.method + '. This console knows DOM.getDocument, Page.captureScreenshot, and Runtime.evaluate.',
      },
    };
  }

  function walk(node, fn) {
    fn(node);
    (node.children || []).forEach(function (child) { walk(child, fn); });
  }

  return {
    PRESETS: PRESETS,
    defaultMeasure: defaultMeasure,
    tokenize: tokenize,
    parseDocument: parseDocument,
    parseCss: parseCss,
    parseSelector: parseSelector,
    openPage: openPage,
    cdp: cdp,
    normalizeMessage: normalizeMessage,
    targets: targets,
    textContent: textContent,
    walk: walk,
    findTag: findTag,
  };
});
