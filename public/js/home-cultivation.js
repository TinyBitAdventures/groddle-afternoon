/**
 * Home street cultivation and yard expansion rules (pure: no Pixi, no DOM).
 *
 * Sources (tinyspeck/glitch-GameServerJS, CC0):
 * - locations/inc_cultivation.js  cultivation_classes (class -> min level),
 *                                 cultivation_get_img_cost, cultivation_purchase
 *                                 (choose_one end item, imagination spend),
 *                                 cultivation_start can_nudge (Nudgery 1)
 * - items/proto_*.js              label, base_cost, ghost width, item_class
 * - items/include/cultivation.js  cultivation_max_wear, addWear, depletion,
 *                                 replaceWithDepleted (the proto carries the
 *                                 lifespan multiplier, wotd and restorer),
 *                                 setMaxWearMultiplier (capped at 2.0)
 * - quests/quest.js doJobEffects  type 5 "Proto item graduation" 1871-1915:
 *                                 a finished restore picks a new end item,
 *                                 multiplier + 0.05 (unchanged after Wine of
 *                                 the Dead), times_restored = 1 + (m - 1) / .05
 *                                 when the same player restored it before
 * - items/<end item>.js           max wear (rocks 40, peat 100, dirt 300,
 *                                 jellisac / barnacle 240, firefly hive 210,
 *                                 patch 2000, gardens 120 / 320 / 600 [2x Glitch, #1956/#1962])
 * - locations/inc_homes.js        home_get_yard_expansion_costs / home_add_expansion
 *                                 (2663-2796), home_get_yard_size (2648)
 * - config_base.js                START/MAX_FRONTYARD_LEFT/RIGHT_SEGMENTS,
 *                                 FRONTYARD_EXPAND_COSTS (150 px per segment),
 *                                 START/MAX_BACKYARD_SEGMENTS 5 / 20 and
 *                                 BACKYARD_EXPAND_COSTS (215-246)
 *
 * The back yard (register G135). The house interior is a "house-right"
 * location (inc_homes.js homes_rebuild_rooms 472-541): the house stands at
 * x 0..house_w and the yard runs left of it to x = -yard_expansions x 150.
 * It starts at 5 segments and grows only leftwards, one segment per paid
 * expansion, to 20 (15 expansions, 200 to 3,281 iMG); the last one counts
 * max_expansions:yard (home_add_expansion 2726-2745). The same cultivation
 * rules run there (cultivation_can_cultivate: any home location of the
 * owner), priced from the yard's own items (cultivation_count_items counts
 * this location), but never the Tower (cultivation_get_available 38:
 * !is_public). A back-yard state carries `yard: 'back'`; its `yardLeft`
 * counts the expansions and its `rx` is the source x (negative, left of
 * the house).
 *
 * Remake decisions:
 * - Items are stored relative to the house (`rx`), so a left-hand yard
 *   expansion never moves anything on the street.
 * - Removing a cultivation needs Wine of the Dead only while a Restore project
 *   runs (items/proto_*.js remove 32-80). A worn-out one (its proto) gives back
 *   Glitch's materials on removal: each proto's onRemoved runs its
 *   cult_remove_* table (items/proto_*.js 132-136, catalog_drop_tables.js
 *   722-871; CULT_REMOVE_TABLES, removeDropTable). A live one gives nothing.
 * - Worn-out items become their proto in place (`depleted`), which offers
 *   the Restore project (features/street-jobs-feature.js projectApi). The
 *   multiplier is kept as whole 0.05 steps (`lifeSteps`, 0..20) so it never
 *   drifts the way repeated float + 0.05 can.
 * - The Mail Dispatcher stands on the street (js/home-street-fixtures.js):
 *   its spot is kept with the street (`dispatcherRx`, null for the usual
 *   one) and cultivations keep clear of it, as it keeps clear of them.
 *   PORCH: the Mailbox and the Magic Rock too, once moved (`mailboxRx`,
 *   `rockRx`); a fixture steps aside for a cultivation, never the other way round.
 *   Report 153: an owner may put the dispatcher away (`dispatcherAway`); then
 *   nothing keeps clear of it until it is put out again (putOutDispatcher).
 *   G1245: the Vine Radio (ours, js/vine-radio.js) once its owner has it: out on
 *   the street only while `radioOut`, at `radioRx`, and its music choice in
 *   `radio` (normalizeRadioState), kept when it is put away.
 */

import { CULTIVATION_CLASSES, HOME_LIMITS } from './homes-catalog.js?v=b0793a8f';
import {
  TOWER_CHASSIS,
  TOWER_IMG_COST,
  TOWER_MIN_LEVEL,
  TOWER_PLACEMENT_WARNING,
  TOWER_PROTO,
  TOWER_WIDTH,
} from './home-tower.js?v=435573f9';
import {
  DISPATCHER_AWAY_KEY,
  DISPATCHER_HALF,
  MOVABLE_FIXTURES,
  MOVABLE_FIXTURE_IDS,
  RADIO_USUAL_DX,
  STREET_ROCK,
  dispatcherDefaultRx,
  dispatcherAway,
  fixtureFits,
  fixtureName,
  fixtureSpot,
  radioOut,
  savedFixtureRx,
  signpostX,
  streetFixtures,
} from './home-street-fixtures.js?v=db14c1f3';
import { RADIO_HALF, RADIO_OUT_KEY, RADIO_STATE_KEY, normalizeRadioState } from './vine-radio.js?v=73986513';
import { gardenHalfWidth } from './garden-view.js?v=3b210982';
import { TREEHOUSE, treehouseBackGate, treehouseGroundHere } from './treehouse.js?v=51237b2f';
import { BOG_APARTMENT, bogCellarLadderX } from './bog-apartment.js?v=948b7868';
import { cleanModelLayout, modelHomeOf } from './model-home-rooms.js?v=417b734e';
import { isRoomOf } from './home-kinds.js?v=c82a73fb';

export const YARD_SEGMENT_W = 150;
/** The house, porch and mailbox stand on a fixed lot between the yards. */
export const HOUSE_LOT_W = 720;
/** Cultivations keep this much clear ground in front of the door. */
export const DOOR_CLEARANCE = 150;
export const NUDGE_SKILL = 'nudgery_1';
const BASE = 0.15;
const ADDITIONAL = 0.5;
/** The back yard kind (a state with yard: 'back'); the home street has none. */
export const BACK_YARD = 'back';
/** inc_homes.js homes_rebuild_floor left-open: the ramp in through the house's open end (x -20..56). */
export const BACK_YARD_OPENING = 150;
/**
 * Your apartment's balcony (js/apartment.js; Austin 2026-11-30: "Can we allow for a garden/tree and
 * etc placements on the outside of the apartment?"). A state with yard: 'balcony'.
 * Glitch's: the Apt Suite balcony's dirt held a 2 x 2 garden (items/garden_new.js 44 style
 * apartment_2, 198 its columns in twos; the 2011 render shows its 4 plots), tended as any garden.
 * Ours (inventions: apartment-balcony): the bed has two fixed spots (`spots`, world x = rx, their
 * half widths the bed's), each taking one of what the yard's Cultivate offers that fits a small bed
 * (`choices`: a Patch, to grow a tree in, or a small crop or herb garden), at the yard's prices
 * (cultivationCost over what the balcony holds); the 2 x 2 garden stands in the first from the
 * start, as the template held it. No Expand, no fixtures. Each spot has its own ground `y`, on the
 * dirt (the first on the balcony's walk line, 650; the second at the dirt's front edge), drawn in Tiny
 * Speck's apartment_2 bed. Guessed: the spots' places on the art's dirt.
 */
export const BALCONY = 'balcony';
export const BALCONY_BED = Object.freeze({
  groundY: 650,
  // Each bed lies in the dirt bed in front of the wall (the art's dirt, world y 625 at the wall's foot
  // to 685 at its front edge, is a slanted strip only about 200 px wide on the walk line): the first
  // (Glitch's garden) with its foot on the walk line (APARTMENT.balcony.y 650), the second in front of
  // it and to its left, its foot near the dirt's front edge, so both lie on the dirt.
  spots: Object.freeze([Object.freeze({ x: 300, y: 650, half: 60 }), Object.freeze({ x: 236, y: 676, half: 60 })]),
  choices: Object.freeze(['proto_patch', 'proto_crop_garden_small', 'proto_herb_garden_small']),
  first: 'proto_crop_garden_small',
  gardenStyle: 'apartment_2',
});

/** The balcony's words (ours). */
export const BALCONY_TEXT = Object.freeze({
  full: 'Your balcony has no room left. Remove something first.',
  bed: "Set it in your balcony's bed.",
  notHere: "That won't fit on your balcony.",
  taken: (label) => `Your ${label} is there.`,
  expand: "Your balcony can't be expanded.",
});

export function isBalcony(state) {
  return state?.yard === BALCONY;
}

/** The balcony spot `rx` falls in ({ x, y, half, index }): the nearest whose half reaches it, or null. */
export function balconySpotAt(rx) {
  const x = Math.round(finite(rx, NaN));
  let index = -1;
  BALCONY_BED.spots.forEach((s, i) => {
    if (Math.abs(x - s.x) <= s.half && (index < 0 || Math.abs(x - s.x) < Math.abs(x - BALCONY_BED.spots[index].x))) index = i;
  });
  return index < 0 ? null : { ...BALCONY_BED.spots[index], index };
}

/**
 * How near the viewer the balcony spot at `rx` stands, for item-bands.js depthZ: { rank, of } (rank 0
 * the farthest, by the spots' ground y: the second bed, in front, draws over the first), or null.
 */
export function balconySpotDepth(rx) {
  const spot = balconySpotAt(rx);
  if (!spot) return null;
  const ys = [...new Set(BALCONY_BED.spots.map((s) => s.y))].sort((a, b) => a - b);
  return { rank: ys.indexOf(spot.y), of: ys.length };
}

/** The free balcony spot nearest `rx` (none of `taken` stands in it), or null. */
function nearestBalconySpot(rx, taken = []) {
  const x = finite(rx, 0);
  const free = BALCONY_BED.spots.filter((sp) => !taken.some((r) => r.rx === sp.x));
  return free.sort((a, b) => Math.abs(x - a.x) - Math.abs(x - b.x))[0] || null;
}

/** The ground y a balcony thing at `rx` stands on: its spot's (BALCONY_BED), else the bed's. */
export function balconySpotY(rx) {
  return balconySpotAt(rx)?.y ?? BALCONY_BED.groundY;
}

/** The balcony's spots that nothing stands in (but `excludeId`). */
export function freeBalconySpots(state, excludeId = null) {
  return BALCONY_BED.spots.filter((s) => !(state?.items || []).some((row) => row.id !== excludeId && row.rx === s.x));
}

/**
 * Your treehouse's garden yard (lane treeyard; js/treehouse.js TREEHOUSE.yard). A state with yard:
 * 'treehouse', cultivated as the house's back yard is (Austin 2026-12-07: "owners place and remove their own
 * garden, Patches and other yard things with Cultivate, so each treehouse yard is their own"): the same
 * choices (no Tower), prices, wear, Remove, restores and Wine of the Dead. A new yard starts as Glitch's
 * (GF_POL, the 2011 render): a garden of 12 bare plots, four across and three deep (the crop garden's
 * garden_new, style "none": no bed), and three Patches, its first placements as the house yard's starting
 * garden is. rx is the world x (TREEHOUSE.yard's, left of the room's x 0). Its size is the render's
 * clearing: no expansions (a POL had none), no fixtures.
 */
export const TREE_YARD = 'treehouse';
export const TREE_YARD_BED = Object.freeze({
  groundY: TREEHOUSE.yard.floorY,
  garden: Object.freeze({ id: 1, protoClass: 'proto_crop_garden_medium', rx: TREEHOUSE.yard.garden.x, cols: TREEHOUSE.yard.garden.cols, rows: TREEHOUSE.yard.garden.rows, style: TREEHOUSE.yard.garden.style }),
  patches: Object.freeze(TREEHOUSE.yard.patches.map((rx, i) => Object.freeze({ id: 2 + i, protoClass: 'proto_patch', rx }))),
  /** The steps' foot (TREEHOUSE.yard.steps.x) stays clear: half a width each side. */
  stepsX: TREEHOUSE.yard.steps.x,
  stepsHalf: 50,
  /** #1060: the Back Gate's post (treehouseBackGate: its x is the same in every yard) stays clear too. */
  gateX: treehouseBackGate().x,
  gateHalf: treehouseBackGate().half,
});

export function isTreeYard(state) {
  return state?.yard === TREE_YARD;
}

/**
 * The starting garden's size and bed (TREE_YARD_BED.garden: the render's 4 x 3 bare plots) for the yard's
 * first garden while it stands (restored, it is the same garden), else null: one cultivated later is the
 * crop garden's own size. Ids are never used twice (nextId), so only the starting one is id 1.
 */
export function treeYardGarden(state, item) {
  const g = TREE_YARD_BED.garden;
  return isTreeYard(state) && Number(item?.id) === g.id && item?.protoClass === g.protoClass ? g : null;
}

/**
 * The treehouse yard's state: a seed's own items (normalized as any yard's); a seed with no `items` (a new
 * treehouse) starts with Glitch's layout (TREE_YARD_BED). No expansions, no fixtures. PURE.
 */
export function createTreeYardState(seed = {}) {
  const fresh = !Array.isArray(seed?.items);
  const rows = fresh
    ? [TREE_YARD_BED.garden, ...TREE_YARD_BED.patches].map((f) => ({ id: f.id, protoClass: f.protoClass, rx: f.rx, placedAt: 0, wear: 0 }))
    : seed.items;
  const items = [];
  const seen = new Set();
  for (const row of rows) {
    const item = normalizeItem(row);
    if (!item || seen.has(item.id) || cultivationDef(item.protoClass)?.kind === 'tower') continue;
    seen.add(item.id);
    items.push(item);
  }
  const keep = new Set(items.map((r) => String(r.id)));
  const gardens = {};
  if (seed?.gardens && typeof seed.gardens === 'object' && !Array.isArray(seed.gardens)) {
    for (const [id, g] of Object.entries(seed.gardens)) if (keep.has(id) && g && typeof g === 'object') gardens[id] = JSON.parse(JSON.stringify(g));
  }
  const state = {
    yard: TREE_YARD,
    items,
    nextId: Math.max(items.reduce((m, r) => Math.max(m, r.id), 0) + 1, Math.floor(finite(seed?.nextId, 1)), fresh ? 5 : 1),
    yardLeft: 0,
    yardRight: 0,
    gardens,
    timesRestored: Math.max(0, Math.floor(finite(seed?.timesRestored, 0))),
  };
  settleGardens(state);
  return state;
}

/** The treehouse yard's words (ours). */
export const TREE_YARD_TEXT = Object.freeze({
  expand: "Your treehouse's yard is the size of its clearing.",
  steps: 'Keep the foot of the steps clear.',
  gate: 'Keep the Back Gate clear.',
  edge: 'Not enough yard there.',
  room: 'That is under your treehouse. Set it down in the yard.',
});

/**
 * Froughtful Villa Bog Apartment subterranean root cellar (#1324 / I496; js/bog-apartment.js).
 * Patterned directly on TREE_YARD: free-form multi-plot underground cultivation across the wide
 * cavern floor (minRx 130..maxRx 1310, groundY 855) taking everything except the Tower, with a
 * starter bare-soil Crop Garden and two Patches positioned clear of the cellar ladder in all 3
 * Bog Apartment layouts.
 */
export const BOG_CELLAR = 'bog_cellar';
export const BOG_CELLAR_BED = Object.freeze({
  minRx: BOG_APARTMENT.cellar.minRx, // 130
  maxRx: BOG_APARTMENT.cellar.maxRx, // 1310
  groundY: BOG_APARTMENT.cellar.floorY, // 855
  ladderHalf: 36,
  garden: Object.freeze({ id: 1, protoClass: 'proto_crop_garden_small', rx: 540, cols: 2, rows: 2, style: 'none' }),
  patches: Object.freeze([
    Object.freeze({ id: 2, protoClass: 'proto_patch', rx: 855 }),
    Object.freeze({ id: 3, protoClass: 'proto_patch', rx: 1085 }),
  ]),
});

export function isBogCellar(state) {
  return state?.yard === BOG_CELLAR;
}

/**
 * The starting bare-soil root-cellar garden (id 1, style 'none') while it stands, else null.
 */
export function bogCellarGarden(state, item) {
  const g = BOG_CELLAR_BED.garden;
  return isBogCellar(state) && Number(item?.id) === g.id && item?.protoClass === g.protoClass ? g : null;
}

/**
 * The Froughtful Villa root cellar's state: a seed's own items (normalized as any yard's);
 * a fresh seed starts with 1 bare-soil Crop Garden and 2 Patches across the cavern floor. PURE.
 */
export function createBogCellarState(seed = {}) {
  const fresh = !Array.isArray(seed?.items);
  const rows = fresh
    ? [BOG_CELLAR_BED.garden, ...BOG_CELLAR_BED.patches].map((f) => ({ id: f.id, protoClass: f.protoClass, rx: f.rx, placedAt: 0, wear: 0 }))
    : seed.items;
  const items = [];
  const seen = new Set();
  for (const row of rows) {
    const item = normalizeItem(row);
    if (!item || seen.has(item.id) || cultivationDef(item.protoClass)?.kind === 'tower') continue;
    seen.add(item.id);
    items.push(item);
  }
  const keep = new Set(items.map((r) => String(r.id)));
  const gardens = {};
  if (seed?.gardens && typeof seed.gardens === 'object' && !Array.isArray(seed.gardens)) {
    for (const [id, g] of Object.entries(seed.gardens)) if (keep.has(id) && g && typeof g === 'object') gardens[id] = JSON.parse(JSON.stringify(g));
  }
  const state = {
    yard: BOG_CELLAR,
    items,
    nextId: Math.max(items.reduce((m, r) => Math.max(m, r.id), 0) + 1, Math.floor(finite(seed?.nextId, 1)), fresh ? 4 : 1),
    yardLeft: 0,
    yardRight: 0,
    gardens,
    timesRestored: Math.max(0, Math.floor(finite(seed?.timesRestored, 0))),
  };
  settleGardens(state);
  return state;
}

/** The root cellar's words (no em-dashes or en-dashes). */
export const BOG_CELLAR_TEXT = Object.freeze({
  expand: 'Your root cellar fills the full width of the cavern.',
  ladder: 'Keep the foot of the ladder clear.',
  edge: 'Not enough root cellar floor there.',
});

/**
 * A model home's gardens (own-a-model-home; js/model-home-rooms.js). A state with yard: 'model', its `layout` the
 * home's ("alakol-large") and its `homeRoom` the home's number (1 and up, js/home-kinds.js): one state a home,
 * never shared. The spots are fixed, as the apartment balcony's are, each with its own ground height: the home
 * file's `gardens` ({ id, x, y, cols, rows, kind, tall, behind }), in the yard and, kind 'roof', the two beds drawn on the
 * Large's roof. `behind` names the spot a place lies behind in the same bed (I1323, modelPairRefusal). Each takes one garden no bigger than its plots, or, where it is `tall`, a Patch to grow a tree in,
 * at the usual prices (cultivationCost over what this home holds). One garden stands ready (in the file's first
 * spot), the rest are placed with Cultivate. No expansions, no fixtures, no Tower.
 *
 * Until the home's file is here (modelHomeOf) its spots are not known: a saved state keeps its things as they were
 * saved, a new one waits for its first garden (`fresh`), and nothing can be set down. The scene calls
 * setModelYardLayout once it has the file.
 * Ours (inventions: own-a-model-home): Glitch's model homes had no gardens (the Large's roof beds were bare earth).
 */
export const MODEL_YARD = 'model';
/** How far over or under a spot's ground a pointer still means it, when two lie under each other (roof and yard). */
const MODEL_SPOT_REACH = 60;

/** A model home's garden words (ours). */
export const MODEL_YARD_TEXT = Object.freeze({
  full: 'Every garden spot here is taken. Remove something first.',
  bed: 'Set it in one of the garden spots.',
  notHere: "That won't fit in a garden spot here.",
  tooBig: "That's too big for this spot.",
  roomBehind: "That's too big with a garden behind it.",
  behind: 'The place behind opens once a garden of eight plots or fewer is in front.',
  noTree: "A tree wouldn't have room to grow here.",
  taken: (label) => `Your ${label} is there.`,
  expand: 'An estate is the size it was built.',
  loading: 'Your garden is still opening. Try again in a moment.',
});

export function isModelYard(state) {
  return state?.yard === MODEL_YARD;
}

/** A model yard's garden spots ({ id, x, y, cols, rows, kind, tall, half }), [] until its home's file is here. */
export function modelSpots(state) {
  const spots = isModelYard(state) ? modelHomeOf(state.layout)?.spots : null;
  return (spots || []).map((s) => ({ ...s, half: gardenHalfWidth({ gardenType: 'default', cols: s.cols, rows: s.rows, home: true }) }));
}

/** The front spot of a pair, the place `spot` lies behind (I1323: the Large's roof beds), or null. */
const frontOf = (spots, spot) => (spot?.behind ? spots.find((s) => s.id === spot.behind) || null : null);
/** What stands in a spot (but `excludeId`), or null. */
const standsIn = (state, spot, excludeId = null) => (spot && (state?.items || []).find((row) => row.id !== excludeId && row.rx === spot.x)) || null;

/**
 * I1323: a roof bed holds one garden of three rows, or two of two rows, one behind the other. Why a spot can't have
 * `def` for what stands in the spot it is paired with, or '': the place behind opens only over a garden that leaves
 * it clear, and while something grows there the front takes no more than its own two rows (nor a tree over it). PURE.
 */
function modelPairRefusal(state, spots, spot, def, excludeId = null) {
  const front = frontOf(spots, spot);
  if (front) {
    const at = cultivationDef(standsIn(state, front, excludeId)?.protoClass);
    return at?.kind === 'garden' && at.rows <= front.rows - 1 ? '' : MODEL_YARD_TEXT.behind;
  }
  const back = spots.find((s) => s.behind === spot.id);
  if (!back || !standsIn(state, back, excludeId)) return '';
  if (!def) return '';
  return def.kind === 'garden' && def.rows <= spot.rows - 1 ? '' : MODEL_YARD_TEXT.roomBehind;
}

/** The spot of a bed's pair that also holds a garden now ({ front, back }: the two items), or null: they are drawn as one bed. */
export function modelPairOf(state, item) {
  const spots = modelSpots(state);
  const spot = spots.find((s) => s.x === item?.rx);
  const back = spot?.behind ? spot : spots.find((s) => s.behind && s.behind === spot?.id);
  const front = frontOf(spots, back);
  const a = standsIn(state, front);
  const b = standsIn(state, back);
  return a && b ? { front: a, back: b } : null;
}

/** Whether a spot takes a cultivation: a garden with no more columns and rows than it has, or a Patch where a tree has room to grow. */
function modelSpotTakes(spot, def) {
  if (def?.kind === 'patch') return spot.tall;
  return def?.kind === 'garden' && def.cols <= spot.cols && def.rows <= spot.rows;
}

/** #2064: never snap a pointer across storeys (e.g. an estate's roof garden down to its basement 850+ px below). */
const MODEL_SPOT_MAX_DY = 260;

/**
 * The spot a pointer at `rx` means (`y` too where the caller has it, world px: the roof's beds lie over the yard),
 * or null. PURE.
 */
export function modelSpotAt(state, rx, y = null) {
  const x = Math.round(finite(rx, NaN));
  const py = y == null ? NaN : finite(y, NaN);
  let best = null;
  const spots = modelSpots(state);
  for (const s of spots) {
    // A place behind that is shut (nothing in it, its bed's front empty or full) is not there: the front is meant.
    if (s.behind && !standsIn(state, s) && modelPairRefusal(state, spots, s, null)) continue;
    const dx = Math.abs(x - s.x);
    if (!(dx <= s.half)) continue;
    if (Number.isFinite(py) && Math.abs(py - s.y) > MODEL_SPOT_MAX_DY) continue;
    // Two places in one bed lie nearer than the reach: the height says which row is meant.
    const paired = Number.isFinite(py) && (s.behind || spots.some((o) => o.behind === s.id));
    const dy = paired ? Math.abs(py - s.y) / 1000 + Math.max(0, Math.abs(py - s.y) - MODEL_SPOT_REACH) : Number.isFinite(py) ? Math.max(0, Math.abs(py - s.y) - MODEL_SPOT_REACH) : 0;
    if (!best || dy < best.dy || (dy === best.dy && dx < best.dx)) best = { s, dx, dy };
  }
  return best?.s || null;
}

/** The spot a thing of this yard stands in, or null. */
export function modelSpotOf(state, item) {
  return modelSpots(state).find((s) => s.x === item?.rx) || null;
}

/** The ground y a thing of this yard stands on: its spot's, or null while the spots are not known. */
export function modelSpotY(state, item) {
  return (modelSpotOf(state, item) || modelSpotAt(state, item?.rx))?.y ?? null;
}

/** The bed a garden here is drawn in (garden-view.js gardenStyle): the roof's is painted in the house's own art ('none'), the yard's is the usual one (''). */
export function modelGardenStyle(state, item) {
  return modelSpotOf(state, item)?.kind === 'roof' ? 'none' : '';
}

/** The spots nothing stands in (but `excludeId`), those that take `protoClass` when one is named. */
export function freeModelSpots(state, excludeId = null, protoClass = null) {
  const def = protoClass ? cultivationDef(protoClass) : null;
  const spots = modelSpots(state);
  return spots.filter((s) => (!protoClass || modelSpotTakes(s, def)) && !standsIn(state, s, excludeId) && !modelPairRefusal(state, spots, s, def, excludeId));
}

/** The largest crop garden a spot takes: what stands ready in the home's first. */
function modelFirstGarden(spot) {
  return listCultivationClasses().filter((d) => d.kind === 'garden' && d.gardenType === 'default' && modelSpotTakes(spot, d)).sort((a, b) => b.cols * b.rows - a.cols * a.rows)[0]?.protoClass || null;
}

/** Sets out what waited for the spots: a new home's first garden, and a thing whose spot the file has since moved. */
function settleModelYard(state) {
  const spots = modelSpots(state);
  if (!spots.length) return state;
  if (state.fresh) {
    delete state.fresh;
    const first = spots.find((s) => modelFirstGarden(s));
    if (first && !state.items.length) state.items.push(normalizeItem({ id: state.nextId++, protoClass: modelFirstGarden(first), rx: first.x }));
  }
  for (const item of state.items) {
    if (spots.some((s) => s.x === item.rx)) continue;
    const free = freeModelSpots(state, item.id, item.protoClass).sort((a, b) => Math.abs(a.x - item.rx) - Math.abs(b.x - item.rx))[0];
    // With no spot left for it, it stays where it was, never lost.
    if (free) item.rx = free.x;
  }
  return state;
}

/**
 * A model home's gardens: `seed` the saved state (or none, for a new home), `layout` its home's, `room` its number.
 * The seed is copied, never kept. PURE.
 */
export function createModelYardState(seed = {}, { layout = seed?.layout, room = seed?.homeRoom } = {}) {
  const saved = Array.isArray(seed?.items) ? seed.items : null;
  const items = [];
  const seen = new Set();
  for (const row of saved || []) {
    const item = ['patch', 'garden'].includes(cultivationDef(row?.protoClass)?.kind) ? normalizeItem(row) : null;
    if (!item || seen.has(item.id) || items.some((r) => r.rx === item.rx)) continue;
    seen.add(item.id);
    items.push(item);
  }
  const gardens = {};
  if (seed?.gardens && typeof seed.gardens === 'object' && !Array.isArray(seed.gardens)) {
    for (const [id, g] of Object.entries(seed.gardens)) if (seen.has(Number(id)) && g && typeof g === 'object') gardens[id] = JSON.parse(JSON.stringify(g));
  }
  return settleModelYard({
    yard: MODEL_YARD,
    layout: cleanModelLayout(layout),
    ...(isRoomOf('model', Number(room)) ? { homeRoom: Number(room) } : {}),
    items,
    nextId: Math.max(items.reduce((m, r) => Math.max(m, r.id), 0) + 1, Math.floor(finite(seed?.nextId, 1))),
    yardLeft: 0,
    yardRight: 0,
    gardens,
    timesRestored: Math.max(0, Math.floor(finite(seed?.timesRestored, 0))),
    ...(!saved || (seed?.fresh === true && !items.length) ? { fresh: true } : {}),
  });
}

/** The address decides a model home's layout: set it, and set out what waited for its spots. False for any other yard. */
export function setModelYardLayout(state, layout) {
  const name = cleanModelLayout(layout);
  if (!isModelYard(state) || !name) return false;
  state.layout = name;
  settleModelYard(state);
  return true;
}

/** quest.js doJobEffects: setMaxWearMultiplier(multiplier + 0.05) per restore. */
export const LIFESPAN_STEP = 0.05;
/** include/cultivation.js setMaxWearMultiplier: capped at 2.0. */
export const MAX_LIFE_STEPS = 20;

/**
 * The Tower (inc_cultivation.js proto_furniture_tower_chassis, level 18). It
 * stays a cultivation while its project runs (endClass = the proto) and keeps
 * its spot once built (endClass = furniture_tower_chassis); js/home-tower.js
 * holds the project and the building. build-homes.mjs leaves it out of the
 * generated catalog, so it joins the list here.
 */
export const TOWER_CULTIVATION = Object.freeze({
  protoClass: TOWER_PROTO,
  label: 'Tower',
  baseCost: TOWER_IMG_COST,
  minLevel: TOWER_MIN_LEVEL,
  width: TOWER_WIDTH,
  endItems: Object.freeze([TOWER_PROTO, TOWER_CHASSIS]),
  maxWear: 0,
  kind: 'tower',
  warning: TOWER_PLACEMENT_WARNING,
  source: 'items/proto_furniture_tower_chassis.js',
});
const ALL_CLASSES = Object.freeze({ ...CULTIVATION_CLASSES, [TOWER_PROTO]: TOWER_CULTIVATION });

export function cultivationDef(protoClass) {
  return ALL_CLASSES[protoClass] || null;
}

export function listCultivationClasses() {
  return Object.values(ALL_CLASSES).sort((a, b) => a.minLevel - b.minLevel || a.baseCost - b.baseCost);
}

/** The home street's Tower cultivation (proto or built), if any. */
export function towerItem(state) {
  return (state?.items || []).find((row) => row.protoClass === TOWER_PROTO) || null;
}

function finite(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeItem(row) {
  const def = cultivationDef(row?.protoClass);
  if (!def) return null;
  const endClass = def.endItems.includes(row?.endClass) ? row.endClass : def.endItems[0];
  const out = {
    id: Math.max(1, Math.floor(finite(row?.id, 0))),
    protoClass: def.protoClass,
    endClass,
    rx: Math.round(finite(row?.rx, 0)),
    placedAt: Math.max(0, Math.floor(finite(row?.placedAt, 0))),
    wear: Math.max(0, Math.floor(finite(row?.wear, 0))),
  };
  // Restoration fields only when set, so old saves round-trip unchanged.
  const steps = Math.max(0, Math.min(MAX_LIFE_STEPS, Math.floor(finite(row?.lifeSteps, 0))));
  if (steps) out.lifeSteps = steps;
  if (row?.depleted === true && def.kind !== 'tower') out.depleted = true;
  if (row?.wotd === true) out.wotd = true;
  if (row?.restorer === true) out.restorer = true;
  const cycle = Math.max(0, Math.floor(finite(row?.cycle, 0)));
  if (cycle) out.cycle = cycle;
  return out;
}

export function isBackYard(state) {
  return state?.yard === BACK_YARD;
}

export function normalizeCultivationState(seed = {}) {
  if (seed?.yard === BALCONY) return normalizeBalconyState(seed);
  if (seed?.yard === TREE_YARD) return createTreeYardState(seed);
  if (seed?.yard === BOG_CELLAR) return createBogCellarState(seed);
  if (seed?.yard === MODEL_YARD) return createModelYardState(seed);
  const back = seed?.yard === BACK_YARD;
  const items = [];
  const seen = new Set();
  for (const row of Array.isArray(seed?.items) ? seed.items : []) {
    const item = normalizeItem(row);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }
  const maxLeft = back
    ? HOME_LIMITS.MAX_BACKYARD_SEGMENTS - HOME_LIMITS.START_BACKYARD_SEGMENTS
    : HOME_LIMITS.MAX_FRONTYARD_LEFT_SEGMENTS - HOME_LIMITS.START_FRONTYARD_LEFT_SEGMENTS;
  const maxRight = back ? 0 : HOME_LIMITS.MAX_FRONTYARD_RIGHT_SEGMENTS - HOME_LIMITS.START_FRONTYARD_RIGHT_SEGMENTS;
  const homeRoom = back && Number.isInteger(Number(seed?.homeRoom)) && Number(seed.homeRoom) > 0 ? Number(seed.homeRoom) : 0;
  const state = {
    ...(back ? { yard: BACK_YARD } : {}),
    ...(homeRoom ? { homeRoom } : {}),
    items,
    nextId: Math.max(items.reduce((m, r) => Math.max(m, r.id), 0) + 1, Math.floor(finite(seed?.nextId, 1))),
    yardLeft: Math.max(0, Math.min(maxLeft, Math.floor(finite(seed?.yardLeft, 0)))),
    yardRight: Math.max(0, Math.min(maxRight, Math.floor(finite(seed?.yardRight, 0)))),
    // Nested slices other systems own for these cultivations (garden plots).
    gardens: seed?.gardens && typeof seed.gardens === 'object' && !Array.isArray(seed.gardens)
      ? JSON.parse(JSON.stringify(seed.gardens))
      : {},
    // achievements cultivation:times_restored is a set-to-max counter; the remake increments by the gain.
    timesRestored: Math.max(0, Math.floor(finite(seed?.timesRestored, 0))),
  };
  // The Mail Dispatcher's, the Mailbox's and the Magic Rock's spots once you have moved them (home-street-fixtures).
  if (!back) {
    for (const id of MOVABLE_FIXTURE_IDS) {
      const rx = savedFixtureRx(seed, id);
      if (rx != null) state[MOVABLE_FIXTURES[id].key] = rx;
    }
    // Report 153: put away by its owner (only a saved true; older saves keep it out).
    if (dispatcherAway(seed)) state[DISPATCHER_AWAY_KEY] = true;
    // G1245: the Vine Radio out on the street, and its music (kept while it is put away).
    if (radioOut(seed)) state[RADIO_OUT_KEY] = true;
    const radio = normalizeRadioState(seed?.[RADIO_STATE_KEY]);
    if (radio.pick || radio.on) state[RADIO_STATE_KEY] = radio;
  }
  settleGardens(state);
  return state;
}

/**
 * The balcony's state (BALCONY_BED): each thing in a spot of its own, kept to the spot's middle, and
 * only what the bed takes; a seed with no `items` (a new apartment) starts with the template's 2 x 2
 * garden in the front spot (spots[1], { x: 236, y: 676 }) so adding a Patch / tree later lands in the
 * rear spot (spots[0], { x: 300, y: 650 }) behind it. Already-saved balconies keep their saved spots.
 * No expansions, no fixtures.
 */
function normalizeBalconyState(seed = {}) {
  const fresh = !Array.isArray(seed?.items);
  const rows = fresh ? [{ id: 1, protoClass: BALCONY_BED.first, rx: BALCONY_BED.spots[1].x, placedAt: 0, wear: 0 }] : seed.items;
  const items = [];
  const seen = new Set();
  for (const row of rows) {
    if (!BALCONY_BED.choices.includes(row?.protoClass)) continue;
    const item = normalizeItem(row);
    // A spot by its place; one saved at a place the spots have since left goes to the nearest free one.
    const spot = item ? balconySpotAt(item.rx) || nearestBalconySpot(item.rx, items) : null;
    if (!item || !spot || seen.has(item.id) || items.some((r) => r.rx === spot.x)) continue;
    item.rx = spot.x;
    seen.add(item.id);
    items.push(item);
  }
  const keep = new Set(items.map((r) => String(r.id)));
  const gardens = {};
  if (!fresh && seed?.gardens && typeof seed.gardens === 'object' && !Array.isArray(seed.gardens)) {
    for (const [id, g] of Object.entries(seed.gardens)) if (keep.has(id) && g && typeof g === 'object') gardens[id] = JSON.parse(JSON.stringify(g));
  }
  return {
    yard: BALCONY,
    items,
    nextId: Math.max(items.reduce((m, r) => Math.max(m, r.id), 0) + 1, Math.floor(finite(seed?.nextId, 1))),
    yardLeft: 0,
    yardRight: 0,
    gardens,
    timesRestored: Math.max(0, Math.floor(finite(seed?.timesRestored, 0))),
  };
}

/** Your apartment's balcony (BALCONY_BED): the template's 2 x 2 garden unless `seed` says otherwise. */
export function createBalconyState(seed = {}) {
  return normalizeCultivationState({ ...(seed || {}), yard: BALCONY });
}

/** The placementCheck reasons that are a fixture on the ground (groundFixtures). */
const FIXTURE_REASONS = new Set(['signpost', 'rock', 'butler_box']);

/**
 * Saves from before 2026-10-31 (GARDENART): gardens now draw Tiny Speck's beds
 * (js/garden-view.js), a little wider than the footprint they were set down with, and
 * nothing used to keep cultivations off the posts and fixtures on the ground. A saved
 * garden that no longer fits where it is (on a post or fixture, past the yard's end, on
 * the path to the door, or over another cultivation), or any other cultivation standing on
 * a post or fixture, moves to the nearest spot that fits, the same on every client. The
 * Mail Dispatcher steps aside on its own (dispatcherSpot).
 */
export function settleGardens(state) {
  for (const item of state.items) {
    const garden = cultivationDef(item.protoClass)?.kind === 'garden' && !item.depleted;
    // The dispatcher is left out: it steps aside for a cultivation, not the other way round.
    const check = placementCheck(state, item.protoClass, item.rx, item.id, { dispatcher: false });
    if (check.ok || check.reason === 'unknown') continue;
    if (!garden && !FIXTURE_REASONS.has(check.reason)) continue;
    const rx = nearestFreeRx(state, item.protoClass, item.rx, item.id, { dispatcher: false });
    if (rx != null) item.rx = rx;
  }
  return state;
}

export function createCultivationState(seed = {}) {
  return normalizeCultivationState(seed);
}

/** A house's back yard (homes_init_config: yard_expansions = START_BACKYARD_SEGMENTS). */
export function createBackYardState(seed = {}, opts = {}) {
  const room = Number(opts?.room ?? opts?.homeRoom ?? seed?.homeRoom) || 0;
  return normalizeCultivationState({ ...(seed || {}), yard: BACK_YARD, ...(room > 0 ? { homeRoom: room } : {}) });
}

/** Yard segments on each side of the house lot (the back yard: all on the left). */
export function yardSegments(state) {
  if (isBackYard(state)) return { left: HOME_LIMITS.START_BACKYARD_SEGMENTS + (state.yardLeft || 0), right: 0 };
  if (isBalcony(state) || isTreeYard(state) || isBogCellar(state) || isModelYard(state)) return { left: 0, right: 0 };
  return {
    left: HOME_LIMITS.START_FRONTYARD_LEFT_SEGMENTS + (state?.yardLeft || 0),
    right: HOME_LIMITS.START_FRONTYARD_RIGHT_SEGMENTS + (state?.yardRight || 0),
  };
}

/**
 * World layout of the home street: width, house center, and the yard edges.
 * The back yard: `width` is the yard (home_get_yard_size), `houseX` the house's
 * left end (source x 0), so `rx` is the source x and every spot is left of it.
 */
export function homeStreetLayout(state) {
  if (isBogCellar(state)) {
    const C = BOG_APARTMENT.cellar;
    return { width: BOG_APARTMENT.width, houseX: 0, lotLeft: C.left, lotRight: C.right, minRx: BOG_CELLAR_BED.minRx, maxRx: BOG_CELLAR_BED.maxRx };
  }
  if (isTreeYard(state)) {
    // The treehouse yard: rx is the world x (TREEHOUSE.yard, left of the room's x 0).
    const Y = TREEHOUSE.yard; // Lane treeq: the Ground yard's x are the same (only its height differs)
    // Cultivations stand in the clearing, left of the room (its x 0): under the deck is the trunk's.
    return { width: Y.right - Y.left, houseX: 0, lotLeft: Y.left, lotRight: 0, minRx: Y.left + 60, maxRx: -40 };
  }
  if (isBalcony(state)) {
    // The balcony: rx is the world x (the apartment's art from x 0).
    const spots = BALCONY_BED.spots;
    const minRx = Math.min(...spots.map((sp) => sp.x - sp.half));
    const maxRx = Math.max(...spots.map((sp) => sp.x + sp.half));
    return { width: maxRx, houseX: 0, lotLeft: minRx, lotRight: maxRx, minRx, maxRx };
  }
  if (isModelYard(state)) {
    // A model home: rx is the world x of its own street.
    const width = modelHomeOf(state.layout)?.width || 0;
    const spots = modelSpots(state);
    return { width, houseX: 0, lotLeft: 0, lotRight: width, minRx: spots.length ? Math.min(...spots.map((s) => s.x - s.half)) : 0, maxRx: spots.length ? Math.max(...spots.map((s) => s.x + s.half)) : 0 };
  }
  const seg = yardSegments(state);
  if (isBackYard(state)) {
    const width = seg.left * YARD_SEGMENT_W;
    return { width, houseX: width, lotLeft: width, lotRight: width, minRx: -width + 60, maxRx: 0 };
  }
  const leftW = seg.left * YARD_SEGMENT_W;
  const rightW = seg.right * YARD_SEGMENT_W;
  const width = leftW + HOUSE_LOT_W + rightW;
  const houseX = leftW + HOUSE_LOT_W / 2;
  return {
    width,
    houseX,
    lotLeft: leftW,
    lotRight: leftW + HOUSE_LOT_W,
    // The house lot is fully usable except the doorway itself.
    minRx: -houseX + 60,
    maxRx: width - houseX - 60,
  };
}

export function worldXFor(state, item) {
  return homeStreetLayout(state).houseX + item.rx;
}

export function countCultivations(state, protoClass = null) {
  // cultivation_count_all_items: a built Tower is furniture, not a proto, so it stops counting.
  return (state?.items || []).filter((row) => (protoClass ? row.protoClass === protoClass : row.endClass !== TOWER_CHASSIS)).length;
}

/**
 * cultivation_get_img_cost: cost = (1.15 ^ every cultivated item here
 * + 0.5 × same-class items) × the proto's base_cost, rounded.
 */
export function cultivationCost(state, protoClass) {
  const def = cultivationDef(protoClass);
  if (!def) return 0;
  // cultivation_get_img_cost: the Tower is always its base_cost.
  if (def.kind === 'tower') return def.baseCost;
  const all = countCultivations(state);
  const existing = countCultivations(state, protoClass);
  let cost = 1;
  for (let i = 0; i < all; i += 1) cost *= 1 + BASE;
  cost += existing * ADDITIONAL;
  return Math.round(cost * def.baseCost);
}

/** cultivation_get_available + level/imagination gates for the Cultivate menu. */
export function cultivationChoices(state, pc = {}) {
  const balcony = isBalcony(state);
  const spots = isModelYard(state) ? modelSpots(state) : null;
  // cultivation_get_available: no Tower choice once one is cultivated or built, and none off the street (38: !is_public).
  // The balcony: only what fits its bed (BALCONY_BED.choices). A model home: what fits one of its spots.
  return listCultivationClasses().filter((def) => (spots ? spots.some((s) => modelSpotTakes(s, def)) : balcony ? BALCONY_BED.choices.includes(def.protoClass) : def.kind !== 'tower' || (!towerItem(state) && !isBackYard(state) && !isTreeYard(state) && !isBogCellar(state)))).map((def) => {
    const cost = cultivationCost(state, def.protoClass);
    const level = Math.floor(finite(pc.level, 1));
    const img = Math.floor(finite(pc.imagination, 0));
    let reason = '';
    if (level < def.minLevel) reason = `Requires level ${def.minLevel}.`;
    else if (img < cost) reason = `Needs ${cost.toLocaleString()} iMG.`;
    else if (balcony && !freeBalconySpots(state).length) reason = BALCONY_TEXT.full;
    else if (spots && !freeModelSpots(state, null, def.protoClass).length) reason = MODEL_YARD_TEXT.full;
    return {
      protoClass: def.protoClass,
      label: def.label,
      kind: def.kind,
      cost,
      minLevel: def.minLevel,
      width: def.width,
      canPlace: !reason,
      reason,
      warning: def.warning || '',
    };
  });
}

/**
 * Half-footprint used for spacing: the proto ghost width (source) at 80%, or for a
 * garden half its drawn bed (js/garden-view.js: Tiny Speck's polcrop/polherb bed at
 * the 0.7 garden scale, 104 / 160 / 206 for small / medium / large, inside the
 * source's placement width), so nothing is set down under its edge.
 */
export function footprint(protoClass) {
  const def = cultivationDef(protoClass);
  if (def?.kind === 'garden') return gardenHalfWidth({ gardenType: def.gardenType, cols: def.cols, rows: def.rows, home: true });
  return Math.round((def?.width || 200) * 0.4);
}

/**
 * YARDBUSH: what each cultivation covers, in world x ({ id, x1, x2 }), every kind and size,
 * worn-out protos and the Tower too: `halfOf(row)` either side of its spot (by default its
 * spacing footprint; the street's front fringe passes the drawn art's half width,
 * features/homes-feature.js cultivationArtHalf, and moves aside from it: fringeMover). PURE.
 */
export function cultivationSpans(state, halfOf = (row) => footprint(row.protoClass)) {
  const { houseX } = homeStreetLayout(state);
  return (state?.items || []).map((row) => {
    const x = houseX + row.rx;
    const half = halfOf(row);
    return { id: row.id, x1: x - half, x2: x + half };
  });
}

/**
 * The signpost post's half width on the ground (homes-feature makeHomeSignpost: signpost_post.png
 * is 43 wide). GATESIGN2: it is the street's one post now; the way-out post that stood 110 px right
 * of it (and the World Gate's pole before that) is gone, and its ground is free again.
 */
export const SIGNPOST_POST_HALF = 22;

/**
 * What stands on the ground of the home street, which a cultivation keeps clear of: the
 * signpost's post (its arms are overhead, above
 * the tallest grown crop), the Magic Rock and the Butler Box.
 */
export function groundFixtures(layout, state = null, { moved = true } = {}) {
  const rockRx = savedFixtureRx(state, 'rock');
  const mailRx = savedFixtureRx(state, 'mailbox');
  const rows = streetFixtures(layout, rockRx != null ? { rockX: layout.houseX + rockRx } : {}).map((f) => {
    if (f.id === 'signpost') return { id: f.id, x1: signpostX(layout) - SIGNPOST_POST_HALF, x2: signpostX(layout) + SIGNPOST_POST_HALF };
    return f;
  });
  // PORCH: a moved Mailbox is kept clear too (in its usual spot it never was); `moved: false`
  // leaves the moved fixtures out, so settling old saves never moves a cultivation for one.
  if (mailRx != null) {
    const x = layout.houseX + mailRx;
    rows.push({ id: 'mailbox', x1: x - MOVABLE_FIXTURES.mailbox.half, x2: x + MOVABLE_FIXTURES.mailbox.half });
  }
  if (moved) return rows;
  return rows.filter((f) => !(f.id === 'rock' && rockRx != null) && f.id !== 'mailbox');
}

/**
 * Whether a cultivation fits at `rx`: inside the yard, clear of the doorway,
 * and not overlapping another cultivation's footprint. #774: in the back yard
 * also clear of the machines standing there (`machines`, { rx, half, label }
 * from features/home-machines-feature homeYardMachines; ours: Glitch kept a
 * cultivation clear only of things with a placement width, which a machine has
 * not, ContiguousPlatformLineSet.as 125).
 */
export function placementCheck(state, protoClass, rx, excludeId = null, { dispatcher = true, machines = [], ladderX = null, y = null } = {}) {
  const def = cultivationDef(protoClass);
  if (!def) return { ok: false, reason: 'unknown' };
  if (isBalcony(state)) return balconyCheck(state, def, rx, excludeId);
  if (isTreeYard(state)) return treeYardCheck(state, def, rx, excludeId);
  if (isBogCellar(state)) return bogCellarCheck(state, def, rx, excludeId, { ladderX });
  if (isModelYard(state)) return modelYardCheck(state, def, rx, excludeId, y);
  const layout = homeStreetLayout(state);
  const half = footprint(protoClass);
  const x = Math.round(finite(rx, 0));
  const back = isBackYard(state);
  // The back yard ends at the house (maxRx 0): what reaches past it is in the way in, not short of yard,
  // so the door's words come first there; only the far end asks for an expansion (review 2026-11-27).
  const door = { ok: false, reason: 'door', msg: back ? 'Keep the way into your house clear.' : 'Keep the path to your front door clear.' };
  if (back && x > layout.maxRx) return { ok: false, reason: 'edge', msg: 'That is inside your house. Set it down in the yard.' };
  if (back && x + half > layout.maxRx) return door;
  if (x - half < layout.minRx || x + half > layout.maxRx) {
    return { ok: false, reason: 'edge', msg: back ? 'Not enough yard there. Expand the yard for more room.' : 'Not enough yard there. Expand the street for more room.' };
  }
  if (Math.abs(x) < half + (back ? BACK_YARD_OPENING : DOOR_CLEARANCE) / 2) return door;
  // Nothing stands on the gate's or the signpost's post, the Magic Rock or the Butler Box
  // (ContiguousPlatformLineSet.calculateRanges kept placements off signposts).
  if (!back) {
    const wx = layout.houseX + x;
    for (const f of groundFixtures(layout, state, { moved: dispatcher })) {
      if (wx + half > f.x1 && wx - half < f.x2) return { ok: false, reason: f.id, msg: `Keep it clear of your ${fixtureName(f.id)}.` };
    }
  }
  const dispX = !back && dispatcher ? dispatcherRx(state, { excludeId }) : null;
  if (dispX != null && Math.abs(dispX - x) < half + DISPATCHER_HALF) {
    return { ok: false, reason: 'dispatcher', msg: 'Keep it clear of your Mail Dispatcher.' };
  }
  // G1245: the Vine Radio, like the dispatcher (it steps aside when old saves settle).
  const radX = !back && dispatcher ? fixtureRx(state, 'radio', { excludeId }) : null;
  if (radX != null && Math.abs(radX - x) < half + RADIO_HALF) {
    return { ok: false, reason: 'radio', msg: 'Keep it clear of your Vine Radio.' };
  }
  for (const other of state.items) {
    if (other.id === excludeId) continue;
    if (Math.abs(other.rx - x) < half + footprint(other.protoClass)) {
      return { ok: false, reason: 'overlap', msg: `Too close to your ${cultivationDef(other.protoClass).label}.` };
    }
  }
  for (const m of back && Array.isArray(machines) ? machines : []) {
    if (Math.abs(finite(m?.rx, NaN) - x) < half + finite(m?.half, 0)) return { ok: false, reason: 'machine', msg: `Keep it clear of your ${m.label || 'machine'}.` };
  }
  return { ok: true };
}

/** placementCheck in the treehouse yard: inside the clearing, off the steps' foot, clear of the yard's other things. */
function treeYardCheck(state, def, rx, excludeId) {
  if (def.kind === 'tower') return { ok: false, reason: 'full', msg: "You can't place any more of those." };
  const layout = homeStreetLayout(state);
  const half = footprint(def.protoClass);
  const x = Math.round(finite(rx, 0));
  if (x > layout.maxRx) return { ok: false, reason: 'edge', msg: TREE_YARD_TEXT.room };
  if (x - half < layout.minRx || x + half > layout.maxRx) return { ok: false, reason: 'edge', msg: TREE_YARD_TEXT.edge };
  // Lane treeq: a Ground treehouse's yard has no steps down to it.
  if (!treehouseGroundHere() && Math.abs(x - TREE_YARD_BED.stepsX) < half + TREE_YARD_BED.stepsHalf) return { ok: false, reason: 'door', msg: TREE_YARD_TEXT.steps };
  if (Math.abs(x - TREE_YARD_BED.gateX) < half + TREE_YARD_BED.gateHalf) return { ok: false, reason: 'door', msg: TREE_YARD_TEXT.gate };
  for (const other of state.items) {
    if (other.id === excludeId) continue;
    if (Math.abs(other.rx - x) < half + footprint(other.protoClass)) {
      return { ok: false, reason: 'overlap', msg: `Too close to your ${cultivationDef(other.protoClass).label}.` };
    }
  }
  return { ok: true };
}

/** placementCheck in the Froughtful Villa root cellar: inside minRx..maxRx, clear of the cellar ladder foot, clear of other cultivations. */
function bogCellarCheck(state, def, rx, excludeId, { ladderX = null } = {}) {
  if (def.kind === 'tower') return { ok: false, reason: 'full', msg: "You can't place any more of those." };
  const layout = homeStreetLayout(state);
  const half = footprint(def.protoClass);
  const x = Math.round(finite(rx, 0));
  const minX = Math.max(layout.minRx, layout.lotLeft + half);
  const maxX = Math.min(layout.maxRx, layout.lotRight - half);
  if (x < minX || x > maxX) return { ok: false, reason: 'edge', msg: BOG_CELLAR_TEXT.edge };
  const lx = ladderX != null && Number.isFinite(Number(ladderX)) ? Number(ladderX) : bogCellarLadderX();
  if (Number.isFinite(lx) && Math.abs(x - lx) < half + BOG_CELLAR_BED.ladderHalf) {
    return { ok: false, reason: 'door', msg: BOG_CELLAR_TEXT.ladder };
  }
  for (const other of state.items) {
    if (other.id === excludeId) continue;
    if (Math.abs(other.rx - x) < half + footprint(other.protoClass)) {
      return { ok: false, reason: 'overlap', msg: `Too close to your ${cultivationDef(other.protoClass).label}.` };
    }
  }
  return { ok: true };
}

/** placementCheck on the balcony: one of its spots, free (but `excludeId`), for what fits its bed; `spotX` its middle. */
function balconyCheck(state, def, rx, excludeId) {
  if (!BALCONY_BED.choices.includes(def.protoClass)) return { ok: false, reason: 'balcony', msg: BALCONY_TEXT.notHere };
  const spot = balconySpotAt(rx);
  if (!spot) return { ok: false, reason: 'edge', msg: BALCONY_TEXT.bed };
  const other = (state?.items || []).find((row) => row.id !== excludeId && row.rx === spot.x);
  if (other) return { ok: false, reason: 'overlap', msg: BALCONY_TEXT.taken(cultivationDef(other.protoClass)?.label || 'garden') };
  return { ok: true, spotX: spot.x };
}

/** placementCheck in a model home: one of its spots, free (but `excludeId`), big enough; `spotX` its middle, `spotY` its ground. */
function modelYardCheck(state, def, rx, excludeId, y = null) {
  const spots = modelSpots(state);
  if (!spots.length) return { ok: false, reason: 'loading', msg: MODEL_YARD_TEXT.loading };
  if (!spots.some((s) => modelSpotTakes(s, def))) return { ok: false, reason: 'balcony', msg: MODEL_YARD_TEXT.notHere };
  const spot = modelSpotAt(state, rx, y);
  if (!spot) return { ok: false, reason: 'edge', msg: MODEL_YARD_TEXT.bed };
  if (!modelSpotTakes(spot, def)) return { ok: false, reason: 'edge', msg: def.kind === 'patch' ? MODEL_YARD_TEXT.noTree : MODEL_YARD_TEXT.tooBig };
  const other = standsIn(state, spot, excludeId);
  if (other) return { ok: false, reason: 'overlap', msg: MODEL_YARD_TEXT.taken(cultivationDef(other.protoClass)?.label || 'garden') };
  const paired = modelPairRefusal(state, spots, spot, def, excludeId);
  if (paired) return { ok: false, reason: 'edge', msg: paired };
  return { ok: true, spotX: spot.x, spotY: spot.y };
}

/**
 * A movable fixture's usual spot, x from the house's centre: the Mailbox at the house's sign
 * corner (`at.mailboxX`, it follows the house style; null without it), the Magic Rock right
 * of the door (inc_homes.js homes_demo_frontyard 2469-2471), the dispatcher past the signpost.
 */
export function usualFixtureRx(layout, id, at = {}) {
  if (id === 'mailbox') return Number.isFinite(at.mailboxX) ? Math.round(at.mailboxX - layout.houseX) : null;
  if (id === 'rock') return STREET_ROCK.houseDx;
  if (id === 'dispatcher') return dispatcherDefaultRx(layout);
  if (id === 'radio') return RADIO_USUAL_DX;
  return null;
}

/**
 * What movable fixture `id` keeps clear of: the other fixtures where they stand (each moved
 * one at its saved spot, the rest at their usual ones; `at` adds the drawn Mailbox and the
 * door and its mat) and the cultivations (but `excludeId`), in world x.
 */
export function fixtureObstacles(state, id, { excludeId = null, at = {} } = {}) {
  const layout = homeStreetLayout(state);
  const spot = (other) => {
    if (other === 'dispatcher' && dispatcherAway(state)) return undefined;
    if (other === 'radio' && !radioOut(state)) return undefined;
    const rx = savedFixtureRx(state, other) ?? usualFixtureRx(layout, other, at);
    return rx == null ? undefined : layout.houseX + rx;
  };
  const where = { ...at, mailboxX: spot('mailbox'), rockX: spot('rock'), dispatcherX: spot('dispatcher'), radioX: spot('radio') };
  const items = (state?.items || []).filter((row) => row.id !== excludeId).map((row) => ({
    x: layout.houseX + row.rx,
    half: footprint(row.protoClass),
    label: cultivationDef(row.protoClass)?.label,
  }));
  return { fixtures: streetFixtures(layout, where).filter((f) => f.id !== id), items };
}

/**
 * Where movable fixture `id` stands on the home street, x from the house's centre (null in a
 * back yard, or for the Mailbox without `at.mailboxX`). The Magic Rock stands in its usual spot
 * until moved; a moved one (and the dispatcher and the Mailbox always) stands at its spot, or
 * the nearest that is clear of the other fixtures and the cultivations (but `excludeId`).
 * G1138: the Mailbox's usual spot is off the house's left corner, so it moves with the house
 * art (G796) and could land on a saved garden; an unmoved Mailbox steps aside like a moved one.
 */
export function fixtureRx(state, id, { excludeId = null, at = {} } = {}) {
  if (isBackYard(state) || isBalcony(state) || isTreeYard(state) || isBogCellar(state) || isModelYard(state) || !MOVABLE_FIXTURES[id]) return null;
  if (id === 'dispatcher' && dispatcherAway(state)) return null;
  if (id === 'radio' && !radioOut(state)) return null;
  const layout = homeStreetLayout(state);
  const saved = savedFixtureRx(state, id);
  const usual = usualFixtureRx(layout, id, at);
  if (saved == null && usual == null) return null;
  if (saved == null && id === 'rock') return usual;
  return fixtureSpot(layout, id, saved ?? usual, fixtureObstacles(state, id, { excludeId, at })) - layout.houseX;
}

/**
 * Where the Mail Dispatcher stands on the home street, x from the house's centre: its saved
 * spot (or the usual one), or the nearest that is clear of the fixtures and of the
 * cultivations (but `excludeId`). `at` adds the drawn Mailbox and door x (home-street-fixtures
 * streetFixtures). Null in a back yard, or while it is put away (report 153).
 */
export function dispatcherRx(state, { excludeId = null, at = {} } = {}) {
  return fixtureRx(state, 'dispatcher', { excludeId, at });
}

/**
 * Report 153: the owner puts the Mail Dispatcher away. Its last spot stays saved for when it
 * is put out again. False when there is nothing to put away (a back yard, or already away).
 */
export function putAwayDispatcher(state) {
  if (!state || isBackYard(state) || isTreeYard(state) || isBogCellar(state) || isModelYard(state) || dispatcherAway(state)) return false;
  state[DISPATCHER_AWAY_KEY] = true;
  return true;
}

/**
 * Report 153: stand the Mail Dispatcher on the street again, at its last spot if it still fits
 * there (cultivations planted while it was away may have taken it), else at the usual spot
 * (which steps aside as always). Returns { ok, kept, rx } (rx: x from the house's centre), or
 * { ok: false } when it is not away.
 */
export function putOutDispatcher(state, { at = {} } = {}) {
  if (!state || isBackYard(state) || isTreeYard(state) || isBogCellar(state) || isModelYard(state) || !dispatcherAway(state)) return { ok: false };
  delete state[DISPATCHER_AWAY_KEY];
  const key = MOVABLE_FIXTURES.dispatcher.key;
  const saved = savedFixtureRx(state, 'dispatcher');
  let kept = false;
  if (saved != null) {
    const layout = homeStreetLayout(state);
    kept = fixtureFits(layout, 'dispatcher', layout.houseX + saved, fixtureObstacles(state, 'dispatcher', { at })).ok;
    if (!kept) delete state[key];
  }
  return { ok: true, kept, rx: fixtureRx(state, 'dispatcher', { at }) };
}

/**
 * G1245: the owner puts the Vine Radio away. Its spot and its music stay saved for when it is put
 * out again. False when there is nothing to put away.
 */
export function putAwayRadio(state) {
  if (!state || isBackYard(state) || isTreeYard(state) || isBogCellar(state) || isModelYard(state) || !radioOut(state)) return false;
  delete state[RADIO_OUT_KEY];
  return true;
}

/**
 * G1245: stand the Vine Radio on the street: at its last spot if it still fits there, else its
 * usual one (just right of the Butler Box), stepping aside as the other fixtures do. Returns
 * { ok, kept, rx } (rx: x from the house's centre), or { ok: false } when it is already out.
 */
export function putOutRadio(state, { at = {} } = {}) {
  if (!state || isBackYard(state) || isTreeYard(state) || isBogCellar(state) || isModelYard(state) || radioOut(state)) return { ok: false };
  state[RADIO_OUT_KEY] = true;
  const key = MOVABLE_FIXTURES.radio.key;
  const saved = savedFixtureRx(state, 'radio');
  let kept = false;
  if (saved != null) {
    const layout = homeStreetLayout(state);
    kept = fixtureFits(layout, 'radio', layout.houseX + saved, fixtureObstacles(state, 'radio', { at })).ok;
    if (!kept) delete state[key];
  }
  return { ok: true, kept, rx: fixtureRx(state, 'radio', { at }) };
}

/** G1245: the Vine Radio's music choice (cult.radio), normalized. */
export function radioState(state) {
  return normalizeRadioState(state?.[RADIO_STATE_KEY]);
}

/** G1245: keep a new music choice with the street (an empty one saves nothing). */
export function setRadioState(state, next) {
  if (!state || isBackYard(state) || isTreeYard(state) || isBogCellar(state) || isModelYard(state)) return null;
  const radio = normalizeRadioState(next);
  if (radio.pick || radio.on) state[RADIO_STATE_KEY] = radio;
  else delete state[RADIO_STATE_KEY];
  return radio;
}

/** The nearest free spot to `rx` (searching outward), or null. */
export function nearestFreeRx(state, protoClass, rx, excludeId = null, opts = {}) {
  const start = Math.round(finite(rx, 0));
  // A model home's spots are few and fixed: the nearest free one that takes it.
  if (isModelYard(state)) return freeModelSpots(state, excludeId, protoClass).sort((a, b) => Math.abs(a.x - start) - Math.abs(b.x - start))[0]?.x ?? null;
  for (let d = 0; d < 7000; d += 10) {
    for (const x of d ? [start + d, start - d] : [start]) {
      if (placementCheck(state, protoClass, x, excludeId, opts).ok) return x;
    }
  }
  return null;
}

/**
 * cultivation_purchase: level gate, imagination spend, choose_one end item.
 * @param {{ level?: number, imagination?: number }} pc  mutated (imagination)
 */
export function cultivate(state, pc, protoClass, rx, opts = {}) {
  const def = cultivationDef(protoClass);
  if (!def) return { ok: false, reason: 'invalid', msg: 'Invalid choice.' };
  const choice = cultivationChoices(state, pc).find((row) => row.protoClass === protoClass);
  if (!choice) return { ok: false, reason: 'full', msg: "You can't place any more of those." };
  if (Math.floor(finite(pc.level, 1)) < def.minLevel) {
    return { ok: false, reason: 'level', msg: `You're not high enough level. Need ${def.minLevel}` };
  }
  if (Math.floor(finite(pc.imagination, 0)) < choice.cost) {
    return { ok: false, reason: 'img', msg: "You don't have enough imagination." };
  }
  // Austin 2026-12-05: no count per yard (inc_cultivation.js cultivation_purchase 113-117 counts none): the ground decides (placementCheck).
  if (def.kind === 'tower' && (towerItem(state) || isBackYard(state) || isTreeYard(state) || isBogCellar(state))) return { ok: false, reason: 'full', msg: "You can't place any more of those." };
  const fit = placementCheck(state, protoClass, rx, null, { machines: opts.machines, ladderX: opts.ladderX, y: opts.y });
  if (!fit.ok) return fit;
  // The balcony: in the middle of its spot.
  if (Number.isFinite(fit.spotX)) rx = fit.spotX;
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  // cultivation_purchase: the Tower places its proto; everything else picks an end item.
  const endClass = def.kind === 'tower'
    ? TOWER_PROTO
    : def.endItems[Math.min(def.endItems.length - 1, Math.floor(rng() * def.endItems.length))];
  pc.imagination = Math.floor(finite(pc.imagination, 0)) - choice.cost;
  const item = {
    id: state.nextId++,
    protoClass,
    endClass,
    rx: Math.round(finite(rx, 0)),
    placedAt: Math.floor(finite(opts.now, Date.now())),
    wear: 0,
  };
  state.items.push(item);
  return { ok: true, item, cost: choice.cost, label: def.label, count: countCultivations(state) };
}

/**
 * Each proto's onRemoved (items/proto_<x>.js 132-136): pc.runDropTable(<table>) when the worn-out
 * item is removed. The three herb gardens share the crop gardens' tables, as in the source.
 */
export const CULT_REMOVE_TABLES = Object.freeze({
  proto_barnacle_pod: 'cult_remove_barnacle_pod',
  proto_beryl_rock: 'cult_remove_beryl_rock',
  proto_crop_garden_large: 'cult_remove_garden_large',
  proto_crop_garden_medium: 'cult_remove_garden_medium',
  proto_crop_garden_small: 'cult_remove_garden_small',
  proto_dirt_pile: 'cult_remove_dirt_pile',
  proto_dullite_rock: 'cult_remove_dullite_rock',
  proto_firefly_hive: 'cult_remove_firefly_hive',
  proto_herb_garden_large: 'cult_remove_garden_large',
  proto_herb_garden_medium: 'cult_remove_garden_medium',
  proto_herb_garden_small: 'cult_remove_garden_small',
  proto_jellisac_mound: 'cult_remove_jellisac_mound',
  proto_metal_rock: 'cult_remove_metal_rock',
  proto_patch: 'cult_remove_patch',
  proto_peat: 'cult_remove_peat_bog',
  proto_sparkly_rock: 'cult_remove_sparkly_rock',
});

/** The drop table a removed item pays (a worn-out one only, as only the proto had onRemoved's table); null otherwise. */
export function removeDropTable(item) {
  return item?.depleted === true ? CULT_REMOVE_TABLES[item.protoClass] || null : null;
}

export function removeCultivation(state, id) {
  const item = state.items.find((row) => row.id === Number(id));
  if (!item) return { ok: false, reason: 'missing' };
  // A finished Tower is a building (furniture_tower_chassis has no remove verb).
  if (item.endClass === TOWER_CHASSIS) return { ok: false, reason: 'built', msg: 'Your Tower is built; it stays.' };
  state.items = state.items.filter((row) => row !== item);
  delete state.gardens[item.id];
  return { ok: true, item, label: cultivationDef(item.protoClass).label };
}

/** Nudge (move) a cultivation: cultivation_start can_nudge_cultivations needs Nudgery 1. */
export function nudgeCultivation(state, id, rx, learnedSkills = [], { machines = [], ladderX = null, y = null } = {}) {
  const item = state.items.find((row) => row.id === Number(id));
  if (!item) return { ok: false, reason: 'missing' };
  if (!learnedSkills.includes(NUDGE_SKILL)) {
    return { ok: false, reason: 'skill', msg: 'Nudging cultivated things takes the Nudgery skill.' };
  }
  const fit = placementCheck(state, item.protoClass, rx, item.id, { machines, ladderX, y });
  if (!fit.ok) return fit;
  item.rx = Number.isFinite(fit.spotX) ? fit.spotX : Math.round(finite(rx, item.rx));
  return { ok: true, item };
}

/** getMaxWearMultiplier: 1.0, + 0.05 a restore, at most 2.0. */
export function lifespanMultiplier(item) {
  return 1 + LIFESPAN_STEP * Math.max(0, Math.min(MAX_LIFE_STEPS, Math.floor(finite(item?.lifeSteps, 0))));
}

/**
 * getMaxWear: cultivation_max_wear x the multiplier. `opts.maxWear` (QA
 * &cultwear=N) replaces the base uses so an item wears out in N.
 */
export function maxWear(item, opts = {}) {
  const base = finite(opts.maxWear, 0) > 0 ? Math.floor(opts.maxWear) : cultivationDef(item?.protoClass)?.maxWear || 0;
  return base * lifespanMultiplier(item);
}

/** include/cultivation.js addWear: returns depleted once wear reaches max. */
export function addWear(state, id, wear = 1, opts = {}) {
  const item = state.items.find((row) => row.id === Number(id));
  if (!item) return { ok: false, reason: 'missing' };
  // addWear: an item that is already depleted takes no more wear.
  if (item.depleted) return { ok: false, reason: 'depleted', item };
  const max = maxWear(item, opts);
  if (!max) return { ok: true, item, depleted: false };
  item.wear += Math.max(0, Math.floor(finite(wear, 1)));
  return { ok: true, item, depleted: item.wear >= max, left: Math.max(0, 1 - item.wear / max) };
}

/** Lifespan left as a 0..1 fraction (buildConfig lifespan.percentage_left). */
export function lifespanLeft(item, opts = {}) {
  if (item?.depleted) return 0;
  const max = maxWear(item, opts);
  return max ? Math.max(0, 1 - item.wear / max) : 1;
}

/** Uses until it wears out (for the Cultivate card), rounded up. */
export function usesLeft(item, opts = {}) {
  if (item?.depleted) return 0;
  return Math.max(0, Math.ceil(maxWear(item, opts) - (item?.wear || 0)));
}

/** The live cultivations other systems draw and run (protos are inert). */
export function liveItems(items) {
  return (items || []).filter((row) => !row.depleted);
}

/**
 * replaceWithDepleted: the item becomes its proto in place, keeping the
 * multiplier, the restorer and (Wine of the Dead) wotd. Its garden plots are
 * gone; a restore plants a fresh garden_new. Each depletion is a new proto
 * (a new tsid in the source), so `cycle` names a fresh project.
 */
export function depleteCultivation(state, id, opts = {}) {
  const item = state.items.find((row) => row.id === Number(id));
  if (!item) return { ok: false, reason: 'missing' };
  const def = cultivationDef(item.protoClass);
  if (def.kind === 'tower') return { ok: false, reason: 'tower' };
  if (item.depleted) return { ok: false, reason: 'depleted', item };
  item.depleted = true;
  item.cycle = (item.cycle || 0) + 1;
  if (opts.wotd) item.wotd = true;
  delete state.gardens[item.id];
  return { ok: true, item, label: def.label, jobId: restoreJobId(item, state) };
}

/** The proto's project id (items/proto_*.js setJobData 'proto-'+tsid); the back yard's have their own. */
export function restoreJobId(item, state = null) {
  // R99 / #2071: the gardens of a second apartment, treehouse, or extra Quarter lot have their room's number in it.
  const room = Number(state?.homeRoom) > 0 ? Number(state.homeRoom) : '';
  return `home-proto-${isBackYard(state) ? (room ? `lot${room}-` : 'back-') : isBalcony(state) ? `apt${room}-` : isTreeYard(state) ? `tree${room}-` : isBogCellar(state) ? `bog${room}-` : isModelYard(state) ? `model${room}-` : ''}${item.id}-${item.cycle || 1}`;
}

/**
 * A restore project's words (I1410): quests/quest.js getDesc 196-211 put this in place of the job's own
 * "This project is to create a ..." for anything worn out, with the end item's name_single. Every garden's
 * end item is garden_new, "Garden"; its size and kind stay in the title. The Tower has its own line
 * ("Create a Tower here!") and never comes here. PURE.
 */
export function restoreDescription(protoClass) {
  const def = cultivationDef(protoClass);
  const name = def?.kind === 'garden' ? 'Garden' : def?.label || 'thing';
  return `This ${name} has been depleted! Complete this project to restore it to its youthful state.`;
}

/** Reward multiplier the restore pays (quest.js: spirit.getMaxWearMultiplier()). */
export function restoreRewardMultiplier(item) {
  return lifespanMultiplier(item);
}

/**
 * quest.js doJobEffects type 5: a new end item (choose_one), wear 0, and the
 * multiplier + 0.05 unless the proto was made by Wine of the Dead. A player
 * who restored it last time sets times_restored = 1 + (multiplier - 1) / .05.
 * The restorer is the player whose contribution finished the project (doJobEffects'
 * pc, 1897-1904 s.restorer = pc): opts.byMe false = someone else finished it (online,
 * street-jobs-feature), so this player counts nothing now and is not its restorer next
 * time (#860). times_restored is one counter (achievements_set, set to the best): the
 * gain is over opts.timesBest, the best of every yard, else this yard's.
 */
export function restoreCultivation(state, id, opts = {}) {
  const item = state.items.find((row) => row.id === Number(id));
  if (!item) return { ok: false, reason: 'missing' };
  if (!item.depleted) return { ok: false, reason: 'live', item };
  const def = cultivationDef(item.protoClass);
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const before = lifespanMultiplier(item);
  const steps = Math.max(0, Math.min(MAX_LIFE_STEPS, Math.floor(finite(item.lifeSteps, 0))));
  const byMe = opts.byMe !== false;
  let times = 0;
  if (item.wotd) {
    // The wotd branch keeps the multiplier and sets no restorer.
    delete item.restorer;
  } else {
    if (item.restorer && byMe) times = 1 + steps;
    item.lifeSteps = Math.min(MAX_LIFE_STEPS, steps + 1);
    if (byMe) item.restorer = true;
    else delete item.restorer;
  }
  delete item.wotd;
  delete item.depleted;
  // #883: the end item the realtime server chose for a restoration finished at a shared home
  // (opts.endClass, the same one the site wrote for every visitor), else choose_one here.
  item.endClass = def.endItems.includes(opts.endClass)
    ? opts.endClass
    : def.endItems[Math.min(def.endItems.length - 1, Math.floor(rng() * def.endItems.length))];
  item.wear = 0;
  item.placedAt = Math.floor(finite(opts.now, Date.now()));
  const best = Math.max(state.timesRestored || 0, Math.floor(finite(opts.timesBest, 0)));
  const gain = Math.max(0, times - best);
  if (times > (state.timesRestored || 0)) state.timesRestored = times;
  return { ok: true, item, label: def.label, before, after: lifespanMultiplier(item), times, timesGain: gain };
}

/**
 * home_get_yard_expansion_costs (exterior): the next expansion costs
 * FRONTYARD_EXPAND_COSTS[expansions so far] iMG; each side stops at its max.
 * The back yard (interior): BACKYARD_EXPAND_COSTS[expansions so far], one
 * way only (to the left), `count` expansions left (houses_expand_yard).
 */
export function quoteYardExpansion(state, pc = {}, side = 'right') {
  // The balcony is the size of its art.
  if (isBalcony(state)) return { side, cost: 0, count: 0, countLeft: 0, countRight: 0, ok: false, reason: 'balcony', msg: BALCONY_TEXT.expand };
  if (isTreeYard(state)) return { side, cost: 0, count: 0, countLeft: 0, countRight: 0, ok: false, reason: 'treehouse', msg: TREE_YARD_TEXT.expand };
  if (isBogCellar(state)) return { side, cost: 0, count: 0, countLeft: 0, countRight: 0, ok: false, reason: 'bog_cellar', msg: BOG_CELLAR_TEXT.expand };
  if (isModelYard(state)) return { side, cost: 0, count: 0, countLeft: 0, countRight: 0, ok: false, reason: 'model', msg: MODEL_YARD_TEXT.expand };
  const seg = yardSegments(state);
  if (isBackYard(state)) {
    const costs = HOME_LIMITS.BACKYARD_EXPAND_COSTS;
    const done = state.yardLeft || 0;
    const count = Math.max(0, HOME_LIMITS.MAX_BACKYARD_SEGMENTS - seg.left);
    const cost = costs[Math.min(done, costs.length - 1)];
    const base = { side: 'left', cost, count, countLeft: count, countRight: 0 };
    if (count <= 0) return { ...base, ok: false, reason: 'already_max_size', msg: "This yard can't be expanded anymore." };
    if (Math.floor(finite(pc.imagination, 0)) < cost) {
      return { ...base, ok: false, reason: 'img', msg: 'You need more imagination' };
    }
    return { ...base, ok: true };
  }
  const remainLeft = HOME_LIMITS.MAX_FRONTYARD_LEFT_SEGMENTS - seg.left;
  const remainRight = HOME_LIMITS.MAX_FRONTYARD_RIGHT_SEGMENTS - seg.right;
  const done = (state.yardLeft || 0) + (state.yardRight || 0);
  const costs = HOME_LIMITS.FRONTYARD_EXPAND_COSTS;
  const cost = costs[Math.min(done, costs.length - 1)];
  const remain = side === 'left' ? remainLeft : remainRight;
  const base = { side, cost, countLeft: remainLeft, countRight: remainRight };
  if (side !== 'left' && side !== 'right') return { ...base, ok: false, reason: 'side' };
  if (remain <= 0) return { ...base, ok: false, reason: 'already_max_size', msg: 'That side of your street is as long as it gets.' };
  if (Math.floor(finite(pc.imagination, 0)) < cost) {
    return { ...base, ok: false, reason: 'img', msg: `Expanding costs ${cost.toLocaleString()} iMG.` };
  }
  return { ...base, ok: true };
}

export function expandYard(state, pc, side = 'right') {
  const quote = quoteYardExpansion(state, pc, side);
  if (!quote.ok) return quote;
  pc.imagination = Math.floor(finite(pc.imagination, 0)) - quote.cost;
  const back = isBackYard(state);
  if (back || side === 'left') state.yardLeft += 1;
  else state.yardRight += 1;
  const seg = yardSegments(state);
  // home_add_expansion: max_expansions:yard (back) / :street (front) once the last one is bought.
  const maxed = back
    ? seg.left >= HOME_LIMITS.MAX_BACKYARD_SEGMENTS
    : seg.left >= HOME_LIMITS.MAX_FRONTYARD_LEFT_SEGMENTS && seg.right >= HOME_LIMITS.MAX_FRONTYARD_RIGHT_SEGMENTS;
  return { ok: true, cost: quote.cost, side: back ? 'left' : side, segments: seg, maxed, layout: homeStreetLayout(state) };
}

/**
 * firefly_hive.js spawner: one Firefly every spawn_interval (60 s) up to
 * max_count (10) around the hive (spawn_radius 200).
 */
export const FIREFLY_HIVE = Object.freeze({ intervalMs: 60_000, maxCount: 10, radius: 200 });

export function hiveFireflyCount(item, now = Date.now()) {
  const elapsed = Math.max(0, finite(now, 0) - (item?.placedAt || 0));
  return Math.min(FIREFLY_HIVE.maxCount, 1 + Math.floor(elapsed / FIREFLY_HIVE.intervalMs));
}

/** Where a hive's Fireflies hover now ({ dx, dy } from the hive), one per Firefly it has spawned (homes-feature cultivationNodes; the site's HomeYard::homeNodes). */
export function hiveFireflySpots(item, now = Date.now()) {
  const n = hiveFireflyCount(item, now);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.6;
    out.push({ dx: Math.round(Math.cos(a) * FIREFLY_HIVE.radius * 0.6), dy: -40 - (i % 3) * 22 });
  }
  return out;
}

/** Seed a lived-in demo yard (QA routes). Ignores cost and level. */
export function cultivateDemoYard(state, now = Date.now()) {
  if (isBackYard(state)) {
    // The back yard: two more segments, a garden, a patch and a rock left of the house.
    state.yardLeft = Math.max(state.yardLeft, 2);
    const rich = { level: 60, imagination: 1e9 };
    for (const [protoClass, rx] of [['proto_herb_garden_small', -260], ['proto_patch', -560], ['proto_beryl_rock', -820]]) {
      const at = nearestFreeRx(state, protoClass, rx);
      if (at != null) cultivate(state, rich, protoClass, at, { now, rng: () => 0 });
    }
    return state;
  }
  const plan = [
    ['proto_crop_garden_medium', -520],
    ['proto_patch', 470],
    ['proto_metal_rock', 760],
    ['proto_peat', 1010],
    ['proto_herb_garden_small', 1250],
    ['proto_barnacle_pod', 1560],
  ];
  // The demo yard is two segments longer on the right, so nothing crowds the house.
  state.yardRight = Math.max(state.yardRight, 2);
  const rich = { level: 60, imagination: 1e9 };
  for (const [protoClass, rx] of plan) {
    const at = nearestFreeRx(state, protoClass, rx);
    if (at != null) cultivate(state, rich, protoClass, at, { now, rng: () => 0 });
  }
  return state;
}
