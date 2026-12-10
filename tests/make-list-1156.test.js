/**
 * #1156 (root R16): a fresh Frying Pan's Make window showed 1 of its 7 known recipes, because
 * "Can make now" started ticked and was never remembered, so new players thought they knew none.
 * Glitch had no filter: it listed every known recipe (MakingDialog.as 166), the ones you could not
 * make greyed (MakingRecipeUI.as 90-98). Austin's ruling (2026-12-10): "Unticked, makeable first,
 * rest greyed"; the box stays for anyone who wants it and remembers their choice (idea I416).
 * Run: node --test tests/make-list-1156.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeHiddenLine } from '../public/js/making.js?v=356b81c1';
import * as pref from '../public/js/make-filter-pref.js?v=35233ae1';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const game = read('public/game.js');
const body = game.slice(game.indexOf('function renderMakePanel()'), game.indexOf('function openMakePanel('));

function memoryStorage(seed = {}) {
  const m = new Map(Object.entries(seed));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

describe('#1156 the Make window lists every recipe by default', () => {
  it('the box starts unticked on both play pages', () => {
    for (const page of ['public/play/index.html', 'public/play/online/index.html']) {
      const box = read(page).match(/<input[^>]*id="make-canmake"[^>]*>/)?.[0] || '';
      assert.ok(box, `${page} has the box`);
      assert.doesNotMatch(box, /\bchecked\b/, `${page}: unticked`);
    }
  });

  it('a player with nothing stored gets the full list (the box unticked)', () => {
    assert.equal(pref.MAKE_CAN_MAKE_DEFAULT, false);
    assert.equal(pref.loadMakeCanMakeOnly(memoryStorage()), false);
    assert.equal(pref.loadMakeCanMakeOnly(null), false, 'no storage');
    assert.equal(pref.loadMakeCanMakeOnly({ getItem() { throw new Error('private window'); } }), false, 'storage that throws');
    assert.equal(pref.loadMakeCanMakeOnly(memoryStorage({ 'groddle.makeCanMakeNow': 'nonsense' })), false);
    assert.match(game, /let makeCanMakeOnly = loadMakeCanMakeOnly\(\);/, 'the state starts from the stored choice');
    assert.doesNotMatch(game, /let makeCanMakeOnly = true;/);
  });

  it('unticked, the list keeps every recipe: the ones you can make now first, the rest greyed', () => {
    // #305's order: what you can make now, then the rest you know, then the ones you don't know yet.
    assert.match(body, /const rank = \(r\) => \(canMakeNow\(r\) \? 0 : knowsRecipe\.get\(r\) \? 1 : 2\);/);
    assert.match(body, /recipes\.sort\(\(a, b\) => rank\(a\) - rank\(b\) \|\| a\.name\.localeCompare\(b\.name\)\);/);
    // Unticked (and no "Show them"), nothing is filtered out.
    assert.match(body, /const makeMode = makeCanMakeOnly \? 'canmake' : makeKnownOnly \? 'known' : 'all';\s*if \(makeMode !== 'all'\) \{/);
    // A recipe you can't make is greyed; one you know says what it is missing.
    assert.match(body, /\+ \(canMake \? '' : ' blocked'\)/);
    assert.match(body, /\+ \(missingLine \? ' known' : ''\)/);
  });

  it('the choice is remembered: ticked stays ticked across reloads, and unticked again too', () => {
    const storage = memoryStorage();
    pref.saveMakeCanMakeOnly(true, storage);
    assert.equal(storage.map.get('groddle.makeCanMakeNow'), 'on');
    assert.equal(pref.loadMakeCanMakeOnly(storage), true);
    pref.saveMakeCanMakeOnly(false, storage);
    assert.equal(storage.map.get('groddle.makeCanMakeNow'), 'off');
    assert.equal(pref.loadMakeCanMakeOnly(storage), false);
    assert.doesNotThrow(() => pref.saveMakeCanMakeOnly(true, { setItem() { throw new Error('full'); } }));
    // The box saves on change, and both Show them buttons untick it for good.
    assert.match(game, /makeCanMakeOnly = Boolean\(event\.target\.checked\);\s*makeKnownOnly = false;\s*\/\/[^\n]*\n\s*saveMakeCanMakeOnly\(makeCanMakeOnly\);/);
    assert.match(body, /\[data-make-show-all\]'\)\?\.addEventListener\('click', \(\) => \{[^}]*saveMakeCanMakeOnly\(false\);/);
    assert.match(body, /\[data-make-show-more\]'\)\.addEventListener\('click', \(\) => \{[^}]*saveMakeCanMakeOnly\(false\);/);
  });

  it('ticked, a note says how many recipes the box leaves out and offers them; unticked, no note', () => {
    assert.deepEqual(makeHiddenLine({ shown: 1, known: 7, all: 7 }), { text: "6 more recipes you know but can't make right now.", knownOnly: true });
    assert.deepEqual(makeHiddenLine({ shown: 1, known: 2, all: 9 }), { text: "1 more recipe you know but can't make right now.", knownOnly: true });
    assert.deepEqual(makeHiddenLine({ shown: 3, known: 3, all: 5 }), { text: "2 more recipes you don't know yet.", knownOnly: false });
    assert.equal(makeHiddenLine({ shown: 4, known: 4, all: 4 }), null, 'nothing left out');
    assert.match(body, /const hidden = makeCanMakeOnly \? makeHiddenLine\(\{ shown: recipes\.length, known: knownCount, all: allRecipes \}\) : null;/);
    assert.match(body, /data-make-show-more>Show them<\/button>/);
    assert.match(body, /makeKnownOnly = hidden\.knownOnly;/);
  });

  it('the box is registered as ours, with the ruling', () => {
    const reg = JSON.parse(read('tools/inventions/inventions.json'));
    const entry = reg.entries.find((e) => e.id === 'make-can-make-now-filter');
    assert.ok(entry, 'registered');
    assert.equal(entry.status, 'kept');
    assert.match(entry.ruling, /2026-12-10/);
    assert.match(entry.ruling, /#1156/);
  });
});
