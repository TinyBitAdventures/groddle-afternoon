<?php
/**
 * The Players page's page buttons and full rows (I949; groddle-afternoon-site src/PageButtons.php,
 * PlayerPages::PER_PAGE), its leaderboards' and a player's page of buddies: on a throwaway MariaDB
 * database (test_groddle_pages_<hex>, made here and dropped at the end) with made-up players.
 * Prints JSON (tests/players-page-buttons-949.test.js).
 *
 *   php tests/fixtures/profiles/page-buttons.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass> [preview dir]
 *
 * With a preview dir each page is also written there, named by its address.
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$preview = $argv[7] ?? '';
$webroot = sys_get_temp_dir() . '/groddle-pages-test-' . bin2hex(random_bytes(4));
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
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\PlayerPages;
use Groddle\Minn\Profiles;
use Groddle\Minn\StaticRoot;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

const PREFIX = 'wp_';
const N = 170;   // three pages of 72: 72, 72 and 26
const NAMES = ['Applewick', 'Figgy', 'Mossbeard', 'Thistle', 'Clover', 'Jellybean', 'Tansy', 'Ivy', 'Barnaby', 'Gumdrop', 'Nettle', 'Umber', 'Dandy', 'Kipper', 'Bogwort', 'Inkwell', 'Pipkin', 'Wobble', 'Fennel', 'Larkspur', 'Crumpet', 'Juniper', 'Quill', 'Yarrow'];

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

$name = 'test_groddle_pages_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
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
    for ($i = 0; $i < N; $i++) {
        $id = 1100 + $i;
        $word = NAMES[$i % count(NAMES)] . ($i < count(NAMES) ? '' : ' ' . intdiv($i, count(NAMES)));
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400 * 90), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $word, strtolower($word), $at($now - $i * 86400)]);
        $state = ['player' => ['level' => 9, 'xp' => 1000 + $i, 'currants' => 1], 'systems' => ['achievements' => ['unlocked' => [], 'groups' => []], 'quests' => ['completed' => []]]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => (string) json_encode($state)]]), $at($now)]);
        $db->execute('INSERT INTO ' . $db->table(Profiles::TABLE) . ' (user_id, updated_at, avatar, avatar_at) VALUES (?, ?, ?, ?)', [$id, $at($now), 'x', $at($now)]);
        if ($i > 0) {
            $db->execute('INSERT INTO ' . $db->table(Buddies::TABLE) . ' (user_id, buddy_id, added_at) VALUES (1100, ?, ?)', [$id, $at($now - $i)]);
        }
    }
    $caps = Capabilities::fromDb($db);
    $get = static function (string $path, array $query, string $handler) use ($db, $site, $caps): string {
        $r = new Request(Method::Get, $path, $query, [], [], '', true, 'groddle.test');
        $s = new Seams($db, $site, $r, Reader::forUser(0, $caps, '', ''));
        $p = new PlayerPages($s, StaticRoot::fromSite($s));
        return $handler === 'index' ? $p->index($r)->body : $p->subpage($r, 'applewick', 'buddies')->body;
    };
    $see = static function (string $html, string $tile): array {
        preg_match_all('#<nav class="page-buttons" data-where="(top|bottom)" aria-label="([^"]+)"[^>]*>(.*?)</nav>#s', $html, $m, PREG_SET_ORDER);
        $navs = [];
        foreach ($m as $n) {
            preg_match_all('#<a class="pb" data-pb="(\w+)" aria-label="([^"]+)"( role="link" aria-disabled="true"| href="([^"]+)")#', $n[3], $b, PREG_SET_ORDER);
            $navs[$n[1]] = ['label' => $n[2], 'at' => trim(strip_tags(preg_match('#<span class="pb-at">(.*?</span>[^<]*)</span>#', $n[3], $a) ? $a[1] : '')), 'buttons' => array_column(array_map(static fn (array $x): array => [$x[1], isset($x[4]) ? html_entity_decode($x[4]) : null], $b), 1, 0)];
        }
        return ['tiles' => substr_count($html, $tile), 'navs' => $navs, 'top is above' => strpos($html, 'data-where="top"') < strpos($html, $tile)];
    };
    $tile = '<li><a class="player-tile"';
    foreach ([
        'page 1' => ['/players/', [], 'index', $tile],
        'page 2' => ['/players/', ['page' => '2'], 'index', $tile],
        'page 3' => ['/players/', ['page' => '3'], 'index', $tile],
        'page 99' => ['/players/', ['page' => '99'], 'index', $tile],
        'sorted' => ['/players/', ['sort' => 'level', 'page' => '2'], 'index', $tile],
        'found' => ['/players/', ['q' => 'thistle'], 'index', $tile],
        'nobody' => ['/players/', ['q' => 'nobody at all'], 'index', $tile],
        'board' => ['/players/', ['board' => 'xp', 'page' => '2'], 'index', '<li class="board-row'],
        'buddies' => ['/players/applewick/buddies/', ['page' => '2'], 'BUDDIES', $tile],
    ] as $k => [$path, $query, $handler, $needle]) {
        $html = $get($path, $query, $handler);
        $out['pages'][$k] = $see($html, $needle);
        if ($preview !== '') {
            @mkdir($preview, 0755, true);
            file_put_contents($preview . '/' . rawurlencode($path . ($query === [] ? '' : '?' . http_build_query($query))) . '.html', $html);
        }
    }
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = true;
    rmtree($webroot);
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
