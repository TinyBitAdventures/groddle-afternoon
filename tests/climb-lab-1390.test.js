/**
 * #1390: Clicking "Rope up now" or running ropeup/untie while already climbing on the wall
 * must never wipe anchors while keeping mode === 'wall' (which let onRope() become false and
 * allowed walking straight up sheer rock with no rope).
 *
 * Run: node --test tests/climb-lab-1390.test.js
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CLIMB_LAB_TSID, onRope } from '../public/js/climb-lab.js?v=412b97ee';
import { startClimbLab } from '../public/js/climb-lab-boot.js?v=d6588b6c';
import { climbLabStreet } from '../public/js/climb-lab-street.js?v=e43f569f';
import { climbLabFeature, climbLabFeatureState } from '../public/js/features/climb-lab-feature.js?v=8d6c28a8';
import { fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const DATA = JSON.parse(readFileSync(join(root, 'public/assets/lab/climb-lab.json'), 'utf8'));
const GROUND_Y = Number(DATA.height) + Number(DATA.groundY || 0);

function makeEngine() {
  const data = {};
  const targets = [];
  const toasts = [];
  return {
    streetTsid: CLIMB_LAB_TSID,
    PIXI: fakePixi,
    entityLayer: new fakePixi.Container(),
    inv: {},
    player: { x: 200, y: GROUND_Y, vx: 0, vy: 0, rotation: 0, onGround: true, scale: { x: 1, y: 1 } },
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
afterEach(() => {
  if (lastEngine) climbLabFeature.onStreetClear(lastEngine);
  climbLabFeatureState.on = false;
  lastEngine = null;
});

async function enterClimbLab() {
  const started = await startClimbLab('?climblab=novice&climbpanel=0', {
    mode: 'solo',
    fetchJson: async () => DATA,
  });
  assert.equal(started?.tsid, CLIMB_LAB_TSID);
  const street = climbLabStreet(DATA);
  const engine = makeEngine();
  lastEngine = engine;
  climbLabFeature.onStreetEnter(street, engine);
  const wallTarget = engine.targets.find((t) => t.classId === 'climb_lab_wall');
  assert.ok(wallTarget, 'wall target registered');
  return { engine, wallTarget };
}

describe('#1390: Climb Lab ropeup and untie while already climbing', () => {
  it('detaches cleanly back to the wall base when running ropeup while on the wall (never mode=wall with empty anchors)', async () => {
    const prevPixi = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    try {
      const { engine, wallTarget } = await enterClimbLab();
      const c = climbLabFeatureState.c;

      // Rope up at base, then attach to wall
      assert.equal(climbLabFeature.runVerb(wallTarget, 'ropeup', engine), true);
      assert.equal(c.ropedUp, true);
      assert.equal(c.mode, 'off');

      assert.equal(climbLabFeature.runVerb(wallTarget, 'climb', engine), true);
      assert.equal(c.mode, 'wall');
      assert.ok(c.anchors.length >= 1, 'climber has an anchor on the wall');
      assert.equal(onRope(c, { roped: true }), true);

      // Re-running ropeup while already climbing must detach to wall base, not leave mode=wall with empty anchors
      assert.equal(climbLabFeature.runVerb(wallTarget, 'ropeup', engine), true);
      assert.equal(c.mode, 'off', 'detached from wall');
      assert.equal(c.ropedUp, true, 'still roped up for next climb');
      assert.equal(c.anchors.length, 0);
      assert.equal(engine.player.y, GROUND_Y, 'returned to wall base');
      assert.equal(engine.player.rotation, 0);
      assert.equal(engine.player.onGround, true);
      assert.equal(climbLabFeature.ownsAvatarMove(engine), null, 'avatar movement released back to street');
      assert.doesNotMatch(engine.toasts.join(' '), /[—–]/, 'no em/en dashes in toast copy');
    } finally {
      globalThis.PIXI = prevPixi;
    }
  });

  it('detaches cleanly back to the wall base when untying while on the wall', async () => {
    const prevPixi = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    try {
      const { engine, wallTarget } = await enterClimbLab();
      const c = climbLabFeatureState.c;

      climbLabFeature.runVerb(wallTarget, 'ropeup', engine);
      climbLabFeature.runVerb(wallTarget, 'climb', engine);
      assert.equal(c.mode, 'wall');
      assert.ok(c.anchors.length >= 1);

      assert.equal(climbLabFeature.runVerb(wallTarget, 'untie', engine), true);
      assert.equal(c.mode, 'off', 'detached from wall on untie');
      assert.equal(c.ropedUp, false);
      assert.equal(c.anchors.length, 0);
      assert.equal(engine.player.y, GROUND_Y, 'returned to wall base on untie');
      assert.equal(engine.player.rotation, 0);
      assert.equal(climbLabFeature.ownsAvatarMove(engine), null);
    } finally {
      globalThis.PIXI = prevPixi;
    }
  });

  it('panel "Rope up now" button delegates through ropeUpNow so it detaches safely too', () => {
    const src = readFileSync(join(root, 'public/js/features/climb-lab-feature.js'), 'utf8');
    assert.match(src, /what === 'ropeup'\)\s*ropeUpNow\(engine\)/);
    assert.match(src, /function ropeUpNow[\s\S]*?if \(wasClimbing\) stepOff\(engine, 'bottom'\)/);
    assert.match(src, /function untieNow[\s\S]*?if \(wasClimbing\) stepOff\(engine, 'bottom'\)/);
  });
});
