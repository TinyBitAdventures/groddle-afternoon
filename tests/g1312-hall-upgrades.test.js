/**
 * Group Hall upgrades (Austin 2026-12-02: "Let's build it", ours: js/group-hall-upgrades.js). A built
 * hall's street held nothing to do. Now its group builds it up with projects at the hall, as street
 * projects are built: a Community Garden first (a crop bed the members share, as the public gardens
 * are), then a Mining Area (four rocks mined as any street's). quest.js 1866-1870 left job type 4
 * "Group Hall expansion!" empty; Tiny Speck's 2011-06-01 post put Community Gardens in the Group Halls
 * to come; Stoot: "mining areas inside group halls are on the drawing board" (forum ideas/8178).
 *
 * The realtime server runs them (projects.go kind "hallup": the hall owned, the upgrade before it
 * built; gardens.go keeps the bed shut until the garden is built; objects.go lays the rocks out once
 * the mining area is: groddle-afternoon-server group_hall_rooms_test.go).
 *
 * Run: node --test tests/g1312-hall-upgrades.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HALL_UPGRADES, hallLevel, hallUpgradeCounts, hallUpgradeId, hallUpgradeJobs, hallUpgradeOf, hallUpgradeOption } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { ARCHIMEDES_HALL, HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { OPEN_HALL_STREETS, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { isSharedJob, mergeHalls } from '../public/js/street-jobs-mp.js?v=afa4c4b8';
import { jobStatus, normalizeStreetJobState } from '../public/js/street-jobs.js?v=3b80f664';
import { HALL_GARDEN_STREETS, isSharedGardenStreet } from '../public/js/shared-gardens.js?v=df1563ef';
import { projectTable } from '../tools/build-realtime-projects.mjs';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=bb97ad76';
import { groupHallStreetFeature as F, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=6aa4f82b';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

// The group hall work is held back for players (js/group-hall-lot.js HALL_FEATURES, Austin 2026-12-02); these tests turn it on.
setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const HALL = ARCHIMEDES_HALL.tsid;

describe('the upgrades: two projects per built hall, in order', () => {
  const jobs = hallUpgradeJobs();

  it('a Community Garden, then a Mining Area, on each open hall\'s own street', () => {
    assert.deepEqual(HALL_UPGRADES.map((u) => [u.key, u.level]), [['garden', 1], ['mining', 2]]);
    // Lane library408: and the Library beside them (tests/hall-library.test.js).
    assert.deepEqual(Object.keys(jobs).sort(), OPEN_HALL_STREETS.flatMap((j) => [hallUpgradeId(j, 'garden'), hallUpgradeId(j, 'mining'), hallUpgradeId(j, 'library')]).sort());
    for (const [job, hall] of Object.entries(HALL_STREET_JOBS)) {
      const garden = jobs[hallUpgradeId(job, 'garden')];
      const mining = jobs[hallUpgradeId(job, 'mining')];
      assert.equal(garden.kind, 'hallup');
      assert.deepEqual([garden.street, garden.connecting], [hall.tsid, [hall.tsid]]);
      assert.deepEqual([garden.hall, garden.after, mining.after], [job, '', hallUpgradeId(job, 'garden')]);
      assert.equal(hallUpgradeOf(hallUpgradeId(job, 'mining')).upgrade.key, 'mining');
    }
    assert.equal(hallUpgradeOf('hall9999-garden'), null);
    assert.equal(hallUpgradeOf('692'), null);
  });

  it("each costs one phase of Tiny Speck's group hall classes, at the halls' own divisor", () => {
    const catalog = json('assets/content/street-jobs.json');
    const t = projectTable(catalog);
    for (const id of Object.keys(jobs)) {
      const row = t.jobs[id];
      assert.equal(row.kind, 'hallup');
      assert.equal(row.phases.length, 1);
      assert.ok(catalog.halls.classes[row.phases[0].c], row.phases[0].c);
      assert.equal(row.divisor, t.jobs[row.hall].divisor, 'as the hall itself');
      assert.ok(t.classes[`${row.phases[0].c}/${row.divisor}`]);
      assert.deepEqual(row.options, [jobs[id].upgrade]);
    }
    assert.equal(t.jobs['hall692-garden'].phases[0].c, 'job_group_ph4_01c', 'Plant and Certify: talc, peat, Urth Blocks, Fertilidust');
    assert.equal(t.jobs['hall692-mining'].phases[0].c, 'job_group_ph1_02', 'Lay the Turf: metal rock, Urth Blocks, talc');
    assert.equal(t.jobs['hall692-mining'].after, 'hall692-garden');
  });

  it('the level, what each level holds and the option the server names it by', () => {
    const done = new Set();
    assert.equal(hallLevel('692', (id) => done.has(id)), 0);
    done.add('hall692-mining');
    assert.equal(hallLevel('692', (id) => done.has(id)), 0, 'the mining area counts only on the garden');
    done.add('hall692-garden');
    assert.equal(hallLevel('692', (id) => done.has(id)), 2);
    assert.deepEqual(hallUpgradeCounts(0), {});
    assert.deepEqual(hallUpgradeCounts(1), { garden: 1 });
    assert.deepEqual(hallUpgradeCounts(2), { garden: 1, rock_metal_1: 2, rock_dullite_1: 1, rock_beryl_1: 1 });
    assert.deepEqual([0, 1, 2].map(hallUpgradeOption), ['', 'garden', 'mining']);
  });

  it('online, the board merges them onto the hall street; the mining area waits for the garden', () => {
    const catalog = json('assets/content/street-jobs.json');
    mergeHalls(catalog);
    assert.deepEqual(catalog.byStreet[HALL].filter((id) => id.startsWith('hall')), ['hall692-garden', 'hall692-mining', 'hall692-library']);
    assert.equal(isSharedJob(catalog, 'hall692-garden'), true);
    const state = normalizeStreetJobState({ initialized: true });
    assert.equal(jobStatus(state, catalog, 'hall692-garden', Date.now(), { sharedWorld: true }).status, 'open');
    assert.equal(jobStatus(state, catalog, 'hall692-mining', Date.now(), { sharedWorld: true }).status, 'built', 'not offered yet');
    state.jobs['hall692-garden'] = { doneAt: 5 };
    assert.equal(jobStatus(state, catalog, 'hall692-mining', Date.now(), { sharedWorld: true }).status, 'open');
  });

  it('online, a catalog loaded before the hello frame still gains the upgrades once the hello turns the halls on (hallux #1)', () => {
    const catalog = json('assets/content/street-jobs.json');
    setHallFeatures(false);
    try {
      assert.equal(mergeHalls(catalog), true, 'the halls merge at the catalog load');
      assert.deepEqual(Object.keys(catalog.jobs).filter((id) => /^hall\d+-/.test(id)), [], 'no upgrades before the hello');
      setHallFeatures(true);
      assert.equal(mergeHalls(catalog), true, 'the hello turned the halls on: the upgrades merge now');
      assert.deepEqual(catalog.byStreet[HALL].filter((id) => id.startsWith('hall')), ['hall692-garden', 'hall692-mining', 'hall692-library']);
      assert.equal(mergeHalls(catalog), false, 'and only once');
    } finally {
      setHallFeatures(true);
    }
    const src = readFileSync(join(root, 'public/js/features/street-jobs-feature.js'), 'utf8');
    assert.match(src, /msg:project_world', \(msg\) => \{\n\s+clock\(msg\);[\s\S]{0,1200}mergeHalls\(catalog\)/, 'the server answer after the hello merges them');
  });

  it("the garden's bed is shared online, as a public garden's (data/gardens.json keeps it shut until built)", () => {
    assert.deepEqual([...HALL_GARDEN_STREETS].sort(), Object.values(HALL_STREET_JOBS).map((h) => h.tsid).sort());
    for (const t of HALL_GARDEN_STREETS) assert.equal(isSharedGardenStreet(t), true);
  });
});

describe('the hall street grows with its upgrades (multiplayer)', () => {
  let engine;
  let client;
  const data = {};
  const targets = [];
  const entered = [];
  const saved = {};
  const listeners = new Map();
  const emit = (msg) => { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); };
  const ownedRow = { phase: 1, got: {}, mine: {}, held: {}, votes: {}, top: [], count: 2, started: 1, ready: 0, done: Date.now() - 1000, option: '', hall: { claim: 200, minutes: 180, claimed: true, claiming: false, owned: true, until: 0, by: { id: 7, name: 'Bo' }, group: { id: 5, name: 'Ada Pals' } } };

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(read(rel)) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    resetGroupHallStreet();
    client = {
      state: 'online',
      me: { id: 1, name: 'Ada' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(t) { if (t === 'project_sync') queueMicrotask(() => emit({ t: 'project_world', now: Date.now(), built: { 692: { at: Date.now() - 1000, option: '' } }, rest: {} })); return true; },
    };
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: HALL,
      street: { tsid: HALL },
      player: { x: 500, y: 700 },
      interactables: [],
      inv: {},
      pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [],
      unlockedAchievements: ['you_have_papers'],
      param: () => null,
      placement: () => [],
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (typeof streetJobsFeature[hook] === 'function') return streetJobsFeature[hook](...args);
        if (hook === 'myGroupIds') return [5];
        return null;
      },
      register: (t) => { targets.push(t); return t; },
      unregister: (t) => t.sprite?.destroy?.(),
      busy: () => false,
      enter: (tsid, opts) => { entered.push([tsid, opts]); return true; },
      travel() {},
      say() {},
      setData: (k, v) => { data[k] = v; },
      toast() {},
      award() {},
      playSound() {},
      prompt() {},
      pushActivity() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      achievement() {},
      grantAchievement() {},
      visitedStreets: () => [HALL],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
    emit({ t: 'project_street', now: Date.now(), jobs: { 692: ownedRow } });
    streetJobsFeature.onTick(16, Date.now(), engine);
  });

  after(() => {
    streetJobsFeature.onStreetClear(engine);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it("the hall street's board offers the Community Garden first", () => {
    const board = targets.find((t) => t.classId === 'sign_stake' || /Project/.test(String(t.label || '')));
    assert.ok(board, targets.map((t) => t.label).join(' | '));
    assert.equal(board.label, 'Group Hall Project');
    const [verb] = streetJobsFeature.verbsFor(board, engine);
    assert.deepEqual([verb.id, verb.tooltip, verb.enabled], ['view', 'Plant a Community Garden', true]);
  });

  it('level 0: nothing grows or lives on the hall street', () => {
    assert.equal(streetJobsFeature.groupHallLevel('692'), 0);
    assert.deepEqual(F.ecologyOverride({ tsid: HALL }, engine).counts, {});
  });

  it('the garden built: a crop bed, and the street is planned again where you stand', () => {
    entered.length = 0;
    emit({ t: 'project_built', now: Date.now(), job: 'hall692-garden', at: Date.now(), option: 'garden', rest: {} });
    assert.equal(streetJobsFeature.groupHallLevel('692'), 1);
    F.onTick(16, Date.now(), engine);
    assert.deepEqual(entered, [[HALL, { spawnX: 500, spawnY: 700, useTransition: false, quiet: true }]]);
    assert.deepEqual(F.ecologyOverride({ tsid: HALL }, engine).counts, { garden: 1 });
    entered.length = 0;
    F.onTick(16, Date.now(), engine);
    assert.deepEqual(entered, [], 'once');
  });

  it('the mining area built: its rocks too', () => {
    emit({ t: 'project_built', now: Date.now(), job: 'hall692-mining', at: Date.now(), option: 'mining', rest: {} });
    assert.equal(streetJobsFeature.groupHallLevel('692'), 2);
    F.onTick(16, Date.now(), engine);
    assert.equal(entered.length, 1);
    assert.deepEqual(F.ecologyOverride({ tsid: HALL }, engine).counts, hallUpgradeCounts(2));
    assert.equal(streetJobsFeature.groupHallLevel('697'), 0, "Doon Way's hall is its own");
  });
});
