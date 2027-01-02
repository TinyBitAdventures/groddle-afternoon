/**
 * #1848 (Austin 2026-12-25; ours): what a tap or click takes first where a wandering animal stands over it.
 *
 * Glitch took the stack drawn in front (js/pick.js, LocationRenderer.as getMostLikelyItemstackFromList
 * 1863-1953). At home its Piggies, Chickens and Butterflies wander along the same floor as the Dirt Piles, the
 * Peat Bogs and the garden, so a tap meant for the ground so often landed on an animal passing by. Now the
 * ground's work under the pointer comes first, the same for a mouse and a finger, for the hover and the click:
 * - only over the animals that wander (js/animals.js ANIMAL_CLASS_IDS) and other players; every other thing in front still wins;
 * - only where the pile's or bog's own art, or the plot's base, is at the pointer: everywhere else on the
 *   animal is the animal, and Enter's (Act's) list has both (js/enter-chooser.js);
 * - only while there is something to do: used up, no Shovel, no energy, someone else's locked garden or a crop
 *   that wants nothing leaves the tap to the animal.
 *
 * 2026-12-30: so do other players. A quest such as Peter out Peat stands a crowd on one bog with 9 seconds to
 * empty it, and every click meant for the bog opened somebody's menu. Their name, and the rest of them, stay theirs.
 *
 * Pure: no Pixi, no DOM. game.js pickInteractableAt gives js/pick.js the two tests.
 */
import { ANIMAL_CLASS_IDS } from './animals.js?v=ff50a89d';

/** The work in the ground, by class, and the verb that is its work (its Talk to and Inspect are not). */
const WORK_VERBS = Object.freeze({ dirt_pile: 'dig', peat_1: 'harvest', peat_2: 'harvest', peat_3: 'harvest' });

/** Whether a thing gives way to the ground's work under it. */
export function wanders(target) {
  return target?.classId === 'pc_remote' || ANIMAL_CLASS_IDS.includes(String(target?.classId || ''));
}

/** Whether a thing is work in the ground: a Dirt Pile, a Peat Bog or a garden plot. */
export function isGroundWork(target) {
  const id = String(target?.classId || '');
  return id === 'garden_plot' || Object.hasOwn(WORK_VERBS, id);
}

/**
 * Whether there is something to do with it now.
 * @param {any} target
 * @param {{ verbsOf: (t: any) => any[], plotAction: (t: any) => string }} now the thing's menu rows as they are,
 *   and what a click on a plot would do (js/garden.js plotClickAction), '' for nothing
 */
export function workReady(target, { verbsOf, plotAction }) {
  if (!isGroundWork(target)) return false;
  const id = target.classId === 'garden_plot' ? plotAction(target) : WORK_VERBS[target.classId];
  if (!id) return false;
  const row = (verbsOf(target) || []).find((v) => v?.id === id);
  return Boolean(row) && row.enabled !== false;
}
