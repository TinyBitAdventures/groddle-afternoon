<?php
/**
 * A key to one home (I772): the site's routes (Neighbours.php, Quarter.php, LedgerBoxes.php, HomeTending.php) on a
 * throwaway MariaDB database, made here from the site's minn.json and dropped at the end. The players are made up.
 * Prints what happened as JSON (tests/home-keys-i772.test.js).
 *
 *   KEYS_DB_HOST=… KEYS_DB_USER=… KEYS_DB_PASS=… php home-keys.php <engine public/minn> <groddle-afternoon-site> <game public>
 */
declare(strict_types=1);
[, $engine, $extension, $public] = $argv;
// In the environment, not the arguments: a failed run prints its command line.
[$host, $user, $pass] = [getenv('KEYS_DB_HOST'), getenv('KEYS_DB_USER'), (string) getenv('KEYS_DB_PASS')];
define('ABSPATH', sys_get_temp_dir() . '/');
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
use Groddle\Minn\Economy;
use Groddle\Minn\HomeTending;
use Groddle\Minn\Buddies;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerBoxes;
use Groddle\Minn\LedgerStarter;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Neighbours;
use Groddle\Minn\Quarter;
use Groddle\Minn\RealtimeTicket;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
const APT_FLOOR = 'GAPTTEST000FLR1';
const TREE_BLOCK = 'GTRDW1100BLOCK1';
const PLAYERS = [7 => 'Zz Ada', 8 => 'Zz Bo', 9 => 'Zz Cy', 10 => 'Zz Di', 12 => 'Zz Fy', 13 => 'Zz Gus'];

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_homekeys_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $cab = static fn (int $id, string $what): array => ['placed' => [['id' => $id, 'classTsid' => 'bag_furniture_cabinet', 'slot' => 'floor', 'x' => 200, 'y' => 0, 'contents' => [['classTsid' => $what, 'count' => 3]]]]];
    $garden = ['gardens' => ['g1' => ['plots' => ['1-1' => ['state' => 'clean', 'wet' => false]]]]];
    $adaHomes = ['decor' => ['placed' => []], 'apartment' => $cab(5, 'apple') + ['balcony' => $garden], 'treehouse' => $cab(6, 'plum'), 'apartmentRooms' => ['1' => $cab(5, 'cherry') + ['balcony' => $garden]], 'treehouseRooms' => ['1' => $cab(6, 'lemon')]];
    foreach (PLAYERS as $id => $char) {
        $state = ['inventory' => (object) [], 'player' => ['currants' => 100000, 'level' => 30], 'systems' => ['home' => ['owned' => $id !== 13, 'style' => 'meadow'], 'features' => ['homes' => (object) ($id === 7 ? $adaHomes : [])]]];
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $at($now - 86400)]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $now): void {
        foreach (array_keys(PLAYERS) as $id) {
            $ledger->lock($id, $now);
        }
    });
    $t = $db->table(Quarter::TABLE);
    // As live stands since extra homes came (Quarter::MIGRATED_SLOTS): several of a kind for one player.
    $db->execute("ALTER TABLE {$t} DROP INDEX user_kind, ADD KEY user_kind (user_id, kind)");
    // Ada: two apartments, two treehouses, the second one's name hidden. Fy sold a first apartment and kept the second.
    $lot = static fn (string $street, int $lot, int $id, string $kind, int $room, int $show = 1) => $db->execute("INSERT INTO {$t} (street, lot, user_id, kind, claimed_at, paid, room, show_name) VALUES (?, ?, ?, ?, ?, 1000, ?, ?)", [$street, $lot, $id, $kind, $at($now - 500), $room, $show]);
    $lot(APT_FLOOR, 110, 7, 'apartment', 0);
    $lot(APT_FLOOR, 120, 7, 'apartment', 1);
    $lot(TREE_BLOCK, 1105, 7, 'treehouse', 0);
    $lot(TREE_BLOCK, 1115, 7, 'treehouse', 1, 0);
    $lot(APT_FLOOR, 140, 12, 'apartment', 1);

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $get = static fn (string $path, array $query = []): Request => new Request(Method::Get, $path, $query, [], [], '', true, 'groddle.test');
    $call = static function (Request $r, Closure $work): array {
        try {
            $res = $work($r);
            return ['http' => $res->status] + (array) json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode, 'text' => $e->getMessage()];
        }
    };
    $r0 = $get('/');
    (new Quarter($seams(7, $r0)))->block($r0, APT_FLOOR); // Quarter's own migrations
    $db->execute('INSERT INTO ' . $db->table(Quarter::UNLOCKS) . ' (user_id, tier, slots, paid, op, unlocked_at) VALUES (7, 1, 3, 25000, ?, ?)', ['deed-0000000000000001', $at($now)]);
    $claims = static fn (?string $token): ?array => $token === null ? null : json_decode(base64_decode(strtr(explode('.', $token)[0], '-_', '+/')), true);
    $visit = static function (int $as, int $owner = 7) use ($get, $seams, $claims): array {
        $h = $get('/groddle/v1/homes/' . $owner);
        $v = json_decode((new Neighbours($seams($as, $h)))->home($h, (string) $owner)->body, true);
        $c = $claims($v['pass']['token']);
        return ['keys' => $v['keys'], 'key' => $v['key'], 'aptKey' => $v['aptKey'], 'rooms' => array_column($v['rooms'] ?? [], 'at'), 'apartment' => $v['insideApartment'], 'treehouse' => $v['insideTreehouse'], 'inside' => $v['inside'], 'pass' => ['key' => $c['key'], 'aptKey' => $c['aptKey'], 'keys' => $c['keys']]];
    };
    $keys = static fn (int $as): array => $call($get('/groddle/v1/keys'), fn (Request $r) => (new Neighbours($seams($as, $r)))->keys($r));
    $told = static function (array $a) use ($claims): array {
        $c = isset($a['told']) ? $claims($a['told']) : null;
        return array_intersect_key($a, ['http' => 1, 'code' => 1, 'text' => 1, 'at' => 1]) + ($c === null ? [] : ['told' => array_intersect_key($c, ['to' => 1, 'on' => 1, 'at' => 1, 'one' => 1])]);
    };
    $give = static fn (int $as, array $body): array => $told($call(new Request(Method::Post, '/groddle/v1/keys', [], ['content-type' => 'application/json'], [], (string) json_encode($body), true, 'groddle.test'), fn (Request $r) => (new Neighbours($seams($as, $r)))->grant($r)));
    $take = static fn (int $as, int $from, array $query = []): array => $told($call(new Request(Method::Delete, '/groddle/v1/keys/' . $from, $query, [], [], '', true, 'groddle.test'), fn (Request $r) => (new Neighbours($seams($as, $r)))->revoke($r, (string) $from)));
    $signed = static function (string $route, array $body, Closure $work) use ($call): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        return $call(new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test'), $work);
    };
    $op = static fn (): string => 'quarter-' . bin2hex(random_bytes(8));
    $claim = static fn (string $street, int $lot, int $id = 7): array => array_intersect_key($signed(Quarter::CLAIM, ['op' => $op(), 'id' => $id, 'street' => $street, 'lot' => $lot], fn (Request $r) => (new Quarter($seams(0, $r)))->claimRoute($r)), ['status' => 1, 'room' => 1, 'why' => 1]);
    $release = static fn (string $street, int $lot, int $id = 7): array => array_intersect_key($signed(Quarter::RELEASE, ['op' => $op(), 'id' => $id, 'street' => $street, 'lot' => $lot], fn (Request $r) => (new Quarter($seams(0, $r)))->releaseRoute($r)), ['status' => 1, 'room' => 1]);
    $table = static function (string $place) use ($db): array {
        $rows = $db->rows('SELECT owner_id, holder_id' . ($place === 'homes' ? ', place' : '') . ' FROM ' . $db->table(['house' => Neighbours::KEYS, 'apartment' => Neighbours::APT_KEYS, 'homes' => Neighbours::HOME_KEYS][$place]) . ' ORDER BY 1, 2' . ($place === 'homes' ? ', 3' : ''));
        return array_map(static fn (array $r): string => implode(' ', $r), $rows);
    };
    $all = static fn (): array => ['house' => $table('house'), 'apartment' => $table('apartment'), 'homes' => $table('homes')];

    // Keys as they were given before: Cy the house's, Di the apartment's, Bo the key to Fy's one apartment (the second).
    foreach ([[Neighbours::KEYS, 7, 9], [Neighbours::APT_KEYS, 7, 10], [Neighbours::APT_KEYS, 12, 8]] as [$kt, $o, $h]) {
        $db->execute('INSERT INTO ' . $db->table($kt) . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [$o, $h, $at($now - 100)]);
    }
    $see = static fn (): array => ['cy' => $visit(9), 'di' => $visit(10), 'bo' => $visit(8), 'boAtFy' => $visit(8, 12)];
    // The table not there yet: every key as before, a key to one further home waits.
    $db->execute('RENAME TABLE ' . $db->table(Neighbours::HOME_KEYS) . ' TO ' . PREFIX . 'later');
    $out['early'] = ['see' => $see(), 'rows' => count($keys(9)['received']), 'give' => $give(7, ['id' => 8, 'at' => 'apartment:1', 'one' => true]), 'house' => $give(7, ['id' => 8, 'at' => 'house', 'one' => true])['http'], 'back' => $take(7, 8, ['at' => 'house', 'one' => '1'])['http']];
    $db->execute('RENAME TABLE ' . PREFIX . 'later TO ' . $db->table(Neighbours::HOME_KEYS));
    // The table there, two homes with one number (not numbered yet): nothing is split.
    $db->execute("UPDATE {$t} SET room = 0 WHERE lot = 120");
    $out['unnumbered'] = Neighbours::splitKeys($db);
    $db->execute("UPDATE {$t} SET room = 1 WHERE lot = 120");
    $out['beforeSplit'] = ['see' => $see(), 'rows' => $all()];
    $out['cyKeys'] = $keys(9);
    $out['afterSplit'] = ['see' => $see(), 'rows' => $all()];
    $out['adaKeys'] = $keys(7);
    $out['fyKeys'] = $keys(12);
    $out['boKeys'] = $keys(8);
    $out['gusKeys'] = array_intersect_key($keys(13), ['homes' => 1, 'hasHouse' => 1]);
    // One home back from a key that opened them all; splitting again gives nothing back.
    $out['takeOne'] = $take(7, 9, ['at' => 'treehouse', 'one' => '1']);
    $out['takeSecond'] = $take(7, 10, ['at' => 'apartment:1']);
    $out['takeAgain'] = $take(7, 10, ['at' => 'apartment:1']);
    $out['again'] = Neighbours::splitKeys($db);
    $out['afterTake'] = ['see' => $see(), 'rows' => $all()];

    // Giving: one home by its name; homes not held; the older game's words.
    $out['give'] = [
        'second' => $give(7, ['id' => 8, 'at' => 'apartment:1', 'one' => true]),
        'twice' => $give(7, ['id' => 8, 'at' => 'apartment:1', 'one' => true])['http'],
        'unheld' => $give(7, ['id' => 8, 'at' => 'apartment:2', 'one' => true]),
        'unheldTree' => $give(7, ['id' => 8, 'at' => 'treehouse:44', 'one' => true]),
        'none' => $give(8, ['id' => 7, 'at' => 'treehouse', 'one' => true]),
        'noneApt' => $give(8, ['id' => 7, 'at' => 'apartment:1', 'one' => true]),
        'noHouse' => $give(13, ['id' => 7]),
        'nonsense' => [$give(7, ['id' => 8, 'at' => 'apartment:0']), $give(7, ['id' => 8, 'at' => ['apartment']]), $give(7, ['id' => 8, 'at' => "apartment:1' OR 1=1"])],
        'olderFy' => $give(12, ['id' => 9, 'at' => 'apartment']),
        'firstByName' => $give(12, ['id' => 9, 'at' => 'apartment', 'one' => true]),
        'olderHouse' => $give(7, ['id' => 10]),
    ];
    $out['afterGive'] = $see();
    $cabinet = static fn (int $as, int $uid): int => $call($get('/groddle/v1/homes/7/cabinets/' . $uid), fn (Request $r) => (new LedgerBoxes($seams($as, $r)))->cabinetRoute($r, '7', (string) $uid))['http'];
    $out['cabinets'] = ['boFirst' => $cabinet(8, LedgerBoxes::apartmentUid(5)), 'boSecond' => $cabinet(8, LedgerBoxes::apartmentUid(5, 1)), 'cyTree' => $cabinet(9, LedgerBoxes::treehouseUid(6)), 'cyTree1' => $cabinet(9, LedgerBoxes::treehouseUid(6, 1)), 'diTree1' => $cabinet(10, LedgerBoxes::treehouseUid(6, 1))];
    $move = static fn (string $id, int $as, int $uid, string $what): array => Ledger::atomically($db, fn () => LedgerBoxes::cabinetMove($db, $ledger, Economy::shared(), LedgerStarter::table(), $id, $as, 7, $uid, 'take', null, $what, 1, time()));
    $out['takes'] = ['boSecond' => $move('cab-00000000000000d1', 8, LedgerBoxes::apartmentUid(5, 1), 'cherry')['status'], 'boFirst' => $move('cab-00000000000000d2', 8, LedgerBoxes::apartmentUid(5), 'apple')['why'] ?? null];
    $tend = static fn (int $as, string $yard): ?bool => $call(new Request(Method::Post, '/groddle/v1/homes/7/tend', [], ['content-type' => 'application/json'], [], (string) json_encode(['acts' => [['yard' => $yard, 'garden' => 'g1', 'plot' => '1-1', 'act' => 'water']]]), true, 'groddle.test'), fn (Request $r) => (new HomeTending($seams($as, $r)))->tend($r, '7'))['acts'][0]['ok'] ?? null;
    $out['tend'] = ['boFirst' => $tend(8, 'balcony'), 'boSecond' => $tend(8, 'balcony:1'), 'diFirst' => $tend(10, 'balcony'), 'diSecond' => $tend(10, 'balcony:1')];
    $nameSeen = static function (int $as, int $lot) use ($call, $get, $seams): mixed {
        $b = $call($get('/groddle/v1/quarter/' . TREE_BLOCK), fn (Request $r) => (new Quarter($seams($as, $r)))->block($r, TREE_BLOCK));
        return array_column($b['lots'], null, 'lot')[$lot]['owner']['name'] ?? null;
    };
    $out['hiddenName'] = ['cy' => $nameSeen(9, 1115), 'di' => $nameSeen(10, 1115)];

    // The limits: a home's own hundred; one keyring for all of them.
    $fill = static function (string $sql, int $n) use ($db, $at, $now): void {
        for ($i = 0; $i < $n; $i++) {
            $db->execute($sql, [2000 + $i, $at($now)]);
        }
    };
    $hk = $db->table(Neighbours::HOME_KEYS);
    $fill("INSERT INTO {$hk} (owner_id, holder_id, place, granted_at) VALUES (7, ?, 'treehouse:1', ?)", 99);
    $out['full'] = [$give(7, ['id' => 8, 'at' => 'treehouse:1', 'one' => true]), $give(7, ['id' => 8, 'at' => 'treehouse', 'one' => true])['http']];
    $db->execute("DELETE FROM {$hk} WHERE holder_id >= 2000");
    $fill("INSERT INTO {$hk} (owner_id, holder_id, place, granted_at) VALUES (?, 13, 'treehouse', ?)", 100);
    $out['ringFull'] = $give(7, ['id' => 13, 'at' => 'house', 'one' => true]);
    $db->execute("DELETE FROM {$hk} WHERE owner_id >= 2000");

    // Sold: its keys go with it, and the next home with its number starts with none.
    $out['sold'] = $release(APT_FLOOR, 120);
    $out['afterSold'] = ['bo' => $visit(8), 'rows' => $all()];
    $out['bought'] = $claim(APT_FLOOR, 130);
    $out['afterBought'] = ['bo' => $visit(8), 'di' => $visit(10)];
    $out['soldFirst'] = $release(APT_FLOOR, 110);
    $out['afterFirst'] = ['di' => $visit(10), 'ada' => array_column($keys(7)['homes'], 'lot', 'place')];
    // The house's key alone, the treehouses' each their own; an older game's take back is all of them.
    $give(7, ['id' => 9, 'at' => 'treehouse', 'one' => true]);
    $out['houseBack'] = $take(7, 9, ['at' => 'house', 'one' => '1']);
    $out['afterHouse'] = ['cy' => $visit(9), 'older' => array_column($keys(9)['received'], 'id'), 'given' => array_values(array_filter($keys(7)['given'], static fn (array $k): bool => $k['id'] === 9))];
    $out['olderBack'] = $take(7, 9);
    $out['afterOlder'] = $visit(9);
    // A block ends every key between two players.
    $give(7, ['id' => 9, 'at' => 'treehouse:1', 'one' => true]);
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (7, 9, ?)', [$at($now)]);
    $out['blockedGive'] = $give(7, ['id' => 9, 'at' => 'treehouse', 'one' => true]);
    $out['blocked'] = ['cy' => array_column($keys(9)['homeKeys']['received'], 'id'), 'rows' => $all()];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
