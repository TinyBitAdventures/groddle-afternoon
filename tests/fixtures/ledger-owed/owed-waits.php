<?php
/**
 * Goods owed to a player who is away for days reach them once, whatever kind of trade brings them (groddle-afternoon-site
 * src/Ledger.php pending and catchUp). A Feat's and a street project's reward: the site moves the ledger when it ends, the
 * realtime server tells the player's page at their next visit and again until the page has saved it. The page is
 * played here as features/solo-feats-feature.js and features/street-jobs-feature.js do it: what the load listed as
 * applied is not paid again. Each kind is told before the page's first write and after it, by a player with earning
 * budget left and one with none. Then every other kind the ledger knows, and two it does not know. Prints JSON
 * (tests/ledger-owed-waits.test.js). Made-up players only, on a throwaway MariaDB database dropped at the end.
 *
 *   php tests/fixtures/ledger-owed/owed-waits.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> [lost.sql]
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/groddle-owed-none/');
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
use Groddle\Minn\{LedgerDrop, LedgerMath, LedgerProject};
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

const PREFIX = 'wp_';

$name = 'test_groddle_owed_' . bin2hex(random_bytes(4));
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

    $none = ['items' => [], 'currants' => 0];
    $save = static fn (array $pack, int $currants = 1000): array => ['playerState' => (string) json_encode(['inventory' => (object) $pack, 'player' => ['currants' => $currants], 'systems' => ['features' => (object) []]])];
    $read = static fn (array $e): array => (static fn (array $s): array => ['pack' => array_filter($s['inventory']), 'currants' => $s['player']['currants']])(json_decode($e['playerState'], true));
    $saves = $db->table('groddle_mp_saves');
    $trades = $db->table(Ledger::TRADES);
    $next = 700;
    $start = static function (array $entries, float $budget = 50000.0) use (&$next, $db, $saves, $person, $ledger, $now, $stamp): int {
        $me = $next++;
        $person($me);
        $db->execute("INSERT INTO {$saves} (user_id, data, version, updated_at, writer, seq) VALUES (?, ?, 1, ?, 'pageAAAA1111', 1)", [$me, (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $entries]), $stamp]);
        Ledger::atomically($db, static fn () => $ledger($me)->lock($me, $now));
        $db->execute('UPDATE ' . $db->table(Ledger::TABLE) . ' SET budget = ?, budget_at = ? WHERE user_id = ?', [$budget, $now + 900000, $me]);
        return $me;
    };
    $keep = static fn (int $me, array $e, int $at) => $db->execute("UPDATE {$saves} SET data = ?, updated_at = ? WHERE user_id = ?", [(string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $e]), gmdate('Y-m-d H:i:s', $at), $me]);
    $load = static function (int $me, array $e, int $at) use ($db, $ledger, $keep): array {
        $e = Ledger::atomically($db, static fn () => $ledger($me)->catchUp($me, $e, $at))['entries'];
        $keep($me, $e, $at);
        return $e;
    };
    $write = static function (int $me, array $e, int $at, array &$clamped) use ($db, $ledger, $keep): array {
        $w = Ledger::atomically($db, static fn () => $ledger($me)->write($me, $e, $at));
        $keep($me, $w['entries'], $at);
        foreach ($w['clamped']['items'] as $c => $n) {
            $clamped[$c] = ($clamped[$c] ?? 0) + $n;
        }
        if ($w['clamped']['currants'] > 0) {
            $clamped['$'] = ($clamped['$'] ?? 0) + $w['clamped']['currants'];
        }
        return $w['entries'];
    };
    /** The page hears of it (feat_reward, project_reward): its goods unless the load put them in, and the id listed (LedgerMath::applyTrade does both). */
    $told = static fn (array $e, string $id, array $got): array => LedgerMath::applyTrade($e, $id, $none, $got);
    $day = 86400;
    $rewards = [
        'feat' => ['feat-r-%x-3-%d', ['items' => [], 'currants' => 510]],
        'project' => ['job-r-street-7-1-%x-%d', ['items' => ['emblem_humbaba' => 1, 'trophy_street_creator_dirt_piece4' => 1], 'currants' => 40]],
    ];
    foreach ($rewards as $kind => [$form, $got]) {
        foreach (['told' => 50000.0, 'late' => 50000.0, 'lateNoBudget' => 0.0, 'hour' => 50000.0] as $how => $budget) {
            $me = $start($e = $save(['plank' => 3]), $budget);
            $id = sprintf($form, $me, $me);
            $r = ['settled' => Ledger::atomically($db, fn () => (new LedgerProject($seams($me, $request('/x', []))))->settle($id, $me, $none, $got, $now))['status']];
            $at = $now + ($how === 'hour' ? 3600 : 3 * $day);
            $clamped = [];
            $e = $load($me, $e, $at);
            $r += ['load' => $read($e), 'listed' => in_array($id, LedgerMath::applied($e), true), 'stampedAtLoad' => $db->value("SELECT a_applied_at FROM {$trades} WHERE trade_id = ?", [$id]) !== null];
            if (str_starts_with($how, 'late')) {
                $e = $write($me, $e, $at + 5, $clamped);
            }
            $e = $told($e, $id, $got);
            $e = $write($me, $e, $at + 15, $clamped);
            // Sent again on the next connect (the ack was lost), and the save loaded another day.
            $e = $write($me, $told($e, $id, $got), $at + 60, $clamped);
            $e = $load($me, $e, $at + $day);
            $r += ['id' => $id, 'end' => $read($e), 'clamped' => $clamped, 'ledger' => (int) $db->value('SELECT currants FROM ' . $db->table(Ledger::TABLE) . ' WHERE user_id = ?', [$me])];
            $out['rewards'][$kind][$how] = $r;
        }
    }

    // Any trade, one side or both, of a kind the ledger knows or not: a year later the next load brings it, once.
    $json = static fn (array $g): string => (string) json_encode(['items' => array_map(static fn (string $c, int $n): array => ['c' => $c, 'n' => $n], array_keys($g['items']), $g['items']), 'currants' => $g['currants']]);
    $settle = static function (string $id, int $a, int $b, array $gaveA, array $gaveB, int $at) use ($db, $trades, $json): void {
        $db->execute("INSERT INTO {$trades} (trade_id, status, a_id, b_id, a_gave, b_gave, b_applied_at, created_at) VALUES (?, 'settled', ?, ?, ?, ?, ?, ?)", [$id, $a, $b, $json($gaveA), $json($gaveB), $b === 0 ? gmdate('Y-m-d H:i:s', $at) : null, gmdate('Y-m-d H:i:s', $at)]);
    };
    $pies = ['items' => ['apple' => 5], 'currants' => 70];
    $hex = '00000000000abc01';
    foreach (["feat-r-1-2-9", 'job-r-x-9', "mail-{$hex}-c", "auc-{$hex}-d", "auc-{$hex}-p", "auc-{$hex}-b", "drop-{$hex}-t", "drop-{$hex}-t9", "board-{$hex}-t", "gift-{$hex}", "butler-{$hex}-in", "sdb-{$hex}-o", "cab-{$hex}-o", "furn-{$hex}", "party-{$hex}-r", "quarter-{$hex}", "crowns-{$hex}-1-9", "mayhem-{$hex}-1-9", "rm-abc", 'starter-bags-9', "admin-give-{$hex}", 'bday-9', 't-9', 'zz-a-kind-made-tomorrow'] as $id) {
        foreach (['a', 'b'] as $side) {
            $me = $start($e = $save(['apple' => 1]));
            $trade = substr($id, 0, 38) . $side;
            $trade = preg_match('/\d$/', $id) === 1 || !str_contains($id, $hex) ? $trade : $id; // the kinds whose id says what they are keep it
            if ($side === 'b' && $trade === $id) {
                continue; // recorded with nobody: the player is always side a
            }
            $side === 'a' ? $settle($trade, $me, 0, $none, $pies, $now - 365 * $day) : $settle($trade, 9000, $me, $pies, $none, $now - 365 * $day);
            $clamped = [];
            $e = $write($me, $e, $now, $clamped); // a page that has not heard of it saves first
            $waits = $db->value("SELECT {$side}_applied_at FROM {$trades} WHERE trade_id = ?", [$trade]) === null;
            $e = $load($me, $e, $now + 1);
            $end = $read($load($me, $e, $now + $day));
            $out['kinds'][$id . ' ' . $side] = ['waits' => $waits, 'end' => [$end['pack']['apple'] ?? 0, $end['currants']], 'stamped' => $db->value("SELECT {$side}_applied_at FROM {$trades} WHERE trade_id = ?", [$trade]) !== null];
        }
    }
    // Gave and got in one trade, a give alone, and a give that came back: both halves or neither.
    $me = $start($e = $save(['plank' => 10, 'apple' => 1]));
    $settle('t-both', $me, 9000, ['items' => ['plank' => 4], 'currants' => 0], $pies, $now - 9 * $day);
    $out['both'] = $read($load($me, $e, $now));
    $me = $start($e = $save(['plank' => 10]));
    $settle('job-g-shut-1', $me, 0, ['items' => ['plank' => 5], 'currants' => 0], $none, $now - 9 * $day);
    $settle('job-r-bshut-1', $me, 0, $none, ['items' => ['plank' => 5], 'currants' => 0], $now - 9 * $day + 1);
    $out['givenBack'] = $read($load($me, $e, $now));
    $me = $start($e = $save(['plank' => 10]));
    $op = 'drop-' . sprintf('%016x', $me);
    Ledger::atomically($db, static fn () => LedgerDrop::settle($db, $ledger($me), LedgerDrop::call(['op' => $op, 'id' => $me, 'street' => 'LA9001', 'x' => 0, 'y' => 0, 'item' => ['c' => 'plank', 'n' => 4]]), $now - 8 * $day));
    Ledger::atomically($db, static fn () => LedgerDrop::give($db, $ledger($me), $op, $me, 'return', $now - $day - 60));
    $out['dropAndReturn'] = $read($load($me, $e, $now)); // the page closed before it heard of its own drop
    $out['dropAndReturn']['ledger'] = (int) $db->value('SELECT count FROM ' . $db->table(Ledger::ITEMS) . " WHERE user_id = ? AND class_tsid = 'plank'", [$me]);

    // A takeover: a kept copy gets once what the other window's load brought in.
    $me = $start($e = $save(['apple' => 1]));
    $settle('feat-r-9-9-9', $me, 0, $none, ['items' => [], 'currants' => 70], $now - 3 * $day);
    $other = $load($me, $e, $now);
    $kept = Ledger::atomically($db, static fn () => $ledger($me)->reapply($me, $e, $now - 600, $now + 5));
    $out['takeover'] = ['other' => $read($other), 'kept' => $read($kept), 'again' => $read(Ledger::atomically($db, static fn () => $ledger($me)->reapply($me, $kept, $now - 600, $now + 9)))];

    // More at once than the list a save keeps: the page is given every id, for what the realtime server still tells of.
    $me = $start($e = $save([]));
    for ($i = 0; $i < 60; $i++) {
        $settle(sprintf('crowns-%016x-1-%d', $i, $me), $me, 0, $none, ['items' => [], 'currants' => 1], $now - 5 * $day + $i);
    }
    $e = $load($me, $e, $now);
    $slice = json_decode($e['playerState'], true)['systems']['features']['trade'];
    $out['many'] = ['currants' => $read($e)['currants'], 'applied' => count($slice['applied']), 'slice' => $slice];

    if (isset($argv[6])) {
        // The query for what earlier loads lost: see the file. Players 9101 to 9120.
        $late = static fn (string $id, int $me, array $gave, array $got, int $made, ?int $stamped) => $db->execute("INSERT INTO {$trades} (trade_id, status, a_id, b_id, a_gave, b_gave, a_applied_at, b_applied_at, created_at) VALUES (?, 'settled', ?, 0, ?, ?, ?, ?, ?)", [$id, $me, $json($gave), $json($got), $stamped === null ? null : gmdate('Y-m-d H:i:s', $stamped), gmdate('Y-m-d H:i:s', $made), gmdate('Y-m-d H:i:s', $made)]);
        $old = $now - 9 * $day;
        $give = ['items' => ['plank' => 4], 'currants' => 0];
        $holds = static fn (int $me, string $id) => $db->execute("INSERT INTO {$saves} (user_id, data, version, updated_at, writer, seq) VALUES (?, ?, 1, ?, '', 0)", [$me, (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode(['systems' => ['features' => ['trade' => ['applied' => [$id]]]]])]]), $stamp]);
        $late('cab-0000000000009101-o', 9101, $none, $pies, $old, $old + 3 * $day);                       // lost
        $late('drop-0000000000009102-t', 9102, $none, $give, $old, $old + 60);                    // in time
        $late('drop-0000000000009103-t', 9103, $none, $give, $old, $old + 3 * $day);              // listed by the save
        $holds(9103, 'drop-0000000000009103-t');
        $late('drop-0000000000009104', 9104, $give, $none, $old, $old + 3 * $day);                // the drop itself was let go too:
        $late('drop-0000000000009104-t', 9104, $none, $give, $old + 9, $old + 3 * $day);          // the save kept the stack
        $late('mail-0000000000009105-c', 9105, $none, $pies, $old, $old + 3 * $day);              // brought by a load, late
        $db->execute('INSERT INTO ' . $db->table(Ledger::LOG) . " (user_id, at, kind, detail) VALUES (9105, ?, 'credit', ?)", [gmdate('Y-m-d H:i:s', $old + 3 * $day), json_encode(['trade' => 'mail-0000000000009105-c', 'applied' => 'on load'])]);
        $late('job-r-a-9106', 9106, $none, $pies, $old, $old + 3 * $day);                         // the realtime server tells of it
        $late('feat-r-a-9107', 9107, $none, $pies, $old, null);                                   // still waits: the next load
        $late('job-g-x-9108', 9108, $give, $none, $old, $old + 3 * $day);                         // brought nothing
        $late('job-g-x-9109', 9109, $give, $none, $old, $old + 3 * $day);
        $late('job-r-bx-9109', 9109, $none, $give, $old + 1, $old + 3 * $day);                    // given back for a give let go too
        $late('feat-r-b-9110', 9110, $none, $pies, $old, $old + 3 * $day);                        // told, and taken back after it
        $db->execute('INSERT INTO ' . $db->table(Ledger::LOG) . " (user_id, at, kind, detail) VALUES (9110, ?, 'clamp', '{\"clamped\":{\"items\":{},\"currants\":70}}')", [gmdate('Y-m-d H:i:s', $old + 3 * $day + 20)]);
        $out['lost'] = array_values(array_filter($conn->query((string) file_get_contents($argv[6]))->fetch_all(MYSQLI_ASSOC), static fn (array $x): bool => (int) $x['player_id'] >= 9101 && (int) $x['player_id'] <= 9120));
    }
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
