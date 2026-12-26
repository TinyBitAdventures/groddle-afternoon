/**
 * The Testers' Lab's lab coats (Austin 2026-12-26: "add a hanging lab coats visually to the testers lab, which simply
 * opens up the made for you section with these lab coats as options for testers"; ours). Four outfits that hang by the
 * Lab's door. Any tester may put one on: they are drawn like a piece made for a player (js/made-for-you.js), but they
 * ship with the game and belong to nobody, so their numbers start far above the site's own pieces.
 *
 * The same numbers: groddle-afternoon-site src/MadeForYou.php (LAB_COATS_FROM, LAB_COATS) and the realtime server's
 * lab_coats.go, which takes one off the look of anybody who is no tester. The drawings: tools/lab-coats/build.mjs.
 * Pure: no DOM, no Pixi.
 */
export const LAB_COATS_FROM = 1_000_000_000_000;

const coat = (n, key, name, x) => Object.freeze({ id: LAB_COATS_FROM + n, key, name, x, file: `assets/lab-coats/${key}.svg`, hung: `assets/sprites/made/lab-coats/${key}@3x.webp` });
/** `x`: its peg, from the left end of the rail. */
export const LAB_COATS = Object.freeze([
  coat(1, 'do-not-press', 'Do Not Press', 27),
  coat(2, 'blueprint', 'Blueprint', 74),
  coat(3, 'small-mishap', 'Small Mishap', 121),
  coat(4, 'night-shift', 'Night Shift', 168),
]);
export const LAB_COAT_RAIL = Object.freeze({ art: 'assets/sprites/made/lab-coats/rail@3x.webp', w: 196, h: 18, coatW: 46, coatH: 76 });

/** The coat with this number, or null. */
export const labCoat = (id) => LAB_COATS.find((c) => c.id === id) || null;
