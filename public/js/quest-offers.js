/**
 * Quest offers + progress routing: the general engine behind the original
 * game's 441 mined quests (players/inc_quests.js, quests/quest.js,
 * items/include/npc_quests.js, players/inc_familiar.js in glitch-GameServerJS).
 *
 * Pure functions over `questState` (from quests.js createQuestState). All new
 * persistent state lives under `questState.offers`; run it through
 * normalizeQuestOfferState when loading a save.
 *
 * How the original worked, and what this module reproduces:
 *  - quests_offer(): a quest is offered when its prereq_quests are done,
 *    canOffer() passes and its status is 'none' (or 'done' and repeatable,
 *    which only a fresh call re-offers: NPCs here, never the familiar).
 *    Callers were level-ups (quests_level_map, offered once you are 5% into
 *    the level), skill learning (skills_get_quest_map), XP thresholds,
 *    quest completion code (chains), achievements, and named hooks.
 *  - Only one offer every 5 minutes (last_quest_offer, quests_offer_queue);
 *    is_emergency quests skip the wait. The 'turn_off_quests' buff holds all.
 *  - The Magic Rock familiar delivers offers one at a time. Ordinary offers
 *    wait in the quest log ("You have N new quests"); only is_emergency
 *    offers pop up on the street (QuestsDialog.as 131-138, 335-360; G225).
 *  - "Not right now" was not a decline (G229): quest.js get_status 1102-1124
 *    gives a startable quest (one with onStarted) the choices
 *    accept_and_start ("Ok, I'll do it!") and accept (button_decline, "Not
 *    right now"); any other quest only accept. Plain accept put the quest in
 *    the log not started (main.js doQuestConversationChoice 6034-6049,
 *    quest.js onAccept 60-77), and the log's "Try it" started it
 *    (QuestElementUI.as setTryButton 224-232, restartQuest). Here a put-off
 *    quest waits under offers.declined (putOffOffer, listDeclinedOffers) and
 *    is accepted, which starts it, from the log. It is never auto-offered
 *    again. Declining an NPC offer records nothing: the NPC asks again next
 *    time you talk (npc_conversation.js).
 *  - NPC givers (setAvailableQuests) check `prerequisites` (has_skill,
 *    over_level, has_achievement, ...) as well as prereq_quests.
 *  - Accept runs doProvided (items from the familiar), then init_reqs:
 *    item requirements count what is already in the pack and
 *    `acquired_<item>` flags are pre-set if you hold the item.
 *  - Counters advance only while the quest is accepted; item requirements
 *    track the pack count (and can go back down); `remove: true` item
 *    requirements are destroyed on completion (tryComplete).
 *  - Timed quests apply a timer buff in onStarted; when it runs out the
 *    quest fails, progress resets and it can be started again.
 *  - Completion: familiar_turnin quests are turned in through the familiar
 *    (completion text + rewards); end_npcs quests at those NPCs.
 *
 * Exported API (see each function's doc):
 *   OFFER_INTERVAL_MS, LEVEL_OFFER_FRACTION, COUNTER_ROUTES, EMITTED_EVENTS
 *   normalizeQuestOfferState(seed) / ensureQuestOfferState(questState)
 *   classifyQuests(catalog) / questOfferIndex(catalog)
 *   questStatus(questState, id)
 *   prerequisitesMet(def, questState, pc, ctx) / triggerMet(trigger, def, questState, pc, ctx)
 *   offerNeedsMet(def, pc, ctx)  what a quest offered by a gate of ours needs first (Austin 2026-11-30)
 *   pendingQuestOffers(questState, pc, ctx) / nextQuestOffer(questState, pc, ctx)
 *   npcQuestOffers(questState, npcClass, pc, ctx)
 *   enqueueQuestOffer(questState, id) / markOffered / declineOffer / putOffOffer / acceptOffer
 *   offerOnShrineDonation(questState, event)  Respect for the Beginnings on a first donation
 *   listDeclinedOffers(questState) / waitingOffers(questState) / questOfferCard(id)
 *   routeQuestEvent(questState, event, amount, ctx) / syncItemRequirements(questState, inv, ctx)
 *   eventCounters(event) / requirementRoute(req) / isEventEmitted(event) / questRoutingReport(catalog)
 *   questEventsForVerb(classTsid, verbId, achievementEvents)
 *   turnInQuest(questState, id, pc, ctx)
 *   readyOfferedQuests(questState, inv, ctx) / readyOfferText(row)  G571: items in hand, quest not accepted
 *   tickQuestTimers(questState, now) / restartTimedQuest(questState, id, now)
 *
 * ctx (all optional): { level, xp, skills, achievements, inv, buffs, hub,
 *   region, street, events, streetsVisited, emblemsMax, recipes, now,
 *   homeOwned, shrineGiantsSeen (offerNeedsMet),
 *   includeCustom, addItem, removeItem, countItem, learnRecipe,
 *   customPrereq(id, prereq),
 *   multiplayer, mpFacts, mpReady }  multiplayer only (G329, js/quests-mp.js):
 *   the quests that need other players are offered too; mpFacts answers their
 *   'mp' triggers, mpReady[need] whether what a quest needs is live.
 */

import { VENDOR_NPCS, VENDOR_NPC_CLASSES } from './vendor-npcs.js?v=90b0c123';
import { getBuffCatalog, getQuestCatalog } from './content-catalogs.js?v=f7887cfb';
import { levelInfoForXp } from './progression.js?v=03407362';
import { brokenToolCopies } from './tools.js?v=b7d8e78e';
import { offerableMultiplayerQuest } from './quests-mp.js?v=8b71bb8c';
import { ROOM_KINDS } from './home-kinds.js?v=c82a73fb';
import { armedKey } from './quest-armed.js?v=08dee976';
import { questScheduledOpen, questScheduleNow } from './quest-schedule.js?v=91b002a5';
import {
  assignQuest,
  completeQuest,
  applyQuestRewards,
  parseQuestConversation,
  cleanQuestMarkup,
  eventToCounter,
} from './quests.js?v=b96bfb8f';

/** Original: only one offer every 5 minutes (quests_offer delay = 60 * 5). */
export const OFFER_INTERVAL_MS = 5 * 60 * 1000;
/** quests_give_level_do: offered once XP is 5% into the mapped level. */
export const LEVEL_OFFER_FRACTION = 0.05;

/* ------------------------------------------------------------------ */
/* State                                                                */
/* ------------------------------------------------------------------ */

const finiteInt = (value, fallback = 0) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? n : fallback;
};
const cleanId = (value) => String(value || '').trim().replace(/[^a-zA-Z0-9_:-]/g, '');

function cleanTimeMap(seed) {
  const out = {};
  for (const [rawId, value] of Object.entries(seed && typeof seed === 'object' ? seed : {})) {
    const id = cleanId(rawId);
    if (id) out[id] = Math.max(0, finiteInt(value, 0));
  }
  return out;
}

/** Persistable offer/engine state. Unknown or hostile input becomes empty. */
export function normalizeQuestOfferState(seed = {}) {
  const src = seed && typeof seed === 'object' ? seed : {};
  const timers = {};
  for (const [rawId, row] of Object.entries(src.timers || {})) {
    const id = cleanId(rawId);
    if (!id || !row || typeof row !== 'object') continue;
    const startedAt = Math.max(0, finiteInt(row.startedAt, 0));
    const endsAt = Math.max(startedAt, finiteInt(row.endsAt, 0));
    // seenAt: the last tick an online-only timer saw (tickQuestTimers), so time away can be given back.
    const seenAt = Math.max(0, finiteInt(row.seenAt, 0));
    if (endsAt > 0) timers[id] = seenAt ? { startedAt, endsAt, seenAt } : { startedAt, endsAt };
  }
  const distinct = {};
  for (const [rawId, counters] of Object.entries(src.distinct || {})) {
    const id = cleanId(rawId);
    if (!id || !counters || typeof counters !== 'object') continue;
    const row = {};
    for (const [rawCounter, labels] of Object.entries(counters)) {
      const counter = String(rawCounter || '').slice(0, 80);
      if (counter && Array.isArray(labels)) {
        row[counter] = [...new Set(labels.map(cleanId).filter(Boolean))].slice(0, 200);
      }
    }
    distinct[id] = row;
  }
  const queue = [...new Set((Array.isArray(src.queue) ? src.queue : []).map(cleanId).filter(Boolean))];
  return {
    offered: cleanTimeMap(src.offered),
    declined: cleanTimeMap(src.declined),
    failed: cleanTimeMap(src.failed),
    // #1097: quests a failure took out of the log to be offered again (releaseFailedQuest).
    failRepeat: cleanTimeMap(src.failRepeat),
    repeats: cleanTimeMap(src.repeats),
    managed: cleanTimeMap(src.managed),
    queue,
    lastOfferAt: Math.max(0, finiteInt(src.lastOfferAt, 0)),
    timers,
    distinct,
  };
}

/**
 * #671: counters that were once summed out of sight (offers.distinct `sum:<counter>`, a threshold
 * route) behind a 0/1 flag, and now count on their own row, with the number they count to. A save from
 * before keeps what it summed: the sum moves into the row's progress (a flag already flipped reads as
 * done) and leaves the side store, so this runs once (player-save.js normalizeQuestSnapshot).
 */
export const SUMS_NOW_COUNTED = Object.freeze({
  mine_100_sparkly_while_in_neva_neva: 100,
  grind_100_chunks_of_sparkly_in_neva_neva: 100,
  mine_100_sparkly_in_ajaya_bliss: 100,
  grind_100_chunks_of_sparkly_in_ajaya_bliss: 100,
});

/** Moves a saved hidden sum into its row (SUMS_NOW_COUNTED), in place; returns questState. */
export function adoptHiddenSums(questState, counted = SUMS_NOW_COUNTED) {
  const distinct = questState?.offers?.distinct;
  if (!distinct || typeof distinct !== 'object') return questState;
  for (const [id, row] of Object.entries(distinct)) {
    if (!row || typeof row !== 'object') continue;
    for (const [counter, num] of Object.entries(counted)) {
      const key = `sum:${counter}`;
      if (!Array.isArray(row[key])) continue;
      const sum = row[key].reduce((n, entry) => n + (Number(String(entry).slice(String(entry).lastIndexOf(':') + 1)) || 0), 0);
      delete row[key];
      const progress = questState.active?.[id]?.progress;
      if (!progress) continue;
      // A flag set at the old threshold (1) came with a sum of at least num: the whole count.
      progress[counter] = Math.min(num, Math.max(Number(progress[counter]) || 0, sum));
    }
  }
  return questState;
}

/** Attach (or repair) questState.offers in place and return it. */
export function ensureQuestOfferState(questState) {
  if (!questState.offers || typeof questState.offers !== 'object' || !questState.offers.queue) {
    questState.offers = normalizeQuestOfferState(questState.offers);
  }
  // #1097: an offer state made before failRepeat (kept in memory, not reloaded) gains it.
  if (!questState.offers.failRepeat || typeof questState.offers.failRepeat !== 'object') questState.offers.failRepeat = {};
  return questState.offers;
}

/* ------------------------------------------------------------------ */
/* Classification                                                       */
/* ------------------------------------------------------------------ */

/** NPC classes that exist in the remake and can hand out quests on talk. */
export const REMAKE_QUEST_NPCS = Object.freeze([
  'street_spirit', 'street_spirit_groceries', 'street_spirit_gardening', 'street_spirit_produce',
  'street_spirit_toys', 'npc_piggy', 'emotional_bear',
  // G1245 (ours): a world crab offers Tunes for Crabs, the Vine Radio's quest (features/crabs-feature.js).
  'npc_crab',
  // Pack items whose Reminisce verb offers a quest room's repeat (quest-rooms/catalog.js REMINISCE_ITEMS).
  'play_cube', 'conch',
  // Offers Le Misérable II inside its room (quest-rooms/le-miserable.js).
  'npc_maintenance_bot',
  // Offers and turns in Carry That Weight II in her camp (quest-rooms/juju-camp.js).
  'npc_juju_grandma',
  // Offer and turn in Gwendolyn's Task II and III inside the room (quest-rooms/gwendolyn.js).
  'npc_squid',
  'npc_gwendolyn',
  // Gives Contraband and offers Smuggle the Smuggler (features/smuggling-feature.js).
  'npc_smuggler',
  // The imprisoned Smuggler in quest-rooms/penalty.js (part 1's end NPC, offers II and III).
  'npc_rare_item_vendor',
  // The Magic Rock on your home street offers Build a Tower (features/home-tower-feature.js).
  'magic_rock',
  // A Savanna Dust Trap's Juju Bandit offers Carry That Weight (features/juju-bandits-feature.js).
  'npc_juju_bandit',
  // Bumping into a Firefly offers Firefly Whistle (features/resource-nodes-feature.js, npc_firefly.js).
  'npc_firefly',
  // The vendor NPCs with a quest verb (features/vendor-npcs-feature.js): Meet the Merchants, and
  // Uncle Friendly's A Purple Journey North (make_eye_contact; npc_jabba1.js hides it on Helga).
  ...VENDOR_NPC_CLASSES.filter((npc) => VENDOR_NPCS[npc].questVerb),
]);
const GSJS_STREET_SPIRITS = new Set([
  'street_spirit', 'street_spirit_groddle', 'street_spirit_firebog', 'street_spirit_zutto', 'street_spirit_ix',
]);

/**
 * Original NPC classes the remake answers with another class. Empty since
 * the vendor NPCs stand on their own streets (G121); the gardening street
 * spirit used to stand in for the Gardening Tools and Tool Vendors.
 */
export const NPC_ALIASES = Object.freeze({});

/**
 * Quests whose end NPC the remake spawns as a talkable NPC wait for that
 * talk (npc_quests.js offerQuests turn-in) instead of turning in the moment
 * the pack holds the goods. Other end_npcs quests keep the auto turn-in.
 */
export const TALK_TURNIN_NPCS = Object.freeze(new Set(VENDOR_NPC_CLASSES));
export function heldForNpcTurnIn(def) {
  return Boolean(def && !def.familiarTurnin && (def.endNpcs || []).some((npc) => TALK_TURNIN_NPCS.has(npc)));
}

/** Does an NPC the player is talking to satisfy a trigger's giver class? */
export function npcMatches(triggerNpc, npcClass) {
  const want = NPC_ALIASES[String(triggerNpc || '')] || String(triggerNpc || '');
  const have = String(npcClass || '');
  if (!want || !have) return false;
  if (want === have) return true;
  // The original's street spirit art variants are one giver family.
  return GSJS_STREET_SPIRITS.has(want) && have.startsWith('street_spirit');
}

const npcInRemake = (npc) => REMAKE_QUEST_NPCS.some((have) => npcMatches(npc, have));

// 'mp': a multiplayer fact (js/quests-mp.js MP_FACTS), only in a multiplayer ctx (G329).
const FAMILIAR_TRIGGERS = new Set(['level', 'xp', 'skill', 'quest', 'achievement', 'region', 'street', 'event', 'prerequisites', 'inferred', 'mp']);
const isNpcTrigger = (t) => t.type === 'npc' || (t.type === 'inferred' && t.npc);
const isFamiliarTrigger = (t) => FAMILIAR_TRIGGERS.has(t.type) && !isNpcTrigger(t);

/**
 * Split a catalog into solo-offerable and excluded quests.
 * @returns {{ solo: object[], custom: object[], excluded: object[], byReason: Record<string,string[]> }}
 */
export function classifyQuests(catalog = getQuestCatalog()) {
  const solo = [];
  const custom = [];
  const excluded = [];
  const byReason = {};
  for (const def of Object.values(catalog || {})) {
    if (!def?.classTsid) continue;
    const triggers = Array.isArray(def.offerTriggers) ? def.offerTriggers : [];
    const row = {
      classTsid: def.classTsid,
      title: def.title,
      triggers,
      familiar: triggers.some(isFamiliarTrigger),
      npcs: triggers.filter(isNpcTrigger).map((t) => t.npc),
      inferred: triggers.length > 0 && triggers.every((t) => t.inferred),
      isEmergency: !!def.isEmergency,
      isRepeatable: !!def.isRepeatable,
      custom: !!def.custom,
    };
    row.reachable = row.familiar || row.npcs.some(npcInRemake);
    if (def.solo === false || (def.solo === undefined && (def.isJob || def.isMultiplayer))) {
      const reason = def.soloReason || (def.isJob ? 'job' : 'multiplayer');
      (byReason[reason] ||= []).push(def.classTsid);
      excluded.push({ ...row, reason });
    } else if (def.custom) {
      custom.push(row);
    } else {
      solo.push(row);
    }
  }
  return { solo, custom, excluded, byReason };
}

let indexCache = { catalog: null, rows: null };
/** Cached solo-offerable (non-custom) rows for the loaded catalog. */
export function questOfferIndex(catalog = getQuestCatalog()) {
  if (indexCache.catalog !== catalog || !indexCache.rows) {
    indexCache = { catalog, rows: classifyQuests(catalog).solo };
  }
  return indexCache.rows;
}

/* ------------------------------------------------------------------ */
/* Context helpers                                                      */
/* ------------------------------------------------------------------ */

const asSet = (value) => {
  if (!value) return new Set();
  if (value instanceof Set) return value;
  if (Array.isArray(value)) return new Set(value);
  if (Array.isArray(value.learned)) return new Set(value.learned);
  if (Array.isArray(value.unlocked)) return new Set(value.unlocked);
  if (typeof value === 'object') return new Set(Object.keys(value).filter((k) => value[k]));
  return new Set();
};
const sameText = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

function levelOf(pc, ctx) {
  if (Number.isFinite(Number(ctx.level))) return Number(ctx.level);
  return levelInfoForXp(Number(ctx.xp ?? pc?.xp) || 0).level;
}
function xpOf(pc, ctx) {
  return Math.max(0, Number(ctx.xp ?? pc?.xp) || 0);
}
const countIn = (inv, classTsid, ctx = {}) =>
  typeof ctx.countItem === 'function' ? ctx.countItem(inv, classTsid) : Math.max(0, Number(inv?.[classTsid]) || 0);
const eventHappened = (ctx, name) => {
  const events = ctx.events;
  if (!events) return false;
  if (events instanceof Set || Array.isArray(events)) return asSet(events).has(name);
  return Boolean(events[name]);
};

/** 'none' | 'active' | 'failed' | 'declined' | 'offered' | 'done' */
export function questStatus(questState, classTsid) {
  const offers = ensureQuestOfferState(questState);
  if (questState.active?.[classTsid]) return offers.failed[classTsid] ? 'failed' : 'active';
  if (offers.declined[classTsid]) return 'declined';
  if (offers.offered[classTsid]) return 'offered';
  if ((questState.completed || []).includes(classTsid)) return 'done';
  return 'none';
}

/**
 * Respect for the Beginnings (donate_to_all_shrines), the quest the street spirits' first talks and
 * the Last Pilgrimage of Esquibeth wait on. GSJS offers it on a donation made while the player has no
 * instance of it: the Giant screen opens and its close offers the quest (items/include/shrines.js
 * 573-592, offerGiantQuest 1262-1265: quests_offer('donate_to_all_shrines', true), force_now, so at
 * once, past the five-minute spacing: players/inc_quests.js 586-631). Its offer trigger here (the
 * event shrine_donation) is one the familiar's context never carries, so nothing offered it (the
 * 2026-11-25 quest audit, tools/quests/audit.mjs). A shrine donation event (`shrines_donated:<giant>`)
 * now marks it offered, waiting in the log as a familiar offer does. Returns the quest id when it did.
 */
export const GIANT_QUEST = 'donate_to_all_shrines';
export function offerOnShrineDonation(questState, event, now = Date.now()) {
  if (!/^shrines_donated:[a-z]+$/.test(String(event || ''))) return null;
  const def = getQuestCatalog()[GIANT_QUEST];
  if (!def?.solo || questStatus(questState, GIANT_QUEST) !== 'none') return null;
  if (questHeldCheck?.(GIANT_QUEST)) return null;
  markOffered(questState, GIANT_QUEST, now);
  return GIANT_QUEST;
}

/**
 * I1664: donate_to_all_shrines.js onAccepted counts the shrine you last gave to (last_giant_donated), so the gift
 * that brought the quest is its first step. Here every Giant you have given to counts, as `given` holds them
 * (js/shrines.js donationsByGiant): at the accept, and at a load for a run that began before this did.
 * Returns the Giants it ticked.
 */
export function creditGiantsGiven(questState, given) {
  const quest = questState?.active?.[GIANT_QUEST];
  if (!quest || !given) return [];
  const ticked = [];
  for (const req of getQuestCatalog()[GIANT_QUEST]?.requirements || []) {
    const giant = /^shrine_donated_([a-z]+)$/.exec(req.name)?.[1];
    if (!giant || !(given[giant] > 0) || quest.progress[req.name] >= req.num) continue;
    quest.progress[req.name] = req.num;
    ticked.push(giant);
  }
  return ticked;
}

/**
 * I1663: is this Giant still to introduce itself? Asked before the gift is counted (include/shrines.js 593-625): the
 * quest is not done, this Giant's step is not ticked, and `given` has no earlier gift to it.
 */
export function giantStillToMeet(questState, given, giant) {
  if ((questState?.completed || []).includes(GIANT_QUEST)) return false;
  return !(given?.[giant] > 0) && !(questState?.active?.[GIANT_QUEST]?.progress?.[`shrine_donated_${giant}`] > 0);
}

/** A run its credited Giants finished, for the turn-in: [{ classTsid, def, turnIn }], or none. */
export function giantQuestReady(questState) {
  const def = getQuestCatalog()[GIANT_QUEST];
  return questState?.active?.[GIANT_QUEST] && requirementsComplete(questState, def) ? [{ classTsid: GIANT_QUEST, def, turnIn: turnInKind(def) }] : [];
}

/**
 * G979 (Austin 2026-11-17): Buy a Bag ("Enlarge Yer Slots") starts with the player's first skill,
 * not at level 2. In GSJS learn_first_skill's onComplete_custom starts it, already accepted
 * (learn_first_skill.js 74-76: startQuest('buy_bag', false, true)); that quest's one requirement is
 * the learn_skill flag, set when a skill starts training (inc_skills.js 893), or at once when one
 * is learning or learned (onAccepted 68-71). The remake has no learn_first_skill, so the first
 * skill started or learned is the moment (a save already past it: on load). `facts`: { skills:
 * skills learned beyond a solo demo kit, learning: a study under way }. True once per save when
 * it should start now; a player who already had it (offered, declined, active or done) is left as
 * is. Either way the moment is recorded (story.gates.firstSkill) so it never starts twice.
 */
export const FIRST_SKILL_QUEST_ID = 'buy_bag';
export function claimFirstSkillQuest(questState, { skills = 0, learning = false } = {}) {
  if (!questState || !(Number(skills) > 0 || learning)) return false;
  questState.story ||= {};
  if (questState.story.gates?.firstSkill) return false;
  questState.story.gates = { ...(questState.story.gates || {}), firstSkill: true };
  return questStatus(questState, FIRST_SKILL_QUEST_ID) === 'none';
}

/**
 * G1063 (#556): Buy a Bag's own run. Until v0.52.0 game.js started it with assignQuest, so it was
 * never marked managed and the offer engine's routing (managedOnly) never counted the vendor buy
 * for it: a Generic Bag bought with it running stayed at 0/1. A run started that way is adopted
 * here (marked managed), as acceptOffer marks the runs it starts.
 *
 * Austin 2026-11-20: when the quest starts, or a save loads with it at 0, a Generic or Bigger Bag
 * beyond the two the new-player tutorial gives counts as the purchase (`countOwned`). Glitch
 * counted only a purchase made while it ran (inc_stores.js 224-225), but it started the quest at
 * the first skill (learn_first_skill.js 74-76), before a third bag could be bought; the remake also
 * hands it to saves already past that point. Bags are counted in the pack (no bag holds another:
 * bag_generic.js 588-590). Returns { adopted, credited, completable } (completable: the
 * routeQuestEvent rows, for the familiar's turn-in).
 */
export const TUTORIAL_GENERIC_BAGS = 2;
export function genericBagsOwned(inv, ctx = {}) {
  return GENERIC_BAG_CLASSES.reduce((n, cls) => n + countIn(inv, cls, ctx), 0);
}
export function settleFirstSkillQuest(questState, inv, { countOwned = false, now = Date.now(), ...ctx } = {}) {
  const none = { adopted: false, credited: false, completable: [] };
  const quest = questState?.active?.[FIRST_SKILL_QUEST_ID];
  const def = getQuestCatalog()[FIRST_SKILL_QUEST_ID];
  if (!quest || !def) return none;
  const offers = ensureQuestOfferState(questState);
  if (offers.failed[FIRST_SKILL_QUEST_ID]) return none;
  const adopted = !offers.managed[FIRST_SKILL_QUEST_ID];
  if (adopted) offers.managed[FIRST_SKILL_QUEST_ID] = Number(now) || Date.now();
  const before = requirementsComplete(questState, def);
  quest.progress ||= {};
  let credited = false;
  if (countOwned && !(Number(quest.progress.generic_bag_purchased) > 0) && genericBagsOwned(inv, ctx) > TUTORIAL_GENERIC_BAGS) {
    quest.progress.generic_bag_purchased = 1;
    credited = true;
  }
  const completable = !before && requirementsComplete(questState, def)
    ? [{ classTsid: FIRST_SKILL_QUEST_ID, def, turnIn: turnInKind(def) }]
    : [];
  return { adopted, credited, completable };
}

function questDone(questState, classTsid, ctx) {
  if ((questState.completed || []).includes(classTsid)) return true;
  const proxy = getQuestCatalog()[classTsid]?.prereqProxy;
  // Ticket 28: and the tool the tutorial handed out, when it has one (build-quests.mjs PREREQ_PROXY).
  if (proxy?.item && !(countIn(ctx.inv, proxy.item, ctx) > 0)) return false;
  return Boolean(proxy?.skill && asSet(ctx.skills).has(proxy.skill));
}

/**
 * Evaluate the original `prerequisites` gate list (items/include/npc_quests.js
 * getAvailableQuests). `custom_code` gates fail closed unless ctx.customPrereq
 * says otherwise.
 */
export function prerequisitesMet(def, questState, pc = null, ctx = {}) {
  for (const p of def?.prerequisites || []) {
    const not = Boolean(p.not);
    let has;
    switch (p.condition) {
      case 'has_achievement': has = asSet(ctx.achievements).has(p.value); break;
      case 'has_skill': has = asSet(ctx.skills).has(p.value); break;
      case 'has_item': has = countIn(ctx.inv, p.value, ctx) > 0; break;
      case 'has_buff': has = asSet(ctx.buffs).has(p.value); break;
      case 'has_recipe': has = asSet(ctx.recipes).has(String(p.value)); break;
      case 'completed_quest': has = questDone(questState, p.value, ctx); break;
      case 'in_hub': has = sameText(ctx.hubId ?? ctx.hub, p.value); break;
      case 'over_level': {
        const level = levelOf(pc, ctx);
        if (not ? level > Number(p.value) : level < Number(p.value)) return { ok: false, missing: p };
        continue;
      }
      case 'over_mood':
      case 'over_energy': {
        const value = Number(p.condition === 'over_mood' ? pc?.mood : pc?.energy) || 0;
        if (not ? value > Number(p.value) : value < Number(p.value)) return { ok: false, missing: p };
        continue;
      }
      case 'over_favor': {
        const [giant, need] = String(p.value).split('|');
        const favor = Number((pc?.giantFavor || pc?.favor || {})[giant]) || 0;
        if (not ? favor > Number(need) : favor < Number(need)) return { ok: false, missing: p };
        continue;
      }
      case 'quest_count_over': {
        const done = (questState.completed || []).length;
        if (not ? done > Number(p.value) : done < Number(p.value)) return { ok: false, missing: p };
        continue;
      }
      case 'custom_code':
        has = typeof ctx.customPrereq === 'function' ? Boolean(ctx.customPrereq(def.classTsid, p)) : false;
        break;
      default:
        has = false;
    }
    if (has === not) return { ok: false, missing: p };
  }
  for (const pre of def?.prereqQuests || []) {
    if (!questDone(questState, pre, ctx)) return { ok: false, missing: { condition: 'prereq_quest', value: pre } };
  }
  return { ok: true, missing: null };
}

/**
 * Austin 2026-11-30 (card quests, part 2): what a quest offered by a gate of ours needs before it is
 * offered, read from its own steps (tools/quest-gates/table.mjs OFFER_NEEDS, copied into quests.json
 * as offerNeeds by build-quests.mjs). Each need is met by any of its atoms: 'item:<class>' in the
 * pack, 'skill:<id>' learned, 'home' (ctx.homeOwned), 'shrineGiants:<n>' (ctx.shrineGiantsSeen: the
 * Giants whose shrines stand on streets you have been to). Returns { ok, missing } (missing: the
 * first unmet need's atoms). A quest with no offerNeeds is always ok.
 */
export function offerNeedsMet(def, pc = null, ctx = {}) {
  const skills = asSet(ctx.skills);
  const upgrades = asSet(ctx.upgrades ?? pc?.imaginationUpgrades);
  const atomMet = (atom) => {
    const [kind, value] = String(atom).split(':');
    switch (kind) {
      case 'item': return countIn(ctx.inv, value, ctx) > 0;
      case 'skill': return skills.has(value);
      case 'upgrade': return upgrades.has(value);
      case 'home': return ctx.homeOwned === true;
      case 'shrineGiants': return (Number(ctx.shrineGiantsSeen) || 0) >= Number(value || 0);
      default: return false;
    }
  };
  for (const any of def?.offerNeeds || []) {
    if (!(any || []).some(atomMet)) return { ok: false, missing: [...any] };
  }
  return { ok: true, missing: null };
}

/** Is one offer trigger satisfied right now? (NPC triggers need ctx.npc.) */
export function triggerMet(trigger, def, questState, pc = null, ctx = {}) {
  const t = trigger || {};
  switch (t.type) {
    case 'level': {
      const level = levelOf(pc, ctx);
      if (level > t.level) return true;
      if (level < t.level) return false;
      if (ctx.level !== undefined && ctx.xp === undefined && pc?.xp === undefined) return true;
      return levelInfoForXp(xpOf(pc, ctx)).progress >= LEVEL_OFFER_FRACTION;
    }
    case 'xp':
      return xpOf(pc, ctx) >= Number(t.xp || 0);
    case 'skill':
      return asSet(ctx.skills).has(t.skill);
    case 'quest':
      return questDone(questState, t.quest, ctx);
    case 'achievement':
      return asSet(ctx.achievements).has(t.achievement);
    case 'region':
      return sameText(ctx.region ?? ctx.hub, t.region);
    case 'street':
      return sameText(ctx.street, t.street) || sameText(ctx.streetTsid, t.street);
    case 'npc':
      return npcMatches(t.npc, ctx.npc);
    case 'prerequisites':
      return (def?.prerequisites || []).length > 0;
    case 'mp':
      // G329: a fact features/quests-mp-feature.js keeps; never in solo (no ctx.multiplayer).
      return ctx.multiplayer === true && Boolean(ctx.mpFacts?.[t.fact]);
    case 'event':
      // G979: a start the game makes itself (Buy a Bag with the first skill), never an offer.
      if (t.adminOnly || t.start) return false;
      if (t.event === 'streets_visited') return (Number(ctx.streetsVisited) || 0) >= Number(t.count || 0);
      if (t.event === 'emblems') return (Number(ctx.emblemsMax) || 0) >= Number(t.count || 0);
      if (t.afterQuest && !questDone(questState, t.afterQuest, ctx)) return false;
      if (t.event === 'item_use') return eventHappened(ctx, `item_use:${t.item}`);
      return eventHappened(ctx, t.event);
    case 'inferred': {
      if (t.npc && !npcMatches(t.npc, ctx.npc)) return false;
      if (t.level && levelOf(pc, ctx) < t.level) return false;
      if (t.region && !sameText(ctx.region ?? ctx.hub, t.region)) return false;
      if (t.street && !(sameText(ctx.street, t.street) || sameText(ctx.streetTsid, t.street))) return false;
      const skills = asSet(ctx.skills);
      if ((t.skills || []).some((s) => !skills.has(s))) return false;
      if ((t.quests || []).some((q) => !questDone(questState, q, ctx))) return false;
      return true;
    }
    default:
      return false;
  }
}

/* ------------------------------------------------------------------ */
/* Offers                                                               */
/* ------------------------------------------------------------------ */

const TRIGGER_RANK = { quest: 0, skill: 1, level: 2, xp: 2, achievement: 3, event: 4, region: 4, street: 4, npc: 5, prerequisites: 6, inferred: 6 };

/**
 * A done quest is offered again only when it is repeatable, and then only by an NPC.
 * The source re-offers a done repeatable quest only when something calls quests_offer
 * for it again (players/inc_quests.js quests_offer 610-615). The familiar's callers
 * fire once: a chain's onComplete, the level map (status 'none' only, 1055), a
 * skill learnt (quests_learnt_skill_do 974-980), an achievement. Nothing in GSJS calls
 * quests_offer for Seeker of the Shiny or Meditation Station at all (only the admin
 * /testquest, main.js 2359-2372), so their standing triggers here (quests.json
 * offerTriggers 'quest' and 'inferred') offer them once and never again; before this
 * they came back every 5 minutes forever. NPC givers ask on every talk and
 * skip only a done quest that is not repeatable (items/include/npc_quests.js 28-30), so the Reminisce repeats stay.
 */
function offerableStatus(questState, def, { npc = false } = {}) {
  const status = questStatus(questState, def.classTsid);
  if (status === 'none') return true;
  return status === 'done' && def.isRepeatable && npc;
}

/** The game's "is this quest on hold" check (features/quest-offers-feature.js init), or null. */
let questHeldCheck = null;
export function setQuestHeldCheck(fn) {
  questHeldCheck = typeof fn === 'function' ? fn : null;
}

/**
 * #1097: a failed quest with no Try again row of its own: one the quest log hides (hide_questlog: the
 * three seasons' parts) or a repeat. Glitch's failQuest (players/inc_quests.js 456-465) moved a
 * failed repeatable out of the todo list into a fail_repeat store, so its giver offered it again;
 * a hidden quest left failed in the list was never seen again (no row, and no giver offers a
 * failed quest), so it waits forever. Both need a way back.
 */
export function failedQuestHasNoWayBack(questState, classTsid) {
  const def = getQuestCatalog()[classTsid];
  if (!def || !questState?.active?.[classTsid]) return false;
  if (!ensureQuestOfferState(questState).failed[classTsid]) return false;
  return Boolean(def.isRepeatable || def.hideQuestlog);
}

/**
 * #1097: out of the log after a failure (Glitch's fail_repeat store, inc_quests.js 456-465), so its
 * giver offers it again: active and its offer marks go, the failure is noted in failRepeat. Nothing
 * is marked done (a repeat done before stays done; a first run stays undone).
 */
export function releaseFailedQuest(questState, classTsid, now = Date.now()) {
  const offers = ensureQuestOfferState(questState);
  if (!questState?.active?.[classTsid]) return false;
  delete questState.active[classTsid];
  for (const key of ['offered', 'declined', 'failed', 'timers', 'distinct', 'managed']) delete offers[key]?.[classTsid];
  offers.queue = offers.queue.filter((id) => id !== classTsid);
  offers.failRepeat[classTsid] = Math.max(0, Math.floor(Number(now) || 0));
  return true;
}

/** #1097: a save left with a failed quest that has no way back (before this fix) is released, once on load and after. */
export function releaseStuckFailedQuests(questState, now = Date.now()) {
  const out = [];
  for (const id of Object.keys(questState?.active || {})) {
    if (failedQuestHasNoWayBack(questState, id) && releaseFailedQuest(questState, id, now)) out.push(id);
  }
  return out;
}

/**
 * #1097: who offers a hidden quest again after a failure released it. Its own NPC triggers, or, when
 * it has none (An Autumn Day: the familiar offered it once, as Summer's chain ended), the NPCs that
 * offer the quests it opens (its repeat: the street spirits' reminisce).
 */
function npcTriggersAfterFailure(def, questState) {
  if (!def?.hideQuestlog || !ensureQuestOfferState(questState).failRepeat[def.classTsid]) return [];
  const out = [];
  for (const next of Object.values(getQuestCatalog())) {
    if ((next?.prereqQuests || []).includes(def.classTsid)) out.push(...(next.offerTriggers || []).filter(isNpcTrigger));
  }
  return out;
}

function eligibleTrigger(def, questState, pc, ctx, { npc = false } = {}) {
  // G329: in multiplayer the quests that need other players (js/quests-mp.js) are offered
  // too, by their own trigger or the one quests-mp.js gives them. Solo: def.solo alone.
  const mp = def?.solo ? null : offerableMultiplayerQuest(def?.classTsid, ctx);
  if (!def?.solo && !mp) return null;
  if (def.custom && !ctx.includeCustom) return null;
  if (!offerableStatus(questState, def, { npc })) return null;
  // Austin 2026-12-19 (js/quest-schedule.js): a new quest is offered from its date, a week or so apart.
  if (!questScheduledOpen(def.classTsid, ctx.scheduleNow ?? questScheduleNow())) return null;
  // Austin 2026-11-03 (js/quest-reach.js): a quest that needs a street no open road reaches yet
  // waits until one does (street-jobs-feature questHold: closed project roads, solo or the shared
  // world), from the familiar and from every NPC (their callers' ctx, or the check the game set).
  if ((ctx.questHeld || questHeldCheck)?.(def.classTsid)) return null;
  let triggers = (mp?.offerTriggers || def.offerTriggers || []).filter((t) => (npc ? isNpcTrigger(t) : isFamiliarTrigger(t)));
  if (npc && !triggers.length) triggers = npcTriggersAfterFailure(def, questState);
  const met = triggers.filter((t) => triggerMet(t, def, questState, pc, ctx));
  if (!met.length) return null;
  if (!prerequisitesMet(def, questState, pc, ctx).ok) return null;
  if (!offerNeedsMet(def, pc, ctx).ok) return null;
  return met.sort((a, b) => (TRIGGER_RANK[a.type] ?? 9) - (TRIGGER_RANK[b.type] ?? 9))[0];
}

/**
 * Familiar-delivered quests whose triggers are met now, in delivery order:
 * emergencies first, then quests already queued (chain offers), then by
 * trigger kind (chain, skill, level, achievement, event, inferred) and level.
 * Does not mutate state.
 */
export function pendingQuestOffers(questState, pc = null, ctx = {}) {
  const offers = ensureQuestOfferState(questState);
  const catalog = getQuestCatalog();
  const queueIndex = new Map(offers.queue.map((id, i) => [id, i]));
  const rows = [];
  for (const def of Object.values(catalog)) {
    const trigger = eligibleTrigger(def, questState, pc, ctx);
    if (!trigger) continue;
    rows.push({ classTsid: def.classTsid, def, trigger, emergency: !!def.isEmergency, queued: queueIndex.has(def.classTsid) });
  }
  const effectiveRank = (row) => (
    (row.trigger.type === 'prerequisites' || row.trigger.type === 'inferred') && row.def?.prereqQuests?.length > 0
      ? 0
      : (TRIGGER_RANK[row.trigger.type] ?? 9)
  );
  return rows.sort((a, b) =>
    Number(b.emergency) - Number(a.emergency) ||
    Number(!!b.def.offerFirst) - Number(!!a.def.offerFirst) ||
    Number(b.queued) - Number(a.queued) ||
    (queueIndex.get(a.classTsid) ?? 0) - (queueIndex.get(b.classTsid) ?? 0) ||
    effectiveRank(a) - effectiveRank(b) ||
    (Number(a.trigger.level ?? a.trigger.xp) || 0) - (Number(b.trigger.level ?? b.trigger.xp) || 0)
  );
}

/** #83: the offer's line when accepting moves you (ours: the source's offer text was the only hint). */
export const QUEST_MOVES_NOTE = 'Accepting takes you somewhere new.';

/**
 * #83: the note for a quest whose start moves you, else ''. movesOnStart is
 * the source's (build-quests.mjs: onStarted calls questInstanceLocation,
 * instances_create_delayed or teleportToLocationDelayed; 47 of the 62
 * startable quests). movesOnAccept is the same read of onAccepted, which an
 * NPC's offer runs when you accept it (Gwendolyn's Task and its parts, Help
 * the Juju Bandits, It's Educational II). The remake moves you where it
 * rebuilt the room (instanceRoom) or the quest's own module runs it (custom);
 * a start it cannot carry says nothing.
 */
export function questMoveNote(def) {
  // def.ours: our own quest that moves you runs it in its own module (Back to Gentle Island, js/newxp-replay.js).
  return (def?.movesOnStart || def?.movesOnAccept) && (def.instanceRoom || def.custom || def.ours) ? QUEST_MOVES_NOTE : '';
}

function offerCard(row, waitMs = 0) {
  const def = row.def;
  return {
    classTsid: def.classTsid,
    def,
    trigger: row.trigger,
    emergency: row.emergency,
    title: def.title,
    beats: parseQuestConversation(def.offer || def.desc),
    acceptLabel: def.acceptLabel || "Ok, I'll do it!",
    declineLabel: def.declineLabel || 'Not right now',
    // G229: only a startable quest (onStarted, quest.js 1105-1117) has the second button.
    startable: offerCanWait(def),
    moveNote: questMoveNote(def),
    waitMs,
  };
}

/**
 * The one offer the familiar should deliver now, honouring the 5-minute
 * spacing (emergencies skip it) and the turn_off_quests buff. Returns null
 * while waiting; `{ waiting: ms }` tells the caller when to look again.
 */
export function nextQuestOffer(questState, pc = null, ctx = {}) {
  const offers = ensureQuestOfferState(questState);
  // G225: offers already made wait in the quest log (QuestsDialog.as 131-138,
  // 335-360); like quests_offer, only the 5-minute spacing holds the next one.
  if (asSet(ctx.buffs).has('turn_off_quests')) return null;
  const pending = pendingQuestOffers(questState, pc, ctx);
  if (!pending.length) return null;
  const now = Number(ctx.now ?? Date.now());
  const head = pending[0];
  const elapsed = now - offers.lastOfferAt;
  if (!head.emergency && offers.lastOfferAt && elapsed < OFFER_INTERVAL_MS) {
    return { waiting: OFFER_INTERVAL_MS - elapsed, classTsid: head.classTsid };
  }
  return offerCard(head);
}

/**
 * NPC talk (getAvailableQuests): quests this NPC can offer now, plus active
 * quests that can be turned in to it.
 */
export function npcQuestOffers(questState, npcClass, pc = null, ctx = {}) {
  const offers = ensureQuestOfferState(questState);
  // #1097: a giver asked first lets go of a failure that has no way back (the sync does it too).
  releaseStuckFailedQuests(questState, ctx.now ?? Date.now());
  const npcCtx = { ...ctx, npc: npcClass };
  const offered = [];
  for (const def of Object.values(getQuestCatalog())) {
    if (offers.declined[def.classTsid]) continue;
    const trigger = eligibleTrigger(def, questState, pc, npcCtx, { npc: true });
    if (trigger) offered.push(offerCard({ def, trigger, emergency: !!def.isEmergency }));
  }
  const completable = [];
  for (const id of Object.keys(questState.active || {})) {
    const def = getQuestCatalog()[id];
    if (!def || !(def.endNpcs || []).some((npc) => npcMatches(npc, npcClass))) continue;
    if (requirementsComplete(questState, def)) completable.push({ classTsid: id, def, turnIn: 'npc' });
  }
  return { offered, completable };
}

/**
 * Offers made and not yet accepted or declined, oldest first: the quest log's
 * "You have N new quests" (QuestManager.getUnacceptedQuests; QuestsDialog.as
 * updateCountToast 241-252). Emergencies are flagged; they pop on the street.
 */
export function waitingOffers(questState) {
  const offers = ensureQuestOfferState(questState);
  const catalog = getQuestCatalog();
  return Object.entries(offers.offered)
    // Ticket 21: an offer for a quest already done (and not repeatable) is stale: it could never be accepted.
    .filter(([id]) => catalog[id] && !questState.active?.[id] && !((questState.completed || []).includes(id) && !catalog[id].isRepeatable))
    .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))
    .map(([id, at]) => ({ classTsid: id, def: catalog[id], offeredAt: at, emergency: !!catalog[id].isEmergency }));
}

/** The offer card for a quest already offered (opened again from the quest log). */
export function questOfferCard(classTsid) {
  const def = getQuestCatalog()[classTsid];
  return def ? offerCard({ def, trigger: null, emergency: !!def.isEmergency }) : null;
}

/** Queue a quest for familiar delivery (chain offers use this). */
export function enqueueQuestOffer(questState, classTsid) {
  const offers = ensureQuestOfferState(questState);
  if (classTsid && !offers.queue.includes(classTsid)) offers.queue.push(classTsid);
  return offers.queue;
}

/** The familiar has presented this offer; starts the 5-minute spacing. */
export function markOffered(questState, classTsid, now = Date.now()) {
  const offers = ensureQuestOfferState(questState);
  offers.offered[classTsid] = now;
  offers.lastOfferAt = now;
  offers.queue = offers.queue.filter((id) => id !== classTsid);
  return offers;
}

/**
 * Set an offer aside. Familiar offers stay in the log to be started and are
 * not offered again (putOffOffer, G229; saves from before G229 may hold
 * declined quests that are not startable: the log accepts those); NPC offers
 * are simply dropped so the NPC asks next time.
 */
export function declineOffer(questState, classTsid, now = Date.now(), { source = 'familiar' } = {}) {
  const offers = ensureQuestOfferState(questState);
  delete offers.offered[classTsid];
  offers.queue = offers.queue.filter((id) => id !== classTsid);
  if (source !== 'npc') offers.declined[classTsid] = now;
  return { ok: true, status: questStatus(questState, classTsid) };
}

/**
 * G229: can this offer be put off? quest.js get_status 1094/1105: only a quest
 * with onStarted (catalog needsStart) offers "Not right now" (value accept).
 */
export function offerCanWait(def) {
  return Boolean(def?.needsStart);
}

/**
 * "Not right now" on a startable familiar offer: the quest goes in the log,
 * not started (main.js 6041: accept without restartQuest). Refused for a
 * quest that cannot be started later; its card has only the accept button.
 */
export function putOffOffer(questState, classTsid, now = Date.now()) {
  const def = getQuestCatalog()[classTsid];
  if (!def) return { ok: false, reason: 'unknown' };
  if (!offerCanWait(def)) return { ok: false, reason: 'not_startable' };
  if (questState.active?.[classTsid]) return { ok: false, reason: 'already_active' };
  return declineOffer(questState, classTsid, now);
}

/** Put-off familiar offers, for the quest log's "Try it" rows (G229). */
export function listDeclinedOffers(questState) {
  const offers = ensureQuestOfferState(questState);
  const catalog = getQuestCatalog();
  return Object.entries(offers.declined)
    .sort((a, b) => a[1] - b[1])
    .map(([id, at]) => ({ classTsid: id, def: catalog[id], declinedAt: at }))
    .filter((row) => row.def);
}

function addTo(inv, classTsid, count, ctx) {
  if (!inv || !classTsid || !count) return;
  if (typeof ctx.addItem === 'function') ctx.addItem(inv, classTsid, count);
  else inv[classTsid] = (Number(inv[classTsid]) || 0) + count;
}
function removeFrom(inv, classTsid, count, ctx) {
  if (!inv || !classTsid || !count) return false;
  if (typeof ctx.removeItem === 'function') return ctx.removeItem(inv, classTsid, count) !== false;
  const have = Number(inv[classTsid]) || 0;
  if (have < count) return false;
  inv[classTsid] = have - count;
  return true;
}

/**
 * Accept an offered, declined, or NPC-offered quest. Repeatable completed
 * quests restart (startQuestRepeat). Gives doProvided items, starts the timer
 * of timed quests, and pre-fills item requirements / acquired_ flags.
 */
export function acceptOffer(questState, classTsid, ctx = {}) {
  const offers = ensureQuestOfferState(questState);
  const def = getQuestCatalog()[classTsid];
  if (!def) return { ok: false, reason: 'unknown' };
  const now = Number(ctx.now ?? Date.now());
  const wasDone = (questState.completed || []).includes(classTsid);
  if (wasDone && !def.isRepeatable) return { ok: false, reason: 'already_completed' };
  let result;
  if (wasDone) {
    // Keep completed intact while the repeat runs so mid-run saves or abandons never drop the
    // player's permanent quest total; assignQuest refuses completed ids, so mask only for its call.
    const savedCompleted = questState.completed;
    questState.completed = savedCompleted.filter((id) => id !== classTsid);
    try {
      result = assignQuest(questState, classTsid, { ignorePrereq: true });
    } finally {
      questState.completed = savedCompleted;
    }
    if (result.ok) offers.repeats[classTsid] = (offers.repeats[classTsid] || 0) + 1;
  } else {
    result = assignQuest(questState, classTsid, { ignorePrereq: true });
  }
  if (!result.ok) {
    return { ok: false, reason: result.reason };
  }
  delete offers.offered[classTsid];
  delete offers.declined[classTsid];
  delete offers.failed[classTsid];
  delete offers.failRepeat[classTsid];
  delete offers.distinct[classTsid];
  // Quests this engine handed out; legacy story/starter quests keep their own
  // progress path and are skipped by managedOnly routing.
  offers.managed[classTsid] = now;
  offers.queue = offers.queue.filter((id) => id !== classTsid);
  const given = [];
  for (const item of def.giveItems || []) {
    addTo(ctx.inv, item.classTsid, item.count, ctx);
    given.push({ ...item });
  }
  if (def.timer?.durationSec) {
    offers.timers[classTsid] = { startedAt: now, endsAt: now + def.timer.durationSec * 1000 };
  } else {
    delete offers.timers[classTsid];
  }
  const quest = questState.active[classTsid];
  if (ctx.inv) {
    for (const req of def.requirements || []) {
      if (req.type === 'flag' && req.name.startsWith('acquired_') && countIn(ctx.inv, req.name.slice(9), ctx) > 0) {
        quest.progress[req.name] = 1;
      }
    }
  }
  // G456: onAccepted hooks that set a flag when you accept where it would be set (jump_in_hole.js 61-65).
  for (const [flag, streets] of Object.entries(ACCEPT_LOCATION_FLAGS[classTsid] || {})) {
    if (streets.includes(String(ctx.streetTsid || '')) && (def.requirements || []).some((req) => req.name === flag)) {
      quest.progress[flag] = 1;
    }
  }
  if (classTsid === GIANT_QUEST) creditGiantsGiven(questState, ctx.giantsGiven);
  if (ctx.inv) syncItemRequirements(questState, ctx.inv, { ...ctx, only: classTsid, silent: true });
  // onAccept -> checkCompletion: already-held items (or no requirements) complete it at once.
  const completable = requirementsComplete(questState, def)
    ? [{ classTsid, def, turnIn: turnInKind(def) }]
    : [];
  return { ok: true, reason: wasDone ? 'repeat' : 'accepted', quest, def, given, completable };
}

/* ------------------------------------------------------------------ */
/* Routing table                                                        */
/* ------------------------------------------------------------------ */

/**
 * Every requirement counter/flag a solo quest uses, the remake event that
 * should advance it, and the system that has to emit that event. Events use
 * the same `group:label` shape as js/achievements.js. `{a}`/`{b}` are
 * placeholders shared by the event and counter templates.
 *   distinct: count each label once per quest run (GSJS stored a hash);
 *     'animal' takes the label from the event's detail ({ animal }, the
 *     street animal's key), counting as usual when an event has none
 *   minAmount: flag only when one event carries at least this amount
 *   whileQuests: the event counts only while one of these quests is active
 *     (the source's getQuestStatus(...) == 'todo' guard before quests_inc_counter)
 *   after: the event counts only once an event matching this template has
 *     come during the same quest run (afterStreets: and only if that earlier
 *     event came on one of these streets, ctx.streetTsid)
 *   whenProgress: { counter: n } the event counts only while the same quest
 *     already holds at least n of each named counter (quests_get_counter guards)
 *   perEvent: each event adds 1, whatever amount it carries
 *   threshold: per label, the amounts are summed over the quest run and the
 *     counter goes up by 1 the first time a label's sum reaches this
 */
/**
 * The Seam Streets (locations/location.js:540, G-prefixed): only a first visit
 * to one of them counts visit_seam_street for explore_the_seams (G158).
 */
export const SEAM_STREETS = Object.freeze([
  'GDOC74759ST2IG1', 'GDOB5HTH1ID2MTL', 'GCR14T7ECHM18G8', 'GDOHDJ84BST2UI2', 'GTJ1KL16N2O13T2',
  'GHVDIELDQQ7228K', 'GTJ1KOM8N2O1EFS', 'GM11E7ODKHO1QJE', 'GCR1516SFHM122V', 'GDOSHD9J6NT2HUJ',
]);

/**
 * G456: the two Great Hole streets (locations/location.js 524-526, quests/jump_in_hole.js
 * onAccepted 61-65), production L ids and their archived G aliases.
 */
export const GREAT_HOLE_STREETS = Object.freeze(['LM410EP19KL55', 'LLI2VDR4JRD1AEG', 'GM410EP19KL55', 'GLI2VDR4JRD1AEG']);

/**
 * Tend to Your Community's "Visit the Herb Gardens" (locations/location.js 546-551): entering any of
 * the quest's eight streets (quests/tend_to_your_community.js `locations`: the three Herb Gardens,
 * Pahsmeq Diggs, Kitkaa Carom, Heckes, Naatamo Way, Kaiya Kit), production L ids and their G aliases.
 * The source also asked for the one street onCreate meant to choose, but its loop read the wrong
 * variable and chose none (113-121), so any of the eight counts here.
 */
const HERB_GARDEN_TAILS = ['A95U14319524O9', 'A97L62229522GS', 'A99U5PI39524GN', 'HV17T973F42GEP', 'TJ13TRDHKV1970', 'TJ1013E97K17P1', 'IFN3FI0TNU10PS', 'HFR1N2PUMI2C7A'];
export const HERB_GARDEN_STREETS = Object.freeze(HERB_GARDEN_TAILS.flatMap((t) => [`L${t}`, `G${t}`]));

/** G460: players/inc_stores.js 99 generic_bag_classes; a purchase of any counts generic_bag_purchased (224-225). */
export const GENERIC_BAG_CLASSES = Object.freeze([
  'bag_generic', 'bag_generic_blue', 'bag_generic_gray', 'bag_generic_green', 'bag_generic_pink',
  'bag_bigger', 'bag_bigger_blue', 'bag_bigger_gray', 'bag_bigger_green', 'bag_bigger_pink',
]);

/**
 * G457: the 18 Aranna streets where a Purple Flower munch marks the buff
 * complete_purple_journey (items/purple_flower.js 296-298); L ids and G aliases.
 */
const PURPLE_JOURNEY_L = [
  'LHV2547JP9B2AG0', 'LHV253Q5BLA2TTI', 'LHVGSE15MQA2OGE', 'LHVLG51LV6B22AO', 'LHVM1R8OA7B2IRT', 'LHVMF8SSJ7B2DV2',
  'LHV2SR7FENA29JQ', 'LHVMK86NP7B26E6', 'LHV245SVALA2ST5', 'LHV4U509S9B2MRV', 'LHV254FHBLA2F5N', 'LHV1HO45PQA2QJS',
  'LHVHMCSV0QA2JET', 'LHVM50PPD7B2EEU', 'LHVII3H61QA2C21', 'LHV1HKHRSKA2CR9', 'LHVPJPLE4TA27LD', 'LHVFUCU92TA26BJ',
];
export const PURPLE_JOURNEY_STREETS = Object.freeze([...PURPLE_JOURNEY_L, ...PURPLE_JOURNEY_L.map((id) => `G${id.slice(1)}`)]);

/** G470: Wintry Place (locations/location.js onPlayerExit 791), L ids and G aliases (js/meditation.js WINTRY_PLACE_TSIDS). */
export const WINTRY_PLACE_STREETS = Object.freeze([
  'LM413ATO8PR54', 'LLI11ITO8SBS6', 'LM11E7ODKHO1QJE', 'GM413ATO8PR54', 'GLI11ITO8SBS6', 'GM11E7ODKHO1QJE',
]);

/** Quest onAccepted hooks that set a flag by where you stand: { quest: { flag: [street tsids] } }. */
export const ACCEPT_LOCATION_FLAGS = Object.freeze({
  jump_in_hole: Object.freeze({ find_ix_hole: GREAT_HOLE_STREETS }),
});

export const COUNTER_ROUTES = Object.freeze([
  // animals (animal-kinship.js; emitted via worldVerbAchievementCounters)
  { system: 'animals', counter: 'piggies_petted', event: 'npc_piggy:pet' },
  { system: 'animals', counter: 'meats_collected_from_pigs', event: 'npc_piggy:nibble' },
  // G277: each Butterfly counts once per quest run (npc_butterfly.js 1139-1142 and 1286-1291 keep
  // pc.butterflies_massaged / pc.butterflies_milked by tsid; the quests' onComplete_custom clear them).
  // Both counters move only while their own quests are todo (npc_butterfly.js 1139, 1286).
  { system: 'animals', counter: 'butterflies_massaged', event: 'npc_butterfly:massage', distinct: 'animal', whileQuests: ['animalkinship_massage_butterflies'] },
  // Aranna Scramble (rannacramble) is a whileQuest too: its own offer comes only once master_milker is
  // done, so with GSJS's two alone its milk row could never move (2026-11-25 quest audit; GSJS offered
  // the Scramble nowhere, the remake's offer trigger is its own).
  { system: 'animals', counter: 'butterflies_milked', event: 'npc_butterfly:milk', distinct: 'animal', whileQuests: ['animalkinship_milk_butterflies', 'master_milker', 'rannacramble'] },
  { system: 'animal-kinship', counter: 'piggy_nibble_max_reward', event: 'animal_max_reward:npc_piggy' },
  { system: 'animal-kinship', counter: 'butterfly_milk_max_reward', event: 'animal_max_reward:npc_butterfly' },
  { system: 'animal-kinship', counter: 'chicken_squeeze_max_reward', event: 'animal_max_reward:npc_chicken' },
  { system: 'animal-kinship', counter: 'chicken_music_block', event: 'skill_package_drop:npc_chicken' },
  { system: 'animal-naming', counter: 'piggies_named', event: 'animals_named:npc_piggy' },
  { system: 'animal-naming', counter: 'butterflies_named', event: 'animals_named:npc_butterfly' },
  { system: 'herdkeeping', counter: 'pigs_hogtied', event: 'npc_piggy:hogtie' },
  { system: 'piggy-plops', counter: 'plops_inspected', event: 'plop:inspect' },
  // trees (trant-care.js, trants.js, woodcutting.js)
  { system: 'trant-care', counter: 'trees_watered', event: 'trants_watered:{a}' },
  // G469: wood_tree.js 984-994 / wood_tree_enchanted.js 974-984 count trees_watered and trees_petted
  // too; game.js sends a Wood Tree's care as its `<class>:<verb>` (trants_watered is living trees only,
  // and solo-feats.js counts wood_tree:water and trants_watered:* each, so no second event).
  { system: 'trant-care', counter: 'trees_watered', event: 'wood_tree:water' },
  { system: 'trant-care', counter: 'trees_watered', event: 'wood_tree_enchanted:water' },
  { system: 'trant-care', counter: 'trees_petted', event: 'wood_tree:pet' },
  { system: 'trant-care', counter: 'trees_petted', event: 'wood_tree_enchanted:pet' },
  { system: 'trant-care', counter: 'trees_petted', event: 'trants_petted:{a}' },
  { system: 'trant-care', counter: 'heal_trant', event: 'trants_healed:{a}' },
  { system: 'trants', counter: 'trant_harvest_{a}', event: 'trants_harvested:{a}' },
  { system: 'trants', counter: 'fruit_tree_harvested', event: 'trants_harvested:trant_fruit' },
  { system: 'trants', counter: 'bubble_tree_harvested', event: 'trants_harvested:trant_bubble' },
  { system: 'trants', counter: 'spice_tree_harvested', event: 'trants_harvested:trant_spice' },
  { system: 'trants', counter: 'harvest_bonus_{a}', event: 'trants_super_harvested:{a}' },
  { system: 'woodcutting', counter: 'harvest_max_wood_tree', event: 'trants_super_harvested:wood_tree' },
  { system: 'trants', counter: 'gardening_harvest_last_egg_plant', event: 'trants_harvested_last:trant_egg' },
  // making (making.js)
  { system: 'making', counter: '<make requirement>', event: 'making_recipe:{a}', note: '{a} = recipes.json key (or make:<recipeId>)' },
  { system: 'making', counter: 'make_potions', event: 'making_tool:cauldron' },
  { system: 'making', counter: 'different_potions_made', event: 'making_tool_output:cauldron:{a}', distinct: true },
  { system: 'making', counter: 'make_hooch', event: 'making_tool:still' },
  { system: 'making', counter: 'make_teleportation_script', event: 'making_recipe:teleportation_script' },
  { system: 'making', counter: 'different_beans_seasoned', event: 'making_tool_output:bean_seasoner:{a}', distinct: true },
  // mining / refining (mining.js)
  { system: 'mining', counter: 'mining', event: '{a}:mine' },
  { system: 'mining', counter: 'mining_clear_rock', event: 'rocks_depleted:{a}' },
  { system: 'mining', counter: 'ore_crushed', event: 'ore_crushed' },
  { system: 'mining', counter: 'refined_{a}', event: 'ore_refined:{a}' },
  // G442: smelter.js 563-571 sets the flag when one smelt makes 20 or more ingots (makingUnitQuestEvents).
  { system: 'mining', counter: '100_metal_smelted', event: 'metal_smelted', minAmount: 100 },
  { system: 'help-mine', counter: 'help_mine', event: 'help_mine', note: 'mining a rock a companion is working (include/mining.js 501-505)' },
  // gardens + herbs (garden.js)
  { system: 'garden', counter: 'garden_harvest_{a}', event: 'garden_harvest:{a}' },
  // include/garden.js 514: onions_harvested counts num + bonus_items (the Super Harvest too).
  { system: 'garden', counter: 'onions_harvested', event: 'onions_harvested' },
  { system: 'garden', counter: 'super_harvest_herb', event: 'herb_super_harvest:{a}' },
  { system: 'garden', counter: 'seeds_extracted', event: 'herb_seeds_extracted:{a}' },
  // G444: include/garden.js 390-392 and 537-541: these two count only once the quest holds 6 seeds
  // (and 6 planted); each planting or harvest adds 1.
  { system: 'garden', counter: 'herb_seeds_planted_shucks', event: 'herb_seed_planted:{a}', whenProgress: { seeds_extracted: 6 }, perEvent: true },
  { system: 'garden', counter: 'harvest_herb_shucks', event: 'herb_harvest:{a}', whenProgress: { seeds_extracted: 6, herb_seeds_planted_shucks: 6 }, perEvent: true },
  { system: 'garden', counter: 'yellow_crumb_flower_planted', event: 'herb_seed_planted:herb_seed_yellow_crumb_flower' },
  { system: 'garden', counter: 'silvertongue_planted', event: 'herb_seed_planted:herb_seed_silvertongue' },
  { system: 'garden', counter: 'harvest_herb_gardens', event: 'herb_harvest:{a}' },
  // soil / patches (no remake system yet)
  { system: 'soil', counter: 'dig_dirt', event: 'soil_dug:earth' },
  { system: 'soil', counter: 'dig_loam', event: 'soil_dug:loam' },
  { system: 'soil', counter: 'patches_tended', event: 'patch:tend' },
  // G466 / G462 / G465: a Dark Patch runs the same tend, drop and plant (items/patch_dark.js 712, 435, 760).
  { system: 'soil', counter: 'patches_tended', event: 'patch_dark:tend' },
  { system: 'soil', counter: 'patch_music_block', event: 'skill_package_drop:patch' },
  { system: 'soil', counter: 'patch_music_block', event: 'skill_package_drop:patch_dark' },
  { system: 'soil', counter: 'beans_planted', event: 'patch:plant' },
  { system: 'soil', counter: 'beans_planted', event: 'patch_dark:plant' },
  // G458: patch.js 781-782 pols_is_owner: a plant on your own yard (quest-offers-feature onEvent).
  { system: 'soil', counter: 'pol_beans_planted', event: 'patch:plant_home' },
  { system: 'soil', counter: 'seedlings_petted', event: 'patch_seedling:pet' },
  { system: 'soil', counter: 'seedlings_fully_petted', event: 'patch_seedling:grown' },
  { system: 'soil', counter: 'hub_plant_beans', event: 'hub_bean_planted:{a}', distinct: true },
  // G446: features/quest-offers-feature.js homeTreesGrown, each yard tree once while the quest is open.
  { system: 'soil', counter: 'pol_trants_fully_grown', event: 'home_trant_grown:{a}', distinct: true },
  // shrines / favor (shrines.js)
  { system: 'shrines', counter: 'shrine_donated_{a}', event: 'shrines_donated:{a}' },
  { system: 'shrines', counter: 'donate_giants', event: 'shrines_donated:{a}', distinct: true },
  // G436 (items/include/shrines.js 510-518, 569-603): favor_earned is the favor that landed (actual_favor),
  // favor_daily what fit in that Giant's daily cap (betterlearning_favor_add: 23 with one Giant counts it),
  // favor_offered the uncapped 10 percent, powder included (Whole Lotta Love's earned_favor_<giant>).
  { system: 'shrines', counter: 'favor_points', event: 'favor_earned:{a}' },
  { system: 'shrines', counter: 'earned_favor_{a}', event: 'favor_offered:{a}' },
  { system: 'shrines', counter: 'favor_unique_shrines', event: 'favor_daily:{a}', threshold: 23 },
  { system: 'shrines', counter: 'emblems_acquired', event: 'emblems_acquired:{a}' },
  { system: 'shrines', counter: 'icons_created', event: 'emblems_iconized:{a}' },
  { system: 'shrines', counter: 'primary_giant_spend_mad_favor', event: 'favor_spent:primary_large' },
  { system: 'shrines', counter: 'spend_enormous_favor', event: 'favor_spent:huge' },
  // G454 / G455: shrines.js 608-609 and 626-629 (the Giant matters): shrine_item_donated:<giant>:<item>.
  { system: 'shrines', counter: 'lemburgers_donated', event: 'shrine_item_donated:lem:lemburger' },
  { system: 'shrines', counter: 'cocktail_shaker_donated', event: 'shrine_item_donated:friendly:cocktail_shaker' },
  { system: 'shrines', counter: 'awesome_pot_donated', event: 'shrine_item_donated:pot:awesome_pot' },
  // G453: npc_shrine_grendaline.js 496-529 slather (features/quest-verbs-feature.js).
  { system: 'shrines', counter: 'jellisacs_slathered', event: 'shrine_slathered:grendaline' },
  { system: 'shrines', counter: 'super_harvest_jellisac', event: 'jellisac:super_harvest' },
  // inventory / items
  { system: 'inventory', counter: 'acquired_{a}', event: 'in_inventory:{a}', note: 'any item gained; also pre-set on accept' },
  { system: 'food', counter: 'beers_drank', event: 'beer:drink' },
  { system: 'food', counter: 'drink_creamy_martini', event: 'creamy_martini:drink' },
  // G457: the flag is set as the Purple Flower buff ends (catalog_buffs.js 1942), if the munch was in Aranna.
  { system: 'food', counter: 'purple_journey_munch', event: 'buff_expired:purple_flower', after: 'purple_flower:use', afterStreets: PURPLE_JOURNEY_STREETS },
  // vendors (vendor.js)
  // G460: any of the ten generic bag classes (inc_stores.js 99, 224-225).
  { system: 'vendor', counter: 'generic_bag_purchased', event: 'vendor_bought:{a}', a: GENERIC_BAG_CLASSES },
  { system: 'vendor', counter: '{a}_sold', event: 'vendor_sold:{a}' },
  // tools (tools.js)
  { system: 'tools', counter: 'tinkertool_repair', event: 'tool_repaired:{a}' },
  { system: 'tools', counter: 'tinkertool_repaired', event: 'tool_repaired:tinkertool' },
  { system: 'tools', counter: 'tinkertool_15s_repair', event: 'tool_repaired_long:{a}' },
  { system: 'tools', counter: 'tool_broke_{a}', event: 'tool_broke:{a}' },
  // skills (skills.js)
  { system: 'skills', counter: 'learn_skill', event: 'skill_learned:{a}' },
  // travel / teleportation (travel.js, map)
  { system: 'travel', counter: 'map_dest_reached', event: 'map_destination_reached' },
  // G461: every entry counts each seam once per quest run (explore_the_seams.js isNewVisit 66-76), not only a first visit.
  { system: 'travel', counter: 'visit_seam_street', event: 'street_entered_tsid:{a}', a: SEAM_STREETS, distinct: true, note: 'seam streets only (locations/location.js:540)' },
  // G456: the street label is "The Great Hole to Ix" (location.js 524-526 checks the tsid).
  { system: 'travel', counter: 'find_ix_hole', event: 'street_entered_tsid:{a}', a: GREAT_HOLE_STREETS },
  { system: 'travel', counter: 'find_ix_hole', event: 'street_entered:the_great_hole_to_ix' },
  // #2313: require finding the hole first so climbing UP from Ix into Groddle Forest does not satisfy "Jump in".
  { system: 'travel', counter: 'find_groddle_ladder', event: 'street_entered:groddle_ladder', whenProgress: { find_ix_hole: 1 } },
  { system: 'travel', counter: 'arrive_at_neva_neva', event: 'street_entered:neva_neva' },
  { system: 'travel', counter: 'arrive_at_ajaya_bliss', event: 'street_entered:ajaya_bliss' },
  { system: 'travel', counter: 'go_to_eastwest_spice', event: 'street_entered:eastwest_spice' },
  // The streets' names never slug to "herb_gardens"; location.js 546 checks the tsid.
  { system: 'travel', counter: 'visit_herb_gardens', event: 'street_entered_tsid:{a}', a: HERB_GARDEN_STREETS },
  { system: 'teleportation', counter: 'teleportation_count', event: 'teleported' },
  { system: 'teleportation', counter: 'teleport_between_zones', event: 'teleported_between_zones' },
  { system: 'teleportation', counter: 'teleportation_point_in_xalanga', event: 'teleport_point_set:xalanga' },
  { system: 'teleportation', counter: 'teleport_to_xalanga', event: 'teleported_to:xalanga' },
  // social stand-ins (emotional-bear.js with local companions; mailbox.js)
  { system: 'emotional-bear', counter: 'players_mooned', event: 'players_mooned' },
  { system: 'emotional-bear', counter: 'players_garlic_kissed', event: 'players_garlic_kissed', note: 'kiss while under the garlic buff' },
  // G459: a garlic kiss of a street companion (game.js runEmotionalBearAction), each companion once.
  { system: 'emotional-bear', counter: 'players_garlic_kissed', event: 'companion_garlic_kissed:{a}', distinct: true },
  { system: 'emotional-bear', counter: 'hugs_{a}', event: 'emotional_bear_hug:{a}' },
  { system: 'mailbox', counter: 'mail_packages_sent', event: 'mail_sent' },
  // G447: street_spirit.js 205-206, features/quest-verbs-feature.js (one of each cubimal, kept by the verb).
  { system: 'cubimals', counter: 'npcs_given_cubimals', event: 'cubimal_given:{a}' },
  // quoins / meditation / misc
  { system: 'quoins', counter: 'quoins_collected', event: 'quoins_collected' },
  { system: 'meditation', counter: 'meditation_time', event: 'meditation_seconds' },
  { system: 'meditation', counter: 'wintry_place_meditation', event: 'meditation_seconds_wintry' },
  { system: 'meditation', counter: 'meditation_24_mood_energy', event: 'meditation_gain_24' },
  { system: 'meditation', counter: 'meditation_mood_50', event: 'meditation_mood_50' },
  { system: 'remote-herdkeeping', counter: 'meat_collector_full', event: 'meat_collector:full' },
  { system: 'remote-herdkeeping', counter: 'butterfly_milker_full', event: 'butterfly_milker:full' },
  { system: 'bog', counter: 'peat_bog_fully_harvested', event: 'peat_bog:emptied' },
  // G443: engineering_assemble_machine.js 65-89: a full assembly, then (Austin 2026-11-29, as Glitch) the stand
  // folded at the end (machine_stand.js 496-501, 804-809 onDisassembled; 83-90 checks the run's assembly), in the 2-minute run.
  { system: 'engineering', counter: 'machine_shop_pit_stop_complete', event: 'machine_stand_folded', after: 'machines_assembled:{b}' },
  { system: 'baqala', counter: 'organelles_found', event: 'dust_trap:organelle' },
  { system: 'hell', counter: 'jump_hell_hole', event: 'hell_hole_jumped' },
  { system: 'hell', counter: 'buy_wotd', event: 'vendor_bought:wine_of_the_dead' },
  { system: 'hell', counter: 'drink_wotd', event: 'wine_of_the_dead:drink' },
  { system: 'story', counter: 'return_to_spirit', event: 'street_spirit:talk' },
  { system: 'story', counter: 'quest_manor_mystery_done', event: 'note_manor_mystery:solve' },
  { system: 'story', counter: 'treasure_1', event: 'treasure_map_1:dig' },
  // sparkly_of_interest_2 / _4: the chunks mined (game.js, a Sparkly rock's take) or ground
  // (makingUnitQuestEvents) on that street, counted on the row to 100 (build-quests.mjs
  // REQUIREMENT_COUNTS; #671: as hidden sums behind 0/1 flags the row stood still). Nothing in GSJS
  // ever set these flags: the counting is the remake's.
  { system: 'mining', counter: 'mine_100_sparkly_while_in_neva_neva', event: 'sparkly_mined_in:neva_neva' },
  { system: 'mining', counter: 'grind_100_chunks_of_sparkly_in_neva_neva', event: 'sparkly_ground_in:neva_neva' },
  { system: 'mining', counter: 'mine_100_sparkly_in_ajaya_bliss', event: 'sparkly_mined_in:ajaya_bliss' },
  { system: 'mining', counter: 'grind_100_chunks_of_sparkly_in_ajaya_bliss', event: 'sparkly_ground_in:ajaya_bliss' },
  // #1351 (idea I498): camera / snap quests (js/snap-subjects.js, features/snaps-feature.js).
  { system: 'snaps', counter: 'snap_self', event: 'snap:self' },
  { system: 'snaps', counter: 'snap_home_interior', event: 'snap:home_interior' },
  { system: 'snaps', counter: 'snap_hub_{a}', event: 'snap_hub:{a}' },
  { system: 'snaps', counter: 'snap_animal_qrazy', event: 'snap:animal_qrazy' },
  { system: 'snaps', counter: 'snap_omg_bacon', event: 'snap:omg_bacon' },
  { system: 'snaps', counter: 'snap_subject_{a}', event: 'snap_subject:{a}' },
  { system: 'snaps', counter: 'snap_dead_naraka', event: 'snap:dead_naraka' },
  // Last: every successful verb on an item also counts as VERB:<class>:<verb>
  // (items/item.js notifyVerb), e.g. npc_batterfly:feed, beer:drink.
  { system: 'verbs', counter: 'VERB:{a}:{b}', event: '{a}:{b}', note: 'generic item verb' },
]);

/**
 * What game.js emits today (verified by grep of applyAchievementProgress /
 * applyQuestProgress call sites). Values restrict a placeholder.
 */
export const EMITTED_EVENTS = Object.freeze([
  { event: 'npc_piggy:{a}', a: ['pet', 'nibble'] },
  { event: 'npc_chicken:{a}', a: ['squeeze'] },
  { event: 'npc_butterfly:{a}', a: ['massage', 'milk'] },
  { event: 'trants_petted:{a}' },
  { event: 'trants_watered:{a}' },
  { event: 'trants_harvested:{a}', a: ['trant_fruit', 'trant_egg', 'trant_bean', 'trant_bubble', 'trant_spice', 'trant_gas', 'wood_tree', 'wood_tree_enchanted', 'paper_tree'], note: 'wood and paper from worldVerbQuestEvents and resource-nodes.js questEvents (G439)' },
  // 2026-10-28: tree, making, garden, soil and shrine quest events (see each route above).
  { event: 'trants_super_harvested:{a}', note: 'living-tree Super Harvest; a Wood Tree harvested at maturity 6 (G450)' },
  { event: 'trants_harvested_last:trant_egg', note: 'the last egg off an Egg Plant (G452)' },
  { event: 'trants_healed:{a}', note: 'a tend that lands with both pet and water (G449)' },
  { event: 'ore_crushed', note: 'grinder crush, not barnacle (G441)' },
  { event: 'ore_refined:{a}' },
  { event: 'metal_smelted', note: 'amount 100 at the 20th ingot of one batch (G442)' },
  { event: 'sparkly_mined_in:{a}', note: 'game.js: a Sparkly rock mined, the chunks taken, by the street name' },
  { event: 'sparkly_ground_in:{a}', note: 'makingUnitQuestEvents: Sparkly fed to a grinder, by the street name' },
  { event: 'machines_assembled:{a}' },
  { event: 'machines_disassembled:{a}' },
  { event: 'machine_stand_folded', note: 'a Machine Stand folded (its Disassemble; a bag Disassemble too): Machine Shop Pit Stop\'s end' },
  { event: 'herb_super_harvest:{a}' },
  { event: 'herb_seeds_extracted:{a}' },
  { event: 'herb_seed_planted:{a}' },
  { event: 'soil_dug:{a}', a: ['earth', 'loam'] },
  { event: 'patch:plant_home' },
  { event: 'home_trant_grown:{a}' },
  { event: 'favor_earned:{a}' },
  { event: 'favor_daily:{a}' },
  { event: 'favor_offered:{a}' },
  { event: 'shrine_item_donated:{a}:{b}' },
  { event: 'shrine_slathered:grendaline' },
  { event: 'buff_expired:{a}' },
  { event: 'street_entered_tsid:{a}' },
  { event: 'tool_broke:{a}' },
  { event: 'tool_repaired_long:{a}' },
  { event: 'players_garlic_kissed' },
  { event: 'companion_garlic_kissed:{a}' },
  { event: 'cubimal_given:{a}', note: 'features/quest-verbs-feature.js Give a cubimal to (G447)' },
  { event: 'meditation_seconds_wintry', note: 'js/meditation.js on the Wintry Place streets (features/meditation-feature.js)' },
  { event: 'trants_fruit_harvested:{a}' },
  { event: 'making_tool:{a}' },
  { event: 'shrines_donated:{a}' },
  { event: 'emblems_acquired:{a}' },
  { event: 'favor_spent:primary_large', note: 'game.js shrine Learn Faster? spend: 997+ favor with the skill\'s primary Giant (shrines.js spend_points)' },
  { event: 'favor_spent:huge', note: 'game.js shrine Learn Faster? spend: 1,511+ favor with any Giant' },
  { event: 'in_inventory:{a}', note: 'every pack gain (quest-offers feature diff)' },
  { event: 'contraband_delivered', note: 'features/smuggling-feature.js sets it when the contact takes the box' },
  { event: 'cultivate_tower', note: 'features/home-tower-feature.js on cultivating the Tower' },
  { event: 'build_tower', note: 'features/home-tower-feature.js when the Tower project finishes' },
  { event: 'hell_hole_jumped', note: 'features/hell-feature.js on arriving in Mahatam Audarika (G163)' },
  { event: 'map_destination_reached', note: 'features/map-routes-feature.js on entering a route destination (locations/location.js 310-313 map_dest_reached; G177, G192)' },
  { event: 'help_mine', note: 'features/help-mine-feature.js when your swing lands on a rock a companion was already mining (G207)' },
  // game.js emitGameEvent (2026-10-19)
  { event: '{a}:{b}', note: 'every successful world verb and pack use' },
  { event: 'rocks_depleted:{a}' },
  { event: 'making_recipe:{a}' },
  { event: 'making_tool_output:{a}:{b}' },
  { event: 'vendor_bought:{a}' },
  { event: 'vendor_sold:{a}' },
  { event: 'skill_learned:{a}' },
  { event: 'tool_repaired:{a}' },
  { event: 'garden_harvest:{a}' },
  { event: 'onions_harvested', note: 'quest-offers.js gardenPlotEvents: Onions picked, the Super Harvest bonus included' },
  { event: 'herb_harvest:{a}' },
  { event: 'mail_sent' },
  { event: 'street_first_visit:{a}' },
  { event: 'street_entered:{a}' },
  { event: 'cubimals_freed:{a}' },
  { event: 'musicblocks_played:{a}' },
  { event: 'crab_tunes_heard', note: 'G1245 (ours): a crab heard a tune from you (features/crabs-feature.js onListen); Tunes for Crabs counts it' },
  { event: 'gentle_island_finished', note: 'ours (Austin 2026-11-28): the tutorial ended during Back to Gentle Island (features/newxp-feature.js replayDone); the quest counts it' },
  { event: 'feats:contributed' },
  { event: 'players_hugged' },
  { event: 'players_high_fived' },
  { event: 'kissed' },
  { event: 'players_mooned' },
  { event: 'quoins_collected' },
  { event: 'favor_points', note: 'legacy flat amount for unmanaged quests; offered quests use favor_earned:<giant>' },
  // animal husbandry (game.js executeVerb + features/animal-husbandry-feature.js, 2026-10-20)
  { event: 'animal_max_reward:{a}', a: ['npc_piggy', 'npc_butterfly', 'npc_chicken'] },
  { event: 'skill_package_drop:{a}', a: ['npc_chicken'], note: 'Animal Kinship V+ squeeze drop of a Musicblock' },
  { event: 'animals_named:{a}', a: ['npc_piggy', 'npc_chicken', 'npc_butterfly', 'npc_batterfly'] },
  { event: 'npc_piggy:hogtie', note: 'Herdkeeping capture off your own land' },
  { event: 'plop:inspect' },
  { event: 'guano:pickup' },
  { event: 'npc_batterfly:feed' },
  { event: 'eggs_incubated:{a}', a: ['piggy_egg', 'butterfly_egg', 'chicken_egg'] },
  { event: 'animals_grown:{a}', a: ['chick', 'piglet', 'caterpillar'] },
  { event: 'meat_collector:full' },
  { event: 'butterfly_milker:full' },
  { event: 'dust_trap:organelle', note: 'resource-nodes.js dust_trap: a remnant found (quests_inc_counter organelles_found)' },
  // #1351 (idea I498): camera / snap quest events (features/snaps-feature.js -> js/snap-subjects.js)
  { event: 'snap:self' },
  { event: 'snap:home_interior' },
  { event: 'snap_hub:{a}', a: ['aranna', 'cauda', 'uralia'] },
  { event: 'snap:animal_qrazy' },
  { event: 'snap:omg_bacon' },
  { event: 'snap_subject:{a}', a: ['npc_fox', 'npc_sloth', 'npc_yoga_frog'] },
  { event: 'snap:dead_naraka' },
]);

const templateCache = new Map();
function compileTemplate(template) {
  if (templateCache.has(template)) return templateCache.get(template);
  const names = [];
  const source = String(template)
    .split(/(\{[ab]\})/)
    .map((part) => {
      const m = part.match(/^\{([ab])\}$/);
      if (m) {
        names.push(m[1]);
        return '([^:]+)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  const compiled = { re: new RegExp(`^${source}$`), names };
  templateCache.set(template, compiled);
  return compiled;
}
function matchTemplate(template, value) {
  const { re, names } = compileTemplate(template);
  const m = String(value).match(re);
  if (!m) return null;
  const vars = {};
  names.forEach((name, i) => {
    if (vars[name] !== undefined && vars[name] !== m[i + 1]) vars.__conflict = true;
    vars[name] = m[i + 1];
  });
  return vars.__conflict ? null : vars;
}
const fill = (template, vars) => String(template).replace(/\{([ab])\}/g, (_, k) => vars[k] ?? `{${k}}`);

/**
 * G267: does the offer system route this counter itself (a COUNTER_ROUTES row)?
 * game.js's world-verb counters (quests.js applyQuestProgress) then skip the
 * quests it handed out, which would otherwise count each pet, milk or watering twice.
 */
export function routesCounter(counterOrEvent) {
  const counter = eventToCounter(counterOrEvent) || counterOrEvent;
  return COUNTER_ROUTES.some((route) => route.counter === counter);
}

/**
 * The COUNTER_ROUTES rows that can advance a requirement counter, each with the {a}/{b} its
 * counter template took from the name (js/quest-reach.js reads where they can happen).
 * @returns {{ route: object, vars: Record<string, string> }[]}
 */
export function routesForCounter(name) {
  const out = [];
  for (const route of COUNTER_ROUTES) {
    if (route.counter.startsWith('<')) continue;
    const vars = matchTemplate(route.counter, String(name || ''));
    if (vars) out.push({ route, vars });
  }
  return out;
}

/**
 * G267: "Go Moloko Loco, Butterfly Style" (animalkinship_milk_butterflies) was
 * assigned to every new save at boot, outside the offer system, so it ran with
 * no timer and no Try it. In the source it is Animal Kinship IV's quest
 * (inc_data_skills.js 235 quest_id, 3915), offered by the familiar once that
 * skill is learned (quests.json offerTriggers), and it is startable
 * (animalkinship_milk_butterflies.js onStarted 69: the go_moloko_loco timer).
 * A save holding that boot copy (active, not managed, no timer) drops it, so
 * the familiar offers it properly. Returns true when it dropped one.
 */
export const BOOT_STARTER_LEFTOVERS = Object.freeze(['animalkinship_milk_butterflies']);
export function dropBootStarterQuests(questState) {
  const offers = ensureQuestOfferState(questState);
  let dropped = false;
  for (const id of BOOT_STARTER_LEFTOVERS) {
    if (!questState.active?.[id] || offers.managed[id] || offers.timers[id]) continue;
    delete questState.active[id];
    dropped = true;
  }
  return dropped;
}

/**
 * Counter names an event advances, with route metadata.
 * @returns {{ counter: string, route: object, label: string }[]}
 */
export function eventCounters(event) {
  const name = String(event || '').trim();
  if (!name) return [];
  const out = [];
  for (const route of COUNTER_ROUTES) {
    if (route.counter.startsWith('<')) continue;
    const vars = matchTemplate(route.event, name);
    if (!vars) continue;
    // A route limited to some {a} values (the Seam Streets) ignores the rest.
    if (route.a && !route.a.includes(vars.a)) continue;
    out.push({ counter: fill(route.counter, vars), route, label: vars.a ?? name });
  }
  // Direct counter/flag names (e.g. 'found_ghost') and the legacy aliases
  // game.js already passes to applyQuestProgress ('pet_piggy').
  out.push({ counter: name, route: null, label: name });
  const legacy = eventToCounter(name);
  if (legacy) out.push({ counter: legacy, route: null, label: name });
  return out;
}

/** Is this concrete event emitted by game.js today? */
export function isEventEmitted(event) {
  return EMITTED_EVENTS.some((row) => {
    const vars = matchTemplate(row.event, event);
    if (!vars) return false;
    return !row.a || row.a.includes(vars.a);
  });
}

/**
 * The route for one requirement: which system/event advances it, and
 * whether that event is emitted today.
 */
export function requirementRoute(req) {
  if (!req) return null;
  // Flags and counters set by a rebuilt quest room (features/quest-instances-feature.js).
  if (req.route === 'quest-instances') return { system: 'quest-instances', event: req.name, emitted: true };
  if (req.type === 'item' || req.type === 'currants') {
    return { system: 'inventory', event: 'syncItemRequirements', emitted: true, sync: true };
  }
  if (req.type === 'make') {
    const key = req.recipeKey || req.outputClass || `make:${req.recipeId}`;
    return {
      system: 'making',
      event: `making_recipe:${key}`,
      emitted: false,
      inRemake: Boolean(req.recipeKey),
    };
  }
  if (req.type === 'work') return { system: 'jobs', event: `work:${req.classId}`, emitted: false };
  for (const route of COUNTER_ROUTES) {
    if (route.counter.startsWith('<')) continue;
    const vars = matchTemplate(route.counter, req.name);
    if (!vars) continue;
    const event = fill(route.event, vars);
    if (/\{[ab]\}/.test(event)) {
      // Placeholder only on the event side ({a}:mine): emitted if any instance is.
      const emitted = EMITTED_EVENTS.some((row) => matchTemplate(route.event, fill(row.event, { a: (row.a || ['x'])[0] })));
      return { system: route.system, event, emitted, route };
    }
    return { system: route.system, event, emitted: isEventEmitted(event), route };
  }
  if (isEventEmitted(req.name)) return { system: 'direct', event: req.name, emitted: true };
  return { system: 'unrouted', event: req.name, emitted: false };
}

/** requirementRoute, but a flat counter game.js already passes counts as emitted ('legacy'). */
function requirementRouteWithLegacy(req) {
  const route = requirementRoute(req);
  if (route && !route.emitted && (req.type === 'counter' || req.type === 'flag') && isEventEmitted(req.name)) {
    return { ...route, emitted: 'legacy', legacyEvent: req.name };
  }
  return route;
}

/**
 * Routing report for the lead: per system, the requirement counters solo
 * quests need and whether anything emits them yet.
 */
export function questRoutingReport(catalog = getQuestCatalog(), { includeCustom = false } = {}) {
  const bySystem = {};
  for (const def of Object.values(catalog)) {
    if (!def?.solo || (def.custom && !includeCustom)) continue;
    for (const req of def.requirements || []) {
      const route = requirementRouteWithLegacy(req);
      const subject = req.type === 'make'
        ? req.recipeKey || req.outputClass || req.recipeId
        : req.type === 'item' ? req.classId : req.name;
      const key = `${req.type}:${subject}`;
      const sys = (bySystem[route.system] ||= {});
      const row = (sys[key] ||= { requirement: key, event: route.event, emitted: route.emitted, quests: [] });
      if (route.inRemake === false) row.recipeMissing = true;
      if (!row.quests.includes(def.classTsid)) row.quests.push(def.classTsid);
    }
  }
  const unemitted = {};
  for (const [system, rows] of Object.entries(bySystem)) {
    const list = Object.values(rows).filter((r) => !r.emitted);
    if (list.length) unemitted[system] = list;
  }
  return { bySystem, unemitted };
}

/**
 * Quest events for one successful world verb: the GSJS-style generic
 * `<class>:<verb>` (items/item.js notifyVerb) plus the verb's achievement
 * events (worldVerbAchievementCounters), deduplicated, plus the tree
 * pet/water/harvest events the achievement layer skips (wood_tree, paper_tree).
 * @param {string} classTsid
 * @param {string} verbId
 * @param {{ counter: string, amount?: number }[]} [achievementEvents]
 * @returns {{ event: string, amount: number }[]}
 */
export function questEventsForVerb(classTsid, verbId, achievementEvents = []) {
  const cls = String(classTsid || '').trim();
  const verb = String(verbId || '').split(':')[0].trim();
  const out = [];
  const seen = new Set();
  const push = (event, amount = 1) => {
    if (!event || seen.has(event)) return;
    seen.add(event);
    out.push({ event, amount: Math.max(1, Math.floor(Number(amount) || 1)) });
  };
  for (const row of achievementEvents || []) {
    // Item-count events (trants_fruit_harvested) carry yields, not actions.
    if (String(row?.counter || '').startsWith('trants_fruit_harvested:')) continue;
    push(row?.counter, row?.amount);
  }
  if (cls && verb) push(`${cls}:${verb}`);
  const treeGroup = { water: 'trants_watered', pet: 'trants_petted', harvest: 'trants_harvested' }[verb];
  if (treeGroup && /^(?:trant_|wood_tree|paper_tree)/.test(cls)) push(`${treeGroup}:${cls}`);
  return out;
}

/**
 * Quest events one successful world verb adds beyond game.js's `<class>:<verb>`
 * and the badge events (QUESTFIX, 2026-10-28):
 * (G469, a Wood Tree's watering and petting, routes the `wood_tree:<verb>` game.js
 * already sends: no event here.)
 * - G439: a Wood Tree harvest counts trant_harvest_wood_tree (wood_tree.js 779,
 *   wood_tree_enchanted.js 810).
 * - G450: a Wood Tree harvested at maturity 6 counts harvest_max_wood_tree
 *   (wood_tree.js 736-741); a living tree's Super Harvest counts
 *   harvest_bonus_<class> (include/trants.js 280-295).
 * - G452: the harvest that leaves an Egg Plant with nothing on it sets
 *   gardening_harvest_last_egg_plant (include/trants.js 368-369).
 * - G449: a tend that lands while the tree has been both petted and watered
 *   raises its health and counts heal_trant (include/trants.js performTending 670-676).
 * @returns {{ event: string, amount: number }[]}
 */
export function worldVerbQuestEvents(target, verbId, result = {}) {
  const cls = String(target?.classId || '');
  const verb = String(verbId || '').split(':')[0];
  const out = [];
  if (!cls || !result?.ok) return out;
  const wood = /^wood_tree(?:_enchanted)?$/.test(cls);
  const living = /^trant_(?:fruit|egg|bean|bubble|spice|gas)$/.test(cls);
  if (wood && verb === 'harvest') {
    out.push({ event: 'trants_harvested:wood_tree', amount: 1 });
    if ((Number(result.woodHarvest?.maturityBefore) || 0) >= 6) out.push({ event: 'trants_super_harvested:wood_tree', amount: 1 });
  }
  if (living && verb === 'harvest' && result.harvest) {
    if (result.harvest.superHarvest) out.push({ event: `trants_super_harvested:${cls}`, amount: 1 });
    if (cls === 'trant_egg' && Number(result.harvest.remainingOnTree) === 0) out.push({ event: 'trants_harvested_last:trant_egg', amount: 1 });
  }
  if (living && (verb === 'pet' || verb === 'water') && result.trantCare?.ok && target.state?.petted && target.state?.watered) {
    out.push({ event: `trants_healed:${cls}`, amount: 1 });
  }
  return out;
}

/**
 * Ticket 68: the counters one garden plot verb done by hand sends (content.js garden_plot,
 * its result's gardenPlot), the way items/include/garden.js counted them. Each goes through
 * the badge path (engine.achievement), which also reaches the quests:
 * - water: garden_plots_watered:<label> (garden.js 163); clear: garden_plots_hoed (272).
 * - plant: garden_plots_planted or, in an herb garden, garden_herb_plots_planted (387, 399);
 *   an herb seed also counts herb_seed_planted:<seed> (388-392: herb_seeds_planted, and Shucks
 *   To Be You's count), and in a garden that is not a home's, herb_seeds_planted_for_others
 *   (394-396: not a POL; a neighbour's garden is counted by features/neighbours-mp-feature.js).
 * - harvest: garden_harvest:<crop> or herb_harvest:<crop> by the base crops picked, no Super
 *   Harvest bonus (532: Tater 'n' Mater, Crops a-Planty; herbs: Shucks To Be You), Onions with
 *   the bonus as onions_harvested (514: A Beltful of Onions), garden_plots_picked (533), and an
 *   herb garden's Super Harvest herb_super_harvest:<crop> (503-505).
 * The Master Gardener potions send their own (features/master-garden-feature.js).
 * @param {{ verb: string, gardenType?: string, home?: boolean, seedId?: string, cropId?: string, count?: number, baseCount?: number, superHarvest?: boolean }} plot
 * @param {string} label  the garden's badge label (`<street>_<type>`, as master-garden-feature)
 * @returns {{ event: string, amount: number }[]}
 */
export function gardenPlotEvents(plot, label = 'street') {
  const verb = String(plot?.verb || '').split(':')[0];
  const herb = plot?.gardenType === 'herb';
  const tag = `${label}_${herb ? 'herb' : 'default'}`;
  const out = [];
  if (verb === 'water') out.push({ event: `garden_plots_watered:${tag}`, amount: 1 });
  if (verb === 'clear') out.push({ event: `garden_plots_hoed:${tag}`, amount: 1 });
  // include/garden.js 641: achievements_increment('garden_plots_fertilized', achievement_key).
  if (verb === 'fertilize') out.push({ event: `garden_plots_fertilized:${tag}`, amount: 1 });
  if (verb === 'plant' && plot.seedId) {
    out.push({ event: `${herb ? 'garden_herb_plots_planted' : 'garden_plots_planted'}:${tag}`, amount: 1 });
    if (herb) {
      out.push({ event: `herb_seed_planted:${plot.seedId}`, amount: 1 });
      if (!plot.home) out.push({ event: 'herb_seeds_planted_for_others', amount: 1 });
    }
  }
  if (verb === 'harvest' && plot.cropId) {
    const picked = Math.max(1, Math.floor(Number(plot.count) || 1));
    const base = Number.isFinite(Number(plot.baseCount)) && Number(plot.baseCount) > 0 ? Math.floor(Number(plot.baseCount)) : picked;
    out.push({ event: `${herb ? 'herb_harvest' : 'garden_harvest'}:${plot.cropId}`, amount: base });
    if (plot.cropId === 'onion') out.push({ event: 'onions_harvested', amount: picked });
    out.push({ event: `garden_plots_picked:${tag}`, amount: 1 });
    if (herb && plot.superHarvest) out.push({ event: `herb_super_harvest:${plot.cropId}`, amount: 1 });
  }
  return out;
}

/**
 * Quest events one finished Making unit adds (game.js noteMadeUnit):
 * - G441: ore_grinder.js / grand_ol_grinder.js 604-611 onCrushComplete: ore_crushed
 *   by the ore crushed (never barnacle), refined_<element> by each output.
 * - G442: smelter.js 563-571: one smelt of 100 Metal Rocks into 20 ingots sets
 *   100_metal_smelted; here the 20th ingot of one batch sends metal_smelted 100.
 * @param {{ recipe: object, made: number }} record  made counts this unit
 */
export function makingUnitQuestEvents(record, { street = '' } = {}) {
  const recipe = record?.recipe || {};
  const tool = String(recipe.tool || '');
  const out = [];
  if (tool === 'ore_grinder' || tool === 'grand_ol_grinder') {
    const ore = (recipe.inputs || [])
      .filter((row) => row?.classTsid && row.classTsid !== 'barnacle')
      .reduce((sum, row) => sum + Math.max(1, Math.floor(Number(row.qty) || 1)), 0);
    if (ore > 0) out.push({ event: 'ore_crushed', amount: ore });
    // Sparkly of Interest / Another Simple Sample: chunks of Sparkly ground on a street, by its name.
    const sparkly = (recipe.inputs || []).filter((row) => row?.classTsid === 'sparkly')
      .reduce((sum, row) => sum + Math.max(1, Math.floor(Number(row.qty) || 1)), 0);
    if (sparkly > 0 && street) out.push({ event: `sparkly_ground_in:${street}`, amount: sparkly });
    for (const row of recipe.outputs || []) {
      if (row?.classTsid) out.push({ event: `ore_refined:${row.classTsid}`, amount: Math.max(1, Math.floor(Number(row.qty) || 1)) });
    }
  }
  if (tool === 'smelter' && (recipe.outputs || []).some((row) => row?.classTsid === 'plain_metal') && Number(record?.made) === 20) {
    out.push({ event: 'metal_smelted', amount: 100 });
  }
  return out;
}

/**
 * G440: tool_base onBreak (watering_can.js 398-416, fancy_pick.js 338-356):
 * quests_inc_counter('tool_broke_<class>'), and an Irrigator 9000 also counts
 * tool_broke_watering_can. Compares the tool conditions with the last look
 * (`previous` null on the first look, which sends nothing).
 * @returns {{ events: string[], broken: Record<string, boolean> }}
 */
export function toolBreakEvents(previous, toolState) {
  const broken = {};
  const events = [];
  for (const [classTsid, row] of Object.entries(toolState?.condition || {})) {
    // Each tool held breaks on its own (js/tools.js copies): one event per tool that broke since.
    const n = brokenToolCopies(row, classTsid);
    broken[classTsid] = n;
    const before = previous ? Number(previous[classTsid] === true ? 1 : previous[classTsid]) || 0 : n;
    for (let k = before; k < n; k += 1) {
      events.push(`tool_broke:${classTsid}`);
      if (classTsid === 'irrigator_9000') events.push('tool_broke:watering_can');
    }
  }
  return { events, broken };
}

/**
 * Quest events for one shrine donation (game.js performShrineDonation, donateToShrine's result):
 * G436 favor_earned / favor_daily / favor_offered, G454 / G455 the donated items that count.
 */
export function shrineDonationQuestEvents(giantId, result = {}) {
  const giant = String(giantId || '');
  const out = [];
  if (!giant || !result?.ok) return out;
  const amount = (value) => Math.max(0, Math.floor(Number(value) || 0));
  if (amount(result.favor)) out.push({ event: `favor_earned:${giant}`, amount: amount(result.favor) });
  if (amount(result.dailyFavor)) out.push({ event: `favor_daily:${giant}`, amount: amount(result.dailyFavor) });
  if (amount(result.rawFavor)) out.push({ event: `favor_offered:${giant}`, amount: amount(result.rawFavor) });
  const item = String(result.classTsid || '');
  if ((giant === 'lem' && item === 'lemburger') || (giant === 'friendly' && item === 'cocktail_shaker') || (giant === 'pot' && item === 'awesome_pot')) {
    out.push({ event: `shrine_item_donated:${giant}:${item}`, amount: Math.max(1, amount(result.qty)) });
  }
  return out;
}

/** G446: Seed to Scythe (soilappreciation_get_all_back_yard_trees_to_level10). */
export const SEED_TO_SCYTHE = 'soilappreciation_get_all_back_yard_trees_to_level10';
/** include/trants.js 801-808 / wood_tree.js 1106-1112: the owner's prompt. */
export const HOME_TREE_GROWN_TEXT = 'One of your trees is now fully grown!';

/**
 * The places of your home whose yards are yours for the back-yard beans quest (homeContext().place):
 * Glitch's pols_is_owner was true in the house's street and its back yard (items/patch.js 781).
 * The treehouse yard ('treehouse') and the balcony ('apartment') would be added here if beans
 * planted there should count too.
 */
export const OWN_YARD_PLACES = Object.freeze(['street', 'house']);

/**
 * #1138: the places whose trees count for Seed to Scythe: the yards above, and every kind of home with
 * rooms (js/home-kinds.js): the treehouse yard, the apartment balcony, a model home's yard. Glitch counted a tree reaching full growth in any yard its owner had
 * (include/trants.js 793-799, items/wood_tree.js 1097-1104), once per tree (homeTreeId keeps the
 * place in each tree's id, so the same plot in two places is two trees).
 */
export const HOME_TREE_PLACES = Object.freeze([...OWN_YARD_PLACES, ...ROOM_KINDS]);

/** A grown tree's maturity at full growth: a Wood Tree's 6 (wood_tree.js 1097), a trant's 10 (trants.js 792). */
export function treeFullMaturity(classId) {
  return classId === 'wood_tree' ? 6 : 10;
}

/**
 * #1138: one tree, as Glitch's fully_grown_trants keyed it by the tree's own tsid
 * (include/trants.js 796-798): the yard, the plot and when the tree came up there, so the
 * same plot in another yard, or a new tree in the same plot later, is another tree.
 */
export function homeTreeId(place, plotKey, tree) {
  return `${place}_${plotKey}_${Math.floor(Number(tree?.grownAt) || 0)}`.replace(/[^a-zA-Z0-9_]+/g, '_');
}

/**
 * G446, #1138: include/trants.js plusMaturity 784-799 (maturity 10) and wood_tree.js
 * 1091-1104 (a Wood Tree's maturity 6): a tree in your own yard reaching full growth,
 * wherever you are when it happens. `plots` is the patches feature's street slot
 * ({ key: plot }) for the yard `place`. Each tree carries the maturity last looked at
 * (`seenMaturity`, js/patches.js: the save's maturity when the yard loads, before it
 * catches up on time away), so growth while you were away counts when you come back.
 * A tree without one (not loaded through normalizePlot) is looked at now and counts nothing.
 * Marks each tree's `seenMaturity`; returns the ids (homeTreeId) of trees that reached full growth.
 */
export function homeTreesGrown(plots, place) {
  const grown = [];
  for (const [key, plot] of Object.entries(plots || {})) {
    if (plot?.stage !== 'tree' || !plot.tree?.state) continue;
    const tree = plot.tree;
    const now = Number(tree.state.maturity) || 0;
    const seen = tree.seenMaturity == null ? now : Number(tree.seenMaturity) || 0;
    const full = treeFullMaturity(tree.classId);
    if (seen < full && now >= full) grown.push(homeTreeId(place, key, tree));
    tree.seenMaturity = now;
  }
  return grown;
}

/** G470: Cold Comfort (quests/meditativearts_maintain_energy_in_wintry_place.js). */
export const COLD_COMFORT = 'meditativearts_maintain_energy_in_wintry_place';
/** locations/location.js 799-805: the familiar's alert as you leave Wintry Place with seconds counted. */
export const COLD_COMFORT_LEAVE_TEXT = 'Too cold for ya, eh? <split butt_txt="It\'s not that, I\'m fine, I just have other stuff to do…" /> Sure you do kid, sure you do. Come back and try again any time. Did I mention that Focused Meditation might be a handy skill to have? <split butt_txt="I\'ll bear that in mind." />';

/**
 * G470: location.js onPlayerExit 791-807. Leaving one of the three Wintry Place
 * streets while Cold Comfort is started, not done, with seconds counted sets
 * wintry_place_meditation back to 0. Returns true when it did.
 */
export function wintryPlaceLeave(questState, fromTsid) {
  if (!WINTRY_PLACE_STREETS.includes(String(fromTsid || ''))) return false;
  const quest = questState?.active?.[COLD_COMFORT];
  const offers = questState?.offers;
  if (!quest || offers?.failed?.[COLD_COMFORT] || offers?.declined?.[COLD_COMFORT]) return false;
  const def = getQuestCatalog()[COLD_COMFORT];
  if (def && requirementsComplete(questState, def)) return false;
  if (!(Number(quest.progress?.wintry_place_meditation) > 0)) return false;
  quest.progress.wintry_place_meditation = 0;
  return true;
}

/* ------------------------------------------------------------------ */
/* Progress                                                             */
/* ------------------------------------------------------------------ */

function requirementDone(req, value) {
  if (req.type === 'flag') return Number(value) > 0;
  return (Number(value) || 0) >= (Number(req.num) || 1);
}

function requirementsComplete(questState, def) {
  const quest = questState.active?.[def.classTsid];
  if (!quest) return false;
  return (def.requirements || []).every((req) => requirementDone(req, quest.progress?.[req.name]));
}

function routableQuests(questState, ctx) {
  const offers = ensureQuestOfferState(questState);
  const catalog = getQuestCatalog();
  return Object.keys(questState.active || {})
    .filter((id) => !offers.failed[id] && (!ctx.only || ctx.only === id))
    .filter((id) => !ctx.managedOnly || offers.managed[id])
    .map((id) => ({ id, quest: questState.active[id], def: catalog[id] }))
    .filter((row) => row.def);
}

function turnInKind(def) {
  if (def.familiarTurnin) return 'familiar';
  if ((def.endNpcs || []).length) return 'npc';
  return 'auto';
}

function collectCompletable(questState, rows, before) {
  const completable = [];
  for (const { id, def } of rows) {
    if (!before.get(id) && requirementsComplete(questState, def)) {
      completable.push({ classTsid: id, def, turnIn: turnInKind(def) });
    }
  }
  return completable;
}

function makeMatches(req, event) {
  const m = String(event).match(/^(?:making_recipe:(.+)|make:(.+))$/);
  if (!m) return false;
  if (m[2] !== undefined) return String(req.recipeId) === m[2];
  return m[1] === req.recipeKey || m[1] === req.outputClass;
}

/**
 * The ticket events to credit for courses a player had already been to when they hold a quest that
 * wants them (paradiseState.visits, kept by js/paradise-flight.js activateParadiseTicket; report #126:
 * the activation used to count for nothing, so players went and it never showed). A small kindness
 * beyond the original, which only counted a ticket activated during the quest (fly_paradise.js 25-44,
 * though its offer does say "If you've been there before, then it's always better a second or third
 * or fourth time!"). Each comes once: a flag already set asks for nothing.
 * @returns {string[]} events such as 'paradise_ticket_cloud_rings:activate'
 */
export function paradiseVisitCredits(questState, visits = {}) {
  const out = new Set();
  const catalog = getQuestCatalog();
  for (const [id, quest] of Object.entries(questState?.active || {})) {
    for (const req of catalog[id]?.requirements || []) {
      const course = /^VERB:paradise_ticket_([a-z0-9_]+):activate$/.exec(String(req.name))?.[1];
      if (course && Number(visits?.[course]) > 0 && !(Number(quest.progress?.[req.name]) > 0)) out.add(`paradise_ticket_${course}:activate`);
    }
  }
  return [...out];
}

/**
 * Single entry point for gameplay events. Advances every active quest
 * requirement the event maps to (counter, flag, make, work) and returns the
 * quests that just became completable. With ctx.inv, item requirements are
 * re-synced first. With ctx.autoTurnIn, completable quests are turned in
 * immediately and their results returned in `completed`.
 * @param {object} questState
 * @param {string} event  e.g. 'npc_piggy:pet', 'trants_harvested:trant_bean', 'making_recipe:cheese', 'quoins_collected'
 * @param {number} [amount=1]
 * ctx.detail is the event's detail ({ animal } on animal verbs) for `distinct: 'animal'` routes.
 */
export function routeQuestEvent(questState, event, amount = 1, ctx = {}) {
  const offers = ensureQuestOfferState(questState);
  const delta = Math.max(0, Math.floor(Number(amount) || 0));
  const rows = routableQuests(questState, ctx);
  const before = new Map(rows.map(({ id, def }) => [id, requirementsComplete(questState, def)]));
  if (ctx.inv) syncItemRequirements(questState, ctx.inv, { ...ctx, silent: true });
  const advanced = [];
  if (delta > 0) {
    armAfterRoutes(offers, rows, event, ctx);
    const counters = eventCounters(event);
    for (const { id, quest, def } of rows) {
      for (const req of def.requirements || []) {
        let next = null;
        const current = Number(quest.progress[req.name]) || 0;
        if (req.type === 'make' && makeMatches(req, event)) {
          next = Math.min(req.num, current + delta);
        } else if (req.type === 'work' && event === `work:${req.classId}`) {
          next = Math.min(req.num, current + delta);
        } else if (req.type === 'counter' || req.type === 'flag') {
          const hit = counters.find((c) => c.counter === req.name);
          if (!hit) continue;
          const route = hit.route;
          if (route?.minAmount && delta < route.minAmount) continue;
          if (route?.whileQuests && !route.whileQuests.some((q) => questState.active?.[q] && !offers.failed[q])) continue;
          if (route?.after && !(offers.distinct[id]?.[armedKey(req.name)] || []).length) continue;
          if (route?.whenProgress && !Object.entries(route.whenProgress).every(([name, n]) => (Number(quest.progress?.[name]) || 0) >= n)) continue;
          const label = route?.distinct === 'animal' ? String(ctx.detail?.animal || '') : hit.label;
          if (route?.threshold) {
            if (!crossesThreshold(offers, id, req.name, label, delta, route.threshold)) continue;
            next = req.type === 'flag' ? 1 : Math.min(req.num, current + 1);
          } else if (route?.perEvent) {
            next = req.type === 'flag' ? 1 : Math.min(req.num, current + 1);
          } else if (route?.distinct && label) {
            const seen = ((offers.distinct[id] ||= {})[req.name] ||= []);
            if (seen.includes(label)) continue;
            seen.push(label);
            next = req.type === 'flag' ? 1 : Math.min(req.num, current + 1);
          } else {
            next = req.type === 'flag' ? 1 : Math.min(req.num, current + delta);
          }
        }
        if (next === null || next === current) continue;
        quest.progress[req.name] = next;
        advanced.push({ classTsid: id, requirement: req.name, current: next, num: req.type === 'flag' ? 1 : req.num });
      }
    }
  }
  const completable = collectCompletable(questState, rows, before);
  const completed = ctx.autoTurnIn
    ? completable.map((row) => turnInQuest(questState, row.classTsid, ctx.pc || null, ctx))
    : [];
  return { advanced, completable, completed };
}

/**
 * `after` routes: an event matching a route's `after` template, during a quest
 * run that needs that route's counter, arms it (offers.distinct[id]['after:<counter>'],
 * cleared with the run's other distinct labels on accept, restart and turn-in). #781: the row
 * says the first half is done (js/quest-armed.js).
 */
function armAfterRoutes(offers, rows, event, ctx) {
  for (const route of COUNTER_ROUTES) {
    if (!route.after || !matchTemplate(route.after, event)) continue;
    if (route.afterStreets && !route.afterStreets.includes(String(ctx.streetTsid || ''))) continue;
    for (const { id, quest, def } of rows) {
      for (const req of def.requirements || []) {
        if (!matchTemplate(route.counter, req.name)) continue;
        if ((Number(quest.progress?.[req.name]) || 0) >= (req.type === 'flag' ? 1 : Number(req.num) || 1)) continue;
        const list = ((offers.distinct[id] ||= {})[armedKey(req.name)] ||= []);
        if (!list.length) list.push('1');
      }
    }
  }
}

/** `threshold` routes: add this event's amount to the label's sum; true the first time it reaches the threshold. */
function crossesThreshold(offers, id, counter, label, delta, threshold) {
  if (!label) return false;
  const list = ((offers.distinct[id] ||= {})[`sum:${counter}`] ||= []);
  const at = list.findIndex((entry) => entry.slice(0, entry.lastIndexOf(':')) === label);
  const before = at >= 0 ? Number(list[at].slice(list[at].lastIndexOf(':') + 1)) || 0 : 0;
  const after = before + delta;
  const entry = `${label}:${after}`;
  if (at >= 0) list[at] = entry;
  else list.push(entry);
  return before < threshold && after >= threshold;
}

/**
 * Item/currant requirements track what is in the pack (quest.js
 * get_req_state: min(count, num)), so they can also fall. Call after any
 * pack change. Returns newly completable quests.
 */
export function syncItemRequirements(questState, inv, ctx = {}) {
  const rows = routableQuests(questState, ctx);
  const before = new Map(rows.map(({ id, def }) => [id, requirementsComplete(questState, def)]));
  const advanced = [];
  for (const { id, quest, def } of rows) {
    for (const req of def.requirements || []) {
      let have = null;
      if (req.type === 'item') have = countIn(inv, req.classId, ctx);
      else if (req.type === 'currants') have = Math.max(0, Number(ctx.pc?.currants) || 0);
      if (have === null) continue;
      const next = Math.min(req.num, have);
      if ((Number(quest.progress[req.name]) || 0) === next) continue;
      quest.progress[req.name] = next;
      advanced.push({ classTsid: id, requirement: req.name, current: next, num: req.num });
    }
  }
  const completable = ctx.silent ? [] : collectCompletable(questState, rows, before);
  return { advanced, completable };
}

/**
 * G571: offered quests the pack already has everything for, not yet accepted: waiting (the
 * Magic Rock's "You have N new quests") or put off (the log's Offered tab). Accepting one turns
 * it in, but until then nothing happens and nothing said why (Dullite, Beryl and Sparkly, the
 * Mining I quest the Magic Rock takes rocks for). The original did not say either: GSJS
 * quests_changed_item (inc_quests.js 107-116) only counts accepted quests. Only quests whose
 * every requirement is an item (or currants) and that hand in without an NPC.
 * @returns {{ classTsid: string, def: object, putOff: boolean }[]}
 */
export function readyOfferedQuests(questState, inv, ctx = {}) {
  const rows = [
    // An emergency offer pops on the street and asks there, so only ordinary ones.
    ...waitingOffers(questState).filter((r) => !r.emergency).map((r) => ({ classTsid: r.classTsid, def: r.def, putOff: false })),
    ...listDeclinedOffers(questState).map((r) => ({ classTsid: r.classTsid, def: r.def, putOff: true })),
  ];
  const seen = new Set();
  return rows.filter(({ classTsid, def }) => {
    if (seen.has(classTsid) || questState.active?.[classTsid]) return false;
    seen.add(classTsid);
    const reqs = def?.requirements || [];
    if (!reqs.some((r) => r.type === 'item') || turnInKind(def) === 'npc') return false;
    return reqs.every((r) => {
      if (r.type === 'item') return countIn(inv, r.classId, ctx) >= (Number(r.num) || 1);
      if (r.type === 'currants') return Math.max(0, Number(ctx.pc?.currants) || 0) >= (Number(r.num) || 0);
      return false;
    });
  });
}

/** G571: the nudge for a ready offered quest (ours). */
export function readyOfferText({ def, putOff = false } = {}) {
  const where = putOff ? 'in the Offered tab of your quest log (Q)' : 'from your quest log (Q)';
  const then = def?.familiarTurnin ? ' Your Magic Rock takes them once you do.' : '';
  return `You have everything for “${def?.title || 'a quest'}”, but you haven't accepted that quest yet. Accept it ${where}.${then}`;
}

/* ------------------------------------------------------------------ */
/* Turn-in + rewards                                                    */
/* ------------------------------------------------------------------ */

/**
 * Complete an active quest whose requirements are met (or ctx.force):
 * destroys `remove: true` items (tryComplete), moves it to completed,
 * grants rewards (scalar, per-Giant favor, items, recipes), queues chain
 * offers, and returns an award-screen payload.
 */
export function turnInQuest(questState, classTsid, pc = null, ctx = {}) {
  const offers = ensureQuestOfferState(questState);
  const def = getQuestCatalog()[classTsid];
  if (!def) return { ok: false, reason: 'unknown' };
  if (!questState.active?.[classTsid]) return { ok: false, reason: 'not_active' };
  if (ctx.inv) syncItemRequirements(questState, ctx.inv, { ...ctx, only: classTsid, silent: true });
  if (!ctx.force && !requirementsComplete(questState, def)) return { ok: false, reason: 'incomplete' };
  const removed = [];
  if (ctx.inv) {
    for (const req of def.requirements || []) {
      if (req.type === 'item' && req.remove && removeFrom(ctx.inv, req.classId, req.num, ctx)) {
        removed.push({ classTsid: req.classId, count: req.num });
      }
    }
  }
  const result = completeQuest(questState, classTsid, null);
  const summary = applyQuestRewards(pc, def.rewards || {}, ctx);
  delete offers.timers[classTsid];
  delete offers.failed[classTsid];
  delete offers.distinct[classTsid];
  const chained = [];
  for (const next of def.chainOffers || []) {
    enqueueQuestOffer(questState, next);
    chained.push(next);
  }
  return {
    ok: result.ok,
    reason: result.reason,
    classTsid,
    def,
    removed,
    rewards: summary,
    chained,
    award: questAwardPayload(def, summary),
  };
}

/** Payload for screen-fx.js showAwardScreen / game.js enqueueAward. */
export function questAwardPayload(def, summary = {}) {
  const steps = parseQuestConversation(def?.completion || '');
  return {
    kind: 'quest',
    classTsid: def?.classTsid,
    title: def?.title || 'Quest complete',
    body: steps.length ? '' : cleanQuestMarkup(def?.desc || ''),
    subtitle: summary.subtitle || '',
    rewards: summary.rows || [],
    steps,
    primaryLabel: 'OK',
  };
}

/* ------------------------------------------------------------------ */
/* Timed quests                                                         */
/* ------------------------------------------------------------------ */

/**
 * Fail timed quests whose timer buff has run out (quest.js onFail:
 * progress resets; the quest stays in the log and can be started again).
 * @returns {string[]} failed quest ids
 */
/**
 * A gap between two timer ticks longer than this is time away (the page closed or asleep):
 * the ticks run every second while the game runs (features/quest-offers-feature.js SYNC_MS).
 */
export const QUEST_TIMER_AWAY_MS = 30_000;

/**
 * True when the quest's timer buff only runs while you are online (catalog_buffs.js is_offline
 * false: 1000 Favor for Whole Lotta Love, Many Shovels, Fear of Flying). inc_buffs.js 107-112
 * freezes those at logout and 42-58 moves them on by the time away at login.
 */
export function questTimerPausesOffline(classTsid) {
  const buff = getQuestCatalog()[classTsid]?.timer?.buff;
  return Boolean(buff) && getBuffCatalog()?.[buff]?.isOffline === false;
}

export function tickQuestTimers(questState, now = Date.now()) {
  const offers = ensureQuestOfferState(questState);
  const failed = [];
  for (const [id, timer] of Object.entries(offers.timers)) {
    const quest = questState.active?.[id];
    if (!quest) {
      delete offers.timers[id];
      continue;
    }
    // An online-only timer stands still while you are away: its end moves on by the gap.
    if (questTimerPausesOffline(id)) {
      const seen = Number(timer.seenAt) || 0;
      if (seen && now - seen > QUEST_TIMER_AWAY_MS) timer.endsAt += now - seen;
      timer.seenAt = now;
    }
    // graceUntil: a timer whose end is the server's to judge waits for its word (js/peat-quest.js).
    if (now < Math.max(timer.endsAt, Number(timer.graceUntil) || 0)) continue;
    const def = getQuestCatalog()[id];
    if (def && requirementsComplete(questState, def)) continue;
    for (const key of Object.keys(quest.progress)) quest.progress[key] = 0;
    delete offers.timers[id];
    delete offers.distinct[id];
    offers.failed[id] = now;
    failed.push(id);
  }
  return failed;
}

/** Restart a failed timed quest with a fresh timer. */
export function restartTimedQuest(questState, classTsid, now = Date.now()) {
  const offers = ensureQuestOfferState(questState);
  const quest = questState.active?.[classTsid];
  const def = getQuestCatalog()[classTsid];
  if (!quest || !def) return { ok: false, reason: 'not_active' };
  for (const key of Object.keys(quest.progress)) quest.progress[key] = 0;
  delete offers.failed[classTsid];
  delete offers.distinct[classTsid];
  if (def.timer?.durationSec) {
    offers.timers[classTsid] = { startedAt: now, endsAt: now + def.timer.durationSec * 1000 };
  }
  quest.startedAt = now;
  return { ok: true, timer: offers.timers[classTsid] || null };
}

/** Remaining time for an active timed quest, or null. */
export function questTimerStatus(questState, classTsid, now = Date.now()) {
  const offers = ensureQuestOfferState(questState);
  const timer = offers.timers[classTsid];
  if (!timer) return offers.failed[classTsid] ? { failed: true, remainingMs: 0 } : null;
  return { failed: false, remainingMs: Math.max(0, timer.endsAt - now), endsAt: timer.endsAt };
}
