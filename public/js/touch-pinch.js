/**
 * PINCH (Austin 2026-11-12 on his iPhone: "It's a bit hard to hit the street signs. Maybe zooming
 * feature would be all it needs?"): on a phone (window.GRODDLE_DEVICE === 'phone') two fingers on
 * the street zoom the world in and out (js/world-zoom.js phoneZoom, js/location-view.js
 * phoneStage `closeup`), and a tap on the street acts when the finger lifts, not when it lands, so
 * the first finger of a pinch never opens a verb menu or starts a walk.
 *
 * - One finger that lifts within TAP_SLOP_PX of where it landed is a tap: tap(down event), the
 *   canvas's own pointerdown handler with the press's own event (its time and place).
 * - LOST TAPS (#2051, an iPad: "I often have to tap things twice now"): a tablet acts on the lift only since #1805,
 *   so whatever broke the press lost the tap. Now a first finger forgets any the browser never said had lifted;
 *   a finger lost to another element, the page's blur or the page hidden is let go; a quick tap beside a finger
 *   that only rests on the street (the hand holding the tablet) is a tap; and a press the browser called off, then
 *   sent as a click (Safari), is a tap.
 * - A second finger on the street makes it a pinch: no tap, the level follows the spread of the two
 *   fingers (pinchLevel), once a frame. A finger that drags is no tap either.
 * - PINCH PREVIEW (Austin 2026-11-13: "The phone zoom in/out flickers and is mostly black during the
 *   zoom itself"): begin() comes before the pinch's first level and end() after its last, once each,
 *   so the game can draw the levels between by scaling the stage alone and size the renderer once,
 *   when the fingers lift (resizing it once a frame cleared the canvas after Pixi drew it, so
 *   most frames of a pinch showed black).
 * - The canvas takes every touch itself (touch-action: none), so the page never zooms or pans
 *   (style.css TOUCH PANELS keeps that for the rest of the page). The stick and Jump are their own
 *   elements with their own touches (js/touch-controls.js): a pinch on the street never reaches them.
 * - PAGE ZOOM TRAP (#1610): while iOS has the page itself zoomed (js/page-zoom-guard.js), the canvas
 *   lets the browser pinch and pan (touch-action manipulation), iOS's gesture events go through and a
 *   second finger starts no world zoom, so the player can pinch the page back out. A one-finger tap
 *   still acts. Back at scale 1 the canvas takes every touch again.
 * On a tablet the fingers move the computer's zoom (js/world-zoom.js worldZoom). Computers never install it.
 */
import { guardPageZoom } from './page-zoom-guard.js?v=6456fdc2';

/** A finger that strays this far (CSS px) from where it landed is a drag, not a tap. */
export const TAP_SLOP_PX = 18;
/** #2051: a finger down this long (ms), still where it landed, rests: a second one is a tap of its own, until they spread. */
export const REST_MS = 350;
/** #2051: the second finger's tap lifts within this (ms). */
export const REST_TAP_MS = 500;
/** #2051: a press called off is still a tap when its click comes within this (ms). */
export const CANCEL_CLICK_MS = 700;
/** Two fingers must spread or close this much (CSS px) before the zoom moves (a two-finger tap does nothing). */
export const PINCH_DEAD_PX = 6;

/**
 * PURE: the level after a pinch. `span` is how much bigger level 1 draws than level 0 (the stage's
 * scale ratio): the street grows by exactly the fingers' spread, so what is between them stays
 * between them. Held to `least`..1 (least: under 0 where the zoom goes farther than Wide), on the zoom's 1/100 grid.
 */
export function pinchLevel(startLevel, startDist, dist, span, least = 0) {
  const s = Number(span);
  const a = Number(startDist);
  const b = Number(dist);
  const z0 = Math.min(1, Math.max(least, Number(startLevel) || 0));
  if (!(s > 1.005) || !(a > 0) || !(b > 0)) return z0;
  const z = z0 + Math.log(b / a) / Math.log(s);
  return Math.round(Math.min(1, Math.max(least, z)) * 100) / 100;
}

/** PURE: whether a press was a tap (it never left TAP_SLOP_PX and no second finger came). */
export function isWorldTap({ dx = 0, dy = 0, pinched = false, cancelled = false } = {}, slop = TAP_SLOP_PX) {
  return !pinched && !cancelled && Math.hypot(Number(dx) || 0, Number(dy) || 0) <= slop;
}

/**
 * Wires the canvas. tap(e): the world's press handler, called on lift with the press's event.
 * getLevel / setLevel / span: the phone zoom and its scale ratio for the current street.
 * begin() / end(): a pinch that moves the level starts and ends (PINCH PREVIEW).
 * Returns { defer(e), destroy() }: defer(e) is true when the canvas's pointerdown should wait (a
 * real touch); synthetic presses (the stick's tap-through) act at once.
 */
export function installPinchZoom({ canvas, tap, getLevel, setLevel, least = () => 0, span = () => 1, begin = () => {}, end = () => {}, setData = () => {}, win = globalThis.window, now = () => Date.now() } = {}) {
  if (!canvas) return null;
  canvas.style.touchAction = 'none';
  const pageZoom = guardPageZoom(canvas, { win });
  const fingers = new Map();
  let press = null;
  /** #2051: the tap of a second finger beside a resting one, and the press the browser called off. */
  let beside = null;
  let calledOff = null;
  let pinch = null;
  let frame = 0;
  let want = null;
  let live = false;

  const spread = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const flush = () => {
    frame = 0;
    if (want == null) return;
    const v = want;
    want = null;
    setLevel(v);
  };
  const endPinch = () => {
    if (!pinch) return;
    if (frame && win?.cancelAnimationFrame) win.cancelAnimationFrame(frame);
    frame = 0;
    flush();
    pinch = null;
    if (live) {
      live = false;
      end();
    }
    setData('pinch', '');
  };
  /** No finger is on the street any more, whatever the browser said of them. */
  const letGo = () => {
    fingers.clear();
    press = null;
    beside = null;
    calledOff = null;
    endPinch();
  };
  const near = (e, p) => Math.hypot(e.clientX - p.x, e.clientY - p.y) <= TAP_SLOP_PX;
  const onDown = (e) => {
    if (e.pointerType !== 'touch' || !e.isTrusted) return;
    // The first finger on the whole page: any still kept is one whose lift never came.
    if (e.isPrimary && fingers.size) letGo();
    calledOff = null;
    const first = fingers.size === 1 ? [...fingers.values()][0] : null;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: now() });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
    if (fingers.size === 1) {
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, event: e, pinched: false, cancelled: false };
      return;
    }
    // A second finger: a pinch, never a tap.
    if (press) press.pinched = true;
    beside = first && now() - first.at >= REST_MS && Math.hypot(first.x - first.x0, first.y - first.y0) <= TAP_SLOP_PX
      ? { id: e.pointerId, x: e.clientX, y: e.clientY, event: e, at: now() }
      : null;
    // #1610: the page is zoomed: the pinch is the browser's (back out), not the world's.
    if (fingers.size === 2 && !pageZoom.zoomed()) {
      pinch = { dist: spread(), level: Number(getLevel()) || 0, moved: false };
      setData('pinch', 'on');
    }
  };
  const onMove = (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX;
    f.y = e.clientY;
    if (press && press.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP_PX) press.cancelled = true;
    if (!pinch || fingers.size < 2) return;
    const d = spread();
    // Beside a resting finger the second may stray as a tap does before it is a pinch, which then starts from there.
    if (!pinch.moved && Math.abs(d - pinch.dist) < (beside ? TAP_SLOP_PX : PINCH_DEAD_PX)) return;
    if (!pinch.moved) {
      live = true;
      if (beside) pinch.dist = d;
      beside = null;
      begin();
    }
    pinch.moved = true;
    want = pinchLevel(pinch.level, pinch.dist, d, span(), least());
    if (!frame) frame = win?.requestAnimationFrame ? win.requestAnimationFrame(flush) : (flush(), 0);
  };
  const onEnd = (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.delete(e.pointerId);
    const b = beside;
    if (b?.id === e.pointerId || !fingers.size) beside = null;
    const p = press;
    if (p && p.id === e.pointerId) {
      press = null;
      const ok = e.type === 'pointerup' && isWorldTap({ dx: e.clientX - p.x, dy: e.clientY - p.y, pinched: p.pinched, cancelled: p.cancelled });
      setData('worldTap', ok ? 'tap' : (p.pinched ? 'pinch' : 'drag'));
      if (ok) tap(p.event);
      else if (e.type === 'pointercancel' && !p.pinched && !p.cancelled) calledOff = { ...p, at: now() };
    }
    if (fingers.size < 2) endPinch();
    if (b?.id === e.pointerId && e.type === 'pointerup' && now() - b.at <= REST_TAP_MS && near(e, b)) {
      setData('worldTap', 'tap');
      tap(b.event);
    }
  };
  const onClick = (e) => {
    const p = calledOff;
    calledOff = null;
    if (!p || now() - p.at > CANCEL_CLICK_MS || !near(e, p)) return;
    setData('worldTap', 'tap');
    tap(p.event);
  };
  // Another element took the finger (its lift goes there), or the lift was heard already and it is not here.
  // (A moment later: a browser that says so ahead of the lift itself keeps its tap.)
  const onLost = (e) => {
    const { pointerId, clientX, clientY } = e;
    const f = fingers.get(pointerId);
    if (f) setTimeout(() => { if (fingers.get(pointerId) === f) onEnd({ type: 'lostpointercapture', pointerId, clientX, clientY }); }, 60);
  };
  const doc = canvas.ownerDocument;
  const onHidden = () => { if (doc?.visibilityState === 'hidden') letGo(); };
  // iOS: its own pinch gesture never zooms the page over the street, unless the page is zoomed
  // already (#1610): then it is the only way back out.
  const noGesture = (e) => {
    if (!pageZoom.zoomed()) e.preventDefault();
  };
  canvas.addEventListener('pointerdown', onDown, true);
  canvas.addEventListener('pointermove', onMove);
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, onEnd);
  canvas.addEventListener('lostpointercapture', onLost);
  canvas.addEventListener('click', onClick);
  win?.addEventListener?.('blur', letGo);
  doc?.addEventListener?.('visibilitychange', onHidden);
  canvas.addEventListener('gesturestart', noGesture);
  canvas.addEventListener('gesturechange', noGesture);
  return {
    defer: (e) => e?.pointerType === 'touch' && e.isTrusted === true && fingers.has(e.pointerId),
    destroy() {
      if (live) {
        live = false;
        end();
      }
      canvas.removeEventListener('pointerdown', onDown, true);
      canvas.removeEventListener('pointermove', onMove);
      for (const type of ['pointerup', 'pointercancel']) canvas.removeEventListener(type, onEnd);
      canvas.removeEventListener('lostpointercapture', onLost);
      canvas.removeEventListener('click', onClick);
      win?.removeEventListener?.('blur', letGo);
      doc?.removeEventListener?.('visibilitychange', onHidden);
      canvas.removeEventListener('gesturestart', noGesture);
      canvas.removeEventListener('gesturechange', noGesture);
      pageZoom.destroy();
    },
  };
}
