/**
 * Report #1019 (Organish Chute, v0.94.0, register G840): "I am able to pass through what should be
 * the borders of the tube". The gut tubes' sides are mostly steep platform lines (pc_perm -1 floors
 * whose solid side faces into the tube, pc_perm 1 undersides), not <walls>. Glitch's solver tests
 * the foot circle against a line solid from the top and the head circle against one solid from the
 * bottom at any angle (AvatarPhysicsHandler.as solver 897-1126, side = dx*dyd - dy*dxd), and takes
 * the part of the move into the line away (BOUNCE 1.0), so moving sideways into a tube's side stops
 * and the avatar creeps along it. The remake read lines only as floor heights (resolveGround) and
 * ceilings (headCeiling) and let a move across a steep side through (v0.94.0: 78 of 81 of Organish
 * Chute's sides coasting, 81 of 81 walking). street-model.js blockSteepSides now stops it.
 *
 * The remake's feet stand ON a line (Glitch's foot circle stood 16 px off it), so a point on the
 * line reads either side of it by rounding: a side is passed only when the point is more than
 * 1 px past it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_BUFF, WALK_MAX, avatarGround, stepAvatar } from '../public/js/avatar-step.js?v=354c63bc';
import { barriersScreen, isSolidFromBelow, isStandable, isSteepSide, platformsScreen } from '../public/js/street-model.js?v=b305b14d';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GUTS = {
  GA9UCEFP7LD3523: 'Organish Chute',
  GA9TCL1H7LD37DC: 'Bilicious Blues',
  GA9U27HN7LD3FVE: 'Greyving Grays',
  GA931BPTNLD3E35: 'Glutton Greens',
  GA9TKSRJ7LD3SGK: 'Duodenal Browns',
};
const load = (t) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${t}.json`), 'utf8'));

// Client side test (screen y down, x1 < x2): < 0 above the line, > 0 below; here in px.
const sideOf = (p, x, y) => ((p.x2 - p.x1) * (y - p.y1) - (p.y2 - p.y1) * (x - p.x1)) / Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
const HEAD = 95; // head circle centre over the feet (avatarHeadReach centre at scale 1)

/** Steep sides: at least 2:1 (63 deg), 60 px long, solid for the avatar on one side. */
function steepSides(plats) {
  return plats.filter((p) => {
    const dx = p.x2 - p.x1, dy = p.y2 - p.y1;
    return (p.pcPerm === -1 || p.pcPerm === 1) && Math.abs(dy) >= 2 * Math.abs(dx) && Math.hypot(dx, dy) >= 60 && dx > 0;
  });
}

const stepOpts = (street, plats, walls, gravity) => ({
  buff: { ...NORMAL_BUFF, gravity },
  platforms: plats,
  barriers: walls,
  worldW: street.bounds.r - street.bounds.l,
  worldH: street.bounds.b - street.bounds.t,
  ground: (x, y, vy) => avatarGround(plats, x, y, vy, { street }),
  ceilings: false,
});

/** Airborne avatar 30 px off the solid face at the line's middle height, moving at walk speed into it. */
function pushInto(street, plats, walls, p, gravity = 1) {
  const my = (p.y1 + p.y2) / 2;
  const mx = (p.x1 + p.x2) / 2;
  const solidSign = p.pcPerm === -1 ? -1 : 1; // -1 lines: solid above (foot circle); 1 lines: solid below (head circle)
  const dir = Math.sign(sideOf(p, mx + 10, my)) === solidSign ? 1 : -1; // solid side is at +x when dir 1
  const tip = p.pcPerm === -1 ? 0 : HEAD; // the colliding circle's height over the feet
  const body = { x: mx + dir * 30, y: my + tip, vx: -dir * WALK_MAX, vy: 0, onGround: false };
  const opts = stepOpts(street, plats, walls, gravity);
  for (let f = 0; f < 20; f++) {
    body.vx = -dir * WALK_MAX; // key held toward the side
    stepAvatar(body, opts);
    const cy = body.y - tip;
    const lo = Math.min(p.y1, p.y2), hi = Math.max(p.y1, p.y2);
    if (cy > lo && cy < hi && sideOf(p, body.x, cy) * -solidSign > 1) return { crossed: true, frame: f + 1, at: [Math.round(body.x), Math.round(cy)] };
  }
  return { crossed: false };
}

describe('#1019 gut tube sides stop the avatar (Glitch: circle vs line at any angle)', () => {
  for (const [tsid, name] of Object.entries(GUTS)) {
    it(`${name}: no steep side is passed through sideways (gravity 0, coasting as after a flip)`, () => {
      const street = load(tsid);
      const plats = platformsScreen(street);
      const walls = barriersScreen(street);
      const sides = steepSides(plats);
      assert.ok(sides.length > 0 && sides.every(isSteepSide));
      const through = sides.map((p) => ({ id: p.id, pc: p.pcPerm, ...pushInto(street, plats, walls, p, 0) })).filter((r) => r.crossed);
      assert.deepEqual(through, [], `${name}: ${through.length} of ${sides.length} steep sides passed through`);
    });
  }
  it('Organish Chute: walking/falling (gravity 1) into every steep side', () => {
    const street = load('GA9UCEFP7LD3523');
    const plats = platformsScreen(street);
    const walls = barriersScreen(street);
    const sides = steepSides(plats);
    const through = sides.map((p) => ({ id: p.id, pc: p.pcPerm, ...pushInto(street, plats, walls, p, 1) })).filter((r) => r.crossed);
    assert.deepEqual(through, [], `${through.length} of ${sides.length} passed through`);
  });
});

/** The first line the move from (x0, y0) to (x1, y1) crosses through its middle from its solid side (feet: solid from the top; head: from below). */
function lineCrossed(plats, x0, y0, x1, y1, point) {
  for (const p of plats) {
    const a0 = sideOf(p, x0, y0);
    const a1 = sideOf(p, x1, y1);
    const across = point === 'feet' ? isStandable(p) && a0 < -1 && a1 > 1 : isSolidFromBelow(p) && a0 > 1 && a1 < -1;
    if (!across) continue;
    const t = a0 / (a0 - a1);
    const ix = x0 + (x1 - x0) * t - p.x1;
    const iy = y0 + (y1 - y0) * t - p.y1;
    const u = (ix * (p.x2 - p.x1) + iy * (p.y2 - p.y1)) / ((p.x2 - p.x1) ** 2 + (p.y2 - p.y1) ** 2);
    if (u > 0.02 && u < 0.98) return p.id;
  }
  return null;
}

describe('#1019 a long push into the zigzag walls finds no way through', () => {
  // Glitch's own solver (ported in the #1019 trace) leaked here: its head circle passed a -1 side and
  // its foot circle a 1 side, so 5 s pressed into a notch went round its tip into the rock.
  for (const gravity of [1, 0, -1]) {
    it(`Organish Chute, 5 s into every steep side at gravity ${gravity}: neither feet nor head goes through a steep side`, () => {
      const street = load('GA9UCEFP7LD3523');
      const plats = platformsScreen(street);
      const walls = barriersScreen(street);
      const opts = stepOpts(street, plats, walls, gravity);
      const leaks = [];
      for (const p of steepSides(plats)) {
        const my = (p.y1 + p.y2) / 2;
        const mx = (p.x1 + p.x2) / 2;
        const solidSign = p.pcPerm === -1 ? -1 : 1;
        const dir = Math.sign(sideOf(p, mx + 10, my)) === solidSign ? 1 : -1;
        const body = { x: mx + dir * 30, y: my + (p.pcPerm === -1 ? 0 : HEAD), vx: 0, vy: 0, onGround: false };
        for (let f = 0; f < 300; f++) {
          const [x0, y0] = [body.x, body.y];
          body.vx = -dir * WALK_MAX;
          stepAvatar(body, opts);
          // Under flipped gravity the puzzle feature owns the flat ceilings (ceilings: false here), so only steep sides count.
          const hit = lineCrossed(plats, x0, y0, body.x, body.y, 'feet') || lineCrossed(plats, x0, y0 - HEAD, body.x, body.y - HEAD, 'head');
          if (hit && (gravity >= 0 || isSteepSide(plats.find((q) => q.id === hit)))) { leaks.push(`${p.id}@${f}:${hit}`); break; }
        }
      }
      assert.deepEqual(leaks, []);
    });
  }
});

describe('#1019 a steep side is a line, not a wall', () => {
  const street = load('GA9UCEFP7LD3523');
  const plats = platformsScreen(street);
  const walls = barriersScreen(street);
  const side = plats.find((p) => p.id === 'plat_1352148176991'); // pc_perm -1, 74 deg, 70 px: solid on its right

  it('walking into it creeps up along it at Glitch\'s pace (the move into it taken away), not at the walk speed', () => {
    const opts = stepOpts(street, plats, walls, 1);
    const body = { x: 566 + 10, y: 1858 - 2, vx: -WALK_MAX, vy: 0, onGround: false };
    // Settle onto it, then walk into it for 10 frames.
    for (let f = 0; f < 6; f++) { body.vx = -WALK_MAX; stepAvatar(body, opts); }
    const y0 = body.y;
    for (let f = 0; f < 10; f++) { body.vx = -WALK_MAX; stepAvatar(body, opts); }
    const rise = y0 - body.y;
    // Along a 74 deg line the walk keeps cos(74) of itself: 1.2 px up a frame, where the floor reading climbed 15.
    assert.ok(rise > 5 && rise < 20, `rose ${rise.toFixed(1)} px in 10 frames`);
    assert.ok(sideOf(side, body.x, body.y) <= 1, 'still on its solid side');
    assert.equal(body.onGround, true, 'stands on it, as Glitch\'s foot circle did');
  });

  it('standing still against it holds (no slide down: the client\'s floor sets vy -0.01)', () => {
    const opts = stepOpts(street, plats, walls, 1);
    const body = { x: 566 + 10, y: 1858 - 2, vx: -WALK_MAX, vy: 0, onGround: false };
    for (let f = 0; f < 12; f++) { body.vx = -WALK_MAX; stepAvatar(body, opts); }
    const at = [body.x, body.y];
    for (let f = 0; f < 60; f++) { body.vx = 0; stepAvatar(body, opts); }
    assert.ok(Math.abs(body.y - at[1]) < 1 && Math.abs(body.x - at[0]) < 1, `moved from ${at} to ${[body.x, body.y]}`);
  });

  it('flipped gravity in the corner of a notch holds the avatar there (it slid up the underside and out over the next side before)', () => {
    const opts = stepOpts(street, plats, walls, -1);
    const body = { x: 2142, y: 2250, vx: 0, vy: 0, onGround: false };
    for (let f = 0; f < 120; f++) { body.vx = -WALK_MAX; stepAvatar(body, opts); }
    assert.ok(Math.abs(body.x - 2142) < 8 && Math.abs(body.y - 2250) < 12, `at ${body.x.toFixed(1)}, ${body.y.toFixed(1)}`);
  });

  it('one-way stays one-way: from its open side (under a pc_perm -1 line) the avatar goes through', () => {
    const opts = stepOpts(street, plats, walls, 0);
    // Left of the line, at its middle height: below it (the rock's side), moving right.
    const body = { x: 556 - 30, y: 1825, vx: WALK_MAX, vy: 0, onGround: false };
    let crossed = false;
    for (let f = 0; f < 20; f++) {
      body.vx = WALK_MAX;
      stepAvatar(body, opts);
      if (sideOf(side, body.x, body.y) < -1) crossed = true;
    }
    assert.equal(crossed, true);
  });
});

describe('#1019 walkable slopes keep the floor reading', () => {
  it('a line under 2:1, or a floor line under 60 px, is no steep side', () => {
    assert.equal(isSteepSide({ x1: 0, y1: 0, x2: 40, y2: 79, pcPerm: -1 }), false); // 63.1 deg
    assert.equal(isSteepSide({ x1: 0, y1: 0, x2: 20, y2: 50, pcPerm: -1 }), false); // 54 px: a step in a floor
    assert.equal(isSteepSide({ x1: 0, y1: 0, x2: 20, y2: 50, pcPerm: 1 }), true); // a short underside is never a floor
    assert.equal(isSteepSide({ x1: 0, y1: 0, x2: 0, y2: 100, pcPerm: -1 }), false); // vertical: no collider in Glitch
    assert.equal(isSteepSide({ x1: 0, y1: 0, x2: 30, y2: 100, pcPerm: 0 }), false); // soft both ways
    assert.equal(isSteepSide({ x1: 0, y1: 0, x2: 30, y2: 100, pcPerm: -1 }), true);
    assert.equal(isSteepSide({ x1: 0, y1: 0, x2: 30, y2: 100, pcPerm: 1 }), true);
  });

  it('walking up and down a 45 degree hill moves at the walk speed as before', () => {
    const plats = [
      { id: 'a', x1: 0, y1: 500, x2: 400, y2: 500, pcPerm: -1 },
      { id: 'b', x1: 400, y1: 500, x2: 600, y2: 300, pcPerm: -1 },
      { id: 'c', x1: 600, y1: 300, x2: 1000, y2: 300, pcPerm: -1 },
    ];
    const ground = (x, y, vy) => avatarGround(plats, x, y, vy, { fallback: 600 });
    const opts = { buff: NORMAL_BUFF, platforms: plats, worldW: 1000, ground };
    const body = { x: 380, y: 500, vx: WALK_MAX, vy: 0, onGround: true };
    for (let f = 0; f < 60; f++) { body.vx = WALK_MAX; stepAvatar(body, opts); }
    assert.ok(Math.abs(body.x - (380 + 60 * WALK_MAX)) < 1e-6, `x ${body.x}`);
    assert.equal(body.y, 300);
    for (let f = 0; f < 60; f++) { body.vx = -WALK_MAX; stepAvatar(body, opts); }
    assert.ok(Math.abs(body.x - 380) < 1e-6, `x ${body.x}`);
  });
});
