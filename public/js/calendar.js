/**
 * The Calendar (register G800): the events the game runs on real dates and the Feats, on a real-world
 * calendar. Pure (no DOM); js/features/calendar-feature.js draws it.
 *
 * What Glitch had:
 *  - A Calendar button in the clock's dialog (glitch-client DateTimeDialog.as 131-160: "Calendar",
 *    tip "Opens in a new window"), which opened the website's /calendar/ page
 *    (TSFrontController.as openCalendarPage 4353-4358). The Butler pointed at it: "If you ever want
 *    to know what date it is - if such things are important to you - look at the calendar by
 *    clicking the time in the top right, then the calendar icon. Ta-da!" (items/include/
 *    butler_hints.js:101).
 *  - The page (glitch.com/calendar/, Wayback 2012-10-25) showed one Ur year: "Right at this very
 *    moment, it's 9:15pm, Hairday, the 16th of Fever, Year 25", then each month as a grid of
 *    eight-day weeks (Hairday to Fabday), each day with a tip "About 14 real world days ago", the
 *    holidays of Ur's calendar on their days (AlphCon, Lemadan, Pot Twoday, Root, Sprinkling,
 *    Croppaday, Belabor Day, Recurse Eve and Zilloween on 37 Remember: API calendar.getHolidays, the
 *    developer docs' time page, research/wayback/raw/developer/gtg_developer_docs_time_.txt 130-149),
 *    each Feat as a bar across the six Ur days of its 24 real hours, and "Today".
 *
 * What the remake shows instead (Austin 2026-11-30, inventions register real-world-calendar): "the
 * calendar should show only the events by real times. Zilloween in Oct, Thanksgiving on Thanksgiving
 * week and Glitchmas during Christmas and so forth." Ur's months run about seven times a real year, so
 * the Ur grid put Zilloween in December. So the window is a real calendar: real months and weekdays in
 * the player's own time zone (fmtLocal), today marked, and on their real days the events the game runs
 * on real dates (js/seasons.js SEASONS with REAL_WINDOWS, PI_DAY and potLuckWindow, the one source of
 * the dates: Zilloween, Glitchmas and Pi Day from Glitch, Pot Luck Day and Happy New Ur ours, with
 * Happy New Ur's countdown day and its six Groddle midnights: newUrEve), and the Feats: online the
 * shared Feat's turns (js/feats-mp.js runAt, one a real day), solo your own Feats (js/solo-feats.js)
 * on the day each opens again. Ur's own holidays and Ur's own Zilloween are not on it (Ur's Zilloween
 * no longer runs either: seasons.js). Today's Ur date stays as one small line (urLine), as the clock
 * shows Ur time.
 */

import { dametimeParts } from './game-day.js?v=fbd5cf0d';
import { PI_DAY, REAL_WINDOWS, SEASONS, SEASON_TIME_ZONE, potLuckWindow, urDate } from './seasons.js?v=05dd1fae';
import { MP_ORDER, RUN_EPOCH_MS, RUN_MS, inEvent, runAt } from './feats-mp.js?v=67ad32a9';
import { FEAT_BY_ID } from './solo-feats.js?v=c0bd6509';
import { EVE as NEW_UR_EVE, NEW_UR_TEXT, newUrMidnights } from './new-ur.js?v=de16e575';

export const CALENDAR_TEXT = Object.freeze({
  title: 'Calendar',
  button: 'Calendar',
  clockTip: 'Calendar: events and Feats',
  ur: (p) => `On Ur: ${p.monthDay} ${p.month}, Year ${p.year}`,
  today: 'Today',
  onNow: 'On now',
  comingUp: 'Coming up',
  feats: 'Feats',
  featNow: "Today's Feat",
  featNext: 'Next Feats',
  featDay: (title) => `Feat: ${title}`,
  featOpens: (title) => `Feat opens again: ${title}`,
  soloFeats: 'In solo your Feats are your own: every Feat is open until you finish it, and a finished one opens again a game week later.',
  soloOpen: (n) => `${n} Feat${n === 1 ? '' : 's'} open now.`,
  soloDone: 'Opens again',
  allOpen: 'All of them are open now.',
  earlier: 'Earlier months',
  later: 'Later months',
  fromGlitch: 'From Glitch',
  ours: 'A Groddle original',
  yourTime: 'Dates and times are in your own time zone.',
  tapDay: 'Tap a day to see what is on.',
  starts: (time) => `from ${time}`,
  ends: (time) => `until ${time}`,
  close: 'Close',
});

const DAY_MS = 86_400_000;
const whole = (v) => Math.floor(Number(v) || 0);

/** The small line under the header: "On Ur: 8 Remember, Year 125" (the clock shows Ur time). */
export function urLine(t = Date.now()) {
  return CALENDAR_TEXT.ur(dametimeParts(t));
}

/* ------------------------------------------------------------ real-world dates */

const zoneFormats = new Map();
/** Calendar parts of a real time in a time zone: { y, m, d, h, mi, s, wd (0 Sunday .. 6 Saturday) }. */
function zoneParts(t, timeZone) {
  let f = zoneFormats.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' });
    zoneFormats.set(timeZone, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour) % 24, mi: Number(p.minute), s: Number(p.second), wd };
}

/** The player's own time zone (opts.timeZone for tests). */
export function zoneOf(opts = {}) {
  if (opts.timeZone) return opts.timeZone;
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Midnight starting a calendar date in a time zone, in ms (the date may overflow: Nov 31 is Dec 1). */
export const zoneMidnight = (y, m, d, timeZone) => zoneMoment(y, m, d, 0, 0, timeZone);

/**
 * A date and time of day in a time zone, in ms (#1457: the Ur date converter). A time the clocks skip
 * lands beside the gap; one they repeat is one of the two.
 */
export function zoneMoment(y, m, d, h, mi, timeZone) {
  const want = Date.UTC(y, m - 1, d, h, mi);
  let t = want;
  for (let i = 0; i < 4; i += 1) {
    const p = zoneParts(t, timeZone);
    const diff = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - want;
    if (!diff) return t;
    t -= diff;
  }
  return t;
}

/** Midnight starting a calendar date on Ur's clock (Pacific: seasons.js SEASON_TIME_ZONE), in ms. */
export const urMidnight = (y, m, d) => zoneMidnight(y, m, d, SEASON_TIME_ZONE);

/** A whole-day window on Ur's clock from [m, d] to [m, d] inclusive (may wrap the year), starting in year y. */
function urDays(y, from, to) {
  const wraps = to[0] * 100 + to[1] < from[0] * 100 + from[1];
  return { start: urMidnight(y, from[0], from[1]), end: urMidnight(wraps ? y + 1 : y, to[0], to[1] + 1) };
}

/**
 * Each dated event's window in calendar year y, [start, end) in ms, as seasons.js turns it on:
 * whole days on Ur's clock (REAL_WINDOWS, potLuckWindow), Pi Day by its UTC test (PI_DAY, isPiDay).
 */
export function eventWindow(id, y) {
  if (REAL_WINDOWS[id]) return urDays(y, REAL_WINDOWS[id].from, REAL_WINDOWS[id].to);
  if (id === 'pot_luck_day') {
    const w = potLuckWindow(y);
    return urDays(y, w.from, w.to);
  }
  if (id === 'pi_day') {
    const start = Date.UTC(y, PI_DAY.month - 1, PI_DAY.day) - PI_DAY.slackHours * 3_600_000;
    return { start, end: start + (24 + 2 * PI_DAY.slackHours) * 3_600_000 };
  }
  return null;
}

const eventRow = (id, w, t) => {
  const def = SEASONS[id];
  return { id, label: def.label, start: w.start, end: w.end, on: w.start <= t && t < w.end, glitch: def.source !== 'designed', blurb: def.blurb };
};

/**
 * The events on now or coming next, one row each, on now first, then soonest: { id, label, start,
 * end, on, glitch (from Glitch, or the remake's), blurb } (Happy New Ur's countdown day adds midnights).
 */
export function calendarEvents(now = Date.now()) {
  const t = whole(now);
  const y = urDate(t).y;
  const rows = [];
  for (const id of Object.keys(SEASONS)) {
    let pick = null;
    for (const yy of [y - 1, y, y + 1]) {
      const w = eventWindow(id, yy);
      if (w && w.end > t && (!pick || w.start < pick.start)) pick = w;
    }
    if (pick) rows.push(eventRow(id, pick, t));
  }
  // G1195: Happy New Ur's countdown day, December 31, with its six Groddle midnights (js/new-ur.js).
  const eve = newUrEve(t);
  if (eve) rows.push(eve);
  rows.sort((a, b) => Number(b.on) - Number(a.on) || a.start - b.start);
  return rows;
}

/** The countdown day's row for the one in calendar year yy (December 31 on Ur's clock). */
function eveRow(yy, t) {
  const start = urMidnight(yy, NEW_UR_EVE.m, NEW_UR_EVE.d);
  const end = urMidnight(yy, NEW_UR_EVE.m, NEW_UR_EVE.d + 1);
  const midnights = newUrMidnights(yy).map(({ index, at, big }) => ({ index, at, big }));
  return { id: 'new_ur_eve', label: NEW_UR_TEXT.calendarLabel, start, end, on: start <= t && t < end, glitch: false, blurb: SEASONS.new_ur.blurb, midnights };
}

/**
 * The countdown day still to come or on (December 31 on Ur's clock): a calendarEvents row with
 * `midnights` ({ index, at, big }, the six Groddle midnights, the big one the party).
 */
export function newUrEve(now = Date.now()) {
  const t = whole(now);
  const y = urDate(t).y;
  for (const yy of [y - 1, y]) {
    const row = eveRow(yy, t);
    if (row.end > t) return row;
  }
  return null;
}

/** "Groddle midnights: 1:00 AM, 5:00 AM, 9:00 AM, 1:00 PM (the party), 5:00 PM, 9:00 PM" in your own zone. */
export function midnightsLine(midnights, opts = {}) {
  const f = new Intl.DateTimeFormat(opts.locale || undefined, { hour: 'numeric', minute: '2-digit', ...(opts.timeZone ? { timeZone: opts.timeZone } : {}) });
  return `${NEW_UR_TEXT.calendarMidnights}: ${midnights.map((m) => `${f.format(new Date(m.at))}${m.big ? ` (${NEW_UR_TEXT.calendarBig})` : ''}`).join(', ')}`;
}

/** Every occurrence of every event (and Happy New Ur's countdown day) that touches [from, to), soonest first. */
export function eventsBetween(from, to, now = Date.now()) {
  const t = whole(now);
  const y0 = urDate(from).y - 1;
  const y1 = urDate(to).y;
  const rows = [];
  for (let yy = y0; yy <= y1; yy += 1) {
    for (const id of Object.keys(SEASONS)) {
      const w = eventWindow(id, yy);
      if (w && w.start < to && w.end > from) rows.push(eventRow(id, w, t));
    }
    const eve = eveRow(yy, t);
    if (eve.start < to && eve.end > from) rows.push(eve);
  }
  return rows.sort((a, b) => a.start - b.start);
}

/** "2026-11" for a month, "2026-11-22" for a day. */
const pad = (n) => String(n).padStart(2, '0');
export const monthKey = (y, m) => `${y}-${pad(m)}`;
export const dayKey = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

/** The month `offset` months after the one holding real time t in the zone: { y, m }. */
export function monthAt(t, offset = 0, opts = {}) {
  const p = zoneParts(whole(t), zoneOf(opts));
  const i = p.y * 12 + (p.m - 1) + whole(offset);
  return { y: Math.floor(i / 12), m: (i % 12) + 1 };
}

/**
 * One real month in the player's zone: { y, m, key, name ("November 2026"), lead (blank cells before
 * the 1st, weeks from Sunday), days: [{ y, m, d, key, weekDay (0 Sunday), start, end }] }.
 */
export function realMonth(y, m, opts = {}) {
  const tz = zoneOf(opts);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days = [];
  for (let d = 1; d <= n; d += 1) {
    const start = zoneMidnight(y, m, d, tz);
    days.push({ y, m, d, key: dayKey(y, m, d), weekDay: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), start, end: zoneMidnight(y, m, d + 1, tz) });
  }
  const name = new Intl.DateTimeFormat(opts.locale || undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 15)));
  return { y, m, key: monthKey(y, m), name, lead: days[0].weekDay, days, start: days[0].start, end: days[n - 1].end };
}

/** The weekday heads, Sunday first, in the player's locale ("Sun".."Sat"). */
export function weekdayNames(opts = {}) {
  const f = new Intl.DateTimeFormat(opts.locale || undefined, { weekday: 'short', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, i) => f.format(new Date(Date.UTC(2026, 10, 1 + i))));
}

/**
 * The events (eventsBetween rows) on a day ({ start, end }): { row, whole (on all day), from (it starts
 * during the day), to (it ends during the day) }.
 */
export function dayEvents(day, rows) {
  return rows
    .filter((r) => r.start < day.end && r.end > day.start)
    .map((row) => ({ row, whole: row.start <= day.start && row.end >= day.end, from: row.start > day.start ? row.start : null, to: row.end < day.end ? row.end : null }));
}

/* ------------------------------------------------------------------- Feats */

/**
 * The shared Feat's turns online (feats-mp.js: one a real day, MP_ORDER in turn). anchor is the
 * run the server sent (its feat and start, on this page's clock), so a schedule the server shifted
 * is followed; without one it is runAt (the live server runs no shift). { n, idx } of that run, and
 * the days an event Feat takes (I282, run.event) when it has some.
 */
export function featAnchor(now = Date.now(), run = null) {
  const at = turnAnchor(now, run);
  return run?.event ? { ...at, event: run.event } : at;
}

function turnAnchor(now, run) {
  const k = MP_ORDER.length;
  if (run && FEAT_BY_ID[run.feat] && MP_ORDER.includes(run.feat) && Number.isFinite(Number(run.start))) {
    return { n: Math.round((Number(run.start) - RUN_EPOCH_MS) / RUN_MS), idx: MP_ORDER.indexOf(run.feat) };
  }
  const r = runAt(now);
  return { n: r.run, idx: ((r.run % k) + k) % k };
}

/** The Feat run covering real time t: { n, feat, title, start, end }. */
export function featRunAt(t, anchor) {
  const k = MP_ORDER.length;
  const n = Math.floor((whole(t) - RUN_EPOCH_MS) / RUN_MS);
  const start = RUN_EPOCH_MS + n * RUN_MS;
  // The middle of the run: the event's times came over the server's clock, a moment off this one.
  const feat = inEvent(anchor.event, start + RUN_MS / 2) ? anchor.event.feat : MP_ORDER[(((anchor.idx + n - anchor.n) % k) + k) % k];
  return { n, feat, title: FEAT_BY_ID[feat]?.title || feat, start, end: start + RUN_MS };
}

/** The Feat on now and the next `count` after it. */
export function featTurns(now = Date.now(), run = null, count = 7) {
  const anchor = featAnchor(now, run);
  const cur = featRunAt(now, anchor);
  const out = [cur];
  for (let i = 1; i <= count; i += 1) out.push(featRunAt(cur.start + i * RUN_MS, anchor));
  return out;
}

/* ---------------------------------------------------------------- wording */

/** The page's tip: "About 12 real world days from now" / "About 4 real world hours ago". */
export function aboutWhen(t, now = Date.now()) {
  const diff = whole(t) - whole(now);
  const a = Math.abs(diff);
  let n;
  let unit;
  if (a < 90 * 60_000) {
    n = Math.max(1, Math.round(a / 60_000));
    unit = 'minute';
  } else if (a < 2 * DAY_MS) {
    n = Math.round(a / 3_600_000);
    unit = 'hour';
  } else {
    n = Math.round(a / DAY_MS);
    unit = 'day';
  }
  return `About ${n} real world ${unit}${n === 1 ? '' : 's'} ${diff >= 0 ? 'from now' : 'ago'}`;
}

/** A real time in the player's own zone (opts.timeZone for tests): "Sun, Nov 22, 12:00 AM". */
export function fmtLocal(t, opts = {}) {
  const f = new Intl.DateTimeFormat(opts.locale || undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    ...(opts.timeZone ? { timeZone: opts.timeZone } : {}),
  });
  return f.format(new Date(whole(t)));
}

/** "Sun, Nov 22, 12:00 AM to Mon, Nov 30, 12:00 AM". */
export const fmtSpan = (start, end, opts) => `${fmtLocal(start, opts)} to ${fmtLocal(end, opts)}`;

/** A time of day in the player's own zone: "3:00 AM". */
export function fmtTime(t, opts = {}) {
  return new Intl.DateTimeFormat(opts.locale || undefined, { hour: 'numeric', minute: '2-digit', ...(opts.timeZone ? { timeZone: opts.timeZone } : {}) }).format(new Date(whole(t)));
}
