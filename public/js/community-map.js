/**
 * COMMUNITY MAPS phase A (research/coverage/community-maps-plan-2026-11-29.md 2.6): the player's
 * map this page is playing, if any. js/builder/draft-play.js sets it when /play/?mapdraft=<id>
 * loads (a solo practice copy, js/practice-mode.js); features/community-map-feature.js reads it to
 * seal travel to the map's own streets. One module, loaded under one URL by both (the key builder
 * gives it one key), so both see the same record.
 *
 * The map is { kind: 'mapdraft', id, rev, title, tsids: [<the map's street tsids>], back }.
 */
let current = null;

/** The words a refused trip shows (Home, the world map's teleports, the subway, a Party Space...). */
export const LEAVE_FROM_BANNER = 'Leave the map from the banner.';

/** Record the map being played (null clears it). */
export function setCommunityMap(map) {
  current = map && Array.isArray(map.tsids) && map.tsids.length
    ? Object.freeze({ ...map, tsids: Object.freeze([...new Set(map.tsids.map(String))]) })
    : null;
  return current;
}

/** The map being played, or null. */
export function communityMap() {
  return current;
}

/** PURE: may a trip go to `tsid` from inside `map`? Only to the map's own streets. */
export function travelAllowed(map, tsid) {
  if (!map) return true;
  return Boolean(tsid) && map.tsids.includes(String(tsid));
}
