/**
 * PHONE HI & EMOTES (#1137; Austin 2026-12-09): a small 44 px icon on phones (Modern phone-layout) and tablets (#2136)
 * that taps open a 5-item fan-out (Hi, Happy, Surprise, Angry, Away), matching the desktop X hub feel.
 * Portrait: above Jump/Act on the right. Landscape: left of Act at Jump's foot. The top-right
 * 4-icon pill stays fixed per Phone Layout C.
 *
 * Interaction:
 * - Tapping the 44 px trigger fans out 5 round actions in an arc, with Hi closest to the right
 *   thumb for a quick two-tap greeting.
 * - Tapping Hi carries [data-say-hi] and bubbles to hi-signs-feature.js's existing click handler
 *   (key 5 / Say Hi in both solo and multiplayer), then closes the fan-out.
 * - Tapping Happy, Surprise or Angry dispatches the corresponding emote (onEmote -> game.js
 *   playEmoteKey, which plays on your avatar and broadcasts online via realtime-feature.js), then
 *   closes the fan-out. Away (#1744) dozes off as key 4 does; any tap wakes you.
 * - Tapping the trigger again, tapping outside (the scrim) or pressing Escape closes the fan-out.
 * - Hides cleanly whenever touch controls hide (full/half sheets, Map, open bag tray, Camera Mode,
 *   Decorate Mode, on-screen keyboard, boot/start card).
 *
 * A new mobile control (Glitch had no touch interface); registered as phone-hi-fan.
 * Pure geometry and state helpers are tested in tests/phone-hi.test.js.
 */

/** Trigger button diameter in CSS px (phone-layout.js HI_BTN). */
export const PHONE_HI_SIZE = 44;

/** Fan-out item bounding box in CSS px (44 px disc + 2 px gap + 16 px pill label). */
export const FAN_ITEM_W = 64;
export const FAN_ITEM_H = 62;

const EDGE = 8;
const PORTRAIT_RADIUS = 150;
const PORTRAIT_ANGLES = Object.freeze([206, 181, 156, 124, 97]);
const LANDSCAPE_RADIUS = 108;
const LANDSCAPE_ANGLES = Object.freeze([12, 56, 95, 137, 177]);

/** The five fan-out actions in thumb-reach order (Hi closest to the right thumb). */
export const PHONE_HI_ACTIONS = Object.freeze([
  Object.freeze({ id: 'hi', label: 'Hi', kind: 'hi', ariaLabel: 'Say hi' }),
  Object.freeze({ id: 'happy', label: 'Happy', kind: 'emote', emote: 'happy', ariaLabel: 'Happy emote' }),
  Object.freeze({ id: 'surprise', label: 'Surprise', kind: 'emote', emote: 'surprise', ariaLabel: 'Surprise emote' }),
  Object.freeze({ id: 'angry', label: 'Angry', kind: 'emote', emote: 'angry', ariaLabel: 'Angry emote' }),
  Object.freeze({ id: 'away', label: 'Away', kind: 'emote', emote: 'afk', ariaLabel: 'Away: doze off until you move' }),
]);

const ICONS = Object.freeze({
  wave: '<path d="M8.5 11.5V5.8a1.25 1.25 0 0 1 2.5 0v4.7"/><path d="M11 10.5V4.5a1.25 1.25 0 0 1 2.5 0v6"/><path d="M13.5 10.5V5.5a1.25 1.25 0 0 1 2.5 0v5.5"/><path d="M16 11V8a1.25 1.25 0 0 1 2.5 0v6a6 6 0 0 1-6 6h-1.2a5.5 5.5 0 0 1-4.3-2.1l-2.6-3.3a1.3 1.3 0 0 1 2-1.6L8.5 15v-3.5"/><path d="M4.5 7.5a5 5 0 0 1 1.8-2.8"/><path d="M19.5 4.7a5 5 0 0 1 1.8 2.8"/>',
  close: '<path d="M7 7l10 10M17 7L7 17"/>',
  happy: '<circle cx="12" cy="12" r="9"/><path d="M8.5 10.2c.4-.8 1.2-.8 1.6 0"/><path d="M13.9 10.2c.4-.8 1.2-.8 1.6 0"/><path d="M8.2 14.2a4.2 4.2 0 0 0 7.6 0"/>',
  surprise: '<circle cx="12" cy="12" r="9"/><circle cx="9.2" cy="9.8" r="1.2" fill="currentColor" stroke="none"/><circle cx="14.8" cy="9.8" r="1.2" fill="currentColor" stroke="none"/><ellipse cx="12" cy="15.2" rx="1.9" ry="2.4"/>',
  angry: '<circle cx="12" cy="12" r="9"/><path d="M7.8 8.8l3 1.4M16.2 8.8l-3 1.4"/><circle cx="9.2" cy="11.2" r="1" fill="currentColor" stroke="none"/><circle cx="14.8" cy="11.2" r="1" fill="currentColor" stroke="none"/><path d="M8.8 16.2a4 4 0 0 1 6.4 0"/>',
  afk: '<path d="M4 13h6l-6 7h6"/><path d="M13 4h7l-7 8h7"/>',
});

const svgOf = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, lo, hi) => (hi >= lo ? Math.min(hi, Math.max(lo, v)) : (lo + hi) / 2);

/**
 * PURE: where the 5 fan-out items sit in #game-root px around the trigger centre `(cx, cy)`.
 * Portrait fans up-and-left from the right-edge trigger; landscape fans in an upper arc over the
 * trigger. Every item stays inside the safe viewport bounds and clear of the trigger and siblings.
 * Returns `{ upright, cx, cy, items: [{ id, x, y, dx, dy }] }` where `dx`/`dy` are the spring-in
 * offsets from the trigger centre.
 */
export function phoneHiFanLayout({ cx, cy, width, height, upright = null, top = 0, bottom = null, safe = {}, actions = PHONE_HI_ACTIONS } = {}) {
  const W = Math.max(0, num(width));
  const H = Math.max(0, num(height));
  const isUpright = upright == null ? H > W : Boolean(upright);
  const st = Math.max(0, num(safe?.t));
  const sr = Math.max(0, num(safe?.r));
  const sb = Math.max(0, num(safe?.b));
  const sl = Math.max(0, num(safe?.l));
  const ox = num(cx, W - sr - 34);
  const oy = num(cy, H - sb - 160);
  const angles = isUpright ? PORTRAIT_ANGLES : LANDSCAPE_ANGLES;
  const radius = isUpright ? PORTRAIT_RADIUS : LANDSCAPE_RADIUS;
  const minX = sl + EDGE + FAN_ITEM_W / 2;
  const maxX = W - sr - EDGE - FAN_ITEM_W / 2;
  const minY = Math.max(st + EDGE, num(top, 0)) + FAN_ITEM_H / 2;
  const floor = bottom != null && Number.isFinite(Number(bottom)) ? Math.min(H - sb - EDGE, Number(bottom)) : H - sb - EDGE;
  const maxY = floor - FAN_ITEM_H / 2;

  const items = actions.map((action, i) => {
    const deg = angles[i] ?? (90 + i * 35);
    const rad = (deg * Math.PI) / 180;
    const rawX = ox + Math.cos(rad) * radius;
    const rawY = oy - Math.sin(rad) * radius;
    const x = Math.round(clamp(rawX, minX, maxX));
    const y = Math.round(clamp(rawY, minY, maxY));
    return {
      id: action.id,
      x,
      y,
      dx: Math.round(ox - x),
      dy: Math.round(oy - y),
    };
  });
  return { upright: isUpright, cx: Math.round(ox), cy: Math.round(oy), items };
}

/**
 * Mounts the 44 px phone Hi trigger inside `controls` (#touch-controls) and its scrim + 5-item
 * fan-out inside `root` (#game-root).
 * @param {Document} doc
 * @param {{ root: HTMLElement, controls: HTMLElement, regions?: () => any, onHi?: (() => void) | null, onEmote?: (kind: string) => void, setData?: (k: string, v: string) => void }} opts
 */
export function mountPhoneHi(doc, { root, controls, regions = () => null, onHi = null, onEmote = () => {}, setData = () => {} } = {}) {
  if (!doc || !root || !controls) return null;
  const win = doc.defaultView || globalThis;
  let open = false;

  const trigger = doc.createElement('button');
  trigger.type = 'button';
  trigger.className = 'touch-hi';
  trigger.setAttribute('data-touch-hi-trigger', '');
  trigger.setAttribute('aria-label', 'Say hi and emotes');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-haspopup', 'true');
  trigger.innerHTML = svgOf(ICONS.wave);
  controls.append(trigger);

  const scrim = doc.createElement('div');
  scrim.className = 'phone-hi-scrim';
  scrim.setAttribute('aria-hidden', 'true');
  scrim.hidden = true;

  const fan = doc.createElement('div');
  fan.className = 'phone-hi-fan';
  fan.setAttribute('role', 'group');
  fan.setAttribute('aria-label', 'Say hi and emotes');
  fan.hidden = true;

  const buttons = [];
  for (let i = 0; i < PHONE_HI_ACTIONS.length; i++) {
    const action = PHONE_HI_ACTIONS[i];
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = `phone-hi-item${action.kind === 'hi' ? ' is-hi' : ''}`;
    btn.setAttribute('data-phone-hi-action', action.id);
    btn.setAttribute('aria-label', action.ariaLabel);
    if (action.kind === 'hi') btn.setAttribute('data-say-hi', '');
    else if (action.emote) btn.setAttribute('data-emote', action.emote);
    btn.style.setProperty('--fan-i', String(i));
    const disc = doc.createElement('span');
    disc.className = 'phone-hi-disc';
    disc.setAttribute('aria-hidden', 'true');
    disc.innerHTML = svgOf(action.kind === 'hi' ? ICONS.wave : ICONS[action.emote] || ICONS.happy);
    const label = doc.createElement('span');
    label.className = 'phone-hi-label';
    label.textContent = action.label;
    btn.append(disc, label);
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      if (action.kind === 'hi') {
        // Let [data-say-hi] bubble to hi-signs-feature.js's document click handler.
        onHi?.();
      } else {
        e.stopPropagation();
        onEmote?.(action.emote);
      }
      setData('phoneHiLast', action.id);
      close();
    });
    fan.append(btn);
    buttons.push(btn);
  }

  root.append(scrim, fan);
  setData('phoneHiOpen', '0');

  /** A tablet has no phone regions: the pack row's own top. */
  function packTop(rr) {
    const row = doc.getElementById('pack-row')?.getBoundingClientRect?.();
    return row?.height > 0 ? row.top - rr.top : null;
  }

  function place() {
    const rr = root.getBoundingClientRect();
    const tr = trigger.getBoundingClientRect();
    if (!(rr.width > 0 && rr.height > 0 && tr.width > 0 && tr.height > 0)) return null;
    const reg = regions?.() || null;
    const cx = (tr.left + tr.right) / 2 - rr.left;
    const cy = (tr.top + tr.bottom) / 2 - rr.top;
    const lay = phoneHiFanLayout({
      cx,
      cy,
      width: rr.width,
      height: rr.height,
      // #2136: on a tablet it stands over Jump both ways round, at the screen's edge.
      upright: doc.documentElement?.classList?.contains('touch-tablet') || (reg ? reg.upright : rr.height > rr.width),
      top: reg?.notices?.top ?? 0,
      bottom: reg?.pack ? reg.pack.top : packTop(rr),
    });
    for (let i = 0; i < buttons.length; i++) {
      const p = lay.items[i];
      if (!p) continue;
      buttons[i].style.left = `${p.x}px`;
      buttons[i].style.top = `${p.y}px`;
      buttons[i].style.setProperty('--fan-fx', `${p.dx}px`);
      buttons[i].style.setProperty('--fan-fy', `${p.dy}px`);
    }
    return lay;
  }

  function setOpen(next) {
    const want = Boolean(next);
    if (want === open) return open;
    open = want;
    trigger.setAttribute('aria-expanded', String(open));
    trigger.setAttribute('aria-label', open ? 'Close hi and emotes' : 'Say hi and emotes');
    trigger.innerHTML = svgOf(open ? ICONS.close : ICONS.wave);
    controls.classList.toggle('is-hi-open', open);
    scrim.hidden = !open;
    fan.hidden = !open;
    if (open) place();
    setData('phoneHiOpen', open ? '1' : '0');
    return open;
  }

  function openFan() {
    return setOpen(true);
  }

  function close() {
    return setOpen(false);
  }

  const onTriggerDown = (e) => e.stopPropagation();
  const onTriggerClick = (e) => {
    e.stopPropagation();
    setOpen(!open);
  };
  const onScrimDown = (e) => e.stopPropagation();
  const onScrimClick = (e) => {
    e.stopPropagation();
    close();
  };
  const onKeyDown = (e) => {
    if (open && e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };
  const onResize = () => {
    if (!open) return;
    if (!place()) close();
  };

  trigger.addEventListener('pointerdown', onTriggerDown);
  trigger.addEventListener('click', onTriggerClick);
  scrim.addEventListener('pointerdown', onScrimDown);
  scrim.addEventListener('click', onScrimClick);
  doc.addEventListener('keydown', onKeyDown);
  win.addEventListener?.('resize', onResize);
  win.addEventListener?.('orientationchange', onResize);

  return {
    trigger,
    scrim,
    fan,
    open: openFan,
    close,
    toggle: () => setOpen(!open),
    isOpen: () => open,
    layout: place,
    destroy() {
      close();
      trigger.removeEventListener('pointerdown', onTriggerDown);
      trigger.removeEventListener('click', onTriggerClick);
      scrim.removeEventListener('pointerdown', onScrimDown);
      scrim.removeEventListener('click', onScrimClick);
      doc.removeEventListener('keydown', onKeyDown);
      win.removeEventListener?.('resize', onResize);
      win.removeEventListener?.('orientationchange', onResize);
      trigger.remove();
      scrim.remove();
      fan.remove();
    },
  };
}
