/**
 * #1331 & #1332 (Austin 2026-12-15):
 * - #1331: Lit Glitchmas Tree lets latecomers claim 1 free tree + String of Lights, and the Toy Vendor
 *   stocks extra Glitchmas Trees (1,500c) and Strings of Lights (250c) during Glitchmas.
 * - #1332: Sort: Manufacturing routes firefly_jar (via advanced_resource, matching Glitch) and mentions firefly jars in its tooltip.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SEASONAL_ITEMS, SEASONAL_STOCK } from '../public/js/seasons.js?v=f56d18d5';
import { TREE_TEXT } from '../public/js/glitchmas-tree.js?v=5c208abd';
import { BAG_SORTS, sortTakes } from '../public/js/pack-slots.js?v=38502498';

describe('#1331 Glitchmas Tree seasonal access and Toy Vendor stock', () => {
  it('stocks Glitchmas Tree (1,500c) and String of Lights (250c) in the Toy Vendor during Glitchmas', () => {
    const toys = SEASONAL_STOCK.glitchmas.toys;
    const tree = toys.find((o) => o.classTsid === 'glitchmas_tree');
    const lights = toys.find((o) => o.classTsid === 'string_of_lights');
    assert.deepEqual([tree?.cost, lights?.cost], [1500, 250]);
    assert.equal(SEASONAL_ITEMS.glitchmas_tree, 'glitchmas');
    assert.equal(SEASONAL_ITEMS.string_of_lights, 'glitchmas');
  });

  it('defines the latecomer claim verb and visitor keepsake copy without em-dashes', () => {
    assert.equal(TREE_TEXT.claim, 'Take a Glitchmas Tree');
    assert.ok(TREE_TEXT.claimTip.includes('String of Lights'));
    assert.ok(!TREE_TEXT.keepsakeVisitor.includes('—'));
  });
});

describe('#1332 Bag specialization for Firefly Jars', () => {
  it('Sort: Manufacturing routes firefly_jar and clarifies firefly jars in its tooltip', () => {
    const mfg = BAG_SORTS.find((s) => s.id === 'sort_manufacturing');
    assert.ok(mfg);
    assert.equal(sortTakes('sort_manufacturing', 'firefly_jar'), true);
    assert.match(mfg.tooltip, /firefly jars/i);
  });
});
