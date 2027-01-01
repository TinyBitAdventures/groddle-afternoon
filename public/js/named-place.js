/**
 * A place that may be named to others in chat, with its link to the Map (js/chat-game-links.js): where a buddy just went
 * (I1360, js/buddy-trail.js) and where your grave is (I1385, js/mourn-ask.js).
 *
 * Only a street everybody finds on the Map: its region is one the world map lists, nothing leaves it out of the street
 * lists (js/map-graph.js unlistedStreetWhy: a hall, the Testers' Lab and its homes, a start street, one with no way in),
 * more than one player fits on it (js/private-streets.js), and it is not under construction. A home, a party, a race, a
 * train or a quest's own room is no street of the index, so it has no name here.
 */
import { locationChatLink } from './chat-game-links.js?v=f6935cd8';
import { PUBLIC_HUBS, unlistedStreet } from './map-graph.js?v=d4f15408';
import { isPrivateStreet } from './private-streets.js?v=e0a38930';
import { STREET_INDEX } from './street-loader.js?v=59ab0eb2';

const G = (tsid) => String(tsid || '').replace(/^L/, 'G');

/** { tsid, hubId, label, hubName, link } (link: its wire text), or null for a place that is not named. */
export function namedPlace(tsid, engine = null, streets = STREET_INDEX.streets) {
  const at = G(tsid);
  if (!/^G[A-Z0-9]{8,20}$/.test(at) || !streets) return null;
  const row = Object.hasOwn(streets, at) ? streets[at] : Object.hasOwn(streets, `L${at.slice(1)}`) ? streets[`L${at.slice(1)}`] : null;
  const hubId = String(row?.hubId || '');
  if (!row?.label || row.zone || row.unlisted || !PUBLIC_HUBS.has(hubId) || unlistedStreet(at, hubId) || isPrivateStreet(at)) return null;
  if (engine?.query?.('streetUnderConstruction', at, engine)) return null;
  const link = locationChatLink(hubId, at, row.label, row.hubName || '');
  return link ? { tsid: at, hubId, label: row.label, hubName: row.hubName || '', link: link.markup } : null;
}
