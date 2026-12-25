/**
 * SOCIALUI (Austin 2026-11-30, "I like the proposed new UI. Let's go ahead and implement with your
 * recommendations."): the one window the People window (Buddies and Groups, js/features/buddies-feature.js
 * and groups-feature.js) and the Auctions window (features/auctions-feature.js) are built from, so the
 * three stop looking like three games.
 *
 * - One shell: the side sheets' header (28 px icon, heavy title, round close, js/ui/panel-shell.js), a
 *   quiet meta line ("5 of 17 buddies online", "You have 1,250₡"), one tab strip, one width (600) and
 *   height, and a footer with the status line and the Esc hint. Centred over the world, as before.
 * - One segmented control: the window's tabs (with counts), the buddy sort and Bought / Sold / Expired.
 * - One tool bar at the top of each tab: search, filters, at most one action.
 * - One row: a picture, the name line, one meta line, the actions on the right. One filled violet
 *   button per row (the main thing), quiet parchment for the rest, and the round ... menu, where the
 *   destructive actions (Remove, Leave, Block, Report, Cancel auction) sit in red, last, each still
 *   asking first (the caller's prompt).
 * - Sections with small-caps headings and counts that fold, as Glitch's contact list's
 *   "Offline contacts (12)" and "Groups (2)" toggles (ContactList.as).
 * - On a phone (html.touch-phone) the window is a full-screen sheet; a row's quiet second button
 *   (.is-sec) moves into its ... menu (the caller adds it there with phone: true).
 * - People is a side window (I602, side: true): at the left like Quests and Projects, one open at a time
 *   (js/ui/panel-shell.js), the street bright and playable beside it. At that width its rows are the phone's,
 *   the second button in the ... menu, and its forms one column. Auctions stays centred. A phone keeps the
 *   full screen, and Classic its own window over the bright street, not modal either. Ours: Glitch's contact
 *   list sat in the chat column at the right (ContactList.as).
 *
 * Classic restyles the same elements in public/css/classic.css (the dialog frame and red close X,
 * grey tab buttons, contact rows with the #97be00 dot, the dark and minor buttons, the verb menu's rows).
 *
 * Built with createElement only, so the features' tests run it on their small fake DOMs.
 */

import { sheetKeyToWorld } from './panel-shell.js?v=a44aa122';

export const SW_TEXT = Object.freeze({
  close: 'Close',
  escHint: 'to close',
  more: (name) => `More for ${name}`,
});

/** Inline icons (stroke follows the text colour). */
export const SW_ICON = Object.freeze({
  x: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  search: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/></svg>',
  more: '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3.2" cy="8" r="1.6"/><circle cx="8" cy="8" r="1.6"/><circle cx="12.8" cy="8" r="1.6"/></svg>',
  plus: '<svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 2v10M2 7h10"/></svg>',
  check: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6.5 5 9.2 10 3"/></svg>',
  chat: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 4.5h13v8.5h-7l-4 3v-3h-2z"/></svg>',
  star: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.8l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5L2.8 8l5-.6z"/></svg>',
  people: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="3"/><path d="M3.6 19.2c.6-3.4 2.7-5.2 5.4-5.2s4.8 1.8 5.4 5.2"/><path d="M16.4 6.2a2.4 2.4 0 1 1 0 4.8M16.6 13.5c2.2.3 3.7 1.9 4.3 4.9"/></svg>',
  tag: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12.5V4h8.5l8.5 8.5-8 8z"/><circle cx="8" cy="8.5" r="1.4"/></svg>',
  chev: '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5"/></svg>',
});

export const SW_STYLE = `
.sw-shade { position: fixed; inset: 0; z-index: calc(var(--z-dialog) + 4); display: grid; place-items: center; background: var(--overlay-scrim); pointer-events: auto;
  padding: calc(var(--sp-8) + var(--safe-t, 0px)) calc(var(--sp-8) + var(--safe-r, 0px)) calc(var(--sp-8) + var(--safe-b, 0px)) calc(var(--sp-8) + var(--safe-l, 0px)); }
.sw-shade[hidden] { display: none; }
.sw-win { position: relative; box-sizing: border-box; width: min(600px, 100%); height: min(660px, calc(100vh - 2rem)); height: min(660px, calc(100dvh - 2rem - var(--safe-t, 0px) - var(--safe-b, 0px)));
  display: flex; flex-direction: column; overflow: hidden; background: var(--surface); color: var(--text); border: 1px solid var(--border); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3);
  font: var(--fw-regular) var(--fs-base)/var(--lh-normal) var(--font-round); text-align: left; }
.sw-win [hidden] { display: none !important; }
.sw-win button, .sw-win input, .sw-win select, .sw-win textarea { font-family: inherit; color: inherit; }
.sw-win :focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.sw-head { flex: none; display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-6) var(--sp-4) var(--sp-4) var(--sp-8); }
.sw-icon { width: 28px; height: 28px; flex: none; object-fit: contain; }
.sw-head h2 { margin: 0; font-size: var(--fs-xl); font-weight: var(--fw-heavy); line-height: var(--lh-tight); color: var(--text); }
.sw-head h2:focus { outline: none; }
.sw-meta { flex: 1 1 auto; min-width: 0; color: var(--text-muted); font-size: var(--fs-sm); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sw-meta b { color: var(--status-good); font-weight: var(--fw-heavy); }
.sw-meta .sw-cur { color: var(--text); font-weight: var(--fw-heavy); }
.sw-x { flex: none; display: inline-grid; place-items: center; width: 32px; height: 32px; margin: 0; padding: 0; border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--text-muted); cursor: pointer; }
.sw-x:hover { background: var(--surface-hover); color: var(--text); }
.sw-seg { flex: none; display: flex; gap: 2px; padding: 3px; border-radius: var(--radius-pill); background: var(--surface-sunken); }
.sw-tabs { margin: 0 var(--sp-8) var(--sp-4); }
.sw-seg button { flex: 1 1 0; min-width: 0; height: 30px; padding: 0 var(--sp-5); border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--text-muted);
  font-size: var(--fs-sm); font-weight: var(--fw-heavy); cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-3); }
.sw-seg button:hover { color: var(--text); }
.sw-seg button[aria-selected="true"], .sw-seg button[aria-pressed="true"] { background: var(--surface-raised); color: var(--text); box-shadow: var(--shadow-1); }
.sw-seg .sw-n { min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box; border-radius: var(--radius-pill); background: color-mix(in srgb, var(--text-muted) 14%, transparent); font-size: var(--fs-xs); line-height: 18px; }
.sw-seg button[aria-selected="true"] .sw-n { background: var(--accent-soft); color: var(--accent); }
.sw-seg.is-small { display: inline-flex; }
.sw-seg.is-small button { flex: none; height: 26px; font-size: var(--fs-sm); padding: 0 var(--sp-5); }
.sw-panel { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; }
.sw-tools { flex: none; display: flex; gap: var(--sp-3); align-items: center; padding: 0 var(--sp-8) var(--sp-4); flex-wrap: wrap; }
.sw-tools:empty { display: none; }
.sw-tools .sw-find { flex: 1 1 160px; min-width: 0; display: flex; margin: 0; }
.sw-search { flex: 1 1 180px; min-width: 0; display: flex; align-items: center; gap: var(--sp-3); height: 34px; box-sizing: border-box; margin: 0; padding: 0 var(--sp-6); border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: var(--surface-raised); color: var(--text-subtle); }
.sw-search input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; padding: 0; background: transparent; color: var(--text); font-size: var(--fs-base); }
.sw-search input::placeholder { color: var(--text-subtle); }
.sw-search:focus-within { box-shadow: 0 0 0 2px color-mix(in srgb, var(--focus) 35%, transparent); }
.sw-tools select, .sw-tools .combo-input { height: 34px; box-sizing: border-box; padding: 0 var(--sp-6); border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: var(--surface-raised); font-size: var(--fs-md); font-weight: var(--fw-bold); color: var(--text); max-width: 100%; }
.sw-fchips { flex: none; display: flex; gap: var(--sp-3); flex-wrap: wrap; padding: 0 var(--sp-8) var(--sp-4); }
.sw-fchip { display: inline-flex; align-items: center; gap: var(--sp-2); height: 26px; padding: 0 var(--sp-2) 0 var(--sp-5); border-radius: var(--radius-pill); background: var(--accent-soft); color: var(--accent); font-size: var(--fs-sm); font-weight: var(--fw-heavy); }
.sw-fchip button { display: grid; place-items: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: var(--radius-round); background: transparent; color: inherit; cursor: pointer; }
.sw-fchip button:hover { background: color-mix(in srgb, var(--accent) 15%, transparent); }
.sw-btn { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-3); height: 30px; margin: 0; padding: 0 var(--sp-7); border: 0; border-radius: var(--radius-pill);
  font-size: var(--fs-sm); font-weight: var(--fw-heavy); cursor: pointer; white-space: nowrap; }
.sw-btn.is-primary { background: var(--accent); color: var(--accent-text); box-shadow: var(--shadow-1); }
.sw-btn.is-primary:hover { background: var(--accent-hover); }
.sw-btn.is-primary.is-armed { background: var(--text); }
.sw-btn.is-quiet { background: var(--surface-hover); color: var(--text); }
.sw-btn.is-quiet:hover { background: color-mix(in srgb, var(--surface-hover) 70%, var(--border-strong)); }
.sw-btn:is(:disabled, [aria-disabled="true"]) { opacity: 0.55; cursor: default; }
.sw-tools .sw-btn { height: 34px; }
.sw-more { flex: none; display: grid; place-items: center; width: 30px; height: 30px; margin: 0; padding: 0; border: 0; border-radius: var(--radius-round); background: transparent; color: var(--text-muted); cursor: pointer; }
.sw-more:hover, .sw-more[aria-expanded="true"] { background: var(--surface-hover); color: var(--text); }
.sw-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 var(--sp-4) var(--sp-6); scrollbar-width: thin; }
.sw-sh { display: flex; align-items: center; gap: var(--sp-3); margin: 0; padding: var(--sp-6) var(--sp-4) var(--sp-2); font-size: var(--fs-sm); font-weight: var(--fw-heavy); letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-muted); }
.sw-sh .sw-c { font-weight: var(--fw-heavy); color: var(--text-subtle); letter-spacing: 0; }
.sw-sh button.sw-tog { display: inline-flex; align-items: center; gap: var(--sp-3); margin: 0; padding: 0; border: 0; background: none; font: inherit; letter-spacing: inherit; text-transform: inherit; color: inherit; cursor: pointer; }
.sw-sh button.sw-tog svg { transition: transform 120ms; }
.sw-sh button.sw-tog[aria-expanded="false"] svg { transform: rotate(-90deg); }
.sw-sh .sw-right { margin-left: auto; text-transform: none; letter-spacing: 0; font-size: var(--fs-sm); font-weight: var(--fw-bold); }
.sw-rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 1px; }
.sw-row { position: relative; display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; gap: var(--sp-5); align-items: center; min-height: 52px; box-sizing: border-box; padding: var(--sp-3) var(--sp-4); border-radius: var(--radius-lg); background: none; }
.sw-row[data-ctx] { cursor: pointer; }
.sw-row:hover { background: var(--surface-hover); }
.sw-row.is-one { min-height: 42px; padding-top: var(--sp-2); padding-bottom: var(--sp-2); }
.sw-row .social-av { width: 36px; height: 36px; font-size: var(--fs-base); box-shadow: 0 0 0 2px var(--surface-raised); }
.sw-row.is-one .social-av { width: 30px; height: 30px; margin: 0 3px; font-size: var(--fs-md); }
.sw-row[data-online="false"] .social-av { opacity: 0.55; }
.sw-row .social-av .social-dot { width: 11px; height: 11px; box-shadow: 0 0 0 2px var(--surface); }
.sw-tile { width: 36px; height: 36px; border-radius: var(--radius-lg); display: grid; place-items: center; color: var(--text-inverse); font-weight: var(--fw-heavy); font-size: var(--fs-l); }
.sw-tile.is-chat { background: var(--accent-soft); color: var(--accent); }
.sw-row .sw-tile.social-av { width: 36px; height: 36px; border-radius: var(--radius-lg); box-shadow: none; font-size: var(--fs-l); }
.sw-what { min-width: 0; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: start; }
button.sw-what { cursor: pointer; border-radius: var(--radius-xs); }
.sw-l1 { display: flex; align-items: center; gap: var(--sp-3); min-width: 0; font-size: var(--fs-base); font-weight: var(--fw-heavy); color: var(--text); }
.sw-nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sw-l2 { display: block; margin-top: 1px; color: var(--text-muted); font-size: var(--fs-sm); font-weight: var(--fw-regular); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sw-row.is-full .sw-l2 { overflow: visible; white-space: normal; overflow-wrap: anywhere; }
.sw-what[data-sw-reveal] { cursor: pointer; border-radius: var(--radius-xs); }
.sw-l2 .sw-here { color: var(--status-good); font-weight: var(--fw-heavy); }
.sw-l2 .sw-soon { color: var(--warn); font-weight: var(--fw-heavy); }
.sw-l2 button.sw-link { display: inline; margin: 0; padding: 0; border: 0; background: none; color: var(--accent); font-size: inherit; font-weight: var(--fw-heavy); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
.sw-chip { flex: none; display: inline-block; height: 18px; padding: 0 7px; border-radius: var(--radius-pill); font-size: var(--fs-2xs); font-weight: var(--fw-heavy); line-height: 18px; letter-spacing: 0.02em; background: var(--surface-sunken); color: var(--text-muted); }
.sw-chip.is-new { background: var(--c-orange-68); color: var(--text-inverse); }
.sw-chip.is-on { background: var(--surface-moss); color: var(--text-moss); }
.sw-chip.is-acc { background: var(--accent-soft); color: var(--accent); }
.sw-acts { display: flex; align-items: center; justify-content: flex-end; gap: var(--sp-3); }
.sw-note-ok { display: inline-flex; align-items: center; gap: var(--sp-2); margin-right: 2px; color: var(--status-good); font-size: var(--fs-sm); font-weight: var(--fw-heavy); white-space: nowrap; }
.sw-expand { grid-column: 2 / -1; margin: 2px 0 var(--sp-3); padding: var(--sp-5) var(--sp-6); border-radius: var(--radius-lg); background: var(--surface-raised); border: 1px solid var(--border); font-size: var(--fs-sm); color: var(--text-muted); cursor: default; }
.sw-expand p { margin: 0 0 var(--sp-3); }
.sw-who { display: flex; flex-wrap: wrap; gap: var(--sp-3); margin-top: var(--sp-3); }
.sw-pchip { display: inline-flex; align-items: center; gap: var(--sp-3); height: 28px; margin: 0; padding: 0 var(--sp-5); border: 0; border-radius: var(--radius-pill); background: var(--surface-hover); color: var(--text); font-weight: var(--fw-heavy); font-size: var(--fs-sm); }
button.sw-pchip { cursor: pointer; }
button.sw-pchip:hover { background: var(--accent-soft); color: var(--accent); }
.sw-card { margin: var(--sp-4) var(--sp-4) var(--sp-2); padding: var(--sp-6) var(--sp-7); border-radius: var(--radius-xl); background: var(--surface-raised); border: 1px solid var(--border); }
.sw-card.is-good { display: flex; align-items: center; gap: var(--sp-5); background: var(--surface-moss); border-color: var(--border-sage); color: var(--text-moss); }
.sw-card.is-good p { margin: 0; flex: 1; font-weight: var(--fw-heavy); }
.sw-card h3 { margin: 0 0 var(--sp-3); font-size: var(--fs-base); font-weight: var(--fw-heavy); color: var(--text); }
.sw-card p { margin: var(--sp-2) 0; font-size: var(--fs-md); }
.sw-field { display: grid; gap: var(--sp-2); margin: var(--sp-4) 0; font-size: var(--fs-sm); font-weight: var(--fw-heavy); color: var(--text-muted); }
.sw-field input, .sw-field textarea, .sw-expand input, .sw-expand textarea { box-sizing: border-box; width: 100%; border: 1px solid var(--border-strong); border-radius: var(--radius-lg); background: var(--surface); padding: 7px var(--sp-5); font-size: var(--fs-base); font-weight: var(--fw-regular); color: var(--text); }
.sw-field textarea, .sw-expand textarea { min-height: 54px; resize: vertical; }
.sw-radios { display: flex; gap: var(--sp-3); flex-wrap: wrap; }
.sw-radios label { flex: 1 1 12rem; display: flex; gap: var(--sp-3); align-items: flex-start; padding: var(--sp-4) var(--sp-5); border-radius: var(--radius-lg); border: 1px solid var(--border); background: var(--surface); font-size: var(--fs-sm); font-weight: var(--fw-bold); color: var(--text); cursor: pointer; }
.sw-radios input { accent-color: var(--accent); margin: 2px 0 0; }
.sw-inl { display: flex; align-items: center; gap: var(--sp-4); flex-wrap: wrap; }
.sw-inl.is-end { justify-content: flex-end; margin-top: var(--sp-5); }
.sw-empty { display: grid; justify-items: center; gap: var(--sp-3); text-align: center; padding: var(--sp-10) var(--sp-10) var(--sp-9); color: var(--text-muted); }
.sw-empty .sw-em-i { width: 44px; height: 44px; border-radius: var(--radius-round); display: grid; place-items: center; background: var(--surface-sunken); color: var(--text-subtle); }
.sw-empty strong { color: var(--text); font-size: var(--fs-base); font-weight: var(--fw-heavy); }
.sw-empty p { margin: 0; font-size: var(--fs-md); max-width: 300px; }
.sw-foot { flex: none; display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); min-height: 34px; box-sizing: border-box; padding: var(--sp-4) var(--sp-8); border-top: 1px solid var(--border); color: var(--text-muted); font-size: var(--fs-sm); }
.sw-st { min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sw-st[data-tone="good"] { color: var(--status-good); font-weight: var(--fw-heavy); }
.sw-st[data-tone="bad"] { color: var(--text-danger); font-weight: var(--fw-heavy); }
.sw-esc { flex: none; display: inline-flex; align-items: center; gap: var(--sp-2); }
.sw-kcap { display: inline-grid; place-items: center; box-sizing: border-box; min-width: 16px; height: 16px; padding: 0 3px; font-size: var(--fs-xs); font-weight: var(--fw-heavy); line-height: var(--lh-none); color: var(--text-muted); background: var(--surface-sunken); border: 1px solid var(--border-strong); border-radius: var(--radius-xs); }
.sw-pop { position: fixed; z-index: var(--z-raised); box-sizing: border-box; min-width: 220px; max-width: 280px; padding: var(--sp-2); border-radius: var(--radius-xl); background: var(--surface-raised); border: 1px solid var(--border); box-shadow: var(--shadow-2);
  font: var(--fw-regular) var(--fs-md)/var(--lh-snug) var(--font-round); color: var(--text); text-align: left; }
.sw-pop[hidden] { display: none; }
.sw-pop .sw-ph { padding: var(--sp-3) var(--sp-5) var(--sp-2); font-size: var(--fs-sm); font-weight: var(--fw-heavy); letter-spacing: 0.04em; text-transform: uppercase; color: var(--text-subtle); }
.sw-pop button { display: grid; width: 100%; gap: 1px; margin: 0; padding: 7px var(--sp-5); border: 0; border-radius: var(--radius-md); background: none; color: inherit; text-align: left; cursor: pointer; font: inherit; font-weight: var(--fw-heavy); }
.sw-pop button small { font-weight: var(--fw-regular); font-size: var(--fs-sm); color: var(--text-subtle); }
.sw-pop button:hover, .sw-pop button:focus-visible { background: var(--accent-soft); outline: none; }
.sw-pop button.is-danger { color: var(--text-danger); }
.sw-pop button.is-danger:hover, .sw-pop button.is-danger:focus-visible { background: var(--status-danger-soft); }
.sw-pop button:disabled { opacity: 0.55; cursor: default; }
.sw-pop hr { margin: var(--sp-2) var(--sp-3); border: 0; border-top: 1px solid var(--border); }
:root.touch-phone .sw-shade { padding: 0; place-items: stretch; }
:root.touch-phone .sw-win { width: 100%; max-width: none; height: 100%; border: 0; border-radius: 0; box-shadow: none; padding: var(--safe-t, 0px) var(--safe-r, 0px) var(--safe-b, 0px) var(--safe-l, 0px); }
:root.touch-phone .sw-head { padding: var(--sp-3) var(--sp-3) var(--sp-4) var(--sp-8); }
:root.touch-phone .sw-x { width: 44px; height: 44px; }
:root.touch-phone .sw-esc { display: none; }
:root.touch-phone .sw-row { min-height: 56px; }
:root.touch-phone .sw-row.is-one { min-height: 48px; }
:root.touch-phone .sw-btn { height: 36px; }
:root.touch-phone .sw-more { width: 36px; height: 36px; }
:root.touch-phone .sw-seg button { height: 34px; }
:root.touch-phone .sw-row .is-sec, :root.touch-phone .sw-row .sw-note-ok { display: none; }
/* I602: the side window (People), in the place of the side sheets (style.css, the panel shell). */
[data-ui="modern"] .sw-shade.is-side { position: absolute; inset: calc(var(--hud-h) + 6px + var(--safe-t, 0px)) auto auto var(--hud-inset); z-index: var(--z-panel); display: block; box-sizing: border-box;
  width: var(--sheet-w); max-width: calc(100% - 2 * var(--hud-inset)); height: min(660px, calc(100% - var(--hud-h) - 6px - var(--pack-live-height, 72px) - 8px - var(--safe-t, 0px))); padding: 0; background: none; }
[data-ui="modern"] .sw-shade.is-side[hidden] { display: none; }
@media (max-height: 500px) { [data-ui="modern"] .sw-shade.is-side { height: calc(100% - var(--hud-h) - 6px - 8px - var(--safe-t, 0px)); } }
[data-ui="modern"] .is-side .sw-win { width: 100%; height: 100%; border-radius: var(--radius-l); animation: ui-sheet-in var(--motion-med) var(--ease-out); }
[data-ui="modern"] .is-side .sw-row .is-sec, [data-ui="modern"] .is-side .sw-row .sw-note-ok { display: none; }
[data-ui="modern"] .is-side .sw-head { padding: var(--sp-5) var(--sp-4) var(--sp-4) var(--sp-6); }
[data-ui="modern"] .is-side .sw-tabs { margin: 0 var(--sp-6) var(--sp-4); }
[data-ui="modern"] .is-side :is(.sw-tools, .sw-fchips) { padding: 0 var(--sp-6) var(--sp-4); }
[data-ui="modern"] .is-side .sw-foot { padding: var(--sp-4) var(--sp-6); }
[data-ui="modern"] .is-side .sw-radios { display: grid; }
[data-ui="modern"] .is-side .sw-expand { grid-column: 1 / -1; }
[data-ui="modern"] .is-side .sw-nm { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; overflow-wrap: anywhere; line-height: var(--lh-snug); }
[data-ui="modern"] .is-side [data-groups-invites] .sw-acts { grid-column: 2 / -1; justify-content: flex-start; }
@media (prefers-reduced-motion: reduce) { [data-ui="modern"] .is-side .sw-win { animation: none; } }
/* The Hall Room's bar hides under the centred windows; beside a side window there is room for it. */
[data-ui="modern"] body:has(.sw-shade.is-side:not([hidden])):not(:has(.hst-win, .hall-deco, .sw-shade:not(.is-side):not([hidden]))) .hall-bar:not([hidden]) { visibility: visible; }
`;

export function swEl(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/** An element holding one of SW_ICON's pictures. */
export function swIcon(name, tag = 'span', attrs = {}) {
  const n = swEl(tag, { 'aria-hidden': 'true', ...attrs });
  n.innerHTML = SW_ICON[name] || '';
  return n;
}

const STYLED = new WeakSet();
function ensureStyle(doc) {
  if (STYLED.has(doc)) return;
  STYLED.add(doc);
  const style = swEl('style', { id: 'social-window-css' });
  style.textContent = SW_STYLE;
  doc.head?.append?.(style);
}

/** A button: kind 'primary' (the row's one filled button) or 'quiet'; sec: on a phone it moves into the ... menu. */
export function swBtn(label, { kind = 'quiet', attrs = {}, run = null, disabled = false, sec = false, cls = '', icon = '' } = {}) {
  const b = swEl('button', { type: 'button', class: `sw-btn is-${kind}${sec ? ' is-sec' : ''}${cls ? ` ${cls}` : ''}`, ...attrs });
  if (icon) b.append(swIcon(icon));
  b.append(document.createTextNode(label));
  b.disabled = Boolean(disabled);
  if (run) b.addEventListener('click', (e) => { e?.stopPropagation?.(); run(e); });
  return b;
}

/**
 * The segmented control: items [{ id, label, n?, on? }]; role 'tab' (aria-selected) for tabs and sub-views,
 * 'toggle' (aria-pressed) for a sort. pick(id) runs on a click. attr names each button's hook attribute.
 */
export function swSeg(items, { role = 'tab', label = '', small = false, cls = '', attrs = {}, attr = '', pick = null } = {}) {
  const seg = swEl('div', { class: `sw-seg${small ? ' is-small' : ''}${cls ? ` ${cls}` : ''}`, role: role === 'tab' ? 'tablist' : 'group', 'aria-label': label || false, ...attrs });
  const buttons = {};
  for (const it of items) {
    const b = swEl('button', { type: 'button', ...(role === 'tab' ? { role: 'tab', 'aria-selected': String(Boolean(it.on)) } : { 'aria-pressed': String(Boolean(it.on)) }), ...(attr ? { [attr]: it.id } : {}), ...(it.attrs || {}) });
    b.append(document.createTextNode(it.label));
    const n = swEl('span', { class: 'sw-n', hidden: it.n == null }, it.n == null ? '' : String(it.n));
    b.append(n);
    b.addEventListener('click', () => pick?.(it.id));
    buttons[it.id] = { button: b, count: n };
    seg.append(b);
  }
  return {
    el: seg,
    buttons,
    select(id) {
      for (const [k, { button }] of Object.entries(buttons)) button.setAttribute(role === 'tab' ? 'aria-selected' : 'aria-pressed', String(k === id));
    },
    count(id, n) {
      const c = buttons[id]?.count;
      if (!c) return;
      c.hidden = n == null;
      c.textContent = n == null ? '' : String(n);
    },
  };
}

/** The search box of a tool bar. */
export function swSearch(placeholder, { attrs = {}, value = '', type = 'search', maxlength = null } = {}) {
  const label = swEl('label', { class: 'sw-search' });
  label.append(swIcon('search'));
  const input = swEl('input', { type, placeholder, 'aria-label': placeholder, maxlength: maxlength == null ? false : String(maxlength), autocomplete: 'off', ...attrs });
  input.value = value;
  label.append(input);
  return { el: label, input };
}

/**
 * A section heading with its count; fold: the key it folds by (a button that shows and hides the list).
 * Returns { head, list } (list is a ul.sw-rows).
 */
export function swSection(title, count, { fold = '', folded = false, onFold = null, right = '', attrs = {}, listAttrs = {} } = {}) {
  const head = swEl('h3', { class: 'sw-sh', ...attrs });
  const list = swEl('ul', { class: 'sw-rows', ...listAttrs });
  const c = count != null && count !== '' ? swEl('span', { class: 'sw-c' }, String(count)) : null;
  if (fold) {
    const tog = swEl('button', { type: 'button', class: 'sw-tog', 'aria-expanded': String(!folded), 'data-sw-fold': fold });
    tog.append(swIcon('chev'), document.createTextNode(title));
    if (c) tog.append(document.createTextNode(' '), c);
    tog.addEventListener('click', () => {
      const open = tog.getAttribute('aria-expanded') !== 'true';
      tog.setAttribute('aria-expanded', String(open));
      list.hidden = !open;
      onFold?.(!open);
    });
    head.append(tog);
    list.hidden = Boolean(folded);
  } else {
    head.append(document.createTextNode(title));
    if (c) head.append(document.createTextNode(' '), c);
  }
  if (right) head.append(swEl('span', { class: 'sw-right' }, right));
  return { head, list };
}

/** An empty state: a round icon, a short line and the way out. */
export function swEmpty(icon, title, line, action = null, attrs = {}) {
  const box = swEl('div', { class: 'sw-empty', ...attrs });
  box.append(swIcon(icon, 'span', { class: 'sw-em-i' }), swEl('strong', {}, title));
  if (line) box.append(swEl('p', {}, line));
  if (action) box.append(action);
  return box;
}

/** A chip on a name: '' grey, 'new', 'on' (moss), 'acc' (violet). */
export function swChip(text, kind = '', attrs = {}) {
  return swEl('span', { class: `sw-chip${kind ? ` is-${kind}` : ''}`, ...attrs }, text);
}

/**
 * One row: pic (an element), name, chips, meta (a string or nodes: the one meta line), actions (elements),
 * one: the single 42 px line. whatTag 'button' makes the name the row's keyboard button.
 */
export function swRow({ pic = null, name = '', chips = [], meta = null, actions = [], one = false, attrs = {}, cls = '', whatAttrs = {}, whatTag = 'div', metaAttrs = {} } = {}) {
  const li = swEl('li', { class: `sw-row${one ? ' is-one' : ''}${cls ? ` ${cls}` : ''}`, ...attrs });
  if (pic) li.append(pic);
  else li.append(swEl('span', { 'aria-hidden': 'true' }));
  const what = swEl(whatTag, { ...(whatTag === 'button' ? { type: 'button' } : {}), ...whatAttrs, class: `sw-what${whatAttrs.class ? ` ${whatAttrs.class}` : ''}` });
  const l1 = swEl('span', { class: 'sw-l1' });
  l1.append(swEl('span', { class: 'sw-nm' }, name));
  for (const c of chips) if (c) l1.append(c);
  what.append(l1);
  if (meta != null && meta !== '') {
    const l2 = swEl('span', { class: 'sw-l2', ...metaAttrs });
    for (const part of [meta].flat()) {
      if (part == null || part === '') continue;
      l2.append(typeof part === 'string' ? document.createTextNode(part) : part);
    }
    what.append(l2);
  }
  li.append(what);
  // #942 (R60): a row that keeps its whole line only in a hover tooltip (title) shows it on a tap or a
  // click instead, so a phone can read it: the line wraps in full, and a second tap folds it again.
  if (whatTag !== 'button' && attrs.title && li.querySelector?.('.sw-l2')) revealOnTap(li, what);
  const acts = swEl('div', { class: 'sw-acts' });
  for (const a of actions) if (a) acts.append(a);
  li.append(acts);
  li.swWhat = what;
  li.swActs = acts;
  return li;
}

/** #942: the row's second line in full on a tap of its text (Enter or Space from the keyboard). */
function revealOnTap(li, what) {
  what.setAttribute('data-sw-reveal', '');
  what.setAttribute('role', 'button');
  what.setAttribute('tabindex', '0');
  what.setAttribute('aria-expanded', 'false');
  const flip = () => {
    const full = !li.classList.contains('is-full');
    li.classList.toggle('is-full', full);
    what.setAttribute('aria-expanded', String(full));
  };
  what.addEventListener?.('click', (e) => {
    // A link or button inside the line keeps its own click.
    const inner = e.target?.closest?.('a, button');
    if (inner && inner !== what) return;
    flip();
  });
  what.addEventListener?.('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    flip();
  });
}

const phone = () => {
  try {
    return Boolean(globalThis.document?.documentElement?.classList?.contains?.('touch-phone'));
  } catch {
    return false;
  }
};

/** I602: a narrow side window's rows are the phone's (Classic's stays 600 wide). */
const narrow = (side) => phone() || (side && globalThis.document?.documentElement?.dataset?.ui !== 'classic');

/** The keys of a text field stay in it. */
const isField = (el) => Boolean(el?.matches?.('input, textarea, select'));

/**
 * The window shell. tabs: [{ id, label, attrs }] (none: a window without a strip).
 * Each tab gets a panel { el, tools, chips, body }; status lines are kept per tab (say), with a hint each
 * (hint) shown when there is no status. onTab(id) runs when a tab is shown; onClose when it closes.
 * side (I602): beside the world at the left, not modal; shell() is the game's panel shell, which keeps one
 * side window open at a time and shifts the pack over. Never on a phone.
 */
export function createSocialWindow({ title, icon = '', tabs = [], shadeAttrs = {}, winAttrs = {}, closeAttrs = {}, titleId = '', panelAttrs = {}, tabAttr = 'data-sw-tab', onTab = null, onClose = null, side: wantSide = false, shell = null } = {}) {
  const doc = globalThis.document;
  const side = Boolean(wantSide) && !phone();
  ensureStyle(doc);
  const shade = swEl('div', { hidden: true, ...shadeAttrs, class: `${shadeAttrs.class || 'sw-shade'}${side ? ' is-side' : ''}` });
  const win = swEl('section', { class: 'sw-win', role: side ? 'region' : 'dialog', 'aria-modal': side ? false : 'true', 'aria-labelledby': titleId || false, 'aria-label': titleId ? false : title, ...winAttrs });
  const head = swEl('div', { class: 'sw-head' });
  if (icon) head.append(swEl('img', { class: 'sw-icon', src: icon, alt: '' }));
  const h2 = swEl('h2', { id: titleId || false, tabindex: '-1' }, title);
  const meta = swEl('span', { class: 'sw-meta', 'data-sw-meta': '' });
  const x = swEl('button', { type: 'button', class: 'sw-x', 'aria-label': SW_TEXT.close, ...closeAttrs });
  x.innerHTML = SW_ICON.x;
  head.append(h2, meta, x);
  win.append(head);
  let current = tabs[0]?.id || '';
  let open = false;
  const status = {};
  const hints = {};
  const seg = tabs.length > 1 ? swSeg(tabs.map((t) => ({ id: t.id, label: t.label, attrs: t.attrs, on: t.id === current })), { label: title, cls: 'sw-tabs', attr: tabAttr, pick: (id) => show(id) }) : null;
  if (seg) win.append(seg.el);
  const panels = {};
  for (const t of tabs.length ? tabs : [{ id: 'main' }]) {
    const el = swEl('div', { class: 'sw-panel', role: seg ? 'tabpanel' : false, hidden: t.id !== (current || 'main'), ...(panelAttrs[t.id] || {}) });
    const tools = swEl('div', { class: 'sw-tools' });
    const chips = swEl('div', { class: 'sw-fchips', hidden: true });
    const body = swEl('div', { class: 'sw-body' });
    el.append(tools, chips, body);
    win.append(el);
    panels[t.id] = { el, tools, chips, body };
  }
  if (!current) current = 'main';
  const foot = swEl('div', { class: 'sw-foot' });
  const st = swEl('p', { class: 'sw-st', role: 'status', 'aria-live': 'polite', 'data-sw-status': '' });
  const escHint = swEl('span', { class: 'sw-esc' });
  escHint.append(swEl('kbd', { class: 'sw-kcap' }, 'Esc'), document.createTextNode(` ${SW_TEXT.escHint}`));
  foot.append(st, escHint);
  win.append(foot);
  // The ... menu: one for the window, placed by the button that opened it.
  const pop = swEl('div', { class: 'sw-pop', role: 'menu', hidden: true, 'data-sw-menu': '' });
  shade.append(win, pop);
  ((side && doc.getElementById?.('game-root')) || doc.body)?.append?.(shade);
  let popFor = null;
  /** A side window: what had the focus as it opened (the shell gives it back), and the shell once it watches. */
  let opener = null;
  let watched = false;

  function paintStatus() {
    const s = status[current];
    st.textContent = s?.text || hints[current] || '';
    if (s?.text) st.setAttribute('data-tone', s.tone || '');
    else st.removeAttribute?.('data-tone');
  }

  function show(id) {
    if (!panels[id]) return;
    current = id;
    seg?.select(id);
    for (const [k, p] of Object.entries(panels)) p.el.hidden = k !== id;
    closeMenu();
    paintStatus();
    onTab?.(id);
  }

  function closeMenu({ focus = false } = {}) {
    if (!popFor) return;
    const b = popFor;
    popFor = null;
    b.setAttribute('aria-expanded', 'false');
    pop.hidden = true;
    pop.replaceChildren();
    if (focus) b.focus?.({ preventScroll: true });
  }

  function place(b) {
    const r = b.getBoundingClientRect?.();
    if (!r) return;
    const vw = globalThis.innerWidth || 0;
    const vh = globalThis.innerHeight || 0;
    const w = pop.offsetWidth || 240;
    const h = pop.offsetHeight || 200;
    const left = Math.min(vw - w - 8, Math.max(8, r.right - w));
    let top = r.bottom + 6;
    if (top + h > vh - 8) top = Math.max(8, r.top - h - 6);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  /**
   * The ... menu for a button: items [{ label, sub, danger, run, attrs, disabled, sep, phone }] (phone: only
   * on a phone or in a side window, where the row's quiet second button moved here). Destructive items last, in red.
   */
  function openMenu(button, menuTitle, items) {
    if (popFor === button) {
      closeMenu({ focus: true });
      return;
    }
    closeMenu();
    const small = narrow(side);
    const list = (items || []).filter((it) => it && (!it.phone || small));
    // No line at the top or two in a row.
    const shown = list.filter((it, i) => !it.sep || (i > 0 && !list[i - 1].sep && i < list.length - 1));
    if (!shown.length) return;
    pop.append(swEl('div', { class: 'sw-ph' }, menuTitle));
    for (const it of shown) {
      if (it.sep) {
        pop.append(swEl('hr'));
        continue;
      }
      const b = swEl('button', { type: 'button', role: 'menuitem', class: it.danger ? 'is-danger' : false, ...(it.attrs || {}) });
      b.append(document.createTextNode(it.label));
      if (it.sub) b.append(swEl('small', {}, it.sub));
      b.disabled = Boolean(it.disabled);
      b.addEventListener('click', (e) => {
        e?.stopPropagation?.();
        closeMenu({ focus: !it.keepClosed });
        it.run?.();
      });
      pop.append(b);
    }
    pop.hidden = false;
    popFor = button;
    button.setAttribute('aria-expanded', 'true');
    place(button);
    pop.querySelector?.('button')?.focus?.({ preventScroll: true });
  }

  function close() {
    if (!open) return;
    open = false;
    closeMenu();
    shade.hidden = true;
    onClose?.();
  }

  /** Escape: the ... menu first, then the window. */
  function escape() {
    if (popFor) closeMenu({ focus: true });
    else close();
  }

  x.addEventListener('click', () => close());
  shade.addEventListener('pointerdown', (e) => {
    if (e.target === shade) close();
    else if (popFor && !pop.contains?.(e.target) && !e.target?.closest?.('[data-sw-more]')) closeMenu();
  });
  if (side) {
    // The world is beside it: a press there closes an open ... menu.
    doc.addEventListener?.('pointerdown', (e) => { if (popFor && !shade.contains?.(e.target)) closeMenu(); }, true);
  }
  /** I602: which keys go on to the game while focus is in the side window: walking, jumping, the panels' letters. */
  function keyGoesOn(e) {
    if (!side || popFor || e.key === 'Escape' || isField(e.target)) return false;
    const onControl = Boolean(e.target?.closest?.('button, a, [role="button"], [role="tab"]'));
    if (sheetKeyToWorld(e, { focusInSheet: true, focusOnControl: onControl })) return true;
    return !(e.key === ' ' || e.key === 'Enter' || /^[0-9]$/.test(e.key) || String(e.key).toLowerCase() === 'e');
  }
  shade.addEventListener('keydown', (e) => {
    if (keyGoesOn(e)) return;
    e.stopPropagation?.();
    if (e.key === 'Escape') escape();
  });
  pop.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...(pop.querySelectorAll?.('button:not(:disabled)') || [])];
    const i = items.indexOf(doc.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus?.();
    e.preventDefault?.();
  });
  win.addEventListener('scroll', () => closeMenu(), true);

  return {
    shade,
    win,
    head,
    title: h2,
    meta,
    closeButton: x,
    panels,
    seg,
    foot,
    statusEl: st,
    pop,
    get isOpen() { return open; },
    get tab() { return current; },
    open(id) {
      const was = open;
      if (side && !was) {
        const active = doc.activeElement;
        opener = active && active !== doc.body && !shade.contains?.(active) ? active : null;
        watched ||= Boolean(shade.id && shell?.()?.add?.({ id: shade.id, close, escape, opener: () => opener, ownFocus: true }));
      }
      open = true;
      shade.hidden = false;
      if (id && panels[id] && id !== current) show(id);
      else if (!was) {
        paintStatus();
        onTab?.(current);
      }
      // The title takes focus (as a side sheet's does, js/ui/panel-shell.js), so Esc and Tab start in the window.
      if (!was) h2.focus?.({ preventScroll: true });
      return true;
    },
    close,
    show,
    /** The meta line: text, or nodes. */
    setMeta(parts) {
      meta.replaceChildren(...[parts].flat().filter((p) => p != null && p !== '').map((p) => (typeof p === 'string' ? document.createTextNode(p) : p)));
    },
    setCount(id, n) { seg?.count(id, n); },
    say(id, text, tone = '') {
      status[id] = text ? { text, tone } : null;
      if (id === current) paintStatus();
    },
    hint(id, text) {
      hints[id] = text || '';
      if (id === current) paintStatus();
    },
    openMenu,
    closeMenu,
    get menuOpen() { return Boolean(popFor); },
    /** The round ... button for a row; items() is asked each time it opens. */
    moreButton(name, items, { attrs = {} } = {}) {
      const b = swEl('button', { type: 'button', class: 'sw-more', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': SW_TEXT.more(name), 'data-sw-more': '', ...attrs });
      b.innerHTML = SW_ICON.more;
      b.addEventListener('click', (e) => {
        e?.stopPropagation?.();
        openMenu(b, name, typeof items === 'function' ? items() : items);
      });
      return b;
    },
  };
}

const PEOPLE = new WeakMap();
export const PEOPLE_TEXT = Object.freeze({
  title: 'People',
  buddies: 'Buddies',
  groups: 'Groups',
  icon: 'assets/ui/menu/buddies.svg',
});

/**
 * The People window (Buddies and Groups as tabs, as Glitch's contact list held both, ContactList.as):
 * one per page, shared by buddies-feature and groups-feature. Each feature fills its own tab's panel
 * and hears when it is shown (onShow) or the window closes (onHide). setData names the QA data:
 * peopleTab (buddies|groups|closed). shell() is the game's panel shell (engine.panelShell): I602, People is
 * one of its side windows.
 */
export function peopleWindow({ setData = null, shell = null } = {}) {
  const doc = globalThis.document;
  let p = PEOPLE.get(doc);
  if (p) {
    if (setData && !p.setData) p.setData = setData;
    if (shell && !p.shell) p.shell = shell;
    return p;
  }
  const shows = [];
  const hides = [];
  const w = createSocialWindow({
    title: PEOPLE_TEXT.title,
    side: true,
    shell: () => p.shell?.() || null,
    icon: PEOPLE_TEXT.icon,
    titleId: 'people-title',
    tabs: [{ id: 'buddies', label: PEOPLE_TEXT.buddies }, { id: 'groups', label: PEOPLE_TEXT.groups }],
    tabAttr: 'data-people-tab',
    shadeAttrs: { id: 'people-shade', class: 'sw-shade people-shade', 'data-people-shade': '', 'data-buddies-shade': '', 'data-groups-shade': '' },
    winAttrs: { class: 'sw-win people-win', 'data-people-window': '' },
    closeAttrs: { class: 'sw-x people-close', 'data-people-close': '' },
    panelAttrs: { buddies: { class: 'sw-panel buddies-panel', 'data-buddies-panel': '' }, groups: { class: 'sw-panel grp-panel', 'data-groups-panel': '' } },
    onTab: (id) => {
      p.setData?.('peopleTab', id);
      for (const fn of shows) fn(id);
    },
    onClose: () => {
      p.setData?.('peopleTab', 'closed');
      for (const fn of hides) fn();
    },
  });
  p = Object.assign(w, {
    setData,
    shell,
    /** fn(tab) runs whenever a tab is shown (the window opening on it too). */
    onShow(fn) { shows.push(fn); },
    onHide(fn) { hides.push(fn); },
  });
  PEOPLE.set(doc, p);
  return p;
}
