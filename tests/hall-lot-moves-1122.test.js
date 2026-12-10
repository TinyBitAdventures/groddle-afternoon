/**
 * #1122 (R2): a finished Group Hall jumped to the other side of its street after going in and
 * coming out, its shop's boxes with it.
 *
 * The planner (game.js enterStreet) plans the lot only when street-jobs placementGroups asks for it
 * as the street is built, and placementGroups asked only once the row named the hall's owner. That
 * row comes in project_street AFTER the street is built (the server's projects.go; project_world has
 * no hall data), so on the first visit the plan had no spot and syncLot fell back to besidePlayer
 * (360 px right of the player); on the next visit the plan had its spot. Glitch's lot marker stood at
 * one x/y per street (items/group_hall_lot_marker.js, quests/quest.js 1838-1859). Now every hall
 * street online asks the plan for the lot, finished or not, owner known or not, and besidePlayer is
 * the solo hall demo's alone.
 * Run: node --test tests/hall-lot-moves-1122.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=f3aeb113';
import { LOT_PLACEMENT, setHallFeatures } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const ADDINGFOOT = 'GCR10157DMK1L0G'; // hall job 694, the street in #1122
const PLAN_POINT = { x: 1400, y: 900 }; // where the planner puts the lot when asked

describe('#1122 a finished hall lot stands in one place', () => {
  let engine;
  let planned = false; // did placementGroups ask for the lot when the street was built?
  const saved = {};
  const listeners = new Map();
  const emit = (msg) => { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); };
  const ownedRow = (name) => ({ phase: 1, got: {}, mine: {}, held: {}, votes: {}, top: [], count: 2, started: 1, ready: 0, done: Date.now() - 1000, option: '', hall: { claim: 200, minutes: 180, claimed: true, claiming: false, owned: true, until: 0, by: { id: 7, name: 'Bo' }, group: { id: 3, name } } });

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    setHallFeatures?.(true);
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try { return { ok: true, status: 200, json: async () => JSON.parse(read(rel)) }; } catch { return { ok: false, status: 404, json: async () => null }; }
    };
    const client = {
      state: 'online',
      me: { id: 1, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(t) { if (t === 'project_sync') queueMicrotask(() => emit({ t: 'project_world', now: Date.now(), built: { 694: { at: Date.now() - 1000, option: '' } }, rest: {} })); return true; },
    };
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi,
      entityLayer: new Display(), fxLayer: new Display(),
      streetTsid: ADDINGFOOT, street: { tsid: ADDINGFOOT },
      // One long flat floor, nothing on it: only the starting point can move the lot.
      platforms: [{ x1: 0, y1: 900, x2: 6000, y2: 900 }],
      player: { x: 300, y: 900 },
      interactables: [], inv: {}, pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [], unlockedAchievements: ['you_have_papers'],
      param: () => null,
      // As game.js engine.placement: only the groups placementGroups asked for at build time.
      placement: (key) => (key === LOT_PLACEMENT.key && planned ? [{ ...PLAN_POINT }] : []),
      query: (hook, ...args) => (hook === 'realtimeClient' ? client : hook === 'groupHallLevel' ? streetJobsFeature.groupHallLevel(...args) : null),
      register: (t) => t, unregister: (t) => t.sprite?.destroy?.(),
      say() {}, setData() {}, toast() {}, award() {}, playSound() {}, prompt() {}, pushActivity() {}, floatText() {},
      updateHud() {}, refreshPack() {}, save() {}, achievement() {}, grantAchievement() {},
      visitedStreets: () => [ADDINGFOOT],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    // The session started on another street: the world's first word (project_world) is in already.
    streetJobsFeature.onStreetEnter({ tsid: 'LOTHER' }, { ...engine, streetTsid: 'LOTHER', street: { tsid: 'LOTHER' } });
    await wait(5);
    emit({ t: 'project_world', now: Date.now(), built: { 694: { at: Date.now() - 1000, option: '' } }, rest: {} });
  });
  after(() => {
    streetJobsFeature.onStreetClear(engine);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  // game.js buildStreet: the plan first (placementGroups), then onStreetEnter.
  const enter = async (playerX) => {
    streetJobsFeature.onStreetClear(engine);
    engine.player.x = playerX;
    planned = streetJobsFeature.placementGroups({}, engine.street).some((g) => g.key === LOT_PLACEMENT.key);
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
    // The server answers the street's sync (projects.go project_street).
    emit({ t: 'project_street', now: Date.now(), jobs: { 694: ownedRow('Some Group') } });
    streetJobsFeature.onTick(16, Date.now(), engine);
    const lot = streetJobsFeature._state().lot;
    return { planned, x: lot?.x, side: lot?.side, spot: streetJobsFeature.groupHallLotSpot('694') };
  };

  it('stands at the same x on the first visit and on the return from the hall, its door and shop boxes too', async () => {
    const first = await enter(300); // walked in from the street's left end
    const back = await enter(2600); // came out of the hall (hall.lotOut)
    assert.equal(first.planned, true, 'the plan asks for the lot on the first visit, before the owner is known');
    assert.equal(back.planned, true);
    assert.ok(Number.isFinite(first.x));
    assert.equal(first.x, back.x, 'the lot does not move');
    assert.equal(first.side, back.side);
    // The door-return spot (groupHallLotSpot: hall.lotOut, the build party) and the shop's boxes follow it.
    assert.deepEqual(first.spot, back.spot);
    assert.ok(first.spot?.boxes?.length, 'the shop has its boxes');
  });

  it('a street built before anything is known plans the lot too (every hall street online)', () => {
    assert.ok(streetJobsFeature.placementGroups({}, { tsid: ADDINGFOOT }).some((g) => g.key === LOT_PLACEMENT.key));
    assert.ok(!streetJobsFeature.placementGroups({}, { tsid: 'LOTHER' }).some((g) => g.key === LOT_PLACEMENT.key), 'not on a street with no hall');
  });

  it('beside the player is the solo hall demo\'s fallback alone', () => {
    const src = read('js/features/street-jobs-feature.js');
    const body = src.slice(src.indexOf('function lotFallback('), src.indexOf('function floorPoint('));
    assert.match(body, /if \(!mpMode\) return besidePlayer\(engine\);/);
    assert.equal((src.match(/besidePlayer\(engine\);/g) || []).length, 1, 'syncLot no longer reaches for besidePlayer online');
  });
});
