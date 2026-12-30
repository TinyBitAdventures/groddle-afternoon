<?php
/**
 * Searching what was said in chat (I1342; groddle-afternoon-site src/ChatSearch.php and its page) on a
 * throwaway MariaDB database (test_groddle_chatsearch_<hex>, made here and dropped at the end), with
 * made-up players and lines, private messages among them that no search may ever find. Prints JSON
 * (tests/chat-search-i1342.test.js).
 *
 *   php tests/fixtures/chat-search/chat-search.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> [preview dir]
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
$preview = $argv[6] ?? '';
define('ABSPATH', sys_get_temp_dir() . '/groddle-search-none/');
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
use Groddle\Minn\ChatSearch;
use Groddle\Minn\CommunityPages;
use Groddle\Minn\Groups;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;

const PREFIX = 'wp_';
const DAY = 86400;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_chatsearch_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    // The pages' header reads the site's menu pages.
    $conn->query('CREATE TABLE ' . PREFIX . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_author bigint(20) unsigned NOT NULL DEFAULT 0, post_date datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_date_gmt datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content longtext NOT NULL DEFAULT '', post_title text NOT NULL DEFAULT '', post_excerpt text NOT NULL DEFAULT '', post_status varchar(20) NOT NULL DEFAULT 'publish', comment_status varchar(20) NOT NULL DEFAULT 'open', ping_status varchar(20) NOT NULL DEFAULT 'open', post_password varchar(255) NOT NULL DEFAULT '', post_name varchar(200) NOT NULL DEFAULT '', to_ping text NOT NULL DEFAULT '', pinged text NOT NULL DEFAULT '', post_modified datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_modified_gmt datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content_filtered longtext NOT NULL DEFAULT '', post_parent bigint(20) unsigned NOT NULL DEFAULT 0, guid varchar(255) NOT NULL DEFAULT '', menu_order int(11) NOT NULL DEFAULT 0, post_type varchar(20) NOT NULL DEFAULT 'post', post_mime_type varchar(100) NOT NULL DEFAULT '', comment_count bigint(20) NOT NULL DEFAULT 0, PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'postmeta (meta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (meta_id), KEY post_id (post_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);


    // == The people: an administrator, players 7 to 12, and a login with no character ==
    foreach ([1 => 'Austin', 7 => 'Pipkin', 8 => 'Clover', 9 => 'Marmalade', 10 => 'Yarrow', 11 => 'Bramble', 12 => 'Tansy', 13 => ''] as $id => $word) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "p{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 90 * DAY), $word]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$id === 1 ? 'administrator' : 'subscriber' => true])]);
        if ($word !== '') {
            $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $word, strtolower($word), $at($now - 90 * DAY)]);
        }
    }
    // Pipkin and Clover are in the Pie Club; Yarrow and the administrator are not. Pipkin blocks Marmalade.
    $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . ' (id, name, name_key, mode, created_by, created_at) VALUES (5, ?, ?, ?, 8, ?)', ['Pie Club', 'pie club', 'private', $at($now)]);
    foreach ([7, 8] as $id) {
        $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . ' (group_id, user_id, role, joined_at) VALUES (5, ?, ?, ?)', [$id, 'member', $at($now)]);
    }
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (7, 9, ?)', [$at($now)]);

    // == The lines: [id, room, by, words, days ago, reply to, deleted] ==
    $line = static function (int $lid, string $room, int $by, string $text, float $days, int $parent = 0, bool $gone = false) use ($db, $now): void {
        $ms = (int) (($now - $days * DAY) * 1000);
        $db->execute('INSERT INTO ' . $db->table(ChatHistory::LINES) . ' (lid, room, author_id, name, text, at_ms, parent_lid, deleted_ms, deleted_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [$lid, $room, $by, "p{$by}", $text, $ms, $parent, $gone ? $ms + 1000 : 0, $gone ? 1 : 0]);
    };
    $line(101, 'global', 8, 'My lantern went out by the shrine.', 40);
    $line(102, 'global', 10, 'Bring a lantern to Marsh Lane!', 12);
    $line(103, 'global', 9, 'Lantern for sale.', 11);
    $line(104, 'global', 8, 'A lantern, and a rude word.', 10, 0, true);
    $line(105, 'global', 10, 'That lantern line above was removed.', 10, 104);
    $line(106, 'global', 10, 'A reply about a lantern under a blocked line.', 9, 103);
    $line(107, 'global', 10, 'It is lit again, the lantern.', 9, 101);
    $line(108, 'group:5', 8, 'Lantern pies on Thursday.', 8);
    $line(109, 'help', 10, 'How do I hang a lantern?', 7);
    $line(110, 'newbie', 11, 'New here. What is a lantern?', 6);
    $line(111, 'trade', 10, 'Swap a lantern for cherries', 5);
    $line(112, 'greeters', 8, 'Lantern in the Greeters channel.', 4);
    $line(113, 'global', 99, 'A lantern from an account that is gone.', 3);
    $line(114, 'global', 12, '100% <b>cherry_pie</b> & jam', 2);
    $line(115, 'global', 12, '1000 cherry pies', 2);
    foreach (range(1, 230) as $i) {
        $line(1000 + $i, 'global', 11, "Marble run {$i}", 60 + $i / 100);
    }
    foreach (range(1, 30) as $i) {
        $line(120 + $i, 'global', 12, "Kettle talk {$i}", 1 + (31 - $i) / 1000);
    }
    // The private messages: Clover to Pipkin, and between two others. The same words, and one word nowhere else.
    foreach ([[7, 8, 8, 'Lantern secret zanzibarquokka'], [10, 11, 10, 'Lantern secret zanzibarquokka']] as $i => [$a, $b, $from, $text]) {
        $db->execute('INSERT INTO ' . $db->table(ChatHistory::IMS) . ' (a_id, b_id, line_id, from_id, text, at_ms) VALUES (?, ?, ?, ?, ?, ?)', [$a, $b, 500 + $i, $from, $text, ($now - DAY) * 1000]);
    }
    $caps = Capabilities::fromDb($db);
    $seams = static function (int $as, array $query, string $path = '/chat/search/') use ($db, $site, $caps): array {
        $r = new Request(Method::Get, $path, $query, ['cf-connecting-ip' => '203.0.113.7'], [], '', true, 'groddle.test');
        return [new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : '')), $r];
    };
    $find = static function (int $as, array $query) use ($seams): array {
        [$s, $r] = $seams($as, $query);
        $f = (new ChatSearch($s))->find($as, ChatSearch::asked($r));
        return ['lids' => array_column($f['lines'], 'lid'), 'why' => $f['why'], 'total' => $f['total'], 'more' => $f['more'], 'pages' => $f['pages'], 'names' => array_values(array_unique(array_column($f['lines'], 'name'))), 'chats' => array_values(array_unique(array_column($f['lines'], 'chat')))];
    };
    $day = static fn (float $days): string => gmdate('Y-m-d', (int) ($now - $days * DAY));
    foreach ([
        'member' => [7, ['q' => 'lantern']],
        'outsider' => [10, ['q' => 'lantern']],
        'admin' => [1, ['q' => 'lantern']],
        'group only' => [7, ['q' => 'lantern', 'c' => 'group-5']],
        'group outsider' => [10, ['q' => 'lantern', 'c' => 'group-5']],
        'group admin' => [1, ['q' => 'lantern', 'c' => 'group-5']],
        'greeters' => [7, ['q' => 'lantern', 'c' => 'greeters']],
        'help' => [7, ['q' => 'lantern', 'c' => 'help']],
        'by' => [7, ['who' => 'yarrow']],
        'by part' => [7, ['who' => 'yarr', 'q' => 'lantern']],
        'by blocked' => [7, ['who' => 'Marmalade']],
        'by nobody' => [7, ['who' => 'Zeb', 'q' => 'lantern']],
        'days' => [10, ['q' => 'lantern', 'from' => $day(13), 'to' => $day(10)]],
        'one day' => [10, ['q' => 'lantern', 'from' => $day(12), 'to' => $day(12)]],
        'bad day' => [10, ['q' => 'lantern', 'from' => '2026-02-31', 'to' => ['x']]],
        'both words' => [7, ['q' => 'shrine LANTERN']],
        'percent' => [7, ['q' => '100% cherry_pie']],
        'many' => [7, ['q' => 'marble', 'page' => '99']],
        'im word' => [7, ['q' => 'zanzibarquokka']],
        'im word, its writer' => [8, ['q' => 'zanzibarquokka']],
        'im word, admin' => [1, ['q' => 'zanzibarquokka']],
        'im as a chat' => [7, ['q' => 'secret', 'c' => 'im-8']],
        'im as a room' => [7, ['q' => 'secret', 'c' => 'im:8']],
        'no character' => [13, ['q' => 'lantern']],
        'signed out' => [0, ['q' => 'lantern']],
        'day alone' => [7, ['from' => $day(3)]],
    ] as $k => [$as, $q]) {
        $out['find'][$k] = $find($as, $q);
    }
    $around = static function (int $as, int $lid) use ($seams): ?array {
        $a = (new ChatSearch($seams($as, [])[0]))->around($as, $lid);
        return $a === null ? null : ['lids' => array_column($a['lines'], 'lid'), 'chat' => $a['chat'], 'thread' => $a['thread']];
    };
    foreach (['a line' => [7, 102], 'in the middle' => [7, 135], 'a reply' => [7, 107], 'group' => [7, 108], 'group outsider' => [10, 108], 'deleted' => [7, 104], 'under a deleted one' => [7, 105], 'blocked' => [7, 103], 'under a blocked one' => [7, 106], 'greeters' => [7, 112], 'an IM id' => [7, 500]] as $k => [$as, $lid]) {
        $out['around'][$k] = $around($as, $lid);
    }
    $page = static function (int $as, array $query) use ($seams, $preview): array {
        [$s, $r] = $seams($as, $query);
        $res = (new CommunityPages($s))->search($r);
        if ($preview !== '' && $as) {
            @mkdir($preview, 0755, true);
            file_put_contents($preview . '/' . rawurlencode('/chat/search/?' . http_build_query($query)) . '.html', $res->body);
        }
        $pane = substr($res->body, (int) strpos($res->body, 'data-cx-pane'));
        return ['status' => $res->status, 'pane' => $pane, 'noindex' => str_contains($res->body, '<meta name="robots" content="noindex" />'), 'headers' => array_change_key_case($res->headers)];
    };
    foreach ([
        'found' => [7, ['in' => 'chat', 'q' => 'lantern']],
        'tags' => [7, ['in' => 'chat', 'q' => '100% cherry_pie', 'who' => '"><img>']],
        'escaped' => [7, ['in' => 'chat', 'q' => '100%']],
        'around' => [7, ['in' => 'chat', 'c' => 'global', 'at' => '135']],
        'outsider at' => [10, ['in' => 'chat', 'c' => 'group-5', 'at' => '108']],
        'out' => [0, ['in' => 'chat', 'q' => 'lantern']],
        'empty' => [7, ['in' => 'chat']],
        'boards' => [7, ['q' => 'lantern']],
        'boards out' => [0, ['q' => 'lantern']],
    ] as $k => [$as, $q]) {
        $out['page'][$k] = $page($as, $q);
    }
    $rest = static function (int $as, array $query) use ($seams): array {
        [$s, $r] = $seams($as, $query, '/groddle/v1/chat/search');
        try {
            $res = (new ChatSearch($s))->search($r);
            return [$res->status, json_decode($res->body, true), array_change_key_case($res->headers)['cache-control'] ?? ''];
        } catch (RestError $e) {
            return [$e->status, $e->errorCode, ''];
        }
    };
    $out['rest'] = ['found' => $rest(8, ['q' => 'pies thursday', 'c' => 'group-5']), 'out' => $rest(0, ['q' => 'lantern']), 'short' => $rest(8, ['q' => 'la']), 'no character' => $rest(13, ['q' => 'lantern'])];
    $out['tries'] = array_count_values(array_map(static fn (): int => $rest(12, ['q' => 'lantern'])[0], range(1, 22)));
    // Out of the group: the next search finds nothing of it.
    $db->execute('DELETE FROM ' . $db->table(Groups::MEMBERS) . ' WHERE group_id = 5 AND user_id = 7');
    $out['left'] = $find(7, ['q' => 'lantern']);
    $out['left at'] = $around(7, 108);
} catch (\Throwable $e) {
    $out['error'] = $e::class . ': ' . $e->getMessage() . ' ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
