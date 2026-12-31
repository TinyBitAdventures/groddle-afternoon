<?php
// Snowfall Quarter and its ice houses on a live site and on a development one (tests/winter-block.test.js), each asked by hand
// for everything the game could ask, against a throwaway database. The street's file is there on both: the worst a mistake could do.
declare(strict_types=1);
[, $engine, $extension, $public, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('a', 48));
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
use Groddle\Minn\HomeSwap;
use Groddle\Minn\HomesMap;
use Groddle\Minn\Ledger;
use Groddle\Minn\Economy;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Neighbours;
use Groddle\Minn\Profiles;
use Groddle\Minn\Quarter;
use Groddle\Minn\ServiceCall;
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
const SNOW = 'GQRSF1100BLOCK1';
const MEADOW = 'GQRMM1100BLOCK1';
const ADA = 7;
const BO = 8;
const CY = 9;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

/** One site at `$home`, asked everything. */
function ask(string $home, mysqli $root, array $argv, bool $opened = false): array
{
    [, , $extension, $public, $host, $user, $pass] = $argv;
    $name = 'test_groddle_snow_' . bin2hex(random_bytes(4));
    $root->query("CREATE DATABASE `{$name}`");
    try {
        $conn = connect($host, $user, $pass, $name);
        $db = new Db($conn, PREFIX);
        $site = new Site($db);
        $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $site->setOption('home', $home);
        $site->setOption('groddle_static_root', $public . ($opened ? '/opened' : '/waiting'));
        $statements = [];
        foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
            $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
        }
        (new DbDelta($db))->apply($statements, true);
        $t = $db->table(Quarter::TABLE);
        $now = time();
        $at = static fn (int $s): string => gmdate('Y-m-d H:i:s', $s);
        foreach ([ADA, BO, CY] as $id) {
            $state = ['inventory' => (object) [], 'player' => ['currants' => 200000, 'level' => 40], 'systems' => ['home' => ['owned' => true, 'style' => 'meadow', 'lotHouse' => ['lab' => true, 'picked' => true, 'sprite' => 'k03_igloo_01']], 'quests' => ['active' => (object) [], 'completed' => []], 'features' => ['homes' => (object) [], 'home-swap' => ['on' => true]]]];
            $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
            $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['administrator' => true])]);
            $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, "Zz P{$id}", "zz p{$id}", $at($now - 86400)]);
            $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
            $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
            Ledger::atomically($db, fn () => $ledger->lock($id, $now));
        }
        $caps = Capabilities::fromDb($db);
        $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
        $do = static function (callable $fn): array {
            try {
                $res = $fn();
                return ['http' => $res->status] + json_decode($res->body, true);
            } catch (RestError $e) {
                return ['http' => $e->status, 'code' => $e->errorCode];
            }
        };
        $signed = static function (string $route, string $fn, array $body) use ($seams, $do): array {
            $json = (string) json_encode($body + ['op' => 'quarter-' . bin2hex(random_bytes(8))]);
            $r = new Request(Method::Post, $route, [], [ServiceCall::HEADER => ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET)], [], $json, true, 'groddle.test');
            return $do(fn () => (new Quarter($seams(0, $r)))->{$fn}($r));
        };
        $post = static function (string $class, string $fn, int $as, array $body, Method $m = Method::Post) use ($seams, $do): array {
            $r = new Request($m, '/', [], [], [], (string) json_encode($body), true, 'groddle.test');
            return $do(fn () => (new $class($seams($as, $r)))->{$fn}($r));
        };
        $get = static fn (string $class, string $fn, int $as, string $arg): array => $do(fn () => (new $class($seams($as, $r = new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test'))))->{$fn}($r, $arg));
        $held = static fn (int $id): array => array_map(static fn (array $r): string => $r['street'] . '#' . $r['lot'], $db->rows("SELECT street, lot FROM {$t} WHERE user_id = ?", [$id]));
        $layout = static fn (string $art, string $style): array => ['key' => 'k' . bin2hex(random_bytes(4)), 'layout' => ['v' => 1, 'w' => 960, 'h' => 476, 'art' => [$art], 'draw' => [['a' => 0, 'x' => 0, 'y' => 0, 'w' => 200, 'h' => 200, 's' => 0]], 'spots' => [['k' => 'house', 's' => $style, 'b' => [0, 0, 200, 200]]]]];
        $sendLayout = static function (int $as, array $body) use ($post, $db): array {
            $db->execute('DELETE FROM ' . $db->table('groddle_profiles') . ' WHERE user_id = ?', [$as]); // no wait between two
            $a = $post(Profiles::class, 'homeLayout', $as, $body, Method::Put);
            return [$a['http'], $a['code'] ?? 'kept'];
        };
        $igloo = 'assets/decos/groddle/k03_igloo_01.webp';
        $plain = 'assets/decos/groddle/door_asset_house_small_03.webp';

        $get(Quarter::class, 'block', ADA, MEADOW); // makes the table of extra slots
        foreach ([ADA, BO, CY] as $id) {
            $db->execute('INSERT INTO ' . $db->table(Quarter::UNLOCKS) . ' (user_id, tier, slots, paid, op, unlocked_at) VALUES (?, 1, 1, 0, ?, ?)', [$id, "unlock-{$id}", $at($now)]);
        }
        $out = ['local' => HomesMap::isLocalSite($seams(0, new Request(Method::Get, '/', [], [], [], '', true, 'groddle.test')))];
        $a = $get(Quarter::class, 'block', ADA, SNOW);
        $out['see'] = [$a['http'], count($a['lots'] ?? [])];
        $a = $signed(Quarter::CLAIM, 'claimRoute', ['id' => ADA, 'street' => SNOW, 'lot' => 1118]);
        $out['buy'] = [$a['http'], $a['status'] ?? $a['code']];
        $out['boughtSnow'] = $held(ADA);
        $out['boughtAs'] = $db->rows("SELECT kind, room, home_house, tree_style FROM {$t} WHERE user_id = ?", [ADA]);
        $a = $signed(Quarter::CLAIM, 'claimRoute', ['id' => BO, 'street' => MEADOW, 'lot' => 1105]);
        $out['buyMeadow'] = [$a['http'], $a['status'] ?? $a['code']];
        $out['meadowAs'] = array_map(static fn (array $r): int => (int) $r['home_house'], $db->rows("SELECT home_house FROM {$t} WHERE user_id = ?", [BO]));
        $a = $signed(Quarter::MOVE, 'moveRoute', ['id' => BO, 'street' => SNOW, 'lot' => 1126, 'fromStreet' => MEADOW, 'fromLot' => 1105]);
        $out['move'] = [$a['http'], $a['status'] ?? $a['code'], $held(BO)];
        $db->execute("UPDATE {$t} SET street = ?, lot = 1105 WHERE user_id = ?", [MEADOW, BO]);
        // A row for the snowy lot already in the table, picked and all: as if one had slipped in.
        $db->execute("DELETE FROM {$t} WHERE user_id = ?", [ADA]);
        $db->execute("INSERT INTO {$t} (street, lot, user_id, kind, claimed_at, paid, room) VALUES (?, 1118, ?, 'model', ?, 4000, 1)", [SNOW, ADA, $at($now)]);
        $pick = static function (string $style) use ($post): array {
            $a = $post(Quarter::class, 'look', ADA, ['kind' => 'model', 'street' => SNOW, 'lot' => 1118, 'treeStyle' => $style]);
            return [$a['http'], $a['treeStyle'] ?? $a['code']];
        };
        $rooms = static fn (): array => array_column($get(Neighbours::class, 'home', ADA, (string) ADA)['rooms'] ?? [], 'style', 'at');
        $out['asBought'] = $rooms();
        $out['pick'] = $pick('cabin');
        $out['picked'] = $rooms();
        $a = $post(Quarter::class, 'look', ADA, ['kind' => 'model', 'street' => SNOW, 'lot' => 1118, 'showName' => false]);
        $out['signOnly'] = [$a['http'], $a['treeStyle'] ?? $a['code'] ?? ''];
        $out['seenPicked'] = array_column($get(Quarter::class, 'block', BO, SNOW)['lots'] ?? [], 'treeStyle', 'lot');
        $out['wrongPicks'] = [$pick('gf04'), $pick('door_asset_alakol_1'), $pick('meadow')];
        $out['pickOwn'] = $pick('igloo');
        $a = $post(Quarter::class, 'look', BO, ['kind' => 'lot', 'treeStyle' => 'cabin']);
        $out['meadowPick'] = [$a['http'], $a['code'] ?? 'ok'];
        $out['visitor'] = $get(Neighbours::class, 'home', BO, (string) ADA)['home']['lotHouse'] ?? null;
        $out['labVisitor'] = $get(Neighbours::class, 'home', BO, (string) CY)['home']['lotHouse'] ?? null;
        $a = $post(HomeSwap::class, 'offerRoute', BO, ['op' => 'hsw-' . bin2hex(random_bytes(8)), 'street' => MEADOW, 'lot' => 1105, 'toStreet' => SNOW, 'toLot' => 1118, 'mode' => 'keep', 'terms' => str_repeat('0', 16)]);
        $out['swap'] = [$a['http'], $a['code'] ?? 'ok'];
        $out['swapLook'] = array_map(static fn (array $p): array => array_column($p['modes'], 'why'), $post(HomeSwap::class, 'lookRoute', BO, ['street' => SNOW, 'lot' => 1118])['mine'] ?? []);
        $out['layout'] = [
            'holder' => $sendLayout(ADA, $layout($igloo, 'lot_meadow')),
            'byPicture' => $sendLayout(CY, $layout($igloo, 'lot_meadow')),
            'meadow' => $sendLayout(CY, $layout($plain, 'lot_meadow')),
        ];
        $out['places'] = str_contains((string) json_encode(HomesMap::placesAt($public . ($opened ? '/opened' : '/waiting'), $out['local'])), 'Snowfall');
        return $out;
    } finally {
        $root->query("DROP DATABASE IF EXISTS `{$name}`");
    }
}

$root = connect($host, $user, $pass);
echo json_encode([
    'live' => ask('https://groddleafternoon.com', $root, $argv),
    'development' => ask('https://groddle.localhost', $root, $argv),
    'opened' => ask('https://groddleafternoon.com', $root, $argv, true),
]);
