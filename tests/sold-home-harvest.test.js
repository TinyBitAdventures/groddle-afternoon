/**
 * A crop a key holder picked exists once when its owner sells the home. The pick is the visitor's at once and waits at the
 * site until the owner's game takes it; the sale dropped it (Quarter::clearRoom), so the owner's Moving Box was packed with
 * the crop still standing in their save (the exploit review of 2026-12-26). Now the sale waits for a pick or a planting
 * the owner's saved game has not taken; a deleted character's home, which nobody is there to sell, has them done to
 * the save as it goes back on sale. And HomeTending asks its table about no more ids than the game keeps.
 *
 * The routes run on a throwaway MariaDB database (tests/fixtures/home-tending/sold-harvest.php), made-up players.
 *
 * Run: node --test tests/sold-home-harvest.test.js
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { runDbFixture, skipDb } from './fixtures/mail-inbox/run.mjs';
import { plotGivenBack } from '../public/js/garden.js?v=2a5b8b6d';
import { TENDED_KEEP } from '../public/js/neighbours-mp.js?v=cbf4c490';

describe('a crop picked by a key holder and a home sold', { skip: skipDb }, () => {
  let r;
  before(() => { r = runDbFixture(join(import.meta.dirname, 'fixtures/home-tending/sold-harvest.php')); });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    for (const t of [r.pick.tend, r.water.tend, r.water.house, r.plant.tend, r.deleted.tend]) assert.equal(t.ok, true, t.text);
  });

  it('while the owner\'s save still has the crop, the home is not sold, and says why', () => {
    assert.equal(r.pick.savedPlot, 'crop', 'their Moving Box would hold it');
    assert.equal(plotGivenBack({ state: 'crop', seed: 'seed_tomato' })?.classTsid, 'tomato');
    assert.deepEqual([r.pick.sold.status, r.pick.sold.why, r.pick.paid, r.pick.waiting], ['refused', 'tended', 0, ['p1 harvest']]);
    assert.doesNotMatch(r.pick.sold.text, /[–—]/);
    assert.deepEqual([r.plant.sold.status, r.plant.sold.why], ['refused', 'tended'], 'a friend\'s seed too');
  });

  it('once their game has taken it the same sale goes through, paid once, and nobody picks there after', () => {
    assert.deepEqual([r.taken.sold.status, r.taken.again.status, r.taken.paid, r.taken.plant.status], ['settled', 'settled', 800, 'settled']);
    assert.deepEqual(r.taken.waiting, ['back harvest'], 'the house keeps its own');
    assert.equal(r.taken.after.ok, false);
  });

  it('water, and help at another home, hold nothing up', () => {
    assert.deepEqual([r.water.sold.status, r.water.waiting], ['settled', ['p1 harvest', 'back harvest']]);
  });

  it('a deleted character\'s model home goes back on sale with the pick done to their save', () => {
    assert.deepEqual([r.deleted.before, r.deleted.held, r.deleted.waiting], ['crop', 0, []]);
    assert.deepEqual([r.deleted.after.state, r.deleted.after.seed], ['dirty', null]);
    assert.equal(plotGivenBack(r.deleted.after), null);
  });

  it('a save that lists a hundred thousand ids is asked about as many as the game keeps, the newest', () => {
    assert.deepEqual([r.cap.looked, r.cap.last, r.cap.waits], [TENDED_KEEP, true, ['tend-ffffffffffffffff']]);
  });
});
