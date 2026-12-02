/**
 * Every piece that stands on the bookshelf line has a measured foot (global chat 2026-11-30: "Does
 * your OK cabinet look like it is floating?"). The original stood a piece by its SWF stage's bottom
 * centre on its plat; the remake draws the trimmed art, so js/home-decor.js restY takes art.foot (how
 * far the art's bottom sits above that point) off the plat line. A piece with no foot stood its art's
 * bottom on the line whatever its SWF said: the 2011 cabinets the Homesteader grant brings
 * (bag_cabinet_*, tools/old-house-storage/build.mjs) had none. Their feet are now measured from their
 * SWFs (tools/old-house-storage/feet.py, the way tools/furniture-upgrades/render.py --base measures
 * the 2012 pieces) and kept in tools/old-house-storage/feet.json; they measure 0 to 6 (drawn for the
 * 2011 houses, their art's bottom was their point), so the cabinets stand by the 2012 Cabinet's foot
 * (Austin 2026-11-30) and the trophy cases by their own.
 * Run: node --test tests/bookshelf-feet.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FURNITURE_CATALOG } from '../public/js/homes-catalog.js?v=ecb4b58a';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=c9dd8e06';
import { OLD_STORAGE_DECOR } from '../public/js/old-house-storage.js?v=b7d9491e';
import { OLD_CABINETS, OLD_TROPHY_CASES } from '../public/js/old-house-storage-data.js?v=93264939';
import { furnitureDef, pieceArt, platLineY, restY } from '../public/js/home-decor.js?v=a12cf7a0';

const root = join(import.meta.dirname, '..');
const bookshelfClasses = () => [...new Set([...Object.keys(FURNITURE_CATALOG), ...Object.keys(OLD_STORAGE_DECOR)])]
  .filter((cls) => (furnitureDef(cls)?.placementSet || []).includes('bookshelf'));

describe('the bookshelf line: every piece on it has a measured foot', () => {
  it('each plain piece and each of its styles carries art.foot', () => {
    const classes = bookshelfClasses();
    assert.ok(classes.length > 14, `only ${classes.length} bookshelf pieces`);
    const missing = [];
    for (const cls of classes) {
      if (!Number.isFinite(Number(pieceArt(cls)?.foot))) missing.push(cls);
      for (const id of Object.keys(FURNITURE_UPGRADES[cls]?.upgrades || {})) {
        if (!Number.isFinite(Number(pieceArt(cls, id)?.foot))) missing.push(`${cls}/${id}`);
      }
    }
    assert.deepEqual(missing, [], `no measured foot: ${missing.join(', ')}`);
  });

  it('the 14 old cabinets are on it, and each stands its foot under the line', () => {
    const classes = bookshelfClasses();
    for (const cls of Object.keys(OLD_CABINETS)) {
      assert.ok(classes.includes(cls), cls);
      assert.equal(restY(cls, 'bookshelf'), platLineY('bookshelf') - OLD_CABINETS[cls].art.foot, cls);
    }
  });

  it('the old cabinets and trophy cases take their feet from feet.json, measured from their SWFs', () => {
    const feet = JSON.parse(readFileSync(join(root, 'tools/old-house-storage/feet.json'), 'utf8'));
    for (const [cls, row] of Object.entries({ ...OLD_CABINETS, ...OLD_TROPHY_CASES })) {
      // A cabinet keeps its own SWF's as swfFoot and stands by the 2012 Cabinet's (next test).
      assert.equal(cls in OLD_CABINETS ? row.art.swfFoot : row.art.foot, feet[cls]?.foot, cls);
      assert.match(feet[cls].swf, new RegExp(`glitch-items/furniture/${cls}/${cls}\\.swf$`), cls);
      assert.ok(Math.abs(feet[cls].w - row.art.w) <= 3 && Math.abs(feet[cls].h - row.art.h) <= 3, `${cls}: SWF ${feet[cls].w}x${feet[cls].h}, art ${row.art.w}x${row.art.h}`);
    }
  });

  it("the old cabinets stand by the 2012 Cabinet's foot (ours, Austin 2026-11-30)", () => {
    const foot = FURNITURE_CATALOG.bag_furniture_cabinet.art.foot;
    assert.ok(foot < 0, `the 2012 Cabinet's foot ${foot}`);
    for (const [cls, row] of Object.entries(OLD_CABINETS)) assert.equal(row.art.foot, foot, cls);
  });

  it('feet.json matches the SWFs beside the game', { skip: !existsSync(join(root, '..', 'glitch-items/furniture/bag_cabinet_ok_3_3')) && 'needs tinyspeck glitch-items beside the game' }, async () => {
    const { createHash } = await import('node:crypto');
    const feet = JSON.parse(readFileSync(join(root, 'tools/old-house-storage/feet.json'), 'utf8'));
    for (const [cls, row] of Object.entries(feet)) {
      const swf = join(root, '..', 'glitch-items/furniture', cls, `${cls}.swf`);
      assert.equal(createHash('sha256').update(readFileSync(swf)).digest('hex').slice(0, 16), row.sha, cls);
    }
  });
});
