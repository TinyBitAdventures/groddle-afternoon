/**
 * Every street id this game can send the realtime server in a join, for the street gate's test
 * (groddle-afternoon-server streetgate_ids_test.go; root R78, lane gate1210). v0.70.0's gate was
 * tested against the game's street index only, and refused the game's own home scene keys
 * (RH_HOME_INT ...), so moving between homes put players on Hechey Track (#1146, server 22fd37d).
 * This lists, from the game's own code, every id a join can carry (js/shared-street.js sharedStreet):
 *
 *  - index: each street of the street index the game shares (data/streets.json less its refused
 *    places and the Party Space templates, which only a party with its space running may join);
 *  - home scene: the home places' own tsids (js/homes.js), sent while a home's stay is not under way
 *    (shared-street.js publicStreet: engine.streetTsid);
 *  - home: HOME_<id>, HOUSE_<id>, HOUSE_<id>_<floor>, TOWER_<id>_<floor>, and each kind with rooms
 *    (js/home-kinds.js): APT_<id>, TREE_<id>, APT_<id>_<room>, TREE_<id>_<room>, MODEL_<id>_<room>
 *    (js/neighbours-mp.js homeStreetFor, the owner's and a visitor's alike);
 *  - hall room: HALLCLUB_<job> for each group hall (features/group-hall-social-feature.js realtimeStreet),
 *    and its Library's reading room HALLLIB_<job> (lane library408, js/group-hall-library.js);
 *  - bureaucratic hall: HALL_<tsid> for each hall door (features/bureaucratic-halls-feature.js);
 *  - quarter: each home quarter's parent street and blocks (js/quarter.js QUARTERS: the lot quarters and
 *    the apartment towers' lobbies and floors; js/treehouse.js TREEHOUSE_QUARTERS), which are index
 *    streets: listed again so a quarter added to the game but not to the street index shows up here
 *    as a "quarter" id the gate refuses;
 *  - the server's own instances (PARTY_, RACE_, CROWNS_, MAYHEM_, TRAIN_) are ids the server mints
 *    and the game sends back as given: the Go test mints them with the server's own functions.
 *
 * Run from the game repo root:
 *   node tools/build-realtime-street-ids.mjs          (write)
 *   node tools/build-realtime-street-ids.mjs --check  (fail when stale)
 * Writes testdata/game-street-ids.json in the realtime server repo (tools/repos.mjs finds it).
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireServer, serverPath } from './repos.mjs';
import { streetsData } from './build-realtime-streets.mjs';
import { HOME_INTERIOR_TSID, HOME_STREET_TSID } from '../public/js/homes.js?v=712569a4';
import { HOUSE_FLOOR_KEYS } from '../public/js/house-file.js?v=acf63cd6';
import { HOME_LIVE_STACK_PLACES } from '../public/js/home-live.js?v=ec152a75';
import { TOWER_HERD } from '../public/js/animal-husbandry.js?v=a0e28bd7';
import { HOME_ROOM_MAX, homeRoomKey } from '../public/js/home-rooms.js?v=f1178dbc';
import { HOME_KINDS, ROOM_KINDS, isRoomOf } from '../public/js/home-kinds.js?v=42b72604';
import { homeStreetFor } from '../public/js/neighbours-mp.js?v=f4fa30d6';
import { hallRoomTsid } from '../public/js/group-hall-social.js?v=ec56b50d';
import { libraryTsid } from '../public/js/group-hall-library.js?v=5cff1faa';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { HALL_ROOM_TSIDS } from '../public/js/group-hall-room.js?v=bd836a40';
import { HALL_DOORS, hallSceneTsid } from '../public/js/features/bureaucratic-halls-feature.js?v=2d08c501';
import { OWNED_STREETS } from '../public/js/location-events.js?v=7baa94cd';
import { QUARTERS } from '../public/js/quarter.js?v=337dcce1';
import { TREEHOUSE_QUARTERS } from '../public/js/treehouse.js?v=bcf4a6c8';

const outPath = serverPath('testdata', 'game-street-ids.json');

/** Owners the home ids are made for: the first account, a middling one and the largest a site id reaches here. */
export const SAMPLE_OWNERS = Object.freeze([1, 42, 2147483647]);
/** Floors the game names (neighbours-mp.js towerFloorOf 0-9, houseFloorOf 1-2). */
const TOWER_FLOORS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const HOUSE_FLOORS = [0, 1, 2];

/** { ids: { id: kind } }, ids sorted. */
export function streetIdsData(streets = streetsData()) {
  const ids = {};
  const add = (id, kind) => {
    if (id && !ids[id]) ids[id] = kind;
  };
  const party = new Set(Object.keys(OWNED_STREETS).filter((t) => OWNED_STREETS[t] === 'party'));
  for (const t of streets.streets) if (!streets.refused[t] && !party.has(t)) add(t, 'index');
  // An apartment's and a treehouse's scene has no number whichever is shown; a model home's has its own.
  const roomScenes = ROOM_KINDS.flatMap((kind) => (HOME_KINDS[kind].firstRoom ? [1, HOME_ROOM_MAX].map((n) => homeRoomKey(kind, n)) : [HOME_KINDS[kind].scene]));
  for (const t of [HOME_STREET_TSID, HOME_INTERIOR_TSID, ...roomScenes, ...HOUSE_FLOOR_KEYS, TOWER_HERD, ...HOME_LIVE_STACK_PLACES]) add(t, 'home scene');
  for (const o of SAMPLE_OWNERS) {
    add(homeStreetFor(o, 'street'), 'home');
    for (const f of HOUSE_FLOORS) add(homeStreetFor(o, 'interior', f), 'home');
    for (const f of TOWER_FLOORS) add(homeStreetFor(o, 'tower', f), 'home');
    // R99: the first home's room, a further one's, and the highest a player can be given (home-rooms.js).
    for (const n of [0, 1, HOME_ROOM_MAX]) for (const kind of ROOM_KINDS) if (isRoomOf(kind, n)) add(homeStreetFor(o, kind, n), 'home');
  }
  for (const job of Object.keys(HALL_STREET_JOBS)) add(hallRoomTsid(job), 'hall room');
  for (const job of Object.keys(HALL_STREET_JOBS)) add(libraryTsid(job), 'hall room');
  for (const row of Object.values(HALL_STREET_JOBS)) add(row.tsid, 'group hall');
  for (const t of HALL_ROOM_TSIDS) add(t, 'group hall');
  for (const door of Object.values(HALL_DOORS)) add(hallSceneTsid(door.tsid), 'bureaucratic hall');
  for (const q of [...QUARTERS, ...TREEHOUSE_QUARTERS]) for (const t of [q.parent, ...q.blocks.map((b) => b.tsid)]) add(t, 'quarter');
  return {
    about: 'Every street id the game can send the realtime server in a join, for streetgate_ids_test.go. Generated by tools/build-realtime-street-ids.mjs from the game\'s street index and its home, hall and scene id builders; do not edit by hand.',
    format: 'ids[id] = index | home scene | home | hall room | bureaucratic hall | group hall (a hall street missing from the index) | quarter (a quarter street missing from the index); the server\'s own instances (PARTY_, RACE_, CROWNS_, MAYHEM_, TRAIN_) are minted by the Go test',
    ids: Object.fromEntries(Object.entries(ids).sort(([a], [b]) => a.localeCompare(b))),
  };
}

async function main() {
  requireServer();
  const out = streetIdsData();
  const text = `${JSON.stringify(out)}\n`;
  const counts = {};
  for (const k of Object.values(out.ids)) counts[k] = (counts[k] || 0) + 1;
  const said = Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(', ');
  if (process.argv.includes('--check')) {
    const now = await readFile(outPath, 'utf8').catch(() => '');
    if (now !== text) {
      console.error(`${outPath} is stale: run node tools/build-realtime-street-ids.mjs`);
      process.exit(1);
    }
    console.log(`${outPath} is current (${said})`);
    return;
  }
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, text);
  console.log(`${Object.keys(out.ids).length} ids (${said}) -> ${outPath}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
