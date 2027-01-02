/**
 * beanmove (Austin 2026-12-12): on Groddle Forest Junction a planned Bean Tree (tree 3, x 1356.3 in
 * street px, street x -1643.7) stood on the left edge of the Glitchmas Tree site, its canopy over the
 * site's snow patch and lumber pile. It is pinned 136 px left on the same walk line
 * (wood-tree-spots.js HALL_LOT_TREE_SPOTS), clear of the site and of the Gas Tree's canopy (tree 7),
 * as tree 3 (its id tree:3 and saved state kept), in the game's layout and the server's objects.json.
 * Since 2027-01-02 (#2404, five Fruit, two Bean and a Wood Tree) tree 3 is a Fruit Tree and tree 7 the
 * Wood Tree; the pin and what it keeps clear are the same.
 *
 * The site art (xmas_tree_site@3x.webp) is cut 240 px wide for the 232 px pine (tools/glitchmas-art/
 * build.py SITE_W, glitchmas-tree.js ART_FIT_W) and drawn in step with TREE_AT's pine
 * (glitchmas-tree-feature.js drawSite): street x -1637.6 to -1182.4. A tree's canopy is its art as drawn
 * (group-hall-lot-blocks.js LOT_TREE_WIDTHS, the full-grown frame at spawnTrees' 210 px).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ART_FIT_W, TREE_AT, TREE_STREET } from '../public/js/glitchmas-tree.js?v=12964138';
import { LOT_TREE_WIDTHS } from '../public/js/group-hall-lot-blocks.js?v=4caea5a6';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=5370a549';
import { isStandable, platformsScreen } from '../public/js/street-model.js?v=baab7932';
import { HALL_LOT_TREE_SPOTS } from '../public/js/wood-tree-spots.js?v=235a7434';
import { streetObjectLayout } from '../tools/build-realtime-objects.mjs';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
setStreetEcologyCatalog(read('public/assets/content/street-ecology.json'));
const index = read('public/assets/streets/index.json').streets;
const data = read(`public/${index[TREE_STREET].file}`);
const left = data.bounds.l;

/** tools/glitchmas-art/build.py SITE_W: the site art's width at the 232 px pine. */
const SITE_W = 240;
const siteHalf = (SITE_W * (TREE_AT.w / ART_FIT_W)) / 2;
const SITE = [TREE_AT.x - siteHalf, TREE_AT.x + siteHalf];

/** A tree row's canopy across street x, by its class's drawn width. */
const canopy = ([, cls, x]) => {
  const half = (LOT_TREE_WIDTHS[cls] || 267) / 2;
  return [x + left - half, x + left + half];
};
const overlaps = (a, b) => a[0] < b[1] && b[0] < a[1];

function linesAt(platforms, x) {
  return platforms.filter((p) => isStandable(p) && x >= Math.min(p.x1, p.x2) && x <= Math.max(p.x1, p.x2))
    .map((p) => p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / ((p.x2 - p.x1) || 1));
}

describe('beanmove: Groddle Forest Junction\'s trees stand clear of the Glitchmas Tree site', () => {
  const layout = streetObjectLayout(data);
  const tree = (i) => layout.trees.find(([j]) => j === i);

  it('the site spans the art as drawn (street x -1637.6 to -1182.4)', () => {
    assert.deepEqual(SITE.map((v) => Math.round(v * 10) / 10), [-1637.6, -1182.4]);
  });

  it('keeps tree 3 (its state kept) about 140 px left of where the planner put it', () => {
    const pinned = tree(3);
    assert.equal(pinned[1], 'trant_fruit', 'tree:3 is a Fruit Tree (#2404)');
    assert.equal(pinned[2] + left, -1780);
    assert.ok(Math.abs(pinned[2] - 1356.3 + 140) <= 10, `moved ${1356.3 - pinned[2]} px`);
    assert.equal(tree(7)[1], 'wood_tree');
  });

  it('no tree\'s canopy reaches over the site', () => {
    const over = layout.trees.filter((row) => overlaps(canopy(row), SITE)).map((row) => `${row[0]} ${row[1]} ${canopy(row).map(Math.round)}`);
    assert.deepEqual(over, []);
  });

  it('tree 3\'s canopy is clear of the Wood Tree\'s', () => {
    assert.ok(!overlaps(canopy(tree(3)), canopy(tree(7))), `tree 3 ${canopy(tree(3)).map(Math.round)} wood ${canopy(tree(7)).map(Math.round)}`);
  });

  it('it stands on the walk line, under no ledge', () => {
    const platforms = platformsScreen(data);
    const [, , x, y] = tree(3);
    const foot = y - 2; // drawn 2 px down, as every tree (game.js spawnTrees)
    assert.ok(linesAt(platforms, x).some((ly) => Math.abs(ly - foot) <= 4), `tree 3 at ${x},${foot}`);
    for (const dx of [-40, 0, 40]) {
      assert.deepEqual(linesAt(platforms, x + dx).filter((ly) => foot - ly >= 20 && foot - ly <= 150), [], `a ledge over tree 3 at x ${x + dx}`);
    }
    assert.deepEqual(HALL_LOT_TREE_SPOTS[TREE_STREET].map((r) => [...r]), [[3, x, foot, 'trant_fruit']]);
  });

  it('the server\'s shared layout (data/objects.json) has the same trees', { skip: skipWithoutServer }, () => {
    const shared = JSON.parse(readFileSync(serverPath('data/objects.json'), 'utf8')).streets[TREE_STREET];
    assert.deepEqual(shared.trees, layout.trees);
    assert.deepEqual(shared.trunks, layout.trunks);
  });
});
