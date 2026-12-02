<?php
/**
 * Runs the site repo's group chats on /chat/ (groddle-afternoon-site src/ChatHistory.php groupChats and
 * say, src/CommunityPages.php index; Austin 2026-12-02, idea I338) against a throwaway MariaDB database
 * and prints what happened as JSON (tests/web-group-chats.test.js): the rail lists the reader's groups
 * only, a group muted in the game is drawn muted, ?c=group-<id> opens a group to its members only, and a
 * line written there goes to the realtime server as group:<id> with the groups the site names as the
 * reader's (a fake answers the signed web_say call). The database (test_groddle_webgroups_<hex>) is made
 * here and dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/groups/web-group-chats.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
// A made-up secret, so the site signs its realtime calls; a fake answers them (nothing leaves the process).
define('GRODDLE_REALTIME_SECRET', 'web-group-chats-secret-web-group-chats-secret');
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
use Groddle\Minn\ChatHistory;
use Groddle\Minn\CommunityPages;
use Groddle\Minn\Groups;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\Http\Route;
use Minn\RestError;

const PREFIX = 'wp_';
const ADA = 940;   // in both groups
const CY = 942;    // in no group

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_webgroups_' . bin2hex(random_bytes(4));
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
    $conn->query('CREATE TABLE ' . PREFIX . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_author bigint(20) unsigned NOT NULL DEFAULT 0, post_date datetime NOT NULL DEFAULT '1000-01-01 00:00:00', post_date_gmt datetime NOT NULL DEFAULT '1000-01-01 00:00:00', post_content longtext NOT NULL, post_title text NOT NULL, post_excerpt text NOT NULL, post_status varchar(20) NOT NULL DEFAULT 'publish', comment_status varchar(20) NOT NULL DEFAULT 'open', ping_status varchar(20) NOT NULL DEFAULT 'open', post_password varchar(255) NOT NULL DEFAULT '', post_name varchar(200) NOT NULL DEFAULT '', to_ping text NOT NULL, pinged text NOT NULL, post_modified datetime NOT NULL DEFAULT '1000-01-01 00:00:00', post_modified_gmt datetime NOT NULL DEFAULT '1000-01-01 00:00:00', post_content_filtered longtext NOT NULL, post_parent bigint(20) unsigned NOT NULL DEFAULT 0, guid varchar(255) NOT NULL DEFAULT '', menu_order int(11) NOT NULL DEFAULT 0, post_type varchar(20) NOT NULL DEFAULT 'post', post_mime_type varchar(100) NOT NULL DEFAULT '', comment_count bigint(20) NOT NULL DEFAULT 0, PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'postmeta (meta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (meta_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    foreach ([ADA => 'Zz Ada', CY => 'Zz Cy'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
    }
    $groups = $db->table(Groups::TABLE);
    $members = $db->table(Groups::MEMBERS);
    $gids = [];
    foreach (['Zebra Club', 'Apple Pickers'] as $i => $g) {
        $db->execute("INSERT INTO {$groups} (name, name_key, description, mode, created_by, created_at) VALUES (?, ?, '', 'private', ?, ?)", [$g, strtolower($g), ADA, $at($now - 5000)]);
        $gids[$g] = $db->insertId();
        $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$gids[$g], ADA, $at($now - 5000)]);
    }
    $zebra = $gids['Zebra Club'];
    $apple = $gids['Apple Pickers'];
    // A line kept in Zebra Club's chat (chatstore.go room group:<id>), and one in Global Chat.
    $lines = $db->table(ChatHistory::LINES);
    $ms = $now * 1000;
    $db->execute("INSERT INTO {$lines} (lid, room, author_id, name, text, at_ms, web, changed_ms, parent_lid) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0)", [1001, "group:{$zebra}", ADA, 'Zz Ada', 'zebra secret words', $ms - 9000, $ms - 9000]);
    $db->execute("INSERT INTO {$lines} (lid, room, author_id, name, text, at_ms, web, changed_ms, parent_lid) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0)", [1002, 'global', CY, 'Zz Cy', 'hello everyone', $ms - 8000, $ms - 8000]);
    // Zebra Club's chat muted in Ada's game (Groups::chats, kept per character).
    $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [ADA, Groups::CHATS_META, json_encode(['channels' => ['global'], 'muted' => ["group:{$zebra}"], 'closed' => []])]);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array $query = [], array|string $body = []): Request => new Request($method, $path, $query, [], [], $body === [] ? '' : (is_string($body) ? $body : json_encode($body)), true, 'groddle.test');
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $server = new Fake(['*' => ['status' => 'sent', 'line' => ['lid' => 2001, 'id' => ADA, 'name' => 'Zz Ada', 'text' => 'hi zebras', 'at' => $ms, 'web' => true]]]);
    $seams = static function (int $who, Request $r) use ($db, $site, $caps, &$server): Seams {
        return new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'token-' . $who), $server->http());
    };
    $calls = static function () use (&$server): array {
        return array_map(static fn ($o): array => ['url' => $o->url, 'body' => json_decode((string) $o->body, true)], $server->sent());
    };
    $route = static function (string $method): ?string {
        $attr = (new ReflectionMethod(ChatHistory::class, $method))->getAttributes(Route::class)[0] ?? null;
        return $attr?->getArguments()[1] ?? null;
    };
    $out['routes'] = ['say' => $route('say'), 'reply' => $route('reply'), 'lines' => $route('lines')];

    // == The rail and the panel ==
    $page = static function (int $who, array $query) use ($request, $seams): string {
        $r = $request(Method::Get, '/chat/', $query);
        return (new CommunityPages($seams($who, $r)))->index($r)->body;
    };
    $rail = static function (string $html): array {
        preg_match_all('/<a class="cx-row([^"]*)" href="\/chat\/\?c=(group-\d+)" data-cx-open="chan:group-\d+" data-cx-group="\d+"([^>]*)>.*?<span class="cx-label">([^<]*)<\/span><small class="cx-note">([^<]*)<\/small>/s', $html, $m, PREG_SET_ORDER);
        return array_map(static fn (array $x): array => ['key' => $x[2], 'name' => $x[4], 'note' => $x[5], 'muted' => str_contains($x[1], 'is-muted') && str_contains($x[3], 'data-cx-muted'), 'current' => str_contains($x[3], 'aria-current')], $m);
    };
    $adaHome = $page(ADA, []);
    $out['adaRail'] = $rail($adaHome);
    $out['adaGroupsTitle'] = str_contains($adaHome, '<h2 class="cx-sec-title" id="cx-sec-groups">Groups</h2>');
    $out['adaHomeShows'] = preg_match('/data-chan="([^"]+)"/', $adaHome, $m) === 1 ? $m[1] : null;
    $adaZebra = $page(ADA, ['c' => "group-{$zebra}"]);
    $out['adaZebra'] = [
        'chan' => preg_match('/data-chan="([^"]+)"/', $adaZebra, $m) === 1 ? $m[1] : null,
        'note' => preg_match('/<small class="cx-note" data-cx-head-note>([^<]*)</', $adaZebra, $m) === 1 ? $m[1] : null,
        'line' => str_contains($adaZebra, 'zebra secret words'),
        'hint' => str_contains($adaZebra, 'Only its members read it.'),
        'rail' => $rail($adaZebra),
        'globalCurrent' => preg_match('/data-cx-open="chan:global" aria-current="true"/', $adaZebra) === 1,
    ];
    $cyHome = $page(CY, []);
    $cyZebra = $page(CY, ['c' => "group-{$zebra}"]);
    $out['cy'] = [
        'rail' => $rail($cyHome),
        'groupsTitle' => str_contains($cyHome, 'id="cx-sec-groups"'),
        'asked' => preg_match('/data-chan="([^"]+)"/', $cyZebra, $m) === 1 ? $m[1] : null,
        'leak' => str_contains($cyZebra, 'zebra secret words') || str_contains($cyZebra, 'Zebra Club'),
    ];
    $out['groupChats'] = ['ada' => (new ChatHistory($seams(ADA, $request(Method::Get, '/'))))->groupChats(ADA), 'cy' => (new ChatHistory($seams(CY, $request(Method::Get, '/'))))->groupChats(CY)];

    // == Reading: members only ==
    $read = static function (int $who, string $key) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, "/groddle/v1/chat/channels/{$key}", ['limit' => '10']);
        return $answer(static fn (): Response => (new ChatHistory($seams($who, $r)))->lines($r, $key));
    };
    $adaRead = $read(ADA, "group-{$zebra}");
    $cyRead = $read(CY, "group-{$zebra}");
    $out['read'] = ['ada' => [$adaRead['status'], array_map(static fn (array $l): string => $l['text'], $adaRead['body']['lines'] ?? [])], 'cy' => [$cyRead['status'], $cyRead['code'] ?? null]];

    // == Writing: a member's line goes to the server as group:<id>; anyone else's is refused here ==
    $say = static function (int $who, string $key, string $text) use ($request, $seams, $answer): array {
        $r = $request(Method::Post, "/groddle/v1/chat/channels/{$key}", [], ['text' => $text]);
        return $answer(static fn (): Response => (new ChatHistory($seams($who, $r)))->say($r, $key));
    };
    $sent = $say(ADA, "group-{$zebra}", "  hi   zebras ");
    $out['adaSay'] = ['status' => $sent['status'], 'line' => $sent['body']['line']['text'] ?? null, 'calls' => $calls()];
    $server = new Fake(['*' => ['status' => 'sent', 'line' => ['lid' => 2002, 'id' => CY, 'name' => 'Zz Cy', 'text' => 'let me in', 'at' => $ms, 'web' => true]]]);
    $refused = $say(CY, "group-{$zebra}", 'let me in');
    $out['cySay'] = ['status' => $refused['status'], 'code' => $refused['code'] ?? null, 'calls' => count($server->sent())];
    $server = new Fake(['*' => ['status' => 'sent', 'line' => ['lid' => 2003, 'id' => CY, 'name' => 'Zz Cy', 'text' => 'hi all', 'at' => $ms, 'web' => true]]]);
    $global = $say(CY, 'global', 'hi all');
    $out['cyGlobal'] = ['status' => $global['status'], 'channel' => $calls()[0]['body']['channel'] ?? null, 'groups' => array_key_exists('groups', $calls()[0]['body'] ?? []) ? 'sent' : 'none'];
    $out['apple'] = $apple;
    $out['zebra'] = $zebra;
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
