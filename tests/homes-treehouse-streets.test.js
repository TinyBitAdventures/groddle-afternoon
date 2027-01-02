/**
 * The Homes page's treehouse blocks as their streets look (Austin 2027-01-01: "design the treehouse section to match
 * their actual layout, similar to how the bogs look like the bog layouts"). The site draws the game's own picture of
 * each block (a low block's loading strip; the tall block's whole street, tools/loading-strips/build.mjs --full) and puts
 * every treehouse where the street has it, by numbers of its own (HomesMap::TREE_ART): held here to the game's.
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/homes-treehouse-streets.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TREEHOUSE_STYLES } from '../public/js/treehouse.js?v=da61bcbe';
import { GROUND_ART, HANG_ART, tallHouseAt } from '../public/js/treehouse-quarter.js?v=33bd457f';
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

describe('the Homes page: a treehouse block as its street', { skip }, () => {
  const parts = skip ? [] : php(`$out = [];
    foreach (HomesMap::build($places, [], 1798761600)['areas'] as $a) if ($a['kind'] === 'treehouse') foreach ($a['parts'] as $p) {
      foreach ($p['lots'] as $i => $l) $p['lots'][$i]['box'] = HomesMap::treeBox($p['scene'], $l['at'], $l['sprite']);
      $out[] = $p;
    }
    echo json_encode($out);`);

  it('the nine looks measure as the game measures them', () => {
    const art = php('echo json_encode(HomesMap::TREE_ART);');
    assert.equal(Object.keys(art).length, Object.keys(TREEHOUSE_STYLES).length);
    for (const st of Object.values(TREEHOUSE_STYLES)) {
      const hang = HANG_ART[st.id];
      assert.deepEqual(art[st.sprite], hang ? [st.w, st.h, hang.doorX, hang.sill, hang.trunkX] : [st.w, st.h, GROUND_ART[st.id].doorX, 1, null], st.id);
    }
  });

  it('every block has its picture, and every treehouse is where its street has it, to 2 px', () => {
    assert.ok(parts.length >= 14, `${parts.length} blocks`);
    for (const p of parts) {
      assert.ok(existsSync(join(PUB, p.scene.pic)), p.scene.pic);
      const s = street(p.street);
      assert.equal(p.scene.w, s.bounds.r - s.bounds.l);
      for (const l of p.lots) {
        const lot = s.treehouses.lots.find((x) => x.lot === l.lot);
        const [left, bottom, w, flip] = l.box;
        const at = `${p.label} ${l.lot}`;
        assert.ok(Math.abs(left / 100 * p.scene.w - (lot.x - lot.w / 2 - s.bounds.l)) <= 2, `${at}: across ${left / 100 * p.scene.w} ${lot.x - lot.w / 2 - s.bounds.l}`);
        assert.ok(Math.abs(bottom / 100 * p.scene.h - (s.bounds.b - lot.y)) <= 2, `${at}: up ${bottom / 100 * p.scene.h} ${s.bounds.b - lot.y}`);
        assert.ok(Math.abs(w / 100 * p.scene.w - lot.w) <= 1, at);
        assert.equal(flip, false, `${at}: a lot's own look is never mirrored`);
        assert.ok(left >= 0 && left + w <= 100 && bottom > -2, `${at} is inside the picture`);
      }
    }
  });

  it('on the tall block another look is mirrored where its art hangs the other way, as the game does', () => {
    const tall = parts.find((p) => p.scene.tall);
    assert.equal(tall.street, 'GTRPP3100BLOCK1');
    const s = street(tall.street);
    for (const l of tall.lots.filter((x) => x.at[2])) {
      for (const style of Object.keys(HANG_ART)) {
        const [left, , , flip] = php(`echo json_encode(HomesMap::treeBox(json_decode('${JSON.stringify(tall.scene)}', true), json_decode('${JSON.stringify(l.at)}', true), '${TREEHOUSE_STYLES[style].sprite}'));`);
        const game = tallHouseAt(style, l.at[2], l.at[3] + s.bounds.l);
        assert.equal(flip, game.flip, `${l.lot} ${style}`);
        assert.ok(Math.abs(left / 100 * tall.scene.w - (game.x - TREEHOUSE_STYLES[style].w / 2 - s.bounds.l)) <= 2, `${l.lot} ${style}`);
      }
      break;
    }
  });

  it('the page: the picture, each house placed, the price once in the heading and still in each row', () => {
    const html = php(`$out = ''; foreach (HomesMap::build($places, [], 1798761600)['areas'] as $a) if ($a['id'] === 'pasha-s-place-treehouses') $out = HomesPages::treehouses($a, false, '/game/'); echo json_encode($out);`);
    assert.match(html, /street-pictures\/GTRPP3100BLOCK1\.webp/);
    assert.equal((html.match(/class="homes-lot" data-state="free" style="--x: [\d.]+%; --y: -?[\d.]+%; --tw: [\d.]+%/g) || []).length, 26);
    assert.equal((html.match(/homes-floor-price/g) || []).length, 1);
    assert.equal((html.match(/class="homes-lot-price"/g) || []).length, 26);
    assert.equal((html.match(/data-tall/g) || []).length, 1);
  });
});
