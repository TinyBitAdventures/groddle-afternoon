/**
 * COMMUNITY MAPS phase A (research/coverage/community-maps-plan-2026-11-29.md 2.6, items 5 and 6):
 * playing a player's own map (/play/?mapdraft=<id>, js/builder/draft-play.js) keeps the player
 * inside it.
 *
 * - Sealed travel: a trip may go only to the map's own streets (its signposts, doors and teleports
 *   between them). Home, the world map's teleports, the subway, Party Spaces and every other way
 *   out are refused with "Leave the map from the banner." (the banner's link goes back to the map
 *   maker). So a player never walks out into a fresh practice copy of Ur and wonders why their
 *   pack is empty.
 * - A signpost's arm with a `when` opens once the visit has what it asks (js/map-real.js); until then
 *   pressing it says why.
 * - No quests: every quest offer is held, as on a level builder ?draft= (quest-offers-feature).
 * - No Rook: a natural attack never starts while a map plays (rook-attack-feature asks rookHold).
 *
 * The map is js/community-map.js's record, set by draft-play.js before the first street; without
 * one this feature has no opinion. The whole play is a fresh practice copy (js/practice-mode.js),
 * so nothing done here reaches the player's saved game.
 */
import { communityMap, travelAllowed, LEAVE_FROM_BANNER } from '../community-map.js?v=d452f4a4';
import { closedArm } from '../map-real.js?v=d32f15b1';
import { openVisit } from '../map-memory.js?v=7f66c4d5';

export const COMMUNITY_MAP_FEATURE_ID = 'community-map';

export const communityMapFeature = {
  id: COMMUNITY_MAP_FEATURE_ID,

  travelGate(tsid, engine, meta = {}) {
    const map = communityMap();
    if (!map) return null;
    if (!travelAllowed(map, tsid)) return { ok: false, msg: LEAVE_FROM_BANNER };
    // A signpost's arm that is not open yet (js/map-real.js) says why. The Map's own hops go only where you have been.
    const [street, p] = [engine?.street, engine?.player];
    const at = p && street?.bounds ? { x: p.x + street.bounds.l, y: p.y + street.bounds.t } : null;
    const why = meta.via === 'signpost' ? closedArm(street, tsid, openVisit().all, at) : null;
    return why ? { ok: false, msg: why } : null;
  },

  // The trip home (game.js teleportHome) asks this, not travelGate: refused whether or not the
  // practice copy owns a home.
  homeTripGate() {
    return communityMap() ? { ok: false, msg: LEAVE_FROM_BANNER } : null;
  },

  /** The Map's own rows for this map's streets (game.js openMapStreetMenu), never the world's pages or chat links. */
  communityMapStreet(tsid) {
    const map = communityMap();
    return map && map.tsids.includes(String(tsid)) ? true : null;
  },

  /**
   * Teleport Here on one of the map's own streets: free, to any street you have walked to on this visit (a
   * maze stays a maze). Anywhere else the Teleportation rules answer (null).
   */
  communityMapHop(tsid, engine) {
    const map = communityMap();
    if (!map || !map.tsids.includes(String(tsid))) return null;
    return engine.streetVisitsBefore?.(tsid) > 0 ? { ok: true, tooltip: 'You have been there, so it is free' } : { ok: false, error: 'Walk there once first. After that you can hop back any time.' };
  },

  holdQuestOffers() {
    return communityMap() ? true : null;
  },

  rookHold() {
    return communityMap() ? true : null;
  },

  onStreetEnter(street, engine) {
    const map = communityMap();
    engine.setData?.('communityMap', map ? `${map.kind}:${map.id}:${map.rev}` : '');
  },
};
