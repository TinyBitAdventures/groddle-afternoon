/**
 * #1171: a member's hall street (job 694) reached without passing its lot street this page (a
 * teleport after a page boot): the server sends hall job 694's owned row only on the lot street
 * (projects.json offer) and the save keeps no shared rows, so street-jobs groupHallOwner('694')
 * stayed null and the Giant's Request board and the mystery seed were never drawn, though the
 * player's own groups list says the hall is theirs and the server holds a growing seed.
 *
 * R5: one fact, one source: every hall feature asks js/group-hall-street.js hallOwnerOf.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=47695b05';
import { hallGoalsFeature as goals } from '../public/js/features/hall-goals-feature.js?v=dcea43b5';
import { gameWeek } from '../public/js/hall-goals.js?v=08ea8319';
import * as hallStreet from '../public/js/group-hall-street.js?v=7f9e97a5';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const SPIKE = join(dirname(fileURLToPath(import.meta.url)), '..');
setHallFeatures(true);
const read = (rel) => readFileSync(join(SPIKE, 'public', rel), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const HALL_ST = 'GA9499BQDPB2P0S';
const GROUP = 59;

describe('#1171 mystery seed on a hall street reached by teleport', () => {
  let engine;
  const listeners = new Map();
  const emit = (msg) => { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); };
  const targets = [];

  before(async () => {
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try { return { ok: true, status: 200, json: async () => JSON.parse(read(rel)) }; } catch { return { ok: false, status: 404, json: async () => null }; }
    };
    const client = {
      state: 'online',
      me: { id: 520, name: 'Ada' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(t) {
        if (t === 'project_sync') queueMicrotask(() => emit({ t: 'project_world', now: Date.now(), built: { 694: { at: Date.now() - 9e6, option: '' }, 'hall694-garden': { at: Date.now() - 5e6, option: '' } }, rest: {} }));
        if (t === 'hall_goals_sync') queueMicrotask(() => emit({ t: 'hall_goals', on: true, group: GROUP, job: '694', week: gameWeek(Date.now()), active: 3, fulfilled: 0, req: null, seed: { stage: 1, planted: Date.now() - 3600e3, stageAt: Date.now() - 600e3, growAt: 0, helpers: 2, tends: { water: [520], fertilize: [], sing: [] }, by: [{ id: 520, name: 'Ada', n: 1 }] }, garden: true, canPlant: false, plantedWeek: true }));
        return true;
      },
    };
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi, entityLayer: new Display(), fxLayer: new Display(),
      streetTsid: HALL_ST, street: { tsid: HALL_ST, bounds: { l: -3000, t: -1000 } }, player: { x: 1950, y: 962 }, platforms: [],
      interactables: [], inv: {}, pc: { level: 10, energy: 500, mood: 100, currants: 0, metabolics: { mood: 100, energy: 100 }, max: { mood: 1000 } },
      learnedSkills: [], unlockedAchievements: [], param: () => null, placement: () => [],
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'groupHallOwner') return streetJobsFeature.groupHallOwner(...args);
        // The site's groups list: the player is a member, and the list names the hall (Groups::answer's hall).
        if (hook === 'myGroupList') return [{ id: GROUP, name: 'Zz Coalition', hall: { job: '694' } }];
        if (hook === 'myGroupIds') return [GROUP];
        return null;
      },
      register: (t) => { targets.push(t); return t; }, unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
      travel() {}, say() {}, setData() {}, toast() {}, award() {}, playSound() {}, prompt() {}, pushActivity() {}, floatText() {}, updateHud() {}, refreshPack() {}, save() {}, achievement() {}, grantAchievement() {},
      visitedStreets: () => [HALL_ST], transientInstance: () => false,
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine); // a page boot (reload / update reload / fresh login): no shared rows
    await projectApi.ready();
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
    // What the server sends on the hall street: its upgrades only (projects.json: job 694 offer = the lot street).
    emit({ t: 'project_street', now: Date.now(), jobs: { 'hall694-garden': { phase: 0, got: {}, mine: {}, done: Date.now() - 5e6 } } });
    goals.restore(null, engine);
    goals.onStreetEnter(engine.street, engine);
    await wait(5);
    for (let i = 0; i < 3; i += 1) goals.onTick(16, Date.now(), engine);
  });

  after(() => { goals._reset(); streetJobsFeature.onStreetClear(engine); });

  it('the hall street gets no owned row for hall job 694 (only its lot street does)', () => {
    assert.equal(streetJobsFeature.groupHallOwner('694'), null, 'no lot street this page: the server row is unknown');
    assert.deepEqual(hallStreet.hallOwnerOf?.(engine, '694'), { owned: true, group: { id: GROUP, name: 'Zz Coalition' }, fromGroups: true });
  });

  it('the server holds a growing seed and the hall is in the player\'s groups list, so the seed stands beside the garden', () => {
    assert.equal(goals._state().goals.get(GROUP)?.seed?.stage, 1, 'the server answered with the seed');
    assert.ok(targets.some((t) => t.hallGoal === 'seed'), 'the mystery seed is drawn on the hall street');
  });

  it('every hall feature asks the one owner lookup, never the server row alone', () => {
    const files = ['hall-goals-feature.js', 'group-hall-shrine-feature.js', 'hall-books-feature.js', 'hall-extras-feature.js', 'group-hall-social-feature.js', 'group-hall-street-feature.js'];
    for (const f of files) {
      const text = read(`js/features/${f}`);
      assert.ok(!/query\?\.\(\s*'groupHallOwner'/.test(text), `${f} reads groupHallOwner itself`);
      assert.match(text, /hallOwnerOf\(/, `${f} uses hallOwnerOf`);
    }
  });
});
