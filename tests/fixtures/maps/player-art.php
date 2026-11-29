<?php
/**
 * Runs the site repo's players' own art and sharing (groddle-afternoon-site src/PlayerMaps.php art,
 * share, unshare, shared and play routes, MapsArt, AdminMapImport, AdminBuilderAssets' player list
 * and removal, BuilderAssets' player rows; community maps A+) against a throwaway MariaDB database
 * and prints what happened as JSON (tests/maps-art-share-site.test.js). The database
 * (test_groddle_maps_<hex>) is made here and dropped at the end. The players are made-up fixtures;
 * the pictures are drawn here with GD.
 *
 *   php tests/fixtures/maps/player-art.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-maps-art-test-' . bin2hex(random_bytes(4));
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
use Groddle\Minn\AdminBuilderAssets;
use Groddle\Minn\AdminMapImport;
use Groddle\Minn\BuilderAssets;
use Groddle\Minn\BuilderIntake;
use Groddle\Minn\MapsArt;
use Groddle\Minn\StaticRoot;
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
const DEE = 923;   // a tester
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


    $site->setOption(PlayerMaps::ENABLED, '1');
    $site->setOption(PlayerMaps::TESTERS, ADA . ',' . BEA . ',' . DEE);
    $site->setOption(AdminBuilder::OPTION, '1');

    // Pictures: a filled ellipse on transparency, standing on the file's bottom edge.
    $png = static function (int $w, int $h, int $seed): string {
        $im = imagecreatetruecolor($w, $h);
        imagealphablending($im, false);
        imagesavealpha($im, true);
        imagefill($im, 0, 0, imagecolorallocatealpha($im, 0, 0, 0, 127));
        imagefilledellipse($im, intdiv($w, 2), intdiv($h, 2), $w - 4, $h, imagecolorallocatealpha($im, (40 * $seed) % 256, (90 + 30 * $seed) % 256, (160 + 50 * $seed) % 256, 0));
        ob_start();
        imagepng($im);
        return base64_encode((string) ob_get_clean());
    };
    $art = static fn (string $name, int $seed, array $extra = []): array => ['name' => $name, 'file2' => $png(120, 80, $seed), 'cc0' => true, 'role' => 'middleground'] + $extra;

    $upload = static fn (int $as, string $id, array $body): array => $maps($as, 'upload', Method::Post, "/groddle/v1/maps/drafts/{$id}/art", $body, [], $id);
    $artList = static fn (int $as, string $id): array => $maps($as, 'art', Method::Get, "/groddle/v1/maps/drafts/{$id}/art", null, [], $id);
    $share = static fn (int $as, string $id): array => $maps($as, 'share', Method::Post, "/groddle/v1/maps/drafts/{$id}/share", null, [], $id);
    $unshare = static fn (int $as, string $id): array => $maps($as, 'unshare', Method::Post, "/groddle/v1/maps/drafts/{$id}/unshare", null, [], $id);
    $shared = static fn (int $as): array => $maps($as, 'shared', Method::Get, '/groddle/v1/maps/shared');
    $file = static function (int $as, string $id, string $sha, array $query = []) use ($request, $seams, $answer): array {
        $r = new Request(Method::Get, "/maps-art/{$id}/{$sha}", $query, [], [], '', true, 'groddle.test');
        $a = $answer(static fn (): Response => (new MapsArt($seams($as, $r)))->art($r, $id, $sha));
        return [$a['status'], $a['code'] ?? ($a['headers']['content-type'] ?? null), isset($a['raw']) ? hash('sha256', (string) $a['raw']) === $sha : null, $a['headers']['content-security-policy'] ?? null];
    };
    $adminAssets = static function (int $as, array $query) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, '/groddle/v1/admin/builder/assets', null, [], $query);
        return $answer(static fn (): Response => (new AdminBuilderAssets($seams($as, $r)))->list($r));
    };
    $adminRemove = static function (int $as, string $name) use ($request, $seams, $answer): array {
        $r = $request(Method::Delete, "/groddle/v1/admin/builder/assets/{$name}");
        return $answer(static fn (): Response => (new AdminBuilderAssets($seams($as, $r)))->remove($r, $name));
    };
    $import = static function (int $as, array $body) use ($request, $seams, $answer): array {
        $r = $request(Method::Post, '/groddle/v1/admin/maps/import', $body);
        return $answer(static fn (): Response => (new AdminMapImport($seams($as, $r)))->import($r));
    };
    $piece = static function (int $as, array $body) use ($request, $seams, $answer): array {
        $r = $request(Method::Post, '/groddle/v1/admin/maps/import/art', $body);
        return $answer(static fn (): Response => (new AdminMapImport($seams($as, $r)))->piece($r));
    };
    $assetRow = static fn (string $name): ?array => $db->row('SELECT name, sha256, draft_id, origin, owner_id, licence, bytes FROM ' . $db->table(BuilderAssets::TABLE) . ' WHERE name = ?', [$name]);

    // == Ada's map, and her art ==
    $made = $create(ADA, ['title' => 'Lava Lane']);
    $id = (string) $made['body']['id'];
    $ops(ADA, $id, [['op' => 'street.add', 'street' => 'lane', 'draftStreet' => street('lane', 'GZLANE000000001')]], 1);
    $noTick = $upload(ADA, $id, ['cc0' => false] + $art('lava_rock', 1));
    $badName = $upload(ADA, $id, $art('Lava Rock!', 1));
    $refused = $upload(ADA, $id, ['file2' => base64_encode("GIF89a\x01\x00\x01\x00")] + $art('lava_rock', 1));
    $ok = $upload(ADA, $id, $art('lava_rock', 1, ['tool' => 'Pencil 2', 'inputs' => ['own:a sketch']]));
    $again = $upload(ADA, $id, $art('lava_rock', 1));
    $ember = $upload(ADA, $id, $art('gz_u920_ember', 2));
    $beaInto = $upload(BEA, $id, $art('rock', 3));
    $tooBig = $upload(ADA, $id, ['file2' => str_repeat('A', 7_000_001)] + $art('huge', 1));
    $cyInto = $upload(CY, $id, $art('rock', 3));
    $lavaSha = (string) ($ok['body']['asset']['sha256'] ?? '');
    $emberSha = (string) ($ember['body']['asset']['sha256'] ?? '');
    $out['upload'] = [
        'noTick' => $short($noTick),
        'badName' => $short($badName),
        'refused' => [$refused['status'], $refused['code'] ?? null, $refused['extra']['report']['ok'] ?? null],
        'ok' => [$ok['status'], $ok['body']['name'] ?? null, $ok['body']['kept'] ?? null, $ok['body']['usage'] ?? null],
        'asset' => $ok['body']['asset'] ?? null,
        'op' => isset($ok['body']['op']) ? [$ok['body']['op']['op'], $ok['body']['op']['name']] : null,
        'again' => [$again['status'], $again['body']['kept'] ?? null],
        'ember' => [$ember['status'], $ember['body']['name'] ?? null],
        'beaInto' => $short($beaInto),
        'tooBig' => [$tooBig['status'], $tooBig['code'] ?? null, $tooBig['extra']['maxBody'] ?? null],
        'cyInto' => $short($cyInto),
        'row' => $assetRow('gz_u920_lava_rock'),
    ];

    // == The allowlist: her own art in this map, nothing else ==
    $other = (string) ($create(ADA, ['title' => 'Other Lane'])['body']['id'] ?? '');
    $ops(ADA, $other, [['op' => 'street.add', 'street' => 'lane', 'draftStreet' => street('lane', 'GZOTHER00000001')]], 1);
    $taken = $upload(ADA, $other, $art('lava_rock', 4));
    $otherArt = $upload(ADA, $other, $art('cinder', 4));
    $bea = (string) ($create(BEA, ['title' => 'Bea Lane'])['body']['id'] ?? '');
    $beaArt = $upload(BEA, $bea, $art('fern', 5));
    $rev = $revOf($id);
    $placeAsset = $ops(ADA, $id, [$ok['body']['op']], $rev);
    $placeDeco = $ops(ADA, $id, [['op' => 'deco.add', 'street' => 'lane', 'layer' => 'middleground', 'deco' => ['id' => 'd_9', 'sprite' => 'gz_u920_lava_rock', 'x' => 100, 'y' => -60]]], $rev + 1);
    $rev = $revOf($id);
    $no = static function (array $opList) use ($ops, $id, $rev): array {
        $r = $ops(ADA, $id, $opList, $rev);
        return [$r['status'], $r['code'] ?? null, $r['extra']['reason'] ?? null];
    };
    $forged = $ok['body']['asset'];
    $forged['licence'] = 'own-work-CC0';
    $out['allow'] = [
        'placeAsset' => $short($placeAsset),
        'placeDeco' => $short($placeDeco),
        'taken' => [$taken['status'], $taken['code'] ?? null],
        'beasArt' => $no([['op' => 'deco.add', 'street' => 'lane', 'layer' => 'middleground', 'deco' => ['id' => 'd_10', 'sprite' => (string) ($beaArt['body']['name'] ?? 'gz_u921_fern'), 'x' => 0, 'y' => -60]]]),
        'beasAsset' => $no([$beaArt['body']['op'] ?? []]),
        'otherMap' => $no([['op' => 'asset.set', 'name' => 'gz_u920_cinder', 'asset' => $otherArt['body']['asset'] ?? null]]),
        'forged' => $no([['op' => 'asset.set', 'name' => 'gz_u920_lava_rock', 'asset' => $forged]]),
        'notPlayer' => $no([['op' => 'asset.set', 'name' => 'gz_u920_ember', 'asset' => ['origin' => 'new'] + $ember['body']['asset']]]),
        'revUnchanged' => $revOf($id) === $rev,
    ];

    // == What she sees: the list and the play bundle ==
    $list = $artList(ADA, $id);
    $play1 = $play(ADA, $id);
    $out['list'] = [
        'status' => $list['status'],
        'names' => array_column($list['body']['art'] ?? [], 'placed', 'name'),
        'labels' => array_column($list['body']['art'] ?? [], 'label'),
        'usage' => $list['body']['usage'] ?? null,
        'caps' => [$list['body']['artPieces'] ?? null, $list['body']['artMB'] ?? null],
        'url' => $list['body']['art'][0]['url'] ?? null,
        'bea' => $short($artList(BEA, $id)),
    ];
    $out['play'] = ['art' => json_decode((string) ($play1['raw'] ?? 'null'), true)['art'] ?? null, 'draft' => $play1['body']['draft'] ?? null, 'lavaSha' => $lavaSha];

    // == The art route before sharing ==
    $out['file'] = [
        'owner' => $file(ADA, $id, $lavaSha),
        'ownerUnplaced' => $file(ADA, $id, $emberSha),
        'bea' => $file(BEA, $id, $lavaSha),
        'cy' => $file(CY, $id, $lavaSha),
        'signedOut' => $file(0, $id, $lavaSha),
        'admin' => $file(ROOT, $id, $lavaSha),
        'three' => $file(ADA, $id, $lavaSha, ['size' => '3']),
        'wrongMap' => $file(ADA, $other, $lavaSha),
    ];

    // == Sharing ==
    $before = ['play' => $short($play(BEA, $id)), 'list' => array_column($shared(BEA)['body']['maps'] ?? [], 'id')];
    $beaShares = $share(BEA, $id);
    $on = $share(ADA, $id);
    $listed = $shared(BEA);
    $beaPlay = $play(BEA, $id);
    $out['share'] = [
        'before' => $before,
        'beaShares' => $short($beaShares),
        'on' => [$on['status'], $on['body']['shared'] ?? null, is_string($on['body']['sharedAt'] ?? null)],
        'meShared' => array_column($me(ADA)['body']['drafts'] ?? [], 'shared', 'id')[$id] ?? null,
        'listed' => $listed['body']['maps'] ?? null,
        'beaPlay' => [$beaPlay['status'], $beaPlay['body']['draft'] ?? null, array_keys((array) (json_decode((string) ($beaPlay['raw'] ?? '{}'), true)['art'] ?? []))],
        'beaFile' => $file(BEA, $id, $lavaSha),
        'beaUnplaced' => $file(BEA, $id, $emberSha),
        'cyFile' => $file(CY, $id, $lavaSha),
        'beaZone' => $short($get(BEA, $id)),
        'beaOps' => $short($ops(BEA, $id, [['op' => 'zone.set', 'set' => ['notes' => 'mine']]], $revOf($id))),
        'beaArtList' => $short($artList(BEA, $id)),
        'beaUpload' => $short($upload(BEA, $id, $art('moss', 6))),
        'cyShared' => $short($shared(CY)),
    ];
    // The owner leaves the testers: her shared map goes with her.
    $site->setOption(PlayerMaps::TESTERS, (string) BEA);
    $out['share']['ownerGone'] = ['list' => array_column($shared(BEA)['body']['maps'] ?? [], 'id'), 'play' => $short($play(BEA, $id)), 'file' => $file(BEA, $id, $lavaSha)];
    $site->setOption(PlayerMaps::TESTERS, ADA . ',' . BEA . ',' . DEE);
    $off = $unshare(ADA, $id);
    $out['share']['off'] = [$off['status'], $off['body'] ?? null, $short($play(BEA, $id)), array_column($shared(BEA)['body']['maps'] ?? [], 'id')];
    $share(ADA, $id);
    $site->setOption(PlayerMaps::ENABLED, '0');
    $out['share']['disabled'] = [$short($shared(BEA)), $file(ADA, $id, $lavaSha)];
    $site->setOption(PlayerMaps::ENABLED, '1');

    // == Quotas and the upload rate ==
    $fill = static function (string $draft, int $owner, int $n, int $bytes) use ($db, $at, $now): void {
        for ($i = 0; $i < $n; $i++) {
            $name = "gz_u{$owner}_fill_{$i}";
            $db->execute('INSERT INTO ' . $db->table(BuilderAssets::TABLE) . " (name, sha256, draft_id, origin, licence, meta, file2, width, height, bytes, report, created_by, created_at, owner_id) VALUES (?, ?, ?, 'player', 'CC0-1.0', '{}', 'x', 1, 1, ?, '{}', ?, ?, ?)", [$name, hash('sha256', $name), $draft, $bytes, (string) $owner, $at($now - 3600), $owner]);
        }
    };
    $full = (string) ($create(BEA, ['title' => 'Full Lane'])['body']['id'] ?? '');
    $fill($full, BEA, 40, 10);
    $pieces = $upload(BEA, $full, $art('one_more', 7));
    $heavy = (string) ($create(DEE, ['title' => 'Heavy Lane'])['body']['id'] ?? '');
    $fill($heavy, DEE, 1, 16 * 1048576 - 100);
    $megs = $upload(DEE, $heavy, $art('one_more', 8));
    $statuses = [];
    $last = null;
    for ($i = 0; $i < 11; $i++) {
        $last = $upload(BEA, $bea, $art("rate_{$i}", 20 + $i));
        $statuses[] = $last['status'];
    }
    $out['quota'] = [
        'pieces' => [$pieces['status'], $pieces['code'] ?? null, $pieces['extra']['usage']['pieces'] ?? null, $pieces['extra']['artPieces'] ?? null],
        'megs' => [$megs['status'], $megs['code'] ?? null, $megs['extra']['artMB'] ?? null],
        'rate' => $statuses,
        'rateCode' => $last['body']['code'] ?? null,
        'retryAfter' => $last['headers']['retry-after'] ?? null,
    ];

    // == The same picture as an administrator's art: kept for the player under its own key ==
    $adminDraft = 'admin-art';
    $store->create($adminDraft, 'Admin art', null, (string) ROOT, ROOT);
    $gameRoot = StaticRoot::fromSite($seams(ROOT, $request(Method::Get, '/')))->dir;
    $adminDone = BuilderIntake::intake(['name' => 'gz_glow_stone', 'licence' => 'own-work-CC0', 'author' => 'Zz Root', 'file2' => $png(120, 80, 9)], ['library' => AdminBuilderAssets::library($gameRoot)]);
    (new BuilderAssets($db))->keep($adminDraft, $adminDone, (string) ROOT);
    $sameAsAdmin = $upload(DEE, (string) ($create(DEE, ['title' => 'Copy Lane'])['body']['id'] ?? ''), $art('glow', 9));
    $dRow = $assetRow('gz_u923_glow');
    $out['collision'] = [
        'status' => $sameAsAdmin['status'],
        'sameSha' => ($sameAsAdmin['body']['asset']['sha256'] ?? null) === ($adminDone['asset']['sha256'] ?? 'x'),
        'columnIsKey' => ($dRow['sha256'] ?? null) === BuilderAssets::playerKey('gz_u923_glow', (string) ($adminDone['asset']['sha256'] ?? '')),
        'adminRow' => $assetRow('gz_glow_stone')['sha256'] === ($adminDone['asset']['sha256'] ?? null),
    ];

    // == Moderation: the administrators' list and removal ==
    $plist = $adminAssets(ROOT, ['origin' => 'player']);
    $mine = array_values(array_filter($plist['body']['assets'] ?? [], static fn (array $a): bool => $a['name'] === 'gz_u920_lava_rock'));
    $removed = $adminRemove(ROOT, 'gz_u920_lava_rock');
    $afterPlay = $play(ADA, $id);
    $out['moderation'] = [
        'adaList' => $short($adminAssets(ADA, ['origin' => 'player'])),
        'row' => isset($mine[0]) ? [$mine[0]['owner'], $mine[0]['removed'], $mine[0]['origin'], $mine[0]['draft']] : null,
        'noAdmin' => in_array('gz_glow_stone', array_column($plist['body']['assets'] ?? [], 'name'), true),
        'removed' => [$removed['status'], $removed['body'] ?? null],
        'playArt' => array_keys((array) (json_decode((string) ($afterPlay['raw'] ?? '{}'), true)['art'] ?? [])),
        'file' => $file(ADA, $id, $lavaSha),
        'bytes' => $assetRow('gz_u920_lava_rock'),
        'stillSaves' => $short($ops(ADA, $id, [['op' => 'zone.set', 'set' => ['notes' => 'after the removal']]], $revOf($id))),
        'reupload' => $short($upload(ADA, $id, $art('lava_rock_two', 1))),
        'listed' => array_column(array_filter($adminAssets(ROOT, ['origin' => 'player'])['body']['assets'] ?? [], static fn (array $a): bool => $a['name'] === 'gz_u920_lava_rock'), 'removed'),
        'adminArt' => $short($adminRemove(ROOT, 'gz_glow_stone')),
        'again' => $short($adminRemove(ROOT, 'gz_u920_lava_rock')),
        'log' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(AdminConsole::ACTIONS) . " WHERE kind = 'builder' AND detail LIKE ?", ['%removed player art gz_u920_lava_rock%']),
    ];

    // == Archiving unshares ==
    $archive(ADA, $id);
    $out['archive'] = ['list' => array_column($shared(BEA)['body']['maps'] ?? [], 'id'), 'sharedAt' => $db->value('SELECT shared_at FROM ' . $db->table(BuilderStore::DRAFTS) . ' WHERE id = ?', [$id])];

    // == The administrators' import ==
    $site->setOption(PlayerMaps::TESTERS, ADA . ',' . BEA . ',' . ROOT);
    $packStreet = static function (string $key, string $tsid, array $sprites, array $connects = []): array {
        $s = street($key, $tsid, ['hubName' => 'Mount Test', 'signposts' => [['id' => 'signpost_1', 'x' => 0, 'y' => -60, 'w' => 100, 'h' => 200, 'connects' => $connects]]]);
        foreach ($sprites as $n => $sprite) {
            $s['street']['layers'][0]['decos'][] = ['id' => 'g_' . $n, 'sprite' => $sprite, 'x' => 200 + 100 * $n, 'y' => -60, 'w' => 120, 'h' => 80, 'z' => 1, 'r' => 0];
        }
        return $s;
    };
    $pack = static function (array $over = []) use ($packStreet, $png): array {
        $foot = $packStreet('foot', 'GZFOOT000000001', ['gz_u924_glow', 'gz_u924_cone'], [['tsid' => 'GZRIM0000000001', 'label' => 'Rim']]);
        $rim = $packStreet('rim', 'GZRIM0000000001', ['gz_u924_cone'], [['tsid' => 'GZFOOT000000001', 'label' => 'Foot']]);
        $zone = ['format' => 'groddle-zone/1', 'id' => 'mount-test-gen', 'title' => 'Mount Test (generated art)', 'rev' => 9, 'hub' => ['id' => '901', 'name' => 'Mount Test', 'isNew' => true], 'streets' => [$foot, $rim], 'edits' => [],
            'assets' => ['evenground_platform_long' => ['origin' => 'tinyspeck-cc0', 'licence' => 'CC0-1.0', 'source' => 'groddle1.swf#evenground_platform_long'], 'gz_u924_glow' => ['origin' => 'new'], 'gz_u924_cone' => ['origin' => 'new']]];
        return array_replace(['owner' => ROOT, 'title' => 'Mount Test', 'zone' => $zone, 'share' => true, 'art' => [
            ['name' => 'gz_u924_glow', 'file2' => $png(120, 80, 9), 'tool' => 'Some Model 1', 'prompt' => 'a glowing stone'],
            ['name' => 'gz_u924_cone', 'file2' => $png(160, 120, 10), 'tool' => 'Some Model 1', 'prompt' => 'a cone'],
        ]], $over);
    };
    $countRoot = static fn (): array => [(int) $db->value('SELECT COUNT(*) FROM ' . $db->table(BuilderStore::DRAFTS) . ' WHERE owner_id = ?', [ROOT]), (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(BuilderAssets::TABLE) . ' WHERE owner_id = ?', [ROOT])];
    $p = $pack();
    $withEdits = $pack();
    $withEdits['zone']['edits'] = [['tsid' => FORK, 'op' => 'add-connect']];
    $out_ = $pack();
    $out_['zone']['streets'][1]['street']['signposts'][0]['connects'][] = ['tsid' => 'GHFU61GVLKI2ATQ', 'label' => 'Paaviri Vent'];
    $badName = $pack();
    $badName['art'][1]['name'] = 'gz_ai_cone';
    $unknownSprite = $pack();
    $unknownSprite['zone']['streets'][0]['street']['layers'][0]['decos'][] = ['id' => 'g_x', 'sprite' => 'gz_u924_nowhere', 'x' => 0, 'y' => -60];
    $badArt = $pack();
    $badArt['art'][1]['file2'] = base64_encode('not a picture');
    $fiveStreets = $pack();
    foreach (['a', 'b', 'c'] as $k) {
        $fiveStreets['zone']['streets'][] = $packStreet("x{$k}", 'GZX' . strtoupper($k) . '00000000001', []);
    }
    $otherHub = $pack();
    $otherHub['zone']['streets'][0]['street']['hubId'] = '901';
    $missingPiece = $pack();
    $missingPiece['art'] = [$missingPiece['art'][1]];
    $tooBigMap = $pack();
    $tooBigMap['art'][0]['file2'] = str_repeat('A', 7_000_001);
    $before = $countRoot();
    $out['import'] = [
        'missingPiece' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['reason'] ?? null, $a['extra']['op'] ?? null])($import(ROOT, $missingPiece)),
        'tooBig' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['maxBody'] ?? null])($import(ROOT, $tooBigMap)),
        'player' => $short($import(ADA, $p)),
        'noOwner' => $short($import(ROOT, ['owner' => 999] + $p)),
        'badTitle' => $short($import(ROOT, ['title' => 'Glitch Mountain'] + $p)),
        'edits' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['reason'] ?? null])($import(ROOT, $withEdits)),
        'connectOut' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['reason'] ?? null, $a['extra']['op'] ?? null])($import(ROOT, $out_)),
        'otherHub' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['reason'] ?? null])($import(ROOT, $otherHub)),
        'badName' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['field'] ?? null])($import(ROOT, $badName)),
        'unknownSprite' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['reason'] ?? null])($import(ROOT, $unknownSprite)),
        'badArt' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['art'] ?? null])($import(ROOT, $badArt)),
        'fiveStreets' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['message'] ?? null])($import(ROOT, $fiveStreets)),
        'nothingKept' => $countRoot() === $before,
    ];
    // The art ahead, a piece a request: a first picture, replaced, sent again; a stray piece left a day.
    $pieceOf = static fn (string $name, int $seed, array $extra = []): array => ['owner' => ROOT, 'name' => $name, 'file2' => $png(120, 80, $seed), 'tool' => 'Some Model 1', 'prompt' => 'a glowing stone'] + $extra;
    $glow1 = $piece(ROOT, $pieceOf('gz_u924_glow', 11));
    $glow2 = $piece(ROOT, $pieceOf('gz_u924_glow', 9));
    $glow3 = $piece(ROOT, $pieceOf('gz_u924_glow', 9));
    $stray = $piece(ROOT, $pieceOf('gz_u924_stray', 12));
    $out['pieces'] = [
        'player' => $short($piece(ADA, $pieceOf('gz_u924_x', 13))),
        'noOwner' => $short($piece(ROOT, ['owner' => 999] + $pieceOf('gz_u999_x', 13))),
        'badName' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['field'] ?? null])($piece(ROOT, $pieceOf('glow', 13))),
        'tooBig' => (static fn (array $a): array => [$a['status'], $a['code'] ?? null, $a['extra']['maxBody'] ?? null])($piece(ROOT, ['file2' => str_repeat('A', 7_000_001)] + $pieceOf('gz_u924_huge', 13))),
        'refused' => $short($piece(ROOT, ['file2' => base64_encode('not a picture')] + $pieceOf('gz_u924_bad', 13))),
        'taken' => $short($piece(ROOT, ['owner' => ADA] + $pieceOf('gz_u920_ember', 13))),
        'first' => [$glow1['status'], $glow1['body']['kept'] ?? null, $glow1['body']['pending'] ?? null, $glow1['body']['name'] ?? null],
        'replaced' => [$glow2['status'], $glow2['body']['kept'] ?? null, ($glow2['body']['sha256'] ?? '') !== ($glow1['body']['sha256'] ?? '')],
        'again' => [$glow3['status'], $glow3['body']['kept'] ?? null, ($glow3['body']['sha256'] ?? '') === ($glow2['body']['sha256'] ?? 'x')],
        'stray' => $stray['status'],
        'pendingRow' => $assetRow('gz_u924_glow') === null ? null : [$assetRow('gz_u924_glow')['draft_id'], $assetRow('gz_u924_glow')['origin']],
        'listed' => array_column(array_filter($adminAssets(ROOT, ['origin' => 'player'])['body']['assets'] ?? [], static fn (array $a): bool => $a['name'] === 'gz_u924_glow'), 'draft'),
    ];
    $db->execute('UPDATE ' . $db->table(BuilderAssets::TABLE) . ' SET created_at = ? WHERE name = ?', [$at($now - 2 * 86400), 'gz_u924_stray']);
    // The map: glow sent ahead, cone inline.
    $p['art'] = [$p['art'][1]];
    $done = $import(ROOT, $p);
    $out['pieces']['straySwept'] = $assetRow('gz_u924_stray') === null;
    $iid = (string) ($done['body']['id'] ?? '');
    $irow = $store->find($iid);
    $glow = $assetRow('gz_u924_glow');
    $listedImport = array_values(array_filter($shared(BEA)['body']['maps'] ?? [], static fn (array $m): bool => $m['id'] === $iid));
    $bp = $play(BEA, $iid);
    $bpArt = json_decode((string) ($bp['raw'] ?? '{}'), true)['art'] ?? [];
    $out['import']['done'] = [
        'status' => $done['status'],
        'code' => $done['code'] ?? null,
        'message' => $done['message'] ?? null,
        'body' => $done['body'] ?? null,
        'zone' => $irow === null ? null : ['id' => $irow['zone']->id, 'rev' => $irow['zone']->rev, 'title' => $irow['zone']->title, 'hub' => $irow['zone']->hub, 'edits' => $irow['zone']->edits, 'owner' => $irow['owner'], 'basedOn' => $irow['basedOn'], 'shared' => $irow['shared'], 'streets' => array_map(static fn (\stdClass $s): string => $s->key, $irow['zone']->streets)],
        'asset' => $irow === null ? null : json_decode((string) json_encode($irow['zone']->assets->gz_u924_glow ?? null), true),
        'glowRow' => $glow === null ? null : [$glow['origin'], (int) $glow['owner_id'], $glow['draft_id'] === $iid, $glow['sha256'] === BuilderAssets::playerKey('gz_u924_glow', (string) ($done['body']['art'][0]['sha256'] ?? ''))],
        'listed' => $listedImport[0] ?? null,
        'beaPlay' => [$bp['status'], array_keys($bpArt)],
        'beaFile' => isset($bpArt['gz_u924_cone']) ? $file(BEA, $iid, $bpArt['gz_u924_cone']['sha256']) : null,
        'log' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(AdminConsole::ACTIONS) . " WHERE kind = 'builder' AND player_user_id = ? AND detail LIKE ?", [ROOT, '%imported map Mount Test%']),
        'rootEdits' => $short($ops(ROOT, $iid, [['op' => 'zone.set', 'set' => ['notes' => 'owner saves']]], 1)),
    ];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
