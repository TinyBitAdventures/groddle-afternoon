/**
 * A Day's Work (GSJS quests/daily_mechanics.js; Austin 2026-12-24, Explainer dec-24-bugs-for-later call 6, A).
 * Rules only: no Pixi, no DOM.
 *
 * What Tiny Speck had: the whole quest but its steps. Its title, words, level (over 4) and rewards (400 iMG, 250
 * currants, 50 mood, 50 energy) are in the file, `requirements = {}` is empty and nothing offers it. Its words ask
 * for four things in one game day: "collect imagination from the rock, re-deal upgrade cards, hit your daily quoin
 * limit, and lay your hands on someone else's icon". Everything above comes from quests.json as it is
 * (withDaysWorkQuest adds to that row, never copies it).
 *
 * Ours: the four steps' own lines, the counting, and when it is offered.
 *  - rock: the Magic Rock at home handed over the day's iMG (homes-feature handOverImg, magic_rock.js 427-446).
 *  - redeal: the free daily re-deal (imagination-feature freeRedeal, main.js doImaginationShuffle 7006). A
 *    Reshuffle Card is not it: it deals beside the day's own.
 *  - quoins: the count of quoins taken today reached the player's own limit (js/quoins.js collectedToday and
 *    dailyLimit: 100, or 110 to 150 with the upgrades, 50 more with Crazy Coin Collector). Read, not told, so a
 *    quoin from any place that counts toward the limit counts here, and one Quoin Focus leaves alone does not.
 *  - icon: Reflect on any Icon: in the pack, set down in your own home, or in someone else's (include/icon.js
 *    icon_reflect; "someone else's" is in the offer only, the quest's own line says "reflect on an icon").
 *
 * The game day is the same one the four use (game-day.js getGameDayKey). Only what is done after the quest is
 * taken counts, as with Every Tool in the Box (js/big-toolbox.js). The quest's flags say what is done; the day
 * beside them is kept in the quest's own place in the save (offers.distinct, which every game version keeps as it
 * is). `had` marks a day whose quoin limit was reached before the count began: when the quest was taken, or by
 * yesterday's quoins until the game turns the day.
 */
import { questScheduledOpen, questScheduleNow } from './quest-schedule.js?v=91b002a5';

export const DAYS_WORK_QUEST = 'daily_mechanics';

/** daily_mechanics.js prerequisites: over level 4. */
export const DAYS_WORK_LEVEL = 5;

/** The events the feature passes to engine.achievement; each is its step's flag (quest-offers eventCounters). */
export const DAYS_WORK_EVENTS = Object.freeze({
  rock: 'dayswork_rock',
  redeal: 'dayswork_redeal',
  quoins: 'dayswork_quoins',
  icon: 'dayswork_icon',
});
export const DAYS_WORK_STEPS = Object.freeze(Object.keys(DAYS_WORK_EVENTS));

const step = (id, key, classId, desc) => Object.freeze({ id, type: 'flag', name: DAYS_WORK_EVENTS[key], num: 1, ...(classId ? { classId } : {}), desc });

/** What the quest gains over its quests.json row. */
export const DAYS_WORK_ADDS = Object.freeze({
  acceptLabel: "I'm on it!",
  requirements: Object.freeze([
    step('dw1', 'rock', 'magic_rock', 'Collect Imagination from your Magic Rock at home'),
    step('dw2', 'redeal', '', 'Re-deal your upgrade cards (the free daily re-deal)'),
    step('dw3', 'quoins', 'quoin', 'Hit your daily quoin limit'),
    step('dw4', 'icon', 'icon_alph', 'Reflect on an Icon, yours or someone else\'s'),
  ]),
  offerTriggers: Object.freeze([]),
  solo: true,
  // The familiar's own offer path never offers it (quest-offers.js eligibleTrigger): the feature does.
  custom: true,
  offerNote: 'the Magic Rock offers it on the streets to a level 5 player with a home who can reach an Icon (when is ours; quests/daily_mechanics.js says only over level 4)',
});

/** The quest with its steps, in the quest catalog (js/content-catalogs.js); quests.json stays Tiny Speck's. */
export function withDaysWorkQuest(catalog) {
  const base = catalog?.[DAYS_WORK_QUEST];
  if (!base || base.requirements?.length) return catalog;
  const { soloReason, ...row } = base;
  return { ...catalog, [DAYS_WORK_QUEST]: { ...row, ...JSON.parse(JSON.stringify(DAYS_WORK_ADDS)) } };
}

export function daysWorkDone(questState) {
  return (questState?.completed || []).includes(DAYS_WORK_QUEST);
}

export function daysWorkActive(questState) {
  return Boolean(questState?.active?.[DAYS_WORK_QUEST]) && !daysWorkDone(questState);
}

/**
 * PURE: may the rock offer it now? On an open street, level 5, its date come, not taken or done, and all four
 * within reach: a home (its Magic Rock hands over iMG every game day from level 2) and an Icon to reflect on, your
 * own (`hasIcon`: in the pack or set down at home) or, online, one on another player's Home Street, where the
 * quest itself sends you. Alone there is no one else's, so it waits until you have one. The cards and the quoins
 * need nothing: everyone's Re-deal is there from the start, with an empty hand too, and the limit is their own.
 */
export function daysWorkToOffer(questState, { onStreet = false, level = 0, hasHome = false, hasIcon = false, online = false, now = questScheduleNow() } = {}) {
  if (!questState || !onStreet || Number(level) < DAYS_WORK_LEVEL) return false;
  if (questState.active?.[DAYS_WORK_QUEST] || daysWorkDone(questState)) return false;
  if (!hasHome || !(hasIcon || online)) return false;
  return questScheduledOpen(DAYS_WORK_QUEST, now);
}

// —— The day's count ——

const kept = (questState) => questState?.offers?.distinct?.[DAYS_WORK_QUEST] || {};
const progressOf = (questState) => (questState.active[DAYS_WORK_QUEST].progress ||= {});

/** PURE: has today's quoin limit been reached ({ collectedToday, dailyLimit }, js/quoins.js)? */
export function atQuoinLimit(quoins) {
  const limit = Number(quoins?.dailyLimit);
  return limit > 0 && Number(quoins?.collectedToday) >= limit;
}

/** PURE: the steps done on game day `day`, in the quest's order. */
export function stepsDone(questState, day) {
  if (!daysWorkActive(questState) || kept(questState).day?.[0] !== day) return [];
  const progress = questState.active[DAYS_WORK_QUEST].progress || {};
  return DAYS_WORK_STEPS.filter((k) => Number(progress[DAYS_WORK_EVENTS[k]]) >= 1);
}

/** PURE: was the quest taken on game day `day` (what came before it that day does not count)? */
export function takenToday(questState, day) {
  return kept(questState).taken?.[0] === day;
}

/** PURE: was today's quoin limit reached before the count began? */
export function hadQuoins(questState, day) {
  const row = kept(questState);
  return row.day?.[0] === day && Boolean(row.had?.includes('quoins'));
}

/**
 * The game day the count is for. A new one clears the four; `taken` when the quest was accepted just now. Returns
 * whether anything done was cleared.
 */
export function rollWorkDay(questState, day, { quoins = null, taken = false } = {}) {
  if (!daysWorkActive(questState)) return false;
  const row = kept(questState);
  if (!taken && row.day?.[0] === day) return false;
  const progress = progressOf(questState);
  const had = DAYS_WORK_STEPS.some((k) => Number(progress[DAYS_WORK_EVENTS[k]]) >= 1);
  for (const k of DAYS_WORK_STEPS) progress[DAYS_WORK_EVENTS[k]] = 0;
  ((questState.offers ||= {}).distinct ||= {})[DAYS_WORK_QUEST] = {
    day: [day],
    taken: taken ? [day] : (row.taken || []),
    had: atQuoinLimit(quoins) ? ['quoins'] : [],
  };
  return had;
}

/** PURE: may step `key` count now (the quest runs, it is a step, not done today)? */
export function stepOpen(questState, key, day) {
  return daysWorkActive(questState) && Object.hasOwn(DAYS_WORK_EVENTS, key) && !stepsDone(questState, day).includes(key);
}

/**
 * Did the quoins just reach the limit, for the step? Call it often, after rollWorkDay. Under the limit again (the
 * game turned the day, or the limit went up) the mark of an earlier reach goes, and reaching it counts.
 */
export function quoinLimitReached(questState, quoins, day) {
  if (!stepOpen(questState, 'quoins', day) || kept(questState).day?.[0] !== day) return false;
  if (!atQuoinLimit(quoins)) {
    if (hadQuoins(questState, day)) kept(questState).had = [];
    return false;
  }
  return !hadQuoins(questState, day);
}

/** The quest log's lines under the steps (game.js drawQuestLogCard): the quoins so far, and when the day ends. */
export function daysWorkLog({ done = [], quoins = null, had = false, taken = false, msLeft = 0 } = {}) {
  const left = Math.max(1, Math.ceil(Number(msLeft) / 60000));
  const time = left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`;
  const lines = [];
  if (!done.includes('quoins') && had) lines.push('You had reached today\'s quoin limit already. Quoins count again from the next game day.');
  else if (!done.includes('quoins') && Number(quoins?.dailyLimit) > 0) lines.push(`Quoins today: ${Math.max(0, Number(quoins.collectedToday) || 0)} of ${quoins.dailyLimit}.`);
  if (taken) lines.push('Anything you did today before you took this quest doesn\'t count.');
  lines.push(`All four start over with the new game day, in ${time}.`);
  return lines;
}
