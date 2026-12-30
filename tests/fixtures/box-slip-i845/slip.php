<?php
/**
 * I845: a seller's few words on a shop box, through the site's own routes and rules (src/BoxSlips.php,
 * LedgerBoxes.php, HallSocial.php) on a throwaway MariaDB database (test_groddle_i845_<hex>, from the site's
 * minn.json, dropped at the end). Prints JSON for tests/box-slip-i845.test.js.
 *
 *   php tests/fixtures/box-slip-i845/slip.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_HALL_FEATURES', true);
define('GRODDLE_REALTIME_SECRET', str_repeat('n', 48));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\BoxSlips;
use Groddle\Minn\Economy;
use Groddle\Minn\Groups;
use Groddle\Minn\HallSocial;
use Groddle\Minn\HomeStreet;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerBoxes;
use Groddle\Minn\LedgerHall;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Neighbours;
use Groddle\Minn\TicketStore;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;

const PREFIX = 'wp_';
const ADMIN = 1;
const OWNER = 7;
const BO = 9;
const CY = 11;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_i845_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $now = time();
    $stamp = gmdate('Y-m-d H:i:s', $now);
    $box = static fn (int $id, string $class, int $n): array => ['id' => $id, 'classTsid' => 'bag_furniture_sdb', 'x' => 100 * $id, 'y' => 500, 'slip' => 'From the save itself', 'display' => ['classTsid' => $class, 'count' => $n]];
    $save = static function (int $id, array $placed) use ($box): string {
        $state = ['inventory' => $id === BO ? ['apple' => 9, 'plum' => 9] : (object) [], 'player' => ['currants' => 1000, 'level' => 20],
            'systems' => ['home' => ['owned' => true], 'features' => ['homes' => ['decor' => ['placed' => $placed, 'storage' => (object) []], 'towerDecor' => [['placed' => $id === OWNER ? [$box(1, 'plum', 2)] : [], 'storage' => (object) []]]]]]];
        return (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
    };
    $stock = static fn (int $cherries, string $class = 'cherry'): array => $cherries > 0 ? [$box(4, $class, $cherries), $box(5, 'apple', 5)] : [['id' => 4, 'classTsid' => 'bag_furniture_sdb', 'x' => 400, 'y' => 500], $box(5, 'apple', 5)];
    foreach ([ADMIN => 'Admin', OWNER => 'Ola', BO => 'Bo', CY => 'Cy'] as $id => $n) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, display_name, user_registered) VALUES (?, ?, ?, ?)', [$id, "player-{$id}", $n, $stamp]);
        $db->execute('INSERT INTO ' . $db->table('groddle_players') . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $n, strtolower($n), $stamp]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $save($id, $id === OWNER ? $stock(3) : []), $stamp]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    $run(function () use ($ledger, $now): void {
        foreach ([OWNER, BO, CY] as $id) {
            $ledger->lock($id, $now);
        }
    });

    $caps = Capabilities::fromDb($db);
    $server = new Fake(['*' => static fn () => ['status' => 'ok']]);
    $as = static function (int $who, Method $method, string $path, array $body, callable $call) use ($db, $site, $caps, $server): array {
        $r = new Request($method, $path, [], [], [], $body === [] ? '' : (string) json_encode($body), true, 'groddle.test');
        try {
            $res = $call(new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'token-' . $who), $server->http()), $r);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $op = static fn (string $p): string => $p . '-' . bin2hex(random_bytes(8));

    // == A Storage Display Box at home and on a Tower floor ==
    $price = static fn (int $who, array $body): array => $as($who, Method::Put, '/groddle/v1/homes/boxes', $body, static fn (Seams $s, Request $r) => (new LedgerBoxes($s))->priceRoute($r));
    $street = static fn (int $who): array => array_column($as($who, Method::Get, '/groddle/v1/homes/7/street', [], static fn (Seams $s, Request $r) => (new HomeStreet($s))->street($r, '7'))['boxes'] ?? [], null, 'uid');
    $mine = static fn (): array => array_column(LedgerBoxes::mine($db, OWNER)['boxes'], null, 'uid');
    $row = static fn (int $uid) => $db->value('SELECT slip FROM ' . $db->table(LedgerBoxes::TABLE) . ' WHERE owner_id = 7 AND uid = ?', [$uid]);
    $buy = static fn (int $who, int $uid, int $n, int $cost, string $id) => $run(fn () => LedgerBoxes::buy($db, $ledger, $id, $who, OWNER, $uid, $n, $cost, time()));
    $restock = static fn (array $placed) => $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET data = ? WHERE user_id = 7', [$save(OWNER, $placed)]);
    $report = static fn (int $who, int $uid, array $body = []): array => $as($who, Method::Post, "/groddle/v1/homes/7/boxes/{$uid}/slip/report", $body, static fn (Seams $s, Request $r) => (new BoxSlips($s))->homeRoute($r, '7', (string) $uid));
    $tower = LedgerBoxes::towerUid(0, 1);

    $words = "  Picked from\nmy <b>own</b> tree\u{202E} this\u{0007} morning  ";
    $out['set'] = $price(OWNER, ['uid' => 4, 'price' => 5, 'slip' => $words]);
    $out['shown'] = $street(BO)[4] ?? null;
    $out['older'] = ['answer' => $price(OWNER, ['uid' => 4, 'price' => 6])['http'], 'slip' => $row(4)];
    $out['filtered'] = $price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => 'What the fuck'])['boxes'][0]['slip'] ?? null;
    $out['long'] = mb_strlen((string) ($price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => str_repeat('ab ', 100)])['boxes'][0]['slip'] ?? ''));
    $out['odd'] = [$price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => ['x' => 1]])['http'], $row(4)];
    $price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => 'Sweet ones']);
    // Another player's call names a box of their own, never the owner's.
    $out['notTheirs'] = [$price(BO, ['uid' => 4, 'price' => 1, 'slip' => 'Mine now'])['http'], $row(4)];
    $out['tower'] = [$price(OWNER, ['uid' => $tower, 'price' => 2, 'slip' => 'From the third floor'])['http'], $street(BO)[$tower]['slip'] ?? null];
    // The save's own words on a box's row never reach a visitor.
    $out['saveWords'] = str_contains((string) json_encode(Neighbours::homesSlice(Neighbours::state($db, OWNER))), 'From the save itself');

    // Two buyers and the last ones: the slip goes with the last, and a buy asked again leaves the next slip alone.
    $first = $op('sdb');
    $out['buyTwo'] = [$buy(BO, 4, 2, 6, $op('sdb'))['stock'], $row(4)];
    $out['buyLast'] = [$buy(BO, 4, 1, 6, $first)['status'], $row(4)];
    $out['buyLate'] = $buy(CY, 4, 1, 6, $op('sdb'))['why'] ?? null;
    $out['soldOut'] = ['shown' => $street(BO)[4] ?? null, 'mine' => $mine()[4]['slip'] ?? null];
    // (The owner's save hears of the sales, then the box is filled again.)
    $db->execute('UPDATE ' . $db->table(Ledger::TRADES) . " SET a_applied_at = ? WHERE trade_id LIKE 'sdb-%-o'", [$stamp]);
    $db->execute('INSERT INTO ' . $db->table(Ledger::ITEMS) . " (user_id, class_tsid, count) VALUES (7, 'cherry', 4) ON DUPLICATE KEY UPDATE count = 4");
    $restock($stock(4));
    $out['refilled'] = [$price(OWNER, ['uid' => 4, 'price' => 6])['http'], $row(4)];
    $price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => 'A new batch']);
    $out['buyAgain'] = [$buy(BO, 4, 1, 6, $first)['again'] ?? null, $row(4)];
    // An emptied box is stopped by its owner's game; stopping takes the slip off.
    $price(OWNER, ['uid' => 4, 'price' => 0]);
    $out['stopped'] = [$row(4), $price(OWNER, ['uid' => 4, 'price' => 6])['http'], $row(4)];
    // Another item in the box, priced by an older game that says nothing of slips.
    $price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => 'About cherries']);
    $db->execute('INSERT INTO ' . $db->table(Ledger::ITEMS) . " (user_id, class_tsid, count) VALUES (7, 'plum', 9) ON DUPLICATE KEY UPDATE count = 9");
    $restock($stock(4, 'plum'));
    $out['otherItem'] = ['shown' => $street(BO)[4] ?? null, 'priced' => $price(OWNER, ['uid' => 4, 'price' => 6])['http'], 'slip' => $row(4), 'then' => $street(BO)[4] ?? null];

    // == Report ==
    $price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => 'Mean words']);
    $out['report'] = $report(BO, 4, ['why' => 'rude', 'saw' => 'Mean words']);
    $out['reportAgain'] = $report(BO, 4, ['saw' => 'Mean words']);
    $out['reportOwn'] = $report(OWNER, 4);
    // Changed while the report was written: the log has the words seen, and words nobody wrote are not reported.
    $price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => 'Nice words']);
    $out['reportSeen'] = $report(CY, 4, ['saw' => 'Mean words']);
    $out['reportFalse'] = $report(BO, 4, ['saw' => 'Words he never wrote']);
    $text = static fn (?int $ticket) => $db->value('SELECT body FROM ' . $db->table(TicketStore::MESSAGES) . ' WHERE ticket_id = ? ORDER BY id LIMIT 1', [(int) $ticket]);
    $out['tickets'] = [$text($out['report']['ticket'] ?? 0), $text($out['reportSeen']['ticket'] ?? 0), $text($out['reportFalse']['ticket'] ?? 0)];
    $price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => '']);
    $out['reportNone'] = $report(BO, 4, ['saw' => 'Never there']);
    $db->execute('INSERT INTO ' . $db->table('groddle_ignores') . ' (user_id, ignored_id, added_at) VALUES (7, 11, ?)', [$stamp]);
    $out['reportBlocked'] = $report(CY, 4, ['saw' => 'Mean words']);

    // == An administrator takes one off ==
    $price(OWNER, ['uid' => 4, 'price' => 6, 'slip' => 'Mean words']);
    $ticket = (int) ($out['report']['ticket'] ?? 0);
    $remove = static fn (string $slip): array => $as(ADMIN, Method::Post, '/groddle/v1/admin/slip_remove', ['ticket' => $ticket, 'slip' => $slip], static fn (Seams $s, Request $r) => (new BoxSlips($s))->removeRoute($r));
    $out['thread'] = BoxSlips::forContext($db, TicketStore::contextOf((array) (new TicketStore($db))->find($ticket)));
    $out['removeOther'] = $remove('Some other words');
    $out['remove'] = $remove('Mean words');
    $out['removed'] = ['slip' => $row(4), 'selling' => $mine()[4]['selling'] ?? null, 'price' => $mine()[4]['price'] ?? null, 'status' => (new TicketStore($db))->find($ticket)['status'], 'action' => $db->value('SELECT kind FROM ' . $db->table('groddle_admin_actions') . ' ORDER BY id DESC LIMIT 1')];

    // == A Group Hall's shop box: Bo is the group's administrator and stocks it ==
    $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (name, name_key, description, mode, created_by, created_at) VALUES ('Sunday Club', 'sunday club', '', 'public', 9, ?)", [$stamp]);
    $gid = $db->insertId();
    foreach ([BO => 'admin', CY => 'officer'] as $id => $role) {
        $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . ' (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)', [$gid, $id, $role, $stamp]);
    }
    $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES ('job-g-692-1', '692', ?, 9, 200, 'built', ?, ?)", [$gid, $stamp, $stamp]);
    $hall = static fn (int $who, string $fn, array $body = [], Method $m = Method::Post): array => $as($who, $m, "/groddle/v1/halls/{$gid}/boxes/2", $body, static fn (Seams $s, Request $r) => (new HallSocial($s))->{$fn}($r, (string) $gid, '2'));
    $hallBox = static fn (int $who): array => array_column(HallSocial::boxes($db, $gid, $who), null, 'uid')[2];
    $hallRow = static fn () => $db->value('SELECT slip FROM ' . $db->table(HallSocial::BOXES_TABLE) . ' WHERE group_id = ? AND uid = 2', [$gid]);
    $hallReport = static fn (int $who, array $body): array => $as($who, Method::Post, "/groddle/v1/halls/{$gid}/boxes/2/slip/report", $body, static fn (Seams $s, Request $r) => (new BoxSlips($s))->hallRoute($r, (string) $gid, '2'));
    $hallBuy = static fn (int $n): array => $run(fn () => HallSocial::buy($db, $ledger, Economy::shared(), $op('hsdb'), OWNER, $gid, 2, $n, 5, time()));
    $out['hallEmpty'] = [$hall(BO, 'priceRoute', ['price' => 5, 'slip' => 'Nothing in it'], Method::Put)['http'], $hallRow()];
    $hall(BO, 'stockRoute', ['op' => $op('hb'), 'class' => 'apple', 'n' => 4]);
    $out['hallSet'] = [$hall(BO, 'priceRoute', ['price' => 5, 'slip' => $words], Method::Put)['http'], $hallBox(OWNER)];
    $out['hallTheirs'] = [$hall(CY, 'priceRoute', ['price' => 5, 'slip' => 'Cy was here'], Method::Put)['http'], $hallRow()];
    $out['hallOlder'] = [$hall(BO, 'priceRoute', ['price' => 5], Method::Put)['http'], $hallRow()];
    $out['hallMax'] = $as(OWNER, Method::Get, "/groddle/v1/halls/{$gid}", [], static fn (Seams $s, Request $r) => (new HallSocial($s))->show($r, (string) $gid))['slips'] ?? null;
    $out['hallReport'] = $hallReport(OWNER, ['seller' => BO, 'saw' => $hallRow()]);
    $out['hallReportOwn'] = $hallReport(BO, ['seller' => BO, 'saw' => $hallRow()]);
    $out['hallTicket'] = $text($out['hallReport']['ticket'] ?? 0);
    $out['hallBuy'] = [$hallBuy(3)['stock'], $hallRow() !== null, $hallBuy(1)['stock'], $hallRow(), $hallBuy(1)['why'] ?? null];
    $hall(BO, 'stockRoute', ['op' => $op('hb'), 'class' => 'plum', 'n' => 2]);
    $hall(BO, 'priceRoute', ['price' => 5, 'slip' => 'Plums'], Method::Put);
    $out['hallGiven'] = [$hall(BO, 'priceRoute', ['price' => 0, 'free' => 2, 'slip' => 'Plums'], Method::Put)['http'], $hallRow()];
    $hall(BO, 'priceRoute', ['price' => 5, 'slip' => 'Plums'], Method::Put);
    $hall(BO, 'takeRoute', ['op' => $op('hb'), 'n' => 2]);
    $out['hallTaken'] = $hallRow();
    $hall(BO, 'stockRoute', ['op' => $op('hb'), 'class' => 'plum', 'n' => 2]);
    $hall(BO, 'priceRoute', ['price' => 5, 'slip' => 'Plums'], Method::Put);
    $run(fn () => HallSocial::memberLeft($db, $gid, BO, time()));
    $out['hallLeft'] = $hallRow();
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['droppedDb'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
