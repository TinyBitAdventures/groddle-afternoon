/**
 * Report #1204 / owe#155 (G1377): Volcano Villa's lava-pit throw-back.
 *
 * Glitch: Volcano Villa (GA9QNMSIV4F3143 / LA9QNMSIV4F3143.xml) carries one archived event
 * `bounce` (physics gravity x-7 for 300 ms, all_players false) and one Collision-triggered
 * Event Box objref (IA9DGKB6G6F3IP6) whose coordinates were never archived. The lava pit is the
 * street's only gap in the lower walk line (world x 632..944), bounded below the banks by
 * directional walls wall_1318613199625 (world x 549, pc_perm 1) and wall_1318613199626 (world
 * x 988, pc_perm -1) down to bounds.b (0). Without the box, a player who drops into the pit is
 * trapped at the bottom (199 px below the right bank, 144 px below the left bank).
 *
 * Inferred placement (js/location-events.js INFERRED_EVENT_BOXES / inferStreetEventBoxes,
 * inventions entry volcano-villa-lava-box): one wall-to-wall box along the pit floor (h 60, top
 * at the foreground orange lava lip) fires `bounce` on enter, launching the avatar cleanly back
 * above both rims as in the 2012 Glitch snaps.
 *
 * Run: node --test tests/volcano-villa-lava-1204.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as le from '../public/js/location-events.js?v=bb50fc58';
import * as st from '../public/js/avatar-step.js?v=3ace8bc7';
import { barriersScreen, platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { locationEventsApi, locationEventsFeature } from '../public/js/features/location-events-feature.js?v=8ff8356a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const VOLCANO_VILLA = 'GA9QNMSIV4F3143';

function makeEngine(street, player) {
  const data = {};
  return {
    started: true,
    mode: 'solo',
    street,
    streetTsid: street.tsid,
    platforms: platformsScreen(street),
    player,
    data,
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    param: () => '',
    setData: (k, v) => { data[k] = v; },
    busy: () => false,
    query: () => null,
  };
}

/** Step Volcano Villa through locationEventsFeature + avatar-step at `fps`. */
function simulatePit(street, init, { dir = 0, fps = 60, seconds = 3.5, baseGravity = 1, stopOnBank = false } = {}) {
  const platforms = platformsScreen(street);
  const barriers = barriersScreen(street);
  const worldW = street.bounds.r - street.bounds.l;
  const worldH = street.bounds.b - street.bounds.t;
  const player = { x: 2769, y: 1120, vx: 0, vy: 0, onGround: false, accelPerc: 0, baseScale: 1, ...init };
  const engine = makeEngine(street, player);
  locationEventsFeature.onStreetEnter(street, engine);

  const dt = 60 / fps;
  const dtMs = 1000 / fps;
  let wallNow = 0;
  let minY = player.y;
  let maxY = player.y;
  let sawNegativeGravity = false;
  let outOfBounds = false;
  let stuckAtBottom = false;
  let landedOnBank = null;

  try {
    const steps = Math.round(fps * seconds);
    for (let i = 0; i < steps; i += 1) {
      wallNow += dtMs;
      locationEventsFeature.onTick(dtMs, wallNow, engine);
      const extra = locationEventsFeature.physics(engine) || { speed: 1, jump: 1, gravity: 1 };
      if (extra.gravity < 0) sawNegativeGravity = true;
      const buff = {
        ...st.NORMAL_BUFF,
        ...st.streetPhysicsExtras(extra),
        speed: extra.speed,
        jump: extra.jump,
        gravity: baseGravity * extra.gravity,
      };
      st.steerBody(player, dir, buff, dt);
      st.stepAvatar(player, {
        dt,
        buff,
        platforms,
        barriers,
        worldW,
        worldH,
        ground: (px, py, vy) => st.avatarGround(platforms, px, py, vy, { street }),
      });
      minY = Math.min(minY, player.y);
      maxY = Math.max(maxY, player.y);
      if (player.y < 0 || player.y > worldH || player.x < st.EDGE_MARGIN || player.x > worldW - st.EDGE_MARGIN) {
        outOfBounds = true;
      }
      const fired = Number(engine.data.eventFired) || 0;
      if (fired > 0 && player.y >= worldH - 1 && player.onGround && extra.gravity > 0) {
        stuckAtBottom = true;
      }
      if (stopOnBank && fired > 0 && player.onGround && player.y < 1180) {
        landedOnBank = { x: Math.round(player.x), y: Math.round(player.y), tMs: Math.round(wallNow) };
        break;
      }
    }
    return {
      fired: Number(engine.data.eventFired) || 0,
      lastEvent: engine.data.eventLast || '',
      minY: Math.round(minY),
      maxY: Math.round(maxY),
      sawNegativeGravity,
      outOfBounds,
      stuckAtBottom,
      landedOnBank,
      end: { x: Math.round(player.x), y: Math.round(player.y), onGround: player.onGround },
      finalGravity: locationEventsApi.gravity(),
    };
  } finally {
    locationEventsFeature.onStreetClear();
  }
}

describe('#1204 / owe#155 Volcano Villa lava-pit event box', () => {
  const street = load(VOLCANO_VILLA);

  it('carries Tiny Speck bounce event and one inferred wall-to-wall lava-pit box', () => {
    assert.deepEqual(street.events?.bounce, [
      { type: 'physics', param: 'gravity', value: -7, duration: 300, all: false },
    ]);
    const boxes = (street.eventBoxes || []).filter((b) => b.source === 'lava-pit');
    assert.equal(boxes.length, 1);
    const [box] = boxes;
    assert.equal(box.inferred, true);
    assert.deepEqual(box.onEnter, ['bounce']);
    assert.deepEqual(box.onExit, []);
    // Wall to wall: wall_1318613199625 (world x 549 -> screen 2549) to wall_1318613199626 (988 -> 2988)
    assert.equal(box.x, 2769);
    assert.equal(box.y, 1250);
    assert.equal(box.w, 439);
    assert.equal(box.h, 60);
  });

  it('covers the full pit bottom between walls and stays well below both banks', () => {
    const [box] = street.eventBoxes;
    // Every reachable x inside the pit walls at the street bottom triggers the box.
    for (let x = 2550; x <= 2987; x += 15) {
      assert.ok(le.inEventBox(box, x, 1250), `pit bottom at x=${x} is inside`);
    }
    // Walking along either bank (including overhanging edges) never triggers the box.
    for (const p of platformsScreen(street)) {
      const x1 = Math.min(p.x1, p.x2);
      const x2 = Math.max(p.x1, p.x2);
      if (x2 < 2450 || x1 > 3050) continue;
      for (let x = x1; x <= x2; x += 10) {
        const y = p.x2 === p.x1 ? p.y1 : p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1);
        assert.equal(le.inEventBox(box, x, y), false, `bank floor at (${Math.round(x)}, ${Math.round(y)}) must stay outside`);
      }
    }
  });

  it('inferStreetEventBoxes ignores unrelated streets and skips boxes missing their event', () => {
    const other = load('GIF2K0TOOK434L9');
    assert.deepEqual(le.inferStreetEventBoxes(other, other.events), []);
    assert.deepEqual(le.inferStreetEventBoxes(street, {}), []);
  });
});

describe('#1204 / owe#155 Volcano Villa lava-pit throw-back runtime', () => {
  const street = load(VOLCANO_VILLA);

  it('dropping off the left bank and steering right throws the player cleanly onto the right bank', () => {
    const r = simulatePit(street, { x: 2650, y: 1106, vx: 2 }, { dir: 1, stopOnBank: true });
    assert.equal(r.lastEvent, 'bounce');
    assert.equal(r.sawNegativeGravity, true);
    assert.equal(r.outOfBounds, false);
    assert.equal(r.stuckAtBottom, false);
    assert.ok(r.minY < 950, `expected high throw-back apex, got minY=${r.minY}`);
    assert.ok(r.landedOnBank && r.landedOnBank.x >= 2944, `expected landing on right bank, got ${JSON.stringify(r.landedOnBank)}`);
    assert.equal(r.finalGravity, 1, 'gravity returns to normal after 300 ms');
  });

  it('dropping off the right bank and steering left throws the player cleanly onto the left bank', () => {
    const r = simulatePit(street, { x: 2930, y: 1051, vx: -2 }, { dir: -1, stopOnBank: true });
    assert.equal(r.lastEvent, 'bounce');
    assert.equal(r.sawNegativeGravity, true);
    assert.equal(r.outOfBounds, false);
    assert.equal(r.stuckAtBottom, false);
    assert.ok(r.minY < 950, `expected high throw-back apex, got minY=${r.minY}`);
    assert.ok(r.landedOnBank && r.landedOnBank.x <= 2632, `expected landing on left bank, got ${JSON.stringify(r.landedOnBank)}`);
  });

  it('standing at the bottom of the pit (or against either wall) launches back out onto the bank', () => {
    for (const [label, x] of [['left wall', 2555], ['right wall', 2982]]) {
      const r = simulatePit(street, { x, y: 1250, onGround: true }, { dir: 0, stopOnBank: true });
      assert.equal(r.sawNegativeGravity, true, label);
      assert.equal(r.stuckAtBottom, false, label);
      assert.equal(r.outOfBounds, false, label);
      assert.ok(r.landedOnBank && r.landedOnBank.y <= 1110, `${label}: expected safe bank landing, got ${JSON.stringify(r.landedOnBank)}`);
    }
  });

  it('falling straight into the pit with no input bounces repeatedly and never gets stuck at the bottom', () => {
    const r = simulatePit(street, { x: 2769, y: 1000, vy: st.TERMINAL_VY }, { dir: 0, seconds: 4 });
    assert.ok(r.fired >= 2, `expected repeated throw-backs without input, fired=${r.fired}`);
    assert.ok(r.minY < 950, `minY=${r.minY}`);
    assert.equal(r.stuckAtBottom, false);
    assert.equal(r.outOfBounds, false);
  });

  it('works safely across framerates (30, 60, 120 fps) and gravity buffs without clipping out of bounds', () => {
    for (const [label, opts] of [
      ['30 fps', { dir: 1, fps: 30, stopOnBank: true }],
      ['120 fps', { dir: 1, fps: 120, stopOnBank: true }],
      ['Spinach (0.35g)', { dir: 1, baseGravity: 0.35, seconds: 6, stopOnBank: true }],
      ['Moonwalk (0.5g)', { dir: 1, baseGravity: 0.5, seconds: 5, stopOnBank: true }],
      ['Heavy (1.26g)', { dir: 1, baseGravity: 1.26, stopOnBank: true }],
    ]) {
      const r = simulatePit(street, { x: 2660, y: 1106, vx: 2 }, opts);
      assert.equal(r.sawNegativeGravity, true, label);
      assert.equal(r.outOfBounds, false, label);
      assert.equal(r.stuckAtBottom, false, label);
      assert.ok(r.minY < 1000, `${label}: minY=${r.minY}`);
      assert.ok(r.landedOnBank && r.landedOnBank.x >= 2944, `${label}: landed=${JSON.stringify(r.landedOnBank)}`);
    }
  });

  it('exploit safety: pure physics only, expires after 300 ms, never stacks, and /stuck clears it', () => {
    const rt = le.createEventRuntime();
    const effects = le.runLocationEvent(rt, street.events, 'bounce', { now: 100, target: true });
    assert.deepEqual(effects, [{ type: 'physics', param: 'gravity', value: -7, duration: 300 }]);
    assert.deepEqual(le.eventPhysicsAdjustments(rt, 200), { gravity: -7 });
    // Re-triggering overwrites the same gravity slot rather than multiplying (-7 * -7).
    le.runLocationEvent(rt, street.events, 'bounce', { now: 250, target: true });
    assert.deepEqual(le.eventPhysicsAdjustments(rt, 300), { gravity: -7 });
    assert.deepEqual(le.eventPhysicsAdjustments(rt, 551), {});

    // /stuck immediately clears any active bounce physics.
    const player = { x: 2769, y: 1250, vx: 0, vy: 0, onGround: true, baseScale: 1 };
    const engine = makeEngine(street, player);
    locationEventsFeature.onStreetEnter(street, engine);
    try {
      locationEventsFeature.onTick(16, 16, engine);
      assert.equal(locationEventsApi.gravity(), -7);
      assert.equal(locationEventsApi.stuck(engine), 1);
      assert.equal(locationEventsApi.gravity(), 1);
    } finally {
      locationEventsFeature.onStreetClear();
    }
  });
});
