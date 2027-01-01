/**
 * I1083: when energy, mood, iMG or currants change, a white circle pops at that meter with the amount
 * on it: green for a gain, red for a loss, purple for imagination (StatBurst.as 22-150,
 * StatBurstController.as 46-103). This file holds the timing, what to pop and when, and the drawing;
 * features/stat-burst-feature.js watches the player's numbers.
 *
 * With the amount floating over the avatar (js/gain-float.js): both stay, as in Glitch, and say two
 * things. The float names what you got, by you; the burst shows what reached the meter (a full tank
 * takes less than the quoin gave). Where the same amount flies from a speech bubble to its meter,
 * the burst waits for it to land, as Glitch's SlugAnimator.as 128-136 did, so it reads as one thing.
 */
import { SLUG_ANIMATION } from './speech-slugs.js?v=2fb98575';

export const STATS = Object.freeze(['energy', 'mood', 'imagination', 'currants']);

export const STAT_BURST = Object.freeze({
  circle: 50, // StatBurst.as end_circle_size, px
  popMs: 600, // 0.3 s out, 0.3 s back in
  textDelayMs: 200,
  textInMs: 200,
  bobMs: 300,
  holdMs: 1500,
  outMs: 400,
  rise: 40,
  // Ours: changes this close together are one amount, so a run of quoins stays readable.
  gatherMs: 120,
});
/** The amount's own time after its delay, and the whole burst. */
export const BURST_TEXT_MS = STAT_BURST.textInMs + STAT_BURST.bobMs + STAT_BURST.holdMs + STAT_BURST.outMs;
export const BURST_MS = STAT_BURST.textDelayMs + BURST_TEXT_MS;

/** PURE: "+12", "-3,500" (the top bar's commas). */
export function burstText(delta) {
  const n = Math.trunc(Number(delta) || 0);
  return `${n < 0 ? '-' : '+'}${Math.abs(n).toLocaleString('en-US')}`;
}

/** PURE: iMG is always purple (StatBurst.as 116-119), the rest green or red by the sign. */
export function burstTone(stat, delta) {
  if (stat === 'imagination') return 'imagination';
  return delta < 0 ? 'loss' : 'gain';
}

/**
 * PURE: when each amount of a bubble's slug row lands on its meter, in ms from the bubble
 * (game.js animateSpeechSlugs: one at a time, the first after 0.4 s). `row` is the canvas's
 * data-last-speech-slug-row: "imagination:+7,energy:-3,favor:+1@cosma".
 */
export function slugLandings(row) {
  const A = SLUG_ANIMATION;
  const out = {};
  String(row || '').split(',').forEach((slug, i) => {
    const m = /^(\w+):([+-])/.exec(slug);
    const stat = m?.[1] === 'xp' ? 'imagination' : m?.[1];
    if (STATS.includes(stat)) out[stat] = { at: A.firstDelayMs + (i + 1) * (A.flyAtMs + A.flyMs), sign: m[2] === '-' ? -1 : 1 };
  });
  return out;
}

/** Told to the meter a burst sits on, bubbling no further: { ms } it shows for (Classic's portrait waits for it). */
export const BURST_EVENT = 'groddle:stat-burst';

/** A bubble belongs to a change this long before it (a verb's numbers and its answer are one moment). */
const SLUG_SLACK_MS = 400;

/**
 * PURE: what to pop. step(values, now, quiet) takes the meters' numbers each frame and gives the
 * bursts due: [{ stat, delta }]. The first numbers are only remembered; `quiet` is what a silent
 * loss took since the last step ({ energy: 3 }), which the server lost without a word (inc_metabolics.js
 * 126, 198: an announcement only when not quiet), so the drain of an idle minute pops nothing.
 */
export function createStatWatch({ gatherMs = STAT_BURST.gatherMs } = {}) {
  let last = null;
  let landings = null;
  const waiting = new Map();
  return {
    /** The numbers on the page are somebody else's now (a save loaded): remember the next ones only. */
    reset() {
      last = null;
      waiting.clear();
    },
    /** A bubble with amounts came up (they fly to the meters one by one). */
    bubble(row, now) {
      landings = { now, at: slugLandings(row) };
    },
    step(values, now, quiet = {}) {
      if (!last) {
        last = { ...values };
        return [];
      }
      for (const stat of STATS) {
        const d = values[stat] - last[stat];
        if (!d) continue;
        last[stat] = values[stat];
        const said = d + (Number(quiet[stat]) || 0);
        if (!said) continue;
        const w = waiting.get(stat) || { delta: 0, since: now };
        w.delta += said;
        waiting.set(stat, w);
      }
      if (!waiting.size) return [];
      const due = [];
      for (const [stat, w] of waiting) {
        let at = w.since + gatherMs;
        const slug = landings?.at[stat];
        if (slug && slug.sign === Math.sign(w.delta) && Math.abs(landings.now - w.since) <= SLUG_SLACK_MS) at = Math.max(at, landings.now + slug.at);
        if (now < at) continue;
        waiting.delete(stat);
        if (w.delta) due.push({ stat, delta: w.delta });
      }
      return due;
    },
  };
}

/**
 * PURE: the centre of a burst at a meter's box. Classic's sit on the face and at the right of the
 * words, as Glitch's did (PlayerInfoUI.as 427-432, 529-553); Modern's meters are small and close
 * together, so theirs hang just under the meter and the number in it stays readable.
 * One that would cover another still showing (`taken`, boxes) goes a line lower.
 */
export function burstSpot({ stat, classic, box, width = 0, size = STAT_BURST.circle, line = 22, taken = [], view }) {
  const half = Math.max(size, width) / 2;
  let x = box.left + box.width / 2;
  let y = box.top + box.height / 2;
  if (!classic) y = box.bottom + size / 2;
  else if (stat !== 'mood') x = box.right + half;
  x = Math.max(half + 4, Math.min(view.width - half - 4, x));
  y = Math.max(size / 2 + 4, Math.min(view.height - size / 2 - 4, y));
  const covers = (t) => Math.abs(t.x - x) < (t.width + width) / 2 + 1 && Math.abs(t.y - y) < line;
  for (let guard = 0; guard < 4 && taken.some(covers); guard += 1) y += line;
  return { x: Math.round(x), y: Math.round(y) };
}

const pct = (ms) => `${Math.round((ms / BURST_TEXT_MS) * 10000) / 100}%`;
const T = STAT_BURST;
const OUT_AT = T.textInMs + T.bobMs + T.holdMs;
// StatBurst.as 122-143: the amount grows in, nods 2 px, holds, and leaves up for a gain, down for a loss.
const textFrames = (y) => `
  0% { transform: scale(0); opacity: 1; animation-timing-function: cubic-bezier(0.215, 0.61, 0.355, 1); }
  ${pct(T.textInMs)} { transform: scale(1); }
  ${pct(T.textInMs + 50)} { transform: translateY(-2px); }
  ${pct(T.textInMs + 150)} { transform: translateY(2px); }
  ${pct(T.textInMs + 250)} { transform: translateY(-2px); }
  ${pct(T.textInMs + T.bobMs)} { transform: none; }
  ${pct(OUT_AT)} { transform: none; opacity: 1; animation-timing-function: cubic-bezier(0.215, 0.61, 0.355, 1); }
  100% { transform: translateY(${y}px); opacity: 0; }`;

const CSS = `
.stat-bursts { position: fixed; inset: 0; z-index: calc(var(--z-overlay) - 2); overflow: hidden; pointer-events: none; }
.stat-burst { position: absolute; width: 0; height: 0; }
.stat-burst > * { position: absolute; left: 0; top: 0; }
.stat-burst i {
  width: calc(${T.circle} * var(--cu, 1px)); height: calc(${T.circle} * var(--cu, 1px)); margin: calc(${-T.circle / 2} * var(--cu, 1px)) 0 0 calc(${-T.circle / 2} * var(--cu, 1px));
  box-sizing: border-box; border: 2px solid var(--c-white); border-radius: var(--radius-round);
  background: color-mix(in srgb, var(--c-white) 80%, transparent); box-shadow: var(--shadow-1);
  transform: scale(0); animation: stat-burst-ring ${T.popMs}ms both;
}
.stat-burst span { translate: -50% -50%; }
.stat-burst b {
  display: block; color: var(--good); font: var(--fw-heavy) var(--fs-xl)/var(--lh-none) var(--font-ui); font-variant-numeric: tabular-nums; white-space: nowrap;
  text-shadow: 0 0 2px var(--c-white), 0 0 2px var(--c-white), 0 0 3px var(--c-white), 0 0 5px var(--c-white), 0 0 7px var(--c-white);
  animation: stat-burst-gain ${BURST_TEXT_MS}ms linear ${T.textDelayMs}ms both;
}
:root[data-ui="classic"] .stat-burst b { font: var(--fw-heavy) var(--fs-classic-pane)/var(--lh-none) var(--font-classic-title); }
.stat-burst[data-tone="loss"] b { color: var(--danger); }
.stat-burst[data-tone="imagination"] b { color: var(--imagination); }
.stat-burst[data-way="down"] b { animation-name: stat-burst-loss; }
.stat-burst[data-leaving] { opacity: 0; transition: opacity 120ms linear; }
@keyframes stat-burst-ring {
  0% { transform: scale(0); animation-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1); }
  50% { transform: scale(1); animation-timing-function: cubic-bezier(0.68, -0.6, 0.32, 1.6); }
  100% { transform: scale(0); }
}
@keyframes stat-burst-gain {${textFrames(-T.rise)}
}
@keyframes stat-burst-loss {${textFrames(T.rise)}
}
@media (prefers-reduced-motion: reduce) {
  .stat-burst i, .stat-burst b { animation: none; }
}
`;

/** What each meter's burst sits at: Classic's words, or Modern's ring or count. */
const METERS = Object.freeze({
  energy: ['.top-bar .meta-pill.energy', '.top-bar .classic-energy-text'],
  mood: ['.top-bar .meta-pill.mood', '.top-bar .meta-pill.mood'],
  imagination: ['.top-bar .hud-img', '#stat-img'],
  currants: ['.top-bar .meta-stat.currants', '.top-bar .meta-stat.currants'],
});

/** Draws the bursts over the HUD. pop(stat, delta) -> false where that meter is not on the page. */
export function mountStatBursts({ doc = globalThis.document, win = globalThis, still = () => false } = {}) {
  let layer = null;
  /** stat -> the burst showing there. */
  const up = new Map();
  const mount = () => {
    if (layer?.isConnected) return;
    const style = doc.createElement('style');
    style.textContent = CSS;
    layer = doc.createElement('div');
    layer.className = 'stat-bursts';
    layer.setAttribute('aria-hidden', 'true');
    layer.append(style);
    doc.body.append(layer);
  };
  const drop = (burst) => {
    burst.el.remove();
    if (up.get(burst.stat) === burst) up.delete(burst.stat);
  };
  return {
    pop(stat, delta) {
      const classic = doc.documentElement.dataset.ui === 'classic';
      const meter = doc.querySelector(METERS[stat]?.[classic ? 1 : 0]);
      // Off the page: a phone's or the tutorial's hidden meter, Decoration Mode (YouDisplayManager hid, bursts paused).
      const box = meter?.getBoundingClientRect();
      if (!box?.width || meter.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) === false) return false;
      mount();
      const before = up.get(stat);
      if (before) {
        // The next amount takes the meter; the last one goes at once, so they never pile up.
        up.delete(stat);
        before.el.dataset.leaving = '';
        win.setTimeout(() => before.el.remove(), 130);
      }
      const el = doc.createElement('div');
      el.className = 'stat-burst';
      el.dataset.stat = stat;
      el.dataset.tone = burstTone(stat, delta);
      el.dataset.way = delta < 0 ? 'down' : 'up';
      const words = doc.createElement('b');
      words.textContent = burstText(delta);
      const hold = doc.createElement('span');
      hold.append(words);
      if (!still()) el.append(doc.createElement('i'));
      el.append(hold);
      layer.append(el);
      const width = words.offsetWidth;
      const size = el.querySelector('i')?.offsetWidth || STAT_BURST.circle;
      const spot = burstSpot({ stat, classic, box, width, size, line: Math.ceil(words.offsetHeight * 1.2), taken: [...up.values()], view: { width: win.innerWidth, height: win.innerHeight } });
      el.style.left = `${spot.x}px`;
      el.style.top = `${spot.y}px`;
      const burst = { stat, el, width, ...spot };
      up.set(stat, burst);
      win.setTimeout(() => drop(burst), BURST_MS + 50);
      meter.dispatchEvent(new win.CustomEvent(BURST_EVENT, { detail: { ms: BURST_MS } }));
      return true;
    },
    clear() {
      for (const b of [...up.values()]) drop(b);
    },
  };
}
