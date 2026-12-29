/**
 * Every home its own room, the site's half (#1746, #1747, Austin 2026-12-23): each apartment and each treehouse a
 * player holds is a room of its own. groddle-afternoon-site: src/Quarter.php (the `room` column, its numbers and
 * their migration), src/Neighbours.php (place names, the visit's `rooms`, `apartmentRooms`, `treehouseRooms`),
 * src/PlaceAccess.php (a door setting each), src/HomeRooms.php (a save from an older tab keeps the stored rooms),
 * src/LedgerBoxes.php (cabinet uids), src/LedgerMath.php (the census), src/HomeYard.php and src/HomeTending.php (the
 * animals and gardens of a further room), src/ApartmentFixtures.php.
 *
 * The rules run through php -r; the routes on a throwaway MariaDB database (made-up streets and players, dropped at
 * the end).
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/home-rooms-site-r99.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const skipSite = (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip();
const LOAD = `define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });`;
const run = (body) => JSON.parse(execFileSync(PHP, ['-r', `${LOAD} use Groddle\\Minn\\{Quarter, Neighbours, PlaceAccess, HomeRooms, LedgerBoxes, LedgerMath, Economy, HomeYard, HomeTending, ApartmentFixtures, Ledger}; ${body}`]).toString());
/** A value as PHP reads it from JSON: arrays, or objects with `obj`. */
const php = (value, obj = false) => `json_decode(base64_decode('${Buffer.from(JSON.stringify(value)).toString('base64')}'), ${obj ? 'false' : 'true'})`;

describe('room numbers (Quarter.php)', { skip: skipSite }, () => {
  const row = (user_id, kind, street, lot, claimed_at, room = 0) => ({ user_id, kind, street, lot, claimed_at, room });

  it('homes held before are numbered per player and kind in the order they were bought; extra lots get 1, 2...', () => {
    const rows = [
      row(7, 'apartment', 'GB', 10, '2026-12-02 00:00:00'), row(7, 'apartment', 'GA', 20, '2026-12-01 00:00:00'),
      row(7, 'apartment', 'GA', 15, '2026-12-02 00:00:00'), row(7, 'treehouse', 'GT', 5, '2026-12-03 00:00:00'),
      row(7, 'lot', 'GQ', 1, '2026-12-01 00:00:00'), row(7, 'lot', 'GQ', 2, '2026-12-02 00:00:00'),
      row(8, 'treehouse', 'GT', 6, '2026-12-01 00:00:00'), row(8, 'treehouse', 'GT', 7, '2026-12-01 00:00:00'),
    ];
    const plan = run(`echo json_encode(Quarter::roomPlan(${php(rows)}));`);
    assert.deepEqual(plan, [{ street: 'GA', lot: 15, room: 1 }, { street: 'GB', lot: 10, room: 2 }, { street: 'GQ', lot: 2, room: 1 }, { street: 'GT', lot: 7, room: 1 }]);
    const after = rows.map((r) => ({ ...r, room: plan.find((p) => p.street === r.street && p.lot === r.lot)?.room ?? r.room }));
    assert.deepEqual(run(`echo json_encode(Quarter::roomPlan(${php(after)}));`), [], 'a second run changes nothing');
    const gap = [row(7, 'apartment', 'GA', 1, '2026-12-05 00:00:00', 0), row(7, 'apartment', 'GA', 2, '2026-12-01 00:00:00', 2)];
    assert.deepEqual(run(`echo json_encode(Quarter::roomPlan(${php(gap)}));`), [], 'numbers of their own already: left alone');
  });

  it('a claim takes the smallest number free of its kind', () => {
    const rows = [{ kind: 'apartment', room: 0 }, { kind: 'apartment', room: 2 }, { kind: 'treehouse', room: 1 }, { kind: 'lot', room: 0 }];
    assert.deepEqual(run(`$r = ${php(rows)}; echo json_encode([Quarter::roomFor($r, 'apartment'), Quarter::roomFor($r, 'treehouse'), Quarter::roomFor($r, 'lot'), Quarter::roomFor([], 'apartment')]);`), [1, 0, 1, 0]);
    assert.equal(run(`echo json_encode(Quarter::roomFor(array_map(fn ($n) => ['kind' => 'treehouse', 'room' => $n], range(0, 99)), 'treehouse'));`), null);
  });
});

describe('place names and doors (Neighbours.php, PlaceAccess.php)', { skip: skipSite }, () => {
  it('reads and writes the names, the kind alone for the first', () => {
    const names = ['house', 'apartment', 'treehouse', 'apartment:1', 'treehouse:99', 'apartment:0', 'apartment:01', 'treehouse:100', 'house:1', 'apartment:1\n', 'apartment:', '', 7, null];
    assert.deepEqual(run(`echo json_encode(array_map(fn ($p) => Neighbours::placeParts($p), ${php(names)}));`), [
      { kind: 'house', room: 0 }, { kind: 'apartment', room: 0 }, { kind: 'treehouse', room: 0 }, { kind: 'apartment', room: 1 }, { kind: 'treehouse', room: 99 },
      null, null, null, null, null, null, null, null, null,
    ]);
    assert.deepEqual(run(`echo json_encode([Neighbours::placeName('apartment', 0), Neighbours::placeName('treehouse', 2)]);`), ['apartment', 'treehouse:2']);
  });

  it('what a player reads names the kind only', () => {
    const t = run(`echo json_encode([PlaceAccess::changedText('apartment:1', 'locked'), PlaceAccess::changedText('apartment', 'locked'), PlaceAccess::lockedText('treehouse:2'), PlaceAccess::lockedText('treehouse')]);`);
    assert.equal(t[0], t[1]);
    assert.equal(t[2], t[3]);
    for (const s of t) assert.doesNotMatch(s, /[\d:\u2013\u2014]/);
  });

  it('roomsFor: a key opens its own room (I772); a let-in only the one place it names; open and locked per door', () => {
    const held = [{ at: 'apartment:1', kind: 'apartment', room: 1, street: 'GA', lot: 1, showName: true }, { at: 'apartment:2', kind: 'apartment', room: 2, street: 'GA', lot: 2, showName: false }, { at: 'treehouse:1', kind: 'treehouse', room: 1, street: 'GT', lot: 3, style: 'gf02', showName: true }];
    const at = (access, keys, letIn) => run(`echo json_encode(array_column(Neighbours::roomsFor(${php(held)}, ${php(access)}, ${php(keys)}, ${letIn}), 'at'));`);
    assert.deepEqual(at({}, [], 'null'), []);
    assert.deepEqual(at({}, ['apartment', 'apartment:2'], 'null'), ['apartment:2']);
    assert.deepEqual(at({}, ['house', 'treehouse:1'], 'null'), ['treehouse:1']);
    assert.deepEqual(at({}, [], "'apartment:2'"), ['apartment:2']);
    assert.deepEqual(at({}, [], "'apartment'"), [], 'a let-in at the first apartment is none at another');
    assert.deepEqual(at({ 'apartment:1': 'open', 'apartment:2': 'locked' }, [], "'apartment:2'"), ['apartment:1']);
    const shown = run(`echo json_encode(Neighbours::accessShown(${php({ house: 'knock', apartment: 'knock', treehouse: 'knock', 'apartment:1': 'locked', 'apartment:2': 'locked', 'treehouse:1': 'knock' })}, ${php(held)}, []));`);
    assert.deepEqual(Object.keys(shown), ['house', 'apartment', 'treehouse', 'apartment:1', 'treehouse:1'], 'a hidden home\'s door is not told');
  });

  it('forVisitor sends no further room unless it is named, and nothing says there is one', () => {
    const homes = { apartment: { placed: [{ id: 1 }] }, apartmentRooms: { 1: { placed: [{ id: 2 }] }, 2: { placed: [{ id: 3 }] } }, treehouseRooms: { 1: { placed: [{ id: 4 }] } } };
    const see = (rooms, inside = 'true, true, true') => run(`$v = ['homes' => ${php(homes, true)}]; echo json_encode(Neighbours::forVisitor($v, ${inside}, ${php(rooms)}));`);
    const none = see([]);
    for (const k of ['apartmentRooms', 'treehouseRooms']) assert.equal(k in none.homes, false, k);
    assert.equal('rooms' in none, false);
    const plain = run(`$v = ['homes' => ${php({ apartment: homes.apartment }, true)}]; echo json_encode(Neighbours::forVisitor($v, true, true, true));`);
    assert.deepEqual(none, plain, 'the same answer as from an owner with one of each');
    const one = [{ at: 'apartment:2', kind: 'apartment', room: 2, street: 'GA', lot: 2 }];
    const some = see(one, 'false, false, false');
    assert.deepEqual(some.homes, { apartmentRooms: { 2: { placed: [{ id: 3 }] } } });
    assert.deepEqual(some.rooms, one);
    assert.equal(some.insideApartment, false);
  });
});

describe('cabinet uids and the census (LedgerBoxes.php, LedgerMath.php, ApartmentFixtures.php)', { skip: skipSite }, () => {
  it('uids go there and back, room 0 as it was', () => {
    const r = run(`$o = []; foreach ([0, 1, 7, 99] as $n) { $o[] = [LedgerBoxes::apartmentUid(5, $n), LedgerBoxes::place(LedgerBoxes::apartmentUid(5, $n)), LedgerBoxes::treehouseUid(999999, $n), LedgerBoxes::place(LedgerBoxes::treehouseUid(999999, $n)), LedgerBoxes::keyPlace(LedgerBoxes::apartmentUid(5, $n)), LedgerBoxes::keyPlace(LedgerBoxes::treehouseUid(5, $n))]; } echo json_encode($o);`);
    assert.deepEqual(r.map((x) => x[0]), [100000005, 101000005, 107000005, 199000005]);
    assert.deepEqual(r[0][1], { tower: null, apartment: true, id: 5 });
    assert.deepEqual(r[1][1], { tower: null, apartment: true, id: 5, room: 1 });
    assert.deepEqual(r[0][3], { tower: null, apartment: false, treehouse: true, id: 999999 });
    assert.deepEqual(r[3][3], { tower: null, apartment: false, treehouse: true, id: 999999, room: 99 });
    assert.deepEqual(r.map((x) => x.slice(4)), [['apartment', 'treehouse'], ['apartment:1', 'treehouse:1'], ['apartment:7', 'treehouse:7'], ['apartment:99', 'treehouse:99']]);
  });

  it('a uid finds its own room\'s cabinet', () => {
    const cab = (classTsid) => ({ placed: [{ id: 5, classTsid }] });
    const state = { systems: { features: { homes: { apartment: cab('bag_cabinet_crap_2_3'), apartmentRooms: { 1: cab('bag_furniture_smallcabinet') }, treehouseRooms: { 2: cab('bag_cabinet_treehouse_3_3') } } } } };
    const r = run(`$s = ${php(state, true)}; echo json_encode(array_map(fn ($u) => LedgerBoxes::cabinetRow($s, $u)?->classTsid, [100000005, 101000005, 102000005, 200000005, 202000005]));`);
    assert.deepEqual(r, ['bag_cabinet_crap_2_3', 'bag_furniture_smallcabinet', null, null, 'bag_cabinet_treehouse_3_3']);
  });

  it('furniture in any room counts once, wherever it stands', () => {
    const chair = { id: 1, classTsid: 'furniture_chair', slot: 'floor', x: 300, y: 620 };
    const count = (homes) => run(`echo json_encode(LedgerMath::holdings(${php({ playerState: JSON.stringify({ inventory: {}, player: { currants: 0 }, systems: { features: { homes: { decor: { placed: [], storage: {} }, ...homes } } } }) })}, Economy::shared()));`).items;
    const one = run(`echo json_encode(LedgerMath::holdings(${php({ playerState: JSON.stringify({ inventory: {}, player: { currants: 0 }, systems: { features: { homes: { decor: { placed: [], storage: { furniture_chair: 1 } } } } } }) })}, Economy::shared()));`).items;
    assert.ok(Object.keys(one).length > 0);
    assert.deepEqual(count({ apartmentRooms: { 1: { placed: [chair] } } }), one);
    assert.deepEqual(count({ treehouseRooms: { 2: { placed: [chair] } } }), one);
    const three = count({ apartment: { placed: [chair] }, apartmentRooms: { 1: { placed: [chair] }, 2: { placed: [chair] } } });
    assert.deepEqual(Object.values(three), Object.values(one).map((n) => 3 * n));
  });

  it('cleans every apartment\'s fixtures, and changes nothing that is clean', () => {
    const entries = (rooms) => ({ playerState: JSON.stringify({ systems: { features: { homes: { apartment: { placed: [] }, apartmentRooms: rooms } } } }) });
    const r = run(`$a = ${php(entries({ 1: { placed: [], bogFixtures: 'nonsense' }, 2: { placed: [] } }))}; $b = ${php(entries({ 1: { placed: [] } }))}; echo json_encode([ApartmentFixtures::cleanSave($a), ApartmentFixtures::cleanSave($b) === $b]);`);
    assert.deepEqual(JSON.parse(r[0].playerState).systems.features.homes.apartmentRooms, { 1: { placed: [] }, 2: { placed: [] } });
    assert.equal(r[1], true);
  });
});

describe('a save from an older tab keeps the stored rooms (HomeRooms.php)', { skip: skipSite }, () => {
  const state = (homes) => JSON.stringify({ inventory: {}, systems: { features: { homes } } });
  const stored = (homes) => JSON.stringify({ kind: 'groddle-multiplayer', format: 1, entries: { playerState: state(homes) } });
  const carry = (raw, was) => run(`echo json_encode(HomeRooms::carry(['playerState' => ${php(raw)}, 'x' => 'y'], ${was === null ? "''" : php(was)}));`);
  const rooms = (out) => { const h = JSON.parse(out.playerState).systems.features.homes; return { a: h.apartmentRooms, t: h.treehouseRooms }; };
  const kept = { apartmentRooms: { 1: { placed: [{ id: 3 }] } }, treehouseRooms: { 2: { placed: [{ id: 4 }] } } };

  it('neither key sent: both go on; the save is otherwise what came', () => {
    const out = carry(state({ apartment: { placed: [] } }), stored(kept));
    assert.deepEqual(rooms(out), { a: kept.apartmentRooms, t: kept.treehouseRooms });
    assert.deepEqual(JSON.parse(out.playerState).systems.features.homes.apartment, { placed: [] });
    assert.equal(out.x, 'y');
  });

  it('one key missing: that one goes on; {} is an emptied room, not an older tab', () => {
    assert.deepEqual(rooms(carry(state({ apartmentRooms: {} }), stored(kept))), { a: {}, t: kept.treehouseRooms });
    const both = state({ apartmentRooms: {}, treehouseRooms: {} });
    assert.equal(carry(both, stored(kept)).playerState, both);
    const next = state({ apartmentRooms: { 1: { placed: [] } }, treehouseRooms: {} });
    assert.equal(carry(next, stored(kept)).playerState, next, 'the new save\'s rooms are its own');
  });

  it('no such rooms anywhere: byte for byte what came', () => {
    const odd = '{ "inventory": {},  "systems":{"features":{"homes":{"apartment":{"x":1.0}}}}}';
    assert.equal(carry(odd, stored({ apartment: { placed: [] } })).playerState, odd);
    assert.equal(carry(odd, stored({ apartmentRooms: {}, treehouseRooms: {} })).playerState, odd);
    assert.equal(carry(odd, null).playerState, odd);
  });

  it('bad shapes: a key that is no object is as if not sent; a bad number is dropped, a bad room is the stored one', () => {
    assert.deepEqual(rooms(carry(state({ apartmentRooms: [], treehouseRooms: null }), stored(kept))), { a: kept.apartmentRooms, t: kept.treehouseRooms });
    assert.deepEqual(rooms(carry(state({ apartmentRooms: { 0: {}, '01': {}, 100: {}, x: {}, 1: 'no', 2: { placed: [] } }, treehouseRooms: { 1: 5 } }), stored(kept))), { a: { 1: kept.apartmentRooms[1], 2: { placed: [] } }, t: {} });
    assert.deepEqual(rooms(carry(state({ apartmentRooms: 'x' }), null)), { a: undefined, t: undefined });
  });
});

describe('the animals and gardens of a further room (HomeYard.php, HomeTending.php)', { skip: skipSite }, () => {
  it('ids, prefixes and the world\'s key', () => {
    const r = run(`echo json_encode([array_map(fn ($p) => [HomeYard::prefixOf($p), HomeYard::tsidOf($p)], ['treehouse', 'treehouse:1', 'apartment:12', 'yard:1', 'street']), array_map(fn ($i) => [HomeYard::placeOf($i), HomeYard::bare($i), HomeYard::validId('animal', $i)], ['t1:a3', 'p12:a4', 't0:a3', 't1:t:a3', 'a3']), HomeYard::validId('plot', 't1:patch:0'), HomeYard::validId('plot', 'p1:patch:0')]);`);
    assert.deepEqual(r[0], [['t:', 'RH_HOME_TREE'], ['t1:', 'RH_HOME_TREE_1'], ['p12:', 'RH_HOME_APT_12'], [null, null], [null, null]]);
    assert.deepEqual(r[1], [['treehouse:1', 'a3', true], ['apartment:12', 'a4', true], ['street', 't0:a3', false], ['treehouse:1', 't:a3', false], ['street', 'a3', true]]);
    assert.deepEqual([r[2], r[3]], [true, true], 'a treehouse\'s Patch is a place\'s thing (#1820), and an apartment\'s (W148)');
  });

  it('a garden\'s yard: by its name outside, short in the table', () => {
    const r = run(`echo json_encode(array_map(fn ($y) => [HomeTending::yardKept($y), HomeTending::yardNamed(HomeTending::yardKept($y))], ['street', 'back', 'balcony', 'tree', 'balcony:1', 'tree:99']));`);
    assert.deepEqual(r, [['street', 'street'], ['back', 'back'], ['balcony', 'balcony'], ['tree', 'tree'], ['p1', 'balcony:1'], ['t99', 'tree:99']]);
  });
});

// —— The routes on a throwaway database ——
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipSite
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');


const APT_FLOOR = 'GAPTTEST000FLR1';
const TREE_BLOCK = 'GTRDW1100BLOCK1';
const STREETS = {
  [APT_FLOOR]: { label: 'Test Towers, floor 1', quarter: { style: 'apartment', price: 1500, lots: [110, 120, 130, 140].map((lot, i) => ({ lot, x: 100 + 100 * i, y: 0, sprite: 'door' })) } },
  [TREE_BLOCK]: { label: 'Doon Way Treehouses, 1100 block', quarter: { style: 'treehouse', price: 2000, lots: [1105, 1115, 1125].map((lot, i) => ({ lot, x: 100 + 300 * i, y: 0, sprite: 'door_asset_treehouse_01', style: `gf0${i + 1}` })) } },
};

/**
 * Ada (7) held two apartments and two treehouses before rooms were numbered; Bo (8) is a stranger, Cy (9) holds her
 * house key, Di (10) her apartment key, Eve (11) a let-in. Fy (12) has one apartment. The players are made up.
 */
const FIXTURE = String.raw`<?php
declare(strict_types=1);
[, $engine, $extension, $public, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('t', 48));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\Characters;
use Groddle\Minn\Economy;
use Groddle\Minn\HomeTending;
use Groddle\Minn\HomeYard;
use Groddle\Minn\PlaceAccess;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerBoxes;
use Groddle\Minn\LedgerStarter;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Neighbours;
use Groddle\Minn\Quarter;
use Groddle\Minn\RealtimeTicket;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
const APT_FLOOR = '${APT_FLOOR}';
const TREE_BLOCK = '${TREE_BLOCK}';
const PLAYERS = [7 => 'Zz Ada', 8 => 'Zz Bo', 9 => 'Zz Cy', 10 => 'Zz Di', 11 => 'Zz Eve', 12 => 'Zz Fy'];

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_rooms_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE ` + '`{$name}`' + String.raw`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $cab = static fn (int $id, string $what, int $n): array => ['placed' => [['id' => $id, 'classTsid' => 'bag_furniture_cabinet', 'slot' => 'floor', 'x' => 200, 'y' => 0, 'contents' => [['classTsid' => $what, 'count' => $n]]]]];
    $garden = static fn (): array => ['gardens' => ['g1' => ['plots' => ['1-1' => ['state' => 'clean', 'wet' => false]]]]];
    $chicken = ['features' => ['animal-husbandry' => ['animals' => [['id' => 'a1', 'classId' => 'npc_chicken', 'x' => 400, 'state' => (object) []]]]]];
    $world = ['streets' => ['RH_HOME_TREE_1' => $chicken]];
    $adaHomes = ['decor' => ['placed' => []], 'apartment' => $cab(5, 'apple', 3), 'treehouse' => $cab(6, 'plum', 3), 'apartmentRooms' => ['1' => $cab(5, 'cherry', 3) + ['balcony' => $garden()], '2' => $cab(5, 'lime', 3) + ['balcony' => $garden()]], 'treehouseRooms' => ['1' => $cab(6, 'lemon', 3)]];
    $stateOf = static fn (array $homes, array $world = []): array => ['inventory' => (object) [], 'player' => ['currants' => 100000, 'level' => 30], 'systems' => ['home' => ['owned' => true, 'style' => 'meadow'], 'features' => ['homes' => (object) $homes]]] + ($world === [] ? [] : ['world' => $world]);
    foreach (PLAYERS as $id => $char) {
        $state = $stateOf($id === 7 ? $adaHomes : ($id === 12 ? ['decor' => ['placed' => []], 'apartment' => $cab(5, 'apple', 3)] : []), $id === 7 ? $world : []);
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $at($now - 86400)]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $now): void {
        foreach (array_keys(PLAYERS) as $id) {
            $ledger->lock($id, $now);
        }
    });
    $t = $db->table(Quarter::TABLE);
    // As live stands since extra homes came (Quarter::MIGRATED_SLOTS): several of a kind for one player.
    $db->execute("ALTER TABLE {$t} DROP INDEX user_kind, ADD KEY user_kind (user_id, kind)");
    foreach ([[APT_FLOOR, 120, 7, 'apartment', 300], [APT_FLOOR, 110, 7, 'apartment', 100], [TREE_BLOCK, 1105, 7, 'treehouse', 90], [TREE_BLOCK, 1115, 7, 'treehouse', 200], [APT_FLOOR, 140, 12, 'apartment', 50]] as [$street, $lot, $id, $kind, $ago]) {
        $db->execute("INSERT INTO {$t} (street, lot, user_id, kind, claimed_at, paid) VALUES (?, ?, ?, ?, ?, 1000)", [$street, $lot, $id, $kind, $at($now - $ago)]);
    }
    $numbers = static function (int $id = 7) use ($db, $t): array {
        $o = [];
        foreach ($db->rows("SELECT kind, lot, room FROM {$t} WHERE user_id = ? ORDER BY kind, room", [$id]) as $r) {
            $o[] = [(string) $r['kind'], (int) $r['lot'], (int) $r['room']];
        }
        return $o;
    };
    $out['before'] = $numbers();
    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $get = static fn (string $path, array $query = []): Request => new Request(Method::Get, $path, $query, [], [], '', true, 'groddle.test');
    $call = static function (Request $r, Closure $work): array {
        try {
            $res = $work($r);
            return ['http' => $res->status] + (array) json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $block = static fn (int $as, string $street): array => $call($get('/groddle/v1/quarter/' . $street), fn (Request $r) => (new Quarter($seams($as, $r)))->block($r, $street));
    $signed = static function (string $route, array $body, Closure $work) use ($call): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        return $call(new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test'), $work);
    };
    $claim = static fn (string $op, string $street, int $lot, int $id = 7): array => $signed(Quarter::CLAIM, ['op' => $op, 'id' => $id, 'street' => $street, 'lot' => $lot], fn (Request $r) => (new Quarter($seams(0, $r)))->claimRoute($r));
    $release = static fn (string $op, string $street, int $lot, int $id = 7): array => $signed(Quarter::RELEASE, ['op' => $op, 'id' => $id, 'street' => $street, 'lot' => $lot], fn (Request $r) => (new Quarter($seams(0, $r)))->releaseRoute($r));
    $post = static fn (int $as, string $route, array $body, Closure $work): array => $call(new Request(Method::Post, $route, [], ['content-type' => 'application/json'], [], (string) json_encode($body), true, 'groddle.test'), $work);

    // The migration, with the column missing (nothing, and tried again), then with it.
    $db->execute("ALTER TABLE {$t} DROP COLUMN room");
    try {
        $block(7, APT_FLOOR);
    } catch (Throwable) {
    }
    $out['optionBefore'] = $site->option(Quarter::MIGRATED_ROOMS);
    $db->execute("ALTER TABLE {$t} ADD COLUMN room tinyint(3) unsigned NOT NULL DEFAULT 0");
    $out['aptBlock'] = $block(7, APT_FLOOR);
    $out['migrated'] = $numbers();
    $db->execute('INSERT INTO ' . $db->table(Quarter::UNLOCKS) . ' (user_id, tier, slots, paid, op, unlocked_at) VALUES (7, 1, 3, 25000, ?, ?)', ['deed-0000000000000001', $at($now)]);
    $db->execute('DELETE FROM ' . PREFIX . 'options WHERE option_name = ?', [Quarter::MIGRATED_ROOMS]);
    $fresh = new Site($db);
    $r0 = $get('/');
    (new Quarter(new Seams($db, $fresh, $r0, Reader::forUser(7, $caps, '', 'token-7'))))->block($r0, APT_FLOOR);
    $out['migratedTwice'] = $numbers();
    $out['oneHome'] = ['rows' => $numbers(12), 'block' => array_intersect_key($block(12, APT_FLOOR), ['mine' => 1, 'held' => 1])];

    // Doors, one each.
    $doors = static fn (int $as, ?array $body = null): array => $body === null
        ? $call($get('/groddle/v1/homes/access'), fn (Request $r) => (new PlaceAccess($seams($as, $r)))->show($r))
        : $post($as, '/groddle/v1/homes/access', $body, fn (Request $r) => (new PlaceAccess($seams($as, $r)))->change($r));
    $out['doors'] = ['ada' => $doors(7), 'fy' => $doors(12)];

    // Visits.
    Neighbours::grantKey($db, 7, 9, Neighbours::PLACE_HOUSE, true, $at($now));
    Neighbours::grantKey($db, 7, 10, Neighbours::PLACE_APARTMENT, true, $at($now));
    foreach ([[9, 'treehouse'], [9, 'treehouse:1'], [10, 'apartment:1']] as [$to, $place]) {
        Neighbours::grantKey($db, 7, $to, $place, true, $at($now)); // I772: each home its own
    }
    $proof = static fn (int $me, string $place): string => RealtimeTicket::sign(['k' => 'house_in', 'sub' => $me, 'o' => 7, 'at' => $place, 'iat' => time(), 'exp' => time() + 300], GRODDLE_REALTIME_SECRET);
    $visit = static function (int $as, array $q = [], int $owner = 7) use ($get, $seams): array {
        $h = $get('/groddle/v1/homes/' . $owner, $q);
        $v = json_decode((new Neighbours($seams($as, $h)))->home($h, (string) $owner)->body, true);
        unset($v['pass']);
        return $v;
    };
    $yard = static fn (int $as, string $place, array $q = []): array => $call($get('/groddle/v1/homes/7/yard', ['place' => $place] + $q), fn (Request $r) => (new HomeYard($seams($as, $r)))->view($r, '7'));
    $cabinet = static function (int $as, int $uid) use ($get, $seams, $call): array {
        return $call($get('/groddle/v1/homes/7/cabinets/' . $uid), fn (Request $r) => (new LedgerBoxes($seams($as, $r)))->cabinetRoute($r, '7', (string) $uid));
    };
    $out['visits'] = ['owner' => $visit(7), 'stranger' => $visit(8), 'houseKey' => $visit(9), 'aptKey' => $visit(10), 'letIn' => $visit(11, ['in' => $proof(11, 'apartment:1')]), 'letInFirst' => $visit(11, ['in' => $proof(11, 'apartment')]), 'fy' => $visit(8, [], 12)];
    $out['yards'] = ['houseKey' => $yard(9, 'treehouse:1'), 'stranger' => $yard(8, 'treehouse:1'), 'unheld' => $yard(9, 'treehouse:7'), 'letIn' => $yard(11, 'treehouse:1', ['in' => $proof(11, 'treehouse:1')]), 'letInFirst' => $yard(11, 'treehouse:1', ['in' => $proof(11, 'treehouse')])];
    // The second apartment's balcony garden: the apartment's key waters it.
    $tend = static fn (int $as, string $yard): array => $post($as, '/groddle/v1/homes/7/tend', ['acts' => [['yard' => $yard, 'garden' => 'g1', 'plot' => '1-1', 'act' => 'water']]], fn (Request $r) => (new HomeTending($seams($as, $r)))->tend($r, '7'));
    $out['tend'] = ['aptKey' => $tend(10, 'balcony:1'), 'houseKey' => $tend(9, 'balcony:1'), 'unheld' => $tend(10, 'balcony:2'), 'bad' => $tend(10, 'balcony:0')];
    $out['tendKept'] = $db->rows('SELECT yard FROM ' . $db->table(HomeTending::TABLE));
    $w = $get('/groddle/v1/homes/tending');
    $out['tendWaiting'] = $call($w, fn (Request $r) => (new HomeTending($seams(7, $r)))->waiting($r));
    $out['tendSeen'] = $visit(10)['homes']['apartmentRooms']['1']['balcony']['gardens']['g1']['plots']['1-1'] ?? null;
    $apt1 = LedgerBoxes::apartmentUid(5, 1);
    $out['cabinets'] = ['aptKey' => $cabinet(10, $apt1), 'houseKey' => $cabinet(9, $apt1), 'aptKeyFirst' => $cabinet(10, LedgerBoxes::apartmentUid(5)), 'tree' => $cabinet(9, LedgerBoxes::treehouseUid(6, 1)), 'unheld' => $cabinet(10, LedgerBoxes::apartmentUid(5, 2))];
    $out['take'] = Ledger::atomically($db, fn () => LedgerBoxes::cabinetMove($db, $ledger, Economy::shared(), LedgerStarter::table(), 'cab-00000000000000c1', 10, 7, $apt1, 'take', null, 'cherry', 1, time()));
    $out['takeStranger'] = Ledger::atomically($db, fn () => LedgerBoxes::cabinetMove($db, $ledger, Economy::shared(), LedgerStarter::table(), 'cab-00000000000000c2', 8, 7, $apt1, 'take', null, 'cherry', 1, time()));

    // The second apartment open, the first locked; then its name hidden (the look route, that very row).
    $out['setOpen'] = $doors(7, ['at' => 'apartment:1', 'access' => 'open']);
    $out['setLocked'] = $doors(7, ['at' => 'apartment', 'access' => 'locked']);
    $out['setUnheld'] = $doors(7, ['at' => 'apartment:2', 'access' => 'open']);
    $out['openVisit'] = $visit(8);
    $doors(7, ['at' => 'apartment:1', 'access' => 'locked']);
    $look = static fn (array $body): array => $post(7, '/groddle/v1/quarter/look', $body, fn (Request $r) => (new Quarter($seams(7, $r)))->look($r));
    $look(['kind' => 'apartment', 'street' => APT_FLOOR, 'lot' => 110, 'showName' => false]);
    $out['lookTree'] = $look(['kind' => 'treehouse', 'street' => TREE_BLOCK, 'lot' => 1105, 'showName' => false, 'treeStyle' => 'gf05']);
    $out['lookRows'] = array_map(static fn (array $r): array => [(int) $r['lot'], (int) $r['show_name'], (string) $r['tree_style']], $db->rows("SELECT lot, show_name, tree_style FROM {$t} WHERE user_id = 7 AND kind = 'treehouse' ORDER BY lot"));
    $out['hiddenVisit'] = $visit(8);
    $via = static fn (string $v): mixed => $visit(8, ['via' => $v])['owner']['name'] ?? null;
    $out['via'] = [$via('apartment'), $via('apartment:1'), $via('apartment:7'), $via('treehouse'), $via('treehouse:1')];

    // Claim, give up, move numbers.
    $out['claimThird'] = $claim('quarter-00000000000000a1', APT_FLOOR, 130);
    $out['claimAgain'] = $claim('quarter-00000000000000a1', APT_FLOOR, 130);
    $db->execute('UPDATE ' . $db->table(PlaceAccess::TABLE) . " SET access = 'open' WHERE user_id = 7 AND place = 'apartment:1'");
    $out['released'] = $release('quarter-00000000000000b1', APT_FLOOR, 110);
    $out['afterRelease'] = ['rows' => $numbers(), 'doors' => $doors(7)['access'], 'aptKeyStays' => Neighbours::keyIn($db, 7, 10, Neighbours::PLACE_APARTMENT), 'aptKeySees' => array_column($visit(10)['rooms'] ?? [], 'at'), 'cabinet' => $cabinet(10, $apt1)['http']];
    $out['reclaimed'] = $claim('quarter-00000000000000a2', APT_FLOOR, 110);
    $out['releaseFirst'] = $release('quarter-00000000000000b2', APT_FLOOR, 120);
    $out['noFirst'] = ['rows' => $numbers(), 'aptKey' => $visit(10), 'server' => $signed(Quarter::LOTS, [], fn (Request $r) => (new Quarter($seams(0, $r)))->lotsRoute($r))];
    $release('quarter-00000000000000b3', APT_FLOOR, 110);
    $out['keyWithOneLeft'] = Neighbours::keyIn($db, 7, 10, Neighbours::PLACE_APARTMENT);
    $release('quarter-00000000000000b4', APT_FLOOR, 130);
    $out['keyWithNone'] = Neighbours::keyIn($db, 7, 10, Neighbours::PLACE_APARTMENT);

    // An older tab's save: no apartmentRooms, no treehouseRooms.
    $saved = static fn (): array => json_decode(json_decode((string) $db->value('SELECT data FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = 7'), true)['entries']['playerState'], true);
    $write = static function (array $state) use ($db, $seams, $call): array {
        $v = (int) $db->value('SELECT version FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = 7');
        $body = json_encode(['version' => $v, 'data' => ['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]]);
        return $call(new Request(Method::Put, '/groddle/v1/save', [], ['content-type' => 'application/json'], [], (string) $body, true, 'groddle.test'), fn (Request $r) => (new MultiplayerSave($seams(7, $r)))->write($r));
    };
    $old = $saved();
    $roomsWas = ['a' => $old['systems']['features']['homes']['apartmentRooms'], 't' => $old['systems']['features']['homes']['treehouseRooms']];
    unset($old['systems']['features']['homes']['apartmentRooms'], $old['systems']['features']['homes']['treehouseRooms']);
    $out['oldTab'] = $write($old);
    $h = $saved()['systems']['features']['homes'];
    $out['oldTabKept'] = ['a' => ($h['apartmentRooms'] ?? null) === $roomsWas['a'], 't' => ($h['treehouseRooms'] ?? null) === $roomsWas['t'], 'had' => count($roomsWas['a']) + count($roomsWas['t'])];
    $old['systems']['features']['homes'] += ['apartmentRooms' => (object) [], 'treehouseRooms' => (object) []];
    $out['newTab'] = $write($old);
    $h = $saved()['systems']['features']['homes'];
    $out['newTabKept'] = [$h['apartmentRooms'] ?? null, $h['treehouseRooms'] ?? null];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS ` + '`{$name}`' + String.raw`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
`;

describe('the routes with several homes (a throwaway database)', { skip: skipDb }, () => {
  let r;
  let dir;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'groddle-rooms-'));
    mkdirSync(join(dir, 'public/assets/streets'), { recursive: true });
    for (const [tsid, street] of Object.entries(STREETS)) writeFileSync(join(dir, `public/assets/streets/${tsid}.json`), JSON.stringify({ tsid, ...street }));
    writeFileSync(join(dir, 'fixture.php'), FIXTURE);
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(dir, 'fixture.php'), engineDir, SITE_DIR, join(dir, 'public'), db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });
  after(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('numbers the homes held before, first bought first, once the column is there', () => {
    assert.deepEqual(r.before.map((x) => x[2]), [0, 0, 0, 0]);
    assert.notEqual(r.optionBefore, '1', 'no column yet: tried again on the next request');
    assert.deepEqual(r.migrated, [['apartment', 120, 0], ['apartment', 110, 1], ['treehouse', 1115, 0], ['treehouse', 1105, 1]]);
    assert.deepEqual(r.migratedTwice, r.migrated);
  });

  it('a block says each front\'s room when it is not the first, every holding\'s, and the first stands for its kind', () => {
    const rooms = Object.fromEntries(r.aptBlock.lots.map((l) => [l.lot, l.room]));
    assert.deepEqual(rooms, { 110: 1, 120: undefined, 140: undefined });
    assert.equal(r.aptBlock.held.apartment.lot, 120);
    assert.deepEqual(r.aptBlock.holdings.map((h) => [h.kind, h.lot, h.room]).sort(), [['apartment', 110, 1], ['apartment', 120, 0], ['treehouse', 1105, 1], ['treehouse', 1115, 0]]);
    assert.equal('room' in (r.oneHome.block.mine ?? {}), false);
    assert.deepEqual(r.oneHome.rows, [['apartment', 140, 0]]);
  });

  it('a door setting for each home held', () => {
    const knock = { house: 'knock', apartment: 'knock', treehouse: 'knock' };
    assert.deepEqual(r.doors.ada.access, { ...knock, 'apartment:1': 'knock', 'treehouse:1': 'knock' });
    assert.deepEqual(r.doors.ada.places, { house: true, apartment: true, treehouse: true, 'apartment:1': true, 'treehouse:1': true });
    assert.deepEqual(r.doors.fy, { http: 200, access: knock, places: { house: true, apartment: true, treehouse: false } }, 'one home of a kind: as before');
    assert.equal(r.setOpen.access['apartment:1'], 'open');
    assert.equal(r.setOpen.access.apartment, 'knock');
    assert.doesNotMatch(r.setOpen.text, /\d/);
    assert.deepEqual([r.setLocked.access.apartment, r.setLocked.access['apartment:1']], ['locked', 'open']);
    assert.equal(r.setUnheld.code, 'groddle_access_place');
  });

  it('a visit carries only the rooms its visitor may enter', () => {
    const at = (v) => (v.rooms ?? []).map((x) => x.at);
    const see = (v) => [Object.keys(v.homes.apartmentRooms ?? {}), Object.keys(v.homes.treehouseRooms ?? {})];
    const v = r.visits;
    assert.deepEqual(at(v.owner), ['apartment:1', 'treehouse:1']);
    assert.deepEqual(v.owner.rooms, [{ at: 'apartment:1', kind: 'apartment', room: 1, street: APT_FLOOR, lot: 110 }, { at: 'treehouse:1', kind: 'treehouse', room: 1, street: TREE_BLOCK, lot: 1105, style: 'gf01' }]);
    assert.deepEqual(v.owner.apartment, { street: APT_FLOOR, lot: 120 });
    assert.equal(v.owner.treehouse.lot, 1115);
    assert.equal('rooms' in v.stranger, false);
    assert.deepEqual(see(v.stranger), [[], []]);
    assert.deepEqual([at(v.houseKey), see(v.houseKey)], [['treehouse:1'], [[], ['1']]]);
    assert.deepEqual([at(v.aptKey), see(v.aptKey)], [['apartment:1'], [['1'], []]]);
    assert.deepEqual([at(v.letIn), see(v.letIn), v.letIn.insideApartment], [['apartment:1'], [['1'], []], false]);
    assert.deepEqual([at(v.letInFirst), v.letInFirst.insideApartment], [[], true]);
    assert.equal(v.aptKey.homes.apartmentRooms[1].placed[0].contents, undefined, 'no cabinet\'s slots');
    assert.deepEqual(Object.keys(v.fy.access), ['house', 'apartment', 'treehouse']);
    assert.deepEqual([at(r.openVisit), r.openVisit.insideApartment], [['apartment:1'], false], 'the second open to anyone, the first locked');
  });

  it('a hidden, locked home is in nothing a stranger reads', () => {
    assert.doesNotMatch(JSON.stringify(r.hiddenVisit), /apartment:|apartmentRooms|treehouse:|"rooms"/);
    assert.deepEqual(r.via, ['Zz Ada', null, null, 'Zz Ada', null], 'nor by asking: one hidden and one not held answer the same');
  });

  it('the look route changes the very treehouse named', () => {
    assert.equal(r.lookTree.lot, 1105);
    assert.deepEqual(r.lookRows, [[1105, 0, 'gf05'], [1115, 1, '']]);
  });

  it('a further treehouse\'s animals go to who may enter it', () => {
    assert.deepEqual(r.yards.houseKey.animals.map((a) => a.id), ['t1:a1']);
    assert.equal(r.yards.houseKey.place, 'treehouse:1');
    assert.equal(r.yards.letIn.http, 200);
    for (const k of ['stranger', 'unheld', 'letInFirst']) assert.deepEqual([r.yards[k].http, r.yards[k].code], [403, 'groddle_yard_inside'], k);
  });

  it('a further balcony\'s garden: the apartment\'s key tends it, while that apartment is held', () => {
    assert.equal(r.tend.aptKey.acts[0].ok, true, JSON.stringify(r.tend.aptKey));
    assert.equal(r.tend.aptKey.acts[0].yard, 'balcony:1');
    assert.equal(Buffer.from(r.tend.aptKey.tell.split('.')[0], 'base64url').toString().match(/"y":"([^"]+)"/)?.[1], 'balcony:1');
    for (const k of ['houseKey', 'unheld', 'bad']) assert.equal(r.tend[k].acts[0].ok, false, k);
    assert.deepEqual(r.tendKept, [{ yard: 'p1' }]);
    assert.deepEqual(r.tendWaiting.acts.map((a) => a.yard), ['balcony:1']);
    assert.equal(r.tendSeen.wet, true);
  });

  it('cabinets: the kind\'s key opens each room\'s own, only while that home is held', () => {
    assert.equal(r.cabinets.aptKey.http, 200);
    assert.match(JSON.stringify(r.cabinets.aptKey), /cherry/);
    assert.match(JSON.stringify(r.cabinets.aptKeyFirst), /apple/);
    assert.match(JSON.stringify(r.cabinets.tree), /lemon/);
    assert.notEqual(r.cabinets.houseKey.http, 200);
    assert.notEqual(r.cabinets.unheld.http, 200);
    assert.equal(r.take.status, 'settled', JSON.stringify(r.take));
    assert.equal(r.takeStranger.status, 'refused');
  });

  it('a claim says the room it gave, a release the one it freed; the next claim takes that one', () => {
    assert.deepEqual([r.claimThird.status, r.claimThird.room], ['settled', 2]);
    assert.deepEqual(r.claimAgain, r.claimThird, 'the same op answers the same');
    assert.deepEqual([r.released.status, r.released.room], ['settled', 1]);
    assert.deepEqual(r.afterRelease.rows.filter((x) => x[0] === 'apartment'), [['apartment', 120, 0], ['apartment', 130, 2]], 'nobody else\'s number moves');
    assert.equal('apartment:1' in r.afterRelease.doors, false);
    assert.equal(r.afterRelease.doors.apartment, 'locked');
    assert.equal(r.afterRelease.aptKeyStays, true);
    assert.deepEqual(r.afterRelease.aptKeySees, [], 'the third apartment, bought since, has keys of its own');
    assert.notEqual(r.afterRelease.cabinet, 200, 'a room no longer held is not opened, though its furniture is still in the save');
    assert.equal(r.reclaimed.room, 1);
  });

  it('with the first given up, its room is nowhere in a visit, and its keys went with it', () => {
    assert.equal(r.releaseFirst.room, 0);
    const v = r.noFirst.aptKey;
    assert.equal(v.rooms, undefined);
    assert.equal(v.homes.apartment, undefined);
    assert.equal(v.apartment ?? null, null);
    assert.equal(v.insideApartment, false);
    assert.deepEqual(r.noFirst.server.lots.filter((l) => l.owner === 7).map((l) => [l.lot, l.room]).sort(), [[110, 1], [1105, 1], [1115, 0], [130, 2]].sort());
    assert.deepEqual([r.keyWithOneLeft, r.keyWithNone], [false, false]);
  });

  it('an older tab\'s save keeps the stored rooms; the new game\'s {} empties them', () => {
    assert.equal(r.oldTab.http, 200, JSON.stringify(r.oldTab));
    assert.deepEqual(r.oldTabKept, { a: true, t: true, had: 3 });
    assert.equal(r.newTab.http, 200, JSON.stringify(r.newTab));
    assert.deepEqual(r.newTabKept, [[], []]);
  });
});
