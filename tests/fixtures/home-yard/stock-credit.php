<?php
/**
 * R70: what a visitor takes from a home's rock or resource node is credited while the site's own
 * record of it has stock (groddle-afternoon-site src/HomeYard.php stockBacked); the owner's stored
 * save still decides whether the act may happen. Run against a throwaway MariaDB database
 * (test_groddle_ystock_<hex>, made here and dropped at the end), the acts posted as the realtime
 * server posts them (signed). Prints JSON for tests/home-yard-stock-credit.test.js. The players
 * are made-up fixtures.
 *
 *   php tests/fixtures/home-yard/stock-credit.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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
use Groddle\Minn\HomeYard;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerCredits;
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

$name = 'test_groddle_ystock_' . bin2hex(random_bytes(4));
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

    /** The owner's street: one Metal Rock and one Barnacle Pod, the rock's slot and the pod's nodes as given. */
    $street = static fn (?array $rock, array $nodes = []): array => [
        'systems' => [
            'home' => ['owned' => true],
            'features' => ['homes' => ['cult' => ['items' => [
                ['id' => 1, 'protoClass' => 'proto_metal_rock', 'endClass' => 'rock_metal_1', 'rx' => 600, 'wear' => 0],
                ['id' => 2, 'protoClass' => 'proto_barnacle_pod', 'endClass' => 'barnacle_pod', 'rx' => 1200, 'wear' => 0],
            ]]]],
        ],
        'world' => ['streets' => ['RH_HOME_EXT' => [
            'rocks' => $rock === null ? [] : [['classId' => 'rock_metal_1', 'rock' => $rock]],
            'features' => ['resource-nodes' => ['nodes' => (object) $nodes]],
        ]]],
    ];
    $store = static function (int $user, array $s) use ($db, $now): void {
        $db->execute('REPLACE INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$user, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($s)]]), gmdate('Y-m-d H:i:s', $now)]);
    };
    $store(OWNER, $street(null));
    $store(VISITOR, ['inventory' => (object) [], 'player' => ['currants' => 0], 'systems' => ['skills' => ['learned' => ['mining_1']]]]);
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, fn () => $ledger->lock(VISITOR, $now));
    /** What the visitor's take receipts credit of a class (LedgerCredits, why "take"), for the next save to show. */
    $ot = $db->table(LedgerCredits::TABLE);
    $credited = static function (string $c) use ($db, $ot): int {
        $n = 0;
        foreach ($db->rows("SELECT got FROM {$ot} WHERE user_id = ? AND why = 'take'", [VISITOR]) as $row) {
            foreach (json_decode((string) $row['got'], true)['items'] ?? [] as $k => $v) {
                $n += is_array($v) ? ((string) ($v['c'] ?? '') === $c ? (int) $v['n'] : 0) : ((string) $k === $c ? (int) $v : 0);
            }
        }
        return $n;
    };
    $yt = $db->table(HomeYard::TABLE);
    // The site's record (none before R70: then the time below has nothing to move).
    $st = defined(HomeYard::class . '::STOCK') ? $db->table(HomeYard::STOCK) : null;
    $later = static fn (int $ms, ?string $target = null) => $st === null ? null : $db->execute("UPDATE {$st} SET due_ms = due_ms - ?, at_ms = at_ms - ? WHERE owner_id = ?" . ($target !== null ? ' AND target = ?' : ''), array_merge([$ms, $ms, OWNER], $target !== null ? [$target] : []));
    /** The owner's game applied what waited (the acts leave the table). */
    $applied = static fn () => $db->execute("DELETE FROM {$yt} WHERE owner_id = ?", [OWNER]);

    $caps = Capabilities::fromDb($db);
    $seams = static fn (Request $r): Seams => new Seams($db, $site, $r, Reader::forUser(0, $caps, '', ''));
    $act = static function (string $kind, string $id, string $verb) use ($seams, &$out): array {
        $json = (string) json_encode(['op' => 'yd-' . bin2hex(random_bytes(8)), 'owner' => OWNER, 'visitor' => VISITOR, 'kind' => $kind, 'id' => $id, 'verb' => $verb]);
        $sig = ServiceCall::sign('POST', HomeYard::ROUTE, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, HomeYard::ROUTE, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        $t0 = hrtime(true);
        try {
            $res = (new HomeYard($seams($r)))->act($r);
            $out['actMs'][] = round((hrtime(true) - $t0) / 1e6, 2);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    /** Swing at the rock until it is mined out: [swings, chunks taken, chunks credited]. */
    $mineOut = static function () use ($act, $credited): array {
        $before = $credited('metal_rock');
        $took = 0;
        $swings = 0;
        do {
            $r = $act('rock', 'rock:0', 'mine');
            if (($r['status'] ?? '') !== 'settled') {
                return ['refused' => $r['why'] ?? $r['code'] ?? '', 'swings' => $swings];
            }
            $swings++;
            $took += (int) $r['act']['took'];
            $shown = (int) ($r['act']['got']['metal_rock'] ?? 0);
            if ($shown !== (int) $r['act']['took']) {
                return ['shown' => $shown, 'took' => $r['act']['took']];
            }
        } while ((int) $r['act']['left'] > 0 && $swings < 40);
        return [$swings > 0, $took, $credited('metal_rock') - $before];
    };

    // —— A fresh rock: every swing credited, to the last ——
    $out['fresh'] = $mineOut();
    // —— The owner's game applied them and its save says the rock is whole again at once ——
    $applied();
    $store(OWNER, $street(['chunksRemaining' => 50, 'depleted' => false, 'respawnAt' => 0]));
    $out['saveSaysWhole'] = $mineOut();
    // —— The rock came back by its own time (the record's mined-out moment a respawn ago) ——
    $applied();
    $store(OWNER, $street(['chunksRemaining' => 50, 'depleted' => false, 'respawnAt' => 0]));
    $back = (int) HomeYard::rules()['respawnMs'] + 1000;
    $later($back);
    $out['respawned'] = $mineOut();

    // —— A Mortar Barnacle: ready at 4, scraped it keeps 1 and regrows ——
    $scrape = static function () use ($act, $credited): array {
        $before = $credited('barnacle');
        $r = $act('node', 'node:mortar_barnacle:0', 'scrape');
        return [$r['status'] ?? $r['code'] ?? '', (int) ($r['act']['got']['barnacle'] ?? 0), $credited('barnacle') - $before];
    };
    $out['barnacle'] = $scrape();
    $applied();
    $store(OWNER, $street(['chunksRemaining' => 50, 'depleted' => false, 'respawnAt' => 0], ['mortar_barnacle:0' => ['units' => 4, 'regrowAt' => 0]]));
    $out['barnacleSaveSaysReady'] = $scrape();
    $out['barnacleSaveSaysUsed'] = (function () use ($applied, $store, $street, $act): string {
        $applied();
        $store(OWNER, $street(['chunksRemaining' => 50, 'depleted' => false, 'respawnAt' => 0], ['mortar_barnacle:0' => ['units' => 1, 'regrowAt' => 0]]));
        $r = $act('node', 'node:mortar_barnacle:0', 'scrape');
        return (string) ($r['why'] ?? $r['status'] ?? '');
    })();
    // Regrown by the shortest regrow time (30 s a unit, 3 units) in the record too.
    $applied();
    $store(OWNER, $street(['chunksRemaining' => 50, 'depleted' => false, 'respawnAt' => 0], ['mortar_barnacle:0' => ['units' => 4, 'regrowAt' => 0]]));
    $later(100000, 'node:mortar_barnacle:0');
    $out['barnacleRegrown'] = $scrape();
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
