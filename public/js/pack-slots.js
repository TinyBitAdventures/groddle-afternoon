/**
 * Pack slots and bags (G152): rules only, no DOM.
 *
 * Source (glitch-GameServerJS and glitch-client, CC0):
 *  - The pack is 16 slots: client data/pc/PC.as:48 `pack_slots:int = 16`,
 *    PackDisplayManager.as:114 builds the 'Backpack' row from it; every bag
 *    defaults to items/bag.js:1 `capacity = 16`. A slot holds one stack of at
 *    most the class's stackmax (bag.js:82-88).
 *  - addItemStack (bag.js:89-259): limited bags first (157-188), then top up
 *    stacks of the same class (191-206), then store what fits in candidate
 *    order, the pack before the bags inside it (113-150, 208-232).
 *  - The bags and what they take: BAG_DEFS below, each row cites its file.
 *    No bag takes another bag (bag_generic.js:588-590); the client only lets a
 *    bag sit in the root row (PackDisplayManager.as:675) and never drops a bag
 *    on a bag (:708).
 *  - Full pack copy: takeable.js:48 (verb), 76-79 (pick up), inc_stores.js
 *    168-196 (vendor), inc_rewards.js:66-93 and 96-160 (the magic rock).
 *
 * Remake adaptation: the inventory stays one count per class (js/inventory.js),
 * the record of everything held, because hundreds of call sites and several
 * side tables read it. The layout is computed from those counts and a saved
 * arrangement (prefs): saved positions are honoured first, so stacks stay where
 * the player put them and new arrivals are what doesn't fit. What doesn't fit
 * is held by the magic rock (the source's familiar overflow) and comes back by
 * itself when room frees.
 *
 * The pack's 16 slots and every bag's slots are fixed places, as Glitch's (report #786, Austin's
 * picks of 2026-11-28: items/bag.js 6 "Hash keys are the slot numbers", firstEmptySlot 37-50;
 * glitch-client PackContainerView.as 75-78 builds the slots once, 193-199 puts each stack in its own
 * slot). A stack or bag that leaves leaves its slot empty and nothing slides along; a new stack or bag
 * takes its container's first empty slot (this undid Austin's 2026-10-31 rule that a new bag went to
 * the front, beside the other bags). prefs.place keeps an empty slot as '' and a layout's slots as
 * { kind: 'empty' }, both cut after the last slot used (a bag box's `used` counts what it holds); a
 * save from before keeps its order, which becomes its slots.
 * Bag packing (js/bag-packing.js, Austin 2026-11-29): that is the Settings choice Fixed slots. The game's
 * default is Pack tightly (opts.packing 'tight'): layoutPack closes up every container's empty slots
 * (they go to the end, so what arrives goes on the end) and moveStack puts a stack dropped on a slot
 * holding something else in there, shifting the rest along. With no opts.packing these rules lay out
 * fixed slots, as below.
 * The remake's own (Austin 2026-11-28): a bag that arrives in a full pack
 * takes the leftmost stack it can hold into itself, in that stack's slot (arrivalSlot,
 * pack-full-bag-arrival: Glitch refused it); a stack dropped on a slot holding something else swaps
 * places with it (moveStack, pack-slot-swap: Glitch's client offered no such target).
 *
 * Each saved stack keeps its own count (prefs.n), so a change of count never
 * moves a stack (player report on v0.7.0: a plank stack in a bag filled up and
 * jumped to the pack row). More of a class tops up the stacks held, limited
 * bags first, then the pack, then the other bags (bag.js:157-206), and only
 * the rest opens new stacks in the first free slot, the pack before the bags
 * (bag.js:208-232; the pack is the first candidate, :120-122). Fewer takes from
 * the first stack in slot order, a bag's slots where the bag sits
 * (removeItemStackClass and removeItemStackClassExact, bag.js:316-404), except
 * that what a verb on one stack takes (drop, give, eat) comes off that stack
 * (opts.takeFirst; main.js doVerb 2926-3250 works on the itemstack the client
 * named, its count capped at that stack's: player report 2026-11-01); a stack
 * that empties frees its slot and nothing else moves. A save from before
 * prefs.n splits each class into full stacks first, in saved order, once.
 *
 * Bag identity (R76, #1086): a bag is its own thing, its prefs key, as Glitch's itemstack was
 * (takeable.js takeable_drop 157-213 moves the bag the client named). A bag that holds something
 * leaves by its key (takeBag); a count of a bag class that falls (an empty bag's drop answered,
 * a sale, gift, letter, store, a ledger correction) takes the bags chosen to leave (opts.bagsLeave),
 * then empty plain ones, then empty named ones, then empty ones whose own drop waits (opts.bagsWait:
 * the answer takes that bag by its name, bagGone), and a bag that holds something only when no empty
 * one is left (bagsKept). Before, it took the last rows, whichever bag that was by then.
 *
 * Bag names (items/bag_bigger.js verbs.rename 475-520, getLabel 592-598; js/bag-names.js):
 * a bag's name is its own, kept on its row in prefs.bags, so two Bigger Bags can
 * have different names; the bag's label (its tray's head, its slot's tip and
 * aria-label, Put in / Take out) is the name when it has one.
 *
 * Bag sorting (the three pack cards; items/bag_generic_gray.js verbs.sort_* 30-415,
 * magic_sort 417-447, stack_up 449-473; items/bag.js doSpecialize 783-801,
 * removeSpecialize 774-781, stackMatchesBagCategory 803-808, addItemStack 113-150):
 *  - Internal Sortitude (pack_internal_sortitude): a Generic or Bigger Bag can be
 *    specialized (BAG_SORTS). Its row keeps `sort` (the sort's id) and `sortNamed`
 *    when the bag took the sort's name because it had none of the player's
 *    (doSpecialize sets user_name and specialization_name only then; a rename
 *    makes the name the player's: verbs.rename 516). With the card, what arrives
 *    goes first into the bags sorted for it, then the pack, then the bags not
 *    sorted, then the rest (addItemStack 125-150), limited bags still first
 *    (157-188); more of a class tops up its stacks in that order too (191-206).
 *    With the card a toolbox counts as sorted for tools (#1527: routeRank).
 *  - Magic Sort (pack_magic_sort): on a sorted bag, or a bag that only takes one
 *    kind (toolbox, spice rack: getCustomBagCategories), moves the stacks it is
 *    for into it from the pack and the other bags, swapping out what it is not
 *    for (magicSort). apiInventoryMagicSort ran in the server's Java, so the moves
 *    follow its card text: "Automatically swaps items around across all your
 *    bags so that the distribution of items most closely matches your bags'
 *    specializations" (inc_data_imagination.js 5703-5723).
 *  - Stack Up (pack_stack_up_bags): partial stacks of a class across the pack and
 *    its bags fill up the first ones in slot order (stackUp; apiInventoryStackUp
 *    was also Java: "Finds all partial stacks in all your bags and cleans them up").
 *  A sort is kept on the bag's row, so it saves with the player; a bag that is
 *  dropped or put in a cabinet takes its sort and its name with it (bagKeep), as the
 *  source's bag itemstack did, and comes back with both.
 *
 * prefs = { bags: [{ key, cls, name?, sort?, sortNamed? }], place: { pack: [entry], <bagKey>: [cls] }, n: { pack: [count], <bagKey>: [count] } }
 *   entries go by slot number: a class (one stack), '' (an empty slot) or, in the pack, '@<bagKey>' (a bag in that slot);
 *   n runs beside place, the count of the stack in each slot (0 for a bag, or unknown).
 */

import {
  COMPOUND_CLASSES,
  CUBIMAL_CLASSES,
  ELEMENT_CLASSES,
  NO_BAG_CLASSES,
  NO_SLOT_CLASSES,
  SORT_TAG_CLASSES,
  SPICE_CLASSES,
  STACKMAX,
  TOOL_CLASSES,
} from './pack-slots-data.js?v=f8e7a16b';
import { bagLabel, canRenameBag, cleanBagName, renamedTo } from './bag-names.js?v=7b298e6d';

/** PC.as:48 pack_slots; items/bag.js:1. */
export const PACK_CAPACITY = 16;
/** #1456 (I523): how many unwrapped Gift Boxes a vendor buy may overflow to the magic rock. */
export const GIFT_BOX_ROCK_CAP = 10;

/** An empty slot in a layout (report #786: the pack's and every bag's slots are fixed, items/bag.js 6). */
const emptySlot = () => ({ kind: 'empty' });
/** True for an empty slot (or none at all). */
export function isEmptySlot(slot) {
  return !slot || slot.kind === 'empty';
}
/** How many slots of a list hold something (a stack or a bag). */
export function slotsUsed(slots) {
  return (Array.isArray(slots) ? slots : []).reduce((n, s) => n + (isEmptySlot(s) ? 0 : 1), 0);
}
/** The first empty slot of a layout's slots (items/bag.js firstEmptySlot 37-50): an empty one, else the next one. */
function firstEmpty(slots) {
  const at = slots.findIndex(isEmptySlot);
  return at >= 0 ? at : slots.length;
}
/** The first empty slot of a prefs list (''), else the next one. */
function firstEmptyEntry(list) {
  const at = list.indexOf('');
  return at >= 0 ? at : list.length;
}
/** How many entries of a prefs list hold something. */
const entriesUsed = (list) => (Array.isArray(list) ? list : []).filter(Boolean).length;
/** Put an entry in slot `at` of a container's prefs ('pack' or a bag key), padding the slots before it with empty ones. */
function setEntry(prefs, key, at, entry, count = 0) {
  const list = (prefs.place[key] ||= []);
  const nums = (prefs.n[key] ||= list.map(() => 0));
  while (list.length < at) {
    list.push('');
    nums.push(0);
  }
  while (nums.length < list.length) nums.push(0);
  list[at] = entry;
  nums[at] = entry && !entry.startsWith('@') ? count : 0;
}
const setPackEntry = (prefs, at, entry, count = 0) => setEntry(prefs, 'pack', at, entry, count);
/** Take entry `at` out of a container's prefs: its slot is left empty (#786). */
function vacate(prefs, key, at) {
  setEntry(prefs, key, at, '');
}
/** Every prefs list with the empty slots after its last one used cut. */
function trimPack(prefs) {
  for (const [key, list] of Object.entries(prefs?.place || {})) {
    if (!Array.isArray(list)) continue;
    while (list.length && !list[list.length - 1]) {
      list.pop();
      prefs.n?.[key]?.pop?.();
    }
  }
  return prefs;
}
/** Pack tightly (js/bag-packing.js): opts.packing 'tight'; anything else is Fixed slots. */
const isTight = (opts) => opts?.packing === 'tight';
/** PackDisplayManager.as:114: the root container's label. */
export const PACK_LABEL = 'Backpack';

const bag = (capacity, holds, limited, source, extra = {}) => Object.freeze({ capacity, holds, limited, source, ...extra });

/** The bags a pack slot can hold, with their own slots. */
export const BAG_DEFS = Object.freeze({
  bag_generic: bag(10, 'any', false, 'bag_generic.js:588-590, onCreate 600-603'),
  bag_generic_blue: bag(10, 'any', false, 'bag_generic_blue.js (bag_generic canContain/onCreate)'),
  bag_generic_gray: bag(10, 'any', false, 'bag_generic_gray.js (bag_generic canContain/onCreate)'),
  bag_generic_green: bag(10, 'any', false, 'bag_generic_green.js (bag_generic canContain/onCreate)'),
  bag_generic_pink: bag(10, 'any', false, 'bag_generic_pink.js (bag_generic canContain/onCreate)'),
  bag_bigger: bag(16, 'any', false, 'bag_bigger.js:588-590, onCreate 600-603'),
  bag_bigger_blue: bag(16, 'any', false, 'bag_bigger_blue.js (bag_bigger canContain/onCreate)'),
  bag_bigger_gray: bag(16, 'any', false, 'bag_bigger_gray.js (bag_bigger canContain/onCreate)'),
  bag_bigger_green: bag(16, 'any', false, 'bag_bigger_green.js (bag_bigger canContain/onCreate)'),
  bag_bigger_pink: bag(16, 'any', false, 'bag_bigger_pink.js (bag_bigger canContain/onCreate)'),
  bag_toolbox_red: bag(16, 'tool', false, 'bag_toolbox_red.js:588-590 (bag_toolbox_base), onCreate 608-611'),
  bag_toolbox_green: bag(16, 'tool', false, 'bag_toolbox_green.js (bag_toolbox_base), onCreate 608-611'),
  bag_toolbox_chrome: bag(16, 'tool', false, 'bag_toolbox_chrome.js (bag_toolbox_base), onCreate 618-621'),
  // Ours (I699; Glitch's three toolboxes all held 16): js/big-toolbox.js, a quest's reward, then sold to whoever finished it.
  bag_toolbox_big: bag(32, 'tool', false, 'ours (I699): js/big-toolbox.js'),
  bag_spicerack: bag(16, 'spice', true, 'bag_spicerack.js:588-591, onCreate 597-601'),
  bag_alchemistry_kit: bag(16, 'compound', true, 'bag_alchemistry_kit.js:588-591, onCreate 597-601'),
  bag_cubimal_case: bag(16, 'cubimal', true, 'bag_cubimal_case.js:588-591, onCreate 597-605'),
  // canContain 651-659: one stack of each element, up to its stackmax; onCreate 694-699 capacity 4.
  bag_elemental_pouch: bag(4, 'element', true, 'bag_elemental_pouch.js:651-659, onCreate 694-699', { onePerClass: true }),
  // canContain 374-376: not a bag, an element or a no_bag item; no onCreate, so bag.js:1's 16 (Greeters, 2026-11-28).
  bag_greeter_badge: bag(16, 'any', false, 'bag_greeter_badge.js canContain 374-376 (bag.js:1 capacity)'),
});

/** A bag class's own slots, 0 for anything that is not a bag here. The game's one table: BAG_DEFS. */
export function bagCapacity(cls) {
  return Object.prototype.hasOwnProperty.call(BAG_DEFS, cls) ? BAG_DEFS[cls].capacity : 0;
}
/** The most slots any bag has (32: the Big Toolbox). */
export const BIGGEST_BAG = Math.max(...Object.values(BAG_DEFS).map((d) => d.capacity));

/** can_specialize 'true' (bag_generic.js and bag_bigger.js classProps, line 23 in each colour's file). */
export const SPECIALIZABLE_BAGS = Object.freeze(['bag_generic', 'bag_generic_blue', 'bag_generic_gray', 'bag_generic_green', 'bag_generic_pink', 'bag_bigger', 'bag_bigger_blue', 'bag_bigger_gray', 'bag_bigger_green', 'bag_bigger_pink']);
const SPECIALIZABLE = new Set(SPECIALIZABLE_BAGS);

const sortRow = (id, label, tooltip, name, tags, reason, sortOn) => Object.freeze({ id, label, tooltip, name, tags: Object.freeze(tags.split(',')), reason, sortOn });
/** verbs.sort_* (bag_generic_gray.js 53-415): label, tooltip, the name doSpecialize gives, its categories, the disabled reason, sort_on. */
export const BAG_SORTS = Object.freeze([
  sortRow('sort_keys', 'Sort: Keys', 'Specialize this bag for keys', 'Keys', 'key', 'This bag is currently sorted by keys', 51),
  sortRow('sort_cards', 'Sort: Cards', 'Specialize this bag for upgrade cards', 'Cards', 'upgrade_card', 'This bag is currently sorted by cards', 52),
  sortRow('sort_alchemy', 'Sort: Alchemy', 'Specialize this bag for compounds and powders', 'Alchemy', 'compound,powder', 'This bag is currently sorted by alchemy goods', 53),
  sortRow('sort_manufacturing', 'Sort: Manufacturing', 'Specialize this bag for ingredients and products of earth, cloth, fuel, wood, metal and firefly jars', 'Manufacturing', 'earth,firebogproduct,advanced_resource,fiberarts,woodproduct', 'This bag is currently sorted by manufacturing goods', 54),
  sortRow('sort_mining', 'Sort: Mining, etc.', 'Specialize this bag for ore chunks, rock chunks and metal ingots', 'Mining, etc.', 'rock,metal,gem', 'This bag is currently sorted by mining goods', 55),
  sortRow('sort_herbs', 'Sort: Herbs, etc.', 'Specialize this bag for herbs, herb seeds and tinctures', 'Herbs, etc.', 'herb,herb_seed,tincture', 'This bag is currently sorted by herbs', 56),
  sortRow('sort_crops', 'Sort: Crops, etc.', 'Specialize this bag for crops and crop seeds', 'Crops, etc.', 'crop,seed', 'This bag is currently sorted by crops', 57),
  sortRow('sort_musicblocks', 'Sort: Musicblocks', 'Specialize this bag for musicblocks', 'Musicblocks', 'musicblock', 'This bag is currently sorted by musicblocks', 58),
  sortRow('sort_emblems', 'Sort: Emblems', 'Specialize this bag for emblems', 'Emblems', 'emblem', 'This bag is currently sorted by emblems', 59),
  sortRow('sort_drinks', 'Sort: Drinks', 'Specialize this bag for drinks', 'Drinks', 'drink', 'This bag is currently sorted by drinks', 60),
  // Ours (dec-27-check-calls Call #496, Femke): potions (all takeable potion_base items, tools/build-pack-slots.mjs).
  sortRow('sort_potions', 'Sort: Potions', 'Specialize this bag for potions', 'Potions', 'potion', 'This bag is currently sorted by potions', 60.5),
  sortRow('sort_food', 'Sort: Food', 'Specialize this bag for food', 'Food', 'foodbonus', 'This bag is currently sorted by food', 61),
  // Ours (I728; Glitch had none): what the kitchen tools' recipes use that no other sort takes (tools/build-pack-slots.mjs).
  sortRow('sort_ingredients', 'Sort: Ingredients', 'Specialize this bag for buns, sauces, spices, cheese, fruit and other things you cook with', 'Ingredients', 'ingredient', 'This bag is currently sorted by ingredients', 61.5),
  sortRow('sort_staples_ab', 'Sort: Staples A+B', 'Specialize this bag for Staples A and B', 'Staples A+B', 'animalproduct,trantproduct', 'This bag is currently sorted by both sets of staples', 62),
  // The source names these two "Sort: Staples B" / "Sort: Staples A" (doSpecialize's name argument, 386 and 412).
  sortRow('sort_staples_b', 'Sort: Staples B', 'Specialize this bag for Allspice, Plain Beans, Plain Bubbles, Cherries, Eggs, and General Vapour', 'Sort: Staples B', 'trantproduct', 'This bag is currently sorted by this set of staples', 63),
  sortRow('sort_staples_a', 'Sort: Staples A', 'Specialize this bag for Meat, Grain and Milk', 'Sort: Staples A', 'animalproduct', 'This bag is currently sorted by this set of staples', 64),
]);
const SORT_BY_ID = new Map(BAG_SORTS.map((r) => [r.id, r]));

/** The other bag verbs' words (verbs.sort_all 30-51, magic_sort 417-447, stack_up 449-473). */
export const BAG_SORT_COPY = Object.freeze({
  all: Object.freeze({ id: 'sort_all', label: 'Sort: All', tooltip: 'Remove specialization from this bag', sortOn: 50, unsorted: 'This bag is not sorted' }),
  // The remake's one Sort row (features/bags-feature.js sortVerbs): its second level lists All and the sorts.
  menu: Object.freeze({ label: 'Sort', tooltip: 'Choose what this bag is sorted for', sortedBy: (name) => `Sorted for ${name} · choose another sort`, back: 'Back to the bag\'s menu' }),
  magic: Object.freeze({ id: 'magic_sort', label: 'Magic sort', tooltip: 'Magically sort your items based on bag specialization', sortOn: 65, unsorted: 'This bag needs to be specialized before it can be magically sorted.', done: 'You have sorted your bag quite magically!' }),
  stackUp: Object.freeze({ id: 'stack_up', label: 'Stack up', tooltip: 'Finds all partial stacks in all your bags and cleans them up', sortOn: 66, done: 'Your inventory has been stacked up!' }),
});

/**
 * G1246 (ours, Austin 2026-11-24; Glitch never showed a bag's sort): the item whose icon stands for
 * each sort, on the sorted bag's corner badge (Modern), in place of the dot on its count strip
 * (Classic), on the open bag's tray head and beside each sort in the Sort menu. Each one is a class
 * the sort really takes (SORT_TAG_CLASSES). Staples A+B takes Plain Bean: Grain, the design's pick,
 * is pale yellow and washes out on the cream disc at 13 px, and Meat and Cherry are Staples A's and
 * B's own. One-kind bags (toolbox, spice rack...) can't be sorted, so they never show one.
 */
export const BAG_SORT_ICONS = Object.freeze({
  sort_keys: 'door_key_1',
  sort_cards: 'upgrade_card_reshuffle',
  sort_alchemy: 'sparkle_powder',
  sort_manufacturing: 'plank',
  sort_mining: 'metal_rock',
  sort_herbs: 'purple_flower',
  sort_crops: 'carrot',
  sort_musicblocks: 'musicblock_d_green_01',
  sort_emblems: 'emblem_friendly',
  sort_drinks: 'beer',
  sort_potions: 'potion_rainbow_juice',
  sort_food: 'sammich',
  sort_ingredients: 'mushroom',
  sort_staples_ab: 'bean_plain',
  sort_staples_b: 'cherry',
  sort_staples_a: 'meat',
});

/** The class whose icon stands for a sort, or '' (no sort, or one the bag can't have). */
export function bagSortIcon(sortId) {
  return bagSort(sortId) ? BAG_SORT_ICONS[sortId] || '' : '';
}

/** A sort in running words, "mining", "staples A" (its name without "Sort: " or ", etc."). */
export function sortWords(sortId) {
  const name = bagSort(sortId)?.name.replace(/^Sort: /, '').replace(/, etc\.$/, '') || '';
  return name ? name[0].toLowerCase() + name.slice(1) : '';
}

/**
 * G1246: what a sorted bag says it is sorted for, in the Sort menu's own words: `line` "Sorted for
 * mining" (the tip, the screen reader), `takes` the sort's tooltip after "Specialize this bag for"
 * ("ore chunks, rock chunks and metal ingots"; '' when that only repeats the sort's name). null for none.
 */
export function bagSortText(sortId) {
  const row = bagSort(sortId);
  if (!row) return null;
  const words = sortWords(sortId);
  const takes = row.tooltip.replace(/^Specialize this bag for /, '');
  return { words, line: `Sorted for ${words}`, takes: takes.toLowerCase() === words.toLowerCase() ? '' : takes };
}

export function canSpecializeBag(cls) {
  return SPECIALIZABLE.has(String(cls || ''));
}

/** A sort row by id, or null. */
export function bagSort(id) {
  return SORT_BY_ID.get(String(id || '')) || null;
}

/** stackMatchesBagCategory (bag.js:803-808): the class carries one of the sort's tags (the catalog's tags count too). */
export function sortTakes(sortId, cls, opts = {}) {
  const row = bagSort(sortId);
  if (!row) return false;
  const own = opts.catalog?.[cls]?.tags;
  return row.tags.some((t) => SORT_TAG_CLASSES.get(t)?.has(cls) || (Array.isArray(own) && own.includes(t) && !own.includes(`nobag_${t}`)));
}

/** The words a sorted bag is called when the sort gave its name. */
export function sortName(sortId) {
  return bagSort(sortId)?.name || '';
}

/**
 * A bag's specialization as it travels out of the pack and back (a drop, a cabinet): the sort and
 * whether the sort gave the name (bag.js doSpecialize 796-799 sets user_name only then). In the
 * source both are on the bag itemstack, so they go wherever the bag goes. Returns {} for none.
 */
export function bagKeep(cls, raw = {}) {
  if (!canSpecializeBag(cls) || !bagSort(raw?.sort)) return {};
  const name = canRenameBag(cls) ? cleanBagName(raw?.name) : '';
  return { sort: String(raw.sort), ...(!name && raw?.sortNamed === true ? { sortNamed: true } : {}) };
}

/**
 * A bag's label anywhere it shows (getLabel 592-598): its own name, else the sort's name when the
 * sort gave it, else the class label. rec: { name?, sort?, sortNamed? } (a pack row, a dropped
 * stack, a cabinet slot).
 */
export function ownBagLabel(cls, rec = {}, classLabel = '') {
  const name = canRenameBag(cls) ? cleanBagName(rec?.name) : '';
  if (name) return bagLabel(name, classLabel);
  const keep = bagKeep(cls, rec);
  return keep.sortNamed ? sortName(keep.sort) : String(classLabel || '');
}

/**
 * #1285: a bag as a message names it when it leaves your pack or comes back (dropped, set down, picked
 * up). One the player renamed is named with its type too, "Tools (Silver Toolbox)": its own name
 * alone hid which bag went down. Any other: "1× " and its label (ownBagLabel), as before.
 */
export function bagLineLabel(cls, rec = {}, classLabel = '') {
  const label = ownBagLabel(cls, rec, classLabel);
  const type = String(classLabel || '');
  const named = canRenameBag(cls) && cleanBagName(rec?.name) !== '';
  if (!named || !type || label.toLowerCase() === type.toLowerCase()) return `1× ${label}`;
  return `${label} (${type})`;
}

/** The player-facing words, from the source where it has them. */
export const PACK_COPY = Object.freeze({
  /** takeable.js:48, the pick up verb when the stack can't fit. */
  pickupDisabled: 'Your inventory is full!',
  /** takeable.js:76-79, picking up anyway. */
  pickupFull: 'Your bag is full!',
  /** R76 (#1086): Drop on a bag whose drop is still waiting for the server's answer. */
  bagLeaving: 'That bag is already on its way down.',
  /** inc_stores.js:170-173. */
  buyNone: "You can't buy that -- there's no more room in your inventory!",
  /** Clear refusal when a main-pack-only item (Gift Box, bag, no_bag) has no free top-level slot while bags still have room. */
  buyMainPackFull: (why) => `You can't buy that. ${why}, so you need an empty slot in your main pack bar.`,
  pickupMainPackFull: (why) => `${why}. Free a slot in your main pack bar.`,
  /** inc_stores.js:179-181. */
  buyPartial: (n) => ` And ${n} didn't fit in your inventory, so you weren't charged for them.`,
  /** #1456 (I523): buying unwrapped Gift Boxes when the 16-slot main pack bar is full. */
  giftBoxToRockHint: 'Your main pack bar is full. Extra Gift Boxes will wait with your magic rock until you free a main pack slot.',
  giftBoxRockFull: (cap = GIFT_BOX_ROCK_CAP) => `Your magic rock is already holding ${cap} Gift Boxes for you. Free a main pack slot first.`,
  giftBoxBoughtToRock: (n) => (n === 1 ? ' It went to your magic rock until you free a main pack slot.' : ` ${n} went to your magic rock until you free main pack slots.`),
  /** inc_rewards.js:80-84 rewards_store. */
  rockHolding: (name, many) => `Your magic rock is holding ${name} for you. Make room in your pack to hold ${many ? 'them' : 'it'}.`,
  /**
   * #886 (Austin 2026-12-01): the line said whenever anything gives more than the pack holds, one
   * line for everything that went at once ("11 Hooches and a Cherry went to your magic rock.").
   * Ours: Glitch dropped what a give could not fit on the floor beside the player
   * (players/inc_items.js 521-560 createItemFromSource) and kept rewards_store's words for rewards.
   */
  rockWent: (list) => `${list.charAt(0).toUpperCase()}${list.slice(1)} went to your magic rock.`,
  /**
   * #923 (Austin 2026-12-02): what the magic rock moved back into the pack, with Glitch's count
   * (inc_rewards.js:140-155 rewards_return through common.js pluralize). Glitch's own words were
   * "Your 1 Grain has been given to you.", which read like a refund after a feed.
   */
  rockGiven: (list) => `Your magic rock gave back ${list}.`,
  /** PackDisplayManager.as:733 and 761, the drag tips. */
  moveTo: (label) => `Move to ${label}`,
  moveHere: 'Move here',
  /** PackSlot.as:310-313, the opener's tip. */
  options: 'Options',
  // Our own short words where the client only refused the drop without a line.
  bagInBag: "A bag can't go in a bag.",
  giftBoxInBag: "Gift Boxes can't go inside bags.",
  wontHold: (label) => `${label} can't hold that.`,
  noRoom: (label) => `There's no room in ${label}.`,
  // Elements on the ground (#139). The source hid Drop and Pick up (element_red.js 143-149, canDrop and
  // canPickup {ok: 0}); a stack left down by v0.20.0-v0.23.0 goes straight into a pouch. Our own words.
  elementNoDrop: "Elements can't be put down. Disperse them instead.",
  elementNoPouch: 'You need an Elemental Pouch to pick up elements.',
  elementPouchFull: 'Your Elemental Pouch has no room for these.',
  elementPickupTip: (count, label) => `Put ${count > 1 ? `${count} × ` : ''}${label} in your Elemental Pouch`,
});

export function isBagClass(cls) {
  return Object.prototype.hasOwnProperty.call(BAG_DEFS, cls);
}

/** True when a slotted class can only sit in the 16-slot main pack bar, never inside a bag. */
export function mainPackOnly(cls) {
  const c = String(cls || '');
  if (!c || takesNoSlot(c) || ELEMENT_CLASSES.has(c)) return false;
  return isBagClass(c) || /^bag_/.test(c) || NO_BAG_CLASSES.has(c);
}

function mainPackOnlyReason(cls) {
  if (cls === 'bag_gift_box' || cls === 'bag_gift_box_wrapped') return "Gift Boxes can't go inside bags";
  if (isBagClass(cls) || /^bag_/.test(cls)) return "Bags can't go inside other bags";
  return "That can't go inside a bag";
}

/**
 * Why `cls` did not fit (roomFor === 0): when `cls` can only sit in the 16-slot main pack bar
 * (Gift Boxes, bags, no_bag items) and the player still has empty slots inside their bags, explain
 * why instead of the generic "inventory is full" line. Otherwise keep Glitch's standard copy.
 */
export function packFullMessage(inv, prefs, cls, opts = {}, kind = 'buy') {
  const fallback = kind === 'buy'
    ? PACK_COPY.buyNone
    : kind === 'pickupDisabled'
      ? PACK_COPY.pickupDisabled
      : PACK_COPY.pickupFull;
  const c = String(cls || '');
  if (!mainPackOnly(c)) return fallback;
  const layout = layoutPack(inv, prefs, opts);
  if (kind === 'buy' && c === 'bag_gift_box' && (layout.rock?.bag_gift_box || 0) >= GIFT_BOX_ROCK_CAP) {
    return PACK_COPY.giftBoxRockFull(GIFT_BOX_ROCK_CAP);
  }
  const bagHasRoom = Object.values(layout.bags || {}).some((b) => b.used < b.capacity);
  if (layout.free > 0 || !bagHasRoom) return fallback;
  const why = mainPackOnlyReason(c);
  return kind === 'buy' ? PACK_COPY.buyMainPackFull(why) : PACK_COPY.pickupMainPackFull(why);
}

/** Stack size for a class: GSJS stackmax, else the remake catalog's, else one slot whatever the count. */
export function stackMaxOf(cls, catalog = null) {
  const known = STACKMAX.get(cls);
  if (known) return known;
  // #1312 (I321/G683): items/furniture_painting.js sets stackmax = 1 without include/takeable.js.
  if (cls === 'furniture_painting') return 1;
  // Every bag is its own itemstack (items/bag*.js stackmax 1); ours has no GSJS file to say so.
  if (isBagClass(cls)) return 1;
  const meta = Number(catalog?.[cls]?.stackMax);
  return Number.isFinite(meta) && meta >= 1 ? Math.floor(meta) : Infinity;
}

/**
 * The Buy pane's slot line (#812): ItemInfoUI.as 225-227, shown under StoreBuyUI's Buy button
 * (534-538): "Fits up to <b>200</b> in a backpack slot", "Fits <b>only one</b> in a backpack slot".
 * Empty for a class with no stack size.
 */
export function slotFitHtml(cls, catalog = null) {
  const max = stackMaxOf(cls, catalog);
  if (!Number.isFinite(max)) return '';
  return `Fits ${max === 1 ? '<b>only one</b>' : `up to <b>${max}</b>`} in a backpack slot`;
}

/** The `container` of a mark on what the magic rock holds (layoutHeld, features/bags-feature.js packTakes). */
export const ROCK_PLACE = 'rock';

/**
 * The pack as it is drawn while some of it is on its way out: a drop shown before the server's answer
 * (features/drops-mp-feature.js packHeld, game.js renderPackBar). `held` ({ class: n }) comes off the
 * marked stacks first (`marks`: [{ cls, container, index, n }], the stack the drop was made from, as
 * features/bags-feature.js packTakeFrom marks it), then the class's first stacks in slot order, as the
 * count going down will take them (layoutPack takeFirst). A slot left with none keeps its place, marked
 * `held` (drawn as free). A bag on its way out is a mark with its key ({ cls, bag }, bags-feature
 * packBagLeaves; R76, #1086): its pack slot is held, so it can't be chosen again while the drop
 * waits; a bag class's count held with no bag named holds no bag (layoutPack picks which goes, bagsKept).
 * A mark at ROCK_PLACE is a drop from the magic rock itself (I780, js/encumbered.js), so it comes off what the
 * rock holds, and so does a marked bag that is with the rock.
 * Pure: the layout is copied, never changed.
 */
export function layoutHeld(layout, held, marks = []) {
  if (!layout?.pack || !held || !Object.keys(held).length) return layout;
  const copy = (box) => ({ ...box, slots: box.slots.map((sl) => ({ ...sl })) });
  const pack = copy(layout.pack);
  const bags = Object.fromEntries(Object.entries(layout.bags || {}).map(([k, b]) => [k, copy(b)]));
  const slotAt = (m) => (m?.container === 'pack' ? pack.slots : bags[m?.container]?.slots)?.[Math.floor(Number(m?.index))];
  const order = [...pack.slots, ...Object.values(bags).flatMap((b) => b.slots)];
  let rock = null;
  let rockBags = layout.rockBags;
  const offRock = (cls, n) => {
    const k = Math.min(n, Number((rock || layout.rock)?.[cls]) || 0);
    if (k < 1) return 0;
    rock ||= { ...layout.rock };
    rock[cls] -= k;
    if (rock[cls] < 1) delete rock[cls];
    return k;
  };
  for (const [cls, total] of Object.entries(held)) {
    let left = Math.max(0, Math.floor(Number(total) || 0));
    const take = (sl, most = Infinity) => {
      if (!sl || sl.kind !== 'stack' || sl.cls !== cls || sl.held || left < 1) return;
      const k = Math.min(left, Math.max(0, Math.floor(Number(sl.count) || 0)), most);
      sl.count -= k;
      left -= k;
      if (sl.count <= 0) sl.held = true;
    };
    if (isBagClass(cls)) {
      for (const m of Array.isArray(marks) ? marks : []) {
        if (m?.cls !== cls || !m.bag || left < 1) continue;
        const sl = pack.slots.find((x) => x.kind === 'bag' && x.key === String(m.bag));
        if (!sl && rockBags?.some((b) => b.key === String(m.bag))) {
          rockBags = rockBags.filter((b) => b.key !== String(m.bag));
          left -= offRock(cls, 1);
        }
        if (!sl || sl.held) continue;
        sl.held = true;
        left -= 1;
      }
      continue;
    }
    for (const m of Array.isArray(marks) ? marks : []) {
      if (m?.cls !== cls || m.bag) continue;
      const most = Math.max(1, Math.floor(Number(m.n) || 1));
      if (m.container === ROCK_PLACE) left -= offRock(cls, Math.min(left, most));
      else take(slotAt(m), most);
    }
    for (const sl of order) take(sl);
  }
  return { ...layout, pack, bags, ...(rock ? { rock, rockBags, rockStacks: Object.keys(rock).length ? layout.rockStacks : 0 } : {}) };
}

/** Counts per stack: full stacks first, the remainder last. */
export function splitStacks(count, max) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n <= 0) return [];
  if (!Number.isFinite(max) || max >= n) return [n];
  const out = [];
  let left = n;
  while (left > 0) {
    out.push(Math.min(max, left));
    left -= max;
  }
  return out;
}

function isToolClass(cls, opts) {
  return TOOL_CLASSES.has(cls) || Boolean(opts?.isTool?.(cls));
}

/** A class the pack never slots (furniture and trophies live in hidden bags in the source). */
export function takesNoSlot(cls) {
  // G982: Pot's Cornucopia is a trophy for the house too (js/home-trophies.js), made, not in the GSJS list.
  // #1312 (I321/G683): Painting (items/furniture_painting.js, furniture_base) lives in furniture storage.
  // #1329 (I489): Refrigerator (js/refrigerator.js) is custom furniture and lives in furniture storage.
  return NO_SLOT_CLASSES.has(cls) || cls === 'pots_cornucopia' || cls === 'furniture_painting' || cls === 'bag_furniture_refrigerator';
}

/** element_base: an element (element_red.js and its three siblings). */
export function isElementClass(cls) {
  return ELEMENT_CLASSES.has(String(cls || ''));
}

/**
 * The pack itself takes anything with a slot but elements (bag.js canContain 434-441, bag_generic
 * and every other bag 589: only a pouch holds them, bag_elemental_pouch.js 651-659). Units no pouch
 * can take are the magic rock's (where a reward goes, createItemFromFamiliar); the sources that
 * destroy what doesn't fit ask roomFor first (Austin's ruling, 2026-11-07).
 */
export function packAccepts(cls) {
  return !takesNoSlot(cls) && !ELEMENT_CLASSES.has(cls);
}

/**
 * A stack a save already holds in a pack slot stays there. The remake let elements overflow into a
 * free slot until 2026-11-07: such a stack keeps its count, takes no more, gives first in slot order,
 * and can be dragged into a pouch or dispersed. A new pouch swallows one (layoutPack phase 2a).
 */
export function packKeeps(cls) {
  return !takesNoSlot(cls);
}

/** canContain for a bag kind. */
export function bagAccepts(def, cls, opts = {}) {
  if (!def || takesNoSlot(cls) || isBagClass(cls) || /^bag_/.test(cls)) return false;
  switch (def.holds) {
    case 'tool': return isToolClass(cls, opts);
    case 'spice': return SPICE_CLASSES.has(cls);
    case 'compound': return COMPOUND_CLASSES.has(cls);
    case 'cubimal': return CUBIMAL_CLASSES.has(cls);
    case 'element': return ELEMENT_CLASSES.has(cls);
    default: return !ELEMENT_CLASSES.has(cls) && !NO_BAG_CLASSES.has(cls);
  }
}

const cleanKey = (v) => String(v || '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40);

/** A saved stack count: a whole number from 1, else 0 (unknown). */
const cleanCount = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1e9) : 0;
};

/** Saved arrangement, cleaned. n has one count per place entry (0 where unknown). */
export function normalizePrefs(seed) {
  const out = { bags: [], place: { pack: [] }, n: { pack: [] } };
  if (!seed || typeof seed !== 'object') return out;
  const seen = new Set();
  for (const row of Array.isArray(seed.bags) ? seed.bags : []) {
    const key = cleanKey(row?.key);
    const cls = cleanKey(row?.cls);
    if (!key || !isBagClass(cls) || seen.has(key)) continue;
    seen.add(key);
    const name = canRenameBag(cls) ? cleanBagName(row?.name) : '';
    const sort = canSpecializeBag(cls) && bagSort(row?.sort) ? row.sort : '';
    const kept = { key, cls };
    if (name) kept.name = name;
    if (sort) kept.sort = sort;
    if (sort && !name && row?.sortNamed === true) kept.sortNamed = true;
    out.bags.push(kept);
  }
  const place = seed.place && typeof seed.place === 'object' ? seed.place : {};
  const counts = seed.n && typeof seed.n === 'object' ? seed.n : {};
  for (const [rawKey, list] of Object.entries(place)) {
    const key = rawKey === 'pack' ? 'pack' : cleanKey(rawKey);
    if (!key || (key !== 'pack' && !seen.has(key)) || !Array.isArray(list)) continue;
    const ns = Array.isArray(counts[rawKey]) ? counts[rawKey] : [];
    const entries = [];
    const nums = [];
    list.forEach((raw, i) => {
      if (entries.length >= 64) return;
      const entry = typeof raw === 'string' && raw.startsWith('@') ? `@${cleanKey(raw.slice(1))}` : cleanKey(raw);
      // Slots are fixed (#786): a blank keeps its slot empty, in the pack and in a bag. A bag in a bag
      // never is (PackDisplayManager.as:675), so an '@' entry outside the pack is an empty slot too.
      if (!entry || entry === '@' || (key !== 'pack' && entry.startsWith('@'))) {
        entries.push('');
        nums.push(0);
        return;
      }
      entries.push(entry);
      nums.push(entry.startsWith('@') ? 0 : cleanCount(ns[i]));
    });
    out.place[key] = entries;
    out.n[key] = nums;
  }
  const ring = cleanRing(seed.ring);
  if (ring) out.ring = ring;
  return trimPack(out);
}

/**
 * The bags that may hang on the Key Ring (js/key-ring.js; #1771, Austin 2026-12-23): the Greeter Badge,
 * which can be neither dropped nor stored. Only by the player's own hand and only while it is empty
 * (ringPutOn), so nothing is ever held where the pack does not show it.
 */
export const RING_BAGS = Object.freeze(['bag_greeter_badge']);
const isRingBag = (cls) => RING_BAGS.includes(cls);

/** The Key Ring's saved counts ({ class: how many hang on it }), cleaned; null with none (js/key-ring.js). */
function cleanRing(seed) {
  if (!seed || typeof seed !== 'object' || Array.isArray(seed)) return null;
  const out = {};
  for (const [raw, v] of Object.entries(seed)) {
    const cls = cleanKey(raw);
    const n = cleanCount(v);
    if (cls && n && (!isBagClass(cls) || isRingBag(cls)) && Object.keys(out).length < 64) out[cls] = n;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * How many of a class hang on the Key Ring now, and so how many need slots (PURE). The inventory keeps
 * one count per class and the save keeps the ring's part of it; what the slots hold is prefs.n. More
 * than both is new (or was with the magic rock): on the ring when it takes new ones, else in the pack.
 * Fewer comes off the ring first, unless a verb named a stack in the pack (opts.takeFirst).
 */
export function ringShare(cls, total, saved, opts = {}) {
  const n = Math.max(0, Math.floor(Number(total) || 0));
  if (!opts.ring?.takes?.(cls)) return 0;
  const was = saved?.ring?.[cls] || 0;
  if (isBagClass(cls)) return Math.min(was, n);
  let placed = 0;
  let known = true;
  for (const [key, list] of Object.entries(saved?.place || {})) {
    list.forEach((entry, i) => {
      if (entry !== cls) return;
      const k = saved.n?.[key]?.[i] || 0;
      if (k > 0) placed += k;
      else known = false;
    });
  }
  if (!known) placed = 0;
  const more = n - was - placed;
  if (more >= 0) return opts.ring.auto === false ? was : was + more;
  const named = (Array.isArray(opts.takeFirst) ? opts.takeFirst : []).some((p) => saved?.place?.[String(p?.container)]?.[Math.floor(Number(p?.index))] === cls);
  return named ? Math.min(was, n) : Math.max(0, was + more);
}

function nextBagKey(used) {
  let n = 1;
  while (used.has(`b${n}`)) n += 1;
  return `b${n}`;
}

/** The order classes are auto-placed in: opts.order first, then the rest of the inventory as it reads. */
function classOrder(inv, opts) {
  const out = [];
  const seen = new Set();
  // #1045: opts.order is the whole catalog; only the classes held are kept (no joined copy of both lists).
  const add = (cls) => {
    if (seen.has(cls) || !((Number(inv?.[cls]) || 0) > 0)) return;
    seen.add(cls);
    out.push(cls);
  };
  for (const cls of opts.order || []) add(cls);
  for (const cls in inv || {}) if (Object.hasOwn(inv, cls)) add(cls);
  return out;
}

/** True when a saved bag row holds nothing (no stack in its saved slots). */
const rowHolds = (prefs, key) => (prefs.place[key] || []).some(Boolean);

/**
 * R76 (#1086): which bag goes when a class's count says fewer than its saved rows. A bag is its own
 * thing, as Glitch's itemstack was (items/include/takeable.js takeable_drop 157-213 moves `this`
 * bag, the one the client named): the count alone never picks a bag by its place in the rows.
 * The rows leave in this order, last-first within each: an empty bag the player chose to leave by a
 * count (`leave`: a sale, gift, letter or store), an empty bag with no name or sort, an empty bag with
 * one, an empty bag whose own drop waits for its answer (`wait`: that answer takes it by its name,
 * bagGone), and only then a bag that holds something (its contents are laid out again: they stay
 * held, in the pack, other bags or the rock). A bag that holds something leaves the pack by its key
 * (takeBag), never by a count. Returns the rows kept, in saved order.
 */
export function bagsKept(rows, n, prefs, leave = [], wait = [], keptBags = []) {
  const list = Array.isArray(rows) ? rows : [];
  const want = Math.max(0, Math.floor(Number(n) || 0));
  if (list.length <= want) return list.slice();
  const chosen = new Set((Array.isArray(leave) ? leave : []).map(String));
  const waits = new Set((Array.isArray(wait) ? wait : []).map(String));
  const tier = (row) => {
    // A bag the player is keeping (js/kept-items.js) is the last to go.
    if (keptBags.includes(row.key)) return 5;
    if (rowHolds(prefs, row.key)) return 4;
    if (chosen.has(row.key)) return 0;
    if (waits.has(row.key)) return 3;
    return row.name || row.sort ? 2 : 1;
  };
  const out = list
    .map((row, i) => ({ row, i, t: tier(row) }))
    .sort((a, b) => a.t - b.t || b.i - a.i)
    .slice(0, list.length - want)
    .map((x) => x.row);
  return list.filter((row) => !out.includes(row));
}

/**
 * Which of a class's bags would go first if its count fell by one, as layoutPack picks (bagsKept):
 * its prefs key, or '' (no bag of the class). For a path that has to name one (a store by class).
 */
export function bagToGo(prefs, cls, leave = [], wait = []) {
  const saved = normalizePrefs(prefs);
  const rows = saved.bags.filter((b) => b.cls === cls);
  if (!rows.length) return '';
  const kept = bagsKept(rows, rows.length - 1, saved, leave, wait);
  return rows.find((r) => !kept.includes(r))?.key || '';
}

/**
 * The pack's slots, each bag's slots and what the magic rock holds.
 * @param {Record<string, number>} inv
 * @param {object} prefs saved arrangement (normalizePrefs)
 * @param {{ capacity?: number, catalog?: object, isTool?: (cls: string) => boolean, lastFirst?: (cls: string) => boolean, order?: string[], labels?: Record<string,string>, bagsLeave?: string[], bagsWait?: string[], takeFirst?: { container: string, index: number }[] }} [opts]
 *   bagsLeave: bag keys chosen to leave by a count (a sale, gift, letter or store): when a bag class's
 *   count is fewer than its saved rows, these go first; bagsWait: bags whose own drop waits for its
 *   answer, which a count takes only after every other empty bag (bagsKept, R76).
 *   ring: the Key Ring when the player has it on ({ takes: (cls) => boolean, auto }), else none: its
 *   classes hang on it and take no slot (ringShare); without it a saved ring's items go to the slots.
 *   takeFirst: saved places (prefs place keys and indexes) whose stacks a class's
 *   fewer comes off before the first-in-slot-order rule: the stack a verb was
 *   used on (main.js doVerb 3239-3250 acts on the stack the client named).
 */
export function layoutPack(inv, prefs = null, opts = {}) {
  const capacity = Math.max(1, Math.floor(opts.capacity ?? PACK_CAPACITY));
  const saved = normalizePrefs(prefs);
  // Bag instances: the saved ones of each class first (in saved order), then new keys.
  // Every saved key is taken before any new one is made, so a bag that just
  // arrived never takes the key (and so the contents) of a bag held already,
  // whatever order its class comes in (the catalog lists the vendors' bags in
  // store order: a Generic Bag before a Red Toolbox). In the source nothing
  // held moves when a bag arrives (bag.js:89-238 addItemStack only adds it).
  const used = new Set(saved.bags.map((row) => row.key));
  const instances = [];
  // R76 (#1086): a class with fewer bags than saved rows loses the bags chosen to leave, else the empty plain ones (bagsKept).
  const leave = Array.isArray(opts.bagsLeave) ? opts.bagsLeave.map(String) : [];
  const wait = Array.isArray(opts.bagsWait) ? opts.bagsWait.map(String) : [];
  const keptBags = Array.isArray(opts.keptBags) ? opts.keptBags.map(String) : [];
  const gone = [];
  const savedByCls = new Map();
  for (const row of saved.bags) {
    if (!savedByCls.has(row.cls)) savedByCls.set(row.cls, []);
    savedByCls.get(row.cls).push(row);
  }
  const order = classOrder(inv, opts);
  const ring = {};
  for (const cls of order) {
    if (!isBagClass(cls)) continue;
    const hung = isRingBag(cls) ? ringShare(cls, inv[cls], saved, opts) : 0;
    if (hung > 0) ring[cls] = hung;
    const n = Math.max(0, Math.floor(Number(inv[cls]) || 0)) - hung;
    const rows = bagsKept(savedByCls.get(cls) || [], n, saved, leave, wait, keptBags);
    for (const row of savedByCls.get(cls) || []) if (!rows.includes(row)) gone.push(row.key);
    for (const row of rows) instances.push({ key: row.key, cls, placed: false, name: row.name || '', sort: row.sort || '', sortNamed: Boolean(row.sortNamed) });
    for (let i = rows.length; i < n; i += 1) {
      const key = nextBagKey(used);
      used.add(key);
      instances.push({ key, cls, placed: false, fresh: true, name: '', sort: '', sortNamed: false });
    }
  }
  const byKey = new Map(instances.map((b) => [b.key, b]));
  // Stacks still to place, per class (what hangs on the Key Ring takes no slot: ringShare).
  const left = new Map();
  for (const cls of order) {
    if (isBagClass(cls) || takesNoSlot(cls)) continue;
    const onRing = ringShare(cls, inv[cls], saved, opts);
    if (onRing > 0) ring[cls] = onRing;
    left.set(cls, splitStacks((Number(inv[cls]) || 0) - onRing, stackMaxOf(cls, opts.catalog)));
  }
  const pack = { key: 'pack', label: PACK_LABEL, capacity, slots: [] };
  const boxes = new Map();
  const labelOf = (cls) => opts.labels?.[cls] || opts.catalog?.[cls]?.label || cls;
  const openBox = (inst) => {
    const def = BAG_DEFS[inst.cls];
    // getLabel 592-598: the bag's own name, else its class label (className keeps the latter).
    // A sorted bag with no name of the player's shows the sort's (doSpecialize 796-799).
    const label = inst.name ? bagLabel(inst.name, labelOf(inst.cls)) : inst.sortNamed && inst.sort ? sortName(inst.sort) : labelOf(inst.cls);
    const box = { key: inst.key, cls: inst.cls, label, name: inst.name, className: labelOf(inst.cls), capacity: def.capacity, holds: def.holds, limited: def.limited, onePerClass: Boolean(def.onePerClass), slots: [] };
    if (inst.sort) box.sort = inst.sort;
    if (inst.sortNamed && inst.sort) box.sortNamed = true;
    boxes.set(inst.key, box);
    return box;
  };
  // A bag in pack slot `at` (an empty one), else in the next slot.
  const putBag = (inst, at = pack.slots.length) => {
    inst.placed = true;
    pack.slots[at] = { kind: 'bag', key: inst.key, cls: inst.cls, count: 1, ...(inst.name ? { name: inst.name } : {}) };
    openBox(inst);
  };
  const packUsed = () => slotsUsed(pack.slots);
  const boxTakes = (box, cls) => {
    if (slotsUsed(box.slots) >= box.capacity) return false;
    if (!bagAccepts(BAG_DEFS[box.cls], cls, opts)) return false;
    if (box.onePerClass && box.slots.some((s) => s.cls === cls)) return false;
    return true;
  };
  // addItemStack's candidate order (bag.js:113-188): limited bags 0; with Internal Sortitude the bags
  // sorted for the class 1, the pack 2, bags not sorted 3, bags sorted for something else 4; without
  // it the pack 2 and every other bag 3 (stable: bags keep their pack order within a rank).
  // #1527 (ours, Austin's pick A 2026-12-18; Glitch's toolbox was not limited, so a tool went to the
  // pack first): with Internal Sortitude a toolbox counts as sorted for tools, rank 1. It only takes
  // tools (bagAccepts), and a full one is no option, so the tool falls back to the pack as before.
  const routeRank = (box, cls) => {
    if (box === pack) return 2;
    if (box.limited) return 0;
    if (!opts.sortitude) return 3;
    if (box.sort) return sortTakes(box.sort, cls, opts) ? 1 : 4;
    if (box.holds === 'tool') return 1;
    return 3;
  };
  const putStack = (container, cls) => {
    const queue = left.get(cls);
    const slot = { kind: 'stack', cls, count: queue.shift() };
    // A new stack takes its container's first empty slot (items/bag.js firstEmptySlot 37-50).
    container.slots[firstEmpty(container.slots)] = slot;
  };
  const has = (cls) => (left.get(cls)?.length || 0) > 0;

  // A class whose every saved stack has its count keeps those counts (prefs.n);
  // one saved before counts were kept is split as it always was (full stacks
  // first, in saved order), once.
  const counted = new Set();
  const legacy = new Set();
  for (const [key, list] of Object.entries(saved.place)) {
    list.forEach((entry, i) => {
      if (entry.startsWith('@')) return;
      if (saved.n[key]?.[i] > 0) counted.add(entry);
      else legacy.add(entry);
    });
  }
  for (const cls of legacy) counted.delete(cls);
  // The saved stacks kept, per class, in slot order (each { container, slot, saved }).
  const held = new Map();
  const reserved = (cls) => held.get(cls)?.length || 0;
  const keepStack = (container, cls, savedCount, key, at) => {
    if (!left.has(cls)) return;
    if (!counted.has(cls) && reserved(cls) >= left.get(cls).length) return;
    const slot = { kind: 'stack', cls, count: 0 };
    container.slots.push(slot);
    if (!held.has(cls)) held.set(cls, []);
    held.get(cls).push({ container, slot, saved: savedCount, key, at });
  };

  // Phase 1: the saved pack, slot by slot (a slot whose bag or stack is gone stays empty: #786),
  // then each placed bag's saved contents.
  (saved.place.pack || []).forEach((entry, i) => {
    if (i >= capacity) return;
    if (entry.startsWith('@')) {
      const inst = byKey.get(entry.slice(1));
      if (inst && !inst.placed && !inst.fresh) putBag(inst);
    } else if (entry && packKeeps(entry)) {
      keepStack(pack, entry, saved.n.pack?.[i] || 0, 'pack', i);
    }
    if (pack.slots.length === i) pack.slots.push(emptySlot());
  });
  for (const slot of pack.slots) {
    if (slot.kind !== 'bag') continue;
    const box = boxes.get(slot.key);
    // Slot by slot too (#786: a bag's slots are fixed, as the pack's).
    (saved.place[slot.key] || []).forEach((cls, i) => {
      if (i >= box.capacity) return;
      if (cls && boxTakes(box, cls)) keepStack(box, cls, saved.n[slot.key]?.[i] || 0, slot.key, i);
      if (box.slots.length === i) box.slots.push(emptySlot());
    });
  }
  // Each kept stack's count. A saved count stays as it is; more tops up the stacks
  // held (limited bags, then the pack, then the other bags: bag.js:157-206) and
  // the rest waits for new slots (phase 2b); fewer comes off the first stack in
  // slot order, a bag's slots where the bag sits (bag.js:316-404), and a stack
  // that empties gives up its slot. Nothing held moves.
  const emptied = new Set();
  for (const [cls, list] of held) {
    const max = stackMaxOf(cls, opts.catalog);
    const total = left.get(cls).reduce((a, b) => a + b, 0);
    if (!counted.has(cls)) {
      for (const h of list) h.slot.count = left.get(cls).shift();
      continue;
    }
    let sum = 0;
    for (const h of list) {
      h.slot.count = Math.min(h.saved, max);
      sum += h.slot.count;
    }
    if (total >= sum) {
      let more = total - sum;
      const rank = (h) => routeRank(h.container, cls);
      const topUp = list.filter((h) => h.container !== pack || packAccepts(cls)).sort((a, b) => rank(a) - rank(b));
      for (const h of topUp) {
        if (more <= 0) break;
        const add = Math.min(more, Math.max(0, max - h.slot.count));
        h.slot.count += add;
        more -= add;
      }
      left.set(cls, splitStacks(more, max));
    } else {
      let less = sum - total;
      const where = new Map(list.map((h) => [h.slot, h]));
      const firstFirst = [];
      for (const s of pack.slots) {
        if (where.has(s)) firstFirst.push(where.get(s));
        else if (s.kind === 'bag') for (const t of boxes.get(s.key).slots) if (where.has(t)) firstFirst.push(where.get(t));
      }
      // A class whose units each carry their own state (js/tools.js copies: a tool's wear, a jar's
      // Fireflies) gives its last unit first: the copy js/tools.js lets go when no verb chose one,
      // so the slot that empties is always the one whose wear left (2026-11-04).
      if (opts.lastFirst?.(cls)) firstFirst.reverse();
      // What is in a bag the player is keeping goes last (js/kept-items.js); a class of copies goes by its copy.
      else if (keptBags.length) firstFirst.sort((a, b) => Number(keptBags.includes(a.container.key)) - Number(keptBags.includes(b.container.key)));
      // The stack a verb was used on gives first (takeFirst), then the rest in slot order.
      const first = [];
      for (const p of Array.isArray(opts.takeFirst) ? opts.takeFirst : []) {
        const h = firstFirst.find((x) => x.key === String(p?.container) && x.at === Math.floor(Number(p?.index)));
        if (h && !first.includes(h)) first.push(h);
      }
      firstFirst.splice(0, firstFirst.length, ...first, ...firstFirst.filter((h) => !first.includes(h)));
      for (const h of firstFirst) {
        if (less <= 0) break;
        const take = Math.min(less, h.slot.count);
        h.slot.count -= take;
        less -= take;
        if (h.slot.count <= 0) emptied.add(h.slot);
      }
      left.set(cls, []);
    }
  }
  if (emptied.size) {
    // An emptied stack leaves its slot empty, in the pack and in a bag (#786).
    pack.slots = pack.slots.map((s) => (emptied.has(s) ? emptySlot() : s));
    for (const box of boxes.values()) box.slots = box.slots.map((s) => (emptied.has(s) ? emptySlot() : s));
  }
  // Pack tightly (js/bag-packing.js, Austin 2026-11-29, ours): the empty slots go to the end of the row
  // and of each bag, before anything new arrives, so what arrives goes on the end. `moved` says where
  // each kept stack went from its saved place ('container:index' to its new index) for whatever
  // remembered a stack by its place (bags-feature's open menu and takes).
  const tight = isTight(opts);
  const moved = {};
  if (tight) {
    for (const box of [pack, ...boxes.values()]) box.slots = box.slots.filter((s) => !isEmptySlot(s));
    for (const list of held.values()) {
      for (const h of list) {
        const now = h.container.slots.indexOf(h.slot);
        if (now >= 0 && now !== h.at) moved[`${h.key}:${h.at}`] = now;
      }
    }
  }
  // Phase 2a: a bag with no saved place (one that just arrived, or one the magic rock gives
  // back) takes the first empty pack slot (bag.js firstEmptySlot 37-50, addItemStack 208-232).
  // In a full pack it goes in the slot of the leftmost stack it can hold, which goes into it
  // (arrivalSlot: the remake's own, so a full pack still takes a bag; Glitch refused it).
  // A pouch that arrives takes in an element stack an old save left in a pack slot (packKeeps), in that
  // stack's slot: the pack never held elements (bag.js canContain 434-441).
  for (const inst of instances) {
    if (inst.placed) continue;
    const box = { cls: inst.cls, capacity: BAG_DEFS[inst.cls].capacity, onePerClass: Boolean(BAG_DEFS[inst.cls].onePerClass), slots: [] };
    const stray = BAG_DEFS[inst.cls].holds === 'element'
      ? pack.slots.findIndex((s) => s.kind === 'stack' && !packAccepts(s.cls) && boxTakes(box, s.cls))
      : -1;
    if (packUsed() < capacity && stray < 0) {
      putBag(inst, firstEmpty(pack.slots));
      continue;
    }
    const at = stray >= 0 ? stray : arrivalSlot(pack.slots, capacity, (cls) => boxTakes(box, cls));
    if (at === null || at < 0) continue;
    const swallowed = pack.slots[at];
    putBag(inst, at);
    boxes.get(inst.key).slots.push(swallowed);
  }
  // Phase 2b: every other stack, the source's order: limited bags, then the pack, then the other bags
  // (with Internal Sortitude: the bags sorted for it, the pack, the bags not sorted, the rest).
  const bagSlots = () => pack.slots.filter((s) => s.kind === 'bag').map((s) => boxes.get(s.key));
  for (const cls of order) {
    while (has(cls)) {
      const all = bagSlots();
      const options = [...all.filter((b) => boxTakes(b, cls))];
      if (packUsed() < capacity && packAccepts(cls)) options.push(pack);
      options.sort((a, b) => routeRank(a, cls) - routeRank(b, cls));
      const target = options[0];
      if (!target) break;
      putStack(target, cls);
    }
  }
  // What doesn't fit: the magic rock holds it.
  const rock = {};
  let rockStacks = 0;
  for (const [cls, queue] of left) {
    if (!queue.length) continue;
    rock[cls] = queue.reduce((a, b) => a + b, 0);
    rockStacks += queue.length;
  }
  const rockBags = instances.filter((b) => !b.placed).map((b) => ({ key: b.key, cls: b.cls, ...(b.name ? { name: b.name } : {}) }));
  for (const b of rockBags) {
    rock[b.cls] = (rock[b.cls] || 0) + 1;
    rockStacks += 1;
  }
  // The empty slots after the last one used are not kept (an empty one before it is: #786).
  for (const box of [pack, ...boxes.values()]) {
    while (box.slots.length && isEmptySlot(box.slots[box.slots.length - 1])) box.slots.pop();
    if (box !== pack) box.used = slotsUsed(box.slots);
  }
  for (const slot of pack.slots) {
    if (slot.kind === 'bag') {
      const box = boxes.get(slot.key);
      slot.used = box.used;
      slot.capacity = box.capacity;
    }
  }
  const nextPrefs = {
    bags: instances.map((b) => {
      const row = { key: b.key, cls: b.cls };
      if (b.name) row.name = b.name;
      if (b.sort) row.sort = b.sort;
      if (b.sort && b.sortNamed && !b.name) row.sortNamed = true;
      return row;
    }),
    place: { pack: pack.slots.map((s) => (s.kind === 'bag' ? `@${s.key}` : isEmptySlot(s) ? '' : s.cls)) },
    n: { pack: pack.slots.map((s) => (s.kind === 'stack' ? s.count : 0)) },
  };
  for (const [key, box] of boxes) {
    nextPrefs.place[key] = box.slots.map((s) => (isEmptySlot(s) ? '' : s.cls));
    nextPrefs.n[key] = box.slots.map((s) => (isEmptySlot(s) ? 0 : s.count));
  }
  if (Object.keys(ring).length) nextPrefs.ring = { ...ring };
  // Where each class sits, in slot counts (pack + bags), for "given back" and tests.
  const slotted = {};
  for (const s of pack.slots) if (s.kind === 'stack') slotted[s.cls] = (slotted[s.cls] || 0) + s.count;
  for (const s of pack.slots) if (s.kind === 'bag') slotted[s.cls] = (slotted[s.cls] || 0) + 1;
  for (const box of boxes.values()) for (const s of box.slots) if (s.kind === 'stack') slotted[s.cls] = (slotted[s.cls] || 0) + s.count;
  return {
    capacity,
    pack,
    bags: Object.fromEntries(boxes),
    rock,
    rockStacks,
    rockBags,
    ring,
    slotted,
    used: packUsed(),
    free: capacity - packUsed(),
    prefs: nextPrefs,
    bagsGone: gone,
    packing: tight ? 'tight' : 'fixed',
    ...(tight ? { moved } : {}),
  };
}

/**
 * Where each unit of a class sits, in the order the source looks for one:
 * bag.js findFirst 672-694 walks the pack's slots in order and a bag's
 * contents where the bag sits (players/inc_items.js items_find_working_tool
 * 729-732). One entry per unit ({ container, index }); what the magic rock
 * holds comes after. js/tools.js keeps a tool's wear per unit in this order.
 */
export function unitPlaces(layout, cls) {
  const out = [];
  const add = (container, slot, index) => {
    if (slot?.kind !== 'stack' || slot.cls !== cls) return;
    for (let k = 0; k < Math.max(1, Math.floor(Number(slot.count) || 1)); k += 1) out.push({ container, index });
  };
  (layout?.pack?.slots || []).forEach((slot, i) => {
    if (slot.kind === 'bag') (layout.bags?.[slot.key]?.slots || []).forEach((inner, j) => add(slot.key, inner, j));
    else add('pack', slot, i);
  });
  return out;
}

/** The first unit's place in unitPlaces order of the stack at (container, index), or -1. */
export function unitRankAt(layout, cls, container, index) {
  return unitPlaces(layout, cls).findIndex((p) => p.container === container && p.index === index);
}

/**
 * Where a bag that arrives goes: the first empty pack slot (items/bag.js firstEmptySlot 37-50;
 * report #786), returned as -1. In a full pack it goes in the slot of the leftmost stack it can hold
 * (slot order, as the row shows it), and that stack goes into it: the index of that stack. This
 * is the remake's own, kept from Austin's 2026-10-31 rule so a full pack still takes a bag
 * (Glitch refused it: bag.js:89-238, inc_stores.js:170-173; Austin kept it 2026-11-28,
 * pack-full-bag-arrival). null when there is neither (the magic
 * rock holds the bag, and a vendor refuses the sale). A stack is never put in a bag that would
 * refuse it (a Spice Rack and an apple).
 */
export function arrivalSlot(slots, capacity, takes) {
  if (slotsUsed(slots) < capacity) return -1;
  for (let i = 0; i < slots.length; i += 1) if (slots[i]?.kind === 'stack' && takes(slots[i].cls)) return i;
  return null;
}

/**
 * Fast, allocation-free check whether `n` units of `cls` can come off the Key Ring into `layout`'s
 * slots without overflowing to the magic rock (no prefs deep-clone or second layoutPack).
 */
export function ringCanTakeOut(layout, cls, n = 1, opts = {}) {
  if (!layout?.pack) return false;
  const want = Math.max(1, Math.floor(Number(n) || 1));
  if ((layout.ring?.[cls] || 0) < want) return false;
  if (takesNoSlot(cls)) return true;
  if ((layout.rock?.[cls] || 0) > 0) return false;
  if (isBagClass(cls)) {
    const def = BAG_DEFS[cls];
    if (layout.free >= want) return true;
    let room = layout.free;
    for (const s of layout.pack.slots) {
      if (s?.kind === 'stack' && bagAccepts(def, s.cls, opts)) {
        room += 1;
        if (room >= want) return true;
      }
    }
    return false;
  }
  const max = stackMaxOf(cls, opts.catalog);
  let room = 0;
  const allowPack = packAccepts(cls);
  if (allowPack) {
    if (layout.free > 0) {
      room += layout.free * max;
      if (room >= want) return true;
    }
    for (const s of layout.pack.slots) {
      if (s?.kind === 'stack' && s.cls === cls && s.count < max) {
        room += max - s.count;
        if (room >= want) return true;
      }
    }
  }
  for (const box of Object.values(layout.bags || {})) {
    for (const s of box.slots) {
      if (s?.kind === 'stack' && s.cls === cls && s.count < max) {
        room += max - s.count;
        if (room >= want) return true;
      }
    }
    const free = box.capacity - box.used;
    if (free > 0 && bagAccepts(BAG_DEFS[box.cls], cls, opts)) {
      if (!box.onePerClass || !box.slots.some((s) => s?.kind === 'stack' && s.cls === cls)) {
        room += (box.onePerClass ? 1 : free) * max;
        if (room >= want) return true;
      }
    }
  }
  return false;
}

/**
 * Take `n` of a class off the Key Ring into the pack's slots. { ok, prefs, reason }: refused with
 * nothing on the ring, or with no slot for them (the magic rock never gets one this way).
 */
export function ringTakeOut(inv, prefs, cls, n = 1, opts = {}) {
  const layout = layoutPack(inv, prefs, opts);
  const want = Math.max(1, Math.floor(Number(n) || 1));
  if ((layout.ring[cls] || 0) < want) return { ok: false, reason: 'missing', prefs: layout.prefs };
  const next = JSON.parse(JSON.stringify(layout.prefs));
  next.ring[cls] -= want;
  // Not the auto-collect rule: that would hang it straight back up.
  const after = layoutPack(inv, next, { ...opts, ring: { ...opts.ring, auto: false }, takeFirst: [] });
  if (after.rockStacks > layout.rockStacks || (after.rock[cls] || 0) > (layout.rock[cls] || 0)) return { ok: false, reason: PACK_COPY.noRoom(PACK_LABEL), prefs: layout.prefs };
  return { ok: true, prefs: after.prefs };
}

/**
 * Hang units of a class on the Key Ring: the stack at `from` ({ container, index }), else every one
 * the pack holds. { ok, prefs, moved }.
 */
export function ringPutOn(inv, prefs, cls, from = null, opts = {}) {
  const layout = layoutPack(inv, prefs, opts);
  if (!opts.ring?.takes?.(cls)) return { ok: false, reason: 'not_ring', prefs: layout.prefs };
  const next = JSON.parse(JSON.stringify(layout.prefs));
  if (isBagClass(cls)) return hangBag(inv, layout, next, cls, opts);
  let moved = 0;
  for (const [key, list] of Object.entries(next.place)) {
    list.forEach((entry, i) => {
      if (entry !== cls || (from && (from.container !== key || Math.floor(Number(from.index)) !== i))) return;
      moved += next.n[key][i] || 0;
      list[i] = '';
      next.n[key][i] = 0;
    });
  }
  if (!from) moved += layout.rock[cls] || 0;
  if (!moved) return { ok: false, reason: 'missing', prefs: layout.prefs };
  next.ring = { ...next.ring, [cls]: (layout.ring[cls] || 0) + moved };
  return { ok: true, prefs: layoutPack(inv, trimPack(next), { ...opts, takeFirst: [] }).prefs, moved };
}

/** Hang an empty bag up (RING_BAGS): its row and its pack slot go, and its count hangs on the ring. */
function hangBag(inv, layout, next, cls, opts) {
  const mine = Object.values(layout.bags).filter((b) => b.cls === cls);
  if (!mine.length) return { ok: false, reason: 'missing', prefs: layout.prefs };
  const empty = mine.find((b) => !slotsUsed(b.slots));
  if (!empty) return { ok: false, reason: 'not_empty', prefs: layout.prefs };
  next.bags = next.bags.filter((b) => b.key !== empty.key);
  next.place.pack = next.place.pack.map((entry) => (entry === `@${empty.key}` ? '' : entry));
  delete next.place[empty.key];
  delete next.n[empty.key];
  next.ring = { ...next.ring, [cls]: (layout.ring[cls] || 0) + 1 };
  return { ok: true, prefs: layoutPack(inv, trimPack(next), { ...opts, takeFirst: [] }).prefs, moved: 1 };
}

/** Units of overflow (stacks the rock holds), the measure room is judged by. */
function overflowOf(layout) {
  return layout.rockStacks;
}

/**
 * How many of `want` units of a class the pack can take now without anything
 * more going to the magic rock (isBagFull / canFitHowMany, bag.js:443-462, 516-546).
 */
export function roomFor(inv, prefs, cls, want = 1, opts = {}) {
  const n = Math.max(0, Math.floor(Number(want) || 0));
  if (!cls || n <= 0) return 0;
  if (takesNoSlot(cls)) return n;
  const base = layoutPack(inv, prefs, opts);
  const before = overflowOf(base);
  const baseRock = base.rock[cls] || 0;
  const fits = (k) => {
    const trial = { ...inv, [cls]: (Number(inv?.[cls]) || 0) + k };
    const out = layoutPack(trial, base.prefs, opts);
    return overflowOf(out) === before && (out.rock[cls] || 0) === baseRock;
  };
  if (fits(n)) return n;
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * #1456 (I523): how many of `want` units of a class a vendor buy may overflow to the magic rock.
 * Only unwrapped Gift Boxes (`bag_gift_box`) are allowed to overflow at a vendor, up to
 * GIFT_BOX_ROCK_CAP held by the magic rock.
 */
export function vendorRockAllowance(inv, prefs, cls, want = 1, opts = {}) {
  const c = String(cls || '');
  const n = Math.max(0, Math.floor(Number(want) || 0));
  if (c !== 'bag_gift_box' || n <= 0) return 0;
  const layout = layoutPack(inv, prefs, opts);
  const inRock = Math.max(0, Math.floor(Number(layout.rock?.bag_gift_box) || 0));
  return Math.min(n, Math.max(0, GIFT_BOX_ROCK_CAP - inRock));
}

/**
 * #1027: how many more slots (the pack's and its bags') `want` more units of a class fill where they
 * would land now: the vendor's Buy button says it ("fills 10 slots"; the words are ours, Glitch's
 * button said only the price). 0 for a class that takes no slot.
 */
export function slotsFilled(inv, prefs, cls, want = 1, opts = {}) {
  const n = Math.max(0, Math.floor(Number(want) || 0));
  if (!cls || n <= 0 || takesNoSlot(cls)) return 0;
  const held = (layout) => {
    let k = 0;
    for (const s of layout.pack.slots) if (!isEmptySlot(s) && s.cls === cls) k += 1;
    for (const box of Object.values(layout.bags)) for (const s of box.slots) if (!isEmptySlot(s) && s.cls === cls) k += 1;
    return k;
  };
  const base = layoutPack(inv, prefs, opts);
  const after = layoutPack({ ...inv, [cls]: (Number(inv?.[cls]) || 0) + n }, base.prefs, opts);
  return Math.max(0, held(after) - held(base));
}

/**
 * Move one stack (or a bag) to another container, as a drag does
 * (PackDisplayManager.as _findItemDragTargetSlot 660-760, the inventory move 1000+).
 * from = { container: 'pack'|bagKey, index }; to = { container: 'pack'|bagKey, index? } or { bag: bagKey }.
 * Slots are fixed, in the pack and in every bag (#786): dropped on an empty slot it goes there and
 * leaves its own slot empty; on a stack of its own class with room it joins it; on a slot holding
 * something else the two swap places (pack-slot-swap, the remake's own: Austin 2026-11-28; the
 * client offered no such target, 684-712), when each may sit where the other was. With no slot
 * named (a drop on a bag's button, or on a container), it tops up that container's stacks of its
 * class and the rest takes the first empty slot.
 * Returns { ok, prefs, reason, merged?, swapped? }.
 */
export function moveStack(inv, prefs, from, to, opts = {}) {
  const layout = layoutPack(inv, prefs, opts);
  const src = from?.container === 'pack' ? layout.pack : layout.bags[from?.container];
  const slot = src?.slots?.[Math.floor(Number(from?.index))];
  if (!slot || isEmptySlot(slot)) return { ok: false, reason: 'missing', prefs: layout.prefs };
  const destKey = to?.bag ? to.bag : to?.container || 'pack';
  const dest = destKey === 'pack' ? layout.pack : layout.bags[destKey];
  if (!dest) return { ok: false, reason: 'missing', prefs: layout.prefs };
  if (slot.kind === 'bag') {
    // PackDisplayManager.as:675 and :708: a bag only ever sits in the root row.
    if (destKey !== 'pack') return { ok: false, reason: PACK_COPY.bagInBag, prefs: layout.prefs };
  } else if (destKey !== 'pack') {
    if (!bagAccepts(BAG_DEFS[dest.cls], slot.cls, opts)) {
      const reason = slot.cls === 'bag_gift_box' || slot.cls === 'bag_gift_box_wrapped'
        ? PACK_COPY.giftBoxInBag
        : PACK_COPY.wontHold(dest.label);
      return { ok: false, reason, prefs: layout.prefs };
    }
  } else if (src !== layout.pack && !packAccepts(slot.cls)) {
    return { ok: false, reason: PACK_COPY.wontHold('Your pack'), prefs: layout.prefs };
  }
  const next = JSON.parse(JSON.stringify(layout.prefs));
  const srcKey = src === layout.pack ? 'pack' : from.container;
  const destCap = dest === layout.pack ? layout.capacity : dest.capacity;
  const toAt = Number.isFinite(Number(to?.index)) && !to?.bag && Math.floor(Number(to.index)) >= 0 && Math.floor(Number(to.index)) < destCap ? Math.floor(Number(to.index)) : -1;
  const onto = toAt >= 0 ? dest.slots[toAt] : null;
  const entry = slot.kind === 'bag' ? `@${slot.key}` : slot.cls;
  const list = next.place[srcKey];
  let at = Math.floor(Number(from.index));
  if (list[at] !== entry) at = list.indexOf(entry);
  // Each stack carries its own count (prefs.n), so the one dragged is the one that moves.
  const count = slot.kind === 'bag' ? 0 : next.n[srcKey]?.[at] || slot.count;
  // Player report 37: a stack dropped on a stack of its own class that has room joins it, up to
  // the class's stack max, and what does not fit stays where it was. The client offers such a
  // stack as a drop target (PackDisplayManager.as _findItemDragTargetSlot 700-711: same class,
  // not full; the partly-fitting drag allowed, 711) and sends inventory_move to its slot
  // (_packDragCompleteHandler 979-1006); the server adds into that slot and puts the rest back
  // (GSJS main.js doInventoryMove, bag.js addItemStack 241-258). Inside one container too.
  // Only places change: the counts per class, the save's inventory and the ledger stay as they are.
  if (slot.kind === 'stack' && onto?.kind === 'stack' && onto !== slot && onto.cls === slot.cls) {
    const max = stackMaxOf(slot.cls, opts.catalog);
    // A full stack of its own class is no target (713): nothing moves.
    if (onto.count >= max) return { ok: false, reason: '', prefs: layout.prefs };
    const moved = Math.min(count, max - onto.count);
    next.n[destKey][toAt] = onto.count + moved;
    if (count - moved > 0) next.n[srcKey][at] = count - moved;
    else vacate(next, srcKey, at);
    // Packed tightly, a stack that joined another all the way leaves no gap behind.
    return { ok: true, prefs: isTight(opts) ? layoutPack(inv, next, opts).prefs : trimPack(next), merged: moved };
  }
  if (onto && onto === slot) return { ok: false, reason: '', prefs: layout.prefs };
  // Pack tightly (js/bag-packing.js, Austin 2026-11-29, ours): dropped on a slot holding something
  // else, it goes in there and the rest shift along one (the arrangement has no gaps then, so a list
  // index is a slot). Into another container that is full there is no room to shift into: it swaps,
  // as Fixed slots does (below).
  if (isTight(opts) && onto && !isEmptySlot(onto) && (srcKey === destKey || slotsUsed(dest.slots) < destCap)) {
    if (srcKey !== destKey && dest.onePerClass && dest.slots.some((x) => x.cls === slot.cls)) return { ok: false, reason: PACK_COPY.wontHold(dest.label), prefs: layout.prefs };
    next.place[srcKey].splice(at, 1);
    next.n[srcKey]?.splice(at, 1);
    const destList = (next.place[destKey] ||= []);
    const destNums = (next.n[destKey] ||= destList.map(() => 0));
    const ins = Math.min(toAt, destList.length);
    destList.splice(ins, 0, entry);
    destNums.splice(ins, 0, count);
    const after = layoutPack(inv, next, opts);
    const got = destKey === 'pack' ? after.pack.slots[ins] : after.bags[destKey]?.slots?.[ins];
    const landed = slot.kind === 'bag' ? got?.key === slot.key : got?.cls === slot.cls;
    if (!landed || overflowOf(after) > overflowOf(layout)) return { ok: false, reason: PACK_COPY.noRoom(dest.label || PACK_LABEL), prefs: layout.prefs };
    return { ok: true, prefs: after.prefs, inserted: true };
  }
  if (onto && !isEmptySlot(onto)) {
    // pack-slot-swap (Austin 2026-11-28): the two change places, when each may sit where the other was.
    const other = onto.kind === 'bag' ? `@${onto.key}` : onto.cls;
    const otherCount = onto.kind === 'bag' ? 0 : next.n[destKey]?.[toAt] || onto.count;
    if (srcKey !== destKey) {
      if (onto.kind === 'bag') return { ok: false, reason: PACK_COPY.bagInBag, prefs: layout.prefs };
      const backOk = srcKey === 'pack'
        ? packAccepts(onto.cls)
        : bagAccepts(BAG_DEFS[src.cls], onto.cls, opts) && !(src.onePerClass && src.slots.some((x, i) => i !== at && x.cls === onto.cls));
      if (!backOk) return { ok: false, reason: PACK_COPY.wontHold(srcKey === 'pack' ? 'Your pack' : src.label), prefs: layout.prefs };
      if (dest.onePerClass && dest.slots.some((x, i) => i !== toAt && x.cls === slot.cls)) return { ok: false, reason: PACK_COPY.wontHold(dest.label), prefs: layout.prefs };
    }
    setEntry(next, srcKey, at, other, otherCount);
    setEntry(next, destKey, toAt, entry, count);
    const after = layoutPack(inv, next, opts);
    const placeOf = (key, i) => (key === 'pack' ? after.pack.slots[i] : after.bags[key]?.slots?.[i]);
    const landed = (s, key, i) => {
      const got = placeOf(key, i);
      return s.kind === 'bag' ? got?.key === s.key : got?.cls === s.cls;
    };
    if (!landed(slot, destKey, toAt) || !landed(onto, srcKey, at) || overflowOf(after) > overflowOf(layout)) {
      return { ok: false, reason: PACK_COPY.noRoom(dest.label || PACK_LABEL), prefs: layout.prefs };
    }
    return { ok: true, prefs: after.prefs, swapped: true };
  }
  if (toAt >= 0) {
    // An empty slot: it goes there, whole, and its own slot stays empty (#786).
    if (srcKey !== destKey && slotsUsed(dest.slots) >= destCap) return { ok: false, reason: PACK_COPY.noRoom(dest.label || PACK_LABEL), prefs: layout.prefs };
    vacate(next, srcKey, at);
    setEntry(next, destKey, toAt, entry, count);
  } else {
    // No slot named: inside its own container nothing moves.
    if (srcKey === destKey) return { ok: false, reason: '', prefs: layout.prefs };
    vacate(next, srcKey, at);
    const destList = (next.place[destKey] ||= []);
    const destNums = (next.n[destKey] ||= destList.map(() => 0));
    // Into another container, a stack first tops up that container's stacks of its
    // class (bag.js:191-206 addItemStack, existing stacks before a free slot); only
    // what is left takes the first empty slot. A full container takes what merges; the rest stays put.
    let rest = count;
    if (slot.kind === 'stack') {
      const max = stackMaxOf(slot.cls, opts.catalog);
      destList.forEach((cls, i) => {
        if (rest <= 0 || cls !== slot.cls) return;
        const add = Math.min(rest, Math.max(0, max - (destNums[i] || 0)));
        destNums[i] += add;
        rest -= add;
      });
    }
    if (rest > 0 && slotsUsed(dest.slots) >= destCap) {
      if (rest === count) return { ok: false, reason: PACK_COPY.noRoom(dest.label || PACK_LABEL), prefs: layout.prefs };
      // What did not fit goes back where it was.
      setEntry(next, srcKey, at, entry, rest);
      rest = 0;
    }
    if (rest > 0) setEntry(next, destKey, firstEmptyEntry(destList), entry, rest);
  }
  const after = layoutPack(inv, next, opts);
  const landed = destKey === 'pack'
    ? after.pack.slots.some((s) => (slot.kind === 'bag' ? s.key === slot.key : s.cls === slot.cls))
    : (after.bags[destKey]?.slots || []).some((s) => s.cls === slot.cls);
  if (!landed || overflowOf(after) > overflowOf(layout)) {
    return { ok: false, reason: PACK_COPY.noRoom(dest.label || PACK_LABEL), prefs: layout.prefs };
  }
  return { ok: true, prefs: after.prefs };
}

/** Each stack ({ cls, count }), split as the pack would (full stacks first): tools and the rest, in auto-place order. */
function stacksByKind(inv, opts) {
  const toolStacks = [];
  const otherStacks = [];
  for (const cls of classOrder(inv, opts)) {
    if (isBagClass(cls) || takesNoSlot(cls)) continue;
    for (const count of splitStacks(inv[cls], stackMaxOf(cls, opts.catalog))) (isToolClass(cls, opts) ? toolStacks : otherStacks).push({ cls, count });
  }
  return { toolStacks, otherStacks };
}

/**
 * First load of a save made before bags (solo only): pack what overflows into
 * bags, a Red Toolbox for tools and Bigger Bags for the rest, so everything
 * fits and the pack keeps its free slots. Returns { mint: [cls...], prefs }.
 */
export function packIntoBags(inv, opts = {}) {
  const capacity = Math.max(1, Math.floor(opts.capacity ?? PACK_CAPACITY));
  const first = layoutPack(inv, null, opts);
  if (!first.rockStacks) return { mint: [], prefs: first.prefs };
  const { toolStacks, otherStacks } = stacksByKind(inv, opts);
  const mint = [];
  const room = BAG_DEFS.bag_bigger.capacity;
  let tools = toolStacks.length;
  if (tools >= 4) {
    mint.push('bag_toolbox_red');
    tools = Math.max(0, tools - BAG_DEFS.bag_toolbox_red.capacity);
  }
  let rest = tools + otherStacks.length;
  while (rest > 0 && mint.length < capacity - 1) {
    mint.push('bag_bigger');
    rest -= room;
  }
  return { mint, prefs: arrangeIntoBags(inv, mint, opts) };
}

/** Austin 2026-10-27: every multiplayer character made before bags gets at least this many Bigger Bags. */
export const STARTER_FLOOR = 2;

/**
 * A multiplayer character's starter bags (decided by the site,
 * groddle-afternoon-site src/LedgerStarter.php starterKit, which this
 * mirrors for the tests): the solo migration's kit, then Bigger Bags until
 * there are at least STARTER_FLOOR of them, at most capacity - 1 bags in all.
 * Returns { mint, solo } (solo: how many of mint the solo rule gives).
 */
export function starterKit(inv, opts = {}) {
  const capacity = Math.max(1, Math.floor(opts.capacity ?? PACK_CAPACITY));
  const mint = [...packIntoBags(inv, opts).mint];
  const solo = mint.length;
  let bigger = mint.filter((c) => c === 'bag_bigger').length;
  for (; bigger < STARTER_FLOOR && mint.length < capacity - 1; bigger += 1) mint.push('bag_bigger');
  return { mint, solo };
}

/**
 * The arrangement packIntoBags makes, for bags that just arrived (the solo
 * migration's, or a multiplayer character's starter bags from the site's
 * ledger): the new bags in the first empty pack slots, a toolbox filled with tool stacks,
 * then each other bag with the stacks left, in auto-place order. Anything left
 * over is placed by layoutPack as usual (free pack slots, then the magic rock).
 * keep: the arrangement of the bags held before these arrived (prefs shape):
 * they keep their keys, their pack slots and everything in them; only the
 * stacks outside them are laid into the new bags
 * (the source never moves a held stack when a bag arrives, bag.js:89-238).
 * Returns prefs (normalizePrefs shape).
 */
export function arrangeIntoBags(inv, mint, opts = {}, keep = null) {
  const { toolStacks, otherStacks } = stacksByKind(inv, opts);
  const list = (Array.isArray(mint) ? mint : []).filter((cls) => isBagClass(cls));
  const prefs = { bags: [], place: { pack: [] }, n: { pack: [] } };
  const kept = normalizePrefs(keep);
  const used = new Set();
  (kept.place.pack || []).forEach((entry, slotAt) => {
    const key = entry.startsWith('@') ? entry.slice(1) : '';
    const row = key && kept.bags.find((b) => b.key === key);
    if (!row || used.has(key)) return;
    used.add(key);
    prefs.bags.push(row);
    setPackEntry(prefs, slotAt, entry);
    prefs.place[key] = [...(kept.place[key] || [])];
    prefs.n[key] = [...(kept.n[key] || [])];
    // What this bag holds stays in it, with its counts: those stacks are not laid out again.
    prefs.place[key].forEach((cls, i) => {
      for (const stacks of [toolStacks, otherStacks]) {
        const same = (s) => s.cls === cls;
        let at = stacks.findIndex((s) => same(s) && s.count === prefs.n[key][i]);
        if (at < 0) at = stacks.findLastIndex(same);
        if (at >= 0) { stacks.splice(at, 1); break; }
      }
    });
  });
  const keyOf = list.map((cls) => {
    const key = nextBagKey(used);
    used.add(key);
    return { cls, key };
  });
  for (const { cls, key } of keyOf) {
    prefs.bags.push({ key, cls });
    setPackEntry(prefs, firstEmptyEntry(prefs.place.pack), `@${key}`);
    prefs.place[key] = [];
    prefs.n[key] = [];
  }
  const fill = (key, stacks) => {
    prefs.place[key] = stacks.map((s) => s.cls);
    prefs.n[key] = stacks.map((s) => s.count);
  };
  // Toolboxes first take the tool stacks (as packIntoBags always did), then the bags that take anything.
  for (const { cls, key } of keyOf) {
    if (BAG_DEFS[cls].holds !== 'tool') continue;
    fill(key, toolStacks.splice(0, BAG_DEFS[cls].capacity));
  }
  const rest = [...toolStacks, ...otherStacks];
  for (const { cls, key } of keyOf) {
    if (BAG_DEFS[cls].holds !== 'any') continue;
    fill(key, rest.splice(0, BAG_DEFS[cls].capacity));
  }
  return prefs;
}

/**
 * A bag leaves the pack whole, with everything in it (a drop): in the source a
 * bag is a container whose contents are its own (items/bag.js), takeable_drop
 * moves the bag itemstack and all it holds (items/include/takeable.js 157-213,
 * apiPutItemIntoPosition), and takeable_drop_conditions lets a bag go down with
 * things in it unless one of them is soulbound (104-135, 122-130).
 * key: the bag the player chose (prefs bag key). Returns { ok, cls, contents:
 * [{ cls, count }], prefs, name?, sort?, sortNamed? } (prefs: the arrangement once the bag and its
 * contents are out; the caller takes cls and each content's count from the
 * inventory; name and sort: the bag's own, which go with it), or { ok: false, reason }.
 */
export function takeBag(inv, prefs, key, opts = {}) {
  const layout = layoutPack(inv, prefs, opts);
  const box = layout.bags[String(key || '')];
  if (!box) return { ok: false, reason: 'missing' };
  const contents = box.slots.filter((s) => s.kind === 'stack').map((s) => ({ cls: s.cls, count: s.count }));
  const next = JSON.parse(JSON.stringify(layout.prefs));
  next.bags = next.bags.filter((b) => b.key !== box.key);
  // Its slot stays empty (#786): nothing slides along.
  const at = next.place.pack.indexOf(`@${box.key}`);
  if (at >= 0) vacate(next, 'pack', at);
  delete next.place[box.key];
  delete next.n[box.key];
  return { ok: true, cls: box.cls, contents, prefs: trimPack(next), ...(box.name ? { name: box.name } : {}), ...bagKeep(box.cls, box) };
}

/**
 * R76 (#1086): the arrangement once the bag `key` has left by its own name (an empty bag's drop the
 * server answered: drops-mp-feature apply), its slot left empty (#786), nothing else moved. The
 * caller has taken one of its class out of the inventory with it, so the rows and the count agree
 * and layoutPack has no bag to choose. Returns prefs (unchanged for a key it doesn't hold).
 */
export function bagGone(prefs, key) {
  const next = normalizePrefs(prefs);
  const k = String(key || '');
  if (!next.bags.some((b) => b.key === k)) return next;
  next.bags = next.bags.filter((b) => b.key !== k);
  const at = next.place.pack.indexOf(`@${k}`);
  if (at >= 0) vacate(next, 'pack', at);
  delete next.place[k];
  delete next.n[k];
  return trimPack(next);
}

/**
 * The arrangement with `key` last among its class's bags (player report 2026-11-01). Since R76
 * (#1086) a bag chosen to leave is named to layoutPack (opts.bagsLeave, bags-feature packBagLeaves),
 * so it goes whenever the count lands; the order of the rows only breaks ties within bagsKept's
 * tiers (last first). Returns prefs.
 */
export function bagLeavesLast(prefs, key) {
  const next = normalizePrefs(prefs);
  const row = next.bags.find((b) => b.key === String(key || ''));
  if (!row) return next;
  next.bags = [...next.bags.filter((b) => b !== row), row];
  return next;
}

/**
 * A bag sold to a vendor goes only empty (report #79, Austin 2026-11-11: "Refuse: empty it
 * first"; before, its contents stayed behind and the magic rock held what no longer fit).
 * Returns { empty, prefs } for a bag class (null for any other): `empty` is how many of the
 * class's bags hold nothing (a bag the magic rock holds holds nothing), or 0 when the bag the
 * player chose (`chosen`, a prefs key: the one dragged to the vendor or whose menu sold it)
 * holds something; `prefs` is the arrangement with the class's empty bags last, the chosen
 * one very last, so the ones that leave are empty (layoutPack's bagsKept takes empty bags first,
 * last-first; R76).
 */
export function saleBags(inv, prefs, cls, opts = {}, chosen = '') {
  if (!isBagClass(cls)) return null;
  const layout = layoutPack(inv, prefs, opts);
  // Only the bags' order changes (as bagLeavesLast); the arrangement is the saved one.
  const next = normalizePrefs(prefs);
  if (layout.prefs.bags.length > next.bags.length) next.bags = layout.prefs.bags.map((b) => ({ ...b }));
  const holds = (key) => (layout.bags[key]?.used || 0) > 0;
  const mine = next.bags.filter((b) => b.cls === cls);
  const pick = mine.find((b) => b.key === String(chosen || '')) || null;
  if (pick && holds(pick.key)) return { empty: 0, prefs: next };
  const empties = mine.filter((b) => b !== pick && !holds(b.key));
  next.bags = [...next.bags.filter((b) => b !== pick && !empties.includes(b)), ...empties, ...(pick ? [pick] : [])];
  // #544: the count is checked against the pack as it would be laid out with that many fewer
  // (layoutPack keeps a class's first saved bags): every bag that holds something stays. A count
  // that would take one away is cut until none would.
  const full = Object.values(layout.bags).filter((b) => b.used > 0).map((b) => b.key);
  const have = Math.max(0, Math.floor(Number(inv?.[cls]) || 0));
  const keepsFull = (k) => {
    if (k <= 0 || !full.length) return true;
    const after = layoutPack({ ...inv, [cls]: Math.max(0, have - k) }, next, opts);
    return full.every((key) => after.bags[key]);
  };
  let empty = Math.min(have, empties.length + (pick ? 1 : 0));
  while (empty > 0 && !keepsFull(empty)) empty -= 1;
  return { empty, prefs: next };
}

/**
 * A bag comes back into the pack with what it held (a pick up): in the source a
 * bag only ever sits in the pack's own row (bag_generic.js canContain 588-590;
 * PackDisplayManager.as:675), so it takes the first empty pack slot (items/bag.js
 * firstEmptySlot 37-50; #786); with none free it goes in the slot of the leftmost
 * stack it can hold, which goes in with it (arrivalSlot). contents: [{ cls, count }] as
 * takeBag gave them. inv is the inventory before the bag and its contents are
 * added. name: the bag's own (takeBag gave it), which it keeps; keep: its sort
 * ({ sort, sortNamed }, takeBag gave it too). Returns { ok, key,
 * prefs } (the caller adds the counts), or { ok: false, reason: 'full' } when it
 * can't fit without anything going to the magic rock. slot (I1670): the pack slot it was let go over,
 * taken when that one is empty.
 */
export function giveBag(inv, prefs, cls, contents = [], opts = {}, name = '', keep = {}, slot = null) {
  if (!isBagClass(cls)) return { ok: false, reason: 'not_bag' };
  const def = BAG_DEFS[cls];
  const capacity = Math.max(1, Math.floor(opts.capacity ?? PACK_CAPACITY));
  const layout = layoutPack(inv, prefs, opts);
  const next = JSON.parse(JSON.stringify(layout.prefs));
  const key = nextBagKey(new Set(next.bags.map((b) => b.key)));
  const list = (Array.isArray(contents) ? contents : [])
    .map((c) => ({ cls: String(c?.cls || ''), count: Math.max(0, Math.floor(Number(c?.count) || 0)) }))
    .filter((c) => c.cls && c.count > 0);
  const own = canRenameBag(cls) ? cleanBagName(name) : '';
  // Its sort comes back with it (bagKeep), and the sort's name when the sort gave it.
  next.bags.push({ key, cls, ...(own ? { name: own } : {}), ...bagKeep(cls, { ...keep, name: own }) });
  next.place[key] = list.map((c) => c.cls);
  next.n[key] = list.map((c) => c.count);
  if (layout.used < capacity) {
    const aim = Number.isInteger(slot) && slot >= 0 && slot < capacity && isEmptySlot(layout.pack.slots[slot]) ? slot : -1;
    setPackEntry(next, aim >= 0 ? aim : firstEmptyEntry(next.place.pack), `@${key}`);
  } else {
    const holds = list.length;
    const takes = (c) => holds < def.capacity && bagAccepts(def, c, opts) && !(def.onePerClass && list.some((x) => x.cls === c));
    const at = arrivalSlot(layout.pack.slots, capacity, takes);
    if (at == null || at < 0) return { ok: false, reason: 'full' };
    const swallowed = layout.pack.slots[at];
    setPackEntry(next, at, `@${key}`);
    next.place[key].push(swallowed.cls);
    next.n[key].push(swallowed.count);
  }
  const after = { ...inv };
  after[cls] = (Number(after[cls]) || 0) + 1;
  for (const c of list) after[c.cls] = (Number(after[c.cls]) || 0) + c.count;
  const check = layoutPack(after, next, opts);
  const box = check.bags[key];
  if (!box || overflowOf(check) > overflowOf(layout)) return { ok: false, reason: 'full' };
  return { ok: true, key, prefs: check.prefs };
}

/**
 * Things made inside one bag, as a bag's own createItem made them (#868: bag_greeter_badge.js top_up
 * 98-168 calls this.createItem, so the Greeter Badge's stacks are made in the badge): each class tops
 * up that bag's own stacks of it, then takes the bag's empty slots; whatever the bag cannot hold
 * arrives as anything else does. Nothing already held moves, in the pack or in any bag.
 * key: the bag's prefs key; list: [{ cls, count }]. Returns { ok, prefs, placed } where prefs is the
 * arrangement for the inventory with the list added (the caller adds it) and placed the units of
 * each class the bag took; or { ok: false, reason }.
 */
export function fillBag(inv, prefs, key, list = [], opts = {}) {
  const layout = layoutPack(inv, prefs, opts);
  const box = layout.bags[key];
  if (!box) return { ok: false, reason: 'missing', prefs: layout.prefs };
  const def = BAG_DEFS[box.cls];
  const next = JSON.parse(JSON.stringify(layout.prefs));
  const place = (next.place[key] ||= []);
  const nums = (next.n[key] ||= place.map(() => 0));
  while (nums.length < place.length) nums.push(0);
  const rows = (Array.isArray(list) ? list : [])
    .map((c) => ({ cls: cleanKey(c?.cls), count: Math.max(0, Math.floor(Number(c?.count) || 0)) }))
    .filter((c) => c.cls && c.count > 0);
  const placed = {};
  for (const { cls, count } of rows) {
    if (!bagAccepts(def, cls, opts)) continue;
    const max = stackMaxOf(cls, opts.catalog);
    let more = count;
    for (let i = 0; i < place.length && more > 0; i += 1) {
      if (place[i] !== cls) continue;
      const add = Math.min(more, Math.max(0, max - (nums[i] || 0)));
      nums[i] = (nums[i] || 0) + add;
      more -= add;
    }
    while (more > 0) {
      if (def.onePerClass && place.includes(cls)) break;
      let at = place.indexOf('');
      if (at < 0 || at >= box.capacity) {
        if (place.length >= box.capacity) break;
        at = place.length;
        place.push('');
        nums.push(0);
      }
      place[at] = cls;
      nums[at] = Math.min(max, more);
      more -= nums[at];
    }
    if (count - more > 0) placed[cls] = (placed[cls] || 0) + count - more;
  }
  const after = { ...inv };
  for (const { cls, count } of rows) after[cls] = (Number(after[cls]) || 0) + count;
  return { ok: true, prefs: layoutPack(after, next, opts).prefs, placed };
}

/**
 * I1670: where `count` of a class dragged in from outside (a floor, a cabinet) go when they are let go over one slot or
 * one bag, as Glitch put them (GSJS main.js doLocationMove 5148-5208 and doInventoryMove add to msg.to_path_tsid at
 * msg.to_slot only, bag.js addItemStack 241-258, and what did not fit stayed where it was). PURE: it writes the place and
 * the count into the arrangement, and the caller adds the units after, so they never top up another stack first.
 * to: { container: 'pack'|bagKey, index } or { bag: bagKey }. An empty slot takes a stack of its own; a stack of its own
 * class with room is topped up; a bag's picture tops up that bag's stacks, then takes its empty slots (fillBag).
 * Returns { ok: true, prefs, seated, bag } (seated: how many go there), { ok: false, reason, bag } when that bag refuses,
 * or { ok: false, any: true } for a place that settles nothing (the pack itself, a slot holding something else, a full
 * stack, a key for the Key Ring): it is then taken up by the pack's own rule, as before. inv: before the units are added.
 */
export function seatStack(inv, prefs, to, cls, count = 1, opts = {}) {
  const any = { ok: false, any: true, reason: '', bag: '' };
  const n = Math.floor(Number(count) || 0);
  const key = String(to?.bag || to?.container || 'pack');
  if (!cls || !(n > 0) || takesNoSlot(cls) || opts.ring?.takes?.(cls)) return any;
  const layout = layoutPack(inv, prefs, opts);
  const dest = key === 'pack' ? layout.pack : layout.bags[key];
  if (!dest) return any;
  const cap = key === 'pack' ? layout.capacity : dest.capacity;
  const want = to?.bag || to?.index == null ? -1 : Math.floor(Number(to.index));
  const at = want >= 0 && want < cap ? want : -1;
  const bag = key === 'pack' ? '' : dest.label;
  const onto = at >= 0 ? dest.slots[at] : null;
  if (isBagClass(cls)) {
    // PackDisplayManager.as:675: a bag only ever sits in the root row.
    if (key !== 'pack') return { ok: false, reason: PACK_COPY.bagInBag, bag };
    if (at < 0 || !isEmptySlot(onto)) return any;
    const res = giveBag(inv, prefs, cls, [], opts, '', {}, at);
    return res.ok ? { ok: true, prefs: res.prefs, seated: 1, bag } : any;
  }
  if (key === 'pack') {
    // An element goes in a pouch whatever pack slot it was let go over.
    if (at < 0 || !packAccepts(cls)) return any;
  } else if (!bagAccepts(BAG_DEFS[dest.cls], cls, opts)) return { ok: false, reason: PACK_COPY.wontHold(bag), bag };
  const max = stackMaxOf(cls, opts.catalog);
  let next = null;
  let seated = 0;
  if (at < 0) {
    const res = fillBag(inv, layout.prefs, key, [{ cls, count: n }], opts);
    seated = res.placed?.[cls] || 0;
    if (!seated) return { ok: false, reason: PACK_COPY.noRoom(bag), bag };
    next = seated === n ? res.prefs : fillBag(inv, layout.prefs, key, [{ cls, count: seated }], opts).prefs;
  } else {
    next = JSON.parse(JSON.stringify(layout.prefs));
    if (onto && !isEmptySlot(onto)) {
      if (onto.kind !== 'stack' || onto.cls !== cls || onto.count >= max) return any;
      seated = Math.min(n, max - onto.count);
      next.n[key][at] = onto.count + seated;
    } else {
      if (dest.onePerClass && dest.slots.some((x) => x.cls === cls)) return { ok: false, reason: PACK_COPY.wontHold(bag), bag };
      seated = Math.min(n, max);
      setEntry(next, key, at, cls, seated);
    }
  }
  const after = layoutPack({ ...inv, [cls]: (Number(inv?.[cls]) || 0) + seated }, next, opts);
  return overflowOf(after) > overflowOf(layout) ? any : { ok: true, prefs: after.prefs, seated, bag };
}

/**
 * #1885 (R76): one unit that was out of the pack for a moment (the Funpickle, a Cubimal racing or
 * battling) goes back where it left, as in Glitch (special_item_that_only_beta_testers_get.js 353-354
 * and 589: former_container.addItemStack(this, former_slot), else the first slot that takes it). PURE,
 * and only places: the caller adds the unit to the inventory. Fixed slots: its own slot when that is
 * still empty, else its bag's first empty one. Packed tightly, the rest closed up behind it, so it goes
 * in at its index and they shift back along (`shifted`). Null when the bag is gone, with the magic
 * rock, full or won't hold it: it is then laid out as anything new is (layoutPack).
 */
export function putBack(prefs, cls, home, opts = {}) {
  const next = normalizePrefs(prefs);
  const key = String(home?.container || '');
  const def = BAG_DEFS[next.bags.find((b) => b.key === key)?.cls];
  if (key !== 'pack' && (!def || !next.place.pack.includes(`@${key}`))) return null;
  if (key === 'pack' ? !packAccepts(cls) : !bagAccepts(def, cls, opts)) return null;
  const capacity = key === 'pack' ? Math.max(1, Math.floor(opts.capacity ?? PACK_CAPACITY)) : def.capacity;
  const list = (next.place[key] ||= []);
  const nums = (next.n[key] ||= list.map(() => 0));
  if (entriesUsed(list) >= capacity || (def?.onePerClass && list.includes(cls))) return null;
  const want = Math.max(0, Math.floor(Number(home.index) || 0));
  if (isTight(opts) && !list.includes('')) {
    const at = Math.min(want, list.length);
    list.splice(at, 0, cls);
    nums.splice(at, 0, 1);
    return { prefs: next, container: key, index: at, shifted: at < list.length - 1 };
  }
  const at = want < capacity && !list[want] ? want : firstEmptyEntry(list);
  setEntry(next, key, at, cls, 1);
  return { prefs: next, container: key, index: at, shifted: false };
}

/**
 * Rename one bag (verbs.rename, onInputBoxResponse 605-611): a non-empty answer,
 * cleaned, is its new name. An empty one clears the player's name (Austin
 * 2026-11-13, #263; the source kept the old name): the bag shows its sort's
 * name again when it has a sort (sortNamed, so another Sort renames it too),
 * else the class label. key: the bag's prefs key.
 * Returns { ok, prefs, name, changed } or { ok: false, reason }.
 */
export function renameBag(prefs, key, value) {
  const next = normalizePrefs(prefs);
  const row = next.bags.find((b) => b.key === String(key || ''));
  if (!row) return { ok: false, reason: 'missing', prefs: next };
  if (!canRenameBag(row.cls)) return { ok: false, reason: 'not_renamable', prefs: next };
  const before = `${row.name || ''}|${Boolean(row.sortNamed)}`;
  // verbs.rename 516: the name is the player's from now on, a sort's name included
  // (OK on the sort's name, as the box shows it, keeps it as the player's).
  const name = renamedTo(value);
  if (name) {
    row.name = name;
    delete row.sortNamed;
  } else {
    delete row.name;
    if (row.sort) row.sortNamed = true;
    else delete row.sortNamed;
  }
  const changed = `${row.name || ''}|${Boolean(row.sortNamed)}` !== before;
  return { ok: true, prefs: next, name, changed };
}

/**
 * Specialize one bag (verbs.sort_* handlers, bag.js doSpecialize 783-801), or
 * take its sort off with 'sort_all' (removeSpecialize 774-781). A bag with no
 * name of the player's takes the sort's name (and loses it with the sort); one
 * the player named keeps the name. key: the bag's prefs key.
 * Returns { ok, prefs, changed } or { ok: false, reason }.
 */
export function specializeBag(prefs, key, sortId) {
  const next = normalizePrefs(prefs);
  const row = next.bags.find((b) => b.key === String(key || ''));
  if (!row) return { ok: false, reason: 'missing', prefs: next };
  if (!canSpecializeBag(row.cls)) return { ok: false, reason: 'not_sortable', prefs: next };
  if (sortId === BAG_SORT_COPY.all.id) {
    const changed = Boolean(row.sort);
    delete row.sort;
    delete row.sortNamed;
    return { ok: true, prefs: next, changed };
  }
  const sort = bagSort(sortId);
  if (!sort) return { ok: false, reason: 'unknown_sort', prefs: next };
  if (row.sort === sort.id) return { ok: false, reason: sort.reason, prefs: next };
  row.sort = sort.id;
  if (!row.name) row.sortNamed = true;
  return { ok: true, prefs: next, changed: true };
}

/** What a bag box is for: its sort's categories, or the one kind a toolbox or spice rack takes (getCustomBagCategories). */
function boxIsFor(box, cls, opts) {
  if (!box) return false;
  if (!bagAccepts(BAG_DEFS[box.cls], cls, opts)) return false;
  if (box.sort) return sortTakes(box.sort, cls, opts);
  return box.holds !== 'any';
}

/** magic_sort conditions (bag_generic_gray.js 428-436): a sorted bag, or one with custom categories. */
export function canMagicSort(box) {
  return Boolean(box && (box.sort || box.holds !== 'any'));
}

/**
 * Magic Sort (verbs.magic_sort 438-445, apiInventoryMagicSort), offered on a sorted bag (#976):
 * as the card says, it "swaps items around across all your bags so that the distribution of
 * items most closely matches your bags' specializations" (inc_data_imagination.js 5706), so one
 * click sorts every sorted bag, the one clicked first, then the others in pack order (Glitch's
 * Java body is lost; the card's words are the rule).
 * - Pull: the stacks a bag is for come into it from the pack and the other bags (not out of a bag
 *   that is itself for them, nor a limited one), topping up its own stacks of the class first;
 *   when it is full, one it is not for swaps places with the one coming in.
 * - Push: what a bag is not for goes where addItemStack would put it with Internal Sortitude
 *   (bag.js 129-146): a bag sorted for it, then the pack, then a bag not sorted, topping up a
 *   partial stack of its class where it lands before it takes a free slot. A stack with nowhere
 *   to go stays. Counts never change, and nothing goes to the magic rock.
 * Returns { ok, prefs, moved, trace } or { ok: false, reason }.
 */
export function magicSort(inv, prefs, key, opts = {}) {
  const layout = layoutPack(inv, prefs, opts);
  const box = layout.bags[String(key || '')];
  if (!box) return { ok: false, reason: 'missing', prefs: layout.prefs };
  if (!canMagicSort(box)) return { ok: false, reason: BAG_SORT_COPY.magic.unsorted, prefs: layout.prefs };
  const next = JSON.parse(JSON.stringify(layout.prefs));
  const boxes = Object.values(layout.bags);
  const placeOf = (k) => (next.place[k] ||= []);
  const nOf = (k) => (next.n[k] ||= placeOf(k).map(() => 0));
  const capOf = (k) => (k === 'pack' ? layout.pack.capacity : layout.bags[k]?.capacity || 0);
  const accepts = (k, cls) => {
    if (k === 'pack') return packAccepts(cls);
    const b = layout.bags[k];
    const def = b && BAG_DEFS[b.cls];
    if (!def || !bagAccepts(def, cls, opts)) return false;
    if (def.onePerClass && placeOf(k).includes(cls)) return false;
    return true;
  };
  // Where each stack started ("key#index"), moved with it: a tool's wear rides with its unit (unitOrder).
  const ids = Object.fromEntries(Object.entries(next.place).map(([k, list]) => [k, list.map((_, i) => `${k}#${i}`)]));
  const idsOf = (k) => (ids[k] ||= []);
  let moved = 0;
  // A stack that leaves a container leaves its slot empty (#786), and its trace with it.
  const takeOut = (k, at) => {
    vacate(next, k, at);
    return idsOf(k).splice(at, 1, null)[0];
  };
  // Into a container's first empty slot (items/bag.js firstEmptySlot 37-50), its trace with it.
  const putIn = (k, cls, n, id) => {
    const idx = firstEmptyEntry(placeOf(k));
    setEntry(next, k, idx, cls, n);
    const trace = idsOf(k);
    while (trace.length < idx) trace.push(null);
    trace[idx] = id;
  };
  // Top up a container's stacks of the class (bag.js:191-206); returns what is left of `count`.
  const topUp = (k, cls, count) => {
    const max = stackMaxOf(cls, opts.catalog);
    placeOf(k).forEach((c, i) => {
      if (count <= 0 || c !== cls) return;
      const add = Math.min(count, Math.max(0, max - (nOf(k)[i] || 0)));
      nOf(k)[i] += add;
      count -= add;
    });
    return count;
  };
  // Move stack `at` of container `from` into `to` (top up, then a free slot): true when all of it went.
  const moveStack = (from, at, to) => {
    const cls = placeOf(from)[at];
    let count = topUp(to, cls, nOf(from)[at] || 0);
    if (count > 0 && entriesUsed(placeOf(to)) < capOf(to) && accepts(to, cls)) {
      const id = takeOut(from, at);
      putIn(to, cls, count, id);
      return true;
    }
    if (count <= 0) {
      takeOut(from, at);
      return true;
    }
    nOf(from)[at] = count;
    return false;
  };
  // I728: an Ingredients bag comes last, so a Spice Rack still gets the spices.
  const late = (b) => (b.sort === 'sort_ingredients' ? 1 : 0);
  const sortedBags = [box, ...boxes.filter((b) => b.key !== box.key && canMagicSort(b))].sort((a, b) => late(a) - late(b));

  const pull = (bag) => {
    const here = () => placeOf(bag.key);
    // Sources in slot order: the pack's stacks, then each other bag's where it sits.
    const sources = [];
    placeOf('pack').forEach((e) => {
      if (!e) return;
      if (e.startsWith('@')) {
        const other = layout.bags[e.slice(1)];
        if (!other || other.key === bag.key || other.limited) return;
        placeOf(other.key).forEach((c) => { if (c && !boxIsFor(other, c, opts)) sources.push({ k: other.key, cls: c }); });
      } else sources.push({ k: 'pack', cls: e });
    });
    for (const src of sources) {
      if (!boxIsFor(bag, src.cls, opts)) continue;
      const at = placeOf(src.k).indexOf(src.cls);
      if (at < 0) continue;
      if (moveStack(src.k, at, bag.key)) {
        moved += 1;
        continue;
      }
      if (bag.onePerClass && here().includes(src.cls)) continue;
      // Full: swap out the first stack it is not for, when the source's place can hold it.
      const out = here().findIndex((c) => c && !boxIsFor(bag, c, opts) && (src.k === 'pack' ? packAccepts(c) : bagAccepts(BAG_DEFS[layout.bags[src.k].cls], c, opts)));
      if (out < 0) continue;
      const [outCls] = here().splice(out, 1, src.cls);
      const [outN] = nOf(bag.key).splice(out, 1, nOf(src.k)[at]);
      const [outId] = idsOf(bag.key).splice(out, 1, idsOf(src.k)[at]);
      placeOf(src.k).splice(at, 1, outCls);
      nOf(src.k).splice(at, 1, outN);
      idsOf(src.k).splice(at, 1, outId);
      moved += 1;
    }
  };

  const push = (bag) => {
    // bag.js 129-146: bags sorted for the stack, then (the pack and) bags not sorted.
    const homes = (cls) => [
      ...boxes.filter((b) => b.key !== bag.key && !b.limited && boxIsFor(b, cls, opts)).map((b) => b.key),
      'pack',
      ...boxes.filter((b) => b.key !== bag.key && !b.limited && !canMagicSort(b)).map((b) => b.key),
    ];
    for (let i = placeOf(bag.key).length - 1; i >= 0; i -= 1) {
      const cls = placeOf(bag.key)[i];
      if (!cls || boxIsFor(bag, cls, opts)) continue;
      for (const to of homes(cls)) {
        if (to !== 'pack' && !bagAccepts(BAG_DEFS[layout.bags[to].cls], cls, opts)) continue;
        if (to === 'pack' && !packAccepts(cls)) continue;
        if (moveStack(bag.key, i, to)) {
          moved += 1;
          break;
        }
      }
    }
  };

  for (const bag of sortedBags) pull(bag);
  for (const bag of sortedBags) push(bag);
  const after = layoutPack(inv, next, opts);
  if (overflowOf(after) > overflowOf(layout)) return { ok: true, prefs: layout.prefs, moved: 0, trace: null };
  // Packed tightly the layout closed up the slots stacks left: each trace closes up the same.
  if (isTight(opts)) for (const k of Object.keys(ids)) ids[k] = ids[k].filter((_, i) => next.place[k]?.[i]);
  return { ok: true, prefs: after.prefs, moved, trace: ids };
}

/**
 * The units of a class after a magicSort, in unitPlaces order, as their ranks
 * before it: order[newRank] = oldRank (null when it can't be told). trace: what
 * magicSort returned (each final place's "key#index" before the sort).
 */
export function unitOrder(before, after, trace, cls) {
  if (!trace) return null;
  const was = new Map();
  unitPlaces(before, cls).forEach((p, r) => { if (!was.has(`${p.container}#${p.index}`)) was.set(`${p.container}#${p.index}`, r); });
  const out = [];
  for (const p of unitPlaces(after, cls)) {
    const id = trace[p.container]?.[p.index];
    const r = id ? was.get(id) : undefined;
    if (r === undefined) return null;
    out.push(r);
  }
  return out;
}

/**
 * Stack Up (verbs.stack_up 466-471, apiInventoryStackUp): for each class, its
 * partial stacks across the pack and its bags fill the first ones in slot order
 * (a bag's slots where the bag sits), and the stacks left empty free their slots.
 * Nothing changes container. Returns { ok, prefs, merged } (merged: stacks freed).
 */
export function stackUp(inv, prefs, opts = {}) {
  const layout = layoutPack(inv, prefs, opts);
  const next = JSON.parse(JSON.stringify(layout.prefs));
  const refs = new Map(); // cls -> [{ key, index }] in slot order
  const add = (key, cls, index) => {
    if (!refs.has(cls)) refs.set(cls, []);
    refs.get(cls).push({ key, index });
  };
  next.place.pack.forEach((e, i) => {
    if (e.startsWith('@')) (next.place[e.slice(1)] || []).forEach((cls, j) => { if (cls) add(e.slice(1), cls, j); });
    else if (e) add('pack', e, i);
  });
  const drop = new Map(); // key -> Set of indexes
  let merged = 0;
  for (const [cls, list] of refs) {
    if (list.length < 2) continue;
    const max = stackMaxOf(cls, opts.catalog);
    // A stack the pack still holds from a save empties into the pouches first, never the reverse.
    if (!packAccepts(cls)) list.sort((a, b) => Number(a.key === 'pack') - Number(b.key === 'pack'));
    let total = list.reduce((a, r) => a + (next.n[r.key][r.index] || 0), 0);
    for (const r of list) {
      const take = Math.min(max, total);
      total -= take;
      if (take > 0) next.n[r.key][r.index] = take;
      else {
        if (!drop.has(r.key)) drop.set(r.key, new Set());
        drop.get(r.key).add(r.index);
        merged += 1;
      }
    }
  }
  for (const [key, idx] of drop) {
    // An emptied stack leaves its slot empty (#786), in the pack and in a bag.
    for (const i of idx) vacate(next, key, i);
  }
  const after = layoutPack(inv, next, opts);
  return { ok: true, prefs: after.prefs, merged };
}
