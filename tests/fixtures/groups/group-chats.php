<?php
/**
 * Runs the site repo's group invitations and kept chats (groddle-afternoon-site src/Groups.php
 * inviteSomeone and keepChats, Austin 2026-12-02) against a throwaway MariaDB database and prints
 * what happened as JSON (tests/group-chats-site.test.js): an invitation is told to the realtime
 * server (a fake answers the signed group_invite call); the chats a character keeps open are stored
 * per character, checked, and carried in every answer. The database (test_groddle_groupchats_<hex>)
 * is made here and dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/groups/group-chats.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
// A made-up secret, so the site signs its realtime calls; a fake answers them (nothing leaves the process).
define('GRODDLE_REALTIME_SECRET', 'group-chats-test-secret-group-chats-test-secret');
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
const ADA = 930;   // makes the group
const BEA = 931;   // invited to it
const CY = 932;    // not in it
const DI = 933;    // unused

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_groupchats_' . bin2hex(random_bytes(4));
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
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
    }

    $groups = $db->table(Groups::TABLE);
    $members = $db->table(Groups::MEMBERS);
    $db->execute("INSERT INTO {$groups} (name, name_key, description, mode, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)", ['Zebra Club', 'zebra club', '', 'private', ADA, $at($now - 5000)]);
    $gid = $db->insertId();
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$gid, ADA, $at($now - 5000)]);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array|string $body = []): Request => new Request($method, $path, [], [], [], $body === [] ? '' : (is_string($body) ? $body : json_encode($body)), true, 'groddle.test');
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $server = new Fake(['*' => ['status' => 'ok']]);
    $as = static function (int $who, Method $method, string $path, array|string $body = []) use ($db, $site, $caps, $request, &$server): array {
        $r = $request($method, $path, $body);
        return [$r, new Groups(new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'token-' . $who), $server->http()))];
    };
    $mine = static function (int $who) use ($as, $answer): array {
        [$r, $g] = $as($who, Method::Get, '/groddle/v1/groups');
        return $answer(static fn (): Response => $g->mine($r));
    };
    $keep = static function (int $who, array|string $body) use ($as, $answer): array {
        [$r, $g] = $as($who, Method::Put, '/groddle/v1/groups/chats', $body);
        return $answer(static fn (): Response => $g->keepChats($r));
    };
    $calls = static fn (): array => array_map(static fn ($o): array => ['url' => $o->url, 'body' => json_decode((string) $o->body, true), 'signed' => preg_grep('/^X-Groddle-Service: \d+\.[0-9a-f]{16}\./', $o->headers) !== []], $server->sent());

    // == The route: PUT groddle/v1/groups/chats, signed in ==
    $attr = (new ReflectionMethod(Groups::class, 'keepChats'))->getAttributes(Route::class)[0] ?? null;
    $args = $attr?->getArguments() ?? [];
    $out['route'] = ['method' => ($args[0] ?? null)?->value, 'path' => $args[1] ?? null, 'access' => isset($args['policy']) ? $args['policy']->access->name : null];

    // == An invitation is told to the realtime server, signed ==
    [$r, $g] = $as(ADA, Method::Post, "/groddle/v1/groups/{$gid}/invites", ['id' => BEA]);
    $invited = $answer(static fn (): Response => $g->inviteSomeone($r, (string) $gid));
    $out['invite'] = ['status' => $invited['status'], 'calls' => $calls(), 'beaInvites' => array_map(static fn (array $i): array => [$i['id'], $i['name'], $i['invitedBy']['name']], $mine(BEA)['body']['invites'] ?? [])];
    // Refused invitations (already invited) call nobody.
    [$r, $g] = $as(ADA, Method::Post, "/groddle/v1/groups/{$gid}/invites", ['id' => BEA]);
    $again = $answer(static fn (): Response => $g->inviteSomeone($r, (string) $gid));
    $out['inviteAgain'] = ['status' => $again['status'], 'calls' => count($calls())];
    // The server not answering: the invitation is kept all the same.
    $server = new Fake([]);
    [$r, $g] = $as(ADA, Method::Post, "/groddle/v1/groups/{$gid}/invites", ['id' => CY]);
    $offline = $answer(static fn (): Response => $g->inviteSomeone($r, (string) $gid));
    $out['inviteOffline'] = ['status' => $offline['status'], 'tried' => count($server->sent()), 'cyInvites' => count($mine(CY)['body']['invites'] ?? [])];

    // == The chats a character keeps open ==
    $out['chatsBefore'] = array_key_exists('chats', $mine(BEA)['body'] ?? []) ? $mine(BEA)['body']['chats'] : 'missing';
    $out['keep'] = $keep(BEA, ['channels' => ['help', 'bogus', 'trade', 'help', 7], 'muted' => ['group:12', 'help', 'nope', 'group:0', 'group:12'], 'closed' => [12, '13', -1, 0, 'x', 12]]);
    $out['chatsAfter'] = $mine(BEA)['body']['chats'] ?? null;
    $out['adaChats'] = $mine(ADA)['body']['chats'] ?? 'none';
    $out['cleared'] = $keep(BEA, []);
    $out['bad'] = $keep(BEA, ['channels' => 'help']);
    $out['afterBad'] = $mine(BEA)['body']['chats'] ?? null;
    $many = [];
    for ($i = 1; $i <= 80; $i++) {
        $many[] = $i;
    }
    $out['manyClosed'] = count($keep(BEA, ['closed' => $many])['body']['chats']['closed'] ?? []);
    // calls1203: quiet group chats (a first list's groups: joined, out of sight until a line comes); none also closed.
    $out['quiet'] = $keep(BEA, ['closed' => [12], 'quiet' => [14, '15', 12, 0, 'x', 14]])['body']['chats'] ?? null;
    $out['badQuiet'] = $keep(BEA, ['quiet' => 14]);
    $out['cache'] = (function () use ($as): ?string {
        [$r, $g] = $as(BEA, Method::Put, '/groddle/v1/groups/chats', ['channels' => ['global']]);
        return $g->keepChats($r)->headers['Cache-Control'] ?? null;
    })();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
