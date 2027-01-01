/**
 * The Group Hall lot (street-projects audit 2026-11-11, gap 1): the roped-off plot with its
 * house-and-hammer sign that offered a group hall on a public street, drawn from Tiny Speck's own
 * art (CC0). Pure data and helpers; features/street-jobs-feature.js draws it and runs its verb.
 *
 * Source (glitch-GameServerJS and glitch-items, CC0):
 * - items/group_hall_lot_marker.js: label "Group Location Marker" (3), description "If you're up
 *   for it, you can build a Group Location here!" (8), in_background (134), verb talk_to "talk to",
 *   tooltip "Build a new Group Hall", enabled while it has a job to offer (hasJobs, 39-61), getAssetInfo box {x:-311, y:-115, w:621, h:115} (119).
 * - items/include/jobs.js canOffer 104-106: only the lot offers a group hall (job type 3); the Street
 *   Spirit offers types 1, 2 and 4. offerJobs 124-158: a given job first, else the first open one.
 * - quests/quest.js 1830-1840: a finished hall hides the lot (setAndBroadcastState 'visible:false').
 *   1846-1859 then names the hall's location after its group ("A Private Group" for a private
 *   one) and makes the group its owner. The hall's own street is not in the archive (G331), so
 *   here the finished lot stays and says whose hall it is (G1301, #696, Austin 2026-11-25).
 * - group_hall_lot_marker.swf (one frame, no states): DefineShape4 1, the roped plot, at (0, 0);
 *   DefineSprite 3 "interaction_target", the sign, at (1483, 135) twips. The client hit-tests an
 *   item by its interaction_target, so the sign is what you click. Rendered by
 *   tools/group-hall-lot-art/build.mjs.
 * - The archived location objects (streets/mnt/stos/location_data, L*.xml) list one "Group Hall Lot
 *   Marker" on Estevan Hummock, Bailestorth Shin, Waylon Way, Archimedes Acres, Welldale,
 *   Hellenturret Pass, Evanfell Craine, Doon Way and Fairgower Lane: the connecting streets of nine
 *   of the catalog's ten halls. The tenth, Addingfoot Trip, was built before the snapshot (the lot is
 *   on it, roped and queued, in the GlitchAddict video PUzIKuL2tPo "New Group Halls"), so its lot
 *   was already hidden. The markers' x/y were on item records that were never archived (as the
 *   Qurazy markers', tools/build-qurazy-markers.mjs), so the street's placement plan picks a floor
 *   run as wide as the rope.
 */

import { featureHooksChanged } from './feature-host.js?v=658580e9';

/** The item class (its band, verbs and target classId). */
export const LOT_CLASS = 'group_hall_lot_marker';

/**
 * Where js/street-ecology.js's placement plan finds the lot: a floor run the rope's width, kept off
 * signposts, doors and ladder feet as big scenery is (height: the stage's 115 px, getAssetInfo h).
 */
export const LOT_PLACEMENT = Object.freeze({ key: 'group-hall-lot', count: 1, clearance: 320, footprint: 600, height: 115 });

/**
 * The two pieces in 1x px, each piece's top-left from the item's origin (the stage's bottom
 * centre, where the sign's post meets the ground). Stage 12420 x 2292 twips = 621 x 114.6 px.
 * origin = (310.5, 114.6); plot (0, 0) 621 x 96.4; sign (74.15, 6.75) 85.9 x 107.85.
 */
export const LOT_ART = Object.freeze({
  originX: 310.5,
  originY: 114.6,
  plot: Object.freeze({ url: 'assets/sprites/street-jobs/group_hall_lot_plot@3x.webp', x: -310.5, y: -114.6, w: 621, h: 96.4 }),
  sign: Object.freeze({ url: 'assets/sprites/street-jobs/group_hall_lot_sign@3x.webp', x: -236.35, y: -107.85, w: 85.9, h: 107.85 }),
});

/**
 * The build stages on the lot (ours, inventions hall-build-stages: Grok Bot's job 13 D, research/art-briefs/
 * hall-buildings-2026-12-08, CC0 1.0, tools/hall-art2/build.py). Tiny Speck drew the empty lot and the finished
 * hall but nothing between, so a build ran for hours with no sign of it: stakes and materials once work
 * has begun, half walls with the door frame and a scaffold past a third, the timber frame with bare rafters
 * and a pennant past two thirds (job 15, hall-forest-frame-stage-2026-12-08: job 13's stone walls under a
 * tarp read as the finished stone hut). The three share one canvas (w x h at 1x, the @3x file drawn at it),
 * standing on its bottom, which is `lift` px over the plot's front edge, its middle `dx` from the origin
 * (right of the sign, mirrored with the lot). `urls` are the Forest's; `art` has each region's own (lotStageUrls:
 * the Meadow's, job 17 D, hall-meadow-buildings-2026-12-08, in cream plaster and honey timber on the same
 * canvas). Behind the hall work's switch, as the rest of the hall art.
 */
const stageUrls = (name) => Object.freeze([1, 2, 3].map((n) => `assets/sprites/made/group-hall/${name}_${n}@3x.webp`));
const FOREST_STAGE_URLS = stageUrls('hall_build_stage');
export const LOT_STAGES = Object.freeze({
  urls: FOREST_STAGE_URLS,
  art: Object.freeze({ forest: FOREST_STAGE_URLS, meadow: stageUrls('hall_meadow_stage') }),
  w: 416,
  h: 360,
  dx: 70,
  lift: 45,
});
/** PURE: the stage pictures for a lot whose hall has `art` ('forest' or 'meadow'; any other, the Forest's). */
export const lotStageUrls = (art) => LOT_STAGES.art[art] || LOT_STAGES.urls;
/** The plot's front edge from the origin (LOT_ART.plot's bottom). */
export const LOT_PLOT_FRONT = LOT_ART.plot.y + LOT_ART.plot.h;

/** PURE: the stage (0 none, 1, 2, 3) a build `progress` (0 to 1, over all its phases) shows. */
export function lotStage(progress) {
  const p = Number(progress) || 0;
  if (p <= 0) return 0;
  return p >= 2 / 3 ? 3 : p >= 1 / 3 ? 2 : 1;
}

/**
 * The hall build's thought icon (ours, inventions hall-build-stages, CC0 1.0, tools/hall-art2/build.py):
 * what each player working a hall's build thinks of, in the work bubble over them and on the build
 * window. The 2011 video (GlitchAddict, "New Group Halls ~ Beta ~") shows a pale blue orb; the plan's
 * note said a domed hall. Both are Grok Bot's job 22 (research/art-briefs/hall-icons-redraw-2026-12-08),
 * redrawn from CC0 references only. ?hallicon=orb|dome, the dome by default. 40 x 40 at 1x.
 */
export const HALL_ICONS = Object.freeze({
  orb: 'assets/sprites/made/group-hall/hall_icon_orb@3x.webp',
  dome: 'assets/sprites/made/group-hall/hall_icon_dome@3x.webp',
});
export const HALL_ICON_DEFAULT = 'dome';
export const HALL_ICON_SIZE = 40;

/** PURE: the icon a page asks for (?hallicon=orb|dome), else the default. */
export function hallIconChoice(search = globalThis.location?.search || '') {
  try {
    const v = String(new URLSearchParams(search).get('hallicon') || '');
    return HALL_ICONS[v] ? v : HALL_ICON_DEFAULT;
  } catch {
    return HALL_ICON_DEFAULT;
  }
}
export const hallIconUrl = (search) => HALL_ICONS[hallIconChoice(search)];

/**
 * The hall's mascot (ours, inventions hall-mascot: Grok Bot's job 14 F, CC0 1.0, tools/hall-art2/build.py): a
 * small furry keeper who idles by the door in the hall room (between it and the vault), waves when clicked and sleeps at night.
 * Off unless the page asks (?hallmascot=1; QA ?hallmascot=sleep forces the night pose): Austin has not
 * chosen it for the halls. The three poses share one canvas, w x h at 1x, standing on its bottom.
 */
export const HALL_MASCOT = Object.freeze({
  urls: Object.freeze({
    idle: 'assets/sprites/made/group-hall/hall_mascot_idle@3x.webp',
    wave: 'assets/sprites/made/group-hall/hall_mascot_wave@3x.webp',
    asleep: 'assets/sprites/made/group-hall/hall_mascot_asleep@3x.webp',
  }),
  w: 69,
  h: 66,
  fromDoor: 170,
  waveMs: 1600,
});

/** PURE: whether the page shows the mascot (?hallmascot=1, or =sleep), and whether it forces sleep. */
export function hallMascotChoice(search = globalThis.location?.search || '') {
  try {
    const v = String(new URLSearchParams(search).get('hallmascot') || '');
    return { on: v === '1' || v === 'sleep', sleep: v === 'sleep' };
  } catch {
    return { on: false, sleep: false };
  }
}

/** PURE: the pose at a moment: waving within waveMs of a click, asleep at night, else idle. */
export function hallMascotPose({ now = 0, wavedAt = -Infinity, night = false } = {}) {
  if (now - wavedAt < HALL_MASCOT.waveMs) return 'wave';
  return night ? 'asleep' : 'idle';
}

/** The sign's centre from the origin (its post's foot is at y 0): the hit box and the bubble go there. */
export const LOT_SIGN_X = LOT_ART.sign.x + LOT_ART.sign.w / 2;

/**
 * Half-widths of the street's planned things that would hide the sign (the planner's own groups,
 * drawn in front of the background band): the sign is what you click, so it must stay clear.
 */
export const LOT_SIGN_BLOCKERS = Object.freeze({ shrine: 70, vendor: 60, trees: 55, rocks: 55, gardens: 140 });

/**
 * The finished hall on its lot (Austin 2026-12-07, "shouldn't it look like a building to enter?";
 * Glitch hid the lot when the hall was finished, quest.js 1831-1863, and its POL had no outside
 * art, so the building is ours, inventions group-hall-lot-building): the hall's own building as it stands now, Tiny Speck's group hall
 * placeholders (bldg_ext_apt.swf, CC0): the shack while the hall is new, the clubhouse once the
 * Community Garden is built, the mansion once the Mining Area is (as js/group-hall-upgrades.js
 * HALL_BUILDINGS puts the clubhouse and the mansion on the hall's street). w x h is the art's placed
 * size (half its 2x PNG), foot how far above its bottom the floor line is, door the door's middle
 * from the art's centre. Each stands at most LOT_BUILDING_W wide, on the lot's middle. Every hall lot is
 * in the Forest or the Meadow, and each region has its own buildings now (js/group-hall-upgrades.js
 * hallOwnBuildings, jobs 13 and 17), so these stand in only for a lot in neither.
 */
export const LOT_BUILDINGS = Object.freeze({
  0: Object.freeze({ sprite: 'group_hall_shack_placeholder_bea1', w: 667, h: 350, foot: 26, door: -54, name: 'shack' }),
  1: Object.freeze({ sprite: 'group_hall_clubhouse_placeholder_bea1', w: 654, h: 498, foot: 30, door: -50, name: 'clubhouse' }),
  2: Object.freeze({ sprite: 'group_hall_mansion_placeholder_bea1', w: 733, h: 700, foot: 6, door: -98, name: 'mansion' }),
});
export const LOT_BUILDING_W = 600;
/**
 * How far behind the walk line a building's own floor line (`foot`) stands (Austin 2026-12-08, the
 * Addingfoot Trip party picture: "the players are too high above the ground, which makes them look
 * floating"). Tiny Speck stood a building's drawn base behind the walk line, so the path shows between
 * a player's feet and the wall: the POL house doors on Pitchen Lilliputt (door_asset_house_*) 16 to 45
 * px, the house fronts on Oppidan Avenue 21 to 23, the Community Machine Room hut on Otterlane, Canary
 * Send and Middle Valley Clearing 20 to 34. Until this the art sank 6 px into the ground (foot + 6), so
 * the wall's foot was under the players' feet and they stood above it. The hall street's buildings
 * stand back as far (group-hall-upgrades HALL_SETBACK).
 */
export const LOT_BUILDING_SETBACK = 24;

/** PURE: the building's art top from the lot's floor line (px, up negative): its foot LOT_BUILDING_SETBACK behind the walk. */
export function lotBuildingTop(building) {
  return -building.ph + Math.round(((Number(building.foot) || 0) - LOT_BUILDING_SETBACK) * (Number(building.scale) || 1));
}
/**
 * The building's name sign (ours, inventions group-hall-interior-art: Grok Bot's hall pack, D1, CC0 1.0,
 * tools/hall-art/build.py): a carved board hung from a log beam on two posts, the group's name in `text`
 * (its panel's flat middle, 1x px from the art's top-left), drawn at `scale` (w, h: as drawn) so it
 * stands between the building and a spirit's walk. Tiny Speck's wide blank sign stood in before.
 */
export const LOT_NAME_SIGN = Object.freeze({ url: 'assets/sprites/made/group-hall/hall_name_sign_post@3x.webp', art: Object.freeze({ w: 294, h: 230 }), scale: 0.8, w: 235, h: 184, gap: 8, signClass: 'deco_sign_vag_mud', text: Object.freeze({ x: 71, y: 96, w: 156, h: 32 }) });

/**
 * #1336 (I493): directional multi-arm road signpost mounted inside the existing carved lot sign's
 * footprint (LOT_NAME_SIGN, 235 x 184, so lotFit needs no 4th footprint). The carved top board
 * carries the group's name (y -184..-66); wooden directional arrow arms sprout dynamically on a
 * centre timber rail in the open bay beneath it (zoneTop..zoneBottom), scaling cleanly for 1, 2,
 * 3 or more built annexes without overlapping or overflowing the lot sign area.
 */
export const LOT_SIGNPOST = Object.freeze({
  maxW: LOT_NAME_SIGN.w - 8,
  halfW: Math.floor((LOT_NAME_SIGN.w - 8) / 2),
  zoneTop: -66,
  zoneBottom: -5,
  postW: 10,
  minArmW: 78,
  maxArmW: 110,
  arrowTip: 12,
  maxArmH: 22,
  minArmH: 10,
  maxArms: 5,
  maxLabelChars: 16,
  palette: Object.freeze({
    postFill: 0x5d3d20,
    postShade: 0x452b14,
    postStroke: 0x331d0c,
    armFill: 0x6b4524,
    armBevel: 0x875b33,
    armShade: 0x523318,
    armStroke: 0x36200d,
    nail: 0xd8b473,
    textFill: 0xfdf6e6,
    textStroke: 0x2e1b0b,
  }),
});

/** Standard built-in destinations that can sprout arms on a Group Hall lot signpost. */
export const LOT_SIGNPOST_DESTINATIONS = Object.freeze({
  hall: Object.freeze({ id: 'hall', label: 'Hall', verbId: 'enter', kind: 'hall' }),
  backyard: Object.freeze({ id: 'backyard', label: 'Backyard', verbId: 'enter_backyard', kind: 'annex' }),
  library: Object.freeze({ id: 'library', label: 'Library', verbId: 'enter_library', kind: 'annex' }),
});

/**
 * PURE (#1336): formats a directional signpost arm label: trims whitespace, removes em-dashes and
 * en-dashes so no player-facing copy contains them, and truncates cleanly with ASCII "...".
 */
export function formatSignpostArmLabel(label, maxChars = LOT_SIGNPOST.maxLabelChars) {
  const limit = Math.max(4, Math.floor(Number(maxChars) || LOT_SIGNPOST.maxLabelChars));
  const clean = String(label || '').replace(/[\u2014\u2013]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= limit) return clean;
  return `${clean.slice(0, Math.max(1, limit - 3)).trimEnd()}...`;
}

/**
 * PURE (#1336): builds the ordered list of directional signpost destinations for a built Group Hall
 * lot (Hall, optional Backyard, optional Library, plus any future annexes passed in `annexes`).
 */
export function lotSignpostDestinations({ hall = true, backyard = false, library = false, annexes = [] } = {}) {
  const out = [];
  const seen = new Set();
  const push = (entry) => {
    if (!entry) return;
    const id = String(entry.id || '').trim();
    const label = formatSignpostArmLabel(entry.label || id);
    if (!id || !label || seen.has(id)) return;
    seen.add(id);
    out.push(Object.freeze({
      id,
      label,
      rawLabel: String(entry.label || id).trim(),
      verbId: String(entry.verbId || `enter_${id}`),
      kind: entry.kind === 'hall' ? 'hall' : 'annex',
      ...(entry.dir === 1 || entry.dir === -1 ? { dir: entry.dir } : {}),
    }));
  };
  if (hall) push(LOT_SIGNPOST_DESTINATIONS.hall);
  if (backyard) push(LOT_SIGNPOST_DESTINATIONS.backyard);
  if (library) push(LOT_SIGNPOST_DESTINATIONS.library);
  for (const extra of Array.isArray(annexes) ? annexes : []) {
    if (!extra || extra.built === false) continue;
    push(extra);
  }
  return Object.freeze(out);
}

/** PURE (#1336): canonical sync key for a signpost's active arms (triggers redraw when an annex finishes). */
export function lotSignpostKey(destinations) {
  return (Array.isArray(destinations) ? destinations : []).map((d) => `${d?.id || ''}:${d?.label || ''}`).join('|');
}

/**
 * PURE (#1336): computes the directional multi-arm signpost layout inside LOT_NAME_SIGN's footprint.
 * Arms alternate pointing left/right starting with `side` (toward the hall building), scale cleanly
 * for 1, 2, 3 or more destinations, never overlap each other, and never overflow LOT_SIGNPOST bounds.
 */
export function lotSignpostLayout(destinations = [], { side = 1 } = {}) {
  const bounds = Object.freeze({
    l: -LOT_SIGNPOST.halfW,
    r: LOT_SIGNPOST.halfW,
    t: LOT_SIGNPOST.zoneTop,
    b: LOT_SIGNPOST.zoneBottom,
    w: LOT_SIGNPOST.maxW,
    h: LOT_SIGNPOST.zoneBottom - LOT_SIGNPOST.zoneTop,
  });
  const list = (Array.isArray(destinations) ? destinations : [])
    .filter((d) => d && String(d.id || '').trim() && formatSignpostArmLabel(d.label || d.id))
    .slice(0, LOT_SIGNPOST.maxArms);
  const n = list.length;
  if (!n) return Object.freeze({ count: 0, bounds, post: null, arms: Object.freeze([]) });

  const zoneH = bounds.h;
  const gap = n <= 2 ? 5 : n === 3 ? 3 : n === 4 ? 2 : 1;
  const maxFitH = Math.floor((zoneH - gap * (n - 1)) / n);
  const idealH = n === 1 ? 22 : n === 2 ? 20 : n === 3 ? 17 : maxFitH;
  const armH = Math.max(LOT_SIGNPOST.minArmH, Math.min(LOT_SIGNPOST.maxArmH, idealH, maxFitH));
  const stackH = n * armH + (n - 1) * gap;
  const startTop = Math.round(LOT_SIGNPOST.zoneTop + (zoneH - stackH) / 2);
  const baseDir = side < 0 ? -1 : 1;
  const overlap = Math.floor(LOT_SIGNPOST.postW / 2);
  const tip = Math.min(LOT_SIGNPOST.arrowTip, Math.max(8, Math.round(armH * 0.65)));
  const fontSize = armH >= 20 ? 11 : armH >= 16 ? 10 : armH >= 13 ? 9 : 8;

  const arms = list.map((dest, i) => {
    const label = formatSignpostArmLabel(dest.label || dest.id);
    const dir = dest.dir === 1 || dest.dir === -1 ? dest.dir : (i % 2 === 0 ? baseDir : -baseDir);
    const w = Math.max(LOT_SIGNPOST.minArmW, Math.min(LOT_SIGNPOST.maxArmW, Math.round(30 + label.length * 6.4)));
    const top = startTop + i * (armH + gap);
    const bottom = top + armH;
    const y = (top + bottom) / 2;
    const left = dir > 0 ? -overlap : overlap - w;
    const right = dir > 0 ? w - overlap : overlap;
    const textX = dir > 0 ? (left + (right - tip)) / 2 : ((left + tip) + right) / 2;
    const textMaxW = Math.max(24, w - tip - 10);
    const tiltDeg = n <= 2 ? (dir > 0 ? -1.2 : 1.2) : n === 3 ? (dir > 0 ? -0.5 : 0.5) : 0;
    const tiltRad = (tiltDeg * Math.PI) / 180;
    return Object.freeze({
      index: i,
      id: String(dest.id),
      label,
      rawLabel: String(dest.rawLabel || dest.label || dest.id),
      verbId: String(dest.verbId || `enter_${dest.id}`),
      kind: dest.kind === 'hall' ? 'hall' : 'annex',
      dir,
      w,
      h: armH,
      x: 0,
      y,
      top,
      bottom,
      left,
      right,
      tip,
      textX,
      textMaxW,
      fontSize,
      tiltDeg,
      tiltRad,
    });
  });

  const post = Object.freeze({
    x: -Math.floor(LOT_SIGNPOST.postW / 2),
    y: LOT_SIGNPOST.zoneTop,
    w: LOT_SIGNPOST.postW,
    h: zoneH,
  });
  return Object.freeze({ count: n, bounds, post, arms: Object.freeze(arms) });
}

/** PURE (#1336): hit-tests sign-local coordinates (localX, localY) against a signpost layout's arms. */
export function lotSignpostHitArm(layout, localX, localY) {
  if (!layout?.arms?.length || !Number.isFinite(localX) || !Number.isFinite(localY)) return null;
  for (const arm of layout.arms) {
    if (localX >= arm.left && localX <= arm.right && localY >= arm.top && localY <= arm.bottom) return arm;
  }
  return null;
}

/**
 * The building for hall level `level` (0, 1 or 2) at its placed size on the lot: { ...art, scale, pw, ph }.
 * `own` is a hall's own art for that level instead (its region's, js/group-hall-upgrades.js
 * hallOwnBuildings: FOREST_HALL_BUILDINGS or MEADOW_HALL_BUILDINGS, `src` its file, the rest as
 * LOT_BUILDINGS), else Tiny Speck's placeholders.
 * `k` scales it further (a lot's own scale, LOT_FIT_SCALES).
 */
export function lotBuilding(level, own = null, k = 1) {
  const art = own || LOT_BUILDINGS[Math.max(0, Math.min(2, Math.floor(Number(level) || 0)))];
  const scale = Math.min(1, LOT_BUILDING_W / art.w) * (Number(k) > 0 ? Number(k) : 1);
  return { ...art, scale, pw: Math.round(art.w * scale), ph: Math.round(art.h * scale) };
}

/**
 * A lot's own building scale by level (hallfit, Austin 2026-12-08: "shift the trees and new group halls
 * around as you'd recommend"): Welldale's mansion stands at 0.95 (its height reached the Fruit Tree up
 * the bank: no clear spot at full size, tools/hall-lot-fit/sweep.mjs); its shack and clubhouse fit at
 * full size. { job: { level: k } }.
 */
export const LOT_FIT_SCALES = Object.freeze({ 693: Object.freeze({ 2: 0.95 }) });

/** PURE: hall `job`'s building scale at `level` on its lot (LOT_FIT_SCALES), 1 for most. */
export function lotFitScale(job, level) {
  return LOT_FIT_SCALES[String(job || '')]?.[Math.max(0, Math.min(2, Math.floor(Number(level) || 0)))] || 1;
}

/** Where a built hall's shop boxes stand: this far past the building's end, 80 px apart. */
export const LOT_BUILT_SHOP_GAP = 40;

/**
 * The lot's pieces as px from its origin (its middle on the floor) facing right (side 1): the sign
 * you click ({ x, w, h }), the shop's stretch ({ l, r }, its four 60 px boxes) and, for a finished
 * hall, the building ({ l, r, h }). The project look (LOT_ART: the plot and its sign at the left end,
 * the boxes along the rope from the sign), or `building` (lotBuilding): the name sign at its left
 * end, the boxes past its right end.
 */
export function lotLayout(building = null, { plate = false } = {}) {
  if (!building) {
    // #1223: an owned lot's name plate over its sign counts as part of the sign.
    const sign = plate
      ? { x: LOT_SIGN_X, w: Math.max(LOT_ART.sign.w, LOT_OWNER_PLATE.wrap), h: LOT_ART.sign.h + LOT_OWNER_PLATE.gap + LOT_OWNER_PLATE.lines * LOT_OWNER_PLATE.lineH }
      : { x: LOT_SIGN_X, w: LOT_ART.sign.w, h: LOT_ART.sign.h };
    return { sign, shop: { l: LOT_SIGN_X + LOT_SHOP_SPAN.from, r: LOT_SIGN_X + LOT_SHOP_SPAN.to }, building: null };
  }
  const half = building.pw / 2;
  const shopL = half + LOT_BUILT_SHOP_GAP;
  return {
    sign: { x: -half - LOT_NAME_SIGN.gap - LOT_NAME_SIGN.w / 2, w: LOT_NAME_SIGN.w, h: LOT_NAME_SIGN.h },
    shop: { l: shopL, r: shopL + (LOT_SHOP_SPAN.to - LOT_SHOP_SPAN.from) },
    // The art as drawn, standing back from the floor (lotBuildingTop), so lotFit keeps that clear too.
    building: { l: -half, r: half, h: Math.max(building.ph, -lotBuildingTop(building)) },
  };
}

/** The shop boxes' x (world) for a lot at x facing `side` with `layout` (lotLayout): 80 px apart from the shop's near end. */
export function lotShopXs(x, side, layout = lotLayout()) {
  const near = side < 0 ? -1 : 1;
  return Array.from({ length: 4 }, (_, i) => Math.round(x + near * (layout.shop.l + 30 + i * 80)));
}

/** A piece's world stretch { l, r } when the lot stands at x facing `side`. */
function span(x, side, l, r) {
  const a = x + side * l;
  const b = x + side * r;
  return { l: Math.min(a, b), r: Math.max(a, b) };
}

/** Is the sign clear when the lot stands at x facing `side` (1 as drawn, -1 mirrored)? */
function signClear(x, y, side, planned, layout = lotLayout()) {
  const half = layout.sign.w / 2;
  const sx = x + side * layout.sign.x;
  return !Object.entries(LOT_SIGN_BLOCKERS).some(([key, w]) =>
    (planned[key] || []).some((b) => Math.abs(b.x - sx) < w + half && Math.abs(b.y - y) < 90));
}

/**
 * Where a hall's shop boxes stand in the project look, along the rope from the sign (group-hall-social.js
 * shopBoxXs: the first 130 px in, 80 px apart, four of them, each 60 px wide): px from the sign's
 * centre, and how tall a box stands.
 */
export const LOT_SHOP_SPAN = Object.freeze({ from: 100, to: 400, h: 80 });

/**
 * #1223: the shop's sign over its boxes ("<group>'s shop" and who stocks them), which drew past the
 * shop's 80 px strip, so the fit never kept trees and animals off it. It stands over the middle of the
 * four boxes, wrapped to `wrap` px (inside the shop's 300 px stretch), its foot `lift` px over the
 * floor (the box art's 70 px and 10 px of air), at most `lines` lines of `lineH` px: the group's name
 * (32 letters at most, groups.php) takes two at worst, the members' line two. LOT_SHOP_H is the shop's
 * height in the fit, sign and all.
 */
export const LOT_SHOP_SIGN = Object.freeze({ wrap: 280, lift: 80, lineH: 18, lines: 4 });
export const LOT_SHOP_H = LOT_SHOP_SIGN.lift + LOT_SHOP_SIGN.lines * LOT_SHOP_SIGN.lineH;

/**
 * #1223: the group's name plate over a project-look lot's sign (G1301, "<group>'s Group Hall"),
 * wrapped to `wrap` px, at most `lines` lines of `lineH` px, `gap` px over the sign's top. The fit
 * counts the sign as the plate's width and the two together's height (lotLayout `plate`).
 */
export const LOT_OWNER_PLATE = Object.freeze({ wrap: 180, lineH: 18, lines: 3, gap: 4 });

/** PURE (#1223): the x a hall shop's sign stands at, over the middle of its boxes' row. */
export function shopSignX(xs) {
  const v = (xs || []).filter(Number.isFinite);
  return v.length ? Math.round((Math.min(...v) + Math.max(...v)) / 2) : 0;
}

/** Room left between a walk and a box or the sign (a spirit's leaves reach past its body's 106 px). */
export const LOT_WALK_GAP = 30;

/** The shop's stretch (l..r) when the lot stands at x facing `side` (`layout`: lotLayout, the project look by default). */
export function lotShopSpan(x, side, layout = lotLayout()) {
  return span(x, side, layout.shop.l, layout.shop.r);
}

/**
 * Are the shop's boxes and the sign of the project look clear when the lot stands at x facing `side`: of every walk in `walks` (a pacing Street Spirit's whole walk, street-ecology.js
 * vendorPaceBlock { l, r, t, b }: the Animal Goods Vendor paced over the first box on Archimedes
 * Acres, hall stage 1 review 2026-12-07) and, with `planned`, the boxes of the planned things drawn
 * in front of them (LOT_SIGN_BLOCKERS)?
 */
function shopClear(x, y, side, walks, planned = null, layout = lotLayout()) {
  const g = LOT_WALK_GAP;
  const pieces = [
    { ...span(x, side, layout.sign.x - layout.sign.w / 2, layout.sign.x + layout.sign.w / 2), h: layout.sign.h },
    { ...lotShopSpan(x, side, layout), h: LOT_SHOP_H },
  ];
  if (pieces.some((p) => walks.some((w) => w.l - g < p.r && w.r + g > p.l && w.t < y && w.b > y - p.h))) return false;
  if (!planned) return true;
  const { l, r } = pieces[1];
  return !Object.entries(LOT_SIGN_BLOCKERS).some(([key, w]) =>
    (planned[key] || []).some((b) => b.x + w > l && b.x - w < r && Math.abs(b.y - y) < 90));
}

/** Room kept between a piece of a finished hall's lot and a thing it keeps clear of (lotBlocks). */
export const LOT_BLOCK_GAP = 10;
/** How far a finished hall's lot looks along its floor for a clear spot, each way. */
export const LOT_FIT_REACH = 2400;

/**
 * PURE (hallfit): a lot's pieces as boxes in street px when it stands at x (its floor at y) facing
 * `side`: the sign, the shop's stretch (its boxes and their sign, LOT_SHOP_H) and a finished hall's building (its
 * height as placed). `shop` false leaves the shop out (the hall work off).
 */
export function lotPieces(x, y, side, layout = lotLayout(), { shop = true } = {}) {
  const box = (piece, l, r, h) => ({ piece, ...span(x, side, l, r), t: y - h, b: y });
  const out = [box('sign', layout.sign.x - layout.sign.w / 2, layout.sign.x + layout.sign.w / 2, layout.sign.h)];
  if (shop) out.push(box('shop', layout.shop.l, layout.shop.r, LOT_SHOP_H));
  if (layout.building) out.push(box('building', layout.building.l, layout.building.r, layout.building.h));
  return out;
}

/**
 * PURE (hallfit): where each piece overlaps a block ({ key, l, r, t, b }, js/group-hall-lot-blocks.js
 * lotBlocks), as [{ piece, key, px }] (px: how wide the overlap is). A walk keeps LOT_WALK_GAP clear,
 * anything else LOT_BLOCK_GAP.
 */
export function lotHits(pieces, blocks) {
  const out = [];
  for (const p of pieces) {
    for (const b of blocks || []) {
      const g = b.walk ? LOT_WALK_GAP : LOT_BLOCK_GAP;
      const px = Math.min(p.r, b.r + g) - Math.max(p.l, b.l - g);
      if (px > 0 && b.t < p.b && b.b > p.t) out.push({ piece: p.piece, key: b.key, px: Math.round(px) });
    }
  }
  return out;
}

/** The floor's y under x on the line nearest nearY within `tol` px, or null (floorYAt, without its fallback). */
function floorNear(platforms, x, nearY, tol = 40) {
  let best = null;
  for (const pl of platforms || []) {
    const lo = Math.min(pl.x1, pl.x2);
    const hi = Math.max(pl.x1, pl.x2);
    if (x < lo || x > hi || hi === lo) continue;
    const y = pl.y1 + ((pl.y2 - pl.y1) * (x - pl.x1)) / (pl.x2 - pl.x1);
    if (Math.abs(y - nearY) > tol) continue;
    if (best == null || Math.abs(y - nearY) < Math.abs(best - nearY)) best = y;
  }
  return best;
}

/** How far a lot's piece may stand off level: the floor under it within this many px of its foot. */
export const LOT_LEVEL_PX = 30;

/**
 * PURE (hallfit): the lot's floor either way from x: walked in 10 px steps along the line within 12 px
 * of the last step (the ground as it rises and falls, never a jump to another floor), up to `reach`.
 * { left, right, from, ys }: ys[i] the floor's y at from + 10 i.
 */
export function lotRun(platforms, x, y, reach = LOT_FIT_REACH) {
  const x0 = Math.round(x / 10) * 10;
  const y0 = floorNear(platforms, x0, y, 40) ?? y;
  const side = { '-1': [], 1: [] };
  for (const dir of [-1, 1]) {
    let fy = y0;
    for (let d = 10; d <= reach; d += 10) {
      const ny = floorNear(platforms, x0 + dir * d, fy, 12);
      if (ny == null) break;
      fy = ny;
      side[dir].push(ny);
    }
  }
  const ys = [...side['-1'].reverse(), y0, ...side[1]];
  const from = x0 - 10 * side['-1'].length;
  return { left: from, right: from + 10 * (ys.length - 1), from, ys };
}

/** PURE: the run's floor at x (its nearest sample), or null off the run. */
export function runFloorAt(run, x) {
  const i = Math.round((x - run.from) / 10);
  return i >= 0 && i < run.ys.length ? run.ys[i] : null;
}

/**
 * PURE: the foot of a piece standing over l..r on the run (the floor at its middle), or null when it
 * is off the run or the floor under it is not level (within LOT_LEVEL_PX of its foot).
 */
export function runFootAt(run, l, r) {
  if (l < run.left || r > run.right) return null;
  const foot = runFloorAt(run, (l + r) / 2);
  if (foot == null) return null;
  for (let x = Math.ceil(l / 10) * 10; x <= r; x += 10) {
    const y = runFloorAt(run, x);
    if (y == null || Math.abs(y - foot) > LOT_LEVEL_PX) return null;
  }
  return foot;
}

/**
 * Where the lot stands and which way it faces. The lot goes in last (the placement plan's feature
 * groups follow the shared layout), so it takes the room that is left, and the plan only spaces
 * points: the sign, what you click, can land behind the shrine or a tree. So the lot slides along
 * its floor run (the plan point's `room`: that much floor is free on both sides) to the nearest x
 * where the sign is clear, as drawn (the sign at the left end) or, failing that, with the rope
 * mirrored and the sign at the right end (the sign's own art is never mirrored). The shop's boxes
 * want the same room: the nearest x where they are clear of `walks` and of the planned things
 * too, else clear of the walks, else only the sign. `shop` false (the hall work off, HALL_FEATURES):
 * there are no boxes, and only the sign is kept clear, as before stage 1.
 *
 * A finished hall's lot (`layout` with a building, hallfit, Austin 2026-12-08: the Forest shack stood
 * over a Bean Tree on Archimedes Acres) is held to one rule: no piece of it (the building at its
 * placed size, its name sign, its shop boxes) overlaps any of `blocks` (js/group-hall-lot-blocks.js
 * lotBlocks: the trees, rocks, shrine, Street Spirit and its walk, beds, furniture, signposts, doors,
 * ladder feet), and the pieces never overlap each other (lotLayout lays them end to end). It tries
 * every x on the lot's floor run (`point.run`, lotRun, each piece on level floor; else `point.left`..
 * `point.right` or the `room` both ways, flat), nearest first, both ways round, and takes the first
 * where all of it is clear. When none is, it
 * lets the pieces part (splitFit): the building clear on its own, its sign and its boxes in the nearest
 * clear stretches beside it. When even the building has no clear spot, it takes the spot with the
 * least overlap and says so: `clear` false and `hits` ([{ piece, key, px }]).
 * Returns { x, side } for the project look; for a finished hall's lot { x, y, side, clear, hits, pieces },
 * and for a split lot `split`, `sign`, `signY`, `boxes` and `boxY`.
 */
export function lotFit(point, planned = {}, walks = [], layout = lotLayout(), { shop = true, blocks = null } = {}) {
  // A finished hall's lot: `blocks`, and the walks given as they were before them.
  if (layout.building) return builtFit(point, layout, [...(blocks || []), ...(walks || []).map((w, i) => ({ key: `walk:${i}`, ...w, walk: true }))], shop);
  const wide = LOT_ART.plot.w;
  const slack = Math.max(0, Math.min(400, ((Number(point.room) || 0) - wide) / 2));
  // Everything clear of the walks and the boxes of the planned things; else clear of the walks; else the sign alone.
  const tiers = !shop ? [() => true] : [
    (x, side) => shopClear(x, point.y, side, walks, planned, layout),
    (x, side) => shopClear(x, point.y, side, walks, null, layout),
    () => true,
  ];
  for (const ok of tiers) {
    for (let step = 0; step <= slack; step += 10) {
      for (const dx of step ? [step, -step] : [0]) {
        for (const side of [1, -1]) if (signClear(point.x + dx, point.y, side, planned, layout) && ok(point.x + dx, side)) return { x: point.x + dx, side };
      }
    }
  }
  return { x: point.x, side: 1 };
}

/** A flat run where no measured one is given: the point's floor, `room` wide (or the given ends). */
function flatRun(point) {
  const room = Number(point.room) || 0;
  const left = Math.floor((Number.isFinite(point.left) ? point.left : point.x - room / 2) / 10) * 10;
  const right = Math.ceil((Number.isFinite(point.right) ? point.right : point.x + room / 2) / 10) * 10;
  return { left, right, from: left, ys: Array.from({ length: Math.max(1, (right - left) / 10 + 1) }, () => point.y) };
}

/** A piece on its own foot on the run ({ ...piece, t, b }), or null where it has no level floor. */
function footed(run, p) {
  const y = runFootAt(run, p.l, p.r);
  return y == null ? null : { ...p, t: y - (p.b - p.t), b: y };
}

/** lotFit for a finished hall's lot: the first x (nearest first, both ways round) where nothing overlaps, else a split lot, else the least overlap. */
function builtFit(point, layout, blocks, shop) {
  const x0 = Math.round(point.x / 10) * 10;
  const run = point.run || flatRun(point);
  let best = null;
  const score = (hits) => hits.reduce((n, h) => n + h.px * (h.piece === 'building' ? 1 : 3), 0);
  for (let step = 0; step <= LOT_FIT_REACH; step += 10) {
    for (const dx of step ? [step, -step] : [0]) {
      const x = x0 + dx;
      for (const side of [1, -1]) {
        // Every piece on level floor of the run (lotRun), each on its own foot.
        const pieces = lotPieces(x, 0, side, layout, { shop }).map((p) => footed(run, p));
        if (pieces.some((p) => !p)) continue;
        const hits = lotHits(pieces, blocks);
        const at = { x, y: pieces.find((p) => p.piece === 'building').b, side, pieces };
        if (!hits.length) return { ...at, clear: true, hits: [] };
        const sc = score(hits);
        if (!best || sc < best.sc) best = { ...at, sc, hits };
      }
    }
  }
  // No room for the row: the building clear on its own, its sign and boxes each in the nearest clear stretch beside it.
  const split = splitFit(point, layout, blocks, shop, run);
  if (split) return split;
  if (best) return { x: best.x, y: best.y, side: best.side, clear: false, hits: best.hits, pieces: best.pieces };
  const pieces = lotPieces(point.x, point.y, 1, layout, { shop });
  return { x: point.x, y: point.y, side: 1, clear: false, hits: lotHits(pieces, blocks), pieces };
}

/** How far a split lot's sign or boxes may stand from their place at the building's end. */
export const LOT_SPLIT_REACH = 900;

/**
 * The second try for a finished hall's lot (hallfit): on most hall streets no stretch of floor is
 * clear for the whole row (sign, building and boxes, about 1,200 px: the sweep,
 * tools/hall-lot-fit/sweep.mjs), while the building alone fits. So the building takes a clear spot
 * on the run, and its sign and its boxes each take the nearest clear stretch to their place at its
 * ends (the sign at the near end as drawn, the boxes past the far end), on level floor of the run
 * and clear of the building and each other. The cheapest layout wins: the sign kept by the building
 * counts most, then the boxes, then how far the building moved; a sign or boxes with no clear stretch
 * within reach take the least overlap there (clear false, their `hits`), the building still clear.
 * null when the building has no clear spot. Returns { x, y, side, clear, hits, pieces, split: true,
 * sign, signY, boxes, boxY } (sign: its middle; boxes: the four boxes' x, nearest the building first).
 */
function splitFit(point, layout, blocks, shop, run) {
  const x0 = Math.round(point.x / 10) * 10;
  const b = layout.building;
  const signW = layout.sign.w;
  const shopW = layout.shop.r - layout.shop.l;
  const apart = (p, taken) => !taken.some((q) => Math.min(p.r, q.r + LOT_BLOCK_GAP) - Math.max(p.l, q.l - LOT_BLOCK_GAP) > 0);
  /**
   * The nearest clear stretch `w` wide to `pref` (its left edge) on level floor, with how far it moved;
   * with none clear, the one with the least overlap (its `hits`), so the building still stands clear.
   */
  const nearest = (piece, pref, w, h, taken) => {
    let least = null;
    for (let d = 0; d <= LOT_SPLIT_REACH; d += 10) {
      for (const l of d ? [pref + d, pref - d] : [pref]) {
        const p = footed(run, { piece, l, r: l + w, t: -h, b: 0 });
        if (!p || !apart(p, taken)) continue;
        const hits = lotHits([p], blocks);
        if (!hits.length) return { p, d, hits };
        const px = hits.reduce((n, hit) => n + hit.px, 0);
        if (!least || px < least.px) least = { p, d, hits, px };
      }
    }
    return least;
  };
  let best = null;
  for (let step = 0; step <= LOT_FIT_REACH; step += 10) {
    // Moving the building further than the best layout's whole cost cannot beat it.
    if (best && step / 4 >= best.cost) break;
    for (const dx of step ? [step, -step] : [0]) {
      const x = x0 + dx;
      const house = footed(run, { piece: 'building', l: x + b.l, r: x + b.r, t: -b.h, b: 0 });
      if (!house || lotHits([house], blocks).length) continue;
      for (const side of [1, -1]) {
        // As drawn (side 1) the sign at the left end and the boxes past the right; mirrored the other way.
        const signPref = side > 0 ? house.l - LOT_NAME_SIGN.gap - signW : house.r + LOT_NAME_SIGN.gap;
        const shopPref = side > 0 ? house.r + LOT_BUILT_SHOP_GAP : house.l - LOT_BUILT_SHOP_GAP - shopW;
        // The sign's spot first, then the boxes'; and the other way round, as the first can take the second's room.
        for (const signFirst of shop ? [true, false] : [true]) {
          let sign = null;
          let boxes = null;
          if (signFirst) {
            sign = nearest('sign', signPref, signW, layout.sign.h, [house]);
            if (sign && shop) boxes = nearest('shop', shopPref, shopW, LOT_SHOP_H, [house, sign.p]);
          } else {
            boxes = nearest('shop', shopPref, shopW, LOT_SHOP_H, [house]);
            if (boxes) sign = nearest('sign', signPref, signW, layout.sign.h, [house, boxes.p]);
          }
          if (!sign || (shop && !boxes)) continue;
          const hits = [...sign.hits, ...(boxes?.hits || [])];
          // An overlap costs more than any distance on the run.
          const cost = 2 * sign.d + (boxes ? boxes.d : 0) + step / 4 + 100000 * hits.reduce((n, hit) => n + hit.px, 0);
          if (!best || cost < best.cost) best = { cost, x, side, sign: sign.p, boxes: boxes?.p || null, house, hits };
        }
      }
    }
  }
  if (!best) return null;
  // The boxes 80 px apart, 30 px in from the stretch's ends, nearest the building first.
  let boxes = [];
  if (best.boxes) {
    const xs = Array.from({ length: 4 }, (_, i) => Math.round(best.boxes.l + 30 + i * 80));
    boxes = (best.boxes.l + best.boxes.r) / 2 < (best.house.l + best.house.r) / 2 ? xs.reverse() : xs;
  }
  const pieces = [best.sign, ...(best.boxes ? [best.boxes] : []), best.house];
  return { x: best.x, y: best.house.b, side: best.side, clear: !best.hits.length, hits: best.hits, pieces, split: true, sign: Math.round((best.sign.l + best.sign.r) / 2), signY: best.sign.b, boxes, boxY: best.boxes?.b };
}

/** PURE (hallfit): the pieces of a lot where lotFit stood them (`fit.pieces`), else lotPieces at the fit's spot. */
export function lotFitPieces(fit, y, layout = lotLayout(), { shop = true } = {}) {
  return fit.pieces || lotPieces(fit.x, y, fit.side, layout, { shop });
}

/**
 * PURE (#1273): the walk line's y at `x`, followed from the lot's own floor at `point` ({ x, y }) along the
 * ground as it rises and falls (lotRun), or from `nearY` when given (a split lot's sign foot); else
 * floorYAt. floorYAt alone looks only within 40 px of the lot's height, so on Waylon Way a name sign on a
 * rising floor took the lot's height and stood 47 px into the slope.
 */
export function walkFloorAt(platforms, point, x, nearY = null) {
  let base = Number.isFinite(nearY) ? nearY : null;
  if (base == null) {
    const run = lotRun(platforms, point.x, point.y, Math.min(LOT_FIT_REACH, Math.abs(x - point.x) + 20));
    base = runFloorAt(run, x);
  }
  if (base == null) return floorYAt(platforms, x, point.y);
  return floorNear(platforms, x, base, 12) ?? base;
}

/** The floor's y under x on the line nearest `nearY` (platforms: { x1, y1, x2, y2 }), else nearY. */
export function floorYAt(platforms, x, nearY) {
  let best = null;
  for (const pl of platforms || []) {
    const lo = Math.min(pl.x1, pl.x2);
    const hi = Math.max(pl.x1, pl.x2);
    if (x < lo || x > hi || hi === lo) continue;
    const y = pl.y1 + ((pl.y2 - pl.y1) * (x - pl.x1)) / (pl.x2 - pl.x1);
    if (Math.abs(y - nearY) > 40) continue;
    if (best == null || Math.abs(y - nearY) < Math.abs(best - nearY)) best = y;
  }
  return best ?? nearY;
}

/** The lot's words, from the item file (group_hall_lot_marker.js file:line). */
export const LOT_TEXT = Object.freeze({
  label: 'Group Location Marker', // 3
  desc: "If you're up for it, you can build a Group Location here!", // 8
  verb: 'talk to', // 40
  tooltip: 'Build a new Group Hall', // 48
});

/**
 * G1301 (#696): each hall job's street, the public street its lot stands on (the job's
 * connecting street in street-jobs.json, its label in assets/streets/index.json). Menu > Groups
 * names a group's hall by it without loading the projects catalog; tests/g1301-group-hall-owned
 * checks it against both files.
 */
export const HALL_STREETS = Object.freeze({
  689: Object.freeze({ tsid: 'GLI32KHF0UD1AOK', name: 'Estevan Hummock' }),
  690: Object.freeze({ tsid: 'GCR10U5VHMK112O', name: 'Bailestorth Shin' }),
  691: Object.freeze({ tsid: 'GLI334UG2UD1IKQ', name: 'Waylon Way' }),
  692: Object.freeze({ tsid: 'GLI32N0F1UD114O', name: 'Archimedes Acres' }),
  693: Object.freeze({ tsid: 'GCRVT5V0BDO1HLF', name: 'Welldale' }),
  694: Object.freeze({ tsid: 'GCR10157DMK1L0G', name: 'Addingfoot Trip' }),
  695: Object.freeze({ tsid: 'GCR13JCI5MK1EF4', name: 'Hellenturret Pass' }),
  696: Object.freeze({ tsid: 'GCR13KDF9MK1QJK', name: 'Evanfell Craine' }),
  697: Object.freeze({ tsid: 'GLIF37ASJFE1AVQ', name: 'Doon Way' }),
  698: Object.freeze({ tsid: 'GCR103UREMK11MT', name: 'Fairgower Lane' }),
});

/** The street a hall job's lot stands on ("Archimedes Acres"), or '' for no hall. */
export const hallStreetName = (jobId) => HALL_STREETS[String(jobId || '')]?.name || '';

/**
 * HALL_FEATURES: the group hall work (lanes doon1202, hall1203, hallsocial1203, hallbooks1203 and
 * stage 1, lane hallon): Doon Way's hall street, the members' machine room, the upgrades and the
 * growing building, the hall room and its decorating, cabinet and members' shop, Go to my hall and
 * /hall, the open house, the Officer role, Bind into a Book, the Bookcase and the charter wall, a
 * finished hall's building on its lot. Held back from v0.91.0 (Austin 2026-12-02), turned on as stage
 * 1 (2026-12-07), held back again (2026-12-08 morning) and released in v0.100.0 (Austin 2026-12-08:
 * "Let's also land the Group Halls into this release"). Off (a kill switch), the game is as live
 * v0.90.0: Archimedes Acres's hall street (692) is the only one open and its hut's door stays shut.
 *
 * Solo it is on unless the page asks &halls=0. Online it follows the realtime server's hello
 * (`halls`: hall_features.go, on unless GRODDLE_HALL_FEATURES=0; the site's src/HallFeatures.php is
 * on unless wp-config defines GRODDLE_HALL_FEATURES false), so the server can turn it off again
 * without a game release. Tests turn it either way with setHallFeatures.
 */
export const HALL_QA_PARAMS = Object.freeze(['halldemo', 'hallleveldemo', 'hallsocialdemo', 'hallbooksdemo', 'machineroomdemo', 'hallwalk']);

/** Whether this page starts with the hall work on: solo unless &halls=0 (online waits for the server's hello). */
export function hallFeaturesFromPage(scope = globalThis) {
  try {
    if (scope?.GRODDLE_MODE === 'multiplayer') return false;
    const q = new URLSearchParams(scope?.location?.search || '');
    return q.get('halls') !== '0';
  } catch {
    return false;
  }
}

let hallFeaturesOn = hallFeaturesFromPage();

/** Is the group hall work on (HALL_FEATURES above)? On unless a kill switch says off. */
export const hallFeatures = () => hallFeaturesOn;

/** The halls whose street opened before the hall work (live v0.90.0), and with it. */
const OPEN_BEFORE = Object.freeze(['692']);
// + the eight laid from a template (lane hallstreets, 2026-12-07: js/group-hall-template.js).
const OPEN_WITH_HALL_FEATURES = Object.freeze(['689', '690', '691', '692', '693', '694', '695', '696', '697', '698']);

/**
 * G1312: the halls whose own street is built (js/group-hall-street.js HALL_STREET_JOBS, the same
 * ids with the hall work on; tests/g1312-group-hall-street.test.js keeps them equal). Doon Way's (697)
 * and the eight laid from a template (lane hallstreets) open only with HALL_FEATURES.
 */
export let OPEN_HALL_STREETS = hallFeaturesOn ? OPEN_WITH_HALL_FEATURES : OPEN_BEFORE;

/** Tests and QA: turn the hall work on or off (returns whether it is on). */
export function setHallFeatures(on) {
  const was = hallFeaturesOn;
  hallFeaturesOn = on === true;
  OPEN_HALL_STREETS = hallFeaturesOn ? OPEN_WITH_HALL_FEATURES : OPEN_BEFORE;
  // #1228: the gated features' hooks came or went (hallGatedFeature): the feature hosts index them again.
  if (was !== hallFeaturesOn) featureHooksChanged();
  return hallFeaturesOn;
}

/**
 * R83 (#1168): the hooks a hall feature keeps while the gate is shut: its boot rules and its saved
 * state. Online the gate opens only with the realtime server's hello, after the boot, so a shut gate
 * there must not choose where a reload starts (reloadLocation), skip a feature's restore (its state
 * left empty), or drop its slice from a save (then written back empty once the gate opens).
 */
export const HALL_GATE_KEEPS = Object.freeze(['reloadLocation', 'restore', 'save']);

/**
 * A feature of the hall work as the feature host sees it: its verbs, UI and other hooks are there
 * only while HALL_FEATURES is on (off, it keeps only HALL_GATE_KEEPS; its id stays).
 */
export function hallGatedFeature(feature) {
  const hidden = (target, key) => !hallFeaturesOn && typeof target[key] === 'function' && !HALL_GATE_KEEPS.includes(key);
  return new Proxy(feature, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver);
      return hidden(target, key) ? undefined : value;
    },
    has(target, key) {
      return Reflect.has(target, key) && !hidden(target, key);
    },
  });
}

/**
 * A members' place the hall work added: Doon Way's hall street (lane doon1202), the eight laid from a
 * template (lane hallstreets: js/group-hall-street.js HALL_STREET_JOBS), the machine rooms and the hall
 * rooms. The public encyclopedia leaves them out (Austin 2026-12-07: hall rooms stay out of it);
 * Archimedes Acres's hall street kept its page from before the hall work.
 */
const HELD_HALL_STREETS = Object.freeze(['A947SLPDPB22IF', 'IF3E4IKDPB2SCK', 'IF3J2MNDPB26MK', 'IF3LGVODPB29DT', 'A51072NDPB2RPN', 'A9499BQDPB2P0S', 'A94CFMRDPB2VIC', 'A94E8ASDPB203T', 'A94AT3RDPB2U91']);

export function hallUnlisted(tsid) {
  const t = String(tsid || '').toUpperCase();
  return (/^[GL]/.test(t) && HELD_HALL_STREETS.includes(t.slice(1))) || /^[GL]HALLROOM\d+$/.test(t) || /^HALL(?:CLUB|LIB)_\d+$/.test(t);
}

/** A street the hall work added that stays out of sight while it is off (the kill switch). */
export function hallHeldStreet(tsid) {
  return !hallFeaturesOn && hallUnlisted(tsid);
}

/** Has hall job `jobId` its own street yet? */
export const hallStreetOpen = (jobId) => OPEN_HALL_STREETS.includes(String(jobId || ''));

/** G1301: the words for a finished hall (ours: Glitch opened its street, which the archive lacks). */
export const OWNED_TEXT = Object.freeze({
  name: (group) => `${group}'s Group Hall`,
  row: (street) => `Group Hall: ${street}`,
  details: (street) => `This group owns the Group Hall on ${street}. The hall's own street will open in a later update.`,
  // G1312: a hall whose street is built.
  detailsOpen: (street) => `This group owns the Group Hall on ${street}. Its members go in from the hall's lot there.`,
  closed: "This hall's street isn't open yet. It will open in a later update.",
  verb: 'visit',
  // hallrules (Austin 2026-12-08): a hall whose group has no members left, until its lot is free.
  orphan: 'This hall has no members',
  orphanFrees: (days) => `Its lot is free for a new claim in ${days} ${days === 1 ? 'day' : 'days'}.`,
});

/** The lot's name for an owner from lotOwner: the group's hall, or that it has no members. */
export const ownerLabel = (owner) => (owner?.orphan ? OWNED_TEXT.orphan : OWNED_TEXT.name(owner?.group || ''));

/** Whole days (rounded up, at least 1) until a hall with no members frees its lot. */
export const orphanDays = (frees, now = Date.now()) => Math.max(1, Math.ceil((Number(frees) - now) / 86_400_000));

/** The street's group hall jobs (catalog.byStreet after mergeHalls), in board order. */
export function lotJobIds(catalog, tsid) {
  const g = String(tsid || '').replace(/^L/, 'G');
  return (catalog?.byStreet?.[g] || []).filter((id) => catalog.jobs?.[id]?.kind === 'hall');
}

/**
 * The job the lot offers from status rows ({ jobId, status } best first, street-jobs.js streetJobs),
 * or null when the lot is hidden: no hall here, or every hall here finished (quest.js 1838).
 */
export function lotHeadline(rows, catalog) {
  const halls = (rows || []).filter((r) => catalog?.jobs?.[r.jobId]?.kind === 'hall');
  return halls.find((r) => r.status !== 'done' && r.status !== 'built') || null;
}

/**
 * G1301: the finished hall the street's lot now names, { jobId, group }, from status rows and the
 * board's state rows (the server's row: hall.owned with its group's shown name, which is already
 * "A Private Group" for a private group, group_halls.go hallJSON). null while a hall is still on
 * offer here, or when none is owned (a finished hall the site has not settled yet stays hidden).
 */
export function lotOwner(rows, catalog, jobs) {
  if (lotHeadline(rows, catalog)) return null;
  for (const r of rows || []) {
    if (catalog?.jobs?.[r.jobId]?.kind !== 'hall' || (r.status !== 'done' && r.status !== 'built')) continue;
    const hall = jobs?.[r.jobId]?.hall;
    const group = String(hall?.group?.name || '').trim();
    if (hall?.owned && hall.orphan) return { jobId: r.jobId, group, orphan: true, frees: hall.frees };
    if (hall?.owned && group) return { jobId: r.jobId, group };
  }
  return null;
}

/** G1301: the finished lot's one verb: visit, which says the hall's street is not open yet. */
export function ownedVerb(owner) {
  return { id: 'visit', label: OWNED_TEXT.verb, enabled: Boolean(owner), tooltip: owner ? OWNED_TEXT.name(owner.group) : '', durationMs: 0 };
}

/**
 * The lot's verb (talk_to): enabled while it has a hall to offer (hasJobs: open or under way).
 * hallux re-walk: also while the next phase waits its minutes ('delayed'), so the builders can open
 * the window and read when it opens; before, the verb locked with no word why.
 */
export function lotVerb(head) {
  const on = Boolean(head && (head.status === 'open' || head.status === 'active' || head.status === 'delayed'));
  return { id: 'talk_to', label: LOT_TEXT.verb, enabled: on, tooltip: LOT_TEXT.tooltip, durationMs: 0 };
}
