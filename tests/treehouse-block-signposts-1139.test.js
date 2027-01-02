/**
 * #1139 (Austin 2026-12-10: "Keep the row, add the missing posts"): Doon Way Treehouses'
 * blocks sit in a row (1100 -> 1200 -> 1300). Before this fix, treehouseBlockSignposts only
 * placed a right-end signpost when there was a next block, so the 1300 block had no right-end
 * signpost at all, and the 1100 and 1200 blocks' right-end signposts had no exit back to
 * Doon Way. Now every block in a multi-block treehouse quarter has signposts at both ends,
 * every signpost leads back to the parent street, and every adjacent block pair links both
 * ways. Single-block treehouse quarters (Pasha's Place, Fairgower Lane, Tii Street, Vuos Bosca)
 * have the way back at both ends too (Austin 2026-12-22).
 *
 * Run: node --test tests/treehouse-block-signposts-1139.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TREEHOUSE_QUARTERS } from '../public/js/treehouse.js?v=9294dde3';
import { floorYAt, treehouseBlockSignposts } from '../public/js/treehouse-quarter.js?v=08ba91d0';

const root = join(import.meta.dirname, '..');
const street = (t) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${t.replace(/^L/, 'G')}.json`), 'utf8'));
const gTsid = (t) => `G${String(t || '').slice(1)}`;
const landing = (s, arrive) => ({ x: arrive.x + s.bounds.l, y: arrive.y + s.bounds.t });

describe('#1139: treehouse row signposts at both ends of every multi-block quarter', () => {
  for (const q of TREEHOUSE_QUARTERS.filter((x) => x.blocks.length > 1)) {
    const parent = street(q.parent);
    const parentSign = parent.signposts.find((p) => p.id === 'signpost_treehouses');

    for (let i = 0; i < q.blocks.length; i += 1) {
      const b = q.blocks[i];
      const before = i > 0 ? q.blocks[i - 1] : null;
      const after = i < q.blocks.length - 1 ? q.blocks[i + 1] : null;
      const s = street(b.tsid);
      // I1649: the tall block has one signpost, as Glitch's picture of it shows (tests/treehouse-tall-i1649.test.js).
      if (b.layout === 'tall') continue;

      // Tii Street's lots stand 767 px apart (WIDE_SLOTS), so its right sign stands 110 px from the end; Vuos Bosca's stands 75 px from its right end (5000 px wide).
      const edge = q.id === 'DW' ? 200 : q.id === 'VB' ? 70 : 100;
      // The right post stands far enough in for its board (145 px), so nearer the last lot where the street ends soon after it.
      const doorGap = { DW: 400, TS: 360, VB: 280 }[q.id] || 300;
      const vineGap = { DW: 150, TS: 150, VB: 40 }[q.id] || 70;
      it(`${s.label}: has signposts at both ends, each with an exit to ${q.parentLabel}`, () => {
        const left = s.signposts.find((sp) => sp.x < 0);
        const right = s.signposts.find((sp) => sp.x > 0);
        assert.ok(left, `${b.tsid}: missing left-end signpost`);
        assert.ok(right, `${b.tsid}: missing right-end signpost`);
        assert.equal(left.id, 'signpost_treehouses_exit');
        assert.equal(right.id, 'signpost_treehouses_next');
        assert.equal(s.stats.signpostCount, s.signposts.length);

        for (const sp of [left, right]) {
          const exit = sp.connects.find((c) => gTsid(c.tsid) === q.parent);
          assert.ok(exit, `${sp.id} on ${b.tsid} has no arm back to ${q.parentLabel}`);
          assert.equal(exit.label, q.parentLabel);
          const at = landing(parent, exit.arrive);
          assert.equal(at.x, parentSign.x + 90, `${sp.id} lands beside ${q.parentLabel}'s quarter signpost`);
          assert.ok(Math.abs(floorYAt(parent.platforms, at.x) - at.y) <= 20, `${sp.id} lands on ${q.parentLabel}'s floor`);
          assert.equal(sp.y, floorYAt(s.platforms, sp.x), `${sp.id} stands on the floor`);
          assert.ok(sp.x > s.bounds.l + 200 && sp.x < s.bounds.r - edge, `${sp.id} inside street bounds`);
          for (const lot of s.treehouses.lots) {
            assert.ok(Math.abs(lot.door.x - sp.x) > doorGap, `${sp.id} clear of lot ${lot.lot} door`);
            if (lot.vines) {
              for (const v of Object.values(lot.vines)) {
                assert.ok(Math.abs(v.x - sp.x) > vineGap, `${sp.id} clear of lot ${lot.lot} vine`);
              }
            }
          }
        }
      });

      it(`${s.label}: both signs list every other block, and its neighbours land by their facing signs`, () => {
        const left = s.signposts.find((sp) => sp.id === 'signpost_treehouses_exit');
        const right = s.signposts.find((sp) => sp.id === 'signpost_treehouses_next');
        assert.ok(left && right, `${b.tsid}: needs both end signposts`);

        // Austin 2027-01-01: each is the quarter's board, every other block and the way out last.
        const want = [...q.blocks.filter((o) => o !== b).map((o) => o.tsid), q.parent];
        for (const sp of [left, right]) {
          assert.deepEqual(sp.connects.map((c) => gTsid(c.tsid)), want, `${b.tsid} ${sp.id}`);
          assert.deepEqual(sp.quarter, parentSign.quarter, 'the same board as on the parent street');
          assert.ok(sp.x + 145 <= s.bounds.r, 'its board inside the street');
        }

        if (before) {
          const prev = street(before.tsid);
          const prevRight = prev.signposts.find((sp) => sp.id === 'signpost_treehouses_next');
          assert.ok(prevRight, `${before.tsid}: missing right signpost for return landing`);
          const backArm = left.connects.find((c) => gTsid(c.tsid) === before.tsid);
          const at = landing(prev, backArm.arrive);
          assert.equal(at.x, prevRight.x - 110);
          assert.ok(Math.abs(floorYAt(prev.platforms, at.x) - at.y) <= 20);
        }
        if (after) {
          const next = street(after.tsid);
          const nextLeft = next.signposts.find((sp) => sp.id === 'signpost_treehouses_exit');
          assert.ok(nextLeft, `${after.tsid}: missing left signpost for forward landing`);
          const fwdArm = right.connects.find((c) => gTsid(c.tsid) === after.tsid);
          const at = landing(next, fwdArm.arrive);
          assert.ok(after.layout === 'tall' ? Math.abs(at.x - nextLeft.x) < 110 : at.x === nextLeft.x + 110, `${after.tsid}: lands by its signpost`);
          assert.ok(Math.abs(floorYAt(next.platforms, at.x) - at.y) <= 20);
        }
      });
    }
  }

  it('a one-block quarter has a signpost at each end too, both back to its street, the right one clear of its last lot (Austin 2026-12-22)', () => {
    const singles = TREEHOUSE_QUARTERS.filter((x) => x.blocks.length === 1);
    assert.equal(singles.length, 1);
    for (const q of singles) {
      const s = street(q.blocks[0].tsid);
      assert.deepEqual(s.signposts.map((p) => p.id), ['signpost_treehouses_exit', 'signpost_treehouses_next'], s.label);
      assert.equal(s.stats.signpostCount, 2);
      const parent = street(q.parent);
      const parentSign = parent.signposts.find((p) => p.id === 'signpost_treehouses');
      for (const p of s.signposts) {
        assert.deepEqual(p.connects.map((c) => gTsid(c.tsid)), [q.parent], `${s.label} ${p.id}`);
        assert.equal(landing(parent, p.connects[0].arrive).x, parentSign.x + 90);
        assert.equal(p.y, floorYAt(s.platforms, p.x), `${s.label} ${p.id} stands on the floor`);
      }
      const right = s.signposts[1];
      const last = s.treehouses.lots.at(-1);
      assert.ok(right.x + 75 <= s.bounds.r && right.x > s.bounds.r - 200, `${s.label}: at the right end, its arms inside the street`);
      assert.ok(right.x - last.door.x > 300, `${s.label}: clear of the last door`);
      const porches = s.treehouses.lots.map(({ lot }) => s.platforms.filter((p) => p.id.startsWith(`plat_treehouse_${lot}_`))).filter((line) => line.length);
      for (let i = 1; i < porches.length; i += 1) assert.ok(Math.min(...porches[i].map((p) => p.x1)) - Math.max(...porches[i - 1].map((p) => p.x2)) >= 50, `${s.label}: porches ${i} and ${i + 1} stand apart`);
      if (last.vines) assert.ok(right.x - last.vines.right.x > 100, `${s.label}: clear of the last vine, whichever end it hangs at`);
    }
  });

  it('treehouseBlockSignposts generalizes to any multi-block row (2 blocks or 4 blocks)', () => {
    const doon = street(TREEHOUSE_QUARTERS[0].parent);
    const base = TREEHOUSE_QUARTERS[0];
    const four = {
      ...base,
      blocks: [1, 2, 3, 4].map((y) => ({ tsid: `GTRDW1${y}00BLOCK1`, label: `Doon Way Treehouses, 1${y}00 block` })),
    };
    for (let i = 0; i < four.blocks.length; i += 1) {
      const posts = treehouseBlockSignposts(doon, four.blocks[i], four);
      assert.equal(posts.length, 2, `block ${i}: two posts`);
      const [left, right] = posts;
      assert.deepEqual(
        left.connects.map((c) => gTsid(c.tsid)),
        [...four.blocks.filter((_, k) => k !== i).map((b) => b.tsid), four.parent],
      );
      assert.deepEqual(right.connects, left.connects);
    }
  });
});
