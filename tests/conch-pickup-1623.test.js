/**
 * Report #1623: a Conch set on a shelf at home after The Last Pilgrimage of Esquibeth, before it was
 * blown, could never come back up ("You can pick up a Conch once you have blown yours."), and its Blow
 * is a pack verb (items/conch.js verbs.blow ok_states ["in_pack"], 426-442), so it could not be blown either.
 *
 * Glitch (items/conch.js): pickup (66-73), drop (116-123) and give (91-98) share one gate (blown, or
 * the quest not done), so between the quest's end and the first Blow the Conch never left its owner's
 * pack, and a conch on the ground was always someone else's. The remake let one down (Drop before
 * v0.89.0, and inside a dropped bag, takeable.js 122-130), so the gate holds only for someone else's
 * conch: the player's own always comes back up, and its Blow waits in the pack.
 * Run: node --test tests/conch-pickup-1623.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GROUND_RULE_TEXT, groundPickupRule } from '../public/js/ground-rules.js?v=cc7a1c02';
import { groundRulesFeature } from '../public/js/features/ground-rules-feature.js?v=c5eb422a';
import { room as esquibeth } from '../public/js/quest-rooms/esquibeth.js?v=2e7a045e';

const QUEST = 'last_pilgrimage_of_esquibeth';
const HOUSE = 'HOME_INTERIOR';

/** Done, not blown; `rows` the save's own stacks here; `me` the online player's id. */
function engine({ rows = [], me = 0, blown = 0 } = {}) {
  return {
    mode: me ? 'multiplayer' : 'solo',
    streetTsid: HOUSE,
    dropTsid: HOUSE,
    droppedItems: { version: 1, nextId: 9, streets: rows.length ? { [HOUSE]: rows } : {} },
    questState: { completed: [QUEST] },
    homeContext: () => ({ inHome: true, owned: true }),
    query(hook, quest) {
      if (hook === 'questMemory' && quest === QUEST) return { conchBlown: blown };
      if (hook === 'realtimeClient') return me ? { me: { id: me, name: 'Ada' } } : null;
      return null;
    },
  };
}

const onShelf = (id = 'w7', extra = {}) => ({ classId: 'dropped_item', worldItemId: id, state: { id, classTsid: 'conch', count: 1, ...extra } });
const pickupRow = (t, e) => groundRulesFeature.decorateVerbs(t, [{ id: 'pickup', label: 'Pick up', enabled: true }], e)?.[0] ?? null;

describe('#1623 the owner gets their own Conch back before it is blown', () => {
  it('solo: a Conch in the save\'s own stacks (set on a shelf) comes up', () => {
    const e = engine({ rows: [{ id: 'w7', classTsid: 'conch', count: 1, x: 300, y: 140, on: 2 }] });
    assert.equal(pickupRow(onShelf(), e), null, 'Pick up is not greyed');
    assert.equal(groundRulesFeature.groundPickupRefused(onShelf(), e), null, 'nor refused another way');
  });

  it('online: the owner\'s locked decor, an attic stack marked theirs, and a shared one they dropped', () => {
    const own = engine({ rows: [{ id: 'w7', classTsid: 'conch', count: 1, x: 300, y: 140 }], me: 5 });
    assert.equal(groundRulesFeature.groundPickupRefused({ ...onShelf(), homeMark: 'decor' }, own), null, 'locked decor');
    const attic = { ...onShelf('d:42', { shared: true, by: { id: 9, name: 'Bo' } }), homeMark: 'decor' };
    assert.equal(groundRulesFeature.groundPickupRefused(attic, engine({ me: 5 })), null, 'own attic (atticLocked)');
    const mine = onShelf('d:43', { shared: true, by: { id: 5, name: 'Ada' } });
    assert.equal(groundRulesFeature.groundPickupRefused(mine, engine({ me: 5 })), null, 'dropped by me');
  });

  it('back in the pack it can be blown (conch.js verbs.blow: in_pack, quest done, not blown)', () => {
    const e = engine();
    const verbs = esquibeth.itemVerbs({ engine: e, questMemory: () => ({}) }, 'conch').map((v) => v.id);
    assert.ok(verbs.includes('conch_blow'), verbs.join(','));
  });
});

describe('#1623 Glitch\'s gate still holds for someone else\'s Conch', () => {
  it('a shared Conch another player dropped stays down until mine is blown', () => {
    const theirs = onShelf('d:44', { shared: true, by: { id: 9, name: 'Bo' } });
    assert.equal(groundRulesFeature.groundPickupRefused(theirs, engine({ me: 5 })), GROUND_RULE_TEXT.conchPickup);
    assert.equal(pickupRow(theirs, engine({ me: 5 })).reason, GROUND_RULE_TEXT.conchPickup);
    assert.equal(groundRulesFeature.groundPickupRefused(theirs, engine({ me: 5, blown: 1 })), null, 'once blown');
  });

  it('a row not in the save (no owner known) keeps the gate; the pure rule takes `own`', () => {
    assert.equal(groundRulesFeature.groundPickupRefused(onShelf('w8'), engine({ rows: [{ id: 'w7', classTsid: 'conch', count: 1 }] })), GROUND_RULE_TEXT.conchPickup);
    assert.equal(groundPickupRule('conch', { conchOpen: false }), GROUND_RULE_TEXT.conchPickup);
    assert.equal(groundPickupRule('conch', { conchOpen: false, own: true }), '');
  });

  it('the Drop stays shut until it is blown (conch.js verbs.drop 116-123)', () => {
    assert.equal(groundRulesFeature.packDropBlockReason('conch', engine()), GROUND_RULE_TEXT.conchDrop);
    assert.equal(groundRulesFeature.packDropBlockReason('conch', engine({ blown: 1 })), null);
  });
});
