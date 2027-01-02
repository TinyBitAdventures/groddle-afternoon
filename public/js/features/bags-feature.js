/**
 * Bags (G152): the pack's 16 slots, the bags in them and the magic rock.
 *
 * Rules: js/pack-slots.js (source citations there). This feature keeps the
 * saved arrangement, answers game.js's pack questions and says what the
 * source said:
 *  - query('packLayout', engine): the layout game.js draws (pack slots, each
 *    bag's slots, what the magic rock holds), after taking in any change to
 *    the pack. Something that no longer fits is held by the magic rock with
 *    the source's prompt (inc_rewards.js:80-84); it comes back by itself when
 *    room frees, with rewards_return's line (inc_rewards.js:140-155).
 *  - query('packRoom', classTsid, count, engine): how many fit (pick up and
 *    vendor buy refuse with the source's words when none do).
 *  - query('packMove', from, to, engine): a drag between the pack and a bag.
 *  - query('packToggleBag', key, engine) / query('packOpenBag'): one open
 *    bag at a time (PackDisplayManager.as:1101-1103), remembered in the save
 *    as the client remembered it (OPEN_CONTAINER_TSID, :137-139).
 *  - decorateVerbs: pick up is disabled "Your inventory is full!" when the
 *    stack can't fit (takeable.js:48).
 *  - packVerbs: Put in <bag> / Take out of <bag> on a stack's popover, the
 *    same move without a drag (touch and keyboard).
 *  - query('packFocus', place, engine): the stack an open menu is about (its
 *    slot's container and index), so the menu, its counts and its verbs stay on
 *    that stack however many stacks of the item there are; query('packTakeFrom',
 *    cls, n, engine, { place, wait }): a verb on it (drop, give, eat) takes from that
 *    stack, now or when the server answers (main.js doVerb 2926-3250 acts on the
 *    itemstack the client named, its count capped at that stack's; player report
 *    2026-11-01: the menu jumped to the first stack and a drop took from it).
 *  - query('packVerbOn', place, engine): a verb was run on this stack (any row of its menu, a
 *    Shift-click): the next fall of its class comes off it first, whenever that fall lands
 *    (the Gameshow Ticket leaves when its wheel pays, minutes later; Austin 2026-12-13).
 *
 * First load of a save from before bags: a solo game is packed into bags (a
 * Red Toolbox when tools spill, then Bigger Bags) so everything it held still
 * fits and the pack keeps its free slots; the solo demo kit arrives the same
 * way. A multiplayer save never gets bags it didn't buy (the ledger would see
 * new value): what doesn't fit is held by the magic rock.
 *
 * Starter bags (Austin 2026-10-27): a multiplayer character made before bags
 * asks the site once (POST groddle/v1/ledger/starter-bags, site
 * src/LedgerStarter.php), which decides from its own records: the solo
 * migration's kit for what the ledger says the pack holds, topped up to at
 * least 2 Bigger Bags as a welcome gift (Austin 2026-10-27: a floor for
 * everyone; pack-slots.js starterKit mirrors it), or nothing for a character
 * newer than bags (they buy theirs in the tutorial). A grant is a settled ledger trade with the fixed id
 * starter-bags-<user>: the page applies it once through the trade slice's
 * applied list (ledgerReceipt), or the site's load already did
 * (Ledger::catchUp); either way the held stacks are then laid into the new
 * bags as the solo migration lays them (arrangeIntoBags) and one notice says
 * what was given and why. The slice remembers the answer (starter), so a
 * character asks only until the site has decided.
 *
 * Departures (see js/pack-slots.js): every overflow is held by the magic rock
 * (the source put things made from a source on the ground); rock-held stacks
 * are out of the pack but recipes and quests still count them; a bag that leaves the pack some other way (given,
 * traded) leaves its contents behind (a vendor buys only an empty bag: packSaleBags, report #79), but a dropped bag takes them with it and
 * brings them back when it is picked up, as the source's did (packTakeBag,
 * packGiveBag; player report 2026-11-01); a
 * bag that arrives (bought, a reward, a gift, mail, picked up, made) takes the
 * first empty pack slot, as a new stack does (report #786: the pack's slots
 * and every bag's are fixed, as Glitch's, bag.js firstEmptySlot 37-50; a bag
 * or stack that leaves leaves its slot empty and nothing slides along; until
 * then a new bag went beside the bags at the front, Austin 2026-10-31). A stack
 * dropped on a slot holding another item swaps places with it (pack-slots.js
 * moveStack, the remake's own: Austin 2026-11-28, pack-slot-swap). In a full pack it
 * takes the leftmost stack it can hold into itself, in that stack's slot, so a
 * full pack still takes one (the remake's own: the source refused a full pack,
 * inc_stores.js:170-173). Bags held and what they hold never move.
 *
 * Bag packing (js/bag-packing.js, Austin 2026-11-29): all of the above is the Settings choice Fixed slots;
 * the default is Pack tightly (opts().packing), where the gaps go to the end and a drop onto a slot holding
 * something else shifts the rest along. The choice is kept in this slice (`packing: 'fixed'`, nothing for
 * the default); a change lays the pack out again at once and saves.
 *
 * Rename (items/bag_bigger.js verbs.rename 475-520, onInputBoxResponse 605-611;
 * js/bag-names.js): every bag's menu has Rename (sort_on 67), which asks "Name
 * Me!" / "My new name:" for that one bag (the menu's bag, packBagMenu). The
 * name is kept on the bag's row in the arrangement (pack-slots.js renameBag),
 * so it saves with the player (online too: the save route keeps the slice as
 * it is, and the ledger counts classes only), goes with the bag when it is
 * dropped and comes back when it is picked up (a named bag stays the player's
 * own on the ground, even empty: the shared ground carries no names). A bag the
 * player put down can be renamed where it lies (decorateVerbs adds Rename to its
 * ground menu; renameDroppedBag). A bag given, traded, mailed or sold goes as a
 * class and a count (trade goods { c, n, r }), so it arrives with its class name.
 *
 * Sorting (the pack cards; pack-slots.js BAG_SORTS, specializeBag, magicSort,
 * stackUp): a bag's menu lists, in sort_on order before Rename, one Sort row
 * with Internal Sortitude (Generic and Bigger Bags) whose second level holds
 * All and the fifteen sorts, Magic sort with Magic Sort (a sorted bag, or a
 * toolbox, spice rack, kit, pouch or case), and Stack up with Stack Up (every
 * bag). Each is the menu's
 * bag (packBagMenu); the activity lines are the source's. With Internal
 * Sortitude what arrives goes into the bags sorted for it first (opts().sortitude).
 *
 * QA: `?autostart=1&fresh=1&resetgame=1&questoffer=off&bagdemo=1` empties the
 * pack to a Generic Bag and 15 stacks (16/16, the bag empty) and drops 5 Plums
 * beside you; `bagdemo=full` fills the bag's 10 slots too, so the Plums can't
 * be picked up; `&bagname=Lunchbox` names the demo's bag. `bagdemo=hero` is the home page's pack (tools/landing/shots.mjs): no
 * bags or toolbox, a few things gathered loose (HERO_PACK) and the tools on their row
 * (HERO_TOOLS), with nothing dropped.
 * Canvas data packSlots (used/16), packBags, packBagOpen, packBagNames (key:cls:name
 * for each named bag), packRock, packLast, bagDemo;
 * window.groddlePack.{layout,counts,room,move,toggle,rename}, and in solo
 * grant(class, n) to gain something the way a reward does.
 */

import { itemCount, itemName } from '../item-names.js?v=02574403';
import { ITEM_CATALOG, addItem, isToolItem, itemCatalogClasses, itemIcon, removeItem } from '../inventory.js?v=f2b875a0';
import { KEY_RING_TEXT, keyRingPack } from '../key-ring.js?v=9c97994b';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import {
  BAG_DEFS,
  PACK_CAPACITY,
  PACK_COPY,
  PACK_LABEL,
  bagAccepts,
  isBagClass,
  layoutPack,
  arrangeIntoBags,
  bagGone,
  BAG_SORTS,
  BAG_SORT_COPY,
  bagKeep,
  bagSort,
  bagSortIcon,
  canMagicSort,
  canSpecializeBag,
  fillBag,
  giveBag,
  seatStack,
  magicSort,
  sortName,
  sortWords,
  specializeBag,
  stackMaxOf,
  stackUp,
  isBagClass as isBag,
  isEmptySlot,
  moveStack,
  normalizePrefs,
  packFullMessage,
  putBack,
  packIntoBags,
  ROCK_PLACE,
  renameBag,
  roomFor,
  saleBags,
  slotsFilled,
  takeBag,
  takesNoSlot,
  unitOrder,
  unitPlaces,
  vendorRockAllowance,
  ringCanTakeOut,
  ringPutOn,
  ringTakeOut,
} from '../pack-slots.js?v=0b3145e8';
import { TOOL_CONDITION_CATALOG, moveToolCopy, pickToolCopies, placeToolCopies } from '../tools.js?v=ea13537f';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { BAG_NAME_MAX, BAG_RENAME_COPY, BAG_RENAME_HINT, bagLabel, canRenameBag, cleanBagName, renamedTo } from '../bag-names.js?v=7b298e6d';
import { openNamePrompt } from '../ui/name-prompt.js?v=49f41661';
import { BAG_PACKING_FIXED, bagPacking, parseBagPacking } from '../bag-packing.js?v=96fcfb56';
import { KEPT_TEXT, isKept, isKeptBag, keptFree, keptFreeCopies, keptReason, normalizeKept, pruneKept, setKeeper } from '../kept-items.js?v=bbd9c621';
import { ownGroundRows } from '../ground-stacks.js?v=22792362';
import { BAG_NOT_FOUND, noteBagAction } from '../bag-trail.js?v=fe9c0e14';
import { BAG_LOOK_TEXT, bagLookView } from '../bag-look.js?v=933fec04';
import { openListDialog } from '../ui/storage-windows.js?v=869a5b7c';
import { ARRIVAL_NAME_MS, bagArrivals, noteArrivalLine } from '../pack-arrivals.js?v=1b996635';
import { filterText } from '../word-filter.js?v=bbb92ee0';
import { sanitizeObjectName, strippedNameNotice } from '../object-names.js?v=7bf96d88';

export const BAGS_FEATURE_ID = 'bags';
/** #870: the ground verb's id, and its place on the menu (before rename's sort_on 67). */
export const BAG_LOOK_VERB = 'bags_look';
const BAG_LOOK_SORT = 66;
export const BAG_DEMO_KIT = Object.freeze([
  'apple', 'cherry', 'grain', 'meat', 'orange', 'lemon', 'spinach', 'plain_bubble',
  'general_vapour', 'all_spice', 'seed_spinach', 'seed_onion', 'seed_carrot', 'fuel_cell', 'pinch_of_salt',
]);
/** bagdemo=hero: what a player out on Hechey Track might be carrying (class, count). */
export const HERO_PACK = Object.freeze([
  ['cherry', 12], ['apple', 3], ['plain_bubble', 8], ['grain', 6], ['meat', 2], ['all_spice', 4],
  ['egg_plain', 3], ['bean_plain', 5], ['general_vapour', 4], ['pinch_of_salt', 5],
]);
/** bagdemo=hero's tool row. */
export const HERO_TOOLS = Object.freeze(['pick', 'hoe', 'watering_can', 'hatchet', 'shovel', 'knife_and_board']);
/** bagdemo=full also fills the bag, so nothing fits anywhere (isBagFull, bag.js:443-462). */
export const BAG_DEMO_FILL = Object.freeze([
  'flour', 'bun', 'sammich', 'egg_plain', 'bean_plain', 'milk_butterfly', 'seed_tomato', 'seed_corn', 'seed_potato', 'herb_seed_purple_flower',
]);
export const BAG_DEMO_DROP = Object.freeze({ classTsid: 'plum', count: 5, dx: 70 });

const fresh = () => ({ v: 1, prefs: normalizePrefs(null), rock: {}, open: '', migrated: false, starter: '', kept: normalizeKept(null) });
let slice = fresh();
let lastLayout = null;
/** The stack the open menu is about ({ cls, container, index }: its place in the arrangement), or null. */
let focus = null;
/**
 * Takes a verb on one stack asked for that have not come out of the inventory yet
 * ({ cls, container, index, n, until }): the next fewer of that class comes off that
 * stack first (pack-slots.js layoutPack takeFirst). Online the take lands when the
 * server answers, so each waits a while.
 */
let takes = [];
const TAKE_WAIT_MS = 60000;
/** A take done here and now (eat, a solo drop) lands at once; one that didn't soon lapses. */
const TAKE_SOON_MS = 1500;
/**
 * A verb's stack (packVerbOn) waits for its class's next fall however late it lands: a Gameshow
 * Ticket leaves when its wheel pays or goes unspun (5 minutes, js/spinning-wheel.js), a timed verb
 * when it finishes, online when the server answers. Past this it lapses.
 */
const VERB_TAKE_MS = 10 * 60000;
/**
 * R76 (#1086): bags chosen to leave whose count has not come down yet ({ key, cls, until, drop }): a
 * drop waiting for the server's answer, a sale, gift, letter or store. When the class's count falls,
 * these go first (pack-slots.js layoutPack bagsLeave, bagsKept), whenever the count lands. A drop's
 * bag (`drop`) is held in the pack's view while its answer waits (packTakes, layoutHeld) and can't be
 * dropped again (packBagLeaving). One ends when its bag leaves, when the drop is refused or given up
 * (packBagStays) or after BAG_LEAVE_MS.
 */
let leaving = [];
const BAG_LEAVE_MS = 5 * 60000;
const leavingNow = () => {
  const now = Date.now();
  leaving = leaving.filter((m) => m.until > now);
  return leaving;
};
/**
 * #1885 (R76): where things out of the pack for a moment left it ({ id, by, cls, container, slot }), as
 * Glitch kept former_container and former_slot on the itemstack: the Funpickle while it hops about, a
 * Cubimal racing or battling. `by` is the feature that has it. packGoesOut keeps one, packComesBack
 * ends it. Saved with the pack, so a reload with the thing still out knows its slot (`old`: from the
 * save, until when it waits to be asked for). `slot` counts the slots of the others still out of the
 * same bag, so several out at once come back in their order when packed tightly, whichever is first.
 */
let homes = [];
let homeIds = 0;
const HOME_KEPT_MS = 5 * 60000;
/** What came back since the pack was last looked at, in the order it was added ({ cls, home }; home null when none is known). */
let back = [];
/**
 * I1670: things let go over one slot or bag from a floor or a cabinet ({ cls, n, to, until }): the units come later
 * (at once on your own floor, with the server's answer online), and take that place when they do (aimedPrefs).
 */
let aims = [];
let demoDone = false;
/** The bag whose menu is open (game.js renderPackPopover: packBagMenu), its prefs key, or ''. */
let menuBag = '';
/** The engine init saw: opts() reads the player's cards from it (Internal Sortitude routes arrivals). */
let engineRef = null;
/**
 * #1026: what came into the pack lately and went into a closed bag (js/pack-arrivals.js bagArrivals),
 * with when ({ cls, n, bags, at, line }): the line that tells of it names the bag (packArrivalNote),
 * `line` the words that did, so a later line about the same item is left alone.
 */
let arrivals = [];
/** reconcile is running (a line it says asks packArrivalNote, which must not reconcile again). */
let reconciling = false;

/** The three pack cards (inc_data_imagination.js 5674-5746). */
const SORT_CARDS = Object.freeze({ sortitude: 'pack_internal_sortitude', magic: 'pack_magic_sort', stackUp: 'pack_stack_up_bags' });

function hasCard(engine, id) {
  const owned = engine?.pc?.imaginationUpgrades;
  return Array.isArray(owned) && owned.includes(id);
}
/** The site's answers that settle the starter question: granted, none, or refused (new, nosave). */
const STARTER_DONE = new Set(['granted', 'none', 'new', 'nosave']);
const STARTER_TRADE = /^starter-bags-[1-9][0-9]{0,18}$/;
/** One ask per page load (a failed one is asked again on the next load). */
let starterAsked = false;

function opts() {
  // #1045: no labels copy (layoutPack reads a label from the catalog itself, the same words) and the
  // catalog's order is one kept list: the pack lays itself out on every HUD beat.
  return { capacity: PACK_CAPACITY, catalog: ITEM_CATALOG, isTool: isToolItem, lastFirst: hasCopies, order: itemCatalogClasses(), sortitude: hasCard(engineRef, SORT_CARDS.sortitude), packing: bagPacking.get(), ring: keyRingPack(engineRef), bagsLeave: leavingNow().filter((m) => !m.drop).map((m) => m.key), bagsWait: leaving.filter((m) => m.drop).map((m) => m.key), keptBags: Object.keys(slice.kept.bags) };
}

/**
 * Bag packing (js/bag-packing.js, Austin 2026-11-29, ours): the player's choice in Settings. A change
 * lays the pack out again at once (packed tightly, the gaps go to the end), saves, and redraws; a
 * choice the save brings back (restore: load) changes nothing more.
 */
bagPacking.onChange((mode, why) => {
  const engine = engineRef;
  if (why !== 'set' || !engine?.inv) return;
  publish(engine, reconcile(engine));
  engine.setData?.('packPacking', mode);
  engine.save?.();
  engine.updateHud?.();
});

/** Keep this (js/kept-items.js): the row on every item's and bag's menu, a switch that leaves the menu open. */
export const KEEP_VERB = 'bags_keep';
const keepVerb = (on, bag, all = '') => ({ id: KEEP_VERB, label: bag ? KEPT_TEXT.bag : all ? KEPT_TEXT.keepAll(all) : KEPT_TEXT.keep, enabled: true, reason: '', on, sortGroup: 'keep', tooltip: bag ? (on ? KEPT_TEXT.tipBagOn : KEPT_TEXT.tipBagOff) : on ? KEPT_TEXT.tipOn : KEPT_TEXT.tipOff });
const anyKept = () => slice.kept.cls.length > 0 || Object.keys(slice.kept.bags).length > 0;
let peekCache = null;

function invMatches(inv, snap) {
  let count = 0;
  for (const k in inv) {
    if (!Object.hasOwn(inv, k)) continue;
    const v = Math.floor(Number(inv[k]) || 0);
    if (v <= 0) continue;
    count += 1;
    if (snap.get(k) !== v) return false;
  }
  return count === snap.size;
}

function optsKey(o) {
  return `${o.sortitude ? 1 : 0}|${o.packing}|${o.ring ? (o.ring.auto === false ? '0' : '1') : '-'}|${o.bagsLeave.join(',')}|${o.bagsWait.join(',')}|${o.keptBags.join(',')}|${o.order.length}`;
}

/** Read-only pack layout memoized across unchanged inv/prefs/opts within the same pass (#2223). */
function peekLayout(engine, o = opts()) {
  const inv = engine?.inv || {};
  const key = optsKey(o);
  if (peekCache && peekCache.prefs === slice.prefs && peekCache.key === key && invMatches(inv, peekCache.inv)) {
    return peekCache.layout;
  }
  const layout = layoutPack(inv, slice.prefs, o);
  const snap = new Map();
  for (const k in inv) {
    if (!Object.hasOwn(inv, k)) continue;
    const v = Math.floor(Number(inv[k]) || 0);
    if (v > 0) snap.set(k, v);
  }
  peekCache = { prefs: slice.prefs, key, inv: snap, layout };
  return layout;
}

setKeeper({
  why: (cls, what) => (anyKept() && engineRef?.inv ? keptReason(slice.kept, peekLayout(engineRef), engineRef.inv, cls, { ...what, hasCopies }) : ''),
  free: (cls, what) => (anyKept() && engineRef?.inv ? keptFree(slice.kept, peekLayout(engineRef), engineRef.inv, cls, { ...what, hasCopies }) : Infinity),
  copies: (cls) => {
    if (!engineRef?.inv) return null;
    const c = String(cls || '');
    if (!anyKept()) {
      const n = Math.max(0, Math.floor(Number(engineRef.inv[c]) || 0));
      return Array.from({ length: n }, (_, i) => i);
    }
    return keptFreeCopies(slice.kept, peekLayout(engineRef), engineRef.inv, c);
  },
  gives: (inv, copies = {}) => {
    if (!anyKept()) return inv;
    const layout = inv === engineRef?.inv ? peekLayout(engineRef) : layoutPack(inv, slice.prefs, opts());
    return Object.fromEntries(Object.keys(inv).map((cls) => {
      const c = copies[cls];
      const opt = Array.isArray(c) ? { copies: c, hasCopies } : { copy: c ?? null, hasCopies };
      return [cls, keptFree(slice.kept, layout, inv, cls, opt)];
    }));
  },
});

function nameOf(cls, n) {
  const single = itemName(cls);
  return n === 1 ? `${/^[aeiou]/i.test(single) ? 'an' : 'a'} ${single}` : itemCount(cls, n);
}

/** common.js pluralize: the count even for one ("1 Grain"), as rewards_return words it (#923). */
function countOf(cls, n) {
  return `${n} ${itemName(cls, n)}`;
}

function listText(parts) {
  if (parts.length > 4) parts = [...parts.slice(0, 3), `${parts.length - 3} more things`];
  if (parts.length <= 1) return parts[0] || '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function cleanRock(value) {
  const out = {};
  if (!value || typeof value !== 'object') return out;
  for (const [cls, n] of Object.entries(value)) {
    const k = Math.floor(Number(n));
    if (/^[a-z0-9_]{1,64}$/.test(cls) && k > 0) out[cls] = k;
  }
  return out;
}

/** The slots of what was out of the pack when the game was saved (homes), cleaned. */
function cleanHomes(value) {
  const old = Date.now() + HOME_KEPT_MS;
  return (Array.isArray(value) ? value : []).slice(0, 64).flatMap((h) => {
    const slot = Math.floor(Number(h?.slot));
    if (![h?.by, h?.cls, h?.container].every((s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(s)) || !(slot >= 0 && slot < 128)) return [];
    homeIds += 1;
    return [{ id: homeIds, by: h.by, cls: h.cls, container: h.container, slot, old }];
  });
}

/**
 * Compare what the rock held with what it holds now: new holdings and what came back into slots.
 * Units that leave the pack leave from its slots (the rock is a bag nobody reaches: a vendor sells
 * only slotted units, js/vendor.js), so what the rock gives back is what fills slots beyond those
 * left after the loss: selling a whole stack while the rock held more of it gives those back (#317).
 */
export function rockChanges(before, after, slottedBefore = {}, slottedAfter = {}) {
  const holding = [];
  const given = [];
  for (const [cls, n] of Object.entries(after)) {
    const more = n - (before[cls] || 0);
    if (more > 0) holding.push({ cls, n: more });
  }
  for (const [cls, n] of Object.entries(before)) {
    const rockAfter = after[cls] || 0;
    const less = n - rockAfter;
    const lost = Math.max(0, (slottedBefore[cls] || 0) + n - (slottedAfter[cls] || 0) - rockAfter);
    const kept = Math.max(0, (slottedBefore[cls] || 0) - lost);
    const back = Math.min(less, (slottedAfter[cls] || 0) - kept);
    if (back > 0) given.push({ cls, n: back });
  }
  return { holding, given };
}

function publish(engine, layout) {
  if (!engine?.setData || !layout) return;
  engine.setData('packSlots', `${layout.used}/${layout.capacity}`);
  engine.setData('packBags', Object.values(layout.bags).map((b) => `${b.cls}:${b.used}/${b.capacity}`).join(','));
  engine.setData('packBagOpen', slice.open && layout.bags[slice.open] ? `${slice.open}:${layout.bags[slice.open].cls}` : '');
  engine.setData('packRock', Object.entries(layout.rock).map(([c, n]) => `${c}:${n}`).join(','));
  engine.setData('packBagNames', Object.values(layout.bags).filter((b) => b.name).map((b) => `${b.key}:${b.cls}:${b.name}`).join(','));
}

function say(engine, text, ms = 5000) {
  if (!text) return;
  engine?.setData?.('packLast', text);
  engine?.pushActivity?.(text);
  engine?.toast?.(text, ms);
}

/** #886: how long the magic rock's line stays up (a give's own line comes just before it). */
export const ROCK_NOTICE_MS = 8000;
/** What went to the magic rock since its last line, per class, waiting to be said once. */
const rockWent = new Map();
let rockWentQueued = false;

/**
 * #886 (root R15, Austin 2026-12-01): the one notice for overflow, raised where the pack's layout
 * decides it (reconcile, whatever gave the items: a machine, the Still, a recipe, a reward, a vendor,
 * mail, a trade). It waits for the end of the give (a microtask), so it comes after the give's own
 * line and everything that overflowed in that give is one line.
 */
function noteRockWent(engine, holding) {
  for (const r of holding) rockWent.set(r.cls, (rockWent.get(r.cls) || 0) + r.n);
  if (rockWentQueued) return;
  rockWentQueued = true;
  queueMicrotask(() => sayRockWent(engine));
}

function sayRockWent(engine) {
  rockWentQueued = false;
  const parts = [...rockWent].filter(([, n]) => n > 0).map(([cls, n]) => nameOf(cls, n));
  rockWent.clear();
  if (parts.length) say(engine, PACK_COPY.rockWent(listText(parts)), ROCK_NOTICE_MS);
}

/** Solo saves from before bags: pack them into bags once. */
function migrate(engine) {
  if (slice.migrated) return;
  slice.migrated = true;
  if (engine?.mode === 'multiplayer') return;
  const inv = engine.inv;
  const plan = packIntoBags(inv, opts());
  if (!plan.mint.length) return;
  for (const cls of plan.mint) addItem(inv, cls, 1);
  slice.prefs = normalizePrefs(plan.prefs);
  const names = plan.mint.reduce((acc, cls) => ((acc[cls] = (acc[cls] || 0) + 1), acc), {});
  const text = `Your pack has ${PACK_CAPACITY} slots now. Everything you carried is packed into ${listText(Object.entries(names).map(([c, n]) => nameOf(c, n)))}.`;
  engine?.setData?.('packMigrated', plan.mint.join(','));
  // EDGE REVIEW (js/edge-review-qa.js): the fresh copy's kit is packed without a word, so the view stays clear.
  if (engine?.param?.('edgereview') == null) say(engine, text);
}

function runDemo(engine) {
  if (demoDone || !engine?.started || !engine.param?.('bagdemo')) return;
  demoDone = true;
  const inv = engine.inv;
  for (const k of Object.keys(inv)) inv[k] = 0;
  const hero = engine.param('bagdemo') === 'hero';
  if (hero) {
    for (const [cls, n] of HERO_PACK) addItem(inv, cls, n);
    for (const cls of HERO_TOOLS) addItem(inv, cls, 1);
  } else {
    addItem(inv, 'bag_generic', 1);
    for (const cls of BAG_DEMO_KIT) addItem(inv, cls, cls === 'apple' ? 3 : 2);
    if (engine.param('bagdemo') === 'full') for (const cls of BAG_DEMO_FILL) addItem(inv, cls, 1);
  }
  slice.prefs = normalizePrefs(null);
  slice.rock = {};
  slice.open = '';
  slice.migrated = true;
  if (!hero && engine.param('bagname')) {
    const named = renameBag(layoutPack(inv, slice.prefs, opts()).prefs, 'b1', engine.param('bagname'));
    if (named.ok) slice.prefs = named.prefs;
  }
  const p = engine.player;
  if (!hero && p && engine.dropWorldStack) engine.dropWorldStack(BAG_DEMO_DROP.classTsid, BAG_DEMO_DROP.count, p.x + BAG_DEMO_DROP.dx, p.y);
  engine.setData?.('bagDemo', hero ? 'hero' : 'ready');
  engine.updateHud?.();
}

/** A multiplayer character the site has not answered for yet: starter bags may be on their way. */
const starterOpen = (engine) => engine?.mode === 'multiplayer' && !STARTER_DONE.has(slice.starter);

/** The starter bags in the order they are laid out: toolboxes first, then the rest. */
export function starterMint(got) {
  const out = [];
  for (const row of Array.isArray(got?.items) ? got.items : []) {
    const c = String(row?.c || '');
    const n = Math.max(0, Math.min(PACK_CAPACITY, Math.floor(Number(row?.n) || 0)));
    if (!isBag(c)) continue;
    for (let i = 0; i < n; i += 1) out.push(c);
  }
  return out.sort((a, b) => (BAG_DEFS[b].holds === 'tool') - (BAG_DEFS[a].holds === 'tool'));
}

/** items/bag_toolbox_red.js and items/bag_bigger.js name_single / name_plural (the catalog may not have them yet). */
const STARTER_NAMES = Object.freeze({ bag_toolbox_red: ['Red Toolbox', 'Red Toolboxes'], bag_bigger: ['Bigger Bag', 'Bigger Bags'] });

/**
 * The notice for starter bags: what was given and why, in plain words.
 * overflowed: the pack held more than fit before the bags (then they say
 * everything is packed into them); a pack that already fit gets the gift alone.
 */
export function starterText(mint, rockStacks = 0, overflowed = true) {
  const counts = mint.reduce((acc, c) => ((acc[c] = (acc[c] || 0) + 1), acc), {});
  const name = (c, n) => (STARTER_NAMES[c] ? (n === 1 ? `a ${STARTER_NAMES[c][0]}` : `${n} ${STARTER_NAMES[c][1]}`) : nameOf(c, n));
  const given = listText(Object.entries(counts).map(([c, n]) => name(c, n)));
  const tail = rockStacks > 0 ? ' Your magic rock holds what still does not fit.' : overflowed ? ' Everything you carry is packed into them.' : '';
  return `Your pack has ${PACK_CAPACITY} slots now. As a character from before bags, you get starter bags: ${given}.${tail}`;
}

/**
 * The site granted starter bags (answer.status granted): apply the receipt
 * once, lay the held stacks into the new bags, say so once. Returns true when
 * the question is settled.
 */
export function applyStarter(engine, answer) {
  const trade = String(answer?.trade || '');
  const mint = starterMint(answer?.got);
  if (!STARTER_TRADE.test(trade) || !mint.length) return false;
  const receipt = engine.query?.('ledgerReceipt', trade, engine);
  if (receipt !== true && receipt !== false) return false;
  const inv = engine.inv;
  // Did the pack overflow before these bags? (A load may already have added them: take them out to look.)
  const without = { ...inv };
  if (receipt === false) for (const c of mint) without[c] = Math.max(0, (Number(without[c]) || 0) - 1);
  const before = layoutPack(without, slice.prefs, opts());
  const overflowed = before.rockStacks > 0;
  if (receipt === true) for (const c of mint) addItem(inv, c, 1);
  // The solo migration's arrangement for the new bags; bags held before keep what is in them,
  // the rest is placed as usual.
  slice.prefs = normalizePrefs(arrangeIntoBags(inv, mint, opts(), before.prefs));
  slice.open = '';
  const layout = layoutPack(inv, slice.prefs, opts());
  slice.prefs = layout.prefs;
  slice.rock = { ...layout.rock };
  lastLayout = layout;
  slice.starter = 'granted';
  engine.setData?.('packStarter', `granted:${mint.join(',')}:${receipt ? 'applied' : 'loaded'}`);
  say(engine, starterText(mint, layout.rockStacks, overflowed));
  publish(engine, layout);
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save?.();
  return true;
}

/** Multiplayer, once the game is running: ask the site whether this character has starter bags coming. */
function askStarter(engine) {
  if (starterAsked || !engine?.started || !starterOpen(engine)) return;
  if (typeof document === 'undefined' || typeof globalThis.fetch !== 'function') return;
  starterAsked = true;
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  engine.setData?.('packStarter', 'asking');
  Promise.resolve()
    .then(() => account.starterBags())
    .then((answer) => {
      const status = String(answer?.status || '');
      if (status === 'granted') {
        if (!applyStarter(engine, answer)) engine.setData?.('packStarter', 'unapplied');
        return;
      }
      const done = status === 'refused' ? String(answer?.why || '') : status;
      if (STARTER_DONE.has(done) && done !== 'granted') {
        slice.starter = done;
        engine.setData?.('packStarter', done);
        engine.save?.();
      }
    })
    .catch((err) => {
      engine.setData?.('packStarter', 'error');
      console.warn('[bags]', err?.message || err);
    });
}

/** The layout, taking in whatever changed in the pack since the last look. */
/** The stack at a place in a layout ({ container, index }), or null. */
function slotAt(layout, place) {
  const box = place?.container === 'pack' ? layout?.pack : layout?.bags?.[place?.container];
  const s = box?.slots?.[Math.floor(Number(place?.index))];
  return s?.kind === 'stack' ? s : null;
}

/** How many of a class the saved arrangement holds in its slots. */
function savedCount(prefs, cls) {
  let n = 0;
  for (const [key, list] of Object.entries(prefs?.place || {})) list.forEach((e, i) => { if (e === cls) n += prefs.n?.[key]?.[i] || 0; });
  return n;
}

/** A class whose units each keep their own state in js/tools.js (a tool's wear, a jar's Fireflies). */
function hasCopies(cls) {
  return Boolean(TOOL_CONDITION_CATALOG[cls]);
}

/**
 * Tools (and jars) that just arrived take their own places among the class's copies (2026-11-04).
 * js/tools.js adds a new copy last, but the pack may put the new stack ahead of one already held
 * (a Red Toolbox fills before the pack, pack-slots.js routeRank), and then the new tool showed the
 * old one's wear and the old one the new one's ("the new one came pre-broken"). With the layout
 * before and after, the units at places that were not there before are the new ones: the newest
 * copies move to those places in pack order (js/tools.js placeToolCopies, values kept). What went
 * back to its own slot (`came`, settleBack) takes that place, whichever came back first (#1885).
 */
function placeArrivals(engine, before, after, came = null) {
  const state = engine?.toolState;
  if (!state || !before || !after) return;
  for (const cls of Object.keys(state.condition || {})) {
    if (!hasCopies(cls) || (after.rock?.[cls] || 0) > 0 || (before.rock?.[cls] || 0) > 0) continue;
    const was = unitPlaces(before, cls);
    const now = unitPlaces(after, cls);
    const k = now.length - was.length;
    if (k <= 0 || now.length !== (Number(engine.inv?.[cls]) || 0)) continue;
    const moved = after.moved || null;
    const old = new Map();
    for (const p of was) {
      const at = came ? came.shift(p.container, p.index) : p.index;
      const fromKey = `${p.container}:${at}`;
      const toIndex = moved && moved[fromKey] !== undefined ? moved[fromKey] : at;
      const key = `${p.container}:${toIndex}`;
      old.set(key, (old.get(key) || 0) + 1);
    }
    let ranks = [];
    now.forEach((p, r) => {
      const key = `${p.container}:${p.index}`;
      if (old.get(key) > 0) old.set(key, old.get(key) - 1);
      else ranks.push(r);
    });
    const mine = came ? came.rows.filter((r) => r.cls === cls) : [];
    if (mine.length === k && ranks.length === k) {
      const own = mine.map((m) => {
        const index = moved?.[`${m.container}:${m.index}`] ?? m.index;
        return ranks.find((r) => now[r].container === m.container && now[r].index === index) ?? -1;
      });
      const rest = ranks.filter((r) => !own.includes(r));
      ranks = own.map((r) => (r >= 0 ? r : rest.shift()));
    }
    if (ranks.length !== k || ranks.every((r, i) => r === now.length - k + i)) continue;
    placeToolCopies(state, cls, ranks);
  }
}

/**
 * #1885: what came back since the last look goes in the slot it left (pack-slots.js putBack), before the
 * pack is laid out. Only places change here, never a count: a unit the inventory does not hold, a bag
 * gone, full or on its way out (its drop waiting for the server, R76), or a slot that would send
 * something to the magic rock leaves it to layoutPack, as anything new. Returns null, or
 * { rows: [{ cls, container, index }] (in the order they were added, container '' when not placed),
 * shift(container, index): where a stack's index went as they went in, before: the pack without them }.
 */
function settleBack(engine) {
  if (!back.length) return null;
  const list = back;
  back = [];
  const less = { ...engine.inv };
  for (const b of list) less[b.cls] = Math.max(0, (Number(less[b.cls]) || 0) - 1);
  const before = lastLayout || layoutPack(less, slice.prefs, opts());
  const rows = [];
  const shifts = [];
  for (const { cls, home } of list) {
    const row = { cls, container: '', index: -1 };
    rows.push(row);
    if (!home || !homes.includes(home)) continue;
    homes = homes.filter((h) => h !== home);
    if (savedCount(slice.prefs, cls) >= (Number(engine.inv[cls]) || 0)) continue;
    if (leavingNow().some((m) => m.key === home.container)) continue;
    const base = layoutPack(engine.inv, slice.prefs, opts());
    if (home.container !== 'pack' && !base.bags[home.container]) continue;
    const out = bagPacking.get() === BAG_PACKING_FIXED ? 0 : homes.filter((h) => h.container === home.container && h.slot < home.slot).length;
    const res = putBack(slice.prefs, cls, { container: home.container, index: home.slot - out }, opts());
    if (!res || layoutPack(engine.inv, res.prefs, opts()).rockStacks > base.rockStacks) continue;
    slice.prefs = res.prefs;
    if (res.shifted) {
      for (const p of [focus, ...takes, ...rows]) if (p?.container === res.container && p.index >= res.index) p.index += 1;
      shifts.push(res);
    }
    row.container = res.container;
    row.index = res.index;
  }
  const shift = (container, index) => shifts.reduce((i, s) => (s.container === container && i >= s.index ? i + 1 : i), index);
  return { rows, shift, before };
}

/** A bag's key is no longer that bag's: nothing out of it goes back to whichever bag has the key next. */
function forgetHomes(keep) {
  if (homes.length) homes = homes.filter((h) => h.container === 'pack' || keep(h.container));
}

function reconcile(engine) {
  if (reconciling) return reconcileNow(engine);
  reconciling = true;
  try {
    return reconcileNow(engine);
  } finally {
    reconciling = false;
  }
}

/**
 * #1026: a gain that went into a closed bag is kept for its line to name, and the bags it went into
 * are lit (game.js packBagsArrived: Modern lights the bag's slot; Classic, as Glitch, does not).
 */
function noteArrivals(engine, before, layout) {
  const came = bagArrivals(before, layout, { open: slice.open });
  const at = Date.now();
  arrivals = arrivals.filter((a) => at - a.at < ARRIVAL_NAME_MS);
  if (!came.length) return;
  for (const a of came) {
    const was = named.findIndex((b) => b.cls === a.cls);
    arrivals.push({ ...a, at, line: was >= 0 ? named[was].line : null });
    if (was >= 0) named.splice(was, 1);
  }
  engine.setData?.('packArrived', came.map((a) => `${a.cls}:${a.n}:${a.bags.map((b) => `${b.key}=${b.n}`).join('+')}`).join(','));
  engine.packBagsArrived?.([...new Set(came.flatMap((a) => a.bags.map((b) => b.key)))]);
}

/** An item's names as lines write them (its plural, its label, the engine's label for it). */
function itemNames(cls, engine) {
  const meta = ITEM_CATALOG[cls];
  return [meta?.namePlural, meta?.label, itemName(cls, 2), itemName(cls), String(cls).replace(/_/g, ' ')]; // item-name-ok: words to find in a line, never shown
}

/**
 * Lines that named an item before the pack took the change in ({ cls, line, at }): a line is said
 * before the pack is drawn again, so its arrival is looked at without being taken in (taking a change
 * in mid-verb could move a stack: a class taken out and put back would lose its slot).
 */
let named = [];

/** The arrivals still waiting to be named, and what the pack would take in now (peeked, not kept). */
function freshArrivals(engine) {
  const now = Date.now();
  arrivals = arrivals.filter((a) => now - a.at < ARRIVAL_NAME_MS);
  named = named.filter((b) => now - b.at < ARRIVAL_NAME_MS);
  if (reconciling || !lastLayout || !engine?.started) return arrivals;
  const live = takes.filter((t) => t.until > now);
  const prefs = aims.length ? aimedPrefs(engine, lastLayout, opts()).prefs : slice.prefs;
  const layout = layoutPack(engine.inv || {}, prefs, live.length ? { ...opts(), takeFirst: live } : opts());
  const peeked = bagArrivals(lastLayout, layout, { open: slice.open }).map((a) => ({ ...a, at: now, line: named.find((b) => b.cls === a.cls)?.line ?? null, peek: true }));
  return [...arrivals, ...peeked];
}

/** A line named these arrivals: kept on each (a peeked one by its class until the pack takes it in). */
function bindArrivals(used, line) {
  for (const a of used) {
    if (!a.peek) a.line = line;
    else if (!named.some((b) => b.cls === a.cls && b.line === line)) named.push({ cls: a.cls, line, at: Date.now() });
  }
}

/** The rock's new holdings less what a waiting drop holds ({ class: n }): [{ cls, n }] with n > 0 only. PURE. */
export function rockLinesLessHeld(holding, held) {
  const left = { ...held };
  const out = [];
  for (const r of holding) {
    const take = Math.min(r.n, Math.max(0, left[r.cls] || 0));
    left[r.cls] = (left[r.cls] || 0) - take;
    if (r.n - take > 0) out.push({ ...r, n: r.n - take });
  }
  return out;
}

/**
 * I780: how many of each class left the magic rock because they were dropped from it ({ class: n }): the takes marked
 * at ROCK_PLACE, up to what the rock holds less of now. Those did not come back into the pack. Each take is counted down. PURE but for the takes.
 */
export function rockDropped(takes, before, after) {
  const out = {};
  for (const t of takes) {
    if (t.container !== ROCK_PLACE) continue;
    const off = Math.min(t.n, Math.max(0, (before[t.cls] || 0) - (after[t.cls] || 0) - (out[t.cls] || 0)));
    if (off < 1) continue;
    out[t.cls] = (out[t.cls] || 0) + off;
    t.n -= off;
  }
  return out;
}

/**
 * I1670: the arrangement with what came since the last look put where it was let go (pack-slots.js seatStack). Only
 * places change, never a count; a place filled meanwhile, or a bag gone, leaves it to the pack's own rule.
 * Returns { prefs, used } (used: the aims met). `layout`: the pack at the last look.
 */
function aimedPrefs(engine, layout, o) {
  const now = Date.now();
  let prefs = slice.prefs;
  const used = [];
  for (const a of aims) {
    if (a.until <= now || !layout) continue;
    const held = (layout.slotted[a.cls] || 0) + (layout.rock[a.cls] || 0) + (layout.ring?.[a.cls] || 0);
    const gain = Math.floor(Number(engine.inv?.[a.cls]) || 0) - held;
    if (gain <= 0 || used.some((u) => u.cls === a.cls)) continue;
    used.push(a);
    const res = seatStack({ ...engine.inv, [a.cls]: held }, prefs, a.to, a.cls, Math.min(gain, a.n), o);
    if (res.ok) prefs = res.prefs;
  }
  return { prefs, used };
}

function reconcileNow(engine) {
  const inv = engine?.inv || {};
  if (engine?.started) migrate(engine);
  const now = Date.now();
  takes = takes.filter((t) => t.until > now);
  if (aims.length && engine?.started) {
    const { prefs, used } = aimedPrefs(engine, lastLayout, opts());
    slice.prefs = prefs;
    aims = aims.filter((a) => a.until > now && !used.includes(a));
  }
  const came = engine?.started ? settleBack(engine) : null;
  const prefsBefore = takes.length ? slice.prefs : null;
  const heldNow = engine?.started ? engine.query?.('packHeld', engine) : null;
  // #1985: while a bag is open and drops are still settling with the server, keep emptied slots in place so tight packing does not shift another item under the pointer mid-click.
  const deferTight = Boolean(slice.open && heldNow && Object.values(heldNow).some((n) => Number(n) > 0));
  const baseOpts = deferTight ? { ...opts(), packing: 'free' } : opts();
  const layout = layoutPack(inv, slice.prefs, takes.length ? { ...baseOpts, takeFirst: takes } : baseOpts);
  // A bag chosen to leave that has left (its row gone) is done.
  if (leaving.length) {
    const kept = new Set(layout.prefs.bags.map((b) => b.key));
    leaving = leaving.filter((m) => kept.has(m.key));
  }
  if (engine?.started) {
    const before = lastLayout;
    const changes = rockChanges(slice.rock, layout.rock, before?.slotted || layout.slotted, layout.slotted);
    changes.given = rockLinesLessHeld(changes.given, rockDropped(takes, slice.rock, layout.rock));
    // Starter bags a load already applied wait for the site's answer, which lays them out (no rock line for them).
    if (starterOpen(engine)) changes.holding = changes.holding.filter((r) => !isBag(r.cls));
    // A drop waiting on the server's answer (drops-mp packHeld) is leaving the pack, not going to the rock: its
    // units are not announced as the rock's (the Crafty Bot's overflow to the feet, #1566, flashed the rock line).
    const held = changes.holding.length ? engine.query?.('packHeld', engine) : null;
    if (held) changes.holding = rockLinesLessHeld(changes.holding, held);
    if (changes.holding.length) noteRockWent(engine, changes.holding);
    if (changes.given.length && before) {
      say(engine, PACK_COPY.rockGiven(listText(changes.given.map((r) => countOf(r.cls, r.n)))));
    }
    slice.prefs = layout.prefs;
    slice.kept = pruneKept(slice.kept, layout.prefs.bags);
    slice.rock = { ...layout.rock };
    // Packed tightly a stack can move along when one before it goes: the open menu and the takes follow it.
    if (layout.moved) {
      for (const p of [focus, ...takes]) {
        const to = p ? layout.moved[`${p.container}:${p.index}`] : undefined;
        if (to !== undefined) p.index = to;
      }
    }
    if (slice.open && !layout.bags[slice.open]) slice.open = '';
    if (homes.length) {
      const kept = new Set(layout.prefs.bags.map((b) => b.key));
      forgetHomes((key) => kept.has(key));
      homes = homes.filter((h) => !h.old || h.old > now);
    }
    placeArrivals(engine, before || came?.before, layout, came);
    noteArrivals(engine, before, layout);
    lastLayout = layout;
    // What came off counts against the takes asked for; one fully taken, or whose stack is gone, ends.
    if (prefsBefore) {
      const fewer = new Map();
      for (const t of takes) if (!fewer.has(t.cls)) fewer.set(t.cls, Math.max(0, savedCount(prefsBefore, t.cls) - savedCount(layout.prefs, t.cls)));
      // A verb's stack (once) is done with the first fall of its class, however many that took.
      const fell = new Set([...fewer].filter(([, k]) => k > 0).map(([c]) => c));
      takes = takes.filter((t) => {
        if (t.once && fell.has(t.cls)) return false;
        if (t.container === ROCK_PLACE) return t.n > 0;
        const off = Math.min(t.n, fewer.get(t.cls) || 0);
        fewer.set(t.cls, (fewer.get(t.cls) || 0) - off);
        t.n -= off;
        return t.n > 0 && slotAt(layout, t)?.cls === t.cls;
      });
    }
    if (focus && slotAt(layout, focus)?.cls !== focus.cls) focus = null;
  }
  publish(engine, layout);
  return layout;
}

function stackPlaces(layout, cls) {
  const out = [];
  layout.pack.slots.forEach((s, i) => { if (s.kind === 'stack' && s.cls === cls) out.push({ container: 'pack', index: i }); });
  for (const [key, box] of Object.entries(layout.bags)) {
    box.slots.forEach((s, i) => { if (s.cls === cls) out.push({ container: key, index: i }); });
  }
  return out;
}

/** The menu's own stack when it is about one of this class (Put in / Take out move that one), else every stack of it. */
function focusedPlaces(layout, cls) {
  if (focus?.cls === cls && slotAt(layout, focus)?.cls === cls) return [{ container: focus.container, index: focus.index }];
  return stackPlaces(layout, cls);
}

/**
 * A tool's wear (and a Cubimal's name) goes with it when something is dragged (js/tools.js keeps one
 * value per copy in pack order, js/pack-slots.js unitPlaces). `result`: what moveStack answered. Returns
 * orderOf for keepToolWear: for each place in `after`, the rank its unit had before. The stack moved is
 * where it landed, the one it swapped with is where it left, and every other keeps its place among its
 * own container's: a bag dragged along the row takes what it holds with it. Null when it can't tell.
 */
function movedOrder(before, after, from, to, result) {
  const boxOf = (layout, key) => (key === 'pack' ? layout.pack : layout.bags[key]);
  const fromKey = String(from?.container);
  const fromAt = Math.floor(Number(from?.index));
  const slot = boxOf(before, fromKey)?.slots?.[fromAt];
  const destKey = to?.bag ? String(to.bag) : to?.container || 'pack';
  const dest = boxOf(before, destKey);
  const landed = boxOf(after, destKey);
  if (!slot || !dest || !landed) return null;
  const tight = after.packing === 'tight';
  // The slot moveStack was given, or -1: a bag or a container named alone (its first empty slot, or a stack it joins).
  const n = to?.bag ? NaN : Math.floor(Number(to?.index));
  const toAt = n >= 0 && n < dest.capacity ? n : -1;
  let landAt = -1;
  if (slot.kind === 'stack') {
    const last = landed.slots.length - 1;
    const joins = toAt < 0 && stackMaxOf(slot.cls, ITEM_CATALOG) > 1 ? dest.slots.findIndex((s) => s.cls === slot.cls) : -1;
    const gap = dest.slots.findIndex(isEmptySlot);
    if (toAt >= 0) landAt = Math.min(toAt, last);
    else if (joins >= 0) landAt = joins;
    else landAt = tight || gap < 0 ? last : gap;
    // Packed tightly, a stack that joined one further along closes its own slot before it.
    if (tight && result.merged >= slot.count && fromKey === destKey && fromAt < toAt) landAt = toAt - 1;
    if (landed.slots[landAt]?.cls !== slot.cls) return null;
  }
  const at = (p, key, index) => p.container === key && p.index === index;
  return (cls) => {
    const mine = [];
    const swapped = [];
    const rest = new Map();
    unitPlaces(before, cls).forEach((p, r) => {
      if (slot.kind === 'stack' && at(p, fromKey, fromAt)) mine.push(r);
      else if (result.swapped && at(p, destKey, toAt)) swapped.push(r);
      else if (rest.has(p.container)) rest.get(p.container).push(r);
      else rest.set(p.container, [r]);
    });
    const moved = result.merged ? mine.splice(0, result.merged) : mine.splice(0);
    const places = unitPlaces(after, cls);
    let room = places.filter((p) => landAt >= 0 && at(p, destKey, landAt)).length - moved.length;
    const out = places.map((p) => {
      if (moved.length && at(p, destKey, landAt) && (room -= 1) < 0) return moved.shift();
      if (swapped.length && at(p, fromKey, fromAt)) return swapped.shift();
      if (mine.length && at(p, fromKey, fromAt)) return mine.shift();
      return rest.get(p.container)?.shift();
    });
    return out.includes(undefined) ? null : out;
  };
}

/** Keep a Key Ring move (counts never change, only where the pack shows them), save and redraw. */
function applyRing(engine, res) {
  if (!res.ok) return res;
  slice.prefs = normalizePrefs(res.prefs);
  focus = null;
  takes = [];
  publish(engine, reconcile(engine));
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save?.();
  return res;
}

function doMove(engine, from, to) {
  const before = layoutPack(engine.inv, slice.prefs, opts());
  // R76 (#1086): a bag moved is noted for reports, the one at `from` by its own key (js/bag-trail.js).
  const moved = (from?.container === 'pack' ? before.pack.slots : before.bags[from?.container]?.slots)?.[from?.index];
  if (moved?.kind === 'bag') {
    const box = before.bags[moved.key];
    noteBagAction({ act: 'move', cls: moved.cls, key: moved.key, used: box?.used ?? null, slots: box?.capacity ?? null });
  }
  const result = moveStack(engine.inv, slice.prefs, from, to, opts());
  if (result.ok) {
    if (engine.toolState) keepToolWear(engine, movedOrder(before, layoutPack(engine.inv, result.prefs, opts()), from, to, result));
    slice.prefs = normalizePrefs(result.prefs);
    // The stacks have new places: a menu or a take on one no longer knows where it is.
    focus = null;
    takes = [];
    engine.setData?.('packLast', 'moved');
  } else if (result.reason) {
    engine.setData?.('packLast', result.reason);
  }
  return result;
}

/**
 * The bag a Rename or a sorting verb is about: the menu's bag when it is of this class, else none.
 * R76 (#1086): never the first of the class (a verb on one bag acted on another of its colour).
 */
function bagKeyFor(layout, cls, key = menuBag) {
  return key && layout.bags[key]?.cls === cls ? key : '';
}

/** The first bag of a class, for the few reads that name the class only (the pouch's one-name save, a badge's top-up). */
function firstBagKey(layout, cls) {
  return Object.values(layout.bags).find((b) => b.cls === cls)?.key || '';
}

/** onInputBoxResponse 605-611 for one bag in the pack. Returns the result of renameBag. */
function applyBagName(engine, key, value) {
  const layout = layoutPack(engine.inv, slice.prefs, opts());
  const check = sanitizeObjectName(value, { max: BAG_NAME_MAX });
  const res = renameBag(layout.prefs, key, value);
  if (!res.ok) return res;
  slice.prefs = normalizePrefs(res.prefs);
  engine.setData?.('packLast', res.changed ? `renamed:${key}:${res.name}` : `rename_kept:${key}`);
  if (res.changed) {
    engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
    engine.save?.();
    if (check.stripped && res.name) engine.toast?.(strippedNameNotice(filterText(res.name)), 3200);
  }
  publish(engine, reconcile(engine));
  engine.updateHud?.();
  engine.refreshPack?.();
  return res;
}

/**
 * verbs.rename handler 501-519: the input box for one bag, its name filled in
 * as it shows (through the word filter, js/bag-names.js bagLabel); OK on that
 * shown name unchanged keeps the name as it was.
 */
function askBagName(current, onName) {
  const shown = bagLabel(current, '');
  openNamePrompt({
    title: BAG_RENAME_COPY.title,
    label: BAG_RENAME_COPY.input,
    hint: BAG_RENAME_HINT,
    value: shown,
    maxChars: BAG_NAME_MAX,
    onSubmit: (typed) => onName(shown && typed === shown ? current : typed),
  });
}

/** A dropped bag of the player's own (js/world-items.js record) on this street, or null. */
function droppedRecord(target, engine) {
  if (target?.classId !== 'dropped_item' || !canRenameBag(target?.state?.classTsid)) return null;
  const id = target.state.id || target.worldItemId;
  return ownGroundRows(engine, engine?.dropTsid).find((r) => r.id === id && r.classTsid === target.state.classTsid) || null;
}

/**
 * Rename a bag lying on the ground (ok_states in_location): the record keeps the
 * name. Blank clears it (Austin 2026-11-13, #263), as in the pack: back to the
 * sort's name when it has a sort, else the class label.
 */
function renameDroppedBag(target, engine, value) {
  const record = droppedRecord(target, engine);
  if (!record) return false;
  const before = `${record.name || ''}|${Boolean(record.sortNamed)}`;
  const check = sanitizeObjectName(value, { max: BAG_NAME_MAX });
  const name = renamedTo(value);
  if (name) {
    record.name = name;
    delete record.sortNamed;
  } else {
    delete record.name;
    if (record.sort) record.sortNamed = true;
  }
  if (`${record.name || ''}|${Boolean(record.sortNamed)}` !== before) {
    engine.droppedItemsChanged?.();
    engine.setData?.('packLast', `renamed:ground:${name}`);
    if (check.stripped && name) engine.toast?.(strippedNameNotice(filterText(name)), 3200);
  }
  return true;
}

/**
 * #870: a bag of the player's own lying here, any bag class (named or not, empty or not), or null.
 * Shared stacks (online) are never looked into: another player's bag with things in it never comes
 * to this page, and the shared ground's bags are empty (js/bag-look.js).
 */
function ownDroppedBag(target, engine) {
  if (target?.classId !== 'dropped_item' || target?.state?.shared || !isBagClass(target?.state?.classTsid)) return null;
  const id = target.state.id || target.worldItemId;
  return ownGroundRows(engine, engine?.dropTsid).find((r) => r.id === id && r.classTsid === target.state.classTsid) || null;
}

/** An item class as a Look inside list names it: { label, plural, icon }. */
export function bagLookItem(cls) {
  const meta = ITEM_CATALOG[cls];
  return { label: itemName(cls), plural: itemName(cls, 2), icon: meta?.icon || itemIcon(cls) };
}

/** #870: what a dropped bag of one's own holds, as its list shows it ({ title, sub, rows, last }), or null. */
export function groundBagLook(target, engine) {
  const record = ownDroppedBag(target, engine);
  if (!record) return null;
  const label = target.state?.label || target.label || bagLookItem(record.classTsid).label;
  return bagLookView(label, record.contents || [], bagLookItem, { where: 'ground' });
}

/** takeable.js:48: the pick up verb is disabled when nothing of the stack fits (a new list, or null). */
function pickupRoom(target, verbs, engine) {
  if (!verbs.some((v) => v?.id === 'pickup' && v.enabled !== false)) return null;
  const cls = target?.classId === 'dropped_item' ? target?.state?.classTsid : target?.classId;
  if (!cls) return null;
  // A dropped bag with things in it needs room for itself with them inside (pack-slots.js giveBag).
  // #1412: wrapped Gift Boxes also carry `contents`, but are not bags (isBagClass === false).
  const contents = target?.classId === 'dropped_item' ? target?.state?.contents : null;
  const fits = isBagClass(cls) && contents?.length
    ? bagsFeature.packBagRoom(cls, contents, engine)
    : roomFor(engine?.inv || {}, slice.prefs, cls, 1, opts()) > 0;
  if (fits) return null;
  const reason = packFullMessage(engine?.inv || {}, slice.prefs, cls, opts(), 'pickupDisabled');
  return verbs.map((v) => (v?.id === 'pickup' ? { ...v, enabled: false, reason } : v));
}

/** A sort's plain name on the Sort level: "Mining, etc." for the source's "Sort: Mining, etc.". */
const plainSortLabel = (label) => String(label).replace(/^Sort: /, '');

/**
 * A bag's sorting verbs, in sort_on order (bag_generic_gray.js 30-473). With
 * Internal Sortitude and a bag that can_specialize, one Sort row (id bags_sort,
 * `sub` its second level): All (verbs.sort_all) and the fifteen sorts by their
 * plain names, each still its own verb (bags_sort:<id>). The one the bag is
 * sorted by is the current choice (`current`), disabled with the source's
 * reason; an unsorted bag's current choice is All. Magic sort needs Magic Sort
 * and a sorted bag (or one with custom categories), Stack up needs Stack Up.
 * The bag is the menu's (packBagMenu), else the first of its class.
 *
 * Remake choice (Austin 2026-11-03, "too many sort options on the options
 * menu"): the original listed every Sort: verb flat on the bag's menu, one
 * button per verb in sort_on order (glitch-client InteractionMenu.as
 * buildVerbCUIs 768-822; bag_generic_gray.js verbs.sort_all 30 to
 * sort_staples_a 391, sort_on 50-64). Here they sit on a second level, the
 * way the menu's Eat more and Drop open theirs.
 */
function sortVerbs(engine, cls, layout = peekLayout(engine)) {
  const out = [];
  const key = bagKeyFor(layout, cls);
  const box = key ? layout.bags[key] : null;
  if (!box) return out;
  if (canSpecializeBag(cls) && hasCard(engine, SORT_CARDS.sortitude)) {
    const unsorted = !box.sort;
    const sub = [{
      id: 'bags_sort:sort_all',
      label: plainSortLabel(BAG_SORT_COPY.all.label),
      enabled: !unsorted,
      current: unsorted,
      reason: unsorted ? BAG_SORT_COPY.all.unsorted : '',
      tooltip: BAG_SORT_COPY.all.tooltip,
      // G1246: All has no picture; its room keeps the sorts' words in line.
      icon: '',
    }];
    for (const row of BAG_SORTS) {
      const current = box.sort === row.id;
      // G1246: each sort shows the icon its bags carry (pack-slots.js BAG_SORT_ICONS), so the menu teaches the badges.
      const icon = bagSortIcon(row.id);
      sub.push({ id: `bags_sort:${row.id}`, label: plainSortLabel(row.label), enabled: !current, current, reason: current ? row.reason : '', tooltip: row.tooltip, icon: ITEM_CATALOG[icon]?.icon || `assets/sprites/icons/${icon}.webp` });
    }
    const now = sub.find((v) => v.current);
    out.push({
      id: 'bags_sort',
      label: BAG_SORT_COPY.menu.label,
      enabled: true,
      reason: '',
      tooltip: unsorted ? BAG_SORT_COPY.menu.tooltip : BAG_SORT_COPY.menu.sortedBy(sortWords(box.sort)),
      backTip: BAG_SORT_COPY.menu.back,
      sub,
    });
  }
  if (hasCard(engine, SORT_CARDS.magic) && (canSpecializeBag(cls) || box.holds !== 'any')) {
    const ok = canMagicSort(box);
    out.push({ id: 'bags_magic_sort', label: BAG_SORT_COPY.magic.label, enabled: ok, reason: ok ? '' : BAG_SORT_COPY.magic.unsorted, tooltip: BAG_SORT_COPY.magic.tooltip });
  }
  if (hasCard(engine, SORT_CARDS.stackUp)) {
    out.push({ id: 'bags_stack_up', label: BAG_SORT_COPY.stackUp.label, enabled: true, reason: '', tooltip: BAG_SORT_COPY.stackUp.tooltip });
  }
  return out;
}

/** Our own words for the Put in second level (#829; one row for every bag, Austin 2026-12-28). */
const PUT_IN = Object.freeze({ label: 'Put in…', tooltip: 'Choose a bag to put it in', back: "Back to what you can do with it" });

/**
 * #941: a greyed Take out row's reason names the take out, so it is never read as the reason another row on the
 * card (a Pocket Salmon's Release) is missing or greyed. Glitch had drag only, so no words to copy.
 */
export const TAKE_OUT_FULL = (bag) => `Your pack is full, so this can't come out of ${bag}.`;

/**
 * Every bag that can take a stack of cls (never `except`, the bag it is in), as Put in rows: bags that take only one kind
 * (a Spice Rack, a toolbox, an Alchemistry Kit) first, then the rest; bags with room before full ones in each.
 */
function putInRows(layout, cls, except = '') {
  const boxes = Object.values(layout.bags).filter((box) => box.key !== except && bagAccepts(BAG_DEFS[box.cls], cls, opts()));
  const rank = (box) => (box.holds !== 'any' ? 0 : 2) + Number(box.used >= box.capacity);
  boxes.sort((a, b) => rank(a) - rank(b));
  return boxes.map((box) => {
    const full = box.used >= box.capacity;
    return { id: `bags_put:${box.key}`, bag: box.cls, label: `Put in ${box.label} (${box.used}/${box.capacity})`, enabled: !full, reason: full ? PACK_COPY.noRoom(box.label) : '', tooltip: PACK_COPY.moveTo(box.label) };
  });
}

/** The bag these places are all in, or '' (more than one, or the pack). */
function onlyBagOf(places) {
  const keys = new Set(places.map((p) => p.container));
  return keys.size === 1 && !keys.has('pack') ? places[0].container : '';
}

/** The one "Put in…" row, its bags on a second level (game.js opens a verb's sub so): the row says what, so each says only which. */
function putInRow(rows) {
  const open = rows.some((v) => v.enabled);
  const sub = rows.map(({ bag, ...v }) => ({ ...v, label: v.label.replace(/^Put in /, ''), icon: itemIcon(bag) }));
  return { id: 'bags_put_more', label: PUT_IN.label, enabled: open, reason: open ? '' : PACK_COPY.noRoom('your bags'), tooltip: PUT_IN.tooltip, backTip: PUT_IN.back, sub };
}

/** Re-order each tool class's wear after a magic sort moved its units (order[newRank] = oldRank). */
function keepToolWear(engine, orderOf) {
  if (!orderOf) return;
  for (const cls of Object.keys(TOOL_CONDITION_CATALOG)) {
    if ((Number(engine.inv?.[cls]) || 0) < 2) continue;
    const order = orderOf(cls);
    if (!order || order.every((r, i) => r === i)) continue;
    // Selection by moves: bring the unit that belongs at each place there in turn.
    const at = [...Array(order.length).keys()]; // at[k]: the old rank of the copy now in place k
    for (let t = 0; t < order.length; t += 1) {
      const from = at.indexOf(order[t]);
      if (from === t) continue;
      moveToolCopy(engine.toolState, cls, from, t);
      const [v] = at.splice(from, 1);
      at.splice(t, 0, v);
    }
  }
}

/** Run a sorting verb on the menu's bag. True when handled. */
function runSortVerb(engine, cls, verbId) {
  if (!isBagClass(cls) || !engine?.inv) return false;
  const o = opts();
  const layout = layoutPack(engine.inv, slice.prefs, o);
  const key = bagKeyFor(layout, cls);
  if (!key) return false;
  let res;
  let line = '';
  let last = '';
  if (verbId.startsWith('bags_sort:')) {
    const id = verbId.slice('bags_sort:'.length);
    if (!hasCard(engine, SORT_CARDS.sortitude) || !canSpecializeBag(cls)) return false;
    res = specializeBag(layout.prefs, key, id);
    last = `sorted:${key}:${id}`;
  } else if (verbId === 'bags_magic_sort') {
    if (!hasCard(engine, SORT_CARDS.magic)) return false;
    res = magicSort(engine.inv, layout.prefs, key, o);
    line = BAG_SORT_COPY.magic.done;
    last = `magic_sorted:${key}:${res.moved || 0}`;
  } else {
    if (!hasCard(engine, SORT_CARDS.stackUp)) return false;
    res = stackUp(engine.inv, layout.prefs, o);
    line = BAG_SORT_COPY.stackUp.done;
    last = `stacked_up:${res.merged || 0}`;
  }
  if (!res?.ok) {
    if (res?.reason) engine.toast?.(res.reason, 3000);
    engine.playSound?.('CLICK_FAILURE', { volume: 0.45 });
    return true;
  }
  slice.prefs = normalizePrefs(res.prefs);
  // A tool's wear rides with its unit (a drag keeps the same rule): stack up never moves a tool
  // (a tool stacks one to a slot), magic sort may, so its trace re-orders the wear.
  if (engine.toolState && res.trace) {
    const after = layoutPack(engine.inv, slice.prefs, o);
    keepToolWear(engine, (c) => unitOrder(layout, after, res.trace, c));
  }
  focus = null;
  takes = [];
  engine.setData?.('packLast', last);
  if (line) {
    engine.pushActivity?.(line);
    engine.toast?.(line, 2600);
  }
  engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
  engine.save?.();
  publish(engine, reconcile(engine));
  engine.updateHud?.();
  engine.refreshPack?.();
  return true;
}

export const bagsFeature = {
  id: BAGS_FEATURE_ID,

  init(engine) {
    engineRef = engine || null;
    peekCache = null;
    if (typeof globalThis === 'undefined') return;
    // G738: a QA lever (js/qa-gate.js): solo, or online on a local host only.
    exposeQA('groddlePack', {
      layout: () => layoutPack(engine.inv, slice.prefs, opts()),
      /** Everything held per class, slotted or rock-held (the inventory counts). */
      counts: () => Object.fromEntries(Object.entries(engine.inv).filter(([, n]) => n > 0)),
      room: (cls, n = 1) => roomFor(engine.inv, slice.prefs, cls, n, opts()),
      move: (from, to) => doMove(engine, from, to),
      toggle: (key) => bagsFeature.packToggleBag(key, engine),
      /** Rename the bag with this key as the Name Me! box's OK does (an empty value keeps the name). */
      rename: (key, value) => applyBagName(engine, String(key || ''), value),
      // Solo QA only: gain something as any reward would (a full pack's magic rock takes it).
      ...(engine?.mode === 'multiplayer' ? {} : { grant: (cls, n = 1) => { addItem(engine.inv, String(cls), Math.max(1, Math.floor(n))); engine.updateHud?.(); } }),
      /** Bag packing as the Settings choice sets it ('tight', the default, or 'fixed'): tests of Glitch's fixed slots choose 'fixed'. */
      packing: (mode) => bagPacking.set(mode),
      get slice() { return JSON.parse(JSON.stringify(slice)); },
    });
  },

  onTick(_dt, _now, engine) {
    runDemo(engine);
    askStarter(engine);
  },

  packLayout(engine) {
    return reconcile(engine);
  },

  /** The Key Ring (js/key-ring.js): how many of each class hang on it ({} while it is off). */
  packRing(engine) {
    return engine?.inv ? peekLayout(engine).ring : {};
  },

  /** The Key Ring: shared read-only layout for one signature/render pass (#2223). */
  packRingLayout(engine) {
    return engine?.inv ? peekLayout(engine) : null;
  },

  /** The Key Ring: fast check whether one of `cls` fits into `layout`'s slots without cloning prefs (#2223). */
  packRingHasRoom(layout, cls) {
    return Boolean(layout) && ringCanTakeOut(layout, String(cls || ''), 1, opts());
  },

  /** The Key Ring: take `n` of a class off it into the pack. { ok, reason }. */
  packRingTake(cls, n, engine) {
    return applyRing(engine, ringTakeOut(engine?.inv || {}, slice.prefs, String(cls || ''), n, opts()));
  },

  /** I1287 / #2223: why one of a class can't come off the Key Ring into the pack now ('' when it can). */
  packRingNoRoom(cls, engine, layout = null) {
    if (!engine?.inv) return '';
    const o = opts();
    const l = layout || peekLayout(engine, o);
    const c = String(cls || '');
    if ((l.ring?.[c] || 0) < 1) return '';
    return ringCanTakeOut(l, c, 1, o) ? '' : PACK_COPY.noRoom(PACK_LABEL);
  },

  /** The Key Ring: hang up the stack at `from`, or every one of the class the pack holds. { ok, moved }. */
  packRingPut(cls, from, engine) {
    return applyRing(engine, ringPutOn(engine?.inv || {}, slice.prefs, String(cls || ''), from || null, opts()));
  },

  /** The Key Ring was just turned on: every key and ticket in the pack, its bags or with the rock hangs up. */
  packRingAll(engine) {
    if (!engine?.inv || !keyRingPack(engine)) return false;
    let prefs = slice.prefs;
    for (const cls of Object.keys(engine.inv)) if (keyRingPack(engine).takes(cls) && !isBagClass(cls)) prefs = ringPutOn(engine.inv, prefs, cls, null, opts()).prefs;
    applyRing(engine, { ok: true, prefs });
    return true;
  },

  /** The Key Ring was turned on or off, or its switch flipped: the pack is laid out again at once. */
  packRingChanged(engine) {
    if (!engine?.inv) return false;
    applyRing(engine, { ok: true, prefs: slice.prefs });
    return true;
  },

  /**
   * #1026: a line about something that just came into the pack, with the closed bag it went into
   * named after the item ("You picked up 5× Bead of Nyanite Necklace (in your Bigger Green Bag).").
   * game.js pushActivity and toast ask it for every line; the same words get the same answer.
   */
  packArrivalNote(text, engine) {
    const t = String(text ?? '');
    if (!t) return t;
    const list = freshArrivals(engine).filter((a) => a.line === null || a.line === t);
    if (!list.length) return t;
    const { text: out, used } = noteArrivalLine(t, list, (cls) => itemNames(cls, engine));
    bindArrivals(used, t);
    return out;
  },

  /**
   * #1026: a gain's item ({ items } of a pushActivity gain) that went into a closed bag: the arrival,
   * bound to `line` (the gain's own words), or null.
   */
  packArrivalOf(cls, line, engine) {
    const c = String(cls || '');
    const t = String(line ?? '');
    const a = freshArrivals(engine).findLast((x) => x.cls === c && (x.line === null || x.line === t));
    if (!a) return null;
    bindArrivals([a], t);
    return { cls: a.cls, n: a.n, bags: a.bags.map((b) => ({ ...b })) };
  },

  /**
   * #1026: the closed bag the newest units of a class went into lately (its key), or '' (game.js packFlightTarget). W530: a
   * flight later than that (a Super Harvest's bonus, 4 s on) goes to a closed bag that holds the class, unless the pack row shows it.
   */
  packArrivalBag(cls) {
    const now = Date.now();
    const a = arrivals.findLast((x) => x.cls === String(cls || '') && now - x.at < ARRIVAL_NAME_MS);
    if (a?.bags?.length) return a.bags[a.bags.length - 1].key;
    const holds = (box) => (box?.slots || []).some((s) => s?.cls === cls && s.kind !== 'bag' && s.count > 0);
    if (!cls || !lastLayout || holds(lastLayout.pack) || holds(lastLayout.bags?.[slice.open])) return '';
    return Object.keys(lastLayout.bags || {}).findLast((key) => holds(lastLayout.bags[key])) || '';
  },

  /**
   * #317: how many units of a class sit in slots (the pack and its bags), not with the magic
   * rock; null for a class that takes no slot. A vendor sells only these (js/vendor.js opts.slotted).
   */
  packSlotted(classTsid, engine) {
    const cls = String(classTsid || '');
    if (!cls || !engine?.inv) return null;
    if (takesNoSlot(cls)) return null;
    return peekLayout(engine).slotted[cls] || 0;
  },

  /** Whether the pack draws its ribbon on a slot: a kept item, or a kept bag by its key (js/kept-items.js). */
  packKept(classTsid, key = '') {
    return key ? isKeptBag(slice.kept, key) : isKept(slice.kept, classTsid);
  },

  packRoom(classTsid, count, engine) {
    return roomFor(engine?.inv || {}, slice.prefs, String(classTsid || ''), count, opts());
  },

  /** #1456 (I523): overflow room with the magic rock for a vendor buy (unwrapped Gift Boxes only). */
  packVendorRockRoom(classTsid, count, engine) {
    return vendorRockAllowance(engine?.inv || {}, slice.prefs, String(classTsid || ''), count, opts());
  },

  packFullMessage(classTsid, kind = 'buy', engine) {
    return packFullMessage(engine?.inv || {}, slice.prefs, String(classTsid || ''), opts(), kind);
  },

  /** #1027: the new slots `count` more of a class fill (pack-slots.js slotsFilled; the vendor's Buy button). */
  packSlotsFilled(classTsid, count, engine) {
    return slotsFilled(engine?.inv || {}, slice.prefs, String(classTsid || ''), count, opts());
  },

  packMove(from, to, engine) {
    return doMove(engine, from, to);
  },

  /** I1409: what packMove would answer, and the bag it would go into by name ('' for the pack); nothing moves. */
  packMoveTry(from, to, engine) {
    if (!engine?.inv) return null;
    const key = to?.bag || to?.container || 'pack';
    const { ok, reason } = moveStack(engine.inv, slice.prefs, from, to, opts());
    return { ok, reason, bag: key === 'pack' ? '' : layoutPack(engine.inv, slice.prefs, opts()).bags[key]?.label || '', same: key === from?.container };
  },

  /**
   * I1670: what letting `count` of a class go over `to` would do, from outside the pack (a floor, a cabinet):
   * { ok, n, bag }, { ok: false, reason, bag } when that bag refuses it, or { any: true } for the pack's own rule
   * (js/ui/pack-aim.js lights the place and words the tag). contents: a bag's, with what it holds. Nothing moves.
   */
  packAimTry(cls, count, to, engine, contents = null) {
    if (!engine?.inv) return null;
    const res = seatStack(engine.inv, slice.prefs, to, String(cls || ''), count, opts());
    if (res.ok && contents?.length && !giveBag(engine.inv, slice.prefs, String(cls), contents.map((c) => ({ cls: c.classTsid || c.cls, count: c.count })), opts(), '', {}, Math.floor(Number(to.index))).ok) return { ok: false, any: true, reason: '', bag: '' };
    return { ok: res.ok, any: res.any === true, n: res.seated || 0, reason: res.reason || '', bag: res.bag || '' };
  },

  /** I1670: the next `n` of a class to come in take the place `to` (wait: how long they may take to come). */
  packAim(cls, n, to, engine, { wait = TAKE_SOON_MS } = {}) {
    if (!engine?.inv || !to) return false;
    // The pack as it is now is what they are counted from.
    reconcile(engine);
    const c = String(cls || '');
    aims = [...aims.filter((a) => a.cls !== c), { cls: c, n: Math.max(1, Math.floor(Number(n) || 1)), to: { ...to }, until: Date.now() + Math.max(0, Math.min(TAKE_WAIT_MS, Number(wait) || TAKE_SOON_MS)) }];
    return true;
  },

  /** I1670: nothing of that class is coming after all (its pick up was refused). */
  packAimOff(cls) {
    aims = aims.filter((a) => a.cls !== String(cls || ''));
  },

  /**
   * game.js renderPackPopover: the stack the menu is about, from its slot's place
   * ({ cls, container, index }); null forgets it. Returns { cls, container, index, count }
   * when that slot holds the class, else null (then the menu stays on the class as a whole).
   */
  packFocus(place, engine) {
    if (!place) {
      focus = null;
      return null;
    }
    const cls = String(place.cls || '');
    const container = String(place.container ?? '');
    const index = Math.floor(Number(place.index));
    if (!cls || !container || !Number.isFinite(index) || !engine?.inv) return null;
    const s = slotAt(reconcile(engine), { container, index });
    if (s?.cls !== cls) {
      if (focus?.cls === cls) focus = null;
      return null;
    }
    focus = { cls, container, index };
    return { ...focus, count: s.count };
  },

  /**
   * A verb on the focused stack (or the given place) is about to take n of its class: those n
   * come off that stack when they leave the inventory, now or when the server answers.
   */
  packTakeFrom(cls, n, engine, { place = null, wait = TAKE_SOON_MS, first = false } = {}) {
    const at = place || focus;
    const k = Math.floor(Number(n));
    if (!at || at.cls !== String(cls || '') || !(k > 0)) return false;
    const ms = Math.max(0, Math.min(TAKE_WAIT_MS, Number(wait) || TAKE_SOON_MS));
    const container = String(at.container);
    const index = Math.floor(Number(at.index));
    const until = Date.now() + ms;
    // #1928 / #2165: a single-unit slot (stackmax 1) can only give once; refresh its wait instead of
    // stacking duplicates, and promote any `once` entry (from packVerbOn) to an explicit take so a
    // subsequent packVerbOn or first-fall cleanup cannot wipe this reservation.
    if (stackMaxOf(at.cls, ITEM_CATALOG) === 1) {
      const idx = takes.findIndex((t) => t.cls === at.cls && t.container === container && t.index === index);
      if (idx >= 0) {
        const prev = takes[idx];
        const wasOnce = Boolean(prev.once);
        delete prev.once;
        prev.n = k;
        prev.until = wasOnce ? until : Math.max(prev.until, until);
        if (first && idx > 0) {
          takes.splice(idx, 1);
          takes.unshift(prev);
        }
        return true;
      }
    }
    const entry = { cls: at.cls, container, index, n: k, until };
    if (first) takes.unshift(entry);
    else takes.push(entry);
    return true;
  },

  /**
   * A verb was run on this stack (game.js: any row of its menu, Shift-click): the next fall of its
   * class comes off it first, up to all it holds, then the rest in slot order, whenever that fall
   * lands. Glitch's verbs ran on the itemstack clicked (main.js doVerb 2985-2991 finds it by
   * msg.itemstack_tsid; 3229-3242 caps the count at that stack's and splits it off), so of two
   * Gameshow Ticket stacks, Use one on the second used the second (Austin 2026-12-13: the first was
   * used, because the 1.5 s take had lapsed before the wheel paid). A newer verb on the class takes
   * the place of an older one. A class whose copies differ (js/tools.js: wear, words) is left to
   * its copy (packTakeUnit, the copy picks), so the slot and the copy that leave stay one.
   */
  packVerbOn(place, engine) {
    const cls = String(place?.cls || '');
    const container = String(place?.container ?? '');
    const index = Math.floor(Number(place?.index));
    if (!cls || !container || !Number.isFinite(index) || !engine?.inv || hasCopies(cls)) return false;
    const s = slotAt(reconcile(engine), { container, index });
    if (s?.cls !== cls || !(s.count > 0)) return false;
    takes = takes.filter((t) => !(t.once && t.cls === cls));
    takes.push({ cls, container, index, n: s.count, once: true, until: Date.now() + VERB_TAKE_MS });
    return true;
  },

  /** The stacks marked to give the next of their class that leave ({ cls, container, index, n }), for game.js's pack view. */
  packTakes() {
    const now = Date.now();
    const bags = leavingNow().filter((m) => m.drop).map(({ cls, key }) => ({ cls, bag: key, n: 1 }));
    return [...takes.filter((t) => t.until > now).map(({ cls, container, index, n }) => ({ cls, container, index, n })), ...bags];
  },

  /** #2165: snapshot/restore pending takes around an optimistic beforeShare mark in case sharedDrop declines. */
  packTakeSnapshot() {
    return takes.map((t) => ({ ...t }));
  },

  packTakeRestore(snap) {
    if (!Array.isArray(snap)) return false;
    takes = snap.map((t) => ({ ...t }));
    return true;
  },

  /**
   * A verb on one chosen tool (or jar) is about to take it: its stack, found by the tool's place
   * among the class's units in pack order (js/tools.js copies, pack-slots.js unitPlaces), gives
   * the n that leave, so the slot that empties is the chosen one and not the first in slot order
   * (Austin 2026-11-04: of two Tinkertools, the one in a bag was sold instead of the one picked).
   * Glitch's verbs named the itemstack they were used on (main.js doVerb, inc_stores.js storeSell).
   */
  packTakeUnit(cls, rank, n, engine, { wait = TAKE_SOON_MS, first = false } = {}) {
    const c = String(cls || '');
    const r = Math.floor(Number(rank));
    if (!c || !(r >= 0) || !engine?.inv) return false;
    const p = unitPlaces(reconcile(engine), c)[r];
    if (!p) return false;
    return bagsFeature.packTakeFrom(c, n, engine, { place: { cls: c, container: p.container, index: p.index }, wait, first });
  },

  /**
   * #1885: one unit of a class is about to leave the pack and come back by itself (a use, a race, a
   * battle): its bag and slot are kept until then. `rank`: which one, by its place among the class's
   * units in pack order (as packTakeUnit). `by`: the feature that will have it. Returns the id
   * packComesBack takes, or null (not in a slot, or not a thing with a slot to itself).
   */
  packGoesOut(by, cls, rank, engine) {
    const c = String(cls || '');
    if (!c || !engine?.inv || isBagClass(c) || stackMaxOf(c, ITEM_CATALOG) !== 1) return null;
    const p = unitPlaces(reconcile(engine), c)[Math.floor(Number(rank))];
    if (!p) return null;
    homes = homes.filter((h) => !(h.old && h.by === by && h.cls === c));
    let slot = p.index;
    if (bagPacking.get() !== BAG_PACKING_FIXED) {
      const out = homes.filter((h) => h.container === p.container).map((h) => h.slot).sort((a, b) => a - b);
      for (const s of out) if (s <= slot) slot += 1;
    }
    homeIds += 1;
    homes.push({ id: homeIds, by: String(by), cls: c, container: p.container, slot });
    return homeIds;
  },

  /**
   * #1885: the unit packGoesOut kept a slot for is back: called as the feature adds it to the
   * inventory (addItem stays the feature's own; this never changes a count), and the next look at
   * the pack puts it there. `id` null: after a reload, the oldest of that feature's of the class.
   */
  packComesBack(by, cls, id = null) {
    const c = String(cls || '');
    const taken = new Set(back.map((b) => b.home));
    const home = homes.find((h) => !taken.has(h) && h.by === by && h.cls === c && (id == null ? h.old : h.id === id)) || null;
    back.push({ cls: c, home });
    return Boolean(home);
  },

  /** I818: the bag (its key) of the slot packGoesOut kept under this id, or '' (the pack itself, or none kept). */
  packHomeBag(id) {
    const container = homes.find((h) => h.id === id)?.container || '';
    return container === 'pack' ? '' : container;
  },

  /** I818: how many of a class one bag holds now (0 when the bag is gone). */
  packCountInBag(key, cls, engine) {
    if (!engine?.inv || !cls) return 0;
    return unitPlaces(reconcile(engine), String(cls)).filter((p) => p.container === String(key || '')).length;
  },

  /** The stack the last menu of this class was about, with its count now ({ cls, container, index, count }), or null. */
  packFocused(cls, engine) {
    if (!focus || focus.cls !== String(cls || '') || !engine?.inv) return null;
    const s = slotAt(peekLayout(engine), focus);
    return s?.cls === focus.cls ? { ...focus, count: s.count } : null;
  },

  /**
   * A drop of a bag with things in it (game.js dropPackBag): the bag the player chose
   * leaves the pack with all it holds, as in the source (pack-slots.js takeBag).
   * Returns { ok, cls, contents: [{ cls, count, points?, tags? }], name?, sort?, sortNamed? }; the
   * inventory and the arrangement have changed (tools' wear goes with them in `points`, the bag's
   * name in `name`, its specialization in `sort`). An empty bag goes this way too when it has a
   * name or a sort, so they go down with it.
   */
  packTakeBag(key, engine) {
    if (!engine?.inv) return { ok: false, reason: 'missing' };
    const o = opts();
    const layout = layoutPack(engine.inv, slice.prefs, o);
    const res = takeBag(engine.inv, slice.prefs, key, o);
    if (!res.ok) return res;
    const contents = res.contents.map((c) => ({ ...c }));
    if (engine.toolState) {
      // Each content's real slot: with Fixed slots an empty one may sit before it (takeBag leaves those out).
      const slots = layout.bags[String(key)].slots.flatMap((s, i) => (s.kind === 'stack' ? [i] : []));
      for (const cls of new Set(contents.map((c) => c.cls))) {
        if (!TOOL_CONDITION_CATALOG[cls]) continue;
        const places = unitPlaces(layout, cls);
        const ranks = [];
        const per = [];
        contents.forEach((c, j) => {
          if (c.cls !== cls) return;
          const mine = [];
          places.forEach((pl, r) => { if (pl.container === String(key) && pl.index === slots[j]) mine.push(r); });
          ranks.push(...mine);
          per.push([c, mine.length]);
        });
        const points = pickToolCopies(engine.toolState, cls, ranks);
        let at = 0;
        for (const [c, n] of per) {
          c.points = points.slice(at, at + n);
          // A copy's own words go with it (a script's destination, a Cubimal's name).
          const words = points.tags?.slice(at, at + n);
          if (words?.some((t) => t != null)) c.tags = words;
          at += n;
        }
      }
    }
    removeItem(engine.inv, res.cls, 1);
    for (const c of contents) removeItem(engine.inv, c.cls, c.count);
    slice.prefs = normalizePrefs(res.prefs);
    forgetHomes((k) => k !== String(key));
    focus = null;
    takes = [];
    if (slice.open === String(key)) slice.open = '';
    engine.setData?.('packLast', `bag_out:${res.cls}:${contents.length}`);
    return { ok: true, cls: res.cls, contents, ...(res.name ? { name: res.name } : {}), ...bagKeep(res.cls, res) };
  },

  /**
   * R76 (#1086): the bag the player chose (an empty bag's drop, shared or not; a sale, gift, letter or
   * store) is the one that goes when its class's count comes down, now or when the server answers:
   * it is marked to leave (layoutPack bagsLeave); a drop's (`{ drop: true }`) slot is held until then.
   * Returns false for a key that is no bag of the pack.
   */
  packBagLeaves(key, _engine, { drop = false } = {}) {
    const k = String(key || '');
    const row = slice.prefs.bags.find((b) => b.key === k);
    if (!row) return false;
    leaving = leavingNow().filter((m) => m.key !== k);
    leaving.push({ key: k, cls: row.cls, until: Date.now() + BAG_LEAVE_MS, drop: drop === true });
    if (drop && slice.open === k) slice.open = '';
    return true;
  },

  /**
   * R76 (#1086): the bag `key` has just left by its own name (a drop the server answered for that
   * bag: drops-mp-feature apply took one of its class out of the inventory a moment ago). Its row goes
   * with it, so no other bag of its class can be the one that leaves. Only an empty bag goes this way
   * (a bag that holds something leaves through packTakeBag); a row already gone, or a count that did
   * not come down, changes nothing. Returns true when the row went.
   */
  packBagGoes(key, engine) {
    const k = String(key || '');
    const row = slice.prefs.bags.find((b) => b.key === k);
    leaving = leaving.filter((m) => m.key !== k);
    if (!row || !engine?.inv) return false;
    if ((slice.prefs.place[k] || []).some(Boolean)) return false;
    const rows = slice.prefs.bags.filter((b) => b.cls === row.cls).length;
    if (rows <= (Number(engine.inv[row.cls]) || 0)) return false;
    slice.prefs = bagGone(slice.prefs, k);
    forgetHomes((x) => x !== k);
    if (slice.open === k) slice.open = '';
    return true;
  },

  /** A bag marked to leave stays after all (its drop was refused or given up). */
  packBagStays(key) {
    const k = String(key || '');
    const was = leaving.length;
    leaving = leaving.filter((m) => m.key !== k);
    if (leaving.length !== was) engineRef?.refreshPack?.();
    return true;
  },

  /** Whether the bag is on its way out (a drop waiting for its answer): it can't be dropped again. */
  packBagLeaving(key) {
    const k = String(key || '');
    return Boolean(k) && leavingNow().some((m) => m.key === k && m.drop);
  },

  /**
   * A vendor sale of a bag class (game.js vendorSellOpts; report #79, Austin 2026-11-11: "Refuse:
   * empty it first"): how many of its bags can go, only empty ones (0 when `chosen`, the bag dragged
   * or whose menu sold it, holds something), with the empty ones (the chosen one last) arranged to
   * be the ones that leave (pack-slots.js saleBags). null for a class that is not a bag.
   */
  packSaleBags(cls, engine, chosen = '') {
    if (!engine?.inv) return null;
    reconcile(engine);
    const res = saleBags(engine.inv, slice.prefs, String(cls || ''), opts(), chosen);
    if (!res) return null;
    slice.prefs = normalizePrefs(res.prefs);
    return res.empty;
  },

  /** Whether a dropped bag with these contents fits back in the pack now (pick up). */
  packBagRoom(cls, contents, engine) {
    return giveBag(engine?.inv || {}, slice.prefs, String(cls || ''), (contents || []).map((c) => ({ cls: c.classTsid || c.cls, count: c.count })), opts()).ok;
  },

  /**
   * #868: things made inside a bag (its own createItem: the Greeter Badge's Top up). Each row tops
   * up that bag's stacks of its class and takes its empty slots (pack-slots.js fillBag); the rest
   * arrives as anything does. Rows are added to the inventory here, except `{ add: false }` rows,
   * which the caller adds itself before the pack is next looked at (a carried note). key: the bag's
   * key (packBagCounts). Returns { ok, placed } or { ok: false, reason }.
   */
  packFillBag(key, list, engine) {
    if (!engine?.inv) return { ok: false, reason: 'missing' };
    const rows = (list || []).map((r) => ({ cls: String(r?.cls || ''), count: Math.floor(Number(r?.count ?? r?.n) || 0), add: r?.add !== false })).filter((r) => r.cls && r.count > 0);
    const res = fillBag(engine.inv, slice.prefs, String(key || ''), rows, opts());
    if (!res.ok) return res;
    slice.prefs = normalizePrefs(res.prefs);
    focus = null;
    for (const r of rows) if (r.add) addItem(engine.inv, r.cls, r.count);
    return { ok: true, placed: res.placed };
  },

  /**
   * A pick up of a bag with things in it (or with a name): the bag comes back with them inside
   * (pack-slots.js giveBag), its tools keep their wear and it keeps its name and sort (`keep`:
   * { sort, sortNamed } as packTakeBag gave them). Returns { ok, key } or
   * { ok: false, reason: 'full' }; on ok the inventory holds the bag and its contents.
   */
  packGiveBag(cls, contents, engine, name = '', keep = {}) {
    if (!engine?.inv) return { ok: false, reason: 'missing' };
    const o = opts();
    const list = (contents || []).map((c) => ({ cls: c.classTsid || c.cls, count: c.count, points: c.points, tags: c.tags })).filter((c) => c.cls && c.count > 0);
    const aim = aims.find((a) => a.cls === String(cls || '') && a.until > Date.now() && a.to.container === 'pack');
    aims = aims.filter((a) => a !== aim);
    const res = giveBag(engine.inv, slice.prefs, String(cls || ''), list, o, cleanBagName(name), keep || {}, aim ? Math.floor(Number(aim.to.index)) : null);
    if (!res.ok) return res;
    addItem(engine.inv, String(cls), 1);
    for (const c of list) addItem(engine.inv, c.cls, c.count);
    slice.prefs = normalizePrefs(res.prefs);
    focus = null;
    takes = [];
    if (engine.toolState) {
      const layout = layoutPack(engine.inv, slice.prefs, o);
      const box = layout.bags[res.key];
      for (const tcls of new Set(list.map((c) => c.cls))) {
        if (!TOOL_CONDITION_CATALOG[tcls] || !box) continue;
        const places = unitPlaces(layout, tcls);
        const ranks = [];
        const points = [];
        const words = [];
        // The contents went in in order, so the bag's j-th slot is the j-th content (a swallowed stack comes last).
        list.forEach((c, j) => {
          if (c.cls !== tcls) return;
          let k = 0;
          places.forEach((pl, r) => {
            if (pl.container !== res.key || pl.index !== j) return;
            ranks.push(r);
            points.push(Array.isArray(c.points) ? (c.points[k] ?? null) : null);
            words.push(Array.isArray(c.tags) ? (c.tags[k] ?? null) : null);
            k += 1;
          });
        });
        if (ranks.length) placeToolCopies(engine.toolState, tcls, ranks, points, words);
      }
      // Its tools are already in their places: the next look must not place them again (placeArrivals).
      if (lastLayout) lastLayout = layout;
    }
    engine.setData?.('packLast', `bag_in:${cls}:${list.length}`);
    return { ok: true, key: res.key };
  },

  packOpenBag() {
    return slice.open || '';
  },

  /** game.js renderPackPopover: the bag the menu is about (its key), or null when the menu is not a bag's. */
  packBagMenu(key) {
    menuBag = key ? String(key) : '';
    return menuBag;
  },

  /** The bag whose menu is open (its key), or '': home-storage-feature's Put in <cabinet> moves that one (#108). */
  packMenuBagKey() {
    return menuBag;
  },

  /** A bag's shown name and its class's ({ key, cls, label, name, className }) for a menu title, or null. */
  packBagInfo(key, engine) {
    const box = engine?.inv ? peekLayout(engine).bags[String(key || '')] : null;
    return box ? { key: box.key, cls: box.cls, label: box.label, name: box.name || '', className: box.className } : null;
  },

  /** The first bag of a class in the pack ({ key, cls, label, name, className }), or null. */
  packFirstBag(cls, engine) {
    if (!engine?.inv) return null;
    const key = firstBagKey(peekLayout(engine), String(cls || ''));
    return key ? bagsFeature.packBagInfo(key, engine) : null;
  },

  /**
   * What one bag of a class holds ({ key, counts: { cls: n } }): the bag whose menu is open, else
   * the first of its class; null with none. A verb on a bag that reads its own contents (doShake's
   * this.countItemClass, bag_elemental_pouch.js 669-690) asks here.
   */
  packBagCounts(cls, engine) {
    if (!engine?.inv) return null;
    const layout = peekLayout(engine);
    // A read, not a move: the menu's bag, else the first of its class (a badge's top-up has no menu).
    const key = bagKeyFor(layout, String(cls || '')) || firstBagKey(layout, String(cls || ''));
    if (!key) return null;
    const counts = {};
    for (const s of layout.bags[key].slots) if (s.kind === 'stack') counts[s.cls] = (counts[s.cls] || 0) + s.count;
    return { key, counts };
  },

  /** Rename the first bag of a class (the Elemental Pouch's one-name saves, its QA). renameBag's result, or null with none. */
  packRenameFirst(cls, value, engine) {
    const first = bagsFeature.packFirstBag(cls, engine);
    return first ? applyBagName(engine, first.key, value) : null;
  },

  /** A dropped bag's Rename (game.js runs the ground verb here). True when handled. value (tests): the answer, no box. */
  bagRenameGround(target, engine, value) {
    const record = droppedRecord(target, engine);
    if (!record) return null;
    if (value !== undefined) return renameDroppedBag(target, engine, value);
    // verbs.rename 515: the box shows user_name, a sort's name included (as in the pack).
    askBagName(record.name || (record.sortNamed ? sortName(record.sort) : ''), (value) => renameDroppedBag(target, engine, value));
    return true;
  },

  packToggleBag(key, engine) {
    const k = String(key || '');
    slice.open = slice.open === k ? '' : k;
    engine?.setData?.('packBagOpen', slice.open);
    return slice.open;
  },

  /** takeable.js:48: the pick up verb is disabled when nothing of the stack fits; a dropped bag of one's own has Rename. */
  decorateVerbs(target, verbs, engine) {
    if (!Array.isArray(verbs)) return null;
    let out = null;
    // verbs.rename ok_states in_location: a bag the player put down can be renamed where it lies.
    if (droppedRecord(target, engine) && !verbs.some((v) => v?.id === 'rename')) {
      out = [...verbs, { id: 'rename', label: BAG_RENAME_COPY.label.toLowerCase(), sort: BAG_RENAME_COPY.sortOn, tooltip: BAG_RENAME_COPY.tooltip, enabled: true, reason: '', energy: 0 }];
    }
    // #870 (ours): look inside a bag of your own on the ground without picking it up.
    if (ownDroppedBag(target, engine) && !(out || verbs).some((v) => v?.id === BAG_LOOK_VERB)) {
      out = [...(out || verbs), { id: BAG_LOOK_VERB, label: BAG_LOOK_TEXT.verb, sort: BAG_LOOK_SORT, tooltip: BAG_LOOK_TEXT.tooltip, enabled: true, reason: '', energy: 0, durationMs: 0 }];
    }
    return pickupRoom(target, out || verbs, engine) || out;
  },

  /** #870: Look inside on a dropped bag of one's own opens the list (read only). */
  runVerbOverride(target, verbId, engine) {
    if (verbId !== BAG_LOOK_VERB) return null;
    const view = groundBagLook(target, engine);
    if (!view) return null;
    openListDialog({ ...view, onClose: () => engine?.setData?.('bagLook', '') });
    engine?.setData?.('bagLook', `ground:${target.state.classTsid}:${view.rows.length}`);
    engine?.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
    return true;
  },

  packVerbs(classTsid, engine) {
    const cls = String(classTsid || '');
    if (cls && isBagClass(cls) && engine?.inv) {
      const layout = peekLayout(engine);
      const out = sortVerbs(engine, cls, layout);
      // verbs.rename (sort_on 67): always enabled for a bag in the pack.
      if (canRenameBag(cls)) out.push({ id: 'bags_rename', label: BAG_RENAME_COPY.label, enabled: true, reason: '', tooltip: BAG_RENAME_COPY.tooltip });
      // #1771: an empty Greeter Badge may hang on the Key Ring (js/key-ring.js).
      if (keyRingPack(engine)?.takes(cls)) {
        const box = Object.values(layout.bags).find((b) => b.cls === cls);
        if (box) out.push({ id: 'bags_ring', sortGroup: 'put', label: KEY_RING_TEXT.putAway, enabled: !box.used, reason: box.used ? KEY_RING_TEXT.badgeFull : '', tooltip: KEY_RING_TEXT.putAwayTip });
      }
      const mine = bagKeyFor(layout, cls);
      if (mine) out.push(keepVerb(isKeptBag(slice.kept, mine), true));
      return out.length ? out : null;
    }
    if (!cls || isBagClass(cls) || !engine?.inv) return null;
    const layout = peekLayout(engine);
    if (!layout.slotted?.[cls]) return null;
    const places = focusedPlaces(layout, cls);
    if (!places.length) return null;
    const out = [];
    const inPack = places.some((p) => p.container === 'pack');
    // The Key Ring takes a door key or a ticket out of its slot (js/key-ring.js).
    if (keyRingPack(engine)?.takes(cls)) out.push({ id: 'bags_ring', sortGroup: 'put', label: KEY_RING_TEXT.putAway, enabled: true, reason: '', tooltip: KEY_RING_TEXT.putAwayTip });
    // #2050: a stack in a bag goes straight to another bag too, not only out to the pack first (a full pack had no way).
    // Each bag's button names its fill, so two Bigger Bags read apart. Our own menu (Glitch had drag
    // only, PackDisplayManager.as 725). #829 (Austin 2026-11-30): a bag that takes only one kind
    // (a Spice Rack, a toolbox: holds is not 'any') comes first whenever the item fits it, then the
    // bags with room. Every bag that can take it is offered, on the second level of one row, "Put in…"
    // (Austin 2026-12-28; before, the first three had rows of their own). A single bag is named on the row itself.
    const rows = putInRows(layout, cls, inPack ? '' : onlyBagOf(places));
    out.push(...(rows.length > 1 ? [{ ...putInRow(rows), sortGroup: 'put' }] : rows.map(({ bag, ...row }) => ({ ...row, sortGroup: 'put' }))));
    for (const p of places) {
      if (p.container === 'pack' || out.some((v) => v.id === `bags_take:${p.container}`)) continue;
      const box = layout.bags[p.container];
      const full = layout.free <= 0;
      out.push({ id: `bags_take:${p.container}`, sortGroup: 'put', label: `Take out of ${box.label}`, enabled: !full, reason: full ? TAKE_OUT_FULL(box.label) : '', tooltip: PACK_COPY.moveHere });
    }
    out.push(keepVerb(isKept(slice.kept, cls), false, (Number(engine.inv[cls]) || 0) > 1 ? itemName(cls, 2) : ''));
    return out;
  },

  runPackVerb(classTsid, verbId, engine) {
    if (verbId === 'bags_rename') {
      const cls = String(classTsid || '');
      if (!isBagClass(cls) || !engine?.inv) return false;
      const layout = layoutPack(engine.inv, slice.prefs, opts());
      const key = bagKeyFor(layout, cls);
      noteBagAction({ act: 'rename', cls, key: menuBag || '', used: layout.bags[key]?.used ?? null, slots: layout.bags[key]?.capacity ?? null, how: key ? 'exact' : 'refused' });
      if (!key) {
        engine.toast?.(BAG_NOT_FOUND);
        return true;
      }
      // verbs.rename 515: the box shows user_name, a sort's name included.
      const box = layout.bags[key];
      askBagName(box.name || (box.sortNamed ? sortName(box.sort) : ''), (value) => applyBagName(engine, key, value));
      return true;
    }
    if (verbId === KEEP_VERB) {
      const cls = String(classTsid || '');
      const key = isBagClass(cls) ? bagKeyFor(layoutPack(engine.inv, slice.prefs, opts()), cls) : '';
      if (isBagClass(cls) && !key) return true;
      const on = key ? !isKeptBag(slice.kept, key) : !isKept(slice.kept, cls);
      const bags = { ...slice.kept.bags };
      if (key && on) bags[key] = cls;
      else if (key) delete bags[key];
      slice.kept = normalizeKept({ cls: key ? slice.kept.cls : on ? [...slice.kept.cls, cls] : slice.kept.cls.filter((c) => c !== cls), bags });
      engine.setData?.('packKept', [...slice.kept.cls, ...Object.keys(slice.kept.bags)].join(','));
      engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
      engine.save?.();
      engine.updateHud?.();
      return true;
    }
    if (verbId === 'bags_ring') {
      const cls = String(classTsid || '');
      const place = isBagClass(cls) ? null : focusedPlaces(layoutPack(engine.inv, slice.prefs, opts()), cls)[0];
      const res = place || isBagClass(cls) ? bagsFeature.packRingPut(cls, place, engine) : { ok: false };
      engine.playSound?.(res.ok ? 'CLICK_SUCCESS' : 'CLICK_FAILURE', { volume: 0.45 });
      if (res.ok) engine.toast?.(KEY_RING_TEXT.hungUp(nameOf(cls, res.moved)), 2400);
      return true;
    }
    if (/^bags_(sort:[a-z_]+|magic_sort|stack_up)$/.test(String(verbId || ''))) return runSortVerb(engine, String(classTsid || ''), String(verbId));
    const m = /^bags_(put|take):([a-zA-Z0-9_]+)$/.exec(String(verbId || ''));
    if (!m) return false;
    const layout = layoutPack(engine.inv, slice.prefs, opts());
    const places = focusedPlaces(layout, String(classTsid || ''));
    const from = m[1] === 'put'
      ? [...places].reverse().find((p) => p.container === 'pack') || [...places].reverse().find((p) => p.container !== m[2])
      : [...places].reverse().find((p) => p.container === m[2]);
    if (!from) return true;
    const result = doMove(engine, from, m[1] === 'put' ? { bag: m[2] } : { container: 'pack' });
    if (!result.ok && result.reason) engine.toast?.(result.reason, 3000);
    engine.playSound?.(result.ok ? 'CLICK_SUCCESS' : 'CLICK_FAILURE', { volume: 0.45 });
    engine.updateHud?.();
    return true;
  },

  save() {
    return { v: 1, prefs: slice.prefs, rock: slice.rock, open: slice.open, migrated: slice.migrated, ...(slice.kept.cls.length || Object.keys(slice.kept.bags).length ? { kept: slice.kept } : {}), ...(slice.starter ? { starter: slice.starter } : {}), ...(homes.length ? { out: homes.map(({ by, cls, container, slot }) => ({ by, cls, container, slot })) } : {}), ...(bagPacking.get() === BAG_PACKING_FIXED ? { packing: BAG_PACKING_FIXED } : {}) };
  },

  restore(saved) {
    slice = fresh();
    lastLayout = null;
    peekCache = null;
    arrivals = [];
    named = [];
    focus = null;
    takes = [];
    leaving = [];
    homes = [];
    back = [];
    aims = [];
    menuBag = '';
    starterAsked = false;
    // Bag packing is the player's, kept in this slice: a save without it is Pack tightly (the default).
    bagPacking.load(parseBagPacking(saved?.packing));
    if (!saved || typeof saved !== 'object') return;
    slice.prefs = normalizePrefs(saved.prefs);
    slice.rock = cleanRock(saved.rock);
    slice.kept = normalizeKept(saved.kept);
    homes = cleanHomes(saved.out);
    slice.open = typeof saved.open === 'string' ? saved.open.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40) : '';
    slice.migrated = saved.migrated === true;
    slice.starter = STARTER_DONE.has(saved.starter) ? saved.starter : '';
  },
};
