<?php
/**
 * #1055: a Storage Display Box of copies with their own words (named Cubimals, a note), against a
 * throwaway MariaDB database (groddle-afternoon-site src/LedgerBoxes.php): what a visitor is shown
 * (cleaned words and keys), a buy refused for a stale key, a buy of exactly the copies shown (the
 * trade, the answer and the op keep their words), the buyer's and the owner's catch-up, and the race
 * of a sale and a take-back (the sold copy taken back to the pack is not for sale again, and the
 * owner's catch-up takes that very copy out of the pack). Printed as JSON for
 * tests/display-box-words-1055.test.js; the database (test_groddle_sdbw_<hex>) is dropped at the end.
 *
 *   php tests/fixtures/home-storage/words-box.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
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

use Groddle\Minn\Economy;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerBoxes;
use Groddle\Minn\LedgerMath;
use Groddle\Minn\Neighbours;
use Minn\Db;

const PREFIX = 'wp_';
const OWNER = 7;
const BUYER = 9;

$name = 'test_groddle_sdbw_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach (['groddle_ledger', 'groddle_ledger_items', 'groddle_trades', 'groddle_ledger_log', 'groddle_mp_saves', 'groddle_ignores', 'groddle_house_keys', 'groddle_furniture_sales', 'groddle_home_boxes', 'groddle_home_box_ops', 'groddle_ledger_credited', 'groddle_ledger_outcomes', 'groddle_players', 'groddle_drops', 'groddle_board_notes'] as $t) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . 'users (ID bigint(20) unsigned NOT NULL, user_login varchar(60) NOT NULL, display_name varchar(250) NOT NULL, PRIMARY KEY (ID))');
    $conn->query('INSERT INTO ' . PREFIX . "users (ID, user_login, display_name) VALUES (7, 'player-7', 'Ada')");
    $db = new Db($conn, PREFIX);
    $now = time();
    $house = static fn (array $placed, int $currants = 0): array => [
        'inventory' => (object) [],
        'player' => ['currants' => $currants],
        'systems' => ['home' => ['owned' => true], 'features' => ['homes' => ['decor' => ['placed' => $placed, 'storage' => (object) []]]]],
    ];
    $entriesOf = static fn (array $state): array => ['playerState' => (string) json_encode($state)];
    $saveOf = static fn (array $state): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $entriesOf($state)]);
    $rufus = 'Rufus';
    $bo = ['name' => 'Bo', 'level' => 3, 'xp' => 9];
    $note = ['id' => 'n1', 'title' => 'Garden plan', 'body' => 'Beans by the gate, then peas.'];
    // Three Chick Cubimals in the box, in the order they went in: Rufus, Bo (battle level 3), one unnamed.
    $owner = $house([
        ['id' => 4, 'classTsid' => 'bag_furniture_sdb', 'x' => 600, 'y' => 500, 'display' => ['classTsid' => 'npc_cubimal_chick', 'count' => 3, 'tags' => [$rufus, $bo, null]]],
        ['id' => 6, 'classTsid' => 'bag_furniture_sdb', 'x' => 700, 'y' => 500, 'display' => ['classTsid' => 'note', 'count' => 1, 'tags' => [$note]]],
    ]);
    $owner['inventory'] = (object) ['npc_cubimal_chick' => 0];
    $buyer = $house([], 5000);
    $setSave = static function (int $id, array $state) use ($db, $saveOf): void {
        $db->execute('DELETE FROM ' . $db->table('groddle_mp_saves') . ' WHERE user_id = ?', [$id]);
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveOf($state), gmdate('Y-m-d H:i:s')]);
    };
    $setSave(OWNER, $owner);
    $setSave(BUYER, $buyer);
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    $run(function () use ($ledger, $now): void {
        foreach ([OWNER, BUYER] as $id) {
            $ledger->lock($id, $now);
        }
    });
    LedgerBoxes::setPrice($db, OWNER, 4, 25, $now);
    LedgerBoxes::setPrice($db, OWNER, 6, 3, $now);
    $shownNow = static fn (): array => LedgerBoxes::shown($db, OWNER, Neighbours::state($db, OWNER));
    $byUid = static fn (array $list, int $uid): ?array => array_values(array_filter($list, static fn ($b) => $b['uid'] === $uid))[0] ?? null;
    $out['shown'] = $shownNow();
    $keys = $byUid($out['shown'], 4)['keys'] ?? [];
    $out['visitorDecor'] = Neighbours::withoutCabinets(json_decode((string) json_encode($owner['systems']['features']['homes']['decor']), false));

    // A key the box no longer starts with (another order, or a made-up one): refused, nothing moves.
    $out['staleKey'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), BUYER, OWNER, 4, 2, 25, $now, null, $keys[0] ?? ''));
    $out['opsAfterStale'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(LedgerBoxes::OPS));

    // The first one the store showed (Rufus): exactly that one, words and all.
    $op = 'sdb-' . bin2hex(random_bytes(8));
    $out['bought'] = $run(fn () => LedgerBoxes::buy($db, $ledger, $op, BUYER, OWNER, 4, 1, 25, $now, null, $keys[0] ?? ''));
    $out['again'] = $run(fn () => LedgerBoxes::buy($db, $ledger, $op, BUYER, OWNER, 4, 1, 25, $now, null, $keys[0] ?? ''));
    $trades = $db->table(Ledger::TRADES);
    $out['buyerTrade'] = json_decode((string) $db->value("SELECT b_gave FROM {$trades} WHERE trade_id = ?", [$op]), true);
    $out['opTags'] = json_decode((string) $db->value('SELECT tags FROM ' . $db->table(LedgerBoxes::OPS) . ' WHERE op = ?', [$op]), true);
    $out['mine'] = LedgerBoxes::mine($db, OWNER)['ops'] ?? null;

    // The race: before the owner's save applied the sale, they took Rufus back to the pack (the save the
    // site holds now has Bo and the unnamed one in the box, Rufus in the pack beside Zed).
    $raced = $owner;
    $raced['systems']['features']['homes']['decor']['placed'][0]['display'] = ['classTsid' => 'npc_cubimal_chick', 'count' => 2, 'tags' => [$bo, null]];
    $raced['inventory'] = (object) ['npc_cubimal_chick' => 2];
    $raced['systems']['tools'] = ['condition' => ['npc_cubimal_chick' => ['uses' => 0, 'repairs' => 0, 'copies' => [null, null], 'tags' => ['Zed', $rufus]]]];
    $setSave(OWNER, $raced);
    $out['shownRaced'] = $byUid($shownNow(), 4);

    // A save that missed its side: the buyer's Cubimal comes named; the owner's Rufus leaves the pack, not Zed.
    $buyerEntries = LedgerBoxes::catchUpBuyer($db, $entriesOf($buyer), BUYER, ['trade' => $op, 'gave' => ['items' => [], 'currants' => 25], 'got' => ['items' => ['npc_cubimal_chick' => 1], 'currants' => 0]]);
    $bs = json_decode($buyerEntries['playerState'], true);
    $out['buyerSave'] = ['n' => $bs['inventory']['npc_cubimal_chick'] ?? 0, 'tags' => $bs['systems']['tools']['condition']['npc_cubimal_chick']['tags'] ?? null];
    $ownerEntries = LedgerBoxes::catchUp($db, $entriesOf($raced), OWNER, ['trade' => $op . '-o', 'gave' => ['items' => ['npc_cubimal_chick' => 1], 'currants' => 0], 'got' => ['items' => [], 'currants' => 0]]);
    $os = json_decode($ownerEntries['playerState'], true);
    $out['racedOwner'] = ['box' => $os['systems']['features']['homes']['decor']['placed'][0]['display'] ?? null, 'n' => $os['inventory']['npc_cubimal_chick'] ?? null,
        'tags' => $os['systems']['tools']['condition']['npc_cubimal_chick']['tags'] ?? null];
    // Without the race, the owner's box loses Rufus itself.
    $plainEntries = LedgerBoxes::catchUp($db, $entriesOf($owner), OWNER, ['trade' => $op . '-o', 'gave' => ['items' => ['npc_cubimal_chick' => 1], 'currants' => 0], 'got' => ['items' => [], 'currants' => 0]]);
    $ps = json_decode($plainEntries['playerState'], true);
    $out['plainOwner'] = $ps['systems']['features']['homes']['decor']['placed'][0]['display'] ?? null;

    // Bo, by the key of the box as it stands now (the raced save, the sale not yet applied).
    $raceKeys = $out['shownRaced']['keys'] ?? [];
    $out['boughtBo'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), BUYER, OWNER, 4, 1, 25, $now, null, $raceKeys[0] ?? ''));

    // The note: the store shows its title only; the buyer gets its words, the owner named as its writer.
    $noteKeys = $byUid($out['shown'], 6)['keys'] ?? [];
    $out['boughtNote'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), BUYER, OWNER, 6, 1, 3, $now, null, $noteKeys[0] ?? ''));

    // An older page names no key: it gets the box's first copy, and the answer says which.
    $setSave(OWNER, $owner);
    $out['noKey'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), BUYER, OWNER, 4, 1, 25, $now));
    $out['pure'] = [
        'withoutSold' => LedgerBoxes::withoutSold([['r' => null, 't' => 'A'], ['r' => null, 't' => null], ['r' => null, 't' => 'B']], ['B', null], 2),
        'keysStable' => LedgerBoxes::keys(['stock' => 2, 'points' => null, 'tags' => ['A', 'B']]) === LedgerBoxes::keys(['stock' => 2, 'points' => null, 'tags' => ['A', 'B']]),
        'keysDiffer' => LedgerBoxes::keys(['stock' => 2, 'points' => null, 'tags' => ['A', 'B']])[1] !== LedgerBoxes::keys(['stock' => 2, 'points' => null, 'tags' => ['B', 'A']])[1],
        'packNote' => LedgerBoxes::packNote(['initialTitle' => 'Street', 'title' => 'Mine', 'initialText' => 'a\\nb &amp; c', 'lastEditor' => 'player:12']),
    ];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
