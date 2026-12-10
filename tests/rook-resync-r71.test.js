/**
 * R71 (2026-12-06, a Rook fight on Gaare Grims): online, the page learns the Rook's phase only from
 * the server's messages. A page that missed the one stun_recovery stayed at STUNNED 0:00 with Stun
 * attack locked until the player left the street. When a server clock the page counts down has run
 * out and nothing has come a few seconds later, the page asks again (rook_sync).
 */
import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';

import { rookAttackFeature } from '../public/js/features/rook-attack-feature.js?v=0c5bad89';
import { MP_RESYNC, attackDeadline, attackFromServer, missedEvents, resyncDue } from '../public/js/rook-mp.js?v=57f58ecc';
import { ROOK_TEXT } from '../public/js/rook-attack.js?v=edeac86a';
import { lockedReasonLine } from '../public/js/ui/verb-menu.js?v=c4efbb3b';

const TSID = 'LIF12PMQ5121D68';
const attack = (phase, clock, extra = {}) => ({ phase, health: 200, maxHealth: 200, stun: phase === 'stunned' ? 125 : 0, maxStun: 125, crowd: 2, clock, orbs: [], ...extra });

/** A stand-in for Pixi: every object takes any call, constructor and property (the drawing is not under test). */
function fakePixi() {
  const make = (init) => {
    const kept = { ...(init && typeof init === 'object' ? init : {}) };
    const proxy = new Proxy(function () {}, {
      get(_, key) {
        if (key in kept) return kept[key];
        if (key === Symbol.toPrimitive) return () => 0;
        if (key === 'then' || key === 'destroyed' || typeof key === 'symbol') return undefined;
        if (key === 'children') return (kept[key] = []);
        return (kept[key] = make());
      },
      set(_, key, value) { kept[key] = value; return true; },
      apply() { return proxy; },
      construct(_, args) { return make(args[0]); },
    });
    return proxy;
  };
  return make();
}

// The feature binds the realtime client once per page (a module singleton), so the file shares one page.
let page = null;
function rig() {
  if (page) return page;
  let clock = 1_700_000_000_000;
  mock.method(Date, 'now', () => clock);
  globalThis.PIXI ??= fakePixi();
  const handlers = {};
  const sent = [];
  const data = {};
  const client = { me: { id: 7 }, state: 'online', street: TSID, players: [{ id: 8, name: 'Bo', x: 500, y: 800 }], on: (k, fn) => { (handlers[k] ||= []).push(fn); }, send: (k, p) => { sent.push([k, p]); return true; } };
  const slots = {};
  const engine = {
    started: true, mode: 'multiplayer', street: { tsid: TSID, hubId: '27' }, streetTsid: TSID, interactables: [], player: { x: 400, y: 800 },
    PIXI: fakePixi(), stage: fakePixi(), pc: { energy: 500, mood: 500 }, inv: { focusing_orb: 1 }, camera: { x: 0, y: 0, w: 1280 },
    inScene: () => false, transientInstance: () => false, homeContext: () => ({ inHome: false }), busy: () => false, acting: () => false,
    param: () => null, playCue: () => Promise.resolve(null), nudgeCamera() {}, setData: (k, v) => { data[k] = v; }, say: () => {}, save: () => {}, toast: () => {}, pushActivity: () => {}, playSound() {},
    updateHud() {}, refreshPack() {}, achievement() {}, floatText() {},
    streetSlot: (id) => (slots[id] ||= {}), query: (k) => (k === 'realtimeClient' ? client : null), learnedSkills: ['martial_imagination_1'],
  };
  rookAttackFeature.onStreetClear(engine);
  let tick = 10000;
  const step = (ms) => {
    for (let left = ms; left > 0; left -= 500) {
      clock += 500;
      tick += 500;
      rookAttackFeature.onTick(500, tick, engine);
    }
  };
  step(5000); // the first rook_sync goes out
  const fire = (k, m) => (handlers[k] || []).forEach((f) => f(m));
  const syncs = () => sent.filter(([k]) => k === 'rook_sync').length;
  page = { engine, client, sent, data, step, fire, syncs };
  return page;
}

const stunVerb = (engine) => rookAttackFeature.packVerbs('focusing_orb', engine).find((v) => v.id === 'rook_stun');

describe('R71: a missed Rook broadcast is asked for again', () => {
  it('a missed stun_recovery: the page asks again a few seconds after STUNNED reaches 0:00, then stuns again', () => {
    const { engine, fire, step, syncs } = rig();
    assert.equal(syncs(), 1, 'the arrival sync');
    fire('msg:rook', { street: TSID, snap: true, attack: attack('build_up', 600000), rooked: {} });
    fire('msg:rook', { street: TSID, attack: attack('stunned', 15000), rooked: {}, ev: { type: 'stun', by: 8, stunned: true } });
    assert.equal(stunVerb(engine).enabled, false);
    // The server's stun_recovery never reaches this page.
    step(15000 + MP_RESYNC.graceMs - 1000);
    assert.equal(syncs(), 1, 'not before the grace is up');
    step(1500);
    assert.equal(syncs(), 2, 'asked again once the clock is out and nothing came');
    step(1000);
    assert.equal(syncs(), 2, 'one ask, not one a tick');
    // No answer (the server's rate limit): it asks again after a while.
    step(MP_RESYNC.retryMs);
    assert.equal(syncs(), 3, 'asked again when the first ask got no answer');
    fire('msg:rook', { street: TSID, snap: true, attack: attack('build_up', 590000), rooked: {} });
    const verb = stunVerb(engine);
    assert.equal(verb.enabled, true, verb.reason);
    step(500);
    assert.equal(page.data.rookLast, 'stun_recovery', 'the missed recovery is said once');
    assert.equal(page.data.rookPhase, 'build_up');
    step(20000);
    assert.equal(syncs(), 3, 'a page that is up to date never asks');
  });

  it('the answer replays what was missed, once, and is not an arrival', () => {
    const at = 1000;
    const stunned = attackFromServer(attack('stunned', 1), TSID, at);
    const back = attackFromServer(attack('build_up', 600000), TSID, at);
    assert.deepEqual(missedEvents(stunned, back), ['stun_recovery']);
    assert.deepEqual(missedEvents(attackFromServer(attack('herald', 1), TSID, at), back), ['attack_start']);
    assert.deepEqual(missedEvents(back, attackFromServer(attack('angry', 1000, { angry: 'angry3' }), TSID, at)), ['angry3']);
    assert.deepEqual(missedEvents(back, attackFromServer(attack('departed', 15000), TSID, at)), ['depart']);
    assert.deepEqual(missedEvents(attackFromServer(attack('dead', 1), TSID, at), null), ['clear']);
    assert.deepEqual(missedEvents(back, back), []);
  });

  it('every clock the page counts down is a deadline: the phase, the primed shrine, each orb', () => {
    const at = 1000;
    assert.equal(attackDeadline(attackFromServer(attack('stunned', 120000), TSID, at)), at + 120000);
    assert.equal(attackDeadline(attackFromServer(attack('herald', 30000), TSID, at)), at + 30000);
    assert.equal(attackDeadline(attackFromServer(attack('dead', 15000), TSID, at)), at + 15000);
    const primed = attackFromServer(attack('stunned', 120000, { primed: { by: 8, name: 'Bo', in: 10000 } }), TSID, at);
    assert.equal(attackDeadline(primed), at + 10000);
    const orb = attackFromServer(attack('build_up', 600000, { orbs: [{ by: 8, name: 'Bo', joiners: [], in: 15000 }] }), TSID, at);
    assert.equal(attackDeadline(orb), at + 15000);
    assert.equal(attackDeadline(null), null);
    assert.equal(resyncDue(primed, { now: at + 10000 + MP_RESYNC.graceMs - 1, askedAt: 0 }), false);
    assert.equal(resyncDue(primed, { now: at + 10000 + MP_RESYNC.graceMs, askedAt: 0 }), true);
    assert.equal(resyncDue(primed, { now: at + 10000 + MP_RESYNC.graceMs, askedAt: at + 10000 + MP_RESYNC.graceMs - 1 }), false);
  });
});

describe('R71: a refused Stun attack says why without a hover', () => {
  it('the Focusing Orb\'s card shows the reason line while Stun attack is locked online', () => {
    const { engine, fire } = rig();
    fire('msg:rook', { street: TSID, snap: true, attack: attack('stunned', 120000), rooked: {} });
    const verb = stunVerb(engine);
    assert.equal(verb.enabled, false);
    assert.equal(verb.reason, ROOK_TEXT.stunWait);
    assert.equal(verb.showReason, true);
    const rows = rookAttackFeature.packVerbs('focusing_orb', engine).map((v) => ({ disabled: v.enabled === false, reason: v.reason, showReason: v.showReason }));
    assert.equal(lockedReasonLine(rows), ROOK_TEXT.stunWait);
    fire('msg:rook', { street: TSID, attack: attack('build_up', 600000), rooked: {} });
    assert.equal(lockedReasonLine(rookAttackFeature.packVerbs('focusing_orb', engine).map((v) => ({ disabled: v.enabled === false, reason: v.reason, showReason: v.showReason }))), '');
  });
});
