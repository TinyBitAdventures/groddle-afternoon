<?php
/**
 * notes2 (Austin 2026-12-02): a note keeps its real writer whoever hands it on. Runs the site repo's
 * side against a throwaway MariaDB database and prints what happened as JSON
 * (tests/note-writers-notes2.test.js): a realtime trade (LedgerService, NoteTrail), a give
 * (LedgerGift), a Butler parcel (ButlerParcels), a drop after any of them (GroundNotes::settledTag),
 * a letter and an auction delivery (NoteTrail::handedOn), and Report on a note listed at the Auction
 * House (LedgerAuction::report). The database is made here (test_groddle_notes2_<hex>, from the site's
 * minn.json declarations) and dropped at the end; nothing else is touched.
 *
 *   php tests/fixtures/notes2/note-writers.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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

use Groddle\Minn\ButlerParcels;
use Groddle\Minn\GroundNotes;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerAuction;
use Groddle\Minn\LedgerGift;
use Groddle\Minn\LedgerMail;
use Groddle\Minn\LedgerService;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\NoteTrail;
use Groddle\Minn\ServiceCall;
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

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$hex = static fn (): string => bin2hex(random_bytes(8));
$name = 'test_groddle_notes2_' . bin2hex(random_bytes(4));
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
    foreach ([ADA => 'Ada', BO => 'Bo', CY => 'Cy', DI => 'Di'] as $id => $n) {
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
    // As the realtime server posts it: signed with the shared secret.
    $signed = static function (string $route, array $body, callable $call) use ($seams): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        try {
            $res = $call($seams(0, $r), $r);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $as = static function (int $who, Method $method, string $path, array $body, callable $call) use ($seams): array {
        $r = new Request($method, $path, [], [], [], $body === [] ? '' : (string) json_encode($body), true, 'groddle.test');
        try {
            $res = $call($seams($who, $r), $r);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $trade = static function (int $a, int $b, array $aGives) use ($signed, $hex): array {
        return $signed(LedgerService::TRADE, ['trade' => 'n2' . substr($hex(), 0, 10), 'ids' => [$a, $b], 'gave' => [['items' => $aGives, 'currants' => 0], ['items' => [], 'currants' => 0]]],
            static fn (Seams $s, Request $r) => (new LedgerService($s))->trade($r));
    };
    $note = static fn (string $title, string $body, int $author): array => ['c' => 'note', 'n' => 1, 't' => ['title' => $title, 'body' => $body, 'author' => $author]];
    $writerOf = static fn (array $answer): mixed => $answer['gave'][0]['items'][0]['t']['author'] ?? 'none';

    // —— A trade: Ada's own note to Bo, then Bo trades it on to Cy naming Ada ——
    $out['adaToBo'] = $writerOf($trade(ADA, BO, [$note('Map', 'Go left', 0)]));
    $out['boToCy'] = $writerOf($trade(BO, CY, [$note('Map', 'Go left', ADA)]));
    // Bo names Di on words Di never handed him: the site names Bo.
    $out['boLies'] = $writerOf($trade(BO, CY, [$note('Fake', 'Di wrote this', DI)]));
    // A changed word is not Ada's very words.
    $out['boEdits'] = $writerOf($trade(BO, CY, [$note('Map', 'Go right', ADA)]));
    // The trade record keeps the writer it found, as the site's own word for the next hand.
    $rec = $db->value('SELECT a_gave FROM ' . $db->table(Ledger::TRADES) . " WHERE a_id = ? AND b_id = ? AND a_gave LIKE '%Go left%' AND status = 'settled'", [BO, CY]);
    $out['boToCyStored'] = json_decode((string) $rec, true)['items'][0]['t'] ?? null;

    // A trade row a site from before kept as the server sent it (the giver's claim, never checked) is no record.
    $db->execute('INSERT INTO ' . $db->table(Ledger::TRADES) . " (trade_id, status, a_id, b_id, a_gave, b_gave, created_at) VALUES ('n2old0000001', 'settled', ?, ?, ?, '{\"items\":[],\"currants\":0}', ?)", [DI, BO, json_encode(['items' => [$note('Old', 'Claim', ADA)], 'currants' => 0]), $stamp]);
    $out['oldClaimRow'] = NoteTrail::handedOn($db, BO, ADA, 'Old', 'Claim');

    // —— A drop after a trade: the site's reachedBy now knows trades (the shared1202 sibling) ——
    $claim = GroundNotes::claim(['title' => 'Map', 'body' => 'Go left', 'author' => ADA]);
    $out['cyDropsAdas'] = json_decode(GroundNotes::settledTag($db, CY, $claim), true)['author'] ?? null;

    // —— A give: Cy gives Ada's note to Di ——
    $gift = 'gift-' . $hex();
    $out['give'] = $signed(LedgerGift::ROUTE, ['op' => $gift, 'from' => CY, 'to' => DI, 'gave' => ['items' => [['c' => 'note', 'n' => 1]], 'currants' => 0], 'box' => false, 'note' => ['title' => 'Map', 'body' => 'Go left', 'author' => ADA]],
        static fn (Seams $s, Request $r) => (new LedgerGift($s))->give($r));
    $out['giveAgain'] = $signed(LedgerGift::ROUTE, ['op' => $gift, 'from' => CY, 'to' => DI, 'gave' => ['items' => [['c' => 'note', 'n' => 1]], 'currants' => 0], 'box' => false, 'note' => ['title' => 'Map', 'body' => 'Go left', 'author' => ADA]],
        static fn (Seams $s, Request $r) => (new LedgerGift($s))->give($r));
    $out['giftRow'] = $db->row('SELECT from_id, note_author FROM ' . $db->table(LedgerGift::TABLE) . ' WHERE id = ?', [$gift]);
    $out['diGifts'] = $as(DI, Method::Get, '/groddle/v1/gifts', [], static fn (Seams $s, Request $r) => (new LedgerGift($s))->mine($r));
    // A load that missed it puts Ada's note in Di's carried notes, written by Ada.
    $entries = json_decode((string) $db->value('SELECT data FROM ' . $db->table(MultiplayerSave::TABLE) . ' WHERE user_id = ?', [DI]), true)['entries'];
    $applied = LedgerGift::catchUp($db, $entries, DI, ['trade' => $gift, 'gave' => ['items' => [], 'currants' => 0], 'got' => ['items' => ['note' => 1], 'currants' => 0]]);
    $carried = json_decode($applied['playerState'], true)['systems']['features']['street-furniture']['carried'] ?? [];
    $out['diCarried'] = end($carried) ?: null;
    // A give of a note Cy names someone else for, with no record: Cy wrote it, as far as the site knows.
    $out['giveLie'] = $signed(LedgerGift::ROUTE, ['op' => 'gift-' . $hex(), 'from' => CY, 'to' => DI, 'gave' => ['items' => [['c' => 'note', 'n' => 1]], 'currants' => 0], 'box' => false, 'note' => ['title' => 'Hi', 'body' => 'From Bo', 'author' => BO]],
        static fn (Seams $s, Request $r) => (new LedgerGift($s))->give($r));
    // Di drops Ada's note: Ada's, through the give's record.
    $out['diDropsAdas'] = json_decode(GroundNotes::settledTag($db, DI, $claim), true)['author'] ?? null;

    // —— A Butler parcel: Bo leaves Ada's note with Di's Butler ——
    $parcel = 'butler-' . $hex();
    $out['parcel'] = $signed(ButlerParcels::ROUTE, ['op' => $parcel, 'from' => BO, 'to' => DI, 'gave' => ['items' => [$note('Map', 'Go left', ADA)], 'currants' => 0], 'text' => ''],
        static fn (Seams $s, Request $r) => (new ButlerParcels($s))->leave($r));
    $out['parcelStored'] = json_decode((string) $db->value('SELECT tag FROM ' . $db->table(ButlerParcels::TABLE) . ' WHERE id = ?', [$parcel]), true);
    $list = $as(DI, Method::Get, '/groddle/v1/butler', [], static fn (Seams $s, Request $r) => (new ButlerParcels($s))->list($r));
    $out['parcelListed'] = $list['parcels'][0]['item']['t'] ?? null;
    $take = $as(DI, Method::Post, "/groddle/v1/butler/{$parcel}/take", [], static fn (Seams $s, Request $r) => (new ButlerParcels($s))->takeOne($r, $parcel));
    $out['parcelTaken'] = $take['item']['t'] ?? $take;

    // —— A letter and an auction delivery reach the holder with the writer kept (NoteTrail::handedOn) ——
    $tag = GroundNotes::stored('Letter', 'By post', ADA, false);
    $db->execute('INSERT INTO ' . $db->table(LedgerMail::TABLE) . " (id, from_id, to_id, deliver_to, class_tsid, count, tag, status, created_at, deliver_at, collected_at) VALUES ('m000000000000001', ?, ?, ?, 'note', 1, ?, 'sent', ?, ?, NULL)", [BO, CY, CY, $tag, $stamp, $stamp]);
    $out['letterWaiting'] = NoteTrail::handedOn($db, CY, ADA, 'Letter', 'By post');
    $db->execute('UPDATE ' . $db->table(LedgerMail::TABLE) . " SET collected_at = ? WHERE id = 'm000000000000001'", [$stamp]);
    $out['letterCollected'] = NoteTrail::handedOn($db, CY, ADA, 'Letter', 'By post');
    $tag = GroundNotes::stored('Sold', 'At auction', ADA, false);
    $db->execute('INSERT INTO ' . $db->table(LedgerAuction::TABLE) . " (id, seller_id, class_tsid, count, cost, tag, status, buyer_id, created_at, expires_at, ended_at, deliver_to, deliver_at, collected_at) VALUES ('a000000000000001', ?, 'note', 1, 10, ?, 'bought', ?, ?, ?, ?, ?, ?, ?)", [BO, $tag, CY, $stamp, $stamp, $stamp, CY, $stamp, $stamp]);
    $out['auctionCollected'] = NoteTrail::handedOn($db, CY, ADA, 'Sold', 'At auction');
    $out['auctionOther'] = NoteTrail::handedOn($db, DI, ADA, 'Sold', 'At auction');

    // —— Report on a note listed at the Auction House ——
    $listed = 'b000000000000001';
    $future = gmdate('Y-m-d H:i:s', $now + 3600);
    $db->execute('INSERT INTO ' . $db->table(LedgerAuction::TABLE) . " (id, seller_id, class_tsid, count, cost, tag, status, created_at, expires_at) VALUES (?, ?, 'note', 1, 25, ?, 'active', ?, ?)", [$listed, CY, GroundNotes::stored('Rude', 'Mean words', ADA, false), $stamp, $future]);
    $db->execute('INSERT INTO ' . $db->table(LedgerAuction::TABLE) . " (id, seller_id, class_tsid, count, cost, tag, status, created_at, expires_at) VALUES ('b000000000000002', ?, 'cherry', 3, 9, NULL, 'active', ?, ?)", [CY, $stamp, $future]);
    $report = static fn (int $who, string $id, string $why) => $as($who, Method::Post, "/groddle/v1/auctions/{$id}/report", ['why' => $why], static fn (Seams $s, Request $r) => (new LedgerAuction($s))->report($r, $id));
    $out['report'] = $report(BO, $listed, 'mean');
    $out['reportAgain'] = $report(BO, $listed, 'still mean');
    $out['reportCherries'] = $report(BO, 'b000000000000002', '');
    $out['reportGone'] = $report(BO, 'c000000000000001', '');
    $ticket = $db->row('SELECT player_user_id, subject FROM ' . $db->table(TicketStore::TABLE) . ' WHERE id = ?', [(int) ($out['report']['ticket'] ?? 0)]);
    $out['ticket'] = $ticket;
    $out['ticketMessage'] = $db->value('SELECT body FROM ' . $db->table('groddle_ticket_messages') . ' WHERE ticket_id = ? ORDER BY id LIMIT 1', [(int) ($out['report']['ticket'] ?? 0)]);
    $out['reportRows'] = $db->rows('SELECT note_id, reporter_id FROM ' . $db->table('groddle_board_reports'));
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['droppedDb'] = true;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
