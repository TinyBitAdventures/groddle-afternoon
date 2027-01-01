/**
 * Group Hall upgrades (Austin 2026-12-02: "Let's build it"): once a group owns its hall, it builds the
 * hall up with group projects at the hall, a Community Garden first and then a Mining Area. Pure
 * data and rules (no Pixi, no DOM): features/street-jobs-feature.js runs them as projects (the
 * realtime server's projects.go kind "hallup"), features/group-hall-street-feature.js plans the hall
 * street from the level built, the realtime server shares the garden's plots (gardens.go) and the
 * rocks (objects.go) with the members on the street.
 *
 * What Tiny Speck said (reference for the shape; all of this is ours: inventions group-hall-upgrades):
 * - quests/quest.js 1866-1870: a job of type 4 is "Group Hall expansion!", its effect left empty.
 * - Tiny Speck's blog, 2011-06-01: Machine Rooms and Community Gardens are "public, shared versions
 *   of some of the things players will eventually be able to build as private locations in the
 *   still-to-come Group Halls".
 * - Stoot Barfield, quoted on the forums (players' quotes, glitch.com/forum, Wayback): "mining areas
 *   inside group halls are on the drawing board" (ideas/8178, 2011); work "mostly to support
 *   group-owned locations and building upgrading/customization", with "new kinds of projects for
 *   upgrades, different flexible house frames which can be extended" (general/10599).
 *
 * The projects (ours): each is one phase of the job classes Tiny Speck wrote for group halls
 * (catalog.halls.classes), at the halls' own divisor, so an upgrade costs about half a hall's build
 * and needs no claim currants and no clock:
 * - garden: job_group_ph4_01c "Plant and Certify" (Barnacle Talc, Peat, Urth Blocks, Fertilidust:
 *   the gardening one), then one crop bed on the hall street, its plots shared by the members as a
 *   public garden's are (js/shared-gardens.js).
 * - mining: job_group_ph1_02 "Lay the Turf" (Metal Rock, Urth Blocks, Barnacle Talc: the digging one),
 *   after the garden, then four rocks (two Metal, a Dullite, a Beryl) mined as any street's rocks are.
 * Who may build: the founder or an officer starts each one (HALL_UPGRADE_TEXT, stage 1), then whoever
 * stands on the hall street, which is only the group's members (the hall's gate), puts things in. A
 * hall left out of OPEN_HALL_STREETS has no street, so no upgrade.
 */

import { HALL_STREET_JOBS, hallStreetJob } from './group-hall-street.js?v=e3313d1f';

/** The upgrades in the order they are built (each needs the one before). */
export const HALL_UPGRADES = Object.freeze([
  Object.freeze({
    key: 'garden',
    level: 1,
    classTsid: 'job_group_ph4_01c',
    title: 'Plant a Community Garden',
    desc: "Plant a Community Garden beside your Group Hall: a crop bed every member can tend, as the public gardens are. The hall grows into a clubhouse.",
    counts: Object.freeze({ garden: 1 }),
  }),
  Object.freeze({
    key: 'mining',
    level: 2,
    classTsid: 'job_group_ph1_02',
    title: 'Open a Mining Area',
    desc: "Open a Mining Area at your Group Hall: four rocks for the members to mine, as any street's rocks are. The hall grows into a mansion.",
    counts: Object.freeze({ rock_metal_1: 2, rock_dullite_1: 1, rock_beryl_1: 1 }),
  }),
]);

/**
 * The Library (ours, idea I408, Austin 2026-12-10/11; js/group-hall-library.js has its room, shelves and
 * Annex): an upgrade any built hall can start at any level, beside the hall rather than on it. It needs no
 * upgrade before it (`after` ''), and `side` keeps it out of the hall's levels (hallLevel walks HALL_UPGRADES
 * only; the realtime server's upgradeOn skips a side project), so the garden, the rocks and the hall
 * building stay as the levels have them. Its one phase is job_group_ph2_04 "Engineer and Build" (Urth
 * Blocks, Metal Rock, Planks, then tinkering: the building one) at the halls' divisor, as the others are.
 * Its cost, and that it is one phase, are a default for Austin to rule on (the lane's report).
 */
export const HALL_LIBRARY = Object.freeze({
  key: 'library',
  side: true,
  classTsid: 'job_group_ph2_04',
  title: 'Build a Library',
  desc: "Build a Library beside your Group Hall: a reading room with three tall bookcases, room for 180 books, sixty in each, and a Library Annex on the hall street in place of the Bookcase. The Bookcase's books go onto its first shelves.",
});

/** Every hall upgrade by key: the levels' and the Library. */
export const HALL_UPGRADE_KEYS = Object.freeze([...HALL_UPGRADES.map((u) => u.key), HALL_LIBRARY.key]);

/**
 * Who decides (Austin 2026-12-07, stage 1): the group's founder (its administrator) or an officer
 * starts each upgrade (the site's POST groddle/v1/halls/{group}/upgrade, the realtime server's
 * hall_upgrade_start); then every member puts things in. Until then its row says begun false and
 * the project takes nothing. Words ours.
 */
export const HALL_UPGRADE_TEXT = Object.freeze({
  locked: "Your group's administrator or an officer starts the hall's next project.",
  start: 'Start this project',
  starting: 'Starting...',
  started: 'Started! Every member can put things in now.',
  // Lane libfind: a hall project opened away from its street (the Hall Room's bar) shows how it stands.
  atBoard: "Things go in at the hall's project board, by the Bookcase on the hall street.",
});

/** Has a hall upgrade's row been started (begun false only before the founder or an officer starts it)? */
export const hallUpgradeBegun = (row) => row?.begun !== false;

/** The project id of hall `job`'s upgrade `key` ("hall692-garden"). */
export const hallUpgradeId = (job, key) => `hall${String(job)}-${key}`;

const UPGRADE_ID = /^hall(\d{1,6})-([a-z]+)$/;

/** { job, upgrade } of an upgrade's project id, or null. */
export function hallUpgradeOf(jobId) {
  const m = UPGRADE_ID.exec(String(jobId || ''));
  if (!m || !HALL_STREET_JOBS[m[1]]) return null;
  const upgrade = [...HALL_UPGRADES, HALL_LIBRARY].find((u) => u.key === m[2]);
  return upgrade ? { job: m[1], upgrade } : null;
}

/**
 * The upgrade projects as catalog jobs (kind 'hallup'), offered on each built hall's street, for
 * js/street-jobs-mp.js mergeHalls and tools/build-realtime-projects.mjs.
 */
export function hallUpgradeJobs() {
  const out = {};
  for (const [job, hall] of Object.entries(HALL_STREET_JOBS)) {
    let after = '';
    for (const u of HALL_UPGRADES) {
      const id = hallUpgradeId(job, u.key);
      out[id] = {
        kind: 'hallup',
        street: hall.tsid,
        label: 'A Group Hall',
        hub: hall.hubName,
        hubId: hall.hubId,
        connecting: [hall.tsid],
        hall: job,
        upgrade: u.key,
        level: u.level,
        after,
        title: u.title,
        desc: u.desc,
        phases: [{ classTsid: u.classTsid, order: 1, delaySeconds: 0, label: u.title }],
      };
      after = id;
    }
    // The Library: offered from the start, beside the hall (HALL_LIBRARY).
    const L = HALL_LIBRARY;
    out[hallUpgradeId(job, L.key)] = {
      kind: 'hallup',
      street: hall.tsid,
      label: 'A Group Hall',
      hub: hall.hubName,
      hubId: hall.hubId,
      connecting: [hall.tsid],
      hall: job,
      upgrade: L.key,
      side: true,
      after: '',
      title: L.title,
      desc: L.desc,
      phases: [{ classTsid: L.classTsid, order: 1, delaySeconds: 0, label: L.title }],
    };
  }
  return out;
}

/** Is hall `job`'s Library built (`done(id)` true when a project is finished)? */
export const hallLibraryBuilt = (job, done) => Boolean(done(hallUpgradeId(job, HALL_LIBRARY.key)));

/** How far hall `job` is built up: the upgrades done in order (`done(id)` true when finished). */
export function hallLevel(job, done) {
  let level = 0;
  for (const u of HALL_UPGRADES) {
    if (!done(hallUpgradeId(job, u.key))) break;
    level = u.level;
  }
  return level;
}

/** The ecology counts a hall street has at `level`: nothing at 0, the garden, then the rocks too. */
export function hallUpgradeCounts(level) {
  const counts = {};
  for (const u of HALL_UPGRADES) {
    if (u.level > level) break;
    for (const [cls, n] of Object.entries(u.counts)) counts[cls] = (counts[cls] || 0) + n;
  }
  return counts;
}

/** The option the server names a hall street's built upgrade by (projects.go upgradeOn): '' at 0. */
export const hallUpgradeOption = (level) => HALL_UPGRADES.find((u) => u.level === level)?.key || '';

/* ------------------------------------------------------------------ */
/* The hall building grows with the group (Austin 2026-12-02, ours)     */
/* ------------------------------------------------------------------ */

/**
 * The hall building at each level: the Community Machine Room hut while the hall is new (the video's),
 * then Tiny Speck's group hall placeholders (CC0, bldg_ext_apt.swf's group_hall_*_placeholder_bea1,
 * rendered at 2x and 3x by the deco pipeline; Children of Ur's coU-decos copy matched them: a shack, a
 * clubhouse and a mansion drawn for the halls that never came): the clubhouse once the Community Garden is built, the mansion once the Mining Area is. The
 * building is the door into the group's Community Machine Room (js/group-hall-room.js), as a POL
 * house's art is its door (door_asset_house_*). The shack is left out: the hut stands for the start.
 * The Organization levels' member caps (11, 25, 80) are not used: a hall holds any number of members.
 * w and h are the placed size (the 2x PNG's half); foot is how far above the art's bottom its floor
 * line is (the clubhouse's porch step, the mansion's hedge bed), which stands HALL_SETBACK behind the walk.
 */
export const HALL_BUILDINGS = Object.freeze({
  1: Object.freeze({ sprite: 'group_hall_clubhouse_placeholder_bea1', w: 654, h: 498, foot: 30, name: 'clubhouse' }),
  2: Object.freeze({ sprite: 'group_hall_mansion_placeholder_bea1', w: 733, h: 700, foot: 6, name: 'mansion' }),
});
/**
 * How far behind the walk line a building's floor line stands, as the lot's (group-hall-lot
 * LOT_BUILDING_SETBACK, where Tiny Speck's measures are): the path shows between a player's feet and
 * the wall. It stood 6 px into the ground before, the wall's foot under the players' feet.
 */
export const HALL_SETBACK = 24;

/**
 * The Forest halls' own buildings (ours, inventions hall-forest-buildings: Grok Bot's job 13, research/
 * art-briefs/hall-buildings-2026-12-08, CC0 1.0, tools/hall-art2/build.py): the shack, the clubhouse
 * and the mansion redrawn in Groddle Forest's logs, river stone and moss at the placeholders' size,
 * for the halls whose lot is in Groddle Forest (hub 56: Doon Way's and the four Forest template
 * halls). The Meadow halls have their own (MEADOW_HALL_BUILDINGS, job 17). `src` the
 * @2x file (drawn at w x h), foot and door as HALL_BUILDINGS and LOT_BUILDINGS (door: its middle from
 * the art's middle), signs as HALL_DOOR_SIGNS (dx the door's middle from the building's).
 * On the hall street the building stands so its door is the hall's entry spot (HALL_ENTRY_DX).
 * `plank` (hallfit, Austin 2026-12-08: "the wide plank above the shack's door is blank"): the shack's own
 * name board, the wide plank over its door (1x px from the art's top-left, measured on the @2x file). The
 * brief left every board blank for the game to letter ("no words on any board"); the shack stands only
 * on the lot (the hall street has the hut at level 0, so job 12's D2 board never hangs on it), so the
 * lot writes the group's name on this plank as the hall street writes it on D2 over the other doors.
 */
const FOREST_ART = 'assets/sprites/made/group-hall';
export const FOREST_HALL_BUILDINGS = Object.freeze({
  0: Object.freeze({ src: `${FOREST_ART}/hall_forest_shack@2x.webp`, w: 562, h: 351, foot: 5, door: -51, name: 'shack', art: 'forest', signs: Object.freeze({ dx: -51, boardTop: 196, plaque: Object.freeze({ dx: 64, h: 92 }) }), plank: Object.freeze({ x: 124, y: 125, w: 198, h: 59 }) }),
  1: Object.freeze({ src: `${FOREST_ART}/hall_forest_clubhouse@2x.webp`, w: 655, h: 481, foot: 24, door: -58, name: 'clubhouse', art: 'forest', signs: Object.freeze({ dx: -58, boardTop: 263, board: Object.freeze({ dx: 0, w: 132 }), plaque: Object.freeze({ dx: 81, h: 125 }) }) }),
  2: Object.freeze({ src: `${FOREST_ART}/hall_forest_mansion@2x.webp`, w: 731, h: 700, foot: 7, door: -73, name: 'mansion', art: 'forest', signs: Object.freeze({ dx: -73, boardTop: 218, board: Object.freeze({ dx: 0, w: 140 }), plaque: Object.freeze({ dx: 82, h: 170 }) }) }),
});
/** The Groddle Forest hub: a hall whose lot is there has the Forest buildings. */
export const FOREST_HALL_HUB = '56';
export const isForestHall = (job) => HALL_STREET_JOBS[String(job || '')]?.hubId === FOREST_HALL_HUB;

/**
 * The Meadow halls' own buildings (ours, inventions hall-meadow-buildings: Grok Bot's job 17, research/
 * art-briefs/hall-meadow-buildings-2026-12-08, CC0 1.0, tools/hall-art2/build.py): the Forest set's shack,
 * clubhouse and mansion drawn again in the Meadow's cream plaster, honey timber and pale fieldstone, for
 * the halls whose lot is in Groddle Meadow (hub 58: Archimedes Acres's and the four Meadow template halls),
 * in place of Tiny Speck's plaster placeholders. Each was cut as the Forest one was and measured on the same
 * features, so the door, its board and plaque, the floor line and the shack's name plank stand where the
 * Forest building's do (each within a few px of the Forest's; the mansion was drawn narrower, 693 px to the
 * Forest's 731, at the same height and door size, its door nearer its middle). Fields as FOREST_HALL_BUILDINGS.
 */
export const MEADOW_HALL_BUILDINGS = Object.freeze({
  0: Object.freeze({ src: `${FOREST_ART}/hall_meadow_shack@2x.webp`, w: 576, h: 351, foot: 5, door: -57, name: 'shack', art: 'meadow', signs: Object.freeze({ dx: -57, boardTop: 199, plaque: Object.freeze({ dx: 64, h: 93 }) }), plank: Object.freeze({ x: 135, y: 121, w: 185, h: 60 }) }),
  1: Object.freeze({ src: `${FOREST_ART}/hall_meadow_clubhouse@2x.webp`, w: 655, h: 466, foot: 23, door: -64, name: 'clubhouse', art: 'meadow', signs: Object.freeze({ dx: -64, boardTop: 259, board: Object.freeze({ dx: 0, w: 132 }), plaque: Object.freeze({ dx: 81, h: 127 }) }) }),
  2: Object.freeze({ src: `${FOREST_ART}/hall_meadow_mansion@2x.webp`, w: 693, h: 700, foot: 10, door: -48, name: 'mansion', art: 'meadow', signs: Object.freeze({ dx: -48, boardTop: 230, board: Object.freeze({ dx: 0, w: 140 }), plaque: Object.freeze({ dx: 86, h: 182 }) }) }),
});
/** The Groddle Meadow hub: a hall whose lot is there has the Meadow buildings. */
export const MEADOW_HALL_HUB = '58';
export const isMeadowHall = (job) => HALL_STREET_JOBS[String(job || '')]?.hubId === MEADOW_HALL_HUB;
/** Each region's buildings by its art's name (the lot's ?hallart= QA too). */
export const HALL_ART_BUILDINGS = Object.freeze({ forest: FOREST_HALL_BUILDINGS, meadow: MEADOW_HALL_BUILDINGS });
/** PURE: hall `job`'s art: 'forest', 'meadow', or '' (a hall in neither region: Tiny Speck's placeholders). */
export const hallArt = (job) => (isForestHall(job) ? 'forest' : isMeadowHall(job) ? 'meadow' : '');
/** PURE: hall `job`'s own buildings by level (its region's), or null. */
export const hallOwnBuildings = (job) => HALL_ART_BUILDINGS[hallArt(job)] || null;
/**
 * The hall's entry spot, from the hut's middle: where you land coming out of its room (js/group-hall-room.js
 * HUT_DOOR.dx + HUT_DOOR_STEP, beside the hut's door).
 */
export const HALL_ENTRY_DX = -52;

/**
 * The hut as the hall building (ours, lane halldoorsign, Austin 2026-12-11: "The 'Community Machine Room'
 * sign is now misleading. I think this should say Group Hall."): Tiny Speck's community_machine_room_ext
 * with its carved board reading GROUP HALL, cut from the hut's own 3x art by tools/hall-hut-sign/build.py
 * (the old words taken off the board's wood, the new ones set in the board's own carved letters; inventions
 * made-sprites, tools/provenance/made-sprites.json hall_hut_group_hall). On a hall street whose door opens on
 * the Hall Room the hut draws it (hallHutAsHall); the public machine rooms' huts keep Tiny Speck's own.
 * `src` the street's file (3x, drawn at the hut's 556 x 393), `card` its 1x (the Home window's place card).
 */
export const HALL_HUT_ART = Object.freeze({
  src: 'assets/sprites/made/group-hall/hall_hut_group_hall@3x.webp',
  card: 'assets/sprites/made/group-hall/hall_hut_group_hall.webp',
});

/**
 * PURE: hall street `street` with its hut (deco_group_hall_hut) drawn as the hall building (HALL_HUT_ART).
 * In place; a street with no hut (built up, or not a hall street) is returned unchanged.
 */
export function hallHutAsHall(street) {
  for (const layer of street?.layers || []) {
    for (const d of layer.decos || []) if (d.id === 'deco_group_hall_hut') d.src = HALL_HUT_ART.src;
  }
  return street;
}

/** The building on hall `job`'s street at `level` (1 or 2; the hut stands at 0): null at 0. */
export function hallBuildingFor(level, job) {
  const l = Math.min(2, Math.max(0, Math.floor(Number(level) || 0)));
  if (!l) return null;
  return hallOwnBuildings(job)?.[l] || HALL_BUILDINGS[l];
}

/**
 * The group's name board over the hall's door and the members-only plaque beside it (ours, inventions
 * group-hall-interior-art: Grok Bot's hall pack, D2 and E, CC0 1.0, tools/hall-art/build.py; the @3x
 * files draw at their 1x size). `text` the board's flat middle, `nail` where the plaque hangs from.
 */
export const HALL_DOOR_BOARD = Object.freeze({ url: 'assets/sprites/made/group-hall/hall_name_sign_board@3x.webp', w: 192, h: 80, text: Object.freeze({ x: 31, y: 42, w: 130, h: 24 }) });
export const HALL_PLAQUE = Object.freeze({
  locked: 'assets/sprites/made/group-hall/hall_plaque_locked@3x.webp',
  open: 'assets/sprites/made/group-hall/hall_plaque_open@3x.webp',
  w: 36,
  h: 46,
  nail: Object.freeze({ x: 17, y: 0 }),
});
/**
 * Where they go, by level, from the street door's spot (its x and foot): the hut's door (118 x 151,
 * group-hall-room.js HUT_DOOR), the board over its arch, under the hut's own Community Machine Room
 * sign, and the plaque on the wall right of it; a
 * building's door (the whole building is the street door: its art's bottom at the door's y) is `dx`
 * from its middle, its board hung under the awning (the clubhouse) or the pediment (the mansion),
 * the plaque on the wall or column right of the door. Measured on the decos at 1x.
 */
export const HALL_DOOR_SIGNS = Object.freeze({
  0: Object.freeze({ dx: 0, boardTop: 207, board: Object.freeze({ dx: 12, w: 156 }), plaque: Object.freeze({ dx: 76, h: 112 }) }),
  1: Object.freeze({ dx: -50, boardTop: 224, board: Object.freeze({ dx: -30, w: 130 }), plaque: Object.freeze({ dx: 62, h: 160 }) }),
  2: Object.freeze({ dx: -98, boardTop: 226, board: Object.freeze({ dx: 0, w: 140 }), plaque: Object.freeze({ dx: 66, h: 150 }) }),
});
/**
 * The board drawn to fit its space (Austin 2026-12-08, job 12's fit fixes): `board.w` the width between
 * the door's posts or columns (the art scaled to it, its height with it), `board.dx` from the door's
 * middle to the space's. Measured on each building at 1x; a spot without one keeps the board's own size.
 */
export function doorBoardFit(spot) {
  const w = Number(spot?.board?.w) || HALL_DOOR_BOARD.w;
  return { dx: Number(spot?.board?.dx) || 0, w, h: Math.round((HALL_DOOR_BOARD.h * w) / HALL_DOOR_BOARD.w), k: w / HALL_DOOR_BOARD.w };
}

/** Where the board and the plaque go on hall `job`'s door at `level` (its region's building's own, else HALL_DOOR_SIGNS). */
export function hallDoorSigns(level, job) {
  const l = Math.min(2, Math.max(0, Math.floor(Number(level) || 0)));
  return (l && hallOwnBuildings(job)?.[l]?.signs) || HALL_DOOR_SIGNS[l] || HALL_DOOR_SIGNS[0];
}

/**
 * The hall street as its group has built it up (in place; the street JSON as js/group-hall-street.js
 * lays it, level 0, is returned unchanged): from level 1 the hut, its roof and its ladder give way to
 * the level's building, which is the door into the machine room. Returns the street.
 */
export function hallStreetAt(street, level) {
  const building = hallBuildingFor(level, hallStreetJob(street?.tsid));
  if (!building || !street?.layers) return street;
  const mg = street.layers.find((l) => l.name === 'middleground');
  // Where the hut stood (kept on the street, so a street built up twice in one load moves on again).
  const hut = mg?.decos?.find((d) => d.id === 'deco_group_hall_hut') || street.hallHut;
  if (!mg || !hut) return street;
  street.hallHut = { x: hut.x, y: hut.y };
  const floorY = hut.y - 8;
  mg.decos = mg.decos.filter((d) => d.id !== 'deco_group_hall_hut' && !String(d.id || '').startsWith('deco_group_hall_ladder_'));
  street.platforms = (street.platforms || []).filter((p) => p.id !== 'plat_group_hall_roof');
  street.ladders = (street.ladders || []).filter((l) => l.id !== 'ladder_group_hall_roof');
  // A region's building is its own art (`src`), stood so its door is the hall's entry spot.
  const x = building.src ? hut.x + HALL_ENTRY_DX - building.door : hut.x;
  street.doors = (street.doors || []).map((d) => {
    if (d.id !== 'door_group_hall_room') return d;
    const { sprite, src, ...rest } = d;
    const art = building.src ? { src: building.src } : { sprite: building.sprite };
    return { ...rest, ...art, x: x - street.bounds.l, y: floorY + building.foot - HALL_SETBACK - street.bounds.t, w: building.w, h: building.h };
  });
  if (street.stats) Object.assign(street.stats, { platformCount: street.platforms.length, ladderCount: street.ladders.length, decoCount: street.layers.reduce((n, l) => n + (l.decos?.length || 0), 0) });
  street.hallBuilding = building.name;
  street.hallBuildingArt = building.art || 'placeholder';
  return street;
}
