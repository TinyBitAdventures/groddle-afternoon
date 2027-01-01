/**
 * Regression tests for Dec 30 fixes:
 * - #2129: Critical lockout recursion (homeContext -> homeReturnTo -> wayOut -> safeWayOut -> strayExit -> homeContext)
 *   and over-broad defFor(tsid) matching ordinary Ur streets like Pusan Fathom (GUVITGLVQOA3H34).
 * - W313: Energy floor <= checks (neighbours chores, seedling pet, rook stun, verb-rewards) and blocking tool repair while making.
 * - #2103: Summer's Day pool drown trigger wall-to-wall & full depth coverage + reset_bank not crossing left wall.
 * - #2119: Quoin Focus respected in daily-capped quest rooms & puzzle streets while staying exempt in Paradise/Party/Races.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { puzzlesFeature } from '../public/js/features/puzzles-feature.js?v=42f9c73b';
import { questInstancesFeature } from '../public/js/features/quest-instances-feature.js?v=fdd38d67';
import { COLOUR_LEVEL_STREETS, triggerHit } from '../public/js/puzzle-triggers.js?v=7a6034de';
import { PUZZLE_TRIGGER_BOXES } from '../public/js/puzzle-trigger-boxes-data.js?v=7b40e3ae';
import { choreVerb, doChore } from '../public/js/neighbours.js?v=78497bbd';
import { applyVerbReward } from '../public/js/verb-rewards.js?v=10618d62';
import { REPAIR_TEXT, createRepairRunner, repairRows } from '../public/js/tool-repairs.js?v=1ab67e29';
import { bindToolInventory, createToolConditionState, setToolRemaining } from '../public/js/tools.js?v=4c56dd02';
import { quoinFocusFeature } from '../public/js/features/quoin-focus-feature.js?v=86165937';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('#2129: Pusan Fathom lockout recursion & over-broad puzzle return guards', () => {
  it('never recurses when homeContext queries real puzzlesFeature + questInstancesFeature', () => {
    const features = [puzzlesFeature, questInstancesFeature];
    let homeCalls = 0;
    let resolving = false;
    const retLocation = { tsid: COLOUR_LEVEL_STREETS[0], x: 50, y: 50 };
    const engine = {
      streetTsid: 'RH_HOME_EXT',
      street: { label: 'Your Home Street' },
      streetExists: (tsid) => !String(tsid).startsWith('QI_') && tsid !== COLOUR_LEVEL_STREETS[0],
      transientInstance: () => false,
      homeOwned: () => true,
      query(hook, ...args) {
        for (const f of features) {
          if (typeof f[hook] !== 'function') continue;
          const res = f[hook](...args);
          if (res != null) return res;
        }
        return null;
      },
      homeContext() {
        homeCalls += 1;
        if (homeCalls > 20) throw new Error('Infinite recursion in homeContext');
        if (resolving) return { inHome: true, owned: true, returnLocation: retLocation };
        resolving = true;
        try {
          const held = this.query('homeReturnTo', retLocation, this);
          return { inHome: true, owned: true, returnLocation: held || retLocation };
        } finally {
          resolving = false;
        }
      },
    };
    puzzlesFeature.restore(null);
    questInstancesFeature.restore(null);
    const ctx = engine.homeContext();
    assert.ok(ctx.returnLocation?.tsid, 'resolved a returnLocation');
    assert.notEqual(ctx.returnLocation.tsid, COLOUR_LEVEL_STREETS[0], 'healed away from no-exit puzzle');
    assert.notEqual(ctx.returnLocation.tsid, 'RH_HOME_EXT', 'home way out must never point back to Home itself');
    assert.equal(homeCalls, 1, 'strayExit never re-entered homeContext');
  });

  it('leaves ordinary Ur streets with vents/guts (Pusan Fathom GUVITGLVQOA3H34) untouched', () => {
    const pusan = 'GUVITGLVQOA3H34';
    const engine = {
      streetTsid: pusan,
      street: { label: 'Pusan Fathom' },
      streetExists: () => true,
      transientInstance: () => false,
      homeOwned: () => true,
      homeContext: () => ({ inHome: false, owned: true }),
      query: (hook, ...args) => (hook === 'safeWayOut' ? questInstancesFeature.safeWayOut(...args) : null),
    };
    puzzlesFeature.restore(null);
    assert.equal(puzzlesFeature.placeReturnTo(engine), null, 'placeReturnTo ignores ordinary street Pusan Fathom');
    assert.equal(puzzlesFeature.homeReturnTo({ tsid: pusan, x: 100, y: 200 }, engine), null, 'homeReturnTo ignores Pusan Fathom');
  });

  it('game.js guards homeContext re-entrancy and questInstancesFeature.homeTripGate returns { ok: false, msg }', () => {
    const game = read('public/game.js');
    assert.match(game, /let resolvingHomeContext = false;/);
    assert.match(game, /homeOwned: \(\) => homeState\.owned === true/);
    const qi = read('public/js/features/quest-instances-feature.js');
    assert.match(qi, /homeTripGate\(\)\s*\{\s*if \(!run \|\| heldNow\(\)\) return null;\s*return \{ ok: false, msg:/);
  });
});

describe('W313: energy floor <= checks and refusing tool repair while making', () => {
  it('neighbour chores refuse when energy equals chore cost (never spends to 0)', () => {
    const state = { chores: {}, thanked: {} };
    const gardener = { id: 'n1', chore: 'garden' };
    const lanterner = { id: 'n2', chore: 'lanterns' };
    assert.equal(choreVerb(state, gardener, { dayKey: 'd1', energy: 3 }).enabled, false);
    assert.equal(choreVerb(state, gardener, { dayKey: 'd1', energy: 4 }).enabled, true);
    assert.equal(choreVerb(state, lanterner, { dayKey: 'd1', energy: 1 }).enabled, false);
    assert.equal(choreVerb(state, lanterner, { dayKey: 'd1', energy: 2 }).enabled, true);
    const pc = { energy: 3, mood: 50, maxMood: 100, xp: 0, imagination: 0 };
    assert.equal(doChore(state, gardener, pc, { dayKey: 'd1', energy: 3 }).ok, false);
    assert.equal(pc.energy, 3);
  });

  it('applyVerbReward refuses when energy equals cost (leaving >= 1 energy)', () => {
    const pc = { energy: 5, mood: 50, maxMood: 100, xp: 0 };
    assert.equal(applyVerbReward(pc, { energyCost: 5, moodGain: 1, xpGain: 1 }).ok, false);
    assert.equal(pc.energy, 5);
    assert.equal(applyVerbReward(pc, { energyCost: 4, moodGain: 1, xpGain: 1 }).ok, true);
    assert.equal(pc.energy, 1);
  });

  it('repairRows and createRepairRunner refuse while making something', () => {
    const toolState = createToolConditionState();
    bindToolInventory(toolState, { pick: 1, tinkertool: 1 });
    setToolRemaining(toolState, 'pick', 20, { copy: 0 });
    const stacks = [
      { classTsid: 'pick', copy: 0, label: 'Pick', icon: '' },
      { classTsid: 'tinkertool', copy: 0, label: 'Tinkertool', icon: '' },
    ];
    const pc = { energy: 200, energyMax: 200 };
    const learned = ['tinkering_1'];
    const busyRows = repairRows(toolState, stacks, { learned, pc, making: true });
    assert.equal(busyRows[0].reason, REPAIR_TEXT.busyMaking);
    const idleRows = repairRows(toolState, stacks, { learned, pc, making: false });
    assert.equal(idleRows[0].reason, '');

    let idleWhy = '';
    const runner = createRepairRunner({
      state: () => toolState,
      pc: () => pc,
      learned: () => learned,
      hasTinkertool: () => true,
      making: () => true,
      rows: () => busyRows,
      idle: ({ why }) => { idleWhy = why; },
    });
    const res = runner.repair('pick', 0);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'making');
    assert.equal(res.msg, REPAIR_TEXT.busyMaking);
    assert.equal(runner.repairAll(), false);
    assert.equal(idleWhy, REPAIR_TEXT.busyMaking);
  });
});

describe('#2103: Summer\'s Day water drown box covers full wall-to-wall width and pool depth', () => {
  it('drown catches every point in the pool [2005..2822] x [820..1000] and clears swim physics', () => {
    const data = JSON.parse(read('public/assets/content/puzzle-triggers.json'));
    const triggers = data.streets.GNVV9IM8PL4301V.triggers;
    const drown = triggers.find((t) => t.id === 'drown');
    const resetBank = triggers.find((t) => t.id === 'reset_bank');
    assert.ok(drown, 'drown trigger exists');
    assert.ok(drown.onEnter.includes('cant_swim_on') && drown.onEnter.includes('reset_phys'), 'drown resets swim physics');
    for (const x of [2005, 2006, 2010, 2418, 2821, 2822]) {
      for (const y of [825, 870, 950, 1000]) {
        assert.equal(triggerHit(drown, x, y), true, `drown must hit (${x}, ${y})`);
      }
    }
    assert.equal(triggerHit(resetBank, 2006, 750), false, 'reset_bank must not poke past left wall x=2005 into the pool');
    assert.equal(triggerHit(resetBank, 1950, 750), true, 'reset_bank still covers the left bank');
    const boxDrown = PUZZLE_TRIGGER_BOXES.GNVV9IM8PL4301V.find((r) => r[0] === 'drown');
    assert.deepEqual(boxDrown, ['drown', drown.x, drown.y, drown.w, drown.h], 'generated trigger boxes match JSON');
  });
});

describe('#2119: Quoin Focus works in daily-capped quest rooms and puzzle streets', () => {
  it('works when questInstanceHere() is true, stays off in Paradise and Party Spaces, and tints sprites', () => {
    const spr = { alpha: 1, filters: null, destroyed: false };
    const engine = {
      PIXI: { GlProgram: { from: () => ({}) }, GpuProgram: { from: () => ({}) }, UniformGroup: class { constructor(u) { this.uniforms = u; } update() {} }, Filter: class {} },
      pc: { imaginationUpgrades: ['quoin_focus'] },
      quoins: [],
      streetTsid: 'GNVV9IM8PL4301V',
      transientInstance: () => true,
      questInstanceHere: () => true,
      query: () => null,
      save() {},
      setData() {},
    };
    quoinFocusFeature.restore({ ignored: ['mood'] });
    assert.equal(quoinFocusFeature.quoinIgnored({ typeId: 'mood' }, engine), true, 'Summer\'s Day ignores mood quoin');
    assert.equal(quoinFocusFeature.quoinIgnored({ typeId: 'xp' }, engine), null, 'Summer\'s Day collects xp quoin');
    assert.equal(quoinFocusFeature.quoinTint(spr, 'mood', engine), true);
    assert.equal(spr.alpha, 0.7);
    assert.equal(quoinFocusFeature.quoinTint(spr, 'xp', engine), null);
    assert.equal(spr.alpha, 1);

    // Paradise (transientInstance=true, questInstanceHere=false) stays exempt
    const paradise = { ...engine, questInstanceHere: () => false };
    assert.equal(quoinFocusFeature.quoinIgnored({ typeId: 'mood' }, paradise), null);
    quoinFocusFeature.restore(null);
  });
});
