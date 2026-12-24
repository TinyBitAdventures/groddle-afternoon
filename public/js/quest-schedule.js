/**
 * New quests open a week or so apart (Austin 2026-12-19: "we should roll out new quest gradually not
 * all at once. May pace them out 1 or 2 per week?"). Ours: Glitch added quests with its releases.
 *
 * A quest listed here is built and shipped ahead, but no one is offered it before its date: the
 * quest offers (quest-offers.js eligibleTrigger) and each made quest's own offer
 * (craftyQuestToOffer and the like) ask questScheduledOpen first. A quest already in a player's
 * log is never taken away. Online the date is read on the server's clock (server-clock.js), so
 * a changed computer clock opens nothing early; solo falls back to the device clock, which only
 * opens a quest early for that one player.
 *
 * Dates open at 20:00 UTC (noon Pacific, as seasons.js parseSeasonDate). QA: ?questdate=YYYY-MM-DD.
 * Austin 2026-12-19, Explainer dec-19-quests-for-finished-features.
 */
import { serverClockNow } from './server-clock.js?v=168162dd';

/** Quest class id -> the date it is first offered (YYYY-MM-DD). Unlisted quests open as they ship. */
export const QUEST_SCHEDULE = Object.freeze({
  // Call 3 (A): the Magic Rock's Make It Yours (js/make-it-yours-quest.js).
  make_it_yours: '2026-12-28',
  // Call 2 (A): the Magic Rock's Group Hall tour, Hall Monitor (js/hall-tour-quest.js).
  group_hall_tour: '2027-01-04',
  // Call 6 (A): A Day's Work, which Tiny Speck started and never finished (quests/daily_mechanics.js;
  // js/days-work-quest.js).
  daily_mechanics: '2027-01-11',
  // Animal Friend (quests/animal_friend.js, "Pet an animal in every hub of the world") had January 18, 2027 and
  // now has no date, so nothing offers or announces it: in Glitch only Piggies could be petted, and some regions
  // have none on an open street, so it needs a rule first (Austin 2026-12-24, Explainer dec-24-bugs-for-later
  // call 6, A). It stays on the Idea List.
  // Call 1 (A): the Magic Rock's Finding Your Way, held until the Resource Finder left the Testers' Lab
  // (Explainer dec-19-evening-check call 15, A; js/finding-your-way-quest.js).
  finding_your_way: '2027-01-25',
  // I699: the Magic Rock's Every Tool in the Box, for a Big Toolbox (js/big-toolbox.js).
  every_tool_in_the_box: '2027-02-01',
});

/** The moment a quest opens, in ms, or 0 when it is not scheduled. PURE. */
export function questOpensAt(id, schedule = QUEST_SCHEDULE) {
  const m = String(schedule[id] || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 20, 0, 0) : 0;
}

/** True when quest `id` may be offered at `now`. PURE. */
export function questScheduledOpen(id, now, schedule = QUEST_SCHEDULE) {
  const at = questOpensAt(id, schedule);
  return !at || Number(now) >= at;
}

/** The QA date (?questdate=YYYY-MM-DD at noon Pacific), or null. PURE. */
export function parseQuestDate(text) {
  const m = String(text || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 20, 0, 0) : null;
}

/** True on the online play page (/play/online/), where a QA date must never open a quest early. PURE. */
export function onlineQuestPage(path) {
  return /\/play\/online(\/|$)/.test(String(path || ''));
}

/**
 * Now, for the schedule: the QA date when given on a solo page, else the server-synced clock.
 * Online the QA date is ignored (release red-team 2026-12-19: ?questdate= opened scheduled quests early
 * in live saves).
 */
export function questScheduleNow(loc = globalThis.location) {
  let qa = null;
  try {
    if (!onlineQuestPage(loc?.pathname)) qa = parseQuestDate(new URLSearchParams(loc?.search || '').get('questdate'));
  } catch { qa = null; }
  return qa ?? serverClockNow();
}
