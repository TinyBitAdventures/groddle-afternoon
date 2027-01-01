/**
 * Reports #1413 (I333: Rotate/Lean Dropped Playable Items + Back/Wall Depth inside Own Homes)
 * and #1415 (I518: Opt-in Foreground Depth Layer for Low Seating & Small Decor).
 *
 * Run: node --test tests/home-decorate-foreground-and-lean-1413-1415.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  FOREGROUND_OPT_IN_CLASSES,
  FOREGROUND_ROOMDECO_MAX_H,
  INTERIOR,
  PLAT_DEPTH,
  canForegroundFurniture,
  createHomeDecorState,
  furnitureDrawsInFront,
  furnitureHolderOf,
  furnitureSize,
  isFloorBandStack,
  isFunctionalDecor,
  moveFurniture,
  normalizeHomeDecorState,
  normalizeLayouts,
  placeFurniture,
  renderOrder,
  settleStacks,
  toggleForegroundFurniture,
} from '../public/js/home-decor.js?v=2843760e';
import {
  FURNITURE_FIELDS,
  applySnapshot,
  createArrangeHistory,
  diffSnapshots,
  snapshotRows,
} from '../public/js/home-arrange.js?v=350ce817';
import {
  LAYOUT_FIELDS,
  saveLayout,
  useLayout,
} from '../public/js/home-steward.js?v=ba9640dc';
import {
  STACK_ROTATION_PRESETS,
  cleanStackBand,
  cleanStackRotation,
  createDroppedItemState,
  dropInventoryStack,
  likeStackAt,
  mergeDroppedStacks,
  nextStackRotation,
  normalizeDroppedItemState,
  setDownStack,
  stackRotationLabel,
} from '../public/js/world-items.js?v=9387ac8e';
import { changedHomeKinds, homeLiveParts, homeLivePrints } from '../public/js/home-live.js?v=40923b85';
import { normalizeOwnerStacks, ownerStacksFor } from '../public/js/neighbours-mp.js?v=f218e2cb';
import { settleStacksOntoFloor } from '../public/js/features/homes-feature.js?v=63b1087e';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=lean1413';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const pub = join(import.meta.dirname, '../public');
const homesSrc = readFileSync(join(pub, 'js/features/homes-feature.js'), 'utf8');
const gameSrc = readFileSync(join(pub, 'game.js'), 'utf8');
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

function fnBody(src, sig) {
  const at = src.indexOf(sig);
  assert.ok(at >= 0, `missing ${sig}`);
  return src.slice(at, src.indexOf('\n}\n', at) + 2);
}

describe('#1415 (I518): Opt-in Foreground Depth Layer for Low Seating & Small Decor', () => {
  it('canForegroundFurniture allows floor-standing low seating and small indoor decor, and denies tall/wall/yard/riders/storage', () => {
    const allowed = [
      'furniture_chair',
      'furniture_stool',
      'furniture_bench',
      'furniture_armchair',
      'furniture_loveseat',
      'furniture_sofa',
      'furniture_coffeetable',
      'furniture_sidetable',
      'furniture_table',
      'furniture_smallfrontfloordeco',
      'furniture_smallbackfloordeco',
      'furniture_tabledeco',
      'furniture_tablelamp',
      'furniture_floorlamp',
    ];
    for (const cls of allowed) {
      assert.ok(FOREGROUND_OPT_IN_CLASSES.has(cls), `${cls} in FOREGROUND_OPT_IN_CLASSES`);
      assert.equal(canForegroundFurniture({ classTsid: cls, slot: 'floor', on: null }), true, `${cls} eligible on floor`);
    }

    // Generic furniture_roomdeco: allowed when drawn h <= 135, denied when h > 135.
    assert.equal(FOREGROUND_ROOMDECO_MAX_H, 135);
    assert.ok(furnitureSize('furniture_roomdeco', '193').h <= 135, 'Fish Tank <= 135px');
    assert.ok(furnitureSize('furniture_roomdeco', '174').h <= 135, 'Cosma Privacy Screen <= 135px');
    assert.ok(furnitureSize('furniture_roomdeco', '137').h > 135, 'Alakol Willow Plant > 135px');
    assert.equal(canForegroundFurniture({ classTsid: 'furniture_roomdeco', slot: 'floor', on: null, upgradeId: '193' }), true);
    assert.equal(canForegroundFurniture({ classTsid: 'furniture_roomdeco', slot: 'floor', on: null, upgradeId: '174' }), true);
    assert.equal(canForegroundFurniture({ classTsid: 'furniture_roomdeco', slot: 'floor', on: null, upgradeId: '137' }), false);
    assert.equal(canForegroundFurniture({ classTsid: 'furniture_roomdeco', slot: 'floor', on: null }), false, 'base roomdeco h=166 > 135');

    // Denied classes: beds, cabinets, bookcases, trophy cases, fireplaces, doors, wall/ceiling/rug, machines.
    const denied = [
      { classTsid: 'furniture_bed', slot: 'floor', on: null },
      { classTsid: 'furniture_bookcase', slot: 'floor', on: null },
      { classTsid: 'furniture_cabinet', slot: 'floor', on: null },
      { classTsid: 'bag_furniture_cabinet', slot: 'floor', on: null },
      { classTsid: 'bag_furniture_smallcabinet', slot: 'floor', on: null },
      { classTsid: 'bag_furniture_sdb', slot: 'floor', on: null },
      { classTsid: 'bag_trophycase_ok', slot: 'floor', on: null },
      { classTsid: 'furniture_fireplace', slot: 'floor', on: null },
      { classTsid: 'furniture_door', slot: 'floor', on: null },
      { classTsid: 'furniture_painting', slot: 'wall', on: null },
      { classTsid: 'furniture_ceilinglamp', slot: 'ceiling', on: null },
      { classTsid: 'furniture_rug', slot: 'rug', on: null },
      { classTsid: 'machine_fuelmaker', slot: 'floor', on: null },
    ];
    for (const row of denied) {
      assert.equal(canForegroundFurniture(row), false, `${row.classTsid} denied`);
    }

    // Tabletop riders, built-in shelf items, and yard pieces are always denied even for eligible classes.
    assert.equal(canForegroundFurniture({ classTsid: 'furniture_tablelamp', slot: 'floor', on: 5 }), false);
    assert.equal(canForegroundFurniture({ classTsid: 'furniture_tabledeco', slot: 'floor', on: null, builtInShelf: true }), false);
    assert.equal(canForegroundFurniture({ classTsid: 'furniture_chair', slot: 'floor', on: null, yard: true }), false);
  });

  it('toggleForegroundFurniture, furnitureHolderOf, and furnitureDrawsInFront work cleanly (including PLACED_NORMALLY opt-in)', () => {
    const state = createHomeDecorState({
      storage: { furniture_chair: 1, furniture_bed: 1, furniture_tablelamp: 1, furniture_coffeetable: 1 },
    });
    const chair = placeFurniture(state, {}, 'furniture_chair', { x: 300, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;
    const bed = placeFurniture(state, {}, 'furniture_bed', { x: 500 }).item;
    const lamp = placeFurniture(state, {}, 'furniture_tablelamp', { x: 700, y: INTERIOR.floorY + PLAT_DEPTH.front }).item;
    const table = placeFurniture(state, {}, 'furniture_coffeetable', { x: 860, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;

    // Non-opted-in PLACED_NORMALLY stays behind even on the front plat (#1362).
    assert.equal(furnitureDrawsInFront(lamp), false);
    assert.equal(furnitureHolderOf(chair), 'chair');
    assert.equal(furnitureDrawsInFront(chair), false);

    // Toggle foreground on for chair and floor-standing tablelamp.
    assert.deepEqual(toggleForegroundFurniture(state, chair.id), { ok: true, item: chair, fg: true });
    assert.equal(chair.fg, true);
    assert.equal(furnitureHolderOf(chair), 'front');
    assert.equal(furnitureDrawsInFront(chair), true);

    assert.equal(toggleForegroundFurniture(state, lamp.id, true).ok, true);
    assert.equal(lamp.fg, true);
    assert.equal(furnitureHolderOf(lamp), 'front');
    assert.equal(furnitureDrawsInFront(lamp), true, 'opted-in PLACED_NORMALLY draws in front');

    // Toggle off clears fg.
    assert.deepEqual(toggleForegroundFurniture(state, chair.id), { ok: true, item: chair, fg: false });
    assert.equal('fg' in chair, false);
    assert.equal(furnitureHolderOf(chair), 'chair');
    assert.equal(furnitureDrawsInFront(chair), false);

    // Bed is refused.
    const refused = toggleForegroundFurniture(state, bed.id);
    assert.equal(refused.ok, false);
    assert.equal(refused.reason, 'not_eligible');
    assert.equal('fg' in bed, false);

    // Tabletop rider inherits foreground from an opted-in table host.
    toggleForegroundFurniture(state, table.id, true);
    const rider = { id: 99, classTsid: 'furniture_tabledeco', slot: 'floor', x: table.x, y: table.y - 30, on: table.id, z: 10, facingRight: true };
    state.placed.push(rider);
    assert.equal(furnitureDrawsInFront(rider, state.placed), true);
    const ordered = renderOrder(state);
    const orderedRider = ordered.find((r) => r.id === 99);
    assert.equal(furnitureDrawsInFront(orderedRider), true);
  });

  it('normalizeHomeDecorState round-trips fg for eligible pieces and strips it from ineligible pieces', () => {
    const raw = {
      geo: 2,
      placed: [
        { id: 1, classTsid: 'furniture_chair', x: 300, y: 590, plat: 'chair', fg: true },
        { id: 2, classTsid: 'furniture_bed', x: 500, y: 555, plat: 'bookshelf', fg: true },
        { id: 3, classTsid: 'furniture_roomdeco', x: 650, y: 590, upgradeId: '193', fg: true },
        { id: 4, classTsid: 'furniture_roomdeco', x: 780, y: 590, upgradeId: '137', fg: true },
        { id: 5, classTsid: 'furniture_table', x: 400, y: 590, plat: 'chair' },
        { id: 6, classTsid: 'furniture_tablelamp', x: 400, y: 520, on: 5, fg: true },
      ],
    };
    const norm = normalizeHomeDecorState(raw);
    const byId = (id) => norm.placed.find((r) => r.id === id);
    assert.equal(byId(1).fg, true);
    assert.equal('fg' in byId(2), false);
    assert.equal(byId(3).fg, true);
    assert.equal('fg' in byId(4), false);
    assert.equal('fg' in byId(6), false, 'tabletop rider fg stripped');
  });

  it('moveFurniture clears fg when moving onto a tabletop host or into the yard, and preserves fg indoors on the floor', () => {
    const state = createHomeDecorState({
      storage: { furniture_table: 1, furniture_tablelamp: 1, furniture_bench: 1 },
    });
    const table = placeFurniture(state, {}, 'furniture_table', { x: 450, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;
    const lamp = placeFurniture(state, {}, 'furniture_tablelamp', { x: 250, y: INTERIOR.floorY }).item;
    const bench = placeFurniture(state, {}, 'furniture_bench', { x: 650, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;

    toggleForegroundFurniture(state, lamp.id, true);
    toggleForegroundFurniture(state, bench.id, true);
    assert.equal(lamp.fg, true);
    assert.equal(bench.fg, true);

    // Move lamp along the floor -> keeps fg.
    moveFurniture(state, lamp.id, { x: 290, y: INTERIOR.floorY });
    assert.equal(lamp.on, null);
    assert.equal(lamp.fg, true);

    // Move lamp onto table -> clears fg (table surface is ~68 px above table.y).
    moveFurniture(state, lamp.id, { x: table.x, y: table.y - 80 });
    assert.equal(lamp.on, table.id);
    assert.equal('fg' in lamp, false);

    // Move bench out into the yard -> clears fg.
    const yard = { left: -400, right: -40, y: 680, blocked: [] };
    const out = moveFurniture(state, bench.id, { x: -200, y: 670, yard });
    assert.equal(out.ok, true);
    assert.equal(bench.yard, true);
    assert.equal('fg' in bench, false);
  });

  it('Undo/Redo via home-arrange.js and saved layouts via home-steward.js preserve fg', () => {
    assert.ok(FURNITURE_FIELDS.includes('fg'));
    assert.ok(LAYOUT_FIELDS.includes('fg'));

    const state = createHomeDecorState({ storage: { furniture_stool: 1 } });
    const stool = placeFurniture(state, {}, 'furniture_stool', { x: 380, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;

    // Undo / Redo through home-arrange.js
    const history = createArrangeHistory();
    const before = snapshotRows(state.placed, FURNITURE_FIELDS);
    toggleForegroundFurniture(state, stool.id, true);
    const after = snapshotRows(state.placed, FURNITURE_FIELDS);
    const diff = diffSnapshots(before, after);
    assert.ok(diff, 'fg toggle produces a history diff');
    history.record({ scope: 'house', kind: 'furniture', parts: { furniture: diff } });

    const undone = history.undo('house');
    applySnapshot(state.placed, undone.parts.furniture.before, FURNITURE_FIELDS);
    assert.equal('fg' in stool, false, 'undo removes fg');

    const redone = history.redo('house');
    applySnapshot(state.placed, redone.parts.furniture.after, FURNITURE_FIELDS);
    assert.equal(stool.fg, true, 'redo restores fg');

    // Saved layout round-trip through home-steward.js + normalizeLayouts
    assert.equal(saveLayout(state, 0, 'Cozy Front').ok, true);
    assert.equal(state.layouts[0].rows[stool.id].fg, true);
    const normLayouts = normalizeLayouts(JSON.parse(JSON.stringify(state.layouts)));
    assert.equal(normLayouts[0].rows[stool.id].fg, true);

    toggleForegroundFurniture(state, stool.id, false);
    assert.equal('fg' in stool, false);
    assert.equal(useLayout(state, 0).ok, true);
    assert.equal(stool.fg, true, 'useLayout restores fg');
  });

  it('homes-feature.js wires Foreground toggle button, Undo/Redo, and click-through outside Decorate mode', () => {
    const pop = fnBody(homesSrc, '\nfunction furniturePop(');
    assert.match(pop, /canForegroundFurniture\(item\)/);
    assert.match(pop, /item\.fg \? 'Foreground: On' : 'Foreground: Off'/);
    assert.match(pop, /'data-home-action': 'foreground'/);
    assert.match(pop, /'data-home-fg': item\.fg \? 'on' : 'off'/);
    assert.match(pop, /:\$\{item\.fg \? 1 : 0\}/);
    assert.doesNotMatch(pop, /[—–]/, 'no em/en dashes in furniturePop');

    const act = fnBody(homesSrc, '\nfunction runFurnitureAction(');
    assert.match(act, /'foreground'/);
    assert.match(act, /toggleForegroundFurniture\(decor, id/);

    const loose = fnBody(homesSrc, '\nfunction looseItemAt(');
    assert.match(loose, /item\?\.fg === true && !isFunctionalDecor\(item\)/);

    // Non-functional decor (tabledeco, coffeetable) is filtered out when fg:true; seats & lamps stay functional.
    assert.equal(isFunctionalDecor({ classTsid: 'furniture_coffeetable' }), false);
    assert.equal(isFunctionalDecor({ classTsid: 'furniture_tabledeco' }), false);
    assert.equal(isFunctionalDecor({ classTsid: 'furniture_chair' }), true);
    assert.equal(isFunctionalDecor({ classTsid: 'furniture_tablelamp' }), true);
  });
});

describe('#1413 (I333): Rotate / Lean Dropped Playable Items & Back/Wall Depth inside Own Homes', () => {
  it('nextStackRotation cycles 0 -> -18 -> 18 -> -90 -> 90 -> 0 and labels have no dashes', () => {
    assert.deepEqual([...STACK_ROTATION_PRESETS], [0, -18, 18, -90, 90]);
    let r = 0;
    const seq = [r];
    for (let i = 0; i < 5; i++) {
      r = nextStackRotation(r);
      seq.push(r);
    }
    assert.deepEqual(seq, [0, -18, 18, -90, 90, 0]);
    assert.equal(stackRotationLabel(0), 'Upright');
    assert.equal(stackRotationLabel(-18), 'Leaning left');
    assert.equal(stackRotationLabel(18), 'Leaning right');
    assert.equal(stackRotationLabel(-90), 'Flat, to the left');
    assert.equal(stackRotationLabel(90), 'Flat, to the right');
    for (const deg of STACK_ROTATION_PRESETS) {
      assert.doesNotMatch(stackRotationLabel(deg), /[—–-]/);
    }
  });

  it('cleanRecord (normalizeDroppedItemState) sanitizes rot, flip, and band; setDownStack forwards them', () => {
    const norm = normalizeDroppedItemState({
      streets: {
        RH_HOME_INT: [
          { id: 's1', classTsid: 'shovel', count: 1, x: 300, y: 620, rot: -18, flip: true, band: 'bookshelf' },
          { id: 's2', classTsid: 'apple', count: 2, x: 340, y: 620, rot: 0, flip: false, band: 'rug' },
          { id: 's3', classTsid: 'cherry', count: 1, x: 380, y: 620, rot: 135.4, flip: 'yes', band: 'bogus' },
          { id: 's4', classTsid: 'lemon', count: 1, x: 420, y: 620, rot: -120, band: 'front' },
        ],
      },
    });
    const rows = norm.streets.RH_HOME_INT;
    assert.deepEqual(
      { rot: rows[0].rot, flip: rows[0].flip, band: rows[0].band },
      { rot: -18, flip: true, band: 'bookshelf' },
    );
    assert.equal('rot' in rows[1], false, 'rot 0 omitted');
    assert.equal('flip' in rows[1], false, 'flip false omitted');
    assert.equal('band' in rows[1], false, 'band rug omitted');
    assert.equal(rows[2].rot, 90, 'rot clamped to 90');
    assert.equal('flip' in rows[2], false, 'non-boolean flip rejected');
    assert.equal('band' in rows[2], false, 'invalid band rejected');
    assert.equal(rows[3].rot, -90, 'rot clamped to -90');
    assert.equal(rows[3].band, 'front');

    const st = createDroppedItemState();
    const placed = setDownStack(st, 'RH_HOME_INT', 'shovel', 1, { x: 400, y: 555 }, { rot: 90, flip: true, band: 'bookshelf' });
    assert.equal(placed.ok, true);
    const saved = st.streets.RH_HOME_INT[0];
    assert.equal(saved.rot, 90);
    assert.equal(saved.flip, true);
    assert.equal(saved.band, 'bookshelf');
    assert.equal(saved.decor, true);
    assert.equal(cleanStackRotation(18.4), 18);
    assert.equal(cleanStackBand('chair'), 'chair');
    assert.equal(cleanStackBand('rug'), '');
  });

  it('likeStackAt, mergeDroppedStacks, and dropInventoryStack do not merge stacks with different poses/bands', () => {
    const st = createDroppedItemState({
      streets: {
        RH_HOME_INT: [
          { id: 'a', classTsid: 'apple', count: 2, x: 300, y: 620, rot: -18, decor: true },
          { id: 'b', classTsid: 'apple', count: 2, x: 302, y: 620, decor: true },
          { id: 'c', classTsid: 'apple', count: 1, x: 304, y: 620, rot: -18, flip: true, decor: true },
          { id: 'd', classTsid: 'apple', count: 1, x: 305, y: 620, rot: -18, decor: true },
        ],
      },
    });
    const rows = st.streets.RH_HOME_INT;
    assert.equal(likeStackAt(rows, rows[0], 304, null)?.id, 'd', 'only merges with matching pose');
    assert.equal(likeStackAt(rows, rows[1], 302, null), null, 'upright does not merge with leaned');
    assert.equal(mergeDroppedStacks(st, 'RH_HOME_INT', 'a', 'b').ok, false);
    assert.equal(mergeDroppedStacks(st, 'RH_HOME_INT', 'a', 'c').ok, false);
    assert.equal(mergeDroppedStacks(st, 'RH_HOME_INT', 'a', 'd').ok, true);

    // Dropping a fresh unposed apple nearby does not merge into the leaned stack.
    const inv = { apple: 1 };
    const dropRes = dropInventoryStack(st, inv, 'RH_HOME_INT', 'apple', 1, { x: 300, y: 620 }, { mergeRadius: 20 });
    assert.equal(dropRes.ok, true);
    assert.equal(dropRes.stack.id, 'b', 'fresh drop merges with unposed stack b, not posed stacks');
  });

  it('isFloorBandStack, settleStacks, and settleStacksOntoFloor honor band: bookshelf for non-bag items like shovel', () => {
    const backY = INTERIOR.floorY + PLAT_DEPTH.bookshelf;
    assert.equal(isFloorBandStack({ classTsid: 'shovel', band: 'bookshelf', x: 300, y: backY }), true);
    assert.equal(isFloorBandStack({ classTsid: 'shovel', band: 'bookshelf', x: 300, y: backY, on: 4 }), false);
    assert.equal(isFloorBandStack({ classTsid: 'shovel', x: 300, y: backY }), false, 'non-bag without band is not a floor band stack');
    assert.equal(isFloorBandStack({ classTsid: 'shovel', band: 'bookshelf', x: 50, y: backY }, { x0: 100, roomW: 800 }), false, 'outside room span');

    const state = createHomeDecorState({ storage: { furniture_table: 1 } });
    placeFurniture(state, {}, 'furniture_table', { x: 400, y: INTERIOR.floorY + PLAT_DEPTH.chair });
    const rows = [
      { id: 'w1', classTsid: 'shovel', count: 1, x: 400, y: backY, band: 'bookshelf', rot: -18, decor: true },
    ];
    // settleStacks keeps it on the back wall band instead of adopting onto the nearby table.
    assert.equal(settleStacks(state, rows, 0, 0), 0);
    assert.equal(rows[0].on, undefined);
    assert.equal(rows[0].y, backY);

    // settleStacksOntoFloor keeps it at backY on a room floor platform instead of pulling down to walk line 620.
    const platforms = [{ id: 'home-floor', x1: 0, y1: INTERIOR.floorY, x2: 1200, y2: INTERIOR.floorY, pc_perm: -1, item_perm: -1 }];
    assert.equal(settleStacksOntoFloor(rows, platforms, state, 0, 0), 0);
    assert.equal(rows[0].y, backY);
  });

  it('homes-feature.js and game.js wire stackPop actions, stackBox flat swap, drawPackMarker pose, and rendering pose', () => {
    const pop = fnBody(homesSrc, '\nfunction stackPop(');
    assert.match(pop, /'data-home-stack': 'rotate'/);
    assert.match(pop, /'data-home-stack': 'flip'/);
    assert.match(pop, /'data-home-stack': 'depth'/);
    assert.match(pop, /label: stackTurnVerb\(rot, stackTurnOpts\(row\)\)/);
    assert.match(pop, /band === 'bookshelf' \? 'Depth: Back' : 'Depth: Walk'/);
    assert.match(pop, /:\$\{rot\}:\$\{flip \? 1 : 0\}:\$\{band\}:/);

    const act = fnBody(homesSrc, '\nfunction runStackAction(');
    assert.match(act, /if \(row\.shared\)[\s\S]*return claimShared\(/);
    assert.match(act, /nextStackRotation/);
    assert.match(act, /PLAT_DEPTH\.bookshelf/);

    const box = fnBody(homesSrc, '\nfunction stackBox(');
    assert.match(box, /Math\.abs\(cleanStackRotation\(row\?\.rot\)\) >= 45/);

    const marker = fnBody(homesSrc, '\nfunction drawPackMarker(');
    assert.match(marker, /cleanStackRotation\(what\?\.rot\)/);
    assert.match(marker, /what\?\.flip === true/);

    const poseFn = fnBody(gameSrc, '\nfunction applyDroppedStackPose(');
    assert.match(poseFn, /Math\.PI\) \/ 180/);
    assert.match(poseFn, /pose\?\.flip === true \? -1 : 1/);
    assert.match(poseFn, /Math\.abs\(rot\) >= 45/);
    assert.match(poseFn, /0\.45\) \* Math\.abs\(Math\.sin\(spr\.rotation\)\)/);

    const countFn = fnBody(gameSrc, '\nfunction placeDroppedCount(');
    assert.match(countFn, /Math\.abs\(spr\.scale\.x \|\| 1\)/);

    const addFn = fnBody(gameSrc, '\nfunction addDroppedStackSprite(');
    assert.match(addFn, /isFloorBandStack\(/);

    const restFn = fnBody(gameSrc, '\nfunction restingStackY(');
    assert.match(restFn, /isFloorBandStack\(stack\)/);
  });

  it('home-live.js stackLook triggers live refresh when rot, flip, or band changes', () => {
    const save = { systems: { home: { owned: true, style: 'meadow' }, features: { homes: { decor: {} } } }, world: { streets: {} } };
    const s0 = { RH_HOME_INT: [{ id: 's1', classTsid: 'shovel', count: 1, x: 400, y: 620 }] };
    const sRot = { RH_HOME_INT: [{ id: 's1', classTsid: 'shovel', count: 1, x: 400, y: 620, rot: -18 }] };
    const sFlip = { RH_HOME_INT: [{ id: 's1', classTsid: 'shovel', count: 1, x: 400, y: 620, rot: -18, flip: true }] };
    const sBand = { RH_HOME_INT: [{ id: 's1', classTsid: 'shovel', count: 1, x: 400, y: 555, rot: -18, flip: true, band: 'bookshelf' }] };

    const p0 = homeLivePrints(save, s0);
    const pRot = homeLivePrints(save, sRot);
    const pFlip = homeLivePrints(save, sFlip);
    const pBand = homeLivePrints(save, sBand);

    assert.deepEqual(changedHomeKinds(p0, pRot), ['home']);
    assert.deepEqual(changedHomeKinds(pRot, pFlip), ['home']);
    assert.deepEqual(changedHomeKinds(pFlip, pBand), ['home']);
    assert.deepEqual(homeLiveParts(save, sBand).home.stacks.RH_HOME_INT[0], ['s1', 'shovel', 1, 400, 555, null, -18, true, 'bookshelf']);
  });

  it('neighbours-mp.js normalizeOwnerStacks and ownerStacksFor forward valid rot/flip/band and drop invalid ones', () => {
    const norm = normalizeOwnerStacks([
      { id: 's1', place: 'house', c: 'shovel', n: 1, x: 300, y: 555, rot: -18, flip: true, band: 'bookshelf' },
      { id: 's2', place: 'house', c: 'apple', n: 2, x: 400, y: 620, rot: 0, flip: false, band: 'rug' },
      { id: 's3', place: 'house', c: 'cherry', n: 1, x: 450, y: 620, rot: 120, flip: 1, band: 'invalid' },
    ]);
    assert.equal(norm.length, 3);
    assert.deepEqual({ rot: norm[0].rot, flip: norm[0].flip, band: norm[0].band }, { rot: -18, flip: true, band: 'bookshelf' });
    assert.equal('rot' in norm[1], false);
    assert.equal('flip' in norm[1], false);
    assert.equal('band' in norm[1], false);
    assert.equal('rot' in norm[2], false);
    assert.equal('flip' in norm[2], false);
    assert.equal('band' in norm[2], false);

    const view = { owner: { id: 7, name: 'Ada' }, stacks: norm };
    const rows = ownerStacksFor(view, 'interior', { floor: 0, roomX: 100, tsid: 'MPH_7_IN' });
    assert.equal(rows[0].rot, -18);
    assert.equal(rows[0].flip, true);
    assert.equal(rows[0].band, 'bookshelf');
    assert.equal(rows[0].x, 400);
    assert.equal('rot' in rows[1], false);
  });

  describe('shared stack claiming preserves pose and band through drops-mp-feature', () => {
    const handlers = {};
    const client = {
      state: 'online',
      street: 'HOUSE_7',
      sent: [],
      on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
      send(kind, payload) { this.sent.push([kind, payload]); return true; },
      emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
    };
    const applied = new Set();
    const droppedState = createDroppedItemState();
    const OP = 'drop-00000000000000a1';
    let host;
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'RH_HOME_INT',
      dropTsid: 'RH_HOME_INT',
      inv: {},
      player: { x: 1000, y: 620 },
      droppedItems: droppedState,
      placeOwnStack(tsid, classTsid, count, opts = {}) {
        return setDownStack(droppedState, tsid, classTsid, count, { x: opts.x, y: opts.y }, opts);
      },
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'homeDropOrigin') return { owner: 7, room: 'interior', floor: 0, houseX: 750, own: true };
        if (hook === 'ledgerReceipt') {
          if (applied.has(args[0])) return false;
          applied.add(args[0]);
          return true;
        }
        return host.query(hook, ...args);
      },
      collect: () => [],
      redrawDroppedStacks: () => {},
      setData: () => {},
      toast: () => {},
      pushActivity: () => {},
      playSound: () => {},
      floatText: () => {},
      refreshPack: () => {},
      save: () => {},
    };

    before(async () => {
      globalThis.document = { baseURI: 'https://groddle.localhost/' };
      globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
      globalThis.fetch = async (url) => {
        const body = String(url).includes('trade-items.json') ? { items: { shovel: { max: 1 } }, untradeable: {} } : { drops: [] };
        return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
      };
      host = createFeatureHost([dropsMpFeature]);
      dropsMpFeature.init(engine);
      dropsMpFeature.onTick(16, 0, engine);
      await new Promise((r) => setTimeout(r, 30));
      client.emit('msg:ground_state', {
        street: 'HOUSE_7',
        stacks: [{ id: OP, c: 'shovel', n: 1, x: 300, y: 620, by: { id: 7, name: 'Ada' }, at: 1 }],
      });
    });

    after(() => {
      delete globalThis.document;
      delete globalThis.GRODDLE_MP_BOOT;
      delete globalThis.fetch;
      delete globalThis.groddleDrops;
    });

    it('claiming a shared stack with rot/flip/band sets down owner decor with that exact pose', () => {
      const res = host.query('claimSharedStack', OP, {
        tsid: 'RH_HOME_INT',
        x: 1050,
        y: 555,
        on: null,
        rot: -18,
        flip: true,
        band: 'bookshelf',
      }, engine);
      assert.equal(res?.ok, true);
      client.emit('msg:ground_taken', {
        op: OP,
        status: 'settled',
        id: OP,
        item: { c: 'shovel', n: 1 },
      });
      const saved = droppedState.streets.RH_HOME_INT?.[0];
      assert.ok(saved, 'claimed stack written into owner droppedItemState');
      assert.equal(saved.classTsid, 'shovel');
      assert.equal(saved.decor, true);
      assert.equal(saved.rot, -18);
      assert.equal(saved.flip, true);
      assert.equal(saved.band, 'bookshelf');
      assert.equal(saved.y, 555);
    });
  });

  describe('PHP Neighbours::stackRows whitelists rot, flip, and band', { skip: skipSite }, () => {
    const php = (body, input = '') => {
      const code = `foreach (["WordFilter", "Neighbours"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\Neighbours; $in = json_decode(file_get_contents('php://stdin'), false); ${body}`;
      return JSON.parse(execFileSync(PHP, ['-r', code], { input, maxBuffer: 8 * 1024 * 1024 }).toString());
    };

    it('keeps valid rot, flip, band and strips invalid values', () => {
      const dropped = {
        streets: {
          RH_HOME_INT: [
            { id: 'ok1', classTsid: 'shovel', count: 1, x: 300, y: 555, rot: -18, flip: true, band: 'bookshelf' },
            { id: 'ok2', classTsid: 'apple', count: 3, x: 400, y: 620, rot: 90, band: 'front' },
            { id: 'bad1', classTsid: 'cherry', count: 1, x: 450, y: 620, rot: 0, flip: false, band: 'rug' },
            { id: 'bad2', classTsid: 'lemon', count: 1, x: 500, y: 620, rot: 120, flip: 1, band: 'bogus' },
            { id: 'bad3', classTsid: 'plum', count: 1, x: 550, y: 620, rot: -95, flip: 'true', band: 'wall' },
            { id: 'bad4', classTsid: 'pear', count: 1, x: 600, y: 620, rot: '18' },
          ],
        },
      };
      const out = php('echo json_encode(Neighbours::stackRows($in, null));', JSON.stringify(dropped));
      const byId = Object.fromEntries(out.map((r) => [r.id, r]));
      assert.deepEqual({ rot: byId.ok1.rot, flip: byId.ok1.flip, band: byId.ok1.band }, { rot: -18, flip: true, band: 'bookshelf' });
      assert.deepEqual({ rot: byId.ok2.rot, flip: byId.ok2.flip, band: byId.ok2.band }, { rot: 90, flip: undefined, band: 'front' });
      for (const id of ['bad1', 'bad2', 'bad3', 'bad4']) {
        assert.equal('rot' in byId[id], false, `${id} rot stripped`);
        assert.equal('flip' in byId[id], false, `${id} flip stripped`);
        assert.equal('band' in byId[id], false, `${id} band stripped`);
      }
    });
  });
});
