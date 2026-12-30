<?php
/**
 * Searching the forum boards (I957; groddle-afternoon-site src/CommunitySearch.php and its pages in
 * CommunityPages.php) on a throwaway MariaDB database (test_groddle_search_<hex>, made here and dropped
 * at the end), with made-up players and topics. Prints JSON (tests/community-search-957.test.js).
 *
 *   php tests/fixtures/community-search/community-search.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> [preview dir]
 *
 * With a preview dir each page is also written there, named by its address.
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
use Groddle\Minn\Community;
use Groddle\Minn\CommunityPages;
use Groddle\Minn\CommunitySearch;
use Groddle\Minn\CommunityText;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

const PREFIX = 'wp_';
const DAY = 86400;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_search_' . bin2hex(random_bytes(4));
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

    // == The people: one of the team, three players, and a login with no character yet ==
    $person = static function (int $id, string $name, string $role, int $made) use ($db, $at): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($made), $name === '' ? "player-{$id}" : $name]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$role => true])]);
        if ($name !== '') {
            $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $name, strtolower($name), $at($made)]);
        }
    };
    foreach ([1 => 'Austin', 10 => 'Clover', 11 => 'Marmalade', 12 => 'Pipkin', 13 => 'Yarrow', 14 => 'Bramble', 15 => 'Tansy', 16 => 'Mossbeard'] as $id => $word) {
        $person($id, $word, $id === 1 ? 'administrator' : 'subscriber', $now - 90 * DAY);
    }
    // == Topics: [board, starter, title, status, days ago, [[writer, words, status], ...]] ==
    $threads = $db->table(Community::THREADS);
    $posts = $db->table(Community::POSTS);
    $ids = [];
    $make = static function (string $key, string $board, int $by, string $title, float $days, array $said, string $status = 'open') use ($db, $threads, $posts, $at, $now, &$ids): void {
        $when = $at((int) ($now - $days * DAY));
        $db->execute("INSERT INTO {$threads} (board, author_id, title, status, posts, created_at, last_post_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [$board, $by, $title, $status, count($said), $when, $when]);
        $id = $db->insertId();
        $first = $last = 0;
        foreach ($said as $i => $s) {
            $db->execute("INSERT INTO {$posts} (thread_id, author_id, author_name, body, status, created_at) VALUES (?, ?, ?, ?, ?, ?)", [$id, $s[0], 'p' . $s[0], $s[1], $s[2] ?? 'shown', $when]);
            $last = $db->insertId();
            $first = $first ?: $last;
            $ids[$key . ($i === 0 ? '' : '+' . $i)] = $last;
        }
        $db->execute("UPDATE {$threads} SET first_post_id = ?, last_post_id = ?, last_author_id = ? WHERE id = ?", [$first, $last, $said[count($said) - 1][0], $id]);
        $ids['t:' . $key] = $id;
    };
    $make('old picture', 'bugs', 10, 'Snap Frame shows the old picture', 3, [[10, 'Mine is stuck on last week.'], [15, 'Same here.'], [10, 'Close the Snap Frame and open it again.'], [12, 'That worked, thank you!']]);
    $filler = array_fill(0, 44, [16, 'Over the sofa.']);
    $make('where', 'general', 11, 'Where do you all hang your Snap Frames?', 8, [[11, 'Mine are up the stairs.'], ...$filler, [11, 'One Snap Frame over the fireplace.']]);
    $make('vanish', 'bugs', 13, 'Pictures vanish from my wall', 15, [[13, 'They come back after a reload, but every time I walk out to the street and home again they are gone for a while.'], [12, 'I had that one time too, and in the end it was simple: is the snap in the **snap frame** still public?']]);
    $make('taller', 'ideas', 14, 'A taller Snap Frame', 20, [[14, 'For the stairs, please.']]);
    $make('gone', 'general', 13, 'Snap Frame giveaway', 2, [[13, 'Snap Frame for free.']], 'deleted');
    $make('taken down', 'general', 13, 'Snap Frame for sale', 2, [[13, 'Snap Frame, cheap.']], 'removed');
    $make('one removed', 'off-topic', 15, 'Rainy day', 1, [[15, 'What do you play?'], [13, 'A snap frame secret.', 'removed'], [13, 'Another snap frame secret.', 'deleted']]);
    $make('split', 'marketplace', 15, 'Frame wanted', 25, [[15, 'Any colour.'], [16, 'I can snap one up for you.']]);
    $make('tags', 'general', 16, '<b>Bold</b> & "quoted" gumball', 30, [[16, 'A <img src=x onerror=alert(1)> gumball & 100% real_thing here.']]);
    $make('percent', 'general', 16, 'Plain talk', 31, [[16, 'It was 1000 reals.']]);
    $make('long talk', 'off-topic', 12, 'Butterfly stuck behind the shrine', .1, [[12, 'It flew off after a reload.']]);
    $make('news', 'announcements', 1, 'Winter plans', .5, [[1, 'More rooms and a quieter **Global** channel.']]);
    for ($i = 0; $i < 104; $i++) {
        $make("many {$i}", 'off-topic', 12, "Marble run {$i}", 40 + $i, [[12, 'Marbles.']]);
    }
    $caps = Capabilities::fromDb($db);
    $secret = 'zanzibarquokka';   // nowhere on the boards
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (15, 11, ?)', [$at($now)]);

    $pages = static function (int $as, string $path, array $query, string $ip = '203.0.113.7') use ($db, $site, $caps, $preview): array {
        $r = new Request(Method::Get, $path, $query, ['cf-connecting-ip' => $ip], [], '', true, 'groddle.test');
        $p = new CommunityPages(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : '')));
        $res = match (true) {
            $path === '/chat/' => $p->index($r),
            $path === '/chat/search/' => $p->search($r),
            default => $p->board($r, explode('/', $path)[2]),
        };
        if ($preview !== '') {
            @mkdir($preview, 0755, true);
            file_put_contents($preview . '/' . rawurlencode($path . ($query === [] ? '' : '?' . http_build_query($query))) . '.html', $res->body);
        }
        return [$res->status, $res->body, $res->headers];
    };
    $see = static function (array $res) use (&$ids): array {
        [$status, $html, $headers] = $res;
        $pane = substr($html, (int) strpos($html, 'data-cx-pane'));
        preg_match_all('#<li class="cthread"[^>]*><a class="cx-row cthread-row" href="([^"]+)">.*?<span class="cx-label cthread-title">(.*?)</span><span class="ctag">([^<]+)</span></span><span class="cx-last">(.*?)</span></span><span class="cx-meta">#s', $pane, $m, PREG_SET_ORDER);
        $names = array_flip(array_filter($ids, static fn (string $k): bool => !str_starts_with($k, 't:'), ARRAY_FILTER_USE_KEY));
        return [
            'status' => $status,
            'rows' => array_map(static fn (array $x): array => ['url' => html_entity_decode($x[1]), 'opens' => preg_match('/#post-(\d+)$/', $x[1], $n) ? $names[(int) $n[1]] : null, 'title' => $x[2], 'board' => $x[3], 'line' => $x[4]], $m),
            'count' => preg_match('#<p class="csearch-count">(.*?)</p>#', $pane, $c) ? strip_tags($c[1]) : null,
            'empty' => preg_match('#<p class="cempty cx-empty"[^>]*>(.*?)</p>#', $pane, $c) ? html_entity_decode($c[1]) : null,
            'noindex' => str_contains($html, '<meta name="robots" content="noindex" />'),
            'canonical' => str_contains($html, 'rel="canonical"'),
            'headers' => array_change_key_case(array_map(static fn (mixed $v): mixed => $v, $headers)),
            'box' => preg_match('#<form class="csearch"[^>]*action="([^"]+)".*?value="([^"]*)".*?</form>#s', $pane, $f) ? [$f[1], html_entity_decode($f[2], ENT_QUOTES)] : null,
            'clear' => preg_match('#csearch-clear" href="([^"]+)"#', $pane, $f) ? $f[1] : null,
            'pager' => preg_match_all('#<a href="([^"]+)" rel="(prev|next)">#', $pane, $f, PREG_SET_ORDER) ? array_column(array_map(static fn (array $x): array => [$x[2], html_entity_decode($x[1])], $f), 1, 0) : [],
        ];
    };
    $asks = [
        'snap frame' => [0, '/chat/bugs/', ['q' => 'snap frame']],
        'blocker' => [15, '/chat/bugs/', ['q' => 'snap frame']],
        'admin' => [1, '/chat/search/', ['q' => 'snap frame']],
        'list' => [0, '/chat/search/', ['q' => '  "FRAME"  snap ']],
        'removed words' => [0, '/chat/search/', ['q' => 'secret']],
        'tags' => [0, '/chat/search/', ['q' => 'gumball <img "x']],
        'gumball' => [0, '/chat/search/', ['q' => 'gumball']],
        'percent' => [0, '/chat/search/', ['q' => '100% real_thing']],
        'wild' => [0, '/chat/search/', ['q' => '%%%']],
        'short' => [0, '/chat/bugs/', ['q' => 'ab']],
        'nothing' => [0, '/chat/bugs/', ['q' => $secret]],
        'many' => [12, '/chat/off-topic/', ['q' => 'marble', 'page' => '2']],
        'many end' => [12, '/chat/off-topic/', ['q' => 'marble', 'page' => '99']],
        'empty box' => [0, '/chat/search/', []],
        'plain board' => [0, '/chat/bugs/', ['q' => '   ']],
        'boards' => [0, '/chat/', []],
        'player' => [12, '/chat/', []],
        'array' => [0, '/chat/search/', ['q' => ['x' => 'snap frame']]],
    ];
    foreach ($asks as $k => [$as, $path, $query]) {
        $res = $pages($as, $path, $query);
        $out['pages'][$k] = $see($res);
        $out['rail'][$k] = preg_match('#<form class="csearch csearch-rail"[^>]*action="([^"]+)"#', $res[1], $m) ? $m[1] : null;
    }
    $out['raw tag'] = str_contains($pages(0, '/chat/search/', ['q' => 'gumball'], '203.0.113.8')[1], '<img src=x');
    // == How often: one address signed out, and a player by who they are ==
    $tries = [];
    for ($i = 0; $i < CommunitySearch::LIMIT + 2; $i++) {
        $tries[] = $pages(0, '/chat/bugs/', ['q' => 'snap frame'], '198.51.100.5')[0];
    }
    $out['tries'] = array_count_values($tries);
    $slow = $see($pages(0, '/chat/bugs/', ['q' => 'snap frame'], '198.51.100.5'));
    $out['slow'] = $slow;
    $out['other address'] = $pages(0, '/chat/bugs/', ['q' => 'snap frame'], '198.51.100.6')[0];
    $out['signed in there'] = $pages(14, '/chat/bugs/', ['q' => 'snap frame'], '198.51.100.5')[0];
    $out['browsing still'] = $pages(0, '/chat/bugs/', [], '198.51.100.5')[0];
    $finder = new CommunitySearch($db);
    $over = 0;
    for ($i = 0; $i < CommunitySearch::LIMIT; $i++) {
        $over += $finder->refused('window', $now) ? 1 : 0;
    }
    $out['window'] = [$over, $finder->refused('window', $now + 1), $finder->refused('window', $now + CommunitySearch::WINDOW + 1)];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
