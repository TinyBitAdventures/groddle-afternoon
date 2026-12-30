/**
 * I825 (ours, inventions gallery-furniture): eight pieces of furniture cut from Tiny Speck's old Large 4 house, an
 * art gallery and a studio drawn as one picture with its furniture in it (glitch-locations
 * source/corey_misc/house_large_04.swf, CC0). None was ever an item. The art is the house's own with the rest of the
 * house left out, soft shadows and lamp glow and all (tools/gallery-furniture/build.py).
 *
 * Each is a style of the furniture it belongs with, chosen through Change style and paid for as every paid style is,
 * at what that furniture's other styles ask (items/catalog_furniture.js: floor lamps and benches mostly 25 credits,
 * the rest mostly 15). Upgrade ids 9801-9808 are past the catalog's (1-721) and our other styles (9001-9702).
 * Rules only: no Pixi, no DOM.
 */

const art = (key, w, h, foot, lit = null) => Object.freeze({
  path: `assets/sprites/furniture/upgrades/${key}@3x.webp`,
  w,
  h,
  foot,
  ...(lit ? { lit: Object.freeze({ path: `assets/sprites/furniture/upgrades/${key}-lit@3x.webp`, ...lit }) } : {}),
});

/**
 * Each piece: the class it styles, its saved id and its row (js/furniture-upgrades-data.js's shape). `foot` stands it
 * as deep on the floor as that furniture's Glitch styles stand; `platY` is its top over that point. `span` (ours): the
 * ends of a top narrower than its picture, from the picture's middle. `plats`: the lines players sit and stand on
 * (js/furniture-plats-data.js's rows), from the picture's bottom middle.
 */
export const GALLERY_FURNITURE = Object.freeze([
  { cls: 'furniture_floorlamp', id: '9801', name: 'Three-Shade Floor Lamp', credits: 25, art: art('furniture_floorlamp/9801', 90, 283, -19, { w: 93, h: 301, x: -3, y: -18 }) },
  { cls: 'furniture_ceilinglamp', id: '9802', name: 'Dome Ceiling Light', credits: 15, art: art('furniture_ceilinglamp/9802', 160, 39, 0, { w: 160, h: 67, x: 0, y: -11 }) },
  { cls: 'furniture_walldeco', id: '9803', name: 'Framed Comic Print', credits: 15, art: art('furniture_walldeco/9803', 111, 164, 13) },
  { cls: 'furniture_bench', id: '9804', name: 'Marble Bench', credits: 25, platY: 26, art: art('furniture_bench/9804', 271, 59, -22), plats: [[-114, -48, 114, -48, -1]] },
  { cls: 'furniture_roomdeco', id: '9805', name: 'Standing Globe', credits: 15, art: art('furniture_roomdeco/9805', 52, 98, -16) },
  { cls: 'furniture_roomdeco', id: '9806', name: 'Portrait on an Easel', credits: 15, art: art('furniture_roomdeco/9806', 94, 185, -16) },
  { cls: 'furniture_sidetable', id: '9807', name: 'Orchid Side Table', credits: 15, platY: 51, span: Object.freeze([-9, 51]), art: art('furniture_sidetable/9807', 112, 175, -22), plats: [[-7, -73, 49, -73, -1]] },
  { cls: 'furniture_stool', id: '9808', name: 'White Footstool', credits: 15, platY: 30, art: art('furniture_stool/9808', 107, 63, -20), plats: [[-38, -50, 38, -50, -1]] },
].map(({ cls, id, plats = null, ...row }) => Object.freeze({
  cls,
  id,
  plats: plats && Object.freeze(plats.map((l) => Object.freeze(l))),
  row: Object.freeze({ ...row, visible: true }),
})));

/** The rows by class, to go in with each class's own. */
export const GALLERY_FURNITURE_UPGRADES = Object.freeze(GALLERY_FURNITURE.reduce((out, { cls, id, row }) => {
  out[cls] = Object.freeze({ ...(out[cls] || {}), [id]: row });
  return out;
}, {}));

/** The standing and sitting lines, keyed as js/home-decor.js FURNITURE_PLAT_OVERRIDES is. */
export const GALLERY_FURNITURE_PLATS = Object.freeze(Object.fromEntries(GALLERY_FURNITURE.filter((p) => p.plats).map((p) => [`${p.cls}:${p.id}`, p.plats])));
