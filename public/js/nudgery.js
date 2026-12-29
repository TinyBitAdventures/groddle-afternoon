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
 * arranging places that aren't yours comes with Nudgery III, Steward (nudgery_3, below): that is
 * Tiny Speck's unreleased rank in what it does (can_nudge_others), numbered III here because Fine
 * Touch already holds the id nudgery_2.
 *
 * The rank's numbers are the plan's: about 2 h at the late game's 10 points a second (72,000
 * points, two and a half times Nudgery I), level 12, after Nudgery I, Growing like Nudgery I, Mab
 * primary like Nudgery I. Its words are ours.
 *
 * What it teaches (js/home-arrange.js, features/homes-feature.js): in Decorate and Cultivate, the
 * placement grid, alignment guides, arrow-key and nudge-pad nudging and swapping two pieces. Undo,
 * redo and the position readout are free for everyone. Where things may go never changes.
 */

import { ROOM_KINDS } from './home-kinds.js?v=c82a73fb';
import { homeRoomOfKey, readRoomStreet } from './home-rooms.js?v=6bb87bd6';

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
 * Add Nudgery II and III to a mined skill catalog (after the GSJS rows); each rank lists the next after it.
 * A row already present is kept.
 * @param {Record<string, object>} catalog
 */
export function withNudgery(catalog) {
  if (!catalog || typeof catalog !== 'object') return catalog;
  for (const def of [NUDGERY_2_SKILL, NUDGERY_3_SKILL]) {
    if (catalog[def.classTsid]) continue;
    catalog[def.classTsid] = { ...def, reqSkills: [...def.reqSkills], reqAchievements: [...def.reqAchievements], reqQuests: [], reqUpgrades: [], postSkills: [], giants: { mab: { primary: 1 } }, icons: {} };
  }
  for (const [from, to] of [[NUDGERY_1, NUDGERY_2], [NUDGERY_2, NUDGERY_3]]) {
    const row = catalog[from];
    if (row && Array.isArray(row.postSkills) && !row.postSkills.includes(to)) row.postSkills = [...row.postSkills, to];
  }
  return catalog;
}

/** Whether the learned list holds Nudgery II (the grid, guides, nudging and swapping). */
export function hasFineTouch(learned) {
  if (learned instanceof Set) return learned.has(NUDGERY_2);
  return Array.isArray(learned) && learned.includes(NUDGERY_2);
}

/** The short line the greyed tools say without the skill. */
export const FINE_TOUCH_TEACHES = 'Nudgery II teaches the grid, guides, nudging and swapping.';

/*
 * Nudgery III, "Steward": Groddle's own too (Austin 2026-12-12: simplified Nudgery plan; inventions
 * entry nudgery-3-steward). What it does is the rank Tiny Speck's code checked and never shipped
 * (locations/inc_cultivation.js 108-109 can_nudge_others: pc.skills_has('nudgery_2')): arranging
 * places that aren't yours, with permission. Its other tools are ours: moving several pieces at
 * once, aligning and spacing them evenly, tilting small decorations and saved room layouts
 * (js/home-arrange.js, features/homes-feature.js).
 *
 * The rank's numbers are the plan's: about 5 h at 10 points a second (180,000 points), level 20,
 * after Nudgery II and the Steward's Qualification, a badge the Bureaucrocs issue in a Bureaucratic
 * Hall (js/stewards-qualification.js; Dr Flavius's idea). Growing, Mab primary, as the family.
 */

/** Nudgery III, Steward: ours. */
export const NUDGERY_3 = 'nudgery_3';
export const STEWARD_NAME = 'Steward';
export const STEWARD_POINTS = 180000;
export const STEWARD_LEVEL = 20;
/** The badge the Steward's Qualification gives (js/stewards-qualification.js): the skill asks for it. */
export const STEWARD_BADGE = 'stewards_qualification';
export const STEWARD_LEARNED = 'Your friends trust you with their sofas. Do not let them down.';
export const STEWARD_DESCRIPTION = 'Steward. When other people trust you with their rooms, learn Nudgery III. You may arrange your group hall\'s rooms as a member, even when the group does not let you decorate. In Decorate you can pick several pieces at once (Shift-click, or drag a box on empty floor) and move them together, line them up or space them evenly with one click, tilt small decorations a few degrees, and keep up to three layouts of a room to switch between. At your own home (your home street, house floors, apartment, treehouse, and Tower floors), you can also place up to 40 items in mid-air.';
export const STEWARD_RULING = 'Austin 2026-12-12: simplified Nudgery plan';

export const NUDGERY_3_SKILL = Object.freeze({
  classTsid: NUDGERY_3,
  id: null,
  name: 'Nudgery',
  level: 3,
  description: STEWARD_DESCRIPTION,
  learned: STEWARD_LEARNED,
  pointCost: STEWARD_POINTS,
  categoryId: 17,
  requiresLevel: STEWARD_LEVEL,
  questId: null,
  reqSkills: Object.freeze([NUDGERY_2]),
  reqAchievements: Object.freeze([STEWARD_BADGE]),
  reqQuests: Object.freeze([]),
  reqUpgrades: Object.freeze([]),
  postSkills: Object.freeze([]),
  giants: Object.freeze({ mab: Object.freeze({ primary: 1 }) }),
  icons: Object.freeze({}),
  groddle: true,
  subtitle: STEWARD_NAME,
  remake: 'nudgery-3-steward',
});

/** Whether the learned list holds Nudgery III (several pieces, align and space, tilt, layouts, others' places). */
export function hasSteward(learned) {
  if (learned instanceof Set) return learned.has(NUDGERY_3);
  return Array.isArray(learned) && learned.includes(NUDGERY_3);
}

/** The short line the greyed Steward tools say without the skill. */
export const STEWARD_TEACHES = 'Nudgery III teaches moving several pieces, lining up, spacing, tilting and saved layouts.';

/*
 * I357 (Austin Option B + Note): mid-air item placement added to Nudgery III (nudgery_3, Steward),
 * restricted to owned home streets and interiors only with strict anti-abuse guardrails.
 */

/** Maximum floating non-physics-exempt stacks allowed per owned home room or street. */
export const NUDGERY_FLOAT_MAX_PER_ROOM = 40;

/** Allowed owned-home room names for Nudgery III mid-air placement. */
export const NUDGERY_FLOAT_ROOMS = Object.freeze(['street', 'interior', 'house', 'tower', ...ROOM_KINDS]);

/** Player-facing labels and refusal messages for Nudgery III mid-air placement (zero em-dashes). */
export const NUDGERY_FLOAT_TEXT = Object.freeze({
  verb: 'Float here',
  tip: 'Place this item in mid-air at your position (Nudgery III, owned homes only)',
  needsSkill: 'You need Nudgery III (Steward) to place items in mid-air.',
  needsHome: 'Mid-air placement only works in your own home street or rooms.',
  capReached: `You can float up to ${NUDGERY_FLOAT_MAX_PER_ROOM} items in one home room or street.`,
  bounds: 'You can only float items inside walkable room bounds and within reach.',
});

const OWNED_HOME_FLOAT_STREET_RE = /^(?:HOME_[1-9][0-9]{0,17}|HOUSE_[1-9][0-9]{0,17}(?:[_-][12])?|TOWER_[1-9][0-9]{0,17}_[0-9]|RH_HOME_EXT|RH_HOME_INT|RH_HOME_FLOOR_[12]|RH_HOME_TOWER_[0-9])$/;

/**
 * Pure check for whether `street` is an owned home street or room id eligible for Nudgery III
 * mid-air placement (HOME_<id>, HOUSE_<id>, HOUSE_<id>_1/2 or -1/-2, TOWER_<id>_<f>, APT_<id>,
 * TREE_<id>, MODEL_<id>_<n>, and the client's own RH_HOME_* scene/drop keys). Rejects public streets, Group Halls,
 * visited homes (MPH_*), party spaces, and quest rooms.
 */
export function isOwnedHomeFloatStreet(street) {
  const s = String(street || '').trim();
  return OWNED_HOME_FLOAT_STREET_RE.test(s) || readRoomStreet(s) !== null || (homeRoomOfKey(s) !== null && !/_0\d?$/.test(s));
}

/**
 * Pure gate for I357 Nudgery III mid-air item placement: requires Nudgery III (`nudgery_3`),
 * `isOwnHome === true`, and (when supplied) a valid owned home `street` and `room`.
 */
export function canFloatDrop({ skills, isOwnHome = false, street = '', room = '' } = {}) {
  if (!hasSteward(skills)) return false;
  if (isOwnHome !== true) return false;
  const r = String(room || '').trim();
  if (r && !NUDGERY_FLOAT_ROOMS.includes(r)) return false;
  const s = String(street || '').trim();
  if (s && !isOwnedHomeFloatStreet(s)) return false;
  return true;
}

/**
 * Pure counter for non-physics-exempt stacks floated via Nudgery III in a home room or street.
 * Items whose class already has obey_physics false (`isPhysicsExempt(classTsid)`) do not count
 * against NUDGERY_FLOAT_MAX_PER_ROOM.
 */
export function countFloatedStacks(stacks, isPhysicsExempt = () => false) {
  let count = 0;
  for (const s of Array.isArray(stacks) ? stacks : []) {
    if (!s || s.float !== true) continue;
    if (typeof isPhysicsExempt === 'function' && isPhysicsExempt(s.classTsid ?? s.c)) continue;
    count += 1;
  }
  return count;
}
