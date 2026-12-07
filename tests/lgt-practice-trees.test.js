/**
 * #971: Lift Your Light Green Thumb's three trees stand in the boxes its quest script names
 * (skillquest_lgt_v2.js eventScriptHitBox 59-80, eventScriptEventFired 114-140: trant1 the Fruit Tree
 * you water, trant2 the Bean Tree you pet, trant3 the Bubble Tree you pet, water and harvest), solo
 * and online alike, and the Fruit and Bean Trees refuse their other verbs until watered or petted
 * (trantVerbAvailable 227-240). Before: the planner put the Fruit Tree by the arrival (x 124.5), the
 * Bubble Tree in trant1's box and the Bean Tree past the EXIT (x 3682).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ecologyForStreet, measuredTreeSlots, populationForStreet, setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=c4c9b770';
import { LGT_PRACTICE_TSID, lgtTrantEvents, lgtTrantVerbRefusal } from '../public/js/newxp.js?v=6601f940';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const TSID = 'GUVCT29PSU53G9V';
const street = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${TSID}.json`), 'utf8'));
const WANT = { trant1: 'trant_fruit', trant2: 'trant_bean', trant3: 'trant_bubble' };
const box = (id) => street.boxes.find((b) => b.id === id);
const inBox = (b, x) => Math.abs(x - b.x) <= b.w / 2;
// The walk line under x (street px), as the street's platforms give it.
const floorAt = (x) => {
  const p = street.platforms.find((q) => q.pc_perm === -1 && q.x1 <= x && q.x2 >= x);
  return p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1) - street.bounds.t;
};

describe('#971 the practice street\'s trees in their quest boxes', () => {
  it('solo: each tree takes its box, on its green base\'s walk line', () => {
    setStreetEcologyCatalog(JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8')));
    const population = populationForStreet(TSID, ecologyForStreet(TSID));
    const slots = measuredTreeSlots(population);
    for (const [id, cls] of Object.entries(WANT)) {
      const i = population.treeClasses.indexOf(cls);
      assert.ok(i >= 0, `no ${cls}`);
      const slot = slots[i];
      assert.ok(slot, `${cls} is planned, not pinned`);
      assert.ok(inBox(box(id), slot.x), `${cls} at x ${slot.x}, box ${id} at ${box(id).x}`);
      assert.ok(Math.abs(slot.y - floorAt(slot.x)) <= 4, `${cls} at y ${slot.y}, walk line ${floorAt(slot.x)}`);
    }
  });

  it('online: the realtime server\'s trees agree', { skip: skipWithoutServer }, () => {
    const file = serverPath('data', 'objects.json');
    if (!existsSync(file)) return;
    const trees = JSON.parse(readFileSync(file, 'utf8')).streets[TSID].trees;
    for (const [id, cls] of Object.entries(WANT)) {
      const tree = trees.find((t) => t[1] === cls);
      assert.ok(tree, `no ${cls}`);
      assert.ok(inBox(box(id), tree[2]), `${cls} at x ${tree[2]}, box ${id} at ${box(id).x}`);
    }
  });
});

describe('#971 Water it first / Pet it first', () => {
  it('is the Light Green Thumb practice street', () => assert.equal(LGT_PRACTICE_TSID, TSID));

  it('the Fruit Tree offers only Water (and Talk to) until a tree is watered', () => {
    const none = lgtTrantEvents([]);
    assert.equal(lgtTrantVerbRefusal('trant_fruit', 'harvest', none), 'Water it first.');
    assert.equal(lgtTrantVerbRefusal('trant_fruit', 'pet', none), 'Water it first.');
    assert.equal(lgtTrantVerbRefusal('trant_fruit', 'water', none), null);
    assert.equal(lgtTrantVerbRefusal('trant_fruit', 'talk_to', none), null);
    // Watering the Bubble Tree sets the same flag (eventScriptEventFired 116-125).
    const watered = lgtTrantEvents([{ classId: 'trant_bubble', state: { watered: true } }]);
    assert.equal(lgtTrantVerbRefusal('trant_fruit', 'harvest', watered), null);
  });

  it('the Bean Tree offers only Pet until a tree is petted; the Bubble Tree is never gated', () => {
    const none = lgtTrantEvents([{ classId: 'trant_fruit', state: { watered: true, petted: true } }]);
    assert.equal(none.petted, false, 'petting the Fruit Tree does not count');
    assert.equal(lgtTrantVerbRefusal('trant_bean', 'water', none), 'Pet it first.');
    assert.equal(lgtTrantVerbRefusal('trant_bean', 'harvest', none), 'Pet it first.');
    assert.equal(lgtTrantVerbRefusal('trant_bean', 'pet', none), null);
    const petted = lgtTrantEvents([{ classId: 'trant_bean', state: { petted: true } }]);
    assert.equal(lgtTrantVerbRefusal('trant_bean', 'harvest', petted), null);
    assert.equal(lgtTrantVerbRefusal('trant_bubble', 'harvest', lgtTrantEvents([])), null);
  });

  it('the newxp feature greys the refused verbs on that street only', async () => {
    const { newxpFeature } = await import('../public/js/features/newxp-feature.js?v=b76a4a63');
    const verbs = [{ id: 'water', enabled: true }, { id: 'harvest', enabled: true }, { id: 'talk_to', enabled: true }];
    const fruit = { classId: 'trant_fruit', state: {} };
    const out = newxpFeature.decorateVerbs(fruit, verbs, { streetTsid: TSID, interactables: [fruit] });
    assert.deepEqual(out.map((v) => [v.id, v.enabled !== false, v.reason || '']), [['water', true, ''], ['harvest', false, 'Water it first.'], ['talk_to', true, '']]);
    assert.equal(newxpFeature.decorateVerbs(fruit, verbs, { streetTsid: 'GA5101HF7F429V5', interactables: [fruit] }), null);
  });
});
