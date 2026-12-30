<?php
/**
 * Runs the site repo's leaderboards (groddle-afternoon-site src/Leaderboards.php and the board view
 * in src/PlayerPages.php index()) against a throwaway MariaDB database and prints what it drew as
 * JSON (tests/players-leaderboards.test.js): each board's rows in order with their ranks and counts,
 * who is left out (below level 5, suspended, retired, staff, none of the count), paging and ties
 * across a page, that the numbers are kept and only refreshed every Leaderboards::REFRESH seconds
 * (reading only saves whose version changed), that there is no currants board (players still hold
 * ledger rows here, so a currants board would show), and the Players list beside them. The database (test_groddle_boards_<hex>) is made here and dropped at the end. The players
 * are made-up fixtures.
 *
 *   php tests/fixtures/profiles/leaderboards.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass> [preview dir [sample json]]
 *
 * With a preview dir, the list and each board are also written there as index.html and
 * <board>.html (relative links between them), to look at with the site's stylesheets. A sample json
 * ([{name, level, xp, currants, streets, badges, quests, avatar?}]) replaces the made-up players for
 * the preview only.
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$preview = $argv[7] ?? '';
$sample = $argv[8] ?? '';
$webroot = sys_get_temp_dir() . '/groddle-boards-test-' . bin2hex(random_bytes(4));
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

use Groddle\Minn\AdminConsole;
use Groddle\Minn\Characters;
use Groddle\Minn\Leaderboards;
use Groddle\Minn\Ledger;
use Groddle\Minn\Logins;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\PlayerPages;
use Groddle\Minn\Profiles;
use Groddle\Minn\StaticRoot;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\Http\RouteMiss;
use Minn\RestError;

const PREFIX = 'wp_';
// id => [name, level, xp, save currants, streets visited (labels, repeats allowed), badges, quests, ledger currants (null: no row), banned, retired, staff]
const PEOPLE = [
    950 => ['Zz Ada', 9, 40000, 10, ['s1', 's2', 's2'], ['b1', 'b2', 'ascended', 'ascended_level11'], ['q1', 'q2', 'q2'], 500, false, false, false],
    951 => ['Zz Bea', 12, 90000, 99999, ['s1', 's2'], ['b1', 'b2', 'b3', 'b4'], ['q1', 'q3'], 1200, false, false, false],
    952 => ['Zz Cy', 5, 40000, 300, ['s9'], [], [], null, false, false, false],
    953 => ['Zz Dee', 3, 999999, 9999, ['s1', 's2', 's3', 's4', 's5'], ['b1', 'b2', 'b3', 'b4', 'b5'], ['q1', 'q2', 'q3'], 9999, false, false, false],   // below level 5
    954 => ['Zz Fin', 8, 500000, 9999, ['s1', 's2', 's3', 's4', 's5'], ['b1', 'b2', 'b3', 'b4', 'b5'], ['q1', 'q2', 'q3'], 9999, true, false, false],   // suspended
    955 => ['Zz Gus', 7, 800000, 9999, ['s1', 's2', 's3', 's4', 's5'], ['b1', 'b2', 'b3', 'b4', 'b5'], ['q1', 'q2', 'q3'], 9999, false, false, true],   // an administrator
    956 => ['Zz Hal', 6, 700000, 9999, ['s1', 's2', 's3', 's4', 's5'], ['b1', 'b2', 'b3', 'b4', 'b5'], ['q1', 'q2', 'q3'], 9999, false, true, false],   // retired
    957 => ['Zz Ivy', 6, 1000, 0, ['s1', 's2', 's3', 's4', 's5'], ['b1'], ['q4'], 0, false, false, false],
];
const FILLERS = 50;   // Zz P01..P50 at 10 XP each: a tie across the page boundary on Top XP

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

function stateJson(int $level, int $xp, int $currants, array $streets, array $badges, array $quests): string
{
    return json_encode(['player' => ['level' => $level, 'xp' => $xp, 'currants' => $currants], 'systems' => ['achievements' => ['unlocked' => $badges, 'progress' => [], 'groups' => ['locations_visited' => $streets]], 'quests' => ['completed' => $quests, 'active' => []]]]);
}

$name = 'test_groddle_boards_' . bin2hex(random_bytes(4));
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
    $conn->query('CREATE TABLE ' . PREFIX . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_author bigint(20) unsigned NOT NULL DEFAULT 0, post_date datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content longtext NOT NULL, post_title text NOT NULL, post_status varchar(20) NOT NULL DEFAULT 'publish', post_type varchar(20) NOT NULL DEFAULT 'post', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', rtrim($game, '/'));
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    $people = PEOPLE;
    for ($i = 1; $i <= FILLERS; $i++) {
        $people[1000 + $i] = [sprintf('Zz P%02d', $i), 5, 10, 0, [], [], [], null, false, false, false];
    }
    $avatars = [];
    if ($preview !== '' && $sample !== '') {
        // The preview's players (marked samples and the local site's own, read-only copies of their numbers).
        $people = [];
        foreach (json_decode((string) file_get_contents($sample), true) as $i => $p) {
            $people[2000 + $i] = [$p['name'], (int) $p['level'], (int) $p['xp'], (int) $p['currants'], array_map(static fn (int $n): string => "s{$n}", range(1, max(1, (int) $p['streets']))), array_map(static fn (int $n): string => "b{$n}", range(1, max(1, (int) $p['badges']))), array_map(static fn (int $n): string => "q{$n}", range(1, max(1, (int) $p['quests']))), (int) $p['currants'], false, false, false];
            if ((int) $p['streets'] === 0) {
                $people[2000 + $i][4] = [];
            }
            if ((int) $p['badges'] === 0) {
                $people[2000 + $i][5] = [];
            }
            if ((int) $p['quests'] === 0) {
                $people[2000 + $i][6] = [];
            }
            if (!empty($p['avatar'])) {
                $avatars[2000 + $i] = $p['avatar'];
            }
        }
    }
    foreach ($people as $id => [$character, $level, $xp, $saveCurrants, $streets, $badges, $quests, $ledger, $banned, $retired, $staff]) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400 * 90), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize($staff ? ['administrator' => true] : ['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400 * ($id % 40 + 1))]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => stateJson($level, $xp, $saveCurrants, $streets, $badges, $quests)]]), $at($now)]);
        $db->execute('INSERT INTO ' . $db->table(Profiles::TABLE) . ' (user_id, updated_at) VALUES (?, ?)', [$id, $at($now)]);
        if (isset($avatars[$id])) {
            $db->execute('UPDATE ' . $db->table(Profiles::TABLE) . " SET avatar = 'x', tile = 'x', avatar_at = ? WHERE user_id = ?", [$at($now - 600), $id]);
        }
        if ($ledger !== null) {
            $db->execute('INSERT INTO ' . $db->table(Ledger::TABLE) . " (user_id, currants, budget, budget_at, seeded, updated_at) VALUES (?, ?, 0, 0, 'fixture', ?)", [$id, $ledger, $at($now)]);
        }
        if ($banned) {
            $db->execute('INSERT INTO ' . $db->table(AdminConsole::BANS) . ' (user_id, reason, admin_user_id, created_at) VALUES (?, ?, 1, ?)', [$id, 'fixture', $at($now)]);
        }
        if ($retired) {
            $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at, retired_at) VALUES (?, ?, ?, ?)', [$id, $id, $at($now - 86400), $at($now - 3600)]);
        }
    }

    $caps = Capabilities::fromDb($db);
    $request = static fn (string $path, array $query = []): Request => new Request(Method::Get, $path, $query, [], [], '', true, 'groddle.test');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $index = static function (array $query, int $as = 0) use ($request, $seams): array {
        $r = $request('/players/', $query);
        $s = $seams($as, $r);
        try {
            $resp = (new PlayerPages($s, StaticRoot::fromSite($s)))->index($r);
            return ['status' => $resp->status, 'html' => $resp->body];
        } catch (RestError $e) {
            return ['status' => $e->status, 'html' => ''];
        } catch (RouteMiss) {
            return ['status' => 404, 'html' => ''];
        }
    };
    $slug = static fn (string $href): string => (string) preg_replace('#^/players/([^/]+)/.*$#', '$1', $href);
    /** A board's rows: slug, rank, count, the unit word, level. */
    $rows = static function (string $html) use ($slug): array {
        preg_match_all('#<li class="board-row[^"]*"><a href="([^"]+)">(.*?)</a></li>#s', $html, $m, PREG_SET_ORDER);
        return array_map(static fn (array $x): array => [
            'who' => $slug($x[1]),
            'href' => $x[1],
            'rank' => preg_match('#<span class="board-rank"><span class="players-sr">Rank </span>(\d+)</span>#', $x[2], $r) ? (int) $r[1] : null,
            'count' => preg_match('#<span class="board-count">([\d,]+) #', $x[2], $c) ? (int) str_replace(',', '', $c[1]) : null,
            'unit' => preg_match('#<span class="board-unit">([^<]+)</span>#', $x[2], $u) ? $u[1] : null,
            'level' => preg_match('#<span class="board-level">Level (\d+)</span>#', $x[2], $l) ? (int) $l[1] : null,
        ], $m);
    };
    $who = static fn (array $list): array => array_column($list, 'who');
    $nav = static function (string $html, string $class): array {
        preg_match('#<nav class="' . $class . '"[^>]*>(.*?)</nav>#s', $html, $m);
        preg_match_all('#<a href="([^"]+)" data-players-nav="">([^<]+)</a>|<span aria-current="true">([^<]+)</span>#', $m[1] ?? '', $l, PREG_SET_ORDER);
        return array_map(static fn (array $x): array => isset($x[3]) && $x[3] !== '' ? ['current', $x[3]] : [html_entity_decode($x[1]), $x[2]], $l);
    };

    if ($preview !== '') {
        @mkdir($preview, 0755, true);
        $local = static fn (string $html): string => (string) preg_replace_callback('#href="/players/(\?board=([a-z]+)(?:&amp;page=\d+)?)?"#', static fn (array $m): string => 'href="' . (isset($m[2]) ? $m[2] . '.html' : 'index.html') . '"', $html);
        file_put_contents("{$preview}/index.html", $local($index([])['html']));
        foreach (array_keys(Leaderboards::BOARDS) as $board) {
            file_put_contents("{$preview}/{$board}.html", $local($index(['board' => $board])['html']));
        }
        $out['preview'] = $preview;
    } else {
        // == Each board, signed out (the boards are public, as Glitch's were) ==
        foreach (array_keys(Leaderboards::BOARDS) as $board) {
            $page = $index(['board' => $board]);
            $out['status'][$board] = $page['status'];
            $out['boards'][$board] = $rows($page['html']);
            $out['title'][$board] = preg_match('#<h2 id="board-title" class="board-title">([^<]+)</h2>#', $page['html'], $m) ? $m[1] : null;
            $out['ranked'][$board] = preg_match('#<p class="players-count">(.*?)</p>#', $page['html'], $m) ? $m[1] : null;
        }
        $xp1 = $index(['board' => 'xp'])['html'];
        $out['xp page 1'] = ['rows' => count($rows($xp1)), 'start' => preg_match('#<ol class="board-list" start="(\d+)">#', $xp1, $m) ? (int) $m[1] : null, 'next' => preg_match('#<a [^>]*href="([^"]+)" rel="next">#', $xp1, $m) ? html_entity_decode($m[1]) : null];
        $xp2 = $index(['board' => 'xp', 'page' => '2'])['html'];
        $out['xp page 2'] = ['rows' => $rows($xp2), 'start' => preg_match('#<ol class="board-list" start="(\d+)">#', $xp2, $m) ? (int) $m[1] : null, 'prev' => preg_match('#<a [^>]*href="([^"]+)" rel="prev">#', $xp2, $m) ? html_entity_decode($m[1]) : null];
        $out['xp page 9'] = count($rows($index(['board' => 'xp', 'page' => '9'])['html']));
        $out['navs'] = ['list sorts on a board' => $nav($xp1, 'players-sort'), 'boards on a board' => $nav($xp1, 'players-boards')];
        $out['board about'] = preg_match('#<p class="board-about">([^<]+)</p>#', $xp1, $m) ? $m[1] : null;
        $out['script'] = preg_match('#<script src="/wp-content/themes/groddle/players/players\.js\?v=[0-9a-f]{8}" defer></script>#', $xp1) === 1;
        $out['leaks'] = preg_match('/@groddle\.test|player-9\d\d|user_email|manage_options|administrator/', $xp1 . $xp2) === 1;
        // No currants board (Austin 2026-11-29): an old ?board=currants is the list, and no page names currants.
        $cur = $index(['board' => 'currants'])['html'];
        $all = $cur . $xp1 . implode('', array_map(static fn (string $b): string => $index(['board' => $b])['html'], array_keys(Leaderboards::BOARDS)));
        $out['currants'] = ['cards' => preg_match_all('#<li><a class="player-tile"#', $cur), 'board rows' => count($rows($cur)), 'words' => preg_match('/Most currants|board=currants|\bcurrants?\b/i', $all, $w) ? $w[0] : null];

        // == The Players list is still the default, with the boards one click away ==
        $plain = $index([])['html'];
        $out['list'] = [
            'cards' => preg_match_all('#<li><a class="player-tile"#', $plain),
            'boards' => $nav($plain, 'players-boards'),
            'board rows' => count($rows($plain)),
            'unknown board' => preg_match_all('#<li><a class="player-tile"#', $index(['board' => 'favor'])['html']),
        ];

        // == Signed in, the same boards ==
        $out['signed in'] = $who($rows($index(['board' => 'streets'], 950)['html']));

        // == Kept numbers: a save change shows only after REFRESH; only changed saves are read ==
        $out['kept rows'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Leaderboards::TABLE));
        $out['refreshed at set'] = ctype_digit((string) $site->option(Leaderboards::REFRESHED));
        $saves = $db->table(MultiplayerSave::TABLE);
        $put = static fn (int $id, string $state, bool $bump) => $db->execute("UPDATE {$saves} SET data = ?" . ($bump ? ', version = version + 1' : '') . ' WHERE user_id = ?', [json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => $state]]), $id]);
        // Ivy travels to 60 streets (a new version); Cy's save is rewritten under the same version (not read again).
        $put(957, stateJson(6, 1000, 0, array_map(static fn (int $n): string => "s{$n}", range(1, 60)), ['b1'], ['q4']), true);
        $put(952, stateJson(5, 40000, 300, array_map(static fn (int $n): string => "s{$n}", range(1, 99)), [], []), false);
        $streets = static fn (): array => array_map(static fn (array $r): array => [$r['who'], $r['count']], $rows($index(['board' => 'streets'])['html']));
        $out['before refresh'] = ['streets' => $streets()];
        $site->setOption(Leaderboards::REFRESHED, (string) ($now - Leaderboards::REFRESH - 1), 'off');
        $out['after refresh'] = ['streets' => $streets()];
        $site->setOption(Leaderboards::REFRESHED, (string) ($now - Leaderboards::REFRESH - 1), 'off');
        $out['reads when nothing changed'] = Leaderboards::refresh($db, $site, $now);
        $out['reads when fresh'] = Leaderboards::refresh($db, $site, $now);
        // A save that is gone leaves the board at the next refresh.
        $db->execute("DELETE FROM {$saves} WHERE user_id = 957");
        Leaderboards::refresh($db, $site, $now, true);
        $out['gone'] = in_array('zz-ivy', $who($rows($index(['board' => 'streets'])['html'])), true);

        // == Pure helpers ==
        $out['ranks'] = [Leaderboards::ranks([9, 7, 7, 3], 0, 0), Leaderboards::ranks([5, 5, 4], 3, 50), Leaderboards::ranks([], 0, 0)];
        $out['stats'] = [Leaderboards::statsOf(null), Leaderboards::statsOf(['player' => ['xp' => '12', 'currants' => -4], 'systems' => ['achievements' => ['unlocked' => ['a', 'a', 'ascended_level23', 7, ' ']], 'quests' => ['completed' => 'x']]])];
        $out['due'] = [Leaderboards::due(null, $now), Leaderboards::due((string) ($now - 5), $now), Leaderboards::due((string) ($now - Leaderboards::REFRESH), $now), Leaderboards::due((string) ($now + 3600), $now)];
        $out['href'] = [Leaderboards::href('xp'), Leaderboards::href('quests', 3), Leaderboards::boardOf('nope'), Leaderboards::boardOf(['xp']), Leaderboards::pageOf('-2'), Leaderboards::pageOf('4')];
    }
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n";
