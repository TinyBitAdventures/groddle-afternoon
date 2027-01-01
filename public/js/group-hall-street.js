/**
 * Group Hall streets (register G1312, Austin 2026-11-25: "one hall first, then the rest; a layout for
 * his review before the other nine"; G331, G1301). Pure data, rules and the street builder (no Pixi,
 * no DOM): tools/build-rebuilt-rooms.mjs writes the street JSON and its index row,
 * features/group-hall-street-feature.js names the street after its group and keeps non-members out,
 * and the lot on the hall's public street (features/street-jobs-feature.js, js/group-hall-lot.js)
 * is the way in. The realtime server checks every join (groddle-afternoon-server
 * group_hall_streets.go) against the site's signed groups list.
 *
 * What survives of Glitch's halls (GameServerJS and the location archive, CC0):
 * - Each hall job's `street_info.target_street` (streets/mnt/stos/location_data, the lot street's
 *   jobs block) was a street made beforehand and kept locked: the job's primary_location
 *   (locations/inc_jobs.js 283-292). Archimedes Acres's hall, job 692, is LA51318ODPB2UF7. None of
 *   the ten hall streets, and none of the group templates GameServerJS names
 *   (inc_data_pols_prod.js 585-628 "Group Meadows 1", inc_data_maps_prod.js 18176-18198 GOL), is
 *   in the archive.
 * - quests/quest.js 1831-1863: the finished hall hides the lot (1843), is named after the group,
 *   "A Private Group" for a private one (1849-1854), the group owns it and its signpost opens
 *   (pols_setOwner, jobs_modify_connections 1857-1858; group.addPol 1861).
 * - locations/inc_pols.js pols_canEnter 286-349: a group's location lets in its members only;
 *   anyone else hears players/inc_houses.js 500 "The location is the property of <b>...</b>, and
 *   you are not a member." The job's own words: "Once completed, only group members will be able
 *   to access it -- like your own private country club!"
 * - GlitchAddict's video PUzIKuL2tPo "New Group Halls" (2011-09-16; reference only, never pixels),
 *   job 694's hall: an ordinary three-tier Groddle street (grass terraces over earth banks), one
 *   wooden signpost back to the lot street on the upper ledge at the left, a Community Machine Room
 *   hut on the middle tier with a ladder to its roof (players stood on it) and its door locked, a
 *   long lower path; the street named after the group (the minimap's title).
 *
 * Built from (CC0, tinyspeck/glitch-locations):
 * - Fanfoot Flare (GCR10M2FUJK177P, hub 58 Groddle Meadow, as Archimedes Acres's hall is): an
 *   archived meadow street of exactly that shape, three tiers of grass over earth banks on its left,
 *   a long lower path to the right, and one signpost, on its upper ledge at the left. Its sky,
 *   hills, banks and plants as they are; its hidden box left out.
 * - Verdant Green (GCR10S7GVKJ1ABI, hub 56 Groddle Forest, as Doon Way's hall is; Austin
 *   2026-12-02): chosen by the same rules (DOON_TEMPLATE_TSID).
 * - The Community Machine Room's exterior (community_machine_room_ext, its arched door drawn in),
 *   with the walkable roof Tiny Speck gave it on Middle Valley Clearing (GLI23FELDHD1O3C: the roof
 *   line 210 px left and 152 px right of the hut's middle, 353 px up), and a wooden ladder drawn
 *   with placed decos (groddle_ladder_tile_*_basicWood, Groddle Ladder's tiles).
 *
 * Ours (inventions: group-hall-street-layout):
 * - The template street, where the hut stands on it (the middle tier's flattest run), the ladder on
 *   its right side, and no door to use (locked in the video; no room behind it yet).
 * - The name "<group>'s Group Hall" (OWNED_TEXT.name, Austin 2026-11-25); Glitch used the group's
 *   name alone.
 * - The way in is the lot's verb (Glitch hid the lot and opened a signpost on the lot street); the
 *   way out lands in front of the lot.
 * - Nothing grows or lives here yet (no ecology row survives for any hall street).
 */

import { HALL_STREETS, OWNED_TEXT } from './group-hall-lot.js?v=12bd1d08';
import { HALL_GARDEN_BED, HALL_GROUND, composeTemplateStreet, hallTemplateOf } from './group-hall-template.js?v=b27cd498';
import { HALL_TEMPLATE_LAYOUTS } from './group-hall-template-layouts.js?v=04153223';

/** Archimedes Acres's hall's template street (CC0 geometry and decos). */
export const HALL_TEMPLATE_TSID = 'GCR10M2FUJK177P';

/**
 * Archimedes Acres's hall's placements (world px, the template's bounds -3000..3000 x -1000..0).
 * Each built hall has its own (HALL_STREET_JOBS[job].layout); the hut's roof and ladder are the
 * same art on every hall.
 */
export const HALL_LAYOUT = Object.freeze({
  /** The template's one signpost, on the upper ledge at the left: its way back to the lot street. */
  signId: 'signpost_2',
  /** Where you arrive from the lot: beside that signpost, on the upper ledge (as in the video). */
  arrive: Object.freeze({ x: -2770, y: -445 }),
  /** The hut: its bottom middle on the middle tier (y -256 under it, the art's foot 8 px into the ground). */
  hut: Object.freeze({ sprite: 'community_machine_room_ext', x: -400, y: -248, w: 556, h: 393 }),
  /** The roof you can stand on (Middle Valley Clearing's plat_1337364235531), reaching the ladder on the right. */
  roof: Object.freeze({ l: -210, r: 200, dy: -353 }),
  /** The ladder up the hut's right side, from the middle tier to the roof (h: whole 50 px rungs, its top at the roof). */
  ladder: Object.freeze({ dx: 185, w: 50, h: 350 }),
  /** The ground art the hut stands in front of (it draws after them; the plants after it). */
  behind: /^mound_dirt|^evenground/,
  /** #1432: pinned Community Garden bed (flat sunny lower-center meadow, clear of the shrine at 1300 and rocks). */
  garden: Object.freeze({ ...HALL_GARDEN_BED, x: 880, y: -39 }),
  /** #1432: pinned Mining Area rocks (flat lower-left meadow, 180 px apart, clear of signpost, request board and garden). */
  rocks: Object.freeze([
    Object.freeze({ x: -2400, y: -32, shape: 1 }),
    Object.freeze({ x: -2220, y: -33, shape: 2 }),
    Object.freeze({ x: -2040, y: -47, shape: 1 }),
    Object.freeze({ x: -1860, y: -47, shape: 1 }),
  ]),
});

/**
 * Doon Way's hall's template (job 697, Austin 2026-12-02): Verdant Green (GCR10S7GVKJ1ABI, hub 56
 * Groddle Forest, as the hall is). By Archimedes Acres's rules: of the hall's own hub, the street
 * with one signpost, on its upper ledge at the left, and a long lower path to the right. It is the
 * only such street in Groddle Forest (Mossystep and Grimssea Bottom have theirs at the right, on
 * the ground). None of them has the video's three tiers, so its one walk runs down from the
 * signpost's ledge to the lower path.
 */
export const DOON_TEMPLATE_TSID = 'GCR10S7GVKJ1ABI';

/** Doon Way's hall's placements (world px, Verdant Green's bounds -3000..3000 x -1000..0). */
export const DOON_LAYOUT = Object.freeze({
  /** Verdant Green's one signpost, on its upper ledge at the left. */
  signId: 'signpost_1',
  /** Beside it, on that ledge (the walk at y -277 there). */
  arrive: Object.freeze({ x: -2700, y: -282 }),
  /**
   * The hut on the street's flattest run clear of tree trunks, the lower path at x 452..1008 (the
   * walk y -49..-36..-45 under it; trunks' roots at 300 and 1018), y -36 under its middle, its
   * foot 8 px into the ground.
   */
  hut: Object.freeze({ sprite: 'community_machine_room_ext', x: 730, y: -28, w: 556, h: 393 }),
  roof: HALL_LAYOUT.roof,
  ladder: HALL_LAYOUT.ladder,
  /** The ground strips and the back bank's bushes behind the hut. */
  behind: /^dirt_platform|^bush_3/,
  /** #1432: pinned Community Garden bed (wide tree-free upper-left clearing, clear of shrine and rocks). */
  garden: Object.freeze({ ...HALL_GARDEN_BED, x: -2050, y: -244 }),
  /** #1432: pinned Mining Area rocks (tree-free clearings on the slope and right meadow, >= 170 px apart, clear of garden and shrine). */
  rocks: Object.freeze([
    Object.freeze({ x: -1180, y: -187, shape: 1 }),
    Object.freeze({ x: -720, y: -137, shape: 2 }),
    Object.freeze({ x: -550, y: -127, shape: 1 }),
    Object.freeze({ x: 2850, y: -33, shape: 1 }),
  ]),
});

/**
 * The eight halls laid from a template (lane hallstreets, 2026-12-07; js/group-hall-template.js):
 * each hall's own target street (assets/content/street-jobs.json halls), its hub, and the street
 * its lot stands on (js/group-hall-lot.js HALL_STREETS).
 */
const TEMPLATE_HALL_STREETS = Object.freeze({
  689: Object.freeze({ tsid: 'GIF3E4IKDPB2SCK', hubId: '58', hubName: 'Groddle Meadow' }),
  690: Object.freeze({ tsid: 'GIF3J2MNDPB26MK', hubId: '58', hubName: 'Groddle Meadow' }),
  691: Object.freeze({ tsid: 'GIF3LGVODPB29DT', hubId: '58', hubName: 'Groddle Meadow' }),
  693: Object.freeze({ tsid: 'GA51072NDPB2RPN', hubId: '58', hubName: 'Groddle Meadow' }),
  694: Object.freeze({ tsid: 'GA9499BQDPB2P0S', hubId: '56', hubName: 'Groddle Forest' }),
  695: Object.freeze({ tsid: 'GA94CFMRDPB2VIC', hubId: '56', hubName: 'Groddle Forest' }),
  696: Object.freeze({ tsid: 'GA94E8ASDPB203T', hubId: '56', hubName: 'Groddle Forest' }),
  698: Object.freeze({ tsid: 'GA94AT3RDPB2U91', hubId: '56', hubName: 'Groddle Forest' }),
});

/**
 * A template hall's layout (world px) from its places on the composed street
 * (js/group-hall-template.js templatePlaces, as written to js/group-hall-template-layouts.js): the
 * hut on its flat run, its roof and ladder as on every hall, the ground it stands in front of, and
 * the places of the charter wall, the Bookcase, the Community Garden's bed and the Mining Area's rocks,
 * and the Giant's Request board's and its mystery seed's where the template names them.
 */
export function templateLayout(job, places) {
  const t = hallTemplateOf(job);
  if (!t || !places) return null;
  return Object.freeze({
    signId: t.sign,
    arrive: Object.freeze({ x: places.arrive.x, y: places.arrive.y }),
    hut: Object.freeze({ sprite: 'community_machine_room_ext', x: places.hut.x, y: places.hut.y + 8, w: 556, h: 393 }),
    roof: HALL_LAYOUT.roof,
    ladder: HALL_LAYOUT.ladder,
    behind: HALL_GROUND[t.kind],
    charter: Object.freeze({ x: places.charter.x, y: places.charter.y }),
    bookcase: Object.freeze({ x: places.bookcase.x, y: places.bookcase.y }),
    garden: Object.freeze({ ...HALL_GARDEN_BED, x: places.garden.x, y: places.garden.y }),
    mine: Object.freeze({ x: places.mine.x, y: places.mine.y }),
    rocks: Object.freeze(places.rocks.map((r) => Object.freeze({ x: r.x, y: r.y, shape: r.shape }))),
    ...(places.board ? { board: Object.freeze({ x: places.board.x, y: places.board.y }) } : {}),
    ...(places.seed ? { seed: Object.freeze({ x: places.seed.x, y: places.seed.y }) } : {}),
  });
}

function templateHallRows() {
  const out = {};
  for (const [job, row] of Object.entries(TEMPLATE_HALL_STREETS)) {
    const t = hallTemplateOf(job);
    const lot = HALL_STREETS[job];
    const made = HALL_TEMPLATE_LAYOUTS[job] || null;
    const how = t.mirror ? `${t.baseLabel}'s, laid mirrored` : `${t.baseLabel}'s`;
    out[job] = Object.freeze({
      tsid: row.tsid,
      lot: lot.tsid,
      lotName: lot.name,
      hubId: row.hubId,
      hubName: row.hubName,
      inside: made ? Object.freeze({ ...made.inside }) : null,
      lotOut: made ? Object.freeze({ ...made.lotOut }) : null,
      template: t.base,
      compose: Object.freeze({ template: t.key, mirror: t.mirror, ...(t.far ? { far: t.far } : {}) }),
      layout: made ? templateLayout(job, made.places) : null,
      source: `reconstruction: ${lot.name}'s Group Hall (L${row.tsid.slice(1)}, hall job ${job}; not in tinyspeck/glitch-locations), laid from the ${t.name} template (${t.glitch}, lost): ${how} geometry and decos (${t.base}, locations-xml.zip, CC0) under ${lot.name}'s sky and ${t.far === 'template' ? `${t.baseLabel}'s far layers (drawn for its ground)` : 'far layers'}, with the Community Machine Room exterior and its roof as on Middle Valley Clearing (GLI23FELDHD1O3C), and a wood ladder`,
      geometry: `${t.name} (inc_data_pols_prod.js 585-628; its street is lost): ${how} walk line (hub ${row.hubId}, as this hall's), with a flat run for the hut and the building that grows in its place, one for the Community Garden and one for the Mining Area, and its signpost at the end as the way out.`,
      hutWhy: "The video hall's Community Machine Room hut on the template's flat run, cleared of trees and bushes for the clubhouse and the mansion that grow in its place, its roof walkable (Middle Valley Clearing's roof line) and a ladder up its right side.",
    });
  }
  return out;
}

/**
 * The halls whose street is built, by job id: the hall's street (its target_street, G-prefixed as
 * the game's streets are), the public street its lot stands on, the template street it is laid on
 * and where its pieces go. Archimedes Acres first (2026-11-25), Doon Way second (2026-12-02).
 */
export const HALL_STREET_JOBS = Object.freeze({
  692: Object.freeze({
    tsid: 'GA51318ODPB2UF7',
    lot: 'GLI32N0F1UD114O',
    lotName: 'Archimedes Acres',
    hubId: '58',
    hubName: 'Groddle Meadow',
    // Screen space, on the floor (tools/build-rebuilt-rooms.mjs checks both): where you land in the
    // hall (beside its signpost, layout.arrive) and on the lot street mid-street (world 0, -60),
    // where the game then stands you at the lot (features/group-hall-street-feature.js).
    inside: Object.freeze({ x: 230, y: 560 }),
    lotOut: Object.freeze({ x: 3000, y: 914 }),
    template: HALL_TEMPLATE_TSID,
    layout: HALL_LAYOUT,
    source: `reconstruction: Archimedes Acres's Group Hall (LA51318ODPB2UF7, hall job 692; not in tinyspeck/glitch-locations); Fanfoot Flare's geometry and decos (GCR10M2FUJK177P, locations-xml.zip, CC0) with the Community Machine Room exterior and its roof as on Middle Valley Clearing (GLI23FELDHD1O3C), and a wood ladder`,
    geometry: "Fanfoot Flare (hub 58, as this hall's): an archived meadow street of the video hall's shape, three grass tiers over earth banks, a long lower path and one signpost on the upper ledge at the left.",
    hutWhy: 'The video hall\'s Community Machine Room hut on the middle tier, its roof walkable (Middle Valley Clearing\'s roof line) and a ladder up its right side; its door is the hut\'s own art (locked in the video).',
  }),
  697: Object.freeze({
    tsid: 'GA947SLPDPB22IF',
    lot: 'GLIF37ASJFE1AVQ',
    lotName: 'Doon Way',
    hubId: '56',
    hubName: 'Groddle Forest',
    inside: Object.freeze({ x: 300, y: 723 }),
    lotOut: Object.freeze({ x: 3000, y: 969 }),
    template: DOON_TEMPLATE_TSID,
    layout: DOON_LAYOUT,
    source: `reconstruction: Doon Way's Group Hall (LA947SLPDPB22IF, hall job 697; not in tinyspeck/glitch-locations); Verdant Green's geometry and decos (GCR10S7GVKJ1ABI, locations-xml.zip, CC0) with the Community Machine Room exterior and its roof as on Middle Valley Clearing (GLI23FELDHD1O3C), and a wood ladder`,
    geometry: "Verdant Green (hub 56, as this hall's): the hub's one street with a single signpost on an upper ledge at the left and a long lower path to the right; none of its one-signpost streets has the video's three tiers.",
    hutWhy: 'The video hall\'s Community Machine Room hut on the street\'s flattest run clear of trunks, its roof walkable (Middle Valley Clearing\'s roof line) and a ladder up its right side; its door is the hut\'s own art (locked in the video).',
  }),
  ...templateHallRows(),
});

/** Archimedes Acres's hall (job 692). */
export const ARCHIMEDES_HALL = HALL_STREET_JOBS[692];

/** Doon Way's hall (job 697). */
export const DOON_WAY_HALL = HALL_STREET_JOBS[697];

/**
 * The wood ladder's art: placed middleground decos, as Tiny Speck drew the ladders of streets laid by
 * hand (Vicar's Peak's tree ladders, the basement rooms' interior ones); a ladder `tiling` is only
 * what the location XML gave nine ladders. The shipped basicWood tiles (Groddle Ladder's), 60 x 50:
 * the foot cap, then a rung tile every 50 px up to the top.
 */
const LADDER_ART = Object.freeze({ foot: 'groddle_ladder_tile_cap_1_basicWood', rung: 'groddle_ladder_tile_center_00_basicWood', w: 60, h: 50 });

/** The ladder's decos, foot first (x centre, y the tile's bottom), above `z`. */
export function ladderDecos(ladder, z) {
  const n = Math.floor(ladder.h / LADDER_ART.h);
  return Array.from({ length: n }, (_, i) => ({
    sprite: i === 0 ? LADDER_ART.foot : LADDER_ART.rung,
    id: `deco_group_hall_ladder_${i}`,
    x: ladder.x,
    y: ladder.y - i * LADDER_ART.h,
    w: LADDER_ART.w,
    h: LADDER_ART.h,
    z: z + i,
    r: 0,
  }));
}

export const HALL_STREET_TEXT = Object.freeze({
  /** inc_houses.js:500 (its <b> left out). */
  notMember: (group) => `The location is the property of ${group}, and you are not a member.`,
  notBuilt: "This group hall isn't built yet.", // ours
  solo: 'Group Halls are in the online game.', // ours
  offline: "The hall can't be reached right now. Try again in a moment.", // ours
  checking: 'Checking your groups. Try again in a moment.', // ours
  enter: 'Enter Hall', // ours (Glitch: the hall's signpost on the lot street)
  enterTip: (group) => `Go into ${OWNED_TEXT.name(group)}`,
  enterBackyard: 'Enter Backyard', // #1336 (I493): straight out to the hall street from the lot
  enterBackyardTip: (group) => `Go straight to the backyard of ${OWNED_TEXT.name(group)}`,
  enterLibrary: 'Enter Library', // straight into the hall's Library from the lot when built
  enterLibraryTip: (group) => `Go into ${OWNED_TEXT.name(group)} Library`,
  // hallux #9: the lot's door for someone outside the group (ours).
  membersOnly: 'Members only (open house lets everyone in)',
  /** A finished hall's door while its group has it open to everyone (ours: inventions group-hall-lot-building). */
  openHouse: (minutes) => `Open house: anyone can go in for ${minutes} more minute${minutes === 1 ? '' : 's'}`,
  /** The street before its group is known (a reload, a slow answer). */
  unnamed: 'A Group Hall', // ours
});

/**
 * #1129: a hall's group ({ id, name }, the server's row) as this player reads it. The server names a private
 * group's hall "A Private Group" (quest.js 1850, group_halls.go shown) for everyone, as Glitch did; a member
 * of that group knows its name already (their group list from the site, `mine`: [{ id, name }]) and reads it.
 * Anyone outside keeps the server's word.
 */
export function memberHallGroup(group, mine) {
  if (!group || !Array.isArray(mine)) return group || null;
  const own = mine.find((g) => Number(g?.id) === Number(group.id) && String(g?.name || '').trim());
  return own ? { ...group, name: String(own.name).trim() } : group;
}

/** The hall's name: "<group>'s Group Hall" ("A Private Group's Group Hall" for a private group). */
export const hallLabel = (group) => (String(group || '').trim() ? OWNED_TEXT.name(String(group).trim()) : HALL_STREET_TEXT.unnamed);

/** Hall street tsid -> its hall job, built once under both first letters (L and G) and without one: hallStreetJob runs every frame (#1045 idle budget). */
let jobByTsid = null;
/** The hall job whose street this is ('' for any other street): its tsid matches a HALL_STREET_JOBS row's but for the first letter. */
export function hallStreetJob(tsid) {
  if (!jobByTsid) {
    jobByTsid = new Map();
    for (const [job, row] of Object.entries(HALL_STREET_JOBS)) {
      const key = String(row.tsid || '').slice(1);
      if (!key) continue;
      for (const k of [key, `L${key}`, `G${key}`]) if (!jobByTsid.has(k)) jobByTsid.set(k, job);
    }
  }
  const t = typeof tsid === 'string' ? tsid : String(tsid || '');
  if (t.length < 2) return '';
  // A street's tsid starts L or G and is found as it is; any other first letter is cut off (rare, allocates).
  return jobByTsid.get(t) || (t[0] === 'L' || t[0] === 'G' ? '' : jobByTsid.get(t.slice(1)) || '');
}

/** The built hall street of a hall job, or null. */
export const hallStreetOf = (jobId) => HALL_STREET_JOBS[String(jobId || '')] || null;

/**
 * #1168: the group in the site's list (Groups::answer: { id, name, role, hall }) that owns hall `job`,
 * or null. The hall room trusts it (features/group-hall-social-feature.js ownerOf); the hall street's
 * gate falls back to it before the server's hall row has come (that row comes only on the lot street).
 */
export function groupOwningHall(groups, job) {
  const j = String(job || '');
  if (!j || !Array.isArray(groups)) return null;
  return groups.find((g) => g && g.id != null && String(g?.hall?.job || '') === j) || null;
}

/**
 * The hall's owner for its gate (hallEntry's `owner`): the server's row when it says the hall is
 * built, else the hall your group owns in the site's list, else the row as it is (or null).
 */
export function hallOwnerRow(job, { row = null, groups = null } = {}) {
  if (row?.owned) return row;
  const mine = groupOwningHall(groups, job);
  return mine ? { owned: true, group: { id: Number(mine.id), name: String(mine.name || '') }, fromGroups: true } : row || null;
}

/**
 * #1171: the one owner lookup every hall feature uses (the door, the board and seed, the shrine, the
 * charter, the extras, the hall room): hallOwnerRow from the engine's hooks, the server's row
 * (street-jobs groupHallOwner, learnt only on the lot street and never saved) or the site's groups
 * list. `groups` defaults to the engine's myGroupList (the demo passes its own).
 */
export function hallOwnerOf(engine, job, groups = engine?.query?.('myGroupList', engine) || null) {
  return hallOwnerRow(job, { row: engine?.query?.('groupHallOwner', job) || null, groups });
}

/**
 * pols_canEnter for a hall street, as the game can tell before the server's word:
 * { ok: true } or { ok: false, why, text }.
 * - mp: the game is online; online: the realtime client is connected.
 * - owner: the hall's row from the server (hall.owned, hall.group { id, name }), or null.
 * - myGroups: the ids of the groups the site's list has you in, or null before it has come.
 * - open: the hall is in OPEN_HALL_STREETS (js/group-hall-lot.js hallStreetOpen).
 */
export function hallEntry({ mp = false, online = false, owner = null, myGroups = null, open = true } = {}) {
  if (!mp) return { ok: false, why: 'solo', text: HALL_STREET_TEXT.solo };
  // A hall left out of OPEN_HALL_STREETS (js/group-hall-lot.js) stays shut, its room too.
  if (!open) return { ok: false, why: 'closed', text: HALL_STREET_TEXT.notBuilt };
  if (!online) return { ok: false, why: 'offline', text: HALL_STREET_TEXT.offline };
  if (!owner?.owned) return { ok: false, why: 'unbuilt', text: HALL_STREET_TEXT.notBuilt };
  if (!Array.isArray(myGroups)) return { ok: false, why: 'checking', text: HALL_STREET_TEXT.checking };
  const id = Number(owner.group?.id);
  if (!myGroups.some((g) => Number(g) === id)) return { ok: false, why: 'member', text: HALL_STREET_TEXT.notMember(owner.group?.name || 'A Private Group') };
  return { ok: true };
}

/**
 * No ecology row survives for a hall street: nothing grows or lives there until the group builds it
 * up (`counts`, js/group-hall-upgrades.js hallUpgradeCounts: a garden bed, then rocks). `shrine`
 * ({ giantId, shrineSpot }, features/group-hall-shrine-feature.js): the group's shrine, once it has a Giant.
 */
export function hallStreetEcology(tsid, counts = {}, shrine = null) {
  const job = hallStreetJob(tsid);
  if (!job) return null;
  const pins = hallUpgradePins(job);
  const rocks = Object.keys(counts || {}).some((k) => /^rock_/.test(k) && counts[k] > 0);
  return {
    label: HALL_STREET_TEXT.unnamed,
    sourceTsid: `L${HALL_STREET_JOBS[job].tsid.slice(1)}`,
    counts: { ...counts },
    quoins: 0,
    reconstructed: true,
    // Every hall pins its upgrades' places (js/group-hall-street.js hallUpgradePins): the bed and rocks stand there even when a Shrine activates.
    ...(pins && counts?.garden ? { gardenBeds: pins.gardenBeds } : {}),
    ...(pins && rocks ? { rockSpots: pins.rockSpots } : {}),
    // The group's shrine (stage 2A, js/group-hall-shrine.js): its Giant and its spot, once the members chose one.
    ...(shrine?.giantId ? { giantId: shrine.giantId, shrineSpot: shrine.shrineSpot } : {}),
  };
}

const STREET_BOUNDS = Object.freeze({ l: -3000, t: -1000 });

/**
 * A hall's pinned upgrade places in street px (screen space, as measured spots are): its garden
 * bed { x, y, cols, rows, gardenType, style } and its rocks [x, y, shape] in the Mining Area's order
 * (two Metal, a Dullite, a Beryl). Defined for all 10 Group Halls (including 692 and 697, #1432).
 */
export function hallUpgradePins(job) {
  const layout = HALL_STREET_JOBS[String(job || '')]?.layout;
  if (!layout?.garden || !layout?.rocks) return null;
  const B = STREET_BOUNDS;
  return {
    gardenBeds: [{ x: layout.garden.x - B.l, y: layout.garden.y - B.t, cols: layout.garden.cols, rows: layout.garden.rows, gardenType: layout.garden.gardenType, style: layout.garden.style }],
    rockSpots: layout.rocks.map((r) => [r.x - B.l, r.y - B.t, r.shape]),
  };
}

/* ------------------------------------------------------------------ */
/* The street                                                          */
/* ------------------------------------------------------------------ */

const clone = (v) => JSON.parse(JSON.stringify(v));
const countDecos = (layers) => layers.reduce((n, l) => n + (l.decos?.length || 0), 0);

/** The y of the walk line under x nearest `near` (platforms { x1, y1, x2, y2 }), or `near`. */
function floorAt(platforms, x, near) {
  let best = null;
  for (const p of platforms || []) {
    const lo = Math.min(p.x1, p.x2);
    const hi = Math.max(p.x1, p.x2);
    if (x < lo || x > hi || hi === lo) continue;
    const y = p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1);
    if (best == null || Math.abs(y - near) < Math.abs(best - near)) best = y;
  }
  return Math.round(best ?? near);
}

/** The hut's pieces on the template (world px; the middleground is the street's own size), by `layout` (Archimedes Acres's by default). */
export function hutPieces(platforms = [], layout = HALL_LAYOUT) {
  const H = layout.hut;
  const R = layout.roof;
  const L = layout.ladder;
  const floorY = H.y - 8;
  const roofY = H.y + R.dy;
  return {
    hut: { sprite: H.sprite, x: H.x, y: H.y, w: H.w, h: H.h },
    roof: { id: 'plat_group_hall_roof', x1: H.x + R.l, y1: roofY, x2: H.x + R.r, y2: roofY, pc_perm: -1, item_perm: -1 },
    // The ladder's foot on the ground where it stands.
    ladder: { id: 'ladder_group_hall_roof', x: H.x + L.dx, y: floorAt(platforms, H.x + L.dx, floorY), w: L.w, h: L.h },
  };
}

/**
 * The hall's street JSON: the template's layers and ground, the hut, the roof and the ladder, and
 * one signpost back to the lot street.
 * @param {object} template the hall's template street JSON (HALL_STREET_JOBS[jobId].template)
 * @param {string} jobId the hall job (692, 697)
 * @param {{ lotArrive: { x: number, y: number } }} at where the way out lands (the lot street's screen space)
 */
export function groupHallStreet(archived, jobId, { lotArrive, backdrop = null }) {
  const hall = hallStreetOf(jobId);
  if (!hall) throw new Error(`hall ${jobId} has no street`);
  let template = archived;
  let layout = hall.layout;
  if (hall.compose) {
    // A template hall (js/group-hall-template.js): the template laid for this hall, its places measured on it.
    if (!backdrop) throw new Error(`hall ${jobId} needs its lot street for its sky`);
    const made = composeTemplateStreet(archived, backdrop, hall.compose);
    template = made.street;
    layout = templateLayout(jobId, made.places);
  }
  const layers = clone(template.layers);
  const platforms = clone(template.platforms);
  const mg = layers.find((l) => l.name === 'middleground');
  const p = hutPieces(platforms, layout);
  // The hut stands behind the plants in front of it (they draw after it) and in front of the banks behind.
  const behind = mg.decos.filter((d) => layout.behind.test(d.sprite));
  if (!behind.length) throw new Error(`${template.label} has none of the ground art the hut stands in front of`);
  const z = 1 + Math.max(...behind.map((d) => d.z));
  mg.decos = [
    ...mg.decos.map((d) => (d.z >= z ? { ...d, z: d.z + 1 } : d)),
    { ...p.hut, id: 'deco_group_hall_hut', z, r: 0 },
  ];
  // The ladder in front of the hut and the plants, as a tiling drew it (above every middleground deco).
  mg.decos.push(...ladderDecos(p.ladder, 1 + Math.max(...mg.decos.map((d) => d.z))));
  platforms.push(p.roof);
  // A template keeps its own ladders and walls (Buckward Vale's tree ladder); a hall laid by hand had none.
  const ladders = [...(hall.compose ? clone(template.ladders || []) : []), { ...p.ladder }];
  const barriers = hall.compose ? clone(template.barriers || []) : [];
  const sign = template.signposts.find((s) => s.id === layout.signId);
  if (!sign) throw new Error(`${template.label} has no ${layout.signId}`);
  const signposts = [{
    ...clone(sign),
    connects: [{ tsid: `L${hall.lot.slice(1)}`, label: hall.lotName, hub_id: hall.hubId, arrive: { ...lotArrive } }],
  }];
  return {
    source: hall.source,
    reconstructed: true,
    tsid: hall.tsid,
    label: HALL_STREET_TEXT.unnamed,
    hubId: hall.hubId,
    hubName: hall.hubName,
    swf_file: template.swf_file,
    bounds: { ...template.bounds },
    gradient: { ...template.gradient },
    platforms,
    layers,
    signposts,
    doors: [],
    ladders,
    ...(barriers.length ? { barriers } : {}),
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount: countDecos(layers),
      signpostCount: signposts.length,
      doorCount: 0,
      ladderCount: ladders.length,
      barrierCount: barriers.length,
    },
    why: {
      street: 'quest.js 1831-1863: the hall job finished on a street made beforehand (its target_street); none of the ten survives, nor any group template.',
      geometry: hall.geometry,
      hut: hall.hutWhy,
      name: "quest.js 1849-1854 named it after the group ('A Private Group' for a private one); here \"<group>'s Group Hall\" (Austin 2026-11-25).",
      entry: 'inc_pols.js pols_canEnter 286-349: members only; the realtime server checks each join against the site\'s signed groups list.',
      wayOut: 'Its one signpost leads back to the lot street, in front of the lot.',
      ...(hall.compose ? { template: `${hallTemplateOf(jobId).name}, ours (js/group-hall-template.js): a street of the hall's hub with room for the hut and the building it grows into, the Community Garden and the Mining Area, cleared of what stands up there; ${hallTemplateOf(jobId).far === 'template' ? "the sky is the lot street's, the far layers the template's own (the lot's stop short of this ground, #1178)" : "the sky and far layers are the lot street's"}.` } : {}),
    },
  };
}

export const groupHallIndexEntry = (street) => ({
  label: street.label,
  file: `assets/streets/${street.tsid}.json`,
  hubId: street.hubId,
  hubName: street.hubName,
  platforms: street.platforms.length,
  decos: street.stats.decoCount,
  reconstructed: true,
});
