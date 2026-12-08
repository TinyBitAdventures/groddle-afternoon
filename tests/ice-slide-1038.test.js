/**
 * Report #1038: "the movement mechanic on ice streets was for toons to slide while on ice."
 *
 * Glitch: Stafli Joli (GHV894HP4MA3ME7) has LHV894HP4MA3ME7.xml events `slippery` (friction_floor
 * x0.2, vx_max x1.5) and `normal` (physics_reset); Sliding Skimmers (GHF6E6PK0UC34J5) has
 * `slippery_physics` (x0.3, x1.7) and `normal_physics`. Collision boxes over the ice fired them and
 * their positions were never archived, so the remake read the events and never fired them: walking
 * on the lake stopped like any ground (19 frames, 20 px). The boxes are now inferred from the art
 * (js/location-events.js ICE_STREETS, inventions entry ice-boxes-inferred).
 *
 * The client's floor friction is `vx -= vx * friction_floor * secs` (AvatarPhysicsHandler.as
 * 398-401), and a turn-around on a floor under friction_floor 3 keeps vx (AvatarController.as
 * 377-378); elsewhere the remake's walk is unchanged.
 *
 * Steps the feature's own rules (location-events-feature.js stepBoxes and physics) along the walk
 * line one 60 fps frame at a time. Run: node --test tests/ice-slide-1038.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as le from '../public/js/location-events.js?v=38d93b15';
import * as st from '../public/js/avatar-step.js?v=fbbb104a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const STAFLI = 'GHV894HP4MA3ME7';
const SKIMMERS = 'GHF6E6PK0UC34J5';

/** game.js combinedPhysics over the feature's physics() hook, with no buffs of the player's own. */
function buffOf(street, runtime) {
  const setting = le.applyPhysicsAdjustments(street.physics?.setting || le.NORMAL_PHYSICS, le.eventPhysicsAdjustments(runtime, 1));
  const m = le.physicsMultipliers(setting);
  return { ...st.NORMAL_BUFF, ...st.streetPhysicsExtras(m), speed: m.speed, jump: m.jump, gravity: m.gravity };
}

/** A walker on the street's floor: the feature's box rule each frame, then the game's steering. */
function walker(street, x) {
  const runtime = le.createEventRuntime();
  const inside = new Set();
  const box = street.eventBoxes.find((b) => b.source === 'ice');
  const body = { x, vx: 0, onGround: true, accelPerc: 0 };
  const w = {
    body,
    fired: [],
    buff: buffOf(street, runtime),
    step(dir) {
      const y = box.y - 2;
      for (const b of street.eventBoxes) {
        const now = le.inEventBox(b, body.x, y);
        if (now === inside.has(b.id)) continue;
        if (now) inside.add(b.id);
        else inside.delete(b.id);
        for (const name of (now ? b.onEnter : b.onExit) || []) {
          le.runLocationEvent(runtime, street.events, name, { now: 0, target: true });
          w.fired.push(name);
        }
      }
      w.buff = buffOf(street, runtime);
      st.steerBody(body, dir, w.buff, 1);
      body.x += body.vx;
      return w;
    },
    /** Hold `dir` for `n` frames. */
    hold(dir, n) {
      for (let i = 0; i < n; i += 1) w.step(dir);
      return w;
    },
    /** Let go until stopped: { frames, px }. */
    coast() {
      const from = body.x;
      let f = 0;
      while (body.vx !== 0 && f < 6000) {
        w.step(0);
        f += 1;
      }
      return { frames: f, px: Math.round(body.x - from) };
    },
  };
  return w;
}

const edges = (box) => ({ left: box.x - box.w / 2, right: box.x + box.w / 2 });

describe('#1038 ice boxes over the frozen lakes', () => {
  for (const [tsid, enter, exit] of [[STAFLI, 'slippery', 'normal'], [SKIMMERS, 'slippery_physics', 'normal_physics']]) {
    it(`${tsid}: one inferred box over the lake fires ${enter} on enter and ${exit} on exit`, () => {
      const s = load(tsid);
      const ice = (s.eventBoxes || []).filter((b) => b.source === 'ice');
      assert.equal(ice.length, 1);
      const [box] = ice;
      assert.equal(box.inferred, true, 'marked inferred');
      assert.deepEqual([box.onEnter, box.onExit], [[enter], [exit]]);
      assert.ok(s.events[enter] && s.events[exit], 'the street has both events');
      const row = le.ICE_STREETS[tsid];
      assert.equal(box.w, row.x2 - row.x1);
      assert.equal(box.x, (row.x1 + row.x2) / 2 - s.bounds.l);
      // Every floor under the box is inside it, and a hop over the ice stays inside.
      for (let x = box.x - box.w / 2 + 1; x < box.x + box.w / 2; x += 25) {
        for (const p of s.platforms) {
          const [a, b] = [{ x: p.x1 - s.bounds.l, y: p.y1 - s.bounds.t }, { x: p.x2 - s.bounds.l, y: p.y2 - s.bounds.t }].sort((u, v) => u.x - v.x);
          if (x < a.x || x > b.x || a.x === b.x) continue;
          const y = a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
          assert.ok(le.inEventBox(box, x, y), `${tsid}: floor at ${x},${Math.round(y)} on the ice`);
          assert.ok(le.inEventBox(box, x, y - 143), `${tsid}: a jump's apex over ${x} stays on the ice`);
        }
      }
      // The banks either side are outside it.
      const { left, right } = edges(box);
      assert.ok(left > 200 && right < s.bounds.r - s.bounds.l - 200, 'snowy ground on both sides');
    });
  }

  it('inferIceBoxes leaves other streets alone, and an ice street without its events', () => {
    assert.deepEqual(le.inferIceBoxes(load('GIF2K0TOOK434L9'), load('GIF2K0TOOK434L9').events), []);
    assert.deepEqual(le.inferIceBoxes(load(STAFLI), {}), []);
  });
});

describe('#1038 sliding on Stafli Joli', () => {
  const s = load(STAFLI);
  const box = s.eventBoxes.find((b) => b.source === 'ice');
  const { left, right } = edges(box);

  it('normal ground on the bank stops as before (19 frames, 15 px)', () => {
    const w = walker(s, left - 300).hold(1, 30);
    assert.ok(w.body.x < left, 'still on the bank');
    assert.deepEqual(w.fired, []);
    assert.equal(w.body.vx, st.WALK_MAX);
    assert.deepEqual(w.coast(), { frames: 19, px: 15 });
  });

  it('run onto the lake and let go: the avatar slides, at 1.5x the speed', () => {
    const w = walker(s, left - 60).hold(1, 60);
    assert.deepEqual(w.fired, ['slippery']);
    assert.ok(w.body.x > left && w.body.x < right - 300, 'out on the ice');
    assert.equal(w.buff.speed, 1.5);
    assert.ok(Math.abs(w.buff.friction - 0.2) < 1e-9);
    assert.ok(st.isIcy(w.buff));
    assert.ok(Math.abs(w.body.vx - st.WALK_MAX * 1.5) < 1e-9);
    const slide = w.coast();
    // The client's friction (vx -= vx x 0.86 x secs, stopped under 80 px/s) from the ice's 396 px/s:
    // (396 - 80) / 0.86 = 367 px over 1.9 s by the integral; 362 px in 112 frames stepped.
    assert.ok(Math.abs(slide.px - 362) <= 15, `slid ${slide.px} px`);
    assert.ok(slide.frames >= 105 && slide.frames <= 120, `${slide.frames} frames`);
    assert.ok(slide.px > 20 * 15, 'twenty times the bank');
  });

  it('leaving the ice resets: back on the bank it walks and stops like normal ground', () => {
    const w = walker(s, right - 100).hold(1, 60);
    assert.deepEqual(w.fired, ['slippery', 'normal']);
    assert.ok(w.body.x > right, 'on the far bank');
    assert.equal(w.buff.speed, 1);
    assert.equal(w.buff.friction, 1);
    assert.equal(st.isIcy(w.buff), false);
    assert.equal(w.body.vx, st.WALK_MAX, 'the walk is capped at normal speed again');
    assert.deepEqual(w.coast(), { frames: 19, px: 15 });
  });

  it('turn around mid-slide on the ice: the avatar keeps sliding the old way first', () => {
    const w = walker(s, left - 60).hold(1, 60);
    const x0 = w.body.x;
    let frames = 0;
    while (w.body.vx > 0 && frames < 600) {
      w.step(-1);
      frames += 1;
    }
    // The client's ramp from 6.6 px a frame: 20 frames and about 81 px before it turns.
    assert.ok(frames >= 18 && frames <= 22, `${frames} frames to turn`);
    assert.ok(w.body.x - x0 > 70, `slid ${Math.round(w.body.x - x0)} px on`);
    // Once turned it walks back at the ice's speed.
    w.hold(-1, 30);
    assert.ok(Math.abs(w.body.vx + st.WALK_MAX * 1.5) < 1e-9);
  });

  it('the slide is the same at 30, 60 and 120 fps', () => {
    const ice = { ...st.NORMAL_BUFF, friction: 0.2, speed: 1.5 };
    const at = (dt) => {
      const b = { vx: st.WALK_MAX * 1.5, onGround: true, accelPerc: 0, steerDir: 0 };
      let px = 0;
      for (let t = 0; b.vx !== 0 && t < 6000; t += dt) {
        st.steerBody(b, 0, ice, dt);
        px += b.vx * dt;
      }
      return px;
    };
    for (const dt of [0.5, 2]) assert.ok(Math.abs(at(dt) - at(1)) < 10, `dt ${dt}: ${Math.round(at(dt))} vs ${Math.round(at(1))}`);
  });

  it('turn around on normal ground: unchanged (0.58 a frame, turned in 8 frames)', () => {
    const w = walker(s, left - 400).hold(1, 30);
    const x0 = w.body.x;
    w.step(-1);
    assert.ok(Math.abs(w.body.vx - (st.WALK_MAX - st.FLOOR_ACCEL)) < 1e-9);
    let frames = 1;
    while (w.body.vx > 0) {
      w.step(-1);
      frames += 1;
    }
    assert.equal(frames, 8);
    assert.ok(w.body.x - x0 < 20);
  });
});

describe('#1038 turn-around rule (AvatarController.as 377-378)', () => {
  const ice = { ...st.NORMAL_BUFF, friction: 0.2, speed: 1.5 };
  it('isIcy: under friction_floor 3 only', () => {
    assert.equal(st.isIcy(st.NORMAL_BUFF), false);
    assert.equal(st.isIcy({ friction: 4.1 / 4.3 }), false);
    assert.equal(st.isIcy({ friction: 3 / 4.3 }), false);
    assert.equal(st.isIcy({ friction: 2.9 / 4.3 }), true);
    assert.equal(st.isIcy(ice), true);
  });
  it('a held turn keeps building its push; a fresh press starts it again', () => {
    const b = { vx: 6.6, onGround: true, accelPerc: 1, steerDir: 1 };
    st.steerBody(b, -1, ice, 1);
    assert.ok(b.vx > 6.5, 'no dead stop');
    const p = b.accelPerc;
    st.steerBody(b, -1, ice, 1);
    assert.ok(b.accelPerc > p);
    st.steerBody(b, 0, ice, 1);
    st.steerBody(b, -1, ice, 1);
    assert.ok(b.accelPerc < p + 1e-9, 'released and pressed again: from 0');
  });
  it('the same turn on normal ground and in the air off the ice is as before', () => {
    const ground = { vx: 4.4, onGround: true, accelPerc: 1 };
    st.steerBody(ground, -1, st.NORMAL_BUFF, 1);
    assert.ok(Math.abs(ground.vx - (4.4 - st.FLOOR_ACCEL)) < 1e-9);
    const air = { vx: 4.4, onGround: false, accelPerc: 1 };
    st.steerBody(air, -1, st.NORMAL_BUFF, 1);
    assert.ok(Math.abs(air.vx) < 1e-9, 'the air spends its carried push at once (#987)');
  });
});

describe('#1038 sliding on Sliding Skimmers', () => {
  const s = load(SKIMMERS);
  const box = s.eventBoxes.find((b) => b.source === 'ice');
  const { left } = edges(box);
  it('released on the lake it glides about 281 px (friction 1.29, 449 px/s)', () => {
    const w = walker(s, left - 60).hold(1, 60);
    assert.deepEqual(w.fired, ['slippery_physics']);
    assert.ok(Math.abs(w.buff.speed - 1.7) < 1e-9);
    const slide = w.coast();
    assert.ok(Math.abs(slide.px - 281) <= 15, `slid ${slide.px} px`);
  });
});
