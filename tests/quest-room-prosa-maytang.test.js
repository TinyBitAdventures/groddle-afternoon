/**
 * Pintura Prosa (quest-rooms/pintura-prosa-room-art.js): measured from a player's whole-street picture, 3000 x 1000, in
 * maytang.swf's own pieces, as Glitch built it. The pads you stand on are the pictured ones, tilt and all.
 * Run: node --test tests/quest-room-prosa-maytang.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import * as club from '../public/js/quest-rooms/clubhouse.js?v=b22e2d67';
import { LAYOUT } from '../public/js/quest-rooms/pintura-prosa-room-art.js?v=2dc5a726';

const decos = LAYOUT.layers.flatMap((l) => l.decos);

describe('Pintura Prosa from the picture', () => {
  it('is the pictured size and all maytang but the stars', () => {
    assert.deepEqual([club.PROSA_W, club.PROSA_H], [3000, 1000]);
    for (const d of decos) assert.match(d[0], /_maytang$|^stars_2$/);
  });

  it('has a pictured pad under every walk line, tilted with it', () => {
    const pads = decos.filter((d) => d[0].startsWith('waterlilies_leaves_') && d[2] > 850);
    assert.equal(pads.length, club.PADS.length);
    for (const p of club.PADS) {
      const pad = pads.find((d) => Math.abs(d[1] - p.x) <= 6);
      assert.ok(pad, `${p.id} at ${p.x}`);
      const top = pad[2] - pad[4];
      assert.ok(Math.min(p.y1, p.y2) >= top - 12 && Math.max(p.y1, p.y2) <= top + pad[4] / 3, `${p.id} walk line on its leaf`);
      assert.ok(p.half <= pad[3] / 2, `${p.id} no wider than its leaf`);
    }
  });

  it('keeps the curled wood archway, its nearest trunks before you', () => {
    assert.equal(decos.filter((d) => d[0] === 'dead_tree_harp_maytang').length, 1);
    const front = LAYOUT.layers.filter((l) => l.front).flatMap((l) => l.decos.map((d) => d[0]));
    for (const n of ['dead_tree_harp_maytang', 'tree_coniferous_08_maytang', 'tree_coniferous_12_maytang']) assert.ok(front.includes(n), n);
    // Nothing before players but what stands before the walk line.
    for (const l of LAYOUT.layers.filter((q) => q.front)) for (const d of l.decos) assert.ok(d[2] > club.PROSA_FLOOR, d[0]);
  });
});
