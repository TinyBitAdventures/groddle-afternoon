/**
 * The drawn parts of arranging finely (Austin 2026-12-12, simplified Nudgery plan; ours, inventions
 * entry nudgery-2-fine-touch): the faint placement grid and the alignment guides in the room or
 * yard (Pixi), and the touch nudge pad by the selected piece (DOM). The rules are js/home-arrange.js;
 * features/homes-feature.js decides when each shows.
 */

/** The grid's faint lines and the guides' colour (world drawing; the design tokens are CSS-only). */
export const ARRANGE_DRAW = Object.freeze({
  gridColor: 0xfff6e0,
  gridAlpha: 0.22,
  gridShade: 0x3a2a1a,
  gridShadeAlpha: 0.12,
  guideColor: 0x46b8e8,
  guideAlpha: 0.95,
  swapColor: 0x7cc35a,
});

/** Press-and-hold on the pad: the first repeat after this many ms, then one each REPEAT_MS. */
export const NUDGE_HOLD_MS = 360;
export const NUDGE_REPEAT_MS = 70;
/** Held this many repeats, the pad steps as Shift+arrow does. */
export const NUDGE_FAST_AFTER = 14;

function dispose(g) {
  if (g && !g.destroyed) g.destroy({ children: true });
}

/**
 * The grid: vertical lines at each `xs` from `top` to `bottom`, and horizontal lines at each `ys`
 * from `left` to `right` (world px), in `layer` at `z`. Replaces `prev`; null when there is nothing.
 */
export function drawArrangeGrid(PIXI, layer, prev, { xs = [], ys = [], top = 0, bottom = 0, left = 0, right = 0, z = 11 } = {}) {
  dispose(prev);
  if (!PIXI?.Graphics || !layer || (!xs.length && !ys.length)) return null;
  const g = new PIXI.Graphics();
  g.zIndex = z;
  g.label = 'arrange-grid';
  for (const x of xs) g.moveTo(x + 1, top).lineTo(x + 1, bottom);
  for (const y of ys) g.moveTo(left, y + 1).lineTo(right, y + 1);
  g.stroke({ width: 1, color: ARRANGE_DRAW.gridShade, alpha: ARRANGE_DRAW.gridShadeAlpha });
  for (const x of xs) g.moveTo(x, top).lineTo(x, bottom);
  for (const y of ys) g.moveTo(left, y).lineTo(right, y);
  g.stroke({ width: 1, color: ARRANGE_DRAW.gridColor, alpha: ARRANGE_DRAW.gridAlpha });
  layer.addChild(g);
  return g;
}

/**
 * The guides (home-arrange.js alignGuide lines, room px, moved by `x0` into world x) and the outline
 * of a piece a drop would swap with (`swapBox`: { x, y, w, h } world px).
 */
export function drawArrangeGuides(PIXI, layer, prev, { lines = [], x0 = 0, swapBox = null, z = 96 } = {}) {
  dispose(prev);
  if (!PIXI?.Graphics || !layer || (!lines.length && !swapBox)) return null;
  const g = new PIXI.Graphics();
  g.zIndex = z;
  g.label = 'arrange-guides';
  for (const l of lines) {
    if (l.axis === 'x') g.moveTo(l.at + x0, l.from - 12).lineTo(l.at + x0, l.to + 12);
    else g.moveTo(l.from + x0 - 12, l.at).lineTo(l.to + x0 + 12, l.at);
  }
  if (lines.length) g.stroke({ width: 2, color: ARRANGE_DRAW.guideColor, alpha: ARRANGE_DRAW.guideAlpha });
  if (swapBox) {
    g.roundRect(swapBox.x - 6, swapBox.y - 6, swapBox.w + 12, swapBox.h + 12, 8).stroke({ width: 3, color: ARRANGE_DRAW.swapColor, alpha: 1 });
    g.roundRect(swapBox.x - 6, swapBox.y - 6, swapBox.w + 12, swapBox.h + 12, 8).fill({ color: ARRANGE_DRAW.swapColor, alpha: 0.12 });
  }
  layer.addChild(g);
  return g;
}

/** A phone or tablet: game.js marks html.touch-phone; a coarse pointer counts too. */
export function isTouchUi(doc = globalThis.document) {
  const html = doc?.documentElement;
  if (html?.classList?.contains('touch-phone')) return true;
  try {
    return Boolean(doc?.defaultView?.matchMedia?.('(pointer: coarse)')?.matches);
  } catch {
    return false;
  }
}

/**
 * The nudge pad: four small buttons (left, up, down, right; up and down off where the piece only
 * moves along), each nudging once on a press and again and again while held. `onNudge([dx, dy],
 * fast)` returns false to stop a hold (a refused nudge). `labels`: { left, right, up, down, pad }.
 */
export function nudgePad(doc, { vertical = true, onNudge, labels = {} } = {}) {
  const pad = doc.createElement('div');
  pad.className = 'hb-nudge-pad';
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', labels.pad || 'Nudge');
  pad.setAttribute('data-home-nudge-pad', '1');
  const dirs = [['left', [-1, 0], '◀'], ['up', [0, -1], '▲'], ['down', [0, 1], '▼'], ['right', [1, 0], '▶']];
  for (const [name, dir, glyph] of dirs) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = `hb-nudge hb-nudge-${name}`;
    b.textContent = glyph;
    b.setAttribute('aria-label', labels[name] || `Nudge ${name}`);
    b.setAttribute('data-home-nudge', name);
    const off = !vertical && dir[1] !== 0;
    if (off) {
      b.disabled = true;
      b.setAttribute('aria-disabled', 'true');
    }
    let timer = 0;
    let count = 0;
    const stop = () => {
      clearTimeout(timer);
      timer = 0;
      count = 0;
    };
    const step = () => {
      count += 1;
      if (onNudge?.(dir, count > NUDGE_FAST_AFTER) === false) return stop();
      timer = setTimeout(step, NUDGE_REPEAT_MS);
    };
    b.addEventListener('pointerdown', (e) => {
      if (off || (e.button != null && e.button !== 0)) return;
      e.preventDefault();
      e.stopPropagation();
      b.setPointerCapture?.(e.pointerId);
      stop();
      if (onNudge?.(dir, false) === false) return;
      timer = setTimeout(step, NUDGE_HOLD_MS);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) b.addEventListener(ev, stop);
    // The keys (Enter or Space on a focused button) nudge once, as a click.
    b.addEventListener('click', (e) => {
      if (e.detail === 0 && !off) onNudge?.(dir, false);
    });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    pad.append(b);
  }
  return pad;
}
