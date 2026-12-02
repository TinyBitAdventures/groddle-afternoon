/**
 * #886: "I get the same 24 out whether I put in a stack of grain, or 3 bales." The Still makes the
 * right amount (machines.js matches still.js): 250 Grain = 17 Hooch, 3 Bushels = only 2 fit = 35
 * Hooch. Hooch stacks to 24 (hooch.js stackmax), so with the pack at 15/16 the one free slot showed
 * 24 and the magic rock held the other 11 with only a line the player didn't notice.
 * Glitch dropped what didn't fit beside the Still (players/inc_items.js 521-560 createItemFromSource).
 * Austin (2026-12-01): keep the magic rock, with a clear message, for everything that gives items:
 * one notice where the pack's layout decides the overflow (bags-feature reconcile), after the give's
 * own line, one line for everything that overflowed at once.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { addItem } from '../public/js/inventory.js?v=3be7988a';
import { PACK_COPY } from '../public/js/pack-slots.js?v=db784d43';
import { STILL, createStillState, distillInStill, collectHooch } from '../public/js/machines.js?v=86834e77';
import { ensureMakingItems, setMakingItemMeta } from '../public/js/making.js?v=74ca42fe';
import { bagsFeature, ROCK_NOTICE_MS } from '../public/js/features/bags-feature.js?v=2f6784a3';

const root = join(import.meta.dirname, '..');
setMakingItemMeta(JSON.parse(readFileSync(join(root, 'public/assets/content/making-items.json'), 'utf8')));
ensureMakingItems();

const FILL = ['plank', 'apple', 'cherry', 'orange', 'egg_plain', 'meat', 'milk_butterfly', 'paper', 'cheese', 'bun', 'grain', 'corn', 'potato', 'pinecone', 'grain_bushel'];

function fakeEngine(inv) {
  const said = [];
  const toasts = [];
  const engine = { mode: 'solo', inv, started: true, setData() {}, pushActivity: (text) => said.push(text), toast: (text, ms) => toasts.push({ text, ms }), param: () => null };
  bagsFeature.restore({ v: 1, migrated: true }, engine);
  return { engine, said, toasts };
}

describe('#886 what the pack can\'t hold: one clear line for the magic rock', () => {
  it('three Bushels into a 15/16 pack: "11 Hooches went to your magic rock.", after the Still\'s own line', async () => {
    const inv = {};
    for (const c of FILL) addItem(inv, c, 1);
    addItem(inv, 'grain_bushel', 2);
    const { engine, said, toasts } = fakeEngine(inv);
    assert.equal(bagsFeature.packLayout(engine).free, 1, 'one free slot');
    const state = createStillState();
    assert.ok(distillInStill(state, inv, 'grain_bushel', [STILL.skill], 1_000_000).ok);
    // supply-feature collectGround: collect, the pack laid out (updateHud), then the Still's line.
    const got = collectHooch(state, inv, [STILL.skill], 1_000_000 + 60 * STILL.workMs);
    assert.equal(got.got, 35);
    const layout = bagsFeature.packLayout(engine);
    assert.equal(layout.slotted.hooch, 24);
    assert.equal(layout.rock.hooch, 11);
    engine.pushActivity(got.msg);
    await Promise.resolve();
    assert.equal(said.at(-1), '11 Hooches went to your magic rock.');
    assert.equal(said.indexOf(got.msg), said.length - 2, 'the Still\'s line first, then where the rest went');
    assert.equal(toasts.at(-1).text, '11 Hooches went to your magic rock.');
    assert.equal(toasts.at(-1).ms, ROCK_NOTICE_MS);
    // Laid out again with nothing new: said once.
    bagsFeature.packLayout(engine);
    await Promise.resolve();
    assert.equal(said.filter((t) => /magic rock/.test(t)).length, 1);
  });

  it('several kinds at once are one line', async () => {
    const inv = {};
    for (const c of FILL) addItem(inv, c, 1);
    addItem(inv, 'bun', 1);
    const { engine, said } = fakeEngine(inv);
    bagsFeature.packLayout(engine);
    // A reward of three things into a full pack (the free slot takes the Hooch).
    addItem(inv, 'hooch', 30);
    bagsFeature.packLayout(engine);
    addItem(inv, 'plain_bubble', 2);
    addItem(inv, 'sammich', 1);
    bagsFeature.packLayout(engine);
    await Promise.resolve();
    const lines = said.filter((t) => /magic rock/.test(t));
    assert.deepEqual(lines, [PACK_COPY.rockWent('6 Hooches, 2 Plain Bubbles and a Sammich')]);
    assert.equal(lines[0], '6 Hooches, 2 Plain Bubbles and a Sammich went to your magic rock.');
  });

  it('the words: plain, a capital first, no em dash', () => {
    assert.equal(PACK_COPY.rockWent('a Cherry'), 'A Cherry went to your magic rock.');
    assert.ok(!/—/.test(PACK_COPY.rockWent('11 Hooches')));
  });
});
