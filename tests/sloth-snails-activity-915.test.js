/**
 * #915 (Austin 2026-12-02): feeding a Sloth wrote nothing to the Activity log; the Snails it spits
 * only floated over the player (resource-nodes-feature.js paySlothSnails). Now each round says so as
 * it reaches the pack: "You got 3 Snails." Ours: Glitch's createSnailItem (npc_sloth.js 423-430,
 * players/inc_items.js 521-563 createItemFromSource) gave them with no line.
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { paySlothSnails } from '../public/js/features/resource-nodes-feature.js?v=62fe3c4a';

function fakeEngine() {
  const log = [];
  return {
    log,
    inv: {},
    player: { x: 100, y: 500 },
    floatText() {},
    pushActivity(t) { log.push(t); },
    query() { return undefined; },
    refreshPack() {},
    save() {},
  };
}

it('#915: a round of Snails reaching the pack writes an Activity line', () => {
  const engine = fakeEngine();
  const entity = { node: { snailsDue: [{ at: 1000, n: 3 }, { at: 5000, n: 1 }] } };
  assert.equal(paySlothSnails(engine, entity, 2000), 3);
  assert.equal(engine.inv.snail, 3);
  assert.deepEqual(engine.log, ['You got 3 Snails.']);
  assert.equal(paySlothSnails(engine, entity, 6000), 1);
  assert.deepEqual(engine.log, ['You got 3 Snails.', 'You got 1 Snail.']);
});

it('#915: nothing due, nothing said', () => {
  const engine = fakeEngine();
  assert.equal(paySlothSnails(engine, { node: { snailsDue: [{ at: 9000, n: 2 }] } }, 2000), 0);
  assert.deepEqual(engine.log, []);
});
