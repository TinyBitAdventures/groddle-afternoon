/**
 * I1670: something carried over the pack from outside it (the floor in Decorate, a cabinet, things on a street later:
 * I1181) aims at the slot or the bag under the pointer, as a drag inside the pack does (game.js setupPackDrops): the same
 * ring on it, and the same tag beside the pointer (ui/drag-tip.js). In Glitch the tag was Pick up over the pack's own
 * slots and Put in with the bag's name over a bag or a slot of it (PackDisplayManager.as 725-741, GSJS main.js 5398-5441).
 * What goes where is pack-slots.js seatStack, asked through bags-feature (packAimTry, packAim).
 */
import { hideDragTip, packTipWords, showDragTip } from './drag-tip.js?v=ba687b24';

let lit = null;

/** PURE over the DOM: the pack place an element stands for ({ el, to }), or null. Mirrors setupPackDrops destFor. */
export function packPlaceOf(at) {
  const el = at?.closest?.('.pack-slot[data-pack-container], .pack-slot.pack-empty, [data-pack-container]');
  if (!el?.closest('#pack-bar, #pack-bag')) return null;
  if (el.dataset.packBag && el.classList.contains('pack-slot')) return { el, to: { bag: el.dataset.packBag } };
  const container = el.dataset.packContainer || el.parentElement?.closest('[data-pack-container]')?.dataset.packContainer;
  if (!container) return null;
  if (el.dataset.packIndex != null) return { el, to: { container, index: Number(el.dataset.packIndex) } };
  // The open bag's own tray, between its slots, is that bag; the pack's row between its slots is the pack.
  return { el, to: container === 'pack' ? { container } : { bag: container } };
}

/** Whether a point is over the open bag's tray, which stands outside the pack's band. */
export function overBagTray(x, y) {
  const tray = typeof document !== 'undefined' ? document.getElementById('pack-bag') : null;
  if (!tray || tray.hidden) return false;
  const r = tray.getBoundingClientRect();
  return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

/**
 * Where a carried stack ({ cls, count, contents }) would go at a client point: { el, to, ok, n, bag, reason, any }, or
 * null when it is over no slot and no bag.
 */
export function packAimAt(engine, stack, x, y) {
  if (!stack?.cls || typeof document === 'undefined') return null;
  const place = packPlaceOf(document.elementFromPoint(x, y));
  if (!place) return null;
  const res = engine.query?.('packAimTry', stack.cls, stack.count || 1, place.to, engine, stack.contents || null);
  return res ? { ...place, ...res } : null;
}

/** PURE: the tag's words ({ parts, no }), or null. `word`: what the pack's own rule is called here ("Pick up"). */
export function packAimWords(aim, word = 'Pick up') {
  if (!aim) return null;
  if (aim.any || (aim.ok && !aim.bag)) return { parts: [word], no: false };
  return packTipWords(aim, { bag: aim.bag });
}

/** Light the place under the pointer and show its tag; null clears both. Returns the aim. */
export function showPackAim(aim, { x = 0, y = 0, touch = false, word = 'Pick up' } = {}) {
  const el = aim && (aim.ok || aim.reason) ? aim.el : null;
  if (lit && lit !== el) lit.classList.remove('is-drop-target');
  lit = el;
  el?.classList.add('is-drop-target');
  const words = packAimWords(aim, word);
  if (words) showDragTip(words.parts, { x, y, no: words.no, touch });
  else hideDragTip();
  return aim;
}

export function clearPackAim() {
  lit?.classList.remove('is-drop-target');
  lit = null;
  hideDragTip();
}
