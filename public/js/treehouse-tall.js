/**
 * The tall treehouse block (I1649; Austin 2027-01-01, on a player's picture of Glitch's Pasha's Quarter, 3100 block:
 * "that vertical map with treehouses looks amazing ... let's kick off development for one of those"). PURE.
 *
 * What Glitch had: a quarter's treehouses stood twelve to a street, ten hung up the pines and two on the ground, the
 * street about 2000 by 2400 (the picture, 960 x 1152, measured against the door art's own size: 2.083 street px to
 * one of its). The street file is lost (groups/quarter.js made the blocks at run time from templates), so this is laid
 * out again after the picture, which is never drawn from: each house's tree, side, height, style and number as there,
 * in the pieces it shows (CC0): climbing trunks (tree_stack_base, tree_stack_trunk) with their steps (trunk_ladder_2)
 * and a leafy branch (platform_branch_a02) under every door. Ours (inventions: treehouse-tall-block): the exact spots,
 * the forest behind, and the floor, Pasha's Place's own.
 *
 * Climb a trunk, step off onto a branch, and the door is there.
 */
import { TREEHOUSE_STYLES } from './treehouse.js?v=fa707e58';
import { HANG_ART, PORCH_DOOR_FOOT, PORCH_RISE, floorYAt, groundLotLayout, tallHouseAt, treehouseQuarterInfo, treehouseWays } from './treehouse-quarter.js?v=823d8e20';

export const TALL_BOUNDS = Object.freeze({ l: -1000, r: 1000, t: -2400, b: 0 });

/** The climbing trees: their middles (street px). */
export const TALL_TREES = Object.freeze({ left: -664, middle: 81, right: 690 });

/** The way-back signpost, at the foot of the middle tree. */
export const TALL_SIGN_X = -72;

/** The branch under a door: its art's size, its walk line from the art's top, and how far its stub goes into the trunk. */
export const TALL_BRANCH = Object.freeze({ sprite: 'platform_branch_a02', w: 332, h: 93, walk: 12, into: 30 });

/** Where on Pasha's Place the floor comes from: its left end, this far along. */
const FLOOR_SHIFT = 1950;

/** The steps cut in a trunk, one set every STEP px. */
const STEP = 69;

/** Branches with no door, to rest on between houses: [tree, side, walk line y]. */
const RESTS = Object.freeze([
  ['left', 'right', -1440], ['left', 'right', -965], ['left', 'right', -515], ['left', 'left', -1700],
  ['right', 'left', -790], ['right', 'left', -560], ['left', 'left', -1190], ['right', 'right', -1560], ['right', 'right', -980],
]);

const r = Math.round;
/** A repeatable 0 to 1 for the n-th thing of a kind, so a rebuild writes the same street. */
const noise = (n, k = 0) => { const s = Math.sin((n + 1) * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

/** A lot's branch: the deco (bottom-centre) and its walk line, from the leaves' end to the trunk's middle. */
function branchOf(treeX, side, y) {
  const B = TALL_BRANCH;
  // side: where the branch grows from its tree. The art's stub is at its right end, so a branch to the right is mirrored.
  const dir = side === 'left' ? -1 : 1;
  const x = r(treeX + dir * (B.w / 2 + 44 - B.into));
  const end = r(x + dir * (B.w / 2 - 14));
  return { deco: { sprite: B.sprite, x, y: r(y - B.walk + B.h), w: B.w, h: B.h, flip: dir > 0 }, line: { x1: Math.min(treeX, end), x2: Math.max(treeX, end), y: r(y) }, end };
}

/** One lot laid out: hung from its tree over its branch, or on the floor. */
function tallLot(l, platforms) {
  if (!l.tree) {
    const g = groundLotLayout(l, floorYAt(platforms, l.x), (x) => floorYAt(platforms, x));
    return g && { ...g, tall: true };
  }
  const st = TREEHOUSE_STYLES[l.style];
  const treeX = TALL_TREES[l.tree];
  const trunkSide = l.side === 'left' ? 'right' : 'left';
  const b = branchOf(treeX, l.side, l.y);
  const at = tallHouseAt(l.style, trunkSide, treeX);
  const sill = l.y - PORCH_DOOR_FOOT;
  return {
    lot: l.lot,
    style: l.style,
    sprite: st.sprite,
    w: st.w,
    h: st.h,
    x: at.x,
    y: r(sill + (1 - HANG_ART[l.style].sill) * st.h),
    door: { x: at.doorX, y: r(l.y) },
    trunkSide,
    trunkX: treeX,
    // The floor a low block's porch would stand over (PORCH_RISE under the sill): what a restyle measures from.
    floorY: r(sill + PORCH_RISE),
    vine: { x: b.end, top: r(l.y) - 6 },
    tall: true,
    branch: b,
  };
}

/** The far forest: rows of pines up a slope, back to front, filling `w` x `h` from `top` down. */
function pineRows(w, h, { top, rows, gap, size, seed }) {
  const out = [];
  for (let i = 0; i < rows; i += 1) {
    const y = top + ((h + 120 - top) * i) / Math.max(1, rows - 1);
    for (let x = -gap * noise(i, seed); x < w + gap; x += gap * (0.75 + 0.5 * noise(out.length, seed + 1))) {
      const two = noise(out.length, seed + 2) > 0.5;
      const k = size * (0.85 + 0.3 * noise(out.length, seed + 3));
      out.push({ sprite: two ? 'tree_coniferous_fg_2' : 'tree_coniferous_fg_1', x: r(x), y: r(y + 60 * noise(out.length, seed + 4)), w: r((two ? 679 : 633) * k), h: r((two ? 1464 : 1406) * k), r: 0, ...(noise(out.length, seed + 5) > 0.5 ? { flip: true } : {}) });
    }
  }
  return out;
}

const put = (list, prefix) => list.map((d, i) => ({ sprite: d.sprite, id: `${prefix}_${i}`, x: d.x, y: d.y, w: d.w, h: d.h, z: i, r: d.r || 0, ...(d.flip ? { flip: true } : {}) }));

/** A climbing tree from the floor to past the street's top. `steps` false for one nobody climbs. */
function trunk(x, floorY, { steps = true, w = 88, base = 'tree_stack_base' } = {}) {
  const out = [];
  const k = w / 88;
  for (let y = floorY - 330 * k; y > TALL_BOUNDS.t - 60; y -= 660 * k) out.push({ sprite: 'tree_stack_trunk', x, y: r(y), w, h: r(701 * k) });
  out.push({ sprite: base, x: r(x - 8 * k), y: r(floorY + 14), w: r(229 * k), h: r(410 * k) });
  if (steps) for (let y = floorY - 24, i = 0; y > TALL_BOUNDS.t; y -= STEP, i += 1) out.push({ sprite: 'trunk_ladder_2', x: r(x + 6 * (noise(i, x) - 0.5)), y: r(y), w: 62, h: 70, flip: i % 2 === 1 });
  return out;
}

/** The block's street JSON from Pasha's Place's (`parent`: its sky's colours and its floor), as treehouseQuarterStreet writes the low ones. PURE. */
export function tallTreehouseStreet(parent, block, quarter) {
  const B = TALL_BOUNDS;
  // The floor: Pasha's Place's own left end (its walk lines and ground pieces), moved to this street's middle.
  const inside = (x1, x2) => Math.max(x1, x2) > B.l && Math.min(x1, x2) < B.r;
  const floor = parent.platforms
    .map((p) => ({ ...p, x1: p.x1 + FLOOR_SHIFT, x2: p.x2 + FLOOR_SHIFT }))
    .filter((p) => inside(p.x1, p.x2) && Math.max(p.y1, p.y2) > -140);
  const platforms = floor.map((p, i) => ({ id: `plat_tall_floor_${i}`, x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, pc_perm: p.pc_perm ?? null, item_perm: p.item_perm ?? null }));
  const ground = (parent.layers.find((l) => (l.id || l.name) === 'middleground')?.decos || [])
    .filter((d) => /^(bush_|dirt_platform_|patch_|groddle_grass|groddle_fern|pinecluster_mask)/.test(d.sprite) && d.y > -140 && inside(d.x + FLOOR_SHIFT - d.w / 2, d.x + FLOOR_SHIFT + d.w / 2))
    .sort((a, b) => a.z - b.z)
    .map((d) => ({ ...d, x: d.x + FLOOR_SHIFT }));
  const floorAt = (x) => floorYAt(floor, x);
  const lots = block.lots.map((l) => tallLot(l, floor));
  if (lots.some((l) => !l || !Number.isFinite(l.y))) throw new Error(`${block.label}: a lot has no place to stand`);

  const isSoil = (d) => d.sprite.startsWith('dirt_platform');
  const mg = [
    // Behind: slimmer trees between the climbing ones, and young pines and bushes at their feet.
    ...trunk(-353, floorAt(-353) - 30, { steps: false, w: 58 }),
    ...trunk(336, floorAt(336) - 34, { steps: false, w: 58 }),
    { sprite: 'pinecluster_1', x: -330, y: -96, w: 620, h: 452 },
    { sprite: 'pinecluster_2', x: 330, y: -84, w: 560, h: 326 },
    { sprite: 'pinecluster_1', x: -930, y: -70, w: 430, h: 314, flip: true },
    { sprite: 'pinecluster_2', x: 900, y: -60, w: 480, h: 280, flip: true },
    ...ground.filter((d) => !isSoil(d) && d.sprite.startsWith('bush_')),
    ...ground.filter(isSoil),
    ...ground.filter((d) => !isSoil(d) && !d.sprite.startsWith('bush_')),
  ];
  const ladders = [];
  for (const [name, x] of Object.entries(TALL_TREES)) {
    const y = floorAt(x);
    mg.push(...trunk(x, y));
    ladders.push({ id: `ladder_tall_${name}`, x, y, w: 50, h: y - B.t - 90 });
  }
  const branches = [
    ...RESTS.map(([tree, side, y], i) => ({ id: `rest_${i}`, ...branchOf(TALL_TREES[tree], side, y) })),
    ...lots.filter((l) => l.branch).map((l) => ({ id: `${l.lot}`, ...l.branch })),
  ];
  for (const b of branches) {
    mg.push(b.deco);
    platforms.push({ id: `plat_treehouse_${b.id}`, x1: b.line.x1, y1: b.line.y, x2: b.line.x2, y2: b.line.y, pc_perm: -1, item_perm: -1 });
  }

  const sky = { w: 1700, h: 2040 };
  const far = { w: 1800, h: 2160 };
  const near = { w: 1900, h: 2280 };
  const front = { w: 2160, h: 2500 };
  const layers = [
    { id: 'sky', name: 'sky', z: -3, w: sky.w, h: sky.h, filters: { brightness: -6 }, decos: put([
      { sprite: 'mountain_trees_darker_1', x: 760, y: 470, w: 1010, h: 429 },
      { sprite: 'mountain_trees_darker_1', x: 1500, y: 540, w: 1010, h: 429, flip: true },
      // No sky between the trees: dark woods behind them from the hills down.
      ...[900, 1340, 1780, 2200].flatMap((y) => [300, 1400].map((x) => ({ sprite: 'tree_wallpaper_1a', x, y, w: 1400, h: 520 }))),
      ...pineRows(sky.w, sky.h, { top: 1000, rows: 5, gap: 250, size: 0.55, seed: 3 }),
    ], 'tall_sky') },
    { id: 'bg_2', name: 'bg_2', z: -2, w: far.w, h: far.h, filters: { brightness: -38, contrast: -24, saturation: -18 }, decos: put(pineRows(far.w, far.h, { top: 1210, rows: 4, gap: 270, size: 0.8, seed: 11 }), 'tall_far') },
    { id: 'bg_1', name: 'bg_1', z: -1, w: near.w, h: near.h, filters: { brightness: -26, contrast: -29, saturation: -24 }, decos: put(pineRows(near.w, near.h, { top: 1530, rows: 3, gap: 430, size: 1, seed: 23 }), 'tall_near') },
    { id: 'middleground', name: 'middleground', z: 0, w: B.r - B.l, h: B.b - B.t, filters: { brightness: -6 }, decos: put(mg, 'tall_mg') },
    { id: 'foreground', name: 'foreground', z: 2, w: front.w, h: front.h, filters: { brightness: -62 }, decos: put([
      { sprite: 'tree_bare_thin_1', x: 96, y: 2500, w: 520, h: 1482 },
      { sprite: 'tree_bare_thin_1', x: 2085, y: 2520, w: 560, h: 1596, flip: true },
      { sprite: 'pinecluster_mask_1', x: 150, y: 2530, w: 430, h: 167 },
      { sprite: 'pinecluster_mask_1', x: 2030, y: 2530, w: 430, h: 167, flip: true },
    ], 'tall_front') },
  ];

  const floorHere = floorAt(TALL_SIGN_X);
  const signposts = [{ id: 'signpost_treehouses_exit', x: TALL_SIGN_X, y: floorHere, w: 150, h: 200, quarter: treehouseQuarterInfo(quarter), connects: treehouseWays(parent, block, quarter) }];
  return {
    source: `reconstruction: ${block.label} (not in tinyspeck/glitch-locations: the treehouse quarters were made at run time and their templates are lost); laid out after a player's picture of Glitch's own 3100 block (Glitchen, Pasha's Quarter), in Tiny Speck's CC0 pieces`,
    reconstructed: true,
    tsid: block.tsid,
    label: block.label,
    hubId: quarter.hubId,
    hubName: quarter.hubName,
    swf_file: parent.swf_file,
    bounds: { ...B },
    gradient: { ...parent.gradient },
    platforms,
    ladders,
    barriers: [],
    layers,
    signposts,
    quarter: {
      style: 'treehouse',
      label: quarter.label,
      block: { x: block.x, y: block.y },
      parent: quarter.parent,
      price: quarter.price,
      ...(block.soon ? { soon: true } : {}),
      pol: quarter.pol.uid,
      lots: lots.map((l) => ({ lot: l.lot, style: l.style, sprite: l.sprite, x: l.door.x, y: l.door.y })),
    },
    treehouses: {
      label: quarter.label,
      parent: quarter.parent,
      layout: 'tall',
      lots: lots.map((l) => (l.ground
        ? { lot: l.lot, style: l.style, sprite: l.sprite, x: l.x, y: l.y, w: l.w, h: l.h, door: l.door, trunkSide: null, floorY: l.floorY, ground: true }
        : { lot: l.lot, style: l.style, sprite: l.sprite, x: l.x, y: l.y, w: l.w, h: l.h, door: l.door, trunkSide: l.trunkSide, trunkX: l.trunkX, floorY: l.floorY, vine: l.vine, tall: true })),
    },
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount: layers.reduce((k, l) => k + l.decos.length, 0),
      signpostCount: signposts.length,
      doorCount: 0,
      ladderCount: ladders.length,
      barrierCount: 0,
    },
    why: {
      street: 'groups/quarter.js and locations/quarter.js: quarter streets were cloned from templates at run time; no treehouse template file survives, two players\' pictures of Pasha\'s Quarter do.',
      geometry: "Laid out after a player's picture of Glitch's Pasha's Quarter, 3100 block: three climbing trees, ten houses hung from them, two on the ground. The floor is Pasha's Place's own left end.",
      lots: 'Numbers, styles, trees and heights as in the picture.',
      wayOut: `One signpost by the middle tree, as in the picture: the quarter's board, to its other blocks and back to ${quarter.parentLabel}.`,
    },
  };
}
