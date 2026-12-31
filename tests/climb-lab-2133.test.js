/**
 * #2133: Climb Lab fixes (LCLIMBLAB000001):
 *   (a) Resting on a ledge stays upright in idle/walk pose with feet on top (no 34 px freeInset sink)
 *       and hides the chalkbag while standing on a ledge.
 *   (b) "Overhangs need a rope" anchors boundary holds at skipped stretch entry/exit (no grid-rounding
 *       gap inflation) and lets an unroped Expert dyno across short overhangs (including first overhang)
 *       while long roofs (leaning wall, 464 px) still require a rope.
 *   (c) Summit never leaves a 0.6 px stub hold before profile.length; summit threshold is widened to
 *       profile.length - 2; and lunge near/at the summit targets profile.length (miss: false) or emits top.
 *
 * Run: node --test tests/climb-lab-2133.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CLIMB_LAB_TSID,
  attach,
  buildProfile,
  climbTuning,
  holdsOf,
  lunge,
  newClimber,
  placeOnWall,
  pointAt,
  restStops,
  segmentAt,
  stepWall,
  tierTuning,
} from '../public/js/climb-lab.js?v=90d82746';
import { startClimbLab } from '../public/js/climb-lab-boot.js?v=8f08c0aa';
import { climbLabStreet } from '../public/js/climb-lab-street.js?v=31f25864';
import { climbLabFeature, climbLabFeatureState, climbLabOwner } from '../public/js/features/climb-lab-feature.js?v=267cfa13';
import { fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const DATA = JSON.parse(readFileSync(join(root, 'public/assets/lab/climb-lab.json'), 'utf8'));
const PROFILE = buildProfile(DATA);
const GROUND_Y = Number(DATA.height) + Number(DATA.groundY || 0);

function makeEngine() {
  const data = {};
  const targets = [];
  const toasts = [];
  const anims = [];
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
    playSound: () => {},
    setPlayerAnim: (a) => { anims.push(a); },
    applyPlayerFacing: () => {},
    snapCamera: () => {},
    get data() { return data; },
    get targets() { return targets; },
    get toasts() { return toasts; },
    get anims() { return anims; },
  };
}

let lastEngine = null;
const prevWindow = globalThis.window;
const prevPixi = globalThis.PIXI;

afterEach(() => {
  if (lastEngine) climbLabFeature.onStreetClear(lastEngine);
  climbLabFeatureState.on = false;
  climbLabFeatureState.panel = null;
  lastEngine = null;
  if (prevWindow === undefined) delete globalThis.window;
  else globalThis.window = prevWindow;
  if (prevPixi === undefined) delete globalThis.PIXI;
  else globalThis.PIXI = prevPixi;
});

async function enterLab(tier = 'expert') {
  globalThis.PIXI = fakePixi;
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
  };
  await startClimbLab(`?climblab=${tier}&climbpanel=0`, {
    mode: 'solo',
    fetchJson: async () => DATA,
  });
  const engine = makeEngine();
  lastEngine = engine;
  climbLabFeature.onStreetEnter(climbLabStreet(DATA), engine);
  const wallTarget = engine.targets.find((t) => t.classId === 'climb_lab_wall');
  return { engine, wallTarget };
}

describe('#2133(a): free climber resting on a ledge stands cleanly on top without sinking or chalkbag', () => {
  it('placeOnWall omits freeInset on ledges while keeping freeInset on faces/slabs/overhangs', () => {
    const tune = tierTuning(climbTuning(), 'expert');
    const c = newClimber({ tier: 'expert' });

    for (const stop of restStops(PROFILE)) {
      placeOnWall(c, PROFILE, stop.s, tune);
      const p = pointAt(PROFILE, stop.s);
      assert.equal(p.seg.kind, 'ledge');
      assert.equal(c.x, p.x, `${stop.name}: feet x on ledge without inset`);
      assert.equal(c.y, p.y, `${stop.name}: feet y on top of ledge (no 34 px sink)`);
    }

    const face = PROFILE.segs.find((s) => s.kind === 'face' && s.len > 100);
    const fs = face.s0 + 50;
    placeOnWall(c, PROFILE, fs, tune);
    const fp = pointAt(PROFILE, fs);
    assert.ok(Math.abs(c.x - (fp.x - fp.seg.nx * tune.freeInset)) < 1e-6, 'face keeps freeInset');
    assert.ok(Math.abs(c.y - (fp.y - fp.seg.ny * tune.freeInset)) < 1e-6, 'face keeps freeInset');
  });

  it('syncPlayer switches to idle/walk with onGround=true and drawGear hides chalkbag on a ledge', async () => {
    const { engine } = await enterLab('expert');
    const st = climbLabFeatureState;
    const [ledge1] = restStops(PROFILE);
    const ledgeHold = st.holds.find((h) => segmentAt(st.profile, h)?.i === ledge1.seg);
    assert.ok(ledgeHold != null, 'ledge 1 has a hold');

    // Place Expert climber on ledge 1 at rest.
    globalThis.window.groddleClimbLab.at(ledgeHold);
    climbLabFeature.onTick(16, 1000, engine);

    assert.equal(st.c.mode, 'wall');
    assert.equal(st.c.look, 'free');
    assert.equal(segmentAt(st.profile, st.c.s).kind, 'ledge');
    const lp = pointAt(st.profile, st.c.s);
    assert.equal(engine.player.x, lp.x);
    assert.equal(engine.player.y, lp.y);
    assert.equal(engine.player.onGround, true);
    assert.equal(engine.player.vy, 0);
    assert.ok(engine.player.vx !== 0, 'player.vx preserves facing on ledge');
    assert.equal(engine.anims[engine.anims.length - 1], 'idle');
    assert.equal(st.chalkbag.visible, false, 'chalkbag hidden while standing on ledge');

    // Moving onto a face returns to climb pose with onGround=false and visible chalkbag.
    const face = PROFILE.segs.find((s) => s.kind === 'face' && s.s0 > ledge1.s);
    globalThis.window.groddleClimbLab.at(face.s0 + 50);
    climbLabFeature.onTick(16, 1050, engine);

    assert.equal(segmentAt(st.profile, st.c.s).kind, 'face');
    assert.equal(engine.player.onGround, false);
    assert.equal(engine.anims[engine.anims.length - 1], 'climb');
    assert.equal(st.chalkbag.visible, true, 'chalkbag visible on rock face');

    // Mid-reach/mid-lunge on a ledge keeps climb pose and chalkbag visible until settled.
    globalThis.window.groddleClimbLab.at(ledgeHold);
    st.c.move = { from: st.c.s, to: st.c.s + 54, t: 10, ms: 180, lunge: false };
    climbLabOwner.input({ up: false, down: false, left: false, right: false, jump: false, dt: 1 }, engine);
    climbLabFeature.onTick(16, 1100, engine);
    assert.equal(engine.player.onGround, false);
    assert.equal(engine.anims[engine.anims.length - 1], 'climb');
    assert.equal(st.chalkbag.visible, true, 'chalkbag visible mid-reach');
  });
});

describe('#2133(b): Overhangs need a rope anchors boundary holds and allows lunging short overhangs', () => {
  it('holdsOf anchors holds right at skipped stretch boundaries without placing holds inside overhangs', () => {
    const strict = holdsOf(PROFILE, { spacing: 54, roped: false, overhangNeedsRope: true });
    const over = PROFILE.segs.filter((s) => s.kind === 'overhang');
    assert.ok(!strict.some((h) => over.some((s) => h > s.s0 + 1 && h < s.s1 - 1)), 'zero interior overhang holds');

    // First overhang stretch (segs 6+7+8): raw span 1285.1 -> 1513.0 (227.9 px), no longer inflated to 324 px.
    const seg6 = PROFILE.segs[6];
    const seg8 = PROFILE.segs[8];
    const belowFirst = strict.filter((h) => h <= seg6.s0).pop();
    const aboveFirst = strict.find((h) => h >= seg8.s1 - 1e-6);
    assert.ok(seg6.s0 - belowFirst <= 1, `entry hold anchored at seg 6 lip (${belowFirst} vs ${seg6.s0})`);
    assert.ok(Math.abs(aboveFirst - seg8.s1) < 1e-6, `exit hold anchored at seg 8 top (${aboveFirst} vs ${seg8.s1})`);
    assert.ok(aboveFirst - belowFirst < 230, `gap not inflated by grid rounding (${(aboveFirst - belowFirst).toFixed(1)} px)`);

    // Cloud overhang (seg 31, 130 px): no longer inflated to 216 px; fits within default lungeReach (160).
    const seg31 = PROFILE.segs[31];
    const belowCloud = strict.filter((h) => h <= seg31.s0).pop();
    const aboveCloud = strict.find((h) => h >= seg31.s1 - 1e-6);
    assert.ok(aboveCloud - belowCloud <= 132, `cloud overhang gap ${(aboveCloud - belowCloud).toFixed(1)} px <= 132`);
  });

  it('unroped Expert with overhangNeedsRope can lunge across first/cloud/last overhang, but misses long roof (leaning wall)', () => {
    const tune = { ...tierTuning(climbTuning(), 'expert'), overhangNeedsRope: true };
    const holds = holdsOf(PROFILE, { spacing: tune.holdSpacing, roped: false, overhangNeedsRope: true });
    const ctx = { profile: PROFILE, tune, dt: 1, dtMs: 1000 / 60, holds };

    // Short overhangs that should be lungeable:
    for (const [label, segIdx, exitIdx] of [
      ['first overhang', 6, 8],
      ['cloud overhang', 31, 31],
      ['last overhang', 38, 38],
    ]) {
      const entry = holds.filter((h) => h <= PROFILE.segs[segIdx].s0).pop();
      const exit = PROFILE.segs[exitIdx].s1;
      const c = newClimber({ tier: 'expert' });
      attach(c, PROFILE, entry, tune, holds);
      const ev = lunge(c, ctx);
      assert.equal(ev[0].type, 'lunge', label);
      assert.equal(ev[0].miss, false, `${label}: lunge reaches upper exit hold`);
      assert.ok(Math.abs(ev[0].to - exit) < 1e-6, `${label}: targets exit hold ${exit.toFixed(1)}, got ${ev[0].to.toFixed(1)}`);
      for (let i = 0; i < 120 && c.move; i += 1) stepWall(c, {}, ctx);
      assert.equal(c.mode, 'wall', `${label}: stays on wall after catching hold`);
      assert.ok(Math.abs(c.s - exit) < 1e-6, `${label}: landed on exit hold`);
    }

    // Long roof (leaning wall, segs 24+25, 463.4 px) truly requires a rope -> lunge misses.
    const longEntry = holds.filter((h) => h <= PROFILE.segs[24].s0).pop();
    const cLong = newClimber({ tier: 'expert' });
    attach(cLong, PROFILE, longEntry, tune, holds);
    const evLong = lunge(cLong, ctx);
    assert.equal(evLong[0].type, 'lunge');
    assert.equal(evLong[0].miss, true, '463 px leaning wall still requires a rope');
  });
});

describe('#2133(c): Expert summit 0.6 px stub hold bug fixed', () => {
  it('holdsOf replaces a tiny tail hold with profile.length instead of appending a 0.6 px stub', () => {
    // Synthetic straight wall whose length 7506.58 leaves 7506.0 (0.58 px below summit) on a 54 px grid.
    const synthetic = buildProfile({
      width: 1100,
      height: 7600,
      groundY: 0,
      profile: [[600, 0, 'base'], [600, 7506.58, 'summit']],
    });
    const sh = holdsOf(synthetic, { spacing: 54 });
    assert.equal(sh[sh.length - 1], synthetic.length);
    assert.ok(sh[sh.length - 1] - sh[sh.length - 2] >= 54 * 0.4, `no stub hold: last gap = ${(sh[sh.length - 1] - sh[sh.length - 2]).toFixed(2)}`);

    // Real Climb Lab profile (both default and strict): ends cleanly at profile.length with no stub.
    for (const overhangNeedsRope of [false, true]) {
      const h = holdsOf(PROFILE, { spacing: 54, overhangNeedsRope });
      assert.equal(h[h.length - 1], PROFILE.length);
      assert.ok(h[h.length - 1] - h[h.length - 2] >= 54 * 0.4, `overhangNeedsRope=${overhangNeedsRope}: no stub hold`);
    }
  });

  it('summit threshold is profile.length - 2 and lunge near/at summit never misses', async () => {
    const tune = tierTuning(climbTuning(), 'expert');
    const holds = holdsOf(PROFILE, { spacing: tune.holdSpacing });
    const ctx = { profile: PROFILE, tune, dt: 1, dtMs: 1000 / 60, holds };

    // At 7506.0 (0.58 px below 7506.58), pressing Up finishes the summit instead of missing.
    const cUp = newClimber({ tier: 'expert' });
    attach(cUp, PROFILE, PROFILE.length - 0.6, tune);
    cUp.s = PROFILE.length - 0.6;
    const upEvs = stepWall(cUp, { up: true }, ctx);
    assert.deepEqual(upEvs.map((e) => e.type), ['top']);

    // At 7506.0, pressing Space (lunge) also emits top instead of "Missed the hold!".
    const lungeAtTop = lunge(cUp, ctx);
    assert.deepEqual(lungeAtTop.map((e) => e.type), ['top']);

    // Within lungeReach of summit (even if holds array lacked summit hold), lunge targets profile.length with miss: false.
    const cNear = newClimber({ tier: 'expert' });
    attach(cNear, PROFILE, PROFILE.length - 80, tune);
    const nearEv = lunge(cNear, { ...ctx, holds: [0, PROFILE.length - 80] });
    assert.equal(nearEv[0].type, 'lunge');
    assert.equal(nearEv[0].miss, false);
    assert.equal(nearEv[0].to, PROFILE.length);

    // Feature-level: pressing Up at profile.length - 1.5 steps off onto summit cleanly.
    const { engine } = await enterLab('expert');
    globalThis.window.groddleClimbLab.at(PROFILE.length - 50);
    climbLabFeatureState.c.s = PROFILE.length - 1.5;
    climbLabFeatureState.c.move = null;
    climbLabOwner.input({ up: true, down: false, left: false, right: false, jump: false, dt: 1 }, engine);
    assert.equal(climbLabFeatureState.c.mode, 'off');
    assert.equal(climbLabFeatureState.lastEvent, 'summit');
    assert.ok(!engine.toasts.some((t) => /Missed the hold/i.test(t)), 'never says Missed the hold at summit');
  });
});
