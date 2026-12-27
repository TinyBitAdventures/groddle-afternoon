<?php
/**
 * W168: a settled move the giver's save has not applied (the game closed first) is applied on the next load
 * (groddle-afternoon-site src/Ledger.php catchUp). The copy that leaves is the one the player chose, as the
 * move's own record keeps it. This makes each kind of move against a throwaway MariaDB database, loads the
 * giver's stored save twice and prints what it holds as JSON (tests/leaving-copy-w168.test.js).
 *
 * Mail and auctions go through their real routes, trades and drops through the site's own settling; a give, a
 * Butler's parcel and gift, a cabinet put and a box sale are written as their routes write them. Made-up
 * players only (700s). The database (test_groddle_leaving_<hex>) is made here and dropped at the end.
 *
 *   php tests/fixtures/leaving-copies/leaving-copies.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/groddle-leaving-none/');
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

use Groddle\Minn\ButlerParcels;
use Groddle\Minn\Characters;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerAuction;
use Groddle\Minn\LedgerBoxes;
use Groddle\Minn\LedgerDrop;
use Groddle\Minn\LedgerGift;
use Groddle\Minn\LedgerMail;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

const PREFIX = 'wp_';
const BEA = 799; // the other player in every move

$name = 'test_groddle_leaving_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $lines) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $lines) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL DEFAULT '2000-01-01 00:00:00', user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID))");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name))");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id))');
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $now = time();
    $stamp = gmdate('Y-m-d H:i:s', $now);
    $caps = Capabilities::fromDb($db);
    $person = static function (int $id) use ($db, $stamp): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "login-{$id}", '$P$none', "p{$id}@groddle.test", $stamp, "login-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, "Player{$id}", "player{$id}", $stamp]);
    };
    $request = static fn (string $path, array $body): Request => new Request(Method::Post, $path, [], ['content-type' => 'application/json'], [], (string) json_encode($body), true, 'groddle.test', [], []);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as));
    $ledger = static fn (int $as): Ledger => Ledger::fromSeams($seams($as, $request('/x', [])));

    /** A stored save: the pack, its copies ([class => [points, words?]]), and more of the feature slices. */
    $save = static fn (array $pack, array $copies = [], array $features = []): array => ['playerState' => (string) json_encode([
        'inventory' => (object) $pack, 'player' => ['currants' => 1000],
        'systems' => [
            'tools' => ['condition' => (object) array_map(static fn (array $x): array => ['copies' => $x[0], 'remaining' => $x[0][0] ?? null, 'broken' => false, 'uses' => 3, 'repairs' => 1] + (isset($x[1]) ? ['tags' => $x[1]] : []), $copies)],
            'features' => (object) ($features + ['trade' => ['applied' => []]]),
        ],
    ])];
    $read = static function (array $e): array {
        $s = json_decode($e['playerState'], true);
        return [
            'pack' => $s['inventory'], 'currants' => $s['player']['currants'], 'applied' => $s['systems']['features']['trade']['applied'],
            'copies' => array_map(static fn (array $x): array => $x['copies'] ?? [$x['remaining']], $s['systems']['tools']['condition']),
            'tags' => array_filter(array_map(static fn (array $x): ?array => $x['tags'] ?? null, $s['systems']['tools']['condition']), 'is_array'),
            'carried' => array_column($s['systems']['features']['street-furniture']['carried'] ?? [], 'title'),
            'hold' => $s['systems']['features']['trade']['hold'] ?? null,
        ];
    };
    $next = 700;
    /** One case: a player with $entries stored, $move made (their id, the case's 16 hex), the save loaded twice. */
    $case = static function (string $key, array $entries, Closure $move) use (&$next, &$out, $db, $person, $ledger, $read, $now, $stamp): void {
        $me = $next++;
        $person($me);
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at, writer, seq) VALUES (?, ?, 1, ?, ?, 1)', [$me, (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $entries]), $stamp, 'pageAAAA1111']);
        Ledger::atomically($db, static fn () => $ledger($me)->lock($me, $now));
        $did = $move($me, sprintf('%016x', $me));
        $load = static fn (array $e): array => Ledger::atomically($db, static fn () => $ledger($me)->catchUp($me, $e, $now));
        $one = $load($entries);
        $two = $load($one['entries']);
        // A kept copy that lacks it (a takeover): the same copy leaves.
        $kept = Ledger::atomically($db, static fn () => $ledger($me)->reapply($me, $entries, $now - 600, $now));
        $out['cases'][$key] = ['did' => $did, 'before' => $read($entries), 'after' => $read($one['entries']), 'state' => json_decode($one['entries']['playerState'], true),
            'twice' => ['same' => $two['entries'] === $one['entries'], 'changed' => $two['changed']], 'kept' => $read($kept)];
    };
    $mail = static fn (array $item, int $currants = 0): Closure => static function (int $me, string $id) use ($seams, $request, $item, $currants): string {
        $r = $request('/groddle/v1/mail', ['id' => $id, 'to' => BEA, 'text' => 'For you', 'item' => $item, 'currants' => $currants]);
        return (string) (json_decode((new LedgerMail($seams($me, $r)))->send($r)->body, true)['status'] ?? '');
    };
    $list = static fn (array $item): Closure => static function (int $me, string $id) use ($seams, $request, $item): string {
        $r = $request('/groddle/v1/auctions', ['id' => $id, 'cost' => 50] + $item);
        return (string) (json_decode((new LedgerAuction($seams($me, $r)))->start($r)->body, true)['status'] ?? '');
    };
    $trade = static fn (array $gave, array $got): Closure => static fn (int $me, string $id): string => Ledger::atomically($db, static fn () => $ledger($me)->settle('t-w168-' . $me, [$me, BEA], [['items' => $gave, 'currants' => 0], ['items' => $got, 'currants' => 0]], $now))['status'];
    /** A settled one-sided record, as the routes write it. */
    $record = static function (string $op, int $me, array $gave, array $got = []) use ($db, $stamp): void {
        $json = static fn (array $items): string => (string) json_encode(['items' => $items, 'currants' => 0]);
        $db->execute('INSERT INTO ' . $db->table(Ledger::TRADES) . " (trade_id, status, a_id, b_id, a_gave, b_gave, b_applied_at, created_at) VALUES (?, 'settled', ?, 0, ?, ?, ?, ?)", [$op, $me, $json($gave), $json($got), $stamp, $stamp]);
    };

    $person(BEA);
    $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at, writer, seq) VALUES (?, ?, 1, ?, ?, 1)', [BEA, (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $save(['pick' => 9, 'npc_cubimal_chick' => 9])]), $stamp, 'pageAAAA1111']);
    Ledger::atomically($db, static fn () => $ledger(BEA)->lock(BEA, $now));

    $picks = $save(['pick' => 3, 'apple' => 4], ['pick' => [[45, 100, 80]]]);
    $chicks = $save(['npc_cubimal_chick' => 3], ['npc_cubimal_chick' => [[0, 0, 0], ['Alph', null, 'Beta']]]);

    // —— A letter ——
    $case('mailPick', $picks, $mail(['c' => 'pick', 'n' => 1, 'r' => 45], 7));
    $case('mailLast', $picks, $mail(['c' => 'pick', 'n' => 1, 'r' => 80]));
    $case('mailTwo', $save(['pick' => 4], ['pick' => [[45, 100, 45, 80]]]), $mail(['c' => 'pick', 'n' => 2, 'r' => 45]));
    $case('mailNew', $save(['pick' => 2], ['pick' => [[null, 45]]]), $mail(['c' => 'pick', 'n' => 1, 'r' => 100]));
    $case('mailNoMatch', $picks, $mail(['c' => 'pick', 'n' => 1, 'r' => 12]));
    $case('mailNoWear', $picks, $mail(['c' => 'pick', 'n' => 1]));
    $case('mailOldRow', ['playerState' => (string) preg_replace('/"copies":\[45,100,80\],/', '', $picks['playerState'])], $mail(['c' => 'pick', 'n' => 1, 'r' => 45]));
    $case('mailApples', $picks, $mail(['c' => 'apple', 'n' => 3]));
    $case('mailTag', $chicks, $mail(['c' => 'npc_cubimal_chick', 'n' => 1, 'r' => 0, 't' => 'Alph']));
    $case('mailPlain', $chicks, $mail(['c' => 'npc_cubimal_chick', 'n' => 1, 'r' => 0]));
    $case('mailTagGone', $chicks, $mail(['c' => 'npc_cubimal_chick', 'n' => 1, 'r' => 0, 't' => 'Gamma']));
    $words = static fn (string $id, string $title): array => ['id' => $id, 'title' => $title, 'body' => "The {$title} one", 'lastEditor' => 'player', 'lastEdited' => 5, 'history' => []];
    $notes = [$words('n1', 'First'), $words('n2', 'Second'), $words('n3', 'Third')];
    $case('mailNote', $save(['note' => 3], ['note' => [[0, 0, 0], $notes]], ['street-furniture' => ['carried' => $notes, 'nextNoteId' => 4]]), $mail(['c' => 'note', 'n' => 1, 't' => ['title' => 'First', 'body' => 'The First one', 'author' => 0]]));
    // Two letters, neither applied: each takes its own.
    $case('mailBoth', $picks, static fn (int $me, string $id): string => $mail(['c' => 'pick', 'n' => 1, 'r' => 45])($me, 'a' . substr($id, 1)) . ',' . $mail(['c' => 'pick', 'n' => 1, 'r' => 100])($me, 'b' . substr($id, 1)));

    // —— An auction ——
    $case('auctionPick', $picks, $list(['c' => 'pick', 'n' => 1, 'r' => 45]));
    $pole = ['size' => 'Short', 'pole' => '3', 'sign' => '5', 'flip' => true];
    $poles = $save(['note_pole' => 3], ['note_pole' => [[0, 0, 0], [$pole, null, ['size' => 'Tall'] + $pole]]]);
    $case('auctionTag', $poles, $list(['c' => 'note_pole', 'n' => 1, 'r' => 0, 't' => $pole]));
    $case('auctionNoMatch', $picks, $list(['c' => 'pick', 'n' => 1, 'r' => 12]));

    // —— A trade: what is given and what comes ——
    $case('tradePick', $picks, $trade([['c' => 'pick', 'n' => 1, 'r' => 45]], []));
    $case('tradeSwap', $chicks, $trade([['c' => 'npc_cubimal_chick', 'n' => 1, 'r' => 0, 't' => 'Alph']], [['c' => 'npc_cubimal_chick', 'n' => 1, 'r' => 0, 't' => 'Dot'], ['c' => 'pick', 'n' => 1, 'r' => 9]]));
    $hold = static fn (array $items, array $points, array $tags = []): array => ['trade' => ['applied' => [], 'hold' => ['trade' => 't-w168-HOLD', 'items' => $items, 'currants' => 0, 'points' => $points] + ($tags === [] ? [] : ['tags' => $tags])]];
    // Already in the hold: the pack's own stay as they are.
    $held = static function (array $e) use (&$next): array {
        return ['playerState' => str_replace('t-w168-HOLD', 't-w168-' . $next, $e['playerState'])];
    };
    $case('tradeHeld', $held($save(['pick' => 2], ['pick' => [[100, 80]]], $hold(['pick' => 1], ['pick' => [45]]))), $trade([['c' => 'pick', 'n' => 1, 'r' => 45]], []));
    // The last offer's save never landed: the hold has the first Pick only, the second is still in the pack.
    $case('tradePart', $held($save(['pick' => 3], ['pick' => [[45, 100, 60]]], $hold(['pick' => 1], ['pick' => [45]]))), $trade([['c' => 'pick', 'n' => 1, 'r' => 45], ['c' => 'pick', 'n' => 1, 'r' => 45]], []));
    // The hold had more than was given: the rest comes back as it was.
    $case('tradeBack', $held($save(['npc_cubimal_chick' => 1], ['npc_cubimal_chick' => [[0], ['Alph']]], $hold(['npc_cubimal_chick' => 2], ['npc_cubimal_chick' => [0, 0]], ['npc_cubimal_chick' => ['Beta', 'Dot']]))), $trade([['c' => 'npc_cubimal_chick', 'n' => 1, 'r' => 0, 't' => 'Beta']], []));

    // —— A give, a bag given whole ——
    $give = static fn (array $goods): Closure => static function (int $me, string $id) use ($db, $record, $goods, $stamp): string {
        $counts = [];
        foreach ($goods as $it) {
            $counts[$it['c']] = ($counts[$it['c']] ?? 0) + $it['n'];
        }
        $db->execute('INSERT INTO ' . $db->table(LedgerGift::TABLE) . ' (id, from_id, to_id, goods, box, created_at) VALUES (?, ?, ?, ?, 0, ?)', ["gift-{$id}", $me, BEA, (string) json_encode($goods), $stamp]);
        $record("gift-{$id}", $me, array_map(static fn (string $c, int $n): array => ['c' => $c, 'n' => $n], array_keys($counts), $counts));
        return 'settled';
    };
    $case('givePick', $picks, $give([['c' => 'pick', 'n' => 1, 'r' => 45]]));
    $case('giveTag', $chicks, $give([['c' => 'npc_cubimal_chick', 'n' => 1, 'r' => 0, 't' => 'Alph']]));
    $case('giveBag', $save(['bag_generic' => 1, 'pick' => 3], ['pick' => [[45, 100, 80]]]), $give([['c' => 'bag_generic', 'n' => 1, 'bag' => 'b1'], ['c' => 'pick', 'n' => 1, 'r' => 45], ['c' => 'pick', 'n' => 1, 'r' => 100]]));

    // —— A drop on a street ——
    $drop = static fn (array $item): Closure => static fn (int $me, string $id): string => Ledger::atomically($db, static fn () => LedgerDrop::settle($db, $ledger($me), LedgerDrop::call(['op' => "drop-{$id}", 'id' => $me, 'street' => 'LA9001', 'x' => 0, 'y' => 0, 'item' => $item]), $now))['status'];
    $case('dropPick', $picks, $drop(['c' => 'pick', 'n' => 1, 'r' => 45]));
    $case('dropTag', $chicks, $drop(['c' => 'npc_cubimal_chick', 'n' => 1, 'r' => 0, 't' => 'Alph']));

    // —— A friend's Butler, your own Butler's gift for visitors ——
    $parcel = static fn (string $c, int $r, ?string $t): Closure => static function (int $me, string $id) use ($db, $record, $stamp, $now, $c, $r, $t): string {
        $record("butler-{$id}", $me, [['c' => $c, 'n' => 1]]);
        $db->execute('INSERT INTO ' . $db->table(ButlerParcels::TABLE) . " (id, owner_id, from_id, class_tsid, count, r, tag, message, box, at_ms, created_at) VALUES (?, ?, ?, ?, 1, ?, ?, '', '', ?, ?)", ["butler-{$id}", BEA, $me, $c, $r, $t === null ? null : json_encode($t), $now * 1000, $stamp]);
        return 'settled';
    };
    $case('parcelPick', $picks, $parcel('pick', 45, null));
    $case('parcelTag', $chicks, $parcel('npc_cubimal_chick', 0, 'Alph'));
    // ... and a parcel its owner took: the Pick that comes is as worn as it was left.
    $case('parcelIn', $picks, static function (int $me, string $id) use ($db, $record, $stamp, $now): string {
        $record("butler-{$id}-in", $me, [], [['c' => 'pick', 'n' => 1]]);
        $db->execute('INSERT INTO ' . $db->table(ButlerParcels::TABLE) . " (id, owner_id, from_id, class_tsid, count, r, message, box, at_ms, created_at) VALUES (?, ?, ?, 'pick', 1, 7, '', NULL, ?, ?)", ["butler-{$id}", $me, BEA, $now * 1000, $stamp]);
        return 'settled';
    });
    $case('butlerGift', $picks, static function (int $me, string $id) use ($record): string {
        $record("bgift-{$id}", $me, [['c' => 'pick', 'n' => 1, 'r' => 45]], [['c' => 'pick', 'n' => 1, 'r' => 9]]);
        return 'settled';
    });

    // —— A key-holder's put: only a copy with no words goes in, and the record keeps the count ——
    $case('cabinetPut', $poles, static function (int $me, string $id) use ($record): string {
        $record("cab-{$id}", $me, [['c' => 'note_pole', 'n' => 1]]);
        return 'settled';
    });

    // —— A box's sale whose copy its owner had taken back into the pack ——
    $case('boxSale', $picks, static function (int $me, string $id) use ($db, $record, $stamp): string {
        $record("sdb-{$id}-o", $me, [['c' => 'pick', 'n' => 1, 'r' => 45]]);
        $db->execute('INSERT INTO ' . $db->table(LedgerBoxes::OPS) . " (op, owner_id, actor_id, uid, kind, class_tsid, n, price, slot, points, tags, created_at) VALUES (?, ?, ?, 5, 'buy', 'pick', 1, 50, -1, '[45]', NULL, ?)", ["sdb-{$id}", $me, BEA, $stamp]);
        return 'settled';
    });
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
