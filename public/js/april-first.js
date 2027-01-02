/**
 * April 1 (I1310, Austin 2026-12-31): for one day two street vendors and one Street Spirit are played
 * by the drawings Tiny Speck turned down, from the Hall of Rejected Concepts (js/hall-concepts-art.js,
 * CC0). Their shops, names, verbs, quests and talks stay as they are: only the picture and the greeting
 * change, and a last line points to the Hall. Pure: features/vendor-npcs-feature.js and
 * features/street-spirits-feature.js put it on.
 *
 * The day is April 1 on Ur's clock (js/seasons.js urDate, Pacific time), so it begins and ends at the
 * same moment for every player. It is a surprise: it is not in SEASONS, so no calendar, notice, Guide
 * or Encyclopedia page names it.
 *
 * QA (solo): ?season=april_first, or &seasondate=2027-04-01, with &streetdemo=GCR101UN0NJ1QPQ (Middle
 * Arbor, the Gardening Tools Vendor), GLI101QQRA211SM (Level 2 East, the Meal Vendor) or
 * GLI32G3NUTD100I (Gregarious Grange, the Street Spirit); &vendornpcautoplay=goto or
 * &spiritautoplay=near stands you beside it.
 */

import { gameNow } from './game-day.js?v=fbd5cf0d';
import { HALL_ART, HALL_ART_ROOT } from './hall-concepts-art.js?v=399eb84f';
import { activeSeasons, parseSeasonDate, urDate } from './seasons.js?v=05dd1fae';

export const APRIL_FIRST = Object.freeze({ month: 4, day: 1, override: 'april_first' });

/** Whether it is April 1 on Ur's clock at `now`; `season` is the ?season= override (another season, or none, turns it off). */
export function isAprilFirst(now, { season = '' } = {}) {
  if (String(season || '').trim().toLowerCase() === APRIL_FIRST.override) return true;
  if (activeSeasons(now, { override: season }).via === 'override') return false;
  const t = urDate(now);
  return t.m === APRIL_FIRST.month && t.d === APRIL_FIRST.day;
}

/** The same for the running game: its server clock, or the QA params. */
export function aprilFirstOn(engine) {
  return isAprilFirst(parseSeasonDate(engine?.param?.('seasondate')) ?? gameNow(), { season: engine?.param?.('season') || '' });
}

const role = ({ art, scale = 1, anchorX = 0.5, lift = 0, streets = null, lines }) => {
  const { file, w, h } = HALL_ART[art];
  return Object.freeze({
    art,
    /** js/sprite-sheets.js def: one still cell (the file is 3x, its name says so). */
    sheet: Object.freeze({ path: HALL_ART_ROOT + file, fw: w, fh: h, cols: 1, frames: 1 }),
    scale,
    w: Math.round(w * scale),
    h: Math.round(h * scale),
    /** The feet: `lift` px of air under the drawing. */
    anchor: Object.freeze({ x: anchorX, y: 1 + lift / h }),
    lift,
    streets: streets && Object.freeze(streets),
    lines: Object.freeze(lines),
  });
};

/** Who is played by whom, and what they say: the greeting, then the line that points to the Hall. */
export const APRIL_CAST = Object.freeze({
  npc_gardening_vendor: role({
    art: 'museum_gardeningvendor_1',
    anchorX: 0.45,
    lines: ['They turned me down for this job, you know. Tools?', 'If I look odd, meet the others. The Hall of Rejected Concepts, in Jethimadh Tower.'],
  }),
  npc_cooking_vendor: role({
    art: 'museum_foodvendor_1',
    scale: 1.5,
    lines: ['Somebody else got this job. I kept the apron. Hungry?', 'There are more of us in the Hall of Rejected Concepts, in Jethimadh Tower.'],
  }),
  // One spirit, on one busy street in Groddle: the early drawing that floats, as they do.
  street_spirit: role({
    art: 'museum_ssgroddle_1',
    lift: 8,
    streets: ['GLI32G3NUTD100I'], // Gregarious Grange
    lines: ['I was an early idea for a Street Spirit. Today I get a turn.', 'The rest of us are in the Hall of Rejected Concepts, in Jethimadh Tower.'],
  }),
});

/** The part a vendor class (or 'street_spirit') plays on this street, or null. */
export function aprilRole(key, tsid = '') {
  const r = Object.hasOwn(APRIL_CAST, key) ? APRIL_CAST[key] : null;
  if (!r) return null;
  return !r.streets || r.streets.includes(String(tsid || '').replace(/^L/, 'G')) ? r : null;
}

/** How long each line stays up, and how soon coming back starts them again (the scarecrow's own 5 s). */
export const APRIL_TALK = Object.freeze({ lineMs: 5000, gapMs: 5000 });

export const createAprilTalk = () => ({ near: false, step: -1, at: 0, last: -Infinity });

/**
 * The line to say now, or ''. Walking up starts the greeting, the next line follows when it is done,
 * and walking off drops what is left. `free`: nothing else is open or being said; a line waits for that.
 */
export function stepAprilTalk(talk, { near, free, now, lines }) {
  if (near && !talk.near && now - talk.last >= APRIL_TALK.gapMs) {
    talk.step = 0;
    talk.at = now;
  }
  if (!near) talk.step = -1;
  talk.near = near;
  if (talk.step < 0 || !free || now < talk.at) return '';
  const line = lines[talk.step] || '';
  talk.step = talk.step + 1 < lines.length ? talk.step + 1 : -1;
  talk.at = now + APRIL_TALK.lineMs;
  talk.last = now;
  return line;
}
