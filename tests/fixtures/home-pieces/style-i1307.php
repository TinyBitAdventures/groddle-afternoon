<?php
/**
 * I1307: a paid style on every piece like it in a room (groddle-afternoon-site src/HomePieceStyle.php) against a
 * throwaway MariaDB database (test_groddle_pstyle_<hex>, made here and dropped at the end). Prints what happened as
 * JSON (tests/home-piece-style-i1307.test.js). The players are made-up fixtures.
 *
 *   php tests/fixtures/home-pieces/style-i1307.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> <public>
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
use Groddle\Minn\HomePieceStyle;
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

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function op(): string
{
    return 'hps-' . bin2hex(random_bytes(8));
}

$name = 'test_groddle_pstyle_' . bin2hex(random_bytes(4));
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

    $box = static fn (int $id, array $more = []): array => $more + ['id' => $id, 'classTsid' => 'bag_furniture_sdb', 'slot' => 'wall', 'x' => 60 * $id, 'y' => 300, 'z' => $id, 'on' => null, 'upgradeId' => '', 'upgradeHistory' => []];
    $style = '215';
    $price = HomePieceStyle::price('bag_furniture_sdb', $style);
    $had = ['upgradeHistory' => [['from' => '0', 'to' => $style, 'when' => 5], ['from' => $style, 'to' => '0', 'when' => 6]]];
    $homes = [
        'decor' => ['wallSegments' => 7, 'nextId' => 40, 'storage' => (object) [], 'placed' => [$box(1), $box(2), $box(3, $had), $box(4, ['upgradeId' => $style]), $box(5, ['display' => ['classTsid' => 'cherry', 'count' => 9]]), ['id' => 6, 'classTsid' => 'furniture_chair', 'slot' => 'floor', 'x' => 9, 'y' => 620]]],
        'floors' => ['upper' => [['nextId' => 3, 'placed' => [$box(1), $box(2)]]], 'links' => []],
        'towerDecor' => [['nextId' => 3, 'placed' => [$box(1), $box(2)]]],
        'apartment' => ['nextId' => 3, 'placed' => [$box(1), $box(2)]],
        'modelRooms' => ['1' => ['layout' => 'alakol-large', 'nextId' => 3, 'placed' => [$box(1), $box(2)], 'yard' => ['yard' => 'model']]],
    ];
    $state = ['inventory' => (object) ['plank' => 3], 'player' => ['currants' => $price * 8 + 7], 'systems' => ['home' => ['owned' => true], 'features' => ['homes' => $homes, 'home-tower' => ['built' => true, 'floors' => 1]]]];
    $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at, writer, seq) VALUES (?, ?, 1, ?, ?, 0)',
        [OWNER, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), gmdate('Y-m-d H:i:s', $now), 'page7aaaaaaa']);
    $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_registered, display_name) VALUES (?, ?, ?, ?)', [OWNER, 'p7', gmdate('Y-m-d H:i:s', $now), 'Player 7']);
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, fn () => $ledger->lock(OWNER, $now));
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
    $send = static function (array $body) use ($seams, $run): array {
        $r = new Request(Method::Post, '/groddle/v1/homes/pieces/style', [], [], [], (string) json_encode($body), true, 'groddle.test');
        return $run(static fn () => (new LedgerBoxes($seams(OWNER, $r)))->styleRoute($r));
    };
    $ask = static fn (array $more = []): array => $more + ['op' => op(), 'writer' => 'page7aaaaaaa', 'at' => 'house', 'class' => 'bag_furniture_sdb', 'style' => $style, 'ids' => [1, 2, 3, 5], 'cost' => $price * 3];
    $stateOf = static fn (): object => json_decode(json_decode((string) $db->value('SELECT data FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = ?', [OWNER]))->entries->playerState);
    $raw = static fn (): string => (string) $db->value('SELECT data FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = ?', [OWNER]);
    $versionOf = static fn (): int => (int) $db->value('SELECT version FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = ?', [OWNER]);
    $purse = static fn (): int => (int) $stateOf()->player->currants;
    $code = static fn (array $a): string => (string) ($a['code'] ?? $a['status']);
    $out['price'] = $price;

    // —— Refused, and nothing written ——
    $was = $raw();
    $listed = 'INSERT INTO ' . $db->table(LedgerFurniture::TABLE);
    $out['refused'] = [
        'cheaper' => $code($send($ask(['cost' => $price]))),
        'free' => $code($send($ask(['cost' => 0]))),
        'dearer' => $code($send($ask(['cost' => $price * 4]))),
        'worn' => $code($send($ask(['ids' => [1, 4], 'cost' => $price]))),
        'gone' => $code($send($ask(['ids' => [1, 2, 33], 'cost' => $price * 3]))),
        'other class' => $code($send($ask(['ids' => [1, 6], 'cost' => $price * 2]))),
        'free style' => $code($send($ask(['style' => '231', 'cost' => 0]))),
        'hidden style' => $code($send($ask(['style' => '999999', 'cost' => 0]))),
        'other window' => $code($send($ask(['writer' => 'page8aaaaaaa']))),
        'no floor' => $code($send($ask(['at' => 'house:2']))),
        'no room' => $code($send($ask(['at' => 'treehouse:1']))),
        'nonsense' => $code($send($ask(['at' => '../x']))),
        'no pieces' => $code($send($ask(['ids' => []]))),
        'bad op' => $code($send($ask(['op' => 'hps-1']))),
    ];
    $state = $stateOf();
    $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET data = ? WHERE user_id = ?', [str_replace('\"currants\":' . ($price * 8 + 7), '\"currants\":' . ($price * 3 - 1), $was), OWNER]);
    $out['refused']['short'] = $code($send($ask()));
    $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET data = ? WHERE user_id = ?', [$was, OWNER]);
    $out['unwritten'] = $raw() === $was && $versionOf() === 1 && (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(LedgerBoxes::OPS)) === 0;

    // —— Paid once, all together ——
    $a = $ask();
    $out['first'] = $send($a);
    $out['afterFirst'] = ['purse' => $purse(), 'styles' => array_map(static fn (object $p): string => (string) ($p->upgradeId ?? ''), $stateOf()->systems->features->homes->decor->placed), 'history' => $stateOf()->systems->features->homes->decor->placed[2]->upgradeHistory, 'display' => $stateOf()->systems->features->homes->decor->placed[4]->display, 'version' => $versionOf()];
    $out['again'] = $send($a);
    $out['reused'] = $code($send(['ids' => [1, 2]] + $a));
    $out['newOp'] = $code($send($ask()));
    $out['afterAgain'] = ['purse' => $purse(), 'version' => $versionOf(), 'ops' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(LedgerBoxes::OPS))];

    // Undone in the game (the styles go back, what was paid for stays): nothing more to pay.
    $s = $stateOf();
    foreach ($s->systems->features->homes->decor->placed as $p) {
        if (in_array($p->id, [1, 2, 3, 5], true)) {
            $p->upgradeId = '';
        }
    }
    $seq = 1;
    $r = new Request(Method::Put, '/groddle/v1/save', [], [], [], (string) json_encode(['version' => $versionOf(), 'writer' => 'page7aaaaaaa', 'seq' => $seq, 'data' => ['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($s)]]]), true, 'groddle.test');
    $out['write'] = $run(static fn () => (new MultiplayerSave($seams(OWNER, $r)))->write($r))['http'];
    $out['ledger'] = $ledger->peek(OWNER)['currants'];
    $out['repaid'] = $code($send($ask()));
    $out['redo'] = $send($ask(['cost' => 0]));
    $out['purseAfterRedo'] = $purse();

    // Every kind of room.
    $out['rooms'] = [];
    foreach (['house:1', 'tower:0', 'apartment'] as $at) {
        $out['rooms'][$at] = $code($send($ask(['at' => $at, 'ids' => [1], 'cost' => $price])));
    }
    $out['rooms']['model:1'] = $code($send($ask(['at' => 'model:1', 'ids' => [1, 2], 'cost' => $price * 2])));
    $h = $stateOf()->systems->features->homes;
    $out['roomStyles'] = [$h->floors->upper[0]->placed[0]->upgradeId, $h->floors->upper[0]->placed[1]->upgradeId, $h->towerDecor[0]->placed[0]->upgradeId, $h->apartment->placed[0]->upgradeId, $h->modelRooms->{'1'}->placed[1]->upgradeId];
    $out['purseEnd'] = $purse();
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out);
