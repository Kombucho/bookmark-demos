(function () {
  const fs = window.Mcpfs;
  const screen = document.getElementById('screen');
  const form = document.getElementById('form');
  const line = document.getElementById('line');
  const prompt = document.getElementById('prompt');
  const blurb = document.getElementById('example-blurb');
  const examples = document.getElementById('examples');
  const upfrontEl = document.getElementById('upfront');
  const readEl = document.getElementById('read');
  const readSub = document.getElementById('read-sub');
  const barUp = document.getElementById('bar-up');
  const barRead = document.getElementById('bar-read');
  const compare = document.getElementById('compare');
  const opened = document.getElementById('opened');
  const results = document.getElementById('results');
  const termState = document.getElementById('term-state');

  let session = fs.createSession();
  let history = [];
  let cursor = 0;
  let playToken = 0;
  const upfront = fs.upfrontTokens();

  function promptText() {
    return 'agent@harbor:' + session.cwd + '$';
  }

  function paintPrompt() {
    prompt.textContent = promptText();
  }

  function scrollEnd() {
    screen.scrollTop = screen.scrollHeight;
  }

  function addBlock(cwd, command, result) {
    const block = document.createElement('div');
    block.className = 'block';
    const cmd = document.createElement('p');
    cmd.className = 'cmd';
    const ps = document.createElement('span');
    ps.className = 'ps';
    ps.textContent = 'agent@harbor:' + cwd + '$ ';
    cmd.appendChild(ps);
    cmd.appendChild(document.createTextNode(command));
    block.appendChild(cmd);
    if (result && result.stdout) {
      const pre = document.createElement('pre');
      pre.className = 'out';
      pre.textContent = result.stdout.replace(/\n$/, '');
      block.appendChild(pre);
    }
    if (result && result.stderr) {
      const pre = document.createElement('pre');
      pre.className = 'err';
      pre.textContent = result.stderr.replace(/\n$/, '');
      block.appendChild(pre);
    }
    screen.appendChild(block);
    scrollEnd();
  }

  function renderMeter() {
    upfrontEl.textContent = String(upfront);
    readEl.textContent = String(session.readTokens);
    const ratio = upfront ? Math.min(100, Math.round((session.readTokens / upfront) * 100)) : 0;
    barUp.style.width = '100%';
    barRead.style.width = session.readTokens ? Math.max(ratio, 2) + '%' : '0%';
    readSub.textContent = session.opened.length
      ? session.opened.length + (session.opened.length === 1 ? ' file opened' : ' files opened')
      : (session.readTokens ? 'names only, no file body' : 'nothing read yet');
    const saved = Math.max(0, upfront - session.readTokens);
    if (!session.readTokens && session.resultTokens) {
      compare.textContent = 'The call returned ' + session.resultTokens + ' tokens of tool output. No schema has been read. The five definitions would still cost ' + upfront + '.';
    } else if (session.readTokens) {
      compare.textContent = 'This session has read ' + session.readTokens + ' tokens of the catalog. The unread schemas are still ' + saved + ' tokens.';
    } else {
      compare.textContent = 'Nothing from the catalog is in context yet. The five schemas would already cost ' + upfront + ' tokens.';
    }
    opened.replaceChildren();
    if (!session.opened.length) {
      const li = document.createElement('li');
      li.textContent = 'No file opened yet.';
      opened.appendChild(li);
    } else {
      session.opened.forEach(function (path) {
        const li = document.createElement('li');
        li.textContent = path;
        opened.appendChild(li);
      });
    }
    results.textContent = String(session.resultTokens);
  }

  function run(command) {
    const cwd = session.cwd;
    const result = fs.runLine(session, command);
    if (result.kind === 'clear') {
      screen.replaceChildren();
      paintPrompt();
      renderMeter();
      return result;
    }
    addBlock(cwd, command, result);
    paintPrompt();
    renderMeter();
    termState.textContent = result.code === 0 ? 'ok' : 'exit ' + result.code;
    return result;
  }

  function reset() {
    playToken += 1;
    session = fs.createSession();
    screen.replaceChildren();
    paintPrompt();
    renderMeter();
    termState.textContent = 'stdin';
    blurb.textContent = 'Each session clears the terminal and runs the commands for real.';
    examples.querySelectorAll('button').forEach(function (button) {
      button.setAttribute('aria-pressed', 'false');
    });
  }

  function play(example, button) {
    const token = ++playToken;
    session = fs.createSession();
    screen.replaceChildren();
    paintPrompt();
    renderMeter();
    examples.querySelectorAll('button').forEach(function (other) {
      other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
    });
    blurb.textContent = example.blurb;
    termState.textContent = 'running';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let index = 0;
    function step() {
      if (token !== playToken) return;
      if (index >= example.lines.length) {
        termState.textContent = 'ok';
        line.focus();
        return;
      }
      run(example.lines[index]);
      index += 1;
      if (reduce) step();
      else window.setTimeout(step, 460);
    }
    step();
  }

  fs.EXAMPLES.forEach(function (example) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = example.label;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', function () { play(example, button); });
    examples.appendChild(button);
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    const command = line.value;
    if (!command.trim()) return;
    playToken += 1;
    examples.querySelectorAll('button').forEach(function (button) {
      button.setAttribute('aria-pressed', 'false');
    });
    history.push(command);
    cursor = history.length;
    line.value = '';
    run(command);
  });

  line.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!history.length) return;
      cursor = Math.max(0, cursor - 1);
      line.value = history[cursor] || '';
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!history.length) return;
      cursor = Math.min(history.length, cursor + 1);
      line.value = cursor === history.length ? '' : history[cursor];
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const next = fs.complete(session, line.value);
      if (next.matches.length === 1) line.value = next.line;
      else if (next.matches.length > 1) {
        addBlock(session.cwd, line.value, { stdout: next.matches.join('  ') + '\n', stderr: '' });
      }
    }
  });

  document.querySelector('.term').addEventListener('click', function (event) {
    if (event.target === line) return;
    line.focus();
  });

  document.getElementById('reset').addEventListener('click', reset);

  const note = document.createElement('div');
  note.className = 'block';
  const pre = document.createElement('pre');
  pre.className = 'out';
  pre.textContent = 'harbor is mounted at /mnt/harbor.\nls, cat, and the buttons above read the catalog.\nTool names are already on PATH.';
  note.appendChild(pre);
  screen.appendChild(note);
  paintPrompt();
  renderMeter();
  line.focus();
})();
