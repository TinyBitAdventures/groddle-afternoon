/**
 * The pack menu's order. I1617 (Austin 2027-01-01; before, Drop closed the card, his December
 * choice): what the thing is for, then letting go of it (Give to…, Drop), then where you keep it
 * (Put in, Keep this), then looking things up (Find Sellers, the chat link, Show recipes), and
 * Sell last. The first part sorts as report #1263 set it: by the source verb's sort_on and
 * then the label, as the 2012 client sorted an itemstack's menu (glitch-client
 * InteractionMenuController.as 1716: A.sortOn(['is_admin', 'enabled', 'sort_on', 'label'])).
 * Before, the order was the code path's (the item's own use row first, then each feature's verbs
 * in registration order), so Hairball Flower read 1 Munch, 2 Shuck and Gandlevery 1 Shuck, 2 Munch.
 *
 * A row's sort_on comes from js/verb-sort-data.js (tools/build-verb-sort.mjs, GSJS items/*.js):
 * the class's own number for the verb's name, else the number most classes give that name. The
 * name is `row.sortVerb` when the row says (a label that is not the GSJS name: the bear's
 * "Attach Lips" is "upgrade with some lips"), else its label with counts, prices and " one" /
 * " more" taken off ("Quaff (5/5)" is quaff, "Tithe 1,441₡" tithe). A number in `row.sortOn` wins.
 *
 * Rows with no source verb keep a documented place:
 *   - `first: true` rows lead, in their order (the item's default verb, #781: the folded
 *     Machine Stand's Place before supply's Assemble a <machine>; and Repair on a worn
 *     repairable tool so key 1 is always Repair regardless of lower sort_on verbs; then a tool's
 *     Make, #2109: it is what the tool is for, and Glitch had it right under repair, 55 and 56).
 *   - `sortAfter: true` rows stay right behind the row before them (Eat more behind Eat).
 *   - rows no GSJS verb names (Donate to Archaeological Museum, Place in house, Add to trade)
 *     follow the sorted rows, in their order.
 *   - a row with a `sortGroup` (SORT_GROUPS) goes with that part, in their order.
 *   - `sortTail: true` rows close the card (Sell).
 * `enabled` is not a key: a row that greys out keeps its number, so a number always picks the
 * same verb (the client sorted disabled verbs first).
 */
import { VERB_SORT_BY_NAME, VERB_SORT_CLASS } from './verb-sort-data.js?v=c2adc1a3';

/** The parts under a thing's own verbs, in order (I1617): Give and Drop, Put in and Take out, Keep this, looking up. */
export const SORT_GROUPS = Object.freeze(['letgo', 'put', 'keep', 'look']);

/** A label as the verb's GSJS name: lower case, no "(5/5)", price, count or " one" / " more". */
export function verbSortName(label) {
  return String(label || '')
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/[\s\d.,₡…]+$/u, '')
    .replace(/\s+(one|more)$/, '')
    .trim();
}

/** The source verb's sort_on for a class and a verb name or label, or null when no GSJS verb has it. */
export function verbSortOn(classTsid, nameOrLabel) {
  const own = VERB_SORT_CLASS[classTsid];
  // The label as it is first (a cubimal's "Panache (battle)" is its GSJS name), then trimmed.
  const exact = String(nameOrLabel || '').toLowerCase().trim();
  for (const name of exact === verbSortName(exact) ? [exact] : [exact, verbSortName(exact)]) {
    if (!name) continue;
    if (own && Object.hasOwn(own, name)) return own[name];
    if (Object.hasOwn(VERB_SORT_BY_NAME, name)) return VERB_SORT_BY_NAME[name];
  }
  return null;
}

/** A row's sort_on (its own `sortOn`, else its `sortVerb` or label looked up), or null. */
export function packRowSortOn(classTsid, row) {
  if (Number.isFinite(row?.sortOn)) return row.sortOn;
  return verbSortOn(classTsid, row?.sortVerb || row?.label);
}

/**
 * The pack menu's rows in their one order (see the top of this file). Returns a new array;
 * each row is the same object. Keyboard numbers follow it (js/ui/verb-menu.js verbRowKeys).
 */
export function sortPackRows(classTsid, rows) {
  const first = [];
  const groups = [];
  const loose = [];
  const tail = [];
  const parts = Object.fromEntries(SORT_GROUPS.map((g) => [g, []]));
  // The list the last row went to, so a `sortAfter` row goes where it went.
  let last = null;
  for (const row of rows) {
    if (row.sortAfter && last) {
      last.push(row);
      continue;
    }
    if (row.sortTail) {
      tail.push(row);
      last = tail;
      continue;
    }
    if (Object.hasOwn(parts, row.sortGroup || '')) {
      last = parts[row.sortGroup];
      last.push(row);
      continue;
    }
    if (row.first === true) {
      first.push(row);
      last = first;
      continue;
    }
    const sortOn = packRowSortOn(classTsid, row);
    if (sortOn == null) {
      loose.push(row);
      last = loose;
      continue;
    }
    const group = { sortOn, label: String(row.label || '').toLowerCase(), at: groups.length, rows: [row] };
    groups.push(group);
    last = group.rows;
  }
  groups.sort((a, b) => a.sortOn - b.sortOn || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0) || a.at - b.at);
  return [...first, ...groups.flatMap((g) => g.rows), ...loose, ...SORT_GROUPS.flatMap((g) => parts[g]), ...tail];
}
