/**
 * The stunned badge's hint (Austin 2026-12-07, R71: players read STUNNED and its 2:00 as a cooldown):
 * while the Rook is stunned the badge says what to do, and a player who can't start an orb hears what
 * they can still do. Glitch's badge had only the head and the timer (inventions rook-stunned-hint).
 */
import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';

import { rookAttackFeature } from '../public/js/features/rook-attack-feature.js?v=7c8c9691';
import { ROOK_TEXT, rookBadgeHint } from '../public/js/rook-attack.js?v=edeac86a';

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
    streetSlot: (id) => (slots[id] ||= {}), query: (k) => (k === 'realtimeClient' ? client : null), learnedSkills: [],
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

describe('the stunned badge says what to do', () => {
  it('names the move while stunned, nothing in other phases', () => {
    const a = (phase, health = 100) => ({ phase, health });
    assert.equal(rookBadgeHint(a('stunned')), 'Prime the shrine and strike!');
    assert.equal(rookBadgeHint(a('stunned'), { needsMartial: true }), "Prime the shrine and strike!\nNo Martial Imagination? Join someone's orb, or strike a shrine someone else primed.");
    for (const p of ['herald', 'build_up', 'angry', 'dead', 'departed']) assert.equal(rookBadgeHint(a(p)), '', p);
    assert.equal(rookBadgeHint(a('stunned', 0)), '', 'not once the Rook is beaten');
    assert.equal(rookBadgeHint(null), '');
    assert.equal(ROOK_TEXT.stunnedHint, 'Prime the shrine and strike!');
  });

  it('online, the badge shows it, with the extra line only for a player without Martial Imagination', () => {
    const { engine, fire, step, data } = rig();
    fire('msg:rook', { street: TSID, attack: attack('stunned', 120000), rooked: {} });
    step(1000);
    assert.equal(data.rookHint, `${ROOK_TEXT.stunnedHint}\n${ROOK_TEXT.stunnedHintNoMartial}`);
    engine.learnedSkills = ['martial_imagination_1'];
    step(500);
    assert.equal(data.rookHint, ROOK_TEXT.stunnedHint);
    fire('msg:rook', { street: TSID, attack: attack('build_up', 600000), rooked: {} });
    step(500);
    assert.equal(data.rookHint, '');
  });

});
