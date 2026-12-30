/**
 * /dance (I1332, Austin 2026-12-30: "Feel free to design something"; the remake's own: Glitch had no dance
 * command). Your Glitch does the party guests' dance (features/birthday-party-feature.js): the quick step on
 * the spot, a small hop, a bigger one now and then, turning about as it goes.
 *
 * It is held as a sit on the ground is (features/seats-feature.js, game.js seat): a walk, a jump, a sit, an
 * emote, a verb, a menu or a trip ends it, and it gives nothing. The street sees it as it sees a sit: the
 * `seat` message and the moves' anim word say 'dance', and each game draws the hop itself, so a dancer
 * sends no more than a sitter. A game from before this draws a dancer standing.
 *
 * With reduced motion every dancer stands still on that screen.
 */
export const DANCE_POSE = 'dance';

export const DANCE_TEXT = Object.freeze({
  tip: 'Walk or jump to stop dancing.',
  inAir: "You can't dance in mid-air.",
  water: "You can't dance in the water.",
});

const HOP_LOW = 4;
const HOP_HIGH = 12;

/** PURE: the dance `t` seconds in: { hop: px off the ground, flip: 1 as you faced or -1 turned about }. */
export function danceStep(t) {
  const high = Math.floor(t / 2.4) % 3 === 0;
  return {
    hop: Math.max(0, Math.sin(t * 4.2)) * (high ? HOP_HIGH : HOP_LOW),
    flip: Math.floor(t / 0.9) % 2 === 0 ? 1 : -1,
  };
}

const motion = (() => {
  try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') || null; } catch { return null; }
})();

/** True when this screen asked for less motion: dancers stand still. */
export const danceStill = () => Boolean(motion?.matches);

/** PURE: a place on the ground to dance on, as js/sit-lie.js groundSeat gives a sit's: { x, y } the feet. */
export function danceSeat(at) {
  return { ...at, pose: DANCE_POSE };
}
