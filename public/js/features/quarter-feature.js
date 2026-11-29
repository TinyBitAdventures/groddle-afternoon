/**
 * The Quarter's house lots (register G1186; rules, sources and the remake's choices in
 * js/quarter.js). On a block street (`street.quarter`) each lot is drawn as:
 * - claimed: the lot's own meadow house deco without its For Sale sign (#775, as Glitch: a bought
 *   lot kept its house), its number over it and "Owned by <name>". Clicking it takes you to the
 *   owner's home street through the visit (G328: features/neighbours-mp-feature.js visitHome, the
 *   player menu's "Visit Home Street"); your own takes you home.
 * - for sale: the lot's meadow house deco with its For Sale sign (door-sign-art.js, the deco's
 *   `sign` clip, DoorView.as 228-232) and its number, and "Claim this lot" (free, one each).
 *
 * - an apartment (Austin 2026-11-29; an apartment floor, js/quarter.js apartment quarters): the
 *   floor's own door decos (tools/build-tower-floors.mjs: the door, its For Sale plaque over it and
 *   its number in the door's digits, behind the hall's props); claimed hides the plaque, and the
 *   door takes you, or a visitor, to the owner's home street as a lot's front does.
 *
 * Online the claims are everyone's: the realtime server (groddle-afternoon-server quarter.go)
 * checks a claim and asks the site (src/Quarter.php), which keeps it; every player on the block
 * hears `quarter_lots` and reads the owners from the site (GET groddle/v1/quarter/<tsid>).
 * Solo: your own lot (the feature's save slice) and For Sale houses, nobody else.
 *
 * One lot per player across every block of every quarter (pols_canBuy has_other): online the site's
 * answer names the lot you hold on any block (`mine`, with its street: Marylpole Mount Quarter and
 * Mien Evoke Quarter both have an 1105), solo the slice ({ street, lot }) does. The home street's quarter arm
 * (home-street-mp-feature) asks quarterGo to take you to a lot.
 *
 * QA: canvas data quarterLots ("1105:7,1115:9"), quarterMine (your lot), quarterLast (the last
 * line); window.groddleQuarter { claim(lot), release(), refresh(), state } on a local host.
 * Solo demo: ?autostart=1&questoffer=off&streetdemo=GQRMM1100BLOCK1 (or GQRME1100BLOCK1, Mien
 * Evoke Quarter; &quarterlot=1135 claims that lot for you first).
 */

import { anchorBottomCentre } from '../sprite-feet.js?v=532ee1e2';
import { doorSaleArt } from '../door-sign-art.js?v=579bfc10';
import { textureFromUrl, isLoaded, onLoaded } from '../textures.js?v=645f0344';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=6b49f88c';
import { createMinnAccount } from '../minn-account.js?v=22014c55';
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { HOUSE_STYLES, houseLines, houseLot } from '../home-house.js?v=bb25d579';
import { STREET_GROUND_Y, homesFeature, houseContainer } from './homes-feature.js?v=5892fc95';
import { SIGN_FIRST_ARM_Y, addSignBoard, signArmWidth, signLabel } from '../street-render.js?v=6b0c2b7b';
import { homeStreetLayout } from '../home-cultivation.js?v=5568b5eb';
import { signpostX } from '../home-street-fixtures.js?v=e0d3e493';
import { loadStreetData } from '../street-loader.js?v=b8ea30df';
import {
  QUARTER_TEXT,
  blockLots,
  blockOf,
  homeArm,
  isQuarterLot,
  apartmentQuarterAt,
  isApartmentStreet,
  liftFloorNote,
  isQuarterTsid,
  judgeClaim,
  lotName,
  lotOf,
  lotArrival,
  lotsKey,
  normalizeHeld,
  normalizeLots,
  normalizeQuarterSlice,
  quarterTextFor,
  refusalText,
} from '../quarter.js?v=04d2ab53';

export const QUARTER_FEATURE_ID = 'quarter';
const DECO_BASE = 'assets/decos/groddle/';
const HOUSE_Z = 2;
const PLATE_Z = 4;
const REFRESH_GAP_MS = 1500;

let slice = normalizeQuarterSlice(null);

/**
 * #775 + #790 (round 2): a claimed lot keeps its own house (Glitch's quarter.js create_pols_from_markers
 * 91-113 made each lot's house from its marker; buying it, inc_pols.js pols_buyHouse / pols_setOwner
 * 65-123, changed only its owner), and it stands the lines of that same house, never the owner's
 * home-street house. lotView draws the house lotHouse gives and takes its lines from the same value,
 * so what a player sees and what holds them can't differ. A chassis house brings its style's plats
 * (home-house.js houseLines: items/catalog_furniture.js furniture_chassis 3334-3523; the Frog, Creepy,
 * Firebog, Whimsy, Shipwreck and Bone houses have lines), holding players and, where the source says,
 * things let go over them, as on the home street. A door-deco house is no chassis and adds none.
 * Our reading (inventions: quarter-house-lines): the quarter templates are lost (js/quarter.js).
 */
export const QUARTER_HOUSE_LINE_PREFIX = 'quarter-house-';

/**
 * PURE: the house lot `spot` draws, its own: { sprite, house }. A lot laid with a chassis house
 * (`spot.house`: { chassis, config, facingRight }, a home-house.js style) draws that chassis; any
 * other lot draws its door deco (`spot.sprite`; house null). Every block today lays Tiny Speck's
 * meadow door decos (pol_ext_meadow), so no quarter lot has house lines yet.
 */
export function lotHouse(spot) {
  const h = spot?.house;
  const house = h && typeof h === 'object' && HOUSE_STYLES[h.chassis]
    ? { chassis: h.chassis, config: h.config && typeof h.config === 'object' ? h.config : {}, facingRight: h.facingRight === true }
    : null;
  return { sprite: spot?.sprite || '', house };
}

/** PURE: the lines of the house lot `spot` draws (lotHouse), from its foot ({ lot, x, y } in the street's screen space: x - bounds.l, y - bounds.t). */
export function lotHouseLines(spot, own = lotHouse(spot)) {
  if (!own.house) return [];
  return houseLines(own.house, spot.x, spot.y, { prefix: `${QUARTER_HOUSE_LINE_PREFIX}${spot.lot}-` });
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
let held = 0;
let heldStreet = '';
let views = [];
let generation = 0;
let last = '';
/** Online: { client, account, off: [unsubscribe] }. */
let online = null;
let fetching = null;
let fetchedAt = 0;
let pending = '';
/** The block a claim or give-up was sent from, for naming the lot in the answer. */
let pendingStreet = '';
let qaExposed = false;

const multiplayer = (engine) => engine?.mode === 'multiplayer' && typeof document !== 'undefined';

function myId(engine) {
  if (!multiplayer(engine)) return -1; // solo: your lot is the slice's
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  return Number(online?.client?.me?.id) || Math.floor(Number(boot.player?.id) || 0);
}

function publish(engine) {
  engine.setData?.('quarterLots', lotsKey(lots));
  engine.setData?.('quarterMine', String(lotOf(lots, myId(engine)) || 0));
  engine.setData?.('quarterLast', last);
}

function tell(engine, line, ms = 3600) {
  if (!line) return;
  last = line;
  engine.toast?.(line, ms);
  engine.pushActivity?.(line);
  publish(engine);
}

/** Solo: the table is your own lot, if it is on this block, with your own house. */
function soloLots(engine) {
  const out = new Map();
  if (slice.lot && blockOf(slice.street) && blockOf(slice.street) === blockOf(engine.street?.tsid)) {
    const home = engine.homeContext?.() || {};
    out.set(slice.lot, { owner: { id: -1, name: engine.pc?.name || 'You' }, house: home.house || null, style: home.style || 'meadow' });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

function clearViews(engine) {
  for (const v of views) {
    if (v.target) engine.unregister(v.target);
    for (const child of [v.art, v.plate]) {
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
export function lotArt(spot, row) {
  const sale = row ? null : doorSaleArt(spot?.sprite);
  return sale || `${DECO_BASE}${spot?.sprite}.png`;
}

function lotView(engine, at) {
  const { PIXI } = engine;
  // The lots are in world space; the entity layer is in screen space (x - bounds.l, y - bounds.t), as doors are.
  const B = engine.street?.bounds || { l: 0, t: 0 };
  const spot = { ...at, x: at.x - B.l, y: at.y - B.t };
  const row = lots.get(spot.lot) || null;
  // One value for the picture and the lines (#775, #790).
  const own = lotHouse(spot);
  let art;
  let top = spot.h;
  if (own.house) {
    art = houseContainer(PIXI, own.house);
    const b = houseLot(own.house.chassis, own.house.config, own.house.facingRight).bounds;
    top = Math.round(-b.t);
    art._worldHitW = Math.round(b.w);
    art._worldHitH = top;
  } else {
    const tex = textureFromUrl(lotArt(spot, row));
    art = new PIXI.Sprite(tex);
    anchorBottomCentre(art, 'deco');
    const fit = () => {
      if (art.destroyed) return;
      art.width = spot.w;
      art.height = spot.h;
    };
    fit();
    if (!isLoaded(tex.source)) onLoaded(tex.source, fit);
    art._worldHitW = spot.w;
    art._worldHitH = spot.h;
    art.roundPixels = true;
  }
  if (row) houseLinesNow.push(...lotHouseLines(spot, own));
  const plateX = spot.x;
  const plateY = spot.y - top - 4;
  art.x = spot.x;
  art.y = spot.y;
  art.zIndex = HOUSE_Z;
  engine.entityLayer.addChild(art);
  const plate = plateText(PIXI, spot.lot);
  plate.x = plateX;
  plate.y = plateY;
  engine.entityLayer.addChild(plate);
  const view = { spot: at, row, art, plate, target: null };
  view.target = engine.register({
    classId: 'quarter_lot',
    featureId: QUARTER_FEATURE_ID,
    label: lotName(spot.lot, engine.street?.tsid),
    subtitle: row ? QUARTER_TEXT.owned(row.owner.name) : QUARTER_TEXT.forSale,
    sprite: art,
    quarterLot: spot.lot,
  });
  views.push(view);
  return view;
}

/**
 * An apartment door (an apartment floor's `apt_door_<lot>` deco, with `apt_sale_<lot>` over it):
 * the For Sale plaque shows while nobody holds it (DoorView.as 228-232). The street's decos are
 * never touched otherwise (their layer is colour-baked, and a glow rim inside it broke the bake):
 * the target is an unseen copy of the door on the entity layer, over the deco, whose rim glows.
 */
function apartmentView(engine, at) {
  const { PIXI } = engine;
  const row = lots.get(at.lot) || null;
  const sale = engine.decoViews?.get?.(`apt_sale_${at.lot}`) || null;
  if (sale && !sale.destroyed) sale.visible = !row;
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
  const view = { spot: at, row, art: hit, plate: null, target: null };
  view.target = engine.register({
    classId: 'quarter_lot',
    featureId: QUARTER_FEATURE_ID,
    label: lotName(at.lot, engine.street?.tsid),
    subtitle: row ? T.owned(row.owner.name) : T.forSale,
    sprite: hit,
    quarterLot: at.lot,
  });
  views.push(view);
  return view;
}

/** QA: the apartment doors as drawn, "<lot>:sale|owned" (canvas data quarterDoors). */
function doorsKey(engine) {
  const deco = engine.decoViews;
  return (engine.street?.quarter?.lots || []).map((at) => `${at.lot}:${deco?.get?.(`apt_sale_${at.lot}`)?.visible === false ? 'owned' : 'sale'}`).join(',');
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
  for (const spot of street.quarter.lots || []) (apartment ? apartmentView : lotView)(engine, spot);
  setHouseLines(engine, houseLinesNow);
  houseLinesNow = [];
  if (apartment) engine.setData?.('quarterDoors', doorsKey(engine));
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* Online                                                              */
/* ------------------------------------------------------------------ */

function onBlock(engine) {
  return Boolean(engine.street?.quarter && isQuarterTsid(engine.street.tsid));
}

/** The owners and their houses from the site, then redrawn. */
async function refresh(engine, { force = false } = {}) {
  if (!online || !onBlock(engine)) return null;
  if (fetching) return fetching;
  if (!force && Date.now() - fetchedAt < REFRESH_GAP_MS) return null;
  const tsid = engine.street.tsid;
  const mine = generation;
  fetching = (async () => {
    try {
      const answer = await online.account.quarter(tsid);
      fetchedAt = Date.now();
      if (mine !== generation || engine.street?.tsid !== tsid) return null;
      lots = normalizeLots(answer?.lots, blockLotNumbers(engine.street));
      // The site says which lot you hold on any block (src/Quarter.php block `mine`): one across blocks.
      const mineRow = normalizeHeld(answer?.mine);
      held = mineRow?.lot || 0;
      heldStreet = mineRow?.street || '';
      draw(engine);
    } catch (err) {
      console.warn('[quarter]', err?.message || err);
    } finally {
      fetching = null;
    }
    return lots;
  })();
  return fetching;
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
    const next = normalizeLots(msg.lots);
    if (lotsKey(next) !== lotsKey(lots)) refresh(engine, { force: true });
  });
  const answered = (msg) => {
    const street = pendingStreet || engine.street?.tsid;
    pending = '';
    pendingStreet = '';
    if (msg?.status === 'settled') {
      const lot = Number(msg.lot) || 0;
      const name = lotName(lot, street);
      const T = quarterTextFor(street);
      tell(engine, msg.t === 'quarter_released' ? T.released(name) : T.claimed(name));
      refresh(engine, { force: true });
    } else {
      tell(engine, msg?.text || refusalText(msg?.why, street));
      if (msg?.why === 'taken' || msg?.why === 'have') refresh(engine, { force: true });
    }
  };
  listen('quarter_claimed', answered);
  listen('quarter_released', answered);
  return online;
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
    const had = floorFree.get(b.tsid);
    if (had && now - had.at < FLOOR_FREE_GAP_MS) continue;
    floorFree.set(b.tsid, { free: had?.free ?? null, at: now });
    online.account.quarter(b.tsid).then((answer) => {
      const taken = normalizeLots(answer?.lots, blockLots(b)).size;
      floorFree.set(b.tsid, { free: Math.max(0, blockLots(b).length - taken), at: Date.now() });
    }).catch(() => {});
  }
}

/** Apartments for sale on a floor, or null when not known (solo: all but your own). */
function freeOnFloor(engine, tsid) {
  const block = blockOf(tsid);
  if (!block || !apartmentQuarterAt(tsid)) return null;
  const all = blockLots(block).length;
  if (!multiplayer(engine)) return all - (blockOf(slice.street) === block && slice.lot ? 1 : 0);
  // The floor you stand on reads the table drawn now.
  if (blockOf(engine.street?.tsid) === block && fetchedAt) return all - lots.size;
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

function claimWhy(engine, lot) {
  const home = engine.homeContext?.() || {};
  // The lot you hold anywhere, with its street: 1105 on one quarter is not 1105 on another.
  const mine = multiplayer(engine) ? { street: heldStreet, lot: held } : { street: slice.street, lot: slice.lot };
  return judgeClaim({ lots, me: myId(engine), lot, mine, street: engine.street?.tsid, hasHome: home.owned === true, all: blockLotNumbers(engine.street) });
}

function claim(engine, lot) {
  const why = claimWhy(engine, lot);
  if (why) return tell(engine, refusalText(why, engine.street?.tsid));
  const street = engine.street?.tsid;
  if (!multiplayer(engine)) {
    slice = { street: blockOf(street).tsid, lot };
    lots = soloLots(engine);
    engine.save?.();
    draw(engine);
    return tell(engine, quarterTextFor(street).claimed(lotName(lot, street)));
  }
  if (!ensureOnline(engine)) return tell(engine, QUARTER_TEXT.off);
  if (pending) return tell(engine, QUARTER_TEXT.busy);
  if (online.client.send?.('quarter_claim', { lot }) === false) return tell(engine, QUARTER_TEXT.off);
  pending = 'claim';
  pendingStreet = street;
  return true;
}

function release(engine) {
  const lot = lotOf(lots, myId(engine));
  if (!lot) return tell(engine, quarterTextFor(engine.street?.tsid).none);
  const street = engine.street?.tsid;
  if (!multiplayer(engine)) {
    slice = { street: '', lot: 0 };
    lots = soloLots(engine);
    engine.save?.();
    draw(engine);
    return tell(engine, QUARTER_TEXT.released(lotName(lot, street)));
  }
  if (!ensureOnline(engine)) return tell(engine, QUARTER_TEXT.off);
  if (pending) return tell(engine, QUARTER_TEXT.busy);
  if (online.client.send?.('quarter_release', {}) === false) return tell(engine, QUARTER_TEXT.off);
  pending = 'release';
  pendingStreet = street;
  return true;
}

/**
 * The front's click: the owner's home street through the visit (G328), or your own home; the home
 * card names the lot or apartment it went through ("Entering 240 Gregarious Towers").
 */
function visit(engine, row, lot = 0) {
  if (!row) return false;
  const door = lot ? lotName(lot, engine.street?.tsid) : '';
  if (!multiplayer(engine) || row.owner.id === myId(engine)) {
    engine.homeTravel?.('teleport', { door });
    return true;
  }
  if (engine.query?.('visitHome', row.owner.id, row.owner.name, engine, { door }) == null) tell(engine, QUARTER_TEXT.off);
  return true;
}

/**
 * The home street's quarter arm (ours, home-street-mp-feature): to the block of `heldRow`
 * ({ street, lot }, the owner's lot), standing at that lot. From your own home or a visit, as a
 * signpost trip (engine.enter ends either, as Back to Ur's does). True once under way.
 */
async function goToLot(engine, heldRow) {
  const arm = homeArm(heldRow);
  if (!arm) return false;
  let street = null;
  try {
    street = await loadStreetData(arm.tsid);
  } catch (err) {
    console.warn('[quarter]', err?.message || err);
  }
  const at = lotArrival(street, arm.lot);
  if (!at) {
    tell(engine, QUARTER_TEXT.off);
    return false;
  }
  return engine.enter(at.tsid, { spawnX: at.spawnX, spawnY: at.spawnY });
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

/** Solo: the arm drawn on your own home street for your lot (the slice), { scene, key, box, target }. */
let soloArm = null;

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
  const block = slice.lot ? blockOf(slice.street) : null;
  const want = scene && block ? `${block.tsid}:${slice.lot}` : '';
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
  const arm = addQuarterArm(PIXI, box, holder, { street: block.tsid, lot: slice.lot }, { key: 2, verbId: 'quarter_arm_go' });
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

/* ------------------------------------------------------------------ */
/* Feature                                                             */
/* ------------------------------------------------------------------ */

export const quarterFeature = {
  id: QUARTER_FEATURE_ID,

  /**
   * The lift's menu (game.js openSignpostArmsMenu): an apartment floor's row says how many of its
   * doors are for sale (ours; Glitch's lift listed the floors only, LocationSelectorDialog.as).
   */
  liftArmNote(tsid, engine) {
    const note = liftFloorNote(freeOnFloor(engine, tsid));
    return note || null;
  },

  /** home-street-mp-feature's quarter arm: go to the owner's lot ({ street, lot }). */
  quarterGo(heldRow, engine) {
    if (!homeArm(heldRow)) return null;
    goToLot(engine, heldRow);
    return true;
  },

  /** Solo only: online the lot is the site's (restore leaves the slice empty there). */
  save() {
    return slice.lot ? { street: slice.street, lot: slice.lot } : undefined;
  },

  restore(saved, engine) {
    slice = multiplayer(engine) ? normalizeQuarterSlice(null) : normalizeQuarterSlice(saved);
  },

  onStreetEnter(street, engine) {
    generation += 1;
    clearViews(engine);
    pending = '';
    // An apartment tower's lobby or floor: the lift's notes ask the site for every floor.
    if (multiplayer(engine) && apartmentQuarterAt(street?.tsid)) {
      ensureOnline(engine);
      refreshTowerFloors(engine);
    }
    if (!street?.quarter || !isQuarterTsid(street.tsid)) return;
    // QA: &quarterlot=<lot> claims that lot (solo) before the block is drawn.
    const want = Number(engine.param?.('quarterlot'));
    if (!multiplayer(engine) && isQuarterLot(want, blockLotNumbers(street)) && !slice.lot) slice = { street: blockOf(street.tsid).tsid, lot: want };
    if (multiplayer(engine)) {
      // What the last visit knew until the site answers (empty the first time: all For Sale).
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
        release: () => release(engine),
        refresh: () => refresh(engine, { force: true }),
        get state() { return { slice: { ...slice }, lots: lotsKey(lots), last }; },
      });
    }
  },

  onStreetClear(engine) {
    generation += 1;
    clearViews(engine);
    if (soloArm) {
      dropSoloArm(engine);
      engine.setData?.('quarterArm', '');
    }
  },

  onTick(dtMs, now, engine) {
    tickSoloArm(engine);
  },

  verbsFor(target, engine) {
    if (target?.quarterArm) {
      const arm = homeArm(target.quarterArm);
      return arm ? [{ id: 'quarter_arm_go', label: QUARTER_TEXT.armVerb(arm.label), tooltip: QUARTER_TEXT.armVerb(arm.label), enabled: true, durationMs: 0 }] : [];
    }
    const lot = target?.quarterLot;
    if (!lot) return [];
    const row = lots.get(lot);
    const T = quarterTextFor(engine.street?.tsid);
    if (!row) {
      const why = claimWhy(engine, lot);
      return [{ id: 'quarter_claim', label: T.claimVerb, tooltip: T.claimTip, enabled: !why && !pending, reason: why ? refusalText(why, engine.street?.tsid) : '', durationMs: 0 }];
    }
    if (row.owner.id === myId(engine)) {
      return [
        { id: 'quarter_visit', label: T.homeVerb, tooltip: T.homeVerb, enabled: true, durationMs: 0 },
        { id: 'quarter_release', label: T.giveUpVerb, tooltip: T.giveUpVerb, enabled: !pending, durationMs: 0 },
      ];
    }
    // The player menu's verb for another player (InteractionMenuController.as 622-628).
    return [{ id: 'quarter_visit', label: 'Visit Home Street', tooltip: `Visit ${row.owner.name}'s home street`, enabled: true, durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (verbId === 'quarter_arm_go' && target?.quarterArm) {
      goToLot(engine, target.quarterArm);
      return true;
    }
    const lot = target?.quarterLot;
    if (!lot) return false;
    if (verbId === 'quarter_claim') return claim(engine, lot) || true;
    if (verbId === 'quarter_release') return release(engine) || true;
    if (verbId === 'quarter_visit') return visit(engine, lots.get(lot), lot);
    return false;
  },
};

/** For tests: the module's state. */
export function _quarterState() {
  return { slice: { ...slice }, lots, held, heldStreet, views: views.length, pending, last };
}

export function _resetQuarter() {
  slice = normalizeQuarterSlice(null);
  lots = new Map();
  views = [];
  floorFree.clear();
  online = null;
  pending = '';
  last = '';
  held = 0;
  heldStreet = '';
  pendingStreet = '';
  soloArm = null;
}
