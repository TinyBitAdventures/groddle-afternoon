/**
 * Report #1140 (Austin 2026-12-10: "Should a drop land at your feet, onto the furniture under you,
 * and bags drag onto furniture, as in Glitch? Glitch's way"):
 *
 * - Drop puts the stack in at your feet (pc.x, pc.y - 20), never 72 px ahead
 *   (GSJS items/include/takeable.js takeable_drop 164-167), and lands on any furniture platform
 *   line whose source plat has platform_item_perm -1 (desk, shelf, table, chair, bed, sofa,
 *   fireplace mantel; items/furniture_*.js getFurnitureBaseGeo, items/catalog_furniture.js),
 *   while plats with platform_item_perm 0 (tall cabinet tops, e.g. bag_furniture_cabinet/304)
 *   hold players only.
 * - In your own house/tower/apartment/treehouse, a drop that lands on a furniture plat locks to
 *   that piece (`on` + `decor: true`, skipping sharedDrop), matching takeable.js 177-200
 *   (`plats[i].source` -> `house_lock = true`).
 * - Dragging from the pack onto furniture in Decoration Mode (and outside Decorate in your own
 *   house) accepts bags too, as Glitch's decorator refused only furniture
 *   (glitch-client HandOfDecorator.as startWithItemFromPack 1639-1654), while Storage Display Boxes
 *   still refuse bags (bag_furniture_sdb.js 631). Bags with contents set on a piece settle with it
 *   (home-decor.js settleStacks).
 *
 * Run: node --test tests/furniture-drop-bags-1140.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  INTERIOR, createHomeDecorState, displayRefusal, furniturePlatforms, isFurnitureLine,
  moveFurniture, pickUpFurniture, placeFurniture, settleStacks, surfaceHeight,
} from '../public/js/home-decor.js?v=62398894';
import { FURNITURE_PLATS } from '../public/js/furniture-plats-data.js?v=c15fdb7d';
import * as walkSurface from '../public/js/walk-surface.js?v=fa5ff992';
const { landingY, restingStackYAt } = walkSurface;
import { createDroppedItemState, placeDroppedBag } from '../public/js/world-items.js?v=cb8114ef';
import { packToSharedFloor } from '../public/js/home-floor-share.js?v=771bb91a';

const root = join(import.meta.dirname, '..');
const GSJS = join(process.env.HOME || '', 'Documents/glitch-audit/glitch-GameServerJS');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const FLOOR = INTERIOR.floorY;

function room(pieces) {
  const storage = {};
  for (const [c] of pieces) storage[c] = (storage[c] || 0) + 1;
  const st = createHomeDecorState({ storage });
  for (const [c, x, y, up] of pieces) {
    const res = placeFurniture(st, {}, c, y == null ? { x } : { x, y });
    assert.equal(res.ok, true, c);
    if (up) res.item.upgradeId = up;
  }
  return st;
}

describe('#1140 furniture lines carry GSJS platform_item_perm so drops land on furniture under you', () => {
  it('desk, table, shelf, chair and fireplace mantel carry item_perm -1; tall cabinet 304 keeps item_perm 0', () => {
    const st = room([
      ['furniture_desk', 300],
      ['furniture_table', 550],
      ['furniture_shelf', 800, 420],
      ['furniture_chair', 1000],
      ['furniture_fireplace', 1200],
      ['bag_furniture_cabinet', 1400, null, '304'],
    ]);
    const lines = furniturePlatforms(st, 0);
    const byCls = (cls) => {
      const piece = st.placed.find((p) => p.classTsid === cls);
      return lines.filter((l) => l.furnitureId === piece.id);
    };
    for (const cls of ['furniture_desk', 'furniture_table', 'furniture_shelf', 'furniture_chair', 'furniture_fireplace']) {
      const got = byCls(cls);
      assert.ok(got.length >= 1, cls);
      for (const l of got) assert.equal(l.item_perm, -1, `${cls} holds items (platform_item_perm -1)`);
    }
    const cab = byCls('bag_furniture_cabinet');
    assert.ok(cab.length >= 1, 'cabinet 304 has a standable top');
    for (const l of cab) assert.equal(l.item_perm, 0, 'cabinet 304 holds players only (platform_item_perm 0)');
    // Data rows keep the 5th element (item_perm).
    assert.equal(FURNITURE_PLATS.furniture_desk.base[0][4], -1);
    assert.equal(FURNITURE_PLATS.bag_furniture_cabinet.upgrades['304'][0][4], 0);
  });

  it('standing on a desk or shelf, landingSurface from pc.y - 20 hits the furniture line; standing on cabinet 304 falls to the floor', () => {
    const st = room([
      ['furniture_desk', 400],
      ['furniture_shelf', 700, 420],
      ['bag_furniture_cabinet', 1000, null, '304'],
    ]);
    const desk = st.placed[0];
    const shelf = st.placed[1];
    const floorLine = { id: 'home-floor', x1: 0, y1: FLOOR, x2: 1600, y2: FLOOR, pc_perm: -1, item_perm: -1 };
    const lines = [floorLine, ...furniturePlatforms(st, 0)];

    const deskLine = lines.find((l) => l.furnitureId === desk.id);
    const shelfLine = lines.find((l) => l.furnitureId === shelf.id);
    const cabLine = lines.find((l) => l.furnitureId === st.placed[2].id);

    // Standing on the desk: drop at (desk.x, deskTop - 20) lands on the desk line and names desk.id.
    assert.equal(Math.round(landingY(lines, desk.x, deskLine.y1 - 20)), deskLine.y1, 'landingY hits the desk line');
    assert.equal(typeof walkSurface.landingSurface, 'function', 'walk-surface exports landingSurface');
    const onDesk = walkSurface.landingSurface(lines, desk.x, deskLine.y1 - 20);
    assert.ok(onDesk, 'lands on a line');
    assert.equal(onDesk.line.furnitureId, desk.id);
    assert.equal(Math.round(onDesk.y), deskLine.y1);

    // Standing on the shelf: drop at (shelf.x, shelfTop - 20) lands on the shelf line.
    const onShelf = walkSurface.landingSurface(lines, shelf.x, shelfLine.y1 - 20);
    assert.equal(onShelf.line.furnitureId, shelf.id);
    assert.equal(Math.round(onShelf.y), shelfLine.y1);

    // Standing on the floor in front of the desk: pc.y - 20 is below the desk top, so it lands on the floor.
    const underDesk = walkSurface.landingSurface(lines, desk.x, FLOOR - 20);
    assert.equal(underDesk.line.id, 'home-floor');
    assert.equal(underDesk.y, FLOOR);

    // Standing on top of tall cabinet 304 (item_perm 0): drop falls through to the floor.
    const offCab = walkSurface.landingSurface(lines, 1000, cabLine.y1 - 20);
    assert.equal(offCab.line.id, 'home-floor');
    assert.equal(offCab.y, FLOOR);

    // A shared stack (no `on`) dropped onto the desk also draws on the desk, not the floor.
    assert.equal(Math.round(restingStackYAt(lines, desk.x, deskLine.y1, { place: 'room' })), deskLine.y1);
  });

  it('GSJS furniture_desk, furniture_table, furniture_shelf carry platform_item_perm -1', { skip: !existsSync(GSJS) && 'no glitch-GameServerJS' }, () => {
    for (const c of ['furniture_desk', 'furniture_table', 'furniture_shelf']) {
      const src = readFileSync(join(GSJS, `items/${c}.js`), 'utf8');
      const geo = src.slice(src.indexOf('function getFurnitureBaseGeo'), src.indexOf('function getFurnitureBaseGeo') + 400);
      assert.match(geo, /"platform_item_perm":-1/, c);
    }
  });
});

describe('#1140 Drop lands at your feet (pc.x, pc.y - 20) and locks to own furniture', () => {
  const game = read('public/game.js');
  const body = (name) => {
    const at = game.indexOf(`function ${name}(`);
    assert.ok(at >= 0, name);
    return game.slice(at, game.indexOf('\n}\n', at));
  };

  it('packDropPoint drops at player.x (never 72 px ahead) from player.y - 20 and reports the furniture line hit', () => {
    const src = body('packDropPoint');
    assert.doesNotMatch(src, /72/, 'no 72 px forward offset');
    assert.match(src, /const x = Math\.round\(edge\(player\.x\)\);/);
    assert.match(src, /const feet = Math\.round\(player\.y - 20\);/);
    assert.match(src, /landingSurface\(streetPlatforms, x, feet\)/);
    assert.match(src, /furnitureId/);
  });

  it('dropPackItem and dropPackBag lock drops on own furniture (`on` + `decor`) and skip sharedDrop there (takeable.js 177-200)', () => {
    const dropItem = body('dropPackItem');
    assert.match(dropItem, /const \{ x, y, on \} = packDropPoint\(classTsid\);/);
    assert.match(dropItem, /ownOn == null && features\.query\('sharedDrop'/);
    assert.match(dropItem, /ownOn != null/);

    const dropBag = body('dropPackBag');
    assert.match(dropBag, /const \{ x, y, on \} = packDropPoint\(classTsid\);/);
    assert.match(dropBag, /ownOn != null/);
  });
});

describe('#1140 bags drag onto furniture in Decorate and own house, and settle with furniture', () => {
  const homes = read('public/js/features/homes-feature.js');
  const game = read('public/game.js');

  it('decorateTarget and placeTarget accept bags (HandOfDecorator.as 1639-1654 refused only furniture)', () => {
    const deco = homes.slice(homes.indexOf('const decorateTarget = (engine) => ({'), homes.indexOf('// --- #470:'));
    const decoStart = deco.slice(deco.indexOf('  start(d) {'), deco.indexOf('  over(d, at) {'));
    assert.doesNotMatch(decoStart, /\|\|\s*st\.bag\b/, 'decorateTarget accepts bags');
    assert.match(decoStart, /st\.bag/, 'decorateTarget keeps the dragged bag key');

    const place = homes.slice(homes.indexOf('const placeTarget = (engine) => ({'), homes.indexOf('/** The home\'s drop targets'));
    const placeStart = place.slice(place.indexOf('  start(d) {'), place.indexOf('  over(d, at) {'));
    assert.doesNotMatch(placeStart, /&&\s*!st\.bag\b/, 'placeTarget accepts bags');
    assert.match(placeStart, /st\.bag/, 'placeTarget keeps the dragged bag key');

    const opts = homes.slice(homes.indexOf('function packDropOpts('), homes.indexOf('/**\n * The like stack'));
    assert.match(opts, /was\.bag/, 'packDropOpts forwards the dragged bag key');
  });

  it('Storage Display Boxes still refuse bags (bag_furniture_sdb.js 631)', () => {
    const box = { id: 1, classTsid: 'bag_furniture_sdb' };
    assert.equal(displayRefusal(box, 'bag_generic_blue', { bag: true }).reason, 'bad_item');
    assert.equal(displayRefusal(box, 'bag_generic_blue').reason, 'bad_item');
    assert.equal(displayRefusal(box, 'bag_toolbox_red').reason, 'bad_item');
  });

  it('dropPackStackAt routes dragged bags through dropPackBagAt and packToSharedFloor forwards bag key', () => {
    const at = game.slice(game.indexOf('  dropPackStackAt('), game.indexOf('  takeDroppedStack('));
    assert.match(at, /bag = ''/);
    assert.match(at, /if \(bag\) return dropPackBagAt\(/);

    let sent = null;
    const host = {
      query(hook, a) {
        if (hook === 'sharedDropFits') return true;
        if (hook === 'sharedDrop') { sent = a; return true; }
        return null;
      },
    };
    assert.equal(packToSharedFloor(host, {}, { classTsid: 'bag_generic_blue', count: 1, x: 500, y: FLOOR, floor: true, bag: 'b2' }), true);
    assert.equal(sent?.bag, 'b2');
  });

  it('placeDroppedBag keeps `on` and `decor`, and settleStacks moves/drops bags with contents along with their desk', () => {
    const st = room([['furniture_desk', 400]]);
    const desk = st.placed[0];
    const deskTop = desk.y - surfaceHeight('furniture_desk');
    const world = createDroppedItemState();
    const res = placeDroppedBag(world, 'RH_HOME_INT', 'bag_generic_blue', [{ cls: 'apple', count: 3 }], { x: 400, y: deskTop }, { now: 1, name: 'Lunch', on: desk.id, decor: true });
    assert.equal(res.ok, true);
    const row = world.streets.RH_HOME_INT[0];
    assert.equal(row.on, desk.id);
    assert.equal(row.decor, true);
    assert.equal(row.contents.length, 1);

    // Move the desk right by 200 px: settleStacks clamps the bag onto the moved desk.
    moveFurniture(st, desk.id, { x: 600, y: desk.y });
    assert.equal(settleStacks(st, world.streets.RH_HOME_INT, 0), 1);
    assert.equal(row.on, desk.id);
    assert.ok(row.x >= 600 - 100 && row.x <= 600 + 100, `moved with desk (x ${row.x})`);

    // Pick up the desk: the bag with its contents falls to the floor.
    pickUpFurniture(st, desk.id);
    assert.equal(settleStacks(st, world.streets.RH_HOME_INT, 0), 1);
    assert.equal(row.on, undefined);
    assert.equal(row.y, FLOOR);
    assert.equal(row.contents[0].count, 3, 'contents preserved');
  });
});
