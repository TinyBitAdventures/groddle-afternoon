/**
 * The guestbook on a Tower's ground floor (ours, Austin 2026-12-28: the Group Hall's guestbook, I414, for a player's
 * Tower): where its stand goes. The words, the art and the rule for finding a free spot are js/hall-guestbook.js.
 */

import { GUEST_STAND, standSpot } from './hall-guestbook.js?v=9120dbf7';
import { DOOR_KEEP_CLEAR } from './group-hall-social.js?v=938c2837';
import { TOWER_GEO } from './home-tower.js?v=05a12416';

/** Half the elevator's width as drawn, from the room's left end (home-tower-feature drawTowerElevator: 180 px at x 90). */
const ELEVATOR = Object.freeze([90, 90]);
/** The door out as drawn (home-tower-feature drawTowerExit: 75 px at TOWER_GEO.exitX). */
const EXIT = Object.freeze([TOWER_GEO.exitX, 75 / 2]);
/** Where you stand on coming in (TOWER_GEO.arriveX), so the door out is still what Enter finds there. */
const ARRIVAL = Object.freeze([TOWER_GEO.arriveX, 60]);
/** Half a Note Pole's width, its widest sign (features/home-street-mp-feature.js POLE_ART_W). */
const POLE_HALF = 43;

/** Where its owner may stand it (#1989): all the floor between the elevator and the door out, kept clear of both. */
const SIDE = GUEST_STAND.w / 2 + DOOR_KEEP_CLEAR;
export const TOWER_BOOK_RANGE = Object.freeze({
  min: Math.ceil(ELEVATOR[0] + ELEVATOR[1] + SIDE),
  max: Math.floor(EXIT[0] - EXIT[1] - SIDE),
});

/** What Decorate says of the book, dragged as the built-in things of an apartment are. */
export const TOWER_BOOK_TEXT = Object.freeze({
  name: 'Guestbook',
  decorate: 'The guestbook can be dragged too',
  hint: 'Drag it along the floor to another spot.',
  back: 'Let it find its own spot by the door.',
  backOff: 'It is already in its own spot.',
  flip: 'Turn it the other way.',
  away: 'Put away',
  awayTip: 'Take the guestbook off the floor. What visitors wrote is kept, and nobody can sign it until you put it back.',
  show: 'Show guestbook',
  showTip: 'Put the guestbook back on the floor, with everything in it.',
  fresh: (n) => `${n} new`,
  freshToast: (n) => (n === 1 ? 'Somebody wrote in your guestbook.' : `There are ${n} new lines in your guestbook.`),
});

/** PURE: the x the stand takes when let go at `x`. */
export function towerBookClampX(x) {
  return Math.round(Math.max(TOWER_BOOK_RANGE.min, Math.min(TOWER_BOOK_RANGE.max, Number(x) || 0)));
}

/**
 * #1989: stand the book of the Tower floor `decor` at `x` (null: back to its own spot). Kept in `decor.guestbook`
 * with the room, as a hall's vault and cabinet are (js/group-hall-social.js moveHallFixture). Not ok when nothing moves.
 */
export function moveTowerBook(decor, x) {
  if (!decor || decor.layout !== 'tower') return { ok: false, reason: 'not_tower' };
  const was = decor.guestbook?.x ?? null;
  const to = x == null ? null : towerBookClampX(x);
  if (to === was) return { ok: false, reason: 'same' };
  setTowerBook(decor, { ...decor.guestbook, x: to });
  return { ok: true, x: to };
}

/** PURE: how the owner has the book, as kept: any of { x, flip: true, hidden: true }, or null when it is as it came (#1979, #2001). */
export function cleanTowerBook(raw) {
  const out = {};
  if (Number.isFinite(raw?.x)) out.x = Math.round(Math.max(0, Math.min(TOWER_GEO.width, raw.x)));
  if (raw?.flip === true) out.flip = true;
  if (raw?.hidden === true) out.hidden = true;
  return Object.keys(out).length ? out : null;
}

/** Keep the book of this Tower floor as `next`; nothing kept while it is as it came. */
export function setTowerBook(decor, next) {
  if (!decor || decor.layout !== 'tower') return { ok: false, reason: 'not_tower' };
  const book = cleanTowerBook(next);
  if (book) decor.guestbook = book;
  else delete decor.guestbook;
  return { ok: true };
}

/**
 * PURE: where the stand goes on a Tower's ground floor with the pieces `placed` and Note Poles at `poles` (their x):
 * { x, clear }. The clear stretch of floor nearest the door visitors come in by, never before that door, the elevator or
 * the spot they come in on; a floor too full for one gets the spot that covers least (`clear` false: drawn in front).
 * #1989: `at`, the x its owner stood it at, wins; it is drawn in front of whatever it overlaps there.
 */
export function towerBookSpot({ placed = [], poles = [], at = null } = {}) {
  const also = poles.map((x) => [Number(x) || 0, POLE_HALF]);
  if (Number.isFinite(at)) {
    const x = towerBookClampX(at);
    // One spot to choose from: standSpot says whether anything stands there.
    return standSpot({ l: x - GUEST_STAND.w / 2, r: x + GUEST_STAND.w / 2, placed, also });
  }
  return standSpot({ l: TOWER_GEO.leftOffset, r: TOWER_GEO.width, keep: [ELEVATOR, EXIT, ARRIVAL], placed, also, fromRight: true });
}
