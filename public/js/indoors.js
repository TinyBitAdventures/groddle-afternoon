/**
 * INDOORS (lane mainred, 2026-12-12): one answer to "is there open sky over the player here?", for the weather
 * and the seasons' snow. Glitchmas opened on December 12 and its snow fell inside Your Treehouse and the
 * Enchanted Forest hollows: seasons-feature kept its own deny list (the home's rooms, instances, jetpack
 * streets, the Batterflies' caves) and every room it did not name had snow. This module gathers what the
 * game already knows about a place being inside:
 *
 * - a home place (js/sky-clock.js HOME_PLACES via homePlaceAt): your home street, the house's back yard,
 *   the apartment's balcony and the treehouse's ledge and yard are out of doors; the house and its floors,
 *   Tower floors, the apartment's room and the treehouse's round room are inside. A visit's home scenes
 *   carry the same homePlace (neighbour-scene.js), so a neighbour's street is out and their house in;
 * - the ecology row's `interior` (street-ecology.js interiorReason: lobbies, basements, machine rooms,
 *   shops, Jethimadh Tower Base; and the reconstructed rooms' own rows: apt-tree.js, forest-machine-room.js,
 *   interrogation-room.js, group-hall-room.js, rebuilt-rooms.js, louise-pasture-villa.js, tower-floors.js,
 *   winter-walk-streets.js);
 * - a house location (locations.js isHouse), an apartment tower's lobby or floor (quarter.js
 *   apartmentQuarterAt), a visit's house, Tower floor or further home (MPH_<id>_IN, _T<n>, _APT, _TREE, _MODEL<n>);
 * - the Enchanted Forest hollows (inside a giant trunk), the subway's stations and its car;
 * - a feature scene with no homePlace (engine.enterScene: a quest room, a group hall's room or Library, a
 *   Bureaucratic Hall, a puzzle room, a race; a scene that is out of doors says so with `outdoors: true`);
 * - streets under water (physics.setting.jetpack: Jal, Samudra);
 * - the hubs with no open sky (sky-clock.js NO_SKY_HUBS: the caverns, Uralia, the Deeps, quest rooms, party
 *   spaces, the Seams, the Vortex, inside a Giant, Jethimadh Tower Base, Naraka);
 * - caves by name (cave, cavern, grotto, tunnel, hollow), as animal-husbandry.js isBatterflyHabitat reads them;
 * - caves by their art (#1289, js/underground-streets.js, built by tools/build-underground-streets.mjs from each
 *   street's back layers: rock for a sky, a rock ceiling, or a dark backdrop walled with cave art). Blue Mountain
 *   Bore and the Massadoe, Callopee, Pollokoo, Kajuu, Tahli and Salatu caverns have no cave word and no cave hub.
 *
 * Pure: no Pixi, no DOM. game.js engine.indoorReason() asks with the street on screen, its ecology row and
 * where the avatar stands in a split home scene; the weather preview's weatherPlace asks with the same.
 */

import { CAVE_NAME, HOME_PLACES, NO_SKY_HUBS } from './sky-clock.js?v=1cff67cf';
import { apartmentQuarterAt } from './quarter.js?v=47b0a150';
import { readRoomVisit } from './home-rooms.js?v=6bb87bd6';
import { isEnchantedForest } from './enchanted-forests.js?v=f280df86';
import { isCarTsid, stationByTsid } from './subway.js?v=0e5cd8a5';
import { UNDERGROUND_STREETS } from './underground-streets.js?v=cc1ea1de';

/** The tsid of your own home street (js/homes.js HOME_STREET_TSID; kept here so this module stays light). */
const HOME_STREET = 'RH_HOME_EXT';

/** Street names that read as a cave (animal-husbandry.js isBatterflyHabitat's words; re-exported from sky-clock.js). */
export { CAVE_NAME };

/**
 * PURE: why the place has no open sky over the player, or null when it is out of doors.
 * `street`: the street or scene on screen (game.js currentStreet: tsid, label, hubId, hubName, homePlace,
 * physics, isHouse). `interior`: its ecology row says indoors. `place`: where the avatar stands in a home
 * scene (sky-clock.js homePlaceAt: 'street', 'yard', 'balcony' or 'room'), null elsewhere.
 */
export function indoorReason({ street = null, interior = false, place = null } = {}) {
  if (!street) return null;
  const tsid = String(street.tsid || '');
  const home = typeof place === 'string' ? place : typeof street.homePlace === 'string' ? street.homePlace : null;
  if (home !== null) return HOME_PLACES[home] === true ? null : 'a home\'s room';
  if (String(street.hubId ?? '') === 'home') return tsid === HOME_STREET ? null : 'a home\'s room';
  if (interior === true) return 'indoors (its ecology row)';
  if (street.isHouse === true) return 'a house';
  if (/^MPH_\d+_(IN\d*|T\d+)$/.test(tsid) || readRoomVisit(tsid)) return 'a visited home\'s room';
  if (apartmentQuarterAt(tsid)) return 'an apartment tower';
  if (isEnchantedForest(tsid)) return 'inside a giant trunk';
  if (stationByTsid(tsid) || isCarTsid(tsid)) return 'the subway';
  if (String(street.hubId ?? '') === 'scene') return street.outdoors === true ? null : 'a room of its own (a scene)';
  if (street.physics?.setting?.jetpack || street.physics?.jetpack) return 'under water';
  const hub = String(street.hubId ?? '');
  if (Object.prototype.hasOwnProperty.call(NO_SKY_HUBS, hub)) return NO_SKY_HUBS[hub];
  if (CAVE_NAME.test(String(street.label || '')) || CAVE_NAME.test(String(street.internalLabel || ''))) return 'a cave';
  if (/^[GL]/.test(tsid) && Object.prototype.hasOwnProperty.call(UNDERGROUND_STREETS, `G${tsid.slice(1)}`)) return 'a cave (its art)';
  return null;
}

/** PURE: whether the place is inside (indoorReason gives a reason). */
export function isIndoors(at) {
  return indoorReason(at) !== null;
}
