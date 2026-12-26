/**
 * Light the Glitchmas Tree, slice 3 (G1375): every helper's own ornament on the town tree, named on
 * hover, in one of the tree's red ornament spots by a seed both the game and the server use
 * (js/glitchmas-tree.js hungSeed / hungFor, groddle-afternoon-server glitchmas_tree.go treeHang); the
 * String of Lights wound round a home keepsake (js/glitchmas-keepsake.js); pack 2's E swags on the
 * trimmed tree.
 * Run: node --test tests/glitchmas-tree-slice3.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  HUNG_MAX,
  HUNG_ORNAMENTS,
  HUNG_STEP,
  LIGHTER_ART,
  ORNAMENT_SPOTS,
  TINSEL,
  TREE_TEXT,
  hungFor,
  hungSeed,
  normalizeHung,
  treeArt,
} from '../public/js/glitchmas-tree.js?v=ac718de1';
import { KEEPSAKE_ART, KEEPSAKE_CLASS, KEEPSAKE_ICON, KEEPSAKE_ITEM, KEEPSAKE_TEXT, STRING_BULB_ART, STRING_CLASS, STRING_COLOURS, STRING_ITEM, STRING_SPOTS, STRING_TEXT, keepsakeStrung } from '../public/js/glitchmas-keepsake.js?v=d540a171';
import { normalizeHomeDecorState } from '../public/js/home-decor.js?v=0b969a9a';
import { ITEM_CATALOG, countItem, ensureItem } from '../public/js/inventory.js?v=f2b875a0';
import { VERB_PACK_STRING, glitchmasKeepsakeFeature } from '../public/js/features/glitchmas-keepsake-feature.js?v=5fab22d1';
import { homesFeature } from '../public/js/features/homes-feature.js?v=5e81c32d';
import { tradeRefusal } from '../public/js/tradeable.js?v=8d4b8b64';

const root = join(import.meta.dirname, '..');
const pub = (p) => join(root, 'public', p);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

describe('every helper\'s own ornament', () => {
  it('takes the red ornaments\' spots, so the tree is never more crowded; pack 1\'s A colours', () => {
    assert.equal(HUNG_MAX, ORNAMENT_SPOTS.length);
    assert.equal(gcd(HUNG_STEP, HUNG_MAX), 1, 'every spot is tried once');
    for (const v of HUNG_ORNAMENTS) assert.ok(existsSync(pub(LIGHTER_ART(v))), v);
  });

  it('the seed is the server\'s (glitchmas_tree_test.go TestTreeHungSeedMatchesTheGame)', () => {
    assert.equal(hungSeed('xmas-tree-2026', 0), 299366608);
    assert.equal(hungSeed('xmas-tree-2026', 99999), 3597401599);
    assert.deepEqual(hungFor('xmas-tree-2026', 7), { v: 1, spot: 9 });
    assert.deepEqual(hungFor('xmas-tree-2026', 1), { v: 3, spot: 3 });
    const go = join(process.env.GRODDLE_SERVER_DIR || join(root, '..', 'groddle-afternoon-server'), 'glitchmas_tree.go');
    if (existsSync(go)) {
      const src = readFileSync(go, 'utf8');
      assert.match(src, new RegExp(`treeHungSpots\\s+= ${HUNG_MAX}\\b`));
      assert.match(src, new RegExp(`treeHungVariants = ${HUNG_ORNAMENTS.length}\\b`));
      assert.match(src, new RegExp(`treeHungStep\\s+= ${HUNG_STEP}\\b`));
    }
  });

  it('a stable spot per player: the next free one in their own order, -1 when all are taken', () => {
    const taken = new Set();
    const spots = [];
    for (let id = 1; id <= HUNG_MAX; id++) {
      const { spot } = hungFor('xmas-tree-2026', id, taken);
      assert.ok(spot >= 0 && !taken.has(spot));
      taken.add(spot);
      spots.push(spot);
    }
    assert.equal(new Set(spots).size, HUNG_MAX);
    assert.equal(hungFor('xmas-tree-2026', 999, taken).spot, -1);
    assert.deepEqual(hungFor('xmas-tree-2026', 5), hungFor('xmas-tree-2026', 5), 'the same on every screen');
  });

  it('takes the server\'s list, checked: named, one per spot, a known variant', () => {
    const out = normalizeHung([{ id: 1, name: 'A', v: 0, spot: 3 }, { id: 2, name: 'B', v: 1, spot: 3 }, { id: 3, name: '', v: 0, spot: 4 },
      { id: 4, name: 'D', v: 9, spot: 5 }, { id: 5, name: 'E', v: 2, spot: 22 }, { id: 6, name: 'F', v: 3, spot: 21 }]);
    assert.deepEqual(out.map((o) => o.id), [1, 6]);
    assert.deepEqual(normalizeHung('x'), []);
  });

  it('the names on hover read plainly', () => {
    assert.equal(TREE_TEXT.hungName('Holly'), 'Holly\'s ornament');
    assert.equal(TREE_TEXT.topName('Holly', 0), 'Holly, the top helper');
    const src = readFileSync(pub('js/features/glitchmas-tree-feature.js'), 'utf8');
    assert.match(src, /sp\.on\('pointerover'/);
    assert.match(src, /sp\.on\('pointertap'/, 'a tap names it on a phone');
  });
});

describe('the String of Lights', () => {
  it('an item of its own, never sold or traded, with pack 1\'s D icon', () => {
    ensureItem(STRING_CLASS, { ...STRING_ITEM, tags: [...STRING_ITEM.tags] });
    assert.equal(ITEM_CATALOG[STRING_CLASS].label, 'String of Lights');
    assert.ok(tradeRefusal(STRING_CLASS));
    assert.equal(STRING_ITEM.sellable, false);
    assert.ok(existsSync(pub(STRING_ITEM.icon)));
  });

  it('hangs 21 bulbs on the keepsake\'s garlands, inside the tree, each colour\'s art on disk', () => {
    assert.equal(STRING_SPOTS.length, 21);
    for (const p of STRING_SPOTS) {
      assert.ok(Math.abs(p.x) < KEEPSAKE_ART.w / 2 && p.y < 0 && -p.y < KEEPSAKE_ART.h, `${p.x},${p.y}`);
    }
    for (const c of STRING_COLOURS) for (const on of [true, false]) assert.ok(existsSync(pub(STRING_BULB_ART(c, on))), `${c} ${on}`);
  });

  it('a placed keepsake keeps it with the house; nothing else does', () => {
    const st = normalizeHomeDecorState({ placed: [{ id: 1, classTsid: KEEPSAKE_CLASS, x: 300, strung: true }, { id: 2, classTsid: KEEPSAKE_CLASS, x: 600, strung: 1 }] });
    const rows = Object.fromEntries(st.placed.map((r) => [r.id, r]));
    assert.equal(keepsakeStrung(rows[1]), true);
    assert.equal(rows[2].strung, undefined);
  });

  it('a lit tree\'s helpers get one with the keepsake; the verbs wind it on and take it down', () => {
    const tree = readFileSync(pub('js/features/glitchmas-tree-feature.js'), 'utf8');
    assert.match(tree, /if \(wasLit\) \{\s*ensureItem\(STRING_CLASS[^]*?addItem\(engine\.inv, STRING_CLASS, 1\)/);
    const feat = readFileSync(pub('js/features/glitchmas-keepsake-feature.js'), 'utf8');
    assert.match(feat, /removeItem\(engine\.inv, STRING_CLASS, 1\)/);
    assert.match(feat, /addItem\(engine\.inv, STRING_CLASS, 1\)/);
    assert.match(TREE_TEXT.keepsakeString, /String of Lights/);
    assert.doesNotMatch(`${STRING_ITEM.desc} ${TREE_TEXT.keepsakeString} ${TREE_TEXT.keepsakeStringWhere} ${KEEPSAKE_ITEM.desc}`, /—/);
  });
});

describe('garland', () => {
  it('pack 2\'s E swags hang on the trimmed tree (one per arc), in the art set the game ships', () => {
    assert.ok(TINSEL.length >= 3);
    const art = treeArt('grok');
    assert.equal(typeof art.tinsel, 'function', 'the grok set has the swags');
    for (let e = 0; e < 3; e++) assert.ok(existsSync(pub(art.tinsel(e))), art.tinsel(e));
    const src = readFileSync(pub('js/features/glitchmas-tree-feature.js'), 'utf8');
    assert.match(src, /view\.trim\.visible = st\.stage >= 2;/);
    assert.match(src, /trim\.addChild\(tinsel, \.\.\.ornaments, \.\.\.tops\)/);
  });
});

/**
 * lights1212: a player looked for the lights in the pack and in Decorate ("I can't seem to place the
 * lights in either decorate or regular mode"); they went on only from the placed tree's own menu. The
 * String of Lights' pack card now has String round your tree, and the keepsake's card Place in house.
 */
describe('the String of Lights from the pack (lights1212)', () => {
  /** Your own room on show (homes-feature _state), its keepsakes at world x `xs` (`strung` ids strung), the avatar at `px`. */
  function room({ xs = [], strung = [], mode = null, inHome = true, px = 0, strings = 1 } = {}) {
    const placed = xs.map((x, i) => ({ id: i + 1, classTsid: KEEPSAKE_CLASS, slot: 'floor', x, y: 620, ...(strung.includes(i + 1) ? { strung: true } : {}) }));
    const views = new Map(placed.map((r) => [r.id, { x: r.x, y: r.y, parent: { x: 0 } }]));
    const log = [];
    ensureItem(STRING_CLASS, { ...STRING_ITEM, tags: [...STRING_ITEM.tags] });
    const engine = {
      inv: strings ? { [STRING_CLASS]: strings } : {},
      player: { x: px, y: 620 },
      homeContext: () => ({ inHome }),
      save: () => log.push('save'),
      pushActivity: (t) => log.push(t),
      playSound: () => {},
      updateHud: () => {},
      toast: (t) => log.push(`toast:${t}`),
      setData: () => {},
    };
    const real = homesFeature._state;
    homesFeature._state = () => ({ scene: { room: 'interior', construction: false, furnitureViews: views }, decor: { placed }, mode });
    return { engine, placed, log, done: () => { homesFeature._state = real; } };
  }
  const verb = (engine) => glitchmasKeepsakeFeature.packVerbs(STRING_CLASS, engine)?.[0];

  it('says what to do in plain words: no em dashes, the tree\'s own verb named', () => {
    const words = [STRING_TEXT.packVerb, STRING_TEXT.packTip, STRING_TEXT.packNoTree(false), STRING_TEXT.packNoTree(true), STRING_TEXT.packDecorating, STRING_TEXT.packAllStrung, KEEPSAKE_TEXT.placeTip, KEEPSAKE_TEXT.placeAway];
    for (const w of words) assert.doesNotMatch(w, /[—–]/, w);
    assert.equal(STRING_TEXT.packVerb, 'String round your tree');
    assert.equal(STRING_TEXT.packNoTree(false), `Set up your Glitchmas Tree at home, then click it and choose ${KEEPSAKE_TEXT.stringOn}.`);
    assert.match(STRING_TEXT.packNoTree(true), /then tap it/, 'a phone taps');
    assert.match(KEEPSAKE_TEXT.placeAway, /Decorate/);
  });

  it('only on the String of Lights\' card, and only while you carry one', () => {
    const r = room({ xs: [300] });
    try {
      assert.equal(glitchmasKeepsakeFeature.packVerbs(KEEPSAKE_CLASS, r.engine), null);
      assert.equal(glitchmasKeepsakeFeature.packVerbs('apple', r.engine), null);
      r.engine.inv = {};
      assert.equal(verb(r.engine), undefined);
    } finally { r.done(); }
  });

  it('away from home, or no tree in the room: shown, locked, saying what to do', () => {
    for (const r of [room({ xs: [300], inHome: false }), room({ xs: [] })]) {
      try {
        const v = verb(r.engine);
        assert.equal(v.id, VERB_PACK_STRING);
        assert.equal(v.label, STRING_TEXT.packVerb);
        assert.equal(v.enabled, false);
        assert.equal(v.reason, STRING_TEXT.packNoTree(false));
        assert.equal(v.tooltip, v.reason);
        assert.equal(v.first, true, 'the card\'s first row');
        assert.equal(glitchmasKeepsakeFeature.runPackVerb(STRING_CLASS, VERB_PACK_STRING, r.engine), true);
        assert.equal(countItem(r.engine.inv, STRING_CLASS), 1, 'nothing taken');
        assert.deepEqual(r.log, [`toast:${STRING_TEXT.packNoTree(false)}`]);
      } finally { r.done(); }
    }
  });

  it('in Decorate with a tree placed: close Decorate first', () => {
    const r = room({ xs: [300], mode: 'decorate' });
    try {
      assert.equal(verb(r.engine).enabled, false);
      assert.equal(verb(r.engine).reason, STRING_TEXT.packDecorating);
    } finally { r.done(); }
  });

  it('at home: winds it round the nearest tree with no string yet, as String the lights does (same save, same line)', () => {
    const r = room({ xs: [200, 700, 1400], strung: [2], px: 760, strings: 2 });
    try {
      const v = verb(r.engine);
      assert.equal(v.enabled, true);
      assert.equal(v.reason, '');
      assert.equal(v.tooltip, STRING_TEXT.packTip);
      assert.equal(glitchmasKeepsakeFeature.runPackVerb(STRING_CLASS, VERB_PACK_STRING, r.engine), true);
      assert.equal(keepsakeStrung(r.placed[0]), true, 'tree 1 (540 away) before tree 3 (640 away); tree 2 had one');
      assert.equal(keepsakeStrung(r.placed[2]), false);
      assert.equal(countItem(r.engine.inv, STRING_CLASS), 1, 'one String out of the pack');
      assert.deepEqual(r.log, ['save', KEEPSAKE_TEXT.strungLine]);
      glitchmasKeepsakeFeature.runPackVerb(STRING_CLASS, VERB_PACK_STRING, r.engine);
      assert.equal(keepsakeStrung(r.placed[2]), true);
      assert.equal(countItem(r.engine.inv, STRING_CLASS), 0);
      r.engine.inv[STRING_CLASS] = 1;
      assert.equal(verb(r.engine).enabled, false);
      assert.equal(verb(r.engine).reason, STRING_TEXT.packAllStrung, 'every tree here has one');
      assert.equal(glitchmasKeepsakeFeature.runPackVerb('apple', VERB_PACK_STRING, r.engine), false);
      assert.equal(glitchmasKeepsakeFeature.runPackVerb(STRING_CLASS, 'other', r.engine), false);
    } finally { r.done(); }
  });

  it('the keepsake\'s own card: Place in house, which says it goes in with Decorate; its Decorate tile shows its icon', () => {
    ensureItem(KEEPSAKE_CLASS, { ...KEEPSAKE_ITEM, tags: [...KEEPSAKE_ITEM.tags] });
    const engine = { inv: { [KEEPSAKE_CLASS]: 1 } };
    const [place] = homesFeature.packVerbs(KEEPSAKE_CLASS, engine);
    assert.equal(place.id, 'place_furniture');
    assert.equal(place.label, 'Place in house');
    assert.equal(place.enabled, false, 'outside the house');
    assert.equal(place.reason, KEEPSAKE_TEXT.placeAway);
    assert.equal(place.tooltip, KEEPSAKE_TEXT.placeTip);
    assert.deepEqual(homesFeature.packVerbs(KEEPSAKE_CLASS, { inv: {} }), [], 'none without one');
    const src = readFileSync(pub('js/features/homes-feature.js'), 'utf8');
    assert.match(src, /FURNITURE_CATALOG\[classTsid\] \|\| classTsid === MADE_CASE \|\| classTsid === REFRIGERATOR_CLASS \|\| classTsid === KEEPSAKE_CLASS\) \|\| scene\?\.room !== 'interior'/, 'runPackVerb takes it');
    assert.match(src, /row\.classTsid === KEEPSAKE_CLASS \? KEEPSAKE_ICON : `assets\/sprites\/icons\//, 'no icons/glitchmas_tree.webp: its own icon');
    assert.equal(existsSync(pub('assets/sprites/icons/glitchmas_tree.webp')), false);
    assert.ok(existsSync(pub(KEEPSAKE_ICON)));
  });

  it('homelights: its Drop says to choose Place in house on its card, in plain words; nothing else\'s', () => {
    ensureItem(KEEPSAKE_CLASS, { ...KEEPSAKE_ITEM, tags: [...KEEPSAKE_ITEM.tags] });
    const [place] = homesFeature.packVerbs(KEEPSAKE_CLASS, { inv: { [KEEPSAKE_CLASS]: 1 } });
    const why = glitchmasKeepsakeFeature.packDropBlockReason(KEEPSAKE_CLASS);
    assert.equal(why, KEEPSAKE_TEXT.noDrop);
    assert.ok(why.includes(`Choose ${place.label} on its card`), why);
    assert.doesNotMatch(why, /[—–]/);
    assert.equal(glitchmasKeepsakeFeature.packDropBlockReason(STRING_CLASS), null, 'the String keeps the general line');
    assert.equal(glitchmasKeepsakeFeature.packDropBlockReason('paper'), null);
  });
});
