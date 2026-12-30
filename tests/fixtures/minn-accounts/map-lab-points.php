<?php
/**
 * Lab points for maps other players voted for (I557: the site's src/MapLabPoints.php and TesterLab),
 * on a throwaway MariaDB database test_groddle_557_<hex> made here and dropped at the end. The players
 * and maps are made up. Prints JSON (tests/map-lab-points-557.test.js).
 *
 *   php tests/fixtures/minn-accounts/map-lab-points.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\AdminConsole;
use Groddle\Minn\BuilderStore;
use Groddle\Minn\Characters;
use Groddle\Minn\Logins;
use Groddle\Minn\MapLabPoints;
use Groddle\Minn\MapVotes;
use Groddle\Minn\Player;
use Groddle\Minn\RealtimeTicket;
use Groddle\Minn\ReportCredits;
use Groddle\Minn\TesterLab;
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

const PREFIX = 'wp_';
const ADMIN_ID = 1;
const MAKER = 10;    // 95 report points
const MAKER2 = 11;   // the maker's second character (one login)
const ALT = 12;      // another login, linked to the maker by an administrator
const NEWBIE = 13;   // 25 report points: not in the Lab
const NOBODY = 14;   // no report points
const VOTERS = 100;  // 100 to 119 vote

$connect = static function (?string $db = null) use ($host, $user, $pass): mysqli {
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
};
$name = 'test_groddle_557_' . bin2hex(random_bytes(4));
$root = $connect();
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = $connect($name);
    $conn->query("SET SESSION sql_mode = 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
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
    $stamp = gmdate('Y-m-d H:i:s');
    $users = new Users($db);
    foreach ([ADMIN_ID => 'administrator', MAKER => 'subscriber', MAKER2 => 'subscriber', ALT => 'subscriber', NEWBIE => 'subscriber', NOBODY => 'subscriber'] as $id => $role) {
        $db->execute('INSERT INTO ' . $db->table('users') . " (ID, user_login, user_email, user_registered, display_name) VALUES (?, ?, ?, '2026-01-01 00:00:00', ?)", [$id, "p{$id}", "p{$id}@groddle.test", "p{$id}"]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, "Zz {$id}", "zz {$id}", $stamp]);
        $users->setMeta($id, PREFIX . 'capabilities', Roles::serializeSingle($role));
    }
    (new Logins($db))->link(MAKER2, MAKER, time());
    $n = 100;
    $credit = static function (int $player, int $points) use ($db, $stamp, &$n): void {
        $n++;
        $db->execute('INSERT INTO ' . $db->table(TicketStore::TABLE) . " (id, player_user_id, status, subject, created_at, updated_at, last_message_at, context) VALUES (?, ?, 'closed', 'Ticket', ?, ?, ?, '{}')", [$n, $player, $stamp, $stamp, $stamp]);
        $db->execute('INSERT INTO ' . $db->table(ReportCredits::TABLE) . " (ticket_id, player_user_id, points, kind, reason, refs, scored_by, scored_at) VALUES (?, ?, ?, 'bug_fixed', 'Fixed', '[]', 'admin', ?)", [$n, $player, $points, $stamp]);
    };
    $credit(MAKER, 95);
    $credit(NEWBIE, 25);

    $day = 0;
    $map = static function (string $id, int $owner, string $title, bool $shared = true, string $state = 'draft') use ($db, $stamp, &$day): void {
        $at = gmdate('Y-m-d H:i:s', strtotime('2026-12-01 10:00:00 UTC') + 86400 * $day++);
        $db->execute('INSERT INTO ' . $db->table(BuilderStore::DRAFTS) . " (id, title, rev, zone, sha256, state, created_by, updated_by, created_at, updated_at, owner_id, shared_at) VALUES (?, ?, 1, '{}', '', ?, 'x', 'x', ?, ?, ?, ?)", [$id, $title, $state, $stamp, $stamp, $owner, $shared ? $at : null]);
    };
    $vote = static function (string $id, int ...$logins) use ($db, $stamp): void {
        foreach ($logins as $login) {
            $db->execute('INSERT IGNORE INTO ' . $db->table(MapVotes::VOTES) . ' (map_id, login_id, user_id, created_at) VALUES (?, ?, ?, ?)', [$id, $login, $login, $stamp]);
        }
    };
    $unvote = static fn (string $id, int $login) => $db->execute('DELETE FROM ' . $db->table(MapVotes::VOTES) . ' WHERE map_id = ? AND login_id = ?', [$id, $login]);
    $voters = static fn (int $count): array => range(VOTERS, VOTERS + $count - 1);

    $caps = Capabilities::fromDb($db);
    $as = static fn (int $uid, string $path, Method $method = Method::Get): Seams => new Seams($db, $site, new Request($method, $path, [], [], [], '', true, 'groddle.test'), Reader::forUser($uid, $caps, '', 'token'));
    $me = static function (int $uid) use ($as): array {
        $s = $as($uid, '/groddle/v1/me');
        $all = json_decode((new Player($s))->me($s->request)->body, true);
        return array_intersect_key($all, array_flip(['testerPoints', 'testerLabPoints', 'testerTier', 'testerLab']));
    };
    $route = static function (int $uid) use ($as): array {
        $s = $as($uid, TesterLab::MAPS_ROUTE);
        $r = (new TesterLab($s))->maps($s->request);
        return ['body' => json_decode($r->body, true), 'cache' => $r->headers['Cache-Control'] ?? ''];
    };
    $credits = new ReportCredits($db);
    $board = static fn (): array => ['totals' => $credits->totals(), 'login' => $credits->loginPoints(MAKER), 'architects' => $credits->architects()];

    $out['none'] = ['maps' => MapLabPoints::maps($db, MAKER), 'me' => $me(MAKER)];
    $boardBefore = $board();

    // Nine other players and the maker's own vote: not yet.
    $map('orchard', MAKER, 'The Lantern Orchard');
    $vote('orchard', MAKER, ...$voters(9));
    $out['nine'] = ['maps' => MapLabPoints::maps($db, MAKER), 'me' => $me(MAKER)];
    // A linked login of the maker's is not another player either.
    $users->setMeta(ALT, TesterLab::ALT_OF_META, (string) MAKER);
    $vote('orchard', ALT);
    $out['alt'] = MapLabPoints::maps($db, MAKER);
    // The tenth.
    $vote('orchard', ...$voters(10));
    $ticket = static function (int $uid) use ($as): int {
        $s = $as($uid, '/groddle/v1/realtime', Method::Post);
        $body = explode('.', (string) json_decode((new RealtimeTicket($s))->ticket($s->request)->body, true)['ticket'], 2)[0];
        return (int) (json_decode((string) base64_decode(strtr($body, '-_', '+/')), true)['labTier'] ?? 0);
    };
    $out['ten'] = ['me' => $me(MAKER), 'again' => $me(MAKER), 'other' => $me(MAKER2), 'linked' => $me(ALT), 'tier' => TesterLab::tierOf($db, MAKER), 'labPoints' => TesterLab::labPoints($db, MAKER)];
    $out['ticketTier'] = $ticket(MAKER);

    // A second one by the other character, a third past the most that count, one on its way, and ones that never count.
    $map('second', MAKER2, 'Cloud <b>Stairs</b>');
    $vote('second', ...$voters(14));
    $map('third', MAKER, 'Third');
    $vote('third', ...$voters(10));
    $map('coming', MAKER, 'Coming');
    $vote('coming', ...$voters(3));
    $map('private', MAKER, 'Private', false);
    $vote('private', ...$voters(20));
    $map('away', MAKER, 'Away', true, 'archived');
    $vote('away', ...$voters(20));
    $vote('c-7', ...$voters(20));
    $out['many'] = ['route' => $route(MAKER), 'same' => $route(MAKER2)['body'] === $route(MAKER)['body'], 'me' => $me(MAKER)];
    $out['boardSame'] = $board() === $boardBefore;

    // Votes taken back and a map put away: the next one takes its place, or none.
    $unvote('second', VOTERS);
    $db->execute('UPDATE ' . $db->table(BuilderStore::DRAFTS) . " SET shared_at = NULL WHERE id = 'orchard'");
    $out['unshared'] = $me(MAKER);
    $unvote('third', VOTERS);
    $out['back'] = $me(MAKER);

    // A map alone never opens the Lab.
    foreach ([NEWBIE, NOBODY] as $id) {
        $map("of-{$id}", $id, "Of {$id}");
        $vote("of-{$id}", ...$voters(12));
    }
    $out['alone'] = ['newbie' => $me(NEWBIE), 'nobody' => $me(NOBODY), 'eligible' => ReportCredits::testerLabEligible($db, NEWBIE)];
    $credit(NEWBIE, 1);
    $out['opened'] = $me(NEWBIE);

    // A suspended maker's maps are off the list, so they count for nothing.
    AdminConsole::banLogin($db, NEWBIE, 'test', ADMIN_ID);
    $out['suspended'] = MapLabPoints::maps($db, NEWBIE);
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
