<?php
/**
 * "Edit bio" (#1975) against a throwaway MariaDB database: what the site repo's profile page
 * (src/PlayerPages.php bioControl()) draws for each reader and what PUT groddle/v1/profile
 * (src/Profiles.php write()) keeps, as JSON for tests/profile-bio-edit-1975.test.js. Also the
 * guidelines for clothes (src/MapsPages.php guideBody()). The database (test_groddle_bio_<hex>) is
 * made here and dropped at the end.
 *
 *   php tests/fixtures/profiles/bio-edit.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-bio-test-' . bin2hex(random_bytes(4));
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

use Groddle\Minn\Characters;
use Groddle\Minn\CommunityClothes;
use Groddle\Minn\Logins;
use Groddle\Minn\MapsPages;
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
use Minn\Http\RouteMiss;
use Minn\RestError;

const PREFIX = 'wp_';
const ADA = 930;  // the page's owner
const BEA = 931;  // another character of the same login
const CY = 932;   // someone else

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

$name = 'test_groddle_bio_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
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

    $person = static function (int $id, string $character, int $level) use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character) . $id, $at($now - 86400 + $id)]);
        $state = ['player' => ['level' => $level]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    };
    $person(ADA, 'Zz Ada', 7);
    $person(BEA, 'Zz Bea', 7);
    $person(CY, 'Zz Cy', 7);
    foreach ([ADA, BEA] as $id) {
        $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at) VALUES (?, ?, ?)', [$id, ADA, $at($now - 86400)]);
    }

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $page = static function (int $as, string $tab = '') use ($seams): array {
        $r = new Request(Method::Get, '/players/zz-ada/' . ($tab === '' ? '' : "{$tab}/"), [], [], [], '', true, 'groddle.test');
        $pages = new PlayerPages($seams($as, $r), StaticRoot::fromSite($seams($as, $r)));
        $res = $tab === '' ? $pages->profile($r, 'zz-ada') : $pages->subpage($r, 'zz-ada', $tab);
        preg_match('~<p class="profile-bio[^>]*>.*?</p>~s', $res->body, $bio);
        preg_match('~<textarea[^>]*>(.*?)</textarea>~s', $res->body, $area);
        return ['edit' => str_contains($res->body, 'data-bio-edit'), 'script' => str_contains($res->body, 'players/bio.js'), 'bio' => $bio[0] ?? '', 'area' => $area[1] ?? null, 'cache' => $res->headers['Cache-Control'] ?? null];
    };
    $put = static function (int $as, array $body) use ($seams): array {
        $r = new Request(Method::Put, '/groddle/v1/profile', [], [], [], json_encode($body), true, 'groddle.test');
        try {
            return ['status' => 200, 'about' => json_decode((new Profiles($seams($as, $r)))->write($r)->body, true)['about']];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode];
        }
    };
    $kept = static fn (int $id): ?string => ($v = $db->value('SELECT about FROM ' . $db->table(Profiles::TABLE) . ' WHERE user_id = ?', [$id])) === null ? null : (string) $v;

    foreach (['signed out' => 0, 'owner' => ADA, 'same login' => BEA, 'someone else' => CY] as $who => $as) {
        $out['pages'][$who] = $page($as);
    }
    $out['skills tab'] = $page(ADA, 'skills');
    $out['save'] = $put(ADA, ['id' => ADA, 'about' => "  Hello <b>there</b>\r\nsecond line  "]);
    $out['after'] = ['owner' => $page(ADA), 'signed out' => $page(0)];
    // The login switched to Bea while Ada's page was open: nothing is written, to either.
    $out['switched'] = $put(BEA, ['id' => ADA, 'about' => 'Ada, still']);
    $out['text id'] = $put(ADA, ['id' => (string) ADA, 'about' => 'no']);
    $out['kept'] = [$kept(ADA), $kept(BEA)];
    $out['long'] = [$put(ADA, ['id' => ADA, 'about' => str_repeat('é', 500)])['status'], $put(ADA, ['id' => ADA, 'about' => str_repeat('é', 501)])];
    $out['filtered'] = $put(ADA, ['id' => ADA, 'about' => 'well fuck']);
    $out['game'] = $put(ADA, ['about' => 'from the game']);
    $out['emptied'] = [$put(ADA, ['id' => ADA, 'about' => " \n "]), $page(ADA)];
    $out['pure'] = [PlayerPages::bioControl(0, ADA, 'x', '', 'abcdef0123'), PlayerPages::bioControl(CY, ADA, 'x', '', 'abcdef0123'), PlayerPages::bioControl(ADA, ADA, 'x', '', ''), PlayerPages::bioControl(ADA, ADA, 'Zz "Ada"', '</textarea><script>', 'abcdef0123')];
    // I806: "In Glitch I was ...", saved with the bio; who sees it and what it refuses; a report that it is not true.
    $was = static fn (): string => (string) $db->value('SELECT was_name FROM ' . $db->table(Profiles::TABLE) . ' WHERE user_id = ?', [ADA]);
    $line = static function (int $as, array $query = []) use ($seams): ?array {
        $r = new Request(Method::Get, '/players/zz-ada/', $query, [], [], '', true, 'groddle.test');
        $html = (new PlayerPages($seams($as, $r), StaticRoot::fromSite($seams($as, $r))))->profile($r, 'zz-ada')->body;
        return preg_match('~<div class="profile-was".*?</div>~s', $html, $m) !== 1 ? null : ['hidden' => str_contains($m[0], ' hidden'), 'words' => trim((string) preg_replace('/\s+/', ' ', html_entity_decode(strip_tags($m[0]), ENT_QUOTES))), 'form' => str_contains($m[0], 'report-name/')];
    };
    $out['was'] = ['before' => [$line(ADA), $line(CY)]];
    $out['was']['saved'] = $put(ADA, ['id' => ADA, 'about' => 'Hi', 'was' => "  Bog   whistle's "])['status'];
    $out['was']['kept'] = $was();
    $out['was']['bio only'] = [$put(ADA, ['id' => ADA, 'about' => 'Hello'])['status'], $was()];
    $out['was']['refused'] = array_map(static fn (mixed $w): array => $put(ADA, ['id' => ADA, 'about' => 'Changed', 'was' => $w]), ['long' => str_repeat('a', 33), 'html' => '<b>me</b>', 'address' => 'www.example', 'site' => 'see example.com', 'word' => 'fuck', 'marks' => '...', 'list' => ['x']]);
    $out['was']['after refusals'] = [$kept(ADA), $was()];
    $out['was']['lines'] = ['owner' => $line(ADA), 'player' => $line(CY), 'signed out' => $line(0)];
    $report = static function (int $as, string $nonce) use ($seams): ?string {
        $r = new Request(Method::Post, '/players/zz-ada/report-name/', [], [], [], '', true, 'groddle.test', ['_wpnonce' => $nonce]);
        $res = (new PlayerPages($seams($as, $r), StaticRoot::fromSite($seams($as, $r))))->reportName($r, 'zz-ada');
        return $res->headers['Location'] ?? $res->headers['location'] ?? null;
    };
    $tickets = static fn (): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(\Groddle\Minn\PlayerReports::TABLE));
    $out['was']['reports'] = [$report(CY, 'nope'), $report(0, 'nope'), $tickets(), $report(CY, \Minn\Auth\Nonce::create(CY, 'token-' . CY)), $tickets()];
    $out['was']['report'] = [(int) $db->value('SELECT reported_id FROM ' . $db->table(\Groddle\Minn\PlayerReports::TABLE)), (string) $db->value('SELECT body FROM ' . $db->table(\Groddle\Minn\TicketStore::MESSAGES))];
    $out['was']['thanks'] = $line(CY, ['reported' => 'sent']);
    $out['guide'] = ['first' => MapsPages::guideBody(true), 'after' => MapsPages::guideBody(false), 'title' => MapsPages::GUIDE_TITLE];
    $site->setOption(CommunityClothes::ENABLED, '1');
    $r = new Request(Method::Get, '/clothes/guidelines/', [], [], [], '', true, 'groddle.test');
    $status = static function () use ($seams, $r): int {
        try {
            return (new MapsPages($seams(0, $r)))->guide($r)->status;
        } catch (RouteMiss) {
            return 404;
        }
    };
    $out['guide open'] = $status();
    $site->setOption(CommunityClothes::ENABLED, '0');
    $out['guide closed'] = $status();
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n";
