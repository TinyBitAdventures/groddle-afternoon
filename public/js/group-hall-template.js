/**
 * Group Hall street templates (lane hallstreets, 2026-12-07; register G1312): the streets of the
 * eight halls after Archimedes Acres's (692) and Doon Way's (697), laid from two kinds of template
 * as Glitch's were, each in two variants. Pure data and the street composer (no Pixi, no DOM):
 * js/group-hall-street.js names the halls that use a template (HALL_STREET_JOBS) and lays the hut,
 * its roof and its ladder and the way out on the composed street; tools/build-rebuilt-rooms.mjs
 * writes each street and the layout file the game reads (js/group-hall-template-layouts.js).
 *
 * What survives (GameServerJS, CC0):
 * - eleven-gsjs inc_data_pols_prod.js 585-628 names four group location templates, "Group Meadows 1"
 *   (LIFDBASTSAA2AIU), "Group Meadows 2" (LA5H0CNSTAA2G64), "Group Forest 1" (LA9IKALC0BA2VJP) and
 *   "Group Forest 2" (LA92HU6EPAA25JL), uids groupgm01/02 and groupgf01/02, cost 0. None of the four is
 *   in tinyspeck/glitch-locations, so how they looked is lost; the kind follows the hall's hub
 *   (the five Meadow lots' halls are hub 58 Groddle Meadow, the five Forest lots' hub 56 Groddle Forest,
 *   assets/content/street-jobs.json halls).
 *
 * Ours (inventions: group-hall-street-templates):
 * - Each template is an archived street of its kind's hub (CC0, locations-xml.zip) with the room a
 *   hall needs, measured off its walk line (tools/build-rebuilt-rooms.mjs checks each):
 *   - a flat run for the hut and the building that grows in its place (js/group-hall-upgrades.js
 *     HALL_BUILDINGS: the mansion is 733 px wide and 700 high), with no ledge over it;
 *   - a flat run for the Community Garden's bed (one 4 x 2 bed, 265 px) and one for the Mining Area's
 *     four rocks (two Metal, a Dullite, a Beryl; js/group-hall-upgrades.js HALL_UPGRADES), pinned
 *     where they stand (gardenBeds and rockSpots in the street's ecology row);
 *   - one of its signposts, at an end, as the way back to the lot street, with a place to land.
 *   Group Meadows 1 is Buckward Vale (hub 58), Group Meadows 2 Nightshade Woods (hub 58), Group
 *   Forest 1 Burnabee (hub 56), Group Forest 2 Upper Valley Heights (hub 56).
 * - Made for each hall (parameters, HALL_TEMPLATE_HALLS): its template, whether it is laid mirrored
 *   (so two halls on one template, and halls a street or two apart, do not look the same), and its
 *   sky and far layers, which are its own lot street's (the hall looks out on its neighbourhood),
 *   unless the lot's far hills were drawn for a walk higher than the template's and stop short of its
 *   ground (#1178: a strip of sky between the hills and the walk); there (`far: 'template'`) the far
 *   layers are the template's own, drawn for its ground, under the lot's sky.
 * - Cleared for the hall: within each of those places every middleground and near-layer deco that
 *   stands up out of the ground (trees, bushes, logs) is left out; the ground, its earth and the
 *   low plants stay. The template's other signposts, its event boxes and its doors are left out.
 */

/** The kinds' templates. Positions are the archived street's world px (as drawn, not mirrored). */
export const HALL_TEMPLATES = Object.freeze({
  'meadow-1': Object.freeze({
    kind: 'meadow',
    name: 'Group Meadows 1',
    glitch: 'LIFDBASTSAA2AIU',
    base: 'GCR144H8APK1OJS',
    baseLabel: 'Buckward Vale',
    sign: 'signpost_2',
    /** Each place: x and the walk line's y there, near enough to pick the floor (the composer finds it). */
    arrive: Object.freeze({ x: -2640, y: -64 }),
    hut: Object.freeze({ x: -2000, y: -59 }),
    // #1144: charter (the Group Board) beside the hall (500 px from hut, matching the other three
    // templates, down from 2,350 px at x 350); bookcase right beside it, clear of the rocks.
    charter: Object.freeze({ x: -1500, y: -58 }),
    bookcase: Object.freeze({ x: -1300, y: -89 }),
    garden: Object.freeze({ x: -150, y: -114 }),
    mine: Object.freeze({ x: -790, y: -133 }),
    shrine: Object.freeze({ x: 900, y: -65 }),
  }),
  'meadow-2': Object.freeze({
    kind: 'meadow',
    name: 'Group Meadows 2',
    glitch: 'LA5H0CNSTAA2G64',
    base: 'GCR11JA67NJ15N3',
    baseLabel: 'Nightshade Woods',
    sign: 'signpost_1',
    arrive: Object.freeze({ x: -2740, y: -48 }),
    hut: Object.freeze({ x: -460, y: -62 }),
    charter: Object.freeze({ x: -980, y: -50 }),
    bookcase: Object.freeze({ x: 40, y: -50 }),
    garden: Object.freeze({ x: 1500, y: -49 }),
    mine: Object.freeze({ x: 2190, y: -32 }),
    shrine: Object.freeze({ x: 600, y: -45 }),
  }),
  'forest-1': Object.freeze({
    kind: 'forest',
    name: 'Group Forest 1',
    glitch: 'LA9IKALC0BA2VJP',
    base: 'GLIF6R3R9GE1GQB',
    baseLabel: 'Burnabee',
    sign: 'signpost_2',
    arrive: Object.freeze({ x: 2700, y: -42 }),
    hut: Object.freeze({ x: 1560, y: -42 }),
    charter: Object.freeze({ x: 2060, y: -44 }),
    bookcase: Object.freeze({ x: 1060, y: -53 }),
    garden: Object.freeze({ x: -1280, y: -31 }),
    mine: Object.freeze({ x: 250, y: -40 }),
    shrine: Object.freeze({ x: -600, y: -41 }),
  }),
  'forest-2': Object.freeze({
    kind: 'forest',
    name: 'Group Forest 2',
    glitch: 'LA92HU6EPAA25JL',
    base: 'GLI23UJNDHD1A4V',
    baseLabel: 'Upper Valley Heights',
    sign: 'signpost_1',
    arrive: Object.freeze({ x: 2640, y: -335 }),
    hut: Object.freeze({ x: 1720, y: -377 }),
    charter: Object.freeze({ x: 2230, y: -378 }),
    bookcase: Object.freeze({ x: 1210, y: -370 }),
    garden: Object.freeze({ x: -600, y: -109 }),
    mine: Object.freeze({ x: -1650, y: -94 }),
    shrine: Object.freeze({ x: -1100, y: -107 }),
  }),
});

/**
 * The eight halls laid from a template (job: its template and whether mirrored). Halls one street
 * apart get different templates (Addingfoot Trip's beside Evanfell Craine's and Fairgower Lane's);
 * two on one template are laid mirrored apart, and each has its own lot's sky.
 */
export const HALL_TEMPLATE_HALLS = Object.freeze({
  // #1178 (Austin 2026-12-11): Estevan Hummock's walk (ground_y -375) and Waylon Way's (-340) are high, so
  // their far hills stop 117-141 px over the template's ground: these two keep the template's own far layers.
  689: Object.freeze({ template: 'meadow-1', mirror: false, far: 'template' }),
  690: Object.freeze({ template: 'meadow-2', mirror: false }),
  691: Object.freeze({ template: 'meadow-2', mirror: true, far: 'template' }),
  693: Object.freeze({ template: 'meadow-1', mirror: true }),
  694: Object.freeze({ template: 'forest-1', mirror: false }),
  695: Object.freeze({ template: 'forest-1', mirror: true }),
  696: Object.freeze({ template: 'forest-2', mirror: false }),
  698: Object.freeze({ template: 'forest-2', mirror: true }),
});

/** The room each place keeps clear (half-width, and how high over the floor nothing may stand). */
export const HALL_PLACE_ROOM = Object.freeze({
  // The mansion (733 x 700, js/group-hall-upgrades.js HALL_BUILDINGS) with a little to spare.
  hut: Object.freeze({ half: 420, up: 740 }),
  garden: Object.freeze({ half: 180, up: 240 }),
  mine: Object.freeze({ half: 300, up: 260 }),
  charter: Object.freeze({ half: 130, up: 260 }),
  bookcase: Object.freeze({ half: 110, up: 260 }),
  shrine: Object.freeze({ half: 160, up: 360 }),
});

/** The Mining Area's rocks, from its middle (js/group-hall-upgrades.js: two Metal, a Dullite, a Beryl; shapes 1 and 2 fit 140 px apart). */
export const HALL_MINE_ROCKS = Object.freeze([
  Object.freeze({ dx: -210, shape: 1 }),
  Object.freeze({ dx: -70, shape: 2 }),
  Object.freeze({ dx: 70, shape: 1 }),
  Object.freeze({ dx: 210, shape: 1 }),
]);

/** The Community Garden's one bed (js/garden-beds.js: 4 x 2, 265 px wide). */
export const HALL_GARDEN_BED = Object.freeze({ cols: 4, rows: 2, gardenType: 'default', style: 'none' });

/** The ground and its earth, which the hut stands in front of and which a cleared place keeps. */
export const HALL_GROUND = Object.freeze({
  meadow: /^(evenground|mound_dirt|crosssection|dirt_crosssection|patch_rough|patch_dirt|transition_hill|grass_transition|corey3_patch|ug_ground|ug_exface|moss_|patch_hilite)/,
  forest: /^(dirt_platform|dirt_mound|dirt_crosssection|crosssection|mound_dirt|patch_mossy|patch_dirt|transition_grass|grass_transition|ug_ground|ug_exface|evenground|fallen_leaves|moss_)/,
});

/** A street template's hall, or null. */
export const hallTemplateOf = (job) => {
  const row = HALL_TEMPLATE_HALLS[String(job || '')];
  return row ? { ...row, ...HALL_TEMPLATES[row.template], key: row.template } : null;
};

const clone = (v) => JSON.parse(JSON.stringify(v));

/** PURE: x mirrored about the street's middle. */
export const mirrorX = (bounds, x) => bounds.l + bounds.r - x;

/** PURE: a street drawn the other way round: every deco, platform, wall, ladder and signpost. */
export function mirrorStreet(street) {
  const s = clone(street);
  const B = s.bounds;
  for (const layer of s.layers || []) {
    // The middleground is in world px; every other layer in its own, 0 to its width (street-render).
    const flipX = layer.name === 'middleground' || !(layer.w > 0) ? (x) => mirrorX(B, x) : (x) => layer.w - x;
    for (const d of layer.decos || []) {
      d.x = flipX(d.x);
      if (d.r) d.r = -d.r;
      if (d.flip) delete d.flip;
      else d.flip = true;
    }
  }
  for (const p of s.platforms || []) {
    const [x1, y1, x2, y2] = [mirrorX(B, p.x2), p.y2, mirrorX(B, p.x1), p.y1];
    Object.assign(p, { x1, y1, x2, y2 });
  }
  for (const w of [...(s.barriers || []), ...(s.walls || []), ...(s.ladders || []), ...(s.signposts || [])]) w.x = mirrorX(B, w.x);
  return s;
}

/** PURE: the walk line's y under x nearest `near` (platforms you stand on), or null. */
export function walkY(platforms, x, near) {
  let best = null;
  for (const p of platforms || []) {
    if (p.pc_perm != null && p.pc_perm !== -1) continue;
    const lo = Math.min(p.x1, p.x2);
    const hi = Math.max(p.x1, p.x2);
    if (x < lo || x > hi || hi === lo) continue;
    const y = p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1);
    if (best == null || Math.abs(y - near) < Math.abs(best - near)) best = y;
  }
  return best == null ? null : Math.round(best);
}

/** PURE: does a deco stand up out of the ground near `floor` (world px), as a tree, bush or log does? */
function standsUp(d, floor, ground) {
  if (ground.test(d.sprite)) return false;
  const top = d.y - d.h;
  if (top >= floor - 45) return false; // low plants, grass and moss
  return true;
}

/**
 * PURE: a template hall's places on its street (world px), mirrored as the hall is, each on the
 * walk line: { arrive, hut, charter, bookcase, garden, mine, rocks }. `platforms` are the
 * composed street's (mirrored already).
 */
export function templatePlaces(t, platforms, bounds) {
  const on = (x, near) => {
    const y = walkY(platforms, x, near);
    if (y == null) throw new Error(`${t.name} (${t.baseLabel}): no walk line at x ${x}`);
    return { x, y };
  };
  const at = (p) => on(t.mirror ? mirrorX(bounds, p.x) : p.x, p.y);
  const mine = at(t.mine);
  return {
    arrive: at(t.arrive),
    hut: at(t.hut),
    charter: at(t.charter),
    bookcase: at(t.bookcase),
    garden: at(t.garden),
    mine,
    shrine: t.shrine ? at(t.shrine) : null,
    rocks: HALL_MINE_ROCKS.map((r) => ({ ...on(mine.x + r.dx, mine.y), shape: r.shape })),
  };
}

/**
 * PURE: a template hall's street before the hall's own pieces: the template (mirrored when the
 * hall is), its sky and far layers swapped for the lot street's (`backdrop`; with `far: 'template'`
 * only the sky, the template's far layers kept, #1178), every place cleared,
 * the template's other signposts, boxes and doors left out. Returns { street, places }.
 * @param {object} base the template's archived street JSON
 * @param {object} backdrop the hall's lot street JSON
 * @param {{ template: string, mirror: boolean, far?: string }} hall HALL_TEMPLATE_HALLS row
 */
export function composeTemplateStreet(base, backdrop, hall) {
  const t = { ...HALL_TEMPLATES[hall.template], mirror: hall.mirror === true };
  if (!t.base) throw new Error(`no hall template ${hall.template}`);
  if (String(base?.tsid) !== t.base) throw new Error(`${t.name} is laid on ${t.base}, not ${base?.tsid}`);
  const s = t.mirror ? mirrorStreet(base) : clone(base);
  const B = s.bounds;
  const W = B.r - B.l;
  const ground = HALL_GROUND[t.kind];
  const places = templatePlaces(t, s.platforms, B);
  // Every place's room (world px): [x0, x1, floor, top].
  const roomOf = (k, p, r) => ({ k, x0: p.x - r.half, x1: p.x + r.half, floor: p.y, top: p.y - r.up });
  const rooms = ['hut', 'garden', 'mine', 'charter', 'bookcase'].map((k) => roomOf(k, places[k], HALL_PLACE_ROOM[k]));
  // #1144: front layers (z > 0) draw over working objects, so keep every non-ground front deco off
  // all of them (including shrine, Giant's Request board and mystery seed, and shorter bushes/grass).
  const frontRooms = [...rooms];
  if (places.shrine) frontRooms.push(roomOf('shrine', places.shrine, HALL_PLACE_ROOM.shrine));
  const goalSide = places.charter.x > places.hut.x ? 1 : -1;
  let goalBoardX = places.charter.x + goalSide * 220;
  let goalBoardY = places.charter.y;
  if (Math.abs(goalBoardX - places.bookcase.x) < 200 || Math.abs(goalBoardX - places.mine.x) < 410) {
    goalBoardX = places.hut.x - goalSide * 490;
    goalBoardY = places.hut.y;
  }
  frontRooms.push(roomOf('goalBoard', { x: goalBoardX, y: goalBoardY }, { half: 110, up: 220 }));
  frontRooms.push(roomOf('goalSeed', { x: places.garden.x + (HALL_GARDEN_BED.cols * 50) / 2 + 110, y: places.garden.y }, { half: 100, up: 260 }));
  const inRoom = (x0, x1, top, bottom) => rooms.find((r) => x1 > r.x0 && x0 < r.x1 && top < r.floor - 30 && bottom > r.top);
  const inFrontRoom = (x0, x1, top, bottom) => frontRooms.find((r) => x1 > r.x0 && x0 < r.x1 && top < r.floor && bottom > r.top);
  const kept = [];
  const farOwn = hall.far === 'template';
  const isBack = (l) => (Number(l.z) || 0) < 0;
  // The lot's sky and far layers, or (#1178, far: 'template') the lot's sky over the template's own far layers.
  const back = farOwn
    ? [...(backdrop.layers || []).filter((l) => isBack(l) && l.name === 'sky').map(clone), ...(s.layers || []).filter((l) => isBack(l) && l.name !== 'sky')]
    : (backdrop.layers || []).filter(isBack).map(clone);
  for (const layer of s.layers || []) {
    const z = Number(layer.z) || 0;
    if (z < 0) continue; // the back layers above instead
    if (layer.name === 'middleground') {
      layer.decos = (layer.decos || []).filter((d) => {
        const r = inRoom(d.x - d.w / 2, d.x + d.w / 2, d.y - d.h, d.y);
        return !r || !standsUp(d, r.floor, ground);
      });
    } else if (layer.w > 0) {
      // A near layer slides past: where a deco shows when the camera is on it, about its share of the street.
      const k = W / layer.w;
      const ky = (B.b - B.t) / (layer.h || (B.b - B.t));
      layer.decos = (layer.decos || []).filter((d) => {
        if (ground.test(d.sprite)) return true;
        const x = B.l + d.x * k;
        const y = B.t + d.y * ky;
        return !inFrontRoom(x - (d.w / 2) * k, x + (d.w / 2) * k, y - d.h, y);
      });
    }
    kept.push(layer);
  }
  s.layers = [...back, ...kept];
  s.gradient = { ...backdrop.gradient };
  const sign = (s.signposts || []).find((p) => p.id === t.sign);
  if (!sign) throw new Error(`${t.baseLabel} has no ${t.sign}`);
  s.signposts = [sign];
  s.doors = [];
  delete s.boxes;
  delete s.internalLabel;
  return { street: s, places, template: t };
}
