<?php
/**
 * One house style everywhere (Austin 2026-12-05: "It shouldn't be possible to display one thing for the
 * quarter but another on your street. Let's remove the ability to present the quarter style vs your own but
 * keep the ability to pick the location/quarter style only as an option at those specific locations.").
 * Runs the site repo's signed claim and release routes (groddle-afternoon-site src/Quarter.php, as the
 * realtime server posts them: ServiceCall), its look route, its block route and the visit (Neighbours::home)
 * against a throwaway MariaDB database, the lots read from the game's own street JSON (groddle_static_root
 * the game's public/), and prints JSON (tests/house1205-one-house-style.test.js): the block's row for a lot
 * and the owner's home street a visitor sees carry the same house style (home_house: the lot's own house,
 * else the owner's Glitch house), for the owner and another player alike; a new claim (Isalan Interval's
 * too) shows the owner's style; an old game's "look" is ignored; the migration rows (a v0.93.0 plain lot:
 * look 'plain', home_house 0; a v0.94.0 pick: home_house 1) on a table that still has the old look column,
 * as the live one does (a column a later minn.json leaves out stays); a save naming a lot house it holds no
 * claim to shows none; selling takes the pick with the lot. The database (test_groddle_housestyle_<hex>) is
 * made here and dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/quarter/quarter-house-style.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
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

const PREFIX = 'wp_';
const ADA = 951;   // buys a lot on Isalan Interval Quarter, a Frog House at home
const BO = 952;    // buys one on Marylpole Mount Quarter, a Firebog House at home
const CY = 953;    // no lot; her save names Bo's lot's house (forged)
const DEE = 954;   // v0.93.0 migration: a Marylpole Mount lot made plain (look 'plain'), never picked (home_house 0)
const EVE = 955;   // v0.94.0 migration: picked her Mien Evoke lot's house for her home street (home_house 1)
const ALAKOL = 'GQRII1100BLOCK1';
const BLOCK = 'GQRMM1100BLOCK1';
const MIEN = 'GQRME1100BLOCK1';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_housestyle_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    $out['declaresLook'] = false;
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    foreach ($manifest['tables'][Quarter::TABLE] as $col) {
        $out['declaresLook'] = $out['declaresLook'] || str_starts_with($col, 'look ');
    }
    // The live table keeps the old look column (Minn leaves a column a later minn.json drops), so do we.
    if (!$out['declaresLook']) {
        $conn->query('ALTER TABLE ' . PREFIX . Quarter::TABLE . " ADD COLUMN look varchar(8) NOT NULL DEFAULT ''");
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
    $purses = [ADA => 10000, BO => 10000, CY => 10000, DEE => 10000, EVE => 10000];
    $houses = [ADA => 'frog', BO => 'firebog', CY => 'tipi', DEE => 'shipwreck', EVE => 'whimsy'];
    foreach ($purses as $id => $currants) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, "Zz P{$id}", "zz p{$id}", $at($now - 86400)]);
        $home = ['owned' => true, 'style' => 'meadow', 'house' => ['chassis' => $houses[$id], 'config' => (object) [], 'facingRight' => false]];
        // Cy's save names the house of Bo's lot (a forged lotHouse): the site reads claims, never a save.
        if ($id === CY) {
            $home['lotHouse'] = ['street' => BLOCK, 'lot' => 1105, 'sprite' => 'door_asset_house_medium_03', 'picked' => true];
        }
        $state = ['inventory' => (object) [], 'player' => ['currants' => $currants], 'systems' => ['home' => $home, 'features' => (object) []]];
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
    // The look route (Customize your house sends {"homeHouse": bool}); the answer's keys as the game reads them.
    $look = static function (int $id, array $body) use ($seams): array {
        $r = new Request(Method::Post, '/groddle/v1/quarter/look', [], [], [], (string) json_encode($body), true, 'groddle.test');
        try {
            $a = json_decode((new Quarter($seams($id, $r)))->look($r)->body, true);
            return ['status' => $a['status'] ?? null, 'homeHouse' => $a['homeHouse'] ?? null, 'hasLook' => array_key_exists('look', $a)];
        } catch (Throwable $e) {
            return ['threw' => get_class($e) . ': ' . $e->getMessage()];
        }
    };
    // What a player's game draws on the block: the lot's row from the block route, read as `$as`.
    $front = static function (int $as, string $street, int $lot) use ($seams): ?array {
        $g = new Request(Method::Get, '/groddle/v1/quarter/' . $street, [], [], [], '', true, 'groddle.test');
        foreach (json_decode((new Quarter($seams($as, $g)))->block($g, $street)->body, true)['lots'] as $row) {
            if (($row['lot'] ?? null) === $lot) {
                return ['homeHouse' => $row['homeHouse'] ?? null, 'chassis' => $row['house']['chassis'] ?? null, 'hasLook' => array_key_exists('look', $row)];
            }
        }
        return null;
    };
    $mine = static function (int $as, string $street) use ($seams): ?array {
        $g = new Request(Method::Get, '/groddle/v1/quarter/' . $street, [], [], [], '', true, 'groddle.test');
        return json_decode((new Quarter($seams($as, $g)))->block($g, $street)->body, true)['mine'];
    };
    // What a visitor's game draws on the owner's home street (Neighbours::home, as the game asks for a visit).
    $visit = static function (int $as, int $owner) use ($seams): array {
        $g = new Request(Method::Get, '/groddle/v1/homes/' . $owner, [], [], [], '', true, 'groddle.test');
        try {
            $a = json_decode((new Neighbours($seams($as, $g)))->home($g, (string) $owner)->body, true);
            return ['chassis' => $a['home']['house']['chassis'] ?? null, 'lotHouse' => $a['home']['lotHouse'] ?? null];
        } catch (Throwable $e) {
            return ['threw' => get_class($e) . ': ' . $e->getMessage()];
        }
    };
    $lots = $db->table(Quarter::TABLE);
    $stored = static fn (int $id): ?array => $db->row("SELECT look, home_house FROM {$lots} WHERE user_id = ?", [$id]);

    // A new claim shows its owner's style, on Isalan Interval Quarter too (no "plain" start any more).
    $out['adaClaim'] = $claim('quarter-0000000000000a11', ADA, 1151, ALAKOL);
    $out['adaStored'] = $stored(ADA);
    $out['adaFront'] = $front(BO, ALAKOL, 1151);
    $out['adaMine'] = $mine(ADA, ALAKOL);
    $out['boClaim'] = $claim('quarter-0000000000000b11', BO, 1105, BLOCK);
    $out['boFront'] = $front(ADA, BLOCK, 1105);
    $out['adaVisitsBo'] = $visit(ADA, BO);
    // Ada picks her lot's Alakol house in Customize your house: her home street and her lot both show it, to Bo too.
    $out['adaPick'] = $look(ADA, ['homeHouse' => true]);
    $out['adaFrontPicked'] = $front(BO, ALAKOL, 1151);
    $out['adaFrontPickedOwn'] = $front(ADA, ALAKOL, 1151);
    $out['boVisitsAda'] = $visit(BO, ADA);
    $out['adaMinePicked'] = $mine(ADA, ALAKOL);
    // An older game's Lot look verb: "look" is ignored (alone, nothing to change; beside a sign change, dropped).
    $out['oldLookAlone'] = $look(ADA, ['look' => 'own']);
    $out['oldLookWithSign'] = $look(ADA, ['look' => 'own', 'showName' => false]);
    $out['adaFrontAfterOldLook'] = $front(BO, ALAKOL, 1151);
    // #1026: her lot's name now hidden, a visitor gets the lot's house alone, never its street and number; she gets both.
    $out['boVisitsAdaHidden'] = $visit(BO, ADA);
    $out['adaVisitsAdaHidden'] = $visit(ADA, ADA);
    $out['guestVisitsAdaHidden'] = $visit(0, ADA);
    // Back to her Frog House: both places again.
    $out['adaUnpick'] = $look(ADA, ['homeHouse' => false]);
    $out['adaFrontUnpicked'] = $front(BO, ALAKOL, 1151);
    $out['boVisitsAdaUnpicked'] = $visit(BO, ADA);
    $out['badPick'] = Quarter::lookChange(['homeHouse' => 'yes'])['change'];
    $out['aptPick'] = Quarter::lookRequest(['kind' => 'apartment', 'homeHouse' => true])['change'];
    $out['noLot'] = $look(CY, ['homeHouse' => true]);
    // Cy's forged save: no claim, so no lot house shown.
    $out['boVisitsCy'] = $visit(BO, CY);
    // Migration rows, as v0.93.0 and v0.94.0 left them on the live table.
    $db->execute("INSERT INTO {$lots} (street, lot, user_id, kind, claimed_at, paid, look, home_house) VALUES (?, ?, ?, 'lot', ?, 4000, 'plain', 0)", [BLOCK, 1125, DEE, $at($now)]);
    $db->execute("INSERT INTO {$lots} (street, lot, user_id, kind, claimed_at, paid, look, home_house) VALUES (?, ?, ?, 'lot', ?, 4000, '', 1)", [MIEN, 1135, EVE, $at($now)]);
    $out['deeFront'] = $front(BO, BLOCK, 1125);
    $out['deeVisit'] = $visit(BO, DEE);
    $out['deeHeld'] = Quarter::heldRow($db, DEE);
    $out['eveFront'] = $front(BO, MIEN, 1135);
    $out['eveVisit'] = $visit(BO, EVE);
    $out['eveHeld'] = Quarter::heldRow($db, EVE);
    // Sold, the pick goes with the lot; claimed again, the Frog House shows in both places.
    $look(ADA, ['homeHouse' => true]);
    $out['adaRelease'] = $release('quarter-0000000000000a12', ADA);
    $out['boVisitsAdaSold'] = $visit(BO, ADA);
    $out['adaReclaim'] = $claim('quarter-0000000000000a13', ADA, 1151, ALAKOL);
    $out['adaFrontReclaim'] = $front(BO, ALAKOL, 1151);
    $out['boVisitsAdaReclaim'] = $visit(BO, ADA);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
