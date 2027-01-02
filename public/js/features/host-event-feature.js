/**
 * Host an Event (Testers' Lab Beta): full client UI, room renderer (Staff Room & Party Hall),
 * Prep mode decorate tray + slot swapper, Gather/Waiting/Running pills, Guest List, Party ATM,
 * Invite Cards (#event=<code>), Solo Practice mode, and QA routes (?eventdemo=...).
 *
 * Wired into The Testers' Lab (never exposed in public main menu or What's New during beta).
 */

import { asWritten } from '../html-text.js?v=4835aba1';
import { createDiscoLight } from '../disco-light.js?v=c86cd5ad';
import { bindEventDrag } from '../host-event-drag.js?v=2c23ec31';
import { attachFurnitureAnim } from '../furniture-anim.js?v=534c1033';
import { reducedMotion } from '../furniture-anim-core.js?v=940ad4a7';
import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { onLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { anchorBottomCentre, standOnFeet } from '../sprite-feet.js?v=d14cf546';
import { FURNITURE_PLATS } from '../furniture-plats-data.js?v=c15fdb7d';
import { INTERROGATION_FALLBACK } from '../interrogation-room.js?v=f621c3b9';
import { PARTY_SPACES } from '../party-spaces.js?v=d3bbc51d';
import { normalizeRadio, radioSeekSec } from '../birthday-party.js?v=2505079e';
import { testerLabAllowed, testerLabPreview } from '../tester-lab.js?v=eeb6b6ee';
import { EVENT_LINK_EVENT } from '../chat-links.js?v=b227b1a5';
import {
  EVENT_ATM_OPTIONS,
  EVENT_FILL_OPTIONS,
  EVENT_DOOR,
  EVENT_HALL_SWATCHES,
  EVENT_HALL_TSID,
  EVENT_KINDS,
  EVENT_KIND_MAP,
  EVENT_LENGTH_OPTIONS,
  EVENT_MAX_DECOR,
  EVENT_MAX_TOTAL_MINUTES,
  EVENT_MIN_GUESTS_MAX,
  EVENT_MIN_GUESTS_MIN,
  EVENT_PIECES,
  EVENT_PREP_HOLD_MS,
  EVENT_SLOTS,
  EVENT_SLOT_MAP,
  EVENT_STAFF_TSID,
  EVENT_STYLES,
  EVENT_STYLE_MAP,
  EVENT_TRAY_TABS,
  EVENT_VENUES,
  HOST_EVENT_FEATURE_ID,
  HOST_EVENT_TEXT,
  cleanEventText,
  consumeEventRefreshment,
  defaultEventTitle,
  eventAtmCost,
  eventCodeFromHash,
  eventCost,
  eventGuestCounts,
  eventRefreshmentKey,
  eventRefreshmentScope,
  eventShareUrl,
  formatEventCountdown,
  decorXLimit,
  eventHallStreet,
  eventRoom,
  isHostEventStreetTsid,
  isWideHall,
  loadTakenRefreshments,
  mayEnjoyRefreshment,
  normalizeEventDecor,
  piecesForSlot,
  refreshmentRecordOver,
  saveTakenRefreshments,
  validateEventPlan,
} from '../host-event.js?v=1ee27fb6';

const HOLD = 'host_event';
const DOOR_CLASS = 'host_event_door';
const ATM_CLASS = 'host_event_atm';
const GAME_CLASS = 'host_event_game';
const REFRESHMENT_CLASS = 'host_event_refreshment';
const GUEST_CLASS = 'host_event_guest';
const DECOR_PLAT_PREFIX = 'ev_decor_plat_';
const SHOW_STAGE_SCALE = 230 / 235;

const PRACTICE_GUESTS = Object.freeze([
  { id: 9001, name: 'Amp', x: -160, line: 'This room looks great!' },
  { id: 9002, name: 'Bumbishfish', x: 60, line: 'Love the setup in here!' },
  { id: 9003, name: 'Lily Linguistic', x: 210, line: 'Such a cozy vibe!' },
  { id: 9004, name: 'Juju Bandit', x: 340, line: 'Best event in Ur!' },
]);

let activeEv = null; // live or solo practice event object
let savedDraft = null; // saved plan & decor on unfilled for "Try again"
let returnTo = null;
let leaving = false;
let mpWired = false;
let qaStarted = false;
let hashChecked = false;
let selectedIdx = -1;
let prepEditing = true;
let undoStack = [];
let redoStack = [];
let activeTab = 'Ceiling';
let trayFolded = false; // only the tabs show
let radioRecvAt = 0;
let pendingDecorSaves = 0;
let boundEventLink = null;
let boundHashChange = null;
let pendingEnter = null; // #1508: { ev, arrived, refused } until the server answers event_enter

let roomLayer = null;
let decorSprites = [];
let discoLight = null; // js/disco-light.js: the Disco Ball's spots, while the room is lit
let slotOverlays = [];
let decorDrag = null; // js/host-event-drag.js, bound while the decor boxes are up
let dragged = null; // { idx, slot, piece, x, outline }: the piece in hand
let atmTarget = null;
let doorTarget = null;
let gameTargets = [];
let refreshmentTargets = [];
// eventScope -> { keys: Set<refreshmentKey>, at, startedAt }. In the player save (save/restore) so a
// reload or a re-login does not hand a guest 3 more servings at the same event.
const takenRefreshments = new Map();
let practiceGuests = [];
let hud = null;
let activeModal = null;
let swapCard = null;
let guestPopover = null;
let trayEl = null;

const STYLE = `
.hev-pill {
  position: fixed; top: calc(54px + var(--safe-t)); left: calc(var(--sp-4) + var(--inset-l, 0px)); right: calc(var(--sp-4) + var(--inset-r, 0px));
  width: fit-content; margin-inline: auto; box-sizing: border-box;
  z-index: calc(var(--z-hud) + 14);
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center;
  padding: 7px 14px; border-radius: 999px;
  background: color-mix(in srgb, var(--surface-card) 96%, transparent); color: var(--c-mauve-27);
  border: 1px solid color-mix(in srgb, var(--c-violet-55b) 28%, transparent);
  box-shadow: 0 8px 26px color-mix(in srgb, var(--c-violet-20) 22%, transparent);
  font-family: 'Nunito', var(--font-ui, system-ui, sans-serif); font-size: var(--fs-md); font-weight: 700;
}
.hev-pill[hidden] { display: none; }
/* #2332: getting the room ready, the bar is one row. A narrower window takes the short words. */
.hev-pill.is-prep { flex-wrap: nowrap; gap: var(--sp-3); padding: var(--sp-2) var(--sp-3) var(--sp-2) var(--sp-7); white-space: nowrap; }
.hev-pill .hev-sub { margin-right: var(--sp-2); }
.hev-pill .hev-short { display: none; }
@media (max-width: 960px) {
  .hev-pill.is-prep .hev-long { display: none; }
  .hev-pill.is-prep .hev-short { display: inline; }
}
@media (max-width: 680px) {
  /* Upright on a phone the street's line stands under the top bar: this stands under that. */
  .hev-pill { top: calc(82px + var(--safe-t)); border-radius: var(--radius-3xl); }
  .hev-pill.is-prep > strong { display: none; }
}
.hev-pill.is-warning { background: var(--c-mauve-96); border-color: var(--c-red-60); color: var(--c-red-38); }
.hev-pill .hev-clock {
  padding: 2px 9px; border-radius: 999px; background: var(--c-mauve-27); color: var(--c-gold-90);
  font-variant-numeric: tabular-nums; font-weight: 800; font-size: var(--fs-sm);
}
.hev-pill.is-warning .hev-clock { background: var(--c-red-55b); color: var(--text-inverse); }
.hev-pill .hev-sub { font-size: var(--fs-sm); font-weight: 600; color: var(--c-mauve-49); }
.hev-pill button {
  border: 1px solid color-mix(in srgb, var(--c-violet-44) 25%, transparent); background: var(--surface-bright); color: var(--c-mauve-27);
  border-radius: 999px; padding: 4px 11px; font: inherit; font-size: var(--fs-sm); font-weight: 800; cursor: pointer;
}
.hev-pill button:hover:not(:disabled) { background: var(--surface-lilac); }
.hev-pill button:disabled { opacity: 0.45; cursor: default; }
.hev-pill button.primary { background: var(--c-violet-50c); border-color: var(--c-chat-name-3); color: var(--text-inverse); }
.hev-pill button.primary:hover { background: var(--c-violet-55d); }
.hev-pill button.danger { color: var(--c-red-51); border-color: color-mix(in srgb, var(--c-red-51) 35%, transparent); }
.hev-pill button.danger:hover { background: var(--c-mauve-96); }

.hev-backdrop {
  position: fixed; inset: 0; z-index: calc(var(--z-modal) + 18);
  background: color-mix(in srgb, var(--c-mauve-18) 62%, transparent); backdrop-filter: blur(3px);
  display: flex; align-items: center; justify-content: center; padding: calc(16px + var(--safe-t)) 16px 16px;
}
.hev-dialog {
  width: min(860px, 100%); max-height: min(90vh, 780px);
  display: flex; flex-direction: column; overflow: hidden;
  background: var(--surface-card); color: var(--c-mauve-27); border-radius: 18px;
  border: 1px solid color-mix(in srgb, var(--c-violet-55b) 25%, transparent);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--c-navy-16) 45%, transparent);
  font-family: 'Nunito', var(--font-ui, system-ui, sans-serif);
}
.hev-dialog.is-narrow { width: min(500px, 100%); }
:root.ui-classic .hev-dialog, .hev-dialog.is-classic {
  background: var(--surface-parchment); border: 3px solid var(--c-sand-46b); border-radius: 8px;
  box-shadow: 0 12px 32px color-mix(in srgb, var(--minimap-you) 50%, transparent);
}
.hev-head {
  display: flex; align-items: center; gap: 12px; padding: 14px 18px;
  border-bottom: 1px solid color-mix(in srgb, var(--c-violet-55b) 14%, transparent);
}
.hev-head img { width: 34px; height: 34px; object-fit: contain; }
.hev-head-txt { flex: 1; min-width: 0; }
.hev-head h2 { margin: 0; font-size: var(--fs-xl); font-weight: 900; display: flex; align-items: center; gap: 8px; }
.hev-head p { margin: 2px 0 0; font-size: var(--fs-md); color: var(--c-mauve-49); }
.hev-badge {
  font-size: var(--fs-xs); font-weight: 800; padding: 2px 8px; border-radius: 999px;
  background: var(--c-mauve-94); color: var(--c-chat-name-3); border: 1px solid var(--c-violet-83);
}
.hev-close {
  border: 1px solid color-mix(in srgb, var(--c-mauve-27) 16%, transparent); background: var(--surface-bright); color: var(--c-mauve-33);
  width: 30px; height: 30px; border-radius: 999px; font-size: var(--fs-xl); line-height: 1; cursor: pointer;
}
.hev-body { padding: 16px 18px; overflow: auto; flex: 1; }
.hev-plan-grid { display: grid; grid-template-columns: 1fr 1.2fr; gap: 18px; }
@media (max-width: 720px) {
  .hev-plan-grid { grid-template-columns: 1fr; }
  .hev-backdrop { padding: 0; align-items: flex-end; }
  .hev-dialog { border-radius: 18px 18px 0 0; max-height: 92vh; }
}
.hev-field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
.hev-label-row { display: flex; justify-content: space-between; align-items: baseline; font-size: var(--fs-sm); font-weight: 800; color: var(--c-mauve-36); }
.hev-label-row small, .hev-size-note { font-weight: 600; color: var(--c-mauve-56); font-size: var(--fs-xs); }
.hev-size-note { display: block; margin-top: var(--sp-2); }
.hev-input {
  width: 100%; box-sizing: border-box; padding: 8px 11px; border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--c-violet-44) 24%, transparent); background: var(--surface-bright); color: var(--c-mauve-27);
  font: inherit; font-size: var(--fs-md); font-weight: 600;
}
.hev-input:focus { outline: 2px solid var(--c-violet-55d); border-color: var(--c-violet-50c); }
.hev-pills { display: flex; flex-wrap: wrap; gap: 7px; }
.hev-kind-btn {
  display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px;
  border-radius: 999px; border: 1.5px solid color-mix(in srgb, var(--c-violet-44) 20%, transparent);
  background: var(--surface-bright); color: var(--c-mauve-27); font: inherit; font-size: var(--fs-sm); font-weight: 800; cursor: pointer;
}
.hev-kind-btn img { width: 18px; height: 18px; object-fit: contain; }
.hev-kind-btn.is-on { border-color: var(--c-violet-50c); background: var(--route-ride-bg); color: var(--c-violet-39b); }
.hev-note {
  padding: 10px 12px; border-radius: 11px; background: var(--surface-sunken); color: var(--c-mauve-44);
  font-size: var(--fs-sm); line-height: 1.45;
}
.hev-style-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.hev-style-card {
  display: flex; flex-direction: column; gap: 4px; padding: 8px; border-radius: 12px;
  border: 2px solid color-mix(in srgb, var(--c-violet-44) 16%, transparent); background: var(--surface-bright); text-align: left; cursor: pointer;
}
.hev-style-card.is-on { border-color: var(--c-violet-50c); background: var(--surface-lilac); }
.hev-style-thumb {
  height: 58px; border-radius: 8px; display: flex; align-items: center; justify-content: center;
  overflow: hidden;
}
.hev-style-thumb img { max-height: 50px; max-width: 90%; object-fit: contain; }
.hev-style-card strong { font-size: var(--fs-sm); color: var(--c-mauve-27); }
.hev-style-card small { font-size: var(--fs-xs); color: var(--c-mauve-53); }
.hev-length-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; }
.hev-opt-btn {
  display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 6px;
  border-radius: 11px; border: 1.5px solid color-mix(in srgb, var(--c-violet-44) 20%, transparent); background: var(--surface-bright);
  color: var(--c-mauve-27); font: inherit; font-size: var(--fs-sm); font-weight: 800; cursor: pointer;
}
.hev-opt-btn small { font-size: var(--fs-xs); color: var(--c-mauve-53); font-weight: 700; }
.hev-opt-btn.is-on { border-color: var(--c-violet-50c); background: var(--route-ride-bg); color: var(--c-violet-39b); }
.hev-stepper { display: inline-flex; align-items: center; gap: 10px; }
.hev-stepper button {
  width: 30px; height: 30px; border-radius: 999px; border: 1.5px solid color-mix(in srgb, var(--c-violet-44) 24%, transparent);
  background: var(--surface-bright); font: inherit; font-size: var(--fs-lg); font-weight: 900; cursor: pointer;
}
.hev-stepper strong { min-width: 24px; text-align: center; font-size: var(--fs-lg); }
.hev-two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.hev-radio-card {
  display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border-radius: 12px;
  border: 1.5px solid color-mix(in srgb, var(--c-violet-44) 20%, transparent); background: var(--surface-bright); text-align: left; font: inherit; cursor: pointer;
}
.hev-radio-card.is-on { border-color: var(--c-violet-50c); background: var(--surface-lilac); }
.hev-radio-card strong { font-size: var(--fs-md); color: var(--c-mauve-27); }
.hev-radio-card small { font-size: var(--fs-xs); color: var(--c-mauve-49); line-height: 1.35; }
.hev-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 12px 18px; border-top: 1px solid color-mix(in srgb, var(--c-violet-55b) 14%, transparent); background: var(--surface-card);
}
.hev-foot-total { font-size: var(--fs-base); font-weight: 800; color: var(--c-mauve-27); }
.hev-foot-actions { display: flex; gap: 8px; }
.hev-btn {
  padding: 8px 16px; border-radius: 999px; border: 1.5px solid color-mix(in srgb, var(--c-violet-44) 24%, transparent);
  background: var(--surface-bright); color: var(--c-mauve-27); font: inherit; font-size: var(--fs-md); font-weight: 800; cursor: pointer;
}
.hev-btn:hover:not(:disabled) { background: var(--surface-lilac); }
.hev-btn.primary { background: var(--c-violet-50c); border-color: var(--c-chat-name-3); color: var(--text-inverse); }
.hev-btn.primary:hover:not(:disabled) { background: var(--c-violet-55d); }
.hev-btn.danger { background: var(--surface-bright); border-color: var(--c-red-60); color: var(--c-red-51); }
.hev-btn:disabled { opacity: 0.5; cursor: default; }
.hev-link-btn { background: none; border: 0; color: var(--c-violet-50c); font: inherit; font-size: var(--fs-sm); font-weight: 800; cursor: pointer; text-decoration: underline; padding: 0; }
.hev-err { margin-top: 8px; padding: 8px 11px; border-radius: 9px; background: var(--c-mauve-96); color: var(--c-red-45); font-size: var(--fs-sm); font-weight: 700; }

.hev-all-styles { display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 10px; }

.hev-tray, .hev-swap-card {
  /* #2332: the room stays in view. Both lie along the bottom in the pack's place, as a house's Decorate tray does, one at a time. */
  position: fixed; bottom: calc(var(--sp-4) + var(--safe-b)); left: calc(var(--sp-4) + max(var(--safe-l), var(--inset-l, 0px))); right: calc(var(--sp-4) + max(var(--safe-r), var(--inset-r, 0px)));
  max-width: 920px; margin-inline: auto; box-sizing: border-box; z-index: calc(var(--z-hud) + 15);
  padding: var(--sp-2) var(--sp-4) var(--sp-3);
  background: color-mix(in srgb, var(--surface-card) 97%, transparent); color: var(--c-mauve-27);
  border-radius: var(--radius-l); border: 1px solid color-mix(in srgb, var(--c-violet-55b) 28%, transparent);
  box-shadow: 0 4px 14px color-mix(in srgb, var(--c-navy-16) 24%, transparent);
  font-family: 'Nunito', var(--font-ui, system-ui, sans-serif);
}
.hev-tray[hidden] { display: none; }
:root:has(.hev-swap-card) .hev-tray { visibility: hidden; }
:root.hev-decorating #game-root #pack-bar { visibility: hidden; }
.hev-tray-tabs { display: flex; align-items: center; gap: var(--sp-1); min-height: 28px; white-space: nowrap; }
.hev-tray-tablist { display: flex; gap: var(--sp-1); min-width: 0; overflow-x: auto; scrollbar-width: none; }
.hev-tray-tablist::-webkit-scrollbar { display: none; }
.hev-tray-tab {
  flex: none; border: 0; background: transparent; color: var(--c-violet-45); padding: var(--sp-1) var(--sp-4); border-radius: 999px;
  font: inherit; font-size: var(--fs-sm); font-weight: 800; cursor: pointer;
}
.hev-tray-tab.is-on { background: var(--c-violet-50c); color: var(--text-inverse); }
.hev-tray-tab:hover:not(.is-on) { background: var(--surface-lilac); }
.hev-tray-meta { margin-left: auto; padding-left: var(--sp-4); font-size: var(--fs-xs); color: var(--c-mauve-53); font-weight: 700; }
.hev-tray-fold { flex: none; }
.hev-tray-fold::before { content: ""; display: block; width: 7px; height: 7px; margin: 0 var(--sp-1) 3px; border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(45deg); }
.hev-tray.is-folded .hev-tray-fold::before { margin-bottom: -3px; transform: rotate(-135deg); }
.hev-tray.is-folded { padding-bottom: var(--sp-2); }
.hev-tray.is-note { padding: var(--sp-4) var(--sp-6); font-size: var(--fs-sm); font-weight: 700; text-align: center; }
.hev-tray-items { display: flex; gap: var(--sp-3); margin-top: var(--sp-2); overflow-x: auto; scrollbar-width: thin; overscroll-behavior-x: contain; }
.hev-piece-tile {
  flex: none; display: flex; align-items: center; gap: var(--sp-3); max-width: 132px; min-height: 42px;
  padding: var(--sp-1) var(--sp-4) var(--sp-1) var(--sp-2); border-radius: var(--radius-m); border: 1.5px solid color-mix(in srgb, var(--c-violet-44) 18%, transparent);
  background: var(--surface-bright); cursor: pointer; text-align: left; font: inherit;
}
.hev-piece-tile:hover { border-color: var(--c-violet-50c); background: var(--surface-lilac); }
.hev-piece-tile.is-on { border-color: var(--c-violet-50c); background: var(--route-ride-bg); }
.hev-piece-tile img, .hev-piece-swatch { flex: none; width: 34px; height: 34px; object-fit: contain; }
.hev-piece-swatch { box-sizing: border-box; border: 1px solid color-mix(in srgb, var(--c-black) 20%, transparent); border-radius: var(--radius-sm); }
.hev-piece-tile span { font-size: var(--fs-xs); font-weight: 700; color: var(--c-mauve-27); line-height: 1.15; }

/* The piece clicked: what else can stand in its spot, and what can be done with it. */
.hev-swap-card { z-index: calc(var(--z-hud) + 17); }
.hev-swap-head { display: flex; align-items: center; gap: var(--sp-2); min-height: 28px; white-space: nowrap; }
.hev-swap-kind { flex: none; font-size: var(--fs-xs); font-weight: 800; color: var(--c-violet-50c); text-transform: uppercase; letter-spacing: 0.04em; }
.hev-swap-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; padding-left: var(--sp-2); font-size: var(--fs-base); }
.hev-swap-head .hev-btn { flex: none; padding: var(--sp-1) var(--sp-5); font-size: var(--fs-sm); }
.hev-swap-head .hev-btn.is-on { background: var(--route-ride-bg); border-color: var(--c-violet-50c); }
.hev-swap-head .hev-close { flex: none; width: 26px; height: 26px; margin-left: var(--sp-2); }
@media (max-width: 900px) { .hev-tray-hint, .hev-swap-kind { display: none; } }
@media (pointer: coarse) {
  .hev-tray-tab { padding-block: var(--sp-3); }
  .hev-swap-head .hev-btn { padding-block: var(--sp-3); }
}
.hev-popover {
  position: fixed; top: calc(102px + var(--safe-t)); left: 50%; transform: translateX(-50%);
  z-index: calc(var(--z-hud) + 17);
  width: min(340px, calc(100vw - 24px)); max-height: 60vh; overflow: auto;
  background: var(--surface-card); color: var(--c-mauve-27); border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--c-violet-55b) 28%, transparent);
  box-shadow: 0 16px 42px color-mix(in srgb, var(--c-navy-16) 32%, transparent);
  padding: 13px 15px; font-family: 'Nunito', var(--font-ui, system-ui, sans-serif);
}
.hev-guest-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 0; border-bottom: 1px solid color-mix(in srgb, var(--c-violet-44) 10%, transparent); font-size: var(--fs-md);
}
.hev-guest-row:last-child { border-bottom: 0; }
.hev-prog-track { height: 8px; border-radius: 999px; background: var(--c-mauve-93); overflow: hidden; margin: 8px 0; }
.hev-prog-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--c-violet-50c), var(--c-green-66b)); transition: width 0.25s ease; }
.hev-copy-row { display: flex; gap: 6px; align-items: center; margin: 8px 0; }
.hev-copy-row input { flex: 1; font-size: var(--fs-sm); }
:root.camera-mode-on .hev-pill,
:root.camera-mode-on .hev-tray,
:root.camera-mode-on .hev-swap-card,
:root.camera-mode-on .hev-popover { display: none; }
`;

function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'text') n.textContent = String(v);
    else if (k === 'class') n.className = String(v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'disabled') n.disabled = Boolean(v);
    else n.setAttribute(k, String(v));
  }
  for (const c of Array.isArray(children) ? children : [children]) {
    if (c == null) continue;
    n.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return n;
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('host-event-feature-style')) return;
  const s = document.createElement('style');
  s.id = 'host-event-feature-style';
  s.textContent = STYLE;
  document.head.appendChild(s);
}

let sharedAccount = null;

function acct(engine) {
  if (engine?.account) return engine.account;
  if (!sharedAccount) {
    const boot = globalThis.GRODDLE_MP_BOOT || {};
    const baseUri = typeof document !== 'undefined' ? document.baseURI : '';
    sharedAccount = createMinnAccount({ baseUri, nonce: boot.nonce || '' });
  }
  return sharedAccount;
}

function rtClient(engine) {
  return engine?.realtime || engine?.query?.('realtimeClient') || null;
}

function rtSend(engine, kind, payload = {}) {
  const rt = rtClient(engine);
  if (!rt?.send) return false;
  return rt.send(kind, payload);
}

function isMp(engine) {
  return engine?.mode === 'multiplayer';
}

function myUserId(engine) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  return Number(rtClient(engine)?.me?.id || boot.player?.id || engine?.player?.id || engine?.account?.session?.player?.id || 1);
}

function myPlayerName(engine) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  return String(rtClient(engine)?.me?.name || boot.player?.name || engine?.player?.name || engine?.account?.session?.player?.name || 'Glitch');
}

function isAdmin(engine) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  return Boolean(boot.admin === true || engine?.player?.isAdmin || engine?.player?.admin || engine?.account?.session?.player?.isAdmin);
}

function canHostNow(engine) {
  if (!isMp(engine)) return true;
  return testerLabAllowed(engine) || isAdmin(engine);
}

function isClassicUi(engine) {
  if (typeof document === 'undefined') return false;
  if (String(engine?.param?.('eventui') || '') === 'classic') return true;
  return document.documentElement.classList.contains('ui-classic');
}

function isPhoneViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 680;
}

function here(engine) {
  if (!activeEv) return false;
  const venue = EVENT_VENUES[activeEv.venue] || EVENT_VENUES.party_hall;
  return engine?.streetTsid === venue.streetTsid;
}

function isHost(engine, ev = activeEv) {
  if (!ev) return false;
  if (ev.solo) return true;
  return Number(ev.hostId) === myUserId(engine) || isAdmin(engine);
}

function isCohost(engine, ev = activeEv) {
  if (!ev) return false;
  return Number(ev.cohostId || 0) > 0 && Number(ev.cohostId) === myUserId(engine);
}

function closeModal() {
  if (activeModal?.backdrop) activeModal.backdrop.remove();
  activeModal = null;
}

function closePopovers() {
  if (swapCard) { swapCard.remove(); swapCard = null; }
  if (guestPopover) { guestPopover.remove(); guestPopover = null; }
}

function openModal(engine, { title, subtitle = '', icon = '', narrow = false, badge = HOST_EVENT_TEXT.labTag, body, footer }) {
  ensureStyles();
  closeModal();
  const backdrop = el('div', { class: 'hev-backdrop', 'data-hev-modal': '1' });
  const dialog = el('div', {
    class: `hev-dialog${narrow ? ' is-narrow' : ''}${isClassicUi(engine) ? ' is-classic' : ''}`,
    role: 'dialog',
    'aria-modal': 'true',
  });
  const head = el('div', { class: 'hev-head' }, [
    icon ? el('img', { src: icon, alt: '' }) : null,
    el('div', { class: 'hev-head-txt' }, [
      el('h2', {}, [
        el('span', { text: title }),
        badge ? el('span', { class: 'hev-badge', text: badge }) : null,
      ]),
      subtitle ? el('p', { text: subtitle }) : null,
    ]),
    el('button', { type: 'button', class: 'hev-close', 'aria-label': 'Close', text: '×', onclick: () => closeModal() }),
  ]);
  const bodyWrap = el('div', { class: 'hev-body' }, body);
  dialog.append(head, bodyWrap);
  if (footer) dialog.append(footer);
  backdrop.append(dialog);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
  document.body.append(backdrop);
  activeModal = { backdrop, dialog };
  return activeModal;
}

/* ------------------------------------------------------------------ */
/* Plan Window + Full Style Picker                                    */
/* ------------------------------------------------------------------ */

export function openHostEventPlan(engine, opts = {}) {
  if (!canHostNow(engine)) {
    engine?.toast?.("Host an Event is in Testers' Lab Beta (requires over 25 report points).", 3600);
    return;
  }
  const hostName = myPlayerName(engine);
  const seed = opts.draft || savedDraft || {};
  const state = {
    kind: seed.kind || 'birthday',
    title: seed.title || defaultEventTitle(seed.kind || 'birthday', hostName, seed.honoreeName || hostName),
    titleTouched: Boolean(seed.title),
    honoreeName: seed.honoreeName || hostName,
    message: seed.message || '',
    style: seed.style || EVENT_KIND_MAP[seed.kind || 'birthday'].defaultStyle,
    lengthMinutes: seed.lengthMinutes || 30,
    minGuests: seed.minGuests || 3,
    fillMinutes: seed.fillMinutes || 15,
    invite: seed.invite || 'everyone',
    decor: seed.decor || null,
    wide: seed.wide === true || seed.decor?.size === 'wide',
    solo: Boolean(opts.solo || !isMp(engine)),
    busy: false,
    error: '',
    existing: (!opts.solo && isMp(engine) && activeEv && !activeEv.solo && isHost(engine, activeEv) && ['prep', 'queued', 'gathering', 'running'].includes(activeEv.phase)) ? activeEv : null,
  };
  let closed = false;

  function rerender() {
    const styleObj = EVENT_STYLE_MAP[state.style] || EVENT_STYLE_MAP.birthday;
    const venue = EVENT_VENUES[styleObj.venue] || EVENT_VENUES.party_hall;
    const free = !state.solo && isAdmin(engine);
    const total = eventCost(state.style, state.lengthMinutes, { free });
    const balance = Math.max(0, Math.floor(Number(engine?.player?.currants ?? engine?.pc?.currants ?? 0)));

    const kindPills = el('div', { class: 'hev-pills' }, EVENT_KINDS.map((k) => el('button', {
      type: 'button',
      class: `hev-kind-btn${state.kind === k.id ? ' is-on' : ''}`,
      'data-hev-kind': k.id,
      onclick: () => {
        state.kind = k.id;
        state.style = k.defaultStyle;
        state.decor = null;
        if (!state.titleTouched) state.title = defaultEventTitle(k.id, hostName, state.honoreeName);
        rerender();
      },
    }, [el('img', { src: k.icon, alt: '' }), el('span', { text: k.label })])));

    const titleInput = el('input', {
      type: 'text',
      class: 'hev-input',
      maxlength: '40',
      value: state.title,
      'data-hev-title': '1',
      oninput: (e) => {
        state.title = e.target.value;
        state.titleTouched = true;
        titleCount.textContent = `${state.title.length} of 40`;
      },
    });
    const titleCount = el('small', { text: `${state.title.length} of 40` });

    const honoreeField = EVENT_KIND_MAP[state.kind]?.asksHonoree
      ? el('div', { class: 'hev-field' }, [
        el('div', { class: 'hev-label-row' }, [el('span', { text: 'Whose birthday?' })]),
        el('input', {
          type: 'text',
          class: 'hev-input',
          maxlength: '32',
          value: state.honoreeName,
          oninput: (e) => {
            state.honoreeName = e.target.value;
            if (!state.titleTouched) {
              state.title = defaultEventTitle(state.kind, hostName, state.honoreeName);
              titleInput.value = state.title;
              titleCount.textContent = `${state.title.length} of 40`;
            }
          },
        }),
      ])
      : null;

    const msgInput = el('input', {
      type: 'text',
      class: 'hev-input',
      maxlength: '140',
      placeholder: 'Cake at the long table. Bring a friend!',
      value: state.message,
      oninput: (e) => { state.message = e.target.value; },
    });

    const quickIds = ['birthday', 'disco', 'garden'];
    if (!quickIds.includes(state.style)) quickIds[2] = state.style;
    const styleStrip = el('div', { class: 'hev-style-strip' }, quickIds.map((sid) => {
      const s = EVENT_STYLE_MAP[sid];
      const v = EVENT_VENUES[s.venue];
      return el('button', {
        type: 'button',
        class: `hev-style-card${state.style === sid ? ' is-on' : ''}`,
        'data-hev-style': sid,
        onclick: () => { state.style = sid; state.decor = null; rerender(); },
      }, [
        el('div', { class: 'hev-style-thumb', style: `background:${s.accent}` }, [el('img', { src: s.thumb, alt: s.label })]),
        el('strong', { text: s.label }),
        el('small', { text: `${v.label} · up to ${v.capacity}` }),
      ]);
    }));

    // I1335: the Party Hall comes in two sizes, at one price.
    const sizePills = venue.id === 'party_hall' ? el('div', { class: 'hev-field' }, [
      el('div', { class: 'hev-label-row' }, [el('span', { text: 'Room size' })]),
      el('div', { class: 'hev-pills', role: 'group', 'aria-label': 'Room size' }, [false, true].map((wide) => el('button', {
        type: 'button',
        class: `hev-kind-btn${state.wide === wide ? ' is-on' : ''}`,
        'aria-pressed': String(state.wide === wide),
        'data-hev-size': wide ? 'wide' : 'usual',
        text: wide ? HOST_EVENT_TEXT.sizeWide : HOST_EVENT_TEXT.sizeUsual,
        onclick: () => {
          if (state.wide === wide) return;
          state.wide = wide;
          state.decor = null;
          rerender();
          document.querySelector(`[data-hev-size="${wide ? 'wide' : 'usual'}"]`)?.focus?.();
        },
      }))),
      el('small', { class: 'hev-size-note', text: HOST_EVENT_TEXT.sizeNote }),
    ]) : null;

    const lengthGrid = el('div', { class: 'hev-length-grid' }, EVENT_LENGTH_OPTIONS.map((mins) => {
      const c = eventCost(state.style, mins, { free });
      const lbl = mins >= 60 ? `${mins / 60} hour${mins > 60 ? 's' : ''}` : `${mins} min`;
      return el('button', {
        type: 'button',
        class: `hev-opt-btn${state.lengthMinutes === mins ? ' is-on' : ''}`,
        'data-hev-len': String(mins),
        onclick: () => { state.lengthMinutes = mins; rerender(); },
      }, [
        el('span', { text: lbl }),
        el('small', { text: free ? 'Free' : `${c.toLocaleString('en-US')} c` }),
      ]);
    }));

    const maxGuests = Math.min(EVENT_MIN_GUESTS_MAX, Math.max(1, venue.capacity - 1));
    state.minGuests = Math.max(EVENT_MIN_GUESTS_MIN, Math.min(maxGuests, state.minGuests));
    const guestStepper = el('div', { class: 'hev-stepper' }, [
      el('button', { type: 'button', text: '−', onclick: () => { state.minGuests = Math.max(1, state.minGuests - 1); rerender(); } }),
      el('strong', { text: String(state.minGuests) }),
      el('button', { type: 'button', text: '+', onclick: () => { state.minGuests = Math.min(maxGuests, state.minGuests + 1); rerender(); } }),
      el('span', { style: 'font-size:12px;color:#6e637a', text: 'not counting you' }),
    ]);

    const fillRow = el('div', { class: 'hev-pills' }, EVENT_FILL_OPTIONS.map((m) => el('button', {
      type: 'button',
      class: `hev-kind-btn${state.fillMinutes === m ? ' is-on' : ''}`,
      text: `${m} min`,
      onclick: () => { state.fillMinutes = m; rerender(); },
    })));

    const inviteCards = el('div', { class: 'hev-two' }, [
      el('button', {
        type: 'button',
        class: `hev-radio-card${state.invite === 'everyone' ? ' is-on' : ''}`,
        onclick: () => { state.invite = 'everyone'; rerender(); },
      }, [
        el('strong', { text: 'Everyone' }),
        el('small', { text: "A line on Global, a card in What's on, and a shareable link" }),
      ]),
      el('button', {
        type: 'button',
        class: `hev-radio-card${state.invite === 'link' ? ' is-on' : ''}`,
        onclick: () => { state.invite = 'link'; rerender(); },
      }, [
        el('strong', { text: 'Only people with the link' }),
        el('small', { text: 'Anybody you share the link with can come, tester or not' }),
      ]),
    ]);

    const leftCol = el('div', {}, [
      el('div', { class: 'hev-field' }, [
        el('div', { class: 'hev-label-row' }, [el('span', { text: 'What kind of event?' })]),
        kindPills,
      ]),
      el('div', { class: 'hev-field' }, [
        el('div', { class: 'hev-label-row' }, [el('span', { text: 'Name' }), titleCount]),
        titleInput,
      ]),
      honoreeField,
      el('div', { class: 'hev-field' }, [
        el('div', { class: 'hev-label-row' }, [el('span', { text: 'Message on the invite' }), el('small', { text: 'optional' })]),
        msgInput,
      ]),
      el('div', { class: 'hev-note', text: state.solo ? HOST_EVENT_TEXT.soloPracticeNote : HOST_EVENT_TEXT.unfilledNote }),
      state.error ? el('div', { class: 'hev-err', text: state.error }) : null,
    ]);

    const rightCol = el('div', {}, [
      el('div', { class: 'hev-field' }, [
        el('div', { class: 'hev-label-row' }, [
          el('span', { text: 'Style' }),
          el('button', { type: 'button', class: 'hev-link-btn', text: `See all ${EVENT_STYLES.length} styles`, onclick: () => openStylePicker(engine, state, rerender) }),
        ]),
        styleStrip,
      ]),
      sizePills,
      el('div', { class: 'hev-field' }, [
        el('div', { class: 'hev-label-row' }, [el('span', { text: 'How long?' }), venue.quoinVenue ? el('small', { text: 'Quoin venue (1.5x)' }) : null]),
        lengthGrid,
      ]),
      el('div', { class: 'hev-two' }, [
        el('div', { class: 'hev-field' }, [
          el('div', { class: 'hev-label-row' }, [el('span', { text: 'Guests needed to start' })]),
          guestStepper,
        ]),
        el('div', { class: 'hev-field' }, [
          el('div', { class: 'hev-label-row' }, [el('span', { text: 'Time to fill' })]),
          fillRow,
        ]),
      ]),
      el('div', { class: 'hev-field' }, [
        el('div', { class: 'hev-label-row' }, [el('span', { text: 'Start' })]),
        el('div', { class: 'hev-pills' }, [
          el('button', { type: 'button', class: 'hev-kind-btn is-on', text: 'As soon as it fills' }),
          el('button', { type: 'button', class: 'hev-kind-btn', disabled: true, text: 'At a set time · soon' }),
        ]),
      ]),
      el('div', { class: 'hev-field' }, [
        el('div', { class: 'hev-label-row' }, [el('span', { text: "Who's invited?" })]),
        inviteCards,
      ]),
    ]);

    const foot = el('div', { class: 'hev-foot' }, [
      el('div', { class: 'hev-foot-total', text: free ? 'Total: Free (Admin)' : `Total: ${total.toLocaleString('en-US')} currants · You have ${balance.toLocaleString('en-US')}` }),
      el('div', { class: 'hev-foot-actions' }, [
        el('button', { type: 'button', class: 'hev-btn', text: 'Cancel', onclick: () => closeModal() }),
        el('button', {
          type: 'button',
          class: 'hev-btn primary',
          disabled: state.busy || Boolean(state.existing),
          'data-hev-submit': '1',
          text: state.busy ? 'Setting up...' : state.solo ? 'Start practice & decorate room' : (free ? 'Get the room ready' : 'Pay and get the room ready'),
          onclick: async () => {
            const check = validateEventPlan(state, { free });
            if (!check.ok) { state.error = check.error; rerender(); return; }
            if (!free && balance < check.plan.cost) {
              state.error = `You need ${check.plan.cost.toLocaleString('en-US')} currants (you have ${balance.toLocaleString('en-US')}).`;
              rerender();
              return;
            }
            state.busy = true;
            state.error = '';
            rerender();
            try {
              if (state.solo) {
                startSoloPractice(engine, check.plan);
                closed = true;
                closeModal();
              } else {
                const res = await acct(engine).createHostEvent(check.plan);
                const ev = normalizeRemoteEvent(res.event);
                activeEv = ev;
                savedDraft = null;
                closed = true;
                closeModal();
                enterEventRoom(engine, ev);
              }
            } catch (err) {
              state.busy = false;
              state.error = String(err?.message || 'Could not create the event right now.');
              if (!state.solo && /active event/i.test(state.error)) {
                acct(engine).myHostEvent?.().then((mine) => {
                  if (!closed && mine?.active) {
                    state.existing = normalizeRemoteEvent(mine.active);
                    state.error = '';
                    rerender();
                  }
                }).catch(() => {});
              }
              rerender();
            }
          },
        }),
      ]),
    ]);

    const existingBanner = state.existing ? el('div', {
      'data-hev-active-banner': '1',
      style: 'display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;padding:12px 14px;border-radius:12px;background:#f3edff;border:1.5px solid #6b45b8;color:#2b2333',
    }, [
      el('div', {}, [
        el('div', { style: 'font-size:13.5px;font-weight:900', text: `You already have an active event: ${state.existing.title}` }),
        el('div', { style: 'font-size:12px;color:#5a4d6b;margin-top:2px', text: `Status: ${state.existing.phase}. Jump back in to decorate or invite guests, or cancel it to start a new one.` }),
      ]),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
        el('button', {
          type: 'button',
          class: 'hev-btn primary',
          'data-hev-return-room': '1',
          text: 'Return to room',
          onclick: () => {
            const ev = state.existing;
            closed = true;
            closeModal();
            enterEventRoom(engine, ev);
          },
        }),
        ['prep', 'queued', 'gathering'].includes(state.existing.phase) ? el('button', {
          type: 'button',
          class: 'hev-btn danger',
          'data-hev-cancel-existing': '1',
          disabled: state.busy,
          text: 'Cancel event',
          onclick: async () => {
            state.busy = true;
            rerender();
            try {
              const res = await acct(engine).cancelHostEvent(state.existing.id);
              const back = Number(res?.refunded || 0);
              if (activeEv?.id === state.existing.id) activeEv = null;
              state.existing = null;
              state.error = '';
              engine.toast?.(back > 0 ? `Event cancelled. Your ${back.toLocaleString('en-US')} currants are back.` : 'Event cancelled.', 3600);
            } catch (e) {
              state.error = String(e?.message || 'Could not cancel that event right now.');
            }
            state.busy = false;
            rerender();
          },
        }) : null,
      ]),
    ]) : null;

    openModal(engine, {
      title: HOST_EVENT_TEXT.planTitle,
      subtitle: HOST_EVENT_TEXT.planLead,
      icon: 'assets/sprites/icons/party_pack_mazzala_gala@3x.webp',
      body: el('div', {}, [
        existingBanner,
        el('div', { class: 'hev-plan-grid' }, [leftCol, rightCol]),
      ]),
      footer: foot,
    });
  }

  rerender();

  if (!state.solo && !state.existing) {
    acct(engine).myHostEvent?.().then((mine) => {
      if (!closed && activeModal && mine?.active) {
        state.existing = normalizeRemoteEvent(mine.active);
        rerender();
      }
    }).catch(() => {});
  }
}

function openStylePicker(engine, state, onBack) {
  let picked = state.style;
  function draw() {
    const cards = EVENT_STYLES.map((s) => {
      const v = EVENT_VENUES[s.venue];
      return el('button', {
        type: 'button',
        class: `hev-style-card${picked === s.id ? ' is-on' : ''}`,
        onclick: () => { picked = s.id; draw(); },
      }, [
        el('div', { class: 'hev-style-thumb', style: `background:${s.accent}` }, [el('img', { src: s.thumb, alt: s.label })]),
        el('strong', { text: s.label }),
        el('small', { text: `${v.label} · up to ${v.capacity}${v.quoinVenue ? ' · 1.5x' : ''}` }),
        el('small', { style: 'margin-top:3px;line-height:1.3', text: s.summary }),
      ]);
    });
    openModal(engine, {
      title: 'Choose a room style',
      subtitle: 'Six rooms you can decorate all over, and eight larger party places for a big crowd.',
      icon: EVENT_STYLE_MAP[picked]?.thumb,
      body: el('div', { class: 'hev-all-styles' }, cards),
      footer: el('div', { class: 'hev-foot' }, [
        el('div', { class: 'hev-foot-total', text: `${EVENT_STYLE_MAP[picked]?.label || ''} · ${EVENT_VENUES[EVENT_STYLE_MAP[picked]?.venue]?.label || ''}` }),
        el('div', { class: 'hev-foot-actions' }, [
          el('button', { type: 'button', class: 'hev-btn', text: 'Back', onclick: () => onBack() }),
          el('button', {
            type: 'button',
            class: 'hev-btn primary',
            text: 'Use this style',
            onclick: () => {
              state.style = picked;
              state.decor = null;
              onBack();
            },
          }),
        ]),
      ]),
    });
  }
  draw();
}

/* ------------------------------------------------------------------ */
/* Event State Normalization & Solo Practice                          */
/* ------------------------------------------------------------------ */

const sameRadio = (a, b) => Boolean(a && b) && a.on === b.on && a.pick === b.pick && a.at === b.at && a.locked === b.locked && a.lockedBy === b.lockedBy;

function clampDecorX(x, ev, pieceDef = null) {
  const limit = decorXLimit(ev, pieceDef);
  return Math.max(-limit, Math.min(limit, Math.round(Number(x) || 0)));
}

const LIVE_EVENT_PHASES = new Set(['prep', 'queued', 'gathering', 'running']);

/**
 * Event times arrive two ways: milliseconds from the realtime server, or a
 * 'Y-m-d H:i:s' UTC string from the site's events/code view (#1508).
 * 0 when unknown.
 */
function eventTimeMs(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : 0;
  const s = String(v).trim();
  if (/^\d+$/.test(s)) return Number(s);
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(s);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : 0;
}

/**
 * #1508: an invite card (site view, chat card or #event= link) can outlive its
 * event. Over when the phase says so, or the running clock or fill window has
 * already run out.
 */
function eventCardEnded(card, now = Date.now()) {
  if (!card) return true;
  if (card.expired === true) return true;
  const phase = String(card.phase || '');
  if (phase && !LIVE_EVENT_PHASES.has(phase)) return true;
  if (phase === 'running') {
    const end = eventTimeMs(card.endsAt);
    return end > 0 && end <= now;
  }
  if (phase === 'gathering') {
    const fill = eventTimeMs(card.fillUntil);
    return fill > 0 && fill <= now;
  }
  return false;
}

function normalizeRemoteEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const styleId = EVENT_STYLE_MAP[raw.style] ? raw.style : 'birthday';
  const style = EVENT_STYLE_MAP[styleId];
  const venue = EVENT_VENUES[raw.venue] ? raw.venue : style.venue;
  const rawRadio = normalizeRadio(raw.radio);
  const radio = rawRadio.at && !rawRadio.now ? { ...rawRadio, now: Date.now() } : rawRadio;
  return {
    id: Number(raw.id || 0),
    code: String(raw.code || '').toUpperCase(),
    street: String(raw.street || ''),
    hostId: Number(raw.hostId || 0),
    hostName: String(raw.hostName || 'Glitch'),
    honoreeName: String(raw.honoreeName || ''),
    kind: String(raw.kind || 'together'),
    title: String(raw.title || 'Event'),
    message: String(raw.message || ''),
    style: styleId,
    venue,
    capacity: Number(raw.capacity || EVENT_VENUES[venue]?.capacity || 30),
    minGuests: Number(raw.minGuests || raw.need || 3),
    lengthSeconds: Number(raw.lengthSeconds || 1800),
    addedSeconds: Number(raw.addedSeconds || 0),
    fillSeconds: Number(raw.fillSeconds || 900),
    invite: raw.invite === 'link' ? 'link' : 'everyone',
    phase: String(raw.phase || 'prep'),
    cost: Number(raw.cost || 0),
    cohostId: Number(raw.cohostId || 0),
    guests: Array.isArray(raw.guests) ? raw.guests : [],
    coming: Array.isArray(raw.coming) ? raw.coming : [],
    decor: normalizeEventDecor(raw.decor, styleId),
    prepUntil: eventTimeMs(raw.prepUntil) || (Date.now() + EVENT_PREP_HOLD_MS),
    fillUntil: eventTimeMs(raw.fillUntil),
    startedAt: eventTimeMs(raw.startedAt),
    endsAt: eventTimeMs(raw.endsAt),
    radio,
    solo: Boolean(raw.solo),
  };
}

function startSoloPractice(engine, plan) {
  if (engine?.pc && plan.cost > 0) {
    engine.pc.currants = Math.max(0, Number(engine.pc.currants || 0) - plan.cost);
    noteCurrants(engine.pc, -plan.cost, 'game', { l: 'Hosted an event' });
  }
  const now = Date.now();
  activeEv = normalizeRemoteEvent({
    id: Math.floor(now / 1000),
    code: 'SOLO' + String(now).slice(-4),
    street: `PARTY_EV_SOLO_${String(now).slice(-6)}`,
    hostId: myUserId(engine),
    hostName: myPlayerName(engine),
    honoreeName: plan.honoreeName,
    kind: plan.kind,
    title: plan.title,
    message: plan.message,
    style: plan.style,
    venue: plan.venue,
    capacity: plan.capacity,
    minGuests: plan.minGuests,
    lengthSeconds: plan.lengthMinutes * 60,
    fillSeconds: plan.fillMinutes * 60,
    invite: plan.invite,
    phase: 'prep',
    cost: plan.cost,
    decor: plan.decor,
    prepUntil: now + EVENT_PREP_HOLD_MS,
    guests: [{ id: myUserId(engine), name: myPlayerName(engine), host: true }],
    coming: [],
    solo: true,
  });
  undoStack = [];
  redoStack = [];
  enterEventRoom(engine, activeEv);
}

/* ------------------------------------------------------------------ */
/* Entering / Leaving Event Rooms                                     */
/* ------------------------------------------------------------------ */

function rememberReturn(engine) {
  if (here(engine) || !engine?.streetTsid) return;
  returnTo = {
    tsid: engine.streetTsid,
    x: Math.round(engine.player?.x || 0),
    y: Math.round(engine.player?.y || 0),
  };
}

export async function enterEventRoom(engine, ev) {
  if (!ev) return;
  activeEv = ev;
  rememberReturn(engine);
  const venue = EVENT_VENUES[ev.venue] || EVENT_VENUES.party_hall;
  const ours = venue.id === 'staff_room' || venue.id === 'party_hall' ? eventRoom(ev) : null;
  const b = ours ? ours.bounds : PARTY_SPACES[venue.id]?.bounds || { l: 0, t: 0 };
  const arrive = ours ? ours.arrive : PARTY_SPACES[venue.id]?.exit || { x: 0, y: -120 };
  let pending = null;
  if (isMp(engine) && !ev.solo) {
    if (rtSend(engine, 'event_enter', { id: ev.id, code: ev.code }) !== false) {
      pending = { ev, arrived: false, refused: false };
      pendingEnter = pending;
    }
  }
  const entered = await engine.enter?.(venue.streetTsid, {
    spawnX: arrive.x - b.l,
    spawnY: arrive.y - b.t,
    bypassFeatureGates: true,
    teleport: true,
  });
  if (entered === false) {
    if (pendingEnter === pending) pendingEnter = null;
    if (engine.instanceHold === HOLD) engine.instanceHold = null;
    return false;
  }
  if (pending) {
    pending.arrived = true;
    // The server said no while the page was still on its way in: go back out.
    if (pending.refused) {
      leaveEventRoom(engine, 'refused');
      return false;
    }
  }
  return true;
}

/**
 * #1508: the page moves into the room before the server answers event_enter.
 * When the answer is a refusal (event over, kicked, not open yet), drop the
 * event and take the player back where they came from, the way an end does.
 */
function handleEnterRefused(engine) {
  const p = pendingEnter;
  pendingEnter = null;
  if (!p) return;
  p.refused = true;
  if (activeEv === p.ev) {
    activeEv = null;
    closePopovers();
    hideTray();
    renderHud(engine);
  }
  if (!p.arrived) return; // enterEventRoom leaves once the page lands
  const venue = EVENT_VENUES[p.ev.venue] || EVENT_VENUES.party_hall;
  if (engine?.streetTsid === venue.streetTsid) leaveEventRoom(engine, 'refused');
}

async function leaveEventRoom(engine, why = 'left') {
  if (leaving) return;
  leaving = true;
  pendingEnter = null;
  closePopovers();
  hideTray();
  if (activeEv && isMp(engine) && !activeEv.solo) {
    rtSend(engine, 'event_leave', { id: activeEv.id });
  }
  if (engine.instanceHold === HOLD) engine.instanceHold = null;
  const back = returnTo || INTERROGATION_FALLBACK;
  const spot = Number.isFinite(back.x) && Number.isFinite(back.y) ? { spawnX: back.x, spawnY: back.y } : {};
  let arrived = await engine.enter?.(back.tsid, { ...spot, bypassFeatureGates: true, teleport: true });
  if (arrived === false && back.tsid !== INTERROGATION_FALLBACK.tsid) {
    arrived = await engine.enter?.(INTERROGATION_FALLBACK.tsid, { bypassFeatureGates: true, teleport: true });
  }
  setTimeout(() => { leaving = false; }, 500);
  if (arrived === false) return false;
  if (why === 'left') engine.toast?.('Left the event. You can come right back while it is running.', 3200);
}

/* ------------------------------------------------------------------ */
/* Room Shell, CC0 Decor Rendering & Prep Slot Swapper                */
/* ------------------------------------------------------------------ */

function eventTakenRecord(ev) {
  const scope = eventRefreshmentScope(ev);
  let rec = takenRefreshments.get(scope);
  if (!rec) {
    // Drop only events that are surely over: never this one, never by count.
    const now = Date.now();
    for (const [id, other] of takenRefreshments) {
      if (other.keys.size && refreshmentRecordOver(other, now)) takenRefreshments.delete(id);
    }
    rec = { keys: new Set(), at: 0, startedAt: 0 };
    takenRefreshments.set(scope, rec);
  }
  const started = Number(ev?.startedAt) || 0;
  if (started > rec.startedAt) rec.startedAt = started;
  return rec;
}

function eventTakenSet(ev) {
  return eventTakenRecord(ev).keys;
}

function clearDecorPlatforms(engine) {
  const plats = engine?.platforms;
  if (!Array.isArray(plats)) return;
  for (let i = plats.length - 1; i >= 0; i -= 1) {
    if (String(plats[i]?.id || '').startsWith(DECOR_PLAT_PREFIX)) plats.splice(i, 1);
  }
}

function decorPlatformsFor(def, row, pos, idx) {
  if (!def || def.slot !== 'table') return [];
  const rows = def.plats
    || (def.furClass && def.furId && FURNITURE_PLATS[def.furClass]?.upgrades?.[def.furId])
    || (def.id === 'show_stage' ? [[-88, -64, -49, -59, -1], [-49, -59, 50, -60, -1], [50, -60, 85, -65, -1]] : null);
  if (!Array.isArray(rows) || !rows.length) return [];
  const scale = Number(def.platScale) || SHOW_STAGE_SCALE;
  const dir = row?.flip && !def.isSign ? -1 : 1;
  return rows.map(([ax1, ay1, ax2, ay2, itemPerm = -1], i) => {
    let x1 = Math.round(pos.x + ax1 * scale * dir);
    let y1 = Math.round(pos.y + ay1 * scale);
    let x2 = Math.round(pos.x + ax2 * scale * dir);
    let y2 = Math.round(pos.y + ay2 * scale);
    if (x1 > x2) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    const ip = itemPerm === -1 ? -1 : 0;
    return {
      id: `${DECOR_PLAT_PREFIX}${idx}_${i}`,
      x1,
      y1,
      x2,
      y2,
      pcPerm: -1,
      pc_perm: -1,
      itemPerm: ip,
      item_perm: ip,
      reachOpen: true,
    };
  });
}

function clearRoomViews(engine, { keepPopovers = false } = {}) {
  clearDecorPlatforms(engine);
  if (roomLayer) {
    roomLayer.parent?.removeChild(roomLayer);
    roomLayer.destroy?.({ children: true });
    roomLayer = null;
  }
  discoLight = null;
  decorSprites = [];
  slotOverlays = [];
  if (atmTarget) { engine?.unregister?.(atmTarget); atmTarget = null; }
  if (doorTarget) { engine?.unregister?.(doorTarget); doorTarget = null; }
  for (const t of gameTargets) engine?.unregister?.(t);
  gameTargets = [];
  for (const t of refreshmentTargets) engine?.unregister?.(t);
  refreshmentTargets = [];
  for (const g of practiceGuests) {
    if (g.target) engine?.unregister?.(g.target);
    g.view?.parent?.removeChild(g.view);
  }
  practiceGuests = [];
  if (!keepPopovers) closePopovers();
}

function piecePosition(pieceDef, row, ev) {
  const venueId = ev.venue;
  const { bounds: b, floorY } = eventRoom(ev);
  const sx = row.x - b.l;
  const floorSY = floorY - b.t;
  const ceilingTopSY = venueId === 'staff_room' ? floorSY - 540 : floorSY - 430;
  switch (row.slot) {
    case 'ceiling_center':
    case 'ceiling_side':
      return { x: sx, y: ceilingTopSY, anchorY: 0, z: 40 };
    case 'banner':
      return { x: sx, y: floorSY - 320, anchorY: 0.5, z: 18 };
    case 'wall':
      return { x: sx, y: floorSY - 210, anchorY: 0.5, z: 22 };
    case 'floor':
      return { x: sx, y: pieceDef.isRug ? floorSY + 10 : floorSY, anchorY: 1, z: pieceDef.isRug ? 12 : 30 };
    case 'table':
      return { x: sx, y: floorSY, anchorY: 1, z: 26 };
    case 'tabletop':
      return { x: sx, y: floorSY - 84, anchorY: 1, z: 32 };
    case 'seat':
      return { x: sx, y: floorSY + 2, anchorY: 1, z: 28 };
    case 'game':
      return { x: sx, y: floorSY, anchorY: 1, z: 34 };
    default:
      return { x: sx, y: floorSY, anchorY: 1, z: 25 };
  }
}

function drawRoomShell(engine, PIXI, ev) {
  const venueId = ev.venue;
  const room = eventRoom(ev);
  const b = room.bounds;
  const W = b.r - b.l;
  const H = b.b - b.t;
  const floorY = room.floorY - b.t;

  const bg = new PIXI.Graphics();
  bg.zIndex = 1;
  if (venueId === 'party_hall') {
    const sw = ev.decor?.swatches || { wall: 'cream_stripes', floor: 'oak_planks', ceiling: 'warm_plaster' };
    const wallMeta = EVENT_HALL_SWATCHES.wall.find((s) => s.id === sw.wall) || EVENT_HALL_SWATCHES.wall[1];
    const floorMeta = EVENT_HALL_SWATCHES.floor.find((s) => s.id === sw.floor) || EVENT_HALL_SWATCHES.floor[2];
    const ceilMeta = EVENT_HALL_SWATCHES.ceiling.find((s) => s.id === sw.ceiling) || EVENT_HALL_SWATCHES.ceiling[1];

    const wallTop = floorY - 435;
    bg.rect(0, 0, W, H).fill({ color: 0x0c0f16, alpha: 1 });
    bg.rect(44, wallTop - 48, W - 88, 52).fill({ color: ceilMeta.color, alpha: 1 });
    bg.rect(44, wallTop, W - 88, floorY - wallTop).fill({ color: wallMeta.color, alpha: 1 });
    for (let x = 44; x < W - 44; x += 150) {
      bg.rect(x, wallTop, Math.min(74, W - 44 - x), floorY - wallTop).fill({ color: wallMeta.accent, alpha: 0.42 });
    }
    bg.rect(44, floorY - 22, W - 88, 22).fill({ color: 0x2a201b, alpha: 0.65 });
    bg.rect(44, floorY, W - 88, 74).fill({ color: floorMeta.color, alpha: 1 });
    for (let x = 44; x < W - 44; x += 90) {
      bg.rect(x, floorY, 2, 74).fill({ color: floorMeta.plank, alpha: 0.5 });
    }
    bg.rect(44, wallTop - 48, W - 88, floorY - wallTop + 122).stroke({ color: 0x3b2c22, width: 12, alpha: 1 });
  } else if (venueId === 'staff_room') {
    bg.rect(24, floorY - 480, W - 48, 480).fill({ color: 0x1b1524, alpha: 0.85 });
    bg.rect(24, floorY, W - 48, 66).fill({ color: 0x2d211b, alpha: 1 });
    bg.ellipse(W / 2, floorY - 220, 340, 220).fill({ color: 0xffd280, alpha: 0.08 });
  }
  roomLayer.addChild(bg);
  // The door out, on the wall just drawn: it covers the street's own picture of it.
  if (venueId === 'party_hall' || venueId === 'staff_room') {
    const door = new PIXI.Sprite(textureFromUrl(`assets/decos/groddle/${EVENT_DOOR.sprite}.webp`));
    anchorBottomCentre(door, 'deco');
    door.width = EVENT_DOOR.w;
    door.height = EVENT_DOOR.h;
    door.x = EVENT_DOOR.x;
    door.y = floorY - EVENT_DOOR.lift;
    door.zIndex = 2;
    door.eventMode = 'none';
    door.label = 'host-event-door';
    roomLayer.addChild(door);
  }
  if (venueId === 'party_hall' && ev.decor?.swatches?.floor === 'meadow_grass') drawHallGrass(engine, PIXI, W, floorY);
}

/** Tiny Speck's own tufts (CC0). */
const HALL_GRASS = ['grass_firy2', 'grass_firy5', 'grass_firy7'];

/**
 * I1335: the garden floor's grass, along the wall and over the lawn. A drawing only: nothing to click or stand on. The
 * same every time (its own seed), and half as thick on phones and old computers.
 */
function drawHallGrass(engine, PIXI, W, floorY) {
  const thin = engine?.canvas?.dataset?.liteMemory === '1' ? 2 : 1;
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lawn = new PIXI.Graphics();
  lawn.zIndex = 2;
  for (let x = 150; x < W - 150; x += 70 + r() * 60) {
    lawn.ellipse(x, floorY + 22 + r() * 36, 40 + r() * 60, 5 + r() * 5).fill({ color: r() < 0.5 ? 0x7fa04a : 0x4a6a2c, alpha: 0.5 });
  }
  roomLayer.addChild(lawn);
  const grass = new PIXI.Container();
  grass.zIndex = 3;
  grass.eventMode = 'none';
  const put = (x, y, h) => {
    const tex = textureFromUrl(`assets/decos/groddle/${HALL_GRASS[Math.floor(r() * HALL_GRASS.length)]}.webp`);
    const sp = new PIXI.Sprite(tex);
    const flip = r() < 0.5 ? -1 : 1;
    const size = () => {
      if (sp.destroyed || !sp.scale) return;
      const k = h / (tex.height || 80);
      sp.scale.set(k * flip, k);
    };
    anchorBottomCentre(sp, 'deco');
    sp.x = x;
    sp.y = y;
    size();
    if ((tex.width || 0) <= 2) onLoaded(tex, size, { owner: sp });
    grass.addChild(sp);
  };
  for (let x = 72; x < W - 72; x += (15 + r() * 13) * thin) put(x, floorY + 7, 17 + r() * 17);
  for (let x = 72; x < W - 72; x += (34 + r() * 40) * thin) put(x, floorY + 28 + r() * 36, 13 + r() * 13);
  roomLayer.addChild(grass);
}

function makeRoomHitbox(engine, PIXI, { classId, label, subtitle, x, y, w, h, state = null }) {
  const box = new PIXI.Container();
  box.x = x;
  box.y = y;
  box.zIndex = 48;
  box._worldHitW = w;
  box._worldHitH = h;
  box.hitArea = new PIXI.Rectangle(-w / 2, -h, w, h);
  box.eventMode = 'static';
  box.cursor = 'pointer';
  roomLayer.addChild(box);
  return engine.register?.({
    classId,
    featureId: HOST_EVENT_FEATURE_ID,
    label,
    subtitle,
    sprite: box,
    ...(state ? { state } : {}),
  }) || null;
}

function fitEventSprite(sp, tex, maxW, maxH, flip = false) {
  const apply = () => {
    if (sp.destroyed || !sp.scale) return;
    const nw = tex.width || 0;
    const nh = tex.height || 0;
    if (nw > 2 && nh > 2) {
      const s = Math.min(maxW / nw, maxH / nh);
      sp.scale.set(flip ? -s : s, s);
    } else {
      sp.width = maxW;
      sp.height = maxH;
      if (flip && sp.scale.x > 0) sp.scale.x = -sp.scale.x;
    }
  };
  apply();
  if ((tex.width || 0) <= 2) {
    onLoaded(tex, apply, { owner: sp });
  }
}

/** How far down the Disco Ball's picture its ball's middle is (the chain is above it). */
const DISCO_BALL_MIDDLE = 0.714;

/** I1312, I1362: the ball's spots of light over the wall and floor drawRoomShell drew, behind every piece and person. */
function lightDisco(engine, PIXI, ev, x, y) {
  if (discoLight || (ev.venue !== 'party_hall' && ev.venue !== 'staff_room')) return;
  const { bounds: b, floorY } = eventRoom(ev);
  const W = b.r - b.l;
  const floor = floorY - b.t;
  const hall = ev.venue === 'party_hall';
  const side = hall ? 50 : 24;
  const room = { x, y, l: side, r: W - side, top: floor - (hall ? 435 : 480), floor, bottom: floor + (hall ? 74 : 66) };
  const light = createDiscoLight(PIXI, room, { lite: engine?.canvas?.dataset?.liteMemory === '1' });
  if (!light) return;
  light.view.zIndex = 5;
  light.tick(0, { still: reducedMotion() });
  roomLayer.addChild(light.view);
  discoLight = light;
}

/** A piece's box while the room is made ready, from its holder: what is drawn round it and what a press takes hold of. */
function handleRect(def, pos) {
  const top = pos.anchorY === 0 ? 0 : pos.anchorY === 0.5 ? -def.h / 2 : -def.h;
  return { x: -def.w / 2 - 6, y: top - 4, w: def.w + 12, h: def.h + 8 };
}

/* I1318: drag a piece left or right along its own height. */

const mayDrag = (engine) => Boolean(activeEv && activeEv.phase === 'prep' && prepEditing && here(engine) && isHost(engine) && !activeModal && slotOverlays.length);

/** A pointer's place in the room's px (features/group-hall-social-feature.js hallWorldPoint). */
function roomPoint(engine, e) {
  const rect = engine?.canvas?.getBoundingClientRect?.();
  if (!rect?.width || !engine.entityLayer?.toLocal || !engine.PIXI?.Point) return null;
  const k = (engine.camera?.w || 960) / rect.width;
  const p = engine.entityLayer.toLocal(new engine.PIXI.Point((e.clientX - rect.left) * k, (e.clientY - rect.top) * k));
  return { x: p.x, y: p.y };
}

/** The piece in hand is still the one that was taken hold of (the server's word may have changed the room meanwhile). */
function draggedRow() {
  const row = dragged && activeEv?.decor?.pieces?.[dragged.idx];
  return row && row.slot === dragged.slot && row.piece === dragged.piece ? row : null;
}

/** Draw the piece in hand where it is, and a dashed outline where it was. */
function showDragged(engine) {
  const row = draggedRow();
  const item = row && decorSprites.find((d) => d.idx === dragged.idx);
  if (!item || !roomLayer) return;
  item.holder.x = item.baseX + dragged.x - row.x;
  item.holder.alpha = 0.92;
  item.holder.cursor = 'grabbing';
  if (dragged.outline && !dragged.outline.destroyed) return;
  const PIXI = engine?.PIXI || globalThis.PIXI;
  const r = handleRect(item.def, piecePosition(item.def, row, activeEv));
  const g = new PIXI.Graphics();
  const dash = (x1, y1, x2, y2) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    for (let d = 0; d < len; d += 16) {
      const e = Math.min(len, d + 9);
      g.moveTo(x1 + ((x2 - x1) * d) / len, y1 + ((y2 - y1) * d) / len).lineTo(x1 + ((x2 - x1) * e) / len, y1 + ((y2 - y1) * e) / len);
    }
  };
  dash(r.x, r.y, r.x + r.w, r.y);
  dash(r.x + r.w, r.y, r.x + r.w, r.y + r.h);
  dash(r.x + r.w, r.y + r.h, r.x, r.y + r.h);
  dash(r.x, r.y + r.h, r.x, r.y);
  g.stroke({ color: 0xffe8a3, width: 2.5, alpha: 0.95 });
  g.x = item.baseX;
  g.y = item.holder.y;
  g.zIndex = 47;
  roomLayer.addChild(g);
  dragged.outline = g;
}

function bindDecorDrag(engine) {
  if (decorDrag || typeof document === 'undefined') return;
  const root = document.getElementById('game-root') || document.body;
  if (!root?.addEventListener || typeof window === 'undefined') return;
  const at = (dx) => {
    const row = draggedRow();
    return clampDecorX((row?.x || 0) + dx, activeEv, row ? EVENT_PIECES[row.piece] : null);
  };
  decorDrag = bindEventDrag(root, {
    active: () => mayDrag(engine) && (!dragged || Boolean(draggedRow())),
    boxes: () => slotOverlays,
    point: (e) => roomPoint(engine, e),
    start(idx) {
      const row = activeEv.decor.pieces[idx];
      closePopovers();
      selectedIdx = -1;
      dragged = { idx, slot: row.slot, piece: row.piece, x: row.x, outline: null };
      showDragged(engine);
    },
    move(idx, dx) {
      if (!dragged) return;
      dragged.x = at(dx);
      showDragged(engine);
    },
    drop(idx, dx) {
      const row = draggedRow();
      const x = at(dx);
      dragged = null;
      if (!row || x === row.x) return drawRoomDecor(engine);
      pushUndo();
      row.x = x;
      return commitDecor(engine);
    },
    cancel() {
      dragged = null;
      if (activeEv && here(engine)) drawRoomDecor(engine);
    },
    click(idx) {
      if (!activeEv?.decor?.pieces?.[idx]) return;
      selectedIdx = idx;
      drawRoomDecor(engine, { keepPopovers: true });
      openSwapCard(engine, idx);
    },
  });
}

function drawRoomDecor(engine, { keepPopovers = false } = {}) {
  const PIXI = engine?.PIXI || globalThis.PIXI;
  const parent = engine?.entityLayer;
  if (!PIXI || !parent || !activeEv || !here(engine)) return;
  clearRoomViews(engine, { keepPopovers });

  roomLayer = new PIXI.Container();
  roomLayer.sortableChildren = true;
  roomLayer.zIndex = 2;
  parent.addChild(roomLayer);

  const ev = activeEv;
  const venueId = ev.venue;
  if (venueId === 'staff_room' || venueId === 'party_hall') {
    drawRoomShell(engine, PIXI, ev);
  }

  const { bounds: b, floorY: roomFloorY } = eventRoom(ev);
  const floorY = roomFloorY - b.t;
  const prepMode = ev.phase === 'prep' && isHost(engine, ev);
  const showHandles = prepMode && prepEditing;

  // Draw all decor pieces
  const pieces = ev.decor?.pieces || [];
  const decorPlats = [];
  pieces.forEach((row, idx) => {
    const def = EVENT_PIECES[row.piece];
    if (!def) return;
    if (def.isGame === 'radio' && !showHandles) return;

    const pos = piecePosition(def, row, ev);
    const holder = new PIXI.Container();
    holder.x = pos.x;
    holder.y = pos.y;
    holder.zIndex = pos.z;

    if (def.isSign) {
      const tex = textureFromUrl(def.art);
      const sp = new PIXI.Sprite(tex);
      sp.anchor.set(0.5, 0.5);
      fitEventSprite(sp, tex, def.w, def.h);
      holder.addChild(sp);
      const txt = new PIXI.Text({
        text: ev.title || 'Event',
        style: {
          fontFamily: WORLD_FONT_FAMILY,
          fontSize: 28,
          fontWeight: '900',
          fill: '#fff6d8',
          stroke: { color: '#3a2212', width: 5 },
          align: 'center',
        },
      });
      txt.anchor.set(0.5, 0.5);
      txt.y = -4;
      holder.addChild(txt);
      if (ev.message) {
        const sub = new PIXI.Text({
          text: ev.message,
          style: {
            fontFamily: WORLD_FONT_FAMILY,
            fontSize: 15,
            fontWeight: '700',
            fill: '#f4e8ff',
            stroke: { color: '#160f24', width: 4 },
            align: 'center',
          },
        });
        sub.anchor.set(0.5, 0);
        sub.y = def.h / 2 + 6;
        holder.addChild(sub);
      }
    } else {
      const tex = textureFromUrl(def.art);
      const sp = new PIXI.Sprite(tex);
      sp.anchor.set(0.5, pos.anchorY);
      fitEventSprite(sp, tex, def.w, def.h, Boolean(row.flip && !def.isSign));
      holder.addChild(sp);
      if (def.id === 'disco_ball') {
        // Its own turning pictures (the homes feature's tick plays every loop; the still under reduced motion and lite graphics).
        attachFurnitureAnim(PIXI, holder, sp, def.furClass, def.furId);
        // The host sees a plain room while the decor boxes are up; it lights once they are hidden or the invites are out.
        if (!showHandles) lightDisco(engine, PIXI, ev, pos.x, pos.y + def.h * DISCO_BALL_MIDDLE);
      }
    }

    if (showHandles) {
      const box = new PIXI.Graphics();
      const r = handleRect(def, pos);
      const isSel = idx === selectedIdx;
      box.roundRect(r.x, r.y, r.w, r.h, 10)
        .fill({ color: 0xffd97a, alpha: isSel ? 0.14 : 0.04 })
        .stroke({ color: isSel ? 0xffd97a : 0xffe8a3, width: isSel ? 3 : 2, alpha: isSel ? 0.98 : 0.65 });
      holder.addChild(box);
      holder.eventMode = 'static';
      holder.cursor = 'grab';
      // A press goes to js/host-event-drag.js (bindDecorDrag): a click opens the swap window, a drag moves the piece.
      slotOverlays.push({ idx, x: pos.x + r.x, y: pos.y + r.y, w: r.w, h: r.h, z: pos.z });
    }

    roomLayer.addChild(holder);
    decorSprites.push({ holder, def, row, idx, baseX: pos.x });

    const plats = decorPlatformsFor(def, row, pos, idx);
    if (plats.length) decorPlats.push(...plats);

    if (!showHandles && (def.isGame === 'race' || def.isGame === 'crowns')) {
      const gt = makeRoomHitbox(engine, PIXI, {
        classId: GAME_CLASS,
        label: def.label,
        subtitle: def.desc,
        x: pos.x,
        y: pos.y,
        w: def.w,
        h: def.h,
        state: { game: def.isGame },
      });
      if (gt) gameTargets.push(gt);
    }

    if (!showHandles && def.refreshment) {
      const taken = eventTakenSet(ev).has(eventRefreshmentKey(ev, row, idx));
      const sub = taken
        ? HOST_EVENT_TEXT.refreshmentEnjoyed
        : (ev.phase === 'gathering' || ev.phase === 'running')
          ? HOST_EVENT_TEXT.refreshmentSub
          : HOST_EVENT_TEXT.refreshmentSubPrep;
      const rt = makeRoomHitbox(engine, PIXI, {
        classId: REFRESHMENT_CLASS,
        label: def.label,
        subtitle: sub,
        x: pos.x,
        y: pos.y,
        w: Math.max(48, def.w),
        h: Math.max(48, def.h),
        state: { piece: row.piece, idx, row: { ...row } },
      });
      if (rt) refreshmentTargets.push(rt);
    }
  });

  // Exit door target
  if (decorPlats.length && Array.isArray(engine?.platforms)) {
    engine.platforms.push(...decorPlats);
  }
  const doorX = EVENT_DOOR.x;
  doorTarget = makeRoomHitbox(engine, PIXI, {
    classId: DOOR_CLASS,
    label: 'Exit Door',
    subtitle: 'Leave event',
    x: doorX,
    y: floorY,
    w: 112,
    h: 222,
  });

  // Party ATM near the door (for Staff Room & Party Hall)
  if (venueId === 'staff_room' || venueId === 'party_hall') {
    const atmX = doorX + 128;
    const atmSp = new PIXI.Sprite(textureFromUrl('assets/sprites/parties/party_atm@3x.webp'));
    anchorBottomCentre(atmSp, 'deco');
    atmSp.width = 90;
    atmSp.height = 126;
    atmSp.x = atmX;
    atmSp.y = floorY;
    atmSp.zIndex = 36;
    roomLayer.addChild(atmSp);
    atmTarget = makeRoomHitbox(engine, PIXI, {
      classId: ATM_CLASS,
      label: HOST_EVENT_TEXT.atmTitle,
      subtitle: ev.phase === 'running' ? 'Extend the party timer' : 'Opens once the party starts',
      x: atmX,
      y: floorY,
      w: 90,
      h: 126,
    });
  }

  if (ev.solo && (ev.phase === 'gathering' || ev.phase === 'running')) {
    spawnSoloPracticeGuests(engine, PIXI, floorY, b);
  }

  if (showHandles) bindDecorDrag(engine);
  if (dragged) showDragged(engine); // The room was drawn again (a word from the server) with a piece in hand.

  if (keepPopovers && swapCard) {
    const selRow = ev.decor?.pieces?.[selectedIdx];
    if (!showHandles || !selRow) {
      selectedIdx = -1;
      swapCard.remove();
      swapCard = null;
    } else if (swapCard.getAttribute?.('data-hev-piece') !== selRow.piece || swapCard.getAttribute?.('data-hev-slot') !== selRow.slot) {
      openSwapCard(engine, selectedIdx);
    }
  }
}

function spawnSoloPracticeGuests(engine, PIXI, floorY, b) {
  const count = activeEv.phase === 'running' ? Math.min(PRACTICE_GUESTS.length, Math.max(activeEv.minGuests, 3)) : Math.max(0, (activeEv.guests?.length || 1) - 1);
  for (let i = 0; i < count; i++) {
    const g = PRACTICE_GUESTS[i];
    if (!g) break;
    const sp = new PIXI.Sprite(textureFromUrl('assets/sprites/icons/npc_cubimal_batterfly@3x.webp'));
    anchorBottomCentre(sp, 'deco');
    sp.width = 64;
    sp.height = 64;
    sp.x = g.x - b.l;
    sp.y = floorY;
    sp.zIndex = 45;
    const lbl = new PIXI.Text({
      text: g.name,
      style: {
        fontFamily: WORLD_FONT_FAMILY,
        fontSize: 13,
        fontWeight: '800',
        fill: '#ffffff',
        stroke: { color: '#161122', width: 4 },
      },
    });
    lbl.anchor.set(0.5, 0);
    lbl.y = 4;
    sp.addChild(lbl);
    roomLayer.addChild(sp);
    const target = makeRoomHitbox(engine, PIXI, {
      classId: GUEST_CLASS,
      label: g.name,
      subtitle: 'Practice guest',
      x: sp.x,
      y: floorY,
      w: 64,
      h: 72,
      state: { line: g.line },
    });
    practiceGuests.push({ ...g, view: sp, target });
  }
}

/* ------------------------------------------------------------------ */
/* Prep Mode: Undo/Redo, Party Kit Tray & Slot Swap Card              */
/* ------------------------------------------------------------------ */

function pushUndo() {
  if (!activeEv) return;
  undoStack.push(JSON.stringify(activeEv.decor));
  if (undoStack.length > 30) undoStack.shift();
  redoStack = [];
}

async function commitDecor(engine, { keepPopovers = false } = {}) {
  if (!activeEv) return;
  drawRoomDecor(engine, { keepPopovers });
  renderTray(engine);
  renderHud(engine);
  if (isMp(engine) && !activeEv.solo && activeEv.phase === 'prep') {
    pendingDecorSaves += 1;
    try {
      await acct(engine).updateHostEvent(activeEv.id, {
        title: activeEv.title,
        message: activeEv.message,
        decor: activeEv.decor,
      });
    } catch { /* non-blocking during drag/swap */ } finally {
      pendingDecorSaves = Math.max(0, pendingDecorSaves - 1);
    }
  }
}

function undoDecor(engine) {
  if (!undoStack.length || !activeEv) return;
  redoStack.push(JSON.stringify(activeEv.decor));
  activeEv.decor = JSON.parse(undoStack.pop());
  selectedIdx = -1;
  closePopovers();
  commitDecor(engine);
}

function redoDecor(engine) {
  if (!redoStack.length || !activeEv) return;
  undoStack.push(JSON.stringify(activeEv.decor));
  activeEv.decor = JSON.parse(redoStack.pop());
  selectedIdx = -1;
  closePopovers();
  commitDecor(engine);
}

function openSwapCard(engine, idx) {
  closePopovers();
  if (!activeEv || activeEv.phase !== 'prep') return;
  const row = activeEv.decor?.pieces?.[idx];
  if (!row) return;
  const slotDef = EVENT_SLOT_MAP[row.slot];
  const curDef = EVENT_PIECES[row.piece];
  const choices = piecesForSlot(row.slot);

  const move = (dir, dx, words) => el('button', {
    type: 'button',
    class: 'hev-btn',
    'data-hev-move': dir,
    title: words,
    'aria-label': words,
    text: dx < 0 ? '←' : '→',
    onclick: () => {
      const cur = activeEv?.decor?.pieces?.[idx];
      if (!cur) return;
      pushUndo();
      cur.x = clampDecorX(cur.x + dx, activeEv, EVENT_PIECES[cur.piece]);
      commitDecor(engine, { keepPopovers: true });
    },
  });
  swapCard = el('div', { class: 'hev-swap-card', 'data-hev-swap': row.slot, 'data-hev-piece': row.piece, 'data-hev-slot': row.slot }, [
    el('div', { class: 'hev-swap-head' }, [
      el('span', { class: 'hev-swap-kind', text: slotDef?.label || slotDef?.tab || '' }),
      el('strong', { class: 'hev-swap-name', title: curDef?.desc || '', text: curDef?.label || '' }),
      move('left', -40, 'Move left'),
      move('right', 40, 'Move right'),
      ...(!curDef?.isSign ? [el('button', {
        type: 'button',
        class: `hev-btn${row.flip ? ' is-on' : ''}`,
        'data-hev-flip': '1',
        'aria-pressed': String(Boolean(row.flip)),
        text: 'Flip',
        onclick: () => {
          const cur = activeEv?.decor?.pieces?.[idx];
          if (!cur) return;
          pushUndo();
          if (cur.flip) delete cur.flip;
          else cur.flip = true;
          commitDecor(engine, { keepPopovers: true });
          openSwapCard(engine, idx);
        },
      })] : []),
      el('button', {
        type: 'button',
        class: 'hev-btn danger',
        text: 'Remove',
        onclick: () => {
          if (!activeEv?.decor?.pieces?.[idx]) return;
          pushUndo();
          activeEv.decor.pieces.splice(idx, 1);
          selectedIdx = -1;
          closePopovers();
          commitDecor(engine);
        },
      }),
      el('button', { type: 'button', class: 'hev-close', title: 'Back to every piece', 'aria-label': 'Back to every piece', text: '×', onclick: () => { selectedIdx = -1; closePopovers(); drawRoomDecor(engine); } }),
    ]),
    el('div', { class: 'hev-tray-items', onwheel: wheelAcross }, choices.map((c) => el('button', {
      type: 'button',
      class: `hev-piece-tile${c.id === row.piece ? ' is-on' : ''}`,
      onclick: () => {
        const cur = activeEv?.decor?.pieces?.[idx];
        if (!cur) return;
        pushUndo();
        const nextRow = { ...cur, piece: c.id, x: clampDecorX(cur.x, activeEv, c) };
        if (c.isSign) delete nextRow.flip;
        activeEv.decor.pieces[idx] = nextRow;
        commitDecor(engine, { keepPopovers: true });
        openSwapCard(engine, idx);
      },
    }, [
      el('img', { src: c.art, alt: '' }),
      el('span', { text: c.label }),
    ]))),
  ]);
  document.body.append(swapCard);
  swapCard.querySelector?.('.hev-piece-tile.is-on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

/** A mouse wheel over a row of pieces runs along it. */
function wheelAcross(e) {
  if (!e.deltaX && e.deltaY) e.currentTarget.scrollLeft += e.deltaY;
}

function togglePrepEditing(engine, on = !prepEditing) {
  prepEditing = Boolean(on);
  if (!prepEditing) {
    selectedIdx = -1;
    closePopovers();
  }
  drawRoomDecor(engine);
  renderTray(engine);
  renderHud(engine);
}

/** The tray takes the pack's place while the host decorates; Hide decor UI gives the pack back. */
function packGivesWay(on) {
  if (typeof document !== 'undefined') document.documentElement?.classList?.toggle?.('hev-decorating', on);
}

function hideTray() {
  if (!trayEl) return;
  trayEl.hidden = true;
  packGivesWay(false);
}

function renderTray(engine) {
  if (typeof document === 'undefined') return;
  const show = Boolean(activeEv && here(engine) && activeEv.phase === 'prep' && isHost(engine, activeEv) && prepEditing);
  if (!show) {
    hideTray();
    return;
  }
  ensureStyles();
  if (!trayEl || !trayEl.isConnected) {
    trayEl = el('section', { class: 'hev-tray', 'data-hev-tray': '1' });
    document.body.append(trayEl);
  }
  trayEl.hidden = false;
  packGivesWay(true);

  if (isPhoneViewport()) {
    trayEl.className = 'hev-tray is-note';
    trayEl.replaceChildren(el('span', { text: HOST_EVENT_TEXT.prepPhoneNote }));
    return;
  }

  // Drawn again after every change: the row stays where it was scrolled to.
  const was = trayEl.querySelector?.('.hev-tray-items');
  const scrolled = was && trayEl.getAttribute('data-hev-tray') === activeTab ? was.scrollLeft : 0;
  trayEl.className = `hev-tray${trayFolded ? ' is-folded' : ''}`;
  trayEl.setAttribute('data-hev-tray', activeTab);
  const count = activeEv.decor?.pieces?.length || 0;
  const foldWords = trayFolded ? 'Show the pieces' : 'Fold the pieces away';
  const tabs = el('div', { class: 'hev-tray-tabs' }, [
    el('div', { class: 'hev-tray-tablist' }, EVENT_TRAY_TABS.map((t) => el('button', {
      type: 'button',
      class: `hev-tray-tab${activeTab === t && !trayFolded ? ' is-on' : ''}`,
      text: t,
      onclick: () => { activeTab = t; trayFolded = false; renderTray(engine); },
    }))),
    el('span', { class: 'hev-tray-meta' }, [
      `${count} of ${EVENT_MAX_DECOR} pieces`,
      el('span', { class: 'hev-tray-hint', text: ' · drag a piece to move it, click it to swap it' }),
    ]),
    el('button', {
      type: 'button',
      class: 'hev-tray-tab hev-tray-fold',
      'data-hev-fold': '1',
      'aria-expanded': String(!trayFolded),
      title: foldWords,
      'aria-label': foldWords,
      onclick: () => {
        trayFolded = !trayFolded;
        renderTray(engine);
        trayEl?.querySelector?.('[data-hev-fold]')?.focus?.();
      },
    }),
  ]);
  if (trayFolded) {
    trayEl.replaceChildren(tabs);
    return;
  }

  const itemsWrap = el('div', { class: 'hev-tray-items', onwheel: wheelAcross });
  if (activeTab === 'Style') {
    if (activeEv.venue === 'party_hall' && activeEv.decor?.swatches) {
      for (const group of ['wall', 'floor', 'ceiling']) {
        for (const sw of EVENT_HALL_SWATCHES[group]) {
          const on = activeEv.decor.swatches[group] === sw.id;
          itemsWrap.append(el('button', {
            type: 'button',
            class: `hev-piece-tile${on ? ' is-on' : ''}`,
            onclick: () => {
              pushUndo();
              activeEv.decor.swatches[group] = sw.id;
              commitDecor(engine);
            },
          }, [
            el('div', { class: 'hev-piece-swatch', style: `background:#${sw.color.toString(16).padStart(6, '0')}` }),
            el('span', { text: `${group[0].toUpperCase() + group.slice(1)}: ${sw.label}` }),
          ]));
        }
      }
    } else {
      itemsWrap.append(el('span', { style: 'font-size:12.5px;color:#635870;padding:8px', text: 'Switch Ceiling, Banner, Tables, Walls, Floor, Seats, or Games tabs to customize every slot.' }));
    }
  } else {
    const matchingSlots = EVENT_SLOTS.filter((s) => s.tab === activeTab).map((s) => s.id);
    const seen = new Set();
    for (const sid of matchingSlots) {
      for (const p of piecesForSlot(sid)) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        itemsWrap.append(el('button', {
          type: 'button',
          class: 'hev-piece-tile',
          onclick: () => {
            if (!activeEv) return;
            const list = activeEv.decor.pieces;
            const slotId = matchingSlots.includes(p.slot) ? p.slot : sid;
            const slotDef = EVENT_SLOT_MAP[slotId];
            pushUndo();
            const existing = list.map((r, i) => (r.slot === slotId ? i : -1)).filter((i) => i >= 0);
            if (slotDef.max === 1 && existing.length >= 1) {
              const cur = list[existing[0]];
              const nextRow = { ...cur, piece: p.id, x: clampDecorX(cur.x, activeEv, p) };
              if (p.isSign) delete nextRow.flip;
              list[existing[0]] = nextRow;
              selectedIdx = existing[0];
            } else if (existing.length < slotDef.max && list.length < EVENT_MAX_DECOR) {
              const offset = ((existing.length % 2 === 0 ? 1 : -1) * Math.ceil(existing.length / 2)) * 140;
              list.push({ slot: slotId, piece: p.id, x: clampDecorX(offset, activeEv, p) });
              selectedIdx = list.length - 1;
            } else {
              engine.toast?.(`Maximum ${slotDef.max} ${slotDef.label.toLowerCase()} reached. Click one in the room to swap or remove it.`, 3000);
              return;
            }
            commitDecor(engine);
          },
        }, [
          el('img', { src: p.art, alt: '' }),
          el('span', { text: p.label }),
        ]));
      }
    }
  }
  trayEl.replaceChildren(tabs, itemsWrap);
  if (scrolled) itemsWrap.scrollLeft = scrolled;
}

/* ------------------------------------------------------------------ */
/* Invite, Cancel, Guest List, Party ATM, Moment Cards                */
/* ------------------------------------------------------------------ */

async function triggerSendInvites(engine) {
  if (!activeEv || activeEv.phase !== 'prep') return;
  closePopovers();
  hideTray();
  if (activeEv.solo) {
    activeEv.phase = 'gathering';
    activeEv.fillUntil = Date.now() + activeEv.fillSeconds * 1000;
    drawRoomDecor(engine);
    renderHud(engine);
    openHostLinkCard(engine, activeEv);
    return;
  }
  try {
    await acct(engine).updateHostEvent(activeEv.id, {
      title: activeEv.title,
      message: activeEv.message,
      decor: activeEv.decor,
    });
    const res = await acct(engine).inviteHostEvent(activeEv.id, { invite: activeEv.invite });
    if (res?.event) activeEv = normalizeRemoteEvent(res.event);
    else activeEv.phase = 'gathering';
    if (!activeEv.fillUntil) activeEv.fillUntil = Date.now() + activeEv.fillSeconds * 1000;
    drawRoomDecor(engine);
    renderHud(engine);
    openHostLinkCard(engine, activeEv, res?.globalQueuedUntil || 0);
  } catch (err) {
    engine.toast?.(String(err?.message || 'Could not send invites right now.'), 4000);
  }
}

async function triggerCancelEvent(engine) {
  if (!activeEv) return;
  const refundAmt = activeEv.cost || 0;
  if (activeEv.solo) {
    if (engine?.pc && refundAmt > 0) {
      engine.pc.currants = Number(engine.pc.currants || 0) + refundAmt;
      noteCurrants(engine.pc, refundAmt, 'game', { l: 'Hosted an event', back: true });
    }
    activeEv = null;
    engine.toast?.(refundAmt > 0 ? `Event cancelled. Your ${refundAmt.toLocaleString('en-US')} currants are back.` : 'Event cancelled.', 3600);
    leaveEventRoom(engine, 'cancelled');
    return;
  }
  try {
    const res = await acct(engine).cancelHostEvent(activeEv.id);
    activeEv = null;
    const back = Number(res?.refunded || refundAmt);
    engine.toast?.(back > 0 ? `Event cancelled. Your ${back.toLocaleString('en-US')} currants are back.` : 'Event cancelled.', 4000);
    leaveEventRoom(engine, 'cancelled');
  } catch (err) {
    if (Number(err?.status) === 404) {
      activeEv = null;
      engine.toast?.('That event is no longer active.', 3200);
      leaveEventRoom(engine, 'cancelled');
      return;
    }
    engine.toast?.(String(err?.message || 'Could not cancel this event.'), 3600);
  }
}

function openHostLinkCard(engine, ev, globalQueuedUntil = 0) {
  const url = eventShareUrl(ev.code, globalThis.location?.origin || 'https://groddleafternoon.com');
  const input = el('input', { type: 'text', class: 'hev-input', readonly: 'readonly', value: url });
  const queueNote = globalQueuedUntil > Date.now()
    ? `Global is busy; your Global invite card will post at ${new Date(globalQueuedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
    : ev.invite === 'everyone'
      ? "Sent to Global Chat and listed in What's On."
      : 'Link-only event: anybody you share this link with can come.';

  openModal(engine, {
    title: 'Invites sent!',
    subtitle: `${ev.title} · waiting for ${ev.minGuests} guest${ev.minGuests === 1 ? '' : 's'}`,
    icon: EVENT_STYLE_MAP[ev.style]?.thumb,
    narrow: true,
    body: el('div', {}, [
      el('div', { class: 'hev-note', text: queueNote }),
      el('div', { class: 'hev-copy-row' }, [
        input,
        el('button', {
          type: 'button',
          class: 'hev-btn primary',
          text: 'Copy link',
          onclick: async () => {
            try { await navigator.clipboard?.writeText(url); engine.toast?.('Invite link copied!', 2200); } catch { input.select(); }
          },
        }),
      ]),
      el('div', { class: 'hev-pills', style: 'margin-top:10px' }, [
        !ev.solo ? el('button', {
          type: 'button',
          class: 'hev-btn',
          text: 'Make a new link',
          onclick: async () => {
            try {
              const r = await acct(engine).rotateHostEventLink(ev.id);
              if (r?.code) {
                ev.code = r.code;
                input.value = eventShareUrl(ev.code, globalThis.location?.origin);
                engine.toast?.('New link created. The old link is now turned off.', 3000);
              }
            } catch (e) { engine.toast?.(String(e?.message || 'Could not make a new link.'), 3000); }
          },
        }) : null,
        ev.solo ? el('button', {
          type: 'button',
          class: 'hev-btn primary',
          text: 'Simulate guests arriving',
          onclick: () => {
            closeModal();
            simulateSoloFill(engine);
          },
        }) : null,
      ]),
    ]),
    footer: el('div', { class: 'hev-foot' }, [
      el('button', { type: 'button', class: 'hev-btn danger', text: 'Cancel event (full refund)', onclick: () => { closeModal(); triggerCancelEvent(engine); } }),
      el('button', { type: 'button', class: 'hev-btn primary', text: 'Wait in the room', onclick: () => closeModal() }),
    ]),
  });
}

function simulateSoloFill(engine) {
  if (!activeEv || !activeEv.solo || activeEv.phase !== 'gathering') return;
  const need = activeEv.minGuests;
  activeEv.guests = [
    { id: myUserId(engine), name: myPlayerName(engine), host: true },
    ...PRACTICE_GUESTS.slice(0, Math.min(PRACTICE_GUESTS.length, Math.max(need, 3))).map((g) => ({ id: g.id, name: g.name })),
  ];
  activeEv.phase = 'running';
  activeEv.startedAt = Date.now();
  activeEv.endsAt = Date.now() + activeEv.lengthSeconds * 1000;
  drawRoomDecor(engine);
  renderHud(engine);
  openDoorsOpenCard(engine, activeEv);
}

export function openGuestInviteCard(engine, card) {
  if (!card) return;
  const style = EVENT_STYLE_MAP[card.style] || EVENT_STYLE_MAP.birthday;
  const need = Math.max(1, Number(card.need || card.minGuests || 1));
  const have = Math.max(0, Number(card.have || 0));
  const pct = Math.min(100, Math.round((have / need) * 100));
  const ended = eventCardEnded(card);
  const leftMs = card.phase === 'running'
    ? Math.max(0, eventTimeMs(card.endsAt) - Date.now())
    : Math.max(0, eventTimeMs(card.fillUntil) - Date.now());
  const statusLine = ended
    ? HOST_EVENT_TEXT.overRefusal
    : card.phase === 'running'
      ? `Party running · ${formatEventCountdown(leftMs)} left`
      : `${have} of ${need} so far · ${formatEventCountdown(leftMs)} left to fill`;
  if (ended) {
    openModal(engine, {
      title: card.title || 'Event invite',
      subtitle: `Hosted by ${card.hostName || 'Glitch'} · ${style.label}`,
      icon: style.thumb,
      narrow: true,
      body: el('div', {}, [
        el('div', { style: 'font-size:13px;font-weight:800;color:#4a2894', text: statusLine }),
        el('div', { class: 'hev-note', text: 'Invite links stop working once the party is over.' }),
      ]),
      footer: el('div', { class: 'hev-foot' }, [
        el('div', {}),
        el('div', { class: 'hev-foot-actions' }, [
          el('button', { type: 'button', class: 'hev-btn primary', text: 'OK', onclick: () => closeModal() }),
        ]),
      ]),
    });
    return;
  }

  openModal(engine, {
    title: card.title || 'Event invite',
    subtitle: `Hosted by ${card.hostName || 'Glitch'} · ${style.label}`,
    icon: style.thumb,
    narrow: true,
    body: el('div', {}, [
      card.message ? el('p', { style: 'margin:0 0 10px;font-size:14px;font-weight:700', text: card.message }) : null,
      el('div', { style: 'font-size:13px;font-weight:800;color:#4a2894', text: statusLine }),
      card.phase !== 'running' ? el('div', { class: 'hev-prog-track' }, [el('div', { class: 'hev-prog-fill', style: `width:${pct}%` })]) : null,
      el('div', { class: 'hev-note', text: card.phase === 'running' ? 'Doors are open! Join right now for free (re-entry is always free while it runs).' : 'Join now to wait inside the room, or click Count me in to stay put until the doors open.' }),
    ]),
    footer: el('div', { class: 'hev-foot' }, [
      el('button', { type: 'button', class: 'hev-btn', text: 'Not now', onclick: () => closeModal() }),
      el('div', { class: 'hev-foot-actions' }, [
        card.phase === 'gathering' ? el('button', {
          type: 'button',
          class: 'hev-btn',
          text: 'Count me in',
          onclick: () => {
            rtSend(engine, 'event_coming', { id: card.id, on: true });
            engine.toast?.(`Counted in for ${asWritten(card.title)}! We'll call you when the doors open.`, 3800);
            closeModal();
          },
        }) : null,
        el('button', {
          type: 'button',
          class: 'hev-btn primary',
          text: 'Join now',
          onclick: async () => {
            closeModal();
            try {
              const full = card.decor ? card : (await acct(engine).hostEventByCode(card.code))?.event || card;
              // The card may have sat open past the end; check again before moving the page.
              if (eventCardEnded(full) || eventCardEnded(card)) {
                engine.toast?.(HOST_EVENT_TEXT.overRefusal, 3600);
                return;
              }
              enterEventRoom(engine, normalizeRemoteEvent(full));
            } catch (e) {
              engine.toast?.(String(e?.message || 'Could not join that event.'), 3600);
            }
          },
        }),
      ]),
    ]),
  });
}

function openDoorsOpenCard(engine, ev) {
  const inside = here(engine);
  openModal(engine, {
    title: HOST_EVENT_TEXT.doorsOpenTitle,
    subtitle: ev.title,
    icon: EVENT_STYLE_MAP[ev.style]?.thumb,
    narrow: true,
    body: el('p', { style: 'margin:0;font-size:14px;line-height:1.5', text: HOST_EVENT_TEXT.doorsOpenSub }),
    footer: el('div', { class: 'hev-foot' }, [
      el('div', {}),
      el('div', { class: 'hev-foot-actions' }, inside
        ? [el('button', { type: 'button', class: 'hev-btn primary', text: 'Let us party!', onclick: () => closeModal() })]
        : [
          el('button', { type: 'button', class: 'hev-btn', text: 'Later', onclick: () => closeModal() }),
          el('button', { type: 'button', class: 'hev-btn primary', text: 'Go now', onclick: () => { closeModal(); enterEventRoom(engine, ev); } }),
        ]),
    ]),
  });
}

function openAtmModal(engine) {
  if (!activeEv || activeEv.phase !== 'running') {
    engine.toast?.('The Party ATM opens once the event starts.', 2800);
    return;
  }
  const leftMs = Math.max(0, (activeEv.endsAt || 0) - Date.now());
  const balance = Math.max(0, Math.floor(Number(engine?.player?.currants ?? engine?.pc?.currants ?? 0)));
  const totalSec = (activeEv.lengthSeconds || 0) + (activeEv.addedSeconds || 0);
  const atMax = totalSec >= EVENT_MAX_TOTAL_MINUTES * 60;

  const btns = EVENT_ATM_OPTIONS.map((mins) => {
    const cost = eventAtmCost(activeEv.style, mins);
    const overCap = totalSec + mins * 60 > EVENT_MAX_TOTAL_MINUTES * 60;
    return el('button', {
      type: 'button',
      class: 'hev-btn primary',
      disabled: atMax || overCap,
      style: 'width:100%;margin-bottom:8px',
      text: `+${mins} min for ${cost.toLocaleString('en-US')} currants`,
      onclick: () => {
        if (activeEv.solo) {
          if (engine?.pc && balance < cost) { engine.toast?.("You don't have enough currants to do that.", 3000); return; }
          if (engine?.pc) {
            engine.pc.currants = balance - cost;
            noteCurrants(engine.pc, -cost, 'game', { l: 'More event time' });
          }
          activeEv.addedSeconds = (activeEv.addedSeconds || 0) + mins * 60;
          activeEv.endsAt = (activeEv.endsAt || Date.now()) + mins * 60 * 1000;
          engine.toast?.(HOST_EVENT_TEXT.atmOk, 2600);
          closeModal();
          renderHud(engine);
        } else {
          rtSend(engine, 'event_extend', { id: activeEv.id, minutes: mins });
          engine.toast?.(HOST_EVENT_TEXT.atmOk, 2600);
          closeModal();
        }
      },
    });
  });

  openModal(engine, {
    title: HOST_EVENT_TEXT.atmTitle,
    subtitle: `${formatEventCountdown(leftMs)} left · you have ${balance.toLocaleString('en-US')} currants`,
    icon: 'assets/sprites/icons/party_atm@3x.webp',
    narrow: true,
    body: el('div', { style: 'text-align:center' }, [
      el('p', { style: 'margin:0 0 12px;font-weight:800;font-size:15px', text: atMax ? HOST_EVENT_TEXT.atmMax : HOST_EVENT_TEXT.atmQuestion }),
      ...btns,
      el('p', { style: 'margin:8px 0 0;font-size:12px;color:#635870', text: HOST_EVENT_TEXT.atmNote }),
    ]),
    footer: el('div', { class: 'hev-foot' }, [
      el('div', {}),
      el('button', { type: 'button', class: 'hev-btn', text: 'No, thanks', onclick: () => closeModal() }),
    ]),
  });
}

function toggleGuestPopover(engine) {
  if (guestPopover) { guestPopover.remove(); guestPopover = null; return; }
  if (!activeEv) return;
  closePopovers();
  const ev = activeEv;
  const hostNow = isHost(engine, ev);
  const cohostNow = isCohost(engine, ev);
  const rows = (ev.guests || []).map((g) => el('div', { class: 'hev-guest-row' }, [
    el('span', { text: `${g.name}${g.host ? ' (Host)' : g.cohost ? ' (Co-host)' : ''}` }),
    (hostNow || cohostNow) && !g.host && !ev.solo ? el('div', { class: 'hev-pills' }, [
      hostNow ? el('button', {
        type: 'button',
        class: 'hev-btn',
        style: 'padding:2px 8px;font-size:11px',
        text: g.cohost ? 'Co-host' : 'Co-host',
        onclick: () => rtSend(engine, 'event_cohost', { id: ev.id, player: g.id }),
      }) : null,
      el('button', {
        type: 'button',
        class: 'hev-btn danger',
        style: 'padding:2px 8px;font-size:11px',
        text: 'Kick',
        onclick: () => rtSend(engine, 'event_kick', { id: ev.id, player: g.id }),
      }),
    ]) : null,
  ]));
  const comingRows = (ev.coming || []).map((g) => el('div', { class: 'hev-guest-row' }, [
    el('span', { text: g.name }),
    el('small', { style: 'color:#6b45b8;font-weight:800', text: 'Coming' }),
  ]));

  guestPopover = el('div', { class: 'hev-popover' }, [
    el('div', { class: 'hev-label-row' }, [
      el('span', { text: `GUEST LIST · ${rows.length} in the room` }),
      el('button', { type: 'button', class: 'hev-close', text: '×', onclick: () => closePopovers() }),
    ]),
    ...rows,
    comingRows.length ? el('div', { style: 'margin-top:8px;font-size:11.5px;font-weight:800;color:#6e637a', text: 'COUNTED IN' }) : null,
    ...comingRows,
    (hostNow || cohostNow) ? el('div', { class: 'hev-pills', style: 'margin-top:10px;padding-top:8px;border-top:1px solid rgba(90,72,128,0.14)' }, [
      el('button', {
        type: 'button',
        class: 'hev-btn',
        style: 'padding:4px 10px;font-size:11.5px',
        text: 'Copy link',
        onclick: () => {
          const url = eventShareUrl(ev.code, globalThis.location?.origin);
          navigator.clipboard?.writeText(url).catch(() => {});
          engine.toast?.('Invite link copied!', 2000);
        },
      }),
      el('button', {
        type: 'button',
        class: 'hev-btn',
        style: 'padding:4px 10px;font-size:11.5px',
        text: ev.radio?.locked ? 'Unlock radio' : 'Lock radio',
        onclick: () => {
          const next = !ev.radio?.locked;
          ev.radio = { ...(ev.radio || {}), locked: next, lockedBy: next ? myPlayerName(engine) : '' };
          if (!ev.solo) rtSend(engine, 'event_radio_lock', { id: ev.id, locked: next });
          engine.query?.('vineRadioSync', engine);
          closePopovers();
        },
      }),
      hostNow ? el('button', {
        type: 'button',
        class: 'hev-btn danger',
        style: 'padding:4px 10px;font-size:11.5px',
        text: 'End early',
        onclick: () => {
          closePopovers();
          if (ev.solo) {
            handleEventOver(engine, { why: 'host_ended', title: ev.title });
          } else {
            rtSend(engine, 'event_end', { id: ev.id });
          }
        },
      }) : null,
    ]) : null,
  ]);
  document.body.append(guestPopover);
}

function handleEventOver(engine, msg) {
  const prev = activeEv;
  const why = String(msg?.why || 'ended');
  if (why === 'unfilled' && prev && isHost(engine, prev)) {
    savedDraft = {
      kind: prev.kind,
      title: prev.title,
      honoreeName: prev.honoreeName,
      message: prev.message,
      style: prev.style,
      lengthMinutes: Math.round((prev.lengthSeconds || 1800) / 60),
      minGuests: prev.minGuests,
      fillMinutes: Math.round((prev.fillSeconds || 900) / 60),
      invite: prev.invite,
      decor: prev.decor,
    };
  }
  const wasInside = here(engine);
  activeEv = null;
  closePopovers();
  hideTray();
  renderHud(engine);
  if (wasInside) leaveEventRoom(engine, why);

  const bodyText = why === 'unfilled'
    ? HOST_EVENT_TEXT.overUnfilled(Number(msg?.cost || prev?.cost || 0))
    : why === 'host_ended' ? HOST_EVENT_TEXT.overHostEnded
      : why === 'closed' ? HOST_EVENT_TEXT.overClosed
        : why === 'kicked' ? HOST_EVENT_TEXT.kickedRefusal
          : HOST_EVENT_TEXT.overEnded;

  openModal(engine, {
    title: why === 'unfilled' ? 'Not enough guests this time' : HOST_EVENT_TEXT.overTitle,
    subtitle: String(msg?.title || prev?.title || ''),
    icon: EVENT_STYLE_MAP[msg?.style || prev?.style]?.thumb,
    narrow: true,
    body: el('p', { style: 'margin:0;font-size:14px;line-height:1.5', text: bodyText }),
    footer: el('div', { class: 'hev-foot' }, [
      el('div', {}),
      el('div', { class: 'hev-foot-actions' }, [
        why === 'unfilled' && savedDraft ? el('button', {
          type: 'button',
          class: 'hev-btn primary',
          text: 'Try again',
          onclick: () => { closeModal(); openHostEventPlan(engine, { draft: savedDraft }); },
        }) : null,
        el('button', { type: 'button', class: 'hev-btn', text: 'OK', onclick: () => closeModal() }),
      ]),
    ]),
  });
}

/* ------------------------------------------------------------------ */
/* HUD Pill                                                           */
/* ------------------------------------------------------------------ */

function buildHud() {
  if (hud?.bar?.isConnected || typeof document === 'undefined') return;
  ensureStyles();
  const host = document.getElementById('hog-haul-hud')?.parentElement || document.body;
  const bar = el('section', { id: 'host-event-hud', class: 'hev-pill', hidden: 'hidden', 'aria-live': 'polite' });
  host.append(bar);
  hud = { bar, sig: '' };
}

function renderHud(engine, now = Date.now()) {
  if (!hud?.bar) return;
  const show = Boolean(activeEv && here(engine));
  hud.bar.hidden = !show;
  if (!show) return;

  const ev = activeEv;
  if (ev.phase === 'prep' && isHost(engine, ev)) {
    const minsLeft = Math.max(1, Math.ceil(((ev.prepUntil || now) - now) / 60000));
    const sig = `prep:${minsLeft}:${undoStack.length}:${redoStack.length}:${prepEditing ? 1 : 0}`;
    if (hud.sig === sig) return;
    hud.sig = sig;
    hud.bar.className = 'hev-pill is-prep';
    const held = HOST_EVENT_TEXT.prepSub(minsLeft);
    const words = (long, short) => [el('span', { class: 'hev-long', text: long }), el('span', { class: 'hev-short', text: short })];
    hud.bar.replaceChildren(
      el('strong', { title: held, text: HOST_EVENT_TEXT.prepBanner }),
      el('span', { class: 'hev-sub', title: held }, words(`Only you see it · ${minsLeft} min left`, `${minsLeft} min`)),
      el('button', {
        type: 'button',
        'data-hev-toggle-ui': '1',
        title: prepEditing ? 'Hide the boxes and the pieces to test the room or place items from your pack' : 'Show the boxes and the pieces',
        onclick: () => togglePrepEditing(engine),
      }, prepEditing ? words('Hide decor UI', 'Hide') : 'Decorate'),
      ...(prepEditing ? [
        el('button', { type: 'button', title: 'Undo', 'aria-label': 'Undo', disabled: !undoStack.length, onclick: () => undoDecor(engine) }, words('Undo', '↶')),
        el('button', { type: 'button', title: 'Redo', 'aria-label': 'Redo', disabled: !redoStack.length, onclick: () => redoDecor(engine) }, words('Redo', '↷')),
      ] : []),
      el('button', { type: 'button', class: 'danger', title: 'Cancel event', onclick: () => triggerCancelEvent(engine) }, words('Cancel event', 'Cancel')),
      el('button', { type: 'button', class: 'primary', text: 'Send invites', onclick: () => triggerSendInvites(engine) }),
    );
    return;
  }

  if (ev.phase === 'gathering' || ev.phase === 'queued') {
    const counts = eventGuestCounts(ev);
    const leftMs = Math.max(0, (ev.fillUntil || now) - now);
    const mmss = formatEventCountdown(leftMs);
    const sig = `gather:${counts.have}/${counts.need}:${mmss}:${ev.solo}`;
    if (hud.sig === sig) return;
    hud.sig = sig;
    hud.bar.className = 'hev-pill';
    hud.bar.replaceChildren(...[
      el('span', { text: HOST_EVENT_TEXT.waitingPill(counts.have, counts.need, mmss) }),
      el('button', { type: 'button', text: `${ev.guests?.length || 1} here`, onclick: () => toggleGuestPopover(engine) }),
      isHost(engine, ev) ? el('button', { type: 'button', text: 'Link', onclick: () => openHostLinkCard(engine, ev) }) : null,
      ev.solo ? el('button', { type: 'button', class: 'primary', text: 'Simulate fill', onclick: () => simulateSoloFill(engine) }) : null,
      el('button', { type: 'button', text: 'Leave', onclick: () => leaveEventRoom(engine) }),
    ].filter(Boolean));
    return;
  }

  const leftMs = Math.max(0, (ev.endsAt || now) - now);
  const mmss = formatEventCountdown(leftMs);
  const warn = leftMs > 0 && leftMs <= 300000;
  const sig = `run:${ev.title}:${mmss}:${ev.guests?.length || 1}:${warn}`;
  if (hud.sig === sig) return;
  hud.sig = sig;
  hud.bar.className = `hev-pill${warn ? ' is-warning' : ''}`;
  hud.bar.replaceChildren(
    el('strong', { text: ev.title }),
    el('span', { class: 'hev-clock', text: mmss }),
    el('button', { type: 'button', text: `${ev.guests?.length || 1} here`, onclick: () => toggleGuestPopover(engine) }),
    el('button', { type: 'button', class: 'primary', text: 'Leave', onclick: () => leaveEventRoom(engine) }),
  );
}

/* ------------------------------------------------------------------ */
/* Multiplayer Wiring, Hash Deep Link & QA Demo Routes                */
/* ------------------------------------------------------------------ */

function ensureMp(engine) {
  const rt = rtClient(engine);
  if (mpWired || !isMp(engine) || !rt?.on) return;
  mpWired = true;

  rt.on('msg:event_state', (msg) => {
    const next = normalizeRemoteEvent(msg?.event);
    if (!next) return;
    if (pendingEnter && pendingEnter.ev.id === next.id) pendingEnter = null;
    if (activeEv && next.id !== activeEv.id && here(engine)) return;
    const prevRadio = activeEv?.radio || null;
    if (pendingDecorSaves > 0 && activeEv && next.id === activeEv.id && next.phase === 'prep' && isHost(engine, next)) {
      next.decor = activeEv.decor;
    }
    const now = Date.now();
    if (next.radio && next.radio.at && !next.radio.now) next.radio = { ...next.radio, now };
    activeEv = next;
    radioRecvAt = now;
    if (here(engine)) {
      const keepPopovers = Boolean(next.phase === 'prep' && isHost(engine, next) && prepEditing);
      drawRoomDecor(engine, { keepPopovers });
      renderTray(engine);
      if (!prevRadio || !sameRadio(prevRadio, activeEv.radio)) {
        engine.query?.('vineRadioSync', engine);
      }
    }
    renderHud(engine);
  });

  rt.on('msg:event_invite', (msg) => {
    if (!msg?.event || engine.inTutorial) return;
    engine.pushActivity?.(`${msg.event.hostName} invited everyone to ${asWritten(msg.event.title)}!`);
    engine.alertSound?.();
  });

  rt.on('msg:event_doors', (msg) => {
    const prevRadio = activeEv?.radio || null;
    const next = normalizeRemoteEvent(msg?.event);
    if (next) {
      const now = Date.now();
      if (next.radio && next.radio.at && !next.radio.now) next.radio = { ...next.radio, now };
      activeEv = next;
      radioRecvAt = now;
    }
    if (activeEv) {
      if (here(engine)) {
        drawRoomDecor(engine);
        if (!prevRadio || !sameRadio(prevRadio, activeEv.radio)) {
          engine.query?.('vineRadioSync', engine);
        }
      }
      openDoorsOpenCard(engine, activeEv);
    }
  });

  rt.on('msg:event_warning', (msg) => {
    const secs = Number(msg?.seconds || 60);
    engine.toast?.(secs <= 60 ? HOST_EVENT_TEXT.warning1 : HOST_EVENT_TEXT.warning5, 5000);
  });

  rt.on('msg:event_over', (msg) => {
    handleEventOver(engine, msg);
  });

  rt.on('msg:event_refunded', (msg) => {
    const c = Number(msg?.currants || 0);
    if (c > 0) engine.toast?.(`Refunded ${c.toLocaleString('en-US')} currants.`, 4000);
  });

  rt.on('msg:event_refused', (msg) => {
    if (msg?.text) engine.toast?.(String(msg.text), 3800);
    if (pendingEnter) handleEnterRefused(engine);
  });

  rt.on('msg:event_radio', (msg) => {
    if (activeEv && msg?.radio) {
      const now = Date.now();
      const r = normalizeRadio(msg.radio);
      activeEv.radio = { ...r, now: r.now || now };
      radioRecvAt = now;
      engine.query?.('vineRadioSync', engine);
    }
  });

  rt.on('msg:event_radio_refused', (msg) => {
    if (msg?.text) engine.toast?.(String(msg.text), 3000);
  });
}

function clearEventHash() {
  if (typeof location === 'undefined' || !eventCodeFromHash(location.hash)) return;
  try {
    if (typeof history !== 'undefined' && typeof history.replaceState === 'function') {
      history.replaceState(null, '', `${location.pathname || ''}${location.search || ''}`);
    } else {
      location.hash = '';
    }
  } catch { /* ignore history restrictions */ }
}

export async function openEventByCode(engine, code) {
  const clean = String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
  if (!clean || !isMp(engine)) return false;
  if (activeEv && activeEv.code === clean && here(engine)) {
    engine.toast?.('You are already in this event.', 2400);
    return true;
  }
  try {
    const res = await acct(engine).hostEventByCode(clean);
    if (res?.event) {
      openGuestInviteCard(engine, res.event);
      return true;
    }
  } catch (err) {
    engine.toast?.(String(err?.message || 'That event link is no longer active.'), 3600);
  }
  return false;
}

async function checkHashLink(engine) {
  if (hashChecked || typeof location === 'undefined') return;
  const code = eventCodeFromHash(location.hash);
  if (!code) return;
  hashChecked = true;
  clearEventHash();
  if (!isMp(engine)) return;
  await openEventByCode(engine, code);
}

function startQaDemo(engine) {
  if (qaStarted || isMp(engine)) return;
  const demo = String(engine?.param?.('eventdemo') || '').toLowerCase();
  if (!demo) return;
  qaStarted = true;
  // &eventstyle=garden picks the room, &eventsize=wide the hall's size.
  const style = String(engine?.param?.('eventstyle') || 'disco');
  const wide = engine?.param?.('eventsize') === 'wide';
  const words = style === 'garden' ? { kind: 'together', title: 'A garden party', message: 'Bring a friend!' }
    : { kind: 'dance', title: "Flask's disco night", message: 'Spinning Disco Ball live!' };
  const plan = validateEventPlan({ ...words, style, wide, minGuests: 3, lengthMinutes: 30 }).plan;
  if (demo === 'plan') {
    openHostEventPlan(engine, { solo: true });
  } else if (demo === 'style') {
    openHostEventPlan(engine, { solo: true });
    setTimeout(() => document.querySelector('.hev-link-btn')?.click(), 60);
  } else if (demo === 'prep') {
    startSoloPractice(engine, plan);
  } else if (demo === 'gather' || demo === 'lobby') {
    startSoloPractice(engine, plan);
    setTimeout(() => {
      if (activeEv) {
        activeEv.phase = 'gathering';
        activeEv.fillUntil = Date.now() + 680000;
        drawRoomDecor(engine);
        renderTray(engine);
        renderHud(engine);
      }
    }, 350);
  } else if (demo === 'doors' || demo === 'running' || demo === 'warning') {
    startSoloPractice(engine, plan);
    setTimeout(() => {
      if (activeEv) {
        simulateSoloFill(engine);
        if (demo === 'warning') activeEv.endsAt = Date.now() + 240000;
        if (demo !== 'doors') closeModal();
        renderHud(engine);
      }
    }, 350);
  } else if (demo === 'over' || demo === 'unfilled') {
    startSoloPractice(engine, plan);
    setTimeout(() => handleEventOver(engine, { why: demo === 'unfilled' ? 'unfilled' : 'ended', title: plan.title, cost: plan.cost, style: plan.style }), 450);
  }
}

/* ------------------------------------------------------------------ */
/* Feature Export                                                     */
/* ------------------------------------------------------------------ */

export const hostEventFeature = {
  id: HOST_EVENT_FEATURE_ID,

  /** Refreshment servings per event, pruned of events that are over (see saveTakenRefreshments). */
  save() {
    const refreshments = saveTakenRefreshments(takenRefreshments);
    return refreshments.length ? { version: 1, refreshments } : {};
  },

  /**
   * Servings from the save are added to any taken on this page already (online the save can land
   * after the guest is back in the room), so a restore never hands servings back.
   */
  restore(slice) {
    for (const [id, saved] of loadTakenRefreshments(slice?.refreshments)) {
      const rec = takenRefreshments.get(id);
      if (!rec) {
        takenRefreshments.set(id, saved);
        continue;
      }
      for (const k of saved.keys) rec.keys.add(k);
      rec.at = rec.at > 0 ? Math.min(rec.at, saved.at) : saved.at;
      rec.startedAt = Math.max(rec.startedAt || 0, saved.startedAt || 0);
    }
  },

  init(engine) {
    if (typeof window === 'undefined') return;
    if (boundEventLink) window.removeEventListener(EVENT_LINK_EVENT, boundEventLink);
    boundEventLink = (e) => {
      const code = String(e?.detail?.code || '');
      if (!code || !isMp(engine)) return;
      e.preventDefault?.();
      openEventByCode(engine, code);
    };
    window.addEventListener(EVENT_LINK_EVENT, boundEventLink);
    if (boundHashChange) window.removeEventListener('hashchange', boundHashChange);
    boundHashChange = () => {
      const code = eventCodeFromHash(globalThis.location?.hash || '');
      if (!code) return;
      clearEventHash();
      if (isMp(engine)) openEventByCode(engine, code);
    };
    window.addEventListener('hashchange', boundHashChange);
  },

  onStreetEnter(street, engine) {
    buildHud();
    if (here(engine) && activeEv) {
      engine.instanceHold = HOLD;
      if (!radioRecvAt) radioRecvAt = Date.now();
      drawRoomDecor(engine);
      renderTray(engine);
      renderHud(engine);
      engine.query?.('vineRadioSync', engine);
    } else {
      if (engine.instanceHold === HOLD) engine.instanceHold = null;
      hideTray();
      renderHud(engine);
      if (isHostEventStreetTsid(street?.tsid) && !activeEv) {
        const back = returnTo && !isHostEventStreetTsid(returnTo.tsid) ? returnTo : INTERROGATION_FALLBACK;
        const spot = Number.isFinite(back.x) && Number.isFinite(back.y) ? { spawnX: back.x, spawnY: back.y } : {};
        setTimeout(async () => {
          if (isHostEventStreetTsid(engine?.streetTsid) && !activeEv && !leaving) {
            // As leaveEventRoom: a street that won't load must not leave them in the empty room.
            const arrived = await engine.enter?.(back.tsid, { ...spot, bypassFeatureGates: true, teleport: true });
            if (arrived === false && back.tsid !== INTERROGATION_FALLBACK.tsid) {
              const landed = await engine.enter?.(INTERROGATION_FALLBACK.tsid, { bypassFeatureGates: true, teleport: true });
              if (landed === false) engine.toast?.('This event is over. Open the Map and pick a street to leave.', 5000);
            }
          }
        }, 300);
      }
    }
  },

  onSceneEnter(engine) {
    if (engine.instanceHold === HOLD) engine.instanceHold = null;
    hideTray();
    renderHud(engine);
  },

  onStreetClear(engine) {
    decorDrag?.stop();
    decorDrag = null;
    clearRoomViews(engine);
    hideTray();
  },

  /** I1335: the Party Hall's street in this event's size (the file has the usual one; set both ways, a file is kept once read). */
  prepareStreet(street) {
    if (street?.tsid !== EVENT_HALL_TSID) return;
    const { bounds, platforms, layers, barriers } = eventHallStreet({ wide: isWideHall(activeEv) });
    Object.assign(street, { bounds, platforms, layers, barriers });
  },

  ecologyOverride(street) {
    if (!isHostEventStreetTsid(street?.tsid)) return null;
    return {
      label: activeEv?.title || 'Event Room',
      sourceTsid: street.tsid,
      counts: {},
      interior: true,
      interiorWhy: 'a closed room indoors (Host an Event)',
      quoins: 0,
      spawners: 0,
      apples: 0,
      musicblocks: 0,
      companions: false,
      reconstructed: true,
    };
  },

  travelGate(tsid, engine, meta = {}) {
    if (tsid === engine.streetTsid) return null;
    if (isHostEventStreetTsid(tsid)) {
      if (meta.bypassFeatureGates) return null;
      return activeEv ? null : { ok: false, msg: 'That event room is private.' };
    }
    if (here(engine) && activeEv && !leaving) {
      if (meta.via === 'race' && activeEv.phase === 'running') return null;
      return { ok: false, msg: HOST_EVENT_TEXT.noMapRoutes };
    }
    return null;
  },

  onTick(dtMs, now, engine) {
    if (isMp(engine) && engine.started) {
      ensureMp(engine);
      checkHashLink(engine);
    }
    if (engine.started) startQaDemo(engine);
    if (here(engine) && activeEv) {
      const still = reducedMotion();
      discoLight?.tick(now, { still });
      // A gentle sway for the animated ceiling pieces; the Disco Ball turns instead (drawRoomDecor).
      const t = now * 0.002;
      for (const item of decorSprites) {
        if (item.def.animated && item.def.id !== 'disco_ball') item.holder.rotation = still ? 0 : Math.sin(t * 0.8 + item.idx) * 0.03;
      }
      if (activeEv.solo && activeEv.phase === 'running' && activeEv.endsAt > 0 && now >= activeEv.endsAt) {
        handleEventOver(engine, { why: 'ended', title: activeEv.title, style: activeEv.style });
      }
      renderHud(engine, now);
    }
  },

  verbsFor(target, engine) {
    switch (target?.classId) {
      case DOOR_CLASS:
        return [{ id: 'leave', label: 'Leave event', primary: true, enabled: true, tooltip: 'Return to where you came from' }];
      case ATM_CLASS:
        return [{
          id: 'extend',
          label: 'Extend party',
          primary: true,
          enabled: activeEv?.phase === 'running',
          reason: activeEv?.phase === 'running' ? '' : 'Opens once the event starts.',
          tooltip: 'Add +10 or +30 minutes to the event clock',
        }];
      case GAME_CLASS: {
        const running = activeEv?.phase === 'running';
        const waitReason = running ? '' : 'Opens once the event starts.';
        if (target.state?.game === 'race') {
          return [{
            id: 'play',
            label: 'Buy Race Tickets',
            primary: true,
            enabled: running,
            reason: waitReason,
            tooltip: 'Open the Race Ticket Dispenser',
          }];
        }
        const mayhemOnline = !engine || isMp(engine);
        return [
          {
            id: 'play_crowns',
            label: 'Play Game of Crowns',
            primary: true,
            enabled: running,
            reason: waitReason,
            tooltip: 'Play Game of Crowns for 50 currants',
          },
          {
            id: 'play_mayhem',
            label: 'Play Math Mayhem',
            enabled: running && mayhemOnline,
            reason: !running
              ? waitReason
              : !mayhemOnline
                ? 'Math Mayhem needs other players. Play online to join a game.'
                : '',
            tooltip: 'Join a Math Mayhem game',
          },
        ];
      }
      case REFRESHMENT_CLASS: {
        const def = EVENT_PIECES[target.state?.piece];
        if (!def?.refreshment) return null;
        const takenSet = eventTakenSet(activeEv);
        const check = mayEnjoyRefreshment(activeEv, target.state?.row, target.state?.idx, takenSet);
        const already = takenSet.has(eventRefreshmentKey(activeEv, target.state?.row, target.state?.idx));
        return [{
          id: 'enjoy',
          label: already ? HOST_EVENT_TEXT.refreshmentEnjoyed : def.refreshment.verb,
          primary: true,
          enabled: check.ok,
          reason: check.ok ? '' : check.text,
          tooltip: HOST_EVENT_TEXT.refreshmentTooltip,
        }];
      }
      case GUEST_CLASS:
        return [{ id: 'talk', label: 'Talk to', primary: true, enabled: true }];
      default:
        return null;
    }
  },

  runVerb(target, verbId, engine) {
    switch (target?.classId) {
      case DOOR_CLASS:
        if (verbId === 'leave') leaveEventRoom(engine);
        return true;
      case ATM_CLASS:
        if (verbId === 'extend') openAtmModal(engine);
        return true;
      case GAME_CLASS:
        if (activeEv?.phase !== 'running') {
          engine.toast?.('Opens once the event starts.', 2800);
          return true;
        }
        if (verbId === 'play' && target.state?.game === 'race') {
          engine.query?.('openRaceStore', engine);
          return true;
        }
        if (verbId === 'play_crowns') {
          engine.query?.('activateCrownTeleporter', engine);
          return true;
        }
        if (verbId === 'play_mayhem') {
          engine.query?.('openMayhemStarter', engine);
          return true;
        }
        return false;
      case REFRESHMENT_CLASS: {
        if (verbId !== 'enjoy') return false;
        const rec = eventTakenRecord(activeEv);
        const res = consumeEventRefreshment(activeEv, target.state?.row, target.state?.idx, rec.keys, engine?.pc);
        if (!res.ok) {
          if (res.text) engine.toast?.(res.text, 2800);
          return true;
        }
        if (!rec.at) rec.at = Date.now();
        engine.save?.(); // the serving and its energy/mood land in the save together, before any reload
        engine.playSound?.(res.kind === 'drink' ? 'DRINK' : 'EAT', { volume: 0.45 });
        const gains = [
          res.energyGain > 0 ? `+${res.energyGain} energy` : '',
          res.moodGain > 0 ? `+${res.moodGain} mood` : '',
        ].filter(Boolean);
        const msg = gains.length ? `${res.line} (${gains.join(', ')})` : res.line;
        target.subtitle = HOST_EVENT_TEXT.refreshmentEnjoyed;
        engine.toast?.(msg, 3400);
        engine.pushActivity?.(msg);
        engine.refreshHud?.();
        return true;
      }
      case GUEST_CLASS:
        engine.say?.(target, target.state?.line || 'Great event!', 3000);
        return true;
      default:
        return false;
    }
  },

  deadEndRun(engine) {
    return here(engine) ? 'host_event' : null;
  },

  noStartingQuests(engine) {
    return here(engine) ? true : null;
  },

  /** A Party Space street an active event stands on is the event's room (classic venues; party-spaces-feature onStreetEnter). */
  hostEventHolds(tsid) {
    if (!activeEv) return null;
    const venue = EVENT_VENUES[activeEv.venue] || EVENT_VENUES.party_hall;
    return venue.streetTsid === tsid ? true : null;
  },

  /** Running inside an active event room under its hold: race tickets may start from here (races-feature). */
  hostEventRaceHere(engine) {
    return here(engine) && activeEv?.phase === 'running' && engine?.instanceHold === HOLD && !engine?.inScene?.() ? true : null;
  },

  realtimeStreet(engine) {
    return here(engine) && activeEv && !activeEv.solo && activeEv.street ? activeEv.street : null;
  },

  partyRadio(engine, street) {
    if (!activeEv) return null;
    const venue = EVENT_VENUES[activeEv.venue] || EVENT_VENUES.party_hall;
    const tsid = street?.tsid ?? engine?.streetTsid;
    if (tsid !== venue.streetTsid || (activeEv.phase === 'prep' && prepEditing)) return null;
    const radioPiece = (activeEv.decor?.pieces || []).find((p) => p.piece === 'house_radio');
    if (!radioPiece) return null;
    const { bounds: b, floorY: roomFloorY } = eventRoom(activeEv);
    const floorY = roomFloorY - b.t;
    const r = activeEv.radio || normalizeRadio();
    const keeper = isHost(engine, activeEv) || isCohost(engine, activeEv);
    return {
      mode: 'party',
      state: { on: r.on, pick: r.pick, blocks: [] },
      x: radioPiece.x - b.l,
      y: floorY,
      scale: 0.72,
      radio: r,
      keeper,
      may: !r.locked || keeper,
      seek: radioSeekSec(r, radioRecvAt),
      name: activeEv.title,
    };
  },

  partyRadioSet(next, engine) {
    if (!here(engine) || !activeEv) return null;
    const r = activeEv.radio || normalizeRadio();
    const on = Boolean(next?.on);
    const pick = typeof next?.pick === 'string' && next.pick ? next.pick : r.pick;
    const now = Date.now();
    activeEv.radio = { ...r, on, pick, by: myPlayerName(engine), at: now, now };
    radioRecvAt = now;
    if (!activeEv.solo) rtSend(engine, 'event_radio', { id: activeEv.id, on, pick });
    engine.query?.('vineRadioSync', engine);
    return true;
  },

  partyRadioLock(locked, engine) {
    if (!here(engine) || !activeEv) return null;
    activeEv.radio = { ...(activeEv.radio || normalizeRadio()), locked: Boolean(locked), lockedBy: locked ? myPlayerName(engine) : '' };
    if (!activeEv.solo) rtSend(engine, 'event_radio_lock', { id: activeEv.id, locked: Boolean(locked) });
    engine.query?.('vineRadioSync', engine);
    return true;
  },

  cameraHoldAllowed(engine) {
    return here(engine) && engine?.instanceHold === HOLD ? true : null;
  },

  snapPlaceHere(engine) {
    return here(engine) && activeEv ? { place: 'host_event', label: activeEv.title } : null;
  },

  /* Queries exposed to The Testers' Lab */
  openHostEventPlan(engine, opts) {
    openHostEventPlan(engine, opts);
    return true;
  },

  openHostEventCard(engine, card) {
    openGuestInviteCard(engine, card);
    return true;
  },

  openHostEventCode(engine, code) {
    return openEventByCode(engine, code);
  },

  activeHostEvent() {
    return activeEv;
  },

  /** Tests only. */
  _reset() {
    closeModal();
    closePopovers();
    hideTray();
    if (hud?.bar) hud.bar.remove();
    hud = null;
    activeEv = null;
    savedDraft = null;
    returnTo = null;
    leaving = false;
    mpWired = false;
    qaStarted = false;
    hashChecked = false;
    pendingEnter = null;
    selectedIdx = -1;
    prepEditing = true;
    trayFolded = false;
    undoStack = [];
    redoStack = [];
    radioRecvAt = 0;
    pendingDecorSaves = 0;
    sharedAccount = null;
    takenRefreshments.clear();
  },
  _setActive(ev) {
    activeEv = ev ? normalizeRemoteEvent(ev) : null;
    radioRecvAt = Date.now();
    return activeEv;
  },
  _renderHud(engine, now) {
    buildHud();
    renderHud(engine, now);
    return hud?.bar || null;
  },
  _openSwapCard(engine, idx) {
    selectedIdx = idx;
    openSwapCard(engine, idx);
    return swapCard;
  },
  _swapCard() {
    return swapCard;
  },
  _checkHashLink(engine) {
    return checkHashLink(engine);
  },
};
