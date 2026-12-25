/**
 * Ur-days: a character's birthday, by Ur's own calendar (systems audit 2026-11-29, B-world-modules.md
 * row 2, "Butler birthdays").
 *
 * GSJS common.js 242-260 isBirthday(pc): a character's birthday is the game month and day it was made
 * on (pc.ts), and its age the game years since:
 *
 *   var gt = timestamp_to_gametime(pc.ts/1000); var today = current_gametime();
 *   if (gt[1] == today[1] && gt[2] == today[2]) return today[0] - gt[0];
 *   return false;
 *
 * A game year is 308 game days of four real hours (config_base.js 144; js/game-day.js), about 51 real
 * days, so every character has an Ur-day about every seven weeks. The day it was made is age 0, which
 * the Butler never celebrates (both callers test the age as true: `if (age)`, `age != false`).
 *
 * The Butler (items/include/butler_convos.js 5-40, bag_butler.js 4032): when its owner comes near, on
 * the owner's Ur-day and once a game day (birthday_notification, is_same_day), it says happyBirthday0-2
 * (butler_strings.js 217-219), one line at a time with the buttons "Thanks!", "Wow!", "You're forgiven."
 * Its hints (butler_hints.js 286-324) also name a buddy whose Ur-day it is, one who has logged in within
 * a game year (isPlayerActive, 746-760): "My buttling diary informs me that ..." Buddies are online only
 * (the site's buddy list carries each buddy's day of making and last save: src/Buddies.php).
 *
 * When a character was made: online the site's (groddle_players.created_at, Player::describe
 * `imagined`); solo the save's own pc.imaginedAt, set the first time the game is played (game.js
 * notePlayedTime). A solo save from before this has no day of making on record, so it counts from the
 * first time it is played after.
 */

import { GAME_DAY_MS, GAME_EPOCH_MS, GAME_YEAR_MS, dametimeParts } from './game-day.js?v=2828827e';

/** isPlayerActive: logged in within one game year (308 game days, butler_hints.js 754-757). */
export const ACTIVE_GAME_DAYS = 308;

/** butler_strings.js 217-219 ($param is the age) and butler_convos.js 21 (the buttons). */
export const BIRTHDAY_LINES = Object.freeze([
  () => 'Boss! Boss! Happy Birthday!',
  (age) => `You were imagined in the world of Ur exactly ${age} years ago.`,
  () => 'I must apologize to your glitchiness. I neglected to get you a birthday present. I hope madamsir will forgive me.',
]);
export const BIRTHDAY_REPLIES = Object.freeze(['Thanks!', 'Wow!', "You're forgiven."]);

/** butler_hints.js 302-303 (getPlayerNameText is the buddy's name). */
export const buddyBirthdayHint = (name, age) =>
  `My buttling diary informs me that ${name} was imagined into Ur ${age} years ago today. Would madamsir like to visit them and leave something? A gift in the mail is also quite the done thing nowadays.`;

/** A time as milliseconds: a number (ms, or seconds when small) or an ISO date; 0 when unknown. */
export function whenMs(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number' || /^\d+$/.test(String(v))) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n < 1e11 ? n * 1000 : n;
  }
  const t = Date.parse(String(v));
  return Number.isFinite(t) && t > 0 ? t : 0;
}

/** PURE: isBirthday: the game years since `imagined` when today is its Ur-day, else 0 (never on day 0). */
export function urBirthdayAge(imagined, now = Date.now()) {
  const at = whenMs(imagined);
  if (!at || at > now) return 0;
  const made = dametimeParts(at);
  const today = dametimeParts(now);
  if (made.monthNumber !== today.monthNumber || made.monthDay !== today.monthDay) return 0;
  return Math.max(0, today.year - made.year);
}

/** PURE: isPlayerActive: seen within ACTIVE_GAME_DAYS game days (an unknown time is not). */
export function activeWithinYear(seen, now = Date.now()) {
  const at = whenMs(seen);
  return at > 0 && (now - at) / GAME_DAY_MS < ACTIVE_GAME_DAYS;
}

/**
 * PURE: the buddy whose Ur-day it is, as the hints loop finds the first (butler_hints.js 291-306):
 * { name, age } or null. buddies: [{ name, imagined, seen }].
 */
export function buddyOnUrDay(buddies, now = Date.now()) {
  for (const b of Array.isArray(buddies) ? buddies : []) {
    if (!b?.name || !activeWithinYear(b.seen, now)) continue;
    const age = urBirthdayAge(b.imagined, now);
    if (age > 0) return { name: String(b.name), age };
  }
  return null;
}

/** When the player's own character was made: the site's day online (Player::describe imagined), else the save's. */
export function ownerImagined(engine) {
  const site = engine?.mode === 'multiplayer' ? whenMs(globalThis.GRODDLE_MP_BOOT?.player?.imagined) : 0;
  return site || whenMs(engine?.pc?.imaginedAt);
}

/**
 * PURE (#1457, the Calendar's Ur tab): what a day of making says now, or null when it is not known:
 * { at, dayOfYear, year (when it was made), age (Ur-days past), today (it is the Ur-day, as
 * urBirthdayAge has it: never on the day of making), next: { at, age } the next Ur-day's start }.
 */
export function urBirthdayFacts(imagined, now = Date.now()) {
  const at = whenMs(imagined);
  if (!at || at > now || at < GAME_EPOCH_MS) return null;
  const made = dametimeParts(at);
  const p = dametimeParts(now);
  const age = p.year - made.year - (p.dayOfYear < made.dayOfYear ? 1 : 0);
  const next = age + 1;
  return {
    at,
    year: made.year,
    dayOfYear: made.dayOfYear,
    age,
    today: urBirthdayAge(at, now) > 0,
    next: { age: next, at: GAME_EPOCH_MS + (made.year + next) * GAME_YEAR_MS + made.dayOfYear * GAME_DAY_MS },
  };
}

/**
 * PURE (#1457): the active buddies whose Ur-day is today or within `withinMs`, soonest first:
 * [{ name, age, today, at }]. buddies as for buddyOnUrDay.
 */
export function buddyUrDaysSoon(buddies, now = Date.now(), withinMs = 7 * 86_400_000) {
  const rows = [];
  for (const b of Array.isArray(buddies) ? buddies : []) {
    if (!b?.name || !activeWithinYear(b.seen, now)) continue;
    const f = urBirthdayFacts(b.imagined, now);
    if (!f) continue;
    if (f.today) rows.push({ name: String(b.name), age: f.age, today: true, at: now });
    else if (f.next.at - now <= withinMs) rows.push({ name: String(b.name), age: f.next.age, today: false, at: f.next.at });
  }
  return rows.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
}
