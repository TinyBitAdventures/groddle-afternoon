/**
 * hallfit (Austin 2026-12-08): on Archimedes Acres the built Forest shack stood over a planned Bean
 * Tree ("Do we need to bump the group building over?"). The rule: no piece of a finished hall's lot
 * (its building at its placed size, its name sign, its shop boxes) overlaps a thing on the street a
 * player clicks (js/group-hall-lot-blocks.js lotBlocks) or another piece of the lot. The sweep
 * (tools/hall-lot-fit/sweep.mjs) stands every hall lot in the game, every building level, in both
 * arts, and fails on any overlap, except the lots with no room at all, named below with what would
 * make room (Austin's call: move a tree or scale the building).
 *
 * On the placement before hallfit (hallart ce6b78be92c), 13 of the 66 cases were clear: the building
 * was never kept off trees, the shrine or a spirit's walk, only its sign and boxes were.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { LOT_BLOCK_GAP, LOT_LEVEL_PX, lotBuilding, lotFit, lotHits, lotLayout, lotPieces, lotRun, runFootAt } from '../public/js/group-hall-lot.js?v=ba1ba02b';
import { LOT_BLOCK_KEYS, LOT_TREE_WIDTHS, lotBlocks } from '../public/js/group-hall-lot-blocks.js?v=58bb628a';
import { FOREST_HALL_BUILDINGS } from '../public/js/group-hall-upgrades.js?v=188f78f4';
import { caseLine, sweepHallLots } from '../tools/hall-lot-fit/sweep.mjs';

/**
 * The lots with no clear spot for the whole lot, building included, on their floor (2026-12-08):
 * - Estevan Hummock (689), every level: its level ground between the hills is crowded by eight trees;
 *   moving the Bubble Tree at x 1219 makes room, or a building at 0.6 of its size.
 * - Welldale (693), the mansion: its height reaches the trees up the bank; moving the Fruit Tree at
 *   x 4163 or the Wood Tree at x 2214 stands it in one row, or a mansion at 0.95 of its size.
 */
const NO_ROOM = Object.freeze({ 689: ['shack', 'clubhouse', 'mansion'], 693: ['mansion'] });

describe('hallfit: a finished hall lot never stands over what a player clicks', () => {
  let cases;
  before(async () => {
    cases = await sweepHallLots();
  });

  it('sweeps every hall lot, every level, both arts', () => {
    // Ten hall streets, the demo's lot on Archimedes Acres besides, three levels, two arts.
    assert.equal(cases.length, 11 * 3 * 2);
    assert.deepEqual([...new Set(cases.map((c) => c.job))].sort(), ['689', '690', '691', '692', '693', '694', '695', '696', '697', '698']);
  });

  it('keeps every piece of every lot clear, except the lots with no room', () => {
    const bad = cases.filter((c) => !c.clear && !(NO_ROOM[c.job] || []).includes(c.building));
    assert.deepEqual(bad.map(caseLine), []);
  });

  it('still has no room where the list says so (a tree or scale decision is owed)', () => {
    for (const [job, buildings] of Object.entries(NO_ROOM)) {
      for (const building of buildings) {
        const these = cases.filter((c) => c.job === job && c.building === building);
        assert.ok(these.length && these.every((c) => !c.clear), `${job} ${building}: room now, so take it off NO_ROOM`);
      }
    }
  });

  it('puts Archimedes Acres\'s building clear of the Bean Tree it stood over (Austin\'s report)', () => {
    for (const c of cases.filter((k) => k.job === '692')) {
      assert.ok(c.clear, caseLine(c));
      assert.ok(!c.hits.some((h) => h.key.startsWith('trees:')), caseLine(c));
    }
  });
});

describe('hallfit: the rule', () => {
  const flat = { x: 2000, y: 900, left: 0, right: 4000 };
  const layout = lotLayout(lotBuilding(2));

  it('blocks every interactive group the lot asks for, by its art; front art is scenery', () => {
    for (const key of ['trees', 'rocks', 'shrine', 'vendor', 'gardens', 'furnitureMailbox', 'furnitureStone', 'furnitureBoard', 'raceDispenser']) assert.ok(LOT_BLOCK_KEYS.includes(key), key);
    const blocks = lotBlocks({ trees: [{ x: 100, y: 900 }, { x: 600, y: 900 }] }, [
      { key: 'signpost:0', block: { l: 0, r: 100, t: 700, b: 900 } },
      { key: 'front', front: true, block: { l: 0, r: 100, t: 700, b: 900 } },
    ], [{ l: 1000, r: 1300, t: 760, b: 920 }], { treeClasses: ['trant_bean'] });
    assert.deepEqual(blocks.map((b) => b.key), ['trees:0:trant_bean', 'trees:1', 'signpost:0', 'walk:0']);
    assert.equal(blocks[0].r - blocks[0].l, LOT_TREE_WIDTHS.trant_bean);
    assert.equal(blocks[1].r - blocks[1].l, 267, 'a tree of no known class takes the widest canopy');
  });

  it('slides the whole lot off a tree, nearest first, in one row', () => {
    const tree = { key: 'trees:0', l: 1900, r: 2060, t: 690, b: 900 };
    const fit = lotFit({ ...flat, run: lotRun([{ x1: 0, y1: 900, x2: 4000, y2: 900 }], 2000, 900) }, {}, [], layout, { blocks: [tree] });
    assert.equal(fit.clear, true);
    assert.ok(!fit.split, 'in one row');
    assert.deepEqual(lotHits(lotPieces(fit.x, fit.y, fit.side, layout), [tree]), []);
  });

  it('parts the sign and the boxes from the building when the row has no room, all clear', () => {
    // Trees every 900 px: a 600 px building fits between two, the 1,200 px row never does.
    const trees = [0, 900, 1800, 2700, 3600].map((x, i) => ({ key: `trees:${i}`, l: x - 77, r: x + 77, t: 690, b: 900 }));
    const fit = lotFit({ x: 1350, y: 900, run: lotRun([{ x1: 0, y1: 900, x2: 4000, y2: 900 }], 1350, 900) }, {}, [], layout, { blocks: trees });
    assert.equal(fit.clear, true);
    assert.equal(fit.split, true);
    assert.equal(fit.boxes.length, 4);
    assert.deepEqual(lotHits(fit.pieces, trees), []);
    for (let i = 0; i < fit.pieces.length; i++) {
      for (let j = i + 1; j < fit.pieces.length; j++) {
        const [a, b] = [fit.pieces[i], fit.pieces[j]];
        assert.ok(Math.min(a.r, b.r) - Math.max(a.l, b.l) <= -LOT_BLOCK_GAP + 0.001 || Math.min(a.r, b.r) <= Math.max(a.l, b.l), `${a.piece} and ${b.piece} apart`);
      }
    }
  });

  it('says so when even the building has no room, and takes the least overlap', () => {
    const trees = [0, 400, 800, 1200, 1600, 2000].map((x, i) => ({ key: `trees:${i}`, l: x - 77, r: x + 77, t: 690, b: 900 }));
    const fit = lotFit({ x: 1000, y: 900, run: lotRun([{ x1: 0, y1: 900, x2: 2000, y2: 900 }], 1000, 900) }, {}, [], layout, { blocks: trees });
    assert.equal(fit.clear, false);
    assert.ok(fit.hits.length && fit.hits.every((h) => h.px > 0));
  });

  it('stands each piece on level floor of its own run', () => {
    // A floor that climbs 100 px between x 1000 and 1100.
    const platforms = [{ x1: 0, y1: 900, x2: 1000, y2: 900 }, { x1: 1000, y1: 900, x2: 1100, y2: 800 }, { x1: 1100, y1: 800, x2: 3000, y2: 800 }];
    const run = lotRun(platforms, 500, 900);
    assert.equal(run.left, 0);
    assert.equal(run.right, 2900, "as far as LOT_FIT_REACH from the lot");
    assert.equal(runFootAt(run, 200, 800), 900);
    assert.equal(runFootAt(run, 700, 1300), null, `not level across the climb (${LOT_LEVEL_PX} px)`);
    assert.equal(runFootAt(run, 1200, 1800), 800);
  });

  it('measures the Forest shack\'s name plank on its art', () => {
    const { plank, w, h } = FOREST_HALL_BUILDINGS[0];
    assert.ok(plank && plank.x > 0 && plank.x + plank.w < w && plank.y > 0 && plank.y + plank.h < h);
    // Over the door: the plank's middle within 10 px of the door's (its `door`, from the art's middle).
    assert.ok(Math.abs(plank.x + plank.w / 2 - (w / 2 + FOREST_HALL_BUILDINGS[0].door)) <= 10);
  });
});
