<?php
/**
 * A Storage Display Box still holding stock of a class that may not trade (soulbound or no_trade, here
 * the Greeter Twig, tradeable until 2026-12-01) against a throwaway MariaDB database
 * (groddle-afternoon-site src/LedgerBoxes.php buy): nobody can buy it, and it stays in the box; nor is it
 * listed for sale (LedgerBoxes::shown, BoxSellers::find; G1353).
 * Printed as JSON for tests/r64-untradeable-box.test.js; the database (test_groddle_sdbx_<hex>) is
 * dropped at the end.
 *
 *   php tests/fixtures/home-storage/untradeable-box.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\BoxSellers;
use Groddle\Minn\Economy;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerBoxes;
use Groddle\Minn\Neighbours;
use Minn\Db;

const PREFIX = 'wp_';
const OWNER = 7;
const BUYER = 9;
const TWIG = 'greeter_twig';

$name = 'test_groddle_sdbx_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach (['groddle_ledger', 'groddle_ledger_items', 'groddle_trades', 'groddle_ledger_log', 'groddle_mp_saves', 'groddle_ignores', 'groddle_house_keys', 'groddle_furniture_sales', 'groddle_home_boxes', 'groddle_home_box_ops', 'groddle_ledger_credited', 'groddle_ledger_outcomes', 'groddle_players'] as $t) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . 'users (ID bigint(20) unsigned NOT NULL, user_login varchar(60) NOT NULL, display_name varchar(250) NOT NULL, PRIMARY KEY (ID))');
    $conn->query('INSERT INTO ' . PREFIX . "users (ID, user_login, display_name) VALUES (7, 'player-7', 'Ada')");
    $db = new Db($conn, PREFIX);
    $now = time();
    $saveOf = static fn (array $state): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
    $house = static fn (array $placed, int $currants = 0): array => [
        'inventory' => (object) [],
        'player' => ['currants' => $currants],
        'systems' => ['home' => ['owned' => true], 'features' => ['homes' => ['decor' => ['placed' => $placed, 'storage' => (object) []]]]],
    ];
    $placed = [
        ['id' => 4, 'classTsid' => 'bag_furniture_sdb', 'x' => 600, 'y' => 500, 'display' => ['classTsid' => TWIG, 'count' => 1]],
        ['id' => 6, 'classTsid' => 'bag_furniture_sdb', 'x' => 700, 'y' => 500, 'display' => ['classTsid' => 'apple', 'count' => 2]],
    ];
    foreach ([OWNER => $house($placed), BUYER => $house([], 100)] as $id => $state) {
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveOf($state), gmdate('Y-m-d H:i:s')]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    $run(function () use ($ledger, $now): void {
        foreach ([OWNER, BUYER] as $id) {
            $ledger->lock($id, $now);
        }
    });
    // The box went on sale while the Twig still traded: its ledger row and the box's price are from then.
    $stamp = gmdate('Y-m-d H:i:s', $now);
    $db->execute('INSERT INTO ' . $db->table(Ledger::ITEMS) . ' (user_id, class_tsid, count) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE count = 1', [OWNER, TWIG]);
    $db->execute('INSERT INTO ' . $db->table(LedgerBoxes::TABLE) . ' (owner_id, uid, class_tsid, price, selling, income, updated_at) VALUES (?, 4, ?, 5, 1, 0, ?)', [OWNER, TWIG, $stamp]);
    LedgerBoxes::setPrice($db, OWNER, 6, 3, $now);
    $out['tradeable'] = [Economy::shared()->tradeable(TWIG), Economy::shared()->tradeable('apple')];
    $out['stockBefore'] = LedgerBoxes::stockOf($db, OWNER, Neighbours::state($db, OWNER), 4, TWIG);
    // G1353: what a visitor's house view lists for sale, and Find Sellers for the Twig.
    $out['shown'] = LedgerBoxes::shown($db, OWNER, Neighbours::state($db, OWNER));
    // calls1203: the owner's own list (GET homes/boxes) says the Twig box is not for sale.
    $out['mine'] = array_map(static fn (array $b): array => array_intersect_key($b, array_flip(['uid', 'class', 'selling', 'untradeable'])), LedgerBoxes::mine($db, OWNER)['boxes']);
    try {
        $out['sellersTwig'] = BoxSellers::find($db, BUYER, TWIG);
    } catch (Throwable $e) {
        $out['sellersTwig'] = 'error: ' . $e->getMessage();
    }
    $out['buyTwig'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), BUYER, OWNER, 4, 1, 5, $now));
    $peek = static fn (int $id, string $c): int => (int) (((array) ($ledger->peek($id)['items'] ?? []))[$c] ?? 0);
    $out['after'] = [
        'buyerTwig' => (int) ($db->value('SELECT count FROM ' . $db->table(Ledger::ITEMS) . ' WHERE user_id = ? AND class_tsid = ?', [BUYER, TWIG]) ?? 0),
        'ownerTwig' => (int) ($db->value('SELECT count FROM ' . $db->table(Ledger::ITEMS) . ' WHERE user_id = ? AND class_tsid = ?', [OWNER, TWIG]) ?? 0),
        'buyerCurrants' => (int) ($ledger->peek(BUYER)['currants'] ?? 0),
        'stock' => LedgerBoxes::stockOf($db, OWNER, Neighbours::state($db, OWNER), 4, TWIG),
        'box' => $db->row('SELECT class_tsid, price, selling FROM ' . $db->table(LedgerBoxes::TABLE) . ' WHERE owner_id = ? AND uid = 4', [OWNER]),
        'ops' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(LedgerBoxes::OPS)),
    ];
    $out['buyApple'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), BUYER, OWNER, 6, 1, 3, $now));
    $out['buyerApples'] = $peek(BUYER, 'apple');
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
