/**
 * Order-gated quest rows (report #781). A COUNTER_ROUTES row with `after` (js/quest-offers.js) counts
 * its event only once another event has come first in the same run: Machine Shop Pit Stop counts a
 * fold of the stand only after an assembly (engineering_assemble_machine.js 65-89: onAssembled sets
 * machine_data.assembled, the stand's onDisassembled checks it), and A Purple Journey North counts the purple
 * wearing off only after a munch in Aranna (catalog_buffs.js 1942). Glitch kept that first half in
 * the quest instance where the log never showed it; so did the remake (offers.distinct[id]
 * ['after:<requirement>']), so a player who did the halves the other way round saw 0/1 and no reason.
 *
 * Here the row says the first half is done (ours: Glitch's log had no such line) and its bar stands
 * at half. tools/quests/audit.mjs fails on an `after` row with no words here.
 */

/** offers.distinct's key for an `after` row's first half. */
export const armedKey = (requirement) => `after:${requirement}`;

/** What a row says once its first half is done (ours, plain player words). */
export const ARMED_STEPS = Object.freeze({
  machine_shop_pit_stop_complete: 'Machine assembled: now take it apart and fold the stand',
  purple_journey_munch: 'Munched in Aranna: it counts when the purple wears off',
});

/**
 * The words for a row whose first half is done in this run, else ''. Nothing for a row already done
 * or a run that failed (a failed run clears its halves, quest-offers.js failTimedQuests).
 */
export function armedStep(questState, classTsid, requirement) {
  const offers = questState?.offers;
  if (!offers || offers.failed?.[classTsid]) return '';
  const list = offers.distinct?.[classTsid]?.[armedKey(requirement)];
  if (!Array.isArray(list) || !list.length) return '';
  return ARMED_STEPS[requirement] || '';
}

/** Whether a row's first half is done, words or not (the audit's check that every such row has words). */
export function isArmed(questState, classTsid, requirement) {
  const list = questState?.offers?.distinct?.[classTsid]?.[armedKey(requirement)];
  return Array.isArray(list) && list.length > 0 && !questState?.offers?.failed?.[classTsid];
}
