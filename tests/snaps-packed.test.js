/** The snaps grids packed (Austin 2026-12-30): groddle-afternoon-site players/snaps-packed.js. */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR } from '../tools/repos.mjs';

const FILE = join(SITE_DIR, 'players/snaps-packed.js');
const skip = existsSync(FILE) ? false : 'the site repo is not here';
const load = () => { const module = { exports: {} }; new Function('module', readFileSync(FILE, 'utf8'))(module); return module.exports; };

it('puts each snap under the shortest column, in order, with no holes', { skip }, () => {
  const { pack } = load();
  const { at, height } = pack([260, 810, 530, 250, 300], 3, 16);
  assert.deepEqual(at.map((c) => c.column), [0, 1, 2, 0, 0]);
  assert.deepEqual(at.map((c) => c.top), [0, 0, 0, 276, 542]);
  assert.equal(height, 842);
  // Snaps of one shape stay in plain rows.
  assert.deepEqual(pack([100, 100, 100.4, 100], 2, 10).at.map((c) => [c.column, Math.round(c.top)]), [[0, 0], [1, 0], [0, 110], [1, 110]]);
  assert.equal(pack([], 3, 16).height, 0);
});

it('runs on every snaps grid with the picture pop-up, before the page is drawn', { skip }, () => {
  const php = readFileSync(join(SITE_DIR, 'src/PlayerPages.php'), 'utf8');
  assert.equal(php.split("'<script src=\"' . Html::attr(AssetKeys::url(self::SNAPS_PACKED_JS").length - 1, 2);
});
