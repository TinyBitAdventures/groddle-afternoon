/**
 * The look of the homes opened 2026-12-21 (Amerran, Oulanka and Coci Villas; Vuos Bosca Treehouses), as a visual pass
 * left them: every porch vine of Vuos Bosca hangs in the open (1105's first hung inside the cave wall), the ledges its
 * walk lines run along are drawn, its way back stands outside the cave; and each Bottletree building's board carries its
 * name, whole on the trunk and clear of the door.
 * Run: node --test tests/new-homes-look-w34.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BOG_APARTMENT_BUILDINGS, bogBoardWords } from '../public/js/bog-apartments.js?v=6451e660';
import { TREEHOUSE_QUARTERS } from '../public/js/treehouse.js?v=2073ab2a';
import { floorYAt } from '../public/js/treehouse-quarter.js?v=88d306ba';

const street = (tsid) => JSON.parse(readFileSync(join(import.meta.dirname, '../public/assets/streets', `${tsid}.json`), 'utf8'));
const VB = TREEHOUSE_QUARTERS.find((q) => q.id === 'VB');
const block = street('GTRVB1100BLOCK1');
/** The cave wall's right edge over the forest floor, and its mouth (the rock of the street's near layer). */
const CAVE_WALL = -1600;

describe('Vuos Bosca Treehouses', () => {
  it('both ends of every porch hang their vine in the open, on the floor, whichever way the house faces', () => {
    assert.equal(block.treehouses.lots.length, 7);
    for (const l of block.treehouses.lots) {
      for (const side of ['left', 'right']) {
        const v = l.vines[side];
        assert.ok(v.x > CAVE_WALL && v.x < block.bounds.r - 60, `${l.lot} ${side}: ${v.x}`);
        assert.ok(Math.abs(floorYAt(block.platforms, v.x) - v.bottom) < 2, `${l.lot} ${side} reaches the floor`);
      }
    }
  });

  it('porches stand apart: you never walk off one onto the next', () => {
    const ends = block.treehouses.lots.map(({ lot }) => {
      const line = block.platforms.filter((p) => p.id.startsWith(`plat_treehouse_${lot}_`));
      return [Math.min(...line.map((p) => p.x1)), Math.max(...line.map((p) => p.x2))];
    });
    for (let i = 1; i < ends.length; i += 1) assert.ok(ends[i][0] - ends[i - 1][1] >= 50, `${i}: ${ends[i - 1][1]} to ${ends[i][0]}`);
  });

  it('the rock ledge along the right end is drawn under its walk line', () => {
    const ledges = block.layers.find((l) => (l.id || l.name) === 'middleground').decos.filter((d) => /^heights_platform_/.test(d.sprite));
    for (let x = 1500; x <= 2480; x += 40) {
      const y = floorYAt(block.platforms, x);
      assert.ok(ledges.some((d) => Math.abs(d.x - x) <= d.w / 2 && y <= d.y && y >= d.y - d.h - 20), `a ledge under ${x}`);
    }
    for (const [sprite, x] of VB.keepDecos) assert.ok(street(VB.parent).layers.some((l) => l.decos.some((d) => d.sprite === sprite && d.x === x)), `${sprite} ${x} is Vuos Bosca's`);
  });

  it('the way back stands outside the cave, and coming from Vuos Bosca lands beside it', () => {
    assert.ok(block.signposts[0].x > -1775);
    const arm = street(VB.parent).signposts.flatMap((s) => s.connects).find((c) => c.tsid === 'LTRVB1100BLOCK1');
    assert.ok(Math.abs(arm.arrive.x + block.bounds.l - block.signposts[0].x) <= 120);
  });
});

describe('the Bottletree buildings', () => {
  it("each board says its building's name, on every street with one and nowhere else", () => {
    assert.deepEqual(BOG_APARTMENT_BUILDINGS.map((b) => bogBoardWords(b.parent).text), ['Froughtful\nVilla', 'Amerran\nVilla', 'Oulanka\nVilla', 'Coci\nVilla']);
    assert.equal(bogBoardWords(`L${BOG_APARTMENT_BUILDINGS[2].parent.slice(1)}`).text, 'Oulanka\nVilla');
    assert.equal(bogBoardWords('GQF0300000001'), null);
    assert.equal(bogBoardWords(''), null);
  });

  it('the words sit inside the board, and the board is clear of the door', () => {
    for (const b of BOG_APARTMENT_BUILDINGS) {
      const { sign: s, door: d } = b.entry;
      const w = bogBoardWords(b.parent);
      assert.ok(w.x - w.w / 2 > s.x - s.w / 2 && w.x + w.w / 2 < s.x + s.w / 2 && w.y - w.h / 2 > s.y - s.h && w.y + w.h / 2 < s.y, b.name);
      assert.ok(s.y <= d.y - d.h || Math.abs(s.x - d.x) >= (s.w + d.w) / 2, `${b.name}: over the door or beside it`);
    }
  });

  it('no barnacle grows on a door', async () => {
    const { BARNACLE_WALL_SPOTS } = await import('../public/js/barnacle-wall-spots-data.js?v=96bf0cd3');
    for (const b of BOG_APARTMENT_BUILDINGS) {
      const { l, t } = street(b.parent).bounds;
      const d = b.entry.door;
      for (const [x, y] of BARNACLE_WALL_SPOTS[b.parent] || []) assert.ok(Math.abs(x + l - d.x) > d.w / 2 || y + t < d.y - d.h || y + t > d.y, `${b.name}: ${x}, ${y}`);
    }
  });
});
