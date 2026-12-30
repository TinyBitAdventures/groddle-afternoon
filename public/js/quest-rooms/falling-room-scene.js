/**
 * The falling room backdrop: the instance players/player.js goToFallingLevel
 * makes after the Fireflex 3000 Lab's teleporter (js/quest-rooms/falling-room.js).
 *
 * Source: template LLI12DVTLA01HT5 ("The falling room", hub 45 in
 * inc_data_maps_prod.js 17901; dev copy LHH12F9DO801RUL) is not in the public
 * locations dump, the glitch-client or any Wayback capture. What the code
 * fixes: you arrive at 0, -10000 and the room's teleporter
 * (items/teleporter.js, a hidden Collision-triggered Teleporter) has its target
 * set to the quest's exit.
 *
 * The street is 1300 x 10000, as a player's whole-street picture of it has it
 * (mackenzie's, reference only, never shipped), so its top is the arrival's
 * -10000 and its middle the arrival's 0. Every piece stands where the picture
 * has it, solved piece by piece against it (falling-room-art.js, 64 pieces of
 * Tiny Speck's released tower_quest set, CC0; its two skies go on past the
 * sides, where the camera sees and the picture ends): the purple sky going black, the
 * ray fans, the numbers 997 to 29 (the two numberjumble columns), the pink
 * tongue with a bubble at its tip, the straw bundle, the cat, the pink dome, the
 * pot, the domino, the cactus, the sun behind its raincloud, the arrows and the
 * stars. The same street goes by in video 2Z76dO4DlJ4 t124-163 ("Glitch -
 * Getting the firefly whistle", 2012).
 *
 * Read off the video: the fall passes 829 at t133.8 and 29 at t157.6, ~265
 * px/s, and you are beamed out at t162.7, still well above the picture's
 * bottom, in the orange and peach rays. Ours: the walk lines on the tongue
 * (traced on its art), and that the teleporter is a floor across the whole
 * room, so wherever the fall drifts you it beams you home.
 */

import { measuredView } from '../measured-room.js?v=a07d7042';
import { LAYOUT } from './falling-room-art.js?v=6d588773';

export { LAYOUT };

/** Source bounds (y up is negative, as in the lab): the picture's street, its foot at 0. */
export const FALL = Object.freeze({ l: -650, r: 650, t: -10000, b: 0 });
export const sx = (x) => x - FALL.l;
export const sy = (y) => y - FALL.t;
export const W = FALL.r - FALL.l;
export const H = FALL.b - FALL.t;
/** players/player.js goToFallingLevel: instances_enter('falling', 0, -10000). */
export const ARRIVAL = Object.freeze({ x: 0, y: -10000 });
/** Where the video's fall ends (t162.7, 5.1 s after 29 goes by). */
export const FLOOR_Y = -660;
export const FLOOR = sy(FLOOR_Y);

/**
 * The hidden Collision-triggered Teleporter (bottom-centre box). Its size is
 * lost (teleporter.js defaults to 10 x 10; templates set their own), and
 * nothing marks it: it spans the room (ours).
 */
export const TELEPORTER = Object.freeze({ x: (FALL.l + FALL.r) / 2, y: FLOOR_Y, w: W, h: 40 });

/** Each number column's numbers, top to bottom, with their centre as a share of the column's height. */
export const NUMBERS = Object.freeze([
  ['numberjumble2', [[997, 0.0525], [953, 0.1689], [947, 0.2821], [829, 0.3987], [811, 0.5057], [743, 0.6173], [631, 0.7344], [607, 0.8428], [587, 0.9579]]],
  ['numberjumble', [[439, 0.05], [421, 0.16], [379, 0.2758], [257, 0.3928], [233, 0.5031], [191, 0.6153], [127, 0.7276], [71, 0.8414], [29, 0.9515]]],
]);

/** A piece of the layout by name: its box in room px. */
export function pieceBox(name) {
  const d = LAYOUT.layers.flatMap((l) => l.decos).find(([n]) => n === name);
  return d ? { l: d[1] - d[3] / 2, t: d[2] - d[4], w: d[3], h: d[4] } : null;
}

/** Every number with its source y, top to bottom, off the columns where the picture has them. */
const MARKS = Object.freeze(NUMBERS.flatMap(([name, list]) => {
  const col = pieceBox(name);
  return list.map(([n, at]) => Object.freeze({ n, y: Math.round(FALL.t + col.t + at * col.h) }));
}));
export function numberMarks() {
  return MARKS;
}

/** The number level with a source y: the last one at or above it ('' above the first). */
export function numberAt(y) {
  let last = '';
  for (const m of numberMarks()) if (m.y <= y) last = m.n;
  return last;
}

/** Fall speed read off the video: ~265 px/s against the engine's 677 px/s (vy_max 670) terminal speed. */
export const FALL_SPEED = 265;
export const VY_MAX = Math.round((FALL_SPEED / 677) * 100) / 100;

/**
 * The tongue (ramp_3_headroom) under the arrival point: its box in room px, and the walkable tops of its upper band
 * (to the bubble) and middle band, traced on the art at its own size (TONGUE_ART px, off the render's alpha).
 */
export const TONGUE = Object.freeze(pieceBox('ramp_3_headroom'));
export const TONGUE_ART = Object.freeze([1303, 739]);
export const TONGUE_TOP = Object.freeze([[30, 125], [120, 88], [360, 72], [520, 86], [640, 74], [800, 72], [1010, 74]]);
export const TONGUE_MID = Object.freeze([[250, 240], [400, 250], [520, 290], [640, 279], [760, 298], [880, 324], [1040, 313], [1160, 334], [1240, 354], [1290, 362]]);

/** Room px of a tongue art point. */
export function tonguePoint([ix, iy]) {
  return [TONGUE.l + (ix * TONGUE.w) / TONGUE_ART[0], TONGUE.t + (iy * TONGUE.h) / TONGUE_ART[1]];
}

/** The street as the picture has it, drawn by the street renderer. */
export function buildFall(engine, opts) {
  return measuredView(engine, LAYOUT, opts);
}

/** Walkable lines: the tongue's two bands and the floor. */
export function fallPlatforms(kit) {
  const out = [];
  for (const [id, pts] of [['top', TONGUE_TOP], ['mid', TONGUE_MID]]) {
    for (let i = 1; i < pts.length; i += 1) {
      const [x1, y1] = tonguePoint(pts[i - 1]);
      const [x2, y2] = tonguePoint(pts[i]);
      out.push(kit.plat(x1, y1, x2, y2, 'invisible', { id: `falling_tongue_${id}${i}` }));
    }
  }
  out.push(kit.plat(0, FLOOR, W, FLOOR, 'invisible', { id: 'falling_floor' }));
  return out;
}
