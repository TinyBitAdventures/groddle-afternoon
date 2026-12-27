/**
 * The trees and animals of someone's model home, on a visit and in its owner's save (own-a-model-home, ours, 2026-12-26;
 * plan K 12 to 15): features/yard-verbs-mp-feature.js. Each home's are named by its number ("m1:patch:0", "m2:a3"), stand on
 * their own spot's ground (the roof's beds lie over the yard), and an act in one lands in no other home.
 *
 * Run: node --test tests/model-home-yard-mp.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Display, FakeEl, fakePixi } from './fake-scene.js';


class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.height = 210; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class Sprite extends Display { constructor(texture) { super(); this.texture = texture; } destroy() { this.destroyed = true; } }
class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } }
const pixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite, Rectangle }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };
globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };

const { yardVerbsMpFeature } = await import('../public/js/features/yard-verbs-mp-feature.js?v=18fc86a4');
const { placeStreet } = await import('../public/js/yard-verbs-mp.js?v=b791bab0');
const { visitSceneTsid } = await import('../public/js/neighbours-mp.js?v=0cbb3115');

const { keepModelHome, modelHomeOf } = await import('../public/js/model-home-rooms.js?v=a8755ffc');
keepModelHome('alakol-large', JSON.parse(readFileSync(join(import.meta.dirname, '../public/assets/home-interiors/alakol-large.json'), 'utf8')));
const spotY = (x) => modelHomeOf('alakol-large').spots.find((s) => s.x === x).y;

const MIN = 60000;
const now = Date.now();
const patch = (id, rx) => ({ id, protoClass: 'proto_patch', endClass: 'patch', rx, wear: 0, placedAt: 1 });
const YARD = (layout) => ({ yard: 'model', layout, items: [patch(1, 1560), patch(2, 2370), patch(3, 1195)], gardens: {}, nextId: 4 });
const tree = (over = {}, classId = 'trant_fruit') => ({ classTsid: 'patch', kind: 'patch', stage: 'tree', since: now - 90 * MIN, dueAt: 0, seedling: null, tree: { classId, grownAt: now - 90 * MIN, lastCycleAt: now, resetAt: now, state: { classTsid: classId, maturity: 8, health: 8, fruitCount: 12, fruitCapacity: 40, harvestsToday: 0, petted: false, watered: false, ...over } } });
const seedling = () => ({ classTsid: 'patch', kind: 'patch', stage: 'seedling', since: now, dueAt: 0, seedling: { trantClass: 'trant_spice', beanClass: 'bean_spice', plantedAt: now, minAt: now + 60 * MIN, maxAt: now + 200 * MIN, upgradeGrowLevel: 0, petted: 1, petters: 1, growLevel: 0, thirdPetAt: 0 } });
const bare = () => ({ classTsid: 'patch', kind: 'patch', stage: 'clean', since: now, dueAt: now + 90 * MIN });
const PLOTS = () => ({ 'patch:0': tree(), 'patch:1': seedling(), 'patch:2': bare() });

/** The site's answer for a model home of Kit's (HomeYard::placeAnimalsView). */
function answer(n, layout = 'alakol-large') {
  const plots = PLOTS();
  const xs = [1560, 2370, 1195];
  return { owner: 7, name: 'Kit', place: `model:${n}`, cult: { ...YARD(layout) }, patches: [], trees: Object.keys(plots).map((k, i) => ({ key: `m${n}:${k}`, rx: xs[i], plot: plots[k] })), animals: [{ id: `m${n}:a3`, classId: 'npc_piggy', x: 200, state: {} }], sticks: [], machines: [], rocks: [], nodes: [], mine: {} };
}

let yard = answer(1);
let asked = [];
let waiting = [];
globalThis.fetch = async (url) => {
  const u = String(url);
  if (/homes\/7\/yard/.test(u)) asked.push(u);
  const body = /homes\/7\/yard/.test(u) ? yard : /homes\/yard/.test(u) ? { acts: waiting } : {};
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(body)), text: async () => '' };
};
const sent = [];
const handlers = {};
const client = { state: 'online', me: { id: 9 }, on: (ev, fn) => { (handlers[ev] ||= []).push(fn); }, send: (t, m) => sent.push({ t, ...m }) };
const hear = (ev, msg) => (handlers[`msg:${ev}`] || []).forEach((fn) => fn(msg));
const registered = new Set();
const slots = {};
const toasts = [];
const ran = [];
const engine = new Proxy({
  mode: 'multiplayer',
  started: true,
  streetTsid: visitSceneTsid(7, 'model', 1),
  PIXI: pixi,
  entityLayer: new Display(),
  register(t) { registered.add(t); return t; },
  unregister(t) { registered.delete(t); },
  query: (k) => (k === 'realtimeClient' ? client : k === 'homeVisitHere' ? { owner: 7, room: 'model', layout: 'alakol-large' } : null),
  toast: (m) => toasts.push(m),
  homeContext: () => ({ inHome: false }),
  executeVerb: (t, verbId) => ran.push(`${t.yardVisit?.id}:${verbId}`),
  streetSlot: (id, tsid) => (slots[`${id}:${tsid}`] ||= {}),
  activeBuffIds: () => ['max_luck'],
  inv: { watering_can: 1, hoe: 1, shovel: 1, bean_plain: 1 },
  pc: { energy: 100, maxEnergy: 100, imaginationUpgrades: [] },
  toolState: {},
  learnedSkills: [],
  worldW: 4500,
  worldLeft: 0,
  platforms: [],
}, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : () => undefined) });

let clock = 0;
/** Ticks the feature until the visit at `tsid` is drawn. */
async function visitAt(tsid) {
  engine.streetTsid = tsid;
  yardVerbsMpFeature.onStreetClear();
  for (let i = 0; i < 60; i += 1) {
    clock += 400;
    yardVerbsMpFeature.onTick(16, clock, engine);
    const v = globalThis.groddleYard?.visit;
    if (v?.tsid === tsid) return v;
    await new Promise((r) => setTimeout(r, 5));
  }
  return null;
}
const asks = () => sent.filter((m) => m.t === 'home_yard').map((m) => `${m.kind}:${m.id}:${m.verb}`);

describe("a visitor in someone's model home", () => {
  it('its trees stand on their own spot\'s ground, the roof\'s too, and are asked for by its number', async () => {
    const visit = await visitAt(visitSceneTsid(7, 'model', 1));
    assert.ok(visit, 'the visit is drawn');
    assert.ok(asked.some((u) => /place=model(:|%3A)1/.test(u)), String(asked));
    const t = visit.trees.get('patch:0');
    assert.deepEqual([t.sprite.x, t.sprite.y], [1560, spotY(1560) + 2]);
    const roof = visit.plots.get('patch:1');
    assert.ok(spotY(2370) < 500, 'a roof bed');
    assert.deepEqual([roof.sprite.x, Math.abs(roof.sprite.y - spotY(2370)) < 10], [2370, true], 'not down in the yard under it');
    assert.ok(visit.animals.get('a3'), 'its animals too');
    sent.length = 0;
    assert.equal(yardVerbsMpFeature.runVerbOverride(t.target, 'harvest', engine), true);
    assert.deepEqual(asks(), ['tree:m1:patch:0:harvest']);
  });

  it("another guest's act in their other model home, or on their street, is not this one's", async () => {
    const visit = await visitAt(visitSceneTsid(7, 'model', 1));
    const { state } = visit.trees.get('patch:0');
    const act = (id, target) => hear('home_yard_acted', { owner: 7, from: { id: 11, name: 'Cy' }, act: { id, kind: 'tree', target, verb: 'water', took: 0, at: Date.now() } });
    act('yd-00000000000000a1', 'm2:patch:0');
    act('yd-00000000000000a2', 'patch:0');
    act('yd-00000000000000a3', 't1:patch:0');
    assert.equal(state.watered, false);
    act('yd-00000000000000a4', 'm1:patch:0');
    assert.equal(state.watered, true);
  });

  it("the owner's save: in that home's Patches alone", () => {
    const keys = ['RH_HOME_MODEL_1', 'RH_HOME_MODEL_2', 'RH_HOME_TREE', 'RH_HOME_APT_1', 'RH_HOME_EXT'];
    for (const k of keys) slots[`patches:${k}`] = { plots: PLOTS() };
    assert.equal(placeStreet('model:2'), 'RH_HOME_MODEL_2');
    const was = Object.fromEntries(keys.map((k) => [k, JSON.stringify(slots[`patches:${k}`])]));
    client.me.id = 7;
    try {
      hear('home_yard_acted', { owner: 7, from: { id: 9, name: 'Bo' }, act: { id: 'yd-00000000000000b1', kind: 'tree', target: 'm2:patch:0', verb: 'harvest', took: 5, at: Date.now() } });
    } finally {
      client.me.id = 9;
    }
    assert.equal(slots['patches:RH_HOME_MODEL_2'].plots['patch:0'].tree.state.fruitCount, 7);
    for (const k of keys.filter((x) => x !== 'RH_HOME_MODEL_2')) assert.equal(JSON.stringify(slots[`patches:${k}`]), was[k], k);
  });
});
