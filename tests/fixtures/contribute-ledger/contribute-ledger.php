<?php
/**
 * The Contribute ledger in the database (Austin 2026-12-03): runs the site repo's ContributeLedger,
 * AdminContribute and Contribute (groddle-afternoon-site src/) against a throwaway MariaDB database and prints
 * what each step answered as JSON (tests/contribute-ledger-db.test.js): the page's data before the import
 * (data.json's), the import and its second press, the ledger read back from the tables, the console's writes
 * (gifts added, edited and deleted, a cost added, a new price, an end) with their refusals, the page drawn from
 * the database, the activity log, and the page cache purge. The database (test_groddle_contribute_<hex>) is made
 * here and dropped at the end. The administrator is a made-up fixture.
 *
 *   php tests/fixtures/contribute-ledger/contribute-ledger.php <engine public/minn> <groddle-afternoon-site> <data.json> <days JSON> <host> <user> <pass>
 *
 * <days JSON>: the days (YYYY-MM-DD) to work the totals out on, from the tables just after the import and at the end.
 */

declare(strict_types=1);

[, $engine, $extension, $dataJson, $daysJson, $host, $user, $pass] = $argv;
$days = json_decode($daysJson, true);
$scratch = sys_get_temp_dir() . '/contribute-ledger-' . bin2hex(random_bytes(4));
mkdir($scratch . '/game/contribute', 0777, true);
copy($dataJson, $scratch . '/game/contribute/data.json');
// The webroot: no host page cache here (PageCache::present looks for Kinsta's plugin in it).
mkdir($scratch . '/public', 0777, true);
define('ABSPATH', $scratch . '/public/');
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

use Groddle\Minn\AdminConsole;
use Groddle\Minn\AdminContribute;
use Groddle\Minn\Contribute;
use Groddle\Minn\ContributeLedger;
use Groddle\Minn\PageCache;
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
const ADMIN = 1;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_contribute_' . bin2hex(random_bytes(4));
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
    $site->setOption('timezone_string', 'UTC');
    $site->setOption('groddle_static_root', $scratch . '/game');
    $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [ADMIN, 'zz-admin', '$P$none', 'admin@groddle.test', gmdate('Y-m-d H:i:s'), 'zz-admin']);
    $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [ADMIN, PREFIX . 'capabilities', serialize(['administrator' => true])]);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, mixed $body = null): Request => new Request($method, $path, [], [], [], $body === null ? '' : (string) json_encode($body), true, 'groddle.test');
    $seams = static fn (Request $r): Seams => new Seams($db, $site, $r, Reader::forUser(ADMIN, $caps, '', 'token-admin'), (new Fake())->http());
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    // One console call: AdminContribute's method for that route, as the router would call it.
    $call = static function (Method $method, string $path, mixed $body = null, ?string $id = null) use ($request, $seams, $answer): array {
        $r = $request($method, '/groddle/v1/admin/contribute' . $path, $body);
        $routes = new AdminContribute($seams($r));
        $fn = match (true) {
            $path === '' => 'show',
            $path === '/import' => 'import',
            $path === '/gifts' => 'addGift',
            $path === '/costs' => 'addCost',
            str_starts_with($path, '/gifts/') => $method === Method::Delete ? 'deleteGift' : 'editGift',
            str_ends_with($path, '/price') => 'price',
            str_ends_with($path, '/end') => 'end',
        };
        return $answer(static fn () => $id === null ? $routes->{$fn}($r) : $routes->{$fn}($r, $id));
    };
    $ledger = new ContributeLedger($db);
    $json = json_decode((string) file_get_contents($dataJson), true);
    $today = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d');
    $out['today'] = $today;

    // == Before the import: the page draws data.json; the console reads it and refuses writes ==
    $out['before'] = [
        'load' => $ledger->load(),
        'merged' => ContributeLedger::merged($json, ContributeLedger::loadSafely($db)) === $json,
        'state' => $call(Method::Get, '')['body'],
        'gift' => $call(Method::Post, '/gifts', ['date' => $today, 'source' => 'GitHub Sponsors', 'cents' => 500]),
    ];

    // == The import: once; a second press writes nothing ==
    $out['import'] = $call(Method::Post, '/import');
    $out['importAgain'] = $call(Method::Post, '/import');
    $out['afterImport'] = $ledger->load();
    $out['totalsImported'] = array_map(static fn (string $day): array => Contribute::totals($out['afterImport'], $day), $days);
    $out['rows'] = [
        'costs' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(ContributeLedger::COSTS)),
        'prices' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(ContributeLedger::PRICES)),
        'gifts' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(ContributeLedger::GIFTS)),
    ];

    // == The console's writes, and what each refuses ==
    $next = (new DateTimeImmutable($today))->modify('first day of next month')->format('Y-m-d');
    $lastMonth = (new DateTimeImmutable($today))->modify('first day of last month')->format('Y-m-d');
    $earliest = ContributeLedger::earliest($today);
    $out['dates'] = ['next' => $next, 'lastMonth' => $lastMonth, 'earliest' => $earliest];
    $out['giftRefused'] = [
        'before start' => $call(Method::Post, '/gifts', ['date' => '2026-10-31', 'source' => 'GitHub Sponsors', 'cents' => 500]),
        'future' => $call(Method::Post, '/gifts', ['date' => $next, 'source' => 'GitHub Sponsors', 'cents' => 500]),
        'no source' => $call(Method::Post, '/gifts', ['date' => $today, 'source' => '  ', 'cents' => 500]),
        'a handle' => $call(Method::Post, '/gifts', ['date' => $today, 'source' => 'from @someone', 'cents' => 500]),
        'nothing' => $call(Method::Post, '/gifts', ['date' => $today, 'source' => 'GitHub Sponsors', 'cents' => 0]),
        'dollars as text' => $call(Method::Post, '/gifts', ['date' => $today, 'source' => 'GitHub Sponsors', 'cents' => '15']),
    ];
    $added = $call(Method::Post, '/gifts', ['date' => $today, 'source' => "GitHub Sponsors\n(one time) ", 'cents' => 1500]);
    $out['giftAdded'] = ['status' => $added['status'], 'text' => $added['body']['text'] ?? null, 'cache' => $added['body']['cache'] ?? null, 'first' => $added['body']['gifts'][0] ?? null, 'totals' => $added['body']['totals'] ?? null];
    $id = (string) ($added['body']['gifts'][0]['id'] ?? 0);
    $out['giftEdited'] = $call(Method::Put, "/gifts/{$id}", ['date' => $today, 'source' => 'GitHub Sponsors (one time)', 'cents' => 2000], $id)['body']['gifts'][0] ?? null;
    $extra = $call(Method::Post, '/gifts', ['date' => $today, 'source' => 'GitHub Sponsors', 'cents' => 700]);
    $extraId = (string) ($extra['body']['gifts'][0]['id'] ?? 0);
    $deleted = $call(Method::Delete, "/gifts/{$extraId}", null, $extraId);
    $out['giftDeleted'] = ['status' => $deleted['status'], 'gifts' => count($deleted['body']['gifts'] ?? [])];
    $out['giftMissing'] = $call(Method::Delete, '/gifts/99999', null, '99999');

    $costId = static function (string $slug) use ($db): string {
        return (string) $db->value('SELECT id FROM ' . $db->table(ContributeLedger::COSTS) . ' WHERE slug = ?', [$slug]);
    };
    $hosting = $costId('hosting');
    $server = $costId('server');
    $out['priceRefused'] = [
        'past month' => $call(Method::Post, "/costs/{$hosting}/price", ['from' => $lastMonth, 'cents' => 2500], $hosting),
        'not after the last' => $call(Method::Post, "/costs/{$costId('ai')}/price", ['from' => '2026-12-01', 'cents' => 2500], $costId('ai')),
        'negative' => $call(Method::Post, "/costs/{$hosting}/price", ['from' => $next, 'cents' => -1], $hosting),
    ];
    $out['price'] = $call(Method::Post, "/costs/{$hosting}/price", ['from' => $next, 'cents' => 2500], $hosting)['body']['text'] ?? null;
    $out['endRefused'] = ['past month' => $call(Method::Post, "/costs/{$server}/end", ['on' => $lastMonth], $server)];
    $out['end'] = $call(Method::Post, "/costs/{$server}/end", ['on' => $next], $server)['body']['text'] ?? null;
    $out['endAgain'] = $call(Method::Post, "/costs/{$server}/end", ['on' => $next], $server);
    $out['priceEnded'] = $call(Method::Post, "/costs/{$server}/price", ['from' => $next, 'cents' => 700], $server);
    $out['costRefused'] = [
        'past month' => $call(Method::Post, '/costs', ['name' => 'Backups', 'every' => 'month', 'from' => $lastMonth, 'cents' => 600]),
        'weekly' => $call(Method::Post, '/costs', ['name' => 'Backups', 'every' => 'week', 'from' => $next, 'cents' => 600]),
        'no name' => $call(Method::Post, '/costs', ['name' => ' ', 'every' => 'month', 'from' => $next, 'cents' => 600]),
    ];
    $cost = $call(Method::Post, '/costs', ['name' => 'Backups (B2)', 'every' => 'month', 'from' => $next, 'cents' => 600]);
    $out['costAdded'] = ['status' => $cost['status'], 'text' => $cost['body']['text'] ?? null, 'last' => end($cost['body']['costs']) ?: null];
    $out['costMissing'] = $call(Method::Post, '/costs/99999/end', ['on' => $next], '99999');

    // == The ledger as the page reads it now, drawn from the database ==
    $out['after'] = $ledger->load();
    $out['totalsAfter'] = array_map(static fn (string $day): array => Contribute::totals($out['after'], $day), $days);
    $merged = ContributeLedger::merged($json, ContributeLedger::loadSafely($db));
    $out['page'] = Contribute::ledger($merged, $today, '');
    $out['pageLater'] = Contribute::ledger($merged, (new DateTimeImmutable($next))->modify('+1 day')->format('Y-m-d'), '');
    $out['state'] = $call(Method::Get, '')['body'];
    $out['log'] = array_map(static fn (array $r): array => ['kind' => $r['kind'], 'player' => (int) $r['player_user_id'], 'admin' => (int) $r['admin_user_id'], 'op' => json_decode((string) $r['detail'], true)['op'] ?? null],
        $db->rows('SELECT kind, player_user_id, admin_user_id, detail FROM ' . $db->table(AdminConsole::ACTIONS) . ' ORDER BY id'));

    // == The page cache: nothing here; on Kinsta a form POST to its purge endpoint, as its own plugin sends ==
    $kinsta = $scratch . '/kinsta';
    mkdir($kinsta . '/wp-content/mu-plugins', 0777, true);
    touch($kinsta . '/' . PageCache::KINSTA_PLUGIN);
    $fake = new Fake([PageCache::KINSTA_PURGE => 200]);
    $down = new Fake();
    $sent = null;
    $out['cache'] = [
        'here' => PageCache::purge('https://groddle.test', ['contribute' => '/contribute/']),
        'kinsta' => PageCache::purge('https://groddleafternoon.com', ['contribute' => '/contribute/'], $kinsta, $fake->http()),
        'kinsta down' => PageCache::purge('https://groddleafternoon.com', ['contribute' => '/contribute/'], $kinsta, $down->http()),
    ];
    foreach ($fake->sent() as $o) {
        $sent = ['method' => $o->method, 'url' => $o->url, 'body' => $o->body, 'verify' => $o->verifySsl, 'headers' => $o->headers];
    }
    $out['cacheSent'] = $sent;
} finally {
    $root->query("DROP DATABASE `{$name}`");
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($scratch, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f) {
        $f->isDir() ? rmdir($f->getPathname()) : unlink($f->getPathname());
    }
    rmdir($scratch);
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n";
