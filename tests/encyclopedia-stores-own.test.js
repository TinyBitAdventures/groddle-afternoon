/**
 * Encyclopedia review (Austin 2026-12-10, gap 9): store pages for the five stores that are not a Street Spirit's or a
 * street vendor's (tools/encyclopedia/stores.mjs specialStores), each with the game's own stock and prices, where to
 * find it, and our line about how it works, whose claims are checked here against the game's code.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { furnitureStoreProfile } from '../public/js/features/homes-feature.js?v=70b675d5';
import { FOX_LICENSE, foxRangerStoreProfile } from '../public/js/foxes.js?v=93e051d2';
import { RACE_DISPENSER_STREETS, RACE_STORE_ITEMS, RACE_TICKET_PRICE, RACE_TICKET_STACK } from '../public/js/races.js?v=ab22a079';
import { HALL_STORE, hallItems } from '../public/js/bureaucratic-hall.js?v=5cb28b7c';
import { rareStoreProfile } from '../public/js/quest-rooms/penalty.js?v=5fafc822';
import { RARE_VENDOR_OFFERS } from '../public/js/rare-vendor.js?v=d79f4bf5';

const pub = join(import.meta.dirname, '..', 'public');
const enc = join(pub, 'encyclopedia');
const page = (k) => readFileSync(join(enc, 'stores', k, 'index.html'), 'utf8');
const src = (rel) => readFileSync(join(pub, rel), 'utf8');
const priced = (html, n) => html.includes(`${Number(n).toLocaleString('en-US')}`);

describe('encyclopedia: the stores of their own', () => {
  const stock = {
    furniture: furnitureStoreProfile().offers.map((o) => [o.classTsid, o.buyPrice]),
    fox_ranger: foxRangerStoreProfile().offers.map((o) => [o.classTsid, o.buyPrice]),
    race_tickets: RACE_STORE_ITEMS.map((o) => [o.classTsid, o.cost]),
    bureaucratic_hall: HALL_STORE.map((o) => [o.classTsid, o.cost]),
    rare_items: [...rareStoreProfile().offers, ...RARE_VENDOR_OFFERS].map((o) => [o.classTsid, o.buyPrice ?? o.cost]),
  };

  it('each has a page with the game\'s stock at the game\'s prices', () => {
    for (const [k, rows] of Object.entries(stock)) {
      const html = page(k);
      assert.ok(rows.length > 0, k);
      for (const [cls, price] of rows) assert.ok(html.includes(`items/${cls}/`) || html.includes(cls.replace(/_/g, ' ')) || priced(html, price), `${k}: ${cls}`);
      for (const [, price] of rows) assert.ok(priced(html, price), `${k}: ${price}`);
      for (const [, href] of html.matchAll(/ href="([^"#]+encyclopedia\/[a-z]+\/[a-z0-9_-]+\/)"/g)) assert.ok(existsSync(join(resolve(join(enc, 'stores', k)), href, 'index.html')), `${k}: ${href}`);
      const about = html.slice(html.indexOf('about-h'), html.indexOf('sells-h')).replace(/<[^>]+>/g, ' ');
      assert.doesNotMatch(about, /—|\b(we|our)\b|(?<!Arts )\bI\b/, k);
    }
  });

  it('lists where to find each: streets from the data, or the rule when there are none', () => {
    assert.ok(page('fox_ranger').includes('On 51 streets in '));
    assert.ok(page('race_tickets').includes(`On ${Object.keys(RACE_DISPENSER_STREETS).length} streets in `));
    assert.ok(page('bureaucratic_hall').includes('On 3 streets in '));
    assert.ok(page('rare_items').includes('Only about at night, on this street.'));
    assert.ok(page('furniture').includes('In your own house, from Decorate mode.'));
  });

  it('says only what the game does', () => {
    assert.ok(src('js/client-hotkeys.js').includes("{ key: 'Shift+D', handler: 'shiftDKeyHandler', action: 'decorate' },"));
    assert.match(src('js/features/homes-feature.js'), /footActions:\s*\[\s*\{ label: 'Furniture Store'/);
    assert.equal(furnitureStoreProfile().buyMultiplier ?? 0.5, 0.5);
    assert.ok(src('js/snap-frame.js').includes('the source sold it nowhere'));
    assert.ok(page('fox_ranger').includes(`costs ${FOX_LICENSE.cost} currants and comes with ${FOX_LICENSE.brush} brush and ${FOX_LICENSE.bait} bait`));
    assert.equal(foxRangerStoreProfile().buyMultiplier, 0);
    assert.ok(RACE_STORE_ITEMS.every((o) => o.cost === RACE_TICKET_PRICE) && RACE_TICKET_STACK === 5);
    assert.ok(src('js/features/races-feature.js').includes("'You need at least one other player here.'"));
    assert.ok(src('js/bureaucratic-hall.js').includes("'Very well. The fee is {item_cost}. We only accept cash.',"));
    assert.deepEqual(hallItems([], []).map((o) => o.classTsid), ['card_carrying_qualification']);
    assert.deepEqual(hallItems(['bureaucraticarts_1'], []).map((o) => o.classTsid), ['card_carrying_qualification', 'your_papers']);
    assert.equal(hallItems(['bureaucraticarts_1', 'bureaucraticarts_2'], []).length, 3);
    assert.equal(rareStoreProfile().buyMultiplier, 0);
    assert.ok(src('js/rare-stock.js').includes('total: 99'));
  });
});
