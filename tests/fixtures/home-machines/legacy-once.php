<?php
/**
 * R70: an assembled machine set down on a home street is made of what was recorded for it, once
 * (groddle-afternoon-site src/HomeMachines.php backing): one picked up whole, what building one in
 * the pack took (the ledger's bank of built things), or its parts from the ledger; taken apart, it
 * gives back only that. Run against a throwaway MariaDB database (test_groddle_mlegacy_<hex>, made
 * here and dropped at the end), the acts posted as the realtime server posts them (signed). Prints
 * JSON for tests/home-machines-parts-once.test.js. The player is a made-up fixture.
 *
 *   php tests/fixtures/home-machines/parts-once.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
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

$name = 'test_groddle_mlegacy_' . bin2hex(random_bytes(4));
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

    $now = time();
    $saveOf = static fn (array $inv, array $taken = []): array => [
        'inventory' => (object) $inv,
        'player' => ['currants' => 0, 'imaginationUpgrades' => ['engineering_disassemble_machine']],
        'systems' => [
            'home' => ['owned' => true],
            'skills' => ['learned' => ['engineering_1', 'fuelmaking_1']],
            'features' => [
                'homes' => ['decor' => ['wallSegments' => 7, 'placed' => [], 'storage' => (object) []], 'floors' => ['upper' => [], 'links' => []]],
                'home-machines' => ['taken' => $taken],
            ],
        ],
    ];
    $store = static function (array $s, int $user = OWNER) use ($db, $now): void {
        $db->execute('REPLACE INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$user, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($s)]]), gmdate('Y-m-d H:i:s', $now)]);
    };
    $store($saveOf(['fuelmaker' => 1]));
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, fn () => $ledger->lock(OWNER, $now));
    $lt = $db->table(Ledger::TABLE);
    // No earning budget: nothing here may stand on it.
    $db->execute("UPDATE {$lt} SET budget = 0, budget_at = ? WHERE user_id = ?", [$now + 3600, OWNER]);
    $items = static fn (): object => (object) $ledger->peek(OWNER)['items'];
    $ct = $db->table(Ledger::CREDITED);
    $bank = static fn (): object => (object) array_column($db->rows("SELECT ref, n FROM {$ct} WHERE user_id = ? AND kind = 'built' AND n > 0 ORDER BY ref", [OWNER]), 'n', 'ref');

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $act = static function (array $body) use ($seams): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', HomeMachines::ROUTE, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, HomeMachines::ROUTE, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        try {
            $res = (new HomeMachines($seams(0, $r)))->act($r);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $verb = static fn (string $verb, array $more = []): array => $act(['op' => op(), 'owner' => OWNER, 'actor' => OWNER, 'place' => 'street', 'verb' => $verb] + $more);
    $place = static function (int $rx, int $fuel) use ($verb, &$out): array {
        $t0 = hrtime(true);
        $r = $verb('place', ['class' => 'fuelmaker', 'rx' => $rx, 'fuel' => $fuel]);
        $out['placeMs'][] = round((hrtime(true) - $t0) / 1e6, 2);
        return $r;
    };
    /** Every part off and the stand picked up: what the ledger was given, as counts. */
    $apart = static function (string $id) use ($verb): array|object {
        $got = [];
        foreach ([['disassemble_full', ['force' => true]], ['disassemble', []], ['pickup', []]] as [$v, $more]) {
            $r = $verb($v, ['id' => $id] + $more);
            if (($r['status'] ?? '') !== 'settled') {
                return ['refused' => $v, 'why' => $r['why'] ?? $r['code'] ?? ''];
            }
            foreach ($r['receipt']['got']['items'] ?? [] as $it) {
                $got[$it['c']] = ($got[$it['c']] ?? 0) + $it['n'];
            }
        }
        ksort($got);
        return (object) $got;
    };

    $legacy = static fn (int $user = OWNER): object => (object) array_column($db->rows("SELECT ref, n FROM {$ct} WHERE user_id = ? AND kind = ? ORDER BY ref", [$user, HomeMachines::LEGACY]), 'n', 'ref');
    $parts = ['machine_stand' => 1, 'fuelmaker_case' => 1, 'fuelmaker_core' => 1, 'blockmaker_engine' => 1];

    // —— Before the count: nothing recorded, it comes apart for nothing (as since R70) ——
    $store($saveOf(['fuelmaker' => 2]));
    $a = $place(300, 50);
    $out['uncounted'] = $apart($a['machine']['id']);

    // —— Counted once: two in the stored save (a second player has one, and a whole set in the bank) ——
    $store($saveOf(['fuelmaker' => 1]), VISITOR);
    foreach ($parts as $c => $n) {
        $db->execute("INSERT INTO {$ct} (user_id, kind, ref, n, at) VALUES (?, 'built', ?, ?, ?)", [VISITOR, 'm:fuelmaker|' . $c, $n, gmdate('Y-m-d H:i:s')]);
    }
    $out['snapshot'] = HomeMachines::snapshotLegacy($db);
    $out['counted'] = [$legacy(), $legacy(VISITOR)];
    // Run again with more in the save: nothing more is counted.
    $store($saveOf(['fuelmaker' => 5]));
    $out['again'] = HomeMachines::snapshotLegacy($db);
    $out['countedAgain'] = $legacy();

    // —— Each counted one is set down whole and comes apart as before, once ——
    $b = $place(300, 50);
    $out['first'] = [$b['status'], $legacy()];
    $out['firstApart'] = $apart($b['machine']['id']);
    $c2 = $place(300, 50);
    $out['secondApart'] = $apart($c2['machine']['id']);
    $d = $place(300, 50);
    $out['thirdApart'] = $apart($d['machine']['id']);
    $out['left'] = $legacy();
    $out['ledger'] = $items();

    // —— Picked up again before it came apart: still that one machine, apart once ——
    $db->execute("UPDATE {$ct} SET n = 1 WHERE user_id = ? AND kind = ? AND ref = 'fuelmaker'", [OWNER, HomeMachines::LEGACY]);
    $e = $place(300, 50);
    $take = $verb('take', ['id' => $e['machine']['id']]);
    $f = $place(300, 50);
    $out['retaken'] = [$take['status'], $f['status'], $legacy()];
    $out['retakenApart'] = $apart($f['machine']['id']);
    $g = $place(300, 50);
    $out['afterApart'] = $apart($g['machine']['id']);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
