/**
 * Hi signs with your Butler (rules and copy in js/hi-signs.js; the Butler's
 * half of the state is saved with it in js/features/butler-feature.js).
 *
 * What it does, the source way:
 *  - "5" (top row or keypad) or typing "hi" in local chat says hi, at most
 *    once every two seconds (LocationInputHandler.as, Emotes.as,
 *    TSFrontController.doEmote). "H" stays the remake's Feat key.
 *  - Your first hi of a game day rolls your daily sign from the eleven
 *    variants ("You got the daily hi sign ..."); it shows over your head
 *    for two seconds.
 *  - Your Butler within 400 px is the target, once per sign: 0.9 s later the
 *    sign's icon flies to it as a homing missile. A Butler with no sign
 *    catches yours. If it already said hi to you with the same sign, two
 *    seconds later: the 2x sign, two lightning bolts in the sign's colour
 *    and +10 mood (doHiEmoteBonusWithButler).
 *  - The Butler hears every hi: 1.5 s later it answers once per game day
 *    (says hi back 0.75 s on, then "Neato, we match today!" or one of six
 *    lines).
 *  - Walk into the Butler's far hit box (550 px) after 10 s on your home
 *    street and it says hi first, once per game day: a new sign for it on a
 *    new day, its sign passes to you if you have none, its missile chases
 *    you and +5 mood (or, when you had already said hi with the same sign,
 *    +15 mood two seconds later with the bonus). Five seconds later, if you
 *    have never said hi, it explains the 5 key.
 *  - The missile speeds up the longer it chases (Missile.as). Outrun it and
 *    the seconds count: Hi Flyer (11 s), Hi Speed Chase (61), Hi Velocity
 *    (151), The Motorboat (311); from 10 s it sets the home street's daily
 *    (and all-time) evasion record, and each daily record you hold counts
 *    toward The Daily Hi-Skipper, Social Antisocialist, Marathon Maverick,
 *    Long-Distance Lone Wolf and Endurance Misanthrope at your next new day.
 *  - Signs end at the game-day boundary (doNewDay).
 *
 * QA (with /play/?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=home&homex=150&butlerdemo=1):
 *   &hidemo=1                     seed the hi state from params:
 *     &hivariant=<variant>        your sign today
 *     &hibutlervariant=<v>|none   the Butler's sign (none: it catches yours)
 *     &hibutlerhied=1             the Butler already said hi to you today
 *     &hiyesterday=1              yesterday's signs and targets (rotation)
 *     &hiroll=<0..1>              fixed roll for random signs / lines
 *   &hiautoplay=butler            say hi to the Butler; it answers and says hi back
 *               again             say hi twice (the second has no target)
 *               infect            (with hibutlervariant=none) your sign passes to it
 *               first             leave its far box, wait 10 s, walk back: it says hi first
 *               bonus             first, then hi back with the same sign: the bonus
 *               evade             first, then outrun the missile (&hievadesecs=12)
 *               anywhere          say hi away from the Butler (sign only)
 * Canvas data: hiVariant, hiButlerVariant, hiCount, hiLast, hiMissiles,
 *   hiMissileSecs, hiBonus, hiMood, hiResponse, hiOverlay, hiRecord,
 *   hiRecordsHeld, hiBest, hiAutoplay.
 *
 * Multiplayer (G327; engine.mode 'multiplayer' with the realtime client,
 * groddle-afternoon-server hi.go; pure helpers js/hi-signs-mp.js): the
 * server rolls your daily sign (and your Butler's), picks whom a hi flies
 * at (the nearest player within 400 px you have not said hi to since your
 * sign was set, in front of you first), passes your sign to a player with
 * none, decides the bonus and keeps the day's tally and each street's
 * evasion records. "5" sends hi_say and draws what hi_said answers; every
 * hi on the street is drawn from hi_emoted (the sign over that player and
 * its missile to the one it flies at); a missile chasing you reports its
 * seconds when it lands (hi_hit) and hi_evaded grants the badges (The
 * Speedhermit too, for beating someone else's all-time record, I316); the
 * bonus (hi_bonus) draws the 2x sign and bolts between you and them. Your
 * Butler at home works as in solo, with the server's signs. Click the clock
 * for the Hi sign leaderboard (HiLeaderboard.as in the clock's dialog).
 * Canvas data: hiMpLast, hiBoard (sign:count,...), hiBoardOpen, hiYesterday.
 */

import { isPhoneDevice, isTabletDevice } from '../touch-controls.js?v=c7f6f301';
import { butlerApi } from './butler-feature.js?v=370d7d82';
import { gainMetabolic, metabolicGain, moodMax } from '../metabolics.js?v=48f784bf';
import { frameTexture, sourceFromUrl } from '../textures.js?v=fd83a729';
import { offlineLine } from '../online-request.js?v=5fa7a635';
import {
  HI,
  HI_BUTLER_ID,
  HI_TEXT,
  hiHintText,
  hiWay,
  HI_ART,
  butlerHiResponse,
  butlerHiResponseDue,
  butlerSaysHi,
  countHeldDailyRecords,
  createMissile,
  evasionActivity,
  evasionBadges,
  expirePlayerHi,
  hiArtSheet,
  hiColor,
  hiDay,
  hiHintDue,
  isHiVariant,
  maybeSetEvasionRecord,
  missileBob,
  missileSeconds,
  MISSILE,
  normalizeEvasionRecords,
  normalizePlayerHi,
  playerButlerBonusCounters,
  playerHiActivity,
  playerHiVariant,
  playerSaysHi,
  rememberDailyRecord,
  setButlerHiVariant,
  setPlayerHiVariant,
  stepMissile,
} from '../hi-signs.js?v=ee358131';
import {
  BOARD_POLL_MS,
  BOARD_TEXT,
  BUTLER_INFECT,
  BUTLER_TARGET,
  boardRows,
  counterRows,
  grantIds,
  normalizeBoard,
  normalizeHiState,
  normalizeWinner,
  recordLine,
  yesterdayLine,
  yourSignLine,
} from '../hi-signs-mp.js?v=43e87f21';
// The Butler's "Oh, thank you <label>." (butler_emotes.js respondToHi pc.getLabel()): your name online.
import { pcLabel } from '../pc-label.js?v=d54da634';
import { dailyLimitRowsFor, mountDailyLimits } from '../daily-limits.js?v=257665b5';
import { clockDayLinesFor, mountClockDay } from '../clock-day-lines.js?v=8be0f79e';
import { gameNow } from '../game-day.js?v=fbd5cf0d';
import { UR_CALENDAR_TEXT, urDateLine } from '../ur-calendar.js?v=8371e319';

/** An art URL with its content key (js/data-urls.js groddleDataUrl); as it is in Node and on a page without the map. */
const keyedArt = (url) => (typeof globalThis.groddleDataUrl === 'function' ? globalThis.groddleDataUrl(url) : url);

export const HI_FEATURE_ID = 'hi-signs';

let p = normalizePlayerHi({});
let eng = null;
let layer = null;
let effects = [];
let timers = [];
let lastHiAt = -Infinity;
/** The Butler's hi_target: set by its hi, cleared by sayHiHint or when you leave. */
let butlerWaiting = false;
let lastMsg = '';
let lastResponse = '';
let lastEvasion = '';
let lastRecord = '';
let bonusCount = 0;
let publishAt = 0;
let demoDone = false;
let autoplay = null;
let rng = Math.random;
const frameCache = new Map();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function nowMs() {
  return Date.now();
}

function later(ms, fn, tag = 'pc') {
  timers.push({ at: performance.now() + ms, fn, tag });
}

function cancel(tag) {
  timers = timers.filter((t) => t.tag !== tag);
}

function runTimers() {
  const t = performance.now();
  const due = timers.filter((x) => x.at <= t);
  if (!due.length) return;
  timers = timers.filter((x) => x.at > t);
  for (const x of due) x.fn();
}

function save(engine) {
  engine?.save?.();
}

function addMood(engine, n) {
  const pc = engine?.pc;
  if (!pc || !(n > 0)) return 0;
  // inc_emotes.js 218, 319, 337: metabolics_add_mood, not quiet, so the dead
  // hear "You would have gained some mood, but you're dead!" (inc_metabolics.js 79-86).
  if (!metabolicGain('mood').ok) return 0;
  const landed = gainMetabolic(pc, 'mood', n);
  engine.updateHud?.();
  // metabolics_add_mood returns what was granted.
  return Math.round(landed);
}

function counters(engine, rows) {
  for (const [counter, amount] of rows || []) engine.achievement?.(counter, amount);
}

function avatarTop(engine) {
  const pl = engine.player;
  const h = Number(pl?.height);
  return (pl?.y || 0) - (Number.isFinite(h) && h > 40 ? Math.min(150, h) : 110);
}

function ensureLayer(engine) {
  const host = engine.fxLayer;
  if (!host) return null;
  if (!layer || layer.destroyed) {
    layer = new engine.PIXI.Container();
    layer._hiSignsFx = true;
  }
  if (layer.parent !== host) host.addChild(layer);
  return layer;
}

function frames(engine, variant, kind) {
  const key = `${variant}:${kind}`;
  if (frameCache.has(key)) return frameCache.get(key);
  const sheet = hiArtSheet(variant, kind);
  const base = sourceFromUrl(sheet.url);
  const list = [];
  for (let i = 0; i < sheet.frames; i += 1) {
    list.push(frameTexture(base, new engine.PIXI.Rectangle((i % sheet.cols) * sheet.w, Math.floor(i / sheet.cols) * sheet.h, sheet.w, sheet.h)));
  }
  const out = { sheet, list };
  frameCache.set(key, out);
  return out;
}

// ---------------------------------------------------------------------------
// Visuals (AnnouncementController.doEmoteHi / doEmoteHiBonus, Missile, LightningBolt)
// ---------------------------------------------------------------------------

/** The variant's overlay (or the 2x bonus) for two seconds, following `at()` ({ x, y } of its icon). */
function showOverlay(engine, variant, kind, at, ms = HI.OVERLAY_MS) {
  const root = ensureLayer(engine);
  if (!root) return null;
  const { sheet, list } = frames(engine, variant, kind);
  const spr = new engine.PIXI.AnimatedSprite(list);
  spr.anchor.set(sheet.ax / sheet.w, sheet.ay / sheet.h);
  spr.animationSpeed = HI_ART.FPS / 60;
  spr.loop = false;
  spr.gotoAndPlay(0);
  const pos = at();
  if (pos) spr.position.set(pos.x, pos.y);
  root.addChild(spr);
  const fx = {
    kind: `overlay:${kind}:${variant}`,
    sprite: spr,
    born: performance.now(),
    update() {
      if (spr.destroyed) return false;
      const q = at();
      if (q) spr.position.set(q.x, q.y);
      return performance.now() - fx.born < ms;
    },
    destroy() {
      if (!spr.destroyed) spr.destroy();
    },
  };
  effects.push(fx);
  return fx;
}

/**
 * MissileController.doEmoteHiMissile: the variant's "1" icon bobbing toward
 * the target's chest, faster the longer it flies. onHit(missile) when it
 * arrives; it fades out over half a second.
 */
function launchMissile(engine, { variant, from, target, onHit }) {
  const root = ensureLayer(engine);
  const start = from();
  if (!root || !start) return null;
  const { sheet, list } = frames(engine, variant, 'still');
  const box = new engine.PIXI.Container();
  const icon = new engine.PIXI.Sprite(list[0]);
  icon.anchor.set(sheet.ax / sheet.w, sheet.ay / sheet.h);
  box.addChild(icon);
  box.position.set(start.x, start.y);
  box.alpha = 0;
  root.addChild(box);
  const m = createMissile({ x: start.x, y: start.y, accelerate: true });
  const phase = Math.floor(rng() * 10) * 0.1;
  const fx = {
    kind: `missile:${variant}`,
    missile: m,
    sprite: box,
    fadeFrom: 0,
    update(dt) {
      if (box.destroyed) return false;
      if (m.arrived) {
        const k = (performance.now() - fx.fadeFrom) / 500;
        box.alpha = Math.max(0, 1 - k);
        return k < 1;
      }
      const aim = target();
      if (!aim) return false; // the target left (cancel)
      const pl = engine.player;
      // Missile.as speeds are the client's px/s; the remake walks 4.4 px a frame at vx_max 335.
      const vx = (Number(pl?.vxMax) || 4.4) * (MISSILE.CLIENT_VX_MAX / 4.4);
      const scale = 4.4 * 60 / MISSILE.CLIENT_VX_MAX;
      stepMissile(m, dt, aim, { vxMax: vx, scale });
      box.alpha = Math.min(1, m.ms / 100);
      box.position.set(m.x, m.y);
      icon.y = missileBob(m.ms, phase);
      if (m.arrived) {
        fx.fadeFrom = performance.now();
        onHit?.(m);
      }
      return true;
    },
    destroy() {
      if (!box.destroyed) box.destroy({ children: true });
    },
  };
  effects.push(fx);
  return fx;
}

/** LightningBolt: a jagged line, redrawn every frame, fading in 0.2 s and out over the last 0.8 s. */
function showBolt(engine, color, a, b) {
  const root = ensureLayer(engine);
  if (!root) return null;
  const g = new engine.PIXI.Graphics();
  root.addChild(g);
  const born = performance.now();
  const glow = 0.3 + rng() * 0.4;
  const step = (x1, y1, x2, y2, d, pts) => {
    if (d < 1) {
      pts.push([x1, y1, x2, y2]);
      return;
    }
    const h = d * 0.5;
    const xm = (x1 + x2) * 0.5 + (Math.random() - 0.5) * h;
    const ym = (y1 + y2) * 0.5 + (Math.random() - 0.5) * h;
    step(x1, y1, xm, ym, h, pts);
    step(x2, y2, xm, ym, h, pts);
  };
  const fx = {
    kind: 'bolt',
    sprite: g,
    update() {
      if (g.destroyed) return false;
      const t = (performance.now() - born) / 1000;
      if (t >= HI.BOLT_SECS) return false;
      const p1 = a();
      const p2 = b();
      if (!p1 || !p2) return false;
      const fadeIn = Math.min(1, t / HI.BOLT_FADE_IN);
      const fadeOut = Math.min(1, (HI.BOLT_SECS - t) / HI.BOLT_FADE_OUT);
      g.alpha = Math.max(0, Math.min(fadeIn, fadeOut));
      const pts = [];
      step(p1.x, p1.y, p2.x, p2.y, Math.hypot(p2.x - p1.x, p2.y - p1.y) / 3, pts);
      g.clear();
      // GlowFilter(color, 0.3-0.7, 8, 8): a soft wide pass under the 2 px bolt.
      for (const [x1, y1, x2, y2] of pts) g.moveTo(x1, y1).lineTo(x2, y2);
      g.stroke({ width: 9, color, alpha: glow * 0.45, cap: 'round', join: 'round' });
      for (const [x1, y1, x2, y2] of pts) g.moveTo(x1, y1).lineTo(x2, y2);
      g.stroke({ width: 2, color, alpha: 1 });
      return true;
    },
    destroy() {
      if (!g.destroyed) g.destroy();
    },
  };
  effects.push(fx);
  return fx;
}

function moodText(engine, x, y, n, bang = false) {
  if (!(n > 0)) return;
  engine.floatText?.(x, y, `+${n} mood${bang ? '!' : ''}`, 0xfff0a8);
}

/**
 * doEmoteHiBonus: the 2x sign between you and the Butler (or, in multiplayer,
 * the other player: `spotOf` gives where they stand), two bolts,
 * HI_FLOWERS_2X, "+N mood!".
 */
function showBonus(engine, variant, granted, spotOf = () => butlerApi.hiSpot(engine)) {
  const pl = engine.player;
  const spot = spotOf();
  if (!pl || !spot) return;
  const mid = { x: pl.x - (pl.x - spot.x) / 2, y: pl.y - (pl.y - spot.y) / 2 + HI.BONUS_OVERLAY_DY };
  const over = showOverlay(engine, variant, 'bonus', () => mid, HI.BONUS_OVERLAY_MS);
  const color = hiColor(variant);
  const to = () => (over && !over.sprite.destroyed ? { x: mid.x, y: mid.y + HI.BOLT_TO_DY } : null);
  showBolt(engine, color, () => (engine.player ? { x: engine.player.x, y: engine.player.y + HI.BOLT_FROM_DY } : null), to);
  showBolt(engine, color, () => {
    const s = spotOf();
    return s ? { x: s.x, y: s.y + HI.BOLT_FROM_DY } : null;
  }, to);
  engine.playSound?.('HI_FLOWERS_2X');
  moodText(engine, pl.x, avatarTop(engine) - 6, granted, true);
  bonusCount += 1;
}

function playerOverlayAt(engine) {
  return () => (engine.player ? { x: engine.player.x, y: engine.player.y + HI.OVERLAY_DY } : null);
}

function butlerOverlayAt(engine) {
  return () => {
    const s = butlerApi.hiSpot(engine);
    return s ? { x: s.x, y: s.top } : null;
  };
}

// ---------------------------------------------------------------------------
// You say hi (doEmote)
// ---------------------------------------------------------------------------

function butlerNear(engine) {
  const pl = engine.player;
  const spot = butlerApi.hiSpot(engine);
  if (!pl || !spot || !butlerApi.hiState()) return false;
  return Math.hypot(spot.x - pl.x, spot.y - pl.y) <= HI.RADIUS;
}

/** The "5" key / "hi" in chat. Returns what happened (QA). */
function sayHi(engine, { force = false } = {}) {
  if (!engine?.started || !engine.player) return 'not-started';
  const t = performance.now();
  if (!force && t - lastHiAt < HI.THROTTLE_MS) return 'throttled';
  lastHiAt = t;
  if (ensureMp(engine)) return sayHiMp(engine);
  return runHi(engine);
}

/**
 * doEmote with your Butler as the only possible target. In multiplayer the
 * sign is already the server's (hi_said), so nothing rolls here; `random`
 * is whether the server rolled it for this hi.
 */
function runHi(engine, { random = null } = {}) {
  const now = nowMs();
  const b = butlerApi.hiState();
  const near = butlerNear(engine);
  const label = butlerApi.label() || 'Butler';
  const out = playerSaysHi(p, b, { now, rand: rng, butlerNear: near, butlerLabel: label });
  if (random != null) {
    out.gotRandomly = Boolean(random);
    out.activity = playerHiActivity(out, label);
  }
  counters(engine, out.counters);
  if (out.activity) engine.pushActivity?.(out.activity);
  showOverlay(engine, out.variant, 'hi', playerOverlayAt(engine));
  if (out.butlerTarget) {
    // Shards: the say-hier hears HI_FLOWERS; the missile leaves after 0.9 s from just above the sign.
    engine.playSound?.('HI_FLOWERS');
    const variant = out.variant;
    later(HI.SHARD_DELAY_MS, () => launchMissile(engine, {
      variant,
      from: () => (engine.player ? { x: engine.player.x, y: engine.player.y + HI.OVERLAY_DY + HI.MISSILE_START_DY } : null),
      target: () => {
        const s = butlerApi.hiSpot(engine);
        return s ? { x: s.x, y: s.y + HI.MISSILE_TARGET_DY } : null;
      },
      // An itemstack target: no mood text, no evasion (doMissilehit only handles avatars).
      onHit: () => {
        lastMsg = `hit:butler:${variant}`;
        // A Fine How-Do-You-Do: a hi sign received (inc_data_feats_prod.js 66-73, G143).
        engine.featsIncrement?.('hi_signs_1', 1);
        publish(engine, true);
      },
    }), 'butler');
  }
  if (out.bonus) {
    const variant = out.variant;
    later(HI.BONUS_DELAY_MS, () => {
      const granted = addMood(engine, out.bonusMood);
      counters(engine, playerButlerBonusCounters());
      showBonus(engine, variant, granted);
      lastMsg = `bonus:pc:${variant}:${granted}`;
      save(engine);
      publish(engine, true);
    });
  }
  if (out.respond) sayHiToButler(engine);
  lastMsg = `hi:${out.variant}${out.gotRandomly ? ':random' : ''}${out.butlerTarget ? ':butler' : ''}${out.infectedButler ? ':infected' : ''}${out.bonus ? ':bonus' : ''}`;
  save(engine);
  publish(engine, true);
  return lastMsg;
}

// ---------------------------------------------------------------------------
// The Butler (sayHiToButler, doHiResponse, doSayHi, respondToHi, sayHiHint)
// ---------------------------------------------------------------------------

function sayHiToButler(engine) {
  later(HI.BUTLER_RESPONSE_MS, () => {
    // doHiResponse: the hint is moot now.
    cancel('hint');
    const b = butlerApi.hiState();
    if (!b || !butlerApi.hiSpot(engine)) return;
    if (!butlerHiResponseDue(b, nowMs())) return;
    save(engine);
    later(HI.BUTLER_SAY_HI_MS, () => butlerSayHi(engine), 'butler');
    later(HI.BUTLER_RESPOND_MS, () => {
      const bb = butlerApi.hiState();
      if (!bb) return;
      lastResponse = butlerHiResponse(bb, p, { now: nowMs(), label: pcLabel(engine), rand: rng });
      butlerApi.hiSay(engine, lastResponse, HI.BUTLER_BUBBLE_MS);
      publish(engine, true);
    }, 'butler');
  }, 'butler');
}

/** doSayHi: once per game day, its sign over its head and a missile chasing you. */
function butlerSayHi(engine) {
  const b = butlerApi.hiState();
  const spot = butlerApi.hiSpot(engine);
  if (!b || !spot || !engine.player) return null;
  const now = nowMs();
  // Multiplayer: when the Butler needs a sign today it takes the server's roll (hi_state butler).
  if (ensureMp(engine) && mp.butler && (!b.variant || b.gtDay !== hiDay(now))) setButlerHiVariant(b, mp.butler, now);
  const out = butlerSaysHi(b, p, { now, rand: rng, busy: butlerWaiting });
  // ... and a sign it passes you is the server's to set (it answers with hi_state).
  if (out.said && out.infectedPlayer && mpc) mpc.send('hi_caught', { from: 'butler' });
  if (!out.said) {
    save(engine);
    lastMsg = `butler:${out.reason}`;
    publish(engine, true);
    return out;
  }
  counters(engine, out.counters);
  const granted = out.mood ? addMood(engine, out.mood) : 0;
  const variant = out.variant;
  showOverlay(engine, variant, 'hi', butlerOverlayAt(engine));
  // Your client hears HI_FLOWERS for a shard aimed at you.
  engine.playSound?.('HI_FLOWERS');
  later(HI.SHARD_DELAY_MS, () => launchMissile(engine, {
    variant,
    from: () => {
      const s = butlerApi.hiSpot(engine);
      return s ? { x: s.x, y: s.top + HI.MISSILE_START_DY } : null;
    },
    target: () => (engine.player && engine.started ? { x: engine.player.x, y: engine.player.y + HI.MISSILE_TARGET_DY } : null),
    onHit: (m) => {
      // A Fine How-Do-You-Do: the Butler's sign received by you (G143).
      engine.featsIncrement?.('hi_signs_1', 1);
      missileHitYou(engine, m, granted);
    },
  }), 'butler');
  if (out.bonus) {
    later(HI.BONUS_DELAY_MS, () => {
      const moodNow = addMood(engine, out.bonusMood);
      showBonus(engine, variant, moodNow);
      lastMsg = `bonus:butler:${variant}:${moodNow}`;
      save(engine);
      publish(engine, true);
    }, 'butler');
  }
  butlerWaiting = true;
  later(HI.HINT_MS, () => sayHiHint(engine), 'hint');
  lastMsg = `butler:hi:${variant}${out.infectedPlayer ? ':infected' : ''}${out.bonus ? ':bonus' : ''}`;
  save(engine);
  publish(engine, true);
  return out;
}

/**
 * G823 follow-up: what this screen has for saying hi (js/hi-signs.js hiWay): a phone or a tablet (#1786) online has the
 * Hi button (realtime-feature.js), in the Social drawer's Local tab (Modern) or above local chat.
 */
function hiWayHere(engine) {
  return { phone: isPhoneDevice() || isTabletDevice(), online: engine?.mode === 'multiplayer', drawer: Boolean(engine?.social) };
}

/** sayHiHint: wait out a conversation; tell someone who never said hi about the 5 key. */
function sayHiHint(engine) {
  if (butlerApi.hiBusy()) {
    later(HI.HINT_RETRY_MS, () => sayHiHint(engine), 'hint');
    return;
  }
  butlerWaiting = false;
  if (hiHintDue(p)) {
    butlerApi.hiSay(engine, hiHintText(hiWayHere(engine)), HI.BUTLER_BUBBLE_MS);
    lastMsg = 'butler:hint';
    publish(engine, true);
  }
}

/** MissileController.doMissilehit on you, then doHiEmoteMissileHit (accelerate: evasion). */
function missileHitYou(engine, m, granted) {
  const pl = engine.player;
  if (pl) moodText(engine, pl.x, avatarTop(engine) + 30, granted);
  engine.playSound?.('HI_FLOWERS_HIT');
  const secs = missileSeconds(m);
  p.bestEvasion = Math.max(p.bestEvasion || 0, secs);
  for (const id of evasionBadges(secs)) engine.grantAchievement?.(id);
  let record = null;
  const tsid = engine.streetTsid;
  if (tsid && secs >= 10) {
    const slot = engine.streetSlot?.(HI_FEATURE_ID);
    if (slot) {
      const recs = normalizeEvasionRecords(slot.records);
      record = maybeSetEvasionRecord(recs, { secs, label: 'you', now: nowMs() });
      slot.records = recs;
      if (record.stored) rememberDailyRecord(p, tsid, nowMs());
      lastRecord = `${record.status}:${secs}`;
    }
  }
  const line = evasionActivity(secs, record, 'Your');
  if (line) engine.pushActivity?.(line);
  lastEvasion = String(secs);
  lastMsg = `hit:you:${secs}`;
  save(engine);
  publish(engine, true);
}

// ---------------------------------------------------------------------------
// Multiplayer (G327): hi signs between real players, from groddle-afternoon-server hi.go
// ---------------------------------------------------------------------------

/** The realtime client once realtime-feature has one, in multiplayer only. */
let mpc = null;
let mp = freshMp();
let board = null;

function freshMp() {
  return { butler: '', board: normalizeBoard({}), yesterday: normalizeWinner({}), daily: { saidHi: 0, jackpot: 0 }, dailyDay: -1, pendingButler: false, moodFrom: new Map(), last: '', polledAt: 0 };
}

function applyDaily(m, day = null) {
  if (day != null && Number.isFinite(Number(day)) && Number(day) >= 0) {
    const dNum = Math.floor(Number(day));
    if (mp.dailyDay >= 0 && dNum !== mp.dailyDay) mp.daily = { saidHi: 0, jackpot: 0 };
    mp.dailyDay = dNum;
  } else if (mp.dailyDay < 0) {
    mp.dailyDay = hiDay(nowMs());
  }
  const d = m?.daily;
  if (!d || typeof d !== 'object') return;
  mp.daily = {
    saidHi: Math.max(0, Math.floor(Number(d.saidHi) || 0)),
    jackpot: Math.max(0, Math.floor(Number(d.jackpot) || 0)),
  };
}

function ensureMp(engine) {
  if (mpc) return mpc;
  if (engine?.mode !== 'multiplayer') return null;
  const c = engine.query?.('realtimeClient');
  if (c) attachMp(engine, c);
  return mpc;
}

function myId() {
  return Number(mpc?.me?.id) || 0;
}

/** Where another player's Glitch is drawn (realtime-feature's remotes), or null once they left. */
function remoteAt(id) {
  const r = globalThis.groddleRealtime?.remotes?.get?.(Number(id))?.root;
  return r && !r.destroyed ? { x: r.x, y: r.y } : null;
}

function hidden(engine, id) {
  return Boolean(engine.query?.('realtimeHidden', Number(id)));
}

/** The server's sign for today becomes yours (setPlayerHiVariant: a new sign starts the Butler targets over). */
function mirrorVariant(variant, now = nowMs()) {
  const v = isHiVariant(variant) ? variant : '';
  if (playerHiVariant(p, now) === v) return;
  p.variant = '';
  p.variantDay = -1;
  if (v) setPlayerHiVariant(p, v, now);
}

function grants(engine, list) {
  for (const id of grantIds(list)) engine.grantAchievement?.(id);
}

function mpNote(engine, s) {
  mp.last = s;
  engine.setData?.('hiMpLast', s);
}

function attachMp(engine, c) {
  mpc = c;
  const sync = () => c.send('hi_sync');
  c.on('hello', sync);
  if (c.state === 'online') sync();
  c.on('msg:hi_state', (m) => onHiState(engine, m));
  c.on('msg:hi_said', (m) => onHiSaid(engine, m));
  c.on('msg:hi_emoted', (m) => onHiEmoted(engine, m));
  c.on('msg:hi_got', (m) => onHiGot(engine, m));
  c.on('msg:hi_bonus', (m) => onHiBonus(engine, m));
  c.on('msg:hi_evaded', (m) => onHiEvaded(engine, m));
  c.on('msg:hi_record', (m) => {
    const line = recordLine(m.name, m.msg);
    engine.pushActivity?.(line);
    if (Number(m.id) === myId()) lastRecord = `record:${m.msg}`;
    mpNote(engine, `record:${m.name}`);
  });
  c.on('msg:hi_board', (m) => {
    mp.board = normalizeBoard(m.board);
    renderBoard(engine);
  });
  c.on('msg:hi_winner', (m) => {
    mp.yesterday = normalizeWinner(m.yesterday);
    renderBoard(engine);
  });
  bindClock(engine);
}

function onHiState(engine, m) {
  const st = normalizeHiState(m);
  mirrorVariant(st.variant);
  mp.butler = st.butler;
  mp.board = st.board;
  mp.yesterday = st.yesterday;
  applyDaily(m, st.day);
  grants(engine, m.grant);
  if (st.held > 0) {
    // calculate_pcs_daily_evasion_record_achieves: the records you held on shared streets.
    engine.achievement?.('daily_evasion_record:held', st.held);
    mpc?.send('hi_ack', { held: st.held });
  }
  mpNote(engine, `state:${st.variant || 'none'}`);
  save(engine);
  renderBoard(engine);
  publish(engine, true);
}

/** sayHi in multiplayer: the server rolls and aims; hi_said comes back. */
function sayHiMp(engine) {
  if (mpc.state !== 'online') {
    engine.toast?.(offlineLine(mpc), 2400);
    lastMsg = 'hi:offline';
    publish(engine, true);
    return lastMsg;
  }
  const b = butlerApi.hiState();
  const near = Boolean(b) && butlerNear(engine);
  let butler = '';
  if (near) {
    // playerSaysHi: the Butler is your target once per sign, and catches it when it has none.
    const target = !playerHiVariant(p, nowMs()) || !p.butlers[HI_BUTLER_ID];
    butler = target && !b.variant ? BUTLER_INFECT : BUTLER_TARGET;
  }
  mp.pendingButler = near;
  mpc.send('hi_say', butler ? { butler } : {});
  lastMsg = `hi:asked${near ? ':butler' : ''}`;
  publish(engine, true);
  return lastMsg;
}

/** Missile.as from a sign over `fromAt()` to the chest of whoever `targetAt()` follows. */
function playerMissile(engine, variant, fromAt, targetAt, onHit) {
  later(HI.SHARD_DELAY_MS, () => launchMissile(engine, {
    variant,
    from: () => {
      const q = fromAt();
      return q ? { x: q.x, y: q.y + HI.OVERLAY_DY + HI.MISSILE_START_DY } : null;
    },
    target: () => {
      const q = targetAt();
      return q ? { x: q.x, y: q.y + HI.MISSILE_TARGET_DY } : null;
    },
    onHit,
  }), 'mp');
}

function meAt(engine) {
  return () => (engine.player && engine.started ? { x: engine.player.x, y: engine.player.y } : null);
}

function onHiSaid(engine, m) {
  const variant = isHiVariant(m.variant) ? m.variant : '';
  if (!variant) return;
  mirrorVariant(variant);
  applyDaily(m);
  if (mp.pendingButler) {
    // Your Butler at home: the solo flow, with the server's sign.
    mp.pendingButler = false;
    runHi(engine, { random: Boolean(m.random) });
    mpNote(engine, `said:${variant}:butler`);
    return;
  }
  // counters_increment("emotes", "hi").
  p.count = (p.count || 0) + 1;
  counters(engine, counterRows(m.counters));
  grants(engine, m.grant);
  if (m.activity) engine.pushActivity?.(String(m.activity));
  showOverlay(engine, variant, 'hi', playerOverlayAt(engine));
  const target = Number(m.target?.id) || 0;
  if (target) {
    engine.playSound?.('HI_FLOWERS');
    playerMissile(engine, variant, meAt(engine), () => remoteAt(target), () => {
      lastMsg = `hit:pc:${target}:${variant}`;
      publish(engine, true);
    });
  }
  lastMsg = `hi:${variant}${m.random ? ':random' : ''}${target ? `:pc:${target}` : ''}${m.infected ? ':infected' : ''}${m.bonus ? ':bonus' : ''}`;
  mpNote(engine, `said:${variant}:${target}`);
  save(engine);
  publish(engine, true);
}

/** Someone else on the street said hi: their sign over them, and its missile to whoever it flies at. */
function onHiEmoted(engine, m) {
  const from = Number(m.id) || 0;
  const variant = isHiVariant(m.variant) ? m.variant : '';
  if (!from || !variant || hidden(engine, from)) return;
  const fromAt = () => remoteAt(from);
  showOverlay(engine, variant, 'hi', () => {
    const q = fromAt();
    return q ? { x: q.x, y: q.y + HI.OVERLAY_DY } : null;
  });
  const target = Number(m.target) || 0;
  if (!target) return;
  if (target === myId()) {
    // Your client hears HI_FLOWERS for a shard aimed at you; the missile chases you.
    engine.playSound?.('HI_FLOWERS');
    playerMissile(engine, variant, fromAt, meAt(engine), (missile) => hitByPlayer(engine, from, missile));
  } else {
    playerMissile(engine, variant, fromAt, () => remoteAt(target), null);
  }
  mpNote(engine, `emoted:${from}:${variant}:${target}`);
}

/** You were said hi to: their sign if you had none, their line, and the mood (granted now, shown when it lands). */
function onHiGot(engine, m) {
  const from = Number(m.from?.id) || 0;
  mirrorVariant(m.variant);
  counters(engine, counterRows(m.counters));
  if (m.activity) engine.pushActivity?.(String(m.activity));
  const granted = Number(m.mood) > 0 ? addMood(engine, Number(m.mood)) : 0;
  if (from) mp.moodFrom.set(from, granted);
  mpNote(engine, `got:${from}:${m.variant}${m.infected ? ':infected' : ''}${m.bonus ? ':bonus' : ''}`);
  save(engine);
  publish(engine, true);
}

/** MissileController.doMissilehit on you, then doHiEmoteMissileHit: the server checks and counts it. */
function hitByPlayer(engine, from, missile) {
  const pl = engine.player;
  const granted = mp.moodFrom.get(from) || 0;
  mp.moodFrom.delete(from);
  if (pl) moodText(engine, pl.x, avatarTop(engine) + 30, granted);
  engine.playSound?.('HI_FLOWERS_HIT');
  // A Fine How-Do-You-Do: a hi sign received (G143).
  engine.featsIncrement?.('hi_signs_1', 1);
  const secs = missileSeconds(missile);
  p.bestEvasion = Math.max(p.bestEvasion || 0, secs);
  lastEvasion = String(secs);
  mpc?.send('hi_hit', { from, secs });
  lastMsg = `hit:you:${secs}`;
  save(engine);
  publish(engine, true);
}

function onHiEvaded(engine, m) {
  grants(engine, m.grant);
  if (m.activity) engine.pushActivity?.(String(m.activity));
  if (m.record) lastRecord = `${m.record}:${Number(m.secs) || 0}`;
  mpNote(engine, `evaded:${Number(m.secs) || 0}:${m.record || ''}`);
  publish(engine, true);
}

/** doHiEmoteBonusWithOtherPlayer: your mood, the 2x sign and bolts between you and them. */
function onHiBonus(engine, m) {
  const variant = isHiVariant(m.variant) ? m.variant : '';
  if (!variant) return;
  applyDaily(m);
  const other = Number(m.other?.id) || 0;
  const granted = addMood(engine, Number(m.mood) || 0);
  counters(engine, counterRows(m.counters));
  grants(engine, m.grant);
  showBonus(engine, variant, granted, () => remoteAt(other));
  lastMsg = `bonus:pc:${variant}:${granted}`;
  mpNote(engine, `bonus:${other}:${granted}`);
  save(engine);
  publish(engine, true);
}

// —— The Hi sign leaderboard (HiLeaderboard.as, in the clock's dialog) ——

const BOARD_STYLE = `
.hi-board { position: fixed; z-index: var(--z-dialog); top: calc(3.2rem + var(--safe-t, 0px)); left: 50%; transform: translateX(-50%); width: min(27rem, calc(100vw - 2rem)); max-height: calc(100vh - 5rem - var(--safe-t, 0px) - var(--safe-b, 0px)); overflow: auto;
  border-radius: var(--radius-xl); padding: 0.8rem 0.95rem var(--sp-7); background: var(--surface-card); color: var(--c-sand-28); box-shadow: var(--shadow-3); font: var(--fs-md)/var(--lh-normal) var(--font-ui); }
.hi-board[hidden] { display: none; }
.hi-board h2 { margin: 0 0 var(--sp-3); font-size: var(--fs-lg); }
.hi-board .hi-calendar { float: right; margin: 0 var(--sp-4) 0 0; border: 1px solid var(--c-gold-84b); border-radius: var(--radius-pill); padding: 0 var(--sp-5); background: var(--c-cream-99b); color: var(--c-brown-46); font: inherit; font-weight: 700; cursor: pointer; }
.hi-board .hi-urdate { margin: 0 0 var(--sp-3); color: var(--c-sand-39); }
.hi-board .hi-urdate-copy { margin: 0 var(--sp-2) 0 0; border: 1px solid var(--c-gold-84b); border-radius: var(--radius-pill); padding: 0 var(--sp-3); background: var(--c-cream-99b); color: var(--c-sand-39); font: inherit; font-size: var(--fs-xs); font-weight: 600; cursor: pointer; }
.hi-board .hi-urcalendar { border: 0; padding: 0; background: none; color: var(--c-sky-54); font: inherit; font-weight: 700; cursor: pointer; }
.hi-board .hi-close { float: right; border: 0; background: transparent; font-size: var(--fs-xl); line-height: var(--lh-none); cursor: pointer; color: var(--c-sand-28); }
.hi-board .hi-you { display: flex; align-items: center; gap: var(--sp-4); margin: 0.2rem 0 var(--sp-3); font-weight: 600; }
.hi-board .hi-sign { display: inline-block; flex: none; background-repeat: no-repeat; }
.hi-board .hi-more { border: 0; padding: 0; background: none; color: var(--c-sky-54); font: inherit; font-weight: 700; cursor: pointer; }
.hi-board .hi-desc { margin: var(--sp-3) 0; color: var(--c-sand-39); }
.hi-board ol { list-style: none; margin: var(--sp-4) 0; padding: 0.55rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(7.6rem, 1fr)); gap: var(--sp-2) var(--sp-5); border-radius: var(--radius-lg); background: var(--surface-parchment); }
.hi-board li { display: flex; align-items: center; gap: var(--sp-3); }
.hi-board li b { margin-left: auto; }
.hi-board .hi-yesterday { margin: 0.3rem 0 0; font-weight: 600; }
/* The nameplate lets clicks through to the street; its clock takes them in multiplayer. */
.dametime-clock[data-hi-board] { cursor: pointer; pointer-events: auto; }
`;

/** The sign's "1" icon (ItemIconView hi_overlay state 1): its still cell cropped round the icon's centre. */
function signImg(variant, size = 30) {
  const sheet = hiArtSheet(variant, 'still');
  const box = 46;
  const k = size / box;
  const icon = document.createElement('span');
  icon.className = 'hi-sign';
  icon.setAttribute('aria-hidden', 'true');
  icon.style.width = `${size}px`;
  icon.style.height = `${size}px`;
  icon.style.backgroundImage = `url("${keyedArt(sheet.url)}")`;
  icon.style.backgroundSize = `${sheet.w * k}px ${sheet.h * k}px`;
  icon.style.backgroundPosition = `${-(sheet.ax - box / 2) * k}px ${-(sheet.ay - box / 2) * k}px`;
  return icon;
}

function bindClock(engine) {
  if (typeof document === 'undefined' || board) return;
  const clock = document.getElementById('dametime-clock');
  if (!clock) return;
  const style = document.createElement('style');
  style.id = 'hi-board-css';
  style.textContent = BOARD_STYLE;
  document.head.append(style);
  const box = document.createElement('section');
  box.className = 'hi-board';
  box.hidden = true;
  box.setAttribute('aria-label', BOARD_TEXT.title);
  box.dataset.hiBoard = '';
  document.body.append(box);
  board = { box, open: false, more: false };
  clock.dataset.hiBoard = '';
  // A click on the clock leaves the keys with the world (js/ui/focus-return.js), so Space jumps.
  clock.dataset.clickReleases = '';
  clock.setAttribute('tabindex', '0');
  clock.setAttribute('role', 'button');
  clock.setAttribute('aria-expanded', 'false');
  clock.setAttribute('title', `${clock.getAttribute('title') || ''} (click for the ${BOARD_TEXT.title})`.trim());
  // Lane hints: the top bar's tooltip (js/ui/topbar.js installTooltips, data-tip) names the Calendar it leads to.
  clock.dataset.tip = BOARD_TEXT.clockTip;
  const toggle = () => setBoardOpen(engine, !board.open);
  clock.addEventListener('click', toggle);
  clock.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && board?.open) setBoardOpen(engine, false);
  });
}

function setBoardOpen(engine, open) {
  if (!board) return;
  if (!open && board.copyTimer) {
    clearTimeout(board.copyTimer);
    board.copyTimer = null;
  }
  board.open = open;
  board.box.hidden = !open;
  // Lane hints: the clock is the board's button; open, the top bar keeps its tooltip away (aria-expanded).
  document.getElementById('dametime-clock')?.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    mp.polledAt = performance.now();
    mpc?.send('hi_board');
  }
  renderBoard(engine);
}

function renderBoard(engine) {
  const b = mp.board;
  engine?.setData?.('hiBoard', Object.entries(b).filter(([, n]) => n > 0).map(([v, n]) => `${v}:${n}`).join(','));
  engine?.setData?.('hiYesterday', yesterdayLine(mp.yesterday));
  engine?.setData?.('hiBoardOpen', board?.open ? '1' : '0');
  if (!board?.open) return;
  const { box } = board;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const close = el('button', 'hi-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.addEventListener('click', () => setBoardOpen(engine, false));
  const variant = playerHiVariant(p, nowMs());
  const you = el('p', 'hi-you');
  if (variant) you.append(signImg(variant));
  you.append(document.createTextNode(yourSignLine(variant)));
  const more = el('button', 'hi-more', board.more ? BOARD_TEXT.less : BOARD_TEXT.more);
  more.type = 'button';
  more.addEventListener('click', () => {
    board.more = !board.more;
    renderBoard(engine);
  });
  // DateTimeDialog.as 131-160: the clock's dialog has a Calendar button (G800, features/calendar-feature.js).
  const calendar = el('button', 'hi-calendar', 'Calendar');
  calendar.type = 'button';
  calendar.dataset.calendarOpen = '';
  calendar.addEventListener('click', () => {
    setBoardOpen(engine, false);
    window.dispatchEvent(new CustomEvent('groddle:calendar'));
  });
  // #1457 (ours): today's Ur date, as the clock's dialog named the day, with a way straight to Ur's calendar.
  // #1522: wrap only the date text in .selectable and offer a quiet Copy button beside it.
  if (board.copyTimer) {
    clearTimeout(board.copyTimer);
    board.copyTimer = null;
  }
  const dateText = urDateLine(gameNow());
  const urDate = el('p', 'hi-urdate');
  const urDateText = el('span', 'selectable', dateText);
  const copyUrDate = el('button', 'hi-urdate-copy', 'Copy');
  copyUrDate.type = 'button';
  copyUrDate.dataset.urDateCopy = '';
  copyUrDate.setAttribute('aria-label', 'Copy Ur date');
  copyUrDate.addEventListener('click', async () => {
    const clip = globalThis.navigator?.clipboard;
    if (!clip?.writeText) return;
    try {
      await clip.writeText(dateText);
      copyUrDate.textContent = 'Copied';
      engine?.toast?.('Copied', 1600);
      if (board?.copyTimer) clearTimeout(board.copyTimer);
      const t = setTimeout(() => {
        copyUrDate.textContent = 'Copy';
        if (board?.copyTimer === t) board.copyTimer = null;
      }, 1600);
      t?.unref?.();
      if (board) board.copyTimer = t;
    } catch { /* clipboard unavailable */ }
  });
  const urCalendar = el('button', 'hi-urcalendar', UR_CALENDAR_TEXT.tabUr);
  urCalendar.type = 'button';
  urCalendar.dataset.urCalendarOpen = '';
  urCalendar.addEventListener('click', () => {
    setBoardOpen(engine, false);
    window.dispatchEvent(new CustomEvent('groddle:calendar', { detail: { view: 'ur' } }));
  });
  urDate.append(urDateText, document.createTextNode(' '), copyUrDate, document.createTextNode(' '), urCalendar);
  // DateTimeDialog.as 76-105, 240-258: the daily quoin limit (and meditation) bars under the title.
  if (!board.limits) board.limits = mountDailyLimits(document, () => dailyLimitRowsFor(engine));
  else board.limits.refresh();
  // I971: DateTimeDialog.as 229-232, 262-267: the real time left in the day and what today came to, under the date.
  if (!board.day) board.day = mountClockDay(document, () => clockDayLinesFor(engine));
  else board.day.refresh();
  const parts = [close, calendar, el('h2', '', BOARD_TEXT.title), board.limits, urDate, board.day, you, el('p', '', boardInstruct(engine)), more];
  if (board.more) parts.push(el('p', 'hi-desc', BOARD_TEXT.desc));
  const list = el('ol');
  list.setAttribute('aria-label', 'Signs today');
  for (const row of boardRows(b)) {
    const li = el('li');
    li.dataset.variant = row.variant;
    li.append(signImg(row.variant, 22), document.createTextNode(row.name), el('b', '', String(row.count)));
    list.append(li);
  }
  parts.push(list, el('p', 'hi-yesterday', yesterdayLine(mp.yesterday)));
  box.replaceChildren(...parts);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function inTextField(target) {
  return Boolean(target?.matches?.('input, textarea, select, [contenteditable="true"]'));
}

function onKey(e) {
  if (!eng?.started || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (inTextField(e.target)) return false;
  // LocationInputHandler: NUMBER_5 and NUMPAD_5 (H is the remake's Feat key). At a post with
  // five arms, 5 takes the fifth (Austin 2026-11-01, game.js signpostArmKey) and says nothing.
  if (eng.signpostTakesKey?.(e.key)) return false;
  if (e.key !== '5' && e.code !== 'Digit5' && e.code !== 'Numpad5') return false;
  sayHi(eng);
  return true;
}

/** The leaderboard's line on how to say hi, in the words for this screen (hiWay). */
function boardInstruct(engine) {
  return { key: BOARD_TEXT.instruct, chat: BOARD_TEXT.instructTouch, button: BOARD_TEXT.instructTouchButton, buttonClassic: BOARD_TEXT.instructTouchButtonClassic }[hiWay(hiWayHere(engine))];
}

/** A phone's Hi button (realtime-feature.js, the Local tab's emotes) does what key 5 does. */
function onHiButton(e) {
  if (!eng?.started || !e.target?.closest?.('[data-say-hi]')) return;
  sayHi(eng);
}

/** Emotes.showEmote: a chat line that is just "hi" says hi. */
function onSubmit(e) {
  if (!eng?.started || e.target?.id !== 'local-chat-form') return;
  const input = document.getElementById('local-chat-input');
  if (String(input?.value || '').toLowerCase() === 'hi') sayHi(eng);
}

// ---------------------------------------------------------------------------
// QA
// ---------------------------------------------------------------------------

function publish(engine, force = false) {
  const t = performance.now();
  if (!force && t < publishAt) return;
  publishAt = t + 250;
  const now = nowMs();
  const b = butlerApi.hiState();
  engine.setData('hiVariant', playerHiVariant(p, now));
  engine.setData('hiButlerVariant', b?.variant || '');
  engine.setData('hiCount', String(p.count || 0));
  engine.setData('hiLast', lastMsg);
  engine.setData('hiMissiles', String(effects.filter((f) => f.missile && !f.missile.arrived).length));
  const flying = effects.find((f) => f.missile && !f.missile.arrived);
  engine.setData('hiMissileSecs', flying ? String(missileSeconds(flying.missile)) : lastEvasion);
  engine.setData('hiBonus', String(bonusCount));
  engine.setData('hiMood', String(Math.round(Number(engine.pc?.mood) || 0)));
  engine.setData('hiResponse', lastResponse);
  engine.setData('hiOverlay', effects.filter((f) => f.kind.startsWith('overlay')).map((f) => f.kind.slice(8)).join(','));
  engine.setData('hiRecord', lastRecord);
  engine.setData('hiRecordsHeld', String((p.records || []).length));
  engine.setData('hiBest', String(p.bestEvasion || 0));
}

function seededRand(seed) {
  let a = Math.floor(seed * 2147483647) || 1;
  return () => {
    a = (a * 1103515245 + 12345) % 2147483648;
    return a / 2147483648;
  };
}

/** &hidemo=1: seed your sign and the Butler's from params (once the Butler exists). */
function demoSetup(engine) {
  if (demoDone) return;
  if (!engine.param('hidemo') && !engine.param('hiautoplay')) {
    demoDone = true;
    return;
  }
  const b = butlerApi.hiState();
  if (!b || !butlerApi.hiSpot(engine)) return;
  demoDone = true;
  const roll = engine.param('hiroll');
  if (roll != null && roll !== '' && Number.isFinite(Number(roll))) {
    const r = Math.max(0, Math.min(0.9999, Number(roll)));
    rng = () => r;
  } else if (engine.param('hiautoplay')) rng = seededRand(0.37);
  const now = nowMs();
  const yesterday = engine.param('hiyesterday') === '1' ? now - 14_400_000 : 0;
  if (yesterday) {
    const v = isHiVariant(engine.param('hivariant')) ? engine.param('hivariant') : 'bats';
    p.variant = v;
    p.variantDay = hiDay(yesterday);
    p.butlers = { butler: yesterday };
    setButlerHiVariant(b, isHiVariant(engine.param('hibutlervariant')) ? engine.param('hibutlervariant') : 'stars', yesterday);
    b.pcs = { pc: yesterday };
    b.responseDay = hiDay(yesterday);
  } else {
    const v = engine.param('hivariant');
    if (isHiVariant(v)) {
      p.variant = '';
      setPlayerHiVariant(p, v, now);
    }
    const bv = engine.param('hibutlervariant');
    if (bv === 'none') {
      b.variant = '';
      b.gtDay = -1;
      b.pcs = {};
    } else if (isHiVariant(bv)) setButlerHiVariant(b, bv, now);
    if (engine.param('hibutlerhied') === '1') b.pcs.pc = now;
  }
  save(engine);
  const auto = engine.param('hiautoplay');
  // Let the arrival greeting's two lines play first (greetNow's follow-up comes at 3.8 s).
  if (auto) autoplay = { mode: String(auto).toLowerCase(), phase: 'start', at: performance.now() + 6000, steps: 0 };
  publish(engine, true);
}

function autoplayStep(engine) {
  if (!autoplay || performance.now() < autoplay.at) return;
  const a = autoplay;
  const status = (s) => engine.setData('hiAutoplay', s);
  const wait = (ms) => { a.at = performance.now() + ms; };
  const done = (s) => { status(s); autoplay = null; };
  const pl = engine.player;
  const spot = butlerApi.hiSpot(engine);
  if (!pl || !spot) return wait(300);
  const move = (x) => { pl.x = x; pl.vx = 0; };
  switch (a.mode) {
    case 'butler':
    case 'infect':
      if (a.phase === 'start') {
        // Stand 330 px off (inside the 400 px radius) so the missiles have room to fly.
        a.phase = 'say';
        move(spot.x - 330);
        return wait(600);
      }
      if (a.phase === 'say') {
        a.phase = 'said';
        status(sayHi(engine, { force: true }));
        return wait(5200);
      }
      return done(`${a.mode}:${lastMsg}`);
    case 'again':
      if (a.phase === 'start') {
        a.phase = 'first';
        move(spot.x - 330);
        return wait(600);
      }
      if (a.phase === 'first') {
        a.phase = 'second';
        sayHi(engine, { force: true });
        return wait(4500);
      }
      if (a.phase === 'second') {
        a.phase = 'end';
        status(sayHi(engine, { force: true }));
        return wait(3000);
      }
      return done(`again:${lastMsg}`);
    case 'anywhere':
      if (a.phase === 'start') {
        a.phase = 'end';
        move(spot.x - HI.RADIUS - 300);
        return wait(600);
      }
      return done(`anywhere:${sayHi(engine, { force: true })}`);
    case 'first':
    case 'bonus':
    case 'evade': {
      // Leave the far box, let 10 s pass on the street, walk back in.
      if (a.phase === 'start') {
        a.phase = 'away';
        move(Math.max(40, spot.x - HI.FAR_DIST - 120));
        status('away');
        return wait(500);
      }
      if (a.phase === 'away') {
        if (butlerApi.hiStreetSecs() <= HI.STREET_SECS + 0.5) return wait(250);
        a.phase = 'back';
        move(spot.x - 260);
        status('back');
        return wait(1500);
      }
      if (a.phase === 'back') {
        if (!String(lastMsg).startsWith('butler:hi')) {
          a.steps += 1;
          return a.steps > 20 ? done(`first:none:${lastMsg}`) : wait(250);
        }
        a.phase = a.mode === 'evade' ? 'run' : 'hit';
        a.t0 = performance.now();
        return wait(200);
      }
      if (a.phase === 'run') {
        // Keep away from the missile until it has chased for &hievadesecs, then let it land.
        const need = (Number(engine.param('hievadesecs')) || 12) * 1000;
        const f = effects.find((x) => x.missile && !x.missile.arrived);
        if (f && f.missile.ms < need) {
          const d = pl.x - f.missile.x;
          if (Math.abs(d) < 220) {
            const left = 60;
            const right = Math.max(left + 200, (engine.worldW || 2000) - 60);
            move(f.missile.x < (left + right) / 2 ? right - 40 : left + 40);
          }
          return wait(50);
        }
        if (!f && !String(lastMsg).startsWith('hit:you')) return wait(100);
        a.phase = 'hit';
        return wait(100);
      }
      if (a.phase === 'hit') {
        if (!String(lastMsg).startsWith('hit:you')) return wait(250);
        if (a.mode !== 'bonus') return done(`${a.mode}:${lastMsg}:${lastRecord}`);
        a.phase = 'hiback';
        return wait(900);
      }
      if (a.phase === 'hiback') {
        a.phase = 'end';
        status(sayHi(engine, { force: true }));
        return wait(4200);
      }
      return done(`bonus:${lastMsg}`);
    }
    default:
      return done('unknown');
  }
}

// ---------------------------------------------------------------------------
// Feature
// ---------------------------------------------------------------------------

export const hiSignsFeature = {
  id: HI_FEATURE_ID,

  init(engine) {
    eng = engine;
    butlerApi.setHiHooks({
      // onPlayerCollision "far": at least 10 s on the street.
      far: (e) => {
        if (butlerApi.hiStreetSecs() > HI.STREET_SECS) butlerSayHi(e);
      },
    });
    if (typeof window !== 'undefined') {
      // Capture, so the line is read before the chat form clears it.
      document.addEventListener('submit', onSubmit, true);
      document.addEventListener('click', onHiButton);
    }
  },

  /** #1794: key 5. game.js asks once every menu and window has had the key (LocationInputHandler.as 115-163: an open menu takes focus, and 1 to 5 stop). Never a listener of its own. */
  hiKey: (e) => onKey(e),

  save() {
    return JSON.parse(JSON.stringify(p));
  },

  restore(slice) {
    p = normalizePlayerHi(slice || {});
  },

  onStreetClear() {
    // onPlayerExit: the Butler's hi timers stop and it forgets its target; missiles end with the location.
    cancel('butler');
    cancel('hint');
    cancel('mp');
    butlerWaiting = false;
    for (const f of effects) f.destroy();
    effects = [];
  },

  onNewDay(now, engine) {
    // doNewDay: your sign goes; the tracker counts the daily records you held.
    expirePlayerHi(p, now);
    mp.daily = { saidHi: 0, jackpot: 0 };
    mp.dailyDay = hiDay(now);
    const held = countHeldDailyRecords(p, now);
    if (held) engine.achievement?.('daily_evasion_record:held', held);
    save(engine);
    publish(engine, true);
    // player.js 923-925: the new_day message carried the Hi leaderboard (hi_variants_tracker get_all_counts:
    // how many players hold each sign), which refreshed the clock's leaderboard (NCMsgHandler.as 2759-2761).
    // Online the server keeps those counts; ask for them now (solo the board is this page's own).
    if (ensureMp(engine)) mpc?.send('hi_board');
  },

  onTick(dtMs, _t, engine) {
    if (!engine.started) return;
    if (ensureMp(engine) && board?.open && performance.now() - mp.polledAt > BOARD_POLL_MS) {
      mp.polledAt = performance.now();
      mpc.send('hi_board');
    }
    // The clock window's daily limit bars follow the quoins grabbed while it is open (DateTimeDialog onStatsChanged).
    if (board?.open && board.limits) board.limits.tick(performance.now());
    if (board?.open && board.day) board.day.tick(performance.now());
    if (!demoDone) demoSetup(engine);
    runTimers();
    if (effects.length) {
      const dt = Math.min(100, Math.max(0, Number(dtMs) || 16.7));
      effects = effects.filter((f) => {
        const alive = f.update(dt);
        if (!alive) f.destroy();
        return alive;
      });
    }
    autoplayStep(engine);
    publish(engine);
  },

  /** #2288: today's server-tracked hi counts for the badge browser (Hi and Mighty, Social Butterfly). */
  hiDailyCounts(now) {
    if (!mpc && eng?.mode !== 'multiplayer') return null;
    const today = hiDay(typeof now === 'number' ? now : nowMs());
    if (mp.dailyDay >= 0 && mp.dailyDay !== today) {
      mp.daily = { saidHi: 0, jackpot: 0 };
      mp.dailyDay = today;
    }
    return { saidHi: mp.daily.saidHi, jackpot: mp.daily.jackpot };
  },

  /** QA / tests. */
  _state() {
    return { p, effects, timers, butlerWaiting };
  },
  _sayHi(engine, opts) {
    return sayHi(engine, opts);
  },
  _butlerSayHi(engine) {
    return butlerSayHi(engine);
  },
  /** Multiplayer QA / tests: the client this feature listens on, and its state. */
  _mp() {
    return { client: mpc, mp, board };
  },
  _attachMp(engine, client) {
    attachMp(engine, client);
  },
  _reset() {
    if (board?.copyTimer) clearTimeout(board.copyTimer);
    p = normalizePlayerHi({});
    mpc = null;
    mp = freshMp();
    board = null;
    effects = [];
    timers = [];
    lastHiAt = -Infinity;
    butlerWaiting = false;
    demoDone = false;
    autoplay = null;
    rng = Math.random;
  },
};

