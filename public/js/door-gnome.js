/**
 * I704: a Garden Gnome outside your apartment door, on your treehouse's porch (2026-12-28), or by your estate's front door (I1397). Pure rules; features/garden-gnome-feature.js draws it.
 *
 * Glitch let a gnome stand on any street within 300 px of an entrance to your house
 * (items/npc_garden_gnome.js place conditions 124-134, houses_get_entrances). An apartment door in a
 * hallway is the entrance we have like that, so those 300 px are its few steps here. A treehouse's porch is the same: its
 * boards run some way each side of the door, and the vine up to it is kept clear.
 *
 * Ours: one gnome a door, clear of every door, ladder and lift, and only the one nearest you speaks.
 * Two doors with a narrow gap between them can't both use it, so it is the right-hand door's; every
 * door on every floor keeps a side of its own (tests/door-gnome-i704.test.js).
 *
 * It is saved with your other gnomes (the garden-gnome slice's `placed`), its place `door:<street>:<lot>`
 * and its x and y the street's world px. An older game keeps such a row and draws nothing. The site tells
 * others of the first gnome by each door its owner still holds, within DOOR_REACH of it
 * (groddle-afternoon-site src/DoorGnomes.php), and every game sets it on a clear spot here (doorGnomeSpot).
 */

import { LOT_HOUSE_DOORS } from './lot-houses.js?v=27435189';
import { placeName } from './home-rooms.js?v=6bb87bd6';
import { isEstatePlace } from './garden-gnome.js?v=a21adaf1';

/** place conditions 129: distanceFromPlayerXY <= 300. */
export const DOOR_REACH = 300;
export const DOOR_GNOME = Object.freeze({
  sameFloor: 60, // two doors this close in height share a floor
  doorClear: 26, // from a door's edge to the gnome's middle
  signClear: 30,
  ladderClear: 38,
  narrowGap: 128, // a gap between two doors under this holds one gnome
  midClear: 28, // from the middle of a wider gap
  floorSlope: 14, // the floor under it is level with the door's, this near
  footing: 20, // the floor reaches this far each side of it,
  footSlope: 20, // no further from the door's level than this there
});

export const DOOR_GNOME_TEXT = Object.freeze({
  placeOnly: 'The Gnome can only be placed in your house, your estate, your yard, on your home street or by the door of your apartment, treehouse or estate.',
  closer: 'Stand a few steps from your own door to place it.',
  taken: 'A Garden Gnome is already standing by your door.',
  checking: 'Checking which door is yours. Try again in a moment.',
  home: 'Your Garden Gnome came back from your old door.',
  waiting: 'Your Garden Gnome is waiting to come back from your old door. Make room in your pack.',
  neighbor: 'a neighbor', // whose it is, when they hide their name
  report: 'Report',
  reportTip: 'Report what this Garden Gnome says',
  reportKicker: 'Garden Gnome',
  reportTitle: 'Report this Garden Gnome?',
  reportLabel: 'What is wrong with what it says? (You can leave this empty.)',
  reportHint: 'The administrators get what this Garden Gnome says and whose door it stands by.',
  reportSend: 'Send report',
  reportSent: 'Reported! Thanks for taking the time to make this report.',
  reportFailed: "That didn't send. Try again in a moment.",
});

const num = (v) => Number(v) || 0;
const G = (tsid) => `G${String(tsid || '').slice(1)}`;

/** The saved `place` of a gnome by that door. */
export const doorPlace = (street, lot) => `door:${G(street)}:${Math.floor(num(lot))}`;

/** { street, lot } of such a place, or null for any other. */
export function readDoorPlace(place) {
  const m = /^door:(G[A-Z0-9]{12,14}):([1-9]\d{2,3})$/.exec(String(place || ''));
  return m ? { street: m[1], lot: Number(m[2]) } : null;
}

const originOf = (street) => ({ l: num(street?.bounds?.l), t: num(street?.bounds?.t) });

/** A treehouse door's width (its lots say only where it stands): the drawn doors are 50 to 64 px across. */
export const TREE_DOOR_W = 64;
/** An estate's front door with its frame; the house round it is 650 px and more, so the door is what a gnome stands by. */
export const ESTATE_DOOR_W = 110;

/** The apartment, treehouse or estate doors of a street in world px, left to right: { lot, x, w, ground }. None on any other street. */
export function hallDoorsOf(street) {
  return street?.quarter?.style === 'treehouse' || street?.quarter?.style === 'apartment' || street?.quarter?.kind === 'model' ? frontDoorsOf(street) : [];
}

/** Every home's front door on a street, a Quarter lot's too (#2261). */
export function frontDoorsOf(street) {
  const tree = street?.quarter?.style === 'treehouse';
  const house = !tree && Boolean(street?.quarter) && street.quarter.style !== 'apartment';
  const o = originOf(street);
  return (street?.quarter?.lots || [])
    .filter((d) => Number.isInteger(d?.lot))
    .map((d) => ({
      lot: d.lot,
      x: Math.round(num(d.x) - o.l + (house ? ((LOT_HOUSE_DOORS[d.sprite]?.[0] ?? 0.5) - 0.5) * num(d.w) : 0)),
      w: house ? ESTATE_DOOR_W : num(d.w) || (tree ? TREE_DOOR_W : 0),
      ground: num(d.ground ?? d.y) - o.t,
    }))
    .sort((a, b) => a.x - b.x);
}

/** PURE: which door of a floor the ground at x belongs to, and whether a gnome fits beside its line there. */
function doorAt(row, x) {
  const right = row.findIndex((d) => d.x > x);
  const b = right < 0 ? null : row[right];
  const a = right < 0 ? row[row.length - 1] : right > 0 ? row[right - 1] : null;
  if (!a || !b) return a || b;
  const gap = b.x - b.w / 2 - (a.x + a.w / 2);
  if (gap < DOOR_GNOME.narrowGap) return b;
  const mid = (a.x + b.x) / 2;
  if (Math.abs(x - mid) < DOOR_GNOME.midClear) return null;
  return x < mid ? a : b;
}

/** The floor under x nearest height y within the slope allowed, or null. */
function floorBy(lines, x, y, slope = DOOR_GNOME.floorSlope) {
  let best = null;
  for (const [x1, y1, x2, y2] of lines) {
    if (x < x1 || x > x2 || x1 === x2) continue;
    const at = y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
    if (Math.abs(at - y) <= slope && (best == null || Math.abs(at - y) < Math.abs(best - y))) best = at;
  }
  return best;
}

/**
 * PURE: where a gnome set down at `nearX` (world px) stands by door `lot`: the nearest clear spot within
 * DOOR_REACH of the door, { x, y }, or null when the street has no such door or no room by it.
 */
export function doorGnomeSpot(street, lot, nearX, doors = hallDoorsOf(street)) {
  const door = doors.find((d) => d.lot === lot);
  if (!door) return null;
  const o = originOf(street);
  const D = DOOR_GNOME;
  const row = doors.filter((d) => Math.abs(d.ground - door.ground) <= D.sameFloor);
  const near = (y) => Math.abs(num(y) - door.ground) <= D.sameFloor + 20;
  const blocks = row.map((d) => [d.x, d.w / 2 + D.doorClear]);
  // The JSON's doors are in world px, its lots, ladders, signposts and platforms in the street's own.
  for (const d of street.doors || []) if (near(d.y)) blocks.push([num(d.x), num(d.w) / 2 + D.signClear]);
  for (const s of street.signposts || []) if (near(num(s.y) - o.t)) blocks.push([num(s.x) - o.l, num(s.w) / 2 + D.signClear]);
  // Never past a ladder from its door.
  let lo = door.x - DOOR_REACH;
  let hi = door.x + DOOR_REACH;
  for (const l of street.ladders || []) {
    const [lx, ly] = [num(l.x) - o.l, num(l.y) - o.t];
    if (door.ground < ly - num(l.h) - 40 || door.ground > ly + 40) continue;
    if (lx > door.x) hi = Math.min(hi, lx - num(l.w) / 2 - D.ladderClear);
    else lo = Math.max(lo, lx + num(l.w) / 2 + D.ladderClear);
  }
  const lines = (street.platforms || []).map((p) => (p.x1 <= p.x2 ? [p.x1 - o.l, p.y1 - o.t, p.x2 - o.l, p.y2 - o.t] : [p.x2 - o.l, p.y2 - o.t, p.x1 - o.l, p.y1 - o.t]));
  const at = (x) => {
    if (x < lo || x > hi || doorAt(row, x) !== door || blocks.some(([bx, r]) => Math.abs(x - bx) < r)) return null;
    const y = floorBy(lines, x, door.ground);
    if (y == null || [-D.footing, D.footing].some((d) => floorBy(lines, x + d, door.ground, D.footSlope) == null)) return null;
    return { x, y: Math.round(y) };
  };
  const from = Math.round(Math.max(door.x - DOOR_REACH, Math.min(door.x + DOOR_REACH, Number.isFinite(Number(nearX)) ? Number(nearX) : door.x)));
  for (let d = 0; d <= DOOR_REACH * 2; d += 1) {
    const spot = at(from - d) || at(from + d);
    if (spot) return spot;
  }
  return null;
}

/**
 * PURE: whether you may set a gnome down where you stand (world px) in a hallway. `mine`: the lots on this
 * street you hold (null: not known yet), `taken`: those with a gnome by them. Returns { enabled, reason }
 * and the lot it would go by: your nearest door within DOOR_REACH that has none.
 */
export function doorPlaceState(street, { mine = null, taken = [], x = 0, y = 0 } = {}) {
  const no = (reason) => ({ enabled: false, reason, lot: 0 });
  if (!mine) return no(DOOR_GNOME_TEXT.checking);
  if (!mine.length) return no(DOOR_GNOME_TEXT.placeOnly);
  const near = hallDoorsOf(street)
    .filter((d) => mine.includes(d.lot) && Math.hypot(d.x - x, d.ground - y) <= DOOR_REACH && Math.abs(d.ground - y) <= 150)
    .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  if (!near.length) return no(DOOR_GNOME_TEXT.closer);
  const free = near.find((d) => !taken.includes(d.lot));
  return free ? { enabled: true, reason: '', lot: free.lot } : no(DOOR_GNOME_TEXT.taken);
}

/**
 * PURE: the saved gnomes that must come back to you: a door you no longer hold, or a second gnome by one
 * door, or an estate's rooms (I1397) you no longer have. `held`: every home you hold ({ street, lot, and an
 * estate's `estate`, its room }), or null while that is not known (none come back then).
 */
export function gnomesComingHome(placed, held) {
  if (!Array.isArray(held)) return [];
  const homes = new Set(held.map((h) => doorPlace(h.street, h.lot)));
  const estates = new Set(held.filter((h) => h.estate).map((h) => placeName('model', h.estate)));
  const seen = new Set();
  return (Array.isArray(placed) ? placed : []).filter((g) => {
    if (isEstatePlace(g?.place)) return !estates.has(g.place);
    if (!readDoorPlace(g?.place)) return false;
    const stays = homes.has(g.place) && !seen.has(g.place);
    seen.add(g.place);
    return !stays;
  });
}

/** PURE: whether you stand in front of one of these doors (hallDoorsOf). */
export const inDoorway = (doors, x, y) => doors.some((d) => Math.abs(d.x - x) <= d.w / 2 && Math.abs(d.ground - y) <= 150);

/** PURE: of the gnomes whose box you stand in, the one nearest you, or null. */
export function nearestGnome(list, x, inside) {
  let best = null;
  for (const e of list || []) {
    if (!inside(e.g)) continue;
    if (!best || Math.abs(e.g.x - x) < Math.abs(best.g.x - x)) best = e;
  }
  return best;
}
