/**
 * More of Tiny Speck's overlay animations (register G372-G396), drawn from the
 * CC0 glitch-overlays FLAs by tools/overlays/build.mjs into WebP sheets listed
 * in assets/sprites/overlays/overlays-more.json (the same row shape as
 * overlays.json, so js/overlay-art.js's placement, timing and texture helpers
 * read them).
 *
 * Two players:
 *  - playOverlay: a sheet in the street (pc_overlay, itemstack_overlay,
 *    location_overlay), a Pixi sprite standing on its point (registration
 *    center_bottom, InLocationAnnouncementOverlay.as 448), fitted to `wh`
 *    (ArbitrarySWFView.as 312-343: 0 shows the stage at 1:1).
 *  - playWindowOverlay: a sheet over the location viewport (vp_overlay),
 *    centred on x and its top edge at topY (InWindowAnnouncementOverlay.as
 *    286-295), drawn into a 2D canvas.
 * G441: a row with `vector` (its SVG frames, <key>.frames.json; G446: every 400 px rainbow) is drawn from
 * them on a dense screen, at the screen's own density, into one canvas the
 * sprite shows (the 1.25x rainbow sheet was stretched about 3x on a Retina
 * window); the sheet stays for 1x screens and as the fallback.
 * Both fade in over 0.2 s and out over 0.4 s (overlayAlpha), loop the
 * timeline unless the SWF stop()s (loop: false holds the last frame), and
 * join overlay-art's cancel at a street change (trackOverlay, G309).
 *
 * OVERLAY_USES records where the source showed each one (tests hold them to
 * the cited GSJS lines). Not every row is wired: see the register for the
 * ones that wait on a verb, a multiplayer message or Austin.
 */

import { fetchRetry } from './load-retry.js?v=477aa7a7';
import {
  OVERLAY_BASE,
  OVERLAY_FADE,
  VECTOR_MAX_SIDE,
  VECTOR_LINGER_MS,
  VECTOR_OVER_SHEET,
  defaultOverlayResolution,
  holdOwnSheet,
  holdVectorArt,
  holdVectorTexture,
  drawFlatFrame,
  loadFlatFrames,
  overlayAlpha,
  overlayDensity,
  overlayFrameAt,
  overlayLifeMs,
  playSheetOverlay,
  primeVectorFrames,
  releaseOwnSheet,
  sheetTexture,
  standPlacement,
  stateFrameAt,
  trackOverlay,
  vectorArtStats,
  vectorCellsOf,
  vectorDensity,
  vectorFitsWindowBudget,
  vectorFrameSvgs,
  vectorOverlaysDisabled,
  vectorTextStats,
} from './overlay-art.js?v=41a46319';

// G446: the SVG-frame helpers live in overlay-art.js (playSheetOverlay draws its rainbows the same way).
// G448: an overlay holds its decoded frames only while it plays (holdVectorTexture).
export { VECTOR_LINGER_MS, VECTOR_MAX_SIDE, VECTOR_OVER_SHEET, holdVectorArt, overlayDensity, vectorArtStats, vectorDensity, vectorFrameSvgs, vectorTextStats };

export const MORE_MANIFEST_URL = `${OVERLAY_BASE}overlays-more.json?v=g432-1`;

/** show_rainbow (players/player.js 3014-3029): pc_overlay, 400 x 400 at the avatar, delta 0, 4 s. */
export const RAINBOW = Object.freeze({ wh: 400, durationMs: 4000 });

/**
 * Where the source shows each overlay: type (pc / itemstack / location / vp),
 * wh (the larger of width and height; 0 = 1:1), duration, delta x / y, delay,
 * whether the timeline loops, and the GSJS line.
 */
export const OVERLAY_USES = Object.freeze({
  // G374 players/inc_stats.js 686-699 stats_add_quoins_today (no rainbow in a Paradise location).
  rainbow_100coinstoday: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, sound: 'RAINBOW_100COINSTODAY', src: 'players/inc_stats.js 697' },
  rainbow_150coinstoday: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, src: 'players/inc_stats.js 695' },
  // I1110: Tiny Speck drew this arc (saved 2012-05-03) and never named it in GSJS; quoinLimitRainbow says when we show it.
  rainbow_maxQuoinsToday: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, sound: 'RAINBOW_100COINSTODAY', src: 'glitch-overlays/rainbow_maxQuoinsToday.fla' },
  // G375 items/focusing_orb.js (a full meditation) and the super harvests, 1 s late.
  rainbow_maxrelax: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, sound: 'RAINBOW_MAXRELAX', src: 'items/focusing_orb.js 781, 938, 1142, 1302' },
  rainbow_superharvest: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, delayMs: 1000, loop: false, sound: 'RAINBOW_SUPERHARVEST', src: 'items/include/trants.js 293, include/garden.js 501, npc_piggy.js 1604' },
  // G376.
  rainbow_spindoctor: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, sound: 'RAINBOW_SPINDOCTOR', src: 'items/npc_spinning_wheel.js 263, 270' },
  rainbow_superdonation: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, src: 'items/include/shrines.js 460-461' },
  rainbow_randomkindness: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, sound: 'RAINBOW_RANDOMKINDNESS', src: 'items/random_kindness.js 314, players/player.js 3047-3048' },
  // W265: Rainbow Run completion celebration (players/player.js 3041, inc_quests.js).
  rainbow_goodjob: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, sound: 'RAINBOW_GOODJOB', src: 'players/player.js 3041' },
  // I1054 completeQuest: High Jumper and the Rook Egg quest, and Rainbow Run's end (30 quoins). Its sheet is in the
  // first manifest (overlays.json, the Rook's defeat plays it too), so showRainbow hands it to overlay-art.js.
  rainbow_youdidit: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, sound: 'RAINBOW_YOUDIDIT', first: true, src: 'players/inc_quests.js 413-415, 1282-1285' },
  // W265: Emotional Bear hug overlay (inc_data_overlays.js 36, items/emotional_bear.js 54).
  emo_bear_hug: { type: 'pc', wh: 200, durationMs: 3000, dx: 0, dy: -20, loop: false, sound: 'EMO_BEAR_HUG', src: 'inc_data_overlays.js 36, items/emotional_bear.js 54' },
  // W265: Firefly Jar +1 catch pop (inc_data_overlays.js 43, items/firefly_jar.js 258).
  firefly_jar_plus_one: { type: 'pc', wh: 0, durationMs: 900, dx: 85, dy: -125, loop: false, src: 'inc_data_overlays.js 43, items/firefly_jar.js 258' },
  // W265: Rook flight/wingbeat/familiar overlays (inc_data_overlays.js 30, 33, 77, main.js 633).
  rook_fly_up: { type: 'vp', wh: 500, durationMs: 2600, x: 0.5, y: 0.45, loop: false, src: 'inc_data_overlays.js 30, main.js 633' },
  sonic_boom: { type: 'vp', wh: 480, durationMs: 1200, x: 0.5, y: 0.42, state: 'attack', loop: false, src: 'inc_data_overlays.js 33, main.js 633' },
  rook_familiar: { type: 'vp', wh: 100, durationMs: 2500, x: 0.5, topY: 0.14, state: 'mocking', loop: true, src: 'inc_data_overlays.js 77, main.js 633' },
  // W265: Machine output pop-outs (items/blockmaker.js 866-889, items/fuelmaker.js 870-889).
  blockmaker_brick: { type: 'itemstack', wh: 0, durationMs: 800, dx: 0, dy: 60, delayMs: 500, loop: false, src: 'items/blockmaker.js 866-889' },
  blockmaker_earth_a_block: { type: 'itemstack', wh: 0, durationMs: 800, dx: 0, dy: 60, delayMs: 500, loop: false, src: 'items/blockmaker.js 866-889' },
  blockmaker_earth_aa_block: { type: 'itemstack', wh: 0, durationMs: 800, dx: 0, dy: 60, delayMs: 500, loop: false, src: 'items/blockmaker.js 866-889' },
  blockmaker_earth_aaa_block: { type: 'itemstack', wh: 0, durationMs: 800, dx: 0, dy: 60, delayMs: 500, loop: false, src: 'items/blockmaker.js 866-889' },
  fuelmaker_fuel_cell: { type: 'itemstack', wh: 0, durationMs: 800, dx: 0, dy: 40, delayMs: 500, loop: false, src: 'items/fuelmaker.js 870-889' },
  // G373 items/catalog_buffs.js 412-419 (show_rainbow) and items/fox_bait.js 127-138.
  charades_gameover: { type: 'pc', ...RAINBOW, dx: 0, dy: 0, loop: false, src: 'items/catalog_buffs.js 419' },
  fox_bait_ignite: { type: 'pc', wh: 150, durationMs: 4000, dx: 60, dy: -80, faceDx: true, loop: false, locking: true, src: 'items/fox_bait.js 127-138' },
  // G394 groups/shared_instance_manager.js 672-683, locations/inc_race.js 200-211: vp_overlay x 50%, top_y 50%.
  '321_countdown': { type: 'vp', wh: 350, durationMs: 4000, x: 0.5, topY: 0.5, loop: false, sound: 'COUNT_DOWN', src: 'groups/shared_instance_manager.js 672-683' },
  // G377 locations/inc_rook.js 746-755 (at the attacker, y - 220, 1 s late) and items/include/shrines.js 1078-1087 (y - 200).
  rook_feathers_falling: { type: 'location', wh: 0, durationMs: 3000, dy: -220, delayMs: 1000, loop: false, src: 'locations/inc_rook.js 746-755' },
  // G377 items/dice.js 114-169: two pc_overlays, state spin, 56 px, 6 s, delta_x -20 (left) and 20
  // (right), delta_y -120; overlay_state roll<n> lands on the left die at 1 s and the right at 2 s.
  dice_overlay: { type: 'pc', wh: 56, durationMs: 6000, dx: -20, dy: -120, state: 'spin', rollAfterMs: [1000, 2000], src: 'items/dice.js 114-160' },
  // items/dice_12sided.js 162-229: one 56 px pc_overlay at delta_y -120; roll_<giant> (or roll_rook) at 2 s.
  twelve_sided_die: { type: 'pc', wh: 56, durationMs: 6000, dx: 0, dy: -120, state: 'spin', rollAfterMs: [2000], src: 'items/dice_12sided.js 162-229' },
  // G378 items/musicblock_b_brown_01.js 139-151: 180 x 180 at delta 140, -100, for the block's duration.
  musicblock_notes: { type: 'pc', wh: 180, durationMs: 0, dx: 140, dy: -100, loop: true, src: 'items/musicblock_b_brown_01.js 139-151' },
  // G379 items/petrified_rock_small.js 174-199: pc_overlay, 2 s, locking, delta_y -115 (1:1).
  petrified_rock_open_overlay: { type: 'pc', wh: 0, durationMs: 2000, dx: 0, dy: -115, loop: false, locking: true, src: 'items/petrified_rock_small.js 174-186' },
  // G372 items/dust_trap.js 214-233 organelleOverlay: on the trap, 1:1 ('100%' is no pixel size), bottom 153 px above it.
  vacuoles: { type: 'itemstack', wh: 0, durationMs: 3000, dx: 0, dy: -153, loop: true, src: 'items/dust_trap.js 214-233' },
  endoplasmic_reticulum: { type: 'itemstack', wh: 0, durationMs: 3000, dx: 0, dy: -153, loop: true, src: 'items/dust_trap.js 214-233' },
  golgi_apparatus: { type: 'itemstack', wh: 0, durationMs: 3000, dx: 0, dy: -153, loop: true, src: 'items/dust_trap.js 214-233' },
  super_old_mitochondrial_dna: { type: 'itemstack', wh: 0, durationMs: 3000, dx: 0, dy: -153, loop: true, src: 'items/dust_trap.js 214-233' },
  // G380 items/fertilidust.js 283-294 and items/fertilidust_lite.js 279-290: on the tree, 300 px, 2 s late.
  target_effect_powder_extreme: { type: 'itemstack', wh: 300, durationMs: 5400, dx: 25, dy: 200, delayMs: 2000, loop: false, src: 'items/fertilidust.js 283-294' },
  target_effect_powder_mild: { type: 'itemstack', wh: 300, durationMs: 4300, dx: 75, dy: 200, delayMs: 2000, loop: false, src: 'items/fertilidust_lite.js 279-290' },
  // G380, the same two sheets on other targets, with those powders' own numbers. 'follow: true' on the
  // animals: at() reads the sprite every frame. Juju: pc.announce_itemstack_overlay, 1:1, no delay.
  powder_startling_fecundity: { key: 'target_effect_powder_extreme', type: 'itemstack', wh: 300, durationMs: 5400, dx: 75, dy: 0, delayMs: 2000, loop: false, src: 'items/powder_of_startling_fecundity.js 311-340' },
  powder_mild_fecundity: { key: 'target_effect_powder_mild', type: 'itemstack', wh: 300, durationMs: 4300, dx: 75, dy: 0, delayMs: 2000, loop: false, src: 'items/powder_of_mild_fecundity.js 311-340' },
  powder_extremely_hallowed: { key: 'target_effect_powder_extreme', type: 'itemstack', wh: 300, durationMs: 5400, dx: 25, dy: 200, delayMs: 2000, loop: false, src: 'items/extremely_hallowed_shrine_powder.js 286-297' },
  powder_fairly_hallowed: { key: 'target_effect_powder_mild', type: 'itemstack', wh: 300, durationMs: 4300, dx: 75, dy: 200, delayMs: 2000, loop: false, src: 'items/fairly_hallowed_shrine_powder.js 286-297' },
  powder_juju_shoo_shoo: { key: 'target_effect_powder_mild', type: 'itemstack', wh: 0, durationMs: 3000, dx: 0, dy: 20, delayMs: 0, loop: false, src: 'items/juju_shoo_shoo_powder.js 281-288' },
  // G379 items/sparkle_powder.js 330-337: window_overlay, size 150% of the window's shorter side
  // (InWindowAnnouncementOverlay.as 116-119, 152), centred, for everyone on the street, 3 s late.
  overlay_sparkle_powder: { type: 'window', size: 1.5, durationMs: 6000, delayMs: 3000, loop: true, src: 'items/sparkle_powder.js 330-337' },
  // G378 items/include/shrines.js showSplatterOverlayFinish 840-872: on the shrine, 4.5 s, delta_y 180
  // (Ix 275, Firebog 255, Uralia 195), 1.5 s after the slather walks you to x - 120; SQUISH_GRAPES.
  jellisac_splatter_on_shrine: { type: 'itemstack', wh: 0, durationMs: 4500, dx: 0, dy: 180, dyByRegion: { ix: 275, firebog: 255, uralia: 195 }, delayMs: 1500, walkDx: -120, loop: false, sound: 'SQUISH_GRAPES', src: 'items/include/shrines.js 822-872' },
  // G382 items/include/shrines.js showPrimeOverlay 750-783: on the shrine's top (at_top, delta_y 0), clickable,
  // "Click to prime this shrine for attack." 30 px over it; a click primes and dismisses it.
  click_to_prime: { type: 'itemstack', wh: 0, durationMs: 0, dx: 0, dy: 0, loop: true, txt: 'Click to prime this shrine for attack.', txtDy: -30, src: 'items/include/shrines.js 750-783' },
  // G382 items/include/shrines.js showDonateOverlay 795-817 (click_to_donate on the shrine's top, at_top, delta_y 0) and
  // 907-924. #926: clickable (click_verb 'donate_to', dismiss_on_click), "Click to donate to this shrine." 30 px over it.
  click_to_donate: { type: 'itemstack', wh: 0, durationMs: 0, dx: 0, dy: 0, loop: true, txt: 'Click to donate to this shrine.', txtDy: -30, src: 'items/include/shrines.js 795-817' },
  shrine_power_up: { type: 'itemstack', wh: 0, durationMs: 10000, dx: -40, dy: 10, delayMs: 1000, state: 'charge', src: 'items/include/shrines.js 907-924' },
  // G390 locations/inc_rook.js 416-451 sendGlowMsg: at the avatar's feet for the rest of the 15 s orb window.
  avatar_power_up: { type: 'pc', wh: 0, durationMs: 15000, dx: 0, dy: 0, state: 'charge', src: 'locations/inc_rook.js 432-451' },
  // G387 main.js doCameraModeStarted 6853-6868: a 50 x 50 bubble 110 px over the avatar, to everyone else,
  // until Camera Mode ends (doCameraModeEnded 6896-6899); hide_in_snaps.
  eyeballing: { type: 'pc', wh: 50, durationMs: 0, dx: 0, dy: -110, loop: true, others: true, src: 'main.js 6853-6868, 6896-6899' },
  // G387 items/game_teleporter.js onConversation 211-230: pay 50, 2 s at the avatar, width 300 (the art's
  // larger side fits it: InLocationAnnouncementOverlay.as 425), delta_y 20.
  game_teleporter_overlay: { type: 'pc', wh: 300, durationMs: 2000, dx: 0, dy: 20, loop: false, sound: 'PAY_FIFTY_CURRANTS', src: 'items/game_teleporter.js 211-230' },
  // G398 locations/inc_transit.js transit_start_subway_windows 426-470: location_overlays at x -528, -52
  // and 441, y -234, 275 x 161 (1:1), at_bottom, while the train moves. Drawn over the static pane
  // (js/subway.js CAR_WINDOWS, CAR_WINDOW_BOTTOM), whose frame it repeats.
  subway_window: { type: 'location', wh: 275, durationMs: 0, xs: [-528, -52, 441], y: -234, loop: true, src: 'locations/inc_transit.js 426-470' },
  // G391 quests/hell_hole.js 104-113: a 75 px right_arrow under the hint, no duration.
  right_arrow: { type: 'vp', wh: 75, durationMs: 0, x: 0.5, topY: 0.15, loop: true, src: 'quests/hell_hole.js 100-113' },
  // G396 players/inc_games.js 872-893 and groups/shared_instance_manager.js 247-257.
  crown_game_indicator_you: { type: 'vp', wh: 140, durationMs: 0, xPx: 70, y: 0.88, loop: false, src: 'players/inc_games.js 873-882' },
  crown_game_indicator_someone_else: { type: 'vp', wh: 100, durationMs: 0, x: 0.94, y: 0.91, loop: false, src: 'players/inc_games.js 884-893' },
  game_of_crowns_throbber: { type: 'vp', wh: 200, durationMs: 0, x: 0.5, y: 0.5, loop: true, src: 'groups/shared_instance_manager.js 247-257' },
  // G397 players/inc_games.js games_end_math_mayhem: vp_overlays, duration 0 (until a button is clicked).
  crown_game_winner_you: { type: 'vp', wh: 500, durationMs: 0, x: 0.5, y: 0.3, loop: false, src: 'players/inc_games.js 1065-1074' },
  crown_game_winner_someone_else: { type: 'vp', wh: 330, durationMs: 0, x: 0.5, y: 0.3, loop: false, src: 'players/inc_games.js 1090-1099' },
  button_play_again: { type: 'vp', wh: 150, durationMs: 0, x: 0.37, y: 0.6, loop: false, src: 'players/inc_games.js 1116-1131' },
  button_leave_game: { type: 'vp', wh: 150, durationMs: 0, x: 0.63, y: 0.6, loop: false, src: 'players/inc_games.js 1133-1148' },
  // G678 announce_add_indicator (players/inc_announcements.js 585-642): a pc_overlay at delta_y -120, the larger side
  // 60 px, until removed; Thornfad Layers (features/thornfad-letters-feature.js) and Alphabet Sauce. One row stands for all 27.
  letter_A_overlay: { type: 'pc', wh: 60, durationMs: 0, dx: 0, dy: -120, loop: true, others: true, src: 'players/inc_announcements.js 585-642' },
});

/** G387: Tiny Speck's thought bubble (glitch-client overlay_bubble.swf frame 1, CC0) round an overlay with bubble: true. */
export const OVERLAY_BUBBLE_URL = `${OVERLAY_BASE}overlay_bubble.svg`;

/**
 * The thought bubble's size and where the art sits in it, for art drawn artW x artH
 * (InLocationAnnouncementOverlay.as 259-261, 316-342: sized to the larger side + 10, padding
 * 15 over a 50 px space, 1.3 for the tail; the art centred in the top 70%). The bubble's
 * bottom centre is the overlay's point; artBottom is how far above it the art's bottom sits.
 */
export function overlayBubbleBox(artW, artH) {
  const size = Math.trunc(Math.max(artW, artH) + 10);
  const padd = 15;
  const space = 50;
  const h = Math.trunc((size + (size / space) * (padd * 2)) * 1.3);
  const w = Math.trunc(size + (size / space) * (padd * 2));
  const artY = Math.round(-h + artH + ((h * 0.7) - artH) / 2);
  return { w, h, artBottom: -artY };
}

let manifestPromise = null;

/** overlays-more.json, once (a failed fetch is retried next time). */
export function loadMoreOverlays() {
  manifestPromise ||= fetchRetry(MORE_MANIFEST_URL)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`overlays-more.json ${r.status}`))))
    .catch((err) => {
      manifestPromise = null;
      throw err;
    });
  return manifestPromise;
}

/** Test seam: use this manifest instead of fetching. */
export function setMoreOverlays(manifest) {
  manifestPromise = manifest ? Promise.resolve(manifest) : null;
}

/** The timeline frame `ms` into an overlay (a state's own frames when it has one). */
export function moreFrameAt(meta, ms, { state = null, loop = true } = {}) {
  return state && meta?.states?.[state] ? stateFrameAt(meta, state, ms) : overlayFrameAt(meta, ms, { loop });
}

/**
 * How long one pass of the timeline lasts (ms), for overlays the source left
 * up for their whole length (duration 0 holds until cancelled; these are
 * given their own length instead).
 */
export function timelineMs(meta) {
  return Math.round(((meta?.frames || 1) * 1000) / (meta?.fps || 30));
}

/**
 * Play a sheet in the street. `at()` gives the point it stands on (world px,
 * read every frame so it follows an avatar or a stack); `wh` fits the stage
 * (0: 1:1); `durationMs` 0 plays until stop() (or `alive()` turns false).
 * `holdMs` freezes it at that moment for screenshots. `resolution` (the
 * renderer's, device px per world px; G448: defaultOverlayResolution when
 * not given) lets a row with SVG frames draw them on a dense screen (vectorDensity; handle.art says which: 'sheet' or
 * 'vector'). Returns { sprite, stop(), setState(name), done, cancelled, art }.
 */
export function playOverlay(PIXI, key, { layer, at, wh = 0, durationMs = 2000, loop = true, delayMs = 0, holdMs = null, zIndex = 100000, state = null, alive = null, onFrame = null, resolution = null, fade = OVERLAY_FADE } = {}) {
  const handle = {
    key,
    sprite: null,
    stopped: false,
    cancelled: false,
    done: null,
    art: null,
    state,
    stateAt: null,
    stop() { handle.stopped = true; },
    setState(name) {
      if (name === handle.state) return;
      handle.state = name;
      handle.stateAt = null;
    },
  };
  const raf = globalThis.requestAnimationFrame;
  if (!PIXI?.Sprite || !layer || typeof at !== 'function' || typeof raf !== 'function') {
    handle.done = Promise.resolve(false);
    return handle;
  }
  const release = trackOverlay(() => {
    handle.cancelled = true;
    if (handle.sprite && !handle.sprite.destroyed) handle.sprite.visible = false;
  });
  const clock = () => globalThis.performance?.now?.() ?? Date.now();
  const startAt = clock() + Math.max(0, Number(delayMs) || 0);
  handle.done = loadMoreOverlays().then(async (manifest) => {
    const meta = manifest?.[key];
    const layerScale = Math.hypot(layer?.worldTransform?.a ?? 1, layer?.worldTransform?.b ?? 0) || 1;
    const density = meta ? vectorDensity(meta, overlayDensity(meta, { wh, resolution: resolution ?? defaultOverlayResolution(), layerScale })) : 0;
    let vector = null;
    if (density > 0 && typeof Image === 'function') {
      vector = await holdVectorTexture(PIXI, key, meta, density);
    }
    return { meta, vector };
  }).then(({ meta, vector }) => new Promise((resolve) => {
    if (!meta || handle.stopped || handle.cancelled || layer.destroyed) {
      vector?.destroy();
      resolve(false);
      return;
    }
    handle.art = vector ? 'vector' : 'sheet';
    // The SVG frames are numbered on their own (identical frames kept once, meta.vector.order).
    const cellOf = (frame) => (vector ? meta.vector.order : meta.order)[Math.min(meta.order.length - 1, frame)];
    const sprite = new PIXI.Sprite(vector ? vector.frame(cellOf(0)) : sheetTexture(PIXI, key, meta, meta.order[0]));
    sprite.eventMode = 'none';
    sprite.zIndex = zIndex;
    sprite.alpha = 0;
    sprite.visible = false;
    sprite.label = `overlay:${key}`;
    layer.addChild(sprite);
    handle.sprite = sprite;
    const forever = !(Number(durationMs) > 0);
    const life = forever ? Infinity : overlayLifeMs(durationMs, fade);
    const finish = (ok) => {
      if (!sprite.destroyed) sprite.destroy();
      vector?.destroy();
      resolve(ok);
    };
    const step = () => {
      if (sprite.destroyed || handle.stopped || handle.cancelled || (alive && !alive())) {
        finish(false);
        return;
      }
      const ms = holdMs != null ? holdMs : clock() - startAt;
      if (holdMs == null && ms >= life) {
        finish(true);
        return;
      }
      if (ms >= 0) {
        if (handle.stateAt == null) handle.stateAt = ms;
        const frame = moreFrameAt(meta, holdMs != null ? holdMs : ms - handle.stateAt, { state: handle.state, loop });
        sprite.texture = vector ? vector.frame(cellOf(frame)) : sheetTexture(PIXI, key, meta, cellOf(frame));
        const p = at();
        const place = standPlacement(meta, p.x, p.y, wh);
        // I1109: a row whose cells are cut close round a figure that walks (`track`): where this frame's cell sits.
        const [trackX, trackY] = meta.track?.[frame] || [0, 0];
        sprite.x = place.left + trackX * place.scale;
        sprite.y = place.top + trackY * place.scale;
        sprite.width = place.width;
        sprite.height = place.height;
        sprite.alpha = holdMs != null || forever ? Math.min(1, ms / OVERLAY_FADE.inMs) : overlayAlpha(ms, durationMs, fade);
        sprite.visible = true;
        onFrame?.(frame);
      }
      raf(step);
    };
    raf(step);
  })).catch(() => false);
  handle.done.then(() => release());
  return handle;
}

/**
 * I1109: fetch an overlay's sheet ahead of play and keep it only while it is wanted. Resolves `ready`
 * true once the picture is in (false when it cannot load); release() gives it back when the overlay
 * is over, so a big sheet that plays once does not stay in the graphics card (overlay-art.js holdOwnSheet).
 */
export function holdMoreOverlay(key) {
  let meta = null;
  let over = false;
  const ready = loadMoreOverlays().then((manifest) => {
    if (over || !manifest?.[key]) return false;
    meta = manifest[key];
    return holdOwnSheet(key, meta);
  }).catch(() => false);
  return {
    ready,
    release() {
      if (over) return;
      over = true;
      if (meta) releaseOwnSheet(key);
    },
  };
}

/**
 * R59b: draw and upload one overlay's SVG frames ahead of play (playOverlay then only swaps
 * shared frame textures), sized as playOverlay would draw it on `layer` at `wh`; `state`'s frames
 * only when given. Returns { ready, release }.
 */
export function primeMoreOverlayFrames(PIXI, key, { layer = null, wh = 0, resolution = null, state = null } = {}) {
  let release = () => {};
  let sources = () => [];
  let released = false;
  const ready = loadMoreOverlays().then((manifest) => {
    const meta = manifest?.[key];
    if (released || !meta) return 0;
    const layerScale = Math.hypot(layer?.worldTransform?.a ?? 1, layer?.worldTransform?.b ?? 0) || 1;
    const density = vectorDensity(meta, overlayDensity(meta, { wh, resolution: resolution ?? defaultOverlayResolution(), layerScale }));
    const primed = primeVectorFrames(PIXI, key, meta, density, vectorCellsOf(meta, state));
    release = primed.release;
    sources = primed.sources;
    return primed.ready;
  }).catch(() => 0);
  return { ready, release: () => { released = true; release(); }, sources: () => sources() };
}

/**
 * show_rainbow(key, delay) at an avatar: the 400 x 400 pc_overlay for 4 s,
 * held on its last frame (the rainbow SWFs stop() on frame 115).
 */
export function showRainbow(PIXI, key, { layer, at, delayMs = null, holdMs = null, resolution = null } = {}) {
  const use = OVERLAY_USES[key] || RAINBOW;
  // `first`: the sheet is one of overlays.json's, which playOverlay does not read.
  const play = use.first ? playSheetOverlay : playOverlay;
  return play(PIXI, key, { layer, at, wh: RAINBOW.wh, durationMs: RAINBOW.durationMs, loop: false, delayMs: delayMs ?? use.delayMs ?? 0, holdMs, zIndex: 100000, resolution });
}

/**
 * The rainbow for reaching the day's quoin limit. inc_stats.js 686-699 shows the 150 arc at 150 and
 * "100 coins today!" at every other limit; I1110 (ours): a limit that is neither 100 nor 150 (110 to 140
 * with the first Quoin upgrades, or a raised day) gets Tiny Speck's unused "max quoins today!" instead,
 * so the arc never names a number the player did not reach.
 */
export function quoinLimitRainbow(limit) {
  if (limit === 150) return 'rainbow_150coinstoday';
  return limit === 100 ? 'rainbow_100coinstoday' : 'rainbow_maxQuoinsToday';
}

/** The sound a rainbow plays (players/player.js 3038-3065), or null. */
export function rainbowSound(key) {
  return OVERLAY_USES[key]?.sound || null;
}

/**
 * W265: Tiny Speck's machine output pop-out overlay key (items/blockmaker.js 866-889,
 * items/fuelmaker.js 870-889), from the machine class and recipe key or numeric id.
 */
export function machineOutputOverlayKey(classTsid, recipeKeyOrId) {
  const k = String(recipeKeyOrId || '').trim().toLowerCase();
  if (classTsid === 'blockmaker') {
    if (k === '193' || k === 'brick' || k === 'earth_brick') return 'blockmaker_brick';
    if (k === '189' || k === 'grade_a_earth_block') return 'blockmaker_earth_a_block';
    if (k === '190' || k === 'grade_aa_earth_block') return 'blockmaker_earth_aa_block';
    if (k === '191' || k === 'grade_aaa_earth_block') return 'blockmaker_earth_aaa_block';
  }
  if (classTsid === 'fuelmaker') {
    if (k === '192' || k === 'fuel_cell') return 'fuelmaker_fuel_cell';
  }
  return null;
}

/** Play a machine's CC0 output pop-out overlay at its sprite (blockmaker.js:881, fuelmaker.js:876). */
export function playMachineOutputOverlay(engine, sprite, classTsid, recipeKeyOrId) {
  const key = machineOutputOverlayKey(classTsid, recipeKeyOrId);
  if (!key || !engine?.PIXI || !sprite || sprite.destroyed) return null;
  const layer = engine.fxLayer || engine.entityLayer;
  if (!layer) return null;
  const use = OVERLAY_USES[key];
  return playOverlay(engine.PIXI, key, {
    layer,
    at: () => ({ x: sprite.x + (use?.dx || 0), y: sprite.y + (use?.dy || 0) }),
    wh: use?.wh ?? 0,
    durationMs: use?.durationMs ?? 800,
    delayMs: use?.delayMs ?? 500,
    loop: false,
    alive: () => !sprite.destroyed,
    resolution: engine.resolution || 1,
  });
}

/** The location viewport inside #game-root in CSS px ({ left, top, width, height, scale } scale = CSS px per game px). */
export function locationRect(doc = globalThis.document, viewW = 960, locH = 0.72) {
  const root = doc?.getElementById?.('game-root');
  if (!root) return null;
  const canvases = [...root.querySelectorAll('canvas')].filter((c) => c.width > 300);
  const canvas = canvases.sort((a, b) => b.clientWidth - a.clientWidth)[0];
  if (!canvas) return null;
  const r = root.getBoundingClientRect();
  const c = canvas.getBoundingClientRect();
  const pack = doc.getElementById('pack-bar')?.getBoundingClientRect();
  const bottom = pack && pack.height > 0 && pack.top > c.top && pack.top < c.bottom ? pack.top : c.top + c.height * locH;
  // The view follows the window (g458): game.js writes its width on the canvas.
  const vw = Number(canvas.dataset?.viewWidth) || viewW;
  return { left: c.left - r.left - root.clientLeft, top: c.top - r.top - root.clientTop, width: c.width, height: bottom - c.top, scale: c.width / vw };
}

/** A window_overlay's rect and art size over a window of w x h px (size: 1.5 is "150%"). */
export function windowOverlayFit(w, h, size = 1) {
  return { rect: { left: 0, top: 0, width: w, height: h, scale: 1 }, wh: Math.min(w, h) * size };
}

const sheetImages = new Map();

function sheetImage(meta) {
  const url = `${OVERLAY_BASE}${meta.file}?v=${meta.fla.slice(0, 8)}`;
  let p = sheetImages.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(url));
      img.src = url;
    });
    p.catch(() => sheetImages.delete(url));
    sheetImages.set(url, p);
  }
  return p;
}

/**
 * Where a window overlay's art lands in the rect (CSS px): the stage fitted to
 * wh game px (0: 1:1) times rect.scale, centred on x, its top edge at topY
 * (fractions of the rect; topY null centres it on y).
 */
export function windowPlacement(meta, rect, { wh = 0, x = 0.5, y = 0.5, topY = null } = {}) {
  const [sw, sh] = meta.stage;
  const [bx, by, bw, bh] = meta.box;
  const scale = (wh > 0 ? wh / Math.max(sw, sh) : 1) * (rect.scale || 1);
  const cx = rect.width * x;
  const cy = topY == null ? rect.height * y : rect.height * topY + (sh * scale) / 2;
  const left = cx - (sw * scale) / 2;
  const top = cy - (sh * scale) / 2;
  return { left: left + bx * scale, top: top + by * scale, width: bw * scale, height: bh * scale, scale };
}

/**
 * Play a sheet over the location viewport (vp_overlay) inside `host` (an
 * element positioned over the view; default #game-root with locationRect()).
 * `place(meta, rect)` may return its own { left, top, width, height } (CSS px
 * in the host). durationMs 0 plays until stop(). A row with SVG frames
 * draws those when the canvas has more device px per stage px than the
 * sheet (G448, the 321 countdown; handle.art 'vector' or 'sheet'); the sparkle's
 * stars are filled from their outlines (W520, loadFlatFrames; 'shapes'). Returns
 * { canvas, stop(), setState(), done, art } (done: true once played, false
 * when stopped or the art is missing, null when a street change cancelled it).
 */
export function playWindowOverlay(key, { host = null, rect = null, place = null, wh = 0, x = 0.5, y = 0.5, topY = null, durationMs = 2000, loop = true, state = null, holdMs = null, zIndex = 86, className = 'overlay-more' } = {}) {
  const handle = { key, canvas: null, stopped: false, cancelled: false, state, stateAt: null, done: null, art: null,
    stop() { handle.stopped = true; },
    setState(name) { if (name !== handle.state) { handle.state = name; handle.stateAt = null; } } };
  const doc = globalThis.document;
  const raf = globalThis.requestAnimationFrame;
  const root = host || doc?.getElementById?.('game-root');
  if (!root || typeof raf !== 'function') {
    handle.done = Promise.resolve(false);
    return handle;
  }
  const release = trackOverlay(() => { handle.cancelled = true; handle.canvas?.remove(); });
  handle.done = loadMoreOverlays().then(async (manifest) => {
    const meta = manifest?.[key];
    if (!meta) return false;
    const r = rect || (host ? { left: 0, top: 0, width: host.clientWidth, height: host.clientHeight, scale: locationRect(doc)?.scale || 1 } : locationRect(doc));
    if (!r) return false;
    const at = place ? place(meta, r) : windowPlacement(meta, r, { wh, x, y, topY });
    const dpr = Math.min(vectorOverlaysDisabled() ? 1 : 2, globalThis.devicePixelRatio || 1);
    const cw = Math.max(1, Math.round(at.width * dpr));
    const ch = Math.max(1, Math.round(at.height * dpr));
    // G448 + W192: draw SVG frames only when sharper than the sheet AND within the window pre-decode RAM budget.
    const flat = await loadFlatFrames(key, meta);
    const rawDensity = !flat && typeof Image === 'function' ? vectorDensity(meta, cw / Math.max(1, meta.box[2])) : 0;
    const density = rawDensity > 0 && vectorFitsWindowBudget(meta, rawDensity) ? rawDensity : 0;
    let vector = null;
    if (density > 0) {
      const hold = holdVectorArt(key, meta, density);
      vector = await hold.ready.then((art) => ({ art, release: hold.release }), () => {
        hold.release();
        return null;
      });
    }
    // The sheet only when there are no SVG frames to draw (or they failed).
    const img = vector || flat ? null : await sheetImage(meta);
    if (handle.stopped || handle.cancelled) {
      vector?.release();
      return handle.stopped ? false : null;
    }
    const canvas = doc.createElement('canvas');
    canvas.className = className;
    canvas.dataset.overlay = key;
    handle.art = flat ? 'shapes' : vector ? 'vector' : 'sheet';
    canvas.dataset.overlayArt = handle.art;
    canvas.width = cw;
    canvas.height = ch;
    Object.assign(canvas.style, { position: 'absolute', left: `${(host ? 0 : r.left) + at.left}px`, top: `${(host ? 0 : r.top) + at.top}px`, pointerEvents: 'none', zIndex: String(zIndex), opacity: '0' });
    canvas.style.setProperty('width', `${at.width}px`, 'important');
    canvas.style.setProperty('height', `${at.height}px`, 'important');
    canvas.style.setProperty('display', 'block', 'important');
    root.appendChild(canvas);
    handle.canvas = canvas;
    // #1000: CPU-backed 2D canvas so SVG vector frames never hit Skia's GPU 2D path on Intel drivers.
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    const forever = !(Number(durationMs) > 0);
    const life = forever ? Infinity : overlayLifeMs(durationMs);
    const t0 = globalThis.performance?.now?.() ?? Date.now();
    let shown = -1;
    const cellW = meta.cell[0];
    const cellH = meta.cell[1];
    return new Promise((resolve) => {
      const step = () => {
        const ms = holdMs != null ? holdMs : (globalThis.performance?.now?.() ?? Date.now()) - t0;
        if (handle.stopped || handle.cancelled || !canvas.isConnected || (holdMs == null && ms >= life)) {
          canvas.remove();
          vector?.release();
          resolve(handle.cancelled ? null : !handle.stopped);
          return;
        }
        if (handle.stateAt == null) handle.stateAt = holdMs != null ? 0 : ms;
        const frame = moreFrameAt(meta, ms - handle.stateAt, { state: handle.state, loop });
        const f = Math.min(meta.order.length - 1, frame);
        const cell = vector || flat ? meta.vector.order[f] : meta.order[f];
        const svg = vector?.art.imgs[cell];
        if (cell !== shown && (!vector || svg?.complete)) {
          shown = cell;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          if (flat) drawFlatFrame(ctx, flat, cell, canvas.width, canvas.height);
          else if (vector) ctx.drawImage(svg, 0, 0, canvas.width, canvas.height);
          else ctx.drawImage(img, (cell % meta.cols) * cellW, Math.floor(cell / meta.cols) * cellH, cellW, cellH, 0, 0, canvas.width, canvas.height);
        }
        canvas.dataset.overlayFrame = String(frame);
        canvas.style.opacity = String(holdMs != null || forever ? Math.min(1, ms / OVERLAY_FADE.inMs) : overlayAlpha(ms, durationMs));
        raf(step);
      };
      raf(step);
    });
  }).catch(() => false);
  handle.done.then(() => release());
  return handle;
}

/** How long after the countdown picture ends the box's words come back (ms). */
export const COUNTDOWN_WORDS_BACK_MS = 700;

/**
 * G394: the 321_countdown picture over a game's READY/3/2/1/GO box (the
 * .hog-haul-countdown element the races, the Hog Haul and Game of Crowns
 * share). The words stay in the box for screen readers; `has-art` hides
 * them while the picture plays (style.css), and the picture is the
 * vp_overlay's 350 px centred in the view (startCountdown,
 * shared_instance_manager.js 672-683; race_start_countdown, inc_race.js
 * 200-211). Returns the window overlay handle (or null without an element).
 */
export function playCountdownArt(el, { holdMs = null } = {}) {
  if (!el?.parentElement) return null;
  const use = OVERLAY_USES['321_countdown'];
  // Beside the box, not in it: the games rewrite its text every frame.
  for (const old of el.parentElement.querySelectorAll(':scope > canvas[data-overlay="321_countdown"]')) old.remove();
  el.classList.add('has-art');
  const h = playWindowOverlay('321_countdown', {
    host: el.parentElement,
    place: (meta, r) => {
      // The location viewport when the games' HUD sits in #game-root (the view is above the pack).
      const view = el.parentElement.id === 'game-root' ? locationRect(el.ownerDocument) : null;
      const box = view || { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight, scale: r.scale };
      const at = windowPlacement(meta, box, { wh: use.wh, x: use.x, topY: use.topY });
      return { ...at, left: at.left + box.left, top: at.top + box.top };
    },
    durationMs: use.durationMs,
    loop: false,
    holdMs,
    zIndex: 81,
  });
  // Back to words once it is gone. GO! is in the picture, so the box's own GO! (shown for 650 ms at
  // the start) stays hidden until it closes too.
  h.done.then(() => setTimeout(() => el.classList.remove('has-art'), COUNTDOWN_WORDS_BACK_MS));
  return h;
}

/**
 * G377: the dice (items/dice.js 114-169): two dice_overlay pc_overlays over
 * the avatar, 56 px, state spin, at delta_x -20 and 20, delta_y -120, for
 * 6 s; overlay_state roll<n> lands on the left die at 1 s and on the right
 * at 2 s (onDiceRollCompleteLeft / Right). A 12-sided die (dice_12sided.js
 * 162-229) is one twelve_sided_die overlay, spin, then roll_<giant> (alph,
 * cosma, friendly, grendaline, humbaba, lem, mab, pot, spriggan, ti, zille)
 * or roll_rook at 2 s. `values`: [left, right] (1-6) for the pair, or the
 * giant id / 'rook' for the 12-sided die. `rollAfterMs` [ms per die]
 * overrides the source's timers. Returns the handles (left first).
 */
export function playDice(PIXI, { layer, at, values, twelve = false, rollAfterMs = null, holdMs = null } = {}) {
  const key = twelve ? 'twelve_sided_die' : 'dice_overlay';
  const use = OVERLAY_USES[key];
  const pc = typeof at === 'function' ? at : () => at;
  const offsets = twelve ? [0] : [use.dx, -use.dx];
  const rolls = twelve
    ? [`roll_${String(Array.isArray(values) ? values[0] : values).toLowerCase()}`]
    : (Array.isArray(values) ? values : []).map((v) => `roll${Math.max(1, Math.min(6, Math.floor(Number(v) || 1)))}`);
  const timers = rollAfterMs || use.rollAfterMs;
  return offsets.map((dx, i) => {
    const h = playOverlay(PIXI, key, {
      layer,
      at: () => { const p = pc(); return { x: p.x + dx, y: p.y + use.dy }; },
      wh: use.wh,
      durationMs: use.durationMs,
      state: use.state,
      holdMs,
    });
    if (rolls[i]) {
      if (holdMs != null && holdMs >= (timers[i] || 0)) h.setState(rolls[i]);
      else setTimeout(() => h.setState(rolls[i]), Math.max(0, Number(timers[i]) || 0));
    }
    return h;
  });
}
