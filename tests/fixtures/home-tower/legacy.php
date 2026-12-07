<?php
/**
 * R70: an assembled machine set down on a home street is made of what was recorded for it, once
 * (groddle-afternoon-site src/HomeMachines.php backing): one picked up whole, what building one in
 * the pack took (the ledger's bank of built things), or its parts from the ledger; taken apart, it
 * gives back only that. Run against a throwaway MariaDB database (test_groddle_tlegacy_<hex>, made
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
use Groddle\Minn\HomeStreet;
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

$name = 'test_groddle_tlegacy_' . bin2hex(random_bytes(4));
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
    $saveOf = static fn (?array $expansion): array => [
        'inventory' => (object) [],
        'player' => ['currants' => 0],
        'systems' => ['home' => ['owned' => true], 'features' => ['home-tower' => $expansion === null
            ? ['built' => true, 'expanding' => false, 'floors' => 2, 'expansion' => (object) []]
            : ['built' => true, 'expanding' => true, 'floors' => 2, 'expansion' => (object) $expansion]]],
    ];
    $store = static function (array $s, int $user) use ($db, $now): void {
        $db->execute('REPLACE INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$user, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($s)]]), gmdate('Y-m-d H:i:s', $now)]);
    };
    $store($saveOf(['r1706' => 6, 'r1707' => 40]), OWNER);
    $store($saveOf(null), VISITOR);
    $job = HomeStreet::tower(OWNER, json_decode(json_encode($saveOf(['r1706' => 6])))->systems->features->{'home-tower'})['job'];
    $out['job'] = $job;
    $out['before'] = (object) HomeStreet::legacyGot($db, OWNER, $job, ['r1706' => 6, 'r1707' => 40]);
    $out['snapshot'] = HomeStreet::snapshotTowerLegacy($db);
    $out['named'] = (object) HomeStreet::legacyGot($db, OWNER, $job, ['r1706' => 6, 'r1707' => 40]);
    $out['saveSaysMore'] = (object) HomeStreet::legacyGot($db, OWNER, $job, ['r1706' => 60, 'r1707' => 40, 'r1708' => 8]);
    $out['saveSaysLess'] = (object) HomeStreet::legacyGot($db, OWNER, $job, ['r1706' => 2]);
    $out['otherFloor'] = (object) HomeStreet::legacyGot($db, OWNER, 't7-4', ['r1706' => 6]);
    $out['visitor'] = (object) HomeStreet::legacyGot($db, VISITOR, $job, ['r1706' => 6]);
    // A floor started since, and a second run: nothing more is counted.
    $store($saveOf(['r1706' => 8, 'r1708' => 8]), VISITOR);
    $out['again'] = HomeStreet::snapshotTowerLegacy($db);
    $out['visitorAgain'] = (object) HomeStreet::legacyGot($db, VISITOR, 't9-3', ['r1706' => 8]);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
