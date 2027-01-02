/**
 * Hub map graph from original GSJS geometry (760×460 Flash coord space).
 * Multi-hub: load any hub JSON from assets/maps/hubs/ via index.
 * Pure logic — no DOM/Pixi. Click destination → travel plan via planTravel.
 */

import { listMapDestinations, planTravel, resolveLoadedTsid, tsidAliases } from './travel.js?v=7fd6e363';
import { HUB_MAP_BACKGROUNDS } from './hub-map-backgrounds.js?v=43529795';
import { HUB_COLOURS } from './map-views-data.js?v=07734585';
import { hubColour } from './hub-colour.js?v=51e3ad0e';
import { towerFloorFor } from './tower-floors.js?v=f3c6975a';
import { quarterOfStreet } from './quarter.js?v=ad7593a3';
import { treehouseQuarterOf } from './treehouse.js?v=45817143';
import { GREETING_LOCATIONS, hasNoWayIn } from './exploration.js?v=c8a72fc5';
import { isLabHome } from './model-home.js?v=1c3fabc7';
import { hallUnlisted } from './group-hall-lot.js?v=12bd1d08';
import { HALL_STREET_JOBS } from './group-hall-street.js?v=e3313d1f';
import { SUBWAY_LINE } from './subway-line.js?v=d74b3ee0';

/** Map catalog + per-hub files. */
export const MAP_INDEX_URL = 'assets/maps/index.json';
/** Legacy single-file path (hub 56). */
export const HUB_56_MAP_URL = 'assets/maps/hub-56-groddle-forest.json';

/**
 * Midpoint of a street segment (label / you-are-here anchor).
 * @param {{ x1:number, y1:number, x2:number, y2:number }} s
 */
export function segmentMid(s) {
  return {
    x: (Number(s.x1) + Number(s.x2)) / 2,
    y: (Number(s.y1) + Number(s.y2)) / 2,
  };
}

/**
 * Resolve which hub-map street matches the player's current street tsid.
 * @param {string} currentTsid
 * @param {{ tsid: string }[]} streets
 */
export function findCurrentStreet(currentTsid, streets) {
  if (!currentTsid || !streets?.length) return null;
  const aliases = new Set(tsidAliases(currentTsid));
  return streets.find((s) => aliases.has(s.tsid)) || null;
}

/**
 * Pick hub id for a street from street payload / index meta.
 * @param {{ hubId?: string|number, hub_id?: string|number }|null} streetMeta
 * @param {string} [fallback='56']
 */
export function resolveHubId(streetMeta, fallback = '56') {
  const raw = streetMeta?.hubId ?? streetMeta?.hub_id ?? fallback;
  return String(raw || fallback);
}

/** How many streets back the Map looks for one that is drawn on a hub map. */
export const MAP_TRAIL_MAX = 12;

/**
 * Note a street the player entered on the Map's trail (newest last, no repeats in a
 * row, at most MAP_TRAIL_MAX). Returns a new array.
 * @param {{ tsid: string, hubId: string }[]} trail
 * @param {{ tsid?: string, hubId?: string|number }|null} street
 */
export function noteMapTrail(trail, street) {
  const list = Array.isArray(trail) ? trail : [];
  const tsid = String(street?.tsid || '');
  if (!tsid) return list;
  const hubId = street?.hubId == null || street.hubId === '' ? '' : String(street.hubId);
  const last = list[list.length - 1];
  if (last && last.tsid === tsid && last.hubId === hubId) return list;
  return [...list, { tsid, hubId }].slice(-MAP_TRAIL_MAX);
}

/**
 * The hub the Map opens on, and the street it marks "you" on (HubMapDialog.as start:
 * always the current location's hub; a location off the hub maps shows its parent
 * street, mapInfo.showStreet). `candidates` are tried in order (the current street, a
 * feature's own answer such as a subway stop's surface street, then the streets walked
 * before it, newest first); the first one drawn on its own hub's map wins.
 * Failing that, the first candidate whose hub has a map at all, then `fallback`.
 *
 * @param {{ tsid?: string, hubId?: string|number }[]} candidates
 * @param {(hubId: string) => boolean} hubHasMap  the hub is in the map index
 * @param {(hubId: string, tsid: string) => boolean} streetOnHub  the street is drawn on that hub's map
 * @returns {{ hubId: string, tsid: string, onMap: boolean }}
 */
export function pickMapSpot(candidates, hubHasMap, streetOnHub, fallback = '56') {
  const rows = (candidates || [])
    .map((c) => (c?.tsid && offMapStreet(c.tsid)) || c)
    .filter((c) => c && c.tsid && c.hubId != null && c.hubId !== '')
    .map((c) => ({ tsid: String(c.tsid), hubId: String(c.hubId) }));
  const here = String(candidates?.find((c) => c?.tsid)?.tsid || '');
  for (const c of rows) {
    if (hubHasMap(c.hubId) && streetOnHub(c.hubId, c.tsid)) return { ...c, onMap: true };
  }
  const known = rows.find((c) => hubHasMap(c.hubId));
  if (known) return { hubId: known.hubId, tsid: here, onMap: false };
  return { hubId: String(fallback), tsid: here, onMap: false };
}

/**
 * #901: a tower floor (an apartment hall, js/tower-floors.js TOWERS) is drawn on no region map; the Map
 * stands you on its tower's lobby street instead, as Glitch's getMapInfo climbed from a room to the
 * building's own street (locations/location.js getMapInfo: mapParent up to the mapLocation). Returns
 * { tsid, hubId } for a floor (either prefix), null for any other street. PURE.
 */
export function towerMapStreet(tsid) {
  const tower = towerFloorFor(tsid)?.tower;
  return tower ? { tsid: tower.lobby, hubId: String(tower.hub.hubId) } : null;
}

/**
 * #1109: a treehouse block (js/treehouse.js: Doon Way's, Pasha's Place's, Fairgower Lane's and Tii Street's) or a
 * Quarter's block (js/quarter.js) is drawn on no region map, as in Glitch, whose quarters were made at run time
 * and never on a hub map: the Map stands you on the parent street, whose signpost leads to the block, as
 * Glitch's getMapInfo climbed to the mapParent (locations/location.js getMapInfo). Returns { tsid, hubId } for
 * a block (either prefix), null for any other street. PURE.
 */
export function blockMapStreet(tsid) {
  const q = treehouseQuarterOf(tsid) || quarterOfStreet(tsid);
  return q?.parent && q.hubId != null && q.hubId !== '' ? { tsid: q.parent, hubId: String(q.hubId) } : null;
}

/**
 * #1109: a street drawn on no region map that has a parent street on one: a tower floor (its lobby,
 * towerMapStreet), a Quarter block or a treehouse block (blockMapStreet: the street its QUARTER signpost stands on),
 * or (#1594) a group hall's Hall Room or Library (hallRoomMapStreet: the hall's street, a road but on no map
 * itself, so the Map's star still falls back to the street walked before).
 * Glitch's getMapInfo climbed the same way (locations/location.js getMapInfo: mapParent up to the
 * mapLocation; groups/quarter.js: each block's parent is the quarter's street). Returns { tsid, hubId },
 * or null for any other street. PURE.
 */
export function offMapStreet(tsid) {
  return towerMapStreet(tsid) || blockMapStreet(tsid) || hallRoomMapStreet(tsid) || subwayStationMapStreet(tsid);
}

const SUBWAY_STATION_SURFACE = new Map();
for (const st of SUBWAY_LINE.stations || []) {
  const surface = st?.surfaceStreetTsid || (st?.connects_to ? String(st.connects_to).replace(/^L/, 'G') : '');
  const hubId = String(st?.surfaceHubId ?? st?.hubId ?? '');
  if (!surface || !hubId) continue;
  const spot = Object.freeze({ tsid: surface, hubId });
  for (const raw of [st.tsid, st.streetTsid]) {
    if (!raw) continue;
    const s = String(raw);
    SUBWAY_STATION_SURFACE.set(s, spot);
    SUBWAY_STATION_SURFACE.set(s.replace(/^L/, 'G'), spot);
    SUBWAY_STATION_SURFACE.set(s.replace(/^G/, 'L'), spot);
  }
}

/**
 * An underground subway station (js/subway-line.js SUBWAY_LINE.stations) is drawn on no region map;
 * its parent is the surface street its entrance sits on (surfaceStreetTsid), so Map street search
 * finds stations by name and flashes their surface street. Returns { tsid, hubId }, or null. PURE.
 */
export function subwayStationMapStreet(tsid) {
  return SUBWAY_STATION_SURFACE.get(String(tsid || '')) || null;
}

/**
 * #1594: a group hall's Hall Room (HALLCLUB_<job>) or Library (HALLLIB_<job>) is on no map and no road;
 * its parent is the hall's street (HALL_STREET_JOBS[job].tsid, the room's right door), where a route from
 * the room starts, as Glitch routed from a room's mapLocation (players/player.js 2449-2470). Returns
 * { tsid, hubId } for a built hall's room, null for any other street. PURE.
 */
export function hallRoomMapStreet(tsid) {
  const m = /^HALL(?:CLUB|LIB)_(\d{1,12})$/.exec(String(tsid || ''));
  const row = m ? HALL_STREET_JOBS[m[1]] : null;
  return row?.tsid ? { tsid: row.tsid, hubId: String(row.hubId ?? '') } : null;
}

/**
 * #584: at home (your home street or house, on no region map) the Map stands you on the street your
 * way out leads to (`door`: { tsid }), on its region. The street index gives its hub; null when it
 * has none.
 */
export function homeDoorMapSpot(door, streetIndex) {
  const tsid = String(door?.tsid || '');
  // #901: the way back into an apartment leads to its hall, a tower floor: stand on the tower's street.
  // #1109: the way back to a treehouse or a Quarter lot leads to its block: stand on the block's street.
  const parent = offMapStreet(tsid);
  if (parent) return parent;
  const hubId = tsid ? streetIndex?.[tsid]?.hubId : null;
  return hubId == null || hubId === '' ? null : { tsid, hubId: String(hubId) };
}

/**
 * Naraka's map is for the dead (HubMapDialog.as goToHubFromClick 475-484, Hub.HELL_TSID '40': "because
 * mart has a link to a place in hell and you must be dead to see it"). The words a living player is
 * told instead of the map, or '' when the hub's map may open.
 */
export const NARAKA_MAP_HUB = '40';
export function hubMapRefusal(hubId, { dead = false } = {}) {
  return String(hubId ?? '') === NARAKA_MAP_HUB && !dead ? 'You can only see the map of Naraka when you\'re dead.' : '';
}

/**
 * G569: the original's shared placeholder hub map (map_fake_island_45490.jpg, lost) was a vertical
 * grey gradient; these are its colours, top and bottom, as every hub that used it records them.
 */
export const PLACEHOLDER_MAP_COLOURS = Object.freeze({ top: '#8a9297', bottom: '#606669' });

/** Whether a hub's source map was the shared placeholder (hub data `bg`, G569). */
export function isPlaceholderMap(bg) {
  return /\/map_fake_island_\d+\.jpg$/.test(String(bg || ''));
}

/**
 * Build a hub map view from original GSJS hub JSON + loaded street index.
 *
 * @param {object} hubData  hub-N.json shape
 * @param {string} currentTsid
 * @param {Record<string, { label: string }>} streetIndex
 * @param {{ shrineAt?: (tsid: string) => string }} [opts] shrineAt: #475, the Giant of the shrine the
 *   street stands now (game.js streetShrineGiant: its ecology row as enterStreet reads it, a built
 *   street upgrade's own Giant included), so the icon says what the street shows; '' for none.
 */
/** MAPTHUMB: world-map thumb path -> the region painting made from it (hub-map-backgrounds.js `thumb`). */
const THUMB_PAINTINGS = new Map(Object.values(HUB_MAP_BACKGROUNDS).filter((b) => b.thumb).map((b) => [b.thumb, b]));

/**
 * MAPTHUMB (Austin 2026-12-06: "The small thumbnail map here is blurry"): the picture a hub's corner
 * thumb draws (pure). The 150 x 91 world-map thumb was blown up to about 280 x 170 CSS px on a 2x
 * screen; the region's painting (tools/map-backgrounds/build.mjs) was made from that thumb and frames
 * the same view, so the corner draws it, picked like the map's own painting: the 760 x 460 file at
 * 1x, the 1520 x 920 one on a Retina screen. A thumb with no painting keeps itself.
 */
export function mapThumbArt(thumbLocal, dpr = Number(globalThis.devicePixelRatio) || 1) {
  const art = THUMB_PAINTINGS.get(String(thumbLocal || ''));
  if (!art) return String(thumbLocal || '');
  return dpr > 1 ? art.x2 : art.x1;
}

export function buildHubMapView(hubData, currentTsid, streetIndex = {}, { shrineAt = null } = {}) {
  const available = Object.keys(streetIndex || {});
  const mapW = hubData.mapW || 760;
  const mapH = hubData.mapH || 460;
  const curSeg = findCurrentStreet(currentTsid, hubData.streets || []);
  const currentResolved =
    resolveLoadedTsid(currentTsid, available) || currentTsid;

  const streets = (hubData.streets || []).map((s) => {
    const mid = segmentMid(s);
    const loadedTsid = resolveLoadedTsid(s.tsid, available);
    const isCurrent =
      !!curSeg &&
      (s.tsid === curSeg.tsid ||
        (loadedTsid && loadedTsid === currentResolved));
    return {
      tsid: s.tsid,
      name: s.name || s.tsid,
      x1: s.x1,
      y1: s.y1,
      x2: s.x2,
      y2: s.y2,
      mx: mid.x,
      my: mid.y,
      loadedTsid,
      loaded: !!loadedTsid,
      current: isCurrent,
      travelable: !!loadedTsid && !isCurrent,
      label: loadedTsid
        ? streetIndex[loadedTsid]?.label || s.name || s.tsid
        : s.name || s.tsid,
      // The map's street icons (MapHub.as drawStreet; tools/build-map-icons.mjs).
      store: s.store || '',
      shrine: (shrineAt ? shrineAt(loadedTsid || s.tsid) : s.shrine) || '',
      hasSubway: !!s.has_subway,
      dino: isDinoDoorStreet(loadedTsid || s.tsid),
      // Left off the map unless you stand on it (MapHub.as drawStreet 638-640): the Start
      // streets, apartment towers and basements, machine rooms (tools/build-map-hidden.mjs).
      hidden: !!s.invisible_to_outsiders && !isCurrent,
      // Left off for everyone else, even while you stand on it: the street counts (exploration.js hubStreetTotal).
      invisible: !!s.invisible_to_outsiders,
    };
  });

  const hubs = (hubData.hubs || []).map((h) => ({
    tsid: h.tsid || '',
    hubId: String(h.hub_id || h.hubId || ''),
    hubName: h.hubName || h.label || 'Hub',
    label: h.label || (h.hubName ? `To: ${h.hubName}` : 'GO'),
    // MAPFRAME (Austin 2026-11-04): the frame is the painting itself, so a GO button at the very edge
    // (28 of 193 reached past it) steps in until its ring is whole, a few map units at most.
    x: clampGo(h.x, mapW),
    y: clampGo(h.y, mapH),
    arrow: h.arrow,
    // G471: the GO button wears the colour of the region it leads to (goColour).
    color: goColour(h),
    // I292 (ours): on the Dino doors' map, the street outside the door this GO stands for.
    door: String(hubData.hubId) === DINO_DOOR_HUB && isDinoDoorStreet(h.tsid) ? streetIndex?.[resolveLoadedTsid(h.tsid, available)]?.label || '' : '',
    travelable: false,
  }));

  const nodes = streets
    .filter((s) => s.loaded && !s.hidden)
    .map((s) => ({
      tsid: s.loadedTsid,
      label: s.label,
      current: s.current,
      travelable: s.travelable,
      x: s.mx / mapW,
      y: s.my / mapH,
      mapX: s.mx,
      mapY: s.my,
      segmentTsid: s.tsid,
    }));

  const edges = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    edges.push([nodes[i].tsid, nodes[i + 1].tsid]);
  }

  const bgLocal = hubData.bgLocal || '';
  const fgLocal = hubData.fgLocal || '';
  const thumbLocal = hubData.thumbLocal || '';
  // The region's painting, upscaled from its world-map thumbnail (G471,
  // tools/map-backgrounds/build.mjs): x1 for the 760 x 460 frame, x2 for Retina. A recovered
  // full painting (bgLocal) wins; a hub with neither keeps the drawn terrain.
  const soft = bgLocal ? null : HUB_MAP_BACKGROUNDS[String(hubData.hubId || '')] || null;
  const dpr = Number(globalThis.devicePixelRatio) || 1;
  const bgSoft = soft ? (dpr > 1 ? soft.x2 : soft.x1) : '';
  // MAPSIZE: the Retina file too, which a 1x screen takes once the Map draws past 760 x 460 (game.js fitMapCanvas).
  const bgSoftHi = soft ? soft.x2 : '';
  // MAPTHUMB (Austin 2026-12-06): a hub that shows the thumb in its corner draws the painting made from it.
  const thumbArt = thumbLocal ? mapThumbArt(thumbLocal, dpr) : '';
  // G522: the region's painting was repainted for the remake from its thumbnail (tools/provenance/repainted-maps.json).
  const bgRepainted = Boolean(soft?.repainted);
  // G569: 40 hubs (Underground Puzzles, Abbasid, Old Groddle Forest, the POLs, Party Locations,
  // Homes, NewXP...) shared one placeholder map, map_fake_island_45490.jpg, never archived; only its
  // grey survives (their hub data's top_color / btm_color). Until we paint one, it draws that grey.
  const bgPlaceholder = !bgLocal && !soft && isPlaceholderMap(hubData.bg);

  return {
    hubId: String(hubData.hubId || ''),
    hubName: hubData.hubName || 'Hub',
    mapW,
    mapH,
    bg: hubData.bg || '',
    fg: hubData.fg || '',
    bgLocal,
    fgLocal,
    thumbLocal,
    thumbArt,
    bgSoft,
    bgSoftHi,
    bgRepainted,
    bgPlaceholder,
    color: hubColour(hubData.color, '#5f721d'),
    currentTsid: currentResolved,
    streets,
    hubs,
    nodes,
    edges,
  };
}

/** The client's GO colour when the hub's map data has none (MapHubButton.as 47). */
export const GO_FALLBACK_COLOUR = '#cc0000';

/**
 * A GO button's colour (G471): its own when the exit names one, else the target region's map colour,
 * as GSJS fills it (locations/location.js get_map 2996) and the client draws it (MapHubButton.as 45-53:
 * a missing "#" put back; the ring filled with it 145-150, "To: <region>" written in it 81).
 */
export function goColour(exit, colours = HUB_COLOURS) {
  return hubColour(exit?.color) || hubColour(colours[String(exit?.hub_id ?? exit?.hubId ?? '')]) || GO_FALLBACK_COLOUR;
}

/**
 * Legacy-compatible graph builder.
 * @param {string} currentTsid
 * @param {Record<string, { label: string }>} streetIndex
 * @param {{ hubData?: object, edges?: [string, string][] }} [opts]
 */
export function buildMapGraph(currentTsid, streetIndex, opts = {}) {
  if (opts.hubData) {
    return buildHubMapView(opts.hubData, currentTsid, streetIndex);
  }
  const dests = listMapDestinations(currentTsid, streetIndex);
  const nodes = dests.map((d, i) => {
    const t = dests.length === 1 ? 0.5 : i / (dests.length - 1);
    return {
      tsid: d.tsid,
      label: d.label,
      current: d.current,
      travelable: d.travelable,
      x: 0.18 + t * 0.64,
      y: 0.35 + Math.sin(t * Math.PI) * 0.22 + (i % 2) * 0.08,
    };
  });
  let edges = opts.edges;
  if (!edges) {
    edges = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      edges.push([nodes[i].tsid, nodes[i + 1].tsid]);
    }
  }
  return {
    hubName: 'Groddle Forest',
    currentTsid: nodes.find((n) => n.current)?.tsid || currentTsid,
    nodes,
    edges,
    streets: [],
    hubs: [],
    mapW: 760,
    mapH: 460,
  };
}

/**
 * @param {string} fromTsid
 * @param {string} toTsid
 * @param {Record<string, { label: string }>} streetIndex
 */
export function mapClickTravel(fromTsid, toTsid, streetIndex) {
  return planTravel(fromTsid, toTsid, streetIndex);
}

/**
 * @param {string} s
 */
export function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** The corners of rect (lx, ly, w, h) in a frame turned by rot degrees about (cx, cy), on the map. */
export function rotatedQuad(cx, cy, rot, lx, ly, w, h) {
  const r = (rot * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [[lx, ly], [lx + w, ly], [lx + w, ly + h], [lx, ly + h]].map(([px, py]) => [cx + px * c - py * s, cy + px * s + py * c]);
}

/** A box's corners. */
export function boxQuad(b) {
  return [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
}

/** The box around some corners. */
export function quadBox(q) {
  const xs = q.map((p) => p[0]);
  const ys = q.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** Do two convex quads overlap (separating axes)? Touching edges do not count. */
export function quadsOverlap(a, b) {
  for (const q of [a, b]) {
    for (let i = 0; i < q.length; i++) {
      const [x1, y1] = q[i];
      const [x2, y2] = q[(i + 1) % q.length];
      const nx = y1 - y2;
      const ny = x2 - x1;
      let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
      for (const [x, y] of a) { const d = x * nx + y * ny; aMin = Math.min(aMin, d); aMax = Math.max(aMax, d); }
      for (const [x, y] of b) { const d = x * nx + y * ny; bMin = Math.min(bMin, d); bMax = Math.max(bMax, d); }
      if (aMax <= bMin + 1e-9 || bMax <= aMin + 1e-9) return false;
    }
  }
  return true;
}

/**
 * I352 (ours): the six streets whose Dino door leads into Moshi Moshi Oshilatis, one to a region: Buna Belt
 * (Tamila), Hazy Gate 3 (Xalanga), Tambra Tiss (Kalavana), Teobocci Shasha (Sura), Indulcet Fames (Balzare)
 * and Cinnabar Chibe (Kloro). MapHub.as drew vendors, shrines and subway stations only; Places under the map
 * lists the same six (assets/content/map-places.json). A street's G and L names are one street.
 */
export const DINO_DOOR_STREETS = Object.freeze(['GIF153KDV872SE5', 'GIFF8A7EAO72NPH', 'GA9T7IFRDIA2N0K', 'GA5AAB0VNKR2VRN', 'GA5GNCQ4T3137M7', 'GIFR1RLV0G43647']);
/** Where they lead: Moshi Moshi Oshilatis' hub. */
export const DINO_DOOR_HUB = '142';
export const isDinoDoorStreet = (tsid) => DINO_DOOR_STREETS.some((t) => t.slice(1) === String(tsid || '').slice(1));

/** The corners of a street label: text centred on (x, y), its baseline at y, turned by rot. */
export function labelQuad(x, y, w, h, rot) {
  return rotatedQuad(x, y, rot, -w / 2, -h * 0.8, w, h);
}

/** G935: how many degrees from 90 a street may lean and still count as vertical (HubMapDialog.as 66 STREET_ROTATION_BUFFER). */
export const STREET_ROTATION_BUFFER = 5;

/**
 * PURE (G935, #467): where the You star stands on the street you are on, in map units. Glitch moved it
 * along the street's line by your share of the street every frame while the map was open
 * (HubMapDialog.as onEnterFrame 594-596, placeYouMarker 614-633): the street's left end at the line's
 * first point (x1, y1), its right end at the second; a street drawn about upright (90 degrees, within
 * STREET_ROTATION_BUFFER) whose level is taller than wide goes by height instead, its bottom at the
 * second point. `xShare` and `yShare` are 0 to 1 (left to right, top to bottom); `tall` is the level
 * taller than wide. The star stays centred on the line, as the remake drew it at the midpoint.
 */
export function youOnStreet(s, { xShare = 0.5, yShare = 1, tall = false } = {}) {
  const x1 = Number(s?.x1);
  const y1 = Number(s?.y1);
  const dx = Number(s?.x2) - x1;
  const dy = Number(s?.y2) - y1;
  if (![x1, y1, dx, dy].every(Number.isFinite)) return null;
  const rot = (Math.atan2(dy, dx) * 180) / Math.PI;
  const upright = rot >= 90 - STREET_ROTATION_BUFFER && rot <= 90 + STREET_ROTATION_BUFFER && tall;
  const share = Number(upright ? yShare : xShare);
  const t = Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0.5;
  return { x: x1 + dx * t, y: y1 + dy * t };
}

/** The You star's points about (cx, cy) (renderHubMapSvg; game.js moves it with youOnStreet). */
export function hubYouPoints(cx, cy) {
  return (
    `${cx},${cy - 14} ${cx + 4},${cy - 4} ${cx + 14},${cy - 4} ${cx + 6},${cy + 2} ` +
    `${cx + 9},${cy + 12} ${cx},${cy + 6} ${cx - 9},${cy + 12} ${cx - 6},${cy + 2} ` +
    `${cx - 14},${cy - 4} ${cx - 4},${cy - 4}`
  );
}

/** The you-are-here star's box (renderHubMapSvg draws it about the street's midpoint). */
export function youBox(mx, my) {
  return { x0: mx - 14, y0: my - 14, x1: mx + 14, y1: my + 12 };
}

/**
 * How opaque the vendor and shrine icons' ink is. Tiny Speck drew them black at 40% (the
 * client's soft thumbnails), which reads pale on the remake's large, detailed paintings (G584).
 */
export const MAP_ICON_INK = 0.9;

/**
 * The street icons (MapHub.as drawStreet), drawn as vectors so they stay sharp at any map scale
 * (G584: the 14 px and 24 px bitmaps blurred on large and hi-DPI screens). Each is drawn from
 * Tiny Speck's CC0 map icons (glitch-client TSEngineAssets graphics/map_icon_shop, _shrine and
 * _subway.png, also in tools/classic-art/manifest.json), traced at 16x in the bitmaps' own pixel
 * grid, keeping their shapes, colours and sizes: the vendor's coin sign (a C crossed by two
 * strokes), the shrine with its light band, and the subway's round blue and red badge with a
 * train and its rails in a cream rim. Each draws in a <symbol> of the bitmap's size (w x h, which
 * the placement below uses); the clear rect holds the box for the focus ring's scale origin.
 */
export const MAP_ICON_ART = Object.freeze({
  store: Object.freeze({
    id: 'mapIconStore',
    w: 14,
    h: 14,
    body:
      `<g fill="#000" stroke="#000" opacity="${MAP_ICON_INK}">` +
      '<path stroke="none" d="M10.2 1.9L5.2 1.45C2.9 1.45 1.45 3.3 1.45 5.6V8.3C1.45 10.8 3.1 12.25 5.6 12.25H8.4' +
      'C9.6 12.2 10.5 11.6 10.9 10.6L10.4 9.1C9.8 9.7 9.1 10.1 8 10.1H5.9C4.6 10.1 3.75 9.3 3.75 8V5.9' +
      'C3.75 4.3 4.6 3.3 6 3.3H8C9.1 3.3 9.8 3.8 10.4 4.4Z"/>' +
      '<path fill="none" stroke-width="1.05" stroke-linecap="round" d="M10.5 0.4L1.8 11.9M12.6 1.4L3.6 13.4"/>' +
      '</g>',
  }),
  shrine: Object.freeze({
    id: 'mapIconShrine',
    w: 14,
    h: 14,
    body:
      '<linearGradient id="mapIconShrineBand" x1="0" y1="3" x2="0" y2="7.1" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#5a5a5a"/><stop offset="1" stop-color="#f4f4f4"/></linearGradient>' +
      `<g opacity="${MAP_ICON_INK}">` +
      '<path fill="#000" d="M7 1.05C9.6 1.05 11.4 1.45 12.25 2.15C12.85 2.7 12.95 3.4 12.95 4C12.95 4.7 12.8 5.4 12.2 6.05' +
      'C11.9 6.4 11.8 6.8 11.8 7.3V11.4C11.8 12.4 10.4 13 7 13C3.6 13 2.2 12.4 2.2 11.4V7.3C2.2 6.8 2.1 6.4 1.8 6.05' +
      'C1.2 5.4 1.05 4.7 1.05 4C1.05 3.4 1.15 2.7 1.75 2.15C2.6 1.45 4.4 1.05 7 1.05Z"/>' +
      '<path fill="url(#mapIconShrineBand)" d="M3.4 4Q7 2 10.6 4V6.2Q7 7.7 3.4 6.2Z"/>' +
      '</g>',
  }),
  subway: Object.freeze({
    id: 'mapIconSubway',
    w: 24,
    h: 23,
    body:
      '<radialGradient id="mapIconSubwayRim" cx="11.55" cy="11.6" r="11.4" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0.72" stop-color="#fdf8e3" stop-opacity="0.6"/><stop offset="0.86" stop-color="#fdf8e3" stop-opacity="0.32"/>' +
      '<stop offset="0.95" stop-color="#fdf8e3" stop-opacity="0.13"/><stop offset="1" stop-color="#fdf8e3" stop-opacity="0"/></radialGradient>' +
      '<clipPath id="mapIconSubwayDisc"><circle cx="11.55" cy="11.6" r="8.75"/></clipPath>' +
      '<circle cx="11.55" cy="11.6" r="11.4" fill="url(#mapIconSubwayRim)"/>' +
      '<g clip-path="url(#mapIconSubwayDisc)">' +
      '<rect width="12" height="23" fill="#4a7dce"/><rect x="12" width="12" height="23" fill="#bc603a"/>' +
      '<path d="M7.4 5.2Q7.6 3.9 9 3.9H14.4Q15.8 3.9 15.9 5.2Z" opacity="0.2"/>' +
      '<path d="M7.3 14V6.3Q7.3 5 8.6 5H14.6Q15.9 5 15.9 6.3V14Z" fill="#fdf8e3" opacity="0.5"/>' +
      '<g fill="#fdf8e3"><rect x="8" y="9.3" width="7.9" height="4.7"/>' +
      '<path d="M8.1 6.1h0.9v3.3h-0.9zM11.05 6.1h0.9v3.3h-0.9zM14.25 6.1h1.65v3.3h-1.65z" opacity="0.5"/>' +
      '<rect x="8" y="15" width="7" height="1" opacity="0.85"/><rect x="7" y="16" width="9" height="1" opacity="0.7"/>' +
      '<rect x="6.5" y="17" width="10" height="0.8" opacity="0.12"/></g>' +
      '<rect x="9" y="6.7" width="2.05" height="2.7" rx="0.3" fill="#3561c4"/>' +
      '<rect x="11.95" y="6.7" width="2.3" height="2.7" rx="0.3" fill="#a9421c"/>' +
      '<circle cx="9.5" cy="11.5" r="0.6" fill="#4a6fae"/><ellipse cx="13.9" cy="11.5" rx="0.8" ry="0.6" fill="#ad7a62"/>' +
      '</g>',
  }),
  // I352 (ours): the Dino door's own picture (the minimap's, tools/build-minimap-door-icons.py) on a white disc.
  dino: Object.freeze({
    id: 'mapIconDino',
    w: 26,
    h: 26,
    body: '<circle cx="13" cy="13" r="12.2" fill="#fffdf4" stroke="#3b5a63" stroke-width="1.2"/>',
    image: Object.freeze({ href: 'assets/ui/minimap/door_look_dino_hd.webp', x: 2.6, y: 2.6, w: 20.8, h: 20.8 }),
  }),
});

/** The <symbol> for one kind of street icon (renderHubMapSvg writes one per kind its map shows). */
export function mapIconSymbol(kind) {
  const art = MAP_ICON_ART[kind];
  const pic = art.image;
  return (
    `<symbol id="${art.id}" viewBox="0 0 ${art.w} ${art.h}" overflow="visible">` +
    `<rect width="${art.w}" height="${art.h}" fill="none"/>${art.body}` +
    `${pic ? `<image href="${escapeXml(keyedArt(pic.href))}" x="${pic.x}" y="${pic.y}" width="${pic.w}" height="${pic.h}"/>` : ''}</symbol>`
  );
}

/** MapHub.as nudges two subway icons along their street (TSIDs it hardcodes, "jed tower" and "groddle junction"). */
export const SUBWAY_ICON_NUDGE = Object.freeze({ LIF10HE4JTU1S7P: 20, LLI3272LOTD1B1F: 40 });

/** StringUtil.capitalizeFirstLetter. */
const capitalizeFirst = (s) => {
  const str = String(s || '');
  return str.charAt(0).toUpperCase() + str.slice(1);
};

/**
 * An icon's tooltip, as the client's tipsH: "<Store> Vendor", "Shrine to <Giant>" and
 * "Subway Station". A shrine named `ti` reads Tii (Street.as updateFromAnonymous).
 * @param {'store'|'shrine'|'subway'|'dino'} kind
 * @param {string} [value] the store name or the Giant's id
 */
export function mapIconTip(kind, value = '') {
  // I655: a fox preserve's Ranger goes by its own name, not "Fox Ranger Vendor" (tools/build-map-icons.mjs).
  if (kind === 'store' && value === 'Fox Ranger') return value;
  if (kind === 'store') return `${capitalizeFirst(value)} Vendor`;
  if (kind === 'shrine') return `Shrine to ${capitalizeFirst(value === 'ti' ? 'tii' : value)}`;
  if (kind === 'dino') return 'Dino door to Moshi Moshi Oshilatis';
  return 'Subway Station';
}

/** Distance from point (px, py) to segment (x1, y1)-(x2, y2). */
function distPtSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-9) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Fast AABB overlap check (matches quadsOverlap touching-edge rule). */
function boxesOverlap(a, b) {
  return !(a.x1 <= b.x0 + 1e-9 || b.x1 <= a.x0 + 1e-9 || a.y1 <= b.y0 + 1e-9 || b.y1 <= a.y0 + 1e-9);
}

/** Symmetric candidate rows (interleaving both sides of a street before drifting far). */
const ITEM_ICON_ROWS = [
  { ly: 10, cost: 0 },
  { ly: -24, cost: 18 },
  { ly: 14, cost: 60 },
  { ly: -28, cost: 72 },
  { ly: 18, cost: 130 },
  { ly: -32, cost: 142 },
  { ly: 22, cost: 210 },
  { ly: -36, cost: 222 },
  { ly: 26, cost: 300 },
  { ly: -40, cost: 312 },
];
const SUBWAY_ICON_ROWS = [
  { ly: -30, cost: 0 },
  { ly: 28, cost: 18 },
  { ly: -34, cost: 40 },
  { ly: 32, cost: 55 },
  { ly: -38, cost: 80 },
  { ly: 36, cost: 95 },
  { ly: -44, cost: 140 },
  { ly: 42, cost: 155 },
  { ly: -50, cost: 200 },
  { ly: 48, cost: 215 },
];

/**
 * Where each street's icons sit (MapHub.as drawStreet): each in the street's own frame, at the
 * midpoint and turned with the line. The vendor sits just below the line to the right of the
 * midpoint, the shrine below it to the left, the subway station above the line, centred.
 *
 * The remake writes each street's name beside its line (layoutStreetLabels), where the client
 * wrote it on the line, so an icon scores candidate spots along both sides of its street to avoid
 * labels, the you-are-here star, GO buttons and their "To:" signs, other streets' strokes,
 * visual attachment to closer neighboring streets, and other icons. When a street has both a
 * vendor and a shrine, they move as a cohesive pair whenever a clear spot exists (#1437).
 * @param {ReturnType<typeof buildHubMapView>['streets']} streets
 * @param {{ labels?: ReturnType<typeof layoutStreetLabels>, hubs?: { x:number, y:number, label?:string }[], mapW?: number, mapH?: number, youAt?: { x:number, y:number } | null }} [around]
 * @returns {{ kind:string, tsid:string, streetName:string, tip:string, symbol:string,
 *   w:number, h:number, mx:number, my:number, rot:number, lx:number, ly:number, moved:boolean,
 *   crowded:boolean, quad:number[][], box:{ x0:number, y0:number, x1:number, y1:number } }[]}
 */
export function layoutStreetIcons(streets, { labels = [], hubs = [], mapW = 760, mapH = 460, youAt = null } = {}) {
  const out = [];
  const shown = (streets || []).filter((s) => !s.hidden);
  const segMeta = shown.map((s) => ({
    s,
    len: Math.hypot(s.x2 - s.x1, s.y2 - s.y1),
    minX: Math.min(s.x1, s.x2),
    maxX: Math.max(s.x1, s.x2),
    minY: Math.min(s.y1, s.y2),
    maxY: Math.max(s.y1, s.y2),
  }));

  /** @type {{ quad: number[][], box: { x0:number, y0:number, x1:number, y1:number } }[]} */
  const hardTaken = [];
  const pushHard = (quad) => hardTaken.push({ quad, box: quadBox(quad) });
  for (const l of labels || []) {
    pushHard(rotatedQuad(l.x, l.y, l.rot, -l.w / 2 - 1.5, -l.h * 0.8 - 1, l.w + 3, l.h + 2));
  }
  for (const h of hubs || []) {
    pushHard(boxQuad({ x0: h.x - 23, y0: h.y - 23, x1: h.x + 23, y1: h.y + 23 }));
    if (h.label) {
      const half = goSignHalf(h);
      const sx = goSignX(h, mapW);
      const ly = goLabelY(h, mapH);
      pushHard(boxQuad({ x0: sx - half - 1, y0: ly - 10, x1: sx + half + 1, y1: ly + 4 }));
    }
  }
  const you = shown.find((s) => s.current);
  if (you) {
    const at = youAt && Number.isFinite(youAt.x) && Number.isFinite(youAt.y) ? youAt : null;
    pushHard(boxQuad(youBox(at ? at.x : you.mx, at ? at.y : you.my)));
  }

  /** @type {{ cx: number, cy: number, s: object }[]} */
  const placedCenters = [];

  const rotQuadCS = (mx, my, c, sn, lx, ly, w, h) => {
    const x1 = lx + w;
    const y1 = ly + h;
    return [
      [mx + lx * c - ly * sn, my + lx * sn + ly * c],
      [mx + x1 * c - ly * sn, my + x1 * sn + ly * c],
      [mx + x1 * c - y1 * sn, my + x1 * sn + y1 * c],
      [mx + lx * c - y1 * sn, my + lx * sn + y1 * c],
    ];
  };

  const evalOne = (s, c, sn, half, lx, ly, w, h) => {
    const quad = rotQuadCS(s.mx, s.my, c, sn, lx, ly, w, h);
    const box = quadBox(quad);
    let hh = 0;
    for (let i = 0; i < hardTaken.length; i++) {
      const o = hardTaken[i];
      if (boxesOverlap(box, o.box) && quadsOverlap(quad, o.quad)) hh += 1;
    }
    let score = hh * 10000;
    if (box.x0 < 2 || box.y0 < 2 || box.x1 > mapW - 2 || box.y1 > mapH - 2) score += 5000;

    const padQuad = rotQuadCS(s.mx, s.my, c, sn, lx - 3.5, ly - 3.5, w + 7, h + 7);
    const padBox = quadBox(padQuad);
    const cx = (quad[0][0] + quad[2][0]) / 2;
    const cy = (quad[0][1] + quad[2][1]) / 2;
    const dOwn = distPtSeg(cx, cy, s.x1, s.y1, s.x2, s.y2);
    let minOther = Infinity;
    for (let i = 0; i < segMeta.length; i++) {
      const m = segMeta[i];
      const o = m.s;
      if (o === s) continue;
      if (!(padBox.x1 < m.minX || padBox.x0 > m.maxX || padBox.y1 < m.minY || padBox.y0 > m.maxY)) {
        if (segmentHitsQuad(o.x1, o.y1, o.x2, o.y2, padQuad)) score += 2000;
      }
      const bound = minOther < dOwn ? minOther : dOwn;
      const dxA = cx < m.minX ? m.minX - cx : cx > m.maxX ? cx - m.maxX : 0;
      const dyA = cy < m.minY ? m.minY - cy : cy > m.maxY ? cy - m.maxY : 0;
      if (dxA < bound && dyA < bound) {
        const d = distPtSeg(cx, cy, o.x1, o.y1, o.x2, o.y2);
        if (d < minOther) minOther = d;
      }
    }
    if (minOther < dOwn) score += 900 + (dOwn - minOther) * 40;

    const overshoot = Math.abs(lx + w / 2) - half;
    if (overshoot > 0) score += 250 + overshoot * 20;

    for (let i = 0; i < placedCenters.length; i++) {
      const p = placedCenters[i];
      if (p.s === s) continue;
      const dd = Math.hypot(cx - p.cx, cy - p.cy);
      if (dd < 18) score += (18 - dd) * 25;
    }
    return { lx, ly, quad, box, cx, cy, hh, score };
  };

  const commit = (s, rot, kind, value, lx0, ly0, ev) => {
    const art = MAP_ICON_ART[kind];
    pushHard(ev.quad);
    placedCenters.push({ cx: ev.cx, cy: ev.cy, s });
    out.push({
      kind,
      tsid: s.loadedTsid || s.tsid,
      streetName: s.label || s.name || s.tsid,
      tip: mapIconTip(kind, value),
      symbol: art.id,
      w: art.w,
      h: art.h,
      mx: s.mx,
      my: s.my,
      rot,
      lx: ev.lx,
      ly: ev.ly,
      moved: ev.lx !== lx0 || ev.ly !== ly0,
      crowded: ev.hh > 0,
      quad: ev.quad,
      box: ev.box,
    });
  };

  const placeSingle = (s, rot, c, sn, half, kind, value, lx0, rows, along, reach = 14, partner = null) => {
    const { w, h } = MAP_ICON_ART[kind];
    const limit = Math.max(half + reach, w);
    let best = null;
    for (const row of rows) {
      for (let r = 0; r <= 24; r++) {
        for (const dir of r ? [along, -along] : [0]) {
          const lx = lx0 + dir * r * 4;
          if (Math.abs(lx + w / 2) > limit) continue;
          const ev = evalOne(s, c, sn, half, lx, row.ly, w, h);
          let total = ev.score + row.cost + Math.abs(lx - lx0) * 0.45;
          if (partner) {
            const pDist = Math.hypot(ev.cx - partner.cx, ev.cy - partner.cy);
            total += pDist * 2.5 + (Math.sign(row.ly) !== Math.sign(partner.ly) ? 100 : 0);
          }
          if (!best || total < best.total) best = { ev, total };
          if (total === 0) break;
        }
        if (best && best.total === 0) break;
      }
      if (best && best.total === 0) break;
    }
    const chosen = best ? best.ev : evalOne(s, c, sn, half, lx0, rows[0].ly, w, h);
    commit(s, rot, kind, value, lx0, rows[0].ly, chosen);
    return chosen;
  };

  // Subway stations first (the fewest, and the most use when looking for one), then the rest
  // sorted shortest-first so tight streets claim clean spots before long neighbors crowd them.
  const restOrder = [...segMeta].sort((a, b) => a.len - b.len);
  for (const pass of ['subway', 'rest']) {
    const list = pass === 'subway' ? segMeta : restOrder;
    for (const { s, len } of list) {
      const rad = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const rot = (rad * 180) / Math.PI;
      const c = Math.cos(rad);
      const sn = Math.sin(rad);
      const half = len / 2;
      const stArt = MAP_ICON_ART.store;
      const shArt = MAP_ICON_ART.shrine;
      const subArt = MAP_ICON_ART.subway;

      if (pass === 'subway' && s.hasSubway) {
        const lx0 = Math.trunc(-subArt.w / 2) + (SUBWAY_ICON_NUDGE[s.tsid] || 0);
        placeSingle(s, rot, c, sn, half, 'subway', '', lx0, SUBWAY_ICON_ROWS, 1, 24);
      } else if (pass === 'rest') {
        const stLx0 = 2;
        const shLx0 = -2 - shArt.w;
        if (s.store && s.shrine) {
          const limit = Math.max(half + 14, Math.max(stArt.w, shArt.w));
          let bestPair = null;
          for (const row of ITEM_ICON_ROWS) {
            for (let r = 0; r <= 24; r++) {
              for (const dir of r ? [1, -1] : [0]) {
                const offset = dir * r * 4;
                const stLx = stLx0 + offset;
                const shLx = shLx0 + offset;
                if (Math.abs(stLx + stArt.w / 2) > limit && Math.abs(shLx + shArt.w / 2) > limit) continue;
                const evSt = evalOne(s, c, sn, half, stLx, row.ly, stArt.w, stArt.h);
                const evSh = evalOne(s, c, sn, half, shLx, row.ly, shArt.w, shArt.h);
                const hh = evSt.hh + evSh.hh;
                const total = evSt.score + evSh.score + row.cost * 2 + Math.abs(offset) * 0.9;
                if (!bestPair || total < bestPair.total) bestPair = { evSt, evSh, hh, total };
                if (total === 0) break;
              }
              if (bestPair && bestPair.total === 0) break;
            }
            if (bestPair && bestPair.total === 0) break;
          }
          if (bestPair && bestPair.hh === 0) {
            commit(s, rot, 'store', s.store, stLx0, ITEM_ICON_ROWS[0].ly, bestPair.evSt);
            commit(s, rot, 'shrine', s.shrine, shLx0, ITEM_ICON_ROWS[0].ly, bestPair.evSh);
          } else {
            const stEv = placeSingle(s, rot, c, sn, half, 'store', s.store, stLx0, ITEM_ICON_ROWS, 1, 14);
            placeSingle(s, rot, c, sn, half, 'shrine', s.shrine, shLx0, ITEM_ICON_ROWS, -1, 14, stEv);
          }
        } else if (s.store) {
          placeSingle(s, rot, c, sn, half, 'store', s.store, stLx0, ITEM_ICON_ROWS, 1, 14);
        } else if (s.shrine) {
          placeSingle(s, rot, c, sn, half, 'shrine', s.shrine, shLx0, ITEM_ICON_ROWS, -1, 14);
        }
      }
    }
  }
  // I352: the Dino door last, so every icon the client drew keeps its place; it takes the subway's rows.
  for (const { s, len } of segMeta) {
    if (!s.dino) continue;
    const rad = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    const w = MAP_ICON_ART.dino.w;
    placeSingle(s, (rad * 180) / Math.PI, Math.cos(rad), Math.sin(rad), len / 2, 'dino', '', -w / 2, SUBWAY_ICON_ROWS, 1, 24);
  }
  return out;
}

/** Does segment (x1, y1)-(x2, y2) touch a convex quad? */
export function segmentHitsQuad(x1, y1, x2, y2, q) {
  const inside = (px, py) => {
    let sign = 0;
    for (let i = 0; i < q.length; i++) {
      const [ax, ay] = q[i];
      const [bx, by] = q[(i + 1) % q.length];
      const c = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      if (c !== 0) {
        if (sign && Math.sign(c) !== sign) return false;
        sign = Math.sign(c);
      }
    }
    return true;
  };
  if (inside(x1, y1) || inside(x2, y2)) return true;
  const cross = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  for (let i = 0; i < q.length; i++) {
    const [ax, ay] = q[i];
    const [bx, by] = q[(i + 1) % q.length];
    const d1 = cross(x1, y1, x2, y2, ax, ay);
    const d2 = cross(x1, y1, x2, y2, bx, by);
    const d3 = cross(ax, ay, bx, by, x1, y1);
    const d4 = cross(ax, ay, bx, by, x2, y2);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  }
  return false;
}

/** A GO button's sign: under the button, or over it where the map ends below (player report 2026-11-01). */
export function goLabelY(h, mapH = 460) {
  return h.y + 34 <= mapH - 5 ? h.y + 34 : h.y - 30;
}

/** How far a GO button's ring (and its stroke) reaches from its middle, in map units. */
const GO_REACH = 26;
/** A GO button's middle kept far enough in for its ring to draw whole inside the painting (MAPFRAME). */
function clampGo(v, size) {
  const n = Number(v) || 0;
  return size > 2 * GO_REACH ? Math.min(Math.max(n, GO_REACH), size - GO_REACH) : n;
}

/** Half a GO button's sign, in map units. */
const goSignHalf = (h) => String(h.label || '').length * 2.9 + 4;

/**
 * A GO button's sign is centred under it, slid along (never off the button) where it would run past
 * the painting's side (MAPFRAME: "To: Groddle Meadow" by Groddle Forest's left edge).
 */
export function goSignX(h, mapW = 760) {
  const half = goSignHalf(h);
  return Math.min(Math.max(h.x, half + 2), mapW - half - 2);
}

/** I292: a GO button's door street, over the button (over its sign too, where the sign is up there); half its width. */
const goDoorY = (h, mapH) => Math.min(h.y, goLabelY(h, mapH) + 18) - 30;
const goDoorHalf = (h) => String(h.door || '').length * 3.3 + 2;
const goDoorX = (h, mapW = 760) => Math.min(Math.max(h.x, goDoorHalf(h) + 2), mapW - goDoorHalf(h) - 2);

/** The room a GO button and its sign take, as a box. */
function goBox(h, mapH, mapW = 760) {
  const half = goSignHalf(h);
  const sx = goSignX(h, mapW);
  const ly = goLabelY(h, mapH);
  const box = { x0: Math.min(h.x - 24, sx - half), y0: Math.min(h.y - 24, ly - 9), x1: Math.max(h.x + 24, sx + half), y1: Math.max(h.y + 24, ly + 3) };
  if (!h.door) return box;
  const dx = goDoorX(h, mapW);
  const dh = goDoorHalf(h);
  return { ...box, x0: Math.min(box.x0, dx - dh), y0: Math.min(box.y0, goDoorY(h, mapH) - 12), x1: Math.max(box.x1, dx + dh) };
}

/**
 * Place street name labels beside their lines (player report 2026-11-01: names covered each other
 * and other streets). Each label tries spots along its own street on both sides and takes the one
 * that covers the least: another label first, then a GO button or the you-are-here star, then
 * other streets' lines, then the map's edge, then the distance from the street's middle.
 * Loaded and current streets always keep a label; a dim street's label drops where it would cover
 * another label, and at most 18 dim labels show.
 *
 * @param {Array<{ name:string, x1:number,y1:number,x2:number,y2:number,mx:number,my:number,loaded?:boolean,current?:boolean,hidden?:boolean }>} streets
 * @param {number} [mapW=760]
 * @param {number} [mapH=460]
 * @param {{ hubs?: { x:number, y:number, label?:string }[] }} [around]
 * @returns {{ name:string, x:number, y:number, rot:number, cls:string, w:number, h:number }[]}
 *   (w and h: the size the layout reckons the label takes, in map units)
 */
export function layoutStreetLabels(streets, mapW = 760, mapH = 460, { hubs = [], avoid = [] } = {}) {
  const shown = (streets || []).filter((s) => !s.hidden);
  const ordered = [...shown].sort((a, b) => {
    const rank = (s) => (s.current ? 0 : s.loaded ? 1 : 2);
    return rank(a) - rank(b);
  });
  /** @type {number[][][]} */
  const placed = [];
  const blockers = [...(hubs || []).map((h) => boxQuad(goBox(h, mapH, mapW))), ...(avoid || [])];
  const you = shown.find((s) => s.current);
  if (you) blockers.push(boxQuad(youBox(you.mx, you.my)));
  const out = [];
  let dimCount = 0;

  for (const s of ordered) {
    const strong = s.current || s.loaded;
    if (!strong && dimCount >= 18) continue;
    const angle = (Math.atan2(s.y2 - s.y1, s.x2 - s.x1) * 180) / Math.PI;
    let rot = angle;
    if (rot > 90) rot -= 180;
    if (rot < -90) rot += 180;
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const fontW = strong ? 6.2 : 5.0;
    const w = Math.max(28, String(s.name || '').length * fontW);
    const h = strong ? 13 : 11;
    const above = strong ? 11 : 8;
    const below = -(3 + h * 0.8);

    let best = null;
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9]) {
      // Beside the line on either side, then one line further out.
      for (const [side, off] of [[0, above], [1, below], [2, above + h * 0.95], [3, below - h * 0.95]]) {
        const x = s.x1 + dx * t + nx * off;
        const y = s.y1 + dy * t + ny * off;
        const quad = labelQuad(x, y, w, h, rot);
        const pad = rotatedQuad(x, y, rot, -w / 2 - 1.5, -h * 0.8 - 1.5, w + 3, h + 3);
        let score = Math.abs(t - 0.5) * 20 + side * 3 + (side >= 2 ? 12 : 0);
        // The street's own icons sit by its middle (layoutStreetIcons): the vendor and shrine below the
        // line, the subway above it, so the name keeps to the other side there.
        if (Math.abs(t - 0.5) < 0.25 && ((side % 2 === 1 && (s.store || s.shrine)) || (side % 2 === 0 && (s.hasSubway || s.dino)))) score += 40;
        for (const q of placed) if (quadsOverlap(pad, q)) score += 1000;
        for (const q of blockers) if (quadsOverlap(pad, q)) score += 300;
        for (const o of shown) if (o !== s && segmentHitsQuad(o.x1, o.y1, o.x2, o.y2, quad)) score += 40;
        const box = quadBox(quad);
        // MAPFRAME: the frame is the painting, so a name past its edge would be cut: the worst of all.
        if (box.x0 < 2 || box.y0 < 2 || box.x1 > mapW - 2 || box.y1 > mapH - 2) score += 5000;
        if (!best || score < best.score) best = { x, y, quad, score };
        if (score < 1) break;
      }
      if (best && best.score < 1) break;
    }
    if (!strong && best.score >= 1000) continue;
    if (!strong) dimCount += 1;
    // Ticket 66: a street under construction keeps its name, dimmed (MapStreet.as 125: TF_DIM_ALPHA for STREET_LOCKED).
    // #403: so does a street you have not been to (the same line: !street.visited; game.js sets `unvisited`).
    const cls = s.current ? 'map-label current' : s.loaded ? `map-label loaded${s.building ? ' building' : ''}${s.unvisited ? ' unvisited' : ''}` : 'map-label dim';
    placed.push(best.quad);
    // #571: a street's name picks the street, as its road does (game.js finds the road by data-segment).
    const seg = s.loaded && !s.hidden ? String(s.tsid || '') : '';
    out.push({ name: s.name, x: best.x, y: best.y, rot, cls, w, h, ...(seg ? { seg } : {}) });
  }
  return out;
}

/**
 * The labels and the street icons together: the icons find room around the labels; where an
 * icon finds none (a crowded corner), the labels are laid out again keeping clear of it, and
 * that layout is kept when it leaves fewer icons crowded.
 * @param {ReturnType<typeof buildHubMapView>} view
 */
export function layoutHubMapMarks(view) {
  const streets = view.streets || [];
  const w = view.mapW || 760;
  const h = view.mapH || 460;
  const hubs = view.hubs || [];
  const youAt = view.youAt || null;
  let labels = layoutStreetLabels(streets, w, h, { hubs });
  let icons = layoutStreetIcons(streets, { labels, hubs, mapW: w, mapH: h, youAt });
  const crowded = (list) => list.filter((i) => i.crowded).length;
  if (crowded(icons)) {
    const avoid = [];
    for (const ic of icons) {
      if (!ic.crowded) continue;
      avoid.push(ic.quad);
      // Also hint the crowded street's default icon pocket so labels can open room there.
      if (ic.kind === 'subway') avoid.push(rotatedQuad(ic.mx, ic.my, ic.rot, -12, -30, 24, 23));
      else avoid.push(rotatedQuad(ic.mx, ic.my, ic.rot, -16, 10, 32, 14));
    }
    const labels2 = layoutStreetLabels(streets, w, h, { hubs, avoid });
    const icons2 = layoutStreetIcons(streets, { labels: labels2, hubs, mapW: w, mapH: h, youAt });
    if (crowded(icons2) < crowded(icons)) {
      labels = labels2;
      icons = icons2;
    }
  }
  return { labels, icons };
}

/**
 * MAPLOAD: how soft a region's thumb is drawn while its painting loads, in map units (one thumb pixel
 * is about 5 of them on the 760 x 460 frame): enough to melt the pixels, not the cliffs and paths.
 */
export const MAP_THUMB_SOFT = 4;

/** An art URL with its content key (js/data-urls.js groddleDataUrl); as it is in Node and on a page without the map. */
const keyedArt = (url) => (typeof globalThis.groddleDataUrl === 'function' ? globalThis.groddleDataUrl(url) : url);

/**
 * Build SVG markup for a hub map view (pure string).
 * Uses local bg/fg art when present.
 * @param {ReturnType<typeof buildHubMapView>} view
 */
/**
 * The map's viewBox [x, y, w, h]: the painted map, grown just enough to take in every GO button and
 * its sign, and any other box in `extra` ({ x0, y0, x1, y1 }: a street name or line at the edge,
 * ticket 21).
 */
export function hubMapFrame(hubs, mapW = 760, mapH = 460, extra = []) {
  let x0 = 0;
  let y0 = 0;
  let x1 = mapW;
  let y1 = mapH;
  for (const b of [...(hubs || []).map((h) => goBox(h, mapH, mapW)), ...(extra || [])]) {
    // (1e-6: a box that just meets the edge, give or take float sums, does not grow it.)
    x0 = Math.min(x0, Math.floor(b.x0 - 2 + 1e-6));
    y0 = Math.min(y0, Math.floor(b.y0 - 2 + 1e-6));
    x1 = Math.max(x1, Math.ceil(b.x1 + 2 - 1e-6));
    y1 = Math.max(y1, Math.ceil(b.y1 + 2 - 1e-6));
  }
  return [x0, y0, x1 - x0, y1 - y0];
}

/**
 * MAPSIZE (ticket 76, Austin 2026-11-04): the Map grows with the window. The client drew it at a
 * fixed 760 x 460 (HubMapDialog.as MAP_W / MAP_ACTUAL_W); here it takes the room the window leaves
 * between the top bar and the pack (inside the side sheets and the Social drawer), keeping the
 * frame's shape, from 1 (the client's own size) up to MAP_FIT_MAX_SCALE. Street names, lines and GO
 * buttons are drawn in map units, so they grow with it.
 */
export const MAP_FIT_MAX_SCALE = 1.5;

/**
 * The Map's drawn size for the room it has (pure). `availW` x `availH` is the box the window leaves;
 * `chromeW` / `chromeH` what the window's head, lines and borders take around the map;
 * `compactChromeH` the same with the compact layout (the key hint hidden), used only when the full
 * layout would draw the map under the client's own size. `minH` is the floor the map never goes
 * under (a very short window then scrolls nothing: the map gives way inside its box).
 * Returns { w, h, scale, compact } in whole CSS pixels, or null without a frame.
 */
export function mapFitSize({ availW, availH, chromeW = 0, chromeH = 0, compactChromeH = chromeH, frameW, frameH, minH = 0, maxScale = MAP_FIT_MAX_SCALE } = {}) {
  if (!(frameW > 0 && frameH > 0) || !(availW > 0 && availH > 0)) return null;
  const fit = (ch) => Math.min((availW - chromeW) / frameW, (availH - ch) / frameH, maxScale);
  let compact = false;
  let scale = fit(chromeH);
  if (scale < 1 && compactChromeH < chromeH) {
    compact = true;
    scale = fit(compactChromeH);
  }
  scale = Math.max(scale, minH / frameH, 0);
  return { w: Math.floor(frameW * scale + 1e-6), h: Math.floor(frameH * scale + 1e-6), scale, compact };
}

/**
 * The vendor and shrine icons' glow (MapHub.as: StaticFilters.white2px40percent_GlowA, a white
 * 2 px glow at 40%, over Tiny Speck's art, which is black at 40%). That read on the soft
 * thumbnail paintings but turned into pale grey smudges on a detailed one (the Groddle Meadow
 * repaint, G522), so the remake draws the same shape stronger, in Modern and Classic: the ink
 * nearly opaque (MAP_ICON_INK, G584) and a light cream halo round it, so the dark icons still
 * read on the darkest parts of a painting. The subway icon is full colour and opaque, with its
 * own cream rim, and keeps the client's no glow.
 */
export const MAP_ICON_GLOW = Object.freeze({ halo: '#fffbea', haloOpacity: 0.7, spread: 1.2 });
const MAP_ICON_FILTER =
  `<filter id="mapIconGlow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="${MAP_ICON_GLOW.spread}"/>
      <feComponentTransfer result="spread"><feFuncA type="linear" slope="9"/></feComponentTransfer>
      <feFlood flood-color="${MAP_ICON_GLOW.halo}" flood-opacity="${MAP_ICON_GLOW.haloOpacity}"/>
      <feComposite in2="spread" operator="in" result="glow"/>
      <feMerge><feMergeNode in="glow"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`;

export function renderHubMapSvg(view) {
  const w = view.mapW || 760;
  const h = view.mapH || 460;
  const mapH = h;
  const parts = [];

  parts.push(`<defs>
    <linearGradient id="hubTerrain" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#c8b890"/>
      <stop offset="28%" stop-color="#9a8860"/>
      <stop offset="32%" stop-color="#8a9a58"/>
      <stop offset="70%" stop-color="#7a8f4a"/>
      <stop offset="88%" stop-color="#9a8860"/>
      <stop offset="100%" stop-color="#c8b890"/>
    </linearGradient>
    <filter id="labelHalo" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="0" stdDeviation="1.2" flood-color="#f0e8c8" flood-opacity="0.95"/>
    </filter>
    ${MAP_ICON_FILTER}
  </defs>`);

  if (view.bgLocal) {
    parts.push(
      `<image class="map-bg" href="${escapeXml(view.bgLocal)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none"/>`
    );
  } else if (view.bgSoft) {
    // Loaded with the map that shows it (an SVG <image> fetches when drawn), keyed like the
    // game's other art (js/data-urls.js does not see an SVG href in an HTML string). The street
    // lines, labels and GO buttons read on it as they are (no wash): every street of a painted
    // region is playable, so none is drawn in the pale unvisited style.
    // MAPLOAD (Austin 2026-11-13): while the painting still loads (view.bgWait, js/map-bg-preload.js
    // prepareMapBg), the region's own 150 x 91 thumb from the world map (thumbLocal, the picture the
    // painting was made from, framed the same) fills the frame under it, scaled up and softened (the
    // soft copy over the sharp one, so the edges stay filled), and the painting fades in over it when
    // it arrives (watchMapBg; style.css .map-bg-soft.is-waiting).
    const wait = Boolean(view.bgWait && view.thumbLocal);
    if (wait) {
      parts.push(
        `<g class="map-bg-wait" pointer-events="none">` +
          `<filter id="mapThumbSoft" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">` +
          `<feGaussianBlur stdDeviation="${MAP_THUMB_SOFT}" result="soft"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="soft"/></feMerge></filter>` +
          `<image class="map-bg-thumb" href="${escapeXml(keyedArt(view.thumbLocal))}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" filter="url(#mapThumbSoft)"/></g>`
      );
    }
    parts.push(
      `<image class="map-bg map-bg-soft${wait ? ' is-waiting' : ''}" href="${escapeXml(keyedArt(view.bgSoft))}"${view.bgSoftHi && view.bgSoftHi !== view.bgSoft ? ` data-hi="${escapeXml(keyedArt(view.bgSoftHi))}"` : ''} x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none"/>`
    );
  } else if (view.bgPlaceholder) {
    // G569: the original's placeholder map, drawn from its surviving grey (no made-up hills).
    parts.push(
      `<linearGradient id="hubPlaceholder" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0%" stop-color="${PLACEHOLDER_MAP_COLOURS.top}"/>` +
        `<stop offset="100%" stop-color="${PLACEHOLDER_MAP_COLOURS.bottom}"/></linearGradient>`
    );
    parts.push(`<rect class="map-terrain map-terrain-placeholder" width="${w}" height="${h}" fill="url(#hubPlaceholder)"/>`);
  } else {
    parts.push(`<rect class="map-terrain" width="${w}" height="${h}" fill="url(#hubTerrain)"/>`);
    parts.push(
      `<path class="map-hill" d="M0,120 Q120,70 240,100 T480,90 T760,110 L760,0 L0,0 Z" fill="#8a7a55" opacity="0.55"/>`
    );
    parts.push(
      `<path class="map-hill" d="M0,${h} L0,${h - 70} Q180,${h - 100} 360,${h - 60} T760,${h - 80} L760,${h} Z" fill="#8a7a55" opacity="0.5"/>`
    );
    // World-map thumb (150×91) as corner identity when full painting missing; MAPTHUMB: drawn from the
    // region's painting made from it (view.thumbArt, mapThumbArt), keyed like the map's other art.
    if (view.thumbLocal) {
      parts.push(
        `<image class="map-thumb" href="${escapeXml(keyedArt(view.thumbArt || view.thumbLocal))}" x="${w - 168}" y="12" width="150" height="91" preserveAspectRatio="none" opacity="0.92"/>`
      );
      parts.push(
        `<rect x="${w - 168}" y="12" width="150" height="91" fill="none" stroke="#5a5040" stroke-width="2" opacity="0.6"/>`
      );
    }
  }

  for (const s of view.streets || []) {
    if (s.loaded || s.hidden) continue;
    parts.push(
      `<line class="map-seg dim" x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" ` +
        `data-tsid="${escapeXml(s.tsid)}" data-name="${escapeXml(s.name)}"/>`
    );
  }
  for (const s of view.streets || []) {
    if (!s.loaded || s.hidden) continue;
    // Ticket 66: a street still under construction (`building`, the street-jobs feature) is drawn
    // set apart, as the client drew a locked street paler with a dimmed name (MapStreet.as 16-20,
    // 53-55, 125: STREET_LOCKED 'SL', location.js 2880-2935); its menu still opens and says where
    // to help build it.
    const building = Boolean(s.building && !s.current);
    // #526: a street you have not been to is a row of dots, not a road (MapStreet.as 51-63, showDots
    // 142-155); the street you are on counts as visited (MapHub.as 559-562). game.js sets `unvisited`.
    // A street under construction is ours (ticket 66): a solid blue road on a dark edge with a
    // project sign at its middle (#626: the old dashed stripes read as Glitch's dots on a phone, so
    // built streets not yet walked looked like projects), never dotted; no one has walked it anyway.
    const unvisited = Boolean(s.unvisited && !s.current && !building);
    const cls = s.current ? 'map-seg current' : `map-seg travelable${building ? ' building' : ''}${unvisited ? ' unvisited' : ''}`;
    const travelTsid = s.loadedTsid || s.tsid;
    parts.push(
      `<g class="map-street ${s.current ? 'current' : 'travelable'}${building ? ' building' : ''}${unvisited ? ' unvisited' : ''}" ` +
        `data-tsid="${escapeXml(travelTsid)}" data-label="${escapeXml(s.label)}" ` +
        // RIGHTCLICK: a street has a menu of ours (game.js openMapStreetMenu), never the browser's.
        `data-segment="${escapeXml(s.tsid)}" data-ctx="map-street"${building ? ' data-building="1"' : ''}>` +
        (building ? `<title>${escapeXml(s.label)}: under construction</title>` : '') +
        // #571: the dots wear a pale ring so they read on dark paintings (Kloro) as on light ones.
        (unvisited ? `<line class="map-seg-ring" x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}"/>` : '') +
        (building ? `<line class="map-seg-edge" x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}"/>` : '') +
        `<line class="${cls}" x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}"/>` +
        `<line class="map-seg-hit" x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}"/>` +
        `</g>`
    );
  }

  // Labels with collision-aware placement (reduces unreadable pile-ups)
  // The street icons (vendor, shrine, subway) find room around the labels, star and GO buttons.
  const { labels, icons } = layoutHubMapMarks(view);
  for (const lab of labels) {
    parts.push(
      `<text class="${lab.cls}"${lab.seg ? ` data-segment="${escapeXml(lab.seg)}"` : ''} x="${lab.x.toFixed(1)}" y="${lab.y.toFixed(1)}" text-anchor="middle" ` +
        `transform="rotate(${lab.rot.toFixed(1)} ${lab.x.toFixed(1)} ${lab.y.toFixed(1)})" ` +
        `filter="url(#labelHalo)">${escapeXml(lab.name)}</text>`
    );
  }

  // #626: the project sign at the middle of each street being built (ticket 66), over its name so it
  // always shows: a road-works diamond, not a dot. Clicks pass through to the street.
  for (const s of view.streets || []) {
    if (!s.loaded || s.hidden || !s.building || s.current) continue;
    const f = (n) => Number(Number(n).toFixed(1));
    parts.push(
      `<g class="map-project-mark" data-segment="${escapeXml(s.tsid)}" transform="translate(${f(s.mx)} ${f(s.my)})">` +
        `<polygon class="map-project-sign" points="0,-8 8,0 0,8 -8,0"/>` +
        `<line class="map-project-bar" x1="-3.2" y1="0" x2="3.2" y2="0"/>` +
        `</g>`
    );
  }

  // G1375: a season's pin (the Glitchmas Tree's star on Groddle Forest Junction): its picture over the
  // street's middle, a little above its name, with the event in its title. Clicks pass through.
  for (const s of view.streets || []) {
    if (!s.loaded || s.hidden || !s.eventPin?.icon) continue;
    const f = (n) => Number(Number(n).toFixed(1));
    parts.push(
      `<g class="map-event-pin" data-segment="${escapeXml(s.tsid)}" transform="translate(${f(s.mx)} ${f(s.my - 16)})" pointer-events="none">` +
        `<title>${escapeXml(s.eventPin.label || '')}</title>` +
        `<image href="${escapeXml(s.eventPin.icon)}" x="-11" y="-11" width="22" height="22"/>` +
        `</g>`
    );
  }

  if (view.fgLocal) {
    parts.push(
      `<image class="map-fg" href="${escapeXml(view.fgLocal)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" pointer-events="none"/>`
    );
  }

  // MapHub.as drawStreet: each icon turned with its street, drawn from its vector <symbol>
  // (MAP_ICON_ART); the vendor and shrine get the client's glow, drawn stronger so they read on
  // any painting (MAP_ICON_GLOW), the subway none.
  // One tab stop for them all (arrow keys move between them, js/ui/map-icon-tips.js), left to right.
  const ordered = [...icons].sort((a, b) => a.box.x0 - b.box.x0 || a.box.y0 - b.box.y0);
  if (ordered.length) {
    const kinds = Object.keys(MAP_ICON_ART).filter((k) => ordered.some((ic) => ic.kind === k));
    parts.push(`<defs>${kinds.map(mapIconSymbol).join('')}</defs>`, `<g class="map-icons">`);
    ordered.forEach((ic, i) => {
      const f = (n) => Number(n.toFixed(2));
      // I352: a press on the Dino door opens the map it leads to (game.js); its picture stands upright
      // on a leaning street (it is round, so its room is the same).
      const dino = ic.kind === 'dino';
      parts.push(
        `<g class="map-icon map-icon-${ic.kind}" tabindex="${i === 0 ? 0 : -1}" role="${dino ? 'button' : 'img'}" ` +
          `aria-label="${escapeXml(`${ic.tip}, ${ic.streetName}`)}" data-tip="${escapeXml(ic.tip)}" ` +
          `data-kind="${ic.kind}" data-tsid="${escapeXml(ic.tsid)}"${dino ? ` data-opens-hub="${DINO_DOOR_HUB}"` : ''} ` +
          `transform="translate(${f(ic.mx)} ${f(ic.my)}) rotate(${f(ic.rot)})">` +
          `<rect class="map-icon-ring" x="${ic.lx - 2}" y="${ic.ly - 2}" width="${ic.w + 4}" height="${ic.h + 4}" rx="3"/>` +
          // (In a group of its own: style.css counter-scales .map-icon's children, over their own transform.)
          `${dino ? '<g>' : ''}<use href="#${ic.symbol}" x="${ic.lx}" y="${ic.ly}" width="${ic.w}" height="${ic.h}"` +
          `${dino ? ` transform="rotate(${f(-ic.rot)} ${f(ic.lx + ic.w / 2)} ${f(ic.ly + ic.h / 2)})"` : ''}` +
          `${ic.kind === 'subway' || dino ? '' : ' filter="url(#mapIconGlow)"'}/>${dino ? '</g>' : ''}` +
          `</g>`
      );
    });
    parts.push(`</g>`);
  }

  // #1706: the red star, over the GO circles as Glitch had it (MapHub.as 103, 109, 763): a street's
  // end can lie under one, and "Go to my location" then showed nobody.
  let star = '';
  const you = (view.streets || []).find((s) => s.current);
  if (you) {
    // G935: where you stand along it when the caller knows (view.youAt, youOnStreet), else the midpoint.
    const at = view.youAt && Number.isFinite(view.youAt.x) && Number.isFinite(view.youAt.y) ? view.youAt : null;
    const cx = at ? Math.round(at.x * 10) / 10 : you.mx;
    const cy = at ? Math.round(at.y * 10) / 10 : you.my;
    star = `<polygon class="map-you" points="${hubYouPoints(cx, cy)}" />`;
  }

  for (const h of view.hubs || []) {
    parts.push(
      `<g class="map-hub-go" data-hub="${escapeXml(h.hubId)}" data-label="${escapeXml(h.label)}" style="--go-c: ${escapeXml(h.color || GO_FALLBACK_COLOUR)}">` +
        `<circle class="map-go-ring" cx="${h.x}" cy="${h.y}" r="22"/>` +
        // The word's nudge down is in em, so it counter-scales with the word (ticket 81: style.css .map-go-text).
        `<text class="map-go-text" x="${h.x}" y="${h.y}" dy="0.09em" text-anchor="middle" dominant-baseline="middle">GO</text>` +
        `<text class="map-go-sub" x="${+goSignX(h, w).toFixed(1)}" y="${goLabelY(h, mapH)}" text-anchor="middle">${escapeXml(h.label)}</text>` +
        (h.door ? `<text class="map-go-door" x="${+goDoorX(h, w).toFixed(1)}" y="${goDoorY(h, mapH)}" text-anchor="middle">${escapeXml(h.door)}</text>` : '') +
        `</g>`
    );
  }
  if (star) parts.push(star);

  // The frame would grow to take in a GO button, street name or line past the painting's edge (ticket 21:
  // Rushlane Steading's name ran past Groddle Meadow's top). MAPFRAME (Austin 2026-11-04): it no longer
  // has to: GO buttons step in, their signs slide along and names keep inside, so every public region's
  // frame is its painting (no plain bands round it; tests/map-fit.test.js). It stays as the safety net.
  const edges = labels.map((lab) => quadBox(labelQuad(lab.x, lab.y, lab.w, lab.h, lab.rot)));
  for (const s of view.streets || []) {
    if (s.hidden) continue;
    // Half its 5 unit stroke with the frame's own 2 (MAPFRAME: a line by the edge no longer pushes it out).
    edges.push({ x0: Math.min(s.x1, s.x2) - 0.5, y0: Math.min(s.y1, s.y2) - 0.5, x1: Math.max(s.x1, s.x2) + 0.5, y1: Math.max(s.y1, s.y2) + 0.5 });
  }
  const frame = hubMapFrame(view.hubs || [], w, h, edges);
  return (
    `<svg viewBox="${frame.join(' ')}" xmlns="http://www.w3.org/2000/svg" ` +
    `role="${icons.length ? 'group' : 'img'}" aria-label="${escapeXml(view.hubName)} street map" class="hub-map-svg">` +
    parts.join('\n') +
    `</svg>`
  );
}

/**
 * The regions of Ur the world map offered: GSJS config_prod.js public_hubs, the only hubs
 * get_map put in its `all` listing (locations/location.js 2869-2874). The rest of the map data
 * is test and template hubs (Abbasid, Old Groddle Forest, the POL hubs, Gentle Island) and
 * the two Jethimadh Tower hubs, which open from their GO button or when you are inside them.
 * The Tribute Blog's world maps of Nov 2012 (posts 38005474341, 45119695823, 49865657967,
 * 49872342514; reference only) draw no Abbasid and no old forest.
 */
export const PUBLIC_HUBS = Object.freeze(new Set([
  27, 40, 50, 51, 56, 58, 63, 64, 66, 71, 72, 75, 76, 78, 85, 86, 88, 89, 90, 91, 92, 93, 95, 97, 98, 99,
  100, 101, 102, 105, 106, 107, 108, 109, 110, 112, 113, 114, 116, 119, 120, 121, 123, 125, 126, 128,
  131, 133, 136, 137, 140, 141, 142, 143,
].map(String)));

/**
 * List hubs from map index for UI (name + street counts).
 * @param {object} mapIndex
 * @param {{ keep?: string|null }} [opts] a hub to list anyway (the one on show: a zone's, or
 *   a tower's opened from its GO button)
 * @returns {{ hubId: string, hubName: string, streetCount: number, hasArt: boolean, file: string }[]}
 */
export function listHubsFromIndex(mapIndex, { keep = null } = {}) {
  const hubs = mapIndex?.hubs || {};
  return Object.values(hubs)
    // A published zone's hub (spec 11; its row carries `zone`) stays off the world's list of
    // regions (spec 15, Q5): its map opens from its own streets only, as `keep`. So does a hub
    // the world map never offered (PUBLIC_HUBS). A community map being played (`visiting`, js/map-region.js) is listed.
    .filter((h) => (keep != null && String(h.hubId) === String(keep)) || h.visiting === true || (!h.zone && PUBLIC_HUBS.has(String(h.hubId))))
    .map((h) => ({
      hubId: String(h.hubId),
      hubName: h.hubName || `Hub ${h.hubId}`,
      streetCount: h.streetCount || 0,
      hasArt: !!h.hasArt || !!h.bgLocal,
      file: h.file || `assets/maps/hubs/hub-${h.hubId}.json`,
    }))
    .filter((h) => h.streetCount > 0)
    .sort((a, b) => a.hubName.localeCompare(b.hubName));
}

/**
 * #1153 (Austin 12-10: "Drop them from search and listings, keep a 'Lost streets' page"): why a street is
 * left out of every street list, the Map's search and the Encyclopedia, or '' when it is not.
 *  - 'no-way-in': nothing in the remake leads to it (js/exploration.js hasNoWayIn: Old Main Street in Ix,
 *    SM Apartment 01, all of Old Groddle Forest); the Encyclopedia names these on its Lost streets page;
 *  - 'start': a Start street (exploration.js GREETING_LOCATIONS), where Glitch put new players and which
 *    its map never showed to anyone else (GSJS locations/location.js get_map 2946-2954);
 *  - 'members-only': a group hall's street (js/group-hall-lot.js hallUnlisted), or a home only the Testers' Lab leads to
 *    (js/model-home.js isLabHome).
 * PURE.
 */
export function unlistedStreetWhy(tsid, hubId) {
  const g = String(tsid || '').replace(/^L/, 'G');
  if (hallUnlisted(g) || isLabHome(g)) return 'members-only';
  if (hasNoWayIn(g, hubId)) return 'no-way-in';
  if (GREETING_LOCATIONS.has(g)) return 'start';
  return '';
}
export const unlistedStreet = (tsid, hubId) => Boolean(unlistedStreetWhy(tsid, hubId));

/**
 * #1153: the streets a region map draws for everyone (buildHubMapView's, not the ones left off for
 * outsiders), as G tsids: each line's own tsid and the street it loads. PURE.
 */
export function drawnStreetsOf(view) {
  return [...new Set((view?.streets || []).filter((s) => !s.hidden).flatMap((s) => [s.tsid, s.loadedTsid]).filter(Boolean).map((t) => String(t).replace(/^L/, 'G')))];
}

/**
 * The Map's street search (player report 2026-11-01): the client's map had one search for
 * regions and streets (HubMapDialog.as 197-202, LocationSearchMap.as: 8 results; picking a
 * street opened its region and flashed it, MapHub.as 785-828). One row a street of a listed
 * region, by name: { value: "street:<hubId>:<tsid>", label, hint: region }.
 *
 * #1153: it lists only streets it can point to. Glitch's search held only the streets drawn on a public
 * region's map: get_map put a street in `all` only when it is a street on the hub's map and not
 * invisible_to_outsiders, and a Start street is made invisible (GSJS locations/location.js 2852-2965);
 * the client searched nothing else (glitch-client Hub.as 27-54 search_locations, WorldModel.as 348-375
 * searchLocations). So a street left out (unlistedStreetWhy) never lists, and with `drawn` (hub id ->
 * the G tsids its map draws, drawnStreetsOf; the game passes map-places.json's) a street its map does
 * not draw lists only when it is a block off the maps whose parent street is drawn (offMapStreet: a
 * Quarter or treehouse block), under the parent's region, where the search flashes the parent.
 * @param {Record<string, { label?: string, hubId?: string|number, hubName?: string }>} streetIndex
 * @param {{ hubId: string, hubName: string }[]} hubs the listed regions (listHubsFromIndex)
 * @param {{ drawn?: Record<string, Iterable<string>> | null }} [opts]
 */
export function mapSearchStreets(streetIndex, hubs, { drawn = null } = {}) {
  const named = new Map((hubs || []).map((h) => [String(h.hubId), h.hubName]));
  const drawnSets = drawn ? new Map(Object.entries(drawn).map(([h, list]) => [String(h), new Set(list)])) : null;
  const isDrawn = (hubId, tsid) => Boolean(drawnSets?.get(String(hubId))?.has(String(tsid).replace(/^L/, 'G')));
  const seen = new Set();
  const out = [];
  for (const [tsid, st] of Object.entries(streetIndex || {})) {
    let hubId = String(st?.hubId ?? '');
    const label = String(st?.label || '').trim();
    if (!label || unlistedStreet(tsid, hubId)) continue;
    if (drawnSets && !isDrawn(hubId, tsid)) {
      const parent = offMapStreet(tsid);
      if (!parent || unlistedStreet(parent.tsid, parent.hubId) || !isDrawn(parent.hubId, parent.tsid)) continue;
      hubId = String(parent.hubId);
    }
    if (!named.has(hubId)) continue;
    const key = `${hubId}|${label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ value: `street:${hubId}:${tsid}`, label, hint: named.get(hubId) });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label) || a.hint.localeCompare(b.hint));
}

/** How long ago, for a chip: "just now", "4 min ago", "3 h ago", "2 days ago". */
export function agoText(ms) {
  const min = Math.floor(Math.max(0, Number(ms) || 0) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? '1 day ago' : `${d.toLocaleString('en-US')} days ago`;
}

/** I1327: how many streets the Map's search lists before you type. */
export const LATELY_MAX = 5;

/**
 * I1327 (Austin 2026-12-30, ours): the streets you were on last, newest first, from the search's own rows
 * (mapSearchStreets: only what a region's map draws, so no homes, quest rooms or hidden places), without the one
 * you are on (`skip`). `lastVisits` is the save's { tsid: ms } (game.js streetLastVisits). PURE.
 * @returns {{ value: string, label: string, hint: string, ago: string }[]}
 */
export function latelyVisited(rows, lastVisits, { skip = '', now = Date.now(), max = LATELY_MAX } = {}) {
  const here = String(skip || '').replace(/^L/, 'G');
  return (rows || [])
    .map((row) => ({ row, tsid: parseMapSearchValue(row.value)?.tsid || '' }))
    .filter(({ tsid }) => tsid && Number(lastVisits?.[tsid]) > 0 && tsid.replace(/^L/, 'G') !== here)
    .sort((a, b) => lastVisits[b.tsid] - lastVisits[a.tsid])
    .slice(0, max)
    .map(({ row, tsid }) => ({ ...row, ago: agoText(now - lastVisits[tsid]) }));
}

/** A street search row's value as { hubId, tsid }, or null for a region's. */
export function parseMapSearchValue(value) {
  const m = /^street:([^:]+):(.+)$/.exec(String(value || ''));
  return m ? { hubId: m[1], tsid: m[2] } : null;
}

/**
 * @param {{ x:number, y:number }} a
 * @param {{ x:number, y:number }} b
 * @param {number} [vbW=800]
 * @param {number} [vbH=420]
 */
export function edgePath(a, b, vbW = 800, vbH = 420) {
  const x1 = a.x * vbW;
  const y1 = a.y * vbH;
  const x2 = b.x * vbW;
  const y2 = b.y * vbH;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 - 20;
  return `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`;
}
