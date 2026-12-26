/**
 * Home jump camera: Glitch CameraMan.as 99-101, 121-138, 285-296, 369-391.
 * Inside a home interior (pc.x > 0), y_cam_offset adds +70 (150 -> 220), targets are clamped to
 * location bounds, and smoothed with a 10-frame running average at 30 fps (1/3 s, frame-rate
 * independent). Replaces the #808 upperFloorLeadY look-up lead that held feet at a fixed screen
 * line during a jump and slid ~0.6 s after landing.
 * Run: node --test tests/home-jump-camera.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import * as cameraFeel from '../public/js/camera-feel.js?v=b4da5b89';
import * as movement from '../public/js/movement.js?v=9e4bf130';
import { INTERIOR } from '../public/js/home-decor.js?v=11e29278';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const homes = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');

/**
 * Literal Glitch CameraMan.as BoundedAverageValueTracker(10) at 30 fps.
 * Computes the reference camera curve for a jump trajectory `ys` sampled at 30 fps.
 */
function glitchCameraMan30fps(ys, { viewH, worldH, topLimit, offset = 220 }) {
  const anchor = movement.yCamOffsetAnchor(offset, viewH);
  const queue = [];
  const out = [];
  for (const py of ys) {
    const target = movement.cameraTargetY(py, worldH, viewH, anchor, topLimit);
    if (queue.length === 0) {
      for (let i = 0; i < 10; i += 1) queue.push(target);
    } else {
      queue.shift();
      queue.push(target);
    }
    const avg = queue.reduce((a, b) => a + b, 0) / queue.length;
    out.push(avg);
  }
  return out;
}

/**
 * Standing jump from `floorY` (rise ~70 px, airborne ~0.60 s, then 1.0 s on ground),
 * or triple jump (three chained hops peaking ~164 px above `floorY`, then 1.0 s on ground).
 */
function jumpTrajectory(fps, { floorY = INTERIOR.floorY, triple = false } = {}) {
  const dt = 1 / fps;
  const rows = [];
  const pushRest = (sec) => {
    const n = Math.round(sec * fps);
    for (let i = 0; i < n; i += 1) rows.push({ y: floorY, onGround: true });
  };
  const pushHop = (rise, dur) => {
    const n = Math.max(2, Math.round(dur * fps));
    for (let i = 1; i < n; i += 1) {
      const u = i / n;
      rows.push({ y: floorY - rise * 4 * u * (1 - u), onGround: false });
    }
    rows.push({ y: floorY, onGround: true });
  };
  pushRest(0.4);
  if (triple) {
    pushHop(70, 0.60);
    pushHop(112, 0.72);
    pushHop(164, 0.88);
  } else {
    pushHop(70, 0.60);
  }
  pushRest(1.0);
  return { dt, rows };
}

/** Measure rise and post-landing slide from a camera curve `{ y, onGround, camY }[]`. */
function measureCurve(frames, fps) {
  const rest = frames[0].camY;
  const minCam = Math.min(...frames.map((f) => f.camY));
  const camRise = rest - minCam;
  let land = -1;
  for (let i = frames.length - 1; i > 0; i -= 1) {
    if (!frames[i - 1].onGround && frames[i].onGround) {
      land = i;
      break;
    }
  }
  const final = frames.at(-1).camY;
  let settle = land;
  for (let i = frames.length - 1; i >= land && land >= 0; i -= 1) {
    if (Math.abs(frames[i].camY - final) > 0.5) {
      settle = i + 1;
      break;
    }
  }
  const slideMs = land >= 0 ? ((Math.min(settle, frames.length - 1) - land) / fps) * 1000 : 0;
  return { rest, minCam, camRise, slideMs };
}

describe('Glitch CameraMan home vertical follow (+70 offset, 10-frame 30 fps average)', () => {
  it('effectiveYCamOffset adds +70 inside a house interior (pc.x >= houseX), never in the yard, street or Tower', () => {
    assert.equal(movement.HOME_INTERIOR_Y_CAM_OFFSET_BONUS, 70);
    assert.equal(typeof movement.effectiveYCamOffset, 'function');
    // Inside house ground floor (houseX = 600) and upper floor (houseX = 0).
    assert.equal(movement.effectiveYCamOffset(150, { homeInterior: true, playerX: 900, houseX: 600 }), 220);
    assert.equal(movement.effectiveYCamOffset(undefined, { homeInterior: true, playerX: 600, houseX: 600 }), 220);
    assert.equal(movement.effectiveYCamOffset(150, { homeInterior: true, playerX: 200, houseX: 0 }), 220);
    // Out in the back yard (pc.x < houseX): CameraMan.as 131 pc.x > 0 is false.
    assert.equal(movement.effectiveYCamOffset(150, { homeInterior: true, playerX: 300, houseX: 600 }), 150);
    // Street and Tower: unchanged (Tower already sets 220 in physics, no double bonus).
    assert.equal(movement.effectiveYCamOffset(150, { homeInterior: false, playerX: 900, houseX: 0 }), 150);
    assert.equal(movement.effectiveYCamOffset(220, { homeInterior: false, playerX: 500, houseX: 0 }), 220);
    assert.equal(movement.effectiveYCamOffset(-96, { homeInterior: false, playerX: 500, houseX: 0 }), -96);
  });

  it('createCameraAverager matches Glitch 10-frame BoundedAverageValueTracker at 30 fps and stays frame-rate independent', () => {
    assert.equal(cameraFeel.CAMERA_AVERAGE_WINDOW_S, 10 / 30);
    assert.equal(typeof cameraFeel.createCameraAverager, 'function');

    const cfg = { viewH: 675, worldH: 675, topLimit: 287, offset: 220 };
    const t30 = jumpTrajectory(30);
    const ref30 = glitchCameraMan30fps(t30.rows.map((r) => r.y), cfg);

    // At 30 fps (high resolution so rest snap stays sub-pixel): matches BoundedAverageValueTracker(10).
    const avg30 = cameraFeel.createCameraAverager();
    const anchor = movement.yCamOffsetAnchor(cfg.offset, cfg.viewH);
    let state30 = { value: NaN, rest: true, dir: 0 };
    const got30 = t30.rows.map((r) => {
      const target = movement.cameraTargetY(r.y, cfg.worldH, cfg.viewH, anchor, cfg.topLimit);
      state30 = avg30.step(state30.value, target, t30.dt, 2, state30);
      return state30.value;
    });
    const maxDiff30 = Math.max(...got30.map((v, i) => Math.abs(v - ref30[i])));
    assert.ok(maxDiff30 < 0.6, `30 fps diverged from BoundedAverageValueTracker(10) by ${maxDiff30.toFixed(3)} px`);

    // 60 fps and 120 fps produce the same peak rise and post-landing tail as 30 fps.
    const rises = [];
    for (const fps of [30, 60, 120]) {
      const traj = jumpTrajectory(fps);
      const avg = cameraFeel.createCameraAverager();
      let st = { value: NaN, rest: true, dir: 0 };
      const frames = traj.rows.map((r) => {
        const target = movement.cameraTargetY(r.y, cfg.worldH, cfg.viewH, anchor, cfg.topLimit);
        st = avg.step(st.value, target, traj.dt, 2, st);
        return { ...r, camY: st.value };
      });
      const m = measureCurve(frames, fps);
      rises.push(m.camRise);
      assert.ok(m.slideMs <= 350, `${fps} fps slid ${m.slideMs.toFixed(0)} ms after landing (> 1/3 s window)`);
    }
    assert.ok(Math.max(...rises) - Math.min(...rises) < 1.5, `frame-rate spread ${rises.map((v) => v.toFixed(2)).join(', ')}`);
  });

  it('standing jump in a two-floor house stays within Glitch lagged curve and stops within the 1/3 s tail (fails before)', () => {
    assert.equal(typeof cameraFeel.createCameraAverager, 'function');
    assert.equal(typeof movement.effectiveYCamOffset, 'function');

    // Modern 1720x1110 (view 513, maxCamY 112.17 -> worldH 625.17), Classic 1720x1110 (view 675, maxCamY 0),
    // Modern 1440x727 (view 408, maxCamY 227 -> worldH 635).
    const cases = [
      { label: 'Modern 1720x1110', viewH: 513, worldH: 513 + 112.17, topLimit: 287 },
      { label: 'Classic 1720x1110', viewH: 675, worldH: 675, topLimit: 287 },
      { label: 'Modern 1440x727', viewH: 408, worldH: 408 + 227, topLimit: 287 },
    ];
    for (const c of cases) {
      const t30 = jumpTrajectory(30);
      const ref = glitchCameraMan30fps(t30.rows.map((r) => r.y), { ...c, offset: 220 });
      const refRise = ref[0] - Math.min(...ref);

      const t60 = jumpTrajectory(60);
      const avg = cameraFeel.createCameraAverager();
      const offset = movement.effectiveYCamOffset(150, { homeInterior: true, playerX: 900, houseX: 600 });
      const anchor = movement.yCamOffsetAnchor(offset, c.viewH);
      let st = { value: NaN, rest: true, dir: 0 };
      const frames = t60.rows.map((r) => {
        const target = movement.cameraTargetY(r.y, c.worldH, c.viewH, anchor, c.topLimit);
        st = avg.step(st.value, target, t60.dt, 2, st);
        return { ...r, camY: st.value };
      });
      const m = measureCurve(frames, 60);
      assert.ok(Math.abs(m.camRise - refRise) < 2, `${c.label}: rise ${m.camRise.toFixed(1)} vs Glitch ${refRise.toFixed(1)}`);
      assert.ok(m.slideMs <= 340, `${c.label}: post-landing slide ${m.slideMs.toFixed(0)} ms exceeded 1/3 s tail`);
    }
  });

  it('a triple jump in a two-floor house still brings the upstairs boards into view purely from Glitch model', () => {
    const boards = INTERIOR.floorY - 475; // 145
    const cases = [
      { label: 'Modern 1720x1110', viewH: 513, worldH: 513 + 112.17, topLimit: 287 },
      { label: 'Classic 1720x1110', viewH: 675, worldH: 675, topLimit: 287 },
      { label: 'Modern 1440x727', viewH: 408, worldH: 408 + 227, topLimit: 287 },
    ];
    for (const c of cases) {
      const t60 = jumpTrajectory(60, { triple: true });
      const avg = cameraFeel.createCameraAverager();
      const offset = movement.effectiveYCamOffset(150, { homeInterior: true, playerX: 900, houseX: 600 });
      const anchor = movement.yCamOffsetAnchor(offset, c.viewH);
      let st = { value: NaN, rest: true, dir: 0 };
      const frames = t60.rows.map((r) => {
        const target = movement.cameraTargetY(r.y, c.worldH, c.viewH, anchor, c.topLimit);
        st = avg.step(st.value, target, t60.dt, 2, st);
        return { ...r, camY: st.value };
      });
      const m = measureCurve(frames, 60);
      assert.ok(m.minCam < boards, `${c.label}: triple jump minCam ${m.minCam.toFixed(1)} did not reach upstairs boards at ${boards}`);
      assert.ok(m.slideMs <= 340, `${c.label}: triple jump slide ${m.slideMs.toFixed(0)} ms exceeded 1/3 s tail`);
    }
  });

  it('game.js and homes-feature.js drop upperFloorLeadY and walk look, use Glitch averager in homes and leave streets unchanged', () => {
    assert.doesNotMatch(game, /upperFloorLeadY|UPPER_FLOOR_LEAD_DAMPING/);
    assert.equal('upperFloorLeadY' in movement, false, 'upperFloorLeadY removed from movement.js');
    assert.match(game, /cameraAvgY\.step\(camY, targetY, dt \/ 60, camRes, cameraRest\.y\)/);
    assert.match(game, /easeCameraAxis\(camY, targetY, dampingAlpha\(0\.12, dt\), camRes, cameraRest\.y(?:, cameraRest\.y)?\)/);
    assert.match(game, /effectiveYCamOffset\(/);
    assert.match(homes, /root\.homeInterior = true;/);
    const lookFn = homes.slice(homes.indexOf('function interiorCameraLook('), homes.indexOf('function panDecorCamera('));
    assert.doesNotMatch(lookFn, /wantY = look\.walk/);
  });
});
