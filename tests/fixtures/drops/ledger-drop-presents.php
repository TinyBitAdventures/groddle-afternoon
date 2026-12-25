<?php
/**
 * Runs the site repo's shared presents (groddle-afternoon-site src/LedgerDrop.php settleBox, give) against a
 * throwaway MariaDB database and prints what happened as JSON (tests/street-presents.test.js): the box and what is
 * in it leave one ledger and reach the other once, a retry moves nothing, the wear a dropper claims is checked, and
 * a save that missed either side catches up. The database is made here (test_groddle_presents_<hex>, from the
 * site's minn.json declarations) and dropped at the end.
 *
 *   php tests/fixtures/drops/ledger-drop-presents.php <engine public/minn> <groddle-afternoon-site> run <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $mode, $host, $user, $pass] = $argv;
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
use Groddle\Minn\LedgerDrop;
use Groddle\Minn\LedgerMath;
use Minn\Db;

const PREFIX = 'wp_';
const ADA = 7;
const BO = 9;
const CY = 11;
const STREET = 'LA5101HF7F429V';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_presents_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach (['groddle_ledger', 'groddle_ledger_items', 'groddle_trades', 'groddle_ledger_log', 'groddle_mp_saves', 'groddle_drops', 'groddle_ledger_credited', 'groddle_ledger_outcomes'] as $t) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $db = new Db($conn, PREFIX);
    $now = time();
    $w2 = ['id' => 'w2', 'items' => [['c' => 'cherry', 'n' => 3], ['c' => 'pick', 'n' => 1, 'r' => 40]], 'at' => 1];
    $w3 = ['id' => 'w3', 'items' => [['c' => 'apple', 'n' => 2]], 'at' => 2];
    $states = [
        ADA => ['inventory' => ['bag_gift_box_wrapped' => 2, 'plank' => 4], 'player' => ['currants' => 0], 'systems' => ['features' => ['gifts' => ['boxes' => [$w2, $w3], 'next' => 4]]]],
        BO => ['inventory' => ['plank' => 1], 'player' => ['currants' => 0]],
        CY => ['inventory' => ['plank' => 1], 'player' => ['currants' => 0]],
    ];
    $entries = [];
    foreach ($states as $id => $state) {
        $entries[$id] = ['playerState' => (string) json_encode($state)];
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $entries[$id]]), gmdate('Y-m-d H:i:s')]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    $run(function () use ($ledger, $now): void {
        foreach ([ADA, BO, CY] as $id) {
            $ledger->lock($id, $now);
        }
    });
    $held = static function (int $id) use ($ledger): array {
        $items = array_map('intval', (array) ($ledger->peek($id)['items'] ?? []));
        ksort($items);
        return $items;
    };
    $op = static fn (): string => 'drop-' . bin2hex(random_bytes(8));
    $call = static fn (string $id, array $box, array $more = []): ?array => LedgerDrop::call($more + ['op' => $id, 'id' => ADA, 'street' => STREET, 'x' => 100, 'y' => 620, 'item' => ['c' => 'bag_gift_box_wrapped', 'n' => 1], 'box' => $box, 'ref' => 'w2']);
    $drop = static fn (?array $d) => $d === null ? null : $run(fn () => LedgerDrop::settle($db, $ledger, $d, $now));
    $give = static fn (string $id, int $who, string $why = 'pickup', ?int $n = null, ?int $from = null) => $run(fn () => LedgerDrop::give($db, $ledger, $id, $who, $why, $now, $n, $from));
    $out['start'] = $held(ADA);

    // —— Ada sets one down (claiming a fresher pick than she has), and the server asks twice ——
    $a = $op();
    $claim = $call($a, [['c' => 'cherry', 'n' => 3], ['c' => 'pick', 'n' => 1, 'r' => 100]]);
    $out['drop'] = $drop($claim);
    $out['afterDrop'] = $held(ADA);
    $out['dropAgain'] = $drop($claim);
    $out['afterDropAgain'] = $held(ADA);
    $rows = $db->rows('SELECT id, dropper_id, street, x, y, floated, class_tsid, count, points, tag, created_at FROM ' . $db->table(LedgerDrop::TABLE));
    $out['list'] = LedgerDrop::stacksOut($rows, [ADA => 'Ada']);
    $out['part'] = $give($a, BO, 'pickup', 1, 2);
    $out['steal'] = $give($a, BO, 'return');

    // —— Ada's save missed the answer: a load takes that very box out ——
    $out['adaMissed'] = LedgerDrop::unapplied($db, ADA, $now);
    $p = ['trade' => $a, 'gave' => ['items' => ['bag_gift_box' => 1, 'cherry' => 3, 'pick' => 1], 'currants' => 0], 'got' => ['items' => [], 'currants' => 0]];
    $out['isBoxDrop'] = [LedgerDrop::isBoxDrop($db, $a), LedgerDrop::isBoxDrop($db, 'drop-00000000000000ff')];
    $caught = LedgerDrop::catchUpBoxDrop($db, $entries[ADA], ADA, $p);
    $out['adaCaught'] = json_decode($caught['playerState'], true);
    $out['adaCaughtTwice'] = LedgerDrop::catchUpBoxDrop($db, $caught, ADA, $p) === $caught;

    // —— Bo finds it, twice asked; Cy is too late ——
    $out['take'] = $give($a, BO);
    $out['takeAgain'] = $give($a, BO);
    $out['late'] = $give($a, CY);
    $out['afterTake'] = [ADA => $held(ADA), BO => $held(BO), CY => $held(CY)];
    $out['boMissed'] = LedgerDrop::unapplied($db, BO, $now);
    $t = ['trade' => $a . '-t', 'gave' => ['items' => [], 'currants' => 0], 'got' => ['items' => ['bag_gift_box' => 1, 'cherry' => 3, 'pick' => 1], 'currants' => 0]];
    $caught = LedgerDrop::catchUp($db, $entries[BO], BO, $t);
    $out['boCaught'] = json_decode($caught['playerState'], true);
    $out['boHoldings'] = LedgerMath::holdings($caught, Economy::shared())['items'] ?? null;

    // —— One nobody finds goes back to Ada ——
    $b = $op();
    $out['second'] = $drop($call($b, [['c' => 'apple', 'n' => 2]], ['ref' => 'w3']));
    $out['back'] = $give($b, ADA, 'return');
    $out['afterBack'] = $held(ADA);

    // —— What she does not have, and what is no present ——
    $before = $held(ADA);
    $short = $call($op(), [['c' => 'apple', 'n' => 2], ['c' => 'cherry', 'n' => 50]]);
    $out['short'] = $drop($short);
    $out['shortAgain'] = $drop($short);
    $out['shortMovedNothing'] = $held(ADA) === $before;
    $out['rare'] = $drop($call($op(), [['c' => 'stoot_barfield_pullstring_doll', 'n' => 1]]));
    $bad = static fn (mixed $box, array $more = []): bool => $call('drop-00000000000000aa', is_array($box) ? $box : [], $more) === null;
    $out['bad'] = [
        'empty' => $bad([]), 'four' => $bad([['c' => 'apple', 'n' => 1], ['c' => 'cherry', 'n' => 1], ['c' => 'plank', 'n' => 1], ['c' => 'pick', 'n' => 1]]),
        'twice' => $bad([['c' => 'apple', 'n' => 1], ['c' => 'apple', 'n' => 1]]), 'box' => $bad([['c' => 'bag_gift_box', 'n' => 1]]), 'wrapped' => $bad([['c' => 'bag_gift_box_wrapped', 'n' => 1]]),
        'bag' => $bad([['c' => 'bag_generic', 'n' => 1]]), 'note' => $bad([['c' => 'note', 'n' => 1]]), 'none' => $bad([['c' => 'apple', 'n' => 0]]), 'minus' => $bad([['c' => 'apple', 'n' => -2]]),
        'home' => $bad([['c' => 'apple', 'n' => 1]], ['street' => 'HOME-7']), 'house' => $bad([['c' => 'apple', 'n' => 1]], ['street' => 'HOUSE-7-1']),
        'two' => $bad([['c' => 'apple', 'n' => 1]], ['item' => ['c' => 'bag_gift_box_wrapped', 'n' => 2]]),
    ];
    $out['log'] = array_column($db->rows('SELECT kind FROM ' . $db->table('groddle_ledger_log') . ' ORDER BY id'), 'kind');
} catch (Throwable $e) {
    $out['error'] = $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = true;
}
echo json_encode($out);
