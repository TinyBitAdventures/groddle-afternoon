<?php
/**
 * calls1203 (Austin 2026-12-02, card takedown): Take down on a reported Auction House listing, from the
 * console (AdminAuctions). Runs the site repo's side against a throwaway MariaDB database and prints
 * what happened as JSON (tests/calls1203-auction-takedown.test.js): a player reports a note listed at
 * the Auction House, an administrator takes the listing down, the note goes back to its seller the way
 * a cancelled listing does (delivery, collect) with its words and writer, the report is closed, and
 * who did it and when is kept. The database is made here (test_groddle_c1203_<hex>, from the site's
 * minn.json declarations) and dropped at the end; nothing else is touched.
 *
 *   php tests/fixtures/calls1203/auction-takedown.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('n', 48));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\AdminAuctions;
use Groddle\Minn\AdminConsole;
use Groddle\Minn\GroundNotes;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerAuction;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\TicketStore;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;

const PREFIX = 'wp_';
const ADA = 7;
const BO = 9;
const CY = 11;
const DI = 13;
const ADMIN = 1;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$hex = static fn (): string => bin2hex(random_bytes(8));
$name = 'test_groddle_c1203_' . bin2hex(random_bytes(4));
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
    $now = time();
    $stamp = gmdate('Y-m-d H:i:s', $now);
    foreach ([ADMIN => 'Admin', ADA => 'Ada', BO => 'Bo', CY => 'Cy', DI => 'Di'] as $id => $n) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, display_name, user_registered) VALUES (?, ?, ?, ?)', [$id, "player-{$id}", $n, $stamp]);
        $db->execute('INSERT INTO ' . $db->table('groddle_players') . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $n, strtolower($n), $stamp]);
        // Each holds three Notes; Di owns a Butler (bag_butler.js), so a visitor can leave her a parcel.
        $state = ['inventory' => ['note' => 3], 'player' => ['currants' => 100, 'level' => 10]];
        if ($id === DI) {
            $state['systems'] = ['features' => ['butler' => ['owned' => true]]];
        }
        $data = json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $data, $stamp]);
    }

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $as = static function (int $who, Method $method, string $path, array $body, callable $call) use ($seams): array {
        $r = new Request($method, $path, [], [], [], $body === [] ? '' : (string) json_encode($body), true, 'groddle.test');
        try {
            $res = $call($seams($who, $r), $r);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $t = $db->table(LedgerAuction::TABLE);
    $future = gmdate('Y-m-d H:i:s', $now + 3600);
    $listed = 'd000000000000001';
    $db->execute("INSERT INTO {$t} (id, seller_id, class_tsid, count, cost, tag, status, created_at, expires_at) VALUES (?, ?, 'note', 1, 25, ?, 'active', ?, ?)", [$listed, BO, GroundNotes::stored('Rude', 'Mean words', ADA, false), $stamp, $future]);
    $db->execute("INSERT INTO {$t} (id, seller_id, class_tsid, count, cost, tag, status, buyer_id, created_at, expires_at, ended_at) VALUES ('d000000000000002', ?, 'note', 1, 9, ?, 'bought', ?, ?, ?, ?)", [BO, GroundNotes::stored('Sold', 'Gone', ADA, false), DI, $stamp, $future, $stamp]);
    $report = static fn (int $who, string $id) => $as($who, Method::Post, "/groddle/v1/auctions/{$id}/report", ['why' => 'mean'], static fn (Seams $s, Request $r) => (new LedgerAuction($s))->report($r, $id));
    $out['report'] = $report(CY, $listed);
    $out['report2'] = $report(DI, $listed);
    $ticket = (int) ($out['report']['ticket'] ?? 0);
    // The console's thread of that report (AdminTickets thread "auctionReport").
    $ctx = TicketStore::contextOf((array) (new TicketStore($db))->find($ticket));
    $out['threadBefore'] = AdminAuctions::forContext($db, $ctx);
    $out['threadOther'] = AdminAuctions::forContext($db, ['page' => 'ground-note:drop-1']);

    $takedown = static fn (int $who, mixed $id) => $as($who, Method::Post, '/groddle/v1/admin/auction_takedown', ['id' => $id], static fn (Seams $s, Request $r) => (new AdminAuctions($s))->takeDown($r));
    $out['takedown'] = $takedown(ADMIN, $listed);
    $out['again'] = $takedown(ADMIN, $listed);
    $out['sold'] = $takedown(ADMIN, 'd000000000000002');
    $out['gone'] = $takedown(ADMIN, 'e000000000000009');
    $out['bad'] = $takedown(ADMIN, 'nope');
    $out['row'] = $db->row("SELECT status, deliver_to, removed_by, removed_at IS NOT NULL AS stamped, ended_at IS NOT NULL AS ended, deliver_at > ended_at AS later FROM {$t} WHERE id = ?", [$listed]);
    $out['tickets'] = $db->rows('SELECT id, status, closed_by FROM ' . $db->table(TicketStore::TABLE) . ' ORDER BY id');
    $out['actions'] = $db->rows('SELECT admin_user_id, player_user_id, kind, detail FROM ' . $db->table(AdminConsole::ACTIONS));
    $out['threadAfter'] = AdminAuctions::forContext($db, $ctx);
    $out['reportAfter'] = $report(ADA, $listed);
    // The seller: as a cancelled listing, back by mail with the note's words and writer.
    $mine = static fn () => $as(BO, Method::Get, '/groddle/v1/auctions/mine', [], static fn (Seams $s, Request $r) => (new LedgerAuction($s))->mine($r));
    $m = $mine();
    $out['sellerEnded'] = array_values(array_map(static fn (array $a): array => [$a['id'], $a['status']], $m['ended'] ?? []));
    $out['sellerDelivery'] = $m['deliveries'][0] ?? null;
    // A listing the seller cancelled themselves comes back with no why.
    $db->execute("INSERT INTO {$t} (id, seller_id, class_tsid, count, cost, tag, status, created_at, expires_at) VALUES ('d000000000000003', ?, 'cherry', 2, 4, NULL, 'active', ?, ?)", [BO, $stamp, $future]);
    $as(BO, Method::Post, '/groddle/v1/auctions/d000000000000003/cancel', [], static fn (Seams $s, Request $r) => (new LedgerAuction($s))->cancel($r, 'd000000000000003'));
    $m = $mine();
    $out['ownCancel'] = array_values(array_filter($m['deliveries'] ?? [], static fn (array $d): bool => $d['id'] === 'd000000000000003'))[0] ?? null;
    $out['early'] = $as(BO, Method::Post, "/groddle/v1/auctions/{$listed}/collect", [], static fn (Seams $s, Request $r) => (new LedgerAuction($s))->collect($r, $listed));
    $db->execute("UPDATE {$t} SET deliver_at = ? WHERE id = ?", [gmdate('Y-m-d H:i:s', $now - 1), $listed]);
    $out['collect'] = $as(BO, Method::Post, "/groddle/v1/auctions/{$listed}/collect", [], static fn (Seams $s, Request $r) => (new LedgerAuction($s))->collect($r, $listed));
    $out['texts'] = [AdminAuctions::doneText('Bo', 2), AdminAuctions::endedText('sold')];
    $ref = new ReflectionMethod(AdminAuctions::class, 'takeDown');
    $policy = $ref->getAttributes(Minn\Http\Route::class)[0]->newInstance()->policy;
    $out['policy'] = [$policy->access->name, $policy->cap];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['droppedDb'] = true;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
