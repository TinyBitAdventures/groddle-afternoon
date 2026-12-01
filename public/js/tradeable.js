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

import { ITEM_CATALOG } from './inventory.js?v=3be7988a';
import { UNTRADEABLE } from './untradeable-data.js?v=f250228c';
import { houseRadioRefusal } from './house-radio-rule.js?v=49e87784';

/** Why `cls` may not go to another player ('soulbound' | 'no_trade'), or '' when it may. */
export function tradeRefusal(cls) {
  const c = String(cls || '');
  if (!c) return 'no_trade';
  if (Object.hasOwn(UNTRADEABLE, c)) return UNTRADEABLE[c];
  if (houseRadioRefusal(c)) return 'no_trade';
  const tags = ITEM_CATALOG[c]?.tags || [];
  return tags.includes('no_trade') ? 'no_trade' : '';
}

/** Whether `cls` may go to another player at all. */
export function canBeTraded(cls) {
  return !tradeRefusal(cls);
}
