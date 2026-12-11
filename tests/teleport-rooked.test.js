/**
 * Lane tphard (Austin 2026-12-09, "match Glitch"): every teleport waits out a Rook attack, not only a
 * summons. GSJS players/inc_teleportation.js teleportation_can_teleport 288-293, which every jump
 * asks (a Teleportation Point, the Map's Teleport Here, a script, and can_summon 730):
 *
 *   if (this.isRooked() || this.buffs_has('rooked_recovery')){
 *       return { ok: 0, error: "You are still under the effects of a Rook attack." };
 *   }
 *
 * isRooked() is the player's own rooked state (items/include/rook.js 9-11, the "rooked" buff,
 * 52-53), and the Rook Recovery that follows it. The words are the summons refusal's own
 * (js/teleportation.js SUMMON_CHECK_TEXT.rooked).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUMMON_CHECK_TEXT,
  TELEPORT_TEXT,
  canMapTeleport,
  canSummon,
  canTeleport,
  createTeleportState,
  useScript,
} from '../public/js/teleportation.js?v=9a658c3c';
import { teleportationFeature } from '../public/js/features/teleportation-feature.js?v=e0002ac5';

const T5 = ['teleportation_1', 'teleportation_2', 'teleportation_3', 'teleportation_4', 'teleportation_5'];
const target = { tsid: 'GA9TARGET', label: 'Somewhere', hubId: '27' };
const ctx = (over = {}) => ({ learned: T5, energy: 100, tank: 100, currentTsid: 'GA9HERE', visited: true, now: 1000, ...over });
const ROOK = 'You are still under the effects of a Rook attack.';

test('the summons refusal and every teleport say the same words (inc_teleportation.js 290)', () => {
  assert.equal(SUMMON_CHECK_TEXT.rooked, ROOK);
  assert.equal(TELEPORT_TEXT.rooked, ROOK);
});

test('a Teleportation Point, the Map and a script all wait out a Rook attack', () => {
  const s = createTeleportState();
  assert.deepEqual(canTeleport(s, target, ctx({ rooked: true })), { ok: false, error: ROOK });
  assert.equal(canMapTeleport(s, target, ctx({ rooked: true })).error, ROOK);
  const script = { destination: target, imbued: true };
  assert.equal(useScript(s, script, ctx({ rooked: true })).error, ROOK);
  assert.equal(canSummon(s, ctx({ rooked: true })).error, ROOK);
  // Without the Rook, all go.
  assert.equal(canTeleport(s, target, ctx()).ok, true);
  assert.equal(canMapTeleport(s, target, ctx()).ok, true);
  assert.equal(useScript(s, script, ctx()).ok, true);
});

test('the game asks both Rook buffs, Rooked! and Rook Recovery, before every jump', () => {
  const buffs = new Set();
  const toasts = [];
  const engine = {
    started: true,
    mode: 'solo',
    streetTsid: 'GA9HERE',
    street: { label: 'Here', hubId: '27' },
    pc: { energy: 100 },
    learnedSkills: T5,
    param: () => null,
    setData() {},
    save() {},
    updateHud() {},
    closeMap() {},
    toast: (t) => toasts.push(t),
    hasBuff: (b) => buffs.has(b),
    query: () => null,
    homeContext: () => ({}),
    transientInstance: () => false,
    streetExists: () => true,
    visitedStreets: () => [target.tsid],
    travelGate: () => ({ ok: true }),
  };
  const map = () => teleportationFeature.mapTeleport('check', target, engine);
  assert.equal(map().ok, true);
  for (const buff of ['rooked', 'rooked_recovery']) {
    buffs.clear();
    buffs.add(buff);
    assert.equal(map().error, ROOK, buff);
    assert.equal(teleportationFeature.teleportSummon('check', {}, engine).error, ROOK, buff);
  }
});
