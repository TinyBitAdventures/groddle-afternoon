<?php
/**
 * "Guests may take this" (I1613) in the site repo's ledger (groddle-afternoon-site src/LedgerDrop.php), on a
 * throwaway MariaDB database, as JSON for tests/guests-may-take-i1613.test.js: only the owner opens a thing, in
 * their own home; it is out of their belongings once; the list a restarted realtime server reads says it is open;
 * nothing joins it; one person gets it; set down elsewhere it is an ordinary stack. Made from and dropped as
 * ledger-drop-merge.php does.
 *
 *   php tests/fixtures/drops/ledger-drop-open.php <engine public/minn> <groddle-afternoon-site> run <host> <user> <pass>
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
use Minn\Db;

const PREFIX = 'wp_';
const OWNER = 7;
const ADA = 9;
const BO = 11;
const HOUSE = 'HOUSE-7';
const STREET = 'LA5101HF7F429V';
const TOWER = 'TOWER-7-1';
const TOWER3 = 'TOWER-7-3';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_open_' . bin2hex(random_bytes(4));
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
    $saveOf = static fn (array $state): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
    foreach ([OWNER => ['cherry' => 60, 'emblem_mab' => 8, 'teleportation_script' => 2, 'pick' => 2, 'gem_moonstone' => 8], ADA => ['apple' => 1], BO => ['cherry' => 5]] as $id => $inv) {
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveOf(['inventory' => $inv, 'player' => ['currants' => 0]]), gmdate('Y-m-d H:i:s')]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    $run(function () use ($ledger, $now): void {
        foreach ([OWNER, ADA, BO] as $id) {
            $ledger->lock($id, $now);
        }
    });
    $cherries = static function () use ($ledger): array {
        $o = [];
        foreach ([OWNER, ADA, BO] as $id) {
            $o[$id] = (int) (((array) ($ledger->peek($id)['items'] ?? []))['cherry'] ?? 0);
        }
        return $o;
    };
    $row = static fn (string $op): ?array => $db->row('SELECT count, status, floated, merged_into, x, y, dropper_id, taker_id FROM ' . $db->table(LedgerDrop::TABLE) . ' WHERE id = ?', [$op]);
    $trades = static fn (): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Ledger::TRADES));
    $op = static fn (string $kind = 'drop'): string => $kind . '-' . bin2hex(random_bytes(8));
    $drop = static fn (array $d) => $run(fn () => LedgerDrop::settle($db, $ledger, $d + ['x' => 100, 'y' => 620, 'r' => null], $now));
    $give = static fn (string $id, int $who, ?int $n = null, ?int $from = null) => $run(fn () => LedgerDrop::give($db, $ledger, $id, $who, 'pickup', $now, $n, $from));
    $move = static fn (array $m) => $run(fn () => LedgerDrop::moveStack($db, $ledger, $m, $now));

    $listed = static fn (string $op): array => LedgerDrop::stacksOut($db->rows('SELECT * FROM ' . $db->table(LedgerDrop::TABLE) . ' WHERE id = ?', [$op]), [])[0];
    $open = static fn (string $id, int $who, string $street, int $n) => LedgerDrop::call(['op' => $id, 'id' => $who, 'street' => $street, 'x' => 250, 'y' => 540, 'item' => ['c' => 'cherry', 'n' => $n], 'open' => true]);

    $a = $op();
    $call = $open($a, OWNER, HOUSE, 5);
    $out['call'] = $call['open'] ?? null;
    $out['opened'] = $drop($call);
    $out['again'] = $drop($call);
    $out['afterOpen'] = ['row' => $row($a), 'ledger' => $cherries(), 'listed' => $listed($a)];

    // A floor drop that names it lies on its own.
    $b = $op();
    $out['beside'] = $drop(['op' => $b, 'id' => OWNER, 'street' => HOUSE, 'c' => 'cherry', 'n' => 2, 'into' => $a]);
    $out['afterBeside'] = ['a' => $row($a), 'b' => $row($b), 'listed' => $listed($b)];

    // Nobody else opens anything there, and the owner nothing on a street.
    $out['guest'] = $drop($open($op(), BO, HOUSE, 1));
    $out['street'] = $drop($open($op(), OWNER, STREET, 1));
    $out['afterRefused'] = $cherries();

    // The guest takes it; the owner, turning the switch off at the same moment, is refused.
    $out['guestTakes'] = $give($a, ADA);
    $out['ownerTakes'] = $give($a, OWNER);
    $out['afterTake'] = ['row' => $row($a), 'ledger' => $cherries()];

    // Another: set down on the floor by the owner, it is an ordinary stack; a floating one stays floating.
    $c = $op();
    $drop($open($c, OWNER, TOWER, 1));
    $out['moved'] = $move(['op' => $op('move'), 'id' => OWNER, 'drop' => $c, 'street' => TOWER, 'x' => 300, 'y' => 620]);
    $out['afterMove'] = ['row' => $row($c), 'listed' => $listed($c)];
    $db->execute('UPDATE ' . $db->table(LedgerDrop::TABLE) . ' SET floated = 1 WHERE id = ?', [$c]);
    $move(['op' => $op('move'), 'id' => OWNER, 'drop' => $c, 'street' => TOWER, 'x' => 310, 'y' => 600]);
    $out['floating'] = ['row' => $row($c), 'listed' => $listed($c)];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
