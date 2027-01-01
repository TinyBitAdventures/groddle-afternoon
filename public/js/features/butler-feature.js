/**
 * The Butler on the home street (rules and copy in js/butler.js).
 *
 * Source: items/bag_butler.js (+ include/butler_*.js), items/butler_box.js,
 * players/inc_butler.js, locations/home.js. See js/butler.js for the map.
 *
 * What the solo Butler does:
 *  - Arrives as a "Special One-Time Delivery" box on the home street once you
 *    own a home and are level 3. Read label (four beats), Open: a puff, the
 *    Butler 750 ms later where the box stood (randomized part by part),
 *    and two seconds later "Thank you. I am very happy to be here with you".
 *  - Stands at its post, 660 right of the house (target_loc's default, the
 *    source's; PORCH: no longer by the door), strolls up to 300 px either side
 *    (walk4, the walk chooseWalk always picks), idles (idle1-4), steps back
 *    when you walk into it, waves when you come within 550 px, acknowledges
 *    you at 250 px, and walks back to its post 15 s after your last command.
 *  - Turns round instead of flipping when it looks at you with its back to
 *    you (lookAtPlayer: turnBack, held; 1.5 s later facePlayer: turnFront):
 *    while you stand near it, when you leave its near hit box, and after it
 *    steps back.
 *  - Greets you when you come home (bow, "Welcome home." and how long you were
 *    away), then says what it holds and whether you have mail.
 *  - Holds what neighbours leave when they drop by (Visiting Stone opt-in):
 *    the gift as a package, the line as a message; "packages" / "messages"
 *    hand them over one at a time with the source lines.
 *  - Verbs: talk to (How can I be of service?: mailbox, messages, packages,
 *    a joke, teach a greeting or an idle line), chat (the click responses,
 *    annoyed when poked), mailbox, packages / messages, who visited?, give (a
 *    gift for visitors), name, customize (the Customizer: eight parts), set post, dance
 *    (faster, then it falls over), jump, zombie, muffle / dispense butlerly
 *    wisdom (hints), zip it / chatter (idle chatter, with the Tower line).
 *  - Offers Join the Club from 30128 iMG when you walk into its far hit box
 *    (without a Butler the Magic Rock still does).
 *  - Hears about the club: back from Join the Club's painting, the quest
 *    turns in when you come within 550 px of the Butler at home (doQuests;
 *    quest-rooms/clubhouse.js world hook via butlerApi.questReady/hearQuest).
 *  - Rook alerts (G799, butler_hints.js getRookNotification): with a Rook
 *    attacking a street (the rook feature's rookAttacksUnderWay), the owner
 *    above level 4 who comes near hears where, once an attack (js/butler.js
 *    rookAlert).
 *  - Ur-days (js/ur-birthday.js, butler_convos.js doConvo): on its owner's
 *    Ur-day the owner who comes near hears happyBirthday0-2 a line at a time
 *    (once a game day, st.birthdayDay), before any hint; online its hints also
 *    name a buddy whose Ur-day it is (the buddies feature's buddyUrDays).
 *  - Hi signs (butler_emotes.js): its sign is saved here (st.hi); the far
 *    hit box calls hiHooks.far and butlerApi.hi* serve
 *    js/features/hi-signs-feature.js, which runs the flow.
 *
 * QA (with ?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=home):
 *   &butlerdemo=1        a Butler at its post (&butlerlook=v10|v11|v22|v12|random
 *                        with &butlerseed=N, &butlerparts=skull:skull3,face:face5,...;
 *                        &butlerart=oga keeps the recovered 1x sheets,
 *                        &butleraway=<game days> since your last visit)
 *   &butlerdemo=box      the delivery box (no level check)
 *   &butlerdemo=parcel   a Butler holding Dorrit's drop-by package and note
 *   &butlerdemo=owned    own a Butler without going home (Visiting Stone QA:
 *                        &homedemo=owned&stonedemo=1&stoneautoplay=optin)
 *   &butlerautoplay=greet|parcel|parceldone|rename|look|customize|discard|
 *                   offer|offeraccept|box|talk|joke|dance|
 *                   hint|rook (G799: the Rook alert, an attack under way needed)|tower|gift|visitors|mailbox|
 *                   birthday (the Ur-day wishes now: &butlerborn=<ms when made>, else today a game year ago)|
 *                   turn (back to you, then lookAtPlayer: turnBack, turnFront)|
 *                   walk (220 px right on walk4 and back)
 *   &butlerhint=<id>     the next hint is that one, if its conditions hold
 *                        (butlerautoplay=hint): house_command needs
 *                        &housevisits=11, tower_command &towervisits=11
 *                        (the homes-feature / home-tower-feature counters)
 * Join the Club end to end: ?autostart=1&fresh=1&resetgame=1&questoffer=off&
 *   homedemo=owned&butlerdemo=owned&questdemo=join_club&questautoplay=1&questfx=0,
 *   then Home → Teleport home (canvas clubButler=heard, butlerLast=quest:join_club).
 *   look = Customizer steps then Save, customize = holds it open, discard = closes
 *   unsaved; offer / offeraccept lift xp to 30128 and wait for Join the Club.
 * Canvas data: butlerState, butlerName, butlerLook, butlerParts, butlerArt
 *   (rig@3x | oga:<look>), butlerOffer, butlerX, butlerPost,
 *   butlerAnim, butlerMode, butlerDir (left | right; the art faces left), butlerPackages, butlerMessages, butlerGift,
 *   butlerDialog, butlerLast, butlerVisitors, butlerAutoplay.
 */

import { asWritten } from '../html-text.js?v=4835aba1';
import { itemName as nameOfItem } from '../item-names.js?v=02574403';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon, listPackItemSlots, removeItem } from '../inventory.js?v=f2b875a0';
import { keptCopies, keptLeaves, keptWhy } from '../kept-items.js?v=99d9e3d2';
import { TOOL_CONDITION_CATALOG } from '../tools.js?v=b7d8e78e';
import { homeStreetLayout, towerItem } from '../home-cultivation.js?v=4db3a3ac';
import { homesFeature } from './homes-feature.js?v=e8053734';
import { towerApi } from './home-tower-feature.js?v=832c081d';
import { levelInfoForXp } from '../progression.js?v=03407362';
import { frameTexture, sourceFromUrl, textureFromUrl } from '../textures.js?v=11bd5173';
import { NEIGHBOURS, NEIGHBOUR_ITEMS, neighbourById } from '../neighbours.js?v=78497bbd';
import { BUTLER_FEET, BUTLER_RIG_SCALE, ButlerPainter, butlerRigNow, loadButlerRig, paintPortrait, portraitUrl } from '../butler-rig.js?v=6ba5033b';
import { acceptOffer, declineOffer, npcQuestOffers, questStatus } from '../quest-offers.js?v=d30f7df7';
import { getQuestCatalog } from '../content-catalogs.js?v=75bca173';
import { displayTopOf, itemstackOverlayPoint, playSheetOverlay } from '../overlay-art.js?v=41a46319';
import {
  BUTLER,
  butlerPostRx,
  BUTLER_BOX,
  BUTLER_BOX_ART,
  BUTLER_FALLBACK,
  BUTLER_FPS,
  BUTLER_FRAMES,
  BUTLER_INTRO,
  BUTLER_INTRO_REPLY,
  BUTLER_JOKES,
  BUTLER_LEGACY_LOOKS,
  BUTLER_LOOPERS,
  BUTLER_OPTIONS,
  BUTLER_RIG_FRAMES,
  BUTLER_INFO,
  BUTLER_PART_NAMES,
  BUTLER_PART_ORDER,
  BUTLER_SERVICE,
  BUTLER_STRINGS,
  BUTLER_TEACH,
  afterGreetingForOwner,
  boxDue,
  butlerBirthday,
  butlerCounts,
  butlerInfoText,
  butlerName,
  butlerSheetUrl,
  butlerText,
  clickAnim,
  clickResponse,
  createButler,
  fallbackClip,
  butlerLook,
  createButlerState,
  giftOffer,
  giveGiftTo,
  newestVisit,
  hintDue,
  idleChatter,
  leaveButlerInfo,
  nearLevel,
  nextHandover,
  normalizeButlerState,
  ownerGreeting,
  packagesAndMessagesForOwner,
  pickHint,
  rookAlert,
  partIndex,
  pluralize,
  randomButlerParts,
  recordVisitor,
  renameButler,
  retrieveNoneLine,
  retrieveVerbs,
  serializeButlerState,
  setButlerParts,
  setGift,
  stackCopy,
  stepButlerPart,
  takeVisitorDelivery,
  teachButler,
  visitorGiftsReport,
  visitorsReport,
} from '../butler.js?v=ec3aad02';
import { BIRTHDAY_LINES, BIRTHDAY_REPLIES, buddyOnUrDay, ownerImagined } from '../ur-birthday.js?v=87467f5d';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { STREET_INDEX } from '../street-loader.js?v=59ab0eb2';
import { holdMs, longReadMs } from '../read-time.js?v=3151fb1a';
import { createItemPicker } from '../ui/item-picker.js?v=a142da40';
import { countStart } from '../ui/count-chooser.js?v=aa3089ab';
import { registerOwnButlerDrop } from '../butler-drop.js?v=038a39cd';
import { takeDragged } from '../drag-stack.js?v=b537d097';
import { worldPoint } from './world-drop-feature.js?v=ff3ad646';
import { standOnFeet } from '../sprite-feet.js?v=c11b1587';
import { pcLabel } from '../pc-label.js?v=d54da634';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { leavingWire, markLeaving, packPicks, pickKey, receiveWire, takeCopies } from '../copy-picks.js?v=1bbd017b';
import { keptLine } from '../kept-with-you.js?v=62cbfd95';

export const BUTLER_FEATURE_ID = 'butler';
const HOME_STREET_TSID = 'RH_HOME_EXT';
/** The box stands right of the door, inside the house lot (the source drops it at x 50, inc_butler.js 93; the remake keeps it off the doorway). */
const BOX_RX = 300;
/** The butler (bag_butler) is a foreground item; its box (butler_box) a normal one (item-bands.js). */
const Z = Object.freeze({ box: itemZ('butler_box', 9), butler: itemZ('bag_butler', 4) });

let st = createButlerState();
let view = null; // { box, butler }
let dialog = null;
let dialogState = null;
let lastTsid = null;
let lastMsg = '';
let publishAt = 0;
let pendingOpenAt = 0;
let pendingOpenX = 0;
let introAt = 0;
let greetTimers = [];
let demo = null;
let autoplay = null;
let frameCache = new Map();
let visitsAllowed = () => false;
let canOptInFn = () => false;
const rt = {
  x: 0,
  dir: 'left', // the art faces left
  mode: 'idle', // idle | walk | attending | dance | step | interacting
  walkTo: null,
  walkClip: 'walk4',
  idleUntil: 0,
  modeUntil: 0,
  lastCommandAt: 0,
  lastTickSec: 0,
  lastSpeakAt: 0,
  /** G899: when the line now up ends (performance.now), so a step-away remark does not cut a long hint short. */
  speakUntil: 0,
  clicks: [],
  near: false,
  far: false,
  stepAt: 0,
  danceFaster: 0,
  faceAt: 0, // facePlayer timer after a turnBack (lookAtPlayer)
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function now() {
  return Date.now();
}

/**
 * G231: the Butler's world-x runtime (x, walkTo, faceX) moved `dx` after a
 * left street expansion. x 0 means "not placed yet" (spawnView puts him at
 * his post). Pure; true when it applied.
 */
export function shiftButlerRuntime(r, room, dx) {
  if (!r || room !== 'street' || !dx) return false;
  if (r.x) r.x += dx;
  if (r.walkTo != null) r.walkTo += dx;
  if (r.faceX) r.faceX += dx;
  return true;
}

function currentRoom(engine) {
  const ctx = engine.homeContext?.();
  if (!ctx?.inHome) return null;
  return engine.streetTsid === HOME_STREET_TSID ? 'street' : null;
}

function layout() {
  const cult = homesFeature._state?.()?.cult;
  return homeStreetLayout(cult || {});
}

function houseX() {
  return layout().houseX;
}

/** The post in world x: set post's, else target_loc's 660 right of the house (butlerPostRx). */
function postX() {
  const l = layout();
  return Math.max(BUTLER.WANDER_EDGE, Math.min(l.width - BUTLER.WANDER_EDGE, l.houseX + butlerPostRx(st.post)));
}

function itemName(cls, n = 1) {
  const meta = ITEM_CATALOG[cls] || NEIGHBOUR_ITEMS[cls] || {};
  const single = meta.label || nameOfItem(cls);
  const many = meta.namePlural || nameOfItem(cls, 2);
  return pluralize(n, single, many);
}

function stackMax(cls) {
  return Number(ITEM_CATALOG[cls]?.stackMax) || 999;
}

function level(engine) {
  return Math.max(1, Math.floor(Number(engine.pc?.level) || 1));
}

function hasTower() {
  return Boolean(towerItem(homesFeature._state?.()?.cult || {}));
}

function say(engine, text, ms = 3000, { activity = false } = {}) {
  if (!text) return;
  lastMsg = text;
  rt.lastSpeakAt = performance.now();
  const holdFor = longReadMs(text, ms);
  rt.speakUntil = rt.lastSpeakAt + holdFor;
  // G899 (#430): a Butler line stays up its reading time past the 10 s cap (a 54 word hint got
  // 10 s), given as exact so js/read-time.js bubbleMs does not cap it again.
  if (view?.butler?.target) engine.say?.(view.butler.target, text, holdFor, { exact: true });
  if (activity) {
    // sendBubbleAndChat (items/bag_butler.js): the line also goes into Local chat (npc_local_chat).
    // engine.chatLine: Local online, the Activity log solo (social-drawer localLine); Classic's Local
    // dock fades, so the Activity log keeps it there too.
    const name = butlerName(st);
    if (typeof engine.chatLine === 'function') {
      engine.chatLine(name, text);
      if (!engine.social) engine.pushActivity?.(`${name}: ${text}`);
    } else {
      engine.pushActivity?.(`${name}: ${text}`);
    }
  }
  publish(engine, true);
}

function command() {
  rt.lastCommandAt = performance.now();
}

// ---------------------------------------------------------------------------
// Art
// ---------------------------------------------------------------------------

/**
 * The Butler is painted part by part from bag_butler.swf (js/butler-rig.js)
 * into one 3x canvas, repainted when its frame changes. Until the rig has
 * loaded (or if it fails) the nearest OGA whole-butler sheet stands in.
 */
let rigArt = null; // { painter, source, texture }
let rigLoad = null;

function ensureRigArt(engine) {
  // QA: &butlerart=oga keeps the recovered 1x sheets (sharpness comparison).
  if (String(engine.param?.('butlerart') || '') === 'oga') return null;
  const rig = butlerRigNow();
  if (!rig || typeof document === 'undefined') return null;
  if (!rigArt) {
    const { PIXI } = engine;
    const painter = new ButlerPainter(rig, st.parts, BUTLER_RIG_SCALE);
    const source = new PIXI.CanvasSource({ resource: painter.canvas, resolution: BUTLER_RIG_SCALE, scaleMode: 'linear', autoGarbageCollect: true });
    rigArt = { painter, source, texture: new PIXI.Texture({ source }) };
  }
  return rigArt;
}

/** Start loading the rig; respawn the stand-in Butler on the rig when it arrives. */
function warmRig(engine) {
  if (rigLoad || typeof fetch === 'undefined') return;
  rigLoad = loadButlerRig().then(() => {
    if (view?.butler && !view.butler.rig && !view.butler.container.destroyed) respawnButler(engine);
    publish(engine, true);
  }).catch(() => { rigLoad = 'failed'; });
}

function clipFrames(engine, want) {
  // The fallback sheets: Look 1's idle0 and walk4 stand in for every clip (BUTLER_FALLBACK).
  const look = butlerLook(BUTLER_FALLBACK.look);
  const clip = fallbackClip(want);
  const key = `${look.id}:${clip}`;
  if (frameCache.has(key)) return frameCache.get(key);
  const { PIXI } = engine;
  const base = sourceFromUrl(butlerSheetUrl(look.id, clip));
  const cols = look.cols[clip] || 1;
  const list = [];
  for (let i = 0; i < (BUTLER_FRAMES[clip] || 1); i += 1) {
    list.push(frameTexture(base, new PIXI.Rectangle((i % cols) * look.cell.w, Math.floor(i / cols) * look.cell.h, look.cell.w, look.cell.h)));
  }
  frameCache.set(key, list);
  return list;
}

/** Paint the rig Butler's current frame (no-op when it has not moved on). */
function drawRig(v) {
  if (!v?.rig || !rigArt) return;
  if (rigArt.painter.draw(v.clip, Math.floor(v.rig.t))) rigArt.source.update();
}

/**
 * Report 174: the Butler's click box is its pose's own (the rig's box for the clip, feet at
 * BUTLER_FEET), not the canvas that fits every pose (dance, fall, jump: about 175 by 173 px). A
 * click picks the smallest box under it (game.js pickInteractableAt), so the whole canvas lost to
 * the house door's 92 by 150 and the Butler could not be clicked in the doorway. Centred on the
 * feet (the art turns round, game.js spriteWorldHitBox anchors 0.5, 1).
 */
export function butlerHitSize(rig, clip) {
  const b = rig?.box?.[clip] || rig?.box?.idle0;
  if (!b) return null;
  return { w: Math.max(Math.abs(b[0]), Math.abs(b[2])) * 2, h: Math.max(1, BUTLER_FEET.y - b[1]) };
}

function fitHitBox(v, clip) {
  const size = v?.rig ? butlerHitSize(butlerRigNow(), clip) : null;
  if (!size || !v.container || v.container.destroyed) return;
  v.container._worldHitW = size.w;
  v.container._worldHitH = size.h;
}

function setClip(engine, clip, { loop = BUTLER_LOOPERS.includes(clip), then = null } = {}) {
  const v = view?.butler;
  if (!v || v.anim.destroyed) return;
  v.clip = clip;
  fitHitBox(v, clip);
  const done = loop ? null : () => {
    if (then) then();
    else restClip(engine);
  };
  if (v.rig) {
    v.rig.t = 0;
    v.rig.loop = loop;
    v.rig.count = rigArt.painter.frames(clip);
    v.rig.done = done;
    drawRig(v);
  } else {
    const frames = clipFrames(engine, clip);
    const length = BUTLER_FRAMES[clip] || BUTLER_RIG_FRAMES[clip] || 1;
    v.anim.textures = frames;
    v.anim.loop = loop;
    // A stand-in shorter than the clip holds for the clip's own length (one-offs end on time).
    v.anim.animationSpeed = (BUTLER_FPS / 60) * (loop ? 1 : frames.length / length);
    v.anim.onComplete = loop ? null : () => {
      v.anim.onComplete = null;
      done();
    };
    if (length > 1) v.anim.gotoAndPlay(0);
    else v.anim.gotoAndStop(0);
  }
  if (clip === 'idle2' && idle2Croaks()) engine.playSound?.('BUTLER_DOLL_IDLE_2', { volume: BUTLER_IDLE2_SOUND.volume });
  if (clip === 'fall') engine.playSound?.('BUTLER_DOLL_FALL', { volume: 0.6 });
  publish(engine, true);
}

/**
 * The idle2 arm-drop croak (#816, Austin 2026-11-29: "quiet"). bag_butler.js 5210-5212 announced
 * BUTLER_DOLL_IDLE_2 on every idle2 at full volume; ours plays it on half of the idle2s, at half the
 * old 0.5 volume. The arm drop itself still plays every time. The recording is archive.org's unused
 * Tiny Speck take (tools/sound/archiveorg-sfx-map.json, butler-idle.mp3).
 */
export const BUTLER_IDLE2_SOUND = Object.freeze({ volume: 0.25, chance: 0.5 });

/** Whether this idle2 croaks (one roll per idle2). */
export function idle2Croaks(roll = Math.random()) {
  return roll < BUTLER_IDLE2_SOUND.chance;
}

/** Step the rig Butler's clip at the SWF's 30 fps. */
function stepRig(v, dtMs) {
  const r = v?.rig;
  if (!r) return;
  if (r.count > 1) {
    r.t += (dtMs / 1000) * BUTLER_FPS;
    if (r.t >= r.count) {
      if (r.loop) r.t %= r.count;
      else {
        r.t = r.count - 1;
        const done = r.done;
        r.done = null;
        drawRig(v);
        done?.();
        return;
      }
    }
  }
  drawRig(v);
}

/** The clip for what the Butler is doing now (endAnim → idle0, or the walk). */
function restClip(engine) {
  if (rt.mode === 'walk' || rt.mode === 'step') setClip(engine, rt.mode === 'step' ? 'stepBack' : rt.walkClip);
  else if (rt.mode === 'dance') setClip(engine, 'dance');
  else setClip(engine, 'idle0');
}

/** reactionAllowed: free to react (not mid one-off clip, not busy). */
function reactionAllowed() {
  const v = view?.butler;
  if (!v) return false;
  if (!['idle', 'attending'].includes(rt.mode)) return false;
  return v.clip === 'idle0' || v.clip === 'walk4' || v.clip === 'walk3';
}

function oneOff(engine, clip, then) {
  setClip(engine, clip, { loop: false, then });
}

function faceX(x) {
  rt.dir = x < rt.x ? 'left' : 'right';
}

/**
 * lookAtPlayer (bag_butler.js 2971-3020): with its back to the player it plays
 * turnBack and keeps it (playAnim sets no endAnim for turnBack, 2337), then
 * facePlayer 1.5 s later. Facing the player already, nothing. The art faces left.
 */
function lookAtPlayer(engine, p) {
  if (!p || !reactionAllowed()) return false;
  const away = p.x < rt.x ? rt.dir === 'right' : rt.dir === 'left';
  if (!away) return false;
  oneOff(engine, 'turnBack', () => {});
  rt.faceAt = performance.now() + BUTLER.FACE_DELAY_MS;
  rt.faceX = p.x;
  return true;
}

/** facePlayer (2183-2193): face the player; out of a held turnBack, turnFront (then idle0). */
function facePlayer(engine, x) {
  faceX(x);
  if (view?.butler?.clip === 'turnBack') oneOff(engine, 'turnFront');
}

function spawnBox(engine) {
  const { PIXI } = engine;
  const spr = new PIXI.Sprite(textureFromUrl(BUTLER_BOX_ART));
  standOnFeet(spr);
  spr.x = houseX() + BOX_RX;
  spr.y = engine.groundY;
  spr.zIndex = Z.box;
  engine.entityLayer.addChild(spr);
  const target = engine.register({
    classId: BUTLER_BOX.CLASS,
    featureId: BUTLER_FEATURE_ID,
    label: BUTLER_BOX.label,
    subtitle: st.boxRead ? 'Open me!' : BUTLER_BOX.description,
    sprite: spr,
    state: {},
  });
  return { sprite: spr, target };
}

function subtitle() {
  const c = butlerCounts(st);
  const bits = [];
  if (c.packages) bits.push(pluralize(c.packages, 'package', 'packages'));
  if (c.plainMessages) bits.push(pluralize(c.plainMessages, 'message', 'messages'));
  return bits.length ? `Holding ${bits.join(' and ')} for you` : 'Your Butler';
}

function spawnButler(engine) {
  const { PIXI } = engine;
  const box = new PIXI.Container();
  box.zIndex = Z.butler;
  const art = ensureRigArt(engine);
  let anim;
  let rig = null;
  if (art) {
    art.painter.setParts(st.parts);
    anim = new PIXI.Sprite(art.texture);
    const a = art.painter.anchor();
    anim.anchor.set(a.x, a.y);
    rig = { t: 0, loop: false, count: 1, done: null };
  } else {
    if (rigLoad === 'failed') rigLoad = null;
    if (String(engine.param?.('butlerart') || '') !== 'oga') warmRig(engine);
    const look = butlerLook(BUTLER_FALLBACK.look);
    anim = new PIXI.AnimatedSprite(clipFrames(engine, 'idle0'));
    anim.anchor.set(look.anchor.x, look.anchor.y);
    anim.animationSpeed = BUTLER_FPS / 60;
  }
  box.addChild(anim);
  box.x = rt.x;
  box.y = engine.groundY + 2;
  engine.entityLayer.addChild(box);
  const target = engine.register({
    classId: BUTLER.CLASS,
    featureId: BUTLER_FEATURE_ID,
    label: butlerName(st),
    subtitle: subtitle(),
    sprite: box,
    state: {},
  });
  return { container: box, anim, target, clip: null, rig };
}

function respawnButler(engine) {
  if (!view?.butler) return;
  const clip = view.butler.clip || 'idle0';
  // unregister removes and destroys the container (the shared rig texture stays).
  engine.unregister?.(view.butler.target);
  view.butler = spawnButler(engine);
  setClip(engine, BUTLER_LOOPERS.includes(clip) ? clip : 'idle0');
}

/** The standing Butler as an image URL (dialog portraits, award icons). */
function butlerPortrait(parts = st.parts) {
  const rig = butlerRigNow();
  if (rig && typeof document !== 'undefined') return portraitUrl(rig, parts);
  return butlerSheetUrl(BUTLER_FALLBACK.look, 'idle0');
}

/**
 * #850: letting go of the view takes what it drew with it (unregister removes and destroys each
 * sprite), so a Butler is never left drawn and clickable with nothing ticking it, and the next
 * spawn is the only one. After a street clear the sprites are already off the stage.
 */
function clearView(engine = null) {
  if (engine && view) {
    for (const part of [view.box, view.butler]) if (part?.target) engine.unregister?.(part.target);
  }
  view = null;
  rt.greeting = null;
  for (const id of greetTimers) clearTimeout(id);
  greetTimers = [];
}

function spawnView(engine) {
  clearView(engine);
  view = { box: null, butler: null };
  const forcedBox = demo?.kind === 'box';
  if (!st.owned && (forcedBox || boxDue(st, { homeOwned: engine.homeContext?.().owned === true, level: level(engine) }))) {
    view.box = spawnBox(engine);
    if (pendingOpenAt) {
      engine.unregister?.(view.box.target);
      view.box = null;
    }
  }
  if (st.owned) {
    if (!rt.x || rt.lastStreet !== engine.streetTsid) rt.x = postX();
    rt.lastStreet = engine.streetTsid;
    // stats_get_last_street_visit: when you came onto this street (the hi needs 10 s).
    rt.enteredAt = performance.now();
    rt.mode = 'idle';
    rt.walkTo = null;
    rt.idleUntil = performance.now() + 3000;
    view.butler = spawnButler(engine);
    setClip(engine, 'idle0');
  }
}

// ---------------------------------------------------------------------------
// Dialog (the source's conversation bubbles and input boxes)
// ---------------------------------------------------------------------------

const CSS = `
#butler-dialog .butler-card { width: min(470px, calc(100vw - 32px)); }
#butler-dialog .bd-body { display: flex; gap: 0.8rem; align-items: flex-start; padding: 0.2rem 0.95rem var(--sp-3); }
#butler-dialog .bd-portrait { flex: 0 0 auto; width: 74px; height: 84px; display: flex; align-items: flex-end; justify-content: center; }
#butler-dialog .bd-portrait img { max-width: 100%; max-height: 100%; image-rendering: auto; }
#butler-dialog .bd-text { margin: 0.2rem 0 var(--sp-3); line-height: var(--lh-normal); white-space: pre-line; }
#butler-dialog .bd-choices { display: flex; flex-wrap: wrap; gap: 0.45rem; justify-content: flex-end; padding: 0.3rem 0.95rem 0.95rem; }
#butler-dialog .bd-choices.bd-stack { flex-direction: column; align-items: stretch; }
/* Report #262: on a phone a list of choices (three or more) is one a row, as the Crab's tunes. */
:root.touch-phone #butler-dialog .bd-choices:has(> :nth-child(3)) { flex-direction: column; flex-wrap: nowrap; justify-content: flex-start; align-items: stretch; }
@media (max-width: 560px) { #butler-dialog .bd-choices:has(> :nth-child(3)) { flex-direction: column; flex-wrap: nowrap; justify-content: flex-start; align-items: stretch; } }
#butler-dialog .bd-btn { font: inherit; border: 1px solid var(--border); border-radius: var(--radius-md); padding: var(--sp-3) var(--sp-7); background: var(--surface-card); cursor: pointer; text-align: left; }
#butler-dialog .bd-btn:hover, #butler-dialog .bd-btn:focus-visible { background: var(--surface-parchment); }
#butler-dialog .bd-btn.primary { border-color: var(--c-lime-77b); background: var(--surface-moss); font-weight: 700; }
#butler-dialog .bd-input { font: inherit; width: 100%; box-sizing: border-box; padding: 0.45rem var(--sp-5); border: 1px solid var(--c-sand-86); border-radius: var(--radius-md); background: var(--surface-bright); }
#butler-dialog .bd-label { display: block; font-size: var(--fs-md); opacity: 0.75; margin: var(--sp-1) 0 0.3rem; }
#butler-dialog .bd-looks { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.45rem; margin-top: 0.3rem; }
#butler-dialog .bd-look { font: inherit; font-size: var(--fs-sm); border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface-bright); padding: var(--sp-3); cursor: pointer; display: grid; justify-items: center; gap: 0.2rem; }
#butler-dialog .bd-look[aria-pressed="true"] { border-color: var(--c-lime-72); background: var(--surface-moss); font-weight: 700; }
#butler-dialog .bd-look img { height: 78px; }
#butler-dialog .bd-parts { font-size: var(--fs-xs); opacity: 0.75; line-height: var(--lh-snug); text-align: center; }
#butler-dialog .butler-card.bd-wide { width: min(560px, calc(100vw - 32px)); }
#butler-dialog .bd-wide .bd-portrait, #butler-dialog .bd-wide .bd-text:empty { display: none; }
#butler-dialog .bd-wide .bd-main { flex: 1 1 auto; min-width: 0; }
#butler-dialog .bd-config { display: flex; gap: var(--sp-7); align-items: center; }
/* #game-root canvas is width 100% !important (style.css). */
#game-root #butler-dialog .bd-config-preview, #butler-dialog .bd-config-preview { width: 150px !important; height: 180px !important; }
#butler-dialog .bd-config-preview { flex: 0 0 auto; border-radius: var(--radius-xl); background: radial-gradient(ellipse at 50% 92%, var(--surface-sunken) 0 28%, transparent 29%), linear-gradient(var(--surface-card), var(--surface-parchment)); }
#butler-dialog .bd-config-rows { flex: 1 1 auto; display: grid; gap: 0.3rem; min-width: 0; }
#butler-dialog .bd-config-row { display: grid; grid-template-columns: 2rem 1fr 2rem; align-items: center; gap: var(--sp-3); border-bottom: 1px solid var(--c-cream-93); padding-bottom: var(--sp-2); }
#butler-dialog .bd-arrow { font: inherit; font-size: var(--fs-xl); line-height: var(--lh-none); width: 2rem; height: 2rem; border: 1px solid var(--border); border-radius: var(--radius-round); background: var(--surface-card); cursor: pointer; }
#butler-dialog .bd-arrow:hover, #butler-dialog .bd-arrow:focus-visible { background: var(--surface-parchment); }
#butler-dialog .bd-config-label { display: grid; justify-items: center; gap: var(--sp-1); font-size: var(--fs-md); }
#butler-dialog .bd-config-label span[data-bd-part-n] { font-size: var(--fs-xs); opacity: 0.7; }
#butler-dialog .bd-dots { position: relative; width: 70%; height: 4px; border-radius: var(--radius-xs); background: var(--surface-parchment); }
#butler-dialog .bd-dots::after { content: ''; position: absolute; top: -2px; width: 8px; height: 8px; border-radius: var(--radius-round); background: var(--c-lime-72); left: calc(var(--at, 0) * (100% - 8px)); }
#butler-dialog .bd-random { justify-self: center; margin-top: 0.2rem; text-align: center; }
@media (max-width: 480px) {
  #butler-dialog .bd-config { flex-direction: column; }
  #game-root #butler-dialog .bd-config-preview, #butler-dialog .bd-config-preview { width: 120px !important; height: 144px !important; }
  #butler-dialog .bd-config-rows { width: 100%; }
}
`;

function ensureDialog(engine) {
  if (dialog || typeof document === 'undefined') return dialog;
  if (!document.getElementById('butler-css')) {
    const style = document.createElement('style');
    style.id = 'butler-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  dialog = document.createElement('div');
  dialog.id = 'butler-dialog';
  dialog.className = 'glitch-modal';
  dialog.hidden = true;
  dialog.innerHTML = `<div class="glitch-modal-card butler-card" role="dialog" aria-modal="true" aria-labelledby="bd-title">
    <div class="glitch-modal-head"><h2 id="bd-title" data-bd-title>Butler</h2><button type="button" class="verb-menu-x" data-bd-close aria-label="Close">×</button></div>
    <div class="bd-body"><div class="bd-portrait"><img data-bd-portrait alt=""></div><div class="bd-main"><p class="bd-text" data-bd-text></p><div data-bd-extra></div></div></div>
    <div class="bd-choices" data-bd-choices></div></div>`;
  (document.getElementById('make-panel')?.parentElement || document.body).appendChild(dialog);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-bd-close]')) closeDialog(engine, 'close');
  });
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      closeDialog(engine, 'close');
    }
  });
  return dialog;
}

/**
 * Open a conversation step: { key, title, text, portrait, choices: [{ value,
 * txt, primary }], stack, input: { label, value, max }, extra(el), onChoice }.
 */
function openDialog(engine, step) {
  if (!ensureDialog(engine)) return;
  // A step replaced before it was answered (the Customizer discards its draft).
  if (dialogState && dialogState !== step) dialogState.onAbandon?.();
  dialogState = step;
  rt.mode = 'interacting';
  command();
  dialog.querySelector('[data-bd-title]').textContent = step.title || butlerName(st);
  const portrait = dialog.querySelector('[data-bd-portrait]');
  portrait.src = step.portrait || (st.owned ? butlerPortrait() : BUTLER_BOX_ART);
  dialog.querySelector('[data-bd-text]').textContent = step.text || '';
  const extra = dialog.querySelector('[data-bd-extra]');
  extra.innerHTML = '';
  let input = null;
  if (step.input) {
    const label = document.createElement('label');
    label.className = 'bd-label';
    label.textContent = step.input.label || '';
    input = document.createElement('input');
    input.type = 'text';
    input.className = 'bd-input';
    input.autocomplete = 'off';
    input.spellcheck = false;
    if (step.input.max) input.maxLength = step.input.max;
    input.value = step.input.value || '';
    input.dataset.bdInput = '1';
    label.appendChild(input);
    extra.appendChild(label);
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        const primary = (step.choices || []).find((c) => c.primary) || step.choices?.[0];
        if (primary) choose(engine, primary.value);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeDialog(engine, 'close');
      }
    });
  }
  // #1900: a step whose own part takes the keyboard (the item picker's How many) returns true.
  const tookFocus = step.extra?.(extra) === true;
  const box = dialog.querySelector('[data-bd-choices]');
  box.innerHTML = '';
  box.classList.toggle('bd-stack', Boolean(step.stack));
  for (const c of step.choices || []) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `bd-btn${c.primary ? ' primary' : ''}`;
    b.textContent = c.txt;
    b.dataset.butlerChoice = c.value;
    if (c.disabled) b.disabled = true;
    b.addEventListener('click', () => choose(engine, c.value));
    box.appendChild(b);
  }
  dialog.dataset.step = step.key || '';
  dialog.querySelector('.butler-card')?.classList.toggle('bd-wide', Boolean(step.wide));
  dialog.hidden = false;
  if (input) requestAnimationFrame(() => input.focus());
  else if (!tookFocus) requestAnimationFrame(() => box.querySelector('button')?.focus());
  if (view?.butler && st.owned) {
    faceX(engine.player?.x ?? rt.x);
    if (step.talk !== false && reactionAllowedLoose()) oneOff(engine, 'talk');
  }
  publish(engine, true);
}

function reactionAllowedLoose() {
  const clip = view?.butler?.clip;
  return clip === 'idle0' || clip === 'talk' || clip === 'walk4';
}

function choose(engine, value) {
  if (!dialogState) return;
  const step = dialogState;
  const input = dialog.querySelector('[data-bd-input]');
  engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
  step.onChoice?.(value, input ? input.value : '');
}

function closeDialog(engine, value = null) {
  const step = dialogState;
  dialogState = null;
  if (dialog) dialog.hidden = true;
  if (rt.mode === 'interacting') {
    rt.mode = 'idle';
    rt.idleUntil = performance.now() + 2000;
  }
  command();
  if (value === 'close') step?.onClose?.();
  if (rt.greeting && !dialogState) greetNow(engine);
  publish(engine, true);
}

function dialogOpen() {
  return Boolean(dialog && !dialog.hidden);
}

/** A one-button line ("Thanks!"), then `next`. */
function line(engine, key, text, reply, next = null, opts = {}) {
  openDialog(engine, {
    key,
    text,
    choices: [{ value: 'ok', txt: reply, primary: true }],
    onChoice: () => (next ? next() : closeDialog(engine)),
    onClose: opts.onClose,
    ...opts,
  });
}

// ---------------------------------------------------------------------------
// The box
// ---------------------------------------------------------------------------

function readLabel(engine, i = 0) {
  const beat = BUTLER_BOX.beats[i];
  openDialog(engine, {
    key: `label:${i}`,
    title: BUTLER_BOX.label,
    portrait: BUTLER_BOX_ART,
    text: beat.text,
    talk: false,
    choices: [{ value: 'next', txt: beat.response, primary: true }],
    onChoice: () => {
      if (i + 1 < BUTLER_BOX.beats.length) return readLabel(engine, i + 1);
      st.boxRead = true;
      if (view?.box?.target) view.box.target.subtitle = 'Open me!';
      engine.save?.();
      closeDialog(engine);
    },
  });
}

function openBox(engine) {
  if (!view?.box || pendingOpenAt) return;
  const x = view.box.sprite.x;
  engine.playSound?.('PROTO_PUFF', { volume: 0.7 });
  puff(engine, x, displayTopOf(view.box.sprite));
  // unregister removes and destroys the sprite.
  engine.unregister?.(view.box.target);
  view.box = null;
  pendingOpenAt = performance.now() + BUTLER.OPEN_DELAY_MS;
  pendingOpenX = x;
}

/**
 * items/butler_box.js 114-121 open: itemstack_overlay proto_puff, delta_y 125
 * from the box's display top, 2 s: Tiny Speck's own puff (tools/overlay-art,
 * G251; stop() on its last frame).
 */
function puff(engine, x, top) {
  const at = itemstackOverlayPoint(x, top, { dy: 125 });
  playSheetOverlay(engine.PIXI, 'proto_puff', { layer: engine.fxLayer || engine.entityLayer, at: () => at, durationMs: 2000, loop: false, zIndex: 70 });
}

function finishOpen(engine) {
  pendingOpenAt = 0;
  // createButler sets no target_loc: it appears where the box stood and makes for its post.
  createButler(st, { now: now() });
  const forced = paramParts(engine);
  if (forced) setButlerParts(st, forced);
  rt.x = pendingOpenX;
  rt.mode = 'idle';
  engine.save?.();
  if (currentRoom(engine) === 'street' && view) {
    view.box = null;
    view.butler = spawnButler(engine);
    setClip(engine, 'idle0');
    // createButler: stepBackFromPlayer, then doIntro after 2 s.
    if (engine.player) stepBack(engine, engine.player.x, { quiet: true });
  }
  introAt = performance.now() + BUTLER.INTRO_DELAY_MS;
  publish(engine, true);
}

function doIntro(engine) {
  introAt = 0;
  if (!view?.butler) return;
  st.introDone = true;
  engine.save?.();
  line(engine, 'intro', BUTLER_INTRO(pcLabel(engine)), BUTLER_INTRO_REPLY);
}

// ---------------------------------------------------------------------------
// Motion (onUpdate / stateChange, simplified to one tick)
// ---------------------------------------------------------------------------

function startWalk(engine, x, { clip = 'walk4', mode = 'walk' } = {}) {
  const l = layout();
  rt.walkTo = Math.max(40, Math.min(l.width - 40, Math.round(x)));
  rt.walkClip = clip;
  rt.faceAt = 0; // walking cancels a pending facePlayer (the walk sets the facing)
  rt.mode = mode;
  faceX(rt.walkTo);
  if (mode === 'step') faceX(engine.player?.x ?? rt.x);
  setClip(engine, mode === 'step' ? 'stepBack' : clip);
}

/** stepBackFromPlayer: back away 100 px + the avatar's width, never across the player. */
function stepBack(engine, px, { quiet = false } = {}) {
  const shift = BUTLER.STEP_AWAY_DIST + 40;
  let target = rt.x < px ? Math.min(px - shift, rt.x - 10) : Math.max(px + shift, rt.x + 10);
  const l = layout();
  if (target < 40 || target > l.width - 40) {
    if (!quiet && performance.now() - rt.lastSpeakAt > 500) say(engine, butlerText('stepAwayStuck', { pc: 'friend' }));
    return false;
  }
  rt.stepAt = performance.now();
  startWalk(engine, target, { mode: 'step' });
  return true;
}

function returnToPost(engine) {
  startWalk(engine, postX());
  rt.returning = true;
}

function wander(engine) {
  // startMoving (5507-5521): a stroll to a random spot within 300 px of the post, 200 px off the ends.
  const p = postX();
  const l = layout();
  const left = Math.max(BUTLER.WANDER_EDGE, p - BUTLER.WANDER_RANGE);
  const right = Math.min(l.width - BUTLER.WANDER_EDGE, p + BUTLER.WANDER_RANGE);
  let x = left + Math.random() * Math.max(1, right - left);
  if (Math.abs(x - rt.x) < 100) x = rt.x + (x < rt.x ? -120 : 120);
  startWalk(engine, x);
}

function idleAnim(engine) {
  // onIdle: animate for interest.
  const chance = 1 + Math.floor(Math.random() * 10);
  if (chance < 3) oneOff(engine, Math.random() < 0.5 ? 'idle2' : 'idle1');
  else if (chance > 5) oneOff(engine, chance > 8 ? 'idle3' : 'idle4');
}

export function ownerHintCtx(engine) {
  const inv = engine.inv || {};
  const learned = engine.learnedSkills || [];
  const qs = engine.questState || {};
  const decor = homesFeature._state?.() || {};
  // Every room of every home you own (I769): the hint kept coming with the boxes upstairs, in an apartment or a treehouse.
  const placedSdb = (decor.rooms || []).some((d) => (d?.placed || []).some((p) => p.classTsid === 'bag_furniture_sdb'));
  const storedSdb = [decor.houseDecor].some((d) => Number(d?.storage?.bag_furniture_sdb) > 0) || countItem(inv, 'bag_furniture_sdb') > 0;
  let near = null;
  try {
    near = nearLevel(levelInfoForXp(engine.pc?.xp));
  } catch {
    near = null;
  }
  return {
    level: level(engine),
    learning: Object.keys(engine.skillQueue || {}).length > 0,
    skillCount: learned.length,
    canOptIn: canOptInFn(),
    allowVisits: visitsAllowed(),
    towerQuestNone: !qs.active?.tower_quest && !(qs.completed || []).includes('tower_quest'),
    fiberArts: learned.includes('fiber_arts_1'),
    hasHoe: countItem(inv, 'hoe') > 0,
    hasHighClassHoe: countItem(inv, 'high_class_hoe') > 0,
    nearLevel: near,
    hasTower: hasTower(),
    sdbPlaced: placedSdb,
    sdbOwned: storedSdb,
    // butler_hints.js:382-399: the /house and /tower hints.
    usedHouseCommand: engine.query?.('usedCommand', 'house') === true,
    usedTowerCommand: engine.query?.('usedCommand', 'tower') === true,
    houseVisits: homesFeature.houseVisits?.() || 0,
    towerVisits: towerApi.visits?.() || 0,
    // butler_hints.js 286-306: a buddy whose Ur-day it is (online; the site's buddy list).
    buddyBirthday: buddyOnUrDay(engine.query?.('buddyUrDays', engine) || [], now()),
  };
}

/** When the owner's character was made (js/ur-birthday.js; the Calendar asks it too). */
export { ownerImagined };

/**
 * doConvo (butler_convos.js 5-40, continueConvo 49-66): on the owner's Ur-day, once a game day,
 * happyBirthday0-2 one at a time, each with its button ("Thanks!", "Wow!", "You're forgiven.").
 */
function maybeBirthday(engine, imagined = ownerImagined(engine)) {
  const age = butlerBirthday(st, imagined, now());
  if (!age) return false;
  engine.save?.();
  birthdayStep(engine, age, 0);
  engine.setData?.('butlerBirthday', `${age}:${st.birthdayDay}`);
  return true;
}

function birthdayStep(engine, age, step) {
  if (reactionAllowedLoose()) oneOff(engine, 'talk');
  openDialog(engine, {
    key: `birthday:${step}`,
    text: BIRTHDAY_LINES[step](age),
    choices: [{ value: 'ok', txt: BIRTHDAY_REPLIES[step], primary: true }],
    onChoice: () => (step + 1 < BIRTHDAY_LINES.length ? birthdayStep(engine, age, step + 1) : closeDialog(engine)),
  });
}

function maybeHint(engine, force = false) {
  if (!hintDue(st, { now: now(), level: level(engine), force })) return false;
  const hint = pickHint(st, ownerHintCtx(engine), { now: now(), only: engine.param?.('butlerhint') || '' });
  if (!hint) return false;
  say(engine, hint.text, 6000, { activity: true });
  engine.save?.();
  return true;
}

/**
 * getRookNotification (butler_hints.js 664-694, G799): a Rook attacking a street, from the rook
 * feature (rookAttacksUnderWay: the solo attack, or the realtime server's list online). The
 * source named the street with a location link (getLocationLink, "event:location|hub#tsid"); here
 * it is the street's name.
 */
function maybeRookAlert(engine, force = false) {
  const attacks = (engine.query?.('rookAttacksUnderWay', engine) || []).map((a) => ({ ...a, name: streetLabel(a.street) }));
  const alert = rookAlert(st, attacks, { now: now(), level: level(engine), force });
  if (!alert) return false;
  say(engine, alert.text, 6000, { activity: true });
  engine.setData?.('butlerRookAlert', alert.key);
  engine.save?.();
  return true;
}

function streetLabel(tsid) {
  const g = String(tsid || '').replace(/^L/, 'G');
  return STREET_INDEX.streets?.[g]?.label || g;
}

function maybeChatter(engine, { force = false, towerLevel = false } = {}) {
  const text = idleChatter(st, {
    now: now(),
    lastCommandAt: Date.now() - (performance.now() - rt.lastCommandAt),
    level: towerLevel ? BUTLER.TOWER_COMMENT_LEVEL : level(engine),
    hasTower: towerLevel ? false : hasTower(),
    force,
    rand: towerLevel ? () => 0 : Math.random,
  });
  if (!text) return false;
  say(engine, text, 3400);
  oneOff(engine, 'talk');
  engine.save?.();
  return true;
}

function tickButler(engine, dtMs) {
  const v = view?.butler;
  if (!v || v.container.destroyed) return;
  const p = engine.player;
  const t = performance.now();
  const dt = Math.min(0.1, dtMs / 1000);
  if (rt.mode === 'walk' || rt.mode === 'step') {
    const dx = rt.walkTo - rt.x;
    const stepPx = BUTLER.WALK_SPEED * dt * (rt.mode === 'step' ? 1.4 : 1);
    if (Math.abs(dx) <= stepPx) {
      rt.x = rt.walkTo;
      rt.walkTo = null;
      rt.returning = false;
      const stepped = rt.mode === 'step';
      rt.mode = 'idle';
      rt.idleUntil = t + BUTLER.IDLE_MIN_MS + Math.random() * (BUTLER.IDLE_MAX_MS - BUTLER.IDLE_MIN_MS);
      setClip(engine, 'idle0');
      // onPathing done keeps the walk's facing (stateChange idle); onStepping done looks at
      // a player within 300 px (4549-4559): a turn, never a flip.
      if (stepped && p && Math.abs(p.x - rt.x) <= BUTLER.STEP_LOOK_DIST) lookAtPlayer(engine, p);
      if (rt.greeting) greetNow(engine);
    } else {
      rt.x += Math.sign(dx) * stepPx;
    }
  } else if (rt.mode === 'dance' && t >= rt.modeUntil) {
    rt.mode = 'idle';
    rt.idleUntil = t + 4000;
    setClip(engine, 'idle0');
  }
  // facePlayer's timer (lookAtPlayer).
  if (rt.faceAt && t >= rt.faceAt) {
    rt.faceAt = 0;
    facePlayer(engine, p ? p.x : rt.faceX);
  }
  // Once a second, like onUpdate.
  if (t - rt.lastTickSec >= 1000) {
    rt.lastTickSec = t;
    secondTick(engine, t);
  }
  v.container.x = Math.round(rt.x);
  v.anim.scale.x = rt.dir === 'right' ? -1 : 1;
  stepRig(v, dtMs);
  if (v.target) {
    v.target.label = butlerName(st);
    v.target.subtitle = subtitle();
  }
}

function secondTick(engine, t) {
  const p = engine.player;
  const busy = dialogOpen() || engine.busy?.({ ignoreHome: true });
  const d = p ? Math.abs(p.x - rt.x) : Infinity;
  // Hit boxes: far 550, near 250, at 50.
  const inFar = d <= BUTLER.FAR_DIST;
  const inNear = d <= BUTLER.NEAR_DIST;
  // onPlayerCollision "far" (bag_butler.js 4053-4057): sayHi after 10 s on the street (js/features/hi-signs-feature.js).
  if (inFar && !rt.far && p) hiHooks.far?.(engine);
  if (inFar && !rt.far && !busy && reactionAllowed()) {
    // onPlayerFar: wave if facing the player.
    const facing = (p.x < rt.x && rt.dir === 'left') || (p.x >= rt.x && rt.dir === 'right');
    if (facing) oneOff(engine, 'wave');
    rt.mode = 'attending';
  }
  if (inNear && !rt.near && !busy) {
    // onPlayerNear: face and acknowledge; the owner may get a hint.
    if (reactionAllowed()) {
      faceX(p.x);
      oneOff(engine, 'acknowledge');
    }
    // Not while greeting (onPlayerCollision skips hints in the greeting state).
    // giveHint: a Rook out comes first (rook_interval 5 min), else the hint when one is due.
    // doConvo first (the Ur-day wishes, even with hints muffled: bag_butler.js 4032-4040), then giveHint.
    if (st.introDone && !rt.greeting && t - (rt.greetedAt || 0) > 12_000) {
      if (!maybeBirthday(engine) && !st.hintsOff && !maybeRookAlert(engine)) maybeHint(engine);
    }
  }
  // onPlayerLeavingCollisionArea (4382-4430): leaving "near", look at the player; leaving
  // "far" with nobody left, a held turnBack turns to the front.
  if (rt.near && !inNear && inFar && p && !busy) lookAtPlayer(engine, p);
  if (rt.far && !inFar && view?.butler?.clip === 'turnBack') {
    rt.faceAt = 0;
    oneOff(engine, 'turnFront');
  }
  rt.far = inFar;
  rt.near = inNear;
  // doQuests on the far hit box: the Butler offers what it holds (Join the Club).
  if (!inFar) rt.offerAsked = false;
  else if (!rt.offerAsked && butlerApi.questReady(engine)) {
    rt.offerAsked = true;
    const card = pendingButlerOffer(engine);
    if (card) {
      offerQuest(engine, card);
      return;
    }
  }
  if (busy || rt.mode === 'interacting' || rt.mode === 'dance' || rt.mode === 'step') return;
  if (p && d <= BUTLER.AT_DIST && t - rt.stepAt > 3000 && reactionAllowed()) {
    if (stepBack(engine, p.x) && Math.random() < 0.5 && t - rt.lastSpeakAt > 10_000 && t >= rt.speakUntil) say(engine, butlerText('stepAwayList'));
    return;
  }
  // shouldReturnToBase: 15 s after the last command, more than 50 px off post.
  if (rt.mode !== 'walk' && Math.abs(rt.x - postX()) > 50 && t - rt.lastCommandAt > BUTLER.WAIT_TIME) {
    returnToPost(engine);
    return;
  }
  const attending = p && d <= BUTLER.FAR_DIST * 0.5;
  if (rt.mode === 'walk') return;
  if (attending) {
    rt.mode = 'attending';
    // onAttending (3277-3300): a third of the time a blink (idle3 or idle4), else lookAtPlayer.
    if (reactionAllowed() && Math.random() < 0.34) {
      if (Math.random() < 1 / 3) oneOff(engine, Math.random() < 0.5 ? 'idle3' : 'idle4');
      else lookAtPlayer(engine, p);
    }
  } else {
    if (rt.mode === 'attending') rt.mode = 'idle';
    if (maybeChatter(engine)) return;
    if (t - rt.lastCommandAt > 5000 && reactionAllowed()) idleAnim(engine);
    if (t >= rt.idleUntil && reactionAllowed()) wander(engine);
  }
}

// ---------------------------------------------------------------------------
// Quests the Butler offers
// ---------------------------------------------------------------------------

/**
 * players/inc_stats.js 313-322: at 30128 iMG, with a Butler, Join the Club
 * goes to the Butler (setAvailableQuests) instead of quests_offer; its
 * doQuests offers it when the owner walks into the far hit box (bag_butler.js
 * 4047-4051, 2095-2110; npc_quests.js offerQuests: one quest, so straight to
 * its offer). quest-rooms/catalog.js gives join_club an npc trigger for
 * bag_butler and a `no_butler` gate on the Magic Rock's xp trigger, answered
 * here: without a Butler the Magic Rock still offers it.
 */
export const BUTLER_QUESTS = Object.freeze(['join_club']);
const NO_BUTLER_GATE = 'no_butler';

/** The xp a quest's familiar trigger names (the inc_stats threshold, 30128 for join_club). */
function questXp(id) {
  const t = (getQuestCatalog()?.[id]?.offerTriggers || []).find((x) => x.type === 'xp');
  return t ? Number(t.xp) || 0 : 0;
}

function butlerQuestCtx(engine) {
  return {
    level: engine.pc?.level,
    xp: engine.pc?.xp,
    skills: engine.learnedSkills,
    achievements: engine.unlockedAchievements,
    inv: engine.inv,
    pc: engine.pc,
    now: Date.now(),
    managedOnly: true,
    customPrereq: (id, p) => (String(p?.value) === NO_BUTLER_GATE ? true : engine.questCustomPrereq?.(id, p) === true),
  };
}

/** The offer card the Butler holds now, or null. */
function pendingButlerOffer(engine) {
  if (!st.owned || !engine.questState) return null;
  const xp = Number(engine.pc?.xp) || 0;
  try {
    return npcQuestOffers(engine.questState, BUTLER.CLASS, engine.pc, butlerQuestCtx(engine)).offered
      .find((card) => BUTLER_QUESTS.includes(card.classTsid) && xp >= questXp(card.classTsid)) || null;
  } catch {
    return null;
  }
}

function offerQuest(engine, card) {
  command();
  if (engine.player) faceX(engine.player.x);
  if (reactionAllowedLoose() || reactionAllowed()) oneOff(engine, 'talk');
  rt.mode = 'interacting';
  lastMsg = `offer:${card.classTsid}`;
  const finish = (result) => {
    if (rt.mode === 'interacting') rt.mode = 'idle';
    lastMsg = `offer:${card.classTsid}:${result}`;
    engine.setData('butlerOffer', `${card.classTsid}:${result}`);
    publish(engine, true);
  };
  engine.offerQuestDialogue?.({
    title: card.title,
    kicker: butlerName(st),
    beats: card.beats,
    acceptLabel: card.acceptLabel,
    declineLabel: card.declineLabel,
    onAccept: () => {
      const result = acceptOffer(engine.questState, card.classTsid, butlerQuestCtx(engine));
      if (result.ok) {
        engine.pushActivity?.(`New quest: ${card.title}`);
        engine.refreshPack?.();
      }
      engine.save?.();
      finish(result.ok ? 'accepted' : result.reason || 'failed');
    },
    onDecline: () => {
      // An NPC offer is simply dropped; the Butler asks again next time.
      declineOffer(engine.questState, card.classTsid, Date.now(), { source: 'npc' });
      engine.save?.();
      finish('declined');
    },
  });
  engine.setData('butlerOffer', `${card.classTsid}:open`);
  publish(engine, true);
}

/**
 * The Magic Rock asks engine.questCustomPrereq about join_club's `no_butler`
 * gate (quest-offers-feature). Wrap whatever answers the other gates
 * (quest-instances-feature sets it in its init, which runs before this one).
 */
function installQuestGate(engine) {
  const inner = engine.questCustomPrereq;
  if (inner?.butlerGate) return;
  const gate = (id, p) => (String(p?.value) === NO_BUTLER_GATE ? !st.owned : (inner ? inner(id, p) : false));
  gate.butlerGate = true;
  engine.questCustomPrereq = gate;
}

// ---------------------------------------------------------------------------
// Greeting
// ---------------------------------------------------------------------------

/**
 * The owner comes home: startGreeting (5 s in the source, here 1.2 s) walks
 * the Butler over (moveToPlayer, stopping a step short), then greetPlayer's
 * owner branch bows and says getGreetingForOwner; afterGreeting follows with
 * what it holds, the mail line from onPlayerEnter and its suggestion.
 */
function greetOwner(engine) {
  if (!view?.butler || !st.owned) return;
  const t = now();
  rt.greeting = {
    greeting: ownerGreeting(st, t, { zilloween: Boolean(engine.query?.('seasonActive', 'zilloween')) }),
    after: afterGreetingForOwner(st, t),
    mail: packagesAndMessagesForOwner(st, { mail: (engine.mailUnread?.() || 0) > 0, now: t }),
  };
  st.lastOwnerVisit = t;
  engine.save?.();
  greetTimers.push(setTimeout(() => {
    const p = engine.player;
    if (!view?.butler || !rt.greeting || !p) return;
    command();
    if (Math.abs(p.x - rt.x) > 140) startWalk(engine, p.x + (rt.x > p.x ? 90 : -90));
    else greetNow(engine);
  }, 1200));
}

/** Ticket 69: the pause between the greeting going and the after-greeting line (was 3.8 s after a 3.5 s bubble). */
export const BUTLER_GREET_GAP_MS = 300;

function greetNow(engine) {
  const g = rt.greeting;
  rt.greeting = null;
  rt.greetedAt = performance.now();
  if (!g || !view?.butler) return;
  if (engine.player) faceX(engine.player.x);
  command();
  oneOff(engine, 'bow');
  // Ticket 69: the greeting stays up its reading time (js/read-time.js; the source's next
  // line came 10 s later, bag_butler.js greetPlayer 2854/2872 apiSetTimerX afterGreeting).
  const greetMs = holdMs(g.greeting, 3500);
  say(engine, g.greeting, greetMs, { activity: true });
  const parts = [];
  if (g.after.text) parts.push(g.after.text);
  if (g.mail && /mail\.$/.test(g.mail)) parts.push(g.after.text ? BUTLER_STRINGS.ownerMailAlso.trim() : BUTLER_STRINGS.ownerMail);
  if (g.after.suggest !== 'none') parts.push(g.after.suggestion);
  if (!parts.length) return;
  greetTimers.push(setTimeout(() => {
    if (!view?.butler) return;
    command();
    say(engine, parts.join(' '), 6000, { activity: true });
    if (reactionAllowedLoose()) oneOff(engine, 'talk');
  }, greetMs + BUTLER_GREET_GAP_MS));
}

// ---------------------------------------------------------------------------
// Verbs
// ---------------------------------------------------------------------------

function butlerVerbs(engine) {
  const dancing = rt.mode === 'dance';
  const verbs = [
    { id: 'talk_to', label: 'talk to', tooltip: 'Converse with the Butler', enabled: true },
    { id: 'chat', label: 'chat', tooltip: 'Have a word with the Butler', enabled: true },
    { id: 'access_mailbox', label: 'mailbox', tooltip: 'Access your mailbox', enabled: true },
    ...retrieveVerbs(st),
    (() => {
      const report = visitorsReport(st);
      return report.count > 0
        ? { id: 'visitors', label: 'who visited?', tooltip: 'Find out who visited your street', enabled: true }
        : { id: 'visitors', label: 'who visited?', tooltip: 'Find out who visited your street', enabled: false, reason: 'There have been no visitors since the last time you asked.' };
    })(),
    { id: 'give', label: 'give', tooltip: st.gift ? butlerText('visitorGiftTooltip', { param: itemName(st.gift.classTsid, st.gift.count) }) : 'Leave a gift for your visitors', enabled: true },
    {
      id: 'visitor_gifts',
      label: st.gift && st.gift.count > 0 ? `visitor gifts (${st.gift.count})` : 'visitor gifts',
      tooltip: st.gift && st.gift.count > 0 ? `Current visitor gift: ${itemName(st.gift.classTsid, st.gift.count)}` : 'Check what gifts the Butler has left for visitors',
      enabled: true,
    },
    // leave info (verbs.record_info, sort_on 75, just before name's 76): multiplayer only, where visitors read it.
    ...(engine.mode === 'multiplayer' ? [{ ...BUTLER_INFO.ownerVerb, enabled: true }] : []),
    { id: 'name', label: 'name', tooltip: "Change the Butler's name", enabled: true },
    { id: 'customize', label: 'customize', tooltip: "Change the Butler's appearance", enabled: true },
    { id: 'set_post', label: 'set post', tooltip: "Change the Butler's assigned post to your current position", enabled: true },
    dancing
      ? { id: 'faster', label: 'faster', tooltip: 'Tell the Butler to dance faster', enabled: true }
      : { id: 'dance', label: 'dance', tooltip: 'Ask the Butler to show you its moves', enabled: rt.mode !== 'interacting', reason: BUTLER_STRINGS.danceFail },
    { id: 'jump', label: 'jump', tooltip: 'Ask the Butler to jump', enabled: !dancing, reason: BUTLER_STRINGS.jumpFail },
    { id: 'zombie', label: 'zombie', tooltip: 'Give the Butler a craving for brains', enabled: !dancing },
    st.hintsOff
      ? { id: 'dispense_wisdom', label: 'dispense butlerly wisdom', tooltip: 'Ask the Butler to give hints & tips', enabled: true }
      : { id: 'muffle_wisdom', label: 'muffle butlerly wisdom', tooltip: 'Instruct the Butler to stop giving hints & tips', enabled: true },
    st.muted
      ? { id: 'chatter', label: 'chatter', tooltip: 'Allow the Butler to say random things when bored', enabled: true }
      : { id: 'zip_it', label: 'zip it!', tooltip: 'Tell the Butler to stop the random chatter', enabled: true },
    // G367 (multiplayer): eavesdrop / stop_eavesdropping, from features/butler-im-feature.js.
    ...(mpVerbs?.list(engine) || []),
  ];
  return verbs.map((v) => ({ reason: '', durationMs: 0, ...v }));
}

function runButlerVerb(engine, id) {
  command();
  switch (id) {
    case 'talk_to': return talkTo(engine);
    case 'chat': return chat(engine);
    case 'access_mailbox': return accessMailbox(engine);
    case 'retrieve_messages': return retrieve(engine, 'messages');
    case 'retrieve_packages': return retrieve(engine, 'packages');
    case 'visitors': return whoVisited(engine);
    case 'give': return giveMenu(engine);
    case 'visitor_gifts': return visitorGifts(engine);
    case 'record_info': return leaveInfo(engine);
    case 'name': return nameMenu(engine);
    case 'customize': return customize(engine);
    case 'set_post': return setPost(engine);
    case 'dance': return dance(engine);
    case 'faster': return faster(engine);
    case 'jump': return jump(engine);
    case 'zombie': return zombie(engine);
    case 'muffle_wisdom': st.hintsOff = true; engine.save?.(); lastMsg = 'hints:off'; return publish(engine, true);
    case 'dispense_wisdom': st.hintsOff = false; engine.save?.(); lastMsg = 'hints:on'; return publish(engine, true);
    case 'zip_it': st.muted = true; engine.save?.(); lastMsg = 'chatter:off'; return publish(engine, true);
    case 'chatter': st.muted = false; engine.save?.(); lastMsg = 'chatter:on'; return publish(engine, true);
    default: return mpVerbs?.run(engine, id) ?? null;
  }
}

/** after_greeting_owner: "How can I be of service?" */
function talkTo(engine) {
  openDialog(engine, {
    key: 'service',
    text: BUTLER_SERVICE.text,
    stack: true,
    choices: BUTLER_SERVICE.choices.map((c) => ({ ...c })),
    onChoice: (value) => {
      if (value === 'mailbox') {
        closeDialog(engine);
        return accessMailbox(engine);
      }
      if (value === 'messages' || value === 'packages') return retrieve(engine, value);
      if (value === 'visitor_gifts') return visitorGifts(engine, { dialog: true });
      if (value === 'chat') return joke(engine);
      if (value === 'teach') return teachMenu(engine);
      return closeDialog(engine);
    },
  });
}

/** buildAndRunConvo('alphy'): one joke, a beat at a time. */
function joke(engine, index = null, step = 0) {
  const i = index ?? Math.floor(Math.random() * BUTLER_JOKES.length);
  const beats = BUTLER_JOKES[i];
  const beat = beats[step];
  openDialog(engine, {
    key: `joke:${i}:${step}`,
    text: beat.text,
    choices: [{ value: 'ok', txt: beat.response, primary: true }],
    onChoice: () => (step + 1 < beats.length ? joke(engine, i, step + 1) : closeDialog(engine)),
  });
}

function teachMenu(engine) {
  openDialog(engine, {
    key: 'teach',
    text: BUTLER_TEACH.text,
    stack: true,
    choices: BUTLER_TEACH.choices.map((c) => ({ ...c })),
    onChoice: (value) => {
      if (value === 'nothing') return closeDialog(engine);
      openDialog(engine, {
        key: `teach:${value}`,
        title: BUTLER_TEACH.inputTitle,
        text: '',
        input: { label: BUTLER_TEACH.inputLabel, value: '', max: 140 },
        choices: [{ value: 'cancel', txt: 'Cancel' }, { value: 'ok', txt: 'OK', primary: true }],
        onChoice: (v, txt) => {
          if (v !== 'ok') return closeDialog(engine);
          const out = teachButler(st, value, txt);
          if (!out.ok) return closeDialog(engine);
          engine.save?.();
          line(engine, 'taught', out.text, 'ok');
        },
      });
    },
  });
}

/** The owner as the Butler names them to visitors (owner.label): the character's name online. */
function ownerLabel(engine) {
  return String(engine.query?.('realtimeClient')?.me?.name || engine.pc?.name || 'friend');
}

/**
 * leave info (bag_butler.js verbs.record_info 1226-1285): "Your info is:" with what visitors
 * read now, then Change it! (the Visitor Information box, 141 characters: onConversation
 * changeInfo 3411-3426) or Never mind. onTeach 'info' answers teachInfoSuccess with an ok.
 */
function leaveInfo(engine) {
  if (engine.mode !== 'multiplayer') return null;
  openDialog(engine, {
    key: 'info',
    text: butlerInfoText(ownerLabel(engine), st.info, { forOwner: true }).text,
    choices: [{ value: 'changeInfo', txt: BUTLER_INFO.change, primary: true }, { value: 'noChangeInfo', txt: BUTLER_INFO.keep }],
    onChoice: (value) => {
      if (value !== 'changeInfo') return closeDialog(engine);
      openDialog(engine, {
        key: 'info:change',
        title: BUTLER_INFO.boxTitle,
        text: '',
        input: { label: BUTLER_STRINGS.infoDialogLabel, value: '', max: BUTLER.INFO_MAX },
        choices: [{ value: 'cancel', txt: 'Cancel' }, { value: 'ok', txt: 'OK', primary: true }],
        onChoice: (v, txt) => {
          if (v !== 'ok') return closeDialog(engine);
          const out = leaveButlerInfo(st, txt);
          if (!out.ok) return closeDialog(engine);
          engine.save?.();
          lastMsg = 'info:set';
          line(engine, 'info:taught', out.text, BUTLER_INFO.ok);
        },
      });
    },
  });
  return true;
}

/** doClick: summon from afar, else the click responses and a reaction. */
function chat(engine) {
  const p = engine.player;
  if (p && Math.abs(rt.x - p.x) > 300) {
    say(engine, BUTLER_STRINGS.clickSummon);
    startWalk(engine, p.x + (p.x < rt.x ? 60 : -60));
    return;
  }
  const out = clickResponse(rt.clicks, performance.now());
  if (p) faceX(p.x);
  say(engine, out.text, 3000, { activity: true });
  if (view?.butler) setClip(engine, out.anim, { loop: false });
}

function accessMailbox(engine) {
  // access_mailbox: stop, react, checkMail.
  if (view?.butler && reactionAllowed()) oneOff(engine, 'acknowledge');
  engine.openMailbox?.();
  lastMsg = 'mailbox';
  publish(engine, true);
}

/** onRetrieveMessages: "Yes, yes, let me get those for you!", then one at a time. */
function retrieve(engine, asked = 'messages') {
  const none = retrieveNoneLine(st, asked);
  if (none) return line(engine, 'none', none, 'Thanks!');
  line(engine, 'retrieve', butlerText('messagesStart'), 'Thanks!', () => handOver(engine));
}

function handOver(engine) {
  const out = nextHandover(st, { now: now(), itemName });
  if (out.kind === 'none') {
    engine.save?.();
    return closeDialog(engine);
  }
  engine.pushActivity?.(`${asWritten(butlerName(st))}: ${asWritten(out.text)}`);
  lastMsg = out.text;
  let give = out.give;
  // G328 slice 2: a real visitor's parcel (multiplayer) is taken through the site first, so a
  // package comes into the pack once (features/neighbours-mp-feature.js sets the hook). Solo never has one.
  const parcel = engine.mode === 'multiplayer' && parcelHook?.owns?.(out.id) ? out.id : '';
  const taken = parcel ? parcelHook.take(engine, parcel) : null;
  const hand = (float) => {
    if (!give) return;
    const g = give;
    give = null;
    // G332: a wrapped Gift Box a visitor left comes with what is inside (gifts-feature giftBoxIn), its id
    // the site's credit, as a load that missed it would add it (ButlerParcels::catchUp).
    const fromId = Number(String(g.fromId || '').replace(/^p/, '')) || 0;
    const boxed = g.box && parcel
      ? engine.query?.('giftBoxIn', { id: `${parcel}-in`, items: g.box, at: Date.now(), ...(fromId ? { from: { id: fromId, name: out.from || 'Someone' } } : {}) }, engine) === true
      : false;
    if (!boxed) {
      ensureItem(g.classTsid, NEIGHBOUR_ITEMS[g.classTsid] || {});
      addItem(engine.inv, g.classTsid, g.count);
      receiveWire(engine.toolState, g.classTsid, g, g.count); // G974: the visitor's own copy, its wear and words
    }
    engine.refreshPack?.();
    if (float) engine.floatText?.(engine.player?.x ?? rt.x, (engine.player?.y ?? engine.groundY) - 90, `+${itemName(g.classTsid, g.count)}`, 0xf2c879);
    engine.save?.();
  };
  const giveStack = (float) => {
    if (!taken) return hand(float);
    // #1086: the credit's receipt is taken here, as the stack comes into the pack: once per credit (the
    // trade slice remembers it), and never written before the pack holds it (a write that listed it with
    // the stack still out read as a loss, then the stack as a new gain past the day's cap).
    taken.then((credit) => {
      if (credit === true || (typeof credit === 'string' && credit && engine.query?.('ledgerReceipt', credit, engine) !== false)) hand(float);
      else give = null;
    }, () => { give = null; });
    return undefined;
  };
  line(engine, out.kind === 'package' ? 'package' : 'message', out.text, 'Thanks!', () => {
    // acceptPackage: giveStack, then the next one.
    giveStack(true);
    engine.save?.();
    handOver(engine);
  }, {
    onClose: () => {
      // Closing the bubble still hands the stack over (onConversationEnding: giveStack).
      giveStack(false);
      engine.save?.();
    },
  });
  publish(engine, true);
}

function whoVisited(engine) {
  const report = visitorsReport(st);
  if (!report.count) return line(engine, 'visitors', 'There have been no visitors since the last time you asked.', 'Thanks!');
  // Ticket 112: in multiplayer the visits come from the site (its clock), so asked means just past the newest.
  st.lastWhoVisited = engine.mode === 'multiplayer' ? newestVisit(st) + 1 : now();
  engine.save?.();
  if (report.many) {
    line(engine, 'visitors', BUTLER_STRINGS.visitorsMany, 'Thanks!', () => line(engine, 'visitors:list', report.output, 'Thanks!'));
  } else {
    engine.pushActivity?.(`${butlerName(st)}: ${report.output}`);
    line(engine, 'visitors', report.output, 'Thanks!');
  }
}

/**
 * #1381 (R60): tell the owner what visitor gifts are left (refreshing online stock from
 * ButlerGifts.php when available so the count reflects recent visitors).
 */
function visitorGifts(engine, { dialog: useDialog = false } = {}) {
  const deliver = () => {
    const text = visitorGiftsReport(st, { names: itemName });
    if (useDialog) {
      lastMsg = text;
      engine.pushActivity?.(`${butlerName(st)}: ${text}`);
      if (dialog && !dialogState) return text;
      line(engine, 'visitor_gifts', text, 'Thanks!');
      return text;
    }
    say(engine, text, 4000, { activity: true });
    if (view?.butler && reactionAllowedLoose()) oneOff(engine, 'talk');
    return text;
  };
  if (engine.mode === 'multiplayer' && typeof giftHook?.refresh === 'function') {
    return Promise.resolve().then(() => giftHook.refresh(engine)).catch(() => {}).then(deliver);
  }
  return deliver();
}

/** verbs.name: "Rename Me!" / "My new name:" (19 characters). */
function nameMenu(engine, preset = null) {
  openDialog(engine, {
    key: 'name',
    title: 'Rename Me!',
    text: '',
    input: { label: 'My new name:', value: preset ?? st.name ?? '', max: 60 },
    choices: [{ value: 'cancel', txt: 'Cancel' }, { value: 'ok', txt: 'OK', primary: true }],
    onChoice: (v, txt) => {
      if (v !== 'ok') return closeDialog(engine);
      const out = renameButler(st, txt, { now: now() });
      if (!out.ok) return closeDialog(engine);
      engine.save?.();
      engine.pushActivity?.(out.text);
      line(engine, 'named', out.text, 'ok');
    },
  });
}

/**
 * customize (bag_butler.js 546-580): the owner's verb sends
 * itemstack_config_start and the client opens its Customizer
 * (ItemstackConfigDialog + ConfiggerUI): one row per config option in
 * config_option_names_sort order with the bag_butler.as labels (Head, Face,
 * Accessory, Body, Arm 1, Arm 2, Leg 1, Leg 2), prev/next arrows, a
 * Randomize button and Save. Changes show on the Butler as you make them;
 * closing without saving puts the old look back. Free, like the original.
 */
function customize(engine) {
  const was = { ...st.parts };
  let draft = { ...st.parts };
  let saved = false;
  if (view?.butler && reactionAllowed()) oneOff(engine, clickAnim(Math.floor(Math.random() * 3)).anim);
  let preview = null;
  const showDraft = () => {
    if (rigArt) {
      rigArt.painter.setParts(draft);
      drawRig(view?.butler);
    }
    const rig = butlerRigNow();
    if (preview && rig) paintPortrait(rig, draft, preview, { pad: 8 * BUTLER_RIG_SCALE });
    for (const row of dialog.querySelectorAll('[data-butler-part]')) {
      const k = row.dataset.butlerPart;
      const i = partIndex(k, draft[k]);
      row.querySelector('[data-bd-part-n]').textContent = `${i + 1} of ${BUTLER_OPTIONS[k].length}`;
      row.querySelector('[data-bd-part-dots]').style.setProperty('--at', String(i / Math.max(1, BUTLER_OPTIONS[k].length - 1)));
    }
    dialog.dataset.butlerDraft = BUTLER_PART_ORDER.map((k) => draft[k]).join(',');
  };
  const render = (el) => {
    const wrap = document.createElement('div');
    wrap.className = 'bd-config';
    preview = document.createElement('canvas');
    preview.className = 'bd-config-preview';
    preview.width = 150 * BUTLER_RIG_SCALE;
    preview.height = 180 * BUTLER_RIG_SCALE;
    preview.dataset.bdPreview = '1';
    const rows = document.createElement('div');
    rows.className = 'bd-config-rows';
    for (const k of BUTLER_PART_ORDER) {
      const row = document.createElement('div');
      row.className = 'bd-config-row';
      row.dataset.butlerPart = k;
      const prev = document.createElement('button');
      prev.type = 'button';
      prev.className = 'bd-arrow';
      prev.textContent = '‹';
      prev.setAttribute('aria-label', `Previous ${BUTLER_PART_NAMES[k]}`);
      prev.dataset.butlerStep = `${k}:-1`;
      const label = document.createElement('div');
      label.className = 'bd-config-label';
      label.innerHTML = `<b>${BUTLER_PART_NAMES[k]}</b><span data-bd-part-n></span><span class="bd-dots" data-bd-part-dots></span>`;
      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'bd-arrow';
      next.textContent = '›';
      next.setAttribute('aria-label', `Next ${BUTLER_PART_NAMES[k]}`);
      next.dataset.butlerStep = `${k}:1`;
      for (const [btn, dir] of [[prev, -1], [next, 1]]) {
        btn.addEventListener('click', () => {
          draft = stepButlerPart(draft, k, dir);
          engine.playSound?.('CLICK_SUCCESS', { volume: 0.35 });
          showDraft();
        });
      }
      row.append(prev, label, next);
      rows.appendChild(row);
    }
    const random = document.createElement('button');
    random.type = 'button';
    random.className = 'bd-btn bd-random';
    random.textContent = 'Randomize';
    random.dataset.butlerChoice = 'randomize';
    random.addEventListener('click', () => {
      draft = randomButlerParts();
      engine.playSound?.('CLICK_SUCCESS', { volume: 0.35 });
      showDraft();
    });
    rows.appendChild(random);
    wrap.append(preview, rows);
    el.appendChild(wrap);
    if (!butlerRigNow()) loadButlerRig().then(showDraft).catch(() => {});
    requestAnimationFrame(showDraft);
  };
  openDialog(engine, {
    key: 'customize',
    title: 'Customizer',
    text: '',
    talk: false,
    wide: true,
    extra: render,
    choices: [{ value: 'save', txt: 'Save', primary: true }],
    onChoice: () => {
      saved = true;
      const changed = BUTLER_PART_ORDER.some((k) => draft[k] !== was[k]);
      setButlerParts(st, draft);
      if (!rigArt) respawnButler(engine);
      engine.save?.();
      closeDialog(engine);
      // onSave: showCheckmark over the stack.
      if (changed) engine.toast?.('Saved');
      lastMsg = `customize:${changed ? 'saved' : 'same'}:${BUTLER_PART_ORDER.map((k) => st.parts[k]).join(',')}`;
      publish(engine, true);
    },
    onAbandon: () => discard(),
    onClose: () => discard(),
  });
  function discard() {
    if (saved) return;
    saved = true;
    // closeAndDiscard: put the old config back.
    if (rigArt) {
      rigArt.painter.setParts(st.parts);
      drawRig(view?.butler);
    }
    lastMsg = 'customize:discarded';
    publish(engine, true);
  }
}

function setPost(engine) {
  openDialog(engine, {
    key: 'set_post',
    text: BUTLER_STRINGS.setPostConfirm,
    choices: [{ value: 'no', txt: 'Never mind.' }, { value: 'yes', txt: 'Yes, please.', primary: true }],
    onChoice: (v) => {
      closeDialog(engine);
      if (v !== 'yes' || !engine.player) return;
      st.post = Math.round(engine.player.x - houseX());
      // 300 reads as a post from before PORCH (butlerPostRx): a step over keeps yours.
      if (st.post === BUTLER.LEGACY_BOX_POST) st.post += 1;
      engine.save?.();
      lastMsg = `post:${st.post}`;
      returnToPost(engine);
    },
  });
}

/** IM "dance": danceStart, then 7-10 s of dance. */
function dance(engine) {
  if (rt.mode === 'dance') return say(engine, BUTLER_STRINGS.alreadyDancing);
  if (!view?.butler || rt.mode === 'interacting') return say(engine, BUTLER_STRINGS.danceFail);
  rt.mode = 'dance';
  rt.danceFaster = 0;
  rt.modeUntil = performance.now() + (7 + Math.random() * 3) * 1000 + 833;
  setClip(engine, 'danceStart', { loop: false, then: () => setClip(engine, 'dance') });
  lastMsg = 'dance';
  publish(engine, true);
}

/** IM "faster": dance → fastDance → fall over. */
function faster(engine) {
  if (rt.mode !== 'dance') return say(engine, butlerText('fasterFailList'));
  if (view?.butler?.clip === 'fastDance') {
    rt.modeUntil = performance.now() + 5633;
    setClip(engine, 'fall', { loop: false, then: () => { rt.mode = 'idle'; setClip(engine, 'idle0'); } });
    say(engine, butlerText('fasterFall'));
  } else {
    setClip(engine, 'fastDance');
    rt.modeUntil = Math.max(rt.modeUntil, performance.now() + 4000);
  }
}

function jump(engine) {
  if (view?.butler?.clip === 'jump') return say(engine, BUTLER_STRINGS.alreadyDoingIt);
  if (!reactionAllowedLoose()) return say(engine, BUTLER_STRINGS.jumpFail);
  oneOff(engine, 'jump');
}

/** IM "zombie": "braains", then a zombie walk (walk3) away from you. */
function zombie(engine) {
  say(engine, 'braains');
  const p = engine.player;
  const away = p ? (rt.x >= p.x ? rt.x + 240 : rt.x - 240) : rt.x + 240;
  startWalk(engine, away, { clip: 'walk3' });
}

/**
 * give: pick a pack stack and a count, confirm, then the old gift comes back. `pre` ({ cls, count, copy })
 * is a stack dropped on the Butler (G972, bag_butler.js give is_drop_target): it starts chosen.
 * R18 (G974): a class whose copies differ offers each (js/copy-picks.js); the one chosen is the one
 * that leaves (bag_butler.js give took the itemstack chosen).
 */
function giveMenu(engine, pre = null) {
  const kept = pre ? keptWhy(pre.cls, { n: pre.count || 1, copy: pre.copy ?? null }) : '';
  if (kept) return engine.toast?.(kept);
  const slots = listPackItemSlots(engine.inv).filter((s) => {
    if (!giftable(s.classTsid)) return false;
    if (s.classTsid === pre?.cls) return true;
    return TOOL_CONDITION_CATALOG[s.classTsid]
      ? (keptCopies(s.classTsid)?.length ?? keptLeaves(s.classTsid)) > 0
      : !keptWhy(s.classTsid);
  });
  if (!slots.length) return line(engine, 'give:none', BUTLER_STRINGS.visitorGiftNoPrevious.trim(), 'Oh, ok.');
  const items = packPicks(engine.toolState, slots.map((s) => {
    const free = TOOL_CONDITION_CATALOG[s.classTsid] ? (keptCopies(s.classTsid)?.length ?? keptLeaves(s.classTsid)) : keptLeaves(s.classTsid);
    return { c: s.classTsid, label: s.label, count: s.count, icon: s.icon || itemIcon(s.classTsid), max: Math.max(1, Math.min(countItem(engine.inv, s.classTsid), s.classTsid === pre?.cls ? Infinity : free)), attrs: { 'data-butler-item': s.classTsid } };
  }), { unkept: true })
    .map((it) => (Number.isInteger(it.copy) ? { ...it, attrs: { ...it.attrs, 'data-butler-copy': it.copy } } : it));
  if (!items.length) return line(engine, 'give:none', BUTLER_STRINGS.visitorGiftNoPrevious.trim(), 'Oh, ok.');
  const droppedAt = pre ? items.filter((it) => it.c === pre.cls) : [];
  const dropped = droppedAt.find((it) => Number.isInteger(pre?.copy) && it.copies?.includes(pre.copy)) || droppedAt[0];
  let pick = dropped || items[0];
  let chosen = pick.c;
  // A dropped stack keeps the count dragged; else the shared rule's start (js/ui/count-chooser.js COUNT_STARTS butlerGive, #832).
  let count = dropped ? Math.max(1, Math.min(dropped.max || 1, Math.floor(Number(pre.count) || 1))) : countStart('butlerGive', pick.max);
  // #141: the shared item picker (js/ui/item-picker.js), the one Give and the Auction House use: this
  // grid was its model; it adds a search and the count badge, How many stays right under it.
  const render = (el) => {
    const picker = createItemPicker(document, {
      hook: 'butler',
      label: 'Your pack',
      countLabel: () => 'How many?',
      countVerb: 'Give',
      countHooks: { num: 'data-butler-count' },
      onPick: (it) => {
        pick = it;
        chosen = it.c;
        count = countStart('butlerGive', it.max);
        picker.update({ selected: it.key, count });
      },
      onCount: (n) => { count = n; },
      onConfirm: () => el.closest?.('#butler-dialog')?.querySelector('.bd-btn.primary')?.click(),
    });
    picker.update({ items, selected: pick.key ?? pickKey(chosen), count });
    el.append(picker.el);
    return picker.open();
  };
  openDialog(engine, {
    key: 'give',
    text: st.gift ? butlerText('visitorGiftTooltip', { param: itemName(st.gift.classTsid, st.gift.count) }) : BUTLER_STRINGS.visitorGiftNoPrevious.trim(),
    talk: false,
    extra: render,
    choices: [{ value: 'cancel', txt: 'Never mind.' }, { value: 'ok', txt: 'Give', primary: true }],
    onChoice: (v) => {
      if (v !== 'ok') return closeDialog(engine);
      const n = Math.max(1, Math.min(countItem(engine.inv, chosen), pick.max || Infinity, count));
      // G974: the copy's own wear and words go with it, and only alike copies merge with the old gift.
      const offer = giftOffer(st, { classTsid: chosen, count: n, names: itemName, stackMax: stackMax(chosen), ...leavingWire(engine.toolState, chosen, pick, n) });
      openDialog(engine, {
        key: 'give:confirm',
        text: offer.text,
        choices: [{ value: 'no', txt: 'Never mind.' }, { value: 'yes', txt: 'Take them!', primary: true }],
        onChoice: (answer) => {
          if (answer !== 'yes') return line(engine, 'give:no', BUTLER_STRINGS.visitorGiftNo, 'Bye');
          if (countItem(engine.inv, chosen) < n) return closeDialog(engine);
          const wire = leavingWire(engine.toolState, chosen, pick, n);
          // Ticket 112: in multiplayer the Butler's stock is the site's, so a visitor gets it while you are away.
          // #515: a stack dragged onto the Butler is the one given (a class with copies goes by its pick).
          const ds = pre?.ds?.cls === chosen ? pre.ds : null;
          // 2026-12-12: a Book goes to the Butler online once the site keeps its words (js/kept-with-you.js BOOK_WAIT).
          if (engine.mode === 'multiplayer' && keptLine(chosen)) return say(engine, keptLine(chosen), 3000);
          if (engine.mode === 'multiplayer' && giftHook) return giveThroughSite(engine, chosen, n, offer.returns === null, pick, wire, ds);
          if (engine.toolState && markLeaving(engine, chosen, pick, n)) takeCopies(engine.toolState, chosen, pick, n);
          else if (ds) takeDragged(engine, ds, n);
          removeItem(engine.inv, chosen, n);
          const out = setGift(st, { classTsid: chosen, count: n, stackMax: stackMax(chosen), ...wire });
          if (out.returned) {
            addItem(engine.inv, out.returned.classTsid, out.returned.count);
            receiveWire(engine.toolState, out.returned.classTsid, out.returned, out.returned.count);
          }
          engine.refreshPack?.();
          engine.save?.();
          closeDialog(engine);
          setTimeout(() => say(engine, out.text, 3000), 1200);
        },
      });
    },
  });
}

/**
 * Ticket 112 (multiplayer): the site takes the stack into the Butler's stock and
 * sends back an old gift of another class (onLeaveVisitorGift, onReturnOldGift);
 * the pack changes once the site says so, once per give (the trade slice's receipt).
 */
function giveThroughSite(engine, cls, n, keep, pick = null, wire = {}, ds = null) {
  closeDialog(engine);
  giftHook.give(engine, { c: cls, n, keep, ...wire }).then((a) => {
    if (!a?.ok) {
      say(engine, a?.text || BUTLER_STRINGS.visitorGiftNo, 3000);
      return;
    }
    // #1086: the receipt goes with the pack's change, in this turn (a write between them read the stack as kept).
    if (engine.query?.('ledgerReceipt', a.op, engine) !== false) {
      if (engine.toolState && markLeaving(engine, cls, pick, n)) takeCopies(engine.toolState, cls, pick, n);
      else if (ds) takeDragged(engine, ds, n);
      removeItem(engine.inv, cls, Math.min(n, countItem(engine.inv, cls)));
      if (a.got) {
        addItem(engine.inv, a.got.c, a.got.n);
        receiveWire(engine.toolState, a.got.c, a.got, a.got.n); // G974: the old gift comes back as it went
      }
    }
    st.gift = a.gift ? { classTsid: a.gift.c, count: a.gift.n, ...stackCopy(a.gift, a.gift.n) } : null;
    st.gifts = {};
    engine.refreshPack?.();
    engine.save?.();
    publish(engine, true);
    const text = st.gift && st.gift.count > 1 ? BUTLER_STRINGS.visitorGiftAcceptPlural : BUTLER_STRINGS.visitorGiftAccept;
    setTimeout(() => say(engine, text, 3000), 1200);
  }, () => say(engine, BUTLER_STRINGS.visitorGiftNo, 3000));
}

function giftable(cls) {
  const meta = ITEM_CATALOG[cls] || {};
  const tags = meta.tags || [];
  if (tags.includes('no_trade') || tags.includes('quest-item') || tags.includes('no_drop')) return false;
  if (/^(bag_|furniture_|trophy_)/.test(cls) || cls === BUTLER_BOX.CLASS) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Visitors (the Visiting Stone hand-off)
// ---------------------------------------------------------------------------

/**
 * A neighbour drops by (street-furniture-feature deliverVisitor): the Butler
 * takes the gift as a package and the line as a message, hands out the gift
 * you left for visitors, and IMs you (visitorNotifyOwnerHere). Returns false
 * when there is no Butler or it is full, so the letter goes to the mailbox.
 */
function receiveVisitor(engine, letter) {
  if (!st.owned || !letter) return false;
  const id = letter.neighbourId || neighbourIdFor(letter.sender);
  const out = takeVisitorDelivery(st, { from: id, fromName: letter.sender, attachment: letter.attachment, text: letter.text, now: Number(letter.deliveryAt) || now() });
  if (!out.ok) return false;
  recordVisitor(st, { id, name: letter.sender, now: Number(letter.deliveryAt) || now() });
  // Ticket 112: in multiplayer the gift is the site's stock, for real visitors only.
  if (engine.mode !== 'multiplayer') giveGiftTo(st, id);
  engine.pushActivity?.(`${butlerName(st)}: ${butlerText('visitorNotifyOwnerHere', { pc: letter.sender })}`);
  lastMsg = `visitor:${id}`;
  engine.save?.();
  if (view?.butler) {
    const text = packagesAndMessagesForOwner(st, { now: now() });
    if (text) greetTimers.push(setTimeout(() => say(engine, text, 4000), 2500));
  }
  publish(engine, true);
  return true;
}

function neighbourIdFor(name) {
  return NEIGHBOURS.find((n) => n.name === name)?.id || String(name || 'visitor').toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

/** For street-furniture-feature (one-way import, no cycle). */
/** G328 slice 2 (multiplayer): { owns(id), take(engine, id) -> Promise<boolean> } for real visitors' parcels. */
let parcelHook = null;
/** G367 (multiplayer): { list(engine) -> verbs, run(engine, id) } the Butler IM feature adds. */
let mpVerbs = null;
/** Ticket 112 (multiplayer): { give(engine, { c, n, keep }) -> Promise<{ ok, applied, got, gift, text }> } for the gift for visitors. */
let giftHook = null;


export const butlerApi = {
  owned: () => st.owned === true,
  /**
   * G328 slice 2, multiplayer only: the Butler's state, for features/neighbours-mp-feature.js to add
   * the parcels real visitors left (with the site's ids) and to read what it holds.
   */
  mpState: (engine) => (engine?.mode === 'multiplayer' ? st : null),
  /** neighbours-mp-feature: the site takes a parcel before the Butler hands it over. */
  setParcelHook(hook) {
    parcelHook = hook && typeof hook.owns === 'function' && typeof hook.take === 'function' ? hook : null;
  },
  /** Ticket 112, neighbours-mp-feature: the site keeps the gift for visitors. */
  setGiftHook(hook) {
    giftHook = hook && typeof hook.give === 'function' ? hook : null;
  },
  /** Ticket 112: the site's stock and visits were put into the state (applyButlerStock); redraw. */
  stockArrived(engine) {
    if (engine?.mode !== 'multiplayer' || !st.owned) return;
    publish(engine, true);
  },
  /** After parcels arrive: the Butler (if it stands here) says what it holds, and the counts redraw. */
  parcelsArrived(engine) {
    if (engine?.mode !== 'multiplayer' || !st.owned) return '';
    const text = packagesAndMessagesForOwner(st, { now: now() });
    if (text && view?.butler && currentRoom(engine) === 'street') say(engine, text, 4000, { activity: true });
    publish(engine, true);
    return text;
  },
  /** butler.getLabel(pc) for the owner: the name, or "Butler". */
  label: () => (st.owned ? butlerName(st) : ''),
  /** G367: verbs on the Butler that only multiplayer has (features/butler-im-feature.js). */
  setMpVerbs(hook) {
    mpVerbs = hook && typeof hook.list === 'function' && typeof hook.run === 'function' ? hook : null;
  },
  /**
   * G367, multiplayer: the Butler says a line on the home street (sendBubbleAndChat): a bubble
   * over it when you stand there, a reply to a verb (speak true) or an announcement. False when
   * it is not drawn here.
   */
  streetSay(engine, text, ms = 5000) {
    if (engine?.mode !== 'multiplayer' || !st.owned || !view?.butler || currentRoom(engine) !== 'street') return false;
    command();
    say(engine, text, ms);
    return true;
  },
  receiveVisitor: (engine, letter) => receiveVisitor(engine, letter),
  /** street-furniture-feature tells the hints whether visits are on and opt-in is open. */
  setVisitState(allowed, canOptIn) {
    if (typeof allowed === 'function') visitsAllowed = allowed;
    if (typeof canOptIn === 'function') canOptInFn = canOptIn;
  },
  /**
   * For quest rooms whose end NPC is the Butler (quest-rooms/clubhouse.js):
   * bag_butler.js doQuests runs when the owner comes home within 600 px or
   * walks into the far hit box (550 px). Ready when the owner is on the home
   * street within FAR_DIST, the intro and the arrival greeting are over, and
   * nothing else is open.
   */
  questReady(engine) {
    const v = view?.butler;
    const p = engine.player;
    if (!st.owned || !st.introDone || !v || v.container.destroyed || !p) return false;
    if (currentRoom(engine) !== 'street' || rt.greeting || dialogOpen() || engine.busy?.({ ignoreHome: true })) return false;
    if (rt.mode === 'dance' || rt.mode === 'interacting') return false;
    if (rt.greetedAt && performance.now() - rt.greetedAt < QUEST_AFTER_GREETING_MS) return false;
    return Math.abs(p.x - rt.x) <= BUTLER.FAR_DIST;
  },
  /**
   * Hi signs (js/features/hi-signs-feature.js): the Butler's half of the
   * state (butler_emotes.js props, saved with the Butler), where it stands,
   * its bubble, and the far-hit-box hook that makes it say hi.
   */
  hiState: () => (st.owned ? st.hi : null),
  hiSpot(engine) {
    const v = view?.butler;
    if (!st.owned || !v || v.container.destroyed || currentRoom(engine) !== 'street') return null;
    return { x: v.container.x, y: v.container.y, top: v.container.y - BUTLER_HI_TOP, target: v.target };
  },
  /** Seconds since you came onto the home street (stats_get_last_street_visit). */
  hiStreetSecs: () => (rt.enteredAt ? (performance.now() - rt.enteredAt) / 1000 : 0),
  /** sayHiHint waits while the Butler is in a conversation (convo_text / interacting). */
  hiBusy: () => dialogOpen() || rt.mode === 'interacting' || Boolean(rt.greeting),
  /** sendBubbleAndChat: a bubble over the Butler and a line in your log. */
  hiSay(engine, text, ms = 5000) {
    if (!view?.butler) return;
    command();
    say(engine, text, ms, { activity: true });
  },
  setHiHooks(hooks) {
    hiHooks = hooks && typeof hooks === 'object' ? hooks : {};
  },
  /** The Butler hears about it: faces you and talks while the quest completion shows. */
  hearQuest(engine, questId) {
    if (!view?.butler || !st.owned) return null;
    command();
    if (engine.player) faceX(engine.player.x);
    if (reactionAllowedLoose() || reactionAllowed()) oneOff(engine, 'talk');
    lastMsg = `quest:${questId}`;
    publish(engine, true);
    return { name: butlerName(st), portrait: butlerPortrait() };
  },
};
/** Let the arrival greeting's lines play before a quest turn-in covers them (greetNow's follow-up comes at 3.8 s). */
const QUEST_AFTER_GREETING_MS = 5000;
/** The top of the Butler's head above its feet (the 1x looks' anchor: 122 of 141 px). */
const BUTLER_HI_TOP = 122;
let hiHooks = {};

// ---------------------------------------------------------------------------
// QA
// ---------------------------------------------------------------------------

function publish(engine, force = false) {
  const t = performance.now();
  if (!force && t < publishAt) return;
  publishAt = t + 250;
  const c = butlerCounts(st);
  engine.setData('butlerState', st.owned ? 'butler' : view?.box ? 'box' : pendingOpenAt ? 'opening' : 'none');
  engine.setData('butlerName', butlerName(st));
  engine.setData('butlerLook', st.look);
  engine.setData('butlerParts', BUTLER_PART_ORDER.map((k) => st.parts[k]).join(','));
  engine.setData('butlerArt', view?.butler ? (view.butler.rig ? `rig@${BUTLER_RIG_SCALE}x` : `oga:${BUTLER_FALLBACK.look}`) : '');
  const boxSprite = view?.box?.sprite;
  engine.setData('butlerX', st.owned && view?.butler ? String(Math.round(rt.x)) : boxSprite && !boxSprite.destroyed ? String(Math.round(boxSprite.x)) : '');
  engine.setData('butlerPost', st.owned ? String(Math.round(postX())) : '');
  engine.setData('butlerAnim', view?.butler?.clip || '');
  engine.setData('butlerMode', rt.mode);
  engine.setData('butlerDir', st.owned && view?.butler ? rt.dir : '');
  engine.setData('butlerPackages', String(c.packages));
  engine.setData('butlerMessages', String(c.messages));
  engine.setData('butlerGift', st.gift ? `${st.gift.classTsid}:${st.gift.count}` : '');
  engine.setData('butlerDialog', dialogOpen() ? (dialog.dataset.step || 'open') : 'closed');
  engine.setData('butlerLast', lastMsg);
  engine.setData('butlerVisitors', Object.keys(st.visitors).join(','));
  engine.setData('butlerBoxRead', st.boxRead ? '1' : '0');
}

let demoOwnedDone = false;
/** &butlerdemo=owned: a Butler at home while you play elsewhere (Visiting Stone QA); &butlername=. */
function ownedDemo(engine) {
  demoOwnedDone = true;
  if (String(engine.param('butlerdemo') || '').toLowerCase() !== 'owned' || st.owned) return;
  createButler(st, { now: now(), rand: () => 0 });
  st.introDone = true;
  if (engine.param('butlername')) renameButler(st, engine.param('butlername'));
  engine.save?.();
}

/**
 * Part choices from QA params: &butlerlook=v10|v11|v22|v12 (the OGA
 * combinations) or random (&butlerseed=N), &butlerparts=skull:skull3,face:face5,...
 */
function paramParts(engine) {
  const look = String(engine.param?.('butlerlook') || '').toLowerCase();
  let parts = null;
  if (BUTLER_LEGACY_LOOKS[look]) parts = { ...BUTLER_LEGACY_LOOKS[look] };
  else if (look === 'random') {
    let a = Number(engine.param?.('butlerseed')) || Date.now();
    parts = randomButlerParts(() => {
      a = (a * 1103515245 + 12345) % 2147483648;
      return a / 2147483648;
    });
  }
  const raw = String(engine.param?.('butlerparts') || '');
  if (raw) {
    parts ||= { ...st.parts };
    for (const pair of raw.split(',')) {
      const [k, v] = pair.split(':');
      if (BUTLER_OPTIONS[k]) parts[k] = v;
    }
  }
  return parts;
}

function demoSetup(engine) {
  const kind = String(engine.param('butlerdemo') || '').toLowerCase();
  if (!kind || kind === 'owned' || demo) return;
  demo = { kind };
  if (kind === 'box') {
    st = createButlerState();
  } else if (!st.owned) {
    createButler(st, { now: now(), rand: () => 0 });
    st.introDone = true;
    st.createdAt = now();
  }
  const forced = paramParts(engine);
  if (forced && st.owned) setButlerParts(st, forced);
  const away = Number(engine.param('butleraway'));
  if (Number.isFinite(away) && away > 0 && st.owned) st.lastOwnerVisit = now() - away * BUTLER.GAME_DAY_MS;
  if (kind === 'parcel' && st.owned && !st.packages.length) {
    const dorrit = neighbourById('dorrit');
    const t = now() - 5 * 60_000;
    takeVisitorDelivery(st, { from: dorrit.id, fromName: dorrit.name, attachment: dorrit.visitorGift, text: dorrit.visitor, now: t });
    recordVisitor(st, { id: dorrit.id, name: dorrit.name, now: t });
  }
  rt.x = postX();
  engine.save?.();
  const auto = engine.param('butlerautoplay');
  if (auto) autoplay = { mode: String(auto).toLowerCase(), phase: 'start', at: performance.now() + 2500, msg0: lastMsg };
}

function clickChoice(value) {
  const b = dialog?.querySelector(`[data-butler-choice="${value}"]`) || dialog?.querySelector('.bd-btn.primary');
  b?.click();
  return Boolean(b);
}

function autoplayStep(engine) {
  if (!autoplay || performance.now() < autoplay.at) return;
  const say2 = (s) => engine.setData('butlerAutoplay', s);
  const later = (ms) => {
    autoplay.at = performance.now() + ms;
  };
  // G971: the mode is one step, logged only when the Butler's state shows it (ok); else hollow:<word>.
  // A mode with steps of its own (gift) keeps its log on autoplay.log; the mode's name is its last step.
  const done = (s = 'done', ok = true) => {
    const log = autoplay.log || autoplayLog([autoplay.mode]);
    log.step(autoplay.mode, ok);
    say2(log.finish(s));
    autoplay = null;
  };
  const said = () => lastMsg !== autoplay.msg0;
  const m = autoplay.mode;
  if (autoplay.phase === 'start') {
    if (!view) return later(300);
    if (m === 'box') {
      if (!view.box) return done('nobox');
      readLabel(engine, 0);
      autoplay.phase = 'label';
      return later(700);
    }
    if (!view.butler) return later(300);
    autoplay.phase = ['greet', 'parcel', 'parceldone', 'offer', 'offeraccept'].includes(m) ? 'greeting' : 'go';
    return later(500);
  }
  if (autoplay.phase === 'greeting') {
    // Wait for the arrival greeting and its follow-up line.
    if (rt.greeting || !rt.greetedAt) return later(300);
    autoplay.phase = 'go';
    return later(m === 'greet' ? 300 : 6000);
  }
  if (m === 'box') {
    if (autoplay.phase === 'label') {
      if (dialogOpen()) {
        clickChoice('next');
        return later(500);
      }
      openBox(engine);
      autoplay.phase = 'intro';
      say2('opening');
      return later(3500);
    }
    if (autoplay.phase === 'intro') return done(st.owned ? 'intro' : 'noowner');
  }
  if (autoplay.phase !== 'go') return;
  switch (m) {
    case 'greet':
      return done('greeted', Boolean(rt.greetedAt));
    case 'parcel':
    case 'parceldone':
      if (!autoplay.opened) {
        autoplay.opened = true;
        runButlerVerb(engine, 'retrieve_packages');
        return later(900);
      }
      if (dialogOpen() && dialog.dataset.step === 'retrieve') {
        // The "nothing for you" line opens a 'none' step instead: no parcel was handed over.
        autoplay.retrieved = true;
        clickChoice('ok');
        return later(m === 'parcel' ? 600 : 900);
      }
      if (m === 'parcel') return done('holding', autoplay.retrieved === true);
      if (dialogOpen()) {
        clickChoice('ok');
        return later(700);
      }
      return done('received', autoplay.retrieved === true);
    case 'rename':
      if (!autoplay.opened) {
        autoplay.opened = true;
        nameMenu(engine);
        return later(700);
      }
      if (dialog?.dataset.step === 'name') {
        const input = dialog.querySelector('[data-bd-input]');
        input.value = engine.param('butlername') || 'Jeeves';
        autoplay.name = input.value;
        clickChoice('ok');
        return later(600);
      }
      // renameButler can refuse the name (the dialog then just closes).
      return done('named', Boolean(autoplay.name) && butlerName(st) === autoplay.name);
    case 'offer':
    case 'offeraccept':
      // Join the Club from the Butler: lift the QA save to the inc_stats threshold, wait for doQuests.
      if (!autoplay.opened) {
        autoplay.opened = true;
        const need = questXp('join_club');
        if (engine.pc && (Number(engine.pc.xp) || 0) < need) engine.pc.xp = need;
        rt.offerAsked = false;
        return later(800);
      }
      if (!String(lastMsg).startsWith('offer:join_club')) return later(500);
      if (m === 'offeraccept' && lastMsg === 'offer:join_club') {
        engine.acceptOpenOffer?.();
        return later(1200);
      }
      return done(lastMsg);
    case 'look':
    case 'customize':
    case 'discard':
      // The Customizer: step Head and Face on, Body back, then Save (or close: discard).
      // &butlerautoplay=customize holds the dialog open after the steps.
      if (!autoplay.opened) {
        autoplay.opened = true;
        autoplay.steps = ['skull:1', 'skull:1', 'face:1', 'bod:-1', 'closeLeg:1'];
        customize(engine);
        return later(900);
      }
      if (autoplay.steps.length) {
        dialog?.querySelector(`[data-butler-step="${autoplay.steps.shift()}"]`)?.click();
        return later(350);
      }
      if (m === 'customize') return done('customize', dialogOpen());
      if (m === 'discard') {
        closeDialog(engine, 'close');
        return done('discard', lastMsg === 'customize:discarded');
      }
      clickChoice('save');
      return done('look', String(lastMsg).startsWith('customize:'));
    case 'talk':
      talkTo(engine);
      return done('service', said() || dialogOpen());
    case 'joke':
      joke(engine, 1);
      // A joke opens its own dialogue (openDialog joke:<i>:0), no spoken line.
      return done('joke', dialogOpen() || said());
    case 'dance':
      dance(engine);
      return done('dancing', lastMsg === 'dance');
    case 'hint':
      maybeHint(engine, true);
      return done('hint', said());
    case 'birthday': {
      // A game year (308 game days) before today, or &butlerborn=<ms>: today is its Ur-day.
      const born = Number(engine.param?.('butlerborn')) || Date.now() - 4_435_200_000;
      st.birthdayDay = '';
      maybeBirthday(engine, born);
      return done('birthday', dialogOpen());
    }
    case 'rook':
      // G799: the Rook alert now, whatever the clocks (an attack must be under way: &rookdemo=attack elsewhere).
      maybeRookAlert(engine, true);
      return done('rook', said());
    case 'tower':
      maybeChatter(engine, { force: true, towerLevel: true });
      return done('tower', said());
    case 'turn': {
      // lookAtPlayer with its back to you: turnBack (held), facePlayer 1.5 s later: turnFront.
      const p = engine.player;
      const toward = () => (p && p.x < rt.x ? 'left' : 'right');
      if (!autoplay.opened) {
        autoplay.opened = true;
        rt.mode = 'attending';
        rt.dir = toward() === 'left' ? 'right' : 'left';
        setClip(engine, 'idle0');
        say2(lookAtPlayer(engine, p) ? 'turning' : 'noturn');
        return later(2800);
      }
      return done(rt.dir === toward() ? 'turned' : 'notturned');
    }
    case 'walk':
      // A stroll 220 px right on its own walk cycle (walk4), and back.
      if (!autoplay.opened) {
        autoplay.opened = true;
        autoplay.back = rt.x;
        command();
        startWalk(engine, rt.x + 220);
        say2('walking');
        return later(400);
      }
      if (rt.mode === 'walk') {
        autoplay.walked = (autoplay.walked || 0) + 1;
        return later(250);
      }
      if (autoplay.back != null) {
        const x = autoplay.back;
        autoplay.back = null;
        command();
        startWalk(engine, x);
        return later(400);
      }
      return done('walked', autoplay.walked > 1);
    case 'visitors':
      whoVisited(engine);
      return done('visitors', said() || dialogOpen());
    case 'mailbox':
      accessMailbox(engine);
      return done('mailbox', lastMsg === 'mailbox');
    case 'gift':
      // G971: pick 3 Cherries, confirm, then the Butler holds them. A closed dialog keeps its last
      // step's name, so each step also needs the dialog open (it used to click a hidden Yes forever).
      if (!autoplay.opened) {
        autoplay.opened = true;
        autoplay.log = autoplayLog(['pick', 'confirm', 'gift']);
        autoplay.tries = 0;
        addItem(engine.inv, 'cherry', 3);
        autoplay.cherries = countItem(engine.inv, 'cherry');
        giveMenu(engine);
        return later(800);
      }
      if (dialogOpen() && (dialog.dataset.step === 'give' || dialog.dataset.step === 'give:confirm')) {
        autoplay.tries += 1;
        if (autoplay.tries > 6) return done(`stuck:${dialog.dataset.step}`);
      }
      if (dialogOpen() && dialog.dataset.step === 'give') {
        dialog.querySelector('[data-butler-item="cherry"]')?.click();
        const tile = dialog.querySelector('[data-butler-item="cherry"]');
        const input = dialog.querySelector('[data-butler-count]');
        if (input) {
          input.value = '3';
          input.dispatchEvent(new Event('change'));
        }
        autoplay.log.step('pick', tile?.getAttribute('aria-pressed') === 'true' && input?.value === '3');
        clickChoice('ok');
        return later(700);
      }
      if (dialogOpen() && dialog.dataset.step === 'give:confirm') {
        autoplay.log.step('confirm', true);
        clickChoice('yes');
        return later(1800);
      }
      return done('gift', countItem(engine.inv, 'cherry') === autoplay.cherries - 3 && st.gift?.classTsid === 'cherry' && st.gift.count >= 3);
    default:
      return done('unknown');
  }
}

// ---------------------------------------------------------------------------
// Feature
// ---------------------------------------------------------------------------

/**
 * G972: a pack stack dropped on your own Butler opens "give" with it chosen (bag_butler.js give,
 * drop_tip "Ask the Butler to give this to visitors"; conditions: refused while the Butler talks).
 */
let ownDropOff = null;
function installOwnButlerDrop(engine) {
  ownDropOff?.();
  const gameCanvas = () => document.querySelector?.('#game-root > canvas') || null;
  ownDropOff = registerOwnButlerDrop({
    engine,
    scope: gameCanvas,
    butlerAt(x, y) {
      if (!view?.butler?.target || !st.owned) return null;
      const canvas = gameCanvas();
      const p = canvas && worldPoint(engine, canvas, x, y);
      if (!p || engine.interactableAt?.(p.x, p.y)?.classId !== BUTLER.CLASS) return null;
      return { target: view.butler.target, mine: true, give: true, busy: rt.mode === 'interacting' && !!dialog };
    },
    takes: giftable,
    give: ({ cls, count, copy, ds }) => giveMenu(engine, { cls, count, copy, ds }),
  });
}

export const butlerFeature = {
  id: BUTLER_FEATURE_ID,

  init(engine) {
    installQuestGate(engine);
    publish(engine, true);
    installOwnButlerDrop(engine);
  },

  save() {
    return serializeButlerState(st);
  },

  restore(slice) {
    st = normalizeButlerState(slice || {});
    rt.x = 0;
  },

  onStreetClear(engine) {
    clearView(engine);
  },

  /**
   * G231 (homes-feature shiftShownRoom): a left street expansion moved the
   * house `dx` in world x. The post is kept against the house (st.post is
   * house x relative), but the live x, a walk in progress and a box about to
   * open are world x, so they move with the street's stacks, piles and
   * Craftybot (inc_homes.js homes_yard_rebuild 2309-2335 only moves the left
   * edge; everything keeps its place beside the house). Null so every feature
   * hears it.
   */
  homeRoomShifted(room, dx) {
    if (shiftButlerRuntime(rt, room, dx) && pendingOpenAt) pendingOpenX += dx;
    return null;
  },

  onTick(dtMs, t, engine) {
    if (!engine.started) return;
    installQuestGate(engine);
    if (!demoOwnedDone) ownedDemo(engine);
    const tsid = engine.streetTsid;
    const room = currentRoom(engine);
    const arrived = room === 'street' && lastTsid !== HOME_STREET_TSID;
    const fromHouse = lastTsid === 'RH_HOME_INT';
    lastTsid = tsid;
    if (room && !view) {
      demoSetup(engine);
      spawnView(engine);
      if (arrived && st.owned && st.introDone) {
        // Home from Ur: the greeting walk. Out of the house: onPlayerEnter's line only.
        if (fromHouse) {
          st.lastOwnerVisit = now();
          const line = packagesAndMessagesForOwner(st, { mail: (engine.mailUnread?.() || 0) > 0, now: now() });
          if (line) greetTimers.push(setTimeout(() => say(engine, line, 4000, { activity: true }), 1200));
        } else greetOwner(engine);
      }
      publish(engine, true);
    } else if (!room && view && tsid !== HOME_STREET_TSID) {
      // #850: only once the home street is gone. A trip begun here ends the stay at home before the
      // street changes (engine.enter), and one that does not go through puts the stay back on the
      // same street: the Butler standing there is still the one.
      clearView(engine);
    }
    if (pendingOpenAt && performance.now() >= pendingOpenAt) finishOpen(engine);
    if (introAt && performance.now() >= introAt) doIntro(engine);
    if (view?.butler) tickButler(engine, dtMs);
    autoplayStep(engine);
    publish(engine);
  },

  verbsFor(target, engine) {
    if (target.classId === BUTLER_BOX.CLASS) {
      // butler_box.js: read label until it is read, then only open.
      return st.boxRead
        ? [{ id: 'open', label: 'open', enabled: true, reason: '', tooltip: 'Open the box', durationMs: 0 }]
        : [{ id: 'read_label', label: 'read label', enabled: true, reason: '', tooltip: 'Read the label', durationMs: 0 }];
    }
    if (target.classId === BUTLER.CLASS) return butlerVerbs(engine);
    return null;
  },

  runVerb(target, verbId, engine) {
    if (target.classId === BUTLER_BOX.CLASS) {
      if (verbId === 'read_label') readLabel(engine);
      else if (verbId === 'open') openBox(engine);
      return true;
    }
    if (target.classId === BUTLER.CLASS) {
      runButlerVerb(engine, verbId);
      return true;
    }
    return false;
  },

  /** QA / tests. */
  _state() {
    return { st, rt, view, dialogState };
  },
  _reset() {
    st = createButlerState();
    view = null;
    dialogState = null;
    demo = null;
    autoplay = null;
    lastTsid = null;
    demoOwnedDone = false;
    frameCache = new Map();
    rt.faceAt = 0;
  },
  _receiveVisitor(engine, letter) {
    return receiveVisitor(engine, letter);
  },
  _pendingOffer(engine) {
    return pendingButlerOffer(engine);
  },
};

