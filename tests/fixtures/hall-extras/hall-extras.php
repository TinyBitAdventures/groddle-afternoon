<?php
/**
 * Group halls stage 3 on the site (src/HallExtras.php, lane hallident): a group's bank, the hall's
 * hopper and the crest, against a throwaway MariaDB database (test_groddle_hallext_<hex>), made from
 * the site's minn.json; a fake answers the site's signed calls to the realtime server. The players
 * are made-up fixtures. tests/hall-extras-site.test.js runs it.
 *
 *   php hall-extras.php <engine public/minn> <site> <host> <user> <pass> all
 *       the whole story in one process; prints JSON and drops the database
 *   php hall-extras.php <engine> <site> <host> <user> <pass> setup
 *       makes and seeds a database for the race checks and prints {db, gid}; it is kept
 *   php hall-extras.php <engine> <site> <host> <user> <pass> act <db> <gid> <deposit|withdraw|run> <actor> <n> <op>
 *       one move in its own process and transaction (the race workers); prints the answer
 *   php hall-extras.php <engine> <site> <host> <user> <pass> peek <db> <gid>
 *       the balance, the ledger lines, the players' currants, the hopper
 *   php hall-extras.php <engine> <site> <host> <user> <pass> drop <db>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
$mode = $argv[6] ?? 'all';
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_HALL_FEATURES', true);
// Stage 3's switch, on by default since v0.100.0; HALL_EXTRAS_OFF=1 throws the kill switch (define false).
define('GRODDLE_HALL_EXTRAS', getenv('HALL_EXTRAS_OFF') !== '1');
define('GRODDLE_REALTIME_SECRET', 'hall-extras-test-secret-hall-extras-test-secret');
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
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerHall;
use Groddle\Minn\LedgerMail;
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
const SECRET = 'hall-extras-test-secret-hall-extras-test-secret';
const ADA = 940;   // made the Sunday Club: its founder
const BEA = 941;   // a member
const CY = 942;    // a member Ada names an officer
const DI = 943;    // not in it
const ED = 944;    // a member who knows Woodworking

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function dbFor(mysqli $conn): Db
{
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    return new Db($conn, PREFIX);
}

/** Makes the tables and the players; returns the Sunday Club's id (hall 692) and the No Hall group's. */
function seed(mysqli $conn, string $extension): array
{
    $db = dbFor($conn);
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    (new Site($db))->setOption('home', 'https://groddle.test');
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $packs = [
        ADA => [['plank' => 40, 'fuel_cell' => 2, 'apple' => 5], 2000, ['woodworking_1']],
        BEA => [['plank' => 12], 500, []],
        CY => [['plank' => 4], 100, []],
        DI => [['plank' => 4], 1000, ['woodworking_1']],
        ED => [['plank' => 8, 'fuel_cell' => 1], 50, ['woodworking_1']],
    ];
    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy', DI => 'Zz Di', ED => 'Zz Ed'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        [$inv, $currants, $skills] = $packs[$id];
        $state = ['inventory' => (object) $inv, 'player' => ['currants' => $currants], 'systems' => ['features' => [], 'skills' => ['learned' => $skills]]];
        $save = json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $save, $at($now)]);
    }
    $groups = $db->table(Groups::TABLE);
    $members = $db->table(Groups::MEMBERS);
    $group = static function (string $gname, int $by, array $join, ?string $job) use ($db, $groups, $members, $at, $now): int {
        $db->execute("INSERT INTO {$groups} (name, name_key, description, mode, created_by, created_at) VALUES (?, ?, '', 'public', ?, ?)", [$gname, strtolower($gname), $by, $at($now - 5000)]);
        $id = $db->insertId();
        $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$id, $by, $at($now - 5000)]);
        foreach ($join as $i => $who) {
            $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)", [$id, $who, $who === CY ? 'officer' : 'member', $at($now - 4000 + $i * 100)]);
        }
        if ($job !== null) {
            $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES (?, ?, ?, ?, 200, 'built', ?, ?)", ["job-g-{$job}-{$id}", $job, $id, $by, $at($now - 3000), $at($now - 2000)]);
        }
        return $id;
    };
    $sun = $group('Sunday Club', ADA, [BEA, CY, ED], '692');
    $none = $group('No Hall', DI, [], null);
    $db->execute('INSERT INTO ' . $db->table(HallLibrary::TITLES) . ' (group_id, user_id, title, set_by, set_at) VALUES (?, ?, ?, ?, ?)', [$sun, BEA, 'Head Gardener', ADA, $at($now - 1000)]);
    return [$sun, $none];
}

function peek(Db $db, int $gid): array
{
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $players = [];
    foreach ([ADA, BEA, CY, DI, ED] as $id) {
        $p = $ledger->peek($id);
        $players[$id] = ['currants' => $p['currants'] ?? null, 'items' => $p['items'] ?? []];
    }
    return [
        'balance' => (int) ($db->value('SELECT balance FROM ' . $db->table(HallExtras::TABLE) . ' WHERE group_id = ?', [$gid]) ?? 0),
        'log' => $db->rows('SELECT actor_id, kind, amount, balance, why FROM ' . $db->table(HallExtras::BANK_LOG) . ' WHERE group_id = ? ORDER BY id', [$gid]),
        'players' => $players,
        'pool' => $db->rows('SELECT user_id, class_tsid, n FROM ' . $db->table(HallExtras::POOL) . ' WHERE group_id = ? ORDER BY id', [$gid]),
        'trades' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Ledger::TRADES) . " WHERE trade_id LIKE 'hbk-%' OR trade_id LIKE 'hpl-%'"),
    ];
}

$root = connect($host, $user, $pass);

if ($mode === 'setup') {
    $name = 'test_groddle_hallext_' . bin2hex(random_bytes(4));
    $root->query("CREATE DATABASE `{$name}`");
    [$sun] = seed(connect($host, $user, $pass, $name), $extension);
    $db = dbFor(connect($host, $user, $pass, $name));
    // A bank of 1,000 from Ada, and a hopper of planks from three members, for the workers to race over.
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, fn () => HallExtras::deposit($db, $ledger, 'hbk-' . bin2hex(random_bytes(8)), $sun, ADA, 1000, time()));
    foreach ([[ADA, 'plank', 20], [BEA, 'plank', 12], [ED, 'fuel_cell', 1]] as [$who, $class, $n]) {
        Ledger::atomically($db, fn () => HallExtras::move($db, $ledger, 'hpl-' . bin2hex(random_bytes(8)), $sun, $who, 'put', $class, $n, time()));
    }
    echo json_encode(['db' => $name, 'gid' => $sun]) . "\n";
    exit(0);
}
if ($mode === 'act') {
    [$name, $gid, $kind, $actor, $n, $op] = array_slice($argv, 7);
    $db = dbFor(connect($host, $user, $pass, $name));
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    // Start together: wait for the shared moment the test named, then go.
    $go = (float) (getenv('RACE_AT') ?: 0);
    while ($go > 0 && microtime(true) < $go) {
        usleep(500);
    }
    try {
        $out = HallExtras::settle($db, fn () => match ($kind) {
            'deposit' => HallExtras::deposit($db, $ledger, $op, (int) $gid, (int) $actor, (int) $n, time()),
            'withdraw' => HallExtras::withdraw($db, $ledger, $op, (int) $gid, (int) $actor, (int) $n, 'Race check', time()),
            'run' => HallExtras::run($db, $op, (int) $gid, (int) $actor, 'woodworker', 'board', (int) $n, ['woodworking_1'], time()),
        });
    } catch (Throwable $e) {
        $out = ['status' => 'error', 'error' => get_class($e) . ': ' . $e->getMessage()];
    }
    unset($out['note']);
    echo json_encode($out) . "\n";
    exit(0);
}
if ($mode === 'peek') {
    [$name, $gid] = array_slice($argv, 7);
    echo json_encode(peek(dbFor(connect($host, $user, $pass, $name)), (int) $gid), JSON_UNESCAPED_SLASHES) . "\n";
    exit(0);
}
if ($mode === 'drop') {
    $name = $argv[7] ?? '';
    if (preg_match('/^test_groddle_hallext_[0-9a-f]{8}$/', $name) === 1) {
        $root->query("DROP DATABASE IF EXISTS `{$name}`");
    }
    echo json_encode(['dropped' => $name]) . "\n";
    exit(0);
}

if ($mode === 'off') {
    // Run with HALL_EXTRAS_OFF=1: stage 3 is off, as wp-config's kill switch leaves it.
    $name = 'test_groddle_hallext_' . bin2hex(random_bytes(4));
    $root->query("CREATE DATABASE `{$name}`");
    $out = [];
    try {
        [$sun] = seed(connect($host, $user, $pass, $name), $extension);
        $db = dbFor(connect($host, $user, $pass, $name));
        $site = new Site($db);
        $r = new Request(Method::Get, "/groddle/v1/groups/{$sun}/extras", [], [], [], '', true, 'groddle.test');
        $seams = new Seams($db, $site, $r, Reader::forUser(ADA, Capabilities::fromDb($db), '', 'token'), (new Fake([]))->http());
        try {
            (new HallExtras($seams))->show($r, (string) $sun);
            $out['show'] = 'answered';
        } catch (RestError $e) {
            $out['show'] = $e->status;
        }
        $db->execute('INSERT INTO ' . $db->table(HallSocial::BOXES_TABLE) . " (group_id, uid, class_tsid, stock, price, income, stocked_by, updated_at, pays_to) VALUES (?, 1, 'apple', 5, 7, 0, ?, ?, 'bank')", [$sun, BEA, gmdate('Y-m-d H:i:s')]);
        $out['on'] = HallExtras::on();
        $out['box'] = HallSocial::boxes($db, $sun, BEA)[0];
        $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
        $out['buy'] = Ledger::atomically($db, fn () => HallSocial::buy($db, $ledger, Economy::shared(), 'hsdb-' . bin2hex(random_bytes(8)), DI, $sun, 1, 2, 7, time()));
        $out['income'] = (int) $db->value('SELECT income FROM ' . $db->table(HallSocial::BOXES_TABLE) . ' WHERE group_id = ? AND uid = 1', [$sun]);
        $out['balance'] = $db->value('SELECT balance FROM ' . $db->table(HallExtras::TABLE) . ' WHERE group_id = ?', [$sun]);
    } catch (Throwable $e) {
        $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
    } finally {
        $root->query("DROP DATABASE IF EXISTS `{$name}`");
    }
    echo json_encode($out, JSON_UNESCAPED_SLASHES) . "\n";
    exit(0);
}

// == all: the whole story ==
$name = 'test_groddle_hallext_' . bin2hex(random_bytes(4));
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    [$sun, $none] = seed($conn, $extension);
    $db = dbFor($conn);
    $site = new Site($db);
    $caps = Capabilities::fromDb($db);
    $server = new Fake(['*' => static fn () => ['status' => 'ok']]);
    $request = static fn (Method $method, string $path, array $body = [], array $headers = [], string $raw = '', array $query = []): Request => new Request($method, $path, $query, $headers, [], $raw !== '' ? $raw : ($body === [] ? '' : json_encode($body)), true, 'groddle.test');
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as), $server->http());
    $x = static function (int $as, Method $m, string $path, string $fn, array $args, array $body = [], array $query = []) use ($request, $answer, $seams): array {
        $r = $request($m, $path, $body, [], '', $query);
        $h = new HallExtras($seams($as, $r));
        return $answer(static fn (): Response => $h->{$fn}($r, ...$args));
    };
    $op = static fn (string $prefix): string => $prefix . '-' . bin2hex(random_bytes(8));
    $calls = static fn (): array => array_map(static function ($o): array {
        parse_str((string) parse_url($o->url, PHP_URL_QUERY), $q);
        return ['call' => $q['call'] ?? '', 'body' => json_decode((string) $o->body, true)];
    }, $server->sent());
    $g = (string) $sun;
    $bank = static fn (int $as, string $kind, array $body) => $x($as, Method::Post, "/groddle/v1/groups/{$g}/bank/{$kind}", $kind === 'deposit' ? 'depositRoute' : 'withdrawRoute', [$g], $body);
    $view = static fn (int $as, int $gid = 0) => $x($as, Method::Get, '/groddle/v1/groups/' . ($gid ?: $sun) . '/extras', 'show', [(string) ($gid ?: $sun)]);

    // == The bank ==
    $out['viewEmpty'] = ['ada' => $view(ADA), 'di' => $view(DI)];
    $first = $op('hbk');
    $out['deposit'] = $bank(BEA, 'deposit', ['op' => $first, 'n' => 120]);
    $out['depositAgain'] = $bank(BEA, 'deposit', ['op' => $first, 'n' => 120]);
    $out['depositOtherActor'] = $bank(ADA, 'deposit', ['op' => $first, 'n' => 120]);
    $out['depositShort'] = $bank(BEA, 'deposit', ['op' => $op('hbk'), 'n' => 9999]);
    $out['depositZero'] = $bank(BEA, 'deposit', ['op' => $op('hbk'), 'n' => 0]);
    $out['depositNegative'] = $bank(BEA, 'deposit', ['op' => $op('hbk'), 'n' => -5]);
    $out['depositString'] = $bank(BEA, 'deposit', ['op' => $op('hbk'), 'n' => '50']);
    $out['depositOutsider'] = $bank(DI, 'deposit', ['op' => $op('hbk'), 'n' => 10]);
    $out['depositBadOp'] = $bank(BEA, 'deposit', ['op' => 'nope', 'n' => 10]);
    $out['afterDeposit'] = peek($db, $sun);
    $out['withdrawMember'] = $bank(BEA, 'withdraw', ['op' => $op('hbk'), 'n' => 10, 'why' => 'Mine now']);
    $out['withdrawNoWhy'] = $bank(CY, 'withdraw', ['op' => $op('hbk'), 'n' => 10, 'why' => '   ']);
    $out['withdrawTooMuch'] = $bank(CY, 'withdraw', ['op' => $op('hbk'), 'n' => 121, 'why' => 'Seeds']);
    $wop = $op('hbk');
    $out['withdrawOfficer'] = $bank(CY, 'withdraw', ['op' => $wop, 'n' => 50, 'why' => "Seeds for the\ngarden"]);
    $out['withdrawAgain'] = $bank(CY, 'withdraw', ['op' => $wop, 'n' => 50, 'why' => 'Seeds']);
    $out['withdrawFounder'] = $bank(ADA, 'withdraw', ['op' => $op('hbk'), 'n' => 70, 'why' => 'Party']);
    $out['withdrawEmpty'] = $bank(ADA, 'withdraw', ['op' => $op('hbk'), 'n' => 1, 'why' => 'Party']);
    $out['afterWithdraw'] = peek($db, $sun);
    $out['viewBank'] = ['bea' => $view(BEA), 'di' => $view(DI)];
    $out['bankNotes'] = array_values(array_filter($calls(), static fn (array $c): bool => $c['call'] === 'hall_extra'));

    // == The shop pays the bank when its stocker says so ==
    $db->execute('INSERT INTO ' . $db->table(HallSocial::BOXES_TABLE) . " (group_id, uid, class_tsid, stock, price, income, stocked_by, updated_at) VALUES (?, 1, 'apple', 5, 7, 0, ?, ?)", [$sun, BEA, gmdate('Y-m-d H:i:s')]);
    $out['paysOther'] = $x(ADA, Method::Put, "/groddle/v1/halls/{$g}/boxes/1/pays", 'paysRoute', [$g, '1'], ['to' => 'bank']);
    $out['paysBea'] = $x(BEA, Method::Put, "/groddle/v1/halls/{$g}/boxes/1/pays", 'paysRoute', [$g, '1'], ['to' => 'bank']);
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $buyOp = 'hsdb-' . bin2hex(random_bytes(8));
    $out['buy'] = Ledger::atomically($db, fn () => HallSocial::buy($db, $ledger, Economy::shared(), $buyOp, DI, $sun, 1, 2, 7, time()));
    $out['afterBuy'] = peek($db, $sun);
    $out['boxAfterBuy'] = $db->row('SELECT stock, income, pays_to FROM ' . $db->table(HallSocial::BOXES_TABLE) . ' WHERE group_id = ? AND uid = 1', [$sun]);
    $out['boxesView'] = HallSocial::boxes($db, $sun, BEA)[0];
    $out['buyRest'] = Ledger::atomically($db, fn () => HallSocial::buy($db, $ledger, Economy::shared(), 'hsdb-' . bin2hex(random_bytes(8)), DI, $sun, 1, 3, 7, time()));
    $out['boxSoldOut'] = $db->row('SELECT class_tsid, stock, income, stocked_by, pays_to FROM ' . $db->table(HallSocial::BOXES_TABLE) . ' WHERE group_id = ? AND uid = 1', [$sun]);

    // == The hopper ==
    $pool = static fn (int $as, string $kind, array $body) => $x($as, Method::Post, "/groddle/v1/groups/{$g}/pool/{$kind}", $kind . 'Route', [$g], $body);
    $out['putCant'] = $pool(ADA, 'put', ['op' => $op('hpl'), 'class' => 'apple', 'n' => 2]);
    $out['putShort'] = $pool(CY, 'put', ['op' => $op('hpl'), 'class' => 'plank', 'n' => 5]);
    $out['putOutsider'] = $pool(DI, 'put', ['op' => $op('hpl'), 'class' => 'plank', 'n' => 4]);
    $out['putNoHall'] = $x(DI, Method::Post, "/groddle/v1/groups/{$none}/pool/put", 'putRoute', [(string) $none], ['op' => $op('hpl'), 'class' => 'plank', 'n' => 4]);
    $out['putAda'] = $pool(ADA, 'put', ['op' => $op('hpl'), 'class' => 'plank', 'n' => 12]);
    $out['putBea'] = $pool(BEA, 'put', ['op' => $op('hpl'), 'class' => 'plank', 'n' => 4]);
    $out['putCy'] = $pool(CY, 'put', ['op' => $op('hpl'), 'class' => 'plank', 'n' => 4]);
    $out['runNoFuel'] = $pool(ED, 'run', ['op' => $op('hpl'), 'machine' => 'woodworker', 'recipe' => 'board', 'qty' => 5]);
    $out['putFuel'] = $pool(ED, 'put', ['op' => $op('hpl'), 'class' => 'fuel_cell', 'n' => 1]);
    $out['takeOthers'] = $pool(BEA, 'take', ['op' => $op('hpl'), 'class' => 'fuel_cell', 'n' => 1]);
    $out['takeBack'] = $pool(CY, 'take', ['op' => $op('hpl'), 'class' => 'plank', 'n' => 4]);
    $out['viewPool'] = $view(BEA)['body']['pool'] ?? null;
    $out['runSkill'] = $pool(BEA, 'run', ['op' => $op('hpl'), 'machine' => 'woodworker', 'recipe' => 'board', 'qty' => 4]);
    $out['runRecipe'] = $pool(ED, 'run', ['op' => $op('hpl'), 'machine' => 'woodworker', 'recipe' => 'girder', 'qty' => 1]);
    $out['runQty'] = $pool(ED, 'run', ['op' => $op('hpl'), 'machine' => 'woodworker', 'recipe' => 'board', 'qty' => 41]);
    $out['runNeed'] = $pool(ED, 'run', ['op' => $op('hpl'), 'machine' => 'woodworker', 'recipe' => 'board', 'qty' => 5]);
    $out['runOutsider'] = $pool(DI, 'run', ['op' => $op('hpl'), 'machine' => 'woodworker', 'recipe' => 'board', 'qty' => 1]);
    $run = $op('hpl');
    $out['run'] = $pool(ED, 'run', ['op' => $run, 'machine' => 'woodworker', 'recipe' => 'board', 'qty' => 4]);
    $out['runAgain'] = $pool(ED, 'run', ['op' => $run, 'machine' => 'woodworker', 'recipe' => 'board', 'qty' => 4]);
    $out['afterRun'] = peek($db, $sun);
    $poolMail = HallExtras::poolMailText('Sunday Club');
    $out['runMail'] = $db->rows('SELECT to_id, class_tsid, count, text FROM ' . $db->table(LedgerMail::TABLE) . ' WHERE from_id = 0 AND text = ? ORDER BY to_id', [$poolMail]);
    $out['runMailSubject'] = LedgerMail::subject(['from_id' => 0, 'text' => $poolMail]);
    $out['modeMember'] = $x(BEA, Method::Put, "/groddle/v1/groups/{$g}/pool", 'modeRoute', [$g], ['mode' => 'cabinet']);
    $out['modeOfficer'] = $x(CY, Method::Put, "/groddle/v1/groups/{$g}/pool", 'modeRoute', [$g], ['mode' => 'cabinet']);
    $out['putMore'] = $pool(ADA, 'put', ['op' => $op('hpl'), 'class' => 'plank', 'n' => 8]);
    $out['runCabinet'] = $pool(ED, 'run', ['op' => $op('hpl'), 'machine' => 'woodworker', 'recipe' => 'board', 'qty' => 2]);
    $out['cabinet'] = json_decode((string) $db->value('SELECT cabinet FROM ' . $db->table(HallSocial::TABLE) . ' WHERE group_id = ?', [$sun]), true);
    $out['viewRuns'] = $view(ADA)['body']['pool']['runs'] ?? null;

    // == The crest and the ID card ==
    $crest = static fn (int $as, array $body) => $x($as, Method::Put, "/groddle/v1/groups/{$g}/crest", 'crestRoute', [$g], $body);
    $good = ['shape' => 'heater', 'symbol' => 'leaf', 'field' => 'blue', 'charge' => 'gold'];
    $out['crestMember'] = $crest(BEA, $good);
    $out['crestBad'] = $crest(ADA, ['shape' => 'heater', 'symbol' => 'nope', 'field' => 'blue', 'charge' => 'gold']);
    $out['crestSame'] = $crest(ADA, ['shape' => 'heater', 'symbol' => 'star', 'field' => 'blue', 'charge' => 'blue']);
    $out['crestGiant'] = $crest(ADA, ['shape' => 'kite', 'symbol' => 'pot', 'field' => 'blue', 'charge' => 'gold']);
    $out['legacy'] = HallExtras::crestFrom('kite:friendly:red:cream');
    $out['crestSet'] = $crest(ADA, $good);
    $out['crests'] = $x(DI, Method::Get, '/groddle/v1/groups/crests', 'crests', [], [], ['ids' => "{$sun},{$none},999"]);
    $out['crestOutsider'] = $view(DI)['body']['crest'] ?? null;
    $out['cards'] = ['ada' => $view(ADA)['body']['card'] ?? null, 'bea' => $view(BEA)['body']['card'] ?? null, 'cy' => $view(CY)['body']['card'] ?? null];
    // I406: the banner's cloth, a fifth part. A game from before it sends four, and does not turn it white.
    $stored = static fn (): string => (string) $db->value('SELECT crest FROM ' . $db->table(HallExtras::TABLE) . ' WHERE group_id = ?', [$g]);
    $out['cloth'] = ['none' => $stored(), 'set' => $crest(ADA, $good + ['cloth' => 'plum']), 'kept' => $stored(), 'seen' => $view(DI)['body']['crest'] ?? null,
        'list' => $x(DI, Method::Get, '/groddle/v1/groups/crests', 'crests', [], [], ['ids' => (string) $sun])['body']['crests'][$sun] ?? null];
    $out['cloth'] += ['member' => $crest(BEA, $good + ['cloth' => 'red'])['status'], 'bad' => $crest(ADA, $good + ['cloth' => '#ff0000'])['status'], 'list2' => $crest(ADA, $good + ['cloth' => ['red']])['status'],
        'oldGame' => $crest(ADA, ['field' => 'red'] + $good)['body']['crest'] ?? null, 'oldKept' => $stored(), 'white' => $crest(ADA, $good + ['cloth' => ''])['body']['crest'] ?? null, 'whiteKept' => $stored(),
        'six' => HallExtras::crestFrom('heater:leaf:blue:gold:plum:red'), 'odd' => HallExtras::crestFrom('heater:leaf:blue:gold:mauve')];
    $crest(ADA, $good + ['cloth' => 'teal']);
    $out['crestClear'] = $crest(CY, ['shape' => '', 'symbol' => '', 'field' => '', 'charge' => '']);
    $out['kinds'] = array_values(array_unique(array_map(static fn (array $c): string => (string) ($c['body']['kind'] ?? ''), array_filter($calls(), static fn (array $c): bool => $c['call'] === 'hall_extra'))));
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = true;
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
