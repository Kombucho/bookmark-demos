// Spells the number of demo cards and checks the index and the readme
// use that same word. The count comes from the links, not from a fixed phrase.

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function spell(count) {
  const n = count | 0;
  if (n < 0 || n > 199 || n !== count) {
    throw new RangeError('catalog count ' + count + ' is outside 0–199');
  }
  if (n >= 100) {
    const rest = n - 100;
    if (!rest) return 'one hundred';
    return 'one hundred ' + spell(rest);
  }
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one ? TENS[ten] + '-' + ONES[one] : TENS[ten];
}

function catalogLabel(count) {
  const words = spell(count);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function demoCards(index) {
  return index.match(/href="[a-z0-9-]+-demo\/"/g) || [];
}

function readmeEntries(readme) {
  return readme.match(/^- \[[^\]]+\]\([a-z0-9-]+-demo\/\)/gm) || [];
}

function assertCatalogCount(assert, index, readme) {
  const cards = demoCards(index);
  const entries = readmeEntries(readme);
  assert.equal(cards.length, entries.length, cards.length + ' index cards, ' + entries.length + ' readme entries');
  assert.ok(cards.length >= 20, 'expected the catalog to list the demos');
  const label = catalogLabel(cards.length);
  assert.match(index, new RegExp('>' + label + ' tools<'));
  assert.match(index, new RegExp(label + ' browser tools'));
  assert.match(readme, new RegExp('^' + label + ' static tools:', 'm'));
}

module.exports = {
  spell: spell,
  catalogLabel: catalogLabel,
  demoCards: demoCards,
  readmeEntries: readmeEntries,
  assertCatalogCount: assertCatalogCount,
};
