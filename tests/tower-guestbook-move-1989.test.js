/**
 * #1989 (The Catface): the guestbook in your Tower can stand somewhere else in the room. In Decorate it is dragged
 * along the floor like the built-in things of an apartment; its place is kept with the ground floor's decor
 * (`guestbook: { x }`), so visitors read it with the room and the site needs nothing new.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GUEST_STAND } from '../public/js/hall-guestbook.js?v=50cfb8e3';
import { createHomeDecorState, normalizeHomeDecorState } from '../public/js/home-decor.js?v=b847030b';
import { homeLivePrints } from '../public/js/home-live.js?v=ec152a75';
import { TOWER_GEO } from '../public/js/home-tower.js?v=05a12416';
import { TOWER_BOOK_RANGE, moveTowerBook, towerBookSpot } from '../public/js/tower-guestbook.js?v=5c71e6a4';
import { towerGuestbookFeature } from '../public/js/features/tower-guestbook-feature.js?v=dd54ee73';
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
      towerGuestbookFeature.towerBookMoved(700, engine);
      assert.equal(engine.interactables.length, 1);
      assert.equal(engine.interactables[0].sprite.x, 700);
      assert.match(towerGuestbookFeature.verbsFor(engine.interactables[0])[0].label, /3 new/);
      towerGuestbookFeature.towerBookMoved(null, engine);
      assert.equal(towerGuestbookFeature.towerBook().x, towerBookSpot().x);
      towerGuestbookFeature.onStreetClear(engine);
      assert.equal(towerGuestbookFeature.towerBook(), null);
    } finally {
      globalThis.document = had;
      globalThis.PIXI = hadPixi;
    }
  });
});
