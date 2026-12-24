/**
 * Climb Lab: Rope up in mid-air starts the climb from there (Austin 2026-12-18: "If I jump and rope up in
 * mid air, I should start from that position. Currently it falls to the ground.").
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CLIMB_LAB_TSID, onRope } from '../public/js/climb-lab.js?v=412b97ee';
import { startClimbLab } from '../public/js/climb-lab-boot.js?v=c8e955ea';
import { climbLabStreet } from '../public/js/climb-lab-street.js?v=e43f569f';
import { climbLabFeature, climbLabFeatureState } from '../public/js/features/climb-lab-feature.js?v=7601a7d8';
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

describe('rope up in mid-air', () => {
  async function inLab() {
    const prevPixi = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    const ctx = await enterClimbLab();
    return { ...ctx, restore: () => { globalThis.PIXI = prevPixi; } };
  }

  it('in a jump beside the rock: at once, on the rock at that height', async () => {
    const { engine, wallTarget, restore } = await inLab();
    try {
      const st = climbLabFeatureState;
      const c = st.c;
      const base = st.profile.points[0];
      engine.player.x = base.x - 20;
      engine.player.y = GROUND_Y - 70;
      engine.player.onGround = false;
      const verb = climbLabFeature.verbsFor(wallTarget, engine).find((v) => v.id === 'ropeup');
      assert.equal(verb.durationMs, 0, 'no time to stand and tie in');
      climbLabFeature.runVerb(wallTarget, 'ropeup', engine);
      assert.equal(c.ropedUp, true);
      assert.equal(c.mode, 'wall');
      assert.ok(Math.abs(engine.player.y - (GROUND_Y - 70)) < 40, `on the rock where you were (y ${engine.player.y})`);
      assert.ok(c.anchors.length >= 1);
    } finally {
      restore();
    }
  });

  it('falling clear of the rock: the rope catches you and swings you onto it', async () => {
    const { engine, wallTarget, restore } = await inLab();
    try {
      const st = climbLabFeatureState;
      const c = st.c;
      const top = st.profile.points[st.profile.points.length - 1];
      engine.player.x = top.x - 140;
      engine.player.y = top.y + 90;
      engine.player.onGround = false;
      c.mode = 'fall';
      c.vx = -1;
      c.vy = 4;
      const verbs = climbLabFeature.verbsFor(wallTarget, engine);
      assert.ok(verbs.some((v) => v.id === 'ropeup' && v.durationMs === 0), 'offered in a fall');
      climbLabFeature.runVerb(wallTarget, 'ropeup', engine);
      assert.equal(c.mode, 'swing');
      assert.equal(c.anchors.length, 1);
      assert.ok(c.ropeLen < 260);
    } finally {
      restore();
    }
  });

  it('far from the rock: tied in, and you land as you would have', async () => {
    const { engine, wallTarget, restore } = await inLab();
    try {
      const c = climbLabFeatureState.c;
      engine.player.x = 150;
      engine.player.y = GROUND_Y - 60;
      engine.player.onGround = false;
      climbLabFeature.runVerb(wallTarget, 'ropeup', engine);
      assert.equal(c.ropedUp, true);
      assert.equal(c.mode, 'off');
      assert.equal(c.anchors.length, 0);
      assert.equal(engine.player.y, GROUND_Y - 60, 'not moved');
    } finally {
      restore();
    }
  });

  it('on the ground it still takes the setup time', async () => {
    const { engine, wallTarget, restore } = await inLab();
    try {
      const verb = climbLabFeature.verbsFor(wallTarget, engine).find((v) => v.id === 'ropeup');
      assert.ok(verb.durationMs > 0);
    } finally {
      restore();
    }
  });
});

describe('playtest 2026-12-18: the cloud band and the first hint', () => {
  it('the wisps in front thin out inside the cloud band and are whole outside it', async () => {
    const { wispsAlpha } = await import('../public/js/features/climb-lab-feature.js?fresh=wisps');
    const band = { from: 4300, to: 5250 };
    assert.equal(wispsAlpha(1000, band), 1);
    assert.equal(wispsAlpha(7000, band), 1);
    assert.ok(Math.abs(wispsAlpha(4775, band) - 0.35) < 1e-9, 'thinnest in the middle');
    const edge = wispsAlpha(4100, band);
    assert.ok(edge > 0.35 && edge < 1, `eased at the edge (${edge})`);
  });

  it('the bound hint is short enough not to hang over the climb', () => {
    const src = readFileSync(join(root, 'public/js/features/climb-lab-feature.js'), 'utf8');
    const m = src.match(/engine\.toast\?\.\('(Hold Up to climb\.[^']*)'/);
    assert.ok(m, 'the hint');
    assert.ok(m[1].length <= 80, `${m[1].length} characters`);
    assert.match(src, /thinWisps\(engine\);/);
  });
});
