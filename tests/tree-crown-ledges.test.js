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

import * as ecology from '../public/js/street-ecology.js?v=fcb2cbd3';
import { isStandable } from '../public/js/street-model.js?v=a9a05f9d';
import { isZoneTsid } from '../public/js/zone-streets.js?v=b40010d5';
import { streetPlans } from '../tools/canopy-placements.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ESSEC_ZYTE = 'GA5JI29VIMB2SDT';
const LEDGE_892 = 'plat_1315847343203';

// The crown proper (0.4 of the 267 px canopy each side), from 40 px over the tree's feet to 30 px
// under the crown's top, where a player standing on the line (30 px from its ends) is inside it.
const CROWN = { half: 267 * 0.4, minUp: 40, maxUp: 210 - 30, stand: 30 };

function ledgeInCrown(platforms, t) {
  for (const p of platforms) {
    if (!isStandable(p)) continue;
    const a = Math.max(t.x - CROWN.half, Math.min(p.x1, p.x2) + CROWN.stand);
    const b = Math.min(t.x + CROWN.half, Math.max(p.x1, p.x2) - CROWN.stand);
    if (a >= b) continue;
    const mid = (a + b) / 2;
    const up = t.y - (p.y1 + ((p.y2 - p.y1) * (mid - p.x1)) / ((p.x2 - p.x1) || 1));
    if (up >= CROWN.minUp && up <= CROWN.maxUp) return p.id;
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
