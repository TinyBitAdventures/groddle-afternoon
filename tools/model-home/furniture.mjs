/**
 * What a model home is furnished with: Tiny Speck's own CC0 furniture, drawn with the street and never an item, so
 * nothing in one can be taken, moved, opened or stored in. PURE.
 *
 * A piece in a layout is { n, x centre, b foot, flip? } in picture px, where n is either
 * - a street deco (deco_ottoman_1), with its own w and h (or HOUSE_PIECES' size), or
 * - a furniture class with a style, furniture_coffeetable/61 (furniture_desk alone is the plain piece): the art, its size
 *   and where it is sat on come from the game's own furniture catalog (js/furniture-upgrades.js, js/furniture-plats-data.js).
 *
 * Seats: any chair, stool, armchair, bench, sofa, loveseat or bed, and the pieces SEATS names, can be sat on, unless the
 * layout says "seat": false. A bench, sofa, loveseat or bed holds several side by side and one may lie on it.
 */
import { furnitureSize, isFurniture, pieceArt, piecePlatRows, pieceScale } from '../../public/js/home-decor.js?v=0b969a9a';
import { SEAT_CLASSES, seatRun } from '../../public/js/sit-lie.js?v=e7759aaf';

/** The drawn size of the Alakol house's own pieces, for one placed again (their SWF's stage, world px). */
export const HOUSE_PIECES = Object.freeze({
  deco_lawn_chair_1: [154.5, 114.5],
  deco_lawn_table_1: [88, 40.5],
  deco_ottoman_1: [164, 151.5],
  deco_willow_1: [164, 273],
  deco_book_stand: [65, 211],
});

/**
 * Where the house's own pieces are sat on, off their art: x the seat's middle from the art's middle, y its height over
 * the art's foot, w how wide it is, as shares of the drawn size (js/deco-seats.js mapSeat; checked in Chrome).
 */
export const SEATS = Object.freeze({
  deco_alakol_sofa: { kind: 'couch', x: -0.02, y: 0.62, w: 0.78, label: 'Sofa' },
  deco_ottoman_1: { kind: 'chair', x: 0, y: 0.85, w: 0.5, label: 'Ottoman' },
  deco_lawn_chair_1: { kind: 'chair', x: -0.11, y: 0.39, w: 0.3, label: 'Lawn Chair' },
});

const round = (v) => Math.round(v * 1000) / 1000;
const LABELS = { furniture_bed: 'Bed', furniture_sofa: 'Sofa', furniture_loveseat: 'Loveseat', furniture_bench: 'Bench', furniture_chair: 'Chair', furniture_armchair: 'Armchair', furniture_stool: 'Stool' };

/** A furniture piece's own seat line (its plats, over its art's foot), as mapSeat's shares of its art. */
function furnitureSeat(cls, style) {
  if (!SEAT_CLASSES[cls]) return null;
  const { w, h } = furnitureSize(cls, style);
  const s = pieceScale(cls, style);
  const run = seatRun(piecePlatRows(cls, style).map(([x1, y1, x2, y2]) => (x1 <= x2 ? [x1, y1, x2, y2] : [x2, y2, x1, y1]).map((v) => v * s)));
  if (!run.length) return null;
  let left = Math.min(...run.map((l) => l[0]));
  let right = Math.max(...run.map((l) => l[2]));
  const y = Math.max(...run.map((l) => (l[1] + l[3]) / 2));
  // A bed is drawn front on with its pillows in the middle: its line starts there, so a sleeper's head is on them, and
  // runs on along the mattress far enough for two to sit.
  if (cls === 'furniture_bed') [left, right] = [-40, Math.max(right, 80)];
  return { kind: ['furniture_chair', 'furniture_armchair', 'furniture_stool'].includes(cls) ? 'chair' : 'couch', x: round((left + right) / 2 / w), y: round(-y / h), w: round((right - left) / w), label: LABELS[cls] };
}

/** A layout piece as the street draws it: { sprite, src?, w, h, seat? }. */
export function pieceDeco(d) {
  const [cls, style = ''] = d.n.split('/');
  const own = cls.startsWith('furniture_') && isFurniture(cls);
  const size = own ? furnitureSize(cls, style) : { w: HOUSE_PIECES[cls]?.[0], h: HOUSE_PIECES[cls]?.[1] };
  const w = d.w ?? size.w;
  const h = d.h ?? size.h;
  if (!(w > 0 && h > 0)) throw new Error(`model home: no size for ${d.n}`);
  const seat = d.seat === false ? null : { ...(own ? furnitureSeat(cls, style) : SEATS[cls]), ...(d.seat || {}) };
  if (!own) return { sprite: cls, w, h, ...(seat?.kind ? { seat } : {}) };
  const art = pieceArt(cls, style);
  if (!art?.path) throw new Error(`model home: no art for ${d.n}`);
  if (style && !art.path.includes(`/${style}`)) throw new Error(`model home: no style ${d.n}`);
  return { sprite: d.n.replace('/', '_'), src: art.path, w, h, ...(seat?.kind ? { seat } : {}) };
}
