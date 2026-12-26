/**
 * Giant Wall Crests (#1881, I850; ours): two things Glitch's plain wall pieces never did. The eleven crests are
 * Tiny Speck's own uncatalogued Wall Decoration styles (js/tester-lab-furniture-data.js lab_crest_*, CC0).
 *
 *  - Over the Tower's door. A Tower floor's back wall takes ten crests (two between each pair of columns) and there
 *    are eleven Giants, so one more spot is on its right side wall, above where the way out stands on the ground
 *    floor; every floor has it at the same height. There a crest is drawn slanted with the wall (`crestWarp`).
 *  - The Giant's Icon in the crest. Its owner may put that Giant's Icon in a placed crest and take it out again. The
 *    Icon stays an ordinary placed Icon (js/giant-icons.js, a row of `placed` with `in`, the crest's id), so its
 *    actions, its last tither, its visitors, the site's count and the ledger work as for any Icon in a home. Only how it
 *    is drawn differs: the crest glows (`imbued` on the furniture row) and answers for it.
 *
 * Rules only: no Pixi, no DOM.
 */

import { upgradeRow } from './furniture-upgrades.js?v=d92f6a27';

const WALL_DECO = 'furniture_walldeco';
const CREST_KEY = /^lab_crest_([a-z]+)$/;

/** The Giant (js/giant-icons-data.js id) whose crest this piece is, or null. */
export function crestGiant(piece) {
  if (piece?.classTsid !== WALL_DECO) return null;
  const m = CREST_KEY.exec(String(upgradeRow(WALL_DECO, piece.upgradeId)?.labKey || ''));
  return m ? (m[1] === 'tii' ? 'ti' : m[1]) : null;
}

export const CREST_TEXT = Object.freeze({
  imbue: 'Put in Icon',
  imbueTip: (giant) => `Put your Icon of ${giant} in this crest. You can take it out again.`,
  need: (giant) => `You need an Icon of ${giant} in your pack.`,
  remove: 'Take out Icon',
  removeTip: 'Put the Icon back in your pack',
  imbued: (giant) => `Your Icon of ${giant} is in the Wall Crest now.`,
  removed: (giant) => `You took the Icon of ${giant} out of the Wall Crest.`,
  plain: 'Holds the Icon of its Giant',
  // Pick up, Change style and Put up for sale wait until the Icon is out, as a cabinet's wait until it is empty.
  held: 'Take the Icon out of this Wall Crest first.',
});

/** Why this piece can't be picked up, restyled or sold: it holds a Giant's Icon. '' when it may. */
export const crestLock = (row) => (row?.imbued === true ? CREST_TEXT.held : '');

/* ------------------------------------------------------------ over the door */

/**
 * The Tower's right side wall in room px, measured on its wallpapers: `corner` to `corner + 133`, where the ceiling
 * line climbs 0.376 and the foot falls 0.81 for each px out, so both meet the level `eye` px under the wall's top at
 * the corner, and a thing on that wall grows by 1 / `depth` for each px out. The door's top is 143 px under the
 * wall's top (as at the corner). `mid`: how far out the door's middle is, where a crest hangs.
 */
export const DOOR_WALL = Object.freeze({ top: 300, eye: 95, depth: 253, mid: 66, doorTop: 143, gap: 6 });
/** A crest's size on the slanted wall against its size on the flat one. */
export const DOOR_CREST = Object.freeze({ w: 0.8, h: 1.08 });

const grow = (d) => (1 + d / DOOR_WALL.depth) / (1 + DOOR_WALL.mid / DOOR_WALL.depth);

/** Where a crest `h` px tall may hang over the door: its foot's lowest and highest y, `wallFoot` the back wall's foot (room y). */
export function doorCrestSpan(h, wallFoot) {
  const top = wallFoot - DOOR_WALL.top;
  const eye = top + DOOR_WALL.eye;
  const k = 1 + DOOR_WALL.mid / DOOR_WALL.depth;
  const low = Math.floor(eye + (DOOR_WALL.doorTop - DOOR_WALL.gap - DOOR_WALL.eye) * k);
  const high = Math.ceil(eye + (DOOR_WALL.gap - DOOR_WALL.eye) * k + h * DOOR_CREST.h);
  return { low, high: Math.min(high, low), eye };
}

/**
 * How a w x h crest whose foot is at `y` is drawn on that wall. `columns(n)`: n upright strips from left to right, each
 * { x, top, bottom } from the crest's foot (its middle, 0, 0) and `u`, where in the flat picture it is (0 to 1).
 * `box` holds them all.
 */
export function crestWarp(w, h, y, wallFoot) {
  const { eye } = doorCrestSpan(h, wallFoot);
  const width = w * DOOR_CREST.w;
  const half = width / 2;
  const head = y - h * DOOR_CREST.h;
  const near = 1 / grow(DOOR_WALL.mid - half);
  const far = 1 / grow(DOOR_WALL.mid + half);
  const at = (x) => {
    const g = grow(DOOR_WALL.mid + x);
    return { x, top: eye + (head - eye) * g - y, bottom: eye + (y - eye) * g - y, u: (near - 1 / g) / (near - far) };
  };
  const ends = [at(-half), at(half)];
  const top = Math.min(...ends.map((e) => e.top));
  const bottom = Math.max(...ends.map((e) => e.bottom));
  return {
    box: { x: -half, y: top, w: width, h: bottom - top },
    columns: (n) => Array.from({ length: n }, (_, i) => at(-half + ((i + 0.5) / n) * width)),
  };
}
