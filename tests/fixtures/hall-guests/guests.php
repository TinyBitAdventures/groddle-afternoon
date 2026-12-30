<?php
/**
 * I447 and I414: the site's HallSocial::give (a shop box that gives its things away) and HallGuestbook on a
 * throwaway MariaDB database (test_groddle_hallguests_<hex>), made from the site's minn.json and dropped at the
 * end. Prints what happened as JSON. The players are made-up fixtures.
 *
 *   php tests/fixtures/hall-guests/guests.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass> free|book|about|radio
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

use Groddle\Minn\AdminConsole;
use Groddle\Minn\Buddies;
use Groddle\Minn\Characters;
use Groddle\Minn\Economy;
use Groddle\Minn\GroupReports;
use Groddle\Minn\Groups;
use Groddle\Minn\HallGuestbook;
use Groddle\Minn\HallSocial;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerHall;
use Groddle\Minn\Logins;
use Groddle\Minn\Moderation;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\RestError;

const PREFIX = 'wp_';
const SECRET = 'hall-guests-test-secret-hall-guests-test-secret';
define('GRODDLE_REALTIME_SECRET', SECRET);
const ADA = 930;   // the administrator
const BEA = 931;   // an officer
const CY = 932;    // a member
const DI = 933;    // a visitor
const ED = 934;    // another visitor
const DI2 = 935;   // the first visitor's other character
const LOW = 936;   // a visitor of level 2

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function give(Db $db, array $a): array
{
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    return Ledger::atomically($db, static fn () => HallSocial::give($db, $ledger, Economy::shared(), $a['op'], $a['me'], $a['gid'], $a['uid'], $a['n'], $a['now'] ?? time()));
}

if (($argv[7] ?? '') === 'worker') {
    $db = new Db(connect($host, $user, $pass, $argv[8]), PREFIX);
    $a = json_decode($argv[10], true);
    usleep(max(0, (int) (((float) $argv[9] - microtime(true)) * 1e6)));
    echo json_encode(give($db, $a));
    exit;
}

$part = $argv[6];
$name = 'test_groddle_hallguests_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ($manifest['tables'] as $t => $cols) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy', DI => 'Zz Di', ED => 'Zz Ed', DI2 => 'Zz Dido', LOW => 'Zz Low'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        $state = ['inventory' => (object) ($id === BEA ? ['plank' => 40, 'cherry' => 5] : []), 'player' => ['currants' => 100], 'systems' => ['features' => []]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at, level) VALUES (?, ?, 1, ?, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now), $id === LOW || $id === DI2 ? 2 : 5]);
    }
    $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at) VALUES (?, ?, ?)', [DI2, DI, $at($now)]);
    $group = static function (string $gname, string $mode, string $job) use ($db, $at, $now): int {
        $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (name, name_key, description, mode, created_by, created_at) VALUES (?, ?, '', ?, ?, ?)", [$gname, strtolower($gname), $mode, ADA, $at($now)]);
        $gid = $db->insertId();
        foreach ([ADA => ['admin', 1], BEA => ['officer', 1], CY => ['member', 0]] as $id => [$role, $may]) {
            $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . ' (group_id, user_id, role, decorate, joined_at) VALUES (?, ?, ?, ?, ?)', [$gid, $id, $role, $may, $at($now)]);
        }
        $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES (?, ?, ?, ?, 200, 'built', ?, ?)", ["c-{$gid}", $job, $gid, ADA, $at($now), $at($now)]);
        return $gid;
    };
    $sun = $group('Sunday Club', 'public', '692');
    $quiet = $group('Quiet Ones', 'private', '697');
    $caps = Capabilities::fromDb($db);
    $server = new Fake(['*' => ['status' => 'ok']]);
    $call = static function (string $class, int $as, Method $m, string $path, string $fn, array $args, array $body = [], array $headers = []) use ($db, $site, $caps, $server): array {
        $r = new Request($m, $path, [], $headers, [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
        $h = new $class(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', 'token-' . $as), $server->http()));
        try {
            $a = $h->{$fn}($r, ...$args);
            return ['status' => $a->status, 'body' => json_decode($a->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $op = static fn (string $p): string => $p . '-' . bin2hex(random_bytes(8));
    $view = static fn (int $as, int $gid): array => $call(HallSocial::class, $as, Method::Get, "/groddle/v1/halls/{$gid}", 'show', [(string) $gid])['body'];

    if ($part === 'free') {
        $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
        $has = static fn (int $id, string $c = 'plank'): int => (int) (((array) ($ledger->peek($id)['items'] ?? []))[$c] ?? 0);
        $purse = static fn (int $id): int => (int) ($ledger->peek($id)['currants'] ?? 100);
        $path = static fn (int $uid, string $what = ''): string => "/groddle/v1/halls/{$sun}/boxes/{$uid}" . ($what === '' ? '' : "/{$what}");
        $stock = static fn (int $as, int $uid, string $c, int $n) => $call(HallSocial::class, $as, Method::Post, $path($uid, 'stock'), 'stockRoute', [(string) $sun, (string) $uid], ['op' => $op('hb'), 'class' => $c, 'n' => $n]);
        $price = static fn (int $as, int $uid, array $b) => $call(HallSocial::class, $as, Method::Put, $path($uid), 'priceRoute', [(string) $sun, (string) $uid], $b);
        $sdb = static function (array $b) use ($call): array {
            $h = [ServiceCall::HEADER => ServiceCall::sign('POST', HallSocial::ROUTE_SDB, time(), bin2hex(random_bytes(8)), json_encode($b), SECRET)];
            return $call(HallSocial::class, 0, Method::Post, HallSocial::ROUTE_SDB, 'buyRoute', [], $b, $h);
        };
        $take = static fn (int $who, int $n, ?string $o = null, array $more = ['free' => true]): array => $sdb(['op' => $o ?? $op('hsdb'), 'buyer' => $who, 'group' => $sun, 'uid' => 1, 'count' => $n, 'price' => 0] + $more);
        $notes = static fn (): array => array_values(array_filter(array_map(static fn ($o): ?string => json_decode((string) $o->body, true)['text'] ?? null, $server->sent())));
        $rowOf = static fn (int $uid): array => $db->row('SELECT class_tsid, stock, price, free_limit, income, stocked_by FROM ' . $db->table(HallSocial::BOXES_TABLE) . ' WHERE group_id = ? AND uid = ?', [$sun, $uid]);

        $out['stock'] = $stock(BEA, 1, 'plank', 12);
        $out['gives'] = $view(DI, $sun)['gives'];
        $out['unpriced'] = $take(DI, 1);
        $out['bad'] = [$price(BEA, 1, ['price' => 0, 'free' => 6])['status'], $price(BEA, 1, ['price' => 0, 'free' => -1])['status'], $price(BEA, 1, ['price' => 0, 'free' => '1'])['status'], $price(BEA, 1, ['price' => 5, 'free' => 1])['status'], $price(CY, 1, ['price' => 0, 'free' => 1])['status'], $price(DI, 1, ['price' => 0, 'free' => 1])['status']];
        $out['give'] = $price(BEA, 1, ['price' => 0, 'free' => 2]);
        $out['seenByDi'] = $view(DI, $sun)['boxes'][0];
        $out['oldGame'] = $take(DI, 1, null, []);
        $out['freeWithPrice'] = $sdb(['op' => $op('hsdb'), 'buyer' => DI, 'group' => $sun, 'uid' => 1, 'count' => 1, 'price' => 3, 'free' => true]);
        $o = $op('hsdb');
        $out['take'] = $take(DI, 1, $o);
        $out['again'] = $take(DI, 1, $o);
        $out['againAsBuy'] = $take(DI, 1, $o, []);
        $out['othersOp'] = $take(ED, 1, $o);
        $out['more'] = $take(DI, 50);
        $out['done'] = $take(DI, 1);
        $out['alt'] = $take(DI2, 1);
        $out['di'] = [$has(DI), $purse(DI)];
        $out['seenAfter'] = $view(DI, $sun)['boxes'][0];
        $out['tomorrow'] = give($db, ['op' => $op('hsdb'), 'me' => DI, 'gid' => $sun, 'uid' => 1, 'n' => 1, 'now' => time() + 86400]);
        $out['trade'] = $db->rows('SELECT a_id, a_gave, b_gave, status FROM ' . $db->table(Ledger::TRADES) . ' WHERE trade_id = ?', [$o]);

        // A price ends the giving (an older game sends only the price).
        $out['priced'] = $price(BEA, 1, ['price' => 4]);
        $out['pricedRow'] = $rowOf(1);
        $out['takePriced'] = $take(ED, 1);
        $out['sold'] = $sdb(['op' => $op('hsdb'), 'buyer' => ED, 'group' => $sun, 'uid' => 1, 'count' => 1, 'price' => 4]);
        $out['giveAgain'] = $price(BEA, 1, ['price' => 0, 'free' => 5])['status'];
        $out['stopped'] = $price(BEA, 1, ['price' => 0])['status'];
        $out['afterStop'] = [$rowOf(1), $view(DI, $sun)['boxes'][0]];
        $price(BEA, 1, ['price' => 0, 'free' => 5]);
        // Restocking gives no second share: today's count stays with the box.
        $stock(BEA, 1, 'plank', 3);
        $out['restocked'] = $take(DI, 5);

        // The last one, eight takers at once: one gets it, and the box's old takings go to its stocker once.
        $db->execute('UPDATE ' . $db->table(HallSocial::BOXES_TABLE) . ' SET stock = 1, income = 9 WHERE group_id = ? AND uid = 1', [$sun]);
        $race = static function (array $jobs) use ($argv, $name): array {
            $start = microtime(true) + 1.2;
            $ini = array_merge(...array_map(static fn (string $e): array => ['-d', $e], getenv('HALL_GUESTS_INI') ? explode(' ', (string) getenv('HALL_GUESTS_INI')) : []));
            $procs = [];
            foreach ($jobs as $a) {
                $pipes = [];
                $procs[] = [proc_open([PHP_BINARY, ...$ini, $argv[0], $argv[1], $argv[2], $argv[3], $argv[4], $argv[5], 'free', 'worker', $name, (string) $start, json_encode($a)], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes), $pipes];
            }
            $got = [];
            foreach ($procs as [$p, $pipes]) {
                $text = stream_get_contents($pipes[1]) . stream_get_contents($pipes[2]);
                proc_close($p);
                $a = json_decode($text, true);
                $got[] = is_array($a) ? $a['status'] . ':' . ($a['n'] ?? $a['why'] ?? '') . (empty($a['again']) ? '' : ':again') : $text;
            }
            sort($got);
            return $got;
        };
        $before = [$has(ED), $has(ADA), $has(CY), $has(LOW), $purse(BEA)];
        $out['last'] = $race(array_map(static fn (int $i): array => ['op' => $op('hsdb'), 'me' => [ED, ADA, CY, LOW][$i % 4], 'gid' => $sun, 'uid' => 1, 'n' => 1], range(0, 7)));
        $after = [$has(ED), $has(ADA), $has(CY), $has(LOW), $purse(BEA)];
        $out['lastGot'] = [array_sum(array_slice($after, 0, 4)) - array_sum(array_slice($before, 0, 4)), $after[4] - $before[4]];
        $out['lastRow'] = $rowOf(1);
        // One request sent eight times at once: one take.
        $stock(BEA, 2, 'cherry', 5);
        $price(BEA, 2, ['price' => 0, 'free' => 2]);
        $same = $op('hsdb');
        $out['same'] = $race(array_fill(0, 8, ['op' => $same, 'me' => ED, 'gid' => $sun, 'uid' => 2, 'n' => 2]));
        $out['sameGot'] = [$has(ED, 'cherry'), (int) $rowOf(2)['stock']];
        // Eight different requests by one player at once: never past the day's number.
        $out['burst'] = $race(array_map(static fn (int $i): array => ['op' => $op('hsdb'), 'me' => CY, 'gid' => $sun, 'uid' => 2, 'n' => 1], range(0, 7)));
        $out['burstGot'] = [$has(CY, 'cherry'), (int) $rowOf(2)['stock']];
        $out['notes'] = $notes();
        // The box released: what is left goes back, and it gives nothing away.
        $stock(BEA, 3, 'cherry', $has(BEA, 'cherry') ?: 1);
        $price(BEA, 3, ['price' => 0, 'free' => 1]);
        $stock(BEA, 4, 'plank', 2);
        $price(BEA, 4, ['price' => 0, 'free' => 1]);
        $out['release'] = $call(HallSocial::class, ADA, Method::Post, $path(4, 'release'), 'releaseRoute', [(string) $sun, '4'], ['op' => $op('hbr')])['status'];
        $out['releasedRow'] = $rowOf(4);
    } elseif ($part === 'about') {
        // I1226: what the hall's sign says of its group, and Report (GroupReports).
        $groups = $db->table(Groups::TABLE);
        $db->execute("UPDATE {$groups} SET description = 'We grow gardens.'");
        $about = static fn (int $as, int $gid): ?array => $view($as, $gid)['about'];
        $report = static fn (int $as, int $gid, string $why = '') => $call(GroupReports::class, $as, Method::Post, "/groddle/v1/groups/{$gid}/report", 'report', [(string) $gid], ['why' => $why]);
        $join = static fn (int $as, int $gid) => $call(Groups::class, $as, Method::Post, "/groddle/v1/groups/{$gid}/members", 'join', [(string) $gid]);
        $out['public'] = ['member' => $about(CY, $sun), 'outsider' => $about(DI, $sun)];
        $out['private'] = ['member' => $about(CY, $quiet), 'outsider' => $about(DI, $quiet)];
        $call(HallSocial::class, ADA, Method::Post, "/groddle/v1/halls/{$quiet}/open", 'openRoute', [(string) $quiet]);
        $seen = $view(DI, $quiet);
        $out['private'] += ['open' => $seen['about'], 'leaks' => str_contains((string) json_encode($seen), 'grow gardens') || str_contains((string) json_encode($seen), 'Quiet Ones')];
        $out['report'] = $report(DI, $sun, "Rude\nwords");
        $out['ticket'] = str_replace("Rude\nwords", 'Rude words', (string) $db->value('SELECT body FROM ' . $db->table('groddle_ticket_messages') . ' ORDER BY id DESC LIMIT 1'));
        $out['again'] = $report(DI, $sun)['body']['status'] ?? null;
        $out['alt'] = $report(DI2, $sun)['body']['status'] ?? null;
        $out['own'] = $report(ADA, $sun);
        $out['hidden'] = $report(DI, $quiet);
        $db->execute("UPDATE {$groups} SET description = 'We grow other things.' WHERE id = ?", [$sun]);
        $out['changed'] = $report(DI, $sun)['body']['status'] ?? null;
        $out['idLength'] = strlen(GroupReports::reportId(PHP_INT_MAX, 'x', 'y'));
        $out['join'] = ['public' => $join(ED, $sun)['status']];
        $db->execute("UPDATE {$groups} SET mode = 'request' WHERE id = ?", [$sun]);
        $out['request'] = ['outsider' => $about(DI, $sun)];
        $out['join'] += ['request' => $join(DI, $sun)['code'] ?? null, 'ask' => $call(Groups::class, DI, Method::Post, "/groddle/v1/groups/{$sun}/requests", 'askToJoin', [(string) $sun])['status'], 'private' => $join(DI, $quiet)['code'] ?? null];
    } elseif ($part === 'radio') {
        // I948: where the Hall Radio stands, its being put away, and who the realtime server is told may lock it.
        $put = static function (int $as, array $fixtures, array $more = []) use ($call, $view, $op, $sun): array {
            $now = $view($as, $sun);
            $a = $call(HallSocial::class, $as, Method::Put, "/groddle/v1/halls/{$sun}/decor", 'decorRoute', [(string) $sun], ['op' => $op('hd'), 'rev' => $now['rev'], 'decor' => ['fixtures' => $fixtures] + $more + $now['decor']]);
            return ['status' => $a['status'], 'code' => $a['code'] ?? null, 'fixtures' => $view($as, $sun)['decor']['fixtures'] ?? null];
        };
        $out['view'] = $view(DI, $sun)['radio'];
        $out['holdings'] = $view(ADA, $sun)['decor']['storage'];
        $out['moved'] = $put(ADA, ['vault' => 211, 'cabinet' => 372, 'guestbook' => 495, 'radio' => 900, 'radioPlat' => 'front']);
        $out['away'] = $put(ADA, ['vault' => 211, 'cabinet' => 372, 'guestbook' => 495, 'radio' => 900, 'radioPlat' => 'front', 'radioOff' => true]);
        // A game from before the radio moves the vault and says nothing of a radio.
        $out['older'] = $put(ADA, ['vault' => 300, 'cabinet' => 460]);
        $out['olderNone'] = $put(ADA, []);
        $out['bad'] = [$put(ADA, ['radio' => 'left'])['code'], $put(ADA, ['radio' => 900, 'radioOff' => 1])['code'], $put(ADA, ['radio' => 900, 'radioPlat' => 'roof'])['code'], $put(ADA, ['radio' => 900, 'radioFlip' => true])['code'], $put(ADA, ['radio2' => 5])['code']];
        // Nudgery III: a member who may only arrange moves it, and neither puts it away nor brings it out.
        $saves = $db->table(MultiplayerSave::TABLE);
        $save = json_decode((string) $db->value("SELECT data FROM {$saves} WHERE user_id = ?", [CY]), true);
        $state = json_decode($save['entries']['playerState'], true);
        $state['systems']['skills'] = ['learned' => [HallSocial::STEWARD]];
        $save['entries']['playerState'] = json_encode($state);
        $db->execute("UPDATE {$saves} SET data = ? WHERE user_id = ?", [json_encode($save), CY]);
        $out['stewardOut'] = $put(CY, ['vault' => 300, 'cabinet' => 460, 'radio' => 900, 'radioPlat' => 'front']);
        $out['out'] = $put(ADA, ['vault' => 300, 'cabinet' => 460, 'radio' => 1000, 'radioOff' => false]);
        $out['stewardMoves'] = $put(CY, ['vault' => 300, 'cabinet' => 460, 'radio' => 1100]);
        $out['stewardAway'] = $put(CY, ['vault' => 300, 'cabinet' => 460, 'radio' => 1100, 'radioOff' => true]);
        // The signed groups list the game hands the realtime server.
        foreach (['admin' => ADA, 'officer' => BEA, 'member' => CY] as $role => $as) {
            $token = $call(Groups::class, $as, Method::Get, '/groddle/v1/groups', 'mine', [])['body']['watch']['token'];
            $claims = json_decode((string) base64_decode(strtr(explode('.', $token)[0], '-_', '+/')), true);
            $out['leads'][$role] = ['g' => $claims['g'], 'o' => $claims['o'] ?? null];
        }
        $out['ids'] = Buddies::ids([$sun, $quiet]);
    } else {
        $book = static fn (int $as, int $gid) => $call(HallGuestbook::class, $as, Method::Get, "/groddle/v1/halls/{$gid}/guestbook", 'show', [(string) $gid]);
        $sign = static fn (int $as, int $gid, mixed $text) => $call(HallGuestbook::class, $as, Method::Post, "/groddle/v1/halls/{$gid}/guestbook", 'signRoute', [(string) $gid], ['text' => $text]);
        $remove = static fn (int $as, int $gid, int $page) => $call(HallGuestbook::class, $as, Method::Delete, "/groddle/v1/halls/{$gid}/guestbook/{$page}", 'removeRoute', [(string) $gid, (string) $page]);
        $report = static fn (int $as, int $gid, int $page, string $why = '') => $call(HallGuestbook::class, $as, Method::Post, "/groddle/v1/halls/{$gid}/guestbook/{$page}/report", 'report', [(string) $gid, (string) $page], ['why' => $why]);
        $seen = static fn (int $as, int $gid, int $page) => $call(HallGuestbook::class, $as, Method::Put, "/groddle/v1/halls/{$gid}/guestbook/seen", 'seenRoute', [(string) $gid], ['page' => $page]);
        $t = $db->table(HallGuestbook::TABLE);
        $out['empty'] = $book(DI, $sun);
        $out['low'] = [$sign(LOW, $sun, 'Hello'), $book(LOW, $sun)['body']['sign']];
        $out['blank'] = $sign(DI, $sun, "  \n ");
        $out['first'] = $sign(DI, $sun, "Lovely   hall!\nBack <b>Saturday</b>. \u{202e}" . str_repeat('x', 200));
        $out['twice'] = $sign(DI, $sun, 'Again');
        $out['alt'] = $sign(DI2, $sun, 'The other one');
        $out['swear'] = $sign(ED, $sun, 'What a shit hall')['body']['pages'][0]['text'] ?? null;
        $out['card'] = ['ada' => $view(ADA, $sun)['guestbook'], 'di' => $view(DI, $sun)['guestbook']];
        $a = $book(ADA, $sun)['body'];
        $out['ada'] = ['new' => $a['new'], 'fresh' => array_column($a['pages'], 'fresh'), 'remove' => array_column($a['pages'], 'remove')];
        $out['diRemove'] = array_column($book(DI, $sun)['body']['pages'], 'remove');
        $out['cyRemove'] = array_column($book(CY, $sun)['body']['pages'], 'remove');
        $ids = array_column($a['pages'], 'id');
        $out['seen'] = [$seen(ADA, $sun, 999999), $view(ADA, $sun)['guestbook'], $seen(DI, $sun, $ids[0])['body']];
        $sign(CY, $sun, 'A member says hello');
        $out['newer'] = [$view(ADA, $sun)['guestbook']['new'], $view(CY, $sun)['guestbook']['new']];
        // Reports: into the tickets, once a login, never your own.
        $out['reportOwn'] = $report(DI2, $sun, $ids[1]);
        $out['report'] = $report(CY, $sun, $ids[0], 'Rude');
        $out['reportAgain'] = $report(CY, $sun, $ids[0]);
        $out['ticket'] = $db->rows('SELECT m.body FROM ' . $db->table('groddle_ticket_messages') . ' m');
        // Removing.
        $out['removeCy'] = $remove(CY, $sun, $ids[0]);
        $out['removeWrongHall'] = $remove(ADA, $quiet, $ids[0]);
        $out['removeBea'] = array_column($remove(BEA, $sun, $ids[0])['body']['pages'] ?? [], 'id');
        $out['removedAgain'] = [$remove(BEA, $sun, $ids[0])['status'], $report(ADA, $sun, $ids[0])['status'], $sign(ED, $sun, 'Another try')['code'] ?? null];
        $out['ids'] = $ids;
        $out['ticketStill'] = str_contains((string) ($db->value('SELECT body FROM ' . $db->table('groddle_ticket_messages') . ' LIMIT 1')), 'Zz Ed');
        // Blocks: a reader's own, and the group's.
        $block = static fn (int $a, int $b) => $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [$a, $b, $at($now)]);
        $db->execute("DELETE FROM {$t} WHERE author_id = ?", [ED]);
        $block(CY, DI);
        $out['readerBlocks'] = [count($book(CY, $sun)['body']['pages']), count($book(ADA, $sun)['body']['pages'])];
        $block(CY, ED);
        $out['memberBlock'] = $book(ED, $sun)['body']['sign']['ok'];
        $block(BEA, ED);
        $out['officerBlock'] = $sign(ED, $sun, 'Hello');
        $db->execute('DELETE FROM ' . $db->table(Buddies::IGNORES));
        // Muted, then suspended.
        $db->execute('INSERT INTO ' . $db->table(Moderation::RESTRICTIONS) . " (user_id, kind, scope, created_at) VALUES (?, 'silence', 'chat', ?)", [LOW, $at($now)]);
        $out['muted'] = $sign(LOW, $sun, 'Hello')['code'] ?? null;
        $db->execute('DELETE FROM ' . $db->table(Moderation::RESTRICTIONS));
        $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET level = 3 WHERE user_id = ?', [LOW]);
        $out['level3'] = $book(LOW, $sun)['body']['sign']['ok'];
        AdminConsole::banLogin($db, DI, 'test', ADA);
        $out['banned'] = [$sign(DI2, $sun, 'Hello')['code'] ?? null, count($book(ADA, $sun)['body']['pages'])];
        // A private group's book: its members, and anyone while it is open.
        $out['private'] = [$book(ED, $quiet), $sign(ED, $quiet, 'Hello')['code'] ?? null, $book(CY, $quiet)['status'], $view(ED, $quiet)['guestbook'], $view(CY, $quiet)['guestbook']];
        $call(HallSocial::class, ADA, Method::Post, "/groddle/v1/halls/{$quiet}/open", 'openRoute', [(string) $quiet]);
        $out['privateOpen'] = [$book(ED, $quiet)['body']['group'] ?? null, $sign(ED, $quiet, 'Came to see')['status'], $view(ED, $quiet)['guestbook']];
        $out['privateReport'] = [$report(LOW, $quiet, $book(LOW, $quiet)['body']['pages'][0]['id'])['status'], str_contains((string) $db->value('SELECT body FROM ' . $db->table('groddle_ticket_messages') . ' ORDER BY id DESC LIMIT 1'), 'Quiet Ones')];
        // The newest hundred.
        $db->execute("DELETE FROM {$t}");
        for ($i = 1; $i <= 120; $i++) {
            $db->execute("INSERT INTO {$t} (group_id, author_id, login_id, day, body, created_at) VALUES (?, ?, ?, ?, ?, ?)", [$sun, CY, 5000 + $i, gmdate('Y-m-d', $now - 86400), "Line {$i}", $at($now - 86400)]);
        }
        $out['kept'] = [$sign(ED, $sun, 'The newest')['status'], count($book(ADA, $sun)['body']['pages']), (int) $db->value("SELECT COUNT(*) FROM {$t} WHERE group_id = ?", [$sun]), $book(ADA, $sun)['body']['pages'][0]['text']];
        $out['calls'] = array_values(array_filter(array_map(static fn ($o): string => (string) $o->body, $server->sent()), static fn (string $b): bool => str_contains($b, 'sign') || str_contains($b, 'guest')));
        HallSocial::release($db, $sun, '692', ADA, time());
        $out['released'] = (int) $db->value("SELECT COUNT(*) FROM {$t} WHERE group_id = ?", [$sun]);
    }
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = true;
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
