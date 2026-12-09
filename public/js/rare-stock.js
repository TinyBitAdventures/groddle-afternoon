/**
 * The Extremely Rare Items Vendor's counted rows (Austin 2026-12-09): 99 Imitation Grichmas Yetis.
 *
 * Glitch: catalog_stores.js store 25 (1628-1631) sold limited_edition_imitation_grichmas_yeti at
 * 3,000,000 with total_quantity 99, and no season gate. players/inc_stores.js counted such a row on
 * the vendor: storeAdjustInventory (568-582) read its store_sold, getStoreItems (520-541) sold at
 * most total_quantity - store_sold, storeBuy (130-133) said "This store no longer sells that item."
 * when none were left, and added the sale after the charge (208-214). The client showed "<b>12
 * left</b> of 99 for sale" over the buy count (StoreBuyUI.as updateTitle 224-240), "all out!" on the
 * shelf (StoreDialog.as 374-377) and "We're all out!" on the Buy button (StoreBuyUI.as 592-596).
 *
 * Here one count for the world online, kept by the realtime server (rare_stock.go, which holds the
 * same rows), and one count of 99 for each solo save (features/rare-stock-feature.js). Both the night
 * vendor on Haqiq Cedony and the penalty cell's Smuggler sell store 25 and draw on that one count.
 * Store 25's other counted rows (Antique Spigot 331, Rube Shaped Potato 247, Factory Defect Chick
 * 171) stay uncounted, as before (quest-rooms/penalty.js RARE_STORE).
 */

export const RARE_STOCK = Object.freeze({
  limited_edition_imitation_grichmas_yeti: Object.freeze({ total: 99 }),
});

export const RARE_STOCK_TEXT = Object.freeze({
  gone: 'This store no longer sells that item.', // inc_stores.js storeBuy 132
  allOut: "We're all out!", // StoreBuyUI.as 595
  shelf: 'all out!', // StoreDialog.as 376
  zero: "You can't buy a negative/zero amount of things!", // inc_stores.js storeBuy 117
  noAnswer: "The vendor didn't answer. Try again in a moment.",
});

export function isRareStock(classTsid) {
  return Object.hasOwn(RARE_STOCK, classTsid);
}

/** A counted row's { left, total } for a sold count (solo), or null for a class nobody counts. */
export function rareStockOf(classTsid, sold = {}) {
  const row = RARE_STOCK[classTsid];
  if (!row) return null;
  const n = Math.max(0, Math.floor(Number(sold?.[classTsid]) || 0));
  return { left: Math.max(0, row.total - n), total: row.total };
}

/**
 * A solo take (getStoreItems): at most what is left; counts it in `sold` (the save's map).
 * { ok, n, left } or { ok: false, text, left }.
 */
export function takeRareStock(sold, classTsid, n = 1) {
  const stock = rareStockOf(classTsid, sold);
  if (!stock) return { ok: false, text: RARE_STOCK_TEXT.gone, left: 0 };
  const want = Math.floor(Number(n));
  if (!Number.isFinite(want) || want < 1) return { ok: false, text: RARE_STOCK_TEXT.zero, left: stock.left };
  const got = Math.min(want, stock.left);
  if (got < 1) return { ok: false, text: RARE_STOCK_TEXT.gone, left: 0 };
  sold[classTsid] = (Math.floor(Number(sold[classTsid]) || 0)) + got;
  return { ok: true, n: got, left: stock.left - got };
}

/** A solo take the buy then refused (it could not be paid): the units go back. */
export function giveBackRareStock(sold, classTsid, n) {
  if (!isRareStock(classTsid)) return;
  sold[classTsid] = Math.max(0, (Math.floor(Number(sold[classTsid]) || 0)) - Math.max(0, Math.floor(Number(n) || 0)));
}

/** The line over the buy count (StoreBuyUI.as 231-232), as HTML. */
export function rareStockLine(stock) {
  return `<b>${stock.left} left</b> of ${stock.total} for sale`;
}

/** The server's rare_stock frame: { class: { left, total } } for the classes it counts, or null. */
export function readRareStockFrame(m) {
  if (!m || typeof m.stock !== 'object' || !m.stock) return null;
  const out = {};
  for (const [c, s] of Object.entries(m.stock)) {
    if (!isRareStock(c) || !s) continue;
    const left = Math.floor(Number(s.left));
    const total = Math.floor(Number(s.total));
    if (Number.isFinite(left) && Number.isFinite(total) && left >= 0 && total > 0) out[c] = { left, total };
  }
  return out;
}

/** The server's answer to a take: { req, c, ok, n, left, total, text }, or null when malformed. */
export function readRareStockTook(m) {
  if (!m || typeof m.req !== 'string' || typeof m.c !== 'string') return null;
  const left = Math.max(0, Math.floor(Number(m.left) || 0));
  const total = Math.max(0, Math.floor(Number(m.total) || 0));
  if (m.ok === true) {
    const n = Math.floor(Number(m.n));
    if (!Number.isFinite(n) || n < 1) return null;
    return { req: m.req, c: m.c, ok: true, n, left, total };
  }
  return { req: m.req, c: m.c, ok: false, text: String(m.text || RARE_STOCK_TEXT.gone).slice(0, 200), left, total };
}
