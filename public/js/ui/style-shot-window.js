/**
 * I1405: a whole street (or back yard) in the picked style, as one wide picture over the Change Style window,
 * with Cancel and the price to change under it. HouseStylesDialog.as onElementClick opened the style's own
 * picture so (LightBox, choice.main_image, its buttons Cancel and "Change for N"). Ours is your own street,
 * drawn by the camera's whole-place picture, and it is asked for with a button: the live preview behind the
 * list stays as it was.
 *
 * DOM only. `draw()` gives a canvas or null; it is asked once a window, never two at a time, and a picture that
 * comes after the window shut is let go (its canvas emptied: a phone keeps little of it).
 */
import { isOn, markOff } from './why-off.js?v=98613a13';

const el = (tag, attrs = {}, kids = []) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') n.textContent = v;
    else if (k === 'onclick') n.addEventListener('click', v);
    else if (v === true) n.setAttribute(k, '');
    else if (v != null && v !== false) n.setAttribute(k, v);
  }
  n.append(...kids);
  return n;
};

/** The picture is never shown lower than this: a long street on a narrow screen scrolls sideways instead. */
export const SHOT_MIN_H = 100;

/** PURE: how wide the picture shows, in CSS px: the window's width, less where that is too tall for it (`maxH`), more where it is too low. */
export function shotShownWidth(w, h, room, maxH = Infinity, minH = SHOT_MIN_H) {
  if (!(w > 0) || !(h > 0)) return Math.max(0, room);
  return Math.round(Math.max(Math.min(room, (maxH * w) / h), (minH * w) / h));
}

export const SHOT_CSS = `
.hs-whole-shade{position:absolute;inset:0;z-index:calc(var(--z-panel) + 11);background:color-mix(in srgb, var(--c-sand-24) 45%, transparent)}
#game-root .homes-styles.hs-whole{top:50%;bottom:auto;transform:translate(-50%,-50%);z-index:calc(var(--z-panel) + 12);width:min(960px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:hidden}
.hs-whole .hs-whole-pic{position:relative;flex:0 1 auto;margin:var(--sp-3) var(--sp-5) 0;min-height:${SHOT_MIN_H}px;display:flex;overflow:auto hidden;border-radius:var(--radius-lg);background:var(--surface-parchment)}
.hs-whole .hs-whole-pic canvas{display:block;flex:none;max-width:none;margin:auto}
.hs-whole .hs-whole-pic p{margin:auto;padding:var(--sp-5);font-size:var(--fs-sm);text-align:center}
.hs-whole .hs-whole-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--sp-3) var(--sp-4);padding:var(--sp-4) var(--sp-6) var(--sp-5)}
.hs-whole .hs-whole-foot small{font-size:var(--fs-sm)}
.hs-whole .hs-whole-foot .hs-actions{margin-left:auto}
.hs-whole .hs-actions button[aria-disabled="true"]{opacity:.45;cursor:not-allowed}
`;

let open = null;
/** The draw under way, if any: the next one waits for it. */
let drawing = Promise.resolve();

export const styleShotOpen = () => Boolean(open);

export function closeStyleShot() {
  open?.close();
}

/**
 * @param {{ host: HTMLElement, title: string, caption: string, waiting: string, failed: string,
 *   cancel: string, change: string, changeOff?: string, closeLabel?: string,
 *   draw: (size: { width: number }) => Promise<HTMLCanvasElement|null>, lookAt?: () => number, onChange: () => void,
 *   onClose?: () => void }} o `changeOff`: why Change cannot be pressed; `lookAt`: 0 to 1, what a picture wider than
 *   the window starts on.
 */
export function openStyleShot(o) {
  closeStyleShot();
  const back = document.activeElement;
  const pic = el('div', { class: 'hs-whole-pic', tabindex: '-1' }, [el('p', { role: 'status', text: o.waiting })]);
  const change = markOff(el('button', { type: 'button', class: 'primary', id: 'homes-style-whole-change', text: o.change }), o.changeOff);
  const cancel = el('button', { type: 'button', id: 'homes-style-whole-cancel', text: o.cancel });
  const x = el('button', { class: 'hb-close', type: 'button', 'aria-label': o.closeLabel || 'Close', text: '×' });
  const root = el('section', { class: 'homes-styles hs-whole', id: 'homes-style-whole', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title }, [
    el('header', {}, [el('h3', { text: o.title }), x]),
    pic,
    el('div', { class: 'hs-whole-foot' }, [el('small', { text: o.caption }), el('div', { class: 'hs-actions' }, [cancel, change])]),
  ]);
  const shade = el('div', { class: 'hs-whole-shade', 'aria-hidden': 'true' });
  let canvas = null;
  const fit = () => {
    if (!canvas) return;
    const tall = (shade.offsetHeight || Infinity) - 24 - (root.offsetHeight - pic.offsetHeight);
    const w = shotShownWidth(canvas.width, canvas.height, pic.clientWidth, Math.max(SHOT_MIN_H, tall));
    // style.css sizes every canvas in the game root to its full width, !important.
    canvas.style.setProperty('width', `${w}px`, 'important');
    canvas.style.setProperty('height', `${Math.round((w * canvas.height) / canvas.width)}px`, 'important');
  };
  const me = {
    close() {
      if (open !== me) return;
      open = null;
      window.removeEventListener('resize', fit);
      if (canvas) canvas.width = canvas.height = 0;
      canvas = null;
      shade.remove();
      root.remove();
      if (back?.isConnected) back.focus?.({ preventScroll: true });
      o.onClose?.();
    },
  };
  open = me;
  const shut = () => me.close();
  x.addEventListener('click', shut);
  cancel.addEventListener('click', shut);
  shade.addEventListener('click', shut);
  change.addEventListener('click', () => {
    if (!isOn(change)) return;
    me.close();
    o.onChange();
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      me.close();
    } else if (e.key === 'Tab') {
      // The window over it is the only one to tab in.
      const stops = [...root.querySelectorAll('button:not(:disabled)')];
      const at = stops.indexOf(document.activeElement);
      const next = e.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
      e.preventDefault();
      stops[next]?.focus();
    } else e.stopPropagation();
  });
  window.addEventListener('resize', fit);
  o.host.append(shade, root);
  cancel.focus({ preventScroll: true });
  const before = drawing;
  drawing = (async () => {
    await before;
    if (open !== me) return;
    let drawn = null;
    try {
      drawn = await o.draw({ width: pic.clientWidth });
    } catch { /* said below */ }
    if (open !== me) {
      if (drawn) drawn.width = drawn.height = 0;
      return;
    }
    if (!drawn?.width) {
      pic.replaceChildren(el('p', { role: 'status', text: o.failed }));
      return;
    }
    canvas = drawn;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${o.title}. ${o.caption}`);
    pic.replaceChildren(canvas);
    fit();
    const spare = canvas.offsetWidth - pic.clientWidth;
    if (spare > 0) pic.scrollLeft = Math.max(0, Math.min(spare, canvas.offsetWidth * (o.lookAt?.() ?? 0.5) - pic.clientWidth / 2));
  })();
  return drawing;
}
