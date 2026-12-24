<?php
/**
 * I471: the website's Snaps page (groddle-afternoon-site src/SnapsPage.php, PlayerPages::snapsPage) and the
 * mark that puts a Snap on it (Snaps::share), run against a throwaway MariaDB database; prints what happened
 * as JSON (tests/snaps-page-i471.test.js). The database (test_groddle_snapspage_<hex>) is made here and
 * dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/snaps/snaps-page-i471.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-snapspage-test-' . bin2hex(random_bytes(4));
mkdir($webroot . '/wp-content/uploads', 0755, true);
define('ABSPATH', $webroot . '/');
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

use Groddle\Minn\Buddies;
use Groddle\Minn\Characters;
use Groddle\Minn\Logins;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\PlayerPages;
use Groddle\Minn\SnapModeration;
use Groddle\Minn\Snaps;
use Groddle\Minn\SnapsPage;
use Groddle\Minn\StaticRoot;
use Groddle\Minn\TicketStore;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\RestError;

const PREFIX = 'wp_';
const ADA = 910;   // shares a lot
const BEA = 911;   // the reader; Ada is her buddy
const CY = 912;    // blocks Ada
const DEE = 913;   // Bea blocks Dee
const EVE = 914;   // retired
const FAY = 915;   // suspended
const GUS = 916;   // level 3
const HAL = 917;   // no character: a login that never made one
const STREET = 'LLI32G3NUTD100I';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function rmtree(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f) {
        $f->isDir() ? rmdir($f->getPathname()) : unlink($f->getPathname());
    }
    rmdir($dir);
}

$name = 'test_groddle_snapspage_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    // The table before this change, to see that sharing still works on it.
    $before = array_values(array_filter($manifest['tables']['groddle_snaps'], static fn (string $line): bool => !str_contains($line, 'page_at')));
    $manifest['tables']['groddle_snaps'] = $before;
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_author bigint(20) unsigned NOT NULL DEFAULT 0, post_date datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content longtext NOT NULL, post_title text NOT NULL, post_status varchar(20) NOT NULL DEFAULT 'publish', post_type varchar(20) NOT NULL DEFAULT 'post', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', rtrim($game, '/'));
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    $person = static function (int $id, string $character, int $level = 7) use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        if ($character === '') {
            return;
        }
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        $state = ['player' => ['level' => $level, 'imaginationUpgrades' => ['snapshotting']]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    };
    foreach ([[ADA, 'Zz Ada'], [BEA, 'Zz Bea'], [CY, 'Zz Cy'], [DEE, 'Zz Dee'], [EVE, 'Zz Eve'], [FAY, 'Zz Fay'], [GUS, 'Zz Gus', 3], [HAL, '']] as $p) {
        $person(...$p);
    }
    $ignore = $db->table(Buddies::IGNORES);
    $db->execute("INSERT INTO {$ignore} (user_id, ignored_id, added_at) VALUES (?, ?, ?), (?, ?, ?)", [CY, ADA, $at($now), BEA, DEE, $at($now)]);
    $db->execute('INSERT INTO ' . $db->table(Buddies::TABLE) . ' (user_id, buddy_id, added_at) VALUES (?, ?, ?)', [BEA, ADA, $at($now)]);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array $body = [], array $query = []): Request => new Request($method, $path, $query, [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $table = $db->table(Snaps::TABLE);
    $n = 0;
    $insert = static function (int $owner, string $caption, int $public = 0, ?int $page = null, array $more = []) use ($db, $table, $at, $now, &$n): int {
        $n++;
        $db->execute("INSERT INTO {$table} (user_id, file, street, x, y, caption, width, height, bytes, created_at, public) VALUES (?, ?, ?, 10, 20, ?, 960, 540, 205, ?, ?)", [$owner, bin2hex(random_bytes(16)) . '.jpg', STREET, $caption, $at($now - 9000 + $n), $public]);
        $id = $db->insertId();
        foreach ($more + ($page === null ? [] : ['page_at' => $at($page)]) as $col => $v) {
            $db->execute("UPDATE {$table} SET {$col} = ? WHERE id = ?", [$v, $id]);
        }
        return $id;
    };
    $share = static function (int $as, int $id, array $body) use ($request, $seams): array {
        $r = $request(Method::Post, "/groddle/v1/snaps/{$id}/public", $body);
        try {
            $a = (new Snaps($seams($as, $r)))->share($r, (string) $id);
            $snap = json_decode($a->body, true)['snap'];
            return ['status' => $a->status, 'public' => $snap['public'], 'snapsPage' => $snap['snapsPage'] ?? 'left out'];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode];
        }
    };
    $page = static function (int $as, array $query = []) use ($request, $seams): array {
        $r = $request(Method::Get, '/snaps/', [], $query);
        $s = $seams($as, $r);
        $a = (new PlayerPages($s, StaticRoot::fromSite($s)))->snapsPage($r);
        preg_match_all('#href="/players/[^"]+/snaps/(\d+)/" data-snap-open#', $a->body, $m);
        return ['status' => $a->status, 'ids' => array_map(intval(...), $m[1]), 'html' => $a->body, 'headers' => $a->headers];
    };

    // == Before the column is there: sharing works as it did, the page is empty ==
    $first = $insert(ADA, 'Before');
    $out['noColumn'] = ['share' => $share(ADA, $first, ['public' => true, 'page' => true]), 'private' => $share(ADA, $first, ['public' => false]), 'page' => $page(BEA)['ids']];
    $conn->query("ALTER TABLE {$table} ADD COLUMN page_at datetime DEFAULT NULL, ADD KEY page_at (page_at)");
    $db->execute("DELETE FROM {$table}");

    // == The mark: only from the button that says so ==
    $old = $insert(ADA, 'Public from before', 1);
    $a1 = $insert(ADA, 'One <b>bold</b>');
    $out['consent'] = [
        'older game' => $share(ADA, $a1, ['public' => true]),
        'not shown' => $page(BEA)['ids'],
        'not a true' => $share(ADA, $a1, ['public' => true, 'page' => 'yes']),
        'not yours' => $share(BEA, $a1, ['public' => true, 'page' => true]),
        'yes' => $share(ADA, $a1, ['public' => true, 'page' => true]),
        'shown' => $page(BEA)['ids'] === [$a1],
    ];
    $db->execute("UPDATE {$table} SET page_at = ? WHERE id = ?", [$at($now - 5), $a1]);
    $share(ADA, $a1, ['public' => true, 'page' => true]);
    $out['consent']['asked twice'] = $db->value("SELECT page_at FROM {$table} WHERE id = ?", [$a1]) === $at($now - 5);
    $out['consent']['older game again'] = $share(ADA, $a1, ['public' => true]);
    $out['consent']['private'] = $share(ADA, $a1, ['public' => false]);
    $out['consent']['gone'] = $page(BEA)['ids'];
    $out['consent']['old game public after private'] = $share(ADA, $a1, ['public' => true]);
    $db->execute("DELETE FROM {$table}");

    // == The page: two days before today, so a run near midnight counts the same ==
    $day = intdiv($now, 86400) * 86400 - 2 * 86400;
    $ada = [];
    for ($i = 0; $i < 6; $i++) {
        $ada[] = $insert(ADA, $i === 5 ? 'Six <b>bold</b>' : 'Ada ' . $i, 1, $day + 1000 + $i);
    }
    $hiddenPlace = $insert(BEA, 'My own', 1, $day + 900, ['hide_location' => 1]);
    $insert(ADA, 'Hidden by moderators', 1, $day + 2000, ['hidden' => 1]);
    $insert(ADA, 'Private with a mark', 0, $day + 2001);
    foreach ([DEE, EVE, FAY, GUS] as $i => $who) {
        $insert($who, "Not for Bea {$i}", 1, $day + 3000 + $i);
    }
    $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at, retired_at) VALUES (?, ?, ?, ?)', [EVE, EVE, $at($now - 999), $at($now)]);
    $db->execute('INSERT INTO ' . $db->table(Groddle\Minn\AdminConsole::BANS) . ' (user_id, reason, admin_user_id, created_at) VALUES (?, ?, 1, ?)', [FAY, 'x', $at($now)]);
    $older = $insert(CY, 'An older day', 1, $day - 86400 + 50);
    $everyone = $page(BEA);
    $out['page'] = [
        'status' => $everyone['status'],
        'ids' => $everyone['ids'],
        'want' => [$ada[5], $ada[4], $ada[3], $ada[2], $hiddenPlace, $older],
        'html' => $everyone['html'],
        'cache' => $everyone['headers']['Cache-Control'] ?? null,
        'street' => STREET,
        // Cy blocks Ada: neither sees the other's.
        'cy' => $page(CY)['ids'] === [$hiddenPlace, $older] || $page(CY)['ids'],
        'ada' => in_array($older, $page(ADA)['ids'], true),
        'buddies' => $page(BEA, ['show' => 'buddies'])['ids'] === [$ada[5], $ada[4], $ada[3], $ada[2]],
        'no buddies' => $page(CY, ['show' => 'buddies'])['html'],
        'signed out' => $page(0)['html'],
        'no character' => $page(HAL)['html'],
        'junk' => $page(BEA, ['show' => 'x', 'before' => "1' OR 1"])['ids'] === $everyone['ids'],
    ];

    // == Reported: off the page while the report is open; back when it is closed, but not for who reported it ==
    $ticket = (new TicketStore($db))->open(CY, 'A made-up report', [], $now);
    $db->execute('INSERT INTO ' . $db->table(SnapModeration::TABLE) . ' (snap_id, reporter_login, reporter_id, owner_id, ticket_id, created_at) VALUES (?, ?, ?, ?, ?, ?)', [$hiddenPlace, CY, CY, BEA, $ticket, $at($now)]);
    $out['reported'] = ['open' => in_array($hiddenPlace, $page(ADA)['ids'], true)];
    (new TicketStore($db))->setStatus($ticket, 'closed', $now, 'admin');
    $out['reported'] += ['closed' => in_array($hiddenPlace, $page(ADA)['ids'], true), 'reporter' => in_array($hiddenPlace, $page(CY)['ids'], true)];

    // == Paging: every card once, in order, whatever the page's size ==
    $extra = [];
    for ($i = 0; $i < 9; $i++) {
        // Three at the same second, and a day between some.
        $extra[] = $insert([ADA, BEA, CY][$i % 3], "Extra {$i}", 1, $day - (2 + intdiv($i, 3)) * 86400 + 77);
    }
    $all = array_merge(...array_map(static fn (array $d): array => array_column($d['cards'], 'id'), SnapsPage::read($db, BEA, '', null, 500)['days']));
    foreach ([1, 2, 3, 5] as $size) {
        $got = [];
        $before = null;
        $turns = 0;
        do {
            $r = SnapsPage::read($db, BEA, '', $before, $size);
            foreach ($r['days'] as $d) {
                array_push($got, ...array_column($d['cards'], 'id'));
            }
            $before = $r['next'] === null ? null : SnapsPage::before($r['next'][0] . '-' . $r['next'][1]);
        } while ($before !== null && ++$turns < 60);
        $out['paging'][$size] = $got === $all;
    }
    $out['pagingTotal'] = count($all);
    $explain = $db->rows("EXPLAIN SELECT id FROM {$table} WHERE page_at >= ? AND page_at < ? ORDER BY page_at DESC", [$at($day), $at($day + 86400)]);
    $out['index'] = array_filter(explode(',', (string) $explain[0]['possible_keys']), static fn (string $k): bool => $k === 'page_at') !== [];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n";
