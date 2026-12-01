/**
 * Meditation Station (quests/meditativearts_meditation_station.js), pure rules.
 *
 * Source: "Visit the same street at least once every 6 game days and meditate
 * for 60 seconds. Do so on 11 game days." The shipped quest file only kept one
 * requirement (counter meditation_time, 60), which any minute of meditation
 * anywhere satisfies; the server never tracked the street or the days. The
 * remake runs the quest as written:
 *  - the first street where you meditate 60 seconds in a game day while the
 *    quest is active becomes your station (a shorter session elsewhere before
 *    that day counts does not pin the station);
 *  - a game day counts once you have meditated 60 seconds there that day
 *    (sessions add up);
 *  - more than 6 game days between counted days breaks the practice: the count
 *    starts again (the next meditation picks the station afresh);
 *  - 11 counted game days complete it (counter meditation_station_days).
 * Rewards stay source-exact (1,000 iMG, 500 currants, 50 energy, 100 Cosma
 * favor); the quest is repeatable ("keep finding new places to practice").
 *
 * #856: the quest never speaks after a meditation on another street. Glitch's quest said nothing during or
 * after a meditation (focusing_orb.js 845 only counted meditation_time), and our "Your meditation station is
 * X. Meditate there..." line, coming right after Glitch's "Darn. Got distracted.", read as the quest cutting
 * the meditation short. Where the station is, and today's seconds, are on the quest's card (stationHint).
 */

export const STATION_QUEST = 'meditativearts_meditation_station';
export const STATION_COUNTER = 'meditation_station_days';
export const STATION_DAYS = 11;
export const STATION_MAX_GAP_DAYS = 6;
export const STATION_SECONDS = 60;

const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
const cleanTsid = (v) => String(v || '').replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 64);

export function normalizeStationState(seed = {}) {
  const src = seed && typeof seed === 'object' ? seed : {};
  const tsid = cleanTsid(src.tsid);
  return {
    tsid,
    label: tsid ? String(src.label || '').slice(0, 80) : '',
    days: tsid ? Math.min(STATION_DAYS, whole(src.days)) : 0,
    lastDay: tsid && src.lastDay != null && Number.isFinite(Number(src.lastDay)) ? Math.floor(Number(src.lastDay)) : null,
    today: src.today != null && Number.isFinite(Number(src.today)) ? Math.floor(Number(src.today)) : null,
    todaySeconds: whole(src.todaySeconds),
  };
}

/**
 * One finished meditation session. `day` is the game-day index (game-day.js
 * getGameDayStartMs / GAME_DAY_MS). Returns the next state plus what happened:
 * { state, counted, reset, wrongStreet, days, done }.
 */
export function recordStationSession(prev, { tsid, label = '', seconds = 0, day } = {}) {
  let s = normalizeStationState(prev);
  const at = cleanTsid(tsid);
  const d = Math.floor(Number(day));
  const out = { counted: false, reset: false, wrongStreet: false };
  if (!at || !Number.isFinite(d) || whole(seconds) <= 0) return { state: s, ...out, days: s.days, done: s.days >= STATION_DAYS };
  const lapsed = s.lastDay != null && d - s.lastDay > STATION_MAX_GAP_DAYS;
  if (s.tsid && lapsed) {
    // Practice broken: start again, wherever you are now.
    s = normalizeStationState({});
    out.reset = true;
  }
  if (s.tsid && s.tsid !== at && s.days === 0) {
    // No day has counted yet, so nothing is pinned: the station moves here.
    s = normalizeStationState({});
  }
  if (s.tsid && s.tsid !== at) {
    return { state: s, ...out, wrongStreet: true, days: s.days, done: s.days >= STATION_DAYS };
  }
  if (!s.tsid) s = { ...s, tsid: at, label: String(label || at).slice(0, 80) };
  if (s.today !== d) s = { ...s, today: d, todaySeconds: 0 };
  s = { ...s, todaySeconds: s.todaySeconds + whole(seconds) };
  if (s.lastDay !== d && s.todaySeconds >= STATION_SECONDS && s.days < STATION_DAYS) {
    s = { ...s, days: s.days + 1, lastDay: d };
    out.counted = true;
  }
  return { state: s, ...out, days: s.days, done: s.days >= STATION_DAYS };
}

/** Short status for the activity feed. */
export function stationMessage(result) {
  const s = result.state;
  // #856: meditation off the station is just meditation; the quest's card says where the station is.
  if (result.wrongStreet) return '';
  if (result.counted) {
    return result.done
      ? `That's ${STATION_DAYS} game days of practice at ${s.label}. Enlightenment awaits!`
      : `Meditation Station: day ${s.days} of ${STATION_DAYS} at ${s.label}. Come back within ${STATION_MAX_GAP_DAYS} game days.`;
  }
  if (result.reset) return `It has been more than ${STATION_MAX_GAP_DAYS} game days, so your practice starts over at ${s.label || 'this street'}.`;
  if (s.tsid && s.lastDay !== s.today && s.todaySeconds < STATION_SECONDS) {
    return `Meditation Station: ${s.todaySeconds} of ${STATION_SECONDS} seconds today at ${s.label}.`;
  }
  return '';
}

/**
 * #856: the Meditation Station card's line in the Quests sheet: the station, today's seconds there and how
 * long you may stay away. `day` is the current game-day index (as recordStationSession's).
 */
export function stationHint(prev, day) {
  const s = normalizeStationState(prev);
  const d = Math.floor(Number(day));
  if (!s.tsid) return `Your station is the first street where you meditate ${STATION_SECONDS} seconds in a game day. Short sessions there add up.`;
  const name = s.label || 'your street';
  if (Number.isFinite(d) && s.lastDay != null && d - s.lastDay > STATION_MAX_GAP_DAYS) {
    return `It has been more than ${STATION_MAX_GAP_DAYS} game days since ${name} counted, so the next street where you meditate ${STATION_SECONDS} seconds starts it again.`;
  }
  const seconds = Number.isFinite(d) && s.today === d ? s.todaySeconds : 0;
  const countedToday = Number.isFinite(d) && s.lastDay === d;
  const left = s.lastDay != null && Number.isFinite(d) ? STATION_MAX_GAP_DAYS - (d - s.lastDay) : null;
  const today = countedToday
    ? `Today has counted. Come back within ${STATION_MAX_GAP_DAYS} game days.`
    : `Today: ${Math.min(seconds, STATION_SECONDS)} of ${STATION_SECONDS} seconds.${left != null ? ` Come back within ${left} game day${left === 1 ? '' : 's'}.` : ''}`;
  return `Your station: ${name}. ${today} Meditating anywhere else is fine, it just does not count here.`;
}
