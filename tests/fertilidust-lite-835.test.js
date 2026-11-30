/**
 * Report #835: Fertilidust Lite in Grimssea Hollow "does not work on the small trees".
 * fertilidust_lite.js:274 pc.findCloseStack(isTrant) picks the closest tree by
 * sqrt(dx*dx+dy*dy) (players/player.js 1169-1171). js/powders.js fertilidustLiteTarget
 * measured |dx| only, so in the hollow (trees stacked on shelves, several at the same x)
 * the jar went to a tree on another shelf: the charge was used, "The tree shoots up..." was
 * said, and the tree beside you did not grow. closestTarget (shrine powder bursts) had the
 * same x-only rule.
 * Run: node --test tests/fertilidust-lite-835.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { worldToScreen } from '../public/js/street-model.js?v=a9a05f9d';
import { ENCHANTED_FORESTS, hollowTreeSpots } from '../public/js/enchanted-forests.js?v=17ac01e4';
import { closestTarget, fertilidustLiteTarget, fertilizeTree } from '../public/js/powders.js?v=2aef2617';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const street = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets/GDODG1KQLOS2GNO.json'), 'utf8'));
const hollow = ENCHANTED_FORESTS.find((h) => h.tsid === 'GDODG1KQLOS2GNO');
// As enchanted-forest-feature.js treeScreenSpots + buildView register them (sprite.x/y = spot).
const trees = hollowTreeSpots(hollow).map((t, i) => {
  const s = worldToScreen(street, t.x, t.y);
  return { classId: 'wood_tree', x: s.x, y: s.y, i, state: { maturity: i === 12 ? 2 : 6, enchanted: true } };
});

describe('#835 Fertilidust Lite picks the nearest tree in x and y (findCloseStack)', () => {
  it('beside a small tree on a lower shelf, Lite grows that tree', () => {
    const small = trees[12]; // maturity 2 on the x=-402 shelf; tree 0 stands at the same x, far up
    const out = fertilidustLiteTarget(trees, small.x + 30, small.y);
    assert.equal(out.ok, true);
    assert.equal(out.tree.i, 12, `Lite went to tree ${out.tree.i} (y ${Math.round(out.tree.y)}), not the one beside you (y ${Math.round(small.y)})`);
    assert.equal(fertilizeTree('wood_tree', out.tree.state), true, 'the jar was used on a full-grown tree: nothing grew');
  });

  it('every tree in the hollow is the one Lite picks when you stand at its foot', () => {
    const wrong = trees.filter((t) => fertilidustLiteTarget(trees, t.x, t.y).tree.i !== t.i).map((t) => t.i);
    assert.deepEqual(wrong, []);
  });

  it('with no y it still measures x alone (old callers)', () => {
    const near = { classId: 'trant_egg', x: 520, y: -900 };
    assert.equal(fertilidustLiteTarget([{ classId: 'trant_egg', x: 1500, y: 0 }, near], 500).tree, near);
  });

  it('closestTarget (the shrine powder burst) uses straight-line distance too', () => {
    const above = { sprite: { x: 500, y: -1000 } };
    const beside = { sprite: { x: 700, y: 0 } };
    assert.equal(closestTarget([above, beside], 500, 0), beside);
    assert.equal(closestTarget([above, beside], 500), above);
  });
});
