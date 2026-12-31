/**
 * Dragging the furniture while a host gets an event's room ready (I1318, Austin 2026-12-31), as a group hall's
 * Decorate does (features/group-hall-social-feature.js bindHallDrag): a press on a piece that moves is a drag, one
 * that doesn't is a click. A piece slides left and right only; its height is its slot's.
 *
 * This file knows pointers and rectangles; features/host-event-feature.js knows the room. Nothing is saved until the
 * piece is let go, so one drag is one step for Undo and one save.
 */

/** A pointer that moved less than this (px on screen) clicked: a finger wobbles more than a mouse. */
export const DRAG_FROM = Object.freeze({ mouse: 5, touch: 10 });

/** The piece under a point: the one drawn in front (highest z, then the last drawn). `boxes`: [{ idx, x, y, w, h, z }]. */
export function pieceAt(boxes, p) {
  let best = null;
  for (const b of boxes || []) {
    if (!p || p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) continue;
    if (!best || b.z > best.z || (b.z === best.z && b.idx > best.idx)) best = b;
  }
  return best;
}

/**
 * Watch `root` (the game's own element, before the canvas hears it) for presses on pieces.
 * on: { active(), boxes(), point(event), start(idx), move(idx, dx), drop(idx, dx), cancel(idx), click(idx) }; dx is how
 * far the pointer went in the room's px. A press off every piece, a second finger, and anything but the main mouse button go on to the game.
 * Returns { stop(), cancel(), busy() }.
 */
export function bindEventDrag(root, on, win = globalThis.window) {
  let press = null;
  const letGo = () => {
    if (!press) return null;
    const was = press;
    press = null;
    win.removeEventListener('pointermove', onMove, true);
    win.removeEventListener('pointerup', onUp, true);
    win.removeEventListener('pointercancel', onUp, true);
    win.removeEventListener('keydown', onKey, true);
    return was;
  };
  const cancel = () => {
    const was = letGo();
    if (was?.dragging) on.cancel(was.idx);
  };
  const how = (e) => {
    const p = on.point(e);
    if (p) press.dx = p.x - press.from.x;
    return press.dx;
  };
  function onMove(e) {
    if (!press || e.pointerId !== press.pointerId) return;
    if (!on.active()) return cancel();
    if (!press.dragging) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < (DRAG_FROM[e.pointerType] || DRAG_FROM.touch)) return;
      press.dragging = true;
      on.start(press.idx);
    }
    e.preventDefault?.();
    on.move(press.idx, how(e));
  }
  function onUp(e) {
    if (!press || e.pointerId !== press.pointerId) return;
    if (e.type === 'pointercancel' || !on.active()) return cancel();
    const dx = press.dragging ? how(e) : 0;
    const was = letGo();
    if (was.dragging) on.drop(was.idx, dx);
    else on.click(was.idx);
  }
  function onKey(e) {
    if (e.key !== 'Escape' || !press?.dragging) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    cancel();
  }
  function onDown(e) {
    if (!on.active() || e.target?.tagName !== 'CANVAS' || press) return;
    if (e.isPrimary === false || (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey))) return;
    const from = on.point(e);
    const hit = from && pieceAt(on.boxes(), from);
    if (!hit) return;
    // The game never hears it: no walk, no menu of a thing behind the piece.
    e.stopPropagation();
    e.preventDefault();
    press = { idx: hit.idx, pointerId: e.pointerId, x: e.clientX, y: e.clientY, from, dx: 0, dragging: false };
    win.addEventListener('pointermove', onMove, true);
    win.addEventListener('pointerup', onUp, true);
    win.addEventListener('pointercancel', onUp, true);
    win.addEventListener('keydown', onKey, true);
  }
  root.addEventListener('pointerdown', onDown, true);
  return {
    cancel,
    busy: () => Boolean(press?.dragging),
    stop() {
      cancel();
      root.removeEventListener('pointerdown', onDown, true);
    },
  };
}
