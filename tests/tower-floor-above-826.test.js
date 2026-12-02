/**
 * Report #826, Austin's ruling (2026-11-30): a Tower floor never shows open sky above it. Draw the
 * built floor over every Tower floor that has one (Glitch's Tower was one location, its floors a
 * storey apart: glitch-GameServerJS locations/tower.js tower_get_bounds 537-556, so the camera saw
 * the floor above); over the top floor a plain dark ceiling (like an attic); while a new floor is
 * going up it stays plain dark until it is built (no frame of it). Before, towerPieces drew nothing
 * over a floor's top frame and the canvas sky showed (home-wallpaper.js towerPieces; floorAbove is
 * null for Tower floors, homes-feature.js).
 * Run: node --test tests/tower-floor-above-826.test.js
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

const homes = await import('../public/js/features/homes-feature.js?v=0ca5cfc4');
const { visitorHomeScene } = homes;
const { INTERIOR, createHomeDecorState } = await import('../public/js/home-decor.js?v=bccad3ea');
const { roomPieces } = await import('../public/js/home-wallpaper.js?v=efeff56a');

const TOWER = { wall: 'grey_unfinished', floor: 'starter_crappy', ceiling: 'starter_crappy_ceiling', wallSegments: 6, layout: 'tower' };
const PAPERED = { ...TOWER, wall: 'woodpanel_1', floor: 'woodpanel_1' };

/** A visit to floor `floor` of a Tower of `floors` built floors (`expanding`: a new floor going up). */
function visitTower(floors, floor, { expanding = false } = {}) {
  const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null, register: () => { throw new Error('nothing upstairs is a target'); } };
  const data = {};
  base.setData = (k, v) => { data[k] = v; };
  const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
  const towerDecor = Array.from({ length: floors }, () => ({ ...PAPERED }));
  const view = { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow' }, homes: { cult: { items: [] }, backYard: { items: [] }, decor: {}, tower: { built: true, floors, expanding }, towerDecor } };
  const scene = visitorHomeScene(engine, view, 'tower', { floor });
  return { scene, data, room: scene.background.room };
}

const frameRows = (room) => room.pieces.filter((r) => r.layer === 'frame_h');

describe('#826: what is over a Tower floor', () => {
  it('towerPieces draws the floor above one storey up, without a second copy of the shared frame (fails before)', () => {
    const room = roomPieces(TOWER, { floorY: INTERIOR.floorY, above: PAPERED });
    const lone = roomPieces(TOWER, { floorY: INTERIOR.floorY });
    assert.equal(room.pitch, 486, '458 + the 28 px frame (tower.js floor_height)');
    const up = room.pieces.filter((r) => r.above);
    assert.ok(up.length > 10, `the floor above's pieces (${up.length})`);
    assert.ok(up.every((r) => r.y + r.h <= room.frameTop), 'every one over this floor\'s top frame');
    assert.ok(up.some((r) => r.target === undefined && r.layer === 'base' && r.y + r.h === room.frameTop), 'its boards end on the shared frame');
    assert.equal(frameRows(room).length, 3, 'this floor\'s two frames and the floor above\'s top frame');
    assert.equal(room.top, lone.top - room.pitch, 'the room reaches one storey higher');
    assert.equal(room.cap, undefined, 'no dark ceiling under a built floor');
    assert.equal(room.walls.length, lone.walls.length, 'nothing upstairs is a wall to paper');
  });

  it('a top floor gets a plain dark ceiling over its top frame, not sky (fails before)', () => {
    const room = roomPieces(TOWER, { floorY: INTERIOR.floorY, cap: true });
    assert.deepEqual(room.cap, { x: 0, w: room.width, bottom: room.frameTop });
    assert.equal(room.top, room.frameTop);
    assert.equal(roomPieces(TOWER, { floorY: INTERIOR.floorY }).cap, undefined, 'a picture of the Tower asks for none');
  });

  it('towerFloorAboveIndex: a floor with a built floor over it, never the floor going up (fails before)', () => {
    const at = (floors, expanding = false) => Array.from({ length: floors + (expanding ? 1 : 0) }, (_, f) => homes.towerFloorAboveIndex({ built: true, floors, expanding }, f));
    assert.equal(typeof homes.towerFloorAboveIndex, 'function');
    assert.deepEqual(at(1), [-1], 'one floor: dark over it');
    assert.deepEqual(at(2), [1, -1]);
    assert.deepEqual(at(3), [1, 2, -1]);
    assert.deepEqual(at(9), [1, 2, 3, 4, 5, 6, 7, 8, -1]);
    assert.deepEqual(at(3, true), [1, 2, -1, -1], 'the top floor and the floor going up stay dark until it is built');
    assert.equal(homes.towerFloorAboveIndex({ built: false, floors: 2 }, 0), -1);
  });

  it('a visit: floor 1 of 2 draws floor 2 and its elevator one storey up, floor 2 the dark ceiling (fails before)', () => {
    const low = visitTower(2, 0);
    assert.ok(low.room.pieces.some((r) => r.above), 'floor 2\'s walls and boards');
    assert.equal(low.room.cap, undefined);
    const up = low.scene.background.upstairs;
    assert.ok(up, 'what stands on floor 2');
    assert.equal(up.y, -low.room.pitch);
    assert.ok(up.children.some((k) => k.x === 90), 'floor 2\'s elevator');
    assert.equal(up.eventMode, 'none');
    assert.equal(up.interactiveChildren, false);
    assert.equal(low.scene.background.cameraTopReach, -low.room.top, 'the camera may rise to see it');
    assert.equal(low.data.homeUpstairs?.startsWith('tower1:'), true, low.data.homeUpstairs);
    assert.equal(low.data.homeTowerCap, '0');
    const top = visitTower(2, 1);
    assert.equal(top.room.pieces.some((r) => r.above), false);
    assert.ok(top.room.cap, 'the top floor: a plain dark ceiling');
    assert.equal(top.data.homeTowerCap, '1');
    assert.equal('cameraTopReach' in top.scene.background, false, 'the top floor keeps its camera');
  });

  it('a Tower of 3: floors 1 and 2 see the floor above; while floor 4 goes up, floor 3 and floor 4 stay dark (fails before)', () => {
    assert.ok(visitTower(3, 0).room.pieces.some((r) => r.above));
    assert.ok(visitTower(3, 1).room.pieces.some((r) => r.above));
    assert.ok(visitTower(3, 2).room.cap);
    const under = visitTower(3, 2, { expanding: true });
    assert.ok(under.room.cap, 'the floor under the one being built: dark, no frame of the new floor');
    assert.equal(frameRows(under.room).length, 2, 'its own two frames only');
    const building = visitTower(3, 3, { expanding: true });
    assert.equal(building.scene.construction, true);
    assert.ok(building.room.cap, 'the floor being built: dark over its base frame, not sky');
  });
});
