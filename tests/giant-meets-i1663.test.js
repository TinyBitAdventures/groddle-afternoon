/**
 * I1663: your first gift to a Giant brings its introduction (items/include/shrines.js 593-632): once for each Giant,
 * none after Respect for the Beginnings is done, and none for a Giant you gave to before this.
 * Run: node --test tests/giant-meets-i1663.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';
import { GIANTS_INFO, LOVE_GIANTS, giantMeetsScreen, giantNature } from '../public/js/giant-love.js?v=81bd781e';
import { GIANTS, GIANT_TIPS, createShrineState, takeGiantTip } from '../public/js/shrines.js?v=e87b0c8f';
import { GIANT_QUEST, giantStillToMeet } from '../public/js/quest-offers.js?v=94ec055b';
import { shrineHintFeature as feature } from '../public/js/features/shrine-hint-feature.js?v=a4851ef3';
import { giantsInfoBlock } from '../tools/giants/meets.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SHRINES = new URL('../../glitch-GameServerJS/items/include/shrines.js', import.meta.url);

describe('the words', () => {
  it('the rows are the source\'s', { skip: !existsSync(SHRINES) }, () => {
    assert.ok(read('public/js/giant-love.js').includes(giantsInfoBlock()), 'run node tools/giants/meets.mjs');
  });

  it('all eleven Giants introduce themselves, in words a player may read', () => {
    assert.deepEqual(Object.keys(GIANTS_INFO).sort(), Object.keys(GIANTS).sort());
    for (const giant of LOVE_GIANTS) {
      const s = giantMeetsScreen(giant, GIANT_TIPS[0]);
      assert.ok(s.art.src2x && s.bg && s.early, giant);
      for (const text of [s.title, s.tipBody, ...Object.values(s.meets).flat()]) assert.ok(text && !/[—–]|glitch|<|undefined/i.test(text), `${giant}: ${text}`);
    }
    const pot = giantMeetsScreen('pot', 'A tip');
    assert.deepEqual([pot.title, pot.tipBody, pot.meets.nature], ['Pot (m.)', 'Giant of Prosperity', 'Generous, Gluttonous, and Impatient']);
    assert.deepEqual([pot.meets.heading, pot.meets.traits, pot.meets.tip], ['Pot, Giant of Prosperity', ['Generous', 'Gluttonous', 'Impatient'], 'A tip']);
    assert.match(pot.meets.text, /Do not attempt to munch any giants\. Adherents are known as “Potians”\.$/);
    assert.equal(giantMeetsScreen('ti').title, 'Tii (n/a)');
    assert.equal(giantNature('Cold, Reckoning'), 'Cold and Reckoning');
    for (const bad of ['rook', 'constructor', '', null]) assert.equal(giantMeetsScreen(bad), null);
  });

  it('eleven tips, one an introduction, in turn; an old save\'s place still reads', () => {
    assert.equal(GIANT_TIPS.length, 11);
    for (const tip of GIANT_TIPS) assert.doesNotMatch(tip, /[—–<]|glitch|website/i);
    const state = createShrineState({ giantTipIndex: 9 });
    assert.deepEqual([takeGiantTip(state), takeGiantTip(state), takeGiantTip(state)], [GIANT_TIPS[9], GIANT_TIPS[10], GIANT_TIPS[0]]);
    assert.equal(createShrineState(JSON.parse(JSON.stringify(state))).giantTipIndex, 1);
  });
});

describe('who meets whom', () => {
  const qs = (over = {}) => ({ active: {}, completed: [], ...over });
  it('a first gift, with the quest not taken, waiting or under way', () => {
    assert.equal(giantStillToMeet(qs(), { pot: 0 }, 'pot'), true);
    assert.equal(giantStillToMeet(qs({ offers: { offered: { [GIANT_QUEST]: 5 } } }), {}, 'pot'), true);
    assert.equal(giantStillToMeet(qs({ active: { [GIANT_QUEST]: { progress: { shrine_donated_alph: 1, shrine_donated_pot: 0 } } } }), { alph: 2 }, 'pot'), true);
  });
  it('never a Giant given to before, a step already ticked, or after the quest', () => {
    assert.equal(giantStillToMeet(qs(), { pot: 1 }, 'pot'), false);
    assert.equal(giantStillToMeet(qs({ active: { [GIANT_QUEST]: { progress: { shrine_donated_pot: 1 } } } }), {}, 'pot'), false);
    assert.equal(giantStillToMeet(qs({ completed: [GIANT_QUEST] }), {}, 'pot'), false);
  });
  it('the game asks before the gift counts, and the introduction takes the tier line\'s place, not an Emblem\'s', () => {
    const game = read('public/game.js');
    const fn = game.slice(game.indexOf('function doShrineDonation('), game.indexOf('function shrineToolOpts('));
    assert.ok(fn.indexOf('giantStillToMeet(questState, shrineState.donationsByGiant, giantId)') < fn.indexOf('donateToShrine('));
    assert.ok(fn.indexOf('grantShrineEmblem(target') < fn.indexOf("features.query('giantMeets', giantId, engine)"));
    assert.match(fn, /if \(!emblem && !meeting\) \{/);
  });
});

describe('when it shows', () => {
  const settle = () => new Promise((r) => setTimeout(r, 5));
  /** A page whose screen queue runs at once; `on.held`: a Rook attack or whatever holds quest offers. */
  function page(on = {}) {
    const met = [];
    return {
      started: true, interactables: [], player: null, questState: {}, canvas: { dataset: {} }, on, met, shrineState: createShrineState(), saves: 0,
      param: () => null, query: () => null, save() { this.saves += 1; }, questOffersHeld: () => Boolean(on.held),
      setData: (k, v) => { if (k === 'giantMeets' && v) met.push(v); },
      queueScreen: async (run) => { on.late?.(); await run(); },
    };
  }
  async function tick(engine, at) {
    const real = Date.now;
    Date.now = () => at;
    try { feature.onTick(16, 0, engine); } finally { Date.now = real; }
    await settle();
  }
  beforeEach(() => feature._reset());

  it('at once, through the screen queue, and the tip moves on with it', async () => {
    const engine = page();
    assert.equal(feature.giantMeets('pot', engine), true);
    await settle();
    await tick(engine, Date.now() + 5000);
    assert.deepEqual(engine.met, ['pot']);
    assert.equal(engine.shrineState.giantTipIndex, 1);
    assert.ok(engine.saves > 0);
    assert.equal(feature.giantMeets('rook', engine), null);
  });

  it('waits out a Rook attack, also one begun while it stood in the queue; the shrine answers meanwhile', async () => {
    const t = Date.now();
    const engine = page({ held: true });
    assert.equal(feature.giantMeets('zille', engine), null, 'the shrine gives its own line');
    await tick(engine, t + 1000);
    assert.deepEqual(engine.met, []);
    engine.on.held = false;
    engine.on.late = () => { engine.on.held = true; };
    await tick(engine, t + 2000);
    assert.deepEqual(engine.met, []);
    assert.equal(engine.shrineState.giantTipIndex, 0);
    engine.on.late = null;
    engine.on.held = false;
    await tick(engine, t + 4000);
    await tick(engine, t + 6000);
    assert.deepEqual(engine.met, ['zille'], 'once');
  });
});
