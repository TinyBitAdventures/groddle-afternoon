/**
 * Treehouses online, the site's half (Austin 2026-12-06: one Quarter lot, one apartment and one treehouse
 * at once; the treehouse reuses the house's door, keys and permissions). groddle-afternoon-site
 * src/Quarter.php: kind "treehouse" for a block whose quarter.style is "treehouse", its have / none /
 * which words, the block answer's `held` with all three kinds, the realtime server's rows with `at`
 * (claimed_at as unix seconds, so the server tells a treehouse sold today). src/Neighbours.php: the
 * visit carries the owner's treehouse room (`homes.treehouse`, no cabinet slots) and where it is
 * (`treehouse`: street, lot, style) only to the owner, a house-key holder or one let in at the treehouse
 * door. src/LedgerMath.php: furniture in the treehouse counts as the house's.
 *
 * The rules run through php -r; the routes run on a throwaway MariaDB database (a fixture written to a
 * temp folder with made-up streets and players, dropped at the end).
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/treehouse-site.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const skipSite = (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip();
const php = (classes, body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (${JSON.stringify(classes)} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; ${body}`]).toString());
const quarter = (body) => php(['Neighbours', 'Quarter'], `use Groddle\\Minn\\Quarter; ${body}`);

const TEXT = {
  have: "This location is for sale. You already own a treehouse, which you'll need to sell before you can buy a new one.",
  which: 'Say which home to give up: your Quarter lot, your apartment or your treehouse.',
  none: "You don't have a treehouse.",
  unlisted: "That treehouse isn't for sale.", // an older realtime server's refusal (every free lot is listed since 2026-12-07)
};

describe('the treehouse kind and its words (Quarter.php)', { skip: skipSite }, () => {
  it('kindOf: quarter.style "treehouse" is a treehouse, "apartment" an apartment, anything else a lot', () => {
    const kinds = quarter(`echo json_encode(array_map([Quarter::class, 'kindOf'], [['quarter' => ['style' => 'treehouse']], ['quarter' => ['style' => 'apartment']], ['quarter' => ['style' => 'quarter']], ['quarter' => []], null, ['quarter' => 'treehouse']]));`);
    assert.deepEqual(kinds, ['treehouse', 'apartment', 'lot', 'lot', 'lot', 'lot']);
    assert.deepEqual(quarter('echo json_encode([Quarter::KIND_TREEHOUSE, Quarter::KINDS, Quarter::SIGN_KINDS]);'), ['treehouse', ['lot', 'apartment', 'treehouse', 'model'], ['lot', 'apartment', 'treehouse', 'model']], 'a treehouse hides its owner name apart from the others');
  });

  it('the look route takes {"kind":"treehouse","showName":bool}, showName only', () => {
    const look = (body) => quarter(`echo json_encode(Quarter::lookRequest(json_decode(${JSON.stringify(JSON.stringify(body))}, true)));`);
    assert.deepEqual(look({ kind: 'treehouse', showName: false }), { kind: 'treehouse', change: { show_name: 0 }, why: null });
    assert.equal(look({ kind: 'treehouse', name: 'Oak' }).change, null, 'no name');
    assert.equal(look({ kind: 'treehouse', homeHouse: true }).change, null, 'no house style');
    assert.equal(look({ kind: 'tree', showName: false }).change, null);
  });

  it('a release may name kind "treehouse"; any other word is no release', () => {
    const call = (kind) => quarter(`echo json_encode(Quarter::call(['op' => 'quarter-0123456789abcdef', 'id' => 7, 'kind' => ${JSON.stringify(kind)}], false));`);
    assert.equal(call('treehouse').kind, 'treehouse');
    assert.equal(call('').kind, '');
    assert.equal(call('tree'), null);
  });

  it('have / none / which / unlisted name the treehouse; the other kinds keep their words', () => {
    const t = quarter(`echo json_encode([Quarter::text('have', 'treehouse'), Quarter::text('none', 'treehouse'), Quarter::text('which'), Quarter::text('unlisted', 'treehouse'), Quarter::text('have', 'apartment'), Quarter::text('none', ''), Quarter::text('none', 'apartment')]);`);
    assert.deepEqual(t.slice(0, 4), [TEXT.have, TEXT.none, TEXT.which, TEXT.unlisted]);
    assert.equal(t[4], "This location is for sale. You already own an apartment, which you'll need to sell before you can buy a new one.");
    assert.equal(t[5], "You don't have a lot in the Quarter.");
    assert.equal(t[6], "You don't have an apartment.");
  });

  it('judgeClaim: one treehouse each, as one of each other kind', () => {
    const j = quarter("echo json_encode([Quarter::judgeClaim([1105, 1115], 1115, 0, 7, 1105, true, false), Quarter::judgeClaim([1105, 1115], 1115, 0, 7, 0, true, false, 1999, 2000), Quarter::judgeClaim([1105, 1115], 1115, 0, 7, 0, true, false, 2000, 2000)]);");
    assert.deepEqual(j, ['have', 'currants', null]);
  });

  it('`at`: a stored claimed_at (UTC) as unix seconds; anything else 0', () => {
    const at = quarter("echo json_encode([Quarter::unixAt('2026-12-06 04:00:00'), Quarter::unixAt('1970-01-01 00:00:00'), Quarter::unixAt(''), Quarter::unixAt('soon')]);");
    assert.deepEqual(at, [Date.UTC(2026, 11, 6, 4) / 1000, 0, 0, 0]);
  });

  it('a lot\'s own style from the block\'s quarter.lots', () => {
    const block = { quarter: { style: 'treehouse', lots: [{ lot: 1105, style: 'treehouse_oak' }, { lot: 1115 }, { lot: 1125, style: 'Bad Style!' }] } };
    const s = quarter(`$b = json_decode(${JSON.stringify(JSON.stringify(block))}, true); echo json_encode([Quarter::lotStyle($b, 1105), Quarter::lotStyle($b, 1115), Quarter::lotStyle($b, 1125), Quarter::lotStyle($b, 9999)]);`);
    assert.deepEqual(s, ['treehouse_oak', '', '', '']);
  });
});

describe('who sees the treehouse on a visit (Neighbours.php)', { skip: skipSite }, () => {
  const view = { homes: { decor: { placed: [{ id: 1 }] }, apartment: { placed: [{ id: 2 }] }, treehouse: { placed: [{ id: 3 }] }, cult: { items: [] } }, treehouse: { street: 'GTRDW1100BLOCK1', lot: 1105, style: 'treehouse_oak' } };
  const answer = (house, apartment, tree) => php(['Neighbours'], `use Groddle\\Minn\\Neighbours as N; $v = json_decode(${JSON.stringify(JSON.stringify(view))}, true); $v['homes'] = json_decode(json_encode($v['homes'])); echo json_encode(N::forVisitor($v, ${house}, ${apartment}, ${tree}));`);

  it('forVisitor keeps the treehouse room and where it is only with the treehouse let in', () => {
    const outside = answer('false', 'false', 'false');
    assert.equal(outside.homes.treehouse, undefined);
    assert.equal(outside.treehouse, undefined);
    assert.equal(outside.insideTreehouse, false);
    const house = answer('true', 'false', 'false');
    assert.ok(house.homes.decor, 'the house');
    assert.equal(house.homes.treehouse, undefined, 'a house let-in alone is no way into the treehouse');
    assert.equal(house.treehouse, undefined);
    const tree = answer('false', 'false', 'true');
    assert.deepEqual(tree.homes.treehouse, { placed: [{ id: 3 }] });
    assert.deepEqual(tree.treehouse, view.treehouse);
    assert.equal(tree.homes.decor, undefined, 'the treehouse let-in is no way into the house');
    assert.equal(tree.homes.apartment, undefined);
    assert.equal(tree.insideTreehouse, true);
    const keyed = answer('true', 'false', 'true');
    assert.ok(keyed.homes.decor && keyed.homes.treehouse && keyed.treehouse, 'a house key: the house and the treehouse');
  });

  it('the visit slice sends the treehouse without a cabinet\'s slots', () => {
    const state = { systems: { features: { homes: { decor: { placed: [] }, treehouse: { placed: [{ id: 1, classTsid: 'bag_furniture_cabinet', contents: [{ classTsid: 'apple', count: 3 }] }] } } } } };
    const slice = php(['WordFilter', 'Neighbours'], `echo json_encode(Groddle\\Minn\\Neighbours::homesSlice(json_decode(${JSON.stringify(JSON.stringify(state))})));`);
    assert.equal(slice.treehouse.placed[0].classTsid, 'bag_furniture_cabinet');
    assert.equal(slice.treehouse.placed[0].contents, undefined);
    const bare = php(['WordFilter', 'Neighbours'], `echo json_encode(Groddle\\Minn\\Neighbours::homesSlice(json_decode(${JSON.stringify(JSON.stringify(state))}), false));`);
    assert.equal(bare.treehouse, undefined);
  });

  it('the visit slice sends what grows in the treehouse yard\'s Patches (Austin 2026-12-07), as they stand now', () => {
    const now = Date.now();
    const tree = { classTsid: 'trant_bean', kind: 'patch', stage: 'tree', since: now - 5000, dueAt: 0, tree: { classId: 'trant_bean', state: { maturity: 4, health: 7, fruitCount: 2 }, grownAt: now - 5000, resetAt: now - 5000 } };
    const dug = { classTsid: 'patch', kind: 'patch', stage: 'dug', since: now - 10 * 60 * 60 * 1000, dueAt: now - 60000 };
    const items = [
      { id: 1, protoClass: 'proto_crop_garden_medium', rx: -800 },
      { id: 2, protoClass: 'proto_patch', endClass: 'patch', rx: -1517 },
      { id: 3, protoClass: 'proto_patch', endClass: 'patch', rx: -1207 },
      { id: 4, protoClass: 'proto_patch', endClass: 'patch', rx: -474, depleted: true },
    ];
    const state = {
      systems: { features: { homes: { decor: { placed: [] }, cult: { items: [{ id: 9, protoClass: 'proto_patch', endClass: 'patch', rx: 300 }] }, treehouse: { placed: [], yard: { yard: 'treehouse', items } } } } },
      world: { streets: {
        RH_HOME_TREE: { features: { patches: { plots: { 'patch:0': dug, 'patch:1': tree, 'patch:2': tree } } } },
        RH_HOME_EXT: { features: { patches: { plots: { 'patch:0': tree } } } },
      } },
    };
    const slice = php(['WordFilter', 'HomePool', 'HomeYard', 'Neighbours'], `echo json_encode(Groddle\\Minn\\Neighbours::homesSlice(json_decode(${JSON.stringify(JSON.stringify(state))})));`);
    assert.deepEqual(Object.keys(slice.treehouse.plots).sort(), ['patch:0', 'patch:1'], 'its live Patches only (a worn-out one has no plot), from the treehouse\'s own slot');
    assert.equal(slice.treehouse.plots['patch:1'].tree.classId, 'trant_bean');
    assert.equal(slice.treehouse.plots['patch:1'].tree.state.fruitCount, 2);
    assert.equal(slice.treehouse.plots['patch:0'].stage, 'dirty', 'a dug Patch past its time has filled back in');
    assert.equal(slice.cult.items.length, 1, 'the street\'s Patches are not the treehouse\'s');
    const none = php(['WordFilter', 'HomePool', 'HomeYard', 'Neighbours'], `echo json_encode(Groddle\\Minn\\Neighbours::homesSlice(json_decode(${JSON.stringify(JSON.stringify({ systems: state.systems }))})));`);
    assert.equal(none.treehouse.plots, undefined, 'no plots saved: none sent');
  });

  it('a let-in proof may name the treehouse, which opens neither the house nor its yard', () => {
    const secret = 'test-secret-test-secret-test-secret-12';
    const now = 1_700_000_000;
    const sign = (claims) => {
      const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
      return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
    };
    const proof = (at) => sign({ k: 'house_in', sub: 9, o: 7, at, iat: now, exp: now + 300 });
    const read = (token) => php(['Neighbours'], `use Groddle\\Minn\\Neighbours as N; echo json_encode([N::insidePlace(${JSON.stringify(token)}, ${JSON.stringify(secret)}, 9, 7, ${now}), N::insideProof(${JSON.stringify(token)}, ${JSON.stringify(secret)}, 9, 7, ${now})]);`);
    assert.deepEqual(read(proof('treehouse')), ['treehouse', false]);
    assert.deepEqual(read(proof('house')), ['house', true]);
    assert.deepEqual(read(proof('tree')), [null, false]);
  });
});

describe('a cabinet in the treehouse is keyed past the apartment\'s, behind the house\'s key (LedgerBoxes.php)', { skip: skipSite }, () => {
  const boxes = (body) => php(['Neighbours', 'LedgerFurniture', 'LedgerBoxes'], `use Groddle\\Minn\\LedgerBoxes as B; ${body}`);

  it('place / keyPlace: treehouse uids from 200,000,000, opened by its own key; the others as before', () => {
    const r = boxes('echo json_encode([B::TREEHOUSE_UID_BASE, B::treehouseUid(5), B::place(200000005), B::place(100000005), B::place(5), B::keyPlace(200000005), B::keyPlace(100000005), B::keyPlace(5)]);');
    assert.equal(r[0], 200000000);
    assert.equal(r[1], 200000005);
    assert.deepEqual(r[2], { tower: null, apartment: false, treehouse: true, id: 5 });
    assert.deepEqual(r[3], { tower: null, apartment: true, id: 5 });
    assert.deepEqual(r[4], { tower: null, apartment: false, id: 5 });
    assert.deepEqual(r.slice(5), ['treehouse', 'apartment', 'house']);
  });

  it('cabinetRow finds the piece in homes.treehouse; a treehouse uid is never a display box', () => {
    const state = { systems: { features: { homes: { decor: { placed: [] }, apartment: { placed: [{ id: 5, classTsid: 'bag_furniture_smallcabinet' }] }, treehouse: { placed: [{ id: 5, classTsid: 'bag_cabinet_treehouse_3_3' }] } } } } };
    const r = boxes(`$s = json_decode(${JSON.stringify(JSON.stringify(state))}); echo json_encode([B::cabinetRow($s, 200000005)?->classTsid, B::cabinetRow($s, 100000005)?->classTsid, B::cabinetRow($s, 200000006), B::boxRow($s, 200000005)]);`);
    assert.deepEqual(r, ['bag_cabinet_treehouse_3_3', 'bag_furniture_smallcabinet', null, null]);
  });
});

describe('the ledger counts the treehouse\'s furniture as the house\'s (LedgerMath.php)', { skip: skipSite }, () => {
  it('a piece set out in the treehouse is a move, not a loss or a gain', () => {
    const run = (where) => {
      const homes = { decor: { placed: [], storage: where === 'storage' ? { furniture_chair: 1 } : {} } };
      if (where === 'treehouse') homes.treehouse = { placed: [{ id: 1, classTsid: 'furniture_chair', slot: 'floor', x: 300, y: 620 }] };
      const entries = JSON.stringify({ playerState: JSON.stringify({ inventory: {}, player: { currants: 0 }, systems: { features: { homes } } }) });
      return php(['Economy', 'LedgerMath'], `use Groddle\\Minn\\LedgerMath; use Groddle\\Minn\\Economy; echo json_encode(LedgerMath::holdings(json_decode(${JSON.stringify(entries)}, true), Economy::shared()));`);
    };
    const stored = run('storage');
    assert.ok(Object.keys(stored.items).length > 0, 'the chair counts in storage');
    assert.deepEqual(run('treehouse').items, stored.items);
  });

  it('the take-back walk reads the treehouse too', () => {
    const src = readFileSync(join(SITE_DIR, 'src/LedgerMath.php'), 'utf8');
    assert.match(src, /\[\$homes\['apartment'\] \?\? null, \$homes\['treehouse'\] \?\? null\]/);
    assert.match(src, /\[\$homes->apartment \?\? null, \$homes->treehouse \?\? null\]/);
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

const LOT_BLOCK = 'GQRTEST1100BLK1';
const APT_FLOOR = 'GAPTTEST000FLR1';
const TREE_BLOCK = 'GTRDW1100BLOCK1';
const TREE_LOTS = [1105, 1115, 1125, 1135, 1145, 1155, 1165];
const STREETS = {
  [LOT_BLOCK]: { label: 'Test Quarter, 1100 block', quarter: { style: 'quarter', price: 4000, lots: [{ lot: 1105, x: 100, y: 0, sprite: 'quarter_house_a' }, { lot: 1115, x: 400, y: 0, sprite: 'quarter_house_b' }] } },
  [APT_FLOOR]: { label: 'Test Towers, floor 1', quarter: { style: 'apartment', price: 1500, lots: [{ lot: 110, x: 100, y: 0, sprite: 'door' }, { lot: 120, x: 200, y: 0, sprite: 'door' }] } },
  [TREE_BLOCK]: { label: 'Doon Way Treehouses, 1100 block', quarter: { style: 'treehouse', price: 2000, lots: TREE_LOTS.map((lot, i) => ({ lot, x: 100 + 300 * i, y: 0, sprite: `door_asset_treehouse_0${(i % 5) + 1}`, style: i === 0 ? 'treehouse_oak' : `gf0${i}` })) } },
};

/**
 * Ada (7) buys a Quarter lot, an apartment and a treehouse; Bo (8) is a stranger, Cy (9) holds Ada's house
 * key, Di (10) her apartment key, Eve (11) a let-in at the treehouse door, Fy (12) a let-in at the house door.
 * Prints JSON; the database (test_groddle_treehouse_<hex>) is dropped at the end. The players are made up.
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
use Groddle\Minn\HomesMap;
use Groddle\Minn\HomesPages;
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
const LOT_BLOCK = '${LOT_BLOCK}';
const APT_FLOOR = '${APT_FLOOR}';
const TREE_BLOCK = '${TREE_BLOCK}';
const PLAYERS = [7 => 'Zz Ada', 8 => 'Zz Bo', 9 => 'Zz Cy', 10 => 'Zz Di', 11 => 'Zz Eve', 12 => 'Zz Fy'];

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_treehouse_' . bin2hex(random_bytes(4));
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
    foreach (PLAYERS as $id => $char) {
        $homes = $id === 7 ? ['decor' => ['placed' => [['id' => 1, 'classTsid' => 'furniture_chair', 'slot' => 'floor', 'x' => 100, 'y' => 0]]], 'treehouse' => ['placed' => [['id' => 2, 'classTsid' => 'bag_furniture_cabinet', 'slot' => 'floor', 'x' => 200, 'y' => 0, 'contents' => [['classTsid' => 'apple', 'count' => 3]]]]]] : (object) [];
        $state = ['inventory' => (object) [], 'player' => ['currants' => 10000, 'level' => 10], 'systems' => ['home' => ['owned' => true, 'style' => 'meadow'], 'features' => ['homes' => $homes]]];
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $at($now - 86400)]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $now): void {
        $ledger->lock(7, $now);
        $ledger->lock(8, $now);
    });
    $purse = static fn (int $id): ?int => ($p = $ledger->peek($id)) === null ? null : (int) $p['currants'];

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $lotsSeen = [];
    $post = static function (string $route, array $body) use ($seams, &$lotsSeen): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        $q = new Quarter($seams(0, $r));
        try {
            $res = $route === Quarter::CLAIM ? $q->claimRoute($r) : ($route === Quarter::RELEASE ? $q->releaseRoute($r) : $q->lotsRoute($r));
            $a = json_decode($res->body, true);
            $lotsSeen = $a['lots'] ?? [];
            unset($a['lots']);
            return ['http' => $res->status] + $a;
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $claim = static fn (string $op, string $street, int $lot, int $id = 7): array => $post(Quarter::CLAIM, ['op' => $op, 'id' => $id, 'street' => $street, 'lot' => $lot]);
    $release = static fn (string $op, array $extra = []): array => $post(Quarter::RELEASE, ['op' => $op, 'id' => 7] + $extra);
    $get = static fn (string $path, array $query = []): Request => new Request(Method::Get, $path, $query, [], [], '', true, 'groddle.test');

    $out['lot'] = $claim('quarter-00000000000000a1', LOT_BLOCK, 1105);
    $out['apartment'] = $claim('quarter-00000000000000a2', APT_FLOOR, 110);
    $out['treehouse'] = $claim('quarter-00000000000000a3', TREE_BLOCK, 1105);
    $out['claimLots'] = $lotsSeen;
    $out['secondTreehouse'] = $claim('quarter-00000000000000a4', TREE_BLOCK, 1115);
    $out['purse'] = $purse(7);
    $out['kinds'] = array_map(static fn (array $k): array => [(string) $k['kind'], (string) $k['street'], (int) $k['lot']], $db->rows('SELECT kind, street, lot FROM ' . $db->table(Quarter::TABLE) . ' WHERE user_id = 7 ORDER BY kind'));
    $out['server'] = $post(Quarter::LOTS, []);
    $out['serverLots'] = $lotsSeen;
    $out['claimedAt'] = $db->rows('SELECT street, lot, claimed_at FROM ' . $db->table(Quarter::TABLE) . ' ORDER BY street, lot');
    $out['now'] = $now;
    $g = $get('/groddle/v1/quarter/' . TREE_BLOCK);
    $b = json_decode((new Quarter($seams(7, $g)))->block($g, TREE_BLOCK)->body, true);
    $out['block'] = ['mine' => $b['mine'], 'held' => $b['held'], 'signKinds' => $b['signKinds']];
    $out['which'] = $release('quarter-00000000000000b1');

    Neighbours::grantKey($db, 7, 9, Neighbours::PLACE_HOUSE, true, $at($now));
    Neighbours::grantKey($db, 7, 10, Neighbours::PLACE_APARTMENT, true, $at($now));
    Neighbours::grantKey($db, 7, 9, Neighbours::PLACE_TREEHOUSE, true, $at($now)); // I772: the treehouse has keys of its own
    $proof = static fn (int $me, string $place): string => RealtimeTicket::sign(['k' => 'house_in', 'sub' => $me, 'o' => 7, 'at' => $place, 'iat' => time(), 'exp' => time() + 300], GRODDLE_REALTIME_SECRET);
    $visit = static function (int $as, array $q = []) use ($get, $seams): array {
        $h = $get('/groddle/v1/homes/7', $q);
        $v = json_decode((new Neighbours($seams($as, $h)))->home($h, '7')->body, true);
        return ['room' => $v['homes']['treehouse'] ?? null, 'where' => array_key_exists('treehouse', $v) ? $v['treehouse'] : 'absent', 'inside' => $v['inside'], 'insideTreehouse' => $v['insideTreehouse'] ?? null, 'house' => isset($v['homes']['decor'])];
    };
    $out['visits'] = [
        'owner' => $visit(7),
        'stranger' => $visit(8),
        'houseKey' => $visit(9),
        'apartmentKey' => $visit(10),
        'treehouseLetIn' => $visit(11, ['in' => $proof(11, 'treehouse')]),
        'houseLetIn' => $visit(12, ['in' => $proof(12, 'house')]),
    ];

    // The treehouse's cabinet (piece 2): the house's key opens it, the apartment's does not.
    $uid = LedgerBoxes::treehouseUid(2);
    $cabinet = static function (int $as) use ($get, $seams, $uid): array {
        $h = $get('/groddle/v1/homes/7/cabinets/' . $uid);
        try {
            return json_decode((new LedgerBoxes($seams($as, $h)))->cabinetRoute($h, '7', (string) $uid)->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $move = static function (string $op, int $actor) use ($db, $ledger, $uid): array {
        return Ledger::atomically($db, fn () => LedgerBoxes::cabinetMove($db, $ledger, Economy::shared(), LedgerStarter::table(), $op, $actor, 7, $uid, 'take', null, 'apple', 1, time()));
    };
    $out['cabinet'] = [
        'owner' => $cabinet(7),
        'houseKey' => $cabinet(9),
        'apartmentKey' => $cabinet(10),
        'stranger' => $cabinet(8),
        'takeByHouseKey' => $move('cab-00000000000000c1', 9),
        'takeByApartmentKey' => $move('cab-00000000000000c2', 10),
        'after' => $cabinet(9),
    ];

    // —— Names: Bo holds treehouse 1115, his name shown; Ada hides hers for the treehouse only (the look route) ——
    $out['boTreehouse'] = $claim('quarter-00000000000000d1', TREE_BLOCK, 1115, 8);
    $t = $db->table(Quarter::TABLE);
    $look = static function (int $id, array $body) use ($seams, $db, $t): array {
        $r = new Request(Method::Post, '/groddle/v1/quarter/look', [], [], [], (string) json_encode($body), true, 'groddle.test');
        try {
            $a = json_decode((new Quarter($seams($id, $r)))->look($r)->body, true);
        } catch (RestError $e) {
            $a = ['http' => $e->status, 'code' => $e->errorCode];
        }
        $rows = [];
        foreach ($db->rows("SELECT kind, show_name FROM {$t} WHERE user_id = ? ORDER BY kind", [$id]) as $row) {
            $rows[(string) $row['kind']] = (int) $row['show_name'];
        }
        return ['answer' => $a, 'rows' => $rows];
    };
    $page = static function () use ($db, $site, $seams, $get, $public): array {
        $files = [];
        $index = [];
        foreach (glob($public . '/assets/streets/*.json') as $f) {
            $tsid = basename($f, '.json');
            $files['assets/streets/' . $tsid . '.json'] = json_decode((string) file_get_contents($f), true);
            $index[$tsid] = ['label' => $files['assets/streets/' . $tsid . '.json']['label'], 'file' => 'assets/streets/' . $tsid . '.json'];
        }
        $places = HomesMap::placesFrom($index, static fn (string $f): mixed => $files[$f] ?? null);
        $h = $get('/homes/');
        $snap = HomesMap::build($places, (new HomesMap($seams(0, $h), \Groddle\Minn\StaticRoot::fromSite($seams(0, $h))))->claims(), time());
        return ['snap' => $snap, 'html' => HomesPages::body($snap, false), 'admin' => HomesPages::body($snap, true)];
    };
    $out['pageShown'] = $page();
    // Lane treestyle: Ada picks the Chimney (gf05) for her treehouse; a Ground one, a word and a style for another kind are refused.
    $out['styleSet'] = $look(7, ['kind' => 'treehouse', 'treeStyle' => 'gf05']);
    $out['styleGround'] = $look(7, ['kind' => 'treehouse', 'treeStyle' => 'gf09']);
    $out['styleWord'] = $look(7, ['kind' => 'treehouse', 'treeStyle' => 7]);
    $out['styleLot'] = $look(7, ['kind' => 'lot', 'treeStyle' => 'gf02']);
    $out['styleRow'] = $db->value("SELECT tree_style FROM {$t} WHERE user_id = 7 AND kind = ?", [Quarter::KIND_TREEHOUSE]);
    $styles = static function (int $as) use ($get, $seams): array {
        $g = $get('/groddle/v1/quarter/' . TREE_BLOCK);
        $a = json_decode((new Quarter($seams($as, $g)))->block($g, TREE_BLOCK)->body, true);
        $o = [];
        foreach ($a['lots'] as $l) {
            $o[(string) $l['lot']] = $l['treeStyle'] ?? '';
        }
        return ['lots' => $o, 'held' => $a['held']['treehouse']];
    };
    $out['styleSeen'] = ['owner' => $styles(7), 'visitor' => $styles(8)];
    $seam = $seams(0, $get('/'));
    $out['styleOf'] = [Quarter::treehouseOf($seam, 7), Quarter::treehouseOf($seam, 8)];
    $out['pageStyled'] = $page();
    $out['styleBack'] = $look(7, ['kind' => 'treehouse', 'treeStyle' => '']);
    $out['styleSeenBack'] = $styles(8);
    $out['lookTree'] = $look(7, ['kind' => 'treehouse', 'showName' => false]);
    $out['lookTreeName'] = $look(7, ['kind' => 'treehouse', 'name' => 'Oak']);
    $out['treehouseForHidden'] = [Quarter::treehouseFor($db, 7, 12), Quarter::treehouseFor($db, 7, 7)];
    $out['pageTreeHidden'] = $page();
    $names = static function (int $as) use ($get, $seams): array {
        $g = $get('/groddle/v1/quarter/' . TREE_BLOCK);
        $o = [];
        foreach (json_decode((new Quarter($seams($as, $g)))->block($g, TREE_BLOCK)->body, true)['lots'] as $l) {
            $o[(string) $l['lot']] = $l['owner']['name'];
        }
        return $o;
    };
    $out['blockNames'] = ['owner' => $names(7), 'stranger' => $names(12), 'houseKey' => $names(9), 'apartmentKey' => $names(10)];
    // The other way round: the lot and the apartment hidden, the treehouse shown.
    $out['lookTreeBack'] = $look(7, ['kind' => 'treehouse', 'showName' => true]);
    $look(7, ['kind' => 'lot', 'showName' => false]);
    $out['lookAptHidden'] = $look(7, ['kind' => 'apartment', 'showName' => false]);
    $out['pageOthersHidden'] = $page();
    $out['treehouseFor'] = Quarter::treehouseFor($db, 7, 12);

    $look(7, ['kind' => 'treehouse', 'treeStyle' => 'gf03']);
    $out['releaseTreehouse'] = $release('quarter-00000000000000b2', ['kind' => 'treehouse']);
    $out['styleGone'] = $db->value("SELECT COUNT(*) FROM {$t} WHERE user_id = 7 AND kind = ?", [Quarter::KIND_TREEHOUSE]);
    $out['purseAfter'] = $purse(7);
    $out['keysAfter'] = [Neighbours::keyIn($db, 7, 9, Neighbours::PLACE_HOUSE), Neighbours::keyIn($db, 7, 10, Neighbours::PLACE_APARTMENT)];
    $out['releaseNone'] = $release('quarter-00000000000000b3', ['kind' => 'treehouse']);
    $out['ownerAfter'] = $visit(7);
    $out['houseKeyAfter'] = $visit(9);
    // Lane treestyle: bought again, the lot is its own style (the pick went with the sale).
    $out['styleReclaim'] = $claim('quarter-00000000000000e1', TREE_BLOCK, 1105);
    $out['styleReclaimSeen'] = $styles(8);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS ` + '`{$name}`' + String.raw`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
`;

describe('the treehouse routes (Quarter.php, Neighbours.php, a throwaway database)', { skip: skipDb }, () => {
  let r;
  let dir;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'groddle-treehouse-'));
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

  it('one of each: a Quarter lot, an apartment and a treehouse at once; a second treehouse refused, naming it', () => {
    assert.deepEqual(r.lot, { http: 200, status: 'settled', lot: 1105, currants: 4000, room: 0 });
    assert.deepEqual(r.apartment, { http: 200, status: 'settled', lot: 110, currants: 1500, room: 0 });
    assert.deepEqual(r.treehouse, { http: 200, status: 'settled', lot: 1105, currants: 2000, room: 0 }, 'the block JSON\'s price');
    assert.deepEqual(r.secondTreehouse, { http: 409, status: 'refused', why: 'have', text: TEXT.have });
    assert.equal(r.purse, 10000 - 4000 - 1500 - 2000);
    assert.deepEqual(r.kinds, [['apartment', APT_FLOOR, 110], ['lot', LOT_BLOCK, 1105], ['treehouse', TREE_BLOCK, 1105]]);
  });

  it('the realtime server\'s rows carry `at`, claimed_at as unix seconds', () => {
    assert.equal(r.server.http, 200);
    assert.equal(r.serverLots.length, 3);
    for (const row of r.serverLots) {
      assert.deepEqual(Object.keys(row), ['street', 'lot', 'owner', 'name', 'at', 'room']);
      const stored = r.claimedAt.find((c) => c.street === row.street && Number(c.lot) === row.lot);
      assert.equal(row.at, Date.parse(`${stored.claimed_at.replace(' ', 'T')}Z`) / 1000);
      assert.ok(Math.abs(row.at - r.now) <= 5, 'just now');
    }
    assert.ok(r.claimLots.every((row) => Number.isInteger(row.at)), 'a claim\'s answer too');
  });

  it('the block answer: `mine` the treehouse on a treehouse block, `held` every kind', () => {
    assert.deepEqual(r.block.mine, { street: TREE_BLOCK, lot: 1105, paid: 2000 });
    assert.deepEqual(Object.keys(r.block.held), ['lot', 'apartment', 'treehouse']);
    assert.deepEqual(r.block.held.treehouse, r.block.mine);
    assert.deepEqual(r.block.signKinds, ['lot', 'apartment', 'treehouse', 'model']);
  });

  it('three held and none named: refused "which", the three named', () => {
    assert.deepEqual(r.which, { http: 409, status: 'refused', why: 'which', text: TEXT.which });
  });

  it('a visit: the treehouse and where it is to the owner, a house key and a treehouse let-in only', () => {
    const where = { street: TREE_BLOCK, lot: 1105, style: 'treehouse_oak' };
    const room = { placed: [{ id: 2, classTsid: 'bag_furniture_cabinet', slot: 'floor', x: 200, y: 0 }] };
    assert.deepEqual(r.visits.owner, { room, where, inside: true, insideTreehouse: true, house: true });
    assert.deepEqual(r.visits.houseKey, { room, where, inside: true, insideTreehouse: true, house: true });
    assert.deepEqual(r.visits.treehouseLetIn, { room, where, inside: false, insideTreehouse: true, house: false }, 'the treehouse, not the house');
    for (const who of ['stranger', 'apartmentKey', 'houseLetIn']) {
      assert.equal(r.visits[who].room, null, who);
      assert.equal(r.visits[who].where, 'absent', who);
      assert.equal(r.visits[who].insideTreehouse, false, who);
    }
    assert.equal(r.visits.houseLetIn.house, true, 'a house let-in still opens the house');
  });

  it('the treehouse\'s cabinet opens to the owner and a house key, never an apartment key or a stranger', () => {
    const c = r.cabinet;
    const apples = (n) => c.owner.contents.map((s) => (s && s.classTsid === 'apple' ? { ...s, count: n } : s));
    assert.equal(c.owner.uid, 200000002);
    assert.equal(c.owner.class, 'bag_furniture_cabinet');
    assert.ok(c.owner.contents.some((s) => s && s.classTsid === 'apple' && s.count === 3), JSON.stringify(c.owner.contents));
    assert.deepEqual(c.houseKey, c.owner);
    assert.equal(c.apartmentKey.http, 403);
    assert.equal(c.stranger.http, 403);
    assert.equal(c.takeByHouseKey.status, 'settled', JSON.stringify(c.takeByHouseKey));
    assert.equal(c.takeByApartmentKey.status, 'refused');
    assert.equal(c.takeByApartmentKey.why, 'key');
    assert.deepEqual(c.after.contents, apples(2), 'the take counted against the cabinet');
  });

  // The Homes page's treehouse strip: each lot's <li>, by number.
  const treeLis = (html) => {
    const sec = html.slice(html.indexOf('id="doon-way-treehouses"'));
    const strip = sec.slice(0, sec.indexOf('</section>'));
    return Object.fromEntries([...strip.matchAll(/<li class="homes-lot"[^>]*><span class="homes-lot-no">(\d+)<\/span>.*?<\/li>/g)].map((m) => [Number(m[1]), m[0]]));
  };

  it('the Homes page lists the treehouse block\'s 7 lots, owners named by default and linked as a Quarter lot\'s', () => {
    assert.deepEqual(r.boTreehouse.status, 'settled');
    const { snap, html } = r.pageShown;
    const area = snap.areas.find((a) => a.kind === 'treehouse');
    assert.equal(area.name, 'Doon Way Treehouses');
    assert.deepEqual(area.parts.map((p) => [p.street, p.label, p.lots.map((l) => l.lot)]), [[TREE_BLOCK, '1100 block', TREE_LOTS]]);
    assert.deepEqual(snap.treehouses, { claimed: 2, total: 7 });
    assert.deepEqual(snap.areas.map((a) => a.kind), ['quarter', 'treehouse', 'tower'], 'quarters, the treehouses, then towers');
    const lis = treeLis(html);
    assert.deepEqual(Object.keys(lis).map(Number), TREE_LOTS);
    assert.match(lis[1105], /data-state="claimed"/);
    assert.match(lis[1105], /<img class="homes-house" src="\/assets\/decos\/groddle\/door_asset_treehouse_01\.webp"/);
    assert.match(lis[1105], /<span class="homes-lot-who"><a href="\/players\/zz-ada\/">Zz Ada<\/a><\/span>/, 'shown by default, with the Players page link');
    assert.match(lis[1115], /<a href="\/players\/zz-bo\/">Zz Bo<\/a>/);
    assert.match(html, /<p class="homes-figure-n">2 <span>of 7<\/span><\/p><p class="homes-figure-label">Treehouses held/);
    assert.doesNotMatch(html, /Treehouse nobody holds|data-state="open"/, 'no third key: a free treehouse is for sale (2026-12-07)');
    assert.match(html, /Every treehouse nobody holds is for sale: buy one in the game with a Groddle Gazette\./);
  });

  it('a treehouse nobody holds is for sale at its price, as a Quarter lot (Austin 2026-12-07: no daily limit)', () => {
    const { snap, html } = r.pageShown;
    const lis = treeLis(html);
    for (const n of [1125, 1135, 1145, 1155, 1165]) {
      assert.match(lis[n], /data-state="free"><span class="homes-lot-no">\d+<\/span><img [^>]+\/><span class="homes-lot-who">For sale<\/span><span class="homes-lot-price">2,000 currants<\/span>/, `${n}`);
    }
    assert.ok(snap.areas.find((a) => a.kind === 'treehouse').parts[0].lots.every((l) => l.price === 2000), 'its price in the snapshot');
    assert.match(html, /data-state="free"><span class="homes-lot-no">1115<\/span>.*?<span class="homes-lot-who">For sale<\/span><span class="homes-lot-price">4,000 currants<\/span>/, 'the Quarter\'s unsold lot says so too');
  });

  it('hiding the treehouse\'s name: its own show_name only, no name and no link on the page, the house\'s and the apartment\'s untouched', () => {
    assert.deepEqual(r.lookTree.answer, { status: 'saved', kind: 'treehouse', street: TREE_BLOCK, lot: 1105, showName: false, name: '', treeStyle: '' });
    assert.deepEqual(r.lookTree.rows, { apartment: 1, lot: 1, treehouse: 0 });
    assert.equal(r.lookTreeName.answer.http, 422, 'a treehouse takes no name');
    const lis = treeLis(r.pageTreeHidden.html);
    assert.match(lis[1105], /data-state="claimed".*<span class="homes-lot-who">Claimed<\/span><\/li>/);
    assert.doesNotMatch(lis[1105], /Zz Ada|href/);
    assert.match(lis[1115], /Zz Bo/, 'Bo\'s stays');
    assert.match(r.pageTreeHidden.html, /<a href="\/players\/zz-ada\/">Zz Ada<\/a>/, 'her Quarter lot and apartment still name her');
    assert.deepEqual(r.treehouseForHidden, [null, { street: TREE_BLOCK, lot: 1105 }], 'no way to it but for its owner');
  });

  it('on the block: a hidden treehouse name to its owner, a house key and a buddy only (an apartment key is not one)', () => {
    assert.equal(r.blockNames.owner['1105'], 'Zz Ada');
    assert.equal(r.blockNames.houseKey['1105'], 'Zz Ada');
    assert.equal(r.blockNames.stranger['1105'], null);
    assert.equal(r.blockNames.apartmentKey['1105'], null);
    assert.equal(r.blockNames.stranger['1115'], 'Zz Bo');
  });

  it('the other way round: the lot and the apartment hidden, the treehouse shown', () => {
    assert.deepEqual(r.lookAptHidden.rows, { apartment: 0, lot: 0, treehouse: 1 });
    const html = r.pageOthersHidden.html;
    assert.match(treeLis(html)[1105], /<a href="\/players\/zz-ada\/">Zz Ada<\/a>/);
    assert.equal(html.match(/Zz Ada/g).length, 1, 'only on the treehouse');
    assert.deepEqual(r.treehouseFor, { street: TREE_BLOCK, lot: 1105 });
  });

  it('/homes/admin/: the treehouses get their share and note', () => {
    assert.match(r.pageShown.admin, /<a href="#doon-way-treehouses">Doon Way Treehouses<\/a> <strong>29%<\/strong>/);
    assert.match(r.pageShown.admin, /5 treehouses left/);
  });

  it('giving the treehouse up: 80% back, its own keys gone and no other, and no room left to visit', () => {
    assert.deepEqual(r.releaseTreehouse, { http: 200, status: 'settled', street: TREE_BLOCK, lot: 1105, currants: 1600, room: 0 });
    assert.equal(r.purseAfter, r.purse + 1600);
    assert.deepEqual(r.keysAfter, [true, true], 'the house key and the apartment key stay');
    assert.deepEqual(r.releaseNone, { http: 409, status: 'refused', why: 'none', text: TEXT.none });
    assert.equal(r.ownerAfter.where, null);
    assert.equal(r.ownerAfter.room, null, 'the save\'s old treehouse furniture is no room');
    assert.equal(r.houseKeyAfter.where, 'absent', 'its key went with it');
  });

  it('lane treestyle: the owner picks one of the six hanging styles; it is kept with the lot and told to everyone on the block', () => {
    assert.deepEqual(r.styleSet.answer, { status: 'saved', kind: 'treehouse', street: TREE_BLOCK, lot: 1105, showName: true, name: '', treeStyle: 'gf05' });
    assert.equal(r.styleRow, 'gf05');
    for (const k of ['styleGround', 'styleWord', 'styleLot']) assert.deepEqual(r[k].answer, { http: 422, code: 'groddle_invalid' }, k);
    assert.equal(r.styleSeen.visitor.lots['1105'], 'gf05', 'a visitor sees the pick');
    assert.equal(r.styleSeen.visitor.lots['1115'], '', 'a lot with none: its own');
    assert.equal(r.styleSeen.owner.held.treeStyle, 'gf05', 'the owner\'s held treehouse carries it');
    assert.equal(r.styleSeen.visitor.held.treeStyle, undefined, 'Bo picked none');
    assert.deepEqual(r.styleOf, [{ street: TREE_BLOCK, lot: 1105, style: 'gf05' }, { street: TREE_BLOCK, lot: 1115, style: 'gf01' }], 'the visit view: the pick, else the lot\'s own');
    const lis = treeLis(r.pageStyled.html);
    assert.match(lis[1105], /door_asset_treehouse_05\.webp/, 'the Homes page draws the pick');
    assert.match(lis[1115], /door_asset_treehouse_02\.webp/, 'and the lot\'s own for a lot with none');
    assert.match(lis[1125], /door_asset_treehouse_03\.webp/, 'and for a lot nobody holds');
    assert.equal(r.styleBack.answer.treeStyle, '');
    assert.equal(r.styleSeenBack.lots['1105'], '', 'back to the lot\'s own');
  });

  it('lane treestyle: giving the treehouse up takes the pick with it; bought again, the lot is its own style', () => {
    assert.equal(r.styleGone, 0);
    assert.equal(r.styleReclaim.status, 'settled');
    assert.equal(r.styleReclaimSeen.lots['1105'], '');
  });
});
