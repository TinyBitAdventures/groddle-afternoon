/**
 * The pack from the keyboard, as Glitch had it (glitch-client pack/PackDisplayManager.as focus 250-280, upHandler 357-388,
 * downHandler 420-444, rightHandler and leftHandler 471-485; its key was B, TSMainView.as bKeyHandler 857-868. B opens
 * Badges here, so it is Shift+B).
 *
 * - Shift+B goes into the pack, on the stack you were last on, and out of it again; so does Escape.
 * - Left and Right (A, D) go along the row or the open bag's slots, round the ends.
 * - Up (W) on a bag opens it and goes into it; from the row with a bag open, into that bag. In a bag it goes a line up.
 * - Down (S) in a bag goes a line down, and from its last line back to the bag; on an open bag it closes it.
 * - Enter is the slot's own: a stack's menu, a bag open or shut. Shift+F10 is a bag's Options.
 *
 * Glitch stopped on empty slots too; there is nothing to do on one, so they are passed over.
 * Classic has the arrows already (js/classic/classic-pack.js); Shift+B is new to both.
 * The row draws its slots again as things change: the keyboard goes back to the same place.
 */

const SLOT = '.pack-slot[data-pack-container][data-pack-index]:not(.pack-empty)';

/** PURE: what a key does among `count` slots, `cols` a line (0: one line), at `at`: a slot's index, 'up', 'down' or null. */
export function packStep(key, at, count, cols = 0) {
  const k = String(key).length === 1 ? String(key).toLowerCase() : key;
  if (k === 'ArrowRight' || k === 'd') return count ? (at + 1) % count : null;
  if (k === 'ArrowLeft' || k === 'a') return count ? (at - 1 + count) % count : null;
  if (k === 'Home') return 0;
  if (k === 'End') return Math.max(0, count - 1);
  if (k === 'ArrowUp' || k === 'w') return cols && at - cols >= 0 ? at - cols : 'up';
  if (k === 'ArrowDown' || k === 's') return cols && at + cols < count ? at + cols : 'down';
  return null;
}

/**
 * `bar` #pack-bar; `openBag()` the open bag's key or '', `toggleBag(key)`; `toWorld()` gives the game the keyboard;
 * `escapeBusy()` true while Escape has something of the pack's to close first (a menu, a bag, the search).
 * Returns { toggle, back, isIn }.
 */
export function bindPackKeys({ bar, openBag, toggleBag, toWorld, escapeBusy = () => false, doc = bar?.ownerDocument || globalThis.document }) {
  if (!bar) return null;
  /** The place the keyboard was last on: { container, index }. */
  let last = null;
  const later = globalThis.requestAnimationFrame || ((fn) => setTimeout(fn, 0));

  const slots = (container) => [...bar.querySelectorAll(SLOT)].filter((n) => (container === 'pack') === (n.dataset.packContainer === 'pack') && n.getClientRects().length);
  const placeOf = (n) => ({ container: n.dataset.packContainer, index: Number(n.dataset.packIndex) });
  const find = (p) => (p ? slots(p.container).find((n) => n.dataset.packContainer === p.container && Number(n.dataset.packIndex) === p.index) : null);
  const isIn = () => Boolean(doc.activeElement?.closest?.('#pack-bar') && doc.activeElement.matches(SLOT));

  function go(node) {
    if (!node) return false;
    last = placeOf(node);
    node.focus({ preventScroll: true });
    node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  /** How many slots stand in the first line of the open bag. */
  function columns(list) {
    const top = list[0]?.offsetTop;
    return Math.max(1, list.filter((n) => n.offsetTop === top).length);
  }

  function toggle() {
    if (isIn()) {
      toWorld();
      return true;
    }
    return go(find(last) || slots('pack')[0]);
  }

  /** The bag opens or shuts on the next draw: then `pick` says where the keyboard goes. */
  const afterDraw = (pick) => later(() => later(() => go(pick())));

  bar.addEventListener('keydown', (e) => {
    const node = e.target?.closest?.(SLOT);
    if (!node || e.target !== node || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const inBag = node.dataset.packContainer !== 'pack';
    const list = slots(node.dataset.packContainer);
    if (e.key === 'Escape') {
      if (escapeBusy()) return;
      toWorld();
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const to = packStep(e.key, list.indexOf(node), list.length, inBag ? columns(list) : 0);
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (typeof to === 'number') {
      go(list[to]);
      return;
    }
    const open = openBag();
    const own = node.dataset.packBag || '';
    if (inBag) {
      if (to === 'down') go(slots('pack').find((n) => n.dataset.packBag === open));
    } else if (to === 'up') {
      if (own && own !== open) toggleBag(own);
      if (own || open) afterDraw(() => slots('bag')[0]);
    } else if (own && own === open) {
      const at = placeOf(node);
      toggleBag(own);
      afterDraw(() => find(at));
    }
  });

  bar.addEventListener('focusin', (e) => {
    if (e.target?.matches?.(SLOT)) last = placeOf(e.target);
  });

  // A redraw takes the slot the keyboard was on away: the same place gets it back (nothing else has taken it).
  if (typeof MutationObserver === 'function') {
    let had = false;
    bar.addEventListener('focusin', () => { had = isIn(); });
    bar.addEventListener('focusout', (e) => { if (e.relatedTarget) had = false; });
    new MutationObserver(() => {
      if (!had || doc.activeElement !== doc.body) return;
      go(find(last));
    }).observe(bar, { childList: true, subtree: true });
    doc.addEventListener('pointerdown', () => { had = false; }, true);
  }

  /** Back on the slot it was last on (its menu closed). */
  const back = () => go(find(last));

  return { toggle, back, isIn };
}
