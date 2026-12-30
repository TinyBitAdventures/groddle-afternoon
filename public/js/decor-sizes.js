/**
 * Decor sizes (reports #2082 and #2086; ours, inventions decor-sizes): two more sizes of pieces Glitch drew in one
 * size only, made from Tiny Speck's own art the way Glitch made its own pairs (tools/decor-sizes/build.py).
 * Rules only: no Pixi, no DOM.
 *
 * - Small Powder Blue Shelf (furniture_shelf 9701): Glitch had a Small of five of its plain shelves (Small Basic
 *   Black, Basic Wooden, Glass, Vintage Black and Wooden Shelf, items/catalog_furniture.js 98-102, each 151 px
 *   against its shelf's 225) and never one of the Powder Blue Shelf (489). This is that shelf two thirds as long:
 *   same ends, depth and plat. Free, as the Powder Blue Shelf is (a Small asks what its shelf asks, or less: Small
 *   Basic Wooden 0, Small Wooden 10 against 15).
 * - Potpourri Pillar (Back) (furniture_roomdeco 9702): Glitch sold the Majestic Pillar as a Front (311, 460 px) and a
 *   Back (619, 367 px), the same pillar drawn further away, so a pair reads as depth with one before the walk line
 *   and one behind it. The Potpourri Pillar (435) had one size; this is it at the Back's 0.8. Free, as the Potpourri
 *   Pillar is.
 *
 * Each is a style of its piece, chosen through Change style beside the piece's Glitch styles
 * (js/furniture-upgrades.js). Upgrade ids 9701-9702 are past the catalog's (1-721) and our other styles (9001-9602).
 */

/** Each size: the class it styles, its saved id, the Glitch style it is made from, and its row. */
export const DECOR_SIZES = Object.freeze([
  Object.freeze({
    cls: 'furniture_shelf',
    id: '9701',
    from: '489',
    row: Object.freeze({
      name: 'Small Powder Blue Shelf',
      credits: 0,
      visible: true,
      // The Powder Blue Shelf's plat and foot: only the plank's length changed.
      platY: 53,
      art: Object.freeze({ path: 'assets/sprites/furniture/upgrades/furniture_shelf/9701@3x.webp', w: 151, h: 41, foot: 26, top: 0 }),
    }),
  }),
  Object.freeze({
    cls: 'furniture_roomdeco',
    id: '9702',
    from: '435',
    row: Object.freeze({
      name: 'Potpourri Pillar (Back)',
      credits: 0,
      visible: true,
      // The Potpourri Pillar's 142 x 311 (foot -15) at 0.8.
      art: Object.freeze({ path: 'assets/sprites/furniture/upgrades/furniture_roomdeco/9702@3x.webp', w: 114, h: 249, foot: -12 }),
    }),
  }),
]);

/** The rows by class, in js/furniture-upgrades-data.js's shape, to go in with each class's own. */
export const DECOR_SIZE_UPGRADES = Object.freeze(DECOR_SIZES.reduce((out, { cls, id, row }) => {
  out[cls] = Object.freeze({ ...(out[cls] || {}), [id]: row });
  return out;
}, {}));
