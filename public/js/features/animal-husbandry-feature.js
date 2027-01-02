/**
 * Animal husbandry as a feature module (see js/feature-host.js). Rules live in
 * js/animal-husbandry.js; this file puts them in the world:
 *
 * - Batterflies on cave and cavern streets (one or two per street, see
 *   isBatterflyHabitat): Feed asks what and how many, food value in base
 *   cost releases Guano on the ground, and each Batterfly adds one Guano an
 *   hour while the street holds fewer than 10. Online that hourly Guano is one
 *   pile under each street Batterfly for everyone, kept by the realtime server
 *   (register G641, objects_guano.go: guanoSharing, syncSharedPiles); Guano
 *   from a feed, and any this page's own clock made before, stays the player's.
 * - Guano and Piggy Plop piles on the ground (Pick up; plops also Examine,
 *   Sniff, Taste). A Piggy fed 3+ crops (or any pumpkin) plops every 5 s.
 * - Chicken incubation watch: halfway bubble at 30 s, the hatchling at 60 s
 *   while you are still on the street, otherwise the egg is lost (source).
 * - Baby animals in the pack (Chick, Piglet, Caterpillar) are fed from the
 *   pack and grow into a real animal beside you.
 * - Naming (Animal Kinship V) for Piggies, Chickens, Butterflies and
 *   Batterflies; Herdkeeping capture into a Hog-tied Piggy (1 XP every 30 s,
 *   escape timer, Release anywhere); Magic Sticks in any home location you own.
 * - Remote Herdkeeping in every home location you own (Austin 2026-11-28, as Glitch: the home
 *   street, the house and its back yard, an upper house floor, each Tower floor; herdHomeKey in
 *   js/animal-husbandry.js): Meat Collector, Butterfly Milker and Piggy Feeder work on the animals of
 *   their own location, on their source intervals, also while you are away (advanceYard runs every
 *   such place's herd; the animal-mood feature leaves those herds' hunger to it, so nothing ticks
 *   twice); full machines set the quest flags. Dropping one there places it, as Glitch's drop did
 *   (packDrop); one dropped there before as a ground stack is placed on load (convertHomeStacks).
 *   As in Glitch the house is one location, every floor and its back yard (one herd, RH_HOME_INT's
 *   slot), and the Tower another (one herd for all its floors, kept under the house slot's `tower`);
 *   each row keeps its floor (`floor`, js/animal-husbandry.js rowFloor) and is drawn on it only.
 *
 * Animals that arrive this way (released, hatched and grown, demo seeds) are
 * ordinary npc_piggy / npc_chicken / npc_butterfly targets, so pet, nibble,
 * squeeze, milk and feed all come from content.js; their state lives in this
 * feature's per-street slot.
 * - Life (W147, as Glitch; rules in js/animal-husbandry.js ANIMAL_LIFE): a Chicken's 2,000 points go one a
 *   squeeze and ten an egg hatched, a Butterfly's 400 two a milking by hand and one a Milker's pass, a song
 *   gives some back; at the end it ascends to a higher plane: 50 iMG, a goodbye, the smoke puff, gone at 6 s
 *   (ascendNow). At a home every use counts, on a street only while there is another of its class. Where the
 *   life is: your own animals' in their row of this slot, a solo street's in the save (back at the next game
 *   day, a new one, as crowded-out animals are, G82), a shared street's on the realtime server
 *   (objects_life.go: "ascend" on its answer), an animal at a home you visit with its owner's save, which the
 *   site reads (HomeYard lifeOf). Someone else's animal on a Quarter block (quarterPet) keeps its life: its
 *   verbs run on your copy and never reach its owner. Glitch showed no one the life left, and neither does this.
 * - Starvation (G63): these piggies and the back yard herd are yours, so at
 *   hunger 10 they can die (js/animal-mood.js PIGGY_STARVATION_DEATH): a
 *   smoke puff, and 500 ms later the piggy is gone from the street and its
 *   slot, leaving 10 Meat (a ground stack) and a Plop (npc_piggy.js
 *   1958-1973, 1036-1041). The animal-mood feature ticks street piggies and
 *   calls the target's `husbandryStarve`; advanceYard ticks the yard, and a
 *   yard death while you are away waits in the yard slot's `starved` list
 *   until you get home. Street-ecology piggies never die.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&animaldemo=batterfly|plop|incubate|name|herd
 * (+ &animalautoplay=1, &questoffer=off). The back yard route is
 * ?autostart=1&fresh=1&resetgame=1&homedemo=home&animaldemo=remote&animalautoplay=1.
 * Set free (G284): &homedemo=home&animaldemo=setfree puts a Chicken and a
 * Butterfly beside you in the yard; &animalautoplay=1 (or =butterfly) asks
 * and answers OK.
 * #2073: &homedemo=home&animaldemo=remote&animalstickcard=1 also learns the stick cards (change radius on the Pig Stick).
 * Ticket 99: &homedemo=home&animaldemo=remote&animalyard=stacked seeds the yard as a save from
 * before kept a stacked herd (3 Piggies, 6 Butterflies with a Butterfly Stick, 3 Chickens, each class
 * on one spot); canvas extraWalks lists where each is drawn (id:class@x,y).
 * Life (W147): &animallife=1 leaves every Chicken and Butterfly you use that much life, e.g.
 * &animaldemo=ascend[&animalascend=butterfly][&homedemo=home] stands you at one (ready to milk) and
 * &animalautoplay=1 squeezes or milks it; canvas animalAscended (class:where, or none).
 * &animalfast=1 shortens incubation to 6 s for headless runs. Starvation:
 * &animaldemo=starve releases a Piggy beside you at hunger 10 whose next tick
 * is 3 s away (yard: &homedemo=home&animaldemo=remote&animalhunger=10 does the
 * same for the first yard piggy); &animaldeathroll=0 forces the 50% roll
 * (0.99 spares it) and &animaldeathfx=hold keeps the puff up for screenshots.
 * Canvas data:
 * husbandryDemo, husbandryLast, batterflyCount, batterflyStreetCount,
 * guanoOnStreet, guanoShared, guanoKeeper, plopsOnStreet, pendingPlops, packPlops, incubation,
 * extraAnimals, extraWalks, husbandryDrawn (#1043: each row drawn, kind:id=copies), yardMachines, yardSticks, hogtied, namedAnimal, starvedPiggies,
 * yardStarved.
 */

import { homeRoomOfKey, placeKey } from '../home-rooms.js?v=6bb87bd6';
import { homeAnimalBoundsFor, homesFeature } from './homes-feature.js?v=cc17fc24';
import { packPickupRefused, packPickupRoom, packPickupVerb } from '../pickup-room.js?v=d72989e8';
import { slugsFromEffects } from '../speech-slugs.js?v=2fb98575';
import { createSheetLoader, pixiSpeed } from '../sprite-sheets.js?v=c1e7c6b1';
import { animalFloorY, nearestSurfaceY, stackRestY, underFloorRestY, walkSurfaceY } from '../walk-surface.js?v=16fd1968';
import { isItemSolid } from '../street-model.js?v=baab7932';
import { displayTopOf, itemstackOverlayPoint, playPoofIn, playSheetOverlay, poofInSprite } from '../overlay-art.js?v=41a46319';
import { SET_FREE, applySetFree, canSetFree, setFreeGoneLine, setFreePrompt } from '../animal-set-free.js?v=80b4607c';
import { GAME_EPOCH_MS, getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { createAnimalState, resetAnimalDay, animalStatusLabel, listAnimalFeedOptions } from '../animals.js?v=0380b501';
import { anchorBottomCentre, standOnFeet } from '../sprite-feet.js?v=d14cf546';
import { strippedNameNotice } from '../object-names.js?v=7bf96d88';
import {
  BABY_ANIMALS,
  BATTERFLY,
  BATTERFLY_RESPONSES,
  BATTERFLY_ID,
  HERDKEEPING,
  INCUBATION,
  MAGIC_STICKS,
  NAMEABLE_ANIMALS,
  animalNameHint,
  PLOP,
  ANIMAL_LIFE,
  ANIMAL_LIFE_COST,
  ASCEND,
  ascendLine,
  useAnimalLife,
  REMOTE_MACHINES,
  REMOTE_SKILL,
  STICK_DISTANCE,
  APARTMENT_HERD,
  TOWER_HERD,
  TREEHOUSE_HERD,
  advanceYard,
  convertHomeStacks,
  herdHomeKey,
  herdPlaceOf,
  isHerdHomeKey,
  machineCrowdWarning,
  rowFloor,
  babyFoodOptions,
  babyProgress,
  batterflyAsideForStreet,
  batterflyCountForStreet,
  canNameAnimal,
  capturePiggy,
  captureVerbState,
  collectMachine,
  createMachine,
  depositFeeder,
  FEEDER_FULL_LINE,
  feederRoom,
  drainPlops,
  clearPlopQueues,
  ensureHusbandryItems,
  examinePlop,
  feedBaby,
  feedBatterfly,
  activeOwnIncubations,
  hatchIncubation,
  husbandryPack,
  incubationLeavePromptText,
  incubationLostNotice,
  incubationPhase,
  itemLabel,
  machineLabel,
  nameAnimal,
  namedAnimalLabel,
  namingVerbs,
  normalizeHusbandryPack,
  ownGuanoDue,
  pendingPlopCount,
  reconcilePackPlops,
  releaseHogtied,
  resetIncubation,
  stepHogtie,
  stickPlaceState,
} from '../animal-husbandry.js?v=5b1b40c5';
import { batterflyResponseFor, flierAt, flierSeed, flightFloorFor, followPath, hourlyGuanoDrops, PATH_STEP } from '../street-creatures.js?v=c9e08d78';
import { flightGroundFor } from '../street-ecology.js?v=5370a549';
import { loseEnergy, shiftMetabolic, topUpMetabolic } from '../metabolics.js?v=48f784bf';
import { textureFromUrl } from '../textures.js?v=11bd5173';
import { PIGGY_DEATH_DROPS, PIGGY_DEATH_PUFF, SAD_BABY, forcedRoll, isSadIn } from '../animal-mood.js?v=c8cc8797';
import { animalAscends, animalCrowdChanged, animalCrowdSad, animalPlaceIsDepressing, crowdLimit, ownsPlace, smokePuff as sharedSmokePuff } from './animal-mood-feature.js?v=f65cfb61';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { animalStretch, itemWalls } from '../item-walls.js?v=d239607a';
import { YARD_WALL_GAP, followYardPath, freeYardSpot, holdYardWalk, resolveAnimalBounds } from '../yard-wander.js?v=fc17972d';
import { HAND_OVER, handOverLine, mustWalk, startHandOver, stepHandOver } from '../chicken-hand-over.js?v=b40ffcb0';
import { chickenPose, showsChickenIdle, yardChickenPose } from '../chicken-idle-art.js?v=fbf13503';
import { chickenStillPose } from '../chicken-idles.js?v=cdf5ab9c';
import { PACKED_SHEETS } from '../packed-sheets-data.js?v=192c6f15';
import { createPackedLoader } from '../packed-sheets.js?v=5c8b0d1a';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { artOfClass } from '../ui/dialog-card.js?v=88d134b3';
import { ownGroundPlaces, ownGroundRows, pruneOwnGround, sharedGroundStacks } from '../ground-stacks.js?v=22792362';
import { pickStickRadius, stickRadiusAskText, stickRadiusChoices, stickRadiusSubtitle } from '../stick-radius.js?v=942e961e';
import { flyOrFloat } from '../gather-flight.js?v=60cb22c8';

export const HUSBANDRY_FEATURE_ID = 'animal-husbandry';
export const BATTERFLY_GROUP = 'batterfly';
const YARD_TSID = 'RH_HOME_EXT';
/** The house, every floor and its back yard (js/homes.js HOME_INTERIOR_TSID): one herd; the Tower's is kept under this slot's `tower`. */
const HOUSE_TSID = 'RH_HOME_INT';
const PLAYER_ID = 'player';
const ANIMAL_CLASSES = new Set(['npc_piggy', 'npc_chicken', 'npc_butterfly']);

const DIR = 'assets/sprites/animals/';
/** OGA npc_batterfly sheets: 111×96 cells; profile 8×5 (40), chew 9×14 (120). */
export const BATTERFLY_SHEETS = Object.freeze({
  profile: Object.freeze({ path: `${DIR}npc_batterfly_profile.webp`, fw: 111, fh: 96, cols: 8, frames: 40 }),
  chew: Object.freeze({ path: `${DIR}npc_batterfly_chew.webp`, fw: 111, fh: 96, cols: 9, frames: 120 }),
});
/** The look it gives a player at it: the packed 'profile_turned' state (10 pictures, looping). */
export const BATTERFLY_TURNED = PACKED_SHEETS.batterfly.profile_turned;
let turnedLoader = null;
const ART = Object.freeze({
  plop: `${DIR}plop.webp`,
  guano: 'assets/sprites/icons/guano.webp',
  magic_pig_stick: `${DIR}magic_pig_stick_placed.webp`,
  magic_chicken_stick: `${DIR}magic_chicken_stick_placed.webp`,
  magic_butterfly_stick: `${DIR}magic_butterfly_stick_placed.webp`,
  meat_collector: `${DIR}meat_collector.webp`,
  butterfly_milker: `${DIR}butterfly_milker.webp`,
  piggy_feeder: `${DIR}piggy_feeder.webp`,
});

// ---------------------------------------------------------------------------
// Pure helpers (tests/animal-husbandry.test.js)
// ---------------------------------------------------------------------------

/**
 * Planner group for the street's Batterflies. #1220: the ones the research table added (the Vantalu
 * caves) come `aside` (street-ecology.js planStreetPlacements), so they move no group after them.
 */
export function batterflyPlacementGroups(street) {
  const count = batterflyCountForStreet(street || {});
  const aside = batterflyAsideForStreet(street || {});
  const out = [];
  if (count - aside > 0) out.push({ key: BATTERFLY_GROUP, count: count - aside, clearance: 120 });
  if (aside > 0) out.push({ key: BATTERFLY_GROUP, count: aside, clearance: 120, aside: true });
  return out;
}

/** Normalize one street slot of this feature. */
export function normalizeHusbandrySlot(slot = {}) {
  const s = slot && typeof slot === 'object' ? slot : {};
  s.batterflies = s.batterflies && typeof s.batterflies === 'object' && !Array.isArray(s.batterflies) ? s.batterflies : {};
  s.guano = Array.isArray(s.guano) ? s.guano.filter((g) => g && Number(g.count) > 0) : [];
  s.plops = Array.isArray(s.plops) ? s.plops.filter((p) => p && typeof p.seedClass === 'string') : [];
  s.animals = Array.isArray(s.animals) ? s.animals.filter((a) => a && ANIMAL_CLASSES.has(a.classId)) : [];
  // Ticket 99: each animal's own spot (where it was released or hatched), its walk's middle
  // (js/yard-wander.js). A save from before has only where it stood: that becomes its spot.
  for (const a of s.animals) {
    if (!Number.isFinite(Number(a.homeX))) a.homeX = Math.round(Number(a.x) || 0);
  }
  s.sticks = Array.isArray(s.sticks) ? s.sticks.filter((k) => k && MAGIC_STICKS[k.classTsid]) : [];
  s.machines = Array.isArray(s.machines) ? s.machines.filter((m) => m && REMOTE_MACHINES[m.classTsid]) : [];
  // Back yard piggies that starved while you were away: their Meat and Plop land when you get home.
  s.starved = Array.isArray(s.starved) ? s.starved.filter((d) => d && Number.isFinite(Number(d.x))) : [];
  s.seq = Number(s.seq) || 0;
  return s;
}

// ---------------------------------------------------------------------------
// Runtime
// ---------------------------------------------------------------------------

let loader = null;
let spawnedFor = null;
let inPlaceRebuild = false;
let pendingEnter = false;
let generation = 0;
/** The walk clip's speed (game.js spawnChickens, js/chicken-idle-art.js). */
const WALK_ANIMATION = 0.12;
let batterflies = []; // { key, sprite, target, state, baseX, baseY, phase, chewUntil }
let piles = []; // { kind: 'guano'|'plop', row, sprite, target }
let sharedPiles = new Map(); // online: the Guano under a street Batterfly, everyone's (key -> { key, count, sprite, target })
let sharedGuanoAt = 0;
/** I1408: Chickens walking over to hand you a baby: target -> { walk, res, lo, hi }. */
const handOvers = new Map();
let extras = []; // { row, sprite, target, drive } (their walks: js/yard-wander.js)
let placed = []; // { kind: 'stick'|'machine', row, sprite, target }
let placedFor = null; // the herd key whose sticks and machines `placed` holds (set once spawnStreet drew them)
let lastAction = '';
let demoMode = '';
let demoUsed = false;
let demoTimers = [];
let nameModal = null;
let publishAt = 0;
let hogtieAt = 0;
let yardAt = 0;
let incubationAt = 0;
let questFlags = new Set();
let starvedCount = 0;
let yardSelfFed = { stack: 0, trant: 0 }; // G64: yard piggies that fed themselves (replay)

const now = () => Date.now();
/** The home street itself (the demo routes seed its herd). */
const onHomeStreet = (engine) => engine.streetTsid === YARD_TSID;
/** A home location you own (herdHomeKey): sticks and Remote Herdkeeping's machines work here. */
const atHerdHome = (engine) => Boolean(herdHomeKey(engine));

/** The home location you stand in as its herd and floor ({ herd, floor }), or null away from your home. */
function herdAt(engine) {
  const key = herdHomeKey(engine);
  return key ? herdPlaceOf(key) : null;
}

/**
 * Where this place's husbandry rows are kept: the street's tsid, or at home its location's herd (the
 * house's every floor is one, as the Tower's are: Glitch's locations).
 */
function here(engine) {
  return herdAt(engine)?.herd || engine.streetTsid;
}

/** The floor of its location you stand on (0: the ground floor and back yard, a street). */
function hereFloor(engine) {
  return herdAt(engine)?.floor || 0;
}

/** Rows of a herd on the floor you stand on: what is drawn here. */
function onFloor(engine, rows) {
  const f = hereFloor(engine);
  return (rows || []).filter((r) => rowFloor(r) === f);
}

/** A new row's floor field: none on a ground floor, else { floor }. */
function floorTag(engine) {
  const f = hereFloor(engine);
  return f > 0 ? { floor: f } : {};
}

/** R99: the plain key is the first apartment's or treehouse's here, whichever is shown (js/home-rooms.js). */
const firstRoom = (key) => (key === TREEHOUSE_HERD || key === APARTMENT_HERD ? `${key}_0` : key);

function slot(engine, key = here(engine)) {
  if (key === TOWER_HERD) {
    const house = normalizeHusbandrySlot(engine.streetSlot(HUSBANDRY_FEATURE_ID, HOUSE_TSID));
    house.tower = normalizeHusbandrySlot(house.tower || {});
    return house.tower;
  }
  return normalizeHusbandrySlot(engine.streetSlot(HUSBANDRY_FEATURE_ID, firstRoom(key)));
}

function yardSlot(engine) {
  return slot(engine, YARD_TSID);
}

/** Every home location's herd: home street, house, Tower, treehouse, and apartment once visited (#1686). */
function herdPlaces(engine) {
  // Each slot is only read once its location has a world slot (never made for someone without one).
  const known = typeof engine.visitedStreets === 'function' ? engine.visitedStreets() : null;
  const out = [YARD_TSID];
  if (!Array.isArray(known) || known.includes(HOUSE_TSID) || engine.streetTsid === HOUSE_TSID) {
    out.push(HOUSE_TSID);
    const tower = engine.streetSlot(HUSBANDRY_FEATURE_ID, HOUSE_TSID)?.tower;
    if (tower && typeof tower === 'object') out.push(TOWER_HERD);
  }
  // R99: each apartment, treehouse and model home you have been in, by its own key (js/home-rooms.js); the plain one is the first.
  const rooms = Array.isArray(known) ? known.filter((k) => homeRoomOfKey(k) !== null).map((k) => k.replace(/_0$/, '')) : [TREEHOUSE_HERD, APARTMENT_HERD];
  const shownKey = homeRoomOfKey(engine.streetTsid) ? placeKey(engine.streetTsid) : '';
  for (const extra of new Set([...rooms, ...(shownKey ? [shownKey] : [])])) {
    if (shownKey === extra) {
      out.push(extra);
      continue;
    }
    {
      const existing = engine.streetSlot?.(HUSBANDRY_FEATURE_ID, firstRoom(extra));
      if (existing && typeof existing === 'object' && (existing.animals?.length || existing.sticks?.length || existing.machines?.length)) {
        out.push(extra);
      }
    }
  }
  return out;
}

function fastQa(engine) {
  return engine.param('animalfast') === '1';
}

function incubationTiming(engine) {
  return fastQa(engine)
    ? { halfwayMs: 3000, completeMs: 6000 }
    : { halfwayMs: INCUBATION.halfwayMs, completeMs: INCUBATION.completeMs };
}

function surfaceAt(engine, x, refY, opts) {
  const y = refY ?? engine.player?.y ?? engine.groundY;
  return nearestSurfaceY(engine.platforms, x, y, opts) ?? y;
}

/**
 * npc_butterfly.js 1547, chick/piglet/caterpillar feed, plop.js 190 and the
 * hog_tie buff (catalog_buffs.js 1058) award with stats_add_xp(n, false):
 * the mood bonus applies. Returns what landed.
 */
function gainXp(engine, n) {
  if (!n) return 0;
  return grantMoodXp(engine.pc, n);
}

function emit(engine, counter, amount = 1, detail = undefined) {
  engine.achievement(counter, amount, detail);
}

// —— Sprites ————————————————————————————————————————————————————————————

function makeSprite(engine, url, { anchorY = 1, scale = 1, z = 20 } = {}) {
  const { PIXI } = engine;
  const spr = new PIXI.Sprite(textureFromUrl(url));
  spr.anchor.set(0.5, anchorY);
  spr.scale.set(scale);
  spr.zIndex = z;
  engine.entityLayer.addChild(spr);
  return spr;
}

function addCountBadge(engine, spr, count) {
  const { PIXI } = engine;
  if (spr._countBadge) {
    spr._countBadge.text = count > 1 ? String(count) : '';
    return;
  }
  const t = new PIXI.Text({ text: count > 1 ? String(count) : '', style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: 11,
    fontWeight: '800',
    fill: 0xffffff,
    stroke: { color: 0x335b8c, width: 3 },
  } });
  t.anchor.set(0, 1);
  t.x = 6;
  t.y = -4;
  spr.addChild(t);
  spr._countBadge = t;
}

// —— Batterflies ————————————————————————————————————————————————————————

function batterflyTargetLabel(state) {
  return state?.userName ? namedAnimalLabel(BATTERFLY_ID, state) : BATTERFLY.label;
}

/** A Batterfly's flight (js/street-creatures.js flierAt) from its key and spot, solo or online alike. */
function batterflyFlight(engine, key, x, groundY) {
  const m = /^batterfly:(\d+)$/.exec(String(key));
  const worldW = Number(engine?.worldW) || 2000;
  return {
    kind: 'batterfly',
    seed: flierSeed('batterfly', m ? Number(m[1]) : 0, x),
    worldW,
    floor: flightFloorFor(engine?.platforms, worldW, flightGroundFor(engine?.street)),
    groundY,
  };
}

/**
 * #1043: a row is drawn once. Before a row (or a Batterfly's key) is drawn, any copy already drawn
 * for it goes (unregistered, its sprite with it): a second spawnStreet on the same street, or any
 * other second draw, replaces the copy instead of adding one that walks the same path and pays again.
 * Returns the list without them.
 */
export function undrawCopies(engine, list, same) {
  const gone = list.filter(same);
  if (!gone.length) return list;
  for (const e of gone) if (e.target) engine.unregister(e.target);
  return list.filter((e) => !gone.includes(e));
}

/**
 * QA (#1043): every husbandry row drawn on the street as `kind:id=copies`, sorted (canvas data
 * husbandryDrawn): animal:<row id>, pile:<row id>, batterfly:<key>, stick:<class>, machine:<class>@<x>.
 * Counted from the registered targets, so a copy drawn twice shows =2.
 */
export function husbandryDrawnRows(targets = []) {
  const counts = new Map();
  for (const t of targets || []) {
    const placedRow = t?.husbandryPlaced;
    const key = t?.husbandryAnimal ? `animal:${t.husbandryAnimal}`
      : t?.husbandryPile ? `pile:${t.husbandryPile}`
        : t?.husbandryKey ? `batterfly:${t.husbandryKey}`
          : placedRow ? (MAGIC_STICKS[placedRow.classTsid] ? `stick:${placedRow.classTsid}` : `machine:${placedRow.classTsid}@${placedRow.x}`)
            : '';
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts].map(([k, n]) => `${k}=${n}`).sort();
}

function buildBatterfly(engine, key, x, y, state) {
  batterflies = undrawCopies(engine, batterflies, (b) => b.key === key);
  const { PIXI } = engine;
  const frames = loader.frames(BATTERFLY_SHEETS.profile);
  const spr = new PIXI.AnimatedSprite(frames.length ? frames : [PIXI.Texture.EMPTY]);
  spr.anchor.set(0.5, 0.62);
  spr.scale.set(0.82);
  spr.zIndex = 38;
  spr.animationSpeed = pixiSpeed(30);
  spr._worldHitW = 70;
  spr._worldHitH = 60;
  spr.play();
  engine.entityLayer.addChild(spr);
  const ground = surfaceAt(engine, x, y);
  // Its flight (js/street-creatures.js flierAt): at random over the whole street in the 400 px over
  // the floor (npc_batterfly.js flyAround 1039-1052). Solo on its own clock, which stands still while
  // it chews or waits, so it flies on from where it stopped; online on the street's (its home there
  // comes from the server's spot: batterflyHome).
  const home = batterflyFlight(engine, key, x, ground);
  const entity = {
    key,
    sprite: spr,
    state,
    baseX: x,
    baseY: ground - 150,
    home,
    clock: Date.now() - GAME_EPOCH_MS,
    chewUntil: 0,
    target: null,
  };
  const start = flierAt(home, entity.clock);
  spr.x = start.x;
  spr.y = start.y;
  spr._home = home;
  entity.target = engine.register({
    classId: BATTERFLY_ID,
    featureId: HUSBANDRY_FEATURE_ID,
    label: batterflyTargetLabel(state),
    subtitle: BATTERFLY.subtitle,
    sprite: spr,
    airborne: true,
    state,
    husbandryKey: key,
  });
  batterflies.push(entity);
  return entity;
}

/**
 * A player at a Batterfly (its menu, a verb on it): it stops and turns to look at them, the
 * source's 'profile_turned' state, which loops (npc_batterfly.js onWaitStart 1074-1081:
 * apiStopMoving, state 'profile_turned'; npc_batterfly.fla loopers). Its sheet (OGA 888 x 480,
 * 8 x 5 cells of 111 x 96, 40 frames of 10 pictures; js/packed-sheets-data.js) loads the first
 * time one is looked at. The source also flew it to beside the player (moveToWait 1173-1185);
 * here it turns where it is. Returns true while it waits.
 */
function batterflyWaits(engine, entity) {
  const spr = entity.sprite;
  const waiting = !entity.chewUntil && Boolean(engine.actingOn?.(entity.target) || engine.query?.('sharedAnimalPending', entity.target, engine) === true);
  if (!waiting) {
    // #1006: the flight's own clip once its sheet is there (lite mode): the turned pose holds till then.
    const profile = entity.turned ? loader.clip(BATTERFLY_SHEETS.profile) : [];
    if (profile.length) {
      entity.turned = false;
      spr.textures = profile;
      spr.loop = true;
      spr.animationSpeed = pixiSpeed(30);
      spr.play();
      engine.setData?.('batterflyLook', 'profile');
    }
    return false;
  }
  // #1006: a player at it may feed it: its chew loads ahead (lite mode loads a sheet on use).
  loader.want(BATTERFLY_SHEETS.chew).catch(() => null);
  if (!entity.turned) {
    turnedLoader ||= createPackedLoader(engine.PIXI);
    if (!turnedLoader.ready(BATTERFLY_TURNED)) {
      turnedLoader.load(BATTERFLY_TURNED);
    } else {
      entity.turned = true;
      spr.textures = turnedLoader.frames(BATTERFLY_TURNED);
      spr.loop = true;
      spr.animationSpeed = pixiSpeed(BATTERFLY_TURNED.fps);
      spr.play();
      engine.setData?.('batterflyLook', 'profile_turned');
    }
  }
  // The art faces right: toward the player.
  const p = engine.player;
  if (p) spr.scale.x = Math.abs(spr.scale.y) * (p.x >= spr.x ? 1 : -1);
  return true;
}

function stepBatterfly(engine, entity, dtMs) {
  const spr = entity.sprite;
  if (!spr || spr.destroyed) return;
  if (entity.chewUntil && now() > entity.chewUntil) {
    entity.chewUntil = 0;
    // #1006: the chew's last frame holds should the flight's sheet still be loading (lite mode).
    const profile = loader.clip(BATTERFLY_SHEETS.profile);
    if (profile.length) {
      spr.textures = profile;
      spr.loop = true;
      spr.play();
    }
  }
  // Stopped for the player at it (online its shared path is held for everyone meanwhile).
  if (batterflyWaits(engine, entity)) return;
  // Multiplayer: a street Batterfly the server shares flies its shared path (held while it chews).
  if (spr._path?.(dtMs / (1000 / 60))) return;
  // The flight path pauses while it chews, so it resumes where it stopped instead of jumping ahead.
  if (entity.chewUntil) return;
  entity.clock += dtMs;
  const p = entity.hover ? { ...entity.hover, dir: spr.scale.x < 0 ? -1 : 1 } : flierAt(entity.home, entity.clock);
  const dt = dtMs / (1000 / 60);
  spr.x = followPath(spr.x, p.x, dt, PATH_STEP.fly);
  spr.y = followPath(spr.y, p.y, dt, PATH_STEP.fly);
  spr.scale.x = 0.82 * p.dir; // the art faces right
}

function chewBatterfly(entity) {
  // #1006: none while its sheet loads (lite mode): it flies on in its own clip, never blank.
  const frames = loader.clip(BATTERFLY_SHEETS.chew);
  if (!frames.length || !entity.sprite || entity.sprite.destroyed) return;
  entity.turned = false;
  entity.sprite.textures = frames;
  entity.sprite.loop = false;
  entity.sprite.animationSpeed = pixiSpeed(30);
  entity.sprite.gotoAndPlay(0);
  entity.chewUntil = now() + Math.ceil((frames.length / 30) * 1000);
}

// —— Ground piles (Guano, Piggy Plop) ————————————————————————————————————

function guanoOnStreet(engine) {
  return onFloor(engine, slot(engine).guano).reduce((n, g) => n + (Number(g.count) || 0), 0);
}

/** Guano on the street at x: fallen from fromY (a Batterfly's height) when given, else on the floor there. */
function dropGuano(engine, x, count, fromY = null) {
  if (!(count > 0)) return;
  const s = slot(engine);
  const y = guanoRestY(engine, x, fromY);
  // Merge into a nearby pile like dropped stacks do.
  const near = onFloor(engine, s.guano).find((g) => Math.abs(g.x - x) < 40 && Math.abs(g.y - y) < 30 && g.count < 40);
  if (near) {
    near.count += count;
    const pile = piles.find((p) => p.row === near);
    if (pile) addCountBadge(engine, pile.sprite, near.count);
  } else {
    s.seq += 1;
    const row = { id: `g${s.seq}`, x: Math.round(x), y: Math.round(y), count, ...floorTag(engine) };
    s.guano.push(row);
    buildPile(engine, 'guano', row);
  }
}

function dropPlop(engine, x, seedClass, seedCount, { silent = false, refY } = {}) {
  const s = slot(engine);
  s.seq += 1;
  const y = surfaceAt(engine, x, refY);
  const row = { id: `p${s.seq}`, x: Math.round(x), y: Math.round(y), seedClass, seedCount, ...floorTag(engine) };
  s.plops.push(row);
  buildPile(engine, 'plop', row);
  if (!silent) engine.playSound('PIGGY_PLOP', { volume: 0.6 });
}

function buildPile(engine, kind, row) {
  piles = undrawCopies(engine, piles, (p) => p.row === row || (p.kind === kind && p.row?.id === row.id));
  if (kind === 'guano' && Array.isArray(engine.platforms) && engine.platforms.length && Number.isFinite(row.x)) {
    const settled = guanoRestY(engine, row.x, Number.isFinite(row.y) ? row.y : null);
    if (Number.isFinite(settled)) row.y = Math.round(settled);
  }
  const spr = makeSprite(engine, kind === 'guano' ? ART.guano : ART.plop, { scale: 1, z: itemZ(kind === 'guano' ? 'guano' : 'plop', 1) });
  spr.x = row.x;
  spr.y = row.y + 2;
  spr._worldHitW = 40;
  spr._worldHitH = 34;
  if (kind === 'guano') addCountBadge(engine, spr, row.count);
  const target = engine.register({
    classId: kind === 'guano' ? 'guano' : 'plop',
    featureId: HUSBANDRY_FEATURE_ID,
    label: kind === 'guano' ? (row.count > 1 ? `${row.count} Guano` : 'Guano') : 'Piggy Plop',
    subtitle: kind === 'guano' ? 'Fertilizer, from a Batterfly' : 'Round, brown, and mysterious',
    sprite: spr,
    husbandryPile: row.id,
  });
  piles.push({ kind, row, sprite: spr, target });
}

function removePile(engine, pile) {
  const s = slot(engine);
  if (pile.kind === 'guano') s.guano = s.guano.filter((g) => g !== pile.row);
  else s.plops = s.plops.filter((p) => p !== pile.row);
  piles = piles.filter((p) => p !== pile);
  engine.unregister(pile.target);
}

// The hourly Guano: this page's own clock, or the street's shared piles (register G641)

/**
 * Who keeps this street's hourly Guano (register G641): false, this page's own clock (solo, or
 * online with a realtime server from before the shared pile); { since, piles, spots }, the realtime
 * server, each Batterfly's Guano where it fell, for everyone (street-objects-feature sharedGuano); null,
 * not known yet.
 */
function guanoSharing(engine) {
  if (engine.mode !== 'multiplayer') return false;
  const s = engine.query?.('sharedGuano', engine);
  return s === undefined ? null : s;
}

/**
 * This page's own hourly Guano for each Batterfly here (ownGuanoDue), each where the Batterfly was
 * flying when it came due (npc_batterfly.js onInterval 1064-1072: createItemStackFromSource('guano',
 * 1, this.x, this.y, this); lane flyk): one just due where it flies now, one owed for time away
 * where its flight had it then (flierAt on the path clock, as the server's flierpath.go).
 */
function ownHourlyGuano(engine, t) {
  const sharing = guanoSharing(engine);
  if (sharing === null) return;
  for (const b of batterflies) {
    const from = Number(b.state?.passiveAt);
    const n = ownGuanoDue(b.state, t, guanoOnStreet(engine), sharing);
    const spr = b.sprite;
    const live = spr && !spr.destroyed ? { x: spr.x, y: spr.y } : null;
    for (const at of hourlyGuanoDrops({ home: b.home, from, n, now: t, intervalMs: BATTERFLY.passiveIntervalMs, live })) {
      dropGuano(engine, at.x, 1, at.y);
    }
  }
}

function sharedPileLabel(count) {
  return count > 1 ? `${count} Guano` : 'Guano';
}

function removeSharedPile(engine, key) {
  const pile = sharedPiles.get(key);
  if (!pile) return;
  sharedPiles.delete(key);
  engine.unregister(pile.target);
}

/** Nearest item-solid platform endpoint y when x falls over a horizontal gap between platforms. */
function nearestGapFloorY(platforms, x, refY) {
  let best = null;
  let bestDx = Infinity;
  let bestDy = Infinity;
  for (const p of platforms || []) {
    if (!isItemSolid(p)) continue;
    const ends = [[p.x1, p.y1], [p.x2, p.y2]];
    for (const [ex, ey] of ends) {
      if (!Number.isFinite(ex) || !Number.isFinite(ey)) continue;
      const dx = Math.abs(ex - x);
      const dy = Number.isFinite(refY) ? Math.abs(ey - refY) : 0;
      if (dx < bestDx - 1 || (Math.abs(dx - bestDx) <= 1 && dy < bestDy)) {
        bestDx = dx;
        bestDy = dy;
        best = ey;
      }
    }
  }
  return best;
}

/**
 * Where a Guano dropped at x by a Batterfly flying at y comes to rest: it falls to the first line
 * under it that holds items (createItemStackFromSource at this.x, this.y; walk-surface.js
 * stackRestY). If the Batterfly dipped below a floor hump (underFloorRestY), bring it up onto the
 * lowest floor above fromY rather than snapping to engine.player.y (an upper ledge). Over a gap
 * with no line at x, settle to the nearest platform edge rather than floating at player.y (#1301).
 */
export function guanoRestY(engine, x, fromY) {
  const y = Number.isFinite(fromY) ? stackRestY(engine.platforms, x, fromY) : null;
  if (Number.isFinite(y)) return y;
  const under = Number.isFinite(fromY) ? underFloorRestY(engine.platforms, x, fromY) : null;
  if (Number.isFinite(under)) return under;
  const refY = Number.isFinite(fromY) ? fromY : undefined;
  const near = nearestSurfaceY(engine.platforms, x, refY ?? engine.player?.y ?? engine.groundY);
  if (Number.isFinite(near)) return near;
  const edge = nearestGapFloorY(engine.platforms, x, refY ?? engine.groundY);
  if (Number.isFinite(edge)) return edge;
  return surfaceAt(engine, x, refY);
}

/**
 * Online, with a server that keeps the hourly Guano: draw each street Batterfly's piles where the
 * server has them, the same for everyone there (lane flyk: each Guano where the Batterfly was
 * flying when it fell, objects_guano.go dropGuano). Each pile carries the path's clock of its first
 * Guano, so this page knows how high the Batterfly flew there (flierAt) and drops it from there to
 * the floor under it. With any other answer there are none.
 */
function syncSharedPiles(engine) {
  const sharing = guanoSharing(engine);
  const want = new Map();
  for (const b of batterflies) {
    if (!/^batterfly:\d{1,2}$/.test(b.key)) continue;
    const rows = sharing?.piles?.[b.key];
    if (!Array.isArray(rows)) continue;
    const spot = sharing.spots?.[b.key];
    const sx = Array.isArray(spot) && Number.isFinite(Number(spot[0])) ? Number(spot[0]) : b.baseX;
    const sy = Array.isArray(spot) && Number.isFinite(Number(spot[1])) ? Number(spot[1]) : b.baseY + 150;
    for (const [px, count, clock] of rows) {
      const x = Number.isFinite(px) ? px : sx;
      want.set(`${b.key}@${x}`, { b, x, count, clock, sx, sy });
    }
  }
  for (const [key, w] of want) {
    const pile = sharedPiles.get(key);
    if (pile) {
      if (pile.count !== w.count) {
        pile.count = w.count;
        pile.target.label = sharedPileLabel(w.count);
        addCountBadge(engine, pile.sprite, w.count);
      }
      continue;
    }
    // Where it fell: from the Batterfly's height then (its flight from the server's spot, as every
    // page flies it), else (a pile from before) at its spot's floor.
    let fromY = null;
    if (w.clock > 0) {
      const home = batterflyFlight(engine, w.b.key, w.sx, surfaceAt(engine, w.sx, w.sy));
      fromY = flierAt(home, w.clock - GAME_EPOCH_MS).y;
    }
    const y = fromY == null ? surfaceAt(engine, w.x, w.sy) : guanoRestY(engine, w.x, fromY);
    const spr = makeSprite(engine, ART.guano, { scale: 1, z: itemZ('guano', 1) });
    spr.x = Math.round(w.x);
    spr.y = Math.round(y) + 2;
    spr._worldHitW = 40;
    spr._worldHitH = 34;
    addCountBadge(engine, spr, w.count);
    const target = engine.register({
      classId: 'guano',
      featureId: HUSBANDRY_FEATURE_ID,
      label: sharedPileLabel(w.count),
      subtitle: 'Fertilizer, from a Batterfly',
      sprite: spr,
      sharedGuanoOf: key,
    });
    sharedPiles.set(key, { key, bkey: w.b.key, x: w.x, count: w.count, sprite: spr, target });
  }
  for (const key of [...sharedPiles.keys()]) {
    if (!want.has(key)) removeSharedPile(engine, key);
  }
}

/** Where the shared pile last asked for lies, for its flight to the pack. */
let askedPile = null;

/** Pick up on a shared pile: the server decides who has it (sharedGuanoPicked brings it in). */
function pickSharedGuano(engine, pile) {
  if (packPickupRefused(engine, 'guano')) return;
  const b = batterflies.find((row) => row.key === pile.bkey);
  const asked = b ? engine.query?.('sharedGuanoPick', b.target, engine, pile.x) : null;
  askedPile = pile.sprite && !pile.sprite.destroyed ? { street: engine.streetTsid, x: pile.sprite.x, y: pile.sprite.y } : null;
  if (asked !== true) syncSharedPiles(engine);
  lastAction = `pickup:shared:${pile.bkey}:${asked === true ? 'asked' : 'gone'}`;
  publish(engine, true);
}

// —— Extra animals (released, grown, seeded) ——————————————————————————————

function animalBoundsFor(engine) {
  const bounds = engine.query?.('homeAnimalBounds', engine) ?? null;
  if (bounds) return bounds;
  const fallback = {
    left: Number(engine.worldLeft) || 0,
    wall: engine.query?.('homeAnimalWall', engine) ?? null,
  };
  return fallback.wall != null ? fallback : null;
}

/** The x's an animal at (x, y) keeps between: a street's walls that stop animals (js/item-walls.js; a home has its own). */
function sideOfWalls(engine, x, y) {
  if (engine.query?.('homeAnimalWall', engine) != null) return null;
  return animalStretch(engine.platforms, itemWalls(engine.street), x, y);
}

function addExtraAnimal(engine, classId, x, seedState = {}, tsid) {
  const s = tsid ? slot(engine, tsid) : slot(engine);
  s.seq += 1;
  // Ticket 99: its own spot near where it arrived, not on top of another of its class.
  // #1321: respect negative worldLeft (e.g. Treehouse yard at -1860..390) and homeAnimalWall / homeAnimalBounds.
  const shown = !tsid || tsid === here(engine);
  const others = shown
    ? extras.filter((e) => e.row.classId === classId).map((e) => e.sprite?.x ?? e.row.x)
    : s.animals.filter((a) => a.classId === classId && !rowFloor(a)).map((a) => a.x);
  const resolved = shown
    ? resolveAnimalBounds({ classId, x, homeX: x, homeY: engine.player?.y }, { bounds: animalBoundsFor(engine), worldLeft: engine.worldLeft })
    : { worldLeft: 0, wall: null, yardSide: false, spawnRefY: undefined };
  // Set free in a pen, or before a wall that stops animals: on the side it was set free on.
  const stretch = shown && classId !== 'npc_butterfly' ? sideOfWalls(engine, x, engine.player?.y) : null;
  const min = Math.max(resolved.worldLeft, stretch?.lo ?? -Infinity) + 60;
  let max = Math.max(min, Math.min(engine.worldW || Infinity, stretch?.hi ?? Infinity) - 60);
  if (resolved.yardSide && resolved.wall != null) {
    max = Math.max(min, Math.min(max, resolved.wall - YARD_WALL_GAP));
  }
  const spot = freeYardSpot(x, others, { min, max });
  const ground = shown ? surfaceAt(engine, spot, resolved.spawnRefY) : null;
  const row = {
    id: `a${s.seq}`,
    classId,
    x: spot,
    homeX: spot,
    ...(Number.isFinite(ground) ? { homeY: Math.round(ground) } : {}),
    state: { ...createAnimalState(classId, seedState), careDay: getGameDayKey(now()) },
    // Set free upstairs, it stays on that floor (drawn there only).
    ...(shown ? floorTag(engine) : {}),
  };
  s.animals.push(row);
  if (shown) buildExtraAnimal(engine, row);
  return row;
}

function animalFrames(engine, classId) {
  const t = engine.textures || {};
  if (classId === 'npc_piggy') return (t.piggyWalk?.frames || []).slice(0, 8);
  if (classId === 'npc_chicken') return (t.chickenWalk?.frames || []).slice(0, 6);
  return (t.butterfly?.frames || []).slice(0, 14);
}

function buildExtraAnimal(engine, row) {
  extras = undrawCopies(engine, extras, (e) => e.row === row || (row.id != null && e.row?.id === row.id));
  const { PIXI } = engine;
  const frames = animalFrames(engine, row.classId);
  const spr = new PIXI.AnimatedSprite(frames.length ? frames : [PIXI.Texture.EMPTY]);
  const scale = row.classId === 'npc_piggy' ? 0.97 : row.classId === 'npc_chicken' ? 0.7 : 0.7;
  // On its feet, turning about its own middle (js/sprite-feet.js; a Butterfly hangs from its centre).
  if (row.classId === 'npc_butterfly') spr.anchor.set(0.5, 0.5);
  else standOnFeet(spr);
  spr.baseScale = scale;
  spr.scale.set(scale);
  spr.animationSpeed = row.classId === 'npc_butterfly' ? 0.25 : 0.13;
  spr.zIndex = itemZ(row.classId, row.classId === 'npc_butterfly' ? 5 : 2);
  spr.play();
  const resolved = resolveAnimalBounds(row, { bounds: animalBoundsFor(engine), worldLeft: engine.worldLeft, stick: stickFor(engine, row.classId) });
  // #1321: rescue an animal from an older save that belonged in the yard (homeX < wall) but had wandered
  // past the wall (e.g. a Treehouse yard Piggy that walked across x=390 onto the deck before homeAnimalWall existed).
  if (resolved.yardSide && resolved.wall != null && row.x >= resolved.wall) {
    row.x = Math.round(resolved.wall - YARD_WALL_GAP);
  }
  const refY = resolved.spawnRefY ?? (Number.isFinite(Number(row.homeY)) ? Number(row.homeY) : undefined);
  const ground = surfaceAt(engine, row.x, refY);
  spr.x = row.x;
  spr.y = row.classId === 'npc_butterfly' ? ground - 90 : ground;
  engine.entityLayer.addChild(spr);
  const textures = engine.textures || {};
  const playOnce = (key, slice, walkKey, walkSlice, speed) => (durationMs = 0) => {
    const actionFrames = (textures[key]?.frames || []).slice(...slice);
    if (!actionFrames.length || spr.destroyed) return;
    spr.textures = actionFrames;
    spr.loop = false;
    spr.animationSpeed = durationMs > 0 ? Math.min(0.3, Math.max(0.025, actionFrames.length / (60 * (durationMs / 1000)))) : 0.18;
    spr.gotoAndPlay(0);
    spr.onComplete = () => {
      if (spr.destroyed) return;
      spr.loop = true;
      spr.textures = (textures[walkKey]?.frames || []).slice(...walkSlice);
      spr.animationSpeed = speed;
      spr.gotoAndPlay(0);
      spr.onComplete = null;
    };
  };
  if (row.classId === 'npc_piggy') {
    spr.playPet = playOnce('piggyNibble', [0, 10], 'piggyWalk', [0, 8], 0.13);
    spr.playNibble = spr.playPet;
  } else if (row.classId === 'npc_chicken') {
    spr.playSqueeze = playOnce('chickenPeck', [0, 6], 'chickenWalk', [0, 6], 0.12);
  }
  // A new game day refreshes this animal's daily care limits.
  const today = getGameDayKey(now());
  if (row.state.careDay !== today) {
    resetAnimalDay(row.classId, row.state);
    row.state.careDay = today;
  }
  const label = NAMEABLE_ANIMALS[row.classId];
  const target = engine.register({
    classId: row.classId,
    label: row.state.userName ? namedAnimalLabel(row.classId, row.state) : label,
    subtitle: animalStatusLabel(row.classId, row.state),
    sprite: spr,
    airborne: row.classId === 'npc_butterfly',
    state: row.state,
    husbandryAnimal: row.id,
    // game.js sends it with the feed event: solo Feats count 3 feeds per animal (npc_piggy.js 734-739).
    animalKey: `${engine.streetTsid || ''}:husbandry:${row.id}`,
  });
  // Its own walk (ticket 99, js/yard-wander.js): drive keeps its hold between frames.
  const entity = { row, sprite: spr, target, drive: { holdUntil: 0 } };
  // G63: a piggy you own can starve; the animal-mood feature calls this when its tick says die.
  if (row.classId === 'npc_piggy') target.husbandryStarve = (opts) => starveExtra(engine, entity, opts);
  // G64: crowding sends it away; the animal-mood feature calls this when it leaves or puffs away.
  target.husbandryVanish = () => vanishExtra(engine, entity);
  extras.push(entity);
}

/**
 * #2073: the size picked in the stick's menu (magic_pig_stick.js onConversation 326-336; js/stick-radius.js). The one
 * it has, or a stick gone in the meantime, changes nothing.
 */
function setStickRadius(engine, entity, value) {
  const next = pickStickRadius(value);
  if (!next || !placed.includes(entity)) return;
  if (entity.row.distance === next.value) return;
  entity.row.distance = next.value;
  entity.target.subtitle = stickRadiusSubtitle(entity.row);
  lastAction = `change_radius:${next.value}`;
  engine.toast(entity.target.subtitle, 2400);
  engine.save();
}

function stickFor(engine, classId) {
  if (!atHerdHome(engine)) return null;
  return onFloor(engine, slot(engine).sticks).find((k) => MAGIC_STICKS[k.classTsid].animal === classId) || null;
}

/** The walk of one of your animals (js/yard-wander.js): its id, class, spot and stick. */
function extraWalk(engine, entity) {
  const { row } = entity;
  const stick = stickFor(engine, row.classId);
  // A street's walls that stop animals (js/item-walls.js) end its walk as the street's ends do; a Butterfly flies over.
  const side = row.classId === 'npc_butterfly' ? null : (entity.side ??= sideOfWalls(engine, Number(row.homeX ?? row.x), Number(row.homeY ?? entity.sprite.y)));
  const resolved = resolveAnimalBounds(row, { bounds: animalBoundsFor(engine), worldLeft: engine.worldLeft, stick });
  return {
    id: row.id,
    classId: row.classId,
    homeX: Number.isFinite(Number(row.homeX)) ? Number(row.homeX) : row.x,
    stick,
    worldLeft: Math.max(resolved.worldLeft, side?.lo ?? -Infinity),
    worldW: Math.min(engine.worldW, side?.hi ?? Infinity),
    // G1225 (#647) / #1321: yard/balcony animals keep to their side of the wall (homes-feature homeAnimalBounds / homeAnimalWall).
    wall: resolved.wall,
  };
}

/**
 * game.js holds a Butterfly still for a massage or milk (playButterflyCareAnimation) but steps
 * the hold only for street Butterflies: a Butterfly of yours steps it here (G892: no pulse).
 */
function stepButterflyCare(spr, dtMs) {
  const care = spr._butterflyCare;
  care.remaining -= dtMs / 16.67;
  if (care.remaining <= 0) delete spr._butterflyCare;
}

/** Walking frames play while it walks; standing, it holds the first one (a Butterfly flaps on). */
function setWalkPose(spr, moving, classId) {
  if (classId === 'npc_butterfly' || !spr.loop) return;
  if (moving && !spr.playing) spr.play?.();
  else if (!moving && spr.playing) spr.gotoAndStop?.(0);
}

function stepExtra(engine, entity, dtMs) {
  const spr = entity.sprite;
  if (!spr || spr.destroyed) return;
  // The animal-mood feature walks a hungry piggy to food and holds a sad one; then it walks back
  // onto its own path (followYardPath), so _moodRebase has nothing left to move.
  // Scared into the air (features/chicken-scare-feature.js), it is the flight's until it has landed.
  if (spr._moodHold || spr._scareFlight) {
    entity.row.x = Math.round(spr.x);
    return;
  }
  delete spr._moodRebase;
  if (spr._butterflyCare) stepButterflyCare(spr, dtMs);
  // A player at this one (its menu, a verb, its own pet or nibble playing) holds it alone. A
  // Chicken's idle state also plays once, and is no hold (js/chicken-idle-art.js).
  const chicken = entity.row.classId === 'npc_chicken';
  const piggy = entity.row.classId === 'npc_piggy';
  const acting = Boolean(engine.actingOn?.(entity.target));
  const piggyIdle = piggy && Boolean(spr._piggyPathIdle);
  const oneShot = !spr.loop && !(chicken && showsChickenIdle(spr, engine.textures)) && !piggyIdle;
  // A Chicken on an egg sits and stays put until the hatch (#924, R5: js/chicken-idles.js
  // chickenStillPose, the rule game.js's street Chickens follow too).
  const incubating = chicken && Boolean(entity.target.state?.incubatingEgg);
  const still = chicken && (acting || incubating)
    ? chickenStillPose({
      waitedOn: acting,
      incubating,
      rooked: Boolean(engine.query?.('targetRooked', entity.target, engine)),
      sad: animalCrowdSad(entity.target),
    })
    : null;
  const held = acting || oneShot || Boolean(spr._butterflyCare) || still != null;
  const at = followYardPath(spr, entity.drive, {
    animal: extraWalk(engine, entity),
    nowMs: now(),
    dtMs,
    held,
    groundAt: (x, y) => (entity.row.classId === 'npc_butterfly'
      ? surfaceAt(engine, x, Number.isFinite(Number(entity.row.homeY)) ? Number(entity.row.homeY) : y)
      : animalFloorY(engine.platforms, x, y) ?? y),
  });
  if (chicken) {
    // Standing, it plays the original's idle states, looks at a player at it and sits on an egg
    // (npc_chicken.js pause_state_choices 1856-1865, onWaitStart 1630-1638, incubate 642-650;
    // js/chicken-idles.js).
    if (!oneShot) yardChickenPose(engine.PIXI, engine.textures, spr, at, still);
  } else if (piggy) {
    // #1354: play Tiny Speck's look_screen / sniff rooting clips on yard Piggies too (same as street Piggies).
    const pose = at.moving ? 'walk' : (held ? 'stand' : (at.idle || 'stand'));
    if (oneShot || !engine.query?.('piggyPathPose', entity.target, pose, engine)) {
      setWalkPose(spr, at.moving, entity.row.classId);
    }
  } else {
    setWalkPose(spr, at.moving, entity.row.classId);
  }
  entity.row.x = Math.round(spr.x);
}

/**
 * A released or raised animal leaves for good (crowding, js/animal-crowding.js):
 * its slot row goes at once, so a reload cannot bring it back; the returned
 * finisher takes it off the street when its puff is done (apiDelete).
 */
function vanishExtra(engine, entity) {
  const s = slot(engine);
  s.animals = s.animals.filter((a) => a !== entity.row);
  const gen = generation;
  lastAction = `crowd:gone:${entity.row.classId}`;
  engine.save();
  return () => {
    if (gen !== generation) return;
    extras = extras.filter((e) => e !== entity);
    engine.unregister(entity.target);
    publish(engine, true);
  };
}

function removeExtra(engine, entity) {
  const s = slot(engine);
  s.animals = s.animals.filter((a) => a !== entity.row);
  extras = extras.filter((e) => e !== entity);
  engine.unregister(entity.target);
}

// —— The end of a long life (W147) ———————————————————————————————————————————

/** countItemClass on this street: the animals of a class here, one saying goodbye not counted. */
function animalsHere(engine, classId) {
  return (engine.interactables || []).filter((t) => t?.classId === classId && !t.featureId && !t._ascending
    && t.sprite && !t.sprite.destroyed && t.sprite.visible !== false).length;
}

/** A use of an animal whose life this page keeps (js/animal-husbandry.js useAnimalLife); true at the last. */
function spendLife(engine, target, verb) {
  const s = target.state;
  const qa = Number(engine.param('animallife'));
  if (qa > 0) Object.assign(s, { lifeSince: 1, lifePoints: qa });
  return useAnimalLife(target.classId, s, verb, { home: ownsPlace(engine) || atHerdHome(engine), population: animalsHere(engine, target.classId) });
}

/** Its goodbye, the puff and its leaving, on this page. `finish` takes it off where the animal is not this page's own. */
function sayGoodbye(engine, target, finish = null, ms = ASCEND.goneMs) {
  target._ascending = true;
  const own = !finish;
  const ok = target._goodbye !== true && animalAscends(engine, target, { puffMs: ms - (ASCEND.goneMs - ASCEND.puffMs), goneMs: ms, finish });
  if (ok) target._goodbye = true;
  // A street animal of this page's own comes back a new one (G82): no name, its whole life.
  if (ok && own && !target.husbandryAnimal) for (const k of ['userName', 'namer', 'namedOn', 'lifePoints', 'lifeSince', 'timesSungTo']) delete target.state?.[k];
  return ok;
}

/**
 * removeLifePoints 1655-1668: the last of an animal's life was yours. 50 iMG, its goodbye in place of the
 * verb's usual answer (with that verb's slugs and the 50; a Butterfly you cannot understand yet still
 * talks gibberish, npc_butterfly.js 1305-1309), the activity line, and it leaves. `served`: the realtime
 * server says when a shared animal goes (sharedCreatureGone).
 */
function ascendNow(engine, target, { result = null, verb = '', served = false } = {}) {
  if (!target || target._ascending) return false;
  const cls = target.classId;
  const name = target.state?.userName || '';
  const xp = gainXp(engine, ASCEND.xp);
  const lines = ASCEND.lines[cls];
  const text = lines[Math.floor(Math.random() * lines.length)];
  if (result) {
    const was = result.speech || {};
    const slugs = { ...(was.slugs || {}), xp: (Number(was.slugs?.xp) || 0) + xp };
    const gibberish = /_gibberish$/.test(String(was.key || ''));
    result.speech = { speaker: target.label || '', durationMs: 3500, ...was, text: gibberish && was.text ? was.text : text, slugs };
  } else {
    engine.say(target, text, 3500, { slugs: slugsFromEffects({ xp }) });
  }
  const line = ascendLine(cls, name, verb === 'hatch' ? '' : verb);
  engine.pushActivity({ base: line.replace(/\.$/, ''), effects: { xp } });
  engine.toast(line, 5200);
  target._ascending = true;
  let where = 'server';
  if (!served) {
    const visited = target.yardVisit ? engine.query?.('visitAnimalLeaves', target, ASCEND.goneMs, engine) : null;
    where = target.yardVisit ? 'visit' : target.husbandryAnimal ? 'own' : 'street';
    if (!target.yardVisit || visited) sayGoodbye(engine, target, visited);
  }
  lastAction = `ascend:${cls}:${where}`;
  engine.setData('animalAscended', `${cls}:${where}`);
  engine.save();
  publish(engine, true);
  return true;
}

// —— Starvation (G63: only piggies you own) ————————————————————————————————

/** QA: &animaldeathroll=<0..1> forces the starvation roll (0 dies, 0.99 lives). */
export function deathRollFor(engine) {
  return forcedRoll(engine?.param?.('animaldeathroll'));
}

/**
 * The smoke_puff overlay (npc_piggy.js 1964-1971), Tiny Speck's own art
 * (G251), shared with crowding departures (animal-mood-feature.js); `top` is
 * the piggy's display top. &animaldeathfx=hold keeps it up for headless
 * screenshots.
 */
function smokePuff(engine, x, top) {
  return sharedSmokePuff(engine, x, top, { hold: engine.param('animaldeathfx') === 'hold' });
}

/** A yard row has no sprite: about a piggy's height (npc_piggy sheets) over the ground. */
const PIGGY_TOP_PX = 75;

/** die() 1036-1041 on this street: 10 Meat at the piggy, a Plop 80 px along. */
function dropStarvedRemains(engine, x, refY) {
  const meatX = Math.round(x + PIGGY_DEATH_DROPS.meatDx);
  // On the ground, as every stack rests on the line under it (game.js dropWorldStack).
  engine.dropWorldStack('meat', PIGGY_DEATH_DROPS.meat, meatX, surfaceAt(engine, meatX, refY));
  // A die() Plop has no seed_class: examining it gives plop.js's default, 1 Corn Seed (219-228).
  const left = Number(engine.worldLeft) || 0;
  const plopX = Math.max(left + 30, Math.min((engine.worldW || Infinity) - 30, x + PIGGY_DEATH_DROPS.plopDx));
  dropPlop(engine, plopX, 'seed_corn', PIGGY_DEATH_DROPS.plop, { silent: true, refY });
}

/** Remake activity line (GSJS has no death text; the puff is all the source shows). */
function starvedLine(row, where) {
  const name = row?.state?.userName ? row.state.userName : where === 'yard' ? 'A Piggy at your home' : 'Your Piggy';
  return `${name} starved, and went up in a puff of smoke.`;
}

/**
 * A piggy you own dies of hunger on the street you stand on: the puff, then
 * 500 ms later (apiSetTimer('die', 500)) it leaves the world and its slot and
 * the Meat and Plop land. The slot row goes at once so a reload in between
 * cannot bring it back. `row` alone (no sprite) is a yard row from advanceYard.
 */
function starveExtra(engine, entity, { replay = false, row = entity?.row, where = atHerdHome(engine) ? 'yard' : 'street' } = {}) {
  if (!row) return false;
  const spr = entity?.sprite && !entity.sprite.destroyed ? entity.sprite : null;
  const x = spr ? spr.x : Number(row.x) || 0;
  const refY = spr ? spr.y : undefined;
  const ground = surfaceAt(engine, x, refY);
  const s = slot(engine);
  s.animals = s.animals.filter((a) => a !== row);
  if (entity) {
    extras = extras.filter((e) => e !== entity);
    if (spr) spr._moodHold = true; // stop walking while the puff covers it
  }
  smokePuff(engine, x, spr ? displayTopOf(spr) : ground - PIGGY_TOP_PX);
  const gen = generation;
  const tsid = here(engine);
  const floor = rowFloor(row);
  const finish = () => {
    if (entity) engine.unregister(entity.target);
    if (gen === generation && here(engine) === tsid && hereFloor(engine) === floor) dropStarvedRemains(engine, x, refY ?? ground);
    else yardOrStreetLater(engine, tsid, x, floor);
    engine.save();
    publish(engine, true);
  };
  setTimeout(finish, PIGGY_DEATH_PUFF.dieAfterMs);
  starvedCount += 1;
  engine.pushActivity(starvedLine(row, where));
  lastAction = `starved:${where}${replay ? ':replay' : ''}`;
  engine.save();
  return true;
}

/** The street changed inside the 500 ms: land the remains when that street is next entered. */
function yardOrStreetLater(engine, tsid, x, floor = 0) {
  const s = slot(engine, tsid);
  s.starved.push({ x: Math.round(x), at: now(), ...(floor > 0 ? { floor } : {}) });
}

/** Remains that are owed to this street (yard deaths while away, or a death cut short by travel). */
function landStarvedRemains(engine) {
  const s = slot(engine);
  const owed = onFloor(engine, s.starved);
  if (!owed.length) return;
  s.starved = s.starved.filter((d) => !owed.includes(d));
  for (const d of owed) dropStarvedRemains(engine, Number(d.x) || 0);
  lastAction = `starved:landed:${owed.length}`;
  engine.save();
}

// —— Sticks and machines (back yard) ——————————————————————————————————

/** A placed Magic Animal Stick's world scale (its 1x art, a 3x twin on dense screens: js/sprite-hires.js). */
/** G944 (M41): a visitor's act on one of my yard animals (home_yard_acted) holds its walk here too. */
export function holdYardAnimal(id, nowMs = Date.now()) {
  const e = extras.find((row) => row.row?.id === id);
  return e ? holdYardWalk(e.drive, e.row.classId, nowMs) : 0;
}

export const STICK_SCALE = 0.5;

function buildPlaced(engine, kind, row) {
  placed = undrawCopies(engine, placed, (p) => p.row === row);
  const scale = kind === 'stick' ? STICK_SCALE : 1;
  const spr = makeSprite(engine, ART[row.classTsid], { scale, z: itemZ(row.classTsid, { background: 7, normal: 3 }) });
  spr.x = row.x;
  spr.y = surfaceAt(engine, row.x, Number.isFinite(Number(row.y)) ? Number(row.y) : undefined) + 2;
  spr._worldHitW = kind === 'stick' ? 50 : 70;
  spr._worldHitH = kind === 'stick' ? 90 : 80;
  const target = engine.register({
    classId: row.classTsid,
    featureId: HUSBANDRY_FEATURE_ID,
    label: kind === 'stick' ? MAGIC_STICKS[row.classTsid].label : machineLabel(row),
    subtitle: kind === 'stick'
      ? stickRadiusSubtitle(row)
      : REMOTE_MACHINES[row.classTsid].output ? 'Works around the clock' : 'Feeds your piggies while you are away',
    sprite: spr,
    husbandryPlaced: row,
  });
  placed.push({ kind, row, sprite: spr, target });
}

/** A placed Piggy Feeder's row (its target carries it), or null. */
function feederRow(target) {
  return target?.classId === 'piggy_feeder' && target.husbandryPlaced ? target.husbandryPlaced : null;
}

function refreshPlacedLabels() {
  for (const p of placed) {
    if (p.kind === 'machine') p.target.label = machineLabel(p.row);
  }
}

// —— Spawning ———————————————————————————————————————————————————————————

/**
 * #579: what spawnStreet puts on a street, as { classId } rows, for the loading card's Home to:
 * before onTick has spawned it (the card is built when the street is, and the Batterflies wait for
 * their sheets): the street's Batterflies (one per planner point with a place, up to its count) and
 * the animals left there (a released Piggy, the back yard's animals).
 */
export function husbandryPendingRows({ batterflies = 0, points = null, animals = [] } = {}) {
  const count = Math.max(0, Math.floor(Number(batterflies) || 0));
  const placed = Array.isArray(points) ? points.slice(0, count).filter((pt) => Number.isFinite(pt?.x)).length : count;
  const rows = Array.from({ length: placed }, () => ({ classId: BATTERFLY_ID }));
  for (const a of animals || []) if (a?.classId && ANIMAL_CLASSES.has(a.classId)) rows.push({ classId: a.classId });
  return rows;
}

function spawnStreet(engine) {
  spawnedFor = engine.streetTsid;
  pendingEnter = false;
  if (engine.transientInstance() && !atHerdHome(engine)) return;
  const s = slot(engine);
  const street = engine.street || {};
  // Batterflies (planner points on cave streets).
  const count = batterflyCountForStreet(street);
  const points = count ? engine.placement(BATTERFLY_GROUP) || [] : [];
  points.slice(0, count).forEach((pt, i) => {
    if (!Number.isFinite(pt?.x)) return;
    const key = `batterfly:${i}`;
    s.batterflies[key] ||= {};
    buildBatterfly(engine, key, pt.x, pt.y, s.batterflies[key]);
  });
  // The saved piles first: dropGuano draws any pile it adds, so rows drawn after the catch-up would
  // give a new pile two copies on the street, and each copy pays.
  for (const row of onFloor(engine, s.guano)) buildPile(engine, 'guano', row);
  for (const row of onFloor(engine, s.plops)) buildPile(engine, 'plop', row);
  // Passive guano for the time away. Online it waits for onTick, where it is known who keeps the
  // street's Guano (the realtime server's word, guanoSharing).
  if (engine.mode !== 'multiplayer') ownHourlyGuano(engine, now());
  // Named animals keep their names (getLabel) across visits and reloads.
  for (const target of engine.interactables) {
    if (ANIMAL_CLASSES.has(target.classId) && target.state?.userName) target.label = namedAnimalLabel(target.classId, target.state);
  }
  // Captured ecology piggies stay gone (hideCapturedPiggies, done on arrival; again here for any
  // registered since).
  hideCapturedPiggies(engine);
  if (atHerdHome(engine)) {
    advanceYardNow(engine);
    for (const row of onFloor(engine, s.sticks)) buildPlaced(engine, 'stick', row);
    for (const row of onFloor(engine, s.machines)) buildPlaced(engine, 'machine', row);
    placedFor = herdHomeKey(engine);
  }
  // Each of your animals on its own floor only (one set free upstairs stays upstairs).
  for (const row of onFloor(engine, s.animals)) buildExtraAnimal(engine, row);
  landStarvedRemains(engine);
  // npc_chicken.js onPlayerExit 1365-1373: leaving the street loses the egg your Chicken sat on
  // (resetIncubation), however far along it was; so a Chicken still sitting on one here was left.
  // #1408: skip in-place home scene refreshes (decorate/cultivate); otherwise notify the player so
  // abandoned eggs (e.g. after a reload or tab close) never vanish silently.
  const wasInPlace = inPlaceRebuild;
  inPlaceRebuild = false;
  if (!wasInPlace) {
    const abandoned = [];
    for (const target of engine.interactables) {
      // Someone else's egg (multiplayer, incubBy): theirs to hatch or lose; the server says which.
      if (target.classId !== 'npc_chicken' || !target.state?.incubatingEgg || target.state.incubBy) continue;
      abandoned.push(String(target.state.incubatingEgg));
      resetIncubation(target.state);
      lastAction = 'incubation:lost';
    }
    if (abandoned.length) {
      const line = incubationLostNotice(abandoned);
      if (line) {
        engine.pushActivity?.(line);
        engine.toast?.(line, 4800);
      }
      engine.save?.();
    }
  }
  setupDemo(engine);
  publish(engine, true);
}

/**
 * Captured ecology piggies stay gone (one capture per location cooldown). Online a street Piggy's
 * leaving is the realtime server's (G605: back at the next game day; sharedPigGone). Sibling audit
 * B2: done as the street is entered (onStreetEnter), before the loading card counts the street
 * (game.js streetTripTo details) and keeps that count for the street (homeToSeen); it used to wait
 * for the first tick, after the card, and that tick threw on an undefined clock, so the Piggy also
 * stayed on the street.
 */
function hideCapturedPiggies(engine, at = now()) {
  if (engine.mode === 'multiplayer' || !Array.isArray(engine.interactables)) return;
  if (engine.transientInstance?.() && !atHerdHome(engine)) return;
  for (const target of [...engine.interactables]) {
    if (target.classId === 'npc_piggy' && !target.husbandryAnimal && Number(target.state?.capturedAt) > 0
      && at - Number(target.state.capturedAt) < HERDKEEPING.locationCooldownMs) {
      hideEcologyAnimal(engine, target);
    }
  }
}

function hideEcologyAnimal(engine, target) {
  if (target.sprite && !target.sprite.destroyed) target.sprite.visible = false;
  const list = engine.interactables;
  const at = list.indexOf(target);
  if (at >= 0) list.splice(at, 1);
}

/** G605: a street Piggy the server brought back (the next game day) is on the street again. */
function showEcologyAnimal(engine, target) {
  target._crowdGone = false; // W147: an ascended one's place has a new animal
  target._ascending = false;
  target._goodbye = false;
  if (target.sprite && !target.sprite.destroyed) target.sprite.visible = true;
  if (!engine.interactables.includes(target)) engine.interactables.push(target);
}

/** Street Piggies hidden because the server says they are gone (G605). */
const goneHidden = new Set();

// —— Yard simulation ————————————————————————————————————————————————————

/**
 * Every home location's herd, advanced to now (advanceYard: hunger, feeders, collectors), the
 * place you stand in or not; first, any Magic Stick or machine lying there as a ground stack from
 * before is placed (placeHomeStacks).
 */
function advanceYardNow(engine) {
  // Home places holding a stick or machine as a stack (a Tower floor never yet given a herd slot too).
  const stacked = Object.entries(ownGroundPlaces(engine))
    .filter(([k, rows]) => isHerdHomeKey(k) && Array.isArray(rows) && rows.some((r) => REMOTE_MACHINES[r?.classTsid] || MAGIC_STICKS[r?.classTsid]))
    .map(([k]) => k);
  for (const key of stacked) placeHomeStacks(engine, key);
  for (const key of herdPlaces(engine)) advancePlace(engine, key);
}

/**
 * Saves from before the 2026-11-28 rule (convertHomeStacks, js/animal-husbandry.js): a stick or
 * machine dropped as a ground stack in a home location you own becomes the placed one. Only your
 * own stacks (online, a stack on the shared floor is everyone's and stays one), only at a home you
 * own; away from home nothing is touched.
 */
function placeHomeStacks(engine, key) {
  const home = engine.homeContext?.();
  if (home && !home.owned) return 0;
  const place = herdPlaceOf(key);
  const rows = ownGroundRows(engine, key);
  if (!place || !rows.some((r) => REMOTE_MACHINES[r?.classTsid] || MAGIC_STICKS[r?.classTsid])) return 0;
  // Into its location's herd (the house's every floor is one), on the floor it lay on.
  const s = slot(engine, place.herd);
  const done = convertHomeStacks(rows, s, { now: now(), learned: engine.learnedSkills, floor: place.floor });
  if (!done.length) return 0;
  pruneOwnGround(engine, key);
  engine.droppedItemsChanged?.();
  if (placedFor && placedFor === herdHomeKey(engine) && placedFor === key) {
    for (const d of done) buildPlaced(engine, d.kind, s[d.kind === 'stick' ? 'sticks' : 'machines'].find((r) => r.classTsid === d.classTsid && r.x === d.x && rowFloor(r) === place.floor));
  }
  lastAction = `placed:stacks:${key}:${done.length}`;
  engine.save();
  return done.length;
}

/**
 * Online, a drop at your own home went to the shared floor (G1190), so a stick or machine you dropped
 * there before 2026-11-28 lies on the server, not in your save. Standing there, each one you dropped
 * is claimed into your save where it lies (drops-mp-feature claimSharedStack, as Decoration Mode
 * moves one), and the next pass places it (placeHomeStacks). Only your own: someone else's stays theirs
 * on the floor. A stick that could not be placed is left as it is. Asked once a stack.
 */
const claimedShared = new Set();
function claimSharedHomeStacks(engine) {
  if (engine.mode !== 'multiplayer') return 0;
  const key = herdHomeKey(engine);
  if (!key) return 0;
  const me = Number(engine.query?.('realtimeClient')?.me?.id) || 0;
  if (!me) return 0;
  let n = 0;
  for (const st of sharedGroundStacks(engine, key)) {
    const cls = st.classTsid;
    if (!(REMOTE_MACHINES[cls] || MAGIC_STICKS[cls]) || /^pend-/.test(String(st.id || '')) || claimedShared.has(st.id)) continue;
    if (Number(st.by?.id) !== me) continue;
    if (MAGIC_STICKS[cls] && !stickPlaceState(cls, { learned: engine.learnedSkills, ownYard: true, placed: slot(engine).sticks }).enabled) continue;
    claimedShared.add(st.id);
    const res = engine.query?.('claimSharedStack', st.id, { tsid: key, x: Math.round(Number(st.x) || 0), y: Math.round(Number(st.y) || 0), on: null, into: null }, engine);
    if (res?.ok) n += 1;
    else claimedShared.delete(st.id);
  }
  if (n) lastAction = `claimed:shared:${key}:${n}`;
  return n;
}

function advancePlace(engine, key) {
  const yard = slot(engine, key);
  if (!yard.machines.length && !yard.animals.length) return;
  const shown = here(engine) === key && atHerdHome(engine);
  const food = yardFood(engine, key);
  const events = advanceYard(yard, now(), { upgrades: engine.pc.imaginationUpgrades || [], deathRng: deathRollFor(engine), food });
  let fed = false;
  for (const ev of events) {
    if (ev.type === 'ate') {
      // G64: a hungry yard piggy ate a dropped food item or a fruit off a yard tree (npc_piggy.js 1977-2018, 1482-1533).
      yardSelfFed[ev.kind] = (yardSelfFed[ev.kind] || 0) + 1;
      fed = true;
      lastAction = `yard:ate:${ev.kind}:${ev.classTsid}`;
      if (shown) {
        const eater = extras.find((e) => e.row === ev.animal);
        if (eater) engine.say(eater.target, 'Yum!', 3000, { exact: true });
      }
      continue;
    }
    if (ev.type === 'full') {
      const def = REMOTE_MACHINES[ev.classTsid];
      emit(engine, `${ev.classTsid}:full`);
      questFlags.add(def.fullFlag);
      engine.toast(def.fullPrompt, 4200);
      engine.pushActivity(def.fullPrompt);
      lastAction = `full:${ev.classTsid}`;
    } else if (ev.type === 'happy' && shown) {
      const cheered = extras.find((e) => e.row === ev.animal);
      if (cheered) engine.say(cheered.target, ev.line, 3000, { exact: true });
    } else if (ev.type === 'die') {
      // advanceYard already took it out of the herd. There: the puff and the
      // remains now (the catch-up on arrival runs before the herd is built, so
      // there may be no sprite). Away: the remains wait in the place's slot.
      // An animal on another floor of the house is away too: its remains wait for that floor.
      if (shown && rowFloor(ev.animal) === hereFloor(engine)) {
        const entity = extras.find((e) => e.row === ev.animal) || null;
        starveExtra(engine, entity, { row: ev.animal, where: 'yard', replay: !entity });
      } else {
        const f = rowFloor(ev.animal);
        yard.starved.push({ x: Math.round(Number(ev.animal.x) || 0), at: ev.at, ...(f > 0 ? { floor: f } : {}) });
        starvedCount += 1;
        engine.pushActivity(starvedLine(ev.animal, 'yard'));
        lastAction = 'starved:yard:away';
        engine.save();
      }
    } else if (ev.type === 'ascend') {
      gainXp(engine, ev.xp);
      // The drops land where the butterfly was (yard ground piles would need
      // a pickup; put them straight into the yard's milker owner's pack).
      for (const [id, n] of Object.entries(ev.drops)) engine.inv[id] = (engine.inv[id] || 0) + n;
      // G318: the source's line for a butterfly's last milking (npc_butterfly.js 1310).
      engine.pushActivity('The butterfly ascends to a higher plane.');
      const gone = shown ? extras.find((e) => e.row === ev.animal) : null;
      if (gone) {
        extras = extras.filter((e) => e !== gone);
        engine.unregister(gone.target);
        // onContainerItemRemoved: the butterflies left behind check the crowd (G64).
        animalCrowdChanged(engine, 'npc_butterfly', { removed: true });
      }
    }
  }
  if (fed) settleYardFood(engine, key);
  if (shown) {
    refreshPlacedLabels();
    for (const e of extras) e.target.subtitle = animalStatusLabel(e.row.classId, e.row.state);
  }
}

/** The dropped-stack keys of a herd's floors: the street's own; the house's ground floor and upper floors; the Tower's floors. */
function herdGroundKeys(engine, herd) {
  if (herd === YARD_TSID) return [YARD_TSID];
  return Object.keys(ownGroundPlaces(engine)).filter((k) => herdPlaceOf(k)?.herd === herd);
}

/**
 * What a home location's herd can feed itself from while you are away: its dropped food stacks
 * (every floor of the house, as Glitch's piggies ate from anywhere in their location), the grown
 * Patch trees in its patches slot (patches-feature.js keeps them under engine.streetSlot('patches',
 * <street>): the home street's, and the back yard's under the house), and the Magic Pig Stick's
 * range for the stacks. The Tower grows no Patches.
 */
const knownHerdBounds = new Map();

function herdAnimalBounds(engine, herd) {
  if (here(engine) === herd && atHerdHome(engine)) {
    const live = animalBoundsFor(engine);
    if (live) {
      knownHerdBounds.set(herd, live);
      return live;
    }
  }
  const room = homeRoomOfKey(herd);
  let resolved = null;
  if (room?.kind === 'model') {
    const saved = homesFeature.save?.();
    const modelLayout = String(saved?.modelRooms?.[room.room]?.layout || '');
    resolved = homeAnimalBoundsFor(herd, { modelLayout });
  } else if (herd === HOUSE_TSID) {
    const saved = homesFeature.save?.();
    const houseX0 = Number(saved?.houseX) || 0;
    resolved = homeAnimalBoundsFor(herd, { houseX0, inHouseGround: houseX0 > 0 });
  } else if (herd === TREEHOUSE_HERD || /^RH_HOME_TREE_/.test(herd)) {
    resolved = homeAnimalBoundsFor(TREEHOUSE_HERD);
  } else if (herd === APARTMENT_HERD || /^RH_HOME_APT_/.test(herd)) {
    resolved = homeAnimalBoundsFor(APARTMENT_HERD);
  } else {
    resolved = homeAnimalBoundsFor(herd);
  }
  if (resolved) knownHerdBounds.set(herd, resolved);
  return resolved || knownHerdBounds.get(herd) || null;
}

function yardFood(engine, herd = YARD_TSID) {
  const bounds = herdAnimalBounds(engine, herd);
  const stackFloors = new WeakMap();
  const stacks = [];
  for (const k of herdGroundKeys(engine, herd)) {
    const floor = herdPlaceOf(k)?.floor || 0;
    for (const row of ownGroundRows(engine, k)) {
      if (!row || !(row.count > 0)) continue;
      if (row.on != null || row.decor === true || row.float === true) continue;
      if (bounds?.pen === true) {
        if (Number.isFinite(Number(row.x))) {
          if (bounds.left != null && Number(row.x) < Number(bounds.left)) continue;
          if (bounds.wall != null && Number(row.x) >= Number(bounds.wall)) continue;
        }
        if (bounds.yardFloorY != null && Number.isFinite(Number(row.y)) && Math.abs(Number(row.y) - Number(bounds.yardFloorY)) > 120) continue;
      }
      stackFloors.set(row, floor);
      stacks.push(row);
    }
  }
  const plots = herd === TOWER_HERD ? {} : engine.streetSlot?.('patches', herd)?.plots || {};
  const trees = Object.values(plots)
    .filter((p) => p?.stage === 'tree' && p.tree?.classId && p.tree.classId !== 'wood_tree' && p.tree.state)
    .map((p) => p.tree.state);
  const pig = slot(engine, herd).sticks.find((k) => k.classTsid === 'magic_pig_stick');
  return {
    stacks,
    trees,
    stick: pig ? { x: Number(pig.x) || 0, distance: Number(pig.distance) || STICK_DISTANCE } : null,
    bounds,
    wall: bounds?.wall ?? null,
    pen: bounds?.pen === true,
    left: bounds?.left ?? null,
    yardFloorY: bounds?.yardFloorY ?? null,
    floorOf: (row) => (stackFloors.has(row) ? stackFloors.get(row) : rowFloor(row)),
  };
}

/** Drop emptied stacks and save what the herd ate. */
function settleYardFood(engine, herd = YARD_TSID) {
  for (const k of herdGroundKeys(engine, herd)) {
    if (ownGroundRows(engine, k).length) pruneOwnGround(engine, k);
  }
  engine.droppedItemsChanged?.();
  engine.save();
}

// —— Naming ——————————————————————————————————————————————————————————————

function applyName(engine, target, value) {
  // A street Piggy, Chicken, Butterfly or Batterfly online (G334, G605): the name is everyone's, so
  // the realtime server decides it. The checks here run on a copy first, so the page says no at once
  // where the server would; an animal the server does not hold keeps the page's own naming.
  if (engine.mode === 'multiplayer' && NAMEABLE_ANIMALS[target.classId] && !target.husbandryAnimal) {
    const trial = nameAnimal(target.classId, { ...(target.state || {}) }, value, namingCtx(engine));
    if (!trial.ok) {
      if (trial.reason !== 'unchanged') engine.toast(trial.reason, 2200);
      return false;
    }
    const asked = engine.query?.('sharedAnimalName', target, value, engine);
    if (asked) {
      lastAction = `naming:${target.classId}`;
      return true;
    }
  }
  const res = nameAnimal(target.classId, target.state || (target.state = {}), value, namingCtx(engine));
  if (!res.ok) {
    if (res.reason !== 'unchanged') engine.toast(res.reason, 2200);
    return false;
  }
  landName(engine, target, res.name);
  if (res.stripped) engine.toast(strippedNameNotice(res.name), 3200);
  return true;
}

/** A name landed (here, or the realtime server's go-ahead): the label, the bubble, the counter, the line. */
function landName(engine, target, name) {
  if (!name) return;
  target.label = namedAnimalLabel(target.classId, target.state);
  engine.say(target, `And they shall call me "${name}"`, 5000, { exact: true });
  emit(engine, `animals_named:${target.classId}`);
  engine.pushActivity(`You named a ${NAMEABLE_ANIMALS[target.classId]} "${name}".`);
  lastAction = `named:${target.classId}:${name}`;
  engine.setData('namedAnimal', `${target.classId}:${name}`);
  engine.save();
  publish(engine, true);
}

function namingCtx(engine) {
  return { learned: engine.learnedSkills, playerId: PLAYER_ID, nowS: Math.floor(now() / 1000), ownYard: atHerdHome(engine) };
}

/** askPlayer 'Name Me!' / 'Rename Me!' in the verb-menu card style. */
function openNameModal(engine, target, title) {
  closeNameModal();
  if (typeof document === 'undefined') return;
  const host = document.getElementById('verb-menu')?.parentElement || document.body;
  const wrap = document.createElement('div');
  wrap.className = 'verb-menu animal-name-modal';
  wrap.id = 'animal-name-modal';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.innerHTML = `
    <div class="verb-menu-card">
      <div class="verb-menu-head">
        <div class="verb-menu-title"></div>
        <button type="button" class="verb-menu-x" aria-label="Cancel">×</button>
      </div>
      <form style="padding:0.2rem 0.85rem 0.85rem;display:grid;gap:0.55rem">
        <label style="font-size:0.82rem;opacity:0.75">My new name:</label>
        <input type="text" maxlength="32" autocomplete="off" spellcheck="false" aria-describedby="animal-name-hint"
          style="font:inherit;padding:0.45rem 0.6rem;border:1px solid #d9ccb3;border-radius:8px;background:#fff" />
        <div id="animal-name-hint" class="animal-name-hint" aria-live="polite" hidden><span data-rule></span><span data-saved></span></div>
        <div style="display:flex;gap:0.5rem;justify-content:flex-end">
          <button type="button" data-cancel class="verb-choice prompt-btn">Cancel</button>
          <button type="submit" data-ok class="verb-choice prompt-btn prompt-ok">OK</button>
        </div>
      </form>
    </div>`;
  wrap.querySelector('.verb-menu-title').textContent = title;
  const input = wrap.querySelector('input');
  input.value = target.state?.userName || '';
  // #604: while you type, the characters a name drops are named and the name as it will be saved
  // shows (animal_naming.js: letters, numbers and spaces, and G1207's apostrophe, hyphen and
  // period); OK is off when no letter or number would be left.
  const hint = wrap.querySelector('.animal-name-hint');
  const okBtn = wrap.querySelector('[data-ok]');
  const showHint = () => {
    const h = animalNameHint(target.classId, input.value);
    hint.querySelector('[data-rule]').textContent = h.rule;
    hint.querySelector('[data-saved]').textContent = h.savedLine;
    hint.hidden = !h.rule && !h.savedLine;
    okBtn.disabled = !h.ok;
  };
  input.addEventListener('input', showHint);
  showHint();
  const cancel = () => closeNameModal();
  wrap.querySelector('.verb-menu-x').addEventListener('click', cancel);
  wrap.querySelector('[data-cancel]').addEventListener('click', cancel);
  wrap.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (okBtn.disabled) return;
    const value = input.value;
    closeNameModal();
    applyName(engine, target, value);
  });
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  });
  host.appendChild(wrap);
  nameModal = wrap;
  requestAnimationFrame(() => input.focus());
}

function closeNameModal() {
  if (nameModal?.parentElement) nameModal.parentElement.removeChild(nameModal);
  nameModal = null;
}

// —— Capture and release ——————————————————————————————————————————————

function rollFor(engine) {
  const forced = Number(engine.param('animalroll'));
  return Number.isFinite(forced) && engine.param('animalroll') !== null ? () => Math.min(0.999999, Math.max(0, forced)) : Math.random;
}

function capture(engine, target) {
  // G605: online a street Piggy's capture is the realtime server's: it takes the bait through the
  // ledger, rolls, and takes the Piggy off the street for everyone; the go-ahead replays this verb
  // with its roll (sharedVerbGrant), and the rest is this player's own, as in solo.
  const shared = engine.mode === 'multiplayer' && !target.husbandryAnimal && !extras.some((e) => e.target === target)
    && engine.query?.('sharedPiggy', target, engine) === true;
  const grant = shared ? engine.query?.('sharedVerbGrant', target, 'capture') : null;
  if (shared && !grant) {
    let check = captureVerbState({ inv: engine.inv, learned: engine.learnedSkills, energy: Number(engine.pc?.energy) || 0, streetTsid: engine.streetTsid, ownYard: ownsPlace(engine), depressing: isSadIn('npc_piggy', animalPlaceIsDepressing(engine)) });
    // No Pig Bait in the pack: the source's line (npc_piggy.js 536); the ledger checks it again.
    if (check.enabled && !((Number(engine.inv?.pig_bait) || 0) > 0)) {
      check = { enabled: false, reason: "The piggy ran away! You'll need something in your inventory with which to lure it." };
    }
    if (check.enabled === false) {
      engine.toast(check.reason, 2600);
      lastAction = 'capture:blocked';
      return;
    }
    if (engine.query?.('sharedObjectVerb', target, 'capture', engine)) {
      lastAction = 'capture:asked';
      return;
    }
  }
  let first = grant && Number.isFinite(grant.roll) ? grant.roll : null;
  const rng = first == null ? rollFor(engine) : () => {
    if (first == null) return Math.random();
    const r = first;
    first = null;
    return r;
  };
  const res = capturePiggy(target.state || {}, {
    pc: engine.pc,
    inv: engine.inv,
    learned: engine.learnedSkills,
    streetTsid: engine.streetTsid,
    ownYard: ownsPlace(engine),
    // A sad piggy is happy to be captured (439-444): somewhere depressing (and
    // then with no location cooldown, 383-386) or sulking from crowding (G64).
    sad: isSadIn('npc_piggy', animalPlaceIsDepressing(engine)) || animalCrowdSad(target),
    depressing: isSadIn('npc_piggy', animalPlaceIsDepressing(engine)),
    rng,
  });
  // npc_piggy.js 514-528: capture_failed carries the mood the failure cost; a capture says nothing with slugs.
  if (res.bubble) engine.say(target, res.bubble, 3500, !res.ok && res.attempted ? { slugs: slugsFromEffects({ mood: res.effects?.mood }) } : null);
  if (!res.ok) {
    if (res.attempted) {
      engine.pushActivity({
        base: 'The Piggy got away (used 1 Pig Bait)',
        effects: { energy: res.effects.energy, mood: res.effects.mood },
      });
      engine.playSound('PIGGY_SCOFFS', { volume: 0.6 });
      lastAction = 'capture:failed';
    } else {
      engine.toast(res.msg, 2600);
      lastAction = 'capture:blocked';
    }
    engine.updateHud();
    publish(engine, true);
    return;
  }
  engine.pushActivity({
    base: 'You captured a Piggy (used 1 Pig Bait)',
    effects: { energy: res.effects.energy, mood: res.effects.mood, xp: res.effects.xp },
  });
  engine.floatText(engine.player.x, engine.player.y - 100, '+1 Hog-tied Piggy', 0x7dcea0);
  emit(engine, res.counter);
  emit(engine, 'npc_piggy:capture');
  if (res.questCounter) emit(engine, 'npc_piggy:hogtie');
  const extra = extras.find((e) => e.target === target);
  if (extra) removeExtra(engine, extra);
  else if (grant) {
    // Gone for everyone until the next game day: the server's state says so (sharedPigGone).
    goneHidden.add(target);
    hideEcologyAnimal(engine, target);
  } else {
    target.state.capturedAt = now();
    hideEcologyAnimal(engine, target);
  }
  engine.playSound('ANIMAL_STICK', { volume: 0.5 });
  lastAction = 'capture:success';
  engine.updateHud();
  engine.save();
  publish(engine, true);
}

function releasePiggyHere(engine, { escaped = false } = {}) {
  const res = releaseHogtied(engine.inv, rollFor(engine));
  if (!res.ok) {
    engine.toast(res.msg, 2000);
    return false;
  }
  const x = (engine.player?.x || 200) + 40;
  const row = addExtraAnimal(engine, 'npc_piggy', x, { ...(res.kinship || {}), ...(res.name ? { userName: res.name, namer: PLAYER_ID } : {}) });
  row.state.mood = 0;
  const entity = extras.find((e) => e.row === row);
  // onReleased: somewhere depressing the piggy goes straight to sadness instead.
  if (entity && !escaped && !animalPlaceIsDepressing(engine)) engine.say(entity.target, res.bubble, 3500);
  // onContainerItemAdded: the other piggies here check the crowd (G64).
  animalCrowdChanged(engine, 'npc_piggy', { exclude: entity?.target });
  engine.pushActivity(escaped ? HERDKEEPING.escapeLine : 'You released the Piggy.');
  lastAction = escaped ? 'hogtie:escaped' : 'hogtie:released';
  engine.updateHud();
  engine.save();
  publish(engine, true);
  return true;
}

// —— Set free (G284) ——————————————————————————————————————————————————————

/**
 * verbs.set_free's handler (npc_chicken.js 391-414, npc_butterfly.js
 * 353-370): a modal OK / Cancel prompt; OK runs modal_callback.
 */
function askSetFree(engine, target) {
  const name = target.state?.userName || '';
  engine.scriptedDialogue({
    title: null,
    kicker: null,
    beats: [{ text: setFreePrompt(target.classId, name), response: SET_FREE.ok }],
    cancelable: true,
    primaryLabel: SET_FREE.ok,
    cancelLabel: SET_FREE.cancel,
    card: { art: artOfClass(target.classId) },
    onComplete: () => setFreeNow(engine, target),
    onCancel: () => {
      lastAction = `set_free:cancel:${target.classId}`;
      publish(engine, true);
    },
  });
  lastAction = `set_free:ask:${target.classId}`;
  publish(engine, true);
}

/**
 * modal_callback 'ok' (npc_chicken.js 948-971, npc_butterfly.js 985-1010):
 * +20 mood (the metabolic gate) and -5 energy, the set_free_in_pol line with
 * those slugs, smoke_puff following the animal (delay 2.5 s, delta_y 95 from
 * its display top, 1.5 s), and at 3 s freeChicken / freeButterfly: the
 * activity line and apiDelete. The slot row goes at once, so a reload
 * cannot bring it back.
 */
function setFreeNow(engine, target) {
  const spr = target?.sprite;
  if (!spr || spr.destroyed || !(engine.interactables || []).includes(target) || target._setFree) return false;
  target._setFree = true;
  const cls = target.classId;
  const name = target.state?.userName || '';
  const res = applySetFree(cls, engine.pc);
  engine.updateHud();
  engine.say(target, res.line, 4000, { slugs: { mood: res.slugs.mood, energy: res.slugs.energy } });
  let last = itemstackOverlayPoint(spr.x, displayTopOf(spr), { dy: SET_FREE.puff.deltaY });
  playSheetOverlay(engine.PIXI, SET_FREE.puff.overlay, {
    layer: engine.fxLayer || engine.entityLayer,
    at: () => {
      if (!spr.destroyed) last = itemstackOverlayPoint(spr.x, displayTopOf(spr), { dy: SET_FREE.puff.deltaY });
      return last;
    },
    delayMs: SET_FREE.puff.delayMs,
    durationMs: SET_FREE.puff.durationMs,
    loop: false,
    zIndex: 70,
  });
  const entity = extras.find((e) => e.target === target);
  const finish = entity ? vanishExtra(engine, entity) : null;
  const gen = generation;
  later(SET_FREE.freedMs, () => {
    engine.pushActivity(setFreeGoneLine(cls, name));
    if (gen !== generation) return;
    if (finish) finish();
    else {
      // Not one of this feature's rows: take it off the street all the same.
      spr.visible = false;
      engine.unregister(target);
    }
    if (!spr.destroyed) spr.visible = false;
    animalCrowdChanged(engine, cls, { exclude: target });
    lastAction = `set_free:gone:${cls}`;
    publish(engine, true);
  });
  lastAction = `set_free:ok:${cls}:mood=${res.slugs.mood}:energy=${res.slugs.energy}`;
  engine.save();
  publish(engine, true);
  return true;
}

// —— Pack-side babies ————————————————————————————————————————————————————

function babyTarget(engine, babyClass) {
  return {
    classId: babyClass,
    featureId: HUSBANDRY_FEATURE_ID,
    label: itemLabel(babyClass),
    packBaby: true,
  };
}

/** About each grown animal's height, for a puff raised before its sheet has loaded. */
const GROWN_H = Object.freeze({ npc_piggy: 75, npc_chicken: 62, npc_butterfly: 60 });

/**
 * I1403: a fed baby's grown animal on the street, in Tiny Speck's puff of smoke and its sound
 * (locations/location.js 2054-2070 createItemStackWithPoof).
 */
function growAnimal(engine, classId, x) {
  const row = addExtraAnimal(engine, classId, x);
  const grown = extras.find((e) => e.row === row);
  if (grown) {
    poofInSprite(engine.PIXI, { layer: engine.fxLayer || engine.entityLayer, sprite: grown.sprite, itemH: GROWN_H[classId], hangs: classId === 'npc_butterfly' });
    engine.playSound?.('PROTO_PUFF', { volume: 0.5 });
  }
  // onContainerItemAdded: the others of its class here check the crowd (G64).
  animalCrowdChanged(engine, classId, { exclude: grown?.target });
  return row;
}

/** I1419: piglet.js 256 and 268, one Activity line with its gain; the notice says the same words, so the log has them once. */
function sayGrown(engine, babyClass, xp) {
  const line = `You fed a ${itemLabel(babyClass)}. ${BABY_ANIMALS[babyClass].grewMsg}`;
  engine.pushActivity({ base: line, effects: { xp } });
  engine.toast(line, 2600);
}

function feedPackBaby(engine, babyClass, foodClass) {
  const res = feedBaby(babyClass, engine.inv, foodClass);
  if (!res.ok) {
    engine.toast(res.msg, 2400);
    return;
  }
  const xp = gainXp(engine, res.xp);
  emit(engine, `${babyClass}:feed`);
  if (res.grew) {
    const x = (engine.player?.x || 200) + 50;
    growAnimal(engine, res.grew, x);
    emit(engine, res.counter);
    sayGrown(engine, babyClass, xp);
    lastAction = `grew:${res.grew}`;
  } else {
    engine.pushActivity({ base: `${res.msg.replace(/\.$/, '')} (${res.fed}/${res.need})`, effects: { xp } });
    lastAction = `fed:${babyClass}:${res.fed}/${res.need}`;
  }
  engine.updateHud();
  engine.save();
  publish(engine, true);
}

// —— Ground-side babies (#1986: piglet/chick/caterpillar ok_states includes in_location) ——

function groundBabyClass(target) {
  if (!target || target.classId !== 'dropped_item') return '';
  if (target.state?.atticLocked) return '';
  const cls = String(target.state?.classTsid || '');
  if (!BABY_ANIMALS[cls]) return '';
  return Number(target.state?.count || 1) === 1 ? cls : '';
}

function groundBabyFedCount(target) {
  return Math.max(0, Math.floor(Number(target?.state?.fed) || 0));
}

function applyGroundBabyFeed(engine, babyClass, foodClass, fed, need, grew, x) {
  const baby = BABY_ANIMALS[babyClass];
  if (!baby) return;
  if (foodClass && (engine.inv?.[foodClass] || 0) > 0) {
    engine.inv[foodClass] -= 1;
    if (engine.inv[foodClass] <= 0) delete engine.inv[foodClass];
  }
  const xp = gainXp(engine, baby.xpPerFeed || 2);
  emit(engine, `${babyClass}:feed`);
  if (grew) {
    const atX = Number.isFinite(Number(x)) ? Number(x) : (engine.player?.x || 200) + 50;
    growAnimal(engine, baby.growsInto, atX);
    emit(engine, `animals_grown:${babyClass}`);
    sayGrown(engine, babyClass, xp);
    lastAction = `grew:${baby.growsInto}`;
  } else {
    const feedMsg = (baby.feedMsg || `You fed the ${itemLabel(babyClass)}`).replace(/\.$/, '');
    engine.pushActivity({ base: `${feedMsg} (${fed}/${need})`, effects: { xp } });
    lastAction = `fed:${babyClass}:${fed}/${need}`;
  }
  engine.updateHud();
  engine.save();
  publish(engine, true);
}

function runGroundBabyVerb(target, babyClass, verbId, engine) {
  const baby = BABY_ANIMALS[babyClass];
  if (!baby) return null;
  const sad = isSadIn(babyClass, animalPlaceIsDepressing(engine));
  if (baby.extraVerb && verbId === baby.extraVerb.id) {
    const v = sad && SAD_BABY[babyClass]?.extraVerb ? { ...baby.extraVerb, ...SAD_BABY[babyClass].extraVerb } : baby.extraVerb;
    const mood = shiftMetabolic(engine.pc, 'mood', v.mood);
    const energy = shiftMetabolic(engine.pc, 'energy', v.energy);
    engine.pushActivity({ base: v.msg, effects: { energy, mood } });
    emit(engine, `${babyClass}:${v.id}`);
    engine.updateHud();
    return true;
  }
  if (verbId === 'feed') {
    if (sad) {
      engine.toast(SAD_BABY[babyClass].feedReason, 2600);
      return true;
    }
    engine.openPicker(target, { id: 'feed', emptyMsg: baby.emptyMsg });
    return true;
  }
  if (typeof verbId === 'string' && verbId.startsWith('feed:')) {
    if (sad) {
      engine.toast(SAD_BABY[babyClass].feedReason, 2600);
      return true;
    }
    const foodClass = verbId.split(':')[1] || '';
    const valid = babyFoodOptions(babyClass, engine.inv || {}).some((o) => o.classTsid === foodClass);
    if (!valid || (engine.inv?.[foodClass] || 0) < 1) {
      engine.toast(baby.emptyMsg, 2400);
      return true;
    }
    if (target.state?.shared) {
      const sent = engine.query?.('sharedGroundFeedBaby', target.state.id, foodClass, engine);
      if (sent != null) return true;
    }
    const need = baby.feedsToGrow || 1;
    const fed = groundBabyFedCount(target) + 1;
    const grew = fed >= need;
    const x = Number(target.sprite?.x ?? target.state?.x ?? engine.player?.x ?? 200);
    if (grew) {
      engine.takeDroppedStack?.(target.state?.id);
    } else if (target.state) {
      target.state.fed = fed;
    }
    applyGroundBabyFeed(engine, babyClass, foodClass, fed, need, grew, x);
    return true;
  }
  return null;
}

// —— Incubation watch ————————————————————————————————————————————————————

/** I1407: the hatchling, in the pack already, flies there from `sprite` (giveIncubatedItem's createItemFromSource, npc_chicken.js 921); words where it can't. */
function flyHatchling(engine, { itemClass, count }, sprite) {
  const from = sprite && !sprite.destroyed ? sprite : engine.player;
  if (engine.flyToPack?.(itemClass, count, from)) return;
  engine.floatText(engine.player.x, engine.player.y - 100, `+${count} ${itemLabel(itemClass, count)}`, 0x7dcea0);
}

/** I1408: the Chicken walks over with the hatchling when you are not beside it (js/chicken-hand-over.js). False: it gives from where it is. */
function startGiving(engine, target, res) {
  const spr = target.sprite;
  if (!spr || spr.destroyed || target.yardVisit || target._ascending || spr._moodHold || spr._scareFlight || !mustWalk(spr, engine.player)) return false;
  if (animalCrowdSad(target) || engine.query?.('targetRooked', target, engine)) return false;
  // The walls that keep it in: one of yours keeps to the ground its own walk does.
  const own = extras.find((e) => e.target === target);
  const ground = own ? extraWalk(engine, own) : null;
  const wall = ground?.wall != null && spr.x < ground.wall ? ground.wall - YARD_WALL_GAP : Infinity;
  const side = own ? { lo: ground.worldLeft, hi: Math.min(ground.worldW, wall) } : sideOfWalls(engine, spr.x, spr.y);
  handOvers.set(target, { walk: startHandOver(spr), res, lo: side?.lo, hi: side?.hi });
  // The flag every Chicken mover already stands aside for (a scared one's flight sets it too).
  spr._scareFlight = true;
  return true;
}

function stepGiving(engine, dtMs) {
  for (const [target, give] of handOvers) {
    const { walk } = give;
    const spr = target.sprite;
    const hand = () => {
      if (!give.given) flyHatchling(engine, give.res, spr);
      give.given = true;
    };
    const gone = !spr || spr.destroyed;
    // Taken off its walk (scared into the air, struck by the Rook, its life over): whoever has it keeps it.
    if (gone || target._ascending || spr.x !== walk.x || spr.y !== walk.y || engine.query?.('targetRooked', target, engine)) {
      if (!gone && spr.x === walk.x && spr.y === walk.y) delete spr._scareFlight;
      hand();
      handOvers.delete(target);
      continue;
    }
    // You are at it (its menu, a verb): it gives now, and stays until you are done.
    const acting = Boolean(engine.actingOn?.(target));
    if (acting) hand();
    const event = acting ? '' : stepHandOver(walk, engine.player, dtMs, {
      floorAt: (x, y) => walkSurfaceY(engine.platforms, x, y, { up: 24, down: 24 }, isItemSolid),
      lo: give.lo,
      hi: give.hi,
    });
    spr.x = walk.x;
    spr.y = walk.y;
    chickenPose(engine.PIXI, engine.textures, spr, !acting && walk.moving ? 'walk' : 'stand');
    if (spr.loop) spr.animationSpeed = WALK_ANIMATION * (walk.moving ? 2 : 1);
    if (spr.scale) spr.scale.x = Math.abs(spr.baseScale ?? spr.scale.x) * walk.dir;
    if (event === 'give' && !give.given) {
      engine.say(target, handOverLine(engine.query?.('playerChatName', engine) || 'you'), HAND_OVER.lineMs);
      hand();
    }
    if (event === 'done') {
      if (spr.loop) spr.animationSpeed = WALK_ANIMATION;
      delete spr._scareFlight;
      handOvers.delete(target);
    }
  }
}

function watchIncubations(engine) {
  const t = now();
  const timing = incubationTiming(engine);
  for (const target of engine.interactables) {
    if (target.classId !== 'npc_chicken' || !target.state?.incubatingEgg) continue;
    const phase = incubationPhase(target.state, t, timing);
    const left = Math.max(0, Math.ceil((timing.completeMs - (t - target.state.incubationStartedAt)) / 1000));
    target.subtitle = `Incubating a ${itemLabel(target.state.incubatingEgg)} · ${left}s`;
    if (phase === 'halfway' && !target.state.incubationHalfwaySaid) {
      target.state.incubationHalfwaySaid = true;
      // npc_chicken.js 1071-1073 onIncubationHalfway: sendBubble(..., 10*1000). It was 6 s here.
      engine.say(target, INCUBATION.halfwayLine, 10000);
    }
    // Multiplayer: only the egg's owner hatches it (the server credits the hatchling to them).
    if (phase === 'complete' && !target.state.incubBy) {
      const res = hatchIncubation(target.state, engine.inv, { upgrades: engine.pc.imaginationUpgrades || [], rng: Math.random });
      if (!res.ok) continue;
      engine.say(target, res.bubble, 4000);
      // npc_chicken.js only plays HAPPY_CHICKEN on butter_up (195), never on incubation hatch.
      engine.playSound('ITEM_PICKUP', { volume: 0.45 });
      engine.pushActivity(`The Chicken hatched your ${itemLabel(res.egg)}: +${res.count} ${itemLabel(res.itemClass, res.count)}.`);
      if (res.count > 1) engine.pushActivity(INCUBATION.twinLine);
      emit(engine, res.counter);
      target.subtitle = animalStatusLabel('npc_chicken', target.state);
      lastAction = `hatched:${res.itemClass}`;
      // W147: ten of its life (npc_chicken.js 926). A shared Chicken's is the server's (sharedHatchAscends).
      if (!engine.query?.('sharedStreetAnimal', target, engine) && spendLife(engine, target, 'hatch')) ascendNow(engine, target, { verb: 'hatch' });
      engine.updateHud();
      // In the pack and the save now, whatever becomes of the walk (I1408).
      if (!startGiving(engine, target, res)) flyHatchling(engine, res, target.sprite);
      engine.save();
      publish(engine, true);
    }
  }
}

// —— QA demos ————————————————————————————————————————————————————————————

function later(ms, fn) {
  demoTimers.push(setTimeout(fn, ms));
}

/** Poll (every 500 ms, up to 60 s) until `test()` returns something, then run `fn(it)`. */
function whenReady(test, fn, tries = 120) {
  const it = test();
  if (it) fn(it);
  else if (tries > 0) later(500, () => whenReady(test, fn, tries - 1));
}

function nearest(engine, classId) {
  const p = engine.player;
  return engine.interactables
    .filter((t) => t.classId === classId && t.sprite && !t.sprite.destroyed && t.sprite.visible !== false)
    .sort((a, b) => Math.abs(a.sprite.x - p.x) - Math.abs(b.sprite.x - p.x))[0] || null;
}

function standBeside(engine, target, dx = -60) {
  const p = engine.player;
  if (!p || !target?.sprite) return;
  const left = Number(engine.worldLeft) || 0;
  p.x = Math.max(left + 40, Math.min(engine.worldW - 40, target.sprite.x + dx));
  p.y = surfaceAt(engine, p.x, target.sprite.y);
  p.vx = 0;
  p.vy = 0;
  engine.snapCamera?.();
}

function grant(engine, skills = [], items = {}) {
  for (const id of skills) if (!engine.learnedSkills.includes(id)) engine.grantSkill(id);
  for (const [id, n] of Object.entries(items)) engine.inv[id] = Math.max(engine.inv[id] || 0, n);
  engine.updateHud();
}

/** Drive the real Feed what? / how many picker through the DOM. */
function pickInPicker(classTsid, count, done) {
  later(900, () => {
    const btn = document.querySelector(`#feed-picker-grid .feed-picker-choice[data-food="${classTsid}"]`);
    if (!btn) {
      lastAction = `demo:no-choice:${classTsid}`;
      return;
    }
    btn.click();
    later(700, () => {
      const input = document.getElementById('feed-picker-qty-input');
      if (input && !document.getElementById('feed-picker-qty')?.hidden) {
        input.value = String(count);
        input.dispatchEvent(new Event('change'));
        if (engine_ref?.param('animalautoplay') === 'picker') return; // hold on the count step
        later(500, () => {
          document.getElementById('feed-picker-qty-go')?.click();
          if (done) later(400, done);
        });
      } else if (done) later(400, done);
    });
  });
}

/** The engine the running QA demo drives (pickInPicker reads its params). */
let engine_ref = null;

function setupDemo(engine) {
  if (demoUsed) return;
  const mode = String(engine.param('animaldemo') || '');
  if (!['batterfly', 'plop', 'incubate', 'name', 'herd', 'remote', 'sad', 'starve', 'crowd', 'setfree', 'ascend'].includes(mode)) return;
  if ((mode === 'remote' || mode === 'setfree') && !onHomeStreet(engine)) return; // waits for the home street
  // The yard crowd waits for home (&homedemo=interior: for the house and its back yard, lane yardcrowd).
  if (mode === 'crowd' && engine.param('homedemo') && engine.streetTsid !== (engine.param('homedemo') === 'interior' ? HOUSE_TSID : YARD_TSID)) return;
  if (mode === 'ascend' && engine.param('homedemo') && !onHomeStreet(engine)) return;
  demoUsed = true;
  demoMode = mode;
  engine_ref = engine;
  const auto = engine.param('animalautoplay');
  const p = engine.player;

  if (mode === 'batterfly') {
    grant(engine, [], { meat: 10, cherry: 20 });
    let entity = batterflies[0];
    if (!entity) {
      const x = Math.min(engine.worldW - 160, (p?.x || 300) + 150);
      const s = slot(engine);
      s.batterflies['batterfly:demo'] ||= {};
      entity = buildBatterfly(engine, 'batterfly:demo', x, p?.y, s.batterflies['batterfly:demo']);
    }
    entity.baseX = Math.min(engine.worldW - 160, (p?.x || 300) + 150);
    entity.baseY = surfaceAt(engine, entity.baseX) - 110;
    // The demo keeps it hovering beside the player instead of flying off across the street.
    entity.hover = { x: entity.baseX, y: entity.baseY };
    if (!auto) return;
    later(2200, () => {
      engine.openPicker(entity.target, { id: 'feed' });
      pickInPicker('meat', 10, () => {
        later(1200, () => {
          const pile = piles.find((pl) => pl.kind === 'guano');
          if (pile && auto !== 'hold') heliPick(engine, pile);
        });
      });
    });
    return;
  }

  if (mode === 'plop') {
    grant(engine, [], { potato: 9, pumpkin: 1 });
    const piggy = nearest(engine, 'npc_piggy');
    if (!piggy) return;
    standBeside(engine, piggy);
    if (!auto) return;
    later(2200, () => {
      engine.openPicker(piggy, { id: 'feed' });
      pickInPicker('potato', 9, () => {
        if (auto === 'hold') return;
        whenReady(() => piles.find((pl) => pl.kind === 'plop'), (pile) => later(1500, () => {
          if (piles.includes(pile)) examine(engine, pile);
        }));
      });
    });
    return;
  }

  if (mode === 'incubate') {
    grant(engine, [INCUBATION.skill], { butterfly_egg: 1, chicken_egg: 1, tiny_bubble: 3, grain: 12 });
    const chicken = nearest(engine, 'npc_chicken');
    if (!chicken) return;
    standBeside(engine, chicken);
    if (!auto) return;
    later(2200, () => {
      engine.openPicker(chicken, { id: 'incubate', picker: 'incubate' });
      pickInPicker('butterfly_egg', 1, () => {
        if (auto === 'hatch') return;
        whenReady(() => (engine.inv.caterpillar || 0) > 0, () => later(1500, () => {
          engine.openPicker(babyTarget(engine, 'caterpillar'), { id: 'feed' });
          pickInPicker('tiny_bubble', 1);
        }));
      });
    });
    return;
  }

  if (mode === 'name') {
    grant(engine, ['animalkinship_1', 'animalkinship_2', 'animalkinship_3', 'animalkinship_4', 'animalkinship_5']);
    const piggy = nearest(engine, 'npc_piggy');
    if (!piggy) return;
    standBeside(engine, piggy);
    if (!auto) return;
    later(2200, () => {
      openNameModal(engine, piggy, 'Name Me!');
      later(600, () => {
        const input = document.querySelector('#animal-name-modal input');
        if (!input) return;
        input.value = 'Wilbur';
        later(400, () => document.querySelector('#animal-name-modal form')?.requestSubmit());
      });
    });
    return;
  }

  if (mode === 'herd') {
    grant(engine, [HERDKEEPING.skill], { pig_bait: 3 });
    topUpMetabolic(engine.pc, 'energy', 60);
    const piggy = nearest(engine, 'npc_piggy');
    if (!piggy) return;
    standBeside(engine, piggy);
    if (!auto) return;
    later(2200, () => {
      capture(engine, piggy);
      if (auto === 'capture') return;
      later(2500, () => releasePiggyHere(engine));
    });
    return;
  }

  if (mode === 'sad') {
    // A Hog-tied Piggy released here, and a Piglet in the pack (the animal-mood feature's QA).
    grant(engine, [HERDKEEPING.skill, 'animalkinship_1', 'animalkinship_2', 'animalkinship_3', 'animalkinship_4', 'animalkinship_5'], { hogtied_piggy: 1, piglet: 1, potato: 3 });
    later(1200, () => releasePiggyHere(engine));
    return;
  }

  if (mode === 'starve') {
    // G63 QA: release a Hog-tied Piggy here (so it is yours), starving, with
    // its next twice-daily tick 3 s away; &animaldeathroll=0 makes it die.
    grant(engine, [HERDKEEPING.skill], { hogtied_piggy: 1 });
    later(1200, () => {
      if (!releasePiggyHere(engine)) return;
      const row = slot(engine).animals.at(-1);
      if (!row) return;
      Object.assign(row.state, { hunger: 10, croaking: true, mood: 1, hungerAt: now() + 3000 });
      const entity = extras.find((e) => e.row === row);
      if (entity) {
        // Out from under the avatar (and the start street's Jack-O-Lantern) so the remains read in a screenshot.
        const x = Math.min(engine.worldW - 120, row.x + 260);
        row.x = x;
        row.homeX = x;
        entity.sprite.x = x;
        entity.target.subtitle = animalStatusLabel('npc_piggy', row.state);
      }
      lastAction = 'starve:released';
      publish(engine, true);
    });
    return;
  }

  if (mode === 'crowd') {
    // G64 QA: fill this street (or, with &homedemo=home, your home street; =interior, your back yard)
    // to its crowding limit with released animals, then every one of the class checks.
    // &animalcrowdn=N releases exactly N in all instead (lane yardcrowd: 6 Chickens in the back yard).
    const cls = ['npc_chicken', 'npc_butterfly'].includes(engine.param('animalcrowdclass')) ? engine.param('animalcrowdclass') : 'npc_piggy';
    const card = engine.param('animalcard');
    if (ownsPlace(engine) && (card === '1' || card === '2')) {
      const ups = (engine.pc.imaginationUpgrades ||= []);
      for (const id of card === '2' ? ['herdkeeping_animal_sadness_1', 'herdkeeping_animal_sadness_2'] : ['herdkeeping_animal_sadness_1']) {
        if (!ups.includes(id)) ups.push(id);
      }
    }
    later(1500, () => {
      const max = crowdLimit(engine, cls);
      const have = engine.interactables.filter((t) => t.classId === cls && !t.featureId && t.sprite?.visible !== false).length;
      const over = Math.max(0, Math.floor(Number(engine.param('animalcrowdover')) || 0));
      const exact = engine.param('animalcrowdn');
      const add = Math.max(0, Math.min(60, exact != null ? Math.floor(Number(exact) || 0) - have : max - have + over));
      const px = engine.player?.x || 400;
      const span = Math.min(900, Math.max(300, add * 40));
      const left = Number(engine.worldLeft) || 0;
      for (let i = 0; i < add; i += 1) {
        const x = Math.max(left + 60, Math.min(engine.worldW - 60, px - span / 2 + (span * (i + 0.5)) / Math.max(1, add)));
        addExtraAnimal(engine, cls, x);
      }
      lastAction = `crowd:${cls}:${have + add}/${max}`;
      engine.save();
      // Every animal of the class checks once (the demo skips the one-by-one arrivals).
      animalCrowdChanged(engine, cls);
      publish(engine, true);
    });
    return;
  }

  if (mode === 'ascend') {
    // W147 QA: one of yours at home (&homedemo=home), else the street's nearest, one use from its end.
    const cls = engine.param('animalascend') === 'butterfly' ? 'npc_butterfly' : 'npc_chicken';
    grant(engine, Array.from({ length: 6 }, (_, i) => `animalkinship_${i + 1}`));
    topUpMetabolic(engine.pc, 'energy', 60);
    if (atHerdHome(engine)) addExtraAnimal(engine, cls, (p?.x || 300) + 110);
    const target = atHerdHome(engine) ? extras.at(-1)?.target : nearest(engine, cls);
    if (!target) return;
    standBeside(engine, target);
    if (auto) later(2200, () => engine.executeVerb?.(target, cls === 'npc_chicken' ? 'squeeze' : 'milk'));
    return;
  }

  if (mode === 'setfree') {
    // G284: a Chicken and a Butterfly of yours beside you in the yard, Herdkeeping known.
    grant(engine, [HERDKEEPING.skill]);
    const x = p?.x || 300;
    const rows = [addExtraAnimal(engine, 'npc_chicken', x + 110), addExtraAnimal(engine, 'npc_butterfly', x + 200)];
    engine.save();
    publish(engine, true);
    if (!auto) return;
    const row = auto === 'butterfly' ? rows[1] : rows[0];
    later(1500, () => {
      const entity = extras.find((e) => e.row === row);
      if (entity) askSetFree(engine, entity.target);
      later(1200, () => document.querySelector('#quest-dialogue:not([hidden]) #quest-dialogue-next')?.click());
    });
    return;
  }

  if (mode === 'remote') {
    grant(engine, [HERDKEEPING.skill, REMOTE_SKILL], { potato: 30 });
    // #2073 QA: &animalstickcard=1 learns the three stick cards, so the Pig Stick shows change radius (its bubble).
    if (engine.param('animalstickcard') === '1') {
      const ups = (engine.pc.imaginationUpgrades ||= []);
      for (const def of Object.values(MAGIC_STICKS)) if (!ups.includes(def.upgrade)) ups.push(def.upgrade);
    }
    const yard = yardSlot(engine);
    const t = now();
    if (!yard.machines.length) {
      const back = 40 * 60 * 60 * 1000; // pretend we left 40 hours ago
      // Machines to the right of the house, the herd around a Pig Stick in front of it.
      const right = engine.worldW - 120;
      const stickX = Math.round(right - 420);
      for (const [i, cls] of ['npc_piggy', 'npc_piggy', 'npc_piggy', 'npc_butterfly', 'npc_butterfly'].entries()) {
        const row = addExtraAnimal(engine, cls, stickX - 120 + i * 60, {}, YARD_TSID);
        row.state.hunger = 1;
        row.state.hungerAt = t - back + 2 * 60 * 60 * 1000;
      }
      yard.sticks.push({ classTsid: 'magic_pig_stick', x: stickX, distance: STICK_DISTANCE });
      const collector = createMachine('meat_collector', right - 150, t - back);
      const milker = createMachine('butterfly_milker', right - 75, t - back);
      const feeder = createMachine('piggy_feeder', right, t - back);
      feeder.inside = 40;
      yard.machines.push(collector, milker, feeder);
      for (const m of yard.machines) m.nextAt = t - back + 20 * 60 * 1000;
      if (engine.param('animalyard') === 'stacked') {
        // Ticket 99 QA: the reporter's yard as a save from before kept it: 3 Piggies by the Pig
        // Stick, 4 more Butterflies (6 in all) by a Butterfly Stick and 3 Chickens, each class on one
        // spot with no spot of its own (js/yard-wander.js spreads them on load).
        for (const cls of ['npc_butterfly', 'npc_butterfly', 'npc_butterfly', 'npc_butterfly', 'npc_chicken', 'npc_chicken', 'npc_chicken']) {
          addExtraAnimal(engine, cls, stickX, {}, YARD_TSID);
        }
        yard.sticks.push({ classTsid: 'magic_butterfly_stick', x: stickX - 200, distance: STICK_DISTANCE });
        for (const row of yard.animals) {
          row.x = row.classId === 'npc_piggy' ? stickX - 240 : row.classId === 'npc_butterfly' ? stickX - 200 : stickX + 150;
          delete row.homeX;
        }
      }
      if (engine.param('animalyardfood') === '1') {
        // G64 QA: 3 Potatoes on the yard ground and a fruiting Fruit Tree in
        // the yard's first Patch plot (a fixture: drawn only where the yard
        // has a Patch) for the hungry herd to find while "away".
        engine.dropWorldStack('potato', 3, Math.round(stickX + 60), surfaceAt(engine, stickX + 60));
        const soil = engine.streetSlot('patches', YARD_TSID);
        soil.plots ||= {};
        soil.plots['patch:0'] ||= {
          classTsid: 'patch',
          kind: 'patch',
          stage: 'tree',
          since: t - back,
          tree: { classId: 'trant_fruit', state: { classTsid: 'trant_fruit', maturity: 6, health: 7, fruitCount: 5 }, grownAt: t - back, lastCycleAt: t - back, resetAt: t },
        };
      }
      // Rebuild the yard with the seeded objects (replaying the 40 hours),
      // then run this demo again for the autoplay half.
      clearEntities(engine);
      spawnedFor = null;
      demoUsed = false;
      return;
    }
    const stick = placed.find((pl) => pl.kind === 'stick');
    if (stick) standBeside(engine, stick, 120);
    if (!auto || auto === 'hold') return;
    later(2400, () => {
      const collector = placed.find((pl) => pl.row.classTsid === 'meat_collector');
      if (collector) collect(engine, collector);
      later(1200, () => {
        const milker = placed.find((pl) => pl.row.classTsid === 'butterfly_milker');
        if (milker) collect(engine, milker);
      });
    });
  }
}

// —— Verb handlers ——————————————————————————————————————————————————————

/** A picked up pile, in the pack already, flies there from where it lay; words over you where it can't. */
function flyPile(engine, kind, n, spot) {
  engine.refreshPack?.();
  flyOrFloat(engine, [[kind, n]], spot, () => engine.floatText(engine.player.x, engine.player.y - 90, `+${n} ${itemLabel(kind, n)}`, 0x7dcea0));
}

function heliPick(engine, pile) {
  const spot = pile.sprite && !pile.sprite.destroyed ? { x: pile.sprite.x, y: pile.sprite.y } : null;
  const want = pile.kind === 'guano' ? pile.row.count : 1;
  if (packPickupRefused(engine, { cls: pile.kind, count: want })) return;
  // takeable_pickup 84-93: a part that fits is taken, the rest of the pile stays down.
  const n = Math.min(want, packPickupRoom(engine, { cls: pile.kind, count: want }));
  if (pile.kind === 'plop') {
    // The pack keeps each plop's hidden seeds in a FIFO beside the count.
    reconcilePackPlops(engine.inv);
    husbandryPack().plops.push({ seedClass: pile.row.seedClass, seedCount: pile.row.seedCount });
    engine.inv.plop = (engine.inv.plop || 0) + 1;
  } else {
    engine.inv.guano = (engine.inv.guano || 0) + n;
  }
  if (n < want) {
    pile.row.count = want - n;
    buildPile(engine, 'guano', pile.row);
  } else removePile(engine, pile);
  flyPile(engine, pile.kind, n, spot);
  engine.pushActivity(`You picked up ${n} ${itemLabel(pile.kind, n)}.`);
  emit(engine, `${pile.kind}:pickup`, n);
  lastAction = `pickup:${pile.kind}:${n}`;
  engine.updateHud();
  engine.save();
  publish(engine, true);
}

function examine(engine, pile) {
  const res = examinePlop(pile.row);
  engine.inv[res.seedClass] = (engine.inv[res.seedClass] || 0) + res.seedCount;
  removePile(engine, pile);
  engine.pushActivity(res.msg);
  engine.toast(res.msg, 2600);
  emit(engine, 'plop:inspect');
  emit(engine, 'plop:examine');
  lastAction = `examine:${res.seedClass}:${res.seedCount}`;
  engine.updateHud();
  engine.save();
  publish(engine, true);
}

function sniff(engine, where) {
  const lost = Math.min(engine.pc.energy || 0, PLOP.sniffEnergy);
  loseEnergy(engine.pc, lost); // G289 loss gate (inc_metabolics.js 108-122)
  const xp = gainXp(engine, PLOP.sniffXp);
  engine.pushActivity({ base: PLOP.sniffMsg, effects: { energy: -lost, xp } });
  // #1033: Glitch sent the line as an activity the player saw (plop.js 196-197); on screen like Examine.
  engine.toast(PLOP.sniffMsg, 2600);
  emit(engine, 'plop:sniff');
  lastAction = `sniff:${where}`;
  engine.updateHud();
}

function taste(engine, where) {
  engine.pushActivity(PLOP.tasteMsg);
  engine.toast(PLOP.tasteMsg, 4200);
  lastAction = `taste:${where}`;
}

function collect(engine, entity) {
  const res = collectMachine(entity.row, engine.inv, engine.learnedSkills);
  if (!res.ok) {
    engine.toast(res.msg, 2200);
    return;
  }
  engine.pushActivity(res.msg);
  engine.refreshPack?.();
  flyOrFloat(engine, [[res.item, res.count]], entity.sprite, () => engine.floatText(entity.sprite.x, entity.sprite.y - 90, `+${res.count} ${itemLabel(res.item, res.count)}`, 0x7dcea0));
  emit(engine, `${entity.row.classTsid}:collect`);
  emit(engine, res.questCounter, res.count);
  engine.playSound('COLLECT', { volume: 0.6 });
  entity.target.label = machineLabel(entity.row);
  lastAction = `collect:${entity.row.classTsid}:${res.count}`;
  engine.updateHud();
  engine.save();
  publish(engine, true);
}

function pickupPlaced(engine, entity) {
  if (packPickupRefused(engine, entity.row.classTsid)) return;
  const s = slot(engine);
  if (entity.kind === 'stick') s.sticks = s.sticks.filter((k) => k !== entity.row);
  else {
    if (entity.row.inside && REMOTE_MACHINES[entity.row.classTsid].output) {
      engine.toast('Collect what is inside first.', 2000);
      return;
    }
    if (entity.row.classTsid === 'piggy_feeder' && entity.row.inside) {
      engine.toast('Empty the feeder first: your piggies will finish it.', 2200);
      return;
    }
    s.machines = s.machines.filter((m) => m !== entity.row);
  }
  engine.inv[entity.row.classTsid] = (engine.inv[entity.row.classTsid] || 0) + 1;
  placed = placed.filter((p) => p !== entity);
  engine.unregister(entity.target);
  engine.pushActivity(`You picked up the ${itemLabel(entity.row.classTsid)}.`);
  engine.updateHud();
  engine.save();
  publish(engine, true);
}

/**
 * Sets one stick or machine down at `atX` (Decoration Mode's drop point) or beside you, in the home
 * location you stand in. Returns false (with the refusal shown) where it cannot go.
 */
function placeHere(engine, classTsid, atX = null, atY = null) {
  const s = slot(engine);
  const x = Math.round(Number.isFinite(atX) ? atX : (engine.player?.x || 200) + 30);
  const y = Math.round(surfaceAt(engine, x, Number.isFinite(atY) ? atY : engine.player?.y));
  if (MAGIC_STICKS[classTsid]) {
    const gate = stickPlaceState(classTsid, { learned: engine.learnedSkills, ownYard: atHerdHome(engine), placed: s.sticks });
    if (!gate.enabled) {
      engine.toast(gate.reason, 2600);
      return false;
    }
    engine.inv[classTsid] -= 1;
    const row = { classTsid, x, y, distance: STICK_DISTANCE, ...floorTag(engine) };
    s.sticks.push(row);
    buildPlaced(engine, 'stick', row);
    engine.playSound('ANIMAL_STICK', { volume: 0.6 });
  } else {
    const def = REMOTE_MACHINES[classTsid];
    if (!atHerdHome(engine)) {
      engine.toast(def.inoperable, 3000);
      return false;
    }
    engine.inv[classTsid] -= 1;
    const row = { ...createMachine(classTsid, x, now()), y, ...floorTag(engine) };
    s.machines.push(row);
    buildPlaced(engine, 'machine', row);
    // butterfly_milker.js 80-83 says milkers, meat_collector.js 80-83 collectors; piggy_feeder.js never warns.
    // Counted in this location (this.container.find_items), as Glitch: the whole house, every floor.
    const warn = machineCrowdWarning(classTsid, s.machines.filter((m) => m.classTsid === classTsid).length);
    if (warn) engine.pushActivity(warn);
  }
  engine.pushActivity(`You placed the ${itemLabel(classTsid)}.`);
  lastAction = `placed:${classTsid}`;
  engine.updateHud();
  engine.save();
  publish(engine, true);
  return true;
}

// —— Publishing ——————————————————————————————————————————————————————————

function publish(engine, force = false) {
  const t = now();
  if (!force && t < publishAt) return;
  publishAt = t + 400;
  const s = slot(engine);
  const yard = yardSlot(engine);
  engine.setData('husbandryDemo', demoMode);
  engine.setData('husbandryLast', lastAction);
  engine.setData('batterflyCount', String(batterflies.length));
  engine.setData('batterflyStreetCount', String(batterflyCountForStreet(engine.street || {})));
  engine.setData('guanoOnStreet', String(guanoOnStreet(engine)));
  // Online: the street's shared piles as this page draws them (batterfly:0=3,batterfly:1=1) and who keeps the hourly Guano.
  engine.setData('guanoShared', [...sharedPiles.values()].map((p) => `${p.key}=${p.count}`).sort().join(','));
  const sharing = batterflies.length ? guanoSharing(engine) : false;
  engine.setData('guanoKeeper', sharing === null ? 'waiting' : sharing ? `server:${sharing.since}` : 'page');
  engine.setData('plopsOnStreet', String(onFloor(engine, s.plops).length));
  engine.setData('pendingPlops', String(pendingPlopCount()));
  engine.setData('packPlops', String(engine.inv.plop || 0));
  engine.setData('extraAnimals', onFloor(engine, s.animals).map((a) => `${a.classId}${a.state?.userName ? `:${a.state.userName}` : ''}`).join(','));
  // Ticket 99 QA: where each is drawn now (id@x,y), a few times a second.
  engine.setData('husbandryDrawn', husbandryDrawnRows(engine.interactables).join(' '));
  engine.setData('extraWalks', extras.map((e) => `${e.row.id}:${e.row.classId}@${Math.round(e.sprite?.x ?? e.row.x)},${Math.round(e.sprite?.y ?? 0)}`).join(' '));
  engine.setData('yardMachines', yard.machines.map((m) => `${m.classTsid}=${m.inside || 0}`).join(','));
  engine.setData('yardSticks', yard.sticks.map((k) => `${k.classTsid}@${k.x}`).join(','));
  // Every home location's machines and sticks (place:class=inside or place:class@x), the place you stand in or not.
  // herd[/floor]:class=inside, the Tower's as RH_HOME_TOWER.
  const fl = (r) => (rowFloor(r) ? `/${rowFloor(r)}` : '');
  engine.setData('herdMachines', herdPlaces(engine).flatMap((k) => slot(engine, k).machines.map((m) => `${k}${fl(m)}:${m.classTsid}=${m.inside || 0}`)).join(','));
  engine.setData('herdSticks', herdPlaces(engine).flatMap((k) => slot(engine, k).sticks.map((m) => `${k}${fl(m)}:${m.classTsid}@${m.x}`)).join(','));
  engine.setData('herdPlace', herdHomeKey(engine));
  engine.setData('hogtied', String(engine.inv.hogtied_piggy || 0));
  engine.setData('husbandryFlags', [...questFlags].join(','));
  engine.setData('starvedPiggies', String(starvedCount));
  engine.setData('yardStarved', String(yard.starved.length));
  engine.setData('yardSelfFed', `stack:${yardSelfFed.stack || 0},trant:${yardSelfFed.trant || 0}`);
  const chicken = engine.interactables.find((t2) => t2.classId === 'npc_chicken' && t2.state?.incubatingEgg);
  engine.setData('incubation', chicken ? `${chicken.state.incubatingEgg}:${incubationPhase(chicken.state, t, incubationTiming(engine))}` : '');
  engine.setData('packBabies', ['chick', 'piglet', 'caterpillar'].map((id) => `${id}=${engine.inv[id] || 0}`).join(','));
}

function clearEntities(engine) {
  for (const list of [batterflies, piles, extras, placed, [...sharedPiles.values()]]) {
    for (const e of list) if (e.target) engine.unregister(e.target);
  }
  batterflies = [];
  piles = [];
  sharedPiles = new Map();
  extras = [];
  placed = [];
  placedFor = null;
}

// ---------------------------------------------------------------------------
// Feature
// ---------------------------------------------------------------------------

export const animalHusbandryFeature = {
  id: HUSBANDRY_FEATURE_ID,

  init(engine) {
    loader = createSheetLoader(engine.PIXI);
    ensureHusbandryItems();
    loader.loadAll(Object.values(BATTERFLY_SHEETS));
  },

  placementGroups(population, street) {
    if (!street?.tsid) return [];
    return batterflyPlacementGroups(street);
  },

  /** #478: the loading card's Home to: before the street is built: its Batterflies. */
  homeToTargets(street) {
    return Array.from({ length: batterflyCountForStreet(street || {}) }, () => ({ classId: BATTERFLY_ID }));
  },

  /**
   * #579: the built street's Home to: counts its Batterflies and the animals left on it before
   * onTick spawns them (they wait for their sheets, so the card's list, built with the street, left
   * them out and replaced the early list that had them; location.js getLoadingInfo counts every
   * item on the street). Once spawned they are targets and this says nothing.
   */
  pendingTargets(engine) {
    if (!engine?.streetTsid || spawnedFor === engine.streetTsid) return [];
    if (engine.transientInstance?.() && !atHerdHome(engine)) return [];
    const count = batterflyCountForStreet(engine.street || {});
    return husbandryPendingRows({
      batterflies: count,
      points: count ? engine.placement?.(BATTERFLY_GROUP) || [] : [],
      animals: onFloor(engine, slot(engine).animals),
    });
  },

  /**
   * A Chicken of yours bound to a Magic Chicken Stick (npc_chicken.js move_limits): scared, its
   * kick is smaller so it stays near the stick (fly 872-876; features/chicken-scare-feature.js).
   */
  chickenStickBound(target, engine) {
    if (target?.classId !== 'npc_chicken' || !extras.some((e) => e.target === target)) return null;
    return stickFor(engine, 'npc_chicken') ? true : null;
  },

  /**
   * #810: a Piggy of yours bound to a placed Magic Pig Stick: its move_limits ({ x, w }), which keep it
   * from food outside them (npc_piggy.js 1395-1406, 1417-1430, 1880-1910; js/animal-husbandry.js
   * insideStickWindow, read by animal-mood-feature).
   */
  piggyStickLimits(target, engine) {
    if (target?.classId !== 'npc_piggy' || !extras.some((e) => e.target === target)) return null;
    const stick = stickFor(engine, 'npc_piggy');
    return stick ? { x: Number(stick.x) || 0, w: Number(stick.distance) || STICK_DISTANCE } : null;
  },

  onStreetEnter(street, engine) {
    pendingEnter = true;
    spawnedFor = null;
    // B2: before the loading card counts the street's Piggies.
    if (engine) hideCapturedPiggies(engine);
  },

  /**
   * #1408: warn before leaving a street while Chickens are actively incubating your eggs.
   * Skips forced/system transitions (bypassFeatureGates, forceLeave, quiet) and same-street non-floor reloads.
   */
  incubationLeaveGuard(tsid, opts, engine) {
    if (!engine?.started) return null;
    if (opts?.forceLeave || opts?.bypassFeatureGates || opts?.quiet) return null;
    if (tsid && tsid === engine.streetTsid && !opts?.floorChange) return null;
    const eggs = activeOwnIncubations(engine.interactables);
    if (!eggs.length) return null;
    return { eggs, text: incubationLeavePromptText(eggs) };
  },

  onStreetClear(engine, opts = {}) {
    // #1408: leaving a street with your own eggs still incubating loses them (npc_chicken.js onPlayerExit);
    // preserve them on in-place home scene refreshes (decorate/cultivate), and otherwise reset immediately
    // and log/toast so eggs never disappear silently.
    inPlaceRebuild = opts?.inPlace === true;
    const lost = !inPlaceRebuild && engine?.started ? activeOwnIncubations(engine.interactables) : [];
    if (lost.length) {
      for (const target of engine.interactables || []) {
        if (target?.classId !== 'npc_chicken' || !target.state?.incubatingEgg || target.state.incubBy) continue;
        resetIncubation(target.state);
      }
      const line = incubationLostNotice(lost);
      if (line) {
        engine.pushActivity?.(line);
        engine.toast?.(line, 4800);
      }
      lastAction = 'incubation:lost';
      engine.save?.();
    }
    goneHidden.clear();
    generation += 1;
    batterflies = [];
    piles = [];
    sharedPiles = new Map();
    handOvers.clear();
    extras = [];
    placed = [];
    placedFor = null;
    spawnedFor = null;
    clearPlopQueues();
    closeNameModal();
  },

  onTick(dtMs, t, engine) {
    if (!engine.started || !loader) return;
    if (spawnedFor !== engine.streetTsid) {
      // Wait for the Batterfly sheets so the first frame is not blank.
      // #1006: `has` (known): lite mode loads it on its first draw, after the spawn.
      if (!loader.has(BATTERFLY_SHEETS.profile)) return;
      spawnStreet(engine);
    }
    for (const b of batterflies) stepBatterfly(engine, b, dtMs);
    for (const e of extras) stepExtra(engine, e, dtMs);
    if (handOvers.size) stepGiving(engine, dtMs);
    // Piggy Plop queue (doPlop every 5 s).
    for (const plop of drainPlops(now())) {
      const spr = plop.target?.sprite;
      if (!spr || spr.destroyed) continue;
      // G605: a street Piggy online plops for everyone: the realtime server places its Plops.
      if (engine.mode === 'multiplayer' && engine.query?.('sharedPiggy', plop.target, engine) === true) continue;
      const dir = spr.scale.x < 0 ? 1 : -1;
      dropPlop(engine, spr.x + dir * 30, plop.seedClass, plop.seedCount);
      engine.pushActivity(`The ${plop.target.state?.userName ? plop.target.state.userName : 'Piggy'} plopped on the ground!`);
      lastAction = `plopped:${plop.seedClass}:${plop.seedCount}`;
      engine.save();
    }
    const nowMs = now();
    if (nowMs >= incubationAt) {
      incubationAt = nowMs + 250;
      watchIncubations(engine);
    }
    if ((batterflies.length || sharedPiles.size) && nowMs >= sharedGuanoAt) {
      sharedGuanoAt = nowMs + 250;
      syncSharedPiles(engine);
    }
    if (nowMs >= hogtieAt) {
      hogtieAt = nowMs + 1000;
      const step = stepHogtie(engine.inv, nowMs);
      if (step.xp) {
        const xp = gainXp(engine, step.xp);
        engine.pushActivity({ base: HERDKEEPING.hogtieTickLine.replace(/!$/, ''), effects: { xp } });
        engine.updateHud();
      }
      if (step.escaped && !engine.transientInstance()) releasePiggyHere(engine, { escaped: true });
      // Passive guano while standing on a Batterfly street.
      ownHourlyGuano(engine, nowMs);
    }
    if (nowMs >= yardAt) {
      yardAt = nowMs + 5000;
      claimSharedHomeStacks(engine);
      advanceYardNow(engine);
    }
    publish(engine);
  },

  verbsFor(target, engine) {
    const cls = target.classId;
    if (cls === BATTERFLY_ID) {
      const options = listAnimalFeedOptions(BATTERFLY_ID, engine.inv);
      return [
        {
          id: 'feed',
          label: 'feed',
          sort: 66,
          tooltip: options.length ? `${BATTERFLY.feedTooltip} · ${options.length} eligible pack item${options.length === 1 ? '' : 's'}` : BATTERFLY.feedTooltip,
          enabled: options.length > 0,
          reason: options.length ? '' : BATTERFLY.noFoodMsg,
          durationMs: 0,
        },
        ...namingVerbs(BATTERFLY_ID, target.state || {}, namingCtx(engine)).map((v) => ({ ...v, durationMs: 0 })),
      ].sort((a, b) => a.sort - b.sort);
    }
    if (cls === 'guano') return [packPickupVerb(engine, 'guano', { id: 'pickup', label: 'pick up', sort: 55, tooltip: 'Put it in your pack', enabled: true, durationMs: 0 })];
    if (cls === 'plop') {
      return [
        { id: 'examine', label: 'examine', sort: 54, tooltip: PLOP.examineTooltip, enabled: true, durationMs: 0 },
        packPickupVerb(engine, 'plop', { id: 'pickup', label: 'pick up', sort: 55, tooltip: 'Put it in your pack', enabled: true, durationMs: 0 }),
        { id: 'sniff', label: 'sniff', sort: 53, tooltip: PLOP.sniffTooltip, enabled: true, energy: PLOP.sniffEnergy, durationMs: 0 },
        { id: 'taste', label: 'taste', sort: 52, tooltip: PLOP.tasteTooltip, enabled: true, durationMs: 0 },
      ].sort((a, b) => a.sort - b.sort);
    }
    if (MAGIC_STICKS[cls]) {
      const def = MAGIC_STICKS[cls];
      const out = [packPickupVerb(engine, cls, { id: 'pickup', label: 'pick up', sort: 55, tooltip: 'Put it in your pack', enabled: true, durationMs: 0 })];
      const entity = placed.find((p) => p.target === target);
      if (entity && (engine.pc.imaginationUpgrades || []).includes(def.upgrade)) {
        out.unshift({
          id: 'change_radius', label: 'change radius', sort: 50, tooltip: def.radiusTooltip, enabled: true, durationMs: 0,
          heading: stickRadiusAskText(entity.row),
          choices: stickRadiusChoices(entity.row, def.radiusTooltip),
          choose: (value) => setStickRadius(engine, entity, value),
        });
      }
      return out;
    }
    if (REMOTE_MACHINES[cls]) {
      const entity = placed.find((p) => p.target === target);
      const def = REMOTE_MACHINES[cls];
      const knows = engine.learnedSkills.includes(REMOTE_SKILL);
      const out = [];
      if (def.output) {
        out.push({
          id: 'collect',
          label: 'collect',
          sort: 54,
          tooltip: def.collectTooltip,
          enabled: knows && (entity?.row.inside || 0) > 0,
          reason: !knows ? "You don't know how to use this contraption." : "It's empty!",
          durationMs: 0,
        });
      } else {
        const foods = listAnimalFeedOptions('piggy_feeder', engine.inv);
        out.push({
          id: 'deposit',
          label: 'deposit',
          sort: 53,
          tooltip: `${def.depositTooltip} · ${entity?.row.inside || 0}/${def.capacity}`,
          enabled: knows && foods.length > 0 && (entity?.row.inside || 0) < def.capacity,
          reason: !knows ? 'You need to know Remote Herdkeeping to use this' : (entity?.row.inside || 0) >= def.capacity ? FEEDER_FULL_LINE : "You don't have any food to deposit!",
          picker: 'deposit',
          durationMs: 0,
        });
      }
      out.push(packPickupVerb(engine, cls, { id: 'pickup', label: 'pick up', sort: 55, tooltip: 'Put it in your pack', enabled: true, durationMs: 0 }));
      return out;
    }
    return [];
  },

  runVerb(target, verbId, engine) {
    const [verb, arg, countText] = String(verbId || '').split(':');
    const cls = target.classId;
    if (target.packBaby && verb === 'feed') {
      feedPackBaby(engine, cls, arg);
      return true;
    }
    if (cls === BATTERFLY_ID) {
      const entity = batterflies.find((b) => b.target === target);
      if (verb === 'name' || verb === 'rename') {
        openNameModal(engine, target, verb === 'name' ? 'Name Me!' : 'Rename Me!');
        return true;
      }
      if (verb !== 'feed' || !entity) return true;
      const res = feedBatterfly(entity.state, engine.inv, arg, Number(countText) || 1, { upgrades: engine.pc.imaginationUpgrades || [] });
      if (!res.ok) {
        engine.toast(res.msg, 2400);
        return true;
      }
      // Multiplayer: the street's shared food counter decided the Guano (objects_creatures.go).
      const shared = engine.query?.('sharedVerbGrant', target, verbId, engine);
      if (Number.isInteger(shared?.guano) && shared.guano !== res.guano) {
        res.guano = shared.guano;
        const lines = BATTERFLY_RESPONSES[batterflyResponseFor(res.guano)];
        res.reply = lines[Math.floor(Math.random() * lines.length)];
        res.msg = res.msg.replace(/ It "released" \d+ guano\.$/, '') + (res.guano ? ` It "released" ${res.guano} guano.` : '');
      }
      chewBatterfly(entity);
      engine.say(target, res.reply, 3500);
      engine.pushActivity(res.msg);
      // Where it flies, falling to the floor under it (npc_batterfly.js feed 817-820: this.x, this.y).
      if (res.guano) dropGuano(engine, entity.sprite.x, res.guano, entity.sprite.y);
      emit(engine, 'animals_fed:npc_batterfly');
      // npc_batterfly.js 830-840 times_fed_for_feat: the solo Feat counts 3 feeds per Batterfly.
      emit(engine, 'npc_batterfly:feed', 1, { animal: `${engine.streetTsid || ''}:${entity.key}` });
      engine.playSound('FEED_PIGGY', { volume: 0.5 });
      lastAction = `batterfly:fed:${arg}:${countText || 1}:guano=${res.guano}`;
      engine.updateHud();
      engine.save();
      publish(engine, true);
      return true;
    }
    const sharedPile = target.sharedGuanoOf ? sharedPiles.get(target.sharedGuanoOf) : null;
    if (sharedPile && sharedPile.target === target) {
      if (verb === 'pickup') pickSharedGuano(engine, sharedPile);
      return true;
    }
    const pile = piles.find((p) => p.target === target);
    if (pile) {
      if (verb === 'pickup') heliPick(engine, pile);
      else if (verb === 'examine') examine(engine, pile);
      else if (verb === 'sniff') sniff(engine, 'ground');
      else if (verb === 'taste') taste(engine, 'ground');
      return true;
    }
    const entity = placed.find((p) => p.target === target);
    if (entity) {
      if (verb === 'collect') collect(engine, entity);
      else if (verb === 'deposit') {
        const res = depositFeeder(entity.row, engine.inv, arg, Number(countText) || 1, engine.learnedSkills);
        if (!res.ok) engine.toast(res.msg, 2200);
        else {
          engine.pushActivity(res.msg);
          entity.target.label = machineLabel(entity.row);
          emit(engine, 'piggy_feeder:deposit');
          lastAction = `deposit:${arg}:${res.count}`;
          engine.updateHud();
          engine.save();
        }
        publish(engine, true);
      } else if (verb === 'pickup') pickupPlaced(engine, entity);
      return true;
    }
    return true;
  },

  /** Name / Rename / Capture on the street's own animals (content.js lists those verbs). */
  /** Multiplayer: a street Batterfly's home over the server's spot for it (x, y on a platform). */
  /**
   * street-objects-feature, G605: the realtime server says this street Piggy is gone (captured, or
   * a Piglet now) or back at the next game day. Hidden while gone, on the street again after.
   */
  sharedPigGone(target, gone, engine) {
    if (!target || target.classId !== 'npc_piggy' || target.husbandryAnimal) return null;
    if (gone) {
      goneHidden.add(target);
      if (engine.interactables.includes(target) || target.sprite?.visible) hideEcologyAnimal(engine, target);
    } else if (goneHidden.has(target)) {
      goneHidden.delete(target);
      showEcologyAnimal(engine, target);
    }
    return true;
  },

  /**
   * W147: game.js, as a verb lands and before its answer is said. The life is taken where it is kept: the
   * realtime server's and the site's answers say when a use was the last (`grant.ascend`), and nothing
   * here takes any of theirs; an animal of this page's own spends its own.
   */
  animalLifeUsed(target, verb, result, grant, engine) {
    const cls = target?.classId;
    if (!ANIMAL_LIFE[cls] || !target.state || target.featureId || target.quarterPet) return null;
    if (verb === 'sing_to') return target.yardVisit || target.husbandryAnimal ? null : engine.query?.('sharedButterflySung', target, engine) || null;
    if (!ANIMAL_LIFE_COST[`${cls}:${verb}`]) return null;
    const last = grant || target.yardVisit ? grant?.ascend === true : spendLife(engine, target, verb);
    if (last) ascendNow(engine, target, { result, verb, served: Boolean(grant) && !target.yardVisit });
    return true;
  },

  /** street-objects-feature, W147: the egg a shared Chicken hatched for you was the last of its life (objects_life.go). */
  sharedHatchAscends(target, engine) {
    return target?.state ? ascendNow(engine, target, { verb: 'hatch', served: true }) : null;
  },

  /**
   * street-objects-feature, W147: the realtime server says this street Chicken or Butterfly has ascended and
   * leaves in `ms` (0: it has left), or a new one is there. Everyone sees the puff and it go at the same time.
   */
  sharedCreatureGone(target, gone, ms, engine) {
    if (!target || target.husbandryAnimal || !ANIMAL_LIFE[target.classId]) return null;
    if (!gone) {
      if (goneHidden.delete(target)) showEcologyAnimal(engine, target);
      return true;
    }
    if (goneHidden.has(target)) return true;
    const leave = () => {
      goneHidden.add(target);
      hideEcologyAnimal(engine, target);
    };
    if (ms > 0) sayGoodbye(engine, target, leave, ms); // once: animalAscends refuses one already leaving
    else if (!target._goodbye) leave();
    return true;
  },

  /** yard-verbs-mp-feature, W147: a visitor's use ended this animal's life (mine at home, or a visited one): it goes, and pays no one here. */
  animalSaysGoodbye(target, engine) {
    if (!target || target._ascending || !ANIMAL_LIFE[target.classId]) return null;
    const lines = ASCEND.lines[target.classId];
    engine.say(target, lines[Math.floor(Math.random() * lines.length)], 3500);
    const visited = target.yardVisit ? engine.query?.('visitAnimalLeaves', target, ASCEND.goneMs, engine) : null;
    if (!target.yardVisit || visited) sayGoodbye(engine, target, visited);
    return true;
  },

  /** W147: nothing more is asked of one that is leaving (the source would have paid its 50 again). #1986: babies on the ground get Feed and hum_to/smile_at. */
  decorateVerbs(target, verbs, engine) {
    if (target?._ascending) return verbs.map((v) => ({ ...v, enabled: false, reason: ASCEND.goneLine }));
    const cls = groundBabyClass(target);
    if (!cls) return null;
    const baby = BABY_ANIMALS[cls];
    const fed = groundBabyFedCount(target);
    const need = baby.feedsToGrow || 1;
    const foods = babyFoodOptions(cls, engine?.inv || {});
    const sad = isSadIn(cls, animalPlaceIsDepressing(engine));
    const extra = [];
    if (baby.extraVerb) {
      extra.push({
        id: baby.extraVerb.id,
        label: baby.extraVerb.label.replace(/^\w/, (c) => c.toUpperCase()),
        enabled: true,
        tooltip: baby.extraVerb.tooltip,
        sort: 52,
      });
    }
    extra.push({
      id: 'feed',
      label: `Feed (${fed}/${need})`,
      picker: 'feed',
      emptyMsg: baby.emptyMsg,
      enabled: !sad && foods.length > 0 && !engine?.transientInstance?.(),
      reason: sad ? SAD_BABY[cls].feedReason : foods.length ? '' : baby.emptyMsg,
      tooltip: baby.tooltip,
      sort: 53,
    });
    return [...verbs, ...extra];
  },

  verbRefusedNow(target) {
    return target?._ascending ? ASCEND.goneLine : null;
  },

  /** street-objects-feature, G605: the street Piggies hidden because the server says they are gone. */
  sharedGonePiggies() {
    return goneHidden.size ? [...goneHidden] : null;
  },

  /** drops-mp-feature, G605: a Plop picked up from the ground brings its seeds (its words "t") into the pack's FIFO. */
  plopSeedsIn(t, engine) {
    const seed = typeof t?.seed === 'string' ? t.seed : '';
    const n = Math.max(1, Math.floor(Number(t?.n) || 0));
    if (!seed) return null;
    const list = husbandryPack().plops;
    // The pack count already went up by one (drops-mp addItem): replace the filler reconcile added, or add.
    if (list.length >= (Number(engine.inv?.plop) || 0) && list.length) list[list.length - 1] = { seedClass: seed, seedCount: n };
    else list.push({ seedClass: seed, seedCount: n });
    reconcilePackPlops(engine.inv);
    engine.save?.();
    return true;
  },

  /**
   * #1055: the words the `n` Plops about to leave the pack take with them (the FIFO's first n, which the
   * count going down takes), for a Storage Display Box: [{ seed, n }]. Null for any other class.
   */
  packCopyWordsLeaving(cls, n, engine) {
    if (cls !== 'plop') return null;
    const list = reconcilePackPlops(engine.inv);
    return list.slice(0, Math.max(0, Math.floor(Number(n) || 0))).map((p) => ({ seed: p.seedClass, n: Math.max(1, Math.min(7, p.seedCount || 1)) }));
  },

  /**
   * #1055: Plops that just came into the pack (the count went up first) with their seeds, from a Storage
   * Display Box: the newest take them. Null for any other class.
   */
  packCopyWordsArrived(cls, words, engine) {
    if (cls !== 'plop' || !Array.isArray(words)) return null;
    const list = reconcilePackPlops(engine.inv);
    const k = Math.min(words.length, list.length);
    for (let i = 0; i < k; i += 1) {
      const t = words[words.length - k + i];
      const seed = typeof t?.seed === 'string' ? t.seed : '';
      if (seed) list[list.length - k + i] = { seedClass: seed, seedCount: Math.max(1, Math.floor(Number(t.n) || 1)) };
    }
    engine.save?.();
    return true;
  },

  /**
   * #1055: whether the `n` copies of a class about to leave the pack for a Storage Display Box keep
   * something of their own a box cannot (js/home-decor.js DISPLAY_LOSES): a baby animal that has been
   * fed (chick.js fed_count; the pack's first n go, as the count going down takes them), a Hog-tied
   * Piggy (its escape timer). Null for any other class.
   */
  boxLosesOwn(cls, n, engine) {
    if (cls === 'hogtied_piggy') return true;
    if (!BABY_ANIMALS[cls]) return null;
    // The side table may run ahead of the count (reconcile drops from the front): the held ones are its last.
    const all = husbandryPack().babies[cls] || [];
    const held = all.slice(Math.max(0, all.length - (Number(engine?.inv?.[cls]) || 0)));
    return held.slice(0, Math.max(1, Math.floor(Number(n) || 1))).some((fed) => Number(fed) > 0) || null;
  },

  /** drops-mp-feature, G605: the words a Plop leaving the pack takes down (the FIFO's first, which the count going down takes). */
  plopSeedsOut(engine) {
    const list = reconcilePackPlops(engine.inv);
    const head = list[0];
    return head ? { seed: head.seedClass, n: Math.max(1, Math.min(7, head.seedCount || 1)) } : null;
  },

  /** street-objects-feature: the realtime server named a street Piggy for this player (objects_pigs.go namePig). */
  sharedNameLanded(target, name, engine) {
    if (!target || !name) return null;
    landName(engine, target, name);
    return true;
  },

  /**
   * street-objects-feature: the realtime server gave this player the Guano under a street Batterfly
   * (objects_guano.go pickGuano, credited to the ledger as it answered): into the pack, once.
   */
  sharedGuanoPicked(n, engine) {
    const count = Math.max(0, Math.floor(Number(n) || 0));
    if (!count) return true;
    engine.inv.guano = (engine.inv.guano || 0) + count;
    if (engine.player) flyPile(engine, 'guano', count, askedPile?.street === engine.streetTsid ? askedPile : null);
    askedPile = null;
    engine.pushActivity(`You picked up ${count} ${itemLabel('guano', count)}.`);
    emit(engine, 'guano:pickup', count);
    lastAction = `pickup:guano:${count}`;
    syncSharedPiles(engine);
    engine.updateHud();
    engine.save();
    publish(engine, true);
    return true;
  },

  batterflyHome(target, x, y, engine) {
    const entity = batterflies.find((b) => b.target === target);
    if (!entity || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    return batterflyFlight(engine, entity.key, x, surfaceAt(engine, x, y));
  },

  /** Multiplayer: someone else fed this Batterfly (street-objects-feature): it chews here too. */
  batterflyChew(target) {
    const entity = batterflies.find((b) => b.target === target);
    if (!entity) return null;
    chewBatterfly(entity);
    return true;
  },

  runVerbOverride(target, verbId, engine) {
    if (!target || target.featureId) return null;
    const babyCls = groundBabyClass(target);
    if (babyCls) return runGroundBabyVerb(target, babyCls, verbId, engine);
    if (!ANIMAL_CLASSES.has(target.classId)) return null;
    if (verbId === 'name' || verbId === 'rename') {
      if (!canNameAnimal(target.state || {}, namingCtx(engine))) return null;
      openNameModal(engine, target, verbId === 'name' ? 'Name Me!' : 'Rename Me!');
      return true;
    }
    if (verbId === 'capture' && target.classId === 'npc_piggy') {
      capture(engine, target);
      return true;
    }
    if (verbId === 'set_free' && canSetFree(target.classId)) {
      askSetFree(engine, target);
      return true;
    }
    return null;
  },

  /**
   * #903: a Piggy Feeder's Deposit "how many?" goes up to the room it has, not all you hold
   * (game.js pickMax; same rule as #884's tool wear and #675's fuel). The handler already took only
   * the room (piggy_feeder.js 188-216 put the rest back); Max now says so.
   */
  pickerMax(target, verbId, classTsid, engine) {
    const row = feederRow(target);
    if (verbId !== 'deposit' || !row) return null;
    return Math.min(Math.max(0, engine?.inv?.[classTsid] || 0), feederRoom(row));
  },

  /** #903: a full feeder offers nothing to choose: "It's full!" comes first (valid_items 125-131). #1986: ground baby feed options. */
  pickerChoices(target, verbId, engine) {
    const babyCls = groundBabyClass(target);
    if (verbId === 'feed' && babyCls) return babyFoodOptions(babyCls, engine?.inv || {});
    const row = feederRow(target);
    return verbId === 'deposit' && row && feederRoom(row) <= 0 ? [] : null;
  },

  pickerTakesCount(target, verbId) {
    return verbId === 'feed' && groundBabyClass(target) ? false : null;
  },

  pickerEmptyLine(target, verbId) {
    const babyCls = groundBabyClass(target);
    if (verbId === 'feed' && babyCls) return BABY_ANIMALS[babyCls]?.emptyMsg || null;
    const row = feederRow(target);
    return verbId === 'deposit' && row && feederRoom(row) <= 0 ? FEEDER_FULL_LINE : null;
  },

  /** #1986 (drops-mp-feature): server confirmed feeding/growing a shared baby critter lying on the ground. */
  groundBabyFed(info, engine) {
    if (!info || !BABY_ANIMALS[info.classTsid]) return null;
    applyGroundBabyFeed(engine, info.classTsid, info.food, info.fed, info.need, info.grew, info.x);
    return true;
  },

  /**
   * I1403 (drops-mp-feature): another player's last feed grew a baby lying here: the puff where it was, as
   * poof_in went to everyone. The grown animal is that player's own, so here the baby goes up in it.
   */
  groundBabyGrewUp(at, engine) {
    if (!at || !BABY_ANIMALS[at.classTsid] || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return null;
    if (!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      playPoofIn(engine.PIXI, { layer: engine.fxLayer || engine.entityLayer, x: at.x, bottom: at.y, itemH: GROWN_H[BABY_ANIMALS[at.classTsid].growsInto] });
    }
    engine.playSound?.('PROTO_PUFF', { volume: 0.5 });
    lastAction = `grew:seen:${at.classTsid}`;
    return true;
  },

  packVerbs(classTsid, engine) {
    const inv = engine.inv;
    if (classTsid === 'plop') {
      return [
        { id: 'examine', label: 'Examine', enabled: true, primary: true, tooltip: PLOP.examineTooltip },
        { id: 'sniff', label: 'Sniff', enabled: (engine.pc.energy || 0) > 0, tooltip: PLOP.sniffTooltip },
        { id: 'taste', label: 'Taste', enabled: true, tooltip: PLOP.tasteTooltip },
      ];
    }
    if (classTsid === 'hogtied_piggy') {
      return [{ id: 'release', label: 'Release', enabled: !engine.transientInstance(), primary: true, tooltip: HERDKEEPING.releaseTooltip, reason: engine.transientInstance() ? "You can't do that here." : '' }];
    }
    if (BABY_ANIMALS[classTsid]) {
      const baby = BABY_ANIMALS[classTsid];
      const foods = babyFoodOptions(classTsid, inv);
      const progress = babyProgress(classTsid, inv);
      // isSad(): babies in your pack follow the place you stand (animal_sadness.js 10-16).
      const sad = isSadIn(classTsid, animalPlaceIsDepressing(engine));
      const out = [{
        id: 'feed',
        label: `Feed (${progress?.fed || 0}/${progress?.need || 1})`,
        enabled: !sad && foods.length > 0 && !engine.transientInstance(),
        reason: sad ? SAD_BABY[classTsid].feedReason : foods.length ? '' : baby.emptyMsg,
        primary: true,
        tooltip: baby.tooltip,
      }];
      if (baby.extraVerb) out.push({ id: baby.extraVerb.id, label: baby.extraVerb.label.replace(/^\w/, (c) => c.toUpperCase()), enabled: true, tooltip: baby.extraVerb.tooltip });
      return out;
    }
    if (MAGIC_STICKS[classTsid] || REMOTE_MACHINES[classTsid]) {
      const gate = MAGIC_STICKS[classTsid]
        ? stickPlaceState(classTsid, { learned: engine.learnedSkills, ownYard: atHerdHome(engine), placed: slot(engine).sticks })
        : { enabled: atHerdHome(engine), reason: REMOTE_MACHINES[classTsid].inoperable };
      return [{
        id: 'place',
        label: 'Place here',
        enabled: gate.enabled,
        reason: gate.reason,
        primary: true,
        tooltip: MAGIC_STICKS[classTsid] ? 'Stick it in the ground' : REMOTE_MACHINES[classTsid].placeTooltip,
      }];
    }
    return [];
  },

  runPackVerb(classTsid, verbId, engine) {
    const inv = engine.inv;
    if (classTsid === 'plop' && (inv.plop || 0) > 0) {
      if (verbId === 'examine') {
        const list = reconcilePackPlops(inv);
        const row = list.shift() || {};
        inv.plop -= 1;
        const res = examinePlop(row);
        inv[res.seedClass] = (inv[res.seedClass] || 0) + res.seedCount;
        engine.pushActivity(res.msg);
        engine.toast(res.msg, 2600);
        emit(engine, 'plop:inspect');
        emit(engine, 'plop:examine');
        lastAction = `examine:${res.seedClass}:${res.seedCount}`;
        engine.updateHud();
        engine.save();
      } else if (verbId === 'sniff') sniff(engine, 'pack');
      else if (verbId === 'taste') taste(engine, 'pack');
      publish(engine, true);
      return true;
    }
    if (classTsid === 'hogtied_piggy' && verbId === 'release') {
      releasePiggyHere(engine);
      return true;
    }
    if (BABY_ANIMALS[classTsid]) {
      const baby = BABY_ANIMALS[classTsid];
      const sad = isSadIn(classTsid, animalPlaceIsDepressing(engine));
      if (verbId === 'feed') {
        if (sad) {
          engine.toast(SAD_BABY[classTsid].feedReason, 2600);
          return true;
        }
        engine.openPicker(babyTarget(engine, classTsid), { id: 'feed', emptyMsg: baby.emptyMsg });
        return true;
      }
      if (baby.extraVerb && verbId === baby.extraVerb.id) {
        // chick.js smile_at / piglet.js hum_to have their own lines where the baby is sad.
        const v = sad && SAD_BABY[classTsid]?.extraVerb ? { ...baby.extraVerb, ...SAD_BABY[classTsid].extraVerb } : baby.extraVerb;
        // G300: piglet.js 108-134 and chick.js 104-114 change mood, then energy, through
        // metabolics_add_* / metabolics_lose_* (nothing lost or gained while dead).
        const mood = shiftMetabolic(engine.pc, 'mood', v.mood);
        const energy = shiftMetabolic(engine.pc, 'energy', v.energy);
        engine.pushActivity({ base: v.msg, effects: { energy, mood } });
        emit(engine, `${classTsid}:${v.id}`);
        engine.updateHud();
        return true;
      }
    }
    if ((MAGIC_STICKS[classTsid] || REMOTE_MACHINES[classTsid]) && verbId === 'place' && (inv[classTsid] || 0) > 0) {
      placeHere(engine, classTsid);
      return true;
    }
    return false;
  },

  /**
   * game.js dropPackItem / dropPackStackAt: Glitch's drop of a collector or milker was its place
   * (butterfly_milker.js / meat_collector.js verbs.drop 51-93), so in a home location you own a
   * Drop (or Decoration Mode's drag, `at.pointer`) sets the stick or machine down working, as Place
   * does (ours for a stick: Glitch's stick drop was a plain drop, Place its own verb). A stick that cannot be placed there (no Herdkeeping, one of its kind already) and anything
   * dropped away from home is an ordinary stack (null); away from home a collector, milker or feeder
   * says it is inoperable, as Glitch's drop did (verbs.drop 87).
   */
  /** R64: hogtied_piggy.js verbs.drop is {state: null}; Release is its way down (Drop, a drag and Decoration Mode refused). */
  packDropBlockReason(classTsid) {
    return classTsid === 'hogtied_piggy' ? HERDKEEPING.useRelease : null;
  },

  packDrop(classTsid, at, engine) {
    if (!MAGIC_STICKS[classTsid] && !REMOTE_MACHINES[classTsid]) return null;
    if (!((engine.inv?.[classTsid] || 0) > 0)) return null;
    if (!atHerdHome(engine)) {
      if (REMOTE_MACHINES[classTsid] && !engine.transientInstance?.()) {
        engine.toast(REMOTE_MACHINES[classTsid].inoperable, 3600);
        engine.pushActivity(REMOTE_MACHINES[classTsid].inoperable);
      }
      return null;
    }
    if (MAGIC_STICKS[classTsid] && !stickPlaceState(classTsid, { learned: engine.learnedSkills, ownYard: true, placed: slot(engine).sticks }).enabled) return null;
    const atX = at?.pointer && Number.isFinite(at?.x) ? at.x : null;
    const atY = at?.pointer && Number.isFinite(at?.y) ? at.y : null;
    if (!placeHere(engine, classTsid, atX, atY)) return { ok: false, reason: 'blocked', msg: '' };
    return { ok: true, classTsid, count: 1, own: true };
  },

  /** A stick, collector or feeder as it will stand, its feet at 0, 0: the preview while it is dragged in at home (homes-feature drawPackMarker). */
  stoodPicture(classTsid, engine) {
    if (!engine?.PIXI || (!MAGIC_STICKS[classTsid] && !REMOTE_MACHINES[classTsid])) return null;
    const spr = new engine.PIXI.Sprite(textureFromUrl(ART[classTsid]));
    anchorBottomCentre(spr, 'stage'); // as buildPlaced's makeSprite stands it
    spr.scale.set(MAGIC_STICKS[classTsid] ? STICK_SCALE : 1);
    spr.y = 2; // buildPlaced
    return spr;
  },

  save() {
    const pack = husbandryPack();
    return {
      plops: pack.plops,
      babies: pack.babies,
      hogtie: pack.hogtie,
      captures: pack.captures,
      captureCooldownUntil: pack.captureCooldownUntil,
    };
  },

  restore(slice) {
    knownHerdBounds.clear();
    normalizeHusbandryPack(slice || {});
  },

  /** Tests: every home location's herd advanced now, as the 5 s tick does (stacks from before placed first). */
  _advanceHomes(engine) {
    claimSharedHomeStacks(engine);
    advanceYardNow(engine);
  },

  /** Tests: run one incubation check now. */
  _watchIncubations(engine) {
    watchIncubations(engine);
  },

  _stepGiving(engine, dtMs) {
    stepGiving(engine, dtMs);
  },

  /** QA / tests. */
  _state() {
    return { batterflies: batterflies.length, piles: piles.length, extras: extras.length, placed: placed.length, lastAction, generation };
  },
};
