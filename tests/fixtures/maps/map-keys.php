<?php
/**
 * Runs the site repo's map keys and the agents' helpers (groddle-afternoon-site src/MapKeys.php,
 * PlayerMaps' bearer gate, maps/guide and maps/drafts/{id}/validate, MapsGuide, MapsAgentsPage;
 * lane mapkey-site, scratchpad maps-agent-keys.md) against a throwaway MariaDB database and prints
 * what happened as JSON (tests/maps-keys-site.test.js). The database (test_groddle_mapkeys_<hex>)
 * and a throwaway static root are made here and removed at the end. The players are made-up
 * fixtures; the picture is drawn here with GD.
 *
 *   php tests/fixtures/maps/map-keys.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-map-keys-test-' . bin2hex(random_bytes(4));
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

use Groddle\Minn\BuilderAssets;
use Groddle\Minn\BuilderOps;
use Groddle\Minn\BuilderStore;
use Groddle\Minn\Characters;
use Groddle\Minn\MapKeys;
use Groddle\Minn\MapsAgentsPage;
use Groddle\Minn\MapsGuide;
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
const ADA = 930;   // a tester
const BEA = 931;   // another tester
const CY = 932;    // a player, not a tester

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
        $f->isDir() && !$f->isLink() ? rmdir($f->getPathname()) : unlink($f->getPathname());
    }
    rmdir($dir);
}

/** A small valid street for a player's map. */
function street(string $key, string $tsid): array
{
    return ['key' => $key, 'street' => ['tsid' => $tsid, 'label' => ucfirst($key), 'hubId' => '899', 'hubName' => 'Key Lane', 'bounds' => ['l' => -1500, 'r' => 1500, 't' => -1000, 'b' => 0], 'gradient' => ['top' => '87A8C9', 'bottom' => 'FFE7A0'],
        'platforms' => [['id' => 'plat_1', 'x1' => -1480, 'y1' => -60, 'x2' => 1480, 'y2' => -60, 'pc_perm' => -1, 'item_perm' => -1]],
        'layers' => [['id' => 'middleground', 'name' => 'middleground', 'z' => 0, 'w' => 3000, 'h' => 1000, 'decos' => [['id' => 'd_1', 'sprite' => 'evenground_platform_long', 'x' => 0, 'y' => -10, 'w' => 1215, 'h' => 67, 'z' => 0, 'r' => 0]]]],
        'signposts' => []]];
}

// The static root: the game's templates and style profiles, and a readme written here.
$static = $webroot . '/game';
mkdir($static . '/assets/content', 0755, true);
mkdir($static . '/js/builder', 0755, true);
copy(rtrim($game, '/') . '/js/builder/templates.js', $static . '/js/builder/templates.js');
copy(rtrim($game, '/') . '/assets/content/style-profiles.json', $static . '/assets/content/style-profiles.json');
$readme = "# Build a map with an agent\n\nA *map* is a **zone** of streets. See [the maker](/maps/make/) or [bad](javascript:alert(1)).\n\n## Routes\n\n| Route | What |\n|---|---|\n| `GET maps/me` | who you are \\| here |\n\n```json\n{\"ops\": [\"<script>\"]}\n```\n\n- one\n- two\n\n1. first\n2. second\n\n> Art is CC0.\n\n## Routes\n\nAgain <b>bold</b>.\n";

$name = 'test_groddle_mapkeys_' . bin2hex(random_bytes(4));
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
    $site->setOption('groddle_static_root', $static);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $person = static function (int $id, string $character) use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
    };
    $person(ADA, 'Zz Ada');
    $person(BEA, 'Zz Bea');
    $person(CY, 'Zz Cy');
    $site->setOption(PlayerMaps::ENABLED, '1');
    $site->setOption(PlayerMaps::TESTERS, ADA . ',' . BEA);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, mixed $body = null, array $headers = []): Request => new Request($method, $path, [], $headers, [], $body === null ? '' : (is_string($body) ? $body : json_encode($body)), true, 'groddle.test');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            $body = json_decode($r->body, true);
            return ['status' => $r->status, 'body' => is_array($body) ? $body : null, 'raw' => $r->body, 'headers' => array_change_key_case($r->headers, CASE_LOWER)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'extra' => $e->extra, 'message' => $e->getMessage()];
        } catch (RouteMiss) {
            return ['status' => 404, 'code' => 'route_miss'];
        }
    };
    $bearer = static fn (?string $token): array => $token === null ? [] : ['authorization' => 'Bearer ' . $token];
    // One PlayerMaps route as $as (a session user, 0 signed out), with a key when $token is given.
    $maps = static function (int $as, ?string $token, string $fn, Method $method, string $path, mixed $body = null, array $headers = [], ?string $id = null) use ($request, $seams, $answer, $bearer): array {
        $r = $request($method, $path, $body, $headers + $bearer($token));
        return $answer(static fn (): Response => $id === null ? (new PlayerMaps($seams($as, $r)))->{$fn}($r) : (new PlayerMaps($seams($as, $r)))->{$fn}($r, $id));
    };
    $keys = static function (int $as, ?string $token, string $fn, Method $method, string $path, ?string $id = null) use ($request, $seams, $answer, $bearer): array {
        $r = $request($method, $path, null, $bearer($token));
        return $answer(static fn (): Response => $id === null ? (new MapKeys($seams($as, $r)))->{$fn}($r) : (new MapKeys($seams($as, $r)))->{$fn}($r, $id));
    };
    $make = static fn (int $as, ?string $token = null): array => $keys($as, $token, 'create', Method::Post, '/groddle/v1/maps/keys');
    $listKeys = static fn (int $as, ?string $token = null): array => $keys($as, $token, 'list', Method::Get, '/groddle/v1/maps/keys');
    $revoke = static fn (int $as, string $id, ?string $token = null): array => $keys($as, $token, 'revokeRoute', Method::Post, "/groddle/v1/maps/keys/{$id}/revoke", $id);
    $short = static fn (array $a): array => [$a['status'], $a['code'] ?? null];
    $revOf = static fn (string $id): int => (int) $db->value('SELECT rev FROM ' . $db->table(BuilderStore::DRAFTS) . ' WHERE id = ?', [$id]);
    $png = static function (int $w, int $h): string {
        $im = imagecreatetruecolor($w, $h);
        imagealphablending($im, false);
        imagesavealpha($im, true);
        imagefill($im, 0, 0, imagecolorallocatealpha($im, 0, 0, 0, 127));
        imagefilledellipse($im, intdiv($w, 2), intdiv($h, 2), $w - 4, $h, imagecolorallocatealpha($im, 200, 90, 40, 0));
        ob_start();
        imagepng($im);
        return base64_encode((string) ob_get_clean());
    };

    // == Making, listing and revoking keys (the session only) ==
    $first = $make(ADA);
    $firstToken = (string) ($first['body']['token'] ?? '');
    $firstId = (string) ($first['body']['key']['id'] ?? '');
    $second = $make(ADA);
    $token = (string) ($second['body']['token'] ?? '');
    $keyId = (string) ($second['body']['key']['id'] ?? '');
    $listed = $listKeys(ADA);
    $row = $db->row('SELECT * FROM ' . $db->table(MapKeys::TABLE) . ' WHERE key_id = ?', [$keyId]);
    $out['keys'] = [
        'first' => [$first['status'], $first['body']['revoked'] ?? null, $first['body']['key']['state'] ?? null, $first['headers']['cache-control'] ?? null],
        'tokenShape' => preg_match('/^gmk_[0-9a-f]{16}_[A-Za-z0-9_-]{43}$/', $token) === 1 && str_starts_with($token, 'gmk_' . $keyId . '_'),
        'secondRevokes' => [$second['status'], ($second['body']['revoked'] ?? null) === [$firstId]],
        'keyShape' => array_keys($second['body']['key'] ?? []),
        'list' => [$listed['status'], array_map(static fn (array $k): array => [$k['id'] === $keyId ? 'second' : ($k['id'] === $firstId ? 'first' : '?'), $k['state']], $listed['body']['keys'] ?? []), ($listed['body']['active']['id'] ?? null) === $keyId],
        'stored' => $row === null ? null : [(int) $row['owner_id'], strlen((string) $row['secret_hash']), !str_contains(json_encode($row), substr($token, 21)), $row['secret_hash'] === MapKeys::hash(substr($token, 21))],
        'keyedList' => $short($listKeys(0, $token)),
        'keyedMake' => $short($make(ADA, $token)),
        'keyedRevoke' => $short($revoke(0, $keyId, $token)),
        'cyMake' => $short($make(CY)),
        'signedOutMake' => $short($make(0)),
        'beaRevokesAdas' => $short($revoke(BEA, $keyId)),
    ];

    // == The bearer ==
    $meKey = $maps(0, $token, 'me', Method::Get, '/groddle/v1/maps/me');
    $meCookie = $maps(BEA, $token, 'me', Method::Get, '/groddle/v1/maps/me');
    $made = $maps(0, $token, 'create', Method::Post, '/groddle/v1/maps/drafts', ['title' => 'Key Lane']);
    $id = (string) ($made['body']['id'] ?? '');
    $opsOk = $maps(0, $token, 'ops', Method::Post, "/groddle/v1/maps/drafts/{$id}/ops", ['ops' => [['op' => 'street.add', 'street' => 'lane', 'draftStreet' => street('lane', 'GZKEYLANE000001')]], 'note' => 'from an agent'], ['if-match' => '"1"'], $id);
    $authors = array_map(static fn (array $r): array => [(int) $r['rev'], $r['author']], $db->rows('SELECT rev, author FROM ' . $db->table(BuilderStore::REVISIONS) . ' WHERE draft_id = ? ORDER BY rev', [$id]));
    $draftRow = $db->row('SELECT owner_id, updated_by FROM ' . $db->table(BuilderStore::DRAFTS) . ' WHERE id = ?', [$id]);
    // A second map of hers, made in the maker, for the validator's ownLabels.
    $other = (string) ($maps(ADA, null, 'create', Method::Post, '/groddle/v1/maps/drafts', ['title' => 'Other Lane'])['body']['id'] ?? '');
    $maps(ADA, null, 'ops', Method::Post, "/groddle/v1/maps/drafts/{$other}/ops", ['ops' => [['op' => 'street.add', 'street' => 'yard', 'draftStreet' => street('yard', 'GZKEYYARD000001')]]], ['if-match' => '"1"'], $other);
    $bea = (string) ($maps(BEA, null, 'create', Method::Post, '/groddle/v1/maps/drafts', ['title' => 'Bea Lane'])['body']['id'] ?? '');
    $sessionRev = $maps(ADA, null, 'ops', Method::Post, "/groddle/v1/maps/drafts/{$id}/ops", ['ops' => [['op' => 'zone.set', 'set' => ['notes' => 'by hand']]]], ['if-match' => '"' . $revOf($id) . '"'], $id);
    $validate = $maps(0, $token, 'validate', Method::Post, "/groddle/v1/maps/drafts/{$id}/validate", '{}', [], $id);
    $guide = $maps(0, $token, 'guide', Method::Get, '/groddle/v1/maps/guide');
    $g = $guide['body'] ?? [];
    $out['bearer'] = [
        'me' => [$meKey['status'], $meKey['body']['allowed'] ?? null, $meKey['body']['key'] ?? null, count($meKey['body']['drafts'] ?? [])],
        'keyNotCookie' => [$meCookie['status'], $meCookie['body']['key']['id'] ?? null, array_values(array_unique(array_map(static fn (array $d): int => (int) $d['owner'], $meCookie['body']['drafts'] ?? [])))],
        'badShape' => [$maps(0, 'gmk_nope', 'me', Method::Get, '/groddle/v1/maps/me')['extra']['reason'] ?? null],
        'unknown' => (static function () use ($maps): array {
            $r = $maps(0, 'gmk_' . str_repeat('ab', 8) . '_' . str_repeat('A', 43), 'drafts', Method::Get, '/groddle/v1/maps/drafts');
            return [$r['status'], $r['code'] ?? null, $r['extra']['reason'] ?? null];
        })(),
        'wrongSecret' => $maps(0, 'gmk_' . $keyId . '_' . str_repeat('B', 43), 'drafts', Method::Get, '/groddle/v1/maps/drafts')['extra']['reason'] ?? null,
        'revoked' => (static function () use ($maps, $firstToken): array {
            $r = $maps(0, $firstToken, 'drafts', Method::Get, '/groddle/v1/maps/drafts');
            return [$r['status'], $r['code'] ?? null, $r['extra']['reason'] ?? null];
        })(),
        'altHeader' => $maps(0, null, 'drafts', Method::Get, '/groddle/v1/maps/drafts', null, [MapKeys::HEADER => $token])['status'],
        'otherBearer' => $short($maps(0, 'gmod_' . str_repeat('ab', 8) . '_' . str_repeat('A', 43), 'drafts', Method::Get, '/groddle/v1/maps/drafts')),
        'create' => [$made['status'], (bool) preg_match('/^m930-[0-9a-f]{6}$/', $id)],
        'ops' => [$opsOk['status'], $opsOk['body']['rev'] ?? null],
        'authors' => $authors,
        'draftRow' => $draftRow === null ? null : [(int) $draftRow['owner_id'], $draftRow['updated_by']],
        'sessionAuthor' => [$sessionRev['status'], $db->value('SELECT author FROM ' . $db->table(BuilderStore::REVISIONS) . ' WHERE draft_id = ? AND rev = ?', [$id, $revOf($id)])],
        'get' => $short($maps(0, $token, 'draft', Method::Get, "/groddle/v1/maps/drafts/{$id}", null, [], $id)),
        'list' => [$maps(0, $token, 'drafts', Method::Get, '/groddle/v1/maps/drafts')['status']],
        'play' => $short($maps(0, $token, 'play', Method::Get, "/groddle/v1/maps/drafts/{$id}/play", null, [], $id)),
        'shared' => $short($maps(0, $token, 'shared', Method::Get, '/groddle/v1/maps/shared')),
        'artList' => $short($maps(0, $token, 'art', Method::Get, "/groddle/v1/maps/drafts/{$id}/art", null, [], $id)),
        'beasDraft' => $short($maps(0, $token, 'draft', Method::Get, "/groddle/v1/maps/drafts/{$bea}", null, [], $bea)),
        'beasOps' => $short($maps(0, $token, 'ops', Method::Post, "/groddle/v1/maps/drafts/{$bea}/ops", ['ops' => [['op' => 'zone.set', 'set' => ['notes' => 'x']]]], ['if-match' => '"1"'], $bea)),
        'share' => $short($maps(0, $token, 'share', Method::Post, "/groddle/v1/maps/drafts/{$id}/share", null, [], $id)),
        'unshare' => $short($maps(0, $token, 'unshare', Method::Post, "/groddle/v1/maps/drafts/{$id}/unshare", null, [], $id)),
        'shareWithCookieToo' => $short($maps(ADA, $token, 'share', Method::Post, "/groddle/v1/maps/drafts/{$id}/share", null, [], $id)),
        'sessionShare' => $short($maps(ADA, null, 'share', Method::Post, "/groddle/v1/maps/drafts/{$id}/share", null, [], $id)),
        'validate' => [$validate['status'], $validate['code'] ?? null, $validate['extra']['context'] ?? null, is_string($validate['extra']['how'] ?? null)],
        'guide' => [
            'status' => $guide['status'],
            'format' => $g['format'] ?? null,
            'readme' => $g['readme'] ?? null,
            'limits' => ($g['limits'] ?? null) === BuilderOps::PLAYER_LIMITS,
            'templates' => array_map(static fn (array $t): string => $t['id'], $g['templates'] ?? []),
            'ops' => array_map(static fn (array $o): string => $o['op'] . ($o['allowed'] ? '' : '!'), $g['ops'] ?? []),
            'roles' => array_keys($g['layerRoles'] ?? []),
            'bgZ' => $g['layerRoles']['bg']['z'] ?? null,
            'rates' => $g['rates'] ?? null,
            'routes' => array_map(static fn (array $r): string => $r[0] . ' ' . $r[1], $g['routes'] ?? []),
            'decoCatalog' => $g['decoCatalog'] ?? null,
        ],
        'guideSession' => $short($maps(ADA, null, 'guide', Method::Get, '/groddle/v1/maps/guide')),
        'guideCy' => $short($maps(CY, null, 'guide', Method::Get, '/groddle/v1/maps/guide')),
    ];

    // == Art through a key: dedicateCC0, created_by key:<id> ==
    $piece = ['name' => 'agent_rock', 'file2' => $png(120, 80), 'role' => 'middleground'];
    $tickOnly = $maps(0, $token, 'upload', Method::Post, "/groddle/v1/maps/drafts/{$id}/art", $piece + ['cc0' => true], [], $id);
    $dedicated = $maps(0, $token, 'upload', Method::Post, "/groddle/v1/maps/drafts/{$id}/art", $piece + ['dedicateCC0' => true], [], $id);
    $sessionDedicate = $maps(ADA, null, 'upload', Method::Post, "/groddle/v1/maps/drafts/{$id}/art", ['name' => 'hand_rock', 'file2' => $png(100, 60), 'role' => 'middleground', 'dedicateCC0' => true], [], $id);
    $out['art'] = [
        'tickOnly' => $short($tickOnly),
        'dedicated' => [$dedicated['status'], $dedicated['body']['name'] ?? null, $dedicated['body']['asset']['licence'] ?? null, $dedicated['body']['asset']['origin'] ?? null],
        'createdBy' => $db->value('SELECT created_by FROM ' . $db->table(BuilderAssets::TABLE) . ' WHERE name = ?', ['gz_u930_agent_rock']),
        'sessionNeedsTick' => $short($sessionDedicate),
    ];

    // == Rates ==
    $kt = $db->table(MapKeys::TABLE);
    $db->execute("UPDATE {$kt} SET reads_minute = ?, reads_n = ? WHERE key_id = ?", [intdiv(time(), 60), MapKeys::READS_PER_MINUTE, $keyId]);
    $readOver = $maps(0, $token, 'drafts', Method::Get, '/groddle/v1/maps/drafts');
    $sessionRead = $maps(ADA, null, 'drafts', Method::Get, '/groddle/v1/maps/drafts');
    $db->execute("UPDATE {$kt} SET reads_minute = 0, reads_n = 0 WHERE key_id = ?", [$keyId]);
    $readAgain = $maps(0, $token, 'drafts', Method::Get, '/groddle/v1/maps/drafts');
    // Twenty pieces through keys in the last hour (half an hour ago, so the minute's limit is not what answers).
    $at30 = $at(time() - 1800);
    for ($i = 0; $i < MapKeys::ART_PER_HOUR; $i++) {
        $db->execute('INSERT INTO ' . $db->table(BuilderAssets::TABLE) . " (name, sha256, draft_id, origin, licence, meta, file2, report, created_by, created_at, owner_id) VALUES (?, ?, 'zz-fake', 'player', 'CC0-1.0', '{}', '', '{}', ?, ?, ?)", ["gz_u930_fake_{$i}", hash('sha256', "fake {$i}"), 'key:' . $keyId, $at30, ADA]);
    }
    $artOver = $maps(0, $token, 'upload', Method::Post, "/groddle/v1/maps/drafts/{$id}/art", ['name' => 'late_rock', 'file2' => $png(90, 70), 'role' => 'middleground', 'dedicateCC0' => true], [], $id);
    $artSession = $maps(ADA, null, 'upload', Method::Post, "/groddle/v1/maps/drafts/{$id}/art", ['name' => 'hand_rock', 'file2' => $png(90, 70), 'role' => 'middleground', 'cc0' => true], [], $id);
    $db->execute('DELETE FROM ' . $db->table(BuilderAssets::TABLE) . " WHERE draft_id = 'zz-fake'");
    // Writes: the player's 20 a minute, session and keys together.
    $rt = $db->table(BuilderStore::REVISIONS);
    for ($i = 0; $i < BuilderOps::PLAYER_LIMITS['writesPerMinute']; $i++) {
        $db->execute("INSERT INTO {$rt} (draft_id, rev, zone, sha256, author, at, note, ops_summary) VALUES (?, ?, '', ?, ?, ?, '', '')", [$other, 1000 + $i, hash('sha256', "rev {$i}"), (string) ADA, $at(time())]);
    }
    $writeOver = $maps(0, $token, 'ops', Method::Post, "/groddle/v1/maps/drafts/{$id}/ops", ['ops' => [['op' => 'zone.set', 'set' => ['notes' => 'too fast']]]], ['if-match' => '"' . $revOf($id) . '"'], $id);
    $db->execute("DELETE FROM {$rt} WHERE draft_id = ? AND rev >= 1000", [$other]);
    $out['rates'] = [
        'readOver' => [$readOver['status'], $readOver['body']['code'] ?? null, $readOver['headers']['retry-after'] ?? null, is_int($readOver['body']['data']['retryAfter'] ?? null)],
        'sessionRead' => $sessionRead['status'],
        'readAgain' => $readAgain['status'],
        'artOver' => [$artOver['status'], $artOver['body']['code'] ?? null, isset($artOver['headers']['retry-after'])],
        'artSession' => $artSession['status'],
        'writeOver' => [$writeOver['status'], $writeOver['body']['code'] ?? null, isset($writeOver['headers']['retry-after'])],
        'lastUsed' => $db->value("SELECT last_used_at IS NOT NULL FROM {$kt} WHERE key_id = ?", [$keyId]) == 1,
    ];

    // == The gate, judged for the key's player at every call ==
    $site->setOption(PlayerMaps::TESTERS, (string) BEA);
    $gone = [$short($maps(0, $token, 'drafts', Method::Get, '/groddle/v1/maps/drafts')), $maps(0, $token, 'me', Method::Get, '/groddle/v1/maps/me')['body']['allowed'] ?? null];
    $site->setOption(PlayerMaps::TESTERS, ADA . ',' . BEA);
    $back = $short($maps(0, $token, 'drafts', Method::Get, '/groddle/v1/maps/drafts'));
    $site->setOption(PlayerMaps::ENABLED, '');
    $off = [$short($maps(0, $token, 'drafts', Method::Get, '/groddle/v1/maps/drafts')), $short($listKeys(ADA))];
    $site->setOption(PlayerMaps::ENABLED, '1');
    $archived = $maps(0, $token, 'archive', Method::Post, "/groddle/v1/maps/drafts/{$other}/archive", null, [], $other);
    $revoked = $revoke(ADA, $keyId);
    $afterRevoke = $maps(0, $token, 'drafts', Method::Get, '/groddle/v1/maps/drafts');
    $revokeAgain = $revoke(ADA, $keyId);
    $out['gate'] = [
        'leftTesters' => $gone,
        'back' => $back,
        'off' => $off,
        'archive' => $short($archived),
        'revoke' => [$revoked['status'], $revoked['body']['state'] ?? null, is_string($revoked['body']['revokedAt'] ?? null)],
        'afterRevoke' => [$afterRevoke['status'], $afterRevoke['extra']['reason'] ?? null],
        'revokeAgain' => [$revokeAgain['status'], $revokeAgain['body']['state'] ?? null],
        'activeNone' => (static fn (array $b): bool => array_key_exists('active', $b) && $b['active'] === null)($listKeys(ADA)['body'] ?? []),
    ];

    // == The list keeps the active key and the last KEEP revoked ==
    for ($i = 0; $i < MapKeys::KEEP + 3; $i++) {
        $make(ADA);
    }
    $all = $listKeys(ADA)['body']['keys'] ?? [];
    $out['keep'] = [
        'listed' => count($all),
        'active' => count(array_filter($all, static fn (array $k): bool => $k['state'] === 'active')),
        'rows' => (int) $db->value("SELECT COUNT(*) FROM {$kt} WHERE owner_id = ?", [ADA]),
    ];

    // == The agents' readme ==
    $page = static function (string $fn, string $path) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, $path);
        return $answer(static fn (): Response => (new MapsAgentsPage($seams(0, $r)))->{$fn}($r));
    };
    $noFile = [$short($page('markdownFile', MapsAgentsPage::MD_PATH)), $short($page('page', MapsAgentsPage::PATH))];
    file_put_contents($static . '/' . MapsAgentsPage::FILE, $readme);
    $md = $page('markdownFile', MapsAgentsPage::MD_PATH);
    $html = $page('page', MapsAgentsPage::PATH);
    $bare = $page('bare', '/maps/agents');
    $site->setOption(PlayerMaps::ENABLED, '');
    $dark = [$short($page('markdownFile', MapsAgentsPage::MD_PATH)), $short($page('page', MapsAgentsPage::PATH))];
    $site->setOption(PlayerMaps::ENABLED, '1');
    $out['readme'] = [
        'noFile' => $noFile,
        'md' => [$md['status'], $md['headers']['content-type'] ?? null, ($md['raw'] ?? null) === $readme],
        'html' => [$html['status'], $html['headers']['content-type'] ?? null],
        'page' => (string) ($html['raw'] ?? ''),
        'bare' => [$bare['status'], $bare['headers']['location'] ?? null],
        'dark' => $dark,
        'soonDefault' => str_contains(MapsPages::listBody([], ['note' => 'x']), 'maps-soon'),
        'soonServed' => str_contains(MapsPages::listBody([], ['note' => 'x', 'agents' => true]), 'maps-soon'),
    ];
    $out['guideStatic'] = count(MapsGuide::templates((string) file_get_contents(rtrim($game, '/') . '/js/builder/templates.js')));
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
