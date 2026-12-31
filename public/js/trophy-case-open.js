/**
 * I1134: a trophy case with its doors open, as the window that arranges it shows it (glitch-client
 * TrophyCaseDialog.as onFreshMCReady 216-255): the trophies on show stand on its top and the private ones on the
 * shelves inside. Every number is Tiny Speck's own, read from the eight bag_trophycase_<look>.swf (CC0 glitch-items):
 * the 'open' scene, its interior_point and its <class>_shelf, each baked at three times its size into
 * assets/ui/trophy-case.
 *   w, h: the open case.   in: { x, y, w, h } the inside that scrolls (interior_point; 407 x 167, line 200).
 *   stand: how far under the case's top edge the trophies on it stand (INTERIOR_PADDING 8).
 *   shelfH: the shelf's height.   ink: 'light' or 'dark', the words that read well on the inside.
 */
const ART = 'assets/ui/trophy-case/';
const look = (name, w, h, x, y, stand, shelfH, ink = 'light') => Object.freeze({
  art: `${ART}${name}.webp`, shelf: `${ART}${name}-shelf.webp`, w, h, in: Object.freeze({ x, y, w: 407, h: 167 }), stand, shelfH, ink,
});

export const TROPHY_CASE_OPEN = Object.freeze({
  bag_trophycase_alakol: look('alakol', 434, 235, 15, 25, 6, 23),
  bag_trophycase_bottletree: look('bottletree', 427, 240, 9, 28, 8, 28),
  bag_trophycase_crap: look('crap', 426, 269, 10, 28, 8, 29),
  bag_trophycase_fancy: look('fancy', 438, 243, 17, 27, 8, 37),
  bag_trophycase_heights: look('heights', 503, 222, 49, 41, 8, 28),
  bag_trophycase_nice: look('nice', 432, 243, 13, 28, 8, 29),
  bag_trophycase_ok: look('ok', 426, 246, 10, 28, 8, 20, 'dark'),
  bag_trophycase_treehouse: look('treehouse', 443, 212, 14, 31, 8, 27),
});

/** Rows of places the inside always shows, filled or dashed. */
export const OPEN_CASE_ROWS = 2;

/** How many dashed places follow `count` private trophies, `cols` to a row: whole rows, never under OPEN_CASE_ROWS. */
export function openCaseSpare(count, cols) {
  const c = Math.max(1, Math.floor(cols) || 1);
  return Math.max(OPEN_CASE_ROWS, Math.ceil(count / c)) * c - count;
}
