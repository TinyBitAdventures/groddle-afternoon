/**
 * Report #762, Austin's pick: a house has one attic, over its top floor only, as in Glitch.
 * glitch-GameServerJS locations/inc_homes.js homes_rebuild_rooms 568-591 builds every floor, then
 * the attic once, over the last floor's bounds:
 *   var top = bounds[bounds.length-1];
 *   floors.push(this.homes_rebuild_attic(top.l, top.t - cfg.frame_height, floors_cfg[0].length));
 * and house_h (514) counts attic_h once. homes_add_floor_at (189-217) pushes the new floor on top
 * and rebuilds, so adding a floor moves the attic up: the new floor stands where the attic was.
 * The remake drew the attic (and its floor line) over every floor.
 * Saved data: a stack resting in a lower floor's attic (only possible on the unreleased #762 branch,
 * where Decoration Mode first set things there) falls through that floor's ceiling (item perm 1) to
 * the room under it, as every saved stack settles onto what is under it (R57).
 * Run: node --test tests/house-one-attic-762.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const { atticDropSpot, floorAbove, housePlatforms, settleStacksOntoFloor, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=e41393eb');
const { INTERIOR, createHomeDecorState } = await import('../public/js/home-decor.js?v=b48641b8');
const { createFloorsState, noteDoorPlaced, addFloor, DOOR_CLASS } = await import('../public/js/home-floors.js?v=66f88f7a');
const { floorRestY } = await import('../public/js/home-decor.js?v=b48641b8');
const { roomPieces } = await import('../public/js/home-wallpaper.js?v=efeff56a');
const { restingStackYAt } = await import('../public/js/walk-surface.js?v=ba5ef893');

const FLOOR = INTERIOR.floorY;
const isAttic = (row) => /^attic_/.test(row.piece);

/** A house of `n` floors built as the game builds them (a Door on the top floor, then addFloor). */
function house(n) {
  const ground = createHomeDecorState({});
  const fs = createFloorsState({}, ground);
  for (let f = 1; f < n; f += 1) {
    const top = f === 1 ? ground : fs.upper[f - 2];
    top.placed.push({ id: top.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 600, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
    assert.equal(noteDoorPlaced(fs, f - 1, top.nextId - 1).ok, true);
    assert.equal(addFloor(fs, ground).ok, true);
  }
  return { ground, fs, floor: (i) => (i ? fs.upper[i - 1] : ground) };
}

/** Floor `i`'s room as the game draws it (interiorBackground: the ground floor opens onto the yard). */
function room(h, i) {
  return roomPieces(h.floor(i), { floorY: FLOOR, leftOpen: i === 0, above: floorAbove(h.fs, h.ground, h.floor(i)) });
}

describe('#762: one attic, over the top floor', () => {
  it('a one-floor house keeps its attic', () => {
    const h = house(1);
    assert.equal(floorAbove(h.fs, h.ground, h.ground), null);
    const r = room(h, 0);
    assert.ok(r.pieces.some(isAttic));
    assert.ok(Number.isFinite(r.atticFloorY));
  });

  it('on a house of two and three floors only the top floor has the attic and its floor (fails before)', () => {
    for (const n of [2, 3]) {
      const h = house(n);
      for (let i = 0; i < n; i += 1) {
        const r = room(h, i);
        const top = i === n - 1;
        assert.equal(r.pieces.some(isAttic), top, `${n} floors, floor ${i}: attic art`);
        assert.equal(Number.isFinite(r.atticFloorY), top, `${n} floors, floor ${i}: attic floor`);
        assert.equal(Number.isFinite(r.atticTop), top, `${n} floors, floor ${i}: decorate camera's attic`);
        const lines = housePlatforms(r, 0, r.width, null);
        assert.equal(lines.some((l) => l.id === 'home-attic-floor'), top, `${n} floors, floor ${i}: attic line`);
        assert.ok(lines.some((l) => l.id === 'home-ceiling'), 'every floor keeps its ceiling');
        assert.equal(atticDropSpot(500, (r.atticFloorY ?? r.frameTop - 35) - 20, r, r.width) != null, top, 'only the top floor takes a stack in its attic');
      }
    }
  });

  it('over a lower floor stands the floor above (its floor tiles, as the stacked house showed them)', () => {
    const h = house(2);
    h.fs.upper[0].floor = 'marble_floor';
    const r = room(h, 0);
    const above = r.pieces.filter((row) => row.above);
    assert.ok(above.length > 0);
    assert.ok(above.every((row) => row.layer === 'frame_v' || row.y + row.h <= r.frameTop), 'nothing of it comes down into this room');
    assert.ok(above.filter((row) => /^marble_floor/.test(row.piece)).every((row) => row.y + row.h === r.frameTop), 'its floor tiles end on the frame between the two');
    assert.ok(above.some((row) => /^marble_floor/.test(row.piece)), 'in the upper floor\'s own floor');
    assert.equal(above.some((row) => /^attic_|^crosssection_ground/.test(row.piece)), false, 'not its attic, not its basement');
    assert.equal(r.top, r.frameTop - 475, 'one storey up');
  });

  it('adding a floor moves the attic up', () => {
    const h = house(1);
    assert.ok(room(h, 0).pieces.some(isAttic));
    h.ground.placed.push({ id: h.ground.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 600, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
    noteDoorPlaced(h.fs, 0, h.ground.nextId - 1);
    addFloor(h.fs, h.ground);
    assert.equal(room(h, 0).pieces.some(isAttic), false);
    assert.equal(room(h, 1).pieces.some(isAttic), true);
  });

  it('a stack left in the old top floor\'s attic falls to that floor\'s room, on its floor or a piece under it', () => {
    const h = house(1);
    const before = room(h, 0);
    const atticY = before.atticFloorY;
    h.ground.placed.push({ id: h.ground.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 600, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
    noteDoorPlaced(h.fs, 0, h.ground.nextId - 1);
    addFloor(h.fs, h.ground);
    const r = room(h, 0);
    const x0 = 900;
    const lines = housePlatforms(r, x0, x0 + r.width, h.ground);
    const rows = [{ id: 1, classTsid: 'cherry', count: 3, x: x0 + 500, y: atticY }];
    assert.equal(settleStacksOntoFloor(rows, lines, h.ground, x0), 1, 'the owner\'s own stack settles');
    assert.equal(rows[0].y, FLOOR);
    assert.equal(rows[0].count, 3, 'nothing is lost');
    // A shared stack (online, or a visitor's view) is drawn where it rests (game.js restingStackYAt).
    assert.equal(restingStackYAt(lines, x0 + 500, atticY, { place: 'room' }), FLOOR);
  });

  it('a visitor sees the owner\'s attic over the top floor only', () => {
    const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null };
    const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
    const h = house(2);
    const homes = { cult: { items: [] }, backYard: { items: [] }, decor: h.ground, floors: { upper: h.fs.upper, links: h.fs.links } };
    const view = { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow' }, homes };
    const ground = visitorHomeScene(engine, view, 'interior');
    const upstairs = visitorHomeScene(engine, view, 'interior', { floor: 1 });
    assert.equal(ground.floor, 0);
    assert.equal(upstairs.floor, 1);
    assert.equal(ground.platforms.some((l) => l.id === 'home-attic-floor'), false, 'no attic over the ground floor');
    assert.equal(upstairs.platforms.some((l) => l.id === 'home-attic-floor'), true, 'the attic over the top floor');
    const one = visitorHomeScene(engine, { ...view, homes: { ...homes, floors: undefined } }, 'interior');
    assert.equal(one.platforms.some((l) => l.id === 'home-attic-floor'), true, 'a one-floor house keeps it');
  });
});
