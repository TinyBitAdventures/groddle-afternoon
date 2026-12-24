/**
 * #892 (root R2): on Essec Zyte a planned Fruit Tree stood with its crown under a ledge players stand
 * on (plat_1315847343203), so a player on the ledge was drawn in front of the crown. Glitch draws
 * trees under the avatar and set every tree down by hand, so none stood under a ledge; the archive
 * kept no position for this one and the planner chose it. 94 planned trees on 80 shared streets had
 * a standable ledge in their crown. The planner now moves a planned tree off one
 * (street-ecology.js crownLedge, TREE_CROWN_LEDGE) to the nearest clear spot on its ground, kept as
 * far from the other trees as before; a tree pinned from a picture never moves.
 *
 * The crown check here is the test's own (the same numbers as TREE_CROWN_LEDGE), so it fails on a
 * planner without the rule rather than on a missing export.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import * as ecology from '../public/js/street-ecology.js?v=78355c55';
import { isStandable } from '../public/js/street-model.js?v=4ded635c';
import { isZoneTsid } from '../public/js/zone-streets.js?v=b40010d5';
import { streetPlans } from '../tools/canopy-placements.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ESSEC_ZYTE = 'GA5JI29VIMB2SDT';
const LEDGE_892 = 'plat_1315847343203';
const ELYSIAN_SLOPE = 'GLI33CQJ3UD1G5J';

// The crown proper (0.4 of the 267 px canopy each side), from 40 px over the tree's feet up to
// 220 px (full 210 px canopy height + 10 px foot clearance, #1318), along the whole standable line
// (stand: 0 so short chained mound segments are not skipped).
const CROWN = { half: 267 * 0.4, minUp: 40, maxUp: 210 + 10, stand: 0 };

function ledgeInCrown(platforms, t) {
  for (const p of platforms) {
    if (!isStandable(p)) continue;
    const a = Math.max(t.x - CROWN.half, Math.min(p.x1, p.x2) + CROWN.stand);
    const b = Math.min(t.x + CROWN.half, Math.max(p.x1, p.x2) - CROWN.stand);
    if (a >= b) continue;
    const dx = (p.x2 - p.x1) || 1;
    const yAt = (x) => p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / dx;
    const upA = t.y - yAt(a);
    const upB = t.y - yAt(b);
    if (Math.max(upA, upB) >= CROWN.minUp && Math.min(upA, upB) <= CROWN.maxUp) return p.id;
  }
  return null;
}

describe('#892: no planned tree stands with a ledge in its crown', () => {
  it('on any shared street or street upgrade layout', () => {
    const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8'));
    const hits = [];
    let trees = 0;
    for (const tsid of Object.keys(index.streets).filter((t) => !isZoneTsid(t)).sort()) {
      const street = streetPlans(tsid);
      if (!street) continue;
      for (const { upgrade, plan } of street.plans) {
        for (const [i, t] of (plan.groups.trees || []).entries()) {
          if (!t || t.fixed) continue;
          trees += 1;
          const ledge = ledgeInCrown(street.platforms, t);
          if (ledge) hits.push(`${street.label} (${tsid}${upgrade ? ` ${upgrade}` : ''}) tree ${i} at ${Math.round(t.x)},${Math.round(t.y)}: ${ledge}`);
        }
      }
    }
    assert.ok(trees > 800, `planned trees checked: ${trees}`);
    assert.deepEqual(hits, []);
  });

  it("Essec Zyte's Fruit Tree moves off the ledge, along its own ground, clear of the other trees", () => {
    const street = streetPlans(ESSEC_ZYTE);
    const { plan } = street.plans[0];
    const tree = plan.groups.trees[0];
    assert.equal(ledgeInCrown(street.platforms, tree), null);
    assert.equal(ecology.crownLedge(street.platforms, tree), null);
    const moved = plan.crownMoved.find((m) => m.index === 0);
    assert.ok(moved, 'tree 0 moved');
    assert.equal(moved.ledge, LEDGE_892);
    assert.equal(ledgeInCrown(street.platforms, moved.from), LEDGE_892, 'it stood under the #892 ledge');
    assert.ok(!moved.otherGround && !moved.crowded, 'same ground, trees kept apart');
    for (const other of plan.groups.trees.slice(1)) {
      assert.ok(Math.hypot(tree.x - other.x, (tree.y - other.y) * 1.75) >= 270, 'kept 2 x 135 from each tree');
    }
  });

  it('the planner without the rule still plans it under the ledge (the street the report came from)', () => {
    const street = streetPlans(ESSEC_ZYTE, { crownLedges: false });
    assert.equal(ledgeInCrown(street.platforms, street.plans[0].plan.groups.trees[0]), LEDGE_892);
  });

  it('only planned trees move: a tree pinned from a picture keeps its spot', () => {
    const { plans } = streetPlans(ESSEC_ZYTE);
    for (const { plan } of plans) {
      for (const m of plan.crownMoved) assert.ok(!plan.groups.trees[m.index].fixed);
    }
    // A fixed tree under a ledge stays where its picture shows it.
    const platforms = [
      { id: 'floor', x1: 0, y1: 800, x2: 2000, y2: 800 },
      { id: 'ledge', x1: 300, y1: 660, x2: 600, y2: 660 },
    ];
    const plan = ecology.planStreetPlacements(platforms, [{ key: 'trees', count: 2, clearance: 135, fixed: [{ x: 450, y: 800, index: 0 }] }], { worldW: 2000, seed: 'pin', unreached: null, plainUnreached: null });
    assert.deepEqual([plan.groups.trees[0].x, plan.groups.trees[0].y], [450, 800]);
    assert.equal(ledgeInCrown(platforms, plan.groups.trees[1]), null);
  });
});

describe('#1318: Elysian Slope and sibling streets clear elevated ledges behind canopies', () => {
  it("Elysian Slope (GLI33CQJ3UD1G5J) moves both rock-mound trees (#2 and #4) off their ledges while keeping all 7 trees", () => {
    const before = streetPlans(ELYSIAN_SLOPE, { crownLedges: false });
    const beforeTrees = before.plans[0].plan.groups.trees;
    assert.equal(beforeTrees.length, 7);
    assert.ok(ledgeInCrown(before.platforms, beforeTrees[2]), 'tree #2 stood in front of short chained mound ledges');
    assert.ok(ledgeInCrown(before.platforms, beforeTrees[4]), 'tree #4 stood in front of 186-201 px overhead mound ledges');

    const after = streetPlans(ELYSIAN_SLOPE);
    const { plan } = after.plans[0];
    assert.equal(plan.groups.trees.length, 7, 'all 7 trees remain placed');
    assert.deepEqual(plan.crownLeft, [], 'no tree left stuck under a ledge');
    const movedIndices = plan.crownMoved.map((m) => m.index).sort((a, b) => a - b);
    assert.deepEqual(movedIndices, [2, 4]);
    for (const [i, t] of plan.groups.trees.entries()) {
      assert.equal(ledgeInCrown(after.platforms, t), null, `tree ${i} clear of overhead ledges`);
      assert.equal(ecology.crownLedge(after.platforms, t), null, `tree ${i} crownLedge null`);
    }
  });

  it('sibling streets from the #1318 census clear elevated ledges behind planned trees and keep full counts', () => {
    const siblings = [
      'GA5FIJ2LMPB2FVN', // Cancrin Psam (53 px short ledge)
      'GA5GILERBSB25H2', // Diami Quarry (189-202 px overhead ledges)
      'GA5GTNUABUG2BP7', // Azifa Ayib (206 px overhead ledge)
      'GA5H2M7G7UB24FO', // Mica Nephe (198 px overhead ledge)
      'GA934IQQT8A26SV', // Gopra Byle (47 px + 50 px chained ledges)
      'GA99VU1246A2VND', // Vilong Hari (209 px overhead ledge)
      'GNV5MEDQOSH2DGS', // Sintin Sess (sloped 198-218 px ledge)
    ];
    for (const tsid of siblings) {
      const before = streetPlans(tsid, { crownLedges: false });
      const after = streetPlans(tsid);
      assert.ok(before && after, tsid);
      const { plan } = after.plans[0];
      assert.equal(plan.groups.trees.length, before.plans[0].plan.groups.trees.length, `${tsid} keeps full tree count`);
      assert.deepEqual(plan.crownLeft, [], `${tsid} has no crownLeft`);
      for (const [i, t] of plan.groups.trees.entries()) {
        if (t.fixed) continue;
        assert.equal(ledgeInCrown(after.platforms, t), null, `${tsid} tree ${i} clear`);
        assert.equal(ecology.crownLedge(after.platforms, t), null, `${tsid} tree ${i} crownLedge null`);
      }
    }
  });

  it('rejects both top-of-canopy (180-220 px) ledges and narrow (<60 px) ledge segments for planned trees', () => {
    const platforms = [
      { id: 'floor', x1: 0, y1: 800, x2: 2000, y2: 800 },
      { id: 'high_top', x1: 300, y1: 600, x2: 500, y2: 600 }, // 200 px up (top of canopy)
      { id: 'short_seg', x1: 900, y1: 640, x2: 946, y2: 640 }, // 46 px wide segment (160 px up)
    ];
    assert.equal(ecology.crownLedge(platforms, { x: 400, y: 800 })?.id, 'high_top');
    assert.equal(ecology.crownLedge(platforms, { x: 920, y: 800 })?.id, 'short_seg');
    assert.equal(ecology.crownLedge(platforms, { x: 1500, y: 800 }), null);

    const plan = ecology.planStreetPlacements(
      platforms,
      [{ key: 'trees', count: 3, clearance: 135, fixed: [{ x: 400, y: 800, index: 0 }] }],
      { worldW: 2000, seed: 'r1318', unreached: null, plainUnreached: null },
    );
    assert.deepEqual([plan.groups.trees[0].x, plan.groups.trees[0].y], [400, 800], 'fixed tree stays put');
    for (const t of plan.groups.trees.slice(1)) {
      assert.equal(ecology.crownLedge(platforms, t), null, 'planned tree avoids both ledges');
    }
  });
});
