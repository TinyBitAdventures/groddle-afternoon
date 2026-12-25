/**
 * Ur's calendar, to look at (#838, Austin 2026-11-30): the Calendar window's "Ur's calendar" tab.
 * Pure (no DOM); js/features/calendar-feature.js draws it.
 *
 * The window's default is the real calendar (js/calendar.js, inventions real-world-calendar). This
 * tab shows Ur's year as Glitch's calendar page laid it out (glitch.com/calendar/, Wayback
 * 2012-10-25): "Right at this very moment, it's 9:15pm, Hairday, the 16th of Fever, Year 25", the
 * twelve months in eight-day weeks (Hairday to Fabday), today marked, and Ur's holidays on their days
 * (API calendar.getHolidays; the developer docs' time page, research/wayback/raw/developer/
 * gtg_developer_docs_time_.txt 130-149). Ur's days come from js/game-day.js (TimeController.as).
 *
 * It is for browsing only: the holidays were days on the page, with no game behind them (only
 * Zilloween had game code, common.js isZilloween), and the events the game runs stay on the real
 * calendar. Ur's own Zilloween (37 Remember on the page, Remember 25-37 in the game) is left off:
 * Zilloween runs only in October (inventions zilloween-real-dates-only).
 *
 * #1457 (ours, inventions ur-calendar-dates): the tab also turns a real date into its Ur date and an Ur
 * date into its four real hours (realToUr, urToReal), says when you were imagined and when your next
 * Ur-day is (js/ur-birthday.js urBirthdayFacts), and counts down to Ur's own New Year's Day: the year
 * ends on Recurse, its one-day month, and the next begins on 1 Primuary. Nothing here touches Happy New
 * Ur, the real New Year's Eve (js/new-ur.js).
 */

import {
  DAY_NAMES,
  GAME_DAY_MS,
  GAME_EPOCH_MS,
  GAME_YEAR_MS,
  MONTH_LENGTHS,
  MONTH_NAMES,
  dametimeParts,
} from './game-day.js?v=7985047b';
import { zoneMoment, zoneOf } from './calendar.js?v=ebf21796';

export const UR_CALENDAR_TEXT = Object.freeze({
  tabReal: 'Real calendar',
  tabUr: "Ur's calendar",
  now: (p) => `Right at this very moment, it's ${p.time}${p.ampm.toLowerCase()}, ${p.stringDayMonth}, Year ${p.year}`,
  note: "Ur's year runs about seven times a real year. Its holidays are here to look at; the events the game runs are on the real calendar.",
  year: (y) => `Year ${y}`,
  holiday: "a holiday on Ur's calendar",
  thisYear: 'This year',
  // #1457: your Ur-day, Ur's New Year and the date converter.
  you: 'You',
  imagined: (urDate, realDate) => `You were imagined on ${urDate} (${realDate}).`,
  ageNew: 'You are not an Ur year old yet.',
  age: (n) => `You are ${n} Ur ${n === 1 ? 'year' : 'years'} old.`,
  ageToday: (n) => `Happy Ur-day! You are ${n} Ur ${n === 1 ? 'year' : 'years'} old today.`,
  nextUrDay: (n, left, when) => `You turn ${n} in ${left} (${when}).`,
  buddyToday: (name, n) => `${name} is ${n} today`,
  buddySoon: (name, n, left) => `${name} turns ${n} in ${left}`,
  buddies: (list) => `Buddies' Ur-days: ${list.join('; ')}.`,
  newYearHead: "Ur's New Year",
  newYearNext: (y, left, when) => `Year ${y} begins in ${left} (${when}).`,
  newYearToday: (y) => `Happy Ur Year ${y}! Today is New Year's Day.`,
  newYearDay: "New Year's Day",
  newYearCell: 'New Year',
  newYearTip: (y) => `New Year's Day: Year ${y} begins`,
  yearEnd: "Year's end",
  yearEndTip: (y) => `Recurse, a month of one day: the last day of Year ${y}`,
  urDay: 'Your Ur-day',
  urDayMade: 'Your first day',
  urDayMadeTip: 'The day you were imagined',
  urDayTip: (n) => (n > 0 ? `Your Ur-day: ${n} Ur ${n === 1 ? 'year' : 'years'} old` : 'Your Ur-day, before you were imagined'),
  convert: 'Date converter',
  toUr: 'Real date to Ur date',
  toReal: 'Ur date to real date',
  date: 'Date',
  time: 'Time (optional)',
  yearField: 'Year',
  month: 'Month',
  day: 'Day',
  show: 'Show on the calendar',
  urTo: (from, to) => `${from}, to ${to}`,
  addTime: 'A real day covers several Ur days. Add a time for the exact one.',
  dayRuns: (from, to) => `That Ur day runs from ${from} to ${to}.`,
  realRuns: (from, to) => `${from} to ${to}`,
  pickDate: 'Pick a date.',
  early: "Ur's calendar starts on April 1, 2009.",
  late: (y) => `Pick a date before Ur's Year ${y + 1}.`,
  badUr: (y) => `Pick a year from 0 to ${y}.`,
  newYearNotice: (y) => `Happy Ur Year ${y}! Out with Recurse, in with Primuary.`,
});

/** The last Ur year the converter takes (it begins in real 2149). */
export const UR_YEAR_LAST = 999;

/**
 * Glitch's holidays as its calendar named them (developer docs, time: 130-149; the 2012 page agrees),
 * { month, from, to, label }. Zilloween (37 Remember there) is not listed: it runs only in October.
 */
export const UR_HOLIDAYS = Object.freeze([
  Object.freeze({ month: 'Primuary', from: 5, to: 5, label: 'AlphCon' }),
  Object.freeze({ month: 'Spork', from: 2, to: 2, label: 'Lemadan' }),
  Object.freeze({ month: 'Bruise', from: 3, to: 3, label: 'Pot Twoday' }),
  Object.freeze({ month: 'Candy', from: 2, to: 4, label: 'Root' }),
  Object.freeze({ month: 'Candy', from: 11, to: 11, label: 'Sprinkling' }),
  Object.freeze({ month: 'Junuary', from: 17, to: 17, label: 'Croppaday' }),
  Object.freeze({ month: 'Septa', from: 1, to: 1, label: 'Belabor Day' }),
  Object.freeze({ month: 'Eleventy', from: 11, to: 11, label: 'Recurse Eve' }),
]);

const whole = (v) => Math.floor(Number(v) || 0);

/** The 0-based day of the Ur year a month's day falls on (-1 for an unknown month). */
export function urDayOfYear(month, day) {
  const i = MONTH_NAMES.indexOf(month);
  if (i < 0) return -1;
  let d = 0;
  for (let k = 0; k < i; k += 1) d += MONTH_LENGTHS[k];
  return d + day - 1;
}

/** When Ur year `year` begins (real ms), and when one of its days does. */
export const urYearStart = (year) => GAME_EPOCH_MS + whole(year) * GAME_YEAR_MS;
export const urDayStart = (year, dayOfYear) => urYearStart(year) + dayOfYear * GAME_DAY_MS;

/**
 * One Ur year as the page laid it out: twelve months, each a list of its days with the weekday
 * column (0 Hairday .. 7 Fabday; TimeController's 307-day weekday turn) and real start and end.
 */
export function urYear(year) {
  const y = whole(year);
  const months = [];
  let doy = 0;
  for (let m = 0; m < MONTH_NAMES.length; m += 1) {
    const days = [];
    for (let d = 1; d <= MONTH_LENGTHS[m]; d += 1, doy += 1) {
      const start = urDayStart(y, doy);
      const weekDay = (((doy + 307 * y) % DAY_NAMES.length) + DAY_NAMES.length) % DAY_NAMES.length;
      days.push({ month: MONTH_NAMES[m], day: d, dayOfYear: doy, weekDay, start, end: start + GAME_DAY_MS });
    }
    months.push({ name: MONTH_NAMES[m], number: m + 1, days });
  }
  return { year: y, start: urYearStart(y), end: urYearStart(y + 1), months };
}

/** Glitch's holidays on a day ({ month, day }), by label. */
export function urHolidaysOn(day) {
  return UR_HOLIDAYS.filter((h) => h.month === day.month && day.day >= h.from && day.day <= h.to).map((h) => h.label);
}

/** The week's heads, Hairday first, cut to three letters as the page did ("Hai".."Fab"). */
export const urWeekdayHeads = () => DAY_NAMES.map((d) => d.slice(0, 3));

/** "Right at this very moment, it's 9:15pm, Hairday, the 16th of Fever, Year 25". */
export const urNowLine = (t = Date.now()) => UR_CALENDAR_TEXT.now(dametimeParts(t));

/** The Ur year holding real time t. */
export const urYearAt = (t = Date.now()) => dametimeParts(t).year;

/* ------------------------------------------------------------ #1457: dates both ways */

/** One Ur day: { year, month, day, dayOfYear, weekDay (0 Hairday), start, end } with its real start and end. */
export function urDay(year, dayOfYear) {
  const start = urDayStart(year, dayOfYear);
  const p = dametimeParts(start);
  return { year: p.year, month: p.month, day: p.monthDay, dayOfYear: p.dayOfYear, weekDay: DAY_NAMES.indexOf(p.weekDay), start, end: start + GAME_DAY_MS };
}

/** The Ur day holding real time t. */
export function urDayAt(t) {
  const p = dametimeParts(t);
  return urDay(p.year, p.dayOfYear);
}

/** "Hairday, the 16th of Fever, Year 25" for the Ur day holding real time t. */
export function urDateLine(t) {
  const p = dametimeParts(t);
  return `${p.stringDayMonth}, Year ${p.year}`;
}

/** "9:15pm, Hairday, the 16th of Fever, Year 25": the same with the time, as the page wrote it. */
export function urMomentLine(t) {
  const p = dametimeParts(t);
  return `${p.time}${p.ampm.toLowerCase()}, ${urDateLine(t)}`;
}

/** The 'YYYY-MM-DD' and 'HH:MM' a date and a time field hold, as numbers; null when there is no such date. */
export function parseRealFields(date, time = '') {
  const d = /^(\d{4,6})-(\d{2})-(\d{2})$/.exec(String(date ?? '').trim());
  if (!d) return null;
  const [y, m, day] = d.slice(1).map(Number);
  const check = new Date(Date.UTC(2000, m - 1, day));
  check.setUTCFullYear(y, m - 1, day);
  if (m < 1 || m > 12 || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== day) return null;
  const c = /^(\d{2}):(\d{2})/.exec(String(time ?? '').trim());
  const timed = Boolean(c) && Number(c[1]) < 24 && Number(c[2]) < 60;
  return { y, m, d: day, h: timed ? Number(c[1]) : 0, mi: timed ? Number(c[2]) : 0, timed };
}

/**
 * A real date (and time) in the player's own zone as its Ur date. With a time: { ok, timed: true, at,
 * from, to } where from and to are the one Ur day it falls on. Without: every Ur day the real day
 * touches, first and last. Else { ok: false, why: 'blank' | 'early' | 'late' }.
 */
export function realToUr({ date, time = '' } = {}, opts = {}) {
  const f = parseRealFields(date, time);
  if (!f) return { ok: false, why: 'blank' };
  if (f.y < 2009) return { ok: false, why: 'early' };
  const zone = zoneOf(opts);
  const at = zoneMoment(f.y, f.m, f.d, f.h, f.mi, zone);
  const last = f.timed ? at : zoneMoment(f.y, f.m, f.d + 1, 0, 0, zone) - 1;
  if (last < GAME_EPOCH_MS) return { ok: false, why: 'early' };
  if (last >= urYearStart(UR_YEAR_LAST + 1)) return { ok: false, why: 'late' };
  return { ok: true, timed: f.timed, at, from: urDayAt(Math.max(at, GAME_EPOCH_MS)), to: urDayAt(last) };
}

/** An Ur date as its Ur day with the four real hours it runs, { ok, day } or { ok: false }. */
export function urToReal({ year, month, day } = {}) {
  const y = String(year ?? '').trim() === '' ? NaN : Number(year);
  const d = Number(day);
  const len = MONTH_LENGTHS[MONTH_NAMES.indexOf(month)] || 0;
  if (!Number.isInteger(y) || y < 0 || y > UR_YEAR_LAST || !Number.isInteger(d) || d < 1 || d > len) return { ok: false };
  return { ok: true, day: urDay(y, urDayOfYear(month, d)) };
}

/** What a date field and a time field hold for real time t in the player's zone: { date, time }. */
export function realFields(t, opts = {}) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zoneOf(opts), hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** "Wed, Dec 16, 2026, 8:00 PM" in the player's zone: with its year, as these dates can be years apart. */
export function fmtRealMoment(t, opts = {}) {
  return new Intl.DateTimeFormat(opts.locale || undefined, { timeZone: zoneOf(opts), weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(t));
}

/** "Wed, Dec 16, 2026" in the player's zone. */
export function fmtRealDate(t, opts = {}) {
  return new Intl.DateTimeFormat(opts.locale || undefined, { timeZone: zoneOf(opts), weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(t));
}

/** Real time left, its two biggest units: "12 days and 3 hours", "3 hours and 20 minutes", "1 minute". */
export function realLeft(ms) {
  const mins = Math.max(1, Math.ceil(Number(ms) / 60_000));
  const say = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const two = (a, au, b, bu) => (b ? `${say(a, au)} and ${say(b, bu)}` : say(a, au));
  if (mins >= 1440) return two(Math.floor(mins / 1440), 'day', Math.floor((mins % 1440) / 60), 'hour');
  if (mins >= 60) return two(Math.floor(mins / 60), 'hour', mins % 60, 'minute');
  return say(mins, 'minute');
}

/* ------------------------------------------------------------ #1457: Ur's New Year */

/** The next Ur New Year after t: { year, at }. */
export function nextUrNewYear(t = Date.now()) {
  const year = urYearAt(t) + 1;
  return { year, at: urYearStart(year) };
}

/** The Ur year whose New Year's Day (1 Primuary) t falls on, or null. */
export function urNewYearsDay(t = Date.now()) {
  const p = dametimeParts(t);
  return p.dayOfYear === 0 ? p.year : null;
}

/** What a day is in the turn of Ur's year: 'new-year' (1 Primuary), 'year-end' (Recurse) or ''. */
export function urYearTurn(day) {
  if (day.month === MONTH_NAMES[0] && day.day === 1) return 'new-year';
  return day.month === MONTH_NAMES[MONTH_NAMES.length - 1] ? 'year-end' : '';
}

/** The once-a-year greeting's save slice: the last Ur year it was said for (0: never). */
export function createUrYearState(seed = {}) {
  const n = Number(seed?.greeted);
  return { greeted: Number.isInteger(n) && n > 0 ? n : 0 };
}

/** The Ur year to greet now: on its New Year's Day, when it has not been said yet; else 0. */
export function urYearToGreet(state, t = Date.now()) {
  const year = urNewYearsDay(t);
  return year !== null && year > createUrYearState(state).greeted ? year : 0;
}
