/**
 * Report #1203: visible doors that lead nowhere. A door a player can see and walk into whose
 * connect (or every one of its random destinations) names no street of the index answers "This
 * door is not working!" (js/doors.js checkDoorEntry). build-street-navigation.mjs fails while one
 * is left that DEAD_DOOR_EXCEPTIONS does not name, so a new dead door is a build error, not a
 * player report.
 *
 * Doors another feature runs at load are not dead here, whatever their saved connect says:
 * - POL house doors (sprite door_asset_house_*): the quarter and home features own them;
 * - a Bureaucratic Hall's front door (door_asset_bureaucratic_hall_ext): bureaucratic-halls-feature;
 * - the doors FEATURE_DOORS names, each run by its feature (the Mezzanine's museum door asks the
 *   Greeterbot, features/mid-tower-feature.js verbOverride).
 *
 * Pure: give it the street JSON and the index's street keys.
 */

/**
 * Deliberate dead doors: { street, door, why } each. Empty since the Apt Tree was rebuilt
 * (Abbasid Walkway's door_1353965313742 was the last one).
 */
export const DEAD_DOOR_EXCEPTIONS = Object.freeze([]);

/** Doors a feature retargets at load (see the header). */
export const FEATURE_DOOR_SPRITES = Object.freeze([/^door_asset_house_/, /^door_asset_bureaucratic_hall_ext$/]);

/** Single doors a feature runs: { street, door, feature }. */
export const FEATURE_DOORS = Object.freeze([
  Object.freeze({ street: 'GIFGJ2246R72LJL', door: 'door_mezz_museum', feature: 'features/mid-tower-feature.js (the Museum of the Rook, through the Greeterbot)' }),
]);

const aliases = (tsid) => {
  const s = String(tsid || '');
  if (!s) return [];
  return [s, ...(s[0] === 'L' ? [`G${s.slice(1)}`] : s[0] === 'G' ? [`L${s.slice(1)}`] : [])];
};

/** Whether a door leads to a street of the index (or is run by a feature). */
export function doorHasTarget(door, has) {
  if (FEATURE_DOOR_SPRITES.some((re) => re.test(String(door?.sprite || '')))) return true;
  const leads = (t) => aliases(t).some((a) => has(a));
  if (Array.isArray(door?.destinations) && door.destinations.length) return door.destinations.some((d) => leads(d?.street) || leads(d?.tsid));
  return leads(door?.connect?.street) || leads(door?.connect?.tsid);
}

/**
 * Every visible door with no target: [{ street, label, door, to, toLabel }], the exceptions left out.
 * `streets` is an iterable of street JSON; `indexKeys` the index's street keys (a Set or array).
 */
export function deadDoors(streets, indexKeys, { exceptions = DEAD_DOOR_EXCEPTIONS } = {}) {
  const keys = indexKeys instanceof Set ? indexKeys : new Set(indexKeys);
  const has = (t) => keys.has(t);
  const excused = new Set([...exceptions, ...FEATURE_DOORS].map((e) => `${e.street}#${e.door}`));
  const out = [];
  for (const street of streets) {
    for (const door of street?.doors || []) {
      if (!door || door.hidden) continue;
      if (doorHasTarget(door, has)) continue;
      if (excused.has(`${street.tsid}#${door.id}`)) continue;
      out.push({ street: street.tsid, label: street.label, door: door.id, to: door.connect?.tsid || null, toLabel: door.connect?.label || null });
    }
  }
  return out;
}

/** Exceptions naming a door that is no longer dead (or gone): the list must shrink with the doors. */
export function staleExceptions(streets, indexKeys, exceptions = DEAD_DOOR_EXCEPTIONS) {
  const all = [...streets];
  const dead = new Set(deadDoors(all, indexKeys, { exceptions: [] }).map((d) => `${d.street}#${d.door}`));
  return exceptions.filter((e) => !dead.has(`${e.street}#${e.door}`));
}
