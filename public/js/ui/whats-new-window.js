/**
 * The What's new window (#745, Austin 2026-11-27: "I'd like to also add the popup style of what's new.
 * I just don't want to automatically open that for folks"; its three tabs, I967, Austin 2026-12-29:
 * players "can't keep up with all of the improvements and changes"). Ours: Glitch had nothing like it.
 *
 * - It opens only when the player asks: the Menu's "What's new" row (World, after Encyclopedia, in
 *   both skins; js/ui/topbar.js MENU_ROWS), the welcome card's "New since ..." line (js/ui/whats-new-line.js),
 *   a "What's new in vX.Y" link in Activity, or the loading card's "See all notes" (js/whats-new.js
 *   requestWhatsNew), which waits for the game to be ready (no loading card, no start card). Never by itself.
 * - Highlights: the biggest news since the player last read the notes, five at most, a picture each where
 *   there is one and the release's own text line where there is not (js/whats-new-days.js pickHighlights).
 *   A picture opens its own page, with where to find the thing; ‹ and ›, or Left and Right, go to the next one (Austin 2026-12-31).
 * - Every day: a calendar shaded by how much changed, and the picked day's whole list by part of the game.
 * - Versions: every release with its date and count; the picked one's few lines, then all of its changes.
 *   ‹ and ›, or the arrow keys, step to the older and newer one (Austin 2026-11-27). Days link to their
 *   versions and versions to their day. One search and one filter work across both.
 * - The words come from play/whats-new.json, play/highlights.json and, when a list is opened,
 *   play/changes.json and play/whats-new-all.json. Everything stays in the game: no link out.
 * - Esc, the close button, Got it or a press on the shade close it, and focus goes back the usual way
 *   (js/ui/focus-return.js). Keys pressed in it stay in it, so the avatar never walks under it.
 *   It is a role=dialog aria-modal window, so js/window-stack.js puts the newest window on top, over the
 *   start card too (isTopWindow).
 *
 * Its look (Modern) is WHATS_NEW_WINDOW_STYLE below, injected on first open; Classic restyles it as
 * a 2012 dialog in public/css/classic.css; phones get their safe areas in public/style.css (PHONEPANELS).
 * QA: <html data-whats-new> is "queued" while a loading-card request waits, "open" while it is up.
 */
import {
  WHATS_NEW_ALL_PATH, WHATS_NEW_PATH, WHATS_NEW_REQUEST_EVENT, compareVersions, markWhatsNewRead, releasesOf, shortVersion, takeWhatsNewRequest, whatsNewRequested, whatsNewSince,
} from '../whats-new.js?v=62fff1c8';
import {
  AREAS, CHANGES_PATH, HIGHLIGHTS_PATH, PICTURES_PATH, addDays, changesOf, countWords, filterChanges, groupChanges, highlightsOf, kindName, longDay, markHits, monthCells, monthName, monthsOf, pickHighlights, shades, shortDay, shortToo, sinceWords, tally,
} from '../whats-new-days.js?v=85439e51';
import { mountStartNews } from './whats-new-line.js?v=b6486544';
import { focusBack } from './focus-return.js?v=da190597';

/**
 * #1102: the release this page runs, a small line at the top of the Menu in both skins ("Groddle Afternoon
 * v0.100"). Read as What's new reads it: the newest release in play/whats-new.json, which each release writes.
 * Not a row (installMenu moves buttons into the groups), so it stays first. Ours: Glitch showed no version.
 */
export const MENU_VERSION = Object.freeze({ id: 'menu-version', waiting: 'Groddle Afternoon', text: (v) => `Groddle Afternoon ${shortVersion(v)}`, tip: (v) => `This is version ${String(v).replace(/^v/, '')}` });

/**
 * Puts the version line at the top of the Menu (made once), filled from the What's new window's notes. Resolves to the version or ''.
 * It has its place at once, the name alone until the number comes: on a phone the first opening pushed every row down
 * under the finger (#2330).
 */
export async function mountMenuVersion(doc, notes) {
  const list = doc?.getElementById?.('more-list');
  if (!list || typeof notes?.latestVersion !== 'function') return '';
  let line = doc.getElementById(MENU_VERSION.id);
  if (!line) {
    line = el(doc, 'div', { id: MENU_VERSION.id, class: 'menu-version' }, MENU_VERSION.waiting);
    list.prepend(line);
  }
  let version = '';
  try {
    version = await notes.latestVersion();
  } catch {
    version = '';
  }
  if (!version) return '';
  line.textContent = MENU_VERSION.text(version);
  line.setAttribute('title', MENU_VERSION.tip(version));
  line.dataset.version = version;
  return version;
}

/** The Menu row (js/ui/topbar.js MENU_ROWS places it in World, after Encyclopedia). */
export const WHATS_NEW_MENU = Object.freeze({ id: 'whats-new-btn', label: "What's new", tip: "What's new since you last looked, and every change before it" });

/** The words (plain, no em dashes). */
export const WHATS_NEW_WINDOW_TEXT = Object.freeze({
  title: "What's new",
  tabs: Object.freeze([['highlights', 'Highlights'], ['days', 'Every day'], ['versions', 'Versions']]),
  /** The line under the title: what the Highlights are the biggest of. */
  since: (words, n) => `${n ? `${countWords(n)} since ${words}` : `Since ${words}`}, the biggest first.`,
  recent: 'You are all caught up. These are the latest big ones.',
  seeAll: (n) => (n ? `See all ${countWords(n)}` : 'See every change'),
  find: 'Find it:',
  back: 'Back',
  everything: 'Everything',
  area: 'Part of the game',
  search: 'Search',
  searchLabel: 'Search every change',
  monthBefore: 'The month before',
  monthAfter: 'The month after',
  dayLabel: (day, n) => `${longDay(day)}, ${countWords(n)}`,
  older: (v) => (v ? `Older version, ${shortVersion(v)} (Left arrow)` : 'Older version (Left arrow)'),
  newer: (v) => (v ? `Newer version, ${shortVersion(v)} (Right arrow)` : 'Newer version (Right arrow)'),
  versionLabel: (v, day, n) => `${v}, ${longDay(day)}, ${countWords(n)}`,
  all: (n) => `All ${countWords(n)}`,
  place: (n, of) => `${n} of ${of}`,
  earlier: 'The highlight before',
  later: 'The next highlight',
  readVersion: 'Read this version',
  readDay: 'Everything from this day',
  quietDay: 'Nothing here that day.',
  noMatch: 'No changes match. Try another word.',
  noVersions: 'No versions',
  done: 'Got it',
  close: 'Close',
  loading: 'Loading the notes.',
  failed: 'The notes could not load. Try again in a moment.',
  partial: 'Only the short notes could load.',
});

/** A search shows at most this many days, newest first (each keeps its whole list of matches). */
export const SEARCH_DAYS = 25;

/** hallux #8: What's new lines that name a feature with an Encyclopedia guide link to it. */
export const WHATS_NEW_GUIDES = Object.freeze([
  Object.freeze({ match: /\bGroup Halls?\b/, text: 'How to build one', href: '/encyclopedia/how/build-a-group-hall/' }),
  // Austin 2026-12-30: the race courses' line links the racing guide.
  Object.freeze({ match: /\brace courses?\b/i, text: 'How to race', href: '/encyclopedia/how/race-other-players/' }),
]);

export const WHATS_NEW_WINDOW_STYLE = `
.wn-shade { position: fixed; inset: 0; z-index: var(--z-dialog); display: grid; place-items: center; padding: var(--sp-8); background: var(--overlay-scrim); }
.wn-shade[hidden] { display: none; }
.wn-window { position: relative; display: flex; flex-direction: column; box-sizing: border-box; width: min(500px, 100%); max-height: calc(100vh - 2rem); max-height: calc(100dvh - 2rem);
  border-radius: var(--radius-3xl); background: var(--surface-card); color: var(--text-heading); box-shadow: var(--shadow-3); font-family: var(--font-round);
  padding: var(--sp-12) var(--sp-12) var(--sp-10);
  --wn-s0: color-mix(in srgb, var(--text-heading) 7%, var(--surface-card)); --wn-s1: color-mix(in srgb, var(--accent) 18%, var(--surface-card));
  --wn-s2: color-mix(in srgb, var(--accent) 42%, var(--surface-card)); --wn-s3: color-mix(in srgb, var(--accent) 85%, var(--surface-card)); --wn-s4: var(--accent-hover); }
.wn-window:focus { outline: none; }
.wn-close { position: absolute; top: var(--sp-5); right: var(--sp-5); border: 0; padding: var(--sp-1) var(--sp-4); background: transparent; color: var(--text-muted);
  font-size: var(--fs-2xl); line-height: var(--lh-none); cursor: pointer; border-radius: var(--radius-pill); }
.wn-close:hover { color: var(--text-heading); }
.wn-window[data-view="days"], .wn-window[data-view="versions"] { width: min(860px, 100%); height: min(680px, calc(100vh - 2rem)); height: min(680px, calc(100dvh - 2rem)); }
.wn-window [hidden] { display: none; }
.wn-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--sp-4) var(--sp-7); margin: 0 var(--sp-16) var(--sp-7) 0; }
.wn-window h2 { margin: 0; font-size: var(--fs-3xl); font-weight: var(--fw-heavy); line-height: var(--lh-tight); color: var(--text-heading); text-wrap: balance; }
.wn-window h2:focus { outline: none; }
.wn-tabs { display: flex; padding: 4px; border-radius: var(--radius-pill); background: var(--wn-s0); }
.wn-tabs button { min-height: 34px; padding: 0 var(--sp-7); border: 0; border-radius: var(--radius-pill); background: none; color: var(--text-heading); font: var(--fw-heavy) var(--fs-base)/var(--lh-none) var(--font-round); cursor: pointer; }
.wn-tabs [aria-selected="true"] { background: var(--surface-raised); box-shadow: var(--shadow-1); color: var(--accent); }
.wn-sub { margin: 0 0 var(--sp-6); color: var(--text-muted); font-size: var(--fs-base); font-weight: var(--fw-regular); }
.wn-body { min-height: 0; overflow: auto; overscroll-behavior: contain; margin: 0 calc(-1 * var(--sp-4)); padding: 0 var(--sp-4); }
.wn-note { margin: 0 0 var(--sp-5); color: var(--text-muted); font-size: var(--fs-base); }
.wn-rows { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-2); }
.wn-row { display: grid; grid-template-columns: 90px minmax(0, 1fr) 14px; gap: var(--sp-7); align-items: center; width: 100%; box-sizing: border-box; padding: var(--sp-4); border: 0; border-radius: var(--radius-xl); background: transparent; color: var(--text-heading); font: inherit; text-align: left; cursor: pointer; }
.wn-row:hover { background: var(--surface-raised); }
.wn-row img { width: 90px; height: 60px; object-fit: cover; border-radius: var(--radius-md); display: block; }
.wn-row.is-plain { grid-template-columns: minmax(0, 1fr) 14px; }
.wn-row b { display: block; font-size: var(--fs-lg); font-weight: var(--fw-heavy); line-height: var(--lh-snug); }
.wn-row small { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 2px; color: var(--text-muted); font-size: var(--fs-base); font-weight: var(--fw-regular); line-height: var(--lh-normal); }
.wn-row > i { color: var(--accent); font-size: var(--fs-2xl); font-style: normal; font-weight: var(--fw-heavy); }
.wn-lines { list-style: disc; margin: var(--sp-2) var(--sp-4) 0; padding: 0 0 0 20px; display: grid; gap: var(--sp-5); font-size: var(--fs-l); font-weight: var(--fw-regular); line-height: var(--lh-normal); }
.wn-lines li::marker { color: var(--accent); }
.wn-lines a, .wn-one a { color: var(--accent); font-weight: var(--fw-heavy); }
.wn-lines a { white-space: nowrap; }
.wn-rows:not(:empty) + .wn-lines:not(:empty) { margin-top: var(--sp-6); padding-top: var(--sp-7); border-top: 1px solid var(--border); }
.wn-one :is(img, video) { display: block; width: 100%; height: auto; aspect-ratio: 3 / 2; object-fit: cover; border-radius: var(--radius-xl); margin: 0 0 var(--sp-7); }
.wn-one p { margin: 0 0 var(--sp-5); font-size: var(--fs-lg); font-weight: var(--fw-regular); line-height: var(--lh-normal); }
.wn-one .wn-find { color: var(--text-muted); }
.wn-one .wn-find b { color: var(--text-heading); font-weight: var(--fw-heavy); }
.wn-split { flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / 290px minmax(0, 1fr); gap: var(--sp-12); }
.wn-side { min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: 2px var(--sp-2); }
.wn-nav { display: flex; justify-content: space-between; align-items: center; }
.wn-nav b { font-size: var(--fs-lg); font-weight: var(--fw-heavy); }
.wn-nav button { width: 40px; height: 36px; padding: 0; border: 0; border-radius: var(--radius-pill); background: none; color: var(--accent); font: var(--fw-heavy) var(--fs-2xl)/var(--lh-none) var(--font-round); cursor: pointer; }
.wn-nav button:hover:not(:disabled) { background: var(--surface-raised); }
.wn-nav button:disabled { opacity: 0.35; cursor: default; }
.wn-cal { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.wn-cal em { color: var(--text-muted); font-size: var(--fs-sm); font-style: normal; font-weight: var(--fw-bold); text-align: center; }
.wn-day { display: grid; place-items: center; aspect-ratio: 1; min-width: 0; padding: 0; border: 0; border-radius: var(--radius-sm); background: var(--wn-s0); color: var(--text-heading); font: var(--fw-bold) var(--fs-base)/var(--lh-none) var(--font-round); }
button.wn-day { cursor: pointer; }
.wn-day.is-off { background: none; color: var(--text-muted); opacity: 0.5; }
.wn-day[data-shade="1"] { background: var(--wn-s1); }
.wn-day[data-shade="2"] { background: var(--wn-s2); }
.wn-day[data-shade="3"] { background: var(--wn-s3); color: var(--accent-text); }
.wn-day[data-shade="4"] { background: var(--wn-s4); color: var(--accent-text); }
button.wn-day:hover { box-shadow: 0 0 0 2px var(--text-heading); }
.wn-day[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--surface-card), 0 0 0 4px var(--focus); }
.wn-versions { position: relative; flex: 1 1 0; min-height: 0; overflow: auto; overscroll-behavior: contain; margin: var(--sp-3) 0 0; border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface-raised); }
.wn-versions button { display: grid; grid-template-columns: minmax(0, 1fr) 58px 34px; align-items: center; width: 100%; box-sizing: border-box; min-height: 40px; padding: 0 var(--sp-6); border: 0; background: none; color: var(--text-heading); font: var(--fw-regular) var(--fs-base)/var(--lh-none) var(--font-round); text-align: left; cursor: pointer; }
.wn-versions b { font-weight: var(--fw-heavy); }
.wn-versions :is(span, i) { color: var(--text-muted); font-style: normal; }
.wn-versions i { text-align: right; font-variant-numeric: tabular-nums; }
.wn-versions button:hover { background: var(--wn-s0); }
.wn-versions [aria-pressed="true"] { background: var(--wn-s1); }
.wn-versions [aria-pressed="true"] :is(span, i) { color: var(--text-heading); }
.wn-tools { flex: 0 0 auto; display: grid; gap: var(--sp-5); margin-top: var(--sp-5); }
/* The filter is the game's own type-to-search picker (js/combobox.js fronts the select): the search box's size. */
.wn-tools .combo { width: 100%; min-width: 0; max-width: none; margin: 0; }
.wn-tools .combo-input { padding-right: 34px; text-overflow: ellipsis; }
.wn-tools :is(select, input) { width: 100%; box-sizing: border-box; min-height: 40px; margin: 0; padding: 0 var(--sp-6); border: 1px solid var(--border-strong); border-radius: var(--radius-lg); background: var(--surface-raised); color: var(--text-heading); font: var(--fw-bold) var(--fs-base)/var(--lh-normal) var(--font-round); }
.wn-read { min-width: 0; overflow: auto; overscroll-behavior: contain; padding-right: var(--sp-3); }
.wn-read h3 { position: sticky; top: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-1) var(--sp-5); margin: 0 0 var(--sp-4); padding: 2px 0 var(--sp-4); background: var(--surface-card); font-size: var(--fs-xl); font-weight: var(--fw-heavy); }
.wn-read h3 span { color: var(--text-muted); font-size: var(--fs-base); font-weight: var(--fw-regular); }
.wn-link { margin: 0; padding: 0; border: 0; background: none; color: var(--accent); font: var(--fw-bold) var(--fs-md)/var(--lh-normal) var(--font-round); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.wn-read .wn-lines { margin: 0 0 var(--sp-8); }
.wn-all { margin: 0 0 var(--sp-5); padding-top: var(--sp-7); border-top: 1px solid var(--border); font-size: var(--fs-lg); font-weight: var(--fw-heavy); }
.wn-group { margin: 0 0 var(--sp-7); }
.wn-group h4 { margin: 0 0 3px; color: var(--accent); font-size: var(--fs-base); font-weight: var(--fw-heavy); }
.wn-group ul { list-style: none; margin: 0; padding: 0; }
.wn-group li { display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: var(--sp-4); align-items: baseline; padding: var(--sp-2) 0; font-size: var(--fs-l); font-weight: var(--fw-regular); line-height: var(--lh-normal); }
.wn-group li > i { color: var(--text-muted); font-size: var(--fs-md); font-style: normal; font-weight: var(--fw-heavy); }
.wn-group li > i[data-kind="new"] { color: var(--text-moss); }
.wn-window mark { border-radius: var(--radius-xs); background: var(--c-gold-93b); color: inherit; }
.wn-actions { display: flex; gap: var(--sp-4); justify-content: flex-end; align-items: center; margin-top: var(--sp-8); flex: 0 0 auto; }
.wn-actions :is(.wn-quiet, .wn-nav) { margin-right: auto; }
.wn-actions .wn-nav b { font-size: var(--fs-base); font-variant-numeric: tabular-nums; white-space: nowrap; }
.wn-btn { border: 0; border-radius: var(--radius-pill); padding: 10px 20px; font: inherit; font-size: var(--fs-base); font-weight: var(--fw-heavy); cursor: pointer; }
.wn-btn.wn-primary { background: var(--accent); color: var(--accent-text); }
.wn-btn.wn-quiet { background: transparent; color: var(--accent); padding-inline: 8px; }
.wn-window :is(button, select, input, a, .wn-read):focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.wn-versions button:focus-visible { outline-offset: -2px; }
@media (max-width: 720px) {
  .wn-shade { padding: var(--sp-3); }
  .wn-window { padding: var(--sp-9) var(--sp-8) var(--sp-7); }
  .wn-tabs button { padding: 0 var(--sp-6); }
  .wn-row { grid-template-columns: 76px minmax(0, 1fr) 12px; gap: var(--sp-5); padding: var(--sp-3) var(--sp-2); }
  .wn-row img { width: 76px; height: 54px; }
  .wn-row small { -webkit-line-clamp: 3; }
  .wn-split { grid-template: auto minmax(0, 1fr) / minmax(0, 1fr); gap: var(--sp-6); }
  .wn-day { aspect-ratio: 1.35; }
  .wn-cal { gap: 3px; }
  .wn-versions { flex: none; height: 162px; }
  .wn-tools { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-4); }
}
@media (max-height: 500px) and (min-width: 560px) {
  .wn-split { grid-template: minmax(0, 1fr) / 250px minmax(0, 1fr); }
  .wn-side { overflow: auto; }
  .wn-day { aspect-ratio: 1.6; }
  .wn-versions { flex: none; height: 120px; }
  .wn-tools { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); margin-top: var(--sp-4); }
  .wn-tools :is(select, input) { padding-left: var(--sp-4); }
}
`;

function el(doc, tag, attrs = {}, text = '') {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

function setFlag(doc, value) {
  const root = doc?.documentElement;
  if (!root?.dataset) return;
  if (value) root.dataset.whatsNew = value;
  else delete root.dataset.whatsNew;
}

/**
 * PURE-ish: true once the game is ready for a window the player asked for while it loaded: the
 * loading card is gone, no sign-in gate, and the start card is not up.
 */
export function gameReady(doc) {
  const body = doc?.body;
  if (!body || body.classList?.contains('is-booting') || body.classList?.contains('online-gated')) return false;
  const start = doc.getElementById?.('overlay');
  return !(start && !start.classList?.contains('hidden') && !start.hidden);
}

/**
 * The window (built on first open). `fetch`, `now` and `since` (what the player last read about) are
 * injectable, for tests and the Explainer's preview of the next release.
 * @param {Document} doc
 */
export function createWhatsNewWindow(doc = globalThis.document, { fetch: fetchFn = globalThis.fetch?.bind(globalThis), now = () => Date.now(), since: sinceOf = () => whatsNewSince(doc) } = {}) {
  const T = WHATS_NEW_WINDOW_TEXT;
  let shade = null;
  let returnFocus = null;
  const parts = {};
  const cache = new Map();
  /** What is on show: the tab, a highlight's own page, and what is picked in the two lists. */
  const at = { tab: 'highlights', one: '', month: '', day: '', version: '', area: '', query: '' };
  /** The lists, once fetched (null before). */
  let list = null;
  let since = null;

  /** A file's data; fetched once, a failed one again the next time it is asked for. */
  const load = (path) => {
    if (!cache.has(path)) {
      cache.set(path, (async () => {
        const res = await fetchFn(new URL(path, doc.baseURI).href);
        if (!res?.ok) throw new Error(`${path}: ${res?.status}`);
        return res.json();
      })());
      cache.get(path).catch(() => cache.delete(path));
    }
    return cache.get(path);
  };
  const loadOr = (path, empty = null) => load(path).catch(() => empty);

  const button = (attrs, ...kids) => {
    const b = el(doc, 'button', { type: 'button', ...attrs });
    b.append(...kids);
    return b;
  };

  /** The release's text lines; a line about a feature with an Encyclopedia guide links it (hallux #8, WHATS_NEW_GUIDES). */
  const textLines = (lines) => {
    const ul = el(doc, 'ul', { class: 'wn-lines' });
    ul.append(...lines.map((text) => {
      const li = el(doc, 'li');
      const span = el(doc, 'span', {}, text);
      li.append(span);
      const guide = WHATS_NEW_GUIDES.find((g) => g.match.test(text));
      if (guide) {
        const a = el(doc, 'a', { href: guide.href, target: '_blank', rel: 'noopener', 'data-whats-new-guide': '' }, guide.text);
        span.append(' ', a);
      }
      return li;
    }));
    return ul;
  };

  const build = () => {
    if (!doc.getElementById('whats-new-css')) {
      const style = el(doc, 'style', { id: 'whats-new-css' });
      style.textContent = WHATS_NEW_WINDOW_STYLE;
      doc.head?.append(style);
    }
    shade = el(doc, 'div', { id: 'whats-new-shade', class: 'wn-shade', hidden: true });
    const win = el(doc, 'section', { id: 'whats-new-window', class: 'wn-window', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'whats-new-title', 'data-view': 'highlights' });
    // callfixes: the X is the way out Escape clicks (js/ui/enter-primary.js ENTER_CANCEL).
    const close = el(doc, 'button', { type: 'button', class: 'wn-close', 'aria-label': T.close, title: T.close, 'data-enter-cancel': '' }, '×');
    const head = el(doc, 'div', { class: 'wn-head' });
    parts.title = el(doc, 'h2', { id: 'whats-new-title', tabindex: '-1' });
    parts.tabs = el(doc, 'div', { class: 'wn-tabs', role: 'tablist' });
    parts.tabs.append(...T.tabs.map(([key, name]) => button({ role: 'tab', id: `whats-new-tab-${key}`, 'data-tab': key, 'aria-controls': 'whats-new-panel' }, name)));
    head.append(parts.title, parts.tabs);
    parts.sub = el(doc, 'p', { class: 'wn-sub' });
    parts.note = el(doc, 'p', { class: 'wn-note', role: 'status', hidden: true });
    // Highlights, and a highlight's own page.
    parts.body = el(doc, 'div', { class: 'wn-body' });
    parts.one = el(doc, 'div', { class: 'wn-body wn-one', hidden: true });
    // Every day and Versions: what to pick on the left, its changes on the right.
    parts.split = el(doc, 'div', { id: 'whats-new-panel', class: 'wn-split', role: 'tabpanel', hidden: true });
    const side = el(doc, 'div', { class: 'wn-side' });
    const nav = el(doc, 'div', { class: 'wn-nav' });
    parts.before = button({ 'data-step': '-1' }, '‹');
    parts.name = el(doc, 'b', { 'aria-live': 'polite' });
    parts.after = button({ 'data-step': '1' }, '›');
    nav.append(parts.before, parts.name, parts.after);
    parts.cal = el(doc, 'div', { class: 'wn-cal' });
    parts.versions = el(doc, 'div', { class: 'wn-versions' });
    const tools = el(doc, 'div', { class: 'wn-tools' });
    parts.area = el(doc, 'select', { 'aria-label': T.area });
    parts.area.append(...[['', T.everything], ...AREAS].map(([key, name]) => el(doc, 'option', { value: key }, name)));
    parts.query = el(doc, 'input', { type: 'search', placeholder: T.search, 'aria-label': T.searchLabel, autocomplete: 'off' });
    tools.append(parts.area, parts.query);
    side.append(nav, parts.cal, parts.versions, tools);
    parts.read = el(doc, 'div', { class: 'wn-read', tabindex: '0', role: 'region', 'aria-labelledby': 'whats-new-title' });
    parts.split.append(side, parts.read);
    const actions = el(doc, 'div', { class: 'wn-actions' });
    parts.back = button({ class: 'wn-btn wn-quiet', 'data-whats-new-back': '', hidden: true }, T.back);
    parts.all = button({ class: 'wn-btn wn-quiet', 'data-whats-new-all': '' }, T.seeAll(0));
    // ENTERKEY: Enter is Got it (js/ui/enter-primary.js), whatever has the focus but another button.
    parts.done = el(doc, 'button', { type: 'button', class: 'wn-btn wn-primary', 'data-whats-new-done': '', 'data-enter-primary': '' }, T.done);
    parts.turn = el(doc, 'div', { class: 'wn-nav', hidden: true });
    parts.prevOne = button({ 'data-step': '-1', 'aria-label': T.earlier }, '‹');
    parts.place = el(doc, 'b');
    parts.nextOne = button({ 'data-step': '1', 'aria-label': T.later }, '›');
    parts.turn.append(parts.prevOne, parts.place, parts.nextOne);
    actions.append(parts.back, parts.all, parts.turn, parts.done);
    win.append(close, head, parts.sub, parts.note, parts.body, parts.one, parts.split, actions);
    shade.append(win);
    parts.win = win;
    doc.body.append(shade);
    close.addEventListener('click', () => api.close());
    parts.done.addEventListener('click', () => api.close());
    win.addEventListener('click', onPick);
    parts.area.addEventListener('change', () => { at.area = parts.area.value; drawList(); });
    parts.query.addEventListener('input', () => { at.query = parts.query.value.trim(); drawList(); });
    shade.addEventListener('pointerdown', (e) => { if (e.target === shade) api.close(); });
    // Keys pressed in the window stay in it: the game's movement keys must not fire under it.
    shade.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        if (e.target === parts.query && parts.query.value) clearSearch();
        else api.close();
      } else onArrow(e);
    });
  };

  const note = (text) => {
    parts.note.textContent = text || '';
    parts.note.hidden = !text;
  };

  /** Shows one tab (and nothing of the others); `one` is a highlight's own page. */
  const setView = (tab, one = '') => {
    at.tab = tab;
    at.one = one;
    parts.win.setAttribute('data-view', one ? 'one' : tab);
    parts.tabs.hidden = Boolean(one);
    for (const b of parts.tabs.children) b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === tab));
    parts.title.textContent = T.title;
    parts.sub.hidden = tab !== 'highlights' || Boolean(one) || !parts.sub.textContent;
    parts.body.hidden = tab !== 'highlights' || Boolean(one);
    parts.one.hidden = !one;
    parts.split.hidden = tab === 'highlights';
    parts.split.setAttribute('aria-label', T.tabs.find(([key]) => key === tab)[1]);
    parts.cal.hidden = tab !== 'days';
    parts.versions.hidden = tab !== 'versions';
    parts.back.hidden = !one;
    parts.turn.hidden = !one || picks.pictures.length < 2;
    parts.all.hidden = tab !== 'highlights' || Boolean(one);
    if (tab !== 'versions') parts.win.removeAttribute('data-version');
    note('');
  };

  /* == Highlights == */
  const picture = (h, attrs = {}) => {
    const img = el(doc, 'img', { src: `${PICTURES_PATH}${h.file}`, alt: '', width: '1080', height: '720', ...attrs });
    return img;
  };
  let picks = { fresh: false, pictures: [], lines: [] };

  const drawHighlights = async () => {
    const [recent, highlights] = await Promise.all([loadOr(WHATS_NEW_PATH), loadOr(HIGHLIGHTS_PATH)]);
    picks = pickHighlights({ highlights: highlightsOf(highlights), releases: releasesOf(recent), since: since?.version || '' });
    const none = !picks.pictures.length && !picks.lines.length;
    const rows = el(doc, 'ul', { class: 'wn-rows' });
    rows.append(...picks.pictures.map((h) => {
      const words = el(doc, 'span');
      words.append(el(doc, 'b', {}, h.name), el(doc, 'small', {}, h.text));
      const img = picture(h);
      const row = button({ class: 'wn-row', 'data-highlight': h.id }, img, words, el(doc, 'i', { 'aria-hidden': 'true' }, '›'));
      // A picture that will not load leaves the row as text.
      img.addEventListener('error', () => { img.remove(); row.classList.add('is-plain'); });
      const li = el(doc, 'li');
      li.append(row);
      return li;
    }));
    parts.body.replaceChildren(rows, textLines(picks.lines.map((l) => l.text)));
    const words = picks.fresh ? sinceWords(since.at, now()) : '';
    const say = (n) => {
      parts.sub.textContent = none ? '' : words ? T.since(words, n) : T.recent;
      parts.sub.hidden = at.tab !== 'highlights' || Boolean(at.one) || !parts.sub.textContent;
      parts.all.textContent = T.seeAll(n);
    };
    say(0);
    if (at.tab === 'highlights') note(none ? T.failed : '');
    // How many changes in all: the long list, once it is in.
    const fresh = await loadLists().then((l) => (picks.fresh ? l.changes.filter((c) => compareVersions(c.version, since.version) > 0).length : 0));
    if (fresh) say(fresh);
    return !none;
  };

  const drawOne = (id) => {
    const h = picks.pictures.find((x) => x.id === id);
    if (!h) return false;
    setView('highlights', id);
    parts.title.textContent = h.name;
    let shown = picture(h, { alt: h.alt || '' });
    if (h.clip) {
      const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      shown = el(doc, 'video', { src: `${PICTURES_PATH}${h.clip}`, poster: `${PICTURES_PATH}${h.file}`, 'aria-label': h.alt || '', playsinline: true, loop: true, controls: true, autoplay: !still });
      shown.muted = true;
    }
    const kids = [shown, el(doc, 'p', {}, h.text)];
    if (h.find) {
      const find = el(doc, 'p', { class: 'wn-find' });
      find.append(el(doc, 'b', {}, T.find), ` ${h.find}`);
      kids.push(find);
    }
    if (h.more) {
      const p = el(doc, 'p');
      p.append(el(doc, 'a', { href: h.more[1], target: '_blank', rel: 'noopener', 'data-whats-new-guide': '' }, h.more[0]));
      kids.push(p);
    }
    parts.one.replaceChildren(...kids);
    parts.one.scrollTop = 0;
    const n = picks.pictures.indexOf(h);
    parts.place.textContent = T.place(n + 1, picks.pictures.length);
    parts.prevOne.disabled = n < 1;
    parts.nextOne.disabled = n >= picks.pictures.length - 1;
    // ‹ or › keeps the focus for the next press; at the end it goes to the title, never out of the window.
    if (![parts.prevOne, parts.nextOne].some((b) => b === doc.activeElement && !b.disabled)) parts.title.focus?.({ preventScroll: true });
    return true;
  };

  /* == Every day and Versions == */
  /** Every change, and every release with its few lines (the newest file's when the whole history will not load). */
  const loadLists = async () => {
    if (list?.whole) return list;
    const [changes, all] = await Promise.all([loadOr(CHANGES_PATH), loadOr(WHATS_NEW_ALL_PATH)]);
    const releases = releasesOf(all || (await loadOr(WHATS_NEW_PATH)));
    list = { changes: changesOf(changes), releases, whole: Boolean(changes && all) };
    return list;
  };

  const clearSearch = () => {
    at.area = '';
    at.query = '';
    parts.area.value = '';
    parts.query.value = '';
    drawList();
  };
  const filtered = () => Boolean(at.area || at.query);

  const groups = (changes) => groupChanges(changes).map((g) => {
    const box = el(doc, 'section', { class: 'wn-group' });
    const ul = el(doc, 'ul');
    ul.append(...g.changes.map((c) => {
      const li = el(doc, 'li');
      const words = el(doc, 'span');
      words.append(...markHits(c.text, at.query).map((p) => (p.hit ? el(doc, 'mark', {}, p.text) : p.text)));
      li.append(el(doc, 'i', { 'data-kind': c.kind }, kindName(c.kind)), words);
      return li;
    }));
    box.append(el(doc, 'h4', {}, g.name), ul);
    return box;
  });

  const setRead = (...kids) => {
    parts.read.replaceChildren(...kids);
    parts.read.scrollTop = 0;
  };
  const quiet = (text) => el(doc, 'p', { class: 'wn-note' }, text);
  const setStep = (btn, on, label) => {
    btn.disabled = !on;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  };

  const drawDays = (changes) => {
    const counts = tally(changes);
    const every = list.changes;
    const months = monthsOf(every);
    const last = every[0].date;
    const first = every.reduce((d, c) => (c.date < d ? c.date : d), last);
    at.day = at.day || last;
    at.month = months.includes(at.month) ? at.month : at.day.slice(0, 7);
    const m = months.indexOf(at.month);
    parts.name.textContent = monthName(at.month);
    setStep(parts.before, m > 0, T.monthBefore);
    setStep(parts.after, m < months.length - 1, T.monthAfter);
    const shade = shades(counts);
    const had = parts.cal.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-day') : '';
    const cells = monthCells(at.month, counts, first, last);
    const days = cells.filter((c) => c && !c.off).map((c) => c.day);
    const stop = days.includes(at.day) ? at.day : days[0];
    parts.cal.replaceChildren(
      ...['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => el(doc, 'em', { 'aria-hidden': 'true' }, d)),
      ...cells.map((c) => {
        if (!c) return el(doc, 'span');
        const n = String(Number(c.day.slice(8)));
        if (c.off) return el(doc, 'span', { class: 'wn-day is-off' }, n);
        const label = T.dayLabel(c.day, c.count);
        return el(doc, 'button', { type: 'button', class: 'wn-day', 'data-day': c.day, 'data-shade': shade(c.count), 'aria-pressed': String(!at.query && c.day === at.day), 'aria-label': label, title: label, tabindex: c.day === stop ? '0' : '-1' }, n);
      }),
    );
    if (had) parts.cal.querySelector(`[data-day="${had}"]`)?.focus?.();
    // A search reads the newest days with a match; else the picked day.
    const show = at.query ? Object.keys(counts).sort().reverse().slice(0, SEARCH_DAYS) : [at.day];
    if (!show.length) return setRead(quiet(T.noMatch));
    return setRead(...show.flatMap((day) => {
      const h = el(doc, 'h3', {}, longDay(day));
      h.append(el(doc, 'span', {}, countWords(counts[day] || 0)), ...list.releases.filter((r) => r.date === day).map((r) => button({ class: 'wn-link', 'data-version': r.version, title: T.readVersion }, r.version)));
      const g = groups(changes.filter((c) => c.date === day));
      return [h, ...(g.length ? g : [quiet(T.quietDay)])];
    }));
  };

  /** The versions the list shows: every one, or those the search and filter leave something of. */
  const shownVersions = (counts) => (filtered() ? list.releases.filter((r) => counts[r.version]) : list.releases);

  const drawVersions = (changes, jump) => {
    const counts = tally(changes, 'version');
    const rows = shownVersions(counts);
    if (rows.length && !rows.some((r) => r.version === at.version)) at.version = rows[0].version;
    const i = rows.findIndex((r) => r.version === at.version);
    const r = rows[i];
    parts.win.setAttribute('data-version', r ? r.version : '');
    parts.name.textContent = r ? r.version : T.noVersions;
    setStep(parts.before, i >= 0 && i < rows.length - 1, T.older(rows[i + 1]?.version));
    setStep(parts.after, i > 0, T.newer(rows[i - 1]?.version));
    const top = parts.versions.scrollTop;
    const had = parts.versions.contains(doc.activeElement);
    parts.versions.replaceChildren(...rows.map((x) => button({ class: 'wn-version', 'data-version': x.version, 'aria-pressed': String(x === r), 'aria-label': T.versionLabel(x.version, x.date, counts[x.version] || 0), tabindex: x === r ? '0' : '-1' },
      el(doc, 'b', {}, x.version), el(doc, 'span', {}, shortDay(x.date)), el(doc, 'i', {}, String(counts[x.version] || 0)))));
    // The picked version stays in view in a long list, without moving a list that already shows it.
    const box = parts.versions;
    const on = box.children[i];
    box.scrollTop = top;
    if (on && (jump || on.offsetTop < box.scrollTop || on.offsetTop + on.offsetHeight > box.scrollTop + box.clientHeight)) box.scrollTop = on.offsetTop - (box.clientHeight - on.offsetHeight) / 2;
    if (had) on?.focus?.({ preventScroll: true });
    if (!r) return setRead(quiet(T.noMatch));
    const n = counts[r.version] || 0;
    const h = el(doc, 'h3', {}, r.version);
    h.append(button({ class: 'wn-link', 'data-day': r.date, title: T.readDay }, longDay(r.date)));
    const short = !filtered() && shortToo(r.lines.length, n);
    return setRead(h, ...(short ? [textLines(r.lines)] : []), ...(short && n ? [el(doc, 'p', { class: 'wn-all' }, T.all(n))] : []), ...groups(changes.filter((c) => c.version === r.version)));
  };

  /** Draws the list tab on show from what is loaded. `jump` centres the picked version. */
  const drawList = (jump = false) => {
    if (!list || at.tab === 'highlights') return;
    if (at.tab === 'days' && !list.changes.length) {
      parts.name.textContent = '';
      parts.cal.replaceChildren();
      setStep(parts.before, false, T.monthBefore);
      setStep(parts.after, false, T.monthAfter);
      setRead();
      note(T.failed);
      return;
    }
    note(list.releases.length ? (list.changes.length && list.whole ? '' : T.partial) : T.failed);
    const changes = filterChanges(list.changes, { area: at.area, query: at.query });
    if (at.tab === 'days') drawDays(changes);
    else drawVersions(changes, jump);
  };

  const openList = async (tab, pick = {}) => {
    if (!api.isOpen()) show();
    setView(tab);
    Object.assign(at, pick);
    if (pick.version || pick.day) Object.assign(at, { area: '', query: '' });
    if (pick.day) at.month = pick.day.slice(0, 7);
    parts.area.value = at.area;
    parts.query.value = at.query;
    if (!list?.whole) note(T.loading);
    parts.title.focus?.({ preventScroll: true });
    await loadLists();
    if (at.tab === tab) drawList(true);
  };

  /* == Presses and keys == */
  function onPick(e) {
    const hit = (sel) => e.target?.closest?.(sel);
    let b = hit('[data-tab]');
    if (b) return b.getAttribute('data-tab') === 'highlights' ? api.showHighlights() : openList(b.getAttribute('data-tab'));
    b = hit('[data-highlight]');
    if (b) return drawOne(b.getAttribute('data-highlight'));
    if (hit('[data-whats-new-back]')) {
      const from = at.one;
      api.showHighlights();
      return parts.body.querySelector(`[data-highlight="${from}"]`)?.focus?.();
    }
    if (hit('[data-whats-new-all]')) return openList('days', { day: list?.changes[0]?.date || '' });
    b = hit('[data-step]');
    if (b) return api.step(Number(b.getAttribute('data-step')));
    b = hit('.wn-link[data-version]');
    if (b) return openList('versions', { version: b.getAttribute('data-version') });
    b = hit('.wn-link[data-day]');
    if (b) return openList('days', { day: b.getAttribute('data-day') });
    b = hit('.wn-version');
    if (b) {
      at.version = b.getAttribute('data-version');
      return drawList();
    }
    b = hit('.wn-day[data-day]');
    if (b) {
      at.day = b.getAttribute('data-day');
      at.query = '';
      parts.query.value = '';
      return drawList();
    }
    return undefined;
  }

  /** The arrows: Left and Right go to the highlight before or after; they step a version (Up and Down too, in its list); in the calendar they walk the days; on the tabs they change tab. */
  function onArrow(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || !/^Arrow/.test(e.key || '') || e.target === parts.query || e.target === parts.area) return;
    const forward = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    const sideways = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    const day = e.target?.closest?.('.wn-day[data-day]');
    if (e.target?.closest?.('[data-tab]')) {
      if (!sideways) return;
      e.preventDefault();
      const tabs = [...parts.tabs.children];
      const next = tabs[(tabs.findIndex((b) => b.getAttribute('data-tab') === at.tab) + (forward ? 1 : tabs.length - 1)) % tabs.length];
      next.click();
      next.focus?.();
    } else if (day) {
      e.preventDefault();
      const to = addDays(day.getAttribute('data-day'), (sideways ? 1 : 7) * (forward ? 1 : -1));
      parts.cal.querySelector(`[data-day="${to}"]`)?.focus?.();
    } else if (at.one) {
      // A clip's own controls use the arrows to wind it.
      if (!sideways || e.target?.closest?.('video')) return;
      e.preventDefault();
      api.step(forward ? 1 : -1);
    } else if (at.tab === 'versions' && (sideways || e.target?.closest?.('.wn-versions'))) {
      e.preventDefault();
      // Down the list is older; Left is older too, as before.
      api.step(e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1);
    }
  }

  const show = () => {
    if (!shade) build();
    if (!api.isOpen()) returnFocus = doc.activeElement;
    shade.hidden = false;
    setFlag(doc, 'open');
    markWhatsNewRead(doc, now());
  };

  const api = {
    isOpen: () => Boolean(shade && !shade.hidden),
    view: () => (at.one ? 'one' : at.tab),
    /** Opens on the Highlights (resolves once they are drawn, and the count of every change is in). */
    async open() {
      show();
      setView('highlights');
      parts.body.scrollTop = 0;
      parts.title.focus?.({ preventScroll: true });
      since = await sinceOf();
      return drawHighlights();
    },
    showHighlights() {
      setView('highlights');
      parts.title.focus?.({ preventScroll: true });
      return parts.body.children.length ? true : api.open();
    },
    showHighlight: (id) => drawOne(id),
    /** Every day, on `day` (else the newest). */
    showDays: (day = '') => openList('days', day ? { day } : {}),
    /** Versions, on `version` (else the one last picked, or the newest). */
    showVersions: (version = '') => openList('versions', version ? { version } : {}),
    /** Opens on one version (an Activity link's); the newest when the window doesn't have it. */
    async openVersion(version) {
      await openList('versions', { version });
      return at.version === version;
    },
    /** ‹ and ›: on a highlight's page the one before (-1) or after (1); the month before or after; in Versions the older (-1) or newer (1) one. */
    step(dir) {
      if (at.one) {
        const to = picks.pictures[picks.pictures.findIndex((h) => h.id === at.one) + Math.sign(dir)];
        return to ? drawOne(to.id) : false;
      }
      if (!list || at.tab === 'highlights') return false;
      if (at.tab === 'days') {
        const months = monthsOf(list.changes);
        const to = months[months.indexOf(at.month) + Math.sign(dir)];
        if (!to) return false;
        at.month = to;
      } else {
        const rows = shownVersions(tally(filterChanges(list.changes, { area: at.area, query: at.query }), 'version'));
        const to = rows[rows.findIndex((r) => r.version === at.version) - Math.sign(dir)];
        if (!to) return false;
        at.version = to.version;
      }
      drawList();
      return true;
    },
    /** #1102: the newest release in play/whats-new.json (the release this page runs), or ''. */
    async latestVersion() {
      return releasesOf(await load(WHATS_NEW_PATH))[0]?.version || '';
    },
    /** What the welcome card's line needs: { since, picks }, or null with nothing new (js/ui/whats-new-line.js). */
    async news() {
      const from = await sinceOf();
      if (!from) return null;
      const [recent, highlights] = await Promise.all([loadOr(WHATS_NEW_PATH), loadOr(HIGHLIGHTS_PATH)]);
      return { since: from, picks: pickHighlights({ highlights: highlightsOf(highlights), releases: releasesOf(recent), since: from.version }) };
    },
    close() {
      if (!api.isOpen()) return;
      shade.hidden = true;
      parts.one.replaceChildren(); // a clip stops
      setFlag(doc, '');
      const back = returnFocus;
      returnFocus = null;
      // The opener after a keyboard open and close, the world after a click (focus-return.js).
      if (back && typeof back.focus === 'function' && back.isConnected) focusBack(back, { doc });
    },
  };
  return api;
}

/**
 * The Menu row, the welcome card's line and the loading card's request (game.js calls this once, after installMoreMenu).
 * A request waits, checking every `poll` ms, until gameReady. Returns the window.
 */
export function installWhatsNewWindow({ doc = globalThis.document, fetch: fetchFn, poll = 400, ready = () => gameReady(doc) } = {}) {
  const notes = createWhatsNewWindow(doc, fetchFn ? { fetch: fetchFn } : undefined);
  const list = doc.getElementById?.('more-list');
  if (list && !doc.getElementById(WHATS_NEW_MENU.id)) {
    const row = el(doc, 'button', { type: 'button', id: WHATS_NEW_MENU.id, class: 'chrome-btn', title: WHATS_NEW_MENU.tip }, WHATS_NEW_MENU.label);
    // The Menu closes on a pick (game.js installMoreMenu).
    row.addEventListener('click', () => { notes.open(); });
    list.append(row);
  }
  // #1102: the version line, read the first time the Menu opens (no fetch on a load that never opens it).
  doc.getElementById?.('more-btn')?.addEventListener?.('click', () => { mountMenuVersion(doc, notes); }, { once: true });
  let timer = null;
  const serve = () => {
    if (!whatsNewRequested(doc)) return;
    if (!ready()) {
      setFlag(doc, 'queued');
      if (!timer) timer = setInterval(serve, poll);
      return;
    }
    if (timer) clearInterval(timer);
    timer = null;
    takeWhatsNewRequest(doc);
    notes.open();
  };
  doc.addEventListener?.(WHATS_NEW_REQUEST_EVENT, serve);
  serve();
  // I967, W392: the welcome card's line: "New since ...", or "What's new" with all of it read.
  mountStartNews(doc, notes);
  // #745 fallback: the quiet "What's new in vX.Y" link in an Activity line opens it at that version.
  (doc.body || doc).addEventListener?.('click', (e) => {
    const link = e.target?.closest?.('[data-whats-new-version]');
    if (!link) return;
    e.preventDefault?.();
    notes.openVersion(link.getAttribute('data-whats-new-version'));
  });
  return notes;
}
