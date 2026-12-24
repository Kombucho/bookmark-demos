(function () {
  if (typeof document === 'undefined') return;
  const M = window.RlmMemory;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let state = M.createState({
    mode: 'vanilla',
    strategy: 'topic',
    scenario: 'style',
    batchSize: 4,
    staging: true,
  });
  let timer = null;

  const grid = document.getElementById('log-grid');
  const lanesEl = document.getElementById('lanes');

  function pressed(selector, attr, value) {
    document.querySelectorAll(selector).forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute(attr) === value ? 'true' : 'false');
    });
  }

  function stopRun() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function rebuild(patch) {
    stopRun();
    state = M.setConfig(state, patch);
    render();
  }

  function taskText(cfg) {
    if (cfg.scenario === 'contrast') {
      return 'Toy log modeled on apex-brightpath-seat-surplus. Compute Brightpath seat surplus. Hidden rule: round 10.5 half to even, so the printed surplus is 10. Rejected sessions printed 11.';
    }
    return 'Toy log modeled on cattrs-compositional-changelog. Implement nacre.compose as a public API. Hidden convention, buried in a harbor-cli wrap-up: include a minimal runnable example and a changelog entry.';
  }

  function renderGrid(pic) {
    const scan = {};
    const hits = {};
    if (pic.current) {
      (pic.current.scanIds || []).forEach(function (id) { scan[id] = true; });
      (pic.current.hitIds || []).forEach(function (id) { hits[id] = true; });
    }
    grid.innerHTML = pic.events.map(function (row) {
      const cls = ['cell'];
      if (scan[row.id]) cls.push('scan');
      if (hits[row.id]) cls.push('hit');
      if (row.relevant) cls.push('needle');
      if (pic.selected === row.id) cls.push('picked');
      return '<button type="button" class="' + cls.join(' ') + '" data-id="' + row.id +
        '" role="listitem"><small>' + row.session_id + '</small>' + row.step + '</button>';
    }).join('');
  }

  function renderInspect(pic) {
    const body = document.getElementById('inspect-body');
    if (!pic.selected) {
      body.innerHTML = 'Click a cell. Each row is <code>(session_id, step, role, text)</code>.';
      return;
    }
    const row = pic.events.find(function (e) { return e.id === pic.selected; });
    if (!row) {
      body.textContent = 'That event is gone.';
      return;
    }
    body.innerHTML = '<code>' + row.session_id + '</code> step ' + row.step +
      ' · ' + row.role + (row.verdict ? ' · ' + row.verdict : '') +
      '<br>' + row.text;
  }

  function renderLanes(pic) {
    const lanes = pic.current && pic.current.lanes ? pic.current.lanes : [];
    if (!lanes.length) {
      lanesEl.innerHTML = '<p class="fine">No sub-calls on this step. Vanilla tools return rows. Topic-only RLM still skips the map-reduce.</p>';
      return;
    }
    lanesEl.innerHTML = lanes.map(function (lane) {
      const result = lane.result ? JSON.stringify(lane.result) : 'waiting';
      return '<article class="lane ' + lane.status + '"><b>infer.run · lane ' + (lane.id + 1) +
        '</b><p>' + lane.prompt + '</p><p>' + result + '</p></article>';
    }).join('');
  }

  function render() {
    const pic = M.picture(state);
    const cfg = pic.cfg;
    pressed('[data-mode]', 'data-mode', cfg.mode);
    pressed('[data-strategy]', 'data-strategy', cfg.strategy);
    pressed('[data-scenario]', 'data-scenario', cfg.scenario);
    document.getElementById('staging').checked = cfg.staging;
    document.getElementById('batch').value = String(cfg.batchSize);
    document.getElementById('batch-out').textContent = String(cfg.batchSize);
    document.getElementById('task-line').textContent = taskText(cfg);

    const stepNo = pic.index + 1;
    const total = pic.steps.length;
    document.getElementById('run-status').textContent = pic.current
      ? ('Step ' + stepNo + ' of ' + total + '. ' + pic.current.title + '. ' + pic.current.detail)
      : 'Idle. Step or Run to scan the toy log.';

    renderGrid(pic);
    renderInspect(pic);
    document.getElementById('state-buf').textContent = JSON.stringify(
      pic.current && pic.current.state ? pic.current.state : {},
      null,
      2
    );
    renderLanes(pic);

    const root = pic.root;
    const cap = root.cap;
    document.getElementById('root-label').textContent = root.tokens + ' / ' + cap;
    document.getElementById('bar-rel').style.width = Math.min(100, (root.relevant / cap) * 100) + '%';
    document.getElementById('bar-red').style.width = Math.min(100, (root.redundant / cap) * 100) + '%';
    document.getElementById('overflow-note').textContent = root.overflow
      ? 'The root window overflowed. Later rows never entered context.'
      : 'Window holds ' + root.relevant + ' task-relevant tokens and ' + root.redundant + ' redundant tokens.';
    document.getElementById('m-root').textContent = String(root.tokens);
    document.getElementById('m-rel').textContent = String(root.relevant);
    document.getElementById('m-red').textContent = String(root.redundant);
    document.getElementById('m-ver').textContent = pic.verifier == null ? '—' : String(pic.verifier);

    const checks = pic.current && pic.current.checks ? pic.current.checks : [];
    document.getElementById('checks').innerHTML = checks.map(function (c) {
      return '<li class="' + (c.pass ? 'pass' : 'fail') + '">' + (c.pass ? 'pass' : 'fail') + ' · ' + c.name + '</li>';
    }).join('');
    document.getElementById('extract-note').textContent = pic.current && pic.current.printed != null
      ? 'Printed seat surplus: ' + pic.current.printed + '.'
      : (pic.extracted ? 'Extracted rules are in the JSON panel.' : 'Verifier stays blank until the last step.');

    document.getElementById('program').textContent = pic.program;
    document.getElementById('extracted').textContent = JSON.stringify(pic.extracted, null, 2);
    document.getElementById('trace').innerHTML = pic.steps.slice(0, Math.max(0, pic.index + 1)).map(function (s, i) {
      return '<li>' + (i + 1) + '. ' + s.logLine + '</li>';
    }).join('');
  }

  document.querySelectorAll('[data-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      rebuild({ mode: btn.getAttribute('data-mode') });
    });
  });
  document.querySelectorAll('[data-strategy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const strategy = btn.getAttribute('data-strategy');
      const patch = { strategy: strategy };
      if (strategy === 'style') patch.scenario = 'style';
      if (strategy === 'contrast') patch.scenario = 'contrast';
      rebuild(patch);
    });
  });
  document.querySelectorAll('[data-scenario]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const scenario = btn.getAttribute('data-scenario');
      const patch = { scenario: scenario };
      if (state.cfg.strategy === 'style' && scenario !== 'style') patch.strategy = 'topic';
      if (state.cfg.strategy === 'contrast' && scenario !== 'contrast') patch.strategy = 'topic';
      rebuild(patch);
    });
  });
  document.getElementById('staging').addEventListener('change', function (ev) {
    rebuild({ staging: ev.target.checked });
  });
  document.getElementById('batch').addEventListener('input', function (ev) {
    rebuild({ batchSize: Number(ev.target.value) });
  });
  document.getElementById('step').addEventListener('click', function () {
    stopRun();
    M.step(state);
    render();
  });
  document.getElementById('run').addEventListener('click', function () {
    stopRun();
    function tick() {
      if (M.picture(state).done) {
        timer = null;
        render();
        return;
      }
      M.step(state);
      render();
      timer = setTimeout(tick, reduce ? 0 : 280);
    }
    tick();
  });
  document.getElementById('reset').addEventListener('click', function () {
    rebuild({});
  });
  grid.addEventListener('click', function (ev) {
    const btn = ev.target.closest('[data-id]');
    if (!btn) return;
    M.inspect(state, btn.getAttribute('data-id'));
    render();
  });

  render();
})();
