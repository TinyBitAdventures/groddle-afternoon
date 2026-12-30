<?php
/**
 * What the I597, I942, I958 and I964 fixtures share: the site's own tables and a few players on a throwaway MariaDB
 * database (test_groddle_w320_<hex>, dropped at the end) and a signed-in Seams for any of them.
 *
 *   w320($engine, $extension, $host, $user, $pass, $game, function (Db $db, Site $site, callable $as, string $webroot): array {...})
 *
 * $as(int $id, string $path = '/', array $query = [], string $body = '', Method $method = Method::Get) is [Seams, Request].
 * Prints the array it returns as JSON.
 */

declare(strict_types=1);

use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

function w320(string $engine, string $extension, string $host, string $user, string $pass, string $game, callable $run): void
{
    $webroot = sys_get_temp_dir() . '/groddle-w320-test-' . bin2hex(random_bytes(4));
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
    $name = 'test_groddle_w320_' . bin2hex(random_bytes(4));
    $root = new mysqli($host, $user, $pass);
    $root->query("CREATE DATABASE `{$name}`");
    $out = [];
    try {
        $conn = new mysqli($host, $user, $pass, $name);
        $conn->set_charset('utf8mb4');
        $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
        $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
        $tail = ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';
        foreach ($manifest['tables'] as $t => $cols) {
            $conn->query("CREATE TABLE wp_{$t} (" . implode(', ', $cols) . $tail);
        }
        $conn->query("CREATE TABLE wp_users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)" . $tail);
        $conn->query("CREATE TABLE wp_options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)" . $tail);
        $conn->query('CREATE TABLE wp_usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)' . $tail);
        $conn->query("CREATE TABLE wp_posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_author bigint(20) unsigned NOT NULL DEFAULT 0, post_date datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content longtext NOT NULL, post_title text NOT NULL, post_status varchar(20) NOT NULL DEFAULT 'publish', post_type varchar(20) NOT NULL DEFAULT 'post', PRIMARY KEY (ID)" . $tail);
        $db = new Db($conn, 'wp_');
        $site = new Site($db);
        $site->setOption('home', 'https://groddle.test');
        $site->setOption('siteurl', 'https://groddle.test');
        $site->setOption('groddle_static_root', rtrim($game, '/'));
        $caps = Capabilities::fromDb($db);
        $as = static function (int $id, string $path = '/', array $query = [], string $body = '', Method $method = Method::Get) use ($db, $site, $caps): array {
            $r = new Request($method, $path, $query, [], [], $body, true, 'groddle.test');
            return [new Seams($db, $site, $r, Reader::forUser($id, $caps, $id > 0 ? "player-{$id}" : '', '')), $r];
        };
        $out = $run($db, $site, $as, $webroot);
    } catch (Throwable $e) {
        $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine();
    } finally {
        $root->query("DROP DATABASE IF EXISTS `{$name}`");
        foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($webroot, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f) {
            $f->isDir() ? rmdir($f->getPathname()) : unlink($f->getPathname());
        }
        rmdir($webroot);
    }
    echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
}

/** A player: their account, name and save (its playerState). */
function w320player(Db $db, int $id, string $name, array $state = [], ?int $made = null): void
{
    $at = gmdate('Y-m-d H:i:s', $made ?? time() - 86400 * 60);
    $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_nicename, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "player-{$id}", "p{$id}@groddle.test", $at, "player-{$id}"]);
    $db->execute('INSERT INTO ' . $db->table(Groddle\Minn\Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $name, strtolower($name), $at]);
    $state = array_replace_recursive(['player' => ['level' => 9, 'xp' => 1000, 'currants' => 1], 'systems' => ['achievements' => ['unlocked' => [], 'groups' => []], 'quests' => ['completed' => []]]], $state);
    $db->execute('INSERT INTO ' . $db->table(Groddle\Minn\MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => (string) json_encode($state)]]), gmdate('Y-m-d H:i:s')]);
}
