/**
 * Off the balcony (#854, Austin 2026-12-01; ours, inventions apartment-balcony-jump): a small secret.
 * On an apartment's balcony (js/apartment.js) the top of its stone wall, under the log railing, is a
 * ledge a plain jump reaches; walk off its outer end and you fall into the open air past the balcony
 * (the room reaches out and down there: APARTMENT.air), and partway down the tower's own street takes
 * over at the spot its lobby door lets you out, where you land. Nothing in the game points to it: no
 * verb, no tip, no help (Austin: "I want players to actually discover the jump off, kinda like a mini
 * easter egg"). Glitch's apartments had one way out, the door to the hall.
 * PURE: where the fall lands and when it hands over; features/balcony-jump-feature.js runs it.
 *
 * Where it lands: the lobby of the floor's tower (js/tower-floors.js TOWERS) has one door out to the
 * world, the archived door whose connect leads to neither the tower's basement nor one of its floors
 * (Gregarious Towers: to Gregarious Grange, arriving at 4513, 940; Sabudana Drama Towers: to Sabudana
 * Drama, at 4000, 866). The fall lands at that door's arrival point, never a typed number, so a tower
 * opened later lands at its own door: the avatar starts `drop` px above it and falls onto the street's
 * floor (tests/apartment-balcony-jump.test.js checks no other floor lies in between).
 */
import { APARTMENT, apartmentBelowRoom, isBogApartmentHere } from './apartment.js?v=4f5422f5';
import { towerFloorFor } from './tower-floors.js?v=8126f02d';
import { blockOf, quarterOfBlock } from './quarter.js?v=16fc30c2';

export const BALCONY_JUMP_FEATURE_ID = 'balcony-jump';

/** The street's half: how far above the arrival point the fall goes on. */
export const BALCONY_JUMP = Object.freeze({
  drop: 160,
});

/** The one quiet word, the first time only: an Activity line after the landing, no toast or announcement. */
export const BALCONY_JUMP_TEXT = Object.freeze({
  found: 'Wheee! That was one way down.',
});

/** Where a fall held by a travel block (a game under way, Hell) puts you back: the balcony's floor, by the bed's end. */
export const BALCONY_SAFE = Object.freeze({ x: APARTMENT.walkLeft + 40, y: APARTMENT.balcony.y });

/** The tower (or single-street Bottletree apartment building) an apartment hall (`floorTsid`, either prefix) belongs to, or null. PURE. */
export function towerOfFloor(floorTsid) {
  const t = towerFloorFor(floorTsid)?.tower;
  if (t) return t;
  const block = blockOf(floorTsid);
  const q = quarterOfBlock(block);
  if (q?.style === 'apartment' && q.single) {
    return { id: q.tower || q.id, lobby: block.tsid, floors: [] };
  }
  return null;
}

const sameTsid = (a, b) => Boolean(a && b) && String(a).slice(1) === String(b).slice(1);

/**
 * The lobby's door out to the world: the one leading to neither the tower's basement nor one of its
 * floors nor the lobby itself. `lobby` the lobby's street JSON, `tower` a TOWERS row. Returns
 * { tsid (the street's G tsid as the index names it), label, x, y } in the street's screen space
 * (the door's connect.arrive), or null. PURE.
 */
export function towerStreetExit(lobby, tower) {
  if (!lobby || !tower) return null;
  const inside = [tower.lobby, tower.basement, ...(tower.floors || []).map((f) => f.tsid)];
  for (const door of Array.isArray(lobby.doors) ? lobby.doors : []) {
    const c = door?.connect;
    if (!c || door.hidden || door.is_locked) continue;
    const to = c.street || c.tsid;
    if (!to || inside.some((t) => sameTsid(t, to))) continue;
    const a = c.arrive;
    if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y)) continue;
    return { tsid: String(c.street || `G${String(c.tsid).slice(1)}`), label: String(c.label || ''), x: Math.round(a.x), y: Math.round(a.y) };
  }
  return null;
}

/** Where the street's half of the fall starts: `drop` px above the arrival point (screen y grows downward). PURE. */
export function jumpLanding(exit, drop = BALCONY_JUMP.drop) {
  if (!exit) return null;
  return { tsid: exit.tsid, label: exit.label, spawnX: exit.x, spawnY: Math.max(40, exit.y - drop), landY: exit.y };
}

/**
 * Fallen far enough into the open air past the balcony to hand over to the street (APARTMENT.air.handoffY),
 * or (#1271) anywhere under the room (apartmentBelowRoom: a fall that drifted back under the balcony, or
 * someone put down there), which no floor of the room reaches. PURE.
 */
export function fallenOffBalcony(p) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  if (isBogApartmentHere()) return false;
  return (p.x < APARTMENT.ledge[0][0] && p.y >= APARTMENT.air.handoffY) || apartmentBelowRoom(p);
}

/**
 * Unique deco sprite names visible around a balcony-jump landing spot on `street`, sorted by visual
 * area (middleground/foreground boosted) so the tower exterior and ground around the drop zone come
 * first when preloaded while standing in the apartment. PURE.
 * @param {any} street
 * @param {{ spawnX: number, landY?: number }} landing
 * @param {{ radius?: number, limit?: number }} [opts]
 * @returns {string[]}
 */
export function landingDecoNames(street, landing, { radius = 1000, limit = 24 } = {}) {
  if (!street || !Array.isArray(street.layers) || !landing || !Number.isFinite(landing.spawnX)) return [];
  const left = Number(street.bounds?.l) || 0;
  const right = Number(street.bounds?.r) || 0;
  const streetW = Math.max(1, right - left);
  const frac = Math.max(0, Math.min(1, landing.spawnX / streetW));
  const scores = new Map();
  for (const layer of street.layers) {
    if (!Array.isArray(layer?.decos)) continue;
    const isMg = layer.name === 'middleground';
    const layerW = Math.max(1, Number(layer.w) || streetW);
    const center = isMg ? landing.spawnX + left : frac * layerW;
    const boost = isMg ? 2 : layer.name === 'middleplus' || layer.name === 'foreground' ? 1.5 : 1;
    for (const d of layer.decos) {
      const name = typeof d?.sprite === 'string' ? d.sprite : '';
      if (!name) continue;
      const x = Number(d.x) || 0;
      const halfW = Math.max(0, Number(d.w) || 0) / 2;
      if (x + halfW < center - radius || x - halfW > center + radius) continue;
      const area = Math.max(60, Number(d.w) || 60) * Math.max(60, Number(d.h) || 60);
      const score = area * boost;
      if (score > (scores.get(name) || 0)) scores.set(name, score);
    }
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.max(0, Number(limit) || 0))
    .map(([name]) => name);
}
