/**
 * WATER ALL BY TOUCH (#1789, Austin 2026-12-24): the bed's own Water all is reached through a thin strip
 * along the bed's front or its name (js/garden-view.js gardenHitBoxes). Under a thumb a plot takes that
 * tap and one plot gets watered. While you stand by a bed with dry plots, the on-screen controls have a
 * round Water all button beside Act, with the count of dry plots. It runs the bed's own verb (its energy, the can's wear,
 * a shared garden's rules), and is there only when the verb would work: a Watering Can in the pack and energy left.
 * A new idea, not Glitch's: Glitch had no touch controls, and its can watered one plot at a time.
 *
 * WITH A MOUSE (#1890, ours): the same strip and name were all a computer had, a plot takes nearly every
 * click on a bed, and the Enter hint lies over the name once a plot is lit. So a bed with two dry plots or
 * more carries the same button over its name (mountWaterAllChip), while you stand by it or point at it. A
 * click on a plot still waters that plot, as in Glitch (GardenView.as onPlotClick 454-538).
 *
 * QA: canvas data waterAllButton (the count on the button, empty while it is away).
 */

/** How far past a bed's sides, and over or under its front, the feet may be (world px). */
export const WATER_ALL_SIDE = 70;
export const WATER_ALL_RISE = 90;

/**
 * PURE: the bed to offer Water all on: the nearest of `beds` ({ x, y, w } its front's middle and width,
 * with anything else the caller keeps on it) the feet (`x`, `y`) stand by; null when none is.
 */
export function bedAtHand(beds, { x, y } = {}, { side = WATER_ALL_SIDE, rise = WATER_ALL_RISE } = {}) {
  let best = null;
  let bestD = Infinity;
  for (const b of beds || []) {
    const d = Math.abs(b.x - x);
    if (!(d <= (Number(b.w) || 0) / 2 + side) || !(Math.abs(b.y - y) <= rise) || d >= bestD) continue;
    best = b;
    bestD = d;
  }
  return best;
}

/** Mounts the button into `controls` (#touch-controls). `onPress` runs a tap. Returns { el, show(count), destroy }. */
export function mountWaterAllButton(doc, { controls, icon = '', onPress = () => {}, setData = () => {} } = {}) {
  if (!doc || !controls) return null;
  const el = doc.createElement('button');
  el.type = 'button';
  el.className = 'touch-water';
  el.hidden = true;
  const img = doc.createElement('img');
  img.src = icon;
  img.alt = '';
  img.draggable = false;
  const words = doc.createElement('span');
  words.textContent = 'Water all';
  const badge = doc.createElement('b');
  el.append(img, words, badge);
  el.addEventListener('click', (e) => {
    e.preventDefault();
    onPress();
  });
  controls.append(el);
  let shown = 0;
  return {
    el,
    show(count) {
      const n = Math.max(0, Math.floor(Number(count) || 0));
      if (n === shown) return;
      shown = n;
      el.hidden = !n;
      badge.textContent = n ? String(n) : '';
      el.setAttribute('aria-label', n === 1 ? 'Water all: 1 dry plot' : `Water all: ${n} dry plots`);
      setData('waterAllButton', n ? String(n) : '');
    },
    destroy: () => el.remove(),
  };
}

/** With a mouse the button is for several plots: one dry plot is one click on it. */
export const WATER_ALL_CHIP_MIN = 2;
/** How long a bed the pointer left keeps its button (ms), so the way from a plot to the button never loses it. */
export const WATER_ALL_CHIP_KEEP_MS = 1500;

/**
 * PURE: the chip's top left in #game-root px: centred over the bed's name (`name` { x: its middle, top }),
 * kept inside `room` { left, top, right (px in from the right edge), w } and under `clear` (the street map's box).
 */
export function waterAllChipPlace({ name, size, room, clear = null, gap = 8 }) {
  const left = room.left ?? 8;
  const x = Math.max(left, Math.min(name.x - size.w / 2, room.w - (room.right ?? 8) - size.w));
  let y = Math.max(room.top ?? 0, name.top - gap - size.h);
  if (clear && x < clear.right && x + size.w > clear.left && y < clear.bottom && y + size.h > clear.top) y = clear.bottom + 4;
  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * The button over a bed's name, for a mouse, in `root` (#game-root). show(count, { energy, busy }) (0 hides it;
 * `busy`: a verb is running, so it stays where it is, dimmed), place(at) and size() for the frame, pointed()
 * while the pointer is on it.
 */
export function mountWaterAllChip(doc, { root, icon = '', onPress = () => {}, setData = () => {} } = {}) {
  if (!doc || !root) return null;
  const el = doc.createElement('button');
  el.type = 'button';
  el.className = 'water-all-chip';
  el.hidden = true;
  const img = doc.createElement('img');
  img.src = icon;
  img.alt = '';
  img.draggable = false;
  const words = doc.createElement('span');
  words.textContent = 'Water all';
  const badge = doc.createElement('b');
  el.append(img, words, badge);
  el.addEventListener('click', (e) => {
    e.preventDefault();
    onPress();
  });
  let over = false;
  el.addEventListener('pointerenter', () => { over = true; });
  el.addEventListener('pointerleave', () => { over = false; });
  root.append(el);
  let shown = '';
  let at = '';
  let box = null;
  return {
    el,
    pointed: () => over && !el.hidden,
    shown: () => !el.hidden,
    show(count, { energy = 0, busy = false } = {}) {
      const n = Math.max(0, Math.floor(Number(count) || 0));
      const key = n ? `${n}|${energy}|${busy ? 1 : 0}` : '';
      if (key === shown) return;
      shown = key;
      box = null;
      el.hidden = !n;
      if (!n) over = false;
      el.classList.toggle('is-busy', Boolean(busy));
      badge.textContent = n ? String(n) : '';
      const said = `Water all: ${n} dry plots${energy > 0 ? `, ${energy} energy` : ''}`;
      el.title = said;
      el.setAttribute('aria-label', said);
      setData('waterAllButton', n ? String(n) : '');
    },
    size() {
      box ||= { w: el.offsetWidth, h: el.offsetHeight };
      return box;
    },
    place({ x, y }) {
      const t = `translate(${x}px, ${y}px)`;
      if (t === at) return;
      at = t;
      el.style.transform = t;
    },
    destroy: () => el.remove(),
  };
}
