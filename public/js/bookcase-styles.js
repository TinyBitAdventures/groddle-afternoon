/**
 * The Bookcase's made styles (idea I410, report #1155; Austin 2026-12-10: "create an artpack of new
 * upgraded Bookcase styles", the five pictures accepted 2026-12-11). Rules only: no Pixi, no DOM.
 *
 * What Glitch had (tinyspeck/glitch-GameServerJS, CC0): the plain Bookcase (items/furniture_bookcase.js)
 * and one upgrade, 32 Warped Wooden Bookcase at 25 credits (items/catalog_furniture.js add_furniture_32),
 * where every other upgradeable piece had 8 to 30 or more.
 *
 * Ours (inventions bookcase-styles; the art in made-sprites): five more styles for furniture_bookcase,
 * drawn by Grok Bot for art job 26 and cut by tools/bookcase-styles/build.py. They go through the same
 * picker, prices and history as every furniture style (js/furniture-upgrades.js): a style bought once
 * is the piece's for good, and Bonus Furniture Upgrade can hand out one of 25 credits or less.
 * - Ids past the catalog's (its highest is 721; js/furniture-upgrades.js cleans ids to digits), after
 *   the trophy cases' 9001-9008 (js/trophy-case-styles.js).
 * - Prices in the catalog's credits, at CURRANTS_PER_CREDIT like every style: the plainest (Oak
 *   Library) free, as nearly every class has a free style and the Bookcase had none; Painted Cottage
 *   and Groddle Branch 15, the price most styles of the other floor pieces ask (furniture_shelf,
 *   _chair, _rug, _counter); Mahogany Parlor 25, the Warped Wooden Bookcase's own price; Brass & Pipe
 *   Workshop 40, the price of the metal-trimmed cabinets, beds and doors.
 * - Each stands where the plain Bookcase stands and holds things the way it does: on its top
 *   (js/home-decor.js surfaceHeight rests things REST_INSET into each style's visible top, `top`) and,
 *   since #1185, on its three drawn shelves (Glitch gave the Bookcase no plats; ours, measured on each
 *   picture by tools/shelf-lines/build.mjs, js/home-decor.js shelfLines). Every style is drawn 157 px tall at 1x,
 *   the plain Bookcase's visible height (rows 1 to 157 of its 159), with its feet on the plain one's
 *   (its foot -20 is its art's bottom, a faint shadow 2 px under the feet; these have no shadow: -18).
 */

import { FURNITURE_UPGRADES as CATALOG_UPGRADES } from './furniture-upgrades-data.js?v=2441a970';

export const BOOKCASE_CLASS = 'furniture_bookcase';

/** Where the art is: <id>.webp at 1x and <id>@3x.webp beside it (tools/bookcase-styles/build.py). */
export const BOOKCASE_STYLE_DIR = 'assets/sprites/furniture/upgrades/furniture_bookcase';

/** The plain Bookcase's feet: its foot (-20) less the 2 px of shadow under them (see above). */
export const BOOKCASE_STYLE_FOOT = -18;

/**
 * The styles in the brief's order (A to E). `w` and `top` are each picture's 1x width and visible
 * top, from tools/bookcase-styles/built.json (its --check and tests/bookcase-styles-i410.test.js
 * keep them in step); every one is 157 tall.
 */
export const BOOKCASE_STYLES = Object.freeze([
  Object.freeze({ id: '9101', name: 'Oak Library Bookcase', credits: 0, w: 127, top: 0 }),
  Object.freeze({ id: '9102', name: 'Painted Cottage Bookcase', credits: 15, w: 122, top: 0 }),
  Object.freeze({ id: '9103', name: 'Mahogany Parlor Bookcase', credits: 25, w: 115, top: 0 }),
  Object.freeze({ id: '9104', name: 'Brass & Pipe Workshop Bookcase', credits: 40, w: 117, top: 8 }),
  Object.freeze({ id: '9105', name: 'Groddle Branch Bookcase', credits: 15, w: 130, top: 0 }),
]);

/** Each style's height at 1x. */
export const BOOKCASE_STYLE_H = 157;

/** One style as a js/furniture-upgrades-data.js row. */
function styleRow(s) {
  return Object.freeze({
    name: s.name,
    credits: s.credits,
    visible: true,
    art: Object.freeze({ path: `${BOOKCASE_STYLE_DIR}/${s.id}@3x.webp`, w: s.w, h: BOOKCASE_STYLE_H, foot: BOOKCASE_STYLE_FOOT, top: s.top }),
  });
}

/**
 * The Bookcase's upgrades in js/furniture-upgrades-data.js's shape: the catalog's (Warped Wooden
 * Bookcase) and ours after them.
 */
export const BOOKCASE_UPGRADES = Object.freeze({
  [BOOKCASE_CLASS]: Object.freeze({
    ...CATALOG_UPGRADES[BOOKCASE_CLASS],
    upgrades: Object.freeze({
      ...CATALOG_UPGRADES[BOOKCASE_CLASS].upgrades,
      ...Object.fromEntries(BOOKCASE_STYLES.map((s) => [s.id, styleRow(s)])),
    }),
  }),
});

