/**
 * G663 LITE MODE (#767, an iPhone killed leaving Eastern Approach Subway Station): iOS kills a
 * Safari tab near 1.5 to 2 GB, and a phone tab carried everything a computer keeps for speed: every
 * sheet the game might draw, decoded at boot, and the street it left behind for 30 s after a trip.
 * In lite mode (phones; game.js LITE_MEMORY) a phone keeps only what the street in front of it
 * draws:
 * - sheets few streets draw (a quest's cast, the Spinning Wheel) load on their first draw
 *   (lazySheet; js/textures.js lazy sources, installLazyWake); the features' sheet loaders do the
 *   same for theirs (js/sprite-sheets.js setLazySheets);
 * - a street trip lets go of the street left behind before the next one loads: its art leaves the
 *   GPU and the decoded images go with it (game.js freeLeftStreet, js/textures.js releaseIdleImages).
 * A computer keeps the old behaviour (nothing pops in when first drawn, a street walked back to
 * draws from memory). The 2012 client ran in Flash on a computer, with no such limit.
 */

/** PURE: lite mode is on for a phone unless `?lite=0`, and anywhere with `?lite=1` (QA). */
export function liteMemory({ phone = false, param = null } = {}) {
  if (param === '1') return true;
  if (param === '0') return false;
  return Boolean(phone);
}

/**
 * PURE: a game.js sheet few streets draw, loaded on its first draw in lite mode: a quest's cast
 * (the Bureaucrats, the Phantom, Mr. Block's letters, the dust bunny, Ilmenskie Jones) and the
 * Spinning Wheel's appear, spin and end sheets. Every street's critters, trees, rocks and tools stay
 * loaded ahead, so nothing common pops in.
 */
export function lazySheet(url) {
  return /(^|\/)assets\/sprites\/(spinning-wheel|quests)\//.test(String(url || ''));
}
