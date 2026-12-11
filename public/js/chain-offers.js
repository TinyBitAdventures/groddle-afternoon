/**
 * #1051: a quest chain whose next part is offered only in a conversation inside its own room (or,
 * for Carry That Weight, on the dig street) keeps that offer in the quest log from the moment it is
 * made. Before this the offer lived only in the dialog: a reload, or a party trip that closes it
 * (quest-instances-feature closeQuestRoomConverse), lost it, and the next part's only giver was
 * inside a room reached only by starting that part.
 *
 * Glitch kept the offer on the server: help_juju_bandits onComplete_custom calls
 * pc.quests_offer('help_juju_bandits_2', true) (quests/help_juju_bandits.js 371), which startQuest()s
 * it (players/inc_quests.js quests_offer 578-640, startQuest 215-260), so the quest sat in the log
 * whatever happened to the conversation; the NPC rooms (npc_maintenance_bot, npc_rare_item_vendor,
 * npc_squid offerQuests) lived in a server instance a reload rejoined. The remake's rooms end on a
 * reload, so the offer is recorded in the save instead:
 *  - a startable quest (catalog needsStart: Carry That Weight II) is put off, in the log with Try it
 *    (G229, quest-offers putOffOffer);
 *  - any other waits under Offered in the log (offers.offered, the Offered tab's Show me), as a
 *    familiar's offer does (G225).
 * Accepting clears it (quest-offers acceptOffer). holdChainOffer runs before the dialog opens
 * (quest-instances-feature offerInRoom); repairLostChainOffers mends saves already stuck, on load
 * (inventions ours-room-chain-offers).
 */
import { getQuestCatalog } from './content-catalogs.js?v=cf2b304f';
import { ensureQuestOfferState, offerCanWait, putOffOffer, questStatus } from './quest-offers.js?v=e621b5f6';

/**
 * The chains whose next part is offered only inside a room: `after` done, `next` offered there.
 * `holds`: an item the next part needs that only the chain gives (the repair asks for it).
 * `unless`: quests that stand for the next part (Gwendolyn's repeat of part 3).
 */
export const ROOM_CHAIN_OFFERS = Object.freeze([
  // juju-camp.js dig: Part I turns in on the dig street, then Part II is offered there.
  Object.freeze({ after: 'help_juju_bandits', next: 'help_juju_bandits_2', holds: 'juju_paperweight' }),
  // le-miserable.js botTalk: MaintenanceBot M-64 turns Part I in and offers Part II.
  Object.freeze({ after: 'le_miserable', next: 'le_miserable_part_2' }),
  // penalty.js talk / dig: the Smuggler in the cell offers II, the dug hole offers III.
  Object.freeze({ after: 'smuggle_the_smuggler_part1', next: 'smuggle_the_smuggler_part2' }),
  Object.freeze({ after: 'smuggle_the_smuggler_part2', next: 'smuggle_the_smuggler_part3' }),
  // gwendolyn.js desertQuests / outerQuests: Zzybzfrx offers II in Area 42, III in the Outer Mind.
  Object.freeze({ after: 'tower_quest', next: 'tower_quest_part2' }),
  Object.freeze({ after: 'tower_quest_part2', next: 'tower_quest_part3', unless: Object.freeze(['tower_quest_part3repeat']) }),
]);

/**
 * Record an offer made in a room's dialog, before the dialog opens. Returns { ok, kind }: kind
 * 'put_off' (in the log with Try it), 'offered' (under Offered) or 'held' (already in the log);
 * ok false when there is nothing to keep (unknown, under way, or done for good).
 */
export function holdChainOffer(questState, classTsid, now = Date.now()) {
  const def = getQuestCatalog()[classTsid];
  if (!def) return { ok: false, reason: 'unknown' };
  const status = questStatus(questState, classTsid);
  if (status === 'active' || status === 'failed') return { ok: false, reason: 'active' };
  if (status === 'declined' || status === 'offered') return { ok: true, kind: 'held' };
  if (status === 'done' && !def.isRepeatable) return { ok: false, reason: 'done' };
  if (offerCanWait(def)) {
    const res = putOffOffer(questState, classTsid, now);
    return res.ok ? { ok: true, kind: 'put_off' } : { ok: false, reason: res.reason };
  }
  const offers = ensureQuestOfferState(questState);
  offers.offered[classTsid] ||= now;
  return { ok: true, kind: 'offered' };
}

/**
 * On load: a save whose chain stopped between parts (`after` done, `next` nowhere: not under way,
 * put off, offered or done) lost the next part's offer with its dialog. Offer it again the same
 * way. `held(classTsid)` counts the pack. Returns the quest ids it offered.
 */
export function repairLostChainOffers(questState, held = () => 0, now = Date.now()) {
  const out = [];
  if (!questState) return out;
  for (const row of ROOM_CHAIN_OFFERS) {
    if (questStatus(questState, row.after) !== 'done') continue;
    if (questStatus(questState, row.next) !== 'none') continue;
    if ((row.unless || []).some((id) => questStatus(questState, id) !== 'none')) continue;
    if (row.holds && !(Number(held(row.holds)) > 0)) continue;
    if (holdChainOffer(questState, row.next, now).ok) out.push(row.next);
  }
  return out;
}
