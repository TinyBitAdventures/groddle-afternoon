/**
 * I936 (Austin 2026-12-29, a player's idea; ours): Bacon Saver, a badge for feeding 17 starving street Piggies.
 * Glitch had badges for petting, nibbling and raising Piggies and none for feeding a hungry one: npc_piggy.js 704
 * counts animals_fed on every feed, and no achievements/*.js reads it. One badge at 17, no ladder.
 *
 * What counts:
 * - The Piggy was starving when the food reached it: hunger 9 or 10 of 10 (js/animal-mood.js PIGGY_HUNGER.feedWarning),
 *   when its label says "Starving" or "About to croak". A street Piggy gets there 32 hours after it last ate, and never
 *   dies of it (PIGGY_STARVATION_DEATH).
 * - The food filled it (base cost 5 or more, npc_piggy.js feed 671-674). A snack leaves it starving, and counts nothing.
 * - It is one of the street's own Piggies. One you own, raised or released is not, so nobody can starve their own for it.
 * - Online the realtime server says so, never this page: its answer to the feed carries the Piggy as it was and as it is
 *   (obj_ok "before" and "obj", groddle-afternoon-server objects_pigs.go askFeed). Of two people who feed one Piggy at
 *   once only the first finds it starving there, and an answer is taken once (js/features/street-objects-feature.js
 *   landAnswer), so no feed counts twice or for two people.
 */
import { PIGGY_HUNGER } from './animal-mood.js?v=c8cc8797';
import { streetPigIndex } from './street-objects.js?v=d018455d';

export const BACON_SAVER = 'bacon_saver';
/** Austin 2026-12-29: one badge at 17. */
export const BACON_SAVER_COUNT = 17;
export const STARVING_FED = 'npc_piggy:starving_fed';

/** The badge (achievements.json's shape, added by tools/achievement-overrides.mjs DESIGNED_ACHIEVEMENTS). */
export const BACON_SAVER_BADGES = Object.freeze({
  [BACON_SAVER]: Object.freeze({
    classTsid: BACON_SAVER,
    name: 'Bacon Saver',
    desc: `Fed ${BACON_SAVER_COUNT} street Piggies that were starving`,
    statusText: "Seventeen Piggies were about to croak, and seventeen times you turned up with lunch. That's a great deal of bacon saved, all of it still attached to its owners. With grateful oinks, they present you with this Bacon Saver badge.",
    category: 'animals',
    url: 'bacon-saver',
    isSecret: false,
    conditions: Object.freeze([
      Object.freeze({ id: '936', type: 'counter', group: 'npc_piggy', name: 'starving_fed', num: BACON_SAVER_COUNT, desc: 'starving_fed' }),
    ]),
    // Between Piggy Nibbler's 17 (75 xp, 10 favor) and Bacon Biter's 41 (200, 25): Swine Snuggler's pay.
    rewards: Object.freeze({ xp: 150, favor: Object.freeze({ giant: 'humbaba', points: 20 }) }),
    icons: Object.freeze({}),
  }),
});

/** Whether a Piggy this hungry is starving (its label's words: js/animal-mood.js piggyMoodLabel). */
export function isStarving(hunger) {
  return Number(hunger) > PIGGY_HUNGER.feedWarning;
}

/** Whether a feed took a Piggy from starving to full. */
export function fedFromStarving(before, after) {
  return isStarving(before?.hunger) && Number(after?.hunger) === PIGGY_HUNGER.start;
}

/**
 * Whether a feed that filled a starving Piggy (`starvingFed`, content.js runVerb) counts for the badge: a Piggy of the
 * street's own, and online only on the realtime server's word (`grant`, the verb's go-ahead).
 */
export function starvingFeedCounts({ starvingFed = false, target = null, streetTsid = '', online = false, grant = null } = {}) {
  if (starvingFed !== true || streetPigIndex(target, streetTsid) < 0) return false;
  return !online || grant?.starvingFed === true;
}
