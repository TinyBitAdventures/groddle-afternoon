/**
 * #1369 (R89): Group Hall Room / Library / visited home end-wall barriers.
 *
 * homes-feature.js keepInsideWalls only runs in the player's own home, so Group Hall Rooms,
 * Group Hall Libraries, and visited homes/towers had no end-wall barriers in houseBarriers()
 * and let avatars walk past end doors into the black void. Now houseBarriers() emits solid
 * end-wall barriers matching innerLeft / innerRight / HALL_SIDE_WALL (mirroring #1271's
 * apartmentWalls()), while keeping 1-floor house roof walks above ceilingY unobstructed.
 * Run: node --test tests/room-end-walls-1369.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display {
  constructor(opts = {}) { super(); this.source = opts.source; }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const { hallRoomScene, houseBarriers, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=ffc9138c');
const { INTERIOR, TOWER_ROOM, createHomeDecorState, defaultTexture } = await import('../public/js/home-decor.js?v=a0946168');
const { HALL_SIDE_WALL, HALL_STYLE, LIBRARY_STYLE } = await import('../public/js/group-hall-style.js?v=d0fdbcb9');
const { NORMAL_BUFF, avatarGround, stepAvatar, steerBody } = await import('../public/js/avatar-step.js?v=69c3b8bb');
const { barriersScreen } = await import('../public/js/street-model.js?v=f049b36b');

function fakeEngine() {
  const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null };
  return new Proxy(base, {
    get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : () => null),
  });
}

function walkRoom(scene, startX, dir, frames = 260, y = INTERIOR.floorY) {
  const lines = scene.platforms;
  const street = { bounds: { l: 0, r: scene.width, t: 0, b: scene.height || 800 }, barriers: scene.background.barriers };
  const barriers = barriersScreen(street);
  const body = { x: startX, y, vx: 0, vy: 0, onGround: true };
  const ground = (gx, gy, vy) => avatarGround(lines, gx, gy, vy, { fallback: y });
  for (let i = 0; i < frames; i += 1) {
    steerBody(body, dir, NORMAL_BUFF);
    stepAvatar(body, { platforms: lines, barriers, worldW: scene.width, worldH: street.bounds.b, ground });
  }
  return body;
}

/** #1983: a closed end wall stands where the room's own clamp stops you, this far inside it (homes-feature.js houseBarriers). */
const WALL_IN = 12;
const HALL_INSET = Math.ceil(HALL_SIDE_WALL.floorAtEnd / HALL_SIDE_WALL.slope) + 12;

describe('#1369 (R89): closed end-wall barriers in Group Hall Room, Library, and visited homes/towers', () => {
  it('Group Hall Room emits left & right end-wall barriers matching HALL_SIDE_WALL and stops avatars inside both ends', () => {
    const engine = fakeEngine();
    const decor = createHomeDecorState({ place: 'hall', wallSegments: 10, wall: HALL_STYLE.wall, floor: HALL_STYLE.floor, ceiling: HALL_STYLE.ceiling });
    const scene = hallRoomScene(engine, decor);
    const leftWall = scene.background.barriers.find((b) => b.id === 'home-left-wall');
    const rightWall = scene.background.barriers.find((b) => b.id === 'home-right-wall');
    assert.ok(leftWall && rightWall, 'both end-wall barriers present');
    assert.equal(leftWall.x, HALL_INSET);
    assert.equal(rightWall.x, scene.width - HALL_INSET);
    assert.equal(leftWall.pc_perm, null);
    assert.equal(rightWall.pc_perm, null);

    const atLeft = walkRoom(scene, 400, -1);
    assert.ok(atLeft.x >= HALL_INSET, `stopped inside left hall wall (x=${atLeft.x})`);
    assert.ok(atLeft.x > HALL_SIDE_WALL.frame, 'never reaches outer frame / black void');

    const atRight = walkRoom(scene, scene.width - 400, 1);
    assert.ok(atRight.x <= scene.width - HALL_INSET, `stopped inside right hall wall (x=${atRight.x})`);
    assert.ok(atRight.x < scene.width - HALL_SIDE_WALL.frame, 'never reaches outer frame / black void');
  });

  it('Group Hall Room with a standard house wallpaper on an end wall uses innerLeft / innerRight for that end', () => {
    const engine = fakeEngine();
    const walls = Array(10).fill(HALL_STYLE.wall);
    walls[9] = defaultTexture('wall');
    const decor = createHomeDecorState({ place: 'hall', wallSegments: 10, wall: HALL_STYLE.wall, walls, floor: HALL_STYLE.floor, ceiling: HALL_STYLE.ceiling });
    const scene = hallRoomScene(engine, decor);
    const leftWall = scene.background.barriers.find((b) => b.id === 'home-left-wall');
    const rightWall = scene.background.barriers.find((b) => b.id === 'home-right-wall');
    assert.equal(leftWall.x, HALL_INSET);
    assert.equal(rightWall.x, scene.background.room.innerRight - WALL_IN);
  });

  it('Group Hall Library emits left & right end-wall barriers matching HALL_SIDE_WALL and stops avatars inside both ends', () => {
    const engine = fakeEngine();
    const decor = createHomeDecorState({ place: 'library', wallSegments: 10, wall: LIBRARY_STYLE.wall, floor: LIBRARY_STYLE.floor, ceiling: LIBRARY_STYLE.ceiling });
    const scene = hallRoomScene(engine, decor, { endDoors: false });
    const leftWall = scene.background.barriers.find((b) => b.id === 'home-left-wall');
    const rightWall = scene.background.barriers.find((b) => b.id === 'home-right-wall');
    assert.ok(leftWall && rightWall, 'Library emits both end walls');
    assert.equal(leftWall.x, HALL_INSET);
    assert.equal(rightWall.x, scene.width - HALL_INSET);

    const atLeft = walkRoom(scene, 350, -1);
    const atRight = walkRoom(scene, scene.width - 350, 1);
    assert.ok(atLeft.x >= HALL_INSET && atRight.x <= scene.width - HALL_INSET);
  });

  it('visited house ground floor keeps left open to the back yard and stops visitors at the closed right end wall', () => {
    const engine = fakeEngine();
    const view = { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow' }, homes: { cult: { items: [] }, backYard: { items: [] }, decor: { wallSegments: 7, placed: [] } } };
    const scene = visitorHomeScene(engine, view, 'interior');
    const ids = scene.background.barriers.map((b) => b.id);
    assert.equal(ids.includes('home-left-wall'), false, 'left end stays open to back yard');
    assert.equal(ids.includes('home-right-wall'), true, 'closed right end wall present');

    const rightWall = scene.background.barriers.find((b) => b.id === 'home-right-wall');
    const atRight = walkRoom(scene, scene.width - 300, 1);
    assert.ok(atRight.x <= rightWall.x, `visitor stopped cleanly at right wall (${atRight.x} <= ${rightWall.x})`);
  });

  it('visited house upper floor and visited Tower floor stop visitors at both closed end walls', () => {
    const engine = fakeEngine();
    const view = {
      owner: { id: 7, name: 'Owner' },
      home: { style: 'meadow' },
      homes: {
        decor: { wallSegments: 7, placed: [] },
        floors: { upper: [{ wallSegments: 7, placed: [] }] },
        tower: { floors: [{ layout: 'tower', placed: [] }] },
      },
    };
    const upper = visitorHomeScene(engine, view, 'interior', { floor: 1 });
    const uLeft = upper.background.barriers.find((b) => b.id === 'home-left-wall');
    const uRight = upper.background.barriers.find((b) => b.id === 'home-right-wall');
    assert.ok(uLeft && uRight, 'visited upper floor has both closed end walls');
    assert.equal(uLeft.x, upper.background.room.innerLeft + WALL_IN);
    assert.equal(uRight.x, upper.background.room.innerRight - WALL_IN);
    assert.ok(walkRoom(upper, 300, -1).x >= upper.background.room.innerLeft);
    assert.ok(walkRoom(upper, upper.width - 300, 1).x <= upper.background.room.innerRight);

    const tower = visitorHomeScene(engine, view, 'tower', { floor: 0 });
    const tLeft = tower.background.barriers.find((b) => b.id === 'home-left-wall');
    const tRight = tower.background.barriers.find((b) => b.id === 'home-right-wall');
    assert.ok(tLeft && tRight, 'visited Tower floor has both closed end walls');
    assert.equal(tLeft.x, TOWER_ROOM.innerLeft + WALL_IN);
    assert.equal(tRight.x, TOWER_ROOM.innerRight - WALL_IN);
    assert.ok(walkRoom(tower, 400, -1).x >= TOWER_ROOM.innerLeft);
    assert.ok(walkRoom(tower, tower.width - 300, 1).x <= TOWER_ROOM.innerRight);
  });

  it('houseBarriers with a minimal mock room lacking innerLeft/innerRight emits no spurious end walls', () => {
    assert.deepEqual(houseBarriers({ leftOpen: false }, 0, null), []);
  });
});
