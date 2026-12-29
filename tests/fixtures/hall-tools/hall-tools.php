<?php
/**
 * I915: unused tools in a group hall's shop boxes (the site's src/HallSocial.php stock, buy, give, take) on a
 * throwaway MariaDB database (test_groddle_halltool_<hex>), made from the site's minn.json and dropped at the end.
 * Prints what happened as JSON (tests/hall-tools-i915.test.js). The players are made up.
 *
 *   php hall-tools.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 *   php hall-tools.php ... <database> <buyer> <group> <box>     one of two buyers at once
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_HALL_FEATURES', true);
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\Economy;
use Groddle\Minn\Groups;
use Groddle\Minn\HallSocial;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerHall;
use Groddle\Minn\LedgerStarter;
use Minn\Db;

const PREFIX = 'wp_';
const ADA = 930;
const DI = 933;
const ED = 934;

$connect = static function (?string $name = null) use ($host, $user, $pass): mysqli {
    $m = new mysqli($host, $user, $pass, $name ?? '');
    $m->set_charset('utf8mb4');
    $m->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    return $m;
};
$op = static fn (string $p): string => $p . '-' . bin2hex(random_bytes(8));

if (isset($argv[6])) {
    $db = new Db($connect($argv[6]), PREFIX);
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    echo json_encode(Ledger::atomically($db, static fn () => HallSocial::buy($db, $ledger, Economy::shared(), $op('hsdb'), (int) $argv[7], (int) $argv[8], (int) $argv[9], 1, 300, time())));
    exit;
}

$name = 'test_groddle_halltool_' . bin2hex(random_bytes(4));
$root = $connect();
$root->query("CREATE DATABASE `{$name}`");
$out = [];
try {
    $conn = $connect($name);
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $now = time();
    $at = gmdate('Y-m-d H:i:s', $now - 5000);
    $saves = $db->table('groddle_mp_saves');
    $write = static function (int $id, array $inv, array $condition, int $currants) use ($db, $saves, $at): void {
        $state = ['inventory' => (object) $inv, 'player' => ['currants' => $currants], 'systems' => ['tools' => ['condition' => (object) $condition], 'features' => (object) []]];
        $save = json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
        $db->execute("INSERT INTO {$saves} (user_id, data, version, updated_at) VALUES (?, ?, 1, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)", [$id, $save, $at]);
    };
    $inv = ['class_axe' => 4, 'pick' => 1, 'hatchet' => 1, 'hoe' => 1, 'firefly_jar' => 1, 'emotional_bear' => 1, 'still' => 1, 'random_kindness' => 1, 'potion_chris' => 1, 'potion_rook_balm' => 2, 'potion_tree_poison' => 1, 'apple' => 3];
    $condition = [
        'class_axe' => ['copies' => [300, 40, 300, 0], 'remaining' => 300, 'broken' => false],
        'pick' => ['remaining' => 60, 'broken' => false], // an older save's one value
        'hatchet' => ['copies' => [20], 'remaining' => 20, 'broken' => false],
        'potion_rook_balm' => ['copies' => [2, 5], 'remaining' => 2, 'broken' => false],
        'firefly_jar' => ['copies' => [7], 'remaining' => 7, 'broken' => false],
    ];
    $write(ADA, $inv, $condition, 0);
    $write(DI, ['class_axe' => 1], ['class_axe' => ['copies' => [12], 'remaining' => 12, 'broken' => false]], 5000);
    $write(ED, [], [], 5000);
    foreach ([ADA => 'Zz Ada', DI => 'Zz Di', ED => 'Zz Ed'] as $id => $who) {
        $db->execute('INSERT INTO ' . $db->table(\Groddle\Minn\Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $who, strtolower($who), $at]);
    }
    $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (name, name_key, description, mode, created_by, created_at) VALUES ('Sunday Club', 'sunday club', '', 'public', ?, ?)", [ADA, $at]);
    $gid = $db->insertId();
    $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . " (group_id, user_id, role, joined_at) VALUES (?, ?, 'admin', ?)", [$gid, ADA, $at]);
    $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES ('job-g-692-1', '692', ?, ?, 200, 'built', ?, ?)", [$gid, ADA, $at, $at]);

    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $stock = static function (int $uid, string $class, int $n, ?string $id = null) use ($db, $ledger, $gid, $op, $now): array {
        return Ledger::atomically($db, static fn () => HallSocial::stock($db, $ledger, Economy::shared(), LedgerStarter::table(), $id ?? $op('hb'), $gid, ADA, $uid, $class, $n, $now));
    };
    $goods = static fn (string $id): array => $db->row('SELECT a_gave, b_gave FROM ' . $db->table(Ledger::TRADES) . ' WHERE trade_id = ?', [$id]) ?? [];
    // What a player's save holds once it has taken in every move (a closed game's next load).
    $loaded = static function (int $id) use ($db, $ledger, $saves, $now): array {
        $save = json_decode((string) $db->value("SELECT data FROM {$saves} WHERE user_id = ?", [$id]), true);
        $entries = Ledger::atomically($db, static fn () => $ledger->catchUp($id, $save['entries'], $now))['entries'];
        $db->execute("UPDATE {$saves} SET data = ? WHERE user_id = ?", [json_encode(['entries' => $entries] + $save), $id]);
        $s = json_decode($entries['playerState'], true);
        return ['n' => $s['inventory']['class_axe'] ?? 0, 'copies' => $s['systems']['tools']['condition']['class_axe']['copies'] ?? []];
    };
    $box = static fn (int $uid): array => HallSocial::boxes($db, $gid, ADA)[$uid - 1];
    $price = static fn (int $uid, int $p, int $free = 0) => Ledger::atomically($db, static fn () => HallSocial::price($db, $gid, ADA, $uid, $p, $now, $free));

    foreach (['worn' => ['pick', 1], 'jar' => ['firefly_jar', 1], 'bear' => ['emotional_bear', 1], 'still' => ['still', 1], 'kindness' => ['random_kindness', 1], 'doorDrink' => ['potion_chris', 1], 'tooMany' => ['class_axe', 3], 'emptiedBottle' => ['potion_rook_balm', 2]] as $k => [$c, $n]) {
        $out['refused'][$k] = $stock(1, $c, $n);
    }
    $out['afterRefusals'] = $ledger->peek(ADA)['items'];
    // Red-team 1a: a tool stored only in a home cabinet (0 in pack, 1 in ledger) cannot be stocked and laundered to full.
    Ledger::atomically($db, static function () use ($db, $ledger, $now): void {
        $l = $ledger->lock(ADA, $now);
        \Groddle\Minn\LedgerBoxes::move($db, ADA, $l['currants'], ['fancy_pick' => 1] + $l['items'], $l['items'], $now);
    });
    $out['cabinetOnlyTool'] = $stock(4, 'fancy_pick', 1);
    // Red-team 1b: a LedgerUse partial charge not yet flushed to MultiplayerSave blocks stocking as full.
    $db->execute('INSERT INTO ' . $db->table(Ledger::CREDITED) . " (user_id, kind, ref, n, at) VALUES (?, 'uses', 'potion_tree_poison', 2, ?)", [ADA, $at]);
    $out['ledgerUsePartial'] = $stock(4, 'potion_tree_poison', 1);
    // One worn hatchet in the pack and another in a cabinet at home, which the ledger counts and the pack does not.
    Ledger::atomically($db, static function () use ($db, $ledger, $now): void {
        $l = $ledger->lock(ADA, $now);
        \Groddle\Minn\LedgerBoxes::move($db, ADA, $l['currants'], ['hatchet' => 2] + $l['items'], $l['items'], $now);
    });
    $out['oneAtHome'] = $stock(4, 'hatchet', 1) + ['held' => $ledger->peek(ADA)['items']->hatchet ?? 0];
    $out['neverSaved'] = $stock(4, 'hoe', 1); // no wear in the save: as it was made
    $id = $op('hb');
    $out['stock'] = $stock(1, 'class_axe', 2, $id);
    $out['stockGoods'] = $goods($id);
    $out['stockAgain'] = $stock(1, 'class_axe', 2, $id);
    $out['onlyWornLeft'] = $stock(1, 'class_axe', 1); // the save has not taken in the first two yet
    $out['balm'] = $stock(2, 'potion_rook_balm', 1);
    $out['adaLoaded'] = $loaded(ADA);
    $price(1, 300);
    $out['priced'] = $box(1);

    // One goes back to its stocker, new; then two buyers reach for the last one at the same moment.
    $out['take'] = Ledger::atomically($db, static fn () => HallSocial::take($db, $ledger, $op('hb'), $gid, ADA, 1, 1, $now));
    $out['adaTookBack'] = $loaded(ADA);
    $procs = [];
    foreach ([DI, ED] as $who) {
        $procs[$who] = proc_open([PHP_BINARY, ...array_filter(explode(' ', (string) getenv('HALL_TOOLS_PHP_ARGS'))), __FILE__, $engine, $extension, $host, $user, $pass, $name, (string) $who, (string) $gid, '1'], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes[$who]);
    }
    foreach ($procs as $who => $p) {
        $text = stream_get_contents($pipes[$who][1]);
        $out['race'][$who] = json_decode($text, true) ?? $text . stream_get_contents($pipes[$who][2]);
        proc_close($p);
    }
    $out['raceItems'] = [DI => $ledger->peek(DI), ED => $ledger->peek(ED), ADA => $ledger->peek(ADA)];
    $out['diLoaded'] = $loaded(DI);
    $out['edLoaded'] = $loaded(ED);
    $out['emptied'] = $box(1);

    // The free box: the hoe, given away.
    $price(4, 0, 1);
    $out['free'] = Ledger::atomically($db, static fn () => HallSocial::give($db, $ledger, Economy::shared(), $op('hsdb'), DI, $gid, 4, 1, $now));
} catch (Throwable $e) {
    $out['error'] = $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE `{$name}`");
}
echo json_encode($out);
