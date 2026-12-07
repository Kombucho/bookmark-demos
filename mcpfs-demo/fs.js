// A toy mount in the shape of OpenAI mcpfs (github.com/openai/mcpfs).
// Tools are executables, resources mirror URIs, skills are directories
// with SKILL.md, and search is a catalog command. Nothing here speaks MCP.
// Token counts are characters divided by four, a rough stand-in.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Mcpfs = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MOUNT = '/mnt/harbor';

  const FORECASTS = {
    lisbon: { city: 'lisbon', tempC: 18, wind: { kmh: 22, dir: 'NW' }, tide: '14:10 rising', advisory: 'none' },
    porto: { city: 'porto', tempC: 16, wind: { kmh: 31, dir: 'N' }, tide: '15:40 falling', advisory: 'bar chop after 16:00' },
    faro: { city: 'faro', tempC: 21, wind: { kmh: 12, dir: 'SE' }, tide: '13:05 slack', advisory: 'none' }
  };

  const NOTES = [
    { id: 'n-14', tag: 'dock', title: 'Crane 2 cable check before the evening tide' },
    { id: 'n-15', tag: 'weather', title: 'Fog on the bar until 11' },
    { id: 'n-16', tag: 'crew', title: 'Ada Venn is on the late watch' },
    { id: 'n-17', tag: 'dock', title: 'Spare fenders moved to the north berth' }
  ];

  const NOTE_BODIES = {
    'n-14': 'Crane 2 cable check before the evening tide.\nLook at the sheave, then the brake. The desk wants a yes or a no before 16:00.\n',
    'n-15': 'Fog on the bar until 11.\nThe north crossing waits. Do not promise a departure time.\n',
    'n-16': 'Ada Venn is on the late watch.\nShe rings the harbor bell herself. Leave the loft key on the hook.\n',
    'n-17': 'Spare fenders moved to the north berth.\nTwo are still in the shed. The rest are on the quay.\n'
  };

  const ISSUES = [
    { id: 18, state: 'open', label: 'crane', title: 'Crane 2 stops above the north berth' },
    { id: 19, state: 'open', label: 'crane', title: 'North berth fender is loose' },
    { id: 23, state: 'open', label: 'crane', title: 'South berth cleat is cracked' },
    { id: 20, state: 'open', label: 'crane', title: 'Spare hook sits in the shed' },
    { id: 21, state: 'open', label: 'dock', title: 'Gangway paint is peeling' },
    { id: 22, state: 'closed', label: 'crane', title: 'Berth lamp was replaced' }
  ];

  const ISSUE_BODIES = {
    18: 'Crane 2 stops a metre above the north berth.\nThe brake holds. The cable is the suspect from note n-14.\n',
    19: 'The north berth fender works loose at half tide.\nTwo spares were moved down this morning.\n',
    23: 'The south berth cleat has a crack along the bolt line.\nDo not take a spring line there.\n',
    20: 'The spare hook is in the shed, tagged crane.\nIt is not on the jib.\n',
    21: 'Gangway paint is peeling on the dock side.\nSlippery when the deck is wet.\n',
    22: 'The berth lamp was replaced last week.\nClosed. The new lamp is the white one.\n'
  };

  const TOOLS = [
    {
      name: 'get_forecast',
      description: 'Return the harbor forecast for one city: temperature, wind, the next tide, and a one-line advisory. The desk watches lisbon, porto, and faro. This does not call a weather service.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['city'],
        properties: {
          city: { type: 'string', enum: ['lisbon', 'porto', 'faro'], description: 'Harbor city the desk keeps a card for.' },
          hours: { type: 'integer', description: 'Hours ahead. The card only stores the next tide, so values past 6 are accepted and ignored.' }
        }
      },
      outputSchema: {
        type: 'object',
        properties: {
          city: { type: 'string' },
          tempC: { type: 'integer' },
          wind: { type: 'object', properties: { kmh: { type: 'integer' }, dir: { type: 'string' } } },
          tide: { type: 'string' },
          advisory: { type: 'string' }
        }
      }
    },
    {
      name: 'list_notes',
      description: 'List desk notes. Filter with a tag when you already know which board you want: dock, weather, or crew. Omit the tag to read every title.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          tag: { type: 'string', enum: ['dock', 'weather', 'crew'], description: 'Optional board. Unknown tags return no rows.' }
        }
      },
      outputSchema: {
        type: 'object',
        properties: {
          notes: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, tag: { type: 'string' }, title: { type: 'string' } } } }
        }
      }
    },
    {
      name: 'read_note',
      description: 'Read one desk note by id. Ids look like n-14. Use list_notes first if you do not already have an id.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'Note id, for example n-14.' }
        }
      },
      outputSchema: { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' } } }
    },
    {
      name: 'search_issues',
      description: 'Search the harbor issue board. Filter by label (crane or dock) and by state (open or closed). Results are one issue per line so they can be piped.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          label: { type: 'string', enum: ['crane', 'dock'], description: 'Board label. Omit to search every label.' },
          state: { type: 'string', enum: ['open', 'closed'], description: 'Workflow state. Omit to include both.' }
        }
      },
      outputSchema: {
        type: 'object',
        properties: {
          issues: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, state: { type: 'string' }, label: { type: 'string' }, title: { type: 'string' } } } }
        }
      }
    },
    {
      name: 'get_issue',
      description: 'Read one issue by numeric id. Use search_issues first when you only have a label or a word from the title.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'integer', description: 'Issue number, for example 18.' }
        }
      },
      outputSchema: { type: 'object', properties: { id: { type: 'integer' }, text: { type: 'string' } } }
    }
  ];

  const SKILL = [
    '---',
    'name: field-brief',
    'description: How to work the harbor mount without loading every tool schema.',
    '---',
    '# Field brief',
    '',
    'The harbor desk is mounted at /mnt/harbor.',
    'Tools are commands under tools/. Resources are files under resources/. This skill is a directory.',
    '',
    'Discover with ls and tree. Read this file, then the manual of the one command you need:',
    '  /mnt/harbor/tools/get_forecast --help',
    'Call it with a named option. Pipe the lines.',
    '  /mnt/harbor/tools/search_issues --label crane --state open | grep berth | head -n 2',
    '',
    'Cities on the forecast card: lisbon, porto, faro. See references/ports.txt.',
    'Do not load the other tool schemas until a command name in this file is not enough.',
    ''
  ].join('\n');

  const PORTS = [
    'lisbon  north crossing, crane 2',
    'porto   bar chop after 16:00',
    'faro    slack tide near 13:00',
    ''
  ].join('\n');

  const RESOURCES = [
    {
      uri: 'weather://cities/lisbon',
      path: 'resources/weather/cities/lisbon',
      description: 'Almanac card for Lisbon.',
      body: 'Lisbon. Next tide 14:10 rising. Wind settles northwest by afternoon.\nThe card is the same one get_forecast reads.\n'
    },
    {
      uri: 'weather://cities/porto',
      path: 'resources/weather/cities/porto',
      description: 'Almanac card for Porto.',
      body: 'Porto. Next tide 15:40 falling. The bar chops after 16:00.\n'
    },
    {
      uri: 'weather://cities/faro',
      path: 'resources/weather/cities/faro',
      description: 'Almanac card for Faro.',
      body: 'Faro. Next tide 13:05 slack. Wind is light from the southeast.\n'
    },
    {
      uri: 'notes://inbox',
      path: 'resources/notes/inbox',
      description: 'Titles on the desk, grouped by tag.',
      body: NOTES.map(function (note) { return note.id + '  ' + note.tag + '  ' + note.title; }).join('\n') + '\n'
    },
    {
      uri: 'issues://board',
      path: 'resources/issues/board',
      description: 'How the issue board is labeled.',
      body: 'Labels are crane and dock. States are open and closed.\nSearch with search_issues. Read one card with get_issue.\n'
    }
  ];

  function tokens(text) {
    if (!text) return 0;
    return Math.ceil(String(text).length / 4);
  }

  function schemaBlock(tool) {
    return [
      'name: ' + tool.name,
      'description: ' + tool.description,
      'inputSchema:',
      JSON.stringify(tool.inputSchema, null, 2),
      'outputSchema:',
      JSON.stringify(tool.outputSchema, null, 2)
    ].join('\n');
  }

  function toolScript(tool) {
    const comment = schemaBlock(tool).split('\n').map(function (line) { return '# ' + line; }).join('\n');
    return [
      '#!/usr/bin/env bash',
      '# mcpfs tool wrapper. Reading this file does not call the tool.',
      comment,
      '# Named options follow the input schema. --help prints the manual.',
      '# --pretty indents JSON. A single text result is printed verbatim.',
      'exec mcpfs-tool "$@"',
      ''
    ].join('\n');
  }

  function helpText(tool) {
    const lines = schemaBlock(tool).split('\n');
    const props = tool.inputSchema.properties || {};
    const required = tool.inputSchema.required || [];
    const optLines = Object.keys(props).map(function (key) {
      const prop = props[key];
      const req = required.indexOf(key) >= 0 ? 'required' : 'optional';
      const extra = prop.enum ? ' one of ' + prop.enum.join('|') : '';
      return '  --' + key + '  ' + req + ', ' + prop.type + extra;
    });
    return [
      tool.name + ' — ' + tool.description,
      '',
      'Options:',
      optLines.join('\n'),
      '  --pretty  indent the JSON result',
      '  --json    compact JSON instead of text',
      '  --help    this manual',
      '',
      lines.join('\n'),
      ''
    ].join('\n');
  }

  function upfrontText() {
    return TOOLS.map(schemaBlock).join('\n\n');
  }

  function upfrontTokens() {
    return tokens(upfrontText());
  }

  const FILES = {};

  function addFile(path, body, extra) {
    FILES[path] = Object.assign({ type: 'file', body: body }, extra || {});
  }

  function addDir(path) {
    FILES[path] = { type: 'dir', body: '' };
  }

  addDir('/');
  addDir('/mnt');
  addDir(MOUNT);
  addDir(MOUNT + '/tools');
  addDir(MOUNT + '/resources');
  addDir(MOUNT + '/skills');
  addDir(MOUNT + '/skills/field-brief');
  addDir(MOUNT + '/skills/field-brief/references');
  addDir(MOUNT + '/resources/skill');
  addDir(MOUNT + '/resources/skill/field-brief');
  addDir(MOUNT + '/resources/skill/field-brief/references');

  TOOLS.forEach(function (tool) {
    addFile(MOUNT + '/tools/' + tool.name, toolScript(tool), {
      type: 'exec',
      tool: tool.name,
      description: tool.description
    });
  });

  addFile(MOUNT + '/search', '#!/usr/bin/env bash\n# search the mounted catalog. Reading this file does not scan it.\n', {
    type: 'exec',
    tool: 'search',
    description: 'Search tool, resource, and skill names and descriptions.'
  });

  RESOURCES.forEach(function (res) {
    const parts = res.path.split('/');
    let acc = MOUNT;
    parts.slice(0, -1).forEach(function (part) {
      acc += '/' + part;
      if (!FILES[acc]) addDir(acc);
    });
    addFile(MOUNT + '/' + res.path, res.body, { uri: res.uri, description: res.description });
  });

  addFile(MOUNT + '/skills/field-brief/SKILL.md', SKILL, {
    description: 'How to work the harbor mount without loading every tool schema.'
  });
  addFile(MOUNT + '/skills/field-brief/references/ports.txt', PORTS, {
    description: 'City codes for the forecast card.'
  });
  addFile(MOUNT + '/resources/skill/field-brief/SKILL.md', SKILL, {
    description: 'How to work the harbor mount without loading every tool schema.',
    uri: 'skill://field-brief/SKILL.md'
  });
  addFile(MOUNT + '/resources/skill/field-brief/references/ports.txt', PORTS, {
    description: 'City codes for the forecast card.',
    uri: 'skill://field-brief/references/ports.txt'
  });

  function createSession() {
    return {
      cwd: MOUNT,
      readTokens: 0,
      resultTokens: 0,
      opened: []
    };
  }

  function normalize(cwd, input) {
    let raw = input == null || input === '' ? cwd : String(input);
    if (raw.charAt(0) !== '/') raw = cwd.replace(/\/$/, '') + '/' + raw;
    const parts = [];
    raw.split('/').forEach(function (seg) {
      if (seg === '' || seg === '.') return;
      if (seg === '..') parts.pop();
      else parts.push(seg);
    });
    return '/' + parts.join('/');
  }

  function parentDir(path) {
    if (path === '/') return '/';
    return path.slice(0, path.lastIndexOf('/')) || '/';
  }

  function baseName(path) {
    if (path === '/') return '/';
    return path.slice(path.lastIndexOf('/') + 1);
  }

  function childrenOf(dir) {
    const prefix = dir === '/' ? '/' : dir + '/';
    return Object.keys(FILES).filter(function (path) {
      if (path === dir) return false;
      if (path.indexOf(prefix) !== 0) return false;
      const rest = path.slice(prefix.length);
      return rest.length > 0 && rest.indexOf('/') < 0;
    }).sort(function (a, b) {
      return baseName(a) < baseName(b) ? -1 : baseName(a) > baseName(b) ? 1 : 0;
    });
  }

  function ensureNewline(text) {
    if (!text) return '';
    return text.charAt(text.length - 1) === '\n' ? text : text + '\n';
  }

  function formatEntry(path, long) {
    const node = FILES[path];
    const name = baseName(path) + (node.type === 'dir' ? '/' : node.type === 'exec' ? '*' : '');
    if (!long) return name;
    const mode = node.type === 'dir' ? 'dr-xr-xr-x' : node.type === 'exec' ? '-r-xr-xr-x' : '-r--r--r--';
    const size = String(node.body ? node.body.length : 0);
    return mode + '  ' + size.padStart(5, ' ') + '  ' + name;
  }

  function listDir(path, long) {
    const kids = childrenOf(path);
    if (!kids.length) return '';
    if (!long) return kids.map(function (kid) { return formatEntry(kid, false); }).join('  ') + '\n';
    return kids.map(function (kid) { return formatEntry(kid, true); }).join('\n') + '\n';
  }

  function treeLines(path, prefix, isLast, acc, isRoot) {
    const node = FILES[path];
    const name = path === '/' ? '/' : baseName(path);
    const connector = isRoot ? '' : (isLast ? '└── ' : '├── ');
    acc.push(prefix + connector + name + (node.type === 'dir' && path !== '/' ? '/' : ''));
    if (node.type !== 'dir') return;
    const kids = childrenOf(path);
    kids.forEach(function (kid, index) {
      const last = index === kids.length - 1;
      const nextPrefix = isRoot ? '' : prefix + (isLast ? '    ' : '│   ');
      treeLines(kid, nextPrefix, last, acc, false);
    });
  }

  function renderTree(path) {
    const acc = [];
    treeLines(path, '', true, acc, true);
    return acc.join('\n') + '\n';
  }

  function tokenize(line) {
    const out = [];
    let cur = '';
    let quote = '';
    for (let i = 0; i < line.length; i++) {
      const ch = line.charAt(i);
      if (quote) {
        if (ch === quote) quote = '';
        else cur += ch;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === ' ' || ch === '\t') {
        if (cur) out.push(cur);
        cur = '';
        continue;
      }
      cur += ch;
    }
    if (quote) return { error: 'unbalanced quote' };
    if (cur) out.push(cur);
    return { argv: out };
  }

  function splitPipes(line) {
    const parts = [];
    let cur = '';
    let quote = '';
    for (let i = 0; i < line.length; i++) {
      const ch = line.charAt(i);
      if (quote) {
        cur += ch;
        if (ch === quote) quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        cur += ch;
        continue;
      }
      if (ch === '|') {
        parts.push(cur);
        cur = '';
        continue;
      }
      cur += ch;
    }
    parts.push(cur);
    return parts;
  }

  function parseFilter(argv) {
    const cmd = argv[0];
    if (cmd === 'grep') {
      const flags = { i: false, v: false };
      const rest = [];
      argv.slice(1).forEach(function (arg) {
        if (arg === '-i' || arg === '-v' || arg === '-iv' || arg === '-vi') {
          if (arg.indexOf('i') >= 0) flags.i = true;
          if (arg.indexOf('v') >= 0) flags.v = true;
          return;
        }
        rest.push(arg);
      });
      if (!rest.length) return { error: 'grep: missing pattern' };
      return { name: 'grep', flags: flags, pattern: rest.join(' ') };
    }
    if (cmd === 'head') {
      let n = 10;
      const args = argv.slice(1);
      for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === '-n' && args[i + 1]) {
          n = Number(args[++i]);
          continue;
        }
        const attached = arg.match(/^-n(\d+)$/) || arg.match(/^-(\d+)$/);
        if (attached) n = Number(attached[1]);
      }
      if (!Number.isFinite(n) || n < 0) return { error: 'head: bad count' };
      return { name: 'head', n: n };
    }
    if (cmd === 'wc') {
      if (argv.length > 1 && argv[1] !== '-l') return { error: 'wc: only -l is wired' };
      return { name: 'wc' };
    }
    if (cmd === 'sort') {
      return { name: 'sort', reverse: argv.indexOf('-r') >= 0 };
    }
    if (cmd === 'jq-lite') {
      if (!argv[1]) return { error: 'jq-lite: missing path' };
      return { name: 'jq-lite', path: argv[1] };
    }
    return { error: cmd + ': not a filter. Filters are grep, head, wc -l, sort, jq-lite.' };
  }

  function applyFilter(filter, text) {
    if (filter.name === 'grep') {
      const lines = stripTrailing(text);
      const needle = filter.flags.i ? filter.pattern.toLowerCase() : filter.pattern;
      const kept = lines.filter(function (line) {
        const hay = filter.flags.i ? line.toLowerCase() : line;
        const hit = hay.indexOf(needle) >= 0;
        return filter.flags.v ? !hit : hit;
      });
      return { code: 0, stdout: kept.length ? kept.join('\n') + '\n' : '', stderr: '' };
    }
    if (filter.name === 'head') {
      const lines = stripTrailing(text).slice(0, filter.n);
      return { code: 0, stdout: lines.length ? lines.join('\n') + '\n' : '', stderr: '' };
    }
    if (filter.name === 'wc') {
      const n = text ? stripTrailing(text).length : 0;
      return { code: 0, stdout: String(n) + '\n', stderr: '' };
    }
    if (filter.name === 'sort') {
      const lines = stripTrailing(text);
      lines.sort(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; });
      if (filter.reverse) lines.reverse();
      return { code: 0, stdout: lines.length ? lines.join('\n') + '\n' : '', stderr: '' };
    }
    return jqLite(text, filter.path);
  }

  function stripTrailing(text) {
    if (!text) return [];
    const lines = text.split('\n');
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  function jqLite(text, path) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      return { code: 1, stdout: '', stderr: 'jq-lite: input is not JSON\n' };
    }
    if (!path || path === '.') {
      return { code: 0, stdout: JSON.stringify(data, null, 2) + '\n', stderr: '' };
    }
    if (path.charAt(0) !== '.') return { code: 1, stdout: '', stderr: 'jq-lite: path must start with .\n' };
    const parts = [];
    const re = /\.([A-Za-z_][A-Za-z0-9_]*)|\[(\d*)\]/g;
    let matched = '';
    let m;
    while ((m = re.exec(path))) {
      matched += m[0];
      parts.push(m[1] != null ? m[1] : (m[2] === '' ? '*' : Number(m[2])));
    }
    if (matched !== path) return { code: 1, stdout: '', stderr: 'jq-lite: could not read ' + path + '\n' };
    function walk(val, index) {
      if (index === parts.length) return [val];
      const part = parts[index];
      if (part === '*') {
        if (!Array.isArray(val)) throw new Error('not an array');
        return val.reduce(function (acc, item) { return acc.concat(walk(item, index + 1)); }, []);
      }
      if (val == null || typeof val !== 'object') throw new Error('cannot index ' + path);
      if (!Object.prototype.hasOwnProperty.call(val, part)) throw new Error('missing ' + part);
      return walk(val[part], index + 1);
    }
    try {
      const vals = walk(data, 0);
      const out = vals.map(function (val) { return JSON.stringify(val); }).join('\n');
      return { code: 0, stdout: out ? out + '\n' : '', stderr: '' };
    } catch (err) {
      return { code: 1, stdout: '', stderr: 'jq-lite: ' + err.message + '\n' };
    }
  }

  function resolveCommand(session, name) {
    if (name.indexOf('/') >= 0) return normalize(session.cwd, name);
    const pathEnv = [MOUNT + '/tools', MOUNT];
    for (let i = 0; i < pathEnv.length; i++) {
      const candidate = pathEnv[i] + '/' + name;
      if (FILES[candidate] && FILES[candidate].type === 'exec') return candidate;
    }
    return '';
  }

  function parseToolArgs(argv) {
    const opts = { help: false, pretty: false, json: false, kv: {}, bad: '' };
    for (let i = 0; i < argv.length; i++) {
      const arg = argv[i];
      if (arg === '--') continue;
      if (arg === '--help') { opts.help = true; continue; }
      if (arg === '--pretty') { opts.pretty = true; continue; }
      if (arg === '--json') { opts.json = true; continue; }
      const eq = arg.match(/^--([A-Za-z0-9_-]+)=(.*)$/);
      if (eq) { opts.kv[eq[1]] = eq[2]; continue; }
      const flag = arg.match(/^--([A-Za-z0-9_-]+)$/);
      if (flag) {
        const next = argv[i + 1];
        if (next != null && next.indexOf('--') !== 0) {
          opts.kv[flag[1]] = argv[++i];
        } else opts.kv[flag[1]] = 'true';
        continue;
      }
      opts.bad = arg;
      break;
    }
    return opts;
  }

  function coerce(prop, raw) {
    if (!prop) return { error: 'unknown option' };
    if (prop.type === 'integer') {
      if (!/^-?\d+$/.test(String(raw))) return { error: 'expected an integer' };
      return { value: Number(raw) };
    }
    if (prop.type === 'boolean') {
      if (raw === 'true') return { value: true };
      if (raw === 'false') return { value: false };
      return { error: 'expected true or false' };
    }
    if (prop.enum && prop.enum.indexOf(String(raw)) < 0 && prop.enum.indexOf(String(raw).toLowerCase()) < 0) {
      return { error: 'expected one of ' + prop.enum.join(', ') };
    }
    if (prop.enum && prop.enum.indexOf(String(raw)) < 0) return { value: String(raw).toLowerCase() };
    return { value: String(raw) };
  }

  function callTool(tool, opts) {
    if (opts.bad) return { code: 1, stdout: '', stderr: tool.name + ': unexpected ' + opts.bad + '\n' };
    const props = tool.inputSchema.properties || {};
    const args = {};
    const keys = Object.keys(opts.kv);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (!props[key]) return { code: 1, stdout: '', stderr: tool.name + ': unknown option --' + key + '\n' };
      const coerced = coerce(props[key], opts.kv[key]);
      if (coerced.error) return { code: 1, stdout: '', stderr: tool.name + ': --' + key + ' ' + coerced.error + '\n' };
      args[key] = coerced.value;
    }
    const required = tool.inputSchema.required || [];
    for (let r = 0; r < required.length; r++) {
      if (!Object.prototype.hasOwnProperty.call(args, required[r])) {
        return { code: 1, stdout: '', stderr: tool.name + ': missing --' + required[r] + '\n' };
      }
    }
    const result = runTool(tool.name, args);
    if (result.error) return { code: 1, stdout: '', stderr: tool.name + ': ' + result.error + '\n' };
    if (opts.pretty || opts.json) {
      const json = opts.pretty ? JSON.stringify(result.json, null, 2) : JSON.stringify(result.json);
      return { code: 0, stdout: json + '\n', stderr: '' };
    }
    return { code: 0, stdout: ensureNewline(result.text), stderr: '' };
  }

  function runTool(name, args) {
    if (name === 'get_forecast') {
      const city = String(args.city || '').toLowerCase();
      const row = FORECASTS[city];
      if (!row) return { error: 'unknown city ' + args.city };
      const text = row.city + '  ' + row.tempC + '°C  wind ' + row.wind.kmh + ' km/h ' + row.wind.dir + '  tide ' + row.tide + '  advisory: ' + row.advisory;
      return { text: text, json: row };
    }
    if (name === 'list_notes') {
      let rows = NOTES.slice();
      if (args.tag) rows = rows.filter(function (note) { return note.tag === args.tag; });
      const text = rows.map(function (note) { return note.id + '  ' + note.tag + '  ' + note.title; }).join('\n');
      return { text: text, json: { notes: rows } };
    }
    if (name === 'read_note') {
      const body = NOTE_BODIES[args.id];
      if (!body) return { error: 'no note ' + args.id };
      return { text: body.replace(/\n$/, ''), json: { id: args.id, text: body } };
    }
    if (name === 'search_issues') {
      let rows = ISSUES.slice();
      if (args.label) rows = rows.filter(function (row) { return row.label === args.label; });
      if (args.state) rows = rows.filter(function (row) { return row.state === args.state; });
      const text = rows.map(function (row) {
        return '#' + row.id + '  ' + row.state + '  ' + row.label + '  ' + row.title;
      }).join('\n');
      return { text: text, json: { issues: rows } };
    }
    if (name === 'get_issue') {
      const body = ISSUE_BODIES[args.id];
      if (!body) return { error: 'no issue ' + args.id };
      return { text: body.replace(/\n$/, ''), json: { id: args.id, text: body } };
    }
    return { error: 'unknown tool' };
  }

  function searchCatalog(argv) {
    const flags = { tools: false, resources: false, skills: false };
    const words = [];
    argv.forEach(function (arg) {
      if (arg === '--tools') flags.tools = true;
      else if (arg === '--resources') flags.resources = true;
      else if (arg === '--skills') flags.skills = true;
      else if (arg.indexOf('--') === 0) words.push('\0');
      else words.push(arg);
    });
    if (words.indexOf('\0') >= 0) return { code: 1, stdout: '', stderr: 'search: unknown flag\n' };
    const query = words.join(' ').trim().toLowerCase();
    if (!query) return { code: 1, stdout: '', stderr: 'search: missing query\n' };
    const any = flags.tools || flags.resources || flags.skills;
    const want = {
      tools: any ? flags.tools : true,
      resources: any ? flags.resources : true,
      skills: any ? flags.skills : true
    };
    const hits = [];
    Object.keys(FILES).forEach(function (path) {
      const node = FILES[path];
      if (node.type === 'dir') return;
      const rel = path.replace(MOUNT + '/', '');
      let kind = '';
      if (rel.indexOf('tools/') === 0) kind = 'tools';
      else if (rel.indexOf('skills/') === 0) kind = 'skills';
      else if (rel.indexOf('resources/') === 0) kind = 'resources';
      else return;
      if (!want[kind]) return;
      const hay = (rel + ' ' + (node.description || '') + ' ' + (node.uri || '')).toLowerCase();
      if (hay.indexOf(query) >= 0) hits.push(rel);
    });
    hits.sort();
    return { code: 0, stdout: hits.length ? hits.join('\n') + '\n' : '', stderr: '' };
  }

  function runCommand(session, argv) {
    const cmd = argv[0];
    if (cmd === 'pwd') return { code: 0, stdout: session.cwd + '\n', stderr: '', kind: 'none', paths: [] };
    if (cmd === 'help') {
      return {
        code: 0,
        stdout: 'ls [-l] [path]    cd [path]    pwd    cat file    tree [path]\nsearch query    tool --help    tool --name value\nPipes: grep, head, wc -l, sort, jq-lite\n',
        stderr: '',
        kind: 'none',
        paths: []
      };
    }
    if (cmd === 'cd') {
      const dest = normalize(session.cwd, argv[1] || MOUNT);
      const node = FILES[dest];
      if (!node) return { code: 1, stdout: '', stderr: 'cd: ' + dest + ': no such directory\n', kind: 'none', paths: [] };
      if (node.type !== 'dir') return { code: 1, stdout: '', stderr: 'cd: ' + dest + ': not a directory\n', kind: 'none', paths: [] };
      session.cwd = dest;
      return { code: 0, stdout: '', stderr: '', kind: 'none', paths: [] };
    }
    if (cmd === 'ls') {
      let long = false;
      const paths = [];
      argv.slice(1).forEach(function (arg) {
        if (arg === '-l') long = true;
        else if (arg === '-F') return;
        else if (arg.charAt(0) === '-') paths.push(arg);
        else paths.push(arg);
      });
      const targets = paths.length ? paths : ['.'];
      let stdout = '';
      for (let i = 0; i < targets.length; i++) {
        if (targets[i].charAt(0) === '-') return { code: 1, stdout: '', stderr: 'ls: unknown flag ' + targets[i] + '\n', kind: 'none', paths: [] };
        const path = normalize(session.cwd, targets[i]);
        const node = FILES[path];
        if (!node) return { code: 1, stdout: '', stderr: 'ls: ' + path + ': no such path\n', kind: 'none', paths: [] };
        stdout += node.type === 'dir' ? listDir(path, long) : formatEntry(path, long) + '\n';
      }
      return { code: 0, stdout: stdout, stderr: '', kind: 'read', paths: [] };
    }
    if (cmd === 'tree') {
      const path = normalize(session.cwd, argv[1] || '.');
      if (!FILES[path]) return { code: 1, stdout: '', stderr: 'tree: ' + path + ': no such path\n', kind: 'none', paths: [] };
      return { code: 0, stdout: renderTree(path), stderr: '', kind: 'read', paths: [] };
    }
    if (cmd === 'cat') {
      if (argv.length < 2) return { code: 1, stdout: '', stderr: 'cat: missing file\n', kind: 'none', paths: [] };
      let stdout = '';
      const opened = [];
      for (let i = 1; i < argv.length; i++) {
        const path = normalize(session.cwd, argv[i]);
        const node = FILES[path];
        if (!node) return { code: 1, stdout: '', stderr: 'cat: ' + path + ': no such file\n', kind: 'none', paths: [] };
        if (node.type === 'dir') return { code: 1, stdout: '', stderr: 'cat: ' + path + ': is a directory\n', kind: 'none', paths: [] };
        stdout += ensureNewline(node.body);
        opened.push(path);
      }
      return { code: 0, stdout: stdout, stderr: '', kind: 'read', paths: opened };
    }
    const resolved = resolveCommand(session, cmd);
    if (!resolved) return { code: 127, stdout: '', stderr: cmd + ': command not found\n', kind: 'none', paths: [] };
    const node = FILES[resolved];
    if (node.tool === 'search') {
      const found = searchCatalog(argv.slice(1));
      found.kind = found.code === 0 ? 'read' : 'none';
      found.paths = [];
      return found;
    }
    const tool = TOOLS.filter(function (item) { return item.name === node.tool; })[0];
    const opts = parseToolArgs(argv.slice(1));
    if (opts.help) {
      return { code: 0, stdout: helpText(tool), stderr: '', kind: 'read', paths: [resolved] };
    }
    const called = callTool(tool, opts);
    called.kind = called.code === 0 ? 'result' : 'none';
    called.paths = [];
    return called;
  }

  function account(session, result) {
    if (!result || result.code !== 0) return;
    const n = tokens(result.stdout);
    if (result.kind === 'read') session.readTokens += n;
    if (result.kind === 'result') session.resultTokens += n;
    (result.paths || []).forEach(function (path) {
      if (session.opened.indexOf(path) < 0) session.opened.push(path);
    });
  }

  function runLine(session, line) {
    const raw = String(line || '');
    const trimmed = raw.trim();
    if (!trimmed) return { code: 0, stdout: '', stderr: '', kind: 'none', paths: [] };
    if (trimmed === 'clear') return { code: 0, stdout: '', stderr: '', kind: 'clear', paths: [] };
    const stages = splitPipes(trimmed);
    const first = tokenize(stages[0].trim());
    if (first.error) return { code: 1, stdout: '', stderr: first.error + '\n', kind: 'none', paths: [] };
    if (!first.argv.length) return { code: 0, stdout: '', stderr: '', kind: 'none', paths: [] };
    let result = runCommand(session, first.argv);
    if (result.code !== 0) return result;
    for (let i = 1; i < stages.length; i++) {
      const parsed = tokenize(stages[i].trim());
      if (parsed.error) return { code: 1, stdout: '', stderr: parsed.error + '\n', kind: 'none', paths: [] };
      if (!parsed.argv.length) return { code: 1, stdout: '', stderr: 'empty pipe\n', kind: 'none', paths: [] };
      const filter = parseFilter(parsed.argv);
      if (filter.error) return { code: 1, stdout: '', stderr: filter.error + '\n', kind: 'none', paths: [] };
      const filtered = applyFilter(filter, result.stdout);
      if (filtered.code !== 0) return filtered;
      result = {
        code: 0,
        stdout: filtered.stdout,
        stderr: '',
        kind: result.kind,
        paths: result.paths
      };
    }
    account(session, result);
    return result;
  }

  function complete(session, line) {
    const trimmed = String(line || '');
    const lead = trimmed.match(/^(.*\s)?(\S*)$/);
    const prefix = lead && lead[1] ? lead[1] : '';
    const token = lead && lead[2] ? lead[2] : '';
    if (!token) return { line: trimmed, matches: [] };
    const dirPart = token.indexOf('/') >= 0 ? token.slice(0, token.lastIndexOf('/') + 1) : '';
    const base = token.slice(dirPart.length);
    const dir = normalize(session.cwd, dirPart || '.');
    if (!FILES[dir] || FILES[dir].type !== 'dir') return { line: trimmed, matches: [] };
    const matches = childrenOf(dir).map(baseName).filter(function (name) {
      return name.indexOf(base) === 0;
    });
    if (matches.length === 1) {
      const full = dirPart + matches[0];
      const path = normalize(session.cwd, full);
      const slash = FILES[path] && FILES[path].type === 'dir' ? '/' : '';
      return { line: prefix + full + slash, matches: matches };
    }
    return { line: trimmed, matches: matches };
  }

  const EXAMPLES = [
    {
      id: 'discover',
      label: 'Discover the mount',
      blurb: 'List the root and the tools, then read the skill. The schemas stay on disk.',
      lines: [
        'ls /mnt/harbor',
        'ls /mnt/harbor/tools',
        'cat /mnt/harbor/skills/field-brief/SKILL.md'
      ]
    },
    {
      id: 'manual',
      label: 'One manual, then a call',
      blurb: 'Read get_forecast’s manual and run it. The other four schemas are still unread.',
      lines: [
        '/mnt/harbor/tools/get_forecast --help',
        '/mnt/harbor/tools/get_forecast --city lisbon'
      ]
    },
    {
      id: 'pipe',
      label: 'Pipe a listing',
      blurb: 'Run search_issues and keep two berth lines. grep and head are local.',
      lines: [
        '/mnt/harbor/tools/search_issues --label crane --state open | grep berth | head -n 2'
      ]
    },
    {
      id: 'jq',
      label: 'Compose with jq-lite',
      blurb: 'Ask for pretty JSON and take one field. Same call the manual described.',
      lines: [
        '/mnt/harbor/tools/get_forecast --city porto --pretty | jq-lite .wind.dir'
      ]
    }
  ];

  return {
    MOUNT: MOUNT,
    TOOLS: TOOLS,
    FILES: FILES,
    EXAMPLES: EXAMPLES,
    tokens: tokens,
    schemaBlock: schemaBlock,
    upfrontText: upfrontText,
    upfrontTokens: upfrontTokens,
    helpText: helpText,
    createSession: createSession,
    normalize: normalize,
    runLine: runLine,
    complete: complete,
    childrenOf: childrenOf
  };
});
