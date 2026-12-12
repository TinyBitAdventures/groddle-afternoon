/**
 * Nudgery II, "Fine Touch": Groddle's own skill (Austin 2026-12-12: simplified Nudgery plan;
 * inventions entry nudgery-2-fine-touch). It is not Tiny Speck's: Glitch shipped one Nudgery
 * (inc_data_skills.js 2667-2701 skills_get_nudgery_1: 28,800 points, level 8, after Soil
 * Appreciation III and Eyeballery, Mab primary), and the remake keeps that one as it was
 * (js/home-cultivation.js NUDGE_SKILL).
 *
 * What survives of a second rank: locations/inc_cultivation.js 108-109 cultivation_start sends
 * can_nudge_others: pc.skills_has('nudgery_2'), a check for a rank Tiny Speck never defined
 * (no skills_get_nudgery_2; the coverage inventory lists it as retired). That unreleased rank was
 * about other players' cultivations; ours takes the id because it is the second rank of the same
 * family (its card art, its title "Nudgery II" and its place after Nudgery I all follow the id), and
 * arranging places that aren't yours comes with Nudgery III, Steward (a later lane, nudgery_3).
 *
 * The rank's numbers are the plan's: about 2 h at the late game's 10 points a second (72,000
 * points, two and a half times Nudgery I), level 12, after Nudgery I, Growing like Nudgery I, Mab
 * primary like Nudgery I. Its words are ours.
 *
 * What it teaches (js/home-arrange.js, features/homes-feature.js): in Decorate and Cultivate, the
 * placement grid, alignment guides, arrow-key and nudge-pad nudging and swapping two pieces. Undo,
 * redo and the position readout are free for everyone. Where things may go never changes.
 */

/** Nudgery I: Glitch's own (home-cultivation.js NUDGE_SKILL). */
export const NUDGERY_1 = 'nudgery_1';
/** Nudgery II, Fine Touch: ours. */
export const NUDGERY_2 = 'nudgery_2';
export const FINE_TOUCH_NAME = 'Fine Touch';
export const FINE_TOUCH_POINTS = 72000;
export const FINE_TOUCH_LEVEL = 12;
export const FINE_TOUCH_LEARNED = 'You can see them now: the quiet lines that hold a room together.';
export const FINE_TOUCH_DESCRIPTION = 'Fine Touch. When a room is nearly right, learn Nudgery II. In Decorate and Cultivate it gives you a placement grid, guides that show when a piece lines up with another, arrow keys (or a nudge pad) to move the selected piece a little at a time, and swapping two pieces by dropping one onto the other. Where things may go stays the same.';
/** Ruling recorded with the skill (tools/inventions/inventions.json). */
export const FINE_TOUCH_RULING = 'Austin 2026-12-12: simplified Nudgery plan';

/** The catalog row, in the shape of assets/content/skills.json (as better-learning.js's). */
export const NUDGERY_2_SKILL = Object.freeze({
  classTsid: NUDGERY_2,
  id: null,
  name: 'Nudgery',
  level: 2,
  description: FINE_TOUCH_DESCRIPTION,
  learned: FINE_TOUCH_LEARNED,
  pointCost: FINE_TOUCH_POINTS,
  categoryId: 17,
  requiresLevel: FINE_TOUCH_LEVEL,
  questId: null,
  reqSkills: Object.freeze([NUDGERY_1]),
  reqAchievements: Object.freeze([]),
  reqQuests: Object.freeze([]),
  reqUpgrades: Object.freeze([]),
  postSkills: Object.freeze([]),
  giants: Object.freeze({ mab: Object.freeze({ primary: 1 }) }),
  icons: Object.freeze({}),
  /** Groddle's own skill: Tiny Speck never made it (the Encyclopedia page says so). */
  groddle: true,
  subtitle: FINE_TOUCH_NAME,
  remake: 'nudgery-2-fine-touch',
});

/**
 * Add Nudgery II to a mined skill catalog (after the GSJS rows); Nudgery I lists it after it.
 * A row already present is kept.
 * @param {Record<string, object>} catalog
 */
export function withNudgery(catalog) {
  if (!catalog || typeof catalog !== 'object') return catalog;
  if (!catalog[NUDGERY_2]) {
    const def = NUDGERY_2_SKILL;
    catalog[NUDGERY_2] = { ...def, reqSkills: [...def.reqSkills], reqAchievements: [], reqQuests: [], reqUpgrades: [], postSkills: [], giants: { mab: { primary: 1 } }, icons: {} };
  }
  const one = catalog[NUDGERY_1];
  if (one && Array.isArray(one.postSkills) && !one.postSkills.includes(NUDGERY_2)) one.postSkills = [...one.postSkills, NUDGERY_2];
  return catalog;
}

/** Whether the learned list holds Nudgery II (the grid, guides, nudging and swapping). */
export function hasFineTouch(learned) {
  if (learned instanceof Set) return learned.has(NUDGERY_2);
  return Array.isArray(learned) && learned.includes(NUDGERY_2);
}

/** The short line the greyed tools say without the skill. */
export const FINE_TOUCH_TEACHES = 'Nudgery II teaches the grid, guides, nudging and swapping.';
