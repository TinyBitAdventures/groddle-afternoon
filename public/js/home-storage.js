/**
 * Storage in a house (ticket 51, register G404): cabinets and the Storage
 * Display Box, rules only (no Pixi, no DOM). features/home-storage-feature.js
 * draws them, asks the player and talks to the site; the site's
 * src/LedgerBoxes.php keeps the same rules for what crosses between players.
 *
 * Sources (tinyspeck/glitch-GameServerJS, CC0):
 * - items/bag_furniture_cabinet.js (bag_furniture_cabinet_base, with
 *   _smallcabinet, _wallcabinet, _largecabinet): classProps width x height
 *   slots (Cabinet 4x8 = capacity 32, "This cabinet has 32 slots."; Small
 *   4x4 = 16; Wall 3x3 = 9; Large 2x3 = 6, its file declares no capacity),
 *   rows_display rows shown at once (4, 4, 3, 3); verbs.open 294-340 for the
 *   owner or a key-holder (isOwner 452-466: container.owner or
 *   acl_keys_player_has_key), disabled "You can't add items while it's for
 *   sale."; cabinet_start sends cols, rows, rows_display and the stacks;
 *   canContain 437-444 refuses contraband, elements, trophies, anything not
 *   takeable and no_bag; canPickup 446-450 "You must empty the cabinet first.".
 * - glitch-client CabinetDialog.as: the grid (50 x 52 slots, 4 px apart,
 *   rows 18 px apart on shelves, a scroller past rows_display), Done, the
 *   drag tip "Move Here"; a slot takes a drop when it is empty or holds the
 *   same class under its stackmax (findDropTarget 571-599).
 * - items/bag_furniture_sdb.js: one class per box (class_type), capacity
 *   1000 stacks; verbs set_selling_price 219-263 ("Price per <name>",
 *   "Quantity: N", "Set price", 7 digits), stop_selling 265-302,
 *   edit_selling_price 304-327, remove 495-575, purchase 577-609 (never the
 *   owner: sell_to_owner is a debug prop), deposit 611-802, collect_currants
 *   804-853 (the income kept on the box); canPickup 878-883 (empty, and the
 *   currants collected first), canSell 885-888 (empty), canVend 890-894 (not
 *   while the box itself is for sale); checkEmpty 896-907 stops the selling
 *   when the box empties; getStoreInfo 1043-1061, isSelling 1072-1074,
 *   sellItem 1139-1278 (the count cut to the stock, the price checked, the
 *   buyer pays, the income goes on the box).
 *
 * Remake decisions:
 * - A placed cabinet keeps its slots on its own row (`contents`, an array of
 *   capacity slots, each null or { classTsid, count, points?, tags? }); `points` is
 *   each tool's wear (js/tools.js copies), one per unit, and `tags` each copy's
 *   own words (a Cubimal's name, a Still's Hooch ...: js/tools.js row.tags). The ledger counts
 *   what a cabinet holds as the save's own (site LedgerMath::holdings).
 * - A box keeps `display` ({ classTsid, count }, as before; #922 a tool's box adds
 *   `points`, each tool's own wear, displayCopies; #1055 `tags`, each copy's own
 *   words, displayTags), `selling` and
 *   `price` on its row. Online the site keeps the price and the income
 *   (groddle_home_boxes), never a client's word.
 * - Tools go in with their wear. A bag goes in whole, with what it holds and
 *   its name, and comes back out the same (#108: CabinetDialog.as onPackDrag
 *   "we don't want no stinking bags - YES WE DO!", and inventory_move moves a
 *   bag with its contents): the slot keeps `contents` ([{ classTsid, count,
 *   points? }]) and `name`, as a dropped bag does (js/world-items.js). The
 *   ledger counts them (site LedgerMath::holdings); a key-holder moves only
 *   empty bags (site LedgerBoxes::cabinetMove).
 */

import { cleanRoomNo, placeName, readPlaceName } from './home-rooms.js?v=6bb87bd6';
import { HOME_KINDS, HOME_KIND_ROOM_BOXES, ROOM_KINDS, isRoomOf } from './home-kinds.js?v=c82a73fb';
import { priceText } from './price.js?v=35cd2331';
import { COPY_TAG_JSON_MAX } from './copy-tags.js?v=4883dc8f';
import { OLD_CABINET_DEFS, OLD_STORAGE_TEXT, caseHasTrophies, isOldSdbClass } from './old-house-storage.js?v=220823ed';
import { canBeTraded } from './tradeable.js?v=74913b08';
import { ITEM_CATALOG } from './inventory.js?v=f2b875a0';
import { ITEM_PLURALS } from './item-plurals-data.js?v=62e96051';
import { FRIDGE_FOOD_CLASSES } from './pack-slots-data.js?v=f8e7a16b';
import { ESTATE_CLOSET_CLASS, ESTATE_CLOSET_SLOTS } from './estate-closet.js?v=9be9b798';
import { REFRIGERATOR_CLASS, REFRIGERATOR_SLOTS } from './refrigerator.js?v=80989f10';

/**
 * classProps width (cols), height (rows) and rows_display of each cabinet class: the 2012 four,
 * the Refrigerator (#1329 / I489, 64 food-only slots), and the 2011 houses' fourteen
 * (items/bag_cabinet_*.js, the same open and canContain: js/old-house-storage.js).
 */
export const CABINETS = Object.freeze({
  bag_furniture_cabinet: Object.freeze({ cols: 4, rows: 8, rowsDisplay: 4 }),
  bag_furniture_smallcabinet: Object.freeze({ cols: 4, rows: 4, rowsDisplay: 4 }),
  bag_furniture_wallcabinet: Object.freeze({ cols: 3, rows: 3, rowsDisplay: 3 }),
  bag_furniture_largecabinet: Object.freeze({ cols: 2, rows: 3, rowsDisplay: 3 }),
  [REFRIGERATOR_CLASS]: REFRIGERATOR_SLOTS,
  ...OLD_CABINET_DEFS,
  // An estate's built-in closet (js/estate-closet.js), as Glitch's cabinet behind the same doors.
  [ESTATE_CLOSET_CLASS]: ESTATE_CLOSET_SLOTS,
});

export const SDB_CLASS = 'bag_furniture_sdb';

/** set_selling_price input_max_chars 7, input_restrict 0-9. */
export const SDB_PRICE_MAX = 9999999;

/** StoreBuyUI.as updateMax: the most one purchase asks for (max_buy_override aside). */
export const SDB_BUY_MAX = 999;

/** The box holds a "virtually infinite" amount (capacity 1000 stacks); the remake's row keeps a count. */
export const SDB_COUNT_MAX = 1_000_000;

/** The source's words (file:line in each), and ours where marked. */
/** #1055: what tells the copies bought apart, after their name ("" for none; at most three, then "and N more"). */
function boughtWords(words) {
  const list = (Array.isArray(words) ? words : []).filter((w) => typeof w === 'string' && w);
  if (!list.length) return '';
  const shown = list.slice(0, 3).join(', ');
  return ` (${shown}${list.length > 3 ? `, and ${list.length - 3} more` : ''})`;
}

export const STORAGE_TEXT = Object.freeze({
  open: 'open',
  openTip: 'Inspect your storage', // bag_furniture_cabinet.js:303
  forSale: "You can't add items while it's for sale.", // :310, bag_furniture_sdb.js:672
  emptyCabinet: 'You must empty the cabinet first.', // :448
  emptyFridge: 'You must empty the refrigerator first.', // ours (#1329 / I489)
  emptySdb: 'You must empty the SDB first.', // bag_furniture_sdb.js:871
  collectFirst: 'The currants must be collected from this SDB first.', // :881
  done: 'Done', // CabinetDialog.as:104
  moveHere: 'Move Here', // CabinetDialog.as:442
  // Ours (Austin 2026-12-29): the two tidying buttons of your own cabinets and refrigerators.
  stackUp: 'Stack up',
  stackUpTip: 'Fill up part stacks and close the gaps',
  sort: 'Sort',
  sortTip: 'Stack up, then put things of a kind together',
  undo: 'Undo',
  undoTip: 'Put everything back where it was',
  stackedUp: 'Stacked up.',
  sorted: 'Sorted.',
  undone: 'Back as it was.',
  // I1324 (ours): Make may use what a cabinet of yours holds, after everything else, once its own switch is on.
  makingLabel: 'Use for making',
  makingHint: 'Make uses what is in here last, after your pack, Refrigerator and display boxes.',
  makingOn: 'Make can use what is in here.',
  makingOff: 'Make leaves this cabinet alone.',
  tidyAlready: 'Already tidy.',
  cantGoIn: "That can't go in there.", // ours: the source's drop just fails
  foodOnly: 'Only food and drinks can go in a refrigerator.', // ours (#1329 / I489)
  full: "I'm full!", // bag_furniture_sdb.js:738
  noRoom: "You don't have enough room for all of that!", // :542
  slots: (n) => `This cabinet has ${n} slots.`, // getDescExtras
  fridgeSlots: (n) => `This refrigerator has ${n} slots for food and drinks.`, // ours (#1329 / I489)
  fridgeSub: 'Food and drinks only', // ours (#1329 / I489)
  setSelling: 'set selling price',
  setSellingTip: "Start selling what's inside", // :228
  stopSelling: 'stop selling',
  stopSellingTip: "Stop selling what's inside", // :274
  editSelling: 'edit selling price',
  editSellingTip: "Change the sale price of what's inside", // :313
  remove: 'remove',
  removeTip: 'Click to remove an item', // :504
  removeHow: (plural) => `Remove how many ${plural}?`, // InteractionMenuController.as:1354
  deposit: 'deposit',
  depositTip: 'Add an item', // :620
  // I1653.
  putAway: 'put away',
  putAwayTitle: 'Put away',
  putAwayTip: 'What you carry, each into its own box here',
  putAwayGo: (n) => `Put away ${n}`,
  inItsBox: (n) => `${n} in its box`,
  staysPack: 'Stays in your pack',
  staysSelling: 'Stays: its box is selling',
  staysForSale: 'Stays: its box is up for sale',
  ofHave: (n) => `of ${n}`,
  putAwayDone: (n, boxes) => `You put away ${n} ${n === 1 ? 'thing' : 'things'} in ${boxes} ${boxes === 1 ? 'box' : 'boxes'}.`,
  depositHow: (plural) => `Deposit how many ${plural}?`,
  dropTip: 'Deposit', // :623
  noneLeft: (plural) => `You don't have anymore ${plural}.`, // :658
  nothingFits: "You don't have anything that can go in here", // :704
  oneKind: 'A Storage Display Box shows off one kind of thing at a time.', // ours (drop_ok_code refuses)
  purchase: 'purchase',
  purchaseTip: 'Buy some of it', // :595
  notForSale: 'Items not for sale!', // :595
  // calls1203 (Austin 2026-12-02, card sdbuntrade): the owner's box holding what may not trade (G1353).
  untradeable: 'Not for sale',
  untradeableWhy: (plural) => `Not for sale: ${plural} can't be traded.`,
  // Ours (2026-12-12): a Book bound before Books travelled, still without its site key (sdbUntradeable).
  bookUnready: 'Not for sale yet: take that book out and put it back, so its pages can travel.',
  collect: 'collect currants',
  collectTip: 'Receive the money collected', // :813
  collectTipN: (n) => `Receive the money collected: ${n.toLocaleString('en-US')} ${n === 1 ? 'currant' : 'currants'}`, // :815-821
  nothingToCollect: "There's nothing to collect.", // :829
  collected: (n, plural) => `You collected ${n.toLocaleString('en-US')} ${n === 1 ? 'currant' : 'currants'} from a Storage Display Box${plural ? ` for selling ${plural}` : ''}.`, // :846-853
  pricerTitle: (single) => `Price per ${single}`, // :244
  pricerQty: (n) => `Quantity: ${n}`, // :245
  setPrice: 'Set price', // :251
  priceHelp: 'Type a price of 1 currant or more. 0 stops the selling.', // ours
  // #1528 Keep back (ours: Glitch had no keep-back; Austin 2026-12-18, pick A).
  keepBack: 'Keep back',
  keepHelp: 'How many stay in the box, not for sale. 0 sells them all.',
  forSaleOfStack: (n, of) => `${n.toLocaleString('en-US')} of ${of.toLocaleString('en-US')} for sale`,
  allKept: 'All kept back, so none are for sale.',
  nowSelling: (plural, price) => `You're selling ${plural} for ${price.toLocaleString('en-US')} ${price === 1 ? 'currant' : 'currants'} each.`, // ours
  stopped: (plural) => `You stopped selling ${plural}.`, // buildVerbMessage 'stopped selling', ours in full
  // sellItem 1139-1278 and StoreBuyUI.as.
  noLongerSelling: 'Oops, that store is no longer selling.',
  zero: "You can't buy a negative/zero amount of things!",
  wrongStore: 'Oops, something went wrong with that store.',
  noLongerSells: 'Sorry, the store no longer sells that item.',
  priceMoved: 'Oops, the price appears to have changed underneath you. Please try your purchase again.',
  afford: "Sorry, you can't afford that.",
  cantFind: "I couldn't sell you that thing, because I couldn't find it :/",
  allOut: "We're all out!", // StoreBuyUI.as:596
  notEnough: "You don't have enough currants!", // :609
  youHave: (n) => `You have ${n.toLocaleString('en-US')} of these.`, // :215
  forSaleCount: (n) => `${n.toLocaleString('en-US')} for sale`, // :233
  priceEach: (n) => `Price ${priceText(n)}`, // :520 "Price 1,234₡"
  buyButton: (n, total) => `Buy: ${n.toLocaleString('en-US')} for ${priceText(total)}`, // :580 "Buy: 2 for 900₡"
  priceChangedTitle: 'Price changed!', // :249
  priceChanged: (was, now) => `The price for this item has just now changed, from ${priceText(was)} to ${priceText(now)}. I thought you would like to know.`, // :250
  thanks: 'Thanks!', // :252
  bought: (n, plural, single, total, owner, words = []) => `You bought ${n.toLocaleString('en-US')} ${n === 1 ? single : plural}${boughtWords(words)} from ${owner} for ${total.toLocaleString('en-US')} ${total === 1 ? 'currant' : 'currants'}.`, // ours; #1055 the copies' words
  soloNobody: 'Visitors to your house can buy what you sell here when you play online.', // ours
  keyOnly: 'Only the owner and their key-holders can open this.', // ours: the source shows no verb
  ownerTools: 'Only the owner can move tools in and out of a cabinet.', // ours (the ledger moves counts)
  ownerLook: 'This Note Pole has its own look. Only the owner can move it in or out of a cabinet.', // ours (#1861: the ledger moves counts)
  ownerBags: 'Only the owner can move a bag with things in it in or out of a cabinet.', // ours (#108: the ledger moves counts)
  offline: 'You are not connected to the game server right now.', // ours
  failed: 'That did not work. Try again in a moment.', // ours
});

const whole = (v, max = Number.MAX_SAFE_INTEGER) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};

const cleanKey = (v) => String(v || '').replace(/[^a-z0-9_]/gi, '').slice(0, 64);

export function isCabinetClass(cls) {
  return Object.prototype.hasOwnProperty.call(CABINETS, cls);
}

/** Whether a cabinet class only accepts food and drinks (I489 / #1329 Refrigerator). */
export function isFoodOnlyCabinet(cls) {
  return Boolean(CABINETS[cls]?.foodOnly);
}

/** Whether an item class is accepted inside a food-only refrigerator. */
export function isFridgeFood(cls) {
  return FRIDGE_FOOD_CLASSES.has(cleanKey(cls));
}

/** A Storage Display Box: the 2012 box or the old one (items/bag_sdb.js), which shows and keeps but never sells. */
export function isSdbClass(cls) {
  return cls === SDB_CLASS || isOldSdbClass(cls);
}

/** Whether a box class sells (set_selling_price, purchase, collect_currants are bag_furniture_sdb's alone). */
export function sdbSells(cls) {
  return cls === SDB_CLASS;
}

/** A piece the storage feature answers for (a cabinet or a box). */
export function isStorageClass(cls) {
  return isCabinetClass(cls) || isSdbClass(cls);
}

/**
 * #1752 (Bunny, I746; Austin 2026-12-23, Explainer dec-23-morning-calls A): may this placed piece be dragged
 * outside Decorate? Not a cabinet or a Storage Display Box: a click on one is for what it holds, and a mouse
 * that slipped a few pixels carried the box along and shut its menu. It moves in Decorate.
 */
export function movesLoose(item) {
  return Boolean(item) && !isStorageClass(item.classTsid);
}

/** { cols, rows, rowsDisplay, capacity } of a cabinet class, or null (onCreate: capacity = width * height). */
export function cabinetDef(cls) {
  const d = CABINETS[cls];
  return d ? { ...d, capacity: d.cols * d.rows } : null;
}

/** The most stacks a stored bag keeps (the biggest bag holds far fewer). */
export const BAG_HELD_MAX = 64;

/** One stack a stored bag holds: { classTsid, count, points?, tags? } or null. */
function cleanHeld(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const classTsid = cleanKey(raw.classTsid ?? raw.cls);
  const count = whole(raw.count, SDB_COUNT_MAX);
  if (!classTsid || !count) return null;
  const out = { classTsid, count };
  if (Array.isArray(raw.points)) {
    const pts = raw.points.slice(0, count).map((p) => (p == null ? null : Math.max(0, Math.floor(Number(p) || 0))));
    if (pts.some((p) => p != null)) out.points = pts;
  }
  if (Array.isArray(raw.tags)) {
    const tags = raw.tags.slice(0, count).map(slotTag);
    if (tags.some((t) => t != null)) out.tags = tags;
  }
  return out;
}

/** A stored bag's contents, cleaned, or null for none. */
export function cleanHeldList(raw) {
  const list = (Array.isArray(raw) ? raw : []).map(cleanHeld).filter(Boolean).slice(0, BAG_HELD_MAX);
  return list.length ? list : null;
}

/** One slot as saved: { classTsid, count, points?, tags?, contents?, name? } or null. */
function cleanSlot(raw, stackmax = () => Infinity) {
  if (!raw || typeof raw !== 'object') return null;
  const classTsid = cleanKey(raw.classTsid);
  const max = stackmax(classTsid);
  const count = whole(raw.count, Number.isFinite(max) ? max : SDB_COUNT_MAX);
  if (!classTsid || !count) return null;
  const out = { classTsid, count };
  if (Array.isArray(raw.points)) {
    const pts = raw.points.slice(0, count).map((p) => Math.max(0, Math.floor(Number(p) || 0)));
    if (pts.length) out.points = pts;
  }
  if (Array.isArray(raw.tags)) {
    const tags = raw.tags.slice(0, count).map(slotTag);
    if (tags.some((t) => t != null)) out.tags = tags;
  }
  // #108: a bag in a slot of its own keeps what it holds and its name.
  if (count === 1) {
    const held = cleanHeldList(raw.contents);
    if (held) out.contents = held;
    const name = typeof raw.name === 'string' ? raw.name.slice(0, 64).trim() : '';
    if (name) out.name = name;
    // Its specialization (js/pack-slots.js bagKeep checks the sort when the bag comes back out).
    const sort = cleanKey(raw.sort);
    if (sort) {
      out.sort = sort;
      if (raw.sortNamed === true && !name) out.sortNamed = true;
    }
  }
  return out;
}

/** Whether a slot is a bag with something in it or a name of its own (it moves whole, #108). */
export function slotHoldsBag(slot) {
  return Boolean(slot && (slot.contents?.length || slot.name || slot.sort));
}

/** A stored copy's words as the pack kept them (JSON-safe and small), else null. */
function slotTag(value) {
  if (value == null) return null;
  try {
    const text = JSON.stringify(value);
    return text && text.length <= COPY_TAG_JSON_MAX ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/**
 * A cabinet's slots as the save keeps them, cleaned: always `capacity` long,
 * null for an empty slot. A save from before cabinets held things has none,
 * and gets an empty cabinet.
 */
export function normalizeContents(cls, raw, stackmax) {
  const def = cabinetDef(cls);
  if (!def) return [];
  const list = Array.isArray(raw) ? raw : [];
  const out = [];
  for (let i = 0; i < def.capacity; i += 1) out.push(cleanSlot(list[i], stackmax));
  // Stacks past the end (a smaller cabinet class than the save had) move into the first free slots.
  for (const extra of list.slice(def.capacity)) {
    const slot = cleanSlot(extra, stackmax);
    const free = out.indexOf(null);
    if (slot && free >= 0) out[free] = slot;
  }
  return out;
}

/** Whether a row's cabinet has nothing in it (countContents). */
export function cabinetEmpty(row) {
  return !Array.isArray(row?.contents) || row.contents.every((s) => !s);
}

/** class -> count over a cabinet's slots (what a stored bag holds too). */
export function cabinetCounts(slots) {
  const out = {};
  for (const s of Array.isArray(slots) ? slots : []) {
    if (!s) continue;
    out[s.classTsid] = (out[s.classTsid] || 0) + s.count;
    for (const h of s.contents || []) out[h.classTsid] = (out[h.classTsid] || 0) + h.count;
  }
  return out;
}

/**
 * #1092: class -> count over everything a home keeps: furniture storage (shared by the floors, so
 * each storage object counts once), every cabinet's slots and the bags stored whole in them, and each
 * Storage Display Box's display. `decors` are the home's rooms (homes-feature homeRooms).
 */
export function homeHeldCounts(decors) {
  const out = {};
  const add = (cls, n) => {
    const v = Math.floor(Number(n));
    if (typeof cls === 'string' && cls && v > 0) out[cls] = (out[cls] || 0) + v;
  };
  const seen = new Set();
  for (const decor of Array.isArray(decors) ? decors : []) {
    if (!decor || typeof decor !== 'object') continue;
    if (decor.storage && typeof decor.storage === 'object' && !seen.has(decor.storage)) {
      seen.add(decor.storage);
      for (const [cls, n] of Object.entries(decor.storage)) add(cls, n);
    }
    for (const row of Array.isArray(decor.placed) ? decor.placed : []) {
      if (row?.display) add(row.display.classTsid, row.display.count);
      if (Array.isArray(row?.contents)) for (const [cls, n] of Object.entries(cabinetCounts(row.contents))) add(cls, n);
    }
  }
  return out;
}

export function slotsUsed(slots) {
  return (Array.isArray(slots) ? slots : []).filter(Boolean).length;
}

/**
 * Untakeable Greeter Badge stays out of cabinets (W14: bag_greeter_badge has no takeable include
 * so Glitch's bag_furniture_cabinet.js:441 refused it, and storing it in a cabinet while
 * greeters-feature syncBadge only checked the pack minted a duplicate 16-slot badge; #1682:
 * greeter_twig IS takeable in Glitch so cabinets allow it, and giveTwigBack checks storedCount).
 */
const CABINET_LOCKED_CLASSES = new Set(['bag_greeter_badge']);
/** #1874 (I848): seasonal keepsakes that stay no_drop/no_trade in the pack but may be stored away in a home cabinet. */
const CABINET_NO_DROP_ALLOWED = new Set(['string_of_lights']);

/**
 * canContain 437-444 (bag_furniture_cabinet.js; the same in every bag_cabinet_*): why a class can't go
 * in a cabinet, or null. `meta` says what the remake knows of the class: element, noSlot (furniture and
 * trophies, js/pack-slots.js takesNoSlot), blocked (no_drop: the House Radio, the Glitchmas keepsakes and hall pieces;
 * #1874 allows string_of_lights in personal cabinets while keeping it no_drop/no_trade),
 * noBag, noCabinet (soulbound/untakeable items such as Greeter Badge and Greeter Twig).
 * Glitch's quest items go in (its canContain has no quest-item test); `held` is the line for one a quest
 * of it may still want from the pack (js/keepsakes.js questHoldReason).
 */
export function cabinetRefusal(cls, meta = {}, cabinetCls = '') {
  const c = cleanKey(cls);
  const blocked = Boolean(meta.blocked) && !CABINET_NO_DROP_ALLOWED.has(c);
  if (!c || c === 'contraband' || CABINET_LOCKED_CLASSES.has(c) || meta.element || meta.noSlot || meta.trophy || blocked || meta.noBag || meta.noCabinet) {
    return { reason: 'cant', msg: STORAGE_TEXT.cantGoIn };
  }
  if (isFoodOnlyCabinet(cabinetCls) && !isFridgeFood(c)) {
    return { reason: 'food_only', msg: STORAGE_TEXT.foodOnly };
  }
  if (meta.held) return { reason: 'quest', msg: String(meta.held) };
  return null;
}

/** How many more of `cls` a slot takes: an empty slot a full stack, the same class up to its stackmax. */
export function slotRoom(slot, cls, max) {
  const cap = Number.isFinite(max) && max >= 1 ? Math.floor(max) : Infinity;
  if (!slot) return cap;
  if (slot.classTsid !== cls) return 0;
  return Math.max(0, cap - slot.count);
}

/** How many of `cls` the cabinet takes in all (into `slot` only, when named). */
export function cabinetRoom(slots, cls, max, slot = null) {
  if (Number.isInteger(slot)) return slot >= 0 && slot < slots.length ? slotRoom(slots[slot], cls, max) : 0;
  let room = 0;
  for (const s of slots) room += slotRoom(s, cls, max);
  return room;
}

/**
 * Puts up to `n` of `cls` in: into `slot` when named (an inventory move to a
 * slot, CabinetDialog onPackDragComplete), else topping up stacks of the class
 * first, then the first empty slots (bag.js addItemStack 191-232). `points`
 * is each tool's wear, in order. A bag with things in it, a name or a sort (`contents`,
 * `name`, #108; `sort`, `sortNamed`) goes alone into an empty slot. Mutates `slots`; returns how
 * many went in.
 */
export function cabinetPut(slots, cls, n, { slot = null, max = Infinity, points = null, tags = null, contents = null, name = '', sort = '', sortNamed = false } = {}) {
  const held = cleanHeldList(contents);
  const own = typeof name === 'string' ? name.slice(0, 64).trim() : '';
  const sorted = cleanKey(sort);
  if (held || own || sorted) {
    if (whole(n) < 1) return 0;
    const at = Number.isInteger(slot) ? slot : slots.indexOf(null);
    if (at < 0 || at >= slots.length || slots[at]) return 0;
    slots[at] = {
      classTsid: cls,
      count: 1,
      ...(held ? { contents: held } : {}),
      ...(own ? { name: own } : {}),
      ...(sorted ? { sort: sorted, ...(sortNamed === true && !own ? { sortNamed: true } : {}) } : {}),
    };
    return 1;
  }
  let left = whole(n);
  const pts = Array.isArray(points) ? [...points] : null;
  const tg = Array.isArray(tags) ? [...tags] : null;
  const fill = (i) => {
    const room = slotRoom(slots[i], cls, max);
    const k = Math.min(room, left);
    if (!k) return;
    const s = slots[i] || { classTsid: cls, count: 0 };
    const before = s.count;
    s.count += k;
    if (pts) {
      s.points = [...(s.points || []), ...pts.splice(0, k)];
    }
    // Each copy's own words, lined up with the units (null for one with none).
    if (tg || Array.isArray(s.tags)) {
      const had = Array.isArray(s.tags) ? s.tags.slice(0, before) : [];
      while (had.length < before) had.push(null);
      const came = tg ? tg.splice(0, k) : [];
      while (came.length < k) came.push(null);
      s.tags = [...had, ...came.map((t) => t ?? null)];
      if (!s.tags.some((t) => t != null)) delete s.tags;
    }
    slots[i] = s;
    left -= k;
  };
  if (Number.isInteger(slot)) {
    if (slot >= 0 && slot < slots.length) fill(slot);
  } else {
    for (let i = 0; i < slots.length && left; i += 1) if (slots[i]?.classTsid === cls) fill(i);
    for (let i = 0; i < slots.length && left; i += 1) if (!slots[i]) fill(i);
  }
  return whole(n) - left;
}

/**
 * Takes up to `n` of `cls` out: from `slot` when named, else from the last
 * stacks of the class first. Mutates `slots`; returns { taken, points, tags? } (the
 * wear of the tools that came out, when the stacks kept any). A bag that holds
 * something or has a name (#108) comes out only on its own, by its slot, with
 * `contents` and `name` in the answer.
 */
export function cabinetTake(slots, cls, n, { slot = null } = {}) {
  let left = whole(n);
  const points = [];
  const tags = [];
  if (Number.isInteger(slot) && slotHoldsBag(slots[slot])) {
    const s = slots[slot];
    if (s.classTsid !== cls || !left) return { taken: 0, points };
    slots[slot] = null;
    return { taken: 1, points, ...(s.contents ? { contents: s.contents } : {}), ...(s.name ? { name: s.name } : {}), ...(s.sort ? { sort: s.sort, ...(s.sortNamed ? { sortNamed: true } : {}) } : {}) };
  }
  const takeAt = (i) => {
    const s = slots[i];
    if (!s || s.classTsid !== cls || !left || slotHoldsBag(s)) return;
    const k = Math.min(s.count, left);
    const was = s.count;
    s.count -= k;
    if (Array.isArray(s.points)) points.push(...s.points.splice(s.points.length - k, k));
    // The units that leave are the last ones: their words with them.
    const words = Array.isArray(s.tags) ? s.tags.slice(0, was) : [];
    while (words.length < was) words.push(null);
    tags.push(...words.splice(words.length - k, k));
    if (Array.isArray(s.tags)) {
      if (words.some((t) => t != null)) s.tags = words;
      else delete s.tags;
    }
    left -= k;
    if (s.count <= 0) slots[i] = null;
  };
  if (Number.isInteger(slot)) takeAt(slot);
  else for (let i = slots.length - 1; i >= 0 && left; i -= 1) takeAt(i);
  // `tags` only when a unit that left had words (lined up with the units taken, null for one with none).
  return { taken: whole(n) - left, points, ...(tags.some((t) => t != null) ? { tags } : {}) };
}

/**
 * A drag inside the cabinet (CabinetDialog onSlotMouseUp): a stack to an
 * empty slot moves; onto the same class it tops that stack up (the rest
 * stays); anything else swaps. Mutates `slots`; returns whether it changed.
 */
export function cabinetMove(slots, from, to, max = Infinity) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from === to) return false;
  if (from < 0 || to < 0 || from >= slots.length || to >= slots.length || !slots[from]) return false;
  const a = slots[from];
  const b = slots[to];
  if (b && b.classTsid === a.classTsid && !slotHoldsBag(a) && !slotHoldsBag(b)) {
    const moved = cabinetTake(slots, a.classTsid, slotRoom(b, a.classTsid, max), { slot: from });
    if (!moved.taken) return false;
    cabinetPut(slots, a.classTsid, moved.taken, { slot: to, max, points: moved.points.length ? moved.points : null, tags: moved.tags || null });
    return true;
  }
  slots[to] = a;
  slots[from] = b || null;
  return true;
}

/**
 * Stack up (Austin 2026-12-29, players' ask; a bag's Stack Up, ours for a cabinet): part stacks of a class fill
 * the earlier ones, then the gaps close, everything else in the order it stood. Each unit keeps its wear and
 * words (cabinetMove). Mutates `slots`; returns whether anything moved.
 */
export function cabinetStackUp(slots, max = () => Infinity) {
  const before = JSON.stringify(slots);
  for (let to = 0; to < slots.length; to += 1) {
    const s = slots[to];
    if (!s || slotHoldsBag(s)) continue;
    const cap = max(s.classTsid);
    for (let from = to + 1; from < slots.length && slotRoom(slots[to], s.classTsid, cap) > 0; from += 1) {
      const f = slots[from];
      if (f?.classTsid === s.classTsid && !slotHoldsBag(f)) cabinetMove(slots, from, to, cap);
    }
  }
  const held = slots.filter(Boolean);
  slots.splice(0, slots.length, ...held, ...Array(slots.length - held.length).fill(null));
  return JSON.stringify(slots) !== before;
}

/**
 * Sort: stacked up, then by `rank(slot)` (a list of numbers and words, the first that differs decides). Things that
 * tie keep the order they stood in. Mutates `slots`; returns whether anything moved.
 */
export function cabinetSort(slots, { max = () => Infinity, rank = (s) => [s.classTsid] } = {}) {
  const before = JSON.stringify(slots);
  cabinetStackUp(slots, max);
  const rows = slots.filter(Boolean).map((s, at) => ({ s, at, key: rank(s) }));
  const cmp = (a, b) => {
    for (let i = 0; i < Math.max(a.key.length, b.key.length); i += 1) {
      const x = a.key[i];
      const y = b.key[i];
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'en', { numeric: true });
      if (d) return d;
    }
    return b.s.count - a.s.count || a.at - b.at;
  };
  rows.sort(cmp).forEach((r, i) => { slots[i] = r.s; });
  return JSON.stringify(slots) !== before;
}

// —— The Storage Display Box ——

/**
 * isSelling 1072-1074: something in it, selling, and a price. And something that may trade: a box of
 * something untradeable (the Greeter Twig, G1353; #996, Austin 2026-12-04: such a thing goes in for
 * display only) sells nothing, the site lists it to nobody (LedgerBoxes::shown, ::mine) and refuses
 * its buy (::buy), and its owner and visitors see it as not for sale (calls1203, #996).
 */
export function sdbSelling(box) {
  return sdbSells(box?.classTsid ?? SDB_CLASS) && Boolean(box?.display?.count > 0 && box.selling === true && whole(box.price) > 0) && !sdbUntradeable(box);
}

/** A box's class in the plural for its words ("Greeter Twigs"): the row's own, else the item file's name_plural. */
function displayPlural(display) {
  const cls = display?.classTsid || '';
  const meta = ITEM_CATALOG[cls];
  return display?.plural || meta?.namePlural || ITEM_PLURALS[cls] || (meta?.label ? `${meta.label}s` : cls);
}

/**
 * calls1203: a box holding a class that may never go to another player (js/tradeable.js), so not for sale.
 * 2026-12-12: a Book may be sold as any item, its words carried as its site key (js/copy-tags.js `book`);
 * one with words and no key yet (bound before Books travelled) would reach its buyer blank, so it is not
 * for sale until it goes back through the pack, where the game publishes it (js/book-travel.js).
 */
export function sdbUntradeable(box) {
  return Boolean(box?.display?.count > 0 && box.display.classTsid && (!canBeTraded(box.display.classTsid) || sdbBookUnready(box)));
}

/** A box of Books one of which has words and no site key yet (see sdbUntradeable). */
function sdbBookUnready(box) {
  if (box?.display?.classTsid !== 'book') return false;
  const tags = Array.isArray(box.display.tags) ? box.display.tags.slice(0, whole(box.display.count)) : [];
  return tags.some((t) => t && typeof t === 'object' && Array.isArray(t.pages) && !(typeof t.key === 'string' && t.key));
}

/** Why a box is not for sale, in plain words (sdbUntradeable). */
export function sdbNotForSaleWhy(box) {
  return sdbBookUnready(box) && canBeTraded('book') ? STORAGE_TEXT.bookUnready : STORAGE_TEXT.untradeableWhy(displayPlural(box?.display));
}

/** set_selling_price's answer (onInputBoxResponse 1081-1106): the first 7 characters' digits; null when none. */
export function parseSdbPrice(text) {
  const digits = String(text ?? '').slice(0, 7).replace(/[^0-9]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isInteger(n) && n >= 0 && n <= SDB_PRICE_MAX ? n : null;
}

/** #1528 (ours): the pricer's Keep back, its first 7 characters' digits (as the price); blank is 0. */
export function parseSdbKeep(text) {
  const digits = String(text ?? '').trim().slice(0, 7).replace(/[^0-9]/g, '');
  const n = digits ? Number(digits) : 0;
  return Number.isInteger(n) ? Math.max(0, Math.min(SDB_COUNT_MAX, n)) : 0;
}

/**
 * #1528 Keep back (ours: Glitch had no keep-back; Austin 2026-12-18, pick A): how many of the box's
 * stack stay unsold, `keep` on its row (online the site keeps its own, groddle_home_boxes.keep_back,
 * never a client's word). 0 to the stack: a stack that dropped below it (the owner took some out)
 * is all kept. The kept ones are the newest (a sale takes the oldest first).
 */
export function sdbKept(box, count = null) {
  const stack = whole(count ?? box?.display?.count);
  return Math.max(0, Math.min(whole(box?.keep), stack));
}

/** #1528: what a box has for sale: its stack (`count`, the site's when given) less what it keeps back. */
export function sdbForSaleCount(box, count = null) {
  const stack = whole(count ?? box?.display?.count);
  return Math.max(0, stack - sdbKept(box, stack));
}

/**
 * I845: a slip as a box's own row keeps it, one line of 140 characters. Offline only: online the site keeps
 * the words (groddle_home_boxes.slip, js/box-slip.js), never a row.
 */
export const keptSlip = (raw) => (typeof raw === 'string' ? [...raw.replace(/\s+/g, ' ').trim()].slice(0, 140).join('').trim() : '');

/**
 * onInputBoxResponse 1088-1101: a price over 0 sells, 0 stops. Only with
 * something in the box (1085) and not while the box itself is for sale
 * (canVend). Mutates the row; returns { ok, selling, price, keep? } or { ok:false, msg }.
 * #1528 `keep`: the Keep back, capped to the stack (none named leaves the row's; 0 takes it off).
 * I845 `slip`: the seller's few words, kept while the box sells (none named leaves the row's; '' takes them off).
 */
export function setSdbPrice(box, price, { forSale = false, keep = null, slip = null } = {}) {
  if (!box || !isSdbClass(box.classTsid)) return { ok: false, reason: 'not_box', msg: STORAGE_TEXT.wrongStore };
  if (forSale) return { ok: false, reason: 'for_sale', msg: STORAGE_TEXT.forSale };
  if (!box.display?.count) return { ok: false, reason: 'empty', msg: STORAGE_TEXT.noLongerSelling };
  const p = Math.floor(Number(price));
  if (p > 0 && sdbUntradeable(box)) return { ok: false, reason: 'untradeable', msg: sdbNotForSaleWhy(box) };
  if (!Number.isFinite(p) || p < 0 || p > SDB_PRICE_MAX) return { ok: false, reason: 'price', msg: STORAGE_TEXT.priceHelp };
  if (p > 0) {
    box.price = p;
    box.selling = true;
  } else {
    delete box.selling;
    delete box.slip;
  }
  if (slip != null && box.selling) {
    box.slip = keptSlip(slip);
    if (!box.slip) delete box.slip;
  }
  if (keep != null) box.keep = Math.max(0, Math.min(whole(keep), whole(box.display.count)));
  if (box.keep != null && !(box.keep > 0)) delete box.keep;
  return { ok: true, selling: box.selling === true, price: whole(box.price), ...(box.keep > 0 ? { keep: box.keep } : {}) };
}

/*
 * #922: a box's tools, one per unit (display.points, beside the count): each copy's own wear, uses,
 * charges or contents (js/tools.js copies), null for a new one. Glitch's box was a bag of item
 * stacks, a tool one to a stack with its own points_remaining (tool_base), so each tool kept its own
 * wear in the box. A sale takes the oldest first (sellItem 1215-1219 runs remove, whose
 * apiBagGetItems hands back the bag's stacks in order); a deposit goes in after the rest. The
 * owner's Remove takes the newest (ours: Glitch's remove also took the oldest, but the oldest may
 * be sold already at the site while the owner's save has not heard, and the buyer must get the one
 * they were shown).
 */

/** One copy's points as a box keeps them: a whole number, or null for a new one. */
export function boxCopyPoint(p) {
  if (p == null || p === '') return null;
  const n = Math.floor(Number(p));
  return Number.isFinite(n) ? Math.max(0, Math.min(1_000_000, n)) : null;
}

/** A box's copies, as many as it holds (null for each new one), or null when it keeps none (not a tool). */
export function displayCopies(display) {
  if (!display || !Array.isArray(display.points)) return null;
  const count = whole(display.count, SDB_COUNT_MAX);
  const out = display.points.slice(0, count).map(boxCopyPoint);
  while (out.length < count) out.push(null);
  return out;
}

/**
 * `n` copies into a box after the rest (`points` theirs, missing ones new). Called once the count
 * has gone up by `n`: the copies already there are the first count - n.
 */
export function addDisplayCopies(display, n, points = []) {
  const k = whole(n, SDB_COUNT_MAX);
  const have = displayCopies({ count: Math.max(0, whole(display.count, SDB_COUNT_MAX) - k), points: Array.isArray(display.points) ? display.points : [] });
  const list = Array.isArray(points) ? points : [];
  display.points = [...have, ...Array.from({ length: k }, (_, i) => boxCopyPoint(list[i]))];
  return display.points;
}

/**
 * `n` copies out of a box, the newest (`front`: the oldest, a sale's), their points in box order.
 * The count is the caller's; a box that keeps no copies gives [].
 */
export function takeDisplayCopies(display, n, { front = false } = {}) {
  const have = displayCopies(display);
  if (!have) return [];
  const k = Math.min(have.length, whole(n, SDB_COUNT_MAX));
  const out = front ? have.splice(0, k) : have.splice(have.length - k, k);
  display.points = have;
  return out;
}

/** Keep a box's copies as many as its count after a count went down elsewhere (the newest go). */
export function trimDisplayCopies(display) {
  if (!display) return;
  const count = whole(display.count, SDB_COUNT_MAX);
  if (Array.isArray(display.points) && display.points.length > count) display.points.length = count;
  if (Array.isArray(display.tags) && display.tags.length > count) display.tags.length = count;
}

/*
 * #1055 (Austin 2026-12-07, "Yes, as Glitch" and "Yes, sellable"): a box keeps each copy's own words
 * too (display.tags beside display.points, lined up the same way: a Cubimal's name and battle level, a
 * note's or a Book's title and words, a Teleportation Script's destination, the Gazette's day, a lit
 * pumpkin's phrases, a Still's Hooch, a Draught's Giant, a Plop's seeds; js/tools.js copyTagKind),
 * as the pack, a cabinet slot and a stack on the ground keep them (js/whole-stack.js STACK_FIELDS).
 * Glitch's box held the item itself (bag_furniture_sdb.js deposit 718-802 addItemStack), so its
 * instance props stayed with it. Kept as the pack kept them (the owner's own words); the site cleans
 * them before anyone else sees them (groddle-afternoon-site src/LedgerBoxes.php shownWords).
 */

/** A box's copies' words, as many as it holds (null for one with none), or null when it keeps none. */
export function displayTags(display) {
  if (!display || !Array.isArray(display.tags)) return null;
  const count = whole(display.count, SDB_COUNT_MAX);
  const out = display.tags.slice(0, count).map(slotTag);
  while (out.length < count) out.push(null);
  return out;
}

/**
 * `n` copies' words into a box after the rest (`tags` theirs, null for one with none). Called once the
 * count has gone up by `n`. A box whose copies hold no words keeps no list.
 */
export function addDisplayTags(display, n, tags = []) {
  const k = whole(n, SDB_COUNT_MAX);
  const have = displayTags({ count: Math.max(0, whole(display.count, SDB_COUNT_MAX) - k), tags: Array.isArray(display.tags) ? display.tags : [] });
  const list = Array.isArray(tags) ? tags : [];
  const out = [...have, ...Array.from({ length: k }, (_, i) => slotTag(list[i]))];
  if (out.some((t) => t != null)) display.tags = out;
  else delete display.tags;
  return display.tags || null;
}

/**
 * `n` copies out of a box, whole: their points and their words in box order, the newest (`front`: the
 * oldest, a sale's). The count is the caller's. `points` is [] and `tags` null for a box that keeps none.
 */
export function takeDisplayStack(display, n, { front = false } = {}) {
  const points = takeDisplayCopies(display, n, { front });
  const have = displayTags(display);
  if (!have) return { points, tags: null };
  const k = Math.min(have.length, whole(n, SDB_COUNT_MAX));
  const tags = front ? have.splice(0, k) : have.splice(have.length - k, k);
  if (have.some((t) => t != null)) display.tags = have;
  else delete display.tags;
  return { points, tags: tags.some((t) => t != null) ? tags : null };
}

const sameWords = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * #1055: the copies a sale took, by their words (`sold`: each sold copy's words as the owner's box kept
 * them, the site's LedgerBoxes op), out of a box: each one is found by its words wherever it stands now,
 * so a copy the owner took back meanwhile is never taken twice (the box loses another in its place) and
 * a copy the buyer has is never left in the box. A sold copy with no words goes off the front, as
 * before. Mutates the box (its count too). Returns { taken, missing }: missing, the sold words the box
 * no longer holds (those copies are in the owner's pack now: js/features/home-storage-feature.js takes
 * those very copies from it).
 */
export function takeSoldCopies(display, sold = [], n = sold.length) {
  const count = whole(display?.count, SDB_COUNT_MAX);
  const want = Math.min(whole(n, SDB_COUNT_MAX), SDB_COUNT_MAX);
  const words = Array.isArray(sold) ? sold.slice(0, want) : [];
  const tags = displayTags(display) || [];
  const points = displayCopies(display);
  const gone = new Set();
  const missing = [];
  for (const t of words) {
    if (t == null) continue;
    const at = tags.findIndex((have, i) => !gone.has(i) && have != null && sameWords(have, t));
    if (at >= 0) gone.add(at);
    else missing.push(t);
  }
  // The rest (no words, or more than the words named) off the front, skipping copies with words a sale named nothing of.
  let rest = want - words.filter((t) => t != null).length;
  for (let i = 0; i < count && rest > 0; i += 1) {
    if (gone.has(i) || tags[i] != null) continue;
    gone.add(i);
    rest -= 1;
  }
  for (let i = 0; i < count && rest > 0; i += 1) {
    if (gone.has(i)) continue;
    gone.add(i);
    rest -= 1;
  }
  const keep = (list) => list.filter((_, i) => !gone.has(i));
  if (points) display.points = keep(points);
  if (Array.isArray(display?.tags)) {
    const left = keep(tags);
    if (left.some((t) => t != null)) display.tags = left;
    else delete display.tags;
  }
  if (display) display.count = Math.max(0, count - gone.size);
  return { taken: gone.size, missing };
}

/**
 * I1217: what a sold-out box sold, '' for none: its row's `soldOut`, the source's previous_class_type
 * (bag_furniture_sdb.js checkEmpty 898, drawn faint by getExtraConfig 929-941 to everyone). A class and
 * nothing more, for the picture: no count, never stock, and nothing at all while the box holds something.
 */
export function sdbSoldOut(box) {
  if (!sdbSells(box?.classTsid) || box.display?.count > 0) return '';
  return typeof box.soldOut === 'string' ? cleanKey(box.soldOut) : '';
}

/** I1217: how faint that picture is (getExtraConfig 930: item_sd.opacity = .4). */
export const SDB_SOLD_OUT_ALPHA = 0.4;

/**
 * checkEmpty 896-907: an emptied box stops selling (its price stays for next time, its slip does not: I845).
 * I1217: `sold`, the last one was bought, so the box remembers what it was; its owner's own take forgets it.
 */
export function sdbCheckEmpty(box, { sold = false } = {}) {
  if (box?.display?.count > 0) return false;
  if (box) {
    const was = sold && sdbSells(box.classTsid) ? cleanKey(box.display?.classTsid) : '';
    if (was) box.soldOut = was;
    else delete box.soldOut;
    delete box.display;
    delete box.selling;
    delete box.slip;
  }
  return true;
}

/**
 * getStoreInfo 1043-1061: what a box sells, { classTsid, cost, count }, or
 * null when it isn't selling. `stock` (online, the site's count, already less
 * the Keep back) stands for the box's own when given; the box's own is less
 * its Keep back (#1528), and a box that keeps it all sells nothing.
 */
export function sdbStoreItem(box, stock = null) {
  if (!sdbSelling(box)) return null;
  const count = stock == null ? sdbForSaleCount(box) : whole(stock);
  return count > 0 ? { classTsid: box.display.classTsid, cost: whole(box.price), count } : null;
}

/**
 * sellItem 1150-1216: the count cut to what is for sale, the price as shown
 * checked against the box's, the buyer's purse. Returns { ok, n, total } or
 * { ok:false, why, msg }.
 */
export function sdbQuote(item, { count, price, currants }) {
  if (!item) return { ok: false, why: 'gone', msg: STORAGE_TEXT.noLongerSelling };
  const want = Math.floor(Number(count));
  if (!Number.isFinite(want) || want <= 0) return { ok: false, why: 'zero', msg: STORAGE_TEXT.zero };
  const n = Math.min(want, item.count);
  if (price != null && Math.floor(Number(price)) !== item.cost) return { ok: false, why: 'price', msg: STORAGE_TEXT.priceMoved };
  const total = n * item.cost;
  if (Math.floor(Number(currants) || 0) < total) return { ok: false, why: 'short', msg: STORAGE_TEXT.afford };
  return { ok: true, n, total };
}

/** StoreBuyUI.as updateMax: the most the buyer can ask for now (0: nothing). */
export function sdbBuyMax(item, currants) {
  if (!item) return 0;
  return Math.max(0, Math.min(Math.floor((Number(currants) || 0) / item.cost), item.count, SDB_BUY_MAX));
}

/**
 * I1653 (Glitch filled one box at a time): what you carry that has a box showing it in this room, one row a kind, in the
 * boxes' order: [{ cls, id, inBox, have, stays }]. `boxes`: [{ id, cls, count, selling, forSale }]; `held(cls)`: how many
 * you carry, in bags too; `leave(cls, id)`: true for a kind left out (a tool, what a box refuses). Two boxes of one kind
 * fill the first that can take it. stays: '' or why it can not go ('selling', 'sale'). PURE.
 */
export function putAwayRows(boxes, held, leave = () => false) {
  const rows = new Map();
  for (const box of boxes || []) {
    const have = box?.cls ? whole(held(box.cls)) : 0;
    if (!have || leave(box.cls, box.id)) continue;
    const stays = box.forSale ? 'sale' : box.selling ? 'selling' : '';
    const was = rows.get(box.cls);
    if (was && (!was.stays || stays)) continue;
    rows.set(box.cls, { cls: box.cls, id: box.id, inBox: whole(box.count), have, stays });
  }
  return [...rows.values()];
}

/**
 * The verbs a box shows (sort_on order), for its owner or a visitor.
 * `forSale`: the box itself is up for sale (furniture_base); `income` the
 * currants waiting on it (online; the owner's alone); `has` whether the
 * owner has more of its class to deposit; `fits` whether anything at all fits; `putAway` how many boxes here have
 * something waiting in the pack (I1653: the row shows from two).
 */
export function sdbVerbs(box, { owner = false, forSale = false, income = 0, has = true, fits = true, online = false, putAway = 0 } = {}) {
  const T = STORAGE_TEXT;
  const v = (id, label, tooltip, enabled = true, reason = '', extra = {}) => ({ id, label, tooltip, enabled, reason, ...extra });
  if (!sdbSells(box?.classTsid ?? SDB_CLASS)) {
    // items/bag_sdb.js: remove and deposit, no more (a visitor sees no verb: the owner's alone).
    if (!owner) return [];
    const out = [];
    if (box?.display?.count > 0) out.push(v('sdb_remove', T.remove, 'Remove an item'));
    let dep = v('sdb_deposit', T.deposit, T.depositTip, true, '', { primary: !(box?.display?.count > 0) });
    if (box?.display?.count > 0 && !has) dep = { ...dep, enabled: false, reason: T.noneLeft(displayPlural(box.display)) };
    else if (!fits) dep = { ...dep, enabled: false, reason: T.nothingFits };
    out.push(dep);
    if (putAway >= 2) out.push(v('sdb_put_away', T.putAway, T.putAwayTip));
    return out;
  }
  if (!owner) {
    if (sdbSelling(box)) return [v('sdb_purchase', T.purchase, T.purchaseTip, true, '', { primary: true })];
    // #996: what may not trade is in the box for display only, and a visitor is told why.
    if (!forSale && sdbUntradeable(box)) return [v('sdb_purchase', T.purchase, T.purchaseTip, false, sdbNotForSaleWhy(box))];
    return [v('sdb_purchase', T.purchase, T.purchaseTip, false, forSale ? '' : T.notForSale)];
  }
  const out = [];
  const full = Boolean(box?.display?.count > 0);
  const selling = sdbSelling(box);
  // calls1203: what may not trade is shown as not for sale, the pricer off with the reason.
  if (full && !forSale && sdbUntradeable(box)) out.push(v('sdb_set_price', T.setSelling, T.setSellingTip, false, sdbNotForSaleWhy(box)));
  else if (full && !forSale && !selling) out.push(v('sdb_set_price', T.setSelling, T.setSellingTip));
  if (!forSale && selling) out.push(v('sdb_stop', T.stopSelling, T.stopSellingTip));
  if (!forSale && selling) out.push(v('sdb_edit_price', T.editSelling, T.editSellingTip));
  if (full) out.push(v('sdb_remove', T.remove, T.removeTip));
  // deposit's conditions 638-670.
  let dep = v('sdb_deposit', T.deposit, T.depositTip, true, '', { primary: !full });
  if (forSale) dep = { ...dep, enabled: false, reason: T.forSale };
  else if (full && !has) dep = { ...dep, enabled: false, reason: T.noneLeft(displayPlural(box.display)) };
  else if (!fits) dep = { ...dep, enabled: false, reason: T.nothingFits };
  out.push(dep);
  if (putAway >= 2) out.push(v('sdb_put_away', T.putAway, T.putAwayTip));
  if (!forSale) {
    const n = whole(income);
    out.push(v('sdb_collect', T.collect, n ? T.collectTipN(n) : T.collectTip, n > 0, n > 0 ? '' : T.nothingToCollect, online ? {} : { solo: true }));
  }
  return out;
}

/** verbs.open for a cabinet: the owner or a key-holder, disabled while the cabinet is for sale. */
export function cabinetVerbs({ canOpen = false, forSale = false } = {}) {
  if (!canOpen) return [];
  return [{ id: 'cabinet_open', label: STORAGE_TEXT.open, tooltip: STORAGE_TEXT.openTip, enabled: !forSale, reason: forSale ? STORAGE_TEXT.forSale : '', primary: true }];
}

/** canPickup: a cabinet or box with things in it (or currants on it) stays put. Returns the words, or ''. */
export function storagePickupLock(row, { income = 0 } = {}) {
  if (isCabinetClass(row?.classTsid) && !cabinetEmpty(row)) {
    return isFoodOnlyCabinet(row.classTsid) ? STORAGE_TEXT.emptyFridge : STORAGE_TEXT.emptyCabinet;
  }
  if (caseHasTrophies(row)) return OLD_STORAGE_TEXT.emptyCase;
  if (isSdbClass(row?.classTsid)) {
    if (row.display?.count > 0) return STORAGE_TEXT.emptySdb;
    if (whole(income) > 0) return STORAGE_TEXT.collectFirst;
  }
  return '';
}

/** canSell: a cabinet or box with things in it can't go up for sale (LedgerFurniture TEXT_EMPTY). */
export function storageHasContents(row) {
  if (row?.imbued === true) return true; // #1881 (ours): a Giant's Wall Crest with its Icon in it
  if (isCabinetClass(row?.classTsid)) return !cabinetEmpty(row);
  if (isSdbClass(row?.classTsid)) return Boolean(row.display?.count > 0);
  return false;
}

// —— What crosses between players, applied to the owner's house (online) ——

/** Box and cabinet op ids: sdb- a purchase, cab- a key-holder's take or put, sdbc- a collection; -o the owner's side. */
export const BOX_OP_RE = /^(sdb|cab)-[0-9a-f]{16}$/;
export const COLLECT_OP_RE = /^sdbc-[0-9a-f]{16}$/;

export function newOpId(prefix, rand = Math.random) {
  let hex = '';
  const c = globalThis.crypto;
  if (c?.getRandomValues) {
    const b = new Uint8Array(8);
    c.getRandomValues(b);
    hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  } else {
    for (let i = 0; i < 16; i += 1) hex += Math.floor(rand() * 16).toString(16);
  }
  return `${prefix}-${hex}`;
}

/**
 * Find Sellers (Austin 2026-11-29): a Storage Display Box on a Tower floor sells to every visitor, as
 * Glitch's Tower was a public home location (locations/tower.js is_public) where its SDB shops stood
 * (blog 2012-09-04 and 2012-11-01). A piece's id is its room's own (home-decor.js nextId), so the
 * site, the realtime server and this game key a Tower box as TOWER_BOX_UID_BASE x (floor + 1) + id,
 * and a box in the house (the ground floor) by its id. The site (src/LedgerBoxes.php) and the server
 * (home_boxes.go) read the same number.
 */
export const TOWER_BOX_UID_BASE = 1000000;
export const TOWER_BOX_FLOORS = 9; // locations/tower.js MAX_FLOORS

/**
 * Apartment keys (Austin 2026-11-30): a cabinet in the owner's apartment (js/apartment.js) is keyed
 * APARTMENT_BOX_UID_BASE + its piece id, past every Tower floor's numbers (the site's LedgerBoxes::place,
 * the realtime server's home_boxes.go cabinetStreet); its key-holders open it.
 */
export const APARTMENT_BOX_UID_BASE = HOME_KINDS.apartment.boxes;
/**
 * Treehouses online (2026-12-06): a cabinet in the owner's treehouse (js/treehouse.js) is keyed
 * TREEHOUSE_BOX_UID_BASE + its piece id (the site's LedgerBoxes::place, the realtime server's home_boxes.go
 * treehouseBoxUIDBase, TREE_<id>); the house's key-holders open it.
 */
export const TREEHOUSE_BOX_UID_BASE = HOME_KINDS.treehouse.boxes;

/**
 * The uid the site and the server know a box by: its id in the house, on Tower floor `tower`, or in one of the
 * owner's further homes (js/home-kinds.js boxes). That home is `place`, its name ('model:1'), or the older
 * `apartment` / `treehouse` with `room`. 0 for no box, and for a home there is not.
 */
export function boxSiteUid(id, tower = null, { apartment = false, treehouse = false, lot = false, room = 0, place = '' } = {}) {
  const n = whole(id);
  if (!(n > 0) || n >= TOWER_BOX_UID_BASE) return 0;
  const named = place || (treehouse ? placeName('treehouse', room) : apartment ? placeName('apartment', room) : lot ? placeName('lot', room) : '');
  if (named && named !== 'house') {
    const at = readPlaceName(named);
    // R99: a second apartment's or treehouse's (room 1) are a million on, as the next Tower floor's.
    return at ? HOME_KINDS[at.kind].boxes + at.room * HOME_KIND_ROOM_BOXES + n : 0;
  }
  if (tower == null) return n;
  const f = Math.floor(Number(tower));
  return f >= 0 && f < TOWER_BOX_FLOORS ? TOWER_BOX_UID_BASE * (f + 1) + n : 0;
}

/** The kinds with rooms, the highest numbers first. */
const KINDS_BY_BOX = Object.freeze([...ROOM_KINDS].sort((a, b) => HOME_KINDS[b].boxes - HOME_KINDS[a].boxes));

/**
 * Where a site uid stands: { tower: floor or null, apartment / treehouse: true in that room, id: the room's own piece
 * id }, with `room` which of them (left out for the first), and `model: true` in a model home. A number past the last
 * room of its kind is in no home: id -1, no piece anywhere.
 */
export function boxPlaceOf(uid) {
  const n = whole(uid);
  const kind = KINDS_BY_BOX.find((k) => n >= HOME_KINDS[k].boxes);
  if (kind) {
    const rest = n - HOME_KINDS[kind].boxes;
    const room = Math.floor(rest / HOME_KIND_ROOM_BOXES);
    const id = rest % HOME_KIND_ROOM_BOXES;
    if (!isRoomOf(kind, room) || id <= 0) return { tower: null, apartment: false, treehouse: false, id: -1 };
    return { tower: null, apartment: kind === 'apartment', treehouse: kind === 'treehouse', ...(kind === 'model' ? { model: true } : {}), ...(kind === 'lot' ? { lot: true } : {}), id, ...(room ? { room } : {}) };
  }
  if (n < TOWER_BOX_UID_BASE) return { tower: null, apartment: false, treehouse: false, id: n };
  return { tower: Math.floor(n / TOWER_BOX_UID_BASE) - 1, apartment: false, treehouse: false, id: n % TOWER_BOX_UID_BASE };
}

/** Whether the house's key (the site's street answer `data`) opens the boxes of the home a visit is in: the house's and its Tower's, never a further home's, which has keys of its own (I772). */
export function houseKeyOpens(visit, data) {
  return data?.key === true && !ROOM_KINDS.some((kind) => visit?.[kind] === true);
}

/** The home a site uid is in, by its place name: 'house' (a Tower floor's too), 'apartment:1', 'model:1'; '' for none. */
export function boxHomeName(uid) {
  const p = boxPlaceOf(uid);
  if (!(p.id > 0)) return '';
  const kind = ROOM_KINDS.find((k) => p[k] === true);
  return kind ? placeName(kind, p.room || 0) : 'house';
}

/**
 * #1861: a key-holder takes copies with no words of their own (the site's cabinetMove refuses the others), so
 * those are the ones that leave the owner's cabinet: from the slot named first, then the last stacks.
 * Mutates `slots`; returns how many it took.
 */
function takePlainCopies(slots, cls, n, slot) {
  let got = 0;
  const order = slots.map((_, i) => i).reverse();
  if (slot != null) order.unshift(slot);
  for (const i of order) {
    const s = slots[i];
    if (got >= n || !s || s.classTsid !== cls || slotHoldsBag(s)) continue;
    const copies = Array.from({ length: s.count }, (_, k) => ({ r: s.points?.[k] ?? null, t: s.tags?.[k] ?? null }));
    const plain = copies.filter((c) => c.t == null);
    if (!plain.length) continue;
    if (plain.length < copies.length) {
      // The plain ones move last: cabinetTake takes the last ones.
      const all = [...copies.filter((c) => c.t != null), ...plain];
      if (Array.isArray(s.points)) s.points = all.map((c) => c.r);
      s.tags = all.map((c) => c.t);
    }
    got += cabinetTake(slots, cls, Math.min(plain.length, n - got), { slot: i }).taken;
  }
  return got;
}

/**
 * The owner's side of an op someone else made on their house (the site's
 * groddle/v1/homes/boxes `ops`, or the realtime server's word): a purchase
 * from a box (kind buy) or a key-holder's take or put on a cabinet. Applied
 * to the decor's row with id `uid`: a box loses what was bought, a cabinet
 * loses or gains the stack (the slot named first). Returns what the house
 * could not carry, for the caller to take from or give to the pack:
 * { take: n } or { give: n } (0 when the house carried all of it).
 */
export function applyOwnerOp(decor, op, { max = () => Infinity } = {}) {
  const row = (decor?.placed || []).find((p) => p.id === whole(op?.uid));
  const cls = cleanKey(op?.classTsid);
  const n = whole(op?.n);
  if (!cls || !n) return { take: 0, give: 0 };
  if (op.kind === 'buy') {
    let left = n;
    // #1055: the words of the copies sold, as the box kept them (the site's op): those very copies go.
    const sold = Array.isArray(op.tags) && op.tags.some((t) => t != null) ? op.tags.slice(0, n) : null;
    if (row && isSdbClass(row.classTsid) && row.display?.classTsid === cls) {
      const k = Math.min(row.display.count, left);
      if (sold) {
        // I595: pass the full sold count `left`, not `min(display.count, left)`, so if the owner
        // took an earlier sold copy back to the pack meanwhile, later sold copies still in the box
        // are found and removed instead of being sliced off and duplicated (parity with LedgerBoxes::catchUp).
        const out = takeSoldCopies(row.display, sold, left);
        left -= out.taken;
        sdbCheckEmpty(row, { sold: true });
        // Sold copies the box no longer holds were taken back meanwhile: those leave the pack (takeTags).
        return { take: left, give: 0, ...(out.missing.length ? { takeTags: out.missing } : {}) };
      }
      // #922: the tools sold are the oldest in the box, the ones the buyer was shown (the site's LedgerBoxes::copiesFor).
      takeDisplayStack(row.display, k, { front: true });
      row.display.count -= k;
      left -= k;
      sdbCheckEmpty(row, { sold: true });
    }
    return { take: left, give: 0, ...(sold && left > 0 ? { takeTags: sold.filter((t) => t != null).slice(-left) } : {}) };
  }
  if (!row || !isCabinetClass(row.classTsid)) return op.kind === 'put' ? { take: 0, give: n } : { take: n, give: 0 };
  row.contents = normalizeContents(row.classTsid, row.contents);
  const slot = Number.isInteger(op.slot) ? op.slot : null;
  if (op.kind === 'take') {
    let got = takePlainCopies(row.contents, cls, n, slot);
    if (got < n) got += cabinetTake(row.contents, cls, n - got).taken;
    return { take: n - got, give: 0 };
  }
  if (op.kind === 'put') {
    let put = cabinetPut(row.contents, cls, n, { slot, max: max(cls) });
    if (put < n) put += cabinetPut(row.contents, cls, n - put, { max: max(cls) });
    return { take: 0, give: n - put };
  }
  return { take: 0, give: 0 };
}

/** The site's pending ops for a visitor's view of a cabinet: the stored slots with each op applied in order. */
export function cabinetView(cls, stored, ops = [], max = () => Infinity) {
  const row = { id: 1, classTsid: cls, contents: normalizeContents(cls, stored, max) };
  for (const op of ops) applyOwnerOp({ placed: [row] }, { ...op, uid: 1 }, { max });
  return row.contents;
}
