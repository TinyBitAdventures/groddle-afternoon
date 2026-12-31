/**
 * Explainer Round 4 (dec-15-morning-triage):
 * - Call 7 (#1336, I493): Group Hall lot verbs (Enter Hall first, Enter Backyard right below it,
 *   and Enter Library when built for members), direct Hall Backyard entry with matching permissions
 *   and clean way-back to the lot.
 * - Call 8a (#1324): Groddle Gazette loading card region hint ignores old/stale Gazette copies
 *   while still suppressing the hint once today's copy is held (and keeping old copies valid for
 *   buying a treehouse).
 *
 * Run: node --test tests/hall-backyard-gazette-round4.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { HALL_STREET_JOBS, HALL_STREET_TEXT } from '../public/js/group-hall-street.js?v=22ed396c';
import { LOT_CLASS, LOT_PLACEMENT, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import {
  enterBackyard,
  enterBackyardVerb,
  enterHall,
  enterLibraryVerb,
  enterVerb,
  groupHallStreetFeature as S,
  resetGroupHallStreet,
} from '../public/js/features/group-hall-street-feature.js?v=1166a083';
import { projectApi, streetJobsFeature } from '../public/js/features/street-jobs-feature.js?v=44f3430b';
import { GAZETTE_ART, GAZETTE_CLASS, GAZETTE_TEXT, gazetteDay, gazetteSpot } from '../public/js/gazette.js?v=25213dbb';
import { GAZETTE_SPOT_CLASS, gazetteFeature, resetGazetteForTests } from '../public/js/features/gazette-feature.js?v=a028f40a';
import { LISTING_SEEDS } from '../public/js/treehouse-listing.js?v=cea00ab3';
import { TREEHOUSE_BLOCKS, TREEHOUSE_QUARTERS } from '../public/js/treehouse.js?v=0433847c';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, createToolConditionState, setCopyTag } from '../public/js/tools.js?v=80a326a2';

const root = join(import.meta.dirname, '..');
const readPub = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

/* ------------------------------------------------------------------ */
/* Call 7 (#1336, I493): Group Hall backdoor entrance into backyard    */
/* ------------------------------------------------------------------ */

describe('Call 7 (#1336, I493): Group Hall lot destinations and backyard entrance', () => {
  const JOB = '692';
  const HALL = HALL_STREET_JOBS[JOB];
  const LOT = HALL.lot;
  const saved = {};
  const listeners = new Map();
  const emit = (msg) => { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); };
  const ownedRow = {
    phase: 1, got: {}, mine: {}, held: {}, votes: {}, top: [], count: 2, started: 1, ready: 0,
    done: Date.now() - 1000, option: '',
    hall: { claim: 200, minutes: 180, claimed: true, claiming: false, owned: true, until: 0, by: { id: 1, name: 'Bo' }, group: { id: 3, name: 'Zebra Club' } },
  };

  let client;
  let engine;
  let groups = [3];
  let openMinutes = 0;
  let openName = '';
  let roomEnters = [];
  let libraryEnters = [];
  let trips = [];
  let toasts = [];
  let targets = [];
  let lotSpot = null;
  const target = () => targets.filter((t) => t.classId === LOT_CLASS && !t.sprite?.destroyed).at(-1);

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI', 'Image']) saved[k] = globalThis[k];
    globalThis.PIXI = testPixi;
    globalThis.Image = class { set src(_) {} };
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = {
      baseURI: 'https://groddle.localhost/',
      createElement: (t) => new FakeEl(t),
      createTextNode: (t) => ({ text: t }),
      head: new FakeEl('head'),
      body: new FakeEl('body'),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
    };
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(readPub(rel)) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    setHallFeatures(true);
    resetGroupHallStreet();
    client = {
      state: 'online',
      me: { id: 1, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(t) {
        if (t === 'project_sync') queueMicrotask(() => emit({ t: 'project_world', now: Date.now(), built: { [JOB]: { at: Date.now() - 1000, option: '' } }, rest: {} }));
        return true;
      },
    };
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: testPixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: LOT,
      street: { tsid: LOT },
      player: { x: 500, y: 900, vx: 0, vy: 0 },
      interactables: [],
      inv: {},
      pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [],
      unlockedAchievements: ['you_have_papers'],
      param: () => null,
      placement: (key) => (key === LOT_PLACEMENT.key ? [{ x: 1400, y: 914 }] : []),
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'groupHallOwner') return streetJobsFeature.groupHallOwner(...args);
        if (hook === 'myGroupIds') return groups;
        if (hook === 'myGroupList') return groups.includes(3) ? [{ id: 3, name: 'Zebra Club', hall: { job: JOB } }] : [];
        if (hook === 'hallOpenMinutes') return args[0] === JOB ? openMinutes : 0;
        if (hook === 'hallOpenHouse') return args[0] === JOB && openMinutes > 0;
        if (hook === 'hallOpenName') return args[0] === JOB ? openName : null;
        if (hook === 'hallRoomEnter') { roomEnters.push(args[0]); return true; }
        if (hook === 'hallLibraryEnter') { libraryEnters.push(args[0]); return true; }
        if (hook === 'groupHallLotSpot') return args[0] === JOB ? lotSpot : null;
        return null;
      },
      register: (t) => { targets.push(t); return t; },
      unregister: (t) => t.sprite?.destroy?.(),
      travel: (tsid, meta) => trips.push([tsid, meta]),
      enter: (tsid, opts) => { engine.streetTsid = tsid; return opts; },
      snapCamera() {},
      say() {},
      setData() {},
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
      visitedStreets: () => [LOT],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait();
    emit({ t: 'project_street', now: Date.now(), jobs: { [JOB]: ownedRow } });
    streetJobsFeature.onTick(16, Date.now(), engine);
  });

  after(() => {
    streetJobsFeature.onStreetClear(engine);
    setHallFeatures(true);
    resetGroupHallStreet();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  beforeEach(() => {
    groups = [3];
    openMinutes = 0;
    openName = '';
    roomEnters = [];
    libraryEnters = [];
    trips = [];
    toasts = [];
    lotSpot = null;
    engine.streetTsid = LOT;
    setHallFeatures(true);
    resetGroupHallStreet();
    emit({ t: 'project_world', now: Date.now(), built: { [JOB]: { at: Date.now() - 1000, option: '' } }, rest: {} });
  });

  it('verb labels and tooltips have no em-dashes or en-dashes', () => {
    const verbs = [enterVerb('Zebra Club'), enterBackyardVerb('Zebra Club'), enterLibraryVerb('Zebra Club')];
    for (const v of verbs) {
      assert.doesNotMatch(v.label, /[—–]/, v.label);
      assert.doesNotMatch(v.tooltip, /[—–]/, v.tooltip);
    }
    assert.deepEqual(verbs.map((v) => [v.id, v.label]), [
      ['enter', 'Enter Hall'],
      ['enter_backyard', 'Enter Backyard'],
      ['enter_library', 'Enter Library'],
    ]);
  });

  it('member sees Enter Hall first and Enter Backyard right below it; Enter Hall enters the Hall Room while Enter Backyard goes straight to the hall street', () => {
    const verbs = streetJobsFeature.verbsFor(target(), engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.enabled]), [
      ['enter', 'Enter Hall', true],
      ['enter_backyard', 'Enter Backyard', true],
    ]);

    assert.equal(streetJobsFeature.runVerb(target(), 'enter', engine), true);
    assert.deepEqual(roomEnters, [JOB], 'Enter Hall goes straight into the Hall Room');
    assert.deepEqual(trips, []);

    assert.equal(streetJobsFeature.runVerb(target(), 'enter_backyard', engine), true);
    assert.deepEqual(roomEnters, [JOB], 'Enter Backyard bypasses the Hall Room');
    assert.deepEqual(trips, [[HALL.tsid, { label: "Zebra Club's Group Hall", arrive: { ...HALL.inside }, via: 'door' }]]);
  });

  it('entering the backyard directly preserves the signpost way-back to the lot (landing right in front of the lot)', () => {
    assert.equal(enterBackyard(engine, JOB), true);
    assert.deepEqual(trips, [[HALL.tsid, { label: "Zebra Club's Group Hall", arrive: { ...HALL.inside }, via: 'door' }]]);

    // Simulate arriving on the hall street and taking its signpost back to the lot street.
    engine.streetTsid = HALL.tsid;
    S.onStreetEnter({ tsid: HALL.tsid }, engine);
    assert.equal(S.enterGate(`L${LOT.slice(1)}`, engine), null);

    engine.streetTsid = LOT;
    S.onStreetEnter({ tsid: LOT }, engine);
    lotSpot = { x: 1400, y: 914 };
    S.onTick(16, Date.now(), engine);
    assert.deepEqual([engine.player.x, engine.player.y], [1400, 914], 'stood cleanly in front of the lot');
  });

  it('member sees Enter Library third once the Library is built, and clicking it enters the Library', () => {
    emit({ t: 'project_world', now: Date.now(), built: { [JOB]: { at: Date.now() - 1000, option: '' }, [`hall${JOB}-library`]: { at: Date.now() - 500, option: '' } }, rest: {} });
    const verbs = streetJobsFeature.verbsFor(target(), engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.enabled]), [
      ['enter', 'Enter Hall', true],
      ['enter_backyard', 'Enter Backyard', true],
      ['enter_library', 'Enter Library', true],
    ]);

    assert.equal(streetJobsFeature.runVerb(target(), 'enter_library', engine), true);
    assert.deepEqual(libraryEnters, [JOB]);
    assert.deepEqual(roomEnters, []);
    assert.deepEqual(trips, []);
  });

  it('open-house visitor sees Enter Hall, Enter Backyard, and Enter Library enabled and can enter the backyard directly', () => {
    groups = [99];
    openMinutes = 25;
    openName = 'Zebra Club';
    emit({ t: 'project_world', now: Date.now(), built: { [JOB]: { at: Date.now() - 1000, option: '' }, [`hall${JOB}-library`]: { at: Date.now() - 500, option: '' } }, rest: {} });
    const verbs = streetJobsFeature.verbsFor(target(), engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.enabled]), [
      ['enter', 'Enter Hall', true],
      ['enter_backyard', 'Enter Backyard', true],
      ['enter_library', 'Enter Library', true],
    ]);
    for (const v of verbs) assert.match(v.tooltip, /Open house: anyone can go in for 25 more minutes/);

    assert.equal(streetJobsFeature.runVerb(target(), 'enter_backyard', engine), true);
    assert.deepEqual(trips, [[HALL.tsid, { label: "Zebra Club's Group Hall", arrive: { ...HALL.inside }, via: 'door' }]]);
  });

  it('outsider outside open house sees the lot shut and is refused if enterBackyard is called directly', () => {
    groups = [99];
    const verbs = streetJobsFeature.verbsFor(target(), engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.enabled, v.tooltip]), [
      ['enter', 'Enter Hall', false, HALL_STREET_TEXT.membersOnly],
    ]);

    assert.equal(enterBackyard(engine, JOB), false);
    assert.deepEqual(trips, []);
    assert.deepEqual(toasts, ['The location is the property of Zebra Club, and you are not a member.']);
  });

  it('with hallFeatures off, only Enter Hall is offered and it goes straight to the hall street', () => {
    setHallFeatures(false);
    const verbs = streetJobsFeature.verbsFor(target(), engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.enabled]), [['enter', 'Enter Hall', true]]);
    assert.equal(enterHall(engine, JOB), true);
  });
});

/* ------------------------------------------------------------------ */
/* Call 8a (#1324): Groddle Gazette hint ignores old/stale copies      */
/* ------------------------------------------------------------------ */

describe('Call 8a (#1324): Groddle Gazette hint ignores old/stale copies', () => {
  const street = (tsid) => JSON.parse(readPub(`assets/streets/${tsid.replace(/^L/, 'G')}.json`));
  const saved = {};

  before(() => {
    for (const k of ['PIXI', 'Image']) saved[k] = globalThis[k];
    globalThis.PIXI = testPixi;
    globalThis.Image = class { set src(_) {} };
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  function gazetteEngine(tsid = null, { mode = 'solo' } = {}) {
    const targets = new Set();
    const inv = {};
    const toolState = bindToolInventory(createToolConditionState(), inv);
    return {
      mode,
      started: true,
      PIXI: testPixi,
      entityLayer: new Display(),
      inv,
      toolState,
      targets,
      street: tsid ? street(tsid) : null,
      setData() {},
      save() {},
      toast() {},
      pushActivity() {},
      refreshPack() {},
      register(t) { targets.add(t); return t; },
      unregister(t) { targets.delete(t); },
      query: () => null,
    };
  }

  beforeEach(() => resetGazetteForTests());

  it('carrying old or untagged Gazette copies does not suppress today\'s region hint, while still allowing treehouse purchase', () => {
    const today = gazetteDay();
    for (const mode of ['solo', 'multiplayer']) {
      resetGazetteForTests();
      const e = gazetteEngine(null, { mode });
      gazetteFeature.init(e);
      const hub = gazetteSpot(today, mode === 'multiplayer' ? LISTING_SEEDS.online : LISTING_SEEDS.solo).hubName;
      const want = { text: GAZETTE_TEXT.cardTip(hub), icon: GAZETTE_ART.hires };

      // No copy: hint shows on every treehouse parent street and treehouse block.
      for (const tsid of [...TREEHOUSE_QUARTERS.map((q) => q.parent), TREEHOUSE_BLOCKS[0].tsid]) {
        assert.deepEqual(gazetteFeature.loadingCardTip(tsid, e), want, `${mode} no copy on ${tsid}`);
      }

      // Yesterday's copy: still shows today's hint, and gazetteToday stays true for buying a treehouse.
      addItem(e.inv, GAZETTE_CLASS, 1);
      setCopyTag(e.toolState, GAZETTE_CLASS, 0, String(today - 1));
      assert.equal(gazetteFeature.gazetteToday(e), true, `${mode}: old copy still buys a treehouse`);
      assert.deepEqual(gazetteFeature.loadingCardTip(TREEHOUSE_QUARTERS[0].parent, e), want, `${mode}: yesterday's copy must not suppress hint`);
      assert.deepEqual(gazetteFeature.loadingCardTip(TREEHOUSE_BLOCKS[0].tsid, e), want, `${mode}: yesterday's copy on block`);

      // A second stale copy (untagged / corrupt tag): still shows today's hint.
      addItem(e.inv, GAZETTE_CLASS, 1);
      setCopyTag(e.toolState, GAZETTE_CLASS, 1, '');
      assert.deepEqual(gazetteFeature.loadingCardTip(TREEHOUSE_QUARTERS[0].parent, e), want, `${mode}: untagged copy must not suppress hint`);

      // Today's copy alongside old copies: now today's hint is suppressed.
      addItem(e.inv, GAZETTE_CLASS, 1);
      setCopyTag(e.toolState, GAZETTE_CLASS, 2, String(today));
      assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_QUARTERS[0].parent, e), null, `${mode}: today's copy suppresses hint`);
      assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_BLOCKS[0].tsid, e), null, `${mode}: today's copy suppresses block hint`);
    }
  });

  it('picking up today\'s Gazette hides the hint; recycling today\'s copy while keeping an old copy restores the hint', () => {
    const today = gazetteDay();
    const spot = gazetteSpot(today, LISTING_SEEDS.solo);
    const e = gazetteEngine(spot.tsid);
    gazetteFeature.init(e);

    // Start with an old copy in the pack.
    addItem(e.inv, GAZETTE_CLASS, 1);
    setCopyTag(e.toolState, GAZETTE_CLASS, 0, String(today - 3));
    assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_BLOCKS[0].tsid, e)?.text, GAZETTE_TEXT.cardTip(spot.hubName));

    // Pick up today's copy from its street.
    gazetteFeature.onStreetEnter(e.street, e);
    const t = [...e.targets].find((x) => x.classId === GAZETTE_SPOT_CLASS);
    assert.ok(t, 'today\'s copy lies on its street even when carrying an old copy');
    assert.equal(gazetteFeature.runVerb(t, 'gazette_pick', e), true);
    assert.equal(countItem(e.inv, GAZETTE_CLASS), 2);
    assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_BLOCKS[0].tsid, e), null, 'holding today\'s copy suppresses hint');

    // Recycle today's copy (index 1), leaving only the old copy (index 0).
    assert.equal(gazetteFeature.runPackVerb(GAZETTE_CLASS, 'gazette_recycle', e, { copy: 1 }), true);
    assert.equal(countItem(e.inv, GAZETTE_CLASS), 1);
    assert.equal(gazetteFeature.gazetteToday(e), true, 'old copy still counts for buying');
    assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_BLOCKS[0].tsid, e)?.text, GAZETTE_TEXT.cardTip(spot.hubName), 'hint returns when only old copy remains');
  });
});
