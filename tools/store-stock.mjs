/**
 * How much of a catalog_stores.js row a store will sell, by Tiny Speck's rule.
 *
 * players/inc_stores.js getStoreItems 527-537:
 *     if (it.total_quantity){
 *         if (it.store_sold + orig_count <= it.total_quantity){ it.count = orig_count; }
 *         else{ it.count = it.total_quantity - it.store_sold; }
 *     }
 *     else{ it.count = orig_count; }
 * and storeAdjustInventory 572 keeps a sold count only `if (it && it.total_quantity)`.
 * So a row with no total_quantity, or total_quantity 0 (falsy), is unlimited stock; only a
 * non-zero total_quantity caps sales (a shared, world-wide count).
 */

/** The row's cap, or null when it sells without limit (no total_quantity, or 0). */
export function storeRowLimit(row) {
  const cap = Number(row?.total_quantity) || 0;
  return cap > 0 ? cap : null;
}

/** How many of `want` the store sells now, `sold` already gone (getStoreItems). */
export function storeRowCount(row, sold, want) {
  const cap = storeRowLimit(row);
  if (cap === null) return want;
  const gone = Number(sold) || 0;
  return gone + want <= cap ? want : Math.max(0, cap - gone);
}
