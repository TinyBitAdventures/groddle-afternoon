/** #2249: seeds and the same crops harvested stood in one row of tiles; that shelf has labels now, and no other. */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { VENDOR_PROFILES, listBuyOffers, vendorShelfLabels } from '../public/js/vendor.js?v=28a3e057';

it('the Gardening Tools Vendor: tools, seeds, crops, in the order they stood', () => {
  const offers = VENDOR_PROFILES.gardening_tools.offers;
  assert.deepEqual(vendorShelfLabels(offers), { bean_seasoner: 'Tools', seed_pumpkin: 'Seeds, to plant', broccoli: 'Crops, already grown' });
  const drawn = listBuyOffers(offers).map((r) => r.classTsid);
  assert.deepEqual(drawn, offers.map((o) => o.classTsid), 'the shelf draws them in that order');
});

it('every other vendor is as it was', () => {
  for (const [key, p] of Object.entries(VENDOR_PROFILES)) if (key !== 'gardening_tools') assert.deepEqual(vendorShelfLabels(p.offers), {}, key);
  assert.deepEqual(vendorShelfLabels(undefined), {});
});
