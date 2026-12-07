<?php
/**
 * Runs each report message's own context (#1000 follow-up, 2026-12-06; groddle-afternoon-site
 * src/TicketStore.php, Tickets.php, AdminTickets.php) against a throwaway MariaDB database and prints what
 * happened as JSON (tests/ticket-message-context-1000.test.js). The database (test_groddle_msgctx_<hex>:
 * users, usermeta, options and every table of the site's minn.json) is made here and dropped at the end;
 * nothing else is touched.
 *
 *   php tests/fixtures/ticket-message-context/ticket-message-context.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/groddle-msgctx-none/');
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

use Groddle\Minn\AdminTickets;
use Groddle\Minn\Characters;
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

$name = 'test_groddle_msgctx_' . bin2hex(random_bytes(4));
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
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $person = static function (int $id, string $login, string $character, string $role) use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, $login, '$P$none', "p{$id}@groddle.test", $at($now - 86400), $login]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$role => true])]);
        if ($character !== '') {
            $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        }
    };
    $person(900, 'staff-login', 'Zz Staff', 'administrator');
    $person(910, 'player-910', 'Ada', 'subscriber');

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array $body = []): Request => new Request($method, $path, [], [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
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
    $gpu = static fn (int $restores): string => "webgpu · max texture 8192 · restores {$restores} · probe ok";

    // == The game: a new report, then a reply after the graphics card reset, then a reply from an older game (no context) ==
    $r = $request(Method::Post, '/groddle/v1/tickets', ['message' => 'The street went black.', 'context' => ['gpu' => $gpu(0), 'screen' => '1440x900', 'build' => 'b1', 'agent' => 'Test/1', 'street' => 'GA5', 'unknown' => 'dropped']]);
    $made = $answer(static fn (): Response => (new Tickets($seams(910, $r)))->create($r));
    $id = (int) ($made['body']['id'] ?? 0);
    $r = $request(Method::Post, "/groddle/v1/tickets/{$id}/messages", ['message' => 'It came back after a while.', 'context' => ['gpu' => $gpu(1), 'screen' => '1440x900', 'build' => 'b2', 'errors' => ['one']]]);
    $out['reply'] = $answer(static fn (): Response => (new Tickets($seams(910, $r)))->reply($r, (string) $id));
    $r = $request(Method::Post, "/groddle/v1/tickets/{$id}/messages", ['message' => 'From an older game.']);
    $answer(static fn (): Response => (new Tickets($seams(910, $r)))->reply($r, (string) $id));
    $r = $request(Method::Post, "/groddle/v1/tickets/{$id}/messages", ['message' => 'Odd context.', 'context' => 'not an object']);
    $answer(static fn (): Response => (new Tickets($seams(910, $r)))->reply($r, (string) $id));
    $store->add($id, 900, TicketStore::ADMIN, 'Thanks, looking.', $now + 5);
    $out['stored'] = array_map(static fn (array $m): ?string => $m['context'], $db->rows('SELECT context FROM ' . $db->table(TicketStore::MESSAGES) . ' WHERE ticket_id = ? ORDER BY id', [$id]));

    // == A report from before schema 0.5.88: no message has a context of its own ==
    $old = $store->open(910, 'An old report.', ['gpu' => 'webgl · restores 0', 'screen' => '800x600'], $now - 7200);
    $store->add($old, 910, TicketStore::PLAYER, 'An old reply.', $now - 7000);
    $db->execute('UPDATE ' . $db->table(TicketStore::MESSAGES) . ' SET context = NULL WHERE ticket_id = ?', [$old]);

    $show = static function (int $as, int $ticket, bool $admin) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, ($admin ? '/groddle/v1/admin/tickets/' : '/groddle/v1/tickets/') . $ticket);
        return $answer(static fn (): Response => $admin ? (new AdminTickets($seams($as, $r)))->show($r, (string) $ticket) : (new Tickets($seams($as, $r)))->show($r, (string) $ticket));
    };
    $pick = static fn (array $a): array => ['status' => $a['status'], 'context' => $a['body']['context'] ?? null, 'messages' => array_map(static fn (array $m): array => ['author' => $m['author'], 'body' => $m['body'], 'hasKey' => array_key_exists('context', $m), 'context' => $m['context'] ?? null], $a['body']['messages'] ?? [])];
    $out['admin'] = $pick($show(900, $id, true));
    $out['adminOld'] = $pick($show(900, $old, true));
    $out['player'] = $pick($show(910, $id, false));
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = (int) $root->query("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name = '{$name}'")->fetch_row()[0] === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
