/**
 * #1005 (Austin 2026-12-05, "follow the clock"): the Activity line a load leaves, "A new
 * <morning|afternoon|evening|night> begins <in|on> <place>", by Groddle time. Ours (inventions:
 * arrival-line-follows-clock): Glitch's loading card said "Entering" / "Welcome to" a place
 * (glitch-client LoadingLocationView.as 137, 143); the remake has always written "A new afternoon begins on
 * <street>", whatever the hour or place. PURE.
 */
import { dametimeParts } from './game-day.js?v=fbd5cf0d';
import { isApartmentStreet, isOutdoorHomes } from './quarter.js?v=4de23e97';
import { HOME_STREET_TSID } from './homes.js?v=c1c5a3b9';
import { readRoomVisit } from './home-rooms.js?v=6bb87bd6';

/**
 * The parts of a Groddle day, by game hour (0..24), with the world light's phases (game-day.js
 * daylightState: night before 5 and from 21, dusk 18 to 21): morning 5 to 12, afternoon 12 to 18,
 * evening 18 to 21, night 21 to 5.
 */
export const DAY_PARTS = Object.freeze([
  Object.freeze([5, 'morning']),
  Object.freeze([12, 'afternoon']),
  Object.freeze([18, 'evening']),
  Object.freeze([21, 'night']),
]);

/** The part of the day at game hour `hour24` (an integer or a fraction). */
export function partOfDay(hour24) {
  const h = Number(hour24);
  let part = 'night';
  for (const [from, name] of DAY_PARTS) if (h >= from) part = name;
  return part;
}

/**
 * Inside a place ("in") rather than on a street ("on"): your house or Tower floor or apartment
 * (`homeInstanced`, any tsid but your home street), a visit's house floors, Tower floors, apartments,
 * treehouses and model homes (MPH_<id>_IN, _IN<n>, _T<n>, _APT<n>, _TREE<n>, _MODEL<n>; game.js homeStackPlace), an apartment tower's lobby or floor
 * (quarter.js isApartmentStreet; not one whose doors stand outside, isOutdoorHomes), a street the ecology marks an interior, or a house location
 * (locations.js isHouse). Streets, your home street and a visit's (MPH_<id>) included, are "on".
 */
export function arrivalInside({ tsid = '', homeInstanced = false, interior = false, isHouse = false } = {}) {
  const t = String(tsid || '');
  if (homeInstanced) return t !== HOME_STREET_TSID;
  if (readRoomVisit(t)) return true;
  const visit = /^MPH_\d+(_IN[12]?|_T\d+)?$/.exec(t);
  if (visit) return Boolean(visit[1]);
  return interior === true || isHouse === true || (isApartmentStreet(t) && !isOutdoorHomes(t));
}

/** The line: "A new evening begins in Your House." `now` a real timestamp (the clock the HUD shows). */
export function arrivalLine(label, { now = Date.now(), inside = false } = {}) {
  const place = String(label || '').trim() || 'Hechey Track';
  return `A new ${partOfDay(dametimeParts(now).hour24)} begins ${inside ? 'in' : 'on'} ${place}.`;
}
