/**
 * I703 (ours): every hall has one plain Ceiling Lamp, put away in the Hall Room's store. A new Glitch house came
 * with one too (players/inc_furniture.js 73-86, furniture_ceilinglamp 1). A hall that was there before gets it
 * once: the site marks it given in the hall's own record with the save that writes it (groddle-afternoon-site
 * src/HallSocial.php HALL_LAMP), whoever saves and however often. It never leaves the hall.
 *
 * Run: node --test tests/hall-lamp-i703.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';

import { SITE_DIR } from '../tools/repos.mjs';
import { HALL_FURNITURE_CLASSES, HALL_FURNITURE_KIT, HALL_LAMP } from '../public/js/group-hall-furniture.js?v=efc6c979';
import { HALL_TEXT, hallRoomDecor, hallStore } from '../public/js/group-hall-social.js?v=b2750b0a';
import { furnitureDef } from '../public/js/home-decor.js?v=ec345cb3';
import { runBoth, skip } from './fixtures/hall-both-rooms/run.mjs';

describe('I703: the lamp in the game', () => {
  it('a new hall\'s furniture stands out and the lamp waits in its store, not hung', () => {
    const room = hallRoomDecor({ placed: [], storage: { ...HALL_FURNITURE_KIT, [HALL_LAMP]: 1 }, fresh: true });
    assert.deepEqual(room.placed.map((p) => p.classTsid).sort(), [...HALL_FURNITURE_CLASSES].sort());
    assert.deepEqual(hallStore(room), [{ cls: HALL_LAMP, n: 1 }]);
  });

  it('it is the plain Ceiling Lamp, and the site names the same one', { skip }, () => {
    assert.deepEqual([furnitureDef(HALL_LAMP).label, furnitureDef(HALL_LAMP).slot], ['Ceiling Lamp', 'ceiling']);
    assert.ok(readFileSync(join(SITE_DIR, 'src/HallSocial.php'), 'utf8').includes(`HALL_LAMP = '${HALL_LAMP}'`));
    assert.equal(HALL_TEXT.lampComes, 'One comes with every hall.');
  });
});

describe('I703: the site gives it once (throwaway database)', { skip }, () => {
  let r;
  before(() => { r = runBoth(); });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a new hall: put away with its furniture, and one however many times it is saved, by an old game or a new one', () => {
    assert.equal(r.lampFresh.storage[HALL_LAMP], 1);
    assert.equal(r.lampFresh.fresh, true);
    for (const k of ['new', 'old']) {
      assert.deepEqual(r.lampSaved[k].first, { [HALL_LAMP]: 1 }, k);
      assert.deepEqual(r.lampSaved[k].gave, [], 'nothing out of a pack');
      assert.equal(r.lampSaved[k].told, false, 'the mark is the site\'s own');
      assert.deepEqual(r.lampSaved[k].saves, ['settled', 'settled', 'settled']);
      assert.equal(r.lampSaved[k].total[HALL_LAMP], 1);
    }
  });

  it('a hall decorated before gets one, once: a Library save does not add another, and the mark cannot be taken off', () => {
    assert.equal(r.lampOldBefore[HALL_LAMP], 1);
    assert.equal(r.lampLibrarySave, 'settled');
    assert.equal(r.lampOldAfterLibrary[HALL_LAMP], 1);
    assert.deepEqual(r.lampOldHealed, { [HALL_LAMP]: 1, furniture_chair: 1 }, 'a layout from a game that had not seen it');
    assert.equal(r.lampAgainMark[HALL_LAMP], 1);
    assert.equal(r.lampOldTotal[HALL_LAMP], 1);
  });

  it('a hall from before rooms kept a store: the lamp, and the furniture it does not have standing', () => {
    const { hall_furniture_banner: _standing, ...rest } = HALL_FURNITURE_KIT;
    assert.deepEqual(r.lampLegacy, { ...rest, [HALL_LAMP]: 1 });
  });

  it('a member who only dims a lamp is not refused because of it', () => {
    assert.equal(r.lampDimmed.status, 'settled');
    assert.equal(r.lampDimmed.decor.storage[HALL_LAMP], 1);
  });

  it('it never leaves the hall; a member\'s own lamps count as before', () => {
    assert.equal(r.lampThrown.why, 'halls');
    assert.deepEqual(r.lampOwn, { gave: [], hall: 1, pack: 0 });
    assert.deepEqual(r.lampOwnSecond, { gave: { [HALL_LAMP]: 1 }, hall: 2, pack: -1 });
    assert.deepEqual(r.releaseTwo, { [HALL_LAMP]: 1 }, 'a released hall mails the member\'s, not its own');
    assert.deepEqual(r.releaseUnmarked, { furniture_chair: 1 });
  });
});
