(function () {
  if (typeof document === 'undefined') return;
  const R = window.RattleProof;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    program: 'vec',
    mode: 'verified',
    requires: 'full',
    guard: true,
    index: 1,
    len: 2,
    head: 1,
    value: 17,
    expr: R.EXPR_DEFAULT,
  };

  let snap = null;
  let machine = null;

  const controls = document.getElementById('controls');
  const source = document.getElementById('source');
  const pills = document.getElementById('pills');
  const mir = document.getElementById('mir');
  const counter = document.getElementById('counter');
  const bytes = document.getElementById('bytes');
  const pipeline = document.querySelector('.pipeline');

  function opts() {
    return {
      program: state.program,
      mode: state.mode,
      requires: state.requires,
      guard: state.guard,
      index: state.index,
      len: state.len,
      head: state.head,
      value: state.value,
      expr: state.expr,
    };
  }

  function rebuild() {
    snap = R.snapshot(opts());
    machine = snap.machine;
    paint();
  }

  function paintControls() {
    controls.replaceChildren();
    const mode = document.createElement('div');
    mode.className = 'seg';
    mode.setAttribute('role', 'radiogroup');
    mode.setAttribute('aria-label', 'Lowering mode');
    [['verified', 'Rattle verified (0 bounds check)'], ['unverified', 'Unverified (runtime cmp + panic branch)']].forEach(function (pair) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = pair[1];
      b.setAttribute('aria-pressed', state.mode === pair[0] ? 'true' : 'false');
      b.addEventListener('click', function () { state.mode = pair[0]; rebuild(); });
      mode.appendChild(b);
    });
    controls.appendChild(mode);

    if (state.program !== 'exprc') {
      const req = document.createElement('label');
      req.innerHTML = '<span>requires contract</span>';
      const sel = document.createElement('select');
      [['full', 'Full requires'], ['weak', 'Weaken to true'], ['none', 'Drop requires']].forEach(function (pair) {
        const o = document.createElement('option');
        o.value = pair[0];
        o.textContent = pair[1];
        if (state.requires === pair[0]) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', function () { state.requires = sel.value; rebuild(); });
      req.appendChild(sel);
      controls.appendChild(req);

      const guard = document.createElement('label');
      guard.className = 'check';
      const g = document.createElement('input');
      g.type = 'checkbox';
      g.checked = state.guard;
      g.addEventListener('change', function () { state.guard = g.checked; rebuild(); });
      guard.append(g, document.createTextNode(state.program === 'vec' ? 'Caller keeps if i < v.len()' : 'Caller keeps if len < cap'));
      controls.appendChild(guard);
    }

    if (state.program === 'vec') {
      const lab = document.createElement('label');
      const out = document.createElement('output');
      out.textContent = String(state.index);
      lab.append(document.createTextNode('Caller index '), out);
      const range = document.createElement('input');
      range.type = 'range';
      range.min = '0';
      range.max = '7';
      range.value = String(state.index);
      range.addEventListener('input', function () {
        state.index = Number(range.value);
        out.textContent = range.value;
        rebuild();
      });
      lab.appendChild(range);
      controls.appendChild(lab);
    }

    if (state.program === 'ring') {
      const row = document.createElement('div');
      row.className = 'row';
      function num(label, key, min, max) {
        const lab = document.createElement('label');
        lab.append(document.createTextNode(label + ' '));
        const input = document.createElement('input');
        input.type = 'number';
        input.min = String(min);
        input.max = String(max);
        input.value = String(state[key]);
        input.addEventListener('change', function () {
          state[key] = Number(input.value);
          rebuild();
        });
        lab.appendChild(input);
        row.appendChild(lab);
      }
      num('len', 'len', 0, 4);
      num('head', 'head', 0, 3);
      num('value', 'value', -99, 99);
      controls.appendChild(row);
    }

    if (state.program === 'exprc') {
      const lab = document.createElement('label');
      lab.append(document.createTextNode('Expression'));
      const input = document.createElement('input');
      input.type = 'text';
      input.value = state.expr;
      input.spellcheck = false;
      input.setAttribute('aria-label', 'Expression to compile');
      input.addEventListener('change', function () {
        state.expr = input.value;
        rebuild();
      });
      lab.appendChild(input);
      controls.appendChild(lab);
    }
  }

  function paint() {
    document.querySelectorAll('[data-program]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.program === state.program ? 'true' : 'false');
    });
    if (controls.dataset.program !== state.program || controls.dataset.mode !== state.mode) {
      paintControls();
      controls.dataset.program = state.program;
      controls.dataset.mode = state.mode;
    } else {
      controls.querySelectorAll('.seg button').forEach(function (btn, i) {
        btn.setAttribute('aria-pressed', (i === 0 ? state.mode === 'verified' : state.mode === 'unverified') ? 'true' : 'false');
      });
    }
    source.textContent = snap.source;
    document.getElementById('prog-note').textContent = state.program === 'vec'
      ? 'Length 4. Cells 11, 22, 33, 44.'
      : state.program === 'ring'
        ? 'Capacity 4. A write lands at (head + len) % cap.'
        : 'Edit the expression. This toy machine is 32-bit. The interpreter and the print should match.';

    pills.replaceChildren();
    snap.proof.obligations.forEach(function (ob) {
      const li = document.createElement('li');
      li.className = 'pill ' + ob.status;
      li.textContent = ob.title + ' · ' + ob.status;
      li.title = ob.detail;
      pills.appendChild(li);
    });
    mir.textContent = snap.mir.join('\n');
    if (snap.proof.counterexample) {
      counter.hidden = false;
      const cx = snap.proof.counterexample;
      counter.textContent = 'Counterexample: ' + (cx.note || JSON.stringify(cx));
    } else {
      counter.hidden = true;
      counter.textContent = '';
    }
    document.getElementById('lower-title').textContent = snap.lowering.title;
    document.getElementById('lower-detail').textContent = snap.lowering.detail;
    document.getElementById('delta').textContent = snap.proof.skipped
      ? 'No bytes run'
      : snap.lowering.delta
        ? 'Instruction delta ' + snap.lowering.delta
        : (snap.code.length ? snap.code.length + ' instructions' : 'No bytes');

    paintMachine();
    paintRing();
  }

  function paintMachine() {
    bytes.replaceChildren();
    snap.code.forEach(function (ins, i) {
      const li = document.createElement('li');
      if (i === machine.ip && !machine.halted && !machine.panicked) li.className = 'here';
      const ip = document.createElement('span');
      ip.textContent = String(i);
      const text = document.createElement('span');
      text.textContent = ins.text;
      const hex = document.createElement('span');
      hex.textContent = ins.hex;
      li.append(ip, text, hex);
      bytes.appendChild(li);
    });
    if (!snap.code.length) {
      const li = document.createElement('li');
      li.textContent = snap.proof.skipped ? 'Caller skipped the call. Nothing to run.' : 'No bytes. The verified backend refused.';
      bytes.appendChild(li);
    }

    const regs = document.getElementById('regs');
    regs.replaceChildren();
    ['rax', 'rbx', 'rcx', 'rdx', 'rsi', 'rdi', 'rsp'].forEach(function (name) {
      const wrap = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = name;
      const dd = document.createElement('dd');
      dd.textContent = String(machine[name]);
      wrap.append(dt, dd);
      regs.appendChild(wrap);
    });

    const stack = document.getElementById('stack');
    stack.replaceChildren();
    if (!machine.stack.length) {
      const li = document.createElement('li');
      li.textContent = 'empty';
      stack.appendChild(li);
    } else {
      machine.stack.forEach(function (v) {
        const li = document.createElement('li');
        li.textContent = String(v);
        stack.appendChild(li);
      });
    }

    const cells = document.getElementById('cells');
    cells.replaceChildren();
    machine.mem.forEach(function (v, i) {
      const cell = document.createElement('div');
      cell.className = 'cell' + ((state.program === 'vec' && i === state.index) || (state.program === 'ring' && i === machine.rsi) ? ' hot' : '');
      cell.textContent = '[' + i + '] ' + v;
      cells.appendChild(cell);
    });
    if (!machine.mem.length) cells.textContent = state.program === 'exprc' ? 'exprc uses registers and the stack.' : '';

    let status = 'Ready.';
    if (snap.proof.skipped) status = 'Caller skipped the call.';
    else if (!snap.code.length) status = 'Proof failed. Machine idle.';
    else if (machine.panicked) status = 'Panic. The runtime check fired, or a toy fault.';
    else if (machine.halted) status = 'Halted. rax = ' + machine.rax + (machine.printed != null ? '. Printed ' + machine.printed : '');
    else status = 'ip ' + machine.ip + ' of ' + snap.code.length;
    if (state.program === 'exprc' && snap.interpreted != null) {
      status += ' Interpreter ' + snap.interpreted + '.';
      if (machine.halted && machine.printed != null) {
        status += Number(machine.printed) === snap.interpreted ? ' Match.' : ' Mismatch.';
      }
    }
    document.getElementById('mach-status').textContent = status;
    document.getElementById('printed').textContent = machine.printed != null ? 'stdout: ' + machine.printed : '';
  }

  function paintRing() {
    const wrap = document.getElementById('ring-wrap');
    const ring = document.getElementById('ring');
    if (state.program !== 'ring') {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    ring.replaceChildren();
    const next = (state.head + state.len) % R.RING_CAP;
    machine.mem.forEach(function (v, i) {
      const slot = document.createElement('div');
      slot.className = 'slot' + (i === state.head ? ' head' : '') + (i === next ? ' next' : '');
      slot.textContent = i + ': ' + v;
      ring.appendChild(slot);
    });
  }

  document.querySelectorAll('[data-program]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.program = btn.dataset.program;
      state.mode = 'verified';
      state.requires = 'full';
      state.guard = true;
      controls.dataset.program = '';
      rebuild();
    });
  });

  document.getElementById('tcb').addEventListener('change', function (ev) {
    pipeline.classList.toggle('tcb-on', ev.target.checked);
    document.getElementById('tcb-legend').hidden = !ev.target.checked;
  });

  document.getElementById('step').addEventListener('click', function () {
    if (!snap.code.length || snap.proof.skipped) return;
    machine = R.stepMachine(machine, snap.code);
    paintMachine();
    paintRing();
  });

  document.getElementById('run').addEventListener('click', function () {
    if (!snap.code.length || snap.proof.skipped) return;
    if (reduce) {
      machine = R.runMachine(snap.code, machine);
      paintMachine();
      paintRing();
      return;
    }
    function tick() {
      if (machine.halted || machine.panicked) {
        paintMachine();
        paintRing();
        return;
      }
      machine = R.stepMachine(machine, snap.code);
      paintMachine();
      paintRing();
      setTimeout(tick, 180);
    }
    tick();
  });

  document.getElementById('reset-mach').addEventListener('click', function () {
    machine = snap.machine;
    paintMachine();
    paintRing();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT' || ev.target.tagName === 'TEXTAREA')) return;
    if (ev.key === 's' || ev.key === 'S') document.getElementById('step').click();
    if (ev.key === 'r' || ev.key === 'R') document.getElementById('run').click();
  });

  rebuild();
})();
