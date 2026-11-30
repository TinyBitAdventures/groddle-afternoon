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
    $box = static fn (int $id, ?string $class, int $count): array => ['id' => $id, 'classTsid' => 'bag_furniture_sdb', 'x' => 100 * $id, 'y' => 300] + ($class === null ? [] : ['display' => ['classTsid' => $class, 'count' => $count]]);
    // A home with house boxes ($house) and Tower floors ($tower: floor => boxes); floors: how many the Tower has.
    $home = static function (array $house, array $tower = [], int $floors = 3, array $extra = []) {
        $towerDecor = [];
        for ($f = 0; $f < max($floors, $tower === [] ? 0 : max(array_keys($tower)) + 1); $f++) {
            $towerDecor[] = ['placed' => $tower[$f] ?? [], 'storage' => (object) []];
        }
        return array_replace_recursive([
            'inventory' => (object) [],
            'player' => ['currants' => 0, 'level' => 20],
            'systems' => ['home' => ['owned' => true], 'features' => [
                'homes' => ['decor' => ['placed' => $house, 'storage' => (object) []], 'towerDecor' => $towerDecor],
                'home-tower' => $floors > 0 ? ['built' => true, 'floors' => $floors] : ['built' => false],
            ]],
        ], $extra);
    };
    $t = static fn (int $floor, int $id): int => LedgerBoxes::towerUid($floor, $id);
    // Who sells what (owner => [name, save, [[uid, class, price, selling]]]).
    $people = [
        ME => ['Searcher', $home([], [0 => [$box(1, 'apple', 4)]]), [[$t(0, 1), 'apple', 9, 1]]],
        // The same piece id on the house floor and on Tower floor 1: two different boxes.
        3 => ['Plum Seller', $home([$box(1, 'apple', 50)], [1 => [$box(1, 'apple', 6), $box(2, 'plum', 3), $box(3, 'apple', 2)]]), [[1, 'apple', 1, 1], [$t(1, 1), 'apple', 12, 1], [$t(1, 2), 'plum', 5, 1], [$t(1, 3), 'apple', 30, 0]]],
        4 => ['Cheap Apples', $home([], [2 => [$box(5, 'apple', 10)]]), [[$t(2, 5), 'apple', 3, 1]]],
        5 => ['Sold Out', $home([], [0 => [$box(1, null, 0)]]), [[$t(0, 1), 'apple', 2, 1]]],
        6 => ['House Only', $home([$box(7, 'apple', 4)], [], 0), [[7, 'apple', 1, 1]]],          // a box inside the house: not listed
        14 => ['Taken Down', $home([], [0 => [$box(1, 'apple', 4)]], 0), [[$t(0, 1), 'apple', 1, 1]]], // the Tower is gone
        15 => ['Lost Floor', $home([], [4 => [$box(1, 'apple', 4)]], 3), [[$t(4, 1), 'apple', 1, 1]]], // floor 4 of a 3-floor Tower
        7 => ['Blocks You', $home([], [0 => [$box(1, 'apple', 5)]]), [[$t(0, 1), 'apple', 1, 1]]],
        8 => ['In Tutorial', $home([], [0 => [$box(1, 'apple', 5)]], 3, ['systems' => ['features' => ['newxp' => ['status' => 'active']]]]), [[$t(0, 1), 'apple', 1, 1]]],
        9 => ['No House', $home([], [0 => [$box(1, 'apple', 5)]], 3, ['systems' => ['home' => ['owned' => false]]]), [[$t(0, 1), 'apple', 1, 1]]],
        10 => ['Retired', $home([], [0 => [$box(1, 'apple', 5)]]), [[$t(0, 1), 'apple', 1, 1]]],
        11 => ['Suspended', $home([], [0 => [$box(1, 'apple', 5)]]), [[$t(0, 1), 'apple', 1, 1]]],
        12 => ['Pending Buy', $home([], [0 => [$box(1, 'apple', 5)]]), [[$t(0, 1), 'apple', 7, 1]]],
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

    // Seed each ledger from its save (the Tower boxes' things count as the owner's), then purchases.
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $people, $now): void {
        foreach (array_keys($people) as $id) {
            $ledger->lock($id, $now);
        }
    });
    $rich = 13;
    $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$rich, $saveOf($home([], [], 0, ['player' => ['currants' => 500]])), $stamp()]);
    Ledger::atomically($db, fn () => $ledger->lock($rich, $now));
    // A Tower box sells to a visitor (the server checked they stand on that floor): 2 of Pending Buy's 5.
    $out['pendingBuy'] = Ledger::atomically($db, fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), $rich, 12, $t(0, 1), 2, 7, $now));
    $out['afterTowerBuy'] = ['buyer' => $ledger->peek($rich), 'owner' => $ledger->peek(12)];
    // Plum Seller's house box (id 1) and Tower floor 1 box (id 1) are two boxes, at two prices.
    $out['houseBox'] = Ledger::atomically($db, fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), $rich, 3, 1, 1, 1, $now));
    $out['towerBox'] = Ledger::atomically($db, fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), $rich, 3, $t(1, 1), 1, 12, $now));
    $out['wrongPrice'] = Ledger::atomically($db, fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), $rich, 3, $t(1, 1), 1, 1, $now));
    $out['mine3'] = LedgerBoxes::mine($db, 3)['boxes'];
    // The owner, offline, loads: each purchase came out of that very box, the Tower's from its floor.
    $entries = ['playerState' => json_encode($home([$box(1, 'apple', 50)], [1 => [$box(1, 'apple', 6), $box(2, 'plum', 3), $box(3, 'apple', 2)]]))];
    foreach (LedgerBoxes::pending($db, 3) as $o) {
        $entries = LedgerBoxes::catchUp($db, $entries, 3, ['trade' => $o['op'] . '-o', 'gave' => '', 'got' => '']);
    }
    $st = json_decode($entries['playerState'], true);
    $out['caughtUp3'] = ['house' => $st['systems']['features']['homes']['decor']['placed'][0]['display']['count'], 'tower1' => $st['systems']['features']['homes']['towerDecor'][1]['placed'][0]['display']['count']];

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
