<?php
/**
 * Housing prices (Austin 2026-11-30): a Quarter lot costs currants and selling it back pays 80% of
 * what was paid. Runs the site repo's signed quarter routes (groddle-afternoon-site src/Quarter.php
 * claim and release, as the realtime server posts them: ServiceCall) and its block route against a
 * throwaway MariaDB database, the price read from the game's own street JSON (groddle_static_root
 * the game's public/), and prints what happened as JSON (tests/housing-prices.test.js): a claim with
 * too few currants refused and nothing written, a claim paid out of the ledger with its row in one
 * transaction, the same op asked twice answered once, a sale paying 80% back, a lot held from when
 * lots were free selling for nothing, and a claim whose last write fails leaving nothing behind. The
 * database (test_groddle_quarterprice_<hex>) is made here and dropped at the end. The players are
 * made-up fixtures.
 *
 *   php tests/fixtures/quarter/quarter-prices.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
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
const ADA = 941;   // one currant short of a lot
const BO = 942;    // buys one and sells it back
const CY = 943;    // holds a lot from when lots were free
const DI = 944;    // a claim whose last write fails
const BLOCK = 'GQRMM1100BLOCK1';
const FLOOR = 'GNV6EBBIS2V2JB8';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_quarterprice_' . bin2hex(random_bytes(4));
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

    // —— Four characters with a home street, each save holding its purse ——
    $purses = [ADA => 3999, BO => 10000, CY => 500, DI => 9000];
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
    $purse = static fn (int $id): ?int => ($p = $ledger->peek($id)) === null ? null : (int) $p['currants'];
    $out['seeded'] = array_map($purse, array_combine(array_keys($purses), array_keys($purses)));

    // Cy's lot from before prices: a row with no paid (the column's default 0).
    $db->execute('INSERT INTO ' . $db->table(Quarter::TABLE) . ' (street, lot, user_id, claimed_at) VALUES (?, ?, ?, ?)', [BLOCK, 1195, CY, $at($now - 3600)]);

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    // As the realtime server posts it (quarter.go quarterAsk): signed with the shared secret.
    $post = static function (string $route, array $body) use ($seams): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        $q = new Quarter($seams(0, $r));
        try {
            $res = $route === Quarter::CLAIM ? $q->claimRoute($r) : $q->releaseRoute($r);
            $a = json_decode($res->body, true);
            unset($a['lots']);
            return ['http' => $res->status] + $a;
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        } catch (Throwable $e) {
            return ['threw' => get_class($e)];
        }
    };
    $claim = static fn (string $op, int $id, int $lot, string $street = BLOCK, array $extra = []): array => $post(Quarter::CLAIM, ['op' => $op, 'id' => $id, 'street' => $street, 'lot' => $lot] + $extra);
    $release = static fn (string $op, int $id): array => $post(Quarter::RELEASE, ['op' => $op, 'id' => $id]);
    $lots = $db->table(Quarter::TABLE);
    $ops = $db->table(Quarter::OPS);
    $trades = $db->table(Ledger::TRADES);
    $row = static fn (int $id): ?array => $db->row("SELECT street, lot, paid FROM {$lots} WHERE user_id = ?", [$id]);
    $count = static fn (string $t, string $where, array $args): int => (int) $db->value("SELECT COUNT(*) FROM {$t} WHERE {$where}", $args);
    $trade = static fn (string $op): ?array => $db->row("SELECT status, a_id, b_id, a_gave, b_gave FROM {$trades} WHERE trade_id = ?", [$op]);

    // —— Ada: 3,999 currants, a 4,000 lot: refused, nothing written ——
    $out['adaShort'] = $claim('quarter-00000000000000a1', ADA, 1105);
    $out['adaAfter'] = ['row' => $row(ADA), 'purse' => $purse(ADA), 'ops' => $count($ops, 'user_id = ?', [ADA]), 'trades' => $count($trades, 'a_id = ?', [ADA])];

    // —— Bo: buys 1115 (asking a price of 1 in the request changes nothing), asked again with the same op ——
    $out['boBuy'] = $claim('quarter-00000000000000b1', BO, 1115, BLOCK, ['price' => 1, 'currants' => 1]);
    $out['boBuyAgain'] = $claim('quarter-00000000000000b1', BO, 1115);
    $out['boHeld'] = ['row' => $row(BO), 'purse' => $purse(BO), 'trade' => $trade('quarter-00000000000000b1'), 'trades' => $count($trades, 'a_id = ?', [BO])];
    // The block route: Bo's own lot and what it cost, for the game's sell verb.
    $g = new Request(Method::Get, '/groddle/v1/quarter/' . BLOCK, [], [], [], '', true, 'groddle.test');
    $out['boMine'] = json_decode((new Quarter($seams(BO, $g)))->block($g, BLOCK)->body, true)['mine'];
    // The lot he holds, asked again under a new op: settled, nothing charged.
    $out['boOwnAgain'] = $claim('quarter-00000000000000b2', BO, 1115);
    $out['boPurseAfterOwn'] = $purse(BO);

    // —— Bo sells it back: 80% of 4,000; the same op again pays once ——
    $out['boSell'] = $release('quarter-00000000000000b3', BO);
    $out['boSellAgain'] = $release('quarter-00000000000000b3', BO);
    $out['boSold'] = ['row' => $row(BO), 'purse' => $purse(BO), 'trade' => $trade('quarter-00000000000000b3')];
    // A new op with no lot: refused.
    $out['boSellNone'] = $release('quarter-00000000000000b4', BO);
    // An apartment costs Apartment 1's 1,500.
    $out['boApartment'] = $claim('quarter-00000000000000b5', BO, 110, FLOOR);
    $out['boApartmentPurse'] = $purse(BO);

    // —— Cy: a lot held from when lots were free sells for nothing, and no trade is written ——
    $out['cySell'] = $release('quarter-00000000000000c1', CY);
    $out['cySold'] = ['row' => $row(CY), 'purse' => $purse(CY), 'trades' => $count($trades, 'a_id = ?', [CY])];

    // —— Di: the claim's last write (its op's record) fails: the row and the charge go with it ——
    $db->execute("INSERT INTO {$ops} (op, user_id, kind, street, lot, currants, at) VALUES (?, ?, 'claim', ?, ?, 0, ?)", ['quarter-00000000000000d1', ADA, BLOCK, 1105, $at($now)]);
    $out['diFails'] = $claim('quarter-00000000000000d1', DI, 1125);
    $out['diAfter'] = ['row' => $row(DI), 'purse' => $purse(DI), 'trade' => $trade('quarter-00000000000000d1')];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
