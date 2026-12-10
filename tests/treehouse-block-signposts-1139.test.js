/**
 * #1139 (Austin 2026-12-10: "Keep the row, add the missing posts"): Doon Way Treehouses'
 * blocks sit in a row (1100 -> 1200 -> 1300). Before this fix, treehouseBlockSignposts only
 * placed a right-end signpost when there was a next block, so the 1300 block had no right-end
 * signpost at all, and the 1100 and 1200 blocks' right-end signposts had no exit back to
 * Doon Way. Now every block in a multi-block treehouse quarter has signposts at both ends,
 * every signpost leads back to the parent street, and every adjacent block pair links both
 * ways. Single-block treehouse quarters (Pasha's Place, Fairgower Lane, Tii Street) spread
 * their seventh lot across the right end and keep their left-end exit signpost.
 *
 * Run: node --test tests/treehouse-block-signposts-1139.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TREEHOUSE_QUARTERS } from '../public/js/treehouse.js?v=3c71f758';
import { floorYAt, treehouseBlockSignposts } from '../public/js/treehouse-quarter.js?v=0547598c';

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
          assert.ok(sp.x > s.bounds.l + 200 && sp.x < s.bounds.r - 200, `${sp.id} inside street bounds`);
          for (const lot of s.treehouses.lots) {
            assert.ok(Math.abs(lot.door.x - sp.x) > 400, `${sp.id} clear of lot ${lot.lot} door`);
            if (lot.vines) {
              for (const v of Object.values(lot.vines)) {
                assert.ok(Math.abs(v.x - sp.x) > 150, `${sp.id} clear of lot ${lot.lot} vine`);
              }
            }
          }
        }
      });

      it(`${s.label}: row links match its exact neighbours`, () => {
        const left = s.signposts.find((sp) => sp.id === 'signpost_treehouses_exit');
        const right = s.signposts.find((sp) => sp.id === 'signpost_treehouses_next');
        assert.ok(left && right, `${b.tsid}: needs both end signposts`);

        const wantLeft = [q.parent, ...(before ? [before.tsid] : [])];
        const wantRight = [...(after ? [after.tsid] : []), q.parent];
        assert.deepEqual(left.connects.map((c) => gTsid(c.tsid)), wantLeft, `${b.tsid} left arms`);
        assert.deepEqual(right.connects.map((c) => gTsid(c.tsid)), wantRight, `${b.tsid} right arms`);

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
          assert.equal(at.x, nextLeft.x + 110);
          assert.ok(Math.abs(floorYAt(next.platforms, at.x) - at.y) <= 20);
        }
      });
    }
  }

  it('single-block treehouse quarters keep their left-end exit signpost clear of their right-end lot', () => {
    for (const q of TREEHOUSE_QUARTERS.filter((x) => x.blocks.length === 1)) {
      const b = q.blocks[0];
      const s = street(b.tsid);
      assert.equal(s.signposts.length, 1, `${b.tsid}: one-block quarter has one signpost`);
      assert.equal(s.signposts[0].id, 'signpost_treehouses_exit');
      assert.deepEqual(s.signposts[0].connects.map((c) => gTsid(c.tsid)), [q.parent]);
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
        i > 0 ? [four.parent, four.blocks[i - 1].tsid] : [four.parent],
      );
      assert.deepEqual(
        right.connects.map((c) => gTsid(c.tsid)),
        i < 3 ? [four.blocks[i + 1].tsid, four.parent] : [four.parent],
      );
    }
  });
});
