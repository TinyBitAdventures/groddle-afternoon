/**
 * #1055 (Austin 2026-12-07, report #1055: "Yes, as Glitch" and "Yes, sellable"): a Storage Display Box
 * keeps each copy whole, the way the pack does (js/whole-stack.js STACK_FIELDS: its points and its words),
 * so a copy that goes from the pack into a box and back, or to a buyer, is the same copy. Glitch's box held
 * the item itself (bag_furniture_sdb.js deposit 718-802 addItemStack, sellItem 1215-1219), so a named
 * Cubimal kept its name and battle level (npc_cubimal_chick.js user_name, instance props level and xp),
 * a note its words, a Teleportation Script its destination. Root R63: a box used to copy only the count
 * (and, since #922, each tool's wear).
 *
 * The one model, read by every path between the pack and a box (features/home-storage-feature.js in
 * play, features/homes-feature.js in Decoration Mode) and on to a buyer (the site's
 * src/LedgerBoxes.php, the realtime server's home_boxes.go):
 *  - points: each copy's own wear, uses, charges or contents (js/tools.js copies), for every class the
 *    pack keeps copies of (js/home-decor.js displayKeepsCopies);
 *  - tags: each copy's own words (js/tools.js copyTagKind; js/home-decor.js displayKeepsWords), from
 *    js/tools.js row.tags, or, for a Piggy Plop, the pack's Plops (features/animal-husbandry-feature.js
 *    packCopyWordsLeaving / packCopyWordsArrived);
 *  - what a copy keeps that is neither (a baby animal's feeding, a Fortune Cookie's note, a Fortune, a
 *    Hog-tied Piggy's escape timer: js/home-decor.js DISPLAY_LOSES) is not carried, so a box refuses
 *    those copies and says why (the feature keeping it answers `boxLosesOwn`).
 * Copies leave the pack last-first (the count going down takes the last ones) except Plops, whose
 * first go; copies coming back are the newest.
 */

import { TOOL_CONDITION_CATALOG, cleanCopyTag, copyTagKind, copyTags, lastCopyPoints, pickToolCopies, receiveToolCopies, setCopyTag } from './tools.js?v=ddaa9618';
import { countItem } from './inventory.js?v=a765eb41';
import { DISPLAY_LOSES, displayKeepsCopies, displayKeepsWords } from './home-decor.js?v=41cfc77d';

/**
 * #1055: what the `n` copies of a class about to go in a box keep of their own that a box cannot
 * (js/home-decor.js DISPLAY_LOSES), '' for nothing: the feature that keeps it answers (`boxLosesOwn`).
 */
export function boxLoses(engine, cls, n = 1) {
  if (!DISPLAY_LOSES[cls]) return '';
  return engine?.query?.('boxLosesOwn', cls, Math.max(1, Math.floor(Number(n) || 1)), engine) === true ? DISPLAY_LOSES[cls] : '';
}

/**
 * #922: the wear of the `n` copies of a class about to leave the pack (the last ones), for a box; [] for
 * a class a box keeps no copies of. #1055: and their words (`tags`, null when none has any): a tool's
 * from js/tools.js, a Plop's seeds from the pack's Plops (the first ones: the count going down takes those).
 */
export function leavingStack(engine, cls, n) {
  const points = displayKeepsCopies(cls) && engine.toolState ? lastCopyPoints(engine.toolState, cls, n) : [];
  let tags = null;
  if (displayKeepsWords(cls)) {
    if (TOOL_CONDITION_CATALOG[cls]) tags = engine.toolState ? copyTags(engine.toolState, cls).slice(-Math.max(0, n)) : null;
    else tags = engine.query?.('packCopyWordsLeaving', cls, n, engine) || null;
  }
  return { points, tags: Array.isArray(tags) && tags.some((t) => t != null) ? tags : null };
}

/**
 * #922: copies that came back into the pack from my own box keep their own wear (the newest ones: the
 * count went up first). #1055: and their words, as the box kept them (the pack's own, never cleaned:
 * a note keeps its writer and where it came from).
 */
export function ownCopiesBack(engine, cls, points, tags = null) {
  const words = Array.isArray(tags) && tags.some((t) => t != null) ? tags : null;
  if (TOOL_CONDITION_CATALOG[cls] && engine.toolState) {
    const k = Math.max(Array.isArray(points) ? points.length : 0, words ? words.length : 0);
    if (k) receiveToolCopies(engine.toolState, cls, Array.from({ length: k }, (_, i) => ({ r: points?.[i] ?? null })));
    if (words && copyTagKind(cls)) {
      const held = countItem(engine.inv, cls);
      words.forEach((t, i) => setCopyTag(engine.toolState, cls, held - words.length + i, t ?? null));
    }
    return;
  }
  if (words) engine.query?.('packCopyWordsArrived', cls, words, engine);
}

/**
 * #922: copies that came from another player's box keep the wear the store showed. #1055: and their
 * words, as the site handed them on (checked again here: js/tools.js arrivedCopyTag; a note's writer
 * named by the site).
 */
export function arrivedCopies(engine, cls, points, tags = null) {
  const words = Array.isArray(tags) && tags.some((t) => t != null) ? tags : null;
  if (TOOL_CONDITION_CATALOG[cls] && engine.toolState) {
    const k = Math.max(Array.isArray(points) ? points.length : 0, words ? words.length : 0);
    if (k) receiveToolCopies(engine.toolState, cls, Array.from({ length: k }, (_, i) => ({ r: points?.[i] ?? null, t: words?.[i] ?? null })));
    return;
  }
  if (words) engine.query?.('packCopyWordsArrived', cls, words.map((t) => cleanCopyTag(cls, t)), engine);
}

/**
 * #1055: the copies a sale took that I had taken back out of the box meanwhile (`words`, as the box
 * kept them): those very copies leave the pack, not others of their class, so no copy is both mine
 * and the buyer's. Moves them last (js/tools.js pickToolCopies); the count going down takes them.
 */
export function soldCopiesLeaveLast(engine, cls, words) {
  if (!TOOL_CONDITION_CATALOG[cls] || !engine.toolState || !Array.isArray(words) || !words.length) return;
  const held = copyTags(engine.toolState, cls);
  const ranks = [];
  for (const t of words) {
    const at = held.findIndex((h, i) => !ranks.includes(i) && h != null && JSON.stringify(h) === JSON.stringify(t));
    if (at >= 0) ranks.push(at);
  }
  if (ranks.length) pickToolCopies(engine.toolState, cls, ranks);
}
