<?php
/**
 * Runs the site repo's Find Sellers search (groddle-afternoon-site
 * src/BoxSellers.php, over LedgerBoxes and the saves it reads) against a
 * throwaway MariaDB database and prints what it answered as JSON
 * (tests/find-sellers-site.test.js). The database is made here
 * (test_groddle_sellers_<hex>, from the site's minn.json declarations) and
 * dropped at the end; nothing else is touched.
 *
 *   php tests/fixtures/box-sellers/sellers.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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
use Minn\Db;

const PREFIX = 'wp_';
const ME = 2;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_sellers_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach (['groddle_ledger', 'groddle_ledger_items', 'groddle_trades', 'groddle_ledger_log', 'groddle_mp_saves', 'groddle_ignores', 'groddle_house_keys', 'groddle_furniture_sales', 'groddle_home_boxes', 'groddle_home_box_ops', 'groddle_ledger_credited', 'groddle_ledger_outcomes', 'groddle_players', 'groddle_character_logins', 'groddle_bans'] as $t) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $db = new Db($conn, PREFIX);
    $now = time();
    $stamp = static fn (int $ago = 0): string => gmdate('Y-m-d H:i:s', $now - $ago);

    $saveOf = static fn (array $state): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
    $box = static fn (int $id, ?string $class, int $count): array => ['id' => $id, 'classTsid' => 'bag_furniture_sdb', 'x' => 100 * $id, 'y' => 500] + ($class === null ? [] : ['display' => ['classTsid' => $class, 'count' => $count]]);
    $house = static function (array $placed, array $extra = []) {
        return array_replace_recursive([
            'inventory' => (object) [],
            'player' => ['currants' => 0, 'level' => 12],
            'systems' => ['home' => ['owned' => true], 'features' => ['homes' => ['decor' => ['placed' => $placed, 'storage' => (object) []]]]],
        ], $extra);
    };
    // Who sells what (owner => [name, save, [[uid, class, price, selling]]]).
    $people = [
        ME => ['Searcher', $house([$box(1, 'apple', 4)]), [[1, 'apple', 9, 1]]],
        3 => ['Plum Seller', $house([$box(1, 'apple', 6), $box(2, 'plum', 3), $box(3, 'apple', 2)]), [[1, 'apple', 12, 1], [2, 'plum', 5, 1], [3, 'apple', 30, 0]]],
        4 => ['Cheap Apples', $house([$box(5, 'apple', 10)]), [[5, 'apple', 3, 1]]],
        5 => ['Sold Out', $house([$box(1, null, 0)]), [[1, 'apple', 2, 1]]],
        6 => ['Upstairs', $house([]), [[7, 'apple', 4, 1]]],                       // the box is not on the ground floor any more
        7 => ['Blocks You', $house([$box(1, 'apple', 5)]), [[1, 'apple', 1, 1]]],
        8 => ['In Tutorial', $house([$box(1, 'apple', 5)], ['systems' => ['features' => ['newxp' => ['status' => 'active']]]]), [[1, 'apple', 1, 1]]],
        9 => ['No House', $house([$box(1, 'apple', 5)], ['systems' => ['home' => ['owned' => false]]]), [[1, 'apple', 1, 1]]],
        10 => ['Retired', $house([$box(1, 'apple', 5)]), [[1, 'apple', 1, 1]]],
        11 => ['Suspended', $house([$box(1, 'apple', 5)]), [[1, 'apple', 1, 1]]],
        12 => ['Pending Buy', $house([$box(1, 'apple', 5)]), [[1, 'apple', 7, 1]]],
    ];
    foreach ($people as $id => [$who, $state, $rows]) {
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveOf($state), $stamp()]);
        $db->execute('INSERT INTO ' . $db->table('groddle_players') . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $who, strtolower($who), $stamp()]);
        foreach ($rows as $i => [$uid, $class, $price, $selling]) {
            $db->execute('INSERT INTO ' . $db->table(LedgerBoxes::TABLE) . ' (owner_id, uid, class_tsid, price, selling, income, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?)', [$id, $uid, $class, $price, $selling, $stamp(100 - $i)]);
        }
    }
    $db->execute('INSERT INTO ' . $db->table('groddle_ignores') . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [7, ME, $stamp()]);
    $db->execute('INSERT INTO ' . $db->table('groddle_character_logins') . ' (user_id, login_id, created_at, retired_at) VALUES (?, ?, ?, ?)', [10, 3, $stamp(), $stamp()]);
    $db->execute('INSERT INTO ' . $db->table('groddle_bans') . ' (user_id, reason, admin_user_id, created_at) VALUES (?, ?, 1, ?)', [11, 'test', $stamp()]);

    // Seed each ledger from its save, then a purchase from Pending Buy's box their save has not applied yet.
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $people, $now): void {
        foreach (array_keys($people) as $id) {
            $ledger->lock($id, $now);
        }
    });
    $rich = 13;
    $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$rich, $saveOf($house([], ['player' => ['currants' => 500]])), $stamp()]);
    Ledger::atomically($db, fn () => $ledger->lock($rich, $now));
    $out['pendingBuy'] = Ledger::atomically($db, fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), $rich, 12, 1, 2, 7, $now));

    $out['apple'] = BoxSellers::find($db, ME, 'apple');
    $out['applePage2'] = BoxSellers::find($db, ME, 'apple', 2, 2);
    $out['applePage1of2'] = BoxSellers::find($db, ME, 'apple', 1, 2);
    $out['plum'] = BoxSellers::find($db, ME, 'plum');
    $out['nobody'] = BoxSellers::find($db, ME, 'cherry');
    // Someone the blocker does not block sees the blocker's box.
    $out['asOther'] = array_map(static fn (array $s): string => $s['owner']['name'], BoxSellers::find($db, 4, 'apple')['sellers']);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = true;
}
echo json_encode($out);
