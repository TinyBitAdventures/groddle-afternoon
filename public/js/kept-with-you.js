/**
 * #1201 #1207 (Austin 2026-12-11): the classes of the remake's own that stay with whoever holds them,
 * and the one line every way a stack could reach another player says for them, asked up front:
 * - mail's Attach (js/mailbox.js mailAttachSlots: not offered, the line under Attach);
 * - a drop online (game.js packDropBlockReason; js/drops-mp.js shareReason 'kept'), on every place;
 * - a give, and a pack stack dragged onto a player (js/gifts.js giveReason, features/gifts-feature.js);
 * - a trade (js/trade.js untradeableReason) and the Auction House (js/auctions.js auctionable).
 * A Book's pages carry their writers (js/copy-tags.js `book`), so it moves only whole and through a
 * Group Hall's Bookcase; the Groddle Gazette is one copy a player a day, and it gates a treehouse
 * purchase (js/gazette.js). js/tradeable.js tradeRefusal answers 'no_trade' for both (OWN_WORDS_NOT_TRADED).
 * Solo a drop stays allowed: there is no other player to find it, and it waits where it lies to be
 * picked up again. Glitch had neither item; the rule and the words are ours.
 */

export const KEPT_TEXT = Object.freeze({
  book: 'Books stay with you; shelve one in a Bookcase to share it.',
  groddle_gazette: 'The Gazette stays with you; everyone picks up their own copy.',
});

/** The line for a class that never goes to another player, or '' for any other class. */
export function keptLine(cls) {
  const c = String(cls || '');
  return Object.hasOwn(KEPT_TEXT, c) ? KEPT_TEXT[c] : '';
}
