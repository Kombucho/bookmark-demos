(function () {
  if (typeof document === 'undefined') return;
  const F = window.SpriteFork;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const yard = F.createYard();
  let selected = null;
  let coldTimer = null;

  const ready = document.getElementById('ready');
  const cards = document.getElementById('cards');
  const log = document.getElementById('log');

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function say(text) {
    const item = document.createElement('li');
    item.textContent = text;
    log.prepend(item);
    while (log.children.length > 8) log.removeChild(log.lastChild);
  }

  function current() {
    return yard.agents.find(function (agent) { return agent.id === selected; }) || null;
  }

  function otherThan(agent) {
    return yard.agents.find(function (item) { return item !== agent; }) || null;
  }

  function paintClocks() {
    const boot = F.coldBoot(Number(ready.value));
    document.getElementById('ready-sec').textContent = ready.value + ' s';
    document.getElementById('cold-total').textContent = boot.sec.toFixed(1) + ' s';
  }

  function pageChip(view, born) {
    const hollow = view.shared || born === 'ready';
    const chip = el('div', 'page ' + (hollow ? 'shared' : 'copied'));
    const label = view.shared ? 'shared' : (born === 'ready' ? 'ready' : (born === 'cold' ? 'own disk' : 'copied'));
    chip.append(el('b', '', view.key + ' · ' + label), document.createTextNode(view.text));
    return chip;
  }

  function renderCard(agent) {
    const button = el('button', 'card' + (agent.id === selected ? ' selected' : '') + (agent.awake ? '' : ' asleep'));
    button.type = 'button';
    button.dataset.id = agent.id;
    const who = el('div', 'who');
    const left = el('span');
    left.append(el('i', 'dot'), document.createTextNode(' '), el('strong', '', agent.name));
    who.append(left, el('span', '', (agent.awake ? 'awake' : 'sleeping') + ' · ' + (agent.born === 'fork' ? 'fork' : 'cold')));
    button.appendChild(who);
    const pages = el('div', 'pages');
    const checkpoint = agent.born === 'fork' ? yard.checkpoint : null;
    F.pageView(agent, checkpoint).forEach(function (view) {
      pages.appendChild(pageChip(view, agent.born));
    });
    button.appendChild(pages);
    const boot = el('p', 'note', agent.born === 'fork'
      ? 'Fork · no provision wait. Simulated instant.'
      : 'Cold · ' + agent.boot.sec.toFixed(1) + ' s, from the article’s parts.');
    button.appendChild(boot);
    button.addEventListener('click', function () {
      selected = agent.id;
      render();
    });
    return button;
  }

  function renderTemplate() {
    const button = el('button', 'card template' + (selected === 'template' ? ' selected' : ''));
    button.type = 'button';
    const who = el('div', 'who');
    who.append(el('strong', '', 'Template'), el('span', '', yard.checkpoint ? 'checkpoint taken' : 'not checkpointed'));
    button.appendChild(who);
    const pages = el('div', 'pages');
    F.PAGE_KEYS.forEach(function (key) {
      const page = yard.template.pages[key];
      const shared = !!(yard.checkpoint && yard.checkpoint.pages[key] === page);
      const born = yard.checkpoint ? (shared ? 'cold' : 'fork') : 'ready';
      pages.appendChild(pageChip({ key: key, text: page.text, shared: shared }, born));
    });
    button.appendChild(pages);
    button.addEventListener('click', function () {
      selected = 'template';
      render();
    });
    return button;
  }

  function render() {
    paintClocks();
    document.getElementById('fork').disabled = !yard.checkpoint;
    document.getElementById('check-note').textContent = yard.checkpoint
      ? 'Checkpoint is held. A fork shares those pages until it writes.'
      : 'No checkpoint yet. The ready Sprite is the template on the left of the yard.';
    cards.textContent = '';
    cards.appendChild(renderTemplate());
    yard.agents.forEach(function (agent) { cards.appendChild(renderCard(agent)); });
    const counts = F.counts(yard);
    document.getElementById('fleet-total').textContent = counts.total.toLocaleString('en-US');
    document.getElementById('fleet-split').textContent = counts.awake + ' awake · ' + counts.sleeping.toLocaleString('en-US') + ' sleeping · ' + counts.visible + ' on the yard';
    paintBill();
  }

  function needAgent() {
    const agent = current();
    if (!agent) {
      say('Select a customer sprite first.');
      return null;
    }
    return agent;
  }

  function paintBill() {
    const reserved = Number(document.getElementById('reserved').value);
    const actualInput = document.getElementById('actual');
    if (Number(actualInput.value) > reserved) actualInput.value = String(reserved);
    const actual = Number(actualInput.value);
    document.getElementById('reserved-out').textContent = reserved + ' GB';
    document.getElementById('actual-out').textContent = actual + ' GB';
    const bill = F.memoryBill(reserved, actual);
    const out = document.getElementById('bill-out');
    if (!bill.ok) {
      out.textContent = bill.reason === 'cap'
        ? 'Above the 32 GB cap.'
        : 'Actual use cannot sit above the reservation.';
      return;
    }
    if (bill.rule === 'actual') {
      out.textContent = 'Billed ' + bill.billedGb + ' GB, the memory actually in use. The article’s rule up to 16 GB. Reserved ' + reserved + ' GB is not the bill.';
      return;
    }
    out.textContent = 'In use ' + actual + ' GB, inside the 32 GB cap, and above 16 GB. The article does not give that price. Simulated silence, not a zero.';
  }

  document.getElementById('ready').addEventListener('input', paintClocks);

  document.getElementById('checkpoint').addEventListener('click', function () {
    F.checkpoint(yard);
    say('Checkpoint taken. The next forks share these pages.');
    render();
  });

  document.getElementById('fork').addEventListener('click', function () {
    const made = F.forkAgent(yard);
    if (!made.ok) {
      say('Checkpoint first.');
      return;
    }
    selected = made.agent.id;
    say(made.agent.name + ' forked. Provision wait ' + made.timing.sec + ' s (' + made.timing.source + '). Pages match the checkpoint.');
    render();
  });

  document.getElementById('provision').addEventListener('click', function () {
    const seconds = Number(ready.value);
    const start = function () {
      const made = F.coldStart(yard, null, seconds);
      selected = made.agent.id;
      say(made.agent.name + ' cold boot ' + made.timing.sec.toFixed(1) + ' s: 1 + 0.5 + 5 + ' + seconds + ', from the article.');
      render();
    };
    if (reduce) {
      start();
      return;
    }
    const button = document.getElementById('provision');
    button.disabled = true;
    let left = 8;
    button.textContent = 'Provisioning…';
    if (coldTimer) clearInterval(coldTimer);
    coldTimer = setInterval(function () {
      left -= 1;
      if (left <= 0) {
        clearInterval(coldTimer);
        button.disabled = false;
        button.textContent = 'Provision a Machine';
        start();
      }
    }, 80);
  });

  document.getElementById('idle').addEventListener('click', function () {
    const agent = needAgent();
    if (!agent) return;
    F.idle(agent);
    say(agent.name + ' is asleep. The websocket is down.');
    render();
  });

  document.getElementById('message').addEventListener('click', function () {
    const agent = needAgent();
    if (!agent) return;
    const result = F.deliver(agent, {
      monthsGone: document.getElementById('months').checked,
      generation: document.getElementById('generation').value,
    });
    if (!result.wake) {
      say(agent.name + ' was awake. The telegram rode the open websocket.');
    } else {
      say(agent.name + ' woke via ' + result.wake + ' in ' + result.ms + ' ms (' + result.source + '). ' + result.mechanism + '.');
    }
    render();
  });

  document.getElementById('cron').addEventListener('click', function () {
    const agent = needAgent();
    if (!agent) return;
    const result = F.cron(agent);
    say(result.woke
      ? agent.name + ' woke for cron in ' + result.ms + ' ms (simulated). The article says Sprites now have cron.'
      : agent.name + ' was already awake when cron fired.');
    render();
  });

  document.getElementById('write-note').addEventListener('click', function () {
    const agent = needAgent();
    if (!agent) return;
    const note = document.getElementById('note').value;
    const result = F.remember(yard, agent, note);
    document.getElementById('db-out').textContent = result.ok
      ? agent.name + ' copied the SQLite page. Rows: ' + result.rows.join(' | ')
      : 'Write a note first.';
    if (result.ok) document.getElementById('note').value = '';
    render();
  });

  function reportRead(agent, dbId, label) {
    const result = F.readDb(yard, agent, dbId);
    const out = document.getElementById('db-out');
    if (!result.ok) {
      out.textContent = agent.name + ' cannot read ' + label + '. ' + result.reason + '. Scope is ' + agent.connector.scope + ', and the keys are outside the VM.';
      return;
    }
    out.textContent = agent.name + ' read ' + (result.own ? 'its own' : 'the scoped') + ' database. Rows: ' + (result.rows.length ? result.rows.join(' | ') : '(empty)') + '.';
  }

  document.getElementById('read-own').addEventListener('click', function () {
    const agent = needAgent();
    if (!agent) return;
    reportRead(agent, agent.db.id, 'its database');
  });

  document.getElementById('read-other').addEventListener('click', function () {
    const agent = needAgent();
    if (!agent) return;
    const other = otherThan(agent);
    if (!other) {
      document.getElementById('db-out').textContent = 'Fork or provision a second sprite first.';
      return;
    }
    reportRead(agent, other.db.id, other.name + '’s database');
  });

  document.getElementById('widen').addEventListener('click', function () {
    const agent = needAgent();
    if (!agent) return;
    const other = otherThan(agent);
    const asked = other ? other.db.id : 'db-somewhere';
    const result = F.widenFromInside(agent, asked);
    document.getElementById('db-out').textContent = 'Refused. ' + result.reason + '. Scope stayed ' + result.scope + '.';
  });

  document.getElementById('retarget').addEventListener('click', function () {
    const agent = needAgent();
    if (!agent) return;
    const other = otherThan(agent);
    if (!other) {
      document.getElementById('db-out').textContent = 'Fork or provision a second sprite first.';
      return;
    }
    F.setScope(agent, other.db.id);
    document.getElementById('db-out').textContent = 'The control plane pointed ' + agent.name + ' at ' + other.name + '’s database. Keys still outside the VM. That is the operator’s choice, down to a single database.';
    render();
  });

  document.getElementById('restore').addEventListener('click', function () {
    const agent = needAgent();
    if (!agent) return;
    F.setScope(agent, agent.db.id);
    document.getElementById('db-out').textContent = agent.name + ' is scoped to its own database again.';
    render();
  });

  document.getElementById('grow').addEventListener('click', function () {
    const counts = F.scaleTo(yard, F.counts(yard).total + 1000);
    say('Fleet ' + counts.total.toLocaleString('en-US') + '. The new thousand are sleeping. Simulated counter, not a thousand VMs.');
    render();
  });

  document.getElementById('claim').addEventListener('click', function () {
    const counts = F.scaleTo(yard, F.FIGURES.instances.atLeast);
    say('Counter set to the post’s ' + counts.total.toLocaleString('en-US') + ' instances. The article’s figure is stars, not this.');
    render();
  });

  document.getElementById('reserved').addEventListener('input', paintBill);
  document.getElementById('actual').addEventListener('input', paintBill);

  render();
})();
