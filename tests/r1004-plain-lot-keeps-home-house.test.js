/**
 * #1004 repro: a Marylpole Mount lot set to the plain look BEFORE v0.93.0 (#807's Lot look verb, which then
 * only changed the lot) must not change the owner's home-street house. On v0.93.0 the restore alone swaps it.
 * Copy into tests/ and run: node --test tests/r1004-plain-lot-keeps-home-house.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { shownHouse } from '../public/js/home-house.js?v=236e0f1e';
import { createHomeState, setHomeLotHouse } from '../public/js/homes.js?v=ec793c2c';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=c219dcb5';

it('a pre-0.93 plain Marylpole lot leaves the home street\'s own house alone', () => {
  _resetQuarter();
  const home = createHomeState({ owned: true, style: 'meadow', house: { chassis: 'frog' } });
  const engine = {
    mode: 'solo', started: true, setData() {}, param: () => null, save() {}, toast() {}, pushActivity() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: { ...home.house }, lotHouse: home.lotHouse }),
    setHomeLotHouse: (row) => setHomeLotHouse(home, row), register: (t) => t, unregister() {}, query: () => null,
  };
  quarterFeature.restore({ street: 'GQRMM1100BLOCK1', lot: 1125, paid: 4000, look: 'plain' }, engine);
  assert.equal(home.house.chassis, 'frog', 'the kept style is untouched (recoverable)');
  assert.equal(shownHouse(home.house, home.lotHouse).chassis, 'frog', 'home street still shows the frog house');
});
