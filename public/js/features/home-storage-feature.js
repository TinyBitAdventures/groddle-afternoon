/**
 * Storage in a house (ticket 51, register G404): cabinets and the Storage
 * Display Box, in play (Decoration Mode keeps its own Display button). The
 * rules, the words and their sources are js/home-storage.js; the windows are
 * js/ui/storage-windows.js.
 *
 * - A cabinet (bag_furniture_cabinet_base): open shows its grid. Pack stacks
 *   drag onto a slot ("Move Here"), a slot's stack drags back onto the pack
 *   or to another slot, a slot's click has Take out, and the pack's menu has
 *   Put in <cabinet> while one is open. canContain refuses contraband,
 *   elements, trophies, furniture, what can't leave the pack and no_bag; tools
 *   keep their wear. It can't be picked up or sold until it is empty. Its
 *   slots are saved on its row with the house (js/home-decor.js).
 * - A Storage Display Box (bag_furniture_sdb): set selling price / edit /
 *   stop selling, remove (how many), deposit (which item, how many), collect
 *   currants; a visitor's purchase opens its store (the count, "Buy: N for
 *   X"). The price (sdb_cost) stands on a selling box on a white sign
 *   (js/shop-signs.js, I1217), and the owner sees a pile of currants on a box
 *   with income (sdb_collect). A box that sold out shows faintly what it sold
 *   (js/home-storage.js sdbSoldOut), to everyone, until something goes in again.
 *
 * Solo: the owner stocks and prices; nobody buys (there are no other players
 * and the source had no NPC buyers), so collect stays at "There's nothing to
 * collect."
 *
 * Multiplayer (engine.mode and the realtime client): the site keeps prices
 * and income (src/LedgerBoxes.php). A visitor in the house buys through the
 * realtime server (home_boxes.go sdb_buy), which checks they stand in the
 * house and the owner does not block them; the site reads the price and the
 * stock from the stored box, cuts the count to the stock, moves the currants
 * and the things in the ledger at once and keeps the currants on the box. A
 * key-holder (players/inc_acl_keys.js) opens the owner's cabinets the same
 * way (cabinet_move). Every purchase and move has its own op id, applied once
 * through the trade slice (ledgerReceipt); one the answer never came back for
 * is asked again on the next connect. The owner, online or when they next
 * load, applies their side of each (the box loses what was bought, the
 * cabinet the stack: applyOwnerOp), and collects the box's currants later.
 *
 * QA: window.groddleHomeStorage: state(), act(uid, verbId), hover(uid), open(uid),
 * put(cls, n, slot), take(slot, n), buy(n), price(uid, p), standNear(uid);
 * canvas data hstWhere (own | visit:<owner> | ''), hstBoxes
 * (uid:class:count:price:selling, ';'), hstCabinet (uid:used/capacity of the
 * open one), hstLast.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { itemName } from '../item-names.js?v=02574403';
import { MAKE_IT_YOURS_EVENTS, makeItYoursStep } from '../make-it-yours-quest.js?v=88ef7cd2';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { questHoldReason } from '../keepsakes.js?v=71c1b6d2';
import { priceText } from '../price.js?v=35cd2331';
import { announceCharacterChanged, characterHeaders, characterOf, isCharacterChanged } from '../character-guard.js?v=510034a7';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, removeItem } from '../inventory.js?v=f2b875a0';
import { keptWhy } from '../kept-items.js?v=bbd9c621';
import { displayKeepsCopies, displayKeepsWords, displayQuestReward, displayRefusal, furnitureDef, furnitureSize, isFurniture, pieceArt } from '../home-decor.js?v=17036bfa';
import { copyNote } from '../copy-picks.js?v=14db10cf';
import { arrivedCopies, boxLoses, leavingStack, ownCopiesBack, soldCopiesLeaveLast } from '../box-copies.js?v=de1f9086';
import { pieceLabel } from '../furniture-upgrades.js?v=b26877b1';
import { animateStyleImg } from '../furniture-anim-img.js?v=119062cd';
import { isLoaded, onArrives, textureFromUrl } from '../textures.js?v=11bd5173';
import { BAG_SORTS, ownBagLabel, sortTakes, stackMaxOf, isBagClass } from '../pack-slots.js?v=0b3145e8';
import { ELEMENT_CLASSES, NO_BAG_CLASSES, NO_SLOT_CLASSES } from '../pack-slots-data.js?v=f8e7a16b';
import { TOOL_CONDITION_CATALOG, copyMeterNote, copyTag, copyTagKind, copyTags, keepsOnlyLook, pickToolCopies, plainCopies, plainCopiesLast, receiveToolCopy, setCopyTag, takeToolCopy } from '../tools.js?v=ea13537f';
import { draggedStack, takeDragged } from '../drag-stack.js?v=662f6240';
import { scriptFromTag, scriptLabel } from '../teleportation.js?v=4f24ffa9';
import { placeName } from '../home-rooms.js?v=6bb87bd6';
import { insideQuery, possessive, readVisitScene } from '../neighbours-mp.js?v=f4321834';
import { homesFeature } from './homes-feature.js?v=1490434b';
import { pieceSentOn } from '../home-piece-floor.js?v=100785a2';
import { saveStore, savedThrough } from '../save-store.js?v=26cb01ad';
import {
  SDB_PRICE_MAX,
  STORAGE_TEXT as T,
  applyOwnerOp,
  boxPlaceOf,
  boxSiteUid,
  houseKeyOpens,
  cabinetDef,
  cabinetMove,
  cabinetPut,
  cabinetRefusal,
  cabinetRoom,
  cabinetSort,
  cabinetStackUp,
  cabinetTake,
  cabinetVerbs,
  addDisplayCopies,
  addDisplayTags,
  displayTags,
  isCabinetClass,
  isFoodOnlyCabinet,
  isSdbClass,
  isStorageClass,
  newOpId,
  normalizeContents,
  parseSdbKeep,
  parseSdbPrice,
  slotHoldsBag,
  sdbBuyMax,
  sdbCheckEmpty,
  sdbKept,
  sdbQuote,
  sdbSelling,
  sdbUntradeable,
  sdbStoreItem,
  putAwayRows,
  sdbVerbs,
  setSdbPrice,
  slotsUsed,
  takeDisplayStack,
} from '../home-storage.js?v=75a53827';
import {
  CASE_ICON,
  OLD_STORAGE_TEXT,
  caseMove,
  casePut,
  caseSlots,
  caseTake,
  caseTrophySpot,
  isTrophyCaseClass,
  normalizeCaseTrophies,
  privateTrophies,
} from '../old-house-storage.js?v=471a0bff';
import { ESTATE_CLOSET_TEXT, isEstateCloset } from '../estate-closet.js?v=9be9b798';
import {
  closeStorageWindow,
  openCabinetWindow,
  openTrophyCaseWindow,
  openCountDialog,
  openListDialog,
  openPutAwayDialog,
  openPickDialog,
  openPriceDialog,
  openStoreDialog,
  storageWindowKind,
} from '../ui/storage-windows.js?v=869a5b7c';
import { packAimAt } from '../ui/pack-aim.js?v=88cd6659';
import { sdbHoverLabel } from '../enter-chooser.js?v=2810e946';
import { BAG_LOOK_TEXT, bagLookView, canLookInCabinetSlot } from '../bag-look.js?v=933fec04';
import { anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { TROPHY_CASE_OPEN } from '../trophy-case-open.js?v=5fdec0e3';
import { caseLookOf } from '../trophy-case-styles.js?v=e411193a';
import { createShopSign } from '../shop-signs.js?v=1d269fc8';
import { askHome } from '../home-route.js?v=c847a705';
import { BAG_NOT_FOUND, noteBagAction } from '../bag-trail.js?v=fe9c0e14';
import { GIFT_WRAPPED } from '../gifts.js?v=47a936a7';
import { copyIcon } from '../books.js?v=730647c1';
import { RARE_ICONS, ensureRareItems } from '../quest-rooms/penalty.js?v=187504e5';
import { BOX_SLIP_MAX, boxSlip, reportBoxSlip } from '../box-slip.js?v=ca440dc1';
import { openReportView } from '../note-view.js?v=2c43f4c5';
import { redrawnTarget } from '../redrawn-target.js?v=73ac5b9f';

export const HOME_STORAGE_ID = 'home-storage';
export const CLASS_STORAGE = 'home_storage';
const PILE_ART = 'assets/sprites/street-jobs/pile_of_currants.webp';
const BIG_SPENDERS = [[1009, 'big_spender'], [2003, 'el_big_spenderino'], [5003, 'moneybags_magoo']];
const PENDING_KEEP = 24;
const RESEND_AFTER_MS = 4000;

let engineRef = null;
/** Drawn here now: uid -> { target, box, tag, coin, row, owner }. */
let drawn = new Map();
let drawnKey = '';
/** The house I visit now: { owner, name, key, roomX, pieces, data } (multiplayer). */
let visit = null;
/** The window open now: { kind: 'cabinet'|'store', uid, owner, handle }. */
let win = null;
/** My own boxes as the site has them (multiplayer): uid -> { price, selling, income, stock }. */
let ownBoxes = new Map();
let ownLoadedAt = 0;
let ownLoading = false;
/** My purchases and key-holder moves the server has not answered: [{ t, op, ...frame, at }]. */
let pending = [];
let client = null;
let wired = false;
let last = '';

const mp = (engine) => engine?.mode === 'multiplayer' && Boolean(engine.query?.('realtimeClient'));
/** A piece this feature draws: a cabinet, a box, or (G683) a 2011 trophy case. */
const isFeaturePiece = (cls) => isStorageClass(cls) || isTrophyCaseClass(cls);

function labelOf(cls) {
  return ITEM_CATALOG[cls]?.label || furnitureDef(cls)?.label || itemName(cls);
}
function pluralOf(cls) {
  return ITEM_CATALOG[cls]?.label || !furnitureDef(cls)?.label ? itemName(cls, 2) : `${labelOf(cls)}s`;
}
function iconOf(cls) {
  return RARE_ICONS[cls] || ITEM_CATALOG[cls]?.icon || itemIcon(cls);
}
const stackmax = (cls) => stackMaxOf(cls, ITEM_CATALOG);

/**
 * What the remake knows of a class for canContain. #1094: a wrapped Gift Box goes in whole, as Glitch's
 * cabinet took it (canContain 437-444): its copy carries the box's id into the slot (js/tools.js tags) and
 * what is inside stays the box's (features/gifts-feature.js). A display box refuses it (home-decor.js
 * displayRefusal: a bag).
 */
export function metaOf(cls, engine = engineRef) {
  const tags = ITEM_CATALOG[cls]?.tags || [];
  // Glitch's cabinet took its quest items (bag_furniture_cabinet.js canContain 437-444 has no quest-item
  // test; #1106 the Ancestral Paperweight, then every one): `held` says so while a quest may still want
  // one from the pack (js/keepsakes.js QUEST_ITEM_HOLDS). `questItem` keeps the display box's rule.
  const held = questHoldReason(cls, engine?.questState, ITEM_CATALOG[cls]?.label || '');
  // W14 / #1682: bag_greeter_badge has no takeable include (bag_furniture_cabinet.js:441) so keep it
  // out of cabinets; greeter_twig IS takeable in Glitch and allowed in cabinets (giveTwigBack checks storedCount).
  const noCabinet = cls === 'bag_greeter_badge';
  return { element: ELEMENT_CLASSES.has(cls), noSlot: NO_SLOT_CLASSES.has(cls) || isFurniture(cls), blocked: tags.includes('no_drop'), questItem: tags.includes('quest-item'), held, noBag: NO_BAG_CLASSES.has(cls), noCabinet };
}
const isTool = (cls) => Boolean(TOOL_CONDITION_CATALOG[cls]);
/**
 * For a display box: may not leave the pack (drop_ok_code's takeable_drop_conditions: a quest item,
 * no_drop), unless it is a quest's reward and that quest is done (#996, the Ancestral Paperweight).
 * #1091 (Austin 2026-12-08): elements go in, as before v0.98.0 (ours: Glitch refused them; inventions sdb-elements).
 */
const displayBlocked = (engine, cls) => {
  const meta = metaOf(cls, engine);
  return (meta.blocked || meta.questItem) && !displayQuestReward(cls, engine?.questState?.completed);
};

/** What displayRefusal needs to know of `n` copies of a class from the pack. */
const boxMeta = (engine, cls, n = 1) => ({ bag: isBagClass(cls), blocked: displayBlocked(engine, cls), loses: boxLoses(engine, cls, n) });

/** #1055: what tells each copy in a box apart, oldest first ('' each for a box of plain things). */
export function boxCopyWords(cls, points, tags) {
  const k = Math.max(Array.isArray(points) ? points.length : 0, Array.isArray(tags) ? tags.length : 0);
  return Array.from({ length: k }, (_, i) => (copyTagKind(cls) && TOOL_CONDITION_CATALOG[cls] ? copyNote(cls, points?.[i] ?? null, tags?.[i] ?? null) || boxCopyNote(cls, points?.[i] ?? null) : boxCopyNote(cls, points?.[i] ?? null)));
}

/**
 * #922: what one tool in a box says of itself, as its pack card does ("Condition 80/100", "Uses 3/5",
 * "Fireflies 2/7"; js/tools.js copyMeterNote), for points `r` (null: a new one). '' with no meter.
 */
export function boxCopyNote(cls, r) {
  const def = TOOL_CONDITION_CATALOG[cls];
  if (!def || def.noMeter) return '';
  const remaining = r == null ? (def.contents ? Math.max(0, Math.floor(Number(def.empty) || 0)) : def.capacity) : Math.max(0, Math.min(def.capacity, Math.floor(Number(r) || 0)));
  const cond = { tracked: true, remaining, capacity: def.capacity, broken: !def.contents && remaining <= 0 };
  return copyMeterNote(cls, cond) || `${cond.broken ? 'Broken' : 'Condition'} ${remaining}/${def.capacity}`;
}

function notice(engine, text, ms = 3600) {
  if (!text) return;
  last = text;
  engine.toast?.(text, ms);
  engine.pushActivity?.(text);
  publish(engine);
}

// ~~ Where am I ~~

/**
 * 'own' (inside my own house or Tower, any floor), 'visit' (inside someone's house or on a floor of
 * their Tower, multiplayer), or ''.
 */
function where(engine) {
  // A visit's boxes and cabinets are the house's ground floor's (the site's LedgerBoxes, the server's
  // home_boxes.go); Find Sellers (Austin 2026-11-29): and a Tower floor's boxes, open to everyone.
  const vs = visit ? readVisitScene(engine.streetTsid) : null;
  // Apartment keys (2026-11-30): and the owner's apartment, whose cabinets its key-holders open.
  if (visit?.apartment) return vs?.owner === visit.owner && vs.room === 'apartment' && (vs.floor || 0) === (visit.roomNo || 0) ? 'visit' : '';
  // Treehouses online (2026-12-06): and the owner's treehouse, whose cabinets its key-holders open.
  // And a model home or extra Quarter lot of theirs, that one by its number, whose cabinets its own key-holders open.
  if (visit?.model) return vs?.owner === visit.owner && vs.room === 'model' && vs.floor === visit.roomNo ? 'visit' : '';
  if (visit?.lot) return vs?.owner === visit.owner && vs.room === 'lot' && vs.floor === visit.roomNo ? 'visit' : '';
  if (visit?.treehouse) return vs?.owner === visit.owner && vs.room === 'treehouse' && (vs.floor || 0) === (visit.roomNo || 0) ? 'visit' : '';
  if (visit && vs?.owner === visit.owner && ((visit.tower == null && vs.room === 'interior' && !vs.floor) || (visit.tower != null && vs.room === 'tower' && vs.floor === visit.tower))) return 'visit';
  if (!engine.homeContext?.()?.inHome) return '';
  const st = homesFeature._state?.();
  if (st?.scene?.room !== 'interior' || st.scene.construction) return '';
  return 'own';
}

/** A visited room whose storage the visitor reaches: the house's ground floor, or a built Tower floor (not the one going up). */
function visitPlace(info) {
  if (info?.room === 'apartment' || info?.room === 'treehouse') return true;
  if (info?.room === 'model') return placeName('model', info.roomNo) !== '';
  if (info?.room === 'lot') return placeName('lot', info.roomNo) !== '';
  if (info?.room === 'interior') return !(Number(info.floor) > 0);
  return info?.room === 'tower' && info.construction !== true && Number.isInteger(Number(info.floor)) && Number(info.floor) >= 0;
}

function ownState() {
  const st = homesFeature._state?.();
  const ground = Boolean(st?.decor && st.decor === st.houseDecor);
  // A Tower floor the owner stands on (homes-feature towerFloorScene), not the one going up.
  const tower = st?.scene?.tower != null && !st.scene.construction && Number.isInteger(Number(st.scene.tower)) ? Number(st.scene.tower) : null;
  // shared: the boxes here sell to others online (the house's ground floor, a Tower floor).
  return { decor: st?.decor, ground, tower, shared: ground || tower != null, roomX: st?.scene?.background?.houseX || 0, roomY: st?.scene?.background?.houseY || 0, mode: st?.mode || null };
}

/** My box's uid at the site and the server (home-storage.js boxSiteUid). */
const ownUid = (id) => boxSiteUid(id, ownState().tower);
/** A visited box's uid at the site and the server, and back from theirs to the piece here (-1: not this room's). */
const visitUid = (id) => boxSiteUid(id, visit?.tower ?? null, { apartment: visit?.apartment === true, treehouse: visit?.treehouse === true, room: visit?.roomNo || 0, place: visitHome() });
/** The visited model home or extra Quarter lot's place name ('model:1', 'lot:1'), '' in any other home. */
const visitHome = () => (visit?.model ? placeName('model', visit.roomNo) : visit?.lot ? placeName('lot', visit.roomNo) : '');
function visitLocal(uid) {
  const p = boxPlaceOf(uid);
  return p.tower === (visit?.tower ?? null) && p.apartment === (visit?.apartment === true) && p.treehouse === (visit?.treehouse === true) && (p.model === true) === (visit?.model === true) && (p.lot === true) === (visit?.lot === true) && (p.room || 0) === (visit?.roomNo || 0) ? p.id : -1;
}

function ownRow(uid) {
  return ownState().decor?.placed?.find((p) => p.id === Number(uid)) || null;
}

/** The rows drawn here, with where they stand in world x. */
function rowsHere(engine) {
  const w = where(engine);
  if (w === 'own') {
    const s = ownState();
    return (s.decor?.placed || []).filter((p) => isFeaturePiece(p.classTsid)).map((p) => ({ row: p, x: s.roomX + p.x, y: s.roomY + p.y, owner: true }));
  }
  if (w === 'visit') {
    return (visit.pieces || []).map(({ item }) => item).filter((p) => isFeaturePiece(p?.classTsid)).map((p) => ({ row: p, x: visit.roomX + Number(p.x), y: (visit.roomY || 0) + Number(p.y), owner: false }));
  }
  return [];
}

// ~~ Drawing: a hit box, a price tag and the owner's currants on each piece ~~

function priceTag(engine, price) {
  const tag = createShopSign(engine.PIXI, price);
  tag.zIndex = 41;
  tag.label = 'sdb-cost';
  return tag;
}

function clearDrawn(engine) {
  for (const e of drawn.values()) {
    if (e.target) engine.unregister?.(e.target);
    else if (e.box && !e.box.destroyed) e.box.destroy({ children: true });
    for (const s of [e.tag, e.coin, ...(e.trophies || [])]) if (s && !s.destroyed) s.destroy({ children: true });
  }
  drawn = new Map();
}

function boxShown(engine, row, owner) {
  if (!isSdbClass(row.classTsid)) return null;
  if (owner) {
    if (mp(engine) && ownState().shared) {
      const b = ownBoxes.get(ownUid(row.id));
      return { selling: Boolean(b?.selling && sdbSelling({ ...row, selling: true, price: b.price })), price: b?.price || row.price || 0, income: b?.income || 0, stock: b?.stock ?? row.display?.count ?? 0, keep: b?.keep || 0, slip: b?.slip || '' };
    }
    return { selling: sdbSelling(row), price: row.price || 0, income: 0, stock: row.display?.count || 0, keep: sdbKept(row), slip: row.slip || '' };
  }
  const b = visitBox(row.id);
  return b ? { selling: b.stock > 0, price: Number(b.price) || 0, income: 0, stock: Number(b.stock) || 0, class: String(b.class || '') } : { selling: false, price: 0, income: 0, stock: 0 };
}

/**
 * #729 (G1331, Austin 2026-11-27): a display box's hover, Glitch's tip (Itemstack.as getLocationTip
 * 509-521): "12 Cherries (in a Storage Display Box)", or "Cherries selling for 5₡ (12 remaining)".
 * The count is the shared one online: a selling box's stock is the site's ledger (mine() for the
 * owner, the visit's boxes for a visitor, boxShown), a box not selling is the house's own row, which
 * the sales others made come out of (applyOwnerOps).
 */
function boxHover(engine, row, owner, name) {
  const shown = boxShown(engine, row, owner);
  const cls = row.display?.classTsid || shown?.class || '';
  // #1528: a selling box's count is what is for sale (my own box: the stack less my Keep back).
  const count = shown?.selling ? Math.max(0, shown.stock - (shown.keep || 0)) : row.display?.count || 0;
  if (!cls) return name;
  return sdbHoverLabel({ name, count, label: labelOf(cls), plural: pluralOf(cls), selling: Boolean(shown?.selling), price: priceText(shown?.price || 0), notForSale: sdbUntradeable(row), words: hoverWords(engine, row, owner, cls, shown) });
}

/**
 * #1055: the words that tell the box's copies apart, for its hover (a Cubimal's name and level, a
 * note's title...): my own box's from my save, a visited box's from the site (a selling box: the
 * visit's boxes, LedgerBoxes::shown; any other: the visit's pieces, LedgerBoxes::shownWords). [] for
 * a box of copies with no words.
 */
function hoverWords(engine, row, owner, cls, shown) {
  if (!displayKeepsWords(cls) || !TOOL_CONDITION_CATALOG[cls]) return [];
  const b = owner ? null : visitBox(row.id);
  // I595: for a visitor's selling box, trust only the site's for-sale tags (never fall back to row.display.tags,
  // which could leak kept-back or already-sold copies when the for-sale copies are unnamed); for an owner's
  // selling box with Keep back (#1528), slice to the for-sale prefix so hover names match the for-sale count.
  const limit = owner && shown?.selling && shown.keep > 0 ? Math.max(0, shown.stock - shown.keep) : null;
  const tags = b
    ? (Array.isArray(b.tags) ? b.tags.slice(0, Math.max(0, Number(b.stock) || 0)) : [])
    : (limit == null ? displayTags(row.display) || [] : (displayTags(row.display) || []).slice(0, limit));
  if (!tags.some((t) => t != null)) return [];
  const points = b ? (Array.isArray(b.points) ? b.points : []) : row.display?.points || [];
  return tags.map((t, i) => (t == null ? '' : copyNote(cls, points[i] ?? null, t))).filter(Boolean);
}

function sceneKey(engine) {
  const w = where(engine);
  if (!w) return '';
  const s = ownState();
  const rows = rowsHere(engine).map(({ row, x, y }) => {
    const b = boxShown(engine, row, w === 'own');
    return `${row.id}:${row.classTsid}:${Math.round(x)}:${Math.round(y)}:${row.upgradeId || ''}:${row.display?.count || 0}:${b ? `${b.selling}:${b.price}:${b.income}:${b.stock}` : ''}:${isTrophyCaseClass(row.classTsid) ? normalizeCaseTrophies(row.classTsid, row.trophies).join('/') : ''}`;
  });
  const sceneRef = w === 'own' ? homesFeature._state?.()?.scene : null;
  if (sceneRef && !sceneRef.__hstId) sceneRef.__hstId = Math.random().toString(36).slice(2);
  return `${w}:${engine.streetTsid}:${sceneRef?.__hstId || visit?.owner || ''}:${s.mode || ''}:${visit?.key ? 'k' : ''}|${rows.join(',')}`;
}

function draw(engine) {
  // #1581: the site's answer (loadOwn, every 30 s and after a sale) draws the boxes again, often under
  // an open menu: each piece keeps its target, so the row picked next still runs.
  const was = new Map([...drawn].map(([id, e]) => [id, e.target]));
  clearDrawn(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  const w = where(engine);
  const editing = w === 'own' && ownState().mode;
  for (const { row, x, y, owner } of rowsHere(engine)) {
    const def = furnitureDef(row.classTsid);
    if (!def) continue;
    const { w: bw, h } = furnitureSize(row.classTsid, row.upgradeId);
    const ceiling = def.slot === 'ceiling';
    const shown = boxShown(engine, row, owner);
    const e = { row, owner, target: null, box: null, tag: null, coin: null, trophies: [], x, y };
    // G683: a trophy case's trophies, on show to everyone (is_public), as placeTrophies stood them.
    if (isTrophyCaseClass(row.classTsid)) e.trophies = drawCaseTrophies(engine, row, x, y, bw, h);
    // A visitor who holds no key sees a cabinet but can't select it (isSelectable: isOwner).
    // In the apartment its key opens the cabinets (visit.key is the apartment's there); its boxes sell to nobody.
    const selectable = !editing && (owner || (isSdbClass(row.classTsid) && !visit?.apartment && !visit?.treehouse && !visit?.model) || (visit?.key && visit.tower == null));
    // G683: a trophy case only its owner arranges (bag_trophycase_base isOwner, no key).
    if (selectable && (owner || !isTrophyCaseClass(row.classTsid))) {
      const box = new PIXI.Container();
      box.x = Math.round(x);
      box.y = Math.round(y);
      box.zIndex = 13;
      const g = new PIXI.Graphics();
      g.rect(-bw / 2, ceiling ? 0 : -h, bw, h).fill({ color: 0xffffff, alpha: 0.001 });
      box.addChild(g);
      box._worldHitW = bw;
      box._worldHitH = h;
      // #712: the cyan rim traces the piece's own art in the room (homes-feature furnitureView), as
      // Glitch glowed the cabinet itself; the box is only an invisible hit box over it.
      box.rimArt = () => {
        const views = homesFeature._state?.()?.scene?.furnitureViews;
        return (views?.get(row.id) || views?.get(Number(row.id)))?.art || null;
      };
      engine.entityLayer.addChild(box);
      e.box = box;
      const name = pieceLabel(row, def.label) || def.label;
      let subtitle = owner ? 'Yours' : possessive(visit?.name || 'Someone');
      if (isCabinetClass(row.classTsid)) {
        const d = cabinetDef(row.classTsid);
        if (owner) subtitle = `${slotsUsed(row.contents)} of ${d.capacity} slots used`;
      } else if (isTrophyCaseClass(row.classTsid)) {
        subtitle = `${normalizeCaseTrophies(row.classTsid, row.trophies).filter(Boolean).length} of ${caseSlots(row.classTsid)} trophies on show`;
      } else if (shown?.selling) {
        subtitle = `${shown.stock.toLocaleString('en-US')} ${pluralOf(row.display?.classTsid || shown.class)} at ${priceText(shown.price)} each`;
      } else if (row.display?.count) subtitle = `${row.display.count.toLocaleString('en-US')} ${row.display.count === 1 ? labelOf(row.display.classTsid) : pluralOf(row.display.classTsid)}`;
      // calls1203 (Austin 2026-12-02): what may not trade (G1353) is not for sale, and its owner sees so;
      // #996: it goes in for display only, and visitors see so too.
      if (isSdbClass(row.classTsid) && sdbUntradeable(row)) subtitle += `, ${T.untradeable.toLowerCase()}`;
      // itemClass: the piece's Glitch item, so a click on a cabinet opens it (G661, js/world-context-menu.js).
      // chooserIcon (#341, G763): the box is an invisible hit box, so the Act/Enter chooser shows the
      // piece's catalog art (its upgrade's when upgraded), else its pack icon.
      const chooserIcon = pieceArt(row.classTsid, row.upgradeId)?.path || itemIcon(row.classTsid);
      // #729 (G1331): the hover names what a display box holds, read when the hover draws (boxHover).
      const hoverLabel = isSdbClass(row.classTsid) ? () => boxHover(engine, row, owner, name) : '';
      // Call 9 (OMG, Bacon!, js/snap-subjects.js displayedHogtied): what a display box shows, for the Snap.
      const display = isSdbClass(row.classTsid) ? (row.display?.count > 0 ? { classTsid: row.display.classTsid, count: row.display.count } : shown?.class && shown.stock > 0 ? { classTsid: shown.class, count: shown.stock } : null) : null;
      e.target = engine.register(redrawnTarget(was.get(row.id), { featureId: HOME_STORAGE_ID, classId: CLASS_STORAGE, label: name, subtitle, hoverLabel, sprite: box, chooserIcon, state: { uid: row.id, owner, itemClass: row.classTsid, ...(display ? { display } : {}) } }));
    }
    if (shown?.selling) {
      // sdb_cost (getExtraConfig 944-957): the sale price standing on the box, 55 px up.
      const tag = priceTag(engine, shown.price);
      tag.x = Math.round(x);
      tag.y = Math.round(y) - h;
      engine.entityLayer.addChild(tag);
      e.tag = tag;
    }
    if (owner && shown?.income > 0) {
      // sdb_collect (959-976): for the owner only, at -16, -6 from the box.
      const coin = new PIXI.Sprite(textureFromUrl(PILE_ART));
      anchorBottomCentre(coin, 'held');
      coin.width = 20;
      coin.height = 24;
      coin.x = Math.round(x) - 16;
      coin.y = Math.round(y) - 6;
      coin.zIndex = 42;
      coin.label = 'sdb-collect';
      engine.entityLayer.addChild(coin);
      e.coin = coin;
    }
    drawn.set(row.id, e);
  }
}

/**
 * LocationItemstackView.as placeTrophies 360-380: each trophy's 50 px iconic view, slot i centred at
 * i x 50 - width/2 + 41 from the case's middle and standing 7 px into its top (js/old-house-storage.js
 * caseTrophySpot). The pack icon, fitted to the 50 px box.
 */
function drawCaseTrophies(engine, row, x, y, w, h) {
  const { PIXI } = engine;
  const out = [];
  normalizeCaseTrophies(row.classTsid, row.trophies).forEach((cls, slot) => {
    if (!cls) return;
    const icon = itemIcon(cls);
    if (!icon) return;
    const spr = new PIXI.Sprite(textureFromUrl(icon));
    const { dx, footBelowTop } = caseTrophySpot(w, slot);
    spr.anchor.set(0.5);
    const fit = () => {
      // #913-#922: a room redraw (clearDrawn) can destroy the trophy before its icon lands.
      if (spr.destroyed) return;
      const tw = spr.texture?.width || CASE_ICON;
      const th = spr.texture?.height || CASE_ICON;
      const k = Math.min(CASE_ICON / tw, CASE_ICON / th);
      spr.width = Math.round(tw * k);
      spr.height = Math.round(th * k);
    };
    // #1338: never fit an unloaded @3x placeholder (1x1 at resolution 3 -> scale 150);
    // keep it hidden at scale 0 until the picture arrives, including after a retry.
    if (isLoaded(spr.texture)) fit();
    else {
      spr.scale.set(0);
      onArrives(spr.texture, () => { if (!spr.destroyed) fit(); });
    }
    spr.x = Math.round(x + dx);
    spr.y = Math.round(y - h + footBelowTop - CASE_ICON / 2);
    spr.zIndex = 40;
    spr.label = `trophy-case-${row.id}-${slot}`;
    engine.entityLayer.addChild(spr);
    out.push(spr);
  });
  return out;
}

function publish(engine) {
  const w = where(engine);
  engine.setData?.('hstWhere', w === 'visit' ? `visit:${visit.owner}` : w);
  engine.setData?.('hstBoxes', rowsHere(engine).filter(({ row }) => isSdbClass(row.classTsid)).map(({ row, owner }) => {
    const b = boxShown(engine, row, owner);
    return `${row.id}:${row.display?.classTsid || b?.class || ''}:${owner ? row.display?.count || 0 : b?.stock || 0}:${b?.price || 0}:${b?.selling ? 1 : 0}${owner && b?.income ? `:${b.income}` : ''}`;
  }).join(';'));
  engine.setData?.('hstCabinet', win?.kind === 'cabinet' ? `${win.uid}:${slotsUsed(win.slots)}/${win.slots?.length || 0}` : '');
  engine.setData?.('hstWindow', storageWindowKind());
  // G683: each trophy case here, uid:slot classes ('/'; '-' an empty slot).
  engine.setData?.('hstCases', rowsHere(engine).filter(({ row }) => isTrophyCaseClass(row.classTsid)).map(({ row }) => `${row.id}:${normalizeCaseTrophies(row.classTsid, row.trophies).map((c) => c || '-').join('/')}`).join(';'));
  engine.setData?.('hstLast', last);
}

function redraw(engine, force = false) {
  const key = sceneKey(engine);
  if (!force && key === drawnKey) return;
  drawnKey = key;
  draw(engine);
  publish(engine);
}

function changed(engine, { scene = false } = {}) {
  engine.save?.();
  if (scene) homesFeature.refreshFurniture?.(engine);
  redraw(engine, true);
  if (win?.kind === 'cabinet' && win.owner === 0) win.handle.update(ownRow(win.uid)?.contents || [], '');
}

// ~~ The site (multiplayer) ~~

function createSite() {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  let nonce = /^[0-9a-f]{10}$/.test(String(boot.nonce || '')) ? String(boot.nonce) : '';
  const api = new URL('wp-json/groddle/v1/', document.baseURI).href;
  const nonceUrl = boot.nonceUrl || new URL('wp-admin/admin-ajax.php?action=rest-nonce', document.baseURI).href;
  async function refresh() {
    try {
      const res = await fetchRetry(nonceUrl, { credentials: 'same-origin', cache: 'no-store' });
      const text = String(await res.text()).trim();
      if (res.ok && /^[0-9a-f]{10}$/.test(text)) {
        nonce = text;
        return true;
      }
    } catch { /* the answer below stands */ }
    return false;
  }
  // Alternate characters: the sales and boxes this collects name the character this page plays (js/character-guard.js).
  const character = characterOf(globalThis);
  async function call(path, { method = 'GET', body } = {}) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const headers = { ...characterHeaders(character) };
      if (nonce) headers['X-WP-Nonce'] = nonce;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetchRetry(api + path, { method, credentials: 'same-origin', cache: 'no-store', headers, body: body === undefined ? undefined : JSON.stringify(body) });
      } catch {
        throw Object.assign(new Error(T.offline), { status: 0 });
      }
      const fresh = res.headers?.get?.('X-WP-Nonce');
      if (fresh) nonce = fresh;
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && (await refresh())) continue;
      if (character && isCharacterChanged(res.status, data)) announceCharacterChanged(globalThis, { character, path });
      if (!res.ok) throw Object.assign(new Error(typeof data?.message === 'string' ? data.message : T.failed), { status: res.status, code: data?.code || '' });
      return data;
    }
    throw new Error(T.failed);
  }
  return {
    mine: () => call('homes/boxes'),
    // #1528: keep, how many stay unsold (none sent leaves the site's as it was).
    // I845: slip, the seller's few words ('' takes them off; none sent leaves the site's).
    price: (uid, price, keep = null, slip = null) => call('homes/boxes', { method: 'PUT', body: { uid, price, ...(keep == null ? {} : { keep }), ...(slip == null ? {} : { slip }) } }),
    stop: (uid) => call(`homes/boxes/${Number(uid)}`, { method: 'DELETE' }),
    reportSlip: (owner, uid, body) => askHome(owner, (id) => call(`homes/${id}/boxes/${Number(uid)}/slip/report`, { method: 'POST', body })),
    collect: (uid, op) => call(`homes/boxes/${Number(uid)}/collect`, { method: 'POST', body: { op } }),
    /** I1278: a piece of mine to another floor, with everything still inside (HomePieceFloor.php). */
    floor: (body) => call('homes/pieces/floor', { method: 'POST', body }),
    /** I1307: a paid style on every piece like one of mine in a room (HomePieceStyle.php). */
    style: (body) => call('homes/pieces/style', { method: 'POST', body }),
    street: (owner) => askHome(owner, (id) => call(`homes/${id}/street${insideQuery(id)}`)),
    cabinet: (owner, uid) => askHome(owner, (id) => call(`homes/${id}/cabinets/${Number(uid)}`)),
  };
}
let site = null;
const siteApi = () => (site ||= createSite());

/** Writes the save now and waits for it (the site reads the stored house; savedThrough, R28). */
export async function flush(engine, store = saveStore) {
  engine.save?.();
  return savedThrough(store);
}

/** The site's word on my boxes; I845: and how long a slip it keeps (0: an older site keeps none). */
function readOwnBoxes(a) {
  ownBoxes = new Map((a?.boxes || []).map((b) => [Number(b.uid), { price: Number(b.price) || 0, selling: b.selling === true, income: Number(b.income) || 0, stock: Number(b.stock) || 0, keep: Number(b.keep) || 0, slip: boxSlip(b.slip), class: String(b.class || '') }]));
  siteSlipMax = Math.max(0, Math.floor(Number(a?.slip) || 0));
}
let siteSlipMax = 0;

/** My boxes' prices and income, and my side of what others did to my house (applied once each). */
async function loadOwn(engine, { force = false } = {}) {
  if (!mp(engine) || ownLoading || (!force && Date.now() - ownLoadedAt < 4000)) return;
  ownLoading = true;
  try {
    const a = await siteApi().mine();
    readOwnBoxes(a);
    ownLoadedAt = Date.now();
    applyOwnerOps(engine, a?.ops || []);
  } catch (err) {
    console.warn('[home-storage]', err?.message || err);
  } finally {
    ownLoading = false;
  }
  redraw(engine, true);
}

/** sdb_sold, cabinet_changed, or a load: each op others made on my house comes out of (or into) it once. */
function applyOwnerOps(engine, ops) {
  const st = homesFeature._state?.();
  const ground = st?.houseDecor;
  if (!ground) return;
  let any = false;
  for (const raw of ops) {
    const op = String(raw?.op || '');
    if (!/^(sdb|cab)-[0-9a-f]{16}-o$/.test(op)) continue;
    // False: a load (the site's catch-up) or an earlier word applied it already.
    if (engine.query?.('ledgerReceipt', op, engine) !== true) continue;
    const cls = String(raw.class || '');
    // A Tower floor's box (boxPlaceOf): that floor's own room; with none kept, the pack (applyOwnerOp).
    const place = boxPlaceOf(raw.uid);
    // Apartment keys: a key-holder's move on a cabinet in my apartment (homes-feature aptDecor).
    // And in my treehouse (homes-feature treeDecor), a key-holder of the house's.
    // And in a model home of mine, by its number.
    const kind = place.treehouse ? 'treehouse' : place.apartment ? 'apartment' : place.model ? 'model' : '';
    const room = kind ? st?.roomParts?.(kind, place.room || 0)?.decor || null : place.tower == null ? ground : st?.towerDecor?.[place.tower] || null;
    // I1278: a piece sent to another floor in the same moment keeps the number it had: the move is that one's.
    const on = kind || room?.placed?.some((row) => row.id === place.id) ? null : pieceSentOn([ground, ...(st?.floors?.upper || []), ...(st?.towerDecor || [])], raw.uid);
    const left = applyOwnerOp(on ? on.room : room, { kind: raw.kind, uid: on ? on.item.id : place.id, classTsid: cls, n: raw.n, slot: Number.isInteger(raw.slot) ? raw.slot : null, ...(Array.isArray(raw.tags) ? { tags: raw.tags } : {}) }, { max: stackmax });
    // #1055: a sold copy I took back out of the box meanwhile leaves the pack itself, words and all.
    if (left.takeTags) soldCopiesLeaveLast(engine, cls, left.takeTags);
    else if (left.take) plainCopiesLast(engine.toolState, cls, left.take);
    if (left.take) removeItem(engine.inv, cls, Math.min(left.take, countItem(engine.inv, cls)));
    if (left.give) {
      ensureItem(cls);
      addItem(engine.inv, cls, left.give);
    }
    any = true;
  }
  if (any) {
    engine.refreshPack?.();
    // Saved at once, so the site sees them applied before the trade slice's list moves on.
    flush(engine);
    homesFeature.refreshFurniture?.(engine);
    if (win?.kind === 'cabinet' && win.owner === 0) win.handle.update(ownRow(win.uid)?.contents || []);
  }
}

// ~~ Cabinets ~~

function cabinetTitle(row) {
  return pieceLabel(row, furnitureDef(row.classTsid)?.label || 'Cabinet');
}

function accepts(cls) {
  const refused = cabinetRefusal(cls, metaOf(cls), win?.cls);
  if (refused) return refused.msg;
  // #1094: what is inside a wrapped Gift Box is its owner's save's, not the site's counts.
  if (win?.owner && cls === GIFT_WRAPPED) return T.ownerBags;
  // #1861: a plain Note Pole goes by count as any item does; one with a look would lose it.
  if (win?.owner && keepsOnlyLook(cls)) return plainCopies(engineRef?.toolState, cls) ? null : T.ownerLook;
  if (win?.owner && isTool(cls)) return T.ownerTools;
  return null;
}

function itemView(cls, slot = null) {
  const cap = TOOL_CONDITION_CATALOG[cls]?.capacity;
  // A Teleportation Script in a slot goes by its street (teleportation_script.js getLabel 254-260).
  const script = copyTagKind(cls) === 'script' ? scriptFromTag(slot?.tags?.[0]) : null;
  // A bag in a slot goes by its own name, or its sort's (items/bag_bigger.js getLabel 592-598).
  const label = script ? scriptLabel(script) : isBagClass(cls) && slot ? ownBagLabel(cls, slot, labelOf(cls)) : labelOf(cls);
  // I428: a Book in a slot shows its own cover (its words are the slot's tags).
  const icon = copyIcon(cls, Array.isArray(slot?.tags) ? slot.tags[0] : null) || iconOf(cls);
  return { label, plural: pluralOf(cls), icon, wear: cap ? (points) => (Array.isArray(points) && points.length ? Math.max(0, Math.min(1, Number(points[0]) / cap)) : null) : null };
}

function openCabinet(engine, uid, { owner = 0, lit = -1 } = {}) {
  const row = owner ? (visit?.pieces || []).map((p) => p.item).find((p) => Number(p?.id) === Number(uid)) : ownRow(uid);
  if (!row || !isCabinetClass(row.classTsid)) return false;
  const d = cabinetDef(row.classTsid);
  const slots = owner ? normalizeContents(row.classTsid, row.contents, stackmax) : (row.contents = normalizeContents(row.classTsid, row.contents, stackmax));
  win = { kind: 'cabinet', uid: row.id, owner, slots, cls: row.classTsid, handle: null };
  const foodOnly = isFoodOnlyCabinet(row.classTsid);
  const visitPlace = `${possessive(visit?.name || 'Someone')} ${visit?.apartment ? 'apartment' : visit?.treehouse ? 'treehouse' : visit?.model ? 'estate' : 'house'}`;
  const sub = owner
    ? (foodOnly ? `${visitPlace} · ${T.fridgeSub}` : visitPlace)
    : (foodOnly ? T.fridgeSlots(d.capacity) : isEstateCloset(row) ? ESTATE_CLOSET_TEXT.slots(d.capacity) : T.slots(d.capacity));
  const handle = openCabinetWindow({
    title: cabinetTitle(row),
    sub,
    // The styled frame, as the title names it (CabinetDialog.as 276 draws the cabinet's own swf_url).
    art: pieceArt(row.classTsid, row.upgradeId)?.path || '',
    onArt: (img) => animateStyleImg(img, row.classTsid, row.upgradeId),
    cols: d.cols,
    rowsDisplay: d.rowsDisplay,
    slots,
    lit,
    item: itemView,
    stackmax,
    accepts,
    moveHere: T.moveHere,
    put: ({ cls, count, copy, slot, bag, stack }) => cabinetPutFromPack(engine, cls, count, { slot, copy, bag, stack }),
    take: (slot, n, to) => cabinetTakeToPack(engine, slot, n, to),
    aim: (s, x, y) => (s ? packAimAt(engine, { cls: s.classTsid, count: s.count, contents: (s.contents || []).map((c) => ({ cls: c.classTsid, count: c.count })) }, x, y) : null),
    move: (from, to) => cabinetMoveSlot(engine, from, to),
    // Your own only: a key-holder's view of the owner's moves one stack at a time through the site.
    tidy: owner ? null : { run: (how) => cabinetTidy(engine, how), canUndo: (now) => Boolean(win?.undo && win.undo.after === JSON.stringify(now)), text: T },
    // I1324: your own too, and not a Refrigerator, which a cook uses already.
    making: owner || foodOnly ? null : { on: row.making === true, set: (on) => cabinetMaking(engine, on), text: T },
    // #870 (ours): a bag in your own cabinet can be looked into; a key-holder's view of the owner's is not offered.
    canLook: (s) => canLookInCabinetSlot(s, owner, isBagClass),
    lookLabel: BAG_LOOK_TEXT.button,
    look: (i) => lookInCabinetBag(engine, row.id, i, owner),
    onClose: () => {
      if (win?.handle === handle) win = null;
      publish(engine);
    },
  });
  win.handle = handle;
  if (owner) refreshVisitCabinet(engine);
  publish(engine);
  return true;
}

// ~~ I345: the Finder (js/item-finder.js) asks what the home's storage holds, shows a piece, or looks inside ~~

/** A room's cabinets and display boxes with what each holds, read from the rows as they are (nothing is changed). */
function finderPieces(placed) {
  const out = [];
  for (const row of Array.isArray(placed) ? placed : []) {
    const cls = row?.classTsid;
    if (!isStorageClass(cls)) continue;
    const name = furnitureDef(cls)?.label || labelOf(cls);
    const piece = { uid: row.id, x: row.x, kind: isSdbClass(cls) ? 'sdb' : 'cabinet', label: pieceLabel(row, name) || name, alias: isFoodOnlyCabinet(cls) ? `${name} Fridge` : name, icon: pieceArt(cls, row.upgradeId)?.path || iconOf(cls), stacks: [] };
    if (piece.kind === 'sdb') {
      const held = row.display;
      if (held?.classTsid && held.count > 0) piece.stacks.push({ cls: held.classTsid, label: labelOf(held.classTsid), count: held.count, icon: iconOf(held.classTsid), slot: -1 });
      piece.holds = piece.stacks.length ? `${held.count.toLocaleString('en-US')} ${held.count === 1 ? labelOf(held.classTsid) : pluralOf(held.classTsid)}` : 'Empty';
    } else {
      const slots = normalizeContents(cls, row.contents, stackmax);
      piece.used = slotsUsed(slots);
      piece.capacity = cabinetDef(cls).capacity;
      slots.forEach((s, slot) => {
        if (!s) return;
        const v = itemView(s.classTsid, s);
        piece.stacks.push({ cls: s.classTsid, label: v.label, count: s.count, icon: v.icon, slot });
        for (const h of s.contents || []) {
          const inner = itemView(h.classTsid, h);
          piece.stacks.push({ cls: h.classTsid, label: inner.label, count: h.count, icon: inner.icon, slot, inBag: v.label });
        }
      });
    }
    out.push(piece);
  }
  return out;
}

/** A piece in the room you stand in: it glows, a cabinet opens with `slot` lit, a display box is pointed out. */
function finderShow(engine, uid, { slot = -1 } = {}) {
  if (where(engine) !== 'own') return false;
  const row = ownRow(uid);
  if (!row || !isStorageClass(row.classTsid)) return false;
  engine.glowSprite?.(homesFeature._state?.()?.scene?.furnitureViews?.get(row.id)?.art || null);
  if (isCabinetClass(row.classTsid)) return openCabinet(engine, uid, { lit: slot });
  const dx = ownState().roomX + Number(row.x) - (engine.player?.x || 0);
  engine.toast?.(`${cabinetTitle(row)}: ${Math.abs(dx) < 80 ? 'right here' : dx < 0 ? 'to your left' : 'to your right'}.`, 3200);
  return true;
}

/** Look inside from anywhere: the piece's window to read. No pack stack goes in, nothing comes out. */
function finderLook(engine, row, { slot = -1, where: at = '', note = '' } = {}) {
  if (!row || !isStorageClass(row.classTsid)) return false;
  if (isSdbClass(row.classTsid)) {
    const held = row.display?.count > 0 ? row.display : null;
    openListDialog({ title: cabinetTitle(row), sub: at, rows: held ? [{ key: 'held', icon: iconOf(held.classTsid), name: `${held.count.toLocaleString('en-US')} ${held.count === 1 ? labelOf(held.classTsid) : pluralOf(held.classTsid)}`, note: '' }] : [], last: held ? note : 'Empty' });
  } else {
    const d = cabinetDef(row.classTsid);
    openCabinetWindow({ title: cabinetTitle(row), sub: at, art: pieceArt(row.classTsid, row.upgradeId)?.path || '', cols: d.cols, rowsDisplay: d.rowsDisplay, slots: normalizeContents(row.classTsid, row.contents, stackmax), item: itemView, readOnly: true, lit: slot, note });
  }
  engine.setData?.('hstLook', `${row.id}:${slot}`);
  return true;
}

/** #870: the list a bag in a cabinet slot shows ({ title, sub, rows, last }), or null (not a bag, not yours). */
export function cabinetBagLook(slot, owner = 0) {
  if (!canLookInCabinetSlot(slot, owner, isBagClass)) return null;
  const view = (cls) => ({ label: labelOf(cls), plural: pluralOf(cls), icon: iconOf(cls) });
  return bagLookView(itemView(slot.classTsid, slot).label, slot.contents || [], view, { where: 'cabinet' });
}

/** #870: Look inside a bag in an open cabinet: its list to read, and Done brings the cabinet back. */
function lookInCabinetBag(engine, uid, i, owner) {
  const slot = win?.kind === 'cabinet' && Number(win.uid) === Number(uid) ? win.slots?.[i] : null;
  const view = cabinetBagLook(slot, owner);
  if (!view) return false;
  engine.setData?.('bagLook', `cabinet:${slot.classTsid}:${view.rows.length}`);
  openListDialog({
    ...view,
    onClose: () => {
      engine.setData?.('bagLook', '');
      // Back to the cabinet, unless another storage window took the list's place.
      setTimeout(() => {
        if (!storageWindowKind()) openCabinet(engine, uid, { owner });
      }, 0);
    },
  });
  return true;
}

// ~~ G683: a 2011 trophy case (bag_trophycase_base): its five on show and the Private Trophy Storage ~~

function caseView(cls) {
  return { label: labelOf(cls), icon: itemIcon(cls) };
}

/** trophy_start: the case's display row and the trophies kept in furniture storage, for the owner. */
function openTrophyCase(engine, uid) {
  const row = ownRow(uid);
  if (!row || !isTrophyCaseClass(row.classTsid)) return false;
  const decor = ownState().decor;
  const state = () => ({ display: normalizeCaseTrophies(row.classTsid, row.trophies), stored: privateTrophies(decor) });
  const after = (res) => {
    if (!res?.ok) {
      if (res?.msg) handle.note(res.msg, true);
      return res;
    }
    last = `case:${row.id}:${normalizeCaseTrophies(row.classTsid, row.trophies).map((c) => c || '-').join('/')}`;
    changed(engine);
    handle.update(state());
    return res;
  };
  win = { kind: 'trophycase', uid: row.id, owner: 0, cls: row.classTsid, handle: null };
  const handle = openTrophyCaseWindow({
    title: pieceLabel(row, furnitureDef(row.classTsid)?.label) || furnitureDef(row.classTsid)?.label || 'Trophy Case',
    art: pieceArt(row.classTsid, row.upgradeId)?.path || '',
    open: TROPHY_CASE_OPEN[caseLookOf(row.classTsid, row.upgradeId)] || null, // I1134
    ...state(),
    item: caseView,
    text: OLD_STORAGE_TEXT,
    put: (cls, slot = null) => {
      const res = after(casePut(decor, row, cls, slot));
      // Make It Yours (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 3): a trophy put on show.
      if (res?.ok) makeItYoursStep(engine, MAKE_IT_YOURS_EVENTS.putAway);
      return res;
    },
    take: (slot) => after(caseTake(decor, row, slot)),
    move: (from, to) => after(caseMove(row, from, to)),
    onClose: () => {
      if (win?.handle === handle) win = null;
      publish(engine);
    },
  });
  win.handle = handle;
  publish(engine);
  return true;
}

async function refreshVisitCabinet(engine) {
  if (!win || win.kind !== 'cabinet' || !win.owner) return;
  const { owner, uid } = win;
  try {
    // The site's uid for the piece (in the apartment: APARTMENT_BOX_UID_BASE + its id).
    const a = await siteApi().cabinet(owner, visitUid(uid));
    if (win?.owner === owner && win.uid === uid) {
      win.slots = normalizeContents(win.cls, a?.contents, stackmax);
      win.handle.update(win.slots);
      publish(engine);
    }
  } catch (err) {
    if (win?.owner === owner) win.handle.note(err?.message || T.failed, true);
  }
}

/**
 * The pack's bag a move into a cabinet means (#108): the one dragged or whose menu is open, and only
 * that one. R76 (#1086): never one picked by class (bagToGo) when it is not found: { refused: true }
 * then, and the move stops. Each bag move is noted for reports (js/bag-trail.js). Returns
 * { key, box }, { refused: true }, or null when the pack keeps no bag arrangement.
 */
function packBag(engine, cls, key = '') {
  const layout = engine.query?.('packLayout', engine);
  if (!layout?.bags) return null;
  const named = String(key || engine.query?.('packMenuBagKey') || '');
  const box = named && layout.bags[named]?.cls === cls ? layout.bags[named] : null;
  noteBagAction({ act: 'store', cls, key: named, used: box?.used ?? null, slots: box?.capacity ?? null, how: box ? 'exact' : 'refused' });
  return box ? { key: named, box } : { refused: true };
}

/**
 * A bag into the owner's cabinet whole (#108, CabinetDialog.as onPackDrag: bags go in with
 * what they hold): it leaves the pack with its contents and name (bags-feature packTakeBag,
 * as a drop does) and the slot keeps them. Returns 1 when it went in, else 0.
 */
function cabinetPutBag(engine, row, cls, bag, slot) {
  const at = Number.isInteger(slot) ? slot : row.contents.indexOf(null);
  if (at < 0 || at >= row.contents.length || row.contents[at]) {
    win.handle.note(T.full, true);
    return 0;
  }
  const res = engine.query?.('packTakeBag', bag.key, engine);
  if (!res?.ok) {
    win.handle.note(T.failed, true);
    return 0;
  }
  const contents = (res.contents || []).map((c) => ({ classTsid: c.cls, count: c.count, ...(Array.isArray(c.points) ? { points: c.points } : {}), ...(Array.isArray(c.tags) ? { tags: c.tags } : {}) }));
  cabinetPut(row.contents, cls, 1, { slot: at, contents, name: res.name || '', sort: res.sort || '', sortNamed: res.sortNamed === true });
  engine.refreshPack?.();
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  win.slots = row.contents;
  changed(engine);
  return 1;
}

/** A pack stack into the cabinet (the slot named, else where it fits). Returns how many went in. */
function cabinetPutFromPack(engine, cls, count, { slot = null, copy = null, bag = '', stack = null } = {}) {
  if (!win || win.kind !== 'cabinet') return 0;
  const why = accepts(cls);
  if (why) {
    win.handle.note(why, true);
    return 0;
  }
  // I881: into another player's cabinet it is given away; into your own it is only put away.
  const kept = win.owner ? keptWhy(cls, { n: count, copy, bag }) : '';
  if (kept) {
    win.handle.note(kept, true);
    return 0;
  }
  // #108: a bag goes in whole, with what it holds (the owner's own cabinet); a key-holder moves empty bags only.
  const held = isBagClass(cls) ? packBag(engine, cls, bag) : null;
  if (held?.refused) {
    win.handle.note(BAG_NOT_FOUND, true);
    return 0;
  }
  if (held && (held.box.slots?.length || held.box.name || held.box.sort)) {
    if (win.owner) {
      win.handle.note(T.ownerBags, true);
      return 0;
    }
    if ((held.box.slots || []).some((s) => s?.cls && metaOf(s.cls).noCabinet)) {
      win.handle.note(T.cantGoIn, true);
      return 0;
    }
    const row = ownRow(win.uid);
    if (!row) return 0;
    row.contents = normalizeContents(row.classTsid, row.contents, stackmax);
    return cabinetPutBag(engine, row, cls, held, Number.isInteger(slot) ? slot : null);
  }
  // An empty bag: the one chosen is the one that leaves (bags-feature packBagLeaves, R76), not another of its class.
  if (held) engine.query?.('packBagLeaves', held.key);
  const have = countItem(engine.inv, cls);
  let n = Math.min(Math.max(1, Math.floor(Number(count) || 1)), have);
  if (!n) {
    win.handle.note('That stack is no longer in your pack.', true);
    return 0;
  }
  // The pole dragged is the one meant: one with a look stays, not a plain one in its place.
  if (win.owner && keepsOnlyLook(cls) && Number.isInteger(copy) && copyTag(engine.toolState, cls, copy) != null) {
    win.handle.note(T.ownerLook, true);
    return 0;
  }
  if (win.owner) return keyHolderMove(engine, 'put', cls, n, slot);
  const row = ownRow(win.uid);
  if (!row) return 0;
  row.contents = normalizeContents(row.classTsid, row.contents, stackmax);
  n = Math.min(n, cabinetRoom(row.contents, cls, stackmax(cls), Number.isInteger(slot) ? slot : null));
  if (!n) {
    win.handle.note(T.full, true);
    return 0;
  }
  // A tool takes its wear in with it (js/tools.js copies): the dragged copy, then the last ones.
  // R18 (G974): they move last together with their words (pickToolCopies), so the wear and words that
  // go in are those of the copies that leave; before, a second one in took the first one's wear again.
  let points = null;
  let tags = null;
  if (isTool(cls) && engine.toolState) {
    // The dragged tool's own slot is the one that empties (bags-feature packTakeUnit), not the first of its class.
    const chosen = Number.isInteger(copy) && copy >= 0 && copy < have ? copy : null;
    if (chosen != null) engine.query?.('packTakeUnit', cls, chosen, 1, engine);
    const ranks = chosen != null ? [chosen] : [];
    for (let i = have - 1; i >= 0 && ranks.length < n; i -= 1) if (!ranks.includes(i)) ranks.push(i);
    if (ranks.length === 1) points = [takeToolCopy(engine.toolState, cls, { copy: ranks[0] })];
    else {
      const moved = pickToolCopies(engine.toolState, cls, ranks);
      points = moved.slice();
      tags = moved.tags || null;
    }
  }
  // Its own words go in with it (the copies about to leave are the last ones now).
  if (!tags) tags = copyTagKind(cls) && engine.toolState ? copyTags(engine.toolState, cls).slice(-n) : null;
  // #515: any other stack dragged here is the one that goes in, not the first of its class.
  if (!isTool(cls) && stack) takeDragged(engine, draggedStack(engine, stack), n);
  const put = cabinetPut(row.contents, cls, n, { slot: Number.isInteger(slot) ? slot : null, max: stackmax(cls), points, tags });
  removeItem(engine.inv, cls, put);
  engine.refreshPack?.();
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  win.slots = row.contents;
  changed(engine);
  return put;
}

/** `to` (I1670): the pack slot or bag it was let go over; the units that come take that place (bags-feature packAim). */
function cabinetTakeToPack(engine, slot, n, to = null) {
  if (!win || win.kind !== 'cabinet') return 0;
  const cls = to ? win.slots?.[slot]?.classTsid : '';
  if (cls) engine.query?.('packAim', cls, n, to, engine, win.owner ? { wait: 15000 } : {});
  const took = takeFromCabinet(engine, slot, n);
  if (cls && !took) engine.query?.('packAimOff', cls);
  return took;
}

/** A slot's stack (n of it) back into the pack, as much as the pack takes. */
function takeFromCabinet(engine, slot, n) {
  if (!win || win.kind !== 'cabinet') return 0;
  const s = win.slots?.[slot];
  if (!s) return 0;
  const room = engine.query?.('packRoom', s.classTsid, n, engine);
  let k = Math.min(Math.max(1, Math.floor(Number(n) || 1)), s.count);
  if (Number.isFinite(room)) k = Math.min(k, room);
  if (k <= 0) {
    win.handle.note(T.noRoom, true);
    return 0;
  }
  // #1094: a wrapped Gift Box comes out only to its owner (what is inside is their save's, by the box's id).
  if (win.owner && s.classTsid === GIFT_WRAPPED) {
    win.handle.note(T.ownerBags, true);
    return 0;
  }
  if (win.owner) {
    // #108: a bag with things in it comes out only to the owner (the site moves counts).
    if (slotHoldsBag(s)) {
      win.handle.note(T.ownerBags, true);
      return 0;
    }
    return keyHolderMove(engine, 'take', s.classTsid, k, slot);
  }
  const row = ownRow(win.uid);
  if (!row) return 0;
  const cls = s.classTsid;
  // #108: a bag comes back whole, with what it held and its name, where it fits (bags-feature packGiveBag).
  if (isBagClass(cls) && engine.query?.('packBagRoom', cls, [], engine) != null) {
    const contents = (s.contents || []).map((c) => ({ cls: c.classTsid, count: c.count, ...(c.points ? { points: c.points } : {}), ...(c.tags ? { tags: c.tags } : {}) }));
    if (!engine.query('packBagRoom', cls, contents, engine)) {
      win.handle.note(T.noRoom, true);
      return 0;
    }
    const keep = JSON.parse(JSON.stringify(s));
    const out = cabinetTake(row.contents, cls, 1, { slot });
    if (!out.taken) return 0;
    ensureItem(cls);
    for (const c of contents) ensureItem(c.cls);
    const res = engine.query('packGiveBag', cls, contents, engine, out.name || '', { sort: out.sort, sortNamed: out.sortNamed });
    if (!res?.ok) {
      // It didn't fit after all: it stays in its slot, as it was.
      row.contents[slot] = keep;
      win.handle.note(T.noRoom, true);
      return 0;
    }
    engine.refreshPack?.();
    engine.playSound?.('ITEM_PICKUP', { volume: 0.4 });
    win.slots = row.contents;
    changed(engine);
    return 1;
  }
  const out = cabinetTake(row.contents, cls, k, { slot });
  ensureItem(cls);
  addItem(engine.inv, cls, out.taken);
  if (isTool(cls) && engine.toolState) for (const p of out.points) receiveToolCopy(engine.toolState, cls, p, 1);
  // ... and their own words, on the copies that just came (the newest).
  if (copyTagKind(cls) && engine.toolState && out.tags?.some((t) => t != null)) {
    const held = countItem(engine.inv, cls);
    out.tags.forEach((t, i) => { if (t != null) setCopyTag(engine.toolState, cls, held - out.tags.length + i, t); });
  }
  engine.refreshPack?.();
  engine.playSound?.('ITEM_PICKUP', { volume: 0.4 });
  win.slots = row.contents;
  changed(engine);
  if (out.taken < n && out.taken < s.count) win.handle.note(T.noRoom, true);
  return out.taken;
}

function cabinetMoveSlot(engine, from, to) {
  if (!win || win.kind !== 'cabinet' || win.owner) return false;
  const row = ownRow(win.uid);
  if (!row) return false;
  const s = row.contents?.[from];
  if (!s) return false;
  const ok = cabinetMove(row.contents, from, to, stackmax(s.classTsid));
  if (ok) {
    win.slots = row.contents;
    changed(engine);
  }
  return ok;
}

/** Where Sort puts a stack: the bags' own fifteen kinds in their order (js/pack-slots.js), the rest, then bags; by name in each. */
const kindRanks = new Map();
function cabinetRank(slot) {
  const cls = slot.classTsid;
  if (!kindRanks.has(cls)) {
    const at = BAG_SORTS.findIndex((k) => sortTakes(k.id, cls, { catalog: ITEM_CATALOG }));
    kindRanks.set(cls, isBagClass(cls) ? BAG_SORTS.length + 1 : at < 0 ? BAG_SORTS.length : at);
  }
  return [kindRanks.get(cls), itemView(cls, slot).label];
}

/** Stack up, Sort or Undo on your own open cabinet: the same slots in another order, so nothing goes in or out. */
function cabinetTidy(engine, how) {
  if (!win || win.kind !== 'cabinet' || win.owner) return false;
  const row = ownRow(win.uid);
  if (!row?.contents) return false;
  const before = JSON.stringify(row.contents);
  if (how === 'undo') {
    // Only while the cabinet is still just as the last tidy left it: anything moved since, and there is nothing to undo.
    if (!win.undo || win.undo.after !== before) return false;
    row.contents = JSON.parse(win.undo.before);
    win.undo = null;
  } else {
    const did = how === 'sort' ? cabinetSort(row.contents, { max: stackmax, rank: cabinetRank }) : cabinetStackUp(row.contents, stackmax);
    if (!did) {
      win.handle.note(T.tidyAlready);
      return false;
    }
    win.undo = { before, after: JSON.stringify(row.contents) };
  }
  win.slots = row.contents;
  changed(engine);
  win.handle.note(how === 'undo' ? T.undone : how === 'sort' ? T.sorted : T.stackedUp);
  return true;
}

/** I1324: Use for making, on or off for your own open cabinet; answers what it is now. */
function cabinetMaking(engine, on) {
  const row = win?.kind === 'cabinet' && !win.owner ? ownRow(win.uid) : null;
  if (!row) return false;
  if (on) row.making = true;
  else delete row.making;
  changed(engine);
  win.handle.note(on ? T.makingOn : T.makingOff);
  return on;
}

/** A key-holder's move on someone else's cabinet: through the realtime server and the site. */
function keyHolderMove(engine, kind, cls, n, slot) {
  if (!client || client.state !== 'online') {
    win?.handle.note(T.offline, true);
    return 0;
  }
  if (isTool(cls) && !keepsOnlyLook(cls)) {
    win?.handle.note(T.ownerTools, true);
    return 0;
  }
  // #1861: only plain poles go in. Which ones in the cabinet have a look only the site knows: it refuses their take.
  if (kind === 'put' && keepsOnlyLook(cls) && plainCopies(engine.toolState, cls) < n) {
    win?.handle.note(T.ownerLook, true);
    return 0;
  }
  const frame = { owner: win.owner, uid: visitUid(win.uid), op: newOpId('cab'), kind, class: cls, n };
  if (Number.isInteger(slot)) frame.slot = slot;
  remember({ t: 'cabinet_move', ...frame });
  client.send('cabinet_move', frame);
  win.handle.note('…');
  return n;
}

// ~~ The Storage Display Box ~~

function ownBoxInfo(engine, row) {
  return boxShown(engine, row, true) || { selling: false, price: 0, income: 0, stock: 0 };
}

/** Furniture listing of the box itself (home-street-mp-feature): canVend is false while it is for sale. */
function forSale(engine, row) {
  // Asked of the room you stand in: a piece's id is its own room's (home-street-mp-feature saleLock knows which rooms sell).
  const verbs = engine.query?.('furnitureSaleLock', ownState().decor, row.id, engine);
  return typeof verbs === 'string' && Boolean(verbs);
}

/**
 * deposit's valid_items (bag_furniture_sdb.js 672-710): every pack class the box takes, by name. #511
 * (G1027): all of them; the list scrolls (the 80 kept here before left out the rest of the alphabet).
 */
export function depositChoices(engine, row) {
  return Object.entries(engine.inv)
    .filter(([cls, n]) => n > 0 && ITEM_CATALOG[cls] && !displayRefusal(row, cls, boxMeta(engine, cls, 1)))
    .map(([cls, n]) => ({ cls, label: labelOf(cls), icon: iconOf(cls), count: n }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function sdbOwnerVerbs(engine, row) {
  const info = ownBoxInfo(engine, row);
  const online = mp(engine) && ownState().shared;
  const view = { ...row, selling: info.selling, price: info.price };
  const has = row.display ? countItem(engine.inv, row.display.classTsid) > 0 : true;
  const verbs = sdbVerbs(view, { owner: true, forSale: forSale(engine, row), income: info.income, has, fits: depositChoices(engine, row).length > 0, online, putAway: putAwayHere(engine).filter((r) => !r.stays).length });
  return verbs.map((v) => (v.id === 'sdb_deposit' && v.reason?.startsWith("You don't have anymore") ? { ...v, reason: T.noneLeft(pluralOf(row.display.classTsid)) } : v));
}

function openPricer(engine, row) {
  const cls = row.display?.classTsid;
  if (!cls) return;
  const info = ownBoxInfo(engine, row);
  // #1528 Keep back (ours): beside the price, how many of the stack stay unsold (0 to the stack).
  const stack = Math.max(0, Number(row.display.count) || 0);
  const slipMax = mp(engine) ? (ownState().shared ? siteSlipMax : 0) : BOX_SLIP_MAX;
  openPriceDialog({
    title: T.setSelling.replace(/^./, (c) => c.toUpperCase()),
    single: T.pricerTitle(labelOf(cls)),
    qty: `${T.pricerTitle(labelOf(cls))}. ${T.pricerQty(row.display.count)}`,
    value: info.price || 1,
    help: T.priceHelp,
    submit: T.setPrice,
    keep: { label: T.keepBack, value: Math.min(stack, info.keep || 0), max: stack, help: T.keepHelp, note: (k) => (k >= stack ? T.allKept : T.forSaleOfStack(stack - k, stack)) },
    // I845: a slip for the buyer, as an auction's.
    slip: slipMax ? { value: info.slip || '', max: slipMax } : null,
    onSet: async (text, keepText, slipText) => {
      const price = parseSdbPrice(text);
      if (price == null) return T.priceHelp;
      return setPrice(engine, row, price, keepText == null ? null : parseSdbKeep(keepText), slipText);
    },
  });
}

/** onInputBoxResponse: a price over 0 sells, 0 stops. Answers words for the dialog, or ''. */
async function setPrice(engine, row, price, keep = null, slip = null) {
  const was = { selling: row.selling, price: row.price, keep: row.keep };
  const online = mp(engine) && ownState().shared;
  // I845: online the site keeps the slip; the row, which others are sent, never does.
  const res = setSdbPrice(row, price, { forSale: forSale(engine, row), keep, slip: online ? null : slip });
  if (!res.ok) return res.msg;
  if (online) {
    try {
      // The site reads the stored house: what is in the box now must be saved first.
      await flush(engine);
      const a = price > 0 ? await siteApi().price(ownUid(row.id), price, keep, slip) : await siteApi().stop(ownUid(row.id));
      readOwnBoxes(a);
      applyOwnerOps(engine, a?.ops || []);
      client?.send?.('home_refresh', { what: 'boxes' });
    } catch (err) {
      row.selling = was.selling;
      row.price = was.price;
      row.keep = was.keep;
      if (!row.selling) delete row.selling;
      if (!row.price) delete row.price;
      if (!row.keep) delete row.keep;
      return err?.message || T.failed;
    }
  }
  const cls = row.display?.classTsid;
  notice(engine, price > 0 ? T.nowSelling(pluralOf(cls), price) : T.stopped(pluralOf(cls)), 3000);
  changed(engine);
  return '';
}

function openRemove(engine, row) {
  const cls = row.display?.classTsid;
  if (!cls) return;
  const room = engine.query?.('packRoom', cls, row.display.count, engine);
  const max = Math.max(1, Math.min(row.display.count, Number.isFinite(room) ? room : row.display.count));
  if (Number.isFinite(room) && room < 1) return notice(engine, T.noRoom, 2600);
  openCountDialog({ title: T.removeHow(pluralOf(cls)), icon: iconOf(cls), label: labelOf(cls), max, kind: 'storageRemove', verb: 'Remove', onOk: (n) => sdbRemove(engine, row, n) });
  return undefined;
}

/** remove 495-575: n of the box's class back into the pack; an emptied box stops selling. */
function sdbRemove(engine, row, n) {
  const cls = row.display?.classTsid;
  if (!cls) return 0;
  const k = Math.min(n, row.display.count);
  // #922: the newest tools come out, each with its own wear; #1055: each copy with its own words.
  const out = takeDisplayStack(row.display, k);
  row.display.count -= k;
  ensureItem(cls);
  addItem(engine.inv, cls, k);
  ownCopiesBack(engine, cls, displayKeepsCopies(cls) ? out.points : null, out.tags);
  engine.refreshPack?.();
  const emptied = sdbCheckEmpty(row);
  if (emptied && mp(engine) && ownState().shared && ownBoxes.get(ownUid(row.id))?.selling) {
    const uid = ownUid(row.id);
    flush(engine).then(() => siteApi().stop(uid)).then(() => client?.send?.('home_refresh', { what: 'boxes' })).catch(() => {});
  }
  if (mp(engine) && ownState().shared) flush(engine).then(() => client?.send?.('home_refresh', { what: 'boxes' }));
  changed(engine, { scene: true });
  return k;
}

function openDeposit(engine, row) {
  const items = depositChoices(engine, row);
  if (!items.length) return notice(engine, T.nothingFits, 2600);
  const ask = (cls) => {
    const have = countItem(engine.inv, cls);
    if (have <= 1) return sdbDeposit(engine, row, cls, 1);
    openCountDialog({ title: T.depositHow(pluralOf(cls)), icon: iconOf(cls), label: labelOf(cls), max: have, kind: 'storageDeposit', verb: 'Deposit', onOk: (n) => sdbDeposit(engine, row, cls, n) });
    return undefined;
  };
  // A box that already shows a class takes only that (drop_ok_code 624-636).
  if (row.display?.classTsid) return ask(row.display.classTsid);
  if (items.length === 1) return ask(items[0].cls);
  openPickDialog({ title: T.depositTip, items, onPick: ask, searchable: true });
  return undefined;
}

/** I1653: what you carry that has its own box in this room (js/home-storage.js putAwayRows). Tools stay with you. */
export function putAwayHere(engine) {
  const boxes = rowsHere(engine).filter(({ row, owner }) => owner && isSdbClass(row.classTsid) && row.display?.count > 0);
  return putAwayRows(
    boxes.map(({ row }) => ({ id: row.id, cls: row.display.classTsid, count: row.display.count, selling: ownBoxInfo(engine, row).selling, forSale: forSale(engine, row) })),
    (cls) => countItem(engine.inv, cls),
    (cls, id) => displayKeepsCopies(cls) || Boolean(displayRefusal(ownRow(id), cls, boxMeta(engine, cls, countItem(engine.inv, cls)))),
  );
}

function openPutAway(engine) {
  const rows = putAwayHere(engine);
  if (!rows.some((r) => !r.stays)) return notice(engine, T.nothingFits, 2600);
  openPutAwayDialog({
    title: T.putAwayTitle,
    text: T,
    rows: rows.map((r) => ({ ...r, label: labelOf(r.cls), icon: iconOf(r.cls) })),
    onOk: (list) => putAway(engine, list),
  });
  return undefined;
}

/** Each kind into its box ([{ cls, n }]), as sdbDeposit puts one, and one save of the house for them all. Returns how many went. */
export function putAway(engine, list) {
  let total = 0;
  let boxes = 0;
  for (const r of putAwayHere(engine)) {
    const n = r.stays ? 0 : Math.floor(Number(list.find((l) => l.cls === r.cls)?.n) || 0);
    const k = n > 0 ? stow(engine, ownRow(r.id), r.cls, n) : 0;
    total += k;
    boxes += k ? 1 : 0;
  }
  if (!total) return 0;
  boxesFilled(engine);
  notice(engine, T.putAwayDone(total, boxes), 3000);
  return total;
}

/** deposit 611-802: n of a class from the pack; the box takes that class from now on. */
function sdbDeposit(engine, row, cls, n) {
  if (forSale(engine, row)) return notice(engine, T.forSale, 2600);
  const k = Math.min(n, countItem(engine.inv, cls));
  if (!k) return undefined;
  const refused = displayRefusal(row, cls, boxMeta(engine, cls, k));
  if (refused) return notice(engine, refused.msg, 2600);
  stow(engine, row, cls, k);
  boxesFilled(engine);
  return k;
}

/** Up to n of a class out of the pack and into a box that takes it. Returns how many; boxesFilled shows and saves it. */
function stow(engine, row, cls, n) {
  const k = row ? Math.min(n, countItem(engine.inv, cls)) : 0;
  if (!(k > 0)) return 0;
  // #922: a tool goes in with its own wear (the last ones held: the ones the count going down takes);
  // #1055: each copy with its own words.
  const { points, tags } = leavingStack(engine, cls, k);
  removeItem(engine.inv, cls, k);
  const had = row.display?.classTsid === cls ? row.display : null;
  // I845: another item starts with no slip.
  if (!had) delete row.slip;
  // I1217: filled again, it no longer shows what it sold out of.
  delete row.soldOut;
  row.display = { classTsid: cls, count: (had?.count || 0) + k, ...(had?.points ? { points: had.points } : {}), ...(had?.tags ? { tags: had.tags } : {}) };
  if (displayKeepsCopies(cls)) addDisplayCopies(row.display, k, points);
  if (displayKeepsWords(cls)) addDisplayTags(row.display, k, tags || []);
  return k;
}

function boxesFilled(engine) {
  engine.refreshPack?.();
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  if (mp(engine) && ownState().shared) flush(engine).then(() => client?.send?.('home_refresh', { what: 'boxes' }));
  changed(engine, { scene: true });
}

/** collect_currants 804-853: the box's income, once per collection (the same op asked again on a retry). */
async function sdbCollect(engine, row) {
  if (!mp(engine) || !ownState().shared) return notice(engine, T.nothingToCollect, 2600);
  const info = ownBoxInfo(engine, row);
  if (!info.income) return notice(engine, T.nothingToCollect, 2600);
  const op = row.__collectOp || (row.__collectOp = newOpId('sdbc'));
  try {
    const a = await siteApi().collect(ownUid(row.id), op);
    delete row.__collectOp;
    const n = Number(a?.currants) || 0;
    if (a?.credit && engine.query?.('ledgerReceipt', String(a.credit), engine) !== false) {
      engine.pc.currants = (engine.pc.currants || 0) + n;
      noteCurrants(engine.pc, n, 'shop', { c: String(a?.class || row.display?.classTsid || '') });
      engine.updateHud?.();
    }
    const cls = String(a?.class || row.display?.classTsid || '');
    notice(engine, T.collected(n, cls ? pluralOf(cls) : ''), 4200);
    engine.playSound?.('PURCHASE_ITEM', { volume: 0.5 });
    flush(engine);
    await loadOwn(engine, { force: true });
  } catch (err) {
    if (err?.status === 404) delete row.__collectOp;
    notice(engine, err?.message || T.failed, 3200);
  }
  return undefined;
}

// ~~ A visitor's purchase (multiplayer) ~~

/** The site's word on a visited box, by the piece's id here. */
function visitBox(id) {
  const uid = visitUid(id);
  return uid ? (visit?.data?.boxes || []).find((b) => Number(b.uid) === uid) || null : null;
}

function openStore(engine, row) {
  const b = visitBox(row.id);
  if (!b || !(b.stock > 0)) return notice(engine, T.noLongerSelling, 2600);
  const cls = String(b.class);
  ensureItem(cls);
  const item = { cls, label: labelOf(cls), plural: pluralOf(cls), icon: iconOf(cls), cost: Number(b.price), count: Number(b.stock), ...storeView(engine, cls, b) };
  const handle = openStoreDialog({
    title: furnitureDef(row.classTsid)?.label || 'Storage Display Box',
    sub: possessive(visit.name),
    item,
    have: () => countItem(engine.inv, cls),
    max: (it) => {
      const room = engine.query?.('packRoom', cls, it.count, engine);
      const most = sdbBuyMax({ cost: it.cost, count: it.count }, engine.pc?.currants || 0);
      return Number.isFinite(room) ? Math.min(most, room) : most;
    },
    text: T,
    onBuy: (n, it) => buy(engine, row.id, cls, n, it.cost, it.points, it.keys),
    onReport: (slip) => {
      const owner = visit.owner;
      const uid = visitUid(row.id);
      reportBoxSlip(openReportView, { slip, send: (body) => siteApi().reportSlip(owner, uid, body), toast: (text, ms) => notice(engine, text, ms) });
    },
    onClose: () => {
      if (win?.handle === handle) win = null;
      publish(engine);
    },
  });
  win = { kind: 'store', uid: row.id, owner: visit.owner, cls, handle };
  publish(engine);
  return undefined;
}

/** What the store shows of a box: its copies, and (I845) its seller's slip, not a blocked player's. */
function storeView(engine, cls, b) {
  return { ...storeCopies(cls, b), slip: engine.query?.('realtimeHidden', visit?.owner, engine) ? '' : boxSlip(b?.slip) };
}

/**
 * #922: a box of tools shows each one with its own wear, oldest first (the order a sale takes them,
 * the site's LedgerBoxes::copiesFor): `copies` the words for each, `points` what each holds (null:
 * new). None for a box of plain things.
 */
function storeCopies(cls, b) {
  const stock = Math.max(0, Number(b?.stock) || 0);
  const keys = Array.isArray(b?.keys) ? b.keys.slice(0, stock).map(String) : null;
  // #1055: a copy with words of its own goes by them (a Cubimal's name and level, a note's title), as a picker shows it.
  const tags = Array.isArray(b?.tags) && displayKeepsWords(cls) ? b.tags.slice(0, stock) : null;
  if ((!Array.isArray(b?.points) || !displayKeepsCopies(cls)) && !tags) return { copies: null, points: null, keys };
  const points = Array.isArray(b?.points) && displayKeepsCopies(cls) ? b.points.slice(0, stock).map((r) => (r == null ? null : Math.max(0, Math.floor(Number(r) || 0)))) : null;
  return { copies: boxCopyWords(cls, points ?? Array.from({ length: stock }, () => null), tags), points, keys };
}

/**
 * purchase -> sellItem: the count and the price the store showed; the server and the site do the rest.
 * #922: and the tools it showed, so the buyer gets exactly those (the site refuses if the box changed).
 */
function buy(engine, uid, cls, n, price, points = null, keys = null) {
  const q = sdbQuote({ classTsid: cls, cost: price, count: n }, { count: n, price, currants: engine.pc?.currants || 0 });
  if (!q.ok) return q.msg;
  if (!client || client.state !== 'online') return T.offline;
  // #1055: `key`, the site's name for exactly the first n copies the store showed (LedgerBoxes::shown keys):
  // the site refuses the buy if the box no longer starts with them, words and all.
  const key = Array.isArray(keys) && n >= 1 && typeof keys[n - 1] === 'string' ? keys[n - 1] : '';
  const frame = { owner: visit.owner, uid: visitUid(uid), op: newOpId('sdb'), count: n, price, ...(Array.isArray(points) ? { points: points.slice(0, n) } : {}), ...(key ? { key } : {}) };
  remember({ t: 'sdb_buy', ...frame });
  client.send('sdb_buy', frame);
  return new Promise((resolve) => {
    waiting.set(frame.op, resolve);
    setTimeout(() => {
      if (waiting.has(frame.op)) {
        waiting.delete(frame.op);
        resolve('');
      }
    }, 9000);
  });
}
const waiting = new Map();

function remember(entry) {
  pending = [...pending.filter((p) => p.op !== entry.op), { ...entry, at: Date.now() }].slice(-PENDING_KEEP);
  engineRef?.save?.();
}

function settle(op) {
  const before = pending.length;
  pending = pending.filter((p) => p.op !== op);
  if (pending.length !== before) engineRef?.save?.();
}

function bought(engine, msg) {
  const op = String(msg.op || '');
  settle(op);
  const resolve = waiting.get(op);
  waiting.delete(op);
  if (msg.status !== 'settled') {
    const text = String(msg.text || T.failed);
    if (resolve) resolve(text);
    else notice(engine, text, 3200);
    // A price that moved, a box sold out: read the box again.
    if (visit && Number(msg.owner) === visit.owner) refreshVisit(engine);
    return;
  }
  const cls = String(msg.class || '');
  const n = Math.max(0, Math.floor(Number(msg.n) || 0));
  const total = Math.max(0, Math.floor(Number(msg.total) || 0));
  // Once per purchase: the trade slice remembers the op (the buyer's side of the ledger's trade).
  if (engine.query?.('ledgerReceipt', op, engine) !== false && cls && n) {
    engine.pc.currants = Math.max(0, (engine.pc.currants || 0) - total);
    noteCurrants(engine.pc, -total, 'shop', { c: cls, n });
    ensureItem(cls);
    addItem(engine.inv, cls, n);
    // #922: each tool bought keeps the wear the store showed (the site's answer names them); #1055: and its words.
    arrivedCopies(engine, cls, Array.isArray(msg.points) ? msg.points.slice(0, n) : null, Array.isArray(msg.tags) ? msg.tags.slice(0, n) : null);
    engine.refreshPack?.();
    engine.updateHud?.();
    engine.playSound?.('PURCHASE_ITEM', { volume: 0.6 });
    // sellItem 1251-1261.
    for (const [at, badge] of BIG_SPENDERS) if (total >= at) engine.grantAchievement?.(badge);
    flush(engine);
  }
  const owner = Number(msg.owner);
  const name = visit?.owner === owner ? visit.name : 'them';
  // #1055: the copies' own words (a Cubimal's name and level), as the store listed them.
  const words = TOOL_CONDITION_CATALOG[cls] && Array.isArray(msg.tags) ? msg.tags.slice(0, n).map((t, i) => (t == null ? '' : copyNote(cls, Array.isArray(msg.points) ? msg.points[i] ?? null : null, t))) : [];
  notice(engine, T.bought(n, pluralOf(cls), labelOf(cls), total, name, words), 4200);
  if (visit?.owner === owner) {
    const local = visitLocal(msg.uid);
    const b = visitBox(local);
    if (b) b.stock = Math.max(0, Number(msg.stock) || 0);
    // #922: the tools sold were the box's oldest (#1055: their words and keys too; a key names a prefix, so the rest are asked again).
    if (b && Array.isArray(b.points)) b.points.splice(0, n);
    if (b && Array.isArray(b.tags)) b.tags.splice(0, n);
    if (b && Array.isArray(b.keys)) {
      b.keys = [];
      refreshVisit(engine);
    }
    setVisitCount(engine, local, Math.max(0, Number(msg.stock) || 0));
    if (win?.kind === 'store' && win.uid === local) {
      if (b && b.stock > 0) win.handle.update({ count: b.stock, ...storeView(engine, cls, b) });
      else win.handle.update({ count: 0, copies: [], points: [], keys: [] });
    }
    redraw(engine, true);
  }
  if (resolve) resolve('');
}

/**
 * The visited box's count (the hover names it, G1287) and its item, faint once sold out and whole again
 * once filled (I1217), with whatever it holds now when that is another thing (homes-feature drawBoxItem).
 */
function setVisitCount(engine, uid, stock, cls = '') {
  const piece = (visit?.pieces || []).find((p) => Number(p.item?.id) === uid);
  if (!piece) return;
  const other = Boolean(cls) && piece.item.display?.classTsid !== cls;
  const faint = !(piece.item.display?.count > 0);
  if (other) piece.item.display = { classTsid: cls, count: stock };
  if (piece.item.display) piece.item.display.count = stock;
  if ((other || faint !== !(stock > 0)) && piece.box && !piece.box.destroyed) homesFeature.drawBoxItem(engine.PIXI, piece.box, piece.item);
}

function cabinetMoved(engine, msg) {
  const op = String(msg.op || '');
  settle(op);
  const kind = String(msg.kind || '');
  if (msg.status !== 'settled') {
    if (win?.kind === 'cabinet' && win.owner === Number(msg.owner)) {
      win.handle.note(String(msg.text || T.failed), true);
      refreshVisitCabinet(engine);
    } else notice(engine, String(msg.text || T.failed), 3200);
    return;
  }
  const cls = String(msg.class || '');
  const n = Math.max(0, Math.floor(Number(msg.n) || 0));
  if (engine.query?.('ledgerReceipt', op, engine) !== false && cls && n) {
    if (kind === 'take') {
      ensureItem(cls);
      addItem(engine.inv, cls, n);
    } else if (kind === 'put') {
      plainCopiesLast(engine.toolState, cls, n);
      removeItem(engine.inv, cls, Math.min(n, countItem(engine.inv, cls)));
    }
    engine.refreshPack?.();
    flush(engine);
  }
  if (win?.kind === 'cabinet' && win.owner === Number(msg.owner) && win.uid === visitLocal(msg.uid)) {
    if (Array.isArray(msg.contents)) {
      win.slots = normalizeContents(win.cls, msg.contents, stackmax);
      win.handle.update(win.slots);
    } else refreshVisitCabinet(engine);
  }
  publish(engine);
}

async function refreshVisit(engine) {
  if (!visit) return;
  const owner = visit.owner;
  try {
    const data = await siteApi().street(owner);
    if (visit?.owner !== owner) return;
    visit.data = data;
    // The site's street answer names the house's key: in an apartment, a treehouse or a model home the key is that home's alone.
    visit.key = visit.key || houseKeyOpens(visit, data);
    for (const b of data?.boxes || []) setVisitCount(engine, visitLocal(b.uid), Number(b.stock) || 0, String(b.class || ''));
    if (win?.kind === 'store' && win.owner === owner) {
      const b = visitBox(win.uid);
      const was = win.handle.item();
      if (!b) win.handle.update({ count: 0, copies: [], points: [], keys: [] }, T.noLongerSelling, true);
      else if (Number(b.price) !== was.cost) {
        win.handle.update({ cost: Number(b.price), count: Number(b.stock), ...storeView(engine, win.cls, b) });
        engine.prompt?.({ title: T.priceChangedTitle, text: T.priceChanged(was.cost, Number(b.price)), choices: [{ label: T.thanks, value: true }] });
      } else win.handle.update({ count: Number(b.stock), ...storeView(engine, win.cls, b) });
    }
  } catch (err) {
    console.warn('[home-storage]', err?.message || err);
  }
  redraw(engine, true);
}

function wire(engine) {
  if (wired) return;
  client = engine.query?.('realtimeClient');
  if (!client?.on) return;
  wired = true;
  client.on('msg:sdb_bought', (msg) => bought(engine, msg));
  client.on('msg:cabinet_moved', (msg) => cabinetMoved(engine, msg));
  client.on('msg:sdb_sold', () => loadOwn(engine, { force: true }));
  client.on('msg:cabinet_changed', (msg) => {
    if (Number(msg.owner) === Number(client.me?.id)) loadOwn(engine, { force: true });
    else if (visit && Number(msg.owner) === visit.owner) {
      if (win?.kind === 'cabinet' && win.owner === visit.owner && win.uid === visitLocal(msg.uid)) refreshVisitCabinet(engine);
    }
  });
  client.on('msg:box_changed', (msg) => {
    if (!visit || Number(msg.owner) !== visit.owner) return;
    const local = visitLocal(msg.uid);
    const b = visitBox(local);
    if (b) b.stock = Math.max(0, Number(msg.stock) || 0);
    setVisitCount(engine, local, Math.max(0, Number(msg.stock) || 0));
    // #922 / #1055 / I595: someone else bought from a box of tools or tagged copies (Cubimals, notes, ...):
    // refresh from the site so remaining names, wear and purchase keys stay current.
    if (Array.isArray(b?.points) || Array.isArray(b?.tags) || Array.isArray(b?.keys)) {
      refreshVisit(engine);
      return;
    }
    if (win?.kind === 'store' && win.uid === local) win.handle.update({ count: b?.stock || 0 });
    redraw(engine, true);
  });
  client.on('msg:home_refresh', (msg) => {
    if (msg.what !== 'boxes' || Number(msg.owner) !== (win?.owner || visit?.owner)) return;
    if (visit && Number(msg.owner) === visit.owner) refreshVisit(engine);
    // G944 (M33): the owner moved things in or out of a cabinet; my open window of it shows them
    // (Glitch's cabinet was a bag in the shared location: bag_furniture_cabinet.js 452-466).
    if (win?.kind === 'cabinet' && win.owner === Number(msg.owner)) refreshVisitCabinet(engine);
  });
  // What the server never answered is asked again (the site settles each op once).
  client.on('hello', () => {
    const now = Date.now();
    for (const p of pending) if (now - p.at > RESEND_AFTER_MS) {
      const { t, at, ...frame } = p;
      client.send(t, frame);
    }
  });
}

// ~~ Verbs ~~

function verbsFor(target, engine) {
  const uid = Number(target?.state?.uid);
  if (target?.state?.owner) {
    const row = ownRow(uid);
    if (!row) return [];
    // G369: its style from its own menu, as any furniture's verbs.upgrade is (home-feature pieceStyleVerb).
    const style = homesFeature.pieceStyleVerb?.(uid, engine);
    // #1152: a box's under-shelf light and its dimmer, from its own menu too (home-feature pieceLightVerbs).
    const extra = [...(style ? [style] : []), ...(homesFeature.pieceLightVerbs?.(uid, engine) || [])];
    if (isCabinetClass(row.classTsid)) return [...cabinetVerbs({ canOpen: true, forSale: forSale(engine, row) }), ...extra];
    if (isSdbClass(row.classTsid)) return [...sdbOwnerVerbs(engine, row), ...extra];
    // bag_trophycase_base verbs.open: the owner only.
    // #960: a trophy case changes its style from its own menu too (js/trophy-case-styles.js).
    if (isTrophyCaseClass(row.classTsid)) return [{ id: 'case_open', label: OLD_STORAGE_TEXT.open, tooltip: OLD_STORAGE_TEXT.openTip, enabled: true, reason: '', primary: true }, ...extra];
    return [];
  }
  const row = (visit?.pieces || []).map((p) => p.item).find((p) => Number(p?.id) === uid);
  if (!row) return [];
  if (isCabinetClass(row.classTsid)) return cabinetVerbs({ canOpen: Boolean(visit?.key && visit.tower == null) });
  if (isSdbClass(row.classTsid)) {
    const b = visitBox(uid);
    return sdbVerbs({ ...row, display: b ? { classTsid: b.class, count: b.stock } : row.display, selling: Boolean(b?.stock > 0), price: b?.price || 0 }, { owner: false });
  }
  return [];
}

function runVerb(target, verbId, engine) {
  const uid = Number(target?.state?.uid);
  const own = Boolean(target?.state?.owner);
  const verb = verbsFor(target, engine).find((v) => v.id === verbId);
  if (verb && verb.enabled === false) {
    if (verb.reason) notice(engine, verb.reason, 2600);
    return true;
  }
  if (own && (verbId === 'upgrade' || verbId === 'change_style')) return homesFeature.openPieceStyle(uid, engine), true;
  if (own && homesFeature.runPieceLightVerb?.(uid, verbId, engine)) return true;
  if (verbId === 'cabinet_open') return openCabinet(engine, uid, { owner: own ? 0 : visit?.owner || 0 }), true;
  if (verbId === 'case_open') return (own ? openTrophyCase(engine, uid) : notice(engine, OLD_STORAGE_TEXT.ownerOnly, 2600)), true;
  if (verbId === 'sdb_purchase') {
    const row = (visit?.pieces || []).map((p) => p.item).find((p) => Number(p?.id) === uid);
    if (row) openStore(engine, row);
    return true;
  }
  const row = own ? ownRow(uid) : null;
  if (!row) return false;
  if (verbId === 'sdb_set_price' || verbId === 'sdb_edit_price') return openPricer(engine, row), true;
  if (verbId === 'sdb_stop') return setPrice(engine, row, 0).then((why) => why && notice(engine, why, 3200)), true;
  if (verbId === 'sdb_remove') return openRemove(engine, row), true;
  if (verbId === 'sdb_deposit') return openDeposit(engine, row), true;
  if (verbId === 'sdb_put_away') return openPutAway(engine), true;
  if (verbId === 'sdb_collect') return sdbCollect(engine, row), true;
  return false;
}

// ~~ QA ~~

function qa(engine) {
  if (typeof window === 'undefined') return;
  // G738: a QA lever (js/qa-gate.js): solo, or online on a local host only.
  exposeQA('groddleHomeStorage', {
    state: () => ({ where: where(engine), currants: engine.pc?.currants ?? null, drawn: [...drawn.keys()], window: storageWindowKind(), win: win ? { kind: win.kind, uid: win.uid, owner: win.owner, slots: win.slots } : null, ownBoxes: Object.fromEntries(ownBoxes), visit: visit ? { owner: visit.owner, key: visit.key, boxes: visit.data?.boxes || [] } : null, pending: pending.map((p) => p.op), last }),
    act(uid, verbId) {
      const e = drawn.get(Number(uid));
      if (!e?.target) return null;
      if (!verbId) {
        const own = verbsFor(e.target, engine);
        const extra = engine.query ? (globalThis.groddleHomeStreet?.storageSaleVerbs?.(uid) || []) : [];
        return [...own, ...extra].map((v) => `${v.id}${v.enabled === false ? '!' : ''}`);
      }
      if (verbId.startsWith('furn_')) return globalThis.groddleHomeStreet?.storageSaleRun?.(uid, verbId) ?? false;
      return runVerb(e.target, verbId, engine);
    },
    /** #1055: a box's hover line as a player reads it (the copies' words after the count). */
    hover: (uid) => {
      const h = drawn.get(Number(uid))?.target?.hoverLabel;
      return typeof h === 'function' ? h() : h || null;
    },
    open: (uid) => {
      const e = drawn.get(Number(uid));
      return e ? openCabinet(engine, Number(uid), { owner: e.owner ? 0 : visit?.owner || 0 }) : false;
    },
    put: (cls, n, slot = null, bag = '') => cabinetPutFromPack(engine, cls, n, { slot, bag }),
    take: (slot, n) => cabinetTakeToPack(engine, slot, n),
    move: (from, to) => cabinetMoveSlot(engine, from, to),
    // G683: a trophy case (the owner's): open it, put a stored trophy on it, take one down.
    caseOpen: (uid) => openTrophyCase(engine, Number(uid)),
    casePut: (cls, slot = null) => (win?.kind === 'trophycase' ? win.handle.put(cls, slot) : null),
    caseTake: (slot) => (win?.kind === 'trophycase' ? win.handle.take(slot) : null),
    buy: (n, price = null) => {
      if (win?.kind !== 'store') return Promise.resolve('no store open');
      return Promise.resolve(buy(engine, win.uid, win.cls, n, price ?? win.handle.item().cost, win.handle.item().points, win.handle.item().keys));
    },
    /** QA tamper: send a purchase as a modified client would, straight to the server. */
    rawBuy: (frame) => client?.send?.('sdb_buy', { op: newOpId('sdb'), ...frame }),
    price: (uid, p, slip = null) => {
      const row = ownRow(uid);
      return row ? setPrice(engine, row, p, null, slip) : Promise.resolve('no box');
    },
    /** I1653 (QA): what would go and what stays, and put it away ([{ cls, n }]). */
    putAwayRows: () => putAwayHere(engine),
    putAway: (list) => putAway(engine, list),
    deposit: (uid, cls, n) => {
      const row = ownRow(uid);
      return row ? sdbDeposit(engine, row, cls, n) : 0;
    },
    remove: (uid, n) => {
      const row = ownRow(uid);
      return row ? sdbRemove(engine, row, n) : 0;
    },
    collect: (uid) => {
      const row = ownRow(uid);
      return row ? sdbCollect(engine, row) : null;
    },
    refresh: () => (where(engine) === 'visit' ? refreshVisit(engine) : loadOwn(engine, { force: true })),
    flush: () => flush(engine),
    close: () => closeStorageWindow(),
    standNear(uid) {
      const e = drawn.get(Number(uid));
      const p = engine.player;
      if (!e || !p) return false;
      p.x = e.x - 40;
      p.vx = 0;
      return true;
    },
  });
}

/** QA (&sdbdemo=1, solo): seed a Storage Display Box + pack items and open the searchable Add an item dialog. */
let sdbDemoDone = false;
const SDB_DEMO_ITEMS = Object.freeze([
  ['all_spice', 24],
  ['apple', 12],
  ['bean_plain', 48],
  ['bun', 6],
  ['butterfly_lotion', 4],
  ['cherry', 19],
  ['egg_plain', 9],
  ['flour', 15],
  ['grain', 32],
  ['meat', 7],
  ['milk_butterfly', 11],
  ['pinch_of_salt', 20],
  ['plain_bubble', 14],
  ['plank', 10],
  ['sammich', 3],
  ['waffles', 5],
]);

/**
 * QA (I1217, solo): &sdbdemo=shop hangs six Storage Display Boxes on the wall, five selling and one that sold
 * out (the sale made as another player's is, applyOwnerOp); every other one faces the other way.
 */
const SDB_SHOP = Object.freeze([['cherry', 12, 5], ['plank', 30, 12], ['spinach', 8, 9], ['pumpkin_pie', 4, 1250], ['cheese', 6, 40], ['plain_crystal', 9, 18]]);

function runSdbShopDemo(engine, decor) {
  const { background: bg } = homesFeature._state?.()?.scene || {};
  const x0 = engine.player.x - (bg?.houseX || 0) - 542;
  SDB_SHOP.forEach(([cls, count, price], i) => {
    ensureItem(cls);
    const row = { id: decor.nextId++, classTsid: 'bag_furniture_sdb', slot: 'wall', x: Math.round(x0 + i * 82), y: 526, facingRight: i % 2 === 0, z: 30 + i, on: null, display: { classTsid: cls, count }, price, selling: true };
    decor.placed.push(row);
    if (cls === 'cheese') applyOwnerOp(decor, { kind: 'buy', uid: row.id, classTsid: cls, n: count });
  });
  changed(engine, { scene: true });
}

function runSdbDemo(engine) {
  const want = sdbDemoDone || mp(engine) ? '' : engine.param?.('sdbdemo');
  if (want !== '1' && want !== 'shop') return;
  const st = ownState();
  if (!st?.decor) return;
  sdbDemoDone = true;
  if (want === 'shop') return runSdbShopDemo(engine, st.decor);
  let row = (st.decor.placed || []).find((p) => isSdbClass(p.classTsid));
  if (!row) {
    row = { id: st.decor.nextId++, classTsid: 'bag_furniture_sdb', slot: 'floor', x: 520, y: 620, facingRight: true, z: 1, on: null };
    st.decor.placed.push(row);
    changed(engine, { scene: true });
  }
  for (const [cls, n] of SDB_DEMO_ITEMS) {
    if (countItem(engine.inv, cls) < n) addItem(engine.inv, cls, n - countItem(engine.inv, cls));
  }
  engine.refreshPack?.();
  const uid = row.id;
  setTimeout(() => {
    const live = ownRow(uid);
    if (live && where(engine) === 'own') openDeposit(engine, live);
  }, 120);
}

export const homeStorageFeature = {
  id: HOME_STORAGE_ID,

  init(engine) {
    engineRef = engine;
    ensureRareItems();
    qa(engine);
  },

  onTick(dtMs, now, engine) {
    if (!engine.started && engine.started !== undefined) return;
    engineRef = engine;
    const w = where(engine);
    if (mp(engine)) {
      wire(engine);
      if (w === 'own' && ownState().shared && Date.now() - ownLoadedAt > 30000) loadOwn(engine);
    }
    if (w !== 'visit' && visit && !readVisitScene(engine.streetTsid)) visit = null;
    // Leaving the room closes its windows (the source's dialogs ended with the location).
    if (win && ((win.owner === 0 && w !== 'own') || (win.owner && (w !== 'visit' || visit?.owner !== win.owner)))) closeStorageWindow();
    redraw(engine);
    if (w === 'own') runSdbDemo(engine);
  },

  onStreetClear(engine) {
    clearDrawn(engine);
    drawnKey = '';
    closeStorageWindow();
  },

  onStreetEnter(street, engine) {
    drawnKey = '';
    if (mp(engine) && where(engine) === 'own') loadOwn(engine, { force: true });
  },

  /**
   * home-street-mp-feature onVisit (and neighbours-mp-feature on a Tower floor): a visit scene was
   * built ({ owner, name, room, floor, key, spots }). The boxes and cabinets visitors reach are the
   * house's ground floor's (LedgerBoxes): none on an upper floor. Find Sellers (Austin 2026-11-29):
   * a Tower floor's boxes too (not its cabinets), for every visitor.
   */
  homeStorageVisit(info, engine) {
    if (engine?.mode !== 'multiplayer' || !visitPlace(info)) {
      visit = null;
      return null;
    }
    const tower = info.room === 'tower';
    // Apartment keys: in the apartment `key` is its key (neighbours-mp-feature passes visit.aptKey).
    visit = { owner: Number(info.owner), name: String(info.name || ''), key: info.key === true, tower: tower ? Number(info.floor) : null, apartment: info.room === 'apartment', treehouse: info.room === 'treehouse', model: info.room === 'model', lot: info.room === 'lot', roomNo: Number(info.roomNo) || 0, roomX: Number(info.spots?.roomX) || 0, roomY: Number(info.spots?.roomY) || 0, pieces: info.spots?.pieces || [], data: null };
    drawnKey = '';
    refreshVisit(engine);
    return null;
  },

  /**
   * I1415: a pack stack dropped on your own Storage Display Box asks how many (verbs.deposit `drop_many: true`,
   * InteractionMenuController.as 1338): the window the box's Deposit opens, of all you carry, starting at the
   * stack dragged. `onOk(n)` puts them in (homes-feature dropInBox). True: it asks.
   */
  homeDepositAsk({ cls, max, stack, onOk } = {}) {
    if (!cls || !(max > 1) || typeof onOk !== 'function') return null;
    openCountDialog({ title: T.depositHow(pluralOf(cls)), icon: iconOf(cls), label: labelOf(cls), max, kind: 'storageDrop', stack, verb: 'Deposit', onOk });
    return true;
  },

  /**
   * #1017: a trophy dropped on one of your trophy cases (homes-feature) goes in its next open slot
   * the way the case's Open puts one (casePut from furniture storage, then saved and redrawn; an open
   * case window shows it). The trophy must be in furniture storage already. Returns casePut's answer.
   */
  homeCaseFill(uid, cls, engine) {
    const row = ownRow(uid);
    if (!row || !isTrophyCaseClass(row.classTsid)) return { ok: false, reason: 'not_case' };
    const res = casePut(ownState().decor, row, cls);
    if (!res.ok) return res;
    last = `case:${row.id}:${normalizeCaseTrophies(row.classTsid, row.trophies).map((c) => c || '-').join('/')}`;
    changed(engine);
    if (win?.kind === 'trophycase' && win.uid === row.id) win.handle.update({ display: normalizeCaseTrophies(row.classTsid, row.trophies), stored: privateTrophies(ownState().decor) });
    publish(engine);
    return res;
  },

  /** Decorate's Arrange trophies (homes-feature furniturePop): the case's own window, as its Open shows it. */
  homeCaseOpen(uid, engine) {
    return openTrophyCase(engine, uid);
  },

  /** I919: whether a display box in the room you stand in is for sale (what it holds, or the box itself), so a make leaves it alone. */
  displayBoxForSale(row, engine) {
    if (!isSdbClass(row?.classTsid)) return false;
    if (forSale(engine, row) || boxShown(engine, row, true)?.selling) return true;
    // Online until the site has named the box: the word on its own row.
    return mp(engine) && !ownBoxes.has(ownUid(row.id)) && sdbSelling(row);
  },

  /** I919: a make took from display boxes here: the save, the room and the visitors' view follow, as after Remove. */
  displayBoxesUsed(engine) {
    if (mp(engine) && ownState().shared) flush(engine).then(() => client?.send?.('home_refresh', { what: 'boxes' }));
    changed(engine, { scene: true });
    return true;
  },

  /** I919: the site said a box here is not as this page has it: ask for the sales this game has not heard of. */
  displayBoxesAsk(engine) {
    if (mp(engine) && ownState().shared) loadOwn(engine, { force: true });
    return true;
  },

  verbsFor(target, engine) {
    return target?.classId === CLASS_STORAGE ? verbsFor(target, engine) : null;
  },

  runVerb(target, verbId, engine) {
    return target?.classId === CLASS_STORAGE ? runVerb(target, verbId, engine) : false;
  },

  /** homes-feature pick up (canPickup): a box with currants on it stays (online, the site's income). */
  storagePickupIncome(uid) {
    return ownBoxes.get(ownUid(uid))?.income || 0;
  },

  /** I1278: what a box still has to do on this floor before it may go: { selling, income } (online the site's word). */
  storageFloorHold(id) {
    const row = ownRow(id);
    const b = ownBoxes.get(ownUid(id));
    return { selling: b ? b.selling : Boolean(row && isSdbClass(row.classTsid) && row.selling === true), income: b?.income || 0 };
  },

  /**
   * I1278: the site moves a piece of mine to another floor of the save it has, in one step. The game is saved first,
   * so what it moves is what is here; an answer that got lost is asked for again under the same name, and changes
   * nothing twice. Somebody's take that this page had not heard of yet is applied, saved, and it asks once more.
   * Resolves to the site's answer; rejects with its words.
   */
  async storageFloorSend(body, engine) {
    const ask = { ...body, op: newOpId('hpf'), writer: saveStore.writer || '' };
    if ((await flush(engine)) === false) throw new Error(T.failed);
    let last = null;
    for (let i = 0; i < 3; i += 1) {
      try {
        return await siteApi().floor(ask);
      } catch (err) {
        last = err;
        const busy = err?.code === 'groddle_piece_busy';
        if (!busy && err?.status) throw err;
        if (busy) {
          await loadOwn(engine, { force: true });
          await flush(engine);
        }
      }
    }
    throw last;
  },

  /**
   * I1307: the site prices a style for several pieces of the save it has and takes it, all in one step. The game is
   * saved first, so the pieces it finds are the ones here; an answer that got lost is asked for again under the same
   * name, which pays nothing twice. Resolves to the site's answer; rejects with its words.
   */
  async storageStyleSend(body, engine) {
    const ask = { ...body, op: newOpId('hps'), writer: saveStore.writer || '' };
    if ((await flush(engine)) === false) throw new Error(T.failed);
    let last = null;
    for (let i = 0; i < 3; i += 1) {
      try {
        return await siteApi().style(ask);
      } catch (err) {
        last = err;
        if (err?.status && err.status < 500) throw err;
      }
    }
    throw last;
  },

  /** Put in <cabinet> on a pack stack's menu while a cabinet is open (the same move as a drag). */
  packVerbs(classTsid, engine) {
    if (win?.kind !== 'cabinet' || countItem(engine.inv, classTsid) < 1) return [];
    const why = accepts(classTsid);
    const row = win.owner ? null : ownRow(win.uid);
    const label = row ? cabinetTitle(row) : furnitureDef(win.cls)?.label || 'Cabinet';
    return [{ id: 'cabinet_put', sortGroup: 'put', label: `Put in ${label}`, enabled: !why, reason: why || '', tooltip: T.moveHere, primary: true }];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (verbId !== 'cabinet_put' || win?.kind !== 'cabinet') return false;
    // R18: the copy the menu was about goes in (game.js passes it for a class with copies).
    // #1886: the stack the menu is about goes in, as its drag does, not a whole stackmax of its class from every bag.
    const held = countItem(engine.inv, classTsid);
    const n = Math.min(held, engine.query?.('packFocused', classTsid, engine)?.count || held, Number.isFinite(stackmax(classTsid)) ? stackmax(classTsid) : held);
    cabinetPutFromPack(engine, classTsid, n, { copy: Number.isInteger(opts?.copy) ? opts.copy : null });
    return true;
  },

  /** I345 (features/item-finder-feature.js). */
  storageFinderPieces: (placed) => finderPieces(placed),
  storageFinderFurniture: (storage) => Object.entries(storage || {}).filter(([, n]) => Number(n) > 0).map(([cls, n]) => ({ cls, label: labelOf(cls), count: Number(n), icon: pieceArt(cls, '')?.path || iconOf(cls) })),
  storageFinderShow: (uid, opts, engine) => finderShow(engine, uid, opts),
  storageFinderLook: (row, opts, engine) => finderLook(engine, row, opts),

  save() {
    if (!pending.length) return undefined;
    return { pending };
  },

  restore(slice, engine) {
    pending = engine?.mode === 'multiplayer' && Array.isArray(slice?.pending)
      ? slice.pending.filter((p) => p && /^(sdb|cab)-[0-9a-f]{16}$/.test(String(p.op || '')) && (p.t === 'sdb_buy' || p.t === 'cabinet_move')).slice(-PENDING_KEEP)
      : [];
    visit = null;
    ownBoxes = new Map();
    ownLoadedAt = 0;
  },
};

export { SDB_PRICE_MAX };
