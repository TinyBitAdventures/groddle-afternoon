<?php
/**
 * Integration tests on a throwaway MariaDB database for Batch 1 + Batch 2 site security fixes:
 * - HallSocial: cleanDecor lit/strung validation, decorate unstring prevention, postNoteRoute silence check
 * - HallLibrary: symmetric book ledger accounting (no Ledger::refund), shelve short refusal, per-user throttles
 * - ChatHistory: editLine/editImLine throttle, 50-revision cap, realtime-before-DB commit, deleted-parent checks
 * - Books: publish/bookRoute removed refusal and group-membership check for shelved hall books
 * - HostEvents: create/invite silence enforcement, transactional create/cancel/serviceStatus state guards
 * - Moderation: token ban mandatory hours (no permanent ban), deleteLine pre-mutation admin/un-ingested guard
 *
 *   php tests/fixtures/security-batch2/batch2.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_HALL_FEATURES', true);
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\Books;
use Groddle\Minn\Characters;
use Groddle\Minn\ChatHistory;
use Groddle\Minn\Groups;
use Groddle\Minn\HallLibrary;
use Groddle\Minn\HallSocial;
use Groddle\Minn\HostEvents;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerHall;
use Groddle\Minn\ModTokens;
use Groddle\Minn\Moderation;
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
const ADMIN_ID = 980;
const ADA = 981;  // group admin
const BEA = 982;  // group member (decorator)
const CY = 983;   // outsider / target player
const DI = 984;   // silenced member

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_secb2_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
$secretFile = (string) tempnam(sys_get_temp_dir(), 'secb2');
$secret = str_repeat('sec-batch2-test-secret-', 3);
file_put_contents($secretFile, $secret);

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
    $site->setOption('groddle_realtime_secret_file', $secretFile);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    $users = [
        ADMIN_ID => ['name' => 'Zz Admin', 'cap' => 'administrator'],
        ADA => ['name' => 'Zz Ada', 'cap' => 'subscriber'],
        BEA => ['name' => 'Zz Bea', 'cap' => 'subscriber'],
        CY => ['name' => 'Zz Cy', 'cap' => 'subscriber'],
        DI => ['name' => 'Zz Di', 'cap' => 'subscriber'],
    ];
    foreach ($users as $id => $info) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), $info['name']]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$info['cap'] => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $info['name'], strtolower($info['name']), $at($now - 86400)]);
        $db->execute('INSERT INTO ' . $db->table(Ledger::TABLE) . " (user_id, currants, budget, budget_at, seeded, updated_at) VALUES (?, 5000, 0, ?, 'migrated', ?)", [$id, $now, $at($now)]);
    }
    // Ada's save holds the Glitchmas Tree she sets up in the hall.
    $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [ADA, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode(['inventory' => ['glitchmas_tree' => 1]])]]), $at($now)]);
    // Give Ada 2 books; Bea 0 books; Di 0 books
    $db->execute('INSERT INTO ' . $db->table(Ledger::ITEMS) . " (user_id, class_tsid, count) VALUES (?, 'book', 2)", [ADA]);

    // Group + Built Hall
    $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (name, name_key, description, mode, created_by, created_at) VALUES ('Zz Club', 'zz club', 'Club.', 'private', ?, ?)", [ADA, '2026-11-20 10:00:00']);
    $gid = $db->insertId();
    $members = $db->table(Groups::MEMBERS);
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, decorate, joined_at) VALUES (?, ?, 'admin', 1, ?)", [$gid, ADA, '2026-11-20 10:00:00']);
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, decorate, joined_at) VALUES (?, ?, 'member', 1, ?)", [$gid, BEA, '2026-11-21 10:00:00']);
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, decorate, joined_at) VALUES (?, ?, 'member', 0, ?)", [$gid, DI, '2026-11-22 10:00:00']);
    $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES ('job-g-1', '692', ?, ?, 200, 'built', ?, ?)", [$gid, ADA, '2026-11-25 09:00:00', '2026-11-26 12:30:00']);

    // Silence DI from chat
    $db->execute('INSERT INTO ' . $db->table(Moderation::RESTRICTIONS) . " (user_id, kind, scope, reason, created_at, expires_at) VALUES (?, 'silence', 'chat', 'Spam', ?, ?)", [DI, $at($now - 60), $at($now + 3600)]);

    $caps = Capabilities::fromDb($db);
    $req = static fn (Method $m, string $path, array $body = [], array $headers = []): Request =>
        new Request($m, $path, [], $headers, [], $body === [] ? '' : (string) json_encode($body), true, 'groddle.test');
    $answer = static function (Closure $fn): array {
        try {
            $r = $fn();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $seams = static fn (int $who, Request $r, ?object $http = null): Seams =>
        new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'tok-' . $who), $http);

    // =========================================================================
    // 1. HallSocial: cleanDecor + decorate unstring + postNoteRoute silence
    // =========================================================================
    $cleanStripped = HallSocial::cleanDecor([
        'placed' => [
            ['id' => 1, 'classTsid' => 'furniture_chair', 'lit' => true, 'strung' => true],
            ['id' => 2, 'classTsid' => 'glitchmas_tree', 'lit' => true, 'strung' => false],
        ],
    ]);
    $out['hallCleanStripped'] = $cleanStripped['placed'];
    $out['hallCleanBadLit'] = $answer(static function (): Response {
        HallSocial::cleanDecor(['placed' => [['id' => 1, 'classTsid' => 'glitchmas_tree', 'lit' => 'yes']]]);
        return Response::json(['ok' => true]);
    });
    $out['hallCleanBadStrung'] = $answer(static function (): Response {
        HallSocial::cleanDecor(['placed' => [['id' => 1, 'classTsid' => 'glitchmas_tree', 'strung' => 1]]]);
        return Response::json(['ok' => true]);
    });

    $putDecor = static function (int $who, string $op, int $rev, array $decor) use ($req, $answer, $seams, $gid): array {
        $r = $req(Method::Put, "/groddle/v1/halls/{$gid}/decor", ['op' => $op, 'rev' => $rev, 'decor' => $decor]);
        return $answer(static fn (): Response => (new HallSocial($seams($who, $r)))->decorRoute($r, (string) $gid));
    };
    // Place glitchmas_tree with strung: true, lit: true (plus keep starter hall kit in storage)
    $kit = HallSocial::HALL_KIT + [HallSocial::HALL_LAMP => 1];
    $out['hallPlaceStrung'] = $putDecor(ADA, 'hd-0000000000000001', 0, [
        'placed' => [['id' => 10, 'classTsid' => 'glitchmas_tree', 'x' => 500, 'y' => 620, 'strung' => true, 'lit' => true]],
        'storage' => $kit,
    ]);
    // Toggling lit -> false while keeping strung: true is ALLOWED
    $out['hallToggleLit'] = $putDecor(ADA, 'hd-0000000000000002', 1, [
        'placed' => [['id' => 10, 'classTsid' => 'glitchmas_tree', 'x' => 500, 'y' => 620, 'strung' => true, 'lit' => false]],
        'storage' => $kit,
    ]);
    // Unstringing (strung: false) is REFUSED
    $out['hallUnstringFalse'] = $putDecor(BEA, 'hd-0000000000000003', 2, [
        'placed' => [['id' => 10, 'classTsid' => 'glitchmas_tree', 'x' => 500, 'y' => 620, 'strung' => false]],
        'storage' => $kit,
    ]);
    // Unstringing (omitting strung) is REFUSED
    $out['hallUnstringUnset'] = $putDecor(BEA, 'hd-0000000000000004', 2, [
        'placed' => [['id' => 10, 'classTsid' => 'glitchmas_tree', 'x' => 500, 'y' => 620]],
        'storage' => $kit,
    ]);
    // Picking up strung tree into storage is REFUSED
    $out['hallPickupStrung'] = $putDecor(BEA, 'hd-0000000000000005', 2, [
        'placed' => [],
        'storage' => $kit + ['glitchmas_tree' => 1],
    ]);
    // Swapping id for unstrung tree is REFUSED
    $out['hallSwapStrung'] = $putDecor(BEA, 'hd-0000000000000006', 2, [
        'placed' => [['id' => 99, 'classTsid' => 'glitchmas_tree', 'x' => 500, 'y' => 620]],
        'storage' => $kit,
    ]);

    // Hall Notes silence check
    $postNote = static function (int $who, string $text) use ($req, $answer, $seams, $gid): array {
        $r = $req(Method::Post, "/groddle/v1/halls/{$gid}/notes", ['body' => $text]);
        return $answer(static fn (): Response => (new HallSocial($seams($who, $r)))->postNoteRoute($r, (string) $gid));
    };
    $out['hallNoteSilenced'] = $postNote(DI, 'Should be blocked');
    $out['hallNoteAllowed'] = $postNote(ADA, 'Hello hall!');

    // =========================================================================
    // 2. HallLibrary: symmetric ledger accounting + no budget refund + throttle
    // =========================================================================
    $shelve = static function (int $who, string $op, array $book) use ($req, $answer, $seams): array {
        $r = $req(Method::Post, '/groddle/v1/hall-library/692/shelve', ['op' => $op, 'book' => $book]);
        return $answer(static fn (): Response => (new HallLibrary($seams($who, $r)))->shelveRoute($r, '692'));
    };
    $take = static function (int $who, string $key) use ($req, $answer, $seams): array {
        $r = $req(Method::Post, '/groddle/v1/hall-library/692/take', ['key' => $key]);
        return $answer(static fn (): Response => (new HallLibrary($seams($who, $r)))->takeRoute($r, '692'));
    };
    $bookCount = static fn (int $uid): int => (int) ($db->value('SELECT count FROM ' . $db->table(Ledger::ITEMS) . " WHERE user_id = ? AND class_tsid = 'book'", [$uid]) ?? 0);
    $budgetOf = static fn (int $uid): float => (float) ($db->value('SELECT budget FROM ' . $db->table(Ledger::TABLE) . ' WHERE user_id = ?', [$uid]) ?? 0.0);

    $sampleBook = ['title' => 'Club Lore', 'pages' => [['title' => 'Ch 1', 'body' => 'Secret club lore.', 'author' => 0]]];
    // Bea has 0 books -> refused short
    $out['libShelveShort'] = $shelve(BEA, 'hb-0000000000000001', $sampleBook);
    // Ada has 2 books -> shelves 1 -> ledger goes 2 -> 1
    $out['libShelveAda'] = $shelve(ADA, 'hb-0000000000000002', $sampleBook);
    $shelvedKey = (string) ($out['libShelveAda']['body']['book']['key'] ?? '');
    $out['libAdaBooksAfterShelve'] = $bookCount(ADA);
    $out['libAdaBudgetAfterShelve'] = $budgetOf(ADA);

    // =========================================================================
    // 4. Books: shelved group-hall book access & removed book in publish()
    // =========================================================================
    $booksRead = static function (int $who, string $key) use ($req, $answer, $seams): array {
        $r = $req(Method::Get, "/groddle/v1/books/{$key}");
        return $answer(static fn (): Response => (new Books($seams($who, $r)))->bookRoute($r, $key));
    };
    $booksPub = static function (int $who, string $op, array $book) use ($req, $answer, $seams): array {
        $r = $req(Method::Post, '/groddle/v1/books', ['op' => $op, 'book' => $book]);
        return $answer(static fn (): Response => (new Books($seams($who, $r)))->publishRoute($r));
    };
    // Shelved book in private club: outsider CY denied on both bookRoute and publishRoute; member BEA allowed
    $out['booksShelvedOutsiderRead'] = $booksRead(CY, $shelvedKey);
    $out['booksShelvedOutsiderPublish'] = $booksPub(CY, 'bk-0000000000000001', ['key' => $shelvedKey, 'title' => 'x', 'pages' => [['title' => 'a', 'body' => 'b']]]);
    $out['booksShelvedMemberRead'] = $booksRead(BEA, $shelvedKey);
    $out['booksShelvedMemberPublish'] = $booksPub(BEA, 'bk-0000000000000002', ['key' => $shelvedKey, 'title' => 'x', 'pages' => [['title' => 'a', 'body' => 'b']]]);

    // Publish a standalone book, mark it removed, verify publish() refuses 404 (never leaks removed pages!)
    $pubRemoved = $booksPub(ADA, 'bk-0000000000000003', $sampleBook);
    $remKey = (string) ($pubRemoved['body']['book']['key'] ?? '');
    $db->execute('UPDATE ' . $db->table(HallLibrary::BOOKS) . " SET status = 'removed' WHERE book_key = ?", [$remKey]);
    $out['booksRemovedPublish'] = $booksPub(CY, 'bk-0000000000000004', ['key' => $remKey, 'title' => 'x', 'pages' => [['title' => 'a', 'body' => 'b']]]);
    $out['booksRemovedIdempotentPublish'] = $booksPub(ADA, 'bk-0000000000000003', $sampleBook);

    // Back to HallLibrary: Bea takes the shelved book -> Bea books 0 -> 1, budget STRICTLY 0.0!
    $out['libTakeBea'] = $take(BEA, $shelvedKey);
    $out['libBeaBooksAfterTake'] = $bookCount(BEA);
    $out['libBeaBudgetAfterTake'] = $budgetOf(BEA);
    // Idempotent retry by Bea -> still 1 book, budget 0.0
    $out['libTakeBeaAgain'] = $take(BEA, $shelvedKey);
    $out['libBeaBooksAfterRetry'] = $bookCount(BEA);

    // Throttle test on HallLibrary shelveRoute & takeRoute (using DI)
    $shelveThrottleHit = null;
    for ($i = 0; $i < HallLibrary::MOVE_LIMIT + 2; $i++) {
        $res = $shelve(DI, sprintf('hb-100000000000%04x', $i), $sampleBook);
        if ($res['status'] === 429) {
            $shelveThrottleHit = ['at' => $i + 1, 'res' => $res];
            break;
        }
    }
    $out['libShelveThrottle'] = $shelveThrottleHit;

    $takeThrottleHit = null;
    for ($i = 0; $i < HallLibrary::MOVE_LIMIT + 2; $i++) {
        $res = $take(DI, 'ffffffffffffffff');
        if ($res['status'] === 429) {
            $takeThrottleHit = ['at' => $i + 1, 'res' => $res];
            break;
        }
    }
    $out['libTakeThrottle'] = $takeThrottleHit;

    // =========================================================================
    // 3. ChatHistory: editLine / revisions / editImLine
    // =========================================================================
    $linesT = $db->table(ChatHistory::LINES);
    $revT = $db->table(ChatHistory::REVISIONS);
    $imsT = $db->table(ChatHistory::IMS);
    $imRevT = $db->table(ChatHistory::IM_REVISIONS);
    $baseMs = $now * 1000 - 60000;

    // Seed parent line 1001, active reply 1002, deleted parent 1003, reply under deleted parent 1004, and 50-rev line 1005
    $db->execute("INSERT INTO {$linesT} (lid, room, author_id, name, text, at_ms, changed_ms, parent_lid, deleted_ms) VALUES (1001, 'global', ?, 'Zz Ada', 'hello world', ?, ?, 0, 0)", [ADA, $baseMs, $baseMs]);
    $db->execute("INSERT INTO {$linesT} (lid, room, author_id, name, text, at_ms, changed_ms, parent_lid, deleted_ms) VALUES (1002, 'global', ?, 'Zz Ada', 'reply active', ?, ?, 1001, 0)", [ADA, $baseMs + 100, $baseMs + 100]);
    $db->execute("INSERT INTO {$linesT} (lid, room, author_id, name, text, at_ms, changed_ms, parent_lid, deleted_ms) VALUES (1003, 'global', ?, 'Zz Ada', 'deleted parent', ?, ?, 0, ?)", [ADA, $baseMs + 200, $baseMs + 200, $baseMs + 300]);
    $db->execute("INSERT INTO {$linesT} (lid, room, author_id, name, text, at_ms, changed_ms, parent_lid, deleted_ms) VALUES (1004, 'global', ?, 'Zz Ada', 'orphan reply', ?, ?, 1003, 0)", [ADA, $baseMs + 250, $baseMs + 250]);
    $db->execute("INSERT INTO {$linesT} (lid, room, author_id, name, text, at_ms, changed_ms, parent_lid, deleted_ms) VALUES (1005, 'global', ?, 'Zz Ada', 'capped line', ?, ?, 0, 0)", [ADA, $baseMs + 400, $baseMs + 400]);
    for ($i = 0; $i < ChatHistory::EDIT_REVISIONS_MAX; $i++) {
        $db->execute("INSERT INTO {$revT} (lid, text, written_ms, replaced_ms) VALUES (1005, ?, ?, ?)", ["v{$i}", $baseMs + $i, $baseMs + $i + 1]);
    }

    $editChat = static function (int $who, int $lid, string $text, ?array $rtResp) use ($req, $answer, $seams): array {
        $r = $req(Method::Post, "/groddle/v1/chat/channels/global/lines/{$lid}/edit", ['text' => $text]);
        $http = $rtResp === null ? (new Fake([]))->http() : (new Fake(['*' => $rtResp]))->http();
        // When $rtResp is null, simulate unreachable realtime server by clearing secret temporarily or throwing network failure.
        return $answer(static fn (): Response => (new ChatHistory($seams($who, $r, $http)))->editLine($r, 'global', (string) $lid));
    };

    // Realtime returns slow_down -> MUST NOT commit to MySQL!
    $out['chatEditSlowDown'] = $editChat(ADA, 1001, 'should not persist slow', ['status' => 'slow_down']);
    $out['chatEditSilencedRt'] = $editChat(ADA, 1001, 'should not persist sil', ['status' => 'silenced']);
    $out['chatEditBannedRt'] = $editChat(ADA, 1001, 'should not persist ban', ['status' => 'banned']);
    $out['chatLineAfterRefusals'] = [
        'text' => (string) $db->value("SELECT text FROM {$linesT} WHERE lid = 1001"),
        'revs' => (int) $db->value("SELECT COUNT(*) FROM {$revT} WHERE lid = 1001"),
    ];

    // Realtime returns edited -> commits to MySQL
    $out['chatEditOk'] = $editChat(ADA, 1001, 'edited ok', ['status' => 'edited', 'text' => 'edited ok', 'edited' => $baseMs + 5000]);
    $out['chatLineAfterOk'] = [
        'text' => (string) $db->value("SELECT text FROM {$linesT} WHERE lid = 1001"),
        'revs' => (int) $db->value("SELECT COUNT(*) FROM {$revT} WHERE lid = 1001"),
    ];

    // Realtime unreachable (no secret -> RealtimeCall returns null) -> DB-only fallback succeeds
    $site->setOption('groddle_realtime_secret_file', '');
    $rFallback = $req(Method::Post, '/groddle/v1/chat/channels/global/lines/1001/edit', ['text' => 'offline fallback']);
    $out['chatEditOfflineFallback'] = $answer(static fn (): Response => (new ChatHistory($seams(ADA, $rFallback)))->editLine($rFallback, 'global', '1001'));
    $site->setOption('groddle_realtime_secret_file', $secretFile);

    // Deleted parent check in editLine() and revisions()
    $out['chatEditDeletedParent'] = $editChat(ADA, 1004, 'cannot edit orphan', ['status' => 'edited']);
    $rRevOrphan = $req(Method::Get, '/groddle/v1/chat/channels/global/lines/1004/revisions');
    $out['chatRevsDeletedParent'] = $answer(static fn (): Response => (new ChatHistory($seams(BEA, $rRevOrphan)))->revisions($rRevOrphan, 'global', '1004'));
    $rRevActive = $req(Method::Get, '/groddle/v1/chat/channels/global/lines/1002/revisions');
    $out['chatRevsActiveParent'] = $answer(static fn (): Response => (new ChatHistory($seams(BEA, $rRevActive)))->revisions($rRevActive, 'global', '1002'));

    // Revision cap (50) in editLine()
    $out['chatEditRevCap'] = $editChat(ADA, 1005, 'over cap', ['status' => 'edited']);
    $out['chatRevCapCount'] = (int) $db->value("SELECT COUNT(*) FROM {$revT} WHERE lid = 1005");

    // PHP Throttle on editLine() (using BEA on her own line 1006)
    $db->execute("INSERT INTO {$linesT} (lid, room, author_id, name, text, at_ms, changed_ms, parent_lid, deleted_ms) VALUES (1006, 'global', ?, 'Zz Bea', 'bea init', ?, ?, 0, 0)", [BEA, $baseMs + 500, $baseMs + 500]);
    $chatThrottleHit = null;
    for ($i = 0; $i < ChatHistory::EDIT_LIMIT + 2; $i++) {
        $res = $editChat(BEA, 1006, "bea edit {$i}", ['status' => 'edited', 'text' => "bea edit {$i}", 'edited' => $baseMs + 10000 + $i]);
        if ($res['status'] === 429) {
            $chatThrottleHit = ['at' => $i + 1, 'res' => $res];
            break;
        }
    }
    $out['chatEditThrottle'] = $chatThrottleHit;

    // IM Edit: realtime refusal before DB, revision cap, throttle
    [$aIm, $bIm] = [ADA, BEA];
    $db->execute("INSERT INTO {$imsT} (a_id, b_id, line_id, from_id, text, at_ms, parent_id, deleted_ms) VALUES (?, ?, 501, ?, 'im hello', ?, 0, 0)", [$aIm, $bIm, ADA, $baseMs]);
    $db->execute("INSERT INTO {$imsT} (a_id, b_id, line_id, from_id, text, at_ms, parent_id, deleted_ms) VALUES (?, ?, 502, ?, 'im capped', ?, 0, 0)", [$aIm, $bIm, ADA, $baseMs + 10]);
    for ($i = 0; $i < ChatHistory::EDIT_REVISIONS_MAX; $i++) {
        $db->execute("INSERT INTO {$imRevT} (a_id, b_id, line_id, line_at_ms, text, written_ms, replaced_ms) VALUES (?, ?, 502, ?, ?, ?, ?)", [$aIm, $bIm, $baseMs + 10, "iv{$i}", $baseMs + $i, $baseMs + $i + 1]);
    }
    $editIm = static function (int $who, int $with, int $lineId, string $text, array $rtResp) use ($req, $answer, $seams): array {
        $r = $req(Method::Post, "/groddle/v1/chat/ims/{$with}/lines/{$lineId}/edit", ['text' => $text]);
        $http = (new Fake(['*' => $rtResp]))->http();
        return $answer(static fn (): Response => (new ChatHistory($seams($who, $r, $http)))->editImLine($r, (string) $with, (string) $lineId));
    };
    $out['imEditSlowDown'] = $editIm(ADA, BEA, 501, 'im blocked slow', ['status' => 'slow_down']);
    $out['imEditRestrictedRt'] = $editIm(ADA, BEA, 501, 'im blocked rest', ['status' => 'restricted']);
    $out['imLineAfterRefusals'] = [
        'text' => (string) $db->value("SELECT text FROM {$imsT} WHERE a_id = ? AND b_id = ? AND line_id = 501", [$aIm, $bIm]),
        'revs' => (int) $db->value("SELECT COUNT(*) FROM {$imRevT} WHERE a_id = ? AND b_id = ? AND line_id = 501", [$aIm, $bIm]),
    ];
    $out['imEditRevCap'] = $editIm(ADA, BEA, 502, 'im over cap', ['status' => 'edited']);
    $imThrottleHit = null;
    for ($i = 0; $i < ChatHistory::EDIT_LIMIT + 2; $i++) {
        $res = $editIm(ADA, BEA, 501, "im ok {$i}", ['status' => 'edited', 'text' => "im ok {$i}", 'edited' => $baseMs + 20000 + $i]);
        if ($res['status'] === 429) {
            $imThrottleHit = ['at' => $i + 1, 'res' => $res];
            break;
        }
    }
    $out['imEditThrottle'] = $imThrottleHit;

    // =========================================================================
    // 5. HostEvents: silence in create & invite + transactional create/cancel/serviceStatus
    // =========================================================================
    // Give DI admin? No, make DI lab-eligible by inserting report points or test with ADMIN_ID vs DI
    // TesterLab::tierOf checks groddle_tickets (let's check or make DI have 0 -> wait, silence check runs BEFORE TesterLab::tierOf!)
    $createEvent = static function (int $who, array $body, ?object $http = null) use ($req, $answer, $seams): array {
        $r = $req(Method::Post, '/groddle/v1/events', $body);
        return $answer(static fn (): Response => (new HostEvents($seams($who, $r, $http)))->create($r));
    };
    $inviteEvent = static function (int $who, int $eid, array $body, ?object $http = null) use ($req, $answer, $seams): array {
        $r = $req(Method::Post, "/groddle/v1/events/{$eid}/invite", $body);
        return $answer(static fn (): Response => (new HostEvents($seams($who, $r, $http)))->invite($r, (string) $eid));
    };
    $cancelEvent = static function (int $who, int $eid, ?object $http = null) use ($req, $answer, $seams): array {
        $r = $req(Method::Post, "/groddle/v1/events/{$eid}/cancel", []);
        return $answer(static fn (): Response => (new HostEvents($seams($who, $r, $http)))->cancel($r, (string) $eid));
    };
    $serviceStatus = static function (array $body) use ($secret, $answer, $seams): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', HostEvents::SERVICE_STATUS_ROUTE, time(), bin2hex(random_bytes(8)), $json, $secret);
        $r = new Request(Method::Post, HostEvents::SERVICE_STATUS_ROUTE, [], [strtolower(ServiceCall::HEADER) => $sig], [], $json, true, 'groddle.test');
        return $answer(static fn (): Response => (new HostEvents($seams(0, $r)))->serviceStatus($r));
    };

    $okRt = (new Fake(['*' => ['status' => 'ok']]))->http();
    // Silenced DI cannot create an event
    $out['eventCreateSilenced'] = $createEvent(DI, ['title' => 'Silenced Party', 'style' => 'birthday', 'lengthMinutes' => 10], $okRt);
    // Admin creates event 1; second active event rejected with 409
    $out['eventCreate1'] = $createEvent(ADMIN_ID, ['title' => 'Admin Bash', 'style' => 'birthday', 'lengthMinutes' => 10], $okRt);
    $ev1Id = (int) ($out['eventCreate1']['body']['event']['id'] ?? 0);
    $out['eventCreateSecond'] = $createEvent(ADMIN_ID, ['title' => 'Second Bash', 'style' => 'birthday', 'lengthMinutes' => 10], $okRt);

    // Seed an event owned by DI in prep phase -> silenced DI cannot invite!
    $evTable = $db->table(HostEvents::TABLE);
    $db->execute("INSERT INTO {$evTable} (code, street, host_id, host_name, honoree_name, kind, title, message, style, venue, capacity, min_guests, length_s, fill_s, invite, status, created_at, cost, spend_op, decor) VALUES ('ABCD1234', 'PARTY_EV_1', ?, 'Zz Di', '', 'together', 'Di Prep', '', 'birthday', 'staff_room', 16, 3, 600, 900, 'everyone', 'prep', ?, 0, '', '{}')", [DI, $at($now)]);
    $diEvId = (int) $db->insertId();
    $out['eventInviteSilenced'] = $inviteEvent(DI, $diEvId, ['invite' => 'everyone'], $okRt);

    // Running event cannot be cancelled for refund
    $out['eventRunningStatus'] = $serviceStatus(['id' => $ev1Id, 'status' => 'running']);
    $out['eventCancelRunning'] = $cancelEvent(ADMIN_ID, $ev1Id, $okRt);

    // Cancelled event cannot be transitioned back to running by a late serviceStatus('running')
    $db->execute("INSERT INTO {$evTable} (code, street, host_id, host_name, honoree_name, kind, title, message, style, venue, capacity, min_guests, length_s, fill_s, invite, status, created_at, cost, spend_op, decor) VALUES ('EFGH5678', 'PARTY_EV_2', ?, 'Zz Ada', '', 'together', 'Ada Prep', '', 'birthday', 'staff_room', 16, 3, 600, 900, 'everyone', 'gathering', ?, 0, '', '{}')", [ADA, $at($now)]);
    $adaEvId = (int) $db->insertId();
    $out['eventCancelOk'] = $cancelEvent(ADA, $adaEvId, $okRt);
    $out['eventLateRunning'] = $serviceStatus(['id' => $adaEvId, 'status' => 'running']);
    $out['eventStatusAfterLateRunning'] = (string) $db->value("SELECT status FROM {$evTable} WHERE id = ?", [$adaEvId]);

    // =========================================================================
    // 6. Moderation: token ban hours + deleteLine admin/un-ingested protection
    // =========================================================================
    $madeTok = (new ModTokens($db))->create('TestBot', ['read', 'moderate'], ADMIN_ID);
    $botHeader = ['authorization' => 'Bearer ' . $madeTok['token']];

    $modCall = static function (string $path, array $body, array $headers, int $userId, ?Fake &$fake = null) use ($req, $answer, $seams): array {
        $r = $req(Method::Post, $path, $body, $headers);
        $fake = new Fake(['*' => ['status' => 'deleted', 'author' => ADMIN_ID, 'parent' => 0, 'text' => 'admin msg', 'room' => 'global']]);
        return $answer(static function () use ($seams, $userId, $r, $fake, $path): Response {
            $m = new Moderation($seams($userId, $r, $fake->http()));
            return str_ends_with($path, '/ban') ? $m->ban($r) : $m->deleteLine($r);
        });
    };

    // Token ban omitting hours -> 400 groddle_mod_hours (NEVER permanent!)
    $out['modTokenBanNoHours'] = $modCall('/groddle/v1/mod/ban', ['player' => CY, 'reason' => 'Spamming'], $botHeader, 0);
    // Token ban with hours: 0 -> 400 groddle_mod_hours
    $out['modTokenBanZeroHours'] = $modCall('/groddle/v1/mod/ban', ['player' => CY, 'reason' => 'Spamming', 'hours' => 0], $botHeader, 0);
    // Token ban with hours: 24 -> 200
    $out['modTokenBan24Hours'] = $modCall('/groddle/v1/mod/ban', ['player' => CY, 'reason' => 'Spamming', 'hours' => 24], $botHeader, 0);
    // Admin session ban omitting hours -> 200 (permanent ban allowed for admin)
    $out['modAdminBanNoHours'] = $modCall('/groddle/v1/mod/ban', ['player' => DI, 'reason' => 'Permanent'], [], ADMIN_ID);

    // deleteLine with token on un-ingested line (lid 999999 not in groddle_chat_lines) -> 404, 0 realtime calls!
    $fakeUningested = null;
    $out['modDelUningested'] = $modCall('/groddle/v1/mod/delete_line', ['channel' => 'global', 'lid' => 999999, 'reason' => 'Try admin uningested'], $botHeader, 0, $fakeUningested);
    $out['modDelUningestedSent'] = count($fakeUningested->sent());

    // deleteLine with token on ingested admin line -> 409 groddle_mod_admin, 0 realtime calls!
    $db->execute("INSERT INTO {$linesT} (lid, room, author_id, name, text, at_ms, changed_ms, parent_lid, deleted_ms) VALUES (2001, 'global', ?, 'Zz Admin', 'Admin announcement', ?, ?, 0, 0)", [ADMIN_ID, $baseMs, $baseMs]);
    $fakeAdminLine = null;
    $out['modDelAdminLine'] = $modCall('/groddle/v1/mod/delete_line', ['channel' => 'global', 'lid' => 2001, 'reason' => 'Try admin line'], $botHeader, 0, $fakeAdminLine);
    $out['modDelAdminLineSent'] = count($fakeAdminLine->sent());

    // deleteLine with token on ingested player line -> 200 and calls realtime chat_delete!
    $db->execute("INSERT INTO {$linesT} (lid, room, author_id, name, text, at_ms, changed_ms, parent_lid, deleted_ms) VALUES (2002, 'global', ?, 'Zz Cy', 'Player spam', ?, ?, 0, 0)", [CY, $baseMs, $baseMs]);
    $fakePlayerLine = null;
    $out['modDelPlayerLine'] = $modCall('/groddle/v1/mod/delete_line', ['channel' => 'global', 'lid' => 2002, 'reason' => 'Spam'], $botHeader, 0, $fakePlayerLine);
    $out['modDelPlayerLineSent'] = count($fakePlayerLine->sent());
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    @unlink($secretFile);
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}

echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
