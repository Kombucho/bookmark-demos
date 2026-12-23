(function () {
  if (typeof document === 'undefined') return;
  const S = window.OpusSelfcheck;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const N = S.GUIDE.markdown.squares;

  let promptKind = 'open';
  let raceStart = 0;
  let racing = false;
  let boardMode = 'raw';
  let holeMm = 12;
  let profile = 'feature';
  let rounds = 0;

  function fillGrid(el) {
    if (el.childElementCount === N) return;
    const bits = [];
    for (let i = 0; i < N; i++) bits.push('<i></i>');
    el.innerHTML = bits.join('');
  }

  const g55 = document.getElementById('grid-55');
  const g56 = document.getElementById('grid-56');
  fillGrid(g55);
  fillGrid(g56);

  function paintGrid(el, filled) {
    const cells = el.children;
    for (let i = 0; i < N; i++) {
      cells[i].className = i < filled ? 'on' : '';
    }
  }

  function setPrompt(kind) {
    promptKind = kind;
    document.querySelectorAll('[data-prompt]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-prompt') === kind ? 'true' : 'false');
    });
    document.getElementById('prompt-text').textContent = kind === 'open'
      ? S.GUIDE.markdown.fullOpenPrompt
      : S.GUIDE.markdown.prescriptivePrompt;
  }

  function raceFrame(now) {
    if (!racing) return;
    const elapsed = (now - raceStart) / 1000;
    const p55 = S.raceProgress(elapsed, S.GUIDE.markdown.opus55.sec);
    const p56 = S.raceProgress(elapsed, S.GUIDE.markdown.opus56.sec);
    paintGrid(g55, S.filledSquares(p55));
    paintGrid(g56, S.filledSquares(p56));
    document.getElementById('time-55').textContent = Math.min(elapsed, S.GUIDE.markdown.opus55.sec).toFixed(2) + ' s';
    document.getElementById('time-56').textContent = Math.min(elapsed, S.GUIDE.markdown.opus56.sec).toFixed(2) + ' s';
    if (elapsed < S.GUIDE.markdown.opus55.sec) {
      requestAnimationFrame(raceFrame);
    } else {
      racing = false;
      document.getElementById('race-status').textContent =
        'Opus 5.6 filled in 0.03 s. Opus 5.5 filled in 3.96 s. Guide figures, played back on this clock.';
    }
  }

  function runRace() {
    racing = true;
    paintGrid(g55, 0);
    paintGrid(g56, 0);
    document.getElementById('race-status').textContent = 'Racing at the guide’s reported speeds.';
    if (reduce) {
      paintGrid(g55, N);
      paintGrid(g56, N);
      document.getElementById('time-55').textContent = '3.96 s';
      document.getElementById('time-56').textContent = '0.03 s';
      racing = false;
      document.getElementById('race-status').textContent =
        'Reduced motion: both lanes jump to the guide’s finish times, 3.96 s and 0.03 s.';
      return;
    }
    raceStart = performance.now();
    requestAnimationFrame(raceFrame);
  }

  function polar(cx, cy, r, a) {
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }

  function drawBoard() {
    const svg = document.getElementById('board');
    const hole = S.holeShift(holeMm);
    const cx = 180;
    const cy = 180;
    const outer = 158;
    const bore = 18 + hole.t * 28;
    const mountR = 10;
    const mountDist = 78 + hole.t * 18;
    const mountA = -0.7;
    const mx = cx + Math.cos(mountA) * mountDist;
    const my = cy + Math.sin(mountA) * mountDist;
    const verified = boardMode === 'verified';
    const parts = [];
    parts.push('<circle cx="180" cy="180" r="168" fill="#143322"/>');
    parts.push('<circle cx="180" cy="180" r="' + outer + '" fill="#1f4a32" stroke="#c9a36a" stroke-width="3"/>');
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const a1 = a0 + 0.38;
      const inner = verified ? bore + 16 : bore + 6;
      const mid = (inner + outer - 18) / 2;
      const p0 = polar(cx, cy, inner, a0);
      const p1 = polar(cx, cy, outer - 16, a0);
      const p2 = polar(cx, cy, outer - 16, a1);
      const p3 = polar(cx, cy, inner, a1);
      parts.push('<path d="M' + p0[0] + ' ' + p0[1] + ' L' + p1[0] + ' ' + p1[1] +
        ' A' + (outer - 16) + ' ' + (outer - 16) + ' 0 0 1 ' + p2[0] + ' ' + p2[1] +
        ' L' + p3[0] + ' ' + p3[1] + ' A' + inner + ' ' + inner + ' 0 0 0 ' + p0[0] + ' ' + p0[1] +
        '" fill="none" stroke="#d08a45" stroke-width="5"/>');
      const c0 = polar(cx, cy, mid, a0 + 0.08);
      const c1 = polar(cx, cy, mid, a1 - 0.08);
      parts.push('<path d="M' + c0[0] + ' ' + c0[1] + ' A' + mid + ' ' + mid + ' 0 0 1 ' + c1[0] + ' ' + c1[1] +
        '" fill="none" stroke="#e0b06a" stroke-width="2"/>');
    }
    if (!verified) {
      for (let i = 0; i < S.GUIDE.pcb.missingWhite; i++) {
        const a = (i / S.GUIDE.pcb.missingWhite) * Math.PI * 2 + 0.2;
        const r0 = bore + 4;
        const r1 = bore + 22 + (i % 3) * 6;
        const w0 = polar(cx, cy, r0, a);
        const w1 = polar(cx, cy, r1, a + 0.15);
        parts.push('<line x1="' + w0[0] + '" y1="' + w0[1] + '" x2="' + w1[0] + '" y2="' + w1[1] +
          '" stroke="#f7f4ee" stroke-width="1.6"/>');
      }
    }
    parts.push('<circle cx="180" cy="180" r="' + bore + '" fill="#0d1c14" stroke="#f0e2c4" stroke-width="2"/>');
    parts.push('<circle cx="' + mx + '" cy="' + my + '" r="' + mountR + '" fill="#0d1c14" stroke="#f0e2c4" stroke-width="2"/>');
    parts.push('<text x="180" y="348" text-anchor="middle" fill="#e8d7b0" font-size="11">' +
      hole.diameterMm.toFixed(1) + ' mm bore</text>');
    svg.innerHTML = parts.join('');
  }

  function renderDrc() {
    const sum = S.drcSummary(boardMode, holeMm);
    document.getElementById('drc-score').textContent =
      sum.passed + ' / 70 checks pass' + (sum.missingWhite ? ' · ' + sum.missingWhite + ' white-line connections missing' : '');
    document.getElementById('drc').innerHTML = sum.checks.map(function (c) {
      return '<li class="' + (c.pass ? 'pass' : 'fail') + '">' + (c.pass ? 'Pass' : 'Fail') + ' · ' + c.name + '</li>';
    }).join('');
    const cite = boardMode === 'verified'
      ? 'Self-checked board. Guide: Opus 5.6 passed all 70 in 3/5 runs at max effort, 4/5 after one review round. Opus 5.5 passed 0/5 both times.'
      : 'Unverified first pass. Guide: Opus 5.5’s board already had 16 connections missing. Opus 5.5 passed all 70 checks in 0/5 runs.';
    document.getElementById('pcb-status').textContent = cite;
  }

  function rulesOn() {
    const on = {};
    document.querySelectorAll('[data-rule]').forEach(function (el) {
      on[el.getAttribute('data-rule')] = el.checked;
    });
    return on;
  }

  function renderBudget() {
    const b = S.budget(profile, rulesOn(), rounds);
    document.getElementById('bar-code').style.width = (b.codeShare * 100).toFixed(1) + '%';
    document.getElementById('bar-check').style.width = (b.checkShare * 100).toFixed(1) + '%';
    document.getElementById('bar-note').textContent =
      'Illustrative split: coding ' + b.codeMin + ' min, self-checking ' + b.checkMin +
      ' min. Not a timed run from the guide.';
    document.getElementById('m-model').textContent = b.model;
    document.getElementById('m-code').textContent = b.codeMin + ' min';
    document.getElementById('m-check').textContent = b.checkMin + ' min';
    document.getElementById('model-why').textContent = b.why;
  }

  document.querySelectorAll('[data-prompt]').forEach(function (btn) {
    btn.addEventListener('click', function () { setPrompt(btn.getAttribute('data-prompt')); });
  });
  document.getElementById('run-race').addEventListener('click', runRace);
  document.getElementById('replay-race').addEventListener('click', runRace);

  document.querySelectorAll('[data-board]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      boardMode = btn.getAttribute('data-board');
      document.querySelectorAll('[data-board]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      drawBoard();
      renderDrc();
    });
  });
  document.getElementById('hole').addEventListener('input', function (e) {
    holeMm = Number(e.target.value);
    document.getElementById('hole-out').textContent = holeMm.toFixed(1).replace(/\.0$/, '');
    drawBoard();
    renderDrc();
  });
  document.getElementById('blue-pen').addEventListener('click', function () {
    holeMm = 22;
    document.getElementById('hole').value = '22';
    document.getElementById('hole-out').textContent = '22';
    drawBoard();
    renderDrc();
  });

  document.querySelectorAll('[data-profile]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      profile = btn.getAttribute('data-profile');
      document.querySelectorAll('[data-profile]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      renderBudget();
    });
  });
  document.querySelectorAll('[data-rounds]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      rounds = Number(btn.getAttribute('data-rounds'));
      document.querySelectorAll('[data-rounds]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      renderBudget();
    });
  });
  document.querySelectorAll('[data-rule]').forEach(function (el) {
    el.addEventListener('change', renderBudget);
  });

  setPrompt('open');
  drawBoard();
  renderDrc();
  renderBudget();
  document.getElementById('race-status').textContent = 'Press Run race. Each square is one link.';
})();
