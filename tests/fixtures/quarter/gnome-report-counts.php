<?php

/**
 * Gnome reports beside player reports (tests/gnome-report-counts.test.js), on a throwaway database.
 * Ada (7) hides her name on a door, Cy (9) shows his; Bo (8) and Di (10) report.
 */

declare(strict_types=1);
[, $engine, $extension, $public, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('t', 48));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    if (str_starts_with($class, 'Groddle\\Minn\\') && is_file($file = $extension . '/src/' . substr($class, 13) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
use Groddle\Minn\{Buddies, Characters, Logins, MultiplayerSave, PlayerReports, Quarter, AdminConsole, TicketStore};
use Minn\Auth\Capabilities;
use Minn\Content\{Reader, Site};
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\{Method, Request};
use Minn\RestError;
use Minn\Runtime\DbDelta;
const ST = 'GQF0100000001';
$name = 'test_groddle_gnome_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE {$name}");
$out = [];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $conn->query("CREATE TABLE wp_options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name))");
    $conn->query('CREATE TABLE wp_usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id))');
    $conn->query("CREATE TABLE wp_users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID))");
    $db = new Db($conn, 'wp_');
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements['wp_' . $tn] = 'CREATE TABLE IF NOT EXISTS wp_' . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $now = gmdate('Y-m-d H:i:s');
    $save = static function (int $id, array $placed) use ($db, $now): void {
        $state = ['inventory' => (object) [], 'player' => ['currants' => 0, 'level' => 30], 'systems' => ['home' => ['owned' => true, 'style' => 'meadow'], 'features' => ['homes' => (object) [], 'garden-gnome' => ['placed' => $placed]]]];
        $db->execute('REPLACE INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $now]);
    };
    foreach ([7 => 'Zz Ada', 8 => 'Zz Bo', 9 => 'Zz Cy', 10 => 'Zz Di', 11 => 'Zz Eve'] as $id => $char) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?)', [$id, "player-{$id}", "p{$id}@groddle.test", $now, "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, 'wp_capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $now]);
        $save($id, []);
    }
    $gnome = static fn (int $lot, int $x, array $more = []): array => $more + ['id' => 'g' . $lot, 'place' => 'door:' . ST . ':' . $lot, 'x' => $x, 'y' => 369, 'facingLeft' => false, 'phrases' => ['Shoes off, stories on. Welcome!', 'shit']];
    $say = static fn (string $w): array => ['phrases' => [$w]];
    [$one, $two] = [303, 304];
    $xs = [303 => 965, 304 => 1210];
    $save(7, [$gnome($one, $xs[$one], $say('Welcome one'))]);
    $save(9, [$gnome($two, $xs[$two], $say('Welcome two'))]);
    $t = $db->table(Quarter::TABLE);
    $hold = static function (int $lot, int $id, int $show) use ($db, $t, $now): void {
        $db->execute("REPLACE INTO {$t} (street, lot, user_id, kind, claimed_at, paid, show_name, room) VALUES (?, ?, ?, 'apartment', ?, 1000, ?, ?)", [ST, $lot, $id, $now, $show, $lot % 100]);
    };
    $hold($one, 7, 0);
    $hold($two, 9, 1);
    $caps = Capabilities::fromDb($db);
    $call = static function (int $as, string $path, array $body, Closure $work) use ($db, $site, $caps): array {
        // The tickets' own limit (three in ten minutes, whatever they are about) is not what is tested here.
        $db->execute('UPDATE ' . $db->table(TicketStore::TABLE) . " SET created_at = '2026-01-01 00:00:00'");
        $r = new Request(Method::Post, $path, [], ['content-type' => 'application/json'], [], (string) json_encode($body), true, 'groddle.test');
        try {
            $res = $work(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', "token-{$as}")), $r);
            return ['http' => $res->status] + (array) json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode, 'text' => $e->getMessage()];
        }
    };
    $gnomeReport = static fn (int $as, int $lot): array => $call($as, '/groddle/v1/quarter/gnome/report', ['street' => ST, 'lot' => $lot], static fn (Seams $s, Request $r) => (new Quarter($s))->gnomeReport($r));
    $report = static fn (int $as, int $who): array => $call($as, "/groddle/v1/players/{$who}/report", ['note' => 'x'], static fn (Seams $s, Request $r) => (new PlayerReports($s))->report($r, (string) $who));
    // Bo at Ada's hidden door, then at Ada; Cy's shown door.
    $out['gnome'] = $gnomeReport(8, $one);
    $out['playerAfterGnome'] = $report(8, 7);
    $out['bystanderAfterGnome'] = $report(8, 10);
    $out['playerAgain'] = $report(8, 7);
    $out['gnomeAgain'] = $gnomeReport(8, $one);
    $out['gnomeShown'] = $gnomeReport(8, $two);
    // The door goes to someone else, whose gnome says the same; then it says something new.
    $hold($one, 11, 0);
    $save(11, [$gnome($one, $xs[$one], $say('Welcome one'))]);
    $out['soldSameWords'] = $gnomeReport(8, $one);
    $save(11, [$gnome($one, $xs[$one], $say('Something new'))]);
    $out['newWords'] = $gnomeReport(8, $one);
    // Di reports the player first, then the gnome.
    $hold($one, 7, 0);
    $report(10, 7);
    $out['gnomeAfterPlayer'] = $gnomeReport(10, $one);
    // Five gnomes in a day for Bo (three so far), then a player.
    foreach (['Third words', 'Fourth words'] as $w) {
        $save(7, [$gnome($one, $xs[$one], $say($w))]);
        $gnomeReport(8, $one);
    }
    $save(7, [$gnome($one, $xs[$one], $say('Sixth words'))]);
    $out['sixthGnome'] = $gnomeReport(8, $one);
    $out['playerWithGnomesFull'] = $report(8, 9);
    // Five players in a day for Ada, then a gnome.
    foreach ([12 => 'Zz Fay', 13 => 'Zz Gus', 14 => 'Zz Hal'] as $id => $char) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?)', [$id, "player-{$id}", "p{$id}@groddle.test", $now, "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $now]);
    }
    foreach ([8, 9, 10, 12, 13] as $who) {
        $last = $report(7, $who);
    }
    $out['fifthPlayer'] = $last;
    $out['sixthPlayer'] = $report(7, 14);
    $out['gnomeWithPlayersFull'] = $gnomeReport(7, $two);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS {$name}");
    $out['dropped'] = true;
}
echo json_encode($out);
