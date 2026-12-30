/**
 * I1306 (report #2126; Austin 2026-12-30: "1 of 3 new items" with Next, and the cross closes them
 * all): the new item cards (js/item-discovery.js) that arrive together are one deck, gone through in
 * one window. One card per item still (#1198), in the order they came; Next goes to the next, OK is
 * the last one's button, and the cross (Escape too) closes every card that waits. An item that turns
 * up while the window is open joins the end of the deck and the count grows.
 *
 * The deck takes one turn in the screen queue (js/screen-queue.js), not one a card, so going on needs
 * no wait. A link that closes the card for something else (a skill, the Map) leaves the rest: they take
 * a new turn. Glitch showed one card and a newer one replaced it (GetInfoDialog.startFromServer): the
 * deck is ours.
 *
 * deps: { queue(show) (show answers a Promise), open(row, { deck, onClose }), refresh(), close() }.
 * A row is { cls, xp }.
 */
export function createDiscoveryDeck({ queue, open, refresh = () => {}, close } = {}) {
  let waiting = [];
  /** The cards this window has shown, the one on top included. */
  let at = 0;
  let asked = false;
  let onTop = null;
  /** Ends this turn in the screen queue. */
  let settle = () => {};

  function ask() {
    if (asked || !waiting.length) return;
    asked = true;
    queue(() => new Promise((resolve) => {
      asked = false;
      if (!waiting.length) return resolve();
      at = 0;
      settle = resolve;
      return show();
    }));
  }

  function show() {
    const row = waiting.shift();
    at += 1;
    onTop = row;
    open(row, {
      deck,
      onClose() {
        onTop = null;
        settle();
        ask();
      },
    });
  }

  const deck = {
    /** Where the card on top stands: { at, of }. */
    count: () => ({ at, of: at + waiting.length }),
    /** The next card in the same window; false on the last one. */
    next() {
      if (!onTop || !waiting.length) return false;
      show();
      return true;
    },
    /** The cross: no more cards. The items stay in the pack and in the Encyclopedia. */
    closeAll() {
      waiting = [];
      close();
    },
  };

  return {
    add(rows) {
      waiting.push(...rows);
      if (onTop) refresh();
      else ask();
    },
    /** A race or game starts: no card over it (features/races-feature.js). */
    closeAll: () => deck.closeAll(),
    /** The row on top now, or null. */
    current: () => onTop,
  };
}

/** The most dots drawn; a longer deck has only its words. */
export const DECK_DOTS_MAX = 8;

/** "2 of 3 new items", or '' for a card on its own. */
export function deckCountText({ at = 1, of = 1 } = {}) {
  return of > 1 ? `${at} of ${of} new items` : '';
}
