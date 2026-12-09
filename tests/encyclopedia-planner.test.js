/**
 * Players in Global (12-08): where to buy things. Each item page lists every vendor that sells it
 * under Sold by, with its price and where the store stands (tools/catalog/build.mjs, the streets
 * from tools/encyclopedia/stores.mjs nearestStreets), and each store page its nearest streets.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VENDOR_PROFILES } from '../public/js/vendor.js?v=ad76225f';

const pub = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const search = json('encyclopedia/search.json');
const items = new Set(json('encyclopedia/items/data.json').items.filter((i) => i.status === 'source').map((i) => i.id));
const pageOf = (id) => (items.has(id) ? id : search.folded[`items:${id}`]?.match(/items\/([^/]+)\//)?.[1] || null);

describe('encyclopedia: Sold by', () => {
  it('lists each vendor that sells an item on its page, with the price and where the store stands', () => {
    let checked = 0;
    for (const v of Object.values(VENDOR_PROFILES)) {
      for (const o of v.offers) {
        const id = pageOf(o.classTsid);
        if (!id || !o.buyPrice) continue;
        const html = read(`encyclopedia/items/${id}/index.html`);
        const sold = /<h4 class="cat-sub-h">Sold by<\/h4>\s*<ul class="ency-vendors ency-vendors-where">([\s\S]*?)<\/ul>\n/.exec(html)?.[1] || '';
        const card = sold.split('<li>').find((li) => li.includes(`encyclopedia/stores/${v.key}/"`));
        assert.ok(card, `${id}: no ${v.label} under Sold by`);
        assert.ok(card.includes(`<span>${o.buyPrice.toLocaleString('en-US')} currants</span>`), `${id}: ${v.label} without its price ${o.buyPrice}`);
        assert.match(card, /On [\d,]+ streets?\. Nearest to where new players start: <a href=/, `${id}: ${v.label} without its streets`);
        checked += 1;
      }
    }
    assert.ok(checked > 300, `only ${checked} offers checked`);
  });

  it('names a store’s nearest streets on its page', () => {
    const html = read('encyclopedia/stores/groceries/index.html');
    assert.match(html, /<p class="ency-near">Nearest to where new players start: <a href="[^"]*streets\/[^"]+\/">/);
  });

  it('does not sell Meat: no store in catalog_stores.js has it (the Meat Collector and Meat Gumbo are other things)', () => {
    assert.ok(!Object.values(VENDOR_PROFILES).some((v) => v.offers.some((o) => o.classTsid === 'meat')));
    assert.ok(!read('encyclopedia/items/meat/index.html').includes('>Sold by<'));
    assert.match(read('encyclopedia/items/meat/index.html'), /Nibbled from a Piggy/);
  });
});
