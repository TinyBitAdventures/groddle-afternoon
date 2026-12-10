/**
 * #1163 sweep harness: a scene's floor lines and walls stepped with the game's own frame (js/avatar-step.js
 * stepAvatar and steerBody, the options game.js physics() passes), a key held left, right or none, three
 * floor jumps chained on the frame each lands (the third a triple jump at `mult`, rising at up to twice
 * vy_max as AvatarPhysicsHandler.as), so a test can ask where every run ended: on a floor line, or below every
 * floor in a pocket of the scene nobody should reach (the treehouse yard's gutter under the room).
 *
 * A scene: { platforms (screen floor lines: { x1, y1, x2, y2, pc_perm }), barriers (street-form walls:
 * { id, x, y, h }), bounds: the street's { l, t, r, b } (walls go to screen by l and t, street-model.js
 * worldToScreen; a home's are { l: 0, t: 0 }, so screen is world), worldL: how far left the scene reaches
 * (game.js sceneWorldLeft: a treehouse yard's or an apartment's open air; default bounds.l), worldT: its top }.
 * Not a test file (no .test.js): tests/treehouse-gutter-1163.test.js uses it; any invented scene can.
 */
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, steerBody, stepAvatar } from '../public/js/avatar-step.js?v=c5731e93';
import { barriersScreen } from '../public/js/street-model.js?v=b305b14d';

/** The most a skilled player brings: Jumper III (imagination jump_3, vy_jump 1.05) and Big 'Un Triple Jump. */
export const MAX_SKILL_BUFF = Object.freeze({ ...NORMAL_BUFF, jump: 1.05 });
/** Triple jump multipliers a player can roll (js/movement.js rawTripleJumpMultiplier: 1.2 .. 1.8 with Big 'Un). */
export const TRIPLE_MULTS = Object.freeze(Array.from({ length: 41 }, (_, i) => Math.round((1 + i * 0.02) * 100) / 100));

/** A floor line's y at x, or null when x is off its span. */
export function lineYAt(p, x) {
  const lo = Math.min(p.x1, p.x2);
  const hi = Math.max(p.x1, p.x2);
  if (x < lo || x > hi) return null;
  if (p.x2 === p.x1) return Math.min(p.y1, p.y2);
  return p.y1 + ((x - p.x1) * (p.y2 - p.y1)) / (p.x2 - p.x1);
}

/** x strictly inside a line's span (not at its ends). */
const within = (p, x) => x > Math.min(p.x1, p.x2) && x < Math.max(p.x1, p.x2);

/** Feet at (x, y) with no floor line at or under them (slack px over the feet allowed): a pocket under every floor. */
export function belowEveryFloor(platforms, x, y, slack = 2) {
  return !platforms.some((p) => {
    const ly = lineYAt(p, x);
    return ly != null && ly >= y - slack;
  });
}

/** The step options for a scene (game.js physics()). */
function stepOptions(scene, buff, body) {
  const street = { bounds: scene.bounds, barriers: scene.barriers };
  return {
    dt: 1,
    buff,
    platforms: scene.platforms,
    barriers: scene.barriersScreen || (scene.barriersScreen = barriersScreen(street)),
    worldW: scene.bounds.r - scene.bounds.l,
    worldL: scene.worldL ?? 0,
    worldT: scene.worldT ?? 0,
    worldH: scene.bounds.b - scene.bounds.t,
    ground: (x, y) => avatarGround(scene.platforms, x, y, body.vy, { street, fallback: 0 }),
  };
}

/**
 * One run: feet at `start` on a floor, `dir` held (-1, 0, 1) the whole way, three chained floor jumps (the
 * third at `mult`), then `frames` in all. Returns where the feet ended, the highest they went and the ids
 * of the floor lines the feet went up through from below (`upThrough`: a one-way floor let them pass).
 * `stopOnLand` (I367): end on the frame the feet land after the last jump (where that jump came down), not
 * after walking on with the key held.
 */
export function jumpChain(scene, { start, dir = 1, buff = MAX_SKILL_BUFF, mult = 1.8, frames = 480, jumps = 3, stopOnLand = false }) {
  const b = { x: start.x, y: start.y, vx: 0, vy: 0, onGround: true };
  let n = 0;
  let minY = b.y;
  const upThrough = new Set();
  for (let f = 0; f < frames; f += 1) {
    steerBody(b, dir, buff, 1);
    if (b.onGround && n < jumps) {
      n += 1;
      const triple = n === 3;
      b.vy = JUMP_SPEED * buff.jump * (triple ? mult : 1);
      b.tripleJumping = triple;
      b.onGround = false;
    }
    const px = b.x;
    const py = b.y;
    stepAvatar(b, stepOptions(scene, buff, b));
    minY = Math.min(minY, b.y);
    // Feet that went up through a floor line this frame (under it before, over it after, at both x; its
    // ends are the lines it joins, so a rise through a joined line's end is that line's).
    for (const p of scene.platforms) {
      if (!within(p, px) || !within(p, b.x)) continue;
      const before = lineYAt(p, px);
      const after = lineYAt(p, b.x);
      if (before != null && after != null && py > before + 1 && b.y < after - 1) upThrough.add(p.id);
    }
    if (stopOnLand && n >= jumps && b.onGround) break;
  }
  return { start, dir, mult, end: { x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, onGround: b.onGround === true }, minY: Math.round(minY), upThrough: [...upThrough] };
}

/** Every start x every key x every multiplier: the runs (each jumpChain's result). */
export function sweepJumps(scene, { starts, dirs = [-1, 0, 1], mults = TRIPLE_MULTS, buff = MAX_SKILL_BUFF, frames = 480 }) {
  const runs = [];
  for (const start of starts) for (const dir of dirs) for (const mult of mults) runs.push(jumpChain(scene, { start, dir, buff, mult, frames }));
  return runs;
}

/** The runs whose feet ended under every floor line (with where they ended, for the failure message). */
export function strandedRuns(scene, runs) {
  return runs.filter((r) => belowEveryFloor(scene.platforms, r.end.x, r.end.y));
}

/** Walk `dir` along a floor from `start` for `frames`: where the feet are (a wall stops them; a floor carries them). */
export function walk(scene, { start, dir = 1, buff = MAX_SKILL_BUFF, frames = 120 }) {
  const b = { x: start.x, y: start.y, vx: 0, vy: 0, onGround: true };
  for (let f = 0; f < frames; f += 1) {
    steerBody(b, dir, buff, 1);
    stepAvatar(b, stepOptions(scene, buff, b));
  }
  return { x: Math.round(b.x), y: Math.round(b.y), onGround: b.onGround === true };
}
