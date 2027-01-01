/**
 * Keep this (idea I881, ours, Austin 2026-12-28): a mark that stops a treasured thing being sold, donated, auctioned,
 * traded, given, mailed or dropped by one wrong click (a player's Musicblock went to a shrine that day). Eating it,
 * using it, making things with it and handing it to a quest that asks for it all still work.
 *
 * - An item is kept by its kind: every one of it you carry, whichever slot or bag it is in, so the mark goes along
 *   when it moves. A bag is kept as itself, with all that is in it.
 * - What you carry of a kind both in a kept bag and outside one: the ones outside may go, and the pack takes those
 *   first (js/pack-slots.js opts.keptBags).
 * - The bags feature keeps the marks in the save (features/bags-feature.js) and answers here for everything that
 *   takes things out of the pack. The site and the server know nothing of it: it guards your own hand, no one else's.
 */
import { isBagClass, unitPlaces } from './pack-slots.js?v=faee49b7';

export const KEPT_TEXT = Object.freeze({
  keep: 'Keep this',
  /** Austin 2027-01-01 (#2306, jinya): with more than one of it, the row says it marks them all. */
  keepAll: (plural) => `Keep all ${plural}`,
  bag: 'Keep this bag',
  tipOn: "Keeping all copies of this item across every bag. None can be sold, donated, traded, given or dropped until you turn this off. Eating and using still work.",
  tipOff: "Keeps all copies of this item across every bag from being sold, donated, traded, given or dropped by mistake. Eating and using still work.",
  tipBagOff: 'Stops only this bag, and what is inside it, from being sold, donated, traded, given or dropped by mistake.',
  tipBagOn: "Only this bag and what is inside it can't be sold, donated, traded, given or dropped until you turn this off.",
  why: 'You are keeping all copies of this item. Turn Keep off in its menu first.',
  whyIn: 'It is in a bag you are keeping. Take it out first.',
  whySome: (n) => `You are keeping the rest: only ${n} can go.`,
  whyBag: 'You are keeping this bag. Turn off Keep this bag in its menu first.',
  whyHolds: 'There is something in this bag you are keeping. Take it out first.',
});

const MAX = 400;
const KEY = /^[A-Za-z0-9_]{1,80}$/;

/** The marks as the save has them: { cls: [item classes], bags: { key: class } }. */
export function normalizeKept(raw) {
  const cls = [...new Set((Array.isArray(raw?.cls) ? raw.cls : []).map(String).filter((c) => KEY.test(c) && !isBagClass(c)))].slice(0, MAX);
  const bags = {};
  for (const [k, c] of Object.entries(raw?.bags && typeof raw.bags === 'object' ? raw.bags : {}).slice(0, 64)) {
    if (KEY.test(k) && isBagClass(c)) bags[k] = String(c);
  }
  return { cls, bags };
}

export const isKept = (kept, cls) => Boolean(kept?.cls?.includes(String(cls)));
export const isKeptBag = (kept, key) => Boolean(key && kept?.bags && Object.hasOwn(kept.bags, key));

/** Marks of bags that are gone are dropped, so a new bag never starts out kept. Returns `kept` itself when nothing changed. */
export function pruneKept(kept, rows) {
  const here = new Map((rows || []).map((b) => [b.key, b.cls]));
  const gone = Object.keys(kept.bags).filter((k) => here.get(k) !== kept.bags[k]);
  if (!gone.length) return kept;
  return { cls: kept.cls, bags: Object.fromEntries(Object.entries(kept.bags).filter(([k]) => !gone.includes(k))) };
}

/** Why the bag `key` may not go, or ''. */
export function keptBagWhy(kept, layout, key) {
  if (isKeptBag(kept, key)) return KEPT_TEXT.whyBag;
  return (layout?.bags?.[key]?.slots || []).some((s) => s?.kind === 'stack' && isKept(kept, s.cls)) ? KEPT_TEXT.whyHolds : '';
}

/**
 * PURE: the ordered unit ranks (`0 .. places.length - 1`) of `cls` that sit outside any kept bag.
 * Returns `[]` when `cls` itself is kept or nothing is held.
 */
export function keptFreeCopies(kept, layout, inv, cls) {
  const c = String(cls || '');
  const have = Math.max(0, Math.floor(Number(inv?.[c]) || 0));
  if (!have || isKept(kept, c)) return [];
  const places = unitPlaces(layout, c);
  const out = [];
  for (let i = 0; i < places.length; i += 1) {
    if (!isKeptBag(kept, places[i]?.container)) out.push(i);
  }
  return out;
}

/**
 * PURE: how many of `cls` may leave the pack. `copy`: the one meant, of a kind whose copies differ (a tool, a named
 * Cubimal), or `copies` a choice of them. Without one, such a kind gives none while any of it is in a kept bag: which
 * one would leave is not said. `hasCopies(cls)`: its copies differ.
 */
export function keptFree(kept, layout, inv, cls, { copy = null, copies = null, container = '', hasCopies = () => false } = {}) {
  const c = String(cls || '');
  const have = Math.max(0, Math.floor(Number(inv?.[c]) || 0));
  if (!have || (!kept?.cls?.length && !Object.keys(kept?.bags || {}).length)) return have;
  if (isBagClass(c)) return Math.max(0, have - Object.keys(layout?.bags || {}).filter((k) => layout.bags[k].cls === c && keptBagWhy(kept, layout, k)).length);
  if (isKept(kept, c)) return 0;
  if (container && isKeptBag(kept, container)) return 0;
  const places = unitPlaces(layout, c);
  const inKept = places.filter((p) => isKeptBag(kept, p.container)).length;
  if (!inKept) return have;
  if (hasCopies(c)) {
    const list = Array.isArray(copies) ? copies : Number.isInteger(copy) ? [copy] : [];
    return list.filter((i) => !isKeptBag(kept, places[i]?.container)).length;
  }
  return have - inKept;
}

/** PURE: why `n` of `cls` may not leave the pack, or ''. `bag`: the bag meant, of a bag's kind. */
export function keptReason(kept, layout, inv, cls, { n = 1, bag = '', ...what } = {}) {
  const c = String(cls || '');
  if (isBagClass(c) && bag && layout?.bags?.[bag]) return keptBagWhy(kept, layout, bag);
  const free = keptFree(kept, layout, inv, c, what);
  if (free >= Math.max(1, Math.floor(Number(n) || 1)) || !(Number(inv?.[c]) > 0)) return '';
  if (isBagClass(c)) return KEPT_TEXT.whyBag;
  if (isKept(kept, c)) return KEPT_TEXT.why;
  return free > 0 ? KEPT_TEXT.whySome(free) : KEPT_TEXT.whyIn;
}

/** The item menu's verbs that send a thing away, greyed on one you are keeping (game.js renderPackPopover). */
export const LEAVING_VERB = /^(gift_give_to|auctions_sell|trade_add|cubimal-free|donate:.*)$/;

/** The pack's keeper (the bags feature), or null where there is none (tests, tools): then nothing is kept. */
let keeper = null;
export function setKeeper(k) { keeper = k; }

/** Why `cls` may not leave the pack now, or '' (keptReason's options). Every way out of the pack asks this. */
export function keptWhy(cls, what) { return keeper ? keeper.why(cls, what) : ''; }

/** The pack without what may not leave it: `inv` itself where nothing is kept, else a copy with each class's count cut (`copies`: { class: the copy meant }). */
export function keptGives(inv, copies = {}) { return keeper?.gives ? keeper.gives(inv, copies) : inv; }

/** How many of `cls` may leave the pack now; Infinity where nobody keeps anything. */
export function keptLeaves(cls, what) { return keeper ? keeper.free(cls, what) : Infinity; }

/** Ordered unkept copy ranks of `cls` (`0 .. places.length - 1`), or null when no keeper is installed. */
export function keptCopies(cls) { return keeper?.copies ? keeper.copies(cls) : null; }
