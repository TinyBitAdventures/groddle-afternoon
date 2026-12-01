<?php
/**
 * Greeters (Austin 2026-11-28, report #773): runs the site repo's greeter routes
 * (groddle-afternoon-site src/Greeters.php) against a throwaway MariaDB database with made-up
 * characters and prints what each step answered as JSON (tests/greeters-site.test.js): opting in
 * (level 10, the tutorial finished, a save, a bar), greet tokens signed as the realtime server signs
 * them (greeters.go), ratings, graduation and removal. The database (test_groddle_greeters_<hex>)
 * is made here and dropped at the end. The characters are made-up fixtures.
 *
 *   php tests/fixtures/greeters/greeters.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
// The realtime secret both sides sign with (a made-up one; RealtimeTicket::secret reads it).
define('GRODDLE_REALTIME_SECRET', 'zz-greeters-fixture-secret-0123456789abcdef');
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
use Groddle\Minn\AdminGreeters;
use Groddle\Minn\Buddies;
use Groddle\Minn\Characters;
use Groddle\Minn\ChatHistory;
use Groddle\Minn\Greeters;
use Groddle\Minn\Groups;
use Groddle\Minn\Ledger;
use Groddle\Minn\Logins;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\PlayerReports;
use Groddle\Minn\RealtimeTicket;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;

const PREFIX = 'wp_';
const SEED = 1;    // one of Greeters::SEEDS: no save at all
const ADA = 940;   // level 12, tutorial done: opts in as a trainee
const BEA = 941;   // level 5
const CY = 942;    // level 15, still on Gentle Island
const DI = 943;    // level 20, no multiplayer save
const EVE = 944;   // a new player
const FIN = 945;   // a new player
const GUS = 946;   // a new player
const HAL = 947;   // level 11, tutorial done: a trainee the Meh.s remove
const IVY = 948;   // a new player
const JO = 949;    // ADA's other character (same login)
const KIT = 950;   // level 30: a greeter a new player blocks
const LEE = 951;   // level 30: a greeter a new player reports
const MO = 952;    // level 30: a greeter blocked by someone they never greeted
const NED = 953;   // level 14, skipped the tutorial
const OLA = 954;   // level 12, from before the tutorial ('off'): counts as finished
const PIA = 955;   // level 13, left the tutorial partway ('paused')
const QUY = 956;   // level 11, skipped, then finished it through Back to Gentle Island
const RAY = 957;   // level 16, skipped, on Back to Gentle Island now
const TIA = 958;   // level 12, tutorial done: a trainee new players graduate (#868)
const UMA = 959;   // level 3, made 60 days ago: no new character, so her rating does not count
const VIC = 960;   // level 15, made yesterday: no new character either
const WES = 961;   // a new player

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function b64(string $bytes): string
{
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

$name = 'test_groddle_greeters_' . bin2hex(random_bytes(4));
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

    // == The characters: level (the ledger's credited level), save (newxp status, or none) ==
    $people = [
        SEED => ['Zz Seed', 1, null], ADA => ['Zz Ada', 12, 'done'], BEA => ['Zz Bea', 5, 'done'], CY => ['Zz Cy', 15, 'active'],
        DI => ['Zz Di', 20, null], EVE => ['Zz Eve', 2, 'done'], FIN => ['Zz Fin', 2, 'done'], GUS => ['Zz Gus', 2, 'done'],
        HAL => ['Zz Hal', 11, 'done'], IVY => ['Zz Ivy', 2, 'done'], JO => ['Zz Jo', 3, 'done'], KIT => ['Zz Kit', 30, 'done'],
        LEE => ['Zz Lee', 30, 'done'], MO => ['Zz Mo', 30, 'done'],
        NED => ['Zz Ned', 14, 'skipped'], OLA => ['Zz Ola', 12, 'off'], PIA => ['Zz Pia', 13, 'paused'],
        // The replay's own record shapes (spike js/newxp-replay.js): finished sets status 'done' and
        // clears replay (features/newxp-feature.js finishTutorial, replayDone); under way it is 'active'.
        QUY => ['Zz Quy', 11, ['status' => 'done', 'stage' => 'done', 'replay' => null], ['completed' => ['newxp_back_to_gentle_island']]],
        RAY => ['Zz Ray', 16, ['status' => 'active', 'stage' => 'island', 'replay' => ['was' => 'skipped', 'from' => null, 'at' => 1]], ['active' => ['newxp_back_to_gentle_island' => ['progress' => []]]]],
        TIA => ['Zz Tia', 12, 'done'], UMA => ['Zz Uma', 3, 'done', null, 60], VIC => ['Zz Vic', 15, 'done'], WES => ['Zz Wes', 2, 'done'],
    ];
    foreach ($people as $id => $person) {
        [$character, $level, $newxp, $quests, $days] = $person + [3 => null, 4 => 1];
        $made = $at($now - $days * 86400);
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $made, "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$id === SEED ? 'administrator' : 'subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $made]);
        $db->execute('INSERT INTO ' . $db->table(Ledger::CREDITED) . " (user_id, kind, ref, n, at) VALUES (?, 'level', 'level', ?, ?)", [$id, $level, $at($now)]);
        if ($newxp !== null) {
            $slice = is_array($newxp) ? $newxp : ['status' => $newxp];
            $state = json_encode(['player' => ['level' => $level], 'quests' => $quests ?? ['completed' => []], 'systems' => ['features' => ['newxp' => $slice]]]);
            $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['entries' => ['playerState' => $state]]), $at($now)]);
        }
    }
    // JO is ADA's alternate character (Logins: the same login).
    $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at) VALUES (?, ?, ?)', [JO, ADA, $at($now)]);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, mixed $body = null): Request => new Request($method, $path, [], [], [], $body === null ? '' : (string) json_encode($body), true, 'groddle.test');
    // The realtime server, faked: every signed call is kept (RealtimeCall greeter on each change made for someone else).
    $server = new Fake(['*' => ['status' => 'sent']]);
    $seams = static fn (int $who, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'token-' . $who), $server->http());
    $calls = static function () use ($server): array {
        $out = [];
        foreach ($server->sent() as $o) {
            parse_str((string) parse_url($o->url, PHP_URL_QUERY), $q);
            $signed = false;
            foreach ($o->headers as $k => $v) {
                $line = is_int($k) ? $v : "{$k}: {$v}";
                $signed = $signed || stripos($line, 'x-groddle-service:') === 0;
            }
            $out[] = ['call' => $q['call'] ?? null, 'body' => json_decode((string) $o->body, true), 'signed' => $signed];
        }
        return $out;
    };
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $greeters = static fn (int $who, Request $r): Greeters => new Greeters($seams($who, $r));
    $state = static function (int $who) use ($request, $answer, $greeters): array {
        $r = $request(Method::Get, '/groddle/v1/greeters/me');
        return $answer(static fn () => $greeters($who, $r)->me($r));
    };
    $optIn = static function (int $who) use ($request, $answer, $greeters): array {
        $r = $request(Method::Post, '/groddle/v1/greeters/me');
        return $answer(static fn () => $greeters($who, $r)->optIn($r));
    };
    $optOut = static function (int $who) use ($request, $answer, $greeters): array {
        $r = $request(Method::Delete, '/groddle/v1/greeters/me');
        return $answer(static fn () => $greeters($who, $r)->optOut($r));
    };
    // A greet token as the realtime server signs it (greeters.go; RealtimeTicket::sign's format).
    $token = static function (string $kind, int $rater, int $greeter, int $newbie, ?int $exp = null, string $secret = GRODDLE_REALTIME_SECRET) use ($now): string {
        $body = b64((string) json_encode(['k' => 'greet', 'n' => bin2hex(random_bytes(8)), 'kind' => $kind, 'rater' => $rater, 'greeter' => $greeter, 'newbie' => $newbie, 'iat' => $now - 60, 'exp' => $exp ?? $now + 86400]));
        return $body . '.' . b64(hash_hmac('sha256', $body, $secret, true));
    };
    $greet = static function (int $who, string $tok, ?string $rating = null) use ($request, $answer, $greeters): array {
        $r = $request(Method::Post, '/groddle/v1/greeters/greets', ['token' => $tok, 'rating' => $rating]);
        return $answer(static fn () => $greeters($who, $r)->greets($r));
    };
    $row = static fn (int $id): ?array => $db->row('SELECT opted, graduated, great, meh, barred_why, barred_until IS NOT NULL AS barred FROM ' . $db->table(Greeters::TABLE) . ' WHERE user_id = ?', [$id]);

    // == Who may opt in ==
    $out['state'] = [];
    foreach ([SEED, ADA, BEA, CY, DI, HAL, NED, OLA, PIA, QUY, RAY] as $id) {
        $s = $state($id)['body'];
        $out['state'][$people[$id][0]] = ['eligible' => $s['eligible'], 'why' => $s['why'], 'text' => $s['text'], 'level' => $s['level'], 'opted' => $s['opted'], 'graduated' => $s['graduated']];
    }
    $out['optInRefused'] = ['bea' => $optIn(BEA), 'cy' => $optIn(CY), 'di' => $optIn(DI), 'ned' => $optIn(NED)];
    $out['optInAda'] = $optIn(ADA);
    $out['optInAgain'] = $optIn(ADA)['status'];
    $out['optInSeed'] = $optIn(SEED);
    $out['optInHal'] = $optIn(HAL)['body']['trainee'] ?? null;
    $out['grs'] = ['ada' => Greeters::gr($db, ADA), 'seed' => Greeters::gr($db, SEED), 'bea' => Greeters::gr($db, BEA)];

    // == Greet tokens: the checks ==
    $out['token'] = [
        'forged' => $greet(EVE, $token('newbie', EVE, ADA, EVE, null, 'not-the-secret-not-the-secret-not-the-secret')),
        'expired' => $greet(EVE, $token('newbie', EVE, ADA, EVE, $now - 5)),
        'other rater' => $greet(FIN, $token('newbie', EVE, ADA, EVE)),
        'own other character' => $greet(JO, $token('newbie', JO, ADA, JO)),
        'bad rating' => $greet(EVE, $token('newbie', EVE, ADA, EVE), 'awesome'),
        'garbage' => $greet(EVE, 'abc.def'),
    ];

    // == Ratings: a new player records the greet, rates it once; a full greeter and new players graduate a trainee ==
    $eve = $token('newbie', EVE, ADA, EVE);
    $out['rate'] = [
        'record' => $greet(EVE, $eve),
        'record again' => $greet(EVE, $eve)['body']['status'] ?? null,
        'rate' => $greet(EVE, $eve, 'great'),
        'rate again' => $greet(EVE, $eve, 'meh')['body']['status'] ?? null,
        'after one' => $row(ADA),
        'mentor' => $greet(SEED, $token('mentor', SEED, ADA, FIN), 'great')['body'] ?? null,
        'third' => $greet(GUS, $token('newbie', GUS, ADA, GUS), 'great')['body'] ?? null,
        'after three' => $row(ADA),
        'state' => $state(ADA)['body'],
        'fourth' => $greet(IVY, $token('newbie', IVY, ADA, IVY), 'great')['body']['graduated'] ?? null,
    ];

    // == Meh.s: three with fewer Great!s than Meh.s take the badge away for 30 days ==
    $out['meh'] = [
        'one' => $greet(EVE, $token('newbie', EVE, HAL, EVE), 'meh')['body']['removed'] ?? null,
        'great' => $greet(FIN, $token('newbie', FIN, HAL, FIN), 'great')['body']['removed'] ?? null,
        'two' => $greet(GUS, $token('newbie', GUS, HAL, GUS), 'meh')['body']['removed'] ?? null,
        'three' => $greet(IVY, $token('newbie', IVY, HAL, IVY), 'meh')['body'] ?? null,
        'row' => $row(HAL),
        'state' => $state(HAL)['body'],
        'optIn' => $optIn(HAL),
        'gr' => Greeters::gr($db, HAL),
    ];
    // A seed is never removed automatically (Austin's characters).
    foreach ([EVE, FIN, GUS] as $who) {
        $greet($who, $token('newbie', $who, SEED, $who), 'meh');
    }
    $out['seedMeh'] = $row(SEED);

    // == Opting out keeps the counts and graduation; opting in again picks them up ==
    $out['optOut'] = $optOut(ADA)['body'] ?? null;
    $out['afterOut'] = ['row' => $row(ADA), 'gr' => Greeters::gr($db, ADA)];
    $out['optBackIn'] = $optIn(ADA)['body']['graduated'] ?? null;

    // == Blocks and reports: a new player the greeter met blocks or reports them -> no badge for 30 days ==
    foreach ([KIT, LEE, MO] as $g) {
        $optIn($g);
    }
    $greet(EVE, $token('newbie', EVE, KIT, EVE));          // Kit greeted Eve (recorded only)
    $greet(FIN, $token('newbie', FIN, LEE, FIN), 'great'); // Lee greeted Fin (rated)
    $block = static function (int $by, int $who) use ($request, $answer, $seams): array {
        $r = $request(Method::Post, '/groddle/v1/buddies/ignores', ['id' => $who]);
        return $answer(static fn () => (new Buddies($seams($by, $r)))->ignore($r));
    };
    $report = static function (int $by, int $who) use ($request, $answer, $seams): array {
        $r = $request(Method::Post, "/groddle/v1/players/{$who}/report", ['note' => 'Zz made-up note.']);
        return $answer(static fn () => (new PlayerReports($seams($by, $r)))->report($r, (string) $who));
    };
    $out['complaints'] = [
        'block' => $block(EVE, KIT)['status'],
        'report' => $report(FIN, LEE)['status'],
        'stranger' => $block(GUS, MO)['status'],
        'seed' => $block(EVE, SEED)['status'],
    ];
    $out['complained'] = ['kit' => $row(KIT), 'lee' => $row(LEE), 'mo' => $row(MO), 'seed' => $row(SEED)['opted'] ?? null, 'kitState' => $state(KIT)['body']['why'] ?? null];

    // == Menu > Groups: an opted-in greeter has the Greeters channel, "gr" in the watch and one more group ==
    $groupsOf = static function (int $who) use ($request, $answer, $seams): array {
        $r = $request(Method::Get, '/groddle/v1/groups');
        $a = $answer(static fn () => (new Groups($seams($who, $r)))->mine($r));
        $body = $a['body'] ?? [];
        $part = explode('.', (string) ($body['watch']['token'] ?? ''))[0];
        $watch = json_decode((string) base64_decode(strtr($part, '-_', '+/')), true) ?: [];
        return ['max' => $body['max'] ?? null, 'greeters' => $body['channels']['greeters'] ?? null, 'c' => $watch['c'] ?? null, 'gr' => $watch['gr'] ?? null];
    };
    $out['groups'] = ['seed' => $groupsOf(SEED), 'mo' => $groupsOf(MO), 'bea' => $groupsOf(BEA)];

    // == What the realtime server was told: each graduation and removal, as it happened ==
    $out['told'] = $calls();

    // == The console's Greeters panel (AdminGreeters): list, graduate, revoke, clear; each press logged and told ==
    $admin = static function (string $op, int $who) use ($request, $answer, $seams): array {
        $r = $request(Method::Post, '/groddle/v1/admin/greeters', ['player' => $who, 'op' => $op]);
        return $answer(static fn () => (new AdminGreeters($seams(SEED, $r)))->press($r));
    };
    $rl = $request(Method::Get, '/groddle/v1/admin/greeters');
    $listed = $answer(static fn () => (new AdminGreeters($seams(SEED, $rl)))->list($rl))['body']['greeters'] ?? [];
    $before = count($calls());
    $out['console'] = [
        'listed' => array_map(static fn (array $g): string => $g['name'], $listed),
        'mo' => array_values(array_filter($listed, static fn (array $g): bool => $g['id'] === MO))[0] ?? null,
        'graduate' => $admin('graduate', MO)['body'] ?? null,
        'revoke' => $admin('revoke', ADA)['body']['text'] ?? null,
        'adaState' => $state(ADA)['body']['why'] ?? null,
        'clear' => $admin('clear', HAL)['body']['greeter'] ?? null,
        'halOptIn' => $optIn(HAL)['status'],
        'bad' => $admin('fireworks', MO),
        'missing' => $admin('graduate', BEA),
        'log' => $db->rows('SELECT player_user_id AS player, kind, detail, delivery FROM ' . $db->table(AdminConsole::ACTIONS) . ' ORDER BY id'),
        'told' => array_slice(array_values(array_filter($calls(), static fn (array $c): bool => $c['call'] === 'greeter')), 4),
    ];
    $out['console']['toldCount'] = count($calls()) - $before;

    // == The Greeters channel's lines are kept (chat ingest) but are no website channel ==
    $rc = $request(Method::Get, '/groddle/v1/chat/channels');
    $out['chat'] = [
        'stored' => ChatHistory::store($db, ['k' => 'line', 'lid' => 7001, 'id' => SEED, 'name' => 'Zz Seed', 'room' => 'greeters', 'text' => 'I got Zz Eve!', 'at' => $now * 1000]),
        'unknown' => ChatHistory::store($db, ['k' => 'line', 'lid' => 7002, 'id' => SEED, 'name' => 'Zz Seed', 'room' => 'greeterz', 'text' => 'x', 'at' => $now * 1000]),
        'readable' => (new ChatHistory($seams(SEED, $rc)))->readable(SEED, 'greeters'),
        'listed' => array_map(static fn (array $c): string => $c['key'], json_decode((new ChatHistory($seams(SEED, $rc)))->channels($rc)->body, true)['channels'] ?? []),
    ];

    // == #868: no farming. A new player's rating counts once for each greeter; only a new character's counts ==
    $optIn(TIA);
    $out['farm'] = [
        'eve' => $greet(EVE, $token('newbie', EVE, TIA, EVE), 'great')['body'] ?? null,
        'eve again' => $greet(EVE, $token('newbie', EVE, TIA, EVE), 'great')['body'] ?? null,
        'eve meh' => $greet(EVE, $token('newbie', EVE, TIA, EVE), 'meh')['body'] ?? null,
        'old character' => $greet(UMA, $token('newbie', UMA, TIA, UMA), 'great')['body'] ?? null,
        'high level' => $greet(VIC, $token('newbie', VIC, TIA, VIC), 'great')['body'] ?? null,
        'a greeter' => $greet(HAL, $token('newbie', HAL, TIA, HAL), 'great')['body'] ?? null,
        'mentor' => $greet(SEED, $token('mentor', SEED, TIA, EVE), 'great')['body'] ?? null,
        'mentor again' => $greet(SEED, $token('mentor', SEED, TIA, EVE), 'great')['body'] ?? null,
        'mentor no newbie' => $greet(SEED, $token('mentor', SEED, TIA, VIC), 'great')['body'] ?? null,
        'after' => $row(TIA),
        'third' => $greet(WES, $token('newbie', WES, TIA, WES), 'great')['body'] ?? null,
        'graduated' => $row(TIA),
        'kept' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(Greeters::GREETS) . ' WHERE greeter_id = ? AND rated IS NOT NULL', [TIA]),
    ];
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
