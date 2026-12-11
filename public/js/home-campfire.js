/**
 * A CAMP FIRE PIT OUT IN THE YARD (ours, report #1189, idea I436; Austin 2026-12-11: "build it").
 *
 * Glitch never set furniture outdoors: a home's yard took only Cultivate's classes (locations/inc_cultivation.js
 * cultivation_classes), and the Fireplace's twelve styles (items/furniture_fireplace.js, upgrades in
 * catalog_furniture.js) stood inside the house. Here the one style drawn for the open air, the Camp Fire Pit
 * (furniture_fireplace upgrade 720, a free style of the Fireplace), may stand in a yard that is part of the room's
 * own place: your treehouse's garden yard (js/treehouse.js TREEHOUSE.yard) and your house's back yard (left of
 * the house, the same scene). Not the home street: that is a street of its own with no furniture at all.
 *
 * How you get one out there (the smallest path, as Fireplaces are owned today): a Fireplace you own, set to its
 * Camp Fire Pit style (free, Change Style), carried out: its menu's "Carry out to the yard" (any room with a yard,
 * on a phone too), or dragged there (Decorate in the house, where the back yard is in view; a drag in the yard
 * outside Decorate). "Bring inside" takes it back in. Outside it keeps its style (bring it in to change it).
 *
 * The placed row keeps `yard: true` with its x (room x, left of the room) and y (the yard's ground), saved with
 * the room as any piece; the site copies a room's rows whole (Neighbours.php homesSlice), so a visitor sees it.
 * It keeps everything a Fireplace has: Light the fire / Put out the fire (js/home-fireplace.js), its fire and
 * its loop, and at night, lit, its warm glow over the yard (js/home-night.js: an outdoor light's pool and halo
 * over the world's night, as a room's lamps glow inside).
 *
 * Pure: no Pixi, no DOM.
 */

/** The classes and styles that may stand outdoors: the Fireplace's Camp Fire Pit only. */
export const OUTDOOR_STYLES = Object.freeze({ furniture_fireplace: Object.freeze(['720']) });

/** How far behind the yard's walk line a piece's stage stands (px up the screen), so its front stones sit on the ground. */
export const YARD_PIECE_DEPTH = 12;

/** How far a piece keeps from the yard's far end past the Back Gate and from the room's wall (world px). */
export const YARD_PIECE_EDGE = 24;

export const YARD_PIECE_TEXT = Object.freeze({
  carryOut: 'Carry out to the yard',
  carryOutTip: 'Set it on the ground outside',
  bringIn: 'Bring inside',
  bringInTip: 'Carry it back into the room',
  outLine: (name) => `You set the ${name} out in the yard.`,
  inLine: (name) => `You bring the ${name} inside.`,
  notEmpty: 'Take what rests on it off first.',
  styleOutside: 'Bring it inside to change its style.',
  ownerOnly: 'Only the owner can move that.',
});

/** PURE: may this piece (class and style) stand outdoors? */
export function goesOutdoors(classTsid, upgradeId = '') {
  const styles = OUTDOOR_STYLES[classTsid];
  return Boolean(styles) && styles.includes(String(upgradeId || ''));
}

/** PURE: is this placed row out in the yard? */
export function isYardPiece(row) {
  return Boolean(row) && row.yard === true;
}

/**
 * PURE: a yard's span for furniture in room x ({ left, right, y, blocked }: the ground's ends a piece keeps
 * between, the ground's walk line, and the spans [{ l, r }] its cultivations stand on), from its world ends,
 * ground and cultivations' world spans ({ x1, x2 }: home-cultivation cultivationSpans) and the room's world x0.
 * Null when it has no room for a piece.
 */
export function yardSpan({ left, right, y, spans = [] } = {}, x0 = 0, edge = YARD_PIECE_EDGE) {
  const l = Number(left) + edge - Number(x0);
  const r = Number(right) - edge - Number(x0);
  if (!Number.isFinite(l) || !Number.isFinite(r) || !Number.isFinite(Number(y)) || r - l < 2 * edge) return null;
  const blocked = (Array.isArray(spans) ? spans : [])
    .map((s) => ({ l: Math.round(Number(s?.x1) - Number(x0)), r: Math.round(Number(s?.x2) - Number(x0)) }))
    .filter((s) => Number.isFinite(s.l) && Number.isFinite(s.r) && s.r > s.l);
  return { left: Math.round(l), right: Math.round(r), y: Math.round(Number(y)), blocked };
}

/** PURE: is room x `x` over the yard (left of its right end)? */
export function overYard(yard, x) {
  return Boolean(yard) && Number.isFinite(Number(x)) && Number(x) <= yard.right;
}

/** The gap a piece keeps from a cultivation's ground (world px). */
export const YARD_PIECE_GAP = 8;

/**
 * PURE: a piece `half` wide each side kept on the yard's ground at room x, clear of its cultivations (the nearest
 * clear spot; a cultivation never steps aside for it, as the street's fixtures step aside for cultivations): its
 * x, or null when it can't fit at all. With no clear spot anywhere it stands where asked.
 */
export function yardX(yard, x, half = 0) {
  if (!yard) return null;
  const lo = yard.left + half;
  const hi = yard.right - half;
  if (hi < lo) return null;
  const at = Math.round(Math.max(lo, Math.min(hi, Number.isFinite(Number(x)) ? Number(x) : hi)));
  const blocked = Array.isArray(yard.blocked) ? yard.blocked : [];
  const clear = (c) => c >= lo && c <= hi && blocked.every((b) => c + half + YARD_PIECE_GAP <= b.l || c - half - YARD_PIECE_GAP >= b.r);
  if (clear(at)) return at;
  const spots = blocked.flatMap((b) => [b.l - half - YARD_PIECE_GAP, b.r + half + YARD_PIECE_GAP]).map(Math.round).filter(clear);
  if (!spots.length) return at;
  return spots.reduce((best, c) => (Math.abs(c - at) < Math.abs(best - at) ? c : best));
}
