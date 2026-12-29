<?php
/**
 * I886: a hall vote where members can pick more than one (the site's src/HallSocial.php motions routes) on a
 * throwaway MariaDB database (test_groddle_hallmulti_<hex>), made from the site's minn.json and dropped at the end.
 * Prints what happened as JSON (tests/hall-multi-vote-i886.test.js). The players are made up.
 *
 *   php hall-multi-vote.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_HALL_FEATURES', true);
define('GRODDLE_REALTIME_SECRET', 'hall-multi-vote-test-secret-hall-multi-vote');
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\Characters;
use Groddle\Minn\Groups;
use Groddle\Minn\HallSocial;
use Groddle\Minn\LedgerHall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
const ADA = 101; // runs the group
const BEA = 102;
const CY = 103;

$name = 'test_groddle_hallmulti_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = [];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $db = new Db($conn, PREFIX);
    $tables = json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'];
    $sql = static fn (string $t, array $cols): string => 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $t . " (\n  " . implode(",\n  ", $cols) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    // The live site's tables before this release, with a vote already in, then brought up to date as Minn Engine does.
    foreach ($tables as $t => $cols) {
        if ($t !== HallSocial::MOTION_PICKS_TABLE) {
            $conn->query($sql($t, array_values(array_filter($cols, static fn (string $c): bool => $t !== HallSocial::MOTIONS_TABLE || !str_starts_with($c, 'multi ')))));
        }
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $now = gmdate('Y-m-d H:i:s');
    foreach ([ADA => 'Zz Ada', BEA => 'Zz Bea', CY => 'Zz Cy'] as $id => $nm) {
        $db->execute("INSERT INTO wp_users (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, 'x', ?, ?, ?)", [$id, "u{$id}", "u{$id}@example.com", $now, $nm]);
        $db->execute("INSERT INTO wp_usermeta (user_id, meta_key, meta_value) VALUES (?, 'wp_capabilities', ?)", [$id, serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $nm, strtolower($nm), $now]);
    }
    $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (name, name_key, description, mode, created_by, created_at) VALUES ('Sunday Club', 'sunday club', '', 'public', ?, ?)", [ADA, $now]);
    $gid = $db->insertId();
    foreach ([ADA => 'admin', BEA => 'member', CY => 'member'] as $id => $role) {
        $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . ' (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)', [$gid, $id, $role, $now]);
    }
    $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES ('c1', '692', ?, ?, 200, 'built', ?, ?)", [$gid, ADA, $now, $now]);
    $db->execute('INSERT INTO ' . $db->table(HallSocial::MOTIONS_TABLE) . " (group_id, author_id, title, body, options_json, status, created_at) VALUES (?, ?, 'Before', '', '[\"Yes\",\"No\"]', 'open', ?)", [$gid, BEA, $now]);
    $old = $db->insertId();
    $db->execute('INSERT INTO ' . $db->table(HallSocial::MOTION_VOTES_TABLE) . ' (motion_id, user_id, choice, voted_at) VALUES (?, ?, 1, ?)', [$old, CY, $now]);

    $statements = [];
    foreach ([HallSocial::MOTIONS_TABLE, HallSocial::MOTION_PICKS_TABLE, HallSocial::MOTION_VOTES_TABLE] as $t) {
        $statements[PREFIX . $t] = $sql($t, $tables[$t]);
    }
    $out['upgrade'] = array_keys((new DbDelta($db))->apply($statements, true));
    $out['upgradeAgain'] = array_keys((new DbDelta($db))->apply($statements, true));

    $caps = Capabilities::fromDb($db);
    $server = new Fake(['*' => static fn () => ['status' => 'ok']]);
    $call = static function (int $uid, Method $m, string $fn, array $args, array $body = []) use ($db, $site, $caps, $server): array {
        $r = new Request($m, '/groddle/v1/halls', [], [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
        try {
            $res = (new HallSocial(new Seams($db, $site, $r, Reader::forUser($uid, $caps, '', 'token-' . $uid), $server->http())))->{$fn}($r, ...array_map(strval(...), $args));
            return ['status' => $res->status, 'body' => json_decode($res->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $brief = static function (array $r, int $mid): array {
        foreach ($r['body']['motions'] ?? [] as $m) {
            if ($m['id'] === $mid) {
                return array_intersect_key($m, array_flip(['tallies', 'totalVotes', 'voters', 'myVote', 'myVotes', 'multi', 'canSetMulti']));
            }
        }
        return array_diff_key($r, ['body' => 1]);
    };
    $create = static fn (int $uid, array $more): array => $call($uid, Method::Post, 'createMotionRoute', [$gid], ['title' => 'Which nights suit you?', 'options' => ['Friday', 'Saturday', 'Sunday']] + $more);
    $vote = static fn (int $uid, int $mid, array $body): array => $brief($call($uid, Method::Post, 'voteMotionRoute', [$gid, $mid], $body), $mid);
    $set = static fn (int $uid, int $mid, mixed $multi): array => $brief($call($uid, Method::Post, 'multiMotionRoute', [$gid, $mid], ['multi' => $multi]), $mid);

    $list = $call(CY, Method::Get, 'motionsRoute', [$gid]);
    $out['canMulti'] = $list['body']['canMulti'];
    $out['old'] = $brief($list, $old);
    $out['oldMoved'] = $vote(CY, $old, ['choice' => 0]);
    $out['oldWithOn'] = $vote(CY, $old, ['choice' => 0, 'on' => true]);

    $plain = $create(BEA, []);
    $out['plainByDefault'] = $plain['body']['motion']['multi'];
    $pid = (int) $plain['body']['motion']['id'];
    $out['setByOther'] = $set(CY, $pid, true);
    $out['setWrong'] = $set(BEA, $pid, 'yes');
    $out['setByAuthor'] = $set(BEA, $pid, true);
    $out['setByOfficer'] = $set(ADA, $pid, false);
    $vote(CY, $pid, ['choice' => 2]);
    $out['setAfterVote'] = $set(BEA, $pid, true);

    $many = $create(BEA, ['multi' => true, 'durationHours' => 72]);
    $mid = (int) $many['body']['motion']['id'];
    $out['many'] = $brief($many, $mid);
    $out['bea1'] = $vote(BEA, $mid, ['choice' => 1, 'on' => true]);
    $out['bea1Again'] = $vote(BEA, $mid, ['choice' => 1, 'on' => true]);
    $out['bea0'] = $vote(BEA, $mid, ['choice' => 0, 'on' => true]);
    $out['cy1'] = $vote(CY, $mid, ['choice' => 1, 'on' => true]);
    $out['beaBack'] = $vote(BEA, $mid, ['choice' => 0, 'on' => false]);
    $out['beaBackAgain'] = $vote(BEA, $mid, ['choice' => 0, 'on' => false]);
    $out['fixed'] = $set(BEA, $mid, false);
    $out['sameIsFine'] = $set(BEA, $mid, true);
    $out['badChoice'] = $vote(CY, $mid, ['choice' => 3, 'on' => true]);
    $out['badOn'] = $vote(CY, $mid, ['choice' => 1, 'on' => 'yes']);
    // An older game sends the choice alone, and its board shows one pick.
    $vote(CY, $mid, ['choice' => 0, 'on' => true]);
    $out['olderGame'] = $vote(CY, $mid, ['choice' => 2]);
    // Everything taken back: nobody has voted, so the setting can change again.
    $vote(CY, $mid, ['choice' => 2, 'on' => false]);
    $out['allBack'] = $vote(BEA, $mid, ['choice' => 1, 'on' => false]);

    $picks = static fn (): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(HallSocial::MOTION_PICKS_TABLE));
    $vote(CY, $mid, ['choice' => 2, 'on' => true]);
    $call(ADA, Method::Post, 'closeMotionRoute', [$gid, $mid]);
    $out['closed'] = $vote(CY, $mid, ['choice' => 0, 'on' => true]);
    $out['setClosed'] = $set(ADA, $mid, false);
    $before = $picks();
    $call(BEA, Method::Delete, 'deleteMotionRoute', [$gid, $mid]);
    $out['picksGone'] = [$before, $picks()];
    $last = (int) $create(BEA, ['multi' => true])['body']['motion']['id'];
    $vote(CY, $last, ['choice' => 0, 'on' => true]);
    HallSocial::release($db, $gid, '692', ADA, time());
    $out['releasedPicks'] = $picks();
} catch (Throwable $e) {
    $out['error'] = $e::class . ': ' . $e->getMessage() . ' at ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out);
