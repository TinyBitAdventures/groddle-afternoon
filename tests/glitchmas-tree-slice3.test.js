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
} from '../public/js/glitchmas-tree.js?v=f4fd0050';
import { KEEPSAKE_ART, KEEPSAKE_CLASS, KEEPSAKE_ITEM, STRING_BULB_ART, STRING_CLASS, STRING_COLOURS, STRING_ITEM, STRING_SPOTS, keepsakeStrung } from '../public/js/glitchmas-keepsake.js?v=a141706a';
import { normalizeHomeDecorState } from '../public/js/home-decor.js?v=8a907ca5';
import { ITEM_CATALOG, ensureItem } from '../public/js/inventory.js?v=a765eb41';
import { tradeRefusal } from '../public/js/tradeable.js?v=e54cf7bd';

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
