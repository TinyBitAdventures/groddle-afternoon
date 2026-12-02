<?php
/**
 * #922: a Storage Display Box of tools, each with its own wear, against a throwaway MariaDB database
 * (groddle-afternoon-site src/LedgerBoxes.php): what a visitor is shown, a buy that names the tools
 * it was shown, a buy refused because the box changed, the buyer's and the owner's catch-up of a
 * missed op, and a box of plain things as before. Printed as JSON for
 * tests/display-box-tools-922.test.js; the database (test_groddle_sdbt_<hex>) is dropped at the end.
 *
 *   php tests/fixtures/home-storage/tool-box.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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

use Groddle\Minn\Economy;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerBoxes;
use Groddle\Minn\LedgerMath;
use Groddle\Minn\Neighbours;
use Minn\Db;

const PREFIX = 'wp_';
const OWNER = 7;
const BUYER = 9;

$name = 'test_groddle_sdbt_' . bin2hex(random_bytes(4));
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
    $house = static fn (array $placed, int $currants = 0): array => [
        'inventory' => (object) [],
        'player' => ['currants' => $currants],
        'systems' => ['home' => ['owned' => true], 'features' => ['homes' => ['decor' => ['placed' => $placed, 'storage' => (object) []]]]],
    ];
    $entriesOf = static fn (array $state): array => ['playerState' => (string) json_encode($state)];
    $saveOf = static fn (array $state): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $entriesOf($state)]);
    // Three Picks in the box, in the order they went in: a worn one (40), a new one, a nearly broken one (7).
    $owner = $house([
        ['id' => 4, 'classTsid' => 'bag_furniture_sdb', 'x' => 600, 'y' => 500, 'display' => ['classTsid' => 'pick', 'count' => 3, 'points' => [40, null, 7]]],
        ['id' => 6, 'classTsid' => 'bag_furniture_sdb', 'x' => 700, 'y' => 500, 'display' => ['classTsid' => 'apple', 'count' => 2]],
    ]);
    $buyer = $house([], 500);
    foreach ([OWNER => $owner, BUYER => $buyer] as $id => $state) {
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveOf($state), gmdate('Y-m-d H:i:s')]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    $run(function () use ($ledger, $now): void {
        foreach ([OWNER, BUYER] as $id) {
            $ledger->lock($id, $now);
        }
    });
    LedgerBoxes::setPrice($db, OWNER, 4, 25, $now);
    LedgerBoxes::setPrice($db, OWNER, 6, 3, $now);
    $shownNow = static fn (): array => LedgerBoxes::shown($db, OWNER, Neighbours::state($db, OWNER));
    $out['ownerPicks'] = (int) ($db->value('SELECT count FROM ' . $db->table(Ledger::ITEMS) . ' WHERE user_id = ? AND class_tsid = ?', [OWNER, 'pick']) ?? 0);
    $out['shown'] = $shownNow();

    // A buy that names other tools than the box starts with (the order changed under it): refused, nothing moves.
    $out['changed'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), BUYER, OWNER, 4, 2, 25, $now, [null, 40]));
    $out['opsAfterChanged'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(LedgerBoxes::OPS));

    // The two the store showed first: exactly those.
    $op = 'sdb-' . bin2hex(random_bytes(8));
    $out['bought'] = $run(fn () => LedgerBoxes::buy($db, $ledger, $op, BUYER, OWNER, 4, 2, 25, $now, [40, null]));
    $out['again'] = $run(fn () => LedgerBoxes::buy($db, $ledger, $op, BUYER, OWNER, 4, 2, 25, $now, [40, null]));
    $out['shownAfter'] = $shownNow();
    $trades = $db->table(Ledger::TRADES);
    $out['buyerTrade'] = json_decode((string) $db->value("SELECT b_gave FROM {$trades} WHERE trade_id = ?", [$op]), true);
    $out['ownerTrade'] = json_decode((string) $db->value("SELECT a_gave FROM {$trades} WHERE trade_id = ?", [$op . '-o']), true);
    $out['opPoints'] = json_decode((string) $db->value('SELECT points FROM ' . $db->table(LedgerBoxes::OPS) . ' WHERE op = ?', [$op]), true);

    // A save that missed its side: the buyer's Picks come with their wear, the owner's box loses the front two.
    $buyerEntries = LedgerBoxes::catchUpBuyer($db, $entriesOf($buyer), BUYER, ['trade' => $op, 'gave' => ['items' => [], 'currants' => 50], 'got' => ['items' => ['pick' => 2], 'currants' => 0]]);
    $bs = json_decode($buyerEntries['playerState'], true);
    $out['buyerSave'] = ['picks' => $bs['inventory']['pick'] ?? 0, 'copies' => $bs['systems']['tools']['condition']['pick']['copies'] ?? null, 'currants' => $bs['player']['currants'] ?? null, 'applied' => in_array($op, $bs['systems']['features']['trade']['applied'] ?? [], true)];
    $ownerEntries = LedgerBoxes::catchUp($db, $entriesOf($owner), OWNER, ['trade' => $op . '-o', 'gave' => ['items' => ['pick' => 2], 'currants' => 0], 'got' => ['items' => [], 'currants' => 0]]);
    $os = json_decode($ownerEntries['playerState'], true);
    $out['ownerBox'] = $os['systems']['features']['homes']['decor']['placed'][0]['display'] ?? null;
    $out['isSides'] = [LedgerBoxes::isBuyerSide($op), LedgerBoxes::isBuyerSide($op . '-o'), LedgerBoxes::isOwnerSide($op . '-o')];

    // An older client names none: it gets the next one in the box, and the answer still says which.
    $out['plainClient'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), BUYER, OWNER, 4, 1, 25, $now));

    // A box of plain things is as before: no points shown, none answered, the trade a count.
    $apple = 'sdb-' . bin2hex(random_bytes(8));
    $out['apple'] = $run(fn () => LedgerBoxes::buy($db, $ledger, $apple, BUYER, OWNER, 6, 1, 3, $now));
    $out['appleTrade'] = json_decode((string) $db->value("SELECT b_gave FROM {$trades} WHERE trade_id = ?", [$apple]), true);
    $out['shownEnd'] = $shownNow();
    $out['ledger'] = [
        'buyerPicks' => (int) ($db->value('SELECT count FROM ' . $db->table(Ledger::ITEMS) . ' WHERE user_id = ? AND class_tsid = ?', [BUYER, 'pick']) ?? 0),
        'buyerCurrants' => (int) ($ledger->peek(BUYER)['currants'] ?? 0),
    ];
    $out['goods'] = LedgerMath::goods($out['buyerTrade']);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
