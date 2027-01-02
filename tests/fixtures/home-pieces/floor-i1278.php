<?php
/**
 * I1278: a full cabinet, Refrigerator or Storage Display Box sent to another floor (groddle-afternoon-site
 * src/HomePieceFloor.php) against a throwaway MariaDB database (test_groddle_pfloor_<hex>, made here and dropped at
 * the end). Prints what happened as JSON (tests/home-piece-floor-i1278.test.js). The players are made-up fixtures.
 *
 *   php tests/fixtures/home-pieces/floor-i1278.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> <public>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass, $public] = $argv;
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

use Groddle\Minn\Economy;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerBoxes;
use Groddle\Minn\LedgerFurniture;
use Groddle\Minn\LedgerMath;
use Groddle\Minn\LedgerStarter;
use Groddle\Minn\MultiplayerSave;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;

const PREFIX = 'wp_';
const OWNER = 7;
const VISITOR = 9;
const HOLDER = 11;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function op(): string
{
    return 'hpf-' . bin2hex(random_bytes(8));
}

$name = 'test_groddle_pfloor_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $now = time();

    $slots = static fn (array $first): array => array_pad($first, 32, null);
    $s = static fn (string $c, int $n, array $more = []): array => ['classTsid' => $c, 'count' => $n] + $more;
    $piece = static fn (int $id, string $class, int $x, array $more = []): array => $more + ['id' => $id, 'classTsid' => $class, 'slot' => 'floor', 'x' => $x, 'y' => 620, 'facingRight' => true, 'z' => $id, 'on' => null];
    $full = $slots([$s('plank', 60), null, $s('hooch', 14, ['tags' => []]), $s('pick', 1, ['points' => [31]]), $s('bag_bigger_blue', 1, ['name' => 'Odds', 'contents' => [$s('apple', 7)]])]);
    $homes = [
        'decor' => ['wallSegments' => 7, 'nextId' => 40, 'storage' => (object) [], 'placed' => [
            $piece(1, 'furniture_door', 500), $piece(5, 'bag_furniture_cabinet', 700, ['contents' => $full, 'plat' => 'bookshelf', 'fg' => true]),
            $piece(6, 'bag_furniture_sdb', 300, ['display' => $s('cherry', 1200)]), $piece(7, 'bag_furniture_refrigerator', 900, ['contents' => array_pad([$s('cheese', 18)], 64, null)]),
            $piece(8, 'furniture_table', 400), $piece(9, 'furniture_tabledeco', 400, ['on' => 8]), $piece(10, 'bag_furniture_sdb', 120, ['display' => $s('apple', 30)]),
            $piece(11, 'furniture_sofa', 820, ['yard' => true]),
        ]],
        'floors' => ['upper' => [['wallSegments' => 7, 'nextId' => 3, 'storage' => (object) [], 'placed' => [$piece(1, 'furniture_door', 520)]]], 'links' => [['floor' => 0, 'up' => 1, 'down' => 1, 'upX' => 500, 'downX' => 520]]],
        'towerDecor' => [['layout' => 'tower', 'nextId' => 2, 'placed' => [$piece(1, 'bag_furniture_sdb', 400, ['display' => $s('plank', 5)])]], ['layout' => 'tower', 'nextId' => 1, 'placed' => []]],
    ];
    $owner = [
        'inventory' => (object) ['plank' => 3], 'player' => ['currants' => 0],
        'systems' => ['home' => ['owned' => true], 'features' => ['homes' => $homes, 'home-tower' => ['built' => true, 'floors' => 2]]],
    ];
    $visitor = ['inventory' => (object) [], 'player' => ['currants' => 5000], 'systems' => ['features' => (object) []]];
    foreach ([OWNER => $owner, VISITOR => $visitor, HOLDER => $visitor] as $id => $state) {
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at, writer, seq) VALUES (?, ?, 1, ?, ?, 0)',
            [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), gmdate('Y-m-d H:i:s', $now), 'page' . $id . 'aaaaaaa']);
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_registered, display_name) VALUES (?, ?, ?, ?)', [$id, "p{$id}", gmdate('Y-m-d H:i:s', $now), "Player {$id}"]);
    }
    $db->execute('INSERT INTO ' . $db->table('groddle_house_keys') . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [OWNER, HOLDER, gmdate('Y-m-d H:i:s', $now)]);
    $db->execute('INSERT INTO ' . $db->table('groddle_home_keys') . " (owner_id, holder_id, place, granted_at) VALUES (0, 0, 'split', ?)", [gmdate('Y-m-d H:i:s', $now)]);
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $now): void {
        foreach ([OWNER, VISITOR, HOLDER] as $id) {
            $ledger->lock($id, $now);
        }
    });
    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $run = static function (callable $f): array {
        try {
            $res = $f();
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode, 'text' => $e->getMessage()];
        }
    };
    $send = static function (int $as, array $body) use ($seams, $run): array {
        $r = new Request(Method::Post, '/groddle/v1/homes/pieces/floor', [], [], [], (string) json_encode($body), true, 'groddle.test');
        return $run(static fn () => (new LedgerBoxes($seams($as, $r)))->floorRoute($r));
    };
    $ask = static fn (int $id, string $class, string $from = 'house', string $to = 'house:1', array $more = []): array => $more + ['op' => op(), 'writer' => 'page7aaaaaaa', 'from' => $from, 'to' => $to, 'id' => $id, 'class' => $class, 'x' => 640];
    $stateOf = static fn (int $id): object => json_decode(json_decode((string) $db->value('SELECT data FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = ?', [$id]))->entries->playerState);
    $homesOf = static fn (): object => $stateOf(OWNER)->systems->features->homes;
    // Every thing the owner's save holds, wherever it is, as the ledger counts it.
    $held = static fn (int $id): array => array_intersect_key(LedgerMath::holdings(['playerState' => (string) json_encode($stateOf($id))], Economy::shared())['items'], array_flip(["plank", "hooch", "cherry", "apple", "cheese", "pick", "bag_furniture_cabinet", "bag_furniture_sdb"]));
    $sorted = static function (array $a): object {
        ksort($a);
        return (object) $a;
    };
    $peek = static fn (int $id): object => $sorted(array_intersect_key((array) $ledger->peek($id)['items'], array_flip(['plank', 'hooch', 'cherry', 'apple', 'cheese', 'pick', 'bag_furniture_cabinet', 'bag_furniture_sdb'])));
    $cab = static fn (string $kind, int $uid, string $class, int $n, int $slot): array => Ledger::atomically($db, fn () => LedgerBoxes::cabinetMove($db, $ledger, Economy::shared(), LedgerStarter::table(), 'cab-' . bin2hex(random_bytes(8)), HOLDER, OWNER, $uid, $kind, $slot, $class, $n, time()));
    $versionOf = static fn (): int => (int) $db->value('SELECT version FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = ?', [OWNER]);
    // The owner's page writes its whole save (version, its own count of writes).
    $seq = 0;
    $write = static function (object $state) use ($seams, $run, &$seq, $versionOf): array {
        $seq++;
        $r = new Request(Method::Put, '/groddle/v1/save', [], [], [], (string) json_encode(['version' => $versionOf(), 'writer' => 'page7aaaaaaa', 'seq' => $seq, 'data' => ['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]]), true, 'groddle.test');
        return $run(static fn () => (new MultiplayerSave($seams(OWNER, $r)))->write($r));
    };

    $out['before'] = ['held' => $sorted($held(OWNER)), 'ledger' => $peek(OWNER)];

    // —— Refused, and nothing written ——
    $v = $versionOf();
    $tower = static fn (int $id, string $to): array => ['from' => 'tower:0', 'to' => $to, 'id' => $id];
    $code = static fn (array $a): string => (string) ($a['code'] ?? $a['status']);
    $db->execute('INSERT INTO ' . $db->table(LedgerBoxes::TABLE) . " (owner_id, uid, class_tsid, price, selling, income, updated_at) VALUES (?, 6, 'cherry', 4, 1, 0, ?), (?, 10, 'apple', 4, 0, 90, ?)", [OWNER, gmdate('Y-m-d H:i:s', $now), OWNER, gmdate('Y-m-d H:i:s', $now)]);
    $out['refused'] = [
        'door' => $code($send(OWNER, $ask(1, 'furniture_door'))),
        'noFloor' => $code($send(OWNER, $ask(5, 'bag_furniture_cabinet', 'house', 'house:2'))),
        'same' => $code($send(OWNER, $ask(5, 'bag_furniture_cabinet', 'house', 'house'))),
        'toTower' => $code($send(OWNER, $ask(5, 'bag_furniture_cabinet', 'house', 'tower:0'))),
        'towerFloorNotBuilt' => $code($send(OWNER, $ask(1, 'bag_furniture_sdb', 'tower:0', 'tower:2'))),
        'otherClass' => $code($send(OWNER, $ask(5, 'bag_furniture_sdb'))),
        'missing' => $code($send(OWNER, $ask(77, 'bag_furniture_cabinet'))),
        'thingsOnIt' => $code($send(OWNER, $ask(8, 'furniture_table'))),
        'yard' => $code($send(OWNER, $ask(11, 'furniture_sofa'))),
        'selling' => $code($send(OWNER, $ask(6, 'bag_furniture_sdb'))),
        'income' => $code($send(OWNER, $ask(10, 'bag_furniture_sdb'))),
        'secondTab' => $code($send(OWNER, $ask(5, 'bag_furniture_cabinet', more: ['writer' => 'otherpage111']))),
        'somebodyElse' => $code($send(HOLDER, $ask(5, 'bag_furniture_cabinet', more: ['writer' => 'page11aaaaaaa']))),
        'badOp' => $code($send(OWNER, $ask(5, 'bag_furniture_cabinet', more: ['op' => 'x']))),
        'badPlace' => $code($send(OWNER, $ask(5, 'bag_furniture_cabinet', 'house:0', 'house:1'))),
    ];
    $db->execute('INSERT INTO ' . $db->table(LedgerFurniture::TABLE) . " (id, owner_id, uid, class_tsid, price, status, created_at, updated_at) VALUES ('fs-0123456789abcdef', ?, 7, 'bag_furniture_refrigerator', 5, 'listed', ?, ?)", [OWNER, gmdate('Y-m-d H:i:s', $now), gmdate('Y-m-d H:i:s', $now)]);
    $out['refused']['listed'] = $code($send(OWNER, $ask(7, 'bag_furniture_refrigerator')));
    $db->execute('DELETE FROM ' . $db->table(LedgerFurniture::TABLE));
    $out['untouched'] = $versionOf() === $v;

    // —— A key-holder took something the owner's page has not heard of yet: busy, then the page has it, then it goes ——
    $out['take'] = $cab('take', 5, 'plank', 10, 0)['status'];
    $out['busy'] = $code($send(OWNER, $ask(5, 'bag_furniture_cabinet')));
    // A load applies it (the read route's catch-up).
    $load = static function () use ($seams, $run): array {
        $r = new Request(Method::Get, '/groddle/v1/save', ['writer' => 'page7aaaaaaa'], [], [], '', true, 'groddle.test');
        return $run(static fn () => (new MultiplayerSave($seams(OWNER, $r)))->read($r));
    };
    $load();
    $before = $homesOf();
    $body = $ask(5, 'bag_furniture_cabinet');
    $v = $versionOf();
    $out['sent'] = array_diff_key($send(OWNER, $body), ['op' => 1]);
    $out['version'] = $versionOf() - $v;
    $after = $homesOf();
    $row = $after->floors->upper[0]->placed[1];
    $out['landed'] = ['ground' => array_map(static fn ($r) => $r->id, $after->decor->placed), 'up' => array_map(static fn ($r) => [$r->id, $r->classTsid], $after->floors->upper[0]->placed),
        'x' => $row->x, 'was' => $row->was ?? null, 'left' => array_values(array_intersect(array_keys((array) $row), ['plat', 'fg', 'over', 'sink'])), 'nextId' => $after->floors->upper[0]->nextId,
        'sameInside' => json_encode($row->contents) === json_encode($before->decor->placed[1]->contents), 'bag' => $row->contents[4]->contents[0]->count ?? 0, 'wear' => $row->contents[3]->points ?? null];
    // The answer was lost: the same ask again changes nothing more.
    $v = $versionOf();
    $out['again'] = array_diff_key($send(OWNER, $body), ['op' => 1]);
    $out['againVersion'] = $versionOf() - $v;
    $out['opReused'] = $code($send(OWNER, ['id' => 7, 'class' => 'bag_furniture_refrigerator'] + $body));
    $out['afterMove'] = ['held' => $sorted($held(OWNER)), 'ledger' => $peek(OWNER)];
    // Upstairs nobody reaches it.
    $out['takeAfter'] = $cab('take', 5, 'plank', 10, 0)['why'] ?? '';
    $out['takeUp'] = $cab('take', 3, 'plank', 10, 0)['why'] ?? '';

    // —— A save of the page's from just before lands after the move, and a key-holder takes from it there ——
    $old = $stateOf(OWNER);
    $moved = array_pop($old->systems->features->homes->floors->upper[0]->placed);
    $moved->id = 5;
    unset($moved->was);
    $old->systems->features->homes->decor->placed[] = $moved;
    $out['lateWrite'] = $write($old)['http'];
    $out['lateTake'] = $cab('take', 5, 'plank', 20, 0)['status'];
    // The page has the answer now and moves its own row the same way, then saves; the next load settles the take.
    $page = $stateOf(OWNER);
    $list = &$page->systems->features->homes->decor->placed;
    $mine = array_pop($list);
    unset($list);
    $mine->id = 3;
    $mine->was = 5;
    $page->systems->features->homes->floors->upper[0]->placed[] = $mine;
    $w = $write($page);
    $out['pageWrite'] = ['http' => $w['http'], 'corrected' => $w['ledger']['corrected']['items'] ?? null];
    $load();
    $out['settled'] = ['planks' => $homesOf()->floors->upper[0]->placed[1]->contents[0]->count ?? 0, 'held' => $sorted($held(OWNER)), 'ledger' => $peek(OWNER), 'holder' => $peek(HOLDER)];

    // —— Down again: a new number there, and the key-holder has it back ——
    $out['down'] = array_diff_key($send(OWNER, $ask(3, 'bag_furniture_cabinet', 'house:1', 'house')), ['op' => 1]);
    $out['takeDown'] = $cab('take', $out['down']['id'], 'plank', 5, 0)['status'];
    // —— The Tower, floor to floor ——
    $out['tower'] = array_diff_key($send(OWNER, $ask(1, 'bag_furniture_sdb', 'tower:0', 'tower:1')), ['op' => 1]);
    $out['towerWas'] = $homesOf()->towerDecor[1]->placed[0]->was ?? null;
    $out['towerStock'] = $homesOf()->towerDecor[1]->placed[0]->display->count ?? 0;

    // —— I1672: several at once, two floors up, one of them a selling box ——
    $page = $stateOf(OWNER);
    $hs = $page->systems->features->homes;
    $hs->floors->upper[1] = (object) ['wallSegments' => 7, 'nextId' => 1, 'storage' => (object) [], 'placed' => []];
    $was = $held(OWNER);
    array_push($hs->decor->placed, (object) $piece(41, 'furniture_sofa', 100), (object) $piece(42, 'furniture_sofa', 200));
    $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET data = ? WHERE user_id = ?', [json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($page)]]), OWNER]);
    $many = static fn (array $pieces): array => ['op' => op(), 'writer' => 'page7aaaaaaa', 'from' => 'house', 'to' => 'house:2', 'pieces' => $pieces];
    $one = static fn (int $id, string $class, int $x): array => ['id' => $id, 'class' => $class, 'x' => $x];
    $body = $many([$one(41, 'furniture_sofa', 100), $one(6, 'bag_furniture_sdb', 300), $one(42, 'furniture_sofa', 200)]);
    $v = $versionOf();
    $out['group'] = array_diff_key($send(OWNER, $body), ['op' => 1]) + ['version' => $versionOf() - $v];
    $out['groupThere'] = array_map(static fn ($r) => [$r->id, $r->classTsid, $r->was ?? 0], $homesOf()->floors->upper[1]->placed);
    $v = $versionOf();
    $out['groupAgain'] = $send(OWNER, $body);
    $out['groupAgainVersion'] = $versionOf() - $v;
    $out['groupNone'] = $code($send(OWNER, $many([$one(6, 'bag_furniture_sdb', 300)])));
    $out['groupTwice'] = $code($send(OWNER, $many([$one(6, 'bag_furniture_sdb', 300), $one(6, 'bag_furniture_sdb', 300)])));
    $out['groupHeld'] = $held(OWNER) == $was;

    // —— Somebody else has the owner's save row: the move waits for it (one step at a time) ——
    $other = connect($host, $user, $pass, $name);
    $other->begin_transaction();
    $other->query('SELECT version FROM ' . PREFIX . MultiplayerSave::TABLE . ' WHERE user_id = ' . OWNER . ' FOR UPDATE');
    $conn->query('SET SESSION innodb_lock_wait_timeout = 1');
    try {
        $out['waits'] = $code($send(OWNER, $ask(7, 'bag_furniture_refrigerator')));
    } catch (Throwable $e) {
        $out['waits'] = str_contains($e->getMessage(), 'Lock wait timeout') ? 'waited' : $e->getMessage();
    }
    $other->rollback();
    $out['free'] = $send(OWNER, $ask(7, 'bag_furniture_refrigerator'))['status'] ?? '';
    $out['end'] = ['held' => $sorted($held(OWNER)), 'ledger' => $peek(OWNER)];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
