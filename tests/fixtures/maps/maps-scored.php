<?php
/**
 * Runs the site repo's map maker gate (groddle-afternoon-site src/PlayerMaps.php letIn and scored,
 * MapsPages, MapKeys; Austin 2026-11-29: "open it for anyone who's received any scoring") against a
 * throwaway MariaDB database and prints what happened as JSON (tests/maps-scored-site.test.js): a
 * player whose login has a report credit worth more than 0 points gets in, counted across the
 * login's characters; a 0-point credit, no credit or an excluded account does not; a listed tester
 * and an administrator still do; a key follows its player's credits; the option off shuts everyone
 * out. The database (test_groddle_mapscored_<hex>) is made here and dropped at the end. The players
 * are made-up fixtures.
 *
 *   php tests/fixtures/maps/maps-scored.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-maps-scored-test-' . bin2hex(random_bytes(4));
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
use Groddle\Minn\Logins;
use Groddle\Minn\MapKeys;
use Groddle\Minn\MapsPages;
use Groddle\Minn\PlayerMaps;
use Groddle\Minn\ReportCredits;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\Http\RouteMiss;
use Minn\RestError;

const PREFIX = 'wp_';
const LISTED = 940;     // on groddle_maps_testers, no credits
const SCORED = 941;     // a 3-point credit
const ZERO = 942;       // only a 0-point credit
const NOBODY = 943;     // no credit, not listed
const MAIN = 944;       // a login with no credit of its own...
const ALT = 945;        // ...whose extra character has a 2-point credit
const ALT2 = 946;       // ...and another extra character with nothing
const ROOT = 947;       // an administrator, not listed
const LATER = 948;      // scored part way through, then taken back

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

$name = 'test_groddle_mapscored_' . bin2hex(random_bytes(4));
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

    $person = static function (int $id, string $character, string $role = 'subscriber') use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$role => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
    };
    foreach ([LISTED => 'Zz Lis', SCORED => 'Zz Sco', ZERO => 'Zz Zer', NOBODY => 'Zz Nob', MAIN => 'Zz Mai', ALT => 'Zz Alt', ALT2 => 'Zz Alt Two', LATER => 'Zz Lat', 54 => 'Zz Review'] as $id => $n) {
        $person($id, $n);
    }
    $person(ROOT, 'Zz Root', 'administrator');
    $logins = new Logins($db);
    $logins->link(ALT, MAIN, $now - 3600);
    $logins->link(ALT2, MAIN, $now - 1800);
    $credits = new ReportCredits($db);
    $credit = static fn (int $ticket, int $player, string $kind) => $credits->put($ticket, $player, ReportCredits::input(['kind' => $kind, 'reason' => 'made up']), $now);
    $credit(1, SCORED, 'bug_fixed');
    $credit(2, ZERO, 'none');
    $credit(3, ALT, 'improvement_shipped');
    $credit(4, 54, 'bug_fixed');

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, mixed $body = null, array $headers = []): Request => new Request($method, $path, [], $headers, [], $body === null ? '' : (is_string($body) ? $body : json_encode($body)), true, 'groddle.test');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            $body = json_decode($r->body, true);
            return ['status' => $r->status, 'body' => is_array($body) ? $body : null, 'html' => is_array($body) ? '' : $r->body];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        } catch (RouteMiss) {
            return ['status' => 404, 'code' => 'route_miss'];
        }
    };
    $bearer = static fn (?string $token): array => $token === null ? [] : ['authorization' => 'Bearer ' . $token];
    $maps = static function (int $as, ?string $token, string $fn, Method $method, string $path, mixed $body = null) use ($request, $seams, $answer, $bearer): array {
        $r = $request($method, $path, $body, $bearer($token));
        return $answer(static fn (): Response => (new PlayerMaps($seams($as, $r)))->{$fn}($r));
    };
    $me = static fn (int $as, ?string $token = null): array => $maps($as, $token, 'me', Method::Get, '/groddle/v1/maps/me');
    $list = static fn (int $as, ?string $token = null): array => $maps($as, $token, 'drafts', Method::Get, '/groddle/v1/maps/drafts');
    $create = static fn (int $as, string $title): array => $maps($as, null, 'create', Method::Post, '/groddle/v1/maps/drafts', ['title' => $title]);
    $page = static function (int $as) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, MapsPages::PATH);
        return $answer(static fn (): Response => (new MapsPages($seams($as, $r)))->page($r));
    };
    $makeKey = static function (int $as) use ($request, $seams, $answer): array {
        $r = $request(Method::Post, '/groddle/v1/maps/keys');
        return $answer(static fn (): Response => (new MapKeys($seams($as, $r)))->create($r));
    };
    $short = static fn (array $a): array => [$a['status'], $a['code'] ?? null];
    // Who a call answers for: maps/me's allowed and reason, then the list route's status.
    $who = static fn (int $as): array => [$me($as)['body']['allowed'] ?? null, $me($as)['body']['reason'] ?? null, $short($list($as))];

    $site->setOption(PlayerMaps::ENABLED, '1');
    $site->setOption(PlayerMaps::TESTERS, (string) LISTED);

    // == Who is let in ==
    $out['scored'] = [
        'helper' => array_map(static fn (int $id): bool => PlayerMaps::scored($db, $id), [SCORED, ZERO, NOBODY, MAIN, ALT, ALT2, LISTED, ROOT, 54, 0]),
        'listed' => $who(LISTED),
        'scored' => $who(SCORED),
        'zero' => $who(ZERO),
        'nobody' => $who(NOBODY),
        'main' => $who(MAIN),
        'alt' => $who(ALT),
        'alt2' => $who(ALT2),
        'root' => $who(ROOT),
        'excluded' => $who(54),
        'scoredCreate' => $short($create(SCORED, 'Scored Lane')),
        'altCreate' => $short($create(ALT2, 'Alt Lane')),
        'nobodyCreate' => $create(NOBODY, 'Nope'),
    ];

    // == The page: the maker for a scored player; the way in for one not let in ==
    $pageSco = $page(SCORED);
    $pageNob = $page(NOBODY);
    $out['page'] = [
        'scored' => [$pageSco['status'], str_contains($pageSco['html'], 'data-builder-mode="player"')],
        'nobody' => [$pageNob['status'], str_contains($pageNob['html'], htmlspecialchars(PlayerMaps::NOT_ALLOWED, ENT_QUOTES)) || str_contains($pageNob['html'], PlayerMaps::NOT_ALLOWED), str_contains($pageNob['html'], 'data-builder-mode')],
        'words' => PlayerMaps::NOT_ALLOWED,
    ];

    // == A key follows its player: scored later lets them make one; the credit taken back stops it ==
    $before = $short($makeKey(LATER));
    $credit(5, LATER, 'partial_or_clue');
    $made = $makeKey(LATER);
    $token = (string) ($made['body']['token'] ?? '');
    $keyOn = $short($list(0, $token));
    $credit(5, LATER, 'none');
    $keyOff = $short($list(0, $token));
    $sessionOff = $short($list(LATER));
    $credit(5, LATER, 'bug_fixed');
    $out['key'] = ['before' => $before, 'made' => $made['status'], 'on' => $keyOn, 'takenBack' => $keyOff, 'sessionTakenBack' => $sessionOff, 'scoredAgain' => $short($list(0, $token))];

    // == The option off shuts everyone out, scored, listed and administrators alike ==
    $site->setOption(PlayerMaps::ENABLED, '0');
    $out['off'] = [
        'scored' => $short($list(SCORED)),
        'alt' => $short($list(ALT2)),
        'listed' => $short($list(LISTED)),
        'root' => $short($list(ROOT)),
        'key' => $short($list(0, $token)),
        'page' => $short($page(SCORED)),
    ];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
