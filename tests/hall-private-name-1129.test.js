/**
 * #1129: a private group's hall. The realtime server names it "A Private Group" for everyone
 * (group_halls.go hallGroup.shown, as Glitch did: quest.js 1849-1854), and its own members read that
 * too on the lot's nameplate, the hall's street, its labels and the projects window. Outsiders still
 * read "A Private Group"; a member now reads their group's own name, from the group list the site
 * already gives them (groups-feature myGroupList). Nothing new leaves the server.
 *
 * Run: node --test tests/hall-private-name-1129.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { memberHallGroup } from '../public/js/group-hall-street.js?v=7f9e97a5';
import { LOT_CLASS, LOT_PLACEMENT, setHallFeatures } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=e44a693e';
import { groupHallStreetFeature as F, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=f451a898';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const HALL = 'GA947SLPDPB22IF';
const DOON = 'GLIF37ASJFE1AVQ';
const PRIVATE = "A Private Group's Group Hall";
const REAL = "Quiet Owls's Group Hall";

describe('memberHallGroup (pure)', () => {
  const shown = { id: 5, name: 'A Private Group' };
  it('a member reads the name their group list has', () => {
    assert.deepEqual(memberHallGroup(shown, [{ id: 9, name: 'Other' }, { id: 5, name: ' Quiet Owls ' }]), { id: 5, name: 'Quiet Owls' });
  });
  it('anyone else keeps the server\'s word', () => {
    assert.equal(memberHallGroup(shown, [{ id: 9, name: 'Other' }]), shown);
    assert.equal(memberHallGroup(shown, []), shown);
    assert.equal(memberHallGroup(shown, null), shown, 'before the list has come');
    assert.equal(memberHallGroup(shown, [{ id: 5, name: '' }]), shown, 'a blank name in the list changes nothing');
    assert.equal(memberHallGroup(null, [{ id: 5, name: 'Quiet Owls' }]), null);
  });
});

describe('#1129 a private group\'s hall on Doon Way (multiplayer)', () => {
  let engine;
  let client;
  let groups = null;
  let list = null;
  const data = {};
  const toasts = [];
  const trips = [];
  const targets = [];
  const saved = {};
  const listeners = new Map();
  const emit = (msg) => { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); };
  // The server's row for hall 697, owned by a private group (group_halls.go hallJSON sends the shown name).
  const ownedRow = { phase: 1, got: {}, mine: {}, held: {}, votes: {}, top: [], count: 2, started: 1, ready: 0, done: Date.now() - 1000, option: '', hall: { claim: 200, minutes: 180, claimed: true, claiming: false, owned: true, until: 0, by: { id: 7, name: 'Bo' }, group: { id: 5, name: 'A Private Group' } } };
  const lotTarget = () => targets.filter((t) => t.classId === LOT_CLASS).at(-1);
  const built = [];
  let builtAnswer = null;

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
      me: { id: 1, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(t) { if (t === 'project_sync') queueMicrotask(() => emit({ t: 'project_world', now: Date.now(), built: { 697: { at: Date.now() - 1000, option: '' } }, rest: {} })); return true; },
    };
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: DOON,
      street: { tsid: DOON },
      player: { x: 500, y: 900 },
      interactables: [],
      inv: {},
      pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [],
      unlockedAchievements: ['you_have_papers'],
      param: () => null,
      placement: (key) => (key === LOT_PLACEMENT.key ? [{ x: 1400, y: 960 }] : []),
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'groupHallOwner') return streetJobsFeature.groupHallOwner(...args);
        if (hook === 'myGroupIds') return groups;
        if (hook === 'myGroupList') return list;
        if (hook === 'hallBuilt') return (built.push(args[0]), builtAnswer);
        return null;
      },
      register: (t) => { targets.push(t); return t; },
      unregister: (t) => t.sprite?.destroy?.(),
      travel: (tsid, meta) => trips.push([tsid, meta]),
      say() {},
      setData: (k, v) => { data[k] = v; },
      toast: (t) => toasts.push(t),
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
      visitedStreets: () => [DOON],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
    emit({ t: 'project_street', now: Date.now(), jobs: { 697: ownedRow } });
    streetJobsFeature.onTick(16, Date.now(), engine);
  });

  after(() => {
    streetJobsFeature.onStreetClear(engine);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  const as = async (ids, rows) => {
    groups = ids;
    list = rows;
    streetJobsFeature.onTick(16, Date.now(), engine);
    await wait(1);
  };

  it('an outsider reads "A Private Group" everywhere the hall is named', async () => {
    await as([9], [{ id: 9, name: 'Other' }]);
    assert.equal(engine.query('groupHallOwner', '697').group.name, 'A Private Group');
    const street = { tsid: HALL };
    F.prepareStreet(street, engine);
    assert.equal(street.label, PRIVATE);
    assert.equal(lotTarget().label, PRIVATE);
    assert.equal(streetJobsFeature._state().lot.owner, 'A Private Group');
  });

  it('a member reads the group\'s own name: the lot\'s nameplate, the hall query, the trip in and the hall street', async () => {
    await as([9, 5], [{ id: 9, name: 'Other' }, { id: 5, name: 'Quiet Owls' }]);
    assert.deepEqual(engine.query('groupHallOwner', '697'), { owned: true, group: { id: 5, name: 'Quiet Owls' } });
    assert.equal(lotTarget().label, REAL, 'the lot respawns under its new name');
    assert.equal(streetJobsFeature._state().lot.owner, 'Quiet Owls');
    trips.length = 0;
    assert.equal(streetJobsFeature.runVerb(lotTarget(), 'enter', engine), true);
    assert.equal(trips[0]?.[1]?.label, REAL);
    // The hall street's name (its arrival line and hut sign read the same query, group-hall-street-feature groupName).
    const street = { tsid: HALL };
    F.prepareStreet(street, engine);
    assert.equal(street.label, REAL);
  });

  it('leaving the group (the list without it) goes back to "A Private Group"', async () => {
    await as([9], [{ id: 9, name: 'Other' }]);
    assert.equal(lotTarget().label, PRIVATE);
    assert.equal(engine.query('groupHallOwner', '697').group.name, 'A Private Group');
  });

  it('the server row itself is never rewritten (what goes back or to others stays the server\'s word)', () => {
    assert.equal(streetJobsFeature._state().state.jobs['697'].hall.group.name, 'A Private Group');
  });
});
