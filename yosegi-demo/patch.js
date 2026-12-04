// Shiritori columns for a typographic patchwork.
// Words stay in this file. Nothing here talks to the network.

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Yosegi = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SMALL = 'ぁぃぅぇぉゃゅょゎ';
  const GAP = 1;
  const PERIOD = 32;

  const ENGLISH = unique(
    `acorn acre after again airship alder almond alpine amber anchor angel angle
animal ankle anthem anvil apex apple apricot apron arch arrow artist aster
astonish astronaut astound attic autumn avenue bacon badger baker banner barley
basin basket bath beach beacon bean bear beaver bed beetle berry birch bird
blade bloom board boat boast book booth boot box branch brass bread breath
brick bridge broccoli brook broom broth brush bucket bud burst butter button
buzz cabin cactus camel canyon carbon carpet carrot castle cat cedar ceiling
chain chair chalk chestnut cinnamon cliff cloth cloud clover coast cobalt
coax coffee coffin coin contrast copper coral cotton cover coyote crab cradle
crane crayon crest crow crystal cup curtain daisy dam dance dawn deer deli
den derail derby desert desk diamond diner dock dog dolphin door dove dragon
drain drawer dream dress drift drum duck dune dust eagle earth east eel egg
elder elm emu era erode erupt essence evening falcon farm fast feather fence
fern field fig fir fire fish fizz flag flax flint flock flood floor flour
flower flute fog forest fox frost fruit fungi garden garlic gate gecko ghost
ginger glacier glass glen goat gold goose gourd grain grape grass grove guest
guitar gulf gully gum harp harvest hawk hazel health heart hedge helix hemlock
heron hill hive honey hood hook horizon horn horse hound house hum hummingbird
ibex ice index indigo ink inlet insect iron island ivory ivy jacket jade jar
jasmine jasper jay jazz jewel joist joy jug juice jungle juniper kangaroo kelp
kernel kettle key kingfisher kite kitten kiwi knoll knot koala lake lamp land
lark laurel leaf lemon lens letter lichen light lilac lily lime linen lion
list lizard lobster locust log loom lotus lynx lyre macaroni magnolia magpie
mallard maple marble marsh meadow melon menu meter mill miner mink mint mist
mole month moon moss moth mountain mouse mouth mud muffin mushroom music nail
napkin nest net newt night north nut oak oasis oar oat ocean octopus olive
onion onyx orchard ore oriole orphan osprey otter oven owl ox oyster paddle
pagoda palm panda pansy paper parrot path peach pear pebble pecan pelican
penguin pepper perch piano pier pigeon pine pitcher plain planet plank plant
plaza plow plover plum pocket pond poplar porch porpoise post pot prairie
prefix primrose puffin pumpkin quartz quest quill quilt rabbit raccoon raft
rail rain raisin rake raven reed reef reindeer resin rest rhinoceros rhino
ribbon rice ridge river road robin rock roof rook room root rope rose rover
ruby rug rush rust saddle saffron sage sail salamander salmon salt sand
sandpiper sapphire sardine sea seal season seed shark sheep shell shrimp
silk silver skate ski sky slate sleet slope snail snake snow soap soil
soldier song soot sparrow sphinx spider spruce squid squirrel stable staff
stag stage stair stamp star starch starling steam steel stem step stick
still stitch stock stone stool store stork storm story stove straw stream
street string stripe study stump sugar summit sun surf swallow swamp swan
swift sycamore table tadpole talon tamarack tangerine tea teak teapot temple
tent terrace terrain terrier thistle thorn thrush thunder thyme tiger timber
toad toast topaz tower trail train tree trellis trout truffle trumpet tulip
tuna tunnel turnip turtle umbrella under valley vanilla vapor veil velvet
vessel vine violin viper vole vulture wader wren wagon walrus wasp water
waterfall wave wax weasel web wedge well whale wheat whelk whimbrel whip
whistle willow wind window winter wisteria wolf wombat wood worm wren xylem
xenon yacht yak yard yarn year yeast yellow yew yield yolk yonder young youth
zebra zenith zero zest zinc zinnia zone zoo`,
    /^[a-z]+$/,
    3
  );

  const KANA = unique(
    `さくら くらい らいおん すいか いかだ かえる るす すずめ めだか かさ さかな なつ
つくえ えんぴつ つめ めがね ねこ こあら らっぱ ぱんだ だいこん うま まくら とり
りんご ごま まつり りす やま みかん つき きりん はな なべ べんり うさぎ ぎんが
がっこう うみ みず ふね そら らくがき きって てがみ みみず ずかん くも もも もり
いぬ ぬいぐるみ えき たまご ごはん おちゃ ちゃわん あさ さる かみ みち ちず すし
しろ ろうそく くま にじ じしゃく いす へび びん ほし しま むし せみ とけい あひる
ゆき きつね かがみ ふくろ ろうか からす あめ はこ こたつ つばめ ひこうき きんぎょ
よる あさひ しゃしん でんしゃ しゃぼん くるま とんぼ ぼうし しんごう ふうせん けいと
のり はし えんそく うた たけ けむり うし しか かに にわ わに にんげん げんき きしゃ
しゃりん きょう きょり ぎゅうにゅう うぐいす すずり りぼん ぼたん たんぽぽ ちょうちょ
ちょきん ぎょうざ ざぶとん かさね ねどこ こども ごりら らくだ だいず ずもう
すだれ れんが がま まつたけ けやき こい いも もみじ じかん まま まめ めん
どうぶつ つかれ れいぞうこ こむぎ たんご まど どあ めいし しかく くぎ ぎん
こめ かみなり らいちょう ぎせい かめ ずきん ねこじゃらし しお おかね つま
めろん げんご ごみ みずうみ みどり どうろ ろば ばら だんす すいとう たんす
ぎょらん らんぷ ぷりん ぽけっと いかり かざん まき きのこ こしょう ちょう
だんご`,
    /^[\u3041-\u3096]+$/,
    2
  ).filter(function (word) { return word[0] !== 'ん'; });

  function unique(text, pattern, minChars) {
    const seen = Object.create(null);
    const out = [];
    String(text).trim().split(/\s+/).forEach(function (word) {
      if (!word || seen[word] || !pattern.test(word)) return;
      if ([...word].length < minChars) return;
      seen[word] = true;
      out.push(word);
    });
    return out;
  }

  function tokens(word, lang) {
    const chars = [...word];
    if (lang !== 'kana') {
      return chars.map(function (ch, i) {
        return { text: ch, start: i, end: i + 1 };
      });
    }
    const out = [];
    chars.forEach(function (ch, i) {
      if (out.length && SMALL.indexOf(ch) !== -1) {
        const prev = out[out.length - 1];
        prev.text += ch;
        prev.end = i + 1;
      } else {
        out.push({ text: ch, start: i, end: i + 1 });
      }
    });
    return out;
  }

  function charCount(word) {
    return [...word].length;
  }

  function headKey(word, n, lang) {
    const parts = tokens(word, lang);
    if (!n || parts.length < n) return '';
    return parts.slice(0, n).map(function (part) { return part.text; }).join('');
  }

  function tailKey(word, n, lang) {
    const parts = tokens(word, lang);
    if (!n || parts.length < n) return '';
    return parts.slice(-n).map(function (part) { return part.text; }).join('');
  }

  function endsChain(word, lang) {
    if (lang !== 'kana') return false;
    const parts = tokens(word, lang);
    return parts.length > 0 && parts[parts.length - 1].text === 'ん';
  }

  function cellsOf(words) {
    if (!words.length) return 0;
    let n = 0;
    words.forEach(function (word) { n += charCount(word); });
    n += (words.length - 1) * GAP;
    return n;
  }

  function hashSeed(text) {
    let h = 2166136261;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function indexLexicon(words, n, lang) {
    const byHead = new Map();
    words.forEach(function (word) {
      const key = headKey(word, n, lang);
      if (!key) return;
      if (!byHead.has(key)) byHead.set(key, []);
      byHead.get(key).push(word);
    });
    return byHead;
  }

  function bandTargets(index, phase, period, minLen, maxLen) {
    const lo = Math.round(Math.min(minLen, maxLen));
    const hi = Math.round(Math.max(minLen, maxLen));
    const span = Math.max(1, period || PERIOD);
    const p = (((index / span) + phase) % 1 + 1) % 1;
    const mid = (lo + hi) / 2;
    const amp = (hi - lo) / 2;
    let upper = Math.round(mid + amp * Math.sin(2 * Math.PI * p));
    if (upper < lo) upper = lo;
    if (upper > hi) upper = hi;
    return { upper: upper, lower: lo + hi - upper, lo: lo, hi: hi };
  }

  function fitLengths(minLen, maxLen, gap, fontSize, height, margin) {
    let lo = Math.round(Math.min(minLen, maxLen));
    let hi = Math.round(Math.max(minLen, maxLen));
    if (hi < lo + 1) hi = lo + 1;
    let g = Math.max(0, Math.round(gap));
    let cell = Math.max(8, Number(fontSize) || 8);
    const inner = Math.max(cell * 4, height - 2 * margin);
    let shrunk = false;
    let avail = Math.floor(inner / cell);
    if (avail < 8) avail = 8;
    if (lo + hi + g > avail) {
      const k = avail / (lo + hi + g);
      lo = Math.max(4, Math.round(lo * k));
      hi = Math.max(lo + 1, Math.round(hi * k));
      g = Math.max(0, avail - lo - hi);
      if (lo + hi + g > avail) {
        hi = Math.max(lo + 1, avail - lo - g);
        g = Math.max(0, avail - lo - hi);
      }
      shrunk = true;
    }
    if ((lo + hi + g) * cell > inner) {
      cell = inner / (lo + hi + g);
      shrunk = true;
    }
    return { lo: lo, hi: hi, gap: g, cell: cell, shrunk: shrunk };
  }

  function choose(rng, list, lang, nEnd, byHead, room, allowEnd) {
    const source = list.slice();
    if (!source.length) return null;
    if (allowEnd && lang === 'kana' && rng() < 0.045) {
      const enders = source.filter(function (word) { return endsChain(word, lang); });
      if (enders.length) return enders[Math.floor(rng() * enders.length)];
    }
    let pool = source.filter(function (word) { return !endsChain(word, lang); });
    if (!pool.length) return null;
    const viable = pool.filter(function (word) {
      const tail = tailKey(word, nEnd, lang);
      return tail && (byHead.get(tail) || []).length > 0;
    });
    if (viable.length) pool = viable;
    if (room > 0) {
      const fit = pool.filter(function (word) {
        return charCount(word) <= Math.max(3, room + 1);
      });
      if (fit.length) pool = fit;
    }
    return pool[Math.floor(rng() * pool.length)];
  }

  function freshPool(words, used, picked, lang, nEnd) {
    const pool = words.filter(function (word) {
      return !used.has(word) && picked.indexOf(word) === -1 && tokens(word, lang).length >= nEnd && !endsChain(word, lang);
    });
    if (pool.length) return pool;
    return words.filter(function (word) {
      return picked.indexOf(word) === -1 && tokens(word, lang).length >= nEnd;
    });
  }

  function fillColumn(rng, words, lang, nEnd, target, prevTail, used) {
    const byHead = indexLexicon(words, nEnd, lang);
    const picked = [];
    let chained = false;
    let broken = false;

    function remember(word) {
      picked.push(word);
      used.add(word);
      if (used.size > words.length * 0.82) {
        used.clear();
        picked.forEach(function (item) { used.add(item); });
      }
    }

    function optionsFor(key) {
      const fresh = (byHead.get(key) || []).filter(function (word) {
        return !used.has(word) && picked.indexOf(word) === -1;
      });
      if (fresh.length) return fresh;
      return (byHead.get(key) || []).filter(function (word) {
        return picked.indexOf(word) === -1;
      });
    }

    if (prevTail) {
      const next = choose(rng, optionsFor(prevTail), lang, nEnd, byHead, target, true);
      if (next) {
        remember(next);
        chained = true;
      } else {
        broken = true;
      }
    }

    if (!picked.length) {
      const next = choose(rng, freshPool(words, used, picked, lang, nEnd), lang, nEnd, byHead, target, false);
      remember(next || words[0]);
    }

    const breaks = [];
    let guard = 0;
    while (cellsOf(picked) < target && guard < 30) {
      guard += 1;
      const last = picked[picked.length - 1];
      const cells = cellsOf(picked);
      const room = target - cells - GAP;
      let next = null;
      if (!endsChain(last, lang)) {
        const key = tailKey(last, nEnd, lang);
        if (key) {
          const candidate = choose(rng, optionsFor(key), lang, nEnd, byHead, room, true);
          if (candidate && candidate !== last) {
            const add = GAP + charCount(candidate);
            if (cells + add > target + 3 && cells >= target * 0.72) break;
            next = candidate;
          }
        }
      }
      if (!next) {
        if (cells >= target * 0.72) break;
        next = choose(rng, freshPool(words, used, picked, lang, nEnd), lang, nEnd, byHead, room, false);
        if (!next || next === last) break;
        const add = GAP + charCount(next);
        if (cells + add > target + 4 && cells >= target * 0.55) break;
        remember(next);
        breaks.push(picked.length - 1);
      } else {
        remember(next);
      }
    }

    const last = picked[picked.length - 1];
    const ended = endsChain(last, lang);
    const opened = Object.create(null);
    breaks.forEach(function (at) { opened[at] = true; });
    const links = [];
    for (let i = 1; i < picked.length; i++) {
      if (opened[i] || endsChain(picked[i - 1], lang)) continue;
      const letters = tailKey(picked[i - 1], nEnd, lang);
      if (letters && letters === headKey(picked[i], nEnd, lang)) {
        links.push({ from: picked[i - 1], to: picked[i], letters: letters });
      }
    }
    return {
      words: picked,
      cells: cellsOf(picked),
      target: target,
      head: headKey(picked[0], nEnd, lang),
      tail: ended ? '' : tailKey(last, nEnd, lang),
      ended: ended,
      chained: chained,
      broken: broken,
      breaks: breaks,
      links: links,
    };
  }

  function glyphRun(words, lang, nEnd, linkIn, linkOut, breaks) {
    const opened = Object.create(null);
    (breaks || []).forEach(function (at) { opened[at] = true; });
    const glyphs = [];
    words.forEach(function (word, wi) {
      const chars = [...word];
      const parts = tokens(word, lang);
      const n = Math.max(0, nEnd | 0);
      const headEnd = parts.slice(0, n).reduce(function (sum, part) { return sum + (part.end - part.start); }, 0);
      const tailStart = chars.length - parts.slice(-n).reduce(function (sum, part) { return sum + (part.end - part.start); }, 0);
      const markHead = (wi > 0 && !opened[wi]) || (wi === 0 && !!linkIn);
      const markTail = (wi < words.length - 1 && !opened[wi + 1]) || (wi === words.length - 1 && !!linkOut);
      chars.forEach(function (ch, i) {
        const head = markHead && i < headEnd;
        const tail = markTail && i >= tailStart;
        let edge = '';
        if (head && tail) edge = 'both';
        else if (head) edge = 'head';
        else if (tail) edge = 'tail';
        glyphs.push({
          ch: ch,
          edge: edge,
          word: word,
          small: SMALL.indexOf(ch) !== -1,
          gap: false,
        });
      });
      if (wi < words.length - 1) {
        glyphs.push({ ch: '', edge: '', word: word, small: false, gap: true, break: !!opened[wi + 1] });
      }
    });
    return glyphs;
  }

  function createLoom(opts) {
    const lang = opts.lang === 'kana' ? 'kana' : 'en';
    const words = lang === 'kana' ? KANA : ENGLISH;
    let nEnd = opts.nEnd | 0;
    if (nEnd < 1) nEnd = 1;
    if (nEnd > 3) nEnd = 3;
    const minLen = Number(opts.minLen);
    const maxLen = Number(opts.maxLen);
    const period = opts.period || PERIOD;
    const seed = String(opts.seed == null ? '20261204' : opts.seed);
    const phase = (hashSeed(seed + ':phase') % 10000) / 10000;
    const rng = mulberry32(hashSeed(seed + ':' + lang + ':' + nEnd + ':' + minLen + ':' + maxLen));
    const used = { upper: new Set(), lower: new Set() };
    const prev = { upper: '', lower: '' };
    let index = 0;

    return {
      lang: lang,
      nEnd: nEnd,
      phase: phase,
      period: period,
      lexicon: words.length,
      next: function () {
        const targets = bandTargets(index, phase, period, minLen, maxLen);
        const column = { index: index, targets: targets };
        ['upper', 'lower'].forEach(function (band) {
          const col = fillColumn(rng, words, lang, nEnd, targets[band], prev[band], used[band]);
          col.restart = index > 0 && !col.chained;
          prev[band] = col.ended ? '' : col.tail;
          column[band] = col;
        });
        index += 1;
        return column;
      },
    };
  }

  return {
    ENGLISH: ENGLISH,
    KANA: KANA,
    GAP: GAP,
    PERIOD: PERIOD,
    tokens: tokens,
    headKey: headKey,
    tailKey: tailKey,
    endsChain: endsChain,
    cellsOf: cellsOf,
    hashSeed: hashSeed,
    bandTargets: bandTargets,
    fitLengths: fitLengths,
    glyphRun: glyphRun,
    createLoom: createLoom,
  };
});
