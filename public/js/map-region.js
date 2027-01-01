/**
 * COMMUNITY MAPS: a map's own region in the Map window (Austin 2026-12-22). A community map (or a level
 * builder draft with a new hub) is a region of its own while it plays: the Map opens on it, its streets
 * are roads there with your star on the one you stand on, and routes run along them. It is never on the World
 * map (Austin 2026-12-22): that keeps Ur's own regions, with the star on the region whose entrance the player
 * came in by (js/map-gates.js), if any. Leave the map and it is gone.
 *
 * The maker's part is the zone's hub map (`hub.map`, hubmap.set: a line a street on the 760 x 460 map,
 * colours, and `bg`, the name of a picture of theirs to paint it with). Whatever is missing is made here:
 * a street with no line gets the next one along (js/builder/templates.js mapWithStreet), a region with no
 * picture the Map's own drawn hills.
 *
 * Pure, no DOM. js/builder/draft-play.js makes the region and hands it to js/community-map.js; game.js
 * (loadHubMapData, ensureMapIndex) and js/street-graph.js read it.
 */
import { mapWithStreet } from './builder/templates.js?v=ceee0fc5';
import { rideInsides } from './map-rides.js?v=8b6caac6';
import { hubColour } from './hub-colour.js?v=51e3ad0e';

export const REGION_W = 760;
export const REGION_H = 460;

const coord = (v, max) => Math.round(Math.max(0, Math.min(max, Number(v) || 0)));

/** PURE: the region's lines: the maker's, one for each of its streets, under the streets' own names. */
export function regionLines(map, streets) {
  const want = (streets || []).filter((s) => s?.tsid);
  let next = { streets: (Array.isArray(map?.streets) ? map.streets : []).filter((x) => want.some((s) => s.tsid === x?.tsid)) };
  // A street you ride in is on the move: it has no road unless its maker drew one.
  const rode = rideInsides(map);
  for (const s of want) if (!rode.has(s.tsid) || next.streets.some((x) => x.tsid === s.tsid)) next = mapWithStreet(next, { tsid: s.tsid, name: s.label || s.tsid });
  return next.streets.map((x) => ({ tsid: x.tsid, name: x.name, x1: coord(x.x1, REGION_W), y1: coord(x.y1, REGION_H), x2: coord(x.x2, REGION_W), y2: coord(x.y2, REGION_H) }));
}

/** PURE: the roads between the map's streets, as the street graph has them: { tsid: [tsids] }. */
export function regionRoads(streets) {
  const own = new Set((streets || []).map((s) => s?.tsid).filter(Boolean));
  const out = {};
  for (const s of streets || []) {
    if (!s?.tsid) continue;
    const to = (s.signposts || []).flatMap((p) => (p?.connects || []).filter((c) => !c?.hidden).map((c) => c?.tsid));
    out[s.tsid] = [...new Set(to.filter((t) => t !== s.tsid && own.has(t)))];
  }
  return out;
}

/**
 * PURE: the region of a map being played: { hubId, name, data (a hub map, as assets/maps/hubs/*.json),
 * row (its row for the map index), roads }. hub: the bundle's { id, name, map? }; streets: its
 * streets; pictureUrl(name): the address of one of its own pictures, or ''. Null without a hub or streets.
 */
export function playRegion({ hub, title = '', streets, pictureUrl = () => '' }) {
  const id = String(hub?.id || '');
  const list = (streets || []).filter((s) => s?.tsid);
  if (!/^\d{1,4}$/.test(id) || !list.length) return null;
  const map = hub.map && typeof hub.map === 'object' ? hub.map : {};
  const name = String(title || hub.name || '').slice(0, 48) || 'This map';
  const picture = typeof map.bg === 'string' && map.bg ? String(pictureUrl(map.bg) || '') : '';
  const row = Object.freeze({ hubId: id, hubName: name, streetCount: list.length, zone: 'visit', visiting: true, ...(picture ? { bgLocal: picture } : {}) });
  return Object.freeze({
    hubId: id,
    name,
    row,
    roads: regionRoads(list),
    data: {
      hubId: id,
      hubName: name,
      mapW: REGION_W,
      mapH: REGION_H,
      bg: '',
      fg: '',
      ...(picture ? { bgLocal: picture } : {}),
      color: hubColour(map.color, '#1d3a80'),
      top_color: hubColour(map.top_color, '#989cb6'),
      btm_color: hubColour(map.btm_color, '#6a6d7f'),
      streets: regionLines(map, list),
      hubs: [],
      ...(Array.isArray(map.rides) ? { rides: map.rides } : {}),
    },
  });
}
