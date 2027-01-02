/**
 * Ticket 51 (G404): the windows of a house's storage, DOM only (the rules are
 * js/home-storage.js, the game side features/home-storage-feature.js).
 *
 * - The cabinet's grid (glitch-client CabinetDialog.as): cols x rows slots
 *   (50 x 52, 4 px apart) on shelves, rows_display rows shown and the rest
 *   scrolled, the cabinet's own art beside it, Done under it. A pack stack
 *   dragged over a slot that takes it lights it with "Move Here"
 *   (findDropTarget 571-599: an empty slot, or the same class under its
 *   stackmax); a stack dragged out onto the pack comes out; a stack dragged to
 *   another slot moves. A slot's click opens its Take out row (the verb menu's
 *   count, for touch and keys); a right-click, Shift+F10 or the Menu key on a
 *   full slot opens the same row (RIGHTCLICK, right-click audit later batch item
 *   7: the same as the click, as the pack's stacks do; it never closes it). The window leaves the pack bar uncovered, as
 *   the original's blocker covered only the location.
 * - The Storage Display Box's pricer (set_selling_price: "Price per <name>",
 *   "Quantity: N", Set price), its store (StoreBuyUI.as: the item, "N for
 *   sale", "Price N", "You have N of these.", the count and "Buy: N for X"),
 *   and the count and item choosers its remove and deposit ask with.
 * - A list to read (openListDialog; the Harvest Table's Look, G982): one row a thing, its icon,
 *   name and a note, scrolled past what the window holds as the cabinet scrolls rows past
 *   rows_display, a last line under the rows, and Done.
 *
 * Modern is the default skin; Classic (:root[data-ui="classic"]) wears the
 * original's dark blocker colour (CabinetDialog blocker 0x213036).
 */

import { clearPackAim, showPackAim } from './pack-aim.js?v=88cd6659';
import { bindCountField, countKeyValue, countStart, countStepMarkup, isJustOneKey, justOneButton, keepCountCaret, openCountField } from './count-chooser.js?v=aa3089ab';
import { LOCK_ICON } from './verb-menu.js?v=97431108';
import { bindContextTrigger } from './context-menu.js?v=9d937dd7';
import { beginDrag, registerDropTarget, touchLift } from '../drop-targets.js?v=ccad6d32';
import { openCaseSpare } from '../trophy-case-open.js?v=5fdec0e3';
import { slipField, slipStrip } from '../box-slip.js?v=ca440dc1';

const CSS = `
.hst-win { position: fixed; z-index: calc(var(--z-panel) - 1); left: 50%; top: calc(max(64px, 9vh) + var(--safe-t, 0px)); transform: translateX(-50%);
  max-width: calc(100vw - 24px); display: flex;
  /* #325: down to the pack bar's live top (--pack-live-height, game.js), so a short phone keeps its rows and Done. */
  max-height: calc(100vh - max(64px, 9vh) - var(--safe-t, 0px) - var(--pack-live-height, 112px) - 8px);
  max-height: calc(100dvh - max(64px, 9vh) - var(--safe-t, 0px) - var(--pack-live-height, 112px) - 8px); flex-direction: column; overflow: hidden;
  background: var(--surface-card); color: var(--text); border-radius: var(--radius-2xl); box-shadow: var(--shadow-3);
  border: 1px solid color-mix(in srgb, var(--c-umber-41) 18%, transparent); font-family: var(--font-ui); }
.hst-win[hidden] { display: none; }
.hst-win header { display: flex; align-items: center; gap: var(--sp-4); padding: 9px var(--sp-6) 7px;
  background: linear-gradient(180deg, var(--surface-parchment), var(--c-cream-91)); border-bottom: 1px solid color-mix(in srgb, var(--c-umber-41) 15%, transparent); }
.hst-win header h2 { flex: 1; margin: 0; font-size: var(--fs-lg); font-weight: 800; }
.hst-win header small { color: var(--text-muted); font-weight: 700; }
.hst-win .hst-x { border: 0; background: transparent; color: inherit; font-size: var(--fs-2xl); line-height: 1; cursor: pointer; padding: 0 var(--sp-2); }
.hst-body { display: flex; gap: var(--sp-6); align-items: center; padding: var(--sp-6) var(--sp-7); overflow: auto; }
/* #325: on a narrow window the picture shrinks first, then (480 px and under) the shelves take fewer slots a row: never a sideways scroll. */
.hst-art { flex: 0 1 96px; min-width: 56px; display: grid; place-items: center; }
.hst-art img { max-width: 100%; max-height: 150px; image-rendering: auto; }
.hst-grid-wrap { flex: 0 1 auto; min-width: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; padding-right: 4px; }
.hst-grid { display: grid; grid-template-columns: repeat(var(--cols), 50px); column-gap: 4px; row-gap: 18px; padding: 8px 18px 12px; }
@media (max-width: 480px) {
  .hst-win header { flex-wrap: wrap; row-gap: 0; }
  .hst-win header h2 { min-width: 0; }
  .hst-win header .hst-x { order: 1; }
  .hst-win header small { order: 2; flex-basis: 100%; }
  /* The cabinet takes the phone's width, as the dialogs do (its picture and shelves centred in it). */
  .hst-win:not(.hst-dialog) { width: calc(100vw - 24px); }
  .hst-body { gap: var(--sp-4); padding: var(--sp-4) var(--sp-5); justify-content: center; }
  /* The cabinet's own width of shelves (and room for a scroll bar); narrower than that, they wrap to fewer slots a row. */
  .hst-grid-wrap { width: calc(var(--cols) * 54px + 24px); }
  .hst-grid { grid-template-columns: repeat(auto-fill, 50px); padding: 8px 6px 12px; }
  .hst-foot { padding: var(--sp-3) var(--sp-5) var(--sp-4); }
}
/* A short window: the body scrolls as one (picture and shelves) from its top, so no row is out of reach. */
@media (max-height: 520px) {
  .hst-body { align-items: flex-start; }
  .hst-art { flex-basis: 64px; }
  .hst-art img { max-height: 96px; }
  .hst-grid-wrap { max-height: none !important; overflow: visible; }
}
/* The group cabinet (fitBody): the window is as wide as its picture and shelves; the title stays on one line and
   the words under it wrap to that width (contain: they never widen it). It filled 720-830 px with the shelves on its left. */
.hst-fit header { flex-wrap: wrap; row-gap: 2px; }
.hst-fit header h2 { white-space: nowrap; }
.hst-fit header .hst-x { order: 1; }
.hst-fit header small { order: 2; flex-basis: 100%; contain: inline-size; }
.hst-shelf { grid-column: 1 / -1; height: 0; }
.hst-slot { position: relative; width: 50px; height: 52px; box-sizing: border-box; border-radius: var(--radius-md); display: grid; place-items: center;
  background: color-mix(in srgb, var(--surface-sunken) 75%, transparent); border: 2px solid transparent; padding: 0; cursor: default; font: inherit; color: inherit; }
.hst-slot::after { content: ''; position: absolute; left: -4px; right: -4px; bottom: -9px; height: 5px; border-radius: var(--radius-xs);
  background: linear-gradient(180deg, color-mix(in srgb, var(--c-brown-43) 65%, var(--c-cream-91)), var(--c-brown-43)); box-shadow: var(--shadow-1); }
/* #1726: a stack lifted off the shelf leaves the board behind; dragged with it, it read as a bag's full fill line. */
.hst-slot.is-lifting::after, .hst-slot.pack-touch-ghost::after { content: none; }
.hst-slot.is-full { cursor: grab; background: var(--surface-bright); }
.hst-slot img { width: 40px; height: 40px; object-fit: contain; pointer-events: none; }
.hst-slot b { position: absolute; right: 3px; bottom: 1px; font-size: var(--fs-xs); font-weight: 800; color: var(--text-inverse); text-shadow: 0 0 3px var(--c-sand-30), 0 0 2px var(--c-sand-30); pointer-events: none; }
.hst-slot .hst-wear { position: absolute; left: 6px; right: 6px; bottom: 3px; height: 3px; border-radius: var(--radius-xs); background: color-mix(in srgb, var(--c-sand-30) 20%, transparent); pointer-events: none; }
.hst-slot .hst-wear i { display: block; height: 100%; border-radius: var(--radius-xs); background: var(--c-lime-80); }
.hst-slot.is-over { border-color: var(--c-green-83); background: color-mix(in srgb, var(--c-green-83) 22%, var(--surface-bright)); }
.hst-slot.is-no { border-color: var(--text-danger); }
.hst-slot.is-picked { border-color: var(--c-orange-69); }
/* I345: the stack the Finder was asked for. */
.hst-slot.is-lit { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent); }
.hst-slot:focus-visible { outline: 3px solid var(--c-orange-69); outline-offset: 1px; }
.hst-tip { position: fixed; z-index: var(--z-notice); pointer-events: none; padding: 3px var(--sp-4); border-radius: var(--radius-md); font: 700 var(--fs-sm) var(--font-ui);
  background: var(--c-sand-30); color: var(--text-inverse); transform: translate(-50%, -140%); white-space: nowrap; }
.hst-tip[hidden] { display: none; }
.hst-foot { display: flex; flex-wrap: wrap; gap: var(--sp-4); align-items: center; justify-content: space-between; padding: var(--sp-4) var(--sp-7) var(--sp-6);
  border-top: 1px solid color-mix(in srgb, var(--c-umber-41) 12%, transparent); }
.hst-tidy { display: flex; flex-wrap: wrap; gap: var(--sp-3); }
.hst-tidy .hst-btn[hidden] { display: none; }
/* I1324: Use for making, a cabinet's own switch: a line of its own above the buttons. */
.hst-making { flex: 1 1 100%; display: flex; align-items: flex-start; gap: var(--sp-3); min-height: 28px; cursor: pointer; }
.hst-making input { flex: none; width: 20px; height: 20px; margin: 1px 0 0; accent-color: var(--accent); cursor: pointer; }
.hst-making input:focus-visible { outline: 3px solid var(--c-orange-69); outline-offset: 2px; }
.hst-making b { display: block; font-weight: 800; }
.hst-making small { display: block; color: var(--text-muted); font-size: var(--fs-sm); font-weight: 700; line-height: var(--lh-snug); }
.hst-foot .hst-note { flex: 1 1 12rem; margin: 0; min-height: 1.2em; color: var(--text-muted); font-size: var(--fs-sm); font-weight: 700; }
.hst-foot .hst-note.is-bad { color: var(--text-danger); }
.hst-pick { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-4); padding: var(--sp-4) var(--sp-7); background: var(--surface-parchment); }
.hst-pick[hidden] { display: none; }
.hst-pick img { width: 32px; height: 32px; object-fit: contain; }
.hst-pick .hst-pick-name { font-weight: 800; }
.hst-btn { font: inherit; font-weight: 800; border: 1px solid color-mix(in srgb, var(--c-umber-41) 25%, transparent); border-radius: var(--radius-pill);
  padding: var(--sp-3) var(--sp-8); background: var(--surface-raised); color: var(--text); cursor: pointer; }
.hst-btn:disabled { opacity: .55; cursor: default; }
.hst-btn.btn-glitch-primary { background: var(--surface-moss); color: var(--text-moss); border-color: color-mix(in srgb, var(--text-moss) 30%, transparent); }
.hst-btn.btn-glitch-primary:not(:disabled):hover { filter: brightness(1.05); }
.hst-dialog { width: min(24rem, calc(100vw - 24px)); }
.hst-dialog .hst-body { display: block; padding: var(--sp-6) var(--sp-7); }
.hst-dialog .hst-sub { margin: 0 0 var(--sp-4); color: var(--text-muted); font-weight: 700; }
.hst-dialog .hst-price-row { display: flex; align-items: center; gap: var(--sp-3); margin: var(--sp-3) 0; font-weight: 800; }
.hst-dialog .hst-keep-label { min-width: 5.5rem; }
.hst-dialog .hst-price-row input { width: 9rem; font: inherit; font-weight: 800; padding: 6px 8px; border-radius: var(--radius-md); border: 2px solid var(--c-sand-86); background: var(--surface-bright); color: var(--text); }
/* I845: the seller's slip: its box under the price, and the strip a buyer reads. */
.hst-dialog .hst-slip-in { display: block; margin: var(--sp-4) 0 0; font-weight: 800; }
.hst-dialog .hst-slip-in[hidden] { display: none; }
.hst-dialog .hst-slip-in textarea { display: block; width: 100%; height: 4em; box-sizing: border-box; margin-top: var(--sp-2); padding: 6px 8px; border-radius: var(--radius-md); border: 2px solid var(--c-sand-86); background: var(--surface-bright); color: var(--text); font: inherit; font-weight: 600; line-height: var(--lh-snug); resize: none; }
.hst-dialog .hst-slip-in small { display: block; margin-top: var(--sp-2); color: var(--text-muted); font-size: var(--fs-sm); font-weight: 700; line-height: var(--lh-snug); }
.hst-slip { margin: 0 0 var(--sp-4); padding: var(--sp-3) var(--sp-4); border-left: 3px solid var(--border-strong); border-radius: var(--radius-xs); background: var(--surface-parchment); color: var(--text-muted); font-size: var(--fs-sm); line-height: var(--lh-snug); overflow-wrap: anywhere; }
.hst-slip p { margin: 0; }
.hst-slip b { font-weight: 800; }
.hst-slip q { font-style: italic; quotes: '“' '”'; }
.hst-slip-report { display: block; margin: var(--sp-2) 0 0 auto; padding: 4px 2px; border: 0; background: none; color: inherit; font: inherit; font-size: var(--fs-xs); font-weight: 700; text-decoration: underline; cursor: pointer; }
.hst-slip-report:focus-visible { outline: 2px solid var(--focus, var(--accent)); outline-offset: 1px; }
.hst-dialog .hst-actions { display: flex; justify-content: flex-end; gap: var(--sp-4); margin-top: var(--sp-6); flex-wrap: wrap; }
.hst-store-item { display: flex; gap: var(--sp-5); align-items: center; }
.hst-store-item img { width: 56px; height: 56px; object-fit: contain; flex: none; }
.hst-store-item h3 { margin: 0; font-size: var(--fs-lg); }
.hst-store-item .hst-count { display: block; color: var(--text-muted); font-weight: 700; font-size: var(--fs-sm); }
.hst-store .hst-price { margin: var(--sp-4) 0 var(--sp-2); font-weight: 800; }
.hst-store .hst-have { margin: 0 0 var(--sp-4); color: var(--text-muted); }
/* COUNTUI: the How many in a storage window (Deposit, Remove, Buy, Take out) is the shared chooser (style.css .count-pop). */
.hst-count { margin: var(--sp-4) 0 0; }
.hst-pick .hst-count { flex: 1 1 16rem; min-width: 0; margin: 0; }
.hst-pick .hst-count .count-pop-actions { margin-top: var(--sp-3); }
.hst-pick .hst-count .count-pop-actions:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
/* #922: a box of tools lists each one with its own wear, oldest first; the ones this purchase takes are marked. */
.hst-store .hst-copies { list-style: none; margin: 0 0 var(--sp-3); padding: 0; display: grid; gap: var(--sp-1); max-height: 9.5rem; overflow: auto; font-size: var(--fs-sm); font-weight: 700; }
.hst-store .hst-copies li { display: flex; gap: var(--sp-3); align-items: center; padding: 3px 8px; border-radius: var(--radius-md); background: var(--surface-parchment); color: var(--text-muted); }
.hst-store .hst-copies li.is-in { color: inherit; box-shadow: inset 3px 0 0 var(--accent); }
.hst-store .hst-copies .hst-copy-n { flex: none; min-width: 1.6em; color: var(--text-muted); }
.hst-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); max-height: 50vh; overflow: auto; }
.hst-search-wrap { position: relative; margin-bottom: var(--sp-3); }
.hst-search { box-sizing: border-box; width: 100%; font: inherit; font-weight: 700; padding: 7px 32px 7px 11px; border-radius: var(--radius-md); border: 1.5px solid color-mix(in srgb, var(--c-umber-41) 25%, transparent); background: var(--surface-bright); color: var(--text); }
.hst-search:focus-visible { outline: 2px solid var(--focus, var(--accent)); outline-offset: 1px; }
.hst-search-clear { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); border: 0; background: transparent; color: var(--text-muted); font-size: var(--fs-lg); line-height: 1; padding: 2px 6px; cursor: pointer; }
.hst-search-clear[hidden] { display: none; }
.hst-list-empty { margin: 0; padding: var(--sp-4) var(--sp-3); text-align: center; color: var(--text-muted); font-weight: 700; }
.hst-list button { box-sizing: border-box; width: 100%; min-width: 0; display: flex; align-items: center; gap: var(--sp-4); padding: 6px 10px; text-align: left; font: inherit; font-weight: 700;
  border: 0; border-radius: var(--radius-md); background: var(--surface-parchment); color: inherit; cursor: pointer; }
.hst-list button:hover, .hst-list button:focus-visible { background: var(--surface-hover); }
.hst-list img { width: 28px; height: 28px; object-fit: contain; flex: none; }
/* #511: the name gives way (an ellipsis), the count never clips at the right edge. */
.hst-list .hst-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hst-list .hst-n { margin-left: auto; flex: none; color: var(--text-muted); }
.hst-listwin header { flex-wrap: wrap; row-gap: 0; }
.hst-listwin header .hst-x { order: 1; }
.hst-listwin header small { order: 2; flex-basis: 100%; }
.hst-listwin .hst-body { display: flex; flex-direction: column; align-items: stretch; min-height: 0; padding: var(--sp-4) var(--sp-5); }
.hst-read { max-height: min(60vh, 26rem); flex: 0 1 auto; min-height: 0; overscroll-behavior: contain; padding-right: 2px; }
.hst-read li { display: flex; align-items: center; gap: var(--sp-4); padding: 5px 10px; border-radius: var(--radius-md); background: var(--surface-parchment); font-weight: 700; min-width: 0; }
.hst-read .hst-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hst-read .hst-who { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-muted); font-size: var(--fs-sm); }
/* I1653: Put away, the list of what goes in its box. */
.hst-putaway { width: min(27rem, calc(100vw - 24px)); }
.hst-putaway header .hst-x { margin-left: auto; }
.hst-away { list-style: none; margin: 0; padding: 0 var(--sp-2); min-height: 0; max-height: 27rem; overflow: auto; overscroll-behavior: contain; }
.hst-away li { display: flex; align-items: center; gap: var(--sp-3); min-height: 48px; border-bottom: 1px solid color-mix(in srgb, currentColor 16%, transparent); }
.hst-away li:last-child { border-bottom: 0; }
.hst-away-pick { flex: 1 1 auto; min-width: 0; align-self: stretch; display: flex; align-items: center; gap: var(--sp-4); cursor: pointer; }
.hst-away input[type="checkbox"] { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--accent); cursor: pointer; }
.hst-away-lock { flex: none; display: grid; place-items: center; width: 20px; margin-right: var(--sp-1); color: var(--text-muted); }
.hst-away-lock svg { width: 16px; height: 16px; }
.hst-away img { flex: none; width: 32px; height: 32px; object-fit: contain; }
.hst-away .hst-name { flex: 1 1 auto; min-width: 0; display: grid; line-height: var(--lh-snug); overflow-wrap: anywhere; }
.hst-away .hst-who { color: var(--text-muted); font-size: var(--fs-sm); font-weight: 600; }
.hst-away li.is-off img { opacity: .5; }
.hst-away li.is-off b { color: var(--text-muted); }
.hst-away input[type="text"] { flex: none; box-sizing: border-box; width: 3.6rem; min-height: 32px; padding: 2px 6px; text-align: center; font: inherit; font-weight: 800; border-radius: var(--radius-md); border: 1px solid var(--c-sand-86); background: var(--surface-bright); color: var(--text); }
.hst-away li.is-off input[type="text"] { color: var(--text-muted); background: var(--surface-sunken); }
.hst-away :is(.hst-away-of, .hst-away-n) { flex: none; min-width: 3.4rem; color: var(--text-muted); font-weight: 700; }
.hst-away-n { text-align: center; margin-right: 3.4rem; }
.hst-away-cancel { border-color: transparent; background: transparent; color: inherit; }
@media (pointer: coarse) {
  .hst-away li { min-height: 58px; }
  .hst-away input[type="checkbox"], .hst-away-lock { width: 26px; }
  .hst-away input[type="checkbox"] { height: 26px; }
  .hst-away input[type="text"] { min-height: 44px; font-size: var(--fs-lg); }
  .hst-putaway .hst-btn { min-height: 44px; }
}
/* A row's own button (I1381): the list's plain row buttons (.hst-list button) do not reach it. */
.hst-read li.hst-acts { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; column-gap: var(--sp-4); row-gap: 0; }
.hst-read li.hst-acts > img { grid-area: 1 / 1 / span 2; }
.hst-read li.hst-acts > .hst-name { grid-area: 1 / 2; }
.hst-read li.hst-acts > .hst-who { grid-area: 2 / 2; }
.hst-read li.hst-acts > .hst-btn { grid-area: 1 / 3 / span 2; }
.hst-list.hst-read li .hst-btn { flex: 0 0 auto; width: auto; min-width: 4.5rem; min-height: 32px; margin: 0; padding: 4px 12px; justify-content: center; text-align: center; border: 1px solid color-mix(in srgb, var(--text-moss) 30%, transparent); border-radius: var(--radius-pill); background: var(--surface-moss); color: var(--text-moss); }
.hst-list.hst-read li .hst-btn:not(:disabled):hover { filter: brightness(1.05); }
@media (pointer: coarse) { .hst-list.hst-read li .hst-btn { min-height: 44px; } }
.hst-read li.hst-last { justify-content: center; background: transparent; color: var(--text-muted); font-size: var(--fs-sm); }
.hst-listwin .hst-foot { justify-content: flex-end; }
/* A short window (a phone held sideways): the count beside the title, a slimmer foot, more rows in view. */
@media (max-height: 520px) {
  .hst-listwin header { flex-wrap: nowrap; padding-top: var(--sp-3); padding-bottom: var(--sp-3); }
  .hst-listwin { width: min(32rem, calc(100vw - 24px)); }
  .hst-listwin header h2 { flex: 0 0 auto; white-space: nowrap; }
  .hst-listwin header small { order: 0; flex: 1 1 auto; flex-basis: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; }
  .hst-listwin .hst-foot { padding-top: var(--sp-2); padding-bottom: var(--sp-3); }
}
.hst-case { flex-direction: column; align-items: stretch; }
.hst-case h3 { margin: 0 0 var(--sp-2); font-size: var(--fs-sm); font-weight: 800; color: var(--text-muted); text-transform: uppercase; letter-spacing: .04em; }
.hst-case .hst-art img { max-height: 64px; }
.hst-case-show { display: grid; grid-template-columns: repeat(var(--cols), 70px); gap: 4px; padding: 6px 18px 14px; justify-content: center; }
.hst-case-show .hst-slot { width: 70px; height: 72px; }
.hst-case-show .hst-slot img { width: 56px; height: 56px; }
.hst-case-private { display: grid; grid-template-columns: repeat(7, 50px); column-gap: 4px; row-gap: 18px; padding: 6px 18px 12px; max-height: calc(3 * 52px + 2 * 18px + 18px); overflow-y: auto; justify-content: center; }
.hst-case-private .hst-slot { cursor: pointer; }
.hst-case-empty { margin: 0; padding: var(--sp-3) var(--sp-5); color: var(--text-muted); font-weight: 700; }
@media (max-width: 480px) {
  .hst-case-show { grid-template-columns: repeat(auto-fill, 56px); }
  .hst-case-show .hst-slot { width: 56px; height: 60px; }
  .hst-case-show .hst-slot img { width: 44px; height: 44px; }
  .hst-case-private { grid-template-columns: repeat(auto-fill, 50px); }
}
/* I1134: the open case (js/trophy-case-open.js). --u is one of its own pixels, less than a real one in a narrow window. */
.hst-case-stage { container-type: inline-size; width: calc(var(--case-w) * 1px); max-width: 100%; margin: 0 auto; }
.hst-case-stage > div { --u: calc(100cqw / var(--case-w)); --sh: calc(52 * var(--u)); position: relative; padding-top: calc(72 * var(--u)); }
.hst-case-stage .hst-case-front { display: block; width: 100%; height: calc(var(--case-h) * var(--u)); margin-top: calc(-1 * var(--stand) * var(--u)); pointer-events: none; }
.hst-case-stage .hst-case-show { position: absolute; top: 0; left: 0; right: 0; grid-template-columns: repeat(var(--cols), calc(70 * var(--u))); gap: calc(4 * var(--u)); padding: 0; }
:root .hst-case-stage .hst-case-show .hst-slot { width: auto; height: calc(72 * var(--u)); }
:root .hst-case-stage .hst-slot.hst-slot { grid-template: 100% / 100%; place-items: end center; border: 2px dashed color-mix(in srgb, var(--text-muted) 55%, transparent); background: none; box-shadow: none; }
:root[data-ui="classic"] .hst-case-stage .hst-slot.hst-slot { border-color: color-mix(in srgb, var(--c-grey-87) 55%, transparent); }
:root .hst-case-stage .hst-slot.hst-slot.is-full { border-color: transparent; background: none; }
:root .hst-case-stage .hst-slot.hst-slot::after { content: none; }
:root .hst-case-stage .hst-slot.hst-slot img { width: 100%; height: 100%; object-position: bottom; }
:root .hst-case-stage .hst-slot.is-full:hover img { filter: brightness(1.12); }
:root .hst-case-stage .hst-slot.hst-slot.is-over { border: 2px solid var(--c-green-83); background: color-mix(in srgb, var(--c-green-83) 30%, transparent); }
.hst-case-inside { position: absolute; box-sizing: border-box; display: flex; flex-direction: column; left: calc(var(--in-x) * var(--u)); width: calc(var(--in-w) * var(--u)); top: calc((72 - var(--stand) + var(--in-y)) * var(--u)); height: calc(var(--in-h) * var(--u)); }
.hst-case-inside.is-over { outline: 2px solid var(--c-green-83); }
:root .hst-win .hst-case-inside h3 { flex: none; margin: 0; padding: 2px calc(12 * var(--u)) 0; color: var(--ink); font-size: var(--fs-xs); line-height: 14px; }
:root .hst-win .hst-case-inside .hst-case-empty { margin: auto; padding: 0 var(--sp-6); color: var(--ink); text-align: center; }
.hst-case-inside.is-light { --ink: var(--c-cream-97); }
.hst-case-inside.is-dark { --ink: var(--c-sand-28); }
.hst-case-inside .hst-case-private { flex: 1; min-height: 0; max-height: none; box-sizing: border-box; grid-template-columns: repeat(auto-fill, max(44px, calc(50 * var(--u)))); align-content: start; column-gap: calc(4 * var(--u)); row-gap: 0; padding: 0 calc(8 * var(--u)); scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--ink) 60%, transparent) transparent; }
/* A shelf under every row, scrolling with them (first in the page, so the trophies are drawn over it): a row is the slot and the shelf's front. */
:root .hst-case-inside .hst-slot { width: auto; height: var(--sh); margin-bottom: calc(16 * var(--u)); }
.hst-case-inside .hst-case-shelf { grid-column: 1 / -1; height: 0; position: relative; pointer-events: none; }
.hst-case-inside .hst-case-shelf img { position: absolute; left: calc(-8 * var(--u)); width: calc(100% + 16 * var(--u)); height: calc(var(--shelf-h) * var(--u)); top: calc(46 * var(--u)); }
@container (max-width: 400px) {
  /* A phone: the last shelf ends with the case, so two rows need no scrolling. */
  .hst-case-inside .hst-case-shelf.is-last img { height: calc(22 * var(--u)); object-fit: cover; object-position: top; }
}
:root .hst-case-inside .hst-slot:focus-visible { outline-offset: -2px; }
:root .hst-case-stage .hst-slot.hst-slot.is-spare { border-color: color-mix(in srgb, var(--ink) 45%, transparent); }
:root[data-ui="classic"] .hst-win { background: var(--c-navy-30); color: var(--c-grey-94); border-color: var(--c-navy-20); border-radius: 20px; }
:root[data-ui="classic"] .hst-win header { background: var(--c-navy-34b); border-bottom-color: var(--c-navy-20); }
:root[data-ui="classic"] .hst-win header small, :root[data-ui="classic"] .hst-foot .hst-note, :root[data-ui="classic"] .hst-dialog .hst-sub,
:root[data-ui="classic"] .hst-store .hst-have, :root[data-ui="classic"] .hst-store-item .hst-count, :root[data-ui="classic"] .hst-list .hst-n { color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-slot { background: var(--c-navy-34b); }
:root[data-ui="classic"] .hst-slot.is-full { background: color-mix(in srgb, var(--c-navy-34b) 80%, var(--c-grey-94)); }
:root[data-ui="classic"] .hst-pick, :root[data-ui="classic"] .hst-list button { background: var(--c-navy-34b); color: var(--c-grey-94); }
:root[data-ui="classic"] .hst-case h3, :root[data-ui="classic"] .hst-case-empty { color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-read li { background: var(--c-navy-34b); color: var(--c-grey-94); }
:root[data-ui="classic"] .hst-store .hst-copies li { background: var(--c-navy-34b); color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-dialog .hst-slip-in small { color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-dialog .hst-slip-in textarea { background: var(--c-grey-94); color: var(--c-navy-30); border-color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-slip { background: var(--c-navy-34b); color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-store .hst-copies li.is-in { color: var(--c-grey-94); }
:root[data-ui="classic"] .hst-read .hst-who, :root[data-ui="classic"] .hst-read li.hst-last { color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-read li.hst-last { background: transparent; }
:root[data-ui="classic"] .hst-btn { background: var(--c-grey-94); color: var(--c-navy-30); border-color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-btn.btn-glitch-primary { background: var(--c-lime-80); color: var(--text-inverse); border-color: var(--c-lime-64); }
:root[data-ui="classic"] .hst-list.hst-read li .hst-btn { background: var(--c-grey-94); color: var(--c-navy-30); border-color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-dialog .hst-price-row input, :root[data-ui="classic"] .hst-search { background: var(--c-grey-94); color: var(--c-navy-30); border-color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-away input[type="text"] { background: var(--c-grey-94); color: var(--c-navy-30); border-color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-away li.is-off input[type="text"] { background: color-mix(in srgb, var(--c-grey-94) 45%, var(--c-navy-30)); }
:root[data-ui="classic"] .hst-away :is(.hst-who, .hst-away-of, .hst-away-n, .hst-away-lock, .is-off b) { color: var(--c-grey-87); }
:root[data-ui="classic"] .hst-search-clear, :root[data-ui="classic"] .hst-list-empty { color: var(--c-grey-87); }
`;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

function ensureCss() {
  if (document.getElementById('hst-css')) return;
  const style = el('style', { id: 'hst-css' });
  style.textContent = CSS;
  document.head.append(style);
}

let open = null; // the one storage window open now: { kind, root, close }

/** The storage window open now ('cabinet' | 'trophycase' | 'price' | 'store' | 'count' | 'pick' | 'list'), or ''. */
export function storageWindowKind() {
  return open?.kind || '';
}

export function closeStorageWindow() {
  open?.close?.();
}

function frame(kind, title, sub, { dialog = true, onClose } = {}) {
  ensureCss();
  closeStorageWindow();
  const root = el('section', { class: `hst-win${dialog ? ' hst-dialog' : ''}`, role: 'dialog', 'aria-label': title, 'data-hst': kind });
  const head = el('header');
  head.append(el('h2', {}, title));
  if (sub) head.append(el('small', {}, sub));
  const x = el('button', { type: 'button', class: 'hst-x', 'aria-label': 'Close', 'data-hst-close': '' }, '×');
  head.append(x);
  root.append(head);
  const host = document.getElementById('game-root') || document.body;
  host.append(root);
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handle.close();
    } else if (e.key !== 'Tab') e.stopPropagation();
  };
  root.addEventListener('keydown', onKey);
  const cleanups = [];
  const handle = {
    kind,
    root,
    closed: false,
    onCleanup: (fn) => cleanups.push(fn),
    close() {
      if (handle.closed) return;
      handle.closed = true;
      for (const fn of cleanups) fn();
      root.remove();
      if (open === handle) open = null;
      onClose?.();
    },
  };
  x.addEventListener('click', () => handle.close());
  open = handle;
  return handle;
}

/** A note line under a window (role status): its words, bad when it refuses. */
function noteLine(parent) {
  const p = el('p', { class: 'hst-note', role: 'status' });
  parent.append(p);
  return (text, bad = false) => {
    p.textContent = text || '';
    p.classList.toggle('is-bad', Boolean(bad && text));
  };
}

/**
 * PURE: how a window (rect `win`) steps clear of a corner card (rect `card`, the minimap) in a view `vh` tall:
 * left first (dx, never past 12 px from the edge), else down under the card (top) while at least `minH`
 * still shows above the pack bar (`packH`); else it stays. Rects are { left, top, right, bottom }.
 */
export function clearOfCard(win, card, { vh = 0, packH = 112, gap = 8, minH = 240 } = {}) {
  const none = { dx: 0, top: null };
  if (!win || !card) return none;
  const hits = win.left < card.right + gap && win.right > card.left - gap && win.top < card.bottom + gap && win.bottom > card.top - gap;
  if (!hits) return none;
  const dx = Math.min(0, card.left - gap - win.right);
  if (win.left + dx >= 12) return { dx: Math.round(dx), top: null };
  const top = Math.round(card.bottom + gap);
  if (vh && vh - top - packH - gap >= minH) return { dx: 0, top };
  return none;
}

/** Keeps a window clear of a corner card (a selector), now, after the card settles and on every resize. */
function keepClearOf(h, selector) {
  const place = () => {
    if (h.closed) return;
    const root = h.root;
    root.style.marginLeft = '';
    root.style.top = '';
    root.style.maxHeight = '';
    const card = document.querySelector(selector);
    if (!card || !card.getClientRects().length) return;
    const pack = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pack-live-height')) || 112;
    const at = clearOfCard(root.getBoundingClientRect(), card.getBoundingClientRect(), { vh: innerHeight, packH: pack });
    if (at.dx) root.style.marginLeft = `${at.dx}px`;
    if (at.top != null) {
      root.style.top = `${at.top}px`;
      root.style.maxHeight = `calc(100dvh - ${at.top}px - var(--pack-live-height, 112px) - 8px)`;
    }
    root.dataset.hstClear = at.dx ? 'left' : at.top != null ? 'down' : '';
  };
  place();
  const later = setTimeout(place, 700);
  addEventListener('resize', place);
  h.onCleanup(() => {
    clearTimeout(later);
    removeEventListener('resize', place);
  });
}

/**
 * CabinetDialog: the grid. `slots` are null or { classTsid, count, points? };
 * callbacks answer what each gesture does (each may return a promise):
 *   accepts(cls) -> null | words why not      a pack stack may go in here
 *   put({ cls, count, copy, slot, stack })     a pack stack dropped on a slot (stack: the drag's own, js/drag-stack.js)
 *   take(slot, n, to)                          a slot's stack (n of it) to the pack (to: I1670, the pack slot or bag it was let go over)
 *   aim(slotStack, x, y)                       I1670: what letting it go at a point over the pack would do (js/ui/pack-aim.js packAimAt)
 *   move(from, to)                             a stack dragged to another slot
 *   item(cls, slot) -> { label, plural, icon, wear(points) } (slot: the stack it is for, when there is one: a script goes by its street)
 *   canLook(slot) -> bool, look(index)       #870: a bag's Take out row also has Look inside (lookLabel)
 * lit: a slot to light and scroll to as it opens (I345, the Finder), until the slots change.
 * tidy: { run('stack' | 'sort' | 'undo'), canUndo(slots), text }: the tidying buttons (your own cabinet only).
 * making: { on, set(next), text }: I1324, the Use for making switch (your own cabinet only).
 * readOnly: only to read (I345, Look inside from afar): no drags, no Take out, `note` under it.
 * fitBody: the window as wide as its picture and shelves (.hst-fit); clearOf: a corner card's selector it steps clear of.
 */
export function openCabinetWindow(opts) {
  const { title, sub = '', art = '', cols, rowsDisplay, item, accepts, put, take, move, onClose } = opts;
  const h = frame('cabinet', title, sub, { dialog: false, onClose });
  if (opts.fitBody) h.root.classList.add('hst-fit');
  const body = el('div', { class: 'hst-body' });
  if (art) {
    const a = el('div', { class: 'hst-art' });
    const img = el('img', { src: art, alt: '' });
    a.append(img);
    // I394: a styled cabinet whose SWF looped (the Spaceship lockers) plays it here too (js/furniture-anim.js).
    opts.onArt?.(img);
    body.append(a);
  }
  const wrap = el('div', { class: 'hst-grid-wrap' });
  const grid = el('div', { class: 'hst-grid', role: 'grid', 'aria-label': title, 'data-hst-grid': '' });
  wrap.style.setProperty('--cols', String(cols));
  wrap.append(grid);
  body.append(wrap);
  h.root.append(body);
  const pick = el('div', { class: 'hst-pick', hidden: true, 'data-hst-pickrow': '' });
  h.root.append(pick);
  const foot = el('div', { class: 'hst-foot' });
  const note = noteLine(foot);
  // Stack up, Sort and (after either) Undo: your own cabinet's (features/home-storage-feature.js cabinetTidy).
  let undo = null;
  if (opts.tidy) {
    const { run, text: t } = opts.tidy;
    const row = el('div', { class: 'hst-tidy', role: 'group', 'aria-label': 'Tidy' });
    const button = (how, label, title) => {
      const b = el('button', { type: 'button', class: 'hst-btn', 'data-hst-tidy': how, title }, label);
      b.addEventListener('click', () => {
        picked = null;
        run(how);
        // Undo goes as it is used: focus stays in the row.
        if (how === 'undo') row.querySelector('[data-hst-tidy="sort"]')?.focus({ preventScroll: true });
      });
      row.append(b);
      return b;
    };
    button('stack', t.stackUp, t.stackUpTip);
    button('sort', t.sort, t.sortTip);
    undo = button('undo', t.undo, t.undoTip);
    undo.hidden = true;
    foot.prepend(row);
  }
  if (opts.making) {
    const { on, set, text: t } = opts.making;
    const row = el('label', { class: 'hst-making' });
    const box = el('input', { type: 'checkbox', role: 'switch', 'data-hst-making': '' });
    box.checked = on === true;
    box.addEventListener('change', () => { box.checked = set(box.checked) === true; });
    const words = el('span');
    words.append(el('b', {}, t.makingLabel), el('small', {}, t.makingHint));
    row.append(box, words);
    foot.prepend(row);
  }
  const done = el('button', { type: 'button', class: 'hst-btn', 'data-hst-done': '' }, 'Done');
  done.addEventListener('click', () => h.close());
  foot.append(done);
  h.root.append(foot);
  const tip = el('div', { class: 'hst-tip', hidden: true }, opts.moveHere || 'Move Here');
  document.body.append(tip);
  h.onCleanup(() => tip.remove());

  let slots = [];
  let picked = null;
  let lit0 = Number.isInteger(opts.lit) ? opts.lit : -1;

  // Rows shown at once: rows_display slots tall (52 + 18 apart), the rest scrolled.
  wrap.style.maxHeight = `${rowsDisplay * 52 + (rowsDisplay - 1) * 18 + 24}px`;

  function draw() {
    grid.replaceChildren();
    slots.forEach((s, i) => {
      const b = el('button', { type: 'button', class: `hst-slot${s ? ' is-full' : ''}${picked === i ? ' is-picked' : ''}${lit0 === i ? ' is-lit' : ''}`, role: 'gridcell', 'data-hst-slot': String(i),
        'aria-label': s ? `${item(s.classTsid, s).label} × ${s.count}` : `Empty slot ${i + 1}`, draggable: s && !opts.readOnly ? 'true' : 'false' });
      // RIGHTCLICK: a full slot's right-click is the game's (its Take out row), never the browser's.
      if (s && !opts.readOnly) {
        b.dataset.ctx = 'storage';
        b.setAttribute('aria-keyshortcuts', 'Shift+F10');
      }
      if (s) {
        const meta = item(s.classTsid, s);
        b.title = meta.label;
        b.append(el('img', { src: meta.icon, alt: '' }));
        if (s.count > 1) b.append(el('b', {}, String(s.count)));
        const wear = meta.wear?.(s.points);
        if (wear != null) {
          const bar = el('span', { class: 'hst-wear' });
          const fill = el('i');
          fill.style.width = `${Math.round(wear * 100)}%`;
          bar.append(fill);
          b.append(bar);
        }
        b.dataset.cls = s.classTsid;
      }
      grid.append(b);
    });
    drawPick();
  }

  function drawPick() {
    pick.replaceChildren();
    const s = picked != null ? slots[picked] : null;
    // QA: the slot whose Take out row shows ('' for none).
    h.root.dataset.hstPicked = s ? String(picked) : '';
    if (!s) {
      pick.hidden = true;
      return;
    }
    pick.hidden = false;
    const meta = item(s.classTsid, s);
    // #832: where it starts is the shared rule's (js/ui/count-chooser.js COUNT_STARTS takeOut: all).
    let n = countStart('takeOut', s.count);
    // #666: a redraw (a step, a key) gives the count field back its focus, caret and selection.
    const render = () => keepCountCaret(pick, () => {
      pick.replaceChildren();
      pick.append(el('img', { src: meta.icon, alt: '' }), el('span', { class: 'hst-pick-name' }, `${meta.label} × ${s.count}`));
      // COUNTUI: the shared How many (js/ui/count-chooser.js): the step row, then Look inside, Just One
      // and Take out, the primary last.
      const pop = el('div', { class: 'count-pop hst-count' });
      const actions = el('div', { class: 'count-pop-actions' });
      // #832: Just One takes one out, in one press.
      const justOne = () => { n = 1; go(); };
      if (s.count > 1) {
        pop.innerHTML = countStepMarkup({ value: n, max: s.count, verb: 'Take out', attrs: { dec: 'data-hst-dec', inc: 'data-hst-inc', num: 'data-hst-num', max: 'data-hst-max' } });
        pop.querySelector('[data-hst-dec]')?.addEventListener('click', () => { n = Math.max(1, n - 1); render(); });
        pop.querySelector('[data-hst-inc]')?.addEventListener('click', () => { n = Math.min(s.count, n + 1); render(); });
        pop.querySelector('[data-hst-max]')?.addEventListener('click', () => { n = s.count; render(); });
        bindCountField(pop.querySelector('[data-hst-num]'), { max: () => s.count, set: (v) => { n = v; render(); }, preview: (v) => { n = v; }, confirm: (v) => { n = v; go(); }, cancel: () => { picked = null; draw(); }, one: justOne });
      }
      // #870 (ours): a bag of your own in the slot can be looked into without taking it out.
      if (opts.canLook?.(s)) {
        const look = el('button', { type: 'button', class: 'hst-btn count-pop-alt', 'data-hst-look': '' }, opts.lookLabel || 'Look inside');
        look.addEventListener('click', () => opts.look?.(picked));
        actions.append(look);
      }
      const one = justOneButton(document, { max: s.count, attr: 'data-hst-one', cls: 'hst-btn' });
      if (one) {
        actions.append(one);
        one.addEventListener('click', justOne);
      }
      const out = el('button', { type: 'button', class: 'hst-btn btn-glitch-primary count-pop-go', 'data-hst-take': '' }, opts.takeLabel || 'Take out');
      out.addEventListener('click', () => go());
      actions.append(out);
      pop.append(actions);
      pick.append(pop);
    });
    const go = async () => {
      const at = picked;
      picked = null;
      await take(at, n);
    };
    render();
  }

  // Drags, through the drop registry (R9, G967: js/drop-targets.js): a pack stack onto a slot, by
  // mouse or by the pack's touch lift (#407); a slot onto another slot or out onto the pack.
  let lit = null;
  const unlight = () => {
    tip.hidden = true;
    lit = null;
    for (const b of grid.querySelectorAll('.is-over, .is-no')) b.classList.remove('is-over', 'is-no');
  };

  /** findDropTarget: an empty slot, or the same class under its stackmax. */
  function slotTakes(i, cls) {
    const s = slots[i];
    if (!s) return true;
    return s.classTsid === cls && s.count < (opts.stackmax?.(cls) ?? Infinity);
  }

  /** A slot under a dragged stack: lit with "Move Here" when it takes it, else the refusal. */
  function showOver(b, ok, why, x, y, fromPack) {
    if (lit && lit !== b) lit.classList.remove('is-over', 'is-no');
    lit = b;
    b.classList.toggle('is-over', ok);
    b.classList.toggle('is-no', !ok && fromPack);
    tip.textContent = ok ? (opts.moveHere || 'Move Here') : why;
    tip.hidden = !tip.textContent;
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }

  function packFits(stack, i) {
    const why = accepts(stack.cls) || '';
    return { ok: !why && slotTakes(i, stack.cls), why };
  }

  async function dropPack(stack, i) {
    const why = accepts(stack.cls);
    if (why) return note(why, true);
    if (!slotTakes(i, stack.cls)) return undefined;
    // #515: the drag's own stack goes too (its slot), so that stack is the one that goes in (CabinetDialog.as 434 moved the dragged itemstack).
    return put({ cls: stack.cls, count: stack.count, copy: stack.copy ?? null, bag: stack.bag || '', slot: i, stack });
  }

  const slotAt = (at) => {
    const b = at?.el?.closest?.('[data-hst-slot]');
    return b && grid.contains(b) ? b : null;
  };
  // A pack stack (never one of this window's own) or one of this cabinet's slots.
  const mine = (d) => (d.stack.from === 'cabinet' && d.stack.grid === grid) || (d.stack.from === 'pack' && d.stack.cls && !h.root.contains(d.stack.slot));
  if (!opts.readOnly) h.onCleanup(registerDropTarget({
    id: 'cabinet',
    order: 15,
    scope: () => grid,
    over(d, at) {
      if (!mine(d)) return null;
      const b = slotAt(at);
      if (!b) {
        unlight();
        return null;
      }
      const i = Number(b.dataset.hstSlot);
      const fromPack = d.stack.from === 'pack';
      const { ok, why } = fromPack ? packFits(d.stack, i) : { ok: typeof opts.move === 'function' && opts.canMove !== false && i !== d.stack.index, why: '' };
      showOver(b, ok, why, at.x, at.y, fromPack);
      return { ok };
    },
    drop(d, at) {
      const b = slotAt(at);
      unlight();
      if (!b) return;
      const i = Number(b.dataset.hstSlot);
      if (d.stack.from === 'pack') dropPack(d.stack, i);
      else if (d.stack.index !== i) move(d.stack.index, i);
    },
    leave: unlight,
    end: unlight,
  }));
  // A slot dragged out onto the pack comes out (CabinetDialog: onto the pack, the stack is taken out).
  if (!opts.readOnly) h.onCleanup(registerDropTarget({
    id: 'cabinet-out',
    order: 16,
    scope: () => document.getElementById('pack-bar'),
    // I1670: onto one slot or bag of the pack it goes there (`aim`: js/ui/pack-aim.js), lit and named as a drag inside the pack is.
    over(d, at) {
      if (d.stack.from !== 'cabinet' || d.stack.grid !== grid) return null;
      const aim = opts.aim?.(slots[d.stack.index], at.x, at.y) || null;
      if (opts.aim) showPackAim(aim, { x: at.x, y: at.y, touch: d.input === 'touch', word: opts.takeLabel || 'Take out' });
      return { ok: !aim?.reason || aim.ok };
    },
    drop(d, at) {
      const s = slots[d.stack.index];
      const aim = opts.aim?.(s, at.x, at.y) || null;
      if (opts.aim) clearPackAim();
      if (aim?.reason && !aim.ok) return note(aim.reason, true);
      return take(d.stack.index, aim?.ok ? aim.n : s?.count || 0, aim?.ok ? aim.to : null);
    },
    leave: () => { if (opts.aim) clearPackAim(); },
    end: () => { if (opts.aim) clearPackAim(); },
  }));
  const cabinetStack = (b) => {
    const i = Number(b?.dataset?.hstSlot);
    const s = Number.isInteger(i) ? slots[i] : null;
    return s ? { from: 'cabinet', grid, index: i, cls: s.classTsid, count: s.count } : null;
  };
  grid.addEventListener('dragstart', (e) => {
    // #1014: a finger's native drag is refused (touchLift below carries the stack): no drag from it.
    if (e.defaultPrevented) return;
    const b = e.target?.closest?.('[data-hst-slot]');
    const stack = cabinetStack(b);
    if (!stack) return;
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('application/x-groddle-cabinet', String(stack.index));
      e.dataTransfer.setData('text/plain', b.dataset.cls || '');
    }
    // The browser takes its picture of the slot as this handler ends, so the board is back a frame later.
    b.classList.add('is-lifting');
    requestAnimationFrame(() => b.classList.remove('is-lifting'));
    beginDrag(stack, { input: 'mouse' });
  });
  // A finger held still on a full slot lifts it, as the pack's do; a finger that moves scrolls the shelves.
  if (!opts.readOnly) h.onCleanup(touchLift(grid, { selector: '[data-hst-slot]', stackOf: cabinetStack }));

  grid.addEventListener('click', (e) => {
    const b = e.target?.closest?.('[data-hst-slot]');
    if (!b || opts.readOnly) return;
    const i = Number(b.dataset.hstSlot);
    picked = slots[i] && picked !== i ? i : null;
    draw();
    if (picked != null) openCountField(pick.querySelector('[data-hst-num]'), pick.querySelector('[data-hst-take]'));
  });
  // RIGHTCLICK: a right-click (Shift+F10, the Menu key) on a full slot opens its Take out row, as a
  // click does, and leaves it open when it already is.
  if (!opts.readOnly) bindContextTrigger(grid, {
    rowOf: (t) => {
      const b = t?.closest?.('[data-hst-slot]');
      return b && slots[Number(b.getAttribute('data-hst-slot'))] ? b : null;
    },
    open: (b) => {
      picked = Number(b.getAttribute('data-hst-slot'));
      draw();
      openCountField(pick.querySelector('[data-hst-num]'), pick.querySelector('[data-hst-take]'));
    },
  });
  grid.addEventListener('keydown', (e) => {
    const b = e.target?.closest?.('[data-hst-slot]');
    if (!b) return;
    const i = Number(b.dataset.hstSlot);
    // #325: a narrow window wraps the shelves, so up and down go by the slots a row shows now.
    const shown = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || cols;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -shown, ArrowDown: shown }[e.key];
    if (step) {
      e.preventDefault();
      e.stopPropagation();
      const next = grid.querySelector(`[data-hst-slot="${Math.max(0, Math.min(slots.length - 1, i + step))}"]`);
      next?.focus();
    }
  });

  h.update = (next, text = '', bad = false) => {
    slots = Array.isArray(next) ? next : [];
    if (picked != null && !slots[picked]) picked = null;
    draw();
    note(text, bad);
    lit0 = -1;
    if (undo) undo.hidden = !opts.tidy.canUndo(slots);
  };
  h.note = note;
  h.update(opts.slots, opts.note || '');
  if (opts.clearOf) keepClearOf(h, opts.clearOf);
  const litSlot = grid.querySelector('.hst-slot.is-lit');
  litSlot?.scrollIntoView?.({ block: 'center' });
  setTimeout(() => (litSlot || grid.querySelector('.hst-slot'))?.focus({ preventScroll: true }), 0);
  return h;
}

/**
 * G683: a 2011 trophy case (glitch-client TrophyCaseDialog.as): the trophies on show, cols display
 * slots of 70 x 72 (display_size), and the Private Trophy Storage under them (7 a row, private_size 50
 * x 52), Done under both. A stored trophy's click (or a drag onto a display slot) puts it on show; a
 * shown one's click (or a drag down to storage) takes it down; a drag between display slots moves it.
 *   display: [cls | null]   stored: [{ classTsid, count }]   item(cls) -> { label, icon }
 *   put(cls, slot|null), take(slot), move(from, to): each answers { ok, msg? }
 * I1134 `open` (js/trophy-case-open.js, the case's look): the case itself, open, is the layout, as Glitch's was: the
 * shown stand on its top, the private on the shelves inside. Without it, `art` and the two rows.
 */
export function openTrophyCaseWindow(opts) {
  const { title, art = '', open: look = null, item, text = {}, put, take, move, onClose } = opts;
  const h = frame('trophycase', title, '', { dialog: false, onClose });
  const body = el('div', { class: 'hst-body hst-case' });
  if (art && !look) {
    const a = el('div', { class: 'hst-art' });
    a.append(el('img', { src: art, alt: '' }));
    body.append(a);
  }
  body.append(el('h3', {}, text.onShow || 'On show'));
  const show = el('div', { class: 'hst-case-show', role: 'grid', 'aria-label': text.onShow || 'On show', 'data-hst-case-show': '' });
  const privateTitle = el('h3', {}, text.privateTitle || 'Private Trophy Storage');
  if (!look) body.append(show, privateTitle);
  const priv = el('div', { class: 'hst-case-private', role: 'grid', 'aria-label': text.privateTitle || 'Private Trophy Storage', 'data-hst-case-private': '' });
  const empty = el('p', { class: 'hst-case-empty', hidden: true }, text.noTrophies || '');
  if (look) {
    const vars = { 'case-w': look.w, 'case-h': look.h, stand: look.stand, 'in-x': look.in.x, 'in-y': look.in.y, 'in-w': look.in.w, 'in-h': look.in.h, 'shelf-h': look.shelfH };
    const stage = el('div', { class: 'hst-case-stage', style: Object.entries(vars).map(([k, v]) => `--${k}: ${v}`).join('; '), 'data-hst-case-open': '' });
    const box = el('div');
    const inside = el('div', { class: `hst-case-inside is-${look.ink}`, 'data-hst-case-inside': '' });
    inside.append(privateTitle, priv, empty);
    box.append(el('img', { class: 'hst-case-front', src: look.art, alt: '', draggable: 'false' }), show, inside);
    stage.append(box);
    body.append(stage);
  } else body.append(priv, empty);
  h.root.append(body);
  const foot = el('div', { class: 'hst-foot' });
  const note = noteLine(foot);
  const done = el('button', { type: 'button', class: 'hst-btn', 'data-hst-done': '' }, text.done || 'Done');
  done.addEventListener('click', () => h.close());
  foot.append(done);
  h.root.append(foot);

  let display = [];
  let stored = [];
  const answer = (res) => {
    if (res && res.ok === false && res.msg) note(res.msg, true);
    return res;
  };

  function slotButton(cls, attrs, count = 0) {
    const meta = cls ? item(cls) : null;
    const b = el('button', { type: 'button', class: `hst-slot${cls ? ' is-full' : ''}`, role: 'gridcell', draggable: cls ? 'true' : 'false', ...attrs,
      'aria-label': cls ? `${meta.label}${count > 1 ? ` × ${count}` : ''}` : 'Empty slot' });
    if (cls) {
      b.title = meta.label;
      b.dataset.cls = cls;
      if (meta.icon) b.append(el('img', { src: meta.icon, alt: '' }));
      if (count > 1) b.append(el('b', {}, String(count)));
    }
    return b;
  }

  /** The open case's inside: the private trophies and the dashed places after them, a shelf under each row. */
  let cols = 0;
  const colsNow = () => globalThis.getComputedStyle?.(priv).gridTemplateColumns.split(' ').filter((c) => c.endsWith('px')).length || 7;
  function shelved(buttons) {
    cols = colsNow();
    const cells = [...buttons, ...Array.from({ length: openCaseSpare(buttons.length, cols) }, () => el('span', { class: 'hst-slot is-spare', 'aria-hidden': 'true' }))];
    const out = [];
    for (let i = 0; i < cells.length; i += cols) {
      const shelf = el('div', { class: `hst-case-shelf${i + cols >= cells.length ? ' is-last' : ''}`, 'aria-hidden': 'true' });
      shelf.append(el('img', { src: look.shelf, alt: '', draggable: 'false' }));
      out.push(shelf, ...cells.slice(i, i + cols));
    }
    return out;
  }

  function draw() {
    // The keyboard stays where it was: on the same place, or the last one left in its row.
    const at = [show, priv].map((g) => [...g.querySelectorAll('button')].indexOf(document.activeElement));
    empty.hidden = stored.length > 0;
    priv.hidden = stored.length === 0;
    show.style.setProperty('--cols', String(display.length || 5));
    show.replaceChildren(...display.map((cls, i) => slotButton(cls, { 'data-hst-case-slot': String(i) })));
    const kept = stored.map((s) => slotButton(s.classTsid, { 'data-hst-case-stored': s.classTsid }, s.count));
    const top = priv.scrollTop;
    priv.replaceChildren(...(look && kept.length ? shelved(kept) : kept));
    priv.scrollTop = top;
    if (at[0] >= 0) show.querySelectorAll('button')[at[0]]?.focus({ preventScroll: true });
    else if (at[1] >= 0) (kept[Math.min(at[1], kept.length - 1)] || show.querySelector('button'))?.focus({ preventScroll: true });
  }
  if (look) {
    const onSize = () => { if (stored.length && colsNow() !== cols) draw(); };
    globalThis.addEventListener?.('resize', onSize);
    h.onCleanup(() => globalThis.removeEventListener?.('resize', onSize));
  }

  show.addEventListener('click', (e) => {
    const b = e.target?.closest?.('[data-hst-case-slot]');
    if (!b || !b.dataset.cls) return;
    answer(take(Number(b.dataset.hstCaseSlot)));
  });
  priv.addEventListener('click', (e) => {
    const b = e.target?.closest?.('[data-hst-case-stored]');
    if (b) answer(put(b.dataset.hstCaseStored, null));
  });
  // The drags (TrophyCaseDialog.as onDragEnd: display to display, private to display, display to private).
  const DRAG = 'application/x-groddle-trophy';
  const INSIDE = '[data-hst-case-inside], [data-hst-case-private], .hst-case-empty';
  const PLACES = `[data-hst-case-slot], ${INSIDE}`;
  /** The place a drag is over (TrophyCaseSlot highlightOnDragOver). */
  let lit = null;
  let fromShow = false;
  const light = (place) => {
    const inside = place?.closest?.('[data-hst-case-inside]');
    const next = inside ? (fromShow ? inside : null) : place;
    if (next === lit) return;
    lit?.classList.remove('is-over');
    lit = next || null;
    lit?.classList.add('is-over');
  };
  body.addEventListener('dragstart', (e) => {
    const b = e.target?.closest?.('[data-hst-case-slot], [data-hst-case-stored]');
    if (!b?.dataset.cls) return;
    e.dataTransfer.effectAllowed = 'move';
    fromShow = b.dataset.hstCaseSlot != null;
    e.dataTransfer.setData(DRAG, b.dataset.hstCaseSlot != null ? `slot:${b.dataset.hstCaseSlot}` : `stored:${b.dataset.cls}`);
  });
  body.addEventListener('dragover', (e) => {
    if (![...(e.dataTransfer?.types || [])].includes(DRAG)) return;
    const over = e.target?.closest?.(PLACES);
    if (over) e.preventDefault();
    light(over);
  });
  body.addEventListener('dragleave', (e) => { if (!body.contains(e.relatedTarget)) light(null); });
  body.addEventListener('dragend', () => light(null));
  body.addEventListener('drop', (e) => {
    light(null);
    const from = e.dataTransfer?.getData(DRAG) || '';
    if (!from) return;
    e.preventDefault();
    const slotB = e.target?.closest?.('[data-hst-case-slot]');
    if (slotB) {
      const to = Number(slotB.dataset.hstCaseSlot);
      if (from.startsWith('slot:')) answer(move(Number(from.slice(5)), to));
      else answer(put(from.slice(7), to));
    } else if (from.startsWith('slot:') && e.target?.closest?.(INSIDE)) {
      answer(take(Number(from.slice(5))));
    }
  });

  h.update = (next = {}, words = '', bad = false) => {
    display = Array.isArray(next.display) ? next.display : display;
    stored = Array.isArray(next.stored) ? next.stored : stored;
    draw();
    note(words, bad);
  };
  h.note = note;
  h.put = (cls, slot = null) => answer(put(cls, slot));
  h.take = (slot) => answer(take(slot));
  h.update({ display: opts.display, stored: opts.stored });
  setTimeout(() => (priv.querySelector('.hst-slot') || show.querySelector('.hst-slot'))?.focus({ preventScroll: true }), 0);
  return h;
}

/**
 * set_selling_price's input (bag_furniture_sdb.js 241-260): Price per <name>, Quantity, Set price.
 * #1528 `keep` ({ label, value, max, help?, note?(n) }; ours: Glitch had no keep-back): a Keep back
 * field beside the price, how many of the stack stay unsold (0 to max, typed digits only), and
 * `note(n)` the line under it ("6 of 10 for sale"). onSet(priceText, keepText, slipText) answers words to
 * show, or '' when it went through. I845 `slip` ({ value, max }): the slip for the buyer under them.
 */
export function openPriceDialog({ title, single, qty, value, help = '', submit = 'Set price', cancel = 'Cancel', keep = null, slip = null, onSet, onClose }) {
  const h = frame('price', title, '', { onClose });
  const body = el('div', { class: 'hst-body' });
  body.append(el('p', { class: 'hst-sub' }, qty));
  const row = el('label', { class: 'hst-price-row' });
  const input = el('input', { type: 'text', inputmode: 'numeric', maxlength: '7', 'aria-label': single, 'data-hst-price': '' });
  input.value = String(value ?? 1);
  input.addEventListener('input', () => { input.value = input.value.replace(/[^0-9]/g, '').slice(0, 7); });
  row.append(input, document.createTextNode('currants'));
  body.append(row);
  if (help) body.append(el('p', { class: 'hst-sub' }, help));
  let keepInput = null;
  if (keep) {
    const max = Math.max(0, Math.floor(Number(keep.max) || 0));
    const krow = el('label', { class: 'hst-price-row hst-keep-row' });
    krow.append(el('span', { class: 'hst-keep-label' }, keep.label || 'Keep back'));
    keepInput = el('input', { type: 'text', inputmode: 'numeric', maxlength: '7', 'aria-label': keep.label || 'Keep back', 'data-hst-keep': '' });
    keepInput.value = String(Math.max(0, Math.min(max, Math.floor(Number(keep.value) || 0))));
    const knote = el('p', { class: 'hst-sub', 'data-hst-keep-note': '' });
    const paintNote = () => { knote.textContent = typeof keep.note === 'function' ? keep.note(Math.min(max, Number(keepInput.value) || 0)) : ''; };
    keepInput.addEventListener('input', () => {
      keepInput.value = keepInput.value.replace(/[^0-9]/g, '').slice(0, 7);
      if (Number(keepInput.value) > max) keepInput.value = String(max);
      paintNote();
    });
    keepInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); });
    krow.append(keepInput);
    body.append(krow);
    if (keep.help) body.append(el('p', { class: 'hst-sub' }, keep.help));
    body.append(knote);
    paintNote();
  }
  const slipIn = slip ? slipField({ ...slip, onEnter: () => ok.click() }) : null;
  if (slipIn) body.append(slipIn.root);
  const foot = el('div', { class: 'hst-actions' });
  const no = el('button', { type: 'button', class: 'hst-btn' }, cancel);
  no.addEventListener('click', () => h.close());
  const ok = el('button', { type: 'button', class: 'hst-btn btn-glitch-primary', 'data-hst-setprice': '' }, submit);
  const note = noteLine(body);
  ok.addEventListener('click', async () => {
    ok.disabled = true;
    const why = await onSet(input.value, keepInput ? keepInput.value : null, slipIn ? slipIn.value() : null);
    ok.disabled = false;
    if (why) note(why, true);
    else h.close();
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); });
  foot.append(no, ok);
  body.append(foot);
  h.root.append(body);
  setTimeout(() => { input.focus(); input.select(); }, 0);
  return h;
}

/**
 * The store window for one box (StoreBuyUI.as): `item` { label, plural, icon,
 * cost, count }, `have` how many the buyer holds, `max()` the most they can
 * buy now (their currants, the stock, their pack). onBuy(n) answers the words
 * to show, or '' when it went through. I845: `item.slip`, the seller's few words, and onReport(slip) to report them.
 */
export function openStoreDialog({ title, sub = '', item, have, max, text, onBuy, onReport = null, onClose }) {
  const h = frame('store', title, sub, { onClose });
  h.root.classList.add('hst-store');
  const body = el('div', { class: 'hst-body' });
  h.root.append(body);
  // #832: where it starts is the shared rule's (js/ui/count-chooser.js COUNT_STARTS storeBuy: one).
  let n = countStart('storeBuy');
  let busy = false;
  let cur = { ...item };
  let say = null;
  // #666: a redraw (a step, the store's own news) gives the count field back its focus, caret and selection.
  function render(msg = '', bad = false) {
    keepCountCaret(body, () => paint(msg, bad));
  }
  function paint(msg = '', bad = false) {
    body.replaceChildren();
    const top = el('div', { class: 'hst-store-item' });
    top.append(el('img', { src: cur.icon, alt: '' }));
    const name = el('div');
    name.append(el('h3', {}, cur.label));
    name.append(el('span', { class: 'hst-count', 'data-hst-stock': String(cur.count) }, text.forSaleCount(cur.count)));
    top.append(name);
    body.append(top);
    body.append(el('p', { class: 'hst-price', 'data-hst-cost': String(cur.cost) }, text.priceEach(cur.cost)));
    // I845: the seller's words, on a strip of their own so they never read as the item's.
    if (cur.slip && cur.count > 0) body.append(slipStrip(cur.slip, { onReport: onReport ? () => onReport(cur.slip) : null }));
    body.append(el('p', { class: 'hst-have' }, text.youHave(have())));
    const most = max(cur);
    n = Math.max(1, Math.min(n, Math.max(1, most)));
    // #922: each tool in the box with its own wear, in the order a purchase takes them (the first n).
    const list = Array.isArray(cur.copies) && cur.copies.length ? el('ol', { class: 'hst-copies', 'data-hst-copies': String(cur.copies.length), 'aria-label': text.copiesLabel || 'In the box' }) : null;
    const markCopies = () => list?.querySelectorAll('li').forEach((li, i) => li.classList.toggle('is-in', i < n));
    if (list) {
      cur.copies.forEach((words, i) => {
        const li = el('li', { 'data-hst-copy': String(i) });
        li.append(el('span', { class: 'hst-copy-n' }, `${i + 1}.`), el('span', {}, words || cur.label));
        list.append(li);
      });
      markCopies();
      body.append(list);
    }
    // COUNTUI: the shared How many (js/ui/count-chooser.js): the step row, then Just One and Buy last.
    const step = el('div', { class: 'count-pop hst-count' });
    step.innerHTML = countStepMarkup({ value: n, max: Math.max(1, most), verb: 'Buy', attrs: { dec: 'data-hst-dec', inc: 'data-hst-inc', num: 'data-hst-num', max: 'data-hst-max' } });
    const actions = el('div', { class: 'count-pop-actions' });
    const one = justOneButton(document, { max: most, attr: 'data-hst-one', cls: 'hst-btn' });
    if (one) actions.append(one);
    const buy = el('button', { type: 'button', class: 'hst-btn btn-glitch-primary hst-buy count-pop-go', 'data-hst-buy': '' }, text.buyButton(n, n * cur.cost));
    buy.disabled = busy || most < 1;
    if (most < 1) buy.title = cur.count < 1 ? text.allOut : text.notEnough;
    actions.append(buy);
    step.append(actions);
    body.append(step);
    const p = el('p', { class: 'hst-note', role: 'status' });
    body.append(p);
    say = (t, b) => {
      p.textContent = t || (most < 1 ? (cur.count < 1 ? text.allOut : text.notEnough) : '');
      p.classList.toggle('is-bad', Boolean(b || (!t && most < 1)));
    };
    say(msg, bad);
    const set = (v) => { n = Math.max(1, Math.min(Math.max(1, most), v)); render(); };
    step.querySelector('[data-hst-dec]')?.addEventListener('click', () => set(n - 1));
    step.querySelector('[data-hst-inc]')?.addEventListener('click', () => set(n + 1));
    step.querySelector('[data-hst-max]')?.addEventListener('click', () => set(most));
    // Ticket 92: "Buy: N for X" follows the typing, not only leaving the field.
    const preview = (v) => {
      n = Math.max(1, Math.min(Math.max(1, most), v));
      buy.textContent = text.buyButton(n, n * cur.cost);
      markCopies();
    };
    // #832: Just One buys one, in one press.
    const justOne = () => { set(1); body.querySelector('[data-hst-buy]')?.click(); };
    one?.addEventListener('click', justOne);
    bindCountField(step.querySelector('[data-hst-num]'), { max: () => Math.max(1, most), set, preview, confirm: (v) => { set(v); body.querySelector('[data-hst-buy]')?.click(); }, cancel: () => h.close(), one: justOne });
    body.onkeydown = (e) => {
      if (e.target?.matches?.('[data-hst-num]')) return;
      const next = countKeyValue(e.key, n, Math.max(1, most));
      if (most > 1 && isJustOneKey(e)) {
        e.preventDefault();
        justOne();
      } else if (next != null) {
        e.preventDefault();
        set(next);
      }
    };
    buy.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      render();
      const why = await onBuy(n, cur);
      busy = false;
      render(why || '', Boolean(why));
    });
  }
  h.update = (next, msg = '', bad = false) => {
    cur = { ...cur, ...next };
    render(msg, bad);
  };
  h.say = (t, bad) => say?.(t, bad);
  h.item = () => cur;
  render();
  setTimeout(() => openCountField(body.querySelector('[data-hst-num]'), body.querySelector('[data-hst-buy]')), 0);
  return h;
}

/**
 * The verb menu's How many (InteractionMenuController.as 1352-1355: "Remove how many Apples?"). `kind`
 * is its js/ui/count-chooser.js COUNT_STARTS kind (#832: where it starts), `stack` the dragged stack's size
 * for the kind that starts there.
 */
export function openCountDialog({ title, icon = '', label = '', max, kind, verb, stack = 1, onOk, onClose }) {
  const h = frame('count', title, '', { onClose });
  const body = el('div', { class: 'hst-body' });
  h.root.append(body);
  let n = countStart(kind, max, stack);
  function render() {
    keepCountCaret(body, paint);
  }
  function paint() {
    body.replaceChildren();
    if (icon || label) {
      const top = el('div', { class: 'hst-store-item' });
      if (icon) top.append(el('img', { src: icon, alt: '' }));
      if (label) top.append(el('h3', {}, label));
      body.append(top);
    }
    // COUNTUI (Austin 2026-12-13, "Deposit buttons could use some UI work"): the shared How many
    // (js/ui/count-chooser.js): the step row, then Cancel, Just One and the verb with its count, last.
    const step = el('div', { class: 'count-pop hst-count' });
    step.innerHTML = countStepMarkup({ value: n, max, verb, attrs: { dec: 'data-hst-dec', inc: 'data-hst-inc', num: 'data-hst-num', max: 'data-hst-max' } });
    const actions = el('div', { class: 'count-pop-actions' });
    const cancel = el('button', { type: 'button', class: 'hst-btn count-pop-back', 'data-hst-cancel': '' }, 'Cancel');
    cancel.addEventListener('click', () => h.close());
    actions.append(cancel);
    const one = justOneButton(document, { max, attr: 'data-hst-one', cls: 'hst-btn' });
    if (one) actions.append(one);
    const ok = el('button', { type: 'button', class: 'hst-btn btn-glitch-primary hst-buy count-pop-go', 'data-hst-ok': '' }, `${verb} ${n}`);
    actions.append(ok);
    step.append(actions);
    body.append(step);
    // #832: Just One does it with one, in one press.
    const justOne = () => { n = 1; go(); };
    one?.addEventListener('click', justOne);
    const set = (v) => { n = Math.max(1, Math.min(max, v)); render(); };
    step.querySelector('[data-hst-dec]')?.addEventListener('click', () => set(n - 1));
    step.querySelector('[data-hst-inc]')?.addEventListener('click', () => set(n + 1));
    step.querySelector('[data-hst-max]')?.addEventListener('click', () => set(max));
    const preview = (v) => { n = Math.max(1, Math.min(max, v)); ok.textContent = `${verb} ${n}`; };
    bindCountField(step.querySelector('[data-hst-num]'), { max: () => max, set, preview, confirm: (v) => { n = Math.max(1, Math.min(max, v)); go(); }, cancel: () => h.close(), one: justOne });
    ok.addEventListener('click', () => go());
  }
  const go = () => {
    h.close();
    onOk(n);
  };
  render();
  setTimeout(() => openCountField(body.querySelector('[data-hst-num]'), body.querySelector('[data-hst-ok]')), 0);
  return h;
}

/** PURE: filters picker items by multi-word substring against label/class, ranking prefix matches first. */
export function filterPickItems(items = [], query = '') {
  const list = Array.isArray(items) ? items : [];
  const q = String(query || '').trim().toLowerCase();
  if (!q) return list;
  const tokens = q.split(/\s+/).filter(Boolean);
  const matched = [];
  for (const it of list) {
    const label = String(it?.label || '').toLowerCase();
    const cls = String(it?.cls || '').toLowerCase();
    if (!tokens.every((tok) => label.includes(tok) || cls.includes(tok))) continue;
    matched.push({ it, prefix: label.startsWith(q) ? 0 : label.split(/\s+/).some((w) => w.startsWith(tokens[0])) ? 1 : 2 });
  }
  matched.sort((a, b) => a.prefix - b.prefix);
  return matched.map((m) => m.it);
}

/** deposit's valid_items (bag_furniture_sdb.js 672-710): which pack item goes in. */
export function openPickDialog({ title, items, onPick, onClose, searchable } = {}) {
  const all = Array.isArray(items) ? items : [];
  const showSearch = searchable === true || (searchable !== false && all.length > 6);
  const h = frame('pick', title, '', { onClose });
  const body = el('div', { class: 'hst-body' });
  let searchInput = null;
  let clearBtn = null;
  if (showSearch) {
    const wrap = el('div', { class: 'hst-search-wrap' });
    searchInput = el('input', {
      type: 'search',
      class: 'hst-search',
      'data-hst-search': '',
      placeholder: 'Search items...',
      'aria-label': 'Search items',
      autocomplete: 'off',
      spellcheck: 'false',
    });
    clearBtn = el('button', { type: 'button', class: 'hst-search-clear', 'data-hst-search-clear': '', 'aria-label': 'Clear search', hidden: true }, '×');
    wrap.append(searchInput, clearBtn);
    body.append(wrap);
  }
  const ul = el('ul', { class: 'hst-list', 'data-hst-items': '' });
  let shown = all;
  const renderList = (query = '') => {
    shown = filterPickItems(all, query);
    ul.replaceChildren();
    if (!shown.length) {
      ul.append(el('li', { class: 'hst-list-empty', 'data-hst-empty': '' }, 'No matching items.'));
      return;
    }
    for (const it of shown) {
      const li = el('li');
      const b = el('button', { type: 'button', 'data-hst-item': it.cls });
      b.append(el('img', { src: it.icon, alt: '' }), el('span', { class: 'hst-label' }, it.label), el('span', { class: 'hst-n' }, it.note ?? `× ${it.count}`));
      b.addEventListener('click', () => {
        h.close();
        onPick(it.cls);
      });
      li.append(b);
      ul.append(li);
    }
  };
  renderList('');
  if (searchInput) {
    const sync = () => {
      const q = String(searchInput.value || '');
      if (clearBtn) clearBtn.hidden = !q;
      renderList(q);
    };
    searchInput.addEventListener('input', sync);
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && searchInput.value) {
        e.preventDefault();
        e.stopPropagation();
        searchInput.value = '';
        sync();
        return;
      }
      if (e.key === 'ArrowDown') {
        const first = ul.querySelector('button');
        if (first) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
        return;
      }
      if (e.key === 'Enter' && shown.length === 1) {
        e.preventDefault();
        const pickCls = shown[0].cls;
        h.close();
        onPick(pickCls);
      }
    });
    clearBtn?.addEventListener('click', () => {
      searchInput.value = '';
      sync();
      searchInput.focus({ preventScroll: true });
    });
  }
  body.append(ul);
  h.root.append(body);
  setTimeout(() => (searchInput || ul.querySelector('button'))?.focus({ preventScroll: true }), 0);
  return h;
}

/**
 * I1653: one list for a whole wall of Storage Display Boxes. Each kind you carry that has its box here: a tick, its
 * picture, its name over how many its box holds, and how many of yours go (all, until you lower it). Unticked it stays,
 * and a kind whose box can not take it now is shown with a lock and why.
 * rows: [{ cls, label, icon, inBox, have, stays }]; onOk([{ cls, n }]). text: js/home-storage.js STORAGE_TEXT.
 */
export function openPutAwayDialog({ title, rows, text: t, onOk, onClose }) {
  const h = frame('putaway', title, '', { onClose });
  h.root.classList.add('hst-listwin', 'hst-putaway');
  const body = el('div', { class: 'hst-body' });
  const ul = el('ul', { class: 'hst-away', 'data-hst-rows': '', 'aria-label': title });
  body.append(ul);
  const foot = el('div', { class: 'hst-foot' });
  const cancel = el('button', { type: 'button', class: 'hst-btn hst-away-cancel', 'data-hst-cancel': '' }, 'Cancel');
  const ok = el('button', { type: 'button', class: 'hst-btn btn-glitch-primary', 'data-hst-ok': '' });
  foot.append(cancel, ok);
  h.root.append(body, foot);
  const going = new Map();
  const list = () => [...going].filter(([, n]) => n > 0).map(([cls, n]) => ({ cls, n }));
  const total = () => list().reduce((sum, r) => sum + r.n, 0);
  const sync = () => {
    ok.textContent = t.putAwayGo(total());
    ok.disabled = !total();
  };
  const go = () => {
    const picked = list();
    if (!picked.length) return;
    h.close();
    onOk(picked);
  };
  for (const r of rows) {
    const li = el('li', { 'data-hst-row': r.cls });
    const under = el('span', { class: 'hst-who' });
    const words = el('span', { class: 'hst-name' });
    words.append(el('b', {}, r.label), under);
    const pic = el('img', { src: r.icon, alt: '', width: 32, height: 32 });
    if (r.stays) {
      li.classList.add('is-off', 'is-locked');
      const lock = el('span', { class: 'hst-away-lock', 'aria-hidden': 'true' });
      lock.innerHTML = LOCK_ICON;
      under.textContent = r.stays === 'sale' ? t.staysForSale : t.staysSelling;
      li.append(lock, pic, words, el('span', { class: 'hst-away-n' }, String(r.have)));
      ul.append(li);
      continue;
    }
    const tick = el('input', { type: 'checkbox', 'data-hst-tick': r.cls, 'aria-label': r.label });
    const num = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', 'data-hst-num': r.cls, 'aria-label': `How many: ${r.label}` });
    // The number goes back to what it was when the tick does.
    let last = r.have;
    const set = (n, typing = false) => {
      const v = Math.max(0, Math.min(r.have, Math.floor(Number(n)) || 0));
      if (v) last = v;
      going.set(r.cls, v);
      tick.checked = v > 0;
      if (!typing) num.value = String(v);
      li.classList.toggle('is-off', !v);
      under.textContent = v ? t.inItsBox(r.inBox) : t.staysPack;
      sync();
    };
    tick.addEventListener('change', () => set(tick.checked ? last : 0));
    num.addEventListener('focus', () => num.select());
    num.addEventListener('blur', () => set(going.get(r.cls)));
    bindCountField(num, { max: () => r.have, set: (v) => set(v), preview: (v) => set(v, true), confirm: (v) => { set(v); go(); }, cancel: () => h.close() });
    const label = el('label', { class: 'hst-away-pick' });
    label.append(tick, pic, words);
    li.append(label, num, el('span', { class: 'hst-away-of' }, t.ofHave(r.have)));
    ul.append(li);
    set(r.have);
  }
  cancel.addEventListener('click', () => h.close());
  ok.addEventListener('click', go);
  sync();
  ok.focus({ preventScroll: true });
  return h;
}

/**
 * A list to read (G982, the Harvest Table's Look): `rows` [{ key, icon, name, note }] in the order
 * given, scrolled inside the window, then `last` (a closing line, if any) and Done. The handle's
 * update({ sub, rows, last }) redraws it in place (its scroll kept), for a list that grows while open.
 */
export function openListDialog({ title, sub = '', rows = [], last = '', onClose }) {
  const h = frame('list', title, sub, { onClose });
  h.root.classList.add('hst-listwin');
  const small = () => h.root.querySelector('small');
  const body = el('div', { class: 'hst-body' });
  const ul = el('ul', { class: 'hst-list hst-read', 'data-hst-rows': '', tabindex: '0', 'aria-label': title });
  body.append(ul);
  const foot = el('div', { class: 'hst-foot' });
  const done = el('button', { type: 'button', class: 'hst-btn btn-glitch-primary', 'data-hst-done': '' }, 'Done');
  done.addEventListener('click', () => h.close());
  foot.append(done);
  h.root.append(body, foot);
  const render = (next) => {
    const top = ul.scrollTop;
    // A row's own button (I1381) keeps the focus when the list is drawn again; its row gone, the first one takes it.
    const held = document.activeElement?.closest?.('[data-hst-act]') && ul.contains(document.activeElement) ? document.activeElement.dataset.hstAct : null;
    ul.replaceChildren();
    for (const r of next.rows || []) {
      const li = el('li', { 'data-hst-row': r.key || '' });
      li.append(el('img', { src: r.icon, alt: '', width: 28, height: 28 }), el('span', { class: 'hst-name' }, r.name), el('span', { class: 'hst-who' }, r.note || ''));
      if (r.act) {
        li.classList.add('hst-acts');
        const b = el('button', { type: 'button', class: 'hst-btn', 'data-hst-act': r.key || '', 'aria-label': r.act.aria || r.act.label }, r.act.label);
        b.disabled = Boolean(r.act.disabled);
        b.addEventListener('click', () => r.act.run());
        li.append(b);
      }
      ul.append(li);
    }
    if (held != null) {
      const all = [...ul.querySelectorAll('[data-hst-act]:not(:disabled)')];
      (all.find((b) => b.dataset.hstAct === held) || all[0] || done).focus({ preventScroll: true });
    }
    if (next.last) ul.append(el('li', { class: 'hst-last', 'data-hst-last': '' }, next.last));
    if (next.sub != null && small()) small().textContent = next.sub;
    ul.scrollTop = top;
  };
  render({ rows, last });
  h.update = (next = {}) => {
    if (!h.closed) render(next);
  };
  setTimeout(() => done.focus({ preventScroll: true }), 0);
  return h;
}
