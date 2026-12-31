/**
 * Whether an item may ever go to another player (#868, root R5: one answer for every place that asks).
 *
 * Glitch refused two kinds of item everywhere one player's stack could reach another: soulbound ones,
 * bound to whoever carries them (inc_trading.js 473-479: play_cube.js 121-140, greeter_twig.js 214-219),
 * and ones tagged no_trade (TradeManager.as 38, with the tags of items/<id>.js and items/catalog_tags.js).
 * The list is untradeable-data.js, written with the trade table by tools/build-realtime-trade.mjs, so a
 * class registered here without its GSJS tags still answers right; a no_trade tag the remake gives an
 * item of its own counts too, and the House Radio never trades (house-radio-rule.js).
 *
 * Asked by Find Sellers (an item no box could sell is not looked for: GetInfoDialog.as 1004-1006 showed
 * the button only for an item a Storage Display Box takes) and by the Storage Display Box (a box is a
 * shop for other players). The trade, gift, drop and auction windows read the same rows from
 * assets/content/trade-items.json (js/trade.js untradeableReason).
 */

import { ITEM_CATALOG } from './inventory.js?v=f2b875a0';
import { UNTRADEABLE } from './untradeable-data.js?v=985fbdc8';
import { houseRadioRefusal } from './house-radio-rule.js?v=94bae63a';
import { KEPT_TEXT, keptLine } from './kept-with-you.js?v=62cbfd95';

export { keptLine };

/**
 * Classes of the remake's own whose copies keep words that never travel between players, so the trade
 * table carries none of them (the server's trade.go and the site's Economy refuse them): the Groddle
 * Gazette (one copy a player a day gates a treehouse purchase, js/gazette.js). #1055: a Storage Display Box
 * shows it, never sells it (sdbUntradeable), rather than take a price nobody can pay. #1201 #1207: every
 * way to another player refuses it up front with one line (js/kept-with-you.js keptLine). A Book was one
 * too until Austin's 2026-12-12 decision: it now trades like any item, its words carried as its site key
 * (js/copy-tags.js `book`).
 */
export const OWN_WORDS_NOT_TRADED = Object.freeze(new Set(Object.keys(KEPT_TEXT)));

/** Why `cls` may not go to another player ('soulbound' | 'no_trade'), or '' when it may. */
export function tradeRefusal(cls) {
  const c = String(cls || '');
  if (!c) return 'no_trade';
  if (Object.hasOwn(UNTRADEABLE, c)) return UNTRADEABLE[c];
  if (OWN_WORDS_NOT_TRADED.has(c)) return 'no_trade';
  if (houseRadioRefusal(c)) return 'no_trade';
  const tags = ITEM_CATALOG[c]?.tags || [];
  return tags.includes('no_trade') ? 'no_trade' : '';
}

/** Whether `cls` may go to another player at all. */
export function canBeTraded(cls) {
  return !tradeRefusal(cls);
}
