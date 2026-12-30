/**
 * #1989 (The Catface): the guestbook in your Tower can stand somewhere else in the room. In Decorate it is dragged
 * along the floor like the built-in things of an apartment; its place is kept with the ground floor's decor
 * (`guestbook: { x }`), so visitors read it with the room and the site needs nothing new.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GUEST_STAND } from '../public/js/hall-guestbook.js?v=6fcf8f82';
import { createHomeDecorState, normalizeHomeDecorState } from '../public/js/home-decor.js?v=0ae65f1b';
import { homeLivePrints } from '../public/js/home-live.js?v=c9f42b66';
import { TOWER_GEO } from '../public/js/home-tower.js?v=05a12416';
import { TOWER_BOOK_RANGE, cleanTowerBook, moveTowerBook, setTowerBook, towerBookSpot } from '../public/js/tower-guestbook.js?v=e12658ff';
import { towerGuestbookFeature } from '../public/js/features/tower-guestbook-feature.js?v=3a78a931';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const HALF = GUEST_STAND.w / 2;
const tower = () => createHomeDecorState({ layout: 'tower', wallSegments: TOWER_GEO.wallSegments, starterKit: true });

describe('#1989: the Tower guestbook moves along its floor', () => {
  it('stands where it is let go, off the elevator and the door out', () => {
    const d = tower();
    assert.deepEqual(moveTowerBook(d, 500), { ok: true, x: 500 });
    assert.deepEqual(d.guestbook, { x: 500 });
    assert.equal(moveTowerBook(d, 500).ok, false, 'nothing moved');
    moveTowerBook(d, -900);
    assert.equal(d.guestbook.x, TOWER_BOOK_RANGE.min);
    assert.ok(d.guestbook.x - HALF > 180, 'the elevator');
    moveTowerBook(d, 9000);
    assert.ok(d.guestbook.x + HALF < TOWER_GEO.exitX - 75 / 2, 'the door out');
    assert.ok(d.guestbook.x > TOWER_GEO.arriveX - 60, 'right by the door, if its owner likes');
    assert.equal(moveTowerBook(d, null).ok, true);
    assert.equal(d.guestbook, undefined);
    assert.equal(moveTowerBook(createHomeDecorState({}), 500).ok, false, 'a house has none');
  });

  it('a spot chosen wins over the one it would find, and is drawn in front of what stands there', () => {
    assert.deepEqual(towerBookSpot({ at: 500 }), { x: 500, clear: true });
    const placed = [{ classTsid: 'furniture_bookcase', x: 520 }];
    assert.deepEqual(towerBookSpot({ at: 500, placed }), { x: 500, clear: false });
    assert.deepEqual(towerBookSpot({ at: 500, poles: [510] }), { x: 500, clear: false });
  });

  it('is kept with the save, on a Tower floor only, and never as nonsense', () => {
    const d = tower();
    moveTowerBook(d, 612);
    const back = normalizeHomeDecorState(JSON.parse(JSON.stringify(d)));
    assert.deepEqual(back.guestbook, { x: 612 });
    for (const guestbook of [null, 5, { x: 'here' }, { x: NaN }, {}]) assert.equal(normalizeHomeDecorState({ layout: 'tower', guestbook }).guestbook, undefined);
    assert.equal(normalizeHomeDecorState({ layout: 'house', guestbook: { x: 5 } }).guestbook, undefined);
  });

  it('visitors hear that the room changed', () => {
    const save = (x) => ({ systems: { home: { owned: true }, features: { homes: { towerDecor: [{ placed: [], ...(x ? { guestbook: { x } } : {}) }] } } } });
    assert.notDeepEqual(homeLivePrints(save(500)), homeLivePrints(save(600)));
  });

  it('#1979, #2001: turned round and put away are kept with it; as it came keeps nothing', () => {
    const d = tower();
    setTowerBook(d, { flip: true });
    moveTowerBook(d, 612);
    assert.deepEqual(d.guestbook, { x: 612, flip: true });
    setTowerBook(d, { ...d.guestbook, hidden: true });
    assert.deepEqual(normalizeHomeDecorState(JSON.parse(JSON.stringify(d))).guestbook, { x: 612, flip: true, hidden: true });
    moveTowerBook(d, null);
    assert.deepEqual(d.guestbook, { flip: true, hidden: true }, 'its own spot, still turned and away');
    setTowerBook(d, { flip: false, hidden: false, x: null });
    assert.equal(d.guestbook, undefined);
    assert.equal(cleanTowerBook({ x: 'here', flip: 1, hidden: 'yes' }), null);
  });

  it('#1979: you hear once of each batch of new lines, on any floor; a visitor never', () => {
    const said = [];
    const engine = { toast: (t) => said.push(t), entityLayer: null, setData() {} };
    const at = { owner: 1, tower: 'T', placed: [], poles: [], groundY: 620, own: true };
    towerGuestbookFeature.towerFloorShown({ ...at, floor: 3, book: { new: 2 } }, engine);
    towerGuestbookFeature.towerFloorShown({ ...at, floor: 2, book: { new: 2 } }, engine);
    assert.deepEqual(said, ['There are 2 new lines in your guestbook.']);
    towerGuestbookFeature.towerFloorShown({ ...at, floor: 2, book: { new: 3 } }, engine);
    assert.equal(said.length, 2);
    towerGuestbookFeature.towerFloorShown({ ...at, floor: 2, book: { new: 0 } }, engine);
    towerGuestbookFeature.towerFloorShown({ ...at, floor: 2, book: { new: 1 } }, engine);
    assert.equal(said[2], 'Somebody wrote in your guestbook.');
    towerGuestbookFeature.towerFloorShown({ ...at, own: false, floor: 2, book: { new: 9 } }, engine);
    towerGuestbookFeature.towerFloorShown({ ...at, hidden: true, floor: 2, book: { new: 9 } }, engine);
    assert.equal(said.length, 3);
  });

  it('is drawn there at once, and again on the next visit', () => {
    const had = globalThis.document;
    const hadPixi = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    globalThis.document = { createElement: (t) => new FakeEl(t), querySelector: () => null };
    try {
      const entityLayer = new Display();
      const engine = {
        PIXI: fakePixi, entityLayer, interactables: [], setData() {},
        register(t) { this.interactables.push(t); return t; },
        unregister(t) { this.interactables = this.interactables.filter((x) => x !== t); if (!t.sprite.destroyed) t.sprite.destroy(); },
      };
      const at = { owner: 1, tower: "Bo's Tower", floor: 0, book: { new: 3 }, placed: [], poles: [], groundY: 620 };
      towerGuestbookFeature.towerFloorShown({ ...at, x: 500 }, engine);
      assert.equal(towerGuestbookFeature.towerBook().x, 500);
      towerGuestbookFeature.towerBookMoved({ x: 700 }, engine);
      assert.equal(engine.interactables.length, 1);
      assert.equal(engine.interactables[0].sprite.x, 700);
      assert.match(towerGuestbookFeature.verbsFor(engine.interactables[0])[0].label, /3 new/);
      towerGuestbookFeature.towerBookMoved(null, engine);
      assert.equal(towerGuestbookFeature.towerBook().x, towerBookSpot().x);
      towerGuestbookFeature.towerBookMoved({ hidden: true }, engine);
      assert.equal(engine.interactables.length, 0, 'put away: nothing to click');
      assert.deepEqual(towerGuestbookFeature.towerBook(), { hidden: true });
      towerGuestbookFeature.towerBookMoved({ x: 700, flip: true }, engine);
      assert.equal(engine.interactables.length, 1);
      assert.ok(engine.interactables[0].sprite.scale.x < 0, 'turned round');
      towerGuestbookFeature.onStreetClear(engine);
      assert.equal(towerGuestbookFeature.towerBook(), null);
    } finally {
      globalThis.document = had;
      globalThis.PIXI = hadPixi;
    }
  });
});
