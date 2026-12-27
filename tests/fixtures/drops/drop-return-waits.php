<?php
/**
 * A stack returned to its dropper (nobody took it for 7 days, or its home was given up) waits for the dropper's save
 * however long they are away (groddle-afternoon-site src/Ledger.php pending, src/LedgerDrop.php unapplied). Each case
 * drops something, has it returned while the dropper is offline, loads the save 25 hours or 40 days later, twice.
 * Prints JSON (tests/drop-return-waits.test.js). Made-up players only (700s), on a throwaway MariaDB database made
 * here and dropped at the end.
 *
 *   php tests/fixtures/drops/drop-return-waits.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/groddle-return-none/');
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

use Groddle\Minn\Characters;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerDrop;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

const PREFIX = 'wp_';

function listed_already(array $entries, string $trade, array $item): array
{
    return Groddle\Minn\LedgerMath::applyTrade($entries, $trade, ['items' => [], 'currants' => 0], ['items' => [$item['c'] => $item['n']], 'currants' => 0]);
}

$name = 'test_groddle_return_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $lines) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $lines) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL DEFAULT '2000-01-01 00:00:00', user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID))");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name))");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id))');
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $now = time();
    $stamp = gmdate('Y-m-d H:i:s', $now);
    $caps = Capabilities::fromDb($db);
    $person = static function (int $id) use ($db, $stamp): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "login-{$id}", '$P$none', "p{$id}@groddle.test", $stamp, "login-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, "Player{$id}", "player{$id}", $stamp]);
    };
    $request = static fn (string $path, array $body): Request => new Request(Method::Post, $path, [], ['content-type' => 'application/json'], [], (string) json_encode($body), true, 'groddle.test', [], []);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as));
    $ledger = static fn (int $as): Ledger => Ledger::fromSeams($seams($as, $request('/x', [])));

    $save = static fn (array $pack, array $features = []): array => ['playerState' => (string) json_encode([
        'inventory' => (object) $pack, 'player' => ['currants' => 1000],
        'systems' => ['tools' => ['condition' => (object) []], 'features' => (object) ($features + ['trade' => ['applied' => []]])],
    ])];
    $read = static function (array $e): array {
        $s = json_decode($e['playerState'], true);
        return ['pack' => $s['inventory'], 'notes' => array_map(static fn (array $n): array => [$n['title'], $n['body']], $s['systems']['features']['street-furniture']['carried'] ?? []), 'applied' => $s['systems']['features']['trade']['applied']];
    };
    $stamped = static fn (string $trade): ?string => $db->value('SELECT a_applied_at FROM ' . $db->table(Ledger::TRADES) . ' WHERE trade_id = ?', [$trade]);
    $person(690);
    Ledger::atomically($db, static fn () => $ledger(690)->lock(690, $now));
    $next = 700;
    /** One player's drop, back or taken by them again $why, and their save loaded $later seconds after. */
    $case = static function (string $key, array $entries, array $item, string $why, int $later, bool $listed = false) use (&$next, &$out, $db, $person, $ledger, $read, $stamped, $now, $stamp): void {
        $me = $next++;
        $person($me);
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at, writer, seq) VALUES (?, ?, 1, ?, ?, 1)', [$me, (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $entries]), $stamp, 'pageAAAA1111']);
        Ledger::atomically($db, static fn () => $ledger($me)->lock($me, $now));
        $op = 'drop-' . sprintf('%016x', $me);
        $r = ['drop' => Ledger::atomically($db, static fn () => LedgerDrop::settle($db, $ledger($me), LedgerDrop::call(['op' => $op, 'id' => $me, 'street' => 'APT-690-1', 'x' => 0, 'y' => 0, 'item' => $item]), $now))['status']];
        $load = static fn (array $e, int $at): array => Ledger::atomically($db, static fn () => $ledger($me)->catchUp($me, $e, $at));
        $entries = $load($entries, $now)['entries'];
        $r['away'] = $read($entries);
        $r['back'] = Ledger::atomically($db, static fn () => LedgerDrop::give($db, $ledger($me), $op, $me, $why, $now + 5))['status'];
        if ($listed) {
            // The game was there: its save has the stack and names the trade.
            $entries = listed_already($entries, $op . '-t', $item);
        }
        $r['told'] = array_map(static fn (array $d): array => [$d['op'], $d['why'] ?? null, $d['item']['n'], $d['item']['t']['body'] ?? null], LedgerDrop::unapplied($db, $me));
        // The page's own write goes on while the return waits, and nothing is taken for it.
        $wrote = Ledger::atomically($db, static fn () => $ledger($me)->write($me, $entries, $now + $later));
        $r['write'] = ['clamped' => $wrote['clamped'], 'same' => $read($wrote['entries']) === $read($entries), 'stamped' => $stamped($op . '-t') !== null];
        $one = $load($wrote['entries'], $now + $later);
        $two = $load($one['entries'], $now + $later + 90000);
        $r['home'] = $read($one['entries']);
        $r['twice'] = ['same' => $two['entries'] === $one['entries'], 'changed' => $two['changed']];
        $r['told2'] = count(LedgerDrop::unapplied($db, $me));
        $r['stamped'] = $stamped($op . '-t') !== null;
        $r['ledger'] = (int) $db->value('SELECT count FROM ' . $db->table(Ledger::ITEMS) . ' WHERE user_id = ? AND class_tsid = ?', [$me, $item['c']]);
        $out['cases'][$key] = $r;
    };
    $note = ['id' => 'n1', 'title' => 'For Bo', 'body' => 'The key is under the mat', 'author' => null];
    $planks = ['c' => 'plank', 'n' => 4];
    $case('hour', $save(['plank' => 10]), $planks, 'return', 3600);
    $case('day', $save(['plank' => 10]), $planks, 'return', 90000);
    $case('month', $save(['plank' => 10]), $planks, 'return', 40 * 86400);
    $case('note', $save(['note' => 1], ['street-furniture' => ['carried' => [$note]]]), ['c' => 'note', 'n' => 1, 't' => ['title' => $note['title'], 'body' => $note['body']]], 'return', 40 * 86400);
    $case('live', $save(['plank' => 10]), $planks, 'return', 90000, true);
    $case('pickup', $save(['plank' => 10]), $planks, 'pickup', 90000);

    // A home sold with a great many stacks.
    $person(790);
    $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at, writer, seq) VALUES (790, ?, 1, ?, ?, 1)', [(string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $save(['plank' => 200])]), $stamp, 'pageAAAA1111']);
    Ledger::atomically($db, static fn () => $ledger(790)->lock(790, $now));
    $e = $save(['plank' => 200]);
    for ($i = 0; $i < 60; $i++) {
        $op = 'drop-' . sprintf('%016x', 0x7900 + $i);
        Ledger::atomically($db, static fn () => LedgerDrop::settle($db, $ledger(790), LedgerDrop::call(['op' => $op, 'id' => 790, 'street' => 'APT-690-1', 'x' => 0, 'y' => 0, 'item' => ['c' => 'plank', 'n' => 2]]), $now));
    }
    $e = Ledger::atomically($db, static fn () => $ledger(790)->catchUp(790, $e, $now))['entries'];
    $out['many'] = ['away' => $read($e)['pack']['plank']];
    for ($i = 0; $i < 60; $i++) {
        Ledger::atomically($db, static fn () => LedgerDrop::give($db, $ledger(790), 'drop-' . sprintf('%016x', 0x7900 + $i), 790, 'return', $now + 5));
    }
    $e = Ledger::atomically($db, static fn () => $ledger(790)->catchUp(790, $e, $now + 90000))['entries'];
    $out['many']['home'] = $read($e)['pack']['plank'];
    $out['many']['again'] = Ledger::atomically($db, static fn () => $ledger(790)->catchUp(790, $e, $now + 90001))['changed'];

} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
