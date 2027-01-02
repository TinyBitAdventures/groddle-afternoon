/**
 * The treehouse, the small home (js/treehouse.js; Austin 2026-12-05 solo test, 2026-12-06 online: "Can we add
 * the treehouses to this release?").
 *
 * - The quarter: Doon Way Treehouses (js/treehouse-quarter.js), the 1100 block's seven lots on branch-board
 *   porches up in the pines, a street of the index, with Doon Way's QUARTER signpost to it in Doon Way's own
 *   file (tools/build-treehouse-quarter.mjs). Never on the map.
 * - Its lots, drawn as street doors are (js/door-view.js buildDoorSprite): yours plain ("Enter your treehouse",
 *   "Sell this treehouse", your name shown or hidden); another's plain (a visit: Knock on the door, or Go
 *   inside with a key to their house: neighbours-mp-feature visitTreehouse). #1060: an owner who shows their
 *   name has it on a plank under the porch's end (js/treehouse-name-plank.js) and the door's hint reads
 *   "<Name>'s treehouse", for everyone; a hidden name has neither. Online the block's rows carry each owner's
 *   name and showName (src/Quarter.php, kind "treehouse"); a flip is said on the block with the emote word
 *   QUARTER_LOT_WORD, and everyone there reads the block again.
 *   an empty one with its For Sale board (DoorView.as 228-232), the familiar offering it
 *   (players/inc_houses.js houses_familiar_no_owner 318-361: "This location is for sale!", "Purchase location
 *   for N currants", "Just walk away"). Every lot nobody holds is for sale (Austin 2026-12-07: no daily limit);
 *   online a door shows its board once the realtime server's listing has come.
 * - Buying: a listed lot (js/treehouse-listing.js: the realtime server's online, this game's own solo) with a
 *   Groddle Gazette of any day in the pack, which the settled purchase uses up (the oldest copy; gazette-feature
 *   gazetteUseForPurchase, through the same pack sync as Drop; a refused claim keeps it), one treehouse each (pols_canBuy has_other per kind, beside a Quarter lot and an apartment), a home street
 *   first, the price in the block's street JSON (2,000). Online the realtime server (quarter.go: the same
 *   quarter_claim / quarter_release as the Quarters) asks the site (src/Quarter.php, kind "treehouse"), whose
 *   ledger moves the currants; the answer's op is applied to the purse once (ledgerReceipt). Selling back pays
 *   80% (pols_sellHouse 126-158), after everything in the room can be packed (homes-feature treehouseGiveBack).
 * - The slice ({ v, held: { street, lot, style, paid?, day?, showName? } }): solo the truth; online a cache of
 *   the site's word (its block answer's `held.treehouse`), read again when you reach the quarter or every few
 *   minutes.
 *
 * QA (solo; js/treehouse.js treehouseQaAsk): ?qa=treehouse grants a test treehouse (lot 1125, free) and stands
 * you on its porch; -inside (and -furnished) takes you in; -quarter by Doon Way's signpost; -clear takes it away.
 * Canvas data: treehouseHeld, treehouseDoor ('owned' | 'sale' | ''), treehouseQa, treehouseLots ("1105$,1125*,
 * 1135@": $ listed, * yours, @ someone's), treehousePlanks ("1125:Wren|1135:Bramble": the planks drawn),
 * treehouseListing ("<day>:<lot>,<lot>|<sold>"), treehouseLast.
 * window.groddleTreehouse { buy(lot), sell(), listing(), refresh(), name(show), soloName(name) } on a local host.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { loadDecoManifest } from '../street-render.js?v=5645d70c';
import { DOOR_Z, buildDoorSprite } from '../door-view.js?v=89c3e4cd';
import { loadStreetData } from '../street-loader.js?v=cb1145ad';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { plankAt, plankBanner, plankDoorLabel, plankWords, treehousePlankView } from '../treehouse-name-plank.js?v=31b336fd';
import { QUARTER_LOT_WORD } from '../quarter-lot-look.js?v=d3f1cff3';
import { closedHomeQuarterOf, closedHomeQuarters, closedQuarterGate, closedQuarterLine, closedRoadText } from '../home-quarter-road.js?v=adc359fe';
import { cleanRoomNo, freeRoomNo, placeName } from '../home-rooms.js?v=6bb87bd6';
import { doorAccessVerb } from '../door-access.js?v=f4c4d00f';
import { HOME_TREEHOUSE_TSID } from '../homes.js?v=25fc3f8b';
import { abodeReturnStillValid, snapshotAbodeOrigin } from '../abode-return.js?v=a1236db2';
import { closeTreehousePicker, openTreehousePicker, refreshTreehousePicker, treehousePickerOpen } from '../ui/treehouse-picker.js?v=3906ec8a';
import {
  LEGACY_TREEHOUSE_TSID,
  TREEHOUSE_BLOCKS,
  TREEHOUSE_PRICE,
  TREEHOUSE_QUARTER,
  TREEHOUSE_STYLES,
  TREEHOUSE_STYLE_NAMES,
  TREEHOUSE_TEXT,
  grantTestTreehouse,
  isSoonTreehouseBlock,
  isTreehousePick,
  normalizeTreehouseHeld,
  normalizeTreehouseSlice,
  treehouseBlockOf,
  treehouseLot,
  treehouseLotName,
  treehouseQuarterOf,
  treehouseQaAsk,
  treehouseQaSpot,
  treehouseSliceSave,
} from '../treehouse.js?v=fa707e58';
import { abodeDeedHint } from '../ui/abode-slots.js?v=6583e136';
import { hallDoorsOf } from '../door-gnome.js?v=8e95ead4';
import { dressDeco, ownTreehouseLamp } from '../home-front.js?v=9925e7d3';
import { PORCH_DOOR_FX, PORCH_RISE, QUARTER_ART, TREEHOUSE_ROOF_LINE_PREFIX, lotDoorSpot, lotStyled, quarterLot, treehouseRoofLines } from '../treehouse-quarter.js?v=823d8e20';
import { homeSaleDialog } from '../home-sale.js?v=6590b348';
import { buyButton } from '../quarter.js?v=73dca239';
import { doorSaleArt } from '../door-sign-art.js?v=e9759562';
import { buybackLine } from '../home-buyback.js?v=8d392321';
import { MOVE_TEXT, moveCost, moveKind, moveText, moveWhy, movedTreeStyle } from '../home-move.js?v=c628053f';
import { GAZETTE_TEXT } from '../gazette.js?v=baa2adef';
import { heldKey, isListed, listingDay, normalizeListing, openListing, treehouseListing } from '../treehouse-listing.js?v=64292848';

export const TREEHOUSE_FEATURE_ID = 'treehouse';
const DOOR_CLASS = 'treehouse_door';
/** How often an online page asks the site what it holds when nothing else asked (ms). */
const HELD_GAP_MS = 120000;
const QUARTER_TEXT_OFF = 'The Quarter can not be reached right now.'; // quarter.go quarterTextOff
const QUARTER_TEXT_BUSY = 'Wait a moment, the Quarter is still answering.'; // quarter.go quarterTextBusy

let slice = normalizeTreehouseSlice(null);
let ask = null;
let qa = { stage: 'idle', at: 0 };
/** Which lot a QA link grants (lane treeq: a Ground one for ?qa=treehouse-ground). */
let qaSpot = treehouseQaSpot(null);
let views = []; // { sprite, target, lot, owned, door, plank }
let generation = 0;
/** QA (solo, a local host): a name for your plank in place of "You" (groddleTreehouse.soloName). */
let qaName = '';
/** Block street JSON by tsid (for porches, landings and the signpost's arrival). */
const streets = new Map();
/** Online: the current block's owners (lot -> { id, name, hidden }), the block they are for, and the listing. */
let owners = new Map();
let ownersFor = '';
let listing = null;
let online = null;
let pending = '';
/** The treehouse a sale was sent for (R99: its own room is packed, whatever the block's next answer says). */
let pendingHeld = null;
let heldAt = 0;
let heldAsking = null;
let last = '';
/** I502: treehouse holdings and slot summary reported by the site. */
let treeHoldings = [];
let treeSlots = null;
/** Online: the site moves homes (its block answer's `moves`, src/Quarter.php move). */
let movesOk = false;
/** #1691: saved Ur street when arriving via treehouseShortcutGo / treehouseGoTo (cleared on walking away). */
let shortcutReturn = null;

const multiplayer = (engine) => engine?.mode === 'multiplayer';
const body = (tsid) => String(tsid || '').slice(1);
const sameStreet = (a, b) => Boolean(a && b) && body(a) === body(b);
const purse = (engine) => Math.max(0, Math.floor(Number(engine?.pc?.currants) || 0));

function myId(engine) {
  if (!multiplayer(engine)) return -1;
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  return Number(online?.client?.me?.id) || Math.floor(Number(boot.player?.id) || 0);
}

function publish(engine) {
  const h = slice.held;
  engine?.setData?.('treehouseHeld', h ? `${h.street}:${h.lot}:${h.style}` : '');
  const mine = views.find((v) => v.owned);
  engine?.setData?.('treehouseDoor', mine ? 'owned' : views.some((v) => v.sale) ? 'sale' : '');
  engine?.setData?.('treehousePlanks', views.filter((v) => v.plank).map((v) => `${v.lot}:${v.plank.words}`).join('|'));
  engine?.setData?.('treehouseLots', views.map((v) => `${v.lot}${v.owned ? '*' : v.other ? '@' : v.sale ? '$' : ''}`).join(','));
  // Lane treestyle: each lot's style as drawn ("1105:gf01,1135:gf02"), and whether Change your treehouse is open.
  engine?.setData?.('treehouseStyles', views.map((v) => `${v.lot}:${v.style}`).join(','));
  engine?.setData?.('treehousePicker', treehousePickerOpen() ? '1' : '0');
  engine?.setData?.('treehouseQa', ask ? `${ask}:${qa.stage}` : '');
  const L = currentListing(engine);
  engine?.setData?.('treehouseListing', L ? `${L.day}:${L.listed.map((l) => l.lot).join(',')}|${L.sold.map((l) => l.lot).join(',')}` : '');
  engine?.setData?.('treehouseLast', last);
}

function tell(engine, line, ms = 3600) {
  if (!line) return;
  last = line;
  engine?.toast?.(line, ms);
  engine?.pushActivity?.(line);
  publish(engine);
}

/** A block's street JSON, loaded once (null until it is). */
function blockStreet(tsid) {
  const b = treehouseBlockOf(tsid);
  if (!b) return null;
  if (streets.has(b.tsid)) return streets.get(b.tsid);
  streets.set(b.tsid, null);
  Promise.resolve()
    .then(() => loadStreetData(b.tsid))
    .then((street) => { if (street?.treehouses) streets.set(b.tsid, street); else streets.delete(b.tsid); })
    .catch(() => streets.delete(b.tsid));
  return null;
}

/* ------------------------------------------------------------------ */
/* The listing                                                         */
/* ------------------------------------------------------------------ */

/**
 * A treehouse quarter closes with its parent street's project (js/home-quarter-road.js, the Quarters' rule too;
 * Fairgower Lane is street project 43). `locked` is the world rule, street-jobs-feature streetLocked: your own kept
 * roads do not open a quarter.
 */
const worldLocked = (engine) => (tsid) => engine?.query?.('streetLocked', tsid);

/** The treehouse quarters closed now, in order. */
function closedQuarters(engine) {
  return closedHomeQuarters(worldLocked(engine), 'treehouse');
}

/** The closed quarter a treehouse block street is in, or null. */
function closedQuarterOf(engine, tsid) {
  return treehouseBlockOf(tsid) ? closedHomeQuarterOf(tsid, worldLocked(engine)) : null;
}

/**
 * The listing now: solo this world's own; online the realtime server's last word (null until it speaks or after its
 * day). Neither offers a lot of a closed quarter (closedQuarters).
 */
function currentListing(engine, now = Date.now()) {
  const closed = closedQuarters(engine);
  if (!multiplayer(engine)) {
    const held = new Map();
    if (slice.held) held.set(heldKey(slice.held.street, slice.held.lot), Number.isInteger(slice.held.day) ? slice.held.day : 0);
    return treehouseListing({ day: listingDay(now), held, closed });
  }
  if (!listing || now >= listing.endsAt) return null;
  return openListing(listing, closed);
}

function askListing(engine) {
  const o = ensureOnline(engine);
  if (!o) return false;
  return o.client.send?.('treehouse_listing', {}) !== false;
}

/* ------------------------------------------------------------------ */
/* Online                                                              */
/* ------------------------------------------------------------------ */

function ensureOnline(engine) {
  if (online || !multiplayer(engine) || typeof document === 'undefined') return online;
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
  listen('treehouse_listing', (msg) => {
    listing = normalizeListing(msg);
    if (treehouseBlockOf(engine.street?.tsid)) drawLots(engine.street, engine);
    else publish(engine);
  });
  listen('quarter_lots', (msg) => {
    if (treehouseBlockOf(msg?.street) && sameStreet(msg.street, engine.street?.tsid)) refresh(engine);
  });
  // #1060: an owner on the block showed or hid their name (the emote word, relayed to the street): read it again.
  const stopLook = client.on?.('overlay', (msg) => {
    if (msg?.e === QUARTER_LOT_WORD && treehouseBlockOf(engine.street?.tsid)) refresh(engine);
  });
  if (typeof stopLook === 'function') off.push(stopLook);
  const answered = (msg) => {
    if (!pending) return;
    const was = pending;
    pending = '';
    if ((msg?.t === 'quarter_claimed') !== (was === 'claim')) return;
    if (msg?.status === 'settled') {
      treeSlots = null;
      heldAt = 0;
      engine.query?.('homeRoomsChanged', engine);
      const street = engine.street?.tsid;
      if (was === 'claim') {
        const currants = applyReceipt(engine, msg, -1);
        const b = treehouseBlockOf(street);
        // R99: a room of its own: the site's word, else the smallest number you have free, as it gives them out.
        const room = msg.room != null ? cleanRoomNo(msg.room) : freeRoomNo((treeHoldings.length ? treeHoldings : slice.held ? [slice.held] : []).map((x) => x.room));
        const bought = normalizeTreehouseHeld({ street: b?.tsid, lot: Number(msg.lot), paid: currants, day: listingDay(), room });
        if (bought) treeHoldings = [...(treeHoldings.length ? treeHoldings : slice.held ? [{ ...slice.held, kind: 'treehouse' }] : []), { ...bought, kind: 'treehouse' }];
        holdNow(engine, bought);
        engine.query?.('treehouseFurnish', { place: false, homes: treeHoldings.length || 1 }, engine);
        tell(engine, TREEHOUSE_TEXT.bought(treehouseLotName(msg.lot, b?.tsid), currants));
        // Austin 2026-12-07: the settled purchase uses up one Gazette, the oldest (a refusal keeps it).
        engine.query?.('gazetteUseForPurchase', engine);
        // #1123 part 2: the same treehouse bought back within a game day comes back as it was.
        boughtBack(engine);
      } else {
        const sold = pendingHeld || slice.held;
        const name = sold ? treehouseLotName(sold.lot, sold.street) : treehouseLotName(msg.lot, street);
        const back = applyReceipt(engine, msg, 1);
        engine.query?.('treehouseGiveBack', engine, buybackKeep(sold));
        treeHoldings = treeHoldings.filter((x) => !sameHome(x, sold));
        holdNow(engine, treeHoldings[0] || null);
        tell(engine, TREEHOUSE_TEXT.sold(name, back));
      }
      refresh(engine);
      askListing(engine);
    } else {
      tell(engine, refusal(msg?.why, msg?.text, engine));
      if (['taken', 'have', 'unlisted', 'currants'].includes(msg?.why)) {
        refresh(engine);
        askListing(engine);
      }
    }
  };
  listen('quarter_claimed', answered);
  listen('quarter_released', answered);
  // Moving house (js/home-move.js): the same treehouse at a new address, so nothing is given back or furnished.
  const moved = (msg) => {
    if (moveKind(msg?.street || engine.street?.tsid) !== 'treehouse') return; // features/quarter-feature.js
    if (pending === 'move') pending = '';
    if (msg?.status !== 'settled') {
      tell(engine, refusal(msg?.why === 'none' ? 'none' : '', msg?.text));
    } else {
      const cost = Math.trunc(Number(msg.currants) || 0);
      const seen = {};
      applyReceipt(engine, { op: msg.op, currants: Math.abs(cost) }, cost > 0 ? -1 : 1, seen);
      // As a purchase does: the settled move uses up one Gazette, once.
      if (seen.fresh || !cost) engine.query?.('gazetteUseForPurchase', engine);
      settleMove(engine, { street: msg.fromStreet, lot: Number(msg.fromLot) }, { street: msg.street, lot: Number(msg.lot) }, cost);
    }
    refresh(engine);
    askListing(engine);
  };
  listen('quarter_moved', moved);
  // R3 (deliver1206): a settled claim or sale is owed until saved (groddle-afternoon-server owe.go), and an owed
  // message reaches only owed handlers. This page's own ask is answered as above; one it missed (a reload, a
  // dropped socket) on a treehouse block moves the purse once (applyReceipt, by op) and the block and the day's
  // listing are read again.
  const owedAnswer = (msg) => {
    const released = msg?.t === 'quarter_released';
    if (pending === (released ? 'release' : 'claim')) return answered(msg);
    if (msg?.status !== 'settled' || !treehouseBlockOf(engine.street?.tsid)) return;
    treeSlots = null;
    heldAt = 0;
    const seen = {};
    const currants = applyReceipt(engine, msg, released ? 1 : -1, seen);
    if (released) {
      packSold(engine, msg, currants);
      askListing(engine);
      return;
    }
    engine.query?.('homeBoughtMissed', msg, currants, seen.fresh === true, engine);
    // A missed settled buy uses up its Gazette once: only when this op's receipt is new (not already applied).
    if (seen.fresh) engine.query?.('gazetteUseForPurchase', engine);
    refresh(engine).then((ok) => {
      const h = ok && seen.fresh ? treeHoldings.find((x) => x.lot === Number(msg.lot) && cleanRoomNo(x.room) === cleanRoomNo(msg.room)) : null;
      if (!h) return;
      // #1123 part 2, heard late: the same treehouse bought back, or a new one with nothing of the last owner's in it.
      holdNow(engine, h);
      boughtBack(engine);
    });
    askListing(engine);
  };
  for (const stop of [client.owed?.('quarter_claimed', owedAnswer), client.owed?.('quarter_released', owedAnswer), client.owed?.('quarter_moved', moved)]) {
    if (typeof stop === 'function') off.push(stop);
  }
  return online;
}

/**
 * A treehouse sold whose answer this page missed: once the site has said which you hold, the one with its number that you
 * no longer do is packed as at its door. The Quarter's feature asks for it too, and for a home of another kind sold
 * (the message does not say which it was): whichever comes second finds nothing left.
 */
async function packSold(engine, msg, currants) {
  engine.query?.('homeSoldMissed', msg, currants, engine);
  const room = cleanRoomNo(msg?.room);
  if (await refresh(engine) !== true || roomsHeld().includes(room)) return;
  engine.query?.('treehouseGiveBack', engine, { room });
}

/** The room numbers of the treehouses you hold. */
const roomsHeld = () => (treeHoldings.length ? treeHoldings : slice.held ? [slice.held] : []).map((h) => cleanRoomNo(h.room));

/** quarter.go / Quarter.php refusals in the treehouse's words where they differ. */
function refusal(why, text = '', engine = null) {
  if (why === 'have') return haveText(engine);
  if (why === 'unlisted') return TREEHOUSE_TEXT.unlisted;
  if (why === 'none') return TREEHOUSE_TEXT.none;
  if (why === 'busy') return QUARTER_TEXT_BUSY;
  return text || QUARTER_TEXT_OFF;
}

/** Online: a settled op's currants into the purse once (trade slice ledgerReceipt), `sign` -1 out, +1 in. */
function applyReceipt(engine, msg, sign, seen = {}) {
  const currants = Math.max(0, Math.floor(Number(msg?.currants) || 0));
  if (!currants || !engine.pc) return currants;
  if (engine.query?.('ledgerReceipt', String(msg?.op || ''), engine) !== true) return currants;
  seen.fresh = true;
  engine.pc.currants = Math.max(0, purse(engine) + sign * currants);
  noteCurrants(engine.pc, sign * currants, 'home', { l: sign < 0 ? 'Treehouse bought or moved' : 'Treehouse sold' });
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save?.();
  return currants;
}

const sameHome = (a, b) => Boolean(a && b) && a.lot === b.lot && sameStreet(a.street, b.street);

/** Online: your treehouse at this block's lot, as the site lists it (you may hold several), else null. */
function treeAtDoor(engine, lot) {
  return treeHoldings.find((x) => x.lot === lot && sameStreet(x.street, engine.street?.tsid)) || null;
}

/** R99: the treehouse whose door you use is the one `slice.held` is: its room, name, style and sale are its own. */
function useDoor(engine, lot) {
  const h = treeAtDoor(engine, lot);
  if (h && !sameHome(h, slice.held)) holdNow(engine, h);
  return slice.held;
}

/** For the look route: which of several treehouses is meant ({} with one). */
const whichTree = (h) => (treeHoldings.length > 1 && h ? { street: h.street, lot: h.lot } : {});

/** What you hold now (null: none), into the slice; the Home shortcuts and the Map hear it. */
function holdNow(engine, held) {
  const before = JSON.stringify(slice.held);
  slice = { ...slice, held: held ? normalizeTreehouseHeld(held) : null };
  if (JSON.stringify(slice.held) === before) return false;
  if (slice.held) blockStreet(slice.held.street);
  // Lane treestyle: Change your treehouse follows what you hold (shut when you hold none).
  if (treehousePickerOpen()) {
    if (slice.held) refreshTreehousePicker();
    else closeTreehousePicker();
  }
  engine.save?.();
  engine.homeShortcutsChanged?.();
  publish(engine);
  return true;
}

/** The site's answer for a block: its owners, and what you hold (`held.treehouse`). */
function takeAnswer(engine, answer, tsid) {
  if (!answer || typeof answer !== 'object') return;
  movesOk = answer.moves === true;
  if (Array.isArray(answer.holdings)) {
    treeHoldings = answer.holdings.filter((h) => h && h.kind === 'treehouse' && h.street && Number(h.lot) > 0);
  }
  if (answer.slots && typeof answer.slots === 'object') {
    treeSlots = answer.slots;
  }
  if (answer.held && Object.hasOwn(answer.held, 'treehouse')) {
    const was = slice.held;
    // R99: of several, the one whose door you last used stays the one meant here.
    const h = treeHoldings.find((x) => sameHome(x, was)) || answer.held.treehouse;
    holdNow(engine, h ? { ...h, day: was && was.lot === h.lot && sameStreet(was.street, h.street) ? was.day : undefined, showName: h.showName } : null);
  }
  if (tsid) {
    owners = new Map();
    for (const row of Array.isArray(answer.lots) ? answer.lots : []) {
      const lot = Number(row?.lot);
      const id = Number(row?.owner?.id);
      if (!Number.isInteger(lot) || !(id > 0)) continue;
      owners.set(lot, { id, name: row.owner.hidden ? '' : String(row.owner.name || ''), hidden: row.owner.hidden === true, ...(row.owner.hidden === true && row.owner.key === true ? { key: true } : {}), showName: row.showName !== false, treeStyle: isTreehousePick(row.treeStyle) ? row.treeStyle : '', banner: plankBanner(row.banner), room: cleanRoomNo(row.room), lampOn: row.lampOn === true, gnome: row.gnome || null });
    }
    ownersFor = body(tsid);
  }
}

/** Online: the block's owners from the site, then the doors drawn again. */
async function refresh(engine) {
  const o = ensureOnline(engine);
  const tsid = engine.street?.tsid;
  if (!o || !treehouseBlockOf(tsid)) return false;
  let asked = false;
  try {
    takeAnswer(engine, await o.account.quarter(`G${body(tsid)}`), tsid);
    heldAt = Date.now();
    asked = true;
  } catch (err) {
    console.warn('[treehouse]', err?.message || err);
  }
  if (sameStreet(engine.street?.tsid, tsid)) drawLots(engine.street, engine);
  return asked;
}

/** Online, away from the quarter: what you hold, from the site (any block answers it), at most every two minutes. */
function askHeld(engine) {
  if (!multiplayer(engine) || heldAsking || (heldAt && Date.now() - heldAt < HELD_GAP_MS)) return;
  const o = ensureOnline(engine);
  if (!o) return;
  heldAt = Date.now();
  heldAsking = Promise.resolve()
    .then(() => o.account.quarter(TREEHOUSE_BLOCKS[0].tsid))
    .then((answer) => takeAnswer(engine, answer, null))
    .catch((err) => console.warn('[treehouse]', err?.message || err))
    .finally(() => { heldAsking = null; });
}

/* ------------------------------------------------------------------ */
/* The doors                                                           */
/* ------------------------------------------------------------------ */

function clearViews(engine) {
  for (const v of views) {
    if (v.plank && !v.plank.destroyed) {
      v.plank.parent?.removeChild(v.plank);
      v.plank.destroy({ children: true });
    }
    if (v.target) engine.unregister?.(v.target);
    if (v.sprite?.parent) v.sprite.parent.removeChild(v.sprite);
    if (v.sprite && !v.sprite.destroyed) v.sprite.destroy();
  }
  views = [];
}

/** Who holds a lot on the street shown: 'mine', { id, name, hidden } (someone), or null (nobody). */
function ownerOf(engine, street, lot) {
  const h = slice.held;
  if (h && h.lot === lot && sameStreet(h.street, street.tsid)) return 'mine';
  // Solo has no block answer, unless QA hands one in (groddleTreehouse.block).
  if (ownersFor !== body(street.tsid)) return null;
  const o = owners.get(lot);
  if (!o) return null;
  return o.id === myId(engine) ? 'mine' : o;
}

/**
 * Your own name for your lot's plank: online the block's row for it (the site's character name), else the
 * realtime client's; solo there is no character name, so "You" as the Quarter lot's sign says (quarter-feature soloLots).
 */
function myName(engine, lot) {
  if (!multiplayer(engine)) return qaName || engine.pc?.name || 'You';
  const o = ownersFor && owners.get(lot);
  return (o && o.id === myId(engine) && o.name) || online?.client?.me?.name || globalThis.GRODDLE_MP_BOOT?.player?.name || '';
}

/**
 * Lane treestyle: a lot's street pieces for the style it is drawn as (`s`, treehouse-quarter lotStyled; `l` the lot
 * as built): its pine moved so its trunk runs through the house's trunk piece, the vine at the porch's open end
 * shown and the other end's hidden, and the vine's ladder (engine.climbWalls, screen px) at the end shown. The
 * porch and its walk line stay as they are (every hanging style stands on the same boards). Idempotent.
 */
function styleLot(engine, l, s, B) {
  const decos = engine.decoViews;
  const pine = decos?.get?.(`treehouse_pine_${l.lot}`);
  if (pine && !pine.destroyed && Number.isFinite(l.pine?.x) && Number.isFinite(s.pineX)) {
    if (!Number.isFinite(pine._treeBuiltX)) pine._treeBuiltX = pine.x;
    pine.x = pine._treeBuiltX + (s.pineX - l.pine.x);
  }
  if (!l.vines) return;
  const side = s.trunkSide === 'right' ? 'left' : 'right';
  for (const [end, v] of Object.entries(l.vines)) {
    for (const id of v.ids || []) {
      const spr = decos?.get?.(id);
      if (spr && !spr.destroyed) spr.visible = end === side;
    }
  }
  const walls = engine.climbWalls;
  const v = l.vines[side];
  if (!Array.isArray(walls) || !v) return;
  const id = `ladder_treehouse_${l.lot}`;
  const wall = { id, x: Math.round(v.x - B.l), yTop: Math.round(Math.min(v.top, v.bottom) - B.t), yBot: Math.round(Math.max(v.top, v.bottom) - B.t), source: 'ladder' };
  const at = walls.findIndex((w) => w?.id === id);
  if (at >= 0) walls[at] = wall;
  else walls.push(wall);
}

/**
 * Lane treestyle: the style a lot is drawn as (treehouse-quarter lotStyled): the one its owner picked (yours from the
 * slice, another's from the site's row), else the lot's own.
 */
function lotLook(engine, street, l) {
  const who = ownerOf(engine, street, l.lot);
  if (who === 'mine') {
    const mine = treeAtDoor(engine, l.lot) || (sameHome(slice.held, { street: street.tsid, lot: l.lot }) ? slice.held : null);
    const style = mine?.treeStyle || mine?.style || owners.get(l.lot)?.treeStyle || '';
    return lotStyled(l, style);
  }
  return lotStyled(l, who ? who.treeStyle : '');
}

/**
 * #1107: the block's treehouse roof lines (treehouse-quarter treehouseRoofLines, screen px) in the street's lines
 * (engine.platforms), replaced on every draw: a lot drawn as the Plank Roof stands one on its slab, any other style
 * none, so a restyle (yours, or an owner's the site reports) brings it or takes it away. Set before the lots' pictures
 * load, from the same look they draw (lotLook), so what a player sees holds them.
 */
function setRoofLines(engine, street) {
  const plats = engine.platforms;
  if (!Array.isArray(plats)) return;
  for (let i = plats.length - 1; i >= 0; i -= 1) {
    if (String(plats[i]?.id || '').startsWith(TREEHOUSE_ROOF_LINE_PREFIX)) plats.splice(i, 1);
  }
  const B = street?.bounds;
  if (!street?.treehouses || !treehouseBlockOf(street.tsid) || !B) return engine.setData?.('treehouseRoofs', '');
  const lines = street.treehouses.lots.flatMap((l) => treehouseRoofLines(lotLook(engine, street, l), { dx: -B.l, dy: -B.t }));
  plats.push(...lines);
  // QA: the roofs standing, "<lot>:<x1>-<x2>@<y>" in street px (canvas data treehouseRoofs).
  engine.setData?.('treehouseRoofs', lines.map((ln) => `${ln.id.slice(TREEHOUSE_ROOF_LINE_PREFIX.length).split('-')[0]}:${ln.x1 + B.l}-${ln.x2 + B.l}@${ln.y1 + B.t}`).join(','));
}

/** The block's lots: yours, someone's, for sale (its board), or empty (online before the listing comes). */
async function drawLots(street, engine) {
  const mine = ++generation;
  clearViews(engine);
  if (engine.street === street) setRoofLines(engine, street);
  if (!street?.treehouses || !treehouseBlockOf(street.tsid) || !street.bounds) return publish(engine);
  streets.set(treehouseBlockOf(street.tsid).tsid, street);
  const available = await loadDecoManifest();
  if (mine !== generation || engine.street !== street) return;
  const B = street.bounds;
  const L = currentListing(engine);
  for (const l of street.treehouses.lots) {
    const who = ownerOf(engine, street, l.lot);
    const owned = who === 'mine';
    const other = Boolean(who && who !== 'mine');
    const soon = !who && isSoonTreehouseBlock(street.tsid);
    const sale = !who && !soon && isListed(L, street.tsid, l.lot);
    const s = lotLook(engine, street, l);
    styleLot(engine, l, s, B);
    const door = { sprite: s.sprite, x: Math.round(s.x - B.l), y: Math.round(s.y - B.t), w: s.w, h: s.h, flip: Boolean(s.flip), for_sale: sale };
    const { sprite } = buildDoorSprite(engine.PIXI, door, available);
    // The house up its tree, its door near the porch: most of the art is the house you click.
    sprite._worldHitW = Math.round(s.w * 0.8);
    sprite._worldHitH = Math.round(s.h * 0.8);
    sprite.zIndex = DOOR_Z;
    sprite.label = owned ? 'treehouse-door' : sale ? 'treehouse-door-sale' : 'treehouse-door-shut';
    engine.entityLayer.addChild(sprite);
    // I766, I417: a held treehouse's chimney and windows (js/home-front.js).
    if (who) dressDeco(engine.PIXI, sprite, { name: s.sprite, w: s.w, h: s.h }, owned ? { own: true, lamp: () => ownTreehouseLamp((treeAtDoor(engine, l.lot) || slice.held)?.room) } : { street: street.tsid, lot: l.lot, lamp: who.lampOn });
    const name = other ? (who.hidden || !who.name ? '' : who.name) : '';
    // #1060: the owner's name on a plank under the porch's end while they show it, and in the door's hint.
    // 2026-12-07: an occasion banner the site sends for a held lot (LotBanners) takes the plank in place of any name.
    const banner = (who && ownersFor === body(street.tsid) && owners.get(l.lot)?.banner) || '';
    const words = banner || (owned ? plankWords({ name: myName(engine, l.lot), showName: (treeAtDoor(engine, l.lot) || slice.held)?.showName }) : other ? plankWords({ name, showName: who.showName }) : '');
    // Lane treeq: a ground house has no porch: its plank hangs on its right-hand roots, a little over the floor.
    const plankLot = s.ground ? { ...s, trunkSide: 'right', vine: { x: s.x + s.w * 0.32, top: s.door.y - 110 } } : s;
    // A block that sells none yet says so where an owner's name would hang (Austin 2027-01-01).
    const plank = treehousePlankView(engine.PIXI, soon ? TREEHOUSE_TEXT.soonTip : words, plankLot, B);
    if (plank) engine.entityLayer.addChild(plank);
    const nail = plankAt(plankLot, B);
    const hang = plank ? { x: plank.x, y: plank.y + plank.boardH * 0.34, turn: plank.textAngle } : { x: nail.x, y: nail.y - nail.h * 0.4, turn: 0 };
    const yours = owned && !multiplayer(engine) && !qaName && !engine.pc?.name;
    const target = engine.register({
      classId: DOOR_CLASS,
      featureId: TREEHOUSE_FEATURE_ID,
      label: banner || (words && (yours ? TREEHOUSE_TEXT.yourTreehouse : plankDoorLabel(words))) || (owned ? TREEHOUSE_TEXT.houseName : treehouseLotName(l.lot, street?.tsid)),
      // Glitch's tooltip left out "Owned by" when the label already named the owner (LocationRenderer.as 2071-2079).
      subtitle: owned ? TREEHOUSE_TEXT.enterTip : other ? (name && !words ? TREEHOUSE_TEXT.owned(name) : '') : sale ? TREEHOUSE_TEXT.saleTip : soon ? TREEHOUSE_TEXT.soonTip : TREEHOUSE_TEXT.forSaleTip,
      sprite,
      state: { owned, other, sale, soon, lot: l.lot, owner: other ? { id: who.id, name, hidden: who.hidden } : null },
    });
    // The porch you stand on (street screen px): the boards' width round the door, and over the ground under it.
    // Lane treeq: a ground house's is the floor across its width.
    // I1649: up a tall block it is the branch under the house.
    const half = l.ground || l.tall ? s.w / 2 : QUARTER_ART.porch.w / 2;
    const porchX = l.ground || l.tall ? s.x - B.l : l.door.x - B.l + (0.5 - PORCH_DOOR_FX) * QUARTER_ART.porch.w;
    const porch = { l: porchX - half, r: porchX + half, under: l.ground ? l.floorY - B.t + 20 : l.floorY - B.t - PORCH_RISE / 2 };
    views.push({ sprite, target, lot: l.lot, owned, other, sale, door: l.door, plank, hang, porch, style: s.style });
  }
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* Buying and selling                                                  */
/* ------------------------------------------------------------------ */

/** pols_canBuy for a treehouse lot here: null, or why ('closed', 'soon', 'unlisted', 'have', 'paper', 'currants', 'no_home', 'taken', 'checking'). */
function buyWhy(engine, lot) {
  const street = engine.street;
  if (!street || !quarterLot(street, lot)) return 'lot';
  const who = ownerOf(engine, street, lot);
  if (who === 'mine') return 'mine';
  if (who) return 'taken';
  if (closedQuarterOf(engine, street.tsid)) return 'closed';
  if (isSoonTreehouseBlock(street.tsid)) return 'soon';
  const L = currentListing(engine);
  if (!L) return 'checking';
  if (!isListed(L, street.tsid, lot)) return 'unlisted';
  const bonusRemaining = Number(treeSlots?.bonusRemaining ?? engine.query?.('abodeSlots', engine)?.bonusRemaining ?? 0);
  if (slice.held && bonusRemaining <= 0) return 'have';
  // The Groddle Gazette (features/gazette-feature.js): a copy of any day in the pack (null: no such feature, a test).
  if (engine.query?.('gazetteToday', engine) === false) return 'paper';
  if (purse(engine) < lotPriceHere(engine, lot)) return 'currants';
  if (engine.homeContext?.()?.owned !== true) return 'no_home';
  return null;
}

/** The price in the block's street JSON (`quarter.price`), the constant without it. */
function lotPriceHere(engine, lot) {
  const q = engine.street?.quarter;
  const row = (q?.lots || []).find((l) => l.lot === lot);
  const p = row && Number.isInteger(row.price) ? row.price : q?.price;
  return Number.isInteger(p) && p >= 0 ? p : TREEHOUSE_PRICE;
}

/** #1732, #1738: a treehouse held already: sell it, or the next deed (quarter-feature's slot cards). */
function haveText(engine) {
  return [TREEHOUSE_TEXT.hasOther, abodeDeedHint(engine?.query?.('abodeSlotCards', engine))].filter(Boolean).join(' ');
}

function whyText(why, price, engine = null) {
  const shut = why === 'closed' ? closedQuarterOf(engine, engine?.street?.tsid) : null;
  return {
    closed: closedRoadText(shut),
    soon: TREEHOUSE_TEXT.soonLine,
    unlisted: TREEHOUSE_TEXT.unlisted,
    paper: GAZETTE_TEXT.needPaper(engine?.query?.('gazetteHint', engine) || ''),
    have: haveText(engine),
    currants: `This location is for sale for ${price.toLocaleString('en-US')} currants (more than you have right now!)`, // inc_houses.js:348
    no_home: 'You need a home street first.', // Neighbours TEXT_NO_HOME
    taken: 'Someone else has just claimed that lot.', // quarter.go quarterTextTaken
    checking: TREEHOUSE_TEXT.checking,
  }[why] || '';
}

/** A yes or no before currants move (the Quarters' scriptedDialogue); without one (a test) the yes is taken. */
function confirm(engine, { title, kicker, text, yes, no, card = null, onYes }) {
  if (typeof engine.scriptedDialogue !== 'function') return onYes();
  engine.scriptedDialogue({ title, kicker, beats: [{ text, response: yes }], cancelable: true, primaryLabel: yes, cancelLabel: no, card, onComplete: onYes });
  return true;
}

/** The picture of the treehouse on `lot` as it hangs here, with its For Sale sign when asked (the card's, js/ui/dialog-card.js), or ''. */
function treehousePicture(lot, sale = false) {
  const sprite = TREEHOUSE_STYLES[views.find((v) => v.lot === lot)?.style]?.sprite;
  return sprite ? (sale && doorSaleArt(sprite)) || `assets/decos/groddle/${sprite}.webp` : '';
}

/** The For Sale board: the familiar's offer (inc_houses.js 333-356), then the purchase. */
function offer(engine, lot) {
  const price = lotPriceHere(engine, lot);
  const why = buyWhy(engine, lot);
  if (why === 'checking' && multiplayer(engine)) askListing(engine);
  if (why) return tell(engine, whyText(why, price, engine) || TREEHOUSE_TEXT.notTodayLine);
  return confirm(engine, { title: TREEHOUSE_TEXT.saleTip, kicker: treehouseLotName(lot, engine.street?.tsid), text: TREEHOUSE_TEXT.buyAsk(price), yes: TREEHOUSE_TEXT.buyTip(price), no: 'Just walk away', card: { title: 'Buy this treehouse?', lead: 'Its door will lead to your treehouse, with a yard of its own.', facts: [{ icon: 'back', text: `Sells back for ${Math.floor((price * 4) / 5).toLocaleString('en-US')}` }], art: treehousePicture(lot, true), ...buyButton(price, Math.floor(Number(engine.pc?.currants) || 0)) }, onYes: () => buy(engine, lot) });
}

function buy(engine, lot) {
  const price = lotPriceHere(engine, lot);
  const why = buyWhy(engine, lot);
  if (why) return tell(engine, whyText(why, price, engine));
  const b = treehouseBlockOf(engine.street?.tsid);
  if (multiplayer(engine) && !ensureOnline(engine)) return tell(engine, QUARTER_TEXT_OFF);
  if (multiplayer(engine) && pending) return tell(engine, QUARTER_TEXT_BUSY);
  // What an old treehouse left under the number this one gets is packed first, never found in the new one.
  if (engine.query?.('treehouseGiveBack', engine, { room: freeRoomNo(roomsHeld()) })?.ok === false) return tell(engine, TREEHOUSE_TEXT.clearRefused);
  if (!multiplayer(engine)) {
    // Solo: the save's purse pays (pols_buyHouse stats_try_remove_currants).
    engine.pc.currants = purse(engine) - price;
    noteCurrants(engine.pc, -price, 'home', { l: 'Treehouse bought or moved' });
    engine.updateHud?.();
    holdNow(engine, { street: b.tsid, lot, paid: price, day: listingDay() });
    engine.query?.('treehouseFurnish', { place: false }, engine);
    tell(engine, TREEHOUSE_TEXT.bought(treehouseLotName(lot, b.tsid), price));
    engine.query?.('gazetteUseForPurchase', engine);
    // #1123 part 2: the same treehouse bought back within a game day comes back as it was.
    boughtBack(engine);
    drawLots(engine.street, engine);
    return true;
  }
  if (ensureOnline(engine).client.send?.('quarter_claim', { lot }) === false) return tell(engine, QUARTER_TEXT_OFF);
  pending = 'claim';
  return true;
}

/* Moving house (js/home-move.js) */

/** Your treehouses that could move to the listed lot `lot` here, each with why it can't (null: it can). */
function movesTo(engine, lot) {
  if (multiplayer(engine) && !movesOk) return [];
  const b = treehouseBlockOf(engine.street?.tsid);
  if (!b || closedQuarterOf(engine, b.tsid)) return [];
  const mine = treeHoldings.length && multiplayer(engine) ? treeHoldings : slice.held ? [slice.held] : [];
  const to = { street: b.tsid, lot, price: lotPriceHere(engine, lot) };
  return mine.map((h) => {
    const from = { street: treehouseBlockOf(h.street)?.tsid || h.street, lot: h.lot, paid: h.paid || 0, treeStyle: h.treeStyle || '', ...(h.room ? { room: h.room } : {}) };
    // A treehouse is bought with a Groddle Gazette in the pack (buyWhy 'paper'), and so moved to.
    const why = moveWhy({ from, to, currants: purse(engine) }) || (engine.query?.('gazetteToday', engine) === false ? 'paper' : null);
    return { from, to, cost: moveCost(to.price, from.paid), label: treehouseLotName(from.lot, from.street), several: mine.length > 1, why };
  });
}

const moveRefusal = (engine, m) => (m.why === 'shape' ? MOVE_TEXT.shape : m.why === 'currants' ? MOVE_TEXT.currants(m.cost) : m.why ? whyText(m.why, m.to.price, engine) : '');

function askMove(engine, lot, fromStreet, fromLot) {
  const m = movesTo(engine, lot).find((x) => x.from.lot === fromLot && x.from.street === fromStreet);
  if (!m) return tell(engine, TREEHOUSE_TEXT.none);
  if (ownerOf(engine, engine.street, lot)) return tell(engine, whyText('taken', 0));
  if (m.why) return tell(engine, moveRefusal(engine, m));
  const to = treehouseLotName(lot, m.to.street);
  return confirm(engine, { title: 'Move house', kicker: to, text: moveText({ kind: 'treehouse', from: m.label, to, price: m.to.price, paid: m.from.paid }), yes: MOVE_TEXT.yes, no: MOVE_TEXT.no, onYes: () => move(engine, m) });
}

function move(engine, m) {
  if (!multiplayer(engine)) {
    const now = movesTo(engine, m.to.lot)[0];
    if (!now || now.why) return tell(engine, now ? moveRefusal(engine, now) : TREEHOUSE_TEXT.none);
    engine.pc.currants = purse(engine) - m.cost;
    noteCurrants(engine.pc, -m.cost, 'home', { l: 'Treehouse bought or moved' });
    engine.updateHud?.();
    engine.query?.('gazetteUseForPurchase', engine);
    settleMove(engine, m.from, m.to, m.cost);
    drawLots(engine.street, engine);
    return true;
  }
  const o = ensureOnline(engine);
  if (!o) return tell(engine, QUARTER_TEXT_OFF);
  if (pending) return tell(engine, QUARTER_TEXT_BUSY);
  if (o.client.send?.('quarter_move', { lot: m.to.lot, fromStreet: m.from.street, fromLot: m.from.lot }) === false) return tell(engine, QUARTER_TEXT_OFF);
  pending = 'move';
  return true;
}

/** Moved: what you hold follows with its name and the look it had; the room and its yard are not touched. */
function settleMove(engine, from, to, cost) {
  const h = slice.held;
  if (h && h.lot === from.lot && sameStreet(h.street, from.street)) {
    holdNow(engine, { ...h, street: to.street, lot: to.lot, paid: sameStreet(engine.street?.tsid, to.street) ? lotPriceHere(engine, to.lot) : h.paid, treeStyle: movedTreeStyle(from, to, h.treeStyle || ''), day: listingDay() });
  }
  treeHoldings = treeHoldings.map((x) => (sameHome(x, from) ? { ...x, street: to.street, lot: to.lot, treeStyle: movedTreeStyle(from, to, x.treeStyle || '') } : x));
  engine.query?.('homeMoved', engine, { kind: 'treehouse' });
  engine.query?.('homeNameMoved', 'treehouse', from, to, engine);
  tell(engine, MOVE_TEXT.done(treehouseLotName(from.lot, from.street), treehouseLotName(to.lot, to.street), cost), 6000);
}

function askSell(engine, targetLot = 0) {
  const h = (targetLot && useDoor(engine, targetLot)) || slice.held;
  if (!h) return tell(engine, TREEHOUSE_TEXT.none);
  const paid = h.paid || 0;
  const label = treehouseLotName(h.lot, h.street);
  // #1123: the question names what goes with it; its Sell is red, apart from Keep it and slow to arm (js/home-sale.js).
  if (typeof engine.scriptedDialogue !== 'function') return sell(engine, targetLot);
  engine.scriptedDialogue(homeSaleDialog({ kind: 'treehouse', label, back: Math.floor((paid * 4) / 5), left: engine.query?.('homeSaleLeft', engine, { kind: 'treehouse', room: h.room || 0 }) || [], title: `${TREEHOUSE_TEXT.sellVerb}?`, art: treehousePicture(h.lot), onYes: () => sell(engine, targetLot) }));
  return true;
}

function sell(engine, targetLot = 0) {
  const h = (targetLot && useDoor(engine, targetLot)) || slice.held;
  if (!h) return tell(engine, TREEHOUSE_TEXT.none);
  const multiTree = treeHoldings.length > 1;
  // Everything in the room must pack whole first (as an apartment's, #873); otherwise no sale.
  const check = engine.query?.('treehouseGiveBack', engine, { dryRun: true, room: h.room || 0 });
  if (check && check.ok === false) return tell(engine, TREEHOUSE_TEXT.clearRefused);
  if (!multiplayer(engine)) {
    const back = Math.floor(((h.paid || 0) * 4) / 5); // pols_sellHouse: floor(cost * 0.8)
    if (back > 0 && engine.pc) {
      engine.pc.currants = purse(engine) + back;
      noteCurrants(engine.pc, back, 'home', { l: 'Treehouse sold' });
      engine.updateHud?.();
    }
    engine.query?.('treehouseGiveBack', engine, buybackKeep(h));
    holdNow(engine, null);
    tell(engine, TREEHOUSE_TEXT.sold(treehouseLotName(h.lot, h.street), back));
    if (engine.street) drawLots(engine.street, engine);
    return true;
  }
  const o = ensureOnline(engine);
  if (!o) return tell(engine, QUARTER_TEXT_OFF);
  if (pending) return tell(engine, QUARTER_TEXT_BUSY);
  const payload = multiTree && h.street && h.lot ? { kind: 'treehouse', street: h.street, lot: h.lot } : { kind: 'treehouse' };
  if (o.client.send?.('quarter_release', payload) === false) return tell(engine, QUARTER_TEXT_OFF);
  pending = 'release';
  pendingHeld = { ...h };
  return true;
}

/**
 * #1123 part 2 (js/home-buyback.js): the treehouse being sold, for homes-feature treehouseGiveBack's `keep`: its
 * lot and the settings a rebuy within a game day puts back (your name shown or hidden, its style), with the
 * room homes-feature sets aside itself. {} with none held.
 */
function buybackKeep(h = slice.held) {
  if (!h) return {};
  return { room: h.room || 0, keep: { street: h.street, lot: h.lot, settings: { showName: h.showName !== false, treeStyle: h.treeStyle || '' } } };
}

/**
 * #1123 part 2: the treehouse just bought (slice.held). The same one within a game day of its sale: homes-feature
 * sets its room out again from the Furniture tab, and its name and style come back here (solo the slice; online
 * the site's look route, as setNameShown and setTreeStyle send them). Says so.
 */
function boughtBack(engine) {
  const h = slice.held;
  if (!h) return null;
  const back = engine.query?.('homeBuybackRestore', engine, { kind: 'treehouse', street: h.street, lot: h.lot, room: h.room || 0 });
  if (!back) return null;
  const s = back.settings || {};
  const style = isTreehousePick(s.treeStyle, ownStyle()) && s.treeStyle !== ownStyle() ? s.treeStyle : '';
  const body = { kind: 'treehouse', ...whichTree(h), ...(s.showName === false ? { showName: false } : {}), ...(style ? { treeStyle: style } : {}) };
  const settle = () => {
    if (!slice.held || slice.held.lot !== h.lot) return;
    holdNow(engine, { ...slice.held, showName: s.showName !== false, treeStyle: style });
    if (multiplayer(engine)) online?.client?.emote?.(QUARTER_LOT_WORD);
    if (engine.street && treehouseBlockOf(engine.street.tsid)) drawLots(engine.street, engine);
  };
  if (!multiplayer(engine)) settle();
  else if ((body.showName === false || body.treeStyle) && online?.account?.quarterLook) {
    online.account.quarterLook(body).then(settle).catch((err) => tell(engine, err?.message || QUARTER_TEXT_OFF));
  }
  tell(engine, buybackLine('treehouse', back));
  return back;
}

/** Your name on your treehouse's door, shown or hidden (solo the slice; online the site, kind "treehouse"). */
async function setNameShown(engine, show) {
  if (!slice.held) return false;
  if (multiplayer(engine)) {
    const o = ensureOnline(engine);
    if (!o?.account?.quarterLook) return tell(engine, QUARTER_TEXT_OFF);
    try {
      await o.account.quarterLook({ kind: 'treehouse', ...whichTree(slice.held), showName: show });
    } catch (err) {
      return tell(engine, err?.message || QUARTER_TEXT_OFF);
    }
  }
  slice = { ...slice, held: normalizeTreehouseHeld({ ...slice.held, showName: show }) };
  treeHoldings = treeHoldings.map((x) => (sameHome(x, slice.held) ? { ...x, showName: show } : x));
  engine.save?.();
  if (multiplayer(engine)) {
    const row = owners.get(slice.held.lot);
    if (row && row.id === myId(engine)) row.showName = show;
    // #1060: everyone on the block reads it again (quarter-feature's #807 word; the server relays any emote word).
    online?.client?.emote?.(QUARTER_LOT_WORD);
  }
  if (engine.street && treehouseBlockOf(engine.street.tsid)) drawLots(engine.street, engine);
  tell(engine, show ? TREEHOUSE_TEXT.nameShown : TREEHOUSE_TEXT.nameHidden);
  return true;
}

/** The style of the lot you hold as it was built (its own), '' with none. */
function ownStyle() {
  const h = slice.held;
  return h ? treehouseLot(h.street, h.lot)?.style || '' : '';
}

/**
 * Lane treestyle (ours, inventions treehouse-change-style): your treehouse drawn as another of the six hanging
 * styles, free. Solo the slice keeps it; online the site does (POST quarter/look {"kind":"treehouse","treeStyle"},
 * '' for the lot's own: groddle_quarter_lots.tree_style, gone with the lot when it is given up), then everyone on
 * the block reads it again (QUARTER_LOT_WORD). True once kept.
 */
async function setTreeStyle(engine, style) {
  const h = slice.held;
  if (!h) {
    tell(engine, TREEHOUSE_TEXT.none);
    return false;
  }
  // Lane treeq: a pick of the lot's own kind (Ground styles on a ground lot, hanging ones on a hanging lot).
  if (!isTreehousePick(style, ownStyle())) return false;
  if (style === h.style) return true;
  const want = style === ownStyle() ? '' : style;
  if (multiplayer(engine)) {
    const o = ensureOnline(engine);
    if (!o?.account?.quarterLook) {
      tell(engine, QUARTER_TEXT_OFF);
      return false;
    }
    try {
      await o.account.quarterLook({ kind: 'treehouse', ...whichTree(h), treeStyle: want });
    } catch (err) {
      tell(engine, err?.message || QUARTER_TEXT_OFF);
      return false;
    }
  }
  if (!slice.held || slice.held.lot !== h.lot) return false;
  slice = { ...slice, held: normalizeTreehouseHeld({ ...slice.held, treeStyle: want }) };
  treeHoldings = treeHoldings.map((x) => (sameHome(x, slice.held) ? { ...x, treeStyle: want, style: slice.held.style } : x));
  engine.save?.();
  engine.homeShortcutsChanged?.();
  if (multiplayer(engine)) {
    const row = owners.get(slice.held.lot);
    if (row && row.id === myId(engine)) row.treeStyle = want;
    online?.client?.emote?.(QUARTER_LOT_WORD);
  }
  if (engine.street && treehouseBlockOf(engine.street.tsid)) drawLots(engine.street, engine);
  tell(engine, TREEHOUSE_TEXT.styleChanged(TREEHOUSE_STYLE_NAMES[slice.held.style] || TREEHOUSE_STYLE_NAMES[style]));
  return true;
}

/** Lane treestyle: the Change your treehouse window (js/ui/treehouse-picker.js), docked as the house's is on a phone. */
/** The window's width beside the street on a computer (house-picker's card, 390 px): the view looks past it. */
const PICKER_W = 390;

function openStylePicker(engine) {
  if (!slice.held) return tell(engine, TREEHOUSE_TEXT.none);
  // On a computer the window stands over the street's left: the view looks half its width left, so your treehouse
  // sits beside it (as the house's Customize window frames the house); a phone docks the street beside it instead.
  let look = null;
  let docked = false;
  const ok = openTreehousePicker({
    label: treehouseLotName(slice.held.lot, slice.held.street),
    own: ownStyle(),
    current: () => slice.held?.style || '',
    pick: (style) => setTreeStyle(engine, style),
    onDock: (dock) => {
      docked = Boolean(dock);
      engine.setStageDock?.(dock);
      if (dock && look) {
        engine.setCameraLook?.(0, 0);
        look = null;
      }
    },
    onClose: () => {
      const now = engine.cameraLook;
      if (look && now && now.x === look.x && now.y === look.y) engine.setCameraLook?.(0, 0);
      look = null;
      publish(engine);
    },
  });
  if (ok && !docked && typeof engine.setCameraLook === 'function' && !engine.cameraLook?.x && !engine.cameraLook?.y) look = engine.setCameraLook(-Math.round(PICKER_W / 2), 0);
  publish(engine);
  return ok;
}

/** Through your treehouse's door (homes-feature enterTreehouse); false when it could not start. */
function enterTreehouse(engine, lot = 0) {
  const v = views.find((x) => x.owned && (!lot || x.lot === lot));
  if (!v) return false;
  const h = useDoor(engine, v.lot);
  engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
  const street = h?.street || engine.street?.tsid;
  return engine.query?.('enterTreehouse', { street, lot: v.lot, x: v.door.x, label: treehouseLotName(v.lot, street), room: h?.room || cleanRoomNo(owners.get(v.lot)?.room) }, engine);
}

/* ------------------------------------------------------------------ */
/* QA                                                                  */
/* ------------------------------------------------------------------ */

/** Where a trip to Doon Way by the quarter's signpost lands (screen px): the block's way back, as built. */
function parentArrive() {
  const a = streets.get(TREEHOUSE_BLOCKS[0].tsid)?.signposts?.[0]?.connects?.find((c) => c.tsid?.slice(1) === TREEHOUSE_QUARTER.parent.slice(1))?.arrive;
  return a ? { spawnX: a.x, spawnY: a.y } : { spawnX: TREEHOUSE_QUARTER.parentSignX + 90 + 3000, spawnY: 963 };
}

/** A QA trip (R46: engine.enter's answer read; a refused trip is noted and the step tries again). */
async function tripTo(engine, tsid, spot) {
  const ok = await engine.enter?.(tsid, spot);
  if (ok === false) {
    last = `trip refused: ${tsid}`;
    publish(engine);
  }
  return ok;
}

function goToPorch(engine) {
  const h = slice.held;
  if (!h) return false;
  if (sameStreet(engine.street?.tsid, h.street)) return views.some((v) => v.owned);
  const street = streets.get(h.street) || blockStreet(h.street);
  const spot = street && lotDoorSpot(street, h.lot);
  if (!spot) return false;
  tripTo(engine, h.street, spot);
  return false;
}

function goToSignpost(engine) {
  if (sameStreet(engine.street?.tsid, TREEHOUSE_QUARTER.parent)) return true;
  blockStreet(TREEHOUSE_BLOCKS[0].tsid);
  tripTo(engine, TREEHOUSE_QUARTER.parent, parentArrive());
  return false;
}

function clearTreehouse(engine) {
  if (!slice.held) return { ok: true, nothing: true };
  const res = engine.query?.('treehouseGiveBack', engine, { room: slice.held.room || 0 }) || { ok: true };
  if (!res.ok) {
    engine.toast?.(TREEHOUSE_TEXT.clearRefused, 4000);
    return res;
  }
  slice = { ...slice, held: null };
  engine.save?.();
  engine.toast?.(TREEHOUSE_TEXT.cleared, 3500);
  if (engine.street) drawLots(engine.street, engine);
  return res;
}

function qaStep(engine, now) {
  if (!ask || qa.stage === 'done' || !engine.started || now < qa.at) return;
  if (engine.busy?.({ ignoreHome: true }) || engine.acting?.()) return;
  if (ask === 'clear') {
    if (engine.query?.('treehouseHere', engine)) {
      engine.homeTravel?.('return');
      qa = { stage: 'idle', at: now + 2500 };
      return;
    }
    clearTreehouse(engine);
    qa = { stage: 'done', at: 0 };
    return publish(engine);
  }
  if (qa.stage === 'idle') {
    if (ask !== 'quarter') {
      const res = grantTestTreehouse(slice, qaSpot);
      if (res.ok) {
        slice = res.slice;
        engine.save?.();
        engine.toast?.(TREEHOUSE_TEXT.granted, 3000);
      }
      engine.query?.('treehouseFurnish', { place: ask === 'furnished' }, engine);
    }
    blockStreet(qaSpot.street);
    qa = { stage: 'travel', at: now + 300 };
    return publish(engine);
  }
  if (qa.stage === 'travel') {
    if (engine.homeContext?.().inHome) {
      engine.homeTravel?.('return');
      qa = { stage: 'travel', at: now + 2500 };
      return;
    }
    const there = ask === 'quarter' ? goToSignpost(engine) : goToPorch(engine);
    if (!there) {
      qa = { stage: 'travel', at: now + 1500 };
      return;
    }
    qa = { stage: ask === 'inside' || ask === 'furnished' ? 'enter' : 'done', at: now + 600 };
    return publish(engine);
  }
  if (qa.stage === 'enter') {
    enterTreehouse(engine);
    qa = { stage: 'done', at: 0 };
    publish(engine);
  }
}

/* ------------------------------------------------------------------ */
/* The feature                                                         */
/* ------------------------------------------------------------------ */

export const treehouseFeature = {
  id: TREEHOUSE_FEATURE_ID,

  /** #1749: how many treehouses you hold (features/homes-feature.js: a cabinet and a trophy case for each). */
  treehouseCount() {
    return treeHoldings.length || (slice.held ? 1 : 0);
  },

  init(engine) {
    ask = treehouseQaAsk(engine?.param?.('qa'), engine?.mode);
    qaSpot = treehouseQaSpot(engine?.param?.('qa'));
    qa = { stage: 'idle', at: 0 };
    publish(engine);
    exposeQA('groddleTreehouse', {
      buy: (lot) => buy(engine, Number(lot)),
      offer: (lot) => offer(engine, Number(lot)),
      sell: () => sell(engine),
      listing: () => currentListing(engine),
      ask: () => askListing(engine),
      refresh: () => refresh(engine),
      name: (show) => setNameShown(engine, show !== false),
      // Lane treestyle: pick a style (gf01..gf06), and open or shut Change your treehouse.
      style: (st) => setTreeStyle(engine, String(st || '')),
      picker: (open = true) => (open ? openStylePicker(engine) : closeTreehousePicker()),
      // #1060 QA: the solo plank's name (solo has no character name; "" puts "You" back).
      soloName: (n) => { qaName = String(n || '').slice(0, 40); if (engine.street) drawLots(engine.street, engine); return qaName; },
      // QA (a local host): a block answer as the site sends it ({ lots: [{ lot, owner, showName, banner }] }) for the block shown, solo too.
      block: (answer) => { const tsid = engine.street?.tsid; if (!treehouseBlockOf(tsid)) return false; takeAnswer(engine, { lots: answer?.lots }, tsid); drawLots(engine.street, engine); return true; },
      get held() { return slice.held ? { ...slice.held } : null; },
    });
  },

  save() {
    return treehouseSliceSave(slice);
  },

  restore(saved, engine) {
    slice = normalizeTreehouseSlice(saved);
    // A test treehouse never goes online: the site's word is the only one there.
    if (multiplayer(engine) && slice.held?.qa) slice = { ...slice, held: null };
    if (slice.held) blockStreet(slice.held.street);
    publish(engine);
  },

  /** I704 on a porch (features/garden-gnome-feature.js): this block's doors, yours, and the gnomes by others', as an apartment floor's (quarter-feature hallGnomes). */
  hallGnomes(engine) {
    const street = engine.street;
    if (!treehouseBlockOf(street?.tsid) || !hallDoorsOf(street).length) return null;
    if (multiplayer(engine) && ownersFor !== body(street.tsid)) return { street, mine: null, others: [] };
    const rows = hallDoorsOf(street).map((d) => [d.lot, ownerOf(engine, street, d.lot)]);
    return {
      street,
      mine: rows.filter(([, who]) => who === 'mine').map(([lot]) => lot),
      others: rows.filter(([, who]) => who && who !== 'mine' && who.gnome).map(([lot, who]) => ({ lot, owner: who.id, name: who.hidden || !who.showName ? '' : who.name, gnome: who.gnome })),
    };
  },

  /** A reload saved on round 2's one street: its lots are the 1100 block's. */
  reloadLocation(loc) {
    if (!loc || !sameStreet(loc.tsid, LEGACY_TREEHOUSE_TSID)) return null;
    return { tsid: TREEHOUSE_BLOCKS[0].tsid, x: loc.x, y: loc.y };
  },

  enterGate(tsid) {
    if (!sameStreet(tsid, LEGACY_TREEHOUSE_TSID)) return null;
    return { tsid: TREEHOUSE_BLOCKS[0].tsid };
  },

  onStreetEnter(street, engine) {
    if (shortcutReturn && !abodeReturnStillValid(shortcutReturn, street?.tsid, { interiorTsid: HOME_TREEHOUSE_TSID, sameBlock: sameStreet })) {
      shortcutReturn = null;
    }
    if (treehouseBlockOf(street?.tsid) && multiplayer(engine)) {
      // The owners and the listing, then the doors again.
      treeSlots = null;
      refresh(engine);
      askListing(engine);
    }
    drawLots(street, engine);
  },

  onStreetClear(engine) {
    generation += 1;
    // Lane treestyle: the window is for your lot here; leaving the block shuts it.
    if (treehousePickerOpen()) closeTreehousePicker();
    clearViews(engine);
  },

  onTick(_dtMs, now, engine) {
    qaStep(engine, now);
    if (multiplayer(engine) && engine.started) askHeld(engine);
  },

  verbsFor(target, engine) {
    if (target?.classId !== DOOR_CLASS) return null;
    const v = (id, label, tooltip, primary = false) => ({ id, label, tooltip, enabled: true, reason: '', primary, durationMs: 0, energy: 0 });
    const s = target.state || {};
    if (s.owned) {
      const mine = treeAtDoor(engine, s.lot) || slice.held;
      const shown = mine?.showName !== false;
      return [
        v('treehouse_enter', TREEHOUSE_TEXT.enterVerb, TREEHOUSE_TEXT.enterTip, true),
        v('treehouse_name', shown ? TREEHOUSE_TEXT.hideName : TREEHOUSE_TEXT.showName, shown ? TREEHOUSE_TEXT.hideName : TREEHOUSE_TEXT.showName),
        v('treehouse_style', TREEHOUSE_TEXT.styleVerb, TREEHOUSE_TEXT.styleTip),
        // Ours (js/door-access.js): who may come into this treehouse; each has its own setting.
        ...[doorAccessVerb(engine, placeName('treehouse', mine?.room), target)].filter(Boolean),
        // #1123: last, red and set apart (danger), never next to Enter.
        { ...v('treehouse_sell', TREEHOUSE_TEXT.sellVerb, TREEHOUSE_TEXT.sellTip(mine?.paid || 0)), danger: true },
      ];
    }
    if (s.other && multiplayer(engine)) {
      // A visit (neighbours-mp-feature visitTreehouse): Go inside with a key to this treehouse, else knock.
      const verbs = engine.query?.('treehouseDoorVerbs', { ...s.owner, room: owners.get(s.lot)?.room, key: owners.get(s.lot)?.key }, engine);
      if (Array.isArray(verbs) && verbs.length) return verbs;
      return [v('treehouse_knock', TREEHOUSE_TEXT.knockVerb, TREEHOUSE_TEXT.visitTip(s.owner?.name || 'Someone'), true)];
    }
    if (s.sale) {
      const price = lotPriceHere(engine, s.lot);
      // #1732: the row says why before a click, as a lot's and an apartment's do (still being asked: the click asks).
      const why = buyWhy(engine, s.lot);
      const shut = Boolean(why) && why !== 'checking';
      return [{ ...v('treehouse_buy', TREEHOUSE_TEXT.buyVerb, TREEHOUSE_TEXT.buyTip(price), true), enabled: !shut, reason: shut ? whyText(why, price, engine) || TREEHOUSE_TEXT.notTodayLine : '' },
        ...movesTo(engine, s.lot).map((m) => ({ ...v(`treehouse_move:${m.from.street}:${m.from.lot}`, MOVE_TEXT.verb(m.several ? m.label : ''), MOVE_TEXT.tip(m.label, m.cost)), enabled: !m.why && !pending, reason: moveRefusal(engine, m) })),
        ...[why === 'closed' ? null : engine.query?.('lookInsideVerb', engine.street?.tsid, s.lot)].filter(Boolean),
        v('treehouse_look', 'look', TREEHOUSE_TEXT.saleTip)];
    }
    return [v('treehouse_look', 'look', s.soon ? TREEHOUSE_TEXT.soonTip : TREEHOUSE_TEXT.forSaleTip, true)];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== DOOR_CLASS) return false;
    const s = target.state || {};
    if (String(verbId).startsWith('treehouse_move:')) {
      const [, fromStreet, fromLot] = verbId.split(':');
      askMove(engine, s.lot, fromStreet, Number(fromLot));
      return true;
    }
    switch (verbId) {
      case 'treehouse_enter': enterTreehouse(engine, s.lot); return true;
      case 'treehouse_sell': askSell(engine, s.lot); return true;
      case 'treehouse_name': setNameShown(engine, useDoor(engine, s.lot)?.showName === false); return true;
      case 'treehouse_style': useDoor(engine, s.lot); openStylePicker(engine); return true;
      case 'look_inside': engine.query?.('lookInside', engine.street?.tsid, s.lot, engine); return true;
      case 'treehouse_buy': offer(engine, s.lot); return true;
      case 'treehouse_knock':
      case 'treehouse_inside':
        engine.query?.('visitTreehouse', { owner: s.owner, lot: s.lot, street: engine.street?.tsid, inside: verbId === 'treehouse_inside', roomNo: cleanRoomNo(owners.get(s.lot)?.room) }, engine);
        return true;
      case 'treehouse_look': tell(engine, s.sale ? TREEHOUSE_TEXT.saleTip : s.soon ? TREEHOUSE_TEXT.soonLine : TREEHOUSE_TEXT.notTodayLine, 3000); return true;
      default: return false;
    }
  },

  /**
   * Lane treehome1206 (three homes): the Home window's and the Map's treehouse card, once you have a home
   * street and hold a treehouse: { label, sub, style, sprite, tip }, or null.
   */
  /** I1328: features/home-swap-feature.js: homes changed hands at the site: your treehouse, and the block you stand on, are asked for again. */
  treehousesSwapped(engine) {
    heldAt = 0;
    if (treehouseBlockOf(engine.street?.tsid)) refresh(engine);
    else askHeld(engine);
    return true;
  },

  treehouseShortcut(engine) {
    const h = slice.held;
    if (!h || engine?.homeContext?.()?.owned !== true) return null;
    const st = TREEHOUSE_STYLES[h.style] || TREEHOUSE_STYLES.gf02;
    return { street: h.street, lot: h.lot, label: treehouseLotName(h.lot, h.street), sub: TREEHOUSE_TEXT.yourTreehouse, style: st.id, sprite: st.sprite, tip: TREEHOUSE_TEXT.shortcutTip(treehouseLotName(h.lot, h.street)) };
  },

  /**
   * The trip there: Teleport home's checks first (its refusals, in its words), then to your treehouse's
   * porch on its block. True once under way, false when refused, null with no treehouse.
   */
  treehouseShortcutGo(engine) {
    const h = slice.held;
    if (!h) return null;
    if (engine?.homeContext?.()?.owned !== true) return false;
    const blocked = engine.homeTripBlock?.();
    if (blocked) {
      engine.toast?.(blocked.msg);
      return false;
    }
    const prevReturn = shortcutReturn;
    const origin = snapshotAbodeOrigin(engine, {
      current: abodeReturnStillValid(shortcutReturn, engine?.streetTsid || engine?.street?.tsid, { interiorTsid: HOME_TREEHOUSE_TSID, sameBlock: sameStreet }) ? shortcutReturn : null,
      targetBlock: h.street,
      sameBlock: sameStreet,
    });
    shortcutReturn = origin ? { ...origin, block: h.street, placeLabel: treehouseLotName(h.lot, h.street) } : null;
    const street = streets.get(h.street) || blockStreet(h.street);
    const go = (st) => {
      const spot = st && lotDoorSpot(st, h.lot);
      if (!spot) { shortcutReturn = prevReturn; return; }
      Promise.resolve(tripTo(engine, h.street, spot)).then((ok) => {
        if (ok === false) shortcutReturn = prevReturn;
      });
    };
    if (street) go(street);
    else loadStreetData(h.street).then(go, () => { shortcutReturn = prevReturn; });
    return true;
  },

  /** I502 (W13): the Home window's Teleport for one of several treehouses ({ street, lot }), to its porch. */
  async treehouseGoTo(h, engine) {
    if (!h?.street || !(Number(h.lot) > 0)) return false;
    let street = streets.get(h.street) || blockStreet(h.street);
    if (!street) street = await loadStreetData(h.street).catch(() => null);
    const spot = street && lotDoorSpot(street, Number(h.lot));
    if (!spot) return false;
    const prevReturn = shortcutReturn;
    const origin = snapshotAbodeOrigin(engine, {
      current: abodeReturnStillValid(shortcutReturn, engine?.streetTsid || engine?.street?.tsid, { interiorTsid: HOME_TREEHOUSE_TSID, sameBlock: sameStreet }) ? shortcutReturn : null,
      targetBlock: h.street,
      sameBlock: sameStreet,
    });
    shortcutReturn = origin ? { ...origin, block: h.street, placeLabel: treehouseLotName(Number(h.lot), h.street) } : null;
    const ok = (await tripTo(engine, h.street, spot)) !== false;
    if (!ok) shortcutReturn = prevReturn;
    return ok;
  },

  /** #1691: preserve saved Ur origin when going Home or hopping places from a shortcut-visited treehouse. */
  placeReturnTo(engine) {
    const tsid = engine?.streetTsid || engine?.street?.tsid || '';
    if (!abodeReturnStillValid(shortcutReturn, tsid, { interiorTsid: HOME_TREEHOUSE_TSID, sameBlock: sameStreet })) return null;
    return { tsid: shortcutReturn.tsid, label: shortcutReturn.label, hubName: shortcutReturn.hubName, x: shortcutReturn.x, y: shortcutReturn.y };
  },

  /** #1691: Map Shortcuts and Home panel Return to Ur from a shortcut-visited treehouse (porch or inside). */
  abodeReturnWay(engine) {
    const tsid = engine?.streetTsid || engine?.street?.tsid || '';
    if (!abodeReturnStillValid(shortcutReturn, tsid, { interiorTsid: HOME_TREEHOUSE_TSID, sameBlock: sameStreet })) return null;
    const dst = { ...shortcutReturn };
    return {
      tsid: dst.tsid,
      label: dst.label || dst.tsid,
      hubName: dst.hubName || '',
      placeLabel: dst.placeLabel || 'Your treehouse',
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

  /** I502 (W13): the Home window's Sell for one of several treehouses, the porch's own question (you are on its block). */
  treehouseAskSell(lot, engine) {
    const n = Number(lot) || 0;
    const here = (h) => h && h.lot === n && sameStreet(h.street, engine.street?.tsid);
    // Only the treehouse named: askSell falls back to the one you hold, never a different one here.
    if (!treeHoldings.some(here) && !here(slice.held)) return tell(engine, TREEHOUSE_TEXT.none);
    return askSell(engine, n);
  },

  /** homes-feature, game.js and the Home window: the treehouse you hold ({ street, lot, style, ... }), or null. */
  treehouseHeld() {
    return slice.held ? { ...slice.held } : null;
  },

  /** The day's listing as words for the Groddle Gazette (phase 2) and tests: { day, listed, sold, endsAt } or null. */
  /**
   * #1060: game.js's phone camera: the world y to keep over the pack row while you stand on a porch whose lot has
   * a name plank (the board's lowest point, its slant counted), else null.
   */
  cameraKeepOver(engine) {
    const p = engine?.player;
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    for (const v of views) {
      if (!v.plank || v.plank.destroyed || !v.porch) continue;
      if (p.x < v.porch.l || p.x > v.porch.r || p.y > v.porch.under) continue;
      const slant = Math.abs(Math.sin(Number(v.plank.textAngle) || 0)) * (v.plank.boardW / 2);
      return v.plank.y + v.plank.boardH / 2 + slant;
    }
    return null;
  },

  /** features/places-signpost-feature.js: where a board hangs under a lot's name plank, or its porch without one: { x, y, turn }, null until drawn. */
  placesHangAt(lot) {
    return views.find((v) => v.lot === lot)?.hang || null;
  },

  treehouseListing(engine) {
    return currentListing(engine);
  },

  /** features/gazette-feature.js: the quarters closed now (their parent street still being built), in order. */
  treehouseClosedQuarters(engine) {
    return closedQuarters(engine);
  },

  /**
   * Austin 2026-12-09: no way onto a closed quarter's block (a teleport, following someone, its parent's QUARTER
   * signpost), as Glitch refused every way onto a street still being built (players/inc_teleportation.js 219-223).
   * A trip home, and your own treehouse's block, are never refused (ticket 50: nothing cuts you off from home).
   */
  travelGate(tsid, engine, meta = {}) {
    if (!treehouseBlockOf(tsid)) return null;
    return closedQuarterGate(tsid, worldLocked(engine), { via: meta?.via, own: (t) => Boolean((slice.held && sameStreet(slice.held.street, t)) || treeHoldings.some((x) => sameStreet(x.street, t))) });
  },

  /**
   * The Map's line for a closed quarter's block (game.js openMapStreetMenu, routes): its parent street's own words
   * (street-jobs-feature: which board builds it), or the quarter's.
   */
  streetUnderConstruction(tsid, engine) {
    if (!treehouseBlockOf(tsid)) return null;
    return closedQuarterLine(tsid, worldLocked(engine), (parent) => engine?.query?.('streetUnderConstruction', parent, engine));
  },

  /** homes-feature prepareHomePlace: the held treehouse's door spot, for returning after a refused join. */
  treehouseDoorSpot() {
    if (!slice.held?.street) return null;
    const q = treehouseQuarterOf(slice.held.street) || TREEHOUSE_QUARTER;
    return { street: slice.held.street, lot: slice.held.lot, room: slice.held.room || 0, x: Math.round(Number(slice.held.x) || 520), label: treehouseLotName(slice.held.lot, slice.held.street) || q.label };
  },

  /** features/gazette-feature.js: ask the realtime server for today's listing (online; it answers treehouse_listing). */
  treehouseAskListing(engine) {
    return multiplayer(engine) ? askListing(engine) : null;
  },
};

/** Buy a lot on the block you stand on (no dialogue) and sell yours back: the QA handle and tests. */
export { buy as buyTreehouse, sell as sellTreehouse };

/** Lane treestyle: pick a style for your treehouse (no window): the QA handle and tests. */
export { setTreeStyle as setTreehouseStyle };

/** Tests: the feature's state put back to a fresh load. */
export function resetTreehouseForTests() {
  slice = normalizeTreehouseSlice(null);
  ask = null;
  qa = { stage: 'idle', at: 0 };
  views = [];
  generation = 0;
  qaName = '';
  streets.clear();
  owners = new Map();
  ownersFor = '';
  listing = null;
  if (online) for (const f of online.off) f();
  online = null;
  pending = '';
  heldAt = 0;
  heldAsking = null;
  last = '';
  treeHoldings = [];
  treeSlots = null;
  shortcutReturn = null;
}

/** Tests: a block street JSON known to the feature (the loader's fetch skipped). */
export function _treehouseStreetForTests(street) {
  if (street?.tsid) streets.set(street.tsid, street);
}

/** Tests: the online state. */
export const _treehouseState = () => ({ slice, owners, ownersFor, listing, pending, online });
export { ensureOnline as _treehouseOnline };
