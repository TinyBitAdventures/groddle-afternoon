/**
 * I519: Climb Lab Summit Celebration & Personal Best Tracker (Normal + Expert).
 *
 * Covers pure timer/record helpers in public/js/climb-lab.js, pass-through storage in
 * public/js/practice-mode.js, and full summit celebration / anti-cheat run lifecycle in
 * public/js/features/climb-lab-feature.js.
 *
 * Run: node --test tests/climb-lab-summit-i519.test.js
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import {
  CLIMB_LAB_TSID,
  CLIMB_RECORDS_KEY,
  climbModeBucket,
  emptyClimbRecords,
  formatClimbTime,
  invalidateClimbRun,
  parseClimbRecords,
  recordSummitClear,
  serializeClimbRecords,
  startClimbRun,
} from '../public/js/climb-lab.js?v=412b97ee';
import { startClimbLab } from '../public/js/climb-lab-boot.js?v=d6588b6c';
import { climbLabStreet } from '../public/js/climb-lab-street.js?v=e43f569f';
import { climbLabFeature, climbLabFeatureState, climbLabOwner } from '../public/js/features/climb-lab-feature.js?v=52af893e';
import { SOUND_FILES } from '../public/js/sound-keys.js?v=c5e48df6';
import { fakePixi, FakeEl } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const DATA = JSON.parse(readFileSync(join(root, 'public/assets/lab/climb-lab.json'), 'utf8'));
const GROUND_Y = Number(DATA.height) + Number(DATA.groundY || 0);

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(String(k)) ? map.get(String(k)) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    clear: () => { map.clear(); },
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
    _map: map,
  };
}

function makeFakeDocument() {
  const body = new FakeEl('body');
  const byId = new Map();
  const makeEl = (tag) => {
    const el = new FakeEl(tag);
    el.remove = () => {
      const idx = body.children.indexOf(el);
      if (idx >= 0) body.children.splice(idx, 1);
      if (el.id && byId.get(el.id) === el) byId.delete(el.id);
    };
    return el;
  };
  const origAppend = body.append.bind(body);
  body.append = (...kids) => {
    origAppend(...kids);
    for (const k of kids) {
      if (k?.id) byId.set(k.id, k);
    }
  };
  return {
    body,
    documentElement: { dataset: {} },
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => byId.get(id) ?? null,
    addEventListener() {},
  };
}

function makeEngine() {
  const data = {};
  const targets = [];
  const toasts = [];
  const sounds = [];
  let achievementCalls = 0;
  return {
    streetTsid: CLIMB_LAB_TSID,
    PIXI: fakePixi,
    entityLayer: new fakePixi.Container(),
    inv: {},
    platforms: [],
    player: { x: 200, y: GROUND_Y, vx: 0, vy: 0, rotation: 0, onGround: true, scale: { x: 1, y: 1 } },
    setData: (k, v) => { data[k] = v; },
    refreshPack: () => {},
    register: (t) => { targets.push(t); return t; },
    unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
    toast: (msg) => { toasts.push(String(msg)); },
    playSound: (key, opts) => { sounds.push({ key, opts }); },
    achievement: () => { achievementCalls += 1; },
    setPlayerAnim: () => {},
    applyPlayerFacing: () => {},
    snapCamera: () => {},
    get data() { return data; },
    get targets() { return targets; },
    get toasts() { return toasts; },
    get sounds() { return sounds; },
    get achievementCalls() { return achievementCalls; },
  };
}

let lastEngine = null;
const prevWindow = globalThis.window;
const prevDocument = globalThis.document;
const prevPixi = globalThis.PIXI;

afterEach(() => {
  if (lastEngine) climbLabFeature.onStreetClear(lastEngine);
  climbLabFeatureState.on = false;
  climbLabFeatureState.panel = null;
  lastEngine = null;
  if (prevWindow === undefined) delete globalThis.window;
  else globalThis.window = prevWindow;
  if (prevDocument === undefined) delete globalThis.document;
  else globalThis.document = prevDocument;
  if (prevPixi === undefined) delete globalThis.PIXI;
  else globalThis.PIXI = prevPixi;
});

async function enterLab({ tier = 'novice', panel = false, storage = memoryStorage(), withDoc = false } = {}) {
  globalThis.PIXI = fakePixi;
  globalThis.window = {
    localStorage: storage,
    addEventListener() {},
    removeEventListener() {},
  };
  if (withDoc) globalThis.document = makeFakeDocument();
  else delete globalThis.document;

  const started = await startClimbLab(`?climblab=${tier}${panel ? '' : '&climbpanel=0'}`, {
    mode: 'solo',
    fetchJson: async () => DATA,
  });
  assert.equal(started?.tsid, CLIMB_LAB_TSID);
  const engine = makeEngine();
  lastEngine = engine;
  climbLabFeature.onStreetEnter(climbLabStreet(DATA), engine);
  const wallTarget = engine.targets.find((t) => t.classId === 'climb_lab_wall');
  return { engine, wallTarget, storage };
}

/** Reach the summit cleanly from an active on-wall climb by advancing c.s to the top and pressing Up. */
function reachSummitNormally(engine, elapsedMs = 42800) {
  const st = climbLabFeatureState;
  if (st.run) st.run.startedAt = Date.now() - elapsedMs;
  st.c.s = st.profile.length;
  st.c.clip = null;
  climbLabOwner.input({ up: true, down: false, left: false, right: false, jump: false, dt: 1 }, engine);
}

describe('I519 pure helpers (public/js/climb-lab.js)', () => {
  it('maps tier + look into normal vs expert buckets', () => {
    assert.equal(CLIMB_RECORDS_KEY, 'groddle.climblab.records.v1');
    assert.equal(climbModeBucket('novice', 'auto'), 'normal');
    assert.equal(climbModeBucket('novice', 'free'), 'normal');
    assert.equal(climbModeBucket('intermediate', 'auto'), 'normal');
    assert.equal(climbModeBucket('expert', 'auto'), 'expert');
    assert.equal(climbModeBucket('expert', 'free'), 'expert');
    assert.equal(climbModeBucket('expert', 'walk'), 'normal');
  });

  it('parses, clamps, and serializes records defensively', () => {
    const empty = emptyClimbRecords();
    assert.deepEqual(empty, {
      version: 1,
      normal: { clears: 0, bestMs: null, bestTier: null, lastAt: null },
      expert: { clears: 0, bestMs: null, bestTier: null, lastAt: null },
    });
    assert.deepEqual(parseClimbRecords(null), empty);
    assert.deepEqual(parseClimbRecords('not json{'), empty);
    assert.deepEqual(parseClimbRecords('{"normal":{"clears":-5,"bestMs":1200},"expert":{"clears":2.9,"bestMs":-10,"bestTier":"bogus","lastAt":"bad"}}'), {
      version: 1,
      normal: { clears: 0, bestMs: null, bestTier: null, lastAt: null },
      expert: { clears: 2, bestMs: null, bestTier: null, lastAt: null },
    });

    const sample = {
      version: 1,
      normal: { clears: 3, bestMs: 42800, bestTier: 'intermediate', lastAt: 1700000000000 },
      expert: { clears: 1, bestMs: 84300, bestTier: 'expert', lastAt: 1700000050000 },
    };
    const json = serializeClimbRecords(sample);
    assert.deepEqual(parseClimbRecords(json), sample);
  });

  it('starts, invalidates, and records runs with PB and bothConquered tracking', () => {
    let rec = emptyClimbRecords();

    const r1 = startClimbRun(1000, { tier: 'novice', look: 'auto', fromBase: true, tuningDirty: false });
    assert.deepEqual(r1, {
      startedAt: 1000,
      tier: 'novice',
      bucket: 'normal',
      eligible: true,
      cheated: false,
      finished: false,
    });

    const c1 = recordSummitClear(rec, r1, 61500);
    assert.equal(c1.counted, true);
    assert.equal(c1.bucket, 'normal');
    assert.equal(c1.tier, 'novice');
    assert.equal(c1.elapsedMs, 60500);
    assert.equal(c1.clears, 1);
    assert.equal(c1.bestMs, 60500);
    assert.equal(c1.prevBestMs, null);
    assert.equal(c1.isFirstClear, true);
    assert.equal(c1.isNewBest, true);
    assert.equal(c1.bothConquered, false);
    assert.equal(r1.finished, true);
    rec = c1.records;

    // Re-submitting the same finished run never double-counts
    const dup = recordSummitClear(rec, r1, 62000);
    assert.equal(dup.counted, false);
    assert.equal(dup.reason, 'already-finished');
    assert.equal(dup.records.normal.clears, 1);

    // Slower Normal clear keeps old PB
    const r2 = startClimbRun(100000, { tier: 'novice', look: 'walk', fromBase: true, tuningDirty: false });
    const c2 = recordSummitClear(rec, r2, 175000);
    assert.equal(c2.counted, true);
    assert.equal(c2.clears, 2);
    assert.equal(c2.isFirstClear, false);
    assert.equal(c2.isNewBest, false);
    assert.equal(c2.bestMs, 60500);
    assert.equal(c2.prevBestMs, 60500);
    rec = c2.records;

    // Faster Normal (Intermediate) clear sets new PB
    const r3 = startClimbRun(200000, { tier: 'intermediate', look: 'auto', fromBase: true, tuningDirty: false });
    const c3 = recordSummitClear(rec, r3, 242800);
    assert.equal(c3.counted, true);
    assert.equal(c3.clears, 3);
    assert.equal(c3.isNewBest, true);
    assert.equal(c3.bestMs, 42800);
    assert.equal(c3.prevBestMs, 60500);
    assert.equal(c3.records.normal.bestTier, 'intermediate');
    rec = c3.records;

    // Invalidated run never counts
    const rBad = startClimbRun(300000, { tier: 'expert', look: 'free', fromBase: true, tuningDirty: false });
    invalidateClimbRun(rBad, 'teleport');
    assert.equal(rBad.eligible, false);
    assert.equal(rBad.cheated, true);
    assert.equal(rBad.reason, 'teleport');
    const cBad = recordSummitClear(rec, rBad, 310000);
    assert.equal(cBad.counted, false);
    assert.equal(cBad.reason, 'teleport');
    assert.equal(cBad.records.expert.clears, 0);

    // Non-base or dirty-tuning starts are invalid
    const rMid = startClimbRun(300000, { tier: 'expert', look: 'free', fromBase: false, tuningDirty: false });
    assert.equal(rMid.eligible, false);
    assert.equal(recordSummitClear(rec, rMid, 310000).counted, false);

    const rDirty = startClimbRun(300000, { tier: 'expert', look: 'free', fromBase: true, tuningDirty: true });
    assert.equal(rDirty.eligible, false);
    assert.equal(recordSummitClear(rec, rDirty, 310000).counted, false);

    // Valid Expert clear completes both buckets
    const rExp = startClimbRun(400000, { tier: 'expert', look: 'auto', fromBase: true, tuningDirty: false });
    const cExp = recordSummitClear(rec, rExp, 431200);
    assert.equal(cExp.counted, true);
    assert.equal(cExp.bucket, 'expert');
    assert.equal(cExp.isFirstClear, true);
    assert.equal(cExp.isNewBest, true);
    assert.equal(cExp.bothConquered, true);
    assert.equal(cExp.records.expert.clears, 1);
    assert.equal(cExp.records.expert.bestMs, 31200);
  });

  it('formats climb times cleanly without dashes', () => {
    assert.equal(formatClimbTime(0), '0.0s');
    assert.equal(formatClimbTime(42800), '42.8s');
    assert.equal(formatClimbTime(59949), '59.9s');
    assert.equal(formatClimbTime(59950), '1:00.0');
    assert.equal(formatClimbTime(60000), '1:00.0');
    assert.equal(formatClimbTime(84300), '1:24.3');
    assert.equal(formatClimbTime(605040), '10:05.0');
    assert.equal(formatClimbTime(null), '');
    assert.equal(formatClimbTime(undefined), '');
    assert.equal(formatClimbTime(NaN), '');
    assert.doesNotMatch(formatClimbTime(84300), /[—–-]/);
  });
});

describe('I519 Climb Lab feature summit celebration & personal bests', () => {
  it('records Normal + Expert base-to-summit clears, updates PBs, persists across reload, and never calls engine.achievement', async () => {
    const storage = memoryStorage();
    const { engine, wallTarget } = await enterLab({ tier: 'novice', panel: true, storage, withDoc: true });

    // Rope up and attach from base -> starts a valid Normal run
    climbLabFeature.runVerb(wallTarget, 'ropeup', engine);
    climbLabFeature.runVerb(wallTarget, 'climb', engine);
    assert.equal(climbLabFeatureState.run?.eligible, true);
    assert.equal(climbLabFeatureState.run?.bucket, 'normal');

    // First Normal summit clear (55.0s)
    reachSummitNormally(engine, 55000);
    assert.equal(engine.achievementCalls, 0, 'never awards global Glitch achievements');
    assert.ok(engine.sounds.length >= 1, 'plays celebratory summit sound');
    for (const s of engine.sounds) {
      assert.ok(Object.prototype.hasOwnProperty.call(SOUND_FILES, s.key), `valid sound key: ${s.key}`);
    }
    assert.ok(climbLabFeatureState.puffs.length >= 14, 'spawns summit celebration confetti + puffs');

    const banner1 = globalThis.document.getElementById('climb-lab-summit-banner');
    assert.ok(banner1, 'mounts #climb-lab-summit-banner');
    assert.equal(banner1.getAttribute('role'), 'status');
    assert.match(banner1.innerHTML, /Summit Conquered!/);
    assert.match(banner1.innerHTML, /First clear!/);
    assert.doesNotMatch(banner1.innerHTML, /[—–]/, 'no em/en dashes in banner copy');
    assert.doesNotMatch(engine.toasts.join(' '), /[—–]/, 'no em/en dashes in toast copy');

    assert.equal(engine.data.climbNormalClears, '1');
    assert.ok(engine.data.climbNormalBest.endsWith('s'));
    assert.equal(engine.data.climbExpertClears, '0');
    assert.ok(engine.data.climbSummitBanner.includes('Summit Conquered!'));
    assert.ok(storage.getItem(CLIMB_RECORDS_KEY), 'persists records to localStorage');

    // Faster Normal clear (40.0s) updates PB
    globalThis.window.groddleClimbLab.goTo('base');
    assert.equal(climbLabFeatureState.run, null);
    climbLabFeature.runVerb(wallTarget, 'climb', engine);
    reachSummitNormally(engine, 40000);
    assert.equal(engine.data.climbNormalClears, '2');
    const afterNorm2 = globalThis.window.groddleClimbLab.summit();
    assert.equal(afterNorm2.counted, true);
    assert.equal(afterNorm2.isNewBest, true);
    assert.equal(afterNorm2.isFirstClear, false);
    assert.ok(afterNorm2.bestMs < afterNorm2.prevBestMs);
    assert.match(globalThis.document.getElementById('climb-lab-summit-banner').innerHTML, /New Personal Best!/);

    // Reload into Expert mode with the same storage -> Normal PB persists!
    climbLabFeature.onStreetClear(engine);
    assert.equal(globalThis.document.getElementById('climb-lab-summit-banner'), null, 'onStreetClear removes banner');
    assert.equal(climbLabFeatureState.summitBannerTimer, null, 'onStreetClear clears banner timer');
    climbLabFeatureState.on = false;
    climbLabFeatureState.panel = null;

    const exp = await enterLab({ tier: 'expert', panel: true, storage, withDoc: true });
    assert.equal(exp.engine.data.climbNormalClears, '2', 'Normal clears restored from storage');
    assert.equal(exp.engine.data.climbExpertClears, '0');

    // Base-to-summit Expert clear conquers both!
    climbLabFeature.runVerb(exp.wallTarget, 'climb', exp.engine);
    assert.equal(climbLabFeatureState.run?.eligible, true);
    assert.equal(climbLabFeatureState.run?.bucket, 'expert');
    reachSummitNormally(exp.engine, 31200);

    assert.equal(exp.engine.achievementCalls, 0);
    assert.equal(exp.engine.data.climbExpertClears, '1');
    assert.equal(globalThis.window.groddleClimbLab.records().expert.clears, 1);
    assert.equal(globalThis.window.groddleClimbLab.summit().bothConquered, true);
    const bannerBoth = globalThis.document.getElementById('climb-lab-summit-banner');
    assert.match(bannerBoth.innerHTML, /Both Normal &amp; Expert conquered!/);
    assert.doesNotMatch(bannerBoth.innerHTML, /[—–]/);

    // Reset records API clears both storage and published data
    globalThis.window.groddleClimbLab.resetRecords();
    assert.equal(storage.getItem(CLIMB_RECORDS_KEY), null);
    assert.equal(exp.engine.data.climbNormalClears, '0');
    assert.equal(exp.engine.data.climbExpertClears, '0');
    assert.equal(exp.engine.data.climbNormalBest, '');
    assert.equal(exp.engine.data.climbExpertBest, '');
  });

  it('blocks PB recording on Go to summit, mid-climb teleports, tier/look swaps, tuning, overhang rule, and mid-climb resetStamina', async () => {
    const storage = memoryStorage();
    const { engine, wallTarget } = await enterLab({ tier: 'expert', panel: false, storage, withDoc: true });
    const api = globalThis.window.groddleClimbLab;

    // 1. Go to summit -> practice jump banner, 0 clears
    api.goTo('summit');
    assert.equal(api.records().expert.clears, 0);
    assert.equal(api.summit().counted, false);
    assert.equal(api.summit().fromJump, true);
    assert.match(engine.data.climbSummitBanner, /practice jump, not timed/);
    assert.equal(engine.achievementCalls, 0);

    // Helper: start valid base climb, apply cheat, reach summit, assert not counted
    const expectInvalidated = (label, tamper) => {
      api.goTo('base');
      assert.equal(climbLabFeatureState.run, null, `${label}: base clears run`);
      climbLabFeature.runVerb(wallTarget, 'climb', engine);
      assert.equal(climbLabFeatureState.run?.eligible, true, `${label}: starts valid`);
      tamper();
      assert.equal(climbLabFeatureState.run?.eligible, false, `${label}: invalidated`);
      assert.equal(climbLabFeatureState.run?.cheated, true, `${label}: marked cheated`);
      assert.equal(engine.data.climbTimer, 'practice', `${label}: timer shows practice`);
      reachSummitNormally(engine, 15000);
      assert.equal(api.records().normal.clears, 0, `${label}: normal still 0`);
      assert.equal(api.records().expert.clears, 0, `${label}: expert still 0`);
      assert.equal(api.summit().counted, false, `${label}: summit not counted`);
    };

    expectInvalidated('jumpTo mid-wall', () => api.goTo('ledge 1'));
    expectInvalidated('qaApi.at teleport', () => api.at(1200));
    expectInvalidated('setTier mid-climb', () => api.setTier('novice'));
    api.goTo('base');
    api.setTier('expert');
    expectInvalidated('setLook mid-climb', () => api.setLook('walk'));
    api.goTo('base');
    api.setLook('auto');
    expectInvalidated('tuning change mid-climb', () => api.set('expert.climbSpeed', 6));
    // Restore default tuning so subsequent tests start clean
    api.set('expert.climbSpeed', 3.4);
    expectInvalidated('overhangsNeedRope mid-climb', () => api.overhangsNeedRope(true));
    api.overhangsNeedRope(false);
    expectInvalidated('resetStamina mid-climb', () => api.resetStamina());

    // Resetting stamina on the ground BEFORE climbing still allows a valid timed clear!
    api.goTo('base');
    api.resetStamina();
    climbLabFeature.runVerb(wallTarget, 'climb', engine);
    assert.equal(climbLabFeatureState.run?.eligible, true);
    reachSummitNormally(engine, 25000);
    assert.equal(api.records().expert.clears, 1);

    // Pre-climb tuning tweak prevents a valid run
    api.goTo('base');
    api.set('expert.climbSpeed', 5.5);
    climbLabFeature.runVerb(wallTarget, 'climb', engine);
    assert.equal(climbLabFeatureState.run?.eligible, false);
    reachSummitNormally(engine, 10000);
    assert.equal(api.records().expert.clears, 1, 'dirty pre-climb tuning did not count');
  });

  it('clears active run when returning to ground via onTick, ropeUp, or untie, and never references engine.achievement', async () => {
    const src = readFileSync(join(root, 'public/js/features/climb-lab-feature.js'), 'utf8');
    assert.doesNotMatch(src, /engine\.achievement/, 'climb-lab-feature must never reference engine.achievement');

    const { engine, wallTarget } = await enterLab({ tier: 'novice', panel: false });
    const api = globalThis.window.groddleClimbLab;
    climbLabFeature.runVerb(wallTarget, 'ropeup', engine);
    climbLabFeature.runVerb(wallTarget, 'climb', engine);
    assert.ok(climbLabFeatureState.run?.eligible);

    // Simulate landing on ground off the wall -> onTick clears st.run
    climbLabFeatureState.c.mode = 'off';
    engine.player.y = GROUND_Y;
    climbLabFeature.onTick(16, 1000, engine);
    assert.equal(climbLabFeatureState.run, null);

    // Rope up / untie while climbing clears st.run
    climbLabFeature.runVerb(wallTarget, 'climb', engine);
    assert.ok(climbLabFeatureState.run?.eligible);
    api.ropeUp();
    assert.equal(climbLabFeatureState.run, null);

    climbLabFeature.runVerb(wallTarget, 'climb', engine);
    assert.ok(climbLabFeatureState.run?.eligible);
    api.untie();
    assert.equal(climbLabFeatureState.run, null);
  });
});

describe('I519 practice-mode.js pass-through for groddle.climblab.*', () => {
  const practiceSrc = readFileSync(join(root, 'public/js/practice-mode.js'), 'utf8');

  function runPracticeMode(search, real, tab) {
    const location = { pathname: '/play/', search, hash: '' };
    const window = {
      location,
      history: { state: null, replaceState(_s, _t, url) { location.search = url.includes('?') ? '?' + url.split('?')[1] : ''; } },
      localStorage: real,
      sessionStorage: tab,
    };
    const document = { documentElement: { dataset: {} }, body: null, getElementById: () => null, addEventListener() {} };
    vm.runInNewContext(practiceSrc, { window, document, URLSearchParams, location, history: window.history });
    return window;
  }

  it('persists groddle.climblab.* in real localStorage across Climb Lab reloads while isolating saves', () => {
    const real = memoryStorage();
    real.setItem('groddle.save.v1', '{"solo":"untouched"}');
    const tab = memoryStorage();

    // First Climb Lab session writes a summit record and a practice save key
    const win1 = runPracticeMode('?climblab=novice', real, tab);
    win1.localStorage.setItem(CLIMB_RECORDS_KEY, '{"version":1,"normal":{"clears":1,"bestMs":42800,"bestTier":"novice","lastAt":1000},"expert":{"clears":0,"bestMs":null,"bestTier":null,"lastAt":null}}');
    win1.localStorage.setItem('groddle.save.v1', '{"solo":"mutated-in-practice"}');

    // Real save is untouched; climb record reached real localStorage
    assert.equal(real.getItem('groddle.save.v1'), '{"solo":"untouched"}');
    assert.match(real.getItem(CLIMB_RECORDS_KEY), /42800/);

    // Reloading Climb Lab (e.g. switching to Expert) wipes lab session keys but keeps climb records
    const win2 = runPracticeMode('?climblab=expert', real, tab);
    assert.match(win2.localStorage.getItem(CLIMB_RECORDS_KEY), /42800/);
    assert.equal(win2.localStorage.getItem('groddle.save.v1'), null);

    // removeItem on climb records passes through to real storage
    win2.localStorage.removeItem(CLIMB_RECORDS_KEY);
    assert.equal(real.getItem(CLIMB_RECORDS_KEY), null);
  });

  it('does not pass groddle.climblab.* through in non-climblab practice mode', () => {
    const real = memoryStorage();
    const tab = memoryStorage();
    const win = runPracticeMode('?practice=1', real, tab);
    win.localStorage.setItem(CLIMB_RECORDS_KEY, 'should-stay-in-tab');
    assert.equal(real.getItem(CLIMB_RECORDS_KEY), null);
    assert.equal(win.localStorage.getItem(CLIMB_RECORDS_KEY), 'should-stay-in-tab');
  });
});
