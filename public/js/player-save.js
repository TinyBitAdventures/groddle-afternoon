/** Persistent player systems + per-street world snapshot. */
import { normalizeShrineState } from './shrines.js?v=e87b0c8f';
import { normalizeQuoinState } from './quoins.js?v=73c94511';
import { normalizeToolConditionState, syncToolCopies } from './tools.js?v=ea13537f';
import { normalizeSkillState } from './skills.js?v=b11b18b9';
import { normalizeFoodState } from './food.js?v=6e64b0d0';
import { createGhostQuestState } from './ghost-quest.js?v=d29a8e5a';
import { normalizeParadiseState } from './paradise-flight.js?v=da343d76';
import { normalizeFeatSnapshot } from './feats.js?v=ddcc8206';
import { normalizeEmotionalBearState } from './emotional-bear.js?v=982d25a0';
import { normalizeHomeState } from './homes.js?v=25fc3f8b';
import { normalizeMailboxState } from './mailbox.js?v=5629e4f6';
import { normalizeTesterLabState } from './tester-lab.js?v=eeb6b6ee';
import { normalizeFeatureSlices } from './feature-host.js?v=658580e9';
import { keptWinterWalk } from './winter-walk.js?v=825030e3';
import { adoptHiddenSums, normalizeQuestOfferState } from './quest-offers.js?v=607432c2';
import { cleanBuild } from './save-build.js?v=588eae75';

export const PLAYER_SAVE_VERSION = 7;

/**
 * G737: how a save written at an older PLAYER_SAVE_VERSION becomes the current one. One entry per
 * version, keyed by the version it upgrades FROM: `[7]: (save) => save` turns a version 7 save into
 * a version 8 one (change the plain object, return it). Empty until the shape first changes; the
 * normalizers below still fill in what an older save lacks. Run in order by migratePlayerSave.
 */
export const PLAYER_SAVE_MIGRATIONS = Object.freeze({});

/** The version a parsed save says it was written at (0: from before saves carried one). */
export function playerSaveVersionOf(seed) {
  const v = Number(seed?.version);
  return Number.isInteger(v) && v > 0 ? v : 0;
}

/**
 * A parsed save brought up to `to` through `migrations`, one version at a time. A save newer than
 * `to` comes back as it is (inspectPlayerSave flags it: this build must not write over it).
 */
export function migratePlayerSave(seed, { migrations = PLAYER_SAVE_MIGRATIONS, to = PLAYER_SAVE_VERSION } = {}) {
  if (!seed || typeof seed !== 'object') return seed;
  let save = seed;
  for (let v = playerSaveVersionOf(seed); v < to; v += 1) {
    const step = migrations[v];
    if (typeof step === 'function') save = step(save) ?? save;
  }
  return save;
}

/**
 * What a stored save is, before the game uses it (G737):
 * - none: nothing stored (a new game);
 * - ok: read, migrated and normalized (save);
 * - newer: written by a newer build (its version is above this one's). It still plays (save), but
 *   this page must never write over it;
 * - unreadable: stored but not a save this game can read (broken JSON, no pack, a normalizer that
 *   throws). The game must keep it and not write over it.
 */
export function inspectPlayerSave(raw, defaults = {}, { migrations = PLAYER_SAVE_MIGRATIONS, to = PLAYER_SAVE_VERSION } = {}) {
  if (raw == null || raw === '') return { status: 'none', save: null, version: 0 };
  let seed;
  try {
    seed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return { status: 'unreadable', save: null, version: 0 };
  }
  const version = playerSaveVersionOf(seed);
  let save = null;
  try {
    save = normalizePlayerSave(version > to ? seed : migratePlayerSave(seed, { migrations, to }), defaults);
  } catch {
    save = null;
  }
  if (!save) return { status: 'unreadable', save: null, version };
  return { status: version > to ? 'newer' : 'ok', save, version };
}

const PLAYER_DEFAULTS = Object.freeze({
  energy: 80,
  energyMax: 100,
  mood: 70,
  imagination: 5000,
  currants: 200,
  xp: 5000,
  level: 5,
  rewardMultiplier: 1,
  imaginationUpgrades: [],
});

function finite(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function cleanKey(value) {
  return String(value || '').trim().replace(/[^a-zA-Z0-9_:-]/g, '');
}

/**
 * R45: quest counter names come straight from the quest content, and two keep the source's
 * spelling with spaces, quotes and plus signs ('VERB:'+patch+':'+dig in
 * smuggle_the_smuggler_part2, "Plant 5 seeds"). cleanKey would rename them on load, so their
 * progress would never be read again; a counter keeps every printable character.
 */
function cleanCounter(value) {
  return String(value || '').trim().replace(/[^\x20-\x7e]/g, '').slice(0, 120);
}

function cleanStringArray(value) {
  return [...new Set((Array.isArray(value) ? value : []).map(cleanKey).filter(Boolean))];
}

function cleanIndexArray(value) {
  return [...new Set((Array.isArray(value) ? value : [])
    .map((entry) => Math.floor(finite(entry, -1)))
    .filter((entry) => entry >= 0 && entry <= 999))]
    .sort((a, b) => a - b);
}

/** G216: natural quoin index -> respawn time (ms), for the indexes still collected. */
function cleanRespawnMap(value, collected) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  const keep = new Set(collected);
  for (const [rawKey, rawAt] of Object.entries(value)) {
    const index = Math.floor(finite(rawKey, -1));
    const at = finite(rawAt, NaN);
    if (keep.has(index) && Number.isFinite(at) && at > 0) out[index] = Math.round(at);
  }
  return out;
}

function cleanScalarRecord(value, depth = 0) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 3) return {};
  const out = {};
  for (const [rawKey, rawValue] of Object.entries(value)) {
    const key = cleanKey(rawKey);
    if (!key) continue;
    if (typeof rawValue === 'boolean' || typeof rawValue === 'string') out[key] = rawValue;
    else if (Number.isFinite(Number(rawValue))) out[key] = Number(rawValue);
    else if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
      out[key] = cleanScalarRecord(rawValue, depth + 1);
    }
  }
  return out;
}

export function normalizeInventorySnapshot(seed = {}, fallback = {}) {
  const inventory = {};
  const source = seed && typeof seed === 'object' ? seed : fallback;
  for (const [rawKey, rawCount] of Object.entries(source || {})) {
    const key = cleanKey(rawKey);
    if (!key) continue;
    inventory[key] = clamp(Math.floor(finite(rawCount, 0)), 0, 999999);
  }
  return inventory;
}

export function normalizePlayerSnapshot(seed = {}, fallback = PLAYER_DEFAULTS) {
  const source = seed && typeof seed === 'object' ? seed : {};
  const base = { ...PLAYER_DEFAULTS, ...(fallback || {}) };
  return {
    // Energy Tank upgrade cards raise the tank above the 100 default.
    energyMax: clamp(Math.floor(finite(source.energyMax, base.energyMax ?? 100)), 100, 1_000_000),
    energy: clamp(
      finite(source.energy, base.energy),
      0,
      clamp(Math.floor(finite(source.energyMax, base.energyMax ?? 100)), 100, 1_000_000)
    ),
    mood: clamp(finite(source.mood, base.mood), 0, clamp(Math.floor(finite(source.energyMax, base.energyMax ?? 100)), 100, 1_000_000)),
    imagination: Math.max(0, Math.floor(finite(source.imagination, base.imagination))),
    currants: Math.max(0, Math.floor(finite(source.currants, base.currants))),
    xp: Math.max(0, Math.floor(finite(source.xp, base.xp))),
    level: Math.max(1, Math.floor(finite(source.level, base.level))),
    rewardMultiplier: clamp(finite(source.rewardMultiplier, base.rewardMultiplier), 0.01, 100),
    imaginationUpgrades: cleanStringArray(
      Array.isArray(source.imaginationUpgrades)
        ? source.imaginationUpgrades
        : base.imaginationUpgrades || []
    ),
    miningDropScale: Object.fromEntries(Object.entries(cleanScalarRecord(source.miningDropScale))
      .filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, clamp(v, 0, 1)])),
    // A solo game begun as a new player ("Start with the tutorial", game.js startAsNewPlayer):
    // its reloads never hand it the demo kit's migrations (Tinkering I, the starter skills).
    ...(source.startedFresh === true ? { startedFresh: true } : {}),
    // The Hoe's Aggressive Hoeing switch (hoe.js 70-126, pc.aggressive_off); on unless turned off.
    ...(source.aggressiveOff === true ? { aggressiveOff: true } : {}),
    // The Scraper's Party Scraping switch (scraper.js 70-128, pc.party_scraping); off unless turned on.
    ...(source.partyScraping === true ? { partyScraping: true } : {}),
    // Each recipe's iMG this game day (js/making.js capRecipeXp; inc_stats.js recipe_xp_today).
    ...(source.recipeXpToday && typeof source.recipeXpToday.day === 'string'
      ? { recipeXpToday: { day: source.recipeXpToday.day, recipes: Object.fromEntries(Object.entries(cleanScalarRecord(source.recipeXpToday.recipes)).filter(([, v]) => typeof v === 'number' && v >= 0)) } }
      : {}),
    // When this character was first played (pc.ts, GSJS common.js isBirthday): its Ur-day (js/ur-birthday.js).
    ...(source.imaginedAt != null && Number.isFinite(Number(source.imaginedAt)) && Number(source.imaginedAt) > 0
      ? { imaginedAt: Math.floor(Number(source.imaginedAt)) } : {}),
    // Seconds played in all (player.js getTimePlayed), for the New Day screen's hour (game.js notePlayedTime).
    ...(source.playedSeconds != null && Number.isFinite(Number(source.playedSeconds))
      ? { playedSeconds: clamp(Math.round(Number(source.playedSeconds) * 10) / 10, 0, 1e9) } : {}),
  };
}

export function normalizeQuestSnapshot(seed = {}) {
  const active = {};
  for (const [rawId, row] of Object.entries(seed?.active || {})) {
    const classTsid = cleanKey(rawId);
    if (!classTsid || !row || typeof row !== 'object') continue;
    const progress = {};
    for (const [rawCounter, rawAmount] of Object.entries(row.progress || {})) {
      const counter = cleanCounter(rawCounter);
      if (counter) progress[counter] = Math.max(0, Math.floor(finite(rawAmount, 0)));
    }
    active[classTsid] = {
      classTsid,
      progress,
      startedAt: Math.max(0, Math.floor(finite(row.startedAt, 0))),
    };
  }
  const story = {};
  if (seed?.story?.phantom) {
    story.phantom = createGhostQuestState(seed.story.phantom);
  }
  if (seed?.story?.greedyStreetSpirit) {
    story.greedyStreetSpirit = cleanScalarRecord(seed.story.greedyStreetSpirit);
  }
  // A Summer's Day (js/summers-day.js): its waits, and the Qurazy Quoins still standing where the memory began (I1575).
  if (seed?.story?.summersDay) {
    story.summersDay = cleanScalarRecord(seed.story.summersDay);
  }
  // Winter Walk (js/winter-walk.js): its waits, and the motes taken in an unfinished walk, which a retry does not bring back (#220).
  if (seed?.story?.winterWalk) {
    story.winterWalk = keptWinterWalk(seed.story.winterWalk);
  }
  // Story quests a place offered (game.js offerLegalizeAtGate: a subway gate brings Legalize It).
  if (seed?.story?.gates) {
    story.gates = cleanScalarRecord(seed.story.gates);
  }
  // When each quest was finished (G202: the shrine quest's minute before conversations).
  const doneAt = {};
  for (const [rawId, at] of Object.entries(seed?.doneAt || {})) {
    const classTsid = cleanKey(rawId);
    const ms = Math.floor(finite(at, 0));
    if (classTsid && ms > 0) doneAt[classTsid] = ms;
  }
  // #671: a count once summed out of sight moves into its row (quest-offers.js SUMS_NOW_COUNTED).
  return adoptHiddenSums({
    active,
    completed: cleanStringArray(seed?.completed),
    story,
    offers: normalizeQuestOfferState(seed?.offers),
    ...(Object.keys(doneAt).length ? { doneAt } : {}),
  });
}

export function normalizeAchievementSnapshot(seed = {}) {
  const progress = {};
  for (const [rawId, row] of Object.entries(seed?.progress || {})) {
    const classTsid = cleanKey(rawId);
    if (!classTsid || !row || typeof row !== 'object') continue;
    const counters = {};
    for (const [rawCounter, rawAmount] of Object.entries(row.progress || {})) {
      const counter = cleanKey(rawCounter);
      if (counter) counters[counter] = Math.max(0, Math.floor(finite(rawAmount, 0)));
    }
    progress[classTsid] = { progress: counters };
  }
  // Distinct labels per counter group (group_count badges).
  const groups = {};
  for (const [rawGroup, labels] of Object.entries(seed?.groups || {})) {
    const group = String(rawGroup || '').trim();
    if (!group || !Array.isArray(labels)) continue;
    groups[group] = [...new Set(labels.map((label) => String(label || '').trim()).filter(Boolean))];
  }
  return { progress, unlocked: cleanStringArray(seed?.unlocked), groups };
}

export function normalizeBuffSnapshot(seed = {}) {
  const active = {};
  for (const [rawId, row] of Object.entries(seed?.active || {})) {
    const classTsid = cleanKey(rawId);
    if (!classTsid || !row || typeof row !== 'object') continue;
    const expiresAt = row.expiresAt == null ? null : Math.max(0, Math.floor(finite(row.expiresAt, 0)));
    active[classTsid] = {
      classTsid,
      appliedAt: Math.max(0, Math.floor(finite(row.appliedAt, 0))),
      expiresAt,
      nextTickAt: row.nextTickAt == null ? null : Math.max(0, Math.floor(finite(row.nextTickAt, 0))),
      activated: row.activated !== false,
      sourceItem: cleanKey(row.sourceItem) || null,
      args: cleanScalarRecord(row.args),
    };
  }
  return {
    active,
    totalActivated: Math.max(0, Math.floor(finite(seed?.totalActivated, 0))),
    ticksApplied: Math.max(0, Math.floor(finite(seed?.ticksApplied, 0))),
    // js/buffs.js resumeBuffsAfterAway: when the buffs last ran (the logout).
    ...(finite(seed?.seenAt, 0) > 0 ? { seenAt: Math.floor(finite(seed.seenAt, 0)) } : {}),
  };
}

export function normalizeMusicblockSnapshot(seed = {}) {
  const heardAt = {};
  for (const [rawId, rawTime] of Object.entries(seed?.heardAt || {})) {
    const classTsid = cleanKey(rawId);
    const at = Math.max(0, Math.floor(finite(rawTime, -1)));
    if (classTsid && at >= 0) heardAt[classTsid] = at;
  }
  // G938: an older save's collectedStreets (the street drop that had no source) is left behind.
  return {
    heardAt,
    plays: Math.max(0, Math.floor(finite(seed?.plays, 0))),
    lastPlayed: cleanKey(seed?.lastPlayed) || null,
  };
}

export function normalizeSystemsSnapshot(seed = {}) {
  return {
    quests: normalizeQuestSnapshot(seed?.quests),
    achievements: normalizeAchievementSnapshot(seed?.achievements),
    skills: normalizeSkillState(seed?.skills),
    buffs: normalizeBuffSnapshot(seed?.buffs),
    tools: normalizeToolConditionState(seed?.tools),
    musicblocks: normalizeMusicblockSnapshot(seed?.musicblocks),
    shrines: normalizeShrineState(seed?.shrines),
    quoins: normalizeQuoinState(seed?.quoins),
    food: normalizeFoodState(seed?.food),
    paradise: normalizeParadiseState(seed?.paradise),
    feats: normalizeFeatSnapshot(seed?.feats),
    emotionalBear: normalizeEmotionalBearState(seed?.emotionalBear),
    home: normalizeHomeState(seed?.home),
    mailbox: normalizeMailboxState(seed?.mailbox),
    testerLab: normalizeTesterLabState(seed?.testerLab),
    features: normalizeFeatureSlices(seed?.features),
  };
}

function normalizePlotSnapshot(seed = {}) {
  const allowedStates = new Set(['clean', 'seeds', 'shoots', 'crop', 'dirty']);
  const state = allowedStates.has(seed?.state) ? seed.state : 'clean';
  return {
    state,
    seed: cleanKey(seed?.seed) || null,
    wet: seed?.wet === true,
    wetAt: seed?.wet === true && seed?.wetAt != null && Number.isFinite(Number(seed.wetAt))
      ? Math.max(0, Math.floor(Number(seed.wetAt)))
      : null,
    stageStartedAt: Math.max(0, Math.floor(finite(seed?.stageStartedAt, 0))),
    growthMs: Math.max(0, Math.floor(finite(seed?.growthMs, 0))),
    growModifier: clamp(finite(seed?.growModifier, 1), 0.05, 100),
    fertilized: seed?.fertilized === true,
    // The clock the crop and the watering run on (js/garden.js sowPlot, wetPlot): kept as
    // written, and left off a plot stored before them, which then finishes on the old clock
    // (LEGACY_GARDEN). Never filled in here: that would move an old crop onto the new clock.
    ...(Number.isFinite(Number(seed?.pace)) && Number(seed.pace) > 0 ? { pace: Number(seed.pace) } : {}),
    ...(seed?.wet === true && Number.isFinite(Number(seed?.wetPace)) && Number(seed.wetPace) > 0 ? { wetPace: Number(seed.wetPace) } : {}),
  };
}

export function normalizeGardenSnapshot(seed = {}) {
  const gardenType = seed?.gardenType === 'herb' ? 'herb' : 'default';
  const cols = clamp(Math.floor(finite(seed?.cols, gardenType === 'herb' ? 3 : 4)), 1, 12);
  const rows = clamp(Math.floor(finite(seed?.rows, 2)), 1, 12);
  const plots = {};
  for (let row = 1; row <= rows; row += 1) {
    for (let col = 1; col <= cols; col += 1) {
      const key = `${col}-${row}`;
      plots[key] = normalizePlotSnapshot(seed?.plots?.[key]);
    }
  }
  return {
    classId: 'garden_new',
    label: gardenType === 'herb' ? 'Herb Garden' : 'Crop Garden',
    gardenType,
    cols,
    rows,
    plots,
    source: 'saved street garden',
  };
}

const STREET_BED_KEYS = Object.freeze([
  'default', 'herb', 'herb2', 'herb3', 'herb4', 'herb5', 'herb6', 'herb7', 'herb8', 'herb9',
  ...Array.from({ length: 11 }, (_, i) => `default${i + 2}`),
]);

function normalizeStreetSnapshot(seed = {}) {
  const gardens = {};
  // herb2..herb9: a Herb Gardens street's other herb beds (garden.js BED_KEY_RE; report #252: one per planter box);
  // default2..default12: a street's other crop beds (G940: every Garden its location file names).
  for (const type of STREET_BED_KEYS) {
    if (seed?.gardens?.[type]) gardens[type] = normalizeGardenSnapshot(seed.gardens[type]);
  }
  const trees = (Array.isArray(seed?.trees) ? seed.trees : []).slice(0, 40).map((row) => ({
    classId: cleanKey(row?.classId),
    state: cleanScalarRecord(row?.state),
  })).filter((row) => row.classId);
  const rocks = (Array.isArray(seed?.rocks) ? seed.rocks : []).slice(0, 40).map((row) => ({
    classId: cleanKey(row?.classId),
    rock: cleanScalarRecord(row?.rock),
  })).filter((row) => row.classId);
  const collectedQuoins = cleanIndexArray(seed?.collectedQuoins);
  const quoinRespawn = cleanRespawnMap(seed?.quoinRespawn, collectedQuoins);
  const features = normalizeFeatureSlices(seed?.features);
  // Omit empty default containers to avoid ~75 B of empty JSON per visited street;
  // game.js streetWorldState() / streetSlot() lazily initialize them on demand.
  const out = {};
  if (Object.keys(gardens).length > 0) out.gardens = gardens;
  if (trees.length > 0) out.trees = trees;
  if (rocks.length > 0) out.rocks = rocks;
  if (collectedQuoins.length > 0) out.collectedQuoins = collectedQuoins;
  if (Object.keys(quoinRespawn).length > 0) out.quoinRespawn = quoinRespawn;
  if (Object.keys(features).length > 0) out.features = features;
  return out;
}

export function normalizeWorldSnapshot(seed = {}) {
  const animals = {};
  for (const [rawKey, row] of Object.entries(seed?.animals || {})) {
    const key = cleanKey(rawKey);
    const classId = cleanKey(row?.classId);
    if (!key || !classId) continue;
    animals[key] = { classId, state: cleanScalarRecord(row?.state) };
  }
  const streets = {};
  for (const [rawStreet, row] of Object.entries(seed?.streets || {})) {
    const streetTsid = cleanKey(rawStreet);
    if (streetTsid && row && typeof row === 'object') {
      streets[streetTsid] = normalizeStreetSnapshot(row);
    }
  }
  return { animals, streets };
}

export function createPlayerSave({
  inventory = {},
  player = {},
  systems = {},
  world = {},
  savedAt = Date.now(),
  build = null,
} = {}) {
  const stamp = cleanBuild(build);
  return {
    version: PLAYER_SAVE_VERSION,
    // G737: the build that wrote it, right after the version (js/save-build.js saveStampOf reads the head).
    ...(stamp ? { build: stamp } : {}),
    inventory: normalizeInventorySnapshot(inventory),
    player: normalizePlayerSnapshot(player),
    systems: normalizeSystemsSnapshot(systems),
    world: normalizeWorldSnapshot(world),
    savedAt: Math.max(0, Math.floor(finite(savedAt, Date.now()))),
  };
}

export function normalizePlayerSave(seed, defaults = {}) {
  if (!seed || typeof seed !== 'object') return null;
  if (!seed.inventory || typeof seed.inventory !== 'object') return null;
  const stamp = cleanBuild(seed.build);
  return {
    version: PLAYER_SAVE_VERSION,
    ...(stamp ? { build: stamp } : {}),
    inventory: normalizeInventorySnapshot(seed.inventory, defaults.inventory || {}),
    player: normalizePlayerSnapshot(seed.player, defaults.player),
    systems: normalizeSystemsSnapshot(seed.systems || defaults.systems || {}),
    world: normalizeWorldSnapshot(seed.world || defaults.world || {}),
    savedAt: Math.max(0, Math.floor(finite(seed.savedAt, 0))),
  };
}

export function parsePlayerSave(raw, defaults = {}) {
  return inspectPlayerSave(raw, defaults).save;
}

export function serializePlayerSave(snapshot) {
  const normalized = normalizePlayerSave(snapshot);
  return normalized ? JSON.stringify(normalized) : '';
}

/**
 * #811: the text of a save createPlayerSave just made. That copy is normalized already, so it is
 * stringified as it is: the same text serializePlayerSave gives (which normalizes it again, a second
 * whole copy of the save), for half the work (tests/hud-beat-save-811.test.js checks they match).
 */
export function stringifyCreatedSave(save) {
  return save && typeof save === 'object' ? JSON.stringify(save) : '';
}

/** Mutate existing game objects so module references remain stable. */
export function restorePlayerSave(snapshot, inventory, player, targets = {}) {
  const normalized = normalizePlayerSave(snapshot, {
    inventory,
    player,
    systems: targets.systems,
    world: targets.world,
  });
  if (!normalized) return false;
  for (const key of Object.keys(inventory || {})) delete inventory[key];
  Object.assign(inventory, normalized.inventory);
  Object.assign(player, normalized.player);
  const replace = (target, source) => {
    if (!target || typeof target !== 'object') return;
    for (const key of Object.keys(target)) delete target[key];
    Object.assign(target, source);
  };
  replace(targets.quests, normalized.systems.quests);
  replace(targets.achievements, normalized.systems.achievements);
  replace(targets.skills, normalized.systems.skills);
  replace(targets.buffs, normalized.systems.buffs);
  replace(targets.tools, normalized.systems.tools);
  // A tool (or jar) that had left the pack is no longer held: its copy goes, so one bought next is
  // new (2026-11-04). Only a bound state (game.js bindToolInventory) knows the pack.
  if (targets.tools) syncToolCopies(targets.tools);
  replace(targets.musicblocks, normalized.systems.musicblocks);
  replace(targets.shrines, normalized.systems.shrines);
  replace(targets.quoins, normalized.systems.quoins);
  replace(targets.food, normalized.systems.food);
  replace(targets.paradise, normalized.systems.paradise);
  replace(targets.feats, normalized.systems.feats);
  replace(targets.emotionalBear, normalized.systems.emotionalBear);
  replace(targets.home, normalized.systems.home);
  replace(targets.mailbox, normalized.systems.mailbox);
  replace(targets.testerLab, normalized.systems.testerLab);
  replace(targets.features, normalized.systems.features);
  replace(targets.world, normalized.world);
  return true;
}
