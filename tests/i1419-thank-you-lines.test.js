/**
 * I1419: the original words when you tend animals and trees, the gains after them as before
 * (npc_piggy.js 1581 and 1614, include/trants.js 69, 149 and 308, wood_tree.js 1020, item.js 26-37, piglet.js 256).
 * Run: node --test tests/i1419-thank-you-lines.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ordinaryItems, runVerb } from '../public/content.js?v=f94b4f70';
import { createTrantState } from '../public/js/trants.js?v=b9577da7';
import { createToolConditionState } from '../public/js/tools.js?v=4c56dd02';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';

const pc = () => ({ energy: 300, mood: 40, imagination: 0, xp: 0 });
const skills = { learned: ['animalkinship_1', 'animalkinship_2'] };
const rng = () => 0.5;

describe('trees thank you', () => {
  for (const classId of ['trant_bubble', 'trant_egg', 'wood_tree']) {
    it(classId, () => {
      const inv = { watering_can: 1 };
      const ctx = { pc: pc(), inv, tools: createToolConditionState(), skills: { learned: ['light_green_thumb_1'] }, rng };
      const fresh = () => ({ classId, state: classId === 'wood_tree' ? { maturity: 3 } : createTrantState(classId, { fruitCount: 20 }) });
      const pet = runVerb(fresh(), 'pet', ctx);
      assert.equal(pet.ok, true);
      assert.match(pet.effects.activityLine, /^Thanks for petting! -\d+ energy, /);
      assert.ok(pet.effects.activityLine.includes(`${pet.effects.energy} energy`));
      const water = runVerb(fresh(), 'water', ctx);
      assert.equal(water.ok, true, water.msgs.join('|'));
      assert.match(water.effects.activityLine, /^Thanks for watering! -\d+ energy, /);
    });
  }

  it('a harvest: "Harvested!" and the fruit counted after it', () => {
    const inv = {};
    const r = runVerb({ classId: 'trant_bubble', state: createTrantState('trant_bubble', { fruitCount: 20 }) }, 'harvest', { pc: pc(), inv, skills: { learned: [] }, rng });
    assert.equal(r.ok, true);
    assert.match(r.effects.activityLine, new RegExp(`^Harvested! -\\d+ energy, .*\\+${inv.plain_bubble} Plain Bubbles\\.$`));
  });
});

describe('animals', () => {
  it('a Piggy: petted, then "Piggy likes that!" with the meat in words and in the pack once', () => {
    const target = { classId: 'npc_piggy', state: {} };
    const inv = {};
    const player = pc();
    assert.match(runVerb(target, 'pet', { pc: player, inv, skills, rng }).effects.activityLine, /^You petted a Piggy\. -\d+ energy, /);
    const r = runVerb(target, 'nibble', { pc: player, inv, skills, rng });
    assert.match(r.effects.activityLine, new RegExp(`^You nibbled a Piggy\\. Piggy likes that! He gives you ${inv.meat} meat\\. -\\d+ energy, `));
    assert.doesNotMatch(r.effects.activityLine, /\+\d+ Meat/);
    assert.deepEqual(ordinaryItems(r.effects), { meat: inv.meat }, 'the float over the Piggy keeps its amount');
  });
  it('no player-facing dash', () => {
    const r = runVerb({ classId: 'npc_chicken', state: {} }, 'squeeze', { pc: pc(), inv: {}, skills, rng });
    assert.match(r.effects.activityLine, /^You (squeezed|tried to squeeze) a Chicken\./);
    assert.doesNotMatch(r.effects.activityLine, /[–—]/);
  });
});

describe('the grown up line', () => {
  it('one log line with its gain, though the notice says it too', () => {
    const n = createNotifier({});
    const line = 'You fed a Piglet. It grew into a Piggy!';
    n.activity({ base: line, effects: { xp: 2 } });
    n.notice(line, { ms: 2600 });
    assert.equal(n.entries.length, 1);
    assert.equal(n.entries[0].text, `${line} +2 iMG.`);
    assert.equal(n.notices.length, 1);
  });
});
