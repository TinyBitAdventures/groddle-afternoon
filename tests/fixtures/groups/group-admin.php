<?php
/**
 * Runs the site repo's group administration (groupadmin, 2026-12-10) against a throwaway MariaDB database
 * and prints what happened as JSON (tests/group-admin.test.js):
 * - the root fix: a group with no administrator stored (its founder left before leave() promoted anyone)
 *   has its heir written as administrator once (Groups::membersOf), so naming an officer never moves the
 *   administrator, whether or not the group was read first;
 * - the hand-over: PUT groddle/v1/groups/{id}/members/{uid} {role: "admin"} from the administrator makes
 *   that member the administrator and the caller an officer, one administrator after; everyone else refused;
 * - a leaving administrator still promotes the longest-standing officer;
 * - the website's Manage page (GroupPages, /chat/groups/<id>/): who sees it, what the administrator and a
 *   member are offered, the questions before a hand-over and a leave, and its form posts; the group chat's
 *   Manage link (CommunityPages).
 * The database (test_groddle_groupadmin_<hex>) is made here and dropped at the end. The players are
 * made-up fixtures.
 *
 *   php tests/fixtures/groups/group-admin.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
// A made-up secret, so the site signs its realtime calls; a fake answers them (nothing leaves the process).
define('GRODDLE_REALTIME_SECRET', 'group-admin-test-secret-group-admin-test-secret');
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
use Groddle\Minn\CommunityPages;
use Groddle\Minn\GroupPages;
use Groddle\Minn\Groups;
use Minn\Auth\Capabilities;
use Minn\Auth\Nonce;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\Http\Route;
use Minn\Http\RouteMiss;
use Minn\RestError;

const PREFIX = 'wp_';
const ADA = 960;   // founds Sunday Club: its administrator
const BEA = 961;   // a member
const CY = 962;    // founded the older groups, then left
const DI = 963;    // a member
const EVE = 964;   // in none of the groups

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_groupadmin_' . bin2hex(random_bytes(4));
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

    $names = [ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy', DI => 'Zz Di', EVE => 'Zz Eve'];
    foreach ($names as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
    }

    $groups = $db->table(Groups::TABLE);
    $members = $db->table(Groups::MEMBERS);
    /** A group: [user => role] in joining order (no 'admin' among them: an older group left without one). */
    $group = static function (string $gname, int $by, array $join, string $mode = 'public') use ($db, $groups, $members, $at, $now): int {
        $db->execute("INSERT INTO {$groups} (name, name_key, description, mode, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)", [$gname, strtolower($gname), 'The first words.', $mode, $by, $at($now - 9000)]);
        $id = $db->insertId();
        $i = 0;
        foreach ($join as $who => $role) {
            $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)", [$id, $who, $role, $at($now - 8000 + $i++ * 100)]);
        }
        return $id;
    };
    $roles = static fn (int $gid): array => array_map(static fn (array $r): array => [(int) $r['user_id'], $r['role']], $db->rows("SELECT user_id, role FROM {$members} WHERE group_id = ? ORDER BY user_id", [$gid]));
    $admins = static fn (int $gid): int => (int) $db->value("SELECT COUNT(*) FROM {$members} WHERE group_id = ? AND role = 'admin'", [$gid]);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array $query = [], array $body = [], array $form = []): Request => new Request($method, $path, $query, [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test', $form);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as), (new Fake(['*' => ['status' => 'ok']]))->http());
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $set = static function (int $as, int $gid, int $uid, array $body) use ($request, $seams, $answer): array {
        $r = $request(Method::Put, "/groddle/v1/groups/{$gid}/members/{$uid}", [], $body);
        return $answer(static fn (): Response => (new Groups($seams($as, $r)))->setMember($r, (string) $gid, (string) $uid));
    };
    $edit = static function (int $as, int $gid, array $body) use ($request, $seams, $answer): array {
        $r = $request(Method::Put, "/groddle/v1/groups/{$gid}", [], $body);
        return $answer(static fn (): Response => (new Groups($seams($as, $r)))->edit($r, (string) $gid));
    };
    $leave = static function (int $as, int $gid) use ($request, $seams, $answer): array {
        $r = $request(Method::Delete, "/groddle/v1/groups/{$gid}/members");
        return $answer(static fn (): Response => (new Groups($seams($as, $r)))->leave($r, (string) $gid));
    };
    $mine = static function (int $as) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, '/groddle/v1/groups');
        return $answer(static fn (): Response => (new Groups($seams($as, $r)))->mine($r));
    };

    // == The root fix: an older group with no administrator stored ==
    // Cy founded it and left before leave() promoted anyone; Bea joined first, Di after.
    $older = $group('Older Club', CY, [BEA => 'member', DI => 'member']);
    $out['root'] = ['before' => $roles($older)];
    // The administrator Bea is worked out as (the earliest joined) names Di an officer, no read first.
    $named = $set(BEA, $older, DI, ['role' => 'officer']);
    $out['root']['named'] = ['status' => $named['status'], 'people' => array_map(static fn (array $p): array => [$p['id'], $p['role']], $named['body']['people'] ?? []), 'rows' => $roles($older)];
    $out['root']['afterRead'] = array_map(static fn (array $m): array => [$m['id'], $m['role']], Groups::membersOf($db, $older));
    $out['root']['admins'] = $admins($older);
    // A second older group, read first: the heir is written once, and reading again changes nothing.
    $older2 = $group('Older Two', CY, [BEA => 'member', DI => 'member']);
    Groups::membersOf($db, $older2);
    $first = $roles($older2);
    Groups::membersOf($db, $older2);
    Groups::memberOf($db, $older2, DI);
    $out['root']['readTwice'] = ['first' => $first, 'again' => $roles($older2), 'admins' => $admins($older2)];
    // An older group whose longest member is an officer: the officer is written (group.js get_promote_candidate).
    $older3 = $group('Older Three', CY, [BEA => 'member', DI => 'officer']);
    $out['root']['officerHeir'] = array_map(static fn (array $m): array => [$m['id'], $m['role']], Groups::membersOf($db, $older3));
    $out['root']['officerHeirRows'] = $roles($older3);
    // The bug as it happened: the worked-out administrator names an officer, and the role stays.
    $set(DI, $older3, BEA, ['role' => 'officer']);
    $out['root']['officerHeirAfter'] = $roles($older3);

    // == The hand-over ==
    $club = $group('Sunday Club', ADA, [ADA => 'admin', BEA => 'member', DI => 'officer']);
    $out['handover'] = [
        'route' => (static function (): array {
            $attr = (new ReflectionMethod(Groups::class, 'setMember'))->getAttributes(Route::class)[0] ?? null;
            $args = $attr?->getArguments() ?? [];
            return ['method' => ($args[0] ?? null)?->value, 'path' => $args[1] ?? null, 'access' => isset($args['policy']) ? $args['policy']->access->name : null];
        })(),
        'member' => $set(BEA, $club, DI, ['role' => 'admin']),
        'officer' => $set(DI, $club, BEA, ['role' => 'admin']),
        'self' => $set(ADA, $club, ADA, ['role' => 'admin']),
        'outsider' => $set(ADA, $club, EVE, ['role' => 'admin']),
        'withDecorate' => $set(ADA, $club, BEA, ['role' => 'admin', 'decorate' => true]),
        'unchanged' => $roles($club),
    ];
    $handed = $set(ADA, $club, BEA, ['role' => 'admin']);
    $out['handover']['ok'] = ['status' => $handed['status'], 'handedOver' => $handed['body']['handedOver'] ?? null, 'people' => array_map(static fn (array $p): array => [$p['id'], $p['role']], $handed['body']['people'] ?? []), 'rows' => $roles($club), 'admins' => $admins($club)];
    $out['handover']['adaEdits'] = $edit(ADA, $club, ['description' => 'Ada tries'])['status'];
    $out['handover']['beaEdits'] = $edit(BEA, $club, ['description' => 'Bea runs it'])['status'];
    $out['handover']['adaAgain'] = $set(ADA, $club, BEA, ['role' => 'admin'])['code'] ?? null;
    $card = static fn (array $a, int $gid): ?array => array_values(array_filter($a['body']['groups'] ?? [], static fn (array $g): bool => $g['id'] === $gid))[0] ?? null;
    $out['handover']['lists'] = ['ada' => $card($mine(ADA), $club)['role'] ?? null, 'bea' => $card($mine(BEA), $club)['role'] ?? null, 'beaHeir' => $card($mine(BEA), $club)['heir'] ?? null];
    // Leaving still promotes the longest-standing officer: Bea goes, Ada (joined first, an officer now) takes over.
    $gone = $leave(BEA, $club);
    $out['handover']['leave'] = ['promoted' => $gone['body']['promoted'] ?? null, 'rows' => $roles($club)];

    // == The website's Manage page ==
    $nonce = static fn (int $as): string => Nonce::create($as, 'token-' . $as);
    $page = static function (int $as, int $gid, array $query = []) use ($request, $seams): array {
        $r = $request(Method::Get, "/chat/groups/{$gid}/", $query);
        try {
            $resp = (new GroupPages($seams($as, $r)))->manage($r, (string) $gid);
            return ['status' => $resp->status, 'html' => $resp->body];
        } catch (RouteMiss) {
            return ['status' => 404, 'html' => ''];
        }
    };
    $post = static function (int $as, string $path, array $form, Closure $run) use ($request, $seams): array {
        $r = $request(Method::Post, $path, [], [], $form);
        try {
            $resp = $run(new GroupPages($seams($as, $r)), $r);
            return ['status' => $resp->status, 'location' => $resp->headers['Location'] ?? ($resp->headers['location'] ?? null), 'html' => $resp->status === 303 ? '' : $resp->body];
        } catch (RouteMiss) {
            return ['status' => 404];
        }
    };
    $pane = static fn (string $html): string => substr($html, (int) strpos($html, 'data-cx-pane'), max(0, (int) strrpos($html, '</main>') - (int) strpos($html, 'data-cx-pane')));
    $pick = static function (string $html): array {
        $p = [];
        preg_match_all('/data-gm-person="(\d+)".*?data-role="(\w+)".*?<\/li>/s', $html, $m, PREG_SET_ORDER);
        foreach ($m as $row) {
            preg_match_all('/<button class="cx-chip" type="submit">([^<]+)<\/button>|data-gm-ask="admin"[^>]*data-gm-confirm="([^"]+)">([^<]+)</', $row[0], $b, PREG_SET_ORDER);
            $p[] = ['id' => (int) $row[1], 'role' => $row[2], 'acts' => array_map(static fn (array $x): string => $x[1] !== '' ? $x[1] : $x[3] . ' | ' . html_entity_decode($x[2], ENT_QUOTES), $b)];
        }
        return $p;
    };
    $web = $group('Web Club', ADA, [ADA => 'admin', BEA => 'member', DI => 'officer'], 'private');
    $adaView = $page(ADA, $web);
    $beaView = $page(BEA, $web);
    $out['web'] = [
        'routes' => array_values(array_map(static function (ReflectionMethod $m): array {
            $args = $m->getAttributes(Route::class)[0]->getArguments();
            return [$args[0]->value, $args[1]];
        }, array_filter((new ReflectionClass(GroupPages::class))->getMethods(), static fn (ReflectionMethod $m): bool => $m->getAttributes(Route::class) !== []))),
        'signedOut' => (static function () use ($page, $web, $pane): array {
            $v = $page(0, $web);
            return ['status' => $v['status'], 'words' => str_contains($pane($v['html']), 'Sign in to see groups and manage yours.'), 'leak' => str_contains($v['html'], 'Web Club')];
        })(),
        'outsider' => $page(EVE, $web)['status'],
        'missing' => $page(ADA, 999999)['status'],
        'admin' => [
            'status' => $adaView['status'],
            'people' => $pick($adaView['html']),
            'edit' => str_contains($adaView['html'], 'data-gm-edit') && str_contains($adaView['html'], 'value="Web Club"'),
            'officerLine' => preg_match('/data-gm-officer-line="">([^<]+)</', $adaView['html'], $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null,
            'leave' => preg_match('/data-gm-ask="leave" data-gm-confirm="([^"]+)"/', $adaView['html'], $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null,
            'note' => preg_match('/<small class="cx-note" data-cx-head-note>([^<]*)</', $adaView['html'], $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null,
            'chat' => str_contains($adaView['html'], 'href="/chat/?c=group-' . $web . '"'),
            'railMarked' => preg_match('/data-cx-group="' . $web . '" aria-current="true"/', $adaView['html']) === 1,
            'active' => preg_match('/data-cx-active="([^"]*)"/', $adaView['html'], $am) === 1 ? $am[1] : '',
            'noindex' => str_contains($adaView['html'], '<meta name="robots" content="noindex" />'),
            'script' => str_contains($adaView['html'], 'community.js?v=' . CommunityPages::ASSET_KEY),
        ],
        'member' => [
            'status' => $beaView['status'],
            'people' => $pick($beaView['html']),
            'edit' => str_contains($beaView['html'], 'data-gm-edit'),
            'officerLine' => str_contains($beaView['html'], 'data-gm-officer-line'),
            'leave' => preg_match('/data-gm-ask="leave" data-gm-confirm="([^"]+)"/', $beaView['html'], $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null,
        ],
    ];
    $asking = static fn (array $v): ?array => preg_match('/data-gm-asking=""><p id="cgroup-ask-text">([^<]+)<\/p><form class="cgroup-row" method="post" action="([^"]+)"/', $v['html'], $m) === 1 ? ['text' => html_entity_decode($m[1], ENT_QUOTES), 'action' => $m[2], 'confirm' => str_contains($v['html'], 'name="confirm" value="yes"')] : null;
    $out['web']['ask'] = [
        'adminHandOver' => $asking($page(ADA, $web, ['ask' => 'admin-' . BEA])),
        'adminSelf' => $asking($page(ADA, $web, ['ask' => 'admin-' . ADA])),
        'adminOutsider' => $asking($page(ADA, $web, ['ask' => 'admin-' . EVE])),
        'memberHandOver' => $asking($page(BEA, $web, ['ask' => 'admin-' . DI])),
        'adminLeave' => $asking($page(ADA, $web, ['ask' => 'leave'])),
        'memberLeave' => $asking($page(BEA, $web, ['ask' => 'leave'])),
    ];
    $base = "/chat/groups/{$web}/";
    $out['web']['posts'] = [
        'badNonce' => (static function () use ($post, $base, $web, $db, $groups): array {
            $p = $post(ADA, $base . 'edit/', ['_wpnonce' => 'nope', 'name' => 'Web Club', 'description' => 'Bad nonce'], static fn (GroupPages $g, Request $r): Response => $g->edit($r, (string) $web));
            return ['status' => $p['status'], 'said' => preg_match('/data-tone="bad">([^<]+)</', $p['html'], $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null, 'row' => $db->value("SELECT description FROM {$groups} WHERE id = ?", [$web])];
        })(),
        'edit' => (static function () use ($post, $base, $web, $db, $groups, $nonce): array {
            $p = $post(ADA, $base . 'edit/', ['_wpnonce' => $nonce(ADA), 'name' => 'Web  Club', 'description' => 'Made on the website'], static fn (GroupPages $g, Request $r): Response => $g->edit($r, (string) $web));
            return ['status' => $p['status'], 'location' => $p['location'], 'row' => $db->row("SELECT name, description FROM {$groups} WHERE id = ?", [$web])];
        })(),
        'memberEdits' => (static function () use ($post, $base, $web, $nonce): array {
            $p = $post(BEA, $base . 'edit/', ['_wpnonce' => $nonce(BEA), 'name' => 'Bea Club', 'description' => 'x'], static fn (GroupPages $g, Request $r): Response => $g->edit($r, (string) $web));
            return ['status' => $p['status'], 'said' => preg_match('/data-tone="bad">([^<]+)</', $p['html'] ?? '', $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null];
        })(),
        'officer' => $post(ADA, $base . 'members/' . BEA . '/', ['_wpnonce' => $nonce(ADA), 'role' => 'officer'], static fn (GroupPages $g, Request $r): Response => $g->member($r, (string) $web, (string) BEA)),
        'officerRows' => $roles($web),
        'unofficer' => $post(ADA, $base . 'members/' . BEA . '/', ['_wpnonce' => $nonce(ADA), 'role' => 'member'], static fn (GroupPages $g, Request $r): Response => $g->member($r, (string) $web, (string) BEA)),
        'unasked' => $post(ADA, $base . 'members/' . BEA . '/', ['_wpnonce' => $nonce(ADA), 'role' => 'admin'], static fn (GroupPages $g, Request $r): Response => $g->member($r, (string) $web, (string) BEA)),
        'unaskedRows' => $roles($web),
    ];
    $out['web']['saidOfficer'] = preg_match('/class="csupport-said cgroup-said" role="status">([^<]+)</', $page(ADA, $web, ['said' => 'officer-' . BEA])['html'], $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null;
    $h = $post(ADA, $base . 'members/' . BEA . '/', ['_wpnonce' => $nonce(ADA), 'role' => 'admin', 'confirm' => 'yes'], static fn (GroupPages $g, Request $r): Response => $g->member($r, (string) $web, (string) BEA));
    $out['web']['handedOver'] = ['status' => $h['status'], 'location' => $h['location'], 'rows' => $roles($web), 'said' => preg_match('/class="csupport-said cgroup-said" role="status">([^<]+)</', $page(ADA, $web, ['said' => 'admin-' . BEA])['html'], $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null];
    $out['web']['adaAfter'] = ['edit' => str_contains($page(ADA, $web)['html'], 'data-gm-edit'), 'people' => $pick($page(ADA, $web)['html'])];
    $out['web']['leaveUnasked'] = $post(DI, $base . 'leave/', ['_wpnonce' => $nonce(DI)], static fn (GroupPages $g, Request $r): Response => $g->leave($r, (string) $web));
    $l = $post(DI, $base . 'leave/', ['_wpnonce' => $nonce(DI), 'confirm' => 'yes'], static fn (GroupPages $g, Request $r): Response => $g->leave($r, (string) $web));
    $out['web']['left'] = ['status' => $l['status'], 'location' => $l['location'], 'rows' => $roles($web), 'page' => $page(DI, $web)['status']];

    // == The group's chat on /chat/ has Manage beside Who's around ==
    $chat = static function (int $as, string $key) use ($request, $seams): string {
        $r = $request(Method::Get, '/chat/', ['c' => $key]);
        return (new CommunityPages($seams($as, $r)))->index($r)->body;
    };
    $out['chatManage'] = [
        'group' => preg_match('/<a class="cx-chip" href="(\/chat\/groups\/\d+\/)" data-cx-manage>Manage<\/a>/', $chat(ADA, 'group-' . $web), $m) === 1 ? $m[1] : null,
        'global' => str_contains($chat(ADA, 'global'), 'data-cx-manage'),
    ];
    $out['web']['id'] = $web;
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
