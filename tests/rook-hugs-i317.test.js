/**
 * I317: once in each stun the Rook is open to hugs or to kisses for ten seconds (catalog_buffs.js
 * rook_vulnerability_hug, _kiss); each one from an Emotional Bear on a nearby animal or plant keeps it
 * stunned five seconds longer, within a limit. Online the server counts (rook_waves.go).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ROOK_WAVES, giveLove, loveWindow, planLove, rookCard } from '../public/js/rook-waves.js?v=6e0424ee';
import { applyStrike, createRookAttack, normalizeRookSave, resolveStun, rookClockS, stepRookAttack } from '../public/js/rook-attack.js?v=6b72c65a';
import { serverKey } from '../public/js/rook-mp.js?v=8987f429';
import { rig } from './fixtures/rook-waves-rig.mjs';

const T0 = 1_700_000_000_000;
const stunned = (love) => {
  const a = createRookAttack({ tsid: 'L1', now: T0, heraldMs: 0 });
  for (let i = 0; i < 5; i += 1) resolveStun(a, 8, T0, 'Ur', love);
  assert.equal(a.phase, 'stunned');
  return a;
};

describe('the window, on your own', () => {
  it('opens once, 5 to 20 seconds into the stun, for ten seconds', () => {
    for (const [roll, wait] of [[0, 5000], [0.999999, 20_000]]) {
      const a = stunned({ rng: () => roll, canKiss: true });
      assert.equal(loveWindow(a, T0), null);
      assert.deepEqual(stepRookAttack(a, T0 + wait - 1), []);
      const [ev] = stepRookAttack(a, T0 + wait);
      assert.equal(ev.type, 'window');
      assert.equal(ev.kind, roll ? 'kiss' : 'hug');
      assert.deepEqual(loveWindow(a, T0 + wait), { kind: ev.kind, until: T0 + wait + 10_000 });
      assert.deepEqual(stepRookAttack(a, T0 + wait + 10_000).map((e) => e.type), ['window_end']);
      assert.equal(loveWindow(a, T0 + wait + 10_000), null);
      assert.deepEqual(stepRookAttack(a, T0 + 119_999), [], 'only once');
    }
  });

  it('asks for kisses only from a bear with Lips', () => {
    const a = {};
    planLove(a, T0, { rng: () => 0.9, canKiss: false });
    assert.equal(a.loveKind, 'hug');
  });

  it('adds five seconds each, three at most, each thing once', () => {
    const a = stunned({ rng: () => 0 });
    stepRookAttack(a, T0 + 5000);
    const now = T0 + 6000;
    const give = (key, kind = 'hug') => giveLove(a, { kind, key, now });
    assert.equal(give('npc_piggy:0', 'kiss').ok, false);
    assert.equal(give('npc_piggy:0').ok, true);
    assert.equal(give('npc_piggy:0').ok, false);
    assert.equal(give('npc_piggy:1').ok, true);
    assert.equal(give('trant_bean:0').heldMs, 15_000);
    assert.equal(give('npc_piggy:2').ok, false);
    assert.equal(rookClockS(a, T0), 135);
    assert.equal(giveLove(a, { kind: 'hug', key: 'x', now: T0 + 15_000 }).reason, 'The moment has passed.');
    assert.deepEqual(stepRookAttack(a, T0 + 134_999).map((e) => e.type), ['window_end']);
    assert.deepEqual(stepRookAttack(a, T0 + 135_000).map((e) => e.type), ['stun_recovery']);
    assert.equal(a.loveHeldMs, 0);
  });

  it('is over with the Rook, and a reload in the middle keeps the count', () => {
    const a = stunned({ rng: () => 0 });
    stepRookAttack(a, T0 + 5000);
    giveLove(a, { kind: 'hug', key: 'npc_piggy:0', now: T0 + 6000 });
    const b = normalizeRookSave(JSON.parse(JSON.stringify({ active: a }))).active;
    assert.equal(giveLove(b, { kind: 'hug', key: 'npc_piggy:0', now: T0 + 7000 }).ok, false);
    applyStrike(b, 99_999, T0 + 7000);
    assert.equal(b.phase, 'dead');
    assert.equal(loveWindow(b, T0 + 7000), null);
    assert.equal(normalizeRookSave({ active: { ...a, loveHeldMs: 9e9, loveUsed: Array(50).fill('x') } }).active.loveHeldMs, ROOK_WAVES.loveMaxMs);
  });
});

describe('the card', () => {
  const love = { kind: 'hug', until: T0 + 6500 };
  it('counts down with the hug to give, and says what to do without a bear', () => {
    const c = rookCard({ now: T0, me: 1, love, kit: { bear: true, can: true }, pick: { key: 'npc_piggy:0', label: 'Piggy' } });
    assert.equal(c.text, 'The Rook is vulnerable to hugs! Quick, use your Emo Bear to hug nearby plants and animals');
    assert.equal(c.time, '0:07');
    assert.deepEqual(c.button, { act: 'love', key: 'npc_piggy:0', text: 'Hug the Piggy' });
    const none = rookCard({ now: T0, me: 1, love, kit: { bear: false, can: false } });
    assert.equal(none.button, null);
    assert.match(none.text, /prime the shrine and strike/);
    assert.equal(rookCard({ now: T0, me: 1, love, kit: { can: true }, given: 3, pick: { key: 'a', label: 'b' } }).button, null);
  });
});

describe('online', () => {
  const open = (r, kind = 'hug', extra = {}) => {
    r.fire('msg:rook', { t: 'rook', street: r.tsid, attack: r.attack({ phase: 'stunned', clock: 110_000, stun: 125, window: { kind, in: 10_000 }, held: 0, ...extra }), rooked: { 'npc_piggy:1': { class: 'npc_piggy', doses: 0, by: [], busy: [] } }, down: [], ev: { type: 'window', kind } });
    r.step(500);
  };
  const verbs = (r, i) => (r.feature.decorateVerbs(r.engine.interactables[i], [{ id: 'pet' }], r.engine) || []).map((v) => `${v.id}:${v.enabled ?? ''}`);
  const hugs = (r) => r.sent.filter(([k]) => k === 'rook_hug').map(([, p]) => p);

  it('puts the Hug on the animals that count and asks the server, which charges and answers', () => {
    const r = rig();
    assert.deepEqual(verbs(r, 0), [], 'nothing before the window');
    open(r);
    assert.deepEqual(verbs(r, 0), ['rook_love:true', 'pet:']);
    assert.deepEqual(verbs(r, 1), [], 'a rooked one needs reviving');
    assert.deepEqual(verbs(r, 4), ['rook_love:false', 'pet:'], 'too far');
    assert.equal(r.feature.runVerbOverride(r.engine.interactables[0], 'rook_love', r.engine), true);
    assert.deepEqual(hugs(r), [{ kind: 'hug', key: 'npc_piggy:0' }]);
    assert.equal(r.engine.pc.energy, 500, 'nothing is charged before the server takes it');
    r.fire('msg:rook_you', { t: 'rook_you', why: 'hug', street: r.tsid, energy: -5, kind: 'hug', key: 'npc_piggy:0' });
    assert.equal(r.engine.pc.energy, 495);
    assert.ok(r.lines.includes('You hugged the Piggy.'));
    r.fire('msg:rook', { t: 'rook', street: r.tsid, attack: r.attack({ phase: 'stunned', clock: 115_000, window: { kind: 'hug', in: 9000 }, held: 5000 }), rooked: {}, down: [], ev: { type: 'hug', by: 7, name: 'Ada', kind: 'hug', key: 'npc_piggy:0', add: 5000, held: 5000 } });
    r.step(500);
    assert.equal(r.data.rookHeld, '5000');
    r.feature.runVerbOverride(r.engine.interactables[0], 'rook_love', r.engine);
    assert.equal(hugs(r).length, 1, 'once each');
  });

  it('needs the bear, the Lips for a kiss, and the energy', () => {
    const r = rig();
    open(r, 'kiss');
    assert.deepEqual(verbs(r, 0), []);
    r.engine.emotionalBearUpgrades = () => ['kiss'];
    assert.deepEqual(verbs(r, 0), ['rook_love:true', 'pet:']);
    r.engine.pc.energy = 10;
    assert.deepEqual(verbs(r, 0), ['rook_love:false', 'pet:']);
    r.engine.inv.emotional_bear = 0;
    assert.deepEqual(verbs(r, 0), []);
  });

  it('never sends a key the server can not know', () => {
    assert.deepEqual(['npc_piggy:0', 'trant_bean:ppatch:3', 'npc_butterfly:hab12', '', 'x'].map(serverKey), [true, true, false, false, false]);
  });
});
