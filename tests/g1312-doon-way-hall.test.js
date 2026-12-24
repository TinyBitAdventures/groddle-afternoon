/**
 * G1312, second hall (Austin 2026-12-02): Doon Way's Group Hall (job 697) has its own street, open
 * to its group's members from the hall's lot. Before, a group that owned it heard "This hall's
 * street isn't open yet. It will open in a later update." (group-hall-lot.js OWNED_TEXT.closed)
 * every time it used the lot. Glitch: the finished hall job's target street (LA947SLPDPB22IF) was
 * named after the group and let in its members only (quest.js 1831-1863, inc_pols.js
 * pols_canEnter 286-349, inc_houses.js 500). No hall street survives, so it is laid by
 * Archimedes Acres's rules (js/group-hall-street.js): a street of the hall's own hub (Groddle
 * Forest) with one signpost on its upper ledge at the left, here Verdant Green, the Community
 * Machine Room hut with its roof and ladder.
 *
 * The realtime server's gate is generic (groddle-afternoon-server group_hall_streets.go: every
 * kind "hall" job's street in data/projects.json, 697 included).
 *
 * Run: node --test tests/g1312-doon-way-hall.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DOON_LAYOUT, DOON_TEMPLATE_TSID, DOON_WAY_HALL, HALL_STREET_JOBS, hallStreetEcology, hallStreetJob } from '../public/js/group-hall-street.js?v=22ed396c';
import { LOT_CLASS, LOT_PLACEMENT, OWNED_TEXT, hallStreetOpen, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { HALL_TEXT } from '../public/js/street-jobs-mp.js?v=89d02e94';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=766d7f44';
import { groupHallStreetFeature as F, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=a4c69a28';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=e9221d85';
import { ladderTopDeck } from '../public/js/street-model.js?v=4ded635c';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

// The group hall work is held back for players (js/group-hall-lot.js HALL_FEATURES, Austin 2026-12-02); these tests turn it on.
setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const catalog = json('assets/content/street-jobs.json');
const index = json('assets/streets/index.json');
const HALL = 'GA947SLPDPB22IF';
const DOON = 'GLIF37ASJFE1AVQ';
const VERDANT = 'GCR10S7GVKJ1ABI';

describe("Doon Way's hall street (js/group-hall-street.js, tools/build-rebuilt-rooms.mjs)", () => {
  const street = json(`assets/streets/${HALL}.json`);
  const template = json(`assets/streets/${VERDANT}.json`);
  const mg = street.layers.find((l) => l.name === 'middleground');

  it("is hall job 697's own target street, beside Doon Way, open from its lot", () => {
    assert.equal(catalog.halls.jobs['697'].street, HALL);
    assert.equal(catalog.halls.jobs['697'].connecting[0], DOON);
    assert.equal(DOON_WAY_HALL.tsid, HALL);
    assert.equal(DOON_WAY_HALL.lot, DOON);
    assert.equal(HALL_STREET_JOBS['697'], DOON_WAY_HALL);
    assert.equal(hallStreetOpen('697'), true);
    assert.equal(hallStreetJob(HALL), '697');
    assert.equal(hallStreetJob(`L${HALL.slice(1)}`), '697');
    assert.equal(index.streets[HALL].file, `assets/streets/${HALL}.json`);
    assert.equal(index.streets[HALL].hubName, 'Groddle Forest');
    assert.equal(street.hubId, '56');
  });

  it('is laid by the first hall\'s rules: Verdant Green, the one Groddle Forest street with a single signpost on its upper ledge at the left', () => {
    assert.equal(DOON_TEMPLATE_TSID, VERDANT);
    const forest = Object.entries(index.streets).filter(([, r]) => r.hubId === '56' && !r.reconstructed);
    const oneUpperLeft = forest.filter(([t]) => {
      const s = json(`assets/streets/${t}.json`);
      const signs = s.signposts.filter((p) => !p.hidden);
      return signs.length === 1 && signs[0].x < s.bounds.l + 400 && signs[0].y < -200;
    }).map(([t]) => t);
    assert.deepEqual(oneUpperLeft, [VERDANT]);
    for (const p of template.platforms) assert.ok(street.platforms.some((q) => q.id === p.id && q.x1 === p.x1 && q.y2 === p.y2), p.id);
    assert.deepEqual(street.layers.map((l) => l.name), template.layers.map((l) => l.name));
    assert.deepEqual(street.bounds, template.bounds);
  });

  it('has one signpost, on that ledge, back to Doon Way, landing on its floor', () => {
    assert.equal(street.signposts.length, 1);
    const [sign] = street.signposts;
    assert.equal(sign.id, DOON_LAYOUT.signId);
    assert.deepEqual(sign.connects, [{ tsid: `L${DOON.slice(1)}`, label: 'Doon Way', hub_id: '56', arrive: { ...DOON_WAY_HALL.lotOut } }]);
    const lot = json(`assets/streets/${DOON}.json`);
    assert.ok(arrivalInTarget(lot, DOON_WAY_HALL.lotOut.x + lot.bounds.l, DOON_WAY_HALL.lotOut.y + lot.bounds.t - 4)?.snapped);
    const at = arrivalInTarget(street, DOON_WAY_HALL.inside.x + street.bounds.l, DOON_WAY_HALL.inside.y + street.bounds.t - 4);
    assert.ok(at?.snapped, 'you land on the floor');
    assert.ok(Math.abs(DOON_WAY_HALL.inside.x + street.bounds.l - sign.x) < 150, 'beside the signpost');
  });

  it('has the Community Machine Room hut clear of the trees, a roof to stand on and a ladder up to it', () => {
    const hut = mg.decos.find((d) => d.sprite === 'community_machine_room_ext');
    assert.ok(hut);
    const roof = street.platforms.find((p) => p.id === 'plat_group_hall_roof');
    assert.equal(roof.y1, hut.y - 353);
    const [ladder] = street.ladders;
    assert.ok(ladder.x > roof.x1 && ladder.x < roof.x2);
    assert.equal(ladderTopDeck(street.platforms, ladder.x, ladder.y - ladder.h, ladder.y), roof.y1, 'Up at the ladder\'s top steps onto the roof');
    assert.ok(ladder.y > -60 && ladder.y < -20, `the ladder's foot on the lower path (${ladder.y})`);
    // No tree's trunk stands inside the hut (each tree deco's middle is its trunk).
    for (const d of mg.decos.filter((x) => /^tree_(coniferous|stack_(base|trunk))/.test(x.sprite))) {
      assert.ok(Math.abs(d.x - hut.x) > hut.w / 2 + 40, `${d.sprite} at ${d.x}`);
    }
    // In front of the ground strips and the back bank's bushes; the ladder in front of everything.
    for (const d of mg.decos.filter((x) => /^dirt_platform|^bush_3/.test(x.sprite))) assert.ok(d.z < hut.z, `${d.sprite} ${d.z}`);
    const rungs = mg.decos.filter((d) => String(d.id || '').startsWith('deco_group_hall_ladder_'));
    assert.equal(rungs.length, 7);
    assert.ok(Math.min(...rungs.map((d) => d.z)) > Math.max(...mg.decos.filter((d) => !rungs.includes(d)).map((d) => d.z)));
  });

  it('has nothing living or growing on it', () => {
    assert.deepEqual(hallStreetEcology(HALL).counts, {});
    assert.equal(hallStreetEcology(DOON), null);
  });
});

describe('the lot on Doon Way, once a group owns the hall (multiplayer)', () => {
  let engine;
  let client;
  let groups;
  // The site's group list (groups-feature myGroupList, #1129): a member's carries the group's own name; null until it comes.
  let list = null;
  const data = {};
  const toasts = [];
  const trips = [];
  const targets = [];
  const saved = {};
  const listeners = new Map();
  const emit = (msg) => { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); };
  // The server's row for hall 697 (projects.go rowJSON, group_halls.go hallJSON), finished and owned by a private group.
  const ownedRow = { phase: 1, got: {}, mine: {}, held: {}, votes: {}, top: [], count: 2, started: 1, ready: 0, done: Date.now() - 1000, option: '', hall: { claim: 200, minutes: 180, claimed: true, claiming: false, owned: true, until: 0, by: { id: 7, name: 'Bo' }, group: { id: 5, name: 'A Private Group' } } };
  // The lot standing now (#1129: it respawns under a member's own name for the group).
  const target = () => targets.filter((t) => t.classId === LOT_CLASS && !t.sprite?.destroyed).at(-1);
  const outsider = () => {
    groups = [9];
    list = [{ id: 9, name: 'Other Club' }];
    streetJobsFeature.onTick(16, Date.now(), engine);
  };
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

  it("to someone outside the group, names it \"A Private Group\" over the lot and no longer says the hall's street isn't open", () => {
    outsider();
    assert.equal(streetJobsFeature._state().lot?.jobId, '697');
    const lot = target();
    assert.equal(lot?.label, "A Private Group's Group Hall", 'the lot, named as the server names a private group');
    assert.notEqual(lot.subtitle, OWNED_TEXT.closed);
    assert.equal(lot.subtitle, HALL_TEXT.openStreet);
  });

  it('a member uses the lot (reading their group\'s own name, #1129): Enter Hall is first with Enter Backyard right below it, and it walks them in beside the hall\'s signpost', () => {
    groups = [9, 5];
    list = [{ id: 9, name: 'Other Club' }, { id: 5, name: 'Quiet Owls' }];
    streetJobsFeature.onTick(16, Date.now(), engine);
    trips.length = 0;
    toasts.length = 0;
    const verbs = streetJobsFeature.verbsFor(target(), engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.tooltip, v.enabled]), [
      ['enter', 'Enter Hall', "Go into Quiet Owls's Group Hall", true],
      ['enter_backyard', 'Enter Backyard', "Go straight to the backyard of Quiet Owls's Group Hall", true],
    ]);
    assert.equal(streetJobsFeature.runVerb(target(), 'enter', engine), true);
    assert.deepEqual(trips, [[HALL, { label: "Quiet Owls's Group Hall", arrive: { ...DOON_WAY_HALL.inside }, via: 'door' }]]);
    assert.ok(!toasts.includes(`${OWNED_TEXT.name('A Private Group')}. ${OWNED_TEXT.closed}`), toasts.join(' | '));
    assert.equal(F.travelGate(HALL, engine, {}), null, 'the Map and teleports let a member in too');
  });

  it('finished while you watch: the members\' card is asked for, a party goes off over the lot, and only others get the toast (hallux #7)', () => {
    toasts.length = 0;
    builtAnswer = true;
    emit({ t: 'project_built', now: Date.now(), job: '697', at: Date.now(), hall: { group: { id: 5, name: 'A Private Group' } } });
    assert.deepEqual(built.at(-1), { job: '697', group: { id: 5, name: 'A Private Group' } });
    assert.ok(Number(data.streetJobLotParty) > 0, 'the party over the lot');
    assert.deepEqual(toasts, [], 'a member has the card instead');
    builtAnswer = null;
    emit({ t: 'project_built', now: Date.now(), job: '697', at: Date.now(), hall: { group: { id: 5, name: 'A Private Group' } } });
    assert.equal(toasts.length, 1, 'anyone else hears whose hall it is');
    streetJobsFeature.onTick(16, Date.now() + 5000, engine);
  });

  it("someone outside the group sees the door shut and why, before trying it (hallux #9)", () => {
    outsider();
    const verbs = streetJobsFeature.verbsFor(target(), engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.enabled, v.tooltip]), [['enter', false, 'Members only (open house lets everyone in)']]);
  });

  it("anyone else hears Glitch's words and stays out", () => {
    outsider();
    trips.length = 0;
    toasts.length = 0;
    streetJobsFeature.runVerb(target(), 'enter', engine);
    assert.deepEqual(trips, []);
    assert.deepEqual(toasts, ['The location is the property of A Private Group, and you are not a member.']);
    assert.deepEqual(F.travelGate(HALL, engine, {}), { ok: false, msg: 'The location is the property of A Private Group, and you are not a member.' });
  });

  it('to someone outside the group the hall street is "A Private Group\'s Group Hall", and a reload in it starts on Doon Way at the lot', () => {
    outsider();
    const s = { tsid: HALL, label: 'A Group Hall' };
    F.prepareStreet(s, engine);
    assert.equal(s.label, "A Private Group's Group Hall");
    assert.deepEqual(F.reloadLocation({ tsid: HALL, x: 2000, y: 700 }), { tsid: DOON, x: DOON_WAY_HALL.lotOut.x, y: DOON_WAY_HALL.lotOut.y });
  });
});
