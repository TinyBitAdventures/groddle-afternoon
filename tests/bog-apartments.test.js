/**
 * Bog Apartments (Froughtful Villa Apartments in Shimla Mirch, GQF0100000001; Austin 2026-12-15, #1324 / #1328).
 * Verifies the built street JSON, Froughtful Fen entrance door + sign, Bottletree apartment door decos + plates,
 * tower thumbnail look, Shimla Mirch balcony view, map parent resolution, and site /homes/ rendering.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  AMERRAN_HUDDLES_TSID,
  AMERRAN_VILLA_TSID,
  BOG_APARTMENT_BUILDINGS,
  BOG_DOOR_Z_BASE,
  BOTTLETREE_APARTMENT_DOOR,
  COCI_MUTTAH_TSID,
  COCI_VILLA_TSID,
  FROUGHTFUL_FEN_DOOR_ID,
  FROUGHTFUL_FEN_SIGN_ID,
  FROUGHTFUL_FEN_TSID,
  FROUGHTFUL_VILLA_EXIT_DOOR_ID,
  FROUGHTFUL_VILLA_SPOTS,
  FROUGHTFUL_VILLA_TSID,
  OULANKA_END_TSID,
  OULANKA_VILLA_TSID,
  bogApartmentBuildingFor,
  isBogApartmentStreet,
} from '../public/js/bog-apartments.js?v=1f5b2a60';
import { apartmentQuarterField, blockOf, isApartmentStreet, lotLabel, quarterOfStreet } from '../public/js/quarter.js?v=212c234b';
import { APARTMENT_TOWER_LOOKS, towerLook } from '../public/js/apartment-tower-look.js?v=4c83c7d6';
import { blockMapStreet, offMapStreet } from '../public/js/map-graph.js?v=4782bd97';
import { DOOR_PLATES, doorPlateDigits } from '../public/js/door-plate-art.js?v=65132bed';
import { doorSaleArt } from '../public/js/door-sign-art.js?v=4d1e9a2f';
import { furnishingsFor } from '../public/js/old-house-storage.js?v=756fec96';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));

describe('Froughtful Villa Apartments (Shimla Mirch Bog Apartments)', () => {
  it('registers as a single-street Shimla Mirch apartment quarter with 10 Bottletree doors', () => {
    assert.equal(isApartmentStreet(FROUGHTFUL_VILLA_TSID), true);
    assert.equal(isBogApartmentStreet(FROUGHTFUL_VILLA_TSID), true);
    assert.equal(isBogApartmentStreet(`L${FROUGHTFUL_VILLA_TSID.slice(1)}`), true);
    assert.equal(isBogApartmentStreet('GDOBRNDMU2V2Q34'), false);

    const q = quarterOfStreet(FROUGHTFUL_VILLA_TSID);
    assert.equal(q.name, 'Froughtful Villa Apartments');
    assert.equal(q.style, 'apartment');
    assert.equal(q.single, true);
    assert.equal(q.tower, 'froughtful');
    assert.equal(q.parent, FROUGHTFUL_FEN_TSID);
    assert.equal(q.hubId, '63');

    const field = apartmentQuarterField(FROUGHTFUL_VILLA_TSID);
    assert.equal(field.single, true);
    assert.equal(field.price, 1500);
    assert.equal(field.lots.length, 10);
    assert.deepEqual(field.lots.map((l) => l.lot), FROUGHTFUL_VILLA_SPOTS.map((s) => s.lot));
    assert.ok(field.lots.every((l) => l.sprite === BOTTLETREE_APARTMENT_DOOR.sprite));
    assert.equal(lotLabel(101, q.name), '101 Froughtful Villa Apartments');
    assert.equal(blockOf(FROUGHTFUL_VILLA_TSID)?.tsid, FROUGHTFUL_VILLA_TSID);
  });

  it('has Bottletree door For Sale art and wood-plaque digits (digitY = 20)', () => {
    assert.ok(doorSaleArt('door_asset_bottletree_apartment'));
    assert.equal(DOOR_PLATES.door_asset_bottletree_apartment.digitY, 20);
    const digits = doorPlateDigits('door_asset_bottletree_apartment', 305);
    assert.equal(digits.length, 3);
    assert.deepEqual(digits.map((d) => d.digit), ['3', '0', '5']);
  });

  it('writes GQF0100000001.json with unhidden exit door back to Froughtful Fen and layered Bottletree doors', () => {
    const villa = street(FROUGHTFUL_VILLA_TSID);
    assert.equal(villa.label, 'Froughtful Villa Apartments');
    assert.equal(villa.hubId, '63');
    assert.equal(villa.noMap, true);
    const exit = villa.doors.find((d) => d.id === FROUGHTFUL_VILLA_EXIT_DOOR_ID);
    assert.ok(exit);
    assert.equal(exit.hidden, false);
    assert.equal(exit.connect.street, FROUGHTFUL_FEN_TSID);

    const mg = villa.layers.find((l) => l.name === 'middleground');
    const doors = mg.decos.filter((d) => String(d.id || '').startsWith('apt_door_'));
    const sales = mg.decos.filter((d) => String(d.id || '').startsWith('apt_sale_'));
    const digits = mg.decos.filter((d) => String(d.id || '').startsWith('apt_digit_'));
    assert.equal(doors.length, 10);
    assert.equal(sales.length, 10);
    assert.equal(digits.length, 30);
    const maxBgZ = Math.max(...mg.decos.filter((d) => d.sprite.startsWith('room_background')).map((d) => d.z));
    const minDoorZ = Math.min(...doors.map((d) => d.z));
    const maxDigitZ = Math.max(...digits.map((d) => d.z));
    const minRugZ = Math.min(...mg.decos.filter((d) => d.sprite.startsWith('rug_')).map((d) => d.z));
    assert.ok(maxBgZ < BOG_DOOR_Z_BASE && minDoorZ >= BOG_DOOR_Z_BASE, 'doors draw in front of wall backgrounds');
    assert.ok(maxDigitZ < minRugZ, 'rugs and props draw in front of doors');
  });

  it('wires the entrance door and Shimla Mirch sign onto Froughtful Fen left Bottletree balcony', () => {
    const fen = street(FROUGHTFUL_FEN_TSID);
    const entry = (fen.doors || []).find((d) => d.id === FROUGHTFUL_FEN_DOOR_ID);
    assert.ok(entry);
    assert.equal(entry.sprite, 'door_asset_bottletree_centered');
    assert.equal(entry.x, 1222);
    assert.equal(entry.y, 397);
    assert.equal(entry.connect.street, FROUGHTFUL_VILLA_TSID);
    const mg = fen.layers.find((l) => l.name === 'middleground');
    const sign = mg.decos.find((d) => d.id === FROUGHTFUL_FEN_SIGN_ID);
    assert.ok(sign);
    assert.equal(sign.sprite, 'sign_apartment_shimla');
  });

  it('resolves on the World Map to Froughtful Fen (hub 63) and has its own Bottletree thumbnail look', () => {
    assert.deepEqual(blockMapStreet(FROUGHTFUL_VILLA_TSID), { tsid: FROUGHTFUL_FEN_TSID, hubId: '63' });
    assert.deepEqual(offMapStreet(FROUGHTFUL_VILLA_TSID), { tsid: FROUGHTFUL_FEN_TSID, hubId: '63' });
    assert.ok(APARTMENT_TOWER_LOOKS.froughtful);
    const look = towerLook('froughtful');
    assert.ok(look.boxes.some((b) => b.file === 'bottletree_body3'));
    assert.ok(look.boxes.some((b) => b.file === 'door_asset_bottletree_centered'));
  });

  it('appears on /homes/ as a 3-floor Bottletree building with Bottletree door art and no lift', { skip: !HAS_SITE || !HAS_PHP }, () => {
    const out = JSON.parse(execFileSync(PHP, ['-r', `
      foreach (["Quarter", "HomesMap", "HomesScenes", "HomesPages"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      use Groddle\\Minn\\HomesMap;
      use Groddle\\Minn\\HomesPages;
      $places = HomesMap::placesAt(${JSON.stringify(join(root, 'public'))});
      $snap = HomesMap::build($places, [], time());
      $area = null;
      foreach ($snap['areas'] as $a) { if ($a['name'] === 'Froughtful Villa Apartments') { $area = $a; break; } }
      $html = $area ? HomesPages::tower($area, false, '/') : '';
      echo json_encode(['area' => $area, 'html' => $html]);
    `]).toString());
    assert.ok(out.area, 'Froughtful Villa Apartments in HomesMap');
    assert.equal(out.area.kind, 'tower');
    assert.equal(out.area.single, true);
    assert.equal(out.area.total, 10);
    assert.deepEqual(out.area.parts.map((p) => [p.label, p.total]), [['Floor 1', 4], ['Floor 2', 1], ['Floor 3', 5]]);
    assert.ok(out.html.includes('door_asset_bottletree_apartment.webp'));
    assert.ok(!out.html.includes('homes-lift'));
    // Austin 2026-12-28: the rooms as the building has them, with no empty cells: the great room on top, 201 beside the way in, 101 apart from 102 to 104.
    const rooms = [...out.html.matchAll(/<div class="homes-room"[\s\S]*?<\/ol>/g)].map((m) => [...m[0].matchAll(/homes-door-no">(\d+)/g)].map((d) => Number(d[1])));
    assert.deepEqual(rooms, [[301, 302, 303, 304, 305], [201], [101], [102, 103, 104]]);
    assert.match(out.html, /homes-door-no">201<[\s\S]*?<p class="homes-way"><img src="\/assets\/decos\/groddle\/door_asset_bottletree_exit\.webp"[^>]*\/>Way in from Froughtful Fen<\/p>/);
    assert.equal((out.html.match(/homes-way/g) || []).length, 1);
  });
});

describe('Non-Shimla Firebog Bottletree Apartments (Chakra Phool, Jethimadh, Kalavana)', () => {
  const EXTRA = [
    {
      tsid: AMERRAN_VILLA_TSID,
      parent: AMERRAN_HUDDLES_TSID,
      name: 'Amerran Villa Apartments',
      tower: 'amerran',
      hubId: '72',
      hubName: 'Chakra Phool',
      doorId: 'door_amerran_villa',
      signId: 'sign_amerran_villa',
    },
    {
      tsid: OULANKA_VILLA_TSID,
      parent: OULANKA_END_TSID,
      name: 'Oulanka Villa Apartments',
      tower: 'oulanka',
      hubId: '71',
      hubName: 'Jethimadh',
      doorId: 'door_oulanka_villa',
      signId: 'sign_oulanka_villa',
    },
    {
      tsid: COCI_VILLA_TSID,
      parent: COCI_MUTTAH_TSID,
      name: 'Coci Villa Apartments',
      tower: 'coci',
      hubId: '99',
      hubName: 'Kalavana',
      doorId: 'door_coci_villa',
      signId: 'sign_coci_villa',
    },
  ];

  it('registers all four Bog apartment buildings in BOG_APARTMENT_BUILDINGS and quarter.js', () => {
    assert.equal(BOG_APARTMENT_BUILDINGS.length, 4);
    for (const b of EXTRA) {
      assert.equal(isApartmentStreet(b.tsid), true);
      assert.equal(isBogApartmentStreet(b.tsid), true);
      assert.equal(isBogApartmentStreet(`L${b.tsid.slice(1)}`), true);
      assert.equal(bogApartmentBuildingFor(b.tsid)?.name, b.name);

      const q = quarterOfStreet(b.tsid);
      assert.equal(q.name, b.name);
      assert.equal(q.style, 'apartment');
      assert.equal(q.single, true);
      assert.equal(q.tower, b.tower);
      assert.equal(q.parent, b.parent);
      assert.equal(q.hubId, b.hubId);

      const field = apartmentQuarterField(b.tsid);
      assert.equal(field.single, true);
      assert.equal(field.price, 1500);
      assert.equal(field.lots.length, 10);
      assert.deepEqual(field.lots.map((l) => l.lot), FROUGHTFUL_VILLA_SPOTS.map((s) => s.lot));
      assert.ok(field.lots.every((l) => l.sprite === BOTTLETREE_APARTMENT_DOOR.sprite));
      assert.equal(lotLabel(101, q.name), `101 ${b.name}`);
      assert.equal(blockOf(b.tsid)?.tsid, b.tsid);
      assert.deepEqual(furnishingsFor(q.id), ['bag_trophycase_bottletree', 'bag_cabinet_bottletree_3_3']);
    }
  });

  it('writes each villa JSON with hub tint, 10 doors, exit door, parent balcony door+sign, map link, and thumbnail', () => {
    for (const b of EXTRA) {
      const villa = street(b.tsid);
      assert.equal(villa.label, b.name);
      assert.equal(villa.hubId, b.hubId);
      assert.equal(villa.hubName, b.hubName);
      assert.equal(villa.noMap, true);
      const exit = villa.doors.find((d) => d.id === FROUGHTFUL_VILLA_EXIT_DOOR_ID);
      assert.ok(exit && exit.hidden === false && exit.connect.street === b.parent);

      const mg = villa.layers.find((l) => l.name === 'middleground');
      assert.equal(mg.decos.filter((d) => String(d.id || '').startsWith('apt_door_')).length, 10);
      assert.equal(mg.decos.filter((d) => String(d.id || '').startsWith('apt_sale_')).length, 10);
      assert.equal(mg.decos.filter((d) => String(d.id || '').startsWith('apt_digit_')).length, 30);
      assert.ok(mg.filters?.tintColor, `${b.name} has hub-matched interior tint`);

      const parent = street(b.parent);
      const entry = (parent.doors || []).find((d) => d.id === b.doorId);
      assert.ok(entry && entry.sprite === 'door_asset_bottletree_centered' && entry.connect.street === b.tsid);
      const pmg = parent.layers.find((l) => l.name === 'middleground');
      const sign = pmg.decos.find((d) => d.id === b.signId);
      assert.ok(sign && sign.sprite === 'sign_apartment_shimla');

      assert.deepEqual(blockMapStreet(b.tsid), { tsid: b.parent, hubId: b.hubId });
      assert.deepEqual(offMapStreet(b.tsid), { tsid: b.parent, hubId: b.hubId });
      assert.ok(APARTMENT_TOWER_LOOKS[b.tower]);
      const look = towerLook(b.tower);
      assert.ok(look.boxes.some((x) => x.file === 'door_asset_bottletree_centered'));
    }
  });

  it('all four Bog apartment buildings appear on /homes/ as 3-floor Bottletree buildings', { skip: !HAS_SITE || !HAS_PHP }, () => {
    const out = JSON.parse(execFileSync(PHP, ['-r', `
      foreach (["Quarter", "HomesMap", "HomesScenes", "HomesPages"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      use Groddle\\Minn\\HomesMap;
      $places = HomesMap::placesAt(${JSON.stringify(join(root, 'public'))});
      $snap = HomesMap::build($places, [], time());
      $names = [];
      foreach ($snap['areas'] as $a) {
        if (($a['single'] ?? false) === true) $names[$a['name']] = $a['total'];
      }
      echo json_encode($names);
    `]).toString());
    assert.deepEqual(out, {
      'Amerran Villa Apartments': 10,
      'Coci Villa Apartments': 10,
      'Froughtful Villa Apartments': 10,
      'Oulanka Villa Apartments': 10,
    });
  });
});
