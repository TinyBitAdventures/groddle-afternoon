#!/usr/bin/env node
/**
 * #842 (Austin 2026-11-30): each region map's short list of special places (js/map-places.js draws
 * it on the Map). Ours: Glitch's map had no such list. Nothing here is kept by hand: the rows come
 * from the encyclopedia's "Streets with…" lists (tools/encyclopedia/street-lists.mjs, the same street
 * data as the street pages) and from the features' own lists:
 *
 *  - Dino travel door: a street door drawn as a dinosaur's mouth (js/ui/street-minimap.js doorLook),
 *    the six ways into the Giant's gut;
 *  - Bureaucratic Hall: the streets whose Hall the clerk stands outside (js/bureaucracy.js HALL_STREETS);
 *  - Community Machine Room: a street door into one of the machine rooms (js/exploration.js MACHINE_ROOMS),
 *    with `room`, the room's tsid (the Map's Places checklist ticks the row once you have been in it);
 *  - a rare resource (peat, ice nubbins, fireflies, jellisac growths, barnacles, fox brushing): the
 *    region's streets that have it, when it has it on RARE_MAX streets or fewer (its only or rare source).
 *  - Behind a door (Austin 2026-12-01): a street the region's Completist counts (js/exploration.js
 *    availableHubStreets) that its map doesn't draw, reached through a door (Grimssea Hollow, from a
 *    door on Grimssea Bottom): the row says where the door is (and the key a locked one needs), and
 *    `door` / `via` / `viaHub` name the door's street and the nearest street drawn on a map on the way
 *    (the door's street itself, or the one a chain of doors starts from: Gregarious Towers Basement,
 *    through Gregarious Towers, from Gregarious Grange).
 *
 *  - Hidden floor (I1244, Austin 2026-12-30): the lost, forgotten and missing floors, each by the hint in
 *    js/map-places.js HIDDEN_FLOOR_HINTS until you have been there. No map draws them and no badge counts them.
 *
 * `streets`: every region's street count (exploration.js hubStreetTotal), the number the line under its
 * map says, for the region picker.
 *
 * `drawn` (#1153): the streets each region's map draws for everyone (map-graph.js drawnStreetsOf), for the
 * Map's street search (map-graph.js mapSearchStreets), which lists only streets it can point to.
 *
 * Only streets drawn on their region's map are listed for the kinds above (a row finds and focuses its
 * street there), one row per street with everything it is listed for; regions with none get no list.
 *
 *   node tools/map-places/build.mjs          write public/assets/content/map-places.json
 *   node tools/map-places/build.mjs --check  exit 1 if it is stale (tests/map-places-842.test.js)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HIDDEN_FLOOR, HIDDEN_FLOOR_HINTS } from '../../public/js/map-places.js?v=0c0a15a6';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = join(root, 'public');
export const OUT = 'assets/content/map-places.json';
/** A resource on this many of a region's streets or fewer is a rare source there. */
export const RARE_MAX = 4;
/** The kinds, in the order a row lists them: [what the row says, the "Streets with…" list it comes from]. */
export const RESOURCE_LISTS = Object.freeze([
  ['Peat Bog', 'peat-bog'],
  ['Ice Nubbin', 'ice-nubbin'],
  ['Firefly', 'firefly'],
  ['Jellisac Growth', 'jellisac-growth'],
  ['Mortar Barnacle', 'mortar-barnacle'],
  ['Fox brushing', 'fox-ranger'],
]);
export const BEHIND_A_DOOR = 'Behind a door';
export const KIND_ORDER = Object.freeze(['Dino travel door', 'Bureaucratic Hall', 'Community Machine Room', ...RESOURCE_LISTS.map(([w]) => w), BEHIND_A_DOOR, HIDDEN_FLOOR]);

/**
 * PURE: the streets each hub's map draws (map-graph.js buildHubMapView, not the hidden ones), as G
 * tsids: the segment's and the street it loads.
 */
export function drawnHubStreets(hubFiles, index, buildHubMapView, drawnStreetsOf) {
  const out = {};
  for (const [hubId, hubData] of Object.entries(hubFiles)) out[hubId] = new Set(drawnStreetsOf(buildHubMapView(hubData, null, index)));
  return out;
}

/**
 * PURE: how to reach a street no map draws through doors: the door into it (`door`, its street, the
 * key a locked one needs) and the nearest street drawn on a map on the way (`via`, `viaHub`), the
 * fewest doors back; null when no door chain starts from a drawn street. `doorsInto` maps a street to
 * [{ from, key, hidden }]; `drawnHubOf(tsid)` is the hub whose map draws a street, or ''.
 * Prefers a shown door, then an unlocked one, then one on the same region's map.
 */
export function doorWayIn(tsid, hubId, doorsInto, drawnHubOf) {
  const rank = (d) => (d.hidden ? 4 : 0) + (d.key ? 2 : 0) + (drawnHubOf(d.from) === String(hubId) ? 0 : 1);
  const first = [...(doorsInto.get(tsid) || [])].sort((a, b) => rank(a) - rank(b));
  for (const door of first) {
    const seen = new Set([tsid]);
    let level = [door.from];
    while (level.length) {
      const next = [];
      for (const at of level) {
        if (seen.has(at)) continue;
        seen.add(at);
        const hub = drawnHubOf(at);
        if (hub) return { door: door.from, key: door.key || 0, via: at, viaHub: hub };
        for (const d of [...(doorsInto.get(at) || [])].sort((a, b) => rank(a) - rank(b))) next.push(d.from);
      }
      level = next;
    }
  }
  return null;
}

/** The row's words for a door: "door on Grimssea Bottom", "door on Corridor Four, needs the Orange-Blue Square Key". */
export function doorWords(doorName, keyLabel = '', viaName = '') {
  const from = viaName && viaName !== doorName ? `, from ${viaName}` : '';
  return `door on ${doorName}${from}${keyLabel ? `, needs the ${keyLabel}` : ''}`;
}

const G = (t) => String(t || '').replace(/^L/, 'G');

export async function buildMapPlaces() {
  const { loadEncyclopedia } = await import('../encyclopedia/data.mjs');
  const { streetLists } = await import('../encyclopedia/street-lists.mjs');
  const { doorLook } = await import(join(PUB, 'js/ui/street-minimap.js'));
  const { HALL_STREETS } = await import(join(PUB, 'js/bureaucracy.js'));
  const { MACHINE_ROOMS } = await import(join(PUB, 'js/exploration.js'));
  const d = await loadEncyclopedia();
  const info = (k) => (k.startsWith('item:') ? d.items.get(k.slice(5)) : d.entries.get(k)) || null;
  const { lists } = streetLists(d, info);
  const index = JSON.parse(readFileSync(join(PUB, 'assets/streets/index.json'), 'utf8')).streets;

  // A street on its region's map: its hub and name as the map draws it (streets.mjs addStreets `map`).
  const onMap = (tsid) => {
    const k = d.streetKeyOf(tsid);
    const st = k && d.entries.get(k)?.street;
    return st?.map?.hubId ? { hubId: String(st.map.hubId), street: d.entries.get(k).name } : null;
  };
  const rows = new Map(); // tsid -> { hubId, street, what: Set, room? }
  const add = (tsid, what, extra = {}) => {
    const at = onMap(tsid);
    if (!at) return;
    const t = G(tsid);
    const row = rows.get(t) || rows.set(t, { tsid: t, ...at, what: new Set() }).get(t);
    row.what.add(what);
    for (const [k, v] of Object.entries(extra)) row[k] ||= v;
  };

  // The doors, from each street's own file (and every door into a street, for Behind a door).
  const doorsInto = new Map();
  for (const [tsid, row] of Object.entries(index)) {
    let street = null;
    try { street = JSON.parse(readFileSync(join(PUB, row.file), 'utf8')); } catch { continue; }
    for (const door of street.doors || []) {
      if (doorLook(door.sprite) === 'dino') add(tsid, 'Dino travel door');
      const to = G(door.connect?.street || door.connect?.tsid);
      // hunt1203: `room`, the machine room itself, is what the Places checklist ticks it by.
      if (MACHINE_ROOMS.has(to)) add(tsid, 'Community Machine Room', { room: to });
      if (to && to !== tsid) (doorsInto.get(to) || doorsInto.set(to, []).get(to)).push({ from: tsid, key: Number(door.key_id) || 0, hidden: Boolean(door.hidden) });
    }
  }
  for (const tsid of Object.keys(HALL_STREETS)) add(tsid, 'Bureaucratic Hall');

  // The rare resources, from the "Streets with…" lists: per region, its streets on each list.
  const tsidOfKey = new Map([...d.entries.values()].filter((e) => e.section === 'streets').map((e) => [e.key, e.street.tsid]));
  for (const [what, slug] of RESOURCE_LISTS) {
    const list = lists.find((l) => l.slug === slug);
    if (!list) throw new Error(`no "Streets with…" list ${slug}`);
    const byHub = new Map();
    for (const r of list.rows) {
      const tsid = tsidOfKey.get(r.key);
      const at = tsid && onMap(tsid);
      if (at) (byHub.get(at.hubId) || byHub.set(at.hubId, []).get(at.hubId)).push(tsid);
    }
    for (const tsids of byHub.values()) if (tsids.length <= RARE_MAX) for (const t of tsids) add(t, what);
  }

  const hubs = {};
  const order = (w) => KIND_ORDER.indexOf(w);
  for (const r of rows.values()) (hubs[r.hubId] ||= []).push({ tsid: r.tsid, street: r.street, what: [...r.what].sort((a, b) => order(a) - order(b)), ...(r.room ? { room: r.room } : {}) });

  // Behind a door: the streets each region's Completist counts that its map doesn't draw.
  const { hubStreetTotal } = await import(join(PUB, 'js/exploration.js'));
  const { buildHubMapView, drawnStreetsOf } = await import(join(PUB, 'js/map-graph.js'));
  const { DOOR_KEYS } = await import(join(PUB, 'js/doors.js'));
  const { HUB_MAP_STREETS } = await import(join(PUB, 'js/hub-maps-data.js'));
  const mapIndex = JSON.parse(readFileSync(join(PUB, 'assets/maps/index.json'), 'utf8')).hubs || {};
  const hubFiles = {};
  for (const [hubId, h] of Object.entries(mapIndex)) {
    try { hubFiles[hubId] = JSON.parse(readFileSync(join(PUB, h.file || `assets/maps/hubs/hub-${hubId}.json`), 'utf8')); } catch { /* no map */ }
  }
  const drawn = drawnHubStreets(hubFiles, index, buildHubMapView, drawnStreetsOf);
  const drawnHubOf = (tsid) => Object.keys(drawn).find((h) => drawn[h].has(G(tsid))) || '';
  const nameOf = (tsid) => index[tsid]?.label || tsid;
  // Every region's street count, as the line under its map says it (the region picker reads these).
  const streets = {};
  for (const hubId of Object.keys(hubFiles).sort((a, b) => Number(a) - Number(b))) {
    streets[hubId] = hubStreetTotal(buildHubMapView(hubFiles[hubId], null, index), hubId, index).total;
  }
  for (const hubId of Object.keys(HUB_MAP_STREETS)) {
    if (!drawn[hubId]) continue;
    for (const tsid of hubStreetTotal(buildHubMapView(hubFiles[hubId], null, index), hubId, index).offMap) {
      const way = doorWayIn(tsid, hubId, doorsInto, drawnHubOf);
      if (!way) continue;
      (hubs[hubId] ||= []).push({
        tsid,
        street: nameOf(tsid),
        what: [BEHIND_A_DOOR],
        door: doorWords(nameOf(way.door), DOOR_KEYS[way.key]?.label || '', nameOf(way.via)),
        doorTsid: way.door,
        via: way.via,
        viaHub: way.viaHub,
      });
    }
  }
  // I1244: the three hidden floors, last in their regions.
  for (const [hubId, floor] of Object.entries(HIDDEN_FLOOR_HINTS)) (hubs[hubId] ||= []).push({ tsid: floor.tsid, street: floor.street, what: [HIDDEN_FLOOR], hint: floor.hint, entry: floor.entry, entryName: floor.entryName });
  for (const list of Object.values(hubs)) list.sort((a, b) => order(a.what[0]) - order(b.what[0]) || a.street.localeCompare(b.street, 'en', { sensitivity: 'base' }));
  const sorted = Object.fromEntries(Object.entries(hubs).sort(([a], [b]) => Number(a) - Number(b)));
  // #1153: what each region's map draws, for the Map's street search.
  const drawnOut = Object.fromEntries(Object.entries(drawn).filter(([, set]) => set.size).sort(([a], [b]) => Number(a) - Number(b)).map(([hubId, set]) => [hubId, [...set].sort()]));
  return {
    format: 'groddle-map-places/1',
    about: 'Each region map\'s special places (#842, ours, Austin 2026-11-30), written by tools/map-places/build.mjs. Do not edit by hand.',
    rareMax: RARE_MAX,
    streets,
    hubs: sorted,
    drawn: drawnOut,
  };
}

/** The file's text: one region per line. */
export function mapPlacesText(data) {
  const { hubs, streets = {}, drawn = {}, ...head } = data;
  const lines = Object.entries(hubs).map(([id, rows]) => `  ${JSON.stringify(id)}: ${JSON.stringify(rows)}`);
  const drawnLines = Object.entries(drawn).map(([id, list]) => `  ${JSON.stringify(id)}: ${JSON.stringify(list)}`);
  return `${JSON.stringify(head, null, 1).replace(/\n\}$/, '')},\n "streets": ${JSON.stringify(streets)},\n "hubs": {\n${lines.join(',\n')}\n },\n "drawn": {\n${drawnLines.join(',\n')}\n }\n}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = mapPlacesText(await buildMapPlaces());
  const path = join(PUB, OUT);
  let now = '';
  try { now = readFileSync(path, 'utf8'); } catch { /* not written yet */ }
  if (process.argv.includes('--check')) {
    if (now !== text) {
      console.error(`${OUT} is stale: run node tools/map-places/build.mjs`);
      process.exit(1);
    }
    console.log(`${OUT} is current`);
  } else {
    if (now !== text) writeFileSync(path, text);
    const data = JSON.parse(text);
    console.log(`${OUT}: ${Object.values(data.hubs).flat().length} places in ${Object.keys(data.hubs).length} regions`);
  }
}
