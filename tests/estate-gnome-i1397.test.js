/**
 * I1397: a Garden Gnome in an estate's rooms and by its front door (js/garden-gnome.js, js/door-gnome.js,
 * groddle-afternoon-site src/DoorGnomes.php and Neighbours.php).
 * Run: node --test tests/estate-gnome-i1397.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SITE_DIR } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';
import { DOOR_REACH, doorGnomeSpot, doorPlace, doorPlaceState, gnomesComingHome, hallDoorsOf } from '../public/js/door-gnome.js?v=142c393d';
import { gnomePlaceFor, gnomesHere, normalizeVisitGnomes } from '../public/js/garden-gnome.js?v=d609cebf';
import { LOT_HOUSE_DOORS } from '../public/js/lot-houses.js?v=27435189';

const BLOCKS = ['GQRAM1100BLOCK1', 'GQRAM1200BLOCK1', 'GQRAM2100BLOCK1', 'GQRAM2200BLOCK1'];
const file = (tsid) => join(import.meta.dirname, '..', 'public/assets/streets', `${tsid}.json`);
const street = (tsid) => JSON.parse(readFileSync(file(tsid), 'utf8'));
const php = (code) => JSON.parse(execFileSync(PHP, ['-d', 'error_reporting=E_ALL', '-r', `
  spl_autoload_register(static function ($c) { $f = ${JSON.stringify(SITE_DIR)} . '/src/' . substr($c, strlen('Groddle\\\\Minn\\\\')) . '.php'; if (str_starts_with($c, 'Groddle\\\\Minn\\\\') && is_file($f)) { require $f; } });
  ${code}`], { encoding: 'utf8' }));

describe('by the front door', () => {
  it('every estate has clear ground on both sides of its own door, not its house\'s middle', () => {
    for (const tsid of BLOCKS) {
      const s = street(tsid);
      const doors = hallDoorsOf(s);
      assert.equal(doors.length, s.quarter.lots.length);
      for (const d of doors) {
        const l = s.quarter.lots.find((x) => x.lot === d.lot);
        assert.equal(d.x, Math.round(l.x - s.bounds.l + (LOT_HOUSE_DOORS[l.sprite][0] - 0.5) * l.w));
        for (const side of [-1, 1]) {
          const at = doorGnomeSpot(s, d.lot, d.x + side * 120);
          assert.ok(at && Math.sign(at.x - d.x) === side && Math.abs(at.x - d.x) <= DOOR_REACH, `${tsid} ${d.lot}`);
          assert.equal(at.y, d.ground);
        }
      }
    }
  });

  it('only by a door of yours, one a door', () => {
    const s = street(BLOCKS[0]);
    const d = hallDoorsOf(s)[0];
    const ask = (o) => doorPlaceState(s, { mine: [d.lot], x: d.x + 90, y: d.ground, ...o });
    assert.equal(ask({}).lot, d.lot);
    assert.equal(ask({ mine: [] }).enabled, false);
    assert.equal(ask({ taken: [d.lot] }).enabled, false);
  });
});

describe('in its rooms', () => {
  const scene = { room: 'interior', place: 'model', model: true, modelRoom: 2 };

  it('each estate is its own place; the Giant Icons, which share the rule, stay out', () => {
    assert.equal(gnomePlaceFor(scene, { inHome: true, estates: true }), 'model:2');
    assert.equal(gnomePlaceFor(scene, { inHome: true }), null);
    assert.equal(gnomePlaceFor(scene, { inHome: true, visiting: true, estates: true }), null);
    assert.equal(gnomePlaceFor({ ...scene, modelRoom: 0 }, { inHome: true, estates: true }), null);
  });

  it('a visitor sees the ones in the estate they are in', () => {
    const gnomes = normalizeVisitGnomes([1, 2].map((n) => ({ id: `g${n}`, place: `model:${n}`, x: 5, y: 6, phrases: ['hi'] })));
    const here = gnomesHere({ multiplayer: true, scene: { owner: 7, room: 'model', floor: 2 }, visit: { owner: 7, name: 'Zz', gnomes } });
    assert.deepEqual(here.list.map((g) => g.id), ['g2']);
  });

  it('comes back to the pack from an estate no longer held, and never while that is not known', () => {
    const door = { place: doorPlace(BLOCKS[0], 1116) };
    const placed = [{ place: 'model:1' }, { place: 'model:2' }, { place: 'house' }, door];
    assert.deepEqual(gnomesComingHome(placed, null), []);
    assert.deepEqual(gnomesComingHome(placed, [{ street: BLOCKS[0], lot: 1116, estate: 2 }]), [placed[0]]);
    assert.deepEqual(gnomesComingHome(placed, []), [placed[0], placed[1], door]);
  });
});

describe('the site', { skip: phpSkip }, () => {
  it('tells of a gnome by an estate\'s door, both sides of it, and of none across the lawn', () => {
    const s = street(BLOCKS[0]);
    const d = hallDoorsOf(s)[0];
    const at = (x) => php(`$g = (object) ['place' => ${JSON.stringify(doorPlace(BLOCKS[0], d.lot))}, 'x' => ${x}, 'y' => ${d.ground}, 'phrases' => []];
      echo json_encode(Groddle\\Minn\\DoorGnomes::row((object) ['systems' => (object) ['features' => (object) ['garden-gnome' => (object) ['placed' => [$g]]]]], json_decode(file_get_contents(${JSON.stringify(file(BLOCKS[0]))}), true), ${JSON.stringify(BLOCKS[0])}, ${d.lot}));`);
    for (const dx of [-DOOR_REACH, DOOR_REACH]) assert.equal(at(d.x + dx)?.x, d.x + dx);
    assert.equal(at(d.x + 700), null);
  });

  it('a visitor hears only the gnomes of an estate they may be in', () => {
    const seen = (rooms, inside) => php(`$rows = array_map(static fn ($p) => ['id' => 'g', 'place' => $p, 'phrases' => ['x']], ['street', 'house', 'model:1', 'model:2']);
      echo json_encode(array_column(Groddle\\Minn\\Neighbours::forVisitor(['gnomes' => $rows], ${inside}, false, false, ${rooms})['gnomes'], 'place'));`);
    assert.deepEqual(seen('[]', 'true'), ['street', 'house']);
    assert.deepEqual(seen('[["kind" => "model", "room" => 2], ["kind" => "apartment", "room" => 1]]', 'false'), ['street', 'model:2']);
  });
});
