/**
 * I1408: a Chicken that has finished an egg walks to you and hands the baby over (npc_chicken.js
 * onIncubationComplete 1049-1069: within 100 px it gives at once, else apiFindPath to the player;
 * onIncubationPathing 1075-1112: "I have something for <name>"). Ours: the baby is in the pack from the
 * hatch, so the walk is only a show; it ends after a few seconds when it can't reach you; the Chicken
 * hurries; and after it has given it goes back to its own spot, as every animal here does.
 */
import { INCUBATION } from './animal-husbandry.js?v=a8a0e91e';

export const HAND_OVER = Object.freeze({
  /** It stops this far short, outside its own touch (js/chicken-scare.js CHICKEN_TOUCH), so it isn't scared by you. */
  stopPx: 75,
  /** px/s. Its own walk is 30 to 45; at that pace a street's width would take most of a minute. */
  speed: 110,
  maxMs: 6000,
  /** How long it stands beside you once it has given. */
  standMs: 2000,
  /** onIncubationPathing's sendBubble(.., 10*1000). */
  lineMs: 10000,
});

export const handOverLine = (name) => `I have something for ${name}`;

const nearBy = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= INCUBATION.giveRadius;

/** Whether it must walk to give (npc_chicken.js 1056: distanceFromPlayer <= 100 gives at once). */
export function mustWalk(chicken, player) {
  return Boolean(chicken && player) && !nearBy(chicken, player);
}

export function startHandOver({ x, y }) {
  return { x, y, startX: x, phase: 'to', ms: 0, dir: 1, moving: false };
}

/**
 * One frame. `floorAt(x, y)` is the floor it can walk onto from there, null where it ends; `lo` and `hi`
 * the walls that stop animals. Returns 'give' once (it is beside you, or can get no nearer), 'done' at the
 * end, else ''.
 */
export function stepHandOver(walk, player, dtMs, { floorAt, lo = -Infinity, hi = Infinity } = {}) {
  const dt = Math.min(100, Math.max(0, Number(dtMs) || 0));
  walk.ms += dt;
  walk.moving = false;
  const toward = (x) => {
    const dx = x - walk.x;
    const nx = walk.x + Math.sign(dx) * Math.min(Math.abs(dx), (HAND_OVER.speed * dt) / 1000);
    const y = nx < lo || nx > hi ? null : floorAt(nx, walk.y);
    if (!Number.isFinite(y)) return false;
    if (dx) walk.dir = Math.sign(dx);
    walk.moving = nx !== walk.x;
    walk.x = nx;
    walk.y = y;
    return true;
  };
  const enter = (phase, event) => {
    walk.phase = phase;
    walk.ms = 0;
    return event;
  };
  if (walk.phase === 'to') {
    const dx = player.x - walk.x;
    if (dx) walk.dir = Math.sign(dx);
    if (Math.abs(dx) <= HAND_OVER.stopPx || walk.ms >= HAND_OVER.maxMs) return enter('stand', 'give');
    return toward(player.x) ? '' : enter('stand', 'give');
  }
  if (walk.phase === 'stand') return walk.ms >= HAND_OVER.standMs ? enter('back', '') : '';
  // Back to its spot: the floor it came by, so it gets there; a floor changed meanwhile ends it where it is.
  if (walk.x === walk.startX || walk.ms >= HAND_OVER.maxMs * 2 || !toward(walk.startX)) return 'done';
  return '';
}
