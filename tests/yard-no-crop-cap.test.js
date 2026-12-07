// Austin 2026-12-05: drop the 60-crop cap per yard (ours: Glitch had no such count; GSJS
// inc_cultivation.js cultivation_purchase checks the level, the iMG and the ground, and
// cultivation_get_img_cost makes each item dearer than the last). home-cultivation.js MAX_ITEMS
// (60) refused a 61st cultivation and cut a saved yard to its first 60 items on every load. The
// ground is the limit that stays: no cultivation stands closer to another than their two
// footprints, so a full street holds about 34 of the narrowest and a back yard about 17.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cultivate, cultivationChoices, homeStreetLayout, normalizeCultivationState, placementCheck } from '../public/js/home-cultivation.js?v=b3c108af';

const root = join(import.meta.dirname, '..');
const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, protoClass: 'proto_dirt_pile', endClass: 'dirt_pile', rx: -3000 + (i % 3), placedAt: 1 }));

describe('no 60-crop cap per yard', () => {
  it('a saved yard keeps every item it has, past 60', () => {
    const st = normalizeCultivationState({ yardLeft: 99, yardRight: 99, items: rows(150) });
    assert.equal(st.items.length, 150);
    const back = normalizeCultivationState({ yard: 'back', items: rows(75) });
    assert.equal(back.items.length, 75);
  });

  it('the Cultivate menu and cultivate never refuse for a count', () => {
    const st = normalizeCultivationState({ yardLeft: 99, yardRight: 99, items: rows(60) });
    const pc = { level: 60, imagination: 1e15 };
    for (const c of cultivationChoices(st, pc)) assert.doesNotMatch(c.reason, /cannot hold/, c.protoClass);
    const made = cultivate(st, pc, 'proto_dirt_pile', 2000, { now: 1, rng: () => 0 });
    assert.equal(made.ok, true, made.msg);
    assert.equal(st.items.length, 61);
    assert.doesNotMatch(readFileSync(join(root, 'public/js/home-cultivation.js'), 'utf8'), /MAX_ITEMS/);
  });

  it('the ground still decides: a full street fits about 34 of the narrowest, a back yard about 17', () => {
    for (const [seed, most] of [[{ yardLeft: 99, yardRight: 99 }, 34], [{ yard: 'back', yardLeft: 99 }, 17]]) {
      const st = normalizeCultivationState(seed);
      const L = homeStreetLayout(st);
      for (let x = Math.floor(L.minRx); x <= L.maxRx; x += 1) {
        if (placementCheck(st, 'proto_dullite_rock', x).ok) st.items.push({ id: st.items.length + 1, protoClass: 'proto_dullite_rock', endClass: 'rock_dullite_1', rx: x });
      }
      assert.ok(st.items.length <= most, `${st.items.length} fit`);
      assert.ok(st.items.length > 10);
    }
  });
});
