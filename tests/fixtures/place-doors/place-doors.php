<?php
/**
 * Place doors (ours, Austin 2026-12-13; tests/place-doors.test.js): each of a player's places (the house,
 * the apartment, the treehouse) has its own door setting at the site (groddle-afternoon-site
 * src/PlaceAccess.php), read by Neighbours for the visit view, mayEnter and the pass. Makes a throwaway
 * MariaDB database with the site's tables (minn.json by DbDelta): Ada (7) holds a house, an apartment and a
 * treehouse; Bo (8) is a stranger with a house of his own; Cy (9) holds Ada's house key; Di (10) is
 * blocked by Ada. Then the routes as each of them, before any setting (the default: as before) and after
 * Ada sets each door. Prints JSON; the database (test_groddle_doors_<hex>) is dropped at the end.
 * Players are made up.
 *
 *   php tests/fixtures/place-doors/place-doors.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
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
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Neighbours;
use Groddle\Minn\PlaceAccess;
use Groddle\Minn\Quarter;
use Groddle\Minn\RealtimeTicket;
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
const PLAYERS = [7 => 'Zz Ada', 8 => 'Zz Bo', 9 => 'Zz Cy', 10 => 'Zz Di'];

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

/** A signed token's claims (RealtimeTicket::sign's body). */
function claims(?string $token): ?array
{
    if ($token === null || !str_contains($token, '.')) {
        return null;
    }
    return json_decode((string) base64_decode(strtr(explode('.', $token)[0], '-_', '+/')), true);
}

$name = 'test_groddle_doors_' . bin2hex(random_bytes(4));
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
    $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at, show_name, kind) VALUES ('GDOBRNDMU2V2Q34', 260, 7, ?, 1, 'apartment')", [$at($now)]);
    $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at, show_name, kind) VALUES ('GTRDW1200BLOCK1', 1215, 7, ?, 1, 'treehouse')", [$at($now)]);
    Neighbours::grantKey($db, 7, 9, Neighbours::PLACE_HOUSE, true, $at($now));
    Neighbours::grantKey($db, 7, 9, Neighbours::PLACE_TREEHOUSE, true, $at($now)); // I772: the treehouse has keys of its own
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [7, 10, $at($now)]);

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as));
    $get = static fn (string $path, array $query = []): Request => new Request(Method::Get, $path, $query, [], [], '', true, 'groddle.test');
    $refused = static function (callable $fn): ?string {
        try {
            $fn();
            return null;
        } catch (RestError $e) {
            return $e->errorCode . ': ' . $e->getMessage();
        }
    };
    $doors = static function (int $as) use ($seams, $get): array {
        $r = $get('/groddle/v1/homes/access');
        return json_decode((new PlaceAccess($seams($as, $r)))->show($r)->body, true);
    };
    $set = static function (int $as, mixed $place, mixed $value) use ($seams): array {
        $r = new Request(Method::Put, '/groddle/v1/homes/access', [], [], [], (string) json_encode(['at' => $place, 'access' => $value]), true, 'groddle.test');
        return json_decode((new PlaceAccess($seams($as, $r)))->change($r)->body, true);
    };
    $letIn = static fn (int $me, string $place): string => RealtimeTicket::sign(['k' => 'house_in', 'sub' => $me, 'o' => 7, 'at' => $place, 'iat' => time(), 'exp' => time() + 600], GRODDLE_REALTIME_SECRET);
    $visit = static function (int $as, array $query = []) use ($seams, $get): array {
        $r = $get('/groddle/v1/homes/7', $query);
        $v = json_decode((new Neighbours($seams($as, $r)))->home($r, '7')->body, true);
        return ['house' => $v['inside'], 'apartment' => $v['insideApartment'], 'treehouse' => $v['insideTreehouse'], 'access' => $v['access'], 'acc' => claims($v['pass']['token'] ?? null)['acc'] ?? null, 'decor' => isset($v['homes']['decor'])];
    };
    $mayEnter = static function (int $as, array $query = []) use ($seams, $get): bool {
        $r = $get('/groddle/v1/homes/7/yard', $query);
        return (new Neighbours($seams($as, $r)))->mayEnter($r, 7, $as);
    };
    $rows = static fn (): array => $db->rows('SELECT user_id, place, access FROM ' . $db->table(PlaceAccess::TABLE) . ' ORDER BY place');

    // Before any setting: what everyone had before (the migration default).
    $out['before'] = ['ada' => $doors(7), 'bo' => $doors(8), 'boVisit' => $visit(8), 'boLetIn' => $visit(8, ['in' => $letIn(8, 'apartment')]), 'cyVisit' => $visit(9), 'boMay' => $mayEnter(8), 'cyMay' => $mayEnter(9), 'rows' => $rows()];
    // Ada opens the house, locks the apartment, opens the treehouse.
    $out['openHouse'] = $set(7, 'house', 'open');
    $out['openHouse']['told'] = claims($out['openHouse']['told'] ?? null);
    $out['lockApt'] = $set(7, 'apartment', 'locked');
    $out['openTree'] = $set(7, 'treehouse', 'open');
    $out['after'] = [
        'ada' => $doors(7)['access'],
        'boVisit' => $visit(8),
        'boLetInApt' => $visit(8, ['in' => $letIn(8, 'apartment')]),
        'boMay' => $mayEnter(8),
        'diVisit' => $refused(static fn () => $visit(10)),
        'diMay' => $mayEnter(10),
        'rows' => $rows(),
    ];
    // Ada locks the house: a let-in opens nothing, a key still does.
    $set(7, 'house', 'locked');
    $out['lockedHouse'] = ['boLetIn' => $visit(8, ['in' => $letIn(8, 'house')]), 'boMayLetIn' => $mayEnter(8, ['in' => $letIn(8, 'house')]), 'cyVisit' => $visit(9), 'cyMay' => $mayEnter(9)];
    // Back to knock everywhere: no rows, and the old rule.
    foreach (['house', 'apartment', 'treehouse'] as $p) {
        $set(7, $p, 'knock');
    }
    $out['backToKnock'] = ['rows' => $rows(), 'boVisit' => $visit(8), 'boLetIn' => $visit(8, ['in' => $letIn(8, 'house')])];
    // Refusals: a place you don't hold, a bad setting or place.
    $out['refusals'] = [
        'boApt' => $refused(static fn () => $set(8, 'apartment', 'open')),
        'badValue' => $refused(static fn () => $set(7, 'house', 'ajar')),
        'badPlace' => $refused(static fn () => $set(7, 'hall', 'open')),
    ];
    // Giving a place up forgets its setting (Quarter release calls this).
    PlaceAccess::set($db, 7, 'apartment', 'open');
    PlaceAccess::forget($db, 7, 'apartment');
    $out['forgot'] = PlaceAccess::of($db, 7)['apartment'];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
