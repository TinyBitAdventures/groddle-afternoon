/**
 * #919: Decorate's trophy filter chip counted only classes named trophy_*, so Pot's Cornucopia (a
 * trophy with no such prefix) sat under All only. DecorateModel.as furniture_panesA gives trophies
 * their own pane; the remake's trophies are js/home-trophies.js TROPHY_DECOR.
 *
 * Run: node --test tests/trophy-filter-919.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { TROPHY_DECOR } from '../public/js/home-trophies.js?v=b679063b';
import { furniturePane, trayFilters } from '../public/js/ui/home-builder.js?v=11720236';

it('every trophy the house can show sits under the trophy filter', () => {
  for (const cls of Object.keys(TROPHY_DECOR)) assert.equal(furniturePane(cls), 'trophies', cls);
});

it("Pot's Cornucopia counts on the trophy chip", () => {
  const chips = trayFilters([{ classTsid: 'pots_cornucopia', total: 1 }, { classTsid: 'trophy_gem', total: 1 }, { classTsid: 'furniture_chair', total: 2 }]);
  assert.deepEqual(chips.find((c) => c.id === 'trophies'), { id: 'trophies', count: 2, label: '2 trophies' });
  assert.equal(chips.find((c) => c.id === 'all').count, 4);
});
