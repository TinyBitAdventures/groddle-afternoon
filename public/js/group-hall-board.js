/**
 * Lane libfind (Austin 2026-12-12): where a hall street's project board stands.
 *
 * Hall 689's group could not find how to start their Library: its only way in was the street's
 * project board ("Project available"), and the street jobs' planner had put it about 3,500 px from
 * the hall, or 220 px from wherever you arrived when the page came in before the hall's rows.
 * On a hall street the board for the hall's projects now stands by the Bookcase, where the
 * Library's build stage and Annex go up, clear of everything else that stands there.
 *
 * PURE: no engine, no DOM. Places are world px (the street's own coordinates, bounds l -3000).
 */
import { HALL_STREET_JOBS, hallUpgradePins } from './group-hall-street.js?v=22ed396c';
import { BOOKCASE_ART, CHARTER_ART, HALL_BOOK_PLACES } from './group-hall-books.js?v=2781a574';
import { LIBRARY_ANNEX, libraryAnnexX } from './group-hall-library.js?v=6575e179';
import { GOAL_PLACES_BY_HAND, SEED_KIND_IDS, SEED_PLOT_ART, SEED_READY, boardArt, goalPlacesFrom, seedArt } from './hall-goals.js?v=839dbf8e';
import { HALL_SHRINE_DAIS_ART, HALL_SHRINE_SPOTS } from './group-hall-shrine.js?v=67b64d35';
import { HALL_GROUND, walkY } from './group-hall-template.js?v=b27cd498';
import { HALL_UPGRADES } from './group-hall-upgrades.js?v=39c307d6';
import { ROCK_SHAPE_WIDTHS } from './street-ecology.js?v=fe499c55';

/**
 * The board (Tiny Speck's sign_stake, 67 x 105; its hit box is 70 x 110), the room kept round it,
 * how far a spot by the Library's footprint may be before the board stands by the Bookcase itself,
 * and how far up or down from the Bookcase's floor a spot may be.
 */
export const HALL_BOARD = Object.freeze({ w: 67, h: 110, margin: 12, step: 5, reach: 420, floor: 120, far: 3000 });

/** Widest of each thing that stands on a hall street, px. */
const LIBRARY_W = Math.max(...Object.values(LIBRARY_ANNEX).map((a) => a.w));
const GARDEN_W = 280; // street-ecology.js PLACEMENT_FOOTPRINTS.gardens (a 4-column bed and its crops)
const ROCK_W = Math.max(...Object.values(ROCK_SHAPE_WIDTHS).flat());
/** The Mining Area's rocks in their pinned order (two Metal, a Dullite, a Beryl: js/group-hall-street.js hallUpgradePins). */
const MINE_ROCKS = Object.entries(HALL_UPGRADES.find((u) => u.key === 'mining')?.counts || {}).flatMap(([cls, n]) => Array(n).fill(cls));
const rockW = (i, shape) => ROCK_SHAPE_WIDTHS[MINE_ROCKS[i]]?.[shape] || ROCK_W;
/** The seed the request plants grows into a trant: its widest full-grown frame. */
const SEED_W = Math.max(SEED_PLOT_ART.w, ...SEED_KIND_IDS.map((k) => seedArt(SEED_READY, k).w));
const SIGNPOST_W = 160;
const GROUND = new RegExp(`${HALL_GROUND.meadow.source}|${HALL_GROUND.forest.source}|groddle_shadow_spot`);
/**
 * Behind the board (the middle layer) only what stands tall blocks it: trees, tree stacks, the hut.
 * Bushes, ferns, plants and gravel (at most 144 px on the hall streets) are things a stake stands in
 * front of, as Tiny Speck's own signs do. In front of it (a front layer), anything that would cover it.
 */
const TALL = 150;

/**
 * Where a tree on a hall street meets the ground: the share of its drawn width [left, right] that its
 * bottom 160 drawn px cover (its trunk and roots, not the crown over the walk). Measured on each
 * art's alpha (over 60) at the smallest size a hall street draws it; a flipped tree mirrors it. A
 * tall deco not listed blocks its whole width (the hut, a tree added later).
 */
export const TREE_FEET = Object.freeze({
  tree_bare_tall_1: [0.16, 0.91],
  tree_bare_thin_1: [0.41, 0.75],
  tree_canopy_1: [0.13, 0.9],
  tree_coniferous_1: [0.04, 0.97],
  tree_coniferous_2: [0.04, 0.88],
  tree_coniferous_fg_1: [0.34, 0.71],
  tree_coniferous_fg_2: [0.18, 0.59],
  tree_deciduous1: [0.32, 0.72],
  tree_deciduous3: [0.42, 0.67],
  tree_stack_base: [0.14, 0.93],
  tree_stack_base_3: [0.14, 0.86],
  tree_stack_base_4: [0.1, 0.97],
  tree_stack_leafy_1: [0, 1],
  tree_stack_trunk: [0.03, 0.99],
});

/** PURE: the x span a middle-layer deco takes on the ground (world px). */
function decoFoot(d) {
  const w = Number(d.w) || 0;
  const left = Number(d.x) - w / 2;
  const f = TREE_FEET[d.sprite];
  if (!f) return { l: left, r: left + w };
  const [a, b] = d.flip ? [1 - f[1], 1 - f[0]] : f;
  return { l: left + a * w, r: left + b * w };
}

const span = (what, x, w) => ({ what, l: x - w / 2, r: x + w / 2 });

/**
 * PURE: what stands on hall `job`'s street at `level` (0 hut or shack, 1 clubhouse, 2 mansion), as
 * spans of world x { what, l, r } (and t, b for decos, which block only if they reach the board's
 * height). `street` is the street's data as the game drew it at that level (js/group-hall-upgrades.js
 * hallStreetAt: its hall building is the door_group_hall_room door); `planned` are the planner's
 * gardens and rocks in street px ({ x, w }: a hall laid by hand has no pinned ones); `library`
 * keeps the Library's footprint (its build stage, then its Annex) clear.
 */
export function hallBoardBlocks(job, { street, level = 0, library = true, planned = [] } = {}) {
  const key = String(job || '');
  const place = HALL_BOOK_PLACES[key];
  if (!place || !street) return [];
  const B = street.bounds || { l: -3000, t: -1000, r: 3000, b: 0 };
  const out = [span('bookcase', place.bookcase.x, BOOKCASE_ART.w), span('charter', place.charter.x, CHARTER_ART.w)];
  if (library) out.push(span('library', libraryAnnexX(place.bookcase.x), LIBRARY_W));
  // The hall building and its door (the whole building is the door: its middle at x, w wide).
  for (const d of street.doors || []) {
    if (d.id === 'door_group_hall_room') out.push(span('hall', B.l + Number(d.x), Number(d.w) || 120));
  }
  for (const s of street.signposts || []) out.push(span('signpost', Number(s.x), SIGNPOST_W));
  const layout = HALL_STREET_JOBS[key]?.layout;
  const goals = GOAL_PLACES_BY_HAND[key] || goalPlacesFrom(layout);
  if (goals?.board) out.push(span('request', goals.board.x, boardArt(0, 1).w));
  if (goals?.seed) out.push(span('seed', goals.seed.x, SEED_W));
  if (HALL_SHRINE_SPOTS[key]) out.push(span('shrine', HALL_SHRINE_SPOTS[key].x, HALL_SHRINE_DAIS_ART.w));
  // A template hall's garden and rocks stand where its layout pins them, from the level that builds them.
  const pins = hallUpgradePins(key);
  if (pins && level >= 1) for (const g of pins.gardenBeds) out.push(span('garden', B.l + g.x, Math.max(GARDEN_W, (Number(g.cols) || 4) * 50)));
  if (pins && level >= 2) pins.rockSpots.forEach(([x, , shape], i) => out.push(span('rock', B.l + x, rockW(i, shape))));
  for (const p of planned || []) if (Number.isFinite(p?.x)) out.push(span(p.what || 'planned', B.l + p.x, Number(p.w) || ROCK_W));
  // Trees and the hut (what stands tall in the middle layer), and front art.
  const W = (B.r - B.l) || 6000;
  const H = (B.b - B.t) || 1000;
  for (const layer of street.layers || []) {
    const z = Number(layer.z) || 0;
    const mid = layer.name === 'middleground';
    if (!mid && !(z > 0)) continue;
    const kx = mid ? 1 : W / (Number(layer.w) || W);
    const ky = mid ? 1 : H / (Number(layer.h) || H);
    for (const d of layer.decos || []) {
      if (GROUND.test(String(d.sprite || '')) || !(Number(d.h) >= (mid ? TALL : 50))) continue;
      const x = mid ? Number(d.x) : B.l + Number(d.x) * kx;
      const y = mid ? Number(d.y) : B.t + Number(d.y) * ky;
      const w = Number(d.w) * kx;
      const foot = mid ? decoFoot(d) : { l: x - w / 2, r: x + w / 2 };
      out.push({ what: `deco:${d.sprite}`, ...foot, t: y - Number(d.h), b: y });
    }
  }
  return out;
}

/** PURE: the first block a board at world (x, y) would stand on, or null when it stands clear. */
export function hallBoardHit(blocks, x, y) {
  const half = HALL_BOARD.w / 2 + HALL_BOARD.margin;
  const top = y - HALL_BOARD.h;
  for (const b of blocks || []) {
    if (!(b.r > x - half && b.l < x + half)) continue;
    if (Number.isFinite(b.t) && !(b.t < y && b.b > top)) continue;
    return b;
  }
  return null;
}

function search(blocks, street, place, limit) {
  const { step, floor } = HALL_BOARD;
  const B = street.bounds || { l: -3000, r: 3000 };
  for (let dx = 0; dx <= limit; dx += step) {
    for (const sign of dx ? [1, -1] : [1]) {
      const x = place.x + sign * dx;
      if (x < B.l + 100 || x > B.r - 100) continue;
      const y = walkY(street.platforms, x, place.y);
      if (y == null || Math.abs(y - place.y) > floor) continue;
      if (!hallBoardHit(blocks, x, y)) return { x, y };
    }
  }
  return null;
}

/**
 * PURE: where the project board stands on hall `job`'s street ({ x, y, by } world px, y on the
 * floor), or null for a street that is not a hall's.
 *  - Beside the Library's footprint first (the stage and the Annex stand there, so starting it never
 *    moves the board), within HALL_BOARD.reach of the Bookcase;
 *  - else, while the Library is not started, right by the Bookcase, where it will go up;
 *  - else the nearest clear spot.
 * `library`: the Library's state (null not started, 'build', 'built'), `level` the hall's.
 */
export function hallBoardSpot(job, { street, level = 0, library = null, planned = [] } = {}) {
  const place = HALL_BOOK_PLACES[String(job || '')]?.bookcase;
  if (!place || !street?.platforms) return null;
  const kept = hallBoardBlocks(job, { street, level, library: true, planned });
  const near = search(kept, street, place, HALL_BOARD.reach);
  if (near) return { ...near, by: 'library' };
  if (!library) {
    const open = search(hallBoardBlocks(job, { street, level, library: false, planned }), street, place, HALL_BOARD.reach);
    if (open) return { ...open, by: 'bookcase' };
  }
  const far = search(kept, street, place, HALL_BOARD.far);
  return far ? { ...far, by: 'far' } : null;
}

/**
 * PURE: the planner's gardens and rocks on a hall street ({ x } street px each, game.js placement) as
 * hallBoardSpot's `planned`: a hall laid by hand (692, 697) has its bed and rocks planned, not pinned.
 */
export function hallBoardPlanned({ gardens = [], rocks = [] } = {}) {
  return [
    ...(gardens || []).filter((p) => Number.isFinite(p?.x)).map((p) => ({ what: 'garden', x: p.x, w: GARDEN_W })),
    ...(rocks || []).filter((p) => Number.isFinite(p?.x)).map((p) => ({ what: 'rock', x: p.x, w: ROCK_W })),
  ];
}
