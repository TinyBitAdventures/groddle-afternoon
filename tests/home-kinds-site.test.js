/**
 * The table of home kinds on the site (own-a-model-home, Austin 2026-12-26: "Every house needs a unique key and
 * spaces. Doing something in one house shouldn't affect the other house."): groddle-afternoon-site src/HomeKinds.php
 * reads data/home-kinds.json, written from js/home-kinds.js. For every kind and rooms first, 1, 2 and 99 each name,
 * prefix and number is that home's alone and reads back to it, as the game says it, and an unknown kind or room is
 * refused, never read as another home.
 *
 * Shared on purpose, so nothing here asks for one each: the Furniture tab (homes.decor.storage), the one House Radio, Nudgery and the
 * other skills, the best restoration count, and the Moving Box that lands in the house.
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/home-kinds-site.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { HOME_KINDS, HOME_KIND_NAMES, HOME_KIND_ROOM_BOXES, HOME_KIND_ROOM_MAX, ROOM_KINDS, homeKindRow, isRoomOf, placeOf } from '../public/js/home-kinds.js?v=c82a73fb';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const skip = (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip();
const LOAD = `define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });`;
const run = (body, input = null) => JSON.parse(execFileSync(PHP, ['-r', `${LOAD} use Groddle\\Minn\\{HomeKinds as K, Neighbours, HomeYard, HomeTending, LedgerBoxes, LedgerMath, PlaceAccess, Quarter, Economy}; $in = json_decode(stream_get_contents(STDIN), true); ${body}`], { input: JSON.stringify(input) }).toString());

/** Every home the table allows, by kind, at its first room and 1, 2 and 99. */
const HOMES = HOME_KIND_NAMES.flatMap((kind) => [...new Set([homeKindRow(kind).firstRoom, 1, 2, HOME_KIND_ROOM_MAX])].filter((n) => isRoomOf(kind, n)).map((room) => ({ kind, room })));
const ROOMED = HOMES.filter((h) => ROOM_KINDS.includes(h.kind));
const unique = (list, what) => assert.equal(new Set(list).size, list.length, `${what}: ${list.join(' ')}`);

describe('every home has its own names on the site (HomeKinds.php)', { skip }, () => {
  it('has the game\'s rows', () => {
    const r = run('echo json_encode([K::rows(), K::roomMax(), K::roomKinds(), K::savedRooms()]);');
    assert.deepEqual(r[0], JSON.parse(JSON.stringify(HOME_KINDS)));
    assert.equal(r[1], HOME_KIND_ROOM_MAX);
    assert.deepEqual(r[2], ROOM_KINDS);
    assert.deepEqual(r[3], { apartment: 'apartmentRooms', treehouse: 'treehouseRooms', model: 'modelRooms', lot: 'lotRooms' });
  });

  it('place names: the game\'s, one a home, and back', () => {
    const r = run('echo json_encode(array_map(fn ($h) => [Neighbours::placeName($h["kind"], $h["room"]), Neighbours::placeParts(Neighbours::placeName($h["kind"], $h["room"]))], $in));', HOMES);
    assert.deepEqual(r.map((x) => x[0]), HOMES.map((h) => placeOf(h.kind, h.room)));
    assert.deepEqual(r.map((x) => x[1]), HOMES);
    unique(r.map((x) => x[0]), 'places');
    for (const [p] of r) assert.ok(p.length <= 16, p);
  });

  it('the save\'s slice, the world\'s key, what names a thing in it', () => {
    const slices = Object.fromEntries([['decor', { at: 'house:0' }], ['apartment', { at: 'apartment:0' }], ['treehouse', { at: 'treehouse:0' }],
      ...ROOM_KINDS.map((k) => [HOME_KINDS[k].savedRooms, Object.fromEntries([1, 2, 99].map((n) => [n, { at: `${k}:${n}` }]))])]);
    const r = run('$s = json_decode(json_encode($in[1])); echo json_encode(array_map(fn ($h) => [Neighbours::savedRoom($s, $h["kind"], $h["room"])?->at, K::scene($h["kind"], $h["room"]), K::things($h["kind"], $h["room"]), K::ofThing(K::things($h["kind"], $h["room"]) . "a3")], $in[0]));', [HOMES, slices]);
    assert.deepEqual(r.map((x) => x[0]), HOMES.map((h) => `${h.kind}:${h.room}`));
    assert.deepEqual(r.map((x) => x[1]), HOMES.map((h) => HOME_KINDS[h.kind].scene + (h.room ? `_${h.room}` : '')));
    unique(r.map((x) => x[1]), 'scenes');
    unique(r.map((x) => x[2]), 'prefixes');
    assert.deepEqual(r.map((x) => x[3]), HOMES);
  });

  it('animals, trees and Patches (HomeYard): each home\'s own, an id fits the table', () => {
    const r = run(`echo json_encode(array_map(function ($h) { $p = Neighbours::placeName($h['kind'], $h['room']); $id = HomeYard::prefixOf($p) . 'patch_dark:99'; return [$p, HomeYard::tsidOf($p), HomeYard::placeOf($id), HomeYard::bare($id), HomeYard::validId('tree', $id), HomeYard::validId('animal', HomeYard::prefixOf($p) . 'a3'), HomeYard::validId('rock', HomeYard::prefixOf($p) . 'rock:1')]; }, $in));`, ROOMED);
    for (const [place, tsid, at, bare, tree, animal, rock] of r) assert.deepEqual([at, bare, tree, animal, rock], [place, 'patch_dark:99', true, true, true], `${place} ${tsid}`); // a rock in any place since #1851
    unique(r.map((x) => x[1]), 'worlds');
    assert.deepEqual(run('echo json_encode([HomeYard::prefixOf("yard"), HomeYard::tsidOf("yard"), HomeYard::placeOf("b:a3")]);'), ['b:', 'RH_HOME_INT', 'yard']);
  });

  it('gardens (HomeTending): kept in 8 letters, one a yard, and back; tended with that very home\'s key', () => {
    const yards = ['back', ...ROOMED.flatMap((h) => Object.keys(HOME_KINDS[h.kind].yards).map((y) => y + (h.room ? `:${h.room}` : '')))];
    const r = run(`echo json_encode(array_map(fn ($y) => [HomeTending::yardKept($y), HomeTending::yardNamed(HomeTending::yardKept($y)), Neighbours::yardPlace($y), HomeTending::act(['yard' => $y, 'garden' => 'g1', 'plot' => '1-1', 'act' => 'water'])['yard'] ?? null], $in));`, yards);
    assert.deepEqual(r.map((x) => x[1]), yards);
    assert.deepEqual(r.map((x) => x[3]), yards);
    unique(r.map((x) => x[0]), 'kept yards');
    for (const [kept] of r) assert.ok(kept.length <= 8, kept);
    const place = Object.fromEntries(yards.map((y, i) => [y, r[i][2]]));
    assert.deepEqual([place.back, place.balcony, place['balcony:1'], place['bog_cellar:2'], place['tree:99'], place['model:1'], place['model:99'], place['lot:1'], place['lot:99']], ['house', 'apartment', 'apartment:1', 'apartment:2', 'treehouse:99', 'model:1', 'model:99', 'lot:1', 'lot:99']);
  });

  it('cabinets (LedgerBoxes): each home\'s numbers apart, opened with that very home\'s key', () => {
    const r = run(`echo json_encode(array_map(function ($h) { $u = K::boxOf($h['kind'], $h['room'], 5); $end = K::boxOf($h['kind'], $h['room'], 999999); return [$u, K::readBox($u), K::readBox($end), LedgerBoxes::keyPlace($u), LedgerBoxes::keyPlace($end)]; }, $in));`, ROOMED);
    r.forEach(([uid, at, end, key, keyEnd], i) => {
      const h = ROOMED[i];
      assert.equal(uid, HOME_KINDS[h.kind].boxes + h.room * HOME_KIND_ROOM_BOXES + 5);
      assert.deepEqual([at, end], [{ ...h, id: 5 }, { ...h, id: 999999 }]);
      assert.deepEqual([key, keyEnd], [placeOf(h.kind, h.room), placeOf(h.kind, h.room)]);
    });
    unique(r.map((x) => x[0]), 'cabinets');
    assert.deepEqual(run('echo json_encode([LedgerBoxes::keyPlace(5), LedgerBoxes::keyPlace(1000005), LedgerBoxes::keyPlace(9999999)]);'), ['house', 'house', 'house'], 'the house\'s and the Tower\'s as they were');
  });

  it('the slot it takes, what giving it up brings back, what words call it', () => {
    assert.deepEqual(run('echo json_encode(array_map(fn ($k) => [K::slotOf($k), Quarter::sellBack(200000, $k), K::noun($k)], ["lot", "apartment", "treehouse", "model"]));'),
      [['lot', 160000, 'Quarter lot'], ['apartment', 160000, 'apartment'], ['treehouse', 160000, 'treehouse'], ['lot', 100000, 'estate']]);
  });

  it('an unknown kind, a bare "model" and a room there is not are refused, never another home', () => {
    const none = [['castle', 0], ['castle', 1], ['model', 0], ['model', -1], ['model', 100], ['apartment', 100], ['house', 1], ['', 0], ['lot', 0]];
    const r = run('echo json_encode(array_map(fn ($h) => [K::placeOf(...$h), K::scene(...$h), K::things(...$h), K::boxOf($h[0], $h[1], 5), Neighbours::savedRoom(json_decode(\'{"model":{"x":1},"modelRooms":{"0":{"x":1},"100":{"x":1}},"":{"x":1},"lot":{"x":1},"castleRooms":{"1":{"x":1}}}\'), ...$h)], $in));', none);
    for (const x of r) assert.deepEqual(x, ['', null, null, 0, null]);
    for (const p of ['model', 'model:0', 'model:01', 'model:100', 'model:1\n', 'castle', 'castle:1', 'house:1', 'lot', '', null, 7, ['model:1']]) {
      assert.equal(run('echo json_encode(Neighbours::placeParts($in));', p), null, JSON.stringify(p));
    }
    assert.deepEqual(run('echo json_encode(array_map(fn ($u) => [K::readBox($u)["kind"], LedgerBoxes::keyPlace($u), LedgerBoxes::cabinetRow(json_decode(\'{"systems":{"features":{"homes":{"treehouse":{"placed":[{"id":5}]},"treehouseRooms":{"99":{"placed":[{"id":5}]}}}}}}\'), $u), LedgerBoxes::boxRow(null, $u)], $in));', [300000005, 400000005, 500000005]), Array(3).fill(['', '', null, null]), 'nor a number past every home\'s');
    assert.deepEqual(run('echo json_encode(array_map(fn ($y) => [HomeTending::act(["yard" => $y, "garden" => "g1", "plot" => "1-1", "act" => "water"]), Neighbours::yardPlace($y), HomeTending::mayTend($y, true, true)], $in));', ['castle', 'castle:1', 'attic:2']), Array(3).fill([null, '', false]));
    assert.deepEqual(run('echo json_encode(array_map(fn ($y) => HomeTending::act(["yard" => $y, "garden" => "g1", "plot" => "1-1", "act" => "water"]), $in));', ['model', 'model:0', 'model:100', 7]), [null, null, null, null]);
    assert.equal(run('echo json_encode(HomeTending::act(["garden" => "g1", "plot" => "1-1", "act" => "water"])["yard"]);'), 'street', 'none named is the street, as ever');
    assert.deepEqual(run('echo json_encode(array_map(fn ($i) => [HomeYard::placeOf($i), HomeYard::validId("animal", $i)], $in));', ['m:a3', 'm0:a3', 'm100:a3', 'x1:a3', 'b1:a3']), Array(5).fill(['street', false]));
    assert.deepEqual(run('echo json_encode([Quarter::roomFor([], "castle"), Quarter::sellBack(100, "castle"), K::slotOf("castle")]);'), [null, null, '']);
  });

  it('the census counts every home\'s furniture (LedgerMath)', () => {
    const chair = { id: 1, classTsid: 'furniture_chair', slot: 'floor', x: 300, y: 620 };
    const count = (homes) => run('echo json_encode(array_sum(LedgerMath::holdings(["playerState" => json_encode(["inventory" => new stdClass, "player" => ["currants" => 0], "systems" => ["features" => ["homes" => $in]]])], Economy::shared())["items"]));', homes);
    const one = count({ decor: { placed: [chair] } });
    assert.ok(one > 0);
    for (const h of ROOMED) {
      const r = HOME_KINDS[h.kind];
      assert.equal(count(h.room ? { [r.savedRooms]: { [h.room]: { placed: [chair] } } } : { [r.saved]: { placed: [chair] } }), one, placeOf(h.kind, h.room));
    }
    const all = { decor: { placed: [chair] }, apartment: { placed: [chair] }, treehouse: { placed: [chair] }, ...Object.fromEntries(ROOM_KINDS.map((k) => [HOME_KINDS[k].savedRooms, { 1: { placed: [chair] }, 2: { placed: [chair] } }])) };
    assert.equal(count(all), 11 * one);
  });
});
