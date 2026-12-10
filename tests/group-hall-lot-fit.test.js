/**
 * hallfit (Austin 2026-12-08): on Archimedes Acres the built Forest shack stood over a planned Bean
 * Tree ("Do we need to bump the group building over?"). The rule: no piece of a finished hall's lot
 * (its building at its placed size, its name sign, its shop boxes) overlaps a thing on the street a
 * player clicks (js/group-hall-lot-blocks.js lotBlocks) or another piece of the lot. The sweep
 * (tools/hall-lot-fit/sweep.mjs) stands every hall lot in the game, every building level, in both
 * arts, and fails on any overlap. Two lots had no room (Austin 2026-12-08: "Go ahead and shift the
 * trees and new group halls around as you'd recommend"): Estevan Hummock's Bubble Tree moved up its
 * floor line (wood-tree-spots.js HALL_LOT_TREE_SPOTS) and Welldale's mansion stands at 0.95
 * (group-hall-lot.js LOT_FIT_SCALES).
 *
 * On the placement before hallfit (hallart ce6b78be92c), 13 of the 66 cases were clear: the building
 * was never kept off trees, the shrine or a spirit's walk, only its sign and boxes were.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { LOT_BLOCK_GAP, LOT_LEVEL_PX, lotBuilding, lotFit, lotHits, lotLayout, lotPieces, lotRun, runFootAt } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { LOT_BLOCK_KEYS, LOT_TREE_WIDTHS, lotBlocks } from '../public/js/group-hall-lot-blocks.js?v=4f08976c';
import { FOREST_HALL_BUILDINGS, MEADOW_HALL_BUILDINGS } from '../public/js/group-hall-upgrades.js?v=ad42aafc';
import { caseLine, sweepHallLots } from '../tools/hall-lot-fit/sweep.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { streetObjectLayout } from '../tools/build-realtime-objects.mjs';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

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

  it('keeps every piece of every lot clear', () => {
    assert.deepEqual(cases.filter((c) => !c.clear).map(caseLine), []);
  });

  it('fits Estevan Hummock at full size with its Bubble Tree moved, and Welldale with its mansion at 0.95', () => {
    for (const c of cases.filter((k) => k.job === '689')) {
      assert.ok(c.clear && c.scale === 1, caseLine(c));
      assert.ok(!c.hits.some((h) => h.key.startsWith('trees:7:')), caseLine(c));
    }
    for (const c of cases.filter((k) => k.job === '693')) assert.ok(c.clear && c.scale === (c.building === 'mansion' ? 0.95 : 1), caseLine(c));
  });

  it('moves Estevan Hummock\'s Bubble Tree as tree 7 (its state kept), in the game\'s and the server\'s layout', { skip: skipWithoutServer }, () => {
    const root = join(import.meta.dirname, '..');
    const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;
    const layout = streetObjectLayout(JSON.parse(readFileSync(join(root, 'public', index.GLI32KHF0UD1AOK.file), 'utf8')));
    const tree = layout.trees.find(([i]) => i === 7);
    assert.deepEqual(tree.slice(0, 3), [7, 'trant_bubble', 2219]);
    const shared = JSON.parse(readFileSync(serverPath('data/objects.json'), 'utf8')).streets.GLI32KHF0UD1AOK.trees;
    assert.deepEqual(shared.find(([i]) => i === 7), tree);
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

  it('measures the Forest and Meadow shacks\' name plank on their art', () => {
    for (const shack of [FOREST_HALL_BUILDINGS[0], MEADOW_HALL_BUILDINGS[0]]) {
      const { plank, w, h } = shack;
      assert.ok(plank && plank.x > 0 && plank.x + plank.w < w && plank.y > 0 && plank.y + plank.h < h, shack.art);
      // Over the door: the plank's middle within 10 px of the door's (its `door`, from the art's middle).
      assert.ok(Math.abs(plank.x + plank.w / 2 - (w / 2 + shack.door)) <= 10, shack.art);
    }
  });
});
