/**
 * The day's history (players/inc_daily_history.js) and the New Day screen's look back at it
 * (players/player.js doNewDay 885-975, client NewDayView.as 273-430).
 *
 * Glitch kept a small record per game day: imagination gained (inc_stats.js 280, 499
 * daily_history_increment('imagination')), energy spent (inc_metabolics.js 134 'energy_consumed'),
 * levels reached (inc_stats.js 400 'level_up'), and lists of quests finished (inc_quests.js 411),
 * skills learned (inc_skills.js 1472), badges (inc_achievements.js 435 'achievements') and
 * collections (424 'collections'; a collection trophy goes in that list, not the badges). At the
 * new day, doNewDay read the last day you played (last_online_gameday) into the new_day message and
 * emptied the record (daily_history_reset) once the screen was sent.
 *
 * Here the record is kept in the save, keyed by the game day the game is still on (the day the next
 * new day turns away from), and read back by the New Day screen. Pure: no DOM, no clock.
 */

/** The labels a day can hold, as inc_daily_history.js names them. */
export const DAILY_COUNTERS = Object.freeze(['imagination', 'energy_consumed', 'level_up']);
export const DAILY_LISTS = Object.freeze(['quests_completed', 'skills_learned', 'achievements']);
/** Days kept at once: the day under way and the ones before it the screen never showed (a cap that keeps the save small). */
export const DAILY_HISTORY_DAYS = 3;
const LIST_CAP = 200;

function cleanDay(raw) {
  const day = {};
  if (!raw || typeof raw !== 'object') return day;
  for (const k of DAILY_COUNTERS) {
    const n = Math.round(Number(raw[k]) || 0);
    if (n > 0) day[k] = Math.min(1e12, n);
  }
  for (const k of DAILY_LISTS) {
    if (!Array.isArray(raw[k])) continue;
    const list = raw[k].filter((v) => typeof v === 'string' && v).slice(0, LIST_CAP);
    if (list.length) day[k] = list;
  }
  return day;
}

/** A record as the save holds it: { days: { '<game day key>': { label: value } } }, newest DAILY_HISTORY_DAYS kept. */
export function normalizeDailyHistory(raw) {
  const days = {};
  const src = raw && typeof raw === 'object' && raw.days && typeof raw.days === 'object' ? raw.days : {};
  const keys = Object.keys(src).filter((k) => typeof k === 'string' && k).sort().slice(-DAILY_HISTORY_DAYS);
  for (const k of keys) days[k] = cleanDay(src[k]);
  return { days };
}

export function createDailyHistory() {
  return { days: {} };
}

function dayOf(h, dayKey) {
  h.days ||= {};
  if (!h.days[dayKey]) {
    h.days[dayKey] = {};
    const keys = Object.keys(h.days).sort();
    while (keys.length > DAILY_HISTORY_DAYS) delete h.days[keys.shift()];
  }
  return h.days[dayKey];
}

/** daily_history_increment(label, value) on `dayKey`. */
export function dailyIncrement(h, dayKey, label, value) {
  const n = Number(value) || 0;
  if (!dayKey || !DAILY_COUNTERS.includes(label) || n <= 0) return h;
  const day = dayOf(h, dayKey);
  day[label] = Math.min(1e12, (Number(day[label]) || 0) + n);
  return h;
}

/** daily_history_push(label, value) on `dayKey`. */
export function dailyPush(h, dayKey, label, value) {
  if (!dayKey || !DAILY_LISTS.includes(label) || typeof value !== 'string' || !value) return h;
  const day = dayOf(h, dayKey);
  day[label] ||= [];
  if (day[label].length < LIST_CAP) day[label].push(value);
  return h;
}

/**
 * doNewDay's read of `dayKey` (the day just ended: last_online_gameday), as the new_day message
 * carried it: stats_yesterday, new_level (only when a level was reached), complete_quests,
 * new_skills, new_badges and complete_collections (split by `isCollection`). Null when nothing
 * was kept for that day. Does not change the record.
 */
export function newDayRecap(h, dayKey, { level = 0, isCollection = () => false } = {}) {
  const day = h?.days?.[dayKey];
  if (!day) return null;
  const badges = [];
  const collections = [];
  for (const id of new Set(day.achievements || [])) (isCollection(id) ? collections : badges).push(id);
  return {
    dayKey,
    imagination: Number(day.imagination) || 0,
    energy: Number(day.energy_consumed) || 0,
    newLevel: Number(day.level_up) > 0 ? Math.max(0, Number(level) || 0) : 0,
    quests: [...new Set(day.quests_completed || [])],
    skills: [...new Set(day.skills_learned || [])],
    badges,
    collections,
  };
}

/** daily_history_reset after the screen was sent: only the day now under way is kept. */
export function resetDailyHistory(h, keepKey = '') {
  const keep = keepKey && h?.days?.[keepKey] ? { [keepKey]: h.days[keepKey] } : {};
  h.days = keep;
  return h;
}

const commas = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');

/**
 * NewDayView.as 300-305: "Yesterday, you gained 37,338 imagination and spent 6,052 energy",
 * then " &#8212; and reached Level 29" when a level was reached (here with a comma: the game's
 * words never use the long dash). Parts are { text, tone } so a page can colour the figures
 * (new_day_gained teal, new_day_spent red).
 */
export function newDayYesterdayParts(recap) {
  if (!recap) return [];
  const parts = [
    { text: 'Yesterday, you gained ' },
    { text: `${commas(recap.imagination)} imagination`, tone: 'gained' },
    { text: ' and spent ' },
    { text: `${commas(Math.abs(recap.energy))} energy`, tone: 'spent' },
  ];
  if (recap.newLevel) parts.push({ text: ', and reached ' }, { text: `Level ${recap.newLevel}`, tone: 'gained' });
  return parts;
}

export function newDayYesterdayLine(recap) {
  return newDayYesterdayParts(recap).map((p) => p.text).join('');
}

/** NewDayView.as buildElements 322-430: at most two pictures a box. */
export const NEW_DAY_ELEMENT_ICONS = 2;

/**
 * The boxes under the line, in NewDayView's order: skills, collections, badges, quests. Each is
 * { kind, count, lines: [first, second], ids } ("1 new / skill", "2 collections / complete",
 * "3 new / badges", "1 quest / finished"); the tooltip is the names joined with ", ".
 */
export function newDayElements(recap) {
  if (!recap) return [];
  const out = [];
  const add = (kind, ids, lines) => {
    if (ids?.length) out.push({ kind, count: ids.length, lines, ids: [...ids] });
  };
  const n = (list) => list?.length || 0;
  add('skills', recap.skills, [`${n(recap.skills)} new`, n(recap.skills) > 1 ? 'skills' : 'skill']);
  add('collections', recap.collections, [`${n(recap.collections)} ${n(recap.collections) !== 1 ? 'collections' : 'collection'}`, 'complete']);
  add('badges', recap.badges, [`${n(recap.badges)} new`, n(recap.badges) !== 1 ? 'badges' : 'badge']);
  add('quests', recap.quests, [`${n(recap.quests)} ${n(recap.quests) !== 1 ? 'quests' : 'quest'}`, 'finished']);
  return out;
}

/**
 * What changed between two looks at the player (the feature samples every frame): energy that
 * went down is spent, imagination that went up is gained, a higher level is a level reached, and
 * ids new to a list were finished, learned or earned. `before` null is the first look (nothing).
 */
export function sampleDelta(before, now) {
  const out = { energy: 0, imagination: 0, levels: 0, quests: [], skills: [], badges: [] };
  if (!before || !now) return out;
  const de = (Number(before.energy) || 0) - (Number(now.energy) || 0);
  if (de > 0) out.energy = de;
  const di = (Number(now.imagination) || 0) - (Number(before.imagination) || 0);
  if (di > 0) out.imagination = di;
  const dl = (Number(now.level) || 0) - (Number(before.level) || 0);
  if (dl > 0 && Number(before.level) > 0) out.levels = dl;
  for (const [k, key] of [['quests', 'quests'], ['skills', 'skills'], ['badges', 'badges']]) {
    const was = before[key];
    const is = now[key];
    if (!Array.isArray(is) || !Array.isArray(was) || is.length === was.length) continue;
    const seen = new Set(was);
    out[k] = is.filter((id) => typeof id === 'string' && !seen.has(id));
  }
  return out;
}
