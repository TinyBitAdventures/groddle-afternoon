<?php
/**
 * Runs the site repo's group edit route (groddle-afternoon-site src/Groups.php edit, #698,
 * group.js:494-499 admin_edit) against a throwaway MariaDB database and prints what happened as
 * JSON (tests/group-edit.test.js): the administrator changes the description; a member, a player
 * outside the group and one who cannot see a private group are refused; too long is refused; bad
 * words become a grawlix; the administrator renames the group with a new group's name rules
 * (G1300) and the realtime server is told (a fake answers the signed group_rename call); the
 * administrator worked out after the first one leaves may edit. The database (test_groddle_groupedit_<hex>) is made here and dropped at
 * the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/groups/group-edit.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
// A made-up secret, so the site signs its realtime calls; a fake answers them (nothing leaves the process).
define('GRODDLE_REALTIME_SECRET', 'group-edit-test-secret-group-edit-test-secret');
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
const ADA = 920;   // makes the group: its administrator
const BEA = 921;   // a member, joined next
const CY = 922;    // not in it
const DI = 923;    // joins last

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_groupedit_' . bin2hex(random_bytes(4));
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

    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy', DI => 'Zz Di'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
    }

    // == Two made-up groups: a public one Ada made (Bea and Di in it), a private one Bea made ==
    $groups = $db->table(Groups::TABLE);
    $members = $db->table(Groups::MEMBERS);
    $group = static function (string $gname, string $mode, int $by, array $join) use ($db, $groups, $members, $at, $now): int {
        $db->execute("INSERT INTO {$groups} (name, name_key, description, mode, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)", [$gname, strtolower($gname), 'The first words.', $mode, $by, $at($now - 5000)]);
        $id = $db->insertId();
        $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$id, $by, $at($now - 5000)]);
        foreach ($join as $i => $who) {
            $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", [$id, $who, $at($now - 4000 + $i * 100)]);
        }
        return $id;
    };
    $pub = $group('Sunday Club', 'public', ADA, [BEA, DI]);
    $priv = $group('Quiet Ones', 'private', BEA, [DI]);
    $row = static fn (int $id): ?array => $db->row("SELECT name, description, mode FROM {$groups} WHERE id = ?", [$id]);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array $body = []): Request => new Request($method, $path, [], [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage(), 'data' => $e->extra];
        }
    };
    $server = new Fake(['*' => ['status' => 'ok']]);
    $edit = static function (int $as, int $gid, array $body) use ($db, $site, $caps, $request, $answer, &$server): array {
        $r = $request(Method::Put, "/groddle/v1/groups/{$gid}", $body);
        $g = new Groups(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as), $server->http()));
        return $answer(static fn (): Response => $g->edit($r, (string) $gid));
    };
    $show = static function (int $as, int $gid) use ($db, $site, $caps, $request, $answer): array {
        $r = $request(Method::Get, "/groddle/v1/groups/{$gid}");
        $g = new Groups(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as)));
        return $answer(static fn (): Response => $g->show($r, (string) $gid));
    };

    // == The route: PUT groddle/v1/groups/{id}, signed in ==
    $attr = (new ReflectionMethod(Groups::class, 'edit'))->getAttributes(Route::class)[0] ?? null;
    $args = $attr?->getArguments() ?? [];
    $out['route'] = ['method' => ($args[0] ?? null)?->value, 'path' => $args[1] ?? null, 'access' => isset($args['policy']) ? $args['policy']->access->name : null];

    // == The administrator changes the description; the answer is show()'s ==
    $text = 'Come work on quests that you need multiple people around for!';
    $ok = $edit(ADA, $pub, ['description' => $text]);
    $out['admin'] = ['status' => $ok['status'], 'body' => $ok['body'] ?? null, 'row' => $row($pub), 'show' => $show(BEA, $pub)['body'] ?? null];

    // == Anyone else is refused, and nothing changes ==
    $out['member'] = $edit(BEA, $pub, ['description' => 'Bea was here']);
    $out['outsider'] = $edit(CY, $pub, ['description' => 'Cy was here']);
    $out['privateOutsider'] = $edit(CY, $priv, ['description' => 'Cy was here']);
    $out['privateMember'] = $edit(DI, $priv, ['description' => 'Di was here']);
    $out['missing'] = $edit(ADA, 999999, ['description' => 'Nowhere']);
    $out['afterRefusals'] = ['pub' => $row($pub), 'priv' => $row($priv)];

    // == The description check: 300 characters, bad words a grawlix, an empty one allowed ==
    $out['tooLong'] = $edit(ADA, $pub, ['description' => str_repeat('a', Groups::DESCRIPTION_MAX + 1)]);
    $out['tooLongRow'] = $row($pub);
    $out['atMax'] = $edit(ADA, $pub, ['description' => str_repeat('b', Groups::DESCRIPTION_MAX)])['status'];
    $out['atMaxLength'] = mb_strlen((string) $row($pub)['description']);
    $out['grawlix'] = ($edit(ADA, $pub, ['description' => "Quests and   shit\nall night"])['body']['description'] ?? null);
    $out['empty'] = [$edit(ADA, $pub, ['description' => ''])['status'], $row($pub)['description']];

    // == Nothing to change is refused ==
    $out['nothing'] = $edit(ADA, $pub, []);
    $out['sameName'] = $edit(ADA, $pub, ['name' => 'Sunday Club']);

    // == The administrator renames the group (G1300): the rules of a new group's name ==
    $calls = static fn (): array => array_map(static fn ($o): array => ['url' => $o->url, 'body' => json_decode((string) $o->body, true), 'signed' => preg_grep('/^X-Groddle-Service: \d+\.[0-9a-f]{16}\./', $o->headers) !== []], $server->sent());
    $out['callsBefore'] = count($calls());
    $renamed = $edit(ADA, $pub, ['name' => '  Sunday   Questers ', 'description' => $text]);
    $out['renamed'] = ['status' => $renamed['status'], 'body' => $renamed['body'] ?? null, 'row' => $row($pub), 'key' => $db->value("SELECT name_key FROM {$groups} WHERE id = ?", [$pub]), 'show' => $show(DI, $pub)['body'] ?? null, 'calls' => $calls()];
    $out['caseOnly'] = $edit(ADA, $pub, ['name' => 'Sunday questers']);
    $out['caseOnlyRow'] = $row($pub)['name'];
    $out['taken'] = $edit(ADA, $pub, ['name' => 'QUIET ONES', 'description' => 'Not kept']);
    $out['bad'] = [];
    foreach (['ab', '-Sunday', str_repeat('a', 33), 'Sunday!', ['x'], 'Shit Club'] as $i => $bad) {
        $out['bad'][] = $edit(ADA, $pub, ['name' => $bad]);
    }
    $out['memberRename'] = $edit(BEA, $pub, ['name' => 'Bea Club']);
    $out['afterNameRefusals'] = ['row' => $row($pub), 'calls' => count($calls())];
    // The server not answering: the name is kept all the same.
    $server = new Fake([]);
    $offline = $edit(ADA, $pub, ['name' => 'Sunday Club']);
    $out['offline'] = ['status' => $offline['status'], 'row' => $row($pub)['name'], 'tried' => count($server->sent())];

    // == The administrator leaves: the member who joined first takes over (group.js:826-884) and may edit ==
    $db->execute("DELETE FROM {$members} WHERE group_id = ? AND user_id = ?", [$pub, ADA]);
    $out['succession'] = [
        'bea' => $edit(BEA, $pub, ['description' => 'Bea runs it now'])['status'],
        'di' => $edit(DI, $pub, ['description' => 'Di tries'])['status'],
        'ada' => $edit(ADA, $pub, ['description' => 'Ada tries'])['status'],
        'row' => $row($pub)['description'],
    ];

    // == hallux #3: the administrator leaving promotes the longest-standing officer, else member ==
    $three = $group('Leavers Club', 'public', ADA, [BEA, DI]);
    $db->execute("UPDATE {$members} SET role = 'officer' WHERE group_id = ? AND user_id = ?", [$three, DI]);
    $mine = static function (int $as) use ($db, $site, $caps, $request, $answer): array {
        $r = $request(Method::Get, '/groddle/v1/groups');
        $g = new Groups(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as)));
        return $answer(static fn (): Response => $g->mine($r));
    };
    $leave = static function (int $as, int $gid) use ($db, $site, $caps, $request, $answer): array {
        $r = $request(Method::Delete, "/groddle/v1/groups/{$gid}/members");
        $g = new Groups(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as), (new Fake(['*' => ['status' => 'ok']]))->http()));
        return $answer(static fn (): Response => $g->leave($r, (string) $gid));
    };
    $card = static fn (array $a, int $gid): ?array => array_values(array_filter($a['body']['groups'] ?? [], static fn (array $g): bool => $g['id'] === $gid))[0] ?? null;
    $roles = static fn (int $gid): array => array_map(static fn (array $r): array => [(int) $r['user_id'], $r['role']], $db->rows("SELECT user_id, role FROM {$members} WHERE group_id = ? ORDER BY user_id", [$gid]));
    $out['heir'] = [
        'ada' => $card($mine(ADA), $three)['heir'] ?? null,
        'bea' => $card($mine(BEA), $three)['heir'] ?? 'none',
    ];
    $gone = $leave(ADA, $three);
    $out['heir']['leave'] = ['status' => $gone['status'], 'promoted' => $gone['body']['promoted'] ?? null, 'roles' => $roles($three)];
    // An officer leaving promotes nobody; the new administrator leaving promotes the member left.
    $out['heir']['next'] = $card($mine(DI), $three)['heir'] ?? null;
    $gone = $leave(DI, $three);
    $out['heir']['leave2'] = ['promoted' => $gone['body']['promoted'] ?? null, 'roles' => $roles($three)];
    // Read-time: a group left without an administrator (older code) shows its officer as one.
    $four = $group('Older Club', 'public', CY, [BEA, DI]);
    $db->execute("UPDATE {$members} SET role = 'officer' WHERE group_id = ? AND user_id = ?", [$four, DI]);
    $db->execute("DELETE FROM {$members} WHERE group_id = ? AND user_id = ?", [$four, CY]);
    $out['heir']['readTime'] = array_map(static fn (array $m): array => [$m['id'], $m['role']], Groups::membersOf($db, $four));

    // == hallux: the hall claim window's skills: who in the group is online and what they know ==
    $five = $group('Skill Club', 'public', ADA, [BEA, DI]);
    $save = static function (int $id, array $learned) use ($db, $at, $now): void {
        $state = json_encode(['systems' => ['skills' => ['learned' => $learned]]]);
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)', [$id, json_encode(['entries' => ['playerState' => $state]]), $at($now)]);
    };
    $save(ADA, ['botany_1']);
    $save(BEA, ['mining_1', 'mining_2']);
    $save(DI, ['refining_1']);
    $skills = static function (int $as, int $gid, Fake $server) use ($db, $site, $caps, $request, $answer): array {
        $r = $request(Method::Get, "/groddle/v1/groups/{$gid}/skills");
        $g = new Groups(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as), $server->http()));
        return $answer(static fn (): Response => $g->skills($r, (string) $gid));
    };
    $online = new Fake(['*' => ['players' => [['id' => BEA, 'name' => 'Zz Bea', 'street' => ''], ['id' => CY, 'name' => 'Zz Cy', 'street' => '']]]]);
    $out['skills'] = [
        'ada' => $skills(ADA, $five, $online)['body'] ?? null,
        'offline' => $skills(ADA, $five, new Fake([]))['body'] ?? null,
        'outsider' => $skills(CY, $five, $online)['status'],
    ];
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
