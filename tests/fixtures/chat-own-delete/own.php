<?php
/**
 * A player deletes their own chat line (groddle-afternoon-site src/ChatHistory.php deleteOwnLine) on a
 * throwaway MariaDB database, the realtime server a fake that answers what it is told and keeps what it is asked.
 *
 *   php tests/fixtures/chat-own-delete/own.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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
use Groddle\Minn\Characters;
use Groddle\Minn\ChatHistory;
use Groddle\Minn\Groups;
use Groddle\Minn\Moderation;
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
const ADA = 981;
const BEA = 982;
const DI = 984; // silenced
const EVE = 985; // banned

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_owndel_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
$secretFile = (string) tempnam(sys_get_temp_dir(), 'owndel');
file_put_contents($secretFile, str_repeat('own-delete-test-secret-', 3));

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
    $site->setOption('groddle_realtime_secret_file', $secretFile);
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', DI => 'Zz Di', EVE => 'Zz Eve'] as $id => $who) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), $who]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $who, strtolower($who), $at($now - 86400)]);
    }
    $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (name, name_key, description, mode, created_by, created_at) VALUES ('Zz Club', 'zz club', 'Club.', 'private', ?, ?)", [ADA, '2026-11-20 10:00:00']);
    $gid = $db->insertId();
    $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . " (group_id, user_id, role, decorate, joined_at) VALUES (?, ?, 'admin', 1, ?)", [$gid, ADA, '2026-11-20 10:00:00']);
    $db->execute('INSERT INTO ' . $db->table(Moderation::RESTRICTIONS) . " (user_id, kind, scope, reason, created_at, expires_at) VALUES (?, 'silence', 'chat', 'Spam', ?, ?)", [DI, $at($now - 60), $at($now + 3600)]);
    AdminConsole::banLogin($db, EVE, 'x', 1);

    $caps = Capabilities::fromDb($db);
    $answer = static function (Closure $fn): array {
        try {
            $r = $fn();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $history = static function (int $who, Method $m, string $path, ?Fake $fake = null, array $query = []) use ($db, $site, $caps): array {
        $r = new Request($m, $path, $query, [], [], '', true, 'groddle.test');
        return [new ChatHistory(new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'tok-' . $who), $fake?->http())), $r];
    };
    $own = static function (int $who, string $key, int $lid, mixed $reply) use ($history, $answer, $db): array {
        $fake = new Fake($reply === null ? [] : ['*' => $reply]);
        [$c, $r] = $history($who, Method::Delete, "/groddle/v1/chat/channels/{$key}/lines/{$lid}/own", $fake);
        $a = $answer(static fn (): Response => $c->deleteOwnLine($r, $key, (string) $lid));
        $sent = $fake->sent();
        $row = $db->row('SELECT text, deleted_ms, deleted_by FROM ' . $db->table(ChatHistory::LINES) . ' WHERE lid = ?', [$lid]);
        return $a + ['asked' => count($sent), 'call' => $sent === [] ? null : json_decode((string) $sent[0]->body, true), 'row' => $row === null ? null : ['text' => $row['text'], 'gone' => (int) $row['deleted_ms'] > 0, 'by' => (int) $row['deleted_by']]];
    };
    $ms = $now * 1000;
    $line = static function (int $lid, string $room, int $who, string $text, int $atMs, int $parent = 0) use ($db): void {
        $db->execute('INSERT INTO ' . $db->table(ChatHistory::LINES) . ' (lid, room, author_id, name, text, at_ms, changed_ms, parent_lid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [$lid, $room, $who, 'n', $text, $atMs, $atMs, $parent]);
    };
    $deleted = ['status' => 'deleted', 'room' => 'global', 'parent' => 0, 'held' => true];

    // A line edited since: it goes, with its versions out of reach; the evidence stays.
    $line(10, 'global', ADA, 'second words', $ms - 9 * 60_000);
    $db->execute('UPDATE ' . $db->table(ChatHistory::LINES) . ' SET edited_ms = ? WHERE lid = 10', [$ms - 60_000]);
    $db->execute('INSERT INTO ' . $db->table(ChatHistory::REVISIONS) . " (lid, text, written_ms, replaced_ms) VALUES (10, 'first words', ?, ?)", [$ms - 9 * 60_000, $ms - 60_000]);
    $line(11, 'global', BEA, 'a reply', $ms - 60_000, 10);
    // Austin 2026-12-25: with somebody else's reply under it, it stays; once that one is gone, her own does not keep it.
    $out['answered'] = $own(ADA, 'global', 10, $deleted);
    $out['answeredReply'] = $own(BEA, 'global', 11, $deleted);
    $line(12, 'global', ADA, 'my own reply', $ms - 50_000, 10);
    $out['serverSaysAnswered'] = $own(ADA, 'global', 10, ['status' => 'answered']);
    $out['another'] = $own(BEA, 'global', 10, $deleted);
    $out['down'] = $own(ADA, 'global', 10, null);
    $out['oldServer'] = $own(ADA, 'global', 10, ['status' => 'bad']);
    $out['serverSaysLate'] = $own(ADA, 'global', 10, ['status' => 'too_late']);
    $out['serverSaysNotYours'] = $own(ADA, 'global', 10, ['status' => 'not_yours']);
    $out['ok'] = $own(ADA, 'global', 10, $deleted);
    $out['again'] = $own(ADA, 'global', 10, $deleted);
    [$c, $r] = $history(BEA, Method::Get, '/groddle/v1/chat/channels/global');
    $out['read'] = $answer(static fn (): Response => $c->lines($r, 'global'));
    [$c, $r] = $history(BEA, Method::Get, '/groddle/v1/chat/channels/global', null, ['after' => '99', 'since' => (string) ($ms - 1000)]);
    $out['poll'] = $answer(static fn (): Response => $c->lines($r, 'global'));
    [$c, $r] = $history(BEA, Method::Get, '/groddle/v1/chat/channels/global/threads/10');
    $out['thread'] = $answer(static fn (): Response => $c->thread($r, 'global', '10'));
    foreach (['bea' => BEA, 'ada' => ADA] as $k => $who) {
        [$c, $r] = $history($who, Method::Get, '/groddle/v1/chat/channels/global/lines/10/revisions');
        $out['revs_' . $k] = $answer(static fn (): Response => $c->revisions($r, 'global', '10'));
    }
    $out['revsKept'] = (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(ChatHistory::REVISIONS) . ' WHERE lid = 10');

    // Eleven minutes old, edited just now.
    $line(20, 'global', ADA, 'old', $ms - 11 * 60_000);
    $db->execute('UPDATE ' . $db->table(ChatHistory::LINES) . ' SET edited_ms = ? WHERE lid = 20', [$ms]);
    $out['late'] = $own(ADA, 'global', 20, $deleted);

    // Said a moment ago, not kept here yet: the server's to judge; its batch marks the row behind the line.
    $out['fresh'] = $own(ADA, 'global', 30, ['status' => 'deleted', 'room' => 'global', 'parent' => 29, 'held' => true]);
    $out['freshUnknown'] = $own(ADA, 'global', 31, ['status' => 'unknown']);
    ChatHistory::store($db, ['k' => 'line', 'lid' => 30, 'room' => 'global', 'id' => ADA, 'name' => 'Zz Ada', 'text' => 'fresh', 'at' => $ms]);
    ChatHistory::store($db, ['k' => 'edit', 'lid' => 30, 'text' => 'fresh two', 'prev' => 'fresh', 'prev_at' => $ms, 'at' => $ms + 1]);
    ChatHistory::store($db, ['k' => 'delete', 'lid' => 30, 'by' => ADA, 'at' => $ms + 2]);
    $out['freshRow'] = $db->row('SELECT text, deleted_by, deleted_ms FROM ' . $db->table(ChatHistory::LINES) . ' WHERE lid = 30');

    // Ada has deleted her minute's worth by now: her count starts again.
    $db->execute('DELETE FROM ' . $db->table('options') . " WHERE option_name LIKE '%chat-delete%'");
    // Live Help's other room, a group's chat, and one that is not theirs to read.
    $line(40, 'help', ADA, 'said at level 11', $ms - 1000);
    $line(41, 'newbie', ADA, 'said at level 10', $ms - 1000);
    $out['help'] = $own(ADA, 'help', 40, $deleted);
    $out['newbie'] = $own(ADA, 'help', 41, $deleted);
    $line(50, "group:{$gid}", ADA, 'club words', $ms - 1000);
    $out['group'] = $own(ADA, "group-{$gid}", 50, $deleted);
    $out['groupOutside'] = $own(BEA, "group-{$gid}", 50, $deleted);
    // A lid of another room is not found by this key: the server is asked, and does not know it there.
    $line(51, "group:{$gid}", DI, 'more club words', $ms - 1000);
    $out['wrongKey'] = $own(DI, 'global', 51, ['status' => 'unknown']);

    // An administrator's delete stays theirs.
    $line(60, 'global', DI, 'removed', $ms - 1000);
    ChatHistory::markDeleted($db, 60, 1, $ms);
    $out['adminGone'] = $own(DI, 'global', 60, $deleted);

    $line(70, 'global', DI, 'silenced one', $ms - 1000);
    $out['silenced'] = $own(DI, 'global', 70, $deleted);
    $line(71, 'global', EVE, 'banned one', $ms - 1000);
    $out['banned'] = $own(EVE, 'global', 71, $deleted);

    $hit = null;
    for ($i = 0; $i < ChatHistory::DELETE_OWN_LIMIT + 2 && $hit === null; $i++) {
        $line(100 + $i, 'global', BEA, "bea {$i}", $ms - 1000);
        $a = $own(BEA, 'global', 100 + $i, $deleted);
        $hit = $a['status'] === 429 ? $a : null;
    }
    $out['throttle'] = $hit;
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    @unlink($secretFile);
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}

echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
