/**
 * The Quarter's house lots (register G1186; rules, sources and the remake's choices in
 * js/quarter.js). On a block street (`street.quarter`) each lot is drawn as:
 * - claimed: its owner's one house style, the one on their home street (G796; Austin 2026-12-05:
 *   "It shouldn't be possible to display one thing for the quarter but another on your street"):
 *   one of Glitch's ten, or the lot's own house without its For Sale sign (as Glitch: a bought lot
 *   kept its house, #775) while they pick it in Customize your house (drawnHouse); its number over it,
 *   "Owned by <name>", and a name sign (js/quarter-lot-look.js). Clicking it takes you to the owner's home
 *   street through the visit (G328: features/neighbours-mp-feature.js visitHome, the player menu's
 *   "Visit Home Street"); your own takes you home.
 * - for sale: the lot's meadow house deco with its For Sale sign (door-sign-art.js, the deco's
 *   `sign` clip, DoorView.as 228-232) and its number, and "Buy this lot" (one each), at the price in
 *   the block's street JSON (`quarter.price`, js/quarter.js lotPrice; 2026-11-30: Glitch's own
 *   prices). It asks first ("Buy this lot for 4,000 currants?"), greyed with the familiar's line when
 *   the purse is short (inc_houses.js:348). Selling it back pays 80% of what was paid (pols_sellHouse),
 *   nothing for a lot claimed while lots were free; it asks first too, naming what comes back.
 *   Solo the save's purse pays and is paid (the slice keeps `paid`); online the site's ledger does,
 *   and the server's answer carries the currants and the op, applied to the purse once through the
 *   trade slice (ledgerReceipt), as change-name.js applies its receipt.
 *
 * - an apartment (Austin 2026-11-29; an apartment floor, js/quarter.js apartment quarters): the
 *   floor's own door decos (tools/build-tower-floors.mjs: the door, its For Sale plaque over it and
 *   its number in the door's digits, behind the hall's props); claimed hides the plaque. Its door
 *   opens the apartment itself (Austin 2026-11-30, js/apartment.js): the owner's "Enter your
 *   apartment" goes in (homes-feature enterApartment, the hall being the way back); online a
 *   visitor has the house door's verbs, Go inside with a key, else Knock on the door, and lands in
 *   the owner's apartment as the site shows it (neighbours-mp-feature visitApartment). The owner's
 *   home street stays theirs, reached by Home.
 *
 * - a model home (ours, Austin 2026-12-26, own-a-model-home; a street whose `quarter.kind` is 'model'): the lot's own
 *   house always, whatever its owner's house style and however they turned it (frontOf), its windows lit by that home's
 *   own lamps, its owner's name on the lot's mailbox or not. Its door is the home itself, a room of its own numbered from
 *   1 ("model:1"): the owner's goes in (homes-feature enterModelHome), a visitor's is let in, opened by that home's key
 *   or knocked at (neighbours-mp-feature visitModelHome). It has the Quarter lot's slot, brings back half, and is never
 *   moved into or out of.
 *
 * Online the claims are everyone's: the realtime server (groddle-afternoon-server quarter.go)
 * checks a claim and asks the site (src/Quarter.php), which keeps it; every player on the block
 * hears `quarter_lots` and reads the owners from the site (GET groddle/v1/quarter/<tsid>).
 * Solo: your own lot (the feature's save slice) and For Sale houses, nobody else.
 *
 * One of each kind per player (Austin 2026-11-30): a Quarter lot across every block of every quarter
 * and an apartment across every floor (pols_canBuy has_other, judged per kind: homeKind). Online the
 * site's answer names what you hold of each kind (`held`, each with its street: Marylpole Mount Quarter
 * and Mien Evoke Quarter both have an 1105; `mine` the block's kind), solo the slice ({ lot, apartment })
 * does. Selling one never touches the other: the give-up names its kind. The home street's quarter arm
 * (home-street-mp-feature) asks quarterGo to take you to your Quarter lot (never an apartment, #854).
 *
 * QA: canvas data quarterLots ("1105:7,1115:9"), quarterMine (your lot), quarterLast (the last
 * line); window.groddleQuarter { claim(lot), release(), refresh(), state } on a local host.
 * Solo demo: ?autostart=1&questoffer=off&streetdemo=GQRMM1100BLOCK1 (or GQRME1100BLOCK1, Mien
 * Evoke Quarter; &quarterlot=1135 claims that lot for you first, held free as from before prices;
 * &quartercurrants=N sets the purse, to see a lot you can or can't afford).
 * Roofs (solo, #1008): &roofhouse=<block>:<lot> holds that lot and makes its house your style (js/qa-roofs.js ?qa=roofs).
 * Returning holder (solo): &homesteaderdemo=1 with a home (&homedemo=interior): a lot held from before, then
 * Homesteader and the furnishings, as a lot holder sees it on the first visit after the update.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { anchorBottomCentre } from '../sprite-feet.js?v=71ae6b18';
import { doorSaleArt } from '../door-sign-art.js?v=e9759562';
import { hasSnowHatch } from '../snow-homes.js?v=4369ad32';
import { SNOW_HATCH_TEXT, battlementsAt, drawBattlementHatch, snowHatchVerb } from '../snow-hatch.js?v=2f20bd60';
import { SNOW_HOUSES, SNOW_HOUSE_PICKS, lotHouseName, lotHouseRoofLines, snowHouseId, snowHouseSprite } from '../lot-houses.js?v=7cf712c4';
import { textureFromUrl, isLoaded, onLoaded } from '../textures.js?v=fd83a729';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { hallDoorsOf } from '../door-gnome.js?v=84749cec';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { closedHomeQuarterOf, closedQuarterGate, closedQuarterLine, closedRoadText } from '../home-quarter-road.js?v=a27a8d3c';
import { ROOM_KINDS, isRoomOf } from '../home-kinds.js?v=c82a73fb';
import { cleanRoomNo, freeRoomNo, homeRoomKey, homeRoomOfKey, placeName } from '../home-rooms.js?v=6bb87bd6';
import { doorAccessVerb } from '../door-access.js?v=132890cd';
import { HOME_APARTMENT_TSID } from '../homes.js?v=c4c316c8';
import { abodeReturnStillValid, snapshotAbodeOrigin } from '../abode-return.js?v=a1236db2';
import { HOUSE_STYLES, houseLines, houseLot } from '../home-house.js?v=3beb44b2';
import { dressDeco, dressHouse } from '../home-front.js?v=92abe15f';
import { openHouseCustomize, STREET_GROUND_Y, homesFeature, houseContainer, houseOf } from './homes-feature.js?v=10c0861b';
import { SIGN_FIRST_ARM_Y, SIGN_POST_H, addQuarterBoard, addSignBoard, signArmWidth, signLabel } from '../street-render.js?v=f5da0618';
import { homeStreetLayout } from '../home-cultivation.js?v=31fe7489';
import { signpostX } from '../home-street-fixtures.js?v=db14c1f3';
import { loadStreetData } from '../street-loader.js?v=40f3b4b8';
import { openNamePrompt } from '../ui/name-prompt.js?v=49f41661';
import { HOMESTEADER, furnishedText } from '../old-house-storage.js?v=6b1142ab';
import { APARTMENT, APARTMENT_ROOM_TEXT } from '../apartment.js?v=bbf46615';
import { aptPieceUrl } from '../apartment-style.js?v=01485fb3';
import { wantsHiresDecos } from '../deco-hires.js?v=bb69728d';
import { isBogApartmentStreet, bogBoardWords } from '../bog-apartments.js?v=1f5b2a60';
import { APARTMENT_PLATE_TEXT, NAME_PLATE, apartmentPlateBox, apartmentPlateVerb, apartmentPlateWords } from '../apartment-name-plate.js?v=b29a0fd1';
import { ownerIsStaff, staffPlaqueAt, staffPlaqueView } from '../staff-plaque.js?v=af037863';
import { walkFloorAt } from '../group-hall-lot.js?v=69600f67';
import { openTreehousePicker } from '../ui/treehouse-picker.js?v=88a86aaf';
import { refreshHousePicker } from '../ui/house-picker.js?v=4faec9f6';
import {
  LOT_LOOK_TEXT,
  LOT_NAME_MAX,
  LOT_NAME_RESTRICT,
  LOT_MAILBOX,
  QUARTER_LOT_WORD,
  lotMailboxAt,
  mailboxWords,
  applyLookChange,
  lookChangeLine,
  lookSlice,
  lookVerbs,
  lotSignLines,
  normalizeLotLook,
  withLooks,
  HIDDEN_OWNER,
  ownerNameShown,
} from '../quarter-lot-look.js?v=02205595';
import {
  QUARTER_TEXT,
  blockLots,
  blockOf,
  homeBuyCard,
  lotHouseOf,
  isSnowStreet,
  modelHouseOf,
  pickedHouse,
  SNOW_TEXT,
  friendApartment,
  homeArm,
  isQuarterLot,
  apartmentQuarterAt,
  isApartmentStreet,
  liftFloorNote,
  isSoonFloor,
  soonSignAt,
  SOON_TEXT,
  isQuarterTsid,
  quarterOfStreet,
  QUARTERS,
  judgeClaim,
  lotName,
  lotOf,
  lotArrival,
  lotsKey,
  myLotsOnBlock,
  normalizeHeld,
  normalizeLots,
  normalizeQuarterSlice,
  quarterSliceSave,
  homeKind,
  homeSlot,
  HOME_KINDS,
  isModelStreet, modelSizeOf,
  modelLayoutOf,
  quarterTextFor,
  refusalText,
  lotPrice,
  sellBack,
  abodeSlotSummary,
  normalizeHoldings,
  normalizeSlots,
} from '../quarter.js?v=a8fb8153';
import {
  ABODE_DEED_EVENTS,
  ABODE_DEED_TIERS,
  REAL_ESTATE_DEED_1,
  REAL_ESTATE_DEED_2,
  abodeDeedOfferFor,
} from '../abode-deed-quests.js?v=0d391900';
import { acceptOffer, declineOffer } from '../quest-offers.js?v=9f3e9825';
import { parseQuestConversation } from '../quests.js?v=72aff2c7';
import { towerApi } from './home-tower-feature.js?v=3acddfa4';
import { TREEHOUSE_STYLES, TREEHOUSE_TEXT, isTreehouseBlock, treehouseLotName, treehouseQuarterOf } from '../treehouse.js?v=ea0d263e';
import { abodeDeedHint, abodeDeedModel, abodeRows } from '../ui/abode-slots.js?v=6583e136';
import { homeSaleDialog } from '../home-sale.js?v=6590b348';
import { buybackLine } from '../home-buyback.js?v=ef18c428';
import { MOVE_TEXT, canMove, moveChangesHouse, moveCost, moveKind, moveText, moveWhy } from '../home-move.js?v=ef499e1b';

export const QUARTER_FEATURE_ID = 'quarter';
const DECO_BASE = 'assets/decos/groddle/';
const HOUSE_Z = 2;
const PLATE_Z = 4;
/** #807: the name mailbox stands over the houses, beside its own. */
const SIGN_Z = 3;
const REFRESH_GAP_MS = 1500;

let slice = normalizeQuarterSlice(null);
/** #807 solo: your lot's sign ({ showName, name }; online the site keeps it with the lot). */
let soloLook = normalizeLotLook(null);
/** #854 solo: your apartment door's plaque ({ showName }; online the site keeps it with the apartment). */
let soloAptLook = normalizeLotLook(null);
/** Solo: a model home's sign, your name shown or hidden, its own ({ showName }). */
let soloModelLook = normalizeLotLook(null);
/**
 * Solo: your house style is your Quarter lot's own house (picked in Customize your house), shown on your
 * home street and on the lot alike (Austin 2026-12-05). Online the site keeps it with the lot (home_house).
 */
let soloHomeHouse = false;
/** #854 online: the site keeps an apartment's own show_name (its block answer's signKinds names 'apartment'). */
let aptSignOk = false;
/** The same for a model home's sign. */
let modelSignOk = false;

/** The kinds this feature sells and keeps: a Quarter lot, an apartment, a model home (a treehouse is features/treehouse-feature.js). */
const QUARTER_KINDS = Object.freeze([...HOME_KINDS, 'model']);
/** The kinds you hold no more than your slots of, each a room of its own: they are packed up when sold. */
const ROOMS_OF_THEIR_OWN = Object.freeze(['apartment', 'model']);

/** A model home's door (ours). */
export const MODEL_DOOR_TEXT = Object.freeze({
  enterVerb: 'Enter your estate',
  enterTip: (label) => `Into ${label}`,
  visitTip: (name) => `Into ${name ? `${name}'s` : 'their'} estate`,
  givenBack: ({ pieces = 0, items = 0 } = {}) => [
    pieces ? 'Its furniture is back in your Furniture tab.' : '',
    items ? 'What it held waits in a Moving Box in your house.' : '',
  ].filter(Boolean).join(' '),
  packRefused: "Not everything in this home could be packed safely, so it wasn't sold. Everything is still where it was.",
  packKept: 'Not everything in that home could be packed safely, so it all stays in your save. Please send a report so it can be moved home.',
});

/**
 * #790 (round 2): a claimed lot stands the lines of the house it draws: its owner's house style, a
 * Glitch chassis, or the lot's own house (lotHouse; #775, as Glitch's quarter.js create_pols_from_markers
 * 91-113) when that is the style they picked (Austin 2026-12-05: one style everywhere). lotView
 * takes the picture and the lines from one value (drawnHouse), so what a player sees and what holds
 * them can't differ. A chassis house brings its style's plats
 * (home-house.js houseLines: items/catalog_furniture.js furniture_chassis 3334-3523; the Frog, Creepy,
 * Firebog, Whimsy, Shipwreck and Bone houses have lines), holding players and, where the source says,
 * things let go over them, as on the home street. A door-deco house is no chassis: it stands only its roof read off its art (#1008 flat, I367 pitched: lotHouseLines).
 * Our reading (inventions: quarter-house-lines): the quarter templates are lost (js/quarter.js).
 */
export const QUARTER_HOUSE_LINE_PREFIX = 'quarter-house-';

/**
 * PURE: the house lot `spot` draws, its own: { sprite, house }. A lot laid with a chassis house
 * (`spot.house`: { chassis, config, facingRight }, a home-house.js style) draws that chassis; any
 * other lot draws its door deco (`spot.sprite`; house null). Every block today lays Tiny Speck's
 * meadow and Alakol door decos, so a lot stands at most its roof (#1008 flat, I367 pitched).
 */
export function lotHouse(spot) {
  const h = spot?.house;
  const house = h && typeof h === 'object' && HOUSE_STYLES[h.chassis]
    ? { chassis: h.chassis, config: h.config && typeof h.config === 'object' ? h.config : {}, facingRight: h.facingRight === true }
    : null;
  return { sprite: spot?.sprite || '', house };
}

/**
 * PURE (Austin 2026-12-04): a claimed lot showing its own house (its owner's picked style, row
 * `homeHouse`) is mirrored when its owner turned it round on their home street (Flip: the home's house's
 * facingRight, the site's row `house` online, the home's solo). It turns about its middle, so its number,
 * name sign and visit spot (all centred on the lot or set by its symmetric footprint) stay as they are.
 * A lot for sale never turns.
 */
export function lotMirrored(row) {
  return Boolean(row && row.homeHouse === true && row.house?.facingRight === true);
}

/**
 * PURE: the house a lot draws. Claimed: its owner's one house style (Austin 2026-12-05), the lot's own
 * house when they picked it in Customize your house (row `homeHouse`: the site's home_house, solo the
 * quarter slice's), else their Glitch house (row `house`). For sale: the lot's own (lotHouse).
 */
export function drawnHouse(spot, row) {
  if (row && row.homeHouse !== true) return { sprite: '', house: houseOf(row.house || row.style || 'cottage'), owners: true };
  return lotHouse(spot);
}

/**
 * PURE: the lines of the house lot `spot` draws (lotHouse, or drawnHouse's `own`), from its foot ({ lot, x, y,
 * w, h, sprite } in the street's screen space: x - bounds.l, y - bounds.t): a chassis house's style lines, or
 * a door-deco house's roof read off its art (#1008 / #1009, lot-houses.js LOT_HOUSE_ROOFS: the Alakol and
 * small meadow houses' flat roofs; I367, LOT_HOUSE_PITCHED_ROOFS: the large and medium meadow houses' gables), drawn spot.w x spot.h and turned with the lot (lotMirrored `row`). Drawn
 * for sale or claimed alike: what a player sees holds them.
 */
export function lotHouseLines(spot, own = lotHouse(spot), row = null) {
  const prefix = `${QUARTER_HOUSE_LINE_PREFIX}${spot.lot}-`;
  if (own.house) return houseLines(own.house, spot.x, spot.y, { prefix });
  return lotHouseRoofLines(own.sprite || spot.sprite, spot.w, spot.h, { x: spot.x, y: spot.y, mirrored: lotMirrored(row), prefix });
}

/**
 * PURE: the lot as its owner had it: a snow home stands as the winter house picked for it (quarter.js pickedHouse), at that
 * house's size; every other lot as it was laid.
 */
export function pickedSpot(street, spot, row) {
  const sprite = snowHouseSprite(pickedHouse(street, row?.treeStyle));
  return sprite && sprite !== spot.sprite ? { ...spot, sprite, w: SNOW_HOUSES[sprite][0], h: SNOW_HOUSES[sprite][1] } : spot;
}

/**
 * PURE: the owner row a front is drawn by. A model home's is never its owner's house or the way they turned it: the
 * lot's own house, as Glitch's Alakol homes stood (Austin 2026-12-26: "the style is locked").
 */
export function frontOf(street, row) {
  return row && isModelStreet(street) ? { ...row, house: null, homeHouse: true } : row;
}

/** The claimed lots' house lines now in the street's lines (engine.platforms), replaced on every draw. */
function setHouseLines(engine, lines = []) {
  const plats = engine.platforms;
  if (!Array.isArray(plats)) return;
  for (let i = plats.length - 1; i >= 0; i -= 1) {
    if (String(plats[i]?.id || '').startsWith(QUARTER_HOUSE_LINE_PREFIX)) plats.splice(i, 1);
  }
  plats.push(...lines);
}
/** The claimed lots now: Map lot -> { owner, house, style }. */
let lots = new Map();
/**
 * Online: the lot you hold on any block of any quarter, as the site last said (0: none), and its
 * street (two quarters both have an 1105). One lot across every block.
 */
const noHolding = () => ({ street: '', lot: 0, paid: 0 });
/**
 * Online: what you hold of each kind (one of each), as the site last said: { lot, apartment }, each
 * { street, lot, paid } (lot 0: none; paid 0 for one claimed while homes were free).
 */
let held = { lot: noHolding(), apartment: noHolding() };
/** I704: online, the site has said what you hold (until then an empty list means nothing). */
let heldKnown = false;
/** I502: full list of all abodes owned across all kinds ({ street, lot, kind, paid, showName, name, homeHouse, treeStyle }). */
let holdings = [];
/** I502: server-authoritative slot summary ({ base, counts, totalHeld, totalCapacity, bonusUnlocked, bonusUsed, bonusRemaining, canClaim, tiers }). */
let slots = abodeSlotSummary([], 0);
/** I502 solo: extra holdings beyond the 1st of each kind, and unlocked solo bonus slots. */
let soloExtra = [];
let soloBonusUnlocked = 0;
let views = [];
let generation = 0;
let last = '';
/** Online: { client, account, off: [unsubscribe] }. */
let online = null;
/**
 * Online: the site's answer in flight, { tsid, gen, promise, again } (#1031: one per street visit; a
 * request for the street you left never stands in for the one you are on).
 */
let fetching = null;
let fetchedAt = 0;
/** Online: the block street whose owners `lots` holds, as the site last answered ('' until it has). */
let lotsFor = '';
/** #1031: a failed answer is asked again after a short wait, a few times a visit. */
const RETRY_MS = [1000, 2000, 4000, 8000];
let retryIn = 0;
let retries = 0;
let pending = '';
/** The block a claim or give-up was sent from, for naming the lot in the answer. */
let pendingStreet = '';
/** R99: the room of the apartment or model home a give-up was sent for, read before the site's list changes. */
let pendingRoom = 0;
/** Counts what this page bought or sold: a list of homes asked for before the last of them is out of date. */
let heldSeq = 0;
/** Online: `holdings` is the site's own list, asked for since the last home bought or sold (homeRoomsHeld). */
let roomsKnown = false;
/** Not asked for again before this (homeRoomsHeld). */
let roomsAskAt = 0;
/** Online: the site moves homes (its block answer's `moves`, src/Quarter.php move). */
let movesOk = false;
let qaExposed = false;
let homesteaderDemoDone = false;
/** QA (solo) #1008: &roofhouse done once a page. */
let roofHouseDone = false;
let quarterPurseSet = false;

const multiplayer = (engine) => engine?.mode === 'multiplayer' && typeof document !== 'undefined';

function myId(engine) {
  if (!multiplayer(engine)) return -1; // solo: your lot is the slice's
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  return Number(online?.client?.me?.id) || Math.floor(Number(boot.player?.id) || 0);
}

/**
 * Austin 2026-12-01: the owner's name as this viewer may read it ('' when the site kept it back:
 * src/Quarter.php nameShownTo), and the hover line for a claimed lot or apartment door.
 */
function shownOwner(engine, row) {
  return ownerNameShown(row);
}
function ownedLine(engine, row, T = QUARTER_TEXT) {
  const name = shownOwner(engine, row);
  return name ? T.owned(name) : HIDDEN_OWNER.owned;
}

function publish(engine) {
  engine.setData?.('quarterLots', lotsKey(lots));
  engine.setData?.('quarterMine', String(lotOf(lots, myId(engine)) || 0));
  engine.setData?.('quarterLast', last);
  // QA (#1031): '1' while the block's owners are not known yet.
  engine.setData?.('quarterPending', ownersPending(engine) ? '1' : '');
}

function tell(engine, line, ms = 3600) {
  if (!line) return;
  last = line;
  engine.toast?.(line, ms);
  engine.pushActivity?.(line);
  publish(engine);
}

/** The kind of home the street you stand on has (an apartment floor's, a street of model homes', else a Quarter lot's). */
function kindHere(engine) {
  return homeKind(engine.street?.tsid);
}

/** What you hold of a kind: the slice's solo, the site's online. */
function holding(engine, kind) {
  return (multiplayer(engine) ? held : slice)[kind] || noHolding();
}

/** Solo: the sign of your first home of `kind`. */
const soloLookOf = (kind) => ({ lot: soloLook, apartment: soloAptLook, model: soloModelLook })[kind] || normalizeLotLook(null);

/** I502: all abodes owned across all kinds (online from site `holdings`, solo from `slice` + `soloExtra`). */
function holdingsList(engine) {
  if (multiplayer(engine)) {
    if (holdings.length) return holdings;
    const out = [];
    for (const k of QUARTER_KINDS) {
      const h = held[k];
      if (h?.lot) out.push({ street: h.street, lot: h.lot, kind: k, paid: h.paid || 0, homeHouse: k === 'lot' && h.homeHouse === true, showName: true, name: '', treeStyle: h.treeStyle || '', ...(h.room ? { room: h.room } : {}) });
    }
    // #1698: before quarter's askHeld resolves, include any cached treehouse holding from treehouse-feature.
    const th = engine?.query?.('treehouseHeld');
    if (th?.lot) out.push({ street: th.street, lot: th.lot, kind: 'treehouse', paid: th.paid || 0, homeHouse: false, showName: th.showName !== false, name: '', treeStyle: th.style || '', ...(th.room ? { room: th.room } : {}) });
    return out;
  }
  const out = [];
  for (const k of QUARTER_KINDS) {
    const h = slice[k];
    if (h?.lot) out.push({ street: h.street, lot: h.lot, kind: k, paid: h.paid || 0, homeHouse: k === 'lot' && soloHomeHouse, showName: soloLookOf(k).showName, name: k === 'lot' ? soloLook.name : '', treeStyle: h.treeStyle || '', ...(h.room ? { room: h.room } : {}) });
  }
  for (const e of soloExtra) if (e?.lot) out.push({ ...e });
  const th = engine?.query?.('treehouseHeld');
  if (th?.lot) out.push({ street: th.street, lot: th.lot, kind: 'treehouse', paid: th.paid || 0, homeHouse: false, showName: th.showName !== false, name: '', treeStyle: th.style || '', ...(th.room ? { room: th.room } : {}) });
  return out;
}

function holdingsOfKind(engine, kind) {
  return holdingsList(engine).filter((h) => h.kind === kind);
}

function holdingAt(engine, street, lot) {
  const b = blockOf(street)?.tsid || street;
  return holdingsList(engine).find((h) => h.lot === lot && (blockOf(h.street)?.tsid || h.street) === b) || null;
}

function sameHoldingStreet(a, b) {
  if (!a || !b) return false;
  const ba = blockOf(a)?.tsid || a;
  const bb = blockOf(b)?.tsid || b;
  return ba === bb || ba.slice(1) === bb.slice(1);
}

/** R99: the room behind a door of yours: the block's own row says it, else your list of homes; 0 for the first. */
function roomAt(engine, street, lot) {
  const row = blockOf(street) === blockOf(engine.street?.tsid) ? lots.get(lot) : null;
  return cleanRoomNo(row?.room) || cleanRoomNo(holdingAt(engine, street, lot)?.room);
}

/** Recompute `slots` locally from `holdings`, preserving unlocked bonus capacity and deed tiers. */
function recomputeSlots() {
  const unlockedTiers = Array.isArray(slots?.tiers)
    ? slots.tiers.filter((t) => t?.unlocked === true).map((t) => Number(t.tier))
    : null;
  slots = abodeSlotSummary(holdings, Number(slots?.bonusUnlocked) || 0, unlockedTiers);
  return slots;
}

/** I502: current slot summary (online from site `slots`, solo from local holdings + soloBonusUnlocked). */
function currentSlots(engine) {
  return multiplayer(engine) ? slots : abodeSlotSummary(holdingsList(engine), soloBonusUnlocked);
}

/** I502: exported data hooks ready for home-picker & slot UI polish. */
export function getAbodeHoldings(engine) {
  if (multiplayer(engine)) askHeld(engine);
  return holdingsList(engine).map((h) => ({ ...h, label: lotName(h.lot, h.street) }));
}

export function getAbodeSlots(engine) {
  if (multiplayer(engine)) askHeld(engine);
  const s = currentSlots(engine);
  return { ...s, base: { ...s.base }, counts: { ...s.counts }, canClaim: { ...s.canClaim }, tiers: s.tiers.map((t) => ({ ...t })) };
}

function randomDeedOp() {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < 8; i++) bytes[i] = Math.floor(Math.random() * 256);
  return 'deed-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * I502: purchase a hard-earned extra abode slot deed (tier 1: +1 slot, 25k currants + real_estate_deed_1;
 * tier 2: +2 slots, 75k currants + Tier 1 + real_estate_deed_2). Atomic & idempotent on the site.
 */
export async function unlockAbodeSlot(engine, tier) {
  const t = Number(tier);
  const def = ABODE_DEED_TIERS.find((x) => x.tier === t);
  if (!def) return { ok: false, why: 'invalid', text: 'Unknown abode deed tier.' };
  if (!multiplayer(engine)) {
    const unlockedTiers = soloBonusUnlocked >= 3 ? [1, 2] : soloBonusUnlocked >= 1 ? [1] : [];
    if (unlockedTiers.includes(t)) return { ok: false, why: 'already', text: 'You have already unlocked this extra abode deed.', slots: getAbodeSlots(engine) };
    if (def.requiresTier && !unlockedTiers.includes(def.requiresTier)) return { ok: false, why: 'prereq', text: 'Unlock the first extra abode deed first.', slots: getAbodeSlots(engine) };
    const completed = engine?.questState?.completed || engine?.pc?.quests?.completed || engine?.query?.('completedQuests') || [];
    if (!Array.isArray(completed) || !completed.includes(def.quest)) return { ok: false, why: 'quest', text: `Complete "${def.title}" first.`, slots: getAbodeSlots(engine) };
    if ((Number(engine?.pc?.level) || 1) < def.minLevel) return { ok: false, why: 'level', text: `You need to reach level ${def.minLevel} first.`, slots: getAbodeSlots(engine) };
    if (purse(engine) < def.price) return { ok: false, why: 'currants', text: QUARTER_TEXT.notEnough, slots: getAbodeSlots(engine) };
    engine.pc.currants = purse(engine) - def.price;
    noteCurrants(engine.pc, -def.price, 'home', { l: 'Home bought or moved' });
    soloBonusUnlocked += def.slots;
    engine.updateHud?.();
    engine.save?.();
    engine.homeShortcutsChanged?.();
    return { ok: true, status: 'settled', tier: t, slotsAdded: def.slots, currants: def.price, slots: getAbodeSlots(engine) };
  }
  const o = ensureOnline(engine);
  if (!o?.account?.unlockAbodeSlot) return { ok: false, why: 'off', text: QUARTER_TEXT.off, slots: getAbodeSlots(engine) };
  const op = randomDeedOp();
  try {
    const res = await o.account.unlockAbodeSlot(t, op);
    applyReceipt(engine, res, -1);
    if (res?.slots) slots = normalizeSlots(res.slots, holdings);
    engine.homeShortcutsChanged?.();
    if (onBlock(engine)) draw(engine);
    return { ok: true, ...res, slots: getAbodeSlots(engine) };
  } catch (err) {
    if (err?.data?.slots) slots = normalizeSlots(err.data.slots, holdings);
    return { ok: false, status: 'refused', why: err?.data?.why || 'off', text: err?.data?.text || err?.message || QUARTER_TEXT.off, slots: getAbodeSlots(engine) };
  }
}

/**
 * A Quarter closes with its parent street's project (Austin 2026-12-09; js/home-quarter-road.js, the treehouse
 * quarters' rule too: Isalan Interval is street project 284, Mien Evoke 300). `locked` is the world rule,
 * street-jobs-feature streetLocked: your own kept roads do not open a Quarter.
 */
const worldLocked = (engine) => (tsid) => engine?.query?.('streetLocked', tsid);

/** The closed Quarter a block street is in (here by default), or null. */
function closedHere(engine, tsid = engine?.street?.tsid) {
  return isQuarterTsid(tsid) ? closedHomeQuarterOf(tsid, worldLocked(engine)) : null;
}

/** A block you hold a home on (a lot, an apartment or a model home), either tsid prefix. */
function ownBlock(engine, tsid) {
  const here = blockOf(tsid)?.tsid;
  if (!here) return false;
  return QUARTER_KINDS.some((kind) => blockOf(holding(engine, kind).street)?.tsid === here)
    || holdingsList(engine).some((h) => QUARTER_KINDS.includes(h.kind) && blockOf(h.street)?.tsid === here);
}

/** A refusal's words: a closed block's road (closedRoadText), else quarter.js refusalText (a floor kept for something new: its own words). */
function refusal(why, street, opts) {
  // #1732, #1738: a home of this kind held already (or starter house for an estate): selling it is one way, a deed the other.
  if (why === 'have' && opts?.engine) {
    const kind = homeKind(street);
    const hasOwn = Boolean(holding(opts.engine, kind).lot);
    const held = hasOwn ? kind : (kind === 'model' ? 'house' : '');
    return [refusalText(why, street, { held }), abodeDeedHint(abodeSlotCards(opts.engine), { sellable: hasOwn })].filter(Boolean).join(' ');
  }
  // A model home with no price on its street is not for sale, never free.
  if (why === 'closed' && isModelStreet(street) && opts?.engine && !closedHere(opts.engine, street)) return SOON_TEXT.street;
  return why === 'closed' && !isSoonFloor(street) ? closedRoadText(closedHomeQuarterOf(street, () => true)) : refusalText(why, street, opts);
}

/** Whether the loaded street is marked Coming soon: reads the street's own quarter.soon flag (matching Quarter::soonOf), falling back to quarter.js metadata. */
function streetIsSoon(street) {
  if (street?.quarter && typeof street.quarter === 'object') return street.quarter.soon === true;
  return isSoonFloor(street?.tsid);
}

/** Solo: the table is your own home(s) of this block's kind, if on this block, with your own house. */
function soloLots(engine) {
  const out = new Map();
  const kind = kindHere(engine);
  const home = engine.homeContext?.() || {};
  const apartment = kind === 'apartment';
  const model = kind === 'model';
  const plaque = apartment || model;
  const look = plaque ? { showName: soloLookOf(kind).showName } : soloLook;
  const addMine = (h, own = look) => {
    if (h?.lot && blockOf(h.street) && blockOf(h.street) === blockOf(engine.street?.tsid)) {
      const room = cleanRoomNo(h.room);
      const extraLot = kind === 'lot' && room > 0;
      const roomLook = extraLot ? homesFeature.lotRoomHouse?.(room, engine) : null;
      const rowHouse = model ? null : extraLot ? (roomLook?.house || home.house || null) : (home.house || null);
      const rowHomeHouse = model || (extraLot ? h.homeHouse === true : !apartment && soloHomeHouse);
      out.set(h.lot, { owner: { id: -1, name: engine.pc?.name || 'You' }, house: rowHouse, style: home.style || 'meadow', ...normalizeLotLook(own), homeHouse: rowHomeHouse, ...(room ? { room } : {}), ...(h.treeStyle ? { treeStyle: h.treeStyle } : {}) });
    }
  };
  addMine(slice[kind]);
  // R99 / #2071: each extra apartment, model home, or Quarter lot keeps its own sign, house look, and room.
  for (const e of soloExtra) if (e.kind === kind) addMine(e, plaque ? { showName: e.showName !== false } : { showName: e.showName !== false, name: e.name || '' });
  // QA (solo, I440): &quarterfirebogs=<n> gives n more lots of a lot block neighbours with Firebog Houses, each
  // its own branches and every other one facing right (a street of moving flames, for the frame time check).
  const bogs = Math.floor(Number(engine.param?.('quarterfirebogs')) || 0);
  if (bogs > 0 && kindHere(engine) === 'lot') {
    let k = 0;
    for (const lot of blockLotNumbers(engine.street)) {
      if (k >= bogs) break;
      if (out.has(lot)) continue;
      out.set(lot, { owner: { id: -100 - k, name: `Neighbour ${k + 1}` }, house: { chassis: 'firebog', config: { branches: 1 + (k % 9) }, facingRight: k % 2 === 1 }, style: 'firebog', ...normalizeLotLook({}), homeHouse: false });
      k += 1;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

function clearViews(engine) {
  for (const v of views) {
    if (v.target) engine.unregister(v.target);
    for (const child of [v.art, v.plate, v.sign, v.staff]) {
      if (!child) continue;
      if (child.parent) child.parent.removeChild(child);
      if (!child.destroyed) child.destroy({ children: true });
    }
  }
  views = [];
  setHouseLines(engine);
}

function plateText(PIXI, text) {
  const plate = new PIXI.Text({ text: String(text), style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: 13,
    fontWeight: '700',
    fill: 0xfff6dc,
    stroke: { color: 0x3a2a18, width: 3 },
  } });
  anchorBottomCentre(plate, 'text');
  plate.zIndex = PLATE_Z;
  plate.eventMode = 'none';
  return plate;
}

/**
 * #775: a lot's picture, the lot's own meadow house deco (its `sprite`): with the For Sale sign while
 * nobody holds it (door-sign-art.js, DoorView.as 228-232 shows the sign only for `for_sale`), plain
 * once claimed (Glitch's quarter.js create_pols_from_markers 91-113 made each lot's house from its
 * marker, and buying it, inc_pols.js pols_buyHouse / pols_setOwner 65-123, changed only its owner).
 */
export function lotArt(spot, row, pending = false) {
  // #1031: no sign while the owners are not known yet (ownersPending).
  const sale = row || pending ? null : doorSaleArt(spot?.sprite);
  return sale || `${DECO_BASE}${spot?.sprite}.png`;
}

function lotView(engine, at, pre = null) {
  const { PIXI } = engine;
  // The lots are in world space; the entity layer is in screen space (x - bounds.l, y - bounds.t), as doors are.
  const B = engine.street?.bounds || { l: 0, t: 0 };
  const spot = pre?.spot || { ...at, x: at.x - B.l, y: at.y - B.t };
  const unknown = pre ? pre.unknown : ownersPending(engine);
  const row = pre ? pre.row : unknown ? null : frontOf(engine.street?.tsid, lots.get(spot.lot) || null);
  // One value for the picture and the lines (#790, #807).
  const own = pre?.own || drawnHouse(spot, row);
  let art;
  let top = spot.h;
  let plateX = spot.x;
  let plateY = null;
  if (own.house) {
    // The owner's house, its plaque saying Staff for an administrator (js/staff-plaque.js).
    art = houseContainer(PIXI, own.house, { staff: ownerIsStaff(row), number: spot.lot });
    const hl = pre?.hl || houseLot(own.house.chassis, own.house.config, own.house.facingRight);
    const b = hl.bounds;
    top = Math.round(-b.t);
    if (own.owners) {
      // As v0.81.0 (G796): the owner's house, its number over its own door.
      art._worldHitW = Math.max(120, Math.round(b.w));
      art._worldHitH = Math.max(120, top);
      plateX = spot.x + hl.door.x;
      plateY = spot.y + hl.door.top - 6;
    } else {
      art._worldHitW = Math.round(b.w);
      art._worldHitH = top;
    }
  } else {
    // A closed block's lots are not for sale (closedHere): no sign.
    const tex = textureFromUrl(lotArt(spot, row, unknown || Boolean(closedHere(engine)) || streetIsSoon(engine.street)));
    art = new PIXI.Sprite(tex);
    anchorBottomCentre(art, 'deco');
    const mirror = lotMirrored(row);
    const fit = () => {
      if (art.destroyed) return;
      art.width = spot.w;
      art.height = spot.h;
      // Turned round on its owner's home street (Flip): the lot's house turns too, about its middle.
      art.scale.x = Math.abs(art.scale.x) * (mirror ? -1 : 1);
    };
    fit();
    if (!isLoaded(tex.source)) onLoaded(tex.source, fit);
    art._worldHitW = spot.w;
    art._worldHitH = spot.h;
    art.roundPixels = true;
  }
  houseLinesNow.push(...lotHouseLines(spot, own, row));
  if (plateY == null) plateY = spot.y - top - 4;
  art.x = spot.x;
  art.y = spot.y;
  art.zIndex = HOUSE_Z;
  engine.entityLayer.addChild(art);
  // I766, I417 (js/home-front.js): a held lot's chimney smokes while its owner is signed in, its windows glow while a
  // lamp is on inside. A lot for sale has neither, but for a winter house's smoke.
  if (row) {
    const who = row.owner.id === myId(engine) ? { own: true } : { street: engine.street?.tsid, lot: spot.lot, lamp: row.lampOn === true };
    // A model home's or extra Quarter lot's windows are its own lamps', never the starter house's.
    if (who.own && isModelStreet(engine.street?.tsid)) {
      const room = roomAt(engine, engine.street?.tsid, spot.lot);
      who.lamp = () => engine.query?.('modelHomeLamp', room, engine) === true;
    } else if (who.own && kindHere(engine) === 'lot') {
      const room = roomAt(engine, engine.street?.tsid, spot.lot);
      if (room > 0) who.lamp = () => engine.query?.('lotHomeLamp', room, engine) === true;
    }
    if (own.house) dressHouse(PIXI, art, own.house, who);
    else dressDeco(PIXI, art, { name: spot.sprite, w: spot.w, h: spot.h, mirror: lotMirrored(row) }, who);
  } else if (!unknown && snowHouseId(spot.sprite)) {
    // A winter house for sale is kept warm for whoever comes to look (Austin 2026-12-31: "make sure smoke comes from the chimney").
    dressDeco(PIXI, art, { name: spot.sprite, w: spot.w, h: spot.h }, { own: true, lamp: false });
  }
  // The Staff plaque (js/staff-plaque.js): an administrator's lot showing its own house says Staff on its
  // plaque, where Glitch's showNumber put a number; one showing the owner's house, on that house's plaque.
  // Every other house has its lot's number there, for sale or not (Austin 2026-12-28; DoorView.as 233-235).
  const staffAt = !own.house ? staffPlaqueAt(spot.sprite, spot.w, spot.h, lotMirrored(row)) : null;
  const staff = staffAt ? staffPlaqueView(PIXI, { ...staffAt, x: spot.x + staffAt.x, y: spot.y + staffAt.y }, { number: ownerIsStaff(row) ? 0 : spot.lot }) : null;
  if (staff) {
    staff.zIndex = PLATE_Z;
    engine.entityLayer.addChild(staff);
  }
  // Dec 28 #9 (Austin 2026-12-28, Option B): houses with a plaque by the door show only the plaque;
  // houses with no plaque keep the floating lot number above the roof.
  const hasPlaque = Boolean(staff || art?.staffPlaque);
  const plate = hasPlaque ? null : plateText(PIXI, spot.lot);
  if (plate) {
    plate.x = plateX;
    plate.y = plateY;
    engine.entityLayer.addChild(plate);
  }
  // #807: the name sign, for a claimed lot with words to show; #1554: at its lot's one spot (lotMailboxAt).
  const words = mailboxWords(row);
  const sign = words.length ? lotSign(PIXI, spot, words, engine.platforms) : null;
  if (sign) engine.entityLayer.addChild(sign);
  const view = { spot: at, row, art, plate, sign, staff, staffWhere: staff?.staffPlaque === true || art?.staffPlaque?.staffPlaque === true ? 'plaque' : '', target: null };
  const lotWords = row ? normalizeLotLook(row).name : '';
  view.target = engine.register({
    classId: 'quarter_lot',
    featureId: QUARTER_FEATURE_ID,
    label: lotName(spot.lot, engine.street?.tsid),
    subtitle: row ? `${lotWords ? `${lotWords}. ` : ''}${ownedLine(engine, row)}` : streetIsSoon(engine.street) ? SOON_TEXT.subtitle : unknown ? CHECKING_TEXT : closedHere(engine) ? '' : QUARTER_TEXT.forSale,
    sprite: art,
    quarterLot: spot.lot,
  });
  views.push(view);
  // I1390: your own Snow Castle's hatch, on its battlements (js/snow-hatch.js); a visitor climbs down and knocks.
  const battlements = row?.owner?.id === myId(engine) && hasSnowHatch(snowHouseId(spot.sprite)) ? battlementsAt(lotHouseLines(spot, own, row)) : null;
  if (battlements) {
    const art2 = drawBattlementHatch(engine, battlements);
    const target = engine.register({ classId: 'quarter_roof_hatch', featureId: QUARTER_FEATURE_ID, label: SNOW_HATCH_TEXT.label, subtitle: SNOW_HATCH_TEXT.back, sprite: art2, quarterHatch: spot.lot });
    Object.assign(target, { firstVerb: true, enterFirst: true });
    views.push({ spot: at, row, art: art2, plate: null, target });
  }
  return view;
}

/**
 * I1390: out through a Snow Castle's hatch: the lot whose battlements you are to stand on once its street has drawn it
 * ({ street, lot, until }), or null.
 */
let roofWanted = null;
const ROOF_WANTED_MS = 15000;

/** On this street with the castle drawn: up on it, wherever the way out set you down. */
function climbOnRoof(engine) {
  if (!roofWanted || !engine.player) return;
  if (Date.now() > roofWanted.until) roofWanted = null;
  if (roofWanted?.street !== engine.street?.tsid) return;
  const at = battlementsAt(engine.platforms.filter((l) => String(l?.id || '').startsWith(`${QUARTER_HOUSE_LINE_PREFIX}${roofWanted.lot}-`)));
  if (!at || !views.some((v) => v.spot?.lot === roofWanted.lot && v.row)) return;
  roofWanted = null;
  Object.assign(engine.player, { x: at.x, y: at.y, vx: 0, vy: 0, onGround: true });
  engine.snapCamera?.();
  engine.setData?.('roofHatchOut', `${at.x},${at.y}`);
}

/**
 * An apartment door (an apartment floor's `apt_door_<lot>` deco, with `apt_sale_<lot>` over it):
 * the For Sale plaque shows while nobody holds it (DoorView.as 228-232). The street's decos are
 * never touched otherwise (their layer is colour-baked, and a glow rim inside it broke the bake):
 * the target is an unseen copy of the door on the entity layer, over the deco, whose rim glows.
 */
function apartmentView(engine, at) {
  const { PIXI } = engine;
  const unknown = ownersPending(engine);
  const row = unknown ? null : lots.get(at.lot) || null;
  const sale = engine.decoViews?.get?.(`apt_sale_${at.lot}`) || null;
  if (sale && !sale.destroyed) sale.visible = !row && !unknown;
  const T = quarterTextFor(engine.street?.tsid);
  const B = engine.street?.bounds || { l: 0, t: 0 };
  const tex = textureFromUrl(`${DECO_BASE}${at.sprite}.png`);
  const hit = new PIXI.Sprite(tex);
  anchorBottomCentre(hit, 'deco');
  const fit = () => {
    if (hit.destroyed) return;
    hit.width = at.w;
    hit.height = at.h;
  };
  fit();
  if (tex.source && !isLoaded(tex.source)) onLoaded(tex.source, fit);
  hit.alpha = 0;
  hit.x = at.x - B.l;
  hit.y = at.y - B.t;
  hit.zIndex = HOUSE_Z;
  hit._worldHitW = at.w;
  hit._worldHitH = at.h;
  engine.entityLayer.addChild(hit);
  // #854: the owner's name on a plaque on the door (js/apartment-name-plate.js), unless they hide it.
  const words = apartmentPlateWords(row);
  const plate = words ? namePlate(PIXI, words, apartmentPlateBox(at, B)) : null;
  if (plate) engine.entityLayer.addChild(plate);
  const view = { spot: at, row, art: hit, plate, staffWhere: ownerIsStaff(row) && plate ? 'door' : '', target: null };
  view.target = engine.register({
    classId: 'quarter_lot',
    featureId: QUARTER_FEATURE_ID,
    label: lotName(at.lot, engine.street?.tsid),
    // A floor kept for something new (Austin 2026-12-12): Coming soon, never For Sale.
    subtitle: row ? ownedLine(engine, row, T) : streetIsSoon(engine.street) ? SOON_TEXT.subtitle : unknown ? CHECKING_TEXT : closedHere(engine) ? '' : T.forSale,
    sprite: hit,
    quarterLot: at.lot,
  });
  views.push(view);
  return view;
}

/**
 * #854: an owned apartment door's name plaque (ours, inventions apartment-door-name-plate): a small dark
 * board with a brass rim where the For Sale plaque hangs, the owner's name on it in the Quarter sign's
 * lettering, shrunk to fit a long name. `box` from apartmentPlateBox.
 */
function namePlate(PIXI, words, box) {
  const P = NAME_PLATE;
  const plate = new PIXI.Container();
  plate.aptNamePlate = true;
  plate.words = words;
  plate.eventMode = 'none';
  // Two lines (the name over Staff, js/staff-plaque.js): a taller board, each line as the one-line plate's.
  const lines = String(words).split('\n').length;
  const h = Math.round(box.h * (lines > 1 ? P.twoLines : 1));
  const text = new PIXI.Text({ text: words, style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: P.fontSize,
    fontWeight: '700',
    fill: P.fill,
    stroke: { color: P.stroke, width: 3 },
    align: 'center',
    lineHeight: Math.round(P.fontSize * 1.05),
  } });
  text.resolution = 3;
  text.anchor.set(0.5, 0.5);
  text.eventMode = 'none';
  const room = box.maxW - P.padX * 2;
  const tw = Number(text.width) || 0;
  const th = Number(text.height) || 0;
  const k = Math.min(tw > room ? room / tw : 1, th > h - 2 && th > 0 ? (h - 2) / th : 1);
  if (k < 1) text.scale.set(k);
  const w = Math.min(box.maxW, Math.max(h * 1.6, Math.min(tw, room) + P.padX * 2));
  const board = new PIXI.Graphics();
  board.roundRect(-w / 2, -h / 2, w, h, 3).fill(P.board).stroke({ color: P.rim, width: 1.5 });
  plate.addChild(board, text);
  plate.x = box.x;
  plate.y = box.y;
  plate.zIndex = PLATE_Z;
  plate.boardW = Math.round(w);
  return plate;
}

/** The name on the wooden board by a Bottletree building's door out on its street (js/bog-apartments.js bogBoardWords). */
function boardWords(engine, street) {
  const at = bogBoardWords(street?.tsid);
  const PIXI = globalThis.PIXI;
  if (!at || !PIXI?.Text || !engine.entityLayer) return;
  const text = new PIXI.Text({ text: at.text, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 18, fontWeight: '700', fill: 0xf0dfb6, stroke: { color: 0x2a1609, width: 3 }, align: 'center', lineHeight: 19 } });
  text.resolution = 3;
  text.anchor.set(0.5, 0.5);
  text.eventMode = 'none';
  text.scale.set(Math.min(1, at.w / (Number(text.width) || at.w), at.h / (Number(text.height) || at.h)));
  text.x = at.x - (street.bounds?.l || 0);
  text.y = at.y - (street.bounds?.t || 0);
  text.zIndex = PLATE_Z;
  engine.entityLayer.addChild(text);
  views.push({ sign: text });
}

/**
 * A quarter that waits to open, on its parent street (js/quarter.js soonSignAt): the QUARTER signpost it will have
 * (street-render addQuarterBoard), with no block to go to, and Tiny Speck's Coming Soon note taped to the post.
 * Only to read: a target would put it in the chooser beside the Wood Tree next to it. Where the signpost stands already, with
 * the quarter's model homes on it (`posted`), only the note.
 */
function soonSign(engine, street) {
  const at = soonSignAt(street);
  const PIXI = engine.PIXI || globalThis.PIXI;
  if (!at || !PIXI?.Sprite || !engine.entityLayer) return;
  const box = new PIXI.Container();
  const holder = new PIXI.Container();
  holder.scale.set(0.8);
  box.addChild(holder);
  const piece = (url, y, size = null) => {
    const tex = textureFromUrl(url);
    const spr = new PIXI.Sprite(tex);
    anchorBottomCentre(spr, 'deco');
    spr.y = y;
    const fit = () => { if (size && !spr.destroyed) Object.assign(spr, { width: size.w, height: size.h }); };
    fit();
    if (size && tex.source && !isLoaded(tex.source)) onLoaded(tex.source, fit);
    holder.addChild(spr);
    return spr;
  };
  if (!at.posted) {
    piece('assets/ui/signpost/signpost_shadow.webp', 6).alpha = 0.75;
    piece('assets/ui/signpost/signpost_post.webp', 0);
    box.signHoverParts = { arms: [], labels: [], baseLabelFills: [] };
    box.signBoards = [];
    addQuarterBoard(PIXI, box, holder, { quarter: { label: at.name }, connects: [] }, SIGN_POST_H, { quarterArm: textureFromUrl('assets/ui/quarter/signpost_quarter_arm.webp') });
  }
  piece(`${DECO_BASE}jethimadh_tower_sign_comingsoon.png`, -72, { w: 112, h: 70 });
  box.x = at.x - (street.bounds?.l || 0);
  box.y = at.y - (street.bounds?.t || 0);
  box.zIndex = HOUSE_Z;
  engine.entityLayer.addChild(box);
  views.push({ sign: box });
}

/** QA: the apartment doors as drawn, "<lot>:sale|owned|soon" (canvas data quarterDoors; soon: a floor kept for something new, no plaque). */
function doorsKey(engine) {
  const deco = engine.decoViews;
  const soon = streetIsSoon(engine.street);
  return (engine.street?.quarter?.lots || []).map((at) => `${at.lot}:${soon ? (lots.get(at.lot) ? 'owned' : 'soon') : deco?.get?.(`apt_sale_${at.lot}`)?.visible === false ? 'owned' : 'sale'}`).join(',');
}

/**
 * #807: a claimed lot's name sign (ours, inventions quarter-lot-name-sign): Tiny Speck's street Mailbox
 * (npc_mailbox_variant_mailboxLeft idle, CC0) at 0.6, at its lot's one spot, just inside the lot's left
 * edge whatever house it draws (lotMailboxAt, #1554), with the lot's name and the owner's over it in
 * small number-plate words, short lines (mailboxWords: its name, then its owner's), reaching right over its own lot.
 * Austin 2026-11-29: the wide wooden sign blocked too much of the house.
 */
/**
 * PURE (#1554): the floor under lot `spot`'s mailbox at x (street screen space), followed from the lot's
 * foot along the ground as it rises and falls (group-hall-lot walkFloorAt, as #1273's hall sign); the
 * lots' own house lines left out (a roof or a porch is not the ground). The lot's foot when no floor is
 * under it. A block's floor rolls (quarter.js blockLots): its foot alone floated or sank the mailbox up to 20 px.
 */
export function lotMailboxFootY(platforms, spot, x) {
  const ground = (platforms || []).filter((p) => !String(p?.id || '').startsWith(QUARTER_HOUSE_LINE_PREFIX));
  const y = walkFloorAt(ground, { x: spot.x, y: spot.y }, x);
  return Number.isFinite(y) ? Math.round(y) : spot.y;
}

function lotSign(PIXI, spot, lines, platforms = null) {
  const at = lotMailboxAt(spot);
  const box = new PIXI.Container();
  box.quarterSign = true;
  box.eventMode = 'none';
  const mailbox = new PIXI.Sprite(textureFromUrl(LOT_MAILBOX.art));
  anchorBottomCentre(mailbox, 'deco');
  const fit = () => {
    if (mailbox.destroyed) return;
    mailbox.width = LOT_MAILBOX.w;
    mailbox.height = LOT_MAILBOX.h;
  };
  fit();
  if (!isLoaded(mailbox.texture.source)) onLoaded(mailbox.texture.source, fit);
  mailbox.roundPixels = true;
  const words = new PIXI.Text({ text: lines.join('\n'), style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: LOT_MAILBOX.fontSize,
    fontWeight: '700',
    fill: 0xfff6dc,
    stroke: { color: 0x3a2a18, width: 3 },
    align: 'left',
    lineHeight: LOT_MAILBOX.lineHeight,
  } });
  words.resolution = 2;
  words.anchor.set(0, 1);
  words.eventMode = 'none';
  // #1554: from the mailbox's left edge, reaching right over its own lot, over its head.
  words.x = at.words[0] - at.x;
  words.y = -LOT_MAILBOX.h - 2;
  if (words.width > LOT_MAILBOX.textW) words.scale.set(LOT_MAILBOX.textW / words.width);
  box.addChild(mailbox, words);
  box.x = at.x;
  box.y = lotMailboxFootY(platforms, spot, at.x);
  box.zIndex = SIGN_Z;
  box.quarterSide = at.side;
  return box;
}

/** The house lines the lots being drawn add (lotView), set into the street's lines when the block is drawn. */
let houseLinesNow = [];

/** Every lot drawn again: on arrival, a claim, a give-up, a restyle the site reports, a refresh. */
function draw(engine) {
  const street = engine.street;
  clearViews(engine);
  if (!street?.quarter || !isQuarterTsid(street.tsid)) return;
  houseLinesNow = [];
  const apartment = isApartmentStreet(street.tsid);
  if (apartment) {
    for (const spot of street.quarter.lots || []) apartmentView(engine, spot);
  } else {
    const B = street.bounds || { l: 0, t: 0 };
    const unknown = ownersPending(engine);
    const entries = (street.quarter.lots || []).map((at) => {
      const row = unknown ? null : frontOf(street.tsid, lots.get(at.lot) || null);
      const spot = pickedSpot(street.tsid, { ...at, x: at.x - B.l, y: at.y - B.t }, row);
      const own = drawnHouse(spot, row);
      const hl = own.house ? houseLot(own.house.chassis, own.house.config, own.house.facingRight) : null;
      return { at, spot, unknown, row, own, hl };
    });
    for (const entry of entries) lotView(engine, entry.at, entry);
  }
  setHouseLines(engine, houseLinesNow);
  houseLinesNow = [];
  climbOnRoof(engine);
  if (apartment) {
    engine.setData?.('quarterDoors', doorsKey(engine));
    // #854 QA: the plaques as drawn, "<lot>:<words>" (canvas data quarterPlates).
    engine.setData?.('quarterPlates', views.filter((v) => v.plate).map((v) => `${v.spot.lot}:${v.plate.words}`).join(','));
  }
  // QA: where an administrator's house says Staff, "<lot>:plaque|door" (canvas data quarterStaff; js/staff-plaque.js).
  engine.setData?.('quarterStaff', views.filter((v) => v.staffWhere).map((v) => `${v.spot.lot}:${v.staffWhere}`).join(','));
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* Online                                                              */
/* ------------------------------------------------------------------ */

function onBlock(engine) {
  return Boolean(engine.street?.quarter && isQuarterTsid(engine.street.tsid));
}

/**
 * #1031: online, a block whose owners the site has not answered yet. Its lots draw their own house with
 * no For Sale sign and offer no Buy until it does (Claude's default pending Austin's word: one place to change).
 */
export function ownersPending(engine) {
  return multiplayer(engine) && onBlock(engine) && lotsFor !== engine.street.tsid;
}
/** #1031: what a lot says while its owners are not known yet (ours). */
const CHECKING_TEXT = 'Checking who owns this location.';

/** The owners and their houses from the site, then redrawn. */
async function refresh(engine, { force = false } = {}) {
  if (!online || !onBlock(engine)) return null;
  const tsid = engine.street.tsid;
  // #1031: only this street's own request, from this visit, answers for it; asked again while it is
  // out (a claim, a give-up, a sign), it asks once more when it lands.
  if (fetching && fetching.tsid === tsid && fetching.gen === generation) {
    if (force) fetching.again = true;
    return fetching.promise;
  }
  if (!force && lotsFor === tsid && Date.now() - fetchedAt < REFRESH_GAP_MS) return null;
  const mine = generation;
  const seq = heldSeq;
  const entry = { tsid, gen: mine, promise: null, again: false };
  fetching = entry;
  retryIn = 0;
  entry.promise = (async () => {
    let failed = false;
    try {
      const answer = await online.account.quarter(tsid);
      if (mine !== generation || engine.street?.tsid !== tsid) return null;
      fetchedAt = Date.now();
      lotsFor = tsid;
      retries = 0;
      lots = withLooks(normalizeLots(answer?.lots, blockLotNumbers(engine.street)), answer?.lots);
      // I417: the site's one word on a lot's rooms: a lamp is on (src/Quarter.php).
      for (const r of answer?.lots || []) if (r?.lampOn === true && lots.has(Number(r.lot))) lots.get(Number(r.lot)).lampOn = true;
      // I704: the Garden Gnome by an apartment's door (src/DoorGnomes.php); features/garden-gnome-feature.js draws it.
      for (const r of answer?.lots || []) if (r?.gnome && lots.has(Number(r.lot))) lots.get(Number(r.lot)).gnome = r.gnome;
      // #854: a site that keeps an apartment's own show_name says so (src/Quarter.php SIGN_KINDS).
      aptSignOk = Array.isArray(answer?.signKinds) && answer.signKinds.includes('apartment');
      modelSignOk = Array.isArray(answer?.signKinds) && answer.signKinds.includes('model');
      movesOk = answer?.moves === true;
      // The site says what you hold of each kind on any block (src/Quarter.php block `held`; an older
      // site only `mine`, the one home it allowed): one of each.
      if (seq !== heldSeq) entry.again = true; // from before a home was bought or sold here
      else if (answer?.held && typeof answer.held === 'object') takeHeld(answer);
      else {
        const one = heldRowFrom(answer?.mine);
        held = { lot: noHolding(), apartment: noHolding() };
        if (one.lot) held[homeKind(one.street)] = one;
        holdings = Array.isArray(answer?.holdings) ? normalizeHoldings(answer.holdings) : [];
        slots = normalizeSlots(answer?.slots, holdings);
        refreshHousePicker();
      }
      // A home claimed before Homesteader came back (the site's word that it is held).
      const any = QUARTER_KINDS.map((k) => held[k]).find((h) => h?.lot);
      if (any) settleHomestead(engine, any.street);
      draw(engine);
    } catch (err) {
      failed = true;
      console.warn('[quarter]', err?.message || err);
    } finally {
      if (fetching === entry) fetching = null;
    }
    const here = mine === generation && engine.street?.tsid === tsid;
    // #1031: a deploy window or a Wi-Fi blip: asked again shortly (onTick), a few times a visit.
    if (failed && here && retries < RETRY_MS.length) retryIn = RETRY_MS[retries++];
    else if (!failed && here && entry.again) refresh(engine, { force: true });
    // Landed for a street you have left: the block you are on asks for its own if nothing is out for it.
    else if (!here && !fetching && ownersPending(engine)) refresh(engine, { force: true });
    return lots;
  })();
  return entry.promise;
}

function ensureOnline(engine) {
  if (online || !multiplayer(engine)) return online;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  const off = [];
  const listen = (kind, fn) => {
    const stop = client.on?.(`msg:${kind}`, fn);
    if (typeof stop === 'function') off.push(stop);
  };
  online = { client, account, off };
  // Everyone on the block: the owners changed (a claim or a give-up anywhere on it).
  listen('quarter_lots', (msg) => {
    if (!onBlock(engine) || !isQuarterTsid(msg?.street) || msg.street.slice(1) !== engine.street.tsid.slice(1)) return;
    // By this block's own numbers: a street that waits to open is in no list (js/quarter.js WAITING_QUARTERS).
    const next = normalizeLots(msg.lots, blockLotNumbers(engine.street));
    if (lotsKey(next, true) !== lotsKey(lots, true)) refresh(engine, { force: true });
  });
  /** Keep cached `holdings`/`slots` in sync when a treehouse claim or sale settles (owned by treehouse-feature.js). */
  const syncTreehouseSettlement = (msg) => {
    if (msg?.status !== 'settled') return;
    roomsChanged();
    const street = msg.street || engine.street?.tsid || '';
    const lot = Number(msg.lot) || 0;
    const released = msg.t === 'quarter_released';
    const canonStreet = street ? `G${street.slice(1)}` : '';
    if (released) {
      holdings = holdings.filter((h) => !(h.kind === 'treehouse' && h.lot === lot && (!street || sameHoldingStreet(h.street, street))));
    } else if (lot > 0) {
      const existing = holdings.filter((h) => h.kind === 'treehouse');
      const already = existing.some((h) => h.lot === lot && sameHoldingStreet(h.street, canonStreet));
      if (!already) {
        const room = msg.room != null ? cleanRoomNo(msg.room) : freeRoomNo(existing.map((h) => h.room));
        holdings = [...holdings, { street: canonStreet, lot, kind: 'treehouse', paid: Math.max(0, Math.floor(Number(msg.currants) || 0)), homeHouse: false, showName: true, name: '', treeStyle: '', ...(room ? { room } : {}) }];
      }
    }
    recomputeSlots();
    heldAt = 0;
  };
  const answered = (msg) => {
    // On a treehouse block a claim or sale is the treehouse's (features/treehouse-feature.js), answered on the
    // same kinds: not this feature's unless it asked, except keeping cached holdings/slots fresh.
    if (!pending && isTreehouseBlock(engine.street?.tsid)) {
      syncTreehouseSettlement(msg);
      return;
    }
    const street = pendingStreet || msg?.street || engine.street?.tsid;
    const was = pending;
    pending = '';
    pendingStreet = '';
    if (msg?.status === 'settled') {
      roomsChanged();
      const lot = Number(msg.lot) || 0;
      const released = msg.t === 'quarter_released';
      if (!onBlock(engine) && !isQuarterTsid(street)) {
        if (isTreehouseBlock(street)) {
          syncTreehouseSettlement({ ...msg, street });
          return;
        }
        if (released && lot > 0) {
          const wantRoom = msg.room != null ? cleanRoomNo(msg.room) : null;
          const matches = holdings.filter((h) => h.lot === lot && (wantRoom == null || cleanRoomNo(h.room) === wantRoom));
          const drop = matches.length === 1 ? matches[0] : null;
          if (drop) {
            holdings = holdings.filter((h) => h !== drop);
            if (QUARTER_KINDS.includes(drop.kind)) {
              const left = holdings.find((h) => h.kind === drop.kind);
              held[drop.kind] = left ? { street: left.street, lot: left.lot, paid: left.paid || 0, homeHouse: drop.kind === 'lot' ? left.homeHouse === true : null, ...(left.room ? { room: left.room } : {}) } : noHolding();
            }
          }
        }
        recomputeSlots();
        syncLotHouse(engine);
        heldAt = 0;
        return;
      }
      const name = lotName(lot, street);
      const T = quarterTextFor(street);
      // The site's ledger moved these currants under this op: the purse follows, once (ledgerReceipt).
      const currants = applyReceipt(engine, msg, released ? 1 : -1);
      const kind = homeKind(street);
      // #1123 part 2: what a rebuy within a game day puts back, read before the lot leaves (its sign, the plaque).
      const keep = released ? { street: blockOf(street)?.tsid || street, lot, settings: homeSettings(engine, kind, lot) } : null;
      // R99: the room sold, or the new home's own: the site's word, else the smallest you have free, as it gives them out.
      const blockTsid = blockOf(street)?.tsid || street;
      const others = holdingsOfKind(engine, kind).filter((h) => !(h.lot === lot && (blockOf(h.street)?.tsid || h.street) === blockTsid));
      const told = msg.room != null && (kind !== 'model' || cleanRoomNo(msg.room)) ? cleanRoomNo(msg.room) : null;
      const room = told ?? (released ? pendingRoom : (kind === 'lot' ? freeRoomNo(others.map((h) => h.room)) : freeRoomNo(others.map((h) => h.room), kind)));
      // A new lot shows your house style as it is; its own house is yours only once you pick it (the site stores 0).
      const bought = { street: blockTsid, lot, paid: currants, homeHouse: kind === 'lot' ? false : null, ...(room ? { room } : {}) };
      const left = others[0];
      if (released) held[kind] = left ? { street: left.street, lot: left.lot, paid: left.paid || 0, homeHouse: kind === 'lot' ? left.homeHouse === true : null, ...(left.room ? { room: left.room } : {}) } : noHolding();
      else if (!others.length) held[kind] = bought;
      holdings = [...holdingsList(engine).filter((h) => h.kind !== kind), ...others, ...(released ? [] : [{ ...bought, kind, homeHouse: false, showName: true, name: '', treeStyle: '' }])];
      recomputeSlots();
      syncLotHouse(engine);
      if (!onBlock(engine)) heldAt = 0;
      tell(engine, released ? T.released(name, currants) : T.claimed(name, currants, { room }));
      if (released && kind === 'lot' && !room) homesFeature.homeBuybackKeep?.(engine, { kind, ...keep });
      // A model home or extra Quarter lot (room > 0) is packed by the give-up this page asked for, once: an answer heard
      // again could name a number a home bought since has. What is left in a home no longer yours is packed as the save is read (homes-feature).
      if (released && ((kind !== 'model' && !(kind === 'lot' && room > 0)) || was === 'release')) homeGone(engine, name, street, keep, room);
      if (!released) settleHomestead(engine, street);
      // #1123 part 2: the same home bought back within a game day: its room, and its settings at the site.
      if (!released) boughtBack(engine, kind, bought);
      refresh(engine, { force: true });
    } else {
      tell(engine, (msg?.why !== 'have' && msg?.text) || refusal(msg?.why, street, { engine }));
      if (msg?.why === 'taken' || msg?.why === 'have' || msg?.why === 'currants') refresh(engine, { force: true });
    }
  };
  listen('quarter_claimed', answered);
  listen('quarter_released', answered);
  // Moving house (js/home-move.js): the same home at a new address, so nothing is given back, furnished or bought back.
  const moved = (msg) => {
    if (moveKind(msg?.street || engine.street?.tsid) === 'treehouse') return; // features/treehouse-feature.js
    if (pending === 'move') {
      pending = '';
      pendingStreet = '';
    }
    if (msg?.status !== 'settled') {
      tell(engine, msg?.text || refusal(msg?.why, engine.street?.tsid));
      refresh(engine, { force: true });
      return;
    }
    // The site's word: what the move cost (below 0: what it brought back), once by op.
    const cost = Math.trunc(Number(msg.currants) || 0);
    applyReceipt(engine, { op: msg.op, currants: Math.abs(cost) }, cost > 0 ? -1 : 1);
    settleMove(engine, { street: msg.fromStreet, lot: Number(msg.fromLot) }, { street: msg.street, lot: Number(msg.lot) }, cost);
    refresh(engine, { force: true });
  };
  listen('quarter_moved', moved);
  // R3: a settled claim or give-up is owed until saved (groddle-afternoon-server owe.go): this page's own
  // ask is answered as above; one a reload, a dropped socket or another browser missed moves the purse
  // once (applyReceipt, by op) and the block is read again.
  const owedAnswer = (msg) => {
    // Treehouse block: sync holdings/slots and leave settlement to treehouse-feature.
    if (!pending && isTreehouseBlock(engine.street?.tsid)) syncTreehouseSettlement(msg);
    if (!pending && isTreehouseBlock(engine.street?.tsid)) return;
    const released = msg?.t === 'quarter_released';
    if (pending === (released ? 'release' : 'claim')) return answered(msg);
    if (msg?.status !== 'settled') return;
    const seen = {};
    const currants = applyReceipt(engine, msg, released ? 1 : -1, seen);
    // The home sold is gone and paid for: its things come back as the sale at its door gives them.
    if (released) soldMissed(engine, msg, currants);
    else boughtMissed(engine, msg, currants, seen.fresh);
    refresh(engine, { force: true });
  };
  for (const stop of [client.owed?.('quarter_claimed', owedAnswer), client.owed?.('quarter_released', owedAnswer), client.owed?.('quarter_moved', moved)]) {
    if (typeof stop === 'function') off.push(stop);
  }
  // #807: an owner on the block changed their lot's sign (the emote word, relayed to the street).
  const stopLook = client.on?.('overlay', (msg) => {
    if (msg?.e === QUARTER_LOT_WORD && onBlock(engine)) refresh(engine, { force: true });
  });
  if (typeof stopLook === 'function') off.push(stopLook);
  return online;
}

/* ------------------------------------------------------------------ */
/* I704: Garden Gnomes by apartment doors (features/garden-gnome-feature.js) */
/* ------------------------------------------------------------------ */

/** The hallway you stand in: { street, mine: your lots (null: owners not known yet), others: [{ lot, owner, name, gnome }] }, or null. */
function hallGnomes(engine) {
  const street = engine?.street;
  if (!(isApartmentStreet(street?.tsid) || isModelStreet(street?.tsid)) || !hallDoorsOf(street).length) return null;
  if (ownersPending(engine)) return { street, mine: null, others: [] };
  const me = myId(engine);
  const others = [...lots].filter(([, row]) => row.gnome && row.owner.id !== me)
    .map(([lot, row]) => ({ lot, owner: row.owner.id, name: shownOwner(engine, row), gnome: row.gnome }));
  return { street, mine: myLotsOnBlock(lots, me), others };
}

/** The homes you hold whose door may have a gnome by it, apartments, treehouses and estates ({ street, lot, an estate's room as `estate` }), or null while the site has not said. */
function apartmentsHeld(engine) {
  if (multiplayer(engine) && !heldKnown) {
    askHeld(engine);
    return null;
  }
  return ['apartment', 'treehouse', 'model'].flatMap((kind) => holdingsOfKind(engine, kind))
    .map((h) => ({ street: h.street, lot: h.lot, ...(h.kind === 'model' ? { estate: cleanRoomNo(h.room) || 1 } : {}) }));
}

/** Your gnome by a door here changed: once the site has the save, everyone in the hallway reads its doors again. */
const GNOME_TELL_MS = 1200;
let gnomeTold = null;
function tellHall(engine) {
  if (!multiplayer(engine) || gnomeTold) return;
  gnomeTold = setTimeout(async () => {
    gnomeTold = null;
    // engine.gnomeSaveStore: a test's store, never set by the game.
    const ok = await savedThrough(engine.gnomeSaveStore || saveStore).catch(() => false);
    if (ok && (onBlock(engine) || isTreehouseBlock(engine.street?.tsid))) online?.client?.emote?.(QUARTER_LOT_WORD);
  }, GNOME_TELL_MS);
}

/* ------------------------------------------------------------------ */
/* The lift: which floors have doors for sale                          */
/* ------------------------------------------------------------------ */

/** Online: apartments for sale per floor (G tsid -> { free, at }), from the site's block answers. */
const floorFree = new Map();
const FLOOR_FREE_GAP_MS = 20000;

/** Online, in an apartment tower's lobby or on a floor: ask the site for each floor's owners (at most every 20 s a floor). */
function refreshTowerFloors(engine) {
  const q = apartmentQuarterAt(engine.street?.tsid);
  if (!q || !online) return;
  const now = Date.now();
  for (const b of q.blocks) {
    // A floor kept for something new sells nothing: the lift says so without asking.
    if (b.soon) continue;
    const had = floorFree.get(b.tsid);
    if (had && now - had.at < FLOOR_FREE_GAP_MS) continue;
    floorFree.set(b.tsid, { free: had?.free ?? null, at: now });
    online.account.quarter(b.tsid).then((answer) => {
      const taken = normalizeLots(answer?.lots, blockLots(b)).size;
      floorFree.set(b.tsid, { free: Math.max(0, blockLots(b).length - taken), at: Date.now() });
    }).catch(() => {});
  }
}

/** Apartments for sale on a floor, or null when not known (solo: all but your own) or none ever are (a floor kept for something new). */
function freeOnFloor(engine, tsid) {
  const block = blockOf(tsid);
  if (!block || !apartmentQuarterAt(tsid) || block.soon) return null;
  const all = blockLots(block).length;
  if (!multiplayer(engine)) return all - (blockOf(slice.apartment.street) === block && slice.apartment.lot ? 1 : 0);
  // The floor you stand on reads the table drawn now.
  if (blockOf(engine.street?.tsid) === block && lotsFor === engine.street.tsid) return all - lots.size;
  const row = floorFree.get(block.tsid);
  return Number.isInteger(row?.free) ? row.free : null;
}

/* ------------------------------------------------------------------ */
/* Claiming, giving up, visiting                                       */
/* ------------------------------------------------------------------ */

/** A block street's own lot numbers. */
function blockLotNumbers(street) {
  return (street?.quarter?.lots || []).map((s) => s.lot);
}

/** The purse (the save's currants; online the site's ledger decides again). */
function purse(engine) {
  return Math.max(0, Math.floor(Number(engine.pc?.currants) || 0));
}

function claimWhy(engine, lot) {
  const home = engine.homeContext?.() || {};
  const h = holding(engine, kindHere(engine));
  const mine = { street: h.street, lot: h.lot };
  // A model home whose street names no price is not for sale (it is never free; the site refuses it too).
  const unpriced = isModelStreet(engine.street?.tsid) && !(lotPrice(engine.street, lot) > 0);
  const bonusRemaining = currentSlots(engine).bonusRemaining;
  // A floor kept for something new (Austin 2026-12-12) sells nothing, as a closed block: the same refusal path.
  return judgeClaim({ lots, me: myId(engine), lot, mine, street: engine.street?.tsid, hasHome: home.owned === true, all: blockLotNumbers(engine.street), currants: purse(engine), price: lotPrice(engine.street, lot), closed: Boolean(closedHere(engine)) || streetIsSoon(engine.street) || unpriced, bonusRemaining });
}

/** What your home of this block's kind cost: exact (street, lot) holding when known, else the primary holding. */
function myPaid(engine, targetLot = 0) {
  if (targetLot) {
    const exact = holdingAt(engine, engine.street?.tsid, targetLot);
    if (exact) return exact.paid || 0;
  }
  return holding(engine, kindHere(engine)).paid || 0;
}

/**
 * Online: a settled claim or sale's currants (`msg.currants`, what the site's ledger moved under
 * `msg.op`) into the purse, `sign` -1 out or +1 in, once per op (the trade slice's applied list): a
 * load that applied it already (Ledger::catchUp) answers false and nothing moves. The amount.
 */
function applyReceipt(engine, msg, sign, seen = {}) {
  const currants = Math.max(0, Math.floor(Number(msg?.currants) || 0));
  if (!currants || !engine.pc) return currants;
  if (engine.query?.('ledgerReceipt', String(msg?.op || ''), engine) !== true) return currants;
  seen.fresh = true;
  engine.pc.currants = Math.max(0, purse(engine) + sign * currants);
  noteCurrants(engine.pc, sign * currants, 'home', { l: sign < 0 ? 'Home bought or moved' : 'Home sold' });
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save?.();
  return currants;
}

/**
 * A yes or no before currants move (the home's confirms, homes-feature confirmDialog: two buttons,
 * Escape is the no). Without the dialog (a test's engine) the yes is taken.
 */
function ask(engine, { title = QUARTER_TEXT.forSale, kicker, text, yes, no, card = null, onYes }) {
  if (typeof engine.scriptedDialogue !== 'function') return onYes();
  engine.scriptedDialogue({ title, kicker, beats: [{ text, response: yes }], cancelable: true, primaryLabel: yes, cancelLabel: no, card, onComplete: onYes });
  return true;
}

/** The picture of the home on `lot` as it stands on the street you are on, with its For Sale sign while nobody holds it (the card's, js/ui/dialog-card.js), or ''. */
function homePicture(lot, street) {
  const at = views.find((v) => v.spot?.lot === lot)?.spot;
  if (at?.sprite) return lotArt(at, lots.get(lot)).replace(/\.png$/, '.webp');
  return homeKind(street) === 'apartment' ? `${DECO_BASE}door_asset_apartment_pol.webp` : '';
}

/** The buy verb: "Buy this lot for 4,000 currants?", then the claim (a lot with no price claims at once). */
function askBuy(engine, lot) {
  if (ownersPending(engine)) return tell(engine, CHECKING_TEXT);
  const street = engine.street?.tsid;
  const why = claimWhy(engine, lot);
  const price = lotPrice(engine.street, lot);
  if (why || !price) return claim(engine, lot);
  const T = quarterTextFor(street);
  return ask(engine, { kicker: lotName(lot, street), text: T.buyAsk(price, { size: modelSizeOf(street) }), yes: T.buyYes, no: T.buyNo, card: homeBuyCard({ street, lot, price, have: purse(engine), art: homePicture(lot, engine.street?.tsid) }), onYes: () => claim(engine, lot) });
}

/** The sell verb: what comes back (80% of what was paid, half for a model home, or nothing), then the release. */
function askSell(engine, targetLot = 0) {
  const lot = targetLot || lotOf(lots, myId(engine));
  if (!lot) return release(engine, lot);
  const T = quarterTextFor(engine.street?.tsid);
  const paid = myPaid(engine, lot);
  // Your own lot isn't "for sale": the question is headed with the sell verb (review 2026-11-30).
  // #1123: it names what goes with the home, and its Sell is red, apart from Keep it and slow to arm (js/home-sale.js).
  if (typeof engine.scriptedDialogue !== 'function') return release(engine, lot);
  const label = lotName(lot, engine.street?.tsid);
  const kind = kindHere(engine);
  const room = roomAt(engine, engine.street?.tsid, lot);
  const left = (ROOMS_OF_THEIR_OWN.includes(kind) || (kind === 'lot' && room > 0)) ? homesFeature.homeSaleLeft?.(engine, { kind, room }) || [] : [];
  engine.scriptedDialogue(homeSaleDialog({ kind, label, back: sellBack(paid, kind), paid, left, room, title: `${paid > 0 ? T.sellVerb : T.giveUpVerb}?`, art: homePicture(lot, engine.street?.tsid), onYes: () => release(engine, lot) }));
  return true;
}

/**
 * Homesteader (achievements/homesteader.js, "Took the big plunge and purchased first home"; the
 * purchase granted it outside the surviving files) on a character's first claim, solo at once and
 * online when the server says the claim settled (or the site says a lot is held). With it, once, the
 * trophy case and cabinet that place's houses came with (G683, js/old-house-storage.js).
 */
function settleHomestead(engine, street) {
  if (engine.homeContext?.()?.owned !== true || !engine.grantAchievement?.(HOMESTEADER)) return false;
  const given = engine.query?.('homeFurnish', quarterOfStreet(street)?.id || '', engine) || [];
  if (given.length) engine.pushActivity?.(furnishedText(given));
  engine.save?.();
  return true;
}

/** Solo: the sign of a home of `kind` as a new one has it (your name shown, no lot name, your own house style). */
function clearSoloLook(kind) {
  if (kind === 'lot') {
    soloLook = normalizeLotLook(null);
    soloHomeHouse = false;
  } else if (kind === 'apartment') soloAptLook = normalizeLotLook(null);
  else if (kind === 'model') soloModelLook = normalizeLotLook(null);
}

function claim(engine, lot) {
  const why = claimWhy(engine, lot);
  const price = lotPrice(engine.street, lot);
  if (why) return tell(engine, refusal(why, engine.street?.tsid, { price, engine }));
  const street = engine.street?.tsid;
  if (multiplayer(engine) && !ensureOnline(engine)) return tell(engine, QUARTER_TEXT.off);
  if (multiplayer(engine) && pending) return tell(engine, QUARTER_TEXT.busy);
  // What an old home left under the number this one gets is packed first, never found in the new one.
  if (!clearRoomFor(engine, homeKind(street))) return tell(engine, SOLD_TEXT.oldKept);
  if (!multiplayer(engine)) {
    // Solo: the save's purse pays (pols_buyHouse stats_try_remove_currants).
    if (price > 0) {
      engine.pc.currants = purse(engine) - price;
      noteCurrants(engine.pc, -price, 'home', { l: 'Home bought or moved' });
      engine.updateHud?.();
    }
    const kind = homeKind(street);
    // R99 / #2071: each apartment, model home, and extra Quarter lot has a room of its own, the smallest number free.
    const usedRooms = holdingsOfKind(engine, kind).map((h) => h.room);
    const room = kind === 'lot' ? freeRoomNo(usedRooms) : ROOMS_OF_THEIR_OWN.includes(kind) ? freeRoomNo(usedRooms, kind) : 0;
    const entry = { street: blockOf(street).tsid, lot, paid: price, ...(room ? { room } : {}) };
    if (slice[kind]?.lot) {
      soloExtra = [...soloExtra, { ...entry, kind, homeHouse: false, showName: true, name: '', treeStyle: '' }];
    } else {
      slice = { ...slice, [kind]: entry };
      // A new lot shows your house style as it is (its own house is yours only once you pick it).
      clearSoloLook(kind);
    }
    tell(engine, quarterTextFor(street).claimed(lotName(lot, street), price, { room: cleanRoomNo(entry.room) }));
    // #1123 part 2: the same home bought back within a game day comes back as it was, its sign or plaque too.
    boughtBack(engine, kind, entry);
    lots = soloLots(engine);
    syncLotHouse(engine);
    engine.save?.();
    draw(engine);
    settleHomestead(engine, street);
    return true;
  }
  if (online.client.send?.('quarter_claim', { lot }) === false) return tell(engine, QUARTER_TEXT.off);
  pending = 'claim';
  pendingStreet = street;
  return true;
}

function release(engine, targetLot = 0) {
  const lot = targetLot || lotOf(lots, myId(engine));
  if (!lot) return tell(engine, quarterTextFor(engine.street?.tsid).none);
  const street = engine.street?.tsid;
  const kind = kindHere(engine);
  const multiOfKind = holdingsOfKind(engine, kind).length > 1;
  // #873: an apartment is sold only when everything in it can be packed whole (homes-feature
  // apartmentGiveBack's census, tried on a copy): otherwise no sale and nothing moves.
  // A model home the same, and never sold by a page that can't pack it.
  const room = roomAt(engine, street, lot);
  if (isApartmentStreet(street)) {
    const check = homesFeature.homeApartmentGiveBack?.(engine, { dryRun: true, room, street: blockOf(street)?.tsid || street });
    if (check && check.ok === false) return tell(engine, check.msg || APARTMENT_ROOM_TEXT.packRefused);
  } else if (kind === 'model') {
    const check = room > 0 ? homesFeature.homeModelGiveBack?.(engine, { dryRun: true, room, street: blockOf(street)?.tsid || street }) : null;
    if (check?.ok !== true) return tell(engine, check?.msg || MODEL_DOOR_TEXT.packRefused);
  } else if (kind === 'lot' && room > 0) {
    const check = homesFeature.homeLotGiveBack?.(engine, { dryRun: true, room, street: blockOf(street)?.tsid || street });
    if (check?.ok !== true) return tell(engine, check?.msg || MODEL_DOOR_TEXT.packRefused);
  }
  if (!multiplayer(engine)) {
    // Solo: 80% of what it cost comes back to the purse (pols_sellHouse), half for a model home, nothing for a free one.
    // Only this exact holding: selling one never touches another.
    const blockTsid = blockOf(street)?.tsid || street;
    const extraIdx = soloExtra.findIndex((e) => e.kind === kind && e.lot === lot && (blockOf(e.street)?.tsid || e.street) === blockTsid);
    const paid = extraIdx >= 0 ? (soloExtra[extraIdx].paid || 0) : (slice[kind]?.paid || 0);
    const back = sellBack(paid, kind);
    if (back > 0 && engine.pc) {
      engine.pc.currants = purse(engine) + back;
      noteCurrants(engine.pc, back, 'home', { l: 'Home sold' });
      engine.updateHud?.();
    }
    const keep = { street: blockTsid, lot, settings: homeSettings(engine, kind, lot) };
    if (extraIdx >= 0) {
      soloExtra = soloExtra.filter((_, i) => i !== extraIdx);
    } else {
      if (kind === 'lot') homesFeature.homeBuybackKeep?.(engine, { kind, ...keep });
      const promoteIdx = soloExtra.findIndex((e) => e.kind === kind);
      if (promoteIdx >= 0) {
        const nextPrimary = soloExtra[promoteIdx];
        soloExtra = soloExtra.filter((_, i) => i !== promoteIdx);
        slice = { ...slice, [kind]: { street: nextPrimary.street, lot: nextPrimary.lot, paid: nextPrimary.paid || 0, ...(nextPrimary.room ? { room: nextPrimary.room } : {}) } };
        if (kind === 'apartment') soloAptLook = normalizeLotLook({ showName: nextPrimary.showName !== false });
        if (kind === 'model') soloModelLook = normalizeLotLook({ showName: nextPrimary.showName !== false });
      } else {
        slice = { ...slice, [kind]: noHolding() };
        clearSoloLook(kind);
      }
    }
    lots = soloLots(engine);
    // Sold: your house style is your last Glitch style again (homes.js `house`; Austin 2026-12-04).
    syncLotHouse(engine);
    homeGone(engine, lotName(lot, street), street, keep, room);
    engine.save?.();
    draw(engine);
    return tell(engine, quarterTextFor(street).released(lotName(lot, street), back));
  }
  if (!ensureOnline(engine)) return tell(engine, QUARTER_TEXT.off);
  if (pending) return tell(engine, QUARTER_TEXT.busy);
  // I502: when holding multiple of this kind, send exact (street, lot) so the site releases the exact row;
  // when holding at most one, send { kind } alone for full backward compatibility. A model home always names its door.
  const payload = multiOfKind || kind === 'model' ? { kind, street: blockOf(street)?.tsid || street, lot } : { kind };
  if (online.client.send?.('quarter_release', payload) === false) return tell(engine, QUARTER_TEXT.off);
  pending = 'release';
  pendingStreet = street;
  pendingRoom = room;
  return true;
}

/* Moving house (js/home-move.js) */

/** Your homes that could move to the free lot `lot` here: of its kind, elsewhere, each with why it can't (null: it can). */
function movesTo(engine, lot) {
  if (multiplayer(engine) && !movesOk) return [];
  const kind = kindHere(engine);
  if (!canMove(kind)) return []; // a model home is sold, and another bought
  const to = { street: blockOf(engine.street?.tsid)?.tsid, lot, price: lotPrice(engine.street, lot) };
  if (!to.street || closedHere(engine)) return [];
  const mine = holdingsOfKind(engine, kind);
  return mine.map((h) => {
    const from = { street: blockOf(h.street)?.tsid || h.street, lot: h.lot, paid: h.paid || 0, homeHouse: h.homeHouse === true, ...(h.room ? { room: h.room } : {}) };
    return { kind, from, to, cost: moveCost(to.price, from.paid), label: lotName(from.lot, from.street), several: mine.length > 1, why: moveWhy({ from, to, currants: purse(engine) }) };
  });
}

const moveRefusal = (m) => (m.why === 'shape' ? MOVE_TEXT.shape : m.why === 'currants' ? MOVE_TEXT.currants(m.cost) : m.why === 'closed' ? SOON_TEXT.refusal : '');

function moveVerbs(engine, lot) {
  return movesTo(engine, lot).map((m) => ({ id: `quarter_move:${m.from.street}:${m.from.lot}`, label: MOVE_TEXT.verb(m.several ? m.label : ''), tooltip: MOVE_TEXT.tip(m.label, m.cost), enabled: !m.why && !pending, reason: moveRefusal(m), durationMs: 0 }));
}

function askMove(engine, lot, fromStreet, fromLot) {
  if (ownersPending(engine)) return tell(engine, CHECKING_TEXT);
  const m = movesTo(engine, lot).find((x) => x.from.lot === fromLot && x.from.street === fromStreet);
  if (!m || lots.get(lot)) return tell(engine, refusal(m ? 'taken' : 'none', engine.street?.tsid));
  if (m.why) return tell(engine, moveRefusal(m));
  const to = lotName(lot, engine.street?.tsid);
  const text = moveText({ kind: m.kind, from: m.label, to, price: m.to.price, paid: m.from.paid, newHouse: moveChangesHouse(m.from, m.to, m.from.homeHouse) });
  return ask(engine, { title: 'Move house', kicker: to, text, yes: MOVE_TEXT.yes, no: MOVE_TEXT.no, card: { art: homePicture(lot, engine.street?.tsid) }, onYes: () => move(engine, m) });
}

function move(engine, m) {
  homesFeature.homeMoveReady?.(engine, { kind: m.kind, ...m.from });
  if (!multiplayer(engine)) {
    // The purse may have changed while the question was up.
    const why = moveWhy({ from: m.from, to: m.to, currants: purse(engine) });
    if (why) return tell(engine, moveRefusal({ ...m, why }));
    engine.pc.currants = purse(engine) - m.cost;
    noteCurrants(engine.pc, -m.cost, 'home', { l: 'Home bought or moved' });
    engine.updateHud?.();
    const at = { street: m.to.street, lot: m.to.lot, paid: m.to.price };
    const old = slice[m.kind];
    if (old?.lot === m.from.lot && blockOf(old.street) === blockOf(m.from.street)) slice = { ...slice, [m.kind]: { ...old, ...at } };
    else soloExtra = soloExtra.map((e) => (e.kind === m.kind && e.lot === m.from.lot && blockOf(e.street) === blockOf(m.from.street) ? { ...e, ...at } : e));
    settleMove(engine, m.from, m.to, m.cost);
    lots = soloLots(engine);
    engine.save?.();
    draw(engine);
    return true;
  }
  if (!ensureOnline(engine)) return tell(engine, QUARTER_TEXT.off);
  if (pending) return tell(engine, QUARTER_TEXT.busy);
  if (online.client.send?.('quarter_move', { lot: m.to.lot, fromStreet: m.from.street, fromLot: m.from.lot }) === false) return tell(engine, QUARTER_TEXT.off);
  pending = 'move';
  pendingStreet = engine.street?.tsid;
  return true;
}

/** Moved, solo or as the site settled it: your list of homes follows, the room's way out too, and it says so. */
function settleMove(engine, from, to, cost) {
  const kind = homeKind(to.street);
  const was = (h) => h?.lot === from.lot && blockOf(h.street) === blockOf(from.street);
  if (multiplayer(engine)) {
    const at = { street: blockOf(to.street)?.tsid || to.street, lot: to.lot, paid: lotPriceAt(engine, to) };
    if (was(held[kind])) held = { ...held, [kind]: { ...held[kind], ...at } };
    holdings = holdings.map((h) => (h.kind === kind && was(h) ? { ...h, ...at } : h));
  }
  homesFeature.homeMoved?.(engine, { kind });
  engine.query?.('homeNameMoved', kind, from, to, engine);
  syncLotHouse(engine);
  tell(engine, MOVE_TEXT.done(lotName(from.lot, from.street), lotName(to.lot, to.street), cost), 6000);
}

/** The price of a lot on the street you stand on (0 elsewhere: the site's next answer says what was paid). */
function lotPriceAt(engine, to) {
  return blockOf(engine.street?.tsid) === blockOf(to.street) ? lotPrice(engine.street, to.lot) : 0;
}

/**
 * The apartment hook (Austin 2026-11-30, js/apartment.js): an apartment you give up (here, solo, or
 * online once the server settles it; a player may hold a Quarter lot and an apartment at once, so only
 * a give-up on an apartment floor counts, never what the site says about the lot you hold) sends
 * its furniture back to your furniture storage and what it held to a Moving Box in your house
 * (homes-feature apartmentGiveBack), and says so. `street` the floor it was on (nothing for a lot).
 * #1123 part 2: `keep` ({ street, lot, settings }) sets how it was aside for a rebuy within a game day.
 */
function homeGone(engine, label, street, keep = null, room = 0) {
  if (isModelStreet(street)) return modelHomeGone(engine, label, street, keep, room);
  if (street && !isApartmentStreet(street)) {
    if (room > 0) return lotHomeGone(engine, label, street, keep, room);
    return;
  }
  const res = homesFeature.homeApartmentGiveBack?.(engine, { where: label, room, street: blockOf(street)?.tsid || street || '', ...(keep ? { keep } : {}) });
  // Refused (the check before the sale passed, so only online when the save changed meanwhile): it all
  // stays in the apartment's save, counted by the ledger as before.
  if (res?.ok === false) return tell(engine, APARTMENT_ROOM_TEXT.packKept);
  if (!res || !(res.pieces || res.items)) return;
  tell(engine, APARTMENT_ROOM_TEXT.givenBack(res));
}

/** #2071: Pack up an extra Quarter lot house (room >= 1) when sold back. */
function lotHomeGone(engine, label, street, keep, room) {
  if (!(room > 0)) return;
  const res = homesFeature.homeLotGiveBack?.(engine, { where: label, room, street: blockOf(street)?.tsid || street, ...(keep ? { keep } : {}) });
  if (res?.ok === false) return tell(engine, MODEL_DOOR_TEXT.packKept);
  if (!res || !(res.pieces || res.items)) return;
  tell(engine, MODEL_DOOR_TEXT.givenBack(res));
}

/** A sale or a purchase heard of late, when nothing says which home it was. */
const LATE_TEXT = Object.freeze({
  bought: (paid) => `Your new home is yours!${paid > 0 ? ` You paid ${paid.toLocaleString('en-US')} currants.` : ''}`,
  sold: (back) => (back > 0 ? `Your home is sold for ${back.toLocaleString('en-US')} currants. It is for sale again.` : 'You gave up your home. It is for sale again.'),
});

const SOLD_TEXT = Object.freeze({
  oldKept: "Something from a home you sold before couldn't be packed safely, so nothing was bought. Please send a report.",
});

/** A home was bought or sold (here, or a treehouse: features/treehouse-feature.js): what the site said you hold is out of date. */
function roomsChanged() {
  heldSeq += 1;
  roomsKnown = false;
  roomsAskAt = 0;
}

/** What you hold, asked for now; true once `holdings` is the site's list from after the last home bought or sold. */
async function freshHeld(engine) {
  if (!multiplayer(engine) || !ensureOnline(engine)) return false;
  const seq = heldSeq;
  roomsAskAt = Date.now() + HELD_GAP_MS;
  try {
    const answer = await online.account.quarter(heldBlock().tsid);
    if (seq !== heldSeq) return freshHeld(engine);
    if (takeHeld(answer, engine)) engine.homeShortcutsChanged?.();
  } catch (err) {
    roomsAskAt = Date.now() + HELD_RETRY_MS[1];
    console.warn('[quarter]', err?.message || err);
  }
  return roomsKnown;
}

/**
 * A settled give-up whose answer this page missed (a reload, a dropped socket): it is paid for, so its things come back
 * too. `msg` has its room and not its kind, so each kind's home of that number is packed that the site says you do not
 * hold: a number a later home has taken is not touched, and a home with nothing left in it gives nothing. When the site can't
 * be asked now, homes-feature packs it later (homeRoomsHeld).
 */
async function soldMissed(engine, msg, currants = 0) {
  roomsChanged();
  tell(engine, LATE_TEXT.sold(currants));
  const room = cleanRoomNo(msg?.room);
  if (!(await freshHeld(engine))) return;
  const out = { pieces: 0, items: 0 };
  for (const kind of ROOM_KINDS) {
    if (!isRoomOf(kind, room) || holdings.some((h) => h.kind === kind && cleanRoomNo(h.room) === room)) continue;
    const res = giveBack(engine, { kind, room });
    if (res?.ok === false) continue; // you stand in one, or it can't be packed whole: it stays in the save
    out.pieces += res?.pieces || 0;
    out.items += res?.items || 0;
  }
  if (out.pieces || out.items) tell(engine, MODEL_DOOR_TEXT.givenBack(out), 6000);
  engine.save?.();
}

/**
 * A settled claim whose answer this page missed: told by the home's own address and in its kind's words, both from the
 * site's list, for the message has neither (never by the street you stand on). `fresh`: heard for the first time, so it is
 * the home as one just bought (js/home-buyback.js); a treehouse is features/treehouse-feature.js's.
 */
async function boughtMissed(engine, msg, currants = 0, fresh = false) {
  roomsChanged();
  const lot = Number(msg?.lot) || 0;
  const h = await freshHeld(engine) ? holdings.find((x) => x.lot === lot && cleanRoomNo(x.room) === cleanRoomNo(msg.room)) : null;
  if (!h) return tell(engine, LATE_TEXT.bought(currants));
  tell(engine, h.kind === 'treehouse' ? TREEHOUSE_TEXT.bought(treehouseLotName(h.lot, h.street), currants) : quarterTextFor(h.street).claimed(lotName(h.lot, h.street), currants, { room: cleanRoomNo(h.room) }));
  if (fresh && QUARTER_KINDS.includes(h.kind)) boughtBack(engine, h.kind, h);
}

/** Everything in home `room` of `kind` to the Furniture tab and a Moving Box (homes-feature, tried on a copy first): { ok, pieces, items, short }. */
function giveBack(engine, { kind, room }) {
  const opts = { room };
  if (kind === 'model') return homesFeature.homeModelGiveBack?.(engine, opts) || null;
  if (kind === 'lot') return room > 0 ? homesFeature.homeLotGiveBack?.(engine, opts) || null : { ok: true, pieces: 0, items: 0 };
  if (kind === 'treehouse') return homesFeature.treehouseGiveBack?.(engine, opts) || null;
  // An apartment's plants are its tower balcony's or its Bottletree cellar's, and which it was is not known: both.
  const streets = [heldBlock(), QUARTERS.find((q) => isBogApartmentStreet(q.blocks[0].tsid))?.blocks[0]].filter(Boolean).map((b) => b.tsid);
  const out = { ok: true, pieces: 0, items: 0 };
  for (const at of streets) {
    const res = homesFeature.homeApartmentGiveBack?.(engine, { ...opts, street: at });
    if (res?.ok === false) return res;
    out.pieces += res?.pieces || 0;
    out.items += res?.items || 0;
  }
  return out;
}

/** The number the next home of `kind` gets holds nothing of an old one: packed now if it does. False when that can't be done. */
function clearRoomFor(engine, kind) {
  if (!ROOMS_OF_THEIR_OWN.includes(kind) && kind !== 'lot') return true;
  const used = holdingsOfKind(engine, kind).map((h) => h.room);
  const room = kind === 'lot' ? freeRoomNo(used) : freeRoomNo(used, kind);
  if (kind === 'lot' && !(room > 0)) return true;
  const res = giveBack(engine, { kind, room });
  if (res?.ok === false) return false;
  if (res && (res.pieces || res.items)) tell(engine, MODEL_DOOR_TEXT.givenBack(res), 6000);
  return true;
}

/** The same for a model home: everything in that one, by its room's number (homes-feature homeModelGiveBack), and in no other. */
function modelHomeGone(engine, label, street, keep, room) {
  if (!(room > 0)) return;
  const res = homesFeature.homeModelGiveBack?.(engine, { where: label, room, street: blockOf(street)?.tsid || street, ...(keep ? { keep } : {}) });
  if (res?.ok === false) return tell(engine, MODEL_DOOR_TEXT.packKept);
  if (!res || !(res.pieces || res.items)) return;
  tell(engine, MODEL_DOOR_TEXT.givenBack(res));
}

/**
 * #1123 part 2: the settings of your home of `kind` (lot `lot`) a rebuy within a game day puts back: an
 * apartment's door plaque ({ showName }), a Quarter lot's sign and whether its house is your house style
 * ({ showName, name, homeHouse }). Solo the feature's own; online the site's, as this page last read it.
 */
function homeSettings(engine, kind, lot) {
  const row = multiplayer(engine) ? lots.get(lot) : null;
  if (ROOMS_OF_THEIR_OWN.includes(kind)) return { showName: (multiplayer(engine) ? normalizeLotLook(row) : normalizeLotLook(lots.get(lot) || soloLookOf(kind))).showName, ...(lots.get(lot)?.treeStyle ? { treeStyle: lots.get(lot).treeStyle } : {}) };
  const look = multiplayer(engine) ? normalizeLotLook(row) : normalizeLotLook(lots.get(lot) || soloLook);
  const h = holdingAt(engine, engine.street?.tsid, lot);
  return { showName: look.showName, name: look.name, homeHouse: multiplayer(engine) ? (h ? h.homeHouse === true : held.lot.homeHouse === true) : (h && cleanRoomNo(h.room) > 0 ? h.homeHouse === true : soloHomeHouse) };
}

/** Solo: the winter house picked for one snow home ({ street, lot }), '' for the one it was bought as. */
function setSoloHouse(h, treeStyle) {
  const same = (e) => e?.lot === h?.lot && blockOf(e.street) === blockOf(h?.street);
  if (same(slice.model)) slice = { ...slice, model: { ...slice.model, treeStyle } };
  else soloExtra = soloExtra.map((e) => (e.kind === 'model' && same(e) ? { ...e, treeStyle } : e));
}

/**
 * A snow home as another of the four winter houses (Austin 2026-12-30: "just the 4 or so winter house styles"), free.
 * Solo the slice keeps it; online the site does (POST quarter/look, as a treehouse's style). True once kept.
 */
async function setSnowHouse(engine, lot, id) {
  const street = blockOf(engine.street?.tsid)?.tsid;
  const h = holdingAt(engine, street, lot);
  if (!h || !isSnowStreet(street) || !Object.hasOwn(SNOW_HOUSE_PICKS, id)) return false;
  const treeStyle = SNOW_HOUSE_PICKS[id].sprite === modelHouseOf(street, lot) ? '' : id;
  if (multiplayer(engine)) {
    if (!ensureOnline(engine)) return tell(engine, QUARTER_TEXT.off) || false;
    try {
      await online.account.quarterLook({ kind: 'model', street, lot, treeStyle });
    } catch (err) {
      return tell(engine, err?.message || QUARTER_TEXT.off) || false;
    }
    if (held.model?.lot === lot) held = { ...held, model: { ...held.model, treeStyle } };
    holdings = holdings.map((x) => (x.kind === 'model' && x.lot === lot && blockOf(x.street)?.tsid === street ? { ...x, treeStyle } : x));
    online.client.emote?.(QUARTER_LOT_WORD);
  } else {
    setSoloHouse(h, treeStyle);
    engine.save?.();
  }
  if (blockOf(engine.street?.tsid)?.tsid === street) {
    const row = lots.get(lot);
    if (row && row.owner.id === myId(engine)) row.treeStyle = treeStyle;
    draw(engine);
  }
  engine.homeShortcutsChanged?.();
  tell(engine, SNOW_TEXT.houseChanged(SNOW_HOUSE_PICKS[id].name));
  return true;
}

/** The window of the four (js/ui/treehouse-picker.js), beside your home on its street. */
function openSnowHouses(engine, lot) {
  const street = blockOf(engine.street?.tsid)?.tsid;
  const now = () => snowHouseId(modelHouseOf(street, lot, holdingAt(engine, street, lot)?.treeStyle));
  return openTreehousePicker({
    label: lotName(lot, street),
    title: SNOW_TEXT.houseTitle,
    group: SNOW_TEXT.houseGroup,
    ownText: SNOW_TEXT.houseOwn,
    note: SNOW_TEXT.houseNote,
    cards: () => Object.entries(SNOW_HOUSE_PICKS).map(([id, { sprite, name }]) => ({ id, name, img: `${DECO_BASE}${sprite}.webp`, w: SNOW_HOUSES[sprite][0], h: SNOW_HOUSES[sprite][1], pressed: id === now(), own: sprite === modelHouseOf(street, lot) })),
    pick: (id) => setSnowHouse(engine, lot, id),
    onDock: (dock) => engine.setStageDock?.(dock),
  });
}

/**
 * #1123 part 2 (js/home-buyback.js): a home of `kind` just bought (`h` { street, lot }). The same one within a
 * game day of its sale: homes-feature sets its room out again from the Furniture tab, and its settings come
 * back here (solo at once; online through the site's look route, as setLotLook sends them). Says so.
 */
/** Solo: your name shown or hidden on one apartment's plaque or model home's sign ({ street, lot }); each has its own. */
function setSoloPlaque(h, showName) {
  const kind = homeKind(h?.street);
  const at = soloExtra.findIndex((e) => e.kind === kind && e.lot === h?.lot && blockOf(e.street) === blockOf(h?.street));
  if (at >= 0) soloExtra = soloExtra.map((e, i) => (i === at ? { ...e, showName } : e));
  else if (kind === 'model') soloModelLook = normalizeLotLook({ showName });
  else soloAptLook = normalizeLotLook({ showName });
}

function boughtBack(engine, kind, h) {
  const back = homesFeature.homeBuybackRestore?.(engine, { kind, street: h?.street, lot: h?.lot, room: h?.room || 0 });
  if (!back) return null;
  const s = back.settings || {};
  const look = pickedHouse(h?.street, s.treeStyle);
  if (!multiplayer(engine)) {
    if (look) setSoloHouse(h, look);
    if (ROOMS_OF_THEIR_OWN.includes(kind)) setSoloPlaque(h, s.showName !== false);
    else {
      const idx = soloExtra.findIndex((e) => e.kind === 'lot' && e.lot === h?.lot && blockOf(e.street) === blockOf(h?.street));
      if (idx >= 0) {
        soloExtra = soloExtra.map((e, i) => (i === idx ? { ...e, showName: s.showName !== false, name: s.name || '', homeHouse: s.homeHouse === true } : e));
      } else {
        soloLook = normalizeLotLook({ showName: s.showName !== false, name: s.name || '' });
        soloHomeHouse = s.homeHouse === true;
      }
    }
  } else {
    // Only what differs from a new home's (name shown, no name, your own house style); the site checks each.
    const body = kind === 'apartment' ? { kind: 'apartment' } : kind === 'model' ? { kind: 'model' } : {};
    const signOk = { apartment: aptSignOk, model: modelSignOk }[kind] ?? true;
    if (s.showName === false && signOk) body.showName = false;
    if (kind === 'lot' && s.name) body.name = s.name;
    if (kind === 'lot' && s.homeHouse === true) body.homeHouse = true;
    if (kind === 'model' && look) body.treeStyle = look;
    const says = Object.keys(body).some((k) => k !== 'kind');
    // Part 1 + #2071 fix: always pass { street, lot } when holding multiple homes of that kind (or model) so look updates target the bought-back home.
    if (h?.street && h?.lot && (kind === 'model' || holdingsOfKind(engine, kind).length > 1 || cleanRoomNo(h.room) > 0)) Object.assign(body, { street: h.street, lot: h.lot });
    if (says && online?.account?.quarterLook) {
      online.account.quarterLook(body).then((saved) => {
        if (kind === 'lot' && !cleanRoomNo(h?.room)) held.lot = { ...held.lot, homeHouse: saved?.homeHouse === true };
        syncLotHouse(engine);
        online?.client?.emote?.(QUARTER_LOT_WORD);
        refresh(engine, { force: true });
      }).catch((err) => tell(engine, err?.message || QUARTER_TEXT.off));
    }
  }
  tell(engine, buybackLine(kind, back));
  return back;
}

/**
 * #807: the owner changes their lot's sign ({ showName?, name? }; the house is their house style, set in
 * Customize your house, Austin 2026-12-05).
 * Solo the slice keeps it; online the site does (POST groddle/v1/quarter/look, which checks a name as
 * it checks a character's), then the block hears the emote word QUARTER_LOT_WORD and reads it again.
 * A name the word filter refuses is refused here first. Online it answers a promise of true once saved.
 */
export function setLotLook(engine, change = {}, targetLot = 0) {
  const lot = targetLot || lotOf(lots, myId(engine));
  if (!lot) {
    tell(engine, QUARTER_TEXT.none);
    return false;
  }
  // #854: an apartment door's plaque has its owner's name only: shown or hidden, its own (not the lot's).
  // A model home's sign the same: its owner's name only.
  const kind = kindHere(engine);
  const apartment = kind === 'apartment';
  const plaque = ROOMS_OF_THEIR_OWN.includes(kind);
  if (plaque) change = change.showName !== undefined ? { showName: change.showName } : {};
  if (plaque && change.showName === undefined) return false;
  const { next, why } = applyLookChange(lots.get(lot), change);
  if (why) {
    tell(engine, why);
    return false;
  }
  const line = (look) => (apartment ? (look.showName ? APARTMENT_PLATE_TEXT.shown : APARTMENT_PLATE_TEXT.hidden) : lookChangeLine(change, look));
  if (!multiplayer(engine)) {
    if (plaque) setSoloPlaque({ street: engine.street?.tsid, lot }, next.showName);
    else {
      const idx = soloExtra.findIndex((e) => e.kind === 'lot' && e.lot === lot && blockOf(e.street) === blockOf(engine.street?.tsid));
      if (idx >= 0) soloExtra = soloExtra.map((e, i) => (i === idx ? { ...e, showName: next.showName, name: next.name } : e));
      else soloLook = normalizeLotLook(next);
    }
    lots = soloLots(engine);
    engine.save?.();
    draw(engine);
    tell(engine, line(next));
    return true;
  }
  if (!ensureOnline(engine)) return tell(engine, QUARTER_TEXT.off) || false;
  if ((apartment && !aptSignOk) || (kind === 'model' && !modelSignOk)) return tell(engine, QUARTER_TEXT.off) || false;
  if (pending) return tell(engine, QUARTER_TEXT.busy) || false;
  const body = plaque ? { kind } : {};
  if ((kind === 'model' || holdingsOfKind(engine, kind).length > 1) && engine.street?.tsid) {
    body.street = blockOf(engine.street.tsid)?.tsid || engine.street.tsid;
    body.lot = lot;
  }
  for (const k of ['showName', 'name']) if (change[k] !== undefined) body[k] = next[k];
  pending = 'look';
  const mine = generation;
  return (async () => {
    try {
      const saved = normalizeLotLook(await online.account.quarterLook(body));
      const row = lots.get(lot);
      if (row && row.owner.id === myId(engine)) Object.assign(row, saved);
      pending = '';
      if (mine === generation) draw(engine);
      online.client.emote?.(QUARTER_LOT_WORD);
      tell(engine, line(saved));
      return true;
    } catch (err) {
      pending = '';
      tell(engine, err?.message || QUARTER_TEXT.off);
      return false;
    }
  })();
}

/* ------------------------------------------------------------------ */
/* Your lot's house as your house style (Austin 2026-12-04, 12-05)     */
/* ------------------------------------------------------------------ */

/**
 * "They can only have it look like this style of house if they select the quarter style." (Austin
 * 2026-12-04) and "It shouldn't be possible to display one thing for the quarter but another on your
 * street. ... keep the ability to pick the location/quarter style only as an option at those specific
 * locations." (Austin 2026-12-05). A player has one house style, drawn on their home street and on
 * their Quarter lot alike: one of Glitch's ten (homes.js `house`) or, while they hold a lot, that lot's
 * own house (home-house.js the `lot` house, kept as homes.js `lotHouse`), picked as a card in Customize
 * your house. The home keeps its last Glitch style for when they pick one again or the lot is sold (the
 * pick goes with the lot). The pick's one truth: solo `soloHomeHouse` (the slice's `homeHouse`), online
 * the site's (its held row's and its block rows' `homeHouse`, src/Quarter.php home_house).
 * PURE apart from the module state: the lotHouse row wanted now, null for none, undefined when not
 * known yet (online before the site answered, or a site that keeps no pick).
 */
export function lotHouseWanted(engine) {
  const solo = !multiplayer(engine);
  if (!solo && !heldAt) return undefined;
  const lotHoldings = holdingsOfKind(engine, 'lot');
  const room0 = lotHoldings.find((x) => !cleanRoomNo(x.room)) || null;
  const h = solo ? (!cleanRoomNo(slice.lot?.room) ? slice.lot : room0) : (room0 || (!cleanRoomNo(held.lot?.room) ? held.lot : null));
  if (!h?.lot) return null;
  const on = solo ? soloHomeHouse : h.homeHouse;
  if (on == null) return undefined;
  if (on !== true) return null;
  const sprite = lotHouseOf(h.street, h.lot);
  return sprite ? { street: blockOf(h.street).tsid, lot: h.lot, sprite } : null;
}

/** Keep the home's `lotHouse` in step with your lot and your pick (engine.setHomeLotHouse redraws the home street). */
function syncLotHouse(engine) {
  // #2122: never let askHeld / Quarter holding sync clobber an active Tier 5 Lab lotHouse.
  if (engine.homeContext?.()?.lotHouse?.lab === true) return;
  const want = lotHouseWanted(engine);
  if (want === undefined || engine.homeContext?.()?.owned !== true) return;
  engine.setHomeLotHouse?.(want);
}

/** The Customize window's card for your lot's house: { sprite, name, label, on }, or null with no Quarter lot. */
export function quarterHouseCard(engine, target = null) {
  const extraRoom = cleanRoomNo(target?.room);
  if (extraRoom > 0 && target?.street && target?.lot) {
    const h = holdingAt(engine, target.street, target.lot);
    const sprite = lotHouseOf(target.street, target.lot);
    if (!sprite) return null;
    const on = h ? h.homeHouse === true : false;
    return { sprite, name: lotHouseName(sprite), label: lotName(target.lot, target.street), on };
  }
  const lotHoldings = holdingsOfKind(engine, 'lot');
  const room0 = lotHoldings.find((x) => !cleanRoomNo(x.room)) || null;
  const h = multiplayer(engine) ? (room0 || (!cleanRoomNo(held.lot?.room) ? held.lot : null)) : (!cleanRoomNo(slice.lot?.room) ? slice.lot : room0);
  if (!h?.lot) return null;
  const sprite = lotHouseOf(h.street, h.lot);
  if (!sprite) return null;
  const pick = multiplayer(engine) ? h.homeHouse : soloHomeHouse;
  const on = pick == null ? engine.homeContext?.()?.lotHouse?.sprite === sprite : pick === true;
  return { sprite, name: lotHouseName(sprite), label: lotName(h.lot, h.street), on };
}

/**
 * Make your Quarter lot's own house your house style (true) or go back to your Glitch style (false), from
 * the Customize window: the home street and the lot both show it (or for room > 0, that Quarter lot alone).
 */
export function setLotHouseShown(engine, show, target = null) {
  const want = show === true;
  const extraRoom = cleanRoomNo(target?.room);
  if (extraRoom > 0 && target?.street && target?.lot) {
    const sprite = lotHouseOf(target.street, target.lot);
    if (!multiplayer(engine)) {
      soloExtra = soloExtra.map((e) => (e.kind === 'lot' && e.lot === target.lot && blockOf(e.street) === blockOf(target.street) ? { ...e, homeHouse: want } : e));
      homesFeature.setLotRoomLotHouse?.(extraRoom, want && sprite ? { street: blockOf(target.street)?.tsid || target.street, lot: target.lot, sprite } : null, engine);
      engine.save?.();
      return true;
    }
    if (!ensureOnline(engine)) return false;
    return (async () => {
      try {
        const saved = await online.account.quarterLook({ homeHouse: want, street: blockOf(target.street)?.tsid || target.street, lot: target.lot });
        const on = saved?.homeHouse === true;
        holdings = holdings.map((h) => (h.kind === 'lot' && h.lot === target.lot && blockOf(h.street) === blockOf(target.street) ? { ...h, homeHouse: on } : h));
        if (on || homesFeature.lotRoomHouse?.(extraRoom, engine)?.lotHouse?.lab !== true) {
          homesFeature.setLotRoomLotHouse?.(extraRoom, on && sprite ? { street: blockOf(target.street)?.tsid || target.street, lot: target.lot, sprite } : null, engine);
        }
        return true;
      } catch (err) {
        tell(engine, err?.message || QUARTER_TEXT.off);
        return false;
      }
    })();
  }
  if (!multiplayer(engine)) {
    if (!slice.lot.lot) return false;
    soloHomeHouse = want;
    syncLotHouse(engine);
    engine.save?.();
    return true;
  }
  if (!held.lot.lot || !ensureOnline(engine)) return false;
  return (async () => {
    try {
      const saved = await online.account.quarterLook({ homeHouse: want });
      const on = saved?.homeHouse === true;
      held.lot = { ...held.lot, homeHouse: on };
      // #2122: keep `holdings` in sync with `held.lot` so `lotHouseWanted` never reads stale `homeHouse: true`.
      holdings = holdings.map((h) => (
        h.kind === 'lot' && (
          (saved?.street && Number(saved?.lot) > 0)
            ? (h.lot === Number(saved.lot) && blockOf(h.street) === blockOf(saved.street))
            : !cleanRoomNo(h.room)
        )
          ? { ...h, homeHouse: on }
          : h
      ));
      syncLotHouse(engine);
      return true;
    } catch (err) {
      tell(engine, err?.message || QUARTER_TEXT.off);
      return false;
    }
  })();
}

/**
 * #1046: your own lot drawn again after a change in Customize your house opened from it (homes-feature
 * openHouseCustomize `away`): solo from the save, online your row takes your house now and your pick.
 */
function redrawOwnLot(engine, target = null) {
  if (!onBlock(engine) || kindHere(engine) !== 'lot') return false;
  if (!multiplayer(engine)) {
    lots = soloLots(engine);
    draw(engine);
    return true;
  }
  const extraRoom = cleanRoomNo(target?.room);
  if (extraRoom > 0 && target?.lot) {
    const row = lots.get(target.lot);
    if (!row || row.owner.id !== myId(engine)) return false;
    const h = holdingAt(engine, engine.street.tsid, target.lot);
    const look = homesFeature.lotRoomHouse?.(extraRoom, engine);
    lots.set(target.lot, { ...row, house: look?.house || row.house, style: look?.style || row.style, homeHouse: h ? h.homeHouse === true : row.homeHouse === true });
    draw(engine);
    return true;
  }
  const h = held.lot;
  const row = h?.lot && blockOf(h.street) === blockOf(engine.street.tsid) ? lots.get(h.lot) : null;
  if (!row || row.owner.id !== myId(engine)) return false;
  const home = engine.homeContext?.() || {};
  lots.set(h.lot, { ...row, house: home.house || row.house, style: home.style || row.style, homeHouse: h.homeHouse === true });
  draw(engine);
  return true;
}

/** #807: the owner's Name this lot box (the source's askPlayer name box, ui/name-prompt.js). */
function askLotName(engine, row, lot = 0) {
  openNamePrompt({
    title: LOT_LOOK_TEXT.promptTitle,
    label: LOT_LOOK_TEXT.promptLabel,
    hint: LOT_LOOK_TEXT.promptHint,
    value: normalizeLotLook(row).name,
    maxChars: LOT_NAME_MAX,
    restrict: LOT_NAME_RESTRICT,
    onSubmit: (typed) => setLotLook(engine, { name: typed }, lot),
  });
}

/**
 * The front's click: the owner's home street through the visit (G328), or your own home; the home
 * card names the lot or apartment it went through ("Entering 240 Gregarious Towers").
 */
function visit(engine, row, lot = 0) {
  if (!row) return false;
  const tsid = engine.street?.tsid;
  const door = lot ? lotName(lot, tsid) : '';
  const block = blockOf(tsid);
  if (!multiplayer(engine) || row.owner.id === myId(engine)) {
    const room = roomAt(engine, tsid, lot);
    if (room > 0) {
      engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
      homesFeature.enterLotHome?.({ street: block?.tsid || tsid, lot, label: door, hall: engine.street?.label || block?.label || '', room }, engine);
      return true;
    }
    engine.homeTravel?.('teleport', { door });
    return true;
  }
  const roomNo = cleanRoomNo(row.room);
  const name = shownOwner(engine, row);
  if (roomNo > 0) {
    if (engine.query?.('visitLotHome', row.owner.id, name, engine, { door, lot, roomNo }) == null) tell(engine, QUARTER_TEXT.off);
    return true;
  }
  // Austin 2026-12-01: a hidden name stays hidden through the visit the lot leads to.
  // #1918: keep the lot the visitor walked in from so the home street's signpost always leads back to that Quarter block.
  const fromLot = lot && tsid ? { street: tsid, lot } : null;
  if (engine.query?.('visitHome', row.owner.id, name, engine, { door, via: 'lot', fromLot }) == null) tell(engine, QUARTER_TEXT.off);
  return true;
}

/**
 * An apartment's door (js/apartment.js): your own opens your apartment (homes-feature enterApartment:
 * the trip home lands in it, the hall you stand in its way back); someone else's lets you in with a
 * key, else knocks (neighbours-mp-feature visitApartment), and lands you in theirs.
 */
function enterApartmentDoor(engine, row, lot) {
  if (!row) return false;
  const tsid = engine.street?.tsid;
  const label = lotName(lot, tsid);
  const block = blockOf(tsid);
  if (!multiplayer(engine) || row.owner.id === myId(engine)) {
    engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
    homesFeature.enterApartment({ street: block?.tsid || tsid, lot, label, hall: engine.street?.label || block?.label || '', room: roomAt(engine, tsid, lot) }, engine);
    return true;
  }
  const name = shownOwner(engine, row);
  if (engine.query?.('visitApartment', row.owner.id, name, engine, { door: label, via: 'apartment', lot, roomNo: cleanRoomNo(row.room) }) == null) tell(engine, QUARTER_TEXT.off);
  return true;
}

/**
 * A model home's front door: your own goes in (homes-feature enterModelHome, this street its way back), by the room
 * its lot has; someone else's lets you in with a key to that very home, else knocks (neighbours-mp-feature visitModelHome).
 */
function enterModelDoor(engine, row, lot, { hatch = false } = {}) {
  if (!row) return false;
  const tsid = engine.street?.tsid;
  const label = lotName(lot, tsid);
  const block = blockOf(tsid);
  if (!multiplayer(engine) || row.owner.id === myId(engine)) {
    const room = roomAt(engine, tsid, lot);
    // Never another home's rooms: without its number, or without the page's part that draws it, the door stays shut.
    if (!(room > 0) || !homesFeature.enterModelHome) return tell(engine, QUARTER_TEXT.off) || true;
    engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
    homesFeature.enterModelHome({ street: block?.tsid || tsid, lot, label, hall: engine.street?.label || block?.label || '', room, layout: modelLayoutOf(tsid), ...(hatch ? { hatch } : {}) }, engine);
    return true;
  }
  const roomNo = cleanRoomNo(row.room);
  if (!roomNo || engine.query?.('visitModelHome', row.owner.id, shownOwner(engine, row), engine, { door: label, lot, roomNo, layout: modelLayoutOf(tsid) }) == null) tell(engine, QUARTER_TEXT.off);
  return true;
}

/**
 * The home street's quarter arm (ours, home-street-mp-feature), and the apartment shortcut: to the
 * block of `heldRow` ({ street, lot }: the owner's lot, or your apartment), standing at that lot or door.
 * From your own home or a visit, as a signpost trip (engine.enter ends either, as Back to Ur's
 * does). True once under way. Which homes the arm may lead to is homeArm's (quarterGo).
 */
async function goToLot(engine, heldRow) {
  const h = normalizeHeld(heldRow);
  if (!h) return false;
  let street = null;
  try {
    street = await loadStreetData(h.street);
  } catch (err) {
    console.warn('[quarter]', err?.message || err);
  }
  const at = lotArrival(street, h.lot);
  if (!at) {
    tell(engine, QUARTER_TEXT.off);
    return false;
  }
  return engine.enter(at.tsid, { spawnX: at.spawnX, spawnY: at.spawnY });
}

/* ------------------------------------------------------------------ */
/* The apartment shortcut (Home window, Map's home card)               */
/* ------------------------------------------------------------------ */

/**
 * Ours (Austin 2026-11-30, inventions apartment-shortcut): "For apartment owners, can we extend these
 * teleport areas for our apartment?" Beside Teleport home (the Home window) and House (the Map's home
 * card), a button named for the apartment you hold ("240 Gregarious Towers"): it takes you to that
 * apartment's floor at its door's x, on the floor line in front of it (lotArrival), so one click on
 * the door goes in. Teleport home's own rules (game.js teleportHome): free, no cooldown, refused by
 * what refuses it (engine.homeTripBlock, with its words). At home too (Austin 2026-11-30, a second
 * ruling): from your house, your home street or your apartment it takes you to the hallway by your
 * door (engine.enter ends the stay at home, as Back to Ur does). Glitch had no such button (its map
 * had no home buttons).
 */
const APARTMENT_SHORTCUT_TEXT = Object.freeze({
  tip: (label) => `Teleport to the door of ${label}`,
});

/** Online: when the site was last asked what you hold (held), and the ask under way. */
const HELD_GAP_MS = 60000;
let heldAt = 0;
let heldAsking = null;
/** After a failed ask (askHeld is called every second until one lands): the wait before the next, longer each time. */
const HELD_RETRY_MS = [5000, 15000, HELD_GAP_MS];
let heldFails = 0;
let heldRetryAt = 0;
/** #1691: saved Ur street when arriving at an apartment via shortcut (cleared on walking away). */
let shortcutReturn = null;

const sameQuarterBlock = (a, b) => {
  if (!a || !b) return false;
  if (a === b) return true;
  const ba = blockOf(a)?.tsid || a;
  const bb = blockOf(b)?.tsid || b;
  return ba === bb;
};

/** The shortcut's own block, or inside the model home / extra Quarter lot it went to. */
function sameShortcutPlace(tsid, block) {
  if (sameQuarterBlock(tsid, block)) return true;
  const at = (shortcutReturn?.model || shortcutReturn?.lotRoom) ? homeRoomOfKey(tsid) : null;
  if (shortcutReturn?.model && at?.kind === 'model' && at.room === shortcutReturn.model) return true;
  return Boolean(shortcutReturn?.lotRoom && at?.kind === 'lot' && at.room === shortcutReturn.lotRoom);
}

/** A holding as the site sends it ({ street, lot, paid }), checked: noHolding() when it is none. */
function heldRowFrom(r) {
  const h = normalizeHeld(r);
  // Whether your house style is the lot's own house (heldRow `homeHouse`): null from a site that sends none.
  const homeHouse = typeof r?.homeHouse === 'boolean' ? r.homeHouse : null;
  const room = cleanRoomNo(r?.room);
  return h ? { street: h.street, lot: h.lot, paid: Math.max(0, Math.floor(Number(r?.paid) || 0)), homeHouse, ...(room ? { room } : {}) } : noHolding();
}

/** The site's `held`, `holdings`, and `slots` into module state; true when shortcuts need refresh. */
function takeHeld(answer, engine = null) {
  if (!answer?.held || typeof answer.held !== 'object') return false;
  heldKnown = true;
  const before = `${held.apartment.street}:${held.apartment.lot}|${held.model ? `${held.model.street}:${held.model.lot}|` : ''}${holdings.map((h) => `${h.kind}:${h.street}:${h.lot}:${h.room || 0}`).join(',')}|${slots.bonusUnlocked}`;
  held = { lot: heldRowFrom(answer.held.lot), apartment: heldRowFrom(answer.held.apartment), ...(answer.held.model ? { model: heldRowFrom(answer.held.model) } : {}) };
  if (Array.isArray(answer.holdings)) {
    holdings = normalizeHoldings(answer.holdings);
    roomsKnown = true;
  } else {
    roomsKnown = false;
    const synth = [];
    for (const k of ['lot', 'apartment', 'treehouse', 'model']) {
      const r = answer.held[k];
      if (r && r.street && Number(r.lot) > 0) synth.push({ street: r.street, lot: Number(r.lot), kind: k, paid: Number(r.paid) || 0, homeHouse: r.homeHouse === true, showName: true, name: '', treeStyle: r.treeStyle || '', ...(k === 'model' ? { room: r.room } : {}) });
    }
    holdings = normalizeHoldings(synth);
  }
  slots = normalizeSlots(answer.slots, holdings);
  heldAt = Date.now();
  if (engine) {
    syncLotHouse(engine);
    // #1698: immediately re-sync abode deed quests once online holdings arrive.
    deedSyncAt = 0;
    syncAbodeDeedQuests(engine, heldAt);
  }
  // #1046: an open Customize your house window draws again, its lot card now known.
  refreshHousePicker();
  const after = `${held.apartment.street}:${held.apartment.lot}|${held.model ? `${held.model.street}:${held.model.lot}|` : ''}${holdings.map((h) => `${h.kind}:${h.street}:${h.lot}:${h.room || 0}`).join(',')}|${slots.bonusUnlocked}`;
  return after !== before;
}

/** The block asked for what you hold (any answers it): the first apartment floor's. */
const heldBlock = () => QUARTERS.find((q) => q.style === 'apartment')?.blocks[0] || null;

/**
 * Online, away from the blocks: ask the site what you hold (src/Quarter.php block `held`, any block
 * answers it: the first apartment floor's), at most once a minute; when the apartment changed, the
 * Home window and the Map draw again (engine.homeShortcutsChanged).
 */
function askHeld(engine) {
  if (!multiplayer(engine) || heldAsking || (heldAt && Date.now() - heldAt < HELD_GAP_MS) || Date.now() < heldRetryAt) return;
  const o = ensureOnline(engine);
  const block = heldBlock();
  if (!o || !block) return;
  const seq = heldSeq;
  heldAt = Date.now();
  heldAsking = Promise.resolve()
    .then(() => o.account.quarter(block.tsid))
    .then((answer) => {
      heldFails = 0;
      heldRetryAt = 0;
      if (seq !== heldSeq) {
        heldAt = 0; // from before a home was bought or sold here: asked again
        return;
      }
      if (takeHeld(answer, engine)) engine.homeShortcutsChanged?.();
    })
    .catch((err) => {
      heldAt = 0;
      heldRetryAt = Date.now() + HELD_RETRY_MS[Math.min(heldFails, HELD_RETRY_MS.length - 1)];
      heldFails += 1;
      console.warn('[quarter]', err?.message || err);
    })
    .finally(() => { heldAsking = null; });
}

/** The apartment you hold, as the shortcut names it ({ street, lot, label, tip }), or null. */
function myApartment(engine) {
  if (multiplayer(engine)) askHeld(engine);
  const h = holding(engine, 'apartment');
  const block = h.lot ? blockOf(h.street) : null;
  if (!block || !isApartmentStreet(block.tsid) || !blockLots(block).includes(h.lot)) return null;
  const label = lotName(h.lot, block.tsid);
  // #865: the tower it is in (js/tower-floors.js TOWERS id and name), for the Home window's picture of it.
  const q = quarterOfStreet(block.tsid);
  return { street: block.tsid, lot: h.lot, label, tip: APARTMENT_SHORTCUT_TEXT.tip(label), tower: q?.tower || '', towerLabel: q?.name || '' };
}

/**
 * QA (solo) #865: &homeapt=1 (homes-feature: inside 240 Gregarious Towers) holds that apartment too, so
 * the Home window and the Map show it as yours (its picture, its shortcut). A fresh game (init) or a save (restore).
 */
function holdQaApartment(engine) {
  // QA &homeaptpaid=<n>: what it cost (#1123: the sale question's Sell for N currants); &homeapt=bog holds 303 Froughtful Villa Apartments.
  const bogDemo = /^(?:bog|froughtful)$/i.test(String(engine?.param?.('homeapt') || ''));
  if (!multiplayer(engine) && engine?.param?.('homeapt') && !slice.apartment.lot) {
    slice = { ...slice, apartment: { street: bogDemo ? 'GQF0100000001' : 'GDOBRNDMU2V2Q34', lot: bogDemo ? 303 : 240, paid: Math.max(0, Math.floor(Number(engine.param('homeaptpaid')) || 0)) } };
  }
  // QA (solo) W13 &abodedemo=1: with &homeapt=1, a second apartment (303 Froughtful Villa Apartments, 4,000 paid)
  // on the first deed (+1 slot): the Home window's two apartment rows, their Sell, and the slot fold.
  if (!multiplayer(engine) && engine?.param?.('abodedemo') && slice.apartment.lot && !soloExtra.length) {
    soloExtra = [{ street: 'GQF0100000001', lot: 303, kind: 'apartment', paid: 4000, homeHouse: false, showName: true, name: '', treeStyle: '', room: 1 }];
    soloBonusUnlocked = Math.max(soloBonusUnlocked, 1);
  }
}

/** The button, once you have a home street (as Teleport home) and hold an apartment: away or at home. */
function apartmentShortcut(engine) {
  const home = engine.homeContext?.() || {};
  if (home.owned !== true) return null;
  return myApartment(engine);
}

/**
 * The trip: Teleport home's checks first (no home street: no trip; its refusals, in its words), then
 * to the floor at the door, from anywhere at home too. True once under way, false when refused, null
 * with no apartment.
 */
function apartmentShortcutGo(engine) {
  const apt = myApartment(engine);
  if (!apt) return null;
  const home = engine.homeContext?.() || {};
  if (home.owned !== true) return false;
  const blocked = engine.homeTripBlock?.();
  if (blocked) {
    engine.toast?.(blocked.msg);
    return false;
  }
  const prevReturn = shortcutReturn;
  const origin = snapshotAbodeOrigin(engine, {
    current: abodeReturnStillValid(shortcutReturn, engine?.streetTsid || engine?.street?.tsid, { interiorTsid: HOME_APARTMENT_TSID, sameBlock: sameShortcutPlace }) ? shortcutReturn : null,
    targetBlock: apt.street,
    sameBlock: sameQuarterBlock,
  });
  shortcutReturn = origin ? { ...origin, block: apt.street, placeLabel: apt.label } : null;
  Promise.resolve(goToLot(engine, { street: apt.street, lot: apt.lot })).then((ok) => {
    if (ok === false) shortcutReturn = prevReturn;
  });
  return true;
}

/* ------------------------------------------------------------------ */
/* I502 (W13): the Home window's extra abodes and slot cards           */
/* ------------------------------------------------------------------ */

/**
 * Austin 2026-12-20 (I502, Neon's backend): with two or more abodes of a kind the Home window lists each one
 * (js/ui/abode-slots.js abodeRows), with Teleport (Teleport home's rules, to its door) and Sell. Sell goes to the
 * door first and asks the door's own sale question there, so the sale keeps every check it has at the door
 * (which lot, what it paid, the room's census) and the player sees the one being sold.
 */
function abodeHoldingsLabelled(engine) {
  return holdingsList(engine).map((h) => ({ ...h, label: h.kind === 'treehouse' ? treehouseLotName(h.lot, h.street) : lotName(h.lot, h.street) }));
}

function abodeHere(engine) {
  const apt = engine.query?.('apartmentHere', engine);
  if (apt?.street && apt.lot) return { kind: 'apartment', street: apt.street, lot: apt.lot };
  const model = engine.query?.('modelHomeHere', engine);
  if (model?.street && model.lot) return { kind: 'model', street: model.street, lot: model.lot };
  const lotHome = engine.query?.('lotHomeHere', engine);
  if (lotHome?.street && lotHome.lot) return { kind: 'lot', street: lotHome.street, lot: lotHome.lot };
  const tree = engine.query?.('treehouseHere', engine);
  if (tree?.street) return { kind: 'treehouse', street: tree.street, label: tree.label || '' };
  return null;
}

function abodePlaces(engine) {
  if (engine.homeContext?.()?.owned !== true) return [];
  if (multiplayer(engine)) askHeld(engine);
  return abodeRows(abodeHoldingsLabelled(engine), abodeHere(engine)).map((r) => ({
    ...r,
    // I893: your own name for it, '' with none; the rows keep the order of their addresses.
    name: engine.query?.('homeNameOf', r, engine) || '',
    // Its picture: an apartment's tower (js/tower-floors.js), a treehouse's own house (Tiny Speck's door_asset_treehouse_0N).
    tower: r.kind === 'apartment' ? quarterOfStreet(blockOf(r.street)?.tsid || r.street)?.tower || '' : '',
    // A model home's: its own house on its street.
    sprite: r.kind === 'treehouse' ? treeSprite(holdingAt(engine, r.street, r.lot)?.treeStyle) : r.kind === 'model' ? modelHouseOf(r.street, r.lot, holdingAt(engine, r.street, r.lot)?.treeStyle) : '',
  }));
}

/** I947: a place's small picture: its tower, or its own house's deco (js/places-signpost.js). */
function placePicture({ kind, street, lot, treeStyle = '' }) {
  const hub = String((kind === 'treehouse' ? treehouseQuarterOf(street) : quarterOfStreet(blockOf(street)?.tsid || street))?.hubId || '');
  if (kind === 'apartment') return { tower: quarterOfStreet(blockOf(street)?.tsid || street)?.tower || '', sprite: '', hub };
  return { hub, tower: '', sprite: kind === 'treehouse' ? treeSprite(treeStyle) : kind === 'model' ? modelHouseOf(street, lot, treeStyle) : lotHouseOf(street, lot) };
}

function treeSprite(style) {
  return TREEHOUSE_STYLES[style]?.sprite || '';
}

/** Solo, a save from before R99 / #2071: your other apartments and Quarter lots get the next room numbers, in the order bought. PURE. */
export function roomsGiven(extra, first, firstLot = null) {
  const usedApt = first?.lot ? [first.room || 0] : [];
  const usedLot = firstLot?.lot ? [firstLot.room || 0] : [0];
  return extra.map((e) => {
    if (e.kind !== 'apartment' && e.kind !== 'lot') return e;
    const used = e.kind === 'lot' ? usedLot : usedApt;
    const { room: had, ...rest } = e;
    const room = had && !used.includes(had) ? had : freeRoomNo(used);
    used.push(room);
    return room ? { ...rest, room } : rest;
  });
}

function abodeRowById(engine, id) {
  return abodePlaces(engine).find((r) => r.id === id) || null;
}

/** To an abode's door (Teleport home's checks first). Resolves true once there, false when refused. */
async function abodeTrip(engine, row) {
  const blocked = engine.homeTripBlock?.();
  if (blocked) {
    engine.toast?.(blocked.msg);
    return false;
  }
  if (row.kind === 'treehouse') return (await engine.query?.('treehouseGoTo', { street: row.street, lot: row.lot }, engine)) === true;
  if (row.kind === 'apartment' || row.kind === 'model' || (row.kind === 'lot' && cleanRoomNo(row.room) > 0)) {
    const prevReturn = shortcutReturn;
    const origin = snapshotAbodeOrigin(engine, {
      current: abodeReturnStillValid(shortcutReturn, engine?.streetTsid || engine?.street?.tsid, { interiorTsid: HOME_APARTMENT_TSID, sameBlock: sameShortcutPlace }) ? shortcutReturn : null,
      targetBlock: row.street,
      sameBlock: sameQuarterBlock,
    });
    shortcutReturn = origin ? { ...origin, block: row.street, placeLabel: row.label || lotName(row.lot, row.street), ...(row.kind === 'model' ? { model: cleanRoomNo(row.room) } : row.kind === 'lot' ? { lotRoom: cleanRoomNo(row.room) } : {}) } : null;
    const ok = (await goToLot(engine, { street: row.street, lot: row.lot })) !== false;
    if (!ok) shortcutReturn = prevReturn;
    return ok;
  }
  return (await goToLot(engine, { street: row.street, lot: row.lot })) !== false;
}

async function abodePlaceGo(engine, id) {
  const row = abodeRowById(engine, id);
  if (!row) return null;
  return abodeTrip(engine, row);
}

/** Sell: on its block already, the door's question at once; else to its door, then the question. */
async function abodePlaceSell(engine, id) {
  const row = abodeRowById(engine, id);
  if (!row) return null;
  const onIt = blockOf(engine.street?.tsid)?.tsid === (blockOf(row.street)?.tsid || row.street) || engine.street?.tsid === row.street;
  if (!onIt && !(await abodeTrip(engine, row))) return false;
  if (row.kind === 'treehouse') return engine.query?.('treehouseAskSell', row.lot, engine) ?? false;
  return askSell(engine, row.lot);
}

/** The slot fold's model (js/ui/abode-slots.js abodeDeedModel). */
function abodeSlotCards(engine) {
  if (engine.homeContext?.()?.owned !== true) return null;
  const completed = engine?.questState?.completed || engine?.pc?.quests?.completed || engine?.query?.('completedQuests') || [];
  return abodeDeedModel(getAbodeSlots(engine), ABODE_DEED_TIERS, { completed, level: engine?.pc?.level, currants: purse(engine) });
}

const ABODE_DEED_TEXT = Object.freeze({
  ask: (title, slots, price) => `Buy the ${title} deed for ${price.toLocaleString('en-US')} currants? It adds ${slots === 1 ? 'one more abode' : `${slots} more abodes`} of any kind: a house, an apartment or a treehouse.`,
  yes: 'Buy deed',
  no: 'Not now',
  done: (slots) => `Deed bought: you can hold ${slots === 1 ? 'one more abode' : `${slots} more abodes`} now.`,
});

/** Buy a deed from the slot fold: asked first, then quarter-feature unlockAbodeSlot (the site's rules online). */
function abodeDeedBuy(engine, tier) {
  const def = ABODE_DEED_TIERS.find((d) => d.tier === Number(tier));
  if (!def) return false;
  const go = async () => {
    const res = await unlockAbodeSlot(engine, def.tier);
    tell(engine, res?.ok ? ABODE_DEED_TEXT.done(def.slots) : res?.text || QUARTER_TEXT.off);
    engine.homeShortcutsChanged?.();
    return res;
  };
  return ask(engine, { title: def.title, kicker: ABODE_DEED_TEXT.yes, text: ABODE_DEED_TEXT.ask(def.title, def.slots, def.price), yes: ABODE_DEED_TEXT.yes, no: ABODE_DEED_TEXT.no, onYes: go });
}

/** Tiny Speck's signpost arm (TSEngineAssets signpost_arm.png), as every home street arm. */
const SIGN_ARM_ART = 'assets/ui/signpost/signpost_arm.webp';

/**
 * The home street's quarter arm (ours, Austin 2026-11-27; inventions home-quarter-arm): an arm on
 * the post's top row (street-render oneArmSignpost's first slot, where Back to Ur is) pointing
 * right, with the lot's name ("1105 Marylpole Mount Quarter", generate_pol_label), into `holder`
 * (the post's 0.8 holder) as a board of `box` (addSignBoard: hover glow, click, number `key`).
 * Online home-street-mp-feature hangs it on the friends' signpost; solo this feature draws it.
 * Null when `heldRow` is no lot.
 */
export function addQuarterArm(PIXI, box, holder, heldRow, { key, verbId = 'sign_quarter' } = {}) {
  const arm = homeArm(heldRow);
  if (!arm) return null;
  const row = new PIXI.Container();
  row.y = SIGN_FIRST_ARM_Y;
  row.x = 2;
  row.rotation = (-5.5 * Math.PI) / 180;
  row.label = 'quarter-arm';
  const w = signArmWidth(PIXI, arm.label);
  const board = new PIXI.Sprite(textureFromUrl(SIGN_ARM_ART));
  board.anchor.set(0, 0.5);
  board.width = w;
  board.height = 30;
  const label = signLabel(PIXI, arm.label);
  label.x = w / 2;
  label.y = -1;
  row.addChild(board, label);
  holder.addChild(row);
  addSignBoard(PIXI, box, row, { width: w, left: false, key, arm: board, label, verbId, tip: QUARTER_TEXT.armVerb(arm.label) });
  return { ...arm, held: { street: arm.tsid, lot: arm.lot }, key };
}

/** Solo: the arm drawn on your own home street for your Quarter lot (the slice; never your apartment, #854), { scene, key, box, target }. */
let soloArm = null;
let deedSyncAt = 0;
let deedOfferAt = 0;
let deedOfferOpen = false;

function maybeOfferAbodeDeed(engine, qs, heldList, now) {
  if (deedOfferOpen && !engine.questDialogueOpen?.()) deedOfferOpen = false;
  if (deedOfferOpen || typeof engine.offerQuestDialogue !== 'function') return;
  if (engine.param?.('questoffer') === 'off') return;
  if (engine.homeContext?.()?.owned !== true || !engine.homeContext?.()?.inHome) return;
  if (engine.questOffersHeld?.() || engine.questDialogueOpen?.() || engine.query?.('homeEditMode')) return;
  if (deedOfferAt && now < deedOfferAt) return;
  const level = Math.max(0, Number(engine.pc?.level) || 0);
  const def = abodeDeedOfferFor(qs, { level, heldCount: heldList.length });
  if (!def) return;
  deedOfferOpen = true;
  let answered = false;
  const finish = (accepted) => {
    if (answered) return;
    answered = true;
    deedOfferOpen = false;
    if (accepted) {
      const res = acceptOffer(qs, def.classTsid, { inv: engine.inv, now: Date.now(), streetTsid: engine.streetTsid, pc: engine.pc });
      if (res.ok) {
        engine.pushActivity?.(`New quest: ${def.title}`);
        engine.updateHud?.();
        engine.save?.();
      }
    } else {
      // #2040 (Austin Option A): persist "Maybe later" in qs.offers.declined so Magic Rock
      // does not re-nag every 10 minutes or on reload (still reachable from the Quest Log).
      declineOffer(qs, def.classTsid, Date.now());
      engine.updateHud?.();
      engine.save?.();
    }
  };
  engine.offerQuestDialogue({
    title: def.title,
    kicker: 'Magic Rock',
    beats: parseQuestConversation(def.offer),
    acceptLabel: def.acceptLabel,
    declineLabel: 'Maybe later',
    onAccept: () => finish(true),
    onDecline: () => finish(false),
  });
}

function syncAbodeDeedQuests(engine, now = Date.now()) {
  const qs = engine?.questState;
  if (!qs) return;
  const t = Number(now) || Date.now();
  if (t - deedSyncAt < 1000) return;
  deedSyncAt = t;
  // #1698 (R6): when loading straight into Your House, onStreetEnter runs before realtimeClient attaches,
  // so askHeld silently skipped. Pull online holdings here once realtimeClient is ready.
  if (multiplayer(engine) && (!heldAt || (!holdings.length && (qs.active?.[REAL_ESTATE_DEED_1] || qs.active?.[REAL_ESTATE_DEED_2])))) {
    askHeld(engine);
  }
  const heldList = holdingsList(engine);
  const slotInfo = currentSlots(engine);
  const level = Math.max(0, Number(engine.pc?.level) || 0);
  const visited = (engine.visitedStreets?.() || []).length;
  if (qs.active?.[REAL_ESTATE_DEED_1]) {
    const p = qs.active[REAL_ESTATE_DEED_1].progress || {};
    const dLvl = Math.min(25, level) - (Number(p[ABODE_DEED_EVENTS.level25]) || 0);
    if (dLvl > 0) engine.achievement?.(ABODE_DEED_EVENTS.level25, dLvl);
    const dHomes = Math.min(2, slotInfo.totalHeld) - (Number(p[ABODE_DEED_EVENTS.twoAbodes]) || 0);
    if (dHomes > 0) engine.achievement?.(ABODE_DEED_EVENTS.twoAbodes, dHomes);
    const dStreets = Math.min(50, visited) - (Number(p[ABODE_DEED_EVENTS.streets50]) || 0);
    if (dStreets > 0) engine.achievement?.(ABODE_DEED_EVENTS.streets50, dStreets);
  }
  if (qs.active?.[REAL_ESTATE_DEED_2]) {
    const p = qs.active[REAL_ESTATE_DEED_2].progress || {};
    const kinds = Object.values(slotInfo.counts || {}).filter((c) => c > 0).length;
    const tower = towerApi.state?.() || {};
    const multiTower = tower.built === true && (Number(tower.floors) || 0) >= 2 ? 1 : 0;
    const dLvl = Math.min(35, level) - (Number(p[ABODE_DEED_EVENTS.level35]) || 0);
    if (dLvl > 0) engine.achievement?.(ABODE_DEED_EVENTS.level35, dLvl);
    const dAll3 = Math.min(3, kinds) - (Number(p[ABODE_DEED_EVENTS.allThreeAbodes]) || 0);
    if (dAll3 > 0) engine.achievement?.(ABODE_DEED_EVENTS.allThreeAbodes, dAll3);
    if (multiTower && !(Number(p[ABODE_DEED_EVENTS.towerMultiFloor]) || 0)) engine.achievement?.(ABODE_DEED_EVENTS.towerMultiFloor, 1);
    const dStreets = Math.min(150, visited) - (Number(p[ABODE_DEED_EVENTS.streets150]) || 0);
    if (dStreets > 0) engine.achievement?.(ABODE_DEED_EVENTS.streets150, dStreets);
  }
  maybeOfferAbodeDeed(engine, qs, heldList, t);
}

function dropSoloArm(engine) {
  if (soloArm?.target) engine.unregister?.(soloArm.target);
  if (soloArm?.box && !soloArm.box.destroyed) soloArm.box.destroy({ children: true });
  soloArm = null;
}

/** Solo: on your home street, your lot's arm beside Back to Ur (online, home-street-mp-feature's). */
function tickSoloArm(engine) {
  if (multiplayer(engine) || !engine.PIXI || !engine.entityLayer) return;
  const home = engine.homeContext?.() || {};
  const st = home.inHome && home.room === 'street' ? homesFeature._state?.() : null;
  const scene = st?.scene?.room === 'street' ? st.scene : null;
  // The Quarter lot only, as the site's HomeStreet arm (Quarter::held): an apartment is never on
  // a Quarter lot sign (Austin 2026-12-01, #854).
  const h = slice.lot;
  const block = h.lot ? blockOf(h.street) : null;
  const want = scene && block ? `${block.tsid}:${h.lot}` : '';
  if (soloArm && soloArm.scene === scene && soloArm.key === want && (!soloArm.box || soloArm.box.parent)) return;
  dropSoloArm(engine);
  soloArm = { scene, key: want, box: null, target: null };
  if (!want) return;
  const { PIXI } = engine;
  const box = new PIXI.Container();
  box.x = Math.round(signpostX(homeStreetLayout(st.cult)));
  box.y = STREET_GROUND_Y + 2;
  // Over homes-feature's post (zIndex 20), as the friends' arms are online.
  box.zIndex = 21;
  const holder = new PIXI.Container();
  holder.scale.set(0.8);
  box.addChild(holder);
  // Back to Ur is 1; solo has no friends' arms, so the lot is 2.
  const arm = addQuarterArm(PIXI, box, holder, { street: block.tsid, lot: h.lot }, { key: 2, verbId: 'quarter_arm_go' });
  if (!arm) return;
  // Only its arm takes a click (a scene board): no box of its own over Back to Ur's post.
  box._worldHitW = 1;
  box._worldHitH = 1;
  engine.entityLayer.addChild(box);
  soloArm.box = box;
  soloArm.target = engine.register({
    classId: 'quarter_home_arm',
    featureId: QUARTER_FEATURE_ID,
    label: arm.label,
    subtitle: QUARTER_TEXT.armVerb(arm.label),
    sprite: box,
    quarterArm: arm.held,
  });
  engine.setData?.('quarterArm', arm.label);
}

/**
 * A claimed model home's door. Yours: in, your name on its sign or not, who may come in (its own setting), and its sale,
 * last, red and set apart (#1123). Someone else's: the house door's verbs, by a key to that very home.
 */
function modelDoorVerbs(engine, row, lot, T, target) {
  const tsid = engine.street?.tsid;
  const label = lotName(lot, tsid);
  if (row.owner.id === myId(engine)) {
    const paid = myPaid(engine, lot);
    return [
      { id: 'quarter_model_enter', label: isSnowStreet(tsid) ? T.enterVerb : MODEL_DOOR_TEXT.enterVerb, tooltip: MODEL_DOOR_TEXT.enterTip(label), enabled: true, primary: true, durationMs: 0 },
      ...(isSnowStreet(tsid) ? [{ id: 'quarter_snow_house', label: T.houseVerb, tooltip: T.houseTip, enabled: !pending, durationMs: 0 }] : []),
      ...(!multiplayer(engine) || modelSignOk ? lookVerbs(row, { enabled: !pending }).filter((v) => v.id === 'quarter_sign') : []),
      ...[doorAccessVerb(engine, placeName('model', roomAt(engine, tsid, lot)), target)].filter(Boolean),
      { id: 'quarter_release', label: paid > 0 ? T.sellVerb : T.giveUpVerb, tooltip: T.sellTip(paid), enabled: !pending, danger: true, durationMs: 0 },
    ];
  }
  const door = cleanRoomNo(row.room) ? engine.query?.('modelHomeDoorVerbs', row.owner.id, shownOwner(engine, row), engine, row.room) : null;
  if (!Array.isArray(door) || !door.length) return [{ id: 'quarter_model_knock', label: 'Knock on the door', tooltip: QUARTER_TEXT.off, enabled: false, reason: QUARTER_TEXT.off, durationMs: 0 }];
  return door.map((v) => ({ ...v, id: v.id === 'enter' ? 'quarter_model_in' : 'quarter_model_knock', primary: true, durationMs: 0 }));
}

/* ------------------------------------------------------------------ */
/* Feature                                                             */
/* ------------------------------------------------------------------ */

export const quarterFeature = {
  id: QUARTER_FEATURE_ID,

  /**
   * The lift's menu (game.js openSignpostArmsMenu): an apartment floor's row says how many of its
   * doors are for sale (ours; Glitch's lift listed the floors only, LocationSelectorDialog.as).
   */
  /**
   * Austin 2026-12-09: no teleport, follow or signpost onto a closed Quarter's block (js/home-quarter-road.js), as
   * Glitch refused every way onto a street still being built (players/inc_teleportation.js 219-223). A trip home,
   * and a block you hold a lot or an apartment on, are never refused.
   */
  travelGate(tsid, engine, meta = {}) {
    if (!isQuarterTsid(tsid)) return null;
    return closedQuarterGate(tsid, worldLocked(engine), { via: meta?.via, own: (t) => ownBlock(engine, t) });
  },

  /** The Map's line for a closed Quarter's block: its parent street's own words (street-jobs-feature), or the Quarter's. */
  streetUnderConstruction(tsid, engine) {
    if (!isQuarterTsid(tsid)) return null;
    return closedQuarterLine(tsid, worldLocked(engine), (parent) => engine?.query?.('streetUnderConstruction', parent, engine));
  },

  liftArmNote(tsid, engine) {
    const note = liftFloorNote(freeOnFloor(engine, tsid), { soon: isSoonFloor(tsid) && apartmentQuarterAt(tsid) != null });
    return note || null;
  },

  /** The Home window's and the Map's apartment button ({ label, tip }), or null (apartment-shortcut). */
  apartmentShortcut(engine) {
    return apartmentShortcut(engine);
  },

  /** That button: to your apartment's floor, at its door, as Teleport home goes (null: no apartment). */
  apartmentShortcutGo(engine) {
    return apartmentShortcutGo(engine);
  },

  /** #1691: preserve saved Ur origin when going Home or hopping places from a shortcut-visited apartment. */
  placeReturnTo(engine) {
    const tsid = engine?.streetTsid || engine?.street?.tsid || '';
    if (!abodeReturnStillValid(shortcutReturn, tsid, { interiorTsid: HOME_APARTMENT_TSID, sameBlock: sameShortcutPlace })) return null;
    return { tsid: shortcutReturn.tsid, label: shortcutReturn.label, hubName: shortcutReturn.hubName, x: shortcutReturn.x, y: shortcutReturn.y };
  },

  /** #1691: Map Shortcuts and Home panel Return to Ur from a shortcut-visited apartment (floor or inside). */
  abodeReturnWay(engine) {
    const tsid = engine?.streetTsid || engine?.street?.tsid || '';
    if (!abodeReturnStillValid(shortcutReturn, tsid, { interiorTsid: HOME_APARTMENT_TSID, sameBlock: sameShortcutPlace })) return null;
    const dst = { ...shortcutReturn };
    return {
      tsid: dst.tsid,
      label: dst.label || dst.tsid,
      hubName: dst.hubName || '',
      placeLabel: dst.placeLabel || 'Your apartment',
      go: async () => {
        const spot = Number.isFinite(dst.x) && Number.isFinite(dst.y) ? { spawnX: dst.x, spawnY: dst.y } : {};
        const ok = (await engine.enter?.(dst.tsid, { ...spot, bypassFeatureGates: true, teleport: true })) !== false;
        if (ok) shortcutReturn = null;
        return ok;
      },
    };
  },

  /** #1691: Imagination menu X -> B ("Back to world") returns to saved Ur street when arrived via shortcut. */
  homeVisitWayOut(engine) {
    const way = this.abodeReturnWay(engine);
    if (!way) return null;
    return { tsid: way.tsid, label: way.label, hubName: way.hubName, go: way.go };
  },

  /** home-street-mp-feature's quarter arm: go to the owner's lot ({ street, lot }). */
  quarterGo(heldRow, engine) {
    if (!homeArm(heldRow)) return null;
    goToLot(engine, heldRow);
    return true;
  },

  /**
   * #1024 (home-street-mp-feature): a friend's house door's "Go to <name>'s apartment": to their
   * apartment's floor, standing at its door (lotArrival, as your own apartment shortcut goes), a plain
   * street move with its loading card. Null for anything but an apartment (friendApartment).
   */
  friendApartmentGo(heldRow, engine) {
    if (!friendApartment(heldRow)) return null;
    goToLot(engine, heldRow);
    return true;
  },

  /** Austin 2026-12-04: the Customize window's card for your Quarter lot's house (quarterHouseCard). */
  quarterHouseCard(engine, target) {
    return quarterHouseCard(engine, target);
  },

  /** The Customize window: your lot's own house as your house style (true), or your Glitch style (false). */
  quarterHouseShown(show, engine, target) {
    return setLotHouseShown(engine, show, target);
  },

  /** I704 (features/garden-gnome-feature.js): this hallway's doors, the apartments you hold, a change to tell, a report. */
  hallGnomes(engine) {
    return hallGnomes(engine);
  },
  apartmentsHeld(engine) {
    return apartmentsHeld(engine);
  },
  hallGnomeChanged(engine) {
    tellHall(engine);
    return true;
  },
  hallGnomeReport(street, lot, why) {
    return online?.account?.quarter(street, { lot, why }) || null;
  },

  /** I502: all abodes owned by the player across all kinds (ready for home-picker UI). */
  abodeHoldings(engine) {
    return getAbodeHoldings(engine);
  },

  /** I502: current abode slot summary including base 1+1+1 and unlocked bonus slots / deed tiers. */
  abodeSlots(engine) {
    return getAbodeSlots(engine);
  },

  /** I502: purchase a hard-earned extra abode slot deed (tier 1 or 2). */
  unlockAbodeSlot(tier, engine) {
    return unlockAbodeSlot(engine, tier);
  },

  /** W13: the Home window's rows for kinds held twice or more (js/ui/abode-slots.js abodeRows). */
  abodePlaces(engine) {
    return abodePlaces(engine);
  },

  /** I947 (features/places-signpost-feature.js): every place of yours but the house, one of a kind too, each with its picture. */
  placesMine(engine) {
    if (engine.homeContext?.()?.owned !== true) return [];
    if (multiplayer(engine)) askHeld(engine);
    return abodeRows(abodeHoldingsLabelled(engine), abodeHere(engine), { all: true })
      // The first Quarter lot is where the house itself stands.
      .filter((r) => r.kind !== 'lot' || r.room > 0)
      .map((r) => ({ ...r, name: engine.query?.('homeNameOf', r, engine) || '', ...placePicture({ ...r, treeStyle: holdingAt(engine, r.street, r.lot)?.treeStyle }) }));
  },

  /** I947: a friend's places as the site tells them ({ kind, room, street, lot, treeStyle }), with addresses and pictures. */
  placesTheirs(rows) {
    return rows.map((r) => ({ ...r, label: r.kind === 'treehouse' ? treehouseLotName(r.lot, r.street) : lotName(r.lot, r.street), ...placePicture(r) }));
  },

  /** I947: to the door of one of those, yours (its way back kept, as the Home window's Teleport) or a friend's. */
  placeDoorGo(row, engine) {
    if (row.mine) return abodeTrip(engine, row);
    if (row.kind === 'treehouse') return engine.query?.('treehouseGoTo', { street: row.street, lot: row.lot }, engine);
    return goToLot(engine, { street: row.street, lot: row.lot });
  },

  /** W13: a row's Teleport, to that abode's door. */
  abodePlaceGo(id, engine) {
    return abodePlaceGo(engine, id);
  },

  /** W13: a row's Sell, asked at that abode's door. */
  abodePlaceSell(id, engine) {
    return abodePlaceSell(engine, id);
  },

  /** W13: the Home window's slot fold (base 1+1+1 and the two deeds). */
  abodeSlotCards(engine) {
    return abodeSlotCards(engine);
  },

  /** R99 / #2071: the Finder's name for room `n` of `kind`: its address when you hold more than one (a model home or extra Quarter lot always), else ''; I893: your own name for it first. */
  abodeRoomName(kind, n, engine) {
    const mine = abodeHoldingsLabelled(engine).filter((h) => h.kind === kind);
    const at = mine.find((h) => (h.room || 0) === n);
    const own = at && engine.query?.('homeNameOf', at, engine);
    if (own) return `${own}, ${at.label}`;
    return mine.length > 1 || kind === 'model' || (kind === 'lot' && n > 0) ? mine.find((h) => (h.room || 0) === n)?.label || '' : '';
  },

  /** R99 / #2071: to the door of the home room `n` of `kind` is behind; null with one of the kind (its own shortcut goes; a model home or extra Quarter lot has none). */
  abodeRoomGo(kind, n, engine) {
    const mine = holdingsOfKind(engine, kind);
    const h = (mine.length > 1 || kind === 'model' || (kind === 'lot' && n > 0)) && mine.find((x) => (x.room || 0) === n);
    return h ? abodeTrip(engine, { kind, street: h.street, lot: h.lot, room: h.room }) : null;
  },

  /**
   * The model homes you hold, each { street, lot, room, label, layout } (js/quarter.js modelLayoutOf: the address decides
   * the layout); null while the site has not said, which is not the same as none.
   */
  modelHomeHeld(engine) {
    if (multiplayer(engine)) askHeld(engine);
    if (multiplayer(engine) && !heldKnown) return null;
    return holdingsOfKind(engine, 'model').map((h) => ({ street: h.street, lot: h.lot, room: cleanRoomNo(h.room), label: lotName(h.lot, h.street), layout: modelLayoutOf(h.street) }));
  },

  /** I1390: out through the hatch of the Snow Castle at (street, lot), before the way out is taken. */
  snowRoofOut({ street = '', lot = 0 } = {}) {
    roofWanted = street && lot ? { street, lot, until: Date.now() + ROOF_WANTED_MS } : null;
    return true;
  },

  /** Which of the winter houses your home at (street, lot) is, by its word: its rooms go by it (js/snow-homes.js). '' for a home that is none; null while the site has not said. */
  modelHomeHouse(street, lot, engine) {
    if (!isSnowStreet(street)) return '';
    const h = holdingAt(engine, street, lot);
    return h ? snowHouseId(modelHouseOf(street, lot, h.treeStyle)) : null;
  },

  /** features/treehouse-feature.js: a treehouse was bought or sold; or a home whose answer it heard of late (soldMissed). */
  homeRoomsChanged() {
    roomsChanged();
    return true;
  },
  /** I1328: features/home-swap-feature.js: two homes changed hands at the site: what you hold and the block shown are asked for again. */
  homesSwapped(engine) {
    roomsChanged();
    heldAt = 0;
    heldRetryAt = 0;
    freshHeld(engine);
    if (onBlock(engine)) refresh(engine, { force: true });
    return true;
  },
  /** I1328: another player's home by its lot on the block you stand on, where they show whose it is: { street, lot }, else null. */
  homeOfAnother(lot, engine) {
    const row = ownersPending(engine) ? null : lots.get(lot);
    const block = blockOf(engine.street?.tsid);
    return row?.owner && !row.owner.hidden && row.owner.id !== myId(engine) && block ? { street: block.tsid, lot } : null;
  },
  homeSoldMissed(msg, currants, engine) {
    soldMissed(engine, msg, currants);
    return true;
  },
  homeBoughtMissed(msg, currants, fresh, engine) {
    boughtMissed(engine, msg, currants, fresh);
    return true;
  },

  /**
   * Online: every home with a room of its own that you hold, [{ kind, room, street, lot }], for homes-feature to pack any
   * other room that still has things in it. Null while that is not known: the site has not said since the last home was
   * bought or sold, it gave no list, or a claim or give-up is on its way.
   */
  homeRoomsHeld(engine) {
    if (!multiplayer(engine)) return null;
    if (!roomsKnown && !pending && Date.now() >= roomsAskAt) freshHeld(engine);
    if (!roomsKnown || pending) return null;
    return holdings.filter((h) => ROOM_KINDS.includes(h.kind)).map((h) => ({ kind: h.kind, room: cleanRoomNo(h.room), street: h.street, lot: h.lot }));
  },

  /** W13: the fold's Buy deed, asked first. */
  abodeDeedBuy(tier, engine) {
    return abodeDeedBuy(engine, tier);
  },

  /** Solo only: online the lot is the site's (restore leaves the slice empty there). */
  save() {
    const out = quarterSliceSave(slice);
    // #854: a hidden apartment plaque, kept with the apartment.
    if (out?.apartment && !soloAptLook.showName) out.apartment = { ...out.apartment, showName: false };
    if (out?.model && !soloModelLook.showName) out.model = { ...out.model, showName: false };
    // Your lot's own house as your house style, kept with the lot (sold, it goes).
    let res = out && slice.lot.lot ? { ...out, ...lookSlice(soloLook), ...(soloHomeHouse ? { homeHouse: true } : {}) } : out;
    if (soloExtra.length || soloBonusUnlocked > 0) {
      res = { ...(res || {}), ...(soloExtra.length ? { extra: soloExtra.map((e) => ({ street: e.street, lot: e.lot, kind: e.kind, ...(e.paid > 0 ? { paid: e.paid } : {}), ...(e.room ? { room: e.room } : {}), ...(e.showName === false ? { showName: false } : {}), ...(e.treeStyle ? { treeStyle: e.treeStyle } : {}) })) } : {}), ...(soloBonusUnlocked > 0 ? { bonusUnlocked: soloBonusUnlocked } : {}) };
    }
    return res;
  },

  restore(saved, engine) {
    slice = multiplayer(engine) ? normalizeQuarterSlice(null) : normalizeQuarterSlice(saved);
    soloExtra = multiplayer(engine) || !Array.isArray(saved?.extra) ? [] : roomsGiven(normalizeHoldings(saved.extra), slice.apartment, slice.lot);
    soloBonusUnlocked = multiplayer(engine) ? 0 : Math.max(0, Math.floor(Number(saved?.bonusUnlocked) || 0));
    soloLook = normalizeLotLook(multiplayer(engine) || !slice.lot.lot ? null : saved);
    soloAptLook = normalizeLotLook(multiplayer(engine) || !slice.apartment.lot ? null : { showName: saved?.apartment?.showName });
    soloModelLook = normalizeLotLook(multiplayer(engine) || !slice.model?.lot ? null : { showName: saved?.model?.showName });
    // A save from before the pick has none: its house style is its Glitch one, on the lot too (a v0.93.0
    // `look` is read by nothing: a lot made plain shows its owner's style now, Austin 2026-12-05).
    soloHomeHouse = !multiplayer(engine) && Boolean(slice.lot.lot) && saved?.homeHouse === true;
    holdQaApartment(engine);
    if (!multiplayer(engine)) syncLotHouse(engine);
  },

  init(engine) {
    holdQaApartment(engine);
  },

  onStreetEnter(street, engine) {
    if (shortcutReturn && !abodeReturnStillValid(shortcutReturn, street?.tsid, { interiorTsid: HOME_APARTMENT_TSID, sameBlock: sameShortcutPlace })) {
      shortcutReturn = null;
    }
    generation += 1;
    clearViews(engine);
    pending = '';
    // An apartment tower's lobby or floor: the lift's notes ask the site for every floor, and the
    // apartment interior backdrop preloads in the background so entering on a slow link is instant.
    if (apartmentQuarterAt(street?.tsid)) {
      if (multiplayer(engine)) {
        ensureOnline(engine);
        refreshTowerFloors(engine);
      }
      if (!isBogApartmentStreet(street?.tsid) && typeof globalThis.PIXI !== 'undefined') {
        for (const name of [APARTMENT.art, APARTMENT.door.sprite]) {
          if (name) textureFromUrl(`assets/decos/groddle/${name}.png`);
        }
        // The ceiling fixture is an Apt Suite piece (homes-feature draws it from aptPieceUrl); the old
        // decos/groddle copy is gone, so asking there failed on every tower visit (live report errors 12-18).
        textureFromUrl(aptPieceUrl(APARTMENT.lightFixture.piece, wantsHiresDecos(engine?.resolution || 1)));
      }
    }
    // QA (solo): &homesteaderdemo=1 plays a returning lot holder's first visit after Homesteader came
    // back: a lot (1105 Marylpole Mount Quarter) held from before, then the badge and the furnishings.
    if (!multiplayer(engine) && !homesteaderDemoDone && engine.param?.('homesteaderdemo') && engine.homeContext?.()?.owned === true) {
      homesteaderDemoDone = true;
      if (!slice.lot.lot) slice = { ...slice, lot: { street: QUARTERS[0].blocks[0].tsid, lot: blockLots(QUARTERS[0].blocks[0])[0], paid: 0 } };
    }
    // QA (solo) #1008: &roofhouse=<block>:<lot> (js/qa-roofs.js ?qa=roofs) holds that lot from before and
    // makes its own house your house style, so the home street shows its flat roof.
    const roofQA = String(engine.param?.('roofhouse') || '').split(':');
    if (!multiplayer(engine) && !roofHouseDone && roofQA.length === 2 && engine.homeContext?.()?.owned === true) {
      roofHouseDone = true;
      const block = blockOf(roofQA[0]);
      const lot = Number(roofQA[1]);
      if (block && isQuarterLot(lot, blockLots(block)) && lotHouseOf(block.tsid, lot)) {
        if (!slice.lot.lot) slice = { ...slice, lot: { street: block.tsid, lot, paid: 0 } };
        soloHomeHouse = true;
        syncLotHouse(engine);
      }
    }
    // Online at home: what you hold (and whether your house style is your lot's house) from the site, for the house your street shows.
    if (multiplayer(engine) && engine.homeContext?.()?.inHome) askHeld(engine);
    // Solo: a lot claimed before Homesteader came back.
    const had = QUARTER_KINDS.map((k) => slice[k]).find((h) => h?.lot && h.street);
    if (!multiplayer(engine) && had) settleHomestead(engine, had.street);
    boardWords(engine, street);
    soonSign(engine, street);
    if (!street?.quarter || !isQuarterTsid(street.tsid)) return;
    // QA (solo): &quartercurrants=<n> sets the purse, once a page.
    const purseQA = engine.param?.('quartercurrants');
    if (!multiplayer(engine) && purseQA != null && !quarterPurseSet && engine.pc && Number.isFinite(Number(purseQA))) {
      quarterPurseSet = true;
      engine.pc.currants = Math.max(0, Math.floor(Number(purseQA)));
      engine.updateHud?.();
    }
    // QA (solo): &quarterbonus=<n> grants extra abode slots for solo testing.
    const bonusQA = Number(engine.param?.('quarterbonus'));
    if (!multiplayer(engine) && Number.isInteger(bonusQA) && bonusQA > soloBonusUnlocked) {
      soloBonusUnlocked = Math.min(3, bonusQA);
    }
    // QA: &quarterlot=<lot> claims that lot (solo) before the block is drawn.
    const want = Number(engine.param?.('quarterlot'));
    if (!multiplayer(engine) && isQuarterLot(want, blockLotNumbers(street)) && !slice[homeKind(street.tsid)]?.lot) slice = { ...slice, [homeKind(street.tsid)]: { street: blockOf(street.tsid).tsid, lot: want, paid: 0, ...(isModelStreet(street.tsid) ? { room: freeRoomNo([], 'model') } : {}) } };
    if (multiplayer(engine)) {
      // What the last visit to this block knew until the site answers; another block's owners say
      // nothing here, so its lots wait for the site with no For Sale sign (#1031, ownersPending).
      if (lotsFor !== street.tsid) lots = new Map();
      retries = 0;
      ensureOnline(engine);
      draw(engine);
      refresh(engine, { force: true });
    } else {
      lots = soloLots(engine);
      draw(engine);
    }
    if (!qaExposed) {
      qaExposed = true;
      exposeQA('groddleQuarter', {
        claim: (lot) => claim(engine, Number(lot)),
        release: (lot) => release(engine, Number(lot) || 0),
        // #1123: the sale's question (askSell), as the door's Sell row asks it.
        sell: (lot) => askSell(engine, Number(lot) || 0),
        // Moving house: the free lot's question, for your home at (fromStreet, fromLot), your only one by default.
        move: (lot, fromStreet, fromLot) => { const m = movesTo(engine, Number(lot)).find((x) => !fromLot || (x.from.lot === Number(fromLot) && x.from.street === fromStreet)); return m ? askMove(engine, Number(lot), m.from.street, m.from.lot) : null; },
        refresh: () => refresh(engine, { force: true }),
        unlock: (tier) => unlockAbodeSlot(engine, Number(tier)),
        // #807: the owner's sign; the house is their house style (Customize your house).
        house: (show) => setLotHouseShown(engine, show !== false),
        name: (name, lot) => setLotLook(engine, { name }, Number(lot) || 0),
        sign: (showName, lot) => setLotLook(engine, { showName: showName !== false }, Number(lot) || 0),
        get holdings() { return getAbodeHoldings(engine); },
        get slots() { return getAbodeSlots(engine); },
        get state() {
          return { slice: sliceNow(), holdings: getAbodeHoldings(engine), slots: getAbodeSlots(engine), lots: lotsKey(lots), last, looks: [...lots].map(([lot, r]) => ({ lot, owner: r.owner.name, ...normalizeLotLook(r), homeHouse: r.homeHouse === true, sign: lotSignLines(r) })) };
        },
      });
    }
  },

  onStreetClear(engine) {
    generation += 1;
    retryIn = 0;
    clearViews(engine);
    if (soloArm) {
      dropSoloArm(engine);
      engine.setData?.('quarterArm', '');
    }
  },

  onTick(dtMs, now, engine) {
    tickSoloArm(engine);
    syncAbodeDeedQuests(engine, now);
    // #1031: a failed answer asked again after its wait.
    if (retryIn > 0) {
      retryIn -= Math.max(0, Number(dtMs) || 0);
      if (retryIn <= 0) {
        retryIn = 0;
        refresh(engine, { force: true });
      }
    }
  },

  onEvent(counter, amount, engine) {
    if (!engine?.questState?.active?.[REAL_ESTATE_DEED_1]) return;
    const c = String(counter || '');
    if (c.startsWith('upgraded:') || /^making_recipe:(?:bag_)?furniture_/.test(c)) {
      engine.achievement?.(ABODE_DEED_EVENTS.furnitureUpgraded, Math.max(1, Number(amount) || 1));
    }
  },

  verbsFor(target, engine) {
    if (target?.quarterHatch) return [snowHatchVerb('quarter_hatch_in', true)];
    if (target?.quarterArm) {
      const arm = homeArm(target.quarterArm);
      return arm ? [{ id: 'quarter_arm_go', label: QUARTER_TEXT.armVerb(arm.label), tooltip: QUARTER_TEXT.armVerb(arm.label), enabled: true, durationMs: 0 }] : [];
    }
    const lot = target?.quarterLot;
    if (!lot) return [];
    // A floor kept for something new (Austin 2026-12-12): one greyed Coming soon for a door nobody holds, no Buy.
    if (streetIsSoon(engine.street) && !lots.get(lot)) {
      const words = refusalText('soon', engine.street?.tsid);
      return [{ id: 'quarter_soon', label: SOON_TEXT.verb, tooltip: words, enabled: false, reason: words, durationMs: 0 }];
    }
    // #1031: nothing to buy or sell until the site says who owns the block's lots.
    if (ownersPending(engine)) return [{ id: 'quarter_checking', label: 'Checking who owns it', tooltip: CHECKING_TEXT, enabled: false, reason: CHECKING_TEXT, durationMs: 0 }];
    const row = lots.get(lot);
    const T = quarterTextFor(engine.street?.tsid);
    if (!row) {
      const why = claimWhy(engine, lot);
      const price = lotPrice(engine.street, lot);
      return [{ id: 'quarter_claim', label: T.claimVerb, tooltip: T.claimTip(price), enabled: !why && !pending, reason: why ? refusal(why, engine.street?.tsid, { price, engine }) : '', durationMs: 0 }, ...moveVerbs(engine, lot), ...(why === 'closed' ? [] : [engine.query?.('lookInsideVerb', engine.street?.tsid, lot)].filter(Boolean))];
    }
    const apartment = isApartmentStreet(engine.street?.tsid);
    if (apartment && row.owner.id === myId(engine)) {
      // Your apartment's door opens your apartment (js/apartment.js), not your home street.
      // Going home stays on Home and the usual ways (Austin 2026-11-30: a home trip on this door confused).
      return [
        { id: 'quarter_apt_enter', label: APARTMENT_ROOM_TEXT.enterVerb, tooltip: APARTMENT_ROOM_TEXT.enterTip(lotName(lot, engine.street?.tsid)), enabled: true, primary: true, durationMs: 0 },
        // #854: the name plaque on the door, shown or hidden (online once the site keeps it per apartment).
        ...(!multiplayer(engine) || aptSignOk ? [apartmentPlateVerb(row, { enabled: !pending })] : []),
        // Ours (js/door-access.js): who may come into this apartment; each has its own setting.
        ...[doorAccessVerb(engine, placeName('apartment', roomAt(engine, engine.street?.tsid, lot)), target)].filter(Boolean),
        // Sell (a paid apartment) or Give up (a free one), behind askSell's confirmation, as a lot's.
        // #1123: last, red and set apart (danger), never next to Enter.
        { id: 'quarter_release', label: myPaid(engine, lot) > 0 ? T.sellVerb : T.giveUpVerb, tooltip: T.sellTip(myPaid(engine, lot)), enabled: !pending, danger: true, durationMs: 0 },
      ];
    }
    if (apartment) {
      // Someone else's apartment: the house door's verbs (Go inside with a key, else Knock on the door).
      const door = engine.query?.('apartmentDoorVerbs', row.owner.id, shownOwner(engine, row), engine, row.room);
      if (!Array.isArray(door) || !door.length) return [{ id: 'quarter_apt_knock', label: 'Knock on the door', tooltip: QUARTER_TEXT.off, enabled: false, reason: QUARTER_TEXT.off, durationMs: 0 }];
      return door.map((v) => ({ ...v, id: v.id === 'enter' ? 'quarter_apt_in' : 'quarter_apt_knock', primary: true, durationMs: 0 }));
    }
    if (isModelStreet(engine.street?.tsid)) return modelDoorVerbs(engine, row, lot, T, target);
    if (row.owner.id === myId(engine)) {
      const paid = myPaid(engine, lot);
      const room = roomAt(engine, engine.street?.tsid, lot);
      return [
        { id: 'quarter_visit', label: room > 0 ? 'Enter your house' : T.homeVerb, tooltip: room > 0 ? `Into ${lotName(lot, engine.street?.tsid)}` : T.homeVerb, enabled: true, primary: room > 0, durationMs: 0 },
        // #1046 / #2071: Customize your house from the lot (room 0 customizes starter house; room > 0 customizes that Quarter lot alone).
        { id: 'quarter_house', label: T.houseVerb, tooltip: T.houseTip, enabled: true, durationMs: 0 },
        // #2071: extra Quarter lots have their own per-lot door lock/open/knock setting.
        ...(room > 0 ? [doorAccessVerb(engine, placeName('lot', room), target)].filter(Boolean) : []),
        // #807: the lot's name sign (a Quarter lot; an apartment draws no house or sign).
        ...lookVerbs(row, { enabled: !pending }),
        // #1123: last, red and set apart (danger).
        { id: 'quarter_release', label: paid > 0 ? T.sellVerb : T.giveUpVerb, tooltip: T.sellTip(paid), enabled: !pending, danger: true, durationMs: 0 },
      ];
    }
    // #2071: someone else's extra Quarter lot (room > 0): Go inside with its key, else Knock on the door.
    if (cleanRoomNo(row.room) > 0) {
      const door = engine.query?.('lotHomeDoorVerbs', row.owner.id, shownOwner(engine, row), engine, row.room);
      if (!Array.isArray(door) || !door.length) return [{ id: 'quarter_lot_knock', label: 'Knock on the door', tooltip: QUARTER_TEXT.off, enabled: false, reason: QUARTER_TEXT.off, durationMs: 0 }];
      return door.map((v) => ({ ...v, id: v.id === 'enter' ? 'quarter_lot_in' : 'quarter_lot_knock', primary: true, durationMs: 0 }));
    }
    // The player menu's verb for another player (InteractionMenuController.as 622-628).
    const name = shownOwner(engine, row);
    return [{ id: 'quarter_visit', label: 'Visit Home Street', tooltip: name ? `Visit ${name}'s home street` : 'Visit the home street behind this lot', enabled: true, durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target?.quarterHatch && verbId === 'quarter_hatch_in') return enterModelDoor(engine, lots.get(target.quarterHatch), target.quarterHatch, { hatch: true });
    if (verbId === 'quarter_arm_go' && target?.quarterArm) {
      goToLot(engine, target.quarterArm);
      return true;
    }
    const lot = target?.quarterLot;
    if (!lot) return false;
    if (verbId === 'look_inside') return engine.query?.('lookInside', engine.street?.tsid, lot, engine) || true;
    if (verbId === 'quarter_claim') return askBuy(engine, lot) || true;
    if (verbId === 'quarter_release') return askSell(engine, lot) || true;
    if (verbId.startsWith('quarter_move:')) {
      const [, fromStreet, fromLot] = verbId.split(':');
      return askMove(engine, lot, fromStreet, Number(fromLot)) || true;
    }
    if (verbId === 'quarter_visit' || verbId === 'quarter_lot_in' || verbId === 'quarter_lot_knock') return visit(engine, lots.get(lot), lot);
    if (verbId === 'quarter_apt_enter' || verbId === 'quarter_apt_in' || verbId === 'quarter_apt_knock') return enterApartmentDoor(engine, lots.get(lot), lot);
    if (verbId === 'quarter_model_enter' || verbId === 'quarter_model_in' || verbId === 'quarter_model_knock') return enterModelDoor(engine, lots.get(lot), lot);
    const row = lots.get(lot);
    if (row && row.owner.id === myId(engine)) {
      const look = normalizeLotLook(row);
      if (verbId === 'quarter_sign') return setLotLook(engine, { showName: !look.showName }, lot) || true;
      if (verbId === 'quarter_snow_house' && isSnowStreet(engine.street?.tsid)) return openSnowHouses(engine, lot) || true;
      if (verbId === 'quarter_name' && kindHere(engine) === 'lot') return askLotName(engine, row, lot) || true;
      if (verbId === 'quarter_house' && kindHere(engine) === 'lot') {
        const room = roomAt(engine, engine.street?.tsid, lot);
        const street = blockOf(engine.street?.tsid)?.tsid || engine.street?.tsid;
        return openHouseCustomize(engine, { away: { ...(room > 0 ? { lotRoom: room, street, lot } : {}), onChange: () => redrawOwnLot(engine, room > 0 ? { lot, room } : null) } }) || true;
      }
    }
    return false;
  },
};

/** The solo slice, copied; a model home only while one is held. */
const sliceNow = () => ({ lot: { ...slice.lot }, apartment: { ...slice.apartment }, ...(slice.model ? { model: { ...slice.model } } : {}) });

/** For tests: the module's state. */
export function _quarterState() {
  return { slice: sliceNow(), lots, held: { lot: { ...held.lot }, apartment: { ...held.apartment }, ...(held.model ? { model: { ...held.model } } : {}) }, holdings: holdings.map((h) => ({ ...h })), slots: { ...slots }, views: views.length, pending, last };
}

/** For tests: the site has answered for this block street (#1031 ownersPending). */
export function _quarterAnswered(tsid) {
  lotsFor = String(tsid || '');
}

export function _resetQuarter() {
  slice = normalizeQuarterSlice(null);
  soloLook = normalizeLotLook(null);
  soloAptLook = normalizeLotLook(null);
  soloModelLook = normalizeLotLook(null);
  soloHomeHouse = false;
  soloExtra = [];
  soloBonusUnlocked = 0;
  aptSignOk = false;
  modelSignOk = false;
  lots = new Map();
  views = [];
  floorFree.clear();
  online = null;
  fetching = null;
  fetchedAt = 0;
  lotsFor = '';
  retryIn = 0;
  retries = 0;
  pending = '';
  last = '';
  held = { lot: noHolding(), apartment: noHolding() };
  holdings = [];
  slots = abodeSlotSummary([], 0);
  heldKnown = false;
  clearTimeout(gnomeTold);
  gnomeTold = null;
  heldAt = 0;
  heldAsking = null;
  heldFails = 0;
  heldRetryAt = 0;
  roomsKnown = false;
  roomsAskAt = 0;
  shortcutReturn = null;
  pendingStreet = '';
  soloArm = null;
  deedSyncAt = 0;
  deedOfferAt = 0;
  deedOfferOpen = false;
}
