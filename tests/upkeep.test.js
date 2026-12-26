/**
 * Lane upkeep (Austin 2026-12-17; ours: Glitch had no upkeep projects). Every street is built, so the realtime server
 * runs a cleanup each morning as the featured project (its upkeep.go: Saturday a restored apartment tower in turn,
 * Sunday to Friday one of the busy streets; nothing new while the featured project is unfinished). js/upkeep.js holds
 * the jobs, their stages (sized as a tower restoration's stage) and the dirt each lays on its street, which clears a
 * piece at a time as the cleanup comes along (features/upkeep-feature.js). Dirty, not run down (Austin).
 * Run: node --test tests/upkeep.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test, { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  applyUpkeepDirt,
  DIRT_PREFIX,
  groundDirt,
  isUpkeepJob,
  mergeUpkeep,
  qaUpkeep,
  setUpkeepRunning,
  UPKEEP_CLASSES,
  UPKEEP_IDS,
  UPKEEP_JOBS,
  UPKEEP_STREETS,
  UPKEEP_TOWERS,
  upkeepDirt,
  upkeepForStreet,
  upkeepJob,
  upkeepOffer,
  upkeepProgress,
  upkeepRunning,
} from '../public/js/upkeep.js?v=0bee8d4e';
import { applyTowerLobbyLook, TOWER_RESTORE_CLASSES, TOWER_RESTORES } from '../public/js/apartment-tower-restore.js?v=f0ef2589';
import { featuredTitle } from '../public/js/featured-project.js?v=6dc1a41b';
import { isSharedJob } from '../public/js/street-jobs-mp.js?v=5d796838';
import { boardStreets, projectEntry } from '../public/js/projects-tracker.js?v=5d07fa80';
import { jobRewardsText, normalizeStreetJobState, PHASE_WINNER_COUNTER } from '../public/js/street-jobs.js?v=3b80f664';
import { projectApi, streetJobsFeature } from '../public/js/features/street-jobs-feature.js?v=afae181c';
import { upkeepFeature } from '../public/js/features/upkeep-feature.js?v=b9f31f25';
import { createToolConditionState } from '../public/js/tools.js?v=db30273a';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { HAS_PHP, PHP } from './php.js';

const ROOT = new URL('..', import.meta.url).pathname;
const street = (tsid) => JSON.parse(readFileSync(join(ROOT, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const LOUISE_PASTURE = 'GLI1BQA9PUH16A0';

const decoNames = (() => {
  const names = new Set();
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(webp|svg|png)$/.test(f)) names.add(f.replace(/(@[\d.]+x)?\.(webp|svg|png)$/, ''));
    }
  };
  walk(join(ROOT, 'public/assets/decos'));
  return names;
})();

const stageCost = (cls) => cls.requirements.reduce((sum, r) => sum + r.num * r.baseCost, 0);

test('the cleanups: two towers and 24 busy streets, none a hall, a tower street or Louise Pasture', () => {
  assert.equal(Object.keys(UPKEEP_TOWERS).length, 2);
  assert.equal(UPKEEP_STREETS.length, 24);
  assert.equal(UPKEEP_IDS.length, 26);
  const towerStreets = new Set(Object.values(TOWER_RESTORES).flatMap((r) => [r.street, r.lobby]));
  for (const id of UPKEEP_IDS) {
    assert.ok(id.length <= 16, `${id} fits a message's job id`);
    const u = UPKEEP_JOBS[id];
    assert.ok(existsSync(join(ROOT, 'public/assets/streets', `${u.tsid}.json`)), `${id}: ${u.tsid} is a street`);
    assert.ok(u.label && u.hub, `${id} has its words`);
    if (u.kind === 'street') {
      assert.ok(!towerStreets.has(u.tsid), `${id} is not a tower's street`);
      assert.notEqual(u.tsid, LOUISE_PASTURE, 'Louise Pasture stays as it is (kevbob, 2026-12-17)');
      assert.ok(street(u.tsid).layers.some((l) => l.id === 'middleground'), `${id} has a middleground for its dirt`);
    }
  }
  assert.equal(new Set(UPKEEP_STREETS.map((s) => s.tsid)).size, 24, 'no street twice');
});

test('each stage is a tower restoration stage in size, with tools anyone can use, 3% min contribution floor, and capped gruel', () => {
  const towerStage = stageCost(Object.values(TOWER_RESTORE_CLASSES)[0]);
  for (const [cls, def] of Object.entries(UPKEEP_CLASSES)) {
    const cost = stageCost(def);
    assert.ok(Math.abs(cost - towerStage) / towerStage < 0.2, `${cls}: ${cost} against a tower stage's ${towerStage}`);
    assert.equal(def.performancePercent, 0, `${cls} keeps top-N cutoff mode (pct=0)`);
    assert.equal(def.performanceCutoff, 10, `${cls} top-10 performance cutoff`);
    assert.equal(def.performanceMinPercent, 3, `${cls} 3% minimum contribution floor`);
    for (const r of def.requirements) assert.ok(!r.skill && !r.skills, `${cls} ${r.id} needs no skill`);
  }
  const gruel = UPKEEP_CLASSES.job_upkeep_tower_3.requirements.find((r) => r.id === 'up15');
  assert.equal(gruel?.classId, 'fortifying_gruel');
  assert.equal(gruel?.num, 40, 'up15 bumped to 40 so online need=4 >= projectCapMinNeed (capped at 1 per player)');
  const tower = upkeepJob('clean-gregarious', { online: true });
  assert.equal(tower.kind, 'upkeep');
  assert.equal(tower.phases.length, 3);
  assert.equal(tower.divisor, 10);
  assert.deepEqual(tower.phases.map((p) => p.delaySeconds), [0, 28800, 28800]);
  const rwText = jobRewardsText(tower, UPKEEP_CLASSES.job_upkeep_tower_1);
  assert.match(rwText.top, /The top 10 players \(at least 3% share\) will also get:/);
  assert.doesNotMatch(rwText.top, /[—–]/);
  const streetOnline = upkeepJob('clean-s01', { online: true });
  assert.equal(streetOnline.phases.length, 2);
  assert.deepEqual(streetOnline.phases.map((p) => p.delaySeconds), [0, 21600]);
  assert.equal(upkeepJob('clean-s01', { online: false }).phases.length, 2);
  assert.deepEqual(upkeepOffer('clean-gregarious'), ['GLI32G3NUTD100I', 'GA5134UPLRU29OH']);
});

test('only the running cleanup is on a board, and the last one leaves when another starts', () => {
  const catalog = { jobs: { other: { kind: 'street' } }, classes: {}, byStreet: { GCR3MQK9NPJ191K: ['other'] } };
  assert.equal(mergeUpkeep(catalog, ''), false);
  assert.ok(mergeUpkeep(catalog, 'clean-s01'));
  assert.deepEqual(catalog.byStreet.GCR3MQK9NPJ191K, ['clean-s01', 'other']);
  assert.ok(catalog.classes.job_upkeep_street_1);
  assert.equal(mergeUpkeep(catalog, 'clean-s01'), false, 'as often as asked');
  assert.ok(mergeUpkeep(catalog, 'clean-gregarious'));
  assert.equal(catalog.jobs['clean-s01'], undefined);
  assert.deepEqual(catalog.byStreet.GCR3MQK9NPJ191K, ['other']);
  assert.deepEqual(catalog.byStreet.GA5134UPLRU29OH, ['clean-gregarious']);
  assert.ok(isSharedJob(catalog, 'clean-gregarious'), "online it is the server's project");
  mergeUpkeep(catalog, '');
  assert.equal(catalog.jobs['clean-gregarious'], undefined);
  assert.equal(catalog.byStreet.GA5134UPLRU29OH, undefined);
});

test('the running cleanup follows the server (or QA), and only known ids', () => {
  setUpkeepRunning('');
  assert.ok(setUpkeepRunning('clean-s05'));
  assert.equal(upkeepRunning(), 'clean-s05');
  assert.equal(setUpkeepRunning('clean-s05'), false);
  assert.ok(setUpkeepRunning('nope'));
  assert.equal(upkeepRunning(), '');
  assert.ok(isUpkeepJob('clean-sabudana') && !isUpkeepJob('apt-sabudana'));
  assert.deepEqual(qaUpkeep('clean-gregarious', '2'), { id: 'clean-gregarious', progress: 2 / 3 });
  assert.deepEqual(qaUpkeep('clean-s01', '1'), { id: 'clean-s01', progress: 0.5 });
  assert.deepEqual(qaUpkeep('clean-s01', '0.5'), { id: 'clean-s01', progress: 0.5 });
  assert.equal(qaUpkeep('clean-zz', '1'), null);
});

test('progress: stages done plus the current share; a stage waiting to open counts nothing more', () => {
  assert.equal(upkeepProgress(null, 0, 3), 0);
  assert.equal(upkeepProgress({ status: 'active', phase: 0 }, 0.5, 3), 0.5 / 3);
  assert.equal(upkeepProgress({ status: 'delayed', phase: 1 }, 1, 3), 1 / 3);
  assert.equal(upkeepProgress({ status: 'active', phase: 2 }, 1, 3), 1);
  assert.equal(upkeepProgress({ status: 'done', phase: 0 }, 0, 1), 1);
});

test("a street's dirt: the same for everyone, on its floors, every piece real art, gone at the end", () => {
  for (const { id } of UPKEEP_STREETS.map((s) => ({ id: Object.keys(UPKEEP_JOBS).find((k) => UPKEEP_JOBS[k].tsid === s.tsid) }))) {
    const st = street(UPKEEP_JOBS[id].tsid);
    const a = upkeepDirt(st, id);
    assert.deepEqual(upkeepDirt(street(UPKEEP_JOBS[id].tsid), id), a, `${id} is seeded`);
    assert.ok(a.length >= 8, `${id}: ${a.length} pieces`);
    for (const p of a) {
      assert.ok(decoNames.has(p.sprite), `${id}: ${p.sprite} is CC0 deco art`);
      assert.ok(p.clearAt > 0 && p.clearAt <= 1, `${id}: ${p.id} clears in the cleanup`);
      assert.equal(p.layer, 'middleground');
    }
    const big = a.filter((p) => /pizzabox|k04_box/.test(p.sprite)).length;
    assert.ok(big <= 2, `${id}: the big trash stays rare (${big})`);
  }
  assert.deepEqual(upkeepDirt(street('GCR3MQK9NPJ191K'), 'clean-s05'), [], 'no dirt on another street');
});

test('ground dirt stays inside its platform span so wide leaves never overhang narrow floating ledges (#1868)', () => {
  const isFloor = (p) => p && (p.pc_perm === -1 || p.pc_perm === null || p.pc_perm === undefined) && Math.abs(p.x2 - p.x1) >= 40;
  for (const s of UPKEEP_STREETS) {
    const id = Object.keys(UPKEEP_JOBS).find((k) => UPKEEP_JOBS[k].tsid === s.tsid);
    const st = street(s.tsid);
    const floors = (st.platforms || []).filter(isFloor);
    for (const d of upkeepDirt(st, id)) {
      const supported = floors.some((p) => {
        const lo = Math.min(p.x1, p.x2);
        const hi = Math.max(p.x1, p.x2);
        return d.x - d.w / 2 >= lo - 0.5 && d.x + d.w / 2 <= hi + 0.5;
      });
      assert.ok(supported, `${id} (${s.tsid}): ${d.sprite} [${d.x - d.w / 2}, ${d.x + d.w / 2}] overhangs its platform`);
    }
  }
  // Narrow floating platform like Oktyabrya's flying_platform_3 (span 180px): every piece fits cleanly inside [100, 280].
  const narrow = {
    tsid: 'TEST_NARROW',
    bounds: { l: 0, r: 1000 },
    platforms: [{ x1: 100, y1: -500, x2: 280, y2: -500, pc_perm: -1 }],
  };
  for (let i = 0; i < 30; i += 1) {
    for (const d of groundDirt(narrow, { seed: `narrow-${i}`, step: 210 })) {
      assert.ok(d.x - d.w / 2 >= 100, `seed ${i}: ${d.sprite} left edge ${d.x - d.w / 2} < 100`);
      assert.ok(d.x + d.w / 2 <= 280, `seed ${i}: ${d.sprite} right edge ${d.x + d.w / 2} > 280`);
    }
  }
});

test('laying the dirt in: hidden as the cleanup passes each piece, replaced, and taken out', () => {
  const st = street('GCR3MQK9NPJ191K');
  const before = st.layers.find((l) => l.id === 'middleground').decos.length;
  const n = applyUpkeepDirt(st, 'clean-s01', 0);
  const mine = () => st.layers.find((l) => l.id === 'middleground').decos.filter((d) => String(d.id || '').startsWith(DIRT_PREFIX));
  assert.equal(mine().length, n);
  assert.ok(mine().every((d) => !d.hidden));
  applyUpkeepDirt(st, 'clean-s01', 0.5);
  const hidden = mine().filter((d) => d.hidden).length;
  assert.ok(hidden > 0 && hidden < n, `about half gone (${hidden} of ${n})`);
  applyUpkeepDirt(st, 'clean-s01', 1);
  assert.ok(mine().every((d) => d.hidden));
  applyUpkeepDirt(st, '', 0);
  assert.equal(st.layers.find((l) => l.id === 'middleground').decos.length, before, 'the street as it was');
});

test("a tower's three stages: ground, then walls, then moss, outside and in its lobby", () => {
  for (const u of Object.values(UPKEEP_TOWERS)) {
    const { id } = u;
    const front = upkeepDirt(street(u.tsid), id);
    const lobbyStreet = street(u.lobby);
    applyTowerLobbyLook(lobbyStreet, true);
    const lobby = upkeepDirt(lobbyStreet, id);
    for (const [where, pieces] of [['front', front], ['lobby', lobby]]) {
      for (let stage = 0; stage < 3; stage += 1) {
        const n = pieces.filter((p) => p.clearAt > stage / 3 && p.clearAt <= (stage + 1) / 3).length;
        assert.ok(n >= 3, `${id} ${where}: stage ${stage + 1} clears ${n} pieces`);
      }
      for (const p of pieces) assert.ok(decoNames.has(p.sprite), `${id} ${where}: ${p.sprite} is CC0 deco art`);
    }
    assert.ok(lobby.some((p) => p.layer === 'middleground') && lobby.some((p) => p.layer === 'T_apttower_hall'), 'floor on the walk line, walls in the hall');
    assert.deepEqual(upkeepForStreet(id, u.lobby)?.where, 'lobby');
  }
});

test('the featured line names a cleanup by its board', () => {
  assert.equal(featuredTitle({ kind: 'upkeep', jobId: 'clean-s01', label: 'Alpine Vista' }), 'Clean Up Alpine Vista');
  const src = readFileSync(join(ROOT, 'public/js/featured-project.js'), 'utf8');
  assert.match(src, /cleanup of \$\{p\.label\}/);
});

test('boardStreets cache invalidates when mergeUpkeep mutates catalog.byStreet mid-session', () => {
  const catalog = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/street-jobs.json'), 'utf8'));
  // Warm boardsCache BEFORE any upkeep job is merged:
  assert.equal(boardStreets(catalog).get('clean-s01'), undefined);
  assert.equal(mergeUpkeep(catalog, 'clean-s01'), true);
  assert.deepEqual(boardStreets(catalog).get('clean-s01'), ['GCR3MQK9NPJ191K']);

  const state = normalizeStreetJobState({ initialized: true });
  const entry = projectEntry(state, catalog, 'clean-s01', { phase: 0, got: {}, mine: { job_upkeep_street_1: 10 }, startedAt: 1, readyAt: 0, doneAt: 0 });
  assert.equal(entry.board, 'GCR3MQK9NPJ191K');
  assert.equal(entry.place, 'GCR3MQK9NPJ191K');

  // Switch to a tower cleanup (two boards: front street + lobby):
  assert.equal(mergeUpkeep(catalog, 'clean-gregarious'), true);
  assert.equal(boardStreets(catalog).get('clean-s01'), undefined);
  assert.deepEqual(boardStreets(catalog).get('clean-gregarious'), ['GLI32G3NUTD100I', 'GA5134UPLRU29OH']);

  // End cleanup:
  assert.equal(mergeUpkeep(catalog, ''), true);
  assert.equal(boardStreets(catalog).get('clean-gregarious'), undefined);
});

test('cross-day rolled-over cleanup rewards still pay out and ACK; unknown jobs are never ACKed; force-restart clears stale doneAt', async () => {
  const saved = {};
  const prevUpkeep = upkeepRunning();
  for (const k of ['document', 'window', 'fetch', 'PIXI', 'GRODDLE_MODE']) saved[k] = globalThis[k];
  try {
    globalThis.GRODDLE_MODE = 'multiplayer';
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const body = new FakeEl('body');
    globalThis.document = {
      baseURI: 'https://groddle.localhost/',
      createElement: (t) => new FakeEl(t),
      createTextNode: (t) => ({ text: t }),
      head: new FakeEl('head'),
      body,
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
    };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(join(ROOT, 'public', rel), 'utf8')) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };

    const handlers = new Map();
    const client = {
      state: 'online',
      street: 'GCR3MQK9NPJ191K',
      me: { id: 42, name: 'Ada', aptTowers: [], upkeep: 'clean-s02' },
      sent: [],
      on(type, fn) {
        if (!handlers.has(type)) handlers.set(type, new Set());
        handlers.get(type).add(fn);
        return () => handlers.get(type)?.delete(fn);
      },
      send(t, payload = {}) {
        this.sent.push({ t, ...payload });
        return true;
      },
      emit(type, payload) {
        for (const fn of handlers.get(type) || []) fn(payload);
      },
      msg(m) {
        if (m.t === 'upkeep') this.me = { ...this.me, upkeep: typeof m.job === 'string' ? m.job : '' };
        this.emit(`msg:${m.t}`, m);
      },
    };

    const awards = [];
    const achievements = [];
    const engine = {
      mode: 'multiplayer',
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: 'GCR3MQK9NPJ191K',
      street: street('GCR3MQK9NPJ191K'),
      player: { x: 500, y: 800 },
      interactables: [],
      decoViews: new Map(),
      inv: {},
      pc: { level: 10, energy: 100, energyMax: 200, mood: 100, moodMax: 200, currants: 500, xp: 0, imagination: 0 },
      learnedSkills: [],
      unlockedAchievements: [],
      param: () => null,
      placement: () => [],
      toolState: createToolConditionState(),
      query: (name) => (name === 'realtimeClient' ? client : null),
      register: (t) => t,
      unregister() {},
      say() {},
      setData() {},
      toast() {},
      prompt() {},
      pushActivity() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      playSound() {},
      award(card) { awards.push(card); },
      save() {},
      achievement(k, n) { achievements.push([k, n]); },
      grantAchievement() {},
      busy: () => false,
    };

    setUpkeepRunning('');
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await new Promise((r) => setImmediate(r));

    // Server says today's cleanup is clean-s02 (so clean-s01 and clean-gregarious are NOT in catalog.jobs):
    client.msg({ t: 'project_world', now: Date.now(), built: {}, rest: {} });
    assert.equal(upkeepRunning(), 'clean-s02');
    assert.equal(projectApi.catalog().jobs['clean-s01'], undefined);
    assert.equal(projectApi.catalog().jobs['clean-gregarious'], undefined);
    assert.equal(projectApi.catalog().classes.job_upkeep_tower_1, undefined);

    // 1) Cross-day reward for yesterday's street cleanup (clean-s01, final phase):
    const xpBefore = engine.pc.xp;
    const currantsBefore = engine.pc.currants;
    client.msg({
      t: 'project_reward',
      id: 'job-r-clean-s01-0-a',
      job: 'clean-s01',
      phase: 0,
      cls: 'job_upkeep_street_1',
      final: true,
      participation: 35,
      overall: 35,
      shares: { job_upkeep_street_1: 35 },
      top5: true,
      winner: true,
      rewards: { xp: 400, currants: 120, mood: 50, energy: 50 },
      performance: { xp: 100, currants: 50, items: [{ c: 'gem_diamond', n: 1 }] },
    });
    await new Promise((r) => setImmediate(r));
    assert.ok(engine.pc.xp > xpBefore, 'rolled-over cleanup reward paid XP');
    assert.equal(engine.pc.currants, currantsBefore + 170, 'rolled-over cleanup reward paid currants');
    assert.equal(engine.inv.gem_diamond, 1, 'rolled-over cleanup reward granted performance items');
    assert.ok(achievements.some(([k]) => k === PHASE_WINNER_COUNTER), 'top5 badge counter awarded');
    assert.equal(awards.length, 1);
    assert.match(awards[0].title, /Clean Up Alpine Vista/);
    assert.ok(client.sent.some((m) => m.t === 'project_ack' && m.id === 'job-r-clean-s01-0-a'), 'reward ACKed after payout');

    // 2) Cross-day reward for Saturday's tower cleanup (clean-gregarious, phase 0, class missing from catalog.classes):
    const awardsBeforeTower = awards.length;
    client.msg({
      t: 'project_reward',
      id: 'job-r-clean-greg-0-b',
      job: 'clean-gregarious',
      phase: 0,
      cls: 'job_upkeep_tower_1',
      final: false,
      participation: 20,
      winner: false,
      rewards: { xp: 200, currants: 0, mood: 20, energy: 20 },
      performance: {},
    });
    await new Promise((r) => setImmediate(r));
    assert.equal(awards.length, awardsBeforeTower + 1, 'rolled-over tower cleanup phase 0 shows award card');
    assert.match(awards.at(-1).title, /Clean Up Gregarious Towers: phase 1 of 3/);
    assert.ok(awards.at(-1).steps.some((st) => /Scrub the Walls/.test(st.text)), 'next phase name resolves from UPKEEP_CLASSES');
    assert.ok(client.sent.some((m) => m.t === 'project_ack' && m.id === 'job-r-clean-greg-0-b'));

    // 3) Unresolvable job id: NEVER paid, NEVER ACKed, NEVER marked rewarded:
    const awardsBeforeBad = awards.length;
    client.msg({
      t: 'project_reward',
      id: 'job-r-unknown-0-c',
      job: 'no-such-job-999',
      phase: 0,
      rewards: { xp: 500 },
    });
    await new Promise((r) => setImmediate(r));
    assert.equal(awards.length, awardsBeforeBad);
    assert.equal(client.sent.some((m) => m.t === 'project_ack' && m.id === 'job-r-unknown-0-c'), false, 'unresolvable reward is never ACKed');

    // 4) Admin force: true restarting the same cleanup ID (clean-s01):
    client.msg({ t: 'upkeep', job: 'clean-s01' });
    upkeepFeature.init(engine);
    upkeepFeature.prepareStreet(engine.street, engine);
    for (const p of upkeepDirt(engine.street, 'clean-s01')) {
      engine.decoViews.set(p.id, { visible: true, alpha: p.alpha ?? 1, destroyed: false });
    }
    upkeepFeature.onStreetEnter(engine.street, engine);

    // Mark clean-s01 as finished:
    client.msg({ t: 'project_built', job: 'clean-s01', at: Date.now() });
    assert.equal(projectApi.status('clean-s01').status, 'done');
    upkeepFeature.onTick(16, Date.now() + 1000, engine);
    assert.equal(globalThis.window.groddleUpkeep.state().shown.progress, 1);

    // Admin forces clean-s01 again (same id!):
    const syncsBefore = client.sent.filter((m) => m.t === 'project_sync').length;
    client.msg({ t: 'upkeep', job: 'clean-s01' });
    assert.equal(projectApi.status('clean-s01').status, 'open', 'stale doneAt cleared on force restart');
    assert.ok(client.sent.filter((m) => m.t === 'project_sync').length > syncsBefore, 'force restart triggers project_sync');

    // Next tick in upkeep-feature checks immediately (checkAt = 0) and restores dirt visibility:
    upkeepFeature.onTick(16, 1, engine);
    assert.equal(globalThis.window.groddleUpkeep.state().shown.progress, 0);
    assert.ok([...engine.decoViews.values()].every((spr) => spr.visible === true), 'all dirt sprites visible again after force restart');

    // Also verify project_street with done: 0 clears stale doneAt:
    client.msg({ t: 'project_built', job: 'clean-s01', at: Date.now() });
    assert.equal(projectApi.status('clean-s01').status, 'done');
    client.msg({ t: 'project_street', now: Date.now(), jobs: { 'clean-s01': { phase: 0, got: {}, done: 0 } } });
    assert.equal(projectApi.status('clean-s01').status, 'open');
  } finally {
    setUpkeepRunning(prevUpkeep);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  }
});

const skipPhp = skipWithoutSite || (!HAS_PHP && 'needs the php CLI');

describe("the console's Daily cleanups card: admin status, pause/resume, start/force-start (site)", { skip: skipPhp }, () => {
  const php = (body, input = {}) => JSON.parse(String(execFileSync(PHP, ['-r', `
    require ${JSON.stringify(SITE_DIR)} . '/src/AdminUpkeep.php';
    use Groddle\\Minn\\AdminUpkeep;
    $in = json_decode(stream_get_contents(STDIN), true);
    ${body}`], { input: JSON.stringify(input) })));

  it('administrators only (manage_options), registered in Extension, loaded on AdminConsolePage, actions logged', () => {
    const src = readFileSync(sitePath('src/AdminUpkeep.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/upkeep', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/upkeep', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.equal((src.match(/#\[Route\(/g) || []).length, 2, 'no other route');
    assert.match(src, /private const ADMIN = 'manage_options';/);
    assert.match(src, /\(new RealtimeCall\(\$this->minn\)\)->post\('upkeep', \['op' => 'status'\]\)/);
    assert.match(src, /\(new RealtimeCall\(\$this->minn\)\)->post\('upkeep', \$call\)/);
    assert.match(src, /AdminConsole::recordAction\(\$this->minn->db, \$admin->id, 0, self::KIND,/);
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new AdminUpkeep\(\$minn\)/);
    assert.match(readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8'), /upkeep\.js\?v=" \. self::UPKEEP_ASSET_KEY/);
  });

  it('validates and normalizes callOf payloads (start, optional job & force, pause, resume)', () => {
    const out = php(`echo json_encode(array_map(fn ($b) => AdminUpkeep::callOf($b), $in['b']));`, {
      b: [
        { op: 'pause' },
        { op: 'resume', extra: 1 },
        { op: 'start' },
        { op: 'start', job: '' },
        { op: 'start', job: 'clean-s05', force: false },
        { op: 'start', job: 'clean-gregarious', force: true },
        { op: 'start', force: true },
        { op: 'start', job: 'clean-s25' },
        { op: 'start', job: 'clean-zz' },
        { op: 'start', force: 'yes' },
        { op: 'status' },
        { op: 'delete' },
        {},
        'start',
      ],
    });
    assert.deepEqual(out, [
      { op: 'pause' },
      { op: 'resume' },
      { op: 'start' },
      { op: 'start' },
      { op: 'start', job: 'clean-s05' },
      { op: 'start', job: 'clean-gregarious', force: true },
      { op: 'start', force: true },
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it('parses statusOf and deliveryOf cleanly; delivery and KIND fit groddle_admin_actions columns', () => {
    const out = php(`echo json_encode([AdminUpkeep::statusOf($in['a']), AdminUpkeep::statusOf($in['blocked']), AdminUpkeep::statusOf(null), array_map(fn ($a) => AdminUpkeep::deliveryOf($a), $in['d']), AdminUpkeep::KIND]);`, {
      a: {
        status: 'ok',
        job: 'clean-s05',
        label: 'Doon Way',
        kind: 'street',
        since: 1700000000000,
        phase: 1,
        phases: 1,
        percent: 42,
        done: false,
        day: '2026-12-16',
        note: 'started clean-s05',
        paused: false,
        tower: 'gregarious',
        next: 1700172800000,
        blocked: '',
      },
      blocked: {
        status: 'blocked',
        job: 'clean-s05',
        label: 'Doon Way',
        kind: 'street',
        phase: 1,
        phases: 1,
        percent: 10,
        done: false,
        blocked: 'waits: Doon Way is not finished',
      },
      d: [
        { status: 'ok' },
        { status: 'blocked' },
        { status: 'not restored' },
        { status: 'bad' },
        { status: 'none' },
        null,
      ],
    });
    assert.equal(out[0].server, 'up');
    assert.equal(out[0].job, 'clean-s05');
    assert.equal(out[0].label, 'Doon Way');
    assert.equal(out[0].percent, 42);
    assert.equal(out[0].paused, false);
    assert.equal(out[0].tower, 'gregarious');
    assert.equal(out[1].server, 'up');
    assert.equal(out[1].blocked, 'waits: Doon Way is not finished');
    assert.equal(out[2].server, 'down');
    assert.equal(out[2].job, '');
    assert.deepEqual(out[3], ['live', 'blocked', 'unrest', 'bad', 'none', 'down']);
    assert.ok(out[4].length <= 12);
    for (const d of out[3]) assert.ok(d.length <= 8, d);
  });

  it('the card words, schedule note, and Activity log line are plain with zero em/en-dashes', async () => {
    const card = await import(pathToFileURL(sitePath('console/upkeep.js')).href);
    assert.equal(card.SCHEDULE_NOTE, 'Daily: Sat (towers), Sun to Fri (streets)');
    assert.equal(card.UPKEEP_CHOICES.length, 27, 'auto + 2 towers + 24 streets');
    assert.match(card.upkeepWords(null), /not answering/);
    assert.match(card.upkeepWords({ server: 'up', job: '', paused: false, note: 'paused', next: 0 }), /No cleanup is running right now\. Last morning: paused\./);
    assert.match(card.upkeepWords({ server: 'up', job: 'clean-s05', label: 'Doon Way', phase: 1, phases: 2, percent: 32, done: false, paused: true, next: 0 }), /Clean Up Doon Way \(clean-s05\): phase 1 of 2, 32% done\. Automatic mornings are paused\./);
    assert.match(card.upkeepWords({ server: 'up', job: 'clean-gregarious', label: 'Gregarious Towers', phase: 2, phases: 3, percent: 40, done: false, paused: false, next: 0 }), /phase 2 of 3, 40% done/);
    assert.match(card.pressWords('pause', false, { delivery: 'live' }), /paused/);
    assert.match(card.pressWords('resume', false, { delivery: 'live' }), /resumed/);
    assert.match(card.pressWords('start', true, { delivery: 'live', job: 'clean-s05', label: 'Doon Way' }), /Force-started Clean Up Doon Way/);
    assert.match(card.pressWords('start', false, { delivery: 'blocked', blocked: 'waits: Doon Way is not finished' }), /Force start/);
    const con = await import(pathToFileURL(sitePath('console/console.js')).href);
    assert.equal(con.upkeepLogWords({ op: 'pause' }, 'live'), 'paused automatic daily cleanups');
    assert.equal(con.upkeepLogWords({ op: 'resume' }, 'live'), 'resumed automatic daily cleanups');
    assert.equal(con.upkeepLogWords({ op: 'start', job: 'clean-s05', label: 'Doon Way' }, 'live'), 'started Clean Up Doon Way');
    assert.equal(con.upkeepLogWords({ op: 'start', job: 'clean-s05', label: 'Doon Way', force: true }, 'live'), 'force-started Clean Up Doon Way');
    assert.match(con.upkeepLogWords({ op: 'start', job: 'clean-s05', label: 'Doon Way' }, 'blocked'), /unfinished/);
    for (const f of ['console/upkeep.js', 'src/AdminUpkeep.php']) {
      assert.doesNotMatch(readFileSync(sitePath(f), 'utf8'), /[—–]|Glitch(?!mas| never)/, f);
    }
  });
});
