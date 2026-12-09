/**
 * #1108 (a player, 12-08: "Teleporting from inside my treehouse to my tower shows the loading card for my tower but
 * then kicks me back into my treehouse"): /tower from the treehouse went straight to the Tower's ground floor, a step
 * only taken from home proper (its street, the house, a Tower floor), skipping the trip home that the apartment
 * (#865) takes. The treehouse is a place of its own (js/homes.js homePlaceOf), so /tower, /home and /house from it
 * go home first now (game.js teleportHome leaves the treehouse by its door). Failed on main 8697a88294b.
 * Run: node --test tests/treehouse-slash-1108.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { slashPlan } from '../public/js/slash-commands.js?v=68616040';

const ctx = (place, extra = {}) => ({ home: { owned: true, inHome: true, room: 'interior', place }, towerBuilt: true, ...extra });

describe('#1108 slash commands from the treehouse go home first', () => {
  it('/tower, /home and /house from the treehouse take the trip home, as from the apartment', () => {
    assert.deepEqual(slashPlan('/tower', ctx('treehouse')).travel, ['teleport', 'tower']);
    assert.deepEqual(slashPlan('/home', ctx('treehouse')).travel, ['teleport']);
    assert.deepEqual(slashPlan('/house', ctx('treehouse')).travel, ['teleport-inside']);
    assert.deepEqual(slashPlan('/tower', ctx('apartment')).travel, ['teleport', 'tower']);
  });

  it('from home proper they move within it, as before', () => {
    assert.deepEqual(slashPlan('/tower', ctx('house')).travel, ['tower']);
    assert.deepEqual(slashPlan('/tower', ctx('street', { home: { owned: true, inHome: true, room: 'street', place: 'street' } })).travel, ['tower']);
    assert.deepEqual(slashPlan('/house', ctx('tower', { onTowerFloor: true })).travel, ['house-from-tower']);
    assert.deepEqual(slashPlan('/tower', { home: { owned: true, inHome: false }, towerBuilt: true }).travel, ['teleport', 'tower']);
  });
});
