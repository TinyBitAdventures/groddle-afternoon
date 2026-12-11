/**
 * #1106: "Do I have to carry this forever? ... also no Celebrate." The Ancestral Paperweight, Carry That
 * Weight II's reward. Glitch (items/juju_paperweight.js 29-73): Celebrate is a class verb (ok_states
 * in_pack, no quest condition), refused once `this.celebrated` is set on that copy; the copy you dig up
 * goes back to Grandma and the reward (help_juju_bandits_2.js 48) is a new one. A cabinet took it
 * (bag_furniture_cabinet.js canContain 437-444 refuses no quest-item); Drop and Give stay hidden.
 * Before: Celebrate showed only while a Juju quest was under way, one flag for both copies, and the
 * quest-item tag kept it out of cabinets.
 *
 * Run: node --test tests/paperweight-1106.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import '../public/js/features/index.js?v=fe71ccd5'; // the item catalog
import { ITEM_CATALOG } from '../public/js/inventory.js?v=a765eb41';
import { questInstancesFeature as feat } from '../public/js/features/quest-instances-feature.js?v=9a9a4a39';
import { metaOf } from '../public/js/features/home-storage-feature.js?v=1bb7fcda';
import { cabinetRefusal } from '../public/js/home-storage.js?v=12ef7ca1';
import { HUNT_KEY, ITEMS as JUJU_ITEMS } from '../public/js/quest-rooms/juju-camp.js?v=8f713d7d';
import { keepsakeReason } from '../public/js/keepsakes.js?v=371479f9';

const PW = 'juju_paperweight';
const Q1 = 'help_juju_bandits';
const Q2 = 'help_juju_bandits_2';
for (const cls of [PW, 'juju_trowel']) if (!ITEM_CATALOG[cls]) ITEM_CATALOG[cls] = { ...JUJU_ITEMS[cls], icon: '' };

const pc = { mood: 100, maxMood: 200 };
const engine = {
  questState: { active: {}, completed: [Q1, Q2], offers: {} },
  inv: { [PW]: 1 },
  pc,
  mode: 'solo',
  player: { x: 0, y: 0 },
  save() {},
  pushActivity() {},
  floatText() {},
  updateHud() {},
  setData() {},
  param: () => null,
  toast() {},
};
const celebrate = () => feat.packVerbs(PW, engine).find((v) => v.id === 'celebrate');

async function ready() {
  feat.packVerbs(PW, engine);
  for (let i = 0; i < 60 && !celebrate(); i++) await new Promise((r) => setTimeout(r, 25));
}

describe('#1106: Celebrate, a class verb kept per copy (juju_paperweight.js 29-73)', () => {
  it('the reward copy offers Celebrate with no Juju quest under way', async () => {
    await ready();
    const v = celebrate();
    assert.ok(v, 'Celebrate is listed after the chain');
    assert.equal(v.enabled, true);
  });

  it('the dug-up copy\'s celebration leaves the reward copy celebratable; celebrating it refuses a second time', async () => {
    await ready();
    const mem = feat.questMemory(HUNT_KEY, engine, { create: true });
    mem.celebrated = true; // the dug-up copy, celebrated during the hunt
    delete mem.rewardCelebrated;
    assert.equal(celebrate().enabled, true, 'the reward is a new Paperweight');
    const before = pc.mood;
    assert.equal(feat.runPackVerb(PW, 'celebrate', engine), true);
    assert.equal(pc.mood, before - 2, 'juju_paperweight.js 58: lose 2 mood');
    assert.equal(mem.rewardCelebrated, true);
    const again = celebrate();
    assert.equal(again.enabled, false);
    assert.equal(again.reason, 'On second thought, maybe you should just get this back to the Jujus.');
  });

  it('during the hunt the dug-up copy has its own flag', async () => {
    await ready();
    const mem = feat.questMemory(HUNT_KEY, engine, { create: true });
    engine.questState = { active: { [Q2]: {} }, completed: [Q1], offers: {} };
    mem.celebrated = false;
    mem.rewardCelebrated = true;
    assert.equal(celebrate().enabled, true);
    engine.questState = { active: {}, completed: [Q1, Q2], offers: {} };
  });
});

describe('#1106: a cabinet takes the reward Paperweight (bag_furniture_cabinet.js canContain 437-444)', () => {
  it('once Carry That Weight II is done, not before', () => {
    assert.equal(cabinetRefusal(PW, metaOf(PW, engine)), null);
    const during = { questState: { active: { [Q2]: {} }, completed: [Q1] } };
    assert.ok(cabinetRefusal(PW, metaOf(PW, during)), 'the copy Grandma wants back stays in the pack');
    // Every quest item since (tests/cabinet-quest-items.test.js): the Trowel too, once no quest wants it.
    assert.equal(cabinetRefusal('juju_trowel', metaOf('juju_trowel', engine)), null);
  });

  it('its refusal words say so', () => {
    assert.match(keepsakeReason(PW, engine.questState), /It fits in a cabinet or a display box\.$/);
  });
});
