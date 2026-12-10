/**
 * #1087 (live v0.98.0, Purplysa GHVP7QOKT403F5Q): on the first floor pad (x 738, part1_gravity_off,
 * gravity x-0.1) the avatar floats up under the T rock's overhang (plat_1337202603134, x 626-782,
 * y 278; Tiny Speck's wall_1337202603135 rises from its left end) and was held there: walking Left
 * stopped at x 626.5 for good, Right met the column wall at 782, no ceiling pad is under it and
 * Purplysa has no Space flip. gut-gravity.js passedEnd (#1019) took every ceiling end for a notch's
 * tip and put a pressed head walking off it back under the line. Glitch clamps the head circle to
 * the segment's end (AvatarPhysicsHandler.as 1033-1037), so it rounds an open corner and the avatar
 * rises on up the face (here to the top ceiling, y 85, and the ceiling pad at x 391). Now only an end
 * another line meets (the notch's other side) is a tip.
 * The sweep: every open ceiling end (no other line meets it, no wall hangs under it, not at the
 * street's edge, where EDGE_MARGIN stops the avatar anyway: Glutton Greens plat_1351289809466 at
 * x 2979 of 3000) on every street whose puzzle owns its ceilings (puzzle-triggers.json `ceilings`),
 * walked off with gravity turned over at full and at Purplysa's tenth: v0.98.0 held 21 (Purplysa 17,
 * Organish Chute 3, Glutton Greens 1 at the edge).
 * #1019's tips still hold: gut-sweep-1019, gut-sloped-sides-1019, gut-reach-flip-1019, gut-roof-lines-1019.
 * Run: node --test tests/gut-open-ends-1087.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { streetWorld } from '../public/js/builder/reach-graph.js?v=9ee6ab7d';
import { EDGE_MARGIN, steerBody, stepAvatar } from '../public/js/avatar-step.js?v=8e037b52';
import { ceilingYAt } from '../public/js/gut-gravity.js?v=a4f3939b';

const PUB = join(import.meta.dirname, '..', 'public');
const load = (tsid) => JSON.parse(readFileSync(join(PUB, 'assets/streets', `${tsid}.json`), 'utf8'));
const TRIGGERS = JSON.parse(readFileSync(join(PUB, 'assets/content/puzzle-triggers.json'), 'utf8'));
const CEILING_STREETS = Object.keys(TRIGGERS.streets).filter((t) => TRIGGERS.streets[t]?.ceilings === true);

function walk(world, gravity, b, plan, pinned = false) {
  const fl = world.flip;
  const buff = { ...world.buff, gravity: world.buff.gravity * gravity };
  const state = { pinned, prevX: b.x, prevY: b.y };
  for (const [dir, n] of plan) {
    for (let i = 0; i < n; i += 1) {
      steerBody(b, dir, buff, 1);
      stepAvatar(b, { buff, platforms: world.lines, barriers: world.barriers, worldW: world.W, worldH: world.H, bodyScale: world.scale, ceilings: false, ground: world.ground, hold: { ceilings: fl.ceilings, height: fl.height, state } });
    }
  }
  return { b, head: b.y - fl.height };
}

describe('#1087 a head pressed on a ceiling walks off its open end', () => {
  it('Purplysa: float up from the first pad, hold Left 5 s: past the overhang\'s corner', () => {
    const world = streetWorld(load('GHVP7QOKT403F5Q'), { gravityFlip: true });
    const r = walk(world, -0.1, { x: 738, y: 527, vx: 0, vy: 0, onGround: true }, [[0, 200], [-1, 300]]);
    assert.ok(r.b.x < 600, `held at the overhang's left end: x ${r.b.x.toFixed(1)}, head ${r.head.toFixed(1)}`);
  });

  it('the ceiling-owning puzzle streets: no open ceiling end holds a pinned head walking off it', () => {
    assert.deepEqual([...CEILING_STREETS].sort(), ['GA931BPTNLD3E35', 'GA9TCL1H7LD37DC', 'GA9TKSRJ7LD3SGK', 'GA9U27HN7LD3FVE', 'GA9UCEFP7LD3523', 'GHVP7QOKT403F5Q']);
    const held = [];
    let swept = 0;
    for (const tsid of CEILING_STREETS) {
      const world = streetWorld(load(tsid), { gravityFlip: true });
      const fl = world.flip;
      for (const L of world.lines) {
        if (!fl.ceilings.has(L.id)) continue;
        const lo = Math.min(L.x1, L.x2);
        const hi = Math.max(L.x1, L.x2);
        if (hi - lo < 16) continue;
        for (const [ex, dir] of [[lo, -1], [hi, 1]]) {
          if (ex <= EDGE_MARGIN + 3 || ex >= world.W - EDGE_MARGIN - 3) continue;
          const ey = ceilingYAt(L, ex);
          const meets = (q) => q !== L && ((Math.abs(q.x1 - ex) <= 1.5 && Math.abs(q.y1 - ey) <= 1.5) || (Math.abs(q.x2 - ex) <= 1.5 && Math.abs(q.y2 - ey) <= 1.5));
          if (world.lines.some(meets)) continue;
          if (world.barriers.some((w) => Math.abs(w.x - ex) <= 3 && w.yBot > ey + 2 && w.yTop < ey + fl.height)) continue;
          for (const g of [-1, -0.1]) {
            swept += 1;
            const x = ex - dir * 6;
            const r = walk(world, g, { x, y: ceilingYAt(L, x) + fl.height, vx: 0, vy: 0, onGround: false }, [[dir, 180]], true);
            if (Math.abs(r.b.x - ex) <= 3) held.push(`${tsid} ${L.id}@${Math.round(ex)},${Math.round(ey)} g${g}`);
          }
        }
      }
    }
    assert.ok(swept > 40, `only ${swept} open ends walked`);
    assert.deepEqual(held, []);
  });
});
