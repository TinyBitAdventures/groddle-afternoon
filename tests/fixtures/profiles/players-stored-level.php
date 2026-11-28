<?php
/**
 * The Players page reads the level stored beside each save (groddle-afternoon-site
 * src/MultiplayerSave.php levelOf, fillLevels; column level, minn.json 0.5.64) instead of parsing
 * every save's JSON in SQL (Profiles::levelSql) three or four times a view. Runs against a
 * throwaway MariaDB database and prints JSON (tests/players-stored-level.test.js):
 *
 *   - "old": who the page listed and in what order before, worked out here with the old
 *     expression (the JSON inside each save), for each sort, filters, page 2 and the counts;
 *     "new": what the page draws now, the same cases.
 *   - the backfill: saves stored before the column (level NULL) get their level on the first
 *     view, equal to what the old expression read; a second view fills none.
 *   - the page reads the column, never the JSON: a save whose stored level disagrees with its
 *     JSON is listed by the stored one.
 *   - the fallback (Profiles::storedLevelSql) reads the JSON for a row whose column is empty.
 *   - the save route (PUT groddle/v1/save) stores the level with every write, first and later.
 *
 * The database (test_groddle_level_<hex>) is made here and dropped at the end. The players are
 * made-up fixtures.
 *
 *   php tests/fixtures/profiles/players-stored-level.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-level-test-' . bin2hex(random_bytes(4));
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
use Groddle\Minn\Logins;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\PlayerList;
use Groddle\Minn\PlayerPages;
use Groddle\Minn\Profiles;
use Groddle\Minn\Snaps;
use Groddle\Minn\StaticRoot;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;

const PREFIX = 'wp_';
const N = 120;           // more than one page of listed players (PlayerPages::PER_PAGE is 60)
const WRITER_ID = 1300;  // signs in and saves through the route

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

$name = 'test_groddle_level_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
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
    $saves = $db->table(MultiplayerSave::TABLE);
    $saveJson = static fn (array $entries): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => (object) $entries]);

    // == Saves as they were before the column: level NULL. Levels 1-13 with ties; some with no level at all ==
    for ($i = 0; $i < N; $i++) {
        $id = 1100 + $i;
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400 * 90), "player-{$id}"]);
        // Joined days: ties every 9 players, so the order falls back to the id as before.
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, "Lv {$id}", "lv {$id}", $at($now - ($i % 9) * 86400)]);
        $entries = match (true) {
            $i % 17 === 0 => [],                                                               // no player state
            $i % 13 === 0 => ['playerState' => (string) json_encode(['player' => ['currants' => 5]])], // a state with no level
            default => ['playerState' => (string) json_encode(['player' => ['level' => ($i * 7) % 13 + 1, 'currants' => $i], 'inventory' => ['apple' => $i]]), 'location' => (string) json_encode(['tsid' => 'LA5101HF7F429V', 'x' => $i, 'y' => -80])],
        };
        $db->execute("INSERT INTO {$saves} (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)", [$id, $saveJson($entries), $at($now)]);
        $db->execute('INSERT INTO ' . $db->table(Profiles::TABLE) . ' (user_id, updated_at) VALUES (?, ?)', [$id, $at($now)]);
        if ($i % 2 === 0) {
            $db->execute('UPDATE ' . $db->table(Profiles::TABLE) . " SET home = 'x', home_at = ?, home_type = 'image/jpeg', home_w = 1440, home_h = 752 WHERE user_id = ?", [$at($now - 600), $id]);
        }
        if ($i % 3 === 0) {
            $db->execute('UPDATE ' . $db->table(Profiles::TABLE) . " SET tower = 'x', tower_at = ?, tower_type = 'image/jpeg', tower_w = 720, tower_h = 909 WHERE user_id = ?", [$at($now - 600), $id]);
        }
        if ($i % 4 === 1) {
            $db->execute('INSERT INTO ' . $db->table(Snaps::TABLE) . ' (user_id, file, created_at, public) VALUES (?, ?, ?, 1)', [$id, bin2hex(random_bytes(12)) . '.jpg', $at($now - 3600)]);
        }
    }
    // One suspended at level 12 (never listed, before or after).
    $db->execute('INSERT INTO ' . $db->table(AdminConsole::BANS) . ' (user_id, reason, admin_user_id, created_at) VALUES (?, ?, 1, ?)', [1105, 'fixture', $at($now)]);
    $out['empty before'] = (int) $db->value("SELECT COUNT(*) FROM {$saves} WHERE level IS NULL");

    // == Before: the old page's lists, from the old expression (the level inside each save's JSON) ==
    $old = Profiles::levelSql('s');
    $from = 'FROM ' . $db->table(Characters::TABLE) . ' c JOIN ' . $db->table('users') . " u ON u.ID = c.user_id JOIN {$saves} s ON s.user_id = c.user_id AND {$old} >= " . Profiles::LISTED_LEVEL
        . ' AND NOT EXISTS (SELECT 1 FROM ' . $db->table(Logins::TABLE) . ' rl WHERE rl.user_id = c.user_id AND rl.retired_at IS NOT NULL)'
        . ' AND NOT ' . AdminConsole::bannedSql($db, 'c.user_id')
        . ' LEFT JOIN ' . $db->table(Profiles::TABLE) . ' p ON p.user_id = c.user_id';
    $filterSql = [
        'snaps' => '(SELECT COUNT(*) FROM ' . $db->table(Snaps::TABLE) . ' sn WHERE sn.user_id = c.user_id AND sn.public = 1) > 0',
        'tower' => 'p.tower_at IS NOT NULL',
        'home' => 'p.home_at IS NOT NULL',
    ];
    $cases = [
        'newest' => [],
        'level' => ['sort' => 'level'],
        'level page 2' => ['sort' => 'level', 'page' => '2'],
        'name' => ['sort' => 'name'],
        'age' => ['sort' => 'age'],
        'street view' => ['view' => 'street'],
        'snaps' => ['snaps' => '1'],
        'home+tower' => ['home' => '1', 'tower' => '1'],
        'home level' => ['home' => '1', 'sort' => 'level'],
        'page 2' => ['page' => '2'],
    ];
    $count = static fn (int $n): string => $n === 1 ? '1 character' : number_format($n) . ' characters';
    foreach ($cases as $k => $q) {
        $where = [];
        foreach ($filterSql as $f => $sql) {
            if (($q[$f] ?? null) === '1') {
                $where[] = $sql;
            }
        }
        $w = $where === [] ? '' : ' WHERE ' . implode(' AND ', $where);
        $all = (int) $db->value("SELECT COUNT(*) {$from}");
        $total = (int) $db->value("SELECT COUNT(*) {$from}{$w}");
        $pages = max(1, (int) ceil($total / PlayerPages::PER_PAGE));
        $page = min(max(1, (int) ($q['page'] ?? 1)), $pages);
        $ids = array_map('intval', array_column($db->rows("SELECT c.user_id {$from}{$w} ORDER BY " . PlayerList::orderSql($q['sort'] ?? 'newest', $old, 'NULL') . ' LIMIT ? OFFSET ?', [PlayerPages::PER_PAGE, ($page - 1) * PlayerPages::PER_PAGE]), 'user_id'));
        $out['old'][$k] = ['ids' => $ids, 'count' => $w === '' ? $count($all) : number_format($total) . ' of ' . $count($all), 'visit' => (int) $db->value("SELECT COUNT(*) {$from} WHERE p.home_at IS NOT NULL") > 0];
    }
    $oldLevels = [];
    foreach ($db->rows("SELECT s.user_id, {$old} AS level FROM {$saves} s") as $r) {
        $oldLevels[(int) $r['user_id']] = $r['level'] === null ? null : (int) $r['level'];
    }

    // == Now: the page, signed out ==
    $caps = Capabilities::fromDb($db);
    $request = static fn (string $path, array $query = []): Request => new Request(Method::Get, $path, $query, [], [], '', true, 'groddle.test');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $index = static function (array $query) use ($request, $seams): string {
        $r = $request('/players/', $query);
        $s = $seams(0, $r);
        return (new PlayerPages($s, StaticRoot::fromSite($s)))->index($r)->body;
    };
    $bySlug = array_flip(Profiles::slugs($db));
    $drawn = static function (string $html) use ($bySlug): array {
        preg_match_all('#<li(?: class="hood-lot[^"]*")?><a (?:class="player-tile" )?href="/players/([^/"]+)/"#', $html, $m);
        return array_map(static fn (string $slug): int => (int) ($bySlug[$slug] ?? 0), $m[1]);
    };
    foreach ($cases as $k => $q) {
        $html = $index($q);
        $out['new'][$k] = [
            'ids' => $drawn($html),
            'count' => preg_match('#<p class="players-count">(.*?)</p>#', $html, $m) ? $m[1] : null,
            'visit' => str_contains($html, 'class="players-visit"'),
        ];
        if ($k === 'newest') {
            // The first view filled every save stored before the column.
            $out['empty after first view'] = (int) $db->value("SELECT COUNT(*) FROM {$saves} WHERE level IS NULL");
        }
    }
    $stored = [];
    foreach ($db->rows("SELECT user_id, level FROM {$saves}") as $r) {
        $stored[(int) $r['user_id']] = (int) $r['level'];
    }
    $out['stored vs old'] = array_values(array_filter(array_keys($stored), static fn (int $id): bool => $stored[$id] !== ($oldLevels[$id] ?? 0)));
    $out['second fill'] = MultiplayerSave::fillLevels($db);

    // == The page reads the column, not the JSON ==
    $high = 1101;  // level 8 in its JSON: stored as 2, it drops off the list
    $low = 0;      // a level under 5 in its JSON: stored as 40, it heads the Level sort
    foreach ($oldLevels as $id => $lv) {
        if ($lv !== null && $lv < Profiles::LISTED_LEVEL && $id !== 1105) {
            $low = $id;
            break;
        }
    }
    $db->execute("UPDATE {$saves} SET level = 2 WHERE user_id = ?", [$high]);
    $db->execute("UPDATE {$saves} SET level = 40 WHERE user_id = ?", [$low]);
    $first = $drawn($index(['sort' => 'level']));
    $out['column read'] = ['json high' => $oldLevels[$high], 'json low' => $oldLevels[$low], 'high listed' => in_array($high, $first, true), 'low first' => ($first[0] ?? null) === $low];
    $db->execute("UPDATE {$saves} SET level = ? WHERE user_id = ?", [$stored[$high], $high]);
    $db->execute("UPDATE {$saves} SET level = ? WHERE user_id = ?", [$stored[$low], $low]);

    // == The fallback for a row whose column is empty ==
    $db->execute("UPDATE {$saves} SET level = NULL WHERE user_id = ?", [$high]);
    $out['fallback'] = [(int) $db->value('SELECT ' . Profiles::storedLevelSql('s') . " FROM {$saves} s WHERE s.user_id = ?", [$high]), $oldLevels[$high]];
    $db->execute("UPDATE {$saves} SET level = ? WHERE user_id = ?", [$stored[$high], $high]);

    // == The save route stores the level with every write ==
    $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [WRITER_ID, 'player-writer', '$P$none', 'w@groddle.test', $at($now), 'player-writer']);
    $put = static function (int $version, int $level) use ($seams): array {
        $body = ['version' => $version, 'data' => ['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => (string) json_encode(['player' => ['level' => $level, 'currants' => 0]])]]];
        $r = new Request(Method::Put, '/groddle/v1/save', [], [], [], (string) json_encode($body), true, 'groddle.test');
        try {
            return json_decode((new MultiplayerSave($seams(WRITER_ID, $r)))->write($r)->body, true);
        } catch (RestError $e) {
            return ['error' => $e->errorCode];
        }
    };
    $levelOf = static fn (): mixed => $db->value("SELECT level FROM {$saves} WHERE user_id = ?", [WRITER_ID]);
    $a = $put(0, 6);
    $out['route'] = ['first' => [$a['version'] ?? $a, $levelOf()]];
    $b = $put((int) ($a['version'] ?? 0), 7);
    $out['route']['second'] = [$b['version'] ?? $b, $levelOf()];
    $out['levelOf'] = [
        MultiplayerSave::levelOf([]),
        MultiplayerSave::levelOf(['playerState' => '{"player":{"level":12}}']),
        MultiplayerSave::levelOf(['playerState' => '{"player":{}}']),
        MultiplayerSave::levelOf(['playerState' => 'not json']),
        MultiplayerSave::levelOf(['playerState' => '{"player":{"level":2000}}']),
    ];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n";
