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
 * Sizes are 1x px of the art (the @3x file draws at that size). Every piece stands on the floor, its
 * art's bottom on its plat (foot 0: drawn straight on, nothing reaches below the line it stands on).
 */

const DIR = 'assets/sprites/made/group-hall';

const piece = (key, label, desc, w, h, extra = {}) => Object.freeze({
  classTsid: `hall_furniture_${key}`,
  label,
  desc,
  baseCost: 0,
  placementSet: Object.freeze(['bookshelf', 'chair', 'front']),
  slot: 'floor',
  tabletop: false,
  canFlip: true,
  art: Object.freeze({ path: `${DIR}/hall_furniture_${key}@3x.webp`, w, h, foot: 0 }),
  noTrade: true,
  hall: true,
  source: 'ours: Grok Bot, GPT Image 2.6 Sunburst via T3 Canvas, 2026-12-07, CC0 1.0 (tools/hall-art/build.py)',
  ...extra,
});

/** The six pieces, by class. */
export const HALL_FURNITURE_DECOR = Object.freeze(Object.fromEntries([
  piece('table', 'Hall Table', 'A long plank table for the whole group to sit round.', 278, 90, { surface: 84 }),
  // Lane hallseats: its seat line (sit-lie.js; the made art has no source plats), the top board's middle, ends in from its edges.
  piece('bench', 'Hall Bench', 'A plain plank bench. Room for three, or two and a hat.', 260, 65, { surface: 56, seat: Object.freeze([Object.freeze([-124, -56, 124, -56, -1])]) }),
  piece('lectern', 'Hall Lectern', 'A lectern with its gavel, for meetings that need calling to order.', 80, 100),
  piece('banner', 'Hall Banner', "A white banner on its stand. Once the group has a crest, it wears it.", 90, 191),
  piece('plinth', 'Hall Plinth', 'A wooden plinth under a glass dome, with nothing in it yet.', 67, 150),
  piece('coat_stand', 'Hall Coat Stand', 'A coat stand by the door, for hats, coats and scarves.', 57, 170),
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

/** A piece's pack item (inventory ensureItem): the hall's, never sold, traded, auctioned, mailed or dropped. */
export function hallFurnitureItem(classTsid) {
  const def = HALL_FURNITURE_DECOR[classTsid];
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
