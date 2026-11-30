<?php
/**
 * The players who claimed an apartment before v0.86.0 keep their house (tests/apartment-holders-keep-home.test.js).
 * Makes a throwaway MariaDB database whose groddle_quarter_lots is live's table from before (site v0.62:
 * one row per player, no paid or kind, UNIQUE KEY user_id) holding four apartments on the Gregarious and
 * Sabudana floors, each player's multiplayer save the lived-in save the test built (a house with its
 * furniture, storage, yard, garden and Tower). Then the release as Minn applies it (minn.json by DbDelta,
 * columns and keys only ever added) and Quarter::migrate(), then what the site does with those players:
 * the block route on an apartment floor, the furniture the ledger counts in the save as it was and as the
 * game wrote it after a visit to the new apartment, and a signed give-up as the realtime server posts it.
 * Prints JSON; the database (test_groddle_aptkeep_<hex>) is dropped at the end. Players are made up.
 *
 *   php tests/fixtures/quarter/apartment-holders-keep-home.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass> <saves.json>
 *
 * saves.json: {"before": <playerState object>, "after": <playerState object>}.
 */

declare(strict_types=1);

[, $engine, $extension, $public, $host, $user, $pass, $savesFile] = $argv;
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

use Groddle\Minn\Characters;
use Groddle\Minn\Economy;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerMath;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Quarter;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
/** The table as live has it before this release (site v0.62, land-v062 ec2efe7 minn.json). */
const LIVE_LOTS = ['street varchar(20) NOT NULL', 'lot int(11) NOT NULL', 'user_id bigint(20) unsigned NOT NULL', 'claimed_at datetime NOT NULL', "look varchar(8) NOT NULL DEFAULT ''", 'show_name tinyint(1) NOT NULL DEFAULT 1', "lot_name varchar(32) NOT NULL DEFAULT ''", 'PRIMARY KEY  (street,lot)', 'UNIQUE KEY user_id (user_id)'];
/** Four apartments claimed before prices, as live holds them (one per player, nothing paid). */
const ROWS = [[955, 'GDOBRLULU2V24DS', 110], [956, 'GDOBRNDMU2V2Q34', 240], [957, 'GNV6EBBIS2V2JB8', 120], [958, 'GNV6EEAJS2V26B2', 410]];

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$saves = json_decode((string) file_get_contents($savesFile), true);
$entriesOf = static fn (array $state): array => ['playerState' => json_encode($state)];
$name = 'test_groddle_aptkeep_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'groddle_quarter_lots (' . implode(', ', LIVE_LOTS) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $t = $db->table(Quarter::TABLE);
    foreach (ROWS as [$id, $street, $lot]) {
        $db->execute("INSERT INTO {$t} (street, lot, user_id, claimed_at) VALUES (?, ?, ?, ?)", [$street, $lot, $id, $at($now - 86400)]);
    }

    // —— The release: Minn applies the changed minn.json (adds only), then migrate() ——
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    // Each player: an account, a character and the lived-in save (written before the release, so before migrate).
    $saveRow = static fn (array $state): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $entriesOf($state)]);
    foreach (array_column(ROWS, 0) as $id) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, "Zz K{$id}", "zz k{$id}", $at($now - 86400)]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveRow($saves['before']), $at($now)]);
    }
    $savesNow = static fn (): array => $db->rows('SELECT user_id, data, version FROM ' . $db->table(MultiplayerSave::TABLE) . ' ORDER BY user_id');
    $savedBefore = $savesNow();
    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $quarter = static fn (int $as = 0): Quarter => new Quarter($seams($as, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test')));
    $quarter()->migrate();
    $out['migrated'] = [
        'rows' => array_map(static fn (array $r): array => [(int) $r['user_id'], (string) $r['street'], (int) $r['lot'], (string) $r['kind'], (int) $r['paid']], $db->rows("SELECT user_id, street, lot, kind, paid FROM {$t} ORDER BY user_id")),
        'savesUntouched' => $savesNow() === $savedBefore,
        'option' => $site->option(Quarter::MIGRATED),
    ];

    // —— The block route on 956's floor: their apartment, paid nothing ——
    $g = new Request(Method::Get, '/groddle/v1/quarter/GDOBRNDMU2V2Q34', [], [], [], '', true, 'groddle.test');
    $b = json_decode((new Quarter($seams(956, $g)))->block($g, 'GDOBRNDMU2V2Q34')->body, true);
    $out['block'] = ['mine' => $b['mine'] ?? null, 'held' => $b['held'] ?? null, 'owner' => array_values(array_filter($b['lots'] ?? [], static fn ($l) => (int) ($l['lot'] ?? 0) === 240))[0]['owner']['id'] ?? null];
    $out['homeStreetArm'] = Quarter::held($db, 956);

    // —— What the ledger counts in the save: as it was, and as the game wrote it after the apartment visit ——
    $eco = Economy::shared();
    $out['holdings'] = ['before' => LedgerMath::holdings($entriesOf($saves['before']), $eco), 'after' => LedgerMath::holdings($entriesOf($saves['after']), $eco)];

    // —— Giving the apartment up, as the realtime server posts it: nothing comes back, the save is not touched ——
    $ledger = new Ledger($db, $eco, Ledger::RATE, Ledger::CAPACITY);
    $purse = static fn (int $id): ?int => ($p = $ledger->peek($id)) === null ? null : (int) ($p['currants'] ?? 0);
    $trades = static fn (int $id): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table('groddle_trades') . ' WHERE a_id = ? OR b_id = ?', [$id, $id]);
    $out['purseBefore'] = $purse(956);
    $json = (string) json_encode(['op' => 'quarter-' . str_pad('a1', 16, '0', STR_PAD_LEFT), 'id' => 956, 'street' => 'GDOBRNDMU2V2Q34', 'lot' => 240]);
    $sig = ServiceCall::sign('POST', Quarter::RELEASE, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
    $r = new Request(Method::Post, Quarter::RELEASE, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
    $res = (new Quarter($seams(0, $r)))->releaseRoute($r);
    $a = json_decode($res->body, true);
    unset($a['lots']);
    $out['release'] = ['http' => $res->status] + $a;
    $out['purseAfter'] = $purse(956);
    $out['trades956'] = $trades(956);
    $out['row956'] = $db->row("SELECT kind FROM {$t} WHERE user_id = 956");
    $out['savesUntouchedByRelease'] = $savesNow() === $savedBefore;
    $out['othersKept'] = array_map(static fn (array $r): array => [(int) $r['user_id'], (string) $r['kind'], (int) $r['paid']], $db->rows("SELECT user_id, kind, paid FROM {$t} ORDER BY user_id"));
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
