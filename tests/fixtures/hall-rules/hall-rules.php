<?php
/**
 * Runs the Group Halls' v0.100.0 rules on the site (lane hallrules, Austin 2026-12-08) against a
 * throwaway MariaDB database and prints what happened as JSON (tests/hall-rules-site.test.js):
 * src/LedgerHall.php's expire with "back" and back (everything mailed back once), check, release
 * (a hall with no members: its things to the last member, once), and src/Groups.php leave by the
 * last member (the hall marked with no members, the realtime server told). The database
 * (test_groddle_hallrules_<hex>) is made here from the site's minn.json and dropped at the end; a
 * fake answers the site's signed calls to the realtime server. The players are made-up fixtures.
 *
 *   php tests/fixtures/hall-rules/hall-rules.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
// The group hall work is on (stage 1, Austin 2026-12-07); defining this false is the site's kill switch.
define('GRODDLE_HALL_FEATURES', true);
// A made-up secret, so the site signs its realtime calls; a fake answers them (nothing leaves the process).
define('GRODDLE_REALTIME_SECRET', 'hall-social-test-secret-hall-social-test-secret');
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
use Groddle\Minn\Economy;
use Groddle\Minn\Groups;
use Groddle\Minn\HallExtras;
use Groddle\Minn\HallLibrary;
use Groddle\Minn\HallSocial;
use Groddle\Minn\LedgerMail;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerHall;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\RestError;

const PREFIX = 'wp_';
const SECRET = 'hall-social-test-secret-hall-social-test-secret';
const ADA = 930;   // made the Sunday Club: its administrator
const BEA = 931;   // a member
const CY = 932;    // a member Ada names an officer
const DI = 933;    // not in it: a shopper
const ED = 934;    // made the Quiet Ones (private)

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_hallrules_' . bin2hex(random_bytes(4));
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
    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy', DI => 'Zz Di', ED => 'Zz Ed'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        $state = ['inventory' => (object) [], 'player' => ['currants' => 0], 'systems' => ['features' => []]];
        $save = json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $save, $at($now)]);
    }
    $groups = $db->table(Groups::TABLE);
    $members = $db->table(Groups::MEMBERS);
    $halls = $db->table(LedgerHall::TABLE);
    $group = static function (string $gname, int $by, array $join) use ($db, $groups, $members, $at, $now): int {
        $db->execute("INSERT INTO {$groups} (name, name_key, description, mode, created_by, created_at) VALUES (?, ?, '', 'public', ?, ?)", [$gname, strtolower($gname), $by, $at($now - 5000)]);
        $id = $db->insertId();
        $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$id, $by, $at($now - 5000)]);
        foreach ($join as $i => $who) {
            $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", [$id, $who, $at($now - 4000 + $i * 100)]);
        }
        return $id;
    };
    $sun = $group('Sunday Club', ADA, [BEA]);  // its hall 692 is built
    $late = $group('Late Ones', CY, []);       // its hall 694 runs out of time
    $db->execute("INSERT INTO {$halls} (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES ('job-g-sun-1', '692', ?, ?, 200, 'built', ?, ?)", [$sun, ADA, $at($now - 3000), $at($now - 2000)]);
    $db->execute("INSERT INTO {$halls} (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at) VALUES ('job-g-late-1', '694', ?, ?, 200, 'claimed', ?)", [$late, CY, $at($now - 3000)]);

    $caps = Capabilities::fromDb($db);
    $server = new Fake(['*' => static fn () => ['status' => 'ok', 'orphan' => true]]);
    $request = static fn (Method $method, string $path, array $body = [], array $headers = [], string $raw = ''): Request => new Request($method, $path, [], $headers, [], $raw !== '' ? $raw : ($body === [] ? '' : json_encode($body)), true, 'groddle.test');
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as), $server->http());
    $calls = static fn (): array => array_map(static function ($o): array {
        parse_str((string) parse_url($o->url, PHP_URL_QUERY), $q);
        return ['call' => $q['call'] ?? '', 'body' => json_decode((string) $o->body, true)];
    }, $server->sent());
    // The realtime server's signed call to groddle/v1/ledger/hall.
    $ledgerHall = static function (array $body, bool $sign = true) use ($request, $answer, $seams): array {
        $raw = json_encode($body);
        $headers = $sign ? [ServiceCall::HEADER => ServiceCall::sign('POST', LedgerHall::ROUTE, time(), bin2hex(random_bytes(8)), $raw, SECRET)] : [];
        $r = $request(Method::Post, LedgerHall::ROUTE, [], $headers, $raw);
        $h = new LedgerHall($seams(0, $r));
        return $answer(static fn (): Response => $h->hall($r));
    };
    $mail = static fn (int $to): array => $db->rows('SELECT from_id, class_tsid, count, currants, status, text FROM ' . $db->table(LedgerMail::TABLE) . ' WHERE to_id = ? ORDER BY class_tsid, currants', [$to]);
    $subject = static fn (array $row): ?string => LedgerMail::subject($row);
    $hallRow = static fn (string $claim): ?array => $db->row("SELECT status, orphan_at, last_member FROM {$halls} WHERE claim_id = ?", [$claim]);

    // == 1. Phase 1 runs out: everyone's things back by mail, once ==
    $back = [
        ['user' => CY, 'items' => ['plank' => 4, 'hard_bubble' => 2], 'currants' => 200],
        ['user' => DI, 'items' => ['earth' => 3], 'currants' => 33],
    ];
    $out['unsigned'] = $ledgerHall(['op' => 'expire', 'id' => 'job-g-late-1', 'job' => '694', 'back' => $back], false)['status'];
    $out['badBack'] = $ledgerHall(['op' => 'expire', 'id' => 'job-g-late-1', 'job' => '694', 'back' => [['user' => DI, 'items' => ['Not A Class' => 1], 'currants' => 0]]])['status'];
    $out['expire'] = $ledgerHall(['op' => 'expire', 'id' => 'job-g-late-1', 'job' => '694', 'back' => $back]);
    $out['expireAgain'] = $ledgerHall(['op' => 'expire', 'id' => 'job-g-late-1', 'job' => '694', 'back' => $back]);
    $out['expiredRow'] = $hallRow('job-g-late-1')['status'];
    $out['mailCy'] = $mail(CY);
    $out['mailDi'] = $mail(DI);
    $out['subjects'] = array_values(array_unique(array_map($subject, array_merge($mail(CY), $mail(DI)))));
    // A give taken after its claim ran out: back on its own, once.
    $out['back'] = $ledgerHall(['op' => 'back', 'id' => 'job-g-late-9', 'job' => '694', 'back' => [['user' => DI, 'items' => ['earth' => 2], 'currants' => 0]]]);
    $ledgerHall(['op' => 'back', 'id' => 'job-g-late-9', 'job' => '694', 'back' => [['user' => DI, 'items' => ['earth' => 2], 'currants' => 0]]]);
    $out['mailDiAfterBack'] = count($mail(DI));
    $out['refunds'] = $db->rows('SELECT refund_id, op, letters FROM ' . $db->table(LedgerHall::REFUNDS) . ' ORDER BY refund_id, op');

    // == 2. The last member leaves: the hall has no members (its row), the realtime server told ==
    $social = $db->table(HallSocial::TABLE);
    $decor = ['placed' => [['id' => 1, 'classTsid' => 'furniture_chair', 'x' => 300, 'y' => 500]], 'storage' => HallSocial::HALL_KIT + ['furniture_painting' => 1]];
    // Open to everyone for the next hour: the open house ends with the group.
    $db->execute("INSERT INTO {$social} (group_id, job_id, decor, rev, cabinet, open_until, updated_at) VALUES (?, '692', ?, 1, ?, ?, ?)", [$sun, json_encode($decor), json_encode([['classTsid' => 'apple', 'count' => 5], null, ['classTsid' => 'plum', 'count' => 2]]), $at($now + 3600), $at($now)]);
    for ($uid = 1; $uid <= HallSocial::BOXES; $uid++) {
        $db->execute('INSERT INTO ' . $db->table(HallSocial::BOXES_TABLE) . " (group_id, uid, class_tsid, stock, price, income, updated_at) VALUES (?, ?, '', 0, 0, 0, ?)", [$sun, $uid, $at($now)]);
    }
    // Box 3 is Ada's (it goes back to her as she leaves); its takings 12. Box 4's takings stay for the hall (stocker gone).
    $db->execute('UPDATE ' . $db->table(HallSocial::BOXES_TABLE) . " SET class_tsid = 'cherry', stock = 4, income = 12, stocked_by = ? WHERE group_id = ? AND uid = 3", [ADA, $sun]);
    $db->execute('UPDATE ' . $db->table(HallSocial::BOXES_TABLE) . " SET class_tsid = 'ginger', stock = 1, income = 7, stocked_by = 999 WHERE group_id = ? AND uid = 4", [$sun]);
    $db->execute('INSERT INTO ' . $db->table(HallExtras::POOL) . ' (group_id, user_id, class_tsid, n, created_at) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)', [$sun, BEA, 'plank', 6, $at($now), $sun, BEA, HallExtras::FUEL, 120, $at($now)]);
    $db->execute('INSERT INTO ' . $db->table(HallExtras::TABLE) . " (group_id, balance, updated_at) VALUES (?, 500, ?)", [$sun, $at($now)]);
    // The bookcase: one book on the shelf (a page by Bea, one by Ada), one already taken out by Bea (hers to keep).
    $books = $db->table(HallLibrary::BOOKS);
    $db->execute("INSERT INTO {$books} (book_key, group_id, job_id, title, pages, authors, page_count, poster_id, shelved_at, status, taker_id) VALUES ('00000000000000a1', ?, '692', 'Club Songs', ?, ?, 2, ?, ?, 'shelved', 0), ('00000000000000b2', ?, '692', 'Out Already', ?, '', 1, ?, ?, 'taken', ?)",
        [$sun, json_encode([['title' => 'First', 'body' => 'la la', 'author' => BEA], ['title' => 'Second', 'body' => 'da da', 'author' => 0]]), (string) BEA, ADA, $at($now - 100), $sun, json_encode([['title' => 'Mine', 'body' => 'x', 'author' => 0]]), BEA, $at($now - 100), BEA]);
    $leave = static fn (int $as, int $gid) => $answer(static function () use ($as, $gid, $request, $seams): Response {
        $r = $request(Method::Delete, "/groddle/v1/groups/{$gid}/members");
        return (new Groups($seams($as, $r)))->leave($r, (string) $gid);
    });
    $out['checkBefore'] = $ledgerHall(['op' => 'check', 'id' => 'job-g-sun-1', 'job' => '692'])['body'];
    $out['releaseWithMembers'] = $ledgerHall(['op' => 'release', 'id' => 'job-g-sun-1', 'job' => '692']);
    $out['leaveBea'] = $leave(BEA, $sun)['status'];
    $out['rowAfterBea'] = $hallRow('job-g-sun-1');
    $out['openAfterBea'] = $db->value("SELECT open_until FROM {$social} WHERE group_id = ?", [$sun]) !== null;
    $out['leaveAda'] = $leave(ADA, $sun)['status'];
    $row = $hallRow('job-g-sun-1');
    $out['rowAfterAda'] = ['status' => $row['status'], 'orphan' => $row['orphan_at'] !== null, 'last' => (int) $row['last_member']];
    $out['openAfterAda'] = $db->value("SELECT open_until FROM {$social} WHERE group_id = ?", [$sun]);
    $out['orphanCalls'] = array_values(array_filter($calls(), static fn (array $c): bool => $c['call'] === 'hall_orphan'));
    $out['checkAfter'] = $ledgerHall(['op' => 'check', 'id' => 'job-g-sun-1', 'job' => '692'])['body'];
    $out['hallOfGone'] = HallSocial::hallOf($db, $sun);
    // A group made later with the same id never gets the hall back.
    $db->execute("INSERT INTO {$groups} (id, name, name_key, description, mode, created_by, created_at) VALUES (?, 'Sunday Again', 'sunday again', '', 'public', ?, ?)", [$sun, ED, $at($now)]);
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$sun, ED, $at($now)]);
    $out['hallOfReused'] = HallSocial::hallOf($db, $sun);
    $mineEd = $answer(static function () use ($request, $seams): Response {
        $r = $request(Method::Get, '/groddle/v1/groups');
        return (new Groups($seams(ED, $r)))->mine($r);
    });
    $out['edGroupHall'] = $mineEd['body']['groups'][0]['hall'] ?? null;
    $db->execute("DELETE FROM {$members} WHERE group_id = ?", [$sun]);
    $db->execute("DELETE FROM {$groups} WHERE id = ?", [$sun]);
    $mailAdaBefore = count($mail(ADA));

    // == 3. Seven days on (the realtime server's clock): released, its things to Ada by mail, once ==
    $out['release'] = $ledgerHall(['op' => 'release', 'id' => 'job-g-sun-1', 'job' => '692']);
    $out['releaseAgain'] = $ledgerHall(['op' => 'release', 'id' => 'job-g-sun-1', 'job' => '692']);
    $out['releasedRow'] = $hallRow('job-g-sun-1')['status'];
    $letters = array_slice($mail(ADA), 0);
    $got = ['items' => [], 'currants' => 0, 'texts' => []];
    foreach ($db->rows('SELECT class_tsid, count, currants, text FROM ' . $db->table(LedgerMail::TABLE) . ' WHERE to_id = ? AND text = ?', [ADA, LedgerHall::RELEASED_TEXT]) as $l) {
        if ($l['class_tsid'] !== '') {
            $got['items'][$l['class_tsid']] = ($got['items'][$l['class_tsid']] ?? 0) + (int) $l['count'];
        }
        $got['currants'] += (int) $l['currants'];
    }
    ksort($got['items']);
    $out['releasedMail'] = ['items' => $got['items'], 'currants' => $got['currants'], 'letters' => count($letters) - $mailAdaBefore];
    $out['releasedBook'] = $db->row('SELECT class_tsid, count, tag FROM ' . $db->table(LedgerMail::TABLE) . " WHERE to_id = ? AND class_tsid = 'book'", [ADA]);
    $out['bookRows'] = $db->rows("SELECT book_key, status, taker_id FROM {$books} ORDER BY book_key");
    $out['releasedSubject'] = LedgerMail::subject(['from_id' => 0, 'text' => LedgerHall::RELEASED_TEXT]);
    $out['releasedLeft'] = [
        'social' => (int) $db->value("SELECT COUNT(*) FROM {$social} WHERE group_id = ?", [$sun]),
        'boxes' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HallSocial::BOXES_TABLE) . ' WHERE group_id = ?', [$sun]),
        'pool' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HallExtras::POOL) . ' WHERE group_id = ?', [$sun]),
        'bank' => (int) $db->value('SELECT balance FROM ' . $db->table(HallExtras::TABLE) . ' WHERE group_id = ?', [$sun]),
    ];
    $out['texts'] = [LedgerHall::BACK_TEXT, LedgerHall::RELEASED_TEXT];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = true;
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
