/**
 * #1485: Climb Lab Novice Mode Moving Wall/Anchor Hitbox & Verb Menu.
 *
 * - `st.wallSprite` tracks the climber and active top anchor dynamically across the full
 *   6,570px cliff while climbing (`mode === 'wall'`, `'bound'`, `'swing'`, `'fall'`) and
 *   tracks the nearest cliff point when standing on the ground or upper ledges (`ledge 1..4`).
 * - `verbsFor` omits `Climb` while `mode === 'wall'` (or swinging/falling), offering active
 *   rope/exit verbs (`Rappel` / `Untie` or `Get off`) instead.
 * - `runVerb('climb')` from an upper ledge attaches at that ledge's height instead of `s = 0`.
 * - Rope-up / attach feedback toasts clearly tell players to hold Up or W (no em/en-dashes).
 *
 * Run: node --test tests/climb-lab-1485.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, it } from 'node:test';

import {
  CLIMB_LAB_TSID,
  buildProfile,
  pointAt,
  ropePivot,
  spotS,
  wallHitBoxFor,
} from '../public/js/climb-lab.js?v=412b97ee';
import { startClimbLab } from '../public/js/climb-lab-boot.js?v=d6588b6c';
import { climbLabStreet } from '../public/js/climb-lab-street.js?v=e43f569f';
import { climbLabFeature, climbLabFeatureState } from '../public/js/features/climb-lab-feature.js?v=defc8c1f';
import { pointInHitBox, spriteWorldHitBox } from '../public/js/pick.js?v=7bd9233d';
import { fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const DATA = JSON.parse(readFileSync(join(root, 'public/assets/lab/climb-lab.json'), 'utf8'));
const PROFILE = buildProfile(DATA);
const GROUND_Y = Number(DATA.height) + Number(DATA.groundY || 0);

function boxDist(box, px, py) {
  const cx = Math.max(box.left, Math.min(box.right, px));
  const cy = Math.max(box.top, Math.min(box.bottom, py));
  return Math.hypot(cx - px, cy - py);
}

function makeEngine() {
  const data = {};
  const targets = [];
  const toasts = [];
  const PIXI = new Proxy(fakePixi, {
    get(target, prop) {
      if (prop === 'Rectangle') {
        return class Rectangle {
          constructor(x, y, width, height) {
            this.x = x;
            this.y = y;
            this.width = width;
            this.height = height;
          }
        };
      }
      return target[prop];
    },
  });
  return {
    streetTsid: CLIMB_LAB_TSID,
    PIXI,
    entityLayer: new fakePixi.Container(),
    inv: {},
    platforms: [],
    player: { x: 150, y: GROUND_Y, vx: 0, vy: 0, rotation: 0, onGround: true, scale: { x: 1, y: 1 } },
    setData: (k, v) => { data[k] = v; },
    refreshPack: () => {},
    register: (t) => { targets.push(t); return t; },
    unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
    toast: (msg) => { toasts.push(String(msg)); },
    setPlayerAnim: () => {},
    applyPlayerFacing: () => {},
    snapCamera: () => {},
    get data() { return data; },
    get targets() { return targets; },
    get toasts() { return toasts; },
  };
}

let lastEngine = null;
const prevPixi = globalThis.PIXI;
const prevWindow = globalThis.window;

afterEach(() => {
  if (lastEngine) climbLabFeature.onStreetClear(lastEngine);
  climbLabFeatureState.on = false;
  lastEngine = null;
  if (prevPixi === undefined) delete globalThis.PIXI;
  else globalThis.PIXI = prevPixi;
  if (prevWindow === undefined) delete globalThis.window;
  else globalThis.window = prevWindow;
});

async function enterLab(tier = 'novice') {
  globalThis.PIXI = fakePixi;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  const started = await startClimbLab(`?climblab=${tier}&climbpanel=0`, {
    mode: 'solo',
    fetchJson: async () => DATA,
  });
  assert.equal(started?.tsid, CLIMB_LAB_TSID);
  const engine = makeEngine();
  lastEngine = engine;
  climbLabFeature.onStreetEnter(climbLabStreet(DATA), engine);
  const wallTarget = engine.targets.find((t) => t.classId === 'climb_lab_wall');
  assert.ok(wallTarget, 'wall target registered');
  return { engine, wallTarget };
}

describe('#1485: Climb Lab moving wall hitbox and active-climb verb menu', () => {
  it('wallHitBoxFor tracks ground base, every upper ledge (ledge 1..4), and high on-wall + active top anchor spots', () => {
    // At ground spawn (mode off) -> classic foot-of-wall box.
    const baseBox = wallHitBoxFor(PROFILE, { mode: 'off' }, { x: 150, y: GROUND_Y }, GROUND_Y);
    assert.deepEqual(baseBox, { x: 640, y: GROUND_Y, w: 120, h: 240 });

    // Standing on each upper ledge (ledge 1..4) -> hitbox sits right beside the player within reach (<100px).
    for (const spot of ['ledge 1', 'ledge 2', 'ledge 3', 'ledge 4']) {
      const s = spotS(PROFILE, spot);
      const pt = pointAt(PROFILE, s);
      const b = wallHitBoxFor(PROFILE, { mode: 'off' }, { x: pt.x - 20, y: pt.y }, GROUND_Y);
      const rect = spriteWorldHitBox({ x: b.x, y: b.y, _worldHitW: b.w, _worldHitH: b.h }, 0);
      assert.ok(rect.bottom < GROUND_Y - 500, `${spot}: hitbox rose off the ground (${rect.bottom})`);
      assert.ok(boxDist(rect, pt.x - 20, pt.y) < 100, `${spot}: hitbox within reach of player`);
    }

    // Climbing on the wall high up with an active top anchor -> hitbox covers both climber spot AND top anchor.
    for (const h of [500, 2000, 4500, 6200]) {
      const s = spotS(PROFILE, h);
      const anchorS = Math.min(PROFILE.length, s + 220);
      const climber = { mode: 'wall', s, ropedUp: true, anchors: [anchorS] };
      const pt = pointAt(PROFILE, s);
      const piv = ropePivot(climber, PROFILE);
      const b = wallHitBoxFor(PROFILE, climber, { x: pt.x, y: pt.y }, GROUND_Y, { roped: true });
      const rect = spriteWorldHitBox({ x: b.x, y: b.y, _worldHitW: b.w, _worldHitH: b.h }, 0);
      assert.equal(pointInHitBox(rect, pt.x, pt.y), true, `h=${h}: climber wall spot inside hitbox`);
      assert.equal(pointInHitBox(rect, piv.x, piv.y), true, `h=${h}: active top anchor inside hitbox`);
      assert.equal(boxDist(rect, pt.x, pt.y), 0, `h=${h}: zero reach distance from climber`);
    }
  });

  it('st.wallSprite follows climber height on wall and upper ledges during onTick / attach / teleport', async () => {
    const { engine, wallTarget } = await enterLab('novice');
    const spr = climbLabFeatureState.wallSprite;
    assert.equal(spr.y, GROUND_Y, 'starts at ground base');

    // Rope up and climb high up via goTo('cloud line') (h = 4600)
    climbLabFeature.runVerb(wallTarget, 'ropeup', engine);
    globalThis.window.groddleClimbLab.goTo('cloud line');
    const cloudS = spotS(PROFILE, 'cloud line');
    const cloudPt = pointAt(PROFILE, cloudS);
    const piv = ropePivot(climbLabFeatureState.c, PROFILE);

    // Real PIXI.Container has no `.anchor` (fakePixi's shared Display mock adds { x: 0, y: 0 }).
    const realContainerBox = (s) => spriteWorldHitBox({ x: s.x, y: s.y, _worldHitW: s._worldHitW, _worldHitH: s._worldHitH }, 0);
    const wallBox = realContainerBox(spr);
    assert.equal(pointInHitBox(wallBox, cloudPt.x, cloudPt.y), true, 'wallSprite tracks high climber immediately');
    assert.equal(pointInHitBox(wallBox, piv.x, piv.y), true, 'wallSprite covers active top anchor');
    assert.ok(wallBox.bottom < GROUND_Y - 4000, 'wallSprite moved up to cloud line altitude');
    assert.equal(spr.hitArea.x, -spr._worldHitW / 2);
    assert.equal(spr.hitArea.y, -spr._worldHitH);
    assert.equal(spr.hitArea.width, spr._worldHitW);
    assert.equal(spr.hitArea.height, spr._worldHitH);

    // Standing off the wall on ledge 3 (mode === 'off') -> onTick positions wallSprite right beside ledge 3.
    const ledge3 = pointAt(PROFILE, spotS(PROFILE, 'ledge 3'));
    climbLabFeatureState.c.mode = 'off';
    engine.player.x = ledge3.x - 30;
    engine.player.y = ledge3.y;
    climbLabFeature.onTick(16, 1000, engine);
    const ledgeBox = realContainerBox(spr);
    assert.ok(boxDist(ledgeBox, engine.player.x, engine.player.y) < 100, 'wallSprite tracks player onto ledge 3');
    assert.ok(Math.abs(ledgeBox.bottom - ledge3.y) <= 20, 'wallSprite bottom aligned with ledge 3');

    // Clicking Climb from ledge 3 (even 75px from the rock edge) attaches right at ledge 3, NOT s = 0!
    engine.player.x = ledge3.x - 75;
    engine.player.y = ledge3.y;
    assert.equal(climbLabFeature.runVerb(wallTarget, 'climb', engine), true);
    assert.equal(climbLabFeatureState.c.mode, 'wall');
    assert.ok(climbLabFeatureState.c.s > 3000, `started climbing from ledge 3 (s=${climbLabFeatureState.c.s}), not s=0`);
  });

  it('verbsFor omits Climb while mode === wall (and swing) and clarifies Up/W continuous climb in toasts with no dashes', async () => {
    const { engine, wallTarget } = await enterLab('novice');

    // Off the wall, not roped: Rope up + disabled Climb
    const v0 = climbLabFeature.verbsFor(wallTarget, engine);
    assert.deepEqual(v0.map((v) => v.id), ['ropeup', 'climb']);
    assert.equal(v0.find((v) => v.id === 'climb').enabled, false);

    // Rope up at base: Climb enabled + Untie, toast clarifies holding Up or W
    climbLabFeature.runVerb(wallTarget, 'ropeup', engine);
    const ropeToast = engine.toasts[engine.toasts.length - 1] || '';
    assert.match(ropeToast, /hold Up or W/i);
    assert.match(ropeToast, /auto-clip/i);
    assert.doesNotMatch(ropeToast, /[—–]/, 'no em/en-dashes in ropeup toast');

    const v1 = climbLabFeature.verbsFor(wallTarget, engine);
    assert.deepEqual(v1.map((v) => v.id), ['untie', 'climb']);
    assert.equal(v1.find((v) => v.id === 'climb').enabled, true);

    // Attach to wall (mode === 'wall'): Climb MUST be omitted! Rappel + Untie offered.
    climbLabFeature.runVerb(wallTarget, 'climb', engine);
    assert.equal(climbLabFeatureState.c.mode, 'wall');
    const attachToast = engine.toasts[engine.toasts.length - 1] || '';
    assert.match(attachToast, /Hold Up or W/i);
    assert.match(attachToast, /auto-clip/i);
    assert.doesNotMatch(attachToast, /[—–]/, 'no em/en-dashes in attach toast');

    const vWall = climbLabFeature.verbsFor(wallTarget, engine);
    assert.equal(vWall.some((v) => v.id === 'climb'), false, 'Climb omitted while mode === wall');
    assert.deepEqual(vWall.map((v) => v.id), ['rappel', 'untie']);
    for (const v of vWall) {
      assert.doesNotMatch(`${v.label} ${v.tooltip}`, /[—–]/, 'no em/en-dashes in wall verb copy');
    }

    // Rappel transitions to swing mode; Climb stays omitted.
    assert.equal(climbLabFeature.runVerb(wallTarget, 'rappel', engine), true);
    assert.equal(climbLabFeatureState.c.mode, 'swing');
    const vSwing = climbLabFeature.verbsFor(wallTarget, engine);
    assert.equal(vSwing.some((v) => v.id === 'climb'), false, 'Climb omitted while mode === swing');
    assert.deepEqual(vSwing.map((v) => v.id), ['untie']);

    // Expert mode (no rope): Climb also omitted while mode === wall; Get off offered instead.
    climbLabFeature.onStreetClear(engine);
    climbLabFeatureState.on = false;
    const exp = await enterLab('expert');
    climbLabFeature.runVerb(exp.wallTarget, 'climb', exp.engine);
    assert.equal(climbLabFeatureState.c.mode, 'wall');
    const vExpWall = climbLabFeature.verbsFor(exp.wallTarget, exp.engine);
    assert.equal(vExpWall.some((v) => v.id === 'climb'), false, 'Expert omits Climb while mode === wall');
    assert.deepEqual(vExpWall.map((v) => v.id), ['getoff']);
    assert.equal(climbLabFeature.runVerb(exp.wallTarget, 'getoff', exp.engine), true);
    assert.equal(climbLabFeatureState.c.mode, 'off');
  });
});
