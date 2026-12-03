/**
 * Meditation Station (quests/meditativearts_meditation_station.js): Glitch's rule, and the carry-over
 * for runs started under the remake's old one.
 *
 * Glitch's quest has one requirement, counter meditation_time 60 ("Meditate for 60 seconds"), counted
 * by items/focusing_orb.js 845 (pc.quests_inc_counter('meditation_time', seconds)) after every
 * meditation, on any street. The remake runs it that way: js/meditation.js sends meditation_seconds,
 * routed to meditation_time (quest-offers.js COUNTER_ROUTES), so no code here counts anything.
 *
 * #856 (Austin 2026-12-02): the remake used to ask for meditation on one street on 11 game days, the
 * days at most 6 game days apart (requirement meditation_station_days, the practice record saved
 * with the meditation feature as `station`). That rule is retired (register entry
 * meditation-station-same-street, dropped). A run under it carries over once (settleStationQuest):
 * any meditation it recorded counts as the full 60 seconds. A counted day was already 60 seconds
 * in one go of the old record; a run with no counted day may have lost them, since a lapse of more
 * than 6 game days cleared the record (#856: 2 of 11 days became 0 of 11 and 29 seconds), so
 * the record cannot tell those runs from a shorter one.
 */

export const STATION_QUEST = 'meditativearts_meditation_station';
export const STATION_COUNTER = 'meditation_time';
export const STATION_SECONDS = 60;
/** The retired requirement's counter: its presence in a run's progress marks a run under the old rule. */
export const LEGACY_STATION_COUNTER = 'meditation_station_days';

const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));

/**
 * #947: whether the old practice record belongs to this run. The old rule counted a day in the record
 * and in the run's progress together (a lapse reset both), but never cleared the record when the quest
 * finished (the next meditation with no run active did), so a run taken again right after turning one
 * in kept the finished run's record: 11 days, a street, 60 seconds. A record with more counted days
 * than the run's progress is an earlier run's and carries nothing.
 */
export function stationRecordInRun(progress = {}, legacy = null) {
  if (!legacy || typeof legacy !== 'object') return false;
  return whole(legacy.days) <= whole(progress?.[LEGACY_STATION_COUNTER]);
}

/**
 * Seconds a run under the old rule carries into meditation_time: the full 60 when its progress or
 * its own practice record (stationRecordInRun) shows any meditation (a counted day, a pinned street,
 * seconds today), else none.
 */
export function stationCarrySeconds(progress = {}, legacy = null) {
  const days = whole(progress?.[LEGACY_STATION_COUNTER]);
  const rec = stationRecordInRun(progress, legacy) ? legacy : {};
  const meditated = days > 0 || whole(rec.days) > 0 || whole(rec.todaySeconds) > 0 || Boolean(String(rec.tsid || '').trim());
  return meditated ? STATION_SECONDS : 0;
}

/**
 * Once per run under the old rule: drops the retired counter and raises meditation_time by the
 * carry (never lowers it). Returns null when there is nothing to settle, else
 * { credit, seconds, complete }.
 */
export function settleStationQuest(questState, legacy = null) {
  const quest = questState?.active?.[STATION_QUEST];
  const progress = quest?.progress;
  if (!progress || typeof progress !== 'object' || !(LEGACY_STATION_COUNTER in progress)) return null;
  const credit = stationCarrySeconds(progress, legacy);
  delete progress[LEGACY_STATION_COUNTER];
  const seconds = Math.min(STATION_SECONDS, Math.max(whole(progress[STATION_COUNTER]), credit));
  progress[STATION_COUNTER] = seconds;
  return { credit, seconds, complete: seconds >= STATION_SECONDS };
}

/** The old practice record still waiting to be carried: kept only while a run under the old rule is active. */
export function legacyStationPending(questState) {
  const progress = questState?.active?.[STATION_QUEST]?.progress;
  return Boolean(progress && typeof progress === 'object' && LEGACY_STATION_COUNTER in progress);
}
