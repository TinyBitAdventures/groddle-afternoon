<?php
/**
 * I660 and I703: what is put away in the Hall Room placed in the Library and the other way round, and the one
 * Ceiling Lamp every hall is given (the site repo's src/HallSocial.php), against a throwaway MariaDB database
 * (test_groddle_hallboth_<hex>) made from the site's minn.json and dropped at the end. Prints what happened as
 * JSON (tests/hall-both-rooms-i660.test.js). The players are made-up fixtures; a fake answers the site's signed
 * calls to the realtime server.
 *
 *   php both.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> [worker <db> <start> <json>]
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

if (($argv[6] ?? '') === 'worker') {
    $db = new Db(connect($host, $user, $pass, $argv[7]), PREFIX);
    $a = json_decode($argv[9], true);
    usleep(max(0, (int) (((float) $argv[8] - microtime(true)) * 1e6)));
    echo json_encode(change($db, $a['op'], $a['gid'], $a['me'], $a['rev'], $a['decor'], $a['room'], $a['take'], $a['otherRev']));
    exit;
}

$name = 'test_groddle_hallboth_' . bin2hex(random_bytes(4));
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
        $state = ['inventory' => ['furniture_chair' => 6, LAMP => 2], 'player' => ['currants' => 100], 'systems' => ['features' => []]];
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
    // The hall's furniture all out on the floor, as the game's first save of a room has it.
    $kitOut = static fn (array $kit): array => array_map(static fn (string $c, int $i): array => $row($c, $i + 1, 300 + 90 * $i), array_keys($kit), range(0, count($kit) - 1));
    $hallOut = $kitOut(HallSocial::HALL_KIT);
    $libOut = $kitOut(HallSocial::LIBRARY_KIT);

    // == I703: the lamp ==
    $g = $hall();
    $out['lampFresh'] = $view($g)['decor'];
    // The game stands the kit out; the lamp stays put away. A game open since before sends no lamp at all.
    $o = ['new' => ['placed' => $hallOut, 'storage' => [LAMP => 1]], 'old' => ['placed' => $hallOut, 'storage' => []]];
    foreach ($o as $k => $sent) {
        $gid = $hall();
        $first = change($db, $op(), $gid, ADA, 0, $sent, 'hall');
        $saves = [];
        foreach ([BEA, ADA, BEA] as $i => $who) {
            $saves[] = change($db, $op(), $gid, $who, $i + 1, $view($gid)['decor'], 'hall')['status'] ?? '';
        }
        $out['lampSaved'][$k] = ['first' => $first['decor']['storage'], 'gave' => $first['gave'], 'told' => isset($first['decor'][HallSocial::LAMP_GIVEN]), 'saves' => $saves, 'total' => $total($gid)];
    }
    // An existing hall, decorated before (its storage kept, and one from before rooms kept a storage).
    $old = $hall(['placed' => $hallOut, 'storage' => ['furniture_chair' => 1]], ['placed' => $libOut, 'storage' => []]);
    $out['lampOldBefore'] = $total($old);
    $out['lampLibrarySave'] = change($db, $op(), $old, ADA, 0, ['placed' => $libOut, 'storage' => [], 'floor' => 'x'], 'library')['status'];
    $out['lampOldAfterLibrary'] = $total($old);
    $r1 = change($db, $op(), $old, BEA, 0, ['placed' => $hallOut, 'storage' => ['furniture_chair' => 1]], 'hall');
    $out['lampOldHealed'] = $r1['decor']['storage'];
    // The mark is the site's: a game cannot take it off, and a room sent without the lamp now is short of it.
    $out['lampAgainMark'] = change($db, $op(), $old, BEA, 1, ['hallLamp' => false] + $r1['decor'], 'hall')['decor']['storage'];
    $out['lampThrown'] = change($db, $op(), $old, BEA, 2, ['placed' => $hallOut, 'storage' => ['furniture_chair' => 1]], 'hall');
    $out['lampOldTotal'] = $total($old);
    $legacy = $hall(['placed' => [$row(BANNER, 1)]]);
    $out['lampLegacy'] = $view($legacy)['decor']['storage'];
    // A light turned down or a Steward's move by an older game in a hall not given its lamp yet.
    $lit = $hall(['placed' => [$row('furniture_floorlamp', 1)], 'storage' => HallSocial::HALL_KIT]);
    $out['lampDimmed'] = change($db, $op(), $lit, CY, 0, ['placed' => [$row('furniture_floorlamp', 1) + ['light' => 0.5]], 'storage' => HallSocial::HALL_KIT], 'hall');
    // A member's own lamp, given by an older game that had not seen the hall's: theirs stays in the pack or is the hall's, never both.
    $own = $hall(['placed' => $hallOut, 'storage' => []]);
    $lampsBefore = $items(ADA)[LAMP] ?? 0;
    $a = change($db, $op(), $own, ADA, 0, ['placed' => [...$hallOut, $row(LAMP, 9)], 'storage' => []], 'hall');
    $out['lampOwn'] = ['gave' => $a['gave'], 'hall' => $total($own)[LAMP], 'pack' => ($items(ADA)[LAMP] ?? 0) - $lampsBefore];
    $b = change($db, $op(), $own, ADA, 1, ['placed' => [...$hallOut, $row(LAMP, 9), $row(LAMP, 10, 900)], 'storage' => []], 'hall');
    $out['lampOwnSecond'] = ['gave' => $b['gave'], 'hall' => $total($own)[LAMP], 'pack' => ($items(ADA)[LAMP] ?? 0) - $lampsBefore];
    // Released: the hall's lamp stays, the member's own second one is mailed.
    $rel = Ledger::atomically($db, static fn () => HallSocial::release($db, $own, '692', ADA, time()));
    $out['releaseTwo'] = $rel['items'];
    $never = $hall(['placed' => $hallOut, 'storage' => ['furniture_chair' => 1]]);
    $out['releaseUnmarked'] = Ledger::atomically($db, static fn () => HallSocial::release($db, $never, '692', ADA, time()))['items'];

    // == I660: from one room to the other ==
    $style = ['upgradeId' => '77', 'upgradeName' => 'Test'];
    $g = $hall(['placed' => array_slice($hallOut, 1), 'storage' => [BANNER => 1, 'furniture_chair' => 2], 'styles' => ['furniture_chair' => [$style]]], ['placed' => array_slice($libOut, 0, 5), 'storage' => ['library_furniture_table' => 1]]);
    $before = $total($g);
    $lib = $view($g)['library']['decor'];
    $withBanner = ['placed' => [...$lib['placed'], $row(BANNER, 20, 900)]] + $lib;
    $out['share'] = [$view($g)['share'], $view($g, CY)['share']];
    $first = $op();
    $out['moveNoRight'] = change($db, $op(), $g, CY, 0, $withBanner, 'library', BANNER, 0);
    $out['moveUntold'] = change($db, $op(), $g, BEA, 0, $withBanner, 'library');
    $out['moveOtherStale'] = change($db, $op(), $g, BEA, 0, $withBanner, 'library', BANNER, 7);
    $out['move'] = change($db, $first, $g, BEA, 0, $withBanner, 'library', BANNER, 0);
    $out['moveRetry'] = change($db, $first, $g, BEA, 0, $withBanner, 'library', BANNER, 0);
    $out['moveRetryOther'] = change($db, $first, $g, ADA, 0, $withBanner, 'library', BANNER, 0);
    $out['moveSame'] = $total($g) === $before;
    $v = $view($g);
    $out['moveRevs'] = [$v['rev'], $v['library']['rev']];
    $out['moveAfter'] = ['hall' => $v['decor']['storage'], 'library' => array_column($v['library']['decor']['placed'], 'classTsid')];
    // Asked for again with both revs right: it is not put away there now.
    $out['moveGone'] = change($db, $op(), $g, BEA, 1, ['placed' => [...$withBanner['placed'], $row(BANNER, 21)]] + $withBanner, 'library', BANNER, 1);
    // Someone in the Hall Room with the layout from before (an older game): stale, then a layout that still has the banner.
    $stale = ['placed' => array_slice($hallOut, 1), 'storage' => [BANNER => 1, 'furniture_chair' => 2]];
    $out['hallStale'] = change($db, $op(), $g, ADA, 0, $stale, 'hall');
    $out['hallCopy'] = change($db, $op(), $g, ADA, 1, ['storage' => [BANNER => 1] + $v['decor']['storage']] + $v['decor'], 'hall');
    // Asked for, and not put in the layout sent: it would leave the hall.
    $out['moveDropped'] = change($db, $op(), $g, BEA, 1, $v['library']['decor'], 'library', 'furniture_chair', 1);
    // The other way round, and the plain chair before the styled one.
    $d = $view($g)['decor'];
    $d['storage']['library_furniture_table'] = 1;
    $out['back'] = change($db, $op(), $g, ADA, 1, $d, 'hall', 'library_furniture_table', 1);
    $chairs = [];
    foreach ([30, 31] as $id) {
        $v = $view($g);
        $l = $v['library']['decor'];
        $l['placed'][] = $row('furniture_chair', $id);
        $a = change($db, $op(), $g, BEA, $v['library']['rev'], $l, 'library', 'furniture_chair', $v['rev']);
        $chairs[] = ['status' => $a['status'], 'left' => $a['other']['decor']['storage']['furniture_chair'] ?? 0, 'styles' => $a['other']['decor']['styles'] ?? null];
    }
    $out['chairs'] = $chairs;
    $out['totalSame'] = $total($g) === $before;
    // A room nobody has decorated: its kit stands out, so only the lamp can be taken, and it stays that room.
    $f = $hall();
    $out['freshKit'] = change($db, $op(), $f, ADA, 0, ['placed' => [...$libOut, $row(BANNER, 9)], 'storage' => []], 'library', BANNER, 0);
    $out['freshLibrary'] = change($db, $op(), $f, ADA, 0, ['placed' => [...$hallOut, $row(GLOBE, 9)], 'storage' => [LAMP => 1]], 'hall', GLOBE, 0);
    $out['freshLamp'] = change($db, $op(), $f, ADA, 0, ['placed' => [...$libOut, $row(LAMP, 9)], 'storage' => []], 'library', LAMP, 0)['status'];
    $out['freshAfter'] = $view($f)['decor'];
    $out['freshTotal'] = $total($f);

    // == Two members at once: the same piece asked for by eight requests together, in real processes ==
    $race = static function (callable $make) use ($argv, $name): array {
        $start = microtime(true) + 1.2;
        $procs = [];
        for ($i = 0; $i < 8; $i++) {
            $cmd = [PHP_BINARY, ...array_merge(...array_map(static fn (string $e): array => ['-d', $e], getenv('HALL_BOTH_INI') ? explode(' ', (string) getenv('HALL_BOTH_INI')) : [])), $argv[0], $argv[1], $argv[2], $argv[3], $argv[4], $argv[5], 'worker', $name, (string) $start, json_encode($make($i))];
            $pipes = [];
            $procs[] = [proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes), $pipes];
        }
        $got = [];
        foreach ($procs as [$p, $pipes]) {
            $text = stream_get_contents($pipes[1]) . stream_get_contents($pipes[2]);
            proc_close($p);
            $a = json_decode($text, true);
            $got[] = is_array($a) ? ($a['status'] ?? $a['code'] ?? '?') . (empty($a['again']) ? '' : ':again') : $text;
        }
        sort($got);
        return $got;
    };
    $r = $hall(['placed' => array_slice($hallOut, 1), 'storage' => [BANNER => 1]], ['placed' => $libOut, 'storage' => []]);
    $was = $total($r);
    $ld = ['placed' => [...$libOut, $row(BANNER, 20)], 'storage' => []];
    $hd = ['placed' => [...array_slice($hallOut, 1), $row(BANNER, 20)], 'storage' => [LAMP => 1]];
    // Half take it for the Library, half place it in the Hall Room, all having seen the same hall.
    $out['race'] = $race(static fn (int $i): array => ['op' => $op(), 'gid' => $r, 'me' => $i % 4 < 2 ? ADA : BEA, 'rev' => 0, 'decor' => $i % 2 ? $ld : $hd, 'room' => $i % 2 ? 'library' : 'hall', 'take' => $i % 2 ? BANNER : null, 'otherRev' => 0]);
    $out['raceSame'] = $total($r) === $was;
    // The same request eight times at once (a retry crossing its first try).
    $r = $hall(['placed' => array_slice($hallOut, 1), 'storage' => [BANNER => 1]], ['placed' => $libOut, 'storage' => []]);
    $was = $total($r);
    $same = $op();
    $out['raceRetry'] = $race(static fn (int $i): array => ['op' => $same, 'gid' => $r, 'me' => BEA, 'rev' => 0, 'decor' => $ld, 'room' => 'library', 'take' => BANNER, 'otherRev' => 0]);
    $out['raceRetrySame'] = $total($r) === $was;

    // == Many members, old and new games, stale views and retries, at random: nothing doubled, nothing lost ==
    mt_srand(660703);
    $z = $hall();
    $sum = static function () use ($total, $items, $z): array {
        $t = $total($z);
        foreach ([ADA, BEA] as $id) {
            foreach (['furniture_chair', LAMP] as $c) {
                $t[$c] = ($t[$c] ?? 0) + ($items($id)[$c] ?? 0);
            }
        }
        ksort($t);
        return $t;
    };
    $begin = $sum();
    $views = [ADA => $view($z), BEA => $view($z)];
    $lastCall = null;
    $count = [];
    $broke = null;
    for ($i = 0; $i < 400 && $broke === null; $i++) {
        $me = [ADA, BEA][mt_rand(0, 1)];
        if (mt_rand(0, 9) < 6) {
            $views[$me] = $view($z);
        }
        if ($lastCall !== null && mt_rand(0, 9) === 0) {
            $a = change($db, ...$lastCall);
            $k = 'retry';
        } else {
            $v = $views[$me];
            $room = ['hall', 'library'][mt_rand(0, 1)];
            $mine = $room === 'hall' ? $v['decor'] : $v['library']['decor'];
            $theirs = $room === 'hall' ? $v['library']['decor'] : $v['decor'];
            $rev = $room === 'hall' ? $v['rev'] : $v['library']['rev'];
            $other = $room === 'hall' ? $v['library']['rev'] : $v['rev'];
            $id = 1 + max([0, ...array_column($mine['placed'], 'id')]);
            $take = null;
            $k = ['take', 'takeOld', 'pickUp', 'place', 'pack', 'invent', 'drop', 'takeStore'][mt_rand(0, 7)];
            $stored = array_keys($mine['storage'] ?: []);
            $away = array_keys($theirs['storage'] ?: []);
            if (($k === 'take' || $k === 'takeOld' || $k === 'takeStore') && $away !== []) {
                $c = $away[array_rand($away)];
                if ($k === 'takeStore') {
                    $mine['storage'][$c] = ($mine['storage'][$c] ?? 0) + 1;
                } else {
                    $mine['placed'][] = $row($c, $id);
                }
                $take = $k === 'takeOld' ? null : $c;
            } elseif ($k === 'pickUp' && $mine['placed'] !== []) {
                $p = array_pop($mine['placed']);
                $mine['storage'][$p['classTsid']] = ($mine['storage'][$p['classTsid']] ?? 0) + 1;
            } elseif ($k === 'place' && $stored !== []) {
                $c = $stored[array_rand($stored)];
                if (--$mine['storage'][$c] < 1) {
                    unset($mine['storage'][$c]);
                }
                $mine['placed'][] = $row($c, $id);
            } elseif ($k === 'pack') {
                $mine['placed'][] = $row([LAMP, 'furniture_chair'][mt_rand(0, 1)], $id);
            } elseif ($k === 'invent') {
                $c = [BANNER, GLOBE][mt_rand(0, 1)];
                $mine['storage'][$c] = ($mine['storage'][$c] ?? 0) + 1;
            } elseif ($k === 'drop') {
                if ($stored !== []) {
                    unset($mine['storage'][$stored[0]]);
                } else {
                    array_shift($mine['placed']);
                }
            }
            $lastCall = [$op(), $z, $me, $rev, $mine, $room, $take, $other];
            $a = change($db, ...$lastCall);
        }
        $k .= ':' . ($a['status'] ?? $a['code']);
        $count[$k] = ($count[$k] ?? 0) + 1;
        if ($sum() !== $begin) {
            $broke = ['step' => $i, 'did' => $k, 'begin' => $begin, 'now' => $sum()];
        }
    }
    ksort($count);
    $out['fuzz'] = ['broke' => $broke, 'count' => $count];

    // == The route: the Library must be built, and both rooms are told ==
    $caps = Capabilities::fromDb($db);
    $reply = ['status' => 'ok'];
    $server = new Fake(['*' => static function () use (&$reply) { return $reply; }]);
    $g = $hall(['placed' => array_slice($hallOut, 1), 'storage' => [BANNER => 1]], ['placed' => $libOut, 'storage' => []]);
    $route = static function (array $body) use ($g, $db, $site, $caps, $server): array {
        $r = new Request(Method::Put, "/groddle/v1/halls/{$g}/decor", [], [], [], json_encode($body), true, 'groddle.test');
        try {
            $a = (new HallSocial(new Seams($db, $site, $r, Reader::forUser(ADA, $caps, '', 'token-' . ADA), $server->http())))->decorRoute($r, (string) $g);
            return ['status' => $a->status, 'body' => json_decode($a->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode];
        }
    };
    $ask = static fn (array $more = []): array => $more + ['op' => $op(), 'rev' => 0, 'room' => 'library', 'decor' => $ld, 'take' => BANNER, 'otherRev' => 0];
    $out['routeOffline'] = $route($ask());
    $reply = ['status' => 'ok', 'upgrades' => [['id' => 'garden', 'at' => 1]]];
    $out['routeUnbuilt'] = $route($ask());
    $reply = ['status' => 'ok', 'upgrades' => [['id' => 'library', 'at' => 1700000000000]]];
    foreach (['take' => ['take' => 'Not A Class'], 'takeList' => ['take' => [BANNER]], 'rev' => ['otherRev' => '0'], 'noRev' => ['otherRev' => null]] as $k => $bad) {
        $out['routeBad'][$k] = $route($ask($bad))['status'];
    }
    $sent = count($server->sent());
    $out['routeMove'] = $route($ask());
    $out['routeTold'] = array_values(array_filter(array_map(static function ($o): ?array {
        parse_str((string) parse_url($o->url, PHP_URL_QUERY), $q);
        $b = json_decode((string) $o->body, true);
        return ($q['call'] ?? '') === 'hall_note' ? [$b['kind'], $b['room'] ?? 'hall', $b['rev']] : null;
    }, array_slice($server->sent(), $sent))));
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = true;
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
