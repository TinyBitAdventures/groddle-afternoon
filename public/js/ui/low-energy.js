/**
 * Low energy where you are looking (ideas I892 and I397, ours; Austin 2026-12-28): two players croaked while sorting their
 * bags. Glitch's only warning was a line of chat a minute under 10% (inc_metabolics.js 158-164), which stays, and the game's
 * other one is a ring at the top of the screen.
 *
 * - Under 20% (js/vitals.js) a button stands beside the pack: Low energy, Eat (F). It stays there as bags open and close
 *   (W532, Austin 2027-01-01: it jumped to the top of each bag); with no room beside, over the pack's right end (pillSpot).
 * - Under 10% it is red, and the edges of the screen glow red, slowly in and out (still, with less motion). The glow is
 *   under every button and window and takes no click.
 * - The first one is a word in passing (#2127: on a phone it stood there for good, over windows too): it goes by itself after
 *   LOW_STAYS_MS, or at the ×, until energy is under 10% or has come back up and gone down again.
 * - The × on the red one puts it away until your energy drops further.
 * - It stands under every window: one that reaches the pack covers it.
 * - Nothing while there is no eating: in Hell, decorating, in Camera Mode, or where the tutorial hides energy or the pack.
 *
 * QA: canvas data lowEnergy ('', 'low', 'critical', 'away').
 */
import { vitalLevel } from '../vitals.js?v=5f95ff2b';

export const LOW_ENERGY_TEXT = Object.freeze({ low: 'Low energy', critical: 'Very low energy', eat: 'Eat', key: 'F', away: 'Hide until it drops further' });

/** Put away, it comes back when energy has dropped this share of the most it can be. */
export const DROP_SHARE = 0.03;

/** How long the first warning stays; the ring at the top keeps its colour. */
export const LOW_STAYS_MS = 12000;

/** PURE: what to show: '' | 'low' | 'critical', `away`, the energy it was put away at (null: it was not), and `said`, whether the first warning has been given. */
export function lowEnergyState({ now = 0, max = 0, busy = false, away = null, said = false } = {}) {
  const level = vitalLevel(now, max);
  if (level === 'ok') return { show: '', away: null, said: false };
  if (busy || (level === 'low' && said)) return { show: '', away, said };
  if (away != null && now > away - Math.max(1, max * DROP_SHARE)) return { show: '', away, said };
  return { show: level, away: null, said };
}

const SIDE_GAP = 10;
const EDGE = 8;

/**
 * PURE (W532): where the button stands, { left, bottom } in px in the game's box. All rects are page px ({ left, top, right,
 * bottom }); `tray` the open bag's or null, `blocks` what else may stand beside the pack (the Social drawer). Beside the
 * pack row when it fits there: no bag opens that far. Else over the row's right end, lifted straight up only by a bag that
 * would cover it. A phone keeps it at `mid` (between the stick and Jump), over the open bag.
 */
export function pillSpot({ box, row, tray = null, blocks = [], width = 0, height = 34, mid = null, beside = true }) {
  const at = (left, bottom) => ({ left: Math.round(Math.max(EDGE, Math.min(box.right - box.left - width - EDGE, left - box.left))), bottom: Math.round(box.bottom - bottom) });
  if (mid != null) return at(mid - width / 2, (tray ? Math.min(row.top, tray.top) : row.top) - EDGE);
  const hits = (r, s) => r && r.right > r.left && r.bottom > r.top && r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top;
  const centre = (row.top + row.bottom) / 2;
  const side = { left: row.right + SIDE_GAP, right: row.right + SIDE_GAP + width, top: centre - height / 2, bottom: centre + height / 2 };
  if (beside && side.right + EDGE <= box.right && !blocks.some((b) => hits(b, side))) return at(side.left, side.bottom);
  const over = { left: row.right - 4 - width, right: row.right - 4, top: row.top - EDGE - height, bottom: row.top - EDGE };
  return at(over.left, hits(tray, over) ? tray.top - EDGE : over.bottom);
}

/**
 * `root` #game-root; `eat()` opens Eat what?; `busy()` true while there is no eating; `mark(text)` QA.
 * Returns { sync(now, max) }, for the HUD's every update.
 */
export function mountLowEnergy({ root, eat, busy = () => false, mark = () => {}, doc = root?.ownerDocument || globalThis.document } = {}) {
  if (!root) return null;
  const el = (tag, attrs, ...kids) => {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    node.append(...kids);
    return node;
  };
  const edges = el('div', { class: 'low-energy-edges', 'aria-hidden': 'true' });
  const words = el('span', { class: 'low-energy-words' });
  const go = el('button', { type: 'button', class: 'low-energy-eat' }, LOW_ENERGY_TEXT.eat, el('kbd', {}, LOW_ENERGY_TEXT.key));
  const shut = el('button', { type: 'button', class: 'low-energy-away', 'aria-label': LOW_ENERGY_TEXT.away, title: LOW_ENERGY_TEXT.away }, '×');
  const pill = el('div', { class: 'low-energy-pill', role: 'status' }, words, go, shut);
  edges.hidden = true;
  pill.hidden = true;
  root.append(edges, pill);

  let away = null;
  let said = false;
  /** How long the first warning has shown, and when that was last counted. */
  let shown = 0;
  let at = 0;
  let last = [0, 0];
  let show = '';
  let dismissTimer = 0;
  let rafId = 0;
  let watching = false;
  let resizeObs = null;
  let bagObs = null;
  let lastBottom = '';
  let lastLeft = '';
  let lastInset = '';

  const win = doc.defaultView || globalThis.window;

  /**
   * Where pillSpot says. The glow keeps to the world: Classic's frame round it stays clean.
   *
   * #2225: batch all DOM geometry reads before any style writes and cache written strings so unchanged layout never triggers
   * forced synchronous layout or style invalidation.
   */
  function place() {
    // Phase 1: batch all DOM reads before any style writes.
    const row = doc.getElementById('pack-row')?.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    if (!row?.height || !box.height) return;
    const bag = doc.getElementById('pack-bag');
    const tray = bag && !bag.hidden ? bag.getBoundingClientRect() : null;
    const isPhone = Boolean(doc.documentElement?.classList?.contains?.('touch-phone'));
    const isClassic = doc.documentElement?.dataset?.ui === 'classic';
    const stick = isPhone ? doc.querySelector('.touch-stick-base')?.getBoundingClientRect() : null;
    const jump = isPhone ? doc.querySelector('.touch-jump')?.getBoundingClientRect() : null;
    const drawer = isPhone || isClassic ? null : doc.getElementById('local-chat-dock')?.getBoundingClientRect();
    const width = pill.offsetWidth || 0;
    const height = pill.offsetHeight || 34;
    const world = show === 'critical' ? root.querySelector('canvas')?.getBoundingClientRect() : null;

    // Phase 2: compute target positions from the snapshot.
    const top = tray?.height ? Math.min(row.top, tray.top) : row.top;
    // Between the stick's ring (its box is wider) and Jump.
    const mid = !isPhone ? null : stick?.width && jump?.width ? (stick.right + jump.left) / 2 : box.left + box.width / 2;
    const spot = pillSpot({ box, row, tray: tray?.height ? tray : null, blocks: [drawer], width, height, mid, beside: !isClassic });
    const nextBottom = `${spot.bottom}px`;
    const nextLeft = `${spot.left}px`;
    // Classic's pack stands on a panel of its own, over the world's foot.
    const foot = isClassic ? Math.min(world?.bottom ?? 0, top - 6) : world?.bottom;
    const nextInset = world?.width
      ? `${Math.round(world.top - box.top)}px ${Math.round(box.right - world.right)}px ${Math.round(box.bottom - foot)}px ${Math.round(world.left - box.left)}px`
      : '';

    // Phase 3: write only changed style values.
    if (nextBottom !== lastBottom) {
      lastBottom = nextBottom;
      pill.style.bottom = nextBottom;
    }
    if (nextLeft !== lastLeft) {
      lastLeft = nextLeft;
      pill.style.left = nextLeft;
    }
    if (nextInset && nextInset !== lastInset) {
      lastInset = nextInset;
      edges.style.inset = nextInset;
    }
  }

  function schedulePlace() {
    if (!show || rafId) return;
    if (typeof globalThis.requestAnimationFrame === 'function') {
      rafId = globalThis.requestAnimationFrame(() => {
        rafId = 0;
        if (show) place();
      });
    } else {
      place();
    }
  }

  function startWatchers() {
    if (watching) return;
    watching = true;
    win?.addEventListener?.('resize', schedulePlace);
    const RO = win?.ResizeObserver || globalThis.ResizeObserver;
    if (typeof RO === 'function') {
      resizeObs = new RO(schedulePlace);
      for (const target of [root, doc.getElementById('pack-row'), doc.getElementById('pack-bag'), pill]) {
        if (target) resizeObs.observe(target);
      }
    }
    const MO = win?.MutationObserver || globalThis.MutationObserver;
    const bag = doc.getElementById('pack-bag');
    if (typeof MO === 'function' && bag) {
      bagObs = new MO(schedulePlace);
      bagObs.observe(bag, { attributes: true, attributeFilter: ['hidden'] });
    }
  }

  function stopWatchers() {
    if (!watching) return;
    watching = false;
    win?.removeEventListener?.('resize', schedulePlace);
    resizeObs?.disconnect();
    resizeObs = null;
    bagObs?.disconnect();
    bagObs = null;
    if (rafId && typeof globalThis.cancelAnimationFrame === 'function') {
      globalThis.cancelAnimationFrame(rafId);
    }
    rafId = 0;
  }

  function clearDismissTimer() {
    if (dismissTimer) {
      clearTimeout(dismissTimer);
      dismissTimer = 0;
    }
  }

  function armDismissTimer() {
    clearDismissTimer();
    const wait = Math.max(50, LOW_STAYS_MS - shown);
    dismissTimer = setTimeout(() => {
      dismissTimer = 0;
      if (show === 'low') {
        shown = LOW_STAYS_MS;
        sync(...last);
      }
    }, wait);
  }

  function draw(next) {
    if (next !== show) {
      show = next;
      if (next) {
        words.textContent = LOW_ENERGY_TEXT[next];
        pill.dataset.level = next;
        doc.documentElement.dataset.lowEnergy = next;
      } else delete doc.documentElement.dataset.lowEnergy;
      pill.hidden = !next;
      edges.hidden = next !== 'critical';
      if (next) startWatchers();
      else stopWatchers();
      if (next === 'low') armDismissTimer();
      else clearDismissTimer();
    }
    if (next) place();
    mark(next || (away != null || said ? 'away' : ''));
  }

  function sync(now, max) {
    last = [Number(now) || 0, Number(max) || 0];
    const t = Date.now();
    if (show === 'low') shown += Math.min(1000, Math.max(0, t - at));
    at = t;
    if (shown >= LOW_STAYS_MS) said = true;
    const s = lowEnergyState({ now: last[0], max: last[1], busy: Boolean(busy()), away, said });
    away = s.away;
    said = s.said;
    if (!said && shown >= LOW_STAYS_MS) shown = 0;
    draw(s.show);
  }

  // The world keeps the keys after a click (js/ui/focus-return.js); from the keyboard F is quicker.
  go.addEventListener('click', () => eat());
  shut.addEventListener('click', () => {
    if (show === 'low') said = true;
    else away = last[0];
    sync(...last);
  });
  return { sync };
}
