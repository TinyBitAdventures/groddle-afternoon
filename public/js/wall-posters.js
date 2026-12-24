/**
 * I536 (ours): two framed posters for the Wall Decoration, HOE and Sloth Knockers. Glitch had them only as torn
 * posters on the ruined apartment tower (glitch-locations apartment_exterior, CC0). They are bought through Change
 * Style as every paid style is, at 15 credits (15,000 currants), what the game's small framed pictures cost (Egg
 * Tree Painting, 210).
 * Rules only: no Pixi, no DOM. Upgrade ids 9601 and 9602 are past the catalog's (1-721) and our other styles
 * (9001-9514). The pictures: tools/wall-posters/build.mjs.
 */

/** Each framed poster, game px: `h` with the soft `shadow` under the frame. */
export const WALL_POSTER_SIZE = Object.freeze({ w: 94, h: 127, shadow: 5 });

export const WALL_POSTERS = Object.freeze([
  Object.freeze({ id: '9601', key: 'hoe', name: 'Framed HOE Poster', credits: 15 }),
  Object.freeze({ id: '9602', key: 'sloth', name: 'Framed Sloth Knockers Poster', credits: 15 }),
]);

/** Rows in js/furniture-upgrades-data.js's shape, to go in with the Wall Decoration's own. */
export const WALL_POSTER_UPGRADES = Object.freeze(Object.fromEntries(WALL_POSTERS.map(({ id, name, credits }) => [id, Object.freeze({
  name,
  credits,
  visible: true,
  art: Object.freeze({ path: `assets/sprites/furniture/upgrades/furniture_walldeco/${id}@3x.webp`, w: WALL_POSTER_SIZE.w, h: WALL_POSTER_SIZE.h, foot: 2 }),
})])));
