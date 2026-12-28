/**
 * Loops made for styles Tiny Speck drew but never animated (ours). The Fire Egg (furniture_roomdeco 9324, the Testers'
 * Lab): its SWF has one frame, where its sister the Firebog Fire Bowl burns over 15, so its own flames lean and lick here
 * (tools/furniture-anim/fire-egg.py). Rows as js/furniture-anim-data.js has them; swfFrames null: no SWF frames of it.
 */
const DIR = 'assets/sprites/furniture/anim/furniture_roomdeco/9324';

export const FURNITURE_ANIM_MADE = Object.freeze({
  'furniture_roomdeco/9324': Object.freeze({
    fps: 20,
    swfFrames: null,
    band: Object.freeze([6, 0, 68, 55]),
    still: Object.freeze([83, 100]),
    cols: 6,
    cells: 24,
    sheets: Object.freeze([`${DIR}.webp`, `${DIR}@2x.webp`, `${DIR}@3x.webp`]),
    seq: Object.freeze(Array.from({ length: 24 }, (_, i) => i)),
  }),
});
