/**
 * #923: after feeding one Grain from a full pack, the magic rock moved a held Grain into the freed room and
 * the notice read "Your Grain has been given to you." with no count, like a refund. Glitch's words keep the
 * count (players/inc_rewards.js 140-155 rewards_return through common.js pluralize; npc_piggy.js 659 and
 * players/inc_items.js 697 call it after the feed). Austin's words (2026-12-02): "Your magic rock gave back 1 Grain."
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=b8238e7a';
import { stackMaxOf } from '../public/js/pack-slots.js?v=eece6ee3';

function fakeEngine(inv) {
  const said = [];
  return {
    said,
    inv,
    started: true,
    mode: 'multiplayer', // no solo migration
    setData() {},
    pushActivity(t) { said.push(['activity', t]); },
    toast(t) { said.push(['toast', t]); },
    query() { return undefined; },
    param() { return null; },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

it('#923: one Grain back from the magic rock says the count', async () => {
  bagsFeature.restore({});
  const max = stackMaxOf('grain');
  const inv = { grain: 16 * max + 5 }; // 16 full Grain slots (no bags), 5 more on the rock
  const engine = fakeEngine(inv);
  assert.deepEqual(bagsFeature.packLayout(engine).rock, { grain: 5 });
  await tick();
  engine.said.length = 0;
  inv.grain -= 1; // npc_piggy feed: removeItemStackClassExact('grain', 1)
  assert.deepEqual(bagsFeature.packLayout(engine).rock, { grain: 4 });
  await tick();
  const lines = engine.said.filter(([k]) => k === 'toast').map(([, t]) => t);
  assert.deepEqual(lines, ['Your magic rock gave back 1 Grain.']);
});

it('#923: several back from the rock keep their counts', async () => {
  bagsFeature.restore({});
  const max = stackMaxOf('grain');
  const inv = { grain: 16 * max + 5 };
  const engine = fakeEngine(inv);
  bagsFeature.packLayout(engine);
  await tick();
  engine.said.length = 0;
  inv.grain -= 3;
  assert.deepEqual(bagsFeature.packLayout(engine).rock, { grain: 2 });
  await tick();
  const lines = engine.said.filter(([k]) => k === 'toast').map(([, t]) => t);
  assert.deepEqual(lines, ['Your magic rock gave back 3 Grains.'], lines.join());
});
