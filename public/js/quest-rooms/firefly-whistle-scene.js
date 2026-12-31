/**
 * The Fireflex 3000 Lab, the room of Firefly Whistle (quests/firefly_whistle.js).
 *
 * Source: the quest's instance comes from template LM113UBSS8P18ET ("Fireflex
 * 3000 Lab", hub 61 Simple Level Quests in inc_data_maps_prod.js; dev copy
 * LHH11C4QUBP1DQD). Neither is in the public locations dump. What the code
 * fixes: you arrive at -2967, -283, and the teleporter's beam overlay
 * (items/teleporter_button.js) stands at x 990 with its foot at y -130.
 *
 * Look: a player's picture of the whole street (4600 x 800, mackenzie's;
 * reference only, never shipped). Its left edge is x -3000 and its floor is y 0:
 * there the beam falls on the middle of the pad and the arrival point inside the
 * entry doorway. Every piece stands where the picture has it (firefly-lab-art.js,
 * CC0 starter.swf decos, drawn by js/measured-room.js), so the lab now runs on
 * past the pad and the last window to its real right end: the entry doorway
 * again, mirrored. The whistle stand and the Teleporter Control Unit are the
 * recovered item art, put by the room on the spots the picture has them.
 *
 * Read off video 2Z76dO4DlJ4 ("Glitch - Getting the firefly whistle", 2012;
 * reference only): the pillars pass in front of the avatar (t20, t30, t41, t89)
 * and the entry is a ledge about 70 px above the floor with a ramp down (t15-21).
 *
 * Ours: the ramp at the right doorway (the left one mirrored, as its art is; no
 * recording walks there), and the floor at y -142: in Snap
 * PIFISEG38S535GC_56214 the pad's foot sits about 12 px under the avatar's feet.
 */

import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { LAYOUT as LAB_ART } from './firefly-lab-art.js?v=2b2e6b45';

/** The street's bounds (source px): the picture's size, its left edge at -3000. */
export const LAB = Object.freeze({ l: -3000, r: 1600, t: -800, b: 0 });
export const sx = (x) => x - LAB.l;
export const sy = (y) => y - LAB.t;
export const W = LAB.r - LAB.l;
export const H = LAB.b - LAB.t;
/** Walking line: source y -142, 12 px above the beam's foot (see header). */
export const FLOOR_Y = -142;
export const FLOOR = sy(FLOOR_Y);
/**
 * The entry: you arrive in the doorway at the left end, on a ledge about 70 px
 * above the corridor floor, and walk down a curved ramp (video t15-21: the
 * avatar's feet drop ~32 video px while the camera follows it down). The
 * source's arrival y -283 is above the ledge; the remake sets you on it.
 */
export const ENTRY = Object.freeze({ x1: LAB.l, ledgeEnd: -2935, rampEnd: -2800, y: FLOOR_Y - 70 });
/** The feet of the two machines in the picture (source y), a little behind the walking line. */
export const STAND_FOOT = -177;
export const CONTROL_FOOT = -172;

/** Walking points of the entry ledge and ramp (room px). */
export function entryPath() {
  const ledge = sy(ENTRY.y);
  const a = sx(ENTRY.ledgeEnd);
  const b = sx(ENTRY.rampEnd);
  const run = b - a;
  const drop = FLOOR - ledge;
  return [
    [0, ledge],
    [a, ledge],
    [a + run * 0.33, ledge + drop * 0.17],
    [a + run * 0.7, ledge + drop * 0.71],
    [b, FLOOR],
  ];
}

/** The backdrop: the street renderer draws the measured pieces, the pillars before players. */
export function buildLab(engine) {
  return measuredView(engine, LAB_ART, { tsid: 'firefly_whistle', label: 'Fireflex 3000 Lab' });
}

/** Walkable lines, left to right: the entry's ledge and ramp, the corridor floor, the same ramp up to the far doorway. */
export function labPlatforms(kit) {
  const down = entryPath();
  const up = down.map(([x, y]) => [W - x, y]).reverse();
  const out = [];
  const run = (pts, id) => {
    for (let i = 1; i < pts.length; i += 1) out.push(kit.plat(...pts[i - 1], ...pts[i], 'invisible', { id: `${id}${i}` }));
  };
  run(down, 'fireflex_entry');
  run([down.at(-1), up[0]], 'fireflex_floor');
  run(up, 'fireflex_end');
  return out;
}
