<?php
/**
 * Runs the site repo's group roles (src/Groups.php setMember) and a group hall's room, cabinet,
 * shop and open house (src/HallSocial.php, lane hallsocial1203) against a throwaway MariaDB
 * database and prints what happened as JSON (tests/hall-social-site.test.js). The database
 * (test_groddle_hallsoc_<hex>) is made here from the site's minn.json and dropped at the end;
 * a fake answers the site's signed calls to the realtime server. The players are made-up fixtures.
 *
 *   php tests/fixtures/hall-social/hall-social.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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
const FAY = 935;   // a member who has learned Nudgery III, Steward (not let decorate)
const GUS = 936;   // a member who has not

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_hallsoc_' . bin2hex(random_bytes(4));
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

    // == Players, their saves (the ledger seeds from them) ==
    $packs = [
        ADA => [['furniture_chair' => 2, 'apple' => 20, 'pick' => 1, 'cherry' => 5, 'furniture_painting' => 1, 'bag_trophycase_ok' => 1, 'trophy_fruit' => 1], 50],
        BEA => [['apple' => 12], 100],
        CY => [['plum' => 4], 0],
        DI => [[], 1000],
        ED => [[], 0],
        FAY => [[], 0],
        GUS => [[], 0],
    ];
    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy', DI => 'Zz Di', ED => 'Zz Ed', FAY => 'Zz Fay', GUS => 'Zz Gus'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        [$inv, $currants] = $packs[$id];
        $state = ['inventory' => (object) $inv, 'player' => ['currants' => $currants], 'systems' => ['features' => []] + ($id === FAY ? ['skills' => ['learned' => ['nudgery_1', 'nudgery_2', 'nudgery_3']]] : [])];
        $save = json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $save, $at($now)]);
    }

    // == Groups: the Sunday Club (public, hall 692 built), the Quiet Ones (private, hall 697), the Far Club (hall 694: no street) ==
    $groups = $db->table(Groups::TABLE);
    $members = $db->table(Groups::MEMBERS);
    $group = static function (string $gname, string $mode, int $by, array $join, ?string $job) use ($db, $groups, $members, $at, $now): int {
        $db->execute("INSERT INTO {$groups} (name, name_key, description, mode, created_by, created_at) VALUES (?, ?, '', ?, ?, ?)", [$gname, strtolower($gname), $mode, $by, $at($now - 5000)]);
        $id = $db->insertId();
        $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$id, $by, $at($now - 5000)]);
        foreach ($join as $i => $who) {
            $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", [$id, $who, $at($now - 4000 + $i * 100)]);
        }
        if ($job !== null) {
            $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES (?, ?, ?, ?, 200, 'built', ?, ?)", ["job-g-{$job}-{$id}", $job, $id, $by, $at($now - 3000), $at($now - 2000)]);
        }
        return $id;
    };
    $sun = $group('Sunday Club', 'public', ADA, [BEA, CY], '692');
    $quiet = $group('Quiet Ones', 'private', ED, [], '697');
    $far = $group('Far Club', 'public', ED, [], '699');
    $none = $group('No Hall', 'public', ED, [], null);

    $caps = Capabilities::fromDb($db);
    // The realtime server's answer, changed by the upgrade checks (the closure reads it when called).
    $reply = ['status' => 'ok'];
    $server = new Fake(['*' => static function () use (&$reply) { return $reply; }]);
    $request = static fn (Method $method, string $path, array $body = [], array $headers = [], string $raw = ''): Request => new Request($method, $path, [], $headers, [], $raw !== '' ? $raw : ($body === [] ? '' : json_encode($body)), true, 'groddle.test');
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage(), 'top' => $e->topLevel];
        }
    };
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as), $server->http());
    $hall = static function (int $as, Method $m, string $path, string $fn, array $args, array $body = []) use ($request, $answer, $seams): array {
        $r = $request($m, $path, $body);
        $h = new HallSocial($seams($as, $r));
        return $answer(static fn (): Response => $h->{$fn}($r, ...$args));
    };
    $groupsAs = static function (int $as, Method $m, string $path, string $fn, array $args, array $body = []) use ($request, $answer, $seams): array {
        $r = $request($m, $path, $body);
        $g = new Groups($seams($as, $r));
        return $answer(static fn (): Response => $g->{$fn}($r, ...$args));
    };
    $calls = static fn (): array => array_map(static function ($o): array {
        parse_str((string) parse_url($o->url, PHP_URL_QUERY), $q);
        return ['call' => $q['call'] ?? '', 'body' => json_decode((string) $o->body, true)];
    }, $server->sent());
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $peek = static function () use ($ledger): array {
        $o = [];
        foreach ([ADA, BEA, CY, DI] as $id) {
            $p = $ledger->peek($id);
            $o[$id] = ['currants' => $p['currants'] ?? null, 'items' => $p['items'] ?? []];
        }
        return $o;
    };
    $trades = static fn (string $op): array => $db->rows('SELECT a_id, b_id, a_gave, b_gave, status FROM ' . $db->table(Ledger::TRADES) . ' WHERE trade_id = ?', [$op]);
    $op = static fn (string $prefix): string => $prefix . '-' . bin2hex(random_bytes(8));
    $memberPath = static fn (int $gid, int $uid): string => "/groddle/v1/groups/{$gid}/members/{$uid}";

    // == Roles ==
    $out['roles'] = [
        'memberNamesOfficer' => $groupsAs(BEA, Method::Put, $memberPath($sun, CY), 'setMember', [(string) $sun, (string) CY], ['role' => 'officer']),
        'adminNamesOfficer' => $groupsAs(ADA, Method::Put, $memberPath($sun, CY), 'setMember', [(string) $sun, (string) CY], ['role' => 'officer']),
        'officerDemotesAdmin' => $groupsAs(CY, Method::Put, $memberPath($sun, ADA), 'setMember', [(string) $sun, (string) ADA], ['role' => 'member']),
        'adminDemotesSelf' => $groupsAs(ADA, Method::Put, $memberPath($sun, ADA), 'setMember', [(string) $sun, (string) ADA], ['role' => 'member']),
        'officerNamesOfficer' => $groupsAs(CY, Method::Put, $memberPath($sun, BEA), 'setMember', [(string) $sun, (string) BEA], ['role' => 'officer']),
        'memberSetsDecorate' => $groupsAs(BEA, Method::Put, $memberPath($sun, BEA), 'setMember', [(string) $sun, (string) BEA], ['decorate' => true]),
        'outsider' => $groupsAs(DI, Method::Put, $memberPath($sun, BEA), 'setMember', [(string) $sun, (string) BEA], ['decorate' => true]),
        'notInGroup' => $groupsAs(ADA, Method::Put, $memberPath($sun, DI), 'setMember', [(string) $sun, (string) DI], ['decorate' => true]),
        'bad' => $groupsAs(ADA, Method::Put, $memberPath($sun, BEA), 'setMember', [(string) $sun, (string) BEA], ['role' => 'boss']),
    ];
    $out['groupsAnswer'] = [];
    foreach ([ADA, BEA, CY] as $id) {
        $g = $groupsAs($id, Method::Get, '/groddle/v1/groups', 'mine', [])['body']['groups'][0] ?? [];
        $out['groupsAnswer'][$id] = ['role' => $g['role'] ?? null, 'decorate' => $g['decorate'] ?? null, 'founder' => $g['founder'] ?? null];
    }

    // == The hall, before Bea may decorate ==
    $view = static fn (int $as, int $gid): array => $hall($as, Method::Get, "/groddle/v1/halls/{$gid}", 'show', [(string) $gid]);
    $out['viewBefore'] = ['ada' => $view(ADA, $sun), 'bea' => $view(BEA, $sun), 'di' => $view(DI, $sun), 'diPrivate' => $view(DI, $quiet), 'far' => $view(ADA, $far), 'none' => $view(ADA, $none), 'missing' => $view(ADA, 99999)];
    // A new hall's room keeps one of each piece of hall furniture (HallSocial::HALL_KIT). The rest of
    // these steps are of a hall decorated before the kit (its decor saved, an empty room): what they
    // check is the decorating, not the kit (nor the lamp every hall is given, already given and gone here:
    // tests/fixtures/hall-both-rooms).
    $db->execute('INSERT IGNORE INTO ' . $db->table(HallSocial::TABLE) . ' (group_id, job_id, rev, updated_at) VALUES (?, ?, 0, ?)', [$sun, '692', $at($now)]);
    $db->execute('UPDATE ' . $db->table(HallSocial::TABLE) . ' SET decor = ? WHERE group_id = ?', ['{"placed":[],"storage":[],"hallLamp":true}', $sun]);

    // == Decor ==
    $decorPath = "/groddle/v1/halls/{$sun}/decor";
    $decor = static fn (int $as, array $body) => $hall($as, Method::Put, $decorPath, 'decorRoute', [(string) $sun], $body);
    $chair = static fn (int $id, int $x) => ['id' => $id, 'classTsid' => 'furniture_chair', 'x' => $x, 'y' => 500];
    $out['decorBea'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 0, 'decor' => ['placed' => [$chair(1, 300)]]]);
    $first = $op('hd');
    $out['decorPlace'] = $decor(ADA, ['op' => $first, 'rev' => 0, 'decor' => ['placed' => [$chair(1, 300), $chair(2, 500)], 'wall' => 'creamy_stripes']]);
    $out['decorPlaceTrade'] = $trades($first);
    $out['afterPlace'] = $peek();
    $out['decorAgain'] = $decor(ADA, ['op' => $first, 'rev' => 0, 'decor' => ['placed' => []]]);
    $out['decorOtherOp'] = $decor(CY, ['op' => $first, 'rev' => 1, 'decor' => ['placed' => []]]);
    $out['decorStale'] = $decor(ADA, ['op' => $op('hd'), 'rev' => 0, 'decor' => ['placed' => []]]);
    $out['decorShort'] = $decor(ADA, ['op' => $op('hd'), 'rev' => 1, 'decor' => ['placed' => [$chair(1, 300), $chair(2, 500), $chair(3, 700)]]]);
    $out['decorCant'] = $decor(ADA, ['op' => $op('hd'), 'rev' => 1, 'decor' => ['placed' => [$chair(1, 300), $chair(2, 500), ['id' => 4, 'classTsid' => 'contraband', 'x' => 100, 'y' => 500]]]]);
    $out['decorBad'] = $decor(ADA, ['op' => $op('hd'), 'rev' => 1, 'decor' => ['placed' => [['id' => 1, 'classTsid' => 'Not A Class']]]]);
    $out['decorBig'] = $decor(ADA, ['op' => $op('hd'), 'rev' => 1, 'decor' => ['placed' => array_map($chair, range(1, 201), range(1, 201))]]);
    // Ada lets Bea decorate. Bea cannot take a chair out of the hall (it is the hall's); picking it up puts it in the hall's storage.
    $out['letBea'] = $groupsAs(ADA, Method::Put, $memberPath($sun, BEA), 'setMember', [(string) $sun, (string) BEA], ['decorate' => true])['status'];
    $out['decorDrop'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 1, 'decor' => ['placed' => [$chair(2, 520)], 'wall' => 'creamy_stripes']]);
    $take = $op('hd');
    $out['decorTake'] = $decor(BEA, ['op' => $take, 'rev' => 1, 'decor' => ['placed' => [$chair(2, 520)], 'wall' => 'creamy_stripes', 'storage' => ['furniture_chair' => 1]]]);
    $out['afterTake'] = $peek();
    $out['decorCalls'] = array_values(array_filter($calls(), static fn (array $c): bool => ($c['body']['kind'] ?? '') === 'decor'));
    $out['viewAfterDecor'] = $view(BEA, $sun)['body'];
    // Classes the ledger does not carry (furniture_painting, a trophy case and its trophy): the trade row only.
    $painting = ['id' => 5, 'classTsid' => 'furniture_painting', 'x' => 200, 'y' => 300];
    $case = ['id' => 6, 'classTsid' => 'bag_trophycase_ok', 'x' => 800, 'y' => 500, 'trophies' => ['trophy_fruit']];
    $untracked = $op('hd');
    $out['decorUntracked'] = $decor(ADA, ['op' => $untracked, 'rev' => 2, 'decor' => ['placed' => [$chair(2, 520), $painting, $case], 'wall' => 'creamy_stripes', 'storage' => ['furniture_chair' => 1]]]);
    $out['decorUntrackedTrade'] = $trades($untracked);
    $pickUp = $op('hd');
    $out['decorUntrackedPickUp'] = $decor(BEA, ['op' => $pickUp, 'rev' => 3, 'decor' => ['placed' => [$chair(2, 520), $case], 'wall' => 'creamy_stripes', 'storage' => ['furniture_chair' => 1, 'furniture_painting' => 1], 'styles' => ['furniture_chair' => 'wood']]]);
    $out['decorUntrackedPickUpTrade'] = $trades($pickUp);
    $out['afterUntracked'] = $peek();
    // Placed again from the hall's storage: nothing moves through anyone's ledger.
    $out['decorFromStorage'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 4, 'decor' => ['placed' => [$chair(2, 520), $chair(1, 300), $case], 'wall' => 'creamy_stripes', 'storage' => ['furniture_painting' => 1]]]);
    $out['decorBadStorage'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 5, 'decor' => ['placed' => [], 'storage' => ['Not A Class' => 1]]]);
    $out['afterFromStorage'] = $peek();
    $out['viewAfterStorage'] = $view(ADA, $sun)['body']['decor'];
    // == The Library's reading room (lane library408): its own decor and rev, its own kit, the same decorators ==
    $out['libraryFresh'] = $view(ADA, $sun)['body']['library'];
    $libTable = ['id' => 1, 'classTsid' => 'library_furniture_table', 'x' => 750, 'y' => 620];
    $out['libraryDecorDi'] = $decor(DI, ['op' => $op('hd'), 'rev' => 0, 'room' => 'library', 'decor' => ['placed' => [$libTable], 'storage' => ['library_furniture_armchair' => 1, 'library_furniture_card_catalog' => 1, 'library_furniture_globe' => 1, 'library_furniture_ladder' => 1, 'library_furniture_lamp' => 1]]]);
    $out['libraryDecor'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 0, 'room' => 'library', 'decor' => ['placed' => [$libTable], 'floor' => 'library_room_floor', 'storage' => ['library_furniture_armchair' => 1, 'library_furniture_card_catalog' => 1, 'library_furniture_globe' => 1, 'library_furniture_ladder' => 1, 'library_furniture_lamp' => 1]]]);
    $out['libraryOut'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 1, 'room' => 'library', 'decor' => ['placed' => [], 'storage' => []]]);
    $out['libraryRoomBad'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 1, 'room' => 'attic', 'decor' => ['placed' => []]]);
    $out['libraryCalls'] = array_values(array_filter($calls(), static fn (array $c): bool => ($c['body']['kind'] ?? '') === 'decor' && ($c['body']['room'] ?? '') === 'library'));
    $out['libraryAfter'] = $view(BEA, $sun)['body'];
    $out['libraryDi'] = $view(DI, $sun)['body']['library'];
    // == #1559: every kit piece out keeps an empty storage, and no save adds a kit piece (none is in a pack) ==
    $libKit = ['armchair', 'card_catalog', 'globe', 'ladder', 'lamp', 'table'];
    $libAll = array_map(static fn (string $k, int $i): array => ['id' => $i + 1, 'classTsid' => "library_furniture_{$k}", 'x' => 400 + 150 * $i, 'y' => 620], $libKit, array_keys($libKit));
    $libStore = array_fill_keys(array_map(static fn (string $k): string => "library_furniture_{$k}", $libKit), 1);
    $out['kitBefore'] = $peek();
    $out['kitAllOut'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 1, 'room' => 'library', 'decor' => ['placed' => $libAll, 'floor' => 'library_room_floor', 'storage' => []]]);
    $out['kitAllOutView'] = $view(BEA, $sun)['body']['library'];
    $out['kitInventStored'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 2, 'room' => 'library', 'decor' => ['placed' => $libAll, 'floor' => 'library_room_floor', 'storage' => $libStore]]);
    $out['kitInventPlaced'] = $decor(ADA, ['op' => $op('hd'), 'rev' => 2, 'room' => 'library', 'decor' => ['placed' => [...$libAll, ['id' => 7, 'classTsid' => 'library_furniture_globe', 'x' => 300, 'y' => 620]], 'floor' => 'library_room_floor']]);
    // A room saved before rooms kept a storage (no storage key, only the table out): it gets the kit pieces it lacks, once.
    $db->execute('UPDATE ' . $db->table(HallSocial::TABLE) . ' SET library_decor = ? WHERE group_id = ?', ['{"placed":[{"id":1,"classTsid":"library_furniture_table","x":750,"y":620}]}', $sun]);
    $legacyStore = array_diff_key($libStore, ['library_furniture_table' => 1]);
    $out['kitLegacy'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 2, 'room' => 'library', 'decor' => ['placed' => [$libTable], 'storage' => $legacyStore]]);
    $out['kitLegacyAgain'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 3, 'room' => 'library', 'decor' => ['placed' => [$libTable], 'storage' => $libStore]]);
    $out['kitAfter'] = $peek();
    $out['kitView'] = $view(BEA, $sun)['body']['library'];
    // == Lane hallfixtures: where the vault and the cabinet stand, kept with the hall's decor ==
    $room = $out['viewAfterStorage'];
    $out['fixturesDi'] = $decor(DI, ['op' => $op('hd'), 'rev' => 5, 'decor' => $room + ['fixtures' => ['vault' => 900]]]);
    $out['fixturesBadX'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 5, 'decor' => $room + ['fixtures' => ['vault' => 'left']]]);
    $out['fixturesBadId'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 5, 'decor' => $room + ['fixtures' => ['shelf' => 300]]]);
    $out['fixturesFar'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 5, 'decor' => $room + ['fixtures' => ['cabinet' => 3001]]]);
    $out['fixturesSet'] = $decor(BEA, ['op' => $op('hd'), 'rev' => 5, 'decor' => $room + ['fixtures' => ['vault' => 900, 'cabinet' => 372]]]);
    $out['fixturesAda'] = $view(ADA, $sun)['body'];
    $out['fixturesCy'] = $view(CY, $sun)['body'];
    $out['fixturesCalls'] = array_values(array_filter($calls(), static fn (array $c): bool => ($c['body']['kind'] ?? '') === 'decor' && ($c['body']['room'] ?? '') !== 'library'));
    $out['afterFixtures'] = $peek();

    // == Nudgery III, Steward (ours): a member who has learned it arranges what is in the hall, nothing more ==
    foreach ([FAY, GUS] as $who) {
        $db->execute("INSERT INTO {$members} (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", [$sun, $who, $at($now - 1000)]);
    }
    $out['stewardView'] = ['fay' => $view(FAY, $sun)['body'], 'gus' => $view(GUS, $sun)['body'], 'ada' => $view(ADA, $sun)['body']];
    $cur = $out['stewardView']['fay']['decor'];
    $rev = $out['stewardView']['fay']['rev'];
    $moved = $cur;
    $moved['placed'][0]['x'] += 40;
    $moved['placed'][0]['facingRight'] = false;
    $moved['placed'][0]['tilt'] = 4;
    $moved['fixtures']['vault'] = 800;
    $out['stewardGus'] = $decor(GUS, ['op' => $op('hd'), 'rev' => $rev, 'decor' => $moved]);
    $out['stewardWall'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev, 'decor' => ['wall' => 'woodpanel'] + $cur]);
    $out['stewardWall2'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev, 'decor' => array_merge($cur, ['wall' => 'woodpanel'])]);
    $lifted = $cur;
    array_pop($lifted['placed']);
    $lifted['storage'] = ['furniture_painting' => 1, 'bag_trophycase_ok' => 1];
    $out['stewardPickUp'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev, 'decor' => $lifted]);
    $added = $cur;
    $added['placed'][] = $chair(9, 640);
    $out['stewardAdd'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev, 'decor' => $added]);
    $swapped = $cur;
    $swapped['placed'][0]['classTsid'] = 'furniture_painting';
    $out['stewardClass'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev, 'decor' => $swapped]);
    $twice = $cur;
    $twice['placed'][1]['id'] = $twice['placed'][0]['id'];
    $out['stewardTwice'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev, 'decor' => $twice]);
    $badX = $cur;
    $badX['placed'][0]['x'] = 'left';
    $out['stewardBadX'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev, 'decor' => $badX]);
    $badTilt = $cur;
    $badTilt['placed'][0]['tilt'] = 45;
    $out['stewardBadTilt'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev, 'decor' => $badTilt]);
    $out['stewardMove'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev, 'decor' => $moved]);
    $out['stewardAfter'] = $view(ADA, $sun)['body'];
    $out['stewardLedger'] = $peek();
    // And back as it was (an arrangement too), so the open house below sees the room as set before.
    $out['stewardBack'] = $decor(FAY, ['op' => $op('hd'), 'rev' => $rev + 1, 'decor' => $cur]);

    // == Open house ==
    $open = static fn (int $as, int $gid) => $hall($as, Method::Post, "/groddle/v1/halls/{$gid}/open", 'openRoute', [(string) $gid]);
    $close = static fn (int $as, int $gid) => $hall($as, Method::Delete, "/groddle/v1/halls/{$gid}/open", 'closeRoute', [(string) $gid]);
    $openCalls = static fn (): array => array_values(array_filter($calls(), static fn (array $c): bool => $c['call'] === 'hall_open'));
    $out['openMember'] = $open(BEA, $sun);
    $out['openOfficer'] = $open(CY, $sun);
    $out['openAgain'] = $open(ADA, $sun);
    $out['viewOpenDi'] = $view(DI, $sun)['body'];
    $out['viewOpenPrivate'] = $view(DI, $quiet)['body'];
    $out['closeMember'] = $close(BEA, $sun);
    $out['close'] = $close(ADA, $sun);
    $out['viewClosedDi'] = $view(DI, $sun)['body'];
    $out['reopenSoon'] = $open(ADA, $sun);
    $close(ADA, $sun);
    // Three hours on (the announcement is older than ANNOUNCE_EVERY): heard again.
    $db->execute('UPDATE ' . $db->table(HallSocial::TABLE) . ' SET announced_at = ? WHERE group_id = ?', [$at($now - HallSocial::ANNOUNCE_EVERY - 5), $sun]);
    $out['reopenLater'] = $open(ADA, $sun);
    $out['openCalls'] = $openCalls();
    $close(ADA, $sun);
    // The realtime server not answering: opening works all the same.
    $server = new Fake([]);
    $out['openOffline'] = $open(CY, $sun)['status'];
    $close(CY, $sun);
    $server = new Fake(['*' => ['status' => 'ok']]);

    // == The shop ==
    $boxPath = static fn (int $uid, string $what = ''): string => "/groddle/v1/halls/{$sun}/boxes/{$uid}" . ($what !== '' ? "/{$what}" : '');
    $stock = static fn (int $as, int $uid, array $body) => $hall($as, Method::Post, $boxPath($uid, 'stock'), 'stockRoute', [(string) $sun, (string) $uid], $body);
    $out['stockMember'] = $stock(CY, 1, ['op' => $op('hb'), 'class' => 'plum', 'n' => 1]);
    $out['stockTool'] = $stock(ADA, 1, ['op' => $op('hb'), 'class' => 'pick', 'n' => 1]);
    $out['stockFurniture'] = $stock(ADA, 1, ['op' => $op('hb'), 'class' => 'furniture_chair', 'n' => 1]);
    // hallux: a no_vendor class (the Emblem of Cosma) is never stocked for sale.
    $out['stockEmblem'] = $stock(ADA, 1, ['op' => $op('hb'), 'class' => 'emblem_cosma', 'n' => 1]);
    $out['stockShort'] = $stock(ADA, 3, ['op' => $op('hb'), 'class' => 'apple', 'n' => 50]);
    $stockOp = $op('hb');
    $out['stock'] = $stock(ADA, 3, ['op' => $stockOp, 'class' => 'apple', 'n' => 10]);
    $out['stockAgain'] = $stock(ADA, 3, ['op' => $stockOp, 'class' => 'apple', 'n' => 10]);
    $out['stockTheirs'] = $stock(ADA, 1, ['op' => $op('hb'), 'class' => 'apple', 'n' => 1]);
    $out['stockOther'] = $stock(ADA, 3, ['op' => $op('hb'), 'class' => 'cherry', 'n' => 1]);
    $out['stockNoBox'] = $stock(ADA, 9, ['op' => $op('hb'), 'class' => 'apple', 'n' => 1]);
    $out['afterStock'] = $peek();
    $price = static fn (int $as, int $uid, int $p) => $hall($as, Method::Put, $boxPath($uid), 'priceRoute', [(string) $sun, (string) $uid], ['price' => $p]);
    $out['priceMember'] = $price(DI, 1, 12);
    $out['priceTheirs'] = $price(BEA, 1, 12);
    $out['priceFree'] = $price(DI, 4, 5);
    $out['price'] = $price(CY, 1, 12);
    $out['viewShopDi'] = $view(DI, $sun)['body']['boxes'];
    $out['viewShopCy'] = $view(CY, $sun)['body']['boxes'];

    // Buying (the realtime server's signed call)
    $sdb = static function (array $body, bool $sign = true) use ($request, $answer, $seams): array {
        $raw = json_encode($body);
        $headers = $sign ? [ServiceCall::HEADER => ServiceCall::sign('POST', HallSocial::ROUTE_SDB, time(), bin2hex(random_bytes(8)), $raw, SECRET)] : [];
        $r = $request(Method::Post, HallSocial::ROUTE_SDB, [], $headers, $raw);
        $h = new HallSocial($seams(0, $r));
        return $answer(static fn (): Response => $h->buyRoute($r));
    };
    $buy = static fn (int $buyer, int $count, int $p, ?string $o = null): array => $sdb(['op' => $o ?? ('hsdb-' . bin2hex(random_bytes(8))), 'buyer' => $buyer, 'group' => $sun, 'uid' => 1, 'count' => $count, 'price' => $p]);
    $out['buyUnsigned'] = $sdb(['op' => 'hsdb-' . bin2hex(random_bytes(8)), 'buyer' => DI, 'group' => $sun, 'uid' => 1, 'count' => 1, 'price' => 12], false);
    $out['buyPrice'] = $buy(DI, 1, 11);
    $out['buyZero'] = $buy(DI, 0, 12);
    $out['buyAfford'] = $buy(CY, 1, 12);
    $buyOp = 'hsdb-' . bin2hex(random_bytes(8));
    $out['beforeBuy'] = $peek();
    $out['buy'] = $buy(DI, 3, 12, $buyOp);
    $out['buyAgain'] = $buy(DI, 3, 12, $buyOp);
    $out['buyTrade'] = $trades($buyOp);
    $out['buyMore'] = $buy(DI, 50, 12);
    $out['buySoldOut'] = $buy(DI, 1, 12);
    $out['afterBuy'] = $peek();
    $out['boxAfterBuy'] = $view(CY, $sun)['body']['boxes'][0];
    $out['boxAfterBuyAda'] = $view(ADA, $sun)['body']['boxes'][0];
    // "soldout" (Austin 2026-12-13): the last one bought pays its stocker at once and frees the box.
    $out['soldOps'] = $db->rows('SELECT actor_id, kind, total FROM ' . $db->table(HallSocial::OPS) . " WHERE kind = 'soldout'");
    $out['soldTrades'] = $db->rows('SELECT a_id, b_id, a_gave, b_gave, a_applied_at FROM ' . $db->table(Ledger::TRADES) . " WHERE trade_id LIKE 'hbs-%'");
    $out['soldCollect'] = $hall(CY, Method::Post, $boxPath(1, 'collect'), 'collectRoute', [(string) $sun, '1'], ['op' => $op('hbc')]);
    $out['soldTake'] = $hall(CY, Method::Post, $boxPath(1, 'take'), 'takeRoute', [(string) $sun, '1'], ['op' => $op('hb'), 'n' => 1]);
    // Collect between sales: each sale's takings paid once, the last at the sale.
    $boxes = $db->table(HallSocial::BOXES_TABLE);
    $db->execute("INSERT IGNORE INTO {$boxes} (group_id, uid, class_tsid, stock, price, income, updated_at) VALUES (?, 4, '', 0, 0, 0, NOW())", [$sun]);
    $db->execute("UPDATE {$boxes} SET class_tsid = 'plum', stock = 2, price = 5, income = 0, stocked_by = ? WHERE group_id = ? AND uid = 4", [CY, $sun]);
    $buyAt = static fn (int $buyer, int $uid, int $count, int $p): array => $sdb(['op' => 'hsdb-' . bin2hex(random_bytes(8)), 'buyer' => $buyer, 'group' => $sun, 'uid' => $uid, 'count' => $count, 'price' => $p]);
    $cyBefore = $peek()[CY]['currants'];
    $out['soldFirst'] = $buyAt(DI, 4, 1, 5);
    $out['soldMidCollect'] = $hall(CY, Method::Post, $boxPath(4, 'collect'), 'collectRoute', [(string) $sun, '4'], ['op' => $op('hbc')]);
    $out['soldLast'] = $buyAt(DI, 4, 1, 5);
    $out['soldBox4'] = $view(ADA, $sun)['body']['boxes'][3];
    $out['soldCyGained'] = $peek()[CY]['currants'] - $cyBefore;
    $out['soldOps4'] = $db->rows('SELECT actor_id, kind, total FROM ' . $db->table(HallSocial::OPS) . " WHERE actor_id = ? AND kind IN ('collect', 'soldout') ORDER BY kind", [CY]);
    // Two live boxes were left stuck before this (stock 0, takings waiting): Collect still pays and frees them.
    $db->execute("UPDATE {$boxes} SET class_tsid = '', stock = 0, price = 0, income = 12, stocked_by = ? WHERE group_id = ? AND uid = 1", [CY, $sun]);

    // Collect, and take back
    $collect = static fn (int $as, int $uid, string $o) => $hall($as, Method::Post, $boxPath($uid, 'collect'), 'collectRoute', [(string) $sun, (string) $uid], ['op' => $o]);
    $collectOp = $op('hbc');
    $out['collectMember'] = $collect(DI, 1, $op('hbc'));
    $out['collectTheirs'] = $collect(BEA, 1, $op('hbc'));
    $out['collect'] = $collect(CY, 1, $collectOp);
    $out['collectAgain'] = $collect(CY, 1, $collectOp);
    $out['collectNothing'] = $collect(CY, 1, $op('hbc'));
    $out['boxFreed'] = $view(ADA, $sun)['body']['boxes'][0];
    $out['stockAgainForTake'] = $stock(BEA, 2, ['op' => $op('hb'), 'class' => 'apple', 'n' => 4]);
    $take = static fn (int $as, int $uid, int $n) => $hall($as, Method::Post, $boxPath($uid, 'take'), 'takeRoute', [(string) $sun, (string) $uid], ['op' => $op('hb'), 'n' => $n]);
    $out['takeTheirs'] = $take(ADA, 2, 10);
    $out['take'] = $take(BEA, 2, 10);
    $out['takeEmpty'] = $take(BEA, 2, 1);
    $out['boxTakenFree'] = $view(BEA, $sun)['body']['boxes'][1];
    $out['afterShop'] = $peek();
    $out['shopNotes'] = array_values(array_map(static fn (array $c): string => (string) ($c['body']['text'] ?? ''), array_filter($calls(), static fn (array $c): bool => $c['call'] === 'hall_note' && ($c['body']['kind'] ?? '') === 'shop')));

    // == #1256 boxpay (Austin 2026-12-13): taking the last one out pays the takings waiting and frees the box ==
    $sentPay = count($calls());
    $boxes = $db->table(HallSocial::BOXES_TABLE);
    $out['payStock'] = $stock(BEA, 2, ['op' => $op('hb'), 'class' => 'apple', 'n' => 2]);
    $db->execute("UPDATE {$boxes} SET income = 25 WHERE group_id = ? AND uid = 2", [$sun]);
    $out['payBefore'] = $peek()[BEA];
    $out['payTakeOne'] = $take(BEA, 2, 1);
    $out['payBoxHeld'] = $view(BEA, $sun)['body']['boxes'][1];
    $payOp = $op('hb');
    $takeAs = static fn (int $as, int $uid, int $n, string $o) => $hall($as, Method::Post, $boxPath($uid, 'take'), 'takeRoute', [(string) $sun, (string) $uid], ['op' => $o, 'n' => $n]);
    $out['payTakeLast'] = $takeAs(BEA, 2, 1, $payOp);
    $out['payTakeAgain'] = $takeAs(BEA, 2, 1, $payOp);
    $out['payBoxFree'] = $view(ADA, $sun)['body']['boxes'][1];
    $out['payAfter'] = $peek()[BEA];
    $out['payOps'] = $db->rows('SELECT actor_id, kind, n, total FROM ' . $db->table(HallSocial::OPS) . ' WHERE op = ?', [$payOp]);
    // A box already stuck (stock 0, takings waiting, as two live boxes are): its stocker's next empty frees it.
    $db->execute("INSERT IGNORE INTO {$boxes} (group_id, uid, class_tsid, stock, price, income, updated_at) VALUES (?, 4, '', 0, 0, 0, NOW())", [$sun]);
    $db->execute("UPDATE {$boxes} SET class_tsid = '', stock = 0, price = 0, income = 30, stocked_by = ? WHERE group_id = ? AND uid = 4", [BEA, $sun]);
    $out['stuckView'] = $view(ADA, $sun)['body']['boxes'][3];
    $out['stuckStock'] = $stock(BEA, 4, ['op' => $op('hb'), 'class' => 'apple', 'n' => 1]);
    $out['stuckTake'] = $take(BEA, 4, 1);
    $out['stuckFree'] = $view(ADA, $sun)['body']['boxes'][3];
    $out['payAfterStuck'] = $peek()[BEA];
    $out['payNotes'] = array_values(array_map(static fn (array $c): string => (string) ($c['body']['text'] ?? ''), array_filter(array_slice($calls(), $sentPay), static fn (array $c): bool => $c['call'] === 'hall_note' && ($c['body']['kind'] ?? '') === 'shop')));

    // == #1256 boxrelease (Austin 2026-12-13): the administrator or an officer releases a member's box ==
    $sentRel = count($calls());
    $db->execute("UPDATE {$boxes} SET class_tsid = 'apple', stock = 3, price = 9, income = 15, stocked_by = ? WHERE group_id = ? AND uid = 2", [BEA, $sun]);
    $db->execute("UPDATE {$boxes} SET class_tsid = 'plum', stock = 2, price = 0, income = 0, stocked_by = ? WHERE group_id = ? AND uid = 1", [CY, $sun]);
    $release = static fn (int $as, int $uid, string $o) => $hall($as, Method::Post, $boxPath($uid, 'release'), 'releaseRoute', [(string) $sun, (string) $uid], ['op' => $o]);
    $out['relMember'] = $release(BEA, 3, $op('hbr'));
    $out['relOutsider'] = $release(DI, 2, $op('hbr'));
    $out['relBad'] = $release(CY, 2, 'nope');
    $out['relMine'] = $release(ADA, 3, $op('hbr'));
    $out['relFree'] = $release(CY, 4, $op('hbr'));
    $relOp = $op('hbr');
    $out['relOfficer'] = $release(CY, 2, $relOp);
    $out['relAgain'] = $release(CY, 2, $relOp);
    $out['relAdmin'] = $release(ADA, 1, $op('hbr'));
    $out['relBoxes'] = $view(BEA, $sun)['body']['boxes'];
    $relText = LedgerMail::hallBoxReleasedText('Sunday Club');
    $out['relMail'] = $db->rows('SELECT from_id, to_id, class_tsid, count, currants, status, text FROM ' . $db->table(LedgerMail::TABLE) . ' WHERE text = ? ORDER BY to_id, class_tsid', [$relText]);
    $out['relSubject'] = LedgerMail::subject(['from_id' => 0, 'text' => $relText]);
    $out['relOps'] = $db->rows('SELECT actor_id, kind, class_tsid, n, total FROM ' . $db->table(HallSocial::OPS) . " WHERE kind = 'release' ORDER BY class_tsid");
    $out['relNotes'] = array_values(array_map(static fn (array $c): array => $c['body'], array_filter(array_slice($calls(), $sentRel), static fn (array $c): bool => $c['call'] === 'hall_note')));

    // == Upgrades: the administrator or an officer starts one; the realtime server decides ==
    $upgrade = static fn (int $as, mixed $key) => $hall($as, Method::Post, "/groddle/v1/halls/{$sun}/upgrade", 'upgradeRoute', [(string) $sun], ['key' => $key]);
    $out['upgradeMember'] = $upgrade(BEA, 'garden');
    $out['upgradeBad'] = $upgrade(CY, 'pool');
    $reply = ['status' => 'started'];
    $out['upgradeOfficer'] = $upgrade(CY, 'garden');
    $reply = ['status' => 'refused', 'why' => 'after', 'text' => "Your group has to finish the hall's last project first."];
    $out['upgradeRefused'] = $upgrade(ADA, 'mining');
    // hallux: a wordless 400 (an upgrade the hall's board lacks) says so, not "That did not work".
    $reply = ['status' => 'error', 'http' => 400];
    $out['upgradeUnknown'] = $upgrade(ADA, 'garden');
    $reply = 'not json';
    $out['upgradeOffline'] = $upgrade(ADA, 'garden');
    $reply = ['status' => 'ok'];
    $out['upgradeCalls'] = array_values(array_filter($calls(), static fn (array $c): bool => $c['call'] === 'hall_up_start'));

    // == The group cabinet (the realtime server's signed call) ==
    $cab = static function (int $actor, string $kind, string $class, int $n, ?int $slot = null, ?string $o = null) use ($request, $answer, $seams, $sun): array {
        $body = ['op' => $o ?? ('hcab-' . bin2hex(random_bytes(8))), 'actor' => $actor, 'group' => $sun, 'kind' => $kind, 'slot' => $slot, 'class' => $class, 'n' => $n];
        $raw = json_encode($body);
        $r = $request(Method::Post, HallSocial::ROUTE_CABINET, [], [ServiceCall::HEADER => ServiceCall::sign('POST', HallSocial::ROUTE_CABINET, time(), bin2hex(random_bytes(8)), $raw, SECRET)], $raw);
        $h = new HallSocial($seams(0, $r));
        return $answer(static fn (): Response => $h->cabinetRoute($r));
    };
    $out['cabOutsider'] = $cab(DI, 'put', 'apple', 1);
    $out['cabTool'] = $cab(ADA, 'put', 'pick', 1);
    // Uses and wear: the cabinet keeps a count alone, so a used bottle would come back out full.
    $out['cabUses'] = $cab(ADA, 'put', 'potion_rook_balm', 1);
    $out['cabPole'] = $cab(ADA, 'put', 'note_pole', 1);
    $out['cabShort'] = $cab(BEA, 'put', 'apple', 99);
    $putOp = 'hcab-' . bin2hex(random_bytes(8));
    $out['cabPut'] = $cab(BEA, 'put', 'apple', 3, 2, $putOp);
    $out['cabPutAgain'] = $cab(BEA, 'put', 'apple', 3, 2, $putOp);
    $out['cabTake'] = $cab(CY, 'take', 'apple', 2);
    $out['cabTakeTooMany'] = $cab(CY, 'take', 'apple', 5);
    $out['cabEmpty'] = $cab(CY, 'take', 'apple', 1);
    $out['afterCab'] = $peek();
    $out['cabinetView'] = ['bea' => $view(BEA, $sun)['body']['cabinet'], 'di' => $view(DI, $sun)['body']['cabinet']];
    // A full cabinet: all 32 slots taken (stored straight, as a long-running group's would be).
    $full = array_fill(0, 32, ['classTsid' => 'plum', 'count' => 100]);
    $db->execute('UPDATE ' . $db->table(HallSocial::TABLE) . ' SET cabinet = ? WHERE group_id = ?', [json_encode($full), $sun]);
    $out['cabFull'] = $cab(ADA, 'put', 'apple', 1);

    // == A member leaves: their unsold stock and takings come back by mail, their boxes free ==
    $out['stockBeforeLeave'] = $stock(BEA, 2, ['op' => $op('hb'), 'class' => 'apple', 'n' => 3]);
    $db->execute('UPDATE ' . $db->table(HallSocial::BOXES_TABLE) . ' SET income = 40 WHERE group_id = ? AND uid = 2', [$sun]);
    $sentBefore = count($calls());
    $leave = static fn (int $as) => $groupsAs($as, Method::Delete, "/groddle/v1/groups/{$sun}/members", 'leave', [(string) $sun]);
    $out['leaveBea'] = $leave(BEA);
    $leftText = LedgerMail::hallLeftText('Sunday Club');
    $out['leaveMail'] = $db->rows('SELECT from_id, to_id, class_tsid, count, currants, status, text FROM ' . $db->table(LedgerMail::TABLE) . ' WHERE to_id = ? AND from_id = 0 AND text = ? ORDER BY class_tsid', [BEA, $leftText]);
    $out['leaveSubject'] = LedgerMail::subject(['from_id' => 0, 'text' => $leftText]);
    $out['leaveBox'] = $view(ADA, $sun)['body']['boxes'][1];
    $out['leaveNotes'] = array_values(array_map(static fn (array $c): array => $c['body'], array_filter(array_slice($calls(), $sentBefore), static fn (array $c): bool => $c['call'] === 'hall_note')));
    $out['leaveOps'] = $db->rows('SELECT actor_id, kind, n, total FROM ' . $db->table(HallSocial::OPS) . " WHERE kind = 'left'");
    $out['leaveCy'] = $leave(CY);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = true;
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
