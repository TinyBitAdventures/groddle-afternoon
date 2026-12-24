/**
 * Write the rooms rebuilt from players' pictures (public/js/rebuilt-rooms.js;
 * register rows G157 Snowed In and Growing Stuff, G158 Martleby Hare, G159
 * Ethereal Endeavour) as street JSON, list them in assets/streets/index.json, and
 * point the doors that lead in at them: Abbasid River's door_1353965313720,
 * Abbasid Jail's door_1353965060768, Doonboggle Trail's locked
 * door_1343415170600 (Door Key 1) and Rookthills Lay's locked door_1 (Door Key 2).
 * Also Winter Walk and Winter Haven (public/js/winter-walk-streets.js), the
 * two streets the timed Winter Walk route runs on (no doors lead in).
 * Also Louise Pasture Villa (public/js/louise-pasture-villa.js, G371): its
 * EXIT door out to Louise Pasture, and the apartment house, door and sign
 * that lead in, added to Louise Pasture.
 * Also the Interrogation room (public/js/interrogation-room.js, G352): no door
 * leads in or out (the console's teleport brings an administrator in, and the
 * room's own door, run by its feature, takes them back).
 * Also the birthday party room (public/js/birthday-party.js, ours 2026-12-07): the Interrogation
 * room's shell dressed for a party; no door leads in (an administrator's event brings guests in).
 * Also the two skill-quest practice streets (public/js/practice-streets.js, G682),
 * Breezy, EZ Cookin' and Talking 'bout Soil Appreciation: no doors lead in (the
 * quests' starts and the tutorial's EZ Cooking pick move you there).
 * Also the Quarters' blocks (public/js/quarter.js QUARTERS, G1186): Marylpole Mount Quarter,
 * 1100 block on Whipping Cross Crossing, 1200 block on Herring Bone Hatch, and the QUARTER
 * signpost on Marylpole Mount that leads to each; Mien Evoke Quarter, 1100 block, composed from
 * Mien Evoke (composeBlockBase), and the QUARTER signpost on Mien Evoke; Isalan Interval Quarter's
 * 1100, 1200 and 1300 blocks, composed from Isalan Interval, each block's signpost with an arm to each other block (block.links).
 * Also the built Group Halls (public/js/group-hall-street.js, G1312): Archimedes Acres's (job 692,
 * laid on Fanfoot Flare) and Doon Way's (job 697, laid on Verdant Green), each with one signpost
 * back to its lot street (the lot is the way in), and each hall's Community Machine Room behind its
 * hut's door (public/js/group-hall-room.js, GHALLROOM<job>).
 * Also the Apt Tree (public/js/apt-tree.js, report #1203): Apt Tree Lobby behind Abbasid Walkway's
 * door_1353965313742, and Floor 1, Floor 2 and the Basement, reached by the trunks' posts.
 * Also the Large Alakol Model Home (tools/model-home, I441) and its arm on Torpan Cleft's east post.
 * Each door's own connect x/y is kept and snapped to the rebuilt floor. Safe to
 * re-run; run it again after a street re-import or a build-street-navigation.mjs
 * pass.
 *
 *   node tools/build-rebuilt-rooms.mjs          write
 *   node tools/build-rebuilt-rooms.mjs --check  exit 1 if anything is stale
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODEL_HOME_TSID } from '../public/js/model-home.js?v=008ba9cc';
import { buildModelHome } from './model-home/build.mjs';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=e9221d85';
import {
  ABBASID_JAIL_DOOR,
  ABBASID_JAIL_TSID,
  ABBASID_RIVER_DOOR,
  ABBASID_RIVER_TSID,
  DOONBOGGLE_DOOR,
  DOONBOGGLE_TSID,
  ETHEREAL_ARRIVE,
  ETHEREAL_TEMPLATE_TSID,
  ETHEREAL_TSID,
  FOOTLANDS_BALCONY,
  FOOTLANDS_TSID,
  GROWING_STUFF_ARRIVE,
  GROWING_STUFF_TSID,
  MARTLEBY_ARRIVE,
  MARTLEBY_TSID,
  ROOKTHILLS_DOOR,
  ROOKTHILLS_TSID,
  SNOWED_IN_ARRIVE,
  SNOWED_IN_TSID,
  etherealIndexEntry,
  etherealStreet,
  growingStuffIndexEntry,
  growingStuffStreet,
  martlebyIndexEntry,
  martlebyStreet,
  snowedInIndexEntry,
  snowedInStreet,
} from '../public/js/rebuilt-rooms.js?v=b4dafbff';
import {
  WINTER_HAVEN_TSID,
  WINTER_WALK_TSID,
  winterHavenIndexEntry,
  winterHavenStreet,
  winterWalkIndexEntry,
  winterWalkStreet,
} from '../public/js/winter-walk-streets.js?v=bd12ea10';
import {
  HOUSE_GROUND_ART,
  LOUISE_PASTURE_DOOR,
  LOUISE_PASTURE_ENTRY,
  LOUISE_PASTURE_HOUSE,
  LOUISE_PASTURE_SIGN_ID,
  LOUISE_PASTURE_TSID,
  LOUISE_VILLA_ARRIVE,
  LOUISE_VILLA_EXIT_DOOR,
  LOUISE_VILLA_TEMPLATE_TSID,
  LOUISE_VILLA_TSID,
  louisePastureEntry,
  louisePastureHouseSpan,
  louiseVillaIndexEntry,
  louiseVillaStreet,
} from '../public/js/louise-pasture-villa.js?v=1d123f74';
import {
  INTERROGATION_ARRIVE,
  INTERROGATION_TSID,
  interrogationIndexEntry,
  interrogationStreet,
} from '../public/js/interrogation-room.js?v=f621c3b9';
import { BDAY_ARRIVE, BDAY_TSID, birthdayIndexEntry, birthdayStreet } from '../public/js/birthday-party.js?v=2505079e';
import {
  BOG_APARTMENT_BUILDINGS,
  BOG_DOOR_Z_BASE,
  FROUGHTFUL_VILLA_TEMPLATE_TSID,
  bogParentEntry,
  bogVillaStreet,
  froughtfulVillaIndexEntry,
} from '../public/js/bog-apartments.js?v=6451e660';
import { TESTER_LAB_ARRIVE, TESTER_LAB_TSID, testerLabIndexEntry, testerLabStreet } from '../public/js/tester-lab.js?v=d11ea843';
import {
  EVENT_HALL_ARRIVE,
  EVENT_HALL_TSID,
  EVENT_STAFF_ARRIVE,
  EVENT_STAFF_TSID,
  eventHallIndexEntry,
  eventHallStreet,
  eventStaffIndexEntry,
  eventStaffStreet,
} from '../public/js/host-event.js?v=00122777';
import {
  EZ_COOKIN_TSID,
  PRACTICE_FLAMINGO,
  PRACTICE_START,
  SOIL_TSID,
  ezCookinIndexEntry,
  ezCookinStreet,
  soilIndexEntry,
  soilStreet,
} from '../public/js/practice-streets.js?v=35465121';
import {
  QUARTERS,
  QUARTER_PARENT_SIGN_ID,
  apartmentDoorDecos,
  apartmentQuarterField,
  composeBlockBase,
  groundYAt,
  quarterIndexEntry,
  quarterLotHousesFrom,
  quarterSignpost,
  quarterStreet,
} from '../public/js/quarter.js?v=b53308d9';
import { HALL_STREET_JOBS, groupHallIndexEntry, groupHallStreet } from '../public/js/group-hall-street.js?v=22ed396c';
import { HALL_ROOM_ARRIVE, HALL_ROOM_TEMPLATE_TSID, HUT_DOOR, HUT_DOOR_STEP, hallRoomIndexEntry, hallRoomStreet, hutDoor } from '../public/js/group-hall-room.js?v=bd836a40';
import { composeTemplateStreet, walkY } from '../public/js/group-hall-template.js?v=b27cd498';
import {
  ABBASID_WALKWAY_DOOR,
  ABBASID_WALKWAY_TSID,
  APT_TREE_LOBBY_ARRIVE,
  APT_TREE_LOBBY_TSID,
  aptTreeIndexEntry,
  aptTreeStreets,
} from '../public/js/apt-tree.js?v=0f176329';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const streetsDir = join(root, 'public/assets/streets');
const check = process.argv.includes('--check');
const stale = [];

const read = (file) => JSON.parse(readFileSync(join(streetsDir, file), 'utf8'));

function put(file, text) {
  let before = '';
  try {
    before = readFileSync(join(streetsDir, file), 'utf8');
  } catch {
    /* new file */
  }
  if (before === text) return;
  stale.push(file);
  if (!check) writeFileSync(join(streetsDir, file), text);
}

/** The way back lands in front of the entry door (door x/y are the entry street's screen space). */
function inFrontOf(street, doorId) {
  const door = (street.doors || []).find((d) => d.id === doorId);
  if (!door) throw new Error(`${street.label} has no ${doorId}`);
  const xy = { x: door.x + street.bounds.l, y: door.y + street.bounds.t };
  const at = arrivalInTarget(street, xy.x, xy.y);
  if (!at?.snapped) throw new Error(`no floor in front of ${street.label}'s ${doorId}`);
  return { door, xy, arrive: { x: at.x, y: at.y } };
}

/** Point the entry door at the rebuilt room: its own connect x/y, snapped to the room's floor. */
function wireDoor(entry, door, room, expected) {
  if (door.connect?.tsid?.slice(1) !== room.tsid.slice(1)) throw new Error(`${entry.label}'s ${door.id} no longer leads to ${room.label}`);
  if (door.connect.x !== expected.x || door.connect.y !== expected.y) throw new Error(`${entry.label}'s ${door.id} connect moved: ${door.connect.x},${door.connect.y}`);
  const at = arrivalInTarget(room, door.connect.x, door.connect.y);
  if (!at?.snapped) throw new Error(`no floor at ${door.connect.x},${door.connect.y} in ${room.label}`);
  door.connect.street = room.tsid;
  door.connect.arrive = { x: at.x, y: at.y };
}

const indexPath = join(streetsDir, 'index.json');
const index = JSON.parse(readFileSync(indexPath, 'utf8'));
let indexChanged = false;
function indexRow(tsid, row) {
  if (JSON.stringify(index.streets[tsid]) === JSON.stringify(row)) return;
  index.streets[tsid] = row;
  indexChanged = true;
}

// Snowed In, behind Abbasid River's door.
{
  const abbasid = read(`${ABBASID_RIVER_TSID}.json`);
  const { door, xy, arrive } = inFrontOf(abbasid, ABBASID_RIVER_DOOR);
  const room = snowedInStreet({ abbasidArrive: arrive, abbasidXY: xy });
  wireDoor(abbasid, door, room, SNOWED_IN_ARRIVE);
  put(`${SNOWED_IN_TSID}.json`, `${JSON.stringify(room)}\n`);
  put(`${ABBASID_RIVER_TSID}.json`, `${JSON.stringify(abbasid)}\n`);
  indexRow(SNOWED_IN_TSID, snowedInIndexEntry(room));
}

// Ethereal Endeavour, behind Doonboggle Trail's locked door.
{
  const trail = read(`${DOONBOGGLE_TSID}.json`);
  const { door, xy, arrive } = inFrontOf(trail, DOONBOGGLE_DOOR);
  if (!door.is_locked || door.key_id !== 1) throw new Error("Doonboggle Trail's door is no longer locked with Door Key 1");
  const room = etherealStreet(read(`${ETHEREAL_TEMPLATE_TSID}.json`), { doonboggleArrive: arrive, doonboggleXY: xy });
  wireDoor(trail, door, room, ETHEREAL_ARRIVE);
  put(`${ETHEREAL_TSID}.json`, `${JSON.stringify(room)}\n`);
  put(`${DOONBOGGLE_TSID}.json`, `${JSON.stringify(trail)}\n`);
  indexRow(ETHEREAL_TSID, etherealIndexEntry(room));
}

// Martleby Hare, behind Rookthills Lay's locked door; its door lands on Footlands Heath's balcony.
{
  const rook = read(`${ROOKTHILLS_TSID}.json`);
  const door = (rook.doors || []).find((d) => d.id === ROOKTHILLS_DOOR);
  if (!door) throw new Error(`Rookthills Lay has no ${ROOKTHILLS_DOOR}`);
  if (!door.is_locked || door.key_id !== 2) throw new Error("Rookthills Lay's door is no longer locked with Door Key 2");
  const footlands = read(`${FOOTLANDS_TSID}.json`);
  const balcony = arrivalInTarget(footlands, FOOTLANDS_BALCONY.x, FOOTLANDS_BALCONY.y);
  if (!balcony?.snapped) throw new Error("no floor on Footlands Heath's balcony");
  const room = martlebyStreet({ footlandsArrive: { x: balcony.x, y: balcony.y } });
  wireDoor(rook, door, room, MARTLEBY_ARRIVE);
  put(`${MARTLEBY_TSID}.json`, `${JSON.stringify(room)}\n`);
  put(`${ROOKTHILLS_TSID}.json`, `${JSON.stringify(rook)}\n`);
  indexRow(MARTLEBY_TSID, martlebyIndexEntry(room));
}

// Growing Stuff, behind Abbasid Jail's door: Snowed In's hall, out by the lift.
{
  const jail = read(`${ABBASID_JAIL_TSID}.json`);
  const { door, xy, arrive } = inFrontOf(jail, ABBASID_JAIL_DOOR);
  if (door.is_locked || door.key_id) throw new Error("Abbasid Jail's door is no longer an open door");
  const room = growingStuffStreet({ jailArrive: arrive, jailXY: xy });
  wireDoor(jail, door, room, GROWING_STUFF_ARRIVE);
  put(`${GROWING_STUFF_TSID}.json`, `${JSON.stringify(room)}\n`);
  put(`${ABBASID_JAIL_TSID}.json`, `${JSON.stringify(jail)}\n`);
  indexRow(GROWING_STUFF_TSID, growingStuffIndexEntry(room));
}

// The Apt Tree (report #1203), behind Abbasid Walkway's door: the Lobby, then Floor 1, Floor 2 and
// the Basement by the trunks; every trunk post's landing must stand on its street's floor.
{
  const walkway = read(`${ABBASID_WALKWAY_TSID}.json`);
  const { door, xy, arrive } = inFrontOf(walkway, ABBASID_WALKWAY_DOOR);
  if (door.is_locked || door.key_id) throw new Error("Abbasid Walkway's door is no longer an open door");
  const streets = aptTreeStreets({ walkwayArrive: arrive, walkwayXY: xy });
  const byTsid = new Map(streets.map((s) => [s.tsid, s]));
  for (const street of streets) {
    for (const post of street.signposts) {
      for (const c of post.connects) {
        const target = byTsid.get(`G${c.tsid.slice(1)}`);
        const at = target && arrivalInTarget(target, c.arrive.x + target.bounds.l, c.arrive.y + target.bounds.t);
        if (!at?.snapped || at.x !== c.arrive.x || at.y !== c.arrive.y) throw new Error(`${street.label}'s ${post.id} lands off ${c.label}'s floor`);
      }
    }
  }
  const lobby = byTsid.get(APT_TREE_LOBBY_TSID);
  wireDoor(walkway, door, lobby, APT_TREE_LOBBY_ARRIVE);
  for (const street of streets) {
    put(`${street.tsid}.json`, `${JSON.stringify(street)}\n`);
    indexRow(street.tsid, aptTreeIndexEntry(street));
  }
  put(`${ABBASID_WALKWAY_TSID}.json`, `${JSON.stringify(walkway)}\n`);
}

// Winter Walk and Winter Haven: the quest's two instance streets, entered only by the route (js/winter-walk.js).
{
  const walk = winterWalkStreet();
  put(`${WINTER_WALK_TSID}.json`, `${JSON.stringify(walk)}\n`);
  indexRow(WINTER_WALK_TSID, winterWalkIndexEntry(walk));
  const haven = winterHavenStreet();
  put(`${WINTER_HAVEN_TSID}.json`, `${JSON.stringify(haven)}\n`);
  indexRow(WINTER_HAVEN_TSID, winterHavenIndexEntry(haven));
}

// Louise Pasture Villa: out by its EXIT door to Louise Pasture, in by the door and sign added there.
{
  const pasture = read(`${LOUISE_PASTURE_TSID}.json`);
  const E = LOUISE_PASTURE_ENTRY;
  const foot = arrivalInTarget(pasture, E.x, -130);
  if (!foot?.snapped) throw new Error("no floor on Louise Pasture's flat stretch");
  const ground = foot.y + pasture.bounds.t;
  const template = read(`${LOUISE_VILLA_TEMPLATE_TSID}.json`);
  const draft = louiseVillaStreet(template);
  const villaArrive = arrivalInTarget(draft, LOUISE_VILLA_ARRIVE.x, LOUISE_VILLA_ARRIVE.y);
  if (!villaArrive?.snapped) throw new Error('no floor at the villa arrival');
  const mg = pasture.layers.find((l) => l.name === 'middleground');
  const ours = new Set([LOUISE_PASTURE_SIGN_ID, LOUISE_PASTURE_HOUSE.base.id, LOUISE_PASTURE_HOUSE.extension.id]);
  const theirs = mg.decos.filter((d) => !ours.has(d.id));
  const z = 1 + Math.max(...theirs.map((d) => d.z));
  // The house stands in front of the ground strips under it and behind everything else there
  // (flowers, bushes), as on the five tower streets.
  const span = louisePastureHouseSpan();
  const under = theirs.filter((d) => d.x + d.w / 2 > span.l && d.x - d.w / 2 < span.r);
  const houseZ = 1 + Math.max(...under.filter((d) => HOUSE_GROUND_ART.test(d.sprite)).map((d) => d.z));
  const inFront = under.filter((d) => !HOUSE_GROUND_ART.test(d.sprite) && d.z <= houseZ + 1);
  if (inFront.length) throw new Error(`Louise Pasture: ${inFront.map((d) => d.sprite).join(', ')} would draw behind the villa's house`);
  const signFoot = arrivalInTarget(pasture, E.x + E.sign.dx, -130);
  if (!signFoot?.snapped) throw new Error("no floor under the villa's sign");
  const { door, house, sign } = louisePastureEntry(pasture, ground, {
    villaArrive: { x: villaArrive.x, y: villaArrive.y },
    z,
    houseZ,
    signGround: signFoot.y + pasture.bounds.t,
  });
  pasture.doors = [...(pasture.doors || []).filter((d) => d.id !== LOUISE_PASTURE_DOOR), door];
  mg.decos = [...theirs, ...house, sign];
  pasture.stats.doorCount = pasture.doors.length;
  pasture.stats.decoCount = pasture.layers.reduce((n, l) => n + l.decos.length, 0);
  const room = louiseVillaStreet(template, { pastureXY: { x: E.x, y: ground }, pastureArrive: { x: foot.x, y: foot.y } });
  if (!room.doors.some((d) => d.id === LOUISE_VILLA_EXIT_DOOR)) throw new Error('the villa lost its EXIT door');
  if (room.tsid !== LOUISE_VILLA_TSID) throw new Error('villa tsid');
  put(`${LOUISE_VILLA_TSID}.json`, `${JSON.stringify(room)}\n`);
  put(`${LOUISE_PASTURE_TSID}.json`, `${JSON.stringify(pasture)}\n`);
  indexRow(LOUISE_VILLA_TSID, louiseVillaIndexEntry(room));
}

// The Interrogation room: a closed room, its arrival on the floor in the booth.
{
  const room = interrogationStreet();
  const at = arrivalInTarget(room, INTERROGATION_ARRIVE.x, INTERROGATION_ARRIVE.y - 4);
  if (!at?.snapped) throw new Error('no floor under the Interrogation room arrival');
  put(`${INTERROGATION_TSID}.json`, `${JSON.stringify(room)}\n`);
  indexRow(INTERROGATION_TSID, interrogationIndexEntry(room));
}

// The birthday party room: the same shell, its arrival on the floor by the door.
{
  const room = birthdayStreet();
  const at = arrivalInTarget(room, BDAY_ARRIVE.x, BDAY_ARRIVE.y - 4);
  if (!at?.snapped) throw new Error('no floor under the birthday room arrival');
  put(`${BDAY_TSID}.json`, `${JSON.stringify(room)}\n`);
  indexRow(BDAY_TSID, birthdayIndexEntry(room));
}

// The Testers' Lab: widened dark-room hangout for testers (>25 pts) and admins.
{
  const room = testerLabStreet();
  const at = arrivalInTarget(room, TESTER_LAB_ARRIVE.x, TESTER_LAB_ARRIVE.y - 4);
  if (!at?.snapped) throw new Error("no floor under The Testers' Lab arrival");
  put(`${TESTER_LAB_TSID}.json`, `${JSON.stringify(room)}\n`);
  indexRow(TESTER_LAB_TSID, testerLabIndexEntry(room));
}

// Host an Event (Testers' Lab Beta): Staff Room & Party Hall shells (unlisted).
for (const [tsid, arrive, build, row] of [
  [EVENT_STAFF_TSID, EVENT_STAFF_ARRIVE, eventStaffStreet, eventStaffIndexEntry],
  [EVENT_HALL_TSID, EVENT_HALL_ARRIVE, eventHallStreet, eventHallIndexEntry],
]) {
  const room = build();
  const at = arrivalInTarget(room, arrive.x, arrive.y - 4);
  if (!at?.snapped) throw new Error(`no floor under Host an Event room ${tsid} arrival`);
  put(`${tsid}.json`, `${JSON.stringify(room)}\n`);
  indexRow(tsid, row(room));
}

// The practice streets: closed streets, the start (123, -958) falling onto the lane.
for (const [tsid, build, row] of [[EZ_COOKIN_TSID, ezCookinStreet, ezCookinIndexEntry], [SOIL_TSID, soilStreet, soilIndexEntry]]) {
  const street = build();
  // The start falls onto the lane at the flamingo's spot (skillquest_*.js initial_flamingo).
  const at = arrivalInTarget(street, PRACTICE_START.x, PRACTICE_FLAMINGO.y - 4);
  if (!at?.snapped) throw new Error(`no floor under ${street.label}'s start`);
  put(`${tsid}.json`, `${JSON.stringify(street)}\n`);
  indexRow(tsid, row(street));
}

// G1186: each quarter's blocks, in by its parent street's QUARTER signpost, out by each block's own.
for (const quarter of QUARTERS) {
  // An apartment quarter's blocks are a tower's floors: tools/build-tower-floors.mjs writes them.
  if (quarter.style === 'apartment') continue;
  const parent = read(`${quarter.parent}.json`);
  // Probed just over the parent's floor there (Marylpole Mount's lies near -40, Mien Evoke's near -125).
  const probe = (x) => (groundYAt(parent.platforms, x) ?? -36) - 4;
  const signFoot = arrivalInTarget(parent, quarter.parentSignX, probe(quarter.parentSignX));
  if (!signFoot?.snapped) throw new Error(`no floor under ${quarter.parentLabel}'s QUARTER signpost`);
  // The way out lands just right of the QUARTER signpost, as a signpost arrival does.
  const parentArrive = arrivalInTarget(parent, quarter.parentSignX + 90, probe(quarter.parentSignX + 90));
  if (!parentArrive?.snapped) throw new Error(`no floor beside ${quarter.parentLabel}'s QUARTER signpost`);
  const arrives = [];
  const out = { x: parentArrive.x, y: parentArrive.y };
  const templates = new Map(quarter.blocks.map((block) => [block.tsid, block.compose ? composeBlockBase(read(`${block.compose.base}.json`), block) : read(`${block.template}.json`)]));
  // A block's arms to its other blocks (block.links): the way from block A lands on block B just right of
  // B's signpost that leads back to A, as the way in from the parent street does, measured on B as first laid.
  const first = new Map(quarter.blocks.map((block) => [block.tsid, quarterStreet(templates.get(block.tsid), { parentArrive: out, block })]));
  const landing = (to, from) => {
    const room = first.get(to);
    const sign = room.signposts.find((p) => p.connects.some((c) => c.tsid.slice(1) === from.slice(1))) || room.signposts[0];
    const at = arrivalInTarget(room, sign.x + 100, sign.y - 4);
    if (!at?.snapped) throw new Error(`no floor beside ${room.label}'s signpost back to ${from}`);
    return { x: at.x, y: at.y };
  };
  for (const block of quarter.blocks) {
    const linkArrives = Object.fromEntries((block.links || []).map((to) => [to, landing(to, block.tsid)]));
    const room = quarterStreet(templates.get(block.tsid), { parentArrive: out, block, linkArrives });
    const sign = room.signposts[0];
    const blockArrive = arrivalInTarget(room, sign.x + 100, sign.y - 4);
    if (!blockArrive?.snapped) throw new Error(`no floor beside ${room.label}'s signpost`);
    if (room.tsid !== block.tsid) throw new Error('quarter tsid');
    put(`${room.tsid}.json`, `${JSON.stringify(room)}\n`);
    indexRow(room.tsid, quarterIndexEntry(room));
    arrives.push({ x: blockArrive.x, y: blockArrive.y });
  }
  const sign = quarterSignpost({ y: signFoot.y + parent.bounds.t, arrives, quarter });
  parent.signposts = [...parent.signposts.filter((p) => p.id !== QUARTER_PARENT_SIGN_ID), sign];
  parent.stats.signpostCount = parent.signposts.length;
  put(`${quarter.parent}.json`, `${JSON.stringify(parent)}\n`);
}

// Bog Apartments (Austin 2026-12-15 #1324/#1328; expanded 2026-12-21 to Chakra Phool, Jethimadh and Kalavana):
// four hollow Bottletree buildings built from Tiny Speck's archived SM Apartment 01 template (GCR18H2DTFS17FB),
// each entered from its parent street's Bottletree balcony.
{
  const template = read(`${FROUGHTFUL_VILLA_TEMPLATE_TSID}.json`);
  for (const building of BOG_APARTMENT_BUILDINGS) {
    const parent = read(`${building.parent}.json`);
    const parentArrive = arrivalInTarget(parent, building.entry.door.x, building.entry.door.y - 4);
    if (!parentArrive?.snapped) throw new Error(`no floor on ${building.parentLabel} Bottletree balcony`);
    const quarter = apartmentQuarterField(building.tsid);
    if (!quarter) throw new Error(`no apartment quarter for ${building.tsid}`);
    const doorDecos = quarter.lots.flatMap((at, k) => apartmentDoorDecos(at, k, { zBase: BOG_DOOR_Z_BASE }));
    const villa = bogVillaStreet(building, template, { parentArrive: { x: parentArrive.x, y: parentArrive.y }, quarter, doorDecos });
    const villaArrive = arrivalInTarget(villa, building.arrive.x, building.arrive.y - 4);
    if (!villaArrive?.snapped) throw new Error(`no floor inside ${building.name}`);
    for (const spot of quarter.lots) {
      const at = arrivalInTarget(villa, spot.x, spot.ground - 4);
      if (!at?.snapped) throw new Error(`no floor at ${building.name} ${spot.lot}`);
    }
    put(`${building.tsid}.json`, `${JSON.stringify(villa)}\n`);
    indexRow(building.tsid, froughtfulVillaIndexEntry(villa));
    const parentOut = bogParentEntry(building, parent, { villaArrive: { x: villaArrive.x, y: villaArrive.y } });
    put(`${building.parent}.json`, `${JSON.stringify(parentOut)}\n`);
  }
}

// G1312: the built Group Halls (Archimedes Acres's, job 692; Doon Way's, job 697; the eight laid from a
// template, lane hallstreets), in by the lot's verb, out by its signpost.
const templateLayouts = {};
for (const [job, row] of Object.entries(HALL_STREET_JOBS)) {
  const lot = read(`${row.lot}.json`);
  // The way out lands mid-street on the lot street; the game then stands you at the lot (its spot is planned at load).
  // (A template hall's lot street may have no floor near -60 there: its walk line nearest it.)
  const lotArrive = arrivalInTarget(lot, 0, row.compose ? walkY(lot.platforms, 0, -60) ?? -60 : -60);
  if (!lotArrive?.snapped) throw new Error(`no floor mid-street on ${row.lotName}`);
  const same = (a, b) => a?.x === b?.x && a?.y === b?.y;
  const archived = read(`${row.template}.json`);
  // A template hall (js/group-hall-template.js): its places are measured on the template as laid for it,
  // written to js/group-hall-template-layouts.js, and the street laid from them (a first run writes the file).
  let layout = row.layout;
  if (row.compose) {
    const made = composeTemplateStreet(archived, lot, row.compose);
    if (made.street.bounds.l !== -3000 || made.street.bounds.t !== -1000) throw new Error(`${made.template.baseLabel}'s bounds are not the hall streets' (group-hall-street.js STREET_BOUNDS)`);
    const draft = groupHallStreet(archived, job, { lotArrive, backdrop: lot });
    const arrive = made.places.arrive;
    const inside = arrivalInTarget(draft, arrive.x, arrive.y);
    if (!inside?.snapped) throw new Error(`no floor beside ${row.lotName}'s hall's signpost`);
    templateLayouts[job] = { lotOut: { x: lotArrive.x, y: lotArrive.y }, inside: { x: inside.x, y: inside.y }, places: made.places };
    if (!row.layout) continue; // the layouts file is written below; run again to lay the street from it
    layout = row.layout;
  }
  if (!same(lotArrive, row.lotOut)) throw new Error(`HALL_STREET_JOBS[${job}].lotOut is ${lotArrive.x},${lotArrive.y} now`);
  const hall = groupHallStreet(archived, job, { lotArrive: { ...row.lotOut }, backdrop: lot });
  const inside = arrivalInTarget(hall, layout.arrive.x, layout.arrive.y);
  if (!inside?.snapped) throw new Error(`no floor beside ${row.lotName}'s hall's signpost`);
  if (!same(inside, row.inside)) throw new Error(`HALL_STREET_JOBS[${job}].inside is ${inside.x},${inside.y} now`);
  // Its Community Machine Room (js/group-hall-room.js, ours): in by the hut's door, out by the room's.
  const H = layout.hut;
  const stepX = H.x + HUT_DOOR.dx + HUT_DOOR_STEP;
  const outside = arrivalInTarget(hall, stepX, H.y + HUT_DOOR.dy);
  if (!outside?.snapped) throw new Error(`no floor at ${row.lotName}'s hall's hut door`);
  const room = hallRoomStreet(read(`${HALL_ROOM_TEMPLATE_TSID}.json`), job, {
    hallArrive: { x: outside.x, y: outside.y },
    hallXY: { x: outside.x + hall.bounds.l, y: outside.y + hall.bounds.t },
  });
  const roomArrive = arrivalInTarget(room, HALL_ROOM_ARRIVE.x, HALL_ROOM_ARRIVE.y);
  if (!roomArrive?.snapped) throw new Error(`no floor in ${row.lotName}'s hall's machine room`);
  hall.doors = [hutDoor(row, job, { bounds: hall.bounds, roomArrive: { x: roomArrive.x, y: roomArrive.y } })];
  hall.stats.doorCount = hall.doors.length;
  hall.why.room = "Ours: the hut's door (as Middle Valley Clearing's on the same hut) opens on the group's own Community Machine Room (js/group-hall-room.js).";
  put(`${hall.tsid}.json`, `${JSON.stringify(hall)}\n`);
  indexRow(hall.tsid, groupHallIndexEntry(hall));
  put(`${room.tsid}.json`, `${JSON.stringify(room)}\n`);
  indexRow(room.tsid, hallRoomIndexEntry(room));
}

// The Large Alakol Model Home (tools/model-home/build.mjs, which also runs on its own).
{
  const { row, files } = buildModelHome();
  for (const [file, text] of Object.entries(files)) if (file !== 'index.json') put(file, text);
  indexRow(MODEL_HOME_TSID, row);
}

// The template halls' layouts (js/group-hall-template-layouts.js; js/group-hall-street.js reads them).
{
  const file = join(root, 'public/js/group-hall-template-layouts.js');
  const text = `/**\n * Generated by tools/build-rebuilt-rooms.mjs from the hall templates (js/group-hall-template.js) and\n * their archived streets: per hall, where the way out lands on its lot street (lotOut, screen px), where\n * you land inside (inside, screen px) and its places (world px). Do not edit by hand.\n */\nexport const HALL_TEMPLATE_LAYOUTS = Object.freeze(${JSON.stringify(templateLayouts, null, 1)});\n`;
  let before = '';
  try {
    before = readFileSync(file, 'utf8');
  } catch {
    /* new file */
  }
  if (before !== text) {
    stale.push('js/group-hall-template-layouts.js');
    if (!check) writeFileSync(file, text);
  }
}

if (indexChanged) put('index.json', `${JSON.stringify(index, null, 2)}\n`);

// The block lots' houses for the game's home streets (js/quarter-lot-houses.js; quarter.js lotHouseOf): a lot
// holder may pick their lot's house as their house style, on their home street and the lot alike (Austin 2026-12-04/05).
{
  const blocks = {};
  for (const quarter of QUARTERS) if (quarter.style !== 'apartment') for (const b of quarter.blocks) blocks[b.tsid] = read(`${b.tsid}.json`);
  const file = join(root, 'public/js/quarter-lot-houses.js');
  const text = `/**\n * Generated by tools/build-rebuilt-rooms.mjs from the Quarter blocks' street JSON (quarter.lots): each\n * block's lot numbers and the house deco each stands as. Do not edit by hand (js/quarter.js lotHouseOf reads it).\n */\nexport const QUARTER_LOT_HOUSES = Object.freeze(${JSON.stringify(quarterLotHousesFrom(blocks))});\n`;
  let before = '';
  try {
    before = readFileSync(file, 'utf8');
  } catch {
    /* new file */
  }
  if (before !== text) {
    stale.push('js/quarter-lot-houses.js');
    if (!check) writeFileSync(file, text);
  }
}

console.log(`${check ? 'stale' : 'wrote'}: ${stale.length ? stale.join(', ') : 'nothing'}`);
if (check && stale.length) process.exit(1);
