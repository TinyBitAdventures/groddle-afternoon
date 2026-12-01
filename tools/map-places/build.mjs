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
 *  - Community Machine Room: a street door into one of the machine rooms (js/exploration.js MACHINE_ROOMS);
 *  - a rare resource (peat, ice nubbins, fireflies, jellisac growths, barnacles, fox brushing): the
 *    region's streets that have it, when it has it on RARE_MAX streets or fewer (its only or rare source).
 *
 * Only streets drawn on their region's map are listed (a row finds and focuses its street there), one
 * row per street with everything it is listed for; regions with none get no list.
 *
 *   node tools/map-places/build.mjs          write public/assets/content/map-places.json
 *   node tools/map-places/build.mjs --check  exit 1 if it is stale (tests/map-places-842.test.js)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
export const KIND_ORDER = Object.freeze(['Dino travel door', 'Bureaucratic Hall', 'Community Machine Room', ...RESOURCE_LISTS.map(([w]) => w)]);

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
  const rows = new Map(); // tsid -> { hubId, street, what: Set }
  const add = (tsid, what) => {
    const at = onMap(tsid);
    if (!at) return;
    const t = G(tsid);
    (rows.get(t) || rows.set(t, { tsid: t, ...at, what: new Set() }).get(t)).what.add(what);
  };

  // The doors, from each street's own file.
  for (const [tsid, row] of Object.entries(index)) {
    let street = null;
    try { street = JSON.parse(readFileSync(join(PUB, row.file), 'utf8')); } catch { continue; }
    for (const door of street.doors || []) {
      if (doorLook(door.sprite) === 'dino') add(tsid, 'Dino travel door');
      const to = G(door.connect?.street || door.connect?.tsid);
      if (MACHINE_ROOMS.has(to)) add(tsid, 'Community Machine Room');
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
  for (const r of rows.values()) (hubs[r.hubId] ||= []).push({ tsid: r.tsid, street: r.street, what: [...r.what].sort((a, b) => order(a) - order(b)) });
  for (const list of Object.values(hubs)) list.sort((a, b) => order(a.what[0]) - order(b.what[0]) || a.street.localeCompare(b.street, 'en', { sensitivity: 'base' }));
  const sorted = Object.fromEntries(Object.entries(hubs).sort(([a], [b]) => Number(a) - Number(b)));
  return {
    format: 'groddle-map-places/1',
    about: 'Each region map\'s special places (#842, ours, Austin 2026-11-30), written by tools/map-places/build.mjs. Do not edit by hand.',
    rareMax: RARE_MAX,
    hubs: sorted,
  };
}

/** The file's text: one region per line. */
export function mapPlacesText(data) {
  const { hubs, ...head } = data;
  const lines = Object.entries(hubs).map(([id, rows]) => `  ${JSON.stringify(id)}: ${JSON.stringify(rows)}`);
  return `${JSON.stringify(head, null, 1).replace(/\n\}$/, '')},\n "hubs": {\n${lines.join(',\n')}\n }\n}\n`;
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
