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
 * - No quests: every quest offer is held, as on a level builder ?draft= (quest-offers-feature).
 * - No Rook: a natural attack never starts while a map plays (rook-attack-feature asks rookHold).
 *
 * The map is js/community-map.js's record, set by draft-play.js before the first street; without
 * one this feature has no opinion. The whole play is a fresh practice copy (js/practice-mode.js),
 * so nothing done here reaches the player's saved game.
 */
import { communityMap, travelAllowed, LEAVE_FROM_BANNER } from '../community-map.js?v=b19fffb9';

export const COMMUNITY_MAP_FEATURE_ID = 'community-map';

export const communityMapFeature = {
  id: COMMUNITY_MAP_FEATURE_ID,

  travelGate(tsid) {
    const map = communityMap();
    if (!map || travelAllowed(map, tsid)) return null;
    return { ok: false, msg: LEAVE_FROM_BANNER };
  },

  // The trip home (game.js teleportHome) asks this, not travelGate: refused whether or not the
  // practice copy owns a home.
  homeTripGate() {
    return communityMap() ? { ok: false, msg: LEAVE_FROM_BANNER } : null;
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
