/**
 * Find Sellers (systems audit 2026-11-29: C-client-ui.md and E-records.md M3): who sells an item from
 * the Storage Display Boxes in their Tower, how many and for how much, with a way to go there. The
 * rules and words; the window is js/ui/find-sellers-window.js, the wiring
 * js/features/find-sellers-feature.js, the search the site's src/BoxSellers.php
 * (GET groddle/v1/homes/sellers).
 *
 * Glitch: the item card's "Find Sellers" tab (glitch-client port/GetInfoDialog.as 340-356, 811-820,
 * 910-929), which asked economy.bestSDBs (api/APICall.as 653-655) and drew each box as
 * view/ui/ItemSaleUI.as 67-121 does: "<b>qty</b> available for <b>price₡</b>" with " each" when more
 * than one, "at <owner>'s Tower" (a buddy's name in its own style), and a "Visit Home Street" button
 * that is off with "You are already here!" on that street and sends houses_visit (the owner's home
 * street). No sellers: GetInfoDialog.as 372.
 *
 * Only Tower boxes are listed (Austin 2026-11-29, as Glitch: the tab listed "availability in towers",
 * blog 2012-11-01, and the Tower was public, locations/tower.js is_public); Visit lands on that floor of
 * the seller's Tower (features/neighbours-mp-feature.js visitHome tower). Boxes inside a house sell to
 * whoever the owner lets in, unlisted.
 */

import { priceText } from './price.js?v=35cd2331';
import { possessive } from './neighbours-mp.js?v=8c61cfdc';

export const FIND_SELLERS_TEXT = Object.freeze({
  title: 'Find Sellers', // GetInfoDialog.as 344
  tip: 'See who sells these from their Tower', // ours
  visit: 'Visit Home Street', // ItemSaleUI.as 45
  alreadyHere: 'You are already here!', // ItemSaleUI.as 76
  // GetInfoDialog.as 372
  noneTitle: 'Darn!',
  none: 'It seems that no one is selling these.',
  noneMore: 'Maybe you should jump on this untapped market!',
  at: (name) => `at ${possessive(name)} Tower`, // ItemSaleUI.as 93-96
  atYours: 'at your Tower',
  loading: 'Looking for sellers…',
  failed: 'The sellers could not be found just now. Try again in a moment.',
  // Ours: solo has no other players' shops.
  solo: 'Find Sellers looks in other players\' shops, so it works when you play online.',
  search: 'Search for an item',
  searchHint: 'Give us at least 3 letters to search for', // the Auction House's hint (js/auctions.js)
  noMatch: 'No item by that name.',
  prev: 'Back',
  next: 'More',
  close: 'Close',
});

/** "<b>10</b> available for <b>3₡</b> each" as parts: [count, price, each?] (ItemSaleUI.as 79-84). */
export function saleLine(qty, price) {
  const n = Math.max(0, Math.floor(Number(qty) || 0));
  return { count: String(n), price: priceText(price), each: n > 1 };
}

/** One seller row as the site answers it, cleaned; null when it is not a usable row. */
export function normalizeSeller(row) {
  const id = Math.floor(Number(row?.owner?.id));
  const qty = Math.floor(Number(row?.qty));
  const price = Math.floor(Number(row?.price));
  if (!(id > 0) || !(qty > 0) || !(price > 0)) return null;
  const name = String(row?.owner?.name || '').trim() || 'Someone';
  const floor = Math.max(0, Math.floor(Number(row?.floor) || 0));
  return { owner: { id, name }, you: row?.you === true, uid: Math.max(0, Math.floor(Number(row?.uid) || 0)), floor, qty, price, street: String(row?.street || `TOWER_${id}_${floor}`) };
}

/** The site's answer, cleaned: { class, page, per, total, more, sellers }. */
export function normalizeSellers(data, cls = '') {
  const sellers = (Array.isArray(data?.sellers) ? data.sellers : []).map(normalizeSeller).filter(Boolean);
  const page = Math.max(1, Math.floor(Number(data?.page) || 1));
  const per = Math.max(1, Math.floor(Number(data?.per) || 10));
  return { class: String(data?.class || cls), page, per, total: Math.max(sellers.length, Math.floor(Number(data?.total) || 0)), more: data?.more === true, sellers };
}

/**
 * Whether the player stands where Visit would take them (the button is off there, ItemSaleUI.as
 * 75-76): someone else's Tower floor is the visit scene MPH_<owner>_T<floor> (js/neighbours-mp.js
 * visitSceneTsid); your own row takes you to your home street.
 */
export function alreadyThere(seller, { streetTsid = '', home = null } = {}) {
  if (!seller) return false;
  if (seller.you) return Boolean(home?.inHome && (home.room || 'street') === 'street');
  return String(streetTsid) === `MPH_${seller.owner.id}_T${seller.floor || 0}`;
}

/**
 * Whether an item can be looked for at all: what a Storage Display Box can sell (js/home-decor.js
 * displayRefusal: no furniture or bags; and nothing that may never go to another player,
 * js/tradeable.js canBeTraded, which a box only displays, #996; GetInfoDialog.as 1004-1006 showed
 * Find Sellers only for is_sdbable items, #868). `tool`: a class the box keeps out (#922: tools go in with their wear; #1055:
 * a copy with words of its own too, with them; what stays out is drop_ok_code's: the Crafty Bot's no_bag, a trophy).
 */
export function canSeekSellers(cls, { furniture = false, tool = false, bag = false, traded = true } = {}) {
  return /^[a-z0-9_]{1,64}$/.test(String(cls || '')) && !furniture && !tool && !bag && traded;
}

/**
 * Item classes whose name holds the words typed (at least 3 letters), best first: names that start
 * with it, then the rest, alphabetically; at most `max`.
 */
export function matchItems(query, items, max = 8) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 3) return [];
  const hits = [];
  for (const [cls, label] of items) {
    const l = String(label || '').toLowerCase();
    const at = l.indexOf(q);
    if (at >= 0) hits.push({ cls, label: String(label), rank: at === 0 ? 0 : 1 });
  }
  hits.sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label));
  return hits.slice(0, max).map(({ cls, label }) => ({ cls, label }));
}
