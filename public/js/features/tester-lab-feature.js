/**
 * The Testers' Lab (ours): permanent gated dark-room hangout for testers (> 25 report points)
 * and administrators, featuring the 5-Tier Tester Progression Ladder (>25, 100, 250, 500, 1000 pts).
 * Pure data/rules/layout live in js/tester-lab.js.
 *
 * - Draws the dark-room light pools, animated decos (Teleporter_Beam, bureaucratic_hall_tv_1_animated,
 *   bureaucrat_farmgame), and all 7 interactive stations (Exit Door, Prototype Teleporter / Weird Door,
 *   Blueprint Workbench, Coding Laptop, DO NOT PRESS Button, gs4 Server Rack, Keepsakes Shelf, and
 *   Hall of Testers & Clearance Board).
 * - Held under instance hold 'tester_lab' (in PLACE_HOLDS: Camera Mode Snaps, chat, sitting,
 *   /code, and emotes work inside the lab; map travel uses the Exit Door or HUD Leave lab).
 * - Online multiplayer shares LAB_TESTERS via realtimeStreet(), syncing keepsakes, button gags,
 *   gs4 reboots, and the shared House Radio (vine-radio-feature.js partyRadio mode + Tier 5 lock).
 *
 * QA (solo): /play/?autostart=1&fresh=1&questoffer=off&qa=testerlab[&labtier=1..5]
 */

import { LEDGER_TEXT, currantsLedgerChoice } from '../currants-ledger.js?v=e2f78e52';
import { ENCUMBERED_TEXT, encumberedChoice } from '../encumbered.js?v=a5c29170';
import { HOME_SWAP_TEXT, homeSwapChoice } from '../home-swap.js?v=247c5133';
import { PLACES_SIGN_TEXT, placesSignChoice } from '../places-signpost.js?v=774a861b';
import { madeChoice } from '../made-for-you.js?v=dbbbd7b4';
import { LAB_COATS, LAB_COAT_RAIL } from '../lab-coats.js?v=96930e6d';
import { MADE_TEXT } from './made-for-you-feature.js?v=389c6ef3';
import { addItem, ensureItem, itemIcon } from '../inventory.js?v=f2b875a0';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { offMapStreet } from '../map-graph.js?v=271e41d3';
import { MODEL_STREET, isLabHome, modelHome } from '../model-home.js?v=f39b7ab5';
import { isRetiredSnowPlace } from '../snow-homes.js?v=2b7b128e';
import { STREET_INDEX } from '../street-loader.js?v=59ab0eb2';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { textureFromUrl } from '../textures.js?v=11bd5173';
import { anchorBottomCentre, standOnFeet } from '../sprite-feet.js?v=c11b1587';
import { sceneAnim } from '../deco-anim.js?v=0175563b';
import { getAmbientMusicConfig } from '../ambient-music.js?v=e3e11f77';
import { radioPlaylist } from '../vine-radio.js?v=73986513';
import { FURNITURE_UPGRADES, TESTER_LAB_EXTRA_UPGRADES } from '../furniture-upgrades.js?v=6753f223';
import { INTERROGATION_FALLBACK } from '../interrogation-room.js?v=f621c3b9';
import { mayTune, normalizeRadio, partyPick, radioSeekSec } from '../birthday-party.js?v=2505079e';
import { APT_TEXTURES, aptSwatchUrl } from '../apartment-style.js?v=01485fb3';
import { HALL_TEXTURES, LIBRARY_TEXTURES, hallSwatchUrl } from '../group-hall-style.js?v=d0fdbcb9';
import { labQuarterHouseChoices } from '../home-house.js?v=836c4cca';
import { lotHouseArt } from '../lot-houses.js?v=27435189';
import { ownStaffPlaque } from '../staff-plaque.js?v=2b169923';
import { enterEventRoom, openGuestInviteCard, openHostEventPlan } from './host-event-feature.js?v=2c403e91';
import { hallStreetJob } from '../group-hall-street.js?v=e3313d1f';
import { hallRoomJob as hallClubJob } from '../group-hall-social.js?v=e257952f';
import { libraryJob } from '../group-hall-library.js?v=2a718258';
import { hallRoomJob as machineRoomJob } from '../group-hall-room.js?v=455924f5';
import { mapsYouMadeCard } from '../tester-lab-maps.js?v=be0e7b3f';
import {
  TESTER_LAB_ARRIVE_SCREEN,
  TESTER_LAB_BOUNDS,
  TESTER_LAB_BUTTON_GAGS,
  TESTER_LAB_CEILING_STYLE,
  TESTER_LAB_DOOR,
  TESTER_LAB_FLOOR_Y,
  TESTER_LAB_FLAGS,
  TESTER_LAB_FRAME_STYLES,
  TESTER_LAB_GUIDE,
  TESTER_LAB_HIDDEN_GROUPS,
  TESTER_LAB_KEEPSAKES,
  TESTER_LAB_KEEPSAKE_META,
  TESTER_LAB_LABEL,
  TESTER_LAB_LIGHTS,
  TESTER_LAB_LOW_GRAVITY_MS,
  TESTER_LAB_LOW_GRAVITY_PHYSICS,
  TESTER_LAB_MP_STREET,
  TESTER_LAB_OLD_GRODDLE_VAULT,
  TESTER_LAB_PROTOTYPES,
  TESTER_LAB_RADIO_SPOT,
  TESTER_LAB_REBOOT_LINE,
  TESTER_LAB_STATIONS,
  TESTER_LAB_TEXT,
  TESTER_LAB_TSID,
  TESTER_LAB_WEIRD_ROOMS,
  TESTER_TIERS,
  WEIRD_ROOM_IGNORED_WALLS,
  isOldGroddleVaultTsid,
  isTesterLabTsid,
  isWeirdRoomTsid,
  labWallJumpStep,
  newLabFlags,
  normalizeTesterLabState,
  testerLabAllowed,
  testerLabEcology,
  testerLabNextTier,
  testerLabPreview,
  testerLabPoints,
  testerLabTier,
  testerLabTierInfo,
  testerLabUnlockedTier,
  weirdRoomByTsid,
} from '../tester-lab.js?v=3554c8bc';

export const TESTER_LAB_FEATURE_ID = 'tester-lab';
const HOLD = 'tester_lab';

const COATS_CLASS = 'tester_lab_coats';
const DOOR_CLASS = 'tester_lab_door';
const TELEPORTER_CLASS = 'tester_lab_teleporter';
const WORKBENCH_CLASS = 'tester_lab_workbench';
const LAPTOP_CLASS = 'tester_lab_laptop';
const BUTTON_CLASS = 'tester_lab_button';
const SERVER_CLASS = 'tester_lab_server';
const KEEPSAKES_CLASS = 'tester_lab_keepsakes';
const CLEARANCE_CLASS = 'tester_lab_clearance';

const DARK_SCALE = 4;
const DARK = 'rgba(4, 7, 13, 0.91)';

let returnTo = null;
let directReturn = null;
let weirdRoomFromLab = false;
let labState = normalizeTesterLabState();
let radio = normalizeRadio();
let radioRecvAt = 0;
let radioTunedAt = 0;
let buttonCount = 0;
let last = '';
let qaStarted = false;
let leaving = false;
let mp = null; // { client, unsub }

let honorRollCache = null; // { fetchedAt, entries: [{ name, points, tier }], error?: string }
let honorRollLoading = false;
let plaqueBusy = false;

let views = [];
let targets = [];

function registerKeepsakeItem(id) {
  const meta = TESTER_LAB_KEEPSAKE_META[id];
  if (!meta) return;
  ensureItem(id, {
    label: meta.name,
    desc: meta.desc,
    baseCost: 0,
    stackMax: 1,
    sellable: false,
    donatable: false,
    tags: ['no_trade', 'collectible'],
  });
}

for (const id of TESTER_LAB_KEEPSAKES) registerKeepsakeItem(id);
let darknessSpr = null;
let demonGlow = null;
let serverGlow = null;
let buttonGlow = null;
let clearanceGlow = null;
let keepsakeSprites = {}; // { [id]: sprite }
let coatSprites = []; // [the coat's number, its sprite]
let workbenchTarget = null;
let keepsakesTarget = null;
let clearanceTarget = null;

let flickerUntil = 0;
let serverFlickerUntil = 0;
let lowGravityUntil = 0;
let animClock = 0;
let askAt = 0;
const ASK_AFTER_MS = 1200;
// #2060: a tester who turned on Pop up when there is something new to test is asked once a page load,
// wherever they are, a few seconds after the game starts (askAnywhere); off, nothing pops up.
let askAnywhere = false;
let askedAnywhere = false;
const ASK_ANYWHERE_AFTER_MS = 4000;

let hud = null; // { bar, title, tierBadge, gravBadge, clearanceBtn, leaveBtn }
let modalHost = null;
let activeModal = null; // { kind, engine }

const isMp = (engine) => engine?.mode === 'multiplayer';
const here = (engine) => isTesterLabTsid(engine?.streetTsid);
const inWeirdRoom = (engine) => weirdRoomFromLab && isWeirdRoomTsid(engine?.streetTsid);
/** The Lab's own homes (js/model-home.js isLabHome): only the Lab leads to them, so standing in one is a Lab visit. */
const inLabHome = (engine) => isLabHome(engine?.streetTsid);
/** Somewhere the Lab sent you: a Weird Door room or one of its homes. */
const inSideRoom = (engine) => inWeirdRoom(engine) || inLabHome(engine);
const screen = (x, y) => ({ x: x - TESTER_LAB_BOUNDS.l, y: y - TESTER_LAB_BOUNDS.t });

function playerPoints(engine) {
  if (isMp(engine)) return testerLabPoints();
  const t = testerLabTier(engine);
  return testerLabTierInfo(t)?.min || 0;
}

function architectPlaqueEnabled(engine) {
  if (isMp(engine)) return globalThis.GRODDLE_MP_BOOT?.architectPlaque === true;
  return labState.architectPlaque === true;
}

function syncEngineState(engine) {
  if (!engine) return;
  const next = {
    unlockedTier: labState.unlockedTier,
    stylesUnlocked: labState.stylesUnlocked,
    keepsakes: [...labState.keepsakes],
    wallJumpLab: labState.wallJumpLab,
    ...(labState.architectPlaque ? { architectPlaque: true } : {}),
    ...(labState.flagsSeen ? { flagsSeen: [...labState.flagsSeen] } : {}),
    ...(labState.newsPopup ? { newsPopup: true } : {}),
  };
  if (engine.testerLabState && typeof engine.testerLabState === 'object') {
    for (const k of Object.keys(engine.testerLabState)) delete engine.testerLabState[k];
    Object.assign(engine.testerLabState, next);
  } else {
    engine.testerLabState = next;
  }
}

function readEngineState(engine) {
  if (!engine?.testerLabState) return;
  const st = engine.testerLabState;
  const merged = normalizeTesterLabState({
    unlockedTier: Math.max(labState.unlockedTier, Number(st.unlockedTier) || 0),
    stylesUnlocked: labState.stylesUnlocked || st.stylesUnlocked === true,
    keepsakes: [...labState.keepsakes, ...(st.keepsakes || [])],
    wallJumpLab: labState.wallJumpLab || st.wallJumpLab === true,
    architectPlaque: labState.architectPlaque || st.architectPlaque === true,
    flagsSeen: [...(labState.flagsSeen || []), ...(Array.isArray(st.flagsSeen) ? st.flagsSeen : [])],
    newsPopup: labState.newsPopup === true || st.newsPopup === true,
  });
  labState = merged;
  syncEngineState(engine);
}

function publish(engine, now = Date.now()) {
  const tier = testerLabTier(engine);
  const gravRemMs = here(engine) ? Math.max(0, lowGravityUntil - now) : 0;
  engine?.setData?.('testerLab', here(engine) ? '1' : '');
  engine?.setData?.('testerLabTier', String(tier));
  engine?.setData?.('testerLabUnlockedTier', String(labState.unlockedTier));
  engine?.setData?.('testerLabStyles', labState.stylesUnlocked ? '1' : '');
  engine?.setData?.('testerLabKeepsakes', labState.keepsakes.join(','));
  engine?.setData?.('testerLabWallJump', labState.wallJumpLab ? '1' : '');
  engine?.setData?.('testerLabWeirdRoom', inSideRoom(engine) ? String(engine.streetTsid || '') : '');
  engine?.setData?.('testerLabButtons', String(buttonCount));
  engine?.setData?.('testerLabLowGravity', gravRemMs > 0 ? '1' : '');
  engine?.setData?.('testerLabLowGravityLeft', gravRemMs > 0 ? String(Math.ceil(gravRemMs / 1000)) : '0');
  engine?.setData?.('testerLabLast', last);
}

function note(engine, text) {
  last = text;
  engine?.setData?.('testerLabLast', text);
}

/* ------------------------------------------------------------------ */
/* Styles & HUD / Modal Chrome                                        */
/* ------------------------------------------------------------------ */

const STYLE = `
.tlab-hud {
  position: absolute; z-index: var(--z-hud); top: calc(var(--safe-t, 0px) + 58px); left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: 7px; padding: 4px 7px 4px 10px; border-radius: 999px;
  color: var(--c-slate-96); background: color-mix(in srgb, var(--c-navy-20b) 94%, transparent);
  box-shadow: 0 6px 20px color-mix(in srgb, var(--minimap-you) 45%, transparent), inset 0 0 0 1.5px color-mix(in srgb, var(--c-blue-76) 35%, transparent);
  font-family: var(--font-ui, system-ui, sans-serif); font-weight: 800; font-size: var(--fs-sm); white-space: nowrap;
}
.tlab-hud[hidden] { display: none; }
:root.camera-mode-on .tlab-hud { display: none; }
.tlab-hud img { width: 22px; height: 22px; object-fit: contain; }
.tlab-hud .tlab-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c-green-82); box-shadow: 0 0 8px var(--c-green-82); }
.tlab-hud .tlab-tier-pill {
  font-size: var(--fs-xs); font-weight: 800; padding: 2px 8px; border-radius: 999px;
  background: color-mix(in srgb, var(--c-gold-90) 18%, transparent); color: var(--c-gold-90); border: 1px solid color-mix(in srgb, var(--c-gold-90) 40%, transparent);
}
.tlab-hud .tlab-grav-pill {
  font-size: var(--fs-xs); font-weight: 800; padding: 2px 8px; border-radius: 999px;
  background: color-mix(in srgb, var(--c-sky-87) 18%, transparent); color: var(--c-sky-90); border: 1px solid color-mix(in srgb, var(--c-sky-87) 45%, transparent);
}
.tlab-hud button {
  border: 0; border-radius: 999px; padding: 4px 11px; font: inherit; font-size: var(--fs-sm); cursor: pointer;
  color: var(--c-navy-20b); background: var(--c-blue-81); font-weight: 800;
}
.tlab-hud button.is-ghost {
  background: color-mix(in srgb, var(--c-blue-81) 16%, transparent); color: var(--c-slate-93b); border: 1px solid color-mix(in srgb, var(--c-blue-81) 35%, transparent);
}
.tlab-hud button.is-ghost:hover { background: color-mix(in srgb, var(--c-blue-81) 28%, transparent); }
.tlab-hud button:hover { background: var(--c-blue-87); }
.tlab-hud .tlab-new { margin-left: 6px; padding: 1px 7px; border-radius: 999px; background: var(--c-gold-90); color: var(--c-navy-20b); }
.tlab-hud .tlab-new[hidden], .tlab-how[hidden] { display: none; }

.tlab-card.tlab-feature { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 6px 14px; align-items: start; }
.tlab-feature > img { width: 44px; height: 44px; object-fit: contain; }
.tlab-feature > div { display: flex; flex-direction: column; gap: 6px; }
.tlab-card .tlab-how p { color: var(--c-green-87); font-weight: 700; }
.tlab-how .tlab-btn { margin-top: 8px; }
.tlab-switch { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--c-slate-96); font: inherit; font-weight: 800; cursor: pointer; }
.tlab-switch-word { min-width: 26px; text-align: right; }
.tlab-switch i { position: relative; width: 48px; height: 28px; border-radius: 999px; background: var(--c-navy-37); box-shadow: inset 0 0 0 2px var(--c-slate-76); transition: background 0.15s; }
.tlab-switch i::after { content: ''; position: absolute; left: 5px; top: 5px; width: 18px; height: 18px; border-radius: 50%; background: var(--c-slate-96); transition: transform 0.15s; }
.tlab-switch[aria-checked="true"] i { background: var(--c-green-62); box-shadow: inset 0 0 0 2px var(--c-green-87); }
.tlab-switch[aria-checked="true"] i::after { transform: translateX(20px); }
.tlab-switch:focus-visible { outline: 3px solid var(--c-blue-81); outline-offset: 3px; border-radius: 10px; }
.tlab-actions.is-stuck { position: sticky; bottom: -16px; margin: 0 -18px -16px; padding: 10px 18px 14px; background: var(--c-navy-23); }
@media (max-width: 560px) { .tlab-hud { top: calc(var(--safe-t, 0px) + 84px); } .tlab-actions .tlab-btn { min-height: 44px; } }
@media (max-width: 520px) { .tlab-card.tlab-feature { grid-template-columns: 36px minmax(0, 1fr) auto; gap: 6px 10px; padding: 12px; } .tlab-feature > img { width: 36px; height: 36px; } .tlab-feature > div { display: contents; } .tlab-feature .tlab-card-row { align-self: center; } .tlab-feature .tlab-switch { grid-column: 3; grid-row: 1; } .tlab-feature p, .tlab-feature .tlab-how { grid-column: 1 / -1; } }
@media (prefers-reduced-motion: reduce) { .tlab-switch i, .tlab-switch i::after { transition: none; } }

.tlab-backdrop {
  position: fixed; inset: 0; z-index: calc(var(--z-modal) + 12);
  background: color-mix(in srgb, var(--c-navy-15) 72%, transparent); backdrop-filter: blur(3px);
  display: flex; align-items: center; justify-content: center; padding: calc(18px + var(--safe-t)) 18px 18px;
}
.tlab-backdrop[hidden] { display: none; }
.tlab-dialog {
  width: min(820px, 100%); max-height: min(86vh, 760px); display: flex; flex-direction: column;
  background: var(--c-navy-23); color: var(--c-slate-96); border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--c-blue-75) 28%, transparent);
  box-shadow: 0 22px 60px color-mix(in srgb, var(--minimap-you) 60%, transparent);
  font-family: var(--font-ui, system-ui, sans-serif); overflow: hidden;
}
.tlab-dialog.is-narrow { width: min(580px, 100%); }
.tlab-head {
  display: flex; align-items: center; gap: 12px; padding: 14px 18px;
  background: linear-gradient(180deg, var(--c-navy-26), var(--c-navy-23));
  border-bottom: 1px solid color-mix(in srgb, var(--c-blue-75) 20%, transparent);
}
.tlab-head img { width: 32px; height: 32px; object-fit: contain; }
.tlab-head h2 { margin: 0; font-size: var(--fs-xl); font-weight: 800; flex: 1; color: var(--c-slate-98); }
.tlab-head .tlab-close {
  border: 1px solid color-mix(in srgb, var(--accent-text) 16%, transparent); background: color-mix(in srgb, var(--surface-bright) 6%, transparent);
  color: var(--c-blue-90); width: 30px; height: 30px; border-radius: 8px; font-size: var(--fs-2xl); line-height: 1; cursor: pointer;
}
.tlab-head .tlab-close:hover { background: color-mix(in srgb, var(--surface-bright) 14%, transparent); color: var(--text-inverse); }
.tlab-body { padding: 16px 18px; overflow: auto; display: flex; flex-direction: column; gap: 14px; }
.tlab-lead { margin: 0; font-size: var(--fs-md); line-height: 1.5; color: var(--c-slate-82); }

.tlab-progress-box {
  display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border-radius: 12px;
  background: linear-gradient(135deg, var(--c-navy-26), var(--c-navy-26));
  border: 1px solid color-mix(in srgb, var(--c-blue-76) 30%, transparent);
}
.tlab-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.tlab-progress-track { height: 8px; border-radius: 999px; background: color-mix(in srgb, var(--surface-bright) 9%, transparent); overflow: hidden; }
.tlab-progress-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--c-blue-70), var(--c-gold-90)); transition: width 0.25s ease; }

.tlab-card-list { display: flex; flex-direction: column; gap: 10px; }
.tlab-vault-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 9px; }
.tlab-card {
  display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; border-radius: 12px;
  background: var(--c-navy-26); border: 1px solid color-mix(in srgb, var(--c-blue-75) 18%, transparent);
}
.tlab-card.is-weird { background: linear-gradient(135deg, var(--c-violet-23), var(--c-navy-26)); border-color: color-mix(in srgb, var(--c-violet-71) 35%, transparent); }
.tlab-card-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tlab-card h3 { margin: 0; font-size: var(--fs-lg); color: var(--text-inverse); }
.tlab-tag {
  font-size: var(--fs-xs); font-weight: 800; padding: 2px 8px; border-radius: 999px;
  background: color-mix(in srgb, var(--c-green-82) 15%, transparent); color: var(--c-green-87); border: 1px solid color-mix(in srgb, var(--c-green-82) 35%, transparent);
}
.tlab-tag.is-gold { background: color-mix(in srgb, var(--c-gold-90) 14%, transparent); color: var(--c-gold-90); border-color: color-mix(in srgb, var(--c-gold-90) 36%, transparent); }
.tlab-tag.is-blue { background: color-mix(in srgb, var(--c-blue-70) 16%, transparent); color: var(--c-blue-84); border-color: color-mix(in srgb, var(--c-blue-70) 38%, transparent); }
.tlab-tag.is-purple { background: color-mix(in srgb, var(--c-violet-71) 18%, transparent); color: var(--c-violet-83); border-color: color-mix(in srgb, var(--c-violet-71) 42%, transparent); }
.tlab-tag.is-locked { background: color-mix(in srgb, var(--surface-bright) 6%, transparent); color: var(--c-slate-76); border-color: color-mix(in srgb, var(--accent-text) 16%, transparent); }
.tlab-card p { margin: 0; font-size: var(--fs-md); line-height: 1.45; color: var(--c-slate-82); }
.tlab-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 2px; }
.tlab-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 7px 14px; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--c-blue-81) 32%, transparent);
  background: var(--c-navy-32); color: var(--c-slate-96); text-decoration: none; font: inherit; font-size: var(--fs-md); font-weight: 700; cursor: pointer;
}
.tlab-btn:hover:not(:disabled) { background: var(--c-navy-37); border-color: color-mix(in srgb, var(--c-blue-81) 60%, transparent); }
.tlab-btn.primary { background: var(--c-blue-70); border-color: var(--c-blue-76); color: var(--c-navy-20b); font-weight: 800; }
.tlab-btn.primary:hover:not(:disabled) { background: var(--c-blue-76); }
.tlab-btn.is-gold { background: var(--c-gold-83b); border-color: var(--c-gold-90); color: var(--c-sand-19); font-weight: 800; }
.tlab-btn.is-gold:hover:not(:disabled) { background: var(--c-gold-90); }
.tlab-btn:disabled { opacity: 0.55; cursor: default; }

.tlab-tier-block {
  display: flex; flex-direction: column; gap: 10px; padding: 13px 14px; border-radius: 12px;
  background: var(--c-navy-26); border: 1px solid color-mix(in srgb, var(--c-blue-75) 22%, transparent);
}
.tlab-tier-block.is-locked { opacity: 0.78; border-style: dashed; }
.tlab-tier-block.is-t5 { border-color: color-mix(in srgb, var(--c-gold-90) 45%, transparent); background: linear-gradient(180deg, var(--c-navy-26), var(--c-navy-23)); }
.tlab-tier-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.tlab-tier-head h3 { margin: 0; font-size: var(--fs-l); color: var(--text-inverse); }

.tlab-group { display: flex; flex-direction: column; gap: 6px; }
.tlab-group-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.tlab-group h4 { margin: 0; font-size: var(--fs-md); color: var(--c-blue-90); }
.tlab-group small { font-size: var(--fs-xs); color: var(--c-blue-72); }
.tlab-style-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(114px, 1fr)); gap: 7px;
}
.tlab-style-tile {
  display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 7px 6px;
  border-radius: 9px; background: var(--c-navy-20b); border: 1px solid color-mix(in srgb, var(--c-blue-75) 14%, transparent);
  text-align: center;
}
.tlab-style-tile img { width: 54px; height: 54px; object-fit: contain; }
.tlab-style-tile span { font-size: var(--fs-xs); line-height: 1.2; color: var(--c-blue-90); font-weight: 600; }

.tlab-keepsake-row {
  display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 12px;
  background: var(--c-navy-26); border: 1px solid color-mix(in srgb, var(--c-blue-75) 20%, transparent);
}
.tlab-keepsake-row.is-locked { opacity: 0.72; }
.tlab-keepsake-row img { width: 52px; height: 52px; object-fit: contain; flex: 0 0 52px; }
.tlab-keepsake-info { flex: 1; display: flex; flex-direction: column; gap: 4px; }
.tlab-keepsake-info strong { font-size: var(--fs-base); color: var(--text-inverse); }
.tlab-keepsake-info p { margin: 0; font-size: var(--fs-sm); color: var(--c-slate-82); line-height: 1.4; }

.tlab-honor-list {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px;
}
.tlab-honor-entry {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 12px; border-radius: 10px; background: var(--c-navy-20b); border: 1px solid color-mix(in srgb, var(--c-gold-90) 30%, transparent);
}
.tlab-honor-entry strong { font-size: var(--fs-md); color: var(--c-gold-93b); }
.tlab-honor-entry span { font-size: var(--fs-sm); color: var(--c-slate-82); font-weight: 700; }

.tlab-maps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.tlab-map { display: flex; align-items: baseline; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; font-size: var(--fs-md); line-height: 1.4; color: var(--c-slate-98); }
.tlab-map span { min-width: 0; overflow-wrap: anywhere; }
.tlab-map strong { font-weight: 700; color: var(--c-slate-82); }
.tlab-map.is-won strong { color: var(--c-green-87); }

.tlab-toggle-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 11px 14px; border-radius: 11px; background: var(--c-navy-20b); border: 1px solid color-mix(in srgb, var(--c-blue-75) 20%, transparent);
}
.tlab-toggle-row strong { display: block; font-size: var(--fs-md); color: var(--c-slate-98); }
.tlab-toggle-row small { display: block; font-size: var(--fs-sm); color: var(--c-slate-76); line-height: 1.35; }
`;

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('tester-lab-feature-style')) return;
  const style = document.createElement('style');
  style.id = 'tester-lab-feature-style';
  style.textContent = STYLE;
  document.head.appendChild(style);
}

function buildHud(engine) {
  if (hud?.bar?.isConnected || typeof document === 'undefined') return;
  ensureStyles();
  const host = document.getElementById('hog-haul-hud')?.parentElement || document.getElementById('game-root') || document.body;
  const bar = document.createElement('section');
  bar.id = 'tester-lab-hud';
  bar.className = 'tlab-hud';
  bar.hidden = true;
  bar.setAttribute('aria-live', 'polite');
  const dot = document.createElement('span');
  dot.className = 'tlab-dot';
  dot.setAttribute('aria-hidden', 'true');
  const img = document.createElement('img');
  img.alt = '';
  img.src = 'assets/sprites/furniture/upgrades/furniture_tabledeco/139@3x.webp';
  const title = document.createElement('span');
  title.textContent = TESTER_LAB_LABEL;
  const tierBadge = document.createElement('span');
  tierBadge.className = 'tlab-tier-pill';
  const gravBadge = document.createElement('span');
  gravBadge.className = 'tlab-grav-pill';
  gravBadge.hidden = true;
  gravBadge.dataset.tlabLowGravity = '';
  const hostEvBtn = document.createElement('button');
  hostEvBtn.type = 'button';
  hostEvBtn.className = 'is-ghost';
  hostEvBtn.dataset.tlabHostEvent = '1';
  hostEvBtn.textContent = 'Host an Event';
  hostEvBtn.title = 'Open Host an Event (Lab Beta)';
  hostEvBtn.addEventListener('click', () => openHostEventPlan(engine));
  const featBtn = document.createElement('button');
  featBtn.type = 'button';
  featBtn.className = 'is-ghost';
  featBtn.dataset.tlabFeatures = '1';
  featBtn.title = TESTER_LAB_TEXT.featuresTip;
  const featNew = document.createElement('b');
  featNew.className = 'tlab-new';
  featBtn.append(TESTER_LAB_TEXT.features, featNew);
  featBtn.addEventListener('click', () => openFeaturesModal(engine));
  const protoBtn = document.createElement('button');
  protoBtn.type = 'button';
  protoBtn.className = 'is-ghost';
  protoBtn.dataset.tlabPrototypes = '1';
  protoBtn.textContent = 'Prototypes';
  protoBtn.title = 'Open the Prototype Teleporter';
  protoBtn.addEventListener('click', () => openTeleporterModal(engine));
  const clearanceBtn = document.createElement('button');
  clearanceBtn.type = 'button';
  clearanceBtn.className = 'is-ghost';
  clearanceBtn.dataset.tlabClearance = '';
  clearanceBtn.textContent = 'Clearance';
  clearanceBtn.addEventListener('click', () => openClearanceModal(engine));
  const guideBtn = document.createElement('button');
  guideBtn.type = 'button';
  guideBtn.className = 'is-ghost';
  guideBtn.dataset.tlabGuide = '1';
  guideBtn.textContent = TESTER_LAB_TEXT.guide;
  guideBtn.title = TESTER_LAB_TEXT.guideTip;
  guideBtn.addEventListener('click', () => openGuideModal(engine));
  const leaveBtn = document.createElement('button');
  leaveBtn.type = 'button';
  leaveBtn.dataset.tlabLeave = '';
  leaveBtn.textContent = TESTER_LAB_TEXT.leave;
  leaveBtn.title = TESTER_LAB_TEXT.leaveTip;
  leaveBtn.addEventListener('click', () => {
    if (inSideRoom(engine)) returnFromWeirdRoom(engine);
    else leaveTesterLab(engine);
  });
  bar.append(dot, img, title, tierBadge, gravBadge, featBtn, hostEvBtn, protoBtn, clearanceBtn, guideBtn, leaveBtn);
  host.appendChild(bar);
  hud = { bar, title, tierBadge, gravBadge, featBtn, featNew, hostEvBtn, protoBtn, clearanceBtn, guideBtn, leaveBtn };
}

function setTextIfChanged(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

function setHiddenIfChanged(node, value) {
  const hidden = Boolean(value);
  if (node && node.hidden !== hidden) node.hidden = hidden;
}

function setTitleIfChanged(node, value) {
  if (node && node.title !== value) node.title = value;
}

function renderHud(engine, now = Date.now()) {
  if (!hud) return;
  const insideLab = here(engine);
  const insideWeird = inSideRoom(engine);
  const showBar = insideLab || insideWeird;
  setHiddenIfChanged(hud.bar, !showBar);
  if (!showBar) return;
  if (insideWeird) {
    const rm = weirdRoomByTsid(engine?.streetTsid);
    setTextIfChanged(hud.title, inLabHome(engine) ? modelHome(engine.streetTsid).label : rm ? `Weird Door · ${rm.name}` : 'Weird Door');
    setHiddenIfChanged(hud.tierBadge, true);
    setHiddenIfChanged(hud.gravBadge, true);
    setHiddenIfChanged(hud.hostEvBtn, true);
    setHiddenIfChanged(hud.featBtn, true);
    setHiddenIfChanged(hud.protoBtn, true);
    setHiddenIfChanged(hud.clearanceBtn, true);
    setHiddenIfChanged(hud.guideBtn, true);
    setTextIfChanged(hud.leaveBtn, TESTER_LAB_TEXT.returnToLab);
    setTitleIfChanged(hud.leaveBtn, TESTER_LAB_TEXT.returnToLabTip);
    if (hud.leaveBtn.dataset.tlabReturnLab !== '1') hud.leaveBtn.dataset.tlabReturnLab = '1';
    return;
  }
  const tier = testerLabTier(engine);
  const info = testerLabTierInfo(tier);
  setHiddenIfChanged(hud.hostEvBtn, false);
  setHiddenIfChanged(hud.featBtn, false);
  const fresh = newLabFlags(labState.flagsSeen, labFlagOn).length;
  setHiddenIfChanged(hud.featNew, !fresh);
  setTextIfChanged(hud.featNew, `${fresh} new`);
  setHiddenIfChanged(hud.protoBtn, false);
  setHiddenIfChanged(hud.clearanceBtn, false);
  setHiddenIfChanged(hud.guideBtn, false);
  setTextIfChanged(hud.title, TESTER_LAB_LABEL);
  setHiddenIfChanged(hud.tierBadge, !info);
  if (info) setTextIfChanged(hud.tierBadge, `${info.short} ${info.label}`);
  const gravRemMs = insideLab ? Math.max(0, lowGravityUntil - now) : 0;
  setHiddenIfChanged(hud.gravBadge, gravRemMs <= 0);
  if (gravRemMs > 0) {
    setTextIfChanged(hud.gravBadge, `Low Gravity · ${Math.ceil(gravRemMs / 1000)}s`);
  }
  const leaveTip = directReturn?.label
    ? `Leave the lab and return to ${directReturn.label}.`
    : TESTER_LAB_TEXT.leaveTip;
  setTextIfChanged(hud.leaveBtn, TESTER_LAB_TEXT.leave);
  setTitleIfChanged(hud.leaveBtn, leaveTip);
  if ('tlabReturnLab' in hud.leaveBtn.dataset) delete hud.leaveBtn.dataset.tlabReturnLab;
}

function ensureModalHost() {
  if (modalHost?.isConnected || typeof document === 'undefined') return modalHost;
  ensureStyles();
  modalHost = document.createElement('div');
  modalHost.id = 'tester-lab-modal';
  modalHost.className = 'tlab-backdrop';
  modalHost.hidden = true;
  modalHost.addEventListener('click', (e) => {
    if (e.target === modalHost) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeModal) {
      e.stopPropagation();
      closeModal();
    }
  });
  document.body.appendChild(modalHost);
  return modalHost;
}

export function closeModal() {
  activeModal = null;
  if (modalHost) {
    modalHost.hidden = true;
    modalHost.replaceChildren();
  }
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, String(v));
  }
  for (const child of [].concat(children)) {
    if (child != null) node.append(child);
  }
  return node;
}

function openDialog(kind, engine, { title, icon, narrow = false }, contentNodes) {
  const host = ensureModalHost();
  if (!host) return;
  activeModal = { kind, engine };
  const closeBtn = el('button', {
    type: 'button',
    class: 'tlab-close',
    'aria-label': 'Close',
    text: '×',
    onclick: () => closeModal(),
  });
  const head = el('div', { class: 'tlab-head' }, [
    icon ? el('img', { src: icon, alt: '' }) : null,
    el('h2', { text: title }),
    closeBtn,
  ]);
  const body = el('div', { class: 'tlab-body' }, contentNodes);
  const dlg = el('div', {
    class: `tlab-dialog${narrow ? ' is-narrow' : ''}`,
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': title,
    'data-tlab-modal': kind,
  }, [head, body]);
  host.replaceChildren(dlg);
  host.hidden = false;
  closeBtn.focus?.({ preventScroll: true });
}

function buildTierProgressBanner(engine, actionNode = null) {
  const tier = testerLabTier(engine);
  const info = testerLabTierInfo(tier);
  const pts = playerPoints(engine);
  const next = testerLabNextTier(pts);
  const pct = tier >= 5 || !next ? 100 : Math.round(next.progress * 100);
  const progressText = tier >= 5 || !next
    ? 'Max tier reached: Architect of Ur (1,000+ pts)'
    : `${pts.toLocaleString('en-US')} / ${next.min.toLocaleString('en-US')} pts (${next.needed.toLocaleString('en-US')} pts to ${next.short} ${next.label})`;
  return el('div', { class: 'tlab-progress-box', 'data-tlab-progress': String(tier) }, [
    el('div', { class: 'tlab-progress-top' }, [
      el('div', { class: 'tlab-card-row' }, [
        el('span', { class: `tlab-tag${tier >= 5 ? ' is-gold' : ' is-blue'}`, text: info ? `${info.short} · ${info.label}` : 'Tester' }),
        el('span', { class: 'tlab-lead', text: progressText }),
      ]),
      actionNode,
    ]),
    el('div', { class: 'tlab-progress-track', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, [
      el('div', { class: 'tlab-progress-fill', style: `width:${pct}%` }),
    ]),
  ]);
}

/* ------------------------------------------------------------------ */
/* Station Modals                                                     */
/* ------------------------------------------------------------------ */

let sharedLabAccount = null;

function labAccount(engine) {
  if (engine?.account) return engine.account;
  if (!sharedLabAccount) {
    const boot = globalThis.GRODDLE_MP_BOOT || {};
    const baseUri = typeof document !== 'undefined' ? document.baseURI : '';
    sharedLabAccount = createMinnAccount({ baseUri, nonce: boot.nonce || '' });
  }
  return sharedLabAccount;
}

export function openTeleporterModal(engine) {
  const tier = testerLabTier(engine);
  const weirdUnlocked = tier >= 4;
  const isOnline = engine?.mode === 'multiplayer';
  const protoCards = TESTER_LAB_PROTOTYPES.filter((p) => !p.flag).map((p) => {
    let actions;
    if (p.action === 'housing-showroom') {
      const links = Array.isArray(p.extraLinks) ? p.extraLinks : [];
      actions = links.map((lnk, i) => {
        const place = lnk.place || 'house';
        const href = isOnline ? `/play/?showroom=${place}&as=online` : `/play/?showroom=${place}`;
        return el('a', {
          class: `tlab-btn${i === 0 ? ' primary' : ''}`,
          href,
          target: '_blank',
          rel: 'noopener',
          'data-tlab-showroom': place,
          text: lnk.label,
        });
      });
    } else if (p.action === 'lab-homes') {
      actions = p.rooms.map((rm, i) => el('button', {
        type: 'button',
        class: `tlab-btn${i === 0 ? ' primary' : ''}`,
        'data-tlab-home-go': rm.tsid,
        text: rm.label,
        onclick: () => enterLabHome(engine, rm.tsid),
      }));
    } else if (p.action === 'ride') {
      actions = [el('button', { type: 'button', class: 'tlab-btn primary', 'data-tlab-ride': p.to.tsid, text: p.to.label, onclick: () => rideFromLab(engine, p.to) })];
    } else if (p.action === 'host-event') {
      actions = isOnline
        ? [
            el('button', {
              type: 'button',
              class: 'tlab-btn primary',
              'data-tlab-launch-host-event': '1',
              text: 'Host an Event',
              onclick: () => { closeModal(); openHostEventPlan(engine); },
            }),
          ]
        : [
            el('a', {
              class: 'tlab-btn primary',
              href: '/play/online/',
              text: 'Switch to Online Character',
            }),
            el('button', {
              type: 'button',
              class: 'tlab-btn',
              'data-tlab-launch-host-event': '1',
              text: 'Try Offline Preview',
              onclick: () => { closeModal(); openHostEventPlan(engine); },
            }),
          ];
    } else if (Array.isArray(p.extraLinks) && p.extraLinks.length) {
      actions = p.extraLinks.map((lnk, i) => el('a', {
        class: `tlab-btn${i === 0 ? ' primary' : ''}`,
        href: lnk.href,
        target: '_blank',
        rel: 'noopener',
        text: lnk.label,
      }));
    } else {
      actions = [el('a', {
        class: 'tlab-btn primary',
        href: p.href,
        target: '_blank',
        rel: 'noopener',
        text: `Launch ${p.name}`,
      })];
    }
    return el('div', { class: 'tlab-card', 'data-proto-id': p.id }, [
      el('div', { class: 'tlab-card-row' }, [
        el('h3', { text: p.name }),
        p.tag ? el('span', { class: 'tlab-tag', text: p.tag }) : null,
      ]),
      el('p', { text: p.desc }),
      el('div', { class: 'tlab-actions' }, actions),
    ]);
  });

  const liveEventsBox = el('div', { class: 'tlab-card-list', 'data-tlab-live-events': '1' }, [
    el('p', { class: 'tlab-lead', text: isOnline ? 'Checking live Lab events...' : 'Sign in on /play/online/ with your online character to host and join collaborative Lab events.' }),
  ]);
  if (isOnline) {
    const account = labAccount(engine);
    Promise.all([
      account.myHostEvent?.().catch(() => null),
      account.openHostEvents?.().catch(() => null),
    ]).then(([mine, openRes]) => {
      if (!liveEventsBox.isConnected) return;
      const nodes = [];
      if (mine?.active) {
        const a = mine.active;
        nodes.push(el('div', { class: 'tlab-card' }, [
          el('div', { class: 'tlab-card-row' }, [
            el('h3', { text: `Your event: ${a.title}` }),
            el('span', { class: 'tlab-tag is-gold', text: a.phase }),
          ]),
          el('div', { class: 'tlab-actions' }, [
            el('button', {
              type: 'button',
              class: 'tlab-btn primary',
              text: 'Return to room',
              onclick: () => { closeModal(); enterEventRoom(engine, a); },
            }),
          ]),
        ]));
      }
      for (const ev of (openRes?.events || [])) {
        if (mine?.active && ev.id === mine.active.id) continue;
        nodes.push(el('div', { class: 'tlab-card' }, [
          el('div', { class: 'tlab-card-row' }, [
            el('h3', { text: ev.title }),
            el('span', { class: 'tlab-tag is-blue', text: `${ev.phase} · by ${ev.hostName}` }),
          ]),
          ev.message ? el('p', { text: ev.message }) : null,
          el('div', { class: 'tlab-actions' }, [
            el('button', {
              type: 'button',
              class: 'tlab-btn primary',
              text: 'View invite',
              onclick: () => { closeModal(); openGuestInviteCard(engine, ev); },
            }),
          ]),
        ]));
      }
      if (!nodes.length) {
        nodes.push(el('p', { class: 'tlab-lead', text: 'No open Lab events running right now. Start one above!' }));
      }
      liveEventsBox.replaceChildren(...nodes);
    });
  }

  const weirdCards = TESTER_LAB_WEIRD_ROOMS.map((rm) => el('div', { class: 'tlab-card is-weird', 'data-weird-room': rm.tsid }, [
    el('div', { class: 'tlab-card-row' }, [
      el('h3', { text: rm.name }),
      el('span', { class: `tlab-tag ${weirdUnlocked ? 'is-purple' : 'is-locked'}`, text: weirdUnlocked ? 'Tier 4 Ready' : 'Unlocks at Tier 4 (500+ pts)' }),
    ]),
    el('p', { text: rm.desc }),
    el('div', { class: 'tlab-actions' }, [
      el('button', {
        type: 'button',
        class: `tlab-btn${weirdUnlocked ? ' primary' : ''}`,
        disabled: !weirdUnlocked,
        'data-tlab-weird-go': rm.tsid,
        text: weirdUnlocked ? `Step into ${rm.name}` : 'Locked (500+ pts)',
        onclick: () => enterWeirdRoom(engine, rm.tsid),
      }),
    ]),
  ]));

  const vaultCards = TESTER_LAB_OLD_GRODDLE_VAULT.map((rm) => el('div', { class: 'tlab-card is-weird', 'data-weird-room': rm.tsid, 'data-weird-vault': rm.tsid }, [
    el('div', { class: 'tlab-card-row' }, [
      el('h3', { text: rm.name }),
      el('span', { class: `tlab-tag ${weirdUnlocked ? 'is-purple' : 'is-locked'}`, text: weirdUnlocked ? rm.region : 'Tier 4 (500+ pts)' }),
    ]),
    el('p', { text: rm.desc }),
    el('div', { class: 'tlab-actions' }, [
      el('button', {
        type: 'button',
        class: `tlab-btn${weirdUnlocked ? ' primary' : ''}`,
        disabled: !weirdUnlocked,
        'data-tlab-weird-go': rm.tsid,
        text: weirdUnlocked ? `Step into ${rm.name}` : 'Locked (500+ pts)',
        onclick: () => enterWeirdRoom(engine, rm.tsid),
      }),
    ]),
  ]));

  openDialog('teleporter', engine, {
    title: 'Prototype Teleporter & Weird Door',
    icon: 'assets/decos/groddle/Teleporter_Base.webp',
  }, [
    el('p', { class: 'tlab-lead', text: 'Jump into unreleased experiments or, at Tier 4 (Chief Debugger), step through the Weird Door into secret rooms and the Old Groddle Vault.' }),
    el('section', { class: 'tlab-group' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: 'Experimental Playgrounds' }),
        el('small', { text: 'Opens separately so your session in the Lab stays put.' }),
      ]),
      el('div', { class: 'tlab-card-list' }, protoCards),
    ]),
    el('section', { class: 'tlab-group' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: TESTER_LAB_TEXT.featuresTitle }),
        el('button', { type: 'button', class: 'tlab-btn', 'data-tlab-features-open': '1', text: TESTER_LAB_TEXT.featuresAll, onclick: () => openFeaturesModal(engine) }),
      ]),
    ]),
    el('section', { class: 'tlab-group' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: "What's On (Lab Events)" }),
        el('small', { text: 'Live events hosted from The Testers\' Lab.' }),
      ]),
      liveEventsBox,
    ]),
    el('section', { class: 'tlab-group', 'data-tlab-weird-section': '1' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: 'Weird Door · Secret & Unusual Rooms (Tier 4 · 500+ pts)' }),
        el('small', { text: 'Hidden, quest-only, and unusual rooms preserved from Glitch. Use Return to Lab to come right back.' }),
      ]),
      el('div', { class: 'tlab-card-list' }, weirdCards),
    ]),
    el('section', { class: 'tlab-group', 'data-tlab-vault-section': '1' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: 'Weird Door · Old Groddle Vault (Tier 4 · 500+ pts)' }),
        el('small', { text: 'Fifteen retired Old Groddle Forest streets and Old Main Street, preserved for exploration. Visits stay off the Map and Completist counts; use Return to Lab anytime.' }),
      ]),
      el('div', { class: 'tlab-vault-grid' }, vaultCards),
    ]),
  ]);
  note(engine, 'modal:teleporter');
}

/** Each Lab feature's own switch, by its id in TESTER_LAB_FLAGS. */
const LAB_FLAGS = {
  'currants-ledger': { on: () => currantsLedgerChoice().on, set: (next, engine) => engine.query?.('currantsLedgerFlag', next, engine), text: LEDGER_TEXT },
  encumbered: { on: () => encumberedChoice().on, set: (next, engine) => engine.query?.('encumberedFlag', next, engine), text: ENCUMBERED_TEXT },
  'places-signpost': { on: () => placesSignChoice().on, set: (next, engine) => engine.query?.('placesSignpostFlag', next, engine), text: PLACES_SIGN_TEXT },
  'home-swap': { on: () => homeSwapChoice().on, set: (next, engine) => engine.query?.('homeSwapFlag', next, engine), text: HOME_SWAP_TEXT, open: (engine) => engine.query?.('homeSwapOpen', engine) },
  'made-for-you': {
    on: () => madeChoice().on,
    set: (next, engine) => engine.query?.('madeForYouFlag', next, engine),
    text: MADE_TEXT,
    open: (engine) => engine.openLookTab?.('made'),
  },
};
const labFlagOn = (id) => LAB_FLAGS[id]?.on() === true;

function featureCard(engine, f, fresh) {
  const open = LAB_FLAGS[f.id].open;
  const how = el('div', { class: 'tlab-how', hidden: !labFlagOn(f.id) }, [
    el('p', { text: f.how }),
    open ? el('button', { type: 'button', class: 'tlab-btn', 'data-tlab-flag-open': f.id, text: LAB_FLAGS[f.id].text.open, onclick: () => { closeModal(); open(engine); } }) : null,
  ]);
  const toggle = el('button', {
    type: 'button',
    class: 'tlab-switch',
    role: 'switch',
    'aria-checked': String(labFlagOn(f.id)),
    'aria-labelledby': `tlab-flag-${f.id}`,
    'data-tlab-flag': f.id,
    onclick: () => {
      const next = !labFlagOn(f.id);
      LAB_FLAGS[f.id].set(next, engine);
      const on = labFlagOn(f.id);
      toggle.setAttribute('aria-checked', String(on));
      word.textContent = on ? 'On' : 'Off';
      how.hidden = !on;
      engine.playSound?.('UI_TOGGLE', { volume: 0.45 });
      engine.toast?.(on ? LAB_FLAGS[f.id].text.enabledToast : LAB_FLAGS[f.id].text.disabledToast, 3400);
    },
  });
  const word = el('span', { class: 'tlab-switch-word', 'aria-hidden': 'true', text: labFlagOn(f.id) ? 'On' : 'Off' });
  toggle.append(word, el('i', { 'aria-hidden': 'true' }));
  return el('div', { class: 'tlab-card tlab-feature', 'data-proto-id': f.id }, [
    el('img', { src: itemIcon(f.icon), alt: '' }),
    el('div', {}, [
      el('div', { class: 'tlab-card-row' }, [
        el('h3', { id: `tlab-flag-${f.id}`, text: f.name }),
        fresh ? el('span', { class: 'tlab-tag is-gold', text: 'New' }) : null,
      ]),
      el('p', { text: f.desc }),
      how,
    ]),
    toggle,
  ]);
}

/** #2060: is Pop up when there is something new to test on (off unless the tester turned it on)? */
export const labNewsPopupOn = () => labState.newsPopup === true;

/** #2060: the tester's own switch for the pop up, kept in their save (online too: the save is their Minn save). */
export function setLabNewsPopup(on, engine) {
  labState = normalizeTesterLabState({ ...labState, newsPopup: on === true });
  syncEngineState(engine);
  engine?.save?.();
  return labNewsPopupOn();
}

function newsCard(engine) {
  const toggle = el('button', {
    type: 'button',
    class: 'tlab-switch',
    role: 'switch',
    'aria-checked': String(labNewsPopupOn()),
    'aria-labelledby': 'tlab-news-title',
    'aria-describedby': 'tlab-news-desc',
    'data-tlab-news-popup': '1',
    onclick: () => {
      const on = setLabNewsPopup(!labNewsPopupOn(), engine);
      toggle.setAttribute('aria-checked', String(on));
      word.textContent = on ? 'On' : 'Off';
      engine.playSound?.('UI_TOGGLE', { volume: 0.45 });
      engine.toast?.(on ? TESTER_LAB_TEXT.newsOnToast : TESTER_LAB_TEXT.newsOffToast, 3400);
      note(engine, on ? 'news-popup:on' : 'news-popup:off');
    },
  });
  const word = el('span', { class: 'tlab-switch-word', 'aria-hidden': 'true', text: labNewsPopupOn() ? 'On' : 'Off' });
  toggle.append(word, el('i', { 'aria-hidden': 'true' }));
  return el('div', { class: 'tlab-card tlab-feature tlab-news', 'data-tlab-news': '1' }, [
    el('img', { src: itemIcon('artifact_ear_trumpet'), alt: '' }),
    el('div', {}, [
      el('div', { class: 'tlab-card-row' }, [el('h3', { id: 'tlab-news-title', text: TESTER_LAB_TEXT.newsTitle })]),
      el('p', { id: 'tlab-news-desc', text: TESTER_LAB_TEXT.newsDesc }),
    ]),
    toggle,
  ]);
}

/** The Lab's features with their switches; only: the new ones alone, as a visit asks about them. */
export function openFeaturesModal(engine, { only = null } = {}) {
  const fresh = newLabFlags(labState.flagsSeen, labFlagOn).map((f) => f.id);
  const list = only ? TESTER_LAB_FLAGS.filter((f) => only.includes(f.id)) : TESTER_LAB_FLAGS;
  openDialog('features', engine, {
    title: only ? TESTER_LAB_TEXT.featuresNewTitle : TESTER_LAB_TEXT.featuresTitle,
    icon: 'assets/sprites/furniture/upgrades/furniture_tabledeco/139@3x.webp',
    narrow: true,
  }, [
    el('p', { class: 'tlab-lead', text: only ? TESTER_LAB_TEXT.featuresNewLead : TESTER_LAB_TEXT.featuresLead }),
    el('div', { class: 'tlab-card-list' }, list.map((f) => featureCard(engine, f, fresh.includes(f.id)))),
    only ? el('p', { class: 'tlab-lead', text: TESTER_LAB_TEXT.featuresFoot }) : null,
    el('div', { class: 'tlab-card-list' }, [newsCard(engine)]),
    el('div', { class: 'tlab-actions is-stuck' }, [
      el('button', { type: 'button', class: 'tlab-btn primary', 'data-tlab-features-done': '1', text: TESTER_LAB_TEXT.featuresDone, onclick: () => closeModal() }),
      list.length < TESTER_LAB_FLAGS.length ? el('button', { type: 'button', class: 'tlab-btn', text: TESTER_LAB_TEXT.featuresAll, onclick: () => openFeaturesModal(engine) }) : null,
    ]),
  ]);
  if (fresh.length) {
    labState = normalizeTesterLabState({ ...labState, flagsSeen: [...(labState.flagsSeen || []), ...list.map((f) => f.id)] });
    syncEngineState(engine);
    engine.save?.();
  }
  note(engine, 'modal:features');
}

/**
 * #2060 (Austin 2026-12-29: opt-in): only for a tester who turned on Pop up when there is something new
 * to test. Then a visit to the Lab asks once about the features new to this player, a moment after they
 * arrive, and so does a page load wherever they are (askAnywhere, once the game is not busy). Off, nothing
 * pops up: the Lab's Features button still says how many are new. Solo QA: only with &labnew=1.
 */
function askNewFeatures(engine, now) {
  if (!askAt || now < askAt) return;
  if (!labNewsPopupOn() || !engine.started || (!askAnywhere && !here(engine))) { askAt = 0; askAnywhere = false; return; }
  if (activeModal) return;
  if (!here(engine) && engine.busy?.({ ignoreHome: true, ignoreHold: true })) return;
  askAt = 0;
  askAnywhere = false;
  if (!testerLabAllowed(engine)) return;
  if (testerLabPreview(engine) && String(engine.param?.('labnew') || '') !== '1') return;
  const fresh = newLabFlags(labState.flagsSeen, labFlagOn).map((f) => f.id);
  if (fresh.length) openFeaturesModal(engine, { only: fresh });
}

export function openGuideModal(engine) {
  const cards = TESTER_LAB_GUIDE.sections.map((sec, idx) => el('div', {
    class: 'tlab-card',
    'data-tlab-guide-section': sec.id,
  }, [
    el('div', { class: 'tlab-card-row' }, [
      el('span', { class: 'tlab-tag is-blue', text: String(idx + 1) }),
      el('h3', { text: sec.heading }),
    ]),
    el('p', { text: sec.body }),
  ]));

  openDialog('guide', engine, {
    title: TESTER_LAB_GUIDE.title,
    icon: 'assets/sprites/icons/artifact_roll_of_blueprints@3x.webp',
    narrow: true,
  }, [
    el('p', { class: 'tlab-lead', text: TESTER_LAB_GUIDE.lead }),
    el('div', { class: 'tlab-card-list' }, cards),
    el('div', { class: 'tlab-actions' }, [
      el('button', {
        type: 'button',
        class: 'tlab-btn primary',
        'data-tlab-guide-close': '1',
        text: 'Got it',
        onclick: () => closeModal(),
      }),
    ]),
  ]);
  note(engine, 'modal:guide');
}

export function unlockEligibleStyles(engine) {
  readEngineState(engine);
  const tier = testerLabTier(engine);
  if (tier < 1) return false;
  if (labState.unlockedTier >= tier && labState.stylesUnlocked) return false;
  const nextTier = Math.max(labState.unlockedTier, tier);
  labState = normalizeTesterLabState({ ...labState, unlockedTier: nextTier, stylesUnlocked: true });
  syncEngineState(engine);
  const msg = TESTER_LAB_TEXT.unlockedToast(nextTier);
  engine.playSound?.('LEVEL_UP', { volume: 0.45 });
  engine.toast?.(msg, 4600);
  engine.pushActivity?.(msg);
  engine.save?.();
  if (workbenchTarget) workbenchTarget.subtitle = `Unlocked through Tier ${nextTier} (${testerLabTierInfo(nextTier)?.label || ''})`;
  note(engine, `styles-unlocked:t${nextTier}`);
  publish(engine);
  if (activeModal?.kind === 'workbench') openWorkbenchModal(engine);
  return true;
}

function makeStyleTile(src, name, attrs = {}) {
  return el('div', { class: 'tlab-style-tile', ...attrs }, [
    src ? el('img', { src, alt: name, loading: 'lazy' }) : null,
    el('span', { text: name }),
  ]);
}

export function openWorkbenchModal(engine) {
  readEngineState(engine);
  const liveTier = testerLabTier(engine);
  const unlockedTier = testerLabUnlockedTier(engine);
  const canUnlockMore = liveTier > unlockedTier;

  const unlockBtn = canUnlockMore
    ? el('button', {
      type: 'button',
      class: 'tlab-btn primary',
      'data-tlab-unlock-styles': '1',
      text: unlockedTier > 0 ? `Unlock Tier ${unlockedTier + 1}-${liveTier} Rewards` : `Unlock Tier 1${liveTier > 1 ? `-${liveTier}` : ''} Rewards`,
      onclick: () => unlockEligibleStyles(engine),
    })
    : el('span', { class: 'tlab-tag', text: unlockedTier > 0 ? `Unlocked through T${unlockedTier}` : 'Preview' });

  const tierStatusTag = (tierNum, minPts) => {
    if (unlockedTier >= tierNum) return el('span', { class: 'tlab-tag', text: 'Unlocked' });
    if (liveTier >= tierNum) return el('span', { class: 'tlab-tag is-blue', text: 'Ready to unlock' });
    return el('span', { class: 'tlab-tag is-locked', text: `Unlocks at ${minPts.toLocaleString('en-US')} pts` });
  };

  const renderHiddenGroups = (tierNum) => TESTER_LAB_HIDDEN_GROUPS
    .filter((g) => g.tier === tierNum)
    .map((grp) => el('div', { class: 'tlab-group' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: grp.title }),
        el('small', { text: grp.subtitle }),
      ]),
      el('div', { class: 'tlab-style-grid' }, grp.items.map(({ classTsid, id }) => {
        const row = FURNITURE_UPGRADES[classTsid]?.upgrades?.[id];
        const name = String(row?.name || `${classTsid} #${id}`).trim();
        return makeStyleTile(row?.art?.path || '', name, { 'data-lab-style': `${classTsid}:${id}` });
      })),
    ]));

  const renderExtraLabPack = (tierNum, title, subtitle) => {
    const items = TESTER_LAB_EXTRA_UPGRADES.filter((e) => e.tier === tierNum);
    return el('div', { class: 'tlab-group' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: title }),
        el('small', { text: subtitle }),
      ]),
      el('div', { class: 'tlab-style-grid' }, items.map((entry) => makeStyleTile(
        entry.art?.path || '',
        entry.name,
        { 'data-lab-extra': entry.upgradeId },
      ))),
    ]);
  };

  // Tier 1 block: 10 hidden furniture + Test Greenhouse Ceiling
  const t1Block = el('section', { class: `tlab-tier-block${liveTier < 1 ? ' is-locked' : ''}`, 'data-tlab-tier-block': '1' }, [
    el('div', { class: 'tlab-tier-head' }, [
      el('h3', { text: 'Tier 1 · Field Tester (26+ pts)' }),
      tierStatusTag(1, 26),
    ]),
    ...renderHiddenGroups(1),
    el('div', { class: 'tlab-group' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: 'Bonus Ceiling Finish' }),
        el('small', { text: 'Restored from the original archives for tester homes.' }),
      ]),
      el('div', { class: 'tlab-style-grid' }, [
        makeStyleTile(TESTER_LAB_CEILING_STYLE.swatch, TESTER_LAB_CEILING_STYLE.name, { 'data-lab-ceiling': TESTER_LAB_CEILING_STYLE.key }),
      ]),
    ]),
  ]);

  // Tier 2 block: 11 hidden furniture
  const t2Block = el('section', { class: `tlab-tier-block${liveTier < 2 ? ' is-locked' : ''}`, 'data-tlab-tier-block': '2' }, [
    el('div', { class: 'tlab-tier-head' }, [
      el('h3', { text: 'Tier 2 · Lab Technician (100+ pts)' }),
      tierStatusTag(2, 100),
    ]),
    ...renderHiddenGroups(2),
  ]);

  // Tier 3 block: 16 extracted CC0 furniture + Andra & Firebog interior frames
  const t3Frames = TESTER_LAB_FRAME_STYLES.filter((f) => f.tier === 3);
  const t3Block = el('section', { class: `tlab-tier-block${liveTier < 3 ? ' is-locked' : ''}`, 'data-tlab-tier-block': '3' }, [
    el('div', { class: 'tlab-tier-head' }, [
      el('h3', { text: 'Tier 3 · Lead Investigator (250+ pts)' }),
      tierStatusTag(3, 250),
    ]),
    renderExtraLabPack(3, '16 Unreleased CC0 Furniture Styles', '11 Giant Wall Crests, 3 Diorama Display Boxes, Thought Bubble Wall Cabinet & Mangosteen Lamp.'),
    el('div', { class: 'tlab-group' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: 'House Interior Cross-Section Frames' }),
        el('small', { text: 'Switchable from the Frames tab inside House Decoration Mode.' }),
      ]),
      el('div', { class: 'tlab-style-grid' }, t3Frames.map((f) => makeStyleTile(f.preview, f.name, { 'data-lab-frame': f.id }))),
    ]),
  ]);

  // Tier 4 block: 9 extracted CC0 furniture + Cross-Place Interior Finishes
  const crossSwatches = [
    ...Object.values(APT_TEXTURES.walls || {}).map((r) => ({ name: r.name, src: aptSwatchUrl('wall', r.key) })),
    ...Object.values(APT_TEXTURES.floors || {}).map((r) => ({ name: r.name, src: aptSwatchUrl('floor', r.key) })),
    ...Object.values(HALL_TEXTURES.walls || {}).map((r) => ({ name: r.name, src: hallSwatchUrl('wall', r.key) })),
    ...Object.values(HALL_TEXTURES.floors || {}).map((r) => ({ name: r.name, src: hallSwatchUrl('floor', r.key) })),
    ...Object.values(LIBRARY_TEXTURES.walls || {}).map((r) => ({ name: r.name, src: hallSwatchUrl('wall', r.key) })),
    ...Object.values(LIBRARY_TEXTURES.ceilings || {}).map((r) => ({ name: r.name, src: hallSwatchUrl('ceiling', r.key) })),
  ];
  const t4Block = el('section', { class: `tlab-tier-block${liveTier < 4 ? ' is-locked' : ''}`, 'data-tlab-tier-block': '4' }, [
    el('div', { class: 'tlab-tier-head' }, [
      el('h3', { text: 'Tier 4 · Chief Debugger (500+ pts)' }),
      tierStatusTag(4, 500),
    ]),
    renderExtraLabPack(4, '9 Rare Unreleased CC0 Furniture Styles', 'Treasure Chests, Antique Trunk, Golden & Spotlight Pedestals, Pig & Tea Tables, Fire Egg, Eggplant Cabinet.'),
    el('div', { class: 'tlab-group' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: 'Cross-Place Interior Finishes & Weird Door' }),
        el('small', { text: 'Use Apartment Suite, Group Hall, and Library wallpapers, floors, and ceilings inside your own House.' }),
      ]),
      el('div', { class: 'tlab-style-grid' }, crossSwatches.map((s) => makeStyleTile(s.src, s.name, { 'data-lab-cross': s.name }))),
    ]),
  ]);

  // Tier 5 block: Quarter House Exteriors + Architect of Ur perks
  const qPreview = labQuarterHouseChoices().filter((c, i) => i < 5 || c.sprite.includes('large_01') || c.sprite.includes('medium_01') || c.sprite.includes('small_01'));
  const t5Block = el('section', { class: `tlab-tier-block is-t5${liveTier < 5 ? ' is-locked' : ''}`, 'data-tlab-tier-block': '5' }, [
    el('div', { class: 'tlab-tier-head' }, [
      el('h3', { text: 'Tier 5 · Architect of Ur (1,000+ pts)' }),
      tierStatusTag(5, 1000),
    ]),
    el('div', { class: 'tlab-group' }, [
      el('div', { class: 'tlab-group-head' }, [
        el('h4', { text: 'Exclusive Quarter / POL House Exteriors' }),
        el('small', { text: 'Select any Meadow or Alakol Quarter house exterior in Customize your house without owning a lot.' }),
      ]),
      el('div', { class: 'tlab-style-grid' }, qPreview.map((c) => {
        const art = lotHouseArt(c.sprite);
        return makeStyleTile(art?.img || '', c.name, { 'data-lab-quarter-house': c.sprite });
      })),
    ]),
    el('p', { class: 'tlab-lead', text: 'Also unlocks the toggleable gold "Architect of Ur" House Plaque, Hall of Testers Honor Roll listing, Lab Radio Lock, and Off The Wall Jump Lab Toy.' }),
  ]);

  const isOnline = engine?.mode === 'multiplayer';
  const showroomHref = isOnline ? '/play/?showroom=house&as=online' : '/play/?showroom=house';
  const showroomRow = el('div', { class: 'tlab-actions' }, [
    el('a', {
      class: 'tlab-btn primary',
      href: showroomHref,
      target: '_blank',
      rel: 'noopener',
      'data-tlab-open-showroom': '1',
      text: 'Try in Housing Showroom',
    }),
  ]);

  openDialog('workbench', engine, {
    title: 'Blueprint Workbench · 5-Tier Progression',
    icon: 'assets/sprites/furniture/upgrades/furniture_tabledeco/139@3x.webp',
  }, [
    buildTierProgressBanner(engine, unlockBtn),
    el('p', { class: 'tlab-lead', 'data-tlab-workbench-hint': '1', text: TESTER_LAB_TEXT.workbenchHint }),
    showroomRow,
    t1Block,
    t2Block,
    t3Block,
    t4Block,
    t5Block,
  ]);
  note(engine, 'modal:workbench');
}

export function toggleWallJumpLab(engine, next) {
  readEngineState(engine);
  if (testerLabTier(engine) < 5) {
    engine.toast?.('Off The Wall Jump unlocks at Tier 5 (Architect of Ur, 1,000+ pts).', 2800);
    return false;
  }
  const want = next == null ? !labState.wallJumpLab : Boolean(next);
  labState = normalizeTesterLabState({ ...labState, wallJumpLab: want });
  syncEngineState(engine);
  engine.playSound?.('UI_TOGGLE', { volume: 0.45 });
  engine.toast?.(want ? 'Off The Wall Jump enabled inside The Testers\' Lab! Jump against either Lab wall.' : 'Off The Wall Jump turned off.', 3200);
  engine.save?.();
  note(engine, `walljump:${want ? 'on' : 'off'}`);
  publish(engine);
  if (activeModal?.kind === 'laptop') openLaptopModal(engine);
  else if (activeModal?.kind === 'clearance') openClearanceModal(engine);
  return true;
}

export function openLaptopModal(engine) {
  readEngineState(engine);
  const tier = testerLabTier(engine);
  const t5 = tier >= 5;
  openDialog('laptop', engine, {
    title: 'Coding Desk (/code & Lab Physics)',
    icon: 'assets/sprites/code-mode/laptop_open.png',
    narrow: true,
  }, [
    el('p', { class: 'tlab-lead', text: 'Testers with over 25 report points have /code unlocked everywhere in Ur. Type /code in chat to sit down with your laptop, watch lines of code rise off the screen, and occasionally spot a tiny hopping bug.' }),
    el('div', { class: 'tlab-card' }, [
      el('div', { class: 'tlab-card-row' }, [
        el('h3', { text: 'Try /code right now' }),
        el('span', { class: 'tlab-tag', text: 'Tier 1 Unlocked' }),
      ]),
      el('p', { text: 'Sit down right here in the Lab with your laptop open. Walk, jump, or run /code again to pack it away.' }),
      el('div', { class: 'tlab-actions' }, [
        el('button', {
          type: 'button',
          class: 'tlab-btn primary',
          'data-tlab-try-code': '1',
          text: 'Try /code here',
          onclick: () => {
            closeModal();
            const res = engine.query?.('codeCommand', engine);
            if (!res?.ok && res?.line) engine.toast?.(res.line, 2600);
          },
        }),
      ]),
    ]),
    el('div', { class: 'tlab-card' }, [
      el('div', { class: 'tlab-card-row' }, [
        el('h3', { text: 'Off The Wall Jump (Lab Only)' }),
        el('span', { class: `tlab-tag ${t5 ? 'is-gold' : 'is-locked'}`, text: t5 ? (labState.wallJumpLab ? 'Active' : 'Tier 5 Ready') : 'Unlocks at Tier 5 (1,000+ pts)' }),
      ]),
      el('p', { text: 'While enabled inside The Testers\' Lab, jumping against the left or right wall kicks you off in the opposite direction with a crisp jump arc.' }),
      el('div', { class: 'tlab-actions' }, [
        el('button', {
          type: 'button',
          class: `tlab-btn${t5 ? (labState.wallJumpLab ? ' is-gold' : ' primary') : ''}`,
          disabled: !t5,
          'data-tlab-walljump-toggle': '1',
          text: !t5 ? 'Locked (1,000+ pts)' : (labState.wallJumpLab ? 'Turn Off Wall Jump' : 'Enable Off The Wall Jump'),
          onclick: () => toggleWallJumpLab(engine),
        }),
      ]),
    ]),
  ]);
  note(engine, 'modal:laptop');
}

export function claimKeepsake(engine, id) {
  if (!TESTER_LAB_KEEPSAKES.includes(id)) return false;
  readEngineState(engine);
  const meta = TESTER_LAB_KEEPSAKE_META[id];
  const tier = testerLabTier(engine);
  if (meta && tier < meta.tier) {
    engine.toast?.(TESTER_LAB_TEXT.keepsakeLocked(meta.tier, meta.minPoints), 2800);
    return false;
  }
  if (labState.keepsakes.includes(id)) {
    engine.toast?.(TESTER_LAB_TEXT.keepsakeAlready, 2600);
    return false;
  }
  if (isMp(engine)) {
    const client = mp?.client || engine.query?.('realtimeClient');
    if (!client?.send || client.send('lab_keepsake', { c: id }) === false) {
      engine.toast?.(TESTER_LAB_TEXT.offline, 2600);
      return false;
    }
    return true;
  }
  grantKeepsakeLocal(engine, id);
  return true;
}

function grantKeepsakeLocal(engine, id) {
  if (!TESTER_LAB_KEEPSAKES.includes(id)) return;
  if (!labState.keepsakes.includes(id)) {
    labState = normalizeTesterLabState({ ...labState, keepsakes: [...labState.keepsakes, id] });
  }
  syncEngineState(engine);
  registerKeepsakeItem(id);
  if (engine.inv) addItem(engine.inv, id, 1);
  const meta = TESTER_LAB_KEEPSAKE_META[id];
  const label = meta?.name || id;
  engine.playSound?.('ITEM_PICKUP', { volume: 0.5 });
  engine.toast?.(TESTER_LAB_TEXT.keepsakeClaimed(label), 3600);
  engine.pushActivity?.(TESTER_LAB_TEXT.keepsakeClaimed(label));
  engine.refreshPack?.();
  engine.save?.();
  refreshKeepsakeProps();
  note(engine, `keepsake:${id}`);
  publish(engine);
  if (activeModal?.kind === 'keepsakes') openKeepsakesModal(engine);
}

export function openKeepsakesModal(engine) {
  readEngineState(engine);
  const tier = testerLabTier(engine);
  const rows = TESTER_LAB_KEEPSAKES.map((id) => {
    const meta = TESTER_LAB_KEEPSAKE_META[id];
    const claimed = labState.keepsakes.includes(id);
    const locked = tier < meta.tier;
    const btnText = claimed ? 'Claimed' : locked ? `Tier ${meta.tier} (${meta.minPoints}+ pts)` : 'Claim';
    return el('div', { class: `tlab-keepsake-row${locked ? ' is-locked' : ''}`, 'data-keepsake': id }, [
      el('img', { src: meta.icon, alt: meta.name }),
      el('div', { class: 'tlab-keepsake-info' }, [
        el('div', { class: 'tlab-card-row' }, [
          el('strong', { text: meta.name }),
          el('span', { class: `tlab-tag ${locked ? 'is-locked' : 'is-gold'}`, text: `Tier ${meta.tier} · ${meta.minPoints}+ pts` }),
        ]),
        el('p', { text: meta.desc }),
      ]),
      el('button', {
        type: 'button',
        class: `tlab-btn${!claimed && !locked ? ' primary' : ''}`,
        disabled: claimed || locked,
        'data-tlab-claim': id,
        text: btnText,
        onclick: () => claimKeepsake(engine, id),
      }),
    ]);
  });
  openDialog('keepsakes', engine, {
    title: 'Tester Keepsakes Shelf (Tiers 1-4)',
    icon: 'assets/sprites/icons/artifact_goggles@3x.webp',
    narrow: true,
  }, [
    el('p', { class: 'tlab-lead', text: 'Claim one untradeable keepsake for each Tester Tier you reach. Tier 3 (Game Server) and Tier 4 (Depression Button) are usable pocket toys anywhere in Ur.' }),
    el('div', { class: 'tlab-card-list' }, rows),
  ]);
  note(engine, 'modal:keepsakes');
}

/* ------------------------------------------------------------------ */
/* Hall of Testers & Clearance Board (Honor Roll + Tier 5 Perks)      */
/* ------------------------------------------------------------------ */

function apiBaseFromBoot() {
  const saveUrl = String(globalThis.GRODDLE_MP_BOOT?.saveUrl || '');
  if (saveUrl && /\/save$/i.test(saveUrl)) return saveUrl.replace(/\/save$/i, '/');
  return '/wp-json/groddle/v1/';
}

async function fetchHonorRoll(engine) {
  if (!isMp(engine)) {
    const name = globalThis.GRODDLE_MP_BOOT?.player?.name || engine?.pc?.name || 'You (Solo QA)';
    const tier = testerLabTier(engine);
    return {
      entries: tier >= 5 ? [{ name, points: 1000, tier: 5 }] : [],
      solo: true,
    };
  }
  const now = Date.now();
  if (honorRollCache && now - honorRollCache.fetchedAt < 60_000) return honorRollCache;
  if (honorRollLoading) return honorRollCache || { entries: [], loading: true };
  honorRollLoading = true;
  try {
    const url = `${apiBaseFromBoot()}tester-lab/honor-roll`;
    const res = await fetchRetry(url, { credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const raw = Array.isArray(data?.architects) ? data.architects : Array.isArray(data?.entries) ? data.entries : [];
    const entries = raw
      .filter((r) => r && typeof r.name === 'string' && r.name)
      .map((r) => ({ name: r.name, points: Math.max(0, Math.floor(Number(r.points) || 0)), tier: Number(r.tier) || 5 }));
    honorRollCache = { fetchedAt: Date.now(), entries };
    return honorRollCache;
  } catch {
    honorRollCache = { fetchedAt: Date.now(), entries: [], offline: true };
    return honorRollCache;
  } finally {
    honorRollLoading = false;
  }
}

/** I557: the player's shared maps and the Lab points they add, or null on a site without the list. */
async function fetchLabMaps() {
  const nonce = globalThis.GRODDLE_MP_BOOT?.nonce;
  const res = await fetchRetry(`${apiBaseFromBoot()}tester-lab/maps`, {
    credentials: 'same-origin', cache: 'no-store', ...(nonce ? { headers: { 'X-WP-Nonce': nonce } } : {}),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function toggleArchitectPlaque(engine, next) {
  readEngineState(engine);
  if (testerLabTier(engine) < 5) {
    engine.toast?.('The Architect of Ur house plaque unlocks at Tier 5 (1,000+ pts).', 2800);
    return false;
  }
  if (plaqueBusy) return false;
  const want = next == null ? !architectPlaqueEnabled(engine) : Boolean(next);
  if (isMp(engine)) {
    plaqueBusy = true;
    try {
      const url = `${apiBaseFromBoot()}tester-lab/plaque`;
      const headers = { 'Content-Type': 'application/json' };
      if (globalThis.GRODDLE_MP_BOOT?.nonce) headers['X-WP-Nonce'] = globalThis.GRODDLE_MP_BOOT.nonce;
      const res = await fetchRetry(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ enabled: want }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json().catch(() => ({}));
      const enabled = data?.architectPlaque === true || data?.enabled === true || (data?.architectPlaque == null && data?.enabled == null && want);
      if (globalThis.GRODDLE_MP_BOOT && typeof globalThis.GRODDLE_MP_BOOT === 'object') {
        globalThis.GRODDLE_MP_BOOT.architectPlaque = enabled;
      }
      labState = normalizeTesterLabState({ ...labState, architectPlaque: enabled });
      syncEngineState(engine);
      engine.playSound?.('UI_TOGGLE', { volume: 0.45 });
      engine.toast?.(enabled ? 'Architect of Ur house plaque enabled on your home exterior!' : 'Architect of Ur house plaque hidden.', 3200);
      note(engine, `plaque:${enabled ? 'on' : 'off'}`);
      publish(engine);
      if (activeModal?.kind === 'clearance') openClearanceModal(engine);
      return true;
    } catch {
      engine.toast?.(TESTER_LAB_TEXT.offline, 2600);
      return false;
    } finally {
      plaqueBusy = false;
    }
  }
  labState = normalizeTesterLabState({ ...labState, architectPlaque: want });
  syncEngineState(engine);
  engine.playSound?.('UI_TOGGLE', { volume: 0.45 });
  engine.toast?.(want ? 'Architect of Ur house plaque enabled!' : 'Architect of Ur house plaque hidden.', 3000);
  engine.save?.();
  note(engine, `plaque:${want ? 'on' : 'off'}`);
  publish(engine);
  if (activeModal?.kind === 'clearance') openClearanceModal(engine);
  return true;
}

export function openClearanceModal(engine) {
  readEngineState(engine);
  const tier = testerLabTier(engine);
  const t5 = tier >= 5;
  const hasStaff = ownStaffPlaque(engine);
  const plaqueOn = architectPlaqueEnabled(engine);

  const honorBox = el('div', { class: 'tlab-card', 'data-tlab-honor-roll': '1' }, [
    el('div', { class: 'tlab-card-row' }, [
      el('h3', { text: 'Hall of Testers · Architects of Ur (1,000+ pts)' }),
      el('span', { class: 'tlab-tag is-gold', text: 'Tier 5 Honor Roll' }),
    ]),
    el('p', { class: 'tlab-lead', text: 'Loading Honor Roll...' }),
  ]);

  const fillHonor = (res) => {
    if (!honorBox.isConnected) return;
    const head = honorBox.firstChild;
    const list = Array.isArray(res?.entries) ? res.entries : [];
    const content = list.length
      ? el('div', { class: 'tlab-honor-list' }, list.map((row) => el('div', { class: 'tlab-honor-entry' }, [
        el('strong', { text: row.name }),
        el('span', { text: `${row.points.toLocaleString('en-US')} pts` }),
      ])))
      : el('p', { text: res?.offline ? 'Honor Roll is currently unreachable offline. Check back when connected!' : 'No Architects of Ur recorded yet. Reach 1,000 report points to be the first on the plaque!' });
    honorBox.replaceChildren(head, content);
  };

  fetchHonorRoll(engine).then(fillHonor);

  const ladderRows = TESTER_TIERS.map((row) => {
    const reached = tier >= row.tier;
    return el('span', {
      class: `tlab-tag ${reached ? (row.tier === 5 ? 'is-gold' : '') : 'is-locked'}`,
      text: `${row.short} ${row.label} (${row.badge})`,
    });
  });

  const perksCard = el('div', { class: 'tlab-card', 'data-tlab-t5-perks': '1' }, [
    el('div', { class: 'tlab-card-row' }, [
      el('h3', { text: 'Tier 5 Architect of Ur Controls' }),
      el('span', { class: `tlab-tag ${t5 ? 'is-gold' : 'is-locked'}`, text: t5 ? 'Unlocked' : 'Unlocks at 1,000+ pts' }),
    ]),
    el('div', { class: 'tlab-toggle-row' }, [
      el('div', {}, [
        el('strong', { text: '"Architect of Ur" House Plaque' }),
        el('small', { text: hasStaff ? 'Your Staff plaque takes priority and will not be overwritten.' : 'Displays a warm gold/brass "Architect of Ur" plaque on your home exterior.' }),
      ]),
      el('button', {
        type: 'button',
        class: `tlab-btn${t5 ? (plaqueOn ? ' is-gold' : ' primary') : ''}`,
        disabled: !t5 || plaqueBusy,
        'data-tlab-plaque-toggle': '1',
        text: !t5 ? 'Locked' : plaqueOn ? 'Plaque On' : 'Enable Plaque',
        onclick: () => toggleArchitectPlaque(engine),
      }),
    ]),
    el('div', { class: 'tlab-toggle-row' }, [
      el('div', {}, [
        el('strong', { text: 'Off The Wall Jump (Lab Only)' }),
        el('small', { text: 'Kick off the left and right walls inside The Testers\' Lab when jumping midair.' }),
      ]),
      el('button', {
        type: 'button',
        class: `tlab-btn${t5 ? (labState.wallJumpLab ? ' is-gold' : ' primary') : ''}`,
        disabled: !t5,
        'data-tlab-walljump-toggle': '1',
        text: !t5 ? 'Locked' : labState.wallJumpLab ? 'Wall Jump On' : 'Enable Wall Jump',
        onclick: () => toggleWallJumpLab(engine),
      }),
    ]),
    el('div', { class: 'tlab-toggle-row' }, [
      el('div', {}, [
        el('strong', { text: 'Lab Radio Lock' }),
        el('small', { text: radio.locked ? `Radio is currently locked${radio.locked_by ? ` by ${radio.locked_by}` : ''}.` : 'Tier 5 Architects & Admins may lock/unlock the shared Lab Radio.' }),
      ]),
      el('button', {
        type: 'button',
        class: `tlab-btn${t5 ? (radio.locked ? ' is-gold' : '') : ''}`,
        disabled: !t5,
        'data-tlab-radio-lock': '1',
        text: !t5 ? 'Locked' : radio.locked ? 'Unlock Radio' : 'Lock Radio',
        onclick: () => {
          lockLabRadio(engine, !radio.locked);
          openClearanceModal(engine);
        },
      }),
    ]),
  ]);

  openDialog('clearance', engine, {
    title: 'Hall of Testers & Clearance Board',
    icon: 'assets/sprites/icons/artifact_roll_of_blueprints@3x.webp',
  }, [
    buildTierProgressBanner(engine),
    el('div', { class: 'tlab-card-row' }, ladderRows),
    isMp(engine) ? mapsYouMadeCard(el, fetchLabMaps) : null,
    honorBox,
    perksCard,
  ]);
  note(engine, 'modal:clearance');
}

/* ------------------------------------------------------------------ */
/* Button Gags & Server Reboot                                        */
/* ------------------------------------------------------------------ */

function activateLowGravity(engine, now = Date.now()) {
  if (!here(engine)) return false;
  lowGravityUntil = now + TESTER_LAB_LOW_GRAVITY_MS;
  flickerUntil = Math.max(flickerUntil, now + 1400);
  renderHud(engine, now);
  publish(engine, now);
  return true;
}

function clearLowGravity() {
  lowGravityUntil = 0;
}

function pressRedButton(engine, now = Date.now()) {
  if (isMp(engine)) {
    const client = mp?.client || engine.query?.('realtimeClient');
    if (!client?.send || client.send('lab_button', {}) === false) {
      engine.toast?.(TESTER_LAB_TEXT.offline, 2600);
    }
    return;
  }
  buttonCount += 1;
  triggerButtonGag(engine, buttonCount, '', now);
}

function triggerButtonGag(engine, count, who = '', now = Date.now()) {
  const n = Math.max(1, Number(count) || buttonCount || 1);
  buttonCount = n;
  flickerUntil = now + 1400;
  const lowGrav = activateLowGravity(engine, now);
  const gag = TESTER_LAB_BUTTON_GAGS[(n - 1) % TESTER_LAB_BUTTON_GAGS.length];
  const prefix = who ? `${who} pressed DO NOT PRESS (#${n}): ` : `DO NOT PRESS (#${n}): `;
  const line = lowGrav ? `${prefix}${gag} ${TESTER_LAB_TEXT.lowGravityStarted}` : `${prefix}${gag}`;
  engine.playSound?.('ITEM_DROP', { volume: 0.55 });
  const at = screen(TESTER_LAB_STATIONS.button.x, TESTER_LAB_STATIONS.button.y);
  engine.floatText?.(at.x, at.y - 36, lowGrav ? 'Low gravity! 15s' : `#${n}!`, lowGrav ? 0x9beeff : 0xff7b7b);
  engine.toast?.(line, 4400);
  engine.pushActivity?.(line);
  note(engine, `button:${n}`);
  publish(engine, now);
}

function rebootServer(engine) {
  if (isMp(engine)) {
    const client = mp?.client || engine.query?.('realtimeClient');
    if (!client?.send || client.send('lab_server_reboot', {}) === false) {
      engine.toast?.(TESTER_LAB_TEXT.offline, 2600);
    }
    return;
  }
  triggerServerReboot(engine, '');
}

function triggerServerReboot(engine, who = '') {
  serverFlickerUntil = Date.now() + 1800;
  const line = who ? `${who} rebooted gs4. ${TESTER_LAB_REBOOT_LINE}` : TESTER_LAB_REBOOT_LINE;
  engine.playSound?.('UI_TOGGLE', { volume: 0.55 });
  const at = screen(TESTER_LAB_STATIONS.serverRack.x, TESTER_LAB_STATIONS.serverRack.y);
  engine.floatText?.(at.x, at.y - 120, 'gs4:443 rebooting...', 0x80e8ff);
  engine.toast?.(line, 4600);
  engine.pushActivity?.(line);
  note(engine, 'reboot:gs4');
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* Shared Lab Radio (via vine-radio-feature.js party mode)            */
/* ------------------------------------------------------------------ */

function radioLabelOf(pick) {
  return radioPlaylist(pick, { config: getAmbientMusicConfig() })?.label || 'music';
}

export function isLabRadioKeeper(engine) {
  if (globalThis.GRODDLE_MP_BOOT?.admin === true) return true;
  return testerLabTier(engine) >= 5;
}

function setLabRadio(engine, next) {
  if (!here(engine)) return false;
  const keeper = isLabRadioKeeper(engine);
  const ok = mayTune(radio, { keeper, lastAt: radioTunedAt });
  if (!ok.ok) {
    engine.toast?.(ok.text, 2600);
    return false;
  }
  const pick = next?.pick ? partyPick(next.pick) : '';
  if (next?.on && !pick && !radio.pick) return false;
  radioTunedAt = Date.now();
  if (isMp(engine)) {
    const client = mp?.client || engine.query?.('realtimeClient');
    if (!client?.send || client.send('lab_radio', next?.on ? { on: true, ...(pick ? { pick } : {}) } : { on: false }) === false) {
      engine.toast?.(TESTER_LAB_TEXT.offline, 2600);
      return false;
    }
    return true;
  }
  const at = Date.now();
  applyRadio(engine, { ...radio, on: Boolean(next?.on), pick: pick || radio.pick, by: 'You', at, now: at });
  return true;
}

function lockLabRadio(engine, locked) {
  if (!here(engine) || !isLabRadioKeeper(engine)) return false;
  if (isMp(engine)) {
    const client = mp?.client || engine.query?.('realtimeClient');
    return Boolean(client?.send && client.send('lab_radio_lock', { locked: Boolean(locked) }) !== false);
  }
  const at = Date.now();
  applyRadio(engine, { ...radio, locked: Boolean(locked), locked_by: locked ? 'You' : '', at: radio.at, now: at });
  return true;
}

function applyRadio(engine, seed, { quiet = false } = {}) {
  const before = radio;
  radio = normalizeRadio(seed);
  radioRecvAt = Date.now();
  if (!quiet && here(engine)) {
    const who = radio.by || 'Someone';
    if (radio.on && (radio.pick !== before.pick || !before.on || radio.at !== before.at)) {
      engine.pushActivity?.(`${who} tuned the Lab Radio to ${radioLabelOf(radio.pick)}.`);
    } else if (!radio.on && before.on) {
      engine.pushActivity?.(`${who} stopped the Lab Radio.`);
    }
  }
  engine.query?.('vineRadioSync', engine);
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* Pixi Rendering: Darkness, Animated Decos & Grounded Stations       */
/* ------------------------------------------------------------------ */

function addProp(engine, url, wx, wy, w, h, zIndex = 10, extra = {}) {
  const { PIXI } = engine;
  const spr = new PIXI.Sprite(textureFromUrl(url));
  standOnFeet(spr);
  const at = screen(wx, wy);
  spr.x = at.x;
  spr.y = at.y;
  spr.width = w;
  spr.height = h;
  spr.zIndex = zIndex;
  spr.eventMode = 'none';
  if (extra.alpha != null) spr.alpha = extra.alpha;
  if (extra.label) spr.label = extra.label;
  engine.entityLayer.addChild(spr);
  views.push(spr);
  return spr;
}

/** Draw a single cropped frame (idx) from a horizontal machine-apart spritesheet. */
function addCroppedProp(engine, url, { fw, fh, idx = 2 }, wx, wy, targetH, zIndex = 10, extra = {}) {
  const { PIXI } = engine;
  const baseTex = textureFromUrl(url);
  const targetW = Math.round(targetH * (fw / fh));
  const spr = new PIXI.Sprite(PIXI.Texture.EMPTY);
  anchorBottomCentre(spr, 'deco');
  const at = screen(wx, wy);
  spr.x = at.x;
  spr.y = at.y;
  spr.zIndex = zIndex;
  spr.eventMode = 'none';
  if (extra.label) spr.label = extra.label;
  const applyCrop = () => {
    if (spr.destroyed || spr._cropped) return;
    const src = baseTex.source;
    const sw = src?.pixelWidth || src?.width || baseTex.width || 0;
    if (sw < fw * (idx + 1)) return;
    spr._cropped = true;
    const frameTex = new PIXI.Texture({ source: src, frame: new PIXI.Rectangle(fw * idx, 0, fw, fh) });
    spr.texture = frameTex;
    spr._ownFrame = frameTex;
    spr.width = targetW;
    spr.height = targetH;
  };
  applyCrop();
  if (!spr._cropped) {
    baseTex.source?.on?.('update', applyCrop);
    spr.onRender = applyCrop;
  }
  engine.entityLayer.addChild(spr);
  views.push(spr);
  return spr;
}

function addStationHitbox(engine, { classId, label, subtitle, wx, wy, w, h, zIndex = 28, chooserIcon }) {
  const { PIXI } = engine;
  const at = screen(wx, wy);
  const box = new PIXI.Container();
  box.x = at.x;
  box.y = at.y;
  box.zIndex = zIndex;
  box._worldHitW = w;
  box._worldHitH = h;
  box.hitArea = new PIXI.Rectangle(-w / 2, -h, w, h);
  box.eventMode = 'static';
  box.cursor = 'pointer';

  // Subtle hover highlight ring grounded at the station
  const hover = new PIXI.Graphics()
    .roundRect(-w / 2 + 4, -h + 4, w - 8, h - 6, 10)
    .stroke({ color: 0x8cc8ff, width: 2, alpha: 0.45 })
    .fill({ color: 0x6cb5ff, alpha: 0.06 });
  hover.visible = false;
  hover.eventMode = 'none';
  box.addChild(hover);
  box.on('pointerover', () => { hover.visible = true; });
  box.on('pointerout', () => { hover.visible = false; });

  engine.entityLayer.addChild(box);
  views.push(box);
  const target = engine.register({
    classId,
    featureId: TESTER_LAB_FEATURE_ID,
    label,
    subtitle,
    sprite: box,
    ...(chooserIcon ? { chooserIcon } : {}),
  });
  targets.push(target);
  return { box, target };
}

function drawDarkness(engine) {
  const { PIXI } = engine;
  if (typeof document === 'undefined' || !engine.fxLayer) return;
  const B = TESTER_LAB_BOUNDS;
  const w = Math.ceil((B.r - B.l) / DARK_SCALE);
  const h = Math.ceil((B.b - B.t) / DARK_SCALE);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-out';
  for (const L of TESTER_LAB_LIGHTS) {
    const c = screen(L.x, L.y);
    ctx.save();
    ctx.translate(c.x / DARK_SCALE, c.y / DARK_SCALE);
    ctx.scale(1, L.ry / L.rx);
    const r = L.rx / DARK_SCALE;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    const peak = 1 - (L.a || 0);
    g.addColorStop(0, `rgba(0,0,0,${peak})`);
    g.addColorStop(0.45, `rgba(0,0,0,${peak * 0.86})`);
    g.addColorStop(0.8, `rgba(0,0,0,${peak * 0.32})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  // Subtle tungsten / cool-lab glow under the bulbs
  ctx.globalCompositeOperation = 'source-over';
  for (const L of TESTER_LAB_LIGHTS.slice(0, 5)) {
    const c = screen(L.x, L.y);
    ctx.save();
    ctx.translate(c.x / DARK_SCALE, c.y / DARK_SCALE);
    ctx.scale(1, L.ry / L.rx);
    const r = L.rx / DARK_SCALE;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, 'rgba(150, 208, 255, 0.08)');
    g.addColorStop(1, 'rgba(150, 208, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  const spr = new PIXI.Sprite(PIXI.Texture.from(canvas));
  spr.scale.set(DARK_SCALE);
  spr.eventMode = 'none';
  spr.label = 'tester-lab-darkness';
  spr._ownTexture = true;
  engine.fxLayer.addChildAt(spr, 0);
  views.push(spr);
  darknessSpr = spr;

  const edge = new PIXI.Graphics()
    .rect(-4000, -4000, 8000 + (B.r - B.l), 4000).fill({ color: 0x04070d, alpha: 0.96 })
    .rect(-4000, B.b - B.t, 8000 + (B.r - B.l), 4000).fill({ color: 0x04070d, alpha: 0.96 })
    .rect(-4000, 0, 4000, B.b - B.t).fill({ color: 0x04070d, alpha: 0.96 })
    .rect(B.r - B.l, 0, 4000, B.b - B.t).fill({ color: 0x04070d, alpha: 0.96 });
  edge.eventMode = 'none';
  edge.label = 'tester-lab-darkness-edge';
  engine.fxLayer.addChildAt(edge, 1);
  views.push(edge);
}

function spawnLabProps(engine) {
  const { PIXI } = engine;
  const y = TESTER_LAB_FLOOR_Y;
  const unlockedTier = testerLabUnlockedTier(engine);
  const liveTier = testerLabTier(engine);

  // 1. Exit Door hitbox (x = -530)
  addStationHitbox(engine, {
    classId: DOOR_CLASS,
    label: TESTER_LAB_TEXT.door,
    subtitle: directReturn?.label ? `Back to ${directReturn.label}` : TESTER_LAB_TEXT.doorSub,
    wx: TESTER_LAB_DOOR.x,
    wy: TESTER_LAB_DOOR.y,
    w: TESTER_LAB_DOOR.w,
    h: TESTER_LAB_DOOR.h,
    zIndex: 25,
  });

  // 2. Prototype Teleporter & Tier 4 Weird Door (x = -350)
  {
    const at = screen(-350, y + 12);
    const beam = sceneAnim(PIXI, 'Teleporter_Beam', at.x, at.y, { scale: 0.34, ax: 0.5, ay: 1 });
    beam.zIndex = 6;
    beam.alpha = 0.85;
    beam.eventMode = 'none';
    beam.label = 'tester-lab-teleporter-beam';
    engine.entityLayer.addChild(beam);
    views.push(beam);

    addStationHitbox(engine, {
      classId: TELEPORTER_CLASS,
      label: TESTER_LAB_TEXT.teleporter,
      subtitle: liveTier >= 4 ? 'Prototypes + Weird Door unlocked' : TESTER_LAB_TEXT.teleporterSub,
      wx: -350,
      wy: y,
      w: 145,
      h: 255,
      zIndex: 26,
      chooserIcon: 'assets/decos/groddle/Teleporter_Base.webp',
    });
  }

  // 3. Blueprint Workbench & 5-Tier Extra Styles (x = -125)
  {
    addProp(engine, 'assets/sprites/furniture/upgrades/furniture_counter/258@3x.webp', -125, y + 8, 219, 55, 8, { label: 'tlab-counter' });
    const topY = y - 31;
    addProp(engine, 'assets/sprites/furniture/upgrades/furniture_tabledeco/139@3x.webp', -172, topY, 48, 56, 10, { label: 'tlab-egg-pc' });
    addProp(engine, 'assets/sprites/furniture/upgrades/furniture_tabledeco/373@3x.webp', -88, topY, 30, 21, 10, { label: 'tlab-blocko-blue' });
    addProp(engine, 'assets/sprites/furniture/upgrades/furniture_tabledeco/374@3x.webp', -58, topY, 30, 21, 11, { label: 'tlab-blocko-red' });
    addProp(engine, 'assets/sprites/furniture/upgrades/furniture_tabledeco/375@3x.webp', -73, topY - 15, 30, 21, 12, { label: 'tlab-blocko-yellow' });

    const { target } = addStationHitbox(engine, {
      classId: WORKBENCH_CLASS,
      label: TESTER_LAB_TEXT.workbench,
      subtitle: unlockedTier > 0 ? `Unlocked through Tier ${unlockedTier} (${testerLabTierInfo(unlockedTier)?.label || ''})` : TESTER_LAB_TEXT.workbenchSub,
      wx: -125,
      wy: y + 4,
      w: 224,
      h: 120,
      zIndex: 26,
      chooserIcon: 'assets/sprites/furniture/upgrades/furniture_tabledeco/139@3x.webp',
    });
    workbenchTarget = target;
  }

  // 4. Coding & Dev Desk (x = +85)
  {
    const tvAt = screen(85, y - 208);
    const tv = sceneAnim(PIXI, 'bureaucratic_hall_tv_1_animated', tvAt.x, tvAt.y, { scale: 0.35, ax: 0.5, ay: 1 });
    tv.zIndex = 6;
    tv.eventMode = 'none';
    tv.label = 'tlab-wall-tv';
    engine.entityLayer.addChild(tv);
    views.push(tv);

    const deskTop = y - 68;
    addProp(engine, 'assets/sprites/code-mode/laptop_open.png', 62, deskTop + 2, 46, 40, 11, { label: 'tlab-laptop' });
    const monAt = screen(106, deskTop + 8);
    const mon = sceneAnim(PIXI, 'bureaucrat_farmgame', monAt.x, monAt.y, { scale: 0.28, ax: 0.5, ay: 1 });
    mon.zIndex = 10;
    mon.eventMode = 'none';
    mon.label = 'tlab-farmgame';
    engine.entityLayer.addChild(mon);
    views.push(mon);

    addProp(engine, 'assets/sprites/furniture/upgrades/bag_furniture_sdb/234@3x.webp', 202, y + 6, 58, 63, 9, { label: 'tlab-crt-sdb' });

    addStationHitbox(engine, {
      classId: LAPTOP_CLASS,
      label: TESTER_LAB_TEXT.laptop,
      subtitle: TESTER_LAB_TEXT.laptopSub,
      wx: 84,
      wy: deskTop + 4,
      w: 92,
      h: 82,
      zIndex: 27,
      chooserIcon: 'assets/sprites/code-mode/laptop_open.png',
    });

    const btnPos = TESTER_LAB_STATIONS.button;
    const bAt = screen(btnPos.x, btnPos.y);
    buttonGlow = new PIXI.Graphics()
      .ellipse(0, -10, 26, 16)
      .fill({ color: 0xff3b3b, alpha: 0.24 });
    buttonGlow.x = bAt.x;
    buttonGlow.y = bAt.y;
    buttonGlow.zIndex = 12;
    buttonGlow.eventMode = 'none';
    engine.entityLayer.addChild(buttonGlow);
    views.push(buttonGlow);

    addProp(engine, 'assets/sprites/icons/depression_button@3x.webp', btnPos.x, btnPos.y + 2, 44, 21, 13, { label: 'tlab-red-button' });

    addStationHitbox(engine, {
      classId: BUTTON_CLASS,
      label: TESTER_LAB_TEXT.button,
      subtitle: TESTER_LAB_TEXT.buttonSub,
      wx: btnPos.x,
      wy: btnPos.y + 4,
      w: 52,
      h: 40,
      zIndex: 29,
      chooserIcon: 'assets/sprites/icons/depression_button@3x.webp',
    });
  }

  // 5. gs4 Game Server Rack (x = +315)
  {
    addProp(engine, 'assets/sprites/furniture/upgrades/furniture_walldeco/191@3x.webp', 274, y - 122, 96, 55, 7, { label: 'tlab-lcd-cyano' });
    addProp(engine, 'assets/sprites/furniture/upgrades/furniture_walldeco/192@3x.webp', 368, y - 124, 76, 48, 7, { label: 'tlab-lcd-radar' });

    const sAt = screen(312, y - 48);
    serverGlow = new PIXI.Graphics()
      .ellipse(0, 0, 56, 62)
      .fill({ color: 0x52e0ff, alpha: 0.14 });
    serverGlow.x = sAt.x;
    serverGlow.y = sAt.y;
    serverGlow.zIndex = 7;
    serverGlow.eventMode = 'none';
    engine.entityLayer.addChild(serverGlow);
    views.push(serverGlow);

    addProp(engine, 'assets/sprites/furniture/upgrades/bag_furniture_sdb/548@3x.webp', 312, y + 8, 64, 85, 9, { label: 'tlab-scifi-sdb' });
    addProp(engine, 'assets/sprites/icons/gameserver@3x.webp', 312, y - 52, 64, 24, 11, { label: 'tlab-gameserver' });

    addCroppedProp(engine, 'assets/sprites/machines/blockmaker-apart.webp', { fw: 136, fh: 135, idx: 2 }, 252, y + 2, 66, 8, { label: 'tlab-blockmaker-apart' });
    addCroppedProp(engine, 'assets/sprites/machines/fuelmaker-apart.webp', { fw: 118, fh: 155, idx: 2 }, 368, y + 2, 74, 8, { label: 'tlab-fuelmaker-apart' });
    addCroppedProp(engine, 'assets/sprites/machines/metalmaker-apart.webp', { fw: 128, fh: 157, idx: 2 }, 468, y + 2, 68, 8, { label: 'tlab-metalmaker-apart' });

    addProp(engine, 'assets/sprites/encyclopedia/npc_maintenance_bot.webp', 416, y + 2, 56, 66, 11, { label: 'tlab-maint-bot' });

    addStationHitbox(engine, {
      classId: SERVER_CLASS,
      label: TESTER_LAB_TEXT.serverRack,
      subtitle: TESTER_LAB_TEXT.serverRackSub,
      wx: 325,
      wy: y + 8,
      w: 170,
      h: 118,
      zIndex: 26,
      chooserIcon: 'assets/sprites/icons/gameserver@3x.webp',
    });
  }

  // 6. Tester Keepsakes Shelf (x = +500) — all 4 per-tier keepsakes
  {
    const shelfBottomY = y - 78;
    const shelfSurfaceY = shelfBottomY - 21;
    addProp(engine, 'assets/sprites/furniture/upgrades/furniture_shelf/148@3x.webp', 500, shelfBottomY, 172, 47, 8, { label: 'tlab-keepsake-shelf' });
    addProp(engine, 'assets/sprites/furniture/upgrades/furniture_tabledeco/346@3x.webp', 428, shelfSurfaceY, 26, 32, 10, { label: 'tlab-pickled-eggs' });
    keepsakeSprites = {
      artifact_roll_of_blueprints: addProp(engine, 'assets/decos/groddle/rolled_up_paper.webp', 462, shelfSurfaceY + 2, 38, 16, 11, { label: 'tlab-ks-blueprints' }),
      artifact_goggles: addProp(engine, 'assets/sprites/icons/tinkertool@3x.webp', 498, shelfSurfaceY + 1, 30, 26, 11, { label: 'tlab-ks-goggles' }),
      gameserver: addProp(engine, 'assets/sprites/icons/gameserver@3x.webp', 532, shelfSurfaceY + 2, 34, 18, 11, { label: 'tlab-ks-gameserver' }),
      depression_button: addProp(engine, 'assets/sprites/icons/depression_button@3x.webp', 564, shelfSurfaceY + 2, 26, 14, 11, { label: 'tlab-ks-button' }),
    };

    const { target } = addStationHitbox(engine, {
      classId: KEEPSAKES_CLASS,
      label: TESTER_LAB_TEXT.keepsakesShelf,
      subtitle: TESTER_LAB_TEXT.keepsakesSub,
      wx: 500,
      wy: shelfBottomY + 6,
      w: 178,
      h: 96,
      zIndex: 26,
      chooserIcon: 'assets/sprites/icons/artifact_goggles@3x.webp',
    });
    keepsakesTarget = target;
    refreshKeepsakeProps();
  }

  // 7. Hall of Testers & Clearance Board on the painting frame above the Keepsakes Shelf (x = +505, y = floorY - 185)
  {
    const tierInfo = testerLabTierInfo(liveTier);
    const cAt = screen(TESTER_LAB_STATIONS.clearance.x, TESTER_LAB_STATIONS.clearance.y - 58);
    clearanceGlow = new PIXI.Container();
    clearanceGlow.x = cAt.x;
    clearanceGlow.y = cAt.y;
    clearanceGlow.zIndex = 8;
    clearanceGlow.eventMode = 'none';
    const plateBg = new PIXI.Graphics()
      .roundRect(-58, -36, 116, 70, 5)
      .fill({ color: 0x182235, alpha: 0.72 })
      .stroke({ color: 0xffd97a, width: 1.5, alpha: 0.55 });
    clearanceGlow.addChild(plateBg);
    if (PIXI.Text) {
      const heading = new PIXI.Text({
        text: 'HALL OF TESTERS',
        style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 10, fontWeight: '800', fill: 0xffd97a, letterSpacing: 0.6 },
      });
      heading.anchor?.set?.(0.5, 0.5);
      heading.y = -15;
      heading.resolution = 2;
      const tierLine = new PIXI.Text({
        text: tierInfo ? `${tierInfo.short} · ${tierInfo.label}` : 'CLEARANCE BOARD',
        style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 9.5, fontWeight: '700', fill: 0xe6f1ff },
      });
      tierLine.anchor?.set?.(0.5, 0.5);
      tierLine.y = 4;
      tierLine.resolution = 2;
      const subLine = new PIXI.Text({
        text: 'Click to inspect',
        style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 8, fontWeight: '600', fill: 0x95b8e3 },
      });
      subLine.anchor?.set?.(0.5, 0.5);
      subLine.y = 19;
      subLine.resolution = 2;
      clearanceGlow.addChild(heading, tierLine, subLine);
    }
    engine.entityLayer.addChild(clearanceGlow);
    views.push(clearanceGlow);

    const { target } = addStationHitbox(engine, {
      classId: CLEARANCE_CLASS,
      label: TESTER_LAB_TEXT.clearanceBoard,
      subtitle: tierInfo ? `${tierInfo.short} ${tierInfo.label} · Honor Roll & Perks` : TESTER_LAB_TEXT.clearanceSub,
      wx: TESTER_LAB_STATIONS.clearance.x,
      wy: TESTER_LAB_STATIONS.clearance.y,
      w: 146,
      h: 110,
      zIndex: 27,
      chooserIcon: 'assets/sprites/icons/artifact_roll_of_blueprints@3x.webp',
    });
    clearanceTarget = target;
  }

  // 8. The lab coats on their pegs, left of the door (js/lab-coats.js). The one you have on is not on its peg.
  {
    const at = TESTER_LAB_STATIONS.coats;
    const R = LAB_COAT_RAIL;
    addProp(engine, R.art, at.x, at.y - R.coatH + 6, R.w, R.h, 7, { label: 'tlab-coat-rail' });
    coatSprites = LAB_COATS.map((c, i) => [c.id, addProp(engine, c.hung, at.x - R.w / 2 + c.x, at.y, R.coatW, R.coatH, 8 + i, { label: `tlab-coat-${c.key}` })]);
    refreshCoats();
    addStationHitbox(engine, {
      classId: COATS_CLASS,
      label: TESTER_LAB_TEXT.coats,
      subtitle: TESTER_LAB_TEXT.coatsSub,
      wx: at.x,
      wy: at.y + 6,
      w: R.w + 8,
      h: R.coatH + 20,
      zIndex: 26,
      chooserIcon: LAB_COATS[0].hung,
    });
  }

  // Crimson demon glow in the far right corner (pops when pressing DO NOT PRESS)
  {
    const dAt = screen(610, y - 58);
    demonGlow = new PIXI.Graphics()
      .ellipse(0, 0, 74, 68)
      .fill({ color: 0xff2b3d, alpha: 0.48 });
    demonGlow.x = dAt.x;
    demonGlow.y = dAt.y;
    demonGlow.zIndex = 20;
    demonGlow.alpha = 0;
    demonGlow.eventMode = 'none';
    engine.entityLayer.addChild(demonGlow);
    views.push(demonGlow);
  }
}

function refreshCoats() {
  const { worn } = madeChoice();
  for (const [id, spr] of coatSprites) if (!spr.destroyed && spr.visible === (id === worn)) spr.visible = id !== worn;
}

function refreshKeepsakeProps() {
  for (const id of TESTER_LAB_KEEPSAKES) {
    const spr = keepsakeSprites[id];
    if (spr && !spr.destroyed) {
      spr.alpha = labState.keepsakes.includes(id) ? 0.35 : 1;
    }
  }
  if (keepsakesTarget) {
    const allClaimed = TESTER_LAB_KEEPSAKES.every((id) => labState.keepsakes.includes(id));
    keepsakesTarget.subtitle = allClaimed ? 'All 4 keepsakes claimed' : TESTER_LAB_TEXT.keepsakesSub;
  }
}

function tickEffects(dtMs, now) {
  animClock += dtMs / 1000;
  refreshCoats();
  if (buttonGlow && !buttonGlow.destroyed) {
    buttonGlow.alpha = 0.65 + Math.sin(animClock * 3.1) * 0.35;
  }
  if (clearanceGlow && !clearanceGlow.destroyed) {
    clearanceGlow.alpha = 0.72 + Math.sin(animClock * 1.4) * 0.22;
  }
  if (darknessSpr && !darknessSpr.destroyed) {
    if (now < flickerUntil) {
      const wave = Math.sin(now / 38) * Math.cos(now / 61);
      darknessSpr.alpha = wave > 0.15 ? 0.72 : 1.0;
    } else if (darknessSpr.alpha !== 1) {
      darknessSpr.alpha = 1;
    }
  }
  if (demonGlow && !demonGlow.destroyed) {
    if (now < flickerUntil) {
      const rem = Math.max(0, (flickerUntil - now) / 1400);
      demonGlow.alpha = 0.35 + rem * 0.65;
    } else if (demonGlow.alpha > 0) {
      demonGlow.alpha = Math.max(0, demonGlow.alpha - dtMs / 400);
    }
  }
  if (serverGlow && !serverGlow.destroyed) {
    if (now < serverFlickerUntil) {
      serverGlow.alpha = 0.45 + Math.abs(Math.sin(now / 55)) * 0.55;
    } else {
      serverGlow.alpha = 0.25 + Math.sin(animClock * 1.8) * 0.1;
    }
  }
}

function clearViews(engine) {
  for (const t of targets) if (t) engine?.unregister?.(t);
  targets = [];
  workbenchTarget = null;
  keepsakesTarget = null;
  clearanceTarget = null;
  keepsakeSprites = {};
  coatSprites = [];
  darknessSpr = null;
  demonGlow = null;
  serverGlow = null;
  buttonGlow = null;
  clearanceGlow = null;
  for (const v of views) {
    if (v.destroyed) continue;
    v.parent?.removeChild(v);
    if (v._ownFrame) v._ownFrame.destroy(false);
    v.destroy(v._ownTexture ? { texture: true, textureSource: true } : undefined);
  }
  views = [];
}

/* ------------------------------------------------------------------ */
/* Coming & Going (+ Tier 4 Weird Door)                               */
/* ------------------------------------------------------------------ */

function captureDirectReturn(engine, homeCtx) {
  const curTsid = String(engine?.streetTsid || '');
  const curLabel = String(engine?.street?.label || '').slice(0, 80);
  const clubJob = hallClubJob(curTsid);
  if (clubJob) {
    return { kind: 'hall_room', job: clubJob, label: curLabel || 'Group Hall' };
  }
  const libJob = libraryJob(curTsid);
  if (libJob) {
    return { kind: 'hall_library', job: libJob, label: curLabel || 'Group Hall Library' };
  }
  const hallStJob = hallStreetJob(curTsid);
  const machJob = machineRoomJob(curTsid);
  if (hallStJob || machJob) {
    return {
      kind: 'street',
      tsid: curTsid,
      label: curLabel || (machJob ? 'Community Machine Room' : 'Group Hall'),
      x: Math.round(engine.player?.x || 0),
      y: Math.round(engine.player?.y || 0),
    };
  }
  if (homeCtx?.inHome && homeCtx.owned !== false) {
    const place = String(homeCtx.place || '').toLowerCase();
    const rawRoom = String(homeCtx.room || 'street').toLowerCase();
    const room = place === 'apartment' || rawRoom === 'apartment' || curTsid === 'RH_HOME_APT'
      ? 'apartment'
      : place === 'treehouse' || rawRoom === 'treehouse' || curTsid === 'RH_HOME_TREE'
        ? 'treehouse'
        : place === 'house' || rawRoom === 'interior' || rawRoom === 'house' || curTsid === 'RH_HOME_INT'
          ? 'interior'
          : rawRoom || 'street';
    const fallbackLabel = room === 'apartment'
      ? 'Your Apartment'
      : room === 'treehouse'
        ? 'Your Treehouse'
        : room === 'interior'
          ? 'Your House'
          : 'Your Home Street';
    return { kind: 'home', room, label: curLabel || fallbackLabel };
  }
  return null;
}

function keepWayBack(engine) {
  if (here(engine) || isWeirdRoomTsid(engine?.streetTsid) || inLabHome(engine)) return;
  const homeCtx = engine.homeContext?.();
  directReturn = captureDirectReturn(engine, homeCtx);
  const upstream = engine.query?.('placeReturnTo', engine)
    || (homeCtx?.inHome ? (homeCtx.returnLocation?.tsid ? homeCtx.returnLocation : homeCtx.wayOut) : null)
    || (engine.inScene?.() && engine.sceneReturnTo?.tsid ? engine.sceneReturnTo : null);
  if (upstream?.tsid && !isTesterLabTsid(upstream.tsid) && !isWeirdRoomTsid(upstream.tsid) && !isLabHome(upstream.tsid)) {
    returnTo = {
      tsid: upstream.tsid,
      label: String(upstream.label || '').slice(0, 80),
      ...(upstream.hubId != null && upstream.hubId !== '' ? { hubId: String(upstream.hubId) } : {}),
      ...(upstream.hubName ? { hubName: String(upstream.hubName).slice(0, 80) } : {}),
      x: Number.isFinite(Number(upstream.x)) ? Math.round(Number(upstream.x)) : 0,
      y: Number.isFinite(Number(upstream.y)) ? Math.round(Number(upstream.y)) : 0,
    };
    return;
  }
  if (!engine.street || engine.inScene?.()) return;
  returnTo = {
    tsid: engine.streetTsid,
    label: engine.street?.label || '',
    ...(engine.street?.hubId != null && engine.street.hubId !== '' ? { hubId: String(engine.street.hubId) } : {}),
    ...(engine.street?.hubName ? { hubName: String(engine.street.hubName).slice(0, 80) } : {}),
    x: Math.round(engine.player?.x || 0),
    y: Math.round(engine.player?.y || 0),
  };
}

export async function enterTesterLab(engine) {
  if (!engine) return false;
  if (!testerLabAllowed(engine)) {
    engine.toast?.(TESTER_LAB_TEXT.accessDenied, 3600);
    note(engine, 'denied');
    return false;
  }
  if (here(engine)) {
    weirdRoomFromLab = false;
    return true;
  }
  if (!here(engine) && !inSideRoom(engine)) {
    const gate = engine.travelGate?.(TESTER_LAB_TSID, { via: 'teleport' });
    if (gate && gate.ok === false) {
      engine.toast?.(gate.msg || 'You cannot travel right now.', 3200);
      note(engine, 'blocked');
      return false;
    }
  }
  keepWayBack(engine);
  weirdRoomFromLab = false;
  engine.instanceHold = HOLD;
  engine.save?.();
  note(engine, 'entering');
  const spread = isMp(engine) ? Math.round(Math.random() * 140) : 0;
  const entered = await engine.enter(TESTER_LAB_TSID, {
    spawnX: TESTER_LAB_ARRIVE_SCREEN.x + spread,
    spawnY: TESTER_LAB_ARRIVE_SCREEN.y,
    bypassFeatureGates: true,
    teleport: true,
  });
  if (entered === false) {
    engine.instanceHold = null;
    note(engine, 'enter-failed');
    return false;
  }
  return true;
}

export async function enterWeirdRoom(engine, tsid) {
  if (!engine || !isWeirdRoomTsid(tsid)) return false;
  if (testerLabTier(engine) < 4) {
    engine.toast?.(TESTER_LAB_TEXT.weirdDoorLocked, 3200);
    note(engine, 'weird:denied');
    return false;
  }
  closeModal();
  clearLowGravity();
  weirdRoomFromLab = true;
  engine.instanceHold = null;
  note(engine, `weird:${tsid}`);
  const entered = await engine.enter(tsid, { bypassFeatureGates: true, teleport: true });
  if (entered === false) {
    weirdRoomFromLab = false;
    note(engine, 'weird:failed');
    return false;
  }
  renderHud(engine);
  publish(engine);
  return true;
}

/** A free ride out of the Lab to a street everybody may walk (js/tester-lab.js, a card's `to`): the Lab is left as by its door. */
export async function rideFromLab(engine, { tsid, x, y }) {
  if (!engine || leaving || !here(engine)) return false;
  const gate = engine.travelGate?.(tsid, { via: 'teleport' });
  if (gate && gate.ok === false) {
    engine.toast?.(gate.msg || 'You cannot travel right now.', 3200);
    note(engine, 'ride:blocked');
    return false;
  }
  leaving = true;
  const direct = directReturn;
  directReturn = null;
  closeModal();
  clearLowGravity();
  try {
    if (engine.instanceHold === HOLD) engine.instanceHold = null;
    engine.save?.();
    const ok = (await engine.enter(tsid, { spawnX: x, spawnY: y, teleport: true })) !== false;
    if (!ok) {
      // Still in the Lab: held there again, its way back as it was.
      directReturn = direct;
      if (here(engine)) engine.instanceHold = HOLD;
    }
    note(engine, ok ? `ride:${tsid}` : 'ride:failed');
    return ok;
  } finally {
    leaving = false;
  }
}

/** The Teleporter's homes: any tester, any tier. Nothing else in the game leads to one. */
export async function enterLabHome(engine, tsid) {
  if (!engine || !isLabHome(tsid)) return false;
  if (!testerLabAllowed(engine)) {
    engine.toast?.(TESTER_LAB_TEXT.accessDenied, 3600);
    note(engine, 'home:denied');
    return false;
  }
  keepWayBack(engine);
  closeModal();
  clearLowGravity();
  weirdRoomFromLab = false;
  engine.instanceHold = null;
  note(engine, `home:${tsid}`);
  const { arrive } = modelHome(tsid);
  const entered = await engine.enter(tsid, { spawnX: arrive.x, spawnY: arrive.y, bypassFeatureGates: true, teleport: true });
  if (entered === false) {
    note(engine, 'home:failed');
    return false;
  }
  renderHud(engine);
  publish(engine);
  return true;
}

export async function returnFromWeirdRoom(engine) {
  if (!engine) return false;
  return enterTesterLab(engine);
}

export async function leaveTesterLab(engine, { direct: useDirect = true } = {}) {
  if (!engine || leaving) return false;
  const wasHere = here(engine) || inSideRoom(engine);
  leaving = true;
  weirdRoomFromLab = false;
  clearLowGravity();
  closeModal();
  const direct = directReturn;
  directReturn = null;
  try {
    const back = returnTo || INTERROGATION_FALLBACK;
    if (engine.instanceHold === HOLD) engine.instanceHold = null;
    engine.playSound?.('DOOR_OPEN', { volume: 0.45 });
    engine.save?.();
    if (!wasHere) {
      note(engine, `left:${back.tsid}`);
      return true;
    }
    if (useDirect && direct) {
      let ok = false;
      if (direct.kind === 'hall_room') {
        const res = await engine.query?.('hallRoomEnter', direct.job, engine);
        ok = Boolean(res) && res !== false && res?.ok !== false;
        if (ok) note(engine, `left:hall_room:${direct.job}`);
      } else if (direct.kind === 'hall_library') {
        const res = await engine.query?.('hallLibraryEnter', direct.job, engine);
        ok = Boolean(res) && res !== false && res?.ok !== false;
        if (ok) note(engine, `left:hall_library:${direct.job}`);
      } else if (direct.kind === 'street' && direct.tsid) {
        const gate = engine.travelGate?.(direct.tsid);
        if (!gate || gate.ok !== false) {
          const spot = Number.isFinite(direct.x) && Number.isFinite(direct.y) && direct.x !== null
            ? { spawnX: direct.x, spawnY: direct.y }
            : {};
          const arrived = await engine.enter(direct.tsid, { ...spot, bypassFeatureGates: true, teleport: true });
          ok = arrived !== false;
          if (ok) note(engine, `left:${direct.tsid}`);
        }
      } else if (direct.kind === 'home') {
        let res = null;
        if (direct.room === 'apartment') {
          res = await engine.query?.('apartmentShortcutGo', engine);
        } else if (direct.room === 'treehouse') {
          res = await engine.query?.('treehouseShortcutGo', engine);
        } else if (direct.room === 'interior') {
          res = await engine.homeTravel?.('teleport-inside');
        } else {
          res = await engine.homeTravel?.('teleport');
        }
        ok = Boolean(res) && res !== false && res?.ok !== false;
        if (ok) note(engine, `left:home:${direct.room}`);
      }
      if (ok) return true;
    }
    note(engine, `left:${back.tsid}`);
    const spot = Number.isFinite(back.x) && Number.isFinite(back.y) && back.x !== null
      ? { spawnX: back.x, spawnY: back.y }
      : {};
    let arrived = await engine.enter(back.tsid, { ...spot, bypassFeatureGates: true, teleport: true });
    if (arrived === false && back.tsid !== INTERROGATION_FALLBACK.tsid) {
      arrived = await engine.enter(INTERROGATION_FALLBACK.tsid, { bypassFeatureGates: true, teleport: true });
    }
    return arrived !== false;
  } finally {
    leaving = false;
  }
}

/* ------------------------------------------------------------------ */
/* Online Websocket Hooks                                             */
/* ------------------------------------------------------------------ */

function ensureMp(engine) {
  if (mp || !isMp(engine)) return mp;
  const client = engine.query?.('realtimeClient');
  if (!client?.on) return null;
  mp = { client, unsub: [] };
  const on = (kind, fn) => mp.unsub.push(client.on(kind, fn));

  on('msg:lab_state', (msg) => {
    if (Array.isArray(msg?.taken)) {
      labState = normalizeTesterLabState({
        ...labState,
        keepsakes: [...labState.keepsakes, ...msg.taken],
      });
      syncEngineState(engine);
      refreshKeepsakeProps();
    }
    if (Number.isFinite(Number(msg?.buttonCount))) {
      buttonCount = Math.max(0, Math.floor(Number(msg.buttonCount)));
    }
    if (msg?.radio) applyRadio(engine, msg.radio, { quiet: true });
    publish(engine);
  });

  on('msg:lab_keepsake_ok', (msg) => {
    const id = String(msg?.c || '');
    if (id) grantKeepsakeLocal(engine, id);
  });

  on('msg:lab_keepsake_refused', (msg) => {
    engine.toast?.(String(msg?.text || TESTER_LAB_TEXT.keepsakeAlready), 2800);
    note(engine, `keepsake-refused:${msg?.why || 'refused'}`);
  });

  on('msg:lab_button', (msg) => {
    triggerButtonGag(engine, msg?.count ?? msg?.buttonCount ?? buttonCount + 1, String(msg?.by || ''));
  });

  on('msg:lab_server_reboot', (msg) => {
    triggerServerReboot(engine, String(msg?.by || ''));
  });

  on('msg:lab_radio', (msg) => {
    if (msg?.radio) applyRadio(engine, msg.radio);
  });

  on('msg:lab_radio_refused', (msg) => {
    if (msg?.text) engine.toast?.(String(msg.text), 2600);
    if (msg?.why !== 'slow') radioTunedAt = 0;
  });

  const sync = () => {
    if (here(engine)) client.send?.('lab_sync', {});
  };
  on('hello', sync);
  if (client.me) sync();
  return mp;
}

/* ------------------------------------------------------------------ */
/* QA Shortcut                                                        */
/* ------------------------------------------------------------------ */

function startQa(engine) {
  if (qaStarted || isMp(engine) || !engine.started || !testerLabPreview(engine)) return;
  qaStarted = true;
  enterTesterLab(engine);
}

/* ------------------------------------------------------------------ */
/* Feature Export                                                     */
/* ------------------------------------------------------------------ */

export const testerLabFeature = {
  id: TESTER_LAB_FEATURE_ID,

  save() {
    return {
      unlockedTier: labState.unlockedTier,
      stylesUnlocked: labState.stylesUnlocked,
      keepsakes: [...labState.keepsakes],
      wallJumpLab: labState.wallJumpLab,
      ...(labState.architectPlaque ? { architectPlaque: true } : {}),
      ...(labState.flagsSeen ? { flagsSeen: [...labState.flagsSeen] } : {}),
      ...(labState.newsPopup ? { newsPopup: true } : {}),
      ...(returnTo ? { returnTo } : {}),
    };
  },

  restore(slice, engine) {
    const mpTier = engine?.mode === 'multiplayer' ? testerLabTier(engine) : 0;
    labState = normalizeTesterLabState({
      unlockedTier: Math.max(Number(slice?.unlockedTier) || 0, Number(engine?.testerLabState?.unlockedTier) || 0, mpTier),
      stylesUnlocked: slice?.stylesUnlocked || engine?.testerLabState?.stylesUnlocked || mpTier >= 1,
      keepsakes: [...(slice?.keepsakes || []), ...(engine?.testerLabState?.keepsakes || [])],
      wallJumpLab: slice?.wallJumpLab === true || engine?.testerLabState?.wallJumpLab === true,
      architectPlaque: slice?.architectPlaque === true || engine?.testerLabState?.architectPlaque === true,
      flagsSeen: [slice?.flagsSeen, engine?.testerLabState?.flagsSeen].flatMap((x) => (Array.isArray(x) ? x : [])),
      // The save's word when there is one (so Off sticks); else the state the game kept.
      newsPopup: slice && typeof slice === 'object' ? slice.newsPopup === true : engine?.testerLabState?.newsPopup === true,
    });
    const back = slice?.returnTo;
    returnTo = back && typeof back.tsid === 'string' && /^[A-Z0-9_]{3,40}$/.test(back.tsid) && !isTesterLabTsid(back.tsid) && !isOldGroddleVaultTsid(back.tsid) && !isLabHome(back.tsid)
      ? {
        tsid: back.tsid,
        label: String(back.label || '').slice(0, 80),
        ...(back.hubName ? { hubName: String(back.hubName).slice(0, 80) } : {}),
        x: Math.round(Number(back.x) || 0),
        y: Math.round(Number(back.y) || 0),
      }
      : null;
    directReturn = null;
    syncEngineState(engine);
  },

  reloadLocation(saved, engine) {
    if (isOldGroddleVaultTsid(saved?.tsid)) {
      const back = returnTo || INTERROGATION_FALLBACK;
      return { tsid: back.tsid, x: back.x, y: back.y };
    }
    // Saved in the snowy street or homes the Lab once had: the street of model houses everybody has now (js/snow-homes.js).
    if (isRetiredSnowPlace(saved?.tsid)) return { tsid: MODEL_STREET.tsid, ...MODEL_STREET.arrive };
    // Saved in one of the Lab's homes: a tester starts in the Lab, by the Teleporter.
    if (isLabHome(saved?.tsid) && testerLabAllowed(engine)) return { tsid: TESTER_LAB_TSID, ...TESTER_LAB_ARRIVE_SCREEN };
    if (!isTesterLabTsid(saved?.tsid) && !isLabHome(saved?.tsid)) return null;
    if (testerLabAllowed(engine)) return null;
    const back = returnTo || INTERROGATION_FALLBACK;
    return { tsid: back.tsid, x: back.x, y: back.y };
  },

  ecologyOverride(street) {
    return testerLabEcology(street?.tsid);
  },

  /** However a page came to ask for one of the Lab's homes, only a tester's loads it (the server refuses the rest: tester_lab.go). */
  enterGate(tsid, engine) {
    if (!isLabHome(tsid) || testerLabAllowed(engine)) return null;
    note(engine, 'home:denied');
    const back = returnTo || INTERROGATION_FALLBACK;
    return { tsid: back.tsid, spawnX: back.x, spawnY: back.y };
  },

  prepareStreet(street) {
    if (!isTesterLabTsid(street?.tsid)) return;
    street.hubName = '';
  },

  onStreetEnter(street, engine) {
    readEngineState(engine);
    buildHud(engine);
    if (isTesterLabTsid(street?.tsid)) {
      weirdRoomFromLab = false;
      if (!testerLabAllowed(engine)) {
        engine.instanceHold = null;
        setTimeout(() => leaveTesterLab(engine), 250);
        return;
      }
      engine.instanceHold = HOLD;
      drawDarkness(engine);
      spawnLabProps(engine);
      if (isMp(engine)) {
        const conn = ensureMp(engine);
        conn?.client?.send?.('lab_sync', {});
      }
      engine.pushActivity?.(TESTER_LAB_TEXT.arrived);
      engine.toast?.(TESTER_LAB_TEXT.arrived, 3600);
      askAt = Date.now() + ASK_AFTER_MS;
      note(engine, 'inside');
    } else {
      closeModal();
      clearLowGravity();
      if (!isWeirdRoomTsid(street?.tsid)) weirdRoomFromLab = false;
      if (!isWeirdRoomTsid(street?.tsid) && !isLabHome(street?.tsid)) directReturn = null;
      if (engine.instanceHold === HOLD) engine.instanceHold = null;
      if (isLabHome(street?.tsid) && !testerLabAllowed(engine)) setTimeout(() => leaveTesterLab(engine), 250);
    }
    renderHud(engine);
    publish(engine);
  },

  onSceneEnter(engine) {
    closeModal();
    clearLowGravity();
    weirdRoomFromLab = false;
    directReturn = null;
    if (engine.instanceHold === HOLD) engine.instanceHold = null;
    renderHud(engine);
    publish(engine);
  },

  onStreetClear(engine) {
    closeModal();
    clearLowGravity();
    clearViews(engine);
  },

  travelGate(tsid, engine, meta = {}) {
    if (tsid === engine.streetTsid) return null;
    if (isTesterLabTsid(tsid)) {
      if (meta.bypassFeatureGates || testerLabAllowed(engine)) return null;
      return { ok: false, msg: TESTER_LAB_TEXT.accessDenied };
    }
    if (isLabHome(tsid)) {
      if (testerLabAllowed(engine) && (meta.bypassFeatureGates || here(engine) || inLabHome(engine))) return null;
      return { ok: false, msg: TESTER_LAB_TEXT.accessDenied };
    }
    if (isOldGroddleVaultTsid(tsid)) {
      if (meta.bypassFeatureGates || (inWeirdRoom(engine) && testerLabTier(engine) >= 4)) return null;
      return { ok: false, msg: TESTER_LAB_TEXT.weirdDoorLocked };
    }
    if (here(engine) && engine.instanceHold === HOLD && !leaving && !meta.bypassFeatureGates) {
      // #1421: teleports, home trips, and races may leave The Testers' Lab freely (matching party-spaces-feature).
      if (meta.via === 'teleport' || meta.via === 'home' || meta.via === 'race') return null;
      return { ok: false, msg: TESTER_LAB_TEXT.noMapRoutes };
    }
    if (inSideRoom(engine) && !leaving && !meta.bypassFeatureGates) {
      if (isOldGroddleVaultTsid(tsid) || isTesterLabTsid(tsid)) return null;
      if (meta.via === 'home' || meta.via === 'race') return null;
      return { ok: false, msg: TESTER_LAB_TEXT.noMapRoutes };
    }
    return null;
  },

  onTick(dtMs, now, engine) {
    if (!askedAnywhere && engine.started && labNewsPopupOn() && testerLabAllowed(engine)) {
      askedAnywhere = true;
      if (!askAt) askAt = Date.now() + ASK_ANYWHERE_AFTER_MS;
      askAnywhere = true;
    }
    askNewFeatures(engine, Date.now());
    if (isMp(engine) && engine.started) ensureMp(engine);
    startQa(engine);
    const t = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    if (lowGravityUntil > 0 && (!here(engine) || t >= lowGravityUntil)) {
      const wasHere = here(engine);
      clearLowGravity();
      if (wasHere) {
        engine.toast?.(TESTER_LAB_TEXT.lowGravityEnded, 2600);
        engine.pushActivity?.(TESTER_LAB_TEXT.lowGravityEnded);
        note(engine, 'low-gravity:off');
        publish(engine, t);
      }
    }
    if (here(engine)) tickEffects(dtMs, t);
    renderHud(engine, t);
  },

  physics(engine, now = Date.now()) {
    if (!here(engine) || !(lowGravityUntil > now)) return null;
    return TESTER_LAB_LOW_GRAVITY_PHYSICS;
  },

  testerLabLowGravityStart(engine, now = Date.now()) {
    return activateLowGravity(engine, now);
  },

  wallJumpAttempt(opts = {}, engine) {
    if (!here(engine) || !engine?.player) return null;
    readEngineState(engine);
    const tier = testerLabTier(engine);
    const worldX = Number(engine.player.x) + TESTER_LAB_BOUNDS.l;
    const kick = labWallJumpStep({
      worldX,
      onGround: engine.player.onGround !== false,
      wallJumpLab: labState.wallJumpLab,
      tier,
      jumpVelocity: opts.jumpVelocity,
    });
    if (kick?.ok) {
      engine.floatText?.(engine.player.x, engine.player.y - 68, 'Wall kick!', 0x9ad0ff);
      note(engine, `walljump:${kick.side}`);
      publish(engine);
    }
    return kick;
  },

  verbsFor(target) {
    switch (target?.classId) {
      case DOOR_CLASS: {
        const dest = directReturn?.label || '';
        return [{
          id: 'leave',
          label: dest ? `Back to ${dest}` : 'Back to Ur',
          primary: true,
          sort: 50,
          enabled: true,
          tooltip: dest ? `Leave the lab and return to ${dest}.` : TESTER_LAB_TEXT.leaveTip,
          durationMs: 0,
        }];
      }
      case COATS_CLASS:
        return [{ id: 'open', label: TESTER_LAB_TEXT.coatsVerb, primary: true, enabled: true, tooltip: TESTER_LAB_TEXT.coatsSub, durationMs: 0 }];
      case TELEPORTER_CLASS:
        return [{ id: 'open', label: 'Open Teleporter', primary: true, enabled: true, tooltip: TESTER_LAB_TEXT.teleporterSub, durationMs: 0 }];
      case WORKBENCH_CLASS:
        return [{ id: 'open', label: 'Inspect Blueprints', primary: true, enabled: true, tooltip: TESTER_LAB_TEXT.workbenchSub, durationMs: 0 }];
      case LAPTOP_CLASS:
        return [{ id: 'open', label: 'Inspect Laptop', primary: true, enabled: true, tooltip: TESTER_LAB_TEXT.laptopSub, durationMs: 0 }];
      case BUTTON_CLASS:
        return [{ id: 'press', label: 'Press', primary: true, enabled: true, tooltip: TESTER_LAB_TEXT.buttonSub, durationMs: 0 }];
      case SERVER_CLASS:
        return [{ id: 'reboot', label: 'Reboot gs4', primary: true, enabled: true, tooltip: TESTER_LAB_TEXT.serverRackSub, durationMs: 0 }];
      case KEEPSAKES_CLASS:
        return [{ id: 'open', label: 'Inspect Keepsakes', primary: true, enabled: true, tooltip: TESTER_LAB_TEXT.keepsakesSub, durationMs: 0 }];
      case CLEARANCE_CLASS:
        return [{ id: 'open', label: 'Open Clearance Board', primary: true, enabled: true, tooltip: TESTER_LAB_TEXT.clearanceSub, durationMs: 0 }];
      default:
        return null;
    }
  },

  runVerb(target, verbId, engine) {
    switch (target?.classId) {
      case DOOR_CLASS:
        if (verbId === 'leave') leaveTesterLab(engine);
        return true;
      case COATS_CLASS:
        if (verbId === 'open' && engine.query?.('labCoatsOpen', engine) === true) engine.openLookTab?.('made');
        return true;
      case TELEPORTER_CLASS:
        if (verbId === 'open') openTeleporterModal(engine);
        return true;
      case WORKBENCH_CLASS:
        if (verbId === 'open') openWorkbenchModal(engine);
        return true;
      case LAPTOP_CLASS:
        if (verbId === 'open') openLaptopModal(engine);
        return true;
      case BUTTON_CLASS:
        if (verbId === 'press') pressRedButton(engine);
        return true;
      case SERVER_CLASS:
        if (verbId === 'reboot') rebootServer(engine);
        return true;
      case KEEPSAKES_CLASS:
        if (verbId === 'open') openKeepsakesModal(engine);
        return true;
      case CLEARANCE_CLASS:
        if (verbId === 'open') openClearanceModal(engine);
        return true;
      default:
        return false;
    }
  },

  enterTesterLab(engine) {
    return enterTesterLab(engine);
  },

  leaveTesterLab(engine) {
    return leaveTesterLab(engine);
  },

  /** #1421: Testers' Lab (and Weird Door rooms) may be left freely by teleportation and /home, /house, /tower, /apartment, /treehouse, /hall. */
  placeHoldLeavesFree(engine) {
    return here(engine) || inSideRoom(engine) ? true : null;
  },

  /** #1489: Anchor the Hub Map and Resource Finder on the origin street while inside Testers' Lab or a Weird Door room. */
  mapStreet(engine) {
    if (!here(engine) && !inSideRoom(engine)) return null;
    const back = returnTo || INTERROGATION_FALLBACK;
    const tsid = back?.tsid || '';
    if (!tsid) return null;
    const parent = offMapStreet(tsid);
    if (parent) return parent;
    const streets = engine?.streetIndex?.streets || STREET_INDEX.streets || {};
    const hubId = back.hubId || streets[tsid]?.hubId || '';
    return { tsid, ...(hubId ? { hubId: String(hubId) } : {}) };
  },

  /** #1421: Imagination menu X -> B ("Back to world") returns cleanly from Testers' Lab (or a Weird Door room). */
  homeVisitWayOut(engine) {
    if (!here(engine) && !inSideRoom(engine)) return null;
    const back = returnTo || INTERROGATION_FALLBACK;
    return {
      tsid: back.tsid,
      label: back.label || back.tsid,
      hubName: back.hubName || '',
      go: () => leaveTesterLab(engine, { direct: false }),
    };
  },

  /** #1421: Going home from Testers' Lab preserves the saved origin street rather than storing GIFTESTERSLAB01. */
  placeReturnTo(engine) {
    if (!here(engine) && !inSideRoom(engine)) return null;
    const back = returnTo || INTERROGATION_FALLBACK;
    return {
      tsid: back.tsid,
      label: back.label || '',
      hubName: back.hubName || '',
      x: back.x,
      y: back.y,
    };
  },

  /** #1421: Safety net if a Lab or Weird Door TSID ever lands in homeState.returnLocation. */
  homeReturnTo(back) {
    if (!isTesterLabTsid(back?.tsid) && !isWeirdRoomTsid(back?.tsid) && !isLabHome(back?.tsid)) return null;
    const dst = returnTo || INTERROGATION_FALLBACK;
    return { tsid: dst.tsid, label: dst.label || '', hubName: dst.hubName || '', x: dst.x, y: dst.y };
  },

  enterWeirdRoom(tsid, engine) {
    return enterWeirdRoom(engine, tsid);
  },

  returnFromWeirdRoom(engine) {
    return returnFromWeirdRoom(engine);
  },

  enterLabHome(tsid, engine) {
    return enterLabHome(engine, tsid);
  },

  /** #1482: Suppress dead-ends EXIT arrow inside Lab and Weird Door rooms (the Lab HUD has Return to Lab). */
  deadEndRun(engine) {
    if (here(engine)) return 'tester-lab';
    if (inSideRoom(engine)) return 'weird-room';
    return null;
  },

  /** #1501: Weird Door visits (including the Old Groddle Vault) and the Lab never count toward Exploration or Completist badges. */
  skipStreetVisit(tsid, engine) {
    if (here(engine) || inSideRoom(engine)) return true;
    if (isTesterLabTsid(tsid) || isOldGroddleVaultTsid(tsid) || isLabHome(tsid)) return true;
    return null;
  },

  /** #1501: Testers' Lab, Old Groddle Vault streets, and active Weird Door visits block Teleportation Points, Scripts, and Summoning. */
  instanceStreet(tsid, engine) {
    return isTesterLabTsid(tsid) || isOldGroddleVaultTsid(tsid) || isLabHome(tsid) || (inWeirdRoom(engine) && isWeirdRoomTsid(tsid))
      ? true
      : null;
  },

  /** #1479: Bypass one-way quest-room barriers (e.g. Ocular Lab wall_1323994553586) only during Weird Door visits. */
  ignoreStreetWalls(street, engine) {
    if (!inWeirdRoom(engine) || engine?.instanceHold) return null;
    const tsid = String(street?.tsid || engine?.streetTsid || '');
    return WEIRD_ROOM_IGNORED_WALLS[tsid] || null;
  },

  noStartingQuests(engine) {
    return here(engine) || inLabHome(engine) ? true : null;
  },

  realtimeStreet(engine) {
    return here(engine) ? TESTER_LAB_MP_STREET : null;
  },

  partyRadio(engine, street) {
    const tsid = street?.tsid ?? engine?.streetTsid;
    if (!isTesterLabTsid(tsid)) return null;
    const keeper = isLabRadioKeeper(engine);
    return {
      mode: 'party',
      state: { on: radio.on, pick: radio.pick, blocks: [] },
      x: TESTER_LAB_RADIO_SPOT.x - TESTER_LAB_BOUNDS.l,
      y: TESTER_LAB_RADIO_SPOT.y - TESTER_LAB_BOUNDS.t,
      scale: TESTER_LAB_RADIO_SPOT.scale,
      radio,
      keeper,
      may: !radio.locked || keeper,
      seek: radioSeekSec(radio, radioRecvAt),
      name: TESTER_LAB_LABEL,
    };
  },

  partyRadioSet(next, engine) {
    return here(engine) && setLabRadio(engine, next) ? true : null;
  },

  partyRadioLock(locked, engine) {
    return here(engine) && lockLabRadio(engine, locked) ? true : null;
  },

  cameraHoldAllowed(engine) {
    return here(engine) && engine?.instanceHold === HOLD ? true : null;
  },

  snapPlaceHere(engine) {
    return here(engine) || inSideRoom(engine) || isOldGroddleVaultTsid(engine?.streetTsid)
      ? { place: 'tester_lab', label: TESTER_LAB_LABEL }
      : null;
  },

  labelFor(tsid) {
    if (isTesterLabTsid(tsid) || isLabHome(tsid)) return { street: TESTER_LAB_LABEL, hub: '', hubId: '67' };
    return null;
  },

  /** QA / tests. */
  _state() {
    return { labState, returnTo, directReturn, weirdRoomFromLab, buttonCount, lowGravityUntil, radio, last };
  },
  _reset() {
    labState = normalizeTesterLabState();
    returnTo = null;
    directReturn = null;
    weirdRoomFromLab = false;
    radio = normalizeRadio();
    radioRecvAt = 0;
    radioTunedAt = 0;
    buttonCount = 0;
    lowGravityUntil = 0;
    last = '';
    honorRollCache = null;
  },
};
