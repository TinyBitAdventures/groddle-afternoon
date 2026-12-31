/**
 * Operation Grow's bog fields: quests/where_the_blue_grew.js's instance `operation_grow` (template LIFI8QG9A093USI,
 * whose street file was never released), drawn from Tiny Speck's own pieces where the players' pictures have them.
 *
 * The pictures (reference only, never shipped), all 1 to 1 with the room's 2600 x 1500 px:
 * - Operation Grow AFTER and BEFORE_mackenzie.png, the whole room lit and dark (quest-rooms/operation-grow-art.js is
 *   measured from them). Dark is the same room under a black shade, solid over the field and thinning downwards to a
 *   quarter at the room's foot (BEFORE over AFTER, row by row), with only the four stalks in front of it: so the shade
 *   is two of Tiny Speck's own pieces, sky_square_black and top_gradient_et1 (`dark_0`, `dark_1`), and the change from
 *   dark to lit is their alpha. The trunk that shuts the tunnel is in the dark picture only: two
 *   jethimadh_int_frame_wall_left, two ground_generic_2_spotless on end over their inner edges, and a
 *   background_wallpaper_dirt_01 squeezed thin down the middle (`pillar_*`). It stands in front of the floor and the
 *   ceiling's lip, its foot behind the rim of the front ground. A pot is two backhill1_blue turned over (`pot_0`,
 *   `pot_0b`), and the lip (midground, turned over) is in front of all three, so a knocked one goes up behind it.
 * - Four Snaps of the room solved (research/wayback/raw/snaps/where_the_blue_grew/) and cleops' of the start
 *   (Flickr 8417913604): how tall a stalk gets, how each one bends as it grows, the pots pushed up into the ceiling,
 *   and where feet stand in the tunnel.
 */

import { measuredView } from './measured-room.js?v=7f9b2b6e';
import { LAYOUT } from './quest-rooms/operation-grow-art.js?v=35041766';

/** A stalk is one piece, plants2, stacked: every segment as large, foot on the last one's tip. */
export const SEGMENT = Object.freeze({ sprite: 'plants2', w: 84, h: 96, step: 82 });

/** The four stalks: the foot of each, and which way each new segment leans (degrees; the pictures show it as it grows). */
export const STALKS = Object.freeze([
  Object.freeze({ x: 774, y: 984, colour: 'blue', lean: Object.freeze([0, 10, 31, 56, 78]) }),
  Object.freeze({ x: 1031, y: 976, colour: 'blue', lean: Object.freeze([0, 0, 0, 0, 0]) }),
  Object.freeze({ x: 1297, y: 987, colour: 'blue', lean: Object.freeze([0, -6, -21, -38, -56]) }),
  Object.freeze({ x: 1581, y: 987, colour: 'green', lean: Object.freeze([0, -21, -38, -52, -64]) }),
]);

/** Where a stalk's segments stand: [x, foot, degrees], from the ground up. */
export function segmentsOf(stalk) {
  let { x, y } = stalk;
  return stalk.lean.map((r) => {
    const at = [x, y, r];
    const t = (r * Math.PI) / 180;
    x += Math.sin(t) * SEGMENT.step;
    y -= Math.cos(t) * SEGMENT.step;
    return at;
  });
}

/** The measured room with every segment a stalk can grow, in front of the dark. */
export function growLayout(layout = LAYOUT) {
  const rows = (colour) => STALKS.flatMap((s, i) => (s.colour === colour
    ? segmentsOf(s).map(([x, y, r], k) => [SEGMENT.sprite, x, y, SEGMENT.w, SEGMENT.h, r, 0, `stalk_${i}_${k}`]).reverse()
    : []));
  return {
    ...layout,
    layers: [...layout.layers,
      { front: true, filters: STALK_FILTERS.blue, decos: rows('blue') },
      { front: true, filters: STALK_FILTERS.green, decos: rows('green') }],
  };
}

/** The stalks' layers, solved from the picture: the blue ones are plants2 under a cyan tint, the green one the piece as painted. */
export const STALK_FILTERS = Object.freeze({
  blue: Object.freeze({ brightness: -2.8, contrast: 74.7, saturation: 63.3, tintColor: 0x01feff, tintAmount: 99.8 }),
  green: Object.freeze({}),
});

/** The sky's glow hangs 247 px under the floor, and a phone sees that low (#2198): the ground covers it. */
export const GROUND_MORE = 160;

/** The room's view: `dark` (the shade), `pots`, `pillar` and `stalks` are its moving pieces. */
export function buildGrowView(engine) {
  const view = measuredView(engine, growLayout(), { tsid: 'operation_grow', label: 'Operation: Grow', groundMore: GROUND_MORE });
  // A scene built without the street renderer (the trap sweep's test engine) has no named pieces.
  const ids = view.decoViews instanceof Map ? view.decoViews : new Map();
  const all = [...ids];
  const named = (p) => all.filter(([id]) => id.startsWith(p)).map(([, spr]) => spr);
  const still = (spr) => ({ spr, x: spr.x, y: spr.y });
  const parts = {
    dark: named('dark'),
    pots: [0, 1, 2].map((i) => named(`pot_${i}`).map(still)),
    pillar: named('pillar').map(still),
    stalks: STALKS.map((_, i) => SEGMENT_IDS.map((k) => ids.get(`stalk_${i}_${k}`)).filter(Boolean)),
  };
  return { view, parts };
}
const SEGMENT_IDS = [0, 1, 2, 3, 4];

/** Stalk i `level` segments tall; a part of one is a segment still opening. */
export function showStalk(segments, level) {
  segments.forEach((spr, k) => {
    const open = Math.max(0, Math.min(1, level - k));
    spr.visible = open > 0;
    if (!open) return;
    spr.width = SEGMENT.w * open;
    spr.height = SEGMENT.h * open;
  });
}
