/**
 * Report #1151:
 * 1. A stack the owner sets into the attic from the pack (atticDropSpot) on a one-floor house is
 *    retrievable from the roof over it (4cf3a93cd58: home-roof is reachOpen) and from the room below.
 * 2. Dragging a pack item over a one-floor house's walkable roof (on or above room.roofY) lands on
 *    the roof line (roofDropSpot, shared floor drop) instead of falling through into the attic,
 *    while dragging inside the attic cavity still lands on atticDropSpot (owner-only). Works both
 *    outside Decoration Mode (placeTarget) and inside Decoration Mode (decorateTarget).
 *
 * Fails before roofDropSpot is added; passes after.
 * Run: node --test tests/roof-drop-spot-1151.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FakeEl, Display, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
globalThis.PIXI = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: Display }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });
globalThis.Image ??= class { set src(_) {} };

const homes = await import('../public/js/features/homes-feature.js?v=d689787a');
const { roomPieces } = await import('../public/js/home-wallpaper.js?v=95782d61');
const { ROOF_TOP_STYLES } = await import('../public/js/house-roof-top.js?v=f4dee98d');
const { ROOF_TOP_ART } = await import('../public/js/house-roof-top-art.js?v=b3646164');
const { PLAT_UNDER_ALLOWANCE, INTERIOR } = await import('../public/js/home-decor.js?v=4499a432');
const { behindFloor } = await import('../public/js/reach.js?v=1cb48301');
const { inVerbReach, verbRange } = await import('../public/js/walk-over.js?v=b560d9bb');
const { restingStackYAt } = await import('../public/js/walk-surface.js?v=76abded5');
const { isHouseAtticStack, atticPickupRule } = await import('../public/js/drops-mp.js?v=bebd32a0');

const root = join(import.meta.dirname, '..');
const X0 = 600; // back yard width
const FLOOR = 620;
const baseState = { layout: 'house', wallSegments: 7, wall: 'wall_tile_yellow', floor: 'floor_wood', ceiling: 'ceiling_wood' };

describe('#1151: attic pickup from roof and roofDropSpot for pack drags', () => {
  it('owner picks up an attic stack from the roof over it and from the room below', () => {
    const room = roomPieces(baseState, { floorY: FLOOR, leftOpen: true, roof: 'cottage' });
    const lines = homes.housePlatforms(room, X0, X0 + room.width);
    const spot = homes.atticDropSpot(500, room.atticFloorY - 20, room, room.width);
    assert.ok(spot?.attic, 'a drag from the pack inside the attic lands on the attic floor');
    const item = { x: spot.x + X0, y: spot.y };
    const box = { left: item.x - 30, right: item.x + 30, top: item.y - 40, bottom: item.y };
    const reach = (feetY) => {
      const body = { x: item.x - 40, y: feetY - 50 };
      const behind = behindFloor(lines, body, box, item, { feetY });
      const dist = Math.hypot(body.x - item.x, feetY - item.y);
      return { behind, ok: inVerbReach({ dist, range: verbRange('grilled_cheese', 'pickup', { atHome: true }), behind }) };
    };
    const fromRoof = reach(room.roofY);
    assert.equal(fromRoof.behind, false, 'roof is reachOpen, not a floor hiding the attic');
    assert.equal(fromRoof.ok, true, 'owner on the roof picks up the attic stack');
    assert.equal(reach(FLOOR).ok, true, 'owner in the room below picks up the attic stack');
  });

  it('roofDropSpot lands drops on or above roofY onto the walkable roof, while the attic cavity below falls to atticDropSpot', () => {
    assert.equal(typeof homes.roofDropSpot, 'function', 'roofDropSpot exported from homes-feature.js');
    assert.ok(Number.isFinite(homes.ROOF_DROP_EDGE) && homes.ROOF_DROP_EDGE > 2, 'ROOF_DROP_EDGE keeps stacks on home-roof');

    for (const style of [...ROOF_TOP_STYLES, null]) {
      const room = roomPieces(baseState, { floorY: FLOOR, leftOpen: true, roof: style });
      const w = room.width;
      const lines = homes.housePlatforms(room, X0, X0 + w);
      const label = style || 'beam-frame';

      // Above roofY, right on roofY, and down through the visual roof fascia (roofBottom = max(roofY + PLAT_UNDER_ALLOWANCE, insideTop)) all land on roofY.
      const roofBottom = Number.isFinite(room.insideTop)
        ? Math.max(room.roofY + PLAT_UNDER_ALLOWANCE, room.insideTop)
        : room.roofY + PLAT_UNDER_ALLOWANCE;
      for (const y of [room.roofY - 80, room.roofY, room.roofY + PLAT_UNDER_ALLOWANCE, roofBottom]) {
        const spot = homes.roofDropSpot(500, y, room, w);
        assert.deepEqual(spot, { x: 500, y: room.roofY, on: null, roof: true }, `${label} y=${y}`);
      }

      // Past roofBottom (including inside the attic cavity) returns null so atticDropSpot takes it.
      assert.equal(homes.roofDropSpot(500, roofBottom + 1, room, w), null, `${label} below roof fascia`);
      assert.equal(homes.roofDropSpot(500, room.atticFloorY - 20, room, w), null, `${label} inside attic cavity`);
      const attic = homes.atticDropSpot(500, room.atticFloorY - 20, room, w);
      assert.deepEqual(attic, { x: 500, y: room.atticFloorY, on: null, attic: true }, `${label} atticDropSpot still handles attic`);

      // Horizontal clamping: left edge (and styled left roof overhang) past ROOF_LINE_START, right edge left of closing feature (or room edge).
      const overhang = style ? (ROOF_TOP_ART[style]?.overhang || 0) : 0;
      const left = homes.roofDropSpot(1, room.roofY - 10, room, w);
      assert.equal(left.x, homes.ROOF_DROP_EDGE, `${label} clamped inside left edge`);
      if (overhang > 0) {
        const eave = homes.roofDropSpot(-overhang, room.roofY - 10, room, w);
        assert.deepEqual(eave, { x: homes.ROOF_DROP_EDGE, y: room.roofY, on: null, roof: true }, `${label} left roof overhang clamps to ROOF_DROP_EDGE`);
      }
      const right = homes.roofDropSpot(w - 1, room.roofY - 10, room, w);
      const wantRight = Number.isFinite(room.roofTop?.end?.x)
        ? Math.min(w, room.roofTop.end.x) - homes.ROOF_DROP_EDGE
        : w - homes.ROOF_DROP_EDGE;
      assert.equal(right.x, Math.round(wantRight), `${label} clamped left of feature / right edge`);

      // Settling a dropped stack at left, mid and right roof spots keeps it cleanly on home-roof (never drops into attic or yard).
      for (const spot of [left, homes.roofDropSpot(500, room.roofY, room, w), right]) {
        const wx = X0 + spot.x;
        assert.equal(restingStackYAt(lines, wx, spot.y, { place: 'room' }), room.roofY, `${label} restingStackYAt x=${spot.x}`);
        const rows = [{ id: 's1', classTsid: 'grilled_cheese', count: 1, x: wx, y: spot.y }];
        assert.equal(homes.settleStacksOntoFloor(rows, lines, null, X0), 0, `${label} settleStacksOntoFloor holds roof stack`);
        assert.equal(rows[0].y, room.roofY);
        assert.equal(isHouseAtticStack('HOUSE_7', spot.x, spot.y), false, `${label} roof stack is not attic-locked`);
        assert.equal(atticPickupRule('HOUSE_7', spot.x, spot.y, 9), '', `${label} roof stack stays shared`);
      }

      // Out of horizontal range (past left overhang over back yard, or past right wall) or non-finite returns null.
      assert.equal(homes.roofDropSpot(-overhang - 10, room.roofY - 10, room, w), null, `${label} over back yard`);
      assert.equal(homes.roofDropSpot(w + 10, room.roofY - 10, room, w), null, `${label} past right wall`);
      assert.equal(homes.roofDropSpot(Number.NaN, room.roofY, room, w), null);
      assert.equal(homes.roofDropSpot(500, Number.NaN, room, w), null);
    }
  });

  it('houses without a walkable roof return null from roofDropSpot (two-floor house and Tower)', () => {
    assert.equal(typeof homes.roofDropSpot, 'function');
    const upper = roomPieces(baseState, { floorY: FLOOR, leftOpen: false, above: null, roof: 'cottage' });
    const lower = roomPieces(baseState, { floorY: FLOOR, leftOpen: true, above: baseState, roof: 'cottage' });
    const tower = roomPieces({ ...baseState, layout: 'tower', wallSegments: 6 }, { floorY: FLOOR });
    assert.equal(homes.roofDropSpot(500, -100, upper, upper.width), null, 'upper floor of multi-floor house has no walkable roof');
    assert.ok(homes.atticDropSpot(500, upper.atticFloorY - 20, upper, upper.width)?.attic, 'upper floor attic still works');
    assert.equal(homes.roofDropSpot(500, -100, lower, lower.width), null, 'lower floor has no roof');
    assert.equal(homes.roofDropSpot(500, -100, tower, tower.width), null, 'tower floor has no roof');
    assert.ok(INTERIOR.endCapW > 0);
  });

  it('homes-feature wires roofDropSpot into stackSpotAt for both Decorate and outside-Decorate drags, and passes target.y in sharedLikeAt', () => {
    const src = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    const ss = src.slice(src.indexOf('function stackSpotAt('), src.indexOf('export function roofDropSpot('));
    assert.match(ss, /roofDropSpot\(p\.x, p\.y, houseRoom, houseW, \{ onRoof \}\)/, 'roof checked with onRoof');
    assert.match(ss, /yardDropSpot\(p\.x, roomX0\(\)\)/, 'yard checked after roof overhang');
    assert.match(ss, /roofDropSpot[\s\S]*yardDropSpot[\s\S]*atticDropSpot/, 'roofDropSpot precedes yardDropSpot and atticDropSpot');
    // Both inside Decoration Mode (decorateTarget) and outside it (placeTarget) call packDropTarget -> stackSpotAt.
    const dec = src.slice(src.indexOf('const decorateTarget ='), src.indexOf('let boxDrag ='));
    const plc = src.slice(src.indexOf('const placeTarget ='), src.indexOf('function packDropOpts('));
    assert.match(dec, /packDropTarget\(engine, e\)/);
    assert.match(plc, /packDropTarget\(engine, \{ clientX: at\.x, clientY: at\.y \}, (?:placeDrag|was), \{ onRoof \}\)/);
    // sharedLikeAt passes target.y so a roof drop never merges with a floor stack directly below it.
    const sl = src.slice(src.indexOf('function sharedLikeAt('), src.indexOf('let dropTargetsEngine'));
    assert.match(sl, /likeStackAt\(shared, \{ \.\.\.row, shared: false \}, target\.x \+ roomX0\(\), null, undefined, target\.y\)/);
  });
});
