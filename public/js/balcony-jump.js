/**
 * Jump off the balcony (#854, Austin 2026-12-01; ours, inventions apartment-balcony-jump): on an
 * apartment's balcony (js/apartment.js), a verb on its log railing drops you out of the tower, onto
 * the tower's own street at the spot its lobby door lets you out. A hop, a whoosh, then a short fall
 * onto the street. Glitch's apartments had no such way out: the only one was the door to the hall.
 * PURE: where the drop lands and its words; features/balcony-jump-feature.js runs it.
 *
 * Where it lands: the lobby of the floor's tower (js/tower-floors.js TOWERS) has one door out to the
 * world, the archived door whose connect leads to neither the tower's basement nor one of its floors
 * (Gregarious Towers: to Gregarious Grange, arriving at 4513, 940; Sabudana Drama Towers: to Sabudana
 * Drama, at 4000, 866). The drop lands at that door's arrival point, never a typed number, so a tower
 * opened later lands at its own door. The fall: the avatar starts `drop` px above it and falls onto
 * the street's floor (tests/apartment-balcony-jump.test.js checks no other floor lies in between).
 */
import { towerFloorFor } from './tower-floors.js?v=b557c9ec';

export const BALCONY_JUMP_FEATURE_ID = 'balcony-jump';
/** The railing's target class (homes-feature's apartment scene, neighbours-mp-feature's visit). */
export const BALCONY_RAILING_CLASS = 'apartment_railing';
export const BALCONY_JUMP_VERB = 'balcony_jump';

/** The moment: the hop (ms before the whoosh), the trip out, and how far you fall onto the street. */
export const BALCONY_JUMP = Object.freeze({
  /** After the hop's start, the whoosh. */
  whooshMs: 180,
  /** After the hop's start, the street (the avatar near its hop's top). */
  leaveMs: 520,
  /** The hop: an upward kick in px a frame (a plain jump is 9.5). */
  hopVy: -8,
  /** How far above the street's arrival point you start falling. */
  drop: 160,
});

export const BALCONY_JUMP_TEXT = Object.freeze({
  railing: 'Balcony railing',
  railingTip: 'A long way down',
  verb: 'Jump off the balcony',
  tip: (street) => (street ? `A short drop to ${street}` : 'A short drop to the street below'),
  /** No way out found (an unknown tower, its lobby not loaded). */
  noWay: "You can't find a safe spot to land. Better take the stairs.",
  /** A trip already under way. */
  busy: 'Already on your way down!',
});

/**
 * The tower an apartment floor (`floorTsid`, either prefix) belongs to, or null. PURE.
 */
export function towerOfFloor(floorTsid) {
  return towerFloorFor(floorTsid)?.tower || null;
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

/** Where the fall starts: `drop` px above the street's arrival point (screen y grows downward). PURE. */
export function jumpLanding(exit, drop = BALCONY_JUMP.drop) {
  if (!exit) return null;
  return { tsid: exit.tsid, label: exit.label, spawnX: exit.x, spawnY: Math.max(40, exit.y - drop), landY: exit.y };
}

/** The railing's verb (the menu's row). `street` the street below, when known. PURE. */
export function railingVerbs(street = '', { enabled = true, reason = '' } = {}) {
  return [{ id: BALCONY_JUMP_VERB, label: BALCONY_JUMP_TEXT.verb, tooltip: BALCONY_JUMP_TEXT.tip(street), enabled, reason, primary: true, durationMs: 0 }];
}
