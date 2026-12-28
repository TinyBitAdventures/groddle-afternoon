/**
 * #1296: Wardrobe search aliases so searching "santa" or "glitchmas" finds Elven hat
 * (which holds the four Glitchmas/Santa variants 1295, 1309, 1310, 1311) and other
 * seasonal items whose names use alternate words.
 *
 * Run: node --test tests/wardrobe-search-aliases-1296.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SEARCH_ALIASES, START_COLOURWAY, filterOptions, pickPart } from '../public/js/avatar-tiles.js?v=0b399b65';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/avatar/catalog.json'), 'utf8'));

describe('#1296: Wardrobe search aliases', () => {
  const hats = [{ name: 'none', label: 'None' }, ...catalog.types.hat.map((a) => ({ name: a.name, label: a.label }))];
  const shirts = [{ name: 'none', label: 'None' }, ...catalog.types.shirt.map((a) => ({ name: a.name, label: a.label }))];

  it('searching "santa", "santa hat", "glitchmas", "christmas", "antlers", or "holly" surfaces Elven hat', () => {
    assert.ok(Array.isArray(SEARCH_ALIASES.elven_boy_hat));
    for (const q of ['santa', 'Santa Hat', 'glitchmas', 'christmas', 'antlers', 'holly']) {
      const hits = filterOptions(hats, q).map((o) => o.name);
      assert.ok(hits.includes('elven_boy_hat'), `query "${q}" should surface elven_boy_hat, got [${hits.join(', ')}]`);
    }
  });

  it('searching "glitchmas" in shirts surfaces the Xmas / Candy cane sweaters', () => {
    const hits = filterOptions(shirts, 'glitchmas').map((o) => o.name);
    for (const cls of ['xmas_sweater', 'Candy_Cane_Sweater', 'Xmas_Tree_Sweater', 'Xmas_Yeti_Sweater', 'Xmas_RainPiggy_Sweater']) {
      assert.ok(hits.includes(cls), `expected ${cls} in glitchmas shirt search`);
    }
  });

  it('plain words find the flip flops and the sandals, and "beach" finds something to wear in every part (#1954)', () => {
    const of = (type) => [{ name: 'none', label: 'None' }, ...catalog.types[type].map((a) => ({ name: a.name, label: a.label }))];
    const hits = (type, q) => filterOptions(of(type), q).map((o) => o.name);
    for (const q of ['flip', 'flip flop', 'Flip Flops', 'flip-flop', 'flipflop', 'havaianas', 'sandal']) assert.ok(hits('shoes', q).includes('havaianas'), q);
    assert.ok(hits('shoes', 'sandals').length >= 7);
    for (const type of ['hat', 'glasses', 'shirt', 'pants', 'dress', 'skirt', 'shoes']) assert.ok(hits(type, 'beach').length >= 1, type);
    for (const s of hits('shoes', 'sandals').filter((n) => n.endsWith('sandals'))) assert.ok(hits('shoes', 'beach').includes(s), s);
    // Every word is on a piece the wardrobe has.
    const all = new Set(Object.values(catalog.types).flat().map((a) => a.name));
    for (const name of Object.keys(SEARCH_ALIASES)) assert.ok(all.has(name), name);
  });

  it('#1954: the Cat set has one name for everybody, and the old one still finds it', () => {
    const labels = { hat: 'Cat mask', shirt: 'Cat top', pants: 'Cat pants', shoes: 'Cat boots' };
    for (const [type, label] of Object.entries(labels)) {
      const list = catalog.types[type].map((a) => ({ name: a.name, label: a.label }));
      assert.equal(list.filter((o) => o.label === label).length, 1, label);
      for (const q of ['ladycat', 'lady cat']) assert.ok(filterOptions(list, q).some((o) => o.label === label), `${q} ${type}`);
    }
  });

  it('#1954: glitter pants start in black when picked; a look saved without a color keeps the first', () => {
    const variants = catalog.types.pants.find((a) => a.name === 'glitter_pants').variants;
    assert.equal(variants[START_COLOURWAY['pants/glitter_pants']].id, 1220);
    const look = pickPart({ outfit: { pants: 'cargo_shorts' }, variant: { pants: 1, shirt: 3 } }, 'pants', 'glitter_pants');
    assert.deepEqual(look.variant, { pants: 2, shirt: 3 });
    assert.deepEqual(pickPart(look, 'pants', 'cargo_shorts').variant, { shirt: 3 }, 'another pair starts in its own first color');
    assert.equal(pickPart({}, 'pants', 'glitter_pants').variant.pants, 2);
  });

  it('does not return None or break normal label/name matching', () => {
    assert.deepEqual(filterOptions(hats, 'none'), []);
    assert.ok(filterOptions(hats, 'Elven').some((o) => o.name === 'elven_boy_hat'));
    assert.equal(filterOptions(hats, '').length, hats.length);
  });
});
