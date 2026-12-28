<?php
/**
 * The replies that wait for a release (groddle-afternoon-site src/TicketDrafts.php, src/AdminTickets.php; W190) on a
 * throwaway MariaDB database, printed as JSON (tests/console-reply-drafts.test.js). It is made and dropped here.
 *
 *   php tests/fixtures/console-reports/reply-drafts.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/groddle-console-none/');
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

use Groddle\Minn\AdminReportCredits;
use Groddle\Minn\AdminTickets;
use Groddle\Minn\Characters;
use Groddle\Minn\ContributeCredits;
use Groddle\Minn\Logins;
use Groddle\Minn\ReportCredits;
use Groddle\Minn\Team;
use Groddle\Minn\Tickets;
use Groddle\Minn\TicketStore;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\RestError;

const PREFIX = 'wp_';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_console_' . bin2hex(random_bytes(4));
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
    // Only what GET admin/tickets's legacy count reads (TicketMigration::pending): no old report posts.
    $conn->query('CREATE TABLE ' . PREFIX . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_type varchar(20) NOT NULL DEFAULT 'post', post_status varchar(20) NOT NULL DEFAULT 'publish', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    // == The people: an administrator (Iris), an extra character of the administrator's login (a
    // subscriber's role, as every extra character has), three players (one with no character name)
    // and the review account (EXCLUDED, a player's role) ==
    $person = static function (int $id, string $login, string $display, string $character, string $role) use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, $login, '$P$none', "p{$id}@groddle.test", $at($now - 86400), $display]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$role => true])]);
        if ($character !== '') {
            $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        }
    };
    $person(900, 'staff-login', 'Staff', 'Iris', 'administrator');
    $person(905, 'player-905', 'player-905', 'Ednore', 'subscriber');
    $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at) VALUES (?, ?, ?)', [905, 900, $at($now - 3600)]);
    $person(910, 'player-910', 'player-910', 'Ada', 'subscriber');
    $person(911, 'player-911', 'player-911', 'Bea', 'subscriber');
    $person(912, 'player-912', 'Cyd Display', '', 'subscriber');
    $person(54, 'player-54', 'player-54', 'Review Glitch', 'subscriber');

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array $query = [], array $body = []): Request => new Request($method, $path, $query, [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
    $seams = static fn (int $as, ?Request $r = null): Seams => new Seams($db, $site, $r ?? $request(Method::Get, '/'), Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode];
        }
    };
    $store = new TicketStore($db);
    $a = $store->open(910, 'My hat is gone.', [], $now - 9000);
    $b = $store->open(910, 'My shoes are gone.', [], $now - 8000);
    $c = $store->open(910, 'My socks are gone.', [], $now - 7000);
    $bea = $store->open(911, 'A sign is wrong.', [], $now - 6000);
    $out['ids'] = ['a' => $a, 'b' => $b, 'c' => $c, 'bea' => $bea];
    $call = static function (Method $m, string $fn, int $id, array $body = [], array $query = []) use ($request, $seams): array {
        $r = $request($m, "/groddle/v1/admin/tickets/{$id}", $query, $body);
        try {
            $t = new AdminTickets($seams(900, $r));
            $x = $fn === 'index' ? $t->index($r) : $t->{$fn}($r, (string) $id);
            return ['status' => $x->status, 'body' => json_decode($x->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'now' => $e->extra['draft']['message'] ?? null];
        }
    };
    $put = static fn (int $id, array $body): array => $call(Method::Put, 'draft', $id, $body);
    $agent = ['by' => 'agent'];
    $out['make'] = $put($a, $agent + ['message' => "Hi Ada, fixed.\n\nAustin", 'closes' => [$b, $a], 'release' => 'v0.128.0']);
    $out['thread'] = $call(Method::Get, 'show', $a)['body'];
    $out['covered'] = $call(Method::Get, 'show', $b)['body'];
    $list = $call(Method::Get, 'index', 0, [], ['status' => 'drafts'])['body'];
    $out['list'] = ['ids' => array_column($list['tickets'], 'id'), 'counts' => $list['counts'], 'first' => $list['tickets'][0]];
    $out['allCovered'] = array_filter(array_column($call(Method::Get, 'index', 0)['body']['tickets'], 'coveredBy', 'id'));
    $out['refused'] = [
        'empty' => $put($c, ['message' => "  \n "]), 'foreign' => $put($c, ['message' => 'x', 'closes' => [$c, $bea]]),
        'nonsense' => $put($c, ['message' => 'x', 'closes' => ['1 OR 1']]), 'release' => $put($c, ['message' => 'x', 'release' => 'soon']),
    ];
    $out['edit'] = $put($a, ['message' => 'Hi Ada! Fixed.', 'rev' => 1]);
    $out['agentOver'] = $put($a, $agent + ['message' => 'Hi Ada, mine.']);
    $out['agentCloses'] = $put($a, $agent + ['closes' => [$a, $b, $c]]);
    $out['stale'] = $put($a, ['message' => 'late', 'rev' => 1]);
    $out['agentRead'] = $put($a, $agent + ['message' => 'Hi Ada, all of it is fixed.', 'rev' => 3]);
    $put($a, ['hold' => true, 'email' => false]);
    $out['held'] = $call(Method::Post, 'sendDraft', $a, ['release' => true]);
    $put($a, ['hold' => false]);
    $store->add($a, 910, TicketStore::PLAYER, 'And my gloves.', $now + 60);
    $out['since'] = $call(Method::Post, 'sendDraft', $a, ['release' => true]);
    $out['sinceThread'] = $call(Method::Get, 'show', $a)['body']['draft'];
    $store->add($c, 910, TicketStore::PLAYER, 'The socks came back.', $now + 60);
    $out['send'] = $call(Method::Post, 'sendDraft', $a);
    $out['again'] = $call(Method::Post, 'sendDraft', $a);
    foreach (['a' => $a, 'b' => $b, 'c' => $c] as $n => $id) {
        $out['statuses'][$n] = $store->find($id)['status'];
    }
    $out['adminMessages'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(TicketStore::MESSAGES) . " WHERE author_role = 'admin'");
    $put($bea, ['message' => 'Hi Bea.']);
    $out['plain'] = $call(Method::Post, 'reply', $bea, ['message' => 'Hi Bea, by hand.', 'email' => false])['body'];
    $put($c, ['message' => 'Hi again.']);
    $out['dropped2'] = $call(Method::Delete, 'dropDraft', $c)['body'];
    $out['late'] = $put($c, ['message' => 'typed late', 'rev' => 1]);
    $out['left'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table('groddle_ticket_drafts'));
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = (int) $root->query("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name = '{$name}'")->fetch_row()[0] === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
