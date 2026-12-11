/**
 * Report #762 (Housing Interior Difference: The Attic), part 1: Levitate in houses.
 * Glitch's Levitate refused only its puzzle rooms (glitch-GameServerJS items/focusing_orb.js 290-306):
 * a house, its yard and a home street were not among them, for the owner or a visitor. The remake
 * refused it on a visit (an entered scene counts as a transient instance: meditation-feature.js
 * verbCtx unfairPlace) and, at your own home, started the buff but never lifted you, because
 * engine.busy() counts home (game.js busy: !ignoreHome && homeIsInstanced()) and liftInAir returned.
 * Austin's ruling (Groddle Calls 28 Nov): Levitate works in houses for owners and visitors, as Glitch.
 * Run: node --test tests/levitate-home-762.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { meditationFeature } from '../public/js/features/meditation-feature.js?v=8f8497de';
import { createInventory } from '../public/js/inventory.js?v=a765eb41';
import { createToolConditionState } from '../public/js/tools.js?v=8e4a8635';

const root = join(import.meta.dirname, '..');
const ORB = join(root, '../glitch-GameServerJS/items/focusing_orb.js');
const LEARNED = ['meditativearts_1', 'meditativearts_2', 'meditativearts_3', 'levitation_1'];

/**
 * An engine where the player stands. `scene`: inside an entered scene (a visit, or a quest room);
 * `ownerHome`: at your own home. busy() answers as game.js does with its options.
 */
function engineAt({ tsid = 'LA5101HF7F429V5', scene = false, ownerHome = false } = {}) {
  return {
    started: true,
    pc: { energy: 80, mood: 50, xp: 0, imagination: 0 },
    inv: createInventory({ focusing_orb: 1 }),
    toolState: createToolConditionState(),
    learnedSkills: LEARNED,
    player: { x: 500, y: 400, vx: 0, vy: 0, onGround: true, pivot: { y: 0 }, height: 96 },
    street: { label: 'A house', hubId: '', hubName: '' },
    streetTsid: tsid,
    param: () => null, setData() {}, toast() {}, pushActivity() {}, updateHud() {}, save() {}, achievement() {},
    // game.js: transientInstance = anyTransientInstance() || engine.inScene() || instanceHold.
    transientInstance: () => scene,
    homeContext: () => ({ inHome: ownerHome }),
    streetExists: () => true, travelGate: () => ({ ok: true }), metabolicGate: () => ({ ok: true }),
    closeMap() {}, acting: () => false,
    busy: ({ ignoreHome = false, ignoreInstance = false } = {}) => (scene && !ignoreInstance) || (ownerHome && !ignoreHome),
    physics: () => ({ jump: 1 }),
  };
}

function levitateVerb(engine) {
  meditationFeature.restore({});
  return (meditationFeature.packVerbs('focusing_orb', engine) || []).find((v) => v.id === 'levitate');
}

/** Space pressed in the air while levitating: the player's vy after it. */
function spaceInAir(engine) {
  const listeners = {};
  const prev = globalThis.window;
  globalThis.window = { addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); } };
  try {
    meditationFeature.init(engine);
    meditationFeature.restore({ levitateUntil: Date.now() + 60_000 });
    engine.player.onGround = false;
    engine.player.vy = 2;
    for (const fn of listeners.keydown || []) fn({ key: ' ', repeat: false });
    return engine.player.vy;
  } finally {
    globalThis.window = prev;
    meditationFeature.restore({});
  }
}

describe('#762: Levitate in houses, as Glitch', () => {
  it('Glitch refused Levitate only in puzzle rooms (focusing_orb.js conditions)', { skip: !existsSync(ORB) && 'no glitch-GameServerJS' }, () => {
    const src = readFileSync(ORB, 'utf8');
    const at = src.indexOf("var required_skill = 'levitation_1';");
    const conditions = src.slice(at, src.indexOf('return {state', src.indexOf("picto_pattern", at)) + 200);
    assert.match(conditions, /is_puzzle/);
    assert.doesNotMatch(conditions, /home|house|pols_/i);
  });

  it('the engine still counts home and scenes as busy (why the lift needs its own options)', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /\(!ignoreHome && homeIsInstanced\(\)\)/);
    // #1160 added the trip home's hold (instanceTripHeld) to the same rule; scenes still count as busy.
    assert.match(game, /transientInstance: \(\) => anyTransientInstance\(\) \|\|[^\n]*engine\.inScene\(\)/);
  });

  it('a visitor with the skill and an Orb may levitate in a house, on any floor, in a Tower and on the home street (fails on v0.80.0)', () => {
    for (const tsid of ['MPH_42_IN', 'MPH_42_IN2', 'MPH_42_T3', 'MPH_42']) {
      const verb = levitateVerb(engineAt({ tsid, scene: true }));
      assert.ok(verb, 'the verb is listed');
      assert.notEqual(verb.enabled, false, `${tsid}: ${verb.reason || ''}`);
    }
  });

  it('a quest room or other instance still refuses it ("unfair advantage")', () => {
    const verb = levitateVerb(engineAt({ tsid: 'LQUEST_ROOM_1', scene: true }));
    assert.equal(verb.enabled, false);
    assert.match(verb.reason, /unfair advantage/);
  });

  it('the owner levitating at home is lifted by Space in the air (fails on v0.80.0)', () => {
    assert.ok(spaceInAir(engineAt({ tsid: 'RH_HOME_INT', ownerHome: true })) < 0, 'Space in the air did not lift the owner at home');
  });

  it('a visitor levitating in the house is lifted by Space in the air (fails on v0.80.0)', () => {
    assert.ok(spaceInAir(engineAt({ tsid: 'MPH_42_IN', scene: true })) < 0, 'Space in the air did not lift the visitor');
  });

  it('a levitation carried into a quest room does not lift there (busy as before)', () => {
    assert.equal(spaceInAir(engineAt({ tsid: 'LQUEST_ROOM_1', scene: true })), 2);
  });
});
