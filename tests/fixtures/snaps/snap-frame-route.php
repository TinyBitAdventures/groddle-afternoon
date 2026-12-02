<?php
/**
 * Runs the site repo's Snap Frame route (groddle-afternoon-site src/Snaps.php framed, #897) against a
 * throwaway MariaDB database and prints what it answered as JSON (tests/snap-frame.test.js): a framed
 * Snap shows only while it is public, to its owner and to visitors; a private, deleted or someone
 * else's Snap, or one whose owner the reader blocks either way, answers null. The database
 * (test_groddle_frame_<hex>) is made here and dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/snaps/snap-frame-route.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-frame-test-' . bin2hex(random_bytes(4));
mkdir($webroot . '/wp-content/uploads', 0755, true);
define('ABSPATH', $webroot . '/');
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

use Groddle\Minn\Characters;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Snaps;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\RestError;

const PREFIX = 'wp_';
const ADA = 920;   // the frame's owner
const BEA = 921;   // a visitor
const CY = 922;    // blocks Ada
const DEE = 923;   // level 2: no listed profile
const STREET = 'LLI32G3NUTD100I';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function rmtree(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f) {
        $f->isDir() ? rmdir($f->getPathname()) : unlink($f->getPathname());
    }
    rmdir($dir);
}

$name = 'test_groddle_frame_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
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
    $site->setOption('groddle_static_root', rtrim($game, '/'));
    // Nothing to seal: the fixture's files are new names.
    $site->setOption(Snaps::SEALED_OPTION, '1');
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    $person = static function (int $id, string $character, int $level) use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        $state = ['player' => ['level' => $level, 'imaginationUpgrades' => ['snapshotting']]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    };
    $person(ADA, 'Zz Frame Ada', 7);
    $person(BEA, 'Zz Frame Bea', 7);
    $person(CY, 'Zz Frame Cy', 7);
    $person(DEE, 'Zz Frame Dee', 2);
    $db->execute('INSERT INTO ' . $db->table(Groddle\Minn\Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [CY, ADA, $at($now)]);

    $table = $db->table(Snaps::TABLE);
    $insert = static function (int $owner, int $public, string $caption) use ($db, $table, $at, $now): int {
        $db->execute("INSERT INTO {$table} (user_id, file, street, x, y, caption, width, height, bytes, created_at, public) VALUES (?, ?, ?, 10, 20, ?, 960, 540, 205, ?, ?)", [$owner, bin2hex(random_bytes(16)) . '.jpg', STREET, $caption, $at($now), $public]);
        return $db->insertId();
    };
    $adaPublic = $insert(ADA, 1, 'Ada on the wall');
    $adaPrivate = $insert(ADA, 0, 'Ada kept');
    $beaPublic = $insert(BEA, 1, 'Bea public');
    $deePublic = $insert(DEE, 1, 'Dee public');
    $out['ids'] = ['adaPublic' => $adaPublic, 'adaPrivate' => $adaPrivate, 'beaPublic' => $beaPublic, 'deePublic' => $deePublic];

    $caps = Capabilities::fromDb($db);
    $request = static fn (string $path): Request => new Request(Method::Get, $path, [], [], [], '', true, 'groddle.test');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $framed = static function (int $as, int $owner, int $id) use ($request, $seams): array {
        $r = $request("/groddle/v1/snaps/framed/{$owner}/{$id}");
        try {
            $res = (new Snaps($seams($as, $r)))->framed($r, (string) $owner, (string) $id);
            $body = json_decode($res->body, true);
            return ['status' => $res->status, 'snap' => $body['snap'] ?? null, 'keys' => is_array($body) ? array_keys($body) : []];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode];
        }
    };

    $out['framed'] = [
        'ownerPublic' => $framed(ADA, 0, $adaPublic),
        'ownerPublicById' => $framed(ADA, ADA, $adaPublic),
        'ownerPrivate' => $framed(ADA, 0, $adaPrivate),
        'visitorPublic' => $framed(BEA, ADA, $adaPublic),
        'visitorPrivate' => $framed(BEA, ADA, $adaPrivate),
        'visitorWrongOwner' => $framed(BEA, ADA, $beaPublic),
        'visitorBlocked' => $framed(CY, ADA, $adaPublic),
        'visitorMissing' => $framed(BEA, ADA, 999999),
        'unlistedOwner' => $framed(BEA, DEE, $deePublic),
        'unlistedOwnHouse' => $framed(DEE, 0, $deePublic),
        'signedOutCharacterless' => $framed(0, ADA, $adaPublic),
    ];
    // Made private later: the frame goes empty, for the visitor and the owner alike.
    $db->execute("UPDATE {$table} SET public = 0 WHERE id = ?", [$adaPublic]);
    $out['afterPrivate'] = ['visitor' => $framed(BEA, ADA, $adaPublic), 'owner' => $framed(ADA, 0, $adaPublic)];
    // Deleted later: empty too.
    $db->execute("DELETE FROM {$table} WHERE id = ?", [$beaPublic]);
    $out['afterDelete'] = ['owner' => $framed(BEA, 0, $beaPublic), 'visitor' => $framed(ADA, BEA, $beaPublic)];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n";
