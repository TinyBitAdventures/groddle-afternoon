/**
 * A Group Hall's Community Machine Room (Austin 2026-12-02: "if research is able to uncover enough
 * for us to build something that feels complete, let's do so"). Pure data, rules and the street
 * builder (no Pixi, no DOM): tools/build-rebuilt-rooms.mjs writes each built hall's room beside its
 * street (js/group-hall-street.js HALL_STREET_JOBS), js/machine-rooms.js puts the machines and the
 * Notice Board in it, features/group-hall-street-feature.js keeps everyone but the group's members
 * out, and the realtime server checks every join (groddle-afternoon-server group_hall_streets.go
 * hallStreetJob, the same "GHALLROOM<job, five digits>" names).
 *
 * What survives of Glitch's plan (GameServerJS and Tiny Speck's posts, CC0):
 * - The hall's street held a Community Machine Room hut with its door locked (GlitchAddict's video
 *   PUzIKuL2tPo "New Group Halls", 2011-09-16; reference only): the hall job built it
 *   (job_group_ph3_06.js "Celebratory Soirée" its last phase), and "only group members will be able
 *   to access it -- like your own private country club!" (quest.js:188; locations/inc_pols.js
 *   pols_canEnter 286-349).
 * - Tiny Speck's blog, 2011-06-01: Machine Rooms and Community Gardens are "public, shared versions
 *   of some of the things players will eventually be able to build as private locations in the
 *   still-to-come Group Halls". Group Halls never came, so no private room survives.
 * - The public rooms do: the Meadow Community Machine Room (GCR101Q98A12EHH, archived geometry,
 *   bldg_int_machine.swf, the template every community machine room shares; js/forest-machine-room.js)
 *   held a Woodworker, two Blockmakers, a Fuelmaker, a Metal Machine and a Notice Board
 *   (LCR101Q98A12EHH.xml objrefs; js/machine-rooms.js places them), and a machine there paid the
 *   Altar bonus (machine_base isInCraftingAltar, blockmaker.js:846, the sign's "5%").
 * - The hut's door: Middle Valley Clearing's door_1304704230037 (GLI23FELDHD1O3C.xml), the
 *   door_asset_community_machine_room_ext art 92 px left of the hut's middle and 27 px above its foot,
 *   is how Tiny Speck put a door on that hut.
 *
 * Ours (inventions: group-hall-machine-room):
 * - The room itself: the Meadow room's geometry, its machines where they stand there and its Notice
 *   Board, as each hall's own, for the group's members only. Since I415 (Austin 2026-12-11) members
 *   come in through the Hall Room's door to it and its Exit goes back there
 *   (features/group-hall-social-feature.js); the doors' street data below (the hut's door in, the
 *   arched door out to the hall's street) is the way for a hall with no Hall Room. Its machines pay
 *   the public rooms' Altar bonus, and anyone in the room uses them as in a public room.
 * - The street id "GHALLROOM<job, five digits>" (no such location was ever made).
 * - The board starts empty (no notice of the remake's own is pinned there).
 */

import { HALL_STREET_JOBS } from './group-hall-street.js?v=0306700d';

/** The room every community machine room shares (the Meadow room's archived geometry). */
export const HALL_ROOM_TEMPLATE_TSID = 'GCR101Q98A12EHH';
export const HALL_ROOM_LABEL = 'Community Machine Room';
/** "GHALLROOM00692": one per built hall (the server derives the same, group_hall_streets.go). */
export const HALL_ROOM_PREFIX = 'HALLROOM';
export const HALL_ROOM_DOOR_ID = 'door_group_hall_room';
export const HALL_ROOM_EXIT_ID = 'door_group_hall_room_exit';

/** Middle Valley Clearing's door on the same hut (GLI23FELDHD1O3C.xml door_1304704230037, its deco at 1594,-85). */
export const HUT_DOOR = Object.freeze({ dx: -92, dy: -27, w: 118, h: 151, sprite: 'door_asset_community_machine_room_ext' });
/** Where you land inside (world): the Clearing door's connect into the Forest room, in front of the way out. */
export const HALL_ROOM_ARRIVE = Object.freeze({ x: 522, y: -150 });
/** Where you land outside (world, beside the hut's door, on the hall's walk). */
export const HUT_DOOR_STEP = 40;

/** The job id padded to five digits, so the id is a TSID's 13 to 15 characters (zone.schema.json). */
export const hallRoomTsid = (job) => `G${HALL_ROOM_PREFIX}${String(job || '').padStart(5, '0')}`;

/** The hall job whose room this is (G or L prefix; '' for any other street, or a hall with no street). */
export function hallRoomJob(tsid) {
  const t = String(tsid || '');
  if (t.length < 2 || !t.slice(1).startsWith(HALL_ROOM_PREFIX)) return '';
  const digits = t.slice(1 + HALL_ROOM_PREFIX.length);
  if (!/^\d{5}$/.test(digits)) return '';
  const job = String(Number(digits));
  return HALL_STREET_JOBS[job] ? job : '';
}

/** Every built hall's room, by job. */
export const HALL_ROOM_TSIDS = Object.freeze(Object.keys(HALL_STREET_JOBS).map(hallRoomTsid));

/** The hall street's door on the hut (screen space, as doors are), into the room. */
export function hutDoor(hall, jobId, { bounds, roomArrive }) {
  const H = hall.layout.hut;
  const room = hallRoomTsid(jobId);
  return {
    id: HALL_ROOM_DOOR_ID,
    x: H.x + HUT_DOOR.dx - bounds.l,
    y: H.y + HUT_DOOR.dy - bounds.t,
    w: HUT_DOOR.w,
    h: HUT_DOOR.h,
    sprite: HUT_DOOR.sprite,
    key_id: 0,
    requires_level: 0,
    is_locked: false,
    hidden: false,
    connect: {
      tsid: `L${room.slice(1)}`,
      label: HALL_ROOM_LABEL,
      street: room,
      x: HALL_ROOM_ARRIVE.x,
      y: HALL_ROOM_ARRIVE.y,
      hub_id: hall.hubId,
      arrive: { ...roomArrive },
    },
  };
}

const clone = (v) => JSON.parse(JSON.stringify(v));

/**
 * The room's street JSON, from the Meadow room's: its art, floor, walls and its one door, which
 * leads back out to the hall's street in front of the hut (`hallArrive`, the hall's screen space;
 * `hallXY`, its world).
 */
export function hallRoomStreet(template, jobId, { hallArrive, hallXY }) {
  const hall = HALL_STREET_JOBS[String(jobId)];
  if (!hall) throw new Error(`hall ${jobId} has no street`);
  if (!template || String(template.tsid) !== HALL_ROOM_TEMPLATE_TSID) throw new Error(`template must be ${HALL_ROOM_TEMPLATE_TSID}`);
  const way = (template.doors || [])[0];
  if (!way || template.doors.length !== 1) throw new Error('the template room has one door');
  const tsid = hallRoomTsid(jobId);
  const doors = [{
    ...clone(way),
    id: HALL_ROOM_EXIT_ID,
    connect: {
      tsid: `L${hall.tsid.slice(1)}`,
      label: 'A Group Hall',
      street: hall.tsid,
      x: hallXY.x,
      y: hallXY.y,
      hub_id: hall.hubId,
      arrive: { ...hallArrive },
    },
  }];
  const platforms = clone(template.platforms);
  const barriers = clone(template.barriers || []);
  const layers = clone(template.layers);
  return {
    source: `reconstruction (ours): ${hall.lotName}'s Group Hall's Community Machine Room; Glitch locked the hut and never built its room. Geometry and art copied from the Meadow Community Machine Room (GCR101Q98A12EHH, tinyspeck/glitch-locations locations-xml.zip, CC0), the template every community machine room shares`,
    reconstructed: true,
    template: HALL_ROOM_TEMPLATE_TSID,
    tsid,
    label: HALL_ROOM_LABEL,
    hubId: hall.hubId,
    hubName: hall.hubName,
    swf_file: template.swf_file,
    bounds: { ...template.bounds },
    platforms,
    layers,
    signposts: [],
    doors,
    barriers,
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount: layers.reduce((n, l) => n + (l.decos?.length || 0), 0),
      signpostCount: 0,
      doorCount: doors.length,
      ladderCount: 0,
      barrierCount: barriers.length,
    },
    gradient: { ...template.gradient },
    why: {
      street: "Ours: Tiny Speck's 2011-06-01 post names private Machine Rooms as what Group Halls would hold; the hall's hut stood locked (video PUzIKuL2tPo).",
      geometry: 'The Meadow Community Machine Room as archived (bldg_int_machine.swf, the template of every community machine room).',
      held: "The Meadow room's machines and Notice Board (LCR101Q98A12EHH.xml objrefs), placed by js/machine-rooms.js as there.",
      entry: "The hut's door (Middle Valley Clearing's door on the same hut), for the group's members only (inc_pols.js pols_canEnter 286-349).",
      wayOut: "The room's door on the right wall, back to the hall's street in front of the hut.",
    },
  };
}

export const hallRoomIndexEntry = (street) => ({
  label: street.label,
  file: `assets/streets/${street.tsid}.json`,
  hubId: street.hubId,
  hubName: street.hubName,
  platforms: street.platforms.length,
  decos: street.stats.decoCount,
  reconstructed: true,
});

/** The ecology row a machine room carries: indoors, nothing spawned, no quoins. */
export function hallRoomEcology(tsid) {
  const job = hallRoomJob(tsid);
  if (!job) return null;
  return { label: HALL_ROOM_LABEL, sourceTsid: `L${hallRoomTsid(job).slice(1)}`, counts: {}, interior: true, interiorWhy: 'a Group Hall\'s machine room (ours)', quoins: 0, reconstructed: true };
}
