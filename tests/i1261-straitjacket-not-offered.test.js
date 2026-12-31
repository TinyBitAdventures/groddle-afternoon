/**
 * I1261 (Austin 2026-12-30): the Straitjacket is hidden from new picks: the Coat list, its search, Random and
 * the clothing maker's list. Whoever wears it, or keeps it in a saved outfit, keeps it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOT_OFFERED, catalogItem, expandCatalog, normalizeVectorFields, offeredArticles, randomVectorFields } from '../public/js/avatar-looks.js?v=7acfdd8b';
import { filterOptions } from '../public/js/avatar-tiles.js?v=31669b07';
import { mulberry32 } from '../public/js/npc-glitch-looks.js?v=f5c05059';
import { SECTION, wardrobeArticles } from '../tools/encyclopedia/wardrobe.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const catalog = expandCatalog(JSON.parse(read('public/assets/avatar/catalog.json')));
const COAT = 'straight_jacket';

describe('I1261: the Straitjacket', () => {
  it('is out of the Coat list and its search, and stays there for whoever wears it', () => {
    const coats = catalog.types.coat;
    assert.ok(catalogItem(catalog, 'coat', COAT), 'the art stays');
    const mine = offeredArticles('coat', coats, 'star_hoodie');
    assert.equal(mine.length, coats.length - 1);
    assert.deepEqual(filterOptions(mine, 'strait').map((o) => o.name), []);
    assert.equal(offeredArticles('coat', coats, COAT).length, coats.length);
    assert.equal(offeredArticles('hat', catalog.types.hat), catalog.types.hat);
  });

  it('a saved outfit keeps it', () => {
    assert.equal(normalizeVectorFields({ outfit: { coat: COAT } }, catalog).outfit.coat, COAT);
  });

  it('Random never gives it, and every other random look is as it was', () => {
    const at = catalog.types.coat.findIndex((c) => c.name === COAT);
    let coats = 0;
    for (let seed = 1; seed < 6000; seed += 1) {
      const got = randomVectorFields(catalog, mulberry32(seed));
      assert.notEqual(got.outfit.coat, COAT);
      if (got.outfit.coat === catalog.types.coat[at + 1].name) coats += 1;
    }
    assert.ok(coats > 0);
  });

  it('the builder and the clothing maker ask the same list', () => {
    const game = read('public/game.js');
    assert.equal((game.match(/offeredArticles\(/g) || []).length, 2);
    assert.match(read('public/clothing-maker/reskin-panel.js'), /offeredArticles\(draft\.slot,/);
  });

  it('its Encyclopedia page says so', () => {
    const all = wardrobeArticles();
    const gone = all.filter((x) => !x.offered);
    assert.deepEqual(gone.map((x) => x.name), NOT_OFFERED.coat);
    const kit = { band: (id, h, body) => `<h2>${h}</h2>${body}`, entryHead: () => '' };
    const page = (x) => SECTION.page({ wd: x, icon: null }, { href: () => '#', img: () => '' }, { kit });
    assert.match(page(gone[0]), /<h2>No longer offered<\/h2><p>This one is Glitch’s own, but Groddle no longer offers it/);
    assert.match(page(all.find((x) => x.name === 'star_hoodie')), /<h2>Wear it: Wardrobe in the game<\/h2>/);
  });
});
