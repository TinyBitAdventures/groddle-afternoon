/**
 * #1083 sweep: a faster walk never falls through a floor the normal walk stays on.
 *
 * Every street, every steep standable line (40 degrees or more: where a frame's rise can pass the
 * 16 px ground snap), walked into from below and from above, both ways, at the remake's walk
 * speeds and frame rates: Walk Speed I and II (the remake's walk, x1), III (x1.2095) and IV
 * (x1.282) at 60 fps, and every speed at 30 and 20 fps (the game's sub-steps, avatar-step.js
 * frameSteps). Each walk starts on the floor at full speed, at four phases of its frame (where the
 * frames land on a step decides whether it is climbed). A walk "falls through" when it leaves the
 * floor with a standable line just over its feet (it went under the line it was walking up) and
 * lands 80 px or more lower. The test fails at any line where a faster walk or a lower frame rate
 * falls through and the normal walk at 60 fps never does, from any phase.
 *
 * Before the fix (avatar-step.js followWalkedFloor) 39 streets slipped only at Walk Speed III/IV,
 * 6 of them to the street's bottom (Vuoksi Vale and Jamsan Jag's step at x 934-946, Vasko Shift,
 * Perhoni Flim, Lunae Hubaye, Duodenal Browns).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { streetWorld } from '../public/js/builder/reach-graph.js?v=ded24100';
import { frameSteps, stepAvatar, steerBody, WALK_MAX } from '../public/js/avatar-step.js?v=c5731e93';
import { isStandable, platformYAt } from '../public/js/street-model.js?v=b305b14d';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'public/assets/streets');
// imagination-data.js vx_max over the remake's Walk Speed II baseline 0.8268 (imagination.js remakeMovementMultipliers).
const SPEEDS = { 'Walk Speed I-II': 1, 'Walk Speed III': 1 / 0.8268, 'Walk Speed IV': 1.06 / 0.8268 };
const FPS = [60, 30, 20];
const PHASES = [0, 0.25, 0.5, 0.75];
const STEEP = Math.tan((40 * Math.PI) / 180);

/** Walk `dir` from (x, y) on the floor at full speed for a ticks of `fps`; 'fell' when it went under a line and landed 80+ px lower. */
function walk(world, x, y, dir, speed, fps, maxFrames) {
  const buff = { ...world.buff, speed: (world.buff.speed ?? 1) * speed };
  const b = { x, y, vx: dir * WALK_MAX * buff.speed, vy: 0, onGround: true, accelPerc: 1, steerDir: dir };
  const frames = 60 / fps;
  let slip = null;
  for (let t = 0; t * frames < maxFrames; t += 1) {
    for (const dt of frameSteps(frames)) {
      const was = b.onGround;
      const px = b.x;
      const py = b.y;
      steerBody(b, dir, buff, dt, { onGround: b.onGround });
      stepAvatar(b, { dt, buff, platforms: world.col(b.x), barriers: world.barriers, worldW: world.W, worldH: world.H, bodyScale: world.scale, ground: world.ground });
      if (!slip && was && !b.onGround) {
        // Under a line that met the floor the feet were on (the step it was walking up), not an overhang.
        for (const p of world.col(b.x)) {
          if (!isStandable(p)) continue;
          const ly = platformYAt(p, b.x);
          if (ly == null || !(ly < b.y - 0.5 && ly > b.y - 60)) continue;
          const near = platformYAt(p, Math.min(Math.max(p.x1, p.x2), Math.max(Math.min(p.x1, p.x2), px)));
          if (near != null && Math.abs(near - py) <= 24) { slip = { x: b.x, y: b.y }; break; }
        }
      }
      if (slip && b.onGround) return b.y - slip.y >= 80 ? { x: slip.x, y: slip.y, landed: b.y } : null;
    }
  }
  return null;
}

/** The walks into one steep line: from below its low end and from above its high end, each way it can be walked. */
function walksInto(world, p) {
  const lo = p.y1 > p.y2 ? { x: p.x1, y: p.y1 } : { x: p.x2, y: p.y2 };
  const hi = p.y1 > p.y2 ? { x: p.x2, y: p.y2 } : { x: p.x1, y: p.y1 };
  const out = [];
  for (const end of [lo, hi]) {
    const dir = end === lo ? Math.sign(hi.x - lo.x) : Math.sign(lo.x - hi.x);
    if (!dir) continue;
    // Start 3 normal frames back, on whatever floor is there.
    const sx = end.x - dir * (3 * WALK_MAX + 1);
    const sy = world.ground(sx, end.y - 4, 0);
    if (!Number.isFinite(sy) || Math.abs(sy - end.y) > 48 || sy >= world.H - 0.5) continue;
    out.push({ sx, sy, dir, span: Math.abs(hi.x - lo.x) });
  }
  return out;
}

describe('#1083: faster walks and low frame rates climb every step the normal walk climbs', () => {
  it('no street has a steep step that only a faster walk or a lower frame rate falls through', () => {
    const bad = [];
    let walks = 0;
    for (const f of readdirSync(dir).filter((n) => /^G.*\.json$/.test(n))) {
      const street = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      if (!street.platforms?.length || !street.bounds) continue;
      const world = streetWorld(street);
      if (world.approximate || (world.buff.gravity ?? 1) <= 0) continue;
      for (const p of world.lines) {
        if (!isStandable(p) || p.x1 === p.x2) continue;
        if (Math.abs((p.y2 - p.y1) / (p.x2 - p.x1)) < STEEP) continue;
        for (const w of walksInto(world, p)) {
          const maxFrames = Math.ceil((w.span + 6 * WALK_MAX) / WALK_MAX) + 120;
          const normal = PHASES.some((ph) => walk(world, w.sx - w.dir * ph * WALK_MAX, w.sy, w.dir, 1, 60, maxFrames));
          walks += PHASES.length;
          if (normal) continue;
          for (const [name, speed] of Object.entries(SPEEDS)) {
            for (const fps of FPS) {
              if (speed === 1 && fps === 60) continue;
              for (const ph of PHASES) {
                walks += 1;
                const fell = walk(world, w.sx - w.dir * ph * WALK_MAX * speed, w.sy, w.dir, speed, fps, maxFrames);
                if (!fell) continue;
                const { l, t } = street.bounds;
                bad.push(`${street.label} (${f.slice(0, -5)}) ${name} at ${fps} fps walking ${w.dir > 0 ? 'right' : 'left'}: under the line at (${Math.round(fell.x + l)}, ${Math.round(fell.y + t)}), landed at y ${Math.round(fell.landed + t)}`);
                break;
              }
            }
          }
        }
      }
    }
    assert.ok(walks > 10000, `only ${walks} walks`);
    assert.deepEqual([...new Set(bad)], []);
  });
});
