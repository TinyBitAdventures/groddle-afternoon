/**
 * World crabs (register G154, see js/crabs.js for the rules and sources).
 *
 * One npc_crab roams each of the eight archived crab streets. Walk into its
 * 500x200 hit box carrying a Musicblock and it calls out for a tune
 * (onPlayerCollision); pick one and it listens through its CrabPod
 * Headphones for 4 s, then reacts (blockListenCallback) and, 3 or 5 s later,
 * pays out or takes the block (blockPlayCallback). It asks once per game
 * day, and "Never mind" (or 30 s of silence) quiets it for the day. Its
 * menu has flatter, hug (Crabato Juice once a day after flattering), insult
 * and pinch. Make a Crab Happy is granted when, with at least 24 tunes in
 * its memory, it hears the one it heard least recently.
 *
 * Each crab's memory (blocks_played and the day-keyed maps) lives in its
 * street's feature slot, so it persists with the world.
 *
 * Online (slice 2 of research/plans/street-animals-shared.md) a street Crab is in the same place for
 * everyone: it roams the shared path street-objects-feature gives it (walkShared: the server's spot
 * and clock, npc_walkable's roam rolled from a seed every page shares), stands for everyone while a
 * player is at it, listens or reacts (sharedHold, the server's wait), and the street sees a flatter,
 * hug, insult or pinch. Its memory stays each player's own (Austin 2026-11-08: position only).
 * G1311 (Austin's ruling 2026-11-25): while the street is not live its verbs and its call-out for a
 * tune are refused ("Reconnecting...", or "You need to be online to do that.") and grant nothing.
 *
 * Original Glitch played no Musicblock audio while the crab listened; here a
 * quiet, band-limited headphone bleed of the chosen Musicblock leaks out of
 * the crab's CrabPod Headphones for the 4 s listen (Austin 2026-12-17).
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&crabdemo=1 stands a
 * crab beside the player on any street (or &streetdemo=<a crab street>).
 * &crabblocks=all|<n> puts every Musicblock (or the first n) in the pack.
 * &crabseed=<n> fills the crab's memory with the first n catalog tunes,
 * oldest first (24 sets up Make a Crab Happy). &crabautoplay= runs steps
 * after &crabwait=<ms> (default 2500), comma separated: goto (stand in the
 * hit box, which opens the call-out), play:<classTsid>|oldest|newest|first
 * (answer "Play a tune" and pick that block), nevermind, flatter, hug,
 * insult, pinch, drink (drink a Crabato Juice), hold (freeze the reaction
 * clips for screenshots). &crabsom=1 starts in a Crab State of Mind.
 * Canvas: crabs, crabLast, crabClip, crabOutcome, crabMemory, crabTalk.
 *
 * G1245 (ours, Austin 2026-11-24): every tune a crab hears counts for Tunes for Crabs
 * (CRAB_TUNES_COUNTER, js/vine-radio.js), whatever it thinks of it. A home owner who has not taken
 * that quest is offered it by the crab once it has had its say about a tune (the game's quest
 * dialogue; "Not right now" lets the crab ask again another time). Accepting counts the tune just
 * played. &crabautoplay=...,radioquest answers the offer with Deal!
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { createSheetLoader, pixiSpeed } from '../sprite-sheets.js?v=c04c67dd';
import { addItem, countItem, ensureItem, registerItemUse, removeItem } from '../inventory.js?v=f2b875a0';
import { MUSICBLOCK_CATALOG, ensureMusicblockItems } from '../musicblocks.js?v=a224f761';
import { gainMetabolic, loseMood, shiftMetabolic } from '../metabolics.js?v=48f784bf';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { slugsFromEffects } from '../speech-slugs.js?v=2fb98575';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { cleanQuestMarkup } from '../quests.js?v=47870d6b';
import { acceptOffer, npcQuestOffers } from '../quest-offers.js?v=feac7fb7';
import { CRAB_TUNES_COUNTER, RADIO_QUEST_ID } from '../vine-radio.js?v=73986513';
import { followPath } from '../street-creatures.js?v=c2be1472';
import { followFloorY, walkSurfaceY } from '../walk-surface.js?v=76abded5';
import { animalStretch, itemWalls, onStretch } from '../item-walls.js?v=d20f70c1';
import { isStandable } from '../street-model.js?v=4ded635c';
import {
  CRAB_CLASS,
  CRAB_BROKE,
  CRAB_COPY,
  CRAB_FEATURE_ID,
  CRAB_ITEMS,
  CRAB_LISTEN_SEC,
  CRAB_OFFER_TIMEOUT_MS,
  CRAB_PLACEMENT_KEY,
  CRAB_REPLY_MS,
  CRAB_RESUME_MS,
  CRAB_STATE_OF_MIND,
  CRAB_WALK,
  CRABATO_JUICE,
  CRABATO_JUICE_USE,
  CRABPHONES,
  crabCanPlayTune,
  crabHearBlock,
  crabPlacementGroups,
  crabRoamTarget,
  crabSettle,
  crabVerb,
  crabVerbMessage,
  crabVerbs,
  crabWalkSpeed,
  keepsRepeatedBlock,
  crabWantsMusic,
  ignoreToday,
  inCrabHitBox,
  inCrabTalkReach,
  musicblocksInPack,
  normalizeCrabMemory,
  giftToday,
  hadGiftToday,
  playToday,
  withoutGift,
} from '../crabs.js?v=347c7996';
import { standOnFeet } from '../sprite-feet.js?v=44e03be4';
import { placeCardBySpeaker, placeCardOverSpeaker } from '../speaker-card.js?v=1b69fa6e';
import { measureLocationViewport } from '../familiar.js?v=3e8b85a8';

const ART = 'assets/sprites/crabs/';
/** OGA npc_crab sheets: 131x129 cells, 6 columns; populated counts measured. */
const SHEETS = Object.freeze({
  idle1: { path: `${ART}npc_crab_idle1.webp`, fw: 131, fh: 129, cols: 6, frames: 30 },
  idle2: { path: `${ART}npc_crab_idle2.webp`, fw: 131, fh: 129, cols: 6, frames: 30 },
  walk: { path: `${ART}npc_crab_walk.webp`, fw: 131, fh: 129, cols: 6, frames: 24 },
  listen: { path: `${ART}npc_crab_listen.webp`, fw: 131, fh: 129, cols: 6, frames: 24 },
  like_on: { path: `${ART}npc_crab_like_on.webp`, fw: 131, fh: 129, cols: 6, frames: 24 },
  like_off: { path: `${ART}npc_crab_like_off.webp`, fw: 131, fh: 129, cols: 6, frames: 24 },
  dislike_on: { path: `${ART}npc_crab_dislike_on.webp`, fw: 131, fh: 129, cols: 6, frames: 22 },
  dislike_off: { path: `${ART}npc_crab_dislike_off.webp`, fw: 131, fh: 129, cols: 6, frames: 22 },
});
/**
 * #499: every state loops until the next is set, the reactions too. npc_crab.js sets like_off /
 * dislike_off (hug 226, or 245/258 when it fails; flatter 305; pinch 352; a tune's reply 522) and
 * the Crab holds it until startMoving sets walk (onWaitEnd 839-841: 1.5 s; after a tune 552: 3 s).
 */
const LOOPING = new Set(['idle1', 'idle2', 'walk', 'listen', 'like_on', 'like_off', 'dislike_on', 'dislike_off']);
/**
 * #301 (G702): a street crab is drawn at Glitch's size. npc_crab.js 14 sets adjusted_scale 1, and
 * these sheets are the x1 cells (the @3x files are the same art for dense screens), so 1. It was
 * 0.62, borrowed from the Colour Unblocking room's crab (quest-rooms/color-unblocking.js), which
 * keeps its own.
 */
const CRAB_SCALE = 1;
/** Feet sit 2 px above the cell bottom (idle1/idle2 opaque rows 43-126 of 129). */
const FEET_PAD = 2;
/**
 * Its click box, fitted to the art at that scale: the standing crab's opaque pixels span x 10-108
 * and y 43-126 of the 131x129 cell (idle1, idle2, dislike_off, measured on the sheets), so a box
 * centred on the cell (anchor 0.5) is 112 wide to reach both claws, and 86 tall from the feet.
 */
const CRAB_HIT = Object.freeze({ w: 112, h: 86 });
/** The standing crab's art starts 43 rows down its 129-row cell (the measure above). */
const CRAB_ART_TOP = 43 / 129;

let loader = null;
let generation = 0;
/** { key, memory, sprite, target, mode, goDir, speed, destX, waitUntil, clip } */
let crabs = [];
/** Scheduled listen/settle callbacks: { at, kind, crab, memory, streetTsid, block, heard }. */
let pending = [];
/** The open call-out: { crab, step, timeoutAt }. */
let talk = null;
let talkEl = null;
let last = '';
let lastOutcome = '';
let demoUsed = false;
let strayChecked = false;
let holdClips = false;

const now = () => Date.now();
/** W316: the game's day by the server's clock, never the computer's: a clock put forward is no new day for a crab. */
const dayKey = () => getGameDayKey();
/** How long past its time a crab's gift waits for the server's word (askGift) before the page's own count decides. */
const GIFT_WAIT_MS = 6000;

// —— Memory ————————————————————————————————————————————————————————————

function memoryFor(engine, key, tsid = engine.streetTsid) {
  const slot = engine.streetSlot(CRAB_FEATURE_ID, tsid);
  slot.crabs ||= {};
  const mem = normalizeCrabMemory(slot.crabs[key]);
  // Normalise in place: a listen still pending from an earlier visit keeps writing here.
  const row = slot.crabs[key] && typeof slot.crabs[key] === 'object' ? slot.crabs[key] : {};
  for (const k of Object.keys(row)) delete row[k];
  slot.crabs[key] = Object.assign(row, mem);
  return row;
}

// —— Sprites ———————————————————————————————————————————————————————————

function setClip(crab, state) {
  const def = SHEETS[state];
  // #1006: a sheet still loading (lite mode) leaves the clip it shows; tickCrabs switches when it lands.
  const frames = def ? loader.clip(def) : [];
  crab.wantClip = frames.length ? null : state;
  if (!frames.length || !crab.sprite || crab.sprite.destroyed) return;
  crab.clip = state;
  crab.sprite.textures = frames;
  crab.sprite.loop = LOOPING.has(state);
  crab.sprite.animationSpeed = pixiSpeed(30);
  crab.sprite.onComplete = null;
  crab.sprite.gotoAndPlay(0);
}

function stopMoving(crab, waitMs) {
  // npc_crab stopMoving: idle1 or idle2.
  crab.mode = 'idle';
  crab.idleClip = Math.random() < 0.5 ? 'idle1' : 'idle2';
  crab.waitUntil = waitMs == null ? Infinity : now() + waitMs;
  setClip(crab, crab.idleClip);
}

function hold(crab) {
  crab.mode = 'busy';
  crab.waitUntil = Infinity;
}

function resume(crab, waitMs) {
  if (crab.sprite?.destroyed) return;
  crab.mode = 'idle';
  crab.waitUntil = now() + waitMs;
  if (!holdClips && !crab.sprite.playing) setClip(crab, crab.idleClip || 'idle1');
}

function spawn(engine, key, point) {
  const { PIXI } = engine;
  const spr = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  standOnFeet(spr);
  spr.scale.set(CRAB_SCALE);
  spr.x = point.x;
  spr.y = point.y + FEET_PAD * CRAB_SCALE;
  spr.zIndex = 40;
  spr._worldHitW = Math.round(CRAB_HIT.w * CRAB_SCALE);
  spr._worldHitH = Math.round(CRAB_HIT.h * CRAB_SCALE);
  engine.entityLayer.addChild(spr);
  const crab = {
    key,
    memory: memoryFor(engine, key),
    sprite: spr,
    target: null,
    mode: 'idle',
    goDir: 'left', // parent_onCreate
    // Its own side of the walls that stop animals (js/item-walls.js).
    side: animalStretch(engine.platforms, itemWalls(engine.street), point.x, point.y),
    speed: crabWalkSpeed(),
    destX: point.x,
    waitUntil: now() + 1500,
    clip: '',
    idleClip: 'idle1',
  };
  crab.target = engine.register({
    classId: CRAB_CLASS,
    featureId: CRAB_FEATURE_ID,
    label: CRAB_COPY.label,
    subtitle: 'Loves a good tune',
    sprite: spr,
    crab: true,
    // Online the server shares a street's Crab by its place only (street-objects-feature, sharedPath);
    // its memory of the tunes it heard stays each player's own (Austin 2026-11-08).
    crabKey: `crab:${key}`,
    state: {},
  });
  stopMoving(crab, 1500);
  crabs.push(crab);
  return crab;
}

// —— Walking (npc_walkable roam) ——————————————————————————————————————

function startMoving(engine, crab) {
  const t = crabRoamTarget(crab.sprite.x, crab.goDir, { l: 0, r: engine.worldW || 0 });
  if (!t.distance) return onStuck(crab);
  crab.mode = 'walk';
  crab.destX = t.x;
  setClip(crab, 'walk');
}

function onStuck(crab) {
  // onStuck: turnAround, startMoving after 1 s.
  crab.goDir = crab.goDir === 'left' ? 'right' : 'left';
  stopMoving(crab, CRAB_WALK.stuckWaitMs);
}

function walk(engine, crab, dtMs) {
  const spr = crab.sprite;
  const dir = Math.sign(crab.destX - spr.x);
  const step = Math.min(Math.abs(crab.destX - spr.x), (crab.speed * dtMs) / 1000);
  const nx = spr.x + dir * step;
  const feet = spr.y - FEET_PAD * CRAB_SCALE;
  // npc_can_climb / jump / fall are false: a gap or a wall ends the walk.
  const y = walkSurfaceY(engine.platforms, nx, feet, { up: 24, down: 40 });
  if (y == null || !onStretch(crab.side, nx)) return onStuck(crab);
  spr.x = nx;
  spr.y = y + FEET_PAD * CRAB_SCALE;
  if (Math.abs(crab.destX - spr.x) < 0.5) {
    // onPathing arrived: stopMoving, turnAround, startMoving after 10 s.
    crab.goDir = crab.goDir === 'left' ? 'right' : 'left';
    stopMoving(crab, CRAB_WALK.arriveWaitMs);
  }
}

/**
 * Online (slice 2 of research/plans/street-animals-shared.md): a street Crab walks the shared path
 * street-objects-feature gives it (js/street-creatures.js crabWalkAt: npc_walkable's roam and stands
 * from the server's spot and clock, rolled from a seed every page shares), so everyone sees it in the
 * same place. While it listens to someone's tune (busy) this page holds it for everyone
 * (target.sharedHold: the server's wait), and a menu or a verb holds it too.
 */
function walkShared(engine, crab, p, dtMs) {
  const spr = crab.sprite;
  crab.target.sharedHold = crab.mode === 'busy' || talk?.crab === crab;
  if (crab.target.sharedHold) return;
  const dt = Math.max(1, dtMs / (1000 / 60));
  const fromX = spr.x;
  spr.x = followPath(spr.x, p.x, dt, 1.4);
  const feet = spr.y - FEET_PAD * CRAB_SCALE;
  // #494: along its floor from where it stood, so a snap of the path (followPath SNAP_PX) lands on the line.
  const y = followFloorY(engine.platforms, fromX, Number.isFinite(feet) ? feet : p.y0, spr.x, { up: 24, down: 40 });
  if (y != null) spr.y = y + FEET_PAD * CRAB_SCALE;
  const walking = p.pose === 'walk' && !p.held;
  crab.mode = walking ? 'walk' : 'idle';
  crab.waitUntil = Infinity;
  if (!walking && p.pose !== 'walk') crab.idleClip = p.pose;
  // A verb's reaction clip plays out (its menu wait) before the walk's pose takes over again.
  if (Date.now() < (crab.reactUntil || 0) || holdClips) return;
  const clip = walking ? 'walk' : crab.idleClip;
  if (crab.clip !== clip) setClip(crab, clip);
}

// —— The call-out (onPlayerCollision / onConversation) ————————————————————

/**
 * #1041 (G1347): the call-out is a talk bubble over the crab, as Glitch drew it: npc_crab.js 737
 * conversation_start(..., { required_distance: 100, dont_take_focus: true }) and ChoicesDialog.as
 * _actuallyPresent 859-880 show chat_bubble at the crab (getPtForLIV, its pointer down at it) and
 * keep it there as the crab and the camera move (registerDisposableSpriteChangeSubscriber); ChatBubble
 * MAX_WIDTH 276. It was a 420 px box pinned at the bottom of the screen, where the camera keeps the
 * player, so it followed them. It sits over the world, its hover chips and banners and under every
 * panel and window, kept below the top bar and clear of an open side sheet or drawer.
 */
export const CRAB_BUBBLE_W = 276;

const CSS = `
#crab-talk { position: absolute; left: var(--ct-x, 0); top: var(--ct-y, 0); z-index: calc(var(--z-overlay) + 1); width: min(${CRAB_BUBBLE_W}px, calc(100% - 16px)); box-sizing: border-box; background: var(--surface-card); color: var(--c-sand-33); border: 2px solid var(--c-orange-81); border-radius: var(--radius-2xl); box-shadow: 0 6px 22px color-mix(in srgb, var(--c-brown-27) 25%, transparent); font: inherit; font-size: var(--fs-sm); }
#crab-talk[hidden] { display: none; }
#crab-talk[data-place="off"] { visibility: hidden; }
/* #1165: the notices step under the bubble while it lies over them (its tune list over the crab on a phone): their text never runs across its rows. */
#game-root:has(> #crab-talk:not([hidden]):not([data-place="off"])) > .notify-notices[data-under-speech] { z-index: var(--z-speech-under); }
/* #1041 review: a menu or the chooser of several things is the player's own act; the bubble steps aside while one is open and comes back when it closes. */
#game-root:has(:is(#enter-chooser, #verb-menu):not([hidden])) #crab-talk { visibility: hidden; }
/* The pointer at the crab (ChatBubble talk_bubble_point): under the bubble above it, over it below, at the side beside it. */
#crab-talk::after { content: ""; position: absolute; width: 14px; height: 14px; background: inherit; border: inherit; border-width: 0 2px 2px 0; transform: rotate(45deg); }
#crab-talk[data-place="above"]::after { left: calc(var(--ct-tail, 50%) - 8px); bottom: -9px; }
#crab-talk[data-place="below"]::after { left: calc(var(--ct-tail, 50%) - 8px); top: -9px; transform: rotate(225deg); }
#crab-talk[data-place="right"]::after { top: calc(var(--ct-tail, 50%) - 8px); left: -9px; transform: rotate(135deg); }
#crab-talk[data-place="left"]::after { top: calc(var(--ct-tail, 50%) - 8px); right: -9px; transform: rotate(-45deg); }
/* #1165: over the crab where no side has room (it may cover the crab): no pointer. */
#crab-talk[data-place="over"]::after { display: none; }
#crab-talk .ct-head { display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-4) var(--sp-6) 0; font-weight: 700; color: var(--text-danger); }
#crab-talk .ct-text { margin: var(--sp-2) var(--sp-6) var(--sp-4); line-height: var(--lh-normal); }
#crab-talk .ct-choices { display: flex; flex-wrap: wrap; gap: var(--sp-3); justify-content: flex-end; padding: 0 var(--sp-6) var(--sp-5); max-height: 40vh; overflow: auto; }
#crab-talk .ct-btn { font: inherit; border: 1px solid var(--border); border-radius: var(--radius-md); padding: var(--sp-2) var(--sp-5); background: var(--surface-bright); cursor: pointer; display: inline-flex; align-items: center; gap: var(--sp-3); color: inherit; }
#crab-talk .ct-btn img { width: 22px; height: 22px; object-fit: contain; }
#crab-talk .ct-note { margin-left: auto; padding: 1px var(--sp-4); border: 1px solid currentColor; border-radius: var(--radius-pill); line-height: var(--lh-snug); font-size: 0.8em; font-weight: 600; opacity: 0.75; }
#crab-talk .ct-btn:hover, #crab-talk .ct-btn:focus-visible { background: var(--surface-parchment); }
#crab-talk .ct-btn.primary { border-color: var(--c-red-75); background: var(--surface-parchment); font-weight: 700; }
/* Report #262: a list (three choices or more) is one choice a row, full width, "Never mind" last as it is sent. */
#crab-talk .ct-choices:has(> :nth-child(3)) { flex-direction: column; flex-wrap: nowrap; justify-content: flex-start; align-items: stretch; }
`;

function ensureTalk() {
  if (talkEl || typeof document === 'undefined') return talkEl;
  if (!document.getElementById('crab-talk-css')) {
    const style = document.createElement('style');
    style.id = 'crab-talk-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  talkEl = document.createElement('div');
  talkEl.id = 'crab-talk';
  talkEl.hidden = true;
  talkEl.setAttribute('role', 'dialog');
  talkEl.setAttribute('aria-label', 'The Crab');
  talkEl.innerHTML = '<div class="ct-head">Crab</div><p class="ct-text" data-ct-text></p><div class="ct-choices" data-ct-choices></div>';
  (document.getElementById('game-root') || document.body).appendChild(talkEl);
  // dont_take_focus: the conversation never steals the keyboard. Its own keys stay its own, and
  // Escape on a focused choice is "Never mind" (#1041, root R8: ChoicesDialog's cancel_value).
  talkEl.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' && talk && talkEngine) {
      e.preventDefault();
      answer(talkEngine, 'play-music-no');
    }
  });
  return talkEl;
}

/** The engine the open call-out belongs to (for its own key and pointer handlers). */
let talkEngine = null;
/** The bubble's size when last drawn: it changes only when its words do. */
let talkSize = null;

/** Cached viewport/top-bar geometry for placeTalk (refreshed periodically or on resize, not at 60 fps). */
let talkViewCache = { at: -Infinity, root: null, view: null };
let talkLastCss = { x: '', y: '', tail: '', place: '' };
if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => { talkViewCache.at = -Infinity; }, { passive: true });
}

function readTalkView(root) {
  const now = performance.now();
  if (talkViewCache.root === root && talkViewCache.view && now - talkViewCache.at < 200) {
    return talkViewCache.view;
  }
  const vp = measureLocationViewport(root);
  const css = globalThis.getComputedStyle?.(document.documentElement);
  const inset = (name) => Math.max(0, parseFloat(css?.getPropertyValue(name)) || 0);
  const left = inset('--inset-l');
  const right = inset('--inset-r');
  // Below the top bar where it lies over the world (Modern's pills, a phone's bar).
  const bar = document.querySelector('header.top-bar');
  const barRect = bar && bar.offsetParent !== null ? bar.getBoundingClientRect() : null;
  const top = barRect && barRect.height > 0 ? Math.max(vp.y, Math.round(barRect.bottom - root.getBoundingClientRect().top)) : vp.y;
  const view = { x: vp.x + left, y: top, w: Math.max(1, vp.w - left - right), h: Math.max(1, vp.y + vp.h - top) };
  talkViewCache = { at: now, root, view };
  return view;
}

/**
 * #1041: put the bubble over its crab, inside the location viewport and clear of an open side sheet
 * or the Social drawer (--inset-l / --inset-r); hidden while the crab is out of that view.
 */
function placeTalk(engine) {
  if (!talk || !talkEl || talkEl.hidden) return;
  const root = talkEl.parentElement;
  if (!root?.getBoundingClientRect) return;
  if (!talkSize) talkSize = { w: talkEl.offsetWidth, h: talkEl.offsetHeight };
  const view = readTalkView(root);
  const cell = engine.speakerRectIn?.(talk.crab.target, root) || null;
  // The bubble's pointer meets the crab's art, not the empty top of its cell (opaque rows 43 of 129 on).
  const speaker = cell && { ...cell, top: cell.top + (cell.bottom - cell.top) * CRAB_ART_TOP };
  // #1165: no side with room (a phone, the tune list's height): over the crab, kept on screen, as
  // Glitch's bubble was (keep_in_viewport_within_reason); hidden only while the crab is out of view.
  const spot = speaker ? placeCardBySpeaker({ view, card: talkSize, speaker }) || placeCardOverSpeaker({ view, card: talkSize, speaker }) : null;
  if (!spot) {
    if (talkLastCss.place !== 'off') {
      talkLastCss.place = 'off';
      talkEl.dataset.place = 'off';
    }
    engine.setData('crabTalkPlace', 'off');
    return;
  }
  const how = spot.how === 'beside' ? (spot.x >= speaker.right ? 'right' : 'left') : spot.how;
  const tail = how === 'above' || how === 'below'
    ? Math.min(talkSize.w - 18, Math.max(18, (speaker.left + speaker.right) / 2 - spot.x))
    : Math.min(talkSize.h - 18, Math.max(18, (speaker.top + speaker.bottom) / 2 - spot.y));
  const sx = `${spot.x}px`;
  const sy = `${spot.y}px`;
  const st = `${Math.round(tail)}px`;
  if (talkLastCss.x !== sx) { talkLastCss.x = sx; talkEl.style.setProperty('--ct-x', sx); }
  if (talkLastCss.y !== sy) { talkLastCss.y = sy; talkEl.style.setProperty('--ct-y', sy); }
  if (talkLastCss.tail !== st) { talkLastCss.tail = st; talkEl.style.setProperty('--ct-tail', st); }
  if (talkLastCss.place !== how) { talkLastCss.place = how; talkEl.dataset.place = how; }
  engine.setData('crabTalkPlace', `${how}:${spot.x},${spot.y}`);
}

/** I668: beside a tune this crab has heard before. */
const CRAB_HEARD_LABEL = 'Heard';

function renderTalk(engine, text, choices) {
  const el = ensureTalk();
  if (!el) return;
  el.querySelector('[data-ct-text]').textContent = text;
  const box = el.querySelector('[data-ct-choices]');
  box.innerHTML = '';
  for (const c of choices) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `ct-btn${c.primary ? ' primary' : ''}`;
    b.dataset.crabChoice = c.value;
    if (c.icon) {
      const img = document.createElement('img');
      img.src = c.icon;
      img.alt = '';
      b.appendChild(img);
    }
    b.appendChild(document.createTextNode(c.txt));
    if (c.note) {
      const note = document.createElement('span');
      note.className = 'ct-note';
      note.textContent = c.note;
      b.append(' ', note);
    }
    b.addEventListener('click', () => answer(engine, c.value));
    box.appendChild(b);
  }
  el.hidden = false;
  talkEngine = engine;
  talkSize = null;
  talkViewCache.at = -Infinity;
  talkLastCss = { x: '', y: '', tail: '', place: 'off' };
  el.dataset.place = 'off';
  placeTalk(engine);
  engine.setData('crabTalk', talk?.step || '');
}

function closeTalk(engine) {
  talk = null;
  talkEngine = null;
  talkSize = null;
  talkViewCache.at = -Infinity;
  talkLastCss = { x: '', y: '', tail: '', place: '' };
  if (talkEl) talkEl.hidden = true;
  engine?.setData?.('crabTalk', '');
  engine?.setData?.('crabTalkPlace', '');
}

function openOffer(engine, crab) {
  hold(crab);
  setClip(crab, crab.idleClip);
  talk = { crab, step: 'offer', timeoutAt: now() + CRAB_OFFER_TIMEOUT_MS };
  renderTalk(engine, cleanQuestMarkup(CRAB_COPY.offer), [
    { value: 'play-music-yes', txt: CRAB_COPY.playTune, primary: true },
    { value: 'play-music-no', txt: CRAB_COPY.neverMind },
  ]);
  last = 'offer';
}

function openPick(engine) {
  const blocks = musicblocksInPack(engine.inv);
  // I668 (Austin 2026-12-21; the remake's own, Glitch's menu gave no hint): the tunes this crab
  // remembers read "Heard". Which one came last, and the best order, stay the player's to work out.
  const heard = talk.crab.memory?.blocksPlayed || {};
  talk.step = 'pick';
  talk.timeoutAt = Infinity; // play-music-yes cancels timeoutRequest
  renderTalk(engine, CRAB_COPY.pick, [
    ...blocks.map((b) => ({ value: b.classTsid, txt: b.label, icon: MUSICBLOCK_CATALOG[b.classTsid]?.icon, note: heard[b.classTsid] ? CRAB_HEARD_LABEL : '' })),
    { value: 'play-music-no', txt: CRAB_COPY.neverMind },
  ]);
  last = 'pick';
}

function answer(engine, value) {
  if (!talk) return;
  const crab = talk.crab;
  engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
  if (value === 'play-music-yes') return openPick(engine);
  if (value === 'play-music-no') {
    // "IF you never mind him THEN he will not bug you again that day."
    ignoreToday(crab.memory, dayKey());
    closeTalk(engine);
    startMoving(engine, crab);
    last = 'nevermind';
    engine.save();
    return;
  }
  closeTalk(engine);
  // G1311: the street went offline while the call-out was up: no tune, nothing given or taken.
  const offline = offlineFor(engine, crab);
  if (offline) {
    engine.toast(offline, 2400);
    startMoving(engine, crab);
    last = 'play:offline';
    return;
  }
  if (!MUSICBLOCK_CATALOG[value] || countItem(engine.inv, value) < 1) {
    engine.say(crab.target, CRAB_COPY.notSure, CRAB_REPLY_MS);
    startMoving(engine, crab);
    last = 'not-sure';
    return;
  }
  // onConversation: playToday, the CrabPod Headphones, the listen clip, 4 s.
  playToday(crab.memory, dayKey());
  addItem(engine.inv, CRABPHONES, 1);
  hold(crab);
  setClip(crab, 'listen');
  engine.playCrabHeadphoneBleed?.(value, CRAB_LISTEN_SEC);
  pending.push({ at: now() + CRAB_LISTEN_SEC * 1000, kind: 'listen', crab, memory: crab.memory, streetTsid: engine.streetTsid, block: value, gift: askGift(engine, crab, value) });
  engine.refreshPack();
  engine.save();
  last = `play:${value}`;
}

// —— blockListenCallback / blockPlayCallback ————————————————————————————

function live(row) {
  return row.crab && crabs.includes(row.crab) && !row.crab.sprite.destroyed;
}

function onListen(engine, row) {
  engine.stopCrabHeadphoneBleed?.();
  const heard = crabHearBlock(row.memory, row.block, now());
  lastOutcome = heard.outcome;
  // G1245: Tunes for Crabs counts every tune a crab hears (the quest system routes the counter).
  engine.achievement?.(CRAB_TUNES_COUNTER, 1);
  if (heard.achievement) engine.grantAchievement(heard.achievement);
  // npc_crab.js blockListenCallback 465 / 482+495 / 495 / 509: animal_love
  // +1 a repeat, +8 Make a Crab Happy, +3 a known tune, +5 a new one (G143).
  const featPoints = { repeat: 1, happy: 8, liked: 3, fresh: 5 }[heard.outcome] || 0;
  if (featPoints) engine.featsIncrement?.('animal_love', featPoints);
  if (live(row)) setClip(row.crab, heard.state);
  pending.push({ ...row, at: now() + heard.delaySec * 1000, kind: 'settle', heard });
  engine.save();
  last = `heard:${heard.outcome}`;
}

/**
 * W316: a crab's big gift is once a game day for each crab. Asked as the tune is chosen (a player may walk off
 * while it plays). This page's own count comes first; online the server keeps one too (objects_creatures.go
 * crabGift), so another device or an older save is no second gift. The answer's word: 'given' (had it today:
 * nothing is paid), 'asked' (the server's is on its way) or '' (pay it: solo, a server from before this, or
 * its yes). Null when this tune is not the crab's favorite.
 */
function askGift(engine, crab, block) {
  if (crabHearBlock(normalizeCrabMemory(crab.memory), block, now()).outcome !== 'happy') return null;
  const gift = { word: hadGiftToday(crab.memory, dayKey()) ? 'given' : 'asked' };
  if (gift.word === 'given') return gift;
  const asked = engine.query?.('sharedCrabGift', crab.target, (code) => { gift.word = code === 'daily_limit' ? 'given' : ''; }, engine);
  if (!asked) gift.word = '';
  return gift;
}

function onSettle(engine, row) {
  if (row.gift?.word === 'asked' && now() < row.at + GIFT_WAIT_MS) {
    pending.push(row);
    return;
  }
  if (row.gift?.word === 'given') row.heard = withoutGift(row.heard);
  if (row.heard.outcome === 'happy') giftToday(row.memory, dayKey());
  const pc = engine.pc;
  const inv = engine.inv;
  // Multiplayer keeps the source rule: a repeated tune costs the block (Austin 2026-10-26, G196).
  const settled = crabSettle(row.heard, { crabStateOfMind: engine.hasBuff(CRAB_STATE_OF_MIND), keepRepeatedBlock: keepsRepeatedBlock(engine.mode) });
  const effects = { items: {} };
  if (countItem(inv, CRABPHONES) > 0) {
    removeItem(inv, CRABPHONES, 1);
    effects.items[CRAB_ITEMS[CRABPHONES].label] = -1;
  }
  if (settled.moodLoss) {
    const before = pc.mood || 0;
    // npc_crab.js 527: metabolics_lose_mood(20) (G300: nothing while dead).
    loseMood(pc, settled.moodLoss);
    effects.mood = (pc.mood || 0) - before;
  }
  let broke = '';
  if (settled.destroyBlock && countItem(inv, settled.destroyBlock) > 0) {
    removeItem(inv, settled.destroyBlock, 1);
    broke = MUSICBLOCK_CATALOG[settled.destroyBlock]?.label || settled.destroyBlock;
    effects.items[broke] = -1;
  }
  const r = settled.rewards;
  // G227: rewards go through metabolics_add_mood / _energy, refused while dead
  // or (energy) Super Pooped (inc_metabolics.js 40-53, 79-86; js/metabolics.js).
  if (r.mood > 0) effects.mood = (effects.mood || 0) + gainMetabolic(pc, 'mood', r.mood);
  if (r.energy > 0) effects.energy = gainMetabolic(pc, 'energy', r.energy);
  // stats_add_xp(xp, false): the mood bonus applies.
  if (r.xp) effects.xp = grantMoodXp(pc, r.xp);
  if (r.currants) {
    pc.currants = (pc.currants || 0) + r.currants;
    noteCurrants(pc, r.currants, 'find', { l: 'Music for crabs' });
    effects.items.currants = r.currants;
  }
  lastOutcome = row.heard.outcome;
  if (live(row)) {
    setClip(row.crab, row.heard.settleState);
    // npc_crab.js 535-548: sendBubble(reply, 4000, pc, rewards), the mood, energy, iMG and currants that landed.
    engine.say(row.crab.target, row.heard.reply, CRAB_REPLY_MS, {
      exact: true,
      slugs: slugsFromEffects({ mood: effects.mood, energy: effects.energy, xp: effects.xp, currants: r.currants }),
    });
    // Hold the settle pose (like_off / dislike_off) online so walkShared does not overwrite it on the next tick.
    row.crab.reactUntil = now() + CRAB_RESUME_MS;
    resume(row.crab, CRAB_RESUME_MS);
  }
  engine.pushActivity({ base: `The Crab: "${row.heard.reply}"`, effects });
  if (broke) {
    const text = CRAB_BROKE.text.replace('{block}', broke);
    engine.pushActivity(text);
    engine.prompt?.({ modal: true, title: CRAB_BROKE.title, text, choices: [{ label: 'OK', value: 'ok' }] });
  }
  engine.updateHud();
  engine.refreshPack();
  engine.save();
  last = `settled:${row.heard.outcome}`;
  // G1245: then, to a home owner without it, the crab offers Tunes for Crabs.
  if (radioQuestCard(engine)) pending.push({ ...row, at: now() + CRAB_REPLY_MS, kind: 'offer' });
}

/* ------------------------------------------------------------------ G1245: Tunes for Crabs */

function radioQuestCtx(engine) {
  return { level: engine.pc?.level, xp: engine.pc?.xp, skills: engine.learnedSkills, achievements: engine.unlockedAchievements, inv: engine.inv, pc: engine.pc, hub: engine.street?.hubId || '', now: Date.now() };
}

/** The crab's offer card for Tunes for Crabs, when this player may take it now (a home of their own, not taken yet). */
function radioQuestCard(engine) {
  if (!engine.questState || engine.homeOwned?.() !== true) return null;
  return npcQuestOffers(engine.questState, CRAB_CLASS, engine.pc, radioQuestCtx(engine)).offered.find((c) => c.classTsid === RADIO_QUEST_ID) || null;
}

let radioOfferOpen = false;

function offerRadioQuest(engine) {
  const card = radioOfferOpen ? null : radioQuestCard(engine);
  if (!card || typeof engine.offerQuestDialogue !== 'function') return;
  radioOfferOpen = true;
  last = 'radio-offer';
  const finish = (accepted) => {
    if (!radioOfferOpen) return;
    radioOfferOpen = false;
    if (!accepted) {
      // An NPC's offer declined records nothing: the crab asks again another time (quest-offers declineOffer).
      last = 'radio-offer:later';
      publish(engine);
      return;
    }
    const result = acceptOffer(engine.questState, RADIO_QUEST_ID, radioQuestCtx(engine));
    if (!result.ok) return;
    engine.pushActivity(`New quest: ${card.def.title}`);
    // The tune it just heard counts.
    engine.achievement?.(CRAB_TUNES_COUNTER, 1);
    engine.updateHud?.();
    engine.save();
    last = 'radio-offer:accepted';
    publish(engine);
  };
  engine.offerQuestDialogue({
    title: card.def.title,
    kicker: CRAB_COPY.label,
    beats: card.beats,
    acceptLabel: card.acceptLabel,
    declineLabel: card.declineLabel,
    onAccept: () => finish(true),
    onDecline: () => finish(false),
  });
  if (String(engine.param?.('crabautoplay') || '').split(',').includes('radioquest')) setTimeout(() => engine.acceptOpenOffer?.(), 600);
}

function runPending(engine) {
  if (!pending.length) return;
  const t = now();
  const due = pending.filter((row) => row.at <= t);
  if (!due.length) return;
  pending = pending.filter((row) => row.at > t);
  for (const row of due) {
    if (row.kind === 'offer') offerRadioQuest(engine);
    else (row.kind === 'listen' ? onListen : onSettle)(engine, row);
  }
}

// —— Verbs ——————————————————————————————————————————————————————————————

/**
 * G1311 (Austin's ruling 2026-11-25): the line a street Crab the server holds refuses with while
 * the street is not live ("Reconnecting...", or "You need to be online to do that."), else null.
 */
function offlineFor(engine, crab) {
  return engine.query?.('sharedWalkerOffline', crab.target, engine) || null;
}

function runCrabVerb(engine, crab, verb) {
  const result = crabVerb(crab.memory, verb, dayKey());
  if (!result) return;
  const pc = engine.pc;
  const effects = { items: {} };
  // G227: a rise asks the metabolic gate (dead, Super Pooped).
  // G300: and a fall goes through metabolics_lose_* (npc_crab.js 237, 250, 296
  // lose_energy; 340, 384 the pinch's lose_mood).
  const mood = shiftMetabolic(pc, 'mood', result.mood);
  if (mood) effects.mood = mood;
  const energy = shiftMetabolic(pc, 'energy', result.energy);
  if (energy) effects.energy = energy;
  for (const [id, n] of Object.entries(result.items)) {
    addItem(engine.inv, id, n);
    effects.items[CRAB_ITEMS[id]?.label || id] = n;
  }
  // onInteractionStarting -> onWaitStart stops it; onWaitEnd walks on after 1.5 s.
  stopMoving(crab, CRAB_WALK.menuWaitMs);
  if (result.state) {
    setClip(crab, result.state);
    crab.reactUntil = now() + CRAB_WALK.menuWaitMs;
  }
  engine.pushActivity({ base: crabVerbMessage(result), effects });
  // Online the street sees it, and the server holds the Crab for everyone (its menu wait).
  if (crab.sprite._walkerPath) engine.query?.('sharedWalkerVerb', crab.target, verb, engine);
  // npc_crab.js 227-231 hug, 309-313 flatter, 353-357 pinch, 395-399 insult:
  // animal_love +1, once per crab (one crab per street) per player (G143).
  if (!result.failed) engine.featsIncrement?.('animal_love', 1, { cap: { key: `crab:${engine.streetTsid}:${verb}`, max: 1 } });
  engine.updateHud();
  engine.refreshPack();
  engine.save();
  last = `${verb}:${result.failed ? 'failed' : 'ok'}`;
}

// —— Ticks ———————————————————————————————————————————————————————————————

function tickCrabs(engine, dtMs) {
  const t = now();
  const p = engine.player;
  for (const crab of crabs) {
    if (crab.sprite.destroyed) continue;
    if (crab.wantClip && loader.ready(SHEETS[crab.wantClip])) setClip(crab, crab.wantClip);
    const shared = crab.sprite._walkerPath?.();
    if (shared) walkShared(engine, crab, shared, Math.min(dtMs, 100));
    else if (crab.mode === 'walk') walk(engine, crab, Math.min(dtMs, 100));
    else if (crab.mode === 'idle' && t >= crab.waitUntil) startMoving(engine, crab);
    if (talk || !p || crab.mode === 'busy' || engine.busy()) continue;
    if (!inCrabHitBox({ x: crab.sprite.x, y: crab.sprite.y }, p)) continue;
    if (pending.some((row) => row.crab === crab)) continue;
    // G1311: no call-out for a tune while the street is not live (its rewards would land here only).
    if (offlineFor(engine, crab)) continue;
    const want = crabWantsMusic(crab.memory, { inv: engine.inv, dayKey: dayKey(), offering: false });
    // The Guide's recordings (?guide=1): a crab that asks by itself would stand over the window being shown.
    if (want.ok && !globalThis.groddleGuide) openOffer(engine, crab);
  }
  if (talk && t >= talk.timeoutAt) {
    // timeoutRequest: ignoreToday, conversation_cancel, startMoving.
    const crab = talk.crab;
    ignoreToday(crab.memory, dayKey());
    closeTalk(engine);
    startMoving(engine, crab);
    engine.save();
    last = 'timeout';
  } else if (talk && p && !inCrabTalkReach({ x: talk.crab.sprite.x, y: talk.crab.sprite.y }, p)) {
    // #1041 (Austin 2026-12-06): walking out of the crab's reach closes its bubble, as the timeout
    // does (the offer quiets it for the day, as walking off the street does; a half-picked tune
    // just ends, and it may ask again when you come back).
    const crab = talk.crab;
    if (talk.step === 'offer') ignoreToday(crab.memory, dayKey());
    closeTalk(engine);
    startMoving(engine, crab);
    engine.save();
    last = 'walked-away';
  } else if (talk) placeTalk(engine);
}

/** A save closed mid-listen keeps the borrowed headphones; give them back. */
function returnStrayCrabphones(engine) {
  if (strayChecked || !engine.inv) return;
  strayChecked = true;
  const n = countItem(engine.inv, CRABPHONES);
  if (n > 0 && !pending.length) {
    removeItem(engine.inv, CRABPHONES, n);
    engine.refreshPack();
  }
}

// —— QA ———————————————————————————————————————————————————————————————

function seedMemory(crab, n) {
  const ids = Object.keys(MUSICBLOCK_CATALOG).slice(0, Math.max(0, Math.min(27, n)));
  const base = now() - ids.length * 60_000;
  crab.memory.blocksPlayed = {};
  ids.forEach((id, i) => {
    crab.memory.blocksPlayed[id] = base + i * 60_000;
  });
  crab.memory.played = null;
  crab.memory.ignored = null;
}

function pickBlock(crab, which, inv) {
  const owned = musicblocksInPack(inv).map((b) => b.classTsid);
  if (MUSICBLOCK_CATALOG[which]) return which;
  const heard = Object.entries(crab.memory.blocksPlayed).filter(([id]) => owned.includes(id)).sort((a, b) => a[1] - b[1]);
  if (which === 'oldest') return heard[0]?.[0] || owned[0];
  if (which === 'newest') return heard[heard.length - 1]?.[0] || owned[0];
  return owned[0];
}

function setupDemo(engine) {
  const demo = engine.param('crabdemo');
  if (demo && !demoUsed) {
    demoUsed = true;
    const p = engine.player;
    if (p && !crabs.length) spawn(engine, 'demo', { x: p.x + 260, y: p.y });
    const blocks = engine.param('crabblocks');
    if (blocks) {
      ensureMusicblockItems();
      const ids = Object.keys(MUSICBLOCK_CATALOG);
      const n = blocks === 'all' ? ids.length : Math.max(0, Math.min(ids.length, Number(blocks) || 0));
      for (const id of ids.slice(0, n)) if (countItem(engine.inv, id) < 1) addItem(engine.inv, id, 1);
      engine.refreshPack();
    }
    const seed = Number(engine.param('crabseed'));
    if (crabs[0] && Number.isFinite(seed) && seed > 0) seedMemory(crabs[0], seed);
    if (engine.param('crabsom') === '1') engine.applyBuff(CRAB_STATE_OF_MIND);
    holdClips = engine.param('crabautoplay')?.split(',').includes('hold') || false;
  }
  const auto = engine.param('crabautoplay');
  if (!auto || !crabs.length) return;
  const crab = crabs[0];
  const steps = auto.split(',');
  const wait = Math.max(0, Number(engine.param('crabwait')) || 2500);
  let at = wait;
  const later = (fn, gap = 900) => {
    setTimeout(() => {
      fn();
      publish(engine);
    }, at);
    at += gap;
  };
  for (const step of steps) {
    if (step === 'goto') {
      later(() => {
        crab.mode = 'idle';
        crab.waitUntil = Infinity;
        // Stand on the crab's own floor, beside it where the floor goes on (a floor
        // for the avatar: the pc rule, not the item rule the crab walks by).
        const feet = crab.sprite.y - FEET_PAD * CRAB_SCALE;
        const dx = [140, -140, 70, -70, 0].find((d) => walkSurfaceY(engine.platforms, crab.sprite.x + d, feet, { up: 24, down: 24 }, isStandable) != null) ?? 0;
        engine.player.x = crab.sprite.x + dx;
        engine.player.y = (walkSurfaceY(engine.platforms, crab.sprite.x + dx, feet, { up: 24, down: 24 }, isStandable) ?? feet) - 4;
        engine.player.vx = 0;
        engine.player.vy = 0;
      }, 1500);
    } else if (step.startsWith('play')) {
      const which = step.split(':')[1] || 'first';
      later(() => {
        if (talk?.step === 'offer') answer(engine, 'play-music-yes');
      }, 900);
      later(() => {
        if (talk?.step === 'pick') answer(engine, pickBlock(crab, which, engine.inv));
      }, 900);
    } else if (step === 'nevermind') {
      later(() => talk && answer(engine, 'play-music-no'));
    } else if (['flatter', 'hug', 'insult', 'pinch'].includes(step)) {
      later(() => runCrabVerb(engine, crab, step), 1200);
    } else if (step === 'drink') {
      later(() => engine.usePackItem(CRABATO_JUICE), 1200);
    }
  }
}

function publish(engine) {
  engine.setData('crabs', String(crabs.length));
  engine.setData('crabLast', last);
  engine.setData('crabClip', crabs[0]?.clip || '');
  engine.setData('crabOutcome', lastOutcome);
  engine.setData('crabMemory', String(crabs[0] ? Object.keys(crabs[0].memory.blocksPlayed).length : 0));
  const c = crabs[0]?.sprite;
  const p = engine.player;
  engine.setData('crabPos', c && p ? `${Math.round(c.x)},${Math.round(c.y)} player ${Math.round(p.x)},${Math.round(p.y)}` : '');
}

export const crabsFeature = {
  id: CRAB_FEATURE_ID,

  init(engine) {
    loader = createSheetLoader(engine.PIXI);
    for (const [id, meta] of Object.entries(CRAB_ITEMS)) ensureItem(id, meta);
    registerItemUse(CRABATO_JUICE, CRABATO_JUICE_USE, { label: CRAB_ITEMS[CRABATO_JUICE].label });
    publish(engine);
  },

  placementGroups(population, street) {
    return crabPlacementGroups(street?.tsid);
  },

  onStreetEnter(street, engine) {
    generation += 1;
    const mine = generation;
    const groups = crabPlacementGroups(engine.streetTsid);
    const demo = engine.param('crabdemo');
    if (!groups.length && !(demo && !demoUsed)) return;
    loader.loadAll(Object.values(SHEETS)).then(() => {
      if (mine !== generation) return;
      const points = engine.placement(CRAB_PLACEMENT_KEY);
      points.forEach((p, i) => spawn(engine, String(i), p));
      setupDemo(engine);
      publish(engine);
    });
  },

  onStreetClear(engine) {
    generation += 1;
    engine?.stopCrabHeadphoneBleed?.();
    if (talk) {
      // Walking off mid-call-out: timeoutRequest would have quieted it for the day.
      if (talk.step === 'offer') ignoreToday(talk.crab.memory, dayKey());
      closeTalk(engine);
    }
    crabs = [];
  },

  onTick(dtMs, t, engine) {
    returnStrayCrabphones(engine);
    runPending(engine);
    if (crabs.length) tickCrabs(engine, dtMs);
    publish(engine);
  },

  /** crabato_juice.js verbs.drink: buffs_apply('crab_state_of_mind') restarts the buff. */
  onEvent(counter, amount, engine) {
    if (counter !== `${CRABATO_JUICE}:drink`) return;
    if (engine.hasBuff(CRAB_STATE_OF_MIND)) engine.removeBuff(CRAB_STATE_OF_MIND);
    engine.applyBuff(CRAB_STATE_OF_MIND);
    last = 'crab-state-of-mind';
  },

  /*
   * G230 (Austin 2026-10-28): Enter while the call-out is up does what the client's
   * did. npc_crab.js onPlayerCollision 737 opens it with dont_take_focus, and the
   * client's ChoicesDialog then never takes the keys (ChoicesDialog.as
   * _actuallyPresent 527-543: mouse only, no requestFocus), so Enter still reached
   * LocationInputHandler.as enterKeyHandler 193-207 -> _beginInteractionAfterEnterKey
   * 209-237: startInteractionWith the crab (its verb menu, beside the bubble) or the
   * disambiguator when several things are in reach. So the crab holds no Enter
   * (no holdsEnter): Enter opens its menu as anywhere else, and the call-out stays up.
   */

  verbsFor(target, engine) {
    const crab = crabs.find((c) => c.target === target);
    if (!crab) return [];
    const offering = Boolean((talk && talk.crab === crab) || pending.some((p) => p.crab === crab));
    return crabVerbs(crab.memory, dayKey(), engine ? { inv: engine.inv, offering } : null);
  },

  runVerb(target, verbId, engine) {
    const crab = crabs.find((c) => c.target === target);
    if (crab && verbId === 'crab_play_tune') {
      const offering = Boolean((talk && talk.crab === crab) || pending.some((p) => p.crab === crab));
      const can = crabCanPlayTune(crab.memory, { inv: engine?.inv, dayKey: dayKey(), offering });
      if (!can.ok) {
        if (can.reason) engine.toast(can.reason, 2200);
        last = 'play_tune:blocked';
      } else {
        if (talk) closeTalk(engine);
        hold(crab);
        setClip(crab, crab.idleClip);
        talk = { crab, step: 'offer', timeoutAt: Infinity };
        openPick(engine);
      }
      publish(engine);
      return true;
    }
    // G1311: a street Crab the server holds is not flattered, hugged, insulted or pinched on this
    // page's own rules while the street is not live (street-objects-feature sharedWalkerOffline).
    const offline = crab ? offlineFor(engine, crab) : null;
    if (offline) {
      engine.toast(offline, 2400);
      last = `${verbId.replace(/^crab_/, '')}:offline`;
    } else if (crab && verbId.startsWith('crab_')) runCrabVerb(engine, crab, verbId.slice(5));
    publish(engine);
    return true;
  },

  /** Online: someone else flattered, hugged, insulted or pinched this street Crab: its reaction here too. */
  walkerVerbSeen(target, verb) {
    const crab = crabs.find((c) => c.target === target);
    if (!crab) return null;
    // npc_crab.js: flatter 305 and hug 226 like_off, pinch 352 dislike_off; insult (364-404) sets no state.
    if (verb === 'flatter' || verb === 'hug') setClip(crab, 'like_off');
    else if (verb === 'pinch') setClip(crab, 'dislike_off');
    crab.reactUntil = now() + CRAB_WALK.menuWaitMs;
    last = `${verb}:seen`;
    return true;
  },

  /** QA / tests. */
  _state() {
    return {
      crabs: crabs.map((c) => ({ key: c.key, x: c.sprite.x, y: c.sprite.y, clip: c.clip, mode: c.mode, memory: c.memory })),
      pending: pending.map((row) => ({ kind: row.kind, block: row.block, at: row.at })),
      talk: talk ? talk.step : null,
      last,
      lastOutcome,
    };
  },
};
