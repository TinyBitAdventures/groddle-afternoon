<?php
/**
 * lane hallbooks1203: a Group Hall's Bookcase and charter wall on the site (groddle-afternoon-site
 * src/HallLibrary.php), run against a throwaway MariaDB database (test_groddle_hallbooks_<hex>,
 * made here and dropped at the end) with made-up players, groups and a built hall. Prints what each
 * call answered as JSON (tests/hall-books.test.js).
 *
 *   php tests/fixtures/hall-books/hall-library.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
// The group hall work is held back (the site's HallFeatures, off unless this is defined); these tests turn it on.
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

use Groddle\Minn\Characters;
use Groddle\Minn\Groups;
use Groddle\Minn\HallLibrary;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerGift;
use Groddle\Minn\LedgerHall;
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
const ADA = 940;   // founded the Scholars, their administrator
const BEA = 941;   // a member
const CY = 942;    // in no group
const DI = 943;    // a member, who gave Bea a note

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_hallbooks_' . bin2hex(random_bytes(4));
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
        $db->execute('INSERT INTO ' . $db->table(Ledger::TABLE) . " (user_id, currants, budget, budget_at, seeded, updated_at) VALUES (?, 0, 0, ?, 'migrated', ?)", [$id, $now, $at($now)]);
        $db->execute('INSERT INTO ' . $db->table(Ledger::ITEMS) . " (user_id, class_tsid, count) VALUES (?, 'book', 10)", [$id]);
    }

    // == The Scholars (Ada made it; Bea and Di joined), and their hall on Archimedes Acres (job 692) ==
    $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (name, name_key, description, mode, created_by, created_at) VALUES ('Zz Scholars', 'zz scholars', 'A university.', 'public', ?, ?)", [ADA, '2026-11-20 10:00:00']);
    $gid = $db->insertId();
    $members = $db->table(Groups::MEMBERS);
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$gid, ADA, '2026-11-20 10:00:00']);
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", [$gid, BEA, '2026-11-21 10:00:00']);
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", [$gid, DI, '2026-11-22 10:00:00']);
    $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES ('job-g-1', '692', ?, ?, 200, 'built', ?, ?)", [$gid, ADA, '2026-11-25 09:00:00', '2026-11-26 12:30:00']);
    // Di's note, given to Bea (LedgerGift's row): Di's very words reached Bea.
    $db->execute('INSERT INTO ' . $db->table(LedgerGift::TABLE) . " (id, from_id, to_id, goods, box, ref, note_title, note_body, note_author, created_at) VALUES ('gift-00000000000000d1', ?, ?, '{\"items\":[{\"c\":\"note\",\"n\":1}],\"currants\":0}', 0, '', 'On moss', 'Moss grows on the north side.', ?, ?)", [DI, BEA, DI, $at($now - 600)]);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array $body = []): Request => new Request($method, $path, [], [], [], $body === [] ? '' : (string) json_encode($body), true, 'groddle.test');
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $as = static function (int $who, Request $r) use ($db, $site, $caps): HallLibrary {
        return new HallLibrary(new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'token-' . $who)));
    };
    $library = static function (int $who) use ($request, $answer, $as): array {
        $r = $request(Method::Get, '/groddle/v1/hall-library/692');
        return $answer(static fn (): Response => $as($who, $r)->library($r, '692'));
    };
    $shelve = static function (int $who, array $body, string $job = '692') use ($request, $answer, $as): array {
        $r = $request(Method::Post, "/groddle/v1/hall-library/{$job}/shelve", $body);
        return $answer(static fn (): Response => $as($who, $r)->shelveRoute($r, $job));
    };
    $take = static function (int $who, string $key) use ($request, $answer, $as): array {
        $r = $request(Method::Post, '/groddle/v1/hall-library/692/take', ['key' => $key]);
        return $answer(static fn (): Response => $as($who, $r)->takeRoute($r, '692'));
    };
    $read = static function (int $who, string $key) use ($request, $answer, $as): array {
        $r = $request(Method::Get, "/groddle/v1/hall-library/books/{$key}");
        return $answer(static fn (): Response => $as($who, $r)->book($r, $key));
    };
    $charter = static function (int $who) use ($request, $answer, $as): array {
        $r = $request(Method::Get, '/groddle/v1/hall-charter/692');
        return $answer(static fn (): Response => $as($who, $r)->charter($r, '692'));
    };
    $title = static function (int $who, int $user, mixed $t) use ($request, $answer, $as): array {
        $r = $request(Method::Put, "/groddle/v1/hall-charter/692/titles/{$user}", ['title' => $t]);
        return $answer(static fn (): Response => $as($who, $r)->setTitle($r, '692', (string) $user));
    };

    // == Who may look: members only; no hall, no bookcase ==
    $out['outsider'] = $library(CY);
    $out['unbuilt'] = (static function () use ($request, $answer, $as): array {
        $r = $request(Method::Get, '/groddle/v1/hall-library/697');
        return $answer(static fn (): Response => $as(ADA, $r)->library($r, '697'));
    })();
    $out['empty'] = $library(BEA);

    // == Ada shelves her own book; one page claims Bea wrote it, which never reached Ada ==
    $out['ada'] = $shelve(ADA, ['op' => 'hb-00000000000000a1', 'book' => ['title' => 'Groddle Botany', 'pages' => [
        ['title' => 'Roots', 'body' => "Roots go down.\nMostly.", 'author' => 0],
        ['title' => 'Leaves', 'body' => 'Leaves go up.', 'author' => BEA],
        ['title' => '', 'body' => '', 'author' => 0],
    ]]]);
    $out['adaAgain'] = $shelve(ADA, ['op' => 'hb-00000000000000a1', 'book' => ['title' => 'Something else', 'pages' => [['title' => 'X', 'body' => 'Y', 'author' => 0]]]]);
    // == Bea shelves one with Di's given note, a page that names Cy falsely, and a rude title ==
    $out['bea'] = $shelve(BEA, ['op' => 'hb-00000000000000b1', 'book' => ['title' => '<b>Field</b> fuck notes', 'pages' => [
        ['title' => 'On moss', 'body' => 'Moss grows on the north side.', 'author' => DI],
        ['title' => 'Mine', 'body' => 'I wrote this one.', 'author' => 0],
        ['title' => 'Fake', 'body' => 'Cy never wrote this.', 'author' => CY],
    ], 'cover' => 'plum', 'pic' => 'cherry']]);
    $out['blank'] = $shelve(BEA, ['op' => 'hb-00000000000000b2', 'book' => ['title' => 'Nothing', 'pages' => [['title' => '', 'body' => '  ']]]]);
    $out['bad'] = $shelve(BEA, ['op' => 'nope', 'book' => ['title' => 'T', 'pages' => [['title' => 'a', 'body' => 'b']]]]);
    $out['outsiderShelve'] = $shelve(CY, ['op' => 'hb-00000000000000c1', 'book' => ['title' => 'T', 'pages' => [['title' => 'a', 'body' => 'b']]]]);
    $out['listed'] = $library(DI);

    $adaKey = (string) ($out['ada']['body']['book']['key'] ?? '');
    $beaKey = (string) ($out['bea']['body']['book']['key'] ?? '');
    // == Reading: members, not outsiders ==
    $out['readDi'] = $read(DI, $beaKey);
    $out['readCy'] = $read(CY, $beaKey);
    // == Taking out: the first has it; the same taker again is answered as before; anyone else hears it is gone ==
    $out['takeBea'] = $take(BEA, $adaKey);
    $out['takeBeaAgain'] = $take(BEA, $adaKey);
    $out['takeDi'] = $take(DI, $adaKey);
    $out['afterTake'] = $library(ADA);
    // == Bea puts it back with other words: the site's words and writers stand ==
    // (lane bookcraft, I428) Its cover colour is the one the game sends: Bea gave it a navy cover.
    $out['back'] = $shelve(BEA, ['op' => 'hb-00000000000000b3', 'book' => ['key' => $adaKey, 'title' => 'Mine now', 'pages' => [['title' => 'X', 'body' => 'Y', 'author' => 0]], 'cover' => 'navy', 'pic' => 'mountain_lantern']]);
    // A key Bea never took out is a new book of hers.
    $out['notHers'] = $shelve(BEA, ['op' => 'hb-00000000000000b4', 'book' => ['key' => $beaKey, 'title' => 'Copy', 'pages' => [['title' => 'On moss', 'body' => 'Moss grows on the north side.', 'author' => DI]], 'cover' => 'magenta', 'pic' => 'https://example.com/a.png']]);
    // I428: taken out again and shelved by an older game (no pic sent) it keeps its picture; one taken off goes.
    $take(BEA, $adaKey);
    $out['picOlder'] = $shelve(BEA, ['op' => 'hb-00000000000000b5', 'book' => ['key' => $adaKey, 'title' => 'T', 'pages' => [['title' => 'X', 'body' => 'Y', 'author' => 0]], 'cover' => 'navy']])['body']['book']['pic'] ?? null;
    $take(BEA, $adaKey);
    $out['picOff'] = $shelve(BEA, ['op' => 'hb-00000000000000b6', 'book' => ['key' => $adaKey, 'title' => 'T', 'pages' => [['title' => 'X', 'body' => 'Y', 'author' => 0]], 'cover' => 'navy', 'pic' => '']])['body']['book']['pic'] ?? null;

    // == Titles: the administrator gives them; a member cannot; filtered and short ==
    $out['titleAda'] = $title(ADA, BEA, 'Provost of the Grand Universitarian Faculty');
    $out['titleRude'] = $title(ADA, DI, 'Fuck <i>Archivist</i>');
    $out['titleBea'] = $title(BEA, ADA, 'Dean');
    $out['titleOutsider'] = $title(ADA, CY, 'Guest');
    $out['charter'] = $charter(DI);
    $out['charterCy'] = $charter(CY);
    // == The charter's upgrades: the realtime server's hall_upgrades (a fake answers it; a made-up secret signs it) ==
    $secretFile = (string) tempnam(sys_get_temp_dir(), 'hallbooks');
    file_put_contents($secretFile, str_repeat('hall-books-test-secret-', 3));
    $site->setOption('groddle_realtime_secret_file', $secretFile);
    $server = new Fake(['*' => ['status' => 'ok', 'upgrades' => [
        ['id' => 'garden', 'job' => 'hall692-garden', 'at' => strtotime('2026-11-01 09:00:00 UTC') * 1000],
        ['id' => 'garden', 'job' => 'hall692-garden', 'at' => strtotime('2026-11-28 09:00:00 UTC') * 1000],
        ['id' => 'mining', 'job' => 'hall692-mining', 'at' => strtotime('2026-11-30 15:45:00 UTC') * 1000],
        ['id' => 'moat', 'job' => 'hall692-moat', 'at' => strtotime('2026-11-30 16:00:00 UTC') * 1000],
    ]]]);
    $r = $request(Method::Get, '/groddle/v1/hall-charter/692');
    $out['charterUpgrades'] = $answer(static fn (): Response => (new HallLibrary(new Seams($db, $site, $r, Reader::forUser(DI, $caps, '', 'token-' . DI), $server->http())))->charter($r, '692'));
    $out['charterAsked'] = array_map(static fn ($o): array => ['url' => $o->url, 'body' => json_decode((string) $o->body, true)], $server->sent());
    $site->setOption('groddle_realtime_secret_file', '');
    @unlink($secretFile);
    $out['titleClear'] = $title(ADA, DI, '');

    // == Reports: a member reports a book once ==
    $report = static function (int $who, string $key) use ($request, $answer, $as): array {
        $r = $request(Method::Post, "/groddle/v1/hall-library/books/{$key}/report", ['why' => 'Not nice.']);
        return $answer(static fn (): Response => $as($who, $r)->report($r, $key));
    };
    $out['report'] = $report(DI, $beaKey);
    $out['reportAgain'] = $report(DI, $beaKey);
    $out['reportCy'] = $report(CY, $beaKey);
    $ticket = $db->row('SELECT id FROM ' . $db->table('groddle_tickets') . ' ORDER BY id DESC LIMIT 1');
    $out['ticket'] = $ticket === null ? null : $db->value('SELECT body FROM ' . $db->table('groddle_ticket_messages') . ' WHERE ticket_id = ? ORDER BY id ASC LIMIT 1', [(int) $ticket['id']]);

    // == callfixes (Austin 2026-12-11): a copied page stays a copy on the shelf; a Book taken out and unbound ends its record ==
    $out['copied'] = $shelve(DI, ['op' => 'hb-00000000000000d2', 'book' => ['title' => 'Copies', 'pages' => [
        ['title' => 'Lost', 'body' => 'Have you seen my piggy?', 'author' => 0, 'copier' => 0],
        ['title' => 'Claimed', 'body' => 'Cy never copied this.', 'author' => 0, 'copier' => CY],
        ['title' => 'Plain', 'body' => 'Not a copy.', 'author' => 0],
    ]]]);
    $copyKey = (string) ($out['copied']['body']['book']['key'] ?? '');
    $out['copiedTaken'] = $take(BEA, $copyKey);
    $unbind = static function (int $who, string $key) use ($request, $answer, $as): array {
        $r = $request(Method::Post, "/groddle/v1/hall-library/books/{$key}/unbind");
        return $answer(static fn (): Response => $as($who, $r)->unbindRoute($r, $key));
    };
    $out['unbindShelved'] = $unbind(ADA, $beaKey);
    $out['unbindOther'] = $unbind(DI, $copyKey);
    $out['unbindTaker'] = $unbind(BEA, $copyKey);
    $out['unbindAgain'] = $unbind(BEA, $copyKey);
    $out['unbindLeft'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HallLibrary::BOOKS) . ' WHERE book_key = ?', [$copyKey]);
    $out['unbindKeptShelved'] = (string) $db->value('SELECT status FROM ' . $db->table(HallLibrary::BOOKS) . ' WHERE book_key = ?', [$beaKey]);
    $out['unbindRead'] = $read(BEA, $copyKey);
    $out['unbindCharter'] = $charter(DI);
    $out['unbindLibrary'] = $library(DI);
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
