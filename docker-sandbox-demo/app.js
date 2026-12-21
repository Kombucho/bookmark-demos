(function () {
  if (typeof document === 'undefined') return;
  const D = window.DockerSandbox;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    agent: 'Claude Code',
    mode: 'local',
    model: 'GLM 5.3 Flash',
    lidClosed: false,
    unsandboxed: false,
    autoTopUp: false,
    scene: 'overnight',
    extra: 3,
    plan: 'local',
    spend: 0.06,
    step: 0,
    running: false,
  };

  let timer = null;
  const trace = document.getElementById('trace');

  function opts() {
    return {
      agent: state.agent,
      mode: state.mode,
      model: state.model,
      lidClosed: state.lidClosed,
      unsandboxed: state.unsandboxed,
      extra: state.extra,
    };
  }

  function steps() {
    return D.scenario(state.scene, opts());
  }

  function money(n) {
    return '$' + n.toFixed(2);
  }

  function stop() {
    state.running = false;
    if (timer) clearTimeout(timer);
    timer = null;
    document.getElementById('run').setAttribute('aria-pressed', 'false');
    document.getElementById('run').textContent = 'Run';
  }

  function paintSetup() {
    document.querySelectorAll('[data-agent]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.agent === state.agent ? 'true' : 'false');
    });
    document.querySelectorAll('[data-mode]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.mode === state.mode ? 'true' : 'false');
    });
    document.querySelectorAll('[data-scene]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.scene === state.scene ? 'true' : 'false');
    });
    document.querySelectorAll('[data-plan]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.plan === state.plan ? 'true' : 'false');
    });
    document.getElementById('agent-name').textContent = state.agent;
    document.getElementById('model-name').textContent = state.model === 'BYOK' ? 'BYOK frontier model' : state.model;
    document.getElementById('place-note').textContent = state.mode === 'cloud'
      ? 'Cloud 24/7. Keeps running if the lid closes. Compute meters on the plan.'
      : 'Local microVM. Free compute. Sleeps with the lid.';
    document.getElementById('iso-badge').textContent = state.unsandboxed
      ? 'Unsandboxed. Host secrets are reachable.'
      : 'Isolated from host secrets';
    document.getElementById('host-note').textContent = state.unsandboxed
      ? 'The wall is down. A bad README can read these.'
      : 'The wall keeps these off the agent.';
    document.getElementById('wall').classList.toggle('open', state.unsandboxed);
    document.getElementById('wall').querySelector('span').textContent = state.unsandboxed ? 'wall down' : 'microVM wall';
    const byok = state.model === 'BYOK';
    document.getElementById('key-badge').hidden = byok;
    document.getElementById('retain-badge').hidden = byok;
    document.getElementById('byok-warn').hidden = !byok;
    document.getElementById('extra-wrap').hidden = state.scene !== 'swarm';
    document.getElementById('spend-wrap').hidden = state.plan !== 'sbxplus';
    document.getElementById('extra-out').textContent = String(state.extra);
  }

  function paintZones(current) {
    document.querySelectorAll('.zone').forEach(function (zone) {
      zone.classList.remove('hot', 'leak');
    });
    if (!current) return;
    const zone = document.querySelector('.zone[data-zone="' + (current.zone === 'wall' ? 'sandbox' : current.zone) + '"]');
    if (zone) zone.classList.add(current.leak ? 'leak' : 'hot');
    if (current.zone === 'wall') document.querySelector('.zone.host').classList.add('hot');
  }

  function paintTrace() {
    const list = steps();
    trace.replaceChildren();
    list.slice(0, state.step).forEach(function (item) {
      const li = document.createElement('li');
      li.textContent = item.text;
      if (item.blocked) li.className = 'blocked';
      if (item.leak) li.className = 'leak';
      if (item.pause) li.className = 'pause';
      trace.appendChild(li);
    });
    const current = state.step ? list[state.step - 1] : null;
    paintZones(current);
    document.getElementById('scene-status').textContent = state.step
      ? 'Step ' + state.step + ' of ' + list.length
      : 'Ready. ' + list.length + ' steps.';
  }

  function paintMeter() {
    const hours = state.scene === 'overnight' ? 8 : 1;
    const extra = state.scene === 'swarm' ? state.extra : 0;
    const mode = state.plan === 'local' ? 'local' : 'cloud';
    const plan = state.plan === 'sbxplus' ? 'sbxplus' : 'flex';
    const m = D.meter({
      plan: plan,
      mode: mode,
      extra: extra,
      hours: hours,
      model: state.model,
      autoTopUp: state.autoTopUp,
      inputTokens: 0,
      outputTokens: 0,
    });
    m.tokens = state.spend;
    m.inference = D.inferenceBill(plan, state.spend, state.autoTopUp);
    document.getElementById('m-plan').textContent = state.plan === 'local' ? 'Local' : state.plan === 'flex' ? 'sbx flex' : 'sbx+';
    document.getElementById('m-compute').textContent = money(m.compute);
    document.getElementById('m-infer').textContent = m.inference.paused ? 'paused' : money(state.spend);
    document.getElementById('spend-out').textContent = money(state.spend);
    document.getElementById('m-month').textContent = state.plan === 'sbxplus' ? '$20' : '—';
    const used = state.plan === 'sbxplus' ? Math.min(1, m.tokens / D.POST.inferenceCredit) : 0;
    document.getElementById('credit-bar').style.width = (used * 100).toFixed(1) + '%';
    if (state.plan === 'local') {
      document.getElementById('credit-note').textContent = 'Local microVMs are free. Inference still has a simulated token cost if you route a model.';
    } else if (state.plan === 'flex') {
      document.getElementById('credit-note').textContent = 'sbx flex: $0.07/vCPU-hr after the $50 start credit, plus per-token inference. Simulated tokens for this job: ' + money(m.tokens) + '.';
    } else if (m.inference.paused) {
      document.getElementById('credit-note').textContent = 'sbx+ inference credit is spent. Inference pauses until the monthly reset, unless auto top-up is on.';
    } else if (m.inference.topped) {
      document.getElementById('credit-note').textContent = 'sbx+ credit is spent. Auto top-up is on, so inference keeps going past $30.';
    } else {
      document.getElementById('credit-note').textContent = 'sbx+ $30 inference bar. Simulated spend ' + money(state.spend) + ' of $30. Extra sandboxes still meter at $0.07/vCPU-hr.';
    }
  }

  function paint() {
    paintSetup();
    paintTrace();
    paintMeter();
  }

  function resetScene() {
    stop();
    state.step = 0;
    paint();
  }

  document.querySelectorAll('[data-agent]').forEach(function (btn) {
    btn.addEventListener('click', function () { state.agent = btn.dataset.agent; resetScene(); });
  });
  document.querySelectorAll('[data-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.mode = btn.dataset.mode;
      if (state.mode === 'local') state.plan = 'local';
      else if (state.plan === 'local') state.plan = 'flex';
      resetScene();
    });
  });
  document.querySelectorAll('[data-scene]').forEach(function (btn) {
    btn.addEventListener('click', function () { state.scene = btn.dataset.scene; resetScene(); });
  });
  document.querySelectorAll('[data-plan]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.plan = btn.dataset.plan;
      if (state.plan === 'local') state.mode = 'local';
      else state.mode = 'cloud';
      resetScene();
    });
  });

  document.getElementById('model').addEventListener('change', function (ev) {
    state.model = ev.target.value;
    paint();
  });
  document.getElementById('lid').addEventListener('change', function (ev) {
    state.lidClosed = ev.target.checked;
    resetScene();
  });
  document.getElementById('unsandboxed').addEventListener('change', function (ev) {
    state.unsandboxed = ev.target.checked;
    resetScene();
  });
  document.getElementById('topup').addEventListener('change', function (ev) {
    state.autoTopUp = ev.target.checked;
    paintMeter();
  });
  document.getElementById('spend').addEventListener('input', function (ev) {
    state.spend = Number(ev.target.value);
    paintMeter();
  });
  document.getElementById('extra').addEventListener('input', function (ev) {
    state.extra = Number(ev.target.value);
    resetScene();
  });

  document.getElementById('step').addEventListener('click', function () {
    const list = steps();
    if (state.step < list.length) state.step += 1;
    paintTrace();
  });

  document.getElementById('run').addEventListener('click', function () {
    if (state.running) { stop(); return; }
    state.running = true;
    document.getElementById('run').setAttribute('aria-pressed', 'true');
    document.getElementById('run').textContent = 'Pause';
    function tick() {
      const list = steps();
      if (!state.running) return;
      if (state.step >= list.length) { stop(); paintTrace(); return; }
      state.step += 1;
      paintTrace();
      timer = setTimeout(tick, reduce ? 0 : 420);
    }
    tick();
  });

  document.getElementById('reset').addEventListener('click', resetScene);

  document.addEventListener('keydown', function (ev) {
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT')) return;
    if (ev.key === 's' || ev.key === 'S') document.getElementById('step').click();
    if (ev.key === 'r' || ev.key === 'R') document.getElementById('run').click();
  });

  paint();
})();
