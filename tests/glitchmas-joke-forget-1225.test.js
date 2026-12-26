/**
 * #1225 (I459, Osprey): "Forget This One" verb on Glitchmas cracker jokes (and fun facts).
 * Run: node --test tests/glitchmas-joke-forget-1225.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CRACKER_FORGET } from '../public/js/seasons.js?v=f56d18d5';
import { seasonsFeature } from '../public/js/features/seasons-feature.js?v=f8ba5859';
import { createInventory, addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, copyTags, createToolConditionState } from '../public/js/tools.js?v=0ee68ad3';

function makeEngine() {
  const inv = createInventory();
  const toolState = bindToolInventory(createToolConditionState(), inv);
  let saves = 0;
  return {
    inv,
    toolState,
    pc: { xp: 100, imagination: 0 },
    started: true,
    param: () => null,
    activity: [],
    toasts: [],
    get saves() { return saves; },
    pushActivity(line) { this.activity.push(line); },
    toast(line) { this.toasts.push(line); },
    refreshPack() {},
    save() { saves += 1; },
    setData() {},
    achievement() {},
    playSound() {},
  };
}

describe('#1225 "Forget This One" on Glitchmas cracker jokes', () => {
  it('CRACKER_FORGET feedback lines are playful and contain no em-dashes or en-dashes', () => {
    for (const cls of ['glitchmas_cracker_joke', 'glitchmas_cracker_factoid']) {
      assert.ok(Array.isArray(CRACKER_FORGET[cls]) && CRACKER_FORGET[cls].length > 0);
      for (const line of CRACKER_FORGET[cls]) {
        assert.ok(!/[—–]/.test(line), `unexpected dash in: ${line}`);
      }
    }
  });

  it('exposes "Forget This One" alongside Read on Glitchmas jokes and fun facts', () => {
    const engine = makeEngine();
    seasonsFeature._reset();
    seasonsFeature.restore({}, engine);
    addItem(engine.inv, 'glitchmas_cracker_joke', 1);

    const jokeVerbs = seasonsFeature.packVerbs('glitchmas_cracker_joke', engine);
    const forget = jokeVerbs.find((v) => v.id === 'forget');
    assert.ok(forget, 'forget verb present on glitchmas_cracker_joke');
    assert.equal(forget.label, 'Forget This One');
    assert.equal(forget.enabled, true);
    assert.ok(!/[—–]/.test(forget.tooltip));

    const factVerbs = seasonsFeature.packVerbs('glitchmas_cracker_factoid', engine);
    assert.equal(factVerbs.find((v) => v.id === 'forget')?.label, 'Forget This One');
  });

  it('discards the exact joke copy cleanly without XP, without littering, and with playful feedback', () => {
    const engine = makeEngine();
    seasonsFeature._reset();
    seasonsFeature.restore({}, engine);
    addItem(engine.inv, 'glitchmas_cracker_joke', 3);

    // Trigger copy tag initialization via reading tags after tend
    seasonsFeature.packVerbs('glitchmas_cracker_joke', engine);
    // Forget the middle copy (index 1)
    const beforeCount = countItem(engine.inv, 'glitchmas_cracker_joke');
    assert.equal(beforeCount, 3);
    // Force tags to exist first by calling packVerbs/restore or reading tags after forget initializes them
    const ok = seasonsFeature.runPackVerb('glitchmas_cracker_joke', 'forget', engine, { copy: 1 });
    assert.equal(ok, true);
    assert.equal(countItem(engine.inv, 'glitchmas_cracker_joke'), 2, 'removed exactly one joke');
    assert.equal(engine.pc.xp, 100, 'forgetting gives no XP');
    assert.equal(engine.saves, 1, 'saved after forgetting');
    assert.ok(CRACKER_FORGET.glitchmas_cracker_joke.includes(engine.activity.at(-1)), 'playful feedback logged');
    assert.equal(engine.toasts.at(-1), engine.activity.at(-1), 'playful feedback toasted');

    const tagsBeforeSecond = copyTags(engine.toolState, 'glitchmas_cracker_joke').map((t) => t?.i);
    assert.equal(tagsBeforeSecond.length, 2);
    // Forget index 0, leaving index 1's exact joke tag intact.
    seasonsFeature.runPackVerb('glitchmas_cracker_joke', 'forget', engine, { copy: 0 });
    assert.equal(countItem(engine.inv, 'glitchmas_cracker_joke'), 1);
    assert.deepEqual(copyTags(engine.toolState, 'glitchmas_cracker_joke').map((t) => t?.i), [tagsBeforeSecond[1]]);
  });

  it('also discards Glitchmas cracker fun facts cleanly', () => {
    const engine = makeEngine();
    seasonsFeature._reset();
    seasonsFeature.restore({}, engine);
    addItem(engine.inv, 'glitchmas_cracker_factoid', 1);

    assert.equal(seasonsFeature.runPackVerb('glitchmas_cracker_factoid', 'forget', engine, { copy: 0 }), true);
    assert.equal(countItem(engine.inv, 'glitchmas_cracker_factoid'), 0);
    assert.equal(engine.pc.xp, 100);
    assert.ok(CRACKER_FORGET.glitchmas_cracker_factoid.includes(engine.activity.at(-1)));
  });
});
