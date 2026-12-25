/**
 * I660 (ours): what is put away in a hall's Hall Room can be placed in its Library, and the other way round.
 * The site moves the piece in one step (groddle-afternoon-site src/HallSocial.php decorate `take`) and counts
 * both rooms together, so a retry, a stale view, two members at once or an older game never doubles or loses one.
 *
 * Run: node --test tests/hall-both-rooms-i660.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import { HALL_FURNITURE_KIT, HALL_LAMP, LIBRARY_KIT } from '../public/js/group-hall-furniture.js?v=efc6c979';
import { hallOtherRoom, hallOtherStore, hallRoomDecor, hallRoomWithout, placeFromOther } from '../public/js/group-hall-social.js?v=e2866a58';
import { libraryRoomDecor } from '../public/js/group-hall-library.js?v=2a2c2d1b';
import { normalizeHomeDecorState } from '../public/js/home-decor.js?v=9ca52f04';
import { runBoth, skip } from './fixtures/hall-both-rooms/run.mjs';

const BANNER = 'hall_furniture_banner';
const copy = (o) => JSON.parse(JSON.stringify(o));

describe('I660: the game lists the other room and places from it', () => {
  const answer = { share: true, rev: 4, decor: { placed: [], storage: { [BANNER]: 1, furniture_chair: 2 } }, library: { rev: 9, decor: { placed: [], storage: { library_furniture_globe: 1 } } } };

  it('the other room is the Library from the Hall Room, and the Hall Room from the Library', () => {
    assert.deepEqual([hallOtherRoom(answer, false).room, hallOtherRoom(answer, false).rev], ['library', 9]);
    assert.deepEqual([hallOtherRoom(answer, true).room, hallOtherRoom(answer, true).rev], ['hall', 4]);
    assert.deepEqual(hallOtherStore(hallOtherRoom(answer, true)), [{ cls: 'furniture_chair', n: 2 }, { cls: BANNER, n: 1 }]);
  });

  it('a site from before it, a visitor, or a member who may not decorate: no second list', () => {
    assert.equal(hallOtherRoom({ ...answer, share: undefined }, false), null);
    assert.equal(hallOtherRoom({ ...answer, share: false }, false), null);
    assert.equal(hallOtherRoom({ ...answer, library: null }, false), null);
    assert.deepEqual(hallOtherStore(null), []);
  });

  it('a room nobody has decorated has its furniture standing out: only the lamp is put away', () => {
    const fresh = { room: 'hall', rev: 0, decor: { placed: [], storage: { ...HALL_FURNITURE_KIT, [HALL_LAMP]: 1 }, fresh: true } };
    assert.deepEqual(hallOtherStore(fresh), [{ cls: HALL_LAMP, n: 1 }]);
    assert.deepEqual(hallOtherStore({ decor: { placed: [], storage: { ...LIBRARY_KIT }, fresh: true } }), []);
  });

  it('placing takes it out of nothing here: one more piece standing, this room\'s own store as it was', () => {
    const s = normalizeHomeDecorState(copy(libraryRoomDecor({ placed: [], storage: { library_furniture_globe: 1 } })));
    const r = placeFromOther(s, hallOtherRoom(answer, true), BANNER, { x: 900 });
    assert.equal(r.ok, true);
    assert.deepEqual(s.placed.map((p) => p.classTsid), [BANNER]);
    assert.deepEqual(s.storage, { library_furniture_globe: 1 });
    assert.equal(placeFromOther(s, hallOtherRoom(answer, true), 'library_furniture_table', { x: 900 }).ok, false, 'not put away there');
  });

  it('a styled piece keeps its style, and goes only when no plain one is left there (as the site picks)', () => {
    const style = { upgradeId: 'x1', upgradeName: 'Styled' };
    const other = (n) => ({ room: 'hall', rev: 1, decor: { placed: [], storage: { furniture_chair: n }, styles: { furniture_chair: [style] } } });
    const s = normalizeHomeDecorState(copy(libraryRoomDecor({ placed: [], storage: { furniture_chair: 1 } })));
    assert.equal(placeFromOther(s, other(2), 'furniture_chair', { x: 900 }).item.upgradeName, undefined);
    assert.equal(hallRoomWithout(other(2).decor, 'furniture_chair').styles.furniture_chair.length, 1);
    assert.deepEqual(hallRoomWithout(other(1).decor, 'furniture_chair').styles.furniture_chair, []);
    const styled = placeFromOther(s, other(1), 'furniture_chair', { x: 700 });
    assert.equal(styled.ok, true);
    assert.equal(s.storage.furniture_chair, 1, 'the plain one put away here stays put away');
    assert.equal(hallRoomWithout(other(1).decor, BANNER), null);
  });

  it('hall furniture placed in the Library, and Library furniture in the Hall Room, are still there when the room is read again', () => {
    const at = (c) => ({ placed: [{ id: 1, classTsid: c, x: 900, y: 620, plat: 'bookshelf' }], storage: [] });
    assert.deepEqual(libraryRoomDecor(at(BANNER)).placed.map((p) => p.classTsid), [BANNER]);
    assert.deepEqual(hallRoomDecor(at('library_furniture_globe')).placed.map((p) => p.classTsid), ['library_furniture_globe']);
  });
});

describe('I660: the site counts both rooms together (throwaway database)', { skip }, () => {
  let r;
  before(() => { r = runBoth(); });
  const has = (a) => (a.decor.placed || []).map((p) => p.classTsid);

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a stored banner stands in the Library and is out of the Hall Room\'s store, in one change', () => {
    assert.equal(r.move.status, 'settled');
    assert.deepEqual(r.move.gave, [], 'nothing out of a pack');
    assert.ok(has(r.move).includes(BANNER));
    assert.deepEqual([r.move.other.room, r.move.other.rev, r.move.other.decor.storage[BANNER]], ['hall', 1, undefined]);
    assert.deepEqual(r.moveRevs, [1, 1], 'both rooms went up a rev');
    assert.deepEqual([r.moveSame, r.moveAfter.hall[BANNER]], [true, undefined]);
    assert.equal(r.back.status, 'settled', 'and the other way round');
    assert.equal(r.totalSame, true);
  });

  it('sent again, it settles once; another member cannot send it as theirs', () => {
    assert.deepEqual([r.moveRetry.status, r.moveRetry.again, r.moveRetry.rev, r.moveRetry.other.rev], ['settled', true, 1, 1]);
    assert.equal(r.moveRetryOther.status, 'refused');
  });

  it('a stale view of either room is refused with both as they are; what is gone is not moved', () => {
    assert.deepEqual([r.moveOtherStale.code, r.moveOtherStale.http, r.moveOtherStale.top.other.rev], ['groddle_hall_rev', 409, 0]);
    assert.deepEqual([r.moveGone.code, r.moveGone.http], ['groddle_hall_gone', 409]);
    assert.equal(r.hallStale.code, 'groddle_hall_rev', 'an older game in the other room');
  });

  it('a copy is refused in either room, and a piece asked for and left out stays the hall\'s', () => {
    assert.equal(r.moveUntold.why, 'kit', 'placed without saying where it came from');
    assert.equal(r.hallCopy.why, 'kit', 'put back in the room it left');
    assert.equal(r.moveDropped.why, 'halls');
  });

  it('only members let decorate move one', () => {
    assert.equal(r.moveNoRight.code, 'groddle_hall_decorate');
    assert.deepEqual(r.share, [true, false]);
  });

  it('plain ones go before styled ones, and a style goes with its piece', () => {
    assert.deepEqual(r.chairs.map((c) => [c.status, c.left]), [['settled', 1], ['settled', 0]]);
    assert.equal(r.chairs[0].styles.furniture_chair.length, 1);
    assert.equal(r.chairs[1].styles, null);
  });

  it('a room nobody has decorated keeps its furniture; only its lamp can be taken, and it stays a new room', () => {
    assert.deepEqual([r.freshKit.code, r.freshLibrary.code, r.freshLamp], ['groddle_hall_gone', 'groddle_hall_gone', 'settled']);
    assert.equal(r.freshAfter.fresh, true);
    assert.equal(r.freshAfter.storage[HALL_LAMP], undefined);
    assert.equal(r.freshTotal[HALL_LAMP], 1);
  });

  it('eight requests at the same moment: one settles and the hall holds what it held', () => {
    assert.equal(r.race.length, 8);
    assert.equal(r.race.filter((x) => x === 'settled').length, 1, r.race.join(' '));
    assert.equal(r.race.filter((x) => x === 'groddle_hall_rev').length, 7, r.race.join(' '));
    assert.equal(r.raceSame, true);
    assert.deepEqual(r.raceRetry, ['settled', ...Array(7).fill('settled:again')], 'one request sent eight times');
    assert.equal(r.raceRetrySame, true);
  });

  it('400 moves at random by two members, old games, stale views and retries: nothing doubled, nothing lost', () => {
    assert.equal(r.fuzz.broke, null, JSON.stringify(r.fuzz.broke));
    for (const k of ['take:settled', 'takeStore:settled', 'pack:settled', 'retry:settled', 'invent:refused', 'drop:refused']) assert.ok(r.fuzz.count[k] > 3, `${k}: ${r.fuzz.count[k]}`);
  });

  it('the route: only with the Library built, bad words refused, both rooms told', () => {
    assert.deepEqual([r.routeOffline.status, r.routeUnbuilt.status, r.routeUnbuilt.code], [503, 409, 'groddle_hall_library']);
    assert.deepEqual(r.routeBad, { take: 400, takeList: 400, rev: 400, noRev: 400 });
    assert.equal(r.routeMove.body.status, 'settled');
    assert.deepEqual(r.routeTold, [['decor', 'library', 1], ['decor', 'hall', 1]]);
  });
});
