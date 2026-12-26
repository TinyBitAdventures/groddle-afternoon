/**
 * Reports #1849 & #1851:
 * 1) #1851: Visitor tending in a Bog apartment's root cellar was sent under yard "balcony", so
 *    HomeTending.php wrote acts onto homes.apartment.balcony (hidden in Bog apartments) instead of
 *    homes.apartment.bogCellar. Now "bog_cellar" / "bog_cellar:<n>" routes end-to-end across game,
 *    site (HomeTending.php compact DB code "cellar"/"c<n>" for varchar(8), Neighbours::yardPlace),
 *    and realtime server (tendRoomStreet), and visitGardenPlots resolves bog_cellar & room > 0 too.
 * 2) #1849: On tower apartment balconies, spot 1 (y 676) sits 26 px below the walk line (y 650),
 *    so behindFloor blocked Water all (bedFoot top 671 > avatarHitBox bottom 660) everywhere on
 *    the balcony, and blocked front-row plots from beside the bed. apartment-balcony is now
 *    reachOpen: true and same-floor front garden targets stay reachable.
 *
 * Run: node --test tests/bog-cellar-tending-1851.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { apartmentFloorLines } from '../public/js/apartment.js?v=4f5422f5';
import { BALCONY_BED } from '../public/js/home-cultivation.js?v=a7633b03';
import { gardenHitBoxes, gardenLayout } from '../public/js/garden-view.js?v=3b210982';
import { visitGardenPlots, visitSceneKey } from '../public/js/home-live.js?v=733b0237';
import { mayTendYard, tendGardensFor } from '../public/js/neighbours-mp.js?v=1cf8d17f';
import { avatarHitBox, behindFloor } from '../public/js/reach.js?v=1cb48301';
import { avatarHeadReach } from '../public/js/street-model.js?v=4ded635c';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const skipSite = skipWithoutSite;

describe('#1849: balcony spot 1 Water all and front plots stay in reach', () => {
  it('apartment-balcony is reachOpen so spot 1 bed foot and plots are never blocked by the balcony floor', () => {
    const platforms = apartmentFloorLines();
    assert.equal(platforms.find((p) => p.id === 'apartment-balcony')?.reachOpen, true);
    const layout = gardenLayout({ cols: 2, rows: 2, style: BALCONY_BED.gardenStyle });
    const spot1 = BALCONY_BED.spots[1];
    const hits = gardenHitBoxes(layout, spot1.x, spot1.y + 2);
    const fbox = {
      left: hits.foot.x - hits.foot.width / 2,
      right: hits.foot.x + hits.foot.width / 2,
      top: hits.foot.y + 2 - hits.foot.height + hits.foot._worldHitBelow,
      bottom: hits.foot.y + 2 + hits.foot._worldHitBelow,
    };
    for (const px of [spot1.x, spot1.x + 80, 420]) {
      const py = 650;
      const body = { x: px, y: py - avatarHeadReach(1).reach / 2 };
      const hb = avatarHitBox(px, py, 1);
      assert.equal(behindFloor(platforms, body, fbox, { x: hits.foot.x, y: hits.foot.y }, { feetY: py, hitBox: hb }), false, `Water all foot at x=${px}`);
      for (const pl of hits.plots) {
        const box = { left: pl.x - pl._gardenHitW / 2, right: pl.x + pl._gardenHitW / 2, top: pl.y - pl._gardenHitH, bottom: pl.y };
        assert.equal(behindFloor(platforms, body, box, { x: pl.x, y: pl.y }, { feetY: py, hitBox: hb }), false, `plot ${pl.key} at x=${px}`);
      }
    }
  });
});

describe('#1851: Bog apartment cellar garden tending routes to bog_cellar end-to-end', () => {
  it('client mayTendYard, tendGardensFor, visitGardenPlots, and visitSceneKey handle bog_cellar and room > 0', () => {
    assert.equal(mayTendYard('bog_cellar', false, true), true);
    assert.equal(mayTendYard('bog_cellar:1', false, true), true);
    assert.equal(mayTendYard('bog_cellar', true, false), false, 'house key does not tend Bog cellar');

    const bog0 = { gardens: { 1: { plots: { '1-1': { state: 'clean' } } } } };
    const bog1 = { gardens: { 1: { plots: { '1-1': { state: 'planted' } } } } };
    const bal1 = { gardens: { 1: { plots: { '1-1': { state: 'crop' } } } } };
    const st = {
      bogCult: bog0,
      roomParts: (kind, n) => (kind === 'apartment' && n === 1 ? { cult: bal1, bog: bog1 } : kind === 'apartment' && n === 0 ? { bog: bog0 } : null),
    };
    assert.equal(tendGardensFor(st, 'bog_cellar'), bog0);
    assert.equal(tendGardensFor(st, 'bog_cellar:1'), bog1);
    assert.equal(tendGardensFor(st, 'balcony:1'), bal1);

    const view = {
      homes: {
        apartment: { bogCellar: bog0 },
        apartmentRooms: { 1: { balcony: bal1, bogCellar: bog1 } },
      },
    };
    assert.deepEqual(visitGardenPlots(view, 'bog_cellar', '1'), bog0.gardens[1].plots);
    assert.deepEqual(visitGardenPlots(view, 'bog_cellar:1', '1'), bog1.gardens[1].plots);
    assert.deepEqual(visitGardenPlots(view, 'balcony:1', '1'), bal1.gardens[1].plots);
    // Changing only plot state inside bogCellar does not alter visitSceneKey (avoids full room rebuild on tend).
    const view2 = structuredClone(view);
    view2.homes.apartment.bogCellar.gardens[1].plots['1-1'].state = 'dirty';
    assert.equal(visitSceneKey(view), visitSceneKey(view2));

    const featSrc = readFileSync(join(root, 'public/js/features/neighbours-mp-feature.js'), 'utf8');
    assert.match(featSrc, /bogApt \? 'bog_cellar' : 'balcony'/);
  });

  it('site HomeTending and Neighbours::yardPlace support bog_cellar and bog_cellar:<n> within varchar(8)', { skip: skipSite }, () => {
    const code = `
      foreach (['Economy', 'LedgerMath', 'Quarter', 'Neighbours', 'HomeTending'] as $c) {
        if (is_file(${JSON.stringify(SITE_DIR)} . "/src/$c.php")) require_once ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      }
      use Groddle\\Minn\\{HomeTending, Neighbours};
      $yards = ['street', 'back', 'balcony', 'bog_cellar', 'tree', 'balcony:1', 'bog_cellar:1', 'bog_cellar:99', 'tree:1'];
      $roundtrip = array_map(fn($y) => [$y, HomeTending::yardKept($y), strlen(HomeTending::yardKept($y)), HomeTending::yardNamed(HomeTending::yardKept($y))], $yards);
      $homes = (object) [
        'apartment' => (object) [
          'balcony' => (object) ['gardens' => (object) ['1' => (object) ['plots' => (object) ['1-1' => (object) ['state' => 'clean', 'wet' => false]]]]],
          'bogCellar' => (object) ['gardens' => (object) ['1' => (object) ['plots' => (object) ['1-1' => (object) ['state' => 'clean', 'wet' => false]]]]],
        ],
        'apartmentRooms' => (object) [
          '1' => (object) [
            'bogCellar' => (object) ['gardens' => (object) ['1' => (object) ['plots' => (object) ['1-1' => (object) ['state' => 'clean', 'wet' => false]]]]],
          ],
        ],
      ];
      $over = HomeTending::overlay($homes, [
        ['id' => 't1', 'visitor_id' => 9, 'yard' => 'bog_cellar', 'garden' => '1', 'plot' => '1-1', 'act' => 'water', 'seed' => '', 'at_ms' => 100000],
        ['id' => 't2', 'visitor_id' => 9, 'yard' => 'bog_cellar:1', 'garden' => '1', 'plot' => '1-1', 'act' => 'water', 'seed' => '', 'at_ms' => 100000],
      ]);
      echo json_encode([
        'roundtrip' => $roundtrip,
        'act0' => HomeTending::act(['yard' => 'bog_cellar', 'garden' => '1', 'plot' => '1-1', 'act' => 'water']),
        'act1' => HomeTending::act(['yard' => 'bog_cellar:1', 'garden' => '1', 'plot' => '1-1', 'act' => 'water']),
        'mayApt' => HomeTending::mayTend('bog_cellar', false, true),
        'mayHouse' => HomeTending::mayTend('bog_cellar', true, false),
        'place0' => Neighbours::yardPlace('bog_cellar'),
        'place1' => Neighbours::yardPlace('bog_cellar:1'),
        'balWet' => $over->apartment->balcony->gardens->{'1'}->plots->{'1-1'}->wet,
        'bog0Wet' => $over->apartment->bogCellar->gardens->{'1'}->plots->{'1-1'}->wet,
        'bog1Wet' => $over->apartmentRooms->{'1'}->bogCellar->gardens->{'1'}->plots->{'1-1'}->wet,
      ]);
    `;
    const out = JSON.parse(execFileSync(PHP, ['-r', code], { encoding: 'utf8' }));
    for (const [orig, kept, len, named] of out.roundtrip) {
      assert.ok(len <= 8, `${orig} -> ${kept} fits varchar(8)`);
      assert.equal(named, orig, `${orig} roundtrips cleanly`);
    }
    assert.equal(out.act0.yard, 'bog_cellar');
    assert.equal(out.act1.yard, 'bog_cellar:1');
    assert.equal(out.mayApt, true);
    assert.equal(out.mayHouse, false);
    assert.equal(out.place0, 'apartment');
    assert.equal(out.place1, 'apartment:1');
    assert.equal(out.balWet, false, 'balcony garden untouched when Bog cellar tended');
    assert.equal(out.bog0Wet, true, 'Bog cellar room 0 watered');
    assert.equal(out.bog1Wet, true, 'Bog cellar room 1 watered');
  });
});
