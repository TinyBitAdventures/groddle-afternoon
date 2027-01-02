/**
 * Glitch's Firefly Jar (#930, Austin's call 2026-12-03): opened from the pack, the whistle draws the
 * Fireflies near it in over time. Pure rules: no DOM, no Pixi, no engine (tests/firefly-jar-930.test.js).
 * features/resource-nodes-feature.js runs a whistle on the street with these.
 *
 * Source: glitch-GameServerJS items/firefly_jar.js (CC0).
 *   verbs.open 129-236, in the pack and the jar's default verb: needs the Firefly Whistling badge,
 *   not open already, a jar in the pack (null on a street), more than 20 energy and a Firefly within
 *   500 px. Opening costs 5 energy, plays one of FIREFLY_WHISTLE_1/2/3, lets every Firefly in the
 *   jar out (removeFirefly 444-470, one each 0.3 s: each a new npc_firefly at the player that
 *   escapes to the nearest spawner, npc_firefly.js escaping_onEnter 261-288; "N Fireflies
 *   escaped!"), draws every wandering Firefly within 500 px to it (npc_firefly.js attractTo 248-259)
 *   and ticks a second later.
 *   onAttract 362-415, once a second: at 10 energy or less it stops; with 7 in the jar it is full
 *   (the firefly_jar:full badge counter and a 25 iMG cultivation reward) and stops; it draws in the
 *   wandering Fireflies within 500 px; from the second tick each costs 5 energy; at 12 ticks it stops;
 *   with no Firefly within 500 px it stops.
 *   addFirefly 237-262: one arriving goes in while the jar is open and holds fewer than 7
 *   (firefly_jar:fireflies_caught); else it escapes again (npc_firefly.js 204-212).
 *   endAttract 281-304: the whistle stops, the jar closes a second later (onClose), and
 *   "Whew! Whistlin' is hard work. You lose <ticks x 5> energy." (the source's count, as it wrote it).
 */

import { FIREFLY_JAR_MAX, FIREFLY_WHISTLE_ACHIEVEMENT } from './resource-nodes.js?v=78de46a7';

export { FIREFLY_JAR_MAX, FIREFLY_WHISTLE_ACHIEVEMENT };

/** firefly_jar.js numbers. */
export const JAR_RULES = Object.freeze({
  radius: 500, // findCloseStack('npc_firefly', 500)
  needEnergy: 20, // open: refused at energy <= 20
  openEnergy: 5, // metabolics_lose_energy(5) on open
  tickEnergy: 5, // from the 2nd tick
  stopEnergy: 10, // onAttract: energy <= 10 ends it
  tickMs: 1000, // apiSetTimer('onAttract', 1000)
  maxTicks: 12,
  releaseStepMs: 300, // events_add removeFirefly, i * 0.3 s
  closeMs: 1000, // onClose after endAttract
  fullImg: 25, // cultivation_add_img_rewards(pc, 25.0)
});

export const WHISTLE_SOUNDS = Object.freeze(['FIREFLY_WHISTLE_1', 'FIREFLY_WHISTLE_2', 'FIREFLY_WHISTLE_3']);

/** The source's lines. */
export const JAR_LINES = Object.freeze({
  badge: 'You need the Firefly Whisperer achievement.',
  open: 'It is already open.',
  energy: "You don't have enough energy to do that.",
  none: 'There are no Fireflies nearby.',
});

function whole(v, min = 0, max = Infinity) {
  const n = Math.floor(Number(v) || 0);
  return Math.max(min, Math.min(max, n));
}

/**
 * verbs.open conditions. ctx: { achievements, capturing (a whistle running), energy, near (Fireflies
 * within 500 px, any state) }. { state: 'enabled' } or { state: 'disabled', reason }.
 */
export function jarOpenConditions(ctx = {}) {
  const badges = Array.isArray(ctx.achievements) ? ctx.achievements : [];
  if (!ctx.skipBadge && !badges.includes(FIREFLY_WHISTLE_ACHIEVEMENT)) return { state: 'disabled', reason: JAR_LINES.badge };
  if (ctx.capturing) return { state: 'disabled', reason: JAR_LINES.open };
  if ((Number(ctx.energy) || 0) <= JAR_RULES.needEnergy) return { state: 'disabled', reason: JAR_LINES.energy };
  if (!(Number(ctx.near) > 0)) return { state: 'disabled', reason: JAR_LINES.none };
  return { state: 'enabled' };
}

function plural(n) {
  return `${n} ${n === 1 ? 'Firefly' : 'Fireflies'}`;
}

/**
 * Open a jar holding `flies`. The handler's effects, in order: the whistle sound, the escapes (each
 * `releaseAt` ms from now), 5 energy, then the first draw (the caller's) and a tick in a second.
 * Returns the whistle's state ({ flies, ticks, capturing, ... }) and what to do now.
 */
export function openJar(flies, { rng = Math.random } = {}) {
  const inside = whole(flies, 0, FIREFLY_JAR_MAX);
  const session = {
    flies: inside,
    ticks: 0,
    capturing: true,
    state: 'opening',
    caught: 0,
    escapes: inside,
    ended: '',
  };
  const msgs = ['You opened a Firefly Jar.'];
  if (inside > 0) msgs.push(`${plural(inside)} escaped!`);
  return {
    session,
    sound: WHISTLE_SOUNDS[Math.min(WHISTLE_SOUNDS.length - 1, Math.floor(rng() * WHISTLE_SOUNDS.length))],
    energy: JAR_RULES.openEnergy,
    releaseAt: Array.from({ length: inside }, (_, i) => i * JAR_RULES.releaseStepMs),
    msgs,
  };
}

/** removeFirefly: one Firefly leaves the jar (while it is open). True when one did. */
export function jarRelease(session) {
  if (!session?.capturing || session.flies <= 0) return false;
  session.flies -= 1;
  session.escapes = Math.max(0, session.escapes - 1);
  return true;
}

/** addFirefly: one that reached the jar goes in. False: it escapes again (closed, or seven inside). */
export function jarAdd(session) {
  if (!session?.capturing || session.flies >= FIREFLY_JAR_MAX) return false;
  session.flies += 1;
  session.caught += 1;
  return true;
}

/**
 * onAttract, once a second. ctx: { energy (now), near (Fireflies within 500 px after this tick's
 * draw, any state) }. Returns { draw (draw the wandering ones in now), energy (to lose), full (the
 * jar filled: pay the reward), end ('' or why it stopped) } and moves the session on.
 */
export function jarTick(session, ctx = {}) {
  const out = { draw: false, energy: 0, full: false, end: '' };
  if (!session?.capturing) return out;
  if (session.ticks === 0) session.state = 'open';
  const stop = (why) => {
    out.end = why;
    session.ended = why;
    return out;
  };
  if ((Number(ctx.energy) || 0) <= JAR_RULES.stopEnergy) return stop('energy');
  if (session.flies >= FIREFLY_JAR_MAX) {
    out.full = true;
    return stop('full');
  }
  out.draw = true;
  session.ticks += 1;
  if (session.ticks >= 2) out.energy = JAR_RULES.tickEnergy;
  if (session.ticks >= JAR_RULES.maxTicks) return stop('time');
  if (!(Number(ctx.near) > 0)) return stop('none');
  return out;
}

/** endAttract: the jar closes. Returns the activity line (reports the opening 5 energy even on < 1 s fills). */
export function jarEnd(session) {
  if (!session) return '';
  session.capturing = false;
  session.state = 'closing';
  const energy = Math.max(1, Number(session.ticks) || 0) * JAR_RULES.tickEnergy;
  return energy ? `Whew! Whistlin' is hard work. You lose ${energy} energy.` : '';
}

/**
 * Where an escaping Firefly flies (npc_firefly.js escaping_onEnter 261-288): the nearest spawner
 * (`spawners`: [{ x, y }] where the street's own Fireflies wander), else a point within 100 px
 * either side of it and 200 px up.
 */
export function escapeTarget(from, spawners = [], rng = Math.random) {
  let best = null;
  let bestD = Infinity;
  for (const s of Array.isArray(spawners) ? spawners : []) {
    if (!Number.isFinite(s?.x) || !Number.isFinite(s?.y)) continue;
    const d = Math.hypot(s.x - from.x, s.y - from.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  if (best) return { x: best.x, y: best.y };
  return { x: Math.round(from.x - 100 + rng() * 200), y: from.y - 200 };
}

/**
 * Fireflies let out on a street live there (Austin 2026-12-03: so players can move them between
 * swampy streets). The source deleted half of them, one by one, whenever a player came onto a
 * street holding 50 or more (npc_firefly.js wandering_onMsg player_enter 440-443). `released`: the
 * street's let-out ones; `others`: its own. Returns the ones that stay.
 */
export function thinReleased(released, others = 0, rng = Math.random) {
  const list = Array.isArray(released) ? released.slice() : [];
  if (list.length + Math.max(0, Number(others) || 0) < 50) return list;
  return list.filter(() => rng() >= 0.5);
}
