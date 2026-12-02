/**
 * The Home window's places picker by keys (Austin 2026-12-02, ours: inventions home-places-picker):
 * X then H opens it with your house and an apartment, and one more key should still get you there.
 * The first card you can go to has focus (Enter is its own click); the arrows step between the cards;
 * 1 to 9 pick a card by its place in the list (the place you are in does nothing). Esc closes the
 * window (game.js, as before).
 */

const STEPS = Object.freeze({ ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 });

/**
 * PURE: what a key does in the picker with `count` places: { pick: index }, { step: -1 | 1 } or null.
 * @param {{ key?: string, shiftKey?: boolean, ctrlKey?: boolean, altKey?: boolean, metaKey?: boolean }} e
 * @param {number} count
 */
export function homePlaceKey(e, count) {
  if (!e || e.ctrlKey || e.altKey || e.metaKey || !(count > 0)) return null;
  const key = String(e.key || '');
  if (STEPS[key] && !e.shiftKey) return { step: STEPS[key] };
  if (e.shiftKey || !/^[1-9]$/.test(key)) return null;
  const n = Number(key) - 1;
  return n < count ? { pick: n } : null;
}

/** The first card in `body` you can go to (a button: the place you are in is not one), or null. */
export function firstPlaceCard(body) {
  return body?.querySelector?.('button.home-place') || null;
}

/**
 * Runs a key in the picker inside `body` (the Home window's body): picks or steps, and returns true
 * when the key was the picker's. The cards are `[data-home-place]`, in order.
 */
export function runHomePlaceKey(body, e, doc = body?.ownerDocument) {
  const cards = [...(body?.querySelectorAll?.('[data-home-place]') || [])];
  const act = homePlaceKey(e, cards.length);
  if (!act) return false;
  if (act.pick != null) {
    const card = cards[act.pick];
    if (card?.tagName === 'BUTTON') card.click();
    return true;
  }
  const goable = cards.filter((c) => c.tagName === 'BUTTON');
  if (!goable.length) return true;
  const at = goable.indexOf(doc?.activeElement);
  const next = at < 0 ? goable[0] : goable[(at + act.step + goable.length) % goable.length];
  next.focus({ preventScroll: true });
  return true;
}
