<?php
// Two players swap homes against a real database (tests/home-swap-i1328.test.js): HomeSwap's money, homes, keys and races.
declare(strict_types=1);
[, $engine, $extension, $public, $host, $user, $pass] = $argv;
$race = $argv[7] ?? null; // a child of the race: the database's name, then what it does
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('a', 48));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\Buddies;
use Groddle\Minn\Characters;
use Groddle\Minn\Economy;
use Groddle\Minn\HomeKinds;
use Groddle\Minn\HomeSwap;
use Groddle\Minn\HomeSwapPretend;
use Groddle\Minn\HomeTending;
use Groddle\Minn\Ledger;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Neighbours;
use Groddle\Minn\PlaceAccess;
use Groddle\Minn\Quarter;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
const LOTS = 'GQRTEST1100BLK1';
const TOWER = 'GAPTTEST000FLR1';
const TOWER2 = 'GAPTTEST000FLR3';
const SOON = 'GAPTTEST000FLR2';
const BOG = 'GQFTEST00000001';
const BOG2 = 'GQFTEST00000002';
const TREES = 'GTRDW1100BLOCK1';
const GROUND = 'GTRTS1100BLOCK1';
const MODEL = 'GMDTEST00000001';
const MODEL2 = 'GMDTEST00000002';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = $race ?? 'test_groddle_swap_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
if ($race === null) {
    $root->query("CREATE DATABASE `{$name}`");
}
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    if ($race === null) {
        $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $site->setOption('home', 'https://groddle.test');
        $site->setOption('groddle_static_root', $public);
        $statements = [];
        foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
            $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
        }
        (new DbDelta($db))->apply($statements, true);
    }
    $tLots = $db->table(Quarter::TABLE);
    $tSwaps = $db->table(HomeSwap::TABLE);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $call = static function (string $fn, string $path, array $body, int $as, array $more = []) use ($seams): array {
        $r = new Request(Method::Post, $path, [], [], [], (string) json_encode($body), true, 'groddle.test');
        try {
            $class = $fn === 'act' ? HomeSwapPretend::class : HomeSwap::class;
            $res = (new $class($seams($as, $r)))->{$fn}($r, ...$more);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode, 'text' => $e->getMessage()];
        }
    };
    $postSigned = static function (string $route, array $body) use ($seams): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        $q = new Quarter($seams(0, $r));
        $res = $route === Quarter::MOVE ? $q->moveRoute($r) : ($route === Quarter::CLAIM ? $q->claimRoute($r) : $q->releaseRoute($r));
        $a = json_decode($res->body, true);
        unset($a['lots']);
        return ['http' => $res->status] + $a;
    };
    $op = static fn (): string => 'quarter-' . bin2hex(random_bytes(8));
    $answer = static fn (int $as, int $id, string $do, string $terms = ''): array => $call('answerRoute', '/', ['do' => $do, 'terms' => $terms], $as, [(string) $id]);

    if ($race !== null) {
        // One child: wait for the bell, then do its one thing.
        [$do, $as, $id, $terms, $bell] = array_slice($argv, 8, 5);
        time_sleep_until((float) $bell);
        echo json_encode($do === 'sell'
            ? $postSigned(Quarter::RELEASE, ['op' => $op(), 'id' => (int) $as, 'street' => $id, 'lot' => (int) $terms])
            : $answer((int) $as, (int) $id, $do, $terms)), "\n";
        return;
    }

    $save = static function (int $id, string $char, int $currants, array $homes = [], bool $on = true, bool $owned = true) use ($db, $at, $now): void {
        $state = ['inventory' => (object) [], 'player' => ['currants' => $currants, 'level' => 40], 'systems' => ['home' => ['owned' => $owned, 'style' => 'meadow'], 'quests' => ['active' => (object) [], 'completed' => []], 'features' => ['homes' => (object) $homes, 'home-swap' => ['on' => $on]]]];
        $data = json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
        if ($db->value('SELECT ID FROM ' . $db->table('users') . ' WHERE ID = ?', [$id]) === null) {
            $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
            // Administrators: the shortest way to be a tester here.
            $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$id === 12 ? 'subscriber' : 'administrator' => true])]);
            $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $at($now - 86400)]);
            $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $data, $at($now)]);
        } else {
            $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET data = ?, version = version + 1 WHERE user_id = ?', [$data, $id]);
        }
    };
    $save(7, 'Zz Ada', 90000);
    $save(8, 'Zz Bo', 90000);
    $save(9, 'Zz Cy', 90000);
    $save(10, 'Zz Di', 1500);
    $save(11, 'Zz Off', 9000, [], false);
    $save(12, 'Zz New', 9000);
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    foreach ([7, 8, 9, 10, 11, 12] as $p) {
        Ledger::atomically($db, static fn () => $ledger->lock($p, $now));
    }
    (new Quarter($seams(0, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test'))))->migrate();
    foreach ([7, 8, 9] as $p) {
        $db->execute('INSERT INTO ' . $db->table(Quarter::UNLOCKS) . ' (user_id, tier, slots, paid, op, unlocked_at) VALUES (?, 2, 2, 0, ?, ?)', [$p, "t{$p}", $at($now)]);
    }
    $purse = static fn (int $id): int => (int) ($ledger->peek($id)['currants'] ?? -1);
    // A home as it stands; $paid and the day it was bought are set, so what is kept shows.
    $give = static function (int $id, string $street, int $lot, string $kind, int $room = 0, int $paid = 5000, array $more = []) use ($db, $tLots): void {
        $row = $more + ['street' => $street, 'lot' => $lot, 'user_id' => $id, 'kind' => $kind, 'room' => $room, 'paid' => $paid, 'claimed_at' => '2026-12-01 10:00:00'];
        $db->execute("INSERT INTO {$tLots} (" . implode(', ', array_keys($row)) . ') VALUES (' . implode(', ', array_fill(0, count($row), '?')) . ')', array_values($row));
    };
    $clear = static function () use ($db, $tLots, $tSwaps): void {
        $db->execute("DELETE FROM {$tLots}");
        $db->execute("DELETE FROM {$tSwaps}");
        $db->execute('DELETE FROM ' . $db->table('options') . " WHERE option_name LIKE 'minn_throttle_%'");
    };
    $rows = static fn (int $id): array => array_map(static fn (array $r): string => "{$r['kind']}:{$r['room']}@{$r['street']}#{$r['lot']} paid {$r['paid']}", $db->rows("SELECT * FROM {$tLots} WHERE user_id = ? ORDER BY kind, room", [$id]));
    $all = static fn (): int => (int) $db->value("SELECT COUNT(*) FROM {$tLots}");
    $look = static fn (int $as, string $street, int $lot): array => $call('lookRoute', '/', ['street' => $street, 'lot' => $lot], $as);
    $terms = static function (array $look, string $street, int $lot, string $mode): string {
        foreach ($look['mine'] ?? [] as $p) {
            foreach ($p['modes'] as $m) {
                if ($p['home']['street'] === $street && $p['home']['lot'] === $lot && $m['mode'] === $mode) {
                    return $m['terms'];
                }
            }
        }
        return 'none';
    };
    $offer = static function (int $as, array $from, array $to, string $mode, ?string $o = null, ?string $mark = null) use ($call, $look, $terms): array {
        $mark ??= $terms($look($as, $to[0], $to[1]), $from[0], $from[1], $mode);
        return $call('offerRoute', '/', ['op' => $o ?? 'hsw-' . bin2hex(random_bytes(8)), 'street' => $from[0], 'lot' => $from[1], 'toStreet' => $to[0], 'toLot' => $to[1], 'mode' => $mode, 'terms' => $mark], $as) + ['id' => 0];
    };
    $list = static fn (int $as): array => $call('listRoute', '/', [], $as);
    $yes = static function (int $as, int $id) use ($list, $answer): array {
        foreach ($list($as)['offers'] as $o) {
            if ($o['id'] === $id) {
                return $answer($as, $id, 'accept', $o['terms']);
            }
        }
        return ['code' => 'not listed'];
    };
    $why = static fn (array $a): string => str_replace('groddle_swap_', '', (string) ($a['code'] ?? 'ok'));

    // —— Same size, everything left where it is ——
    $give(7, TOWER, 110, 'apartment', 0, 9000, ['show_name' => 0]);
    $give(7, LOTS, 1105, 'lot', 0, 4000);
    $give(8, TOWER2, 310, 'apartment', 2, 1000);
    Neighbours::grantKey($db, 7, 9, 'apartment', true, $at($now));
    Neighbours::grantKey($db, 8, 9, 'apartment:2', true, $at($now));
    PlaceAccess::set($db, 7, 'apartment', PlaceAccess::LOCKED);
    $l = $look(7, TOWER2, 310);
    $out['look'] = [$l['with'], $l['home'], array_map(static fn (array $p): array => [$p['home']['kind'], $p['home']['address'] ?? false, array_map(static fn (array $m): array => [$m['mode'], $m['fee'], $m['why'] ?? ''], $p['modes'])], $l['mine'])];
    $was = [$purse(7), $purse(8)];
    $o = 'hsw-' . bin2hex(random_bytes(8));
    $a = $offer(7, [TOWER, 110], [TOWER2, 310], 'keep', $o);
    $out['twoPresses'] = $offer(7, [TOWER, 110], [TOWER2, 310], 'keep', $o)['id'] === $a['id'];
    $out['hears'] = array_map(static fn (array $x): array => [$x['out'], $x['with']['name'], $x['gives']['street'], $x['gets']['street'], $x['fee'], $x['mode']], $list(8)['offers']);
    $out['notTheirs'] = [$why($answer(9, $a['id'], 'accept', $list(8)['offers'][0]['terms'])), $why($answer(7, $a['id'], 'accept', $list(8)['offers'][0]['terms'])), $why($answer(8, $a['id'], 'withdraw')), $why($answer(8, $a['id'], 'accept', 'other'))];
    $out['before'] = [$rows(7), $rows(8), $purse(7) === $was[0]];
    $out['keep'] = $why($yes(8, $a['id']));
    $out['after'] = [$rows(7), $rows(8)];
    $out['spent'] = [$was[0] - $purse(7), $was[1] - $purse(8)];
    $out['kept'] = $db->rows("SELECT user_id, show_name, claimed_at FROM {$tLots} WHERE kind = 'apartment' ORDER BY user_id");
    $out['keys'] = [Neighbours::keyIn($db, 7, 9, 'apartment'), Neighbours::keyIn($db, 8, 9, 'apartment:2'), PlaceAccess::get($db, 7, 'apartment')];
    // The answer lost on the way, asked again; and what each reads.
    $out['again'] = [$answer(8, $a['id'], 'accept', 'x')['http'], $was[0] - $purse(7), $was[1] - $purse(8)];
    $r7 = $list(7)['answered'][0];
    $r8 = $list(8)['answered'][0];
    $out['read'] = [[$r7['what'], $r7['gave']['street'], $r7['got']['street'], $r7['fee']], [$r8['what'], $r8['gave']['street'], $r8['got']['street']], $r7['op'] !== $r8['op']];
    $out['ledgerOps'] = array_map('intval', array_column($db->rows('SELECT a_id FROM ' . $db->table(Ledger::TRADES) . ' WHERE trade_id IN (?) ORDER BY a_id', [[$r7['op'], $r8['op']]]), 'a_id'));
    $answer(7, $a['id'], 'seen');
    $answer(8, $a['id'], 'seen');
    $out['seen'] = [$list(7)['answered'], $list(8)['answered']];

    // —— Different homes, boxed up ——
    $clear();
    $save(7, 'Zz Ada', 90000, ['apartmentRooms' => ['1' => ['placed' => [['id' => 1, 'classTsid' => 'bag_furniture_chair', 'x' => 1, 'y' => 1]]]]]);
    $give(7, MODEL, 505, 'model', 1, 60000);
    $give(7, TOWER, 110, 'apartment', 0, 700);
    $give(8, TOWER, 120, 'apartment', 0, 2500);
    Neighbours::grantKey($db, 7, 9, 'model:1', true, $at($now));
    PlaceAccess::set($db, 7, 'model:1', PlaceAccess::OPEN);
    $l = $look(8, MODEL, 505);
    $out['hidesPaid'] = str_contains(json_encode($l), 'paid') || str_contains(json_encode($l), '60000');
    $out['boxOnly'] = array_column($l['mine'][0]['modes'], 'mode');
    $was = [$purse(7), $purse(8)];
    $a = $offer(8, [TOWER, 120], [MODEL, 505], 'box');
    $out['box'] = $why($yes(7, $a['id']));
    $out['boxAfter'] = [$rows(7), $rows(8), $was[0] - $purse(7), $was[1] - $purse(8)];
    $out['boxKeys'] = [Neighbours::keyIn($db, 7, 9, 'model:1'), Neighbours::keyIn($db, 7, 9, 'apartment:2'), PlaceAccess::get($db, 7, 'apartment:2'), PlaceAccess::get($db, 7, 'model:1')];
    // Sold right after, neither gets more than their own old home would have brought.
    $out['resale'] = [$postSigned(Quarter::RELEASE, ['op' => $op(), 'id' => 7, 'street' => TOWER, 'lot' => 120])['currants'] ?? null, $postSigned(Quarter::RELEASE, ['op' => $op(), 'id' => 8, 'street' => MODEL, 'lot' => 505])['currants'] ?? null];
    // Same size, packed because they asked: another room number, never the old one.
    $clear();
    $save(7, 'Zz Ada', 90000);
    $give(7, TOWER, 110, 'apartment', 0);
    $give(8, TOWER, 120, 'apartment', 0);
    $out['sameBox'] = [$why($yes(8, $offer(7, [TOWER, 110], [TOWER, 120], 'box')['id'])), $rows(7), $rows(8)];

    // —— Quarter lots, treehouses, estates, Bottletrees ——
    $clear();
    $give(7, LOTS, 1105, 'lot', 0, 4000, ['lot_name' => 'Mossy Corner', 'home_house' => 1]);
    $give(8, LOTS, 1115, 'lot', 0, 0);
    $out['lots'] = [array_column($look(7, LOTS, 1115)['mine'][0]['modes'], 'mode'), $why($yes(8, $offer(7, [LOTS, 1105], [LOTS, 1115], 'keep')['id'])), $rows(7), $rows(8), $db->row("SELECT lot_name, home_house FROM {$tLots} WHERE user_id = 7")];
    $clear();
    $give(7, TREES, 1105, 'treehouse');
    $give(8, TREES, 1115, 'treehouse');
    $give(9, GROUND, 1105, 'treehouse');
    $out['trees'] = [$why($yes(8, $offer(7, [TREES, 1105], [TREES, 1115], 'keep')['id'])), $db->rows("SELECT user_id, lot, tree_style FROM {$tLots} WHERE street = ? ORDER BY user_id", [TREES]), array_column($look(7, GROUND, 1105)['mine'][0]['modes'], 'mode')];
    $clear();
    $give(7, MODEL, 505, 'model', 1);
    $give(8, MODEL, 515, 'model', 3);
    $give(9, MODEL2, 505, 'model', 1);
    $out['estates'] = [array_column($look(7, MODEL2, 505)['mine'][0]['modes'], 'mode'), $why($yes(8, $offer(7, [MODEL, 505], [MODEL, 515], 'keep')['id'])), $rows(7), $rows(8)];
    $clear();
    $piece = [['id' => 1, 'classTsid' => 'bag_furniture_chair', 'x' => 1, 'y' => 1]];
    $give(7, BOG, 101, 'apartment');
    $give(8, BOG2, 105, 'apartment');
    $save(7, 'Zz Ada', 90000, ['apartment' => ['placed' => $piece]]);
    $modes = static fn (array $l): array => array_map(static fn (array $m): string => $m['mode'] . ' ' . ($m['why'] ?? 'ok'), $l['mine'][0]['modes']);
    $out['bog'] = [$modes($look(7, BOG2, 105)), $modes($look(8, BOG, 101))];
    $save(7, 'Zz Ada', 90000, ['apartment' => ['placed' => $piece, 'bogLayout' => 'twin']]);
    $out['bogLaid'] = $modes($look(7, BOG2, 105));

    // —— Refused, with nothing changed ——
    $clear();
    $save(7, 'Zz Ada', 90000);
    $give(7, TOWER, 110, 'apartment');
    $give(8, TOWER, 120, 'apartment');
    $give(8, TREES, 1105, 'treehouse');
    $give(9, TOWER, 130, 'apartment', 0, 5000, ['show_name' => 0]);
    $give(10, TOWER, 140, 'apartment', 0, 800);
    $give(10, LOTS, 1125, 'lot', 0, 800);
    $give(11, TOWER2, 310, 'apartment');
    $give(12, TOWER2, 320, 'apartment');
    $give(10, SOON, 210, 'apartment', 1, 800);
    $snap = static fn (): string => json_encode([$db->rows("SELECT * FROM {$tLots} ORDER BY street, lot"), array_map($purse, [7, 8, 9, 10, 11, 12])]);
    $before = $snap();
    $no = [
        'self' => $look(7, TOWER, 110), 'none' => $look(7, TOWER, 150), 'hidden' => $look(7, TOWER, 130), 'off' => $look(7, TOWER2, 310),
        'notATester' => $look(12, TOWER, 110), 'askANonTester' => $look(7, TOWER2, 320), 'lot' => $call('lookRoute', '/', ['street' => TOWER, 'lot' => '110'], 7),
        'notMine' => $offer(7, [TOWER, 140], [TOWER, 120], 'keep', null, 'x'), 'terms' => $offer(7, [TOWER, 110], [TOWER, 120], 'keep', null, 'x'),
        'shape' => $offer(7, [TOWER, 110], [TREES, 1105], 'keep', null, 'x'), 'poor' => $offer(10, [TOWER, 140], [TOWER, 120], 'keep'),
        'noSlot' => $offer(10, [LOTS, 1125], [TOWER, 120], 'box'), 'soon' => $offer(10, [SOON, 210], [TOWER, 120], 'keep', null, 'x'),
        'mode' => $offer(7, [TOWER, 110], [TOWER, 120], 'free', null, 'x'), 'op' => $offer(7, [TOWER, 110], [TOWER, 120], 'keep', 'x'),
    ];
    $out['refused'] = array_map($why, $no);
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (8, 7, ?)', [$at($now)]);
    $out['refused']['blocked'] = $why($look(7, TOWER, 120));
    $db->execute('DELETE FROM ' . $db->table(Buddies::IGNORES));
    $out['untouched'] = $before === $snap();

    // An offer whose homes change before the yes is no offer any more.
    $a = $offer(7, [TOWER, 110], [TOWER, 120], 'keep');
    $mark = $list(8)['offers'][0]['terms'];
    $postSigned(Quarter::MOVE, ['op' => $op(), 'id' => 7, 'street' => TOWER, 'lot' => 150, 'fromStreet' => TOWER, 'fromLot' => 110]);
    $out['moved'] = [$why($answer(8, $a['id'], 'accept', $mark)), $list(8)['offers'], array_column($list(7)['answered'], 'what')];
    // Out of currants, blocked or switched off since: refused at the yes, and the offer stays to try again.
    $a = $offer(7, [TOWER, 150], [TOWER, 120], 'keep');
    $db->execute('UPDATE ' . $db->table(Ledger::TABLE) . ' SET currants = 1999 WHERE user_id = 7');
    $out['poorSince'] = [$why($yes(8, $a['id'])), $purse(8) > 2000, count($list(8)['offers'])];
    $db->execute('UPDATE ' . $db->table(Ledger::TABLE) . ' SET currants = 50000 WHERE user_id IN (7, 8, 9)');
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (7, 8, ?)', [$at($now)]);
    $out['blockedSince'] = $why($yes(8, $a['id']));
    $db->execute('DELETE FROM ' . $db->table(Buddies::IGNORES));
    $save(7, 'Zz Ada', 50000, [], false);
    $out['offSince'] = $why($yes(8, $a['id']));
    $save(7, 'Zz Ada', 50000);
    $db->execute("UPDATE {$tSwaps} SET ends_at = ? WHERE id = ?", [$at($now - 1), $a['id']]);
    $out['ended'] = [$why($answer(8, $a['id'], 'accept', $mark)), $list(8)['offers'], array_column($list(7)['answered'], 'what')];
    // No, and taken back.
    $a = $offer(7, [TOWER, 150], [TOWER, 120], 'box');
    $out['no'] = [$why($answer(8, $a['id'], 'decline')), $why($answer(8, $a['id'], 'decline')), $why($answer(8, $a['id'], 'accept', 'x')), in_array('declined', array_column($list(7)['answered'], 'what'), true), $list(8)['answered']];
    $a = $offer(7, [TOWER, 150], [TOWER, 120], 'box');
    $out['back'] = [$why($answer(7, $a['id'], 'withdraw')), $why($answer(8, $a['id'], 'accept', 'x')), $list(8)['offers']];
    // Offered twice over: one offer for the pair, and five in all.
    $offer(7, [TOWER, 150], [TOWER, 120], 'box');
    $offer(7, [TOWER, 150], [TOWER, 120], 'keep');
    $out['onePair'] = array_column($list(7)['offers'], 'mode');
    // Help still waiting in the garden: the movers wait too, as a sale does.
    $a = $offer(7, [TOWER, 150], [TOWER, 120], 'box');
    $db->execute('INSERT INTO ' . $db->table(HomeTending::TABLE) . " (id, owner_id, visitor_id, yard, garden, plot, act, seed, at_ms, created_at) VALUES ('tend-1', 7, 9, 'balcony', 'g', '0', 'harvest', '', 1, ?)", [$at($now)]);
    $before = $snap();
    $out['tended'] = [$why($yes(8, $a['id'])), $before === $snap()];
    $db->execute('DELETE FROM ' . $db->table(HomeTending::TABLE));

    // Something breaks halfway: everything is as it was.
    $db->execute('CREATE TRIGGER swap_breaks BEFORE UPDATE ON ' . $tSwaps . " FOR EACH ROW BEGIN IF NEW.status = 'settled' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'broken'; END IF; END");
    $before = $snap();
    try {
        $yes(8, $a['id']);
        $out['broken'] = 'settled?';
    } catch (\Throwable $e) {
        $out['broken'] = [str_contains($e->getMessage(), 'broken'), $before === $snap()];
    }
    $db->execute('DROP TRIGGER swap_breaks');
    $out['thenWorks'] = [$why($yes(8, $a['id'])), $all()];

    // —— Many at once ——
    $kids = static function (array $jobs) use ($argv, $name): array {
        $bell = microtime(true) + 0.6;
        $run = [];
        foreach ($jobs as $j) {
            $run[] = [proc_open([PHP_BINARY, ...(array) json_decode((string) getenv('SWAP_PHP_ARGS'), true), __FILE__, ...array_slice($argv, 1, 6), $name, ...array_map('strval', $j), sprintf('%.4F', $bell)], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes), $pipes];
        }
        return array_map(static function (array $r): array {
            $said = stream_get_contents($r[1][1]);
            $err = stream_get_contents($r[1][2]);
            proc_close($r[0]);
            return (array) (json_decode($said, true) ?? ['code' => 'died', 'text' => $said . $err]);
        }, $run);
    };
    $race = static function (int $rounds, callable $set) use (&$out, $kids, $clear, $rows, $purse, $all, $db): array {
        $seen = [];
        for ($i = 0; $i < $rounds; $i++) {
            $clear();
            $db->execute('UPDATE ' . $db->table(Ledger::TABLE) . ' SET currants = 50000 WHERE user_id IN (7, 8, 9)');
            $answers = $kids($set());
            $seen[] = ['said' => array_map(static fn (array $a): string => str_replace('groddle_swap_', '', (string) ($a['code'] ?? $a['status'] ?? 'ok')), $answers), 'homes' => $all(), 'each' => [count($rows(7)), count($rows(8)), count($rows(9))], 'spent' => [50000 - $purse(7), 50000 - $purse(8), 50000 - $purse(9)], 'died' => array_values(array_filter(array_map(static fn (array $a): string => ($a['code'] ?? '') === 'died' ? $a['text'] : '', $answers)))];
        }
        return $seen;
    };
    // The same yes four times at once.
    $out['raceYes'] = $race(3, static function () use ($give, $offer, $list): array {
        $give(7, TOWER, 110, 'apartment');
        $give(8, TREES, 1105, 'treehouse');
        $id = $offer(7, [TOWER, 110], [TREES, 1105], 'box')['id'];
        return array_fill(0, 4, ['accept', 8, $id, $list(8)['offers'][0]['terms']]);
    });
    // Two offers for one home from two players, and the other's home offered both ways, all said yes to at once.
    $out['raceTwo'] = $race(4, static function () use ($give, $offer, $list): array {
        $give(7, TOWER, 110, 'apartment');
        $give(8, TOWER, 120, 'apartment');
        $give(9, TOWER, 130, 'apartment');
        $jobs = [];
        foreach ([[7, 110, 8, 120], [9, 130, 8, 120], [8, 120, 7, 110], [7, 110, 9, 130]] as [$from, $a, $to, $b]) {
            $id = $offer($from, [TOWER, $a], [TOWER, $b], 'keep')['id'];
            foreach ($list($to)['offers'] as $o) {
                if ($o['id'] === $id) {
                    $jobs[] = ['accept', $to, $id, $o['terms']];
                }
            }
        }
        return $jobs;
    });
    // The yes against a sale of either home.
    $out['raceSale'] = $race(4, static function () use ($give, $offer, $list): array {
        $give(7, TOWER, 110, 'apartment');
        $give(8, TOWER, 120, 'apartment');
        $id = $offer(7, [TOWER, 110], [TOWER, 120], 'box')['id'];
        return [['accept', 8, $id, $list(8)['offers'][0]['terms']], ['sell', 7, TOWER, 110], ['sell', 8, TOWER, 120]];
    });

    // —— The pretend player ——
    $out['pretendLive'] = [HomeSwapPretend::seed($seams(7, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test')), $public), $why($call('act', '/', ['do' => 'accept', 'id' => 1], 7)), isset($list(7)['pretend'])];
    $site->setOption('home', 'https://groddle.localhost');
    $clear();
    $give(7, TOWER, 110, 'apartment');
    $made = HomeSwapPretend::seed($seams(7, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test')), $public);
    $them = $list(7)['pretend'];
    $out['pretend'] = [$made['name'], array_column($them['homes'], 'kind'), HomeSwapPretend::seed($seams(7, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test')), $public)['homes'] === $made['homes']];
    $flat = array_values(array_filter($them['homes'], static fn (array $h): bool => $h['kind'] === 'apartment'))[0];
    $a = $offer(7, [TOWER, 110], [$flat['street'], $flat['lot']], 'keep');
    $done = $call('act', '/', ['do' => 'accept', 'id' => $a['id']], 7);
    $out['pretendYes'] = [$why($done), array_column($done['answered'], 'what'), $rows(7) === ["apartment:0@{$flat['street']}#{$flat['lot']} paid 5000"], isset($a['pretend'], $done['pretend'])];
    $back = $call('act', '/', ['do' => 'offer', 'street' => TOWER, 'lot' => 110, 'toStreet' => $flat['street'], 'toLot' => $flat['lot'], 'mode' => 'box'], 7);
    $out['pretendAsks'] = [$why($back), array_map(static fn (array $o): array => [$o['out'], $o['with']['name'], $o['mode']], $back['offers'])];
    // paidFor over every pair of kinds: never more back than before.
    $bad = 0;
    foreach (['lot', 'apartment', 'treehouse', 'model'] as $f) {
        foreach (['lot', 'apartment', 'treehouse', 'model'] as $g) {
            foreach ([0, 1, 7, 800, 2499, 60000, 250000] as $p) {
                $got = HomeKinds::sellBack($g, HomeSwap::paidFor($p, $f, $g));
                $bad += $got > HomeKinds::sellBack($f, $p) || $got < HomeKinds::sellBack($f, $p) - 1 ? 1 : 0;
            }
        }
    }
    $out['paidFor'] = $bad;
    echo json_encode($out, JSON_UNESCAPED_SLASHES), "\n";
} finally {
    if (!isset($argv[7])) {
        $root->query("DROP DATABASE IF EXISTS `{$name}`");
    }
}
