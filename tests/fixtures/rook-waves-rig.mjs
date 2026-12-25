/**
 * A stand-in game for the Rook feature online (no Pixi, no page, no server): one street, you (id 7)
 * and Bo (id 8). The feature is one per page, so each rig() starts it on the street again.
 */
import { mock } from 'node:test';
import { rookAttackFeature } from '../../public/js/features/rook-attack-feature.js?v=136066ea';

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

export const TSID = 'LIF12PMQ5121D68';
let page = null;

export function rig() {
  if (!page) {
    let clock = 1_700_000_000_000;
    let tick = 10_000;
    let seat = null;
    mock.method(Date, 'now', () => clock);
    globalThis.PIXI ??= fakePixi();
    const handlers = {};
    const sent = [];
    const lines = [];
    const toasts = [];
    const data = {};
    const slots = {};
    const client = { me: { id: 7 }, state: 'online', street: TSID, players: [{ id: 8, name: 'Bo', x: 500, y: 800 }], on: (k, fn) => { (handlers[k] ||= []).push(fn); }, send: (k, p) => { sent.push([k, p]); return true; } };
    const pig = (n, x) => ({ classId: 'npc_piggy', classIndex: n, label: 'Piggy', sprite: { x, y: 800, vx: 0, anchor: { x: 0.5, y: 1 }, height: 60, tint: 0xffffff } });
    const engine = {
      started: true, mode: 'multiplayer', street: { tsid: TSID, hubId: '27' }, streetTsid: TSID,
      interactables: [pig(0, 420), pig(1, 470), pig(2, 560), pig(3, 640), pig(4, 5000)], player: { x: 400, y: 800, onGround: true, facing: 'right' },
      PIXI: fakePixi(), stage: fakePixi(), fxLayer: fakePixi(), pc: { energy: 500, mood: 500 }, inv: { focusing_orb: 1, emotional_bear: 1 }, camera: { x: 0, y: 0, w: 1280 }, platforms: [],
      inScene: () => false, transientInstance: () => false, homeContext: () => ({ inHome: false }), busy: () => false, acting: () => false,
      param: () => null, playCue: () => Promise.resolve(null), nudgeCamera() {}, setData: (k, v) => { data[k] = v; }, say() {}, save() {}, toast: (m) => toasts.push(m),
      pushActivity: (m) => lines.push(typeof m === 'string' ? m : m.base), playSound() {}, updateHud() {}, refreshPack() {}, achievement() {}, floatText() {},
      emotionalBearUpgrades: () => [],
      seatPlayer: (at) => { seat = { ...at }; return true; }, standPlayer: () => { seat = null; return true; }, playerSeat: () => seat,
      streetSlot: (id) => (slots[id] ||= {}), query: (k) => (k === 'realtimeClient' ? client : null), learnedSkills: [],
    };
    const attack = (extra = {}) => ({ phase: 'build_up', health: 200, maxHealth: 200, stun: 0, maxStun: 125, crowd: 2, wingBeats: 0, clock: 600_000, orbs: [], primed: null, ...extra });
    page = {
      tsid: TSID, engine, client, sent, lines, toasts, data, attack, feature: rookAttackFeature,
      seat: () => seat,
      now: () => clock,
      fire: (k, m) => (handlers[k] || []).forEach((f) => f(m)),
      step(ms) {
        for (let left = ms; left > 0; left -= 500) {
          clock += 500;
          tick += 500;
          rookAttackFeature.onTick(500, tick, engine);
        }
      },
    };
  }
  rookAttackFeature.onStreetClear(page.engine);
  page.client.street = TSID;
  page.lines.length = page.toasts.length = page.sent.length = 0;
  page.engine.emotionalBearUpgrades = () => [];
  page.engine.inv.emotional_bear = 1;
  page.engine.pc.energy = 500;
  page.step(5000); // rook_sync goes out
  return page;
}
