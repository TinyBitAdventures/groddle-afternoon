<?php
/**
 * Runs the site repo's votes on community maps (groddle-afternoon-site src/MapVotes.php, the play
 * bundle and maps/shared opened to everyone in src/PlayerMaps.php, MapsArt for shared maps, and the
 * /maps/ listing and its vote form in src/MapsPages.php; lane mapvote, Austin 2026-11-29: "Everyone
 * should be able to vote on maps") against a throwaway MariaDB database and prints what happened as
 * JSON (tests/map-votes-site.test.js). The database (test_groddle_maps_<hex>) is made here and
 * dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/maps/map-votes.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-map-votes-test-' . bin2hex(random_bytes(4));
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

use Groddle\Minn\AdminConsole;
use Groddle\Minn\BuilderStore;
use Groddle\Minn\Characters;
use Groddle\Minn\Logins;
use Groddle\Minn\MapVotes;
use Groddle\Minn\MapsArt;
use Groddle\Minn\MapsPages;
use Groddle\Minn\PlayerMaps;
use Minn\Auth\Capabilities;
use Minn\Auth\Nonce;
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
const ADA = 920;    // a tester: makes and shares maps
const BEA = 921;    // another tester
const CY = 922;     // a player, not a tester
const ROOT = 924;   // an administrator
const CY2 = 925;    // Cy's second character (one login with Cy)
const ADA2 = 926;   // Ada's second character (one login with Ada)
const SAM = 927;    // a suspended player
const NOBODY = 928; // signed in, no character
const DEE = 929;    // a player, not a tester (the rate check)
const LOW = 930;    // level 4, account 10 days old: below the minimum level
const FRESH = 931;  // level 9, account 2 days old: too new
const BOTH = 932;   // level 2, account an hour old: both
const KEY = 'gmk_0123456789abcdef_' . 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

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

/** A small valid street for a player's map. */
function street(string $key, string $tsid, array $extra = []): array
{
    $s = ['tsid' => $tsid, 'label' => ucfirst($key), 'hubId' => '899', 'hubName' => 'Mossy Lane', 'bounds' => ['l' => -1500, 'r' => 1500, 't' => -1000, 'b' => 0], 'gradient' => ['top' => '87A8C9', 'bottom' => 'FFE7A0'],
        'platforms' => [['id' => 'plat_1', 'x1' => -1480, 'y1' => -60, 'x2' => 1480, 'y2' => -60, 'pc_perm' => -1, 'item_perm' => -1]],
        'layers' => [['id' => 'middleground', 'name' => 'middleground', 'z' => 0, 'w' => 3000, 'h' => 1000, 'decos' => [['id' => 'd_1', 'sprite' => 'evenground_platform_long', 'x' => 0, 'y' => -10, 'w' => 1215, 'h' => 67, 'z' => 0, 'r' => 0]]]],
        'signposts' => []];
    return ['key' => $key, 'street' => array_replace_recursive($s, $extra)];
}

$name = 'test_groddle_maps_' . bin2hex(random_bytes(4));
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

    // Every player is level 6 with an account 10 days old unless said otherwise (the minimum to vote: level 5, 3 days).
    $person = static function (int $id, string $character, string $role = 'subscriber', int $level = 6, int $age = 10 * 86400) use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - $age), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$role => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - $age)]);
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at, level) VALUES (?, ?, 1, ?, ?)', [$id, '{}', $at($now), $level]);
    };
    $person(ADA, 'Zz Ada');
    $person(BEA, 'Zz Bea');
    $person(CY, 'Zz Cy');
    $person(ROOT, 'Zz Root', 'administrator');
    $person(CY2, 'Zz Cyan', 'subscriber', 1, 3600);   // a new low character: Cy's login meets the minimum
    $person(LOW, 'Zz Low', 'subscriber', 4);
    $person(FRESH, 'Zz Fresh', 'subscriber', 9, 2 * 86400);
    $person(BOTH, 'Zz Both', 'subscriber', 2, 3600);
    $person(ADA2, 'Zz Adair');
    $person(SAM, 'Zz Sam');
    $person(DEE, 'Zz Dee');
    $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [NOBODY, 'player-' . NOBODY, '$P$none', 'p' . NOBODY . '@groddle.test', $at($now - 86400), 'nobody']);
    $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [NOBODY, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
    $logins = new Logins($db);
    $logins->link(CY2, CY, $now - 3600);
    $logins->link(ADA2, ADA, $now - 3600);
    $db->execute('INSERT INTO ' . $db->table(AdminConsole::BANS) . ' (user_id, reason, admin_user_id, created_at) VALUES (?, ?, ?, ?)', [SAM, 'test', ROOT, $at($now - 60)]);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, mixed $body = null, array $headers = [], array $query = []): Request => new Request($method, $path, $query, $headers, [], $body === null ? '' : (is_string($body) ? $body : json_encode($body)), true, 'groddle.test');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            $body = json_decode($r->body, true);
            return ['status' => $r->status, 'body' => is_array($body) ? $body : null, 'raw' => $r->body, 'headers' => array_change_key_case($r->headers, CASE_LOWER), 'html' => is_array($body) ? '' : $r->body];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'extra' => $e->extra, 'message' => $e->getMessage()];
        } catch (RouteMiss) {
            return ['status' => 404, 'code' => 'route_miss'];
        }
    };
    // One call to a PlayerMaps route as $as.
    $maps = static function (int $as, string $fn, Method $method, string $path, mixed $body = null, array $headers = [], ?string $id = null) use ($request, $seams, $answer): array {
        $r = $request($method, $path, $body, $headers);
        return $answer(static fn (): Response => $id === null ? (new PlayerMaps($seams($as, $r)))->{$fn}($r) : (new PlayerMaps($seams($as, $r)))->{$fn}($r, $id));
    };
    $create = static fn (int $as, array $body): array => $maps($as, 'create', Method::Post, '/groddle/v1/maps/drafts', $body);
    $ops = static fn (int $as, string $id, array $ops, ?int $rev): array => $maps($as, 'ops', Method::Post, "/groddle/v1/maps/drafts/{$id}/ops", ['ops' => $ops, 'note' => 'test'], $rev === null ? [] : ['if-match' => "\"{$rev}\""], $id);
    $play = static fn (int $as, string $id, array $headers = []): array => $maps($as, 'play', Method::Get, "/groddle/v1/maps/drafts/{$id}/play", null, $headers, $id);
    $share = static fn (int $as, string $id): array => $maps($as, 'share', Method::Post, "/groddle/v1/maps/drafts/{$id}/share", null, [], $id);
    $shared = static function (int $as, array $query = []) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, '/groddle/v1/maps/shared', null, [], $query);
        return $answer(static fn (): Response => (new PlayerMaps($seams($as, $r)))->shared($r));
    };
    $vote = static function (int $as, string $id, bool $up = true, array $headers = []) use ($request, $seams, $answer): array {
        $r = $request($up ? Method::Post : Method::Delete, "/groddle/v1/maps/{$id}/vote", null, $headers);
        return $answer(static fn (): Response => $up ? (new MapVotes($seams($as, $r)))->vote($r, $id) : (new MapVotes($seams($as, $r)))->unvote($r, $id));
    };
    $voters = static function (int $as, array $query = []) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, '/groddle/v1/admin/maps/votes', null, [], $query);
        return $answer(static fn (): Response => (new MapVotes($seams($as, $r)))->voters($r));
    };
    $listing = static function (int $as, array $query = []) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, MapsPages::LIST_PATH, null, [], $query);
        return $answer(static fn (): Response => (new MapsPages($seams($as, $r)))->listing($r));
    };
    $form = static function (int $as, string $id, array $fields) use ($request, $seams, $answer): array {
        $r = $request(Method::Post, "/maps/{$id}/vote/", $fields);
        return $answer(static fn (): Response => (new MapsPages($seams($as, $r)))->vote($r, $id));
    };
    $file = static function (int $as, string $id, string $sha) use ($seams, $answer): array {
        $r = new Request(Method::Get, "/maps-art/{$id}/{$sha}", [], [], [], '', true, 'groddle.test');
        $a = $answer(static fn (): Response => (new MapsArt($seams($as, $r)))->art($r, $id, $sha));
        return [$a['status'], $a['code'] ?? ($a['headers']['content-type'] ?? null)];
    };
    $short = static fn (array $a): array => [$a['status'], $a['code'] ?? null];
    $votes = static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['body']['votes'] ?? null, $a['body']['mine'] ?? null];
    $count = static fn (string $id): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(MapVotes::VOTES) . ' WHERE map_id = ?', [$id]);
    $html = static fn (array $a): string => (string) ($a['html'] ?? '');
    // A card's part of the listing: from its <li> to the next.
    $card = static function (string $page, string $id): string {
        $at = strpos($page, 'id="map-' . $id . '"');
        if ($at === false) {
            return '';
        }
        $from = strrpos(substr($page, 0, $at), '<li class="map-card">');
        $to = strpos($page, '</li>', $at);
        return substr($page, (int) $from, (int) $to - (int) $from);
    };

    $site->setOption(PlayerMaps::ENABLED, '1');
    $site->setOption(PlayerMaps::TESTERS, ADA . ',' . BEA);

    // A filled ellipse on transparency to upload.
    $png = static function (int $seed): string {
        $im = imagecreatetruecolor(120, 80);
        imagealphablending($im, false);
        imagesavealpha($im, true);
        imagefill($im, 0, 0, imagecolorallocatealpha($im, 0, 0, 0, 127));
        imagefilledellipse($im, 60, 40, 116, 80, imagecolorallocatealpha($im, (40 * $seed) % 256, 120, 200, 0));
        ob_start();
        imagepng($im);
        return base64_encode((string) ob_get_clean());
    };
    $newMap = static function (int $owner, string $title, string $tsid) use ($create, $ops): string {
        $id = (string) ($create($owner, ['title' => $title])['body']['id'] ?? '');
        $ops($owner, $id, [['op' => 'street.add', 'street' => 'lane', 'draftStreet' => street('lane', $tsid)]], 1);
        return $id;
    };
    $a = $newMap(ADA, 'Ada Hollow', 'GZVOTE000000001');   // shared
    $u = $newMap(ADA, 'Ada Secret', 'GZVOTE000000002');   // never shared
    $b = $newMap(BEA, 'Bea Bridge', 'GZVOTE000000003');   // shared, later
    // Ada's art in her shared map, placed.
    $up = $maps(ADA, 'upload', Method::Post, "/groddle/v1/maps/drafts/{$a}/art", ['name' => 'rock', 'file2' => $png(1), 'cc0' => true, 'role' => 'middleground'], [], $a);
    $rev = (int) $db->value('SELECT rev FROM ' . $db->table(BuilderStore::DRAFTS) . ' WHERE id = ?', [$a]);
    $ops(ADA, $a, [$up['body']['op']], $rev);
    $sha = (string) ($up['body']['asset']['sha256'] ?? '');
    $share(ADA, $a);
    $db->execute('UPDATE ' . $db->table(BuilderStore::DRAFTS) . ' SET shared_at = ? WHERE id = ?', [$at($now - 7200), $a]);
    $share(BEA, $b);
    $db->execute('UPDATE ' . $db->table(BuilderStore::DRAFTS) . ' SET shared_at = ? WHERE id = ?', [$at($now - 3600), $b]);
    $out['maps'] = ['a' => $a, 'u' => $u, 'b' => $b, 'art' => $up['status']];

    // == Who sees the list ==
    $ids = static fn (array $r): array => array_column($r['body']['maps'] ?? [], 'id');
    $pageOut = $listing(0);
    $pageCy = $listing(CY);
    $pageAda = $listing(ADA);
    $out['list'] = [
        'guest' => [$short($shared(0)), $ids($shared(0))],
        'cy' => [$short($shared(CY)), $ids($shared(CY))],
        'nobody' => $ids($shared(NOBODY)),
        'sam' => $ids($shared(SAM)),
        'guestMine' => array_column($shared(0)['body']['maps'] ?? [], 'mine', 'id'),
        'pageGuest' => [$pageOut['status'], $pageOut['headers']['cache-control'] ?? null, $card($html($pageOut), $a) !== '', $card($html($pageOut), $b) !== '', str_contains($html($pageOut), 'Ada Secret'),
            str_contains($card($html($pageOut), $a), 'data-map-play="online"'), str_contains($card($html($pageOut), $a), 'href="/play/?mapdraft=' . $a . '"'), str_contains($card($html($pageOut), $a), 'data-map-vote '), str_contains($html($pageOut), 'Sign in to play as your own character and to vote'), str_contains($html($pageOut), 'opened the map maker to everyone whose reports have helped the game')],
        'pageCy' => [$pageCy['status'], str_contains($card($html($pageCy), $a), 'Play as Zz Cy'), str_contains($card($html($pageCy), $a), 'href="/play/?mapdraft=' . $a . '&amp;as=online"'), str_contains($card($html($pageCy), $a), 'data-map-votes="not_played"'), str_contains($card($html($pageCy), $a), 'data-map-vote ')],
        'pageAda' => [$pageAda['status'], str_contains($card($html($pageAda), $a), 'data-map-votes="own"'), str_contains($card($html($pageAda), $a), '(you)'), str_contains($html($pageAda), 'opened the map maker to everyone whose reports have helped the game')],
    ];

    // == Playing: the bundle and the art, for anyone, on a shared map only ==
    $guestPlay = $play(0, $a);
    $out['play'] = [
        'guest' => [$guestPlay['status'], $guestPlay['body']['draft']['mine'] ?? null, $guestPlay['body']['draft']['vote'] ?? null, array_keys((array) ($guestPlay['body']['art'] ?? []))],
        'guestSecret' => $short($play(0, $u)),
        'cySecret' => $short($play(CY, $u)),
        'adaSecret' => $short($play(ADA, $u)),
        'guestPlays' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(MapVotes::PLAYS)),
        'keyPlay' => $short($play(CY, $a, ['authorization' => 'Bearer ' . KEY])),
        'file' => ['guest' => $file(0, $a, $sha), 'cy' => $file(CY, $a, $sha)],
        'adaSecretVote' => $short($vote(ADA, $u)),
    ];

    // == Votes ==
    $before = $vote(CY, $a);
    $cyPlay = $play(CY, $a);
    $first = $vote(CY, $a);
    $twice = $vote(CY, $a);
    $alt = $vote(CY2, $a);           // Cy's other character: the login has voted already
    $altPlay = $play(CY2, $b);       // Cy's other character plays Bea's map ...
    $cyOnB = $vote(CY, $b);          // ... so Cy (the same login) may vote on it
    $out['vote'] = [
        'guest' => $short($vote(0, $a)),
        'beforePlay' => $votes($before),
        'cyPlayVote' => $cyPlay['body']['draft']['vote'] ?? null,
        'first' => $votes($first),
        'twice' => $votes($twice),
        'alt' => $votes($alt),
        'altRows' => $count($a),
        'cyOnB' => $votes($cyOnB),
        'own' => (static function () use ($play, $vote, $votes, $a): array {
            $play(ADA, $a);
            $play(ADA2, $a);
            return [$votes($vote(ADA, $a)), $votes($vote(ADA2, $a))];
        })(),
        'bea' => (static function () use ($play, $vote, $votes, $a): array {
            $p = $play(BEA, $a);
            return [$p['body']['draft']['vote']['canVote'] ?? null, $votes($vote(BEA, $a))];
        })(),
        'sam' => (static function () use ($play, $vote, $short, $a, $db): array {
            $play(SAM, $a);
            return [$short($vote(SAM, $a)), (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(MapVotes::PLAYS) . ' WHERE user_id = ?', [SAM])];
        })(),
        'nobody' => (static function () use ($play, $vote, $short, $a): array {
            $play(NOBODY, $a);
            return $short($vote(NOBODY, $a));
        })(),
        'key' => $short($vote(CY, $a, true, ['authorization' => 'Bearer ' . KEY])),
        'missing' => $short($vote(CY, 'm1-000000')),
        'unshared' => $short($vote(CY, $u)),
    ];
    // The minimum: a character at level 5 or more and an account 3 days old, across the login.
    $minimum = static function (int $who) use ($play, $vote, $listing, $card, $html, $a): array {
        $p = $play($who, $a);
        $v = $vote($who, $a);
        $c = $card($html($listing($who)), $a);
        preg_match('/data-map-vote-why="([a-z_]+)">([^<]*)</', $c, $m);
        return [$p['body']['draft']['vote']['why'] ?? null, [$v['status'], $v['code'] ?? null, $v['extra']['why'] ?? null, $v['message'] ?? null], str_contains($c, 'data-map-vote '), $m[1] ?? null, $m[2] ?? null];
    };
    $out['minimum'] = ['low' => $minimum(LOW), 'fresh' => $minimum(FRESH), 'both' => $minimum(BOTH)];
    $back = $vote(CY2, $a, false);   // Cy's other character takes the login's vote back
    $backAgain = $vote(CY, $a, false);
    $again = $vote(CY, $a);
    $out['vote']['back'] = $votes($back);
    $out['vote']['backAgain'] = $votes($backAgain);
    $out['vote']['again'] = $votes($again);
    $out['vote']['rows'] = $db->rows('SELECT map_id, login_id, user_id FROM ' . $db->table(MapVotes::VOTES) . ' ORDER BY map_id, login_id');
    $out['vote']['log'] = array_map(static fn (array $r): string => $r['act'] . ':' . $r['login_id'] . ':' . $r['user_id'], $db->rows('SELECT act, login_id, user_id FROM ' . $db->table(MapVotes::LOG) . ' ORDER BY id'));

    // == Top: most votes first, ties newest shared ==
    $out['top'] = ['new' => $ids($shared(0)), 'top' => $ids($shared(0, ['sort' => 'top'])), 'counts' => array_column($shared(0, ['sort' => 'top'])['body']['maps'] ?? [], 'votes', 'id')];
    $page = $html($listing(CY, ['sort' => 'top']));
    $cardA = $card($page, $a);
    $out['top']['page'] = [strpos($page, 'id="map-' . $a . '"') < strpos($page, 'id="map-' . $b . '"'), str_contains($page, '<span class="maps-tab" aria-current="page">Top</span>'), str_contains($page, 'href="/maps/">New</a>'),
        str_contains($cardA, 'aria-pressed="true"'), str_contains($cardA, '>You voted<'), str_contains($cardA, 'name="do" value="back"'), str_contains($cardA, 'action="/maps/' . $a . '/vote/"'), str_contains($cardA, 'name="sort" value="top"'), (bool) preg_match('/class="map-vote-n" aria-hidden="true">2</', $cardA)];
    $bVotesOnly = $card($html($listing(0)), $b);
    $out['top']['guestCard'] = [str_contains($bVotesOnly, 'data-map-votes="signed_out"'), str_contains($bVotesOnly, 'Sign in and play a map to vote on it.')];

    // == The form, without JavaScript ==
    $nonce = Nonce::create(CY2, 'token-' . CY2);
    $f1 = $form(CY2, $a, ['_wpnonce' => $nonce, 'do' => 'back', 'sort' => 'top']);
    $f2 = $form(CY2, $a, ['_wpnonce' => 'nope', 'do' => 'up']);
    $f3 = $form(CY2, $a, ['_wpnonce' => $nonce, 'do' => 'up']);
    $f4 = $form(0, $a, ['do' => 'up']);
    $f5 = $form(ADA, $a, ['_wpnonce' => Nonce::create(ADA, 'token-' . ADA), 'do' => 'up']);
    $loc = static fn (array $r): array => [$r['status'], $r['headers']['location'] ?? null];
    $out['form'] = ['back' => $loc($f1), 'badNonce' => $loc($f2), 'up' => $loc($f3), 'guest' => $loc($f4), 'own' => $loc($f5), 'count' => $count($a), 'said' => str_contains($html($listing(CY2, ['vote' => 'voted'])), 'data-maps-said="voted"')];

    // == The rate: 10 changes a minute a login ==
    $play(DEE, $b);
    $codes = [];
    for ($i = 0; $i < 12; $i++) {
        $r = $vote(DEE, $b, $i % 2 === 0);
        $codes[] = $r['status'];
        if ($r['status'] === 429) {
            $out['rate'] = ['code' => $r['code'] ?? ($r['body']['code'] ?? null), 'retryAfter' => $r['extra']['retryAfter'] ?? ($r['body']['data']['retryAfter'] ?? null), 'header' => $r['headers']['retry-after'] ?? null];
        }
    }
    $out['rate']['codes'] = $codes;

    // == Who voted: administrators only ==
    $adminAll = $voters(ROOT);
    $out['admin'] = [
        'maps' => array_map(static fn (array $m): array => [$m['id'], $m['votes'], $m['plays'], array_map(static fn (array $v): array => [$v['user']['id'], $v['user']['name'], $v['login']], $m['voters'])], $adminAll['body']['maps'] ?? []),
        'one' => array_column($voters(ROOT, ['map' => $b])['body']['maps'] ?? [], 'id'),
    ];

    // == The owner leaves the testers, and the option off ==
    $site->setOption(PlayerMaps::TESTERS, (string) BEA);
    $out['gone'] = ['list' => $ids($shared(CY)), 'play' => $short($play(CY, $a)), 'vote' => $short($vote(CY, $a, false)), 'file' => $file(0, $a, $sha)];
    $site->setOption(PlayerMaps::TESTERS, ADA . ',' . BEA);
    $site->setOption(PlayerMaps::ENABLED, '0');
    $out['off'] = ['list' => $short($shared(0)), 'play' => $short($play(CY, $a)), 'vote' => $short($vote(CY, $a)), 'page' => $short($listing(0)), 'form' => $short($form(CY, $a, ['_wpnonce' => $nonce])), 'file' => $file(0, $a, $sha), 'admin' => $short($voters(ROOT))];
    $site->setOption(PlayerMaps::ENABLED, '1');
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
