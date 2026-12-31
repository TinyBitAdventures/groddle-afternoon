import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { shareReason } from '../public/js/drops-mp.js?v=54c87f81';
import { BEAM_ME_DOWN, beamQuoins } from '../public/js/puzzle-scenes.js?v=306892eb';

const ROOT = join(import.meta.dirname, '..');

describe('Dec 21 Round 26 decisions: Beam Me Down rebalance (#1688) & Home Street shared food drops', () => {
  it('#1688 (I713), W264: Beam Me Down pays more the further down you get, 38 base units over 20 quoins, and a Qurazy to finish', () => {
    const quoins = beamQuoins(BEAM_ME_DOWN);
    assert.equal(quoins.length, 21);
    // The 18x finale gave way to the snap's own Qurazy, which pays by your level (quoins.js qrazyRewardForLevel) and not by its benefit.
    const finale = quoins.at(-1);
    assert.deepEqual([finale.id, finale.type], ['b4_5', 'qurazy']);
    assert.equal(quoins.filter((q) => q.type === 'qurazy').length, 1);
    const plain = quoins.slice(0, -1);
    assert.equal(plain.reduce((sum, q) => sum + q.benefit, 0), 38);
    assert.equal(quoins[0].benefit, 1);
    const bySaucer = [1, 2, 3, 4].map((n) => plain.filter((q) => q.id.startsWith(`b${n}_`)).map((q) => q.benefit));
    assert.deepEqual(bySaucer.map((b) => b.reduce((sum, v) => sum + v, 0)), [7, 8, 12, 11]);
    assert.deepEqual(bySaucer.map((b) => Math.max(...b)), [2, 2, 3, 4]);
    assert.equal(BEAM_ME_DOWN.reward.xp, 0, 'what the course pays is its quoins');
  });

  it('Home Street owner food drops (garlic, cherry, apple) are shared online so visitors see them', () => {
    const table = { items: { garlic: { max: 50, food: true }, cherry: { max: 50, food: true }, shovel: { max: 1 } } };
    assert.equal(shareReason('garlic', table, { street: 'HOME_42', ownHome: true, herdFood: true }), '');
    assert.equal(shareReason('cherry', table, { street: 'HOME_42', ownHome: true, herdFood: true }), '');
    assert.equal(shareReason('garlic', table, { street: 'HOME_42', ownHome: false, herdFood: true }), '');
  });

  it('drops-mp-feature exposes sharedFoodStacks & sharedHomePiggyEat and animal-mood-feature consumes shared home food', () => {
    const dropsSrc = readFileSync(join(ROOT, 'public/js/features/drops-mp-feature.js'), 'utf8');
    assert.match(dropsSrc, /sharedFoodStacks\(tsid, engine\)/);
    assert.match(dropsSrc, /sharedHomePiggyEat\(id, pig, engine\)/);
    assert.match(dropsSrc, /client\.send\('ground_eat',/);

    const moodSrc = readFileSync(join(ROOT, 'public/js/features/animal-mood-feature.js'), 'utf8');
    assert.match(moodSrc, /engine\.query\?\.\('sharedFoodStacks', groundKey\(engine\), engine\)/);
    assert.match(moodSrc, /engine\.query\?\.\('sharedHomePiggyEat',/);
  });
});
