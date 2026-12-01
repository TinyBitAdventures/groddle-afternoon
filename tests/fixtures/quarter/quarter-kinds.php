<?php
/**
 * One of each kind (Austin 2026-11-30): a player may hold one Quarter lot and one apartment. Makes a
 * throwaway MariaDB database whose groddle_quarter_lots is the live schema from before (site v0.62:
 * one row per player, UNIQUE KEY user_id) with eight rows like live's (four Quarter lots, four
 * apartments on the Gregarious and Sabudana floors), applies the site's minn.json the way Minn does (DbDelta:
 * columns and keys only ever added), runs groddle-afternoon-site src/Quarter.php migrate() (twice),
 * then plays the signed claim and release routes as the realtime server posts them: hold one of each,
 * a second of the same kind refused, giving up one keeps the other. Prints JSON for
 * tests/housing-prices.test.js; the database (test_groddle_quarterkind_<hex>) is dropped at the end.
 * The players are made-up fixtures.
 *
 *   php tests/fixtures/quarter/quarter-kinds.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $public, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('k', 48));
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
use Groddle\Minn\Ledger;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Quarter;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
/** The table as live has it before this change (site v0.62, land-v062 ec2efe7 minn.json). */
const LIVE_LOTS = ['street varchar(20) NOT NULL', 'lot int(11) NOT NULL', 'user_id bigint(20) unsigned NOT NULL', 'claimed_at datetime NOT NULL', "look varchar(8) NOT NULL DEFAULT ''", 'show_name tinyint(1) NOT NULL DEFAULT 1', "lot_name varchar(32) NOT NULL DEFAULT ''", 'PRIMARY KEY  (street,lot)', 'UNIQUE KEY user_id (user_id)'];
/** Eight rows like live's: four Quarter lots, four apartments, one per player. */
const ROWS = [
    [951, 'GQRMM1100BLOCK1', 1105, 'plain', 'The Burrow'], [952, 'GQRMM1100BLOCK1', 1135, '', ''], [953, 'GQRMM1200BLOCK1', 1205, '', ''], [954, 'GQRME1100BLOCK1', 1115, '', ''],
    [955, 'GDOBRLULU2V24DS', 110, '', ''], [956, 'GDOBRNDMU2V2Q34', 240, '', ''], [957, 'GNV6EBBIS2V2JB8', 120, '', ''], [958, 'GNV6EEAJS2V26B2', 410, '', ''],
];

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_quarterkind_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    // —— Live's table as it is now, with its eight rows ——
    $conn->query('CREATE TABLE ' . PREFIX . 'groddle_quarter_lots (' . implode(', ', LIVE_LOTS) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $t = $db->table(Quarter::TABLE);
    foreach (ROWS as [$id, $street, $lot, $look, $lotName]) {
        $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at, look, lot_name) VALUES (?, ?, ?, ?, ?, ?)", [$street, $lot, $id, $at($now - 86400), $look, $lotName]);
    }
    $snapshot = static fn (): array => $db->rows("SELECT street, lot, user_id, look, lot_name FROM {$t} ORDER BY user_id");
    $before = $snapshot();
    $indexes = static fn (): array => array_values(array_unique(array_map(static fn (array $r): string => (string) $r['INDEX_NAME'], $db->rows('SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY INDEX_NAME', [$t]))));

    // —— The release: Minn applies the changed minn.json (adds only), then migrate() ——
    // Tables::statements' own shape (its slug check reads the extension's folder name, a worktree's here).
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $out['declared'] = ['indexes' => $indexes(), 'kinds' => $db->rows("SELECT kind, COUNT(*) AS n FROM {$t} GROUP BY kind ORDER BY kind")];
    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $quarter = static fn (int $as = 0): Quarter => new Quarter($seams($as, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test')));
    $quarter()->migrate();
    $out['migrated'] = [
        'indexes' => $indexes(),
        'kinds' => array_map(static fn (array $r): array => [(int) $r['user_id'], (string) $r['kind'], (int) $r['paid']], $db->rows("SELECT user_id, kind, paid FROM {$t} ORDER BY user_id")),
        'rowsKept' => $snapshot() === $before,
        'option' => $site->option(Quarter::MIGRATED),
    ];
    $quarter()->migrate();
    $out['again'] = ['indexes' => $indexes(), 'count' => (int) $db->value("SELECT COUNT(*) FROM {$t}"), 'rowsKept' => $snapshot() === $before];

    // —— Then the routes: everyone has a home street and 20,000 currants ——
    foreach (array_column(ROWS, 0) as $id) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, "Zz K{$id}", "zz k{$id}", $at($now - 86400)]);
        $state = ['inventory' => (object) [], 'player' => ['currants' => 20000], 'systems' => ['home' => ['owned' => true], 'features' => (object) []]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $purse = static fn (int $id): int => (int) ($ledger->peek($id)['currants'] ?? -1);
    $post = static function (string $route, array $body) use ($seams): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        $q = new Quarter($seams(0, $r));
        $res = $route === Quarter::CLAIM ? $q->claimRoute($r) : $q->releaseRoute($r);
        $a = json_decode($res->body, true);
        unset($a['lots']);
        return ['http' => $res->status] + $a;
    };
    $op = static fn (string $n): string => 'quarter-' . str_pad($n, 16, '0', STR_PAD_LEFT);
    $holds = static fn (int $id): array => array_map(static fn (array $r): string => $r['kind'] . ':' . $r['street'] . ':' . $r['lot'], $db->rows("SELECT kind, street, lot FROM {$t} WHERE user_id = ? ORDER BY kind", [$id]));

    // 951 holds a lot (from before, paid 0): an apartment as well, then a second of each refused.
    $out['lotThenApartment'] = $post(Quarter::CLAIM, ['op' => $op('a1'), 'id' => 951, 'street' => 'GDOBRNDMU2V2Q34', 'lot' => 210]);
    $out['secondApartment'] = $post(Quarter::CLAIM, ['op' => $op('a2'), 'id' => 951, 'street' => 'GNV6EEAJS2V26B2', 'lot' => 420]);
    $out['secondLot'] = $post(Quarter::CLAIM, ['op' => $op('a3'), 'id' => 951, 'street' => 'GQRME1100BLOCK1', 'lot' => 1185]);
    $out['holds951'] = $holds(951);
    // 955 holds an apartment (from before): a lot as well.
    $out['apartmentThenLot'] = $post(Quarter::CLAIM, ['op' => $op('b1'), 'id' => 955, 'street' => 'GQRMM1200BLOCK1', 'lot' => 1295]);
    $out['purse955'] = $purse(955);
    // The block route: `mine` is the caller's home of the block's kind, `held` both.
    $g = new Request(Method::Get, '/groddle/v1/quarter/GQRMM1100BLOCK1', [], [], [], '', true, 'groddle.test');
    $b = json_decode((new Quarter($seams(951, $g)))->block($g, 'GQRMM1100BLOCK1')->body, true);
    $g2 = new Request(Method::Get, '/groddle/v1/quarter/GDOBRNDMU2V2Q34', [], [], [], '', true, 'groddle.test');
    $b2 = json_decode((new Quarter($seams(951, $g2)))->block($g2, 'GDOBRNDMU2V2Q34')->body, true);
    $out['blockMine'] = ['lotBlock' => $b['mine'], 'aptFloor' => $b2['mine'], 'held' => $b['held']];
    // The home street's signpost arm (HomeStreet `quarter`): the Quarter lot only, never an apartment (Austin 2026-12-01, #854).
    $out['homeStreetArm'] = Quarter::held($db, 951);
    $out['armOnlyLot'] = Quarter::held($db, 952);
    $out['armOnlyApartment'] = Quarter::held($db, 956);
    // The apartment-only player's block answer still counts their apartment (the game's one-of-each check).
    $g3 = new Request(Method::Get, '/groddle/v1/quarter/GQRMM1100BLOCK1', [], [], [], '', true, 'groddle.test');
    $b3 = json_decode((new Quarter($seams(956, $g3)))->block($g3, 'GQRMM1100BLOCK1')->body, true);
    $out['blockOnlyApartment'] = ['mine' => $b3['mine'], 'held' => $b3['held']];
    // Giving up one keeps the other: by the street the server names, by kind, and refused unnamed.
    $out['unnamed'] = $post(Quarter::RELEASE, ['op' => $op('c1'), 'id' => 955]);
    $out['releaseApartment'] = $post(Quarter::RELEASE, ['op' => $op('c2'), 'id' => 951, 'street' => 'GDOBRNDMU2V2Q34', 'lot' => 210]);
    $out['holds951After'] = $holds(951);
    $out['purse951'] = $purse(951);
    $out['releaseLotByKind'] = $post(Quarter::RELEASE, ['op' => $op('c3'), 'id' => 955, 'kind' => 'lot']);
    $out['holds955After'] = $holds(955);
    $out['releaseOnly'] = $post(Quarter::RELEASE, ['op' => $op('c4'), 'id' => 952]);
    $out['look951'] = $db->row("SELECT look, lot_name FROM {$t} WHERE user_id = 951 AND kind = 'lot'");
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
