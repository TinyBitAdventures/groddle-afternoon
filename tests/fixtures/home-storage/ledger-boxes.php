<?php
/**
 * Runs the site repo's box and cabinet ledger (groddle-afternoon-site
 * src/LedgerBoxes.php, with Ledger, LedgerMath and the save it reads) against
 * a throwaway MariaDB database and prints what happened as JSON
 * (tests/home-storage-ledger.test.js). The database is made here
 * (test_groddle_boxes_<hex>, from the site's minn.json declarations) and
 * dropped at the end; nothing else is touched.
 *
 *   php tests/fixtures/home-storage/ledger-boxes.php <engine public/minn> <groddle-afternoon-site> run <host> <user> <pass>
 *   php ... child <host> <user> <pass> <db> <op> <buyer> <barrier file>   one buyer of the race
 */

declare(strict_types=1);

[, $engine, $extension, $mode] = $argv;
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
use Groddle\Minn\LedgerStarter;
use Minn\Db;

const PREFIX = 'wp_';
const OWNER = 7;
const BUYER = 9;
const RICH = 10;
const KEYHOLDER = 11;
const BLOCKED = 12;
const COLLECTOR = 13;
const SIPPER = 14;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function ledgerOf(Db $db): Ledger
{
    return new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
}

function op(string $prefix): string
{
    return $prefix . '-' . bin2hex(random_bytes(8));
}

if ($mode === 'child') {
    [, , , , $host, $user, $pass, $name, $op, $buyer, $barrier] = $argv;
    $db = new Db(connect($host, $user, $pass, $name), PREFIX);
    $until = microtime(true) + 10;
    while (!is_file($barrier) && microtime(true) < $until) {
        usleep(500);
    }
    try {
        $out = Ledger::atomically($db, fn () => LedgerBoxes::buy($db, ledgerOf($db), $op, (int) $buyer, OWNER, 6, 1, 5, time()));
    } catch (Throwable $e) {
        $out = ['status' => 'error', 'error' => get_class($e) . ': ' . $e->getMessage()];
    }
    echo json_encode($out);
    exit(0);
}

[, , , , $host, $user, $pass] = $argv;
$name = 'test_groddle_boxes_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach (['groddle_ledger', 'groddle_ledger_items', 'groddle_trades', 'groddle_ledger_log', 'groddle_mp_saves', 'groddle_ignores', 'groddle_house_keys', 'groddle_furniture_sales', 'groddle_home_boxes', 'groddle_home_box_ops', 'groddle_ledger_credited', 'groddle_ledger_outcomes', 'groddle_players'] as $t) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    // The owner's name, for "<Name> is blocking you." (inc_houses.js 452-457).
    $conn->query('CREATE TABLE ' . PREFIX . 'users (ID bigint(20) unsigned NOT NULL, user_login varchar(60) NOT NULL, display_name varchar(250) NOT NULL, PRIMARY KEY (ID))');
    $conn->query('INSERT INTO ' . PREFIX . "users (ID, user_login, display_name) VALUES (7, 'player-7', 'Ada')");
    $db = new Db($conn, PREFIX);
    $now = time();

    // —— The houses ——
    $saveOf = static function (array $state): string {
        return (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
    };
    $house = static fn (array $placed, int $currants = 0, array $inv = []): array => [
        'inventory' => (object) $inv,
        'player' => ['currants' => $currants],
        'systems' => ['home' => ['owned' => true], 'features' => ['homes' => ['decor' => ['placed' => $placed, 'storage' => (object) []]]]],
    ];
    $ownerPlaced = [
        ['id' => 4, 'classTsid' => 'bag_furniture_sdb', 'x' => 600, 'y' => 500, 'display' => ['classTsid' => 'apple', 'count' => 10]],
        ['id' => 5, 'classTsid' => 'bag_furniture_cabinet', 'x' => 300, 'y' => 620, 'contents' => [['classTsid' => 'apple', 'count' => 3], null, null]],
        ['id' => 6, 'classTsid' => 'bag_furniture_sdb', 'x' => 700, 'y' => 500, 'display' => ['classTsid' => 'plum', 'count' => 1]],
        ['id' => 8, 'classTsid' => 'furniture_chair', 'x' => 200, 'y' => 620],
    ];
    $saves = [OWNER => $house($ownerPlaced, 0, ['pick' => 1]), BUYER => $house([], 100), RICH => $house([], 1000), KEYHOLDER => $house([], 0, ['cherry' => 5, 'pick' => 1]), BLOCKED => $house([], 500)];
    foreach ($saves as $id => $state) {
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveOf($state), gmdate('Y-m-d H:i:s')]);
    }
    $db->execute('INSERT INTO ' . $db->table('groddle_house_keys') . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [OWNER, KEYHOLDER, gmdate('Y-m-d H:i:s')]);
    $db->execute('INSERT INTO ' . $db->table('groddle_ignores') . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [OWNER, BLOCKED, gmdate('Y-m-d H:i:s')]);
    // A key the owner gave before blocking them: the block still keeps them out of the cabinet.
    $db->execute('INSERT INTO ' . $db->table('groddle_house_keys') . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [OWNER, BLOCKED, gmdate('Y-m-d H:i:s')]);
    $ledger = ledgerOf($db);
    $peek = static function () use ($ledger): array {
        $o = [];
        foreach ([OWNER, BUYER, RICH, KEYHOLDER, BLOCKED] as $id) {
            $p = $ledger->peek($id);
            $o[$id] = $p === null ? null : ['currants' => $p['currants'], 'items' => (array) $p['items']];
        }
        return $o;
    };
    $count = static fn (string $t): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table($t));
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    // Seed every ledger from its save (a character from before the ledger is seeded once).
    $run(function () use ($ledger, $now): void {
        foreach ([OWNER, BUYER, RICH, KEYHOLDER, BLOCKED] as $id) {
            $ledger->lock($id, $now);
        }
    });
    $out['seeded'] = $peek();

    // —— The owner prices the box (set_selling_price) ——
    $refusal = static function (callable $fn): ?string {
        try {
            $fn();
            return null;
        } catch (Minn\RestError $e) {
            return $e->errorCode;
        }
    };
    $out['price'] = [
        'chair' => $refusal(fn () => $run(fn () => LedgerBoxes::setPrice($db, OWNER, 8, 12, $now))),
        'missing' => $refusal(fn () => $run(fn () => LedgerBoxes::setPrice($db, OWNER, 99, 12, $now))),
        'set' => $refusal(fn () => $run(fn () => LedgerBoxes::setPrice($db, OWNER, 4, 12, $now))),
        'plum' => $refusal(fn () => $run(fn () => LedgerBoxes::setPrice($db, OWNER, 6, 5, $now))),
    ];
    $out['shown'] = LedgerBoxes::shown($db, OWNER, Groddle\Minn\Neighbours::state($db, OWNER));

    // —— Buying ——
    $first = op('sdb');
    $out['buy'] = $run(fn () => LedgerBoxes::buy($db, $ledger, $first, BUYER, OWNER, 4, 5, 12, $now));
    $out['afterBuy'] = $peek();
    $tradesBefore = $count('groddle_trades');
    $out['again'] = $run(fn () => LedgerBoxes::buy($db, $ledger, $first, BUYER, OWNER, 4, 5, 12, $now));
    $out['againTrades'] = $count('groddle_trades') - $tradesBefore;
    $out['afterAgain'] = $peek();
    $out['someoneElsesOp'] = $run(fn () => LedgerBoxes::buy($db, $ledger, $first, RICH, OWNER, 4, 1, 12, $now));
    $out['overdraw'] = $run(fn () => LedgerBoxes::buy($db, $ledger, op('sdb'), BUYER, OWNER, 4, 5, 12, $now));
    $out['underpay'] = $run(fn () => LedgerBoxes::buy($db, $ledger, op('sdb'), BUYER, OWNER, 4, 1, 1, $now));
    $out['overpay'] = $run(fn () => LedgerBoxes::buy($db, $ledger, op('sdb'), BUYER, OWNER, 4, 1, 13, $now));
    $out['zero'] = $run(fn () => LedgerBoxes::buy($db, $ledger, op('sdb'), BUYER, OWNER, 4, 0, 12, $now));
    $out['blocked'] = $run(fn () => LedgerBoxes::buy($db, $ledger, op('sdb'), BLOCKED, OWNER, 4, 1, 12, $now));
    $out['own'] = $run(fn () => LedgerBoxes::buy($db, $ledger, op('sdb'), OWNER, OWNER, 4, 1, 12, $now));
    $out['afterRefusals'] = $peek();
    $out['moreThanStock'] = $run(fn () => LedgerBoxes::buy($db, $ledger, op('sdb'), RICH, OWNER, 4, 50, 12, $now));
    $out['soldOut'] = $run(fn () => LedgerBoxes::buy($db, $ledger, op('sdb'), RICH, OWNER, 4, 1, 12, $now));
    $out['afterSoldOut'] = $peek();
    // I1217: what whoever comes in is shown, the owner's save not having heard yet.
    $out['shownSoldOut'] = LedgerBoxes::shown($db, OWNER, Groddle\Minn\Neighbours::state($db, OWNER));
    $out['mine'] = LedgerBoxes::mine($db, OWNER);

    // Atomic: a purchase whose transaction fails part way leaves nothing behind.
    $before = [$peek(), $count('groddle_trades'), $count('groddle_home_box_ops')];
    try {
        $db->transaction(function () use ($db, $ledger, $now): void {
            LedgerBoxes::buy($db, $ledger, op('sdb'), RICH, OWNER, 6, 1, 5, $now);
            throw new RuntimeException('the request died here');
        });
    } catch (RuntimeException) {
    }
    $out['rolledBack'] = [$peek(), $count('groddle_trades'), $count('groddle_home_box_ops')] === $before;

    // —— The race for the last plum: two buyers at once, in two processes ——
    $barrier = sys_get_temp_dir() . '/' . $name . '.go';
    $kids = [];
    foreach ([BUYER, RICH] as $who) {
        $cmd = [getenv('GRODDLE_PHP') ?: PHP_BINARY, __FILE__, $engine, $extension, 'child', $host, $user, $pass, $name, op('sdb'), (string) $who, $barrier];
        $p = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        $kids[] = [$p, $pipes];
    }
    usleep(150000);
    touch($barrier);
    $race = [];
    foreach ($kids as [$p, $pipes]) {
        $race[] = json_decode((string) stream_get_contents($pipes[1]), true) ?? ['status' => 'error', 'error' => stream_get_contents($pipes[2])];
        proc_close($p);
    }
    @unlink($barrier);
    $out['race'] = $race;
    $out['afterRace'] = $peek();

    // —— The owner, offline all along, loads: each purchase comes out of that very box ——
    $stored = json_decode((string) $db->value('SELECT data FROM ' . $db->table('groddle_mp_saves') . ' WHERE user_id = ?', [OWNER]), true)['entries'];
    $caught = $run(fn () => $ledger->catchUp(OWNER, $stored, $now));
    $state = json_decode($caught['entries']['playerState'], true);
    $boxes = [];
    foreach ($state['systems']['features']['homes']['decor']['placed'] as $row) {
        $boxes[$row['id']] = $row['display'] ?? null;
        $out['remembers'][$row['id']] = $row['soldOut'] ?? null;
    }
    $out['caughtUp'] = ['changed' => $caught['changed'], 'boxes' => $boxes, 'applied' => $state['systems']['features']['trade']['applied'] ?? []];
    $db->execute('UPDATE ' . $db->table('groddle_mp_saves') . ' SET data = ? WHERE user_id = ?', [$saveOf($state), OWNER]);
    $write = $run(fn () => $ledger->write(OWNER, $caught['entries'], $now));
    $out['ownerWrite'] = ['clamped' => $write['clamped'], 'pendingAfter' => LedgerBoxes::pending($db, OWNER)];
    $out['holdings'] = LedgerMath::holdings($caught['entries'], Economy::shared());
    $out['shownCaughtUp'] = LedgerBoxes::shown($db, OWNER, Groddle\Minn\Neighbours::state($db, OWNER));

    // —— Collecting (collect_currants), once per collection ——
    $c1 = op('sdbc');
    $out['collect'] = $run(fn () => LedgerBoxes::collect($db, $ledger, OWNER, 4, $c1, $now));
    $out['collectAgain'] = $run(fn () => LedgerBoxes::collect($db, $ledger, OWNER, 4, $c1, $now));
    $out['collectNothing'] = $run(fn () => LedgerBoxes::collect($db, $ledger, OWNER, 4, op('sdbc'), $now));
    $out['collectNotYours'] = $run(fn () => LedgerBoxes::collect($db, $ledger, BUYER, 4, $c1, $now));
    $out['afterCollect'] = $peek();

    // —— A key-holder at the cabinet ——
    $pack = LedgerStarter::table();
    $eco = Economy::shared();
    $cab = static fn (string $op, int $actor, string $kind, ?int $slot, string $class, int $n) => $run(fn () => LedgerBoxes::cabinetMove($db, $ledger, $eco, $pack, $op, $actor, OWNER, 5, $kind, $slot, $class, $n, $now));
    $take = op('cab');
    $out['cabinet'] = [
        'noKey' => $cab(op('cab'), BUYER, 'take', 0, 'apple', 1),
        'blocked' => $cab(op('cab'), BLOCKED, 'take', 0, 'apple', 1),
        'take' => $cab($take, KEYHOLDER, 'take', 0, 'apple', 2),
        'takeAgain' => $cab($take, KEYHOLDER, 'take', 0, 'apple', 2),
        'takeTooMany' => $cab(op('cab'), KEYHOLDER, 'take', 0, 'apple', 5),
        'tool' => $cab(op('cab'), KEYHOLDER, 'put', 1, 'pick', 1),
        'put' => $cab(op('cab'), KEYHOLDER, 'put', 2, 'cherry', 4),
        'putMore' => $cab(op('cab'), KEYHOLDER, 'put', 2, 'cherry', 4),
        'notCabinet' => $run(fn () => LedgerBoxes::cabinetMove($db, $ledger, $eco, $pack, op('cab'), KEYHOLDER, OWNER, 4, 'put', null, 'cherry', 1, $now)),
    ];
    $out['afterCabinet'] = $peek();
    $stored = json_decode((string) $db->value('SELECT data FROM ' . $db->table('groddle_mp_saves') . ' WHERE user_id = ?', [OWNER]), true)['entries'];
    $caught = $run(fn () => $ledger->catchUp(OWNER, $stored, $now));
    $state = json_decode($caught['entries']['playerState'], true);
    foreach ($state['systems']['features']['homes']['decor']['placed'] as $row) {
        if ($row['id'] === 5) {
            $out['cabinetCaughtUp'] = $row['contents'];
        }
    }

    // —— #1861: a key-holder at a cabinet with copies that keep words: only the plain ones go ——
    $look = ['size' => 'Short', 'pole' => '4', 'sign' => '7', 'flip' => true];
    $book = static fn (string $k): array => ['key' => str_repeat($k, 16)];
    $contents = [
        ['classTsid' => 'note_pole', 'count' => 1, 'points' => [0], 'tags' => [$look]],
        ['classTsid' => 'note_pole', 'count' => 1, 'points' => [0]],
        ['classTsid' => 'npc_cubimal_chick', 'count' => 1, 'points' => [0], 'tags' => ['Rufus']],
        ['classTsid' => 'npc_cubimal_chick', 'count' => 1, 'points' => [0]],
        ['classTsid' => 'book', 'count' => 3, 'points' => [0, 0, 0], 'tags' => [$book('a'), null, $book('b')]],
        ['classTsid' => 'note_pole', 'count' => 1, 'points' => [0], 'tags' => [['size' => 'Medium', 'pole' => '1', 'sign' => '1']]],
    ];
    $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [COLLECTOR, $saveOf($house([['id' => 5, 'classTsid' => 'bag_furniture_cabinet', 'x' => 300, 'y' => 620, 'contents' => $contents]])), gmdate('Y-m-d H:i:s')]);
    $db->execute('INSERT INTO ' . $db->table('groddle_house_keys') . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [COLLECTOR, KEYHOLDER, gmdate('Y-m-d H:i:s')]);
    $run(fn () => $ledger->lock(COLLECTOR, $now));
    $held = static fn (int $id): array => (array) $ledger->peek($id)['items'];
    $words = static fn (string $kind, ?int $slot, string $class, int $n) => $run(fn () => LedgerBoxes::cabinetMove($db, $ledger, $eco, $pack, op('cab'), KEYHOLDER, COLLECTOR, 5, $kind, $slot, $class, $n, $now));
    $before = [$held(COLLECTOR), $held(KEYHOLDER)];
    $out['words'] = [
        'look' => $words('take', 0, 'note_pole', 1),
        'name' => $words('take', 2, 'npc_cubimal_chick', 1),
        'books' => $words('take', 4, 'book', 2),
        'anyTwo' => $words('take', null, 'note_pole', 2),
    ];
    $out['wordsNothingMoved'] = [$held(COLLECTOR), $held(KEYHOLDER)] === $before;
    $out['wordsPlain'] = [
        'book' => $words('take', 4, 'book', 1),
        'bookAgain' => $words('take', 4, 'book', 1),
        'any' => $words('take', null, 'note_pole', 1),
        'anyAgain' => $words('take', null, 'note_pole', 1),
        'cubimal' => $words('take', 3, 'npc_cubimal_chick', 1),
        'back' => $words('put', 1, 'note_pole', 1),
    ];
    $out['wordsHeld'] = ['owner' => $held(COLLECTOR), 'friend' => $held(KEYHOLDER)];
    $stored = json_decode((string) $db->value('SELECT data FROM ' . $db->table('groddle_mp_saves') . ' WHERE user_id = ?', [COLLECTOR]), true)['entries'];
    $caught = $run(fn () => $ledger->catchUp(COLLECTOR, $stored, $now));
    $out['wordsCaughtUp'] = json_decode($caught['entries']['playerState'], true)['systems']['features']['homes']['decor']['placed'][0]['contents'];

    // —— A used bottle put in a friend's cabinet and taken back: only a count moves, so it came back full ——
    $bottle = 'potion_rook_balm';
    $sips = $house([['id' => 5, 'classTsid' => 'bag_furniture_cabinet', 'x' => 300, 'y' => 620, 'contents' => []]], 0, [$bottle => 1, 'cherry' => 2]);
    $sips['systems']['tools'] = ['condition' => [$bottle => ['copies' => [1]]]];
    $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [SIPPER, $saveOf($sips), gmdate('Y-m-d H:i:s')]);
    $db->execute('INSERT INTO ' . $db->table('groddle_house_keys') . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [COLLECTOR, SIPPER, gmdate('Y-m-d H:i:s')]);
    // The friend's own cabinet holds one of the owner's, for the other way round.
    $db->execute('INSERT INTO ' . $db->table('groddle_house_keys') . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [SIPPER, COLLECTOR, gmdate('Y-m-d H:i:s')]);
    $run(fn () => $ledger->lock(SIPPER, $now));
    $sip = static fn (string $kind, ?int $slot, string $class, int $n, int $actor = SIPPER, int $owner = COLLECTOR) => $run(fn () => LedgerBoxes::cabinetMove($db, $ledger, $eco, $pack, op('cab'), $actor, $owner, 5, $kind, $slot, $class, $n, $now));
    $out['refill'] = [
        'put' => $sip('put', 7, $bottle, 1),
        'back' => $sip('take', 7, $bottle, 1),
        'held' => $held(SIPPER)[$bottle] ?? 0,
    ];
    // One the owner stored, half used: a friend's take would fill it.
    $stored = json_decode((string) $db->value('SELECT data FROM ' . $db->table('groddle_mp_saves') . ' WHERE user_id = ?', [SIPPER]), true)['entries'];
    $state = json_decode($stored['playerState'], true);
    $state['inventory'] = ['cherry' => 2];
    $state['systems']['features']['homes']['decor']['placed'][0]['contents'] = [['classTsid' => $bottle, 'count' => 1, 'points' => [2]]];
    $db->execute('UPDATE ' . $db->table('groddle_mp_saves') . ' SET data = ? WHERE user_id = ?', [$saveOf($state), SIPPER]);
    $out['refill']['take'] = $sip('take', 0, $bottle, 1, COLLECTOR, SIPPER);
    $out['refill']['plain'] = $sip('put', 8, 'cherry', 2);
    // Every class whose copies the economy table gives points, both ways, before anything else is looked at.
    $items = json_decode((string) file_get_contents($extension . '/data/economy.json'), true)['items'];
    $wears = array_keys(array_filter($items, static fn (array $i): bool => ($i['pts'] ?? 0) > 0));
    $out['wears'] = ['n' => count($wears), 'through' => []];
    foreach ($wears as $c) {
        foreach (['put', 'take'] as $kind) {
            $why = $sip($kind, null, $c, 1)['why'] ?? 'settled';
            if (!in_array($why, ['tool', 'uses', 'cant'], true)) {
                $out['wears']['through'][] = "{$kind} {$c}: {$why}";
            }
        }
    }
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
