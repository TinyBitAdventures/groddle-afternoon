/**
 * The moon in the Dark Uralia Wallpaper glows at night (idea I604, ours, a player's ask; Austin 2026-12-24: always,
 * dimmer than a lamp). Glitch painted it and it never lit. The painted moon is a light of the room's
 * (js/home-night.js markHomeLight), cool and weaker than any lamp, with nothing to switch: moonlight, as a window's
 * is, so it is no lamp left on (js/house-lamps.js) and does not lift a dark room (home-night litShare). By day
 * nothing shows.
 */

import { markHomeLight } from './home-night.js?v=eca63afa';

const MOON = Object.freeze({ kind: 'window', frame: 'art', color: 0xd9deff, flicker: false, turns: false, drop: 0 });

/**
 * The wallpaper's pieces (js/home-wallpaper-art.js) with a moon painted on them, and where it is in the picture
 * (fx, fy, 0..1): the full moon of a wall's left end, and the small hazy one of a segment on its own.
 */
export const MOON_PIECES = Object.freeze({
  dark_uralia_wall_left: Object.freeze({ ...MOON, fx: 0.68, fy: 0.144, radius: 175, strength: 0.5, halo: 0.3 }),
  dark_uralia_wall_single: Object.freeze({ ...MOON, fx: 0.596, fy: 0.158, radius: 150, strength: 0.4, halo: 0.24 }),
});

/** A room piece as it is drawn (homes-feature drawRoomShell): lit when it has a moon. Answers its light, or null. */
export function lightMoon(PIXI, spr, piece) {
  const light = MOON_PIECES[piece];
  return light ? markHomeLight(PIXI, spr, spr, piece, '', { light }) : null;
}
