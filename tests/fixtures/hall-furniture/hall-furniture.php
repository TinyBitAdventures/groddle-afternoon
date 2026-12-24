<?php
/**
 * What may be added to a hall: real furniture in styles that are out, that the player has (the site repo's
 * src/HallFurniture.php, HallSocial::decorate), against a throwaway MariaDB database
 * (test_groddle_hallkinds_<hex>) dropped at the end. Prints JSON for tests/hall-furniture-list.test.js.
 *
 *   php hall-furniture.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_HALL_FEATURES', true);
define('GRODDLE_REALTIME_SECRET', 'hall-both-rooms-test-secret-hall-both-rooms');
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
use Groddle\Minn\HallFurniture;
use Groddle\Minn\HallSocial;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerHall;
use Groddle\Minn\LedgerMail;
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
const ADA = 930;   // the administrator
const BEA = 931;   // a member let decorate
const CY = 932;    // a member who is not
const LAMP = 'furniture_ceilinglamp';
const BANNER = 'hall_furniture_banner';
const GLOBE = 'library_furniture_globe';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

/** decorate() as the route runs it: {status, ...} or {code, ...}. */
function change(Db $db, string $op, int $gid, int $me, int $rev, array $decor, string $room, ?string $take = null, int $otherRev = 0): array
{
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    try {
        $clean = HallSocial::cleanDecor(json_decode(json_encode($decor), true));
        return json_decode(json_encode(Ledger::atomically($db, static fn () => HallSocial::decorate($db, $ledger, Economy::shared(), $op, $gid, $me, $rev, $clean, time(), $room, $take, $otherRev))), true);
    } catch (RestError $e) {
        return ['code' => $e->errorCode, 'http' => $e->status, 'top' => json_decode(json_encode($e->topLevel), true)];
    }
}

$name = 'test_groddle_hallkinds_' . bin2hex(random_bytes(4));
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
    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        $state = ['inventory' => ['furniture_chair' => 6, LAMP => 2, 'trophy_gem' => 1, 'furniture_snap_frame' => 1], 'player' => ['currants' => 100], 'systems' => ['features' => ['homes' => ['decor' => ['storage' => ['bag_trophycase_ok' => 1], 'placed' => []]]]]];
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    }
    $n = 0;
    // A group with a built hall: its row as given (null: nobody has decorated it).
    $hall = static function (?array $decor = null, ?array $library = null) use ($db, $at, $now, &$n): int {
        $n++;
        $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (name, name_key, description, mode, created_by, created_at) VALUES (?, ?, '', 'public', ?, ?)", ["Club {$n}", "club {$n}", ADA, $at($now)]);
        $gid = $db->insertId();
        foreach ([ADA => ['admin', 0], BEA => ['member', 1], CY => ['member', 0]] as $id => [$role, $may]) {
            $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . ' (group_id, user_id, role, decorate, joined_at) VALUES (?, ?, ?, ?, ?)', [$gid, $id, $role, $may, $at($now)]);
        }
        $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES (?, '692', ?, ?, 200, 'built', ?, ?)", ["c-{$gid}", $gid, ADA, $at($now), $at($now)]);
        if ($decor !== null || $library !== null) {
            $db->execute('INSERT INTO ' . $db->table(HallSocial::TABLE) . " (group_id, job_id, decor, library_decor, rev, library_rev, updated_at) VALUES (?, '692', ?, ?, 0, 0, ?)", [$gid, $decor === null ? null : json_encode($decor), $library === null ? null : json_encode($library), $at($now)]);
        }
        return $gid;
    };
    $view = static fn (int $gid, int $me = ADA): array => json_decode(json_encode(HallSocial::view($db, $gid, $me, time())), true);
    $op = static fn (): string => 'hd-' . bin2hex(random_bytes(8));
    $row = static fn (string $c, int $id, int $x = 700): array => ['id' => $id, 'classTsid' => $c, 'x' => $x, 'y' => 620];
    // Everything the hall holds, both rooms.
    $total = static function (int $gid) use ($view): array {
        $v = $view($gid);
        $t = HallSocial::holdings($v['decor']);
        foreach (HallSocial::holdings($v['library']['decor']) as $c => $k) {
            $t[$c] = ($t[$c] ?? 0) + $k;
        }
        ksort($t);
        return $t;
    };
    $items = static function (int $id) use ($db): array {
        $l = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
        return (array) ($l->peek($id)['items'] ?? []);
    };
    $style = static fn (string $id, array $had = []): array => ['upgradeId' => $id] + ($had === [] ? [] : ['upgradeHistory' => array_map(static fn (string $to): array => ['from' => '0', 'to' => $to, 'when' => 1], $had)]);
    $short = static fn (array $r): array => array_intersect_key($r, ['status' => 1, 'why' => 1, 'text' => 1, 'code' => 1]);
    $kit = ['storage' => HallSocial::HALL_KIT + [LAMP => 1]];
    $try = static function (array $before, array $after, int $me = BEA) use ($db, $op, $hall, $short, $kit): array {
        return $short(change($db, $op(), $hall($before + $kit), $me, 0, $after + $kit, 'hall'));
    };
    $chair = $row('furniture_chair', 1);
    $plain = ['placed' => [$chair]];
    $wears = static fn (string $id, array $had = []): array => ['placed' => [$chair + $style($id, $had)]];

    // A style picked on a chair of the hall's: one that is offered, and each way of sending one that is not.
    $out['real'] = $try($plain, $wears('1', ['1']));
    foreach (['none' => '999999', 'hidden' => '5', 'nest' => '110', 'lab' => '9316', 'otherClass' => '173'] as $k => $id) {
        $out['bad'][$k] = $try($plain, $wears($id, [$id]));
    }
    $out['bad']['historyOnly'] = $try($plain, $wears('', ['999999']));
    $out['bad']['historyBesideReal'] = $try($plain, $wears('1', ['1', '110']));
    $out['bad']['number'] = $try($plain, ['placed' => [$chair + ['upgradeId' => 999999]]]);
    $out['bad']['list'] = $try($plain, ['placed' => [$chair + ['upgradeId' => ['5']]]]);
    $away = static fn (mixed $styles): array => ['storage' => HallSocial::HALL_KIT + [LAMP => 1, 'furniture_chair' => 1], 'styles' => ['furniture_chair' => $styles]];
    $out['bad']['storageRow'] = $try($plain, $away([$style('5')]));
    $out['bad']['storageWord'] = $try($plain, $away('5'));
    $out['bad']['cabinet'] = $try($plain, $plain + ['cabinetStyle' => '9325']);
    $out['bad']['cabinetHistory'] = $try($plain, $plain + ['cabinetHistory' => [['from' => '0', 'to' => '9325', 'when' => 1]]]);
    $out['cabinetReal'] = $try($plain, $plain + ['cabinetStyle' => '304', 'cabinetHistory' => [['from' => '0', 'to' => '304', 'when' => 1]]]);
    $out['fromPackStyled'] = $try(['placed' => []], $wears('5'));

    // A hall that already holds odd ones: loads, moves, goes away, comes out again, crosses rooms, dims; no second one.
    $odd = $wears('5', ['999999', '5']);
    $g = $hall($odd + ['cabinetStyle' => '9325'] + $kit, ['placed' => [], 'storage' => HallSocial::LIBRARY_KIT]);
    $out['odd']['view'] = $view($g)['decor']['placed'][0]['upgradeId'];
    $at0 = $view($g)['decor'];
    $moved = $at0;
    $moved['placed'][0]['x'] = 900;
    $out['odd']['move'] = $short(change($db, $op(), $g, BEA, 0, $moved, 'hall'));
    $put = ['placed' => [], 'storage' => $at0['storage'] + ['furniture_chair' => 1], 'styles' => ['furniture_chair' => [$style('5', ['999999', '5'])]]] + $at0;
    $out['odd']['put'] = $short(change($db, $op(), $g, BEA, 1, $put, 'hall'));
    $lib = $view($g)['library']['decor'];
    $out['odd']['cross'] = $short(change($db, $op(), $g, BEA, 0, ['placed' => [['id' => 5] + $chair + $style('5', ['999999', '5'])]] + $lib, 'library', 'furniture_chair', 2));
    $lib = $view($g)['library']['decor'];
    $second = $lib;
    $second['placed'][] = ['id' => 6] + $chair + $style('5');
    $out['odd']['second'] = $short(change($db, $op(), $g, BEA, 1, $second, 'library'));
    $change = $lib;
    $change['placed'][0]['upgradeId'] = '1';
    $out['odd']['changed'] = $short(change($db, $op(), $g, BEA, 1, $change, 'library'));

    // Kinds: made up, never owned, owned, owned once and given twice before a save, and a made-up piece already there.
    $with = static fn (string ...$c): array => ['placed' => array_map(static fn (string $k, int $i): array => ['id' => $i + 1, 'classTsid' => $k, 'x' => 300 + 80 * $i, 'y' => 620], $c, array_keys($c))];
    $out['kinds']['madeUp'] = $try($with(), $with('furniture_golden_throne'));
    $out['kinds']['item'] = $try($with(), $with('apple'));
    $out['kinds']['notOwned'] = $try($with(), $with('trophy_music_x_shiny'));
    $out['kinds']['notOwnedStored'] = $try($with(), ['placed' => [], 'storage' => HallSocial::HALL_KIT + [LAMP => 1, 'bag_sdb' => 3]]);
    $out['kinds']['owned'] = $try($with(), $with('trophy_gem'));
    $out['kinds']['twice'] = $try($with(), $with('trophy_gem'));
    $out['kinds']['others'] = $try($with(), $with('trophy_gem'), ADA);
    $out['kinds']['atHome'] = $try($with(), $with('bag_trophycase_ok'));
    $out['kinds']['frame'] = $try($with(), ['placed' => [['id' => 1, 'classTsid' => 'furniture_snap_frame', 'x' => 300, 'y' => 500]]]);
    $out['kinds']['ledger'] = $try($with(), $with('furniture_chair', 'furniture_chair'));
    $out['kinds']['inDisplay'] = $try($with('bag_furniture_sdb'), ['placed' => [['display' => ['classTsid' => 'trophy_spice', 'count' => 5]] + $with('bag_furniture_sdb')['placed'][0]]]);
    $strange = $with('furniture_golden_throne', 'furniture_chair');
    $shifted = $strange;
    $shifted['placed'][0]['x'] = 640;
    $out['kinds']['already'] = $try($strange, $shifted);
    $out['kinds']['kit'] = $try(['placed' => []], ['placed' => [$row(BANNER, 1)], 'storage' => [LAMP => 1] + array_diff_key(HallSocial::HALL_KIT, [BANNER => 1])]);
    // Every kind and every style the list names, sent plain or worn, is let through by the style and kind check.
    $list = json_decode((string) file_get_contents($extension . '/data/hall-furniture.json'), true);
    $no = [];
    foreach ($list['kinds'] as $c) {
        foreach (['', ...($list['styles'][$c] ?? [])] as $id) {
            if (HallFurniture::refusal([[]], [['placed' => [['classTsid' => $c, 'upgradeId' => $id]]]]) !== null) {
                $no[] = "{$c}:{$id}";
            }
        }
    }
    $out['listRefused'] = $no;
    $out['refuseLog'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Ledger::LOG) . " WHERE kind = 'refuse'");
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out);
