#!/usr/bin/env node
/**
 * More of Tiny Speck's overlay animations (glitch-overlays/*.fla, CC0, HEAD
 * 72aecf9), for register rows G372-G396: the skill-package pictures (pet,
 * nibble, squeeze, milk, massage, trant harvest and pet, scoop, revive), the
 * show_rainbow arcs the remake did not have, the race countdown, the game
 * logos and the rest. public/js/overlays.js plays them.
 *
 * The overlay sources are XFL authoring files (zipped .fla, CS5.5), not SWFs,
 * so FFDec cannot read them; tools/overlay-art/xfl-svg.mjs draws each frame
 * as SVG (the reader tools/overlay-art/build.mjs uses for the first 27
 * overlays) and Chrome rasterises it. Per overlay the frames are drawn at
 * `scale` (stage px to sheet px: 2 for the small 1:1 skill pictures, 1.25
 * for the 400 px rainbows over their 330 px stage, as overlay-art does),
 * identical frames are kept once, and the cells are packed in one WebP
 * sheet. Each sheet's bytes and sha256 and each FLA's sha1 are recorded in
 * public/assets/sprites/overlays/overlays-more.json (the same row shape as
 * overlays.json, so overlay-art.js's cellRect / standPlacement read it).
 *
 * G441 (G446: every rainbow here): a config with `vector: true` also keeps its frames as SVG
 * (<key>.frames.json, the same SVG the sheet is rasterised from, at 1:1 over
 * the box, identical frames once, outlines and gradient ramps shared as in
 * overlay-art's shareFrames). The sheet is drawn 1.25 texels per stage px,
 * for a 1x screen; on a dense one (a Retina window draws the 400 px rainbow
 * at about 4 device px per stage px) js/overlays.js draws these frames at the
 * screen's own density instead.
 *
 * G765: a config with `pages: true` (the Glitchmas Cracker, 110 cells of 769 x 394) splits a sheet
 * taller than PAGE_MAX into pages of whole rows, <key>-1.webp, <key>-2.webp ... (the row's `pages`
 * and `pageRows`; js/overlay-art.js cellRect says which page a cell is on): many Android GPUs take
 * textures up to 4096 px on a side and draw a bigger one black (#326).
 *
 * I1109: a config with `track: true` (Esquibeth's walks) keeps one small cell cut close round the figure and
 * where it sits in each frame (the row's `track`, stage px; js/overlays.js playOverlay moves the cell there), and
 * `clips` names stretches of the timeline as states that play once.
 *
 * Usage: node tools/overlays/build.mjs [key...]   (all by default; needs Chrome)
 *        node tools/overlays/build.mjs --vector [key...]   (only the SVG frames, from the built box; no Chrome)
 *        node tools/overlays/build.mjs --check    (the manifest matches the FLAs and the files)
 * PLAYWRIGHT_CORE may name a playwright-core build (the repo's playwright
 * otherwise). The FLA is data: it is only inflated and parsed, nothing runs.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { frameSvg, loadFla } from '../overlay-art/xfl-svg.mjs';
import { readZip } from '../avatar-compositor/xfl.mjs';
import { framePlan, scrub, vectorFrames, writeVectorFrames } from '../overlay-art/build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const spike = join(here, '../..');
const audit = join(spike, '..');
export const OUT_DIR = join(spike, 'public/assets/sprites/overlays');
export const MANIFEST = join(OUT_DIR, 'overlays-more.json');
const fla = (k) => `glitch-overlays/${k}.fla`;
/** Longest side of a paged sheet's page (G765: a small GPU's texture limit). */
export const PAGE_MAX = 4096;
const small = (k, extra = {}) => ({ fla: fla(k), scale: 2, step: 1, webp: 0.85, ...extra });
// The skill-package pictures (pig_pet, trant_harvest and the rest) fade their one
// clip in and out with a CS4 motion object (motionObjectXML Alpha_Amount 0, 100 at
// frame 6, 100 at 13, 0 at 19), which the classic-tween reader does not follow:
// a config with motionAlpha: true applies that curve. Each is the verb's word (pet,
// milk, squeeze ...). The actor never sees it: the client draws its word progress
// bar instead whenever the announcement has word_progress (InLocationAnnouncementOverlay.as
// 441-442), which every one of those calls sends. Everyone else on the street sees it
// in a 40 px thought bubble over the actor (inc_skill_packages.js 294-314, G892:
// js/skill-bubbles.js), so those are built, small.
const word = (k, extra = {}) => small(k, { motionAlpha: true, ...extra });
// G441/G446: every 400 px rainbow also keeps its frames as SVG (vector), drawn sharp on dense screens.
const rainbow = (k, extra = {}) => ({ fla: fla(k), scale: 1.25, step: 1, webp: 0.8, vector: true, ...extra });
/** letter_A_overlay ... letter_Z_overlay and letter_heart_overlay (glitch-overlays). */
export const LETTER_KEYS = Object.freeze([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => `letter_${c}_overlay`).concat('letter_heart_overlay'));

/**
 * Where each is shown lives with the player (public/js/overlays.js
 * OVERLAY_USES); here only how it is drawn.
 */
export const OVERLAYS = Object.freeze({
  // G383 inc_trading.js 188-205: the 70 px bubble over a trading player.
  trading: small('trading', { vector: true }),
  // G374-G376, G373, G432 show_rainbow (players/player.js 3014-3029): 400 x 400 over the 330 x 200 stage.
  rainbow_100coinstoday: rainbow('rainbow_100coinstoday'),
  rainbow_150coinstoday: rainbow('rainbow_150coinstoday'),
  // I1110: "max quoins today!", for the days' limits the two above do not name (js/overlays.js quoinLimitRainbow).
  rainbow_maxQuoinsToday: rainbow('rainbow_maxQuoinsToday', { webp: 0.7 }),
  rainbow_maxrelax: rainbow('rainbow_maxrelax'),
  rainbow_superharvest: rainbow('rainbow_superharvest'),
  rainbow_spindoctor: rainbow('rainbow_spindoctor'),
  rainbow_superdonation: rainbow('rainbow_superdonation'),
  rainbow_randomkindness: rainbow('rainbow_randomkindness'),
  rainbow_goodjob: rainbow('rainbow_goodjob'),
  charades_gameover: rainbow('charades_gameover'),
  // W265: unwired Tiny Speck CC0 overlays (emo_bear_hug, firefly_jar_plus_one, rook_fly_up, sonic_boom, rook_familiar, machine pop-outs).
  emo_bear_hug: { fla: fla('emo_bear_hug'), scale: 1.5, step: 1, webp: 0.85, vector: true },
  firefly_jar_plus_one: small('firefly_jar_plus_one', { vector: true }),
  rook_fly_up: { fla: fla('rook_fly_up'), scale: 0.5, step: 2, webp: 0.8, pages: true },
  sonic_boom: { fla: fla('sonic_boom'), scale: 0.5, step: 1, webp: 0.85, states: { symbol: 'wingBeatAttack', labels: ['empty', 'attack'] }, vector: true },
  rook_familiar: { fla: fla('rook_familiar'), scale: 1.5, step: 1, webp: 0.85, states: { symbol: 'head', labels: ['idle', 'hit', 'mocking', 'stunned', 'dead'] }, vector: true },
  blockmaker_brick: { fla: fla('blockmakerBrick__2'), scale: 1.5, step: 1, webp: 0.85 },
  blockmaker_earth_a_block: { fla: fla('blockmakerEarthBlockA'), scale: 1.5, step: 1, webp: 0.85 },
  blockmaker_earth_aa_block: { fla: fla('blockmakerEarthBlockAA'), scale: 1.5, step: 1, webp: 0.85 },
  blockmaker_earth_aaa_block: { fla: fla('blockmakerEarthBlockAAA'), scale: 1.5, step: 1, webp: 0.85 },
  fuelmaker_fuel_cell: { fla: fla('fuelmakerFuelCell__2'), scale: 1.5, step: 1, webp: 0.85 },
  // G394: 350 px over the 362 x 199 stage; the one main frame holds the 106-frame 321go clip (stop()).
  '321_countdown': { fla: fla('321_countdown'), scale: 1.5, step: 1, webp: 0.85, vector: true },
  // G373 fox_bait.js 127-138: 150 x 150.
  fox_bait_ignite: { fla: fla('fox_bait_ignite'), scale: 1.5, step: 1, webp: 0.85, vector: true },
  // G372 dust_trap.js organelleOverlay 214-233.
  vacuoles: small('vacuoles'),
  endoplasmic_reticulum: small('endoplasmic_reticulum'),
  super_old_mitochondrial_dna: small('super_old_mitochondrial_dna'),
  golgi_apparatus: small('golgi_apparatus'),
  // G377: the feathers clip plays once (stop()); the dice and the 12-sided die have states.
  rook_feathers_falling: { fla: fla('rook_feathers_falling'), scale: 1, step: 1, webp: 0.85, vector: true },
  dice_overlay: small('dice_overlay', { scale: 1.5, vector: true, states: { symbol: 'diceOverlay', labels: ['spin', 'roll1', 'roll2', 'roll3', 'roll4', 'roll5', 'roll6'] } }),
  twelve_sided_die: small('twelve_sided_die', {
    scale: 1.5,
    vector: true,
    states: { symbol: 'twelveSidedDie', labels: ['spin', 'roll_alph', 'roll_cosma', 'roll_friendly', 'roll_grendaline', 'roll_humbaba', 'roll_lem', 'roll_mab', 'roll_pot', 'roll_spriggan', 'roll_ti', 'roll_zille', 'roll_rook'] },
  }),
  // G378: the slather (npc_shrine_grendaline.js 496-529, shrines.js showSplatterOverlayFinish 840-872), 1:1 over the 168 x 217 stage.
  musicblock_notes: small('musicblock_notes', { vector: true }),
  jellisac_splatter_on_shrine: { fla: fla('jellisac_splatter_on_shrine'), scale: 1.5, step: 1, webp: 0.85 },
  // G379.
  petrified_rock_open_overlay: { fla: fla('petrified_rock_open_overlay'), scale: 1.5, step: 1, webp: 0.85, vector: true },
  // G380: 300 px over the ~200 px stages.
  target_effect_powder_extreme: { fla: fla('target_effect_powder_extreme'), scale: 1.5, step: 1, webp: 0.85, vector: true },
  target_effect_powder_mild: { fla: fla('target_effect_powder_mild'), scale: 1.5, step: 1, webp: 0.85, vector: true },
  // G381: waiting loops, grab plays into pull.
  // G765: 22 rows of 394 px, in pages of 10 rows (a pc_overlay drawn by Pixi on phones: the sheet must fit 4096).
  glitchmas_cracker: { fla: fla('glitchmas_cracker'), scale: 1, step: 1, webp: 0.85, states: { symbol: 'glitchmasCracker', labels: ['waiting', 'grab'] }, vector: true, pages: true },
  // G382: click_to_prime is the clickable prompt to prime (shrines.js showPrimeOverlay 750-783), the same stage as click_to_donate.
  click_to_prime: { fla: fla('click_to_prime'), scale: 1.5, step: 1, webp: 0.85 },
  click_to_donate: { fla: fla('click_to_donate'), scale: 1.5, step: 1, webp: 0.85 },
  shrine_power_up: { fla: fla('shrine_power_up'), scale: 1, step: 1, webp: 0.85, states: { symbol: 'shrinePowerUp', labels: ['charge', 'ready', 'off'] }, vector: true },
  // G391: the Hell Hole hint arrow (75 px over the 140 px stage).
  right_arrow: { fla: fla('right_arrow'), scale: 1, step: 1, webp: 0.85, vector: true },
  // G389.
  phantom_glitch: { fla: fla('phantom_glitch'), scale: 1.25, step: 1, webp: 0.85, vector: true },
  // G390: charge, ready, off.
  avatar_power_up: { fla: fla('avatar_power_up'), scale: 1.5, step: 1, webp: 0.85, states: { symbol: 'avatarPowerUp', labels: ['charge', 'ready', 'off'] }, vector: true },
  // G379 sparkle_powder.js 330-337: a window_overlay at 150% over the 1000 x 700 stage.
  overlay_sparkle_powder: { fla: fla('overlay_sparkle_powder'), scale: 0.5, step: 1, webp: 0.8, vector: true },
  // G392 (SHARP batch 2, 2026-11-02: its 2x sheet would be magnified 1.26 on a Retina window).
  tower_sign_scaffolding_overlay: small('tower_sign_scaffolding_overlay', { vector: true }),
  // G393: the new player's skill cards (one frame each; art only, the flow is Austin's call). The
  // three house cards draw their houses with overlay / screen blend modes the reader does not do.
  newxpchooseskill_animalkinship_overlay: small('newxpchooseskill_animalkinship_overlay', { webp: 0.9 }),
  newxpchooseskill_ezcooking_overlay: small('newxpchooseskill_ezcooking_overlay', { webp: 0.9 }),
  newxpchooseskill_lightgreenthumb_overlay: small('newxpchooseskill_lightgreenthumb_overlay', { webp: 0.9 }),
  // G387: Camera Mode's eyeballing bubble (main.js doCameraModeStarted 6853-6868: 50 x 50 over the 50 x 27 stage)
  // and the Crown Game Teleporter's pay-50 overlay (game_teleporter.js onConversation 211-230: 300 wide).
  // The pupils wander on CS4 motion objects in 180-frame clips (eyeball1, eyeball2) under a one-frame main.
  eyeballing: small('eyeballing', { vector: true, frames: 180, prepare: expandMotionObjects }),
  game_teleporter_overlay: { fla: fla('game_teleporter_overlay'), scale: 1.25, step: 1, webp: 0.8, vector: true },
  // G398: the subway car's two windows (inc_transit.js transit_start_subway_windows 426-460: 275 x 161, 1:1).
  // inc_data_overlays.js 39 names 1296275255_7402.swf (not archived); subway_window_overlay.fla is the CC0 overlay of that name.
  subway_window: { fla: fla('subway_window_overlay'), scale: 1.5, step: 1, webp: 0.85 },
  // G892: the skill-package words other players see over the actor (40 px bubble; rooked_revive 75,
  // include/rook.js 128 bubble_width). jellisac_scoop has no motion object: its own tweens fade it in and out.
  butterfly_milk: word('butterfly_milk'),
  butterfly_massage: word('butterfly_massage'),
  pig_pet: word('pig_pet'),
  pig_nibble: word('pig_nibble'),
  chicken_squeeze: word('chicken_squeeze'),
  trant_pet: word('trant_pet'),
  trant_harvest: word('trant_harvest'),
  rooked_revive: word('rooked_revive'),
  jellisac_scoop: small('jellisac_scoop'),
  // G892: the "..." over a Glitch typing a Local line (main.js doLocalChatStart 1680-1694: pc_overlay
  // typing_in_location_overlay, 40 x 40, delta_y -130, no bubble, 5 s, to everyone else). inc_data_overlays.js
  // 187 names 2012-09-19/1348101063_7598.swf (not archived); Elip_while_typing.fla is its source: its one
  // main frame includes "typing_in_location_overlay.as", and its elip symbol was last saved at 1348100477,
  // ten minutes before that file. The 25 x 7 stage fitted to 40 px: drawn at 4x, with SVG frames.
  typing_in_location_overlay: { fla: fla('Elip_while_typing'), scale: 4, step: 1, webp: 0.9, vector: true },
  // G395: the games' opening logos (one frame), drawn like the winner splashes.
  race_logo: { fla: fla('race_logo'), scale: 1.5, step: 1, webp: 0.9 },
  grabemgood_logo: { fla: fla('grabemgood_logo'), scale: 1.5, step: 1, webp: 0.9 },
  thegreathoghaul_logo: { fla: fla('thegreathoghaul_logo'), scale: 1.5, step: 1, webp: 0.9 },
  game_of_crowns_logo: { fla: fla('game_of_crowns_logo'), scale: 1.5, step: 1, webp: 0.9 },
  // G396.
  crown_game_indicator_you: small('crown_game_indicator_you', { webp: 0.9, vector: true }),
  crown_game_indicator_someone_else: small('crown_game_indicator_someone_else', { webp: 0.9, vector: true }),
  game_of_crowns_throbber: small('game_of_crowns_throbber', { vector: true }),
  // G397: Math Mayhem's end (players/inc_games.js games_end_math_mayhem 1065-1147): the winner's
  // picture 500 wide, the other 330, the two buttons 150 (drawn at 1.5x for the 500 px picture).
  crown_game_winner_you: { fla: fla('crown_game_winner_you'), scale: 1.5, step: 1, webp: 0.85, vector: true },
  crown_game_winner_someone_else: { fla: fla('crown_game_winner_someone_else'), scale: 1.5, step: 1, webp: 0.85, vector: true },
  button_play_again: small('button_play_again', { webp: 0.9 }),
  button_leave_game: small('button_leave_game', { webp: 0.9 }),
  // I1109: The Last Pilgrimage of Esquibeth's own overlays (js/quest-rooms/esquibeth.js OWN_OVERLAYS). The two walks
  // are cut close round her on every second frame (`track`): 87 cells of about 200 px for a 587 x 562 stage. The note
  // discs are the playback overlay's own, 8 frames each: note1 E, note2 G, note3 D, then our note 4 (C) and 5 (low A).
  // The sound overlay's words are the page's (the reader draws no text): only its icons are drawn.
  esquibeth_start_overlay: { fla: fla('esquibeth_start_overlay'), scale: 1, step: 2, webp: 0.75, track: true },
  Esquibeth_End_Overlay: { fla: fla('Esquibeth_End_Overlay'), scale: 0.85, step: 2, webp: 0.65, track: true },
  esquibeth_note_collect: small('esquibeth_note_collect'),
  esquibeth_playback_notes: small('npc_esquibeth_playbackABC', { prepare: noteDiscsOnly, clips: { note1: [85, 8], note2: [136, 8], note3: [154, 8], note4: [224, 8], note5: [277, 8] } }),
  turn_up_sound_overlay_2: { fla: fla('turn_up_sound_overlay_2'), scale: 3, step: 1, webp: 0.9 },
  // G678: the 27 letter indicators (A-Z and the heart, one frame each): Thornfad Layers' give_letters
  // (LCR12NU45AM12BB.xml events) and items/alphabet_sauce.js 68-118 put one over your head with
  // announce_add_indicator(..., { width: 42, height: 60 }); the client fits the art's larger side to
  // 60 px (InLocationAnnouncementOverlay.as 425). The stages are about 80 px tall, so 2.25 sheet px
  // per stage px is 3 texels for each of those 60 screen px.
  ...Object.fromEntries(LETTER_KEYS.map((k) => [k, small(k, { scale: 2.25, webp: 0.9 })])),
});

/** I1109: npc_esquibeth_playbackABC with only its three "note glows" layers: the disc at her hand on each note. */
function noteDiscsOnly(file, doc) {
  const own = doc.symbols.get('esquibeth');
  if (!own?.layers.some((L) => L.name === 'note glows')) return false;
  for (const L of own.layers) if (L.name !== 'note glows') L.frames = L.frames.map((f) => ({ ...f, els: [] }));
  for (const L of doc.main.layers) if (L.name !== 'esquibeth') L.frames = L.frames.map((f) => ({ ...f, els: [] }));
  return true;
}

/** The frames a config is drawn at: overlay-art's plan, or `clips` ({ name: [first main frame, frames] }) as states that play once. */
function planOf(cfg, doc) {
  if (!cfg.clips) return framePlan({ kind: 'sheet', ...cfg }, doc);
  const picks = [];
  const states = {};
  for (const [name, [first, frames]] of Object.entries(cfg.clips)) {
    states[name] = { from: picks.length, frames, loop: false };
    for (let i = 0; i < frames; i += 1) picks.push({ n: first + i, start: null });
  }
  return { picks, states };
}

/**
 * A main-timeline motion object's Alpha_Amount curve (CS4 motion tweens,
 * motionObjectXML): [[frame, alpha 0..1], ...] for the first layer that has
 * one, or null. Keyframe timevalue is in AnimationCore TimeScale units per
 * second; anchor "x,v" holds the value v (percent). TimeMap strength 0 is
 * linear.
 */
export function motionAlphaCurve(file, fps) {
  const doc = readZip(file).read('DOMDocument.xml').toString('utf8');
  const core = doc.match(/<AnimationCore TimeScale="(\d+)"[\s\S]*?<\/AnimationCore>/);
  if (!core) return null;
  const ts = Number(core[1]);
  const prop = core[0].match(/<Property [^>]*id="Alpha_Amount"[^>]*>((?:<Keyframe [^>]*\/>)+)<\/Property>/);
  if (!prop) return null;
  if (!/<TimeMap strength="0"/.test(core[0])) throw new Error(`${file}: an eased motion object`);
  return [...prop[1].matchAll(/<Keyframe anchor="[^,]*,([^"]+)"[^>]*timevalue="(\d+)"/g)]
    .map((m) => [Number(m[2]) * fps / ts, Number(m[1]) / 100]);
}

/** The curve's value at frame n (held before the first and after the last key). */
export function curveAt(curve, n) {
  if (n <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [f1, v1] = curve[i];
    const [f0, v0] = curve[i - 1];
    if (n <= f1) return v0 + (v1 - v0) * ((n - f0) / (f1 - f0 || 1));
  }
  return curve[curve.length - 1][1];
}

/**
 * G387: CS4 motion objects (isMotionObject frames, motionObjectXML) inside
 * symbols, which the classic-tween reader holds still: each such frame
 * becomes one-frame keys with its instance moved by the Motion_X / Motion_Y
 * curves (Keyframe anchor "x,v", timevalue in TimeScale units per second,
 * TimeMap strength 0 = linear between keys). Only position is followed:
 * eyeballing's pupils wander and nothing else moves. Returns the number of
 * frames expanded (0 when the FLA has none).
 */
export function expandMotionObjects(file, doc) {
  const zip = readZip(file);
  const fps = doc.doc.frameRate;
  let expanded = 0;
  for (const [name, tl] of doc.symbols) {
    const buf = zip.read(`LIBRARY/${name}.xml`);
    if (!buf) continue;
    const xml = buf.toString('utf8');
    const layersXml = xml.split(/<DOMLayer[\s>]/).slice(1);
    layersXml.forEach((lx, li) => {
      const layer = tl.layers[li];
      if (!layer) return;
      for (const fm of lx.matchAll(/<DOMFrame ([^>]*isMotionObject="true"[^>]*)>([\s\S]*?)<\/DOMFrame>/g)) {
        const index = Number(fm[1].match(/index="(\d+)"/)?.[1] || 0);
        const core = fm[2].match(/<AnimationCore TimeScale="(\d+)"[\s\S]*?<\/AnimationCore>/);
        if (!core) continue;
        if (!/<TimeMap strength="0"/.test(core[0])) throw new Error(`${file}: an eased motion object`);
        const ts = Number(core[1]);
        const curve = (id) => {
          const prop = core[0].match(new RegExp(`<Property [^>]*id="${id}"[^>]*>((?:<Keyframe [^>]*\\/>)+)<\\/Property>`));
          return prop ? [...prop[1].matchAll(/<Keyframe anchor="[^,]*,([^"]+)"[^>]*timevalue="(\d+)"/g)].map((m) => [Number(m[2]) * fps / ts, Number(m[1])]) : null;
        };
        const cx = curve('Motion_X');
        const cy = curve('Motion_Y');
        if (!cx && !cy) continue;
        const at = layer.frames.findIndex((f) => f.index === index);
        const fr = layer.frames[at];
        if (at < 0 || !fr) continue;
        const keys = [];
        for (let k = 0; k < fr.duration; k++) {
          const dx = cx ? curveAt(cx, k) : 0;
          const dy = cy ? curveAt(cy, k) : 0;
          keys.push({ ...fr, index: index + k, duration: 1, tween: null, label: k ? null : fr.label, acts: k ? [] : fr.acts,
            els: fr.els.map((e) => (e.k === 'inst' ? { ...e, m: [e.m[0], e.m[1], e.m[2], e.m[3], e.m[4] + dx, e.m[5] + dy] } : e)) });
        }
        layer.frames.splice(at, 1, ...keys);
        expanded += 1;
      }
    });
  }
  return expanded;
}

/** The loaded FLA with the motion object's own colour alpha lifted to 1 (the curve carries it). */
function liftMotionAlpha(doc) {
  for (const L of doc.main.layers) for (const f of L.frames) for (const e of f.els) if (e.k === 'inst' && e.ct) e.ct[3] = 1;
  return doc;
}

const withOpacity = (svg, a) => (a >= 0.999 ? svg : svg.replace(/^(<svg[^>]*>)/, `$1<g opacity="${Math.round(a * 1000) / 1000}">`).replace(/<\/svg>$/, '</g></svg>'));

const sha = (buf, alg = 'sha256') => createHash(alg).update(buf).digest('hex');
const round2 = (v) => Math.round(v * 100) / 100;

/** Width and height from a WebP's VP8X / VP8L / VP8 header. */
export function webpSize(buf) {
  if (buf.subarray(0, 4).toString('latin1') !== 'RIFF' || buf.subarray(8, 12).toString('latin1') !== 'WEBP') throw new Error('not a WebP');
  const kind = buf.subarray(12, 16).toString('latin1');
  if (kind === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
  if (kind === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)];
  }
  if (kind === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  throw new Error(`WebP ${kind}`);
}

const PAGE = `
window.drawSvg = async (src) => {
  const url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    return c;
  } finally { URL.revokeObjectURL(url); }
};
window.bbox = async (src) => {
  const c = await drawSvg(src);
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (d[(y * c.width + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
};
window.frames = [];
window.addFrame = async (src) => {
  const c = await drawSvg(src);
  const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0;
  for (let i = 0; i < data.length; i += 7) h = (h * 31 + data[i]) | 0;
  const sig = h + ':' + data.length;
  for (let k = 0; k < frames.length; k++) {
    if (frames[k].sig !== sig) continue;
    const o = frames[k].data;
    let same = true;
    for (let i = 0; i < data.length; i++) if (Math.abs(o[i] - data[i]) > 1) { same = false; break; }
    if (same) return k;
  }
  frames.push({ c, data, sig });
  return frames.length - 1;
};
window.pack = (cols, quality, pageRows = 0) => {
  const w = frames[0].c.width, h = frames[0].c.height;
  const per = pageRows > 0 ? pageRows * cols : frames.length;
  const out = [];
  for (let first = 0; first < frames.length; first += per) {
    const page = frames.slice(first, first + per);
    const s = document.createElement('canvas');
    s.width = w * Math.min(cols, page.length); s.height = h * Math.ceil(page.length / cols);
    const ctx = s.getContext('2d');
    page.forEach((f, i) => ctx.drawImage(f.c, (i % cols) * w, Math.floor(i / cols) * h));
    out.push(s.toDataURL('image/webp', quality));
  }
  frames = [];
  return out;
};
`;

async function launch() {
  const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright');
  const chrome = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
  return chromium.launch({ headless: true, executablePath: chrome || undefined, args: ['--force-color-profile=srgb', '--disable-features=MacAppCodeSignClone'] });
}

/** One overlay to a WebP sheet: its manifest row (overlays.json's sheet shape plus bytes and sha256). */
async function buildOne(page, key, cfg) {
  const file = join(audit, cfg.fla);
  const doc = scrub(loadFla(file), cfg.scrub);
  if (cfg.prepare && !cfg.prepare(file, doc)) throw new Error(`${key}: prepare changed nothing`);
  const curve = cfg.motionAlpha ? motionAlphaCurve(file, doc.doc.frameRate) : null;
  if (cfg.motionAlpha && !curve) throw new Error(`${key}: no motion object alpha`);
  if (curve) liftMotionAlpha(doc);
  const svgAt = (n, opts) => (curve ? withOpacity(frameSvg(doc, n, opts), curveAt(curve, n)) : frameSvg(doc, n, opts));
  const plan = planOf(cfg, doc);
  const pad = 300;
  const W = doc.doc.width;
  const H = doc.doc.height;
  const wide = [-pad, -pad, W + pad * 2, H + pad * 2];
  let u = null;
  const each = [];
  for (const { n, start } of plan.picks) {
    // The box: every frame at full opacity (a faded frame still covers its area).
    const b = await page.evaluate((src) => window.bbox(src), frameSvg(doc, n, { box: wide, start }));
    each.push(b);
    if (!b) continue;
    u = u ? [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.max(u[2], b[2]), Math.max(u[3], b[3])] : b;
  }
  if (!u) throw new Error(`${key}: nothing drawn`);
  let box = [u[0] - pad - 1, u[1] - pad - 1, u[2] - u[0] + 2, u[3] - u[1] + 2].map(round2);
  let track = null;
  if (cfg.track) {
    // I1109: one cell size, the widest and tallest frame's (rounded up to whole sheet px), cut round each frame where it is.
    const side = (a, b) => {
      let v = Math.max(...each.map((e) => (e ? e[b] - e[a] : 0))) + 2;
      while (Math.abs(v * cfg.scale - Math.round(v * cfg.scale)) > 1e-6) v += 1;
      return v;
    };
    box = [0, 0, side(0, 2), side(1, 3)];
    let last = [0, 0];
    track = each.map((e) => { last = e ? [e[0] - pad - 1, e[1] - pad - 1] : last; return last; });
  }
  const order = [];
  for (const [i, { n, start }] of plan.picks.entries()) order.push(await page.evaluate((src) => window.addFrame(src), svgAt(n, { box: track ? [track[i][0], track[i][1], box[2], box[3]] : box, scale: cfg.scale, start })));
  const unique = Math.max(...order) + 1;
  const cellW = Math.ceil(box[2] * cfg.scale);
  const cellH = Math.ceil(box[3] * cfg.scale);
  const cols = Math.max(1, Math.min(unique, Math.floor(4096 / cellW)));
  if (Math.ceil(unique / cols) * cellH > 16383) throw new Error(`${key}: sheet too tall for WebP (box ${box.join(",")}, ${unique} cells)`);
  const pageRows = cfg.pages && Math.ceil(unique / cols) * cellH > PAGE_MAX ? Math.floor(PAGE_MAX / cellH) : 0;
  const dataUrls = await page.evaluate(([c, q, r]) => window.pack(c, q, r), [cols, cfg.webp, pageRows]);
  const suffix = cfg.scale === 1 ? '.webp' : `@${cfg.scale}x.webp`;
  const pages = dataUrls.map((dataUrl, i) => {
    const out = `${key}${pageRows ? `-${i + 1}` : ''}${suffix}`;
    const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
    if (buf.subarray(8, 12).toString('latin1') !== 'WEBP') throw new Error(`${key}: Chrome did not write a WebP`);
    writeFileSync(join(OUT_DIR, out), buf);
    return { file: out, bytes: buf.length, sha256: sha(buf) };
  });
  const out = pages[0].file;
  const bytes = pages.reduce((n, p) => n + p.bytes, 0);
  console.log(`${key}: ${plan.picks.length} frames (${unique} unique), cell ${cellW}x${cellH}, ${cols} cols${pageRows ? `, ${pages.length} pages of ${pageRows} rows` : ''}, ${(bytes / 1024).toFixed(0)} KB`);
  return {
    kind: 'sheet',
    src: cfg.fla,
    fla: sha(readFileSync(file), 'sha1'),
    fps: doc.doc.frameRate / cfg.step,
    frames: plan.picks.length,
    stage: [W, H],
    box,
    ...(plan.states ? { states: plan.states } : {}),
    ...(track ? { track } : {}),
    ...(curve ? { motionAlpha: curve.map(([f, v]) => [round2(f), round2(v)]) } : {}),
    file: out,
    scale: cfg.scale,
    cell: [cellW, cellH],
    cols,
    order,
    bytes: pages[0].bytes,
    sha256: pages[0].sha256,
    ...(pageRows ? { pageRows, pages } : {}),
  };
}

/** Write <key>.frames.json beside the sheet; returns the row's `vector` entry. */
const buildVector = (key, cfg, row) => writeVectorFrames(OUT_DIR, key, cfg, row);

function writeManifest(manifest) {
  const sorted = Object.fromEntries(Object.keys(manifest).sort().map((k) => [k, manifest[k]]));
  const text = JSON.stringify(sorted, (k, v) => (Array.isArray(v) && v.every((x) => typeof x === 'number') ? `[${v.join(', ')}]` : v), 1).replace(/"\[([^"]*)\]"/g, '[$1]');
  writeFileSync(MANIFEST, `${text}\n`);
}

async function build(keys) {
  mkdirSync(OUT_DIR, { recursive: true });
  const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><body></body>');
    await page.addScriptTag({ content: PAGE });
    for (const key of keys) {
      if (!OVERLAYS[key]) throw new Error(`unknown overlay ${key}`);
      manifest[key] = await buildOne(page, key, OVERLAYS[key]);
      if (OVERLAYS[key].vector) manifest[key].vector = buildVector(key, OVERLAYS[key], manifest[key]);
      writeManifest(manifest);
    }
  } finally {
    await browser.close();
  }
  for (const k of Object.keys(manifest)) if (!OVERLAYS[k]) delete manifest[k];
  writeManifest(manifest);
}

/** --vector: only the SVG frames, over each row's built box (no Chrome). */
function buildVectors(keys) {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  for (const key of keys) {
    const cfg = OVERLAYS[key];
    if (!cfg?.vector) throw new Error(`${key}: not a vector overlay`);
    if (!manifest[key]) throw new Error(`${key}: build the sheet first`);
    manifest[key].vector = buildVector(key, cfg, manifest[key]);
  }
  writeManifest(manifest);
}

/** Problems with the manifest (empty when it matches the config, the FLAs beside the game and the sheets). */
export function checkOverlays() {
  const bad = [];
  if (!existsSync(MANIFEST)) return ['overlays-more.json is missing: run node tools/overlays/build.mjs'];
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  for (const k of Object.keys(manifest)) if (!OVERLAYS[k]) bad.push(`${k}: not in the config`);
  for (const [key, cfg] of Object.entries(OVERLAYS)) {
    const m = manifest[key];
    if (!m) { bad.push(`${key}: not built`); continue; }
    const unique = Math.max(...m.order) + 1;
    if (Boolean(m.pageRows) !== Boolean(cfg.pages && m.cell[1] * Math.ceil(unique / m.cols) > PAGE_MAX)) bad.push(`${key}: pages ${m.pageRows ? 'built' : 'not built'}`);
    const pages = m.pageRows ? m.pages : [{ file: m.file, bytes: m.bytes, sha256: m.sha256 }];
    if (m.pageRows && (pages[0].file !== m.file || pages[0].sha256 !== m.sha256 || pages.length !== Math.ceil(unique / (m.cols * m.pageRows)))) bad.push(`${key}: page list`);
    let missing = false;
    pages.forEach((p, i) => {
      const out = join(OUT_DIR, p.file);
      if (!existsSync(out)) { bad.push(`${key}: no ${p.file}`); missing = true; return; }
      const buf = readFileSync(out);
      if (buf.length !== p.bytes || sha(buf) !== p.sha256) bad.push(`${key}: ${p.file} differs from the manifest`);
      const [w, h] = webpSize(buf);
      const cells = m.pageRows ? Math.min(m.cols * m.pageRows, unique - i * m.cols * m.pageRows) : unique;
      if (w !== m.cell[0] * Math.min(m.cols, cells) || h !== m.cell[1] * Math.ceil(cells / m.cols)) bad.push(`${key}: sheet ${p.file} ${w}x${h}`);
      if (m.pageRows && Math.max(w, h) > PAGE_MAX) bad.push(`${key}: ${p.file} ${w}x${h} is over ${PAGE_MAX}`);
    });
    if (missing) continue;
    if (m.scale !== cfg.scale || m.src !== cfg.fla) bad.push(`${key}: config changed`);
    if (m.order.length !== m.frames) bad.push(`${key}: order`);
    if (Boolean(m.states) !== Boolean(cfg.states || cfg.clips)) bad.push(`${key}: states`);
    if (Boolean(m.track) !== Boolean(cfg.track) || (m.track && m.track.length !== m.frames)) bad.push(`${key}: track`);
    if (Boolean(m.vector) !== Boolean(cfg.vector)) bad.push(`${key}: vector frames ${cfg.vector ? 'not built' : 'not in the config'}`);
    let vbuf = null;
    if (m.vector) {
      const vout = join(OUT_DIR, m.vector.file);
      if (!existsSync(vout)) bad.push(`${key}: no ${m.vector.file}`);
      else {
        vbuf = readFileSync(vout);
        if (vbuf.length !== m.vector.bytes || sha(vbuf) !== m.vector.sha256) bad.push(`${key}: ${m.vector.file} differs from the manifest`);
        if (m.vector.order.length !== m.frames || Math.max(...m.vector.order) + 1 !== m.vector.frames) bad.push(`${key}: vector order`);
        if (JSON.parse(vbuf.toString('utf8')).frames.length !== m.vector.frames) bad.push(`${key}: vector frame count`);
      }
    }
    const src = join(audit, cfg.fla);
    if (!existsSync(src)) continue; // glitch-overlays not beside the game: the files alone are checked
    if (sha(readFileSync(src), 'sha1') !== m.fla) { bad.push(`${key}: FLA changed`); continue; }
    const pdoc = scrub(loadFla(src), cfg.scrub);
    cfg.prepare?.(src, pdoc);
    const plan = planOf(cfg, pdoc);
    if (plan.picks.length !== m.frames) bad.push(`${key}: frame count ${plan.picks.length}, built ${m.frames}`);
    // The SVG frames are drawn without Chrome, so they can be redrawn and compared.
    if (vbuf && vectorFrames(cfg, m.box).text !== vbuf.toString('utf8')) bad.push(`${key}: ${m.vector.file} is not what the FLA draws`);
  }
  return bad;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  if (args.includes('--check')) {
    const bad = checkOverlays();
    if (bad.length) {
      console.error(bad.join('\n'));
      process.exit(1);
    }
    console.log(`overlays-more.json matches the FLAs (${Object.keys(OVERLAYS).length} overlays)`);
  } else if (args.includes('--vector')) {
    const keys = args.filter((a) => a !== '--vector');
    buildVectors(keys.length ? keys : Object.keys(OVERLAYS).filter((k) => OVERLAYS[k].vector));
  } else await build(args.length ? args : Object.keys(OVERLAYS));
}
