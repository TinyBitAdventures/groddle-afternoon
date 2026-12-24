/**
 * #1658 (Amythien, Root R3): online home restorations and Tower floors unregister their project
 * when `home_restored` / `home_tower_floor` arrives (or when a visitor leaves, or on reconnect)
 * BEFORE the async ledger finishes and sends `project_reward`.
 *
 * Before this fix, `applyReward` in street-jobs-feature.js looked up `jobDef(catalog, jobId)`,
 * got `null`, and returned early — silently dropping iMG/mood/energy payouts,
 * `cultivation_projects_restored` (Cultivation Nurturer / Restorer of Stuff / Make Do and Mender),
 * the completion card, and `project_ack` (leaving the owed reward stuck on reconnect).
 *
 * Run: node --test tests/home-restore-reward-1658.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { projectApi, streetJobsFeature } from '../public/js/features/street-jobs-feature.js?v=bb708351';
import { restoreWireId } from '../public/js/home-street-mp.js?v=17f66985';
import { towerFloorProject, towerFloorWire } from '../public/js/home-tower.js?v=e1dddc57';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=bbd80ba1';
import { applyAchievementProgress, createAchievementState, getAchievementProgress } from '../public/js/achievements.js?v=080a823a';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8'));
const wait = (ms = 10) => new Promise((r) => setTimeout(r, ms));

const ME_ID = 42;
const FRIEND_ID = 99;

function rewardMsg({
  id,
  job,
  cls,
  owner = ME_ID,
  yard = 'street',
  finisher = true,
  xp = 250,
  mood = 0,
  energy = 0,
  currants = 0,
  share = 1,
  top5 = false,
} = {}) {
  return {
    t: 'project_reward',
    id,
    job,
    phase: 0,
    cls,
    final: true,
    share,
    participation: Math.round(share * 100),
    rewards: { xp, currants, mood, energy, favor: [] },
    performance: { xp: 0, mood: 0, energy: 0, currants: 0, items: [], favor: [] },
    winner: false,
    top5,
    phases: 1,
    option: '',
    readyAt: 0,
    count: 1,
    cost: 100,
    total: 100,
    finisher,
    shares: { [cls]: Math.round(share * 100) },
    overall: Math.round(share * 100),
    owner,
    yard,
    philanthropic: owner !== ME_ID && share > 0.5,
  };
}

describe('#1658: online home restoration & Tower floor project_reward after unregister', () => {
  const saved = {};
  let engine;
  let client;
  let counters;
  let awards;
  let activities;
  let achieveState;

  before(async () => {
    await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
    for (const k of ['document', 'window', 'fetch', 'groddleProjects', 'PIXI']) saved[k] = globalThis[k];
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
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8')) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };

    counters = [];
    awards = [];
    activities = [];
    achieveState = createAchievementState();

    const listeners = new Map();
    client = {
      state: 'online',
      me: { id: ME_ID, name: 'Amythien' },
      sent: [],
      on(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
        return () => listeners.get(type).delete(fn);
      },
      msg(m) {
        for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m);
      },
      send(t, payload = {}) {
        client.sent.push({ t, ...payload });
        return true;
      },
    };

    const street = Object.values(catalog.jobs)[0].connecting[0];
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: street,
      street: { tsid: street },
      player: { x: 500, y: 800 },
      inv: {},
      pc: {
        level: 20,
        xp: 0,
        imagination: 0,
        energy: 70,
        mood: 75,
        currants: 0,
        giantFavor: {},
      },
      learnedSkills: [],
      unlockedAchievements: [],
      param: () => null,
      placement: () => [],
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      register: (t) => t,
      say() {},
      setData() {},
      toast() {},
      prompt() {},
      pushActivity: (line) => activities.push(line),
      floatText() {},
      updateHud() {},
      refreshPack() {},
      playSound() {},
      award: (a) => awards.push(a),
      save() {},
      achievement: (name, n = 1) => {
        counters.push([name, n]);
        applyAchievementProgress(achieveState, name, n, engine.pc);
      },
      grantAchievement() {},
      visitedStreets: () => [street],
    };

    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(10);
    assert.ok(globalThis.groddleProjects, 'multiplayer board initialized');
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  function resetLogs() {
    counters.length = 0;
    awards.length = 0;
    activities.length = 0;
    client.sent.length = 0;
    engine.pc.mood = 75;
    engine.pc.energy = 70;
  }

  function registerHomeRestore(localId, protoClass, wire, onDone) {
    const rest = catalog.restorations[protoClass];
    const first = catalog.classes[rest.phases[0].classTsid];
    assert.equal(
      projectApi.register(
        localId,
        {
          kind: 'restore',
          title: first.title,
          label: first.title,
          desc: first.desc || '',
          phases: rest.phases,
          divisor: 1,
          rewardMultiplier: 1,
          wire,
        },
        { place: 'on your home street', onDone },
      ),
      true,
    );
  }

  it('home_restored unregisters crop garden & herb garden before project_reward: credits both (2/3), pays iMG/mood/energy, and acks without double-credit', async () => {
    resetLogs();
    const xpBefore = engine.pc.xp;
    const moodBefore = engine.pc.mood;
    const energyBefore = engine.pc.energy;

    // 1) Small Crop Garden: home_restored arrives and unregisters via setTimeout(..., 0) BEFORE project_reward.
    const cropWire = restoreWireId(ME_ID, { id: 5, cycle: 1 }, 'street');
    let cropOnDoneCalls = 0;
    registerHomeRestore('home-proto-5-1', 'proto_crop_garden_small', cropWire, () => {
      cropOnDoneCalls += 1;
      setTimeout(() => projectApi.unregister('home-proto-5-1', { dropRow: true }), 0);
      return '';
    });
    assert.equal(projectApi.restored(engine, cropWire, { end: 'garden_new', byMe: true }), true);
    await wait(5);
    assert.equal(projectApi.registered('home-proto-5-1'), false, 'unregistered before reward arrives');

    const cropRewardId = `job-r-${cropWire}-0-m1-42`;
    client.msg(rewardMsg({
      id: cropRewardId,
      job: cropWire,
      cls: 'job_cult_crop_garden_small_4',
      xp: 250,
      mood: 15,
      energy: 20,
    }));
    await wait(20);

    assert.equal(cropOnDoneCalls, 1, 'visual restore hook did not run twice');
    assert.equal(counters.filter(([n]) => n.startsWith('cultivation_projects_restored:')).length, 1);
    assert.equal(engine.pc.xp - xpBefore, 250, 'iMG paid');
    assert.equal(engine.pc.mood - moodBefore, 15, 'mood paid');
    assert.equal(engine.pc.energy - energyBefore, 20, 'energy paid');
    assert.ok(client.sent.some((m) => m.t === 'project_ack' && m.id === cropRewardId), 'project_ack sent');
    assert.equal(awards.length, 1, 'completion card shown once');
    assert.match(awards[0].title, /Small Crop Garden restored/);
    assert.ok(activities.some((a) => typeof a === 'string' && a.includes('Small Crop Garden restoration project on your home street')));

    // Duplicate redelivery of the exact same reward id must not double-credit or show a second card.
    client.sent.length = 0;
    client.msg(rewardMsg({
      id: cropRewardId,
      job: cropWire,
      cls: 'job_cult_crop_garden_small_4',
      xp: 250,
      mood: 15,
      energy: 20,
    }));
    await wait(20);
    assert.equal(counters.filter(([n]) => n.startsWith('cultivation_projects_restored:')).length, 1, 'no double badge increment');
    assert.equal(engine.pc.xp - xpBefore, 250, 'no double iMG');
    assert.equal(awards.length, 1, 'no duplicate completion card');
    assert.ok(client.sent.some((m) => m.t === 'project_ack' && m.id === cropRewardId), 'duplicate re-acked');

    // 2) Medium Herb Garden: same race -> Cultivation Nurturer reaches 2/3.
    engine.pc.mood = 75;
    const herbWire = restoreWireId(ME_ID, { id: 6, cycle: 1 }, 'street');
    registerHomeRestore('home-proto-6-1', 'proto_herb_garden_medium', herbWire, () => {
      setTimeout(() => projectApi.unregister('home-proto-6-1', { dropRow: true }), 0);
      return '';
    });
    assert.equal(projectApi.restored(engine, herbWire, { end: 'garden_herb', byMe: true }), true);
    await wait(5);
    assert.equal(projectApi.registered('home-proto-6-1'), false);

    const herbRewardId = `job-r-${herbWire}-0-m2-42`;
    client.msg(rewardMsg({
      id: herbRewardId,
      job: herbWire,
      cls: 'job_cult_herb_garden_medium_4',
      xp: 600,
    }));
    await wait(20);

    assert.equal(counters.filter(([n]) => n.startsWith('cultivation_projects_restored:')).length, 2);
    assert.equal(getAchievementProgress(achieveState, 'cultivation_nurturer').conditions[0].current, 2, 'Cultivation Nurturer at 2/3');
    assert.equal(engine.pc.xp - xpBefore, 850, 'both iMG payouts landed');
    assert.ok(client.sent.some((m) => m.t === 'project_ack' && m.id === herbRewardId), 'herb garden project_ack sent');
  });

  it('reconnect drain of an unacked project_reward (never registered in this session) credits badge, pays iMG, and acks without throwing', async () => {
    resetLogs();
    const xpBefore = engine.pc.xp;
    const backWire = restoreWireId(ME_ID, { id: 12, cycle: 2 }, 'back');
    const rewardId = `job-r-${backWire}-0-m3-42`;

    assert.equal(projectApi.registered(backWire), false);
    client.msg(rewardMsg({
      id: rewardId,
      job: backWire,
      cls: 'job_cult_metal_rock_2',
      yard: 'back',
      xp: 600,
      finisher: true,
    }));
    await wait(20);

    assert.equal(counters.filter(([n]) => n.startsWith('cultivation_projects_restored:')).length, 1);
    assert.equal(achieveState.unlocked.includes('cultivation_nurturer'), true, 'Cultivation Nurturer unlocked at 3/3 on reconnect drain');
    // 600 iMG from the Metal Rock restoration + 750 iMG from unlocking Cultivation Nurturer.
    assert.equal(engine.pc.xp - xpBefore, 600 + 750, 'restoration iMG + Cultivation Nurturer badge iMG paid on reconnect drain');
    assert.ok(activities.some((a) => typeof a === 'string' && a.includes('Metal Rock restoration project in your yard')));
    assert.ok(client.sent.some((m) => m.t === 'project_ack' && m.id === rewardId), 'project_ack sent');
  });

  it('visitor who leaves a friend\'s home before project_reward arrives gets credit as finisher, and no false badge count as non-finisher', async () => {
    resetLogs();
    const xpBefore = engine.pc.xp;

    // Visitor finished friend's patch restoration and left before project_reward arrived.
    const friendWire1 = restoreWireId(FRIEND_ID, { id: 3, cycle: 1 }, 'street');
    const id1 = `job-r-${friendWire1}-0-m4-42`;
    client.msg(rewardMsg({
      id: id1,
      job: friendWire1,
      cls: 'job_cult_patch_2',
      owner: FRIEND_ID,
      yard: 'street',
      finisher: true,
      share: 0.75,
      xp: 150,
    }));
    await wait(20);

    assert.equal(counters.filter(([n]) => n.startsWith('cultivation_projects_restored:')).length, 1, 'visitor finisher gets restoration count');
    assert.equal(engine.pc.xp - xpBefore, 150);
    assert.ok(activities.some((a) => typeof a === 'string' && a.includes("Patch restoration project on a friend's home street")));
    assert.ok(client.sent.some((m) => m.t === 'project_ack' && m.id === id1));

    // Visitor helped (NOT finisher) and left before project_reward arrived: gets iMG & ack, NOT cultivation_projects_restored.
    resetLogs();
    const xpBeforeHelper = engine.pc.xp;
    const friendWire2 = restoreWireId(FRIEND_ID, { id: 4, cycle: 1 }, 'back');
    const id2 = `job-r-${friendWire2}-0-m5-42`;
    client.msg(rewardMsg({
      id: id2,
      job: friendWire2,
      cls: 'job_cult_dirt_pile_2',
      owner: FRIEND_ID,
      yard: 'back',
      finisher: false,
      share: 0.4,
      xp: 60,
    }));
    await wait(20);

    assert.equal(counters.filter(([n]) => n.startsWith('cultivation_projects_restored:')).length, 0, 'non-finisher helper must not increment cultivation_projects_restored');
    assert.equal(engine.pc.xp - xpBeforeHelper, 60, 'helper still gets iMG payout');
    assert.ok(activities.some((a) => typeof a === 'string' && a.includes("Dirt Pile restoration project in a friend's yard")));
    assert.ok(client.sent.some((m) => m.t === 'project_ack' && m.id === id2));
  });

  it('Tower floor unregistered by home_tower_floor before project_reward still pays out and acks without incrementing cultivation_projects_restored', async () => {
    resetLogs();
    const xpBefore = engine.pc.xp;
    const wire = towerFloorWire(ME_ID, 2); // floor 3: t16-3
    const towerJob = towerFloorProject(2, wire);
    assert.equal(projectApi.register(wire, towerJob, { place: 'in your Tower' }), true);
    // home-street-mp-feature.js:1635 unregisters immediately on msg:home_tower_floor.
    projectApi.unregister(wire);
    assert.equal(projectApi.registered(wire), false);

    const rewardId = `job-r-${wire}-0-m6-42`;
    client.msg(rewardMsg({
      id: rewardId,
      job: wire,
      cls: 'job_tower_floor_3',
      owner: ME_ID,
      yard: '',
      finisher: true,
      xp: 120,
      top5: true,
    }));
    await wait(20);

    assert.equal(counters.filter(([n]) => n.startsWith('cultivation_projects_restored:')).length, 0, 'Tower floor must NOT increment cultivation_projects_restored');
    assert.equal(counters.some(([n]) => n === 'job_phase_winner:count'), false, 'Tower floor must NOT increment job_phase_winner');
    assert.equal(engine.pc.xp - xpBefore, 120, 'iMG paid');
    assert.equal(awards.length, 1);
    assert.match(JSON.stringify(awards[0]), /Congrats, your Tower now has 3 floors!/);
    assert.ok(activities.some((a) => typeof a === 'string' && a.includes('Tower Floor 3 restoration project in your Tower')));
    assert.ok(client.sent.some((m) => m.t === 'project_ack' && m.id === rewardId), 'Tower floor project_ack sent');
  });
});
