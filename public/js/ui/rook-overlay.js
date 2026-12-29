/**
 * I904: the clear layer a Rook attack's screen rooks climb on, over the pack, the top row and the player's
 * badge, as Glitch had it: TSMainView.as 313-320 adds rook_damage_container and rook_attack_container after
 * everything else in the main view, mouseEnabled = mouseChildren = false, and RookManager.as picks every
 * point on the whole stage. js/features/rook-scratch-feature.js decides what is drawn; this only draws it.
 *
 * - A page layer, not the Pixi canvas (the pack and the top row are page elements over that canvas). Each
 *   rook and each scar is one small canvas moved by its transform; a picture is drawn again only when its
 *   cell changes, so a still scar costs nothing. No full-window canvas and no second WebGL context.
 * - It takes no pointer and no key, and a screen reader does not see it.
 * - It is made with the first thing to draw and taken out of the page with the last (paint([]) or remove()).
 * - Windows that sit under the pack's level are cut out of it (clip-path), so nothing here covers one;
 *   menus, notices, dialogs and full-screen moments have a higher z-index and cover it by themselves.
 */

/** Windows, sheets, the open chat drawer and the attack's own card (who needs help): rooks and scars stay off them. */
export const KEEP_OFF = [
  '.map-panel',
  '.side-panel',
  '.ui-sheet',
  '.glitch-modal',
  '.quest-dialogue',
  '.familiar-dialog',
  '.mail-panel',
  '.home-panel',
  '.hst-win',
  '.hi-board',
  '.ur-calendar',
  '.make-panel',
  '.vendor-panel',
  '.pack-popover',
  '.pack-search-results',
  '.local-chat-dock.is-open',
  '.rook-waves-card',
  '[role="dialog"]',
].join(', ');
/** What a full-window shade shows its content in: the shade itself is not the window. */
const CARD = '.glitch-modal-card, .side-card, .quest-dialogue-card, [class$="-card"], [class*="-card "], [class$="-window"], [class*="-window "]';
/** The rows a rook lands on. */
export const PERCHES = ['.pack-row', '#wrap > .top-bar .hud-stats', '#wrap > .top-bar .hud-actions', '#street-nameplate'].join(', ');
/** Fields the player may be typing in. */
const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]), textarea, select, [contenteditable=""], [contenteditable="true"]';

const shown = (el) => {
  if (el.hidden || el.closest('[hidden]')) return null;
  const r = el.getBoundingClientRect();
  if (!(r.width > 8 && r.height > 8)) return null;
  const cs = getComputedStyle(el);
  return cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0' ? null : r;
};

/** The part of a client rect inside the window, or null. */
export function clampRect(r, w, h) {
  const x = Math.max(0, r.left);
  const y = Math.max(0, r.top);
  const x2 = Math.min(w, r.right);
  const y2 = Math.min(h, r.bottom);
  return x2 - x > 4 && y2 - y > 4 ? { x, y, w: x2 - x, h: y2 - y } : null;
}

/** What is on the page now: { w, h, windows, typing, perches }, rects in CSS px. */
export function readPage(doc = document) {
  const win = doc.defaultView;
  const w = win.innerWidth;
  const h = win.innerHeight;
  const windows = [];
  for (const el of doc.querySelectorAll(KEEP_OFF)) {
    let r = shown(el);
    if (!r) continue;
    if (r.width >= w * 0.95 && r.height >= h * 0.95) {
      const card = el.querySelector(CARD);
      r = (card && shown(card)) || r;
    }
    const c = clampRect(r, w, h);
    if (c) windows.push(c);
  }
  const focus = doc.activeElement;
  const box = focus?.matches?.(TYPING) ? shown(focus) : null;
  const typing = box ? clampRect({ left: box.left - 12, top: box.top - 12, right: box.right + 12, bottom: box.bottom + 12 }, w, h) : null;
  const perches = [];
  for (const el of doc.querySelectorAll(PERCHES)) {
    const r = shown(el);
    const c = r && clampRect(r, w, h);
    if (c && c.w > 60) perches.push(c);
  }
  return { w, h, windows, typing, perches };
}

/** The clip that leaves the rects out of a w x h layer ('' with none). Each hole is joined, so overlaps stay holes. */
export function cutOut(rects, w, h) {
  if (!rects.length) return '';
  // Bands between every top and bottom edge: in each, the spans no rect covers. Plain boxes, so two windows over each other never cancel out.
  const ys = [...new Set([0, h, ...rects.flatMap((r) => [r.y, r.y + r.h])])].sort((a, b) => a - b);
  let d = '';
  for (let i = 0; i + 1 < ys.length; i++) {
    const y0 = ys[i];
    const y1 = ys[i + 1];
    let x = 0;
    const row = rects.filter((r) => r.y < y1 && r.y + r.h > y0).sort((a, b) => a.x - b.x);
    for (const r of [...row, { x: w, w: 0 }]) {
      if (r.x > x) d += `M${Math.round(x)} ${Math.round(y0)}H${Math.round(r.x)}V${Math.round(y1)}H${Math.round(x)}Z`;
      x = Math.max(x, r.x + r.w);
    }
  }
  return `path("${d || 'M0 0Z'}")`;
}

/**
 * paint(list, k): list = [{ id, group: 'damage' | 'rooks', x, y, r, wh, image, cell: [page, x, y, w, h, ox, oy, zoom],
 * key, cols, left }] in view px, k = CSS px a view px. An id not in the list goes; an empty list takes the layer away.
 */
export function createRookOverlay({ doc = document, parent = () => doc.getElementById('wrap') || doc.body } = {}) {
  let root = null;
  let groups = null;
  let clip = '';
  const items = new Map();

  const make = () => {
    root = doc.createElement('div');
    root.className = 'rook-overlay';
    root.setAttribute('aria-hidden', 'true');
    groups = {};
    for (const g of ['damage', 'rooks']) {
      groups[g] = doc.createElement('div');
      root.appendChild(groups[g]);
    }
    clip = '';
    parent().appendChild(root);
  };
  const drop = (item) => {
    item.el.width = 0;
    item.el.height = 0;
    item.el.remove();
  };
  const remove = () => {
    for (const item of items.values()) drop(item);
    items.clear();
    root?.remove();
    root = null;
    groups = null;
  };

  return {
    get root() {
      return root;
    },
    get size() {
      return items.size;
    },
    setClip(path) {
      if (!root || path === clip) return;
      clip = path;
      root.style.clipPath = path;
    },
    paint(list, k) {
      if (!list.length) {
        if (root) remove();
        return;
      }
      if (!root) make();
      const live = new Set();
      for (const s of list) {
        live.add(s.id);
        let item = items.get(s.id);
        if (!item) {
          const el = doc.createElement('canvas');
          item = { el, ctx: el.getContext('2d'), key: '' };
          items.set(s.id, item);
          groups[s.group].appendChild(el);
        }
        const [, sx, sy, w, h, ox, oy, z] = s.cell;
        if (item.key !== s.key) {
          item.key = s.key;
          const [c0, c1] = s.cols || [0, w];
          // A canvas only grows, so a rook's next picture does not make a new one.
          if (item.el.width < w || item.el.height < h) {
            item.el.width = Math.max(item.el.width, w);
            item.el.height = Math.max(item.el.height, h);
          } else item.ctx.clearRect(0, 0, item.el.width, item.el.height);
          item.ctx.drawImage(s.image, sx + c0, sy, c1 - c0, h, c0, 0, c1 - c0, h);
        }
        const size = (s.wh / 600) * k;
        item.el.style.transform = `translate(${(s.x * k).toFixed(2)}px, ${(s.y * k).toFixed(2)}px) rotate(${s.r.toFixed(2)}deg) translate(${(ox * size).toFixed(2)}px, ${(oy * size).toFixed(2)}px) scale(${(size / z).toFixed(4)})`;
      }
      for (const [id, item] of items) {
        if (live.has(id)) continue;
        drop(item);
        items.delete(id);
      }
    },
    remove,
  };
}
