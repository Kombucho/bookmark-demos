(function () {
  const list = document.getElementById('list');
  const verdict = document.getElementById('verdict');
  if (!list || !verdict || !window.Upf) return;

  const title = document.getElementById('verdict-title');
  const summary = document.getElementById('verdict-summary');
  const trace = document.getElementById('trace');
  const ings = document.getElementById('ings');
  const boxes = {
    infant: document.getElementById('ex-infant'),
    medical: document.getElementById('ex-medical'),
    healthy: document.getElementById('ex-healthy'),
    whole: document.getElementById('ex-whole'),
    single: document.getElementById('ex-single'),
  };
  const presetButtons = Array.prototype.slice.call(document.querySelectorAll('[data-preset]'));

  function flags() {
    return {
      infant: boxes.infant.checked,
      medical: boxes.medical.checked,
      healthy: boxes.healthy.checked,
      whole: boxes.whole.checked,
      single: boxes.single.checked,
    };
  }

  function setFlags(next) {
    Object.keys(boxes).forEach(function (key) {
      boxes[key].checked = !!(next && next[key]);
    });
  }

  function markPreset(id) {
    presetButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-preset') === id ? 'true' : 'false');
    });
  }

  function addChip(parent, className, text) {
    const li = document.createElement('li');
    li.className = 'chip ' + className;
    li.textContent = text;
    parent.appendChild(li);
  }

  function render() {
    const result = Upf.evaluate(list.value, flags());
    verdict.className = 'verdict ' + (result.verdict === 'upf' ? 'upf' : result.verdict === 'not' ? 'not' : 'empty');
    title.textContent = result.headline;
    summary.textContent = result.summary;
    trace.replaceChildren();
    result.trace.forEach(function (step) {
      const li = document.createElement('li');
      li.textContent = step;
      trace.appendChild(li);
    });
    ings.replaceChildren();
    result.items.forEach(function (item) {
      const row = document.createElement('li');
      row.className = 'ing';
      const name = document.createElement('p');
      name.textContent = item.text;
      const chips = document.createElement('ul');
      chips.className = 'chips';
      if (!item.hits.length) addChip(chips, 'none', 'No lexicon match');
      item.hits.forEach(function (hit) {
        const kind = hit.prong === 'a' ? 'a' : hit.prong === 'b' ? 'b' : 'note';
        addChip(chips, kind, hit.text);
      });
      row.appendChild(name);
      row.appendChild(chips);
      ings.appendChild(row);
    });
  }

  function applyPreset(id) {
    const found = Upf.preset(id);
    if (!found) return;
    list.value = found.ingredients;
    setFlags(found.exceptions);
    markPreset(id);
    render();
  }

  presetButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      applyPreset(button.getAttribute('data-preset'));
    });
  });
  list.addEventListener('input', function () {
    markPreset('');
    render();
  });
  Object.keys(boxes).forEach(function (key) {
    boxes[key].addEventListener('change', render);
  });

  applyPreset('diet-soda');
})();
