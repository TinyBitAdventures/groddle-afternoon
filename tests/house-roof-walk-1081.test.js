/**
 * Report #1081 (I367), Austin 2026-12-08: "One-floor houses first, every style; hatch on the top
 * floor; visitors as on any floor" (ours, inventions house-roof-walk). In 2012 Glitch's house interior stood no
 * line over the top floor (inc_homes.js 507-513: the location's top cut through the attic) and the outer wall ran
 * past the attic (627-633). Here a one-floor house stands a roof line along the attic's flat top frame, the
 * camera rises to it, the hatch climbs onto it, and a step off its left end drops into the back yard; the attic
 * stays sealed (I229) and two- and three-floor houses keep their top floors as they were.
 * Run: node --test tests/house-roof-walk-1081.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { readFileSync } from 'node:fs';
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

const { HOUSE_ROOF_CAMERA_REACH, floorAbove, houseBarriers, housePlatforms, roofFallSpot, houseRoofCameraReach, houseRoofWalkTop } = await import('../public/js/features/homes-feature.js?v=542799f5');
const { INTERIOR, createHomeDecorState, floorRestY } = await import('../public/js/home-decor.js?v=9ca52f04');
const { createFloorsState, noteDoorPlaced, addFloor, DOOR_CLASS } = await import('../public/js/home-floors.js?v=d3f3368f');
const { roomPieces, HOUSE_ROOF_INSET } = await import('../public/js/home-wallpaper.js?v=060cf920');
const { ROOF_FALL, ROOF_HATCH, offUpperRoof, houseHasRoofWalk, houseHatchLeadsInside, houseHatchX, interiorRoofExit, roofHatchExit } = await import('../public/js/roof-hatch.js?v=0837f4c8');
const { houseLines } = await import('../public/js/home-house.js?v=62a06dcb');
const { roofJumpStep, roofUnder } = await import('../public/js/rooftop.js?v=b2264ed0');
const { NORMAL_BUFF, avatarGround, stepAvatar, steerBody } = await import('../public/js/avatar-step.js?v=91deacc2');
const { avatarHeadReach, barriersScreen } = await import('../public/js/street-model.js?v=4ded635c');
const { LOT_HOUSE_CHASSIS, LOT_HOUSE_ROOFS, QUARTER_HOUSES } = await import('../public/js/lot-houses.js?v=e9af4677');

const FLOOR = INTERIOR.floorY;
const YARD_W = 900;
const HEAD = avatarHeadReach(1).reach;
/** game.js CAMERA_PIN_HEADROOM: a Glitch's height over the feet. */
const GLITCH_H = 110;

/** A house of `n` floors, `segs` wall segments wide, built as the game builds them. */
function house(n, segs = 7) {
  const ground = createHomeDecorState({});
  ground.wallSegments = segs;
  ground.walls = Array(segs).fill(ground.wall);
  const fs = createFloorsState({}, ground);
  for (let f = 1; f < n; f += 1) {
    const top = f === 1 ? ground : fs.upper[f - 2];
    top.placed.push({ id: top.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 600, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
    assert.equal(noteDoorPlaced(fs, f - 1, top.nextId - 1).ok, true);
    assert.equal(addFloor(fs, ground).ok, true);
  }
  return { ground, fs, floor: (i) => (i ? fs.upper[i - 1] : ground) };
}

/** Floor `i`'s room as interiorBackground draws it (the ground floor opens onto the yard). */
function room(h, i) {
  return roomPieces(h.floor(i), { floorY: FLOOR, leftOpen: i === 0, above: floorAbove(h.fs, h.ground, h.floor(i)) });
}

/** A one-floor house's ground floor with its back yard, as the scene's lines and walls. */
function place(segs = 7) {
  const r = room(house(1, segs), 0);
  const x0 = YARD_W;
  const width = x0 + r.width;
  const lines = housePlatforms(r, x0, width, null);
  const barriers = barriersScreen({ bounds: { l: 0, r: width, t: 0, b: r.bottom }, barriers: houseBarriers(r, x0) });
  return { room: r, x0, width, lines, barriers, worldH: r.bottom, worldT: houseRoofWalkTop(r) };
}

function run(body, p, frames, dir = () => 0, { jumpAt = -1 } = {}) {
  const ground = (x, y, vy) => avatarGround(p.lines, x, y, vy, { fallback: FLOOR });
  const trail = [];
  let watch = null;
  let landed = false;
  for (let i = 0; i < frames; i += 1) {
    steerBody(body, dir(i), NORMAL_BUFF);
    if (i === jumpAt && body.onGround) {
      body.vy = -7.4;
      body.onGround = false;
    }
    stepAvatar(body, { platforms: p.lines, barriers: p.barriers, worldW: p.width, worldT: p.worldT, worldH: p.worldH, ground });
    const step = roofJumpStep(watch, body, p.lines);
    watch = step.state;
    landed ||= step.landed;
    trail.push({ x: body.x, y: body.y });
  }
  return { body, trail, landed };
}

const roofOf = (lines) => lines.find((l) => l.id === 'home-roof');

describe('#1081: the roof line, on a one-floor house only', () => {
  it('every width 7-20: a roof line along the attic\'s top frame, marked roof, solid from the top', () => {
    for (let segs = 7; segs <= 20; segs += 1) {
      const { room: r, x0, width, lines } = place(segs);
      const roof = roofOf(lines);
      assert.ok(roof, `${segs}: a roof line`);
      assert.equal(roof.roof, true);
      assert.equal(roof.pc_perm, -1);
      assert.equal(roof.y1, r.top + HOUSE_ROOF_INSET, `${segs}: on the attic art's top band`);
      assert.equal(roof.y1, roof.y2);
      assert.equal(roof.x2, width, `${segs}: to the room's right end`);
      assert.ok(roof.x1 > x0 && roof.x1 <= x0 + 4, `${segs}: from the outer wall`);
      assert.ok(roof.y1 < r.atticFloorY, 'over the attic floor');
    }
  });

  it('a two- or three-floor house: none under its top floor, and none there unless it is asked for (I745)', () => {
    for (const n of [2, 3]) {
      const h = house(n);
      for (let i = 0; i < n; i += 1) {
        const r = room(h, i);
        assert.equal(r.roofY, undefined, `${n} floors, floor ${i}`);
        assert.equal(roofOf(housePlatforms(r, i === 0 ? YARD_W : 0, r.width, null)), undefined);
        assert.equal(houseRoofCameraReach(r), 0);
        assert.equal(houseRoofWalkTop(r), 0);
      }
      // The ground floor's outer wall is as it was: house_h + attic_h over the ground (inc_homes.js 627-633).
      assert.equal(room(h, 0).wallTop, -85);
    }
    for (const n of [1, 2, 3]) assert.equal(houseHasRoofWalk({ chassis: 'cottage' }, n), true, `cottage ${n}`);
    const flat = { chassis: LOT_HOUSE_CHASSIS, config: { sprite: Object.keys(LOT_HOUSE_ROOFS)[0] } };
    assert.deepEqual([1, 2, 3].map((n) => houseHasRoofWalk(flat, n)), [true, false, false], 'a flat house keeps its street roof');
  });
});

describe('#1081: the camera over the roof', () => {
  it('cameraTopReach lets the feet on the roof sit a Glitch\'s height and more under the view\'s top (under the phone\'s top bar)', () => {
    const { room: r, lines } = place();
    const reach = houseRoofCameraReach(r);
    assert.equal(reach, HOUSE_ROOF_CAMERA_REACH);
    // game.js cameraTopLimit = the phone's top bar (cameraTopSlack, world px) + cameraTopReach, so at the camera's
    // highest the view under the bar starts `reach` over y 0, whatever the bar's height (384x748, 390x844).
    const feetUnderBar = roofOf(lines).y1 + reach;
    assert.ok(feetUnderBar >= GLITCH_H + 60, `feet ${feetUnderBar} px under the bar`);
    // The feet stop a Glitch's height under the reach, so a jump off the roof keeps the head in view.
    assert.equal(houseRoofWalkTop(r), -(reach - GLITCH_H));
    assert.ok(houseRoofWalkTop(r) < roofOf(lines).y1 - 150, 'room over the roof for a jump');
  });

  it('a jump on the roof rises over the scene\'s top and comes back down on the roof (stepAvatar worldT)', () => {
    const p = place();
    const roof = roofOf(p.lines);
    const body = { x: p.x0 + 400, y: roof.y1, vx: 0, vy: 0, onGround: true };
    const { trail } = run(body, p, 120, () => 0, { jumpAt: 1 });
    assert.ok(Math.min(...trail.map((t) => t.y)) < roof.y1 - 60, 'rose over the roof');
    assert.ok(Math.min(...trail.map((t) => t.y)) >= p.worldT, 'never over the walk top');
    assert.ok(body.onGround && Math.abs(body.y - roof.y1) < 1, `back on the roof (feet ${body.y})`);
  });

  it('without worldT the feet stop at 0, as every street\'s do', () => {
    const p = { ...place(), worldT: 0 };
    const body = { x: p.x0 + 400, y: 200, vx: 0, vy: -20, onGround: false };
    run(body, p, 1);
    assert.ok(body.y >= 0);
  });
});

describe('#1081: the wall cut, the yard landing', () => {
  it('the outer wall stops at the roof line; the frame post\'s wall is unchanged', () => {
    const { room: r, x0 } = place();
    const [outer, post] = houseBarriers(r, x0);
    assert.equal(outer.id, 'home-outer-wall');
    assert.equal(outer.y, r.roofY, 'the wall\'s top is the roof');
    assert.equal(outer.y + outer.h, r.wallFoot);
    assert.equal(post.id, 'home-frame-wall');
    assert.equal(post.y, r.ceilingY);
  });

  it('walking off the roof\'s left end drops into the back yard: the jump-off watch lands, never in the attic', () => {
    for (const segs of [7, 13, 20]) {
      const p = place(segs);
      const roof = roofOf(p.lines);
      const body = { x: p.x0 + 120, y: roof.y1, vx: 0, vy: 0, onGround: true };
      const { trail, landed } = run(body, p, 400, (i) => (i < 60 ? -1 : 0));
      assert.ok(body.onGround && body.x < p.x0, `${segs}: in the yard (x ${Math.round(body.x)})`);
      assert.ok(Math.abs(body.y - p.room.groundY) < 1, `${segs}: on the yard's ground (feet ${body.y})`);
      assert.equal(landed, true, `${segs}: the jump-off watch's landing`);
      const inAttic = trail.filter((t) => t.x >= p.x0 && t.y > roof.y1 + 2 && t.y < INTERIOR.ceilingY);
      assert.deepEqual(inAttic, [], `${segs}: never inside the attic`);
    }
  });

  it('the right end stays closed: walking right ends at the room\'s end, still on the roof', () => {
    const p = place();
    const roof = roofOf(p.lines);
    const body = { x: p.width - 200, y: roof.y1, vx: 0, vy: 0, onGround: true };
    run(body, p, 200, () => 1);
    assert.ok(body.onGround && Math.abs(body.y - roof.y1) < 1, `still on the roof (feet ${body.y})`);
  });

  it('from the yard the roof is out of a jump\'s reach, and the attic stays sealed under it (I229)', () => {
    const p = place();
    const body = { x: p.x0 - 60, y: p.room.groundY, vx: 0, vy: 0, onGround: true };
    const { trail } = run(body, p, 200, (i) => (i > 20 ? 1 : 0), { jumpAt: 1 });
    assert.equal(trail.some((t) => t.x >= p.x0 && t.y < INTERIOR.ceilingY), false);
  });
});

describe('#1081: the hatch onto the roof', () => {
  const lot = (sprite) => ({ chassis: LOT_HOUSE_CHASSIS, config: { sprite } });

  it('every house of every style and number of floors has the hatch, on its top floor only', () => {
    for (const floors of [1, 2, 3]) {
      for (let floor = 0; floor < floors; floor += 1) assert.equal(houseHatchX({ floor, floors, width: 1050 }) != null, floor === floors - 1, `${floor} of ${floors}`);
    }
  });

  it('climbing out stands you on the room\'s own roof straight over the hatch, at every width', () => {
    for (let segs = 7; segs <= 20; segs += 1) {
      const p = place(segs);
      const hatch = p.x0 + houseHatchX({ floor: 0, floors: 1, width: p.room.width, avoidX: [p.room.width - 84] });
      const at = interiorRoofExit(p.lines, hatch);
      assert.ok(at, `${segs}: an exit`);
      assert.ok(Math.abs(at.x - hatch) <= 1, `${segs}: over the hatch (${at.x} vs ${hatch})`);
      assert.equal(at.y, roofOf(p.lines).y1);
      assert.ok(roofUnder(p.lines, { ...at, onGround: true }), `${segs}: on a roof line`);
      assert.ok(at.x >= roofOf(p.lines).x1 + ROOF_HATCH.edge);
    }
  });

  it('a flat lot house\'s hatch still exits to its roof on the street, as on live; every other house\'s to its own roof', () => {
    for (const sprite of Object.keys(QUARTER_HOUSES)) {
      const flat = Object.hasOwn(LOT_HOUSE_ROOFS, sprite);
      assert.equal(houseHatchLeadsInside(lot(sprite)), !flat, sprite);
      if (!flat) continue;
      // The street roof the hatch stands you on (homes-feature climbOutOfHouse, neighbours-mp roofOut).
      const lines = [{ id: 'home-ground', x1: 0, y1: 870, x2: 3000, y2: 870 }, ...houseLines(lot(sprite), 1200, 870)];
      const at = roofHatchExit(lines, 0.5);
      assert.ok(at && at.y < 870, `${sprite}: on its street roof`);
    }
    assert.equal(houseHatchLeadsInside(null), true, 'a starter house');
    // Owner and visitor both ask houseHatchLeadsInside before the interior roof, else take the street.
    const read = (rel) => readFileSync(join(import.meta.dirname, '..', rel), 'utf8');
    assert.match(read('public/js/features/homes-feature.js'), /const inside = houseHatchLeadsInside\(shownOwnHouse\(engine\)\);\s*if \(!\(inside && climbOntoHouseRoof\(engine, [^)]*\)\)\)\) climbOutOfHouse\(engine\);/);
    assert.match(read('public/js/features/neighbours-mp-feature.js'), /const inside = houseHatchLeadsInside\(vh\.house\);\s*if \(!\(inside && climbOntoHouseRoof\(engine, [^)]*\)\)\)\) roofOut\('house'\);/);
  });

  it('a flat-roofed house of two or three floors stands no interior roof: its hatch keeps the street', () => {
    for (const n of [2, 3]) {
      const r = room(house(n), n - 1);
      assert.equal(interiorRoofExit(housePlatforms(r, 0, r.width, null), 500), null);
    }
  });
});

describe('#1081: the ceiling under the roof still holds a rising head', () => {
  it('levitating up from the floor, the head stops under the ceiling, not on the roof', () => {
    const p = place();
    const body = { x: p.x0 + 500, y: FLOOR, vx: 0, vy: 0, onGround: true };
    const ground = (x, y, vy) => avatarGround(p.lines, x, y, vy, { fallback: FLOOR });
    for (let i = 0; i < 300; i += 1) {
      body.vy = Math.min(body.vy, -7.4);
      body.onGround = false;
      stepAvatar(body, { platforms: p.lines, barriers: p.barriers, worldW: p.width, worldT: p.worldT, worldH: p.worldH, buff: { ...NORMAL_BUFF, gravity: 0.85 }, ground });
    }
    assert.ok(Math.abs(body.y - (INTERIOR.ceilingY + HEAD)) < 1, `under the ceiling (feet ${body.y})`);
  });
});

describe('I745: the roof of a house with more floors', () => {
  /** The top floor of a house of `n` floors as houseFloorScene draws it: closed at both ends, its roof over it. */
  function topFloor(n, segs = 7, roof = 'cottage') {
    const h = house(n, segs);
    const r = roomPieces(h.floor(n - 1), { floorY: FLOOR, leftOpen: false, above: null, roof, roofWalk: true });
    const lines = housePlatforms(r, 0, r.width, null);
    const barriers = barriersScreen({ bounds: { l: 0, r: r.width, t: 0, b: r.bottom }, barriers: houseBarriers(r, 0) });
    return { room: r, x0: 0, width: r.width, lines, barriers, worldH: r.bottom, worldT: houseRoofWalkTop(r) };
  }

  it('climbing out stands you on it over the hatch, every width, two floors and three', () => {
    for (const n of [2, 3]) {
      for (let segs = 7; segs <= 20; segs += 1) {
        const p = topFloor(n, segs);
        const hatch = houseHatchX({ floor: n - 1, floors: n, width: p.room.width });
        const at = interiorRoofExit(p.lines, hatch);
        assert.ok(at && Math.abs(at.x - hatch) <= 1, `${n} floors, ${segs}`);
        assert.ok(roofUnder(p.lines, { ...at, onGround: true }));
        assert.ok(houseRoofCameraReach(p.room) >= HOUSE_ROOF_CAMERA_REACH);
      }
    }
  });

  it('walking left reaches the end, where the fall into the yard starts, still over the roof', () => {
    for (const roof of ['cottage', null]) {
      const p = topFloor(3, 7, roof);
      const body = { x: 300, y: roofOf(p.lines).y1, vx: 0, vy: 0, onGround: true };
      let off = -1;
      for (let i = 0; i < 400 && off < 0; i += 1) {
        run(body, p, 1, () => -1);
        if (offUpperRoof(p.room, body.x, body.y)) off = i;
        else assert.ok(Math.abs(body.y - p.room.roofY) < 1, `${roof}: on the roof at x ${body.x}`);
      }
      assert.ok(off > 0, `${roof}: came off`);
    }
  });

  it('the fall starts nowhere else: not in the room, the attic, the roof\'s middle or a one-floor house', () => {
    const p = topFloor(2);
    assert.equal(offUpperRoof(p.room, 5, FLOOR), false);
    assert.equal(offUpperRoof(p.room, 5, p.room.atticFloorY), false);
    assert.equal(offUpperRoof(p.room, 300, p.room.roofY), false);
    assert.equal(offUpperRoof(p.room, 5, p.room.roofY - 90), true, 'a jump off the end');
    assert.equal(offUpperRoof(place().room, YARD_W, -16), false);
    assert.equal(offUpperRoof(null, 0, 0), false);
  });

  it('it comes down in the back yard under the house\'s left end, clear of the house, at every width and height', () => {
    for (const n of [2, 3]) {
      const h = house(n);
      const r = room(h, 0);
      const width = YARD_W + r.width;
      const lines = housePlatforms(r, YARD_W, width, null);
      const barriers = barriersScreen({ bounds: { l: 0, r: width, t: 0, b: r.bottom }, barriers: houseBarriers(r, YARD_W) });
      const at = roofFallSpot(YARD_W);
      assert.ok(at.x < YARD_W - 20);
      const { body } = run({ ...at, vx: 0, vy: ROOF_FALL.vy, onGround: false }, { lines, barriers, width, worldH: r.bottom, worldT: 0 }, 300, () => 1);
      const start = run({ ...at, vx: 0, vy: ROOF_FALL.vy, onGround: false }, { lines, barriers, width, worldH: r.bottom, worldT: 0 }, 300);
      assert.equal(start.body.y, r.groundY, `${n}: on the yard's ground`);
      assert.equal(start.body.x, at.x);
      assert.ok(body.y >= FLOOR - 1, `${n}: steering at the house never gets you into the floor above`);
    }
  });

  it('the closing feature ends the walk on the right, as on a one-floor house', () => {
    const p = topFloor(2);
    const body = { x: 500, y: p.room.roofY, vx: 0, vy: 0, onGround: true };
    run(body, p, 500, () => 1, { jumpAt: 200 });
    assert.ok(body.x <= p.room.roofTop.end.x + 1 && Math.abs(body.y - p.room.roofY) < 1, `${body.x}, ${body.y}`);
  });
});
