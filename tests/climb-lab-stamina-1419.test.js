/**
 * #1419: Climb Lab ground-level stamina refill + Reset stamina button.
 *
 * Expert (free climbing) drained stamina to 0 on the wall and never refilled on the ground
 * because CLIMB_TUNING.shared.groundRefill (45/s) had zero usages, soft-locking at 0 until reload.
 *
 * Run: node --test tests/climb-lab-stamina-1419.test.js
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CLIMB_LAB_TSID,
  CLIMB_TUNING,
  climbTuning,
  newClimber,
  refillGroundStamina,
  tierTuning,
} from '../public/js/climb-lab.js?v=412b97ee';
import { startClimbLab } from '../public/js/climb-lab-boot.js?v=d6588b6c';
import { climbLabStreet } from '../public/js/climb-lab-street.js?v=e43f569f';
import { climbLabFeature, climbLabFeatureState } from '../public/js/features/climb-lab-feature.js?v=9d442d5f';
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
  climbLabFeatureState.panel = null;
  lastEngine = null;
  delete globalThis.window;
});

describe('#1419: refillGroundStamina (pure)', () => {
  it('refills stamina at groundRefill (45/s) when mode is off and clamps at staminaMax', () => {
    const tuning = climbTuning();
    const t = tierTuning(tuning, 'expert');
    assert.equal(t.groundRefill, 45);
    assert.equal(t.staminaMax, 100);
    const c = newClimber({ tier: 'expert', tuning });
    c.stamina = 0;

    // 1 second refills 45
    assert.equal(refillGroundStamina(c, t, 1000), true);
    assert.equal(c.stamina, 45);

    // Another 1.3 seconds caps cleanly at 100 (~2.22s total)
    assert.equal(refillGroundStamina(c, t, 1300), true);
    assert.equal(c.stamina, 100);

    // Already full: no-op returns false
    assert.equal(refillGroundStamina(c, t, 500), false);
    assert.equal(c.stamina, 100);
  });

  it('does not refill while on the wall, falling, swinging, or when stamina is disabled', () => {
    const tuning = climbTuning();
    const expert = tierTuning(tuning, 'expert');
    const novice = tierTuning(tuning, 'novice');

    for (const mode of ['wall', 'fall', 'swing', 'bound']) {
      const c = newClimber({ tier: 'expert', tuning });
      c.mode = mode;
      c.stamina = 10;
      assert.equal(refillGroundStamina(c, expert, 1000), false, `mode=${mode}`);
      assert.equal(c.stamina, 10);
    }

    const cn = newClimber({ tier: 'novice', tuning });
    cn.stamina = 10;
    assert.equal(refillGroundStamina(cn, novice, 1000), false);
    assert.equal(cn.stamina, 10);

    const cz = newClimber({ tier: 'expert', tuning });
    cz.stamina = 10;
    assert.equal(refillGroundStamina(cz, expert, 0), false);
    assert.equal(refillGroundStamina(cz, expert, -50), false);
  });

  it('defaults groundRefill to 45/s if omitted on tune', () => {
    const c = { mode: 'off', stamina: 0 };
    assert.equal(refillGroundStamina(c, { stamina: true, staminaMax: 100 }, 1000), true);
    assert.equal(c.stamina, 45);
  });
});

describe('#1419: climbLabFeature ground stamina refill and Reset stamina action', () => {
  it('refills stamina on ground during onTick and pauses while airborne', async () => {
    const prevPixi = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    try {
      const started = await startClimbLab('?climblab=expert&climbpanel=0', {
        mode: 'solo',
        fetchJson: async () => DATA,
      });
      assert.equal(started?.tsid, CLIMB_LAB_TSID);
      const engine = makeEngine();
      lastEngine = engine;
      climbLabFeature.onStreetEnter(climbLabStreet(DATA), engine);

      const c = climbLabFeatureState.c;
      c.stamina = 0;
      c.mode = 'off';

      // Airborne: no refill
      engine.player.onGround = false;
      climbLabFeature.onTick(1000, 1000, engine);
      assert.equal(c.stamina, 0);

      // Standing on ground: smoothly refills 0 -> 100 in ~2.22s
      engine.player.onGround = true;
      climbLabFeature.onTick(1000, 2000, engine);
      assert.equal(c.stamina, 45);
      assert.equal(engine.data.climbStamina, '45');

      climbLabFeature.onTick(1300, 3300, engine);
      assert.equal(c.stamina, 100);
      assert.equal(engine.data.climbStamina, '100');
    } finally {
      globalThis.PIXI = prevPixi;
    }
  });

  it('exposes groddleClimbLab.resetStamina() and restores stamina + HUD immediately', async () => {
    const prevPixi = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    try {
      await startClimbLab('?climblab=expert&climbpanel=0', {
        mode: 'solo',
        fetchJson: async () => DATA,
      });
      const engine = makeEngine();
      lastEngine = engine;
      climbLabFeature.onStreetEnter(climbLabStreet(DATA), engine);

      const c = climbLabFeatureState.c;
      c.stamina = 12;
      assert.equal(typeof globalThis.window.groddleClimbLab.resetStamina, 'function');
      const restored = globalThis.window.groddleClimbLab.resetStamina();
      assert.equal(restored, CLIMB_TUNING.shared.staminaMax);
      assert.equal(c.stamina, 100);
      assert.equal(engine.data.climbStamina, '100');
    } finally {
      globalThis.PIXI = prevPixi;
    }
  });

  it('panel renders Reset stamina button with data-climb-act="reset-stamina" and wires click handler', () => {
    const src = readFileSync(join(root, 'public/js/features/climb-lab-feature.js'), 'utf8');
    assert.match(src, /data-climb-act="reset-stamina">Reset stamina<\/button>/);
    assert.match(src, /act === 'reset-stamina'\)\s*resetStamina\(engine\)/);
    assert.doesNotMatch('Reset stamina', /[—–]/);
  });
});
