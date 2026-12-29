<?php
/**
 * I861: the site's list of whose Butler a player has left a package with since a Feat began (ButlerParcels::given),
 * on a throwaway MariaDB database (test_groddle_861_<hex>), made from the site's minn.json and dropped at the end.
 * Prints JSON (tests/butler-rounds-i861.test.js). The players are made up.
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\ButlerParcels;
use Groddle\Minn\Characters;
use Groddle\Minn\Quarter;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

const PREFIX = 'wp_';
const VISITOR = 7;
const OWNER = 9;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_861_' . bin2hex(random_bytes(4));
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
    $stamp = gmdate('Y-m-d H:i:s');
    foreach ([VISITOR => 'Zz Bo', OWNER => 'Zz Ada', 10 => 'Zz Cy', 11 => 'Zz Hidden', 12 => 'Zz Letter', 13 => 'Zz Early', 14 => 'Zz Old'] as $id => $nm) {
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $nm, strtolower($nm), $stamp]);
        $db->execute("INSERT INTO wp_users (ID, user_login, user_registered) VALUES (?, ?, ?)", [$id, "u{$id}", $stamp]);
    }
    $db->execute('INSERT INTO ' . $db->table(Quarter::TABLE) . ' ' . '(street, lot, user_id, claimed_at, show_name) VALUES (?, 1, 11, ?, 0), (?, 2, 10, ?, 1)', ['LTESTA', $stamp, 'LTESTB', $stamp]);
    $ms = (int) floor(microtime(true) * 1000);
    $start = $ms - 6 * 3_600_000;
    $put = static function (int $from, int $to, string $class, int $at, bool $taken = false) use ($db, $stamp): void {
        $db->execute('INSERT INTO ' . $db->table(ButlerParcels::TABLE) . ' (id, owner_id, from_id, class_tsid, count, message, at_ms, created_at, taken_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', ['butler-' . bin2hex(random_bytes(8)), $to, $from, $class, $class === '' ? 0 : 1, $class === '' ? 'hello' : '', $at, $stamp, $taken ? $stamp : null]);
    };
    $put(VISITOR, OWNER, 'apple', $start + 1000, true); // taken since: still given
    $put(VISITOR, OWNER, 'cherry', $start + 9000);      // a second one: one row, the first one's time
    $put(VISITOR, 10, 'apple', $start + 5000);
    $put(VISITOR, 11, 'apple', $start + 7000);
    $put(VISITOR, 12, '', $start + 8000);               // a message alone is no package
    $put(VISITOR, 13, 'apple', $start - 1000);          // before the Feat
    $put(VISITOR, 14, 'apple', $ms - 72 * 3_600_000);
    $put(10, OWNER, 'apple', $start + 2000);            // somebody else's package
    $caps = Capabilities::fromDb($db);
    $ask = static function (int $uid, array $query) use ($db, $site, $caps): array {
        $r = new Request(Method::Get, '/groddle/v1/butler/given', $query, [], [], '', true, 'groddle.test');
        return json_decode((new ButlerParcels(new Seams($db, $site, $r, Reader::forUser($uid, $caps, '', 'token-' . $uid))))->given($r)->body, true)['given'];
    };
    $out['start'] = $start;
    $out['given'] = $ask(VISITOR, ['since' => (string) $start]);
    $out['noSince'] = array_column($ask(VISITOR, []), 'id');
    $out['wrongSince'] = array_column($ask(VISITOR, ['since' => '1 OR 1']), 'id');
    $out['cy'] = $ask(10, ['since' => (string) $start]);
    $out['ada'] = $ask(OWNER, ['since' => (string) $start]);
} catch (Throwable $e) {
    $out['error'] = $e::class . ': ' . $e->getMessage() . ' at ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out);
