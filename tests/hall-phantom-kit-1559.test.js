/**
 * #1559: a hall room whose every kit piece is set out came back from the site with no `storage` (the site
 * dropped an empty one), and libraryRoomDecor / hallRoomDecor read a missing storage as the starting kit:
 * the kit showed again in "Stored in this room" and the next save gave the site six free copies. A saved
 * room now keeps its own storage (hallSavedStorage; the site keeps an empty one too, and refuses a save
 * adding kit pieces: tests/hall-social-site.test.js). Also the Decorate window keeps off the avatar
 * (decorWinSide).
 *
 * Run: node --test tests/hall-phantom-kit-1559.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HALL_FURNITURE_KIT, LIBRARY_KIT } from '../public/js/group-hall-furniture.js?v=efc6c979';
import { LIBRARY_ROOM_SEED, hallSavedStorage, libraryRoomDecor } from '../public/js/group-hall-library.js?v=bf0b9087';
import { HALL_ROOM_SEED, decorForSite, decorWinFit, decorWinSide, hallRoomDecor } from '../public/js/group-hall-social.js?v=63d95072';
import { moveFurniture, normalizeHomeDecorState, pickUpFurniture } from '../public/js/home-decor.js?v=23d946c5';

const copy = (o) => JSON.parse(JSON.stringify(o));
// The site before #1559 (HallSocial::cleanDecor): an empty storage dropped. After: kept, read back as PHP's [].
const siteOld = (d) => {
  const o = copy(d);
  const kept = Object.fromEntries(Object.entries(o.storage || {}).filter(([, n]) => n > 0));
  delete o.storage;
  if (Object.keys(kept).length) o.storage = kept;
  return o;
};
const siteNew = (d) => {
  const o = copy(d);
  if (o.storage) {
    const kept = Object.fromEntries(Object.entries(o.storage).filter(([, n]) => n > 0));
    o.storage = Object.keys(kept).length ? kept : [];
  }
  return o;
};
const holdings = (d) => {
  const h = {};
  for (const r of d.placed || []) h[r.classTsid] = (h[r.classTsid] || 0) + 1;
  for (const [c, n] of Object.entries(d.storage || {})) h[c] = (h[c] || 0) + n;
  return h;
};

const rooms = [['Library', libraryRoomDecor, LIBRARY_ROOM_SEED, LIBRARY_KIT], ['Hall Room', hallRoomDecor, HALL_ROOM_SEED, HALL_FURNITURE_KIT]];

describe('#1559: a saved hall room keeps its own storage, never the starting kit again', () => {
  for (const [name, load, seed, kit] of rooms) {
    for (const [site, clean] of [['old site (empty storage dropped)', siteOld], ['new site (empty storage kept)', siteNew]]) {
      it(`${name}, ${site}: all pieces out, save, load, save again: the holdings are unchanged`, () => {
        let stored = { placed: [], storage: { ...seed.storage }, fresh: true };
        const first = load(stored);
        assert.deepEqual(first.storage, {}, 'a never-saved room sets its kit out');
        const start = holdings(first);
        assert.deepEqual(start, { ...kit });
        for (let i = 0; i < 3; i++) {
          const c = normalizeHomeDecorState(copy(load(stored)));
          assert.deepEqual(c.storage, {}, `load ${i}: nothing stored`);
          const row = c.placed[0];
          moveFurniture(c, row.id, { x: row.x + 10, y: row.y, plat: row.plat });
          const send = decorForSite(c);
          assert.deepEqual(holdings(send), start, `save ${i}: the site sees nothing given`);
          stored = clean(send);
        }
        assert.deepEqual(holdings(load(stored)), start);
      });
    }

    it(`${name}: a piece picked up stays stored once, and placing it back empties the storage for good`, () => {
      let stored = siteNew(decorForSite(load({ placed: [], storage: { ...seed.storage }, fresh: true })));
      const c = normalizeHomeDecorState(copy(load(stored)));
      const row = c.placed[0];
      assert.equal(pickUpFurniture(c, row.id).ok, true);
      stored = siteNew(decorForSite(c));
      assert.deepEqual(load(stored).storage, { [row.classTsid]: 1 });
      assert.deepEqual(holdings(load(stored)), { ...kit });
    });

    it(`${name}: a room saved before rooms kept a storage (no storage key) gets only the kit pieces it lacks`, () => {
      const one = Object.keys(kit)[0];
      const fresh = load({ placed: [], storage: { ...seed.storage }, fresh: true });
      const legacy = { placed: copy(fresh.placed.filter((r) => r.classTsid === one)) };
      const room = load(legacy);
      assert.deepEqual(holdings(room), { ...kit }, 'one of each, the one standing not stored again');
      assert.equal(room.storage[one], undefined);
      // and with every piece standing, nothing stored at all
      assert.deepEqual(load({ placed: copy(fresh.placed) }).storage, {});
    });
  }

  it('hallSavedStorage: a saved storage (an object, or PHP\'s [] for an empty one) is the room\'s', () => {
    assert.deepEqual(hallSavedStorage({ placed: [], storage: [] }, LIBRARY_KIT), {});
    assert.deepEqual(hallSavedStorage({ placed: [], storage: { library_furniture_globe: 2 } }, LIBRARY_KIT), { library_furniture_globe: 2 });
    assert.deepEqual(hallSavedStorage({ placed: [] }, { a: 1, b: 1 }), { a: 1, b: 1 });
    assert.deepEqual(hallSavedStorage({ placed: [{ classTsid: 'a' }, { classTsid: 'a' }] }, { a: 1, b: 1 }), { b: 1 });
  });
});

describe('#1559: the Decorate window keeps off the player', () => {
  const wins = { left: { left: 16, top: 80, right: 376, bottom: 700 }, right: { left: 1300, top: 80, right: 1660, bottom: 700 } };
  const at = (x, y = 500, w = 60, h = 100) => ({ left: x - w / 2, top: y - h, right: x + w / 2, bottom: y });
  it('nothing pressed: the side away from the room\'s middle, unless the player stands under it', () => {
    assert.equal(decorWinSide('left', wins, { avatar: at(900) }), 'left');
    assert.equal(decorWinSide('left', wins, { avatar: at(200) }), 'right');
    assert.equal(decorWinSide('right', wins, { avatar: at(1400) }), 'left');
    assert.equal(decorWinSide('right', wins, {}), 'right');
  });
  it('a player below the window (it ends above their head) does not move it', () => {
    assert.equal(decorWinSide('left', wins, { avatar: at(200, 900) }), 'left');
  });
  it('the piece last pressed stays in sight first, then the room\'s pieces (#1564), then the player', () => {
    assert.equal(decorWinSide('left', wins, { piece: at(1400, 400, 200, 150), avatar: at(200) }), 'left');
    assert.equal(decorWinSide('left', wins, { piece: at(250), avatar: at(200) }), 'right', 'both under one side');
    assert.equal(decorWinSide('left', wins, { pieces: [at(1500)], avatar: at(200) }), 'left', 'not over the pieces for the player');
    assert.equal(decorWinSide('left', wins, { pieces: [at(800)], avatar: at(200) }), 'right');
  });
  it('kept over the player, the window is shortened to end above their head', () => {
    assert.equal(decorWinFit(wins.left, at(200, 600)), 600 - 100 - 8 - 80);
    assert.equal(decorWinFit(wins.left, at(900, 600)), null, 'not over them');
    assert.equal(decorWinFit(wins.left, at(200, 300)), null, 'too little room above their head: it stays');
  });
});
