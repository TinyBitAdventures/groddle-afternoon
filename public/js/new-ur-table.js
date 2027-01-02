/**
 * Happy New Ur's party table at Unnu Slight (I1381, Austin 2026-12-31): pure rules. The world side is
 * js/features/new-ur-table-feature.js; online the server owns the table (groddle-afternoon-server
 * new_ur_table.go, whose numbers these mirror), solo the player's own save does.
 *
 * Ours (inventions register: new-ur-table): Glitch's new year was two seconds of sparkles and a crowd at Unnu
 * Slight (js/new-ur.js), with no table and no food. It is Pot Luck Day's Harvest Table (js/pot-luck-feast.js: its
 * tables, its row of dishes, its first dish of the day) with a street, a season and a count of its own, and the food
 * is shared as Thanksgiving's is (js/feast-day.js): three bites to a dish, eleven bites a player a day. A dish stays
 * until its last bite, and a table with no room says so before it takes one.
 */

import { dishClasses } from './pot-luck-feast.js?v=971888be';
import { FEAST_DAY_RULES } from './feast-day.js?v=8d637979';
import { NEW_UR_SEASON, PARTY_STREET } from './new-ur.js?v=de16e575';
import { BUBBLY } from './new-ur-party.js?v=fe83c9fc';

export const PARTY_TABLE_SEASON = NEW_UR_SEASON;
export const PARTY_TABLE_STREET = PARTY_STREET;
export const PARTY_TABLE_CLASS = 'new_ur_party_table';
/** Its middle, the street's source px: the flat stretch right of the rise, clear of the mailbox at 400 and the fruit tree at 866. */
export const PARTY_TABLE_AT = Object.freeze({ x: 632, y: -156 });

export const PARTY_TABLE_RULES = Object.freeze({
  bites: FEAST_DAY_RULES.bites,
  cap: FEAST_DAY_RULES.cap,
  /** Dishes on the table at once, and one player's among them. */
  keep: 120,
  own: 15,
});

/** What the party takes beyond the cooked dishes and mixed drinks the Harvest Table knows: the season's own drink. */
export const EXTRA_DISHES = Object.freeze([BUBBLY]);

export const PARTY_TABLE_LINES = Object.freeze({
  title: 'Party table',
  subtitle: (rows, total) => (rows ? `${dishes(rows)} to share · ${bites(bitesLeft(rows))} left` : total ? 'Every dish is eaten. Lay another!' : 'Bare, for now. Bring something!'),
  help: 'Help yourself',
  helpTip: 'See what is on the table and have a bite',
  lay: 'Lay a dish',
  layTip: 'Lay a dish or a drink on the table for everyone',
  listTitle: 'On the party table',
  yours: (left) => `${left} of your ${FEAST_DAY_RULES.cap} bites left today`,
  by: (names) => (names.length > 2 ? `from ${names[0]}, ${names[1]} and ${names.length - 2} more` : `from ${names.join(' and ')}`),
  bitesLeft: (n) => `${bites(n)} left`,
  bare: 'A long table, set for Happy New Ur. There is nothing on it just now: lay a dish or a drink for everyone.',
  noSeason: 'The party table is packed away until Happy New Ur.',
  notDish: 'Only a dish or a drink belongs on the party table.',
  none: 'You have nothing to lay on the table: bring a dish you cooked or a drink you mixed.',
  noItem: (label) => `You have no ${label}.`,
  laid: (label) => `You lay ${label} on the party table.`,
  laidOther: (who, label) => `${who} lays ${label} on the party table.`,
  first: 'Pot is pleased: your first dish of the day.',
  fullTable: 'The party table is full. Have a bite first, to make some room.',
  ownFull: 'You have 15 dishes on the table already. Let everyone eat some of them first.',
  full: 'You have had all 11 of your bites from the party table today.',
  gone: 'Too slow! Somebody else had the last bite of that.',
  slow: 'Slow down a little.',
  offline: 'The party table can’t be reached just now. Try again in a moment.',
  packed: 'Happy New Ur is over. The party table has been packed away until next year.',
});

const count = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const dishes = (rows) => count(rows.length, 'dish', 'dishes');
const bites = (n) => count(n, 'bite', 'bites');

/** Bites left in all of `rows`. */
export function bitesLeft(rows = []) {
  return rows.reduce((n, r) => n + r.b, 0);
}

/** The classes the table takes, from a recipe catalog: the server's data/harvest-table.json dishes and its extras. */
export function partyClasses(recipes = {}) {
  return new Set([...dishClasses(recipes), ...EXTRA_DISHES]);
}

const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));

/** One dish as the server or a save tells it, or null. */
export function cleanRow(r) {
  const b = whole(r?.b);
  if (!r || typeof r.c !== 'string' || !r.c || b < 1 || b > PARTY_TABLE_RULES.bites) return null;
  return { n: whole(r.n), c: r.c, by: whole(r.by), name: typeof r.name === 'string' ? r.name.slice(0, 40) : '', b };
}

/**
 * A table: { key, rows: [{ n, c, by, name, b }] oldest first, total, serial, day (game day of your last dish),
 * ate: { day, n } }. `key` is the season's year: one from another season starts bare.
 */
export function createPartyTable(seed = {}, key = null) {
  const s = seed && typeof seed === 'object' ? seed : {};
  if (key !== null && s.key !== key) return { key, rows: [], total: 0, serial: 0, day: '', ate: { day: '', n: 0 } };
  const rows = (Array.isArray(s.rows) ? s.rows : []).map(cleanRow).filter(Boolean);
  return {
    key: typeof s.key === 'string' ? s.key : '',
    rows,
    total: Math.max(rows.length, whole(s.total)),
    serial: rows.reduce((n, r) => Math.max(n, r.n), whole(s.serial)),
    day: typeof s.day === 'string' ? s.day : '',
    ate: { day: String(s.ate?.day || ''), n: Math.min(PARTY_TABLE_RULES.cap, whole(s.ate?.n)) },
  };
}

/** Bites the player had on `day` (Ur's calendar). */
export const eatenOn = (table, day) => (table?.ate?.day === day ? table.ate.n : 0);

/** Solo: one dish laid. { ok, first } or { ok: false, msg }. */
export function layDish(table, cls, gameDay) {
  if (table.rows.length >= PARTY_TABLE_RULES.own) return { ok: false, msg: PARTY_TABLE_LINES.ownFull };
  table.serial += 1;
  table.total += 1;
  table.rows.push({ n: table.serial, c: cls, by: 0, name: '', b: PARTY_TABLE_RULES.bites });
  const first = table.day !== gameDay;
  table.day = gameDay;
  return { ok: true, first };
}

/** Solo: one bite of the oldest dish of a kind, on Ur's calendar day `day`. { ok } or { ok: false, msg }. */
export function biteDish(table, cls, day) {
  const had = eatenOn(table, day);
  if (had >= PARTY_TABLE_RULES.cap) return { ok: false, msg: PARTY_TABLE_LINES.full };
  const row = table.rows.find((r) => r.c === cls);
  if (!row) return { ok: false, msg: PARTY_TABLE_LINES.gone };
  setBites(table.rows, row.n, row.b - 1);
  table.ate = { day, n: had + 1 };
  return { ok: true };
}

/** Dish `n` has `b` bites left; at 0 it leaves the table. Changes `rows` in place. */
export function setBites(rows, n, b) {
  const i = rows.findIndex((r) => r.n === n);
  if (i < 0) return;
  if (b > 0) rows[i] = { ...rows[i], b };
  else rows.splice(i, 1);
}

/** The kinds on the table, newest first, each with its bites and who brought it: [{ c, bites, names }]. */
export function kindsOn(rows = []) {
  const out = new Map();
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const r = rows[i];
    let k = out.get(r.c);
    if (!k) out.set(r.c, k = { c: r.c, bites: 0, names: [] });
    k.bites += r.b;
    if (r.name && !k.names.includes(r.name)) k.names.push(r.name);
  }
  return [...out.values()];
}
