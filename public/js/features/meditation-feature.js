/**
 * Meditation with the Focusing Orb as a feature module (see js/feature-host.js).
 *
 * Rules live in js/meditation.js; this file binds them to the world: the orb's
 * pack verbs (meditate, focus energy, focus mood, imagine levitation, radiate),
 * the timed session (moving, a verb menu or a street change interrupts it, as
 * in players/player.js), the metabolic rewards, zen, cooldowns, the levitation
 * jetpack buff, and the badge/quest counters.
 *
 * Visuals, as in the source: the meditating player's only overlay is the
 * recovered 31-frame Focusing Orb tool animation, 80x80, bottom-centred 8 px
 * above the feet (focusing_orb.js pc_overlay delta_y -8; the client places it
 * at pc_view.y + delta_y, InLocationAnnouncementOverlay.as 127-128). The avatar
 * keeps its own pose: no glow, hover or progress ring. Max relax shows the
 * rainbow (pc.show_rainbow('rainbow_maxrelax')).
 * Music: the published Wayback meditation tracks stand in for the unrecovered
 * MEDITATIVE_ARTS / FOCUSED_MEDITATION sound keys, which stop the street music while they play (#1188).
 *
 * Obtaining the Orb: the Hardware Vendor (1,344) and Tool Vendor (1,260) stock
 * it per GSJS catalog_stores.js (QA: ?vendor=hardware).
 *
 * QA: ?autostart=1&meditatedemo=1|focus|levitate|all|wintry grants the skills
 * (and an Orb), lowers energy and mood so the gain is visible; &meditateroll=0.99
 * fixes the session length; &meditateautoplay=meditate|focus_energy|focus_mood|levitate
 * starts that verb once; &meditatelevhold=1 keeps levitation up for visual QA.
 * Canvas data: meditationActive, meditationKind,
 * meditationElapsed, meditationDuration, meditationLast, meditationCooldown,
 * meditationZen, meditationTotalSeconds, meditationLevitating.
 *
 * Multiplayer (G330; engine.mode 'multiplayer' with the realtime client, solo
 * untouched): Radiate works. The realtime server (radiance.go) decides who is
 * in range, the pulses, the time, the rank and cards (signed by the site from
 * the save, groddle/v1/radiance) and the cooldown; this file pays the
 * radiator's pulses, applies a receiver's gains once per pulse and works out
 * the radiator's end (js/radiance-mp.js). Every meditation is told to the
 * street (meditate_start / meditate_stop) so others see the orb bubble over a
 * meditating player and the server counts who meditates together; your own
 * chat line or IM breaks a meditation unless you hold Mantra Meditation, and
 * an IM from another player unless Tune Out The Chatter
 * (players/player.js:1846-1883). Canvas data: radianceLast, radianceGot,
 * radianceStatus, meditationTogether, meditatorsHere.
 */

import { screenWake } from '../screen-wake.js?v=3fc6397e';
import { addItem, countItem, ensureItem } from '../inventory.js?v=f2b875a0';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { legacyStationPending } from '../meditation-station.js?v=0fa61e10';
import {
  FOCUS_POCUS_FLAG,
  FOCUS_POCUS_NEED,
  FOCUS_POCUS_QUEST,
  MEDITATION_DAILY_LIMIT,
  MEDITATION_TEXT,
  ORB_CLASS,
  ORB_ITEM,
  ORB_TOOL_SHEET,
  bestFocusGain,
  dailyEnergyLimit,
  endLevitation,
  finishMeditation,
  focusPocusHint,
  hasZen,
  isLevitating,
  listOrbVerbs,
  meditationChatter,
  meditationEndMessage,
  normalizeMeditationState,
  rollMeditationDay,
  startLevitation,
  startMeditation,
} from '../meditation.js?v=161f415a';

import { energyMax, forceMetabolic, gainMetabolic, loseEnergy, loseMood, metabolicGain, moodMax } from '../metabolics.js?v=48f784bf';
import { levitationCards } from '../imagination-effects.js?v=97efb054';
import { applyPhysicsAdjustments, physicsMultipliers } from '../location-events.js?v=51d98b1c';
import { sourceFromUrl } from '../textures.js?v=fd83a729';
import { denseSprite } from '../sprite-dense.js?v=c985ae8e';
import { rainbowSound, showRainbow } from '../overlays.js?v=e70fb683';
import { moodScaledXp } from '../mood-xp.js?v=ef83f02b';
import { TOUCH_JUMP_EVENT, hasTouchControls } from '../touch-controls.js?v=c7f6f301';
import { createMinnAccount } from '../minn-account.js?v=a64983d0';
import { getSkillPackageOverride } from '../skill-packages.js?v=bfb87281';
import {
  RADIANCE_TEXT,
  RADIATE_COOLDOWN_SECONDS,
  burstLines,
  chatInterrupts,
  imInterrupts,
  cleanName,
  playersInRange,
  pulseCost,
  pulseGain,
  pulseKey,
  radId,
  radiateEnergyNeeded,
  radiationDistance,
  radiationRank,
  radiatorEnd,
  radiatorLine,
} from '../radiance-mp.js?v=0650533a';
import { anchorBottomCentre } from '../sprite-feet.js?v=1f6b0bc4';
import { MEDITATE_TOGETHER_QUEST, MP_QUEST_COUNTERS, meditateTogetherSign } from '../quests-mp.js?v=8b71bb8c';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { readVisitScene } from '../neighbours-mp.js?v=3a19710d';

/** The orb verbs that never interrupt a meditation (players/player.js meditation_ok_verbs), plus our Stop. */
const MEDITATION_OK_VERBS = new Set(['meditate', 'focus_energy', 'focus_mood', 'radiate', 'stop']);

/** I1256: Play tune on a Musicblock (game.js playPackMusicblock), and nothing else. */
const playsTune = (act) => act?.kind === 'play' && /^musicblock_/.test(String(act.classTsid || ''));

export const MEDITATION_FEATURE_ID = 'meditation';
/** metabolics_get_max_energy: the energy tank (100 plus Energy Tank cards). */
const tankOf = (engine) => energyMax(engine?.pc);
const WINTRY_PLACE = 'GM11E7ODKHO1QJE';
const ORB_HELD_SIZE = ORB_TOOL_SHEET.displaySize;
const JUMP_KEYS = new Set([' ', 'w', 'W', 'ArrowUp']);

let state = normalizeMeditationState();
/**
 * #856: the retired Meditation Station practice record (js/meditation-station.js), kept from the save
 * only until a run under the old rule has carried over (quest-offers-feature settleStationQuest).
 */
let legacyStation = null;
let session = null; // transient: { kind, focus, startedAt, durationMs, x, ticks, stopMusic, streetTsid, streetLabel }
let fx = null; // Pixi container + parts while meditating
let wakeHeld = false; // #1684: the screen wake lock is held for this session
let levFx = null;
let orbFrames = null;
let engineRef = null;
let demoDone = false;
let wintryRedirected = false;
let autoplayAt = 0;
let lastPublish = 0;

const dayKey = () => getGameDayKey();

/**
 * The session's random source: Math.random, or a fixed roll for QA (?meditateroll=0.5).
 * engine.param is null without the parameter, and Number(null) is 0, so the null check
 * matters: without it every player rolled 0, the shortest session (ticket 72: always
 * +21 mood and +21 energy, always "Darn. Got distracted.").
 */
export function meditationRng(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return Math.random;
  const roll = Number(raw);
  return Number.isFinite(roll) && roll >= 0 && roll < 1 ? () => roll : Math.random;
}

function rng(engine) {
  return meditationRng(engine.param('meditateroll'));
}

function learned(engine) {
  return engine.learnedSkills || [];
}

function upgrades(engine) {
  return engine.pc?.imaginationUpgrades || [];
}

/**
 * levitation_by_meditation physics as remake multipliers: gravity 0.85, or
 * Levitate with Style's gravity 0.798, vy_jump 1.176 and friction_air 1.59
 * (catalog_buffs.js:1251-1262) through the PhysicsSetting mapping.
 */
function levitationPhysics(engine) {
  const m = physicsMultipliers(applyPhysicsAdjustments({}, levitationCards(upgrades(engine)).physics));
  return { gravity: m.gravity, jump: m.jump, airFriction: m.airFriction };
}

/**
 * #762: someone else's home you visit (their street, house floors and Tower floors: a visit scene,
 * neighbours-mp.js readVisitScene). It is entered as a scene, which the engine counts as a transient
 * instance, but Glitch's Levitate refused only its puzzle rooms (items/focusing_orb.js 290-306); a
 * house or a home street was not one of them, for its owner or a visitor.
 */
function inHomeVisit(engine) {
  return Boolean(readVisitScene(engine?.streetTsid) || engine?.sceneLeavesFree?.());
}

function verbCtx(engine) {
  return {
    learned: learned(engine),
    upgrades: upgrades(engine),
    now: Date.now(),
    dayKey: dayKey(),
    energy: engine.pc.energy,
    tank: tankOf(engine),
    meditating: Boolean(session),
    unfairPlace: engine.transientInstance() && !inHomeVisit(engine),
    nearbyPlayers: mpNearby(engine),
  };
}

function publish(engine, force = false) {
  const now = Date.now();
  if (!force && now - lastPublish < 250) return;
  lastPublish = now;
  engine.setData('meditationActive', session ? '1' : '0');
  engine.setData('meditationKind', session ? `${session.kind}:${session.focus}` : '');
  engine.setData('meditationElapsed', session ? String(now - session.startedAt) : '0');
  engine.setData('meditationDuration', session ? String(session.durationMs) : '0');
  engine.setData('meditationCooldown', String(Math.max(0, Math.ceil((state.cooldownUntil - now) / 1000))));
  engine.setData('meditationZen', hasZen(state, dayKey(), tankOf(engine)) ? '1' : '0');
  engine.setData('meditationTotalSeconds', String(state.totalSeconds));
  engine.setData('meditationEnergyToday', String(state.energyToday));
  engine.setData('meditationLevitating', isLevitating(state, now) ? '1' : '0');
}

/* ------------------------------------------------------------------ */
/* Visuals                                                             */
/* ------------------------------------------------------------------ */

function orbTextures(engine) {
  if (orbFrames) return orbFrames;
  const { PIXI } = engine;
  // Held at ORB_HELD_SIZE (80) over 40 px cells: its 4x render (js/sprite-dense.js, one file in the
  // same grid; js/textures.js reads resolution 4 from the name) when that is 1.5+ device px per texel.
  const pxPerTexel = (ORB_HELD_SIZE / ORB_TOOL_SHEET.frameW) * (engine.resolution || 1);
  const dense = denseSprite(ORB_TOOL_SHEET.url, pxPerTexel);
  const base = sourceFromUrl(dense?.parts.length === 1 ? dense.parts[0][0] : ORB_TOOL_SHEET.url);
  orbFrames = [];
  for (let i = 0; i < ORB_TOOL_SHEET.frames; i += 1) {
    const col = i % ORB_TOOL_SHEET.cols;
    const row = Math.floor(i / ORB_TOOL_SHEET.cols);
    orbFrames.push(
      new PIXI.Texture(
        { source: base, frame: new PIXI.Rectangle(col * ORB_TOOL_SHEET.frameW, row * ORB_TOOL_SHEET.frameH, ORB_TOOL_SHEET.frameW, ORB_TOOL_SHEET.frameH) }
      )
    );
  }
  return orbFrames;
}

function avatarHeight(engine) {
  const h = Number(engine.player?.height);
  return Number.isFinite(h) && h > 40 ? Math.min(150, h) : 96;
}

function buildMeditationFx(engine) {
  const { PIXI } = engine;
  const root = new PIXI.Container();
  root.zIndex = 40;
  const orb = new PIXI.AnimatedSprite(orbTextures(engine));
  // The client's overlay art is registered bottom-centre.
  anchorBottomCentre(orb, 'stage');
  orb.width = ORB_HELD_SIZE;
  orb.height = ORB_HELD_SIZE;
  orb.animationSpeed = 0.42; // 31 frames ~ 1.2 s, a slow swirl
  orb.play();
  root.addChild(orb);
  engine.fxLayer.addChild(root);
  return { root, orb };
}

function drawMeditationFx(engine, now) {
  if (!fx || !session) return;
  const player = engine.player;
  fx.orb.position.set(player.x, player.y + ORB_TOOL_SHEET.deltaY);
}

/** I788: "7 of 11 meditating" over your own head, while Multiply Your Meditation still wants its ten others. */
let togetherSign = null;

function drawTogetherSign(engine) {
  const quest = session && mp.client && engine.fxLayer && engine.PIXI ? engine.questState?.active?.[MEDITATE_TOGETHER_QUEST] : null;
  if (!quest || quest.progress?.[MP_QUEST_COUNTERS.meditateTen] >= 1) {
    togetherSign?.root.destroy({ children: true });
    if (togetherSign) engine.setData?.('meditationSign', '');
    togetherSign = null;
    return;
  }
  const words = meditateTogetherSign(mp.together, mp.peak);
  const said = `${words.title} | ${words.line}`;
  if (togetherSign?.said !== said) {
    togetherSign?.root.destroy({ children: true });
    const { PIXI } = engine;
    const root = new PIXI.Container();
    root.zIndex = 41;
    root.eventMode = 'none';
    const text = (words, size, weight, y) => {
      const t = new PIXI.Text({ text: words, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: size, fontWeight: weight, fill: 0x3b3027 } });
      t.resolution = Math.max(2, engine.resolution || 1);
      t.anchor.set(0.5, 0);
      t.y = y;
      return t;
    };
    const top = text(words.title, 15, '800', -39), under = text(words.line, 12, '600', -20);
    const w = Math.max(top.width, under.width) + 24;
    root.addChild(new PIXI.Graphics().roundRect(-w / 2, -45, w, 45, 9).fill({ color: 0xfdf8ec, alpha: 0.95 }).stroke({ color: 0x3b3027, width: 1, alpha: 0.18 }), top, under);
    engine.fxLayer.addChild(root);
    togetherSign = { root, said };
    engine.setData?.('meditationSign', said);
  }
  togetherSign.root.position.set(engine.player.x, engine.player.y - avatarHeight(engine) - 34);
}

function destroyMeditationFx(engine) {
  if (engine?.player) engine.player.pivot.y = 0;
  if (!fx) return;
  fx.root.parent?.removeChild(fx.root);
  fx.root.destroy({ children: true });
  fx = null;
}

/**
 * G375: a full meditation's show_rainbow('rainbow_maxrelax') (focusing_orb.js 781, 938, 1142, 1302):
 * Tiny Speck's 400 x 400 arc at the avatar for 4 s, with RAINBOW_MAXRELAX (player.js 3044).
 */
function showMaxRelax(engine) {
  const player = engine.player;
  if (!player) return;
  showRainbow(engine.PIXI, 'rainbow_maxrelax', { layer: engine.fxLayer || engine.entityLayer, at: () => ({ x: player.x, y: player.y }), resolution: engine.resolution || 1 });
  engine.playSound?.(rainbowSound('rainbow_maxrelax'), { volume: 0.5 });
  engine.setData?.('rainbow', 'rainbow_maxrelax');
}

function drawLevitationFx(engine, now) {
  const player = engine.player;
  if (!levFx) {
    const { PIXI } = engine;
    levFx = new PIXI.Graphics();
    levFx.zIndex = 39;
    engine.fxLayer.addChild(levFx);
  }
  const remain = Math.max(0, state.levitateUntil - now);
  const fade = Math.min(1, remain / 600);
  levFx.clear();
  for (let i = 0; i < 3; i += 1) {
    const p = ((now / 700 + i / 3) % 1);
    levFx.ellipse(player.x + Math.sin(now / 300 + i * 2) * 8, player.y + 4 + p * 16, 16 - p * 6, 5 - p * 2);
    levFx.fill({ color: 0xe6f0ff, alpha: 0.35 * (1 - p) * fade });
  }
  const h = avatarHeight(engine);
  levFx.ellipse(player.x, player.y - h * 0.5, 36, h * 0.58).fill({ color: 0xe9e2ff, alpha: 0.1 * fade });
  for (let i = 0; i < 6; i += 1) {
    const a = now / 650 + (i * Math.PI) / 3;
    levFx.circle(player.x + Math.cos(a) * 30, player.y - h * 0.5 + Math.sin(a) * h * 0.5, 1.8);
    levFx.fill({ color: i % 2 ? 0xfff3c4 : 0xffffff, alpha: 0.75 * fade });
  }
}

function destroyLevitationFx() {
  if (!levFx) return;
  levFx.parent?.removeChild(levFx);
  levFx.destroy();
  levFx = null;
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

function begin(engine, verbId) {
  if (session) return false;
  if (countItem(engine.inv, ORB_CLASS) < 1) {
    engine.toast('You need a Focusing Orb.');
    return false;
  }
  state = rollMeditationDay(state, dayKey());
  const out = startMeditation(state, verbId, { ...verbCtx(engine), rng: rng(engine) });
  if (!out.ok) {
    engine.toast(out.error || MEDITATION_TEXT.failed);
    return false;
  }
  // The street the session sits on: a teleport changes engine.streetTsid before
  // onStreetClear ends the session, and the gain belongs where it was earned (#316).
  session = {
    ...out.session,
    x: engine.player.x,
    stopMusic: null,
    streetTsid: engine.streetTsid,
    streetLabel: engine.street?.label || engine.streetTsid,
  };
  engine.pushActivity(out.line);
  // focusing_orb.js 1941-1944 and 2007: announce_music(..., 10) loops the track ten times, so it plays
  // the whole session (a 27.8 s track under Clearer Mind's 37.5 s); it loops here until the session ends.
  engine.playCue(out.music, { volume: 0.55, loop: true }).then((stop) => {
    if (session && !session.stopMusic) session.stopMusic = stop;
    else stop();
  });
  fx = buildMeditationFx(engine);
  mpMeditating(engine, session.kind);
  publish(engine, true);
  return true;
}

function end(engine, reason = 'timer', at = Date.now()) {
  if (!session) return;
  if (session.kind === 'transcendental') {
    endRadiateLocal(engine, reason);
    return;
  }
  const done = session;
  session = null;
  done.stopMusic?.();
  destroyMeditationFx(engine);
  mpMeditating(engine, '', done);
  const pc = engine.pc;
  const before = { energy: pc.energy || 0, mood: pc.mood || 0, energyMax: tankOf(engine), moodMax: moodMax(pc) };
  const out = finishMeditation(state, done, {
    now: at,
    learned: learned(engine),
    upgrades: upgrades(engine),
    tank: tankOf(engine),
    dayKey: dayKey(),
    streetTsid: done.streetTsid || engine.streetTsid,
    energy: pc.energy,
    mood: pc.mood,
    moodMax: moodMax(pc),
    rng: rng(engine),
    // focusing_orb.js: stats_add_xp(n, false) takes the mood bonus.
    scaleXp: (xp, mood) => moodScaledXp({ ...pc, mood }, xp),
  });
  let { energy, mood } = out;
  // focusing_orb.js 822-823: metabolics_add_energy, then _mood, each saying
  // why it gave nothing while dead or Super Pooped (inc_metabolics.js 40-53, 79-86).
  if (energy > 0 && !metabolicGain('energy').ok) energy = 0;
  if (mood > 0 && !metabolicGain('mood').ok) mood = 0;
  // Energy the gate refused does not count toward the daily top.
  state = { ...out.state, energyToday: Math.max(0, out.state.energyToday - (out.energy - energy)) };
  if (energy > 0) gainMetabolic(pc, 'energy', energy);
  if (mood > 0) gainMetabolic(pc, 'mood', mood);
  const imgTotal = out.img + (out.imgBonus || 0);
  if (imgTotal) {
    pc.imagination = (pc.imagination || 0) + imgTotal;
    pc.xp = (pc.xp || 0) + imgTotal;
  }
  // The line says what the gate let through (focusing_orb.js 821-829).
  engine.pushActivity(energy === out.energy && mood === out.mood
    ? out.message
    : meditationEndMessage(out.opener, done, { mood, energy, img: out.img, imgBonus: out.imgBonus || 0 }));
  if (out.imgBonus) {
    const name = out.imgBonusCard === 'meditative_arts_imagination' ? 'Enlightenment' : 'Focused Imagination';
    engine.pushActivity(`${name}: a flash of insight. +${out.imgBonus} iMG`);
  }
  const player = engine.player;
  const parts = [];
  if (mood) parts.push(`+${mood} mood`);
  if (energy) parts.push(`+${energy} energy`);
  if (imgTotal) parts.push(`+${imgTotal} iMG`);
  if (player && parts.length) engine.floatText(player.x, player.y - avatarHeight(engine) - 20, parts.join('  '), out.full ? 0xd6f5ff : 0xf0e6d0);
  if (out.maxRelax && player) showMaxRelax(engine);
  if (out.reachedZen) engine.toast(MEDITATION_TEXT.zenReached, 3600);
  // focusing_orb.js 822-837 tests what metabolics_add_* returned, so a gain the
  // dead / Super Pooped gate refused sets neither flag.
  const counted = Math.max(energy, mood);
  for (const event of out.events) {
    if (event.counter === 'meditation_gain_24' && counted < FOCUS_POCUS_NEED) continue;
    if (event.counter === 'meditation_mood_50' && mood < 50) continue;
    engine.achievement(event.counter, event.amount);
  }
  if (done.kind === 'focused') focusPocusNote(engine, done.focus, done.focus === 'energy' ? energy : mood, before);
  engine.setData('meditationLast', `${reason}:${out.seconds}s:e${energy}:m${mood}:i${out.img}:${out.full ? 'full' : 'part'}${out.imgBonus ? `:bonus${out.imgBonus}` : ''}${out.maxRelax ? ':maxrelax' : ''}`);
  engine.updateHud();
  engine.save();
  publish(engine, true);
}

/**
 * Focus Pocus: a focus that fell short says why (the tank was nearly full, this
 * rank and tank cannot reach 24 in one focus yet, or the roll was short).
 */
function focusPocusNote(engine, focus, gained, before) {
  const quest = engine.questState?.active?.[FOCUS_POCUS_QUEST];
  if (!quest || gained >= FOCUS_POCUS_NEED || quest.progress?.[FOCUS_POCUS_FLAG] >= 1) return;
  const room = focus === 'energy' ? before.energyMax - before.energy : before.moodMax - before.mood;
  const best = bestFocusGain({ learned: learned(engine), upgrades: upgrades(engine), tank: before.energyMax });
  const line = focusPocusHint({ focus, gained, room, best, learned: learned(engine) });
  if (line) engine.pushActivity(line);
}

function levitate(engine) {
  const out = startLevitation(state, verbCtx(engine));
  if (!out.ok) {
    engine.toast(out.error);
    return false;
  }
  state = out.state;
  // #2058: on a phone, close an open bag tray / Buffs window right away so Jump controls are clear, as Spinach does (#1867).
  engine.clearStreetForBuff?.();
  // G289: metabolics_lose_energy, nothing lost while dead (inc_metabolics.js 108-122).
  loseEnergy(engine.pc, out.energyCost);
  engine.pushActivity(out.message);
  engine.toast(levitateHint(hasTouchControls()), 2400);
  engine.updateHud();
  engine.save();
  publish(engine, true);
  return true;
}

/** The levitation toast: a phone has no Space key, its Jump button lifts (TOUCH_JUMP_EVENT). */
export function levitateHint(phone = false) {
  return `Levitating! Tap ${phone ? 'Jump' : 'Space'} in the air to float higher.`;
}

/** levitation_by_meditation jetpack: a jump press in the air lifts you again. */
function liftInAir() {
  const engine = engineRef;
  if (!engine?.started) return;
  // #762: at your own home (busy counts home for verbs and panels) and on a visit (a scene) the lift
  // works as anywhere else: Glitch let you levitate in houses; the room's ceiling keeps you out of the attic.
  if (!isLevitating(state, Date.now()) || engine.busy({ ignoreHome: true, ignoreInstance: inHomeVisit(engine) })) return;
  const player = engine.player;
  if (!player || player.onGround || player.climbing) return;
  player.vy = Math.min(player.vy, -7.4 * levitationPhysics(engine).jump);
}

function onKeyDown(event) {
  if (event.repeat || !JUMP_KEYS.has(event.key)) return;
  const tag = String(event.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target?.isContentEditable) return;
  liftInAir();
}

function demoSetup(engine) {
  const demo = engine.param('meditatedemo');
  if (!demo || demoDone) return;
  if (demo === 'wintry' && engine.streetTsid !== WINTRY_PLACE && !wintryRedirected) {
    wintryRedirected = true;
    engine.enter(WINTRY_PLACE);
    return;
  }
  demoDone = true;
  const grants = ['meditativearts_1'];
  if (demo === 'focus' || demo === 'levitate' || demo === 'all') grants.push('meditativearts_2', 'meditativearts_3', 'focused_meditation_1');
  if (demo === 'levitate' || demo === 'all') grants.push('levitation_1');
  if (demo === 'all') grants.push('transcendental_radiation_1');
  for (const id of grants) engine.grantSkill(id);
  if (countItem(engine.inv, ORB_CLASS) < 1) addItem(engine.inv, ORB_CLASS, 1);
  state = { ...rollMeditationDay(state, dayKey()), cooldownUntil: 0, energyToday: 0, levitateUntil: 0 };
  forceMetabolic(engine.pc, 'energy', demo === 'levitate' ? 80 : 40);
  forceMetabolic(engine.pc, 'mood', 40);
  engine.updateHud();
  const auto = engine.param('meditateautoplay');
  if (auto) autoplayAt = Date.now() + 1500;
  publish(engine, true);
}

/* ------------------------------------------------------------------ */
/* Multiplayer: Transcendental Radiation and meditating together (G330) */
/* ------------------------------------------------------------------ */

/** A radiation the server never ended (a lost socket) ends here this long after its time. */
const RADIATE_LOST_MS = 6000;
/** A radiance token older than this is fetched again before Radiate. */
const WATCH_FRESH_MS = 60_000;
const START_WAIT_MS = 6000;
const BUBBLE_DY = -186; // pc_overlay bubble delta_y -110 over the head (focusing_orb.js:2096); here above the name plate (realtime-feature PLATE_Y -150)
const BUBBLE_SIZE = 40;
const STOP_WHY = { interrupted: 'moved', stopped: 'stopped', street: 'street', chat: 'chat', tired: 'tired', timer: 'stopped', verb: 'verb' };

function freshMp() {
  return {
    client: null,
    account: null,
    watch: null, // { rank, cards, at }
    fetching: null,
    status: null, // radiance_status { rank, dist, cooldown }
    pending: 0, // when Radiate was asked for
    rad: '', // our radiation running
    awaitDone: '', // our radiation ended here, its radiate_done not in yet
    rank: 0,
    lines: [],
    bursts: new Set(),
    spentEnergy: 0,
    moodless: false,
    got: new Map(), // rad -> { name, energy, mood, seen: Set<n> } for radiations reaching us
    meditators: new Map(), // id -> kind, others on this street
    bubbles: new Map(), // id -> Pixi sprite
    together: 0,
    peak: 0,
    last: '',
  };
}

let mp = freshMp();

/**
 * R3: our radiation under way, in the save ({ rad, rank, spent }): a page that reloads, or a second
 * browser, still works out the end bonus from the owed radiate_done (groddle-afternoon-server owe.go).
 */
let radiating = null;

function mpOn(engine) {
  if (engine?.mode !== 'multiplayer') return false;
  if (!mp.client) {
    const c = engine.query?.('realtimeClient');
    if (c) attachMp(engine, c);
  }
  return Boolean(mp.client);
}

function mpMe() {
  return Number(mp.client?.me?.id) || 0;
}

function mpNote(engine, key, value) {
  engine.setData?.(key, value);
}

function attachMp(engine, c) {
  mp.client = c;
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  mp.account = createMinnAccount({ baseUri: globalThis.document?.baseURI || 'http://localhost/', nonce: boot.nonce || '' });
  c.on('hello', () => {
    mp.watch = null;
    refreshWatch(engine).catch(() => {});
  });
  if (c.state === 'online') refreshWatch(engine).catch(() => {});
  c.on('msg:radiance_status', (m) => {
    mp.status = { rank: Number(m.rank) || 0, dist: Number(m.dist) || 0, cooldown: Number(m.cooldown) || 0 };
    mpNote(engine, 'radianceStatus', `${mp.status.rank}:${mp.status.dist}:${mp.status.cooldown}`);
  });
  c.on('msg:radiate_started', (m) => onRadiateStarted(engine, m));
  c.on('msg:radiate_burst', (m) => onRadiateBurst(engine, m));
  c.on('msg:radiate_done', (m) => onRadiateDone(engine, m));
  // R3: owed until saved (owe.go): the end reaches this page after a reload, a reconnect or a second browser.
  c.owed?.('radiate_done', (m) => onRadiateDone(engine, m, true));
  c.on('msg:radiate_felt', (m) => onRadiateFelt(engine, m));
  c.on('msg:radiate_pulse', (m) => onRadiatePulse(engine, m));
  c.on('msg:radiate_ended', (m) => onRadiateEnded(engine, m));
  c.on('msg:meditating', (m) => {
    const id = Number(m.id);
    if (!id || id === mpMe()) return;
    if (typeof m.kind === 'string' && m.kind) mp.meditators.set(id, m.kind);
    else mp.meditators.delete(id);
    mpNote(engine, 'meditatorsHere', [...mp.meditators.keys()].join(','));
  });
  c.on('msg:meditators', (m) => {
    for (const row of Array.isArray(m.list) ? m.list : []) {
      const id = Number(row?.id);
      if (id && id !== mpMe() && typeof row.kind === 'string' && row.kind) mp.meditators.set(id, row.kind);
    }
    mpNote(engine, 'meditatorsHere', [...mp.meditators.keys()].join(','));
  });
  c.on('msg:meditate_together', (m) => {
    mp.together = Math.max(0, Math.floor(Number(m.n) || 0));
    if (session) mp.peak = Math.max(mp.peak, mp.together);
    mpNote(engine, 'meditationTogether', String(mp.together));
  });
  c.on('roster', ({ players }) => {
    const here = new Set((players || []).map((p) => Number(p.id)));
    for (const id of [...mp.meditators.keys()]) if (!here.has(id)) mp.meditators.delete(id);
  });
  // Your own chat line (local, party, group): players/player.js:1857-1863.
  c.on('said', (m) => { if (m?.mine) chatSaid(engine); });
  c.on('msg:party_said', (m) => { if (Number(m.id) === mpMe()) chatSaid(engine); });
  c.on('msg:channel_said', (m) => { if (Number(m.id) === mpMe()) chatSaid(engine); });
  // An IM: yours is a chat line (Mantra lets it by); one from another player breaks it unless Tune Out The Chatter (player.js 1851-1858).
  c.on('msg:im', (m) => {
    if (Number(m?.line?.from) === mpMe()) chatSaid(engine);
    else if (session && imInterrupts(upgrades(engine))) end(engine, 'chat');
  });
  c.on('error', (e) => {
    if (e?.code !== 'radiance') return;
    if (mp.pending) {
      mp.pending = 0;
      engine.toast?.(e.message || MEDITATION_TEXT.failed);
    }
    mp.last = `error:${e.message}`;
    mpNote(engine, 'radianceLast', mp.last);
  });
}

/** The skill and cards the site read from the save, signed for the server. */
async function refreshWatch(engine, force = false) {
  if (!mp.client || !mp.account) return null;
  if (!force && mp.watch && Date.now() - mp.watch.at < WATCH_FRESH_MS) return mp.watch;
  if (mp.fetching) return mp.fetching;
  mp.fetching = mp.account.radiance().then((r) => {
    mp.watch = { rank: Number(r?.rank) || 0, cards: Array.isArray(r?.cards) ? r.cards : [], at: Date.now() };
    if (r?.watch?.token) mp.client.send('radiance_watch', { token: r.watch.token });
    return mp.watch;
  }).finally(() => { mp.fetching = null; });
  return mp.fetching;
}

/** The menu's count of players near enough (the server decides when you press it). */
function mpNearby(engine) {
  if (!mpOn(engine)) return 0;
  const rank = mp.status?.rank || radiationRank(learned(engine));
  const dist = mp.status?.rank ? mp.status.dist : radiationDistance(rank, upgrades(engine));
  return playersInRange(mp.client.players || [], engine.player?.x || 0, dist);
}

/** verbs.radiate 490-496: the energy check, in multiplayer where Radiate can be pressed. */
function mpVerb(engine, verb) {
  if (verb.id !== 'radiate' || !verb.enabled || !mpOn(engine)) return verb;
  const rank = radiationRank(learned(engine));
  if ((engine.pc?.energy || 0) <= radiateEnergyNeeded(tankOf(engine), rank)) {
    return { ...verb, enabled: false, reason: RADIANCE_TEXT.tired };
  }
  return verb;
}

async function radiateMp(engine) {
  if (session || (mp.pending && Date.now() - mp.pending < START_WAIT_MS)) return false;
  if (countItem(engine.inv, ORB_CLASS) < 1) {
    engine.toast('You need a Focusing Orb.');
    return false;
  }
  const verb = mpVerb(engine, listOrbVerbs(state, verbCtx(engine)).find((v) => v.id === 'radiate') || { id: 'radiate', enabled: false, reason: MEDITATION_TEXT.failed });
  if (!verb.enabled) {
    engine.toast(verb.reason || MEDITATION_TEXT.failed);
    return false;
  }
  if (mp.client.state !== 'online') {
    engine.toast(RADIANCE_TEXT.offline);
    return false;
  }
  mp.pending = Date.now();
  try {
    await refreshWatch(engine, true);
  } catch (err) {
    mp.pending = 0;
    engine.toast(err?.message || MEDITATION_TEXT.failed);
    return false;
  }
  mp.client.send('radiate_start', { moodless: (engine.pc?.mood || 0) <= 0 });
  mp.last = 'asked';
  mpNote(engine, 'radianceLast', mp.last);
  return true;
}

function bonusAmountFor(rank) {
  const pkg = { 1: 6, 2: 10, 3: 15 }[rank] || 6;
  const override = getSkillPackageOverride('transcendental_radiation');
  return Number.isFinite(override?.bonus_amount) ? override.bonus_amount : pkg;
}

function onRadiateStarted(engine, m) {
  const rad = radId(m.rad);
  if (!rad) return;
  mp.pending = 0;
  if (session) {
    // Something else began meanwhile: give it back.
    mp.client.send('radiate_stop', { why: 'verb' });
    return;
  }
  mp.rad = rad;
  mp.awaitDone = '';
  mp.rank = Math.max(1, Math.min(3, Number(m.rank) || 1));
  mp.bursts = new Set();
  mp.spentEnergy = 0;
  radiating = { rad, rank: mp.rank, spent: 0 };
  mp.moodless = (engine.pc?.mood || 0) <= 0;
  mp.peak = 0;
  const durationMs = Math.max(3000, Number(m.duration) || 3000);
  mp.lines = burstLines(pulseCost(tankOf(engine), mp.rank), durationMs, rng(engine));
  session = {
    kind: 'transcendental',
    focus: 'radiate',
    startedAt: Date.now(),
    durationMs,
    durationMaxMs: Number(m.durationMax) || durationMs,
    ticks: 0,
    x: engine.player.x,
    stopMusic: null,
    rad,
  };
  engine.pushActivity(RADIANCE_TEXT.begin);
  // TRANSCENDENTAL_MEDITATION_01 / _02 (inc_data_sounds.js:135-136: meditation_berg,
  // meditation_limbs_2), Tiny Speck's own files from Sounds.zip; focusing_orb.js:2113 picks one (choose_one)
  // and loops it ten times (announce_music's 10): looped here until the radiation ends.
  const music = rng(engine)() < 0.5 ? 'assets/audio/sfx/TRANSCENDENTAL_MEDITATION_01.mp3' : 'assets/audio/sfx/TRANSCENDENTAL_MEDITATION_02.mp3';
  engine.playCue(music, { volume: 0.55, loop: true }).then((stop) => {
    if (session && session.rad === rad && !session.stopMusic) session.stopMusic = stop;
    else stop();
  });
  if (engine.PIXI && engine.fxLayer) fx = buildMeditationFx(engine);
  mp.last = `started:${rad}:${durationMs}:${Number(m.recipients) || 0}`;
  mpNote(engine, 'radianceLast', mp.last);
  publish(engine, true);
}

/** onTRUpdatePlayers 1807-1818: the radiator pays a pulse. */
function onRadiateBurst(engine, m) {
  const rad = radId(m.rad);
  const n = Math.floor(Number(m.n) || 0);
  if (!rad || rad !== mp.rad || n < 1 || mp.bursts.has(n)) return;
  mp.bursts.add(n);
  const pc = engine.pc;
  const tank = tankOf(engine);
  const cost = pulseCost(tank, mp.rank);
  loseMood(pc, cost);
  mp.spentEnergy -= loseEnergy(pc, cost);
  if (radiating?.rad === rad) radiating.spent = mp.spentEnergy;
  const line = mp.lines.shift();
  if (line) engine.pushActivity(line);
  if (!mp.moodless && (pc.mood || 0) <= 0) {
    mp.moodless = true;
    mp.client.send('radiate_mood', { moodless: true });
  }
  engine.updateHud();
  mp.last = `burst:${rad}:${n}:${Number(m.recipients) || 0}`;
  mpNote(engine, 'radianceLast', mp.last);
  // onTick 1767-1772: the next pulse would leave no energy, so it ends there.
  if ((pc.energy || 0) - cost <= 0) endRadiateLocal(engine, 'tired');
}

/** Our radiation stops here (moving, a verb, chat, tired, a street change). */
function endRadiateLocal(engine, reason) {
  if (!session || session.kind !== 'transcendental') return;
  const done = session;
  session = null;
  done.stopMusic?.();
  destroyMeditationFx(engine);
  mp.awaitDone = done.rad;
  mp.rad = '';
  state = { ...state, cooldownUntil: Math.max(state.cooldownUntil, Date.now() + RADIATE_COOLDOWN_SECONDS * 1000) };
  if (mp.client && reason !== 'server') mp.client.send('radiate_stop', { why: STOP_WHY[reason] || 'stopped' });
  engine.save();
  publish(engine, true);
}

/**
 * endTranscendentalRadiationNew 1152-1311: the radiator's bonus, line and counters. owed: the server's
 * owed copy (an oid this save has not applied: js/owed-book.js), which also ends a radiation this page
 * did not start or no longer remembers (a reload, a second browser).
 */
function onRadiateDone(engine, m, owed = false) {
  const rad = radId(m.rad);
  const mine = rad && (rad === mp.rad || rad === mp.awaitDone);
  if (!rad || (!mine && !owed)) return;
  if (session?.rad === rad) endRadiateLocal(engine, 'server');
  mp.awaitDone = '';
  const kept = radiating?.rad === rad ? radiating : null;
  if (!mine) {
    // What the page that ran it knew, from the save (else a pulse took some energy if one landed).
    mp.rank = kept?.rank || mp.rank || mp.status?.rank || 1;
    mp.spentEnergy = kept ? kept.spent : (Number(m.pulses) > 0 ? -1 : 0);
  }
  if (radiating?.rad === rad) radiating = null;
  const pc = engine.pc;
  const tank = tankOf(engine);
  const out = radiatorEnd(m, {
    rank: mp.rank,
    tank,
    mood: pc.mood,
    upgrades: upgrades(engine),
    spentEnergy: mp.spentEnergy,
    bonusAmount: bonusAmountFor(mp.rank),
    rng: rng(engine),
  });
  let energyGot = 0;
  if (out.energyBonus > 0) energyGot = gainMetabolic(pc, 'energy', out.energyBonus);
  // stats_add_xp(n, false): the mood bonus; the card's iMG first (1225), then the full bonus (1243).
  const imgBonus = out.imgBonus ? moodScaledXp(pc, out.imgBonus) : 0;
  const img = out.img ? moodScaledXp(pc, out.img) : 0;
  if (img + imgBonus) {
    pc.imagination = (pc.imagination || 0) + img + imgBonus;
    pc.xp = (pc.xp || 0) + img + imgBonus;
  }
  if (m.why === 'alone') engine.pushActivity(RADIANCE_TEXT.alone);
  engine.pushActivity(radiatorLine({ energy: mp.spentEnergy + energyGot, img, imgBonus, reached: Number(m.recipients) > 0 }, rng(engine)));
  const seconds = Math.max(0, Math.floor(Number(m.seconds) || 0));
  const prevSeconds = state.totalSeconds;
  state = {
    ...state,
    totalSeconds: state.totalSeconds + seconds,
    sessions: state.sessions + 1,
    fullSessions: state.fullSessions + (m.full ? 1 : 0),
    cooldownUntil: Math.max(state.cooldownUntil, Date.now() + RADIATE_COOLDOWN_SECONDS * 1000),
  };
  // quests_inc_counter('meditation_time') and the focusing_orb:meditation_time badge (1294-1296).
  if (seconds > 0) engine.achievement('meditation_seconds', seconds);
  const minutes = Math.floor(state.totalSeconds / 60) - Math.floor(prevSeconds / 60);
  if (minutes > 0) engine.achievement('focusing_orb:meditation_time', minutes);
  for (const flag of Array.isArray(m.flags) ? m.flags : []) {
    if (flag !== 'transcendence_5players') continue;
    engine.questFlag?.(flag);
    engine.achievement(flag, 1);
  }
  if (mp.peak > 0) engine.achievement('meditated_together', mp.peak);
  mp.peak = 0;
  const player = engine.player;
  const parts = [];
  if (energyGot) parts.push(`+${energyGot} energy`);
  if (img + imgBonus) parts.push(`+${img + imgBonus} iMG`);
  if (player && parts.length) engine.floatText(player.x, player.y - avatarHeight(engine) - 20, parts.join('  '), m.full ? 0xd6f5ff : 0xf0e6d0);
  if (m.maxRelax && player) showMaxRelax(engine);
  mp.last = `done:${rad}:${m.why}:${seconds}s:${m.full ? 'full' : 'part'}:p${Number(m.pulses) || 0}:r${Number(m.recipients) || 0}:e${energyGot}:i${img}${imgBonus ? `:hw${imgBonus}` : ''}`;
  mpNote(engine, 'radianceLast', mp.last);
  engine.setData('meditationLast', `radiate:${m.why}:${seconds}s:e${energyGot}:m0:i${img}:${m.full ? 'full' : 'part'}`);
  engine.updateHud();
  engine.save();
  publish(engine, true);
}

function gotFor(rad, m) {
  let rec = mp.got.get(rad);
  if (!rec) {
    rec = { name: cleanName(m?.from?.name), energy: 0, mood: 0, seen: new Set() };
    mp.got.set(rad, rec);
  }
  return rec;
}

function onRadiateFelt(engine, m) {
  const rad = radId(m.rad);
  if (!rad || mp.got.has(rad)) return;
  const rec = gotFor(rad, m);
  engine.pushActivity(RADIANCE_TEXT.felt(rec.name));
}

/** onTRUpdatePlayers 1843-1880 for this receiver: its own tank, the radiator's rank, once per pulse. */
function onRadiatePulse(engine, m) {
  const key = pulseKey(m.rad, m.n);
  if (!key) return;
  const rad = radId(m.rad);
  const rec = gotFor(rad, m);
  const n = Math.floor(Number(m.n));
  if (rec.seen.has(n)) return;
  rec.seen.add(n);
  const pc = engine.pc;
  const tank = tankOf(engine);
  const gain = pulseGain(tank, Math.max(1, Math.min(3, Number(m.rank) || 1)));
  let mood = 0;
  let energy = 0;
  if (m.mood && gain > 0) mood = gainMetabolic(pc, 'mood', gain);
  if (gain > 0 && !hasZen(state, dayKey(), tank)) energy = gainMetabolic(pc, 'energy', gain);
  rec.energy += energy;
  rec.mood += mood;
  const player = engine.player;
  const parts = [];
  if (mood) parts.push(`+${mood} mood`);
  if (energy) parts.push(`+${energy} energy`);
  if (player && parts.length) engine.floatText(player.x, player.y - avatarHeight(engine) - 20, parts.join('  '), 0xe9e2ff);
  mpNote(engine, 'radianceGot', `${key}:e${rec.energy}:m${rec.mood}`);
  engine.updateHud();
}

function onRadiateEnded(engine, m) {
  const rad = radId(m.rad);
  if (!rad) return;
  const rec = mp.got.get(rad);
  if (!rec) return;
  mp.got.delete(rad);
  const name = cleanName(m?.from?.name) || rec.name;
  engine.pushActivity(m.complete ? RADIANCE_TEXT.transcended(name, rec.energy, rec.mood) : RADIANCE_TEXT.somewhat(name, rec.energy, rec.mood));
  mpNote(engine, 'radianceGot', `ended:${rad}:${m.complete ? 'full' : 'part'}:e${rec.energy}:m${rec.mood}`);
  engine.save();
}

/** Tell the street a standing or focused meditation began or ended. */
function mpMeditating(engine, kind, done = null) {
  if (!mpOn(engine) || kind === 'transcendental') return;
  if (kind) {
    mp.peak = 0;
    mp.client.send('meditate_start', { kind });
    return;
  }
  if (done?.kind === 'transcendental') return;
  mp.client.send('meditate_stop');
  if (mp.peak > 0) engine.achievement('meditated_together', mp.peak);
  mp.peak = 0;
}

/** players/player.js:1857-1863: your own chat line breaks a meditation, unless Mantra Meditation. */
function chatSaid(engine) {
  if (!session || !chatInterrupts(upgrades(engine))) return;
  end(engine, 'chat');
}

/** The orb bubble over other players who meditate (pc_overlay bubble, focusing_orb.js:2091-2104). */
function mpTick(engine, now) {
  if (!mpOn(engine)) return;
  if (mp.pending && now - mp.pending > START_WAIT_MS) mp.pending = 0;
  const remotes = globalThis.groddleRealtime?.remotes;
  for (const [id, sprite] of [...mp.bubbles]) {
    const root = remotes?.get?.(id)?.root;
    if (!mp.meditators.has(id) || !root || root.destroyed) {
      sprite.parent?.removeChild(sprite);
      sprite.destroy();
      mp.bubbles.delete(id);
    }
  }
  if (!mp.meditators.size || !engine.fxLayer || !engine.PIXI) return;
  for (const id of mp.meditators.keys()) {
    const root = remotes?.get?.(id)?.root;
    if (!root || root.destroyed) continue;
    let sprite = mp.bubbles.get(id);
    if (!sprite) {
      const { PIXI } = engine;
      sprite = new PIXI.AnimatedSprite(orbTextures(engine));
      sprite.anchor.set(0.5);
      sprite.width = BUBBLE_SIZE;
      sprite.height = BUBBLE_SIZE;
      sprite.animationSpeed = 0.42;
      sprite.zIndex = 40;
      sprite.play();
      engine.fxLayer.addChild(sprite);
      mp.bubbles.set(id, sprite);
    }
    sprite.position.set(root.x, root.y + BUBBLE_DY + Math.sin(now / 900 + id) * 3);
  }
}

function clearBubbles() {
  for (const sprite of mp.bubbles.values()) {
    sprite.parent?.removeChild(sprite);
    sprite.destroy();
  }
  mp.bubbles.clear();
  mp.meditators.clear();
}

export const meditationFeature = {
  id: MEDITATION_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    ensureItem(ORB_CLASS, {
      label: ORB_ITEM.label,
      desc: ORB_ITEM.desc,
      isTool: true,
      baseCost: ORB_ITEM.baseCost,
      stackMax: ORB_ITEM.stackMax,
    });
    window.addEventListener('keydown', onKeyDown);
    // TOUCH: the phone's Jump button lifts the same way Space does.
    window.addEventListener(TOUCH_JUMP_EVENT, liftInAir);
    publish(engine, true);
  },

  save() {
    // #856: the old record goes once its run has carried over (or none under the old rule is active).
    const qs = engineRef?.questState;
    if (legacyStation && qs && !legacyStationPending(qs)) legacyStation = null;
    const out = legacyStation ? { ...state, station: legacyStation } : { ...state };
    if (radiating) out.radiating = { ...radiating };
    return out;
  },

  restore(slice) {
    state = normalizeMeditationState(slice || {});
    const r = slice?.radiating;
    radiating = r && radId(r.rad) ? { rad: radId(r.rad), rank: Math.max(1, Math.min(3, Number(r.rank) || 1)), spent: Math.min(0, Number(r.spent) || 0) } : null;
    const old = slice?.station;
    legacyStation = old && typeof old === 'object' ? { ...old } : null;
  },

  onStreetEnter(street, engine) {
    demoSetup(engine);
    publish(engine, true);
  },

  /**
   * The clock window's meditation row (js/daily-limits.js; DateTimeDialog.as 250-257): the energy
   * gained by meditation this game day (inc_stats.js meditation_today), its top (get_meditation_bonus
   * x the tank) and whether that top applies (MEDITATION_DAILY_LIMIT: gone since 2012-10-31).
   */
  meditationToday(engine) {
    const day = rollMeditationDay(state, dayKey());
    return { value: Math.floor(day.energyToday), max: dailyEnergyLimit(tankOf(engine), upgrades(engine)), limited: MEDITATION_DAILY_LIMIT };
  },

  /**
   * #856: the retired Meditation Station practice record, for the one carry-over of a run under the old
   * rule (quest-offers-feature). Dropped once no such run is active.
   */
  meditationStationLegacy(engine) {
    const qs = (engine || engineRef)?.questState;
    if (legacyStation && qs && !legacyStationPending(qs)) legacyStation = null;
    return legacyStation;
  },

  /** A quest offer would break the meditation; wait until it ends. */
  holdQuestOffers() {
    return session ? true : null;
  },

  /** Teleporting or walking off the street interrupts, like any other action. */
  onStreetClear(engine) {
    if (session) end(engine || engineRef, 'street');
    if (togetherSign) drawTogetherSign(engine || engineRef);
    destroyLevitationFx();
    clearBubbles();
  },

  onNewDay() {
    state = rollMeditationDay(state, dayKey());
  },

  physics(engine) {
    return isLevitating(state, Date.now()) ? levitationPhysics(engine || engineRef) : null;
  },

  onTick(dtMs, now, engine) {
    if (!engine.started || !engine.player) return;
    // #1684 (Austin 2026-12-21): a phone's screen stays on while a meditation runs (js/screen-wake.js); every way a
    // session ends clears `session`, so this one check lets go of it too.
    if (Boolean(session) !== wakeHeld) {
      wakeHeld = Boolean(session);
      if (wakeHeld) screenWake.hold('meditation');
      else screenWake.release('meditation');
    }
    if (autoplayAt && now >= autoplayAt && !engine.busy()) {
      autoplayAt = 0;
      const verb = engine.param('meditateautoplay');
      if (verb === 'levitate') levitate(engine);
      else begin(engine, ['focus_energy', 'focus_mood'].includes(verb) ? verb : 'meditate');
    }
    if (session) {
      const player = engine.player;
      const moved = Math.abs(player.x - session.x) > 6 || Math.abs(player.vx) > 0.8 || player.vy < -1;
      // players/player.js: any action other than the meditation verbs interrupts.
      if (moved || engine.acting()) {
        end(engine, 'interrupted');
      } else {
        const elapsed = now - session.startedAt;
        const tick = Math.floor(elapsed / 1000);
        if (session.kind === 'transcendental') {
          // The server's ticks pulse and end it (radiate_done); the orb says nothing (onTick 1745).
          session.ticks = tick;
          if (elapsed >= session.durationMs + RADIATE_LOST_MS) endRadiateLocal(engine, 'timer');
          else drawMeditationFx(engine, now);
        } else {
          while (session.ticks < tick) {
            session.ticks += 1;
            const line = meditationChatter(session.ticks, rng(engine));
            if (line) engine.pushActivity(line);
          }
          // The source timer fires exactly at the rolled duration.
          if (elapsed >= session.durationMs) end(engine, 'timer', session.startedAt + session.durationMs);
          else drawMeditationFx(engine, now);
        }
      }
    }
    if (session || togetherSign) drawTogetherSign(engine);
    if (state.levitateUntil) {
      // QA: &meditatelevhold=1 keeps the buff up (headless frames are slow).
      if (engine.param('meditatelevhold') === '1') state.levitateUntil = Math.max(state.levitateUntil, now + 1000);
      if (now >= state.levitateUntil) {
        state = endLevitation(state, now);
        destroyLevitationFx();
        engine.pushActivity('Your levitation fades.');
        engine.save();
        publish(engine, true);
      } else {
        drawLevitationFx(engine, now);
      }
    }
    mpTick(engine, now);
    publish(engine);
  },

  /**
   * #814 (Austin 2026-11-29: "end"): game.js's playerActed signal. players/player.js 1832-1883
   * ended meditation on any player message but the meditation verbs (meditation_ok_verbs: meditate,
   * focus_energy, focus_mood, radiate), opening an item's menu included; it ends here the same way,
   * reward and all (end 'interrupted', as cancelAnyMeditation did). Stop is the orb's own end.
   * Ours (I1256, Austin 2026-12-30): a Musicblock's tune is the one exception, tunes only. Its costs and rewards
   * are as ever, and opening its card in the pack was never an act (game.js playerActed).
   */
  onPlayerActed(act, engine) {
    if (!session || playsTune(act)) return;
    if (act?.classTsid === ORB_CLASS && MEDITATION_OK_VERBS.has(act.verbId)) return;
    end(engine, 'interrupted');
  },

  packVerbs(classTsid, engine) {
    if (classTsid !== ORB_CLASS) return null;
    if (session) {
      return [{ id: 'stop', label: 'Stop meditating', enabled: true, tooltip: 'Moving also stops it', primary: true }];
    }
    return listOrbVerbs(state, verbCtx(engine)).map((verb) => mpVerb(engine, {
      id: verb.id,
      label: verb.label,
      enabled: verb.enabled,
      reason: verb.reason,
      tooltip: verb.tooltip,
      primary: verb.id === 'meditate',
    }));
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid !== ORB_CLASS) return false;
    if (verbId === 'stop') end(engine, 'stopped');
    else if (verbId === 'levitate') levitate(engine);
    else if (verbId === 'radiate') {
      if (mpOn(engine)) radiateMp(engine);
      else engine.toast(MEDITATION_TEXT.radiateAlone);
    }
    else begin(engine, verbId);
    return true;
  },

  /** QA / tests. */
  _state() {
    return state;
  },
  _session() {
    return session;
  },
  /** QA / tests: the multiplayer half, and a fresh one. */
  _mp() {
    return mp;
  },
  _mpReset() {
    clearBubbles();
    mp = freshMp();
    session = null;
  },
};
