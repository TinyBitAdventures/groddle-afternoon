/**
 * I1114: a shop marks the goods you can't use yet and says why before you pay (StoreDialog.as 548-576 drew
 * store_warning on a shelf button whose item had a warning). Advice only: nothing stops the sale.
 * Run: node --test tests/vendor-warnings-i1114.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shopWarnings } from '../public/js/item-info.js?v=fad3f874';
import { VENDOR_PROFILES } from '../public/js/vendor.js?v=bbd0153d';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const items = JSON.parse(read('assets/content/item-info.json')).items;
const game = read('game.js');
const knows = (...ids) => ({ skill: (id) => ids.includes(id), badge: () => false, has: () => false, level: 1, energy: 100 });

describe('I1114: shop warnings', () => {
  it('names the skill a tool needs, and goes once you know it', () => {
    assert.deepEqual(shopWarnings(items.pick, knows()), ['You need the skill <b>Mining I</b> to use this.']);
    assert.deepEqual(shopWarnings(items.pick, knows('mining_1')), []);
    assert.deepEqual(shopWarnings(items.still, knows()), ['You need the skill <b>Distilling</b> to use this.']);
  });
  it('leaves the tequila joke about low energy to the Info window', () => {
    assert.deepEqual(shopWarnings(items.fancy_pick, { ...knows('mining_1'), energy: 1 }), []);
  });
  it('says nothing for a good with no warning, or before the words have loaded', () => {
    assert.deepEqual(shopWarnings(items.hoe, knows()), []);
    assert.deepEqual(shopWarnings(undefined, knows()), []);
  });
  it('no shop good has more than one, or any markup but the bold', () => {
    for (const profile of Object.values(VENDOR_PROFILES)) {
      for (const { classTsid } of profile.offers || []) {
        const said = shopWarnings(items[classTsid], knows());
        assert.ok(said.length <= 1, classTsid);
        for (const w of said) assert.doesNotMatch(w.replace(/<\/?b>/g, ''), /[<>]/, classTsid);
      }
    }
  });
  it('the mark stands on the Buy shelf only, with its words for a screen reader, and never locks Buy', () => {
    assert.equal(game.match(/'<span class="vendor-warn" aria-hidden="true">!<\/span>'/g).length, 1);
    assert.match(game, /const warnings = isBuy \? vendorWarnings\(vendorSelected\) : \[\];/);
    assert.match(game, /markVendorTile\(tile, `\$\{row\.label\}, \$\{allOut[^\n]*\$\{warnings\.map/);
    assert.doesNotMatch(game, /data-v-go[^>]*warnings/);
  });
  it('an open shop is drawn again when a skill is learned', () => {
    assert.match(game, /const vendorStamp = \(stamp\) => `\$\{stamp\}\|\$\{\(skillState\.learned \|\| \[\]\)\.length\}/);
    assert.match(game, /packPanelStamps\.vendor !== vendorStamp\(stamp\)/);
  });
});
