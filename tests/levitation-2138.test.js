/**
 * #2138: Levitation fixes (meditation-feature.js):
 *   1. ArrowUp in JUMP_KEYS lifts in mid-air while levitating, without conflicting while climbing a ladder
 *      (player.climbing === true), standing on ground, or typing in form inputs.
 *   2. levitationPhysics returns airFriction alongside gravity and jump so Levitate with Style's
 *      friction_air (1.59x normal -0.22 = -0.3498) flows through feature-host -> streetPhysicsExtras -> avatarFall.
 *
 * Run: node --test tests/levitation-2138.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { meditationFeature } from '../public/js/features/meditation-feature.js?v=3f90c001';
import { createFeatureHost } from '../public/js/feature-host.js?v=658580e9';
import { AIR_FRICTION, airFriction, avatarFall, streetPhysicsExtras } from '../public/js/avatar-step.js?v=69c3b8bb';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { createToolConditionState } from '../public/js/tools.js?v=b7d8e78e';

function makeEngine({ upgrades = [], onGround = false, climbing = false, vy = 2 } = {}) {
  return {
    started: true,
    pc: { energy: 80, mood: 50, xp: 0, imagination: 0, imaginationUpgrades: upgrades },
    inv: createInventory({ focusing_orb: 1 }),
    toolState: createToolConditionState(),
    learnedSkills: ['meditativearts_1', 'meditativearts_2', 'meditativearts_3', 'levitation_1'],
    player: { x: 500, y: 400, vx: 0, vy, onGround, climbing, pivot: { y: 0 }, height: 96 },
    street: { label: 'Groddle Meadow', hubId: '', hubName: '' },
    streetTsid: 'LA5101HF7F429V5',
    param: () => null,
    setData() {},
    toast() {},
    pushActivity() {},
    updateHud() {},
    save() {},
    achievement() {},
    transientInstance: () => false,
    acting: () => false,
    busy: () => false,
  };
}

function pressKey(engine, event) {
  const listeners = {};
  const prev = globalThis.window;
  globalThis.window = {
    addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
    removeEventListener() {},
  };
  try {
    meditationFeature.init(engine);
    meditationFeature.restore({ levitateUntil: Date.now() + 60_000 });
    for (const fn of listeners.keydown || []) fn({ repeat: false, ...event });
    return engine.player.vy;
  } finally {
    globalThis.window = prev;
    meditationFeature.restore({});
  }
}

describe('#2138: Levitation ArrowUp lift and ladder guard', () => {
  it('ArrowUp lifts in the air while levitating, matching Space and W', () => {
    for (const key of ['ArrowUp', ' ', 'w', 'W']) {
      const engine = makeEngine({ onGround: false, climbing: false, vy: 2 });
      const vy = pressKey(engine, { key });
      assert.ok(vy <= -7.4 + 1e-6, `${key}: lifted airborne levitating player (vy=${vy})`);
    }
  });

  it('ArrowUp scales lift with Levitate with Style jump multiplier (1.176)', () => {
    const base = makeEngine({ upgrades: [], onGround: false, climbing: false, vy: 2 });
    const styled = makeEngine({ upgrades: ['levitation_physics'], onGround: false, climbing: false, vy: 2 });
    const vyBase = pressKey(base, { key: 'ArrowUp' });
    const vyStyled = pressKey(styled, { key: 'ArrowUp' });
    assert.ok(Math.abs(vyBase - -7.4) < 1e-6);
    assert.ok(Math.abs(vyStyled - -7.4 * 1.176) < 1e-6);
  });

  it('ArrowUp (and Space/W) does NOT lift while climbing a ladder (player.climbing === true)', () => {
    for (const key of ['ArrowUp', ' ', 'w', 'W']) {
      const engine = makeEngine({ onGround: false, climbing: true, vy: 2 });
      const vy = pressKey(engine, { key });
      assert.equal(vy, 2, `${key}: no levitation lift while climbing a ladder`);
    }
  });

  it('ArrowUp does NOT lift while grounded or typing inside an input/textarea', () => {
    const grounded = makeEngine({ onGround: true, climbing: false, vy: 0 });
    assert.equal(pressKey(grounded, { key: 'ArrowUp' }), 0);

    const typing = makeEngine({ onGround: false, climbing: false, vy: 2 });
    assert.equal(pressKey(typing, { key: 'ArrowUp', target: { tagName: 'INPUT' } }), 2);
    assert.equal(pressKey(typing, { key: 'ArrowUp', target: { tagName: 'TEXTAREA' } }), 2);
  });
});

describe('#2138: Levitate with Style airFriction flows through physics pipeline', () => {
  it('meditationFeature.physics returns airFriction for base Levitation (-0.22) and Levitate with Style (-0.3498)', () => {
    const baseEngine = makeEngine({ upgrades: [] });
    const styleEngine = makeEngine({ upgrades: ['levitation_physics'] });

    try {
      meditationFeature.restore({ levitateUntil: Date.now() + 60_000 });
      const basePhys = meditationFeature.physics(baseEngine);
      assert.ok(Math.abs(basePhys.gravity - 0.85) < 1e-6);
      assert.ok(Math.abs(basePhys.jump - 1) < 1e-6);
      assert.ok(Math.abs(basePhys.airFriction - AIR_FRICTION) < 1e-6, `base airFriction=${basePhys.airFriction}`);

      const stylePhys = meditationFeature.physics(styleEngine);
      assert.ok(Math.abs(stylePhys.gravity - 0.798) < 1e-6);
      assert.ok(Math.abs(stylePhys.jump - 1.176) < 1e-6);
      assert.ok(
        Math.abs(stylePhys.airFriction - AIR_FRICTION * 1.59) < 1e-6,
        `Levitate with Style airFriction=${stylePhys.airFriction} (expected ${AIR_FRICTION * 1.59})`,
      );
    } finally {
      meditationFeature.restore({});
    }
  });

  it('airFriction passes through feature-host -> streetPhysicsExtras -> avatarFall and affects airborne vy', () => {
    const host = createFeatureHost([meditationFeature]);
    const styleEngine = makeEngine({ upgrades: ['levitation_physics'] });

    try {
      meditationFeature.restore({ levitateUntil: Date.now() + 60_000 });
      const combined = host.physics(styleEngine);
      const buff = {
        ...streetPhysicsExtras(combined),
        speed: combined.speed,
        jump: combined.jump,
        gravity: combined.gravity,
      };
      assert.ok(Math.abs(airFriction(buff) - AIR_FRICTION * 1.59) < 1e-6);

      // Stepping an upward-rising body with Levitate with Style airFriction (-0.3498) retains more upward velocity
      // than the same gravity/jump with default airFriction (-0.22).
      const withAirFriction = { vx: 0, vy: -8, onGround: false };
      const withoutAirFriction = { vx: 0, vy: -8, onGround: false };
      avatarFall(withAirFriction, buff, 1);
      avatarFall(withoutAirFriction, { ...buff, airFriction: null }, 1);
      assert.ok(
        withAirFriction.vy < withoutAirFriction.vy,
        `styled airFriction (${withAirFriction.vy.toFixed(4)}) lifts more strongly than default (${withoutAirFriction.vy.toFixed(4)})`,
      );
    } finally {
      meditationFeature.restore({});
    }
  });
});
