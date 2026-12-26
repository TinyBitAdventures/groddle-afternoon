/**
 * beanmove2 (Austin 2026-12-12, with a live screenshot: "Should we move this bean tree? It's over a
 * sign."): on Louise Pasture a planned Bean Tree (tree 3, x 4255.5 in street px, street x 1255.5) stood
 * right in front of Louise Pasture Villa's apartment sign (sign_apartment_groddle between its two stone
 * pillars, louise-pasture-villa.js LOUISE_PASTURE_SIGN_ID, street x 1260), just right of the villa's door,
 * and hid it. It is pinned 264.5 px right on the same walk line (wood-tree-spots.js HALL_LOT_TREE_SPOTS),
 * as tree 3 (its id tree:3 and saved state kept), in the game's layout and the server's objects.json.
 *
 * The sign's bounds are its deco frame as placed on the street (279 px wide; the painted pillars fill
 * -87..+93 px of it). A tree's canopy is its art as drawn (group-hall-lot-blocks.js LOT_TREE_WIDTHS, the
 * full-grown frame at spawnTrees' 210 px: a Bean Tree 154 px).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOT_TREE_WIDTHS } from '../public/js/group-hall-lot-blocks.js?v=395d4c6f';
import { LOUISE_PASTURE_DOOR, LOUISE_PASTURE_SIGN_ID, LOUISE_PASTURE_TSID, louisePastureHouseSpan } from '../public/js/louise-pasture-villa.js?v=1d123f74';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=fe499c55';
import { isStandable, platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { HALL_LOT_TREE_SPOTS } from '../public/js/wood-tree-spots.js?v=0c66fba4';
import { streetObjectLayout } from '../tools/build-realtime-objects.mjs';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
setStreetEcologyCatalog(read('public/assets/content/street-ecology.json'));
const index = read('public/assets/streets/index.json').streets;
const data = read(`public/${index[LOUISE_PASTURE_TSID].file}`);
const left = data.bounds.l;

const decos = data.layers.flatMap((l) => l.decos || []);
const signDeco = decos.find((d) => d.id === LOUISE_PASTURE_SIGN_ID);
/** The sign's frame across street x (decos stand on their bottom middle). */
const SIGN = [signDeco.x - signDeco.w / 2, signDeco.x + signDeco.w / 2];
const HOUSE = [louisePastureHouseSpan().l, louisePastureHouseSpan().r];
/** The least room between the sign's frame and the canopy. */
const MARGIN = 30;

/** A tree row's canopy across street x, by its class's drawn width. */
const canopy = ([, cls, x]) => {
  const half = (LOT_TREE_WIDTHS[cls] || 267) / 2;
  return [x + left - half, x + left + half];
};
const overlaps = (a, b, pad = 0) => a[0] < b[1] + pad && b[0] - pad < a[1];

function linesAt(platforms, x) {
  return platforms.filter((p) => isStandable(p) && x >= Math.min(p.x1, p.x2) && x <= Math.max(p.x1, p.x2))
    .map((p) => p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / ((p.x2 - p.x1) || 1));
}

describe('beanmove2: Louise Pasture\'s Bean Tree stands clear of the villa\'s apartment sign', () => {
  const layout = streetObjectLayout(data);
  const tree = (i) => layout.trees.find(([j]) => j === i);

  it('the sign is the apartment sign between its pillars, right of the villa\'s door (street x 1120.5 to 1399.5)', () => {
    assert.equal(signDeco.sprite, 'sign_apartment_groddle');
    assert.deepEqual(SIGN, [1120.5, 1399.5]);
    const door = data.doors.find((d) => d.id === LOUISE_PASTURE_DOOR);
    assert.ok(door.x + left < SIGN[0], `door at street x ${door.x + left}`);
  });

  it('moves the Bean Tree as tree 3 (its state kept), from street x 1255.5 to 1520', () => {
    const bean = tree(3);
    assert.equal(bean[1], 'trant_bean', 'tree:3 is still the Bean Tree');
    assert.equal(bean[2] + left, 1520);
    assert.equal(bean[2] - 4255.5, 264.5);
  });

  it('no tree\'s canopy reaches over the sign, with room to spare', () => {
    const over = layout.trees.filter((row) => overlaps(canopy(row), SIGN, MARGIN)).map((row) => `${row[0]} ${row[1]} ${canopy(row).map(Math.round)}`);
    assert.deepEqual(over, []);
  });

  it('the Bean Tree is clear of the villa\'s house, its door and the other trees', () => {
    const bean = canopy(tree(3));
    assert.ok(!overlaps(bean, HOUSE), `bean ${bean} house ${HOUSE}`);
    for (const row of layout.trees.filter(([i]) => i !== 3)) {
      assert.ok(!overlaps(bean, canopy(row)), `bean ${bean.map(Math.round)} tree ${row[0]} ${canopy(row).map(Math.round)}`);
    }
  });

  it('it stands on the walk line, under no ledge', () => {
    const platforms = platformsScreen(data);
    const [, , x, y] = tree(3);
    const foot = y - 2; // drawn 2 px down, as every tree (game.js spawnTrees)
    assert.ok(linesAt(platforms, x).some((ly) => Math.abs(ly - foot) <= 4), `tree 3 at ${x},${foot}`);
    for (const dx of [-40, 0, 40]) {
      assert.deepEqual(linesAt(platforms, x + dx).filter((ly) => foot - ly >= 20 && foot - ly <= 150), [], `a ledge over tree 3 at x ${x + dx}`);
    }
    assert.deepEqual(HALL_LOT_TREE_SPOTS[LOUISE_PASTURE_TSID].map((r) => [...r]), [[3, x, foot, 'trant_bean']]);
  });

  it('the server\'s shared layout (data/objects.json) has the same trees', { skip: skipWithoutServer }, () => {
    const shared = JSON.parse(readFileSync(serverPath('data/objects.json'), 'utf8')).streets[LOUISE_PASTURE_TSID];
    assert.deepEqual(shared.trees, layout.trees);
    assert.deepEqual(shared.trunks, layout.trunks);
  });
});
