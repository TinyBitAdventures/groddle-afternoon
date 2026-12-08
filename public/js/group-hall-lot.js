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

/** The sign's centre from the origin (its post's foot is at y 0): the hit box and the bubble go there. */
export const LOT_SIGN_X = LOT_ART.sign.x + LOT_ART.sign.w / 2;

/**
 * Half-widths of the street's planned things that would hide the sign (the planner's own groups,
 * drawn in front of the background band): the sign is what you click, so it must stay clear.
 */
export const LOT_SIGN_BLOCKERS = Object.freeze({ shrine: 70, vendor: 60, trees: 55, rocks: 55, gardens: 140 });

/** Is the sign clear when the lot stands at x facing `side` (1 as drawn, -1 mirrored)? */
function signClear(x, y, side, planned) {
  const half = LOT_ART.sign.w / 2;
  const sx = x + side * LOT_SIGN_X;
  return !Object.entries(LOT_SIGN_BLOCKERS).some(([key, w]) =>
    (planned[key] || []).some((b) => Math.abs(b.x - sx) < w + half && Math.abs(b.y - y) < 90));
}

/**
 * Where a built hall's shop boxes stand, along the rope from the sign (group-hall-social.js
 * shopBoxXs: the first 130 px in, 80 px apart, four of them, each 60 px wide): px from the sign's
 * centre, and how tall a box stands.
 */
export const LOT_SHOP_SPAN = Object.freeze({ from: 100, to: 400, h: 80 });
/** Room left between a walk and a box or the sign (a spirit's leaves reach past its body's 106 px). */
export const LOT_WALK_GAP = 30;

/** The shop's stretch (l..r) when the lot stands at x facing `side`. */
export function lotShopSpan(x, side) {
  const sx = x + side * LOT_SIGN_X;
  const a = sx + side * LOT_SHOP_SPAN.from;
  const b = sx + side * LOT_SHOP_SPAN.to;
  return { l: Math.min(a, b), r: Math.max(a, b) };
}

/**
 * Are the shop's boxes and the sign clear when the lot stands at x facing `side`: of every walk in `walks` (a
 * pacing Street Spirit's whole walk, street-ecology.js vendorPaceBlock { l, r, t, b }: the Animal
 * Goods Vendor paced over the first box on Archimedes Acres, hall stage 1 review 2026-12-07) and,
 * with `planned`, of the planned things drawn in front of them (LOT_SIGN_BLOCKERS)?
 */
function shopClear(x, y, side, walks, planned = null) {
  // The sign, what you click, is kept out of a walk too.
  const sx = x + side * LOT_SIGN_X;
  const half = LOT_ART.sign.w / 2;
  const g = LOT_WALK_GAP;
  if (walks.some((w) => w.l - g < sx + half && w.r + g > sx - half && w.t < y && w.b > y - LOT_ART.sign.h)) return false;
  const { l, r } = lotShopSpan(x, side);
  if (walks.some((w) => w.l - g < r && w.r + g > l && w.t < y && w.b > y - LOT_SHOP_SPAN.h)) return false;
  if (!planned) return true;
  return !Object.entries(LOT_SIGN_BLOCKERS).some(([key, w]) =>
    (planned[key] || []).some((b) => b.x + w > l && b.x - w < r && Math.abs(b.y - y) < 90));
}

/**
 * Where the lot stands and which way it faces. The lot goes in last (the placement plan's feature
 * groups follow the shared layout), so it takes the room that is left, and the plan only spaces
 * points: the sign, what you click, can land behind the shrine or a tree. So the lot slides along
 * its floor run (the plan point's `room`: that much floor is free on both sides) to the nearest x
 * where the sign is clear, as drawn (the sign at the left end) or, failing that, with the rope
 * mirrored and the sign at the right end (the sign's own art is never mirrored). The shop's boxes
 * want the same room: the nearest x where they are clear of `walks` and of the planned things
 * too, else clear of the walks, else only the sign.
 * `planned`: { key: [{ x, y }] } from engine.placement; `walks`: vendorPaceBlock boxes. Returns { x, side }.
 */
export function lotFit(point, planned = {}, walks = []) {
  const slack = Math.max(0, Math.min(400, ((Number(point.room) || 0) - LOT_ART.plot.w) / 2));
  const tiers = [
    (x, side) => shopClear(x, point.y, side, walks, planned),
    (x, side) => shopClear(x, point.y, side, walks),
    () => true,
  ];
  for (const ok of tiers) {
    for (let step = 0; step <= slack; step += 10) {
      for (const dx of step ? [step, -step] : [0]) {
        for (const side of [1, -1]) if (signClear(point.x + dx, point.y, side, planned) && ok(point.x + dx, side)) return { x: point.x + dx, side };
      }
    }
  }
  return { x: point.x, side: 1 };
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
 * HALL_FEATURES: the group hall work (lanes doon1202, hall1203, hallsocial1203, hallbooks1203) was
 * held back for v0.91.0 (Austin 2026-12-02) and turned on as stage 1 (Austin 2026-12-07, lane
 * hallon): Doon Way's hall street, the members' machine room, the upgrades and the growing building,
 * the hall room and its decorating, cabinet and members' shop, Go to my hall and /hall, the open
 * house, the Officer role, Bind into a Book, the Bookcase and the charter wall. It stays one switch
 * so the realtime server can turn it off again (its kill switch GRODDLE_HALL_FEATURES=0,
 * hall_features.go): the server's hello says `halls: false` and the game goes back to the halls as
 * live v0.90.0 had them (realtime-client.js hello, features/group-hall-street-feature.js). The site
 * keeps its own (src/HallFeatures.php, GRODDLE_HALL_FEATURES false). Off, Archimedes Acres's hall
 * street (692) is the only one open and its hut's door stays shut. Solo QA can turn it off with
 * &halls=0. Tests turn it either way with setHallFeatures.
 */

/** Whether this page starts with the hall work on: always, unless a QA page asks &halls=0. */
export function hallFeaturesFromPage(scope = globalThis) {
  try {
    const q = new URLSearchParams(scope?.location?.search || '');
    return q.get('halls') !== '0';
  } catch {
    return true;
  }
}

let hallFeaturesOn = hallFeaturesFromPage();

/** Is the group hall work on (HALL_FEATURES above)? On unless the server's kill switch says off. */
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
  hallFeaturesOn = on === true;
  OPEN_HALL_STREETS = hallFeaturesOn ? OPEN_WITH_HALL_FEATURES : OPEN_BEFORE;
  return hallFeaturesOn;
}

/**
 * A feature of the hall work as the feature host sees it: its hooks are there only while
 * HALL_FEATURES is on (off, it is a feature with no hooks; its id stays).
 */
export function hallGatedFeature(feature) {
  return new Proxy(feature, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver);
      return typeof value === 'function' && !hallFeaturesOn ? undefined : value;
    },
    has(target, key) {
      return Reflect.has(target, key) && (hallFeaturesOn || typeof target[key] !== 'function');
    },
  });
}

/**
 * The hall streets the hall work added (Doon Way's, lane doon1202; the eight laid from a template,
 * lane hallstreets: js/group-hall-street.js HALL_STREET_JOBS), without their G or L.
 */
const HELD_HALL_STREETS = Object.freeze(['A947SLPDPB22IF', 'IF3E4IKDPB2SCK', 'IF3J2MNDPB26MK', 'IF3LGVODPB29DT', 'A51072NDPB2RPN', 'A9499BQDPB2P0S', 'A94CFMRDPB2VIC', 'A94E8ASDPB203T', 'A94AT3RDPB2U91']);

/**
 * A members' place the hall work added: those hall streets, the machine rooms and the hall rooms.
 * The public encyclopedia leaves them out (Austin 2026-12-07: hall rooms stay out of it); Archimedes
 * Acres's hall street kept its page from before the hall work.
 */
export function hallUnlisted(tsid) {
  const t = String(tsid || '').toUpperCase();
  return (/^[GL]/.test(t) && HELD_HALL_STREETS.includes(t.slice(1))) || /^[GL]HALLROOM\d+$/.test(t) || /^HALLCLUB_\d+$/.test(t);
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
});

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
    if (hall?.owned && group) return { jobId: r.jobId, group };
  }
  return null;
}

/** G1301: the finished lot's one verb: visit, which says the hall's street is not open yet. */
export function ownedVerb(owner) {
  return { id: 'visit', label: OWNED_TEXT.verb, enabled: Boolean(owner), tooltip: owner ? OWNED_TEXT.name(owner.group) : '', durationMs: 0 };
}

/** The lot's verb (talk_to): enabled while it has a hall to offer (hasJobs: open or under way). */
export function lotVerb(head) {
  const on = Boolean(head && (head.status === 'open' || head.status === 'active'));
  return { id: 'talk_to', label: LOT_TEXT.verb, enabled: on, tooltip: LOT_TEXT.tooltip, durationMs: 0 };
}
