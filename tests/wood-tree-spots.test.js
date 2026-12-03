/**
 * Wood Trees the pictures pin (lane trees1203, #943, Austin 2026-12-03). Glitch set every Wood Tree by
 * hand and the 2012 location files only count them, so the planner seats them; on Lotha Harte it put
 * the street's one Wood Tree at x 3997.5, in the heart, which every picture of the street shows bare
 * (a January 2013 picture shows x ~3227 to ~4640 empty; the Nov 2012 whole-street picture shows the
 * street's Wood Trees west of the mailbox). js/wood-tree-spots.js pins such trees where the pictures
 * show them, or on bare ground that matches, each at its own index so its saved state goes with it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isStandable, platformsScreen } from '../public/js/street-model.js?v=a9a05f9d';
import {
  ecologyForStreet,
  measuredTreeSlots,
  measuredWoodTreeSpots,
  planStreetPlacements,
  populationForStreet,
  setStreetEcologyCatalog,
  treePlacementRequest,
} from '../public/js/street-ecology.js?v=c655652b';
import { WOOD_TREE_SPOTS } from '../public/js/wood-tree-spots.js?v=e36ccbaa';
import { streetObjectLayout } from '../tools/build-realtime-objects.mjs';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
setStreetEcologyCatalog(read('public/assets/content/street-ecology.json'));
const index = read('public/assets/streets/index.json').streets;
const street = (tsid) => read(`public/${index[tsid].file}`);

const LOTHA_HARTE = 'GHV88RQU60B3Q0G';
/** The heart, as the January 2013 picture (Flickr 8368412079, 1.38 street px a picture px) shows it bare. */
const HEART = [3600, 4300];

const floor = (id, x1, x2, y) => ({ id, x1, y1: y, x2, y2: y, pcPerm: -1, itemPerm: -1 });

/** The standable lines at x in street px, as y values. */
function linesAt(platforms, x) {
  return platforms.filter((p) => isStandable(p) && x >= Math.min(p.x1, p.x2) && x <= Math.max(p.x1, p.x2))
    .map((p) => p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / ((p.x2 - p.x1) || 1));
}

describe('#943: Lotha Harte\'s Wood Tree is not in the heart', () => {
  it('the shared layout (data/objects.json) puts no tree in the heart', { skip: skipWithoutServer }, () => {
    const objects = JSON.parse(readFileSync(serverPath('data/objects.json'), 'utf8'));
    const trees = objects.streets[LOTHA_HARTE].trees;
    assert.deepEqual(trees.filter(([, , x]) => x > HEART[0] && x < HEART[1]), [], JSON.stringify(trees));
    const wood = trees.find(([i]) => i === 1);
    assert.equal(wood[1], 'wood_tree', 'tree:1 is still the Wood Tree, so its saved state is still its own');
    assert.deepEqual([wood[2], wood[3]], [1610, 746], 'its pinned foot, drawn 2 px down as every tree (game.js spawnTrees)');
  });

  it('the planner seats it west of the mailbox, where the Nov 2012 picture shows a Wood Tree', () => {
    const layout = streetObjectLayout(street(LOTHA_HARTE));
    assert.deepEqual(layout.trees.map(([i, cls]) => [i, cls]), [[0, 'trant_bubble'], [1, 'wood_tree']]);
    const [, , x, y] = layout.trees[1];
    assert.deepEqual([x, y - 2], [1610, 744]);
    assert.ok(layout.trees.every(([, , tx]) => tx < HEART[0] || tx > HEART[1]));
  });
});

describe('Wood Trees the pictures pin (wood-tree-spots.js)', () => {
  const rows = Object.entries(WOOD_TREE_SPOTS);

  it('name real streets and Wood Trees by their index, once each', () => {
    assert.ok(rows.length >= 1);
    for (const [tsid, spots] of rows) {
      assert.ok(index[tsid], tsid);
      const pop = populationForStreet(tsid, ecologyForStreet(tsid));
      const seen = new Set();
      for (const [i, x, y] of spots) {
        assert.equal(pop.treeClasses[i], 'wood_tree', `${tsid} tree ${i} is ${pop.treeClasses[i]}`);
        assert.ok(!seen.has(i), `${tsid} tree ${i} twice`);
        seen.add(i);
        assert.ok(Number.isFinite(x) && Number.isFinite(y), `${tsid} ${i}`);
      }
      assert.deepEqual(measuredWoodTreeSpots(tsid).map((s) => [s.index, s.x, s.y]), spots.map((r) => [...r]));
    }
  });

  it('a Wood Tree never takes a trant spot; one the pictures pin is asked for at its index, after the plan', () => {
    const pop = {
      treeClasses: ['trant_fruit', 'wood_tree', 'wood_tree'],
      treeSpots: [{ x: 300, y: 800, classTsid: 'trant_fruit', stage: 7 }, { x: 900, y: 800, classTsid: 'trant_bean', stage: 10 }],
      woodTreeSpots: [{ index: 2, x: 1500, y: 700 }, { index: 0, x: 50, y: 700 }],
    };
    assert.deepEqual(measuredTreeSlots(pop).map((s) => s && [s.x, s.y]), [[300, 800], null, null]);
    const req = treePlacementRequest(pop);
    assert.deepEqual(req.fixed.map((p) => [p.index, p.x, p.y]), [[0, 300, 800]]);
    assert.deepEqual(req.pinned, [{ index: 2, x: 1500, y: 700 }], 'index 0 is a trant: no pin');
  });

  it('the rest of the street keeps its plan: the pinned tree\'s planned spot stays taken, a ghost', () => {
    const lines = [floor('ground', 0, 3000, 1000)];
    const pop = { treeClasses: ['wood_tree'], woodTreeSpots: [{ index: 0, x: 2600, y: 1000 }] };
    const requests = (p) => [{ key: 'player', count: 1, clearance: 190 }, treePlacementRequest(p), { key: 'rocks', count: 3, clearance: 74 }];
    const opts = { worldW: 3000, seed: 'pin', unreached: null };
    const before = planStreetPlacements(lines, requests({ treeClasses: ['wood_tree'] }), opts);
    const after = planStreetPlacements(lines, requests(pop), opts);
    const was = before.groups.trees[0];
    assert.notEqual(Math.round(was.x), 2600);
    assert.deepEqual([after.groups.trees[0].x, after.groups.trees[0].y, after.groups.trees[0].fixed], [2600, 1000, true]);
    assert.deepEqual(after.pinMoved, [{ key: 'trees', index: 0, from: { x: was.x, y: was.y } }]);
    for (const [i, r] of after.groups.rocks.entries()) {
      assert.ok(Math.abs(r.x - was.x) > 100, `rock ${i} at ${r.x} took the tree's planned spot`);
      if (Math.abs(before.groups.rocks[i].x - 2600) > 300) assert.equal(r.x, before.groups.rocks[i].x, `rock ${i} kept its spot`);
    }
  });

  for (const [tsid, spots] of rows) {
    it(`${index[tsid]?.label} (${tsid}): each stands where it is pinned, on ground, under no ledge, clear of the other trees`, () => {
      const data = street(tsid);
      const platforms = platformsScreen(data);
      const layout = streetObjectLayout(data);
      for (const [i, x, y] of spots) {
        const row = layout.trees.find(([j]) => j === i);
        assert.deepEqual([row[1], row[2], row[3] - 2], ['wood_tree', x, y], `tree ${i}`);
        const lines = linesAt(platforms, x);
        // On ground: a walkable line at or up to 60 px in front of (under) the trunk's foot, as the
        // pictures' trees stand a little behind the line players walk.
        assert.ok(lines.some((ly) => ly >= y - 4 && ly <= y + 60), `tree ${i} at ${x},${y} over no floor: ${lines.map(Math.round)}`);
        // Under no ledge: no line players stand on over the trunk (20 to 150 px over the foot, 40 px each side).
        for (const dx of [-40, 0, 40]) {
          const over = linesAt(platforms, x + dx).filter((ly) => y - ly >= 20 && y - ly <= 150);
          assert.deepEqual(over, [], `tree ${i} at ${x},${y}: a ledge over it at x ${x + dx}`);
        }
        for (const [j, , ox, oy] of layout.trees) {
          if (j === i) continue;
          assert.ok(Math.abs(ox - x) >= 100 || Math.abs(oy - y) >= 150, `tree ${i} at ${x},${y} beside tree ${j} at ${ox},${oy}`);
        }
      }
    });
  }
});
