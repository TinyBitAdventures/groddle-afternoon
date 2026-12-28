<?php
/**
 * I461: the site's group edit route and Manage page (groddle-afternoon-site src/Groups.php edit, src/GroupPages.php
 * mode) against a throwaway MariaDB database, printed as JSON for tests/group-privacy-site.test.js: the administrator
 * makes a public group private and public again; what a player outside it, one invited and a member get from every way
 * in, before and after; the realtime server is told (a fake answers), and told again after it did not hear. The
 * database (test_groddle_groupmode_<hex>) is made here and dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/groups/group-mode.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
// A made-up secret, so the site signs its realtime calls; a fake answers them (nothing leaves the process).
define('GRODDLE_REALTIME_SECRET', 'group-mode-test-secret-group-mode-test-secret');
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
use Groddle\Minn\GroupPages;
use Groddle\Minn\Groups;
use Groddle\Minn\HallSocial;
use Groddle\Minn\LedgerHall;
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

$name = 'test_groddle_groupmode_' . bin2hex(random_bytes(4));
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

    $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, status, claimed_at, built_at) VALUES ('hc-1', '694', ?, ?, 'built', ?, ?)", [$pub, ADA, $at($now - 3000), $at($now - 2000)]);
    $caps = Capabilities::fromDb($db);
    $server = new Fake(['*' => ['status' => 'ok']]);
    $as = static function (int $who, Method $method, string $path, array $query, array $body, bool $form, Closure $run) use ($db, $site, $caps, &$server): array {
        $r = $form
            ? new Request($method, $path, $query, [], [], '', true, 'groddle.test', $body)
            : new Request($method, $path, $query, [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
        $seams = new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'token-' . $who), $server->http());
        try {
            $a = $run($seams, $r);
            return ['status' => $a->status, 'body' => json_decode($a->body, true), 'html' => $a->body, 'location' => $a->headers['Location'] ?? $a->headers['location'] ?? null];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        } catch (RouteMiss) {
            return ['status' => 404, 'code' => 'miss'];
        }
    };
    $rest = static fn (int $who, Method $m, string $path, Closure $run, array $body = [], array $query = []): array => array_diff_key($as($who, $m, '/groddle/v1/' . $path, $query, $body, false, $run), ['html' => 1, 'location' => 1]);
    $edit = static fn (int $who, array $body): array => $rest($who, Method::Put, "groups/{$pub}", static fn (Seams $s, Request $r): Response => (new Groups($s))->edit($r, (string) $pub), $body);
    $page = static fn (int $who, array $query = []): array => $as($who, Method::Get, "/chat/groups/{$pub}/", $query, [], false, static fn (Seams $s, Request $r): Response => (new GroupPages($s))->manage($r, (string) $pub));
    $post = static fn (int $who, array $form): array => array_diff_key($as($who, Method::Post, "/chat/groups/{$pub}/mode/", [], $form + ['_wpnonce' => Nonce::create($who, 'token-' . $who)], true, static fn (Seams $s, Request $r): Response => (new GroupPages($s))->mode($r, (string) $pub)), ['html' => 1, 'body' => 1]);
    $mine = static fn (int $who): array => $rest($who, Method::Get, 'groups', static fn (Seams $s, Request $r): Response => (new Groups($s))->mine($r));
    $mode = static fn (): string => (string) $db->value("SELECT mode FROM {$groups} WHERE id = ?", [$pub]);
    $calls = static function () use (&$server): array { return array_map(static fn ($o): array => ['call' => preg_match('/call=(\w+)/', $o->url, $m) === 1 ? $m[1] : '', 'body' => json_decode((string) $o->body, true)], $server->sent()); };
    // Every way a player meets the group: Find Groups (all, and by its name), its card, its web page, joining, its hall.
    $meets = static function (int $who) use ($rest, $page, $db, $pub, $now, $mine): array {
        $find = static fn (string $q): array => array_column($rest($who, Method::Get, 'groups/search', static fn (Seams $s, Request $r): Response => (new Groups($s))->search($r), [], ['q' => $q])['body']['groups'] ?? [], 'name');
        $show = $rest($who, Method::Get, "groups/{$pub}", static fn (Seams $s, Request $r): Response => (new Groups($s))->show($r, (string) $pub));
        return [
            'findAll' => $find(''), 'findName' => $find('sunday'),
            'show' => ['status' => $show['status'], 'name' => $show['body']['name'] ?? null, 'mode' => $show['body']['mode'] ?? null],
            'page' => $page($who)['status'],
            'hall' => HallSocial::view($db, $pub, $who, $now)['group']['name'],
            'invites' => array_column($mine($who)['body']['invites'] ?? [], 'name'),
        ];
    };
    $join = static fn (int $who): array => array_diff_key($rest($who, Method::Post, "groups/{$pub}/members", static fn (Seams $s, Request $r): Response => (new Groups($s))->join($r, (string) $pub)), ['body' => 1]);
    $members0 = $db->value("SELECT COUNT(*) FROM {$members} WHERE group_id = ?", [$pub]);
    // Di is invited (and not in it), Bea is a member, Cy is outside.
    $db->execute("DELETE FROM {$members} WHERE group_id = ? AND user_id = ?", [$pub, DI]);
    $db->execute('INSERT INTO ' . $db->table(Groups::INVITES) . ' (group_id, user_id, invited_by, invited_at) VALUES (?, ?, ?, ?)', [$pub, DI, ADA, $at($now - 100)]);

    $out['before'] = ['cy' => $meets(CY)];
    $out['refused'] = ['member' => $edit(BEA, ['mode' => 'private']), 'outsider' => $edit(CY, ['mode' => 'private']), 'bad' => $edit(ADA, ['mode' => 'secret']), 'list' => $edit(ADA, ['mode' => ['private']]), 'same' => $edit(ADA, ['mode' => 'public']), 'mode' => $mode(), 'calls' => count($calls())];
    $went = $edit(ADA, ['mode' => 'private']);
    $out['private'] = ['status' => $went['status'], 'mode' => $went['body']['mode'] ?? null, 'people' => count($went['body']['people'] ?? []), 'calls' => $calls()];
    $out['after'] = ['cy' => $meets(CY), 'cyJoins' => $join(CY), 'bea' => $meets(BEA), 'di' => $meets(DI)];
    $out['unconfirmed'] = $edit(ADA, ['mode' => 'public']) + ['mode' => $mode()];
    $out['diJoins'] = $join(DI)['status'];

    // The Manage page: what the administrator, a member and the question show; the form posts.
    $sec = static fn (string $html): ?string => preg_match('/<section class="cgroup-sec" aria-labelledby="cgroup-who".*?<\/section>/s', $html, $m) === 1 ? html_entity_decode(trim((string) preg_replace('/\s+/', ' ', strip_tags(str_replace('</', ' </', $m[0])))), ENT_QUOTES) : null;
    $askHtml = $page(ADA, ['ask' => 'public'])['html'];
    $out['web'] = [
        'admin' => $sec($page(ADA)['html']), 'member' => $sec($page(BEA)['html']),
        'ask' => preg_match('/id="cgroup-ask-text">([^<]+)</', $askHtml, $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null,
        // group-manage.js would take a data-gm-confirmed form without a role for Leave.
        'askTaken' => str_contains($askHtml, 'data-gm-confirmed'),
        'memberAsk' => str_contains($page(BEA, ['ask' => 'public'])['html'], 'cgroup-ask-text'),
        'unasked' => $post(ADA, ['mode' => 'public']), 'unaskedMode' => $mode(),
        'badNonce' => $post(ADA, ['mode' => 'public', 'confirm' => 'yes', '_wpnonce' => 'nope'])['status'],
        'memberPosts' => $post(BEA, ['mode' => 'public', 'confirm' => 'yes'])['status'], 'outsiderPosts' => $post(CY, ['mode' => 'public', 'confirm' => 'yes'])['status'],
        'heldMode' => $mode(),
        'yes' => $post(ADA, ['mode' => 'public', 'confirm' => 'yes']), 'yesMode' => $mode(),
        'adminPublic' => $sec($page(ADA)['html']),
        'back' => $post(ADA, ['mode' => 'private']), 'backMode' => $mode(), 'twice' => $post(ADA, ['mode' => 'private'])['location'],
        'said' => str_contains($page(ADA, ['said' => 'private'])['html'], GroupPages::COPY['nowPrivate']),
    ];
    $out['text'] = ['ask' => Groups::publicAsk('Sunday Club'), 'yes' => Groups::PUBLIC_YES, 'lines' => [Groups::privacyLine('private', 14, true), Groups::privacyLine('private', 1, false), Groups::privacyLine('public', 3, true), Groups::privacyLine('public', 3, false), Groups::privacyLine('request', 3, true), Groups::privacyLine('request', 3, false)]];

    // The realtime server is down as the group goes public and takes a new name: kept, and told again quietly later.
    $server = new Fake([]);
    $out['down'] = ['status' => $edit(ADA, ['mode' => 'public', 'confirm' => true, 'name' => 'Sunday Zebras'])['status'], 'mode' => $mode(), 'kept' => json_decode((string) $site->option(Groups::UNSENT_OPTION), true)['ids'] ?? null];
    $server = new Fake(['*' => ['status' => 'ok']]);
    $mine(CY);
    $out['down']['tooSoon'] = count($calls());
    $site->setOption(Groups::UNSENT_OPTION, json_encode(['at' => $now - 3600, 'ids' => [$pub, 999999]]));
    $mine(CY);
    $out['down']['again'] = $calls();
    $mine(CY);
    $out['down']['calls'] = count($calls());
    $out['down']['left'] = $site->option(Groups::UNSENT_OPTION);
    $out['group'] = $pub;

    // == I804: by request. Cy is outside, Bea a member, Di leaves to ask through the website ==
    $q = [];
    $req = $db->table(Groups::REQUESTS);
    $route = static fn (int $who, Method $m, string $tail, string $fn, array $args = []): array => $rest($who, $m, "groups/{$pub}/requests{$tail}", static fn (Seams $s, Request $r): Response => (new Groups($s))->{$fn}($r, (string) $pub, ...$args));
    $names = static function (int $who) use ($mine, $pub): ?array {
        foreach ($mine($who)['body']['groups'] ?? [] as $g) {
            if ($g['id'] === $pub) {
                return isset($g['requests']) ? array_column($g['requests'], 'name') : null;
            }
        }
        return null;
    };
    $server = new Fake(['*' => ['status' => 'ok']]);
    $m = $edit(ADA, ['mode' => 'request']);
    $q['mode'] = ['status' => $m['status'], 'mode' => $m['body']['mode'] ?? null];
    $q['modeCalls'] = $calls();
    $q['found'] = array_column($rest(CY, Method::Get, 'groups/search', static fn (Seams $s, Request $r): Response => (new Groups($s))->search($r), [], ['q' => 'zebras'])['body']['groups'] ?? [], 'mode');
    $q['show'] = $meets(CY)['show']['status'];
    $q['joins'] = $join(CY);
    $server = new Fake(['*' => ['status' => 'ok']]);
    $ask = static fn (int $who): array => $route($who, Method::Post, '', 'askToJoin');
    $q['ask'] = $ask(CY)['status'];
    $q['asking'] = $mine(CY)['body']['asking'] ?? null;
    $q['askAgain'] = $ask(CY)['status'];
    $q['askCalls'] = $calls();
    $q['adaSees'] = $names(ADA);
    $q['beaSees'] = $names(BEA);
    $db->execute("UPDATE {$members} SET role = 'officer' WHERE group_id = ? AND user_id = ?", [$pub, BEA]);
    $q['officerSees'] = $names(BEA);
    $db->execute("UPDATE {$members} SET role = 'member' WHERE group_id = ? AND user_id = ?", [$pub, BEA]);
    $q['memberAnswers'] = $route(BEA, Method::Post, '/' . CY, 'accept', [(string) CY])['status'];
    $q['selfAnswers'] = $route(CY, Method::Post, '/' . CY, 'accept', [(string) CY])['status'];
    $q['webAda'] = str_contains($page(ADA)['html'], 'data-gm-asking-player="' . CY . '"');
    $q['webBea'] = str_contains($page(BEA)['html'], 'data-gm-asking-player');
    $server = new Fake(['*' => ['status' => 'ok']]);
    $q['declined'] = $route(ADA, Method::Delete, '/' . CY, 'turnDown', [(string) CY])['status'];
    $q['declinedCalls'] = count($calls());
    $q['afterDecline'] = $mine(CY)['body']['asking'] ?? null;
    $q['tooSoon'] = array_diff_key($ask(CY), ['body' => 1]);
    $route(CY, Method::Delete, '', 'takeBack');
    $q['takeBackKeepsNo'] = $ask(CY)['status'];
    $old = $at($now - (Groups::REQUEST_DAYS + 1) * 86400);
    $db->execute("UPDATE {$req} SET asked_at = ?, declined_at = ? WHERE user_id = ?", [$old, $old, CY]);
    $q['later'] = $ask(CY)['status'];
    $db->execute("UPDATE {$req} SET asked_at = ? WHERE user_id = ?", [$old, CY]);
    $q['ranOut'] = $names(ADA);
    $ask(CY);
    $server = new Fake(['*' => ['status' => 'ok']]);
    $a = $route(ADA, Method::Post, '/' . CY, 'accept', [(string) CY]);
    $q['accepted'] = ['status' => $a['status'], 'who' => $a['body']['accepted']['name'] ?? null];
    $q['acceptCalls'] = $calls();
    $q['isMember'] = Groups::memberOf($db, $pub, CY) !== null;
    $q['acceptAgain'] = $route(ADA, Method::Post, '/' . CY, 'accept', [(string) CY])['status'];
    // Di: blocked by the administrator, then let in from the Manage page.
    $db->execute("DELETE FROM {$members} WHERE group_id = ? AND user_id = ?", [$pub, DI]);
    $ignores = $db->table(\Groddle\Minn\Buddies::IGNORES);
    $db->execute("INSERT INTO {$ignores} (user_id, ignored_id, added_at) VALUES (?, ?, ?)", [ADA, DI, $at($now)]);
    $q['blocked'] = $ask(DI)['status'];
    $db->execute("DELETE FROM {$ignores}");
    $ask(DI);
    $q['web'] = ['yes' => $as(ADA, Method::Post, "/chat/groups/{$pub}/requests/" . DI . '/', [], ['answer' => 'yes', '_wpnonce' => Nonce::create(ADA, 'token-' . ADA)], true, static fn (Seams $s, Request $r): Response => (new GroupPages($s))->answer($r, (string) $pub, (string) DI))['location'] ?? null];
    $q['webMember'] = Groups::memberOf($db, $pub, DI) !== null;
    $db->execute("DELETE FROM {$members} WHERE group_id = ? AND user_id = ?", [$priv, CY]);
    $q['privateAsk'] = $rest(CY, Method::Post, "groups/{$priv}/requests", static fn (Seams $s, Request $r): Response => (new Groups($s))->askToJoin($r, (string) $priv))['status'];
    $out['requests'] = $q;
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
