/**
 * #908: the Extremely Rare Items Vendor's encyclopedia page said you would meet them "out in the world",
 * but the remake has them only in the Smuggle the Smuggler cell (js/quest-rooms/penalty.js). And the
 * Smuggler's level line read Level 12 (npc_smuggler.js getDescExtras 1448) while the gate, Glitch's and
 * ours, is level 11 (onPlayerCollision 418, js/smuggling.js SMUGGLER.minLevel): the player-facing text
 * says 11 in the encyclopedia, the item catalog and the Get Info window.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import { SMUGGLER } from '../public/js/smuggling.js?v=2fde7da3';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

it('#908: the rare item vendor page sends players to the Smuggle the Smuggler cell', () => {
  const page = read('public/encyclopedia/people/npc_rare_item_vendor/index.html');
  assert.doesNotMatch(page, /out in the world/);
  // world1204 also stands him on Haqiq Cedony at night (js/features/rare-vendor-feature.js).
  assert.match(page, /on Haqiq Cedony at night, and in the cell of the quest Smuggle the Smuggler/);
});

it('#908: the Smuggler encyclopedia page gives the level the gate uses', () => {
  const page = read('public/encyclopedia/people/npc_smuggler/index.html');
  assert.equal(Number(/at least Level (\d+)/.exec(page)?.[1]), SMUGGLER.minLevel);
});

it('#908: the Get Info line and its guard use the same level', () => {
  const rows = JSON.parse(read('public/assets/content/item-info.json')).items.npc_smuggler;
  assert.equal(rows.length, 1);
  assert.equal(Number(/at least Level (\d+)/.exec(rows[0][1])?.[1]), SMUGGLER.minLevel);
  assert.deepEqual(rows[0][2], ['lt', 'level', SMUGGLER.minLevel]);
});
