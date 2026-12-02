<?php
/**
 * R64: the site's take of a rare item on the shared ground (groddle-afternoon-site src/LedgerDrop.php
 * give) against a throwaway MariaDB database, printed as JSON (tests/r64-ground-rules.test.js): only the
 * dropper takes a rare stack (rare_item canPickup, antique_spigot.js 326-334), anyone takes an ordinary one.
 * The database (test_groddle_rare_<hex>, from the site's minn.json declarations) is dropped at the end.
 *
 *   php tests/fixtures/drops/ledger-drop-rare.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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
use Groddle\Minn\LedgerDrop;
use Minn\Db;

const PREFIX = 'wp_';
const ADA = 7;
const BO = 9;
const STREET = 'LA5101HF7F429V';
const DOLL = 'stoot_barfield_pullstring_doll';

$name = 'test_groddle_rare_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach (['groddle_ledger', 'groddle_ledger_items', 'groddle_trades', 'groddle_ledger_log', 'groddle_mp_saves', 'groddle_drops', 'groddle_ledger_credited', 'groddle_ledger_outcomes'] as $t) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $db = new Db($conn, PREFIX);
    $now = time();
    $saveOf = static fn (array $state): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
    foreach ([ADA => [DOLL => 1, 'apple' => 3], BO => ['cherry' => 1]] as $id => $inv) {
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveOf(['inventory' => $inv, 'player' => ['currants' => 0]]), gmdate('Y-m-d H:i:s')]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    $run(function () use ($ledger, $now): void {
        foreach ([ADA, BO] as $id) {
            $ledger->lock($id, $now);
        }
    });
    $has = static fn (int $id, string $c): int => (int) (((array) ($ledger->peek($id)['items'] ?? []))[$c] ?? 0);
    $op = static fn (): string => 'drop-' . bin2hex(random_bytes(8));
    $drop = static fn (array $d) => $run(fn () => LedgerDrop::settle($db, $ledger, $d + ['x' => 100, 'y' => -120, 'r' => null], $now));
    $give = static fn (string $id, int $who, ?int $n = null, ?int $from = null) => $run(fn () => LedgerDrop::give($db, $ledger, $id, $who, 'pickup', $now, $n, $from));
    $status = static fn (string $id): ?string => $db->value('SELECT status FROM ' . $db->table(LedgerDrop::TABLE) . ' WHERE id = ?', [$id]);

    $out['rare'] = [Economy::shared()->rare(DOLL), Economy::shared()->rare('apple')];
    $doll = $op();
    $out['dropDoll'] = $drop(['op' => $doll, 'id' => ADA, 'street' => STREET, 'c' => DOLL, 'n' => 1]);
    $out['boTakesDoll'] = $give($doll, BO);
    $out['boTakesPart'] = $give($doll, BO, 1, 1);
    $out['afterBo'] = ['status' => $status($doll), 'bo' => $has(BO, DOLL)];
    $out['adaTakesDoll'] = $give($doll, ADA);
    $out['afterAda'] = ['status' => $status($doll), 'ada' => $has(ADA, DOLL)];
    $out['boAfter'] = $give($doll, BO);

    $apples = $op();
    $drop(['op' => $apples, 'id' => ADA, 'street' => STREET, 'c' => 'apple', 'n' => 3]);
    $out['boTakesApples'] = $give($apples, BO);
    $out['boApples'] = $has(BO, 'apple');
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
