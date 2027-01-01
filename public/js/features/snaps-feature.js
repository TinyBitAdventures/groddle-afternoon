/**
 * Snaps between real players (register G332). Solo (G1286) takes the same
 * Snap and saves it to the device instead (below); the album, the Menu's
 * Snaps, the Camera item and its travel are multiplayer only.
 *
 * - Taking a Snap: with the Snapshottery card (players/player.js 2148-2173
 *   getCameraAbilities), Enter in Camera Mode snaps the view (CameraMan.as
 *   492-550: the shutter, a flash, the polaroid with "click to enter a
 *   caption...", Save snap / discard, GlitchrSnapshotView.as 98-160) and the
 *   site keeps it (groddle-afternoon-site src/Snaps.php, as the client posted
 *   snaps.upload: debug/API.as 348-381) with the street and the spot. "Snap
 *   Saved!" follows (GlitchrSavedDialog.as 160-225). camera-mode-feature asks
 *   this feature (cameraSnap, cameraSnapHint).
 * - Menu, Snaps: your snaps, each in its own shape (the website's
 *   snaps/manage). A click opens the viewer (G1240): the picture whole on a
 *   dark scrim, its caption, street and date, Previous and Next (arrow keys,
 *   a swipe), Download, Copy link (public only), Make public or Make private,
 *   and Delete with a confirm step (Austin 2026-11-24: no Go there from your
 *   own Snaps; only the Camera's random Snap of someone else's travels). After Save, "Snap Saved!"
 *   offers View, Download and Make public / Copy link, as
 *   GlitchrSavedDialog.as 165-169 offered the photo's page, a download and a
 *   short URL. A Snap starts private; a public one shows on your profile
 *   page (the site's /players/<you>/snaps/<id>/) and may come up on other
 *   players' Cameras.
 * - The window's Buddies tab (I961, js/buddy-snaps.js): the snaps your buddies put on the website's
 *   Snaps page, to view full size, to send their owner an IM about, or to report. No notes or likes.
 * - The Camera: the Toy Vendor sells it (catalog_stores.js 1455-1458, 1100);
 *   "take a picture with" (items/camera.js 93-119) opens the snap travel
 *   screen (SnapTravelView.as): "In Soviet <street>, picture takes you!", a
 *   random Snap by another player 2 s later (the site's snaps/random, as
 *   snaps.randomForCamera?exclude_tsid=), Go there! or Forget it. Go there!
 *   (main.js 7605-7615) starts camera_recharging (90 s), counts Tottly's Toys,
 *   plays hit1 and teleports to the Snap's spot 500 ms later; Forget it
 *   (7617-7623) recharges for 15 s. Nothing in 10 s: "Your camera seems to
 *   have gone all wonky."
 *
 * - Filters: each Snapshottery filter pack card adds its filters (main.js
 *   6871-6893, js/snap-filters.js) to a row under the polaroid's picture
 *   (GlitchroidSnapshot.as setFiltersView, GlitchrFiltersView.as): Normal
 *   first, then the owned filters on the client's chicken thumbnail
 *   (assets/filterthumb.png, FilterThumbnailView.as setupBitmap); a chosen
 *   filter shows its strength slider, from its defaultAlpha (FilterSlider.as);
 *   Save snap keeps the picture as filtered (getOutputBitmapData). The client
 *   also sent the filter's tsid with the snap (API.saveCameraSnap); the site
 *   keeps only the picture.
 *
 * The site decides who may snap (the card and level 5 from the save), the
 * limits, and which Snap the Camera sees (public ones only); pictures are
 * checked and written again there, and served only through its own route.
 * A Snap is drawn at the view's own pixels on this screen (snapResolution),
 * up to the site's 1920x1200, and smaller only to fit 1 MB (snapSteps).
 * Canvas data: snapStage, snapTravelStreet, snapDialog, snapsCount,
 * snapsLast, snapViewer, snapSize, snapFile (solo's download). window.groddleSnaps.
 *
 * G1286 (Austin 2026-11-25: "I wasn't able to take a photo of the inside. Is that an issue with solo
 * mode?"): solo keeps no album and no account, so Enter in Camera Mode (and Shift+Enter or the
 * whole-house button at home) takes the same Snap, with the same Snapshottery card rule and the
 * owned filters, and shows it with Download (a blob: link to a JPEG named as the client named its
 * snapshot, snapFileName) and Close (openDownload). A remake addition (inventions:
 * camera-solo-download): Glitch had no solo game; its snaps always went to the site.
 * QA (solo only): &snapcard=1 gives the player the Snapshottery card on arrival (G1314's phone Snap).
 *
 * I342 (Austin 2026-12-11; ours, inventions snap-crop and snap-darkroom; rules in js/snap-darkroom.js):
 * - Crop on the snap card, before Save (solo's Download too): Crop shows a box over the picture as
 *   taken, with the shapes Free, Snap Frame and Square; Done shows the crop, and the filters work on it.
 *   Save sends only the cropped picture, with its recipe (`edit`: the crop as shares, the filter, its
 *   strength) and, when it differs, the picture as taken (`original`) for the Darkroom.
 * - The Darkroom (the album's Edit, the viewer's Edit; online only): a new caption, the crop again and
 *   a filter again from the packs you own, from the picture as taken when the site kept it, else from
 *   how the Snap looks now (it says which). Save changes replaces the Snap's picture (the site's
 *   snaps/<id>/edit); note `edited:<id>` tells the Snap Frames showing it (snap-frame-feature
 *   snapChanged). A Snap moderators hid has no Edit, and the site refuses one.
 * QA: groddleSnaps.openDarkroom(index), state().darkroom; canvas data snapCropped (x,y,w,h or ''),
 * snapCropShape, snapDarkroom ('closed', 'open:<id>:<mode>', 'saving', 'saved').
 */

import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { createKeptCache } from '../late-art.js?v=4b9015ba';
import { worldCanvasFont } from '../world-text.js?v=965e337a';
import { ITEM_CATALOG, countItem, ensureItem, itemIcon } from '../inventory.js?v=f2b875a0';
import { STREET_INDEX, resolveIndexTsid } from '../street-loader.js?v=59ab0eb2';
import {
  CAMERA_CLASS, CAPTION_MAX, FORGET_RECHARGE_SEC, RECHARGE_BUFF, SNAP_COPY as T, SNAP_MAX_BYTES, SNAP_MAX_H, TRAVEL,
  SNAPSHOTTERY, albumSnaps, base64Bytes, canSnap, cleanCaption, isSnapDownload, isSnapUrl, jpegBase64, savedActions, snapAuthor, snapDate, snapEmptyCopy, snapLocationLabel, snapPlace,
  snapFileName, snapResolution, snapShareUrl, snapStanding, snapSteps, snapStreet, takePictureState, viewerActions, viewerStep, withCamera, WHOLE_SNAP,
} from '../snaps.js?v=5b533962';
import { isPhoneDevice } from '../touch-controls.js?v=cf6209e4';
import { VINTAGE_TEXT, applyBuzzedBlur, applyFilter, filterComponents, filtersFor, isSnapBuzzed } from '../snap-filters.js?v=5723b041';
import {
  CROP_KEY_STEP, CROP_SHAPES, CROP_TEXT as CT, DARKROOM_TEXT as D,
  canCrop, cropFromShares, cropShares, darkroomChange, darkroomState, growCrop, isWhole, moveCrop, resizeCrop, shapeCrop, shapeOf, shapeRatio, wholeCrop,
} from '../snap-darkroom.js?v=d9a67fe0';
import { HOME_SHOT_COPY, buildingShotState, homeShotState } from '../home-shot.js?v=d093837b';
import { renderHomeLocation, renderHomeShot } from '../home-shot-render.js?v=6cb445f3';
import { SNAP_SEND_STYLE, SNAP_SEND_TEXT, createSendPanel } from '../snap-send.js?v=41e51375';
import { analyzeSnapSubjects } from '../snap-subjects.js?v=4cfc3d46';

import { BUDDY_SNAPS_TEXT as BT, buddySnaps, joinSnaps } from '../buddy-snaps.js?v=121a02a6';
import { openReportView } from '../note-view.js?v=2c43f4c5';
import { SNAP_FRAME_TEXT, reportAnswerText } from '../snap-frame.js?v=6b274150';
import { readVisitScene } from '../neighbours-mp.js?v=72fc7790';

export const SNAPS_FEATURE_ID = 'snaps';
const VERB = 'take_picture';
const CAMERA_MODE_VERB = 'camera_mode';

function isTouchDevice(win = globalThis) {
  if (isPhoneDevice(win)) return true;
  if (win?.GRODDLE_DEVICE === 'tablet') return true;
  try {
    return Boolean(win?.matchMedia?.('(pointer: coarse)')?.matches || win?.window?.matchMedia?.('(pointer: coarse)')?.matches);
  } catch {
    return false;
  }
}

const STYLE = `
.snap-travel { position: absolute; inset: 0; z-index: calc(var(--z-screen) + 2); background: color-mix(in srgb, var(--c-black) 75%, transparent); color: var(--text-inverse); font: var(--fs-base)/var(--lh-normal) var(--font-ui); opacity: 0; transition: opacity 0.3s linear; pointer-events: auto; }
.snap-travel.is-in { opacity: 1; }
.snap-travel [hidden], .snap-shade [hidden] { display: none !important; }
.snap-travel-text { position: absolute; left: 30px; right: 30px; top: 50%; transform: translateY(-50%); text-align: center; font-size: var(--fs-2xl); font-weight: 700; text-shadow: 0 2px 2px var(--c-black); }
.snap-travel-place { position: absolute; left: 53px; right: 53px; top: 30px; text-align: center; font-size: var(--fs-2xl); font-weight: 700; text-shadow: 0 2px 3px var(--c-black), 0 0 3px color-mix(in srgb, var(--c-black) 30%, transparent); }
.snap-travel-place small { display: block; font-size: var(--fs-base); font-weight: 600; opacity: 0.9; }
.snap-travel-frame { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); background: var(--surface-bright); padding: var(--sp-8); max-width: calc(100% - 40px); box-sizing: border-box; }
.snap-travel-frame img { display: block; max-width: 100%; max-height: 52vh; background: linear-gradient(135deg, var(--c-grey-35), var(--c-black)); opacity: 0; transition: opacity 0.5s linear 0.2s; }
.snap-travel-frame img.is-in { opacity: 1; }
.snap-travel-buttons { position: absolute; left: 50%; bottom: 30px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: var(--sp-6); }
.snap-travel-go { width: 150px; border: 0; border-radius: var(--radius-md); padding: 0.55rem 0.8rem; font: 700 var(--fs-lg)/var(--lh-tight) var(--font-ui); color: var(--text-inverse); background: linear-gradient(var(--c-lime-76), var(--c-green-61)); box-shadow: 0 2px 0 var(--c-green-48b); cursor: pointer; }
.snap-travel-go:disabled { filter: grayscale(0.8); cursor: default; }
.snap-travel-forget { border: 0; border-radius: var(--radius-lg); padding: var(--sp-1) var(--sp-4); background: var(--overlay-dim); color: var(--text-inverse); font: 600 var(--fs-md)/var(--lh-normal) var(--font-system); text-shadow: 0 2px 2px var(--c-black); cursor: pointer; }
.snap-travel-forget:hover { background: color-mix(in srgb, var(--c-black) 70%, transparent); }
.snap-travel-author { position: absolute; right: 0; bottom: 0; padding: var(--sp-2) var(--sp-3); border-radius: var(--radius-lg) 0 0 0; background: var(--overlay-dim); font: var(--fs-sm)/var(--lh-snug) var(--font-system); text-shadow: 0 1px 1px var(--c-black); }
.snap-flash { position: absolute; inset: 0; z-index: calc(var(--z-screen) + 10); background: var(--surface-bright); pointer-events: none; opacity: 0; transition: opacity 0.1s linear; }
.snap-flash.is-on { opacity: 1; }
.snap-flash.is-off { opacity: 0; transition: opacity 0.6s linear 0.3s; }
.snap-shade { position: absolute; inset: 0; z-index: calc(var(--z-screen) + 4); background: color-mix(in srgb, var(--c-black) 55%, transparent); display: flex; align-items: center; justify-content: center; padding: calc(var(--sp-8) + var(--safe-t, 0px)) calc(var(--sp-8) + var(--safe-r, 0px)) calc(var(--sp-8) + var(--safe-b, 0px)) calc(var(--sp-8) + var(--safe-l, 0px)); pointer-events: auto; }
/* #1117: an upright snap made the card taller than a phone; the card fits the screen's height and scrolls inside. */
.snap-polaroid { box-sizing: border-box; max-height: 100%; max-height: min(100%, calc(100dvh - 2 * var(--sp-8) - var(--safe-t, 0px) - var(--safe-b, 0px))); overflow-y: auto; overscroll-behavior: contain; background: var(--surface-card); color: var(--text); border-radius: var(--radius-xs); padding: var(--sp-7) var(--sp-7) var(--sp-6); width: min(560px, 100%); box-shadow: 0 10px 30px color-mix(in srgb, var(--c-black) 45%, transparent); font: var(--fs-md)/var(--lh-normal) var(--font-system); text-align: center; }
.snap-polaroid img { display: block; width: 100%; height: auto; background: var(--surface-dark); }
.snap-polaroid > img { width: auto; max-width: 100%; max-height: 45vh; max-height: 45dvh; margin: 0 auto; object-fit: contain; }
.snap-polaroid input[type="text"] { box-sizing: border-box; width: 100%; margin: var(--sp-5) 0 0; padding: 0.45rem 0.55rem; border: 0; border-radius: var(--radius-sm); box-shadow: inset 0 0 0 1px var(--c-mauve-85); font: italic var(--fs-base)/var(--lh-snug) var(--font-ui); background: var(--surface-bright); color: var(--text); }
.snap-hide-location { display: flex; align-items: flex-start; gap: var(--sp-3); margin: var(--sp-4) 0 0; text-align: left; cursor: pointer; font: var(--fs-sm)/var(--lh-snug) var(--font-system); color: var(--text); }
.snap-hide-location input[type="checkbox"] { width: auto; flex: none; margin: 0.15rem 0 0; padding: 0; box-shadow: none; accent-color: var(--accent); cursor: pointer; }
.snap-hide-location-copy { display: flex; flex-direction: column; gap: 2px; }
.snap-hide-location-copy strong { font-weight: 600; color: var(--text); }
.snap-hide-location-copy small { font-size: var(--fs-xs); color: var(--text-subtle); }
.snap-polaroid h2 { margin: 0 0 var(--sp-4); font: 700 var(--fs-xl)/var(--lh-tight) var(--font-ui); color: var(--c-violet-36); }
.snap-polaroid p { margin: var(--sp-4) 0 0; white-space: pre-line; }
.snap-row { display: flex; gap: var(--sp-7); align-items: center; justify-content: center; margin-top: var(--sp-6); flex-wrap: wrap; }
.snap-save { border: 0; border-radius: var(--radius-md); padding: var(--sp-4) var(--sp-8); font: 700 var(--fs-base)/var(--lh-tight) var(--font-ui); color: var(--text-inverse); background: linear-gradient(var(--c-lime-76), var(--c-green-61)); box-shadow: 0 2px 0 var(--c-green-48b); cursor: pointer; }
.snap-save:disabled { filter: grayscale(0.7); cursor: default; }
.snap-polaroid a.snap-save { display: inline-block; text-decoration: none; }
.snap-link { border: 0; background: transparent; color: var(--c-violet-50); font: 600 var(--fs-md)/var(--lh-tight) var(--font-system); cursor: pointer; text-decoration: underline; padding: 0.2rem; }
.snap-shade-win { position: fixed; inset: 0; z-index: calc(var(--z-dialog) + 4); background: color-mix(in srgb, var(--c-mauve-23) 28%, transparent); display: flex; align-items: flex-start; justify-content: center; padding: calc(7vh + var(--safe-t, 0px)) var(--sp-8) var(--sp-8); padding-top: calc(7dvh + var(--safe-t, 0px)); pointer-events: auto; }
.snap-shade-win[hidden] { display: none; }
.snap-win { width: min(680px, 100%); max-height: calc(84vh - var(--safe-t, 0px)); max-height: calc(84dvh - var(--safe-t, 0px)); display: flex; flex-direction: column; border-radius: var(--radius-xl); background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-3), 0 0 0 1px color-mix(in srgb, var(--c-violet-50) 18%, transparent); font: var(--fs-md)/var(--lh-normal) var(--font-system); }
.snap-win-head { display: flex; gap: var(--sp-5); align-items: center; padding: var(--sp-6) var(--sp-7) var(--sp-3); }
.snap-win-head h2 { margin: 0; font: 700 var(--fs-lg)/var(--lh-tight) var(--font-ui); color: var(--c-violet-36); }
.snap-win-head span { color: var(--text-subtle); font-size: var(--fs-sm); }
.snap-tabs { flex: none; display: flex; gap: 2px; padding: 3px; border-radius: var(--radius-pill); background: var(--surface-sunken); }
.snap-tabs button { height: 28px; padding: 0 var(--sp-5); border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--text-muted); font: var(--fw-heavy) var(--fs-sm)/var(--lh-tight) var(--font-ui); cursor: pointer; white-space: nowrap; }
.snap-tabs button:hover { color: var(--text); }
.snap-tabs button[aria-selected="true"] { background: var(--surface-raised); color: var(--text); box-shadow: var(--shadow-1); }
.snap-tabs button:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }
.snap-shade-win .snap-win .snap-win-head h2 { flex: 0 1 auto; }
:root.touch-phone .snap-tabs button { height: 34px; }
/* A narrow phone's header holds the title, the tabs and Camera Mode on one line without the little picture. */
@media (max-width: 480px) { .snap-win .ui-sheet-icon { display: none; } .snap-win .ui-sheet-head > button { white-space: nowrap; } }
.snap-more-row { display: flex; justify-content: center; margin-top: var(--sp-6); }
.snap-win-x { margin-left: auto; border: 0; background: transparent; font: 700 var(--fs-xl)/var(--lh-none) var(--font-system); color: var(--text-subtle); cursor: pointer; padding: var(--sp-1) var(--sp-3); border-radius: var(--radius-sm); }
.snap-win-camera { margin-left: auto; }
.snap-win-camera + .snap-win-x { margin-left: 0; }
.snap-empty-camera { margin-top: var(--sp-2); }
.snap-win-body { overflow-y: auto; padding: var(--sp-3) var(--sp-7) var(--sp-7); }
.snap-win-foot { display: flex; justify-content: space-between; align-items: center; gap: var(--sp-5); padding: var(--sp-3) var(--sp-7) var(--sp-5); color: var(--text-subtle); font-size: var(--fs-sm); }
.snap-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--sp-5); align-items: start; }
.snap-card { background: var(--surface-bright); border-radius: var(--radius-sm); box-shadow: var(--shadow-1); padding: var(--sp-3) var(--sp-3) var(--sp-4); display: flex; flex-direction: column; gap: var(--sp-2); }
.snap-card-open { display: block; position: relative; width: 100%; border: 0; padding: 0; background: transparent; cursor: zoom-in; border-radius: var(--radius-xs); }
.snap-card-open:focus-visible { outline: 2px solid var(--c-violet-50); outline-offset: 2px; }
.snap-card img { display: block; width: 100%; height: auto; max-height: min(420px, 60vh); object-fit: contain; background: var(--c-grey-90); border-radius: var(--radius-xs); }
.snap-card-badge { position: absolute; left: var(--sp-2); top: var(--sp-2); padding: 1px var(--sp-3); border-radius: var(--radius-lg); background: color-mix(in srgb, var(--c-black) 65%, transparent); color: var(--text-inverse); font: 700 var(--fs-xs)/var(--lh-snug) var(--font-system); }
.snap-card-badge.snap-card-hidden { background: color-mix(in srgb, var(--c-red-37) 85%, transparent); }
.snap-card b { font-size: var(--fs-sm); color: var(--c-violet-36); }
.snap-card i { font-size: var(--fs-sm); color: var(--c-mauve-46); overflow-wrap: anywhere; }
.snap-card > .snap-link { align-self: flex-start; }
.snap-card .snap-link { font-size: var(--fs-sm); }
.snap-card-links { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2) var(--sp-6); }
.snap-card-links[hidden] { display: none; }
.snap-card-ask p { margin: 0 0 var(--sp-2); font-size: var(--fs-sm); line-height: var(--lh-snug); color: var(--text-muted); }
@media (pointer: coarse) { .snap-card-links .snap-link { display: inline-flex; align-items: center; min-height: 36px; box-sizing: border-box; } }
.snap-viewer { position: fixed; inset: 0; z-index: calc(var(--z-dialog) + 6); display: flex; flex-direction: column; background: color-mix(in srgb, var(--c-black) 94%, transparent); color: var(--text-inverse); font: var(--fs-md)/var(--lh-normal) var(--font-system); pointer-events: auto; padding: var(--safe-t, 0px) var(--safe-r, 0px) var(--safe-b, 0px) var(--safe-l, 0px); }
.snap-viewer[hidden], .snap-viewer [hidden] { display: none !important; }
.snap-viewer-stage { position: relative; flex: 1 1 auto; min-height: 0; display: flex; align-items: center; justify-content: center; padding: var(--sp-6) 64px var(--sp-3); touch-action: pan-y; }
.snap-viewer-img { display: block; max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; background: var(--c-black); box-shadow: 0 6px 30px color-mix(in srgb, var(--c-black) 60%, transparent); user-select: none; -webkit-user-drag: none; }
.snap-viewer-x, .snap-viewer-step { position: absolute; display: inline-grid; place-items: center; border: 0; border-radius: 999px; background: color-mix(in srgb, var(--c-black) 55%, transparent); color: var(--text-inverse); cursor: pointer; }
.snap-viewer-x { top: calc(var(--sp-4) + var(--safe-t, 0px)); right: calc(var(--sp-4) + var(--safe-r, 0px)); width: 44px; height: 44px; font: 400 var(--fs-4xl)/1 var(--font-system); z-index: var(--z-raised); }
.snap-viewer-step { top: 50%; transform: translateY(-50%); width: 48px; height: 48px; font: 700 var(--fs-3xl)/1 var(--font-system); }
.snap-viewer-step[data-snap-step="prev"] { left: var(--sp-3); }
.snap-viewer-step[data-snap-step="next"] { right: var(--sp-3); }
.snap-viewer-step:disabled { opacity: 0.25; cursor: default; }
.snap-viewer-x:hover, .snap-viewer-step:hover:not(:disabled) { background: color-mix(in srgb, var(--c-black) 80%, transparent); }
.snap-viewer :focus-visible { outline: 2px solid var(--c-gold-55); outline-offset: 2px; }
.snap-viewer-info { flex: none; display: flex; flex-direction: column; align-items: center; gap: var(--sp-2); padding: var(--sp-3) var(--sp-6) calc(var(--sp-6) + var(--safe-b, 0px)); text-align: center; }
.snap-viewer-caption { margin: 0; font: 700 var(--fs-lg)/var(--lh-snug) var(--font-ui); overflow-wrap: anywhere; max-width: 60em; }
.snap-viewer-meta, .snap-viewer-state { margin: 0; font-size: var(--fs-sm); opacity: 0.85; }
.snap-viewer-actions, .snap-viewer-confirm { display: flex; flex-wrap: wrap; gap: var(--sp-3); justify-content: center; margin-top: var(--sp-2); }
.snap-viewer-btn { display: inline-flex; align-items: center; min-height: 36px; padding: 0 var(--sp-6); border: 1px solid color-mix(in srgb, var(--c-white) 45%, transparent); border-radius: 999px; background: transparent; color: var(--text-inverse); font: 700 var(--fs-sm)/var(--lh-tight) var(--font-ui); text-decoration: none; cursor: pointer; }
.snap-viewer-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--c-white) 14%, transparent); }
.snap-viewer-btn:disabled { opacity: 0.45; cursor: default; }
.snap-viewer-back { display: none; background: var(--text-inverse); color: var(--c-black); }
:root:is(.touch-phone, .touch-tablet) .snap-viewer-back { display: inline-flex; }
:root:is(.touch-phone, .touch-tablet) .snap-viewer-btn { min-height: 44px; }
.snap-viewer-btn[data-snap-action="delete"], .snap-viewer-btn[data-snap-confirm="yes"] { border-color: color-mix(in srgb, var(--c-red-50) 80%, transparent); }
.snap-viewer-confirm p { width: 100%; margin: 0; font-weight: 700; }
.snap-viewer-msg { min-height: 1.3em; margin: 0; font-size: var(--fs-sm); }
.snap-viewer-msg input { width: min(420px, 90vw); margin-top: var(--sp-2); padding: var(--sp-2) var(--sp-3); border: 0; border-radius: var(--radius-sm); font: inherit; color: var(--text); background: var(--surface-bright); }
.snap-saved-links { display: flex; flex-wrap: wrap; gap: var(--sp-5); justify-content: center; margin-top: var(--sp-4); }
.snap-saved-where { max-width: 34em; margin: var(--sp-3) auto 0; font: 400 var(--fs-sm)/var(--lh-snug) var(--font-system); opacity: 0.85; }
.snap-saved-where[hidden] { display: none; }
.snap-saved-links a { color: var(--c-violet-50); font: 600 var(--fs-md)/var(--lh-tight) var(--font-system); padding: 0.2rem; }
.snap-note { color: var(--text-subtle); margin: var(--sp-3) 0; }
.snap-filters { display: flex; gap: var(--sp-4); justify-content: center; flex-wrap: wrap; margin: var(--sp-4) 0 0; }
.snap-filter { display: flex; flex-direction: column; align-items: center; gap: var(--sp-1); border: 0; background: transparent; padding: 0; cursor: pointer; font: 600 var(--fs-xs)/var(--lh-tight) var(--font-system); color: var(--text-subtle); }
.snap-polaroid .snap-filter img { width: 46px; height: 46px; border-radius: var(--radius-md); border: 4px solid var(--surface-bright); box-shadow: 0 0 0 1px var(--c-mauve-85); background: var(--surface-dark); }
.snap-filter.is-on { color: var(--text); }
.snap-polaroid .snap-filter.is-on img { box-shadow: 0 0 0 2px var(--c-gold-55); }
.snap-filter:disabled { cursor: progress; }
.snap-filter-strength { display: flex; align-items: center; justify-content: center; gap: var(--sp-3); margin: var(--sp-3) 0 0; font-size: var(--fs-sm); color: var(--text-subtle); }
.snap-filter-strength[hidden] { display: none; }
.snap-filter-strength input { width: min(220px, 60%); accent-color: var(--accent); }
/* I342: Crop on the card and in the Darkroom. */
.snap-crop-wrap { position: relative; width: fit-content; max-width: 100%; margin: 0 auto; overflow: hidden; touch-action: none; }
.snap-polaroid .snap-crop-wrap > img { display: block; width: auto; max-width: 100%; max-height: 45vh; max-height: 45dvh; object-fit: contain; }
.snap-crop-box { position: absolute; box-sizing: border-box; border: 2px solid var(--surface-bright); box-shadow: 0 0 0 9999px color-mix(in srgb, var(--c-black) 55%, transparent); cursor: move; touch-action: none; }
.snap-crop-box[hidden] { display: none; }
.snap-crop-box:focus-visible { outline: 2px solid var(--c-gold-55); outline-offset: -5px; }
.snap-crop-box::before, .snap-crop-box::after { content: ''; position: absolute; pointer-events: none; border: 0 solid color-mix(in srgb, var(--c-white) 45%, transparent); }
.snap-crop-box::before { left: 33.33%; right: 33.33%; top: 0; bottom: 0; border-left-width: 1px; border-right-width: 1px; }
.snap-crop-box::after { top: 33.33%; bottom: 33.33%; left: 0; right: 0; border-top-width: 1px; border-bottom-width: 1px; }
/* I342: the handles sit inside the box: the stage clips at the picture's edge (its shade is the box's shadow). */
.snap-crop-h { position: absolute; width: 22px; height: 22px; box-sizing: border-box; border: 3px solid var(--surface-bright); background: var(--c-violet-50); border-radius: var(--radius-sm); touch-action: none; }
.snap-crop-h[data-corner="nw"] { left: -2px; top: -2px; cursor: nwse-resize; }
.snap-crop-h[data-corner="ne"] { right: -2px; top: -2px; cursor: nesw-resize; }
.snap-crop-h[data-corner="sw"] { left: -2px; bottom: -2px; cursor: nesw-resize; }
.snap-crop-h[data-corner="se"] { right: -2px; bottom: -2px; cursor: nwse-resize; }
.snap-crop-row { display: flex; flex-wrap: wrap; gap: var(--sp-3); align-items: center; justify-content: center; margin: var(--sp-4) 0 0; }
.snap-crop-row [hidden] { display: none; }
.snap-chip { border: 1px solid var(--c-mauve-85); border-radius: 999px; padding: var(--sp-1) var(--sp-5); background: var(--surface-bright); color: var(--text); font: 600 var(--fs-sm)/var(--lh-tight) var(--font-system); cursor: pointer; min-height: 32px; }
.snap-chip[aria-checked="true"], .snap-chip[aria-pressed="true"] { border-color: var(--c-violet-50); box-shadow: inset 0 0 0 1px var(--c-violet-50); color: var(--c-violet-36); }
.snap-chip:focus-visible { outline: 2px solid var(--c-violet-50); outline-offset: 2px; }
.snap-chip:disabled { opacity: 0.5; cursor: default; }
.snap-crop-shapes { display: inline-flex; gap: var(--sp-2); flex-wrap: wrap; justify-content: center; }
.snap-darkroom { position: fixed; inset: 0; z-index: calc(var(--z-dialog) + 8); }
.snap-darkroom-note { color: var(--text-subtle); font-size: var(--fs-sm); margin: 0 0 var(--sp-4); }
.snap-darkroom .snap-darkroom-caption { display: block; margin-top: var(--sp-5); text-align: left; font-size: var(--fs-sm); color: var(--text-subtle); }
.snap-darkroom .snap-darkroom-caption input { margin-top: var(--sp-2); }
.snap-darkroom h2[tabindex="-1"]:focus { outline: none; } /* the title takes focus to be read out, not to be used */
.snap-viewer-bar { display: flex; flex-wrap: wrap; gap: var(--sp-3); justify-content: center; align-items: center; margin-top: var(--sp-2); }
.snap-viewer-bar .snap-viewer-actions { margin-top: 0; }
${SNAP_SEND_STYLE}`;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

const root = () => document.getElementById('game-root') || document.body;

let session = null;

function multiplayer(engine) {
  return engine?.mode === 'multiplayer';
}

/** The session for this game: an online one in multiplayer, a solo one (G1286) in solo, never the other's. */
function sessionFor(engine) {
  if (!session) return null;
  return Boolean(session.solo) === !multiplayer(engine) ? session : null;
}

/** G1286: solo's session: no account, album or Menu row; the Snap goes to the device (openDownload). */
function createSoloSession(engine) {
  const s = { solo: true, dialog: null, last: '', size: '', download: '', lastSubjects: null };
  if (!document.getElementById('snaps-style')) {
    const style = el('style', { id: 'snaps-style' });
    style.textContent = STYLE;
    document.head.append(style);
  }
  exposeQA('groddleSnaps', {
    state: () => ({ solo: true, dialog: s.dialog?.stage || 'closed', last: s.last, size: s.size, download: s.download, lastSubjects: s.lastSubjects }),
    snap: () => snapNow(engine, s, {}),
    snapWhole: () => snapWhole(engine, s, {}),
  });
  publish(engine, s);
  return s;
}

function createSession(engine) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  const s = {
    account,
    album: null,
    travel: null, // { el, snap, timers, stage }
    dialog: null, // { el, stage }
    win: null,
    viewer: null, // { el, index, close() }
    last: '',
    size: '',
    lastSubjects: null,
  };
  if (!document.getElementById('snaps-style')) {
    const style = el('style', { id: 'snaps-style' });
    style.textContent = STYLE;
    document.head.append(style);
  }
  const menu = document.getElementById?.('more-list');
  if (menu && !document.getElementById('snaps-btn')) {
    const btn = el('button', { id: 'snaps-btn', type: 'button', class: 'chrome-btn', title: T.menuTip }, T.menu);
    btn.addEventListener('click', () => openAlbum(engine, s));
    const before = document.getElementById?.('signout-btn');
    if (before && before.parentElement === menu) menu.insertBefore(btn, before);
    else menu.append(btn);
  }
  // G738: a QA lever (js/qa-gate.js): solo, or online on a local host only.
  exposeQA('groddleSnaps', {
    state: () => ({ stage: s.travel?.stage || 'idle', dialog: s.dialog?.stage || 'closed', album: s.album, last: s.last, travelSnap: s.travel?.snap || null, viewer: s.viewer ? s.viewer.index : -1, size: s.size, lastSubjects: s.lastSubjects, darkroom: s.darkroom ? { id: s.darkroom.id, mode: s.darkroom.mode, ready: Boolean(s.darkroom.editor) } : null }),
    buddySnaps: () => s.buddySnaps,
    album: () => loadAlbum(s, true),
    openAlbum: () => openAlbum(engine, s),
    openViewer: (index = 0) => openViewer(engine, s, index),
    // I342: the Darkroom on the album's Snap at `index`.
    openDarkroom: (index = 0) => openDarkroom(engine, s, s.album?.snaps?.[index]?.id),
    takePicture: () => openTravel(engine, s),
    snap: () => snapNow(engine, s, {}),
    snapWhole: () => snapWhole(engine, s, {}),
  });
  publish(engine, s);
  return s;
}

/** I1343: the Snap button beside a chat line (js/chat-snap-pick.js), once the Social drawer is there. */
function readySnapPick(engine, s) {
  if (s.picks || !engine.social?.setSnapPick) return;
  s.picks = true;
  // The Guide's pretend world snaps to the device but has an album too (js/guide-pretend.js).
  const account = s.account || createMinnAccount({ baseUri: document.baseURI, nonce: '' });
  engine.social.setSnapPick({
    album: () => account.snaps(),
    share: async (id) => {
      const out = await account.setSnapPublic(id, true);
      setAlbum(s, out);
      note(engine, s, `public:${id}`);
      return out;
    },
  });
}

function publish(engine, s) {
  engine.setData?.('snapStage', s.travel?.stage || 'idle');
  engine.setData?.('snapTravelStreet', s.travel?.snap?.street || '');
  engine.setData?.('snapDialog', s.dialog?.stage || 'closed');
  engine.setData?.('snapsCount', s.album ? String(s.album.snaps.length) : '');
  engine.setData?.('snapsLast', s.last);
  engine.setData?.('snapViewer', s.viewer ? String(s.viewer.index) : '');
  engine.setData?.('snapSize', s.size);
  engine.setData?.('snapFile', s.download || '');
  engine.setData?.('snapMeteor', s.meteor ? '1' : '0');
  engine.setData?.('snapSubjects', s.lastSubjects ? s.lastSubjects.events.join(',') : '');
}

function note(engine, s, line) {
  s.last = line;
  publish(engine, s);
  // #897: a Snap made public or private, or deleted: the Snap Frames showing it look again
  // (features/snap-frame-feature.js snapChanged, which also tells the visitors at your home).
  // I342: and a Snap changed in the Darkroom (edited), whose picture is new.
  const m = /^(public|private|deleted|edited):(\d+)$/.exec(String(line || ''));
  if (m) engine?.query?.('snapChanged', { id: Number(m[2]), what: m[1] }, engine);
}

/** The album from a site answer ({ snaps, max }): the site's own pictures only. */
function setAlbum(s, a) {
  s.album = { snaps: albumSnaps(a?.snaps), max: Number(a?.max) || 120 };
  return s.album;
}

async function loadAlbum(s, fresh = false) {
  if (s.album && !fresh) return s.album;
  return setAlbum(s, await s.account.snaps());
}

function upgrades(engine) {
  return engine.pc?.imaginationUpgrades || [];
}

function dead(engine) {
  return engine.query?.('isDead', engine) === true;
}

function streetMeta(tsid) {
  const key = resolveIndexTsid(tsid);
  return key && tsid ? STREET_INDEX.streets?.[key] || null : null;
}

/* ------------------------------------------------------------------ */
/* Taking a Snap                                                       */
/* ------------------------------------------------------------------ */

/** Read RGBA pixels from a snapshot canvas (falling back to a 2D copy when the source has no 2D context). */
function readSnapPixels(canvas) {
  const ctx = canvas.getContext?.('2d');
  if (typeof ctx?.getImageData === 'function') {
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const copyCtx = copy.getContext?.('2d');
  if (typeof copyCtx?.drawImage !== 'function' || typeof copyCtx?.getImageData !== 'function') return null;
  copyCtx.drawImage(canvas, 0, 0, canvas.width, canvas.height);
  return copyCtx.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * The view as a JPEG no larger than the site keeps (G1240): drawn at the
 * renderer's own resolution (the screen's pixels: 1920x1200 for the
 * computer view on a 2x screen), capped at the site's 1920x1200, and made
 * smaller or lower quality only when that is over 1 MB (snapSteps).
 *
 * #1307 (CameraMan.as 513-538): when buff_buzzed or buff_smashed is active,
 * apply a 50/50 random horizontal or vertical 64 px 1D blur with the sharp
 * photo overlaid at 50% alpha (viewport Snaps only; snapWhole stays crisp).
 */
function drawSnap(engine) {
  const resolution = snapResolution({ viewW: engine.viewWidth, resolution: engine.renderer?.resolution || globalThis.devicePixelRatio || 1 });
  const view = engine.snapshotView?.({ resolution });
  if (!view?.width || !view?.height) return null;
  if (isSnapBuzzed(engine)) {
    const pixels = readSnapPixels(view);
    if (pixels?.data?.length) return encodeSnap(canvasOf(applyBuzzedBlur(pixels)));
  }
  return encodeSnap(view);
}

/* ------------------------------------------------------------------ */
/* Filters (js/snap-filters.js)                                          */
/* ------------------------------------------------------------------ */

const FILTER_THUMB = 'assets/ui/snaps/filter-thumb.webp';
/** FilterThumbnailView.as: the thumbnail is filtered at 300 px (FILTER_SCALEUP_DIMENSION), shown at 46. */
const THUMB_WORK = 300;
/** R77: the thumbnail's picture, kept once in; a failed load is asked again on a later look (js/late-art.js). */
const thumbImage = createKeptCache((url) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error(`filter thumbnail ${url}`));
  img.src = url;
}));

function loadThumb() {
  return thumbImage.get(FILTER_THUMB);
}

/** VintageFilter.as addBorder: the caption drawn on its 300x250 border bitmap. */
function drawVintageText(spec) {
  const c = document.createElement('canvas');
  c.width = spec.width;
  c.height = spec.height;
  const ctx = c.getContext('2d');
  ctx.setTransform(spec.scaleX, 0, 0, spec.scaleY, 0, 0);
  ctx.fillStyle = spec.color;
  ctx.font = worldCanvasFont(11);
  ctx.textBaseline = 'top';
  ctx.fillText(spec.text, 6, 2);
  return ctx.getImageData(0, 0, spec.width, spec.height);
}

const FILTER_OPTS = { drawText: drawVintageText };

function imageDataOf(canvas) {
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
}

function canvasOf(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const data = typeof ImageData === 'function' ? new ImageData(img.data, img.width, img.height) : { width: img.width, height: img.height, data: img.data };
  c.getContext('2d').putImageData(data, 0, 0);
  return c;
}

/** One filter's thumbnail: the chicken scaled to 300, through the filter at full strength, shown at 46 px. */
async function drawThumb(target, tsid) {
  const img = await loadThumb();
  if (!img) return;
  const big = document.createElement('canvas');
  big.width = THUMB_WORK;
  big.height = THUMB_WORK;
  const ctx = big.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, THUMB_WORK, THUMB_WORK);
  const out = tsid ? canvasOf(applyFilter(imageDataOf(big), tsid, 1, FILTER_OPTS)) : big;
  // An <img>, not a canvas: #game-root canvas is the game's own (style.css, and QA reads the first one).
  const small = document.createElement('canvas');
  small.width = 92;
  small.height = 92;
  const t = small.getContext('2d');
  t.imageSmoothingQuality = 'high';
  t.drawImage(out, 0, 0, small.width, small.height);
  target.src = small.toDataURL('image/png');
}

/**
 * The picture as the site keeps it: a JPEG under the cap, its own size first, smaller or lower
 * quality until it fits (snapSteps). `limits` (G1284: WHOLE_SNAP for a whole-home Snap) are the
 * size and bytes the site takes; the result carries them, so a filter re-encodes under the same.
 */
function encodeSnap(canvas, limits = null) {
  let c = null;
  const maxBytes = limits?.maxBytes || SNAP_MAX_BYTES;
  for (const step of snapSteps(canvas.width, canvas.height, limits || {})) {
    if (!c || c.width !== step.w || c.height !== step.h) {
      // On white (a JPEG has no alpha: Shift's edge would go black).
      c = document.createElement('canvas');
      c.width = step.w;
      c.height = step.h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, c.width, c.height);
    }
    const url = c.toDataURL('image/jpeg', step.quality);
    const b64 = jpegBase64(url);
    if (b64 && base64Bytes(b64) <= maxBytes) return { url, b64, w: c.width, h: c.height, canvas: c, quality: step.quality, ...(limits ? { limits } : {}) };
  }
  return null;
}

/**
 * The polaroid's filter row (GlitchrFiltersView.as): Normal and the owned
 * filters; a click bakes that filter into the picture at its defaultAlpha
 * (onThumbnailClicked), the slider changes the strength
 * (onFilterAlphaChanged). Returns { el, picture() } (picture: the Snap as it
 * would be saved now), or null with no filters.
 */
function filterRow(engine, s, picture, img, start = {}) {
  const owned = filtersFor(upgrades(engine));
  if (!owned.length || !picture.canvas) return null;
  // I342: the picture the filters work on can change (Crop's Done: setBase); `start` picks a filter at once (the Darkroom).
  let base = imageDataOf(picture.canvas);
  const wrap = el('div', { class: 'snap-filter-wrap' });
  const row = el('div', { class: 'snap-filters', role: 'radiogroup', 'aria-label': 'Filters' });
  const strength = el('label', { class: 'snap-filter-strength', hidden: true });
  const range = el('input', { type: 'range', min: '0', max: '1', step: '0.01', value: '1', 'data-snap-strength': '', 'aria-label': 'Filter strength' });
  strength.append(el('span', {}, 'Strength'), range);
  const state = { tsid: '', alpha: 1, filtered: null, out: picture, busy: false, pending: 0 };
  const rows = [{ tsid: '', label: 'Normal', defaultAlpha: 1 }, ...owned];
  const buttons = new Map();
  const mark = () => {
    for (const [t, b] of buttons) {
      b.classList.toggle('is-on', t === state.tsid);
      b.setAttribute('aria-checked', t === state.tsid ? 'true' : 'false');
    }
    strength.hidden = !state.tsid;
    engine.setData?.('snapFilter', state.tsid);
    engine.setData?.('snapFilterAlpha', state.tsid ? String(state.alpha) : '');
  };
  const render = () => {
    if (!state.tsid) {
      state.out = picture;
      img.src = picture.url || picture.canvas.toDataURL('image/jpeg', 0.92);
      return;
    }
    const out = canvasOf(applyFilter(base, state.tsid, state.alpha, { ...FILTER_OPTS, filtered: state.filtered }));
    state.out = { canvas: out };
    img.src = out.toDataURL('image/png');
  };
  const choose = (tsid, alpha) => {
    if (state.tsid === tsid) return;
    state.tsid = tsid;
    state.alpha = alpha;
    range.value = String(alpha);
    state.filtered = null;
    mark();
    if (!tsid) {
      render();
      return;
    }
    // Filtering a full Snap takes a moment: let the row show the choice first.
    wrap.dataset.busy = '1';
    const want = tsid;
    setTimeout(() => {
      if (state.tsid !== want) return;
      state.filtered = filterComponents(base, want);
      render();
      delete wrap.dataset.busy;
      engine.setData?.('snapFilterReady', want);
    }, 30);
  };
  for (const f of rows) {
    const b = el('button', { type: 'button', class: 'snap-filter', role: 'radio', 'data-snap-filter': f.tsid || 'normal', title: f.label });
    const c = el('img', { alt: '', width: '46', height: '46' });
    b.append(c, el('span', {}, f.label));
    b.addEventListener('click', () => choose(f.tsid, f.defaultAlpha));
    buttons.set(f.tsid, b);
    row.append(b);
  }
  // Thumbnails one at a time, so the polaroid opens at once.
  (async () => {
    for (const f of rows) {
      await new Promise((r) => setTimeout(r, 0));
      if (!wrap.isConnected) return;
      await drawThumb(buttons.get(f.tsid).querySelector('img'), f.tsid);
    }
  })();
  range.addEventListener('input', () => {
    state.alpha = Math.max(0, Math.min(1, Number(range.value) || 0));
    engine.setData?.('snapFilterAlpha', String(state.alpha));
    if (state.pending) return;
    state.pending = requestAnimationFrame(() => {
      state.pending = 0;
      if (state.filtered) render();
    });
  });
  wrap.append(row, strength);
  mark();
  engine.setData?.('snapFilters', owned.map((f) => f.tsid).join(','));
  // The Darkroom starts on the Snap's filter, when it is one you still own (js/snap-darkroom.js mayUseFilter).
  if (start.tsid && owned.some((f) => f.tsid === start.tsid)) choose(start.tsid, Math.max(0, Math.min(1, Number(start.alpha ?? 1))));
  return {
    el: wrap,
    /** What Save snap keeps (getOutputBitmapData): the picture as filtered now, encoded under the cap. */
    picture() {
      if (!state.tsid) return picture.b64 ? picture : encodeSnap(picture.canvas, picture.limits || null);
      if (!state.filtered) state.filtered = filterComponents(base, state.tsid);
      const out = canvasOf(applyFilter(base, state.tsid, state.alpha, { ...FILTER_OPTS, filtered: state.filtered }));
      return encodeSnap(out, picture.limits || null);
    },
    /** I342: filter a new picture (the crop) with the same filter and strength. */
    setBase(next) {
      picture = next;
      base = imageDataOf(next.canvas);
      state.filtered = null;
      if (!state.tsid) return render();
      const want = state.tsid;
      wrap.dataset.busy = '1';
      setTimeout(() => {
        if (state.tsid !== want) return;
        state.filtered = filterComponents(base, want);
        render();
        delete wrap.dataset.busy;
      }, 30);
      return undefined;
    },
    disable(on = true) {
      for (const b of buttons.values()) b.disabled = on;
      range.disabled = on;
    },
    get tsid() { return state.tsid; },
    get alpha() { return state.alpha; },
  };
}

/* ------------------------------------------------------------------ */
/* Crop (I342, js/snap-darkroom.js)                                     */
/* ------------------------------------------------------------------ */

/** A box of a canvas, 1:1, as a canvas of its own. */
function cropCanvas(src, box) {
  const c = document.createElement('canvas');
  c.width = box.w;
  c.height = box.h;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  return c;
}

/**
 * The editor of a Snap's picture: its stage (the picture, and the crop box over it while cropping),
 * Crop with its shapes, and the filter row working on the crop. `source` is the picture as taken (the
 * card's, encoded) or the Darkroom's start ({ canvas, url, w, h, limits? }); `recipe` where it starts
 * ({ c: shares or null, f, a }). Returns { stage, el, picture(), recipe(), cropping(), disable() }.
 */
function snapEditor(engine, s, source, img, { recipe = null } = {}) {
  const W = source.canvas.width;
  const H = source.canvas.height;
  let crop = recipe?.c ? cropFromShares(recipe.c, W, H, 0) : null;
  if (crop && isWhole(crop, W, H)) crop = null;
  const view = (box) => {
    if (!box) return source;
    const canvas = cropCanvas(source.canvas, box);
    return { canvas, url: canvas.toDataURL('image/jpeg', 0.92), w: box.w, h: box.h, limits: source.limits || null };
  };
  let current = view(crop);
  const stage = el('div', { class: 'snap-crop-wrap', 'data-snap-crop-stage': '' });
  stage.append(img);
  if (crop) img.src = current.url;
  const filters = filterRow(engine, s, current, img, { tsid: recipe?.f || '', alpha: recipe?.a ?? 1 });
  const wrap = el('div', { class: 'snap-edit' });
  const publishCrop = () => {
    engine.setData?.('snapCropped', crop ? `${crop.x},${crop.y},${crop.w},${crop.h}` : '');
    engine.setData?.('snapCropShape', crop ? shapeOf(crop) : '');
  };
  const st = { on: false, box: crop || wholeCrop(W, H), shape: crop ? shapeOf(crop) : 'free', drag: null };
  const row = el('div', { class: 'snap-crop-row', role: 'group', 'aria-label': CT.crop });
  const cropBtn = el('button', { type: 'button', class: 'snap-chip', 'data-snap-crop': '', 'aria-pressed': 'false', title: CT.cropTip }, CT.crop);
  const shapes = el('div', { class: 'snap-crop-shapes', role: 'radiogroup', 'aria-label': CT.shapes, hidden: true });
  const shapeBtns = new Map();
  for (const sh of CROP_SHAPES) {
    const b = el('button', { type: 'button', class: 'snap-chip', role: 'radio', 'aria-checked': 'false', 'data-snap-crop-shape': sh.id }, sh.label);
    b.addEventListener('click', () => setShape(sh.id));
    shapeBtns.set(sh.id, b);
    shapes.append(b);
  }
  const whole = el('button', { type: 'button', class: 'snap-chip', 'data-snap-crop-whole': '', hidden: true }, CT.whole);
  const done = el('button', { type: 'button', class: 'snap-chip', 'data-snap-crop-done': '', hidden: true }, CT.done);
  row.append(cropBtn, shapes, whole, done);
  const croppable = canCrop(W, H);
  if (!croppable) {
    cropBtn.disabled = true;
    cropBtn.setAttribute('title', CT.tooSmall);
  }
  // The box over the picture, its four corners to drag; focusable, so the keys move and size it.
  const box = el('div', { class: 'snap-crop-box', tabindex: '0', role: 'group', 'aria-label': `${CT.box}. ${CT.cropTip}`, 'data-snap-crop-box': '', hidden: true });
  for (const corner of ['nw', 'ne', 'sw', 'se']) box.append(el('span', { class: 'snap-crop-h', 'data-corner': corner }));
  stage.append(box);
  const drawBox = () => {
    const b = st.box;
    if (box.style) {
      box.style.left = `${(b.x / W) * 100}%`;
      box.style.top = `${(b.y / H) * 100}%`;
      box.style.width = `${(b.w / W) * 100}%`;
      box.style.height = `${(b.h / H) * 100}%`;
    }
    for (const [id, btn] of shapeBtns) btn.setAttribute('aria-checked', id === st.shape ? 'true' : 'false');
    engine.setData?.('snapCropDraft', `${b.x},${b.y},${b.w},${b.h}`);
  };
  function setShape(id) {
    st.shape = id;
    st.box = shapeCrop(W, H, shapeRatio(id), st.box);
    drawBox();
  }
  const enter = () => {
    if (!croppable || st.on) return;
    st.on = true;
    st.box = crop || wholeCrop(W, H);
    if (!crop) st.box = shapeCrop(W, H, shapeRatio(st.shape), null);
    img.src = source.url || source.canvas.toDataURL('image/jpeg', 0.92);
    box.hidden = false;
    shapes.hidden = false;
    whole.hidden = false;
    done.hidden = false;
    cropBtn.hidden = true;
    if (filters) filters.el.hidden = true;
    drawBox();
    box.focus?.({ preventScroll: true });
  };
  const leave = () => {
    if (!st.on) return;
    st.on = false;
    crop = isWhole(st.box, W, H) ? null : { ...st.box };
    current = view(crop);
    box.hidden = true;
    shapes.hidden = true;
    whole.hidden = true;
    done.hidden = true;
    cropBtn.hidden = false;
    cropBtn.setAttribute('aria-pressed', crop ? 'true' : 'false');
    if (filters) {
      filters.el.hidden = false;
      filters.setBase(current);
    } else img.src = current.url || source.url;
    publishCrop();
    cropBtn.focus?.({ preventScroll: true });
  };
  cropBtn.addEventListener('click', enter);
  done.addEventListener('click', leave);
  whole.addEventListener('click', () => {
    st.shape = 'free';
    st.box = wholeCrop(W, H);
    drawBox();
  });
  // Pointer: the box moves, a corner resizes; picture px from the stage's size on screen.
  const scale = () => {
    const r = stage.getBoundingClientRect?.();
    return r?.width > 0 ? W / r.width : 1;
  };
  box.addEventListener('pointerdown', (e) => {
    if (!st.on) return;
    e.preventDefault?.();
    e.stopPropagation?.();
    st.drag = { x: e.clientX, y: e.clientY, box: { ...st.box }, corner: e.target?.dataset?.corner || '', k: scale() };
    box.setPointerCapture?.(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    const d = st.drag;
    if (!d) return;
    const dx = (e.clientX - d.x) * d.k;
    const dy = (e.clientY - d.y) * d.k;
    const ratio = shapeRatio(st.shape);
    st.box = d.corner ? resizeCrop(d.box, d.corner, dx, dy, W, H, ratio) : moveCrop(d.box, dx, dy, W, H, ratio);
    drawBox();
  });
  const stopDrag = () => { st.drag = null; };
  box.addEventListener('pointerup', stopDrag);
  box.addEventListener('pointercancel', stopDrag);
  box.addEventListener('keydown', (e) => {
    const sx = Math.max(1, Math.round(W * CROP_KEY_STEP));
    const sy = Math.max(1, Math.round(H * CROP_KEY_STEP));
    const moves = { ArrowLeft: [-sx, 0], ArrowRight: [sx, 0], ArrowUp: [0, -sy], ArrowDown: [0, sy] };
    const ratio = shapeRatio(st.shape);
    if (moves[e.key]) {
      e.preventDefault?.();
      e.stopPropagation?.();
      const [dx, dy] = moves[e.key];
      st.box = e.shiftKey ? growCrop(st.box, dx, dy, W, H, ratio) : moveCrop(st.box, dx, dy, W, H, ratio);
      drawBox();
    } else if (e.key === 'Enter') {
      e.preventDefault?.();
      e.stopPropagation?.();
      leave();
    }
  });
  wrap.append(row, ...(filters ? [filters.el] : []));
  publishCrop();
  return {
    stage,
    el: wrap,
    /** The picture to keep: the crop, filtered as it shows, encoded under the cap (encodeSnap). */
    picture() {
      if (st.on) leave();
      if (filters) return filters.picture();
      if (!crop) return source.b64 ? source : encodeSnap(source.canvas, source.limits || null);
      return encodeSnap(current.canvas, source.limits || null);
    },
    /** Where it ends: { c, f, a } (js/snap-darkroom.js cleanRecipe). */
    recipe() {
      if (st.on) leave();
      return { c: crop ? cropShares(crop, W, H) : null, f: filters?.tsid || '', a: filters ? filters.alpha : 1 };
    },
    cropping: () => st.on,
    disable(on = true) {
      for (const b of [cropBtn, whole, done, ...shapeBtns.values()]) b.disabled = on || (b === cropBtn && !croppable);
      filters?.disable(on);
    },
  };
}

/** Where the Snap was taken: the street (or '' for a private place) and the avatar's spot. */
function snapSpot(engine) {
  const client = engine.query?.('realtimeClient');
  const home = engine.homeContext?.() || {};
  // A private place that names itself (birthday party, Testers' Lab / Old Groddle Vault, Party Hall):
  // check snapPlaceHere first so retired/private places never record a public Snap Travel street.
  const place = engine.query?.('snapPlaceHere', engine) || null;
  const street = place ? '' : snapStreet({
    realtime: client?.state === 'online' ? client.street : '',
    street: engine.streetTsid,
    dropTsid: engine.dropTsid,
    transient: Boolean(engine.transientInstance?.()),
    inHome: Boolean(home.inHome),
    indexed: (tsid) => Boolean(resolveIndexTsid(tsid) === tsid && STREET_INDEX.streets?.[tsid]),
  });
  return { street, x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0), ...(place ? { place: place.place, placeLabel: place.label } : {}) };
}

function flash(onPeak) {
  const f = el('div', { class: 'snap-flash' });
  root().append(f);
  requestAnimationFrame(() => {
    f.classList.add('is-on');
    setTimeout(() => {
      onPeak?.();
      f.classList.add('is-off');
      f.classList.remove('is-on');
      setTimeout(() => f.remove(), 1000);
    }, 100);
  });
}

function closeDialog(engine, s) {
  s.dialog?.el.remove();
  // G1286: a solo download's blob: links go once the download has had its moment.
  const urls = s.dialog?.urls || [];
  if (urls.length) setTimeout(() => { for (const u of urls) URL.revokeObjectURL(u); }, 1000);
  s.dialog = null;
  publish(engine, s);
}

/** #1351: extra feature entities visible to the camera (e.g. Mail Dispatcher pickup frog). */
function extraSnapEntities(engine) {
  const collected = engine.collect?.('snapExtraEntities', engine);
  if (Array.isArray(collected) && collected.length) return collected;
  const single = engine.query?.('snapExtraEntities', engine);
  if (!single) return [];
  return Array.isArray(single) ? single : [single];
}

/** #1351: inspect what is inside the captured Snap and dispatch quest events at shutter capture. */
function recordSnapSubjects(engine, s, { whole = false } = {}) {
  const home = engine.homeContext?.() || null;
  const visiting = Boolean(engine.query?.('neighboursVisiting', engine));
  const street = engine.street?.hubId || engine.street?.hubName
    ? engine.street
    : { ...(engine.street || {}), ...(streetMeta(engine.streetTsid) || {}) };
  const report = analyzeSnapSubjects({
    cam: engine.camera || null,
    player: engine.player || null,
    interactables: engine.interactables || [],
    extraEntities: extraSnapEntities(engine),
    street,
    home,
    visiting,
    transient: Boolean(engine.transientInstance?.()),
    dead: dead(engine),
    inv: engine.inv || null,
    whole,
  });
  s.lastSubjects = report;
  engine.setData?.('snapSubjects', report.events.join(','));
  for (const ev of report.events) engine.achievement?.(ev, 1);
  return report;
}

/** Enter in Camera Mode: snap, then the polaroid (CameraMan.as snap, GlitchrSnapshotView.start). */
function snapNow(engine, s, ctx) {
  if (s.dialog) return null; // the polaroid is up: its own keys
  if (!canSnap(upgrades(engine))) {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.5 });
    engine.toast?.(T.needCard, 2600);
    note(engine, s, 'no-card');
    return true;
  }
  engine.playSound?.('CAMERA_SHUTTER', { volume: 0.6 });
  const picture = drawSnap(engine);
  if (!picture) {
    engine.toast?.(T.error('the view could not be drawn'), 3000);
    return true;
  }
  s.size = `${picture.w}x${picture.h}`;
  const spot = snapSpot(engine);
  // A shooting star in the sky as the shutter went (js/meteor-shower.js meteorOnScreen; ours): the
  // Snap keeps it, and its page shows a "Shooting star" tag.
  spot.meteor = engine.query?.('meteorOnScreen', engine) === true;
  s.meteor = spot.meteor;
  recordSnapSubjects(engine, s, { whole: false });
  publish(engine, s);
  flash(() => openPolaroid(engine, s, picture, spot, ctx));
  return true;
}

/**
 * G1284 (report #669): what "Snap the whole house" does here (js/home-shot.js homeShotState):
 * { kind, label } in your own house, Tower, treehouse, apartment (#1240) or home street, { refused } on a visit, else null.
 */
function wholeState(engine) {
  const visiting = Boolean(engine.query?.('neighboursVisiting', engine));
  const building = buildingShotState(engine.street, { inHome: engine.homeContext?.()?.inHome === true, visiting });
  if (building) return building;
  const source = visiting ? null : engine.query?.('homeShotSource', engine, null);
  return homeShotState({ ctx: engine.homeContext?.() || null, place: source?.kind || null, visiting });
}

/**
 * G1284: the whole house (every floor stacked), Tower or home street as one Snap: drawn off the
 * camera at the screen's own resolution, fitted to a whole-home Snap's 1920x3600 and 2 MB (WHOLE_SNAP, encodeSnap),
 * then the same polaroid, save (private until made public), viewer and download as any Snap.
 * A remake addition (inventions: camera-whole-house): Glitch's camera snapped only the view
 * (CameraMan.as snap 492-515); its whole-home picture was saveHomeImg's, never the player's.
 */
async function snapWhole(engine, s, ctx) {
  if (s.dialog || s.wholeBusy) return true;
  const st = wholeState(engine) || { refused: HOME_SHOT_COPY.refusedAway };
  if (st.refused) {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.5 });
    engine.toast?.(st.refused, 3000);
    note(engine, s, 'whole-refused');
    return true;
  }
  if (!canSnap(upgrades(engine))) {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.5 });
    engine.toast?.(T.needCard, 2600);
    note(engine, s, 'no-card');
    return true;
  }
  s.wholeBusy = true;
  engine.playSound?.('CAMERA_SHUTTER', { volume: 0.6 });
  let picture = null;
  let shot = null;
  try {
    const fit = { resolution: engine.renderer?.resolution || globalThis.devicePixelRatio || 1, maxW: WHOLE_SNAP.maxW, maxH: WHOLE_SNAP.maxH };
    shot = await (st.frame ? renderHomeShot(engine, st, fit) : renderHomeLocation(engine, { kind: st.kind, ...fit }));
    picture = shot?.canvas ? encodeSnap(shot.canvas, WHOLE_SNAP) : null;
  } catch (err) {
    console.warn('[snaps] whole house', err?.message || err);
  } finally {
    s.wholeBusy = false;
    if (shot?.canvas) {
      shot.canvas.width = 0;
      shot.canvas.height = 0;
    }
  }
  if (!picture) {
    engine.toast?.(st.failed || HOME_SHOT_COPY.failed, 3000);
    note(engine, s, 'whole-failed');
    return true;
  }
  s.size = `${picture.w}x${picture.h}`;
  recordSnapSubjects(engine, s, { whole: true });
  note(engine, s, `whole:${st.kind}:${shot.floors}`);
  const spot = snapSpot(engine);
  flash(() => openPolaroid(engine, s, picture, spot, ctx));
  return true;
}

/** A checkbox row of the Snap save card and the Darkroom: its title over one line on what it does. */
function checkControl(dataAttr, checked, title, help) {
  const row = el('label', { class: 'snap-hide-location' });
  const input = el('input', { type: 'checkbox', [dataAttr]: '' });
  input.checked = Boolean(checked);
  const copy = el('span', { class: 'snap-hide-location-copy' });
  copy.append(el('strong', {}, title), el('small', {}, help));
  row.append(input, copy);
  return { row, input };
}

/** #1496: opt-in "Hide location". */
const hideLocationControl = (dataAttr, checked = false) => checkControl(dataAttr, checked, T.hideLocation, T.hideLocationHelp);

function openPolaroid(engine, s, picture, spot, ctx) {
  if (s.solo) {
    openDownload(engine, s, picture, ctx);
    return;
  }
  closeDialog(engine, s);
  const shade = el('div', { class: 'snap-shade', 'data-snap-dialog': '' });
  const card = el('div', { class: 'snap-polaroid', role: 'dialog', 'aria-label': 'Snap' });
  const img = el('img', { alt: '', src: picture.url, width: String(picture.w), height: String(picture.h) });
  const input = el('input', { type: 'text', maxlength: String(CAPTION_MAX), placeholder: T.caption, 'data-snap-caption': '', 'aria-label': 'Caption' });
  const hideLoc = hideLocationControl('data-snap-hide-location', false);
  const row = el('div', { class: 'snap-row' });
  const save = el('button', { type: 'button', class: 'snap-save', 'data-snap-save': '' }, T.save);
  const discard = el('button', { type: 'button', class: 'snap-link', 'data-snap-discard': '' }, T.discard);
  const msg = el('p', { role: 'status', 'aria-live': 'polite' });
  row.append(save, discard);
  // I342: Crop and the filters (snapEditor), on the picture as taken.
  const editor = snapEditor(engine, s, picture, img);
  card.append(editor.stage, editor.el, input, hideLoc.row, row, msg);
  shade.append(card);
  root().append(shade);
  s.dialog = { el: shade, stage: 'open' };
  publish(engine, s);
  setTimeout(() => input.focus(), 30);
  let shown = picture;

  const doSave = async () => {
    if (!s.dialog || s.dialog.stage === 'saving') return;
    s.dialog.stage = 'saving';
    publish(engine, s);
    save.disabled = true;
    discard.disabled = true;
    input.disabled = true;
    hideLoc.input.disabled = true;
    msg.textContent = T.saving;
    editor.disable(true);
    try {
      // The filter baked in as it shows (GlitchrSnapshotView.as 299-301: getFiltererdBMD), on the crop (I342).
      await new Promise((r) => setTimeout(r, 0));
      const recipe = editor.recipe();
      const kept = editor.picture();
      if (!kept?.b64) throw Object.assign(new Error('the filtered picture is too large'), { code: 'too_large' });
      if (recipe.f) note(engine, s, `filter:${recipe.f}`);
      shown = kept;
      // I342: the recipe always (a Snap the Darkroom can redo), and the picture as taken when the kept one differs.
      const darkroom = { edit: recipe, ...(recipe.c || recipe.f ? { original: picture.b64 } : {}) };
      // G1284: a whole-home Snap says so, and the site checks it against its larger limits.
      // #1496: opt-in "Hide location" masks public location outputs to "Somewhere in Ur".
      const out = await s.account.saveSnap({ image: kept.b64, caption: cleanCaption(input.value), street: spot.street, x: spot.x, y: spot.y, ...(spot.place ? { place: spot.place } : {}), ...(hideLoc.input.checked ? { hideLocation: true } : {}), ...((kept.limits || picture.limits) === WHOLE_SNAP ? { whole: true } : {}), ...(spot.meteor ? { meteor: true } : {}), ...darkroom });
      setAlbum(s, out);
      s.size = `${kept.w || shown.w}x${kept.h || shown.h}`;
      note(engine, s, `saved:${out?.snap?.id || ''}`);
      ctx?.end?.();
      showSaved(engine, s, shown, out?.snap?.id);
    } catch (err) {
      if (!s.dialog) return;
      s.dialog.stage = 'error';
      note(engine, s, `error:${err?.code || ''}`);
      card.replaceChildren(
        el('h2', {}, 'Error'),
        el('p', {}, T.error(err?.message || 'unknown')),
      );
      const ugh = el('button', { type: 'button', class: 'snap-save', 'data-snap-ugh': '' }, T.ugh);
      ugh.addEventListener('click', () => closeDialog(engine, s));
      const r = el('div', { class: 'snap-row' });
      r.append(ugh);
      card.append(r);
      ugh.focus();
    }
  };
  save.addEventListener('click', doSave);
  discard.addEventListener('click', () => closeDialog(engine, s));
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeDialog(engine, s);
    else if (e.key === 'Enter' && e.target === input) doSave();
  });
  void shown;
}

/** G1286: a JPEG's base64 as a blob: URL for a download link (a plain page: no upload, no album). */
function jpegBlobUrl(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
}

/**
 * G1286: solo's polaroid. The same picture and filter row as online (GlitchrSnapshotView.as), with
 * Download in place of Save snap (the file goes to the device: no account, no album) and Close in
 * place of discard. Download bakes the chosen filter in as it shows, as Save snap does, and leaves
 * Camera Mode, as a save does online; Close keeps looking.
 */
function openDownload(engine, s, picture, ctx) {
  closeDialog(engine, s);
  const shade = el('div', { class: 'snap-shade', 'data-snap-dialog': '' });
  const card = el('div', { class: 'snap-polaroid', role: 'dialog', 'aria-label': 'Snap' });
  const img = el('img', { alt: '', src: picture.url, width: String(picture.w), height: String(picture.h) });
  const row = el('div', { class: 'snap-row' });
  const name = snapFileName(engine.query?.('snapPlaceHere', engine)?.label || engine.street?.label || '', new Date());
  const download = el('a', { class: 'snap-save', href: '#', download: name, 'data-snap-download': '' }, T.download);
  const close = el('button', { type: 'button', class: 'snap-link', 'data-snap-close': '' }, T.close);
  const msg = el('p', { class: 'snap-note', role: 'status', 'aria-live': 'polite' }, T.soloNote);
  row.append(download, close);
  // I342: Crop works here too; the Darkroom (changing a Snap later) is online only.
  const editor = snapEditor(engine, s, picture, img);
  card.append(editor.stage, editor.el, row, msg, el('p', { class: 'snap-note', 'data-snap-darkroom-online': '' }, D.online));
  shade.append(card);
  root().append(shade);
  s.dialog = { el: shade, stage: 'open', urls: [] };
  publish(engine, s);
  setTimeout(() => download.focus?.(), 30);

  download.addEventListener('click', (e) => {
    if (!s.dialog) return;
    const recipe = editor.recipe();
    const kept = editor.picture();
    if (!kept?.b64) {
      e.preventDefault?.();
      msg.textContent = T.error('the filtered picture is too large');
      note(engine, s, 'download-error');
      return;
    }
    // The link carries the picture as it shows now; the click's own default saves it.
    const url = jpegBlobUrl(kept.b64);
    s.dialog.urls.push(url);
    download.setAttribute('href', url);
    download.setAttribute('download', name);
    if (recipe.f) note(engine, s, `filter:${recipe.f}`);
    if (recipe.c) note(engine, s, `crop:${recipe.c.join(',')}`);
    s.dialog.stage = 'downloaded';
    s.download = name;
    s.size = `${kept.w || picture.w}x${kept.h || picture.h}`;
    msg.textContent = T.soloSaved;
    note(engine, s, `downloaded:${name}`);
    ctx?.end?.();
  });
  close.addEventListener('click', () => closeDialog(engine, s));
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeDialog(engine, s);
  });
}

/**
 * "Snap Saved!" (GlitchrSavedDialog.as 160-225, which gave the photo's
 * page, a download and the short URL): View opens the viewer on it,
 * Download saves the file, Make public puts it on your profile and then
 * offers Copy link (savedActions).
 */
function showSaved(engine, s, picture, id) {
  if (!s.dialog) return;
  const card = s.dialog.el.querySelector('.snap-polaroid');
  s.dialog.stage = 'saved';
  publish(engine, s);
  const done = el('button', { type: 'button', class: 'snap-save', 'data-snap-done': '' }, T.done);
  done.addEventListener('click', () => closeDialog(engine, s));
  const row = el('div', { class: 'snap-row' });
  row.append(done);
  const links = el('div', { class: 'snap-saved-links' });
  const msg = el('p', { class: 'snap-saved-msg', role: 'status', 'aria-live': 'polite' });
  const where = el('p', { class: 'snap-saved-where', 'data-snap-saved-where': '' }, T.savedNote);
  const snapNow = () => s.album?.snaps.find((x) => x.id === id) || null;
  const drawLinks = () => {
    links.replaceChildren();
    const snap = snapNow();
    where.hidden = !savedActions(snap).includes('public');
    for (const action of savedActions(snap)) {
      if (action === 'view') {
        const b = el('button', { type: 'button', class: 'snap-link', 'data-snap-saved': 'view' }, T.view);
        b.addEventListener('click', () => {
          const index = s.album.snaps.findIndex((x) => x.id === id);
          closeDialog(engine, s);
          openViewer(engine, s, index);
        });
        links.append(b);
      } else if (action === 'download') {
        links.append(el('a', { href: snap.download, download: '', 'data-snap-saved': 'download' }, T.download));
      } else if (action === 'copy') {
        const b = el('button', { type: 'button', class: 'snap-link', 'data-snap-saved': 'copy' }, T.copyLink);
        b.addEventListener('click', () => copyLink(snapNow(), msg));
        links.append(b);
      } else if (action === 'public') {
        const b = el('button', { type: 'button', class: 'snap-link', 'data-snap-saved': 'public' }, T.makePublic);
        b.addEventListener('click', async () => {
          b.disabled = true;
          try {
            // I471: the words under the button say it goes on the website's Snaps page too.
            setAlbum(s, await s.account.setSnapPublic(id, true, true));
            note(engine, s, `public:${id}`);
            msg.textContent = T.madePublic;
            drawLinks();
            links.querySelector('[data-snap-saved="copy"]')?.focus();
          } catch (err) {
            b.disabled = false;
            msg.textContent = err?.message || T.failed;
          }
        });
        links.append(b);
      }
    }
  };
  drawLinks();
  const img = el('img', { alt: '', src: picture.url });
  card.replaceChildren(el('h2', {}, T.saved), img, el('p', {}, T.savedBody), links, where, msg, row);
  done.focus();
}

/** Copy link: the public Snap's page, to the clipboard (or shown to copy by hand). */
async function copyLink(snap, msg) {
  const url = snapShareUrl(snap?.page, document.baseURI);
  if (!url) return false;
  try {
    await navigator.clipboard.writeText(url);
    msg.replaceChildren(document.createTextNode(T.copied));
    return true;
  } catch {
    // No clipboard (an older browser, or no permission): the link to copy by hand.
    const field = el('input', { type: 'text', readonly: true, value: url, 'aria-label': T.copyLink, 'data-snap-share': '' });
    msg.replaceChildren(document.createTextNode(T.copyFailed), field);
    field.focus?.();
    field.select?.();
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Menu, Snaps                                                          */
/* ------------------------------------------------------------------ */

function placeText(snapOrTsid, place = '') {
  if (snapOrTsid && typeof snapOrTsid === 'object') {
    return snapLocationLabel(snapOrTsid, streetMeta(snapOrTsid.street));
  }
  return snapLocationLabel({ street: snapOrTsid, place }, streetMeta(snapOrTsid));
}

function openAlbum(engine, s) {
  if (s.win) s.win.remove();
  // MPANELS: the panel shell's centred frame in the modern skin (style.css): the head (the Camera, the
  // title, close), a body that scrolls, the count and Esc in the footer.
  const shade = el('div', { class: 'snap-shade-win ui-sheet-center', 'data-snaps-window': '' });
  const win = el('div', { class: 'snap-win ui-sheet-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'snaps-title' });
  const head = el('div', { class: 'snap-win-head ui-sheet-head' });
  const count = el('span', { class: 'panel-meta', 'data-snaps-count': '' });
  const x = el('button', { type: 'button', class: 'snap-win-x ui-sheet-x', 'aria-label': `${T.close} (Esc)` }, '×');
  const title = el('h2', { id: 'snaps-title', class: 'ui-sheet-title', tabindex: '-1' }, BT.title);
  const tabs = el('div', { class: 'snap-tabs', role: 'tablist', 'aria-label': BT.whose });
  const camBtn = el('button', { type: 'button', class: 'snap-chip snap-win-camera', 'data-snaps-camera': '' }, T.openCamera);
  head.append(el('img', { class: 'ui-sheet-icon mp-modern-only', src: itemIcon(CAMERA_CLASS), alt: '' }), title, tabs, camBtn, x);
  const body = el('div', { class: 'snap-win-body ui-sheet-body', role: 'tabpanel' });
  const foot = el('div', { class: 'snap-win-foot ui-sheet-foot' });
  const esc = el('span', { class: 'ui-sheet-esc mp-modern-only' });
  esc.append(el('span', { class: 'kcap' }, 'Esc'), document.createTextNode(' close'));
  foot.append(count, esc);
  win.append(head, body, foot);
  shade.append(win);
  document.body.append(shade);
  s.win = shade;
  const close = () => { closeDarkroom(engine, s); closeViewer(engine, s); shade.remove(); if (s.win === shade) s.win = null; };
  const openCamera = () => { close(); engine.query?.('openCameraMode', engine); };
  camBtn.addEventListener('click', openCamera);
  x.addEventListener('click', close);
  shade.addEventListener('pointerdown', (e) => { if (e.target === shade) close(); });
  shade.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });

  // #1991: a card's Make public asks once, in the card, with where the Snap will be seen.
  const askPublic = (snap, links, back) => {
    const ask = el('div', { class: 'snap-card-ask', role: 'group', 'aria-label': T.makePublic, 'data-snap-card-ask': String(snap.id) });
    const say = el('p', { role: 'status', 'aria-live': 'polite' }, T.savedNote);
    const yes = el('button', { type: 'button', class: 'snap-link', 'data-snap-card-yes': '' }, T.makePublic);
    const no = el('button', { type: 'button', class: 'snap-link', 'data-snap-card-no': '' }, T.cancel);
    const row = el('div', { class: 'snap-card-links' });
    row.append(yes, no);
    ask.append(say, row);
    links.hidden = true;
    links.after(ask);
    yes.focus({ preventScroll: true });
    no.addEventListener('click', () => {
      ask.remove();
      links.hidden = false;
      back.focus({ preventScroll: true });
    });
    yes.addEventListener('click', async () => {
      yes.disabled = true;
      no.disabled = true;
      try {
        setAlbum(s, await s.account.setSnapPublic(snap.id, true, true));
        note(engine, s, `public:${snap.id}`);
        if (s.win !== shade) return;
        draw();
        body.querySelector(`[data-snap-card-view="${snap.id}"]`)?.focus({ preventScroll: true });
        engine.toast?.(T.madePublic, 2400);
      } catch (err) {
        yes.disabled = false;
        no.disabled = false;
        say.textContent = err?.message || T.failed;
      }
    });
  };

  // Each card keeps its Snap's own shape (G1240: they were cropped to 16:9); a click opens the viewer.
  const draw = () => {
    const a = s.album || { snaps: [], max: 120 };
    count.textContent = T.count(a.snaps.length, a.max);
    body.replaceChildren();
    if (!a.snaps.length) {
      const note = el('p', { class: 'snap-note' }, snapEmptyCopy({ canTake: canSnap(upgrades(engine)), touch: isTouchDevice() }));
      const emptyBtn = el('button', { type: 'button', class: 'snap-chip snap-empty-camera', 'data-snaps-empty-camera': '' }, T.openCamera);
      emptyBtn.addEventListener('click', openCamera);
      body.append(note, emptyBtn);
      return;
    }
    const grid = el('div', { class: 'snap-grid' });
    a.snaps.forEach((snap, index) => {
      const c = el('div', { class: 'snap-card', 'data-snap-id': String(snap.id) });
      const open = el('button', { type: 'button', class: 'snap-card-open', 'data-snap-open': String(snap.id), 'aria-label': `${T.view}: ${snap.caption || placeText(snap) || T.viewer}` });
      // Its own width and height: the card takes the Snap's shape before the picture loads.
      const size = snap.width > 0 && snap.height > 0 ? { width: String(snap.width), height: String(snap.height) } : {};
      open.append(el('img', { alt: '', src: isSnapUrl(snap.small) ? snap.small : snap.url, loading: 'lazy', decoding: 'async', ...size }));
      // Hidden by moderators (the site's SnapModeration) shows before public: only you see it.
      const standing = snapStanding(snap);
      if (standing.kind === 'hidden') open.append(el('span', { class: 'snap-card-badge snap-card-hidden', 'data-snap-hidden': '' }, standing.badge));
      else if (standing.kind === 'public') open.append(el('span', { class: 'snap-card-badge', 'data-snap-public': '' }, standing.badge));
      open.addEventListener('click', () => openViewer(engine, s, index, open));
      c.append(open);
      const where = placeText(snap);
      if (where) c.append(el('b', {}, where));
      if (snap.caption) c.append(el('i', {}, snap.caption));
      // I342: the Darkroom, for a Snap it may open on (never one moderators hid).
      const links = el('div', { class: 'snap-card-links' });
      if (darkroomState(snap, upgrades(engine)).ok) {
        const edit = el('button', { type: 'button', class: 'snap-link', 'data-snap-edit': String(snap.id), title: D.editTip }, D.edit);
        edit.addEventListener('click', () => openDarkroom(engine, s, snap.id, edit));
        links.append(edit);
      }
      // #1991: Make public here too, saying where the Snap goes before it does; a public one has View, where the rest is.
      const more = el('button', { type: 'button', class: 'snap-link', [standing.kind === 'private' ? 'data-snap-card-public' : 'data-snap-card-view']: String(snap.id) }, standing.kind === 'private' ? T.makePublic : T.view);
      more.addEventListener('click', () => (standing.kind === 'private' ? askPublic(snap, links, more) : openViewer(engine, s, index, more)));
      links.append(more);
      c.append(links);
      grid.append(c);
    });
    body.append(grid);
  };
  // I961: which tab shows. Each opens fresh from the site, and an answer for the other one is dropped.
  let tab = 'yours';
  const tabButtons = {};
  const shows = (which) => s.win === shade && tab === which;
  const tell = (line) => body.replaceChildren(el('p', { class: 'snap-note' }, line));
  const openYours = () => {
    count.textContent = '';
    tell(BT.loading);
    loadAlbum(s, true).then(() => { if (shows('yours')) draw(); publish(engine, s); }).catch((err) => {
      if (shows('yours')) tell(err?.message || T.failed);
    });
  };
  const openBuddies = () => {
    count.textContent = BT.foot;
    s.buddySnaps = null;
    tell(BT.loading);
    loadBuddySnaps(s).then(() => { if (shows('buddies')) drawBuddySnaps(engine, s, body, close); }).catch((err) => {
      if (shows('buddies')) tell(err?.status === 404 ? BT.notYet : err?.message || T.failed);
    });
  };
  const pick = (which) => {
    if (tab === which) return;
    tab = which;
    for (const [k, b] of Object.entries(tabButtons)) b.setAttribute('aria-selected', String(k === tab));
    body.scrollTop = 0;
    (tab === 'yours' ? openYours : openBuddies)();
    publish(engine, s);
  };
  for (const which of ['yours', 'buddies']) {
    const b = el('button', { type: 'button', role: 'tab', 'aria-selected': String(which === tab), 'data-snaps-tab': which }, BT[which]);
    b.addEventListener('click', () => pick(which));
    tabButtons[which] = b;
    tabs.append(b);
  }
  shade.redraw = () => { if (tab === 'yours') draw(); };
  openYours();
  title.focus({ preventScroll: true });
}

/** I961: your buddies' shared Snaps from the site: the first ones, or (`more`) the next ones after them. */
async function loadBuddySnaps(s, more = false) {
  const had = more ? s.buddySnaps : null;
  const out = await s.account.buddySnaps(had?.next || '');
  s.buddySnaps = { snaps: joinSnaps(had?.snaps || [], buddySnaps(out)), next: typeof out?.next === 'string' ? out.next : '' };
  return s.buddySnaps;
}

/** I961: Send an IM to a Snap's owner: the window goes, and the usual conversation opens. */
function imOwner(engine, snap, close) {
  close();
  engine.query?.('imOpen', Number(snap.owner.id), snap.owner.name, engine);
}

/** I961: the Buddies tab: each Snap with who shared it and the day, View and Send an IM. */
function drawBuddySnaps(engine, s, body, close) {
  const { snaps, next } = s.buddySnaps;
  body.replaceChildren();
  if (!snaps.length && !next) {
    body.append(el('p', { class: 'snap-note', 'data-snaps-buddies-none': '' }, BT.empty), el('p', { class: 'snap-note' }, BT.emptyHow));
    return;
  }
  const canIm = Boolean(engine.query?.('imReady', engine));
  const grid = el('div', { class: 'snap-grid' });
  snaps.forEach((snap, index) => {
    const c = el('div', { class: 'snap-card', 'data-snap-id': String(snap.id) });
    const open = el('button', { type: 'button', class: 'snap-card-open', 'data-snap-open': String(snap.id), 'aria-label': `${T.view}: ${snap.caption || snap.owner.name}` });
    const size = snap.width > 0 && snap.height > 0 ? { width: String(snap.width), height: String(snap.height) } : {};
    open.append(el('img', { alt: '', src: isSnapUrl(snap.small) ? snap.small : snap.url, loading: 'lazy', decoding: 'async', ...size }));
    const show = (from) => openViewer(engine, s, index, from, {
      list: () => s.buddySnaps?.snaps || [],
      draw: (at, button, viewer) => drawBuddyActions(engine, s, at, button, viewer, canIm ? close : null),
    });
    open.addEventListener('click', () => show(open));
    c.append(open, el('b', {}, [snap.owner.name, snap.when].filter(Boolean).join(' · ')));
    if (snap.caption) c.append(el('i', {}, snap.caption));
    const links = el('div', { class: 'snap-card-links' });
    const view = el('button', { type: 'button', class: 'snap-link', 'data-snap-card-view': String(snap.id) }, T.view);
    view.addEventListener('click', () => show(view));
    links.append(view);
    if (canIm) {
      const im = el('button', { type: 'button', class: 'snap-link', 'data-snap-card-im': String(snap.owner.id), title: BT.imTip(snap.owner.name) }, BT.im);
      im.addEventListener('click', () => imOwner(engine, snap, close));
      links.append(im);
    }
    // The website shows four a day from one player, and links to the rest: so does this.
    if (snap.more > 0 && snap.all) links.append(el('a', { class: 'snap-link', href: snap.all, target: '_blank', rel: 'noopener', 'data-snap-card-all': String(snap.owner.id) }, BT.moreFrom(snap.more, snap.owner.name)));
    c.append(links);
    grid.append(c);
  });
  body.append(grid);
  if (!next) return;
  const row = el('div', { class: 'snap-more-row' });
  const more = el('button', { type: 'button', class: 'snap-chip', 'data-snaps-older': '' }, BT.more);
  more.addEventListener('click', async () => {
    more.disabled = true;
    const at = snaps.length;
    try {
      await loadBuddySnaps(s, true);
      if (!row.isConnected) return;
      drawBuddySnaps(engine, s, body, close);
      const first = s.buddySnaps.snaps[at];
      (first ? body.querySelector(`[data-snap-open="${first.id}"]`) : body.querySelector('[data-snaps-older]'))?.focus?.({ preventScroll: true });
    } catch (err) {
      more.disabled = false;
      engine.toast?.(err?.message || T.failed, 2600);
    }
  });
  row.append(more);
  body.append(row);
}

/** I961: the viewer on a buddy's Snap: Send an IM, and Report (as on the website, the Snap Frame's own words). */
function drawBuddyActions(engine, s, snap, button, viewer, close) {
  viewer.meta([snap.owner.name, placeText(snap), snap.when]);
  if (close) button('im', BT.im, () => imOwner(engine, snap, close), { title: BT.imTip(snap.owner.name) });
  button('report', BT.report, () => {
    openReportView({
      kicker: BT.reportKicker,
      title: SNAP_FRAME_TEXT.reportTitle,
      label: SNAP_FRAME_TEXT.reportLabel,
      hint: SNAP_FRAME_TEXT.reportHint,
      send: SNAP_FRAME_TEXT.reportSend,
      onSend: async (why) => {
        try {
          const out = reportAnswerText(await s.account.reportSnap(snap.owner.id, snap.id, String(why || '').slice(0, 500)));
          viewer.say(out.text);
          return out;
        } catch (err) {
          return { ok: false, text: err?.message || SNAP_FRAME_TEXT.reportFailed };
        }
      },
    });
  });
}

/** The album window's grid drawn again (after a change in the viewer). */
function redrawAlbum(s) {
  s.win?.redraw?.();
}

/* ------------------------------------------------------------------ */
/* The viewer (G1240)                                                   */
/* ------------------------------------------------------------------ */

function closeViewer(engine, s) {
  const v = s.viewer;
  if (!v) return;
  s.viewer = null;
  v.el.remove();
  publish(engine, s);
  // Focus goes back to the card of the Snap it was showing (the one it opened on, after Previous and Next), else the album.
  const back = s.win?.querySelector?.(`[data-snap-open="${v.lastId}"]`) || (v.returnTo?.isConnected ? v.returnTo : null) || s.win?.querySelector?.('#snaps-title');
  back?.focus?.({ preventScroll: true });
}

/** Elements Tab may stop on inside the viewer. */
function focusables(root) {
  return root.all ? root.all().filter((n) => (n.tag === 'button' || n.tag === 'a' || n.tag === 'input') && !n.disabled && !n.hidden) : [...root.querySelectorAll('button:not([disabled]), a[href], input')].filter((n) => !n.closest('[hidden]'));
}

/**
 * The full-size viewer over everything: the Snap uncropped on a dark scrim,
 * its caption, street and date, Previous and Next (arrow keys, a swipe),
 * and its actions (viewerActions). Escape closes it; Tab stays inside it;
 * focus goes back to the card that opened it. `other` (I961) shows somebody else's Snaps
 * instead of your album: { list(), draw(snap, button, { meta(words), say(line) }) }, with none of your own actions.
 */
function openViewer(engine, s, index = 0, returnTo = null, other = null) {
  const list = other ? other.list : () => s.album?.snaps || [];
  if (!list().length) return false;
  closeViewer(engine, s);
  const shade = el('div', { class: 'snap-viewer', role: 'dialog', 'aria-modal': 'true', 'aria-label': T.viewer, 'data-snap-viewer': '' });
  const stage = el('div', { class: 'snap-viewer-stage' });
  const img = el('img', { class: 'snap-viewer-img', alt: '', 'data-snap-viewer-img': '' });
  const x = el('button', { type: 'button', class: 'snap-viewer-x', 'aria-label': `${T.close} (Esc)`, 'data-snap-viewer-close': '' }, '×');
  const prev = el('button', { type: 'button', class: 'snap-viewer-step', 'data-snap-step': 'prev', 'aria-label': T.prev }, '‹');
  const next = el('button', { type: 'button', class: 'snap-viewer-step', 'data-snap-step': 'next', 'aria-label': T.next }, '›');
  stage.append(img, prev, next);
  const info = el('div', { class: 'snap-viewer-info' });
  const caption = el('p', { class: 'snap-viewer-caption', 'data-snap-viewer-caption': '' });
  const meta = el('p', { class: 'snap-viewer-meta', 'data-snap-viewer-meta': '' });
  const state = el('p', { class: 'snap-viewer-state', 'data-snap-viewer-state': '' });
  const actions = el('div', { class: 'snap-viewer-actions', 'data-snap-actions': '' });
  const confirm = el('div', { class: 'snap-viewer-confirm', 'data-snap-confirm-row': '', hidden: true });
  const msg = el('p', { class: 'snap-viewer-msg', role: 'status', 'aria-live': 'polite', 'data-snap-viewer-msg': '' });
  // I342: Edit (the Darkroom) beside the actions, for a Snap it may open on.
  const bar = el('div', { class: 'snap-viewer-bar' });
  const edit = el('button', { type: 'button', class: 'snap-viewer-btn', 'data-snap-edit': '', title: D.editTip, hidden: true }, D.edit);
  const back = el('button', { type: 'button', class: 'snap-viewer-btn snap-viewer-back', 'data-snap-back': '' }, T.close);
  back.addEventListener('click', () => x.click());
  bar.append(back, edit, actions);
  info.append(caption, meta, state, bar, confirm, msg);
  shade.append(x, stage, info);
  document.body.append(shade);
  const v = { el: shade, index: Math.max(0, Math.min(list().length - 1, Number(index) || 0)), returnTo, lastId: null, busy: false };
  s.viewer = v;

  const current = () => list()[v.index] || null;
  const off = new Set(); // buttons that stay disabled
  const setBusy = (on) => {
    v.busy = on;
    for (const b of actions.children) if ('disabled' in b || b.tagName === 'BUTTON') b.disabled = on || off.has(b);
  };
  const button = (action, label, fn, extra = {}) => {
    const b = el('button', { type: 'button', class: 'snap-viewer-btn', 'data-snap-action': action, ...extra }, label);
    b.addEventListener('click', fn);
    actions.append(b);
    return b;
  };
  const changed = (out, line) => {
    setAlbum(s, out);
    redrawAlbum(s);
    note(engine, s, line);
  };
  // I197: Send to… (js/snap-send.js), a panel over the buttons for the Snap shown.
  const canSend = () => Boolean(engine.query?.('imReady', engine));
  let send = null;
  const closeSend = (focus = false) => {
    if (!send) return;
    send.stop();
    send = null;
    const b = actions.querySelector('[data-snap-action="send"]');
    b?.setAttribute('aria-expanded', 'false');
    if (focus) b?.focus?.();
  };
  const openSend = () => {
    if (v.busy) return;
    if (send) { closeSend(true); return; }
    msg.textContent = '';
    send = createSendPanel({
      el,
      snap: current,
      linkOf: (snap) => (snap?.public === true ? snapShareUrl(snap.page, document.baseURI) : ''),
      buddies: () => globalThis.groddleBuddies?.drawerView?.()?.rows || [],
      client: () => engine.query?.('realtimeClient'),
      findPlayer: (name) => s.account.findPlayer(name),
      blocked: (id) => engine.query?.('realtimeHidden', id) === true,
      makePublic: async () => {
        const id = current().id;
        changed(await s.account.setSnapPublic(id, true, true), `public:${id}`);
        const at = list().findIndex((y) => y.id === id);
        v.index = Math.max(0, at);
        draw('', true);
      },
      onClose: () => closeSend(true),
    });
    bar.append(send.el);
    actions.querySelector('[data-snap-action="send"]')?.setAttribute('aria-expanded', 'true');
    send.start();
  };
  const draw = (focusAction = '', keepSend = false) => {
    if (!keepSend) closeSend();
    const snap = current();
    if (!snap) {
      closeViewer(engine, s);
      return;
    }
    v.lastId = snap.id;
    img.src = snap.url;
    if (snap.width > 0 && snap.height > 0) {
      img.setAttribute('width', String(snap.width));
      img.setAttribute('height', String(snap.height));
    }
    img.alt = snap.caption || '';
    caption.textContent = snap.caption || '';
    caption.hidden = !snap.caption;
    meta.textContent = [placeText(snap), snapDate(snap.at), T.position(v.index + 1, list().length)].filter(Boolean).join(' · ');
    state.textContent = other ? '' : snapStanding(snap).note;
    prev.disabled = viewerStep(list().length, v.index, -1) < 0;
    next.disabled = viewerStep(list().length, v.index, 1) < 0;
    confirm.hidden = true;
    actions.hidden = false;
    edit.hidden = Boolean(other) || !darkroomState(snap, upgrades(engine)).ok;
    actions.replaceChildren();
    off.clear();
    if (other) {
      other.draw(snap, button, {
        meta: (words) => { meta.textContent = [...words, T.position(v.index + 1, list().length)].filter(Boolean).join(' · '); },
        say: (line) => { if (s.viewer === v) msg.textContent = line; },
      });
      publish(engine, s);
      return;
    }
    for (const action of viewerActions(snap, { send: canSend() })) {
      if (action === 'send') {
        button('send', SNAP_SEND_TEXT.action, openSend, { 'aria-expanded': String(Boolean(send)) });
      } else if (action === 'download') {
        actions.append(el('a', { class: 'snap-viewer-btn', href: snap.download, download: '', 'data-snap-action': 'download' }, T.download));
      } else if (action === 'copy') {
        button('copy', T.copyLink, () => copyLink(current(), msg));
      } else if (action === 'public' || action === 'private') {
        button(action, action === 'public' ? T.makePublic : T.makePrivate, async () => {
          if (v.busy) return;
          setBusy(true);
          const on = action === 'public';
          try {
            changed(await s.account.setSnapPublic(snap.id, on, on), `${on ? 'public' : 'private'}:${snap.id}`);
            v.index = Math.max(0, list().findIndex((y) => y.id === snap.id));
            setBusy(false);
            draw(on ? 'copy' : 'public');
            msg.textContent = on ? T.madePublic : T.madePrivate;
          } catch (err) {
            setBusy(false);
            msg.textContent = err?.message || T.failed;
          }
        });
      } else if (action === 'page') {
        button('page', T.addToPage, async () => {
          if (v.busy) return;
          setBusy(true);
          try {
            changed(await s.account.setSnapPublic(snap.id, true, true), `page:${snap.id}`);
            v.index = Math.max(0, list().findIndex((y) => y.id === snap.id));
            setBusy(false);
            draw('private');
            msg.textContent = T.addedToPage;
          } catch (err) {
            setBusy(false);
            msg.textContent = err?.message || T.failed;
          }
        });
      } else if (action === 'delete') {
        button('delete', T.remove, () => askDelete(snap));
      }
    }
    publish(engine, s);
    if (focusAction) actions.querySelector(`[data-snap-action="${focusAction}"]`)?.focus?.();
  };
  // Delete asks first, in place of the actions.
  const askDelete = (snap) => {
    closeSend();
    actions.hidden = true;
    edit.hidden = true;
    confirm.hidden = false;
    const yes = el('button', { type: 'button', class: 'snap-viewer-btn', 'data-snap-confirm': 'yes' }, T.confirmYes);
    const no = el('button', { type: 'button', class: 'snap-viewer-btn', 'data-snap-confirm': 'no' }, T.confirmNo);
    confirm.replaceChildren(el('p', {}, T.confirmDelete), yes, no);
    no.addEventListener('click', () => draw('delete'));
    yes.addEventListener('click', async () => {
      if (v.busy) return;
      v.busy = true;
      yes.disabled = true;
      no.disabled = true;
      yes.textContent = T.removing;
      try {
        changed(await s.account.deleteSnap(snap.id), `deleted:${snap.id}`);
        v.busy = false;
        if (!list().length) {
          closeViewer(engine, s);
          return;
        }
        v.index = Math.min(v.index, list().length - 1);
        draw();
        msg.textContent = T.deleted;
        x.focus?.();
      } catch (err) {
        v.busy = false;
        draw('delete');
        msg.textContent = err?.message || T.failed;
      }
    });
    no.focus?.();
  };
  const step = (dir) => {
    const to = viewerStep(list().length, v.index, dir);
    if (to < 0 || v.busy) return;
    v.index = to;
    msg.textContent = '';
    draw();
  };
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  edit.addEventListener('click', () => {
    const snap = current();
    if (snap && !v.busy) openDarkroom(engine, s, snap.id, edit);
  });
  v.redraw = () => {
    if (!list().length) return closeViewer(engine, s);
    v.index = Math.max(0, Math.min(list().length - 1, list().findIndex((y) => y.id === v.lastId)));
    return draw();
  };
  x.addEventListener('click', () => closeViewer(engine, s));
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault?.();
      // I197: the Send panel closes first.
      if (send) closeSend(true);
      else closeViewer(engine, s);
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target?.tagName !== 'INPUT') {
      e.preventDefault?.();
      step(e.key === 'ArrowLeft' ? -1 : 1);
    } else if (e.key === 'Tab') {
      // The focus stays inside the viewer while it is open.
      const all = focusables(shade);
      if (!all.length) return;
      const at = all.indexOf(document.activeElement);
      const to = e.shiftKey ? (at <= 0 ? all.length - 1 : at - 1) : (at < 0 || at === all.length - 1 ? 0 : at + 1);
      e.preventDefault?.();
      all[to].focus?.();
    }
  });
  // A swipe across the picture: left for the next Snap, right for the previous.
  let swipe = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    swipe = { x: e.clientX, y: e.clientY };
  });
  stage.addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  });
  stage.addEventListener('pointercancel', () => { swipe = null; });
  // A click on the dark scrim beside the picture closes it.
  stage.addEventListener('click', (e) => { if (e.target === stage) closeViewer(engine, s); });
  draw();
  x.focus?.({ preventScroll: true });
  return true;
}

/* ------------------------------------------------------------------ */
/* The Darkroom (I342, js/snap-darkroom.js)                             */
/* ------------------------------------------------------------------ */

/** A picture route loaded into a canvas (the site's own address: same origin, so it can be filtered). */
function loadCanvas(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      const c = document.createElement('canvas');
      c.width = image.naturalWidth;
      c.height = image.naturalHeight;
      c.getContext('2d').drawImage(image, 0, 0);
      resolve(c);
    };
    image.onerror = () => reject(new Error(D.failed));
    image.src = url;
  });
}

function closeDarkroom(engine, s) {
  const d = s.darkroom;
  if (!d) return;
  s.darkroom = null;
  d.el.remove();
  engine.setData?.('snapDarkroom', 'closed');
  publish(engine, s);
  if (d.returnTo?.isConnected) d.returnTo.focus?.({ preventScroll: true });
}

/**
 * The Darkroom on one of your Snaps (`id`): its picture as taken when the site kept it (mode clean, the
 * Snap's recipe to start from), else as it looks now (mode onTop: crop smaller, filter on top), with
 * Crop, the filters you own and its caption. Save changes sends what changed (darkroomChange) to the
 * site's snaps/<id>/edit, which replaces the picture; the album, the viewer and every Snap Frame
 * showing it follow (note edited:<id>). Refused for a Snap moderators hid (darkroomState).
 */
function openDarkroom(engine, s, id, returnTo = null) {
  const snap = (s.album?.snaps || []).find((x) => x.id === Number(id)) || null;
  const st = darkroomState(snap, upgrades(engine));
  if (!st.ok) {
    if (st.reason && st.reason !== 'missing') engine.toast?.(st.reason, 3200);
    note(engine, s, `darkroom-refused:${Number(id) || 0}`);
    return false;
  }
  closeDarkroom(engine, s);
  const shade = el('div', { class: 'snap-shade snap-darkroom', 'data-snap-darkroom': String(snap.id) });
  const card = el('div', { class: 'snap-polaroid', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'snap-darkroom-title' });
  const title = el('h2', { id: 'snap-darkroom-title', tabindex: '-1' }, D.title);
  const mode = el('p', { class: 'snap-darkroom-note', 'data-snap-darkroom-mode': st.mode }, st.mode === 'clean' ? D.clean : D.onTop);
  const body = el('div', { 'data-snap-darkroom-body': '' });
  body.append(el('p', { class: 'snap-note' }, D.loading));
  const label = el('label', { class: 'snap-darkroom-caption' }, D.caption);
  const input = el('input', { type: 'text', maxlength: String(CAPTION_MAX), placeholder: T.caption, 'data-snap-darkroom-caption': '' });
  input.value = snap.caption || '';
  label.append(input);
  const hideLoc = hideLocationControl('data-snap-darkroom-hide-location', Boolean(snap.hideLocation));
  // #1991: people looked here for Make public, which only the viewer had.
  const pub = checkControl('data-snap-darkroom-public', snap.public === true, T.publicBox, T.publicBoxHelp);
  const row = el('div', { class: 'snap-row' });
  const save = el('button', { type: 'button', class: 'snap-save', 'data-snap-darkroom-save': '', disabled: true }, D.save);
  const cancel = el('button', { type: 'button', class: 'snap-link', 'data-snap-darkroom-cancel': '' }, D.cancel);
  const msg = el('p', { role: 'status', 'aria-live': 'polite', 'data-snap-darkroom-msg': '' });
  row.append(save, cancel);
  card.append(title, mode, body, label, hideLoc.row, pub.row, row, msg);
  shade.append(card);
  document.body.append(shade);
  const d = { el: shade, id: snap.id, mode: st.mode, editor: null, busy: false, returnTo };
  s.darkroom = d;
  engine.setData?.('snapDarkroom', `open:${snap.id}:${st.mode}`);
  publish(engine, s);
  title.focus?.({ preventScroll: true });

  loadCanvas(st.base).then((canvas) => {
    if (s.darkroom !== d) return;
    // A whole-home Snap (G1284) may be taller than a Snap: it keeps the whole-home limits.
    const limits = canvas.height > SNAP_MAX_H ? WHOLE_SNAP : null;
    const source = { canvas, url: st.base, w: canvas.width, h: canvas.height, limits };
    const img = el('img', { alt: '', src: st.base, width: String(canvas.width), height: String(canvas.height) });
    d.editor = snapEditor(engine, s, source, img, { recipe: st.recipe });
    body.replaceChildren(d.editor.stage, d.editor.el, ...(filtersFor(upgrades(engine)).length ? [] : [el('p', { class: 'snap-note' }, D.noFilters)]));
    save.disabled = false;
  }).catch(() => {
    if (s.darkroom === d) body.replaceChildren(el('p', { class: 'snap-note' }, D.failed));
  });

  const doSave = async () => {
    if (s.darkroom !== d || d.busy || !d.editor) return;
    const change = darkroomChange({
      caption: cleanCaption(input.value),
      was: snap.caption || '',
      recipe: d.editor.recipe(),
      wasRecipe: st.recipe,
      mode: st.mode,
      hideLocation: Boolean(hideLoc.input.checked),
      wasHideLocation: Boolean(snap.hideLocation),
    });
    const goPublic = pub.input.checked !== (snap.public === true) ? pub.input.checked : null;
    if (!change && goPublic === null) {
      msg.textContent = D.nothing;
      return;
    }
    d.busy = true;
    save.disabled = true;
    cancel.disabled = true;
    input.disabled = true;
    hideLoc.input.disabled = true;
    pub.input.disabled = true;
    d.editor.disable(true);
    msg.textContent = D.saving;
    engine.setData?.('snapDarkroom', 'saving');
    try {
      await new Promise((r) => setTimeout(r, 0));
      // Private first and public last: what changed is never seen by others in between.
      if (goPublic === false) setAlbum(s, await s.account.setSnapPublic(snap.id, false));
      const out = {
        ...(change && 'caption' in change ? { caption: change.caption } : {}),
        ...(change && 'hideLocation' in change ? { hideLocation: change.hideLocation } : {}),
      };
      if (change?.recipe) {
        const kept = d.editor.picture();
        if (!kept?.b64) throw Object.assign(new Error('the filtered picture is too large'), { code: 'too_large' });
        Object.assign(out, { image: kept.b64, edit: change.recipe, ...(kept.limits === WHOLE_SNAP ? { whole: true } : {}) });
      }
      if (change) setAlbum(s, await s.account.editSnap(snap.id, out));
      if (goPublic === true) setAlbum(s, await s.account.setSnapPublic(snap.id, true, true));
      redrawAlbum(s);
      s.viewer?.redraw?.();
      note(engine, s, `edited:${snap.id}`);
      engine.setData?.('snapDarkroom', 'saved');
      closeDarkroom(engine, s);
      engine.toast?.(D.saved, 2400);
    } catch (err) {
      if (s.darkroom !== d) return;
      d.busy = false;
      save.disabled = false;
      cancel.disabled = false;
      input.disabled = false;
      hideLoc.input.disabled = false;
      pub.input.disabled = false;
      d.editor.disable(false);
      msg.textContent = err?.message || T.failed;
      engine.setData?.('snapDarkroom', `error:${err?.code || ''}`);
    }
  };
  save.addEventListener('click', doSave);
  cancel.addEventListener('click', () => closeDarkroom(engine, s));
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' && !d.busy) {
      if (d.editor?.cropping()) return;
      closeDarkroom(engine, s);
    } else if (e.key === 'Enter' && e.target === input) doSave();
    else if (e.key === 'Tab') {
      // The focus stays inside the Darkroom.
      const all = focusables(card);
      if (!all.length) return;
      const at = all.indexOf(document.activeElement);
      const to = e.shiftKey ? (at <= 0 ? all.length - 1 : at - 1) : (at < 0 || at === all.length - 1 ? 0 : at + 1);
      e.preventDefault?.();
      all[to].focus?.();
    }
  });
  return true;
}

/* ------------------------------------------------------------------ */
/* The Camera: snap travel                                              */
/* ------------------------------------------------------------------ */

function closeTravel(engine, s) {
  const t = s.travel;
  if (!t) return;
  for (const id of t.timers) clearTimeout(id);
  t.el.remove();
  s.travel = null;
  publish(engine, s);
}

/**
 * Whether random-snap travel is blocked where the player stands (#2204): transient instances
 * (quest rooms, races, hosted events) refuse it, while visited neighbour homes (`readVisitScene`)
 * and free-exit scenes (`sceneLeavesFree`, matching teleportation-feature.js) allow it.
 */
export function snapTravelBlocked(engine) {
  return Boolean(engine?.transientInstance?.()) && readVisitScene(engine.streetTsid) == null && engine.sceneLeavesFree?.() !== true;
}

/**
 * Whether a teleport may start here (a quest room or the street's own gate says no); toasts why not.
 * Lane cmds: asked as a snap, so a street still being built is refused (street-jobs-feature
 * travelGate), as every teleport there is: a Snap taken there before its project closed the road
 * led anyone onto it, and it then stayed open for them (#294).
 */
export function snapTravelGateOk(engine, target) {
  const gate = engine.transientInstance?.() ? { ok: false, msg: 'You cannot teleport right now.' } : engine.travelGate?.(target.tsid, { via: 'snap' }) || { ok: true };
  // #2204: visited homes and free-exit scenes are transient scenes too, so re-check through
  // travelGate when snapTravelBlocked allows leaving here.
  const check = gate.ok === false && !snapTravelBlocked(engine) && engine.transientInstance?.()
    ? engine.travelGate?.(target.tsid, { via: 'snap' }) || { ok: true }
    : gate;
  if (check.ok === false) {
    engine.toast?.(check.msg || 'You cannot teleport right now.', 2600);
    return false;
  }
  return true;
}

/**
 * Go there! (main.js 7605-7615): camera_recharging, Tottly's Toys, hit1 for
 * 1 s, then teleportToLocationDelayed (500 ms) to the Snap's spot. The
 * travel screen and the viewer (G1240) both go this way.
 */
function travelTo(engine, s, target, gated = false) {
  if (!target?.tsid || (!gated && !snapTravelGateOk(engine, target))) return false;
  engine.applyBuff?.(RECHARGE_BUFF);
  engine.featsIncrement?.('tottlys_toys', 1);
  engine.playHit?.('hit1', TRAVEL.hitMs);
  note(engine, s, `go:${target.tsid}`);
  setTimeout(() => {
    Promise.resolve(engine.enter?.(target.tsid, { spawnX: target.x, spawnY: target.y })).catch((err) => {
      console.warn('[snaps] travel', err?.message || err);
      engine.toast?.('The teleport fizzled.', 2400);
    });
  }, TRAVEL.goDelayMs);
  return true;
}

/** take_picture: the snap travel screen (SnapTravelView.show). */
function openTravel(engine, s) {
  if (s.travel) return true;
  const state = takePictureState({ recharging: Boolean(engine.hasBuff?.(RECHARGE_BUFF)), dead: dead(engine) });
  if (!state.enabled) {
    engine.toast?.(state.reason, 2400);
    return true;
  }
  const here = engine.street?.label || engine.streetTsid || 'Ur';
  const shade = el('div', { class: 'snap-travel', 'data-snap-travel': '', role: 'dialog', 'aria-label': 'Snap travel' });
  const text = el('p', { class: 'snap-travel-text', 'data-snap-text': '' }, T.travel(here));
  const place = el('div', { class: 'snap-travel-place', 'data-snap-place': '', hidden: true });
  const frame = el('div', { class: 'snap-travel-frame', hidden: true });
  const img = el('img', { alt: '' });
  frame.append(img);
  const buttons = el('div', { class: 'snap-travel-buttons', hidden: true });
  const go = el('button', { type: 'button', class: 'snap-travel-go', 'data-snap-go': '', disabled: true }, T.go);
  const forget = el('button', { type: 'button', class: 'snap-travel-forget', 'data-snap-forget': '' }, T.forget);
  buttons.append(go, forget);
  const author = el('div', { class: 'snap-travel-author', 'data-snap-author': '', hidden: true });
  shade.append(text, frame, place, buttons, author);
  root().append(shade);
  requestAnimationFrame(() => shade.classList.add('is-in'));
  const t = { el: shade, snap: null, timers: [], stage: 'text', loaded: false, waited: 0, target: null };
  s.travel = t;
  publish(engine, s);

  const exclude = engine.streetTsid || '';
  s.account.randomSnap(/^[GL][A-Z0-9]{8,20}$/.test(exclude) ? exclude : '').then((out) => {
    if (s.travel !== t) return;
    const snap = out?.snap;
    if (!snap || !isSnapUrl(snap.url)) return; // nothing: the timeout says wonky
    t.snap = snap;
    const hideLoc = snap.hideLocation === true || snap.hide_location === true || snap.hide_location === 1;
    const meta = hideLoc ? null : streetMeta(snap.street);
    const p = snapPlace(meta);
    if (hideLoc) {
      place.replaceChildren(document.createTextNode(T.hiddenLocation));
    } else {
      place.replaceChildren(document.createTextNode(p.label), el('small', {}, `in ${p.hub}`));
    }
    author.textContent = snapAuthor(snap.owner);
    if (!hideLoc && meta && Number.isFinite(Number(snap.x)) && Number.isFinite(Number(snap.y))) {
      t.target = { tsid: resolveIndexTsid(snap.street), x: Number(snap.x), y: Number(snap.y), label: p.label };
      go.disabled = false;
    }
    img.addEventListener('load', () => { t.loaded = true; }, { once: true });
    img.addEventListener('error', () => { t.snap = null; t.target = null; go.disabled = true; }, { once: true });
    img.src = snap.url;
    publish(engine, s);
  }).catch(() => { /* the timeout says wonky */ });

  const show = () => {
    if (s.travel !== t) return;
    if (!t.loaded) {
      // SnapTravelView.showSnap: retry every 200 ms, give up TIMEOUT_MS after the first try.
      t.waited += 200;
      if (t.waited > TRAVEL.timeoutMs) {
        engine.pushActivity?.(T.wonky);
        note(engine, s, 'wonky');
        closeTravel(engine, s);
        return;
      }
      t.timers.push(setTimeout(show, 200));
      return;
    }
    engine.playSound?.('CAMERA_SHUTTER', { volume: 0.6 });
    flash(() => {
      if (s.travel !== t) return;
      text.hidden = true;
      frame.hidden = false;
      place.hidden = false;
      buttons.hidden = false;
      author.hidden = false;
      img.classList.add('is-in');
      t.stage = 'shown';
      publish(engine, s);
      (go.disabled ? forget : go).focus();
    });
  };
  t.timers.push(setTimeout(show, TRAVEL.showDelayMs + 300));

  const doForget = () => {
    if (s.travel !== t) return;
    // main.js 7617-7623: camera_recharging, cut to 15 s.
    engine.applyBuff?.(RECHARGE_BUFF, { durationSec: FORGET_RECHARGE_SEC });
    note(engine, s, 'forgot');
    closeTravel(engine, s);
  };
  const doGo = () => {
    if (s.travel !== t || !t.target || go.disabled) return;
    if (!snapTravelGateOk(engine, t.target)) return;
    go.disabled = true;
    t.stage = 'going';
    closeTravel(engine, s);
    travelTo(engine, s, t.target, true);
  };
  go.addEventListener('click', doGo);
  forget.addEventListener('click', doForget);
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') doForget();
  });
  return true;
}

export const snapsFeature = {
  id: SNAPS_FEATURE_ID,

  init(engine) {
    if (typeof document === 'undefined') return;
    // G1286: solo (a practice copy too) snaps to the device.
    if (!multiplayer(engine) || globalThis.groddlePractice === true) {
      session = createSoloSession(engine);
      return;
    }
    if (!ITEM_CATALOG[CAMERA_CLASS]) {
      ensureItem(CAMERA_CLASS, { label: 'Camera', baseCost: 1000, stackMax: 1, isTool: true, icon: itemIcon(CAMERA_CLASS) });
    }
    session = createSession(engine);
  },

  onStreetEnter(street, engine) {
    // QA (solo only): &snapcard=1 deals the Snapshottery card.
    const pc = engine?.pc;
    if (sessionFor(engine)?.solo && engine.param?.('snapcard') === '1' && pc && !canSnap(upgrades(engine))) {
      pc.imaginationUpgrades = [...(pc.imaginationUpgrades || []), SNAPSHOTTERY];
    }
  },

  onTick(dtMs, now, engine) {
    if (session && !session.picks && multiplayer(engine)) readySnapPick(engine, session);
  },

  onStreetClear(engine) {
    if (sessionFor(engine)?.travel) closeTravel(engine, session);
  },

  /** catalog_stores.js 1455-1458: the Toy Vendor's Camera, in multiplayer. */
  vendorProfile(profile, engine) {
    if (!multiplayer(engine) || !sessionFor(engine)) return null;
    return withCamera(profile);
  },

  packVerbs(classTsid, engine) {
    if (classTsid !== CAMERA_CLASS || !multiplayer(engine) || !sessionFor(engine)) return [];
    if (countItem(engine.inv, CAMERA_CLASS) < 1) return [];
    if (snapTravelBlocked(engine)) {
      return [
        { id: CAMERA_MODE_VERB, label: T.cameraModeVerbLabel, enabled: true, reason: '', tooltip: T.cameraModeVerbTip, primary: true, sortOn: 54 },
      ];
    }
    const st = takePictureState({ recharging: Boolean(engine.hasBuff?.(RECHARGE_BUFF)), dead: dead(engine) });
    return [
      { id: VERB, label: T.verbLabel, enabled: st.enabled, reason: st.reason, tooltip: T.verbTip, primary: true, sortVerb: 'take a picture with' },
      { id: CAMERA_MODE_VERB, label: T.cameraModeVerbLabel, enabled: true, reason: '', tooltip: T.cameraModeVerbTip, sortOn: 54 },
    ];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid !== CAMERA_CLASS || !multiplayer(engine) || !sessionFor(engine)) return false;
    if (countItem(engine.inv, CAMERA_CLASS) < 1) return false;
    if (verbId === VERB) {
      if (snapTravelBlocked(engine)) {
        engine.query?.('openCameraMode', engine);
        return true;
      }
      return openTravel(engine, session);
    }
    if (verbId === CAMERA_MODE_VERB) {
      engine.query?.('openCameraMode', engine);
      return true;
    }
    return false;
  },

  /** camera-mode-feature: the hint with Enter to snap (CameraManView.as 189-196); solo's says the device (G1286). */
  cameraSnapHint(engine, range) {
    const s = sessionFor(engine);
    if (!s) return null;
    // getCameraAbilities 2155-2165: without the card, the Snapshottery line shows once Eyeballery's is gone.
    if (!canSnap(upgrades(engine))) return Number.isFinite(range) ? `Arrows to look · C to return · ${T.hintUnlock}` : T.hintNoCard;
    if (s.solo) return Number.isFinite(range) ? T.hintDeviceStreet : T.hintDevice;
    return Number.isFinite(range) ? T.hintSnapStreet : T.hintSnap;
  },

  /**
   * G1284: camera-mode-feature's "Snap the whole house" button (and Shift+Enter): its label in
   * your home (or on a visit, where it says why not), null where it is not offered or without the
   * Snapshottery card.
   */
  cameraWholeLabel(engine) {
    if (!sessionFor(engine) || !canSnap(upgrades(engine))) return null;
    const st = wholeState(engine);
    return st?.label || (st?.refused ? HOME_SHOT_COPY.house : null);
  },

  /**
   * G1314: camera-mode-feature's phone Snap button shows when a Snap can be taken here (solo or
   * online, with the Snapshottery card), as the computer's hint offers Enter only then.
   */
  cameraSnapReady(engine) {
    return sessionFor(engine) && canSnap(upgrades(engine)) ? true : null;
  },

  /** #2339: on a phone or tablet, the line for a player without the Snapshottery card (the Snap button is hidden then). */
  cameraUnlockHint(engine) {
    return sessionFor(engine) && !canSnap(upgrades(engine)) ? T.hintUnlock : null;
  },

  /** G1284: the button or Shift+Enter in Camera Mode. Resolves true when handled. */
  cameraWholeSnap(engine, ctx = {}) {
    const s = sessionFor(engine);
    return s ? snapWhole(engine, s, ctx) : null;
  },

  /** camera-mode-feature: Enter while looking. ctx.end() leaves Camera Mode (after a save). */
  cameraSnap(engine, ctx = {}) {
    const s = sessionFor(engine);
    return s ? snapNow(engine, s, ctx) : null;
  },
};
