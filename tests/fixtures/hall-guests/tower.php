<?php
/**
 * A Tower's guestbook (TowerGuestbook) and its Note Poles as the site hands them out (HomeStreet) on a throwaway
 * MariaDB database (test_groddle_towerguests_<hex>), made from the site's minn.json and dropped at the end.
 * Prints what happened as JSON. The players are made-up fixtures.
 *
 *   php tests/fixtures/hall-guests/tower.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> book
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

use Groddle\Minn\AdminConsole;
use Groddle\Minn\Buddies;
use Groddle\Minn\Characters;
use Groddle\Minn\HomeStreet;
use Groddle\Minn\Logins;
use Groddle\Minn\Moderation;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\TowerGuestbook;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;

const PREFIX = 'wp_';
define('GRODDLE_REALTIME_SECRET', 'tower-guests-test-secret-tower-guests-test');
const ADA = 930;   // a Tower of three floors
const BEA = 931;   // a Tower of two floors
const CY = 932;    // a home, no Tower built
const DI = 933;    // a visitor
const DI2 = 934;   // the visitor's other character
const ED = 935;    // another visitor
const LOW = 936;   // a visitor of level 2
const NEW_ = 937;  // still in the tutorial

$connect = static function (?string $db = null) use ($host, $user, $pass): mysqli {
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
};
$name = 'test_groddle_towerguests_' . bin2hex(random_bytes(4));
$root = $connect();
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = $connect($name);
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $note = ['title' => 'Up here', 'body' => 'What a shit view <3', 'by' => ['id' => ADA, 'name' => 'Zz Ada'], 'at' => 5];
    $poles = [
        ['id' => 1, 'room' => 'street', 'rx' => 10], ['id' => 2, 'room' => 'house', 'rx' => 20], ['id' => 3, 'room' => 'tower', 'floor' => 0, 'rx' => 700, 'note' => $note],
        ['id' => 4, 'room' => 'tower', 'floor' => 2, 'rx' => 300], ['id' => 5, 'room' => 'tower', 'floor' => 3, 'rx' => 300], ['id' => 6, 'room' => 'tower', 'floor' => -1, 'rx' => 300], ['id' => 7, 'room' => 'roof', 'rx' => 1],
    ];
    $towers = [ADA => ['built' => true, 'floors' => 3], BEA => ['built' => true, 'floors' => 2], CY => ['built' => false, 'floors' => 2]];
    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy', DI => 'Zz Di', DI2 => 'Zz Dido', ED => 'Zz Ed', LOW => 'Zz Low', NEW_ => 'Zz New'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        $features = ['home-tower' => $towers[$id] ?? (object) [], 'home-street-mp' => ['poles' => $poles], 'newxp' => ['status' => $id === NEW_ ? 'active' : 'done']];
        $state = ['player' => ['currants' => 100], 'systems' => ['home' => ['owned' => $id !== ED], 'features' => $features]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at, level) VALUES (?, ?, 1, ?, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now), $id === LOW || $id === DI2 ? 2 : 5]);
    }
    $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at) VALUES (?, ?, ?)', [DI2, DI, $at($now)]);
    $caps = Capabilities::fromDb($db);
    $server = new Fake(['*' => ['status' => 'ok']]);
    $call = static function (string $class, int $as, Method $m, string $path, string $fn, array $args, array $body = []) use ($db, $site, $caps, $server): array {
        $r = new Request($m, $path, [], [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
        $h = new $class(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as), $server->http()));
        try {
            $a = $h->{$fn}($r, ...$args);
            return ['status' => $a->status, 'body' => json_decode($a->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $path = static fn (int $owner, string $rest = ''): string => "/groddle/v1/homes/{$owner}/tower/guestbook{$rest}";
    $book = static fn (int $as, int $owner) => $call(TowerGuestbook::class, $as, Method::Get, $path($owner), 'show', [(string) $owner]);
    $sign = static fn (int $as, int $owner, mixed $text) => $call(TowerGuestbook::class, $as, Method::Post, $path($owner), 'signRoute', [(string) $owner], ['text' => $text]);
    $seen = static fn (int $as, int $owner, mixed $page) => $call(TowerGuestbook::class, $as, Method::Put, $path($owner, '/seen'), 'seenRoute', [(string) $owner], ['page' => $page]);
    $remove = static fn (int $as, int $owner, int $page) => $call(TowerGuestbook::class, $as, Method::Delete, $path($owner, "/{$page}"), 'removeRoute', [(string) $owner, (string) $page]);
    $report = static fn (int $as, int $owner, int $page, string $why = '') => $call(TowerGuestbook::class, $as, Method::Post, $path($owner, "/{$page}/report"), 'report', [(string) $owner, (string) $page], ['why' => $why]);
    $street = static fn (int $as, int $owner) => $call(HomeStreet::class, $as, Method::Get, "/groddle/v1/homes/{$owner}/street", 'street', [(string) $owner]);
    $block = static fn (int $a, int $b) => $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [$a, $b, $at($now)]);
    $t = $db->table(TowerGuestbook::TABLE);

    // The poles: who is told of which.
    $rooms = static fn (array $a): array => array_map(static fn (array $p): string => $p['id'] . ':' . $p['room'] . (isset($p['floor']) ? $p['floor'] : ''), $a['body']['poles']);
    $out['poles'] = ['owner' => $rooms($street(ADA, ADA)), 'visitor' => $rooms($street(DI, ADA)), 'noTower' => $rooms($street(CY, CY))];
    $out['note'] = array_values(array_filter($street(DI, ADA)['body']['poles'], static fn (array $p): bool => $p['id'] === 3))[0]['note'];

    // The book.
    $out['empty'] = $book(DI, ADA);
    $out['none'] = [$book(DI, CY), $sign(DI, CY, 'Hello')['code'] ?? null, $book(DI, 999999)['status'], $book(DI, ED)['status'], $street(CY, CY)['body']['guestbook']];
    $out['tutorial'] = [$book(NEW_, ADA)['code'] ?? null, $sign(NEW_, ADA, 'Hello')['code'] ?? null, $book(DI, NEW_)['code'] ?? null];
    $out['first'] = $sign(DI, ADA, "Lovely   tower!\nBack <b>Saturday</b>. \u{202e}" . str_repeat('x', 200));
    $out['refused'] = [$sign(DI, ADA, 'Again')['code'] ?? null, $sign(DI2, ADA, 'The other one')['code'] ?? null, $sign(LOW, ADA, 'Hello')['code'] ?? null, $sign(ED, ADA, "  \n ")['code'] ?? null];
    $out['otherTower'] = [$sign(DI, BEA, 'And yours')['status'], count($book(ADA, BEA)['body']['pages']), count($book(ADA, ADA)['body']['pages'])];
    $out['swear'] = $sign(ED, ADA, 'What a shit tower')['body']['pages'][0]['text'] ?? null;
    $a = $book(ADA, ADA)['body'];
    $out['ada'] = ['card' => $street(ADA, ADA)['body']['guestbook'], 'new' => $a['new'], 'lead' => $a['lead'], 'remove' => array_column($a['pages'], 'remove')];
    $out['di'] = ['card' => $street(DI, ADA)['body']['guestbook'], 'lead' => $book(DI, ADA)['body']['lead'], 'remove' => array_column($book(DI, ADA)['body']['pages'], 'remove')];
    $ids = array_column($a['pages'], 'id');
    $out['seen'] = [$seen(DI, ADA, $ids[0])['body'], $street(ADA, ADA)['body']['guestbook'], $seen(ADA, ADA, 'x')['status'], $seen(ADA, ADA, 999999)['body'], $street(ADA, ADA)['body']['guestbook']];
    $out['own'] = [$sign(ADA, ADA, 'Mind the snails')['status'], $street(ADA, ADA)['body']['guestbook']];

    // Reports and removing. A line is only reached through the Tower it was signed in.
    $out['report'] = [$report(DI2, ADA, $ids[1])['status'], $report(BEA, ADA, $ids[0], 'Rude')['status'], $report(BEA, ADA, $ids[0])['body'], $report(BEA, BEA, $ids[0])['status']];
    $out['ticket'] = $db->value('SELECT body FROM ' . $db->table('groddle_ticket_messages') . ' LIMIT 1');
    $out['remove'] = [$remove(BEA, ADA, $ids[0])['status'], $remove(BEA, BEA, $ids[0])['status'], array_column($remove(DI, ADA, $ids[1])['body']['pages'], 'id'), $remove(ADA, ADA, $ids[0])['status'], $remove(ADA, ADA, $ids[0])['status'], $sign(ED, ADA, 'Another')['code'] ?? null];

    // Blocks: the owner's keeps a player out of the book and its other characters from signing; the reader's own hides lines.
    $db->execute("DELETE FROM {$t}");
    $sign(ED, ADA, 'Hello');
    $block(DI, ED);
    $out['readerBlocks'] = [count($book(DI, ADA)['body']['pages']), count($book(ADA, ADA)['body']['pages'])];
    $db->execute('DELETE FROM ' . $db->table(Buddies::IGNORES));
    $block(ADA, DI2);
    $id = (int) $db->value("SELECT id FROM {$t} LIMIT 1");
    $out['blocked'] = [$book(DI2, ADA)['code'] ?? null, $sign(DI2, ADA, 'Hi')['code'] ?? null, $seen(DI2, ADA, 1)['code'] ?? null, $remove(DI2, ADA, $id)['code'] ?? null, $report(DI2, ADA, $id)['code'] ?? null, $sign(DI, ADA, 'Hi')['code'] ?? null];
    $db->execute('DELETE FROM ' . $db->table(Buddies::IGNORES));

    // Muted, then suspended.
    $db->execute('INSERT INTO ' . $db->table(Moderation::RESTRICTIONS) . " (user_id, kind, scope, created_at) VALUES (?, 'silence', 'chat', ?)", [DI, $at($now)]);
    $out['muted'] = $sign(DI, ADA, 'Hello')['code'] ?? null;
    $db->execute('DELETE FROM ' . $db->table(Moderation::RESTRICTIONS));
    AdminConsole::banLogin($db, ED, 'test', ADA);
    $out['banned'] = [$sign(ED, BEA, 'Hello')['code'] ?? null, count($book(ADA, ADA)['body']['pages'])];

    // The newest hundred.
    $db->execute("DELETE FROM {$t}");
    for ($i = 1; $i <= 120; $i++) {
        $db->execute("INSERT INTO {$t} (owner_id, author_id, login_id, day, body, created_at) VALUES (?, ?, ?, ?, ?, ?)", [ADA, CY, 5000 + $i, gmdate('Y-m-d', $now - 86400), "Line {$i}", $at($now - 86400)]);
    }
    $out['kept'] = [$sign(DI, ADA, 'The newest')['status'], count($book(ADA, ADA)['body']['pages']), (int) $db->value("SELECT COUNT(*) FROM {$t}")];
    $out['calls'] = count($server->sent());
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = true;
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
