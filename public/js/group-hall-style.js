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

/**
 * The Library's reading room's own look (lane library408, idea I408; ours, inventions hall-library-art: Grok
 * Bot's job 27 room band, CC0 1.0, tools/hall-library-art/build.py cuts it into assets/homes/library/ as the
 * hall's is cut): its three arched bookcase alcoves and two windows are its back wall, so the wall and the
 * ceiling stay the Library's (its swatch bag offers no other); only the floor takes the homes' swatches
 * ("The floor can be decorated like the hall's", Austin 2026-12-10).
 */
export const LIBRARY_STYLE = Object.freeze({ wall: 'library_room', floor: 'library_room_floor', ceiling: 'library_room_ceiling' });
export const LIBRARY_TEXTURES = Object.freeze({
  walls: Object.freeze({ library_room: Object.freeze({ key: 'library_room', name: 'Library Shelves', category: 'Group Hall', isDefault: true }) }),
  floors: Object.freeze({ library_room_floor: Object.freeze({ key: 'library_room_floor', name: 'Library Planks', category: 'Group Hall', isDefault: true }) }),
  ceilings: Object.freeze({ library_room_ceiling: Object.freeze({ key: 'library_room_ceiling', name: 'Library Beams', category: 'Group Hall', isDefault: true }) }),
});
export const LIBRARY_PIECE_DIR = 'assets/homes/library/';

/** Whether `key` is one of the Library's own swatches of `kind`. */
export function isLibraryTexture(kind, key) {
  return Boolean(LIBRARY_TEXTURES[KIND_KEY[kind]]?.[key]);
}

/** PURE: the cut pieces' name start for swatch `key` of `kind`: 'hall_room', 'library_room', or '' (a homes' swatch). */
export function lookPiecePrefix(kind, key) {
  if (isHallTexture(kind, key)) return 'hall_room';
  if (isLibraryTexture(kind, key)) return 'library_room';
  return '';
}

/** Is `piece` one of the hall's or the Library's cut pieces? */
export const isHallPiece = (piece) => /^(hall|library)_room_(wall|floor|ceiling)_(\d+|swatch)$/.test(String(piece || ''));

/** A hall or Library piece's file. */
export const hallPieceUrl = (piece) => `${String(piece || '').startsWith('library_') ? LIBRARY_PIECE_DIR : HALL_PIECE_DIR}${piece}@2x.webp`;

/** The swatch tile of one of the hall's (or the Library's) own swatches, else ''. */
export function hallSwatchUrl(kind, key) {
  const prefix = lookPiecePrefix(kind, key);
  return prefix ? hallPieceUrl(`${prefix}_${kind}_swatch`) : '';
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

/**
 * Lane hallenddoors (Austin 2026-12-11: "The door exiting the hall needs set back on the wall."): the hall
 * look's side walls, as its end pieces draw them (hall_room_wall_0 and _9, the backdrop's own side walls;
 * measured on their @2x art, each end the mirror of the other). They are much narrower than a house's: a
 * house's end piece (home_groddle.swf, inc_homes.js) turns its side wall in over 133 of its 150 px, so its
 * own door (door_asset_entry_basic, 84 px in, foot 18 px under the walk line) stands on that wall's floor
 * line; the backdrop's side wall turns in over 83 px, steeper, so the house's spot put the door out on the
 * floor, its foot far under the side wall's. All in room px from the room's end (`d`) and from the walk
 * line (GROUND_Y):
 * - frame: the end frame (crosssection_endwall_groddle1, 17 px) covers the wall's first px;
 * - corner: where the side wall meets the corner post (the back wall starts behind the post, d 105);
 * - floor: the side wall's foot (the dark seam under its wainscot) runs from 32 px under the walk line at
 *   the end (d 0) up `slope` px for each px in, to 57 px over it at the corner (d 86).
 */
export const HALL_SIDE_WALL = Object.freeze({ frame: 17, corner: 83, floorAtEnd: 32, slope: 1.03 });

/** PURE: the hall look's side wall's foot, `d` px in from the room's end, in px under the walk line (negative: over it). */
export const hallSideWallFloorDy = (d) => HALL_SIDE_WALL.floorAtEnd - HALL_SIDE_WALL.slope * Number(d);

/**
 * The house's own door art (door_asset_entry_basic, 75 x 236 at 1x, drawn bottom-centre): already a door
 * in a side wall, in the house's perspective. Its foot runs from its outer edge (the room's end side, the
 * art's right edge on the right wall, at its bottom) in to its inner edge (the hinge jamb, `inner` px in
 * from the art's left edge), `rise` px higher (alpha scans of its @2x file).
 */
export const HOUSE_END_DOOR_ART = Object.freeze({ w: 75, h: 236, inner: 5, rise: 55 });

/**
 * The hall look's end door: the house's door, narrowed so its foot runs at the hall's side wall's slope
 * (the art's own foot rise over its width is the house wall's; narrowing it by k = rise / (run * slope)
 * turns it into the steeper wall, its height kept, the way a wall turned further in looks), stood with
 * its outer edge `outer` px in from the room's end (8 px clear of the end frame, inside the side wall
 * up to the corner) and its foot on the side wall's floor line. `fromEnd`: its centre's px from the
 * room's end; `footDy`: its foot (the art's bottom) under the walk line.
 */
export const HALL_END_DOOR_SPEC = (() => {
  const A = HOUSE_END_DOOR_ART;
  const k = A.rise / ((A.w - A.inner) * HALL_SIDE_WALL.slope);
  const w = Math.round(A.w * k);
  const outer = 25.5;
  const fromEnd = outer + w / 2;
  return Object.freeze({ w, h: A.h, fromEnd, footDy: Math.round(hallSideWallFloorDy(outer)), outer, inner: outer + w - A.inner * (w / A.w) });
})();

/** PURE: the hall's room decor's two end walls' swatch keys ({ left, right }), as housePieces lays them. */
export function hallEndWalls(decor) {
  const walls = Array.isArray(decor?.walls) && decor.walls.length ? decor.walls : [decor?.wall ?? HALL_STYLE.wall];
  return { left: walls[0] ?? HALL_STYLE.wall, right: walls[walls.length - 1] ?? HALL_STYLE.wall };
}

/**
 * PURE: the Hall Room's door on its `side` ('left' or 'right') end wall, in a room `width` px wide whose
 * end segment there is papered with `wall` (a swatch key): { x, dy, w, h } in room px, `dy` the foot
 * (bottom-centre) under the walk line. On the hall's own side wall (HALL_END_DOOR_SPEC); on a house
 * wallpaper's end piece, the house's own door (door_pos, inc_homes.js: 84 px in, 75 x 236, foot 18 px
 * under the walk line), as a house room draws it. The left door is the right one mirrored.
 */
export function hallEndDoorAt(side, width, wall = HALL_STYLE.wall) {
  const w = Number(width) || 1500;
  const hall = isHallTexture('wall', wall);
  const spec = hall
    ? { fromEnd: HALL_END_DOOR_SPEC.fromEnd, dy: HALL_END_DOOR_SPEC.footDy, w: HALL_END_DOOR_SPEC.w, h: HALL_END_DOOR_SPEC.h }
    : { fromEnd: 84, dy: 18, w: HOUSE_END_DOOR_ART.w, h: HOUSE_END_DOOR_ART.h };
  return { x: side === 'left' ? spec.fromEnd : w - spec.fromEnd, dy: spec.dy, w: spec.w, h: spec.h, hall };
}
