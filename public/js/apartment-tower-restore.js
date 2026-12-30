/**
 * Restoring the apartment towers (lane apttower; Austin 2026-12-12: "Make restoring the tower a street
 * project"). Ours: Glitch only ever went from clean to ruined, never back (tools/inventions/inventions.json
 * apt-tower-restore).
 *
 * What Glitch did
 * - Gregarious Towers (street Gregarious Grange GLI32G3NUTD100I, lobby GA5134UPLRU29OH) and Sabudana Drama
 *   Towers (street Sabudana Drama GHV2SQS7ENA25BL, lobby GIFI4FP9GRU2CC8) sold apartments from 2011 to early
 *   2012 and stood clean then: Gregarious Grange's 2011-07 and 2012-01 renders (research/wayback/raw/
 *   street-images/groddle-meadow/LLI32G3NUTD100I_main_1311272441.jpg and _1327026680.jpg, reference only) show
 *   a plastered tower with an arched front door and upper floors, and its 2012-05 render the ruin.
 * - Every abandoned_apt_* deco on those streets (the broken base and extension, rubble, window boards, the Hoe
 *   and Slothknocker posters) carries an id dated 2012-05-10, the day config_base.js 249 disable_old_pols
 *   retired the apartments and inc_data_maps_prod.js 1043 made the "Abandoned Apartments" area. The 2012 lobby
 *   art (bricks, cracks, crates, barrels, vines) is the same neglect; Louise Pasture Villa's 2011 render
 *   (js/louise-pasture-villa.js) is that hall before it.
 * - The clean pieces are Tiny Speck's own (CC0): apartment_exterior (the ground floor, its arch and two floors),
 *   apartment_topper_1 (one floor) and door_asset_apartment_exterior (the round-window door), recovered by
 *   tools/deco-pipeline/recover.py from bldg_ext_apt.swf / bldg_int_apt.swf. The apartment sign stood there all
 *   along and stays.
 *
 * What is ours
 * - The project (a street upgrade, job type 2, as locations/inc_upgrades.js ran them: the street changes to the
 *   winning option, here the only one). Its three phases are modelled on Glitch's street-building phases
 *   (job_street_ph1_01 "Excavate", ph2_01 "Lay Foundation"): items and work in two buckets of two groups,
 *   source amounts, Glitch's own base costs for each item and work kind, short task names as the cultivation
 *   jobs give them, and the street upgrade class's rewards (job_standard3_for_street_upgrades: 4,000 iMG, 1,000
 *   mood and energy; performance 100 iMG and a street_creation_rewards_a roll, the top 10). Each phase is about
 *   one street upgrade's worth of base cost (that class is 27,655): together about three upgrades, a renovation.
 * - The stack: the base and two floors over it, read from the 2011-07 render (bands at world y -889, -712, -528,
 *   -347, -264 there; the base and toppers placed below land on -905, -720, -535, -350, -256, within two render
 *   pixels). The render is cut at the street's top (-1000), so floors above the second topper, if Glitch stacked
 *   any, are unknown; none is drawn (nothing above -1000 can be seen). Sabudana Drama has no 2011 render: its
 *   tower is stood the same way from its own door (a guess).
 * - Placement: the clean door stays on the street's door row (doors, connects and arrivals unchanged); the base
 *   stands so its arch is round that door (the arch is 42 px left of the base's middle, its floor 34 px over the
 *   base's foot), as the 2011 render shows.
 * - The restored lobby is the villa's hall (apartment_lobby, the Discover iX poster, the doorway, the steps, the
 *   top band) over the lobby's own floor, walls, doors and lift; the street door wears the villa's
 *   door_asset_apartment_hall_right. Gregarious Towers loses the tops of its crates, barrel and vase.
 * PURE: data and street JSON transforms (no Pixi, no DOM).
 */
import { LOUISE_VILLA_PROP_TOPS } from './louise-pasture-villa.js?v=1d123f74';

export const APT_RESTORE_INVENTION = 'apt-tower-restore';
export const APT_RESTORE_OPTION = 'restored';
/** Marks the catalog rows that are ours (js/features/street-jobs-feature.js words, tests). */
export const APT_RESTORE_MADE = 'apttower';

/** Two of the towers with apartments for sale (js/tower-floors.js TOWERS, js/quarter.js apartmentQuarter). */
export const TOWER_RESTORES = Object.freeze({
  gregarious: Object.freeze({
    tower: 'gregarious',
    label: 'Gregarious Towers',
    jobId: 'apt-gregarious',
    street: 'GLI32G3NUTD100I',
    streetLabel: 'Gregarious Grange',
    hub: 'Groddle Meadow',
    hubId: '58',
    lobby: 'GA5134UPLRU29OH',
    /** The street's door into the lobby (x the middle, y the foot, world px) and the lobby's door out. */
    door: Object.freeze({ id: 'door_1336671188731', x: 1630, y: -110 }),
    lobbyDoor: 'door_1336430503186',
    /**
     * The project board (towerBoardSpot, world px: x the middle, y the foot on the walk line). The street's left of
     * the Hoe posters beside the door (right of it the name sign); the lobby's between the lift and the notice board.
     */
    boardSpot: Object.freeze({ x: 1300, y: -50 }),
    lobbyBoardSpot: Object.freeze({ x: 262, y: -96 }),
    /** The ruin's base and extension z (the clean base and floors take them). */
    z: Object.freeze({ base: 128, top: 145 }),
    /** The lobby hall's x against Gregarious Towers' (its apartment_lobby at layer x 782). */
    lobbyShift: 0,
    propTops: LOUISE_VILLA_PROP_TOPS,
  }),
  sabudana: Object.freeze({
    tower: 'sabudana',
    label: 'Sabudana Drama Towers',
    jobId: 'apt-sabudana',
    street: 'GHV2SQS7ENA25BL',
    streetLabel: 'Sabudana Drama',
    hub: 'Aranna',
    hubId: '101',
    lobby: 'GIFI4FP9GRU2CC8',
    door: Object.freeze({ id: 'door_1336670721578', x: 1148, y: -174 }),
    lobbyDoor: 'door_1336431981945',
    // The street's left of the posters beside the door (right of it a Hoe poster, then the name sign); the lobby's
    // between the notice board and the steps.
    boardSpot: Object.freeze({ x: 825, y: -144 }),
    lobbyBoardSpot: Object.freeze({ x: 510, y: -90 }),
    z: Object.freeze({ base: 465, top: 472 }),
    // Its apartment_lobby stands at world x -1 (layer 749).
    lobbyShift: -33,
    propTops: Object.freeze([]),
  }),
});
export const TOWER_RESTORE_IDS = Object.freeze(Object.keys(TOWER_RESTORES));

/** The clean pieces' sizes (their SWF stages, world px) and how they stack. */
export const RESTORED_PIECES = Object.freeze({
  base: Object.freeze({ sprite: 'apartment_exterior', w: 646, h: 699, archDx: -42, archLift: 34 }),
  // `first`: the first floor's foot over the base's top (its band lies one floor pitch over the base's
  // first band: 239.5 - 185 = 54.5 from the base's top, the topper's band 172 from its own); `rise` the floor pitch.
  topper: Object.freeze({ sprite: 'apartment_topper_1', w: 645, h: 198, first: 80.5, rise: 185 }),
  door: Object.freeze({ sprite: 'door_asset_apartment_exterior', w: 86, h: 157 }),
  count: 2,
});
/** The ruin's door (door_asset_abandoned_apt_1), for putting it back. */
export const RUIN_DOOR = Object.freeze({ sprite: 'door_asset_abandoned_apt_1', w: 120, h: 179 });
/** The restored lobby's street door (Louise Pasture Villa's EXIT door). */
export const RESTORED_LOBBY_DOOR = Object.freeze({ sprite: 'door_asset_apartment_hall_right', w: 90, h: 250 });
export const RUIN_LOBBY_DOOR = Object.freeze({ sprite: 'door_asset_abandoned_apartment_int_01a', w: 79, h: 250 });
/** The 2012-05-10 dressing on the tower streets. */
export const RUIN_DECO = /^abandoned_apt_/;
export const RESTORED_DECO_PREFIX = 'apttower_';

const sameTsid = (a, b) => String(a || '').length > 1 && String(a || '').slice(1) === String(b || '').slice(1);
/** The restoration whose tower street this is, or null. */
export const restoreForStreet = (tsid) => Object.values(TOWER_RESTORES).find((r) => sameTsid(r.street, tsid)) || null;
/** The restoration whose lobby this is, or null. */
export const restoreForLobby = (tsid) => Object.values(TOWER_RESTORES).find((r) => sameTsid(r.lobby, tsid)) || null;
/** The restoration of a project id, or null. */
export const restoreForJob = (jobId) => Object.values(TOWER_RESTORES).find((r) => r.jobId === String(jobId || '')) || null;

/**
 * Where the tower's project board stands (lane aptboard, Austin 2026-12-12: "the project placement could be
 * better. Maybe put it outside in front? Or maybe it inside further?"): on the tower street beside the front
 * door (`boardSpot`), in the lobby beside the notice board (`lobbyBoardSpot`). World px, x the middle, y the
 * foot on the walk line; null on any other street (the planner places its board as ever).
 * features/street-jobs-feature.js placementGroups seats it there as a fixed point.
 */
export function towerBoardSpot(tsid) {
  const street = restoreForStreet(tsid);
  if (street) return street.boardSpot || null;
  return restoreForLobby(tsid)?.lobbyBoardSpot || null;
}

/**
 * The restored tower's pieces on its street, world px (x the middle, y the foot), back to front: the base, then
 * each floor over it (each in front of the one below, its foot over the lower one's roof).
 */
export function restoredTowerPieces(restore) {
  const r = typeof restore === 'string' ? TOWER_RESTORES[restore] : restore;
  if (!r) return [];
  const { base: B, topper: T } = RESTORED_PIECES;
  const x = r.door.x - B.archDx;
  const foot = r.door.y + B.archLift;
  const top = foot - B.h;
  const out = [{ id: `${RESTORED_DECO_PREFIX}base`, sprite: B.sprite, x, y: foot, w: B.w, h: B.h, z: r.z.base }];
  for (let i = 0; i < RESTORED_PIECES.count; i += 1) {
    out.push({ id: `${RESTORED_DECO_PREFIX}floor_${i + 1}`, sprite: T.sprite, x, y: Math.round(top + T.first - i * T.rise), w: T.w, h: T.h, z: r.z.top + i });
  }
  return out.map((d) => ({ ...d, r: 0 }));
}

/* ------------------------------------------------------------------ */
/* The project                                                          */
/* ------------------------------------------------------------------ */

const work = (id, bucket, group, classIds, skill, num, baseCost, energy, wear, verb, verbPast, desc) => ({
  id, bucket, group, type: 'work', classId: classIds[0], classIds, ...(skill ? { skill } : {}), num, baseCost, energy, wear, verb, verbPast, desc,
});
const item = (id, bucket, group, classId, num, baseCost, desc) => ({ id, bucket, group, type: 'item', classId, num, baseCost, desc });

/** The street upgrade class's rewards (job_standard3_for_street_upgrades). */
const UPGRADE_REWARDS = Object.freeze({ xp: 4000, mood: 1000, energy: 1000 });
const UPGRADE_PERFORMANCE = Object.freeze({ xp: 100, dropTables: Object.freeze(['street_creation_rewards_a']) });
const COMPLETION =
  '<b>Restore {job_location}</b><br><br>Hey buddy, that was a hard one, but with your help we got that done! You did {job_participation}% of the work, nice.<split butt_txt="View Rewards" />Here\'s some stuff to thank you.';
const DESC = "We don't need to be living in such conditions. Our apartments need a cleanup! They've been neglected these past 14 years. Clear out the rubble, mend the walls and hang new doors and windows to help bring them back like new.";

const phaseClass = (title, requirements) => ({
  type: 2,
  title,
  desc: DESC,
  completion: COMPLETION,
  requirements,
  rewards: { ...UPGRADE_REWARDS },
  performance: { xp: UPGRADE_PERFORMANCE.xp, dropTables: [...UPGRADE_PERFORMANCE.dropTables] },
  performancePercent: 0,
  performanceCutoff: 10,
  blockers: [],
  hireOnly: [],
});

/**
 * The three phases (source amounts; the board divides them as every project: js/street-jobs.js soloNeed).
 * Base costs are Glitch's for each item and kind of work (the street-building classes').
 */
export const TOWER_RESTORE_CLASSES = Object.freeze({
  // 4,800 + 5,000 + 5,000 + 6,600 + 5,580 = 26,980.
  job_apt_tower_restore_1: phaseClass('Clear Out the Tower', [
    work('rat1', '1', 1, ['shovel', 'ace_of_spades'], null, 600, 8, 6, 1, 'clear', 'cleared', 'Clear the rubble'),
    item('rat2', '1', 1, 'plank', 1000, 5, 'Contribute Planks - 1000 needed!'),
    work('rat3', '1', 2, ['fancy_pick', 'pick'], 'mining_1', 500, 10, 7, 1, 'break up', 'broke up', 'Break up the fallen stone'),
    work('rat4', '2', 1, ['construction_tool'], null, 600, 11, 9, 1, 'pry', 'pried', 'Pry the boards off the windows'),
    item('rat5', '2', 2, 'hearty_groddle_sammich', 60, 93, 'Contribute Hearty Groddle Sammiches - 60 needed!'),
  ]),
  // 9,000 + 3,200 + 4,800 + 7,500 + 5,500 = 30,000.
  job_apt_tower_restore_2: phaseClass('Mend the Walls', [
    item('rat6', '1', 1, 'grade_aa_earth_block', 60, 150, 'Contribute Urth Blocks - 60 needed!'),
    item('rat7', '1', 1, 'barnacle', 400, 8, 'Contribute Mortar Barnacles - 400 needed!'),
    work('rat8', '1', 2, ['tinkertool'], 'tinkering_3', 400, 12, 4, 2, 'construct', 'constructed', 'Rebuild the broken walls'),
    item('rat9', '2', 1, 'barnacle_talc', 500, 15, 'Contribute Barnacle Talc - 500 needed!'),
    work('rat10', '2', 2, ['construction_tool'], null, 500, 11, 9, 1, 'plaster', 'plastered', 'Plaster the walls'),
  ]),
  // 4,500 + 6,000 + 6,500 + 7,500 + 4,400 = 28,900.
  job_apt_tower_restore_3: phaseClass('Hang the Doors and Windows', [
    item('rat11', '1', 1, 'board', 150, 30, 'Contribute Boards - 150 needed!'),
    item('rat12', '1', 1, 'plain_metal', 200, 30, 'Contribute Plain Metal Ingots - 200 needed!'),
    work('rat13', '1', 2, ['tinkertool'], 'engineering_1', 500, 13, 6, 2, 'assemble', 'assembled', 'Make the window frames'),
    item('rat14', '2', 1, 'plain_crystal', 25, 300, 'Contribute Plain Crystals - 25 needed!'),
    work('rat15', '2', 2, ['construction_tool'], null, 400, 11, 9, 1, 'hang', 'hung', 'Hang the new front door'),
  ]),
});
/** The phases in order, with Glitch's ten minutes between street-building phases (delay_seconds 600) in solo. */
export const TOWER_RESTORE_PHASES = Object.freeze([
  Object.freeze({ classTsid: 'job_apt_tower_restore_1', order: 1, delaySeconds: 0, label: 'Clear Out the Tower' }),
  Object.freeze({ classTsid: 'job_apt_tower_restore_2', order: 2, delaySeconds: 600, label: 'Mend the Walls' }),
  Object.freeze({ classTsid: 'job_apt_tower_restore_3', order: 3, delaySeconds: 600, label: 'Hang the Doors and Windows' }),
]);

/**
 * Online pacing for community tower restorations (Austin 2026-12-15):
 * - divisor 10 (5x larger than SOLO_DIVISOR 50) so whole-building asks aren't cleared in 1-2 clicks;
 * - 8 hours (28,800 s) between phases so players across timezones can join across 1-2 days.
 * Solo stays at SOLO_DIVISOR / 10-minute delays so an offline player is never stuck waiting.
 */
export const TOWER_RESTORE_ONLINE_DIVISOR = 10;
export const TOWER_RESTORE_ONLINE_DELAY_SECONDS = 8 * 60 * 60;

const isMultiplayerPage = () => globalThis?.GRODDLE_MODE === 'multiplayer';

/** The project for one tower: a street upgrade of its street, offered there and in its lobby. */
export function towerRestoreJob(restore, opts = {}) {
  const r = typeof restore === 'string' ? TOWER_RESTORES[restore] : restore;
  const online = opts?.online ?? isMultiplayerPage();
  return {
    kind: 'upgrade',
    street: r.street,
    label: r.streetLabel,
    hub: r.hub,
    hubId: r.hubId,
    title: `Restore ${r.label}`,
    desc: `We don't need to be living in such conditions. Our apartments need a cleanup! They've been neglected these past 14 years. Clear out the rubble, mend the walls and hang new doors and windows to help bring ${r.label} back like new.`,
    phases: TOWER_RESTORE_PHASES.map((p, i) => ({
      ...p,
      ...(online && i > 0 ? { delaySeconds: TOWER_RESTORE_ONLINE_DELAY_SECONDS } : {}),
    })),
    ...(online ? { divisor: TOWER_RESTORE_ONLINE_DIVISOR } : {}),
    made: APT_RESTORE_MADE,
    tower: r.tower,
    kindLabel: 'Tower Restoration',
  };
}

/** The upgrade tree row for one tower's street: the ruin, and the one way up. */
export function towerRestoreUpgrade(restore) {
  const r = typeof restore === 'string' ? TOWER_RESTORES[restore] : restore;
  return {
    tree: 'apt_tower',
    level: 1,
    made: APT_RESTORE_MADE,
    current: { id: 'abandoned', name: `Abandoned ${r.label}`, desc: 'Boarded windows, fallen stone and old posters.', level: 1 },
    options: [{
      id: APT_RESTORE_OPTION,
      name: `${r.label}, restored`,
      desc: 'Clean plaster, new windows and the round-window front door, with a tidy lobby inside.',
      level: 2,
    }],
  };
}

/* ------------------------------------------------------------------ */
/* The switch (dormant until Austin turns a tower on)                   */
/* ------------------------------------------------------------------ */

/**
 * Austin 2026-12-12: the restorations ship dormant (Glitchmas first). Until a tower is switched on its project
 * is in the code and the data but nowhere for a player: no board, no "Project available", not featured, not
 * announced, and its street, lobby and Home window picture stay exactly the 2012 ruin.
 *
 * - Online an administrator starts each tower from the console (Players tab, Apartment towers card: the site's
 *   src/AdminAptTowers.php, the realtime server's signed apt_tower call, apt_towers.go). The server keeps it as
 *   world state; its hello says which are started (`aptTowers`) and a start is told to everyone online
 *   (`apt_towers`). Not started, it offers neither project, takes nothing for it and never features it.
 * - Solo has no server: APT_TOWER_PROJECTS_SOLO (a game release turns a tower on solo).
 * - QA preview (solo only, never saved): `&aptproject=all|gregarious|sabudana` switches a tower's project on
 *   for the page; `&aptrestored=` (qaRestoredTowers) shows the restored look whatever the switch.
 */
/** Solo has Gregarious Towers open (Austin 2026-12-14); Sabudana Drama stays dormant until opened. */
export const APT_TOWER_PROJECTS_SOLO = Object.freeze(['gregarious']);

const projectsOn = new Set();
const projectListeners = new Set();

/** The towers (js/tower-floors.js ids) a page starts with switched on: solo the constant and &aptproject; online none until the hello. */
export function towerProjectsFromPage(scope = globalThis) {
  try {
    if (scope?.GRODDLE_MODE === 'multiplayer') return [];
    const qa = qaRestoredTowers(new URLSearchParams(scope?.location?.search || '').get('aptproject'));
    return [...new Set([...APT_TOWER_PROJECTS_SOLO, ...(qa || [])])].filter((id) => TOWER_RESTORES[id]).sort();
  } catch {
    return [...APT_TOWER_PROJECTS_SOLO];
  }
}

/** Is this tower's project switched on? */
export const towerProjectOn = (towerId) => projectsOn.has(String(towerId || ''));
/** The towers switched on, sorted. */
export const towerProjectsOn = () => [...projectsOn].sort();

/** Switch the towers in `list` on and the others off (the server's hello online). Returns whether anything changed. */
export function setTowerProjects(list) {
  const want = [...new Set((Array.isArray(list) ? list : []).map(String).filter((id) => TOWER_RESTORES[id]))].sort();
  if (want.join() === towerProjectsOn().join()) return false;
  projectsOn.clear();
  for (const id of want) projectsOn.add(id);
  for (const fn of projectListeners) {
    try {
      fn(towerProjectsOn());
    } catch (err) {
      console.warn('apartment tower switch', err);
    }
  }
  return true;
}

/** Call fn(list) whenever the switch changes; returns the unsubscribe. */
export function onTowerProjects(fn) {
  projectListeners.add(fn);
  return () => projectListeners.delete(fn);
}

setTowerProjects(towerProjectsFromPage());

/**
 * Put the switched-on towers' projects into a street projects catalog (js/street-jobs.js shape: jobs, classes,
 * byStreet, upgrades) and take the others out; `on` defaults to the switch. As often as asked; returns whether it
 * changed anything. Each is offered on its tower's street and in its lobby (both boards are the one project).
 */
export function mergeTowerRestores(catalog, on = towerProjectsOn(), opts = {}) {
  if (!catalog || typeof catalog !== 'object') return false;
  catalog.jobs ||= {};
  catalog.classes ||= {};
  catalog.byStreet ||= {};
  catalog.upgrades ||= {};
  if (!catalog._towerRestoresMerged) Object.defineProperty(catalog, '_towerRestoresMerged', { value: new Set(), enumerable: false, configurable: true });
  const merged = catalog._towerRestoresMerged;
  const want = new Set(on);
  let changed = false;
  for (const r of Object.values(TOWER_RESTORES)) {
    if (want.has(r.tower) && !merged.has(r.tower)) {
      for (const p of TOWER_RESTORE_PHASES) if (!catalog.classes[p.classTsid]) catalog.classes[p.classTsid] = JSON.parse(JSON.stringify(TOWER_RESTORE_CLASSES[p.classTsid]));
      catalog.jobs[r.jobId] = towerRestoreJob(r, opts);
      if (!catalog.upgrades[r.street]) catalog.upgrades[r.street] = towerRestoreUpgrade(r);
      for (const tsid of [r.street, r.lobby]) {
        const list = (catalog.byStreet[tsid] ||= []);
        if (!list.includes(r.jobId)) list.push(r.jobId);
      }
      merged.add(r.tower);
      changed = true;
    } else if (!want.has(r.tower) && merged.has(r.tower)) {
      delete catalog.jobs[r.jobId];
      if (catalog.upgrades[r.street]?.made === APT_RESTORE_MADE) delete catalog.upgrades[r.street];
      for (const tsid of [r.street, r.lobby]) {
        const list = catalog.byStreet[tsid];
        if (!list) continue;
        const i = list.indexOf(r.jobId);
        if (i >= 0) list.splice(i, 1);
        if (!list.length) delete catalog.byStreet[tsid];
      }
      merged.delete(r.tower);
      changed = true;
    }
  }
  // The phases are the towers' own: gone with the last one switched off.
  if (changed && !merged.size) for (const p of TOWER_RESTORE_PHASES) delete catalog.classes[p.classTsid];
  if (changed) Object.defineProperty(catalog, '_boardsVersion', { value: (catalog._boardsVersion || 0) + 1, enumerable: false, writable: true, configurable: true });
  return changed;
}

/** Is `option` (an upgradeOption row, or its id) the restored tower? */
export const isRestoredOption = (option) => (typeof option === 'string' ? option : option?.id) === APT_RESTORE_OPTION;

/* ------------------------------------------------------------------ */
/* The look                                                             */
/* ------------------------------------------------------------------ */

/** What a street looked like before it was restored here (keyed by its cached street JSON). */
const RUIN = new WeakMap();
const middleground = (street) => (street?.layers || []).find((l) => l.id === 'middleground') || null;

/**
 * The tower street in its 2011 look (`restored`) or its 2012 one: the ruin's decos and door, or the clean
 * tower and its door. Works in place on the cached street JSON, both ways, as often as asked; other decos
 * (other features' too) are left alone. Returns 'restored', 'ruin', or null for another street.
 */
export function applyTowerStreetLook(street, restored) {
  const r = restoreForStreet(street?.tsid);
  const mg = middleground(street);
  if (!r || !mg || !Array.isArray(mg.decos)) return null;
  let kept = RUIN.get(street);
  // Never restored here: the ruin is what the street already is, so it is left exactly as it came.
  if (!kept && !restored) return 'ruin';
  if (!kept) {
    kept = { decos: mg.decos.filter((d) => RUIN_DECO.test(d.sprite || '')).map((d) => ({ ...d })) };
    RUIN.set(street, kept);
  }
  const door = (street.doors || []).find((d) => d.id === r.door.id);
  mg.decos = mg.decos.filter((d) => !RUIN_DECO.test(d.sprite || '') && !String(d.id || '').startsWith(RESTORED_DECO_PREFIX));
  if (restored) {
    mg.decos.push(...restoredTowerPieces(r));
    if (door) Object.assign(door, { sprite: RESTORED_PIECES.door.sprite, w: RESTORED_PIECES.door.w, h: RESTORED_PIECES.door.h });
  } else {
    mg.decos.push(...kept.decos.map((d) => ({ ...d })));
    if (door) Object.assign(door, RUIN_DOOR);
  }
  return restored ? 'restored' : 'ruin';
}

const deco = (sprite, x, y, w, h, z, extra = {}) => ({ sprite, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), z, r: 0, ...extra });

/** The restored lobby's layers (Louise Pasture Villa's hall: js/louise-pasture-villa.js hallDecos, middlegroundDecos). */
export function restoredLobbyLayers(restore, { w = 1500, h = 642 } = {}) {
  const r = typeof restore === 'string' ? TOWER_RESTORES[restore] : restore;
  const dx = r.lobbyShift || 0;
  return [
    {
      id: 'T_apttower_hall',
      name: 'hall',
      z: -4,
      w,
      h,
      decos: [
        deco('apartment_lobby', 782 + dx, 642, 1563, 643, 1, { id: `${RESTORED_DECO_PREFIX}lobby` }),
        deco('apartment_poster_discover_ix', 417 + dx, 375, 300, 173, 2, { id: `${RESTORED_DECO_PREFIX}poster` }),
      ],
    },
    {
      id: 'middleground',
      name: 'middleground',
      z: 0,
      w,
      h,
      decos: [
        deco('apartment_lobby_door_separated', 735 + dx, -94, 95, 252, 1, { id: `${RESTORED_DECO_PREFIX}doorway` }),
        deco('apartment_lobby_stairs_separated', 688 + dx, -55, 200, 98, 2, { id: `${RESTORED_DECO_PREFIX}steps` }),
        deco('apartment_xsection_top_1', 417 + dx, -612, 2328, 31, 3, { id: `${RESTORED_DECO_PREFIX}top`, flip: true }),
      ],
    },
  ];
}
/** The villa's hall colours for the sky behind the hall (js/louise-pasture-villa.js). */
export const RESTORED_LOBBY_GRADIENT = Object.freeze({ top: 'CFC7B6', bottom: '6B5A3E' });

/**
 * The lobby in its 2011 look (`restored`: the villa's hall, swept) or its 2012 one, in place on the cached
 * street JSON, both ways. Doors (their connects), the lift and the floor stay; only the street door's art
 * changes, and Gregarious Towers' prop tops go with the props. Returns 'restored', 'ruin', or null.
 */
export function applyTowerLobbyLook(street, restored) {
  const r = restoreForLobby(street?.tsid);
  if (!r || !Array.isArray(street.layers)) return null;
  let kept = RUIN.get(street);
  if (!kept && !restored) return 'ruin'; // never restored here: left exactly as it came
  if (!kept) {
    kept = {
      layers: street.layers,
      platforms: street.platforms,
      hadGradient: Object.hasOwn(street, 'gradient'),
      gradient: street.gradient,
    };
    RUIN.set(street, kept);
  }
  const door = (street.doors || []).find((d) => d.id === r.lobbyDoor);
  if (restored) {
    const { w = 1500, h = 642 } = kept.layers.find((l) => l.id === 'middleground') || {};
    street.layers = restoredLobbyLayers(r, { w, h });
    street.platforms = kept.platforms.filter((p) => !r.propTops.includes(p.id));
    street.gradient = { ...RESTORED_LOBBY_GRADIENT };
    if (door) Object.assign(door, RESTORED_LOBBY_DOOR);
  } else {
    street.layers = kept.layers;
    street.platforms = kept.platforms;
    if (kept.hadGradient) street.gradient = kept.gradient;
    else delete street.gradient;
    if (door) Object.assign(door, RUIN_LOBBY_DOOR);
  }
  return restored ? 'restored' : 'ruin';
}

/** Last-seen restored towers on multiplayer (localStorage memo, so a reload draws the clean tower on frame 1). */
export const APT_RESTORED_MEMO_KEY = 'groddle.aptTowersRestored.v1';

/** PURE: read the remembered set of restored tower ids from storage. */
export function readRestoredMemo(storage) {
  const out = new Set();
  if (!storage?.getItem) return out;
  try {
    const raw = JSON.parse(storage.getItem(APT_RESTORED_MEMO_KEY) || '[]');
    if (Array.isArray(raw)) {
      for (const id of raw) if (TOWER_RESTORES[String(id)]) out.add(String(id));
    }
  } catch { /* ignore corrupt memo */ }
  return out;
}

/** PURE: write the remembered set of restored tower ids to storage. */
export function writeRestoredMemo(storage, ids) {
  if (!storage?.setItem) return;
  try {
    const clean = [...new Set([...(ids || [])].map(String).filter((id) => TOWER_RESTORES[id]))].sort();
    storage.setItem(APT_RESTORED_MEMO_KEY, JSON.stringify(clean));
  } catch { /* quota or private mode */ }
}

/**
 * The QA switch (solo only, never saved): `?aptrestored=` all | 1 | gregarious | sabudana | a list, or none.
 * Returns the set of tower ids shown restored, or null for no override.
 */
export function qaRestoredTowers(value) {
  if (value == null) return null;
  const v = String(value).trim().toLowerCase();
  if (v === 'none' || v === '0' || v === 'off') return new Set();
  if (v === '' || v === '1' || v === 'all' || v === 'on') return new Set(TOWER_RESTORE_IDS);
  return new Set(v.split(',').map((s) => s.trim()).filter((s) => TOWER_RESTORES[s]));
}
