/**
 * The Homes page's treehouse blocks, drawn simply (Austin 2027-01-01: "an illustrated simplified version so treehouses
 * themselves are more clickable"): big treehouses on plain trees in their street's order and heights, the Ground ones
 * along their slope, the tall block's up its climbing trees. The places come from the streets (HomesMap::treeScene).
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/homes-treehouse-streets.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TREEHOUSE_STYLES } from '../public/js/treehouse.js?v=fa707e58';
import { HANG_ART } from '../public/js/treehouse-quarter.js?v=823d8e20';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const PUB = join(GAME_DIR, 'public');
const skip = skipWithoutSite || phpSkip();
const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["WordFilter", "Quarter", "HouseArt", "HomesMap", "HomesScenes", "HomesPages"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\{HomesMap, HomesPages};
  $pub = ${JSON.stringify(PUB)};
  $places = HomesMap::placesFrom(json_decode(file_get_contents("$pub/assets/streets/index.json"), true)["streets"], fn ($f) => json_decode((string) @file_get_contents("$pub/$f"), true));
  ${body}`], { maxBuffer: 1 << 26 }).toString());

const index = JSON.parse(readFileSync(join(PUB, 'assets/streets/index.json'), 'utf8')).streets;
const street = (tsid) => JSON.parse(readFileSync(join(PUB, index[tsid].file), 'utf8'));

describe('the Homes page: a treehouse block drawn simply', { skip }, () => {
  const parts = skip ? [] : php(`$out = [];
    foreach (HomesMap::build($places, [], 1798761600)['areas'] as $a) if ($a['kind'] === 'treehouse') foreach ($a['parts'] as $p) $out[] = $p;
    echo json_encode($out);`);

  it('each hanging look holds its tree on the side its art does', () => {
    const want = Object.fromEntries(Object.entries(HANG_ART).map(([id, a]) => [TREEHOUSE_STYLES[id].sprite, a.trunkX > 0.5 ? 'right' : 'left']));
    assert.deepEqual(php('echo json_encode(HomesMap::TREE_SIDE);'), want);
  });

  it('a low block keeps its street\'s order and heights, and a slope\'s pieces meet', () => {
    const low = parts.filter((p) => p.scene.kind !== 'tall');
    assert.ok(low.length >= 13, `${low.length} blocks`);
    for (const p of low) {
      const lots = street(p.street).treehouses.lots;
      const x = (n) => lots.find((l) => l.lot === n).x;
      const y = (n) => lots.find((l) => l.lot === n).door.y;
      assert.equal(p.scene.cols, p.lots.length);
      p.lots.forEach((l, i) => {
        const next = p.lots[i + 1];
        if (!next) return;
        assert.ok(x(l.lot) < x(next.lot), `${p.label} ${l.lot}: in order`);
        if (p.scene.kind === 'hang') { if (y(l.lot) < y(next.lot)) assert.ok(l.at.up >= next.at.up, `${p.label} ${l.lot}: higher`); } else assert.equal(l.at.to, next.at.from, `${p.label} ${l.lot}: no step in the slope`);
      });
      for (const l of p.lots) for (const v of Object.values(l.at)) assert.ok(v >= 0 && v <= 80, `${p.label} ${l.lot}: ${v}`);
    }
  });

  it('the tall block: each treehouse on its own tree\'s side, higher ones above, no two in one place', () => {
    const tall = parts.filter((p) => p.scene.kind === 'tall');
    assert.deepEqual(tall.map((p) => p.street), ['GTRPP3100BLOCK1']);
    const [p] = tall;
    const lots = street(p.street).treehouses.lots;
    const own = (n) => lots.find((l) => l.lot === n);
    assert.deepEqual([p.scene.cols, p.scene.rows], [4, 5]);
    assert.equal(new Set(p.lots.map((l) => `${l.at.col}:${l.at.row}`)).size, 12);
    for (const l of p.lots) {
      assert.equal(l.at.side, own(l.lot).trunkSide ?? '');
      assert.equal(l.at.row === p.scene.rows, !own(l.lot).trunkSide, `${l.lot}: only the Ground ones in the last row`);
      for (const m of p.lots) {
        if (m.at.col === l.at.col && m.at.row < l.at.row) assert.ok(own(m.lot).door.y < own(l.lot).door.y, `${m.lot} above ${l.lot}`);
        if (l.at.side && m.at.side && m.at.col < l.at.col) assert.ok(own(m.lot).x < own(l.lot).x, `${m.lot} left of ${l.lot}`);
      }
    }
  });

  it('the page: the price once in the heading and still in each row; a look that holds on the other way is mirrored on the tall block only', () => {
    const draw = (sprite) => php(`$out = ''; foreach (HomesMap::build($places, [], 1798761600)['areas'] as $a) if ($a['id'] === 'pasha-s-place-treehouses') {
      foreach ($a['parts'] as &$p) foreach ($p['lots'] as &$l) if ('${sprite}' !== '' && ($l['at']['side'] ?? 'x') !== '') $l['sprite'] = '${sprite}'; unset($p, $l);
      $out = HomesPages::treehouses($a, false, '/'); } echo json_encode($out);`);
    const html = draw('');
    assert.equal((html.match(/data-grove="hang"/g) || []).length, 2);
    assert.equal((html.match(/data-grove="tall"/g) || []).length, 1);
    assert.equal((html.match(/homes-floor-price/g) || []).length, 1);
    // Austin 2027-01-01: the tall block is open to walk round, its twelve not for sale yet.
    assert.equal((html.match(/class="homes-lot-price"/g) || []).length, 14);
    assert.equal((html.match(/data-state="soon"/g) || []).length, 12);
    assert.match(html, /3100 block <span class="homes-count">coming soon<\/span>/);
    assert.equal((html.match(/data-flip/g) || []).length, 0);
    const left = draw('door_asset_treehouse_04');
    assert.equal((left.match(/data-tree="right" data-flip=""/g) || []).length, 6, 'the six on a right-hand tree');
    assert.equal((left.match(/data-flip/g) || []).length, 6);
  });
});
