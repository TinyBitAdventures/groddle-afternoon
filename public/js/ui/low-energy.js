/**
 * Low energy where you are looking (ideas I892 and I397, ours; Austin 2026-12-28): two players croaked while sorting their
 * bags. Glitch's only warning was a line of chat a minute under 10% (inc_metabolics.js 158-164), which stays, and the game's
 * other one is a ring at the top of the screen.
 *
 * - Under 20% (js/vitals.js) a button stands over the pack, or over the bag open above it: Low energy, Eat (F).
 * - Under 10% it is red, and the edges of the screen glow red, slowly in and out (still, with less motion). The glow is
 *   under every button and window and takes no click.
 * - The × puts both away until your energy drops further, or has come back up and gone down again.
 * - Nothing while there is no eating: in Hell, decorating, in Camera Mode, or where the tutorial hides energy or the pack.
 *
 * QA: canvas data lowEnergy ('', 'low', 'critical', 'away').
 */
import { vitalLevel } from '../vitals.js?v=5efac5f3';

export const LOW_ENERGY_TEXT = Object.freeze({ low: 'Low energy', critical: 'Very low energy', eat: 'Eat', key: 'F', away: 'Hide until it drops further' });

/** Put away, it comes back when energy has dropped this share of the most it can be. */
export const DROP_SHARE = 0.03;

/** PURE: what to show: '' | 'low' | 'critical', and `away`, the energy it was put away at (null: it was not). */
export function lowEnergyState({ now = 0, max = 0, busy = false, away = null } = {}) {
  const level = vitalLevel(now, max);
  if (level === 'ok') return { show: '', away: null };
  if (busy) return { show: '', away };
  if (away != null && now > away - Math.max(1, max * DROP_SHARE)) return { show: '', away };
  return { show: level, away: null };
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
  let last = [0, 0];
  let show = '';
  let timer = 0;

  /**
   * Over the right end of the pack row, or of the open bag's tray, whichever is higher: a slot's tip opens over the left. On a
   * phone in the middle, between the stick and Jump. The glow keeps to the world: Classic's frame round it stays clean.
   */
  function place() {
    const row = doc.getElementById('pack-row')?.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    if (!row?.height || !box.height) return;
    const bag = doc.getElementById('pack-bag');
    const tray = bag && !bag.hidden ? bag.getBoundingClientRect() : null;
    const top = tray?.height ? Math.min(row.top, tray.top) : row.top;
    pill.style.bottom = `${Math.round(box.bottom - top + 8)}px`;
    const under = tray?.height ? tray : row;
    const left = doc.documentElement.classList.contains('touch-phone') ? box.left + (box.width - pill.offsetWidth) / 2 : under.right - 4 - pill.offsetWidth;
    pill.style.left = `${Math.round(Math.max(8, Math.min(box.width - pill.offsetWidth - 8, left - box.left)))}px`;
    const world = root.querySelector('canvas')?.getBoundingClientRect();
    // Classic's pack stands on a panel of its own, over the world's foot.
    const foot = doc.documentElement.dataset.ui === 'classic' ? Math.min(world?.bottom ?? 0, top - 6) : world?.bottom;
    if (world?.width) edges.style.inset = `${Math.round(world.top - box.top)}px ${Math.round(box.right - world.right)}px ${Math.round(box.bottom - foot)}px ${Math.round(world.left - box.left)}px`;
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
      clearInterval(timer);
      // A bag opens and closes, the window changes size: it keeps its place while it shows.
      timer = next ? setInterval(() => sync(...last), 250) : 0;
    }
    if (next) place();
    mark(next || (away != null ? 'away' : ''));
  }

  function sync(now, max) {
    last = [Number(now) || 0, Number(max) || 0];
    const s = lowEnergyState({ now: last[0], max: last[1], busy: Boolean(busy()), away });
    away = s.away;
    draw(s.show);
  }

  // The world keeps the keys after a click (js/ui/focus-return.js); from the keyboard F is quicker.
  go.addEventListener('click', () => eat());
  shut.addEventListener('click', () => {
    away = last[0];
    sync(...last);
  });
  return { sync };
}
