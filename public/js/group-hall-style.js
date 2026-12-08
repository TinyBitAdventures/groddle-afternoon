/**
 * The Group Hall room's own look (ours, inventions group-hall-interior-art): a plaster wall over
 * wainscot between timber posts, a beamed ceiling and a plank floor, from Grok Bot's hall room
 * backdrop (2026-12-07, CC0 1.0, made for Groddle; tools/hall-art/build.py cuts it into the house
 * room's own pieces in assets/homes/hall/). Tiny Speck drew no hall interior beyond one bare test room.
 *
 * It is the hall room's starting wall, floor and ceiling, three swatches among the homes' own in the
 * hall room's swatch bag (as the apartment's Apt Suite is in an apartment, js/apartment-style.js), so
 * members decorating can paper a wall or lay a floor over it, or put it back. In a room of ten
 * segments (the hall room's size, js/group-hall-social.js HALL_ROOM_SEED) each segment shows its own
 * cut of the backdrop, so the whole room is the picture; a widened room repeats the middle cuts.
 * PURE: no Pixi, no DOM.
 */

/** The hall look's swatch keys. */
export const HALL_STYLE = Object.freeze({ wall: 'hall_room', floor: 'hall_room_floor', ceiling: 'hall_room_ceiling' });

/** The swatch rows (as home-decor.js lists the homes'). */
export const HALL_TEXTURES = Object.freeze({
  walls: Object.freeze({ hall_room: Object.freeze({ key: 'hall_room', name: 'Hall Plaster', category: 'Group Hall', isDefault: true }) }),
  floors: Object.freeze({ hall_room_floor: Object.freeze({ key: 'hall_room_floor', name: 'Hall Planks', category: 'Group Hall', isDefault: true }) }),
  ceilings: Object.freeze({ hall_room_ceiling: Object.freeze({ key: 'hall_room_ceiling', name: 'Hall Beams', category: 'Group Hall', isDefault: true }) }),
});

const KIND_KEY = { wall: 'walls', floor: 'floors', ceiling: 'ceilings' };

/** Whether `key` is one of the hall's own swatches of `kind`. */
export function isHallTexture(kind, key) {
  return Boolean(HALL_TEXTURES[KIND_KEY[kind]]?.[key]);
}

/** How many segments the backdrop is cut into (tools/hall-art/build.py ROOM_SEGMENTS). */
export const HALL_PIECE_SEGMENTS = 10;

/** Where the cut pieces live (2x only). */
export const HALL_PIECE_DIR = 'assets/homes/hall/';

/** Is `piece` one of the hall look's cut pieces? */
export const isHallPiece = (piece) => /^hall_room_(wall|floor|ceiling)_\d+$|^hall_room_(wall|floor|ceiling)_swatch$/.test(String(piece || ''));

/** A hall piece's file. */
export const hallPieceUrl = (piece) => `${HALL_PIECE_DIR}${piece}@2x.webp`;

/** The swatch tile of one of the hall's own swatches, else ''. */
export function hallSwatchUrl(kind, key) {
  return isHallTexture(kind, key) ? hallPieceUrl(`hall_room_${kind}_swatch`) : '';
}

/**
 * Which cut of the backdrop segment `i` of `n` shows: the ends their own (the side walls), the middle
 * ones in turn (a ten-segment room is the picture exactly; a wider one repeats the middle eight).
 */
export function hallPieceIndex(i, n) {
  const last = HALL_PIECE_SEGMENTS - 1;
  if (i <= 0) return 0;
  if (i >= n - 1) return last;
  return 1 + ((i - 1) % (last - 1));
}
