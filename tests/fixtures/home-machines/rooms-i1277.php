<?php
/**
 * I1277: machines in the owner's apartment, treehouse and extra Quarter house (groddle-afternoon-site src/HomeMachines.php,
 * and Quarter::release, which sends them back) against a throwaway MariaDB database (test_groddle_mrooms_<hex>, made here
 * and dropped at the end). Prints what happened as JSON (tests/home-machines-homes-i1277.test.js). The acts are posted
 * as the realtime server posts them (signed, ServiceCall). The players are made-up fixtures.
 *
 *   php tests/fixtures/home-machines/rooms-i1277.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> <public>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass, $public] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('k', 48));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\Economy;
use Groddle\Minn\HomeMachines;
use Groddle\Minn\Ledger;
use Groddle\Minn\MultiplayerSave;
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

const PREFIX = 'wp_';
const OWNER = 7;
const VISITOR = 9;
const HOLDER = 11;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function op(): string
{
    return 'hm-' . bin2hex(random_bytes(8));
}

$name = 'test_groddle_mrooms_' . bin2hex(random_bytes(4));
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
    $site->setOption('groddle_static_root', $public);
    $now = time();

    // —— The owner holds a tower apartment, a treehouse, two extra Quarter houses, a Bottletree apartment (2) and an estate ——
    $save = static fn (array $inv, array $skills, array $homes = []): array => [
        'inventory' => (object) $inv,
        'player' => ['currants' => 0],
        'systems' => [
            'home' => ['owned' => true],
            'skills' => ['learned' => $skills],
            'features' => ['homes' => ['decor' => ['wallSegments' => 7, 'placed' => [], 'storage' => (object) []], 'floors' => ['upper' => [], 'links' => []]] + $homes],
        ],
    ];
    $lots = ['1' => ['wallSegments' => 9, 'placed' => [], 'yard' => ['yardLeft' => 6]], '2' => ['wallSegments' => 6, 'placed' => []]];
    $saves = [
        OWNER => $save(['plank' => 40, 'fuel_cell' => 2, 'machine_stand' => 1, 'woodworker' => 4], ['woodworking_1', 'engineering_1'], ['apartment' => ['placed' => []], 'treehouse' => ['placed' => []], 'lotRooms' => $lots]),
        VISITOR => $save(['plank' => 8], ['woodworking_1', 'engineering_1']),
        HOLDER => $save(['plank' => 8], ['woodworking_1', 'engineering_1']),
    ];
    foreach ($saves as $id => $s) {
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($s)]]), gmdate('Y-m-d H:i:s', $now)]);
        $db->execute('INSERT INTO ' . $db->table('users') . " (ID, user_login, user_registered, display_name) VALUES (?, ?, ?, ?)", [$id, "p{$id}", gmdate('Y-m-d H:i:s', $now), "Player {$id}"]);
    }
    $q = $db->table(Quarter::TABLE);
    $db->execute("ALTER TABLE {$q} DROP INDEX user_kind");
    $hold = static fn (string $street, int $lot, string $kind, int $room, int $paid = 1000): mixed => $db->execute("INSERT INTO {$q} (street, lot, user_id, claimed_at, kind, room, paid) VALUES (?, ?, ?, ?, ?, ?, ?)", [$street, $lot, OWNER, gmdate('Y-m-d H:i:s', $now - 9000), $kind, $room, $paid]);
    $hold('GTOWERTEST00001', 101, 'apartment', 0);
    $hold('GTREETEST000001', 101, 'treehouse', 0);
    $hold('GLOTTEST0000001', 101, 'lot', 1);
    $hold('GLOTTEST0000001', 102, 'lot', 2);
    $hold('GQF0100000001', 101, 'apartment', 2);
    $hold('GMODELTEST00001', 101, 'model', 1);
    // A key to her apartment (HOLDER) and one to her house (VISITOR).
    foreach ([[HOLDER, 'groddle_apartment_keys'], [VISITOR, 'groddle_house_keys']] as [$who, $keys]) {
        $db->execute('INSERT INTO ' . $db->table($keys) . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [OWNER, $who, gmdate('Y-m-d H:i:s', $now)]);
    }
    $db->execute('INSERT INTO ' . $db->table('groddle_home_keys') . " (owner_id, holder_id, place, granted_at) VALUES (0, 0, 'split', ?)", [gmdate('Y-m-d H:i:s', $now)]);
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $now): void {
        foreach ([OWNER, VISITOR, HOLDER] as $id) {
            $ledger->lock($id, $now);
        }
    });
    $peek = static fn (int $id): object => (object) $ledger->peek($id)['items'];

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $post = static function (string $route, callable $run, array $body) use ($seams): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        try {
            $res = $run($seams(0, $r), $r);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $act = static fn (array $body): array => $post(HomeMachines::ROUTE, static fn (Seams $s, Request $r) => (new HomeMachines($s))->act($r), $body);
    $release = static function (string $op, string $street, int $lot) use ($post): array {
        $a = $post(Quarter::RELEASE, static fn (Seams $s, Request $r) => (new Quarter($s))->releaseRoute($r), ['op' => $op, 'id' => OWNER, 'street' => $street, 'lot' => $lot]);
        unset($a['lots']);
        return $a;
    };
    $t = $db->table(HomeMachines::TABLE);
    $rowOf = static fn (string $id): ?array => $db->row("SELECT place, rx, fuel, status, job, contents FROM {$t} WHERE id = ?", [$id]);
    $place = static function (string $at, int $rx, string $class = 'woodworker', int $actor = OWNER) use ($act): array {
        $op = op();
        return ['id' => $op] + $act(['op' => $op, 'owner' => OWNER, 'actor' => $actor, 'place' => $at, 'verb' => 'place', 'class' => $class, 'rx' => $rx] + ($class === 'machine_stand' ? [] : ['fuel' => 50]));
    };
    $do = static fn (string $verb, string $at, string $id, int $actor = OWNER, array $more = []): array => $act(['op' => op(), 'owner' => OWNER, 'actor' => $actor, 'place' => $at, 'verb' => $verb, 'id' => $id] + $more);

    // —— Where one may stand ——
    $out['apt'] = $apt = $place('apartment', 400);
    $out['tree'] = $tree = $place('treehouse', 500);
    $out['lot'] = $lot = $place('lot:1', 400);
    $out['lotYard'] = $yard = $place('lot:1', -600);
    $out['kept'] = array_column($db->rows("SELECT place FROM {$t} ORDER BY place"), 'place');
    $why = static fn (array $a): string => (string) ($a['why'] ?? $a['code'] ?? $a['status']);
    $out['refused'] = [
        'aptBalcony' => $why($place('apartment', -200)),
        'aptHall' => $why($place('apartment', 960)),
        'aptNear' => $why($place('apartment', 500)),
        'treePorch' => $why($place('treehouse', 200)),
        'treePast' => $why($place('treehouse', 1100)),
        'lotDoor' => $why($place('lot:1', 0)),
        'lotSmall' => $why($place('lot:2', 900)),
        'notHeld' => $why($place('treehouse:1', 500)),
        'bog' => $why($place('apartment:2', 400)),
        'estate' => $why($place('model:1', 400)),
        'lotZero' => $why($place('lot', 400)),
        'spelling' => $why($place('apartment:01', 400)),
        'visitor' => $why($place('apartment', 700, 'woodworker', VISITOR)),
    ];
    $out['bogText'] = $place('apartment:2', 400)['text'] ?? '';

    // —— Who does what there: used by anyone inside (the realtime server's check), picked up by that home's key alone ——
    $out['slide'] = $do('move', 'apartment', $apt['id'], OWNER, ['rx' => 300]);
    $out['use'] = $do('use', 'apartment', $apt['id'], VISITOR, ['key' => 'board', 'qty' => 1]);
    $out['elsewhere'] = $why($do('refuel', 'treehouse', $apt['id']));
    $out['houseKeyTake'] = $why($do('take', 'treehouse', $tree['id'], VISITOR));
    $out['aptKeyOther'] = $why($do('take', 'lot:1', $lot['id'], HOLDER));
    $stand = $place('apartment', 700, 'machine_stand');
    $out['stand'] = $stand['status'];
    $out['aptKeyApart'] = $do('stand_assemble', 'apartment', $stand['id'], HOLDER)['status'] ?? null;

    // —— What a game is sent ——
    $see = static function (int $as, array $query) use ($seams): array {
        $r = new Request(Method::Get, '/groddle/v1/homes/' . OWNER . '/machines', $query, [], [], '', true, 'groddle.test');
        $a = json_decode((new HomeMachines($seams($as, $r)))->view_($r, (string) OWNER)->body, true);
        return ['places' => array_column($a['machines'] ?? [], 'place'), 'room' => $a['room'] ?? null];
    };
    $out['seen'] = [
        'old' => $see(OWNER, []),
        'owner' => $see(OWNER, ['rooms' => '1', 'at' => 'lot:1']),
        'holder' => $see(HOLDER, ['rooms' => '1', 'at' => 'apartment']),
        'houseKey' => $see(VISITOR, ['rooms' => '1', 'at' => 'apartment']),
    ];
    $mine = static function (int $as) use ($seams): array {
        $r = new Request(Method::Get, '/groddle/v1/homes/machines', [], [], [], '', true, 'groddle.test');
        return json_decode((new HomeMachines($seams($as, $r)))->mine($r)->body, true);
    };
    $out['mineBefore'] = $mine(OWNER);

    // —— The apartment is given up with a visitor's job running in it ——
    $out['before'] = [OWNER => $peek(OWNER), VISITOR => $peek(VISITOR)];
    $sale = 'quarter-' . bin2hex(random_bytes(8));
    $out['release'] = $release($sale, 'GTOWERTEST00001', 101);
    $out['releaseAgain'] = $release($sale, 'GTOWERTEST00001', 101);
    $out['after'] = [OWNER => $peek(OWNER), VISITOR => $peek(VISITOR)];
    $out['rowApt'] = $rowOf($apt['id']);
    $out['rowStand'] = $rowOf($stand['id']);
    $out['rowTree'] = $rowOf($tree['id']);
    $out['mineAfter'] = $mine(OWNER);
    $out['visitorAfter'] = $mine(VISITOR);
    $out['afterUse'] = $why($do('collect', 'apartment', $apt['id'], VISITOR));
    $out['afterPlace'] = $why($place('apartment', 400));
    // Bought again: the number is the same, the home is bare.
    $hold('GTOWERTEST00001', 102, 'apartment', 0);
    $out['rebought'] = $see(OWNER, ['rooms' => '1', 'at' => 'apartment'])['places'];
    $out['takeOld'] = $why($do('take', 'apartment', $apt['id']));

    // —— An extra Quarter house's, floor and yard ——
    $out['releaseLot'] = $release('quarter-' . bin2hex(random_bytes(8)), 'GLOTTEST0000001', 101)['status'] ?? null;
    $out['lotRows'] = [$rowOf($lot['id'])['status'], $rowOf($yard['id'])['status']];
    $out['otherLot'] = $place('lot:2', 400)['status'];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
