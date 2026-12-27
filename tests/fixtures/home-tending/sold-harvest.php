<?php
/**
 * A key holder picks a ripe crop in a home's garden, or plants a seed there, and the owner sells the home before their
 * game has taken it (groddle-afternoon-site src/HomeTending.php, src/Quarter.php release and putBack): the crop is in the
 * visitor's pack and stands ripe in the owner's save too, which packs into their Moving Box. The routes themselves on a
 * throwaway MariaDB database made here and dropped at the end; made-up players. Prints JSON
 * (tests/sold-home-harvest.test.js).
 *
 *   php tests/fixtures/home-tending/sold-harvest.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/groddle-sold-none/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('t', 48));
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
use Groddle\Minn\{HomeTending, Logins, MultiplayerSave, Neighbours, Quarter, ServiceCall};
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

const PREFIX = 'wp_';

$name = 'test_groddle_sold_' . bin2hex(random_bytes(4));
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

    $call = static function (Request $r, Closure $work): array {
        try {
            $res = $work($r);
            return ['http' => $res->status] + (array) json_decode($res->body, true);
        } catch (Minn\RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode, 'text' => $e->getMessage()];
        }
    };
    $lots = $db->table(Quarter::TABLE);
    $saves = $db->table(MultiplayerSave::TABLE);
    $garden = static fn (string $state, ?string $seed): array => ['gardens' => ['g1' => ['gardenType' => 'default', 'plots' => ['1-1' => ['state' => $state, 'seed' => $seed, 'wet' => false, 'stageStartedAt' => 1000]]]]];
    $ripe = $garden('crop', 'seed_tomato');
    $homes = ['backYard' => $ripe, 'apartment' => ['balcony' => $ripe], 'apartmentRooms' => ['1' => ['balcony' => $ripe], '2' => ['balcony' => $garden('clean', null)], '3' => ['balcony' => $garden('shoots', 'seed_tomato')]], 'modelRooms' => ['1' => ['yard' => $ripe]]];
    $store = static function (int $id, array $homes, array $tended = []) use ($db, $saves, $stamp): void {
        $state = ['inventory' => (object) [], 'player' => ['currants' => 1000, 'level' => 30], 'systems' => ['home' => ['owned' => true], 'features' => ['homes' => (object) $homes, 'neighbours-mp' => ['tended' => $tended], 'trade' => ['applied' => []]]]];
        $db->execute("REPLACE INTO {$saves} (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)", [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $stamp]);
    };
    foreach ([7, 8, 14] as $id) {
        $person($id);
        $store($id, $id === 8 ? [] : $homes);
        Ledger::atomically($db, static fn () => $ledger($id)->lock($id, $now));
    }
    $hold = static fn (int $id, int $lot, string $kind, int $room) => $db->execute("INSERT INTO {$lots} (street, lot, user_id, kind, claimed_at, paid, room) VALUES ('GTESTSOLD00001', ?, ?, ?, ?, 1000, ?)", [$lot, $id, $kind, $stamp, $room]);
    $r0 = new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test');
    (new Quarter($seams(7, $r0)))->migrate();
    foreach ($db->rows("SHOW INDEX FROM {$lots}") as $x) {
        if ($x['Key_name'] === 'user_kind' && (int) $x['Non_unique'] === 0 && (int) $x['Seq_in_index'] === 1) {
            $db->execute("ALTER TABLE {$lots} DROP INDEX user_kind"); // as live: several of a kind
        }
    }
    foreach ([[110, 'apartment', 0], [111, 'apartment', 1], [112, 'apartment', 2], [113, 'apartment', 3]] as [$lot, $kind, $room]) {
        $hold(7, $lot, $kind, $room);
    }
    $hold(14, 114, 'model', 1);
    Neighbours::splitKeys($db);
    foreach ([[7, 'apartment'], [7, 'apartment:1'], [7, 'apartment:2'], [7, 'apartment:3'], [14, 'model:1']] as [$o, $place]) {
        $db->execute('INSERT INTO ' . $db->table(Neighbours::HOME_KEYS) . ' (owner_id, holder_id, place, granted_at) VALUES (?, 8, ?, ?)', [$o, $place, $stamp]);
    }
    $db->execute('INSERT INTO ' . $db->table(Neighbours::KEYS) . ' (owner_id, holder_id, granted_at) VALUES (7, 8, ?)', [$stamp]);
    $tend = static function (int $owner, string $yard, string $act, string $seed = '') use ($call, $seams): array {
        $a = $call(new Request(Method::Post, "/groddle/v1/homes/{$owner}/tend", [], ['content-type' => 'application/json'], [], (string) json_encode(['acts' => [['yard' => $yard, 'garden' => 'g1', 'plot' => '1-1', 'act' => $act, 'seed' => $seed]]]), true, 'groddle.test'), fn (Request $r) => (new HomeTending($seams(8, $r)))->tend($r, (string) $owner));
        return ['ok' => $a['acts'][0]['ok'] ?? false, 'id' => $a['acts'][0]['id'] ?? '', 'text' => $a['acts'][0]['text'] ?? $a['text'] ?? ''];
    };
    $ops = 0;
    $release = static function (int $lot, ?string $op = null) use ($call, $seams, &$ops): array {
        $op ??= 'quarter-' . sprintf('%016x', ++$ops);
        $json = (string) json_encode(['op' => $op, 'id' => 7, 'kind' => 'apartment', 'street' => 'GTESTSOLD00001', 'lot' => $lot]);
        $sig = ServiceCall::sign('POST', Quarter::RELEASE, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        return array_intersect_key($call(new Request(Method::Post, Quarter::RELEASE, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test'), fn (Request $r) => (new Quarter($seams(0, $r)))->releaseRoute($r)), ['http' => 1, 'status' => 1, 'why' => 1, 'text' => 1, 'currants' => 1]);
    };
    $waiting = static fn (int $owner = 7): array => array_map(static fn (array $r): string => $r['yard'] . ' ' . $r['act'], $db->rows('SELECT yard, act FROM ' . $db->table(HomeTending::TABLE) . ' WHERE owner_id = ? ORDER BY at_ms, id', [$owner]));
    $plot = static fn (int $id, string $rooms, string $yard): ?array => (static fn (array $h): ?array => $h[$rooms]['1'][$yard]['gardens']['g1']['plots']['1-1'] ?? null)(json_decode(json_decode((string) $db->value("SELECT data FROM {$saves} WHERE user_id = ?", [$id]), true)['entries']['playerState'], true)['systems']['features']['homes']);
    $purse = static fn (int $id): int => (int) $db->value('SELECT currants FROM ' . $db->table(Ledger::TABLE) . ' WHERE user_id = ?', [$id]);

    // The friend picks at one apartment and its owner sells it with their game not told yet.
    $pick = $tend(7, 'balcony:1', 'harvest');
    $was = $purse(7);
    $out['pick'] = ['tend' => $pick, 'sold' => $release(111, 'quarter-00000000000000f1'), 'paid' => $purse(7) - $was, 'waiting' => $waiting(), 'savedPlot' => $plot(7, 'apartmentRooms', 'balcony')['state']];
    // Another home of theirs, and one that was only watered, sell; a planted seed waits as a pick does.
    $out['water'] = ['tend' => $tend(7, 'balcony:3', 'water'), 'house' => $tend(7, 'back', 'harvest'), 'sold' => $release(113), 'waiting' => $waiting()];
    $out['plant'] = ['tend' => $tend(7, 'balcony:2', 'plant', 'seed_tomato'), 'sold' => $release(112)];
    // Their game takes them, saves, and sells.
    $done = $homes;
    $done['apartmentRooms']['1']['balcony'] = $garden('dirty', null);
    $done['apartmentRooms']['2']['balcony'] = $garden('seeds', 'seed_tomato');
    $store(7, $done, array_column($db->rows('SELECT id FROM ' . $db->table(HomeTending::TABLE) . ' WHERE owner_id = 7'), 'id'));
    $was = $purse(7);
    $out['taken'] = ['sold' => $release(111, 'quarter-00000000000000f1'), 'again' => $release(111, 'quarter-00000000000000f1'), 'paid' => $purse(7) - $was, 'plant' => $release(112), 'waiting' => $waiting(), 'after' => $tend(7, 'balcony:1', 'harvest')];

    // A deleted character's model home, picked before it went back on sale: their save is the garden as it was left.
    $logins = new Logins($db);
    $logins->link(14, 7, $now - 90 * 86400);
    $out['deleted'] = ['tend' => $tend(14, 'model:1', 'harvest'), 'before' => $plot(14, 'modelRooms', 'yard')['state']];
    $logins->retire(14, $now - 31 * 86400);
    $sig = ServiceCall::sign('POST', Quarter::LOTS, time(), bin2hex(random_bytes(8)), '', GRODDLE_REALTIME_SECRET);
    $r1 = new Request(Method::Post, Quarter::LOTS, [], [ServiceCall::HEADER => $sig], [], '', true, 'groddle.test');
    (new Quarter($seams(0, $r1)))->lotsRoute($r1); // the realtime server's read puts the home back on sale
    $out['deleted'] += ['held' => (int) $db->value("SELECT COUNT(*) FROM {$lots} WHERE user_id = 14"), 'waiting' => $waiting(14), 'after' => $plot(14, 'modelRooms', 'yard')];

    // A save that lists a hundred thousand ids asks the table about no more than the game keeps, its newest.
    $ids = array_map(static fn (int $i): string => 'tend-' . sprintf('%016x', $i), range(1, 100000));
    $state = json_decode((string) json_encode(['systems' => ['features' => ['neighbours-mp' => ['tended' => $ids]]]]));
    $db->execute('INSERT INTO ' . $db->table(HomeTending::TABLE) . " (id, owner_id, visitor_id, yard, garden, plot, act, seed, at_ms, created_at) VALUES (?, 8, 7, 'back', 'g1', '1-1', 'water', '', 1, ?), ('tend-ffffffffffffffff', 8, 7, 'back', 'g1', '1-1', 'water', '', 2, ?)", [end($ids), $stamp, $stamp]);
    $out['cap'] = ['looked' => count(HomeTending::applied($state)), 'last' => HomeTending::applied($state)[count(HomeTending::applied($state)) - 1] === end($ids), 'waits' => array_column(HomeTending::rowsFor($db, 8, $state), 'id')];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
