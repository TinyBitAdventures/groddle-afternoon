/**
 * #2056 (The Catface: a saved outfit showed the base shirt, not her Firefly Guayabera) and #2074 (flask: "the glasses
 * could be put on or taken off like any other clothing and saved to a look"). Austin's pick A on
 * /explainer/dec-29-night-check: every Saved outfit keeps the Made for you piece worn with it (or none), wearing the
 * outfit puts it on or takes it off, its picture shows it, and an owned piece shows in its own Wardrobe tab.
 * An outfit saved before has no `made` and leaves the piece as it is; a piece no longer owned stays off.
 *
 * Run: node --test tests/clothing-sets-made.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  createClothingSets, clothingListLines, normalizeClothingSets, outfitMade, outfitWorn, overwriteClothingSet, saveClothingSet,
} from '../public/js/clothing-sets.js?v=1c13a073';
import { askMade, bindMade } from '../public/js/made-for-you.js?v=e58aa93b';
import { MADE_TEXT, madeForYouFeature, madeTypes, mayWear } from '../public/js/features/made-for-you-feature.js?v=985a78cc';
import { clothingSetsFeature } from '../public/js/features/clothing-sets-feature.js?v=e494b2e2';
import { LAB_COATS } from '../public/js/lab-coats.js?v=96930e6d';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const game = read('public/game.js');
const setsFeature = read('public/js/features/clothing-sets-feature.js');
const shirt = { outfit: { shirt: 'Hawaiian_shirt', pants: 'jeans' } };
const coat = LAB_COATS[0].id;

describe('saved outfits keep their Made for you piece (pure)', () => {
  it('a new outfit and an updated one record the piece, or 0 for none', () => {
    const st = createClothingSets();
    assert.equal(saveClothingSet(st, shirt, 'Firefly', 1, 42).set.made, 42);
    assert.equal(saveClothingSet(st, shirt, 'Plain', 2).set.made, 0);
    overwriteClothingSet(st, 1, shirt, 3, 7);
    assert.equal(st.sets[1].made, 7);
    overwriteClothingSet(st, 1, shirt, 4, 0);
    assert.equal(st.sets[1].made, 0);
    assert.equal(saveClothingSet(st, shirt, 'Bad', 5, -3).set.made, 0);
    assert.equal(saveClothingSet(st, shirt, 'Bad', 6, '12').set.made, 0);
  });

  it('old saves (no made at all) still load, and keep having none recorded; bad values clean to 0', () => {
    const st = normalizeClothingSets({ sets: [{ id: 'a', clothes: shirt }, { id: 'b', clothes: shirt, made: 9 }, { id: 'c', clothes: shirt, made: 'x' }, { id: 'd', clothes: shirt, made: 0 }] });
    assert.equal(st.sets.length, 4);
    assert.equal('made' in st.sets[0], false, 'an old outfit says nothing about pieces');
    assert.equal(st.sets[1].made, 9);
    assert.equal(st.sets[2].made, 0);
    assert.equal(st.sets[3].made, 0);
    // An online save round-trips through JSON.
    assert.deepEqual(normalizeClothingSets(JSON.parse(JSON.stringify(st))), st);
    assert.equal(outfitMade(2 ** 60), 0);
  });

  it('Wearing means the same clothes and the same piece; an old outfit compares its clothes alone', () => {
    const st = createClothingSets();
    saveClothingSet(st, shirt, 'Firefly', 1, 42);
    saveClothingSet(st, shirt, 'Plain', 2, 0);
    const old = normalizeClothingSets({ sets: [{ id: 'o', clothes: shirt }] }).sets[0];
    assert.equal(outfitWorn(st.sets[0], shirt, 42), true);
    assert.equal(outfitWorn(st.sets[0], shirt, 0), false);
    assert.equal(outfitWorn(st.sets[1], shirt, 42), false);
    assert.equal(outfitWorn(st.sets[1], shirt, 0), true);
    assert.equal(outfitWorn(old, shirt, 42), true);
    assert.match(clothingListLines(st, shirt, 42).join('\n'), /1\. Firefly \(wearing\)\n2\. Plain\n/);
  });
});

describe('who may put a piece on (made-for-you-feature mayWear)', () => {
  const answer = { request: { here: true, state: 'kept', kept: 42 }, gifts: [{ id: 3, lines: [{ kind: 'piece', id: 50 }, { kind: 'piece', id: 51 }] }] };
  it('their own kept piece or a set\'s version, online, with the tab on', () => {
    for (const id of [42, 50, 51]) assert.equal(mayWear(id, { shows: true, online: true, answer }), true, id);
    assert.equal(mayWear(43, { shows: true, online: true, answer }), false, 'somebody else\'s, or one taken back');
    assert.equal(mayWear(42, { shows: false, online: true, answer }), false, 'the tab is off');
    assert.equal(mayWear(42, { shows: true, online: false, answer }), false, 'solo has no pieces');
    assert.equal(mayWear(0, { shows: true, online: true, answer }), false);
    assert.equal(mayWear(-1, { shows: true, online: true, answer }), false);
  });
  it('before the site answers it is allowed for now (the site and the realtime server check worn again)', () => {
    assert.equal(mayWear(42, { shows: true, online: true, answer: null }), true);
  });
  it('a Lab coat for a tester only', () => {
    assert.equal(mayWear(coat, { shows: true, tester: true }), true);
    assert.equal(mayWear(coat, { shows: true, tester: false, online: true, answer }), false);
  });
});

describe('a piece\'s slots, and taking it off for the game\'s own clothes', () => {
  it('madeTypes reads the slots a piece fills once it has come', async () => {
    const svg = read('public/clothing-maker/examples/sombrero.svg');
    bindMade({ fetchPiece: async (id) => ({ id, name: 'Sombrero', for: 7, svg }), player: () => 7, shows: () => true, changed: () => {} });
    assert.deepEqual(madeTypes(88), [], 'not here yet');
    await askMade(88);
    assert.deepEqual(madeTypes(88), ['hat']);
    assert.deepEqual(madeTypes(0), []);
  });
  it('the Wardrobe words have no long dashes', () => {
    for (const s of [MADE_TEXT.tiles, MADE_TEXT.tileWear('Firefly Guayabera'), MADE_TEXT.tileOff('Specs'), MADE_TEXT.tileWorn]) assert.doesNotMatch(s, /[–—]/);
  });
});

describe('Saved outfits ask for their piece (clothing-sets-feature, no DOM)', () => {
  const fakeEngine = (wearing) => {
    const asked = [];
    const engine = {
      worn: { outfit: { shirt: 'tee' } },
      get wornLook() { return this.worn; },
      wearLook(v) { this.worn = v; },
      save() {},
      toast() {},
      setData() {},
      query(hook, ...args) {
        if (hook === 'madeForYouWearing') return wearing;
        if (hook === 'madeForYouWear') { asked.push(args[0]); return args[0]; }
        return null;
      },
    };
    return { engine, asked };
  };
  it('saving records the piece on; wearing asks for it back, an old outfit asks nothing', () => {
    clothingSetsFeature._reset();
    const { engine, asked } = fakeEngine(42);
    clothingSetsFeature.restore({ sets: [{ id: 'old', name: 'Old', clothes: shirt }] }, engine);
    assert.equal(clothingSetsFeature.clothingCommand('/clothing save Firefly', engine).ok, true);
    assert.equal(clothingSetsFeature.save().sets[1].made, 42);
    clothingSetsFeature.clothingCommand('/clothing Old', engine);
    assert.deepEqual(asked, [], 'an outfit saved before pieces were kept leaves the piece as it is');
    clothingSetsFeature.clothingCommand('/clothing Firefly', engine);
    assert.deepEqual(asked, [42]);
    const plain = fakeEngine(0);
    clothingSetsFeature.clothingCommand('/clothing save Plain', plain.engine);
    clothingSetsFeature.clothingCommand('/clothing Plain', plain.engine);
    assert.deepEqual(plain.asked, [0], 'an outfit saved with none takes the piece off');
    clothingSetsFeature._reset();
  });

  it('a piece the player does not own is neither drawn nor counted as worn', () => {
    // Solo, not a tester, tab off: nothing goes on.
    assert.equal(madeForYouFeature.madeForYouOwned(coat, { mode: 'solo', param: () => '' }), 0);
    assert.equal(madeForYouFeature.madeForYouWearing({ mode: 'solo', param: () => '' }), 0);
  });
});

describe('wired into the game (static)', () => {
  it('portraits take a checked piece; the Wardrobe tabs show owned pieces; a picked piece of clothing takes one off', () => {
    assert.match(game, /lookPortrait: \(vector, size, pad, made = 0\) => lookPortraitUrl\(vector, size, pad, made\),/);
    assert.match(game, /features\.query\('madeForYouTiles', box, parts\.map\(\(\[t\]\) => t\), engine\);\s*box\.scrollTop = keepScroll;/);
    assert.match(game, /onPick: \(name, colourway\) => \{ features\.query\('madeForYouPicked', type, engine\); setVectorFields/);
  });
  it('outfit pictures draw only a piece the player owns, once it has come', () => {
    assert.match(setsFeature, /engine\?\.query\?\.\('madeForYouOwned', made, engine\)/);
    assert.match(setsFeature, /engine\.query\?\.\('madeForYouReady', made, engine\)/);
    assert.match(setsFeature, /engine\.lookPortrait\?\.\(look, OUTFIT_TILE, 6, piece\)/);
  });
  it('#2056: the builder\'s buttons keep their words whole (Save outfit was cut to "Save outfi")', () => {
    assert.match(setsFeature, /#avatar-panel \.avatar-actions > button \{ flex: none; white-space: nowrap; \}/);
  });
});
