/**
 * #1161 (Austin 2026-12-10: "Give every cabinet style a top"): things set on a treehouse, Quarter lot or
 * apartment cabinet fell to the floor. Only the house Cabinet (bag_furniture_cabinet) had a top (its
 * `surface`, build-homes.mjs); the 14 cabinets of the 2011 houses (items/bag_cabinet_*.js,
 * js/old-house-storage.js) had none. In Glitch no cabinet held things: every top is ours
 * (inventions cabinet-tops).
 *
 * - Every bag_cabinet_* has a top inside its art box, read off its own art (art.top, the art's top edge
 *   across its width: a crowned cabinet's top is its cornice, not the crown), not the house Cabinet's 182.
 * - Drag and drop (homes-feature stackSpotAt: home-decor.js stackSurfaceAt) over one rests the stack on
 *   that top, in a treehouse and in an apartment, and keeps it on the cabinet.
 * - The Drop key over one (game.js packDropPoint, home-decor.js dropSurfaceAt through the homes feature)
 *   lands on that top, the same top; a line higher than the top keeps the stack, and away from the
 *   cabinet or down on the floor it lands as before.
 * - A stack saved over one settles onto it when the room loads (homes-feature settleStacksOntoFloor).
 * Run: node --test tests/cabinet-tops-1161.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { INTERIOR, createHomeDecorState, dropSurfaceAt, placeFurniture, stackSurfaceAt, surfaceHeight } from '../public/js/home-decor.js?v=9b3eadb7';
import { OLD_CABINETS, OLD_STORAGE_DECOR } from '../public/js/old-house-storage.js?v=756fec96';
import { TREEHOUSE, treehouseDecorSeed } from '../public/js/treehouse.js?v=28f43ad4';
import { APARTMENT, apartmentDecorSeed } from '../public/js/apartment.js?v=163ae23a';
import { settleStacksOntoFloor } from '../public/js/features/homes-feature.js?v=f7c84c2a';

const ROOT = join(import.meta.dirname, '..');
const CABINETS = Object.keys(OLD_CABINETS);

/** A room as homes-feature treehouseDecor / apartmentDecor makes it, with one cabinet placed at x 700. */
function roomWith(kind, cls) {
  const st = createHomeDecorState(kind === 'treehouse' ? treehouseDecorSeed() : apartmentDecorSeed());
  st.wallSegments = kind === 'treehouse' ? TREEHOUSE.wallSegments : APARTMENT.wallSegments;
  st.layout = 'house';
  st.storage = { ...(st.storage || {}), [cls]: 1 };
  // Alone in the room, so nothing of the seed's stands over or under it.
  st.placed = [];
  const res = placeFurniture(st, {}, cls, { x: 700 });
  assert.equal(res.ok, true, `${cls} placed in the ${kind}: ${res.msg || ''}`);
  return { st, piece: res.item };
}

describe('#1161 every cabinet style has a top', () => {
  it('the 14 cabinets each have a top inside their art box, read off their own art', () => {
    assert.equal(CABINETS.length, 14);
    const heights = new Set();
    for (const cls of CABINETS) {
      const def = OLD_STORAGE_DECOR[cls];
      const h = surfaceHeight(cls);
      assert.ok(h > 0, `${cls}: a top`);
      assert.ok(Number.isInteger(def.art.top) && def.art.top >= 0 && def.art.top < def.art.h / 4, `${cls}: art.top ${def.art.top} near the art's top edge`);
      assert.ok(h <= def.art.h - def.art.top && h >= def.art.h - def.art.top - 4, `${cls}: rests ${h} just under its top edge (${def.art.h - def.art.top} over the art's bottom)`);
      heights.add(h);
    }
    assert.ok(heights.size >= 8, 'each style its own height, not one number');
    assert.ok(surfaceHeight('bag_cabinet_barrel') < 70, 'the Barrel is a short one');
    // A crowned cabinet's top is its cornice, under the crown at its middle.
    for (const cls of ['bag_cabinet_nice_3_4', 'bag_cabinet_nice_4_4', 'bag_cabinet_fancy_4_4']) assert.ok(OLD_STORAGE_DECOR[cls].art.top >= 12, `${cls}: the cornice, not the crown`);
  });

  for (const kind of ['treehouse', 'apartment']) {
    it(`in ${kind === "apartment" ? "an" : "a"} ${kind}: drag and drop and the Drop key over each cabinet rest the stack on its top`, () => {
      for (const cls of CABINETS) {
        const { st, piece } = roomWith(kind, cls);
        const top = piece.y - surfaceHeight(cls);
        // Drag and drop: let go over it (homes-feature stackSpotAt -> stackSurfaceAt).
        const drag = stackSurfaceAt(st, piece.x, top - 60);
        assert.deepEqual(drag, { x: piece.x, y: top, on: piece.id }, `${kind} ${cls}: let go over it, on its top`);
        // The Drop key mid-air over it: the floor is the only line under the feet.
        const drop = dropSurfaceAt(st, piece.x, top - 30, INTERIOR.floorY);
        assert.deepEqual(drop, { y: top, on: piece.id }, `${kind} ${cls}: dropped over it, on its top`);
        // Away from it, or standing on the floor in front of it: as before.
        assert.equal(dropSurfaceAt(st, piece.x + 400, top - 30, INTERIOR.floorY), null, `${kind} ${cls}: away from it`);
        assert.equal(dropSurfaceAt(st, piece.x, INTERIOR.floorY - 20, INTERIOR.floorY), null, `${kind} ${cls}: from the floor`);
        // A line over its top keeps the stack.
        assert.equal(dropSurfaceAt(st, piece.x, top - 30, top - 10), null, `${kind} ${cls}: a higher line wins`);
        // Saved over it, the room loads: on its top.
        const rows = [{ id: 1, classTsid: 'apple', x: piece.x, y: top - 40 }];
        settleStacksOntoFloor(rows, [{ id: 'floor', x1: -2000, y1: INTERIOR.floorY, x2: 4000, y2: INTERIOR.floorY, pc_perm: -1, item_perm: -1 }], st, 0);
        assert.equal(rows[0].y, top, `${kind} ${cls}: settles onto its top`);
        assert.equal(rows[0].on, piece.id);
      }
    });
  }

  it('the Drop key asks the homes feature for a top in your own room', () => {
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    const fn = game.slice(game.indexOf('function packDropPoint('), game.indexOf('function ownHomeRoom('));
    assert.match(fn, /ownHomeRoom\(\) \? features\.query\('homeDropSurface', x, feet, hit \? hit\.y : null, engine\)/);
    assert.match(fn, /if \(top\) return \{ x, y: top\.y, on: top\.on \};/);
    const homes = readFileSync(join(ROOT, 'public/js/features/homes-feature.js'), 'utf8');
    // #1988: a Bog apartment's floors are its own rooms' (y0 off the room, its style passed on).
    assert.match(homes, /homeDropSurface\(x, y, lineY, engine\) \{\n\s+if \(!decor\) return null;[\s\S]{0,300}dropSurfaceAt\(decor, Number\(x\) - roomX0\(\), Number\(y\) - y0, ly, bogStyle \? \{ bogStyle \} : null\);/);
  });

  it('the tops are registered as ours (inventions cabinet-tops)', () => {
    const reg = JSON.parse(readFileSync(join(ROOT, 'tools/inventions/inventions.json'), 'utf8'));
    const entry = reg.entries.find((e) => e.id === 'cabinet-tops');
    assert.ok(entry, 'cabinet-tops is in the register');
    assert.match(entry.why, /bag_furniture_cabinet/);
    assert.match(entry.why, /bag_cabinet_/);
  });
});
