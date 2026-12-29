/**
 * The Greenhouse Wall wallpaper (idea I887; Austin 2026-12-29: "a greenhouse wall to go with the greenhouse
 * ceiling"; ours, inventions greenhouse-wall): frosted panes in the greenhouse ceiling's wooden frame, with that
 * ceiling's own sky behind them (day, dusk, night and its stars; a Bog apartment's yellow green), soft green hills
 * and a low wooden sill. It papers one stretch of a wall or all of it, as any wallpaper does.
 *
 * Its pieces are a wallpaper's (js/home-wallpaper.js textureHash fields): the wooden frames, see-through between.
 * greenhouseRows puts the view's rows behind each one, and js/greenhouse-wall-view.js draws their sky and tints
 * them. The art is tools/greenhouse-wall/build.py's. PURE.
 */

/**
 * Who can put it up: 'everyone', or 'testers' for only those The Testers' Lab has opened its Greenhouse Ceiling to
 * (js/tester-lab.js, tier 1). Austin's to change: this one word is the whole switch.
 */
export const GREENHOUSE_WALL_FOR = 'everyone';

export const GREENHOUSE_WALL = 'greenhouse_wall';
const DIR = 'assets/homes/greenhouse/';

/**
 * Its swatch, shaped like js/homes-catalog.js HOME_TEXTURE_CONFIGS rows. Every swatch is free to put up here
 * (costCredits is only what Glitch charged for its own), so this one is too.
 */
export const GREENHOUSE_TEXTURES = Object.freeze({
  walls: Object.freeze({
    [GREENHOUSE_WALL]: Object.freeze({
      key: GREENHOUSE_WALL,
      name: 'Greenhouse Wall',
      category: 'Nature',
      costCredits: 0,
      isDefault: false,
      isSubscriber: false,
      ...(GREENHOUSE_WALL_FOR === 'testers' ? { labOnly: true } : {}),
    }),
  }),
});

/** Its pieces by field, as js/home-wallpaper-art.js WALLPAPER_MAPS has every other wallpaper's. */
export const GREENHOUSE_WALL_MAP = Object.freeze({
  left: 'greenhouse_end',
  right: 'greenhouse_end,FLIP',
  left_open: 'greenhouse_end_open',
  wall: 'greenhouse_wall',
  wall_left: 'greenhouse_wall_first',
  wall_right: 'greenhouse_wall_last',
  wall_single: 'greenhouse_wall_single',
  swatch: 'greenhouse_wall_swatch',
});

/** piece -> [placed w, placed h, has a 3x file]. The views are soft: 2x is all they need. */
export const GREENHOUSE_PIECES = Object.freeze({
  greenhouse_end: [150, 458, 1],
  greenhouse_end_open: [150, 393, 1],
  greenhouse_wall: [150, 300, 1],
  greenhouse_wall_first: [150, 300, 1],
  greenhouse_wall_last: [150, 300, 1],
  greenhouse_wall_single: [150, 300, 1],
  greenhouse_wall_swatch: [50, 50, 0],
  greenhouse_sky: [150, 300, 0],
  greenhouse_sky_end: [150, 458, 0],
  greenhouse_sky_end_open: [150, 393, 0],
  greenhouse_hills_1: [150, 300, 0],
  greenhouse_hills_2: [150, 300, 0],
  greenhouse_hills_3: [150, 300, 0],
  greenhouse_hills_end: [150, 458, 0],
  greenhouse_hills_end_open: [150, 393, 0],
  greenhouse_clouds_1: [150, 300, 0],
  greenhouse_clouds_2: [150, 300, 0],
});

export function isGreenhousePiece(piece) {
  return Object.hasOwn(GREENHOUSE_PIECES, String(piece || ''));
}

export function greenhousePieceUrl(piece, hires = false) {
  return `${DIR}${piece}@${hires && GREENHOUSE_PIECES[piece]?.[2] === 1 ? 3 : 2}x.webp`;
}

/**
 * The rows a room draws for one wallpaper row: itself, or for one of these frames its view behind it first: the sky
 * (a plain backing in the frame's own outline, painted over by js/greenhouse-wall-view.js; the room's night shade
 * goes by its pictures, js/home-night.js, so the glass is shaded as the wood is), clouds, then the hills, which run on
 * from one segment to the next (three pictures in turn, by where the segment stands). `view` says which one a row is.
 */
export function greenhouseRows(row) {
  const piece = String(row?.piece || '');
  if (!isGreenhousePiece(piece) || row.view) return [row];
  const behind = (name, view) => ({ ...row, piece: name, view, frame: piece });
  if (piece.startsWith('greenhouse_end')) return [behind(piece.replace('_end', '_sky_end'), 'sky'), behind(piece.replace('_end', '_hills_end'), 'hills'), row];
  const turn = ((Math.round((Number(row.x) || 0) / 150) % 3) + 3) % 3;
  return [
    behind('greenhouse_sky', 'sky'),
    ...(turn < 2 ? [behind(`greenhouse_clouds_${turn + 1}`, 'clouds')] : []),
    behind(`greenhouse_hills_${turn + 1}`, 'hills'),
    row,
  ];
}

/** An end piece's wall on its 150 px stage (tools/greenhouse-wall/build.py END_AT, END_X; heights of its 458). */
const END = Object.freeze({ at: 17 / 150, wide: 133 / 150, topIn: 50 / 458, footIn: 108 / 458, way: 77 / 133 });

/**
 * Where a view's sky goes: patches of the frame's box, each its left and right edge ({ x0, x1 } and, of the wall's
 * own height, the tops and feet at both), 0..1 of the box as the art is drawn (mirror it for a FLIP). A back wall's
 * is one; an end wall's leans in perspective; the open side's stops over its doorway. `v1` how far down the wall it
 * need go: the hills cover the rest.
 */
export function greenhouseSkyPatches(frame) {
  const flat = [{ x0: 0, x1: 1, top0: 0, top1: 0, foot0: 1, foot1: 1, v1: 0.75 }];
  if (!String(frame || '').startsWith('greenhouse_end')) return flat;
  const k = frame === 'greenhouse_end_open' ? 458 / 393 : 1;
  const at = (u) => ({ x: END.at + END.wide * u, top: END.topIn * u * k, foot: (1 - END.footIn * u) * k });
  const patch = (u0, u1, v1) => {
    const a = at(u0);
    const b = at(u1);
    return { x0: a.x, x1: b.x, top0: a.top, top1: b.top, foot0: a.foot, foot1: b.foot, v1 };
  };
  if (frame === 'greenhouse_end_open') return [patch(0, END.way, 0.48), patch(END.way, 1, 0.75)];
  return [patch(0, 1, 0.75)];
}

const mix = (a, b, t) => {
  const c = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
};

/** The sky's colour at `t` (0 its top, 1 where the hills start) of a palette (homes-feature.js greenhouseSkyPalette). */
export function greenhouseSkyAt(pal, t) {
  return t < 0.5 ? mix(pal.top, pal.mid, t * 2) : mix(pal.mid, pal.bot, Math.min(1, t * 2 - 1));
}

/**
 * How the hills and clouds take a sky's light: a tint on the drawn green (white by day; a `wash` of the sky's own
 * over it in the Bog), and the clouds' colour and strength, none at night. PURE.
 */
export function greenhouseViewLight(pal, own = null) {
  const day = own ? mix(0xffffff, own.bottom, 0.45) : 0xffffff;
  const dark = Math.max(0, Math.min(1, ((Number(pal?.stars) || 0) - 0.28) / 0.5));
  const dusk = pal?.phase === 'day' ? day : mix(day, mix(pal.bot, 0xffffff, 0.25), 0.55);
  const night = mix(mix(pal?.bot ?? 0x2c4070, 0xffffff, 0.16), 0x5a78a8, own ? 0.1 : 0.35);
  return {
    hills: mix(dusk, night, dark),
    cloud: pal?.phase === 'day' ? (own ? mix(0xffffff, own.wash, 0.8) : 0xffffff) : mix(0xffffff, pal.bot, 0.45),
    cloudAlpha: Math.min(1, (Number(pal?.clouds) || 0) * 2) * (1 - dark),
  };
}

/** What a view shows, in one word: the same word, nothing to draw again. PURE. */
export function greenhouseViewKey(pal, own = null) {
  return [pal?.phase, pal?.top, pal?.mid, pal?.bot, Math.round((Number(pal?.stars) || 0) * 50), pal?.clouds, own ? 'own' : ''].join(':');
}
