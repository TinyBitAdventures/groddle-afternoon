/**
 * Street hubs (register G184): every imported street's hub in
 * assets/streets/index.json, and in its street JSON, is the hub of its own
 * location object (L<id>.xml game_object hubid in Tiny Speck's
 * locations-xml.zip), which GSJS inc_data_maps_prod.js maps_get_streets()
 * lists it under. The importer used to take the first signpost target's hub,
 * which on 82 border streets was a neighbour's (Louise Pasture got Ix).
 * build-street-names.mjs writes the hubs; run it after a reimport.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, openSync, readSync, closeSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { convertLocationXml } from '../public/js/location-xml.js?v=cf8168ae';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=e3313d1f';
import { ARCADE_COTTAGES, MODEL_HOMES, modelHome } from '../public/js/model-home.js?v=1c3fabc7';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCATIONS = join(ROOT, '../streets/mnt/stos/location_data');
const GSJS = join(ROOT, '../glitch-GameServerJS');
const index = JSON.parse(readFileSync(join(ROOT, 'public/assets/streets/index.json'), 'utf8')).streets;

const sandbox = { config: {}, log: { info() {}, error() {} } };
vm.runInNewContext(
  `${readFileSync(join(GSJS, 'inc_data_maps_prod.js'), 'utf8')}\nthis.streets = maps_get_streets(); this.hubs = maps_get_hubs();`,
  sandbox
);
/** street id without its G/L prefix -> every hub maps_get_streets() lists it under */
const mapHubs = new Map();
for (const hubs of Object.values(sandbox.streets)) {
  for (const [hub, streets] of Object.entries(hubs)) {
    for (const tsid of Object.keys(streets)) {
      const key = tsid.slice(1);
      if (!mapHubs.has(key)) mapHubs.set(key, []);
      mapHubs.get(key).push(hub);
    }
  }
}

function ownHub(key) {
  const path = join(LOCATIONS, `L${key}.xml`);
  if (!existsSync(path)) return null;
  const fd = openSync(path, 'r');
  const buf = Buffer.alloc(1024);
  const n = readSync(fd, buf, 0, 1024, 0);
  closeSync(fd);
  return buf.subarray(0, n).toString('utf8').match(/<game_object\b[^>]*\bhubid="(\d+)"/)?.[1] ?? null;
}

// Tiny Speck's streets: a published zone's (GZ, spec 11) have no location XML and no map-data hub.
const rows = Object.entries(index).filter(([tsid]) => !/^[GL]Z/.test(tsid)).map(([tsid, meta]) => {
  const key = tsid.slice(1);
  return { tsid, meta, own: ownHub(key), maps: mapHubs.get(key) || [] };
});

test('every street on the map lists has its own location hub, which the map data agrees with', () => {
  const live = rows.filter((r) => r.own && r.maps.length);
  assert.equal(live.length, 1368);
  const wrong = [];
  for (const r of live) {
    assert.deepEqual(r.maps, [r.own], `${r.tsid} listed under one hub, its own`);
    if (r.meta.hubId !== r.own) wrong.push(`${r.tsid} ${r.meta.label}: index ${r.meta.hubId}, own ${r.own}`);
    assert.equal(r.meta.hubName, sandbox.hubs[r.own].name, `${r.tsid} hub name`);
  }
  assert.deepEqual(wrong, []);
});

test('rebuilt rooms (no location XML) keep a hub the map data lists them under', () => {
  const rebuilt = rows.filter((r) => !r.own);
  assert.equal(rebuilt.length, 122 + MODEL_HOMES.length + ARCADE_COTTAGES.length - 1); // + Pasha's Place Treehouses' tall 3100 block (2027-01-01) // + Snowfall Quarter's 1100 and 1200 blocks (2027-01-01), + Gregarious Towers' floor 4 and the winter model street (2026-12-31), + Doon Way Treehouses 1400 (2026-12-30), + Isalan Interval 1500 (2026-12-30), + Tii Street Treehouses 1400 (2026-12-30), + Alakol Estates 1200 and 2200 blocks (2026-12-29), + Marylpole Mount 1300, Mien Evoke 1200, Isalan Interval 1400, Pasha's Place Treehouses 1200, Vuos Bosca Treehouses 1200 (2026-12-28), + Alakol Estates 1100 and 2100 blocks (2026-12-27), + the model homes (I441), + Tii Street Treehouses' 1200 and 1300 blocks (2026-12-23), + Amerran, Oulanka and Coci Villa Apartments and Vuos Bosca Treehouses' block (2026-12-21), + The Testers' Lab (GIFTESTERSLAB01, hub 67), Host an Event Party Hall & Event Room (GIEVENTHALL0001, GIEVENTSTAFF001, hub 67), Froughtful Villa Apartments (GQF0100000001, hub 63), + Apt Tree Lobby, Floor 1, Floor 2 and Basement (apttree1203 2026-12-12, hub 143, on its map list), + Isalan Interval Quarter's 1300 block (2026-12-08, hub 76), + the other three treehouse quarters' blocks (lane treeq, 2026-12-08, hub 56), + Isalan Interval Quarter's 1200 block (2026-12-07, hub 76), + the eight template halls' streets and their machine rooms (G1312, lane hallstreets: their lot street's hub), + the birthday party room (GIFBDAYPARTY001, hub 67), + Doon Way Treehouses' 1200 and 1300 blocks (treemore, hub 56), + Doon Way Treehouses' block (GTRDW1100BLOCK1, Doon Way's hub), + Isalan Interval Quarter's block (G1186, hub 76), + the two Group Halls' machine rooms (GHALLROOM00692/697, their hall's hub), Doon Way's Group Hall (G1312, hub 56), Archimedes Acres's Group Hall (G1312, hub 58), Marylpole Mount Quarter's two blocks (G1186, hub 58), Mien Evoke Quarter's block (G1186, hub 75), the two practice streets (G682, hub 132 Skill Quests), the Interrogation room (G352), Louise Pasture Villa (G371), Snowed In, Ethereal Endeavour, Martleby Hare, Growing Stuff (G157-G159), Winter Walk, Winter Haven, the 15 abandoned-tower floors (G144)
  // The abandoned towers' floors were quarter streets, never on a map list: they keep their lobby's hub.
  const floors = rebuilt.filter((r) => r.meta.internalLabel === `Abandoned ${r.meta.label}` && /, floor \d$/.test(r.meta.label));
  assert.equal(floors.length, 16);
  for (const r of floors) assert.deepEqual(r.maps, [], `${r.tsid} ${r.meta.label}`);
  // G1186: a Quarter's blocks were made at run time and never on a map list either (groups/quarter.js): its parent's hub.
  const blocks = rebuilt.filter((r) => /(Quarter|Treehouses|Estates), \d+ block$/.test(r.meta.label));
  assert.equal(blocks.length, 30); // + Pasha's Place Treehouses' tall 3100 block (2027-01-01) // + Snowfall Quarter's 1100 and 1200 blocks (2027-01-01), + Doon Way Treehouses' 1400 (2026-12-30), + Isalan Interval 1500 (2026-12-30), + Tii Street Treehouses' 1400 (2026-12-30), + Alakol Estates 1200 and 2200 blocks (2026-12-29), + 5 blocks (2026-12-28: MM1300, ME1200, II1400, PP1200, VB1200), + Alakol Estates' 1100 and 2100 blocks (hub 76, 2026-12-27), + Tii Street Treehouses' 1200 and 1300 (2026-12-23), + Vuos Bosca Treehouses' (hub 75, 2026-12-21), + Isalan Interval Quarter's 1300 block (hub 76, 2026-12-08), + Pasha's Place, Fairgower Lane and Tii Street Treehouses' (hub 56, lane treeq), + Isalan Interval Quarter's 1200 block (hub 76, 2026-12-07), + Isalan Interval Quarter's (hub 76), + Doon Way Treehouses' three (hub 56)
  for (const r of blocks) assert.deepEqual(r.maps, [], `${r.tsid} ${r.meta.label}`);
  // G1312: a group hall's street was made beforehand and kept locked, never on a map list: its lot street's hub.
  const hallHub = Object.fromEntries(Object.entries(HALL_STREET_JOBS).flatMap(([job, h]) => [[h.tsid, h.hubId], [`GHALLROOM00${job}`, h.hubId]]));
  const halls = rebuilt.filter((r) => hallHub[r.tsid]);
  assert.equal(halls.length, 20);
  assert.deepEqual(halls.filter((r) => /GA51318|00692/.test(r.tsid)).map((r) => r.meta.hubId), ['58', '58']);
  for (const r of halls) assert.deepEqual([r.maps, r.meta.hubId], [[], hallHub[r.tsid]], `${r.tsid} ${r.meta.label}`);
  // The birthday party room (ours, 2026-12-07) is the Interrogation room's shell, entered only by the event, never on a map list: hub 67, the staff room's.
  const party = rebuilt.filter((r) => r.tsid === 'GIFBDAYPARTY001');
  assert.equal(party.length, 1);
  for (const r of party) assert.deepEqual([r.maps, r.meta.hubId], [[], '67'], `${r.tsid} ${r.meta.label}`);
  // Our own non-map rooms (The Testers' Lab and Host an Event rooms: hub 67) and Froughtful Villa Apartments (hub 63).
  const ours67 = rebuilt.filter((r) => ['GIFTESTERSLAB01', 'GIEVENTHALL0001', 'GIEVENTSTAFF001'].includes(r.tsid));
  assert.equal(ours67.length, 3);
  for (const r of ours67) assert.deepEqual([r.maps, r.meta.hubId], [[], '67'], `${r.tsid} ${r.meta.label}`);
  const bogApt = rebuilt.filter((r) => /^GQF0\d00000001$/.test(r.tsid)); // + Amerran, Oulanka and Coci Villas (2026-12-21)
  assert.equal(bogApt.length, 4);
  for (const r of bogApt) assert.deepEqual([r.maps, r.meta.hubId], [[], { GQF0100000001: '63', GQF0200000001: '72', GQF0300000001: '71', GQF0400000001: '99' }[r.tsid]], `${r.tsid} ${r.meta.label}`);
  // I441: Glitch listed its home templates apart from its regions (hubs 55, 87, 94 and 103 of inc_data_maps_prod.js), but for
  // Alakol's two model homes. A model home stands in the region whose Map shows its card, or in the Lab's hub.
  const homes = rebuilt.filter((r) => modelHome(r.tsid));
  assert.equal(homes.length, MODEL_HOMES.length + ARCADE_COTTAGES.length);
  for (const r of homes) {
    assert.equal(r.meta.hubId, /^GM5NOWHOME/.test(r.tsid) ? '67' : modelHome(r.tsid).hubId, `${r.tsid} ${r.meta.label}`);
    // The winter four are ours, never on a map list.
    if (/^GM5NOW(?:HOME|MODEL)/.test(r.tsid)) assert.deepEqual(r.maps, [], `${r.tsid} ${r.meta.label}`);
    else assert.ok(r.maps.length === 1 && [r.meta.hubId, '55', '87', '94', '103'].includes(r.maps[0]), `${r.tsid} ${r.meta.label}: ${r.maps}`);
  }
  // Their street is ours too, in the region of the street that leads to it.
  const show = rebuilt.filter((r) => r.tsid === 'GM5NOWMODELST01');
  assert.deepEqual(show.map((r) => [r.maps, r.meta.hubId]), [[[], modelHome('GM5NOWMODEL0001').hubId]]);
  for (const r of rebuilt.filter((x) => !show.includes(x) && !homes.includes(x) && !floors.includes(x) && !blocks.includes(x) && !halls.includes(x) && !party.includes(x) && !ours67.includes(x) && !bogApt.includes(x))) assert.deepEqual(r.maps, [r.meta.hubId], `${r.tsid} ${r.meta.label}`);
});

test('instance copies off the map lists carry their own hub or none (follow-up row)', () => {
  const copies = rows.filter((r) => r.own && !r.maps.length);
  assert.equal(copies.length, 54);
  for (const r of copies) assert.ok(['', r.own].includes(r.meta.hubId), `${r.tsid} ${r.meta.label}: ${r.meta.hubId}`);
  // 21 had none; the three hubless "And so it begins..." copies now take their own hub 52, as the other 33 (#1211 follow-up).
  assert.equal(copies.filter((r) => r.meta.hubId === '').length, 18);
});

test('a street JSON that carries a hub carries the index hub', () => {
  for (const { tsid, meta } of rows) {
    const path = join(ROOT, 'public', meta.file);
    if (!existsSync(path)) continue;
    const street = JSON.parse(readFileSync(path, 'utf8'));
    if (street.hubId == null) continue;
    assert.equal(String(street.hubId), meta.hubId, `${tsid} ${meta.label}`);
    assert.equal(street.hubName, meta.hubName, `${tsid} ${meta.label}`);
  }
});

test('the corrected border streets', () => {
  const hub = (tsid) => `${index[tsid].hubName} (${index[tsid].hubId})`;
  assert.equal(hub('GLIFIG7BP8G1MU9'), 'Groddle Meadow (58)'); // Louise Pasture, was Ix
  assert.equal(hub('GCR13M5UQEM15TA'), 'Groddle Forest (56)'); // Ferncaster End, was Shimla Mirch
  assert.equal(hub('GA5KKVRDKAT2EA2'), 'Sura (121)'); // Shinso Ello, was Jethimadh
  assert.equal(hub('GIF2IUQJQ571TFL'), 'Uralia (51)'); // Eastern Approach, was Ilmenskie Caverns
});

test('the converter takes the own hub over the first signpost guess', () => {
  const xml = readFileSync(join(LOCATIONS, 'GLIFIG7BP8G1MU9.xml'), 'utf8');
  assert.equal(convertLocationXml(xml, {}).hubId, '27'); // first signpost: Ix
  assert.equal(convertLocationXml(xml, { 58: 'Groddle Meadow' }, { hubId: '58' }).hubId, '58');
  assert.equal(convertLocationXml(xml, { 58: 'Groddle Meadow' }, { hubId: '58' }).hubName, 'Groddle Meadow');
});

test('build-street-names.mjs --check: index and street JSON are current', () => {
  execFileSync(process.execPath, [join(ROOT, 'build-street-names.mjs'), '--check'], { cwd: ROOT, stdio: 'pipe' });
});
