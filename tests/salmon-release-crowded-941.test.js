/**
 * #941: "can't release the last salmon; it says there's no room in my pack". Online every Release puts a new
 * Salmon in the water that only its player sees, and those filled the street's 71-Salmon limit
 * (items/salmon.js 43-61 find_items('npc_salmon') < 71), so Release vanished from the card and the only reason
 * left on it was the bag's greyed Take out row ("There's no room in your pack.").
 * Austin 2026-12-03: the limit counts only the street's own Salmon; when the water really is full, Release stays
 * on the card greyed with a plain reason (Glitch hid it); the Take out row says what it is about.
 * Run: node --test tests/salmon-release-crowded-941.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as rules from '../public/js/resource-nodes.js?v=366398aa';
import { resourceNodesFeature } from '../public/js/features/resource-nodes-feature.js?v=21da42af';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=b8238e7a';

const { SALMON_RELEASE, createResourceNode, salmonReleaseConditions, swimmingSalmonCount } = rules;
const salmonReleaseVerb = (gate) => rules.salmonReleaseVerb(gate);

describe('#941 the street\'s 71-Salmon limit', () => {
  it('a player releasing a whole pack of Salmon online can release every one', () => {
    const data = {};
    const engine = {
      inv: { salmon: 80 }, pc: { energy: 5000, mood: 75, moodMax: 100, imagination: 0, xp: 0 }, player: { x: 300, y: 500 }, platforms: [],
      street: { hubId: '140' }, streetTsid: 'GUVCLS8RV5D3VGT', mode: 'multiplayer',
      query: (name) => (name === 'sharedClockNow' ? Date.now() : null), // online: each Release is a new Salmon, the player's own
      param: () => null, achievement() {}, pushActivity() {}, playSound() {}, floatText() {}, updateHud() {}, refreshPack() {}, save() {},
      setData: (k, v) => { data[k] = String(v); },
    };
    resourceNodesFeature.onStreetClear?.();
    let released = 0;
    while (engine.inv.salmon > 0) {
      const release = resourceNodesFeature.packVerbs('salmon', engine).find((v) => v.id === 'release');
      assert.ok(release?.enabled, `Release is offered for Salmon ${released + 1} (state ${data.salmonRelease})`);
      resourceNodesFeature.runPackVerb('salmon', 'release', engine);
      released += 1;
    }
    assert.equal(released, 80);
    assert.equal(engine.inv.salmon ?? 0, 0);
    resourceNodesFeature.onStreetClear?.();
  });

  it('counts the street\'s own Salmon, not the ones a player released', () => {
    const street = (n) => Array.from({ length: n }, (_, i) => ({ classTsid: 'npc_salmon', node: createResourceNode('npc_salmon', { seed: `s${i}` }) }));
    const own = (n) => Array.from({ length: n }, (_, i) => ({ classTsid: 'npc_salmon', node: createResourceNode('npc_salmon', { seed: `r${i}`, released: true }) }));
    assert.equal(swimmingSalmonCount([...street(8), ...own(63)]), 8);
    assert.equal(salmonReleaseConditions({ hubId: '140', salmonCount: swimmingSalmonCount([...street(8), ...own(63)]) }).state, 'enabled');
    assert.equal(swimmingSalmonCount([...street(71), ...own(3)]), 71);
  });

  it('when the water is full, Release shows greyed with a plain reason', () => {
    const row = salmonReleaseVerb(salmonReleaseConditions({ hubId: '140', salmonCount: 71 }));
    assert.equal(row?.id, 'release');
    assert.equal(row.enabled, false);
    assert.equal(row.reason, SALMON_RELEASE.crowdedReason);
    assert.match(row.reason, /full/);
    assert.match(row.reason, /Salmon/);
    assert.doesNotMatch(row.reason, /—/);
    assert.deepEqual(salmonReleaseVerb(salmonReleaseConditions({ hubId: '140', salmonCount: 3 })), {
      id: 'release', label: 'Release', tooltip: 'Release the Salmon!', enabled: true,
    });
    assert.equal(salmonReleaseVerb(salmonReleaseConditions({ hubId: '56', salmonCount: 0 })), null, 'still hidden outside Jal and Samudra');
  });
});

describe('#941 the bag\'s greyed Take out row says what it is about', () => {
  it('a full pack greys Take out with a reason that names taking it out of the bag', () => {
    const fill = ['apple', 'milk_butterfly', 'grain', 'plank', 'cherry', 'egg_plain', 'bean_plain', 'plain_bubble', 'all_spice', 'general_vapour', 'meat', 'flour', 'pinch_of_salt', 'bun', 'sammich'];
    assert.equal(fill.length, 15);
    const inv = { bag_generic: 1, salmon: 2 };
    for (const cls of fill) inv[cls] = 1;
    const prefs = { bags: [{ key: 'b1', cls: 'bag_generic' }], place: { pack: ['@b1', ...fill], b1: ['salmon'] }, n: { pack: [0, ...fill.map(() => 1)], b1: [2] } };
    const e = {
      mode: 'solo', inv, started: true, data: {}, said: [],
      setData(k, v) { this.data[k] = v; }, pushActivity(t) { this.said.push(t); }, toast() {}, param: () => null, save() {}, updateHud() {}, refreshPack() {},
      query: () => null,
    };
    bagsFeature.restore(JSON.parse(JSON.stringify({ v: 1, prefs, rock: {}, open: 'b1', migrated: true, starter: 'none', packing: 'fixed' })), e);
    const layout = bagsFeature.packLayout(e);
    assert.equal(layout.free, 0, 'the pack is full');
    bagsFeature.packFocus({ cls: 'salmon', container: 'b1', index: 0 }, e);
    const take = bagsFeature.packVerbs('salmon', e).find((v) => v.id === 'bags_take:b1');
    assert.ok(take, 'Take out of the bag is on the card');
    assert.equal(take.enabled, false);
    assert.notEqual(take.reason, "There's no room in your pack.", 'a bare "no room" reads as the reason for any row');
    assert.match(take.reason, /^Your pack is full, so this can't come out of \S/, 'it names taking this out of the bag');
  });
});
