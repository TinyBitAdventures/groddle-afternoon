/**
 * #1891: a group of things set on a table stands with its rear things on the top too. Four Wines of the Dead are drawn
 * 12 px deep and a table's top runs about 8 px back from the line they stand on, so the rear bottles were in the air.
 * tools/sprite-feet/stack-depth.py measures every put-down item's groups; js/table-tops.js topDrop places the picture.
 * Run: node --test tests/stack-depth-1891.test.js
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { STACK_DEPTH } from '../public/js/stack-depth-data.js?v=6dcab07b';
import { WORLD_ART } from '../public/js/world-art-list.js?v=31328d91';
import { worldArtFor } from '../public/js/world-art.js?v=a1b0f089';
import { topDrop, topFaces } from '../public/js/table-tops.js?v=fb1f3f88';
import { pieceArt, stackTopDrop, surfaceHeight } from '../public/js/home-decor.js?v=befb6ceb';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=2441a970';

const root = fileURLToPath(new URL('..', import.meta.url));

test('the depths are what the art measures now', (t) => {
  if (spawnSync('python3.11', ['-c', 'import numpy, PIL']).status !== 0) return t.skip('needs python3.11 with Pillow and numpy');
  const run = spawnSync('python3.11', ['-I', `${root}tools/sprite-feet/stack-depth.py`, '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test('every depth is of a group with world art, and less than the group is tall', () => {
  for (const [id, row] of Object.entries(STACK_DEPTH)) {
    for (const [state, d] of Object.entries(row)) {
      assert.notEqual(state, '1', `${id}: one thing stands on its own base`);
      assert.ok(WORLD_ART[id]?.[state], `${id} ${state}`);
      assert.ok(d >= 2 && d < WORLD_ART[id][state][1] / 2, `${id} ${state}: ${d}`);
    }
  }
  assert.equal(worldArtFor('wine_of_the_dead', 9).depth, 12);
  assert.equal(worldArtFor('wine_of_the_dead', 1).depth, 0);
});

test('topDrop: only as far forward as the rear foot needs, never past the front edge, none off the top', () => {
  const faces = [{ back: 70, front: 50, x1: -50, x2: 50 }];
  assert.equal(topDrop(faces, 62, 0), 0);
  assert.equal(topDrop(faces, 62, 4), 0, 'fits where it stands');
  assert.equal(topDrop(faces, 62, 12), 7, 'its rear foot 3 px in from the back edge');
  assert.equal(topDrop(faces, 62, 18), 11, 'a tight fit: a little in from the front edge too');
  assert.equal(topDrop(faces, 62, 40), 12, 'front foot on the front edge');
  assert.equal(topDrop(faces, 30, 12), 0, 'a shelf under the top');
  assert.equal(topDrop([], 62, 12), 0);
});

test('on every desk, table, counter and shelf the four bottles stand with every foot on the top', () => {
  const depth = worldArtFor('wine_of_the_dead', 4).depth;
  let was = 0;
  let n = 0;
  for (const cls of ['furniture_desk', 'furniture_table', 'furniture_coffeetable', 'furniture_counter', 'furniture_shelf']) {
    for (const id of ['', ...Object.keys(FURNITURE_UPGRADES[cls].upgrades)]) {
      const h = surfaceHeight(cls, id);
      const face = topFaces(pieceArt(cls, id)).find((f) => h > f.front && h <= f.back);
      if (!face) continue;
      n += 1;
      was += Number(h + depth > face.back + 2);
      const line = 500 - h;
      const drop = stackTopDrop({ classTsid: cls, upgradeId: id, x: 0, y: 500, slot: 'floor' }, line, depth);
      assert.ok(h - drop >= face.front, `${cls} ${id}: over the front edge`);
      // A top thinner than the group (the narrowest shelves) takes it as far forward as it goes.
      const thin = face.back - face.front < depth - 1.5;
      if (!thin) assert.ok(h - drop + depth <= face.back + 1.5, `${cls} ${id}: the rear foot is ${h - drop + depth - face.back} px over the back edge`);
    }
  }
  assert.ok(n > 80 && was > 10, `${n} tops, ${was} floated`);
});

test('the picture moves, not the stack: game.js draws it forward of its line and every view of a home does the same', () => {
  const game = readFileSync(`${root}public/game.js`, 'utf8');
  assert.match(game, /spr\.y = baseY \+ \(spr\.topDrop \|\| 0\);/);
  assert.equal(game.match(/seatOnTop\(spr, view\);/g).length, 2, 'as it is hung on its piece, and hung again after a redraw');
  assert.match(readFileSync(`${root}public/js/features/homes-feature.js`, 'utf8'), /box\.topDrop = \(y, depth\) => stackTopDrop\(/);
  assert.ok(existsSync(`${root}public/js/stack-depth-data.js`));
});
