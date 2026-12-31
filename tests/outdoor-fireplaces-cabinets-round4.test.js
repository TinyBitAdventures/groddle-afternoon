/**
 * Explainer Round 4 Calls 5 & 6 (#1333, #1334, #1335, I490, I491, I492):
 *
 * Call 5 Part A (#1334, I492): Outdoor-ready fireplace styles stay intact in yards and can be
 * changed outdoors; indoor-only fireplace styles still gracefully swap to Camp Fire Pit (720)
 * outdoors and restore their indoor style when brought back inside.
 *
 * Call 5 Part B (#1333 part 2): Treehouse yard unlocks the ~330 px under-deck porch zone
 * (world x 60..390) cleanly with vertical splitY separation from the deck above, and unlocks
 * full Decorate & Cultivate yard panning on both hanging and Ground treehouses.
 *
 * Call 6 Part A (#1333, I490): public/js/cabinet-styles.js lets every 2011 old cabinet
 * (bag_cabinet_*, upgrade IDs 9501-9514) use Change Style across all 14 CC0 looks while 100%
 * preserving storage capacity and contents, updating art, label, and top surface (art.top).
 *
 * Call 6 Part B (#1335, I491): Group Hall Cabinet Change Style using bag_furniture_cabinet's
 * 13 CC0 upgrade styles, persisted on decor.cabinetStyle / decor.cabinetHistory for decorators,
 * gated from Stewards, and validated in HallSocial.php cleanDecor.
 *
 * Run: node --test tests/outdoor-fireplaces-cabinets-round4.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { YARD_FURNITURE } from '../public/js/yard-furniture-data.js?v=ab3ef8f2';
import { HIRES_SPRITES } from '../public/js/sprite-hires.js?v=96f7e608';
import {
  OUTDOOR_STYLES,
  YARD_FIREPLACE,
  canStyleOutdoors,
  goesOutdoors,
  isYardPiece,
  outdoorStyle,
  overYard,
  wearIndoorStyle,
  wearYardStyle,
  yardSpan,
  yardStyleFor,
} from '../public/js/home-campfire.js?v=70227af3';
import {
  INTERIOR,
  fitYardPieces,
  furnitureDef,
  furnitureSize,
  moveFurniture,
  normalizeHomeDecorState,
  pickUpFurniture,
  pieceArt,
  placeFurniture,
  snapPlacement,
  surfaceHeight,
  yardRestY,
} from '../public/js/home-decor.js?v=5f46d8b6';
import {
  FURNITURE_UPGRADES,
  applyUpgrade,
  listUpgrades,
  pieceLabel,
  upgradeVerb,
} from '../public/js/furniture-upgrades.js?v=d01e2951';
import {
  CABINET_STYLES,
  CABINET_STYLES_UPGRADES,
  OLD_CABINET_CLASSES,
  cabinetLookOf,
  isOldCabinetClass,
} from '../public/js/cabinet-styles.js?v=48f7c71c';
import { OLD_CABINETS } from '../public/js/old-house-storage-data.js?v=fa3e6097';
import { CABINETS, cabinetDef, normalizeContents } from '../public/js/home-storage.js?v=2365e9e0';
import { TREEHOUSE, TREEHOUSE_GROUND_YARD, treehouseBackGate } from '../public/js/treehouse.js?v=6c566401';
import {
  HALL_CABINET,
  HALL_TEXT,
  cleanHallCabinetStyle,
  hallCabinetPiece,
  hallCabinetStyle,
  hallCabinetY,
  hallFixtureBounds,
  hallRoomDecor,
  setHallCabinetStyle,
} from '../public/js/group-hall-social.js?v=eb3e76e1';
import { arrangeOnlyChange } from '../public/js/home-steward.js?v=dc5ddf44';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const OUTDOOR_FIREPLACES = ['395', '413', '715', '716', '720', '721'];
const INDOOR_FIREPLACES = ['', '269', '713', '714', '717', '719'];

function hangingTreehouseYard() {
  const Y = TREEHOUSE.yard;
  const gate = treehouseBackGate(Y);
  return yardSpan(
    {
      left: gate.x + gate.half,
      right: Y.right,
      y: Y.floorY,
      splitX: TREEHOUSE.back.wallX,
      splitY: Math.round((INTERIOR.floorY + Y.floorY) / 2),
    },
    TREEHOUSE.x0,
  );
}

describe('Call 5 Part A (#1334 / I492): Outdoor-ready fireplace styles', () => {
  it('lists all six outdoor-ready fireplace styles and keeps them intact outdoors', () => {
    assert.deepEqual([...OUTDOOR_STYLES.furniture_fireplace].sort(), [...OUTDOOR_FIREPLACES].sort());
    assert.equal(YARD_FURNITURE.furniture_fireplace[395], 'Firebog Fireplace');
    for (const id of OUTDOOR_FIREPLACES) {
      assert.equal(outdoorStyle('furniture_fireplace', id), true, `outdoorStyle ${id}`);
      assert.equal(goesOutdoors('furniture_fireplace', id), true, `goesOutdoors ${id}`);
      assert.equal(yardStyleFor('furniture_fireplace', id), id, `yardStyleFor keeps ${id}`);
    }
  });

  it('placing Firebog Fireplace (395) in a yard keeps 395 (never overwritten to 720) and survives save/reload', () => {
    const st = normalizeHomeDecorState({
      layout: 'house',
      wallSegments: 8,
      starterKit: true,
      storage: { furniture_fireplace: 1 },
      styles: { furniture_fireplace: [{ upgradeId: '395' }] },
    });
    const yard = yardSpan({ left: 0, right: 1700, y: 960 }, 1800);
    const placed = placeFurniture(st, {}, 'furniture_fireplace', { x: -700, y: 960, yard }, { style: 0 });
    assert.equal(placed.ok, true);
    assert.equal(placed.item.yard, true);
    assert.equal(placed.item.upgradeId, '395', 'Firebog Fireplace keeps style 395 outdoors');
    assert.equal(placed.item.indoorStyle, undefined, 'no indoorStyle override needed');

    const loaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(st)));
    assert.equal(loaded.placed[0].yard, true);
    assert.equal(loaded.placed[0].upgradeId, '395');

    // Bringing it back inside keeps 395 intact.
    const back = moveFurniture(loaded, loaded.placed[0].id, { x: 600 });
    assert.equal(back.ok, true);
    assert.equal(isYardPiece(loaded.placed[0]), false);
    assert.equal(loaded.placed[0].upgradeId, '395');
  });

  it('indoor-only fireplace styles still swap to Camp Fire Pit (720) outdoors and restore indoors', () => {
    for (const id of INDOOR_FIREPLACES) {
      assert.equal(outdoorStyle('furniture_fireplace', id), false, `indoor ${id || 'base'}`);
      assert.equal(yardStyleFor('furniture_fireplace', id), YARD_FIREPLACE.upgradeId, `swaps ${id || 'base'} to 720`);
      const row = { classTsid: 'furniture_fireplace', ...(id ? { upgradeId: id } : {}) };
      wearYardStyle(row, yardStyleFor('furniture_fireplace', id));
      assert.equal(row.yard, true);
      assert.equal(row.upgradeId, '720');
      assert.equal(row.indoorStyle, id);
      wearIndoorStyle(row);
      assert.equal(row.yard, undefined);
      assert.equal(row.indoorStyle, undefined);
      assert.equal(row.upgradeId || '', id);
    }
  });

  it('outdoor Change Style filters to outdoor-ready fireplace styles only and updates in place', () => {
    const piece = { id: 1, classTsid: 'furniture_fireplace', upgradeId: '720', indoorStyle: '269', yard: true };
    assert.equal(canStyleOutdoors(piece), true);
    const filter = (row) => outdoorStyle(piece.classTsid, row.id === '0' ? '' : row.id);
    const options = listUpgrades(piece, 'Fireplace', { filter });
    assert.deepEqual(options.map((o) => o.id).sort(), [...OUTDOOR_FIREPLACES].sort());
    assert.equal(options.some((o) => o.id === '0' || o.id === '269' || o.id === '717'), false);

    // Switching from Camp Fire Pit (720) to Firebog Fireplace (395) outdoors succeeds.
    const ok = applyUpgrade(piece, '395', { baseLabel: 'Fireplace', filter });
    assert.equal(ok.ok, true);
    assert.equal(piece.upgradeId, '395');

    // Trying to apply an indoor-only style (269) while outdoors is refused by the filter.
    const bad = applyUpgrade(piece, '269', { baseLabel: 'Fireplace', filter });
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, 'invalid');
  });

  it('homes-feature wires outdoor style filtering and preserves yard placement on save', () => {
    const src = read('public/js/features/homes-feature.js');
    assert.match(src, /if \(isYardPiece\(item\) && !canStyleOutdoors\(item\)\) return null;/);
    assert.match(src, /const filter = out \? \(row\) => outdoorStyle\(item\.classTsid, row\.id === '0' \? '' : row\.id\) : null;/);
    assert.match(src, /if \(out\) delete item\.indoorStyle;/);
    assert.match(src, /moveFurniture\(decor, item\.id, yard \? \{ x: item\.x, y: yard\.y, yard \} : \{ x: item\.x, y: item\.y, plat: item\.plat \}\);/);
  });
});

describe('Call 5 Part B (#1333 part 2): Treehouse yard 330 px porch area & yard panning', () => {
  it('hanging treehouse yard spans the full ground up to trunk (390), unlocking the 330 px under-deck zone', () => {
    const yard = hangingTreehouseYard();
    assert.equal(TREEHOUSE.yard.right - TREEHOUSE.back.wallX, 330, 'the previously blocked 330 px porch zone');
    assert.equal(yard.right, TREEHOUSE.yard.right - 24 - TREEHOUSE.x0, 'right reaches trunk edge (266 room x = 366 world x)');
    assert.equal(yard.splitX, TREEHOUSE.back.wallX - TREEHOUSE.x0, 'splitX at round wall (-40 room x)');
    assert.equal(yard.splitY, 790, 'splitY halfway between deck (620) and yard floor (960)');

    // Open yard left of the treehouse: overYard is true at any y.
    assert.equal(overYard(yard, -500, 500), true);
    assert.equal(overYard(yard, -500, null), true);
    // 330 px under-deck porch area (room x -40..266): yard when y >= splitY, indoor deck when y < splitY.
    assert.equal(overYard(yard, 120, 940), true, 'under deck at yard floor is overYard');
    assert.equal(overYard(yard, 250, 960), true, 'near trunk under deck is overYard');
    assert.equal(overYard(yard, 120, 620), false, 'above on the indoor deck is NOT overYard');
    assert.equal(overYard(yard, 120, null), false, 'omitted y in overlap zone stays indoors');
    // Past the trunk: never overYard.
    assert.equal(overYard(yard, 267, 960), false);
  });

  it('places a Firebog Fireplace into the 330 px porch zone while keeping deck drops indoors', () => {
    const st = normalizeHomeDecorState({
      layout: 'house',
      wallSegments: TREEHOUSE.wallSegments,
      starterKit: true,
      storage: { furniture_fireplace: 2 },
      styles: { furniture_fireplace: [{ upgradeId: '395' }] },
    });
    const yard = hangingTreehouseYard();

    // Drop in the 330 px under-deck porch zone (world x 240 -> room x 140, y 940).
    const out = placeFurniture(st, {}, 'furniture_fireplace', { x: 140, y: 940, yard }, { style: 0 });
    assert.equal(out.ok, true);
    assert.equal(out.item.yard, true);
    assert.equal(out.item.x, 140);
    assert.equal(out.item.y, yardRestY(yard, 'furniture_fireplace', '395'));
    assert.equal(out.item.upgradeId, '395');

    // Drop on the indoor deck directly above (room x 260, y 620).
    const indoor = placeFurniture(st, {}, 'furniture_fireplace', { x: 260, y: 620, yard });
    assert.equal(indoor.ok, true);
    assert.equal(isYardPiece(indoor.item), false);
    assert.ok(indoor.item.y <= INTERIOR.floorY + 40, `indoors on deck (${indoor.item.y})`);

    // fitYardPieces keeps the under-deck piece in place at x 140.
    assert.equal(fitYardPieces(st, yard), 0);
    assert.equal(out.item.x, 140);
  });

  it('Ground treehouse yard has no vertical overlap and keeps full yard span', () => {
    const Y = TREEHOUSE_GROUND_YARD;
    const gate = treehouseBackGate(Y);
    const yard = yardSpan({ left: gate.x + gate.half, right: Y.right, y: Y.floorY }, TREEHOUSE.x0);
    assert.equal(yard.splitX, undefined);
    assert.equal(yard.splitY, undefined);
    assert.equal(overYard(yard, yard.right, 620), true);
    assert.equal(overYard(yard, yard.right + 1, 620), false);
  });

  it('homes-feature unlocks full Treehouse yard panning in Decorate and Cultivate', () => {
    const src = read('public/js/features/homes-feature.js');
    assert.match(src, /function yardTrayDrag\(\) \{\n {2}return mode === 'cultivate' && \(inHouseOrLot\(\) \|\| inTreehouse\(\)\)/);
    assert.match(src, /const treeYard = inTreehouse\(\) && \(mode === 'decorate' \|\| mode === 'cultivate' \|\| yardTrayDrag\(\) \|\| Boolean\(placeDrag\) \|\| fire \|\| upgradePickerOpen\(\)\);/);
    assert.match(src, /if \(treeYard\) return \{ left: treehouseCameraLeft\(\), right: span\.right \};/);
    assert.match(src, /function decorVerticalRange\(engine\)/);
    assert.match(src, /const ground = treehouseYard\(\)\.floorLevel === true;/);
  });
});

describe('Call 6 Part A (#1333 / I490): Change Style for 2011 old cabinets (cabinet-styles.js)', () => {
  it('covers all 14 OLD_CABINETS in non-colliding upgrade ID block 9501-9514 with expected pricing', () => {
    assert.equal(OLD_CABINET_CLASSES.length, 14);
    assert.equal(CABINET_STYLES.length, 14);
    const ids = CABINET_STYLES.map((s) => Number(s.id));
    assert.equal(Math.min(...ids), 9501);
    assert.equal(Math.max(...ids), 9514);
    assert.equal(new Set(ids).size, 14, 'every style id is unique');

    // No collisions with any other class's upgrade IDs in FURNITURE_UPGRADES.
    const otherIds = new Set();
    for (const [cls, def] of Object.entries(FURNITURE_UPGRADES)) {
      if (isOldCabinetClass(cls)) continue;
      for (const id of Object.keys(def.upgrades)) otherIds.add(id);
    }
    for (const s of CABINET_STYLES) {
      assert.equal(otherIds.has(s.id), false, `${s.id} does not collide`);
    }

    // Pricing tiers match trophy-case-styles.js.
    const priceOf = (cls) => CABINET_STYLES.find((s) => s.cls === cls)?.credits;
    assert.equal(priceOf('bag_cabinet_crap_2_3'), 0);
    assert.equal(priceOf('bag_cabinet_crap_3_3'), 0);
    assert.equal(priceOf('bag_cabinet_ok_2_3'), 0);
    assert.equal(priceOf('bag_cabinet_ok_3_3'), 0);
    assert.equal(priceOf('bag_cabinet_ok_3_4'), 0);
    assert.equal(priceOf('bag_cabinet_ok_4_4'), 0);
    assert.equal(priceOf('bag_cabinet_barrel'), 0);
    assert.equal(priceOf('bag_cabinet_nice_3_4'), 10);
    assert.equal(priceOf('bag_cabinet_nice_4_4'), 10);
    assert.equal(priceOf('bag_cabinet_bottletree_3_3'), 15);
    assert.equal(priceOf('bag_cabinet_heights_3_3'), 15);
    assert.equal(priceOf('bag_cabinet_treehouse_3_3'), 15);
    assert.equal(priceOf('bag_cabinet_fancy_4_4'), 25);
    assert.equal(priceOf('bag_cabinet_alakol_4_4'), 25);
  });

  it('merges into FURNITURE_UPGRADES and offers Change style on every old cabinet', () => {
    for (const cls of OLD_CABINET_CLASSES) {
      assert.ok(CABINET_STYLES_UPGRADES[cls], `${cls} in CABINET_STYLES_UPGRADES`);
      assert.ok(FURNITURE_UPGRADES[cls], `${cls} merged in FURNITURE_UPGRADES`);
      const verb = upgradeVerb({ classTsid: cls });
      assert.equal(verb?.id, 'change_style');
      assert.equal(verb?.label, 'Change style');
      const options = listUpgrades({ classTsid: cls }, OLD_CABINETS[cls].label);
      assert.equal(options.length, 14, `${cls} lists base + 13 other looks`);
      assert.equal(options[0].id, '0', 'own base look is current and free');
      assert.equal(options[0].currants, 0);
    }
  });

  it('preserves 100% of capacity and contents while updating look, label, and top surface (art.top)', () => {
    const st = normalizeHomeDecorState({
      layout: 'house',
      wallSegments: 8,
      starterKit: true,
      storage: { bag_cabinet_treehouse_3_3: 1 },
    });
    const row = placeFurniture(st, {}, 'bag_cabinet_treehouse_3_3', { x: 560 }).item;
    const capBefore = cabinetDef(row.classTsid);
    assert.equal(capBefore.capacity, 18, 'Treehouse 3x6 Cabinet has 18 slots');

    // Fill slots with items (including a stack and a bag-like entry).
    const contents = normalizeContents(row.classTsid, [
      { classTsid: 'cherry', count: 50 },
      null,
      { classTsid: 'plank', count: 12 },
    ], () => 100);
    row.contents = contents;

    // Restyle Treehouse 3x6 Cabinet to Fancy 4x8 Cabinet (9513, 25k currants).
    const fancyId = CABINET_STYLES.find((s) => s.cls === 'bag_cabinet_fancy_4_4').id;
    const short = applyUpgrade(row, fancyId, { baseLabel: OLD_CABINETS[row.classTsid].label, currants: 10000 });
    assert.equal(short.ok, false);
    assert.equal(short.reason, 'currants');

    const res = applyUpgrade(row, fancyId, { baseLabel: OLD_CABINETS[row.classTsid].label, currants: 30000 });
    assert.equal(res.ok, true);
    assert.equal(res.cost, 25000);
    assert.equal(row.upgradeId, fancyId);
    assert.equal(cabinetLookOf(row.classTsid, row.upgradeId), 'bag_cabinet_fancy_4_4');
    assert.equal(pieceLabel(row, OLD_CABINETS[row.classTsid].label), 'Fancy 4x8 Cabinet');
    assert.equal(pieceArt(row.classTsid, row.upgradeId).path, OLD_CABINETS.bag_cabinet_fancy_4_4.art.path);
    assert.equal(surfaceHeight(row.classTsid, row.upgradeId), OLD_CABINETS.bag_cabinet_fancy_4_4.surface, 'top surface matches Fancy cornice');

    // Capacity and contents are 100% preserved!
    assert.deepEqual(cabinetDef(row.classTsid), capBefore);
    assert.equal(row.contents.length, 18);
    assert.deepEqual(row.contents[0], { classTsid: 'cherry', count: 50 });
    assert.deepEqual(row.contents[2], { classTsid: 'plank', count: 12 });

    // Save/load round trip preserves both upgradeId and contents.
    const reloaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(st)));
    const back = reloaded.placed[0];
    assert.equal(back.upgradeId, fancyId);
    assert.equal(back.contents.length, 18);
    assert.deepEqual(back.contents[0], { classTsid: 'cherry', count: 50 });

    // Reverting to own base look ('0') is free, and re-applying owned Fancy (9513) is free.
    const revert = applyUpgrade(back, '0', { baseLabel: OLD_CABINETS[back.classTsid].label, currants: 0 });
    assert.equal(revert.ok, true);
    assert.equal(revert.cost, 0);
    assert.equal(back.upgradeId, '');
    const rebuy = applyUpgrade(back, fancyId, { baseLabel: OLD_CABINETS[back.classTsid].label, currants: 0 });
    assert.equal(rebuy.ok, true);
    assert.equal(rebuy.cost, 0, 'already owned style is free');

    // Empty and pick up -> storage preserves styled look.
    delete back.contents;
    assert.equal(pickUpFurniture(reloaded, back.id).ok, true);
    assert.equal(reloaded.styles.bag_cabinet_treehouse_3_3[0].upgradeId, fancyId);
  });

  it('also works when restyling a 32-slot cabinet as Barrel (6-slot art) without shrinking its 32 slots', () => {
    const row = { id: 1, classTsid: 'bag_cabinet_alakol_4_4', contents: normalizeContents('bag_cabinet_alakol_4_4', [{ classTsid: 'meat', count: 5 }], () => 50) };
    const barrelId = CABINET_STYLES.find((s) => s.cls === 'bag_cabinet_barrel').id;
    const res = applyUpgrade(row, barrelId, { baseLabel: OLD_CABINETS.bag_cabinet_alakol_4_4.label, currants: 0 });
    assert.equal(res.ok, true);
    assert.equal(res.cost, 0);
    assert.equal(CABINETS[row.classTsid].cols * CABINETS[row.classTsid].rows, 32);
    assert.equal(row.contents.length, 32);
    assert.equal(surfaceHeight(row.classTsid, row.upgradeId), OLD_CABINETS.bag_cabinet_barrel.surface);
  });

  it('ships @3x vector sprites on disk and in HIRES_SPRITES for all 14 2011 cabinets', () => {
    for (const cls of OLD_CABINET_CLASSES) {
      const base = OLD_CABINETS[cls].art.path;
      const hires = HIRES_SPRITES.get(base);
      assert.equal(hires, base.replace('.webp', '@3x.webp'), `${cls} mapped in HIRES_SPRITES`);
      assert.equal(existsSync(join(process.cwd(), 'public', hires)), true, `${hires} exists on disk`);
    }
  });
});

describe('Call 6 Part B (#1335 / I491): Group Hall Cabinet Change Style', () => {
  it('offers all 13 CC0 bag_furniture_cabinet styles plus free base revert', () => {
    const decor = hallRoomDecor({});
    const piece = hallCabinetPiece(decor);
    const options = listUpgrades(piece, furnitureDef(HALL_CABINET.cls).label);
    assert.equal(options.length, 14, 'base Cabinet + 13 CC0 catalog styles');
    assert.equal(hallCabinetStyle(decor), '');

    // Apply free Onyx Black Cabinet (304).
    const free = setHallCabinetStyle(decor, '304', { currants: 0 });
    assert.equal(free.ok, true);
    assert.equal(free.cost, 0);
    assert.equal(decor.cabinetStyle, '304');
    assert.equal(hallCabinetStyle(decor), '304');

    // Paid Firebog Cabinet (327, 10k currants): refused when short, succeeds with enough currants.
    const short = setHallCabinetStyle(decor, '327', { currants: 5000 });
    assert.equal(short.ok, false);
    assert.equal(short.reason, 'currants');

    const paid = setHallCabinetStyle(decor, '327', { currants: 15000 });
    assert.equal(paid.ok, true);
    assert.equal(paid.cost, 10000);
    assert.equal(decor.cabinetStyle, '327');
    assert.ok(decor.cabinetHistory.some((h) => h.to === '327'));

    // Round-trip through hallRoomDecor preserves cabinetStyle and cabinetHistory.
    const reloaded = hallRoomDecor(JSON.parse(JSON.stringify(decor)));
    assert.equal(reloaded.cabinetStyle, '327');
    assert.ok(reloaded.cabinetHistory.some((h) => h.to === '327'));

    // Revert to base ('0') is free, and switching back to owned 327 is free!
    assert.equal(setHallCabinetStyle(reloaded, '0', { currants: 0 }).cost, 0);
    assert.equal(reloaded.cabinetStyle, undefined);
    const owned = setHallCabinetStyle(reloaded, '327', { currants: 0 });
    assert.equal(owned.ok, true);
    assert.equal(owned.cost, 0, 'hall keeps owned styles');
  });

  it('bounds and foot Y follow the chosen cabinet style; Steward arrangeOnlyChange blocks style edits', () => {
    const base = hallRoomDecor({});
    const styled = hallRoomDecor({ cabinetStyle: '304' });
    assert.equal(cleanHallCabinetStyle('304'), '304');
    assert.equal(cleanHallCabinetStyle('999999'), '');
    assert.notEqual(hallCabinetY(620, '304'), hallCabinetY(620, ''), 'Onyx Black foot differs from plain Cabinet');
    const bBase = hallFixtureBounds('cabinet', 400, 620, base);
    const bStyled = hallFixtureBounds('cabinet', 400, 620, styled);
    assert.equal(bStyled.w, furnitureSize(HALL_CABINET.cls, '304').w);
    assert.equal(bStyled.h, furnitureSize(HALL_CABINET.cls, '304').h);
    assert.notEqual(bBase.w, bStyled.w);

    // Steward arrangeOnlyChange: changing cabinetStyle is NOT an arrange-only edit,
    // whereas moving a piece while preserving cabinetStyle IS allowed.
    const moved = JSON.parse(JSON.stringify(styled));
    moved.placed[0].x += 10;
    assert.equal(arrangeOnlyChange(styled, moved), true);
    const restyled = JSON.parse(JSON.stringify(styled));
    restyled.cabinetStyle = '657';
    assert.equal(arrangeOnlyChange(styled, restyled), false);
  });

  it('group-hall-social-feature wires cabinet style verb, decorate button, and live preview', () => {
    const src = read('public/js/features/group-hall-social-feature.js');
    assert.match(src, /id: 'hall_cabinet_style'/);
    assert.match(src, /if \(verbId === 'hall_cabinet_style'\) return openHallCabinetStyle\(engine\);/);
    assert.match(src, /data-hall-cabinet-style/);
    assert.match(src, /art: pieceArt\(CABINET_CLASS, hallCabinetStyle\(room\.decor\)\)\?\.path \|\| ''/);
  });

  it('player-facing copy contains no em-dashes or en-dashes', () => {
    for (const s of Object.values(HALL_TEXT)) {
      const sample = typeof s === 'function' ? s('Test', 'Test2', 10) : Array.isArray(s) ? s.join(' ') : String(s);
      assert.doesNotMatch(sample, /[—–]/, `no em/en dash in: ${sample}`);
    }
    for (const s of CABINET_STYLES) {
      assert.doesNotMatch(OLD_CABINETS[s.cls].label, /[—–]/);
    }
  });

  it('HallSocial::cleanDecor accepts valid cabinetStyle & cabinetHistory and rejects bad input', { skip: (!HAS_SITE && 'no site checkout') || phpSkip() }, () => {
    const script = `<?php
namespace Minn {
  class RestError extends \\RuntimeException {
    public function __construct(public string $codeName, string $msg, public int $status = 400) {
      parent::__construct($msg, $status);
    }
  }
}
namespace {
  require ${JSON.stringify(join(SITE_DIR, 'src/HallSocial.php'))};
  use Groddle\\Minn\\HallSocial;
  use Minn\\RestError;
  $ok = HallSocial::cleanDecor([
    'placed' => [],
    'cabinetStyle' => '327',
    'cabinetHistory' => [['from' => '0', 'to' => '327', 'when' => 1765000000]],
  ]);
  assert($ok['cabinetStyle'] === '327');
  assert(count($ok['cabinetHistory']) === 1);
  $empty = HallSocial::cleanDecor(['placed' => [], 'cabinetStyle' => '']);
  assert(!isset($empty['cabinetStyle']));
  $bad = false;
  try { HallSocial::cleanDecor(['placed' => [], 'cabinetStyle' => 'not-a-number']); } catch (RestError $e) { $bad = true; }
  assert($bad === true);
  $badHist = false;
  try { HallSocial::cleanDecor(['placed' => [], 'cabinetHistory' => [['from' => 'x', 'to' => '1', 'when' => 1]]]); } catch (RestError $e) { $badHist = true; }
  assert($badHist === true);
  echo "OK";
}
`;
    const out = execFileSync(PHP, ['-d', 'zend.assertions=1', '-d', 'assert.exception=1'], { input: script, encoding: 'utf8' });
    assert.equal(out.trim(), 'OK');
  });
});
