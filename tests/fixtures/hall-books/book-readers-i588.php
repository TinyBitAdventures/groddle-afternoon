<?php
/**
 * I588: how many players have read a Book (groddle-afternoon-site src/BookReaders.php, src/Books.php readRoute
 * and bookRoute), run against a throwaway MariaDB database (test_groddle_bookread_<hex>, made here and dropped
 * at the end) with made-up players; prints what each call answered as JSON (tests/book-readers-i588.test.js).
 *
 *   php tests/fixtures/hall-books/book-readers-i588.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_HALL_FEATURES', true);
// A made-up secret: the marks are keyed with the site's (StripeKeys::material).
define('GRODDLE_SECRETS_KEY', 'fixture-fixture-fixture-fixture-fixture-0001');
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\BookReaders;
use Groddle\Minn\Books;
use Groddle\Minn\Characters;
use Groddle\Minn\Groups;
use Groddle\Minn\HallLibrary;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerHall;
use Groddle\Minn\Logins;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\RestError;

const PREFIX = 'wp_';
const ADA = 960;   // binds and publishes the Book, locks it; in the Scholars, their administrator
const BEA = 961;   // wrote its second page; holds it after Ada; a member of the Scholars
const CY = 962;    // in no group, knows the key

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_bookread_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    unset($manifest['tables']['groddle_book_readers']);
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
    $people = [ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy'];
    for ($i = 0; $i < 8; $i++) {
        $people[1000 + $i] = 'Zz Reader ' . $i;
    }
    foreach ($people as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        $db->execute('INSERT INTO ' . $db->table(Ledger::TABLE) . " (user_id, currants, budget, budget_at, seeded, updated_at) VALUES (?, 0, 0, ?, 'migrated', ?)", [$id, $now, $at($now)]);
        $db->execute('INSERT INTO ' . $db->table(Ledger::ITEMS) . " (user_id, class_tsid, count) VALUES (?, 'book', 10)", [$id]);
    }
    // The Scholars (Ada and Bea) and their hall on Archimedes Acres (job 692).
    $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (name, name_key, description, mode, created_by, created_at) VALUES ('Zz Scholars', 'zz scholars', 'A university.', 'public', ?, ?)", [ADA, '2026-11-20 10:00:00']);
    $gid = $db->insertId();
    $members = $db->table(Groups::MEMBERS);
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$gid, ADA, '2026-11-20 10:00:00']);
    $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", [$gid, BEA, '2026-11-21 10:00:00']);
    $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES ('job-g-1', '692', ?, ?, 200, 'built', ?, ?)", [$gid, ADA, '2026-11-25 09:00:00', '2026-11-26 12:30:00']);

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
    $seams = static fn (int $who, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'token-' . $who));

    $publish = static function (int $who, array $body) use ($request, $answer, $seams): array {
        $r = $request(Method::Post, '/groddle/v1/books', $body);
        return $answer(static fn (): Response => (new Books($seams($who, $r)))->publishRoute($r));
    };
    $read = static function (int $who, string $key) use ($request, $answer, $seams): array {
        $r = $request(Method::Get, "/groddle/v1/books/{$key}");
        return $answer(static fn (): Response => (new Books($seams($who, $r)))->bookRoute($r, $key));
    };
    $unbind = static function (int $who, string $key) use ($request, $answer, $seams): array {
        $r = $request(Method::Post, "/groddle/v1/hall-library/books/{$key}/unbind");
        return $answer(static fn (): Response => (new HallLibrary($seams($who, $r)))->unbindRoute($r, $key));
    };
    $shelve = static function (int $who, array $body) use ($request, $answer, $seams): array {
        $r = $request(Method::Post, '/groddle/v1/hall-library/692/shelve', $body);
        return $answer(static fn (): Response => (new HallLibrary($seams($who, $r)))->shelveRoute($r, '692'));
    };
    $books = $db->table(HallLibrary::BOOKS);
    $pages = static fn (string $key): array => json_decode((string) $db->value("SELECT pages FROM {$books} WHERE book_key = ?", [$key]), true);
    $turn = static function (int $who, string $key) use ($request, $answer, $seams): array {
        $r = $request(Method::Post, "/groddle/v1/books/{$key}/read");
        return $answer(static fn (): Response => (new Books($seams($who, $r)))->readRoute($r, $key));
    };
    // What the site says of the readers to $who: 'nothing', null (a few) or the number.
    $told = static function (int $who, string $key) use ($read): mixed {
        $b = $read($who, $key)['body'];
        return array_key_exists('readers', $b) ? $b['readers'] : 'nothing';
    };

    $made = $publish(ADA, ['op' => 'bk-00000000000000d1', 'book' => ['title' => 'Groddle Botany', 'pages' => [
        ['title' => 'Roots', 'body' => 'Roots go down.', 'author' => 0],
        ['title' => 'Leaves', 'body' => 'Leaves go up.', 'author' => 0],
    ]]]);
    $key = (string) ($made['body']['book']['key'] ?? '');
    $p = $pages($key);
    $p[1]['author'] = BEA;
    $db->execute("UPDATE {$books} SET pages = ?, authors = ? WHERE book_key = ?", [json_encode($p), ADA . ',' . BEA, $key]);
    $table = $db->table(BookReaders::TABLE);

    // == Before the table is there: the Book opens as it did ==
    $out['noTable'] = ['status' => $read(ADA, $key)['status'], 'told' => $told(ADA, $key)];
    $conn->query("CREATE TABLE {$table} (book_key char(16) NOT NULL, reader char(32) NOT NULL, PRIMARY KEY (book_key,reader)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $n = static fn (): int => (int) $db->value("SELECT COUNT(*) FROM {$table}");

    // == Counting: once a player, never a writer; every answer the same ==
    $out['answers'] = [$turn(ADA, $key), $turn(BEA, $key), $turn(1000, $key), $turn(1000, $key)];
    $out['after one'] = $n();
    // Two characters of one login are one player; a writer's other character is the writer.
    $logins = $db->table(Logins::TABLE);
    $db->execute("INSERT INTO {$logins} (user_id, login_id, created_at) VALUES (?, ?, ?), (?, ?, ?)", [1001, 1000, $at($now), 1002, ADA, $at($now)]);
    $turn(1001, $key);
    $turn(1002, $key);
    $out['after alternates'] = $n();
    $turn(1003, $key);
    $turn(1004, $key);
    $turn(1005, $key);
    $out['four'] = ['kept' => $n(), 'writer' => $told(ADA, $key)];
    $turn(1006, $key);
    $out['five'] = ['ada' => $told(ADA, $key), 'bea' => $told(BEA, $key), 'reader' => $told(1000, $key), 'cy' => $told(CY, $key)];
    // An administrator who did not write in it is told nothing.
    $db->execute('UPDATE ' . $db->table('usermeta') . ' SET meta_value = ? WHERE user_id = ?', [serialize(['administrator' => true]), CY]);
    $out['admin'] = $told(CY, $key);
    $out['missing'] = $turn(CY, 'ffffffffffffffff')['status'];

    // == What is kept: scrambled marks, different from Book to Book ==
    $other = $publish(ADA, ['op' => 'bk-00000000000000d2', 'book' => ['title' => 'Another', 'pages' => [['title' => 'One', 'body' => 'Words.', 'author' => 0]]]]);
    $key2 = (string) $other['body']['book']['key'];
    $turn(1000, $key2);
    $marks = static fn (string $k): array => array_column($db->rows("SELECT reader FROM {$table} WHERE book_key = ?", [$k]), 'reader');
    $out['marks'] = ['columns' => array_column($db->rows("SHOW COLUMNS FROM {$table}"), 'Field'), 'hex' => array_filter($marks($key), static fn (string $m): bool => preg_match('/^[0-9a-f]{32}$/', $m) !== 1) === [], 'shared' => array_intersect($marks($key), $marks($key2)), 'plain' => in_array(substr(hash('sha256', "{$key}\n1000"), 0, 32), $marks($key), true)];

    // == A reader who then writes in it is a writer: told the number, and out of it ==
    $p = $pages($key);
    $p[] = ['title' => 'Buds', 'body' => 'Buds wait.', 'author' => 1003];
    $db->execute("UPDATE {$books} SET pages = ? WHERE book_key = ?", [json_encode($p), $key]);
    $out['became a writer'] = [$told(1003, $key), $told(ADA, $key)];

    // == Unbound: its marks go with it ==
    $db->execute("UPDATE {$books} SET status = 'taken', taker_id = ? WHERE book_key = ?", [ADA, $key]);
    $out['unbound'] = [$unbind(ADA, $key)['body']['status'] ?? null, count($marks($key)), count($marks($key2))];

    // == Saying it over and over is slowed down ==
    $last = 200;
    for ($i = 0; $i < 60 && $last === 200; $i++) {
        $last = $turn(1007, $key2)['status'];
    }
    $out['slowed'] = $last;
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
