/**
 * Winter Walk and Winter Haven (quests/winter_walk.js, winter_walk_part2.js),
 * rebuilt from players' pictures. Pure data and street builders (no Pixi, no
 * DOM); tools/build-rebuilt-rooms.mjs writes the street JSON and the index
 * rows, js/winter-walk.js names the two streets the timed route runs on, and
 * features/rebuilt-rooms-feature.js keeps them empty.
 *
 * Source
 * - winter_walk.js:24-33 names the two templates, level_quest_winter_walk
 *   LIFH2AKJ5I735SV and level_quest_winter_haven LIFNNTRK1073PQ6;
 *   winter_walk_part2.js:20-29 the repeat's own copies, LIFNBTGUQJ739MC and
 *   LIFNEN3QHC73UO9 (the remake runs the repeat on the same two streets).
 *   inc_data_maps_prod.js:17934-17937 lists all four in hub 61 (Simple Level
 *   Quests), with two "Winter Walk with Door" copies (:17945-17946).
 * - onStarted (winter_walk.js:105, winter_walk_part2.js:85) drops you in the
 *   walk at -2875,-81: the far left end of a street at least 6000 wide (the
 *   standard -3000..3000), on a floor 81 px above its bottom.
 * - No geometry survives: none of the six TSIDs is in tinyspeck's
 *   glitch-locations, and the callback that ends the walk
 *   (callback_winter_walk_part1_finish) was fired by the lost template.
 *
 * Pictures (reference only, all rights reserved; nothing of them ships)
 * - Winter Walk: Cleops (Sloth Knocker), Flickr 8417912672 "Kumbaya, so cold"
 *   and 8417912992 "Wintry Walk quest revisit" (2013-01-26); URvonb's snap
 *   111722-054d9a5777 (Flickr 8264519059, 2012-10-14); reelasitgets, Flickr
 *   8273330942 (2012-12-14). A flat snowy wood under a pale blue sky: rows of
 *   snowy firs and white hills behind, tall bare dead trees, snow-covered
 *   bushes, dry grass, a pale tan floor patched with snow, and at the left
 *   end a hide teepee with a campfire. Further on, a grey basalt overhang at
 *   the top, a big bare tree, snowy basalt mountains behind, and white
 *   snow-capped pillars standing in the snow.
 * - Winter Haven: Cleops, Flickr 8416817115, 8416817377, 8416817629 and
 *   8417913246 (2013-01-26). A wall of grey-mauve basalt columns with icicles
 *   hanging from the top and dark cave corners, a plank boardwalk on wooden
 *   trestles over snowy rubble, white snow-capped pillars of three heights
 *   standing on clusters of dark drums, a fire burning out of one cluster,
 *   bare snowy branches at the sides, and at the right a wooden ladder up to
 *   a snowy landing with the EXIT sign.
 *
 * Art: Tiny Speck's CC0 decos already in assets/decos/groddle, and nothing else.
 * 2026-12-29 (Austin: rooms measured from players' pictures, not redrawn): both streets are
 * mackenzie's whole-street pictures (research/eleven-snaps/Quest Locations, reference only)
 * measured piece by piece with tools/room-pieces (js/winter-walk-art.js, js/winter-haven-art.js,
 * drawn by js/measured-room.js). What earlier rounds drew by hand or had made (G912's tree arch
 * and curling plants, G922's snowy haven trees, gz_ai_*) is gone: the pictures show Tiny Speck's
 * own heights_tree_bare_*, tree_bare_tall_1 with tree_stack_branch_* and snow, cl2_gearTree_* and
 * vine_*. The Tribute Blog's posts and the 147 Snaps (round 5, 2026-10-31) still say what moves:
 * the icicles that fall (G472) and the blizzard bank at the far end.
 * Austin 2026-12-29: Winter Haven's three pillars stay still, short, tall, short, as Lily
 * Linguistic's recording of play shows them (a recording outweighs stills, and moving them would
 * need a rule nobody recorded). Winter Walk's far three icicle pillars hang from the overhang until
 * you come back from the haven, then stand in the snow, as the pictures show them.
 * The walk's caption line (WINTER_WALK_CAPTION) is placed in the walk as the
 * pictures show it (G352, Austin 2026-10-28: one-off approval); Being Watched
 * places its own (js/quest-rooms/being-watched.js CAPTION).
 */

import { measuredStreet } from './measured-room.js?v=7f9b2b6e';
import { LAYOUT as HAVEN_LAYOUT } from './winter-haven-art.js?v=7a4b1dd7';
import { HAVEN_FOURTH, HAVEN_PILLARS } from './winter-haven-pillars.js?v=4f040f3c';
import { LAYOUT as WALK_LAYOUT } from './winter-walk-art.js?v=274e9392';

export const WINTER_STREETS_SOURCE = 'research/flickr-2026-10-27 (reference only)';

/** hub 61 Simple Level Quests (inc_data_maps_prod.js:242-245), a dev label: the game shows "Quest". */
export const WINTER_HUB = Object.freeze({ hubId: '61', hubName: 'Simple Level Quests' });

export const WINTER_WALK_TSID = 'GIFH2AKJ5I735SV';
export const WINTER_WALK_SOURCE_TSID = 'LIFH2AKJ5I735SV';
export const WINTER_WALK_LABEL = 'Winter Walk';
export const WINTER_HAVEN_TSID = 'GIFNNTRK1073PQ6';
export const WINTER_HAVEN_SOURCE_TSID = 'LIFNNTRK1073PQ6';
export const WINTER_HAVEN_LABEL = 'Winter Haven';
/** winter_walk_part2's copies of the two templates; the repeat runs on the same streets. */
export const WINTER_REPEAT_SOURCE_TSIDS = Object.freeze({ walk: 'LIFNBTGUQJ739MC', haven: 'LIFNEN3QHC73UO9' });

/** winter_walk.js:105 questInstanceLocation(pc, 'level_quest_winter_walk', -2875, -81, 5*60). */
export const WINTER_WALK_START = Object.freeze({ x: -2875, y: -81 });

const countDecos = (layers) => layers.reduce((n, l) => n + (l.decos?.length || 0), 0);

const sameTsid = (a, b) => String(a || '').slice(1) === String(b || '').slice(1) && String(a || '').length > 1;
export const isWinterWalkTsid = (tsid) => sameTsid(tsid, WINTER_WALK_TSID);
export const isWinterHavenTsid = (tsid) => sameTsid(tsid, WINTER_HAVEN_TSID);
export const isWinterStreetTsid = (tsid) => isWinterWalkTsid(tsid) || isWinterHavenTsid(tsid);

/**
 * I1099: both streets' music_file, the holiday loop Tiny Speck filed for this quest (inc_data_sounds.js 184
 * WINTER_WALK_QUEST, Holiday_Party_Space_Loop_2.1.mp3, the Winter Wingding's file; ambient-music.json maps
 * it). No location XML names it; Lily Linguistic's recording (2Xko9Hy-cLE) plays it in both streets.
 */
export const WINTER_WALK_MUSIC = 'WINTER_WALK_QUEST';

function shell({ source, tsid, label, bounds, platforms, layers, ladders = [], gradient, why }) {
  return {
    source,
    reconstructed: true,
    tsid,
    label,
    hubId: WINTER_HUB.hubId,
    hubName: WINTER_HUB.hubName,
    swf_file: 'alpine_landscape.swf,groddle1.swf',
    bounds: { ...bounds },
    platforms,
    layers,
    signposts: [],
    doors: [],
    barriers: [],
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount: countDecos(layers),
      signpostCount: 0,
      doorCount: 0,
      ladderCount: ladders.length,
      barrierCount: 0,
    },
    gradient,
    ladders,
    musicFile: WINTER_WALK_MUSIC,
    // Instances had no world tint (the snaps are all in daylight).
    ownLight: true,
    why,
  };
}

function indexRow(street) {
  return {
    label: street.label,
    file: `assets/streets/${street.tsid}.json`,
    hubId: street.hubId,
    hubName: street.hubName,
    platforms: street.platforms.length,
    decos: street.stats.decoCount,
    reconstructed: true,
  };
}

const plat = (id, x1, x2, y) => ({ id, x1, y1: y, x2, y2: y, pc_perm: -1 });

/* ------------------------------------------------------------------ */
/* Winter Walk                                                         */
/* ------------------------------------------------------------------ */

/**
 * 2026-12-29 (Austin: rooms measured, not redrawn): the walk is mackenzie's whole-street picture
 * (eleven-snaps, Winter Walk_mackenzie.png, 6000 x 700, reference only) measured piece by piece:
 * js/winter-walk-art.js holds where each of Tiny Speck's own pieces stands, in the picture's px, 1 to 1
 * (6000 wide, as onStarted's -2875 needs; the start's floor, 81 over the bottom, is where Cleops' feet
 * stand in his Winter Walk2, y 619-623). So the street is 6000 x 700, its top left the picture's.
 * - The trees are Tiny Speck's own: heights_tree_bare_*, the snowy tree_bare_tall_1 trunks with
 *   tree_stack_branch_* branches and snow laid on them, cl2_gearTree_* behind; the curling plants are
 *   vine_*. G912's made arch and curls (gz_ai_ww_*) are not used any more.
 * - Eight big icicles hang from the top. Cleops' pictures (Winter Walk3 to 8) show where each one
 *   lands, stuck point first in the snow, cap up: the left pair at 2244 and 2330, one at the cliff's
 *   end at 3019, two under the overhang at 3780 and 3965, and the three at the far end. G472's rule
 *   is kept (walk under one on the floor and it falls, js/winter-icicles.js); it now lands where the
 *   pictures have it, so each stands at its own height (the tall one at 2244 puts you on the first
 *   cliff's ledge, the one at 3965 on the big block's).
 * - The far three (short, middle, tall) stand from the start: the way home (js/winter-walk.js, the
 *   rightmost six platforms) pays its three motes on them, and game.js reads the platforms once when
 *   the leg starts. Cleops' and mackenzie's pictures show them hanging on the way out; ours.
 * - The passage to Winter Haven is the white oval at x 4670 in every picture, past the big block's
 *   ledge (the recording 2Xko9Hy-cLE 1:32-1:34: Lily stands on the block, then jumps into it).
 * Ours (no source shows them): the walk lines. The floor's on Cleops' feet (Walk2 y 623 at x 84,
 * Walk3 y 603 at x 2092) and level from there; each ledge's along the middle of its lit top; each
 * fallen icicle's 18 px under its cap's top (Cleops' feet on the tall far one, Walk8). The blizzard
 * bank at the far end (freeze_single_v1_al1) is placed by hand over where the picture fades to white.
 */
const WB = Object.freeze({ l: -3000, r: 3000, t: -700, b: 0 });
export const WINTER_WALK_BOUNDS = WB;
/** Picture px to world. */
const wx = (px) => Math.round(px + WB.l);
const wy = (py) => Math.round(py + WB.t);
export const WINTER_WALK_FLOOR_Y = WINTER_WALK_START.y;
/** The floor's line in picture px: level at the camp, down 16 px to Cleops' feet in Walk3, level on. */
const FLOOR_PX = Object.freeze([[0, 619], [1000, 619], [2000, 603], [6000, 603]]);
/** The floor's walk line (world y) at world x. */
export function winterWalkFloorAt(x) {
  const px = x - WB.l;
  for (let i = 1; i < FLOOR_PX.length; i += 1) {
    const [x0, y0] = FLOOR_PX[i - 1];
    const [x1, y1] = FLOOR_PX[i];
    if (px <= x1 || i === FLOOR_PX.length - 1) return wy(y0 + (y1 - y0) * Math.min(1, Math.max(0, (px - x0) / (x1 - x0))));
  }
  return WINTER_WALK_FLOOR_Y;
}
/**
 * The floor in short runs (the route spreads its motes over platforms; the first run is centred on
 * the source start, so the walk begins there). The last three runs frame the far pillars so the way
 * home (the rightmost six) starts on the floor past the big block, pays on the three pillars and
 * leaves from the blizzard.
 */
export const WINTER_WALK_FLOOR_BREAKS = Object.freeze([0, 250, 600, 950, 1300, 1650, 2000, 2350, 2700, 3050, 3400, 3750, 4100, 4450, 4700, 5250, 5650, 6000].map(wx));
/** The two cliff ledges you climb to (their lit tops) and the big block's upper step. */
export const WINTER_WALK_LEDGES = Object.freeze([
  Object.freeze({ id: 'plat_ww_cliff_ledge', x1: wx(2470), x2: wx(2890), y: wy(334) }),
  Object.freeze({ id: 'plat_ww_block_ledge', x1: wx(4180), x2: wx(4535), y: wy(262) }),
  Object.freeze({ id: 'plat_ww_block_step', x1: wx(4508), x2: wx(4562), y: wy(155) }),
]);
/**
 * The three far pillars, short, middle and tall (Cleops' Winter Walk8): centre x, walk line, half
 * width, deco id, and how far each one's art drops (px) from where it hangs to where it stands.
 * Austin 2026-12-29: they hang from the overhang (mackenzie's picture, feet at y 108, 206, 239)
 * until you come back from Winter Haven, then stand in the snow as Cleops' pictures show them (feet
 * at 893, 844, 794); features/rebuilt-rooms-feature.js moves them and keeps their caps out of
 * reach until then. The art is laid out hanging.
 */
export const WINTER_WALK_PILLARS = Object.freeze([
  Object.freeze({ x: wx(5137), top: wy(468), half: 78, id: 'walk_pillar_1', drop: 893 - 108 }),
  Object.freeze({ x: wx(5358), top: wy(368), half: 87, id: 'walk_pillar_2', drop: 844 - 206 }),
  Object.freeze({ x: wx(5622), top: wy(248), half: 99, id: 'walk_pillar_3', drop: 794 - 239 }),
]);
/** The pillar platforms' ids (plat_ww_pillar_N), out of the street until the way home. */
export const WINTER_WALK_PILLAR_PLATFORM = (i) => `plat_ww_pillar_${i + 1}`;
/**
 * G962: the passage to Winter Haven, the oval at x 4670 (y 30-135) in every picture. The point is
 * the foot of the drawn oval (game.js spawnWinterPortal), its middle 18 px over the picture's. Lily
 * jumps into it off the big block's upper step (the recording 1:32-1:34), and any part of her that
 * meets it is enough (winterWayOut).
 */
export const WINTER_WALK_PASSAGE = Object.freeze({ x: wx(4665), y: wy(140) });
/**
 * #2151: the oval meets the whole avatar, not a point at the feet. It was a circle of 62 round the
 * feet, and every jump off the upper step, the one Lily makes, went over it. The avatar's box is
 * the client's: 66 wide (AbstractAvatarView.as 141 hit_box_width) and 111 from feet to head top.
 */
const AVATAR_HALF_W = 33;
const AVATAR_H = 111;
export const WINTER_PASSAGE_OVAL = Object.freeze({ half: 29, top: wy(30), bottom: wy(135) });
/**
 * #2151: the way home is the blizzard itself, at any height. The recording 2Xko9Hy-cLE (2:56-3:00)
 * steps right off the tall pillar and is already fading at its edge, gone before she falls. It was
 * one spot on the floor inside the bank (62 round x 5825), so whoever stepped or jumped off the
 * pillar flew over it and landed past it, out of sight in the white against the street's end. A
 * step clear of the tall pillar's cap, so you can stand anywhere on it and take its mote.
 */
export const WINTER_WAY_HOME_X = WINTER_WALK_PILLARS[2].x + WINTER_WALK_PILLARS[2].half + 24;
/** The avatar fades over this far before the blizzard takes it (half gone at the cap's edge, as in the recording). */
export const WINTER_HOME_FADE_PX = 60;
/** Whether the avatar's feet (street units, 0,0 the street's top left) are in the blizzard at the far end. */
export const inWinterBlizzard = (x) => x + WB.l >= WINTER_WAY_HOME_X;
/** Whether the avatar (feet, street units) has met the walk's way out: the oval on the way out, the blizzard on the way home. */
export function winterWayOut(stage, x, y) {
  if (stage === 'return') return inWinterBlizzard(x);
  if (stage !== 'surface') return false;
  const top = y + WB.t - AVATAR_H;
  return Math.abs(x + WB.l - WINTER_WALK_PASSAGE.x) <= WINTER_PASSAGE_OVAL.half + AVATAR_HALF_W
    && y + WB.t >= WINTER_PASSAGE_OVAL.top && top <= WINTER_PASSAGE_OVAL.bottom;
}
/**
 * G472: the icicles that fall, as they hang in mackenzie's picture (deco ids walk_icicle_N), and
 * where Cleops' pictures have each one landed: x, the cap's top as it hangs (world, above the
 * street's top: the pictures cut them), how much of it shows (h, its tap box), how far it drops, and
 * the walk line on its cap once down.
 */
const icicle = (id, px, capPx, h, landCapPx, half) => Object.freeze({
  id,
  x: wx(px),
  top: wy(capPx),
  h,
  drop: landCapPx - capPx,
  stand: Object.freeze({ x1: wx(px) - half, x2: wx(px) + half, y: wy(landCapPx + 18) }),
});
export const WINTER_WALK_ICICLES = Object.freeze([
  icicle('walk_icicle_1', 2244, 163 - 454, 163, 320, 80),
  icicle('walk_icicle_2', 2330, 233 - 452, 233, 455, 80),
  icicle('walk_icicle_3', 3019, 161 - 467, 161, 455, 82),
  icicle('walk_icicle_4', 3780, 119 - 467, 119, 458, 82),
  icicle('walk_icicle_5', 3965, 243 - 597, 243, 342, 105),
]);
/** The camp at the left end: the campfire (measured, x 189) and the teepee (x 343). */
export const WINTER_WALK_CAMP = Object.freeze({ fire: wx(189), tent: wx(343) });
/**
 * G352: the walk's caption, read off URvonb's snap (Flickr 8264519059, snap 111722-054d9a5777,
 * 2012-10-14) and reelasitgets' (Flickr 8273330942, 2012-12-14), reference only. No GSJS text:
 * it was deco sign text placed in the lost template (the client's Deco sign_txt,
 * DecoRenderer.as 287-311), so it stays put as you walk: both pictures show it at the same spot,
 * dark grey, centred in four lines, just right of the hollow two-trunk tree past the camp,
 * about 140 px above the floor. Drawn by features/rebuilt-rooms-feature.js.
 * Austin 2026-10-28: one-off approval.
 */
export const WINTER_WALK_CAPTION = Object.freeze({
  lines: Object.freeze(['Have you ever heard the', 'ding-a-ling-ling sound', 'icicles make when you', 'tappity-tap them?']),
  x: -1545,
  y: winterWalkFloorAt(-1545) - 150,
  fill: 0x3a3836,
});
export const WINTER_WALK_SOURCE_LINE =
  'reconstruction: Winter Walk (LIFH2AKJ5I735SV, not in tinyspeck/glitch-locations); measured from mackenzie\'s whole-street picture (eleven-snaps), Cleops\' 2013-01-26 snaps and Lily Linguistic\'s recording 2Xko9Hy-cLE, reference only; CC0 Alakol, Heights, Juju camp and Uralia decos';

/** The blizzard bank over the far end, where the picture fades to white (freeze_single_v1_al1), layer px. */
function walkFogDecos(front) {
  const rows = front
    ? [[6020, 720, 760, 420, false], [5990, 450, 620, 360, true]]
    : [[5820, 640, 900, 460, false], [5960, 520, 1000, 560, true], [6000, 330, 900, 460, false], [5880, 260, 760, 380, true]];
  return rows.map(([x, y, w, h, flip], i) => ({ sprite: 'freeze_single_v1_al1', x, y, w, h, z: i, r: 0, ...(flip ? { flip: true } : {}) }));
}

/** A cap's foot over its pillar at height `at`: as far under the walk line as in the picture, sized with the pillar. */
export const havenCapFoot = (foot, at) => at.walk + (foot - HAVEN_SHORT_WALK) * at.k;
const HAVEN_SHORT_WALK = HAVEN_PILLARS[0].at[0].walk;

/** The measured layers (js/measured-room.js), in picture px: the street's own size, so no parallax. */
function walkLayers() {
  const layers = measuredStreet(WALK_LAYOUT, { tsid: WINTER_WALK_TSID, label: WINTER_WALK_LABEL }).layers;
  const out = [];
  let z = -layers.length - 2;
  for (const { filters, ...l } of layers) {
    if (l.id === 'middleground') continue;
    out.push({ ...l, filters, id: l.id.replace('T_measured_', 'T_ww_'), z: z++ });
  }
  const W = WB.r - WB.l;
  const H = WB.b - WB.t;
  out.push({ id: 'T_ww_fog', name: 'blizzard', z: z++, w: W, h: H, decos: walkFogDecos(false) });
  // The middleground stays unfiltered (its matrix also colours the avatar): the campfire, as it burns.
  out.push({ id: 'middleground', name: 'middleground', z: 0, w: W, h: H, decos: [
    // Middleground decos are in street units, as the platforms (Glitch's own street files).
    { sprite: 'juju_grandma_campfire_01a_al1', x: WINTER_WALK_CAMP.fire, y: wy(642), w: 130, h: 127, z: 0, r: 0, id: 'campfire', animated: true },
  ] });
  out.push({ id: 'T_ww_fog_front', name: 'blizzard front', z: 1, w: W, h: H, decos: walkFogDecos(true) });
  return out;
}

export function winterWalkStreet() {
  const breaks = WINTER_WALK_FLOOR_BREAKS;
  const platforms = [];
  for (let i = 0; i + 1 < breaks.length; i += 1) {
    platforms.push({ id: `plat_ww_floor_${i + 1}`, x1: breaks[i], y1: winterWalkFloorAt(breaks[i]), x2: breaks[i + 1], y2: winterWalkFloorAt(breaks[i + 1]), pc_perm: -1 });
  }
  for (const l of WINTER_WALK_LEDGES) platforms.push(plat(l.id, l.x1, l.x2, l.y));
  WINTER_WALK_PILLARS.forEach((p, i) => platforms.push(plat(WINTER_WALK_PILLAR_PLATFORM(i), p.x - p.half, p.x + p.half, p.top)));
  return shell({
    source: WINTER_WALK_SOURCE_LINE,
    tsid: WINTER_WALK_TSID,
    label: WINTER_WALK_LABEL,
    bounds: WB,
    platforms,
    layers: walkLayers(),
    gradient: { top: WALK_LAYOUT.sky[0], bottom: WALK_LAYOUT.sky[1] },
    why: {
      street: 'winter_walk.js:24-33 (LIFH2AKJ5I735SV) and inc_data_maps_prod.js:17936 (hub 61); no location XML.',
      bounds: 'mackenzie\'s whole-street picture at 1 to 1: 6000 x 700, the standard -3000..3000 onStarted\'s -2875,-81 needs (winter_walk.js:105), its floor 81 over the bottom where Cleops\' feet stand.',
      layout: 'Measured from the picture (js/winter-walk-art.js): the camp (campfire, teepee) where you start, a wood of bare dead trees and snowy scrub, the caption, two snowy trees, a cliff with a snowy ledge, the streaked basalt overhang hung with big icicles, the big block with its ledges under the white oval of the passage, and at the far end three icicle pillars before the blizzard; firs and white hills behind.',
      route: 'js/winter-walk.js runs the timed route: motes spread over the platforms, the passage to Winter Haven in the oval past the big block, and the way home past the three far pillars.',
      icicles: 'G472: walk under one of the five big icicles and it falls, landing where Cleops\' pictures show it (js/winter-icicles.js; the recording 2Xko9Hy-cLE).',
      notBuilt: 'G472 is built. The far three icicles hang until you come back from Winter Haven, then stand, as the pictures show; nothing shows them falling, so they are simply down when you come back.',
      caption: 'The pictures\' caption line is drawn at the same spot by features/rebuilt-rooms-feature.js (WINTER_WALK_CAPTION; Austin 2026-10-28: one-off approval).',
    },
  });
}

/* ------------------------------------------------------------------ */
/* Winter Haven                                                        */
/* ------------------------------------------------------------------ */

/**
 * 2026-12-29 (Austin: rooms measured, not redrawn): Winter Haven is mackenzie's whole-street picture
 * (eleven-snaps, Winter Haven_mackenzie.png, 1500 x 900, reference only) measured piece by piece:
 * js/winter-haven-art.js holds where each of Tiny Speck's own pieces stands, in the picture's px, 1 to
 * 1 (the ladder, the pipes and the boardwalk planks come out at their own size; a player in Cleops'
 * pictures is 108 px tall). So the street is 1500 x 900, its top left the picture's.
 * - The two snowy trees are Tiny Speck's own: tree_bare_tall_1 trunks with tree_stack_branch_*
 *   branches and snow_cap_* / snow_plat_* snow laid on them. G922's made trees (gz_ai_wh_*) are not
 *   used any more.
 * - The three pillars are Alakol's icicles stood on end in clusters of ladder_pipe_1 drums. Cleops'
 *   pictures and Lily Linguistic's recording (2Xko9Hy-cLE, 1:34-2:44) show them short, tall, short as
 *   you arrive, and the recording shows them still all the way through (she stands on each and they
 *   do not move); mackenzie's picture has the middle one down at the others' height, and Cleops' show
 *   the left one higher and the middle one up near the ceiling or sunk into its drums. Austin's ruling
 *   (2026-12-29) keeps them still, as that recording shows them (the middle one 136 px up from
 *   mackenzie's, Cleops' Winter Haven3 with a player on it).
 *   Until you jump into an icicle on a branch (I1055, Austin 2026-12-30): a second recording
 *   (WlAMZpSGPgQ) shows each pillar burn away and come back at its next height, js/winter-haven-pillars.js.
 * Ours (no source shows them): the walk lines. The boardwalk's runs on the feet of players in Cleops'
 * pictures (y 703); each pillar's along the front of its cap's lit top (the feet on the tall one in
 * Winter Haven3 stand 17 px under the cap's top, a short one is a few px lower here so the remake's
 * jump, 141 px at most, reaches it from the boardwalk as Lily's did); the EXIT ladder's top, the exit
 * spot, where the ladder goes up behind the rock under the sign.
 */
export const WINTER_HAVEN_BOUNDS = Object.freeze({ l: -750, r: 750, t: -900, b: 0 });
const HB = WINTER_HAVEN_BOUNDS;
/** Picture px to world. */
const hx = (px) => Math.round(px + HB.l);
const hy = (py) => Math.round(py + HB.t);
/** The boardwalk you arrive on and walk (players' feet in Cleops' Winter Haven2, y 703). */
export const WINTER_HAVEN_BOARDWALK_Y = hy(703);
/** In three runs, so the route's motes spread over it (game.js winterRouteCandidates); you arrive on the first. */
export const WINTER_HAVEN_BOARDWALK_BREAKS = Object.freeze([hx(0), hx(500), hx(1000), hx(1500)]);
/**
 * The pillars as you arrive, left to right: centre x, the walk line on the cap, its half width, the deco's
 * id (js/winter-haven-pillars.js). A short cap is 146-148 px wide; the line stops 12 px inside its drawn edge.
 */
export const WINTER_HAVEN_PILLARS = Object.freeze([
  ...HAVEN_PILLARS.map((p) => Object.freeze({ x: hx(p.x), top: hy(p.at[p.start].walk), half: p.at[p.start].half, id: p.id })),
]);
/** The pieces the haven moves that the measured layout doesn't name: [piece, x, foot, id]. */
const HAVEN_NAMED = Object.freeze([
  ['icicle_1a_al1', 1233.2, 304.3, 'haven_twig_4'],
  ['icicle_1a_al1', 1231.8, 297.3, 'haven_twig_4b'],
  ['icicle_1a_al1', 1167.5, 146.5, 'haven_big_icicle'],
]);
/** The EXIT ladder (ladder_tilt_wood_1, x 1443): from the boardwalk up to where it goes behind the rock. */
export const WINTER_HAVEN_LADDER = Object.freeze({ id: 'ladder_wh_exit', x: hx(1443), y: WINTER_HAVEN_BOARDWALK_Y, w: 60, h: 703 - 280 });
/** The exit spot at the ladder's top, under the sign: the route's highest platform, where game.js puts the way out. */
export const WINTER_HAVEN_LANDING = Object.freeze({ x1: hx(1410), x2: hx(1476), y: hy(300) });
/** The sign's word, as the client drew a deco's sign text (DecoRenderer.as 287-311); world x, y of its middle. */
export const WINTER_HAVEN_EXIT_SIGN = Object.freeze({ text: 'EXIT', x: hx(1448), y: hy(210), size: 30, r: -2, fill: 0xb4aebb });
export const WINTER_HAVEN_SOURCE_LINE =
  'reconstruction: Winter Haven (LIFNNTRK1073PQ6, not in tinyspeck/glitch-locations); measured from mackenzie\'s whole-street picture (eleven-snaps), Cleops\' 2013-01-26 snaps and Lily Linguistic\'s recording 2Xko9Hy-cLE, reference only; CC0 Alakol, heights and wood decos';

/** The measured layers (js/measured-room.js), in picture px: the street's own size, so no parallax. */
function havenLayers() {
  const layout = {
    ...HAVEN_LAYOUT,
    layers: HAVEN_LAYOUT.layers.map((l) => ({
      ...l,
      // The pillars as Lily's recording and Cleops' pictures have them, short, middle, short.
      decos: l.decos.map((d) => {
        const p = HAVEN_PILLARS.find((q) => q.id === d[7]);
        const cap = HAVEN_PILLARS.find((q) => `${q.id}_cap` === d[7]);
        const at = (p || cap)?.at[(p || cap).start];
        if (p) return [d[0], d[1], at.foot, at.w, at.h, ...d.slice(5)];
        if (cap) return [d[0], d[1], havenCapFoot(d[2], at), d[3] * at.k, d[4] * at.k, ...d.slice(5)];
        const named = HAVEN_NAMED.find(([piece, x, y]) => piece === d[0] && x === d[1] && y === d[2]);
        return named ? [...d.slice(0, 7), named[3]] : d;
      }),
    })),
  };
  const layers = measuredStreet(layout, { tsid: WINTER_HAVEN_TSID, label: WINTER_HAVEN_LABEL }).layers;
  // The fourth pillar, out of sight until its icicle has come down (in the pillars' own layer, behind the boardwalk).
  const f = HAVEN_FOURTH;
  const own = layers.find((l) => l.decos.some((d) => d.id === 'haven_pillar_1'));
  own.decos.push({ sprite: 'icicle_1a_al1', x: f.x, y: f.foot, w: f.w, h: f.h, z: own.decos.length + 1, r: 0, id: f.id, hidden: true });
  return layers.map(({ filters, ...l }) =>
    // The middleground stays unfiltered: its matrix also colours the avatar.
    l.id === 'middleground' ? l : { ...l, filters, id: l.id.replace('T_measured_', 'T_wh_') });
}

export function winterHavenStreet() {
  const platforms = [];
  const b = WINTER_HAVEN_BOARDWALK_BREAKS;
  for (let i = 0; i + 1 < b.length; i += 1) platforms.push(plat(`plat_wh_boardwalk_${i + 1}`, b[i], b[i + 1], WINTER_HAVEN_BOARDWALK_Y));
  WINTER_HAVEN_PILLARS.forEach((p, i) => platforms.push(plat(`plat_wh_pillar_${i + 1}`, p.x - p.half, p.x + p.half, p.top)));
  platforms.push(plat('plat_wh_landing', WINTER_HAVEN_LANDING.x1, WINTER_HAVEN_LANDING.x2, WINTER_HAVEN_LANDING.y));
  return shell({
    source: WINTER_HAVEN_SOURCE_LINE,
    tsid: WINTER_HAVEN_TSID,
    label: WINTER_HAVEN_LABEL,
    bounds: HB,
    platforms,
    layers: havenLayers(),
    ladders: [{ ...WINTER_HAVEN_LADDER }],
    gradient: { top: HAVEN_LAYOUT.sky[0], bottom: HAVEN_LAYOUT.sky[1] },
    why: {
      street: 'winter_walk.js:31-34 (LIFNNTRK1073PQ6) and inc_data_maps_prod.js:17934 (hub 61); no location XML.',
      bounds: 'mackenzie\'s whole-street picture at 1 to 1 (its pieces at their own size, a player 108 px tall): 1500 x 900.',
      layout: 'Measured from the picture (js/winter-haven-art.js): a basalt wall with icicles and two pipes hanging from the cave roof, two snowy trees, a plank boardwalk on trestles over snowy rubble, three snow pillars on clusters of drums, and at the right the EXIT ladder up behind the rock under its sign.',
      route: 'You arrive on the boardwalk at the left; js/winter-walk.js puts the haven motes over the boardwalk and the pillars, and the way out at the ladder\'s top.',
      pillars: 'Short, middle, short as you arrive, as Lily Linguistic\'s recording (2Xko9Hy-cLE) and Cleops\' Winter Haven and Winter Haven2 show them. A jump into an icicle on a branch burns one away, and it comes back at its next height (WlAMZpSGPgQ; js/winter-haven-pillars.js).',
      notBuilt: 'The low icicles on the branches lie on the boardwalk in Cleops\' Winter Haven3, 4 and 7; the recording shows them stay up, so that is not built.',
    },
  });
}

export const winterWalkIndexEntry = (street) => indexRow(street);
export const winterHavenIndexEntry = (street) => indexRow(street);

/** Nothing spawns on either (setupWinterWalkStage clears the street; this keeps the fallback population out). */
export function winterStreetEcology(tsid) {
  if (isWinterWalkTsid(tsid)) return { label: WINTER_WALK_LABEL, sourceTsid: WINTER_WALK_SOURCE_TSID, counts: {}, quoins: 0, companions: false, reconstructed: true };
  if (isWinterHavenTsid(tsid)) return { label: WINTER_HAVEN_LABEL, sourceTsid: WINTER_HAVEN_SOURCE_TSID, counts: {}, interior: true, interiorWhy: 'a cave (Cleops\' snaps)', quoins: 0, companions: false, reconstructed: true };
  return null;
}
