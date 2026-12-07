/**
 * #1058: Your upgrades named a stacked stat card from a sum of the purchase history: "Add 4.00 To
 * Your Quoin Multiplier" ×14 read as one card, and the history keeps only 200 rows, so the sum
 * undercounted once later purchases pushed old ones out. The name now gives the stat the player
 * has: the live quoin multiplier (engine.quoinState, passed in by imagination-feature), Brain
 * Capacity of its 60 limit (config_base.js), and the Energy Tank bonus. The ×count badge stays.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { createImaginationState, grantUpgrade, ownedUpgradeList } from '../public/js/imagination.js?v=db4f5b36';

describe('#1058 stacked stat cards name the stat the player has', () => {
  it('Quoin Multiplier 5.00, Brain Capacity 30 of 60, Energy Tank +30, with their counts', () => {
    const state = createImaginationState();
    const owned = [];
    for (let i = 0; i < 14; i += 1) grantUpgrade(state, owned, 'quoin_multiplier', { amount: i < 12 ? 0.25 : 0.5 });
    for (const a of [1, 1, 3, 1, 3, 1]) grantUpgrade(state, owned, 'brain_capacity', { amount: a });
    grantUpgrade(state, owned, 'energy_tank', { amount: 10 });
    grantUpgrade(state, owned, 'energy_tank', { amount: 20 });
    const list = ownedUpgradeList(state, owned, { quoinMultiplier: 5 });
    const row = (id) => list.find((r) => r.id === id);
    assert.equal(row('quoin_multiplier').name, 'Quoin Multiplier 5.00');
    assert.equal(row('quoin_multiplier').count, 14);
    assert.equal(row('brain_capacity').name, 'Brain Capacity 30 of 60');
    assert.equal(row('brain_capacity').count, 6);
    assert.equal(row('energy_tank').name, 'Energy Tank +30');
  });

  it('keeps the right numbers after 200 later purchases push the old ones out of the history', () => {
    const state = createImaginationState();
    const owned = [];
    for (let i = 0; i < 4; i += 1) grantUpgrade(state, owned, 'quoin_multiplier', { amount: 1 });
    for (let i = 0; i < 4; i += 1) grantUpgrade(state, owned, 'brain_capacity', { amount: 5 });
    for (let i = 0; i < 200; i += 1) grantUpgrade(state, owned, 'energy_tank', { amount: 10 });
    assert.equal(state.history.filter((h) => h.class_tsid !== 'energy_tank').length, 0, 'the history lost them');
    const list = ownedUpgradeList(state, owned, { quoinMultiplier: 5 });
    assert.equal(list.find((r) => r.id === 'quoin_multiplier').name, 'Quoin Multiplier 5.00');
    assert.equal(list.find((r) => r.id === 'brain_capacity').name, 'Brain Capacity 40 of 60');
    assert.equal(list.find((r) => r.id === 'energy_tank').name, 'Energy Tank +2000');
  });

  it('the panel passes the live multiplier in', () => {
    const src = readFileSync(new URL('../public/js/features/imagination-feature.js', import.meta.url), 'utf8');
    assert.match(src, /ownedUpgradeList\(state, owned\(engine\), \{ quoinMultiplier: Number\(engine\?\.quoinState\?\.multiplier\) \|\| 1 \}\)/);
  });
});
