/**
 * #1336 (I493): Directional multi-arm Group Hall lot signpost.
 *
 * The built Group Hall lot's existing fitted carved sign spot (LOT_NAME_SIGN, 235 x 184, no 4th
 * footprint) hosts a directional multi-arm wooden road signpost that shows the Hall and dynamically
 * sprouts arms for built annexes (Backyard, Library, and any future annexes).
 *
 * Run: node --test tests/group-hall-signpost.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  LOT_CLASS,
  LOT_NAME_SIGN,
  LOT_PLACEMENT,
  LOT_SIGNPOST,
  LOT_SIGNPOST_DESTINATIONS,
  formatSignpostArmLabel,
  lotBuilding,
  lotLayout,
  lotSignpostDestinations,
  lotSignpostHitArm,
  lotSignpostKey,
  lotSignpostLayout,
  setHallFeatures,
} from '../public/js/group-hall-lot.js?v=69600f67';
import { ARCHIMEDES_HALL } from '../public/js/group-hall-street.js?v=22ed396c';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=72b82384';
import { resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=30a36f98';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const readPub = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** Checks every arm stays strictly inside LOT_SIGNPOST and LOT_NAME_SIGN bounds with zero overlap. */
function assertLayoutClean(layout) {
  const { bounds, arms } = layout;
  assert.ok(bounds.l >= -LOT_NAME_SIGN.w / 2 && bounds.r <= LOT_NAME_SIGN.w / 2, 'signpost horizontal bounds fit LOT_NAME_SIGN');
  assert.ok(bounds.t >= -LOT_NAME_SIGN.h && bounds.b <= 0, 'signpost vertical bounds fit LOT_NAME_SIGN');
  for (let i = 0; i < arms.length; i++) {
    const a = arms[i];
    assert.ok(a.left >= bounds.l && a.right <= bounds.r, `arm ${a.id} horizontal bounds (${a.left}..${a.right}) within ${bounds.l}..${bounds.r}`);
    assert.ok(a.top >= bounds.t && a.bottom <= bounds.b, `arm ${a.id} vertical bounds (${a.top}..${a.bottom}) within ${bounds.t}..${bounds.b}`);
    assert.ok(a.h >= LOT_SIGNPOST.minArmH && a.h <= LOT_SIGNPOST.maxArmH, `arm ${a.id} height ${a.h}`);
    assert.ok(a.textMaxW >= 24, `arm ${a.id} has readable text width`);
    assert.doesNotMatch(a.label, /[\u2014\u2013]/, `arm ${a.id} has no em/en-dash`);
    if (i > 0) {
      const prev = arms[i - 1];
      assert.ok(a.top > prev.bottom, `arm ${a.id} (${a.top}) sits cleanly below ${prev.id} (${prev.bottom}) with no overlap`);
    }
  }
}

describe('#1336 pure directional signpost layouts and formatting', () => {
  it('keeps the exact existing LOT_NAME_SIGN footprint (no 4th footprint)', () => {
    const layout = lotLayout(lotBuilding(1));
    assert.equal(layout.sign.w, LOT_NAME_SIGN.w);
    assert.equal(layout.sign.h, LOT_NAME_SIGN.h);
    assert.ok(LOT_SIGNPOST.maxW <= LOT_NAME_SIGN.w);
  });

  it('formats arm labels cleanly without em-dashes or en-dashes and truncates long labels with ASCII ellipsis', () => {
    assert.equal(formatSignpostArmLabel('  Hall  '), 'Hall');
    assert.equal(formatSignpostArmLabel('Backyard'), 'Backyard');
    assert.equal(formatSignpostArmLabel('Library'), 'Library');
    assert.equal(formatSignpostArmLabel('Hall \u2014 Annex'), 'Hall Annex');
    assert.equal(formatSignpostArmLabel('East \u2013 Wing'), 'East Wing');
    assert.equal(formatSignpostArmLabel('Grand Botanical Observatory Hall'), 'Grand Botanic...');
    assert.ok(formatSignpostArmLabel('Grand Botanical Observatory Hall').length <= LOT_SIGNPOST.maxLabelChars);
    assert.equal(formatSignpostArmLabel(''), '');
    for (const d of Object.values(LOT_SIGNPOST_DESTINATIONS)) {
      assert.doesNotMatch(d.label, /[\u2014\u2013]/);
    }
  });

  it('lays out 1-arm (Hall only) centred vertically and pointing toward the building', () => {
    const dests = lotSignpostDestinations({ hall: true });
    assert.deepEqual(dests.map((d) => [d.id, d.label, d.verbId]), [['hall', 'Hall', 'enter']]);

    const right = lotSignpostLayout(dests, { side: 1 });
    assert.equal(right.count, 1);
    assert.ok(right.post);
    assert.equal(right.arms[0].dir, 1);
    assert.equal(right.arms[0].h, 22);
    assert.equal(right.arms[0].fontSize, 11);
    assertLayoutClean(right);

    const left = lotSignpostLayout(dests, { side: -1 });
    assert.equal(left.arms[0].dir, -1);
    assertLayoutClean(left);
  });

  it('lays out 2-arm (Hall + Backyard and Hall + Library) with alternating directions and clear gap', () => {
    for (const opts of [{ hall: true, backyard: true }, { hall: true, library: true }]) {
      const dests = lotSignpostDestinations(opts);
      assert.equal(dests.length, 2);
      const layout = lotSignpostLayout(dests, { side: 1 });
      assert.equal(layout.count, 2);
      assert.deepEqual(layout.arms.map((a) => a.dir), [1, -1]);
      assert.equal(layout.arms[1].top - layout.arms[0].bottom, 5);
      assertLayoutClean(layout);
    }
  });

  it('lays out 3-arm (Hall + Backyard + Library) cleanly inside the sign bay with no overlap', () => {
    const dests = lotSignpostDestinations({ hall: true, backyard: true, library: true });
    assert.deepEqual(dests.map((d) => [d.id, d.label, d.verbId]), [
      ['hall', 'Hall', 'enter'],
      ['backyard', 'Backyard', 'enter_backyard'],
      ['library', 'Library', 'enter_library'],
    ]);
    const layout = lotSignpostLayout(dests, { side: 1 });
    assert.equal(layout.count, 3);
    assert.deepEqual(layout.arms.map((a) => a.dir), [1, -1, 1]);
    assert.equal(layout.arms[0].h, 17);
    assert.equal(layout.arms[1].top - layout.arms[0].bottom, 3);
    assert.equal(layout.arms[2].top - layout.arms[1].bottom, 3);
    assertLayoutClean(layout);
  });

  it('scales cleanly for 4+ future annexes, skips unbuilt ones, dedupes ids, and caps at maxArms', () => {
    const dests = lotSignpostDestinations({
      hall: true,
      backyard: true,
      library: true,
      annexes: [
        { id: 'library', label: 'Duplicate Library' },
        { id: 'vault_wing', label: 'Unbuilt Wing', built: false },
        { id: 'observatory', label: 'Observatory' },
        { id: 'greenhouse', label: 'Greenhouse' },
        { id: 'clocktower', label: 'Clocktower' },
      ],
    });
    assert.deepEqual(dests.map((d) => d.id), ['hall', 'backyard', 'library', 'observatory', 'greenhouse', 'clocktower']);
    const layout4 = lotSignpostLayout(dests.slice(0, 4));
    assert.equal(layout4.count, 4);
    assertLayoutClean(layout4);

    const layoutCapped = lotSignpostLayout(dests);
    assert.equal(layoutCapped.count, LOT_SIGNPOST.maxArms);
    assertLayoutClean(layoutCapped);

    const empty = lotSignpostLayout([]);
    assert.equal(empty.count, 0);
    assert.equal(empty.post, null);
    assert.deepEqual(empty.arms, []);
  });

  it('hit-tests each directional arm by sign-local coordinates and ignores gaps/outside', () => {
    const layout = lotSignpostLayout(lotSignpostDestinations({ hall: true, backyard: true, library: true }), { side: 1 });
    for (const arm of layout.arms) {
      const hit = lotSignpostHitArm(layout, (arm.left + arm.right) / 2, arm.y);
      assert.equal(hit?.id, arm.id);
      assert.equal(hit?.verbId, arm.verbId);
    }
    // Gap between arm 0 and arm 1.
    const gapY = (layout.arms[0].bottom + layout.arms[1].top) / 2;
    assert.equal(lotSignpostHitArm(layout, 0, gapY), null);
    // Above the directional zone (on the carved name board).
    assert.equal(lotSignpostHitArm(layout, 0, -120), null);
    assert.equal(lotSignpostHitArm(layout, NaN, 0), null);
  });

  it('produces distinct sync keys when built annexes change', () => {
    const k1 = lotSignpostKey(lotSignpostDestinations({ hall: true }));
    const k2 = lotSignpostKey(lotSignpostDestinations({ hall: true, backyard: true }));
    const k3 = lotSignpostKey(lotSignpostDestinations({ hall: true, backyard: true, library: true }));
    assert.notEqual(k1, k2);
    assert.notEqual(k2, k3);
  });
});

describe('#1336 built Group Hall lot signpost rendering and hit/verb wiring', () => {
  const JOB = '692';
  const HALL = ARCHIMEDES_HALL;
  const LOT = HALL.lot;
  const saved = {};
  let engine;
  let emit;
  let data;
  let groups;
  let extraAnnexes;
  let roomEnters;
  let libraryEnters;
  let annexEnters;
  let trips;

  const findSign = () => engine.entityLayer.children.find((c) => c.label === 'group-hall-lot-sign' && !c.destroyed);
  const findSignpost = () => findSign()?.children.find((c) => c.label === 'group-hall-lot-signpost' && !c.destroyed);
  const armChildren = () => (findSignpost()?.children || []).filter((c) => String(c.label || '').startsWith('group-hall-lot-signpost-arm-'));

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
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
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try { return { ok: true, status: 200, json: async () => JSON.parse(readPub(rel)) }; }
      catch { return { ok: false, status: 404, json: async () => null }; }
    };

    const listeners = new Map();
    emit = (msg) => { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); };
    const client = {
      state: 'online',
      me: { id: 1, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(t) {
        if (t === 'project_sync') queueMicrotask(() => emit({ t: 'project_world', now: Date.now(), built: { [JOB]: { at: Date.now() - 1000, option: '' } }, rest: {} }));
        return true;
      },
    };

    groups = [3];
    extraAnnexes = [];
    roomEnters = [];
    libraryEnters = [];
    annexEnters = [];
    trips = [];
    data = {};

    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: LOT,
      street: { tsid: LOT },
      platforms: [{ x1: 0, y1: 900, x2: 4000, y2: 900 }],
      player: { x: 500, y: 900 },
      interactables: [],
      inv: {},
      pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [],
      unlockedAchievements: ['you_have_papers'],
      param: () => null,
      placement: (key) => (key === LOT_PLACEMENT.key ? [{ x: 2000, y: 900, room: 3000 }] : []),
      query(hook, arg) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'myGroupIds') return groups;
        if (hook === 'groupHallOwner') return streetJobsFeature.groupHallOwner(arg);
        if (hook === 'hallRoomEnter') { roomEnters.push(arg); return true; }
        if (hook === 'hallLibraryEnter') { libraryEnters.push(arg); return true; }
        if (hook === 'hallSignpostAnnexes') return extraAnnexes;
        if (hook === 'hallAnnexEnter') { annexEnters.push(arg); return true; }
        return null;
      },
      travel(tsid, opts) { trips.push([tsid, opts]); return true; },
      register: (t) => t,
      unregister: (t) => { t.sprite?.destroy?.(); },
      say() {},
      setData: (k, v) => { data[k] = v; },
      toast() {},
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

    setHallFeatures(true);
    resetGroupHallStreet();
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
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

  beforeEach(async () => {
    groups = [3];
    extraAnnexes = [];
    roomEnters = [];
    libraryEnters = [];
    annexEnters = [];
    trips = [];
    data = {};
    setHallFeatures(true);
    resetGroupHallStreet();
    streetJobsFeature.onStreetClear(engine);
    streetJobsFeature.onStreetEnter({ tsid: LOT }, engine);
    await wait(5);
    emit({
      t: 'project_street',
      now: Date.now(),
      jobs: { [JOB]: { jobId: JOB, phase: 1, got: {}, doneAt: Date.now() - 1000, hall: { owned: true, group: { id: 3, name: 'Maple Guild' } } } },
    });
    emit({ t: 'project_world', now: Date.now(), built: { [JOB]: { at: Date.now() - 1000, option: '' } }, rest: {} });
    streetJobsFeature.onTick(16, Date.now(), engine);
  });

  it('draws 2 directional arms (Hall + Backyard) inside the fitted lot sign and preserves the carved name and footprint', () => {
    const sign = findSign();
    assert.ok(sign, 'lot sign container rendered');
    assert.equal(sign._worldHitW, LOT_NAME_SIGN.w);
    assert.equal(sign._worldHitH, LOT_NAME_SIGN.h);
    assert.ok(sign.children.some((c) => c.label === 'group-hall-lot-name'), 'group name preserved on carved top board');
    assert.equal(data.streetJobLotSignpost, 'hall,backyard');

    const arms = armChildren();
    assert.deepEqual(arms.map((a) => [a.armId, a.armLabel, a.verbId]), [
      ['hall', 'Hall', 'enter'],
      ['backyard', 'Backyard', 'enter_backyard'],
    ]);
    assertLayoutClean(streetJobsFeature._state().lotSignpost);
  });

  it('dynamically sprouts the 3rd arm (Library) once the Library annex is built', () => {
    emit({
      t: 'project_world',
      now: Date.now(),
      built: { [JOB]: { at: Date.now() - 1000, option: '' }, [`hall${JOB}-library`]: { at: Date.now() - 500, option: '' } },
      rest: {},
    });
    streetJobsFeature.onTick(16, Date.now(), engine);

    assert.equal(data.streetJobLotSignpost, 'hall,backyard,library');
    const arms = armChildren();
    assert.deepEqual(arms.map((a) => [a.armId, a.armLabel, a.verbId]), [
      ['hall', 'Hall', 'enter'],
      ['backyard', 'Backyard', 'enter_backyard'],
      ['library', 'Library', 'enter_library'],
    ]);
    assertLayoutClean(streetJobsFeature._state().lotSignpost);
  });

  it('routes signpost arm hits to Hall, Backyard, and Library travel actions and respects outsider permissions', () => {
    emit({
      t: 'project_world',
      now: Date.now(),
      built: { [JOB]: { at: Date.now() - 1000, option: '' }, [`hall${JOB}-library`]: { at: Date.now() - 500, option: '' } },
      rest: {},
    });
    streetJobsFeature.onTick(16, Date.now(), engine);

    const layout = streetJobsFeature._state().lotSignpost;
    const hitOf = (id) => {
      const a = layout.arms.find((arm) => arm.id === id);
      return streetJobsFeature.activateLotSignpostAt((a.left + a.right) / 2, a.y, engine);
    };

    const h1 = hitOf('hall');
    assert.equal(h1?.ran, true);
    assert.equal(h1?.verbId, 'enter');
    assert.deepEqual(roomEnters, [JOB]);

    const h2 = hitOf('backyard');
    assert.equal(h2?.ran, true);
    assert.equal(h2?.verbId, 'enter_backyard');
    assert.equal(trips.length, 1);
    assert.equal(trips[0][0], HALL.tsid);

    const h3 = hitOf('library');
    assert.equal(h3?.ran, true);
    assert.equal(h3?.verbId, 'enter_library');
    assert.deepEqual(libraryEnters, [JOB]);

    // Outsider cannot activate arms while closed.
    groups = [99];
    const blocked = hitOf('library');
    assert.equal(blocked?.ran, false);
    assert.deepEqual(libraryEnters, [JOB]);
  });

  it('supports future annexes dynamically via hallSignpostAnnexes and hallAnnexEnter', () => {
    extraAnnexes = [{ id: 'observatory', label: 'Observatory', verbId: 'enter_observatory' }];
    emit({
      t: 'project_world',
      now: Date.now(),
      built: { [JOB]: { at: Date.now() - 1000, option: '' }, [`hall${JOB}-library`]: { at: Date.now() - 500, option: '' } },
      rest: {},
    });
    streetJobsFeature.onTick(16, Date.now(), engine);

    assert.equal(data.streetJobLotSignpost, 'hall,backyard,library,observatory');
    const signTarget = { classId: LOT_CLASS, featureId: 'street-jobs', sprite: findSign() };
    const verbs = streetJobsFeature.verbsFor(signTarget, engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label]), [
      ['enter', 'Enter Hall'],
      ['enter_backyard', 'Enter Backyard'],
      ['enter_library', 'Enter Library'],
      ['enter_observatory', 'Enter Observatory'],
    ]);

    const obsArm = streetJobsFeature._state().lotSignpost.arms.find((a) => a.id === 'observatory');
    const res = streetJobsFeature.activateLotSignpostAt((obsArm.left + obsArm.right) / 2, obsArm.y, engine);
    assert.equal(res?.ran, true);
    assert.deepEqual(annexEnters, [{ jobId: JOB, verbId: 'enter_observatory' }]);
  });

  it('draws zero travel arms on an orphaned hall lot sign', () => {
    emit({
      t: 'project_street',
      now: Date.now(),
      jobs: { [JOB]: { jobId: JOB, phase: 1, got: {}, doneAt: Date.now() - 1000, hall: { owned: true, orphan: true, frees: Date.now() + 86_400_000, group: { id: 3, name: 'Maple Guild' } } } },
    });
    streetJobsFeature.onTick(16, Date.now(), engine);
    assert.equal(data.streetJobLotSignpost, '');
    assert.equal(armChildren().length, 0);
  });
});
