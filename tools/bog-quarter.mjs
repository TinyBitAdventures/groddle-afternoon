/**
 * Lays a street of Bottletree homes (public/js/bog-quarters.js) from Tiny Speck's Firebog art (CC0). Every tree is stacked
 * from their own parts in the proportions their own streets use (Froughtful Fen's balcony tree, Soggy Bottoms' crowned one,
 * Mucid Memes' hat tree); sources are in the head of js/bog-quarters.js. PURE: data in, street out.
 */
import { arrivalInTarget } from '../public/js/location-navigation.js?v=68e6d462';
import {
  QUARTER_BLOCK_SIGN_ID, QUARTER_PARENT_SIGN_ID, WAITING_QUARTERS, apartmentDoorDecos, blockLabel, blockOrder, blockLots, groundYAt, quarterInfo, quarterPriceField, quarterSignpost,
} from '../public/js/quarter.js?v=ad7593a3';

const DECK = { sprite: 'walkway_2', aspect: 119 / 669 };
const LADDER = { sprite: 'ladder_interior_4steps', w: 72, h: 196, rung: 49 };
const LANTERN = { sprite: 'lantern', w: 44, h: 90 };
const DOOR = { w: 148, h: 175 };

/** Where feet stand on a deck, along its width and up its height, measured on Froughtful Fen's (its own walk lines). */
const DECK_LINE = [[-0.42, 0.79], [-0.33, 0.56], [-0.19, 0.42], [-0.02, 0.36], [0.17, 0.36], [0.344, 0.6], [0.433, 0.83]];

/**
 * The trees. From the ground up; x from the tree's middle, y up from the walk line, sizes as drawn:
 *   legs   behind the decks: [sprite, x, y, w, h, flip]; `front` the same, in front of the body
 *   bodies [sprite, x, y, w, h, tilt]
 *   decks  { y: its lowest edge, w, x }, the last one with the door
 *   door   its x on that deck; ladders: [x, deck it leads to] (from the deck below, or the ground)
 *   lantern [x, deck whose rim it hangs from]
 */
export const TREES = {
  // Soggy Bottoms' crowned tree, its deck let down to the door.
  crown: {
    legs: [['legs_back_set2', 24, 20, 440, 300], ['legs_front_set1', -6, -40, 580, 356]],
    bodies: [['bottletree_body1', 0, 236, 360, 150], ['bottletree_body3', 0, 258, 520, 440]],
    decks: [{ y: 258, w: 610, x: 0 }],
    top: [['treetop_noflowers_3', 14, 640, 640, 287]],
    door: -56,
    ladders: [[146, 0]],
    lantern: [-262, 0],
  },
  // Two decks, the door on the upper one (3327 and 3356 on the film).
  tall: {
    legs: [['legs_back_set3', 10, 22, 440, 250], ['legs_front_set3', 0, -44, 560, 312]],
    bodies: [['bottletree_body1', 0, 190, 500, 290], ['bottletree_body4', 6, 412, 440, 620]],
    decks: [{ y: 200, w: 620, x: 0 }, { y: 402, w: 530, x: 6 }],
    top: [],
    door: -40,
    ladders: [[-196, 0], [140, 1]],
    lantern: [-222, 1],
  },
  // 1209's own: dark windows beside the door.
  windows: {
    legs: [['legs_back_set2', 10, 20, 470, 300], ['legs_front_set1', 0, -40, 620, 360]],
    bodies: [['bottletree_body1', 0, 240, 370, 140], ['bottletree_burb_wndw_2', 0, 256, 560, 640]],
    decks: [{ y: 262, w: 660, x: 0 }],
    top: [],
    door: 108,
    ladders: [[-190, 0]],
    lantern: [286, 0],
  },
  // The squat one with the full crown (3395).
  round: {
    legs: [['legs_back_set3', 0, 20, 440, 230], ['legs_front_set3', 0, -40, 580, 290]],
    bodies: [['bottletree_body1', 0, 176, 340, 120], ['bottletree_body1', 0, 196, 580, 400]],
    decks: [{ y: 194, w: 680, x: 0 }],
    top: [['treetop_noflowers_3', 0, 542, 620, 278]],
    door: -30,
    ladders: [[180, 0]],
    lantern: [-296, 0],
  },
  // The tall golden one (3335).
  gold: {
    legs: [['legs_back_set2', 10, 20, 460, 340], ['legs_front_set1', 0, -42, 610, 404]],
    bodies: [['bottletree_body1', 0, 296, 350, 130], ['bottletree_body4', 0, 310, 500, 470]],
    decks: [{ y: 314, w: 620, x: 0 }],
    top: [['treetop_noflowers_1', 0, 716, 580, 258]],
    door: 34,
    ladders: [[-166, 0]],
    lantern: [264, 0],
  },
};

/** The walk line's height at x. PURE. */
export function lineY(points, x) {
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    if (x <= x2 || i === points.length - 1) return y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
  }
  return points[0][1];
}

const round = Math.round;

/**
 * One tree on the ground at (x, y): its decos in drawing order in two lists (`back` under the door, `front` over its foot),
 * its walk lines, its ladders and where its door stands. PURE.
 */
export function plantTree(home, floor, id) {
  const t = TREES[home.tree];
  if (!t) throw new Error(`no Bottletree called ${home.tree}`);
  const m = home.flip ? -1 : 1;
  const y0 = round(lineY(floor, home.x));
  const at = ([sprite, x, y, w, h, r]) => ({ sprite, x: round(home.x + m * x), y: round(y0 - y), w: round(w), h: round(h), r: m * (r || 0), ...(home.flip ? { flip: true } : {}) });
  const platforms = [];
  const decks = t.decks.map((d, i) => {
    const h = round(d.w * DECK.aspect);
    const cx = home.x + m * d.x;
    const line = DECK_LINE.map(([u, v]) => [round(cx + m * u * d.w), round(y0 - d.y - v * h)]).sort((a, b) => a[0] - b[0]);
    for (let k = 1; k < line.length; k++) platforms.push({ id: `plat_${id}_deck${i}_${k}`, x1: line[k - 1][0], y1: line[k - 1][1], x2: line[k][0], y2: line[k][1], pc_perm: -1, item_perm: -1 });
    return { deco: at([DECK.sprite, d.x, d.y, d.w, h]), line, h, rim: round(y0 - d.y - 0.56 * h) };
  });
  const ladders = [];
  const rungs = [];
  t.ladders.forEach(([lx, to], i) => {
    const x = round(home.x + m * lx);
    const below = to ? decks[to - 1].line : floor;
    const foot = round(lineY(below, x)) + 6;
    const top = round(lineY(decks[to].line, x)) - 2;
    ladders.push({ id: `ladder_${id}_${i}`, x, y: foot, w: 50, h: foot - top });
    // The pieces overlap by whole rungs, the top one's ends poking over the deck as Froughtful Fen's do.
    const last = foot - Math.max(0, round((foot - (top - 16) - LADDER.h) / LADDER.rung)) * LADDER.rung;
    for (let y = foot; y > last; y -= LADDER.h) rungs.push({ sprite: LADDER.sprite, x, y, w: LADDER.w, h: LADDER.h, r: 0 });
    rungs.push({ sprite: LADDER.sprite, x, y: last, w: LADDER.w, h: LADDER.h, r: 0 });
  });
  const [hx, on] = t.lantern;
  const hang = decks[on];
  const lx = round(home.x + m * hx);
  // Its pole goes up behind the rim: the deck's underside there is the walk line and the planks' depth.
  const lantern = { sprite: LANTERN.sprite, x: lx, y: round(lineY(hang.line, lx)) + LANTERN.h + 6, w: LANTERN.w, h: LANTERN.h, r: 0 };
  const last = decks[decks.length - 1];
  const doorX = round(home.x + m * t.door);
  return {
    back: [...t.legs.map(at), ...t.bodies.map(at), ...t.top.map(at)],
    front: [lantern, ...decks.map((d) => d.deco)],
    rungs,
    platforms,
    ladders,
    door: { x: doorX, y: last.rim, ground: round(lineY(last.line, doorX)), ...DOOR },
  };
}

/** The mud under everything: Mucid Memes' own bands of it, laid along the walk line, and the broken lip along the bottom as Froughtful Fen's. */
function mud(floor, W) {
  const back = [];
  const front = [];
  const wobble = (i, n) => ((i * 7919) % (2 * n + 1)) - n; // the same every time it is built
  const band = (list, sprite, w, h, step, dy, n) => {
    for (let i = 0, x = -W / 2 - w * 0.2; x < W / 2 + w * 0.5; x += step, i++) list.push({ sprite, x: round(x), y: round(lineY(floor, Math.max(-W / 2, Math.min(W / 2, x))) + dy + wobble(i, n)), w, h, r: 0 });
  };
  band(back, 'ground_generic_3_spotless', 1258, 84, 900, -118, 9);
  band(back, 'ground_generic_3_spotless', 1258, 84, 900, -84, 5);
  band(back, 'ground_generic_3_spotless', 1186, 169, 640, 28, 7);
  band(back, 'ground_generic_3_spotless', 1398, 199, 760, 140, 6);
  band(front, 'front_ground_2', 310, 136, 232, 156, 9);
  return { back, front };
}

/**
 * One street of Bottletree homes, without its way out: `q` its js/quarter.js entry, `block` one of its blocks, `base` the
 * street its sky is from. PURE.
 */
export function bogQuarterStreet(q, block, base) {
  const plan = block.bog;
  const nums = blockLots(block);
  const W = base.bounds.r - base.bounds.l;
  const trees = plan.homes.map((home, i) => plantTree(home, plan.floor, `${nums[i]}`));
  const lots = trees.map((t, i) => ({ lot: nums[i], sprite: q.door.sprite, ...t.door }));
  const ground = mud(plan.floor, W);
  const layers = JSON.parse(JSON.stringify(base.layers));
  const props = { hill: [], far: [], shelf: [], back: [], ground: [], front: [], near: [] };
  for (const [where, sprite, x, dy, w, h, more] of plan.props) props[where].push({ sprite, x, y: round(lineY(plan.floor, x) - dy), w, h, r: 0, ...(more || {}) });
  const mid = layers.find((l) => l.name === 'middleground');
  // One tree whole after another, so a branch or a leg over the next one's reads as nearer.
  mid.decos = [
    ...props.hill, ...ground.back, ...props.far, ...props.shelf, ...ground.front, ...props.ground, ...props.back,
    ...trees.flatMap((t, i) => [...t.back, ...apartmentDoorDecos(lots[i], 0), ...t.front, ...t.rungs]),
    ...props.front,
  ].map((d, z) => ({ ...d, z }));
  const near = layers.find((l) => l.name === 'middleplus');
  near.decos = props.near.map((d, z) => ({ ...d, x: d.x - base.bounds.l, y: d.y - base.bounds.t, z }));
  const label = blockLabel(q.name, block.x, block.y);
  const platforms = [
    ...plan.floor.slice(1).map(([x2, y2], i) => ({ id: `plat_floor_${i}`, x1: plan.floor[i][0], y1: plan.floor[i][1], x2, y2, pc_perm: -1, item_perm: -1 })),
    ...trees.flatMap((t) => t.platforms),
  ];
  const ladders = trees.flatMap((t) => t.ladders);
  return {
    source: `reconstruction: ${label} (not in tinyspeck/glitch-locations: quarters were made at run time, and ${q.hubName}'s street templates are lost); ${base.label}'s sky, far layers and filters (${plan.base}) with ${lots.length} Bottletrees stacked from firebog.swf's own parts as Froughtful Fen, Soggy Bottoms and Mucid Memes stack them (tinyspeck/glitch-locations locations-xml.zip, CC0)`,
    reconstructed: true,
    tsid: block.tsid,
    label,
    hubId: q.hubId,
    hubName: q.hubName,
    swf_file: base.swf_file,
    bounds: { ...base.bounds },
    gradient: { ...base.gradient },
    platforms,
    ladders,
    layers,
    signposts: [],
    quarter: { ...quarterInfo(q), block: { x: block.x, y: block.y }, parent: q.parent, ...quarterPriceField(q, block), single: true, outdoors: true, ...(WAITING_QUARTERS.includes(q) ? { waiting: true } : {}), ...(block.soon ? { soon: true } : {}), lots },
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount: layers.reduce((k, l) => k + (l.decos?.length || 0), 0),
      signpostCount: 1,
      doorCount: 0,
      ladderCount: ladders.length,
      barrierCount: 0,
    },
    why: {
      street: `groups/quarter.js and locations/quarter.js: quarter blocks were cloned from templates at run time and none was archived; ${q.hubName}'s (sm_01, sm_02, sm_amber_01, sm_amber_02) are lost. Seen in a player's picture of 1209 and in a film of Koita Clutter Quarter's 3300 block (reference only).`,
      geometry: `Ours, after that film: a round Bottletree on bent legs for each home, a deck of planks around it at its own height, some with a second deck, and a rope ladder up from the mud. A deck stops nobody from below, and you can step off its edge anywhere.`,
      lots: `door_asset_bottletree_apartment (148 x 175) on each deck, its number on the slice of log and its For Sale slip, as "SM Large 01" to "SM Small 02" in inc_data_pols_prod.js. Numbers ## are a home's place along the street in hundredths, as on the other quarters.`,
      name: `generate_label: '<Name> Quarter, <x><y>00 block'. ${q.had}.`,
      wayOut: `get_exit_position: every signpost on a block leads to the quarter exit, here ${q.parentLabel} beside its QUARTER signpost.`,
    },
  };
}

/** Where you land beside a signpost: `dx` from it, on the floor. */
function beside(room, sign, dx, what) {
  const at = arrivalInTarget(room, sign.x + dx, sign.y - 4);
  if (!at?.snapped) throw new Error(`no floor beside ${what}`);
  return { x: at.x, y: at.y };
}

/**
 * A whole quarter of them, as tools/quarter-streets.mjs buildQuarter answers: { rooms, parent }. Each street has one signpost:
 * the way out, or on a quarter of more than one street the quarter's board, to each other street and out last, as every quarter's (js/quarter.js).
 */
export function buildBogQuarter(q, { read }) {
  const parent = read(`${q.parent}.json`);
  const footY = groundYAt(parent.platforms, q.parentSignX);
  if (footY == null) throw new Error(`no floor under ${q.parentLabel}'s QUARTER signpost`);
  const out = beside(parent, { x: q.parentSignX, y: footY }, 90, `${q.parentLabel}'s QUARTER signpost`);
  const rooms = q.blocks.map((block) => bogQuarterStreet(q, block, read(`${block.bog.base}.json`)));
  const signOf = new Map(rooms.map((room, i) => [room.tsid, { x: q.blocks[i].signX, y: groundYAt(room.platforms, q.blocks[i].signX) }]));
  const arrives = rooms.map((room) => beside(room, signOf.get(room.tsid), 100, `${room.label}'s signpost`));
  const arriveOf = new Map(rooms.map((room, i) => [room.tsid, arrives[i]]));
  rooms.forEach((room, i) => {
    const arm = (b) => ({ tsid: `L${b.tsid.slice(1)}`, label: `${b.x}${b.y}00 block`, hub_id: q.hubId, arrive: { ...arriveOf.get(b.tsid) } });
    room.signposts = [{
      id: QUARTER_BLOCK_SIGN_ID, ...signOf.get(room.tsid), w: 150, h: 200,
      ...(q.blocks.length > 1 ? { quarter: quarterInfo(q) } : {}),
      connects: [...blockOrder(q).filter((b) => b.tsid !== room.tsid).map(arm), { tsid: `L${q.parent.slice(1)}`, label: q.parentLabel, hub_id: q.hubId, arrive: { ...out } }],
    }];
    for (const lot of room.quarter.lots) {
      const at = arrivalInTarget(room, lot.x, lot.ground - 4);
      if (!at?.snapped || Math.abs(at.y + room.bounds.t - lot.ground) > 6) throw new Error(`no deck at ${room.label}'s ${lot.lot}`);
    }
  });
  parent.signposts = [...parent.signposts.filter((p) => p.id !== QUARTER_PARENT_SIGN_ID), quarterSignpost({ y: footY, arrives, quarter: q })];
  parent.stats.signpostCount = parent.signposts.length;
  return { rooms, parent };
}
