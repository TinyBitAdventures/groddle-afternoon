/**
 * FURNITURE OUT IN THE YARD (ours, report #1189, idea I436; Austin 2026-12-11: "build it"; 2026-12-13: direct
 * placement, the campfire made simple, an outdoor list by style, the yard's own allowance).
 *
 * Glitch never set furniture outdoors: a home's yard took only Cultivate's classes (locations/inc_cultivation.js
 * cultivation_classes), and every piece stood inside the house. Here the styles drawn for the open air (the list
 * in js/yard-furniture-data.js: log and mushroom benches, stumps, plants, mushroom and tree lamps, the Camp Fire
 * Pit) may stand in a yard that is part of the room's own place: your treehouse's garden yard (js/treehouse.js
 * TREEHOUSE.yard) and your house's back yard (left of the house, the same scene). Not the home street: that is a
 * street of its own with no furniture at all.
 *
 * How one gets out there: in Decorate the yard is a drop surface like a floor (from the Furniture tray, or a piece
 * dragged out of the room); outside Decorate a piece's menu's "Carry out to the yard" / "Bring inside" (phones
 * too), or a drag in the yard. A Fireplace goes out in any style and becomes its Camp Fire Pit there (upgrade
 * 720, free); its own style is kept on the row (`indoorStyle`) and comes back when it is brought in, so a paid
 * style is never lost or charged again. Out there a piece keeps its style (bring it in to change it). The yard
 * holds up to YARD_MAX_PIECES, its own allowance (a room has no piece limit: home-decor MAX_STORAGE_STACK's note).
 * A piece that stays indoors, or one more than the yard holds, is refused there with its reason (the tray greys
 * what stays indoors while a carried piece is over the yard: R85, show it greyed with the reason).
 *
 * The placed row keeps `yard: true` with its x (room x, left of the room) and y (the yard's ground), saved with
 * the room as any piece; the site copies a room's rows whole (Neighbours.php homesSlice), so a visitor sees it.
 * Pieces keep off the yard's cultivations, its fixed things (yardFixedSpans: the Magic Rock, a Craftybot's box) and each other. A light keeps its light: at night a lit lamp or
 * fire glows over the yard (js/home-night.js: an outdoor light's pool and halo over the world's night).
 *
 * I1311 (Austin 2026-12-30): a tower apartment's balcony takes the same pieces, on the stone between its garden bed and
 * the step into the room, as many as fit there (`max`, `strict`: a full balcony refuses, a piece never stands in the garden).
 *
 * Pure: no Pixi, no DOM.
 */

import { YARD_FURNITURE } from './yard-furniture-data.js?v=ab3ef8f2';

/** The class whose every style may go out: it becomes its Camp Fire Pit there. */
export const YARD_FIREPLACE = Object.freeze({ classTsid: 'furniture_fireplace', upgradeId: '720' });

/** The styles that may stand outdoors, by class ('' a class's plain piece): js/yard-furniture-data.js. */
export const OUTDOOR_STYLES = Object.freeze(Object.fromEntries(Object.entries(YARD_FURNITURE).map(([cls, rows]) => [cls, Object.freeze(Object.keys(rows))])));

/** How many pieces a yard holds (its own allowance, beside the room's). */
export const YARD_MAX_PIECES = 6;

/** I1311: how many a tower apartment's balcony holds. Its free floor is about 245 px beside its first garden: one bench, or two or three small pieces. */
export const BALCONY_MAX_PIECES = 3;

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
  staysIndoors: 'That stays indoors.',
  yardFull: `The yard has room for ${YARD_MAX_PIECES} pieces.`,
  balconyFull: 'There is no room left on the balcony.',
});

/**
 * Place-aware labels and feedback for carrying furniture between a room and its yard/cellar:
 * distinguishes a house's back yard (to the left, not the Home Street) and a Bog Apartment's
 * root cellar so pieces never appear to vanish off-screen without explanation.
 * A yard of any other home (a model home's) has the plain words, never the house's.
 */
export function yardPlaceText(kind = 'back') {
  if (kind === 'cellar') {
    return {
      carryOut: 'Carry to the root cellar',
      carryOutTip: 'Set it down in your root cellar',
      bringIn: 'Bring back up',
      bringInTip: 'Carry it back up to your apartment',
      outLine: (name) => `You set the ${name} down in your root cellar.`,
      inLine: (name) => `You bring the ${name} back up to your apartment.`,
      outToast: (name, inYard) => (inYard ? `Set ${name} in your root cellar.` : `Moved ${name} down to your root cellar.`),
      inToast: (name, inYard) => (inYard ? `Moved ${name} back up to your apartment.` : `Brought ${name} back up.`),
    };
  }
  if (kind === 'treehouse') {
    return {
      carryOut: YARD_PIECE_TEXT.carryOut,
      carryOutTip: 'Set it on your treehouse yard ground (to the left)',
      bringIn: YARD_PIECE_TEXT.bringIn,
      bringInTip: 'Carry it back into your treehouse',
      outLine: (name) => `You set the ${name} out in your treehouse yard.`,
      inLine: (name) => `You bring the ${name} back inside your treehouse.`,
      outToast: (name, inYard) => (inYard ? `Set ${name} in your treehouse yard.` : `Moved ${name} out to your treehouse yard (walk left to see it).`),
      inToast: (name, inYard) => (inYard ? `Moved ${name} back inside your treehouse.` : `Brought ${name} inside.`),
    };
  }
  if (kind === 'balcony') {
    return {
      carryOut: 'Carry out to the balcony',
      carryOutTip: 'Set it on the stone by your balcony garden',
      bringIn: YARD_PIECE_TEXT.bringIn,
      bringInTip: 'Carry it back into the room',
      outLine: (name) => `You set the ${name} out on your balcony.`,
      inLine: YARD_PIECE_TEXT.inLine,
      outToast: (name, inYard) => (inYard ? `Set ${name} on your balcony.` : `Moved ${name} out to your balcony (walk left to see it).`),
      inToast: (name) => `Brought ${name} inside.`,
    };
  }
  if (kind !== 'back') {
    return {
      carryOut: YARD_PIECE_TEXT.carryOut,
      carryOutTip: YARD_PIECE_TEXT.carryOutTip,
      bringIn: YARD_PIECE_TEXT.bringIn,
      bringInTip: YARD_PIECE_TEXT.bringInTip,
      outLine: YARD_PIECE_TEXT.outLine,
      inLine: YARD_PIECE_TEXT.inLine,
      outToast: (name, inYard) => (inYard ? `Set ${name} in the yard.` : `Moved ${name} out to the yard.`),
      inToast: (name) => `Brought ${name} inside.`,
    };
  }
  return {
    carryOut: 'Carry to the back yard',
    carryOutTip: 'Set it out in your back yard (to the left)',
    bringIn: YARD_PIECE_TEXT.bringIn,
    bringInTip: 'Carry it back into the house',
    outLine: (name) => `You set the ${name} out in your back yard.`,
    inLine: (name) => `You bring the ${name} back inside the house.`,
    outToast: (name, inYard) => (inYard ? `Set ${name} in your back yard.` : `Moved ${name} to your back yard (walk left to see it).`),
    inToast: (name, inYard) => (inYard ? `Moved ${name} back inside the house.` : `Brought ${name} inside.`),
  };
}

/** PURE: does this style itself stand outdoors (on the list as it is)? */
export function outdoorStyle(classTsid, upgradeId = '') {
  const styles = OUTDOOR_STYLES[classTsid];
  return Boolean(styles) && styles.includes(String(upgradeId || ''));
}

/** PURE: the style a piece takes out in the yard (an outdoor-ready style keeps its own; an indoor Fireplace wears Camp Fire Pit 720), or null when it stays indoors. */
export function yardStyleFor(classTsid, upgradeId = '') {
  const id = String(upgradeId || '');
  if (outdoorStyle(classTsid, id)) return id;
  if (classTsid === YARD_FIREPLACE.classTsid) return YARD_FIREPLACE.upgradeId;
  return null;
}

/** PURE: does this placed yard piece's class have more than one outdoor-ready style to switch between outdoors? */
export function canStyleOutdoors(row) {
  if (!row) return false;
  const styles = OUTDOOR_STYLES[row.classTsid];
  return Boolean(styles) && styles.length > 1;
}

/** PURE: may this piece (class and style) go out to the yard? */
export function goesOutdoors(classTsid, upgradeId = '') {
  return yardStyleFor(classTsid, upgradeId) != null;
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
export function yardSpan({ left, right, y, spans = [], splitX = null, splitY = null } = {}, x0 = 0, edge = YARD_PIECE_EDGE) {
  const l = Number(left) + edge - Number(x0);
  const r = Number(right) - edge - Number(x0);
  if (!Number.isFinite(l) || !Number.isFinite(r) || !Number.isFinite(Number(y)) || r - l < 2 * edge) return null;
  const blocked = (Array.isArray(spans) ? spans : [])
    .map((s) => ({ l: Math.round(Number(s?.x1) - Number(x0)), r: Math.round(Number(s?.x2) - Number(x0)) }))
    .filter((s) => Number.isFinite(s.l) && Number.isFinite(s.r) && s.r > s.l);
  const out = { left: Math.round(l), right: Math.round(r), y: Math.round(Number(y)), blocked };
  if (splitX != null && Number.isFinite(Number(splitX)) && splitY != null && Number.isFinite(Number(splitY))) {
    out.splitX = Math.round(Number(splitX) - Number(x0));
    out.splitY = Math.round(Number(splitY));
  }
  return out;
}

/**
 * PURE: is room point (x, y) over the yard? Left of `yard.right`, and when the yard extends under an elevated
 * room (hanging treehouse porch zone: `splitX`..`right`), `y` must be down at or below `splitY` so dragging
 * over the indoor deck above does not drop onto the yard ground below.
 */
export function overYard(yard, x, y = null) {
  if (!yard || !Number.isFinite(Number(x)) || Number(x) > yard.right) return false;
  if (Number.isFinite(yard.splitX) && Number.isFinite(yard.splitY) && Number(x) > yard.splitX) {
    return y != null && Number.isFinite(Number(y)) && Number(y) >= yard.splitY;
  }
  return true;
}

/** The gap a piece keeps from a cultivation's ground (world px). */
export const YARD_PIECE_GAP = 8;

/**
 * PURE: a piece `half` wide each side kept on the yard's ground at room x, clear of its cultivations (the nearest
 * clear spot; a cultivation never steps aside for it, as the street's fixtures step aside for cultivations): its
 * x, or null when it can't fit at all. With no clear spot anywhere it stands where asked (a `strict` yard: null).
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
  if (!spots.length) return yard.strict === true ? null : at;
  return spots.reduce((best, c) => (Math.abs(c - at) < Math.abs(best - at) ? c : best));
}

/**
 * The yard's own fixed things a piece keeps clear of, as it keeps off cultivation ground (coordinator review
 * 2026-12-13: a lit pit set down behind the Craftybot's box was hidden): the Magic Rock reading by the house
 * (homes-feature spawnRock) and the box a Craftybot or a Butler keeps there (butler_box, location.js: the
 * rock's x - 124). The ramp up into the house is past the yard's right end already (yardSpan's edge).
 */
export const YARD_FIXED_CLASSES = Object.freeze(['magic_rock', 'butler_box']);

/** How far above or below the yard's walk line a fixed thing's foot may stand and still be on the yard's ground (world px). */
export const YARD_FIXED_FOOT = 40;

/**
 * PURE: the world spans ({ x1, x2 }: for yardSpan's `spans`) of the yard's fixed things among `things`
 * ([{ classId, x1, x2, y }], world px: their drawn left and right, and their foot), those standing on this
 * yard's ground (`ground`: { left, right, y } in world px) only.
 */
export function yardFixedSpans(things, ground) {
  if (!ground) return [];
  return (Array.isArray(things) ? things : [])
    .filter((t) => YARD_FIXED_CLASSES.includes(t?.classId) && Number.isFinite(t.x1) && Number.isFinite(t.x2) && t.x2 > t.x1)
    .filter((t) => t.x2 >= ground.left && t.x1 <= ground.right && Math.abs(Number(t.y) - ground.y) <= YARD_FIXED_FOOT)
    .map((t) => ({ x1: Math.round(t.x1), x2: Math.round(t.x2) }));
}

/** PURE: how many of these rows stand out in the yard (`excludeId`'s not counted). */
export function yardPieceCount(placed, excludeId = null) {
  return (Array.isArray(placed) ? placed : []).filter((row) => isYardPiece(row) && row.id !== excludeId).length;
}

/**
 * PURE: why this piece can't go out to the yard now, or '': 'indoor' (its style stays indoors) or 'full' (the
 * yard holds YARD_MAX_PIECES already; a piece already out there moves freely). `excludeId`: the piece moved.
 */
export function yardRefusal(placed, classTsid, upgradeId = '', excludeId = null, yard = null) {
  if (!goesOutdoors(classTsid, upgradeId)) return 'indoor';
  const mover = excludeId == null ? null : (Array.isArray(placed) ? placed : []).find((row) => row.id === excludeId);
  if (isYardPiece(mover)) return '';
  return yardPieceCount(placed, excludeId) >= (yard?.max ?? YARD_MAX_PIECES) ? 'full' : '';
}

/** The words for yardRefusal's reasons. */
export function yardRefusalText(reason, yard = null) {
  return reason === 'indoor' ? YARD_PIECE_TEXT.staysIndoors : reason === 'full' ? (yard?.strict ? YARD_PIECE_TEXT.balconyFull : YARD_PIECE_TEXT.yardFull) : '';
}

/** PURE: a piece's own style (the one it has indoors): its kept `indoorStyle` while out in the yard, else its style. */
export function indoorStyleOf(row) {
  return typeof row?.indoorStyle === 'string' ? row.indoorStyle : String(row?.upgradeId || '');
}

/**
 * Out to the yard: the row wears its yard style (yardStyleFor), keeping its own in `indoorStyle` when they
 * differ (a Fireplace's Rustic, Firebog or paid style), and is marked `yard`. Returns the row.
 */
export function wearYardStyle(row, yardStyle) {
  if (!row) return row;
  const own = indoorStyleOf(row);
  const out = String(yardStyle ?? own);
  if (out !== own) row.indoorStyle = own;
  else delete row.indoorStyle;
  if (out) row.upgradeId = out;
  else delete row.upgradeId;
  row.yard = true;
  return row;
}

/** Back inside: the row takes its own style back (nothing bought again, nothing lost) and is no longer `yard`. Returns the row. */
export function wearIndoorStyle(row) {
  if (!row) return row;
  if (typeof row.indoorStyle === 'string') {
    if (row.indoorStyle) row.upgradeId = row.indoorStyle;
    else delete row.upgradeId;
  }
  delete row.indoorStyle;
  delete row.yard;
  return row;
}
