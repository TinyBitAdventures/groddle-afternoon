<?php
// A Bottletree home bought, moved and sold against a real database (tests/bog-quarters.test.js), and refused on a site players use.
declare(strict_types=1);
[, $engine, $extension, $public, $host, $user, $pass] = $argv;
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

use Groddle\Minn\Characters;
use Groddle\Minn\Economy;
use Groddle\Minn\HomesMap;
use Groddle\Minn\Ledger;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Neighbours;
use Groddle\Minn\PlayerHomes;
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
const STREET = 'GQRMQ1100BLOCK1';
const BOG = 'GQFTEST00000001';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_bogq_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.localhost');
    $site->setOption('groddle_static_root', $public);
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $tLots = $db->table(Quarter::TABLE);

    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $savePlayer = static function (int $id, string $char, int $currants, int $level, array $completedQuests) use ($db, $at, $now): void {
        $state = [
            'inventory' => (object) [],
            'player' => ['currants' => $currants, 'level' => $level],
            'systems' => [
                'home' => ['owned' => true, 'style' => 'meadow'],
                'quests' => ['active' => (object) [], 'completed' => $completedQuests],
                'features' => ['homes' => (object) []],
            ],
        ];
        if ($db->value('SELECT ID FROM ' . $db->table('users') . ' WHERE ID = ?', [$id]) === null) {
            $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
            $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
            $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $at($now - 86400)]);
            $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
                [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
        } else {
            $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET data = ?, version = version + 1, updated_at = ? WHERE user_id = ?',
                [json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now), $id]);
        }
    };

    $savePlayer(7, 'Zz Ada', 40000, 24, []);
    $savePlayer(8, 'Zz Bo', 1700, 25, []);
    $savePlayer(9, 'Zz Cy', 20000, 40, []);

    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $now): void {
        $ledger->lock(7, $now);
        $ledger->lock(8, $now);
        $ledger->lock(9, $now);
    });
    $purse = static fn (int $id): int => (int) ($ledger->peek($id)['currants'] ?? -1);

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $postSigned = static function (string $route, array $body) use ($seams): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        $q = new Quarter($seams(0, $r));
        try {
            $res = $route === Quarter::MOVE ? $q->moveRoute($r) : ($route === Quarter::CLAIM ? $q->claimRoute($r) : ($route === Quarter::RELEASE ? $q->releaseRoute($r) : $q->lotsRoute($r)));
            $a = json_decode($res->body, true);
            unset($a['lots']);
            return ['http' => $res->status] + $a;
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $claim = static fn (string $op, string $street, int $lot, int $id = 7): array => $postSigned(Quarter::CLAIM, ['op' => $op, 'id' => $id, 'street' => $street, 'lot' => $lot]);
    $release = static fn (string $op, array $extra = [], int $id = 7): array => $postSigned(Quarter::RELEASE, ['op' => $op, 'id' => $id] + $extra);

    $n = 0;
    $op = static function () use (&$n): string { return sprintf('quarter-%016x', ++$n); };
    $move = static fn (string $o, array $from, array $to, int $id = 7): array => $postSigned(Quarter::MOVE, ['op' => $o, 'id' => $id, 'street' => $to[0], 'lot' => $to[1], 'fromStreet' => $from[0], 'fromLot' => $from[1]]);
    $row = static fn (int $id, string $kind): array => $db->rows("SELECT street, lot, paid, show_name, lot_name FROM {$tLots} WHERE user_id = ? AND kind = ? ORDER BY lot", [$id, $kind]);
    $try = static function (string $k, array $from, array $to, int $id = 7) use (&$out, $move, $op, $purse, $row): void {
        $before = $purse($id);
        $a = $move($op(), $from, $to, $id);
        $out[$k] = $a + ['spent' => $before - $purse($id)];
    };

    // On a site players use, with the street's own file there (as if a deploy had sent it): no such street, whoever asks.
    $say = static function (int $id) use ($seams): array {
        $r = new Request(Method::Get, '/groddle/v1/quarter/' . STREET, [], [], [], '', true, 'groddle.test');
        try {
            $a = json_decode((new Quarter($seams($id, $r)))->block($r, STREET)->body, true);
            return ['lots' => $a['lots'] ?? null, 'moves' => $a['moves'] ?? null];
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $site->setOption('home', 'https://groddleafternoon.com');
    $claim($op(), BOG, 101, 9);
    $before = [$purse(7), $purse(9)];
    $out['live'] = ['buy' => $claim($op(), STREET, 1121), 'move' => $move($op(), [BOG, 101], [STREET, 1121], 9), 'say' => $say(7)];
    $out['liveRows'] = [$row(7, 'apartment'), $row(9, 'apartment')[0]['street'] ?? null, $before === [$purse(7), $purse(9)]];

    // On the development site: bought, once, by one of two who ask.
    $site->setOption('home', 'https://groddle.localhost');
    $was = $purse(7);
    $o = $op();
    $out['buy'] = $claim($o, STREET, 1121);
    $out['again'] = $claim($o, STREET, 1121);
    $out['spent'] = $was - $purse(7);
    $out['row'] = $row(7, 'apartment');
    $out['taken'] = $claim($op(), STREET, 1121, 9);
    $out['noDoor'] = $claim($op(), STREET, 1122, 9);
    $out['poor'] = $claim($op(), STREET, 1134, 8);
    $out['say'] = $say(7);
    // A key to it, kept over a move along the street; a Bog Apartment moves in, and out again.
    Neighbours::grantKey($db, 7, 9, Neighbours::PLACE_APARTMENT, true, $at($now));
    $try('along', [STREET, 1121], [STREET, 1179]);
    $out['key'] = Neighbours::keyIn($db, 7, 9, Neighbours::PLACE_APARTMENT);
    $try('in', [BOG, 101], [STREET, 1121], 9);
    $try('out', [STREET, 1121], [BOG, 101], 9);
    $was = $purse(7);
    $out['sell'] = $release($op(), ['kind' => 'apartment']);
    $out['back'] = $purse(7) - $was;
    $out['after'] = $row(7, 'apartment');
    echo json_encode($out, JSON_UNESCAPED_SLASHES), "\n";
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
