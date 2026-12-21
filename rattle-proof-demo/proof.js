// A toy of the architecture in anthropics/rattle: contracts in AnTT, proof
// obligations over MIR, a verified O3 lowering, and bytes on a model of x86-64.
// Vec::at and exprc follow the repository's published examples. RingBuf::push
// is this page's toy of a circular write. No compiler and no theorem prover
// run here. The checker, the lowering, and the machine are a browser model.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RattleProof = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const VEC = [11, 22, 33, 44];
  const RING_CAP = 4;
  const EXPR_DEFAULT = '(3 + 4) * 5 - 2';

  const TCB = {
    verified: [
      { id: 'antt', name: 'AnTT checker', note: 'Checks every proof term. The repository still lists known holes.' },
      { id: 'mir', name: 'MIR semantics', note: 'Contracts lift into obligations over MIR, which has defined semantics.' },
      { id: 'o3', name: 'O3 lowering', note: 'Each backend proves it preserves the MIR semantics.' },
    ],
    trusted: [
      { id: 'frontend', name: 'Surface frontend', note: 'Rattle source has no defined semantics yet, so source-to-MIR is trusted.' },
      { id: 'linux', name: 'Linux and processor model', note: 'Proofs end at a model of x86 and Linux. The match with the real ones is tested, not proved.' },
    ],
  };

  function hexByte(n) {
    return (n & 255).toString(16).padStart(2, '0');
  }

  function hexBytes(bytes) {
    return bytes.map(hexByte).join(' ');
  }

  function u64le(n) {
    const out = [];
    let v = BigInt(n);
    if (v < 0n) v = (1n << 64n) + v;
    for (let i = 0; i < 8; i++) {
      out.push(Number(v & 255n));
      v >>= 8n;
    }
    return out;
  }

  function encode(ins) {
    if (ins.op === 'mov_imm') {
      const rex = ins.dst === 'rax' ? 0x48 : ins.dst === 'rbx' ? 0x48 : ins.dst === 'rcx' ? 0x48 : 0x48;
      const reg = { rax: 0xb8, rbx: 0xbb, rcx: 0xb9, rdx: 0xba, rsi: 0xbe, rdi: 0xbf, rsp: 0xbc }[ins.dst];
      return [rex, reg].concat(u64le(ins.imm));
    }
    if (ins.op === 'mov_load') return [0x48, 0x8b, 0x04, 0xf7];
    if (ins.op === 'mov_store') return [0x48, 0x89, 0x04, 0xf7];
    if (ins.op === 'cmp_len') return [0x48, 0x39, 0xf1];
    if (ins.op === 'jae') return [0x73, ins.rel & 255];
    if (ins.op === 'ud2') return [0x0f, 0x0b];
    if (ins.op === 'ret') return [0xc3];
    if (ins.op === 'push') return [0x50];
    if (ins.op === 'pop_rbx') return [0x5b];
    if (ins.op === 'add') return [0x48, 0x01, 0xd8];
    if (ins.op === 'sub') return [0x48, 0x29, 0xd8];
    if (ins.op === 'imul') return [0x48, 0x0f, 0xaf, 0xc3];
    if (ins.op === 'cqo') return [0x48, 0x99];
    if (ins.op === 'idiv') return [0x48, 0xf7, 0xfb];
    if (ins.op === 'mod_cap') return [0x48, 0x83, 0xe0, RING_CAP - 1];
    if (ins.op === 'add_head') return [0x48, 0x01, 0xc8];
    if (ins.op === 'inc_len') return [0x48, 0xff, 0xc1];
    if (ins.op === 'print') return [0x48, 0xc7, 0xc0, 0x01, 0x00, 0x00, 0x00];
    return [0x90];
  }

  function withHex(list) {
    let ip = 0;
    return list.map(function (ins) {
      const bytes = encode(ins);
      const row = Object.assign({}, ins, { bytes: bytes, hex: hexBytes(bytes), ip: ip });
      ip += bytes.length;
      return row;
    });
  }

  function tokenize(src) {
    const tokens = [];
    const s = String(src);
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === ' ' || c === '\t' || c === '\n') { i += 1; continue; }
      if ('+-*/()'.indexOf(c) >= 0) {
        tokens.push({ t: c, v: c });
        i += 1;
        continue;
      }
      if (c >= '0' && c <= '9') {
        let n = 0;
        while (i < s.length && s[i] >= '0' && s[i] <= '9') {
          n = n * 10 + (s[i] - '0');
          i += 1;
        }
        if (n > 2147483647) throw new Error('This toy machine is 32-bit. Use a smaller literal.');
        tokens.push({ t: 'n', v: n });
        continue;
      }
      throw new Error('Unexpected character "' + c + '"');
    }
    return tokens;
  }

  function parseExpr(src) {
    const tokens = tokenize(src);
    let p = 0;
    function peek() { return tokens[p] || null; }
    function eat(t) {
      const tok = peek();
      if (!tok || tok.t !== t) throw new Error('Expected ' + t);
      p += 1;
      return tok;
    }
    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of expression');
      if (tok.t === 'n') { p += 1; return { kind: 'const', value: tok.v }; }
      if (tok.t === '-') {
        p += 1;
        return { kind: 'un', op: 'neg', arg: parsePrimary() };
      }
      if (tok.t === '(') {
        p += 1;
        const inner = parseAdd();
        eat(')');
        return inner;
      }
      throw new Error('Expected a number or "("');
    }
    function parseMul() {
      let left = parsePrimary();
      while (peek() && (peek().t === '*' || peek().t === '/')) {
        const op = peek().t === '*' ? 'mul' : 'div';
        p += 1;
        left = { kind: 'bin', op: op, left: left, right: parsePrimary() };
      }
      return left;
    }
    function parseAdd() {
      let left = parseMul();
      while (peek() && (peek().t === '+' || peek().t === '-')) {
        const op = peek().t === '+' ? 'add' : 'sub';
        p += 1;
        left = { kind: 'bin', op: op, left: left, right: parseMul() };
      }
      return left;
    }
    const tree = parseAdd();
    if (p !== tokens.length) throw new Error('Trailing input');
    return tree;
  }

  function evalExpr(node) {
    if (node.kind === 'const') return node.value | 0;
    if (node.kind === 'un') return (-evalExpr(node.arg)) | 0;
    const a = evalExpr(node.left);
    const b = evalExpr(node.right);
    if (node.op === 'add') return (a + b) | 0;
    if (node.op === 'sub') return (a - b) | 0;
    if (node.op === 'mul') return Math.imul(a, b);
    if (b === 0) throw new Error('Division by zero');
    return (a / b) | 0;
  }

  function foldExpr(node) {
    if (node.kind === 'const') return node;
    if (node.kind === 'un') {
      const arg = foldExpr(node.arg);
      if (arg.kind === 'const') return { kind: 'const', value: -arg.value };
      return { kind: 'un', op: 'neg', arg: arg };
    }
    const left = foldExpr(node.left);
    const right = foldExpr(node.right);
    if (left.kind === 'const' && right.kind === 'const') {
      return { kind: 'const', value: evalExpr({ kind: 'bin', op: node.op, left: left, right: right }) };
    }
    return { kind: 'bin', op: node.op, left: left, right: right };
  }

  function compileExpr(node, folded) {
    const tree = folded ? foldExpr(node) : node;
    const out = [];
    function emit(n) {
      if (n.kind === 'const') {
        out.push({ op: 'mov_imm', dst: 'rax', imm: n.value, text: 'mov rax, ' + n.value });
        return;
      }
      if (n.kind === 'un') {
        emit(n.arg);
        out.push({ op: 'mov_imm', dst: 'rbx', imm: 0, text: 'mov rbx, 0' });
        out.push({ op: 'sub', text: 'sub rbx, rax' });
        out.push({ op: 'mov_imm', dst: 'rax', imm: 0, text: 'mov rax, rbx', copyFrom: 'rbx' });
        return;
      }
      emit(n.left);
      out.push({ op: 'push', text: 'push rax' });
      emit(n.right);
      out.push({ op: 'mov_imm', dst: 'rbx', imm: 0, text: 'mov rbx, rax', copyFrom: 'rax' });
      out.push({ op: 'pop_rbx', text: 'pop rax', actually: 'rax from stack, rbx holds right' });
      if (n.op === 'add') out.push({ op: 'add', text: 'add rax, rbx' });
      else if (n.op === 'sub') out.push({ op: 'sub', text: 'sub rax, rbx' });
      else if (n.op === 'mul') out.push({ op: 'imul', text: 'imul rax, rbx' });
      else {
        out.push({ op: 'cqo', text: 'cqo' });
        out.push({ op: 'idiv', text: 'idiv rbx' });
      }
    }
    emit(tree);
    out.push({ op: 'print', text: 'print rax' });
    out.push({ op: 'ret', text: 'ret' });
    return { tree: tree, ins: withHex(out) };
  }

  function vecSource(opts) {
    const req = opts.requires === 'none'
      ? '    // requires dropped'
      : opts.requires === 'weak'
        ? '    requires { true }'
        : '    requires { index < length self.now }';
    const body = opts.mode === 'unverified'
      ? '    if index >= self.len() { panic!("index out of bounds"); }\n    unsafe { &*self.buffer.as_ptr().add(index) }'
      : '    unsafe { &*self.buffer.as_ptr().add(index) }';
    return [
      '#[total]',
      'pub fn at(&self, index: usize) -> &T',
      req,
      '    ensures { specs.IsAt self.now index result.now }',
      '{',
      body,
      '}',
      '',
      'fn caller(v: &Vec<i32>, i: usize) -> i32 {',
      opts.guard ? '    if i < v.len() { *v.at(i) } else { 0 }' : '    *v.at(i)',
      '}',
    ].join('\n');
  }

  function ringSource(opts) {
    const req = opts.requires === 'none'
      ? '    // requires dropped'
      : opts.requires === 'weak'
        ? '    requires { true }'
        : '    requires { length self.now < cap self.now }';
    return [
      'pub fn push(&mut self, value: T)',
      req,
      '    ensures { wrap_ok self.new && length self.new ≡ length self.old + 1 }',
      '{',
      '    let slot = (self.head + self.len) % self.cap;',
      '    unsafe { *self.buf.as_mut_ptr().add(slot) = value; }',
      '    self.len += 1;',
      '}',
      '',
      'fn caller(buf: &mut RingBuf<i32>, value: i32) {',
      opts.guard ? '    if buf.len() < buf.cap() { buf.push(value); }' : '    buf.push(value);',
      '}',
    ].join('\n');
  }

  function exprSource(src) {
    return [
      'pub fn compile(expr: Expr) -> Vec<u8>',
      '    ensures { Prints result (twin.interpret expr) }',
      '{',
      '    link(&evaluate(expr))',
      '}',
      '',
      '// input: ' + src,
    ].join('\n');
  }

  function vecMir(opts) {
    if (opts.mode === 'unverified') {
      return [
        'bb0:  _3 = Len(_1)',
        'bb0:  _4 = Ge(_2, _3)',
        'bb0:  switchInt(_4) -> [0: bb1, otherwise: bb2]',
        'bb1:  _5 = PtrAdd(_1.buf, _2)',
        'bb1:  _0 = *_5',
        'bb1:  return',
        'bb2:  panic("index out of bounds")',
      ];
    }
    return [
      'bb0:  _5 = PtrAdd(_1.buf, _2)   // no Len, no switchInt',
      'bb0:  _0 = *_5',
      'bb0:  return',
    ];
  }

  function ringMir(opts) {
    const lines = [
      'bb0:  _3 = Add(head, len)',
      'bb0:  _4 = Rem(_3, cap)',
      'bb0:  _5 = PtrAdd(buf, _4)',
      'bb0:  *_5 = value',
      'bb0:  len = Add(len, 1)',
      'bb0:  return',
    ];
    if (opts.mode === 'unverified') {
      lines.unshift('bb0:  _6 = Ge(len, cap)');
      lines.unshift('bb0:  switchInt(_6) -> [0: write, otherwise: panic]');
    }
    return lines;
  }

  function dischargeVec(opts) {
    const len = VEC.length;
    const index = opts.index | 0;
    const obligations = [];
    if (opts.mode === 'unverified') {
      obligations.push({
        id: 'runtime',
        title: 'runtime bounds check',
        status: 'runtime',
        detail: 'No AnTT obligation. The emitted code compares index with length and panics.',
      });
      return { ok: true, skipped: false, obligations: obligations, counterexample: null };
    }
    if (opts.requires !== 'full') {
      obligations.push({
        id: 'at-requires',
        title: 'at-requires',
        status: 'failed',
        detail: 'The body is an unchecked pointer add. Without index < length, the load is not proved.',
        counterexample: { index: len, length: len, note: 'index = length is a legal usize and sits one past the last cell' },
      });
      return {
        ok: false,
        skipped: false,
        obligations: obligations,
        counterexample: obligations[0].counterexample,
      };
    }
    obligations.push({
      id: 'at-body',
      title: 'at-body: index < length',
      status: 'discharged',
      detail: 'The requires clause is assumed in the body, so the unsafe add needs no runtime check.',
    });
    if (opts.guard) {
      if (index >= len) {
        obligations.push({
          id: 'caller',
          title: 'caller: i < v.len()',
          status: 'skipped',
          detail: 'The guard is false, so at is not called. There is no call-site obligation to discharge.',
        });
        return { ok: true, skipped: true, obligations: obligations, counterexample: null };
      }
      obligations.push({
        id: 'caller',
        title: 'caller: i < v.len()',
        status: 'discharged',
        detail: 'The guard supplies the requires clause. i = ' + index + ', length = ' + len + '.',
      });
      return { ok: true, skipped: false, obligations: obligations, counterexample: null };
    }
    if (index >= len) {
      const cx = { index: index, length: len, note: 'caller passed i = ' + index + ' with no guard, and ' + index + ' < ' + len + ' is false' };
      obligations.push({
        id: 'caller',
        title: 'caller: requires at the call',
        status: 'failed',
        detail: 'The call site must prove i < length. It cannot.',
        counterexample: cx,
      });
      return { ok: false, skipped: false, obligations: obligations, counterexample: cx };
    }
    obligations.push({
      id: 'caller',
      title: 'caller: requires at the call',
      status: 'failed',
      detail: 'This toy checker does not invent a proof from a bare index. Without the guard, the call site has no fact that i < length, even when this particular i happens to be in range.',
      counterexample: { index: len, length: len, note: 'the same caller, with the guard gone, also admits i = ' + len },
    });
    return { ok: false, skipped: false, obligations: obligations, counterexample: obligations[1].counterexample };
  }

  function dischargeRing(opts) {
    const len = opts.len | 0;
    const cap = RING_CAP;
    const obligations = [];
    if (opts.mode === 'unverified') {
      obligations.push({
        id: 'runtime',
        title: 'runtime capacity check',
        status: 'runtime',
        detail: 'No AnTT obligation. The emitted code compares len with cap and panics when the ring is full.',
      });
      return { ok: true, skipped: false, obligations: obligations, counterexample: null };
    }
    if (opts.requires !== 'full') {
      const cx = { len: cap, cap: cap, note: 'len = cap, so the write slot wraps onto a live cell' };
      obligations.push({
        id: 'push-requires',
        title: 'push-requires',
        status: 'failed',
        detail: 'The wrap write is only safe while len < cap. A dropped or true requires leaves that unproved.',
        counterexample: cx,
      });
      return { ok: false, skipped: false, obligations: obligations, counterexample: cx };
    }
    obligations.push({
      id: 'push-body',
      title: 'push-body: len < cap',
      status: 'discharged',
      detail: 'The requires clause is assumed, so the modular slot lands in a free cell.',
    });
    obligations.push({
      id: 'wrap',
      title: 'wrap-around invariant',
      status: 'discharged',
      detail: 'head stays in 0 .. cap, and (head + len) % cap is the next free slot while len < cap.',
    });
    if (opts.guard) {
      if (len >= cap) {
        obligations.push({
          id: 'caller',
          title: 'caller: len < cap',
          status: 'skipped',
          detail: 'The guard is false. push is not called.',
        });
        return { ok: true, skipped: true, obligations: obligations, counterexample: null };
      }
      obligations.push({
        id: 'caller',
        title: 'caller: len < cap',
        status: 'discharged',
        detail: 'The guard supplies the requires clause. len = ' + len + ', cap = ' + cap + '.',
      });
      return { ok: true, skipped: false, obligations: obligations, counterexample: null };
    }
    if (len >= cap) {
      const cx = { len: len, cap: cap, note: 'the ring is full and the caller has no guard' };
      obligations.push({
        id: 'caller',
        title: 'caller: requires at the call',
        status: 'failed',
        detail: 'len < cap is false.',
        counterexample: cx,
      });
      return { ok: false, skipped: false, obligations: obligations, counterexample: cx };
    }
    obligations.push({
      id: 'caller',
      title: 'caller: requires at the call',
      status: 'failed',
      detail: 'Without the guard, this checker has no fact that len < cap for every call, even if this snapshot happens to have room.',
      counterexample: { len: cap, cap: cap, note: 'the same caller admits a full ring' },
    });
    return { ok: false, skipped: false, obligations: obligations, counterexample: obligations[2].counterexample };
  }

  function dischargeExpr(parsed, interpreted) {
    return {
      ok: true,
      skipped: false,
      obligations: [
        {
          id: 'eval',
          title: 'eval-returns',
          status: 'discharged',
          detail: 'The interpreter returns ' + interpreted + '. The AnTT twin is admitted only because it matches.',
        },
        {
          id: 'compile',
          title: 'compile: Prints result (twin.interpret expr)',
          status: 'discharged',
          detail: 'The one-line theorem: running the emitted bytes prints what the interpreter returns.',
        },
      ],
      counterexample: null,
      parsed: parsed,
    };
  }

  function vecCode(opts, proof) {
    if (opts.mode === 'verified' && !proof.ok) return [];
    if (opts.mode === 'unverified') {
      return withHex([
        { op: 'mov_imm', dst: 'rcx', imm: VEC.length, text: 'mov rcx, ' + VEC.length },
        { op: 'cmp_len', text: 'cmp rsi, rcx' },
        { op: 'jae', rel: 5, text: 'jae panic' },
        { op: 'mov_load', text: 'mov rax, [rdi + rsi*8]' },
        { op: 'ret', text: 'ret' },
        { op: 'ud2', text: 'panic: ud2' },
      ]);
    }
    return withHex([
      { op: 'mov_load', text: 'mov rax, [rdi + rsi*8]' },
      { op: 'ret', text: 'ret' },
    ]);
  }

  function ringCode(opts, proof) {
    if (opts.mode === 'verified' && !proof.ok) return [];
    const write = [
      { op: 'mov_imm', dst: 'rax', imm: 0, text: 'mov rax, rcx          ; len', copyLen: true },
      { op: 'add_head', text: 'add rax, head' },
      { op: 'mod_cap', text: 'and rax, ' + (RING_CAP - 1) },
      { op: 'mov_imm', dst: 'rsi', imm: 0, text: 'mov rsi, rax          ; slot', copyFrom: 'rax' },
      { op: 'mov_imm', dst: 'rax', imm: opts.value | 0, text: 'mov rax, ' + (opts.value | 0) },
      { op: 'mov_store', text: 'mov [rdi + rsi*8], rax' },
      { op: 'inc_len', text: 'inc rcx               ; len' },
      { op: 'ret', text: 'ret' },
    ];
    if (opts.mode === 'unverified') {
      return withHex([
        { op: 'mov_imm', dst: 'rdx', imm: RING_CAP, text: 'mov rdx, ' + RING_CAP },
        { op: 'cmp_len', text: 'cmp rcx, rdx          ; len ? cap', cmpCap: true },
        { op: 'jae', rel: 40, text: 'jae panic' },
      ].concat(write).concat([{ op: 'ud2', text: 'panic: ud2' }]));
    }
    return withHex(write);
  }

  function lowerNote(program, opts, verifiedCount, unverifiedCount) {
    if (program === 'exprc') {
      return {
        title: 'Constant folding',
        detail: 'O3 folds the constant tree before emit. Instruction count ' + unverifiedCount + ' → ' + verifiedCount + '.',
        delta: unverifiedCount - verifiedCount,
      };
    }
    if (opts.mode === 'unverified') {
      return {
        title: 'Runtime check kept',
        detail: 'Unverified lowering keeps cmp and the panic branch. ' + unverifiedCount + ' instructions.',
        delta: 0,
      };
    }
    return {
      title: 'Bounds-check elimination',
      detail: 'Verified O3 drops the compare and the panic branch. ' + unverifiedCount + ' → ' + verifiedCount + ' instructions.',
      delta: unverifiedCount - verifiedCount,
    };
  }

  function emptyMachine(program, opts) {
    const mem = program === 'vec' ? VEC.slice() : program === 'ring' ? (opts.slots || [0, 0, 0, 0]).slice() : [];
    return {
      ip: 0,
      halted: false,
      panicked: false,
      printed: null,
      rax: 0,
      rbx: 0,
      rcx: program === 'ring' ? (opts.len | 0) : VEC.length,
      rdx: 0,
      rsi: program === 'vec' ? (opts.index | 0) : 0,
      rdi: 0,
      rsp: 0,
      head: opts.head | 0,
      stack: [],
      mem: mem,
      trace: [],
    };
  }

  function cloneMachine(m) {
    return {
      ip: m.ip,
      halted: m.halted,
      panicked: m.panicked,
      printed: m.printed,
      rax: m.rax,
      rbx: m.rbx,
      rcx: m.rcx,
      rdx: m.rdx,
      rsi: m.rsi,
      rdi: m.rdi,
      rsp: m.rsp,
      head: m.head,
      stack: m.stack.slice(),
      mem: m.mem.slice(),
      trace: m.trace.slice(),
    };
  }

  function stepMachine(machine, code) {
    const m = cloneMachine(machine);
    if (m.halted || m.panicked) return m;
    const ins = code[m.ip];
    if (!ins) {
      m.halted = true;
      return m;
    }
    const note = ins.text;
    if (ins.op === 'mov_imm') {
      if (ins.copyFrom === 'rax') m[ins.dst] = m.rax;
      else if (ins.copyFrom === 'rbx') m.rax = m.rbx;
      else if (ins.copyLen) m.rax = m.rcx;
      else m[ins.dst] = ins.imm | 0;
    } else if (ins.op === 'mov_load') {
      const idx = m.rsi | 0;
      if (idx < 0 || idx >= m.mem.length) {
        m.panicked = true;
        m.trace.push({ ip: m.ip, text: note, note: 'load past the buffer' });
        return m;
      }
      m.rax = m.mem[idx];
    } else if (ins.op === 'mov_store') {
      const idx = m.rsi | 0;
      if (idx < 0 || idx >= m.mem.length) {
        m.panicked = true;
        m.trace.push({ ip: m.ip, text: note, note: 'store past the buffer' });
        return m;
      }
      m.mem[idx] = m.rax;
    } else if (ins.op === 'cmp_len') {
      if (ins.cmpCap) m._flag = (m.rcx >= m.rdx) ? 1 : 0;
      else m._flag = (m.rsi >= m.rcx) ? 1 : 0;
    } else if (ins.op === 'jae') {
      if (m._flag) {
        const panicAt = code.findIndex(function (row) { return row.op === 'ud2'; });
        m.ip = panicAt >= 0 ? panicAt : code.length;
        m.trace.push({ ip: machine.ip, text: note, note: 'branch to panic' });
        return m;
      }
    } else if (ins.op === 'ud2') {
      m.panicked = true;
      m.trace.push({ ip: m.ip, text: note, note: 'panic' });
      return m;
    } else if (ins.op === 'ret') {
      m.halted = true;
    } else if (ins.op === 'push') {
      m.stack.push(m.rax);
      m.rsp = m.stack.length;
    } else if (ins.op === 'pop_rbx') {
      const right = m.rbx;
      m.rax = m.stack.pop();
      m.rbx = right;
      m.rsp = m.stack.length;
    } else if (ins.op === 'add') {
      if (ins.text.indexOf('head') >= 0) m.rax = (m.rax + m.head) | 0;
      else m.rax = (m.rax + m.rbx) | 0;
    } else if (ins.op === 'add_head') {
      m.rax = (m.rax + m.head) | 0;
    } else if (ins.op === 'sub') {
      if (ins.text.indexOf('rbx, rax') >= 0) m.rbx = (m.rbx - m.rax) | 0;
      else m.rax = (m.rax - m.rbx) | 0;
    } else if (ins.op === 'imul') {
      m.rax = Math.imul(m.rax, m.rbx);
    } else if (ins.op === 'cqo') {
      m.rdx = m.rax < 0 ? -1 : 0;
    } else if (ins.op === 'idiv') {
      if (!m.rbx) {
        m.panicked = true;
        m.trace.push({ ip: m.ip, text: note, note: 'division by zero' });
        return m;
      }
      m.rax = (m.rax / m.rbx) | 0;
    } else if (ins.op === 'mod_cap') {
      m.rax = m.rax & (RING_CAP - 1);
    } else if (ins.op === 'inc_len') {
      m.rcx = (m.rcx + 1) | 0;
    } else if (ins.op === 'print') {
      m.printed = String(m.rax);
    }
    m.trace.push({ ip: machine.ip, text: note, rax: m.rax, rbx: m.rbx });
    m.ip += 1;
    if (m.ip >= code.length) m.halted = true;
    return m;
  }

  function runMachine(code, start) {
    let m = start;
    let guard = 0;
    while (!m.halted && !m.panicked && guard < 400) {
      m = stepMachine(m, code);
      guard += 1;
    }
    return m;
  }

  function snapshot(opts) {
    const program = opts.program || 'vec';
    const mode = opts.mode === 'unverified' ? 'unverified' : 'verified';
    const requires = opts.requires === 'none' || opts.requires === 'weak' ? opts.requires : 'full';
    const guard = opts.guard !== false;
    const index = Math.max(0, opts.index == null ? 1 : opts.index | 0);
    const len = Math.max(0, Math.min(RING_CAP, opts.len == null ? 2 : opts.len | 0));
    const head = Math.max(0, (opts.head == null ? 1 : opts.head | 0) % RING_CAP);
    const value = opts.value == null ? 7 : opts.value | 0;
    const expr = opts.expr == null ? EXPR_DEFAULT : String(opts.expr);
    const base = { mode: mode, requires: requires, guard: guard, index: index, len: len, head: head, value: value, expr: expr };

    if (program === 'exprc') {
      let parsed = null;
      let error = null;
      let interpreted = null;
      try {
        parsed = parseExpr(expr);
        interpreted = evalExpr(parsed);
      } catch (err) {
        error = err.message;
      }
      if (error) {
        return {
          program: program,
          source: exprSource(expr),
          error: error,
          proof: { ok: false, skipped: false, obligations: [{ id: 'parse', title: 'parse', status: 'failed', detail: error }], counterexample: { note: error } },
          mir: ['parse failed'],
          lowering: { title: 'No lowering', detail: error, delta: 0 },
          verifiedCode: [],
          unverifiedCode: [],
          code: [],
          machine: emptyMachine('exprc', base),
          interpreted: null,
          folded: null,
        };
      }
      const raw = compileExpr(parsed, false);
      const folded = compileExpr(parsed, true);
      const proof = dischargeExpr(parsed, interpreted);
      const code = mode === 'unverified' ? raw.ins : folded.ins;
      const start = emptyMachine('exprc', base);
      return {
        program: program,
        source: exprSource(expr),
        error: null,
        proof: proof,
        mir: [
          'eval tree, then emit',
          'interpret = ' + interpreted,
          'folded = ' + evalExpr(foldExpr(parsed)),
        ],
        lowering: lowerNote('exprc', base, folded.ins.length, raw.ins.length),
        verifiedCode: folded.ins,
        unverifiedCode: raw.ins,
        code: code,
        machine: start,
        interpreted: interpreted,
        folded: evalExpr(foldExpr(parsed)),
        printedMatch: true,
      };
    }

    if (program === 'ring') {
      const slots = [];
      for (let i = 0; i < RING_CAP; i++) slots.push(i < len ? (i + 1) * 10 : 0);
      // place existing items from head
      const placed = [0, 0, 0, 0];
      for (let i = 0; i < len; i++) placed[(head + i) % RING_CAP] = (i + 1) * 10;
      base.slots = placed;
      const proof = dischargeRing(base);
      const verified = ringCode({ mode: 'verified', value: value }, { ok: true });
      const unverified = ringCode({ mode: 'unverified', value: value }, { ok: true });
      const code = ringCode(base, proof);
      return {
        program: program,
        source: ringSource(base),
        error: null,
        proof: proof,
        mir: ringMir(base),
        lowering: proof.skipped
          ? { title: 'Call skipped', detail: 'The caller guard is false, so push is not entered and no bytes run.', delta: 0 }
          : proof.ok || mode === 'unverified'
            ? lowerNote('ring', base, verified.length, unverified.length)
            : { title: 'Lowering refused', detail: 'A failed obligation stops the verified backend. No bytes are emitted.', delta: 0 },
        verifiedCode: verified,
        unverifiedCode: unverified,
        code: code,
        machine: emptyMachine('ring', Object.assign({}, base, { slots: placed })),
        slot: (head + len) % RING_CAP,
        placed: placed,
      };
    }

    const proof = dischargeVec(base);
    const verified = vecCode({ mode: 'verified' }, { ok: true });
    const unverified = vecCode({ mode: 'unverified' }, { ok: true });
    const code = vecCode(base, proof);
    return {
      program: 'vec',
      source: vecSource(base),
      error: null,
      proof: proof,
      mir: vecMir(base),
      lowering: proof.skipped
        ? { title: 'Call skipped', detail: 'The caller guard is false, so at is not entered and no bytes run.', delta: 0 }
        : proof.ok || mode === 'unverified'
          ? lowerNote('vec', base, verified.length, unverified.length)
          : { title: 'Lowering refused', detail: 'A failed obligation stops the verified backend. No bytes are emitted.', delta: 0 },
      verifiedCode: verified,
      unverifiedCode: unverified,
      code: code,
      machine: emptyMachine('vec', base),
      cells: VEC.slice(),
    };
  }

  return {
    VEC: VEC,
    RING_CAP: RING_CAP,
    EXPR_DEFAULT: EXPR_DEFAULT,
    TCB: TCB,
    parseExpr: parseExpr,
    evalExpr: evalExpr,
    foldExpr: foldExpr,
    compileExpr: compileExpr,
    snapshot: snapshot,
    stepMachine: stepMachine,
    runMachine: runMachine,
    emptyMachine: emptyMachine,
    hexBytes: hexBytes,
  };
});
