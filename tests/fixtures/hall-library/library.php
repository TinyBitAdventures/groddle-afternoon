<?php
/**
 * lane library408 (idea I408): a Group Hall's Library on the site (groddle-afternoon-site src/HallLibrary.php):
 * its three bays of sixty, the Bookcase's Books carried into the first, bays 2 and 3 only once the realtime
 * server says the Library is built, bay names from the administrator and officers. Run against a throwaway
 * MariaDB database (test_groddle_hallbooks_<hex>, made here and dropped at the end) with made-up players, a
 * group and a built hall. Prints what each call answered as JSON (tests/hall-library.test.js).
 *
 *   php tests/fixtures/hall-library/library.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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
use Groddle\Minn\HallSocial;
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
const BEA = 941;   // an officer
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
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'officer', ?)", [$gid, BEA, '2026-11-21 10:00:00']);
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

    $bay = static function (int $who, mixed $n, mixed $name) use ($request, $answer, $as): array {
        $r = $request(Method::Put, "/groddle/v1/hall-library/692/bays/{$n}", ['name' => $name]);
        return $answer(static fn (): Response => $as($who, $r)->nameBayRoute($r, '692', (string) $n));
    };
    $book = static fn (string $op, string $title, int $bay = 0): array => ['op' => $op, 'book' => ['title' => $title, 'pages' => [['title' => 'p', 'body' => "{$title}'s words.", 'author' => 0]]]] + ($bay > 0 ? ['bay' => $bay] : []);
    $books = $db->table(HallLibrary::BOOKS);
    // Books shelved straight into the table (as many as a test needs), on bay `n` (null: no bay named, as before the Library).
    $fill = static function (int $count, ?int $n, string $prefix) use ($db, $books, $gid, $at, $now): void {
        for ($i = 0; $i < $count; $i++) {
            $cols = 'book_key, group_id, job_id, title, pages, authors, page_count, poster_id, shelved_at, status' . ($n === null ? '' : ', bay');
            $vals = [sprintf('%s%013x', $prefix, $i), $gid, '692', "Old {$prefix} {$i}", '[{"title":"p","body":"b","author":' . ADA . '}]', (string) ADA, 1, ADA, $at($now - 7200 + $i), 'shelved'];
            if ($n !== null) {
                $vals[] = $n;
            }
            $db->execute("INSERT INTO {$books} ({$cols}) VALUES (" . implode(', ', array_fill(0, count($vals), '?')) . ')', $vals);
        }
    };

    // == The Bookcase's Books from before the Library (no bay named): its first bay, nothing moved ==
    $fill(2, null, 'aaa');
    $out['carried'] = $library(DI);
    // == The Bookcase full (60): the Bookcase's words; a bay past it needs the realtime server ==
    $fill(58, null, 'bbb');
    $out['bookcaseFull'] = $shelve(BEA, $book('hb-0000000000000f01', 'One too many'));
    $out['bay1Full'] = $shelve(BEA, $book('hb-0000000000000f02', 'One too many', 1));
    $out['bay2Offline'] = $shelve(BEA, $book('hb-0000000000000f03', 'Second shelf', 2));
    $out['bay9'] = $shelve(BEA, $book('hb-0000000000000f04', 'Nowhere', 9));

    // A Book of the Bookcase's taken out (it goes back into bay 3 below).
    $taken = $take(DI, sprintf('aaa%013x', 0));

    // == The realtime server answers (a fake; a made-up secret signs it) ==
    $secretFile = (string) tempnam(sys_get_temp_dir(), 'hallbooks');
    file_put_contents($secretFile, str_repeat('hall-library-test-secret', 3));
    $site->setOption('groddle_realtime_secret_file', $secretFile);
    $serve = static function (int $who, array $answerJson, Closure $call) use ($db, $site, $caps): array {
        $server = new Fake(['*' => $answerJson]);
        $http = $server->http();
        $out = $call(static fn (Request $r): HallLibrary => new HallLibrary(new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'token-' . $who), $http)));
        $out['asked'] = array_map(static fn ($o): array => ['url' => $o->url, 'body' => json_decode((string) $o->body, true)], $server->sent());
        return $out;
    };
    $shelveVia = static function (int $who, array $answerJson, array $body) use ($serve, $request, $answer): array {
        return $serve($who, $answerJson, static function (Closure $lib) use ($request, $answer, $body): array {
            $r = $request(Method::Post, '/groddle/v1/hall-library/692/shelve', $body);
            return $answer(static fn (): Response => $lib($r)->shelveRoute($r, '692'));
        });
    };
    $garden = ['status' => 'ok', 'upgrades' => [['id' => 'garden', 'job' => 'hall692-garden', 'at' => ($now - 3600) * 1000]]];
    $built = ['status' => 'ok', 'upgrades' => [['id' => 'garden', 'job' => 'hall692-garden', 'at' => ($now - 3600) * 1000], ['id' => 'library', 'job' => 'hall692-library', 'at' => ($now - 60) * 1000]]];
    $out['bay2NoLibrary'] = $shelveVia(BEA, $garden, $book('hb-0000000000000f05', 'Second shelf', 2));
    $out['bay2'] = $shelveVia(DI, $built, $book('hb-0000000000000f06', 'Second shelf', 2));
    $fill(59, 2, 'ccc');
    $out['bay2Full'] = $shelveVia(DI, $built, $book('hb-0000000000000f07', 'Too many', 2));
    $out['bay3'] = $shelveVia(DI, $built, $book('hb-0000000000000f08', 'Third shelf', 3));
    $out['backTo3'] = $shelveVia(DI, $built, ['op' => 'hb-0000000000000f09', 'bay' => 3, 'book' => ['key' => sprintf('aaa%013x', 0), 'title' => 'x', 'pages' => [['title' => 'x', 'body' => 'y', 'author' => 0]]]]);
    $out['takenWas'] = $taken['body']['status'] ?? null;
    // Bay 1 has room again: the Bookcase's own words still say a full bay when it fills.
    $out['full'] = $library(ADA);

    // The charter lists the Library among the upgrades.
    $out['charterLibrary'] = $serve(DI, $built, static function (Closure $lib) use ($request, $answer): array {
        $r = $request(Method::Get, '/groddle/v1/hall-charter/692');
        return $answer(static fn (): Response => $lib($r)->charter($r, '692'));
    });
    $site->setOption('groddle_realtime_secret_file', '');
    @unlink($secretFile);

    // == Bay names: the administrator and officers; filtered, one short line ==
    $out['nameOfficer'] = $bay(BEA, 1, 'Natural History of Groddle and Beyond');
    $out['nameAdmin'] = $bay(ADA, 2, 'Fuck <b>Poems</b>');
    $out['nameAdmin3'] = $bay(ADA, 3, 'Maps');
    $out['nameMember'] = $bay(DI, 1, 'Mine');
    $out['nameOutsider'] = $bay(CY, 1, 'Mine');
    $out['nameBad'] = $bay(ADA, 4, 'Four');
    $out['nameClear'] = $bay(BEA, 3, '');
    $out['named'] = $library(DI);
    $out['namedCy'] = $library(CY);

    // == Open House read-only Library access (Austin 2026-12-28 Option A): visitors may browse/read while open, never shelve/take/rename; once closed, blocked again ==
    $catalog = static function (int $who) use ($answer, $as): array {
        $r = new Request(Method::Get, '/groddle/v1/hall-library/692', ['catalog' => '1'], [], [], '', true, 'groddle.test');
        return $answer(static fn (): Response => $as($who, $r)->library($r, '692'));
    };
    $db->execute('INSERT INTO ' . $db->table(HallSocial::TABLE) . ' (group_id, open_until, updated_at) VALUES (?, ?, ?)', [$gid, $at($now + 3600), $at($now)]);
    $out['catalogMember'] = $catalog(DI);
    $out['catalogCy'] = $catalog(CY);
    $out['readCy'] = $read(CY, sprintf('aaa%013x', 1));
    $out['shelveCyOpen'] = $shelve(CY, $book('hb-0000000000000f10', 'Visitor book', 1));
    $out['takeCyOpen'] = $take(CY, sprintf('aaa%013x', 1));
    $out['nameCyOpen'] = $bay(CY, 1, 'Visitor Bay');
    // Close Open House and remove DI from the group: both visitor and ex-member are blocked again.
    $db->execute('UPDATE ' . $db->table(HallSocial::TABLE) . ' SET open_until = NULL WHERE group_id = ?', [$gid]);
    $db->execute('DELETE FROM ' . $db->table(Groups::MEMBERS) . ' WHERE group_id = ? AND user_id = ?', [$gid, DI]);
    $out['catalogCyClosed'] = $catalog(CY);
    $out['readCyClosed'] = $read(CY, sprintf('aaa%013x', 1));
    $out['catalogLeft'] = $catalog(DI);
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
