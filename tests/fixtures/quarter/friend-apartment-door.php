<?php
/**
 * #1024 (Austin 2026-12-05): a friend's home street tells a visitor their apartment (HomeStreet `apartment`,
 * Quarter::apartmentFor), so the house door can lead there (tests/friend-apartment-door-1024.test.js).
 * Makes a throwaway MariaDB database with the site's tables (minn.json by DbDelta): Ada (7) holds lot 1205
 * on the 1200 block and apartment 260 on Gregarious Towers floor 2 with her name hidden on its door
 * (show_name 0); Eve (11) holds only apartment 250 there, her name shown; Bo (8) holds nothing. Cy (9)
 * holds Ada's house key (not her apartment's), Di (10) has Ada on her buddy list, Fay (12) holds Ada's
 * apartment key; Eve ignores Bo. Then GET homes/<id>/street for Ada, Eve and Bo as each of them, and who
 * still reads Ada's hidden name on the door itself (Quarter::nameShownTo).
 * Prints JSON; the database (test_groddle_friendapt_<hex>) is dropped at the end. Players are made up.
 *
 *   php tests/fixtures/quarter/friend-apartment-door.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $public, $host, $user, $pass] = $argv;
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

use Groddle\Minn\Buddies;
use Groddle\Minn\Characters;
use Groddle\Minn\HomeStreet;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Neighbours;
use Groddle\Minn\Quarter;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
const BLOCK = 'GQRMM1200BLOCK1';
const FLOOR = 'GDOBRNDMU2V2Q34';
const PLAYERS = [7 => 'Zz Ada', 8 => 'Zz Bo', 9 => 'Zz Cy', 10 => 'Zz Di', 11 => 'Zz Eve', 12 => 'Zz Fay'];

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_friendapt_' . bin2hex(random_bytes(4));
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
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $save = (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode(['systems' => ['home' => ['owned' => true, 'style' => 'meadow']]])]]);
    foreach (PLAYERS as $id => $char) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $at($now - 86400)]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $save, $at($now)]);
    }
    $t = $db->table(Quarter::TABLE);
    $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at, show_name, kind) VALUES (?, ?, ?, ?, 1, 'lot')", [BLOCK, 1205, 7, $at($now)]);
    $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at, show_name, kind) VALUES (?, ?, ?, ?, 0, 'apartment')", [FLOOR, 260, 7, $at($now)]);
    $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at, show_name, kind) VALUES (?, ?, ?, ?, 1, 'apartment')", [FLOOR, 250, 11, $at($now)]);
    Neighbours::grantKey($db, 7, 9, Neighbours::PLACE_HOUSE, true, $at($now));
    Neighbours::grantKey($db, 7, 12, Neighbours::PLACE_APARTMENT, true, $at($now));
    $db->execute('INSERT INTO ' . $db->table(Buddies::TABLE) . ' (user_id, buddy_id, added_at) VALUES (?, ?, ?)', [10, 7, $at($now)]);
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [11, 8, $at($now)]);

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    foreach ([7, 8, 11] as $owner) {
        foreach (array_keys(PLAYERS) as $as) {
            $r = new Request(Method::Get, "/groddle/v1/homes/{$owner}/street", [], [], [], '', true, 'groddle.test');
            try {
                $v = json_decode((new HomeStreet($seams($as, $r)))->street($r, (string) $owner)->body, true);
                $out['street'][$owner][$as] = ['apartment' => array_key_exists('apartment', $v) ? $v['apartment'] : 'missing', 'quarter' => $v['quarter'] ?? null];
            } catch (Throwable $e) {
                $out['street'][$owner][$as] = ['refused' => method_exists($e, 'getCode') ? get_class($e) . ':' . $e->getMessage() : get_class($e)];
            }
        }
    }
    // Who still reads Ada's hidden name on her apartment door itself (the plaque; nameShownTo).
    foreach (array_keys(PLAYERS) as $as) {
        $out['plate'][$as] = Quarter::nameShownTo($db, 7, $as, Quarter::KIND_APARTMENT, Quarter::showsName($db, 7, Quarter::KIND_APARTMENT));
    }
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
