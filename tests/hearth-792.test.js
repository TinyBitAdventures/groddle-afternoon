/**
 * Report #792: things could only be set on a Fireplace's mantel, not its hearth. Every Fireplace style in
 * Glitch had a second item plat at the firebox floor (items/furniture_fireplace.js 387: y -5; the Solid
 * Stone Fireplace, upgrade 413 in items/catalog_furniture.js, at y 5), platform_item_perm -1 so things
 * rest on it, platform_pc_perm 0 so players walk through it. The remake kept one surface per piece
 * (tools/furniture-upgrades/build.mjs surfaceFrom took the highest plat), so a stack let go over the
 * hearth fell past it to the floor. Now each piece carries every plat things are set on (itemLines) and
 * a stack lands on the line under the pointer (home-decor.js stackSurfaceAt, restLines).
 * Run: node --test tests/hearth-792.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { surfaceFrom, surfaceTop } from '../tools/furniture-upgrades/build.mjs';
import { FURNITURE_CATALOG } from '../public/js/homes-catalog.js?v=021ff424';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=2441a970';
import { FURNITURE_PLATS } from '../public/js/furniture-plats-data.js?v=c15fdb7d';
import {
  INTERIOR, createHomeDecorState, extraSurfaceLines, placeFurniture, restLines, settleStacks, stackSurfaceAt, surfaceHeight,
} from '../public/js/home-decor.js?v=62398894';

const GSJS = join(process.env.HOME || '', 'Documents/glitch-audit/glitch-GameServerJS');
const FLOOR = INTERIOR.floorY;

/** A room with one Fireplace at x 600 (plain, or in style `id`). */
function fireplace(id = '') {
  const st = createHomeDecorState({ storage: { furniture_fireplace: 1 } });
  const got = placeFurniture(st, {}, 'furniture_fireplace', { x: 600 });
  assert.equal(got.ok, true);
  if (id) got.item.upgradeId = id;
  return { st, piece: got.item };
}

describe('#792 a Fireplace holds things on its hearth as well as its mantel', () => {
  it('surfaceFrom keeps every plat things are set on: the Solid Stone mantel and hearth', () => {
    const plats = { 0: { start: { y: -105, x: -65 }, end: { y: -106, x: 59 } }, 1: { start: { y: 5, x: -16 }, end: { y: 5, x: 9 } } };
    const r = surfaceFrom(plats);
    assert.ok(Array.isArray(r) && r.length === 2, `surfaceFrom returned ${JSON.stringify(r)}`);
    assert.deepEqual(r, [{ x1: -65, x2: 59, y: 106 }, { x1: -16, x2: 9, y: -5 }]);
    assert.equal(surfaceTop(plats), 106, 'the top surface is unchanged');
    // A plat that holds no items (platform_item_perm 0, a cabinet style's top) is no line to set things on.
    assert.equal(surfaceFrom({ 0: { platform_item_perm: 0, start: { y: -10, x: -5 }, end: { y: -10, x: 5 } } }), null);
  });

  it('the generated data carries the source lines: plain y -5 (furniture_fireplace.js 387), Solid Stone y 5', { skip: !existsSync(GSJS) && 'needs glitch-GameServerJS' }, () => {
    assert.deepEqual(FURNITURE_CATALOG.furniture_fireplace.itemLines, [[-66, 64, 97], [-12, 13, 5]]);
    assert.equal(FURNITURE_CATALOG.furniture_fireplace.platY, 97);
    const ups = FURNITURE_UPGRADES.furniture_fireplace.upgrades;
    // art.json cx 1: x less the art's centre offset.
    assert.deepEqual(ups['413'].itemLines, [[-66, 58, 106], [-17, 8, -5]]);
    // Rustic, Stove, Modern, Hell and Camp keep their hearths; the Fire Pit and the Oven both lines.
    for (const id of ['269', '713', '714', '716', '717', '719', '720']) assert.equal(ups[id].itemLines?.length, 2, id);
    // One-line styles (Firebog, Uralia, Foresty: a hearth only) rest things on platY alone, as before.
    for (const id of ['395', '715', '721']) assert.equal(ups[id].itemLines, undefined, id);
  });

  it('a stack let go over the firebox lands on the hearth, over the mantel on the mantel, beside it on the ledge (#1095)', () => {
    const { st, piece } = fireplace();
    const mantel = piece.y - surfaceHeight('furniture_fireplace');
    // Plain hearth: plat 5 over a stage bottom 24 px under the art (foot -24) is 29 up the art.
    assert.deepEqual(extraSurfaceLines('furniture_fireplace'), [{ h: 29, x1: -12, x2: 13 }]);
    const hearth = piece.y - 29;
    assert.deepEqual(stackSurfaceAt(st, 600, FLOOR - 60), { x: 600, y: hearth, on: piece.id }, 'in the firebox');
    assert.deepEqual(stackSurfaceAt(st, 600, mantel - 10), { x: 600, y: mantel, on: piece.id }, 'over the mantel');
    // #1095: past the firebox, the drawn stone ledge (11 up the art, hearth-ledges-data.js); past the ledge, the floor.
    assert.deepEqual(stackSurfaceAt(st, 600 + 50, FLOOR - 60), { x: 650, y: piece.y - 11, on: piece.id }, 'past the hearth, on the ledge');
    assert.deepEqual(stackSurfaceAt(st, 600 + 90, FLOOR - 60), { x: 690, y: FLOOR, on: null }, 'past the ledge');
  });

  it('the Solid Stone Fireplace (413) and a piece facing left use their own hearth ends', () => {
    const { st, piece } = fireplace('413');
    const [top, hearth] = restLines(piece);
    assert.equal(top.top, piece.y - surfaceHeight('furniture_fireplace', '413'));
    // Plat y 5 under the stage bottom, foot -25: 20 up the art, x -17 .. 8, taking things across the drawn
    // firebox opening, x -30 .. 26 (FIREBOX_OPENING, tests/fire-firebox-window.test.js).
    assert.deepEqual(hearth, { top: piece.y - 20, left: 570, right: 626 });
    assert.equal(stackSurfaceAt(st, 571, FLOOR - 50).y, piece.y - 20);
    piece.facingRight = false;
    assert.deepEqual(restLines(piece)[1], { top: piece.y - 20, left: 574, right: 630 });
    assert.equal(stackSurfaceAt(st, 571, FLOOR - 50).y, piece.y - 15, 'mirrored: x 571 is past the hearth, on the ledge (#1095)');
    assert.equal(stackSurfaceAt(st, 629, FLOOR - 50).y, piece.y - 20);
  });

  it('a stack on the hearth stays on the hearth when the room settles (not lifted to the mantel)', () => {
    const { st, piece } = fireplace();
    const rows = [{ id: 'a', classTsid: 'apple', count: 1, x: 600, y: piece.y - 29, on: piece.id }];
    assert.equal(settleStacks(st, rows, 0), 0);
    piece.x = 700;
    assert.equal(settleStacks(st, rows, 0), 1);
    assert.deepEqual({ x: rows[0].x, y: rows[0].y, on: rows[0].on }, { x: 700 - 27, y: piece.y - 29, on: piece.id });
  });

  it('the hearth stays a line players walk through (#772): only the mantel is stood on', () => {
    assert.deepEqual(FURNITURE_PLATS.furniture_fireplace.base.length, 1);
    for (const [id, lines] of Object.entries(FURNITURE_PLATS.furniture_fireplace.upgrades || {})) {
      for (const [, y1, , y2] of lines) assert.ok(Math.min(y1, y2) < -40, `${id}: a low line ${y1} is stood on`);
    }
  });
});
