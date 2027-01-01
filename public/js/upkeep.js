/**
 * Cleanups (lane upkeep, Austin 2026-12-17; ours: Glitch had no upkeep projects). Once every street was built, a
 * cleanup a day keeps the shared projects going: "Saturday, starting in the morning: tower alternating between the
 * 2 apartments. Sunday to Friday, starting in the morning: 1 random street. Make it shows up for everyone as the
 * featured project. Don't start a new one if the current featured isn't completed. Make them in scale to the
 * current tower project." And the look: "dirty but not completely run down".
 *
 * Pure data and rules (no Pixi, no DOM). The realtime server runs the schedule (groddle-afternoon-server upkeep.go:
 * 9 AM Eastern every day: Saturday a restored apartment tower, Sunday to Friday a random street; nothing new while
 * the featured project is unfinished) and says which cleanup runs (hello `upkeep`, then {"t":"upkeep","job":id});
 * features/upkeep-feature.js draws the dirt and street-jobs-feature offers the running one on its board (mergeUpkeep).
 *
 * - The jobs: `clean-gregarious` and `clean-sabudana` (each tower's front and lobby, three stages 8 hours apart
 *   online, as its restoration), and `clean-s01`..`clean-s24`, two stages 6 hours apart online on one street each.
 *   Ids stay within the 16 characters a project message carries. kind 'upkeep': no road, no vote, no street look
 *   changes; done, it stays done until the server runs it again.
 * - The size: each stage is about as big as a stage of a tower restoration (js/apartment-tower-restore.js, about
 *   27,000 base cost at the source, divisor 10 online). Tower cleanups use the towers' 15% share cap (~7 players a
 *   stage); street cleanups use a tighter 8% share cap (~13 players a stage) before the cap lifts after 12 hours.
 *   Every tool is one a new player can carry without a skill (shovel, hoe, watering can, hatchet, construction tool).
 * - The streets: the 24 outdoor streets most players talked on in local chat (2026-11-18 to 2026-12-17), at most a
 *   few a region; never the tower streets (their cleanup is the tower's), halls, machine rooms, Quarters, Louise
 *   Pasture (kept as it is: a player asked, 2026-12-17) or Groddle Forest Junction (the Glitchmas Tree).
 * - The dirt: Tiny Speck's own decos laid over the clean street (soil, leaves, papers, puddles, damp stains, moss,
 *   torn posters), never boards, rubble or bare brick. Each piece has `clearAt` (0..1): it shows while the cleanup
 *   is less far along than that, so the dirt goes a piece at a time as people help, a third with each tower stage.
 */

import { TOWER_RESTORES, restoreForLobby, restoreForStreet, restoredTowerPieces } from './apartment-tower-restore.js?v=a0b3924b';

export const UPKEEP_KIND = 'upkeep';
export const UPKEEP_MADE = 'upkeep';
/** Online, as a tower restoration (TOWER_RESTORE_ONLINE_DIVISOR, _DELAY_SECONDS); streets pace two stages 6 hours apart. */
export const UPKEEP_ONLINE_DIVISOR = 10;
export const UPKEEP_ONLINE_DELAY_SECONDS = 8 * 60 * 60;
export const UPKEEP_STREET_ONLINE_DELAY_SECONDS = 6 * 60 * 60;
/** A cleanup's deco ids start so (features/upkeep-feature.js finds its pieces by them). */
export const DIRT_PREFIX = 'upkeep_dirt_';

/** The towers' cleanups (a tower is cleaned only once restored: upkeep.go picks among those). */
export const UPKEEP_TOWERS = Object.freeze(
  Object.fromEntries(Object.values(TOWER_RESTORES).map((r) => [r.tower, Object.freeze({ id: `clean-${r.tower}`, tower: r.tower, tsid: r.street, lobby: r.lobby, label: r.label, hub: r.hub, hubId: r.hubId })])),
);

/** The streets in turn (the server picks one at random among those not cleaned in the last two weeks). */
export const UPKEEP_STREETS = Object.freeze([
  Object.freeze({ id: 'clean-s01', tsid: 'GCR3MQK9NPJ191K', label: 'Alpine Vista', hub: 'Groddle Heights', hubId: '64' }),
  Object.freeze({ id: 'clean-s02', tsid: 'GCRMCBQCRN12OFL', label: 'Brunnan Bafflings', hub: 'Alakol', hubId: '76' }),
  Object.freeze({ id: 'clean-s03', tsid: 'GLI32HBOUTD1GQV', label: 'Marylpole Mount', hub: 'Groddle Meadow', hubId: '58' }),
  Object.freeze({ id: 'clean-s04', tsid: 'GA9DNT3I2U22RS7', label: 'Nandak Intention', hub: 'Ilmenskie Deeps', hubId: '78' }),
  Object.freeze({ id: 'clean-s05', tsid: 'GLIF37ASJFE1AVQ', label: 'Doon Way', hub: 'Groddle Forest', hubId: '56' }),
  Object.freeze({ id: 'clean-s06', tsid: 'GCR168ITRSL1498', label: 'Beesfast Heave', hub: 'Groddle Heights', hubId: '64' }),
  Object.freeze({ id: 'clean-s07', tsid: 'GHV1IM9C23124HD', label: 'Simean Dims', hub: 'Alakol', hubId: '76' }),
  Object.freeze({ id: 'clean-s08', tsid: 'GLICF642CTI16R1', label: 'Peatland Moors', hub: 'Shimla Mirch', hubId: '63' }),
  Object.freeze({ id: 'clean-s09', tsid: 'GCR1356LOEM1NUI', label: 'Camsteeple Strat', hub: 'Groddle Forest', hubId: '56' }),
  Object.freeze({ id: 'clean-s10', tsid: 'GIF101NCNU112O2', label: 'Oktyabrya', hub: 'Uralia', hubId: '51' }),
  Object.freeze({ id: 'clean-s11', tsid: 'GLI23D3LDHD1FQA', label: 'Northwest Passage', hub: 'Groddle Forest', hubId: '56' }),
  Object.freeze({ id: 'clean-s12', tsid: 'GA99CL11LSA2M35', label: 'Fitadara Fry', hub: 'Kalavana', hubId: '99' }),
  Object.freeze({ id: 'clean-s13', tsid: 'GIFU9C04IE72O8K', label: 'Xhola Mades', hub: 'Tamila', hubId: '92' }),
  Object.freeze({ id: 'clean-s14', tsid: 'GUVTEIMAL2F2UMM', label: 'Mincedoathe Formation', hub: 'Rasana', hubId: '109' }),
  Object.freeze({ id: 'clean-s15', tsid: 'GUVUETG9K6G2HAO', label: 'Ghara Gulley', hub: 'Rasana', hubId: '109' }),
  Object.freeze({ id: 'clean-s16', tsid: 'GLI2V0UN7RD1T2J', label: 'Hechey Track', hub: 'Groddle Forest', hubId: '56' }),
  Object.freeze({ id: 'clean-s17', tsid: 'GCRHJHOFQNL1PHP', label: 'Newcot Close', hub: 'Groddle Heights', hubId: '64' }),
  Object.freeze({ id: 'clean-s18', tsid: 'GIF154IEV872JTD', label: 'Tejj Trades', hub: 'Tamila', hubId: '92' }),
  Object.freeze({ id: 'clean-s19', tsid: 'GA9DURMSIAA2S1T', label: 'Nandu Pitha', hub: 'Kalavana', hubId: '99' }),
  Object.freeze({ id: 'clean-s20', tsid: 'GUVSMJ94HKF2V3J', label: 'Karka Dakam', hub: 'Rasana', hubId: '109' }),
  Object.freeze({ id: 'clean-s21', tsid: 'GCR11DNA3EL10TD', label: 'Briarset Croft', hub: 'Groddle Meadow', hubId: '58' }),
  Object.freeze({ id: 'clean-s22', tsid: 'GTJ9IM9AFAO1C44', label: 'Tlemcen', hub: 'Shimla Mirch', hubId: '63' }),
  Object.freeze({ id: 'clean-s23', tsid: 'GA9KL81E1D82ABT', label: 'Bettano Testament', hub: 'Muufo', hubId: '97' }),
  Object.freeze({ id: 'clean-s24', tsid: 'GTJOCVQUMHV1K83', label: 'Koita Clutter', hub: 'Chakra Phool', hubId: '72' }),
]);

const sameTsid = (a, b) => String(a || '').length > 1 && String(a || '').slice(1) === String(b || '').slice(1);

/** Every cleanup by id: { id, kind: 'tower'|'street', tsid, lobby?, tower?, label, hub, hubId }. */
export const UPKEEP_JOBS = Object.freeze(
  Object.fromEntries([
    ...Object.values(UPKEEP_TOWERS).map((t) => [t.id, Object.freeze({ ...t, kind: 'tower' })]),
    ...UPKEEP_STREETS.map((s) => [s.id, Object.freeze({ ...s, kind: 'street' })]),
  ]),
);
export const UPKEEP_IDS = Object.freeze(Object.keys(UPKEEP_JOBS));
export const isUpkeepJob = (id) => Object.hasOwn(UPKEEP_JOBS, String(id || ''));
/** The cleanup whose dirt stands on `tsid` (a cleanup's street, or a tower's lobby), or null. */
export function upkeepForStreet(id, tsid) {
  const u = UPKEEP_JOBS[String(id || '')];
  if (!u) return null;
  if (sameTsid(u.tsid, tsid)) return { ...u, where: 'street' };
  if (u.lobby && sameTsid(u.lobby, tsid)) return { ...u, where: 'lobby' };
  return null;
}

/* ------------------------------------------------------------------ */
/* The project                                                          */
/* ------------------------------------------------------------------ */

const work = (id, classIds, num, baseCost, energy, verb, verbPast, desc) => ({
  id, bucket: '1', group: 1, type: 'work', classId: classIds[0], classIds, num, baseCost, energy, wear: 1, verb, verbPast, desc,
});
const item = (id, classId, num, baseCost, desc) => ({ id, bucket: '1', group: 1, type: 'item', classId, num, baseCost, desc });
const SHOVEL = ['shovel', 'ace_of_spades'];
const HOE = ['hoe', 'high_class_hoe'];
const CAN = ['watering_can', 'irrigator_9000'];
const HATCHET = ['hatchet', 'class_axe'];
const TOOL = ['construction_tool'];

/** The street upgrade class's rewards (job_standard3_for_street_upgrades), as a tower restoration's. */
const REWARDS = Object.freeze({ xp: 4000, mood: 1000, energy: 1000 });
const PERFORMANCE = Object.freeze({ xp: 100, dropTables: Object.freeze(['street_creation_rewards_a']) });
const COMPLETION = '<b>Clean Up {job_location}</b><br><br>Look at that, sparkling again! You did {job_participation}% of the work, thanks.<split butt_txt="View Rewards" />Here\'s some stuff to thank you.';
const TOWER_DESC = 'Mud on the steps, leaves in the corners and damp on the walls: the tower needs a good clean. Sweep, scrub and tidy it up with everyone.';
const STREET_DESC = "Mud on the path, leaves everywhere and old posters blowing about. Give the street a good clean with everyone and it'll be lovely again.";

const phaseClass = (title, desc, requirements) => ({
  type: 2,
  title,
  desc,
  completion: COMPLETION,
  requirements,
  rewards: { ...REWARDS },
  performance: { xp: PERFORMANCE.xp, dropTables: [...PERFORMANCE.dropTables] },
  performancePercent: 0,
  performanceCutoff: 10,
  performanceMinPercent: 3,
  blockers: [],
  hireOnly: [],
});

/**
 * The stages at source amounts (the board divides them: js/street-jobs.js soloNeed). Each about a tower
 * restoration stage's size (26,980 / 30,000 / 28,900 there), with Glitch's base cost for each item and kind of work.
 */
export const UPKEEP_CLASSES = Object.freeze({
  // 4,800 + 4,200 + 5,600 + 5,000 + 4,500 = 24,100.
  job_upkeep_tower_1: phaseClass('Sweep the Floors', TOWER_DESC, [
    work('up1', SHOVEL, 600, 8, 6, 'scoop', 'scooped', 'Scoop up the mud'),
    work('up2', HOE, 600, 7, 5, 'pull', 'pulled', 'Pull the weeds by the door'),
    work('up3', CAN, 700, 8, 6, 'wash', 'washed', 'Wash the floors'),
    item('up4', 'plank', 1000, 5, 'Contribute Planks for new doormats - 1000 needed!'),
    item('up5', 'earth', 1500, 3, 'Contribute Lumps of Earth for the planters - 1500 needed!'),
  ]),
  // 5,600 + 6,600 + 5,000 + 4,500 + 5,000 = 26,700.
  job_upkeep_tower_2: phaseClass('Scrub the Walls', TOWER_DESC, [
    work('up6', CAN, 700, 8, 6, 'scrub', 'scrubbed', 'Scrub off the damp stains'),
    work('up7', TOOL, 600, 11, 9, 'scrape', 'scraped', 'Scrape off the old posters'),
    work('up8', HATCHET, 500, 10, 7, 'trim', 'trimmed', 'Trim back the moss'),
    item('up9', 'barnacle_talc', 300, 15, 'Contribute Barnacle Talc to touch up the plaster - 300 needed!'),
    item('up10', 'general_vapour', 1000, 5, 'Contribute General Vapour to freshen the air - 1000 needed!'),
  ]),
  // 4,900 + 4,800 + 5,500 + 5,000 + 10,840 = 31,040.
  job_upkeep_tower_3: phaseClass('Tidy Up', TOWER_DESC, [
    work('up11', HOE, 700, 7, 5, 'rake', 'raked', 'Rake up the last leaves'),
    work('up12', CAN, 600, 8, 6, 'polish', 'polished', 'Polish the windows'),
    work('up13', TOOL, 500, 11, 9, 'fix', 'fixed', 'Fix the sticky door'),
    item('up14', 'loam', 500, 10, 'Contribute Lumps of Loam for the flower boxes - 500 needed!'),
    item('up15', 'fortifying_gruel', 40, 271, 'Contribute Fortifying Gruel for the cleaning crew - 40 needed!'),
  ]),
  // 4,800 + 4,900 + 4,800 + 5,500 + 4,500 = 24,500.
  job_upkeep_street_1: phaseClass('Clean Up the Street', STREET_DESC, [
    work('us1', SHOVEL, 600, 8, 6, 'scoop', 'scooped', 'Scoop up the mud'),
    work('us2', HOE, 700, 7, 5, 'rake', 'raked', 'Rake up the leaves'),
    work('us3', CAN, 600, 8, 6, 'wash', 'washed', 'Wash the path'),
    work('us4', TOOL, 500, 11, 9, 'scrape', 'scraped', 'Scrape off the old posters'),
    item('us5', 'earth', 1500, 3, 'Contribute Lumps of Earth to fill the potholes - 1500 needed!'),
  ]),
  // 6,000 + 4,800 + 4,200 + 5,000 + 5,000 = 25,000.
  job_upkeep_street_2: phaseClass('Tidy Up the Street', STREET_DESC, [
    work('us6', HATCHET, 600, 10, 7, 'trim', 'trimmed', 'Trim back the overgrown weeds'),
    work('us7', CAN, 600, 8, 6, 'scrub', 'scrubbed', 'Scrub the flagstones'),
    work('us8', HOE, 600, 7, 5, 'smooth', 'smoothed', 'Smooth out the path'),
    item('us9', 'plank', 1000, 5, 'Contribute Planks to patch the borders - 1000 needed!'),
    item('us10', 'loam', 500, 10, 'Contribute Lumps of Loam for the verge - 500 needed!'),
  ]),
});
export const UPKEEP_TOWER_PHASES = Object.freeze([
  Object.freeze({ classTsid: 'job_upkeep_tower_1', order: 1, delaySeconds: 0, label: 'Sweep the Floors' }),
  Object.freeze({ classTsid: 'job_upkeep_tower_2', order: 2, delaySeconds: 600, label: 'Scrub the Walls' }),
  Object.freeze({ classTsid: 'job_upkeep_tower_3', order: 3, delaySeconds: 600, label: 'Tidy Up' }),
]);
export const UPKEEP_STREET_PHASES = Object.freeze([
  Object.freeze({ classTsid: 'job_upkeep_street_1', order: 1, delaySeconds: 0, label: 'Clean Up the Street' }),
  Object.freeze({ classTsid: 'job_upkeep_street_2', order: 2, delaySeconds: 600, label: 'Tidy Up the Street' }),
]);

const isMultiplayerPage = () => globalThis?.GRODDLE_MODE === 'multiplayer';

/** A cleanup's project (js/street-jobs.js catalog shape), or null for an unknown id. */
export function upkeepJob(id, opts = {}) {
  const u = UPKEEP_JOBS[String(id || '')];
  if (!u) return null;
  const online = opts?.online ?? isMultiplayerPage();
  const phases = u.kind === 'tower' ? UPKEEP_TOWER_PHASES : UPKEEP_STREET_PHASES;
  const onlineDelay = u.kind === 'tower' ? UPKEEP_ONLINE_DELAY_SECONDS : UPKEEP_STREET_ONLINE_DELAY_SECONDS;
  return {
    kind: UPKEEP_KIND,
    street: u.tsid,
    label: u.label,
    hub: u.hub,
    hubId: u.hubId,
    connecting: [],
    title: `Clean Up ${u.label}`,
    desc: u.kind === 'tower' ? TOWER_DESC : STREET_DESC,
    phases: phases.map((p, i) => ({ ...p, ...(online && i > 0 ? { delaySeconds: onlineDelay } : {}) })),
    ...(online ? { divisor: UPKEEP_ONLINE_DIVISOR } : {}),
    made: UPKEEP_MADE,
    upkeep: u.kind,
    ...(u.tower ? { tower: u.tower } : {}),
    kindLabel: 'Cleanup',
  };
}

/** The streets each cleanup is offered on: its street, and a tower's lobby too. */
export const upkeepOffer = (id) => {
  const u = UPKEEP_JOBS[String(id || '')];
  return u ? [u.tsid, ...(u.lobby ? [u.lobby] : [])] : [];
};

/* ------------------------------------------------------------------ */
/* Which one runs (online the server's word; solo a QA switch)           */
/* ------------------------------------------------------------------ */

let running = '';
const listeners = new Set();
export const upkeepRunning = () => running;
/** Set the running cleanup ('' for none); true when it changed. */
export function setUpkeepRunning(id) {
  const want = isUpkeepJob(id) ? String(id) : '';
  if (want === running) return false;
  running = want;
  for (const fn of listeners) {
    try {
      fn(running);
    } catch (err) {
      console.warn('upkeep switch', err);
    }
  }
  return true;
}
export function onUpkeep(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Put the running cleanup into a street projects catalog (jobs, classes, byStreet) and take any other out. As often
 * as asked; true when it changed anything.
 */
export function mergeUpkeep(catalog, id = running, opts = {}) {
  if (!catalog || typeof catalog !== 'object') return false;
  catalog.jobs ||= {};
  catalog.classes ||= {};
  catalog.byStreet ||= {};
  let changed = false;
  for (const other of UPKEEP_IDS) {
    if (other === id || !catalog.jobs[other]) continue;
    delete catalog.jobs[other];
    for (const tsid of upkeepOffer(other)) {
      const list = catalog.byStreet[tsid];
      if (!list) continue;
      const i = list.indexOf(other);
      if (i >= 0) list.splice(i, 1);
      if (!list.length) delete catalog.byStreet[tsid];
    }
    changed = true;
  }
  const job = id ? upkeepJob(id, opts) : null;
  if (job && !catalog.jobs[id]) {
    for (const p of job.phases) if (!catalog.classes[p.classTsid]) catalog.classes[p.classTsid] = JSON.parse(JSON.stringify(UPKEEP_CLASSES[p.classTsid]));
    catalog.jobs[id] = job;
    for (const tsid of upkeepOffer(id)) {
      const list = (catalog.byStreet[tsid] ||= []);
      if (!list.includes(id)) list.unshift(id);
    }
    changed = true;
  }
  if (changed) Object.defineProperty(catalog, '_boardsVersion', { value: (catalog._boardsVersion || 0) + 1, enumerable: false, writable: true, configurable: true });
  return changed;
}

/* ------------------------------------------------------------------ */
/* How far along, and the dirt                                          */
/* ------------------------------------------------------------------ */

/**
 * How clean it is, 0..1: the stages done plus the current one's share (quest.js get_status, the board's bar).
 * `status` is js/street-jobs.js jobStatus's answer; `perc` the current stage's 0..1.
 */
export function upkeepProgress(status, perc, phases) {
  const n = Math.max(1, Math.floor(Number(phases) || 1));
  if (!status) return 0;
  if (status.status === 'done' || status.status === 'built') return 1;
  const phase = Math.max(0, Math.min(n - 1, Math.floor(Number(status.phase) || 0)));
  // Between stages the last one is done and the next has nothing in it yet.
  const p = status.status === 'delayed' ? 0 : Math.max(0, Math.min(1, Number(perc) || 0));
  return Math.max(0, Math.min(1, (phase + p) / n));
}

/** QA (solo only): `?upkeepdemo=<id>` and `&upkeepstage=0|1|2|3` (stages done: 0..3 towers, 0..2 streets) or a fraction 0..1. */
export function qaUpkeep(demo, stage) {
  const id = String(demo || '').trim();
  if (!isUpkeepJob(id)) return null;
  const s = String(stage ?? '').trim();
  const phases = UPKEEP_JOBS[id].kind === 'tower' ? UPKEEP_TOWER_PHASES.length : UPKEEP_STREET_PHASES.length;
  let progress = 0;
  if (/^\d+$/.test(s) && Number(s) <= phases && !s.includes('.')) progress = Number(s) / phases;
  else if (s !== '' && Number.isFinite(Number(s))) progress = Math.max(0, Math.min(1, Number(s)));
  return { id, progress };
}

/** A tiny seeded random (mulberry32 over the street id), so a street's dirt is the same for everyone. */
export function seeded(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) {
    h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The pieces' art, w x h at the size drawn (the library's stage size, or as the mockup used them). */
const ART = Object.freeze({
  soil_debris1: [100, 34], soil_debris2: [130, 42], soil_debris3: [114, 42], soil_debris4: [158, 38],
  soil_debris5: [232, 40], soil_debris6: [230, 28], soil_debris7: [174, 28],
  fallen_leaves_1: [339, 42],
  arbito_puddle_2: [256, 80],
  juju_grandma_papers_01a_al1: [123, 95], juju_grandma_papers_01b_al1: [124, 72], juju_grandma_papers_01c_al1: [59, 21],
  abandoned_apt_poster_debris_2: [36, 27], abandoned_apt_poster_hoe_2: [56, 77], abandoned_apt_poster_slothknocker_1: [61, 81],
  torn_poster_1: [122, 172],
  moss_3: [189, 36], heights_moss_1: [163, 89], heights_moss_2: [200, 44], stone_moss_1: [189, 64],
  tree_debris_2: [66, 35], dirt_patch_1: [407, 155],
  treemoss_01b_et1: [130, 402], treemoss_dark_01a_et1: [194, 736],
  k04_paper_01: [738, 220], k04_paper_02: [434, 122], flyer: [106, 138], rolled_up_paper: [204, 78],
  k04_pizzabox_01: [1482, 1128], k04_box_01: [792, 650], jar4_empty: [78, 98], broken_vase_piece_1: [80, 32], broken_vase_piece_2: [112, 80],
  ground_spots_dark_1: [628, 70], ground_spots_dark_2: [296, 62], ground_spots1: [382, 108], shadow_irregular_1: [1230, 170],
});
const DAMP = 0x58543a;
const LEAF_TINTS = Object.freeze([0xa86824, 0x96602a, 0xb07a30]);

/** One piece: `art` scaled to width `w`, foot at x, y, with its look. */
function piece(art, x, y, w, extra = {}) {
  const [aw, ah] = ART[art];
  const scale = w / aw;
  return { sprite: art, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.max(1, Math.round(ah * scale)), r: 0, ...extra };
}

/** The walk line's y at x on one platform (world px), and its slope in degrees. */
function onLine(p, x) {
  const t = p.x2 === p.x1 ? 0 : (x - p.x1) / (p.x2 - p.x1);
  return { y: p.y1 + (p.y2 - p.y1) * t, r: (Math.atan2(p.y2 - p.y1, p.x2 - p.x1) * 180) / Math.PI };
}
const isFloor = (p) => p && (p.pc_perm === -1 || p.pc_perm === null || p.pc_perm === undefined) && Math.abs(p.x2 - p.x1) >= 40;

/**
 * Ground dirt along a street's floors between x0 and x1 (world px): every floor a player walks (ledges too, so a
 * climb is as dirty as a flat street), one piece about every `step` px, from the seeded random, never two
 * pieces in one spot where floors lie close together. Returns pieces without `clearAt` (the caller spreads them).
 */
export function groundDirt(street, { seed = street?.tsid || '', x0 = street?.bounds?.l ?? 0, x1 = street?.bounds?.r ?? 0, step = 230, z = 0, max = 90, yMin = -Infinity, litter = false } = {}) {
  const rand = seeded(`${seed}:ground`);
  const floors = (street?.platforms || []).filter(isFloor);
  const out = [];
  const spots = [];
  // The bigger pieces stay rare: about one to each 2,500 px of street, two at most.
  let big = 0;
  const bigMax = Math.max(1, Math.min(2, Math.round((x1 - x0) / 2500)));
  const place = (x, at, f) => {
    const roll = rand();
    const flip = rand() < 0.5;
    const tilt = Math.max(-20, Math.min(20, at.r));
    // #1868: keep every piece inside its floor span so wide leaves or mud do not overhang narrow floating ledges.
    const put = (art, dy, w, extra = {}) => {
      const span = f.hi - f.lo;
      const fw = Math.min(Math.round(w), Math.max(20, Math.floor(span) - 12));
      const [aw, ah] = ART[art];
      const fh = Math.max(1, Math.round(ah * (fw / aw)));
      const rad = ((extra.r || 0) * Math.PI) / 180;
      const half = Math.ceil(Math.max(fw, fw * Math.abs(Math.cos(rad)) + fh * Math.abs(Math.sin(rad))) / 2);
      const lo = Math.ceil(f.lo + half);
      const hi = Math.floor(f.hi - half);
      const cx = lo > hi ? Math.round((f.lo + f.hi) / 2) : Math.max(lo, Math.min(hi, Math.round(x)));
      const p = piece(art, cx, onLine(f.p, cx).y + dy, fw, extra);
      out.push(p);
      return p;
    };
    if (roll < 0.2) {
      // Mud splashed about (darker spots; not a hole in the ground).
      const art = rand() < 0.5 ? 'ground_spots_dark_1' : 'ground_spots_dark_2';
      return put(art, 4, (art === 'ground_spots_dark_1' ? 200 : 130) + rand() * 60, { flip, r: Math.round(tilt), alpha: 0.75, z });
    } else if (roll < 0.4) {
      return put('fallen_leaves_1', 5, 220 + rand() * 140, { flip, r: Math.round(tilt), tint: LEAF_TINTS[Math.floor(rand() * LEAF_TINTS.length)], z });
    } else if (roll < 0.5) {
      const art = ['juju_grandma_papers_01a_al1', 'juju_grandma_papers_01b_al1', 'juju_grandma_papers_01c_al1'][Math.floor(rand() * 3)];
      return put(art, 3, ART[art][0] * (0.6 + rand() * 0.25), { flip, r: Math.round(tilt + (rand() * 14 - 7)), z });
    } else if (roll < 0.66) {
      // Loose paper: a crumpled sheet, a dropped flyer, a rolled-up page.
      const pick = rand();
      if (pick < 0.35) return put('k04_paper_01', 4, 70 + rand() * 20, { flip, r: Math.round(tilt + (rand() * 10 - 5)), z });
      else if (pick < 0.6) return put('k04_paper_02', 3, 55 + rand() * 15, { flip, r: Math.round(tilt + (rand() * 10 - 5)), z });
      else if (pick < 0.8) return put('flyer', 4, 24 + rand() * 6, { flip, r: (flip ? -1 : 1) * Math.round(70 + rand() * 15), z });
      else return put('rolled_up_paper', 3, 40 + rand() * 10, { flip, r: Math.round(tilt), alpha: 0.95, z });
    } else if (roll < 0.74) {
      // Small junk: an empty jar on its side, a broken pot's shards.
      const pick = rand();
      if (pick < 0.35) return put('jar4_empty', 2, 20 + rand() * 4, { flip, r: flip ? -84 : 84, z });
      else return put(pick < 0.7 ? 'broken_vase_piece_1' : 'broken_vase_piece_2', 4, 24 + rand() * 8, { flip, r: Math.round(tilt + (rand() * 30 - 15)), z });
    } else if (roll < 0.79 && big < bigMax) {
      // Now and then something bigger left behind: a pizza box with a slice in it, a cardboard box.
      big += 1;
      if (rand() < 0.55) return put('k04_pizzabox_01', 6, 66 + rand() * 10, { flip, r: Math.round(tilt), z });
      else return put('k04_box_01', 4, 50 + rand() * 10, { flip, r: Math.round(tilt + (rand() * 12 - 6)), z });
    } else if (roll < 0.89) {
      return put('tree_debris_2', 3, 60 + rand() * 30, { flip, r: Math.round(tilt + (rand() * 20 - 10)), z });
    } else if (litter && roll < 0.95) {
      return put('abandoned_apt_poster_debris_2', 3, 40 + rand() * 8, { flip, r: Math.round(tilt + (rand() * 20 - 10)), z });
    } else {
      return put('stone_moss_1', 8, 100 + rand() * 40, { flip, r: Math.round(tilt), z });
    }
  };
  const yMax = Number.isFinite(street?.bounds?.b) ? street.bounds.b : Infinity;
  const lines = floors
    .filter((p) => Math.min(p.y1, p.y2) >= yMin && Math.max(p.y1, p.y2) <= yMax)
    .map((p) => ({ p, lo: Math.max(x0, Math.min(p.x1, p.x2)), hi: Math.min(x1, Math.max(p.x1, p.x2)) }))
    .filter((f) => f.hi - f.lo >= 120)
    .sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo)); // the long floors first: the street's main walks
  for (const f of lines) {
    for (let x = f.lo + step * (0.2 + rand() * 0.6); x < f.hi - 30 && out.length < max; x += step * (0.75 + rand() * 0.5)) {
      const at = onLine(f.p, x);
      if (spots.some((s) => Math.abs(s.x - x) < step * 0.5 && Math.abs(s.y - at.y) < 50)) continue;
      const p = place(Math.round(x), at, f);
      spots.push({ x: p.x, y: p.y });
    }
  }
  return out;
}

/** Give pieces their clear points spread through (lo, hi], in a seeded order, so they go a few at a time. */
export function spreadClear(pieces, lo, hi, seed) {
  const rand = seeded(`${seed}:clear`);
  const order = pieces.map((p, i) => ({ p, k: rand(), i }));
  order.sort((a, b) => a.k - b.k || a.i - b.i);
  const n = order.length;
  order.forEach(({ p }, i) => {
    p.clearAt = Math.round((lo + ((hi - lo) * (i + 1)) / (n + 0.5)) * 1000) / 1000;
  });
  return pieces;
}

const middleground = (street) => (street?.layers || []).find((l) => l.id === 'middleground') || null;

/** An ordinary street's dirt: the ground from end to end (spread smoothly across its two stages). */
export function streetDirt(street, u) {
  const mg = middleground(street);
  if (!mg) return [];
  const z = Math.max(0, ...(mg.decos || []).map((d) => Number(d.z) || 0)) + 1;
  const ground = groundDirt(street, { seed: u.id, step: 210, z });
  return spreadClear(ground, 0, 1, u.id).map((p, i) => ({ ...p, id: `${DIRT_PREFIX}${i}`, layer: 'middleground' }));
}

/** A tower street's dirt: the ground near the tower (stage 1), its walls (stage 2), the moss (stage 3). */
export function towerStreetDirt(street, u) {
  const r = restoreForStreet(street?.tsid);
  const mg = middleground(street);
  if (!r || !mg) return [];
  const base = restoredTowerPieces(r).find((d) => d.id.endsWith('base'));
  if (!base) return [];
  const top = base.y - base.h;
  const x0 = base.x - base.w / 2;
  const x1 = base.x + base.w / 2;
  const wallZ = r.z.top + 2;
  const groundZ = Math.max(0, ...(mg.decos || []).map((d) => Number(d.z) || 0)) + 1;
  const ground = groundDirt(street, { seed: u.id, x0: x0 - 700, x1: x1 + 700, step: 120, z: groundZ, litter: true });
  const rand = seeded(`${u.id}:walls`);
  const walls = [];
  // Damp run down from the sills (stains hung upside down), a few to each floor, the lowest floors first (the ones
  // a player sees from the street), and grime at the foot of the walls.
  for (let y = base.y - 170, row = 0; y > top + 60 && row < 7; y -= 200 + rand() * 30, row += 1) {
    for (let k = 0, n = 3 + Math.floor(rand() * 2); k < n; k += 1) {
      const fx = (k + 0.25 + rand() * 0.5) / n;
      const w = 34 + rand() * 18;
      // A streak hangs from y: its foot is a streak's length below.
      walls.push(piece('treemoss_01b_et1', x0 + base.w * (0.06 + fx * 0.88), y + w * (402 / 130), w, { flip: rand() < 0.5, tint: DAMP, alpha: 0.42 + rand() * 0.12, z: wallZ }));
    }
  }
  for (const fx of [0.15, 0.5, 0.85]) walls.push(piece('shadow_irregular_1', x0 + base.w * fx, base.y + 2, base.w * 0.42, { tint: 0x3a3020, alpha: 0.35, z: wallZ }));
  for (const fx of [0.1, 0.36, 0.64, 0.92]) walls.push(piece('ground_spots_dark_2', x0 + base.w * fx, base.y - 14, 120, { flip: rand() < 0.5, r: -4, alpha: 0.6, z: wallZ }));
  walls.push(piece('abandoned_apt_poster_slothknocker_1', r.door.x - 150, r.door.y - 40, 54, { r: -7, z: wallZ + 1 }));
  walls.push(piece('torn_poster_1', r.door.x + 150, r.door.y - 60, 60, { r: 5, alpha: 0.9, z: wallZ + 1 }));
  walls.push(piece('abandoned_apt_poster_hoe_2', r.door.x - 260, r.door.y - 90, 50, { r: 8, z: wallZ + 1 }));
  // Moss on the sills and the roof's edge, the last to go.
  const moss = [
    piece('moss_3', x0 + base.w * 0.22, top + 30, 170, { z: wallZ }),
    piece('moss_3', x0 + base.w * 0.78, top + 30, 190, { flip: true, z: wallZ }),
    piece('heights_moss_1', x0 + 40, base.y - 4, 90, { z: wallZ }),
    piece('heights_moss_1', x1 - 40, base.y - 4, 100, { flip: true, z: wallZ }),
  ];
  for (let y = base.y - 175, row = 0; y > top + 60 && row < 4; y -= 215, row += 1) {
    moss.push(piece(row % 2 ? 'heights_moss_2' : 'moss_3', x0 + base.w * (0.2 + rand() * 0.6), y + 6, 110 + rand() * 50, { flip: rand() < 0.5, alpha: 0.9, z: wallZ }));
    moss.push(piece('treemoss_dark_01a_et1', (row % 2 ? x1 - 30 : x0 + 30), y + 150, 44, { flip: row % 2 === 1, alpha: 0.85, z: wallZ }));
  }
  return [
    ...spreadClear(ground, 0, 1 / 3, `${u.id}:1`),
    ...spreadClear(walls, 1 / 3, 2 / 3, `${u.id}:2`),
    ...spreadClear(moss, 2 / 3, 1, `${u.id}:3`),
  ].map((p, i) => ({ ...p, id: `${DIRT_PREFIX}${i}`, layer: 'middleground' }));
}

/**
 * A restored lobby's dirt, in its hall layer's own px (js/apartment-tower-restore.js restoredLobbyLayers: 0..1500 by
 * 0..642, the floor's walk line about y 542, the ceiling about 52): mud and leaves on the floor (stage 1), damp and
 * old posters on the walls (stage 2), drips from the ceiling, moss and dust (stage 3).
 */
export function lobbyDirt(street, u) {
  const r = restoreForLobby(street?.tsid);
  if (!r || !(street?.layers || []).some((l) => l.id === 'T_apttower_hall')) return [];
  const dx = r.lobbyShift || 0;
  // The hall layer is drawn above the world's floor (its 642 px against the camera's view), so the floor's dirt
  // goes in the middleground on the walk line players stand on, and the hall layer has the walls and ceiling.
  const mg = middleground(street);
  const floor = mg ? groundDirt(street, { seed: `${u.id}:lobby`, step: 105, z: 4, yMin: -300, litter: true }) : [];
  const floorY = 515; // the hall art's wall foot
  const walls = [
    ...[[220, 0.42], [760, 0.4], [1240, 0.44]].map(([x, a]) => piece('shadow_irregular_1', x + dx, floorY + 4, 520, { tint: 0x3a3020, alpha: a, z: 4 })),
    ...[[150, 40], [330, 46], [560, 38], [930, 44], [1110, 50], [1360, 40]].map(([x, w]) => piece('treemoss_01b_et1', x + dx, 70 + w * (402 / 130), w, { tint: DAMP, alpha: 0.45, z: 4 })),
    piece('abandoned_apt_poster_slothknocker_1', 250 + dx, 360, 66, { r: -8, z: 5 }),
    piece('torn_poster_1', 1060 + dx, 330, 70, { r: 4, alpha: 0.85, z: 5 }),
    piece('abandoned_apt_poster_hoe_2', 690 + dx, 300, 54, { r: 6, z: 5 }),
  ];
  const last = [
    ...[[250, 44], [690, 40], [1020, 48]].map(([x, w]) => piece('treemoss_dark_01a_et1', x + dx, 66 + w * (736 / 194), w, { alpha: 0.75, z: 4 })),
    piece('heights_moss_2', 80 + dx, floorY, 140, { alpha: 0.9, z: 5 }),
    piece('heights_moss_1', 1430 + dx, floorY, 110, { flip: true, alpha: 0.9, z: 5 }),
    ...[[420, 300], [1000, 340]].map(([x, w], i) => piece('ground_spots1', x + dx, floorY + 70, w, { flip: i === 1, alpha: 0.8, z: 3 })),
  ];
  return [
    ...spreadClear(floor, 0, 1 / 3, `${u.id}:L1`).map((p, i) => ({ ...p, id: `${DIRT_PREFIX}F${i}`, layer: 'middleground' })),
    ...[...spreadClear(walls, 1 / 3, 2 / 3, `${u.id}:L2`), ...spreadClear(last, 2 / 3, 1, `${u.id}:L3`)]
      .map((p, i) => ({ ...p, id: `${DIRT_PREFIX}L${i}`, layer: 'T_apttower_hall' })),
  ];
}

/** The dirt of cleanup `id` on this street (or lobby), or []: each piece a deco with `layer` and `clearAt`. */
export function upkeepDirt(street, id) {
  const u = upkeepForStreet(id, street?.tsid);
  if (!u) return [];
  if (u.kind === 'street') return streetDirt(street, u);
  return u.where === 'lobby' ? lobbyDirt(street, u) : towerStreetDirt(street, u);
}

/**
 * Lay the dirt into the street's layers (in place), each piece hidden once `progress` has passed its `clearAt`.
 * Any dirt from before is taken out first. Returns how many pieces stand (shown or not).
 */
export function applyUpkeepDirt(street, id, progress = 0) {
  if (!street || !Array.isArray(street.layers)) return 0;
  for (const layer of street.layers) {
    if (Array.isArray(layer.decos)) layer.decos = layer.decos.filter((d) => !String(d.id || '').startsWith(DIRT_PREFIX));
  }
  const pieces = id ? upkeepDirt(street, id) : [];
  for (const p of pieces) {
    const layer = street.layers.find((l) => l.id === p.layer);
    if (!layer) continue;
    const { layer: _l, ...deco } = p;
    layer.decos = [...(layer.decos || []), { ...deco, hidden: progress >= p.clearAt }];
  }
  return pieces.length;
}
