<?php
/**
 * What the chat fixtures of Austin's picks from dec-30-chat-and-discord share: a throwaway MariaDB database
 * (test_groddle_chat_<hex>, dropped at the end), made-up players 7 to 12 with characters, an administrator
 * (1) and a group, the Pie Club (5), with 8 its administrator and 7 a member. Player 7 blocks 9.
 *
 *   require this, then chatKit($argv, static function (ChatKit $k): array { … return what to print; });
 */

declare(strict_types=1);

[, $engine, $extension] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/groddle-chat-none/');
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

use Groddle\Minn\Buddies;
use Groddle\Minn\Characters;
use Groddle\Minn\ChatHistory;
use Groddle\Minn\Groups;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;

final class ChatKit
{
    public Db $db;
    public Site $site;
    public int $now;
    /** Outgoing HTTP for a fixture with a stand-in realtime server; null refuses it. */
    public ?\Minn\Http $http = null;

    public function __construct(mysqli $conn, array $manifest)
    {
        foreach ($manifest['tables'] as $t => $cols) {
            $conn->query('CREATE TABLE ' . 'wp_' . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        }
        $conn->query('CREATE TABLE ' . 'wp_' . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $conn->query('CREATE TABLE ' . 'wp_' . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $conn->query('CREATE TABLE ' . 'wp_' . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        // The pages' header reads the site's menu pages.
        $conn->query('CREATE TABLE ' . 'wp_' . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_author bigint(20) unsigned NOT NULL DEFAULT 0, post_date datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_date_gmt datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content longtext NOT NULL DEFAULT '', post_title text NOT NULL DEFAULT '', post_excerpt text NOT NULL DEFAULT '', post_status varchar(20) NOT NULL DEFAULT 'publish', comment_status varchar(20) NOT NULL DEFAULT 'open', ping_status varchar(20) NOT NULL DEFAULT 'open', post_password varchar(255) NOT NULL DEFAULT '', post_name varchar(200) NOT NULL DEFAULT '', to_ping text NOT NULL DEFAULT '', pinged text NOT NULL DEFAULT '', post_modified datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_modified_gmt datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content_filtered longtext NOT NULL DEFAULT '', post_parent bigint(20) unsigned NOT NULL DEFAULT 0, guid varchar(255) NOT NULL DEFAULT '', menu_order int(11) NOT NULL DEFAULT 0, post_type varchar(20) NOT NULL DEFAULT 'post', post_mime_type varchar(100) NOT NULL DEFAULT '', comment_count bigint(20) NOT NULL DEFAULT 0, PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $conn->query('CREATE TABLE ' . 'wp_' . 'postmeta (meta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (meta_id), KEY post_id (post_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');

        $this->db = new Db($conn, 'wp_');
        $this->site = new Site($this->db);
        $this->now = time();
        foreach ([1 => 'Austin', 7 => 'Pipkin', 8 => 'Clover', 9 => 'Marmalade', 10 => 'Yarrow', 11 => 'Bramble', 12 => 'Tansy'] as $id => $word) {
            $this->person($id, $word);
        }
        $this->insert(Groups::TABLE, ['id' => 5, 'name' => 'Pie Club', 'name_key' => 'pie club', 'mode' => 'private', 'created_by' => 8, 'created_at' => $this->at()]);
        foreach ([8 => 'admin', 7 => 'member'] as $id => $role) {
            $this->insert(Groups::MEMBERS, ['group_id' => 5, 'user_id' => $id, 'role' => $role, 'joined_at' => $this->at()]);
        }
        $this->insert(Buddies::IGNORES, ['user_id' => 7, 'ignored_id' => 9, 'added_at' => $this->at()]);
    }

    public function at(float $daysAgo = 0): string
    {
        return gmdate('Y-m-d H:i:s', (int) ($this->now - $daysAgo * 86400));
    }

    public function person(int $id, string $name, float $daysOld = 90): void
    {
        $this->insert('users', ['ID' => $id, 'user_login' => "p{$id}", 'user_pass' => '$P$none', 'user_email' => "p{$id}@groddle.test", 'user_registered' => $this->at($daysOld), 'display_name' => $name]);
        $this->insert('usermeta', ['user_id' => $id, 'meta_key' => 'wp_capabilities', 'meta_value' => serialize([$id === 1 ? 'administrator' : 'subscriber' => true])]);
        $this->insert(Characters::TABLE, ['user_id' => $id, 'name' => $name, 'name_key' => strtolower($name), 'created_at' => $this->at($daysOld)]);
    }

    /** @param array<string, mixed> $row */
    public function insert(string $table, array $row): void
    {
        $this->db->execute('INSERT INTO ' . $this->db->table($table) . ' (' . implode(', ', array_keys($row)) . ') VALUES (' . implode(', ', array_fill(0, count($row), '?')) . ')', array_values($row));
    }

    /** One of the realtime server's entries, as it arrives. @param array<string, mixed> $e */
    public function entry(array $e): int
    {
        return ChatHistory::store($this->db, $e);
    }

    public function line(int $lid, string $room, int $by, string $text, int $parent = 0): int
    {
        return $this->entry(['k' => 'line', 'lid' => $lid, 'room' => $room, 'id' => $by, 'name' => "p{$by}", 'text' => $text, 'at' => $this->now * 1000 + $lid] + ($parent > 0 ? ['parent' => $parent] : []));
    }

    /** What a class of the site sees for a player's request (0: signed out). @return array{0: Seams, 1: Request} */
    public function as(int $as, array $query = [], string $path = '/', mixed $body = null, Method $method = Method::Get): array
    {
        $r = new Request($method, $path, $query, ['cf-connecting-ip' => '203.0.113.7', 'content-type' => 'application/json'], [], $body === null ? '' : (string) json_encode($body), true, 'groddle.test');
        $caps = Capabilities::fromDb($this->db);
        return [new Seams($this->db, $this->site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''), $this->http), $r];
    }

    /** Calls $class->$method as a player: [status, its answer or the refusal's code]. */
    public function call(int $as, string $class, string $method, mixed $body = null, array $params = [], array $query = []): array
    {
        [$s, $r] = $this->as($as, $query, '/', $body, $body === null ? Method::Get : Method::Post);
        try {
            $res = (new $class($s))->{$method}($r, ...$params);
            return [$res->status, json_decode($res->body, true)];
        } catch (RestError $e) {
            return [$e->status, $e->errorCode];
        }
    }
}

/** @param list<string> $argv */
function chatKit(array $argv, callable $run): void
{
    [, , $extension, $host, $user, $pass] = $argv;
    $connect = static function (?string $db = null) use ($host, $user, $pass): mysqli {
        $m = new mysqli($host, $user, $pass, $db ?? '');
        $m->set_charset('utf8mb4');
        return $m;
    };
    $name = 'test_groddle_chat_' . bin2hex(random_bytes(4));
    $root = $connect();
    $root->query("CREATE DATABASE `{$name}`");
    $out = [];
    try {
        $conn = $connect($name);
        $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
        $out = $run(new ChatKit($conn, json_decode((string) file_get_contents($extension . '/minn.json'), true)));
    } catch (\Throwable $e) {
        $out['error'] = $e::class . ': ' . $e->getMessage() . ' ' . $e->getFile() . ':' . $e->getLine();
    } finally {
        $root->query("DROP DATABASE IF EXISTS `{$name}`");
        $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    }
    echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
}
