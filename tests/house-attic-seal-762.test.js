/**
 * Report #762 (Housing Interior Difference: The Attic), part 2: the attic is sealed.
 * Glitch's house had a ceiling plat 413 px over the walk line, solid from below for players
 * (glitch-GameServerJS locations/inc_homes.js homes_rebuild_floor 934-939, platform_pc_perm 1), an
 * attic floor hard both ways (homes_rebuild_attic 1605-1611) and, on its left-open end, the house's
 * outer wall up past the attic (627-633) and the frame post's wall up to the ceiling (1409-1415);
 * a Tower floor its own ceiling plat (tower.js 283-288). Players got into the attic in the May 2012
 * test houses and Tiny Speck sealed it. The remake's room had its floor and nothing over it, so with
 * Levitate (part 1) anyone rose into the attic. Austin's ruling: no player, levitating or jumping,
 * from the floor, the back yard or the top of a tall shelf, reaches the attic; the owner still sets
 * things up there in Decoration Mode, and what lies there is in reach as Glitch's 300 px verb reach
 * allowed (main.js doVerb 2939-2967), with no line of sight.
 * Run: node --test tests/house-attic-seal-762.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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

const { atticDropSpot, housePlatforms, houseBarriers, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=7070982e');
const { INTERIOR, FURNITURE_HEADROOM, createHomeDecorState, furniturePlatforms, placeFurniture } = await import('../public/js/home-decor.js?v=e05ab4b8');
const { roomPieces } = await import('../public/js/home-wallpaper.js?v=060cf920');
const { NORMAL_BUFF, avatarGround, stepAvatar, steerBody } = await import('../public/js/avatar-step.js?v=91deacc2');
const { avatarHeadReach, barriersScreen } = await import('../public/js/street-model.js?v=4ded635c');
const { behindFloor } = await import('../public/js/reach.js?v=1cb48301');
const { decorLook } = await import('../public/js/ui/home-builder.js?v=51e69495');
const { cutFloorLines } = await import('../public/js/home-floor-holes.js?v=8091c12f');
const { restingStackYAt } = await import('../public/js/walk-surface.js?v=a5f17b4c');

const root = join(import.meta.dirname, '..');
const GSJS = join(root, '../glitch-GameServerJS');
const FLOOR = INTERIOR.floorY;
const HEAD = avatarHeadReach(1).reach;
const YARD_W = 900;

/** The owner's ground floor: the back yard (x 0..YARD_W) then the room, as interiorBackground builds it. */
function groundFloor(decor = createHomeDecorState({})) {
  const room = roomPieces(decor, { floorY: FLOOR, leftOpen: true });
  const x0 = YARD_W;
  const width = x0 + room.width;
  const lines = housePlatforms(room, x0, width, decor);
  const street = { bounds: { l: 0, r: width, t: 0, b: room.bottom }, barriers: houseBarriers(room, x0) };
  return { room, x0, width, lines, barriers: barriersScreen(street), worldH: room.bottom };
}

/**
 * Frames of a levitating avatar pressing the lift every frame (the most anyone can rise: a Space tap
 * in the air sets vy to -7.4 x jump, meditation-feature.js liftInAir), steering `dir(i)`. Returns
 * the body and the frames it was over the ceiling inside the house.
 */
function levitate(body, place, frames, dir = () => 0, { lift = 7.4 } = {}) {
  const { lines, barriers, width, worldH, x0 = 0, room } = place;
  const ground = (x, y, vy) => avatarGround(lines, x, y, vy, { fallback: FLOOR });
  const buff = { ...NORMAL_BUFF, gravity: 0.85 };
  const over = [];
  for (let i = 0; i < frames; i += 1) {
    steerBody(body, dir(i), buff);
    if (lift) {
      body.vy = Math.min(body.vy, -lift);
      body.onGround = false;
    }
    stepAvatar(body, { platforms: lines, barriers, worldW: width, worldH, buff, ground });
    if (body.x >= x0 && body.y < INTERIOR.ceilingY + HEAD - 0.5) over.push({ i, x: Math.round(body.x), y: Math.round(body.y) });
  }
  return { body, over };
}

const at = (x, y = FLOOR) => ({ x, y, vx: 0, vy: 0, onGround: true });

describe('#762: the house has Glitch\'s ceiling, attic floor and walls', () => {
  it('Glitch\'s plats: the ceiling solid from below 413 px up, the attic floor hard both ways, the outer wall', { skip: !existsSync(GSJS) && 'no glitch-GameServerJS' }, () => {
    const src = readFileSync(join(GSJS, 'locations/inc_homes.js'), 'utf8');
    assert.match(src, /'platform_pc_perm'\t: 1,\n\t\t'start'\t\t\t: \{'x' : ceiling_start,\t\t'y': 0 - \(456 \+ cfg\.frame_height\)\}/);
    assert.match(src, /'platform_pc_perm'\t: null,\n\t\t\t'start'\t\t\t: \{ x: x, y: y - cfg\.attic_platform \}/);
    assert.match(src, /var h = house_h \+ cfg\.attic_h - y;/);
    assert.match(readFileSync(join(GSJS, 'locations/tower.js'), 'utf8'), /plats\.push\(\{ \/\/ ceiling/);
  });

  it('the room\'s lines carry a ceiling and an attic floor (fails on v0.80.0)', () => {
    const { room, x0, width, lines } = groundFloor();
    const ceiling = lines.find((l) => l.id === 'home-ceiling');
    const attic = lines.find((l) => l.id === 'home-attic-floor');
    assert.ok(ceiling, 'a ceiling line');
    assert.equal(ceiling.y1, FLOOR - 413);
    assert.equal(ceiling.pcPerm, 1);
    assert.equal(ceiling.x2, width);
    assert.ok(attic, 'an attic floor');
    assert.equal(attic.pcPerm, null);
    assert.equal(attic.y1, room.atticFloorY);
    assert.ok(ceiling.x1 < x0 && ceiling.x2 === width, 'the ceiling from the outer wall to the room\'s end');
    assert.ok(attic.x1 > x0 + 4 && attic.x2 === width, 'the attic floor from the frame post: no foot outside the wall finds it');
    assert.ok(attic.y1 < ceiling.y1, 'over the ceiling');
    assert.deepEqual(houseBarriers(room, x0).map((b) => b.id), ['home-outer-wall', 'home-frame-wall', 'home-right-wall'], 'the outer wall, frame post, and closed right end wall');
  });

  it('levitating from the floor anywhere in the room, the head stops under the ceiling (fails on v0.80.0)', () => {
    const place = groundFloor();
    for (const x of [place.x0 + 60, place.x0 + 300, place.x0 + 700, place.width - 30]) {
      const { body, over } = levitate(at(x), place, 400);
      assert.deepEqual(over, [], `x ${x}: rose over the ceiling`);
      assert.ok(Math.abs(body.y - (INTERIOR.ceilingY + HEAD)) < 1, `x ${x}: pressed under the ceiling (feet ${body.y})`);
    }
  });

  it('levitating while steering about the room never gets over the ceiling', () => {
    const place = groundFloor();
    const { over } = levitate(at(place.x0 + 400), place, 1200, (i) => (Math.floor(i / 150) % 2 ? 1 : -1));
    assert.deepEqual(over, []);
  });

  it('from the back yard, up to the top and over: the outer wall keeps the attic shut (fails on v0.80.0)', () => {
    const place = groundFloor();
    const { body, over } = levitate(at(place.x0 - 300, place.room.groundY), place, 900, (i) => (i < 300 ? 0 : 1));
    assert.deepEqual(over.slice(0, 3), [], 'got into the house over the ceiling');
    assert.ok(body.x < place.x0, `held at the outer wall (x ${body.x})`);
  });

  it('rising in the back yard beside the outer wall and letting go, you come down in the yard, not on the attic floor', () => {
    const place = groundFloor();
    const { body } = levitate(at(place.x0 - 60, place.room.groundY), place, 400, (i) => (i < 100 ? 0 : 1));
    assert.ok(body.x < place.x0 && body.y < place.room.atticFloorY, `up beside the wall (x ${body.x}, feet ${body.y})`);
    const ground = (x, y, vy) => avatarGround(place.lines, x, y, vy, { fallback: FLOOR });
    for (let i = 0; i < 300; i += 1) stepAvatar(body, { platforms: place.lines, barriers: place.barriers, worldW: place.width, worldH: place.worldH, ground });
    // The yard's ground or the foot of the ramp up into the house, never the attic's floor.
    assert.ok(body.onGround && body.y >= FLOOR - 1, `landed down in the yard (feet ${body.y})`);
  });

  it('pressed into the corner between the outer wall and the frame post, the ceiling stops the head', () => {
    const place = groundFloor();
    // In the way in, straight up between the two walls, then pressing left into the outer wall (which
    // holds the body 1 px off its face), then right over the frame post.
    for (const start of [place.x0 + 2, place.x0 + 5, place.x0 + 30]) {
      const { body, over } = levitate(at(start, FLOOR + 30), place, 900, (i) => (i < 60 ? 0 : i < 400 ? -1 : 1));
      assert.deepEqual(over.slice(0, 3), [], `from x ${start}`);
      assert.ok(body.y > INTERIOR.ceilingY, `from x ${start}: back under the ceiling (feet ${Math.round(body.y)})`);
    }
    // The corner itself: held against the outer wall's face, the head meets the ceiling.
    const { body } = levitate(at(place.x0 + 1, place.room.wallFoot - 10), place, 200, () => -1);
    assert.equal(Math.round(body.x), place.x0 + 1);
    assert.ok(Math.abs(body.y - (INTERIOR.ceilingY + HEAD)) < 1, `the ceiling stopped the head (feet ${Math.round(body.y)})`);
  });

  it('standing on the tallest shelf a player can climb, a jump or a lift stays under the ceiling', () => {
    const decor = createHomeDecorState({ storage: { furniture_shelf: 3, furniture_bookcase: 1 } });
    for (const [c, x, y] of [['furniture_shelf', 300, 330], ['furniture_shelf', 600, 360], ['furniture_shelf', 900, 420]]) {
      assert.equal(placeFurniture(decor, {}, c, { x, y }).ok, true, c);
    }
    const place = groundFloor(decor);
    const shelves = furniturePlatforms(decor, place.x0);
    assert.ok(shelves.length >= 1, 'a shelf line to stand on');
    const top = shelves.reduce((a, b) => (Math.min(b.y1, b.y2) < Math.min(a.y1, a.y2) ? b : a));
    assert.ok(Math.min(top.y1, top.y2) >= INTERIOR.ceilingY + FURNITURE_HEADROOM, 'no shelf line nearer the ceiling than the head');
    const x = Math.round((top.x1 + top.x2) / 2);
    const { over } = levitate(at(x, Math.min(top.y1, top.y2)), place, 600, (i) => (i % 200 < 100 ? 1 : -1));
    assert.deepEqual(over, []);
  });

  it('an upper floor and a Tower floor have the ceiling too (fails on v0.80.0)', () => {
    const upper = roomPieces(createHomeDecorState({}), { floorY: FLOOR });
    const tower = roomPieces(createHomeDecorState({ layout: 'tower', wallSegments: 6 }), { floorY: FLOOR });
    for (const room of [upper, tower]) {
      const lines = housePlatforms(room, 0, room.width, null);
      assert.equal(room.ceilingY, INTERIOR.ceilingY);
      const place = { room, lines, barriers: [], width: room.width, worldH: room.bottom, x0: 0 };
      for (const x of [30, room.width / 2, room.width - 30]) assert.deepEqual(levitate(at(x), place, 400).over, [], `${room.elevator ? 'tower' : 'upper'} x ${x}`);
    }
    assert.equal(housePlatforms(tower, 0, tower.width).some((l) => l.id === 'home-attic-floor'), false, 'no attic over a Tower floor (tower.js 524)');
  });

  it('a visitor\'s copy of the house has the same ceiling, attic floor and walls', () => {
    const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null };
    const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
    const view = { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow' }, homes: { cult: { items: [] }, backYard: { items: [] }, decor: { wallSegments: 9, placed: [] } } };
    const scene = visitorHomeScene(engine, view, 'interior');
    assert.ok(scene.platforms.some((l) => l.id === 'home-ceiling'));
    assert.ok(scene.platforms.some((l) => l.id === 'home-attic-floor'));
    // #1081/#1369: on a one-floor house with its style's roof top (the Cottage's here), the roof's end at the chimney plus the closed right end wall.
    assert.deepEqual(scene.background.barriers.map((w) => w.id), ['home-outer-wall', 'home-frame-wall', 'home-roof-end', 'home-right-wall']);
  });

  it('game.js gives a home scene\'s and a visit scene\'s street its walls (stepAvatar reads barriersScreen(currentStreet))', () => {
    const src = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(src, /barriers: Array\.isArray\(bgLayer\.barriers\) \? bgLayer\.barriers : \[\],/);
    assert.match(src, /barriers: Array\.isArray\(scene\.barriers\) \? scene\.barriers : Array\.isArray\(scene\.background\?\.barriers\) \? scene\.background\.barriers : \[\],/);
  });

  it('a fall through a floor hole cuts the floor, never the ceiling or the attic floor', () => {
    const { lines } = groundFloor();
    const cut = cutFloorLines(lines, 1200, 1400);
    assert.ok(cut.some((l) => l.id === 'home-ceiling' && l.x1 < 1200 && l.x2 > 1400));
    assert.ok(cut.some((l) => l.id === 'home-attic-floor' && l.x1 < 1200 && l.x2 > 1400));
  });
});

describe('#762: the attic in Decoration Mode and for visitors', () => {
  it('a stack let go over the attic rests on its floor; under it, it falls through the ceiling to the room', () => {
    const { room } = groundFloor();
    const w = room.width;
    assert.deepEqual(atticDropSpot(500, room.atticFloorY - 20, room, w), { x: 500, y: room.atticFloorY, on: null, attic: true });
    assert.equal(atticDropSpot(500, room.atticFloorY + 8, room, w)?.y, room.atticFloorY, 'a plat just over the pointer still counts (HandOfDecorator plat_under_allowance)');
    assert.equal(atticDropSpot(500, room.ceilingY - 5, room, w), null, 'between the ceiling and the attic floor it falls into the room');
    assert.equal(atticDropSpot(5, room.atticFloorY - 20, room, w).x, INTERIOR.endCapW, 'kept inside the end walls');
    assert.equal(atticDropSpot(500, 100, { ceilingY: 207 }, w), null, 'a Tower floor has no attic');
  });

  it('a stack saved in the attic stays there; one saved between the ceiling and the attic floor falls to the floor', () => {
    const { lines, room } = groundFloor();
    assert.equal(restingStackYAt(lines, 1400, room.atticFloorY, { place: 'room' }), room.atticFloorY);
    assert.equal(restingStackYAt(lines, 1400, room.ceilingY - 10, { place: 'room' }), FLOOR);
  });

  it('the decorate camera scrolls up to the attic on a house floor', () => {
    const base = { playerY: FLOOR, anchor: 0.75, view: 408, top: 40, bottom: 120, ceilingTop: INTERIOR.ceilingTop, floorFront: INTERIOR.floorFront };
    const { room } = groundFloor();
    const without = decorLook(base);
    const withAttic = decorLook({ ...base, atticTop: room.atticTop });
    assert.ok(withAttic.lo < without.lo, 'it looks higher');
    assert.equal(withAttic.ceiling, without.ceiling, 'a ceiling piece in hand still frames the ceiling band');
    assert.equal(withAttic.lo, Math.round(room.atticTop - 40 - 10 - FLOOR + 408 * 0.75));
  });

  it('nothing stands between a player and the attic\'s things but Glitch\'s 300 px reach (no line of sight)', () => {
    const { lines, room } = groundFloor();
    const box = { left: 1390, right: 1410, top: room.atticFloorY - 20, bottom: room.atticFloorY };
    // On a shelf 200 px under the attic floor: in reach as Glitch had it; nothing behind a floor.
    assert.equal(behindFloor(lines, { x: 1400, y: room.atticFloorY + 200 - 55 }, box, null, { feetY: room.atticFloorY + 200 }), false);
    // A floor line still separates (the room's floor from the basement under it).
    const under = { left: 1390, right: 1410, top: FLOOR + 30, bottom: FLOOR + 50 };
    assert.equal(behindFloor(lines, { x: 1400, y: FLOOR - 55 }, under, null, { feetY: FLOOR }), true);
  });
});
