/**
 * I1084: the top bar's energy, iMG and currants count to a new amount instead of jumping, as Glitch's
 * did (PlayerInfoUI.as 32-33, 300-385, 784-787; YouDisplayManager.as 628-680): every 25 ms the number
 * moves by a step sized so any change is done in 1.5 s, stays lit for a second more, then rests.
 *
 * The element's own text is always the true number: the counting one is drawn over it from
 * `data-roll` by CSS, so whatever reads the text (the Menu, a screen reader, a test) never reads a
 * number on its way. `data-lit` marks the meter while it counts (Classic's numbers rest dimmed and
 * light up then, css/classic.css).
 *
 * Nothing rolls until the game says the numbers on the page are this player's own (statRollsLive,
 * features/stat-burst-feature.js), nor under prefers-reduced-motion, where the meter only lights up.
 */

/** PlayerInfoUI.as 32-33: TIMER_DELAY and DISPLAY_SECS; the number rests DISPLAY_SECS - .5 after it stops. */
export const ROLL_TICK_MS = 25;
export const ROLL_SECS = 1.5;
export const ROLL_REST_MS = (ROLL_SECS - 0.5) * 1000;

/** PURE: how far the number moves each tick for a change (PlayerInfoUI.as getStepAmount 784-787). */
export function rollStep(change) {
  return Math.max(1, Math.ceil((Math.abs(Number(change) || 0) * ROLL_TICK_MS) / (ROLL_SECS * 1000)));
}

/** PURE: the number shown `ms` into a roll from `from` to `to`; never past `to`. */
export function rollAt(from, to, ms) {
  const gone = rollStep(to - from) * (Math.floor(Math.max(0, ms) / ROLL_TICK_MS) + 1);
  return to > from ? Math.min(to, from + gone) : Math.max(to, from - gone);
}

/**
 * One number's roll. draw(n) shows `n` over the true number, draw(null) shows the true one again;
 * lit(on) marks the meter. A change while it counts goes on from the number showing, as Glitch's did.
 */
export function createRoll({ draw, lit = () => {}, still = () => false, now = () => performance.now(), later = (fn, ms) => setTimeout(fn, ms), cancel = (t) => clearTimeout(t) }) {
  let target = null;
  let from = 0;
  let began = 0;
  let shown = null;
  let timer = null;
  const rest = () => {
    timer = null;
    shown = target;
    draw(null);
    lit(false);
  };
  const tick = () => {
    shown = rollAt(from, target, now() - began);
    draw(shown);
    timer = shown === target ? later(rest, ROLL_REST_MS) : later(tick, ROLL_TICK_MS);
  };
  return {
    /** Takes the true number; `live` false (the first load) just takes it. */
    to(value, live = true) {
      const n = Math.trunc(Number(value) || 0);
      if (n === target) return;
      const was = shown;
      target = n;
      if (timer !== null) cancel(timer);
      timer = null;
      if (!live || was === null) {
        rest();
        return;
      }
      lit(true);
      if (still()) {
        shown = n;
        draw(null);
        timer = later(rest, ROLL_SECS * 1000);
        return;
      }
      from = was;
      began = now();
      tick();
    },
    get shown() { return shown; },
  };
}

let live = false;
/** Whether a change may roll now: from when the game runs with the player's own numbers on the page. */
export function statRollsLive(on) {
  live = on === true;
}

export function reducedMotion() {
  try { return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
}

/*
 * Modern's: the counting number lies over the true one, which keeps its width, so the bar never
 * re-fits while a number counts (js/ui/topbar.js fitTopActions). Energy and iMG grow a little;
 * currants only count (YouDisplayManager.as "since we don't zoom the currants when they change").
 * Classic's are in css/classic.css.
 */
const CSS = `
[data-ui="modern"] .top-bar.top-bar.top-bar [data-roll] { position: relative; min-width: calc(var(--roll-ch, 0) * 1ch); color: transparent; }
[data-ui="modern"] .top-bar [data-roll]::before {
  content: attr(data-roll); position: absolute; left: 0; top: 50%; transform: translateY(-50%); transform-origin: 0 50%;
  color: var(--text); font-variant-numeric: tabular-nums; white-space: nowrap;
}
[data-ui="modern"] .top-bar #stat-img[data-roll]::before { transform: translateY(-50%) scale(1.1); }
[data-ui="modern"] .top-bar .ring [data-roll].ring-num::before { content: attr(data-roll); left: 50%; transform: translate(-50%, -50%) scale(1.15); transform-origin: 50% 50%; }
[data-ui="modern"] .top-bar .ring[data-vital="low"] .ring-num[data-roll]::before { color: var(--warn); }
[data-ui="modern"] .top-bar .ring[data-vital="critical"] .ring-num[data-roll]::before { color: var(--danger); }
@media (forced-colors: active) { .top-bar [data-roll]::before { content: none !important; } }
`;
function installCss(doc) {
  if (!doc?.head || doc.getElementById('stat-roll-css')) return;
  const style = doc.createElement('style');
  style.id = 'stat-roll-css';
  style.textContent = CSS;
  doc.head.append(style);
}

const rolls = new WeakMap();

/**
 * `el` (whose text the caller writes, always the true number) rolls to `value`. `format` writes the
 * counting number as the text is written; `lit` is the element marked while it counts.
 */
export function rollNumber(el, value, { format = String, lit = el } = {}) {
  if (!el?.setAttribute) return;
  let r = rolls.get(el);
  if (!r) {
    r = { format, lit };
    r.roll = createRoll({
      draw(n) {
        if (n === null) {
          el.removeAttribute('data-roll');
          el.style?.removeProperty('--roll-ch');
        } else {
          el.setAttribute('data-roll', r.format(n));
        }
      },
      lit: (on) => r.lit?.toggleAttribute?.('data-lit', on),
      still: reducedMotion,
    });
    rolls.set(el, r);
  }
  r.format = format;
  r.lit = lit;
  const was = r.roll.shown;
  if (live) installCss(el.ownerDocument);
  r.roll.to(value, live);
  // A number losing digits keeps room for the longer one it counts down from.
  const room = was === null ? 0 : format(was).length;
  if (room > String(el.textContent).length && el.hasAttribute('data-roll')) el.style?.setProperty('--roll-ch', String(room));
}
