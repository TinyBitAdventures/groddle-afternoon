<?php
/**
 * Runs the site repo's players' map maker (groddle-afternoon-site src/PlayerMaps.php, MapsPages.php,
 * with BuilderStore, BuilderOps and MapFork; community maps phase A) against a throwaway MariaDB
 * database and prints what happened as JSON (tests/maps-phase-a-site.test.js): the option off is a
 * 404 for everyone; a player not on the testers list is refused; a tester makes, edits and plays
 * their own map; nobody touches another's; new art, ways in, hubs and signposts out of the map are
 * refused; the player limits and the quota hold; a fork copies a shipped street with basedOn;
 * player maps keep fewer revisions; the console's Builder list shows administrators' drafts only
 * unless ?all=1. The database (test_groddle_maps_<hex>) is made here and dropped at the end. The
 * players are made-up fixtures.
 *
 *   php tests/fixtures/maps/player-maps.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-maps-test-' . bin2hex(random_bytes(4));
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

use Groddle\Minn\AdminBuilder;
use Groddle\Minn\AdminConsole;
use Groddle\Minn\BuilderStore;
use Groddle\Minn\Characters;
use Groddle\Minn\MapsPages;
use Groddle\Minn\PlayerMaps;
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
const ADA = 920;   // a tester
const BEA = 921;   // another tester
const CY = 922;    // a player, not a tester
const DEE = 923;   // a tester, suspended
const ROOT = 924;  // an administrator
const FORK = 'GLI104NPBDC1DC2';   // Market St: small enough for a player's map
const BIG = 'GLI1018LOKA18M6';    // Groddle Forest Junction: 8,000 wide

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

    $person = static function (int $id, string $character, string $role = 'subscriber') use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$role => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
    };
    $person(ADA, 'Zz Ada');
    $person(BEA, 'Zz Bea');
    $person(CY, 'Zz Cy');
    $person(DEE, 'Zz Dee');
    $person(ROOT, 'Zz Root', 'administrator');
    $db->execute('INSERT INTO ' . $db->table(AdminConsole::BANS) . ' (user_id, reason, admin_user_id, created_at) VALUES (?, ?, ?, ?)', [DEE, 'made up', ROOT, $at($now)]);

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
    $me = static fn (int $as): array => $maps($as, 'me', Method::Get, '/groddle/v1/maps/me');
    $list = static fn (int $as): array => $maps($as, 'drafts', Method::Get, '/groddle/v1/maps/drafts');
    $create = static fn (int $as, array $body): array => $maps($as, 'create', Method::Post, '/groddle/v1/maps/drafts', $body);
    $get = static fn (int $as, string $id): array => $maps($as, 'draft', Method::Get, "/groddle/v1/maps/drafts/{$id}", null, [], $id);
    $ops = static fn (int $as, string $id, array $ops, ?int $rev): array => $maps($as, 'ops', Method::Post, "/groddle/v1/maps/drafts/{$id}/ops", ['ops' => $ops, 'note' => 'test'], $rev === null ? [] : ['if-match' => "\"{$rev}\""], $id);
    $play = static fn (int $as, string $id): array => $maps($as, 'play', Method::Get, "/groddle/v1/maps/drafts/{$id}/play", null, [], $id);
    $archive = static fn (int $as, string $id): array => $maps($as, 'archive', Method::Post, "/groddle/v1/maps/drafts/{$id}/archive", null, [], $id);
    $page = static function (int $as) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, MapsPages::PATH);
        return $answer(static fn (): Response => (new MapsPages($seams($as, $r)))->page($r));
    };
    $short = static fn (array $a): array => [$a['status'], $a['code'] ?? null];
    $store = new BuilderStore($db);
    $revOf = static fn (string $id): int => (int) $db->value('SELECT rev FROM ' . $db->table(BuilderStore::DRAFTS) . ' WHERE id = ?', [$id]);

    // == Off: everything is a 404, signed in or not ==
    $out['off'] = [
        'me' => $short($me(ADA)),
        'meSignedOut' => $short($me(0)),
        'drafts' => $short($list(ADA)),
        'create' => $short($create(ADA, ['title' => 'Mossy Lane'])),
        'page' => $short($page(ADA)),
        'pageSignedOut' => $short($page(0)),
    ];

    // == On, for two testers (and Dee, suspended) ==
    $site->setOption(PlayerMaps::ENABLED, '1');
    $site->setOption(PlayerMaps::TESTERS, ADA . ', ' . BEA . ' ' . DEE);
    $cyMe = $me(CY);
    $pageOut = $page(0);
    $pageCy = $page(CY);
    $pageAda = $page(ADA);
    $out['gate'] = [
        'meSignedOut' => $short($me(0)),
        'cyMe' => [$cyMe['status'], $cyMe['body']['allowed'] ?? null, $cyMe['body']['reason'] ?? null, $cyMe['body']['drafts'] ?? null],
        'cyDrafts' => $short($list(CY)),
        'cyCreate' => $short($create(CY, ['title' => 'Nope'])),
        'deeCreate' => $short($create(DEE, ['title' => 'Nope'])),
        'pageSignedOut' => [$pageOut['status'], str_contains($pageOut['html'], 'Sign in to make your own maps'), str_contains($pageOut['html'], 'href="/play/online/"'), str_contains($pageOut['html'], 'data-builder-mode')],
        'pageCy' => [$pageCy['status'], str_contains($pageCy['html'], htmlspecialchars(PlayerMaps::NOT_ALLOWED, ENT_QUOTES)) || str_contains($pageCy['html'], PlayerMaps::NOT_ALLOWED), str_contains($pageCy['html'], 'data-builder-mode')],
        'pageAda' => [$pageAda['status'], str_contains($pageAda['html'], 'data-builder-mode="player"'), str_contains($pageAda['html'], 'js/builder/editor.js?v='), $pageAda['headers']['cache-control'] ?? null],
    ];
    $adaMe = $me(ADA);
    $out['me'] = ['status' => $adaMe['status'], 'body' => $adaMe['body']];

    // == A tester's own map ==
    $badTitle = $create(ADA, ['title' => 'Glitch Land']);
    $made = $create(ADA, ['title' => 'Mossy Lane', 'owner' => BEA]);
    $id = (string) ($made['body']['id'] ?? '');
    $row = $db->row('SELECT owner_id, based_on, state FROM ' . $db->table(BuilderStore::DRAFTS) . ' WHERE id = ?', [$id]);
    $out['create'] = ['badTitle' => $short($badTitle), 'status' => $made['status'], 'id' => $id, 'etag' => $made['headers']['etag'] ?? null, 'zone' => json_decode((string) ($made['raw'] ?? 'null')), 'row' => $row];

    $lane = street('lane', 'GZLANE000000001', ['signposts' => [['id' => 'signpost_1', 'x' => 0, 'y' => -60, 'w' => 100, 'h' => 200, 'connects' => []]]]);
    $added = $ops(ADA, $id, [['op' => 'street.add', 'street' => 'lane', 'draftStreet' => $lane]], 1);
    $noRev = $ops(ADA, $id, [['op' => 'zone.set', 'set' => ['notes' => 'x']]], null);
    $stale = $ops(ADA, $id, [['op' => 'zone.set', 'set' => ['notes' => 'x']]], 1);
    $renamed = $ops(ADA, $id, [['op' => 'zone.set', 'set' => ['title' => 'Mossy Hollow']]], 2);
    $hub = $get(ADA, $id)['body']['hub'] ?? null;
    $out['ops'] = ['added' => [$added['status'], $added['body'] ?? null, $added['headers']['etag'] ?? null], 'noRev' => $short($noRev), 'stale' => [$stale['status'], $stale['code'] ?? null, $stale['extra']['rev'] ?? null], 'renamed' => [$renamed['status'], $hub]];

    // == The allowlist: each refused, nothing kept ==
    $before = $revOf($id);
    $refuse = static function (array $opList) use ($ops, $id, $before): array {
        $r = $ops(ADA, $id, $opList, $before);
        return [$r['status'], $r['code'] ?? null, $r['extra']['reason'] ?? null, $r['extra']['op'] ?? null];
    };
    $out['refused'] = [
        'hubSet' => $refuse([['op' => 'hub.set', 'hub' => ['id' => '901', 'name' => 'Mine']]]),
        'hubmap' => $refuse([['op' => 'hubmap.set', 'map' => ['streets' => []]]]),
        'editAdd' => $refuse([['op' => 'edit.add', 'edit' => ['tsid' => FORK, 'op' => 'add-connect', 'signpost' => 'signpost_1', 'connect' => ['tsid' => 'GZLANE000000001', 'label' => 'In']]]]),
        'editRemove' => $refuse([['op' => 'edit.remove', 'at' => 0]]),
        'newArtName' => $refuse([['op' => 'asset.set', 'name' => 'gz_moss', 'asset' => ['origin' => 'tinyspeck-cc0', 'licence' => 'CC0-1.0', 'source' => 'x.swf#y']]]),
        'newArtOrigin' => $refuse([['op' => 'asset.set', 'name' => 'moss', 'asset' => ['origin' => 'new', 'sha256' => str_repeat('a', 64)]]]),
        'newArtDeco' => $refuse([['op' => 'deco.add', 'street' => 'lane', 'layer' => 'middleground', 'deco' => ['id' => 'd_9', 'sprite' => 'gz_moss', 'x' => 0, 'y' => 0]]]),
        'newArtDecoSet' => $refuse([['op' => 'deco.set', 'street' => 'lane', 'id' => 'd_1', 'set' => ['sprite' => 'gz_moss']]]),
        'connectOut' => $refuse([['op' => 'connect.add', 'street' => 'lane', 'signpost' => 'signpost_1', 'connect' => ['tsid' => FORK, 'label' => 'Market St']]]),
        'signpostOut' => $refuse([['op' => 'signpost.add', 'street' => 'lane', 'signpost' => ['x' => 200, 'y' => -60, 'w' => 100, 'h' => 200, 'connects' => [['tsid' => FORK, 'label' => 'Out']]]]]),
        'streetAddHub' => $refuse([['op' => 'street.add', 'street' => 'far', 'draftStreet' => street('far', 'GZFAR0000000001', ['hubId' => '58'])]]),
        'streetSetHub' => $refuse([['op' => 'street.set', 'street' => 'lane', 'set' => ['hubId' => '58']]]),
        'title' => $refuse([['op' => 'zone.set', 'set' => ['title' => 'My glitch map']]]),
        'secondOfTwo' => $refuse([['op' => 'zone.set', 'set' => ['notes' => 'fine']], ['op' => 'hub.set', 'hub' => null]]),
        'unknown' => $refuse([['op' => 'nope.set']]),
    ];
    $okConnect = $ops(ADA, $id, [['op' => 'connect.add', 'street' => 'lane', 'signpost' => 'signpost_1', 'connect' => ['tsid' => 'GZLANE000000001', 'label' => 'Back']]], $before);
    $libraryArt = $ops(ADA, $id, [['op' => 'asset.set', 'name' => 'evenground_platform_long', 'asset' => ['origin' => 'tinyspeck-cc0', 'licence' => 'CC0-1.0', 'source' => 'groddle1.swf#evenground_platform_long']]], $before + 1);
    $out['allowed'] = ['revUnchanged' => $revOf($id) === $before + 2, 'connectIn' => $short($okConnect), 'libraryArt' => $short($libraryArt)];

    // == Player limits ==
    $rev = $revOf($id);
    $limit = static function (array $opList) use ($ops, $id, &$rev): array {
        $r = $ops(ADA, $id, $opList, $rev);
        return [$r['status'], $r['code'] ?? null, $r['message'] ?? null];
    };
    $out['limits'] = [
        'wide' => $limit([['op' => 'street.add', 'street' => 'wide', 'draftStreet' => street('wide', 'GZWIDE000000001', ['bounds' => ['l' => -3500, 'r' => 3500]])]]),
        'tall' => $limit([['op' => 'street.add', 'street' => 'tall', 'draftStreet' => street('tall', 'GZTALL000000001', ['bounds' => ['t' => -3500]])]]),
        'connects' => $limit([['op' => 'signpost.add', 'street' => 'lane', 'signpost' => ['x' => 300, 'y' => -60, 'w' => 100, 'h' => 200, 'connects' => array_fill(0, 5, ['tsid' => 'GZLANE000000001', 'label' => 'Back'])]]]),
        'population' => $limit([['op' => 'population.set', 'street' => 'lane', 'population' => ['counts' => ['npc_piggy' => 12, 'npc_chicken' => 12, 'npc_butterfly' => 12, 'trant_fruit' => 5]]]]),
        'perClass' => $limit([['op' => 'population.set', 'street' => 'lane', 'population' => ['counts' => ['npc_piggy' => 13]]]]),
        'quoins' => $limit([['op' => 'population.set', 'street' => 'lane', 'population' => ['counts' => new stdClass(), 'quoins' => 31]]]),
        'emitters' => $limit(array_map(static fn (int $n): array => ['op' => 'emitter.add', 'street' => 'lane', 'emitter' => ['kind' => 'steam', 'x' => $n * 10, 'y' => -60]], range(1, 11))),
        'rumble' => $limit([['op' => 'street.set', 'street' => 'lane', 'set' => ['rumble' => ['every' => [10, 20], 'duration' => 1, 'strength' => 9]]]]),
        'batch' => $limit(array_fill(0, 201, ['op' => 'zone.set', 'set' => ['notes' => 'x']])),
        'popOk' => $limit([['op' => 'population.set', 'street' => 'lane', 'population' => ['counts' => ['npc_piggy' => 12, 'npc_chicken' => 12], 'quoins' => 30]]]),
    ];
    $rev = $revOf($id);
    $four = $ops(ADA, $id, [['op' => 'street.add', 'street' => 'two', 'draftStreet' => street('two', 'GZTWO0000000001')], ['op' => 'street.add', 'street' => 'three', 'draftStreet' => street('three', 'GZTHREE00000001')], ['op' => 'street.add', 'street' => 'four', 'draftStreet' => street('four', 'GZFOUR000000001')]], $rev);
    $five = $ops(ADA, $id, [['op' => 'street.add', 'street' => 'five', 'draftStreet' => street('five', 'GZFIVE000000001')]], $rev + 1);
    $out['limits']['fourStreets'] = $short($four);
    $out['limits']['fiveStreets'] = [$five['status'], $five['code'] ?? null, $five['message'] ?? null];

    // == Nobody else's map ==
    $out['others'] = [
        'beaGet' => $short($get(BEA, $id)),
        'beaOps' => $short($ops(BEA, $id, [['op' => 'zone.set', 'set' => ['notes' => 'mine now']]], $revOf($id))),
        'beaPlay' => $short($play(BEA, $id)),
        'beaArchive' => $short($archive(BEA, $id)),
        'cyGet' => $short($get(CY, $id)),
        'signedOutGet' => $short($get(0, $id)),
        'beaList' => $list(BEA)['body']['drafts'] ?? null,
    ];
    $adminId = 'admin-zone';
    $store->create($adminId, 'Admin zone', null, (string) ROOT, ROOT);
    $out['others']['adminDraft'] = $short($get(ADA, $adminId));

    // == Play: the owner's bundle, no art, no edits ==
    $bundle = $play(ADA, $id);
    $out['play'] = ['status' => $bundle['status'], 'draft' => $bundle['body']['draft'] ?? null, 'keys' => $bundle['body']['keys'] ?? null, 'art' => json_decode((string) ($bundle['raw'] ?? 'null'))->art ?? 'missing', 'edits' => $bundle['body']['edits'] ?? 'missing', 'index' => $bundle['body']['index']['GZLANE000000001'] ?? null, 'hub' => $bundle['body']['hub'] ?? null];

    // == Fork a shipped street ==
    $forked = $create(ADA, ['title' => 'Market Copy', 'fork' => FORK]);
    $fid = (string) ($forked['body']['id'] ?? '');
    $fs = $forked['body']['streets'][0] ?? [];
    $decos = [];
    foreach ($fs['street']['layers'] ?? [] as $l) {
        foreach ($l['decos'] ?? [] as $d) {
            $decos[] = $d;
        }
    }
    $assets = $forked['body']['assets'] ?? [];
    $fplay = $fid !== '' ? $play(ADA, $fid) : [];
    $flist = array_values(array_filter($list(ADA)['body']['drafts'] ?? [], static fn (array $d): bool => $d['id'] === $fid));
    $out['fork'] = [
        'status' => $forked['status'],
        'code' => $forked['code'] ?? null,
        'message' => $forked['message'] ?? null,
        'tsid' => $fs['street']['tsid'] ?? null,
        'label' => $fs['street']['label'] ?? null,
        'hub' => [$fs['street']['hubId'] ?? null, $fs['street']['hubName'] ?? null],
        'signposts' => array_key_exists('signposts', $fs['street'] ?? []) ? $fs['street']['signposts'] : 'missing',
        'events' => array_key_exists('events', $fs['street'] ?? []),
        'source' => $fs['street']['source'] ?? null,
        'firstIds' => array_slice(array_column($decos, 'id'), 0, 3),
        'decoCount' => count($decos),
        'statsDecos' => $fs['street']['stats']['decoCount'] ?? null,
        'assetOrigins' => array_values(array_unique(array_column($assets, 'origin'))),
        'assetCount' => count($assets),
        'population' => $fs['population'] ?? null,
        'basedOnList' => $flist[0]['basedOn'] ?? null,
        'basedOnPlay' => $fplay['body']['draft']['basedOn'] ?? null,
        'unknown' => $short($create(ADA, ['title' => 'Nowhere', 'fork' => 'GZNOPE000000000'])),
        'big' => $short($create(ADA, ['title' => 'Too Big', 'fork' => BIG])),
        'badFork' => $short($create(ADA, ['title' => 'Bad', 'fork' => 42])),
    ];

    // == The quota: 5 maps that are not archived ==
    $made = [];
    for ($n = count($list(ADA)['body']['drafts'] ?? []); $n < PlayerMaps::MAX_DRAFTS; $n++) {
        $made[] = $create(ADA, ['title' => "Spare {$n}"])['status'];
    }
    $over = $create(ADA, ['title' => 'One too many']);
    $gone = $archive(ADA, $fid);
    $again = $create(ADA, ['title' => 'Room again']);
    $out['quota'] = ['made' => $made, 'over' => [$over['status'], $over['code'] ?? null, $over['extra']['maxDrafts'] ?? null], 'archived' => [$gone['status'], $gone['body'] ?? null], 'archivedGet' => $short($get(ADA, $fid)), 'archivedOps' => $short($ops(ADA, $fid, [['op' => 'zone.set', 'set' => ['notes' => 'x']]], 1)), 'again' => $again['status'], 'count' => count($list(ADA)['body']['drafts'] ?? [])];

    // == Writes a minute: 20 for a player ==
    $b = $create(BEA, ['title' => 'Busy Map']);
    $bid = (string) ($b['body']['id'] ?? '');
    $statuses = [];
    $last = null;
    for ($i = 2; $i <= 21; $i++) {
        $last = $ops(BEA, $bid, [['op' => 'zone.set', 'set' => ['notes' => "save {$i}"]]], $i - 1);
        $statuses[] = $last['status'];
    }
    $out['rate'] = ['statuses' => $statuses, 'code' => $last['body']['code'] ?? null, 'retryAfter' => $last['headers']['retry-after'] ?? null, 'rev' => $revOf($bid)];

    // == Revisions: a player's map keeps 20, then one a day; an administrator's keeps 200 ==
    $thin = static function (int $owner, string $tid) use ($store, $db, $now): array {
        if ($owner > 0) {
            $store->create($tid, 'Thin', (object) ['id' => '899', 'name' => 'Thin'], (string) $owner, $owner, $now - 40 * 86400, $owner);
        } else {
            $store->create($tid, 'Thin', null, (string) ROOT, ROOT, $now - 40 * 86400);
        }
        for ($r = 2; $r <= 40; $r++) {
            $store->write($tid, $r - 1, static function (\stdClass $z) use ($r): array {
                $z->notes = "rev {$r}";
                return [$z, '1 zone.set', 1];
            }, (string) $owner, $owner ?: ROOT, '', $now - 40 * 86400 + $r * 43200);
        }
        return array_map('intval', array_column($db->rows('SELECT rev FROM ' . $db->table(BuilderStore::REVISIONS) . ' WHERE draft_id = ? ORDER BY rev', [$tid]), 'rev'));
    };
    $playerRevs = $thin(DEE, 'm923-thin00');
    $adminRevs = $thin(0, 'admin-thin');
    $out['revisions'] = ['player' => $playerRevs, 'admin' => count($adminRevs)];

    // == The console's Builder list: administrators' drafts unless ?all=1; no log lines for players ==
    $site->setOption(AdminBuilder::OPTION, '1');
    $adminList = static function (array $query) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, '/groddle/v1/admin/builder/drafts', null, [], $query);
        $a = $answer(static fn (): Response => (new AdminBuilder($seams(ROOT, $r)))->drafts($r));
        return array_column($a['body']['drafts'] ?? [], 'owner', 'id');
    };
    $actions = $db->rows('SELECT admin_user_id, detail FROM ' . $db->table(AdminConsole::ACTIONS) . " WHERE kind = 'builder'");
    $out['admin'] = [
        'list' => $adminList([]),
        'all' => $adminList(['all' => '1']),
        'logBy' => array_values(array_unique(array_map('intval', array_column($actions, 'admin_user_id')))),
    ];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
