<?php
/**
 * Isalan Interval Quarter's claim look (Austin 2026-12-04: Alakol has its own style, so a lot claimed there
 * shows the block's own Alakol house, and its owner can switch to their home house and back). Runs the site
 * repo's signed claim route (groddle-afternoon-site src/Quarter.php, as the realtime server posts it:
 * ServiceCall), its look route and its block route against a throwaway MariaDB database, the look read
 * from the game's own street JSON (`quarter.look`, groddle_static_root the game's public/), and prints
 * JSON (tests/g1186-quarter-alakol.test.js): a claim on Isalan Interval Quarter stored as 'plain', one on
 * Marylpole Mount Quarter as '' (own), the switch to own and back, and a row with no look on Isalan
 * Interval Quarter read as own (a stored '' is own on every block). #1004: the home street's pick of the
 * lot's house (look route `homeHouse`, column home_house) is set apart from the lot's look: a plain lot
 * alone shows nobody its house on the home street, a row from before the column (Dee's plain lot) shows
 * none, the pick follows the lot (sold, it goes), and visitors see it only once picked. The database
 * (test_groddle_quarterlook_<hex>) is made here and dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/quarter/quarter-claim-look.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $public, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('q', 48));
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
use Groddle\Minn\Neighbours;
use Groddle\Minn\Quarter;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;

const PREFIX = 'wp_';
const ADA = 951;   // buys a lot on Isalan Interval Quarter
const BO = 952;    // buys one on Marylpole Mount Quarter
const CY = 953;    // a row on Isalan Interval Quarter with no look
const DEE = 954;   // #1004: a plain Marylpole Mount lot from before the pick (v0.93.0): no home_house
const ALAKOL = 'GQRII1100BLOCK1';
const BLOCK = 'GQRMM1100BLOCK1';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_quarterlook_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $purses = [ADA => 10000, BO => 10000, CY => 10000, DEE => 10000];
    foreach ($purses as $id => $currants) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, "Zz P{$id}", "zz p{$id}", $at($now - 86400)]);
        $state = ['inventory' => (object) [], 'player' => ['currants' => $currants], 'systems' => ['home' => ['owned' => true, 'style' => 'meadow'], 'features' => (object) []]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $now, $purses): void {
        foreach (array_keys($purses) as $id) {
            $ledger->lock($id, $now);
        }
    });
    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $claim = static function (string $op, int $id, int $lot, string $street) use ($seams): array {
        $json = (string) json_encode(['op' => $op, 'id' => $id, 'street' => $street, 'lot' => $lot]);
        $sig = ServiceCall::sign('POST', Quarter::CLAIM, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, Quarter::CLAIM, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        try {
            $a = json_decode((new Quarter($seams(0, $r)))->claimRoute($r)->body, true);
            return ['status' => $a['status'] ?? null, 'lot' => $a['lot'] ?? null];
        } catch (Throwable $e) {
            return ['threw' => get_class($e) . ': ' . $e->getMessage()];
        }
    };
    $look = static function (int $id, array $body) use ($seams): array {
        $r = new Request(Method::Post, '/groddle/v1/quarter/look', [], [], [], (string) json_encode($body), true, 'groddle.test');
        try {
            $a = json_decode((new Quarter($seams($id, $r)))->look($r)->body, true);
            return ['status' => $a['status'] ?? null, 'look' => $a['look'] ?? null] + (array_key_exists('homeHouse', $a) && array_key_exists('homeHouse', $body) ? ['homeHouse' => $a['homeHouse']] : []);
        } catch (Throwable $e) {
            return ['threw' => get_class($e) . ': ' . $e->getMessage()];
        }
    };
    $release = static function (string $op, int $id) use ($seams): array {
        $json = (string) json_encode(['op' => $op, 'id' => $id, 'kind' => 'lot']);
        $sig = ServiceCall::sign('POST', Quarter::RELEASE, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, Quarter::RELEASE, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        try {
            $a = json_decode((new Quarter($seams(0, $r)))->releaseRoute($r)->body, true);
            return ['status' => $a['status'] ?? null, 'lot' => $a['lot'] ?? null];
        } catch (Throwable $e) {
            return ['threw' => get_class($e) . ': ' . $e->getMessage()];
        }
    };
    // What the game reads: the block route's lot rows.
    $front = static function (int $as, string $street, int $lot) use ($seams): ?string {
        $g = new Request(Method::Get, '/groddle/v1/quarter/' . $street, [], [], [], '', true, 'groddle.test');
        foreach (json_decode((new Quarter($seams($as, $g)))->block($g, $street)->body, true)['lots'] as $row) {
            if (($row['lot'] ?? null) === $lot) {
                return $row['look'] ?? null;
            }
        }
        return null;
    };
    $lots = $db->table(Quarter::TABLE);
    $stored = static fn (int $id): ?string => ($r = $db->row("SELECT look FROM {$lots} WHERE user_id = ?", [$id])) === null ? null : (string) $r['look'];

    $out['lookOf'] = ['alakol' => Quarter::lookOf(json_decode((string) file_get_contents($public . '/assets/streets/' . ALAKOL . '.json'), true)), 'marylpole' => Quarter::lookOf(json_decode((string) file_get_contents($public . '/assets/streets/' . BLOCK . '.json'), true))];
    $out['adaClaim'] = $claim('quarter-0000000000000a11', ADA, 1151, ALAKOL);
    $out['adaStored'] = $stored(ADA);
    $out['adaFront'] = $front(ADA, ALAKOL, 1151);
    $out['adaToOwn'] = $look(ADA, ['look' => 'own']);
    $out['adaStoredOwn'] = $stored(ADA);
    $out['adaFrontOwn'] = $front(ADA, ALAKOL, 1151);
    // Austin 2026-12-04: the owner's lot's house (Quarter::lotHouse), as their home street shows it, and the
    // block route's `mine` with the look (the owner's game keeps its home street in step).
    $mine = static function (int $as, string $street) use ($seams): ?array {
        $g = new Request(Method::Get, '/groddle/v1/quarter/' . $street, [], [], [], '', true, 'groddle.test');
        return json_decode((new Quarter($seams($as, $g)))->block($g, $street)->body, true)['mine'];
    };
    // A visitor's view of the owner's home (Neighbours::home, as the game asks for a visit).
    $visit = static function (int $as, int $owner) use ($seams): array {
        $g = new Request(Method::Get, '/groddle/v1/homes/' . $owner, [], [], [], '', true, 'groddle.test');
        try {
            $a = json_decode((new Neighbours($seams($as, $g)))->home($g, (string) $owner)->body, true);
            return ['house' => $a['home']['house'] ?? null, 'lotHouse' => $a['home']['lotHouse'] ?? null];
        } catch (Throwable $e) {
            return ['threw' => get_class($e) . ': ' . $e->getMessage()];
        }
    };
    $out['adaLotHouseOwn'] = Quarter::lotHouse($seams(ADA, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test')), ADA);
    $out['adaMineOwn'] = $mine(ADA, ALAKOL);
    $out['adaToPlain'] = $look(ADA, ['look' => 'plain']);
    $out['adaFrontPlain'] = $front(ADA, ALAKOL, 1151);
    $lotHouse = static fn (int $id): ?array => Quarter::lotHouse($seams($id, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test')), $id);
    // #1004: plain on the lot alone leaves the home street's own house; the pick (Customize your house) shows it.
    $out['adaLotHousePlain'] = $lotHouse(ADA);
    $out['adaMinePlain'] = $mine(ADA, ALAKOL);
    $out['adaPick'] = $look(ADA, ['homeHouse' => true]);
    $out['adaFrontPicked'] = $front(ADA, ALAKOL, 1151);
    $out['adaLotHouse'] = $lotHouse(ADA);
    $out['adaMine'] = $mine(ADA, ALAKOL);
    // The Lot look verb on a picked lot: the lot goes own, the home street keeps the lot's house.
    $out['adaToOwnPicked'] = $look(ADA, ['look' => 'own']);
    $out['adaLotHouseOwnPicked'] = $lotHouse(ADA);
    $out['adaToPlainPicked'] = $look(ADA, ['look' => 'plain']);
    $out['badPick'] = Quarter::lookChange(['homeHouse' => 'yes'])['change'];
    $out['aptPick'] = Quarter::lookRequest(['kind' => 'apartment', 'homeHouse' => true])['change'];
    $out['boClaim'] = $claim('quarter-0000000000000b11', BO, 1105, BLOCK);
    $out['boStored'] = $stored(BO);
    $out['boFront'] = $front(BO, BLOCK, 1105);
    // A row with no look on Isalan Interval Quarter (as a look switched to own leaves it): own.
    $db->execute("INSERT INTO {$lots} (street, lot, user_id, kind, claimed_at, paid) VALUES (?, ?, ?, 'lot', ?, 0)", [ALAKOL, 1108, CY, $at($now)]);
    $out['cyFront'] = $front(CY, ALAKOL, 1108);
    // Two players: Bo visits Ada's home and sees her lot's Alakol house; Ada visits Bo's (his own house).
    $out['boVisitsAda'] = $visit(BO, ADA);
    $out['adaVisitsBo'] = $visit(ADA, BO);
    // Bo makes his Marylpole Mount lot plain: his home street keeps his house (#1004) until he picks the lot's.
    $out['boToPlain'] = $look(BO, ['look' => 'plain']);
    $out['adaVisitsBoPlain'] = $visit(ADA, BO);
    $out['boPick'] = $look(BO, ['homeHouse' => true]);
    $out['adaVisitsBoPicked'] = $visit(ADA, BO);
    $out['boUnpick'] = $look(BO, ['homeHouse' => false]);
    $out['adaVisitsBoUnpicked'] = $visit(ADA, BO);
    $out['boFrontUnpicked'] = $front(BO, BLOCK, 1105);
    $out['cyLotHouse'] = $lotHouse(CY);
    // #1004 migration: a row made plain before the pick existed (no home_house given: the column's 0).
    $db->execute("INSERT INTO {$lots} (street, lot, user_id, kind, claimed_at, paid, look) VALUES (?, ?, ?, 'lot', ?, 4000, 'plain')", [BLOCK, 1125, DEE, $at($now)]);
    $out['deeLotHouse'] = $lotHouse(DEE);
    $out['deeHeld'] = Quarter::heldRow($db, DEE);
    $out['boVisitsDee'] = $visit(BO, DEE);
    // Sold, the pick goes with the lot: claimed again, the home street shows its own house.
    $out['adaRelease'] = $release('quarter-0000000000000a12', ADA);
    $out['adaLotHouseSold'] = $lotHouse(ADA);
    $out['adaReclaim'] = $claim('quarter-0000000000000a13', ADA, 1151, ALAKOL);
    $out['adaLotHouseReclaim'] = $lotHouse(ADA);
    $out['adaMineReclaim'] = $mine(ADA, ALAKOL);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
