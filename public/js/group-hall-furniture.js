/**
 * The Group Hall's own furniture (ours, inventions group-hall-interior-art): six pieces drawn for the
 * halls (Grok Bot's hall interior pack, 2026-12-07, CC0 1.0, made for Groddle; tools/hall-art/build.py
 * cuts them, tools/provenance/made-sprites.json says how they were made). Tiny Speck drew no hall
 * furniture.
 *
 * They are placed as house furniture (js/home-decor.js furnitureDef), in the hall's room only: a new
 * hall's room starts with one of each in its own storage (HALL_FURNITURE_KIT, as a house's starter
 * kit; the site's HallSocial::decorOf seeds the same), so they cost nothing. They are the hall's: a
 * piece picked up goes back to the hall's storage, and the item never trades, sells or leaves by mail.
 *
 * Sizes are 1x px of the art (the @3x file draws at that size). Each piece carries its measured
 * `foot` offset (negative px push the art's bottom below the plat line so rear legs and rounded
 * bases settle flush on the floor instead of hovering on the back wall, #1378 / #1387).
 */

const DIR = 'assets/sprites/made/group-hall';

const piece = (key, label, desc, w, h, { foot = 0, ...extra } = {}) => Object.freeze({
  classTsid: `hall_furniture_${key}`,
  label,
  desc,
  baseCost: 0,
  placementSet: Object.freeze(['bookshelf', 'chair', 'front']),
  slot: 'floor',
  tabletop: false,
  canFlip: true,
  art: Object.freeze({ path: `${DIR}/hall_furniture_${key}@3x.webp`, w, h, foot }),
  noTrade: true,
  hall: true,
  source: 'ours: Grok Bot, GPT Image 2.6 Sunburst via T3 Canvas, 2026-12-07, CC0 1.0 (tools/hall-art/build.py)',
  ...extra,
});

/** The six pieces, by class. */
export const HALL_FURNITURE_DECOR = Object.freeze(Object.fromEntries([
  // #1387: measured rear-leg / rim foot offsets from the @3x sprites so every piece settles flush on the floor.
  piece('table', 'Hall Table', 'A long plank table for the whole group to sit round.', 278, 90, { foot: -12, surface: 84 }),
  // Lane hallseats: its seat line (sit-lie.js; the made art has no source plats), the top board's middle, ends in from its edges.
  piece('bench', 'Hall Bench', 'A plain plank bench. Room for three, or two and a hat.', 260, 65, { foot: -10, surface: 56, seat: Object.freeze([Object.freeze([-124, -56, 124, -56, -1])]) }),
  piece('lectern', 'Hall Lectern', 'A lectern with its gavel, for meetings that need calling to order.', 80, 100, { foot: -7 }),
  piece('banner', 'Hall Banner', "A white banner on its stand. Once the group has a crest, it wears it.", 90, 191, { foot: -3 }),
  piece('plinth', 'Hall Plinth', 'A wooden plinth under a glass dome, with nothing in it yet.', 67, 150),
  piece('coat_stand', 'Hall Coat Stand', 'A coat stand by the door, for hats, coats and scarves.', 57, 170, { foot: -2 }),
].map((row) => [row.classTsid, row])));

/**
 * #1129: where the group's crest sits on the Hall Banner's cloth (features/hall-extras-feature.js
 * bannerCrests), in the piece's 1x px: its middle `cx` right of the pole and `cy` above the foot, `h`
 * tall (the crest is 100:120). Measured from the art: the flat cloth spans x 13-76 and y 28-120 of 90 x 191.
 */
export const BANNER_CREST = Object.freeze({ classTsid: 'hall_furniture_banner', cx: 0, cy: 121, h: 60 });

/** The hall's furniture classes, in the order they are listed. */
export const HALL_FURNITURE_CLASSES = Object.freeze(Object.keys(HALL_FURNITURE_DECOR));

/** Whether `classTsid` is one of the hall's own pieces. PURE. */
export function isHallFurniture(classTsid) {
  return Object.prototype.hasOwnProperty.call(HALL_FURNITURE_DECOR, classTsid);
}

/** What a new hall's room keeps in its storage: one of each (the site's HallSocial::HALL_KIT). */
export const HALL_FURNITURE_KIT = Object.freeze(Object.fromEntries(HALL_FURNITURE_CLASSES.map((c) => [c, 1])));

/**
 * I703 (ours; a new Glitch house came with one, players/inc_furniture.js 73-86): the plain Ceiling Lamp every
 * hall is given once, put away in the Hall Room's storage (the site's HallSocial::HALL_LAMP). It stays the hall's.
 */
export const HALL_LAMP = 'furniture_ceilinglamp';

/**
 * The Library's own furniture (lane library408, idea I408; ours, inventions hall-library-art: Grok Bot's job
 * 27 interior pack B1-B5, CC0 1.0, and job 28's globe in place of B6; tools/hall-library-art/build.py cuts
 * them). Placed as the hall's are, in the Library's reading room: a new Library starts with one of each in
 * its own storage (LIBRARY_KIT; the site's HallSocial::LIBRARY_KIT seeds the same), set out on the floor
 * (js/group-hall-library.js libraryRoomStarter). They are the Library's: never traded, sold or mailed.
 */
const libPiece = (key, label, desc, w, h, { foot = 0, ...extra } = {}) => piece(key, label, desc, w, h, {
  classTsid: `library_furniture_${key}`,
  art: Object.freeze({ path: `${DIR}/library_furniture_${key}@3x.webp`, w, h, foot }),
  library: true,
  source: 'ours: Grok Bot, job 27 (B1-B5) and job 28 (the globe), 2026-12-10/11, CC0 1.0 (tools/hall-library-art/build.py)',
  ...extra,
});

export const LIBRARY_FURNITURE_DECOR = Object.freeze(Object.fromEntries([
  // #1387: rear legs appear 15 px above art bottom (table), 6 px (armchair), 9 px (card catalog), 7 px (globe).
  libPiece('table', 'Reading Table', 'A long reading table with room for open books and elbows.', 260, 95, { foot: -15, surface: 83 }),
  libPiece('armchair', 'Reading Armchair', 'A deep armchair for one more chapter.', 108, 115, { foot: -6, seat: Object.freeze([Object.freeze([-3, -46, 40, -46, -1])]) }),
  // #1386: Reading Lamp is a tabletop piece (like furniture_tablelamp) so it sits cleanly on Reading Tables, Hall Tables, and shelves.
  libPiece('lamp', 'Reading Lamp', 'A brass lamp with a green glass shade.', 75, 99, { tabletop: true }),
  libPiece('ladder', 'Library Ladder', 'A ladder for the top shelves. Mind the third rung.', 70, 159),
  libPiece('card_catalog', 'Card Catalog', 'Little drawers of little cards, one for every book, more or less.', 120, 126, { foot: -9 }),
  // #1378 (R12): tripod front leg touches art bottom while rear left/right legs end 6.3 px above it; foot -7 lands the rear legs on the floor instead of hovering on the back wall.
  libPiece('globe', 'Library Globe', 'A globe of a world nobody has quite finished mapping.', 66, 135, { foot: -7 }),
].map((row) => [row.classTsid, row])));

export const LIBRARY_FURNITURE_CLASSES = Object.freeze(Object.keys(LIBRARY_FURNITURE_DECOR));

/** What a new Library's room keeps in its storage: one of each (the site's HallSocial::LIBRARY_KIT). */
export const LIBRARY_KIT = Object.freeze(Object.fromEntries(LIBRARY_FURNITURE_CLASSES.map((c) => [c, 1])));

/** A piece's pack item (inventory ensureItem): the hall's, never sold, traded, auctioned, mailed or dropped. */
export function hallFurnitureItem(classTsid) {
  const def = HALL_FURNITURE_DECOR[classTsid] || LIBRARY_FURNITURE_DECOR[classTsid];
  if (!def) return null;
  return {
    label: def.label,
    namePlural: `${def.label}s`,
    desc: def.desc,
    icon: def.art.path,
    baseCost: 0,
    stackMax: 1,
    sellable: false,
    donatable: false,
    tags: ['no_trade', 'no_auction', 'no_rube', 'no_vendor', 'no_mail', 'no_drop'],
  };
}

/**
 * I1286 (Austin 2026-12-31): the top of the hall's long table, the Library's reading table and the hall
 * bench hold you up, as a house table's does (js/furniture-plats-data.js's rows: [x1, y1, x2, y2, item] in px
 * from the art's bottom middle, facing right). You get up with a jump and walk off the end. A table's line is
 * the middle of its top board, the bench's its seat line; the ends keep in from the board's.
 */
export const HALL_FURNITURE_PLATS = Object.freeze({
  hall_furniture_table: Object.freeze([Object.freeze([-128, -78, 128, -78, -1])]),
  library_furniture_table: Object.freeze([Object.freeze([-118, -84, 118, -84, -1])]),
  hall_furniture_bench: HALL_FURNITURE_DECOR.hall_furniture_bench.seat,
});
