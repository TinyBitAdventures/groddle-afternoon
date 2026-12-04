/**
 * The rebuilt level-up screen for level 60 (report #978; Austin 2026-12-04: "only when turning
 * level 60"). Glitch's LevelUpView (glitch-client com/tinyspeck/engine/view/gameoverlay/LevelUpView.as)
 * in HTML and CSS, inside the award screen (#award-screen), riding its queue, its fades, its input
 * rules and its auto-close (js/screen-fx.js showAwardScreen mounts this and waits on our button):
 *
 * - the backdrop: level_up_bg 0xa0b6c5 at .9 (buildBase 61-62), in both interfaces;
 * - the roped shelf (shelf_level.png) drops in from above with easeOutBounce over 1.5 s
 *   (animate 228-231), the badge 20 px above its bottom edge (230), "Level" and the number as live
 *   text on it (show 170-180);
 * - one frame of level_up_rays turning slowly behind the badge, in place of the 179-frame loop;
 * - four word slots (WORD_POINTS, MAX_WORDS_DISPLAYED 34-35) from 1.5 s, half a second apart (247),
 *   each popping one of the 12 words with easeOutElastic to a scale of .5 to 1 and a tilt of up to
 *   15 degrees over 1.7 to 2.2 s, fading in .5 s and out .5 s before the end (nextWord 300-337);
 * - the reward slugs rising 40 px with easeOutBounce from 1 s, .2 s apart (252-257), Slug.as's
 *   colours (favor 0xebccd6, currants 0xd4c6a3, the refill 0xc1d76e), drawn larger than its 21 px;
 * - our "Sweet sweetness..." button (Glitch's label), fading in at 1.2 s (257-258).
 * Kept from our card: a dialog named by a real "Level 60" heading, the whole reward sentence for
 * screen readers, focus on the button, Enter and Escape close it; the words are decoration.
 * Reduced motion: nothing drops, bounces, turns or pops; four words stand still.
 */
import { CLASSIC_ART } from '../classic/classic-art.js?v=37201593';
import { levelSixtyChips } from '../level-up-screen.js?v=998c40df';
import { LEVEL_UP_ART } from './level-up-art.js?v=481b1b02';

/** The shelf picture's size (shelf_level.png), the frame every point below is measured in. */
export const SHELF_W = 440;
export const SHELF_H = 948;
/** The badge: 235 px (level_up_badge.swf), centred, 20 px above the shelf's bottom edge (animate 229-230). */
export const BADGE = Object.freeze({ x: 102, y: 693, size: 235 });
/** The rays' centre and drawn size in shelf px (fitted to the 2012 frames, as the mock). */
export const RAYS = Object.freeze({ cx: 220, cy: 810, size: 1148 });
/** The four word slots' centres in shelf px: WORD_POINTS plus each word's own offset, fitted to the 2012 frames. */
export const WORD_SPOTS = Object.freeze([[70, 695], [330, 675], [55, 880], [430, 900]].map((p) => Object.freeze(p)));
/** How far above the shelf's bottom edge the screen must show (the words over the badge), in shelf px. */
export const SHELF_SHOWN = 340;
/** Glitch's timings (s): the shelf, the slugs, the button, the words. */
export const TIMING = Object.freeze({ shelf: 1.5, slugs: 1, slugStep: 0.2, slugTime: 0.3, button: 1.2, buttonTime: 0.5, words: 1.5, wordStep: 0.5, rayTurn: 120 });

/**
 * Where the shelf sits for a screen `w` x `h` with `uiH` px of chips and button under it (PURE).
 * Glitch put the shelf's bottom edge 141 px below the middle of the screen at full size
 * (draw: loc_vp_h/2 - shelf.height/2 + 250, animate: 365 - shelf.height). A smaller screen scales the
 * shelf down (never up), keeps the chips and the button on screen below it and the badge and the
 * words above it.
 * `below`: room kept under the button (its focus ring; the preview's note at the bottom edge).
 * Returns { s, left, top, bottom, uiTop } in screen px (left/top: the shelf picture's top-left corner).
 */
export function levelSixtyLayout(w, h, uiH = 110, { below = 16 } = {}) {
  const W = Math.max(1, Number(w) || 0);
  const H = Math.max(1, Number(h) || 0);
  const gap = 14;
  const margin = 10;
  const s = Math.max(0.3, Math.min(1, (W - 48) / SHELF_W, (H - uiH - gap - margin - below) / SHELF_SHOWN));
  let bottom = H / 2 + 141 * s;
  bottom = Math.min(bottom, H - below - uiH - gap);
  bottom = Math.max(bottom, margin + SHELF_SHOWN * s);
  return { s, left: W / 2 - (SHELF_W / 2) * s, top: bottom - SHELF_H * s, bottom, uiTop: bottom + gap };
}

/**
 * A word's centre on screen for slot `i` (PURE): the slot's point, moved in so the word (drawn
 * `wordW` px wide at full pop, plus room for the elastic overshoot and the tilt) stays on screen.
 */
export function wordCentre(i, layout, wordW, screenW) {
  const [x, y] = WORD_SPOTS[i % WORD_SPOTS.length];
  const half = wordW * 0.62 + 8;
  const cx = layout.left + x * layout.s;
  return { x: Math.min(screenW - half, Math.max(half, cx)), y: layout.top + y * layout.s };
}

/** TSTweener's easeOutBounce and easeOutElastic (Robert Penner's), sampled for CSS linear(). */
export function easeOutBounce(t) {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}
export function easeOutElastic(t) {
  if (t === 0 || t === 1) return t;
  return Math.pow(2, -10 * t) * Math.sin(((t - 0.075) * (2 * Math.PI)) / 0.3) + 1;
}
function linearEasing(f, n = 80) {
  const ok = globalThis.CSS?.supports?.('animation-timing-function', 'linear(0, 1)');
  if (!ok) return 'ease-out';
  return `linear(${Array.from({ length: n + 1 }, (_, i) => f(i / n).toFixed(4)).join(', ')})`;
}

function reducedMotion() {
  try {
    return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

const SLUG_ICON = Object.freeze({
  favor: CLASSIC_ART.slug_favor_pos,
  currants: CLASSIC_ART.slug_currants_pos,
  energy: CLASSIC_ART.slug_energy_pos,
  mood: CLASSIC_ART.slug_mood_pos,
});

let mountCount = 0;

/**
 * Builds the level 60 screen inside `el` (#award-screen) for an award payload with `levelUp`
 * (js/level-up-screen.js levelUpAwardPayload). Returns { button, start(), stop() }: showAwardScreen
 * starts it as the screen fades in and stops it once the screen has faded out.
 */
export function mountLevelSixty(el, payload, { reduced = reducedMotion(), random = Math.random, label = 'Sweet sweetness...' } = {}) {
  const doc = el.ownerDocument;
  const make = (tag, cls, attrs = {}) => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const img = (cls, url) => {
    const n = make('img', cls, { alt: '', draggable: 'false' });
    n.decoding = 'async';
    n.src = url;
    return n;
  };
  const info = payload.levelUp || {};
  const level = Number(info.level) || 60;
  mountCount += 1;
  const id = `lv60-${mountCount}`;

  const root = make('div', 'lv60', { 'data-lv60': '' });
  root.dataset.motion = reduced ? 'reduced' : 'full';
  const shelf = make('div', 'lv60-shelf');
  const rays = make('div', 'lv60-rays');
  const raysImg = img('', LEVEL_UP_ART.rays.url);
  rays.append(raysImg);
  const badge = make('div', 'lv60-badge');
  const word = make('span', 'lv60-level', { 'aria-hidden': 'true' });
  word.textContent = 'Level';
  const num = make('span', 'lv60-num', { 'aria-hidden': 'true' });
  num.textContent = String(level);
  badge.append(img('lv60-badge-img', LEVEL_UP_ART.badge.url), word, num);
  shelf.append(rays, img('lv60-shelf-img', LEVEL_UP_ART.shelf.url), badge);

  const wordsLayer = make('div', 'lv60-words', { 'aria-hidden': 'true' });
  const slots = WORD_SPOTS.map(() => {
    const slot = make('div', 'lv60-word');
    const pic = img('', LEVEL_UP_ART.words[0].url);
    slot.append(pic);
    wordsLayer.append(slot);
    return { slot, pic, word: null };
  });

  const ui = make('div', 'lv60-ui');
  const heading = make('h2', 'visually-hidden', { id: `${id}-h` });
  heading.textContent = String(payload.title || `Level ${level}`);
  const said = make('p', 'visually-hidden', { id: `${id}-d` });
  const gained = Number(info.levelsGained) > 1 ? `${info.levelsGained} levels gained. ` : '';
  said.textContent = `${gained}${String(payload.body || '')}`.trim();
  const chips = make('ul', 'lv60-chips', { 'aria-hidden': 'true' });
  for (const chip of levelSixtyChips(info)) {
    const li = make('li', `lv60-chip lv60-chip-${chip.kind}`);
    li.dataset.chip = chip.kind;
    const text = make('span', 'lv60-chip-text');
    text.textContent = chip.text;
    if (chip.kind === 'refill') {
      for (const icon of chip.icons) li.append(img('lv60-chip-icon', SLUG_ICON[icon].url));
      li.append(text);
    } else if (SLUG_ICON[chip.kind]) {
      li.append(text, img('lv60-chip-icon', SLUG_ICON[chip.kind].url));
    } else {
      li.append(text);
    }
    chips.append(li);
  }
  const button = make('button', 'lv60-ok', { type: 'button', 'data-lv60-ok': '' });
  button.textContent = label;
  ui.append(heading, said, chips, button);
  root.append(shelf, wordsLayer, ui);

  const prior = {
    label: el.getAttribute('aria-label'),
    labelledby: el.getAttribute('aria-labelledby'),
    describedby: el.getAttribute('aria-describedby'),
  };
  el.setAttribute('aria-labelledby', heading.id);
  el.setAttribute('aria-describedby', said.id);
  el.append(root);

  let layout = levelSixtyLayout(el.clientWidth, el.clientHeight);
  const relayout = () => {
    const w = el.clientWidth || globalThis.innerWidth || 1280;
    const h = el.clientHeight || globalThis.innerHeight || 720;
    // The button's rings (6 px) and, in a preview or practice copy, its note at the bottom edge.
    const note = doc.getElementById('practice-badge');
    layout = levelSixtyLayout(w, h, ui.offsetHeight || 110, { below: note ? 34 : 16 });
    root.style.setProperty('--lv60-s', String(layout.s));
    shelf.style.left = `${layout.left}px`;
    shelf.style.top = `${layout.top}px`;
    ui.style.top = `${layout.uiTop}px`;
    root.dataset.scale = layout.s.toFixed(3);
    for (const [i, s] of slots.entries()) if (s.word) placeWord(i, s.word, s.scale, s.rot);
  };
  function placeWord(i, w, scale, rot) {
    const s = slots[i];
    s.word = w;
    s.scale = scale;
    s.rot = rot;
    const pw = (w.w / w.scale) * layout.s;
    const ph = (w.h / w.scale) * layout.s;
    if (s.pic.getAttribute('src') !== w.url) s.pic.src = w.url;
    s.pic.style.width = `${pw}px`;
    s.pic.style.height = `${ph}px`;
    s.pic.style.left = `${-pw / 2}px`;
    s.pic.style.top = `${-ph / 2}px`;
    const at = wordCentre(i, layout, pw * scale, el.clientWidth || globalThis.innerWidth || 1280);
    s.slot.style.transform = `translate(${at.x}px, ${at.y}px)`;
    s.slot.dataset.word = w.name;
    return s;
  }

  const Observer = globalThis.ResizeObserver;
  const observer = Observer ? new Observer(() => relayout()) : null;
  observer?.observe(el);
  globalThis.window?.addEventListener?.('resize', relayout);
  relayout();

  // SortTools.shuffleArray(mc.scenes): one shuffled order shared by the four slots.
  const order = LEVEL_UP_ART.words.slice();
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  let sceneIndex = 0;
  let live = true;
  const timers = new Set();
  const later = (fn, ms) => {
    const t = setTimeout(() => {
      timers.delete(t);
      if (live) fn();
    }, ms);
    timers.add(t);
  };

  const animate = (node, frames, opts) => node.animate?.(frames, { fill: 'both', ...opts });
  const nextWord = (i) => {
    if (!live) return;
    const w = order[sceneIndex % order.length];
    sceneIndex += 1;
    root.dataset.words = String(sceneIndex);
    const rot0 = -15 + Math.round(random() * 30);
    const rot1 = -15 + Math.round(random() * 30);
    const scale = 0.5 + random() * 0.5;
    const ms = (1.7 + random() * 0.5) * 1000;
    const s = placeWord(i, w, scale, rot1);
    animate(s.slot, [{ opacity: 0 }, { opacity: 1, offset: 500 / ms }, { opacity: 1, offset: (ms - 500) / ms }, { opacity: 0 }], { duration: ms });
    const pop = animate(s.pic, [{ transform: `scale(0) rotate(${rot0}deg)` }, { transform: `scale(${scale}) rotate(${rot1}deg)` }], { duration: ms, easing: EASE_ELASTIC() });
    if (pop) pop.onfinish = () => nextWord(i);
    else later(() => nextWord(i), ms);
  };

  return {
    button,
    root,
    start() {
      if (reduced) {
        // Everything stands still: four words, no drop, no pops, no turning.
        slots.forEach((s, i) => {
          placeWord(i, order[i], 0.7, i % 2 ? 6 : -6);
          s.pic.style.transform = `scale(0.7) rotate(${i % 2 ? 6 : -6}deg)`;
          s.slot.style.opacity = '1';
        });
        root.dataset.words = String(slots.length);
        return;
      }
      root.dataset.started = 'true';
      animate(shelf, [{ translate: `0 ${-(layout.top + SHELF_H * layout.s + 40)}px` }, { translate: '0 0' }], { duration: TIMING.shelf * 1000, easing: EASE_BOUNCE() });
      animate(rays, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 1000, easing: 'linear' });
      raysImg.animate?.([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: TIMING.rayTurn * 1000, iterations: Infinity });
      [...chips.children].forEach((c, i) => animate(c, [{ opacity: 0, translate: '0 40px' }, { opacity: 1, translate: '0 0' }], {
        duration: TIMING.slugTime * 1000, delay: (TIMING.slugs + i * TIMING.slugStep) * 1000, easing: EASE_BOUNCE(),
      }));
      animate(button, [{ opacity: 0 }, { opacity: 1 }], { duration: TIMING.buttonTime * 1000, delay: TIMING.button * 1000, easing: 'linear' });
      slots.forEach((s, i) => {
        s.slot.style.opacity = '0';
        later(() => nextWord(i), (TIMING.words + i * TIMING.wordStep) * 1000);
      });
    },
    stop() {
      live = false;
      for (const t of timers) clearTimeout(t);
      timers.clear();
      observer?.disconnect();
      globalThis.window?.removeEventListener?.('resize', relayout);
      for (const a of root.getAnimations?.({ subtree: true }) || []) a.cancel();
      root.remove();
      for (const [attr, value] of [['aria-label', prior.label], ['aria-labelledby', prior.labelledby], ['aria-describedby', prior.describedby]]) {
        if (value == null) el.removeAttribute(attr);
        else el.setAttribute(attr, value);
      }
    },
  };
}

let bounceEasing = '';
let elasticEasing = '';
const EASE_BOUNCE = () => (bounceEasing ||= linearEasing(easeOutBounce));
const EASE_ELASTIC = () => (elasticEasing ||= linearEasing(easeOutElastic));
