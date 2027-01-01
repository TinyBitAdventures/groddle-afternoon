/**
 * Street-spirit style vendor: buy/sell against currants + pack.
 * Prices adapted from Glitch economy feel (GSJS street_spirit patterns).
 */

import { itemName } from './item-names.js?v=02574403';
import { adjustedVendorPayout, adjustedVendorPrice } from './imagination-effects.js?v=97efb054';
import {
  addItem,
  removeItem,
  countItem,
  listPackSlots,
  ITEM_CATALOG,
  ensureItem,
} from './inventory.js?v=f2b875a0';
import { gardenVendorOffers } from './garden.js?v=e14b05cc';
import { miningVendorOffers } from './mining.js?v=18ef311d';

import { STORE_CATALOG, ITEM_BASE_COSTS, NO_VENDOR_ITEMS } from './store-catalog.js?v=45414817';
import { houseRadioRefusal } from './house-radio-rule.js?v=94bae63a';
import { PACK_COPY, takesNoSlot } from './pack-slots.js?v=faee49b7';

/** @typedef {{ classTsid: string, label: string, buyPrice: number, sellPrice: number, stock?: number }} VendorOffer */

/**
 * #1580: furniture and trophies never go to a vendor. Glitch kept them in hidden bags (bag.js 98-105,
 * canContain 438-439) and storeSell counted and took only what a search outside hidden bags found
 * (inc_stores.js 261-275), so a vendor neither listed nor bought them.
 */
export function storeHides(classTsid) {
  return takesNoSlot(String(classTsid || ''));
}

const BUYBACK_MULTIPLIER = 0.66;

/**
 * Report #79 (Austin 2026-11-11, "Refuse: empty it first"): a vendor buys only an empty bag. Our
 * words, after the trade window's tip on a bag with things in it ("There is still stuff in this!",
 * TradeDialog.as:1052-1054) and the vendors' own refusals.
 */
export const VENDOR_BAG_HOLDS = "You can't sell a bag with stuff in it. Empty it first.";
/**
 * #889: a tool sells one at a time. Glitch's sell check marked every has_custom_basecost item
 * (tool_base: each copy priced by its own wear) single_stack_only (inc_stores.js 508-510), and its
 * sell form then capped the count at 1 and left out "You have N." (StoreSellUI.as 309-311, 339).
 */
export const VENDOR_TOOL_ONE = 'Tools sell one at a time.';

/** The Sell count's price line: "Will pay 792 currants each. Tools sell one at a time." */
export function vendorSellLine(quote) {
  const unit = Number(quote?.unitPrice) || 0;
  const pay = `Will pay ${unit} ${unit === 1 ? 'currant' : 'currants'} each.`;
  return quote?.tool ? `${pay} ${VENDOR_TOOL_ONE}` : `${pay} You have ${quote?.have ?? 0}.`;
}

/**
 * How many of a bag class can go to the vendor (opts.emptyBags(classTsid): only empty bags, see
 * bags-feature packSaleBags), or null when the class is not a bag or nobody asked.
 */
function sellableBags(classTsid, opts) {
  if (typeof opts?.emptyBags !== 'function') return null;
  const n = opts.emptyBags(classTsid);
  return n == null ? null : Math.max(0, Math.floor(Number(n) || 0));
}

/**
 * #317: how many of a class sit in pack and bag slots (opts.slotted(classTsid): bags-feature
 * packSlotted), or null when nobody asked or the class takes no slot. The magic rock holds the
 * rest, as the source's rock was a bag of its own a store never looked in (inc_stores.js storeSell
 * 261 counts the pack: countItemClass), so a vendor neither lists nor buys rock-held units.
 */
function slottedCount(classTsid, opts) {
  if (typeof opts?.slotted !== 'function') return null;
  const n = opts.slotted(classTsid);
  return n == null ? null : Math.max(0, Math.floor(Number(n) || 0));
}

/** Build one catalog_stores.js offer using the store's buy-back rate. */
function officialOffer(classTsid, label, buyPrice, buyMultiplier = BUYBACK_MULTIPLIER) {
  return {
    classTsid,
    label,
    buyPrice,
    sellPrice: Math.max(1, Math.floor(buyPrice * buyMultiplier)),
  };
}

/**
 * Shop-window copy for each store. Stores kept by their own vendor carry that
 * vendor's items/<class>.js description (line 8; G318): Sno Cone Vending Machine
 * (store 5), Tool Vendor (11), the scarecrow Gardening Tools Vendor (12), Uncle
 * Friendly (npc_jabba1, 13), Helga (npc_jabba2, 15), Monsieur de Nomdenoms the
 * Meal Vendor (npc_cooking_vendor, 16). Street spirits' descriptions are empty
 * in the source (street_spirit*.js 8), so their stores' lines are ours.
 */
const VENDOR_DESCRIPTIONS = {
  groceries: 'Coffee, oils, syrups, and pantry staples from the official Groceries catalog.',
  gardening: 'Seeds, watering cans, and hoes for a serious patch of dirt.',
  produce: 'Fresh vegetables and peculiar produce tools from the official catalog.',
  toys: 'Dice, bears, fortunes, moons, lips, Cubimal boxes, and other entirely necessary toys.',
  hardware: 'Picks, scrapers, shovels, and sturdy tools for people who hit things for a living.',
  sno_cone: 'An automatic, systematic, hydromatic snowcone vending machine, for the exclusive purchase of snowcones. An acquired taste (in that you have to acquire them before you taste them), some of the more expensive snocones are only suitable for a refined palate - you have to be a certain level to eat them.',
  kitchen: 'Knives, pans, pots, shakers, and grills for an ambitious kitchen.',
  alchemical: 'Tinctures, tubes, beakers, and cauldrons for the scientifically curious.',
  animal: 'Lotions, seasoners, and looms for friends of piggies, chickens, and butterflies.',
  tools: "Ever find yourself deep down in the Caverns, chipping away at a rich seam when your Fancy Pick breaks and you find yourself with no tinkertool to correct the problem? The Tool Vendor - widely suspected to be a bureaucroc gone rogue - will help you out. If it's the kind of thing you might need to fix, or the kind of thing you might need to fix it, it's probably here.",
  gardening_tools: 'A mysterious leftover from another age, the scarecrow has always been a dependable source of gardening tools, keeping, as he does, an infinite number of hoes in his surprisingly capacious bag.',
  emporium: "An old-school corner store with a small stock of groceries and fresh (-ish) produce. It's a handy little place to shop, if you don't mind that Uncle Friendly isn't friendly (especially if you ask him about his centuries-old tempestuous relationship with Helga), or that everything you buy to eat there looks like the best-before date has been amended with a crayon.",
  liquor: 'Reticent about discussing her past, it is thought that Helga may remember the Age of Friendly (if there was ever such a time), given that she is, and always has been, the source of many fine beverages.',
  meals: 'A friend indeed to a miner in need, Monsieur de Nomdenoms is a purveyor of high-end food for those in the deeps who need energy fast - and are willing to pay handsomely for it.',
  mining: 'Picks, smelters, grinders, and tongs for the subterranean set.',
};

/** Every ordinary street-spirit store from catalog_stores.js (see build-stores.mjs). */
export const VENDOR_PROFILES = Object.freeze(
  Object.fromEntries(
    STORE_CATALOG.map((store) => [
      store.key,
      {
        key: store.key,
        id: store.id,
        storeId: store.storeId,
        label: store.label,
        color: store.color,
        desc: VENDOR_DESCRIPTIONS[store.key] || `Official stock from the ${store.label}.`,
        buyMultiplier: store.buyMultiplier,
        offers: store.offers.map((offer) =>
          officialOffer(offer.classTsid, offer.label, offer.cost, store.buyMultiplier)
        ),
      },
    ])
  )
);

const VENDOR_SEQUENCE = Object.values(VENDOR_PROFILES);
const MINING_VENDOR_KEYS = ['mining', 'hardware', 'tools'];
/**
 * The remake's own: a street map_stores gives no store still gets a spirit with one, picked by a
 * hash of its tsid (invention street-spirit-hashed-store). The hash reads the 15 stores it always
 * has: the Bag Vendor (store 24) is Progress Way's alone (#485), and Austin ruled 2026-11-18
 * (G995) that every other street keeps the store it had.
 */
export const HASHED_VENDOR_KEYS = Object.freeze(VENDOR_SEQUENCE.map((vendor) => vendor.key).filter((key) => key !== 'bags'));
const HASHED_VENDORS = HASHED_VENDOR_KEYS.map((key) => VENDOR_PROFILES[key]);

/** Register official stock in the shared pack catalog. */
export function ensureVendorItems() {
  for (const store of STORE_CATALOG) {
    for (const offer of store.offers) {
      // Keep richer metadata already registered by making, mining, or gardens.
      if (ITEM_CATALOG[offer.classTsid]) continue;
      // The item's own description from its GSJS file (build-stores.mjs), the last line of its
      // menu; an item with none says where it is sold.
      ensureItem(offer.classTsid, {
        label: offer.label,
        desc: offer.desc || `${offer.label}, sold by the ${store.label}.`,
      });
    }
  }
}

/**
 * Pick a stable shop for a street, with a query-friendly profile override.
 * Hechey Track stays the familiar groceries stop seen in the footage; other
 * streets use their official store from map_stores (Progress Way the Bag
 * Vendor, #485), and streets without one get a stable pick (rocky streets
 * favour mining, hardware, and tools).
 * @param {string} [streetTsid]
 * @param {string} [override]
 * @param {{ rocks?: number, store?: string }} [context]
 */
export function selectVendorProfile(streetTsid = '', override = '', context = {}) {
  const requested = String(override || '').trim().toLowerCase();
  if (VENDOR_PROFILES[requested]) return VENDOR_PROFILES[requested];
  if (streetTsid === 'GLI2V0UN7RD1T2J') return VENDOR_PROFILES.groceries;
  // The street's own store from production map data (map_stores).
  if (VENDOR_PROFILES[context.store]) return VENDOR_PROFILES[context.store];
  let hash = 0;
  for (const char of String(streetTsid)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  if ((context.rocks || 0) >= 3) {
    return VENDOR_PROFILES[MINING_VENDOR_KEYS[hash % MINING_VENDOR_KEYS.length]];
  }
  return HASHED_VENDORS[hash % HASHED_VENDORS.length];
}

ensureVendorItems();

/**
 * Backward-compatible all-goods vendor used by existing subsystem tests.
 * Live streets use one specialized VENDOR_PROFILES entry instead.
 */
export const DEFAULT_VENDOR = {
  id: 'street_spirit_groceries',
  label: 'Street Spirit (All Goods)',
  desc: 'Compatibility catalog containing every currently implemented vendor good.',
  offers: /** @type {VendorOffer[]} */ ([
    ...new Map(
      [
        { classTsid: 'apple', label: 'Apple', buyPrice: 8, sellPrice: 3 },
        { classTsid: 'cherry', label: 'Cherry', buyPrice: 6, sellPrice: 2 },
        { classTsid: 'grain', label: 'Grain', buyPrice: 5, sellPrice: 2 },
        { classTsid: 'butterfly_lotion', label: 'Butterfly Lotion', buyPrice: 25, sellPrice: 10 },
        { classTsid: 'plank', label: 'Plank', buyPrice: 12, sellPrice: 5 },
        { classTsid: 'milk_butterfly', label: 'Butterfly Milk', buyPrice: 40, sellPrice: 15 },
        { classTsid: 'pinch_of_salt', label: 'Pinch of Salt', buyPrice: 3, sellPrice: 1 },
        { classTsid: 'meat', label: 'Meat', buyPrice: 15, sellPrice: 5 },
        ...VENDOR_SEQUENCE.flatMap((vendor) => vendor.offers),
        ...gardenVendorOffers(),
        ...miningVendorOffers(),
      ].map((offer) => [offer.classTsid, offer])
    ).values(),
  ]),
};

/**
 * @param {VendorOffer[]} offers
 * @param {string} classTsid
 */
export function findOffer(offers, classTsid) {
  return offers.find((o) => o.classTsid === classTsid) || null;
}

/**
 * Buy one unit from vendor.
 * @param {{ currants: number }} pc
 * @param {import('./inventory.js').Inventory} inv
 * @param {VendorOffer[]} offers
 * @param {string} classTsid
 * @param {number} [qty=1]
 */
/**
 * Unit price a vendor charges this player: Beginner Haggler … Harry the
 * Haggler take 2/5/7/10% off (inc_stores.js storeAdjust).
 * @param {VendorOffer|null|undefined} offer
 * @param {string[]} [upgrades]
 */
export function vendorBuyUnitPrice(offer, upgrades = []) {
  return adjustedVendorPrice(Number(offer?.buyPrice) || 0, upgrades);
}

/** An item's base_cost (items/*.js), else the remake catalog's. */
export function itemBaseCost(classTsid) {
  return Number(ITEM_BASE_COSTS[classTsid] ?? ITEM_CATALOG[classTsid]?.baseCost) || 0;
}

/**
 * What a store pays for `qty` of an item (inc_stores.js storeSell):
 * round(base_cost * buy_multiplier) per unit, then Fast Talker … Ultimate
 * Closer add 2/5/7/10% rounded once on the total. A unit worth 0 (including
 * every item at a 0-multiplier store, and no_vendor items) can't be sold.
 * `opts.baseCost` stands in for the item's base cost: a worn tool's
 * (tool_base.js getBaseCost, tools.js toolWornBaseCost).
 * @param {string} classTsid
 * @param {number} [qty]
 * @param {{ buyMultiplier?: number, upgrades?: string[], baseCost?: number }} [opts]
 */
export function vendorSellValue(classTsid, qty = 1, opts = {}) {
  // #782: the House Radio is never sold (a hard rule, js/house-radio.js).
  if (ITEM_CATALOG[classTsid]?.sellable === false || NO_VENDOR_ITEMS.has(classTsid) || houseRadioRefusal(classTsid)) return { unit: 0, total: 0 };
  const multiplier = Number(opts.buyMultiplier ?? BUYBACK_MULTIPLIER);
  const base = opts.baseCost != null && Number.isFinite(Number(opts.baseCost)) ? Number(opts.baseCost) : itemBaseCost(classTsid);
  const unit = Math.round(base * multiplier);
  if (unit <= 0) return { unit: 0, total: 0 };
  return { unit, total: adjustedVendorPayout(unit * qty, opts.upgrades || []) };
}

/** Per-unit payout including the Fast Talker cards (shown in the sell list). */
export function vendorSellUnitPrice(classTsid, opts = {}) {
  return vendorSellValue(classTsid, 1, opts).total;
}

/** item.js formatStack (607-611): "a Cherry" for one, else "3 Cherries". */
function storeStack(classTsid, label, n) {
  if (n === 1) return `${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label}`;
  return `${n} ${ITEM_CATALOG[classTsid]?.namePlural || itemName(classTsid, n)}`;
}

// G318: the store's own lines (players/inc_stores.js storeBuy 100-198, storeSell 252-378).
export function vendorBuy(pc, inv, offers, classTsid, qty = 1) {
  const offer = findOffer(offers, classTsid);
  if (!offer) return { ok: false, reason: 'not_sold', msgs: ['This store no longer sells that item.'] };
  const amount = Math.floor(Number(qty));
  if (!Number.isFinite(amount) || amount < 1) {
    return { ok: false, reason: 'bad_qty', msgs: ["You can't buy a negative/zero amount of things!"] };
  }
  const cost = vendorBuyUnitPrice(offer, pc?.imaginationUpgrades) * amount;
  if ((pc.currants || 0) < cost) {
    return {
      ok: false,
      reason: 'broke',
      msgs: ["Sorry, you can't afford that."],
    };
  }
  pc.currants = (pc.currants || 0) - cost;
  addItem(inv, classTsid, amount);
  return {
    ok: true,
    reason: 'bought',
    classTsid,
    qty: amount,
    cost,
    msgs: [`You bought ${storeStack(classTsid, offer.label, amount)}.`],
    packCount: countItem(inv, classTsid),
    currants: pc.currants,
  };
}

/**
 * Sell one unit to vendor.
 * @param {{ currants: number }} pc
 * @param {import('./inventory.js').Inventory} inv
 * @param {VendorOffer[]} offers
 * @param {string} classTsid
 * @param {number} [qty=1]
 */
export function vendorSell(pc, inv, offers, classTsid, qty = 1, opts = {}) {
  if (ITEM_CATALOG[classTsid]?.sellable === false || NO_VENDOR_ITEMS.has(classTsid) || houseRadioRefusal(classTsid)) {
    return { ok: false, reason: 'not_sellable', msgs: ["You can't sell that kind of thing."] };
  }
  // #1580: inc_stores.js 273-275 when no stack is found outside the hidden bags.
  if (storeHides(classTsid)) {
    return { ok: false, reason: 'not_sellable', msgs: ["I can't find the thing you wanted to sell."] };
  }
  const offer = findOffer(offers, classTsid);
  const amount = Math.floor(Number(qty));
  if (!Number.isFinite(amount) || amount < 1) {
    return { ok: false, reason: 'bad_qty', msgs: ["You can't sell negative/zero amount of things."] };
  }
  if (countItem(inv, classTsid) < amount) {
    return { ok: false, reason: 'empty', msgs: ["Sorry, you don't have as much as you tried to sell."] };
  }
  // #317: what the magic rock holds is not for sale (inc_stores.js 291-293, its count is the pack's).
  const slotted = slottedCount(classTsid, opts);
  if (slotted != null && slotted < amount) {
    return { ok: false, reason: 'empty', msgs: ["Sorry, you don't have as much as you tried to sell."] };
  }
  // A tool goes one copy at a time at its worn price (opts.toolBaseCost); with no callback it stays.
  const isTool = Boolean(ITEM_CATALOG[classTsid]?.isTool);
  if (isTool && (amount !== 1 || typeof opts.toolBaseCost !== 'function')) {
    return { ok: false, reason: 'not_sellable', msgs: ['Sell tools one at a time.'] };
  }
  const worn = isTool ? opts.toolBaseCost(classTsid) : null;
  const baseCost = worn == null ? undefined : Number(worn);
  const { total: gain } = vendorSellValue(classTsid, amount, { ...opts, baseCost, upgrades: pc?.imaginationUpgrades });
  if (gain <= 0) {
    return { ok: false, reason: 'no_value', msgs: ["You can't sell that item."] };
  }
  // A bag goes only empty; asked last, it also arranges for the empty ones to be the ones that leave.
  const bags = sellableBags(classTsid, opts);
  if (bags != null && amount > bags) {
    return { ok: false, reason: 'bag_not_empty', msgs: [VENDOR_BAG_HOLDS] };
  }
  // The caller's last step before the stack shrinks (a tool's copy moves last: tools.js takeToolCopy).
  if (typeof opts.beforeRemove === 'function') opts.beforeRemove();
  if (!removeItem(inv, classTsid, amount)) {
    return { ok: false, reason: 'empty', msgs: ["Sorry, you don't have as much as you tried to sell."] };
  }
  pc.currants = (pc.currants || 0) + gain;
  const label = offer?.label || itemName(classTsid);
  return {
    ok: true,
    reason: 'sold',
    classTsid,
    qty: amount,
    gain,
    // The source always says "currants" (inc_stores.js 378); one currant reads "1 currant" here.
    msgs: [`You sold ${storeStack(classTsid, label, amount)} for ${gain} ${gain === 1 ? 'currant' : 'currants'}.`],
    packCount: countItem(inv, classTsid),
    currants: pc.currants,
  };
}

/**
 * List buy rows for UI.
 * @param {VendorOffer[]} offers
 */
export function listBuyOffers(offers, upgrades = []) {
  return offers.map((o) => ({
    classTsid: o.classTsid,
    label: o.label,
    price: vendorBuyUnitPrice(o, upgrades),
    mode: 'buy',
  }));
}

/**
 * The pack slots a vendor buys from, with the base cost each unit is priced at.
 * Tools come one at a time, priced by their wear through `opts.toolBaseCost(classTsid)`
 * (the copy that goes is the caller's: game.js sells the most worn); without that
 * callback tools stay out, as before. Any vendor bought tools in the original
 * (inc_stores.js storeSell has no tool check; tool_base.js getBaseCost prices the wear).
 */
function sellSlots(inv, opts = {}) {
  const toolCost = typeof opts.toolBaseCost === 'function' ? opts.toolBaseCost : null;
  return listPackSlots(inv)
    .filter((slot) => !storeHides(slot.classTsid))
    .map((slot) => {
      const n = slottedCount(slot.classTsid, opts);
      return n == null || n >= slot.count ? slot : { ...slot, count: n };
    })
    .filter((slot) => slot.count > 0 && slot.sellable !== false && (!slot.isTool || toolCost))
    .map((slot) => {
      if (!slot.isTool) return { slot, baseCost: undefined, maxQty: slot.count };
      const cost = toolCost(slot.classTsid);
      return { slot, baseCost: cost == null ? undefined : Number(cost), maxQty: 1 };
    });
}

/**
 * PURE (#2249, Austin 2026-12-31): the label over each part of a shelf that sells seed packets and the same crops harvested
 * (the Gardening Tools Vendor, where tomatoes were bought for planting): { classTsid of its first ware: label }. Any other
 * shelf has none. What is sold, its order and its prices are Glitch's.
 */
export function vendorShelfLabels(offers) {
  const ids = (offers || []).map((o) => o.classTsid);
  const crops = new Set(ids.filter((id) => ids.includes(`seed_${id}`)));
  if (!crops.size) return {};
  const part = (id) => (crops.has(id) ? 'Crops, already grown' : id.startsWith('seed_') ? 'Seeds, to plant' : 'Tools');
  return Object.fromEntries(ids.filter((id, i) => i === 0 || part(id) !== part(ids[i - 1])).map((id) => [id, part(id)]));
}

/**
 * List sellable pack rows for UI.
 * @param {import('./inventory.js').Inventory} inv
 * @param {VendorOffer[]} offers
 */
export function listSellOffers(inv, offers, upgrades = [], opts = {}) {
  return sellSlots(inv, opts).map(({ slot, baseCost, maxQty }) => {
    const offer = findOffer(offers, slot.classTsid);
    return {
      classTsid: slot.classTsid,
      label: offer?.label || slot.label,
      price: vendorSellUnitPrice(slot.classTsid, { ...opts, upgrades, baseCost }),
      have: slot.count,
      maxQty,
      tool: Boolean(slot.isTool),
      mode: 'sell',
      vendorStocked: Boolean(offer),
    };
  }).filter((row) => row.price > 0);
}

/**
 * Build the non-mutating quote shown after dropping/clicking a pack item.
 * The vendor buys any known item, a tool one at a time at its worn price (opts.toolBaseCost).
 * @param {import('./inventory.js').Inventory} inv
 * @param {VendorOffer[]} offers
 * @param {string} classTsid
 * @param {number} [qty=1]
 */
export function createVendorSellQuote(inv, offers, classTsid, qty = 1, upgrades = [], opts = {}) {
  const row = sellSlots(inv, opts).find((r) => r.slot.classTsid === classTsid);
  const slot = row?.slot;
  if (!slot || slot.count < 1) {
    return { ok: false, reason: 'not_sellable', classTsid, msgs: ['That item is not sellable from your pack.'] };
  }
  const offer = findOffer(offers, classTsid);
  // A bag class: only its empty bags can go (none: the refusal, with the price for a menu's rows).
  const bags = sellableBags(classTsid, opts);
  const maxQty = bags == null ? row.maxQty : Math.min(row.maxQty, bags);
  const amount = Math.max(1, Math.min(Math.max(1, maxQty), Math.floor(Number(qty) || 1)));
  const value = vendorSellValue(classTsid, amount, { ...opts, upgrades, baseCost: row.baseCost });
  if (value.unit <= 0) {
    return { ok: false, reason: 'no_value', classTsid, msgs: ["You can't sell that kind of thing."] };
  }
  const unitPrice = vendorSellUnitPrice(classTsid, { ...opts, upgrades, baseCost: row.baseCost });
  if (maxQty < 1) {
    return { ok: false, reason: 'bag_not_empty', classTsid, label: offer?.label || slot.label, have: slot.count, unitPrice, msgs: [VENDOR_BAG_HOLDS] };
  }
  return {
    ok: true,
    reason: 'quoted',
    classTsid,
    label: offer?.label || slot.label,
    have: slot.count,
    maxQty,
    tool: Boolean(slot.isTool),
    qty: amount,
    unitPrice,
    total: value.total,
    vendorStocked: Boolean(offer),
  };
}

/** #1027: the most one buy takes (StoreBuyUI.as 598-601: max_buy_override, else 999). */
export const VENDOR_MAX_BUY = 999;

/**
 * #1027: a vendor's Max: what you can afford, what fits in your pack and bags now (`room`, the room Buy
 * keeps to, G152 packRoom: Glitch's server sold only what fit, inc_stores.js 168-196; null: not known)
 * and 999 (StoreBuyUI.as 598-601: min(floor(currants / cost), count), then 999). At least 1, so the
 * chooser opens and Buy says why. Max with no fit term filled a whole pack (#1027).
 * @param {number} unit
 * @param {number} currants
 * @param {number|null} room
 */
export function vendorBuyMax(unit, currants, room = null) {
  const afford = unit > 0 ? Math.floor((Number(currants) || 0) / unit) : VENDOR_MAX_BUY;
  const fits = room == null ? VENDOR_MAX_BUY : Math.floor(Number(room) || 0);
  return Math.max(1, Math.min(afford, fits, VENDOR_MAX_BUY));
}

/**
 * #1624: the Buy card's words for what holds its count short, said before Buy is pressed.
 * Glitch's Buy pane greyed Buy with "You don't have enough currants!" when not one was affordable
 * (StoreBuyUI.as 604-609) and left room to the server, which refused a full pack with "You can't buy
 * that -- there's no more room in your inventory!" or sold only what fit (inc_stores.js 168-182).
 * vendorBuyMax keeps the count to what fits, which with a full pack fell to "Buy: 1" with no reason;
 * the card now says the same words, and how many fit when the pack holds fewer than you could
 * otherwise buy (ours: the room line).
 */
export const VENDOR_LIMIT_COPY = Object.freeze({
  afford: "You don't have enough currants!",
  room: (n) => `Your inventory has room for only ${Number(n).toLocaleString('en-US')} more.`,
});

/**
 * #1624: { kind: 'afford' | 'full' | 'room', text } for the Buy card, or null when nothing holds the
 * count short. `room`: what fits now (packRoom plus any magic rock overflow), null when not known;
 * `stockLeft`: a counted row's stock (its own line says when it is out); `fullText`: this class's full-pack
 * words (bags-feature packFullMessage: a main-pack-only item says why), else PACK_COPY.buyNone.
 * @param {number} unit
 * @param {number} currants
 * @param {number|null} room
 * @param {{ stockLeft?: number|null, fullText?: string }} [opts]
 */
export function vendorBuyLimit(unit, currants, room = null, { stockLeft = null, fullText = '' } = {}) {
  if (stockLeft != null && stockLeft <= 0) return null;
  const afford = unit > 0 ? Math.floor((Number(currants) || 0) / unit) : VENDOR_MAX_BUY;
  // The server asked about currants first (inc_stores.js 158-162), then room (168-173).
  if (afford < 1) return { kind: 'afford', text: VENDOR_LIMIT_COPY.afford };
  if (room == null) return null;
  const fits = Math.max(0, Math.floor(Number(room) || 0));
  if (fits === 0) return { kind: 'full', text: String(fullText || PACK_COPY.buyNone) };
  const most = Math.min(afford, stockLeft == null ? Infinity : stockLeft, VENDOR_MAX_BUY);
  return fits < most ? { kind: 'room', text: VENDOR_LIMIT_COPY.room(fits) } : null;
}
