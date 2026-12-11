/**
 * The files tools/house-flames/build.mjs writes beside the house art in
 * public/assets/sprites/home-house/ (tools/house-art/build.mjs leaves these alone):
 *   firebog_branches_<n>_cut.webp (+ @3x)   a branches choice with its flames taken out
 *   firebog_flame_<n>_<k>.webp (+ @3x)      flame k of that choice
 */
export const HOUSE_FLAMES_FILE = /^firebog_(?:branches_\d+_cut|flame_\d+_\d+)(?:@3x)?\.webp$/;
