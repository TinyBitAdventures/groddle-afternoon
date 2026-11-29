/**
 * The jump every community map and builder draft is played and checked with (Austin 2026-11-29):
 * the classic plain jump, 142.5 px at normal physics (js/avatar-step.js jumpApex(1)), the jump every
 * source player had once out of the tutorial (High Jumper II). Whoever plays (a fresh practice
 * character, or a visit as an online character, js/map-visit.js), with or without High Jumper
 * cards, the jump on a ?mapdraft=, ?map= or ?draft= play is this one, so a map its maker can climb
 * is climbable by everyone, and the validator (js/builder/validate.js, reach-graph.js) judges
 * ledges by the same number.
 *
 * - PLAY_JUMP: the multiplier on the normal jump, read by the validator's reach model and by the
 *   game (features/imagination-feature.js physics, while playJumpFixed()).
 * - setPlayJump(): js/builder/draft-play.js turns it on when a draft or map loads. One module under
 *   one URL (the key builder gives it one key), so the feature sees what draft-play set.
 */

/** The fixed jump's multiplier on the normal jump (1 = 142.5 px at normal physics). */
export const PLAY_JUMP = 1;

let fixed = false;

/** A draft or map play is on (true) or not. */
export function setPlayJump(on) {
  fixed = on === true;
  return fixed;
}

/** Whether this page plays a draft or map, so the jump is PLAY_JUMP whatever the cards say. */
export function playJumpFixed() {
  return fixed;
}
