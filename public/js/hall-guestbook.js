/**
 * I414 (ours): a Group Hall's guestbook: its words, its place in the Hall Room and what the site's answer means.
 * Glitch had no guestbook. The site keeps it and settles who may read, sign and remove
 * (groddle-afternoon-site src/HallGuestbook.php); the window and the stand are
 * js/ui/guestbook-window.js. A Tower's guestbook (js/tower-guestbook.js) has the same words and stand. Styles: .hgb-* in style.css and classic.css.
 */

import { DOOR_KEEP_CLEAR, hallBackWall, hallFixtureHalf, hallFixtureSpots, hallRoomDoors } from './group-hall-social.js?v=cc898ac8';
import { furnitureSize } from './home-decor.js?v=39e596e7';

/** The most letters in a line (the site's HallGuestbook::MAX). */
export const GUEST_MAX = 140;

/** The book on its stand (tools/hall-art2/guestbook.py: the Hall Lectern without its gavel, under the Library sign's open book), px as drawn. */
export const GUEST_STAND = Object.freeze({ art: 'assets/sprites/made/group-hall/hall_guestbook@3x.webp', w: 80, h: 100, z: 8, front: 45 });

/** The window's picture: the closed book of the Hall's bookcase. */
export const GUEST_ICON = 'assets/sprites/books/book-forest@3x.webp';

export const GUEST_TEXT = Object.freeze({
  title: 'Guestbook',
  sub: (group) => `${String(group || '').trim() || 'The group'}'s hall`,
  verb: (n) => (n > 0 ? `Read the guestbook (${n} new)` : 'Read the guestbook'),
  tip: (n) => (n > 0 ? `${n} new ${n === 1 ? 'line' : 'lines'} since you last looked` : 'Read what visitors wrote, and sign it'),
  line: 'Your line',
  hint: `One line a day, up to ${GUEST_MAX} letters.`,
  left: (n) => `${n} ${n === 1 ? 'letter' : 'letters'} left`,
  sign: 'Sign',
  signed: 'You signed the guestbook.',
  empty: 'Nobody has signed yet.',
  emptyLine: 'Write a line before you sign.',
  today: 'Today',
  yesterday: 'Yesterday',
  fresh: 'New',
  remove: 'Remove',
  removeAsk: (name) => `Remove ${name}'s line from the guestbook?`,
  removeMine: 'Remove your line from the guestbook?',
  removeYes: 'Remove it',
  removeNo: 'Keep it',
  removed: 'The line is gone from the guestbook.',
  report: 'Report',
  reportTitle: 'Report this line?',
  reportLabel: 'What is wrong with it?',
  reportHint: 'The line and who signed it go to the people who run the game.',
  reportSend: 'Send report',
  reported: 'Thanks. Your report was sent.',
  reportedAlready: 'You have reported that line already.',
  loading: 'Opening the guestbook...',
  offline: 'The guestbook can\'t be reached right now. Try again in a moment.',
});

/** PURE: the site's answer, checked. */
export function normalizeGuestbook(a) {
  const id = (v) => Math.max(0, Math.floor(Number(v) || 0));
  return {
    group: { id: id(a?.group?.id), name: String(a?.group?.name || '').slice(0, 80) },
    member: a?.member === true,
    sign: { ok: a?.sign?.ok === true, text: String(a?.sign?.text || '') },
    pages: (Array.isArray(a?.pages) ? a.pages : []).map((p) => ({
      id: id(p?.id),
      by: String(p?.by?.name || 'Someone').slice(0, 60),
      text: String(p?.text || '').slice(0, 400),
      at: Number(p?.at) || 0,
      mine: p?.mine === true,
      remove: p?.remove === true,
      fresh: p?.fresh === true,
    })).filter((p) => p.id && p.text),
  };
}

/** PURE: the day a line was signed, as the reader's own calendar has it: Today, Yesterday, "Dec 19", with the year once it is another. */
export function guestDay(at, now = Date.now()) {
  const d = new Date(at);
  const t = new Date(now);
  const day = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86400000;
  const ago = day(t) - day(d);
  if (ago <= 0) return GUEST_TEXT.today;
  if (ago === 1) return GUEST_TEXT.yesterday;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === t.getFullYear() ? {} : { year: 'numeric' }) });
}

/** What stands on the floor: not a rug, nothing hung on a wall or the ceiling, nothing riding on another piece. */
const onFloor = (p) => p && p.on == null && !['rug', 'ceiling', 'wall'].includes(p.slot);

/**
 * PURE: where the stand goes in a Hall Room `width` px wide furnished as `decor`: { x, clear }. It keeps off the
 * three doors, the vault and the cabinet, whatever stands there, and takes the clear stretch of floor nearest the
 * door visitors come in by. A room too full for one gets the spot that covers least (`clear` false: drawn in front).
 */
export function hallBookSpot(decor, width) {
  const w = Number(width) || 1500;
  const wall = hallBackWall(w, decor);
  const spots = hallFixtureSpots(decor, w);
  const keep = [
    ...hallRoomDoors(w, decor).map((d) => [d.x, d.w / 2]),
    ...['vault', 'cabinet'].map((id) => [spots[id], hallFixtureHalf(id, decor)]),
  ];
  return standSpot({ l: wall.l, r: wall.r, keep, placed: decor?.placed }) || { x: Math.round(w / 2), clear: false };
}

/**
 * PURE: the stand's place in a room whose floor is free from `l` to `r`: { x, clear }, or null when `keep` ([x, half
 * width] of the doors and fixtures nothing may stand before) leaves none. It takes the first clear stretch of floor
 * from the left, or `fromRight`; `placed` are the room's pieces, `also` more things standing there ([x, half width]).
 */
export function standSpot({ l, r, keep = [], placed = [], also = [], fromRight = false }) {
  const half = GUEST_STAND.w / 2;
  const pieces = [...(placed || []).filter(onFloor).map((p) => [Number(p.x), (furnitureSize(p.classTsid, p.upgradeId).w || 0) / 2]), ...also];
  const from = Math.ceil(l + half);
  const to = Math.floor(r - half);
  let best = null;
  for (let i = 0; i <= to - from; i += 1) {
    const x = fromRight ? to - i : from + i;
    if (keep.some(([at, reach]) => Math.abs(x - at) < reach + DOOR_KEEP_CLEAR + half)) continue;
    const over = pieces.reduce((sum, [at, reach]) => sum + Math.max(0, reach + half - Math.abs(x - at)), 0);
    if (!best || over < best.over) best = { x, over };
    if (!over) break;
  }
  return best && { x: best.x, clear: best.over === 0 };
}
