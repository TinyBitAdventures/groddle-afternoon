/**
 * Regression suite for six Homes / Cultivation / Decorate / Rooftop fixes:
 *  - #2081 & #2064: Alakol Estates rooftop gardens upgraded to 5x3; same-storey model-home arrow nudging
 *  - #2093: Roof hatch zIndex above ceiling furniture (91) + live reposition on ceiling/Door Decorate edits
 *  - #2084: Floating dropped objects in Decorate Mode (placeOwnStack float passthrough, isFloatingStack,
 *           live sharedFloatNudge selection, negative mapLeft / rooftop float bounds, post-drag selection)
 *  - #2092: Attic / roof / floor right-edge clamping aligned with drop surfaces (w-76, w-24, w-88)
 *  - #2150: Rooftop pull-drop covers visual roof fascia + left overhang + onRoof sealed-attic protection
 *
 * Run: node --test tests/homes-batch-2064-2081-2084-2092-2093-2150.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FakeEl, Display, fakePixi } from './fake-scene.js';

globalThis.document ??= {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};
globalThis.PIXI = fakePixi;
globalThis.Image ??= class { set src(_) {} };

const root = join(import.meta.dirname, '..');
const homes = await import('../public/js/features/homes-feature.js?v=8180ab3c');
const { drawRoofHatch } = await import('../public/js/features/home-tower-feature.js?v=7008d0e0');
const { roomPieces } = await import('../public/js/home-wallpaper.js?v=95782d61');
const { ROOF_TOP_STYLES } = await import('../public/js/house-roof-top.js?v=f4dee98d');
const { ROOF_TOP_ART } = await import('../public/js/house-roof-top-art.js?v=b3646164');
const { INTERIOR, PLAT_UNDER_ALLOWANCE, stackSurfaceAt, createHomeDecorState, interiorWidth } = await import('../public/js/home-decor.js?v=4499a432');
const { createModelYardState, freeModelSpots, listCultivationClasses } = await import('../public/js/home-cultivation.js?v=8a8bfdf1');
const { keepModelHome } = await import('../public/js/model-home-rooms.js?v=417b734e');
const { createDroppedItemState, setDownStack } = await import('../public/js/world-items.js?v=9387ac8e');
const { ATTIC_BAND } = await import('../public/js/drops-mp.js?v=bebd32a0');

const homesSrc = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
const gameSrc = readFileSync(join(root, 'public/game.js'), 'utf8');

describe('#2081 & #2064: Alakol Estates rooftop gardens and same-storey model nudging', () => {
  const large = JSON.parse(readFileSync(join(root, 'public/assets/home-interiors/alakol-large.json'), 'utf8'));
  keepModelHome('alakol-large', large);

  it('#2081: roof_1 and roof_2 in alakol-large.json are upgraded to 5x3 so Large Crop and Large Herb Gardens fit', () => {
    const roof1 = large.home.gardens.find((g) => g.id === 'roof_1');
    const roof2 = large.home.gardens.find((g) => g.id === 'roof_2');
    assert.deepEqual(roof1?.plots, [5, 3]);
    assert.deepEqual(roof2?.plots, [5, 3]);

    const st = createModelYardState({ layout: 'alakol-large' });
    const largeGardens = listCultivationClasses().filter((d) => d.kind === 'garden' && d.cols === 5 && d.rows === 3);
    assert.ok(largeGardens.length >= 2, 'catalog has both Large Crop and Large Herb gardens (5x3)');
    for (const def of largeGardens) {
      const freeIds = freeModelSpots(st, null, def.protoClass).map((s) => s.id);
      assert.ok(freeIds.includes('roof_1'), `${def.protoClass} fits roof_1`);
      assert.ok(freeIds.includes('roof_2'), `${def.protoClass} fits roof_2`);
    }
  });

  it('#2064: arrow-key nudging on roof_1 stays on the rooftop storey instead of teleporting down to basement yard_3', () => {
    const st = createModelYardState({ layout: 'alakol-large' });
    const proto = listCultivationClasses().find((d) => d.kind === 'garden' && d.cols === 4 && d.rows === 2).protoClass;
    const roofItem = { id: 1, protoClass: proto, rx: 2370 }; // roof_1 (y=408)
    st.items = [roofItem];

    // Right from roof_1 (2370) skips basement yard_3 (2400, y~1310) and yard_4 (2790, y~1314) and lands on roof_2 (2919).
    const right = homes.nextModelNudgeSpot(st, roofItem, 1);
    assert.equal(right.id, 'roof_2');
    assert.equal(right.x, 2919);

    // Left from roof_1 hits edge rather than dropping down to yard_1 (1560) or yard_2 (1195).
    const left = homes.nextModelNudgeSpot(st, roofItem, -1);
    assert.equal(left.x, 2370);

    // With roof_2 occupied, Right from roof_1 goes behind it (I1323), and with that taken too it stays put (does not drop down to basement).
    st.items.push({ id: 2, protoClass: proto, rx: 2919 });
    const behind = homes.nextModelNudgeSpot(st, roofItem, 1);
    assert.equal(behind.id, 'roof_2_back');
    st.items.push({ id: 4, protoClass: proto, rx: behind.x });
    const blocked = homes.nextModelNudgeSpot(st, roofItem, 1);
    assert.equal(blocked.x, 2370);

    // Yard storey still nudges freely across yard spots without jumping up to the roof.
    const yardItem = { id: 3, protoClass: proto, rx: 2400 }; // yard_3
    st.items = [yardItem];
    assert.equal(homes.nextModelNudgeSpot(st, yardItem, 1).id, 'yard_4');
    assert.equal(homes.nextModelNudgeSpot(st, yardItem, -1).id, 'yard_1');
  });
});

describe('#2093: Roof hatch zIndex above ceiling furniture and live reposition', () => {
  it('drawRoofHatch renders at zIndex 91 (above FURNITURE_FRONT_Z=90, below Decorate ghost 95)', () => {
    const children = [];
    const engine = {
      PIXI: globalThis.PIXI,
      resolution: 1,
      entityLayer: { addChild: (c) => children.push(c) },
    };
    const hatch = drawRoofHatch(engine, { x: 525, groundY: 620, ceiling: '' });
    assert.equal(hatch.zIndex, 91);
    assert.equal(children.length, 1);
  });

  it('homes-feature defines refreshHouseRoofHatch and invokes it on Door / ceiling piece edits', () => {
    assert.match(homesSrc, /function refreshHouseRoofHatch\(engine\)/);
    const fn = homesSrc.slice(homesSrc.indexOf('function refreshHouseRoofHatch(engine)'), homesSrc.indexOf('function houseRoofHatch(engine)'));
    assert.match(fn, /engine\.unregister\?\.\(scene\.hatchTarget\)/);
    assert.match(fn, /houseRoofHatch\(engine\)/);
    const calls = homesSrc.match(/refreshHouseRoofHatch\(engine\)/g) || [];
    assert.ok(calls.length >= 6, `expected live refresh calls across place/move/swap/nudge/pickup/undo, got ${calls.length}`);
  });
});

describe('#2084: Floating dropped objects in Decorate Mode', () => {
  it('game.js placeOwnStack passes float through to setDownStack, preserving float: true', () => {
    const fn = gameSrc.slice(gameSrc.indexOf('placeOwnStack('), gameSrc.indexOf('get droppedItems()'));
    assert.match(fn, /float = false/);
    assert.match(fn, /setDownStack\([^\n]*float/);

    const state = createDroppedItemState();
    const res = setDownStack(state, 'RH_HOME_INT', 'cherry', 1, { x: 800, y: 340 }, { float: true, rot: 45, flip: true });
    assert.equal(res.ok, true);
    const row = state.streets.RH_HOME_INT.find((r) => r.id === res.id);
    assert.equal(row.float, true);
    assert.equal(row.rot, 45);
    assert.equal(row.flip, true);
  });

  it('isFloatingStack detects both Nudgery III floated items and inherently floating classes', () => {
    assert.equal(homes.isFloatingStack({ classTsid: 'cherry', float: true }), true);
    assert.equal(homes.isFloatingStack({ classTsid: 'npc_cubimal_fox' }), true);
    assert.equal(homes.isFloatingStack({ classTsid: 'cherry' }), false);
    assert.equal(homes.isFloatingStack(null), false);
  });

  it('floatWorldBounds & clampFloatWorld respect negative mapLeft and preserve rooftop floats while excluding attic [0, 188)', () => {
    const treeEngine = { street: { bounds: { l: 0, r: 1200, t: 0, b: 1000 }, mapLeft: -1200 } };
    const tb = homes.floatWorldBounds(treeEngine);
    assert.equal(tb.left, -1160);
    assert.deepEqual(homes.clampFloatWorld(treeEngine, -900, 420, { houseOrLot: false, x0: 0 }), { x: -900, y: 420 });

    // House with walkable roof (negative sky bounds): rooftop float at y=-80 stays at y=-80!
    const roofEngine = { street: { bounds: { l: 0, r: 1650, t: -220, b: 760 } } };
    assert.deepEqual(homes.clampFloatWorld(roofEngine, 900, -80, { houseOrLot: true, x0: 600 }), { x: 900, y: -80 });
    // Nudging slightly into the top of the attic band stays above ATTIC_BAND.top (-1), not slammed down to 188.
    assert.deepEqual(homes.clampFloatWorld(roofEngine, 900, 10, { houseOrLot: true, x0: 600 }), { x: 900, y: ATTIC_BAND.top - 1 });
    // Nudging up into the bottom of the attic band clamps cleanly to ATTIC_BAND.bottom (188).
    assert.deepEqual(homes.clampFloatWorld(roofEngine, 900, 180, { houseOrLot: true, x0: 600 }), { x: 900, y: ATTIC_BAND.bottom });
    // Back yard (x < x0) is not in the house attic band, so y=100 is allowed.
    assert.deepEqual(homes.clampFloatWorld(roofEngine, 200, 100, { houseOrLot: true, x0: 600 }), { x: 200, y: 100 });

    // House floor without roof sky (t=0): any y inside [0, 188) clamps to 188.
    const indoorEngine = { street: { bounds: { l: 0, r: 1650, t: 0, b: 760 } } };
    assert.deepEqual(homes.clampFloatWorld(indoorEngine, 900, 80, { houseOrLot: true, x0: 600 }), { x: 900, y: ATTIC_BAND.bottom });
  });

  it('homes-feature wires isFloatingStack, live sharedFloatNudge in stackRow, and preserves selection after moving shared float', () => {
    const stackRowSrc = homesSrc.slice(homesSrc.indexOf('function stackRow('), homesSrc.indexOf('function stackBox('));
    assert.match(stackRowSrc, /sharedFloatNudge\?\.id === row\.id/);
    const moveSharedSrc = homesSrc.slice(homesSrc.indexOf('function moveSharedOnFloor('), homesSrc.indexOf('function pickUpStack('));
    assert.match(moveSharedSrc, /selected = floating \? \{ kind: 'stack', id: row\.id \} : null;/);
    const depthSrc = homesSrc.slice(homesSrc.indexOf('function canStackDepth('), homesSrc.indexOf('function roomStacks('));
    assert.match(depthSrc, /isFloatingStack\(row\)/);
    const carryIdx = homesSrc.indexOf('if (stackCarry && mode === \'decorate\')');
    const carrySrc = homesSrc.slice(carryIdx, carryIdx + 300);
    assert.match(carrySrc, /isFloatingStack\(row\) \? floatSpotAt\(r, engine\)/);
  });
});

describe('#2092: Attic, roof, and floor right-edge clamping in keepStacksInHouse', () => {
  it('enforces attic (w - 76), roof (w - 24), and floor (w - 88) right-edge bounds in keepStacksInHouse', () => {
    const x0 = 600;
    const decor = createHomeDecorState({ layout: 'house', wallSegments: 7 });
    const w = interiorWidth(decor);

    // Plain floor drop near the right wall (w - endCapW - 12 = w - 88) stays put on re-entry (never shifted 24 px left to w - 112).
    const floorBounds = homes.houseStackXBounds({ classTsid: 'cherry', y: INTERIOR.floorY }, x0, w);
    assert.equal(floorBounds.hi, x0 + w - INTERIOR.endCapW - 12);
    assert.equal(floorBounds.hi, x0 + w - 88);
    // Any floor spot placed by stackSurfaceAt is also safely within floorBounds.hi.
    const floorSpot = stackSurfaceAt(decor, w + 50, INTERIOR.floorY);
    assert.ok(x0 + floorSpot.x <= floorBounds.hi);

    // Attic drop at w - 76 stays put.
    const atticBounds = homes.houseStackXBounds({ classTsid: 'cherry', y: 153 }, x0, w);
    assert.equal(atticBounds.hi, x0 + w - INTERIOR.endCapW);
    assert.equal(atticBounds.hi, x0 + w - 76);

    // Floated / posed / furniture-mounted indoor stack uses atticHi (w - 76).
    assert.equal(homes.houseStackXBounds({ classTsid: 'cherry', y: INTERIOR.floorY, float: true }, x0, w).hi, x0 + w - 76);
    assert.equal(homes.houseStackXBounds({ classTsid: 'npc_cubimal_fox', y: INTERIOR.floorY }, x0, w).hi, x0 + w - 76);
    assert.equal(homes.houseStackXBounds({ classTsid: 'cherry', y: INTERIOR.floorY, decor: true }, x0, w).hi, x0 + w - 76);

    // Roof drop at w - 24 stays put.
    const roofBounds = homes.houseStackXBounds({ classTsid: 'cherry', y: -66 }, x0, w);
    assert.equal(roofBounds.lo, homes.ROOF_DROP_EDGE);
    assert.equal(roofBounds.lo, 24);
    assert.equal(roofBounds.hi, x0 + w - homes.ROOF_DROP_EDGE);
    assert.equal(roofBounds.hi, x0 + w - 24);
  });
});

describe('#2150: Rooftop pull-drop never falls into attic seams below', () => {
  const baseState = { layout: 'house', wallSegments: 7, wall: 'wall_tile_yellow', floor: 'floor_wood', ceiling: 'ceiling_wood' };

  it('covers visual roof fascia down to room.insideTop, accepts left overhang, and catches attic band when onRoof is true', () => {
    for (const style of [...ROOF_TOP_STYLES, null]) {
      const room = roomPieces(baseState, { floorY: 620, leftOpen: true, roof: style });
      const w = room.width;
      const label = style || 'beam-frame';
      const overhang = style ? ROOF_TOP_ART[style].overhang : 0;

      // Full visual roof fascia down to insideTop (+4) lands on roofY.
      assert.deepEqual(homes.roofDropSpot(500, room.insideTop, room, w), { x: 500, y: room.roofY, on: null, roof: true }, `${label} at insideTop`);
      assert.equal(homes.roofDropSpot(500, room.insideTop + 1, room, w), null, `${label} just below insideTop`);

      // Left overhang clamps to ROOF_DROP_EDGE on the roof instead of falling into the yard.
      if (overhang > 0) {
        assert.deepEqual(homes.roofDropSpot(-overhang, room.insideTop, room, w), { x: homes.ROOF_DROP_EDGE, y: room.roofY, on: null, roof: true }, `${label} eave`);
        assert.equal(homes.roofDropSpot(-overhang - 1, room.insideTop, room, w), null, `${label} past eave`);
      }

      // Standing on the roof outside Decorate Mode (onRoof: true): drops inside the sealed attic band snap to roofY!
      for (const y of [room.insideTop + 10, room.atticFloorY - 20, room.atticFloorY, room.atticFloorY + PLAT_UNDER_ALLOWANCE]) {
        assert.deepEqual(
          homes.roofDropSpot(500, y, room, w, { onRoof: true }),
          { x: 500, y: room.roofY, on: null, roof: true },
          `${label} onRoof y=${y}`,
        );
      }
      // Without onRoof (Decorate Mode or standing inside), attic cavity still returns null so atticDropSpot takes it.
      assert.equal(homes.roofDropSpot(500, room.atticFloorY - 20, room, w, { onRoof: false }), null, `${label} non-onRoof attic cavity`);
    }
  });
});
