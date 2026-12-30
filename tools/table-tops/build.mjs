#!/usr/bin/env node
/**
 * Idea I450: small plants and decorations stand on shelves, desks, tables and cabinet tops. Ours: in Glitch a
 * Room Decoration stood only on the floor lines of a room (items/furniture_roomdeco.js 22 placement_set
 * bookshelf, chair, front). Nothing in its data says where a jar's base meets a tilted table top, so both are
 * measured here on the drawn @3x art:
 *
 *   - TOP_FACES: each piece's top face. FACES below says roughly where the face's back and front edges are, read
 *     off each picture ([back, front] or [back, front, x1, x2], file px from the art's top left; a piece with two
 *     tops has two). The tool moves the front onto the strongest drawn edge within SNAP file px of that, the back
 *     onto the art's outline when it is one, and measures the face's ends on the outline at the resting depth,
 *     unless the row gives them (posts, spikes, side walls and tops narrower than the piece).
 *   - DECO_BASES: each small decoration's real base: `pad`, the soft shadow and clear rows under it; `depth`, how
 *     far over its front foot its rearmost foot is drawn (three jars stand one behind two: the back two must be
 *     on the table as well); and the ends of its feet.
 *
 *   node tools/table-tops/build.mjs           measure and write public/js/table-tops-data.js
 *   node tools/table-tops/build.mjs --check   exit 1 when the data differs from the art
 *
 * Needs ImageMagick (`magick`); with none it says so and exits 0.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasMagick } from '../furniture-upgrades/tops.mjs';
import { readRgba } from '../shelf-lines/build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const OUT = join(root, 'public/js/table-tops-data.js');
/** File px per art px. */
const K = 3;
/** Alpha of the drawn piece, and of a decoration without its soft shadow. */
const ALPHA = 128;
const SOLID = 215;
/** File px either side of a FACES row searched for the drawn edge, and how strong (colour distance) it must be. */
const SNAP = 4;
const EDGE = 14;
/** File px a foot must stand clear below the gap beside it to be a foot of its own. */
const FOOT = 5;
/** File px up from the rearmost foot that still count toward how wide the base stands (a pot's sides, a jar's belly). */
const BASE_UP = 21;

const up = (cls, rows) => Object.entries(rows).map(([id, r]) => [id === 'plain' ? `furniture/${cls}` : id.startsWith('lab_') ? `furniture/lab/${id}` : `furniture/upgrades/${cls}/${id}`, r]);

/** Where each piece's top face is, by eye, on its @3x art: { art key: [[back, front, x1?, x2?], ...] }. */
export const FACES = Object.freeze(Object.fromEntries([
  ...up('furniture_shelf', {
    plain: [[9, 62]], 93: [[23, 72]], 94: [[28, 76]], 95: [[25, 76]], 96: [[106, 152, 75, 600]], 97: [[118, 170, 60, 625]], 98: [[13, 46]], 99: [[18, 51]], 100: [[14, 45]],
    101: [[88, 116, 40, 415]], 102: [[109, 144, 30, 420]], 123: [[1, 50]], 148: [[73, 121, 75, 640]], 344: [[20, 74]], 411: [[0, 65]], 426: [[31, 72]],
    427: [[36, 80, 215, 520]], 489: [[2, 57]], 490: [[2, 57]], 511: [[12, 60]], 533: [[2, 48]], 592: [[0, 51]], 614: [[0, 52]], 642: [[17, 62]], 651: [[14, 35]],
    652: [[9, 34]], 677: [[3, 54]], 703: [[3, 53]], 9701: [[2, 57]],
  }),
  ...up('furniture_table', {
    plain: [[3, 72]], 59: [[1, 82]], 60: [[0, 80]], 62: [[2, 112]], 63: [[1, 92]], 168: [[3, 80]], 187: [[2, 87]], 335: [[1, 63]], 363: [[3, 66]], 417: [[2, 84]],
    481: [[3, 62]], 534: [[2, 74]], 615: [[2, 77]], 616: [[1, 77]], 631: [[10, 57]], 680: [[3, 91]], 699: [[0, 89]],
  }),
  ...up('furniture_coffeetable', {
    plain: [[13, 80]], 54: [[0, 56]], 61: [[3, 70]], 107: [[21, 50, 45, 590]], 194: [[2, 69]], 244: [[2, 60]], 280: [[3, 62, 105, 420]], 362: [[2, 68]], 437: [[7, 48, 200, 480]],
    438: [[6, 43, 190, 380]], 484: [[2, 68]], 674: [[42, 83, 100, 600]], 698: [[62, 111, 35, 255]],
  }),
  ...up('furniture_sidetable', {
    plain: [[2, 31]], 67: [[0, 30]], 89: [[2, 38]], 90: [[3, 48, 35, 270]], 109: [[2, 36]], 113: [[1, 30]], 115: [[3, 57]], 157: [[3, 34]], 162: [[2, 48]], 199: [[2, 48, 35, 270]],
    242: [[2, 34]], 409: [[1, 44]], 415: [[2, 68]], 495: [[2, 38]], 496: [[1, 38]], 497: [[34, 60, 65, 190]], 498: [[0, 32]], 500: [[1, 37]], 501: [[0, 38]], 503: [[3, 38]],
    9807: [[289, 320, 135, 325]],
    504: [[2, 33]], 505: [[1, 33]], 519: [[3, 52]], 520: [[3, 33, 50, 232]], 537: [[2, 31]], 538: [[3, 38]], 630: [[5, 34]], 673: [[4, 62]], 693: [[0, 30]], 694: [[2, 30]], 695: [[0, 30]],
  }),
  ['furniture/lab/lab_table_pig', [[2, 46]]],
  ['furniture/lab/lab_pedestal_golden', [[1, 34]]],
  ['furniture/lab/lab_pedestal_spotlight', [[1, 32]]],
  ...up('furniture_desk', {
    plain: [[4, 58]], 68: [[52, 105], [3, 34]], 69: [[152, 177, 55, 435], [1, 10]], 151: [[2, 57]], 238: [[150, 206, 45, 505]], 478: [[2, 40]], 660: [[72, 128, 150, 440]],
    681: [[2, 63, 90, 400]], 700: [[0, 63, 90, 400]],
  }),
  ...up('furniture_counter', {
    plain: [[11, 72]], 78: [[2, 64]], 80: [[3, 64]], 82: [[4, 60]], 253: [[15, 62]], 254: [[14, 61]], 255: [[13, 60]], 256: [[2, 62]], 257: [[11, 68]], 258: [[1, 64]], 284: [[1, 70]],
    285: [[1, 64]], 408: [[2, 53]], 477: [[2, 62]], 488: [[0, 62]], 518: [[3, 62]], 539: [[0, 61]], 540: [[2, 54]], 541: [[2, 55]], 579: [[18, 86, 85, 830]], 589: [[1, 61]],
    590: [[0, 57]], 591: [[2, 72]], 641: [[13, 64]], 650: [[45, 92, 175, 580]], 676: [[2, 63]], 704: [[2, 63]],
  }),
  ...up('furniture_bookcase', { plain: [[3, 9]], 32: [[1, 11]] }),
  ['furniture/upgrades/furniture_bookcase/9101', [[1, 8]]], ['furniture/upgrades/furniture_bookcase/9102', [[0, 9]]], ['furniture/upgrades/furniture_bookcase/9103', [[0, 7]]],
  ['furniture/upgrades/furniture_bookcase/9104', [[25, 37, 65, 290]]], ['furniture/upgrades/furniture_bookcase/9105', [[0, 12, 25, 365]]],
  ...up('furniture_cabinet', { plain: [[2, 8]] }),
  ...up('bag_furniture_largecabinet', { plain: [[2, 8]] }),
  ...up('furniture_fireplace', { plain: [[22, 58]], 413: [[8, 45]], 717: [[10, 53]] }),
  ...up('bag_furniture_cabinet', {
    plain: [[3, 17]], 304: [[0, 26]], 305: [[33, 62, 45, 360]], 306: [[8, 18, 205, 335]], 307: [[0, 28]], 327: [[4, 16, 125, 320]], 352: [[1, 28, 30, 350]], 396: [[2, 26, 30, 380]],
    514: [[10, 45, 45, 315]], 626: [[9, 24, 205, 325]], 669: [[26, 45, 100, 440]], 689: [[2, 26]], 702: [[2, 26]],
  }),
  ...up('bag_furniture_smallcabinet', {
    plain: [[1, 49]], 303: [[0, 50]], 308: [[2, 46]], 325: [[3, 41]], 326: [[2, 42]], 348: [[15, 32, 95, 370]], 349: [[3, 52]], 350: [[1, 52]], 397: [[2, 46]], 439: [[4, 46, 105, 385]],
    627: [[14, 45, 80, 330]],
  }),
  ['furniture/lab/lab_chest_treasure', [[17, 36, 110, 470]]],
  ['furniture/lab/lab_chest_pig', [[15, 32, 95, 370]]],
  ['furniture/lab/lab_trunk_antique', [[4, 50]]],
  ...['bag_cabinet_crap_2_3', 'bag_cabinet_crap_3_3', 'bag_cabinet_ok_2_3', 'bag_cabinet_ok_3_3', 'bag_cabinet_ok_3_4', 'bag_cabinet_ok_4_4', 'bag_cabinet_barrel', 'bag_cabinet_bottletree_3_3', 'bag_cabinet_heights_3_3', 'bag_cabinet_treehouse_3_3', 'bag_cabinet_alakol_4_4']
    .map((k, i) => [`furniture/${k}`, [[[1, 9], [3, 11], [1, 5], [1, 5], [0, 5], [0, 5], [2, 36, 18, 168], [2, 14, 130, 380], [3, 12, 20, 455], [5, 13, 30, 435], [0, 5]][i]]]),
  ['made/group-hall/hall_furniture_table', [[2, 66]]],
  ['made/group-hall/library_furniture_table', [[1, 66]]],
  // The Bog Apartments' built-in wall shelf (js/bog-apartment.js draws it squeezed to its own size).
  ['decos/groddle/wall_shelf1', [[15, 71]]],
  ['furniture/bag_furniture_refrigerator', [[0, 24, 45, 305]]],
  ['furniture/upgrades/bag_furniture_refrigerator/9401', [[0, 9]]], ['furniture/upgrades/bag_furniture_refrigerator/9402', [[1, 26]]], ['furniture/upgrades/bag_furniture_refrigerator/9403', [[0, 24]]], ['furniture/upgrades/bag_furniture_refrigerator/9404', [[0, 26]]],
]));

/**
 * The tops left out, and why: nothing flat, or something drawn there already. Fireplaces keep only a mantel
 * (never a plant in the fire); chairs, benches and beds are for sitting on.
 */
export const NO_TOP = Object.freeze({
  slope: ['furniture/upgrades/furniture_fireplace/269', 'furniture/upgrades/furniture_fireplace/395', 'furniture/upgrades/furniture_fireplace/713', 'furniture/upgrades/furniture_fireplace/714', 'furniture/upgrades/furniture_fireplace/715', 'furniture/upgrades/furniture_fireplace/716', 'furniture/upgrades/furniture_fireplace/719', 'furniture/upgrades/furniture_fireplace/720', 'furniture/upgrades/furniture_fireplace/721', 'furniture/upgrades/bag_furniture_cabinet/657', 'furniture/lab/lab_cab_eggplant', 'furniture/upgrades/furniture_coffeetable/521'],
  crest: ['furniture/bag_cabinet_nice_3_4', 'furniture/bag_cabinet_nice_4_4', 'furniture/bag_cabinet_fancy_4_4'],
  taken: ['furniture/lab/lab_table_tea'],
});

/**
 * The Room Decorations small enough to stand on something: plants in pots, jars, vases, mushrooms, a barrel,
 * little figures. Under MAX_H tall. Left on the floor: statues (156, 206, 459 on its plinth), screens (173 to
 * 176, 205), pillars and podiums (311, 435, 553, 574, 575, 619), the Fish Tank (193, a stand of its own), the
 * taller plants and trees (137, 333, 623, 634, 663, 682, 705) and hidden test pieces (312, 402).
 */
export const DECOS = Object.freeze(['171', '328', '330', '331', '332', '436', '494', '640', '644', '645', '646', '647', '683', '684', '685', '686'].map((id) => `furniture/upgrades/furniture_roomdeco/${id}`).concat(['furniture/lab/lab_deco_fire_egg']));
export const MAX_H = 160;
/** How far up its art a decoration's feet are looked for (a share of its height). */
const FEET_IN = 0.17;
/**
 * Groups whose feet run into one another on the outline: the file columns where each foot is lowest (the three
 * Firebog Jars; the Mushroom Forest's strip of ground; the Uralia Creatures and the two peeking out behind them).
 */
const FEET_AT = Object.freeze({
  'furniture/upgrades/furniture_roomdeco/330': [60, 128, 200],
  'furniture/upgrades/furniture_roomdeco/436': [48, 264, 500],
  'furniture/upgrades/furniture_roomdeco/640': [24, 72, 208, 264],
});

const r1 = (n) => Math.round(n * 10) / 10;
const load = (key) => readRgba(join(root, key.startsWith('decos/') ? 'public/assets' : 'public/assets/sprites', `${key}@3x.webp`));

/** PURE: one top face on a picture, [back, front, x1, x2] in 1x px: back and front over the art's bottom, x from its middle. */
export function measureFace({ w, h, px }, [back, front, gx1 = null, gx2 = null]) {
  const al = (x, y) => px[(y * w + x) * 4 + 3];
  const c0 = Math.floor(gx1 ?? w * 0.3);
  const c1 = Math.ceil(gx2 ?? w * 0.7);
  const tops = [];
  for (let x = c0; x < c1; x += 1) {
    let y = 0;
    while (y < h && al(x, y) < ALPHA) y += 1;
    tops.push(y);
  }
  tops.sort((p, q) => p - q);
  const mid = tops[Math.floor(tops.length / 2)];
  const b = Math.abs(mid - back) <= SNAP ? mid : back;
  // The front edge: of the rows near, the one whose colour changes most from the row above to the row below.
  let f = front;
  let best = EDGE;
  for (let y = Math.max(b + 2, front - SNAP); y <= Math.min(h - 2, front + SNAP); y += 1) {
    const ds = [];
    for (let x = c0; x < c1; x += 1) {
      const p = ((y - 1) * w + x) * 4;
      const q = ((y + 1) * w + x) * 4;
      ds.push(Math.hypot(px[p] - px[q], px[p + 1] - px[q + 1], px[p + 2] - px[q + 2]));
    }
    ds.sort((p, q) => p - q);
    const d = ds[Math.floor(ds.length / 2)];
    if (d > best) {
      best = d;
      f = y;
    }
  }
  // The ends, on the outline a little in front of the middle of the face, where a thing's foot goes.
  const row = Math.round(b + (f - b) * 0.55);
  let x1 = gx1;
  let x2 = gx2;
  if (x1 == null) {
    for (x1 = 0; x1 < w && al(x1, row) < ALPHA;) x1 += 1;
    for (x2 = w - 1; x2 > x1 && al(x2, row) < ALPHA;) x2 -= 1;
  }
  return [r1((h - b) / K), r1((h - f) / K), Math.ceil((x1 - w / 2) / K), Math.floor((x2 - w / 2) / K)];
}

/** PURE: a decoration's base, { pad, depth, x1, x2 } in 1x px (x from the art's middle, facing right). */
export function measureBase({ w, h, px }, feetAt = null) {
  const low = [];
  for (let x = 0; x < w; x += 1) {
    let y = h - 1;
    while (y >= 0 && px[(y * w + x) * 4 + 3] < SOLID) y -= 1;
    low.push(y);
  }
  const floor = Math.max(...low);
  // Each foot: a run's lowest point with the outline rising FOOT px or more on both sides of it.
  const feet = [];
  let peak = { y: -1, x: 0 };
  let valley = -1;
  let rising = true;
  for (let x = 0; x < w; x += 1) {
    if (rising) {
      if (low[x] >= peak.y) peak = { y: low[x], x };
      else if (peak.y - low[x] >= FOOT) {
        feet.push(peak);
        rising = false;
        valley = low[x];
      }
    } else {
      valley = Math.min(valley, low[x]);
      if (low[x] - valley >= FOOT) {
        rising = true;
        peak = { y: low[x], x };
      }
    }
  }
  if (rising) feet.push(peak);
  // Feet are near the ground: the underside of a mushroom's cap or a leaf is not one.
  const near = feetAt ? feetAt.map((x) => ({ x, y: low[x] })) : feet.filter((p) => floor - p.y <= h * FEET_IN);
  const back = Math.min(...near.map((p) => p.y));
  let x1 = w;
  let x2 = 0;
  for (let x = 0; x < w; x += 1) {
    if (low[x] < back - BASE_UP) continue;
    x1 = Math.min(x1, x);
    x2 = Math.max(x2, x);
  }
  return { pad: Math.round((h - 1 - floor) / K), depth: r1((floor - back) / K), x1: Math.round((x1 - w / 2) / K), x2: Math.round((x2 - w / 2) / K) };
}

export function build() {
  const faces = Object.entries(FACES).map(([key, rows]) => {
    const pic = load(key);
    return `  ${JSON.stringify(key)}: ${JSON.stringify(rows.map((r) => measureFace(pic, r)))},`;
  });
  const bases = DECOS.map((key) => {
    const pic = load(key);
    if (pic.h / K > MAX_H) throw new Error(`${key} is over ${MAX_H} px tall`);
    const b = measureBase(pic, FEET_AT[key]);
    return `  ${JSON.stringify(key)}: ${JSON.stringify([b.pad, b.depth, b.x1, b.x2])},`;
  });
  return `// Generated by tools/table-tops/build.mjs from the furniture art: do not edit.
// I450 (ours): where small decorations stand on furniture, keyed by art (its path under assets/sprites, no size or ending).
// TOP_FACES: each top's [back edge, front edge, left end, right end] in the art's 1x px, the edges over its bottom, the ends from its middle.
export const TOP_FACES = Object.freeze({
${faces.join('\n')}
});
// DECO_BASES: [clear and shadow rows under it, how far its rearmost foot is drawn over its front one, left end, right end of its feet].
export const DECO_BASES = Object.freeze({
${bases.join('\n')}
});
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!hasMagick()) {
    console.log('table-tops: no ImageMagick here, nothing measured');
    process.exit(0);
  }
  const text = build();
  if (process.argv.includes('--check')) {
    const same = readFileSync(OUT, 'utf8') === text;
    console.log(same ? 'table-tops: data matches the art' : 'table-tops: data differs from the art, run node tools/table-tops/build.mjs');
    process.exit(same ? 0 : 1);
  }
  writeFileSync(OUT, text);
  console.log(`table-tops: ${Object.keys(FACES).length} tops, ${DECOS.length} decorations`);
}
