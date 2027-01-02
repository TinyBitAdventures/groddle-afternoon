/**
 * Rook attacks as a feature module (see js/feature-host.js). Rules live in
 * js/rook-attack.js (source anchors and solo adaptations are listed there).
 *
 * Flow on a street with a shrine (locations/inc_rook.js isRookable), once a
 * day (ROOK_SOLO: 24 h from a herald's start, then a random 3-20 min after
 * the player has been 2 min on the street and is not busy; the source's
 * admin.js schedule was hourly):
 * 1. Herald (30 s): the Forehorseman gallops in ringing his bells ("THE END
 *    IS NEIGH"), rook silhouettes cross the sky, the street dims, and the
 *    2011 "¡Der Rook iz Coming!" warning fades in twice.
 * 2. ROOK ATTACK! (crimson overlay, 0.5 s in, 3.25 s hold, 0.5 s out): the
 *    Rook hovers over the street (recovered glitch-overlays rook_fly_forward
 *    frames), the HUD badge shows the rook head (OGA rook_head states), the
 *    crimson health arc, the seven stun stars and the event feed. The
 *    recovered Rooks' Woods track plays as the attack cue.
 * 3. Stun: Focusing Orb -> Stun attack (or click the Rook). The orb rises
 *    over the avatar (Tiny Speck's focusing_orb_attack, its orb1-4 states
 *    as the count grows, G272) and the street joins it one at a time (un-rooked
 *    critters and trees, nearest first, then the shrine); release it by
 *    clicking the orb or Unleash, or it fires at 15 s. A beam strikes the
 *    Rook for the source 25..200 stun. The first attempt starts the 2-minute
 *    angry clock; 1000 stun = STUNNED!
 * 4. Wing beat (10 min idle, 2 min once angry): the Rook swoops at the
 *    camera, the screen shakes, everyone loses energy and mood, and each
 *    critter or tree is rooked with the wave's chance: half, three quarters,
 *    then all, and the third loses the fight (I720, js/rook-waves.js). You
 *    may be dizzy (slow) after it; online, who fought can be knocked down
 *    for up to 10 s until a friend helps them up.
 * 5. Stunned (2 min): Prime the shrine (10 s) and Strike the Rook with
 *    offerings; a shrine beam hits for 10% of base cost x10 (at least 100).
 *    Once in each stun hugs or kisses from an Emotional Bear hold it longer
 *    (I317).
 * 6. THE ROOK IS DEFEATED! (teal): the Rook flees, a rainbow, damage*2+50
 *    iMG, Rook Ranger if Rook Armor (Essence of Rookswort) is active.
 * 7. Aftermath: rooked critters and trees keep their state per street
 *    (engine.streetSlot) until revived: Revive (10 s, three doses) or Apply
 *    Balm (Rook Balm, 2.5 s, full revive). Rooked targets offer only those
 *    verbs (engine verbOverride hook). In multiplayer the balm is the site's
 *    ledger's to confirm (G335 slice 5): the realtime server uses one of its
 *    five points through ledger/use before the full revive, the revive share
 *    carries the ledger's word (the tube holds what it left), and without a
 *    balm the server refuses and the thing stays rooked for everyone.
 *
 * Engine hooks used (game.js): interactables, camera, stage, nudgeCamera,
 * query('verbOverride') in the verb menu and query('runVerbOverride') before
 * any verb runs.
 *
 * QA: ?autostart=1&fresh=1&rookdemo=herald|attack|aftermath
 *   &rookautoplay=1 drives each route (attack: full fight to defeat;
 *   =stunned stops at STUNNED!, =wingbeat forces a wing beat, =stun lands one
 *   stun, =love opens the hug window; aftermath: revives one target with three doses and balms another).
 *   &rookfx=hold keeps the current overlay up for screenshots; =swoop holds
 *   a wing-beat swoop at its closest point. QA starts neither check nor move
 *   the once-a-day clock (save nextAttackAt / lastHeraldAt).
 * A natural attack (no rookdemo) once its day is up: &rookwait=<s> drops the
 *   2-minute dwell and comes <s> seconds after the day is up (tools/playtest.mjs
 *   rook moves the save's nextAttackAt to now and uses it); the day still holds.
 * Canvas data: rookPhase, rookHealth, rookStun, rookClock, rookAngry,
 *   rookWingBeats, rookRooked, rookRookedKeys, rookOrb, rookLast, rookFeed,
 *   rookWave ("Wave 2 of 3"), rookCard (kind:button), rookDown (id:helper), rookHeld (ms),
 *   rookNextAttack (s to the day being up), rookArm (wait | off | dwell:<s> |
 *   armed:<s> | busy | start | active | qa), rookArmor, rookBalmPoints, rookDemo, rookArt, rookStats.
 */

import { itemName } from '../item-names.js?v=02574403';
import { slugsFromEffects } from '../speech-slugs.js?v=2fb98575';
import { addItem, countItem, ensureItem, removeItem, ITEM_CATALOG } from '../inventory.js?v=f2b875a0';
import { bindCountField, countKeyValue, countStart, countStepMarkup, isJustOneKey, justOneMarkup, openCountField } from '../ui/count-chooser.js?v=aa3089ab';
import { createSheetLoader, pixiSpeed } from '../sprite-sheets.js?v=c1e7c6b1';
import { landingY, nearestSurfaceY } from '../walk-surface.js?v=16fd1968';
import { donationValueFor } from '../shrines.js?v=e87b0c8f';
import { giantDisplayName } from '../giant-names.js?v=0e295891';
import { TRANT_META, trantStatusLabel } from '../trants.js?v=b9577da7';
import { hallStreetJob } from '../group-hall-street.js?v=e3313d1f';
import { hallRoomJob as machineRoomJob } from '../group-hall-room.js?v=455924f5';
import { hallRoomJob as hallClubJob } from '../group-hall-social.js?v=7d9994bc';
import { libraryJob } from '../group-hall-library.js?v=b98aeac4';
import {
  FOREHORSEMAN_LINES,
  ROOK_COLORS,
  ROOK_SCHEDULE_RULE,
  ROOK_SOLO,
  ROOK_SOURCE,
  ROOK_TEXT,
  applyReviveDose,
  applyStrike,
  canStrike,
  canStun,
  createRookAttack,
  defeatXpFor,
  forceRook,
  ROOK_LOOSE_KEY_BASE,
  isRookableClass,
  isTreeClass,
  rookKeyFor,
  normalizeRookSave,
  normalizeRookedSlot,
  orbJoinOrder,
  orbLookFor,
  resolveStun,
  rollWingBeat,
  rookClockS,
  rookBadgeHint,
  rookPresent,
  rookResponse,
  rookTrantState,
  applyDailyRule,
  createRookArm,
  scheduleAfterHerald,
  stepRookArm,
  soloCost,
  stepRookAttack,
  streetIsRookable,
  strikeBeamFor,
  strikeDamageFor,
  useBalmPoint,
} from '../rook-attack.js?v=ece35313';
import { shrinePrimeBonus } from '../imagination-effects.js?v=97efb054';
import { grantMoodXp } from '../mood-xp.js?v=ef83f02b';
import { forceMetabolic, gainMetabolic, loseEnergy, loseMood, topUpMetabolic } from '../metabolics.js?v=48f784bf';
import { displayTopOf, easeOutBack, itemstackOverlayPoint, playSheetOverlay, primeOverlayFrames } from '../overlay-art.js?v=41a46319';
import { OVERLAY_USES, playOverlay, playWindowOverlay, primeMoreOverlayFrames } from '../overlays.js?v=fdf747d6';
import { touchSources, uploadStats } from '../upload-pump.js?v=93c3c2ff';
import {
  MP_ROOK,
  MP_ROOK_TEXT,
  attackFromServer,
  missedEvents,
  resyncDue,
  attacksFromServer,
  offerAllowed,
  orbOf,
  primeBonusLevel,
  rookedFromServer,
  shareLine,
  shareOf,
  strikeDamage as mpStrikeDamage,
  syncKeys,
  syncObjs,
  serverKey,
} from '../rook-mp.js?v=309976ae';
import { ROOK_WAVES, ROOK_WAVE_TEXT, downFromServer, giveLove, loveWindow, nextWave, rookCard, waveChance } from '../rook-waves.js?v=6e0424ee';
import { createRookWavesView } from '../rook-waves-view.js?v=c3df96a3';
import { EMOTIONAL_BEAR_ITEM_ID, emotionalBearAnimationUrl } from '../emotional-bear.js?v=982d25a0';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { copyChargesLeft, copyFromLedger, keepsCopies, spendCopyCharge, verbCopy } from '../copy-charges.js?v=890bac64';
import { migrateClassValue } from '../tools.js?v=ea13537f';
import { playPotionBottle } from '../potion-bottle-fx.js?v=a8cb989d';
import { feedZone, placeRookBadge, unionBox } from '../rook-badge-place.js?v=e2bcbbaa';
import { drawRookStars, litStars, ROOK_STAR_SHAPES, ROOK_STARS, stepStunStars, stunStarsState } from '../rook-stun-stars.js?v=920d7d77';
import { frameTexture } from '../textures.js?v=11bd5173';
import { publicStreet } from '../shared-street.js?v=db8ffbbe';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { makeWorldLabel, markWorldLabel, WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { offlineLine, sharedOffline } from '../online-request.js?v=5fa7a635';

export const ROOK_FEATURE_ID = 'rook-attack';
/** The view the fight's screen art was laid out on; syncFront centres it in a wider one (g458). */
const VIEW_W = 960;
const VIEW_H = 408;
// The whole canvas: the pack allowance below the location viewport shows street too.
// The view grows with the window up to 1680 x 720 (js/location-view.js), so cover 720 + 132
// and SCREEN_PAD either side of the centred 960 px frame.
const SCREEN_H = 852;
const SCREEN_PAD = 400;
const PLAYER_LABEL = 'Ur';
const ORB_CLASS = 'focusing_orb';
const BALM_CLASS = 'potion_rook_balm';
/** The Balm pour playing on a rooked thing (verbStarted), stopped if the pour is cancelled. */
let balmPour = null;
const ARMOR_CLASS = 'essence_of_rookswort';
/** music_map ROOK_FLOCK (archive.org 'rook flight'): inc_rook.js:40 loops it for the whole attack. */
const ROOK_MUSIC = 'assets/audio/sfx/ROOK_FLOCK.mp3';
const ROOK_HOME = Object.freeze({ x: 580, y: 170, scale: 0.82 });
/**
 * The HUD badge (ROOKHUD): in the free play area's top right, under the top bar's pills and left of
 * the Social drawer (Modern), or at the 2012 header centre (Classic); js/rook-badge-place.js has the
 * rule. Its box is a notify zone while it shows, so the notices keep off it.
 */
export const ROOK_BADGE_ZONE = 'rook-badge';
/** A safety re-measure while the badge shows (the nameplate or the GPS can change under it). */
const BADGE_REMEASURE_MS = 2000;

const DIR = 'assets/sprites/rooks/';
const sheet = (file, fw, fh, cols, frames) => Object.freeze({ path: `${DIR}${file}`, fw, fh, cols, frames });

/** Exact cells (measured; see the skill's frame table). */
export const ROOK_SHEETS = Object.freeze({
  hover: sheet('rook-hover.webp', 496, 300, 6, 36),
  side: sheet('rook-side.webp', 296, 290, 6, 18),
  fore: sheet('forehorseman-frantic.webp', 191, 202, 8, 47),
  // emotional_bear.swf scene rooked_halo (frames 479-508): 30 frames of 124x46 in an 8 x 4 grid. Read
  // as 124x92 it played two frames stacked, and the last two cells came up half empty each loop.
  halo: sheet('rooked-halo.webp', 124, 46, 8, 30),
  piggy1: sheet('piggy-rooked1.webp', 88, 62, 10, 10),
  piggy2: sheet('piggy-rooked2.webp', 88, 62, 8, 24),
  chicken1: sheet('chicken-rooked1.webp', 148, 110, 1, 1),
  chicken2: sheet('chicken-rooked2.webp', 148, 110, 6, 27),
  bflyFly: sheet('butterfly-fly-rooked.webp', 70, 65, 14, 14),
  bflyRest: sheet('butterfly-rest-rooked.webp', 70, 65, 1, 1),
  kittySad: sheet('kitty-sad.webp', 136, 115, 6, 17),
  head_idle1: sheet('rook-head-idle1.webp', 108, 127, 9, 60),
  head_angry1: sheet('rook-head-angry1.webp', 108, 127, 9, 102),
  head_angry2: sheet('rook-head-angry2.webp', 108, 127, 9, 54),
  head_angry3: sheet('rook-head-angry3.webp', 108, 127, 9, 54),
  head_stun: sheet('rook-head-stun.webp', 108, 127, 8, 24),
  head_stunned: sheet('rook-head-stunned.webp', 108, 127, 8, 30),
  head_stunnedHit: sheet('rook-head-stunnedHit.webp', 108, 127, 8, 30),
  head_killShot: sheet('rook-head-killShot.webp', 108, 127, 8, 30),
  head_dead: sheet('rook-head-dead.webp', 108, 127, 1, 1),
  head_taunt: sheet('rook-head-taunt.webp', 108, 127, 8, 39),
});

/**
 * How the client played the rooked overlay: LisRookManager.as rook() shows emotional_bear's
 * rooked_halo in an ItemIconView 108 px wide, registered centre-bottom 12 px below the top of the
 * thing (positionRookedOverlay), faded in over 0.6 s. The scene is in the SWF's loopers, so
 * SSCollection.figureDefaultActionForFrameCollection loops all 30 frames at the SWF's 30 fps:
 * one second, seamless (its last frame leads into its first), with no intro clip.
 */
export const ROOKED_HALO = Object.freeze({ fps: 30, width: 108, overlap: 12, fadeMs: 600 });

/**
 * The rooked animals' clips as the server cycled them (setAndBroadcastState in rook.js 55-64 and
 * each class's onRooked / onRookedInterval: npc_piggy.js 1097-1129, npc_chicken.js 1397-1424,
 * npc_butterfly.js 1395-1423, npc_kitty_chicken.js 1239-1248): the clip set when it is rooked, then
 * the cycle, each for its ms. Their SWFs run at 30 fps; a clip loops only when the SWF lists it
 * in `loopers` (npc_piggy rooked1, npc_butterfly rest-rooked and fly-rooked), else it plays once
 * and holds its last frame until the next state.
 */
export const ROOKED_FPS = 30;
export const ROOKED_LOOPERS = Object.freeze(['piggy1', 'bflyFly', 'bflyRest']);
export const ROOKED_CADENCE = Object.freeze({
  npc_piggy: Object.freeze({ start: ['piggy1', 5000], cycle: [['piggy2', 1000], ['piggy1', 1000], ['piggy2', 1000], ['piggy1', 5000]] }),
  npc_chicken: Object.freeze({ start: ['chicken1', 2000], cycle: [['chicken2', 2000], ['chicken1', 2000]] }),
  npc_butterfly: Object.freeze({ start: ['bflyFly', 3000], cycle: [['bflyFly', 1200], ['bflyRest', 3000]] }),
  npc_kitty_chicken: Object.freeze({ start: ['kittySad', 2000], cycle: [['kittySad', 2000]] }),
});

// ---------------------------------------------------------------------------
// Runtime state
// ---------------------------------------------------------------------------

let save = normalizeRookSave();
let loader = null;
let engineRef = null;
let generation = 0;
let enteredAt = 0;
/** The schedule's runtime arm (js/rook-attack.js stepRookArm): never saved, so a reload never brings the Rook on arrival. */
let arm = createRookArm();
let armState = '';
let pendingApplied = false;
let keyOf = new WeakMap();
let classCounters = {};
let tracked = new Map(); // key -> { target, saved, halo, tick, clip }
let lastTalk = new Map(); // key -> ms
let lastScan = 0;
let lastAction = '';
let feedText = '';
let feedUntil = 0;
let publishAt = 0;
let demoMode = '';
let demoDone = false;
let autoplay = '';
let autoStep = 0;
let autoNextAt = 0;
let timeScale = 1;
let holdFx = false;
let holdSwoop = false;
let musicStop = null;
let musicFor = '';
let primed = null; // { target, until, damage, strikeAt }
let orb = null; // runtime orb
let offerPanel = null;
/** rook.go rookMaxCount: an online offering is at most 999 of a stack. */
const MP_OFFER_MAX = 999;
/** Multiplayer only (see the Multiplayer section): the server's attack for this street, or null in solo. */
let mp = null;

// Pixi parts
let ui = null; // screen layer
let fore = null; // { sprite, target, flipAt, speakAt, dir }
let silhouettes = [];
let artOverlays = []; // playSheetOverlay handles (G251)
let overlays = [];
let shakeUntil = 0;
let swoop = null;
let departing = null;
/** The badge's spot: measured on a change only (badgeKey, or badgeDirty from resize, zoom and skin events). */
let badgePlace = null;
let badgeKey = '';
let badgeDirty = true;
let badgeMeasuredAt = 0;
let badgeZoneKey = '';
let badgeCanvas = null;

const now = () => Date.now();

function slot(engine, tsid) {
  if (mp) return mp.slot;
  const raw = engine.streetSlot(ROOK_FEATURE_ID, tsid);
  const clean = normalizeRookedSlot(raw);
  raw.rooked = clean.rooked;
  raw.pendingBeats = clean.pendingBeats;
  return raw;
}

function active() {
  if (mp) return mp.attack;
  return save.active && !save.active.cleared ? save.active : null;
}

function here(engine) {
  const a = active();
  return a && a.tsid === engine.streetTsid ? a : null;
}

function armored() {
  return save.armorUntil > now();
}


/**
 * Pay or charge metabolics and iMG the way other features do (pc mutation + activity).
 * inc_rook.js 198-201, 741-792 and include/rook.js 185, 198 award with
 * stats_add_xp(n) / (n, false), so iMG takes the mood bonus; returns what landed.
 * G289: charges are metabolics_lose_energy / metabolics_lose_mood
 * (include/rook.js 19-21, 186-187, 199-200; inc_rook.js 795), refused while
 * dead; a gain would be metabolics_add_* (refused while dead or, for energy,
 * Super Pooped). Both stop at the tank, never a flat 100 (inc_metabolics.js
 * 40-53, 79-86, 108-122, 180-194).
 */
function grant(engine, { xp = 0, energy = 0, mood = 0 } = {}) {
  const pc = engine.pc;
  const landed = xp ? grantMoodXp(pc, xp) : 0;
  if (energy > 0) gainMetabolic(pc, 'energy', Math.round(energy));
  else if (energy < 0) loseEnergy(pc, Math.round(-energy));
  if (mood > 0) gainMetabolic(pc, 'mood', Math.round(mood));
  else if (mood < 0) loseMood(pc, Math.round(-mood));
  engine.updateHud();
  return landed;
}

function setFeed(text, ms = 5500) {
  feedText = text;
  feedUntil = now() + ms;
}

function rookLabel(target) {
  return target?.label || 'critter';
}

/** The class's name_single (npc_piggy.js 5 and the others), never a named animal's "A Piggy Named ...". */
const ROOK_SINGLE = Object.freeze({
  npc_piggy: 'Piggy', npc_chicken: 'Chicken', npc_butterfly: 'Butterfly', npc_batterfly: 'Batterfly', npc_kitty_chicken: 'Heli Kitty',
  trant_fruit: 'Fruit Tree', trant_bean: 'Bean Tree', trant_bubble: 'Bubble Tree', trant_egg: 'Egg Plant', trant_gas: 'Gas Plant',
  trant_spice: 'Spice Plant', wood_tree: 'Wood Tree', paper_tree: 'Paper Tree',
});
function rookSingle(target) {
  return ROOK_SINGLE[target?.classId] || rookLabel(target);
}

/** canRevive 359-375: given plus others' doses under way reach three (this player's own is not counted). */
function reviveFull(row, me) {
  const busy = (row?.busy || []).filter((id) => id !== me);
  return (row?.doses || 0) + busy.length >= ROOK_SOURCE.reviveHealers;
}

// ---------------------------------------------------------------------------
// Street scan, keys, rooked visuals
// ---------------------------------------------------------------------------

function rookableTargets(engine) {
  const list = engine.interactables || [];
  const out = [];
  for (const target of list) {
    if (!target || !isRookableClass(target.classId)) continue;
    if (!target.sprite || target.sprite.destroyed) continue;
    let key = keyOf.get(target);
    if (!key) {
      // The thing's own key (js/rook-attack.js rookKeyFor), never the order this scan met it in.
      key = rookKeyFor(target);
      if (!key) {
        const n = classCounters[target.classId] || 0;
        classCounters[target.classId] = n + 1;
        key = `${target.classId}:${ROOK_LOOSE_KEY_BASE + n}`;
      }
      keyOf.set(target, key);
    }
    out.push({ key, classId: target.classId, target, x: target.sprite.x, y: target.sprite.y });
  }
  return out;
}

function shrineTarget(engine) {
  return (engine.interactables || []).find((t) => String(t?.classId || '').startsWith('npc_shrine_')) || null;
}

function hasShrine(engine) {
  return Boolean(shrineTarget(engine) || engine.population?.shrine);
}

function rookedSubtitle() {
  return 'Rooked! It needs reviving';
}

/**
 * The platform line under a rooked flyer, where it lies (npc_butterfly.js onRooked 1395-1404:
 * apiGetPointOnTheClosestPlatformLineBelow(x, y - 1)); the nearest line when nothing is under it.
 */
function groundUnder(engine, x, y) {
  const below = landingY(engine.platforms, x, y);
  return Number.isFinite(below) ? below : nearestSurfaceY(engine.platforms, x, y + 40);
}

/** A shared animal held longer than this is held by the Rook (objects_creatures.go rookedHold). */
const ROOKED_PATH_HOLD_MS = 60 * 60 * 1000;

/**
 * Where a shared Chicken or Butterfly's path stopped when the Rook struck it, or null (solo, an
 * animal this server does not share, or a server that does not stop it). Every page draws it from
 * the same stopped path, so everyone sees it lie in the same place and go on from there.
 */
function rookedPathPoint(spr) {
  if (typeof spr?._pathPoint !== 'function' || !(Number(spr._pathHold?.()) > ROOKED_PATH_HOLD_MS)) return null;
  const p = spr._pathPoint();
  return Number.isFinite(p?.x) ? p : null;
}

/**
 * Lay a rooked animal at x: a Butterfly on the line under (x, y), a walker at y (game.js keeps it
 * on its floor). y null keeps its height.
 */
function layRooked(engine, target, x, y) {
  const spr = target.sprite;
  if (!Number.isFinite(x) || Math.abs(spr.x - x) < 0.5) return false;
  spr.x = x;
  if (target.classId === 'npc_butterfly') {
    const ground = groundUnder(engine, x, Number.isFinite(y) ? y : spr.y);
    if (Number.isFinite(ground)) spr._groundY = ground - 2;
  } else if (Number.isFinite(y)) {
    spr.y = y;
  }
  return true;
}

function applyRookedVisual(engine, entry) {
  const { target, key } = entry;
  if (tracked.has(key)) return;
  const spr = target.sprite;
  // It lies where the Rook struck it, not where the street spawned it on this visit: solo, the
  // spot its rooked row keeps (js/rook-attack.js rookedSpotOf); online, where its shared path stopped.
  const spot = mp ? null : slot(engine).rooked[key];
  const shared = rookedPathPoint(spr);
  const lay = shared || (Number.isFinite(spot?.x) && !isTreeClass(target.classId) ? spot : null);
  if (lay) layRooked(engine, target, lay.x, lay.y);
  const saved = {
    subtitle: target.subtitle,
    tint: spr.tint,
    textures: spr.textures,
    vx: spr.vx,
    ambient: spr._ambient,
    groundY: spr._groundY,
    x: spr.x,
    y: spr.y,
    speed: spr.animationSpeed,
    loop: spr.loop,
  };
  const row = { target, saved, halo: null, clipAt: 0, clip: '', step: -1 };
  tracked.set(key, row);
  target.subtitle = rookedSubtitle();
  const cls = target.classId;
  if (cls === 'npc_piggy' || cls === 'npc_chicken') {
    spr.vx = 0;
  } else if (cls === 'npc_butterfly') {
    spr.vx = 0;
    spr._ambient = false;
    // It drops to the line under it (npc_butterfly.js onRooked 1395-1404), not the nearest one.
    const ground = groundUnder(engine, spr.x, Number.isFinite(lay?.y) ? lay.y : spr.y);
    spr._groundY = Number.isFinite(ground) ? ground - 2 : (spr._groundY ?? engine.groundY);
  }
  // No tint (player report 2026-11-01: trees stayed red until hovered). The client marks a rooked
  // thing only with the rooked_halo overlay above it (LisRookManager.as rook(), ROOK_ANIMATION_NAME);
  // a rooked tree's own art changes through its health and maturity (trants.js onRooked 1140-1166),
  // and an animal through its rooked state (rook.js 55-64).
  setRookedClip(row, -1);
  addHalo(engine, row);
}

/** Step -1 is the clip set when it is rooked; 0.. walk the cadence's cycle. */
function setRookedClip(row, step) {
  const spr = row.target.sprite;
  if (!loader || !spr || spr.destroyed || typeof spr.gotoAndPlay !== 'function') return;
  const cadence = ROOKED_CADENCE[row.target.classId];
  if (!cadence) return;
  const [clip, hold] = step < 0 ? cadence.start : cadence.cycle[step % cadence.cycle.length];
  const def = ROOK_SHEETS[clip];
  // #1006: none while the sheet loads (lite mode): the pose before holds, asked again next step.
  const frames = def ? loader.clip(def) : [];
  if (!frames.length) return;
  const loop = ROOKED_LOOPERS.includes(clip);
  row.step = step;
  row.clipAt = now() + hold;
  // The same looping state again carries on where it is (a looping clip never jumps back to its
  // start); a clip that plays once starts over, as the kitty's 3sad does every 2 s.
  if (row.clip === clip && loop && spr.textures?.[0] === frames[0] && spr.playing) return;
  row.clip = clip;
  spr.textures = frames;
  spr.loop = loop;
  spr.animationSpeed = pixiSpeed(ROOKED_FPS);
  spr.gotoAndPlay(0);
}

/** Where the client hung the overlay: its bottom 12 px below the top of the thing's art. */
function placeHalo(row) {
  const spr = row.target.sprite;
  const art = Number(row.target.artHeight);
  const top = art > 0 ? spr.y - art : spr.y - Math.abs(spr.height || 0) * (Number(spr.anchor?.y) || 1);
  row.halo.x = spr.x;
  row.halo.y = top + ROOKED_HALO.overlap;
}

function makeHalo(engine) {
  const { PIXI } = engine;
  const halo = new PIXI.AnimatedSprite(loader.frames(ROOK_SHEETS.halo));
  anchorBottomCentre(halo, 'held');
  halo.animationSpeed = pixiSpeed(ROOKED_HALO.fps);
  halo.loop = true;
  halo.play();
  halo.scale.set(ROOKED_HALO.width / ROOK_SHEETS.halo.fw);
  halo.eventMode = 'none';
  engine.fxLayer.addChild(halo);
  return halo;
}

function addHalo(engine, row) {
  if (!loader || row.halo || !loader.clip(ROOK_SHEETS.halo).length) return;
  row.halo = makeHalo(engine);
  row.halo.alpha = 0;
  row.haloAt = now();
}

function removeRookedVisual(engine, key) {
  const row = tracked.get(key);
  if (!row) return;
  tracked.delete(key);
  const { target, saved } = row;
  const spr = target.sprite;
  if (row.halo && !row.halo.destroyed) row.halo.destroy();
  if (!spr || spr.destroyed) return;
  spr.tint = saved.tint ?? 0xffffff;
  if (saved.textures && typeof spr.gotoAndPlay === 'function') {
    spr.textures = saved.textures;
    spr.loop = saved.loop ?? true;
    spr.animationSpeed = saved.speed ?? spr.animationSpeed;
    spr.gotoAndPlay(0);
  }
  const cls = target.classId;
  if (cls === 'npc_piggy' || cls === 'npc_chicken') {
    // onRevived startMoving (npc_piggy.js 1090-1095): walk again, never at the creep of a hold that
    // was on when it was rooked (animal-mood-feature hold), which reads as walking in place.
    spr.vx = Math.abs(saved.vx) > 0.01 ? saved.vx : (Math.random() < 0.5 ? -0.45 : 0.45);
  } else if (cls === 'npc_butterfly') {
    spr.vx = saved.vx || 0;
    spr._ambient = saved.ambient;
    spr._groundY = saved.groundY;
  }
  if (TRANT_META[cls] && target.state) target.subtitle = trantStatusLabel(target.state, TRANT_META[cls]);
  else target.subtitle = saved.subtitle;
}

function syncRookedVisuals(engine, entries) {
  const s = slot(engine);
  const live = new Set();
  for (const entry of entries) {
    if (s.rooked[entry.key]) {
      live.add(entry.key);
      if (!tracked.has(entry.key)) applyRookedVisual(engine, entry);
    }
  }
  for (const key of [...tracked.keys()]) {
    const row = tracked.get(key);
    const dead = !row.target.sprite || row.target.sprite.destroyed || !(engine.interactables || []).includes(row.target);
    if (dead) {
      if (row.halo && !row.halo.destroyed) row.halo.destroy();
      tracked.delete(key);
    } else if (!live.has(key)) {
      removeRookedVisual(engine, key);
    }
  }
}

function updateRookedVisuals(engine) {
  const t = now();
  const p = engine.player;
  for (const [key, row] of tracked) {
    const spr = row.target.sprite;
    if (!spr || spr.destroyed) continue;
    if (row.target.classId === 'npc_kitty_chicken') {
      spr.x = row.saved.x;
      spr.y = row.saved.y;
      const sad = loader?.clip(ROOK_SHEETS.kittySad);
      if (sad?.length && spr.textures?.[0] !== sad[0]) setRookedClip(row, row.step);
    }
    if (row.clip && t >= row.clipAt) setRookedClip(row, row.step + 1);
    // #1006: the first rooked pose and the halo wait for their sheets (lite mode): asked again here.
    if (!row.clip) setRookedClip(row, -1);
    if (!row.halo) addHalo(engine, row);
    // Online it lies where its shared path stopped, whichever came first to this page: the Rook's
    // word or the path's.
    const shared = rookedPathPoint(spr);
    if (shared) layRooked(engine, row.target, shared.x, shared.y);
    // fullStop (include/rook.js 53-63): a rooked Piggy or Chicken stays put until it is revived.
    if (row.target.classId === 'npc_piggy' || row.target.classId === 'npc_chicken') spr.vx = 0;
    // Its label says so until then, whatever else relabels it (the mood ticks, the shared Piggy and
    // tree updates of street-objects-feature): the rook verbs are the only ones it offers.
    if (row.target.subtitle !== rookedSubtitle()) row.target.subtitle = rookedSubtitle();
    if (row.halo && !row.halo.destroyed) {
      placeHalo(row);
      row.halo.alpha = Math.min(1, Math.max(0, (t - (row.haloAt || 0)) / ROOKED_HALO.fadeMs));
    }
    // rookedCollision: a passing Glitch hears the plea.
    if (p && Math.abs(p.x - spr.x) < 70 && Math.abs(p.y - spr.y) < 140 && (lastTalk.get(key) || 0) < t) {
      lastTalk.set(key, t + 9000);
      const line = rookResponse(row.target.classId, 'rooked');
      if (line) engine.say(row.target, line, 3500);
    }
  }
}

/** Apply one wing beat to the loaded street: roll the wave's chance per target (js/rook-waves.js). */
function rookStreet(engine, rng = Math.random, force = false, chance = ROOK_SOURCE.rookChance) {
  const entries = rookableTargets(engine);
  const s = slot(engine);
  const hit = force
    ? entries.filter((e, i) => i % 2 === 0 && forceRook(s, e, now())).map((e) => e.key)
    : rollWingBeat(s, entries, now(), rng, chance);
  for (const key of hit) {
    const entry = entries.find((e) => e.key === key);
    if (entry && TRANT_META[entry.classId] && entry.target.state) rookTrantState(entry.target.state);
  }
  syncRookedVisuals(engine, entries);
  const cam = engine.camera;
  const first = entries.find((e) => hit.includes(e.key) && e.x > cam.x + 40 && e.x < cam.x + cam.w * 0.75);
  if (first) {
    const line = rookResponse(first.classId, 'rooked');
    if (line) engine.say(first.target, line, 3500);
  }
  engine.save();
  return hit;
}

// ---------------------------------------------------------------------------
// R59b: the fight's art on the GPU before the fight needs it
// ---------------------------------------------------------------------------

/**
 * Live report (2026-12-01, seven players in an attack): "big time lag, i couldn't really do
 * anything". Each sheet's sharp copy was fetched and uploaded the first time it was drawn: a new
 * head clip at every stun, hit and kill shot (about 50 MB each at 3x), the rooked clips at each
 * wing beat, so the uploads came exactly when players acted. From the herald (or arriving at a
 * fight under way) every sheet the fight can show is loaded at the copy its drawn size needs and
 * uploaded a few MB a frame (js/upload-pump.js), with the orb's and the glows' frames; they are
 * kept from the texture GC until the attack is over.
 */
const ROOK_PRELOAD_KEEP_MS = 3000;
/** The swoop's closest point: the Rook at ROOK_HOME.scale x (1 + 1.25) (updateRook). */
const ROOK_SWOOP_SCALE = 2.25;
/** The biggest silhouette (spawnSilhouettes: 0.11 to 0.2). */
const ROOK_SILHOUETTE_SCALE = 0.2;
/** The Forehorseman's scale (spawnForehorseman). */
const FORE_SCALE = 0.78;
/** The rooked clips each class can play (ROOKED_CADENCE). */
const ROOKED_SHEETS_BY_CLASS = Object.freeze(Object.fromEntries(Object.entries(ROOKED_CADENCE).map(([cls, c]) => [cls, [...new Set([c.start[0], ...c.cycle.map(([clip]) => clip)])]])));
let preload = null; // { street, defs, holds, keepAt, done }

const worldScale = (c) => {
  const m = c && !c.destroyed ? c.worldTransform : null;
  return m ? Math.hypot(m.a, m.b) || 1 : 1;
};

/** The fight's sheets on this street, each with the stage px per 1x px it is drawn at (at most). */
export function rookFightSheets(engine) {
  const out = new Map();
  const put = (key, scale) => { if (ROOK_SHEETS[key]) out.set(ROOK_SHEETS[key], Math.max(out.get(ROOK_SHEETS[key]) || 0, scale)); };
  const rookLayer = ui?.rookLayer;
  put('hover', worldScale(rookLayer) * ROOK_HOME.scale * ROOK_SWOOP_SCALE);
  put('side', worldScale(rookLayer) * ROOK_SILHOUETTE_SCALE);
  put('fore', worldScale(engine.entityLayer) * FORE_SCALE);
  put('halo', worldScale(engine.fxLayer) * (ROOKED_HALO.width / ROOK_SHEETS.halo.fw));
  const head = ui?.head && !ui.head.destroyed ? worldScale(ui.head) : worldScale(ui?.hud) * 0.92;
  for (const key of Object.keys(ROOK_SHEETS)) if (key.startsWith('head_')) put(key, head);
  const entity = worldScale(engine.entityLayer);
  for (const e of rookableTargets(engine)) {
    const clips = ROOKED_SHEETS_BY_CLASS[e.classId];
    if (!clips) continue;
    const s = Math.abs(Number(e.target?.sprite?.scale?.x) || 1);
    for (const clip of clips) put(clip, entity * s);
  }
  return out;
}

function startRookPreload(engine) {
  endRookPreload();
  if (!loader || !ensureUi(engine)) return;
  const sheets = rookFightSheets(engine);
  const defs = [...sheets.keys()];
  const layer = frontLayer(engine);
  const holds = [
    // The orb (playArt) in its first state, and the glow at every orb player's feet (G390).
    primeOverlayFrames(engine.PIXI, 'focusing_orb_attack', { layer, resolution: engine.resolution || 1, state: orbLookFor(0).state }),
    primeMoreOverlayFrames(engine.PIXI, 'avatar_power_up', { layer, state: OVERLAY_USES.avatar_power_up.state }),
  ];
  const mine = { street: engine.streetTsid, defs, holds, keepAt: 0, done: false };
  preload = mine;
  Promise.all([loader.preload(defs, { drawScale: (def) => sheets.get(def) }), ...holds.map((h) => h.ready)]).then(() => {
    if (preload !== mine) return;
    mine.done = true;
    const u = uploadStats();
    engine.setData?.('rookPreload', `done:${defs.length}:${u.maxFrameBytes}`);
    // QA: the copy each sheet got (1 = the 1x sheet) and the stage px per art px it was sized for.
    const keyOfDef = new Map(Object.entries(ROOK_SHEETS).map(([k, d]) => [d, k]));
    engine.setData?.('rookArtDensity', defs.map((def) => {
      const src = loader.source(def);
      return `${keyOfDef.get(def)}:${src?.hiresUpgrade ? src.hiresDensity || 3 : 1}@${(sheets.get(def) || 0).toFixed(2)}`;
    }).join(','));
  });
  engine.setData?.('rookPreload', `loading:${defs.length}`);
}

function endRookPreload() {
  if (!preload) return;
  for (const h of preload.holds) h.release();
  preload = null;
}

/** Each tick: preload while an attack is on this street (herald, fight or aftermath), keep it on the GPU, let go after. */
function stepRookPreload(engine, a, t) {
  // #2020: on Lite devices, unpin Rook fight sheets once aftermath begins instead of holding them 20 s.
  const on = Boolean(a && a.phase !== 'departed' && !(engine.liteMemory && a.phase === 'aftermath'));
  if (!on) {
    if (preload) {
      endRookPreload();
      engine.setData?.('rookPreload', '');
    }
    return;
  }
  if (!preload || preload.street !== engine.streetTsid) startRookPreload(engine);
  if (!preload || t < preload.keepAt) return;
  preload.keepAt = t + ROOK_PRELOAD_KEEP_MS;
  loader.keepAlive(preload.defs);
  for (const h of preload.holds) touchSources(h.sources());
}

// ---------------------------------------------------------------------------
// Screen layer (overlays, Rook, HUD badge)
// ---------------------------------------------------------------------------

function ensureUi(engine) {
  if (ui && !ui.root.destroyed) return ui;
  const stage = engine.stage;
  if (!stage) return null;
  const { PIXI } = engine;
  const root = new PIXI.Container();
  root.eventMode = 'passive';
  const sky = new PIXI.Graphics();
  sky.rect(-SCREEN_PAD, 0, VIEW_W + 2 * SCREEN_PAD, SCREEN_H).fill({ color: 0x1b1030, alpha: 1 });
  sky.alpha = 0;
  sky.eventMode = 'none';
  const rookLayer = new PIXI.Container();
  // In front of the hovering Rook, in world px (kept on the camera by
  // syncFront): the orb, its count and motes and the beams. The client flies
  // its rooks in a middle layer of the street (RookManager.as 1140-1170) and
  // draws pc_ and location_overlays over the street, so nothing it owns hides
  // them (G283).
  const front = new PIXI.Container();
  front.eventMode = 'passive';
  front.sortableChildren = true;
  const fxLayer = new PIXI.Container();
  fxLayer.eventMode = 'none';
  const tint = new PIXI.Graphics();
  tint.eventMode = 'none';
  const textLayer = new PIXI.Container();
  textLayer.eventMode = 'none';
  const hud = new PIXI.Container();
  hud.eventMode = 'none';
  root.addChild(sky, rookLayer, front, fxLayer, tint, textLayer, hud);
  // A street overlay: the interaction hint stays above it (game.js syncPromptLayer).
  root.label = 'world-overlay';
  stage.addChild(root);
  ui = { root, sky, rookLayer, front, fxLayer, tint, textLayer, hud, rook: null, head: null, headClip: '', headLock: 0, badge: null };
  buildHud(engine);
  syncFront(engine);
  return ui;
}

/** Keep the front layer on the world: its children use world px. */
function syncFront(engine) {
  const f = ui?.front;
  if (!f || f.destroyed) return;
  const cam = engine.camera;
  // The screen art (Rook, banners, silhouettes) keeps its 960 px layout, centred in a wider
  // view; the HUD layer is the view itself (view px from its top-left), where placeBadge puts
  // the badge. The front layer stays on the world.
  const spare = Math.max(0, Math.round(((cam.w || VIEW_W) - VIEW_W) / 2));
  ui.root.x = spare;
  if (ui.hud && !ui.hud.destroyed) ui.hud.x = -spare;
  f.x = -cam.x - spare;
  f.y = -cam.y;
}

/** The layer the Rook fight's own art goes on: in front of the Rook. */
function frontLayer(engine) {
  return ensureUi(engine)?.front || engine.fxLayer;
}

function textStyle(size, extra = {}) {
  return {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: size,
    fontWeight: '900',
    fill: 0xffffff,
    align: 'center',
    dropShadow: { alpha: 0.45, blur: 3, color: 0x000000, distance: 2 },
    lineJoin: 'round',
    ...extra,
  };
}

/**
 * The star arc's top over the head's centre: the 85 x 50 arc rings the disc's top, its middle
 * stars clear of the white disc (r 38), as the client's sat over the head with no disc behind them
 * (RookIncidentHeaderView.as 158-162: the health circle shows only below the arc).
 */
export const STARS_Y = -58;

/** The badge disc's radius, and half the width of the picture its ring is drawn in. */
const DISC_R = 38;
const RING_HALF = 48;

/**
 * W531: a canvas `w` x `h` view px, drawn at the screen's sharpness, as a sprite. The stage has no antialiasing, so a
 * circle drawn with Graphics had a stepped edge; a canvas smooths its own.
 */
function smoothSprite(PIXI, w, h, draw) {
  const k = (globalThis.devicePixelRatio || 1) > 1.4 ? 4 : 2;
  const canvas = globalThis.document?.createElement?.('canvas');
  const g = canvas?.getContext?.('2d');
  if (!g?.setTransform) return { sprite: new PIXI.Sprite(PIXI.Texture.EMPTY), texture: PIXI.Texture.EMPTY, k, repaint() {} }; // no canvas: nothing to draw on
  canvas.width = w * k;
  canvas.height = h * k;
  const paint = (...args) => {
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    draw(g, ...args);
  };
  paint();
  const texture = PIXI.Texture.from(canvas);
  const sprite = new PIXI.Sprite(texture);
  sprite.scale.set(1 / k);
  return { sprite, texture, k, repaint: (...args) => { paint(...args); texture.source.update(); } };
}

function paintDisc(g) {
  g.fillStyle = 'rgba(43, 27, 51, 0.22)';
  g.beginPath();
  g.arc(RING_HALF, RING_HALF + 3, DISC_R + 5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(RING_HALF, RING_HALF, DISC_R, 0, Math.PI * 2);
  g.fill();
}

/** The ring over the head's cut edge: white, then the health's lower half (grey, crimson for what is left). */
function paintRing(g, frac = 0) {
  const arc = (from, to, r, width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(RING_HALF, RING_HALF, r, from, to);
    g.stroke();
  };
  arc(0, Math.PI * 2, 35.5, 5, '#ffffff');
  arc(0, Math.PI, DISC_R - 1, 9, '#d8d0d6');
  if (frac > 0) arc(Math.PI - Math.PI * Math.min(1, frac), Math.PI, DISC_R - 1, 9, '#b0132f');
}

function buildHud(engine) {
  const { PIXI } = engine;
  const hud = ui.hud;
  hud.removeChildren();
  // The client's rook head sits in its header, above the location viewport
  // (RookIncidentHeaderView.as 640-651: x at the header centre, y 45). Classic
  // keeps that spot; Modern's header is the floating top bar, and the viewport's
  // top centre is where the stun orb rises (G283), so the badge docks in the free
  // area's top right (placeBadge, js/rook-badge-place.js).
  const badge = new PIXI.Container();
  const fallback = placeRookBadge({ view: { w: engine.camera?.w || VIEW_W, h: engine.camera?.h || VIEW_H }, scale: 1 });
  badge.x = fallback.x;
  badge.y = fallback.y;
  const disc = smoothSprite(PIXI, RING_HALF * 2, RING_HALF * 2, paintDisc);
  const ring = smoothSprite(PIXI, RING_HALF * 2, RING_HALF * 2, paintRing);
  for (const sp of [disc.sprite, ring.sprite]) sp.position.set(-RING_HALF);
  // G892: Tiny Speck's star arc and its eleven lit frames over the head (RookIncidentHeaderView.as 86-110).
  const stars = new PIXI.Container();
  // W531: drawn sharp from their own shapes (rook-stun-stars.js); each lit star is its own piece of one picture.
  const empty = smoothSprite(PIXI, ROOK_STARS.w, ROOK_STARS.h, (g) => drawRookStars(g, false));
  const gold = smoothSprite(PIXI, ROOK_STARS.w, ROOK_STARS.h, (g) => drawRookStars(g, true));
  const starsLit = new PIXI.Container();
  starsLit.visible = false;
  const litPieces = ROOK_STAR_SHAPES.map(([x, y, r]) => {
    const [l, t, b] = [Math.max(0, x - r - 2), Math.max(0, y - r - 2), Math.min(ROOK_STARS.h, y + r + 2)];
    return [0.5, 1].map((part) => {
      const right = part === 1 ? Math.min(ROOK_STARS.w, x + r + 2) : x;
      const box = [l, t, right - l, b - t].map((v) => Math.round(v * gold.k));
      const sp = new PIXI.Sprite(frameTexture(gold.texture.source, new PIXI.Rectangle(...box)));
      sp.scale.set(1 / gold.k);
      sp.position.set(box[0] / gold.k, box[1] / gold.k);
      starsLit.addChild(sp);
      return sp;
    });
  });
  stars.position.set(-Math.trunc(ROOK_STARS.w / 2), STARS_Y);
  stars.addChild(empty.sprite, starsLit);
  const head = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  head.anchor.set(0.5, 0.6);
  head.scale.set(0.92);
  const headMask = new PIXI.Graphics();
  headMask.circle(0, 0, 34).fill(0xffffff);
  head.mask = headMask;
  head.animationSpeed = pixiSpeed(24);
  const clock = new PIXI.Text({ text: '', style: textStyle(15, { fill: 0xfff3e0 }) });
  clock.anchor.set(0.5, 0);
  clock.y = 44;
  const phase = new PIXI.Text({ text: '', style: textStyle(11, { fill: 0xffe7a8, fontWeight: '800', letterSpacing: 1 }) });
  anchorBottomCentre(phase, 'text');
  // Above the stun stars (the arc's top star from STARS_Y), not over them.
  phase.y = STARS_Y - 2;
  const stamp = new PIXI.Text({ text: 'STUN!', style: textStyle(24, { fill: 0xffffff, stroke: { color: 0x2a1438, width: 5 } }) });
  stamp.anchor.set(1, 0.5);
  stamp.x = -52; // left of the docked badge, so it grows inward
  stamp.alpha = 0;
  const armor = new PIXI.Text({ text: '', style: textStyle(11, { fill: 0xbaf7d0, fontWeight: '800' }) });
  armor.anchor.set(1, 0.5);
  armor.x = -50;
  armor.y = -20;
  const feedBox = new PIXI.Graphics();
  const feed = new PIXI.Text({ text: '', style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: 12,
    fill: 0x4a4a52,
    align: 'center',
    wordWrap: true,
    wordWrapWidth: 270,
    lineHeight: 16,
  } });
  feed.anchor.set(0.5, 0);
  feed.x = fallback.feedX;
  feed.y = 70;
  badge.addChild(disc.sprite, headMask, head, ring.sprite, stars, phase, clock, stamp, armor, feedBox, feed);
  hud.addChild(badge);
  ui.badge = { root: badge, ring, stars, starsLit, litPieces, starState: stunStarsState(), head, clock, phase, stamp, armor, feedBox, feed, stampUntil: 0, feedX: fallback.feedX };
  badgeDirty = true;
  ui.head = head;
  badge.visible = false;
}

function setHeadClip(clip, { once = false, lockMs = 0 } = {}) {
  const head = ui?.head;
  if (!head || !loader) return;
  const def = ROOK_SHEETS[`head_${clip}`];
  if (!def) return;
  if (ui.headClip === clip && !once) return;
  if (now() < ui.headLock && !once) return;
  const frames = loader.clip(def);
  if (!frames.length) return;
  head.textures = frames;
  head.loop = !once;
  head.animationSpeed = pixiSpeed(24);
  head.onComplete = null;
  head.gotoAndPlay(0);
  ui.headClip = clip;
  if (lockMs) ui.headLock = now() + lockMs;
}

function baseHeadClip(a) {
  if (!a) return 'idle1';
  if (a.phase === 'dead') return 'dead';
  if (a.phase === 'stunned') return 'stunned';
  if (a.phase === 'angry') return a.angryState || 'angry1';
  return 'idle1';
}

function drawHud(engine, a) {
  const b = ui?.badge;
  if (!b) return;
  const show = Boolean(a && rookPresent(a));
  b.root.visible = show;
  if (!show) {
    releaseBadgeZone(engine);
    return;
  }
  const t = now();
  placeBadge(engine, t);
  // Health: the crimson lower arc. R59b: the ring is painted again only when the health changes, the disc never.
  const frac = a.maxHealth ? a.health / a.maxHealth : 0;
  if (b.arcFrac !== frac) {
    b.arcFrac = frac;
    b.ring.repaint(frac);
  }
  // Stun: the lit frame of rook_star_stars over the empty arc (updateStun, moveStars, onStarTick).
  const perc = a.phase === 'stunned' || a.phase === 'dead' ? 1 : a.maxStun ? a.stun / a.maxStun : 0;
  const shown = stepStunStars(b.starState, perc, t);
  b.starState = shown.state;
  b.starsLit.visible = shown.frame >= 0;
  if (shown.frame >= 0 && b.litFrame !== shown.frame) {
    b.litFrame = shown.frame;
    litStars(shown.frame).forEach((part, i) => b.litPieces[i].forEach((sp, whole) => { sp.visible = part === (whole ? 1 : 0.5); }));
  }
  b.starsLit.alpha = shown.alpha;
  engine.setData?.('rookStars', `${shown.frame + 1}:${shown.state.target + 1}`);
  const clip = baseHeadClip(a);
  if (t >= ui.headLock) setHeadClip(clip);
  const clockS = rookClockS(a, t);
  b.clock.text = a.phase === 'angry' || a.phase === 'stunned' ? fmtClock(clockS) : '';
  b.phase.text = a.phase === 'stunned' ? 'STUNNED' : a.phase === 'angry' ? (a.angryState === 'angry3' ? 'ATTACK IMMINENT' : 'ANGRY') : a.phase === 'dead' ? 'DEFEATED' : `HEALTH ${a.health}`;
  b.armor.text = armored() ? 'Rook Armor' : '';
  const stampLeft = b.stampUntil - t;
  b.stamp.alpha = stampLeft > 0 ? Math.min(1, stampLeft / 300) : 0;
  b.stamp.scale.set(1 + Math.max(0, stampLeft - 700) / 900);
  // Austin 2026-12-07: while STUNNED, the feed's box always carries what to do (rookBadgeHint), under any feed line.
  const hint = overlays.length ? '' : rookBadgeHint(a, { needsMartial: Boolean(mp) && !mpAlone() && !engine.learnedSkills?.includes(MP_ROOK.stunSkill) });
  if (b.hint !== hint) {
    b.hint = hint;
    engine.setData?.('rookHint', hint);
  }
  const feedLine = feedText && (t < feedUntil || holdFx) && !overlays.length;
  const showFeed = Boolean(feedLine || hint);
  b.feed.text = feedLine && hint ? `${feedText}\n${hint}` : feedLine ? feedText : hint;
  let feedH = 0;
  if (showFeed) feedH = Math.max(22, b.feed.height + 14);
  const box = showFeed ? `${b.feedX}:${feedH}` : '';
  if (b.feedDrawn !== box) {
    b.feedDrawn = box;
    b.feedBox.clear();
    if (showFeed) {
      b.feedBox.roundRect(b.feedX - 150, 64, 300, feedH + 2, 8).fill({ color: 0x000000, alpha: 0.1 });
      b.feedBox.roundRect(b.feedX - 150, 62, 300, feedH, 8).fill({ color: 0xf2f2f0, alpha: 0.96 });
    }
  }
  reserveBadgeZone(engine, feedH);
}

/** The page's rect in #game-root CSS px, or null when it is not laid out. */
function rootRect(el, rr) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  if (el.hidden || (typeof el.checkVisibility === 'function' && !el.checkVisibility({ visibilityProperty: true }))) return null;
  const r = el.getBoundingClientRect();
  if (!(r.width > 0) || !(r.height > 0)) return null;
  return { left: r.left - rr.left, top: r.top - rr.top, right: r.right - rr.left, bottom: r.bottom - rr.top };
}

function stageCanvas(root) {
  if (badgeCanvas?.isConnected) return badgeCanvas;
  badgeCanvas = root?.querySelector('canvas[data-view-width]') || root?.querySelector('canvas:not(.overlay-art):not(.lonely-fireworks):not(.lonely-portrait)') || null;
  return badgeCanvas;
}

/** Cheap inputs (no layout read): a change in any of them re-measures the badge's spot. */
function badgeInputs(engine, root, canvas) {
  const cam = engine.camera || {};
  const html = document.documentElement;
  return [
    cam.w, cam.h, canvas?.dataset?.stageScale || '', html?.dataset?.ui || '',
    root.style.getPropertyValue('--inset-r'), root.style.getPropertyValue('--inset-l'),
    globalThis.innerWidth, globalThis.innerHeight,
  ].join('|');
}

/**
 * Measure the page and place the badge (and its feed, stamp and armor line, which ride on it):
 * only when something it depends on changed, plus a slow safety re-measure.
 */
function placeBadge(engine, t = now()) {
  const b = ui?.badge;
  if (!b || typeof document === 'undefined') return;
  const root = document.getElementById('game-root');
  const canvas = stageCanvas(root);
  if (!root || !canvas) return;
  const key = badgeInputs(engine, root, canvas);
  if (!badgeDirty && key === badgeKey && badgePlace && t - badgeMeasuredAt < BADGE_REMEASURE_MS) return;
  badgeDirty = false;
  badgeKey = key;
  badgeMeasuredAt = t;
  const cam = engine.camera || {};
  const rr = root.getBoundingClientRect();
  const cr = canvas.getBoundingClientRect();
  const viewW = cam.w || VIEW_W;
  if (!(cr.width > 0) || !(rr.width > 0)) return;
  const cs = getComputedStyle(root);
  const px = (name, fallback) => {
    const v = parseFloat(cs.getPropertyValue(name));
    return Number.isFinite(v) ? v : fallback;
  };
  const classic = document.documentElement?.dataset?.ui === 'classic';
  // The top bar's whole row (not only its pills: the badge never sits in a gap between them), the
  // pills themselves, and the nameplate, the route GPS and the street minimap (G370) when they hang under the bar.
  const blockers = [];
  for (const el of [document.querySelector('.top-bar'), ...document.querySelectorAll('.top-bar .hud-pill'), document.getElementById('street-nameplate'), document.querySelector('.route-gps'), document.getElementById('street-minimap')]) {
    const r = rootRect(el, rr);
    if (r) blockers.push(r);
  }
  const pack = rootRect(document.getElementById('pack-row'), rr) || rootRect(document.getElementById('pack-bar'), rr);
  const place = placeRookBadge({
    mode: classic ? 'header' : 'dock',
    view: { w: viewW, h: cam.h || VIEW_H },
    scale: cr.width / viewW,
    origin: { x: cr.left - rr.left, y: cr.top - rr.top },
    root: { w: rr.width, h: rr.height },
    insetL: px('--inset-l', 0),
    insetR: px('--inset-r', 0),
    gap: px('--hud-inset', 8),
    blockers,
    floor: pack ? pack.top : rr.height,
  });
  place.scale = cr.width / viewW;
  place.origin = { x: cr.left - rr.left, y: cr.top - rr.top };
  badgePlace = place;
  b.root.x = place.x;
  b.root.y = place.y;
  b.feedX = place.feedX;
  b.feed.x = place.feedX;
  engine.setData?.('rookBadge', `${place.mode}:${place.x},${place.y}`);
  engine.setData?.('rookBadgeBox', [place.box.left, place.box.top, place.box.right, place.box.bottom].join(','));
}

/** The badge (and its feed while it shows) as a notify zone (engine.reserveZone, js/notify-view.js), set on a change only. */
function reserveBadgeZone(engine, feedH) {
  if (!badgePlace || typeof engine?.reserveZone !== 'function') return;
  const box = unionBox(badgePlace.box, feedH ? feedZone(badgePlace, badgePlace.scale, badgePlace.origin, feedH) : null);
  const k = [box.left, box.top, box.right, box.bottom].join(',');
  if (k === badgeZoneKey) return;
  badgeZoneKey = k;
  engine.reserveZone(ROOK_BADGE_ZONE, box);
  engine.setData?.('rookBadgeZone', k);
}

function releaseBadgeZone(engine) {
  if (!badgeZoneKey) return;
  badgeZoneKey = '';
  engine?.reserveZone?.(ROOK_BADGE_ZONE, null);
  engine?.setData?.('rookBadgeZone', '');
}

function fmtClock(s) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

/** vp_canvas + vp_overlay: a coloured fade over the location viewport with big copy. */
function showOverlay(engine, { txt, sub = '', color = ROOK_COLORS.crimson, inS = ROOK_SOURCE.overlayInS, holdS = ROOK_SOURCE.overlayHoldS, outS = ROOK_SOURCE.overlayOutS, alpha = ROOK_SOURCE.overlayAlpha } = {}) {
  if (!ensureUi(engine)) return;
  overlays.push({ txt, sub, color, inMs: inS * 1000, holdMs: holdS * 1000, outMs: outS * 1000, alpha, startedAt: 0 });
}

function updateOverlays(engine) {
  if (!ui) return;
  const { PIXI } = engine;
  const cur = overlays[0];
  ui.tint.clear();
  if (!cur) {
    ui.textLayer.removeChildren().forEach((c) => c.destroy());
    return;
  }
  const t = now();
  if (!cur.startedAt) {
    cur.startedAt = t;
    ui.textLayer.removeChildren().forEach((c) => c.destroy());
    const big = new PIXI.Text({ text: cur.txt, style: textStyle(46, { wordWrap: true, wordWrapWidth: 880 }) });
    big.anchor.set(0.5);
    big.x = VIEW_W / 2;
    big.y = VIEW_H * 0.43;
    ui.textLayer.addChild(big);
    if (cur.sub) {
      const sub = new PIXI.Text({ text: cur.sub, style: textStyle(21, { fontWeight: '800', wordWrap: true, wordWrapWidth: 560 }) });
      sub.anchor.set(0.5, 0);
      sub.x = VIEW_W / 2;
      sub.y = VIEW_H * 0.53;
      ui.textLayer.addChild(sub);
    }
  }
  let el = t - cur.startedAt;
  const total = cur.inMs + cur.holdMs + cur.outMs;
  if (holdFx && overlays.length === 1) el = Math.min(el, cur.inMs + cur.holdMs * 0.5);
  if (el >= total) {
    overlays.shift();
    ui.textLayer.removeChildren().forEach((c) => c.destroy());
    return;
  }
  let k = 1;
  if (el < cur.inMs) k = el / cur.inMs;
  else if (el > cur.inMs + cur.holdMs) k = 1 - (el - cur.inMs - cur.holdMs) / cur.outMs;
  ui.tint.rect(-SCREEN_PAD, 0, VIEW_W + 2 * SCREEN_PAD, SCREEN_H).fill({ color: cur.color, alpha: cur.alpha * k });
  ui.textLayer.alpha = Math.max(0, Math.min(1, k * 1.15));
}

function ensureRook(engine) {
  if (!ensureUi(engine)) return null;
  if (ui.rook && !ui.rook.destroyed) return ui.rook;
  if (!loader?.ready(ROOK_SHEETS.hover)) return null;
  const { PIXI } = engine;
  const rook = new PIXI.AnimatedSprite(loader.frames(ROOK_SHEETS.hover));
  rook.anchor.set(0.5, 0.42);
  rook.animationSpeed = pixiSpeed(15);
  rook.loop = true;
  rook.play();
  rook.x = ROOK_HOME.x;
  rook.y = -180;
  rook.scale.set(ROOK_HOME.scale);
  rook.eventMode = 'static';
  rook.cursor = 'pointer';
  rook.hitArea = new PIXI.Rectangle(-150, -110, 300, 200);
  rook.on('pointertap', () => {
    if (engineRef) startStun(engineRef, 'click');
  });
  ui.rookLayer.addChild(rook);
  ui.rook = rook;
  return rook;
}

function rookScreenPos() {
  const r = ui?.rook;
  return r && !r.destroyed ? { x: r.x, y: r.y - 20 * r.scale.y } : { x: ROOK_HOME.x, y: ROOK_HOME.y };
}

function removeRook() {
  if (ui?.rook && !ui.rook.destroyed) ui.rook.destroy();
  if (ui) ui.rook = null;
}

function updateRook(engine, a, dtMs) {
  const present = a && rookPresent(a) && a.phase !== 'dead';
  if (!present && !departing) {
    removeRook();
    return;
  }
  const rook = ensureRook(engine);
  if (!rook) return;
  const t = now();
  if (departing) {
    const k = Math.min(1, (t - departing.at) / departing.ms);
    rook.x = departing.x + k * 760;
    rook.y = departing.y - k * 260;
    rook.scale.set(departing.scale * (1 - 0.55 * k));
    rook.alpha = 1 - Math.max(0, k - 0.65) / 0.35;
    if (k >= 1) {
      departing = null;
      removeRook();
    }
    return;
  }
  const stunned = a.phase === 'stunned';
  let tx = ROOK_HOME.x + Math.sin(t / 2300) * 36;
  let ty = (stunned ? ROOK_HOME.y + 34 : ROOK_HOME.y) + Math.sin(t / 900) * (stunned ? 4 : 9);
  let sc = ROOK_HOME.scale;
  if (swoop) {
    let k = (t - swoop.at) / swoop.ms;
    if (holdSwoop) k = Math.min(k, 0.42);
    if (k >= 1) swoop = null;
    else {
      const p = k < 0.42 ? k / 0.42 : 1 - (k - 0.42) / 0.58;
      const ease = p * p * (3 - 2 * p);
      tx = tx + (VIEW_W / 2 - tx) * ease;
      ty = ty + (250 - ty) * ease;
      sc = ROOK_HOME.scale * (1 + 1.25 * ease);
    }
  }
  rook.x += (tx - rook.x) * Math.min(1, dtMs / 260);
  rook.y += (ty - rook.y) * Math.min(1, dtMs / 380);
  rook.scale.set(sc);
  rook.rotation = stunned ? Math.sin(t / 420) * 0.09 : 0;
  rook.animationSpeed = pixiSpeed(stunned ? 6 : 15);
  rook.tint = stunned ? 0xd8c8f0 : 0xffffff;
}

function spawnSilhouettes(engine, n = 4) {
  if (!ensureUi(engine) || !loader?.ready(ROOK_SHEETS.side)) return;
  const { PIXI } = engine;
  for (let i = 0; i < n; i += 1) {
    const s = new PIXI.AnimatedSprite(loader.frames(ROOK_SHEETS.side));
    s.anchor.set(0.5);
    s.animationSpeed = pixiSpeed(18);
    s.gotoAndPlay(Math.floor(Math.random() * 18));
    const scale = 0.11 + Math.random() * 0.09;
    s.scale.set(-scale, scale); // the art faces left; fly right
    s.tint = 0x1e1428;
    s.alpha = 0.85;
    s.x = -60 - Math.random() * 380;
    s.y = 34 + Math.random() * 110;
    s._vx = 0.07 + Math.random() * 0.06;
    s._bob = Math.random() * 6;
    ui.rookLayer.addChildAt(s, 0);
    silhouettes.push(s);
  }
}

function updateSilhouettes(dtMs) {
  silhouettes = silhouettes.filter((s) => {
    if (s.destroyed) return false;
    s.x += s._vx * dtMs;
    s._bob += dtMs / 400;
    s.y += Math.sin(s._bob) * 0.25;
    if (s.x > VIEW_W + 80) {
      s.destroy();
      return false;
    }
    return true;
  });
}

/**
 * G377: Tiny Speck's rook_feathers_falling, a location_overlay for 3 s after 1 s, at the
 * attacker's x and 220 px above (a stun, inc_rook.js 746-755) or 200 px above the shrine (a
 * strike, shrines.js 1078-1087); its clip plays once (stop()).
 */
function featherFall(engine, from, dy = OVERLAY_USES.rook_feathers_falling.dy) {
  if (!from) return null;
  const use = OVERLAY_USES.rook_feathers_falling;
  const x = from.x;
  const y = from.y + dy;
  return playOverlay(engine.PIXI, 'rook_feathers_falling', {
    layer: frontLayer(engine) || engine.entityLayer,
    at: () => ({ x, y }),
    durationMs: use.durationMs,
    delayMs: use.delayMs,
    loop: false,
  });
}

/*
 * The recovered overlays (G251, tools/overlay-art WebP sheets via
 * js/overlay-art.js playSheetOverlay), standing on their point the way the
 * client's in-location overlays did. &rookarthold=<ms> freezes each at that
 * moment for screenshots.
 */
function playArt(engine, key, opts) {
  const hold = engine.param?.('rookarthold');
  const h = playSheetOverlay(engine.PIXI, key, {
    layer: frontLayer(engine) || engine.entityLayer,
    holdMs: hold != null && hold !== '' && Number.isFinite(Number(hold)) ? Number(hold) : null,
    // G446: a rainbow with SVG frames draws them on a dense screen.
    resolution: engine.resolution || 1,
    ...opts,
  });
  artOverlays.push(h);
  h.done.then(() => { artOverlays = artOverlays.filter((x) => x !== h); });
  engine.setData('rookOverlay', key);
  return h;
}

/**
 * doOrbAttack (locations/inc_rook.js 697-707, 778-785): location_overlay
 * focusing_orb_laser_beam at the initiator, raised 50 - 100 x scale px
 * (scale = min(players / 6, 1)), for 1 s, then overlay_scale to 1 + scale
 * over 0.25 s (easeOutBack).
 */
function orbLaser(engine, joiners, from = engine.player) {
  const p = from;
  if (!p) return;
  const s = Math.min(Math.max(0, joiners) / 6, 1);
  const at = { x: p.x, y: p.y - (50 - s * 100) };
  playArt(engine, 'focusing_orb_laser_beam', { at: () => at, durationMs: 1000, zoomAt: (ms) => 1 + s * easeOutBack(ms / 250) });
}

/**
 * launchAttack (items/include/shrines.js 1055-1071): itemstack_overlay
 * shrine_laser_beam_1 (2 for 100+ damage, 3 for an emblem) on the shrine,
 * delta_x 5, delta_y 140 from its top, for 2 s.
 */
function shrineLaser(engine, spr, size) {
  if (!spr) return;
  const at = itemstackOverlayPoint(spr.x, displayTopOf(spr), { dx: 5, dy: 140 });
  playArt(engine, `shrine_laser_beam_${Math.max(1, Math.min(3, size))}`, { at: () => at, durationMs: 2000 });
}

/**
 * show_rainbow (players/player.js 3014-3029): pc_overlay, 400 x 400 at the
 * avatar, 4 s, rainbow_youdidit for the Rook's defeat (locations/inc_rook.js
 * 204). The SWF stop()s on its last frame.
 */
function youDidItRainbow(engine) {
  const p = engine.player;
  playArt(engine, 'rainbow_youdidit', { at: () => ({ x: p.x, y: p.y }), wh: 400, durationMs: 4000, loop: false });
}

/**
 * revive's third dose (items/include/rook.js 208-222): itemstack_overlay
 * rainbow_fullyrevived, 400 x 400, following the stack, 4 s.
 */
function revivedRainbow(engine, spr) {
  let last = itemstackOverlayPoint(spr.x, displayTopOf(spr));
  const at = () => {
    if (spr && !spr.destroyed) last = itemstackOverlayPoint(spr.x, displayTopOf(spr));
    return last;
  };
  playArt(engine, 'rainbow_fullyrevived', { at, wh: 400, durationMs: 4000, loop: false });
}

// ---------------------------------------------------------------------------
// Herald: the Forehorseman
// ---------------------------------------------------------------------------

function spawnForehorseman(engine) {
  if (fore || !loader?.ready(ROOK_SHEETS.fore) || !engine.player) return;
  const { PIXI } = engine;
  const p = engine.player;
  const x = Math.max(120, Math.min(engine.worldW - 120, p.x + (p.x > engine.worldW - 400 ? -230 : 230)));
  const y = nearestSurfaceY(engine.platforms, x, p.y) ?? p.y;
  const spr = new PIXI.AnimatedSprite(loader.frames(ROOK_SHEETS.fore));
  standOnFeet(spr);
  spr.animationSpeed = pixiSpeed(15);
  spr.loop = true;
  spr.play();
  spr.x = x;
  spr.y = y;
  spr.zIndex = itemZ('npc_forehorseman', 4);
  spr.scale.set(0.78);
  spr._worldHitW = 90;
  spr._worldHitH = 150;
  spr.alpha = 0;
  engine.entityLayer.addChild(spr);
  const target = engine.register({
    classId: 'npc_forehorseman',
    featureId: ROOK_FEATURE_ID,
    label: 'Forehorseman',
    subtitle: 'THE END IS NEIGH',
    sprite: spr,
  });
  fore = { sprite: spr, target, flipAt: now() + ROOK_SOURCE.forehorsemanFlipMs, speakAt: now() + ROOK_SOURCE.forehorsemanSpeakDelayMs, dir: -1, leaving: 0 };
}

function updateForehorseman(engine, dtMs) {
  if (!fore) return;
  const spr = fore.sprite;
  if (!spr || spr.destroyed) {
    fore = null;
    return;
  }
  const t = now();
  if (fore.leaving) {
    spr.alpha = Math.max(0, spr.alpha - dtMs / 900);
    spr.x += fore.dir * 0.12 * dtMs;
    if (spr.alpha <= 0) removeForehorseman(engine);
    return;
  }
  spr.alpha = Math.min(1, spr.alpha + dtMs / 600);
  if (t >= fore.flipAt) {
    fore.flipAt = t + ROOK_SOURCE.forehorsemanFlipMs;
    fore.speakAt = t + ROOK_SOURCE.forehorsemanSpeakDelayMs;
    fore.dir *= -1;
  }
  if (fore.speakAt && t >= fore.speakAt) {
    fore.speakAt = 0;
    const line = FOREHORSEMAN_LINES[Math.floor(Math.random() * FOREHORSEMAN_LINES.length)];
    engine.say(fore.target, line, ROOK_SOURCE.forehorsemanBubbleMs, { exact: true });
  }
  // The art faces right.
  spr.scale.set(0.78 * (fore.dir > 0 ? 1 : -1), 0.78);
}

function removeForehorseman(engine) {
  if (!fore) return;
  if (fore.target) engine.unregister(fore.target);
  else if (fore.sprite && !fore.sprite.destroyed) fore.sprite.destroy();
  fore = null;
}

// ---------------------------------------------------------------------------
// Attack lifecycle
// ---------------------------------------------------------------------------

function startMusic(engine) {
  if (musicStop || musicFor) return;
  musicFor = engine.streetTsid;
  engine.playCue(ROOK_MUSIC, { volume: 0.55, loop: true }).then((stop) => {
    if (musicFor !== engine.streetTsid) {
      stop();
      return;
    }
    musicStop = stop;
  });
}

function stopMusic() {
  musicFor = '';
  if (musicStop) musicStop();
  musicStop = null;
}

/** scheduled: the day's natural attack, which sets the next a day from this herald; QA starts leave the clock alone. */
function beginAttack(engine, { heraldMs = ROOK_SOLO.heraldMs, health, scheduled = false } = {}) {
  const t = now();
  save.active = createRookAttack({ tsid: engine.streetTsid, now: t, heraldMs, health });
  if (scheduled) scheduleAfterHerald(save, t);
  save.lastStreet = engine.streetTsid;
  save.stats.attacks += 1;
  lastAction = heraldMs > 0 ? 'herald' : 'attack';
  ensureUi(engine);
  handleEvents(engine, save.active, stepRookAttack(save.active, t));
  if (heraldMs <= 0) onAttackStart(engine);
  engine.save();
}

function onAttackStart(engine) {
  showOverlay(engine, ROOK_TEXT.attack);
  setFeed('A Rook descends on the street. Use your Focusing Orb to start a stun attack.', 9000);
  engine.pushActivity('ROOK ATTACK! A Rook descends on the street.');
  engine.playSound('ROOK_CAW', { volume: 0.55 });
  startMusic(engine);
  if (fore) fore.leaving = now();
  lastAction = 'attack_start';
}

/** A wave's two lines. The last one leaves nothing to rook, and no next one to warn of. */
function waveLines(engine, n, a, effects = null) {
  const base = `The Rook attacks!${n ? ` ${n} ${n === 1 ? 'thing was' : 'things were'} rooked.` : ''}`;
  engine.pushActivity(effects ? { base, effects } : base);
  setFeed(`The Rook swooped!${n ? ` ${n} rooked.` : ''}${a && a.phase !== 'departed' && (Number(a.wingBeats) || 0) < ROOK_WAVES.chances.length ? ' Stun it before it strikes again.' : ''}`);
}

function onWingBeat(engine, a) {
  swoop = { at: now(), ms: 1700 };
  shakeUntil = now() + 1100;
  const armor = armored();
  const energy = soloCost(ROOK_SOURCE.wingBeatEnergy, { armor });
  const mood = soloCost(ROOK_SOURCE.wingBeatMood, { armor, armorRule: 'none' });
  grant(engine, { energy: -energy, mood: -mood });
  engine.floatText(engine.player.x, engine.player.y - 130, `-${energy} energy${mood ? ` -${mood} mood` : ''}`, 0xff8a8a);
  const chance = waveChance(a.wingBeats);
  const hit = rookStreet(engine, Math.random, false, chance);
  if (Math.random() < chance) makeDizzy(engine);
  waveLines(engine, hit.length, a, { energy: -energy, mood: -mood });
  if (!engine.liteMemory) {
    const sb = OVERLAY_USES.sonic_boom;
    const fam = OVERLAY_USES.rook_familiar;
    if (sb) playWindowOverlay('sonic_boom', { wh: sb.wh, x: sb.x, y: sb.y, state: sb.state, durationMs: sb.durationMs, loop: false });
    if (fam) playWindowOverlay('rook_familiar', { wh: fam.wh, x: fam.x, topY: fam.topY, state: 'mocking', durationMs: fam.durationMs, loop: true });
  }
  engine.playSound('ROOK_CAW', { volume: 0.5, rate: 0.8, allowMultiple: true });
  lastAction = `wing_beat:${hit.length}`;
}

function onDefeat(engine, a) {
  showOverlay(engine, { ...ROOK_TEXT.defeated, color: ROOK_COLORS.teal, holdS: 4.5 });
  setHeadClip('killShot', { once: true, lockMs: 1300 });
  const r = ui?.rook;
  if (r && !r.destroyed) departing = { at: now(), ms: 2600, x: r.x, y: r.y, scale: r.scale.x };
  if (!engine.liteMemory) {
    const fu = OVERLAY_USES.rook_fly_up;
    if (fu) playWindowOverlay('rook_fly_up', { wh: fu.wh, x: fu.x, y: fu.y, durationMs: fu.durationMs, loop: false });
  }
  const xp = grant(engine, { xp: defeatXpFor(a) });
  engine.pushActivity({ base: a.damageDealt > 0 ? ROOK_TEXT.defeatHelp(xp) : ROOK_TEXT.defeatWitness(xp), effects: { xp } });
  // #2020: on Lite devices, release the 14+ pinned Rook fight sheets before rainbow_youdidit (+73 MB) decodes.
  if (engine.liteMemory) endRookPreload();
  youDidItRainbow(engine);
  engine.playSound('RAINBOW_YOUDIDIT', { volume: 0.7 });
  if (armored()) engine.achievement('essence_of_rookswort:defeated_rook', 1);
  save.stats.defeats += 1;
  endPrime(engine, false);
  cancelOrb(engine, 'defeated');
  lastAction = `defeated:${xp}`;
}

function onDepart(engine, lost = true) {
  showOverlay(engine, { ...ROOK_TEXT.departed, color: ROOK_COLORS.herald, holdS: 2.5 });
  if (lost) {
    engine.pushActivity(ROOK_WAVE_TEXT.lost);
    setFeed(ROOK_WAVE_TEXT.lost, 8000);
  }
  const r = ui?.rook;
  if (r && !r.destroyed) departing = { at: now(), ms: 3000, x: r.x, y: r.y, scale: r.scale.x };
  save.stats.departures += 1;
  cancelOrb(engine, 'departed');
  endPrime(engine, false);
  lastAction = 'departed';
}

function finishAttack(engine) {
  save.active = null;
  stopMusic();
  engine.save();
}

function handleEvents(engine, a, events) {
  for (const ev of events) {
    if (ev.type === 'herald_warning') {
      showOverlay(engine, { ...ROOK_TEXT.herald, color: ROOK_COLORS.herald, inS: 0.35, holdS: 1.3, outS: 0.35, alpha: 0.72 });
      spawnSilhouettes(engine, 3 + ev.n);
      engine.playSound('ROOK_CAW', { volume: 0.35, rate: 1.15 });
      if (ev.n === 1) engine.pushActivity('A Forehorseman gallops through, ringing his bells. Something is coming.');
    } else if (ev.type === 'attack_start') {
      onAttackStart(engine);
    } else if (ev.type === 'angry2') {
      setHeadClip('taunt', { once: true, lockMs: 1500 });
    } else if (ev.type === 'angry3') {
      showOverlay(engine, ROOK_TEXT.imminent);
      lastAction = 'imminent';
    } else if (ev.type === 'wing_beat') {
      onWingBeat(engine, a);
    } else if (ev.type === 'depart') {
      onDepart(engine);
    } else if (ev.type === 'window') {
      if (loveWindow(a, now())) onLoveWindow(engine, ev.kind);
    } else if (ev.type === 'stun_recovery') {
      setFeed('The Rook shakes off the stun. Stun it again!');
      endPrime(engine, true);
      lastAction = 'stun_recovery';
    } else if (ev.type === 'clear') {
      finishAttack(engine);
    }
  }
}

/** Timers for an attack on a street the player is not on: rook items there later. */
function handleRemoteEvents(engine, a, events) {
  for (const ev of events) {
    if (ev.type === 'wing_beat') {
      const s = slot(engine, a.tsid);
      s.pendingBeats += 1;
    } else if (ev.type === 'depart') {
      save.stats.departures += 1;
    } else if (ev.type === 'clear') {
      finishAttack(engine);
    }
  }
}

// ---------------------------------------------------------------------------
// Stun attack (Focusing Orb)
// ---------------------------------------------------------------------------

function stunGate(engine) {
  if (mp) return mpStunGate(engine);
  const a = here(engine);
  if (!a || !rookPresent(a)) return { ok: false, reason: ROOK_TEXT.stunWait };
  if (!canStun(a)) return { ok: false, reason: ROOK_TEXT.stunWait };
  if (orb) return { ok: false, reason: 'Your orb is already gathering imagination.' };
  if (countItem(engine.inv, ORB_CLASS) <= 0) return { ok: false, reason: 'You need a Focusing Orb to stun the Rook.' };
  const cost = soloCost(ROOK_SOURCE.stunEnergy, { armor: armored() });
  if ((engine.pc.energy || 0) <= cost) return { ok: false, reason: ROOK_TEXT.stunTired };
  return { ok: true, cost };
}

function startStun(engine, source = 'verb') {
  if (mp) return mpStartStun(engine, source);
  const gate = stunGate(engine);
  if (!gate.ok) {
    if (source !== 'auto') engine.toast(gate.reason, 2200);
    return false;
  }
  grant(engine, { energy: -gate.cost });
  engine.pushActivity({ base: ROOK_TEXT.stunStarted(gate.cost), effects: { energy: -gate.cost } });
  const { PIXI } = engine;
  const p = engine.player;
  const entries = rookableTargets(engine);
  const s = slot(engine);
  const shrine = shrineTarget(engine);
  const order = orbJoinOrder(
    entries.map((e) => ({ key: e.key, x: e.x, rooked: Boolean(s.rooked[e.key]) })),
    p.x,
    { shrineKey: shrine ? 'shrine' : '' }
  );
  const root = new PIXI.Container();
  root.zIndex = 40;
  // The joined count, drawn on the orb itself (ORB_ART, desk ORBERA).
  const count = orbCountText(PIXI);
  root.addChild(count);
  root.eventMode = 'static';
  root.cursor = 'pointer';
  root.hitArea = new PIXI.Circle(0, 0, 40);
  root.on('pointertap', () => releaseOrb(engine));
  frontLayer(engine).addChild(root);
  // The orb itself: Tiny Speck's focusing_orb_attack (G272), state by joiners.
  const art = playArt(engine, 'focusing_orb_attack', {
    at: () => ({ x: p.x, y: p.y + ORB_ART.dy }),
    durationMs: ROOK_SOURCE.orbWindowMs / timeScale + 1000,
    state: orbLookFor(0).state,
    zIndex: 39,
  });
  // G390 inc_rook.js 346, 432-451 sendGlowMsg: avatar_power_up at the starter's feet for the orb window.
  const powerUp = playOverlay(PIXI, 'avatar_power_up', {
    layer: frontLayer(engine),
    at: () => ({ x: p.x, y: p.y }),
    durationMs: ROOK_SOURCE.orbWindowMs / timeScale + 1000,
    state: OVERLAY_USES.avatar_power_up.state,
    zIndex: 38,
  });
  orb = {
    root,
    art,
    powerUp,
    count,
    startedAt: now(),
    joiners: 0,
    order,
    nextJoinAt: now() + ROOK_SOLO.joinIntervalMs / timeScale,
    motes: [],
    entries,
    shrine,
  };
  lastAction = `orb_start:${order.length}`;
  engine.playSound('FOCUSING_ORB', { volume: 0.5 });
  return true;
}

function spawnMote(engine, from) {
  const { PIXI } = engine;
  const m = new PIXI.Graphics();
  m.circle(0, 0, 10).fill({ color: 0xfff6b0, alpha: 0.35 });
  m.circle(0, 0, 4).fill({ color: 0xffffff, alpha: 0.95 });
  m.x = from.x;
  m.y = from.y;
  m._from = { ...from };
  m._t = 0;
  m.eventMode = 'none';
  frontLayer(engine).addChild(m);
  orb.motes.push(m);
}

/**
 * The stun orb over the player who started it (desk ORBERA, Austin
 * 2026-10-26, register G293): just above the name labels, with the joined
 * count drawn on the orb, as the later client's "New Style Rook Attack"
 * shows (GlitchAddict video qpHjKlUAEgE 2:52-3:16; reference only, nothing
 * from it ships). The art is Tiny Speck's focusing_orb_attack, state orb1
 * (nobody joined), orb2 (1-2), orb3 (3-5), orb4 (6-9), orbBreak (10+); its
 * 295.7 x 294.75 stage shows at 1:1 standing on its point (center_bottom),
 * with the orb clip at (148.25, 145.4), 149.35 px above the stage's bottom.
 * GSJS's orbAttackAnnc (locations/inc_rook.js 455-500) sends it at delta_y
 * -163, about 312 px above your feet, with orbCountMessage's count at -175
 * (502-522), the earlier placement the video's client no longer used, and
 * one that needed the camera to look up in the remake's shorter view.
 * Name plates end 150 px above the feet (realtime-feature PLATE_Y), about
 * 170 px with the plate; the ball is about 22 px in radius, so its centre
 * stands 200 px up, its bottom just clear of the plate.
 */
const ORB_STAGE = Object.freeze({ h: 294.75, orbY: 145.4 });
export const ORB_ART = Object.freeze({ orbAbove: 200, dy: -(200 - (ORB_STAGE.h - ORB_STAGE.orbY)) });

/** The joined count, centred on the orb (root sits at the orb's centre). */
function orbCountText(PIXI) {
  const count = new PIXI.Text({ text: '0', style: textStyle(22, { fill: 0xffffff, stroke: { color: 0x2a2140, width: 4, join: 'round' } }) });
  count.anchor.set(0.5, 0.5);
  return count;
}

function orbCenter(engine) {
  const p = engine.player;
  return { x: p.x, y: p.y - ORB_ART.orbAbove };
}

function updateOrb(engine, dtMs) {
  if (!orb) return;
  const t = now();
  const c = orbCenter(engine);
  if (t >= orb.nextJoinAt && orb.joiners < orb.order.length) {
    const key = orb.order[orb.joiners];
    let from = null;
    if (key === 'shrine' && orb.shrine?.sprite && !orb.shrine.sprite.destroyed) {
      from = { x: orb.shrine.sprite.x, y: orb.shrine.sprite.y - 100 };
    } else {
      const e = orb.entries.find((x) => x.key === key);
      if (e?.target?.sprite && !e.target.sprite.destroyed) from = { x: e.target.sprite.x, y: e.target.sprite.y - 40 };
    }
    if (from) spawnMote(engine, from);
    orb.joiners += 1;
    orb.nextJoinAt = t + ROOK_SOLO.joinIntervalMs / timeScale;
    lastAction = `orb_join:${orb.joiners}`;
  }
  orb.motes = orb.motes.filter((m) => {
    if (m.destroyed) return false;
    m._t += dtMs / 650;
    const k = Math.min(1, m._t);
    const arc = Math.sin(k * Math.PI) * 60;
    m.x = m._from.x + (c.x - m._from.x) * k;
    m.y = m._from.y + (c.y - m._from.y) * k - arc;
    if (k >= 1) {
      m.destroy();
      return false;
    }
    return true;
  });
  orb.art?.setState?.(orbLookFor(orb.joiners).state);
  const left = Math.max(0, 1 - (t - orb.startedAt) / (ROOK_SOURCE.orbWindowMs / timeScale));
  orb.root.x = c.x;
  orb.root.y = c.y;
  orb.count.text = String(orb.joiners);
  // The window ends at 15 s, or a moment after the last joiner arrives.
  const allIn = orb.joiners >= orb.order.length && !orb.motes.length && t >= orb.nextJoinAt - (ROOK_SOLO.joinIntervalMs / timeScale) * 0.4;
  if (left <= 0 || allIn) releaseOrb(engine);
}

function cancelOrb(engine, why = '') {
  if (!orb) return;
  orb.art?.stop();
  orb.powerUp?.stop();
  for (const m of orb.motes) if (!m.destroyed) m.destroy();
  if (!orb.root.destroyed) orb.root.destroy({ children: true });
  orb = null;
  if (why) lastAction = `orb_cancel:${why}`;
}

function releaseOrb(engine) {
  if (!orb) return;
  const joiners = orb.joiners;
  cancelOrb(engine);
  const a = here(engine);
  if (!a) return;
  const r = resolveStun(a, joiners, now(), PLAYER_LABEL, { canKiss: loveKit(engine, 'kiss').can });
  if (!r.ok) {
    engine.toast(r.reason, 2000);
    return;
  }
  const armor = armored();
  if (r.failed) {
    const mood = armor ? 0 : soloCost(ROOK_SOURCE.failMood);
    const xp = grant(engine, { xp: r.xp, mood: -mood });
    engine.pushActivity({ base: ROOK_TEXT.stunFailed(xp, mood), effects: { xp, mood: -mood } });
    setFeed(r.text);
    lastAction = 'stun_failed';
    engine.save();
    return;
  }
  orbLaser(engine, joiners);
  featherFall(engine, engine.player);
  setHeadClip('stun', { once: true, lockMs: 1100 });
  if (ui?.badge) {
    ui.badge.stamp.text = `STUN! ${r.damage}`;
    ui.badge.stampUntil = now() + 1400;
  }
  const xp = grant(engine, { xp: r.xp });
  const assistXp = grant(engine, { xp: r.assistXp });
  engine.pushActivity({ base: ROOK_TEXT.stunInitiatorXp(xp), effects: { xp } });
  engine.pushActivity(ROOK_TEXT.stunStruck(r.damage, assistXp));
  engine.floatText(engine.player.x, engine.player.y - 190, `STUN ${r.damage}`, 0xfff27a);
  setFeed(r.text);
  save.stats.stuns += 1;
  if (r.firstAttempt) showOverlay(engine, ROOK_TEXT.firstStun);
  if (r.stunned) {
    showOverlay(engine, ROOK_TEXT.stunned);
    setFeed(ROOK_TEXT.stunnedNote, 9000);
    engine.playSound('MEDITATION_SUCCESS', { volume: 0.5 });
  }
  engine.playSound('EFFECT_MILD', { volume: 0.5 });
  lastAction = `stun:${r.damage}:${a.stun}`;
  engine.save();
}

// ---------------------------------------------------------------------------
// Shrine priming and strikes
// ---------------------------------------------------------------------------

function prime(engine, target) {
  if (mp) return mpPrime(engine, target);
  const a = here(engine);
  if (!canStrike(a)) {
    engine.toast(ROOK_TEXT.primeNotStunned, 2400);
    return;
  }
  const cost = soloCost(ROOK_SOURCE.primeEnergy, { armor: armored() });
  if ((engine.pc.energy || 0) <= cost) {
    engine.toast("You don't have enough energy to do that!", 2200);
    return;
  }
  grant(engine, { energy: -cost });
  primed = { target, until: now() + ROOK_SOURCE.primeMs / Math.max(1, timeScale / 2), damage: 0, strikeAt: 0 };
  engine.pushActivity({ base: `You primed the ${target.label}.`, effects: { energy: -cost } });
  setFeed('The shrine is primed. Strike the Rook with an offering!');
  lastAction = 'primed';
  engine.playSound('DONATE_TO_SHRINE', { volume: 0.5 });
}

function endPrime(engine, announce = true) {
  if (!primed) return;
  const total = primed.damage;
  if (primed.ring && !primed.ring.destroyed) primed.ring.destroy();
  for (const h of primed.art || []) h.stop();
  primed = null;
  // #926: an open offering chooser stays while the Rook can still be struck (updateOfferPanel).
  if (!announce) closeOfferPanel();
  if (!announce) return;
  const xp = total ? grant(engine, { xp: Math.round(total / 2) }) : 0;
  engine.pushActivity(ROOK_TEXT.primeDone(xp, total));
}

function strikeGate(engine, target) {
  if (mp) return mpStrikeGate(engine, target);
  const a = here(engine);
  if (!a || !rookPresent(a)) return { ok: false, reason: '' };
  if (!canStrike(a)) return { ok: false, reason: ROOK_TEXT.donateBlocked };
  if (!primed || primed.target !== target) return { ok: false, reason: ROOK_TEXT.strikeNeedsPrime };
  if (now() < primed.strikeAt) return { ok: false, reason: 'The shrine is still recharging.' };
  return { ok: true };
}

/** The player primed the shrine, so their Shrine On card counts. */
function primeBonusFor(engine) {
  return shrinePrimeBonus(engine.pc?.imaginationUpgrades || []);
}

/** The 24 best offerings, plus `keep` (a dragged stack, #926) when it is an offering but not among them. */
function topOfferings(sorted, keep = '') {
  const top = sorted.slice(0, 24);
  const kept = keep && !top.some((o) => o.classTsid === keep) ? sorted.find((o) => o.classTsid === keep) : null;
  return kept ? [kept, ...top] : top;
}

function offerOptions(engine, giantId, keep = '') {
  if (mp) return mpOfferOptions(engine, giantId, keep);
  const inv = engine.inv;
  const out = [];
  for (const [classTsid, n] of Object.entries(inv)) {
    if (!(n > 0)) continue;
    const meta = ITEM_CATALOG[classTsid];
    if (!meta || meta.isTool || meta.donatable === false) continue;
    const emblem = classTsid === `emblem_${giantId}`;
    if (!emblem && (meta.tags || []).includes('emblem')) continue;
    const base = donationValueFor(classTsid);
    const damageFor = (k) => strikeDamageFor({ baseCost: base, count: k, emblem, primeBonus: primeBonusFor(engine) });
    out.push({
      classTsid,
      label: meta.label || classTsid,
      icon: meta.icon,
      count: n,
      minCount: 1,
      emblem,
      one: damageFor(1),
      all: damageFor(n),
      damageFor,
    });
  }
  return topOfferings(out.sort((a, b) => b.all - a.all), keep);
}

function strike(engine, target, classTsid, count) {
  if (mp) return mpStrike(engine, target, classTsid, count);
  const gate = strikeGate(engine, target);
  if (!gate.ok) {
    engine.toast(gate.reason || ROOK_TEXT.strikeNeedsPrime, 2000);
    return false;
  }
  const giantId = target.state?.giantId || '';
  const n = Math.max(1, Math.min(count, countItem(engine.inv, classTsid)));
  if (!removeItem(engine.inv, classTsid, n)) return false;
  const emblem = classTsid === `emblem_${giantId}`;
  const damage = strikeDamageFor({ baseCost: donationValueFor(classTsid), count: n, emblem, primeBonus: primeBonusFor(engine) });
  const a = here(engine);
  const r = applyStrike(a, damage, now(), PLAYER_LABEL);
  if (!r.ok) return false;
  primed.damage += r.damage;
  primed.strikeAt = now() + ROOK_SOURCE.strikeCooldownMs / timeScale;
  const spr = target.sprite;
  shrineLaser(engine, spr, strikeBeamFor(r.damage, emblem));
  featherFall(engine, spr, -200);
  setHeadClip('stunnedHit', { once: true, lockMs: 1100 });
  const xp = grant(engine, { xp: r.damage });
  engine.pushActivity({ base: ROOK_TEXT.strikeHit(r.damage, xp), effects: { xp } });
  engine.floatText(spr.x, spr.y - 170, `-${r.damage}`, 0xff5a6e);
  setFeed(r.text);
  save.stats.strikes += 1;
  engine.refreshPack();
  lastAction = `strike:${r.damage}:${a.health}`;
  if (r.dead) {
    endPrime(engine, true);
    onDefeat(engine, a);
  }
  engine.save();
  return true;
}

function closeOfferPanel() {
  if (offerPanel?.parentElement) offerPanel.parentElement.removeChild(offerPanel);
  offerPanel = null;
}

/** The offering chooser's hooks on the How many step row (js/ui/count-chooser.js countStepMarkup). */
const OFFER_COUNT_ATTRS = Object.freeze({ dec: 'data-rook-count-dec', inc: 'data-rook-count-inc', num: 'data-rook-count-num', max: 'data-rook-count-max' });

/** The chooser's line under the step row: how many of the stack, and the damage they will do. */
function offerCountLine(o, n) {
  return `${n} of ${o.count} · ${o.damageFor(n)} damage`;
}

/** Give `n` of an offering: the row's 1 and All and the How many chooser all end here. */
function giveOffering(engine, target, o, n) {
  if (offerPanel?.dataset.waiting === 'true') {
    engine.toast(ROOK_TEXT.strikeNeedsPrime, 2000);
    return false;
  }
  const clampedN = Math.max(1, Math.min(o.count, Math.floor(Number(n)) || 1));
  if (o.damageFor(clampedN) <= 0) {
    engine.toast(`Need at least ${o.minCount} of that to hurt the Rook.`, 2200);
    return false;
  }
  closeOfferPanel();
  return strike(engine, target, o.classTsid, clampedN);
}

/**
 * "(Donate To) what?": the shrine's offering grid. Each stack gives 1, All, or How many (ticket 70):
 * the donate verb has requires_target_item_count (GSJS items/npc_shrine_zille.js 352), so the client
 * asked how many of the chosen stack, its quantity picker opening at half the stack beside All and 1
 * (glitch-client InteractionMenuController.as 1338-1343, getCountChoices 1724-1765). The damage is
 * the count's (items/include/shrines.js 1007, 1034).
 */
function openOfferPanel(engine, target, { item = '' } = {}) {
  closeOfferPanel();
  if (typeof document === 'undefined') return;
  const gate = strikeGate(engine, target);
  if (!gate.ok) {
    engine.toast(gate.reason || ROOK_TEXT.strikeNeedsPrime, 2200);
    return;
  }
  const giantId = target.state?.giantId || '';
  const options = offerOptions(engine, giantId, item);
  const host = document.getElementById('verb-menu')?.parentElement || document.body;
  const wrap = document.createElement('div');
  wrap.className = 'verb-menu rook-offer-panel';
  wrap.id = 'rook-offer-panel';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.innerHTML = `
    <div class="verb-menu-card" style="width:min(460px, 94vw);max-width:none">
      <div class="verb-menu-head">
        <div class="verb-menu-title">Strike the Rook with what?</div>
        <button type="button" class="verb-menu-x" aria-label="Close">×</button>
      </div>
      <div class="verb-menu-sub" style="padding:0 0.85rem">A primed shrine turns an offering into a beam of holy vengeance.</div>
      <div class="verb-menu-sub rook-offer-wait" style="padding:0.35rem 0.85rem 0;font-weight:700" role="status" hidden>${ROOK_TEXT.offerWaiting}</div>
      <ul class="rook-offer-list" style="list-style:none;margin:0;padding:0.5rem 0.85rem 0.85rem;display:grid;gap:0.35rem;max-height:min(320px,45vh);overflow:auto"></ul>
    </div>`;
  const list = wrap.querySelector('.rook-offer-list');
  if (!options.length) {
    list.innerHTML = '<li style="opacity:0.7">You don\'t have anything the shrine wants!</li>';
  }
  const chip = 'width:auto;padding:0.25rem 0.55rem;border-radius:8px;white-space:nowrap';
  /** The open How many chooser: { pop, o, n, row }, or null. */
  let chooser = null;
  const closeCount = ({ refocus = false } = {}) => {
    if (!chooser) return;
    const { pop, row } = chooser;
    chooser = null;
    pop.parentElement?.removeChild(pop);
    const some = row.querySelector('[data-rook-some]');
    some?.setAttribute('aria-expanded', 'false');
    if (refocus) some?.focus();
  };
  // `typing` (ticket 92): the count as it is typed; everything follows it but the field itself.
  const syncCount = ({ typing = false } = {}) => {
    if (!chooser) return;
    const { pop, o, n } = chooser;
    const num = pop.querySelector('[data-rook-count-num]');
    if (num && !typing && String(num.value) !== String(n)) num.value = String(n);
    const dec = pop.querySelector('[data-rook-count-dec]');
    const inc = pop.querySelector('[data-rook-count-inc]');
    const max = pop.querySelector('[data-rook-count-max]');
    if (dec) dec.disabled = n <= o.minCount;
    if (inc) inc.disabled = n >= o.count;
    if (max) {
      if (n >= o.count) max.setAttribute('aria-pressed', 'true');
      else max.removeAttribute('aria-pressed');
    }
    const line = pop.querySelector('.count-pop-of');
    if (line) line.textContent = offerCountLine(o, n);
    const give = pop.querySelector('[data-rook-count-give]');
    if (give) {
      give.textContent = `Give ${n}`;
      const zero = o.damageFor(n) <= 0;
      if (zero) give.dataset.rookZero = '1';
      else delete give.dataset.rookZero;
      give.disabled = zero || offerPanel?.dataset.waiting === 'true' || wrap.dataset.waiting === 'true';
    }
  };
  const setCount = (v) => {
    if (!chooser) return;
    const min = chooser.o.minCount;
    chooser.n = Math.max(min, Math.min(chooser.o.count, Math.floor(Number(v)) || min));
    syncCount();
  };
  const openCount = (o, row) => {
    closeCount();
    // #832: half the stack, by the shared How many rule (js/ui/count-chooser.js COUNT_STARTS rookOffer),
    // never below the smallest count that deals damage (#1326).
    const n = Math.max(o.minCount, countStart('rookOffer', o.count));
    const pop = document.createElement('li');
    pop.className = 'count-pop rook-offer-count';
    pop.dataset.rookCount = o.classTsid;
    pop.setAttribute('role', 'group');
    const plural = itemName(o.classTsid, 2);
    pop.setAttribute('aria-label', `Strike with how many ${plural}?`);
    pop.style.cssText = 'padding:0.35rem 0 0.25rem 2.4rem';
    pop.innerHTML = `<p class="count-pop-title"></p>
      ${countStepMarkup({ value: n, min: o.minCount, max: o.count, verb: 'Give', attrs: OFFER_COUNT_ATTRS })}
      <output class="count-pop-of" aria-live="polite"></output>
      <div class="count-pop-actions">
        <span class="count-pop-esc mp-modern-only"><span class="kcap">Esc</span> back</span>
        ${justOneMarkup({ max: o.count, attr: 'data-rook-count-one', key: true })}
        <button type="button" class="rook-offer-give count-pop-go" data-rook-count-give></button>
      </div>`;
    pop.querySelector('.count-pop-title').textContent = `Strike with how many ${plural}?`;
    row.after(pop);
    chooser = { pop, o, n, row };
    const countOne = pop.querySelector('[data-rook-count-one]');
    if (countOne && o.one <= 0) {
      countOne.disabled = true;
      countOne.dataset.rookZero = '1';
      countOne.title = `Need at least ${o.minCount} to hurt the Rook`;
    }
    if (offerPanel?.dataset.waiting === 'true' || wrap.dataset.waiting === 'true') for (const b of pop.querySelectorAll('[data-rook-count-give], [data-rook-count-one]')) b.disabled = true;
    row.querySelector('[data-rook-some]')?.setAttribute('aria-expanded', 'true');
    syncCount();
    // MPANELS (js/ui/count-chooser.js): − / + / Max, the number field (Enter gives what was typed, Esc
    // goes back to the offerings) and the keys on the step row.
    pop.querySelector('[data-rook-count-dec]')?.addEventListener('click', () => setCount(chooser.n - 1));
    pop.querySelector('[data-rook-count-inc]')?.addEventListener('click', () => setCount(chooser.n + 1));
    pop.querySelector('[data-rook-count-max]')?.addEventListener('click', () => setCount(o.count));
    pop.querySelector('[data-rook-count-give]')?.addEventListener('click', () => giveOffering(engine, target, o, chooser.n));
    // #832: Just One gives one, in one press.
    pop.querySelector('[data-rook-count-one]')?.addEventListener('click', () => giveOffering(engine, target, o, 1));
    bindCountField(pop.querySelector('[data-rook-count-num]'), {
      max: () => o.count,
      set: setCount,
      preview: (v) => {
        if (!chooser) return;
        chooser.n = Math.max(chooser.o.minCount, Math.min(chooser.o.count, v));
        syncCount({ typing: true });
      },
      confirm: (v) => giveOffering(engine, target, o, v),
      cancel: () => closeCount({ refocus: true }),
      one: () => giveOffering(engine, target, o, 1),
    });
    pop.addEventListener('keydown', (e) => {
      if (e.target?.matches?.('[data-rook-count-num]')) return;
      const next = countKeyValue(e.key, chooser?.n ?? n, o.count, o.minCount);
      if (isJustOneKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        giveOffering(engine, target, o, 1);
      } else if (next != null) {
        e.preventDefault();
        e.stopPropagation();
        setCount(next);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeCount({ refocus: true });
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.stopPropagation();
      }
    });
    // #666: the field opens with its number selected (a phone's Give button takes the focus instead).
    openCountField(pop.querySelector('[data-rook-count-num]'), pop.querySelector('[data-rook-count-give]'));
    pop.scrollIntoView?.({ block: 'nearest' });
  };
  for (const o of options) {
    const li = document.createElement('li');
    li.className = 'rook-offer-row';
    li.dataset.rookOffer = o.classTsid;
    li.style.cssText = 'display:grid;grid-template-columns:32px 1fr auto auto auto;gap:0.45rem;align-items:center';
    // 1 and All are the quick picks; How many asks for the rest of a stack of three or more
    // when at least one partial count < o.count deals damage (#1326).
    const some = o.count > 2 && o.minCount < o.count
      ? `<button type="button" class="verb-choice" data-rook-some aria-expanded="false" style="${chip};border:1px solid #e4d9c4">How many?</button>`
      : '<span></span>';
    li.innerHTML = `<img alt="" width="28" height="28" style="object-fit:contain" />
      <span style="font-size:0.85rem"></span>
      <button type="button" class="verb-choice" data-rook-give="1" style="${chip};border:1px solid #e4d9c4"></button>
      ${some}
      <button type="button" class="verb-choice" data-rook-give="all" style="${chip};border:1px solid #d9a3ad;background:#fbecee;font-weight:700"></button>`;
    li.querySelector('img').src = o.icon || '';
    li.querySelector('span').textContent = `${o.label} ×${o.count}`;
    const one = li.querySelector('[data-rook-give="1"]');
    const all = li.querySelector('[data-rook-give="all"]');
    one.textContent = `1 · ${o.one}`;
    all.textContent = `All · ${o.all}`;
    if (o.one <= 0) {
      one.disabled = true;
      one.dataset.rookZero = '1';
      one.title = `Need at least ${o.minCount} to hurt the Rook`;
    }
    one.addEventListener('click', () => giveOffering(engine, target, o, 1));
    all.addEventListener('click', () => giveOffering(engine, target, o, o.count));
    li.querySelector('[data-rook-some]')?.addEventListener('click', () => {
      if (chooser?.row === li) closeCount({ refocus: true });
      else openCount(o, li);
    });
    list.appendChild(li);
  }
  wrap.querySelector('.verb-menu-x').addEventListener('click', closeOfferPanel);
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeOfferPanel();
  });
  host.appendChild(wrap);
  offerPanel = wrap;
  offerPanel.rookTarget = target;
  engine.setData('rookOfferPanel', 'open');
  // #926: a stack dragged onto the shrine (world-drop.js donate) opens on that stack: its How many, as
  // donate_to's requires_target_item_count asked for the dropped stack's count.
  const picked = item ? options.find((o) => o.classTsid === item) : null;
  const escaped = picked ? (globalThis.CSS?.escape ? globalThis.CSS.escape(picked.classTsid) : picked.classTsid) : '';
  const pickedRow = picked ? list.querySelector(`[data-rook-offer="${escaped}"]`) : null;
  if (picked && pickedRow && picked.count > 2 && picked.minCount < picked.count) {
    pickedRow.scrollIntoView?.({ block: 'nearest' });
    openCount(picked, pickedRow);
    return;
  }
  if (picked && pickedRow) pickedRow.scrollIntoView?.({ block: 'nearest' });
  if (item && !picked) engine.toast(ROOK_TEXT.offerRefused, 2200);
  requestAnimationFrame(() => (pickedRow?.querySelector('button.verb-choice:not([disabled])') || pickedRow?.querySelector('button.verb-choice') || wrap.querySelector('button.verb-choice:not([disabled])') || wrap.querySelector('button.verb-choice'))?.focus());
}

/**
 * #926: the offering chooser stays open through a prime's end while an offering can still count: the Rook is still
 * stunned, so the shrine can be primed again (by anyone online, or by you). Until it is, its gives wait under a line
 * saying so; once the Rook can't be struck (it recovered, left or fell), the chooser closes.
 */
function updateOfferPanel(engine) {
  if (!offerPanel) return;
  const a = here(engine);
  const target = offerPanel.rookTarget;
  if (!a || !canStrike(a) || !target || target.sprite?.destroyed) {
    closeOfferPanel();
    engine.setData('rookOfferPanel', 'closed');
    return;
  }
  const waiting = !(mp ? Boolean(a.primed) : primed?.target === target);
  if (offerPanel.dataset.waiting === String(waiting)) return;
  offerPanel.dataset.waiting = String(waiting);
  const note = offerPanel.querySelector('.rook-offer-wait');
  if (note) note.hidden = !waiting;
  for (const b of offerPanel.querySelectorAll('[data-rook-give], [data-rook-count-give], [data-rook-count-one]')) b.disabled = waiting || b.dataset.rookZero === '1';
  engine.setData('rookOfferPanel', waiting ? 'waiting' : 'open');
}

/**
 * G382 items/include/shrines.js showPrimeOverlay 750-783: while the Rook is stunned and the
 * shrine is not primed (inc_rook.js 647-653, shrines.js openRookAttack 736-739, primeComplete 956,
 * doneAttack 1106-1109), click_to_prime sits on the shrine's top (at_top, delta_y 0). It is
 * clickable: a click primes the shrine and dismisses it (dismiss_on_click), and hovering shows
 * "Click to prime this shrine for attack." 30 px over its point (txt_delta_y -30, the tip at the
 * overlay's own point, AbstractAnnouncementOverlay.as getTip 716-734). Only players with Piety I
 * see it (750-753); solo has no Piety gate (ROOK_SOLO), and online alone needs none either.
 */
let primePrompt = null; // { target, handle, hit, tip }

function primePromptWanted(engine) {
  const a = here(engine);
  if (!a || !canStrike(a)) return null;
  const shrine = shrineTarget(engine);
  if (!shrine?.sprite || shrine.sprite.destroyed) return null;
  if (mp) {
    if (a.primed) return null;
    if (!mpAlone() && !engine.learnedSkills?.includes(MP_ROOK.primeSkill)) return null;
  } else if (primed) return null;
  return shrine;
}

function hidePrimePrompt() {
  if (!primePrompt) return;
  primePrompt.handle?.stop();
  for (const v of [primePrompt.hit, primePrompt.tip]) if (v && !v.destroyed) v.destroy();
  primePrompt = null;
}

function updatePrimePrompt(engine) {
  const shrine = primePromptWanted(engine);
  // A stunned Rook takes no stun click (canStun), so while the prompt is up the flying Rook
  // never sits over it and swallows the click meant for the arrow.
  if (ui?.rook && !ui.rook.destroyed) ui.rook.eventMode = shrine ? 'none' : 'static';
  if (!shrine) {
    hidePrimePrompt();
    return;
  }
  if (primePrompt?.target !== shrine) {
    hidePrimePrompt();
    primePrompt = shrinePrompt(engine, shrine, 'click_to_prime', () => {
      engine.setData('rookPrimePrompt', 'clicked');
      hidePrimePrompt();
      prime(engine, shrine);
    });
    engine.setData('rookPrimePrompt', 'shown');
  }
  const p = placeShrinePrompt(primePrompt, 'click_to_prime');
  engine.setData('rookPrimePromptAt', `${Math.round(p.x)},${Math.round(p.y)}`);
  // QA: &rookprimetip=1 holds the hover tip up for screenshots.
  if (engine.param?.('rookprimetip') === '1') primePrompt.tip.visible = true;
}

/**
 * A clickable arrow overlay on a shrine's top (click_to_prime, click_to_donate: AbstractAnnouncementOverlay.as with
 * mouse.is_clickable): the overlay, its hit area (the stage, 115 x 138, standing on the shrine's top), and its hover
 * tip. `onPress` runs on the press, before game.js's own canvas pointerdown (Pixi's listener was added first): the
 * click is the arrow's, not a click on the shrine under it (no verb menu opens).
 */
function shrinePrompt(engine, shrine, key, onPress) {
  const { PIXI } = engine;
  const spr = shrine.sprite;
  const use = OVERLAY_USES[key];
  const point = () => ({ x: spr.x + use.dx, y: displayTopOf(spr) + use.dy });
  const handle = playOverlay(PIXI, key, { layer: engine.fxLayer, at: point, durationMs: use.durationMs, loop: use.loop });
  const hit = new PIXI.Graphics().rect(-57, -138, 114, 138).fill({ color: 0xffffff, alpha: 0.001 });
  hit.eventMode = 'static';
  hit.cursor = 'pointer';
  hit.zIndex = 100001;
  hit.label = `rook:${key}`;
  // #1255: a hover tip, a world label: left out of a Snap.
  const tip = markWorldLabel(new PIXI.Container());
  const words = makeWorldLabel(PIXI, { text: use.txt, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 12, fontWeight: '700', fill: 0x2a2a2a } });
  anchorBottomCentre(words, 'text');
  const pad = 6;
  const box = new PIXI.Graphics().roundRect(-words.width / 2 - pad, -words.height - pad * 2, words.width + pad * 2, words.height + pad * 2, 5).fill({ color: 0xfffbe8, alpha: 0.96 }).stroke({ width: 1, color: 0x8c7b4f, alpha: 0.9 });
  words.y = -pad;
  tip.addChild(box, words);
  tip.visible = false;
  tip.eventMode = 'none';
  tip.zIndex = 100002;
  hit.on('pointerover', () => { tip.visible = true; });
  hit.on('pointerout', () => { tip.visible = false; });
  hit.on('pointerdown', (ev) => {
    ev?.stopPropagation?.();
    ev?.nativeEvent?.stopImmediatePropagation?.();
    onPress();
  });
  engine.fxLayer.addChild(hit, tip);
  return { target: shrine, handle, hit, tip, point };
}

/** Keeps a shrinePrompt's hit area and tip on the shrine's top; returns the point. */
function placeShrinePrompt(prompt, key) {
  const p = prompt.point();
  prompt.hit.x = p.x;
  prompt.hit.y = p.y;
  prompt.tip.x = p.x;
  prompt.tip.y = p.y + OVERLAY_USES[key].txtDy;
  return p;
}

/**
 * #926 items/include/shrines.js showDonateOverlay 795-817: while a shrine is primed, click_to_donate sits on its top
 * for everyone but the player who primed it (apiSendAnnouncementX(annc, this.priming_pc), primeStart 909-920; the
 * primer is held by the locking shrine_power_up). It is clickable (click_verb 'donate_to', dismiss_on_click): one
 * click opens the offering chooser, walking into reach first as the verb menu's Strike does. It comes back 3 s after
 * an offering (shrineAttack 967, resumeDonateOverlay) and when the chooser closes. Solo the player primes and strikes
 * both (ROOK_SOLO), so the arrow is theirs.
 */
let donatePrompt = null; // { target, handle, hit, tip, point }
let donateRestUntil = 0;

function donatePromptWanted(engine) {
  const shrine = primed?.target;
  if (!shrine?.sprite || shrine.sprite.destroyed) return null;
  if (mp && primed.by != null && primed.by === mpMyId()) return null;
  if (offerPanel) return null;
  const t = now();
  if (t < donateRestUntil || t < (mp ? mp.strikeAt || 0 : primed.strikeAt || 0)) return null;
  return shrine;
}

function hideDonatePrompt() {
  if (!donatePrompt) return;
  donatePrompt.handle?.stop();
  for (const v of [donatePrompt.hit, donatePrompt.tip]) if (v && !v.destroyed) v.destroy();
  donatePrompt = null;
}

/** The click on click_to_donate: the shrine's own Strike the Rook verb (its reason when it can't), then the chooser. */
function donateClicked(engine, shrine) {
  engine.setData('rookDonatePrompt', 'clicked');
  hideDonatePrompt();
  donateRestUntil = now() + 1500;
  const verb = shrineVerbs(engine, shrine, here(engine)).find((v) => v.id === 'rook_strike');
  if (!verb?.enabled) {
    engine.toast(verb?.reason || ROOK_TEXT.strikeNeedsPrime, 2200);
    return;
  }
  if (typeof engine.requestVerb === 'function') engine.requestVerb(shrine, verb, { run: () => openOfferPanel(engine, shrine) });
  else openOfferPanel(engine, shrine);
}

function updateDonatePrompt(engine) {
  const shrine = donatePromptWanted(engine);
  if (!shrine) {
    if (donatePrompt) engine.setData('rookDonatePrompt', 'hidden');
    hideDonatePrompt();
    return;
  }
  if (donatePrompt?.target !== shrine) {
    hideDonatePrompt();
    donatePrompt = shrinePrompt(engine, shrine, 'click_to_donate', () => donateClicked(engine, shrine));
    engine.setData('rookDonatePrompt', 'shown');
  }
  const p = placeShrinePrompt(donatePrompt, 'click_to_donate');
  engine.setData('rookDonatePromptAt', `${Math.round(p.x)},${Math.round(p.y)}`);
  if (engine.param?.('rookprimetip') === '1') donatePrompt.tip.visible = true;
}

function updatePrimeFx(engine) {
  if (!primed) return;
  if (now() >= primed.until && !primed.mp) {
    endPrime(engine, true);
    return;
  }
  const spr = primed.target.sprite;
  if (!spr || spr.destroyed) return;
  // G382 shrines.js 907-924: shrine_power_up at the shrine (x - 40, y + 10, 1 s late) while it is primed.
  // click_to_donate on its top is the donate prompt (updateDonatePrompt, #926).
  if (!primed.art) {
    const pu = OVERLAY_USES.shrine_power_up;
    primed.art = [
      playOverlay(engine.PIXI, 'shrine_power_up', {
        layer: engine.fxLayer,
        at: () => ({ x: spr.x + pu.dx, y: spr.y + pu.dy }),
        durationMs: Math.max(1000, primed.until - now()),
        delayMs: pu.delayMs,
        state: pu.state,
      }),
    ];
  }
  if (!primed.ring || primed.ring.destroyed) {
    primed.ring = new engine.PIXI.Graphics();
    primed.ring.eventMode = 'none';
    engine.fxLayer.addChild(primed.ring);
  }
  const t = now();
  const g = primed.ring;
  g.clear();
  // The time left, over the click_to_donate arrow.
  const ay = displayTopOf(spr) - 150;
  const left = Math.max(0, primed.until - t);
  g.arc(spr.x, ay, 12, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * left) / ROOK_SOURCE.primeMs).stroke({ width: 4, color: 0xffe066, alpha: 0.95 });
}

// ---------------------------------------------------------------------------
// Revive and balm
// ---------------------------------------------------------------------------

function balmCount(engine) {
  return countItem(engine.inv, BALM_CLASS);
}

/*
 * Each tube keeps its own pours (potion_rook_balm.js 25 points_capacity 5, 36 instanceProps
 * points_remaining; tool_base use(1) lowers only that tube), kept per copy in js/tools.js (2026-11-04:
 * one balmPoints for every tube made a new tube start where the last one left off). save.balmPoints
 * only stands in for an engine with no tool state (pure callers, older tests).
 */
function balmCopies(engine) {
  return keepsCopies(engine, BALM_CLASS);
}

/** Pours left in the tube a verb acts on (copy null: the one in use), or 0 with none. */
function balmLeft(engine, copy = null) {
  if (balmCopies(engine)) return balmCount(engine) > 0 ? copyChargesLeft(engine, BALM_CLASS, copy) : 0;
  return save.balmPoints || (balmCount(engine) > 0 ? ROOK_SOURCE.balmPoints : 0);
}

/** One pour off the tube (copy null: the one in use); an emptied tube leaves the pack. */
function pourBalm(engine, copy = null) {
  if (balmCopies(engine)) {
    const used = spendCopyCharge(engine, BALM_CLASS, copy);
    return { ok: Boolean(used?.ok) };
  }
  const use = useBalmPoint(save, balmCount(engine));
  if (use.ok && use.consumeItem) removeItem(engine.inv, BALM_CLASS, 1);
  return { ok: use.ok };
}

function nearestRooked(engine, range = ROOK_SOURCE.balmRange) {
  const p = engine.player;
  let best = null;
  for (const [key, row] of tracked) {
    const spr = row.target.sprite;
    if (!spr || spr.destroyed) continue;
    const d = Math.abs(spr.x - p.x);
    if (d <= range && (!best || d < best.d)) best = { key, row, d };
  }
  return best;
}

function revive(engine, target, { balm = false, copy = null } = {}) {
  if (mp) return mpRevive(engine, target, { balm, copy });
  const key = keyOf.get(target);
  const s = slot(engine);
  if (!key || !s.rooked[key]) return false;
  if (balm) {
    const use = pourBalm(engine, copy);
    if (!use.ok) {
      engine.toast(ROOK_TEXT.balmNothing, 2000);
      return false;
    }
    save.stats.balms += 1;
    engine.achievement(`potions_used:${BALM_CLASS}`, 1);
    engine.refreshPack();
  }
  const energy = soloCost(ROOK_SOURCE.reviveEnergy);
  const mood = soloCost(ROOK_SOURCE.reviveMood);
  const r = applyReviveDose(s, key, { balm });
  if (!r.ok) return false;
  const energyBefore = Number(engine.pc.energy) || 0;
  const moodBefore = Number(engine.pc.mood) || 0;
  const xp = grant(engine, { xp: r.xp, energy: -energy, mood: -mood });
  const label = rookLabel(target);
  const line = rookResponse(target.classId, r.response, Math.random, PLAYER_LABEL);
  // include/rook.js 183-206: the revived_* line carries the iMG, the energy and mood the dose
  // actually cost, and on the last dose the favor with every Giant.
  const slugs = slugsFromEffects({
    xp,
    energy: (Number(engine.pc.energy) || 0) - energyBefore,
    mood: (Number(engine.pc.mood) || 0) - moodBefore,
    favor: r.done && r.favor ? [{ giant: 'all', points: r.favor }] : 0,
  });
  if (line) engine.say(target, line, 4000, { slugs });
  save.stats.revives += 1;
  if (r.done) {
    const favor = engine.pc.giantFavor;
    // stats_add_favor_points('all'): capped at each emblem target (pc.addGiantFavor, inc_stats.js 975-976).
    if (typeof engine.pc.addGiantFavor === 'function') engine.pc.addGiantFavor('all', r.favor);
    else if (favor && typeof favor === 'object') for (const g of Object.keys(favor)) favor[g] = (favor[g] || 0) + r.favor;
    removeRookedVisual(engine, key);
    revivedRainbow(engine, target.sprite);
    engine.playSound('RAINBOW_FULLYREVIVED', { volume: 0.5 });
    save.stats.fullRevives += 1;
    engine.pushActivity({ base: `You revived a ${label}! +${r.favor} favor with every Giant`, effects: { xp, energy: -energy, mood: -mood } });
    lastAction = `revived:${key}`;
  } else {
    engine.pushActivity({ base: `You helped revive a ${label} (${r.doses}/${ROOK_SOURCE.reviveHealers})`, effects: { xp, energy: -energy, mood: -mood } });
    lastAction = `revive_dose:${key}:${r.doses}`;
  }
  engine.save();
  return true;
}

function rookedVerbs(engine, target) {
  const key = keyOf.get(target);
  const s = slot(engine);
  const row = s.rooked[key];
  const label = rookLabel(target);
  const energy = costOf(ROOK_SOURCE.reviveEnergy);
  const verbs = [];
  if (balmLeft(engine) > 0) {
    verbs.push({
      id: 'rook_apply_balm',
      label: 'Apply Balm to',
      enabled: true,
      tooltip: `Revive this ${label.toLowerCase()} with some Rook Balm`,
      durationMs: ROOK_SOURCE.balmPourMs,
      energy,
    });
  }
  const enough = (engine.pc.energy || 0) > energy;
  // Multiplayer: one dose per player (items/include/rook.js startRevive 112), and three given or
  // under way at most (canRevive 359-375; G605: others' doses in progress count).
  const dosed = Boolean(mp && row?.by?.includes(mp.client.me?.id));
  const full = Boolean(mp) && !dosed && reviveFull(row, mp.client.me?.id);
  verbs.push({
    id: 'rook_revive',
    // #251: "(3/3)" read as finished while only two doses were in; say how many have helped so far.
    label: `Revive (${row?.doses || 0} of ${ROOK_SOURCE.reviveHealers} have helped)`,
    enabled: enough && !dosed && !full,
    reason: dosed ? ROOK_TEXT.reviveDone(rookSingle(target)) : full ? ROOK_TEXT.reviveFull(rookSingle(target)) : enough ? '' : "You don't have enough energy to do that!",
    tooltip: ROOK_TEXT.reviveTooltip.replace('$itemclass', label.toLowerCase()).replace('$energy_cost', String(energy)),
    durationMs: ROOK_SOURCE.reviveMs,
    energy,
  });
  return verbs;
}

function shrineVerbs(engine, target, a) {
  const stunned = canStrike(a);
  const cost = costOf(ROOK_SOURCE.primeEnergy, { armor: armored() });
  const isPrimed = mp ? Boolean(a?.primed) : primed?.target === target;
  const pietyless = Boolean(mp) && !mpAlone() && !engine.learnedSkills?.includes(MP_ROOK.primeSkill);
  const gate = strikeGate(engine, target);
  return [
    {
      id: 'rook_prime',
      label: isPrimed ? 'Primed!' : 'Prime',
      enabled: stunned && !isPrimed && !pietyless && (engine.pc.energy || 0) > cost,
      reason: pietyless ? MP_ROOK_TEXT.needsPiety : isPrimed ? 'This shrine is already primed.' : stunned ? '' : ROOK_TEXT.primeNotStunned,
      tooltip: ROOK_TEXT.primeTooltip.replace('$energy_cost', String(cost)),
      energy: cost,
      durationMs: 0,
    },
    {
      id: 'rook_strike',
      label: 'Strike the Rook',
      enabled: gate.ok,
      reason: gate.ok ? '' : gate.reason,
      tooltip: 'Donate an offering through the primed shrine',
      durationMs: 0,
    },
  ];
}

// ---------------------------------------------------------------------------
// The waves' share of the player, and hugs and kisses (I720, I317: js/rook-waves.js), solo and online.
// Nothing here is ever saved: a reload, a new street, a lost connection and the attack's end all drop it.
// ---------------------------------------------------------------------------

/** The seat id a knocked down Glitch lies on the ground with (engine.seatPlayer; the street sees the pose). */
const DOWN_SEAT = 'rook';
/** Px over the feet a lying Glitch's halo sits. */
const DOWN_HALO_UP = 74;
/** A little under the server's own reach, as places lag. */
const HELP_REACH = ROOK_WAVES.reach - 20;
const BEAR_FX = Object.freeze({ ms: 2600, wide: 150 });
const PLACE_MS = 500;
const WAVES_ZONE = 'rook-waves';

const waves = { down: [], felled: false, dizzyUntil: 0, used: new Set(), given: 0, halos: new Map(), view: null, placedAt: 0, zone: '', fx: null, shown: { wave: '', card: '' } };

function iAmDown() {
  const me = mpMyId();
  return waves.down.some((d) => d.id === me && d.until > now());
}

function makeDizzy(engine) {
  waves.dizzyUntil = now() + ROOK_WAVES.dizzyMs;
  engine.pushActivity(ROOK_WAVE_TEXT.dizzyLine);
}

function mpUp(engine, ev, me) {
  if (ev.id === me) {
    engine.pushActivity(ev.by ? ROOK_WAVE_TEXT.upBy(String(ev.byName || '')) : ROOK_WAVE_TEXT.up);
    waves.dizzyUntil = now() + ROOK_WAVES.dizzyMs; // Rook Recovery follows Rooked (include/rook.js 24-28)
  } else if (ev.by === me && me != null) engine.pushActivity(ROOK_WAVE_TEXT.upThem(String(ev.name || '')));
  lastAction = `up:${ev.id}:${ev.by}`;
}

/** Down on the ground where you are (a Glitch in the air or on a ladder comes down to the floor under it). */
function fall(engine) {
  waves.felled = true;
  const p = engine.player;
  if (!p || engine.playerSeat?.()) return; // sitting somewhere already: you stay on it
  if (String(engine.currentAction?.verbId || '').startsWith('rook_')) engine.cancelCurrentAction?.({ quiet: true });
  const y = p.onGround ? p.y : groundUnder(engine, p.x, p.y);
  if (!Number.isFinite(y)) return;
  const facing = p.facing === 'left' ? -1 : 1;
  engine.seatPlayer?.({ pose: 'lie_sofa', id: DOWN_SEAT, x: p.x, y, facing, side: facing, standX: p.x, standY: y, jumpY: y - 1 });
}

function getUp(engine) {
  waves.felled = false;
  if (engine.playerSeat?.()?.id === DOWN_SEAT) engine.standPlayer?.('walk');
}

function dropWaves(engine) {
  waves.down = [];
  waves.dizzyUntil = 0;
  if (waves.felled) getUp(engine);
  for (const id of [...waves.halos.keys()]) dropDownHalo(id);
  waves.used.clear();
  waves.given = 0;
  dropBearFx();
  hideWaves(engine);
  waves.view?.drop();
  waves.view = null;
}

function dropDownHalo(id) {
  const halo = waves.halos.get(id);
  waves.halos.delete(id);
  if (halo && !halo.destroyed) halo.destroy();
}

/** The rooked halo over every Glitch on the ground (addHalo's own, as on the animals). */
function drawDownHalos(engine) {
  const live = new Set(waves.down.map((d) => d.id));
  for (const id of [...waves.halos.keys()]) if (!live.has(id)) dropDownHalo(id);
  if (!live.size || !loader?.clip(ROOK_SHEETS.halo).length) return;
  for (const id of live) {
    const at = mpPosOf(engine, id);
    if (!at) continue;
    let halo = waves.halos.get(id);
    if (!halo || halo.destroyed) {
      halo = makeHalo(engine);
      waves.halos.set(id, halo);
    }
    halo.x = at.x;
    halo.y = at.y - DOWN_HALO_UP;
  }
}

function keyLabel(key) {
  const classId = String(key || '').split(':')[0];
  return classId ? rookSingle({ classId, label: ITEM_CATALOG[classId]?.label }) : '';
}

/** The player's bear for a hug or a kiss (a kiss needs its Lips, emotional_bear.js 61). */
function loveKit(engine, kind) {
  const bear = countItem(engine.inv, EMOTIONAL_BEAR_ITEM_ID) > 0;
  return { bear, can: bear && (kind !== 'kiss' || Boolean(engine.emotionalBearUpgrades?.()?.includes('kiss'))) };
}

/** A thing's key when a hug on it can count: a rookable thing, not rooked, one the server knows online. */
function loveKey(engine, target) {
  const key = keyOf.get(target);
  if (!key || slot(engine).rooked[key] || (mp && !serverKey(key))) return '';
  return key;
}

function loveRefusal(engine, kind, target) {
  const T = ROOK_WAVE_TEXT;
  const a = here(engine);
  if (loveWindow(a, now())?.kind !== kind) return T.closed;
  if (iAmDown()) return T.onGround;
  const key = loveKey(engine, target);
  if (!key || waves.used.has(key)) return T.used;
  if (waves.given >= ROOK_WAVES.loveEach) return T.enough;
  if ((a.heldMs ?? a.loveHeldMs ?? 0) >= ROOK_WAVES.loveMaxMs) return T.full;
  if (Math.abs(target.sprite.x - engine.player.x) > ROOK_WAVES.reach || Math.abs(target.sprite.y - engine.player.y) > ROOK_WAVES.reach) return T.nobodyNear;
  if ((engine.pc.energy || 0) <= costOf(ROOK_WAVES.loveEnergy[kind])) return T.tired[kind](rookSingle(target));
  return '';
}

/** The nearest thing in reach a hug or kiss still counts on. */
function lovePick(engine, kind) {
  const p = engine.player;
  let best = null;
  for (const e of rookableTargets(engine)) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > ROOK_WAVES.reach || (best && d >= best.d) || waves.used.has(e.key) || !loveKey(engine, e.target)) continue;
    best = { key: e.key, target: e.target, label: rookSingle(e.target), d };
  }
  return best;
}

function giveLoveTo(engine, target) {
  const a = here(engine);
  const kind = loveWindow(a, now())?.kind;
  if (!kind || !target?.sprite || target.sprite.destroyed) return false;
  const why = loveRefusal(engine, kind, target);
  if (why) {
    engine.toast(why, 2200);
    return false;
  }
  const key = loveKey(engine, target);
  if (mp) return Boolean(mp.client.send('rook_hug', { kind, key }));
  const r = giveLove(a, { kind, key, now: now() });
  if (!r.ok) {
    engine.toast(r.reason, 2200);
    return false;
  }
  const energy = costOf(ROOK_WAVES.loveEnergy[kind]);
  grant(engine, { energy: -energy });
  engine.pushActivity({ base: ROOK_WAVE_TEXT.gave[kind]('You', rookSingle(target)), effects: { energy: -energy } });
  onLoveGiven(engine, { kind, key, add: r.addMs }, true);
  engine.save();
  return true;
}

function onLoveWindow(engine, kind) {
  ensureUi(engine);
  waves.used.clear();
  waves.given = 0;
  const line = `${ROOK_WAVE_TEXT.window[kind]}.`; // the card says it, so the log only
  if (engine.notify?.moment) engine.notify.moment(line);
  else engine.pushActivity(line);
  lastAction = `window:${kind}`;
}

/** Someone's hug or kiss landed: the bear over it, and how much longer the Rook stays stunned. */
function onLoveGiven(engine, ev, mine) {
  const kind = ev.kind === 'kiss' ? 'kiss' : 'hug';
  const key = String(ev.key || '');
  waves.used.add(key);
  if (mine) waves.given += 1;
  else if (mp) setFeed(`${ROOK_WAVE_TEXT.gave[kind](String(ev.name || 'Someone'), keyLabel(key))} ${ROOK_WAVE_TEXT.longer(Math.round((Number(ev.add) || 0) / 1000))}.`, 4000);
  const at = rookableTargets(engine).find((e) => e.key === key);
  if (at && (mine || !waves.fx)) showBearFx(kind, at.target);
  if (mine) engine.playSound(kind === 'kiss' ? 'KISS_SEND' : 'EMO_BEAR_HUG', { volume: 0.5 });
  wavesView(engine)?.note(ROOK_WAVE_TEXT.longer(Math.round((Number(ev.add) || 0) / 1000)));
  lastAction = `${kind}:${key}`;
}

/** emotional_bear.js's own hug and kiss, over the animal or plant (none with reduced motion: the note says it). */
function showBearFx(kind, target) {
  dropBearFx();
  if (typeof document === 'undefined' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  if (kind === 'hug' && engineRef?.PIXI && target?.sprite && !target.sprite.destroyed) {
    const layer = engineRef.fxLayer || engineRef.entityLayer;
    const use = OVERLAY_USES.emo_bear_hug;
    if (layer && use) {
      playOverlay(engineRef.PIXI, 'emo_bear_hug', {
        layer,
        at: () => ({ x: target.sprite.x + use.dx, y: target.sprite.y + use.dy }),
        wh: use.wh,
        durationMs: use.durationMs,
        loop: false,
        alive: () => !target.sprite.destroyed,
        resolution: engineRef.resolution || 1,
      });
    }
  }
  const root = document.getElementById('game-root');
  if (!root) return;
  const img = document.createElement('img');
  img.className = 'rook-waves-bear';
  img.alt = '';
  img.width = BEAR_FX.wide;
  img.src = `${emotionalBearAnimationUrl(kind, { drawnCssPx: BEAR_FX.wide, dpr: globalThis.devicePixelRatio })}?play=${now()}`;
  root.append(img);
  waves.fx = { img, target, until: now() + BEAR_FX.ms };
  placeBearFx();
}

function placeBearFx() {
  const { img, target, until } = waves.fx || {};
  if (!img) return;
  const spr = target?.sprite;
  if (now() > until || !spr || spr.destroyed || !badgePlace) {
    dropBearFx();
    return;
  }
  const g = spr.getGlobalPosition();
  img.style.transform = `translate(${Math.round(badgePlace.origin.x + g.x * badgePlace.scale - BEAR_FX.wide / 2)}px, ${Math.round(badgePlace.origin.y + (g.y - 40) * badgePlace.scale)}px) translateY(-100%)`;
}

function dropBearFx() {
  waves.fx?.img?.remove();
  waves.fx = null;
}

function wavesView(engine) {
  if (waves.view?.root.isConnected) return waves.view;
  const host = typeof document === 'undefined' ? null : document.getElementById?.('game-root');
  if (!host) return null;
  waves.view = createRookWavesView(host, { onAct: (act) => waveAct(engineRef || engine, act) });
  waves.placedAt = 0;
  return waves.view;
}

function waveAct(engine, act) {
  if (act.act === 'help') return mp?.client.send('rook_help', { id: act.id });
  const entry = rookableTargets(engine).find((e) => e.key === act.key);
  return entry ? giveLoveTo(engine, entry.target) : false;
}

/** Under whatever hangs from the top bar on the left (Classic's energy dial, the nameplate, the route GPS, the minimap). */
function placeWaves(engine) {
  const root = document.getElementById('game-root');
  if (!root || !waves.view) return;
  const rr = root.getBoundingClientRect();
  const own = rootRect(waves.view.root, rr);
  const right = own ? own.right : rr.width / 2;
  let top = 0;
  for (const el of [document.querySelector('.top-bar'), ...document.querySelectorAll('.top-bar .meta-pill, .top-bar .classic-energy-text'), document.getElementById('street-nameplate'), document.querySelector('.route-gps'), document.getElementById('street-minimap')]) {
    const r = rootRect(el, rr);
    if (r && r.left < right && r.top < rr.height * 0.4) top = Math.max(top, r.bottom);
  }
  waves.view.place(top + 8);
  // The notices keep off the card and its button (engine.reserveZone, js/notify-view.js), as off the badge.
  const box = rootRect(waves.view.root, rr);
  const key = box ? [box.left, box.top, box.right, box.bottom].map(Math.round).join(',') : '';
  if (key === waves.zone) return;
  waves.zone = key;
  engine?.reserveZone?.(WAVES_ZONE, box);
}

function hideWaves(engine) {
  waves.view?.show();
  waves.shown = { wave: '', card: '' };
  if (waves.zone) engine?.reserveZone?.(WAVES_ZONE, null);
  waves.zone = '';
}

function updateWaves(engine, a) {
  const t = now();
  if (waves.down.length) waves.down = waves.down.filter((d) => d.until > t);
  const down = iAmDown();
  if (down && !waves.felled) fall(engine);
  else if (!down && waves.felled) getUp(engine);
  drawDownHalos(engine);
  if (waves.fx) placeBearFx();
  const wave = nextWave(a);
  const love = loveWindow(a, t);
  if (!wave && !love && !waves.down.length && waves.dizzyUntil <= t) {
    if (waves.shown.wave || waves.shown.card) hideWaves(engine);
    return;
  }
  const view = wavesView(engine);
  const p = engine.player;
  const kit = love ? loveKit(engine, love.kind) : null;
  const near = waves.down.filter((d) => {
    const at = mpPosOf(engine, d.id);
    return at && Math.hypot(at.x - p.x, at.y - p.y) <= HELP_REACH;
  }).map((d) => d.id);
  const card = rookCard({
    now: t, me: mpMyId(), down: waves.down, near, love, kit, given: waves.given, held: a?.heldMs ?? a?.loveHeldMs ?? 0,
    pick: kit?.can ? lovePick(engine, love.kind) : null, dizzyUntil: waves.dizzyUntil,
  });
  const was = `${waves.shown.wave}|${waves.shown.card}`;
  waves.shown = { wave: wave ? ROOK_WAVE_TEXT.wave(wave) : '', card: card ? `${card.kind}:${card.button?.act || ''}` : '' };
  if (!view) return;
  view.show({ wave: wave ? { text: waves.shown.wave, hint: ROOK_WAVE_TEXT.waveHint[wave - 1] } : null, card });
  if (t - waves.placedAt > PLACE_MS || was !== `${waves.shown.wave}|${waves.shown.card}`) {
    waves.placedAt = t;
    placeWaves(engine);
  }
}

// ---------------------------------------------------------------------------
// Multiplayer (phase 4): one shared attack per street, owned by the realtime
// server (groddle-afternoon-server/rook.go; the pure half is js/rook-mp.js). Everyone on the
// street sees the same herald, Rook, health, stun, orbs, primed shrine and
// wing beats; each player's own share arrives as rook_you and lands on their
// own save here. Solo never reaches this section (mp stays null).
// ---------------------------------------------------------------------------

/** A metabolic cost: the solo 100-energy-tank scale in solo, the source value in multiplayer. */
function costOf(sourceValue, opts = {}) {
  if (!mp) return soloCost(sourceValue, opts);
  let value = sourceValue;
  if (opts.armor) value = opts.armorRule === 'none' ? 0 : value / 2;
  return Math.max(0, Math.round(value));
}

/** realtime-feature sharedStreet: the street others share, or '' in a private place. */
function mpSharedStreet(engine) {
  return publicStreet(engine);
}

function mpBind(engine) {
  if (mp) return mp;
  const client = engine.query?.('realtimeClient');
  if (!client) return null;
  mp = { client, street: '', synced: '', snapped: '', syncAt: 0, askedAt: 0, reasked: false, attack: null, slot: { rooked: {}, pendingBeats: 0 }, arts: new Map(), lastYou: '', world: [] };
  // An MP save never runs a local attack (older saves may hold one from before the server owned them).
  save.active = null;
  client.on('msg:rook', (msg) => mpOnRook(engineRef || engine, msg));
  client.on('msg:rook_you', (msg) => mpOnYou(engineRef || engine, msg));
  // R3: a defeat's XP is owed until saved (groddle-afternoon-server owe.go, rook.go defeat).
  client.owed?.('rook_you', (msg) => {
    if (!mp) return false;
    mpOnYou(engineRef || engine, msg);
  });
  client.on('msg:rook_no', (msg) => {
    const eng = engineRef || engine;
    if (msg?.message) eng.toast?.(String(msg.message), 2400);
    lastAction = `refused:${msg?.what || ''}:${msg?.code || ''}`;
    if (mp && msg?.what === 'strike' && msg?.code !== 'recharging') mp.strikeAt = 0;
    // G605: the server would not let this dose start (three given or under way): the bar stops.
    if (msg?.what === 'revive_start' && eng.currentAction?.verbId === 'rook_revive') eng.cancelCurrentAction?.({ quiet: true });
  });
  // G799: every attack under way, for the Butler (the server's rook_attacks, Glitch's
  // rook_attack_tracker): told when it changes, asked for on each connect.
  client.on('msg:rook_attacks', (msg) => {
    mp.world = attacksFromServer(msg?.attacks);
  });
  client.on('state', ({ state }) => {
    if (state === 'online') {
      client.send('rook_attacks', {});
      return;
    }
    mp.synced = '';
    mp.snapped = '';
    mp.reasked = false;
    waves.down = []; // the server forgot it with the socket
  });
  if (client.state === 'online') client.send('rook_attacks', {});
  client.on('roster', ({ street }) => {
    if (street !== mp.synced) mp.synced = '';
  });
  return mp;
}

function mpMyId() {
  return mp?.client?.me?.id ?? null;
}

/** Where a player stands: you, or another Glitch the realtime client knows. */
function mpPosOf(engine, id) {
  if (id != null && id === mpMyId()) return engine.player ? { x: engine.player.x, y: engine.player.y } : null;
  const p = mp?.client?.players?.find((x) => x.id === id);
  return p ? { x: Number(p.x) || 0, y: Number(p.y) || 0 } : null;
}

function mpLeaveStreet(engine) {
  dropWaves(engine);
  for (const by of [...mp.arts.keys()]) mpDropArt(by);
  mpDropGlows();
  if (mp.attack) stopMusic();
  mp.attack = null;
  mp.slot.rooked = {};
  mp.street = '';
  mp.synced = '';
  mp.snapped = '';
  mp.askedAt = 0;
  mp.reasked = false;
  for (const h of primed?.art || []) h.stop();
  primed = null;
}

function mpTick(engine, t) {
  if (save.active) save.active = null;
  if (!mpBind(engine)) return;
  const street = mpSharedStreet(engine);
  if (street !== mp.street) {
    mpLeaveStreet(engine);
    mp.street = street;
    mp.syncAt = t + 1500; // the street's critters and trees are scanned (and keyed) by then
  }
  if (!street) return;
  // Ask once the server has us on this street and our rookable keys are known.
  if (!mp.synced && mp.client.state === 'online' && mp.client.street === street && t >= mp.syncAt) {
    const entries = rookableTargets(engine);
    if (mp.client.send('rook_sync', { keys: syncKeys(entries), objs: syncObjs(entries), w: 1 })) mp.synced = street;
  } else if (mp.synced === street && mp.client.state === 'online' && resyncDue(mp.attack, { now: now(), askedAt: mp.askedAt })) {
    // R71: a server clock this page counts down ran out and its message never came: ask again.
    const entries = rookableTargets(engine);
    if (mp.client.send('rook_sync', { keys: syncKeys(entries), objs: syncObjs(entries), w: 1 })) {
      mp.askedAt = now();
      mp.reasked = true;
    }
  }
  mpSyncPrimed(engine);
}

/** The primed shrine for everyone (shrines.js primeStart: anyone may then donate). */
function mpSyncPrimed(engine) {
  const p = mp.attack?.primed;
  const shrine = shrineTarget(engine);
  if (!p || !shrine) {
    if (primed?.mp) {
      if (primed.ring && !primed.ring.destroyed) primed.ring.destroy();
      for (const h of primed.art || []) h.stop();
      primed = null;
      // #926: not closeOfferPanel(): the chooser stays while the Rook is still stunned and the shrine can
      // be primed again (updateOfferPanel), so a choice under way is not lost at the prime's end.
    }
    return;
  }
  if (!primed?.mp || primed.target !== shrine) {
    if (primed?.target !== shrine) for (const h of primed?.art || []) h.stop();
    primed = { mp: true, target: shrine, until: p.until, damage: 0, strikeAt: 0, ring: primed?.ring, art: primed?.target === shrine ? primed.art : null };
  }
  primed.until = p.until;
  primed.by = p.by;
}

function mpOnRook(engine, msg) {
  if (!mp || !msg || msg.street !== engine.streetTsid || msg.street !== mp.street) return;
  const t = now();
  const before = mp.attack;
  mp.attack = attackFromServer(msg.attack, msg.street, t);
  if (mp.attack && Array.isArray(msg.attack.away)) mp.attack.away = msg.attack.away.map(Number);
  mp.slot.rooked = rookedFromServer(msg.rooked);
  waves.down = downFromServer(msg.down, t);
  const a = mp.attack;
  if (msg.snap && mp.reasked) {
    // R71: the answer to a re-ask is not an arrival; say once what the missed messages would have.
    mp.reasked = false;
    for (const type of missedEvents(before, a)) mpEvent(engine, a, { type });
  } else if (msg.snap) {
    mp.snapped = msg.street;
    // onPlayerEnterRooked (inc_rook.js 628-655): the ROOK ATTACK! overlay and the music for an arrival.
    if (a && rookPresent(a) && a.phase !== 'dead' && a.phase !== 'departed') {
      ensureUi(engine);
      showOverlay(engine, ROOK_TEXT.attack);
      startMusic(engine);
    } else if (a?.phase === 'herald') ensureUi(engine);
  }
  const ev = msg.ev && typeof msg.ev === 'object' ? msg.ev : null;
  if (ev) mpEvent(engine, a, ev);
  if (!a && before) {
    stopMusic();
    for (const by of [...mp.arts.keys()]) mpDropArt(by);
    mpDropGlows();
  }
  mpSyncPrimed(engine);
  syncRookedVisuals(engine, rookableTargets(engine));
  // R59b: at most every 250 ms (the tick publishes the rest), not some 30 attributes per message.
  publish(engine);
}

function mpEvent(engine, a, ev) {
  const me = mpMyId();
  const mine = ev.by != null && ev.by === me;
  switch (ev.type) {
    case 'herald_warning':
    case 'angry2':
    case 'angry3':
      ensureUi(engine);
      handleEvents(engine, a, [{ type: ev.type, n: Number(ev.n) || 1, at: now() }]);
      break;
    case 'attack_start':
      ensureUi(engine);
      save.stats.attacks += 1;
      handleEvents(engine, a, [{ type: 'attack_start', at: now() }]);
      break;
    case 'wing_beat':
      mpWingBeatFx(engine, a, Array.isArray(ev.hit) ? ev.hit.map(String) : []);
      if (Array.isArray(ev.dizzy) && ev.dizzy.includes(me)) makeDizzy(engine);
      break;
    case 'depart':
      onDepart(engine, ev.lost === true);
      break;
    case 'window':
      onLoveWindow(engine, ev.kind === 'kiss' ? 'kiss' : 'hug');
      break;
    case 'hug':
      onLoveGiven(engine, ev, mine);
      break;
    case 'up':
      mpUp(engine, ev, me);
      break;
    case 'stun_recovery':
      setFeed('The Rook shakes off the stun. Stun it again!');
      lastAction = 'stun_recovery';
      break;
    case 'clear':
      stopMusic();
      lastAction = ev.defeated ? 'clear:defeated' : 'clear';
      break;
    case 'crowd':
      setFeed(MP_ROOK_TEXT.stronger);
      lastAction = `crowd:${ev.crowd}`;
      break;
    case 'orb_start':
      engine.playSound('FOCUSING_ORB', { volume: mine ? 0.5 : 0.35 });
      if (!mine) setFeed(MP_ROOK_TEXT.joinHint(ev.name || 'Someone'), 8000);
      lastAction = `orb_start:${ev.by}`;
      break;
    case 'orb_join':
      lastAction = `orb_join:${ev.by}:${ev.count}`;
      break;
    case 'orb_cancel':
      lastAction = `orb_cancel:${ev.by}`;
      break;
    case 'stun':
      mpStunFx(engine, a, ev);
      break;
    case 'stun_failed':
      if (ev.text) setFeed(String(ev.text));
      if (ev.first) showOverlay(engine, ROOK_TEXT.firstStun);
      lastAction = 'stun_failed';
      break;
    case 'primed':
      setFeed(mine ? MP_ROOK_TEXT.primedYou : MP_ROOK_TEXT.primedBy(ev.name || 'Someone'));
      engine.playSound('DONATE_TO_SHRINE', { volume: 0.5 });
      lastAction = mine ? 'primed' : `primed_by:${ev.by}`;
      break;
    case 'prime_end':
      lastAction = 'prime_end';
      break;
    case 'strike':
      mpStrikeFx(engine, ev);
      break;
    case 'defeated':
      mpDefeatFx(engine);
      break;
    case 'revive':
      mpReviveFx(engine, ev);
      break;
    default:
      break;
  }
}

/** rookWingBeat (inc_rook.js 248-278): the swoop for everyone and the things the server rooked. */
function mpWingBeatFx(engine, a, hit) {
  swoop = { at: now(), ms: 1700 };
  shakeUntil = now() + 1100;
  const entries = rookableTargets(engine);
  const hits = new Set(hit);
  // items/include/trants.js onRooked: fruit gone, health -2, on this player's copy of the tree.
  // A tree in a shared street Patch (G564) is the server's: its stripped state comes as "patches".
  for (const e of entries) if (hits.has(e.key) && TRANT_META[e.classId] && e.target.state && !e.target.sharedPatch) rookTrantState(e.target.state);
  syncRookedVisuals(engine, entries);
  const cam = engine.camera;
  const first = entries.find((e) => hits.has(e.key) && e.x > cam.x + 40 && e.x < cam.x + cam.w * 0.75);
  if (first) {
    const line = rookResponse(first.classId, 'rooked');
    if (line) engine.say(first.target, line, 3500);
  }
  waveLines(engine, hit.length, a);
  engine.playSound('ROOK_CAW', { volume: 0.5, rate: 0.8, allowMultiple: true });
  lastAction = `wing_beat:${hit.length}`;
}

function mpStunFx(engine, a, ev) {
  const at = mpPosOf(engine, ev.by) || engine.player;
  const damage = Number(ev.damage) || 0;
  orbLaser(engine, Number(ev.joiners) || 0, at);
  featherFall(engine, at);
  setHeadClip('stun', { once: true, lockMs: 1100 });
  if (ui?.badge) {
    ui.badge.stamp.text = `STUN! ${damage}`;
    ui.badge.stampUntil = now() + 1400;
  }
  if (at) engine.floatText(at.x, at.y - 190, `STUN ${damage}`, 0xfff27a);
  if (ev.text) setFeed(String(ev.text));
  if (ev.first) showOverlay(engine, ROOK_TEXT.firstStun);
  if (ev.stunned) {
    // doStunned 415 and rook_attack.js stunned_text.
    showOverlay(engine, ROOK_TEXT.stunned);
    setFeed(ROOK_TEXT.stunnedNote, 9000);
    engine.playSound('MEDITATION_SUCCESS', { volume: 0.5 });
  }
  engine.playSound('EFFECT_MILD', { volume: 0.5 });
  lastAction = `stun:${damage}:${a?.stun ?? ''}`;
}

function mpStrikeFx(engine, ev) {
  const spr = shrineTarget(engine)?.sprite;
  const damage = Number(ev.damage) || 0;
  if (spr && !spr.destroyed) {
    shrineLaser(engine, spr, Number(ev.beam) || 1);
    engine.floatText(spr.x, spr.y - 170, `-${damage}`, 0xff5a6e);
  }
  setHeadClip('stunnedHit', { once: true, lockMs: 1100 });
  if (ev.text) setFeed(String(ev.text));
  lastAction = `strike:${damage}:${ev.health}`;
}

/** rookStateChange('dead') (inc_rook.js 187-206) as everyone sees it; the iMG comes as rook_you. */
function mpDefeatFx(engine) {
  showOverlay(engine, { ...ROOK_TEXT.defeated, color: ROOK_COLORS.teal, holdS: 4.5 });
  setHeadClip('killShot', { once: true, lockMs: 1300 });
  const r = ui?.rook;
  if (r && !r.destroyed) departing = { at: now(), ms: 2600, x: r.x, y: r.y, scale: r.scale.x };
  if (!engine.liteMemory) {
    const fu = OVERLAY_USES.rook_fly_up;
    if (fu) playWindowOverlay('rook_fly_up', { wh: fu.wh, x: fu.x, y: fu.y, durationMs: fu.durationMs, loop: false });
  }
  youDidItRainbow(engine);
  engine.playSound('RAINBOW_YOUDIDIT', { volume: 0.7 });
  for (const by of [...mp.arts.keys()]) mpDropArt(by);
  mpDropGlows();
  lastAction = 'defeated';
}

function mpReviveFx(engine, ev) {
  const entry = rookableTargets(engine).find((e) => e.key === ev.key);
  const doses = Number(ev.doses) || 0;
  lastAction = ev.done ? `revived:${ev.key}` : `revive_dose:${ev.key}:${doses}`;
  if (!entry) return;
  const pool = ev.done ? 'revived_3rd_time' : doses === 1 ? 'revived_1st_time' : 'revived_2nd_time';
  const line = rookResponse(entry.classId, pool, Math.random, ev.name || PLAYER_LABEL);
  if (line) engine.say(entry.target, line, 4000);
  if (ev.done) {
    removeRookedVisual(engine, ev.key);
    if (entry.target.sprite && !entry.target.sprite.destroyed) revivedRainbow(engine, entry.target.sprite);
    engine.playSound('RAINBOW_FULLYREVIVED', { volume: 0.5 });
  }
}

/** This player's own share of the fight (rook.go rook_you), applied to their own save. */
function mpOnYou(engine, msg) {
  if (!mp || !msg) return;
  const share = shareOf(msg, { armor: armored() });
  const why = share.why;
  if (why === 'strike') {
    // The offering leaves the pack only once the shrine took it.
    const item = String(msg.item || '');
    const n = Math.min(Math.max(1, Number(msg.count) || 1), countItem(engine.inv, item));
    if (n > 0) removeItem(engine.inv, item, n);
    engine.refreshPack();
    save.stats.strikes += 1;
  }
  if (why === 'revive' && msg.balm) {
    // G335 slice 5: the server used this pour's point through the site's ledger first: the tube holds
    // what the ledger left, and a tube it emptied leaves the pack once (ledgerReceipt holds its op).
    const ledger = msg.use && typeof msg.use === 'object' ? msg.use : null;
    // The tube this pour was asked with (its place among the tubes in the pack; k on rook_revive).
    const tube = mp.balmCopy != null && mp.balmCopy < balmCount(engine) ? mp.balmCopy : null;
    mp.balmCopy = null;
    let applied = false;
    if (balmCopies(engine)) {
      // The ledger used that tube's pour: it holds what the ledger left, then the one pour here. A spend
      // already applied once (a load) has taken that tube already.
      const already = ledger?.spent && engine.query?.('ledgerReceipt', String(ledger.op || ''), engine) === false;
      if (!already) {
        if (ledger) copyFromLedger(engine, BALM_CLASS, tube, ledger);
        pourBalm(engine, tube);
      }
      applied = true;
    } else if (ledger) {
      const left = Math.max(0, Math.floor(Number(ledger.left) || 0));
      if (ledger.spent && engine.query?.('ledgerReceipt', String(ledger.op || ''), engine) === false) {
        save.balmPoints = 0;
        applied = true;
      } else {
        save.balmPoints = ledger.spent ? 1 : Math.min(ROOK_SOURCE.balmPoints - 1, left) + 1;
      }
    }
    if (!applied) pourBalm(engine, null);
    save.stats.balms += 1;
    engine.achievement(`potions_used:${BALM_CLASS}`, 1);
    engine.refreshPack();
  }
  const xp = grant(engine, { xp: share.xp, energy: share.energy, mood: share.mood });
  if (share.favor) {
    const favor = engine.pc.giantFavor;
    if (typeof engine.pc.addGiantFavor === 'function') engine.pc.addGiantFavor('all', share.favor);
    else if (favor && typeof favor === 'object') for (const g of Object.keys(favor)) favor[g] = (favor[g] || 0) + share.favor;
  }
  const effects = { xp, energy: share.energy, mood: share.mood };
  let line = shareLine(msg, { xp, energy: share.energy, mood: share.mood });
  if (why === 'revive') {
    const label = ITEM_CATALOG[msg.class]?.label || String(msg.class || 'critter').replace(/^npc_|^trant_/, '').replace(/_/g, ' ');
    save.stats.revives += 1;
    if (msg.done) save.stats.fullRevives += 1;
    line = msg.done
      ? `You revived a ${label}! +${share.favor} favor with every Giant`
      : `You helped revive a ${label} (${msg.doses}/${ROOK_SOURCE.reviveHealers})`;
  }
  if (why === 'stun_lead') save.stats.stuns += 1;
  if (why === 'hug') line = ROOK_WAVE_TEXT.gave[msg.kind === 'kiss' ? 'kiss' : 'hug']('You', keyLabel(msg.key));
  if (why === 'defeat_help' || why === 'defeat_witness') {
    save.stats.defeats += 1;
    // inc_rook.js 193-195: Rook Ranger with Rook Armor on.
    if (armored()) engine.achievement('essence_of_rookswort:defeated_rook', 1);
  }
  if (why === 'wing_beat' && engine.player) {
    engine.floatText(engine.player.x, engine.player.y - 130, `-${-share.energy} energy${share.mood ? ` ${share.mood} mood` : ''}`, 0xff8a8a);
  }
  if (line) engine.pushActivity({ base: line, effects });
  mp.lastYou = `${why}:${xp}`;
  engine.save();
  publish(engine, true);
}

// —— Actions ——

/**
 * Ticket 19 (2026-11-01): nobody else on the street. The original's rule (only Martial Imagination
 * starts a stun, focusing_orb.js:579; only Piety primes, npc_shrine_*.js:188) is for a crowd to team
 * up in; alone online the Rook is fought as in solo (js/rook-attack.js ROOK_SOLO, the skill page's
 * "anyone may stun"): anyone starts the orb and primes, and the street joins the orb (the server's
 * rookStreetJoiners). Players the server says are away don't count (rook_away.go, 2026-12-24); an
 * older server says nothing, and everyone on the street does.
 */
function mpAlone() {
  const away = mp?.attack?.away || [];
  return (mp?.client?.players || []).every((p) => away.includes(p.id));
}

function mpStunGate(engine) {
  const a = here(engine);
  if (!a || !rookPresent(a) || !canStun(a)) return { ok: false, reason: ROOK_TEXT.stunWait };
  if (!mpAlone() && !engine.learnedSkills?.includes(MP_ROOK.stunSkill)) return { ok: false, reason: MP_ROOK_TEXT.needsMartial };
  if (orbOf(a, mpMyId())) return { ok: false, reason: 'You are already focused on an orb.' };
  if (countItem(engine.inv, ORB_CLASS) <= 0) return { ok: false, reason: 'You need a Focusing Orb to stun the Rook.' };
  const cost = costOf(ROOK_SOURCE.stunEnergy, { armor: armored() });
  if ((engine.pc.energy || 0) <= cost) return { ok: false, reason: ROOK_TEXT.stunTired };
  return { ok: true, cost };
}

function mpStartStun(engine, source = 'verb') {
  // A click on the Rook while someone else's orb is open joins it.
  const a = here(engine);
  const me = mpMyId();
  if (source === 'click' && a && !orbOf(a, me)) {
    const open = a.orbs.find((o) => o.by !== me);
    if (open && !engine.learnedSkills?.includes(MP_ROOK.stunSkill)) return mpJoinOrb(engine, open.by);
  }
  const gate = mpStunGate(engine);
  if (!gate.ok) {
    if (source !== 'auto') engine.toast(gate.reason, 2200);
    return false;
  }
  return Boolean(mp.client.send('rook_orb'));
}

function mpJoinOrb(engine, by) {
  const a = here(engine);
  const o = a?.orbs.find((x) => x.by === by);
  if (!o) {
    engine.toast('That orb has already been released.', 2000);
    return false;
  }
  if (orbOf(a, mpMyId())) {
    engine.toast('You are already focused on an orb.', 2000);
    return false;
  }
  // focusing_orb.js onOverlayClicked 1714-1717.
  if ((engine.pc.energy || 0) <= MP_ROOK.joinEnergy) {
    engine.toast(MP_ROOK_TEXT.joinTired, 2200);
    return false;
  }
  return Boolean(mp.client.send('rook_orb_join', { by }));
}

function mpOrbPackVerbs(engine) {
  const a = here(engine);
  if (!a || !rookPresent(a)) return [];
  const me = mpMyId();
  const mine = orbOf(a, me);
  if (mine) return [{ id: 'rook_focusing', label: `Focusing (${mine.joiners.length})`, enabled: false, reason: 'The orb fires on its own when its 15 seconds are up.', tooltip: '', primary: true }];
  const gate = mpStunGate(engine);
  const verbs = [{
    id: 'rook_stun',
    label: 'Stun attack',
    enabled: gate.ok,
    reason: gate.ok ? '' : gate.reason,
    // R71: a refused stun says why on the card at once, not only under the pointer.
    showReason: !gate.ok,
    tooltip: ROOK_TEXT.stunTooltip.replace('$energy_cost', String(costOf(ROOK_SOURCE.stunEnergy, { armor: armored() }))),
    primary: true,
  }];
  for (const o of a.orbs) {
    if (o.by === me) continue;
    verbs.push({ id: `rook_join:${o.by}`, label: `Focus on ${o.name || 'their'}'s orb`, enabled: (engine.pc.energy || 0) > MP_ROOK.joinEnergy, reason: MP_ROOK_TEXT.joinTired, tooltip: MP_ROOK_TEXT.orbClick });
  }
  return verbs;
}

/**
 * Every open orb over its initiator (focusing_orb_attack, orb1-4 by joiners,
 * inc_rook.js newOrbMessage 454-500), placed as in solo (ORB_ART, desk
 * ORBERA) with the joined count on it; another player's orb is clickable to
 * focus on it.
 */
function mpDrawOrbs(engine) {
  const a = here(engine);
  const orbs = a?.orbs || [];
  const me = mpMyId();
  const live = new Set(orbs.map((o) => o.by));
  for (const by of [...mp.arts.keys()]) if (!live.has(by)) mpDropArt(by);
  const t = now();
  for (const o of orbs) {
    const pos = mpPosOf(engine, o.by);
    if (!pos) continue;
    let art = mp.arts.get(o.by);
    if (!art) {
      const { PIXI } = engine;
      const root = new PIXI.Container();
      root.zIndex = 40;
      const count = orbCountText(PIXI);
      root.addChild(count);
      if (o.by !== me) {
        root.eventMode = 'static';
        root.cursor = 'pointer';
        // The orb, with its count on it.
        root.hitArea = new PIXI.Circle(0, 0, 40);
        root.on('pointertap', () => mpJoinOrb(engine, o.by));
      } else root.eventMode = 'none';
      frontLayer(engine).addChild(root);
      const fx = playArt(engine, 'focusing_orb_attack', {
        at: () => {
          const p = mpPosOf(engine, o.by) || pos;
          return { x: p.x, y: p.y + ORB_ART.dy };
        },
        durationMs: Math.max(1000, o.fireAt - t) + 1500,
        state: orbLookFor(o.joiners.length).state,
        zIndex: 39,
      });
      art = { root, count, fx };
      mp.arts.set(o.by, art);
    }
    art.fx?.setState?.(orbLookFor(o.joiners.length).state);
    art.root.x = pos.x;
    art.root.y = pos.y - ORB_ART.orbAbove;
    art.count.text = String(o.joiners.length);
  }
  mpSyncGlows(engine, orbs, t);
}

/**
 * G390: avatar_power_up at the feet of an orb's initiator and of every player
 * who joined it, for the rest of its 15 s window (inc_rook.js sendGlowMsg
 * 432-451, called on the starter at 346 and each joiner at 617). Everyone on
 * the street sees it, and a player who arrives mid-orb sees the glows already
 * lit (sendGlowMsgToNewPlayer 416-429 from onPlayerEnterRooked 643): the
 * shared attack state carries each orb's joiners, so every game draws them.
 */
export function orbGlowIds(orbs) {
  const out = new Map();
  for (const o of orbs || []) {
    for (const id of [o.by, ...(o.joiners || [])]) {
      if (id == null || out.has(id)) continue;
      out.set(id, Number(o.fireAt) || 0);
    }
  }
  return out;
}

function mpSyncGlows(engine, orbs, t) {
  if (!mp.glows) mp.glows = new Map();
  const want = orbGlowIds(orbs);
  for (const id of [...mp.glows.keys()]) if (!want.has(id)) mpDropGlow(id);
  for (const [id, fireAt] of want) {
    if (mp.glows.has(id)) continue;
    let last = mpPosOf(engine, id);
    if (!last) continue;
    const handle = playOverlay(engine.PIXI, 'avatar_power_up', {
      layer: frontLayer(engine),
      at: () => {
        const p = mpPosOf(engine, id);
        if (p) last = p;
        return { x: last.x, y: last.y };
      },
      // duration: (start_time - time() + 15) * 1000, the orb's own window left (+1 s, as the solo glow).
      durationMs: Math.max(1000, fireAt - t) + 1000,
      state: OVERLAY_USES.avatar_power_up.state,
      zIndex: 38,
    });
    mp.glows.set(id, handle);
  }
  const shown = [...mp.glows.keys()].sort((a, b) => a - b).join(',');
  if (shown !== mp.glowsShown) {
    mp.glowsShown = shown;
    engine.setData?.('rookGlows', shown);
  }
}

function mpDropGlow(id) {
  const g = mp?.glows?.get(id);
  if (!g) return;
  mp.glows.delete(id);
  g.stop?.();
}

function mpDropGlows() {
  for (const id of [...(mp?.glows?.keys() || [])]) mpDropGlow(id);
}

function mpDropArt(by) {
  const art = mp?.arts.get(by);
  if (!art) return;
  mp.arts.delete(by);
  art.fx?.stop?.();
  if (!art.root.destroyed) art.root.destroy({ children: true });
}

function mpPrime(engine, target) {
  const a = here(engine);
  if (!canStrike(a)) {
    engine.toast(ROOK_TEXT.primeNotStunned, 2400);
    return false;
  }
  if (!mpAlone() && !engine.learnedSkills?.includes(MP_ROOK.primeSkill)) {
    engine.toast(MP_ROOK_TEXT.needsPiety, 2400);
    return false;
  }
  const cost = costOf(ROOK_SOURCE.primeEnergy, { armor: armored() });
  if ((engine.pc.energy || 0) <= cost) {
    engine.toast("You don't have enough energy to do that!", 2200);
    return false;
  }
  return Boolean(mp.client.send('rook_prime', { bonus: primeBonusLevel(primeBonusFor(engine)) }));
}

function mpStrikeGate(engine, target) {
  const a = here(engine);
  if (!a || !rookPresent(a)) return { ok: false, reason: '' };
  if (!canStrike(a)) return { ok: false, reason: ROOK_TEXT.donateBlocked };
  if (!a.primed) return { ok: false, reason: ROOK_TEXT.strikeNeedsPrime };
  if (now() < (mp.strikeAt || 0)) return { ok: false, reason: 'The shrine is still recharging.' };
  return { ok: true };
}

/** The shrine's offering grid in multiplayer: what the server takes, at its own damage (no solo crowd). */
function mpOfferOptions(engine, giantId, keep = '') {
  const out = [];
  // The primer's Shrine On card is the server's to add (rook.go strikeDamage), so the grid shows the base damage.
  const bonus = 0;
  for (const [classTsid, n] of Object.entries(engine.inv)) {
    if (!(n > 0)) continue;
    // An emblem carries no catalog row until one is claimed at a shrine this session (shrines.js claimEmblem).
    const own = classTsid === `emblem_${giantId}`;
    const meta = ITEM_CATALOG[classTsid] || (own ? { label: `Emblem of ${giantDisplayName(giantId)}`, tags: ['emblem'] } : null);
    if (!offerAllowed(classTsid, meta, giantId)) continue;
    const emblem = classTsid === `emblem_${giantId}`;
    const base = donationValueFor(classTsid);
    const damageFor = (k) => mpStrikeDamage({ baseCost: base, count: k, emblem, primeBonus: bonus });
    const one = damageFor(1);
    // rook.go rookMaxCount: the server takes at most 999 of a stack in one offering.
    const count = Math.min(n, MP_OFFER_MAX);
    const all = damageFor(count);
    if (all <= 0) continue;
    let minCount = emblem ? 1 : Math.min(count, Math.max(1, Math.ceil(10 / Math.max(1, base))));
    while (minCount < count && damageFor(minCount) <= 0) minCount += 1;
    out.push({ classTsid, label: meta.label || classTsid, icon: meta.icon, count, minCount, emblem, one, all, damageFor });
  }
  return topOfferings(out.sort((x, y) => y.all - x.all), keep);
}

function mpStrike(engine, target, classTsid, count) {
  const gate = mpStrikeGate(engine, target);
  if (!gate.ok) {
    engine.toast(gate.reason || ROOK_TEXT.strikeNeedsPrime, 2000);
    return false;
  }
  const n = Math.max(1, Math.min(count, countItem(engine.inv, classTsid), MP_OFFER_MAX));
  if (countItem(engine.inv, classTsid) <= 0) return false;
  // shrineAttack 967: the donate overlay comes back after 3 s.
  mp.strikeAt = now() + ROOK_SOURCE.strikeCooldownMs;
  return Boolean(mp.client.send('rook_strike', { item: classTsid, count: n }));
}

function mpRevive(engine, target, { balm = false, copy = null } = {}) {
  const key = keyOf.get(target);
  const row = key ? mp.slot.rooked[key] : null;
  if (!row) return false;
  if (balm && balmLeft(engine) <= 0) {
    engine.toast(ROOK_TEXT.balmNothing, 2000);
    return false;
  }
  if (!balm && row.by?.includes(mpMyId())) {
    engine.toast(ROOK_TEXT.reviveDone(rookSingle(target)), 2000);
    return false;
  }
  // The tube picked goes with the ask (k, its place among the tubes in the pack): the ledger uses that one's pour.
  const k = balm && balmCopies(engine) ? verbCopy(engine, BALM_CLASS, copy) : -1;
  if (balm) mp.balmCopy = k >= 0 ? k : null;
  return Boolean(mp.client.send('rook_revive', { key, balm, ...(k >= 0 ? { k } : {}) }));
}

// ---------------------------------------------------------------------------
// QA routes
// ---------------------------------------------------------------------------

function seedDemoKit(engine) {
  ensureItem(ORB_CLASS);
  if (countItem(engine.inv, ORB_CLASS) <= 0) addItem(engine.inv, ORB_CLASS, 1);
  if (autoplay === 'love' && countItem(engine.inv, EMOTIONAL_BEAR_ITEM_ID) <= 0) {
    ensureItem(EMOTIONAL_BEAR_ITEM_ID);
    addItem(engine.inv, EMOTIONAL_BEAR_ITEM_ID, 1);
  }
  forceMetabolic(engine.pc, 'energy', 100);
  topUpMetabolic(engine.pc, 'mood', 80);
  engine.refreshPack();
}

function setupDemo(engine) {
  if (demoDone || engine.mode === 'multiplayer') return;
  const mode = String(engine.param('rookdemo') || '');
  if (!mode) return;
  demoDone = true;
  demoMode = mode;
  autoplay = String(engine.param('rookautoplay') || '');
  holdFx = engine.param('rookfx') === 'hold';
  holdSwoop = engine.param('rookfx') === 'swoop';
  if (autoplay) timeScale = 4;
  save.active = null;
  stopMusic();
  seedDemoKit(engine);
  if (mode === 'herald') {
    beginAttack(engine, { heraldMs: ROOK_SOLO.heraldMs / (autoplay ? 3 : 1) });
  } else if (mode === 'attack') {
    beginAttack(engine, { heraldMs: 0 });
  } else if (mode === 'aftermath') {
    const s = slot(engine);
    s.rooked = {};
    rookStreet(engine, Math.random, true);
    ensureItem(BALM_CLASS);
    if (balmCount(engine) <= 0) addItem(engine.inv, BALM_CLASS, 1);
    engine.refreshPack();
    setFeed('');
  }
  autoNextAt = now() + 2500;
  publish(engine, true);
}

function nearestEntry(engine, pred) {
  const p = engine.player;
  return rookableTargets(engine)
    .filter(pred)
    .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0] || null;
}

function stepAutoplay(engine) {
  if (!autoplay || now() < autoNextAt) return;
  const a = here(engine);
  autoNextAt = now() + 900;
  if (demoMode === 'aftermath') {
    const s = slot(engine);
    if (autoStep < 3) {
      const e = nearestEntry(engine, (x) => s.rooked[x.key]);
      if (e) revive(engine, e.target);
      autoStep += 1;
    } else if (autoStep === 3) {
      const e = nearestEntry(engine, (x) => s.rooked[x.key]);
      if (e) revive(engine, e.target, { balm: true });
      autoStep += 1;
      autoplay = '';
    }
    return;
  }
  if (!a) return;
  if (autoplay === 'wingbeat') {
    if (a.phase === 'build_up' && !autoStep) {
      a.wingBeatAt = now();
      autoStep = 1;
    }
    return;
  }
  if (canStun(a) && !orb) {
    if (autoplay === 'stun' && autoStep >= 1) return;
    topUpMetabolic(engine.pc, 'energy', 60);
    if (startStun(engine, 'auto')) autoStep += 1;
    return;
  }
  if (orb) return;
  if (a.phase === 'stunned') {
    if (autoplay === 'stunned') return;
    if (autoplay === 'love') {
      if (a.loveAt != null) a.loveAt = now();
      return;
    }
    const shrine = shrineTarget(engine);
    if (!shrine) return;
    if (!primed) {
      topUpMetabolic(engine.pc, 'energy', 60);
      prime(engine, shrine);
      return;
    }
    if (strikeGate(engine, shrine).ok) {
      ensureItem('plank');
      if (countItem(engine.inv, 'plank') < 40) addItem(engine.inv, 'plank', 40);
      strike(engine, shrine, 'plank', 40);
    }
  }
}

// ---------------------------------------------------------------------------
// Publishing QA data
// ---------------------------------------------------------------------------

function publish(engine, force = false) {
  const t = now();
  if (!force && t < publishAt) return;
  publishAt = t + 250;
  const a = active();
  const mine = here(engine);
  let rookedKeys = [];
  try {
    rookedKeys = Object.keys(slot(engine).rooked);
  } catch {
    rookedKeys = [];
  }
  engine.setData('rookPhase', a ? (mine ? a.phase : `away:${a.phase}`) : 'none');
  engine.setData('rookHealth', a ? `${a.health}/${a.maxHealth}` : '');
  engine.setData('rookStun', a ? `${Math.min(a.stun, a.maxStun)}/${a.maxStun}` : '');
  engine.setData('rookClock', a ? String(rookClockS(a, t)) : '');
  engine.setData('rookAngry', a?.angryState || '');
  engine.setData('rookWingBeats', a ? String(a.wingBeats) : '0');
  engine.setData('rookRooked', String(rookedKeys.length));
  engine.setData('rookRookedKeys', rookedKeys.slice(0, 16).join(','));
  engine.setData('rookOrb', orb ? `${orb.joiners}/${orb.order.length}:${orbLookFor(orb.joiners).state}` : '');
  engine.setData('rookLast', lastAction);
  engine.setData('rookWave', waves.shown.wave);
  engine.setData('rookCard', waves.shown.card);
  engine.setData('rookDown', waves.down.map((d) => `${d.id}:${d.by}`).join(','));
  engine.setData('rookHeld', String(mine ? (mine.heldMs ?? mine.loveHeldMs ?? 0) : 0));
  engine.setData('rookFeed', feedText);
  engine.setData('rookNextAttack', save.nextAttackAt ? String(Math.max(0, Math.round((save.nextAttackAt - t) / 1000))) : '');
  engine.setData('rookArm', armState === 'dwell' ? `dwell:${Math.max(0, Math.ceil((arm.since + armDwellMs(engine) - t) / 1000))}`
    : armState === 'armed' ? `armed:${Math.max(0, Math.ceil((arm.startAt - t) / 1000))}` : armState);
  engine.setData('rookArmor', armored() ? String(Math.round((save.armorUntil - t) / 1000)) : '0');
  engine.setData('rookBalmPoints', String(balmCopies(engine) ? (balmCount(engine) > 0 ? balmLeft(engine) : 0) : save.balmPoints));
  engine.setData('rookDemo', demoMode);
  engine.setData('rookArt', `rook=${ui?.rook && !ui.rook.destroyed ? 'glitch-overlays-rook_fly_forward' : 'none'},head=${ui?.headClip || ''},halo=${tracked.size}`);
  engine.setData('rookStats', Object.entries(save.stats).map(([k, v]) => `${k}=${v}`).join(','));
  if (mp) {
    engine.setData('rookMp', mp.synced ? `synced:${mp.synced}${mp.snapped === mp.synced ? '' : ':waiting'}` : 'waiting');
    engine.setData('rookCrowd', a ? String(a.crowd || '') : '');
    engine.setData('rookOrbs', (a?.orbs || []).map((o) => `${o.by}:${o.joiners.length}`).join(','));
    engine.setData('rookPrimed', a?.primed ? String(a.primed.by) : '');
    engine.setData('rookYou', mp.lastYou);
    // Live-check aids: where to click on the canvas (stage px) for the shrine, each orb and the nearest rooked thing.
    const at = (o, dy = 0) => {
      try {
        const g = o?.getGlobalPosition?.();
        return g ? `${Math.round(g.x)},${Math.round(g.y + dy)}` : '';
      } catch {
        return '';
      }
    };
    engine.setData('rookShrineAt', at(shrineTarget(engine)?.sprite, -60));
    engine.setData('rookOrbsAt', [...mp.arts].map(([by, art]) => `${by}@${at(art.root)}`).join(' '));
    const near = nearestRooked(engine, 4000);
    engine.setData('rookRookedAt', near ? `${near.key}@${at(near.row.target.sprite, -20)}` : '');
    // Nearest first, so the ones on screen are always listed (a street can have more than 16 rooked).
    const px = engine.player?.x ?? 0;
    const byDistance = [...tracked].filter(([, row]) => row.target.sprite && !row.target.sprite.destroyed)
      .sort((a, b) => Math.abs(a[1].target.sprite.x - px) - Math.abs(b[1].target.sprite.x - px));
    engine.setData('rookRookedSpots', byDistance.slice(0, 16).map(([key, row]) => `${key}@${at(row.target.sprite, -20)}`).join(' '));
  }
}

/** &rookwait=<s> (QA): no dwell, and the Rook comes <s> s once the day is up. Null without it. */
function rookWaitMs(engine) {
  const raw = engine.param?.('rookwait');
  const s = raw == null || raw === '' ? NaN : Number(raw);
  return Number.isFinite(s) && s >= 0 ? s * 1000 : null;
}

function armDwellMs(engine) {
  return rookWaitMs(engine) == null ? ROOK_SOLO.dwellMs : 0;
}

/** Other lanes' QA routes (any *demo / *autoplay param) never get a surprise Rook. */
let qaRouteCache = null;
function qaRoute(engine) {
  if (qaRouteCache == null) {
    const keys = typeof location === 'undefined' ? [] : [...new URLSearchParams(location.search).keys()];
    qaRouteCache = keys.some((key) => /demo$|autoplay$/.test(key));
  }
  return qaRouteCache;
}

// ---------------------------------------------------------------------------
// Feature
// ---------------------------------------------------------------------------

export const rookAttackFeature = {
  id: ROOK_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    loader = createSheetLoader(engine.PIXI);
    loader.loadAll(Object.values(ROOK_SHEETS));
    // The badge re-measures on a resize, a zoom (world-zoom.js ZOOM_EVENT) and a skin switch (ui-mode.js UI_MODE_EVENT).
    const dirty = () => { badgeDirty = true; };
    for (const ev of ['resize', 'groddle:zoom', 'groddle:ui-mode']) globalThis.addEventListener?.(ev, dirty);
  },

  onStreetEnter(street, engine) {
    generation += 1;
    enteredAt = now();
    pendingApplied = false;
    lastScan = 0;
    const mine = generation;
    loader.loadAll(Object.values(ROOK_SHEETS)).then(() => {
      if (mine !== generation) return;
      setupDemo(engine);
      const a = here(engine);
      if (a && rookPresent(a)) {
        ensureUi(engine);
        showOverlay(engine, ROOK_TEXT.attack);
        startMusic(engine);
      }
      publish(engine, true);
    });
  },

  onStreetClear(engine) {
    generation += 1;
    endRookPreload();
    cancelOrb(engine);
    if (mp) mpLeaveStreet(engine);
    endPrime(engine, false);
    hidePrimePrompt();
    hideDonatePrompt();
    closeOfferPanel();
    for (const row of tracked.values()) if (row.halo && !row.halo.destroyed) row.halo.destroy();
    tracked = new Map();
    keyOf = new WeakMap();
    classCounters = {};
    lastTalk = new Map();
    if (fore) {
      fore.target = null;
      fore = null;
    }
    for (const h of artOverlays) h.stop();
    artOverlays = [];
    overlays = [];
    swoop = null;
    departing = null;
    removeRook();
    stopMusic();
    releaseBadgeZone(engine);
    badgeDirty = true;
    dropWaves(engine);
    if (ui) {
      ui.textLayer.removeChildren();
      ui.tint.clear();
      ui.sky.alpha = 0;
    }
  },

  onTick(dtMs, t, engine) {
    if (!engine.started || !engine.player) return;
    if (engine.mode === 'multiplayer') {
      // The realtime server owns every attack (groddle-afternoon-server/rook.go): no local schedule or timers.
      mpTick(engine, t);
    } else {
      // Schedule: once a day, on rookable streets only (js/rook-attack.js ROOK_SOLO, stepRookArm).
      if (!save.nextAttackAt || save.rule !== ROOK_SCHEDULE_RULE) applyDailyRule(save, t);
      // A player's map (community-map-feature) holds the Rook; so may any feature that answers rookHold.
      if (!active() && !demoMode && !qaRoute(engine) && engine.query?.('rookHold', engine) !== true) {
        const due = t >= save.nextAttackAt;
        const tsid = engine.streetTsid || engine.street?.tsid || '';
        const inGroupHall = Boolean(hallStreetJob(tsid) || machineRoomJob(tsid) || hallClubJob(tsid) || libraryJob(tsid));
        const rookable = due && streetIsRookable({ hasShrine: hasShrine(engine), instance: engine.transientInstance(), home: engine.homeContext().inHome || inGroupHall, hubId: engine.street?.hubId });
        const waitMs = rookWaitMs(engine);
        armState = stepRookArm(arm, {
          now: t, nextAttackAt: save.nextAttackAt, rookable, enteredAt, busy: due && engine.busy(),
          dwellMs: armDwellMs(engine), delayMs: waitMs,
        });
        if (armState === 'start') {
          arm = createRookArm();
          beginAttack(engine, { scheduled: true });
        }
      } else {
        armState = active() ? 'active' : 'qa';
      }
      const a = active();
      if (a) {
        const events = stepRookAttack(a, t);
        if (a.tsid === engine.streetTsid) handleEvents(engine, a, events);
        else handleRemoteEvents(engine, a, events);
      }
    }
    const mine = here(engine);
    stepRookPreload(engine, mine, t);
    // Scan the street for rookable targets and keep their visuals in step.
    if (t - lastScan > 400) {
      lastScan = t;
      const entries = rookableTargets(engine);
      if (!pendingApplied && t - enteredAt > 1800) {
        pendingApplied = true;
        const s = slot(engine);
        const beats = s.pendingBeats;
        s.pendingBeats = 0;
        // Away for them: the last waves of the fight so far, or of one already over.
        const last = here(engine)?.wingBeats || ROOK_SOLO.maxWingBeats;
        for (let i = beats - 1; i >= 0; i -= 1) rookStreet(engine, Math.random, false, waveChance(last - i));
      }
      syncRookedVisuals(engine, entries);
    }
    updateRookedVisuals(engine);
    // Herald pieces.
    if (mine?.phase === 'herald') spawnForehorseman(engine);
    updateForehorseman(engine, dtMs);
    // Screen layer.
    if (ui || mine || overlays.length) {
      ensureUi(engine);
      const target = mine && mine.phase !== 'dead' && mine.phase !== 'departed' ? (mine.phase === 'herald' ? 0.12 + 0.1 * Math.min(1, (t - mine.startedAt) / ROOK_SOLO.heraldMs) : 0.24) : 0;
      ui.sky.alpha += (target - ui.sky.alpha) * Math.min(1, dtMs / 900);
      updateRook(engine, mine, dtMs);
      updateSilhouettes(dtMs);
      updateOverlays(engine);
      drawHud(engine, mine);
      if (mine && rookPresent(mine) && mine.phase !== 'dead' && Math.random() < dtMs / 9000) spawnSilhouettes(engine, 1);
    }
    updateOrb(engine, dtMs);
    if (mp) mpDrawOrbs(engine);
    updatePrimeFx(engine);
    updatePrimePrompt(engine);
    updateDonatePrompt(engine);
    updateOfferPanel(engine);
    updateWaves(engine, mine);
    if (t < shakeUntil) {
      const k = (shakeUntil - t) / 1100;
      engine.nudgeCamera?.((Math.random() - 0.5) * 14 * k, (Math.random() - 0.5) * 10 * k);
    }
    syncFront(engine);
    stepAutoplay(engine);
    publish(engine);
  },

  /** Rooked targets and shrines under attack offer only the rook verbs. */
  /** No Magic Rock offers over a Rook attack on this street. */
  holdQuestOffers(engine) {
    return here(engine) ? true : null;
  },

  /**
   * G799: the attacks under way for the Butler's alert (js/butler.js rookAlert), [{ street, since }]:
   * online the realtime server's list (every street), solo your own attack once the Rook is over
   * its street (startAttack's running: not the herald, not once it is beaten or gone).
   */
  rookAttacksUnderWay(engine) {
    if (engine?.mode === 'multiplayer') return mp ? mp.world.map((a) => ({ street: a.street, since: a.since })) : [];
    const a = active();
    if (!a || !['build_up', 'angry', 'stunned'].includes(a.phase)) return [];
    return [{ street: a.tsid, since: a.startedAt || 0 }];
  },

  /**
   * The screen rooks (features/rook-scratch-feature.js): this street's attack, solo or online, as
   * { phase, wingBeats, swooping }, or null when the Rook is not here.
   */
  rookScreenState(engine) {
    const a = here(engine);
    return a ? { phase: a.phase, wingBeats: Math.max(0, Math.floor(a.wingBeats || 0)), swooping: Boolean(swoop) } : null;
  },

  /** game.js beginVerbAction: a revive dose's 10 s began (include/rook.js startRevive): the street counts it (G605). */
  verbStarted(target, verb, engine) {
    // Apply Balm: the tube's own pouring animation on the rooked thing for the pour's 2.5 s
    // (potion_rook_balm.js, the potions' itemstack_overlay; js/potion-bottles.js).
    if (verb?.id === 'rook_apply_balm') {
      balmPour?.stop();
      balmPour = playPotionBottle(engine, BALM_CLASS, target, { durationMs: ROOK_SOURCE.balmPourMs });
      return undefined;
    }
    if (!mp || verb?.id !== 'rook_revive') return undefined;
    const key = keyOf.get(target);
    if (key && mp.slot.rooked[key]) mp.client.send('rook_revive_start', { key });
    return undefined;
  },

  /** game.js cancelCurrentAction: a dose stopped before it landed (doReviveCancel). */
  verbCancelled(target, verbId, engine) {
    if (verbId === 'rook_apply_balm') {
      balmPour?.stop();
      balmPour = null;
      return undefined;
    }
    if (!mp || verbId !== 'rook_revive') return undefined;
    const key = keyOf.get(target);
    if (key) mp.client.send('rook_revive_stop', { key });
    return undefined;
  },

  /** Rook Recovery's walk and jump (js/rook-waves.js), after a wave. */
  physics() {
    return waves.dizzyUntil > now() ? { speed: ROOK_WAVES.dizzySpeed, jump: ROOK_WAVES.dizzyJump } : null;
  },

  /** game.js handleInput: knocked down, the keys and the stick do not get you up. */
  avatarHeld(engine) {
    return waves.felled && iAmDown() && engine.playerSeat?.()?.id === DOWN_SEAT ? true : null;
  },

  /** I317: while the window is open, the bear's Hug or Kiss first on the animals and plants (trants.js 1001-1015). */
  decorateVerbs(target, verbs, engine) {
    if (!target || !isRookableClass(target.classId)) return null;
    const open = loveWindow(here(engine), now());
    if (!open || !loveKit(engine, open.kind).can || !loveKey(engine, target)) return null;
    const why = loveRefusal(engine, open.kind, target);
    const cost = costOf(ROOK_WAVES.loveEnergy[open.kind]);
    return [{ id: 'rook_love', label: ROOK_WAVE_TEXT.verb[open.kind], enabled: !why, reason: why, tooltip: ROOK_WAVE_TEXT.verbTip[open.kind](cost), energy: cost, durationMs: 0 }, ...verbs];
  },

  verbOverride(target, engine) {
    if (!target || target.featureId === ROOK_FEATURE_ID) return null;
    if (isRookableClass(target.classId)) {
      const key = keyOf.get(target);
      if (key && slot(engine).rooked[key]) return rookedVerbs(engine, target);
      return null;
    }
    if (String(target.classId || '').startsWith('npc_shrine_')) {
      const a = here(engine);
      if (a && rookPresent(a) && a.phase !== 'dead') return shrineVerbs(engine, target, a);
    }
    return null;
  },

  /**
   * #926 world-drop.js donate rule: during an attack, whether a stack dragged onto this shrine is an offering it
   * takes (npc_shrine_*.js donate_to drop_ok_code: a primed shrine also takes its own Giant's emblem), else null
   * when no attack is over the shrine (its ordinary donate rule applies).
   */
  rookOfferTakes(target, classTsid, engine) {
    if (!String(target?.classId || '').startsWith('npc_shrine_')) return null;
    const a = here(engine);
    if (!a || !rookPresent(a) || a.phase === 'dead') return null;
    return offerOptions(engine, target.state?.giantId || '', classTsid).some((o) => o.classTsid === classTsid);
  },

  /** #926: a stack dropped on the shrine during an attack ("Or, drag item to shrine"): the chooser on that stack. */
  rookStrikeWith(target, classTsid, engine) {
    openOfferPanel(engine, target, { item: classTsid });
    return true;
  },

  /** Whether the Rook has this street thing rooked now (true, else null): a rooked Heli Kitty is not startled (npc_kitty_chicken.js onPlayerCollision 1207-1210). */
  targetRooked(target, engine) {
    if (!target || !isRookableClass(target.classId)) return null;
    const key = keyOf.get(target);
    return key && slot(engine).rooked[key] ? true : null;
  },

  /**
   * game.js beginVerbAction, and the verb menu while the window waits on Play here (#733 follow-up):
   * online, Revive, Apply Balm, Prime and Strike ask the street's Rook (rook_revive, rook_prime,
   * rook_strike), so they are refused while this page is not online, as the other shared verbs are.
   */
  verbRefusedNow(target, verbId, engine) {
    if (!mp || engine?.mode !== 'multiplayer' || !String(verbId || '').startsWith('rook_')) return null;
    return sharedOffline(mp.client) ? offlineLine(mp.client) : null;
  },

  runVerbOverride(target, verbId, engine) {
    if (!String(verbId || '').startsWith('rook_')) return null;
    if (verbId === 'rook_love') giveLoveTo(engine, target);
    else if (verbId === 'rook_revive') revive(engine, target);
    else if (verbId === 'rook_apply_balm') revive(engine, target, { balm: true });
    else if (verbId === 'rook_prime') prime(engine, target);
    else if (verbId === 'rook_strike') openOfferPanel(engine, target);
    return true;
  },

  verbsFor(target, engine) {
    if (target?.classId !== 'npc_forehorseman') return [];
    return [{ id: 'talk_to', label: 'Talk to', enabled: true, tooltip: 'THE END IS NEIGH', durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId === 'npc_forehorseman') {
      const line = FOREHORSEMAN_LINES[Math.floor(Math.random() * FOREHORSEMAN_LINES.length)];
      engine.say(target, line, ROOK_SOURCE.forehorsemanBubbleMs, { exact: true });
    }
    return true;
  },

  packVerbs(classTsid, engine, opts = {}) {
    const a = here(engine);
    if (classTsid === ORB_CLASS) {
      if (mp) return mpOrbPackVerbs(engine);
      if (orb) return [{ id: 'rook_unleash', label: `Unleash (${orb.joiners})`, enabled: true, tooltip: 'Release the gathered imagination at the Rook', primary: true }];
      if (!a || !rookPresent(a)) return [];
      const gate = stunGate(engine);
      return [{
        id: 'rook_stun',
        label: 'Stun attack',
        enabled: gate.ok,
        reason: gate.ok ? '' : gate.reason,
        tooltip: ROOK_TEXT.stunTooltip.replace('$energy_cost', String(costOf(ROOK_SOURCE.stunEnergy, { armor: armored() }))),
        primary: true,
      }];
    }
    if (classTsid === BALM_CLASS) {
      const near = nearestRooked(engine);
      return [{
        id: 'rook_pour',
        label: 'Pour',
        enabled: Boolean(near),
        reason: near ? '' : ROOK_TEXT.balmNothing,
        tooltip: `${ROOK_TEXT.balmTooltip} · ${balmLeft(engine, opts?.copy ?? null) || ROOK_SOURCE.balmPoints}/${ROOK_SOURCE.balmPoints} pours in this tube`,
        primary: true,
      }];
    }
    if (classTsid === ARMOR_CLASS) {
      const ok = Boolean(a && rookPresent(a) && a.phase !== 'dead');
      return [{
        id: 'rook_imbibe',
        label: 'Imbibe',
        enabled: ok && !armored(),
        reason: armored() ? ROOK_TEXT.armorActive : ok ? '' : ROOK_TEXT.armorWait,
        tooltip: 'Drink to gird your loins (and other bits) for battle with the Rook',
      }];
    }
    return [];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (verbId === 'rook_stun') return startStun(engine) || true;
    if (String(verbId).startsWith('rook_join:')) {
      mpJoinOrb(engine, Number(String(verbId).slice('rook_join:'.length)));
      return true;
    }
    if (verbId === 'rook_unleash') {
      releaseOrb(engine);
      return true;
    }
    if (verbId === 'rook_pour') {
      const near = nearestRooked(engine);
      // From the pack the Balm works at once here; the tube still pours over what it revives.
      if (near) playPotionBottle(engine, BALM_CLASS, near.row.target, { durationMs: ROOK_SOURCE.balmPourMs });
      if (near) revive(engine, near.row.target, { balm: true, copy: opts?.copy ?? null });
      else engine.toast(ROOK_TEXT.balmNothing, 2000);
      return true;
    }
    if (verbId === 'rook_imbibe') {
      if (!removeItem(engine.inv, ARMOR_CLASS, 1)) return true;
      save.armorUntil = now() + ROOK_SOURCE.armorS * 1000;
      engine.pushActivity(ROOK_TEXT.armorOn);
      engine.refreshPack();
      engine.save();
      return true;
    }
    return false;
  },

  save() {
    return save;
  },

  restore(slice, engine) {
    save = normalizeRookSave(slice || {});
    // An older save's one balmPoints is the first tube's (the open one); every other tube is full.
    if (save.balmPoints > 0 && keepsCopies(engine, BALM_CLASS) && countItem(engine.inv, BALM_CLASS) > 0) {
      migrateClassValue(engine.toolState, BALM_CLASS, save.balmPoints);
      save.balmPoints = 0;
    }
    applyDailyRule(save, now());
    arm = createRookArm();
  },

  /**
   * Tend bubbles (features/tend-bubbles-feature.js): none while this street is rooked, from the
   * attack's start until the Rook has gone (AIVManager.as 236 rooked_status.rooked; the herald's
   * warning is not yet an attack).
   */
  tendBubblesHidden(engine) {
    const a = here(engine);
    return a && a.phase !== 'herald' && a.phase !== 'departed' ? true : null;
  },

  /** QA / tests. */
  _state() {
    return { save, tracked: tracked.size, orb: Boolean(orb), lastAction, arm: { ...arm }, armState };
  },
};
