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
 */

import {
  DAY_NAMES,
  GAME_DAY_MS,
  GAME_EPOCH_MS,
  GAME_YEAR_MS,
  MONTH_LENGTHS,
  MONTH_NAMES,
  dametimeParts,
} from './game-day.js?v=2a244305';

export const UR_CALENDAR_TEXT = Object.freeze({
  tabReal: 'Real calendar',
  tabUr: "Ur's calendar",
  now: (p) => `Right at this very moment, it's ${p.time}${p.ampm.toLowerCase()}, ${p.stringDayMonth}, Year ${p.year}`,
  note: "Ur's year runs about seven times a real year. Its holidays are here to look at; the events the game runs are on the real calendar.",
  year: (y) => `Year ${y}`,
  holiday: "a holiday on Ur's calendar",
  thisYear: 'This year',
});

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
