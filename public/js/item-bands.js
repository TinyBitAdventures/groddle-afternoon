/**
 * Which item holder a class draws in, and the entity-layer zIndex that puts it there.
 *
 * The client stacks a street's middleground back to front (MiddleGroundRenderer.setupEndShapes
 * 111-171): decos, background items, normal items, foreground items, other players, your avatar,
 * foremost items. A class's holder comes from its itemDef flags (LocationRenderer.placeItemstackInMG
 * 1508-1517: in_background, else in_foreground, else in_foremostground, else normal); the lists are
 * generated from GameServerJS by tools/build-item-bands.mjs. Within a holder the client draws stacks
 * in stack-z order; the remake keeps each site's own small offset inside the band, then feet y
 * (game.js sorts the entity layer by zIndex, then y).
 *
 * Bands in the entity layer: background 10-19, normal 20-34, foreground 35-48, other players 49.x,
 * your avatar 50, foremost 60 (only the Crusher). Decos and door/signpost dressing stay under 10.
 * A thing summoned beside the player for a short while draws at SUMMONED_Z (below).
 */
import { BACKGROUND_CLASSES, FOREGROUND_CLASSES, FOREMOST_CLASSES, NORMAL_CLASSES } from './item-bands-data.js?v=0ac4551c';

export const BAND_Z = Object.freeze({ background: 10, normal: 20, foreground: 35, foremost: 60 });
/** Exclusive top of each band: an offset never reaches the next band. */
const BAND_TOP = Object.freeze({ background: 20, normal: 35, foreground: 49, foremost: 100 });

/**
 * A thing that pops in beside the player for a short while and waits for them: the Game Show
 * ticket's spinning wheel (gameshow_ticket.js 114-123 puts it 100 px in front of the player), the
 * Smugglers and the Deimaginator. It draws at the top of the foreground holder, over every street
 * item, deco and animal (over the cap itemZ gives any foreground item), under other players (49.x)
 * and your avatar (50).
 * Glitch drew the wheel and the Smuggler in BG_ITEM (in_background), the newest at the top of that
 * holder (MiddleGroundRenderer.addBackgroundItem 242-244, LayerRenderer.addUnder 144-147), so a
 * Mortar Barnacle (a normal item on the wall behind it) drew over the wheel. Austin 2026-11-25 (live):
 * the wheel showed under barnacles; the remake lifts summoned things over the street on purpose.
 */
export const SUMMONED_Z = BAND_TOP.foreground - 0.005;

/**
 * Remake ids that are not GameServerJS classes, mapped to the class they stand in for.
 * The project board is drawn from Tiny Speck's sign_stake art (items/sign_stake.js: neither flag).
 */
export const BAND_ALIASES = Object.freeze({
  street_job_board: 'sign_stake',
  garden_plot: 'garden_new',
  neighbour_mailbox: 'npc_mailbox',
});

const BAND_OF = new Map();
for (const [band, list] of [['normal', NORMAL_CLASSES], ['background', BACKGROUND_CLASSES], ['foreground', FOREGROUND_CLASSES], ['foremost', FOREMOST_CLASSES]]) {
  for (const cls of list) BAND_OF.set(cls, band);
}

/** The GameServerJS class a remake id draws as (aliases; vendor street spirits are street_spirit). */
export function bandClass(classTsid) {
  const cls = String(classTsid || '');
  if (BAND_OF.has(cls)) return cls;
  if (BAND_ALIASES[cls]) return BAND_ALIASES[cls];
  if (/^street_spirit_/.test(cls)) return 'street_spirit';
  return cls;
}

/** 'background' | 'normal' | 'foreground' | 'foremost'; a class GameServerJS does not know is normal. */
export function itemBand(classTsid) {
  return BAND_OF.get(bandClass(classTsid)) || 'normal';
}

/**
 * The zIndex for a class in the entity layer: its band's floor plus `offset` (a site's order among
 * its own band, clamped so it never reaches the next band). A site that draws classes of several
 * bands passes an offset per band ({ background: 9, normal: 1 }).
 */
export function itemZ(classTsid, offset = 0) {
  const band = itemBand(classTsid);
  const lo = BAND_Z[band];
  const raw = offset && typeof offset === 'object' ? offset[band] : offset;
  const off = Math.max(0, Number(raw) || 0);
  return Math.min(lo + off, BAND_TOP[band] - 0.01);
}

/** True when GameServerJS has this class (after aliases); tests use it to keep each site's class real. */
export function knownItemClass(classTsid) {
  return BAND_OF.has(bandClass(classTsid));
}

/**
 * Things of one holder that stand at different depths, their feet on different walk lines (the
 * apartment balcony's two beds, home-cultivation.js BALCONY_BED), draw the nearer over the farther
 * whatever their classes' offsets: a tree in front stands over the garden behind it at every stage,
 * and a garden in front hides the tree behind it. Glitch's yards set every cultivation on one line, so
 * its holders never met this; the balcony (inventions: apartment-balcony) puts one bed in front of the other.
 * `depth` is { rank, of }: rank 0 the farthest of `of` depths. Each depth gets its own slice of the
 * band, back to front, and `z` keeps its place (the site's itemZ offset) inside its slice, so a
 * garden's plants still stand over its bed. One depth (every street: its walk line is one depth)
 * leaves `z` as it is; your avatar (50) and other players stay over every band below them.
 */
export function depthZ(z, depth) {
  const of = Math.floor(Number(depth?.of) || 0);
  if (!Number.isFinite(z) || of <= 1) return z;
  const rank = Math.max(0, Math.min(of - 1, Math.floor(Number(depth.rank) || 0)));
  const band = Object.keys(BAND_Z).find((b) => z >= BAND_Z[b] && z < BAND_TOP[b]);
  if (!band) return z;
  const lo = BAND_Z[band];
  const width = BAND_TOP[band] - lo;
  return lo + (rank * width + (z - lo)) / of;
}
