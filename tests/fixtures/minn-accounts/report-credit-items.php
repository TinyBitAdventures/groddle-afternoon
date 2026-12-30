<?php
/**
 * Several scored things in one report (Austin 2026-12-30; groddle-afternoon-site src/ReportCredits.php,
 * src/AdminReportCredits.php, src/AdminTickets.php, src/Tickets.php): the routes themselves, on a throwaway
 * MariaDB database test_groddle_items_<hex> built from minn.json and dropped at the end. Prints JSON.
 *
 *   php report-credit-items.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('a', 32));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});

use Groddle\Minn\AdminReportCredits;
use Groddle\Minn\AdminTickets;
use Groddle\Minn\Characters;
use Groddle\Minn\ReportCredits;
use Groddle\Minn\Tickets;
use Groddle\Minn\TicketStore;
use Minn\Auth\Capabilities;
use Minn\Auth\Roles;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Content\Users;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;

$try = static function (callable $fn): array {
    try {
        return ['ok' => $fn()];
    } catch (Minn\RestError $e) {
        return ['code' => $e->errorCode, 'status' => $e->status];
    }
};

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
const PREFIX = 'wp_';
const ADMIN_ID = 1;
const ADA = 10;
const BO = 20;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_items_' . bin2hex(random_bytes(4));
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

    $conn->query('CREATE TABLE ' . PREFIX . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_type varchar(20) NOT NULL DEFAULT 'post', post_status varchar(20) NOT NULL DEFAULT 'publish', post_author bigint(20) unsigned NOT NULL DEFAULT 0, PRIMARY KEY (ID))");

    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $stamp = gmdate('Y-m-d H:i:s');
    $users = new Users($db);
    foreach ([ADMIN_ID => ['Admin', 'administrator'], ADA => ['Ada', 'subscriber'], BO => ['Bo', 'subscriber']] as $id => [$who, $role]) {
        $db->execute('INSERT INTO ' . $db->table('users') . " (ID, user_login, user_email, user_registered, display_name) VALUES (?, ?, ?, '2026-01-01 00:00:00', ?)", [$id, strtolower($who), strtolower($who) . '@groddle.test', $who]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $who, strtolower($who), $stamp]);
        $users->setMeta($id, PREFIX . 'capabilities', Roles::serializeSingle($role));
    }
    $tickets = $db->table(TicketStore::TABLE);
    $ticket = static function (int $id, int $player, array $context) use ($db, $tickets): void {
        $at = '2026-12-01 10:00:00';
        $db->execute("INSERT INTO {$tickets} (id, player_user_id, status, subject, created_at, updated_at, last_message_at, context) VALUES (?, ?, 'closed', ?, ?, ?, ?, ?)", [$id, $player, "Ticket {$id}", $at, $at, $at, (string) json_encode($context)]);
    };

    $caps = Capabilities::fromDb($db);
    /** Calls a route's method as someone; its JSON, or the refusal. */
    $call = static function (string $class, string $fn, int $as, Method $method, array $body = [], array $ids = [], array $query = []) use ($db, $site, $caps): array {
        $req = new Request($method, '/groddle/v1/test', $query, [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
        $seams = new Seams($db, $site, $req, Reader::forUser($as, $caps, '', 'token'));
        try {
            return json_decode((new $class($seams))->{$fn}($req, ...array_map(strval(...), $ids))->body, true);
        } catch (Minn\RestError $e) {
            return ['code' => $e->errorCode, 'status' => $e->status];
        }
    };
    $credits = new ReportCredits($db);
    $add = static fn (int $id, array $b): array => $call(AdminReportCredits::class, 'addItem', ADMIN_ID, Method::Post, $b, [$id]);
    $change = static fn (int $id, int $item, array $b): array => $call(AdminReportCredits::class, 'changeItem', ADMIN_ID, Method::Put, $b, [$id, $item]);
    $drop = static fn (int $id, int $item): array => $call(AdminReportCredits::class, 'dropItem', ADMIN_ID, Method::Delete, [], [$id, $item]);
    $brief = static fn (array $r): array => isset($r['code']) ? $r : ['items' => array_map(static fn (array $i): array => [$i['kind'], $i['points'], $i['labTested'], $i['reason'], $i['shown']], $r['items']), 'credit' => $r['credit'] === null ? null : [$r['credit']['points'], $r['credit']['labs'], $r['credit']['worth'], $r['credit']['kind'], $r['credit']['reason']], 'total' => $r['total'], 'text' => $r['text'] ?? ''];
    $mine = static fn (int $id): mixed => $call(Tickets::class, 'show', ADA, Method::Get, [], [$id])['credit'];
    $listed = static fn (string $credit = ''): array => array_column($call(AdminTickets::class, 'index', ADMIN_ID, Method::Get, [], [], $credit === '' ? [] : ['credit' => $credit])['tickets'], 'credit', 'id');

    // One report with four things in it: a fix, an idea that shipped, a Lab fix, and one still waiting.
    $ticket(700, ADA, []);
    $out['first'] = $brief($add(700, ['kind' => 'bug_fixed', 'reason' => 'A gift keeps the repair', 'refs' => ['v0.129.0']]));
    $add(700, ['kind' => 'improvement_shipped', 'reason' => 'The Map remembers']);
    $add(700, ['kind' => 'bug_fixed', 'reason' => 'The loom asks for wool', 'lab_tested' => true]);
    $four = $add(700, ['reason' => 'The mail sound is loud']);
    $out['four'] = $brief($four);
    $out['mineFour'] = $mine(700);
    $out['unscoredWaiting'] = [$credits->unscoredCount(), array_map(static fn (array $r): int => (int) $r['id'], $credits->unscored())];
    $ids = array_column($four['items'], 'id');
    $out['scoredLast'] = $brief($change(700, $ids[3], ['kind' => 'none', 'reason' => 'The mail sound follows Settings']));
    $out['mineNone'] = count($mine(700)['items']);
    $out['unscoredAfter'] = $credits->unscoredCount();
    $out['putRefused'] = $call(AdminReportCredits::class, 'save', ADMIN_ID, Method::Put, ['kind' => 'bug_fixed', 'reason' => 'One score'], [700]);
    $out['dropLab'] = $brief($drop(700, $ids[2]));
    $out['dropAgain'] = $drop(700, $ids[2]);

    // An old score: one row, no items. It reads as one item, its line is not the player's to read, and it stays when another joins it.
    $ticket(701, ADA, []);
    $call(AdminReportCredits::class, 'save', ADMIN_ID, Method::Put, ['kind' => 'bug_fixed', 'points' => 5, 'reason' => 'Three things at once', 'lab_tested' => true], [701]);
    $out['oldRows'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(ReportCredits::ITEMS) . ' WHERE ticket_id = 701');
    $out['old'] = $brief($call(AdminReportCredits::class, 'show', ADMIN_ID, Method::Get, [], [701]));
    $out['oldId'] = $credits->items(701)[0]['id'];
    $out['mineOld'] = $mine(701);
    $out['oldJoined'] = $brief($add(701, ['kind' => 'partial_or_clue', 'reason' => 'A clue']));
    $out['oldStale'] = $change(701, 0, ['kind' => 'bug_fixed', 'reason' => 'x']);
    // Another report's item is not this one's to change.
    $out['crossed'] = [$change(701, $ids[0], ['kind' => 'none', 'reason' => 'x']), $drop(701, $ids[0])];
    $ticket(702, ADA, []);
    $call(AdminReportCredits::class, 'save', ADMIN_ID, Method::Put, ['kind' => 'bug_fixed', 'reason' => 'Old and changed'], [702]);
    $out['oldChanged'] = $brief($change(702, 0, ['kind' => 'safety_fix', 'reason' => 'Kept saves safe']));
    $out['oldGone'] = $brief($drop(702, $credits->items(702)[0]['id']));

    // The agent's proposal, thing by thing: its lines are the team's until an administrator shows them.
    $ticket(703, BO, []);
    $out['agent'] = $brief($call(AdminReportCredits::class, 'save', ADMIN_ID, Method::Put, ['by' => 'agent', 'items' => [['kind' => 'bug_fixed', 'reason' => 'One'], ['kind' => 'improvement_shipped', 'reason' => 'Two']]], [703]));
    $out['agentAgain'] = $call(AdminReportCredits::class, 'save', ADMIN_ID, Method::Put, ['by' => 'agent', 'items' => [['kind' => 'none', 'reason' => 'One']]], [703]);
    $out['badItems'] = [$add(703, ['kind' => 'great', 'reason' => 'x']), $add(703, ['kind' => 'bug_fixed', 'reason' => ' ']), $add(703, ['reason' => '']), $add(703, ['reason' => 'x', 'shown' => 'yes']), $add(9999, ['reason' => 'x']),
        $call(AdminReportCredits::class, 'save', ADMIN_ID, Method::Put, ['items' => 'x'], [703]), $call(AdminReportCredits::class, 'save', ADMIN_ID, Method::Put, ['items' => []], [702])];
    foreach (range(1, 25) as $i) {
        $last = $add(703, ['reason' => "Thing {$i}"]);
    }
    $out['full'] = [$last, count($credits->items(703))];

    // Lists: the console's rows and filter, the player's rows and total; someone else's report stays theirs.
    $out['listAll'] = $listed();
    $out['listNone'] = array_keys($listed('none'));
    $out['listScored'] = array_keys($listed('scored'));
    $page = $call(Tickets::class, 'index', ADA, Method::Get);
    $out['mineList'] = [array_column($page['tickets'], 'credit', 'id'), $page['credits']];
    $out['notMine'] = $call(Tickets::class, 'show', BO, Method::Get, [], [700]);
    $out['totals'] = array_map(static fn (array $t): array => [$t['id'], $t['points'], $t['reports']], $credits->totals());
    $out['loginPoints'] = $credits->loginPoints(ADA);
    $out['log'] = array_map(static fn (array $r): array => json_decode((string) $r['detail'], true), $db->rows("SELECT detail FROM {$db->table('groddle_admin_actions')} WHERE kind = 'credit' ORDER BY id ASC LIMIT 6"));
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
