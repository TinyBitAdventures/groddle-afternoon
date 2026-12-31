/**
 * The world's hover label (#898): the chip over a thing the mouse names or Enter acts on ("Enter
 * 126 Snails (in a Storage Display Box)"), drawn on the page over the HUD instead of inside the
 * canvas.
 *
 * Glitch drew its tips over every HUD piece: TSMainView.as 303 adds the TipDisplayManager after
 * main_container, and a tip sits above its target (TipDisplayManager.as 399). The remake drew the
 * chip in the Pixi canvas (game.js makePromptChip), so every page element over the canvas covered
 * it: in a house the Decorate / Cultivate / Change Style row (homes-feature.js .homes-modes) hid a
 * high Storage Display Box's label (#898), and the top bar, the minimap and the Social drawer did
 * the same to anything near them.
 *
 * game.js keeps its chip as the model (what it says, where it stands, keeping off the notices,
 * the phone's controls), no longer drawn; this element copies it after every render, from the same
 * frame's camera, so it never trails the world. Its layer is --z-world-tip (style.css): over the
 * HUD rows, the top bar, the minimap and the drawer, under every panel, window, menu and notice.
 * Its look is the chip's in Modern and Classic alike, laid out at the world's scale in CSS pixels
 * (crisp text at any pixel density) and placed on whole device pixels.
 */

/** The chip's size in view px (game.js makePromptChip): 22 tall, pinned by its bottom centre. */
export const WORLD_TIP_VIEW_H = 22;

/**
 * Where the tip goes in #game-root's px: the chip's anchor (its bottom centre) in the stage's
 * global px, mapped through the canvas's box. `size` is the element's own box in CSS px; the
 * result is its top-left, snapped to device pixels so its text stays sharp.
 * @param {{ anchor: { x: number, y: number }, screen: { width: number, height: number },
 *   canvas: { left: number, top: number, width: number, height: number },
 *   size: { width: number, height: number }, dpr?: number }} o
 */
export function worldTipPlacement({ anchor, screen, canvas, size, dpr = 1 }) {
  const sx = canvas.width / (screen.width || 1);
  const sy = canvas.height / (screen.height || 1);
  const snap = (v) => Math.round(v * (dpr || 1)) / (dpr || 1);
  return {
    x: snap(canvas.left + anchor.x * sx - size.width / 2),
    y: snap(canvas.top + anchor.y * sy - size.height),
  };
}

/**
 * The tip's scale: CSS px per chip view px. `chipScale` is the chip's own scale on the stage (the
 * world's zoom and the stage scale together, its global transform's d), `screen`/`canvas` as above.
 * Rounded to 1/1000 so a still camera never re-lays the element out.
 */
export function worldTipScale({ chipScale, screen, canvas }) {
  const k = Math.abs(chipScale || 1) * (canvas.height / (screen.height || 1));
  return Math.round(k * 1000) / 1000 || 1;
}

/** #1901: is a finger at (x, y) on the tip's box (rect(), page px), a few px of slack round it? */
export function tipTapped(rect, x, y, pad = 6) {
  return Boolean(rect) && x >= rect.left - pad && x <= rect.right + pad && y >= rect.top - pad && y <= rect.bottom + pad;
}

/** Under this (root px) a tip is looked at against the top bar; lower ones never meet it. */
const TOP_REACH = 200;

/**
 * The tip element in `root` (#game-root). update({ key, label, anchor, chipScale, alpha }) or
 * update(null) after each render; the canvas box is read at most every `rectMs` (and after a
 * resize), never in the frame's hot path otherwise.
 */
export function createWorldTip({ root, canvas, doc = globalThis.document, win = globalThis.window, rectMs = 250 }) {
  if (!root || !canvas || !doc) return null;
  const el = doc.createElement('div');
  el.id = 'world-tip';
  el.className = 'world-tip';
  el.setAttribute('aria-hidden', 'true');
  el.hidden = true;
  const keyEl = doc.createElement('span');
  keyEl.className = 'world-tip-key';
  const labelEl = doc.createElement('span');
  labelEl.className = 'world-tip-label';
  el.append(keyEl, labelEl);
  root.appendChild(el);

  let shown = '';
  let k = 0;
  let size = null;
  let box = null;
  let boxAt = -Infinity;
  let tops = [];
  let topAt = -Infinity;
  let pos = '';
  let opacity = '';
  const onResize = () => { boxAt = -Infinity; size = null; };
  win?.addEventListener?.('resize', onResize);

  const canvasBox = (now) => {
    if (box && now - boxAt < rectMs) return box;
    const c = canvas.getBoundingClientRect();
    const r = root.getBoundingClientRect();
    box = { left: c.left - r.left - (root.clientLeft || 0), top: c.top - r.top - (root.clientTop || 0), width: c.width, height: c.height };
    boxAt = now;
    return box;
  };

  /**
   * #2210: the highest a tip with its middle at `mid` (root px) may stand: under the top bar, a phone's street name and a notice there. A
   * sloth high in a tree had its "Enter Sloth" cut off by the top of the screen. (Glitch's tips stopped 2 px under it,
   * TipDisplayManager.as 411-412; its location name was not up there.)
   */
  const topEdge = (now, mid) => {
    if (now - topAt >= rectMs) {
      const r = root.getBoundingClientRect();
      const y = r.top + (root.clientTop || 0);
      const x = r.left + (root.clientLeft || 0);
      tops = ['.top-bar', '.street-nameplate', '#notify-notices > *'].flatMap((sel) => [...(doc.querySelectorAll?.(sel) || [])]).map((node) => node.getBoundingClientRect())
        .filter((b) => b.width > 0 && b.height > 0).map((b) => ({ left: b.left - x, right: b.right - x, top: b.top - y, bottom: b.bottom - y }));
      topAt = now;
    }
    const half = size.width / 2;
    let y = 2;
    for (const b of [...tops].sort((p, q) => p.top - q.top)) {
      if (mid + half > b.left && mid - half < b.right && b.top < y + size.height + 4 && b.bottom + 4 > y) y = b.bottom + 4;
    }
    return y;
  };

  const hide = () => {
    if (!el.hidden) el.hidden = true;
    if (el.dataset.shown) el.dataset.shown = '';
  };

  return {
    el,
    hide,
    /** The tip's box in page px ('' while hidden), for QA. */
    rect() {
      if (el.hidden) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    },
    update(state, { screen, now = performance.now() } = {}) {
      if (!state || !(state.alpha > 0) || !screen) return hide();
      const cb = canvasBox(now);
      if (!cb.width || !cb.height) return hide();
      const id = `${state.key || ''}|${state.label || ''}`;
      if (id !== shown) {
        shown = id;
        keyEl.textContent = state.key || '';
        keyEl.hidden = !state.key;
        labelEl.textContent = state.label || '';
        labelEl.hidden = !state.label;
        size = null;
      }
      const nk = worldTipScale({ chipScale: state.chipScale, screen, canvas: cb });
      if (nk !== k) {
        k = nk;
        el.style.setProperty('--tip-k', String(k));
        size = null;
      }
      if (el.hidden) { el.hidden = false; size = null; }
      if (!size) size = { width: el.offsetWidth, height: el.offsetHeight };
      let p = worldTipPlacement({ anchor: state.anchor, screen, canvas: cb, size, dpr: win?.devicePixelRatio || 1 });
      if (p.y < TOP_REACH) p = { ...p, y: Math.max(p.y, Math.ceil(topEdge(now, p.x + size.width / 2))) };
      const t = `translate(${p.x}px, ${p.y}px)`;
      if (t !== pos) { pos = t; el.style.transform = t; }
      const o = state.alpha >= 1 ? '' : String(state.alpha);
      if (o !== opacity) { opacity = o; el.style.opacity = o; }
      if (el.dataset.shown !== id) el.dataset.shown = id;
      return el;
    },
    destroy() {
      win?.removeEventListener?.('resize', onResize);
      el.remove();
    },
  };
}
