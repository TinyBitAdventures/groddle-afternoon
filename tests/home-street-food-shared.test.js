import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { shareReason } from '../public/js/drops-mp.js?v=6b564f1a';
import { BEAM_ME_DOWN, beamQuoins } from '../public/js/puzzle-scenes.js?v=ad2657a6';

const ROOT = join(import.meta.dirname, '..');

describe('Dec 21 Round 26 decisions: Beam Me Down rebalance (#1688) & Home Street shared food drops', () => {
  it('#1688 (I713): Beam Me Down scales quoin benefits across saucers 1-4 with an 18x finale (40 base units total)', () => {
    const quoins = beamQuoins(BEAM_ME_DOWN);
    assert.equal(quoins.length, 10);
    const total = quoins.reduce((sum, q) => sum + q.benefit, 0);
    assert.equal(total, 40);
    assert.equal(quoins[0].benefit, 1);
    assert.equal(quoins.at(-1).id, 'b4_3');
    assert.equal(quoins.at(-1).benefit, 18);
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
