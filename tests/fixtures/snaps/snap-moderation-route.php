<?php
/**
 * Runs the site repo's Snap Report and Hide (groddle-afternoon-site src/SnapModeration.php, with
 * src/Snaps.php and src/PlayerPages.php) against a throwaway MariaDB database and prints what they
 * answered as JSON (tests/snap-moderation.test.js): a report is a ticket of the player-report kind
 * with the Snap's id, caption, owner and picture; the console hides and shows a Snap again; a hidden
 * Snap is never served by the Snap Frame route, a profile, a page, a picture or the Camera, except
 * to its owner (marked hidden) and an administrator. The database (test_groddle_snapmod_<hex>) is
 * made here and dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/snaps/snap-moderation-route.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-snapmod-test-' . bin2hex(random_bytes(4));
mkdir($webroot . '/wp-content/uploads', 0755, true);
define('ABSPATH', $webroot . '/');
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
use Groddle\Minn\Characters;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\PlayerPages;
use Groddle\Minn\PlayerReports;
use Groddle\Minn\SnapModeration;
use Groddle\Minn\Snaps;
use Groddle\Minn\StaticRoot;
use Groddle\Minn\TicketStore;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\Response;
use Minn\Http\RouteMiss;
use Minn\RestError;

const PREFIX = 'wp_';
const ADMIN = 930; // an administrator, no character
const ADA = 931;   // the Snap's owner
const BEA = 932;   // a visitor who reports it
const CY = 933;    // blocks Ada
const STREET = 'LLI32G3NUTD100I';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

function rmtree(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f) {
        $f->isDir() ? rmdir($f->getPathname()) : unlink($f->getPathname());
    }
    rmdir($dir);
}

$name = 'test_groddle_snapmod_' . bin2hex(random_bytes(4));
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
    $conn->query('CREATE TABLE ' . PREFIX . "posts (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, post_author bigint(20) unsigned NOT NULL DEFAULT 0, post_date datetime NOT NULL DEFAULT '2000-01-01 00:00:00', post_content longtext NOT NULL, post_title text NOT NULL, post_status varchar(20) NOT NULL DEFAULT 'publish', post_type varchar(20) NOT NULL DEFAULT 'post', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', rtrim($game, '/'));
    $site->setOption(Snaps::SEALED_OPTION, '1');
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    $person = static function (int $id, ?string $character, string $role = 'subscriber') use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$role => true])]);
        if ($character === null) {
            return;
        }
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        $state = ['player' => ['level' => 7, 'imaginationUpgrades' => ['snapshotting']]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    };
    $person(ADMIN, null, 'administrator');
    $person(ADA, 'Zz Mod Ada');
    $person(BEA, 'Zz Mod Bea');
    $person(CY, 'Zz Mod Cy');
    $db->execute('INSERT INTO ' . $db->table(Groddle\Minn\Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (?, ?, ?)', [CY, ADA, $at($now)]);

    $dir = Snaps::dir();
    @mkdir($dir, 0755, true);
    $table = $db->table(Snaps::TABLE);
    $jpeg = "\xFF\xD8\xFF" . str_repeat('snapmod', 40) . "\xFF\xD9";
    $insert = static function (int $owner, int $public, string $caption) use ($db, $table, $at, $now, $dir, $jpeg): int {
        $file = bin2hex(random_bytes(16)) . '.jpg';
        file_put_contents("{$dir}/{$file}", $jpeg);
        $db->execute("INSERT INTO {$table} (user_id, file, street, x, y, caption, width, height, bytes, created_at, public) VALUES (?, ?, ?, 10, 20, ?, 960, 540, ?, ?, ?)", [$owner, $file, STREET, $caption, strlen($jpeg), $at($now), $public]);
        return $db->insertId();
    };
    $adaPublic = $insert(ADA, 1, 'Ada on the wall');
    $adaPrivate = $insert(ADA, 0, 'Ada kept');
    $out['ids'] = ['adaPublic' => $adaPublic, 'adaPrivate' => $adaPrivate];

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array $body = [], array $query = []): Request => new Request($method, $path, $query, [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            $body = json_decode($r->body, true);
            return ['status' => $r->status, 'body' => is_array($body) ? $body : null, 'headers' => $r->headers, 'html' => is_array($body) ? '' : $r->body];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode];
        } catch (RouteMiss) {
            return ['status' => 404, 'code' => 'route_miss'];
        }
    };
    $report = static function (int $as, int $owner, int $id, string $why = '') use ($request, $seams, $answer): array {
        $r = $request(Method::Post, "/groddle/v1/snaps/{$owner}/{$id}/report", ['why' => $why]);
        return $answer(static fn (): Response => (new SnapModeration($seams($as, $r)))->report($r, (string) $owner, (string) $id));
    };
    $hide = static function (int $as, int $id, bool $on) use ($request, $seams, $answer): array {
        $r = $request(Method::Post, '/groddle/v1/admin/snap_hide', ['id' => $id, 'hidden' => $on]);
        return $answer(static fn (): Response => (new SnapModeration($seams($as, $r)))->hide($r));
    };
    $list = static function (string $show) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, '/groddle/v1/admin/snaps', [], ['show' => $show]);
        return $answer(static fn (): Response => (new SnapModeration($seams(ADMIN, $r)))->index($r));
    };
    $framed = static function (int $as, int $owner, int $id) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, "/groddle/v1/snaps/framed/{$owner}/{$id}");
        $a = $answer(static fn (): Response => (new Snaps($seams($as, $r)))->framed($r, (string) $owner, (string) $id));
        return ['status' => $a['status'], 'snap' => $a['body']['snap'] ?? null, 'hidden' => $a['body']['hidden'] ?? null];
    };
    $random = static function (int $as) use ($request, $seams, $answer): ?int {
        $r = $request(Method::Get, '/groddle/v1/snaps/random');
        $a = $answer(static fn (): Response => (new Snaps($seams($as, $r)))->random($r));
        return isset($a['body']['snap']['id']) ? (int) $a['body']['snap']['id'] : null;
    };
    $album = static function (int $as) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, '/groddle/v1/snaps');
        $a = $answer(static fn (): Response => (new Snaps($seams($as, $r)))->mine($r));
        $by = [];
        foreach ($a['body']['snaps'] ?? [] as $s) {
            $by[$s['id']] = ['hidden' => $s['hidden'] ?? null, 'public' => $s['public'], 'page' => $s['page']];
        }
        return $by;
    };
    $picture = static function (int $as, int $owner, int $id) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, "/players/{$owner}/snaps/{$id}/picture");
        $a = $answer(static fn (): Response => (new PlayerPages($seams($as, $r), StaticRoot::fromSite($seams($as, $r))))->snapPicture($r, (string) $owner, (string) $id, 'picture'));
        return ['status' => $a['status'], 'cache' => $a['headers']['Cache-Control'] ?? null];
    };
    $page = static function (int $as, int $id) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, "/players/zz-mod-ada/snaps/{$id}/");
        $a = $answer(static fn (): Response => (new PlayerPages($seams($as, $r), StaticRoot::fromSite($seams($as, $r))))->snapPage($r, 'zz-mod-ada', (string) $id));
        $html = $a['html'] ?? '';
        return ['status' => $a['status'], 'report' => str_contains($html, 'data-snap-report=""'), 'reportScript' => str_contains($html, 'players/snap-report.js'), 'hiddenNote' => str_contains($html, 'data-snap-hidden'), 'noindex' => str_contains($html, 'noindex'), 'ogImage' => str_contains($html, 'property="og:image" content="https://groddle.test/players/')];
    };
    $state = static function () use ($album, $framed, $random, $picture, $page, $db, $adaPublic): array {
        return [
            'framedVisitor' => $framed(BEA, ADA, $adaPublic),
            'framedOwner' => $framed(ADA, 0, $adaPublic),
            'random' => $random(BEA),
            'publicOf' => array_map(static fn (array $r): int => (int) $r['id'], Snaps::publicOf($db, ADA, BEA)),
            'album' => $album(ADA)[$adaPublic] ?? null,
            'pictureVisitor' => $picture(BEA, ADA, $adaPublic),
            'pictureSignedOut' => $picture(0, ADA, $adaPublic),
            'pictureOwner' => $picture(ADA, ADA, $adaPublic),
            'pictureAdmin' => $picture(ADMIN, ADA, $adaPublic),
            'pageVisitor' => $page(BEA, $adaPublic),
            'pageOwner' => $page(ADA, $adaPublic),
        ];
    };

    $out['before'] = $state();
    $out['adminPrivatePicture'] = $picture(ADMIN, ADA, $adaPrivate);

    // == Report ==
    $first = $report(BEA, ADA, $adaPublic, 'Not a nice picture');
    $ticket = (int) ($first['body']['ticket'] ?? 0);
    $store = new TicketStore($db);
    $msg = $store->first($ticket);
    $pic = $store->picture($ticket);
    $out['report'] = [
        'first' => ['status' => $first['status'], 'body' => $first['body'] ?? null, 'code' => $first['code'] ?? null],
        'again' => $report(BEA, ADA, $adaPublic),
        'own' => $report(ADA, ADA, $adaPublic),
        'private' => $report(BEA, ADA, $adaPrivate),
        'blocked' => $report(CY, ADA, $adaPublic),
        'admin' => $report(ADMIN, ADA, $adaPublic),
        'missing' => $report(BEA, ADA, 999999),
        'ticket' => $ticket > 0 ? ['subject' => (string) ($store->find($ticket)['subject'] ?? ''), 'player' => (int) ($store->find($ticket)['player_user_id'] ?? 0), 'context' => TicketStore::contextOf((array) $store->find($ticket))] : null,
        'message' => (string) ($msg['body'] ?? ''),
        'picture' => $pic === null ? null : ['same' => (string) $pic['picture'] === $jpeg, 'width' => (int) $pic['width'], 'height' => (int) $pic['height']],
        'kind' => PlayerReports::forTicket($db, $ticket, []),
        'listed' => PlayerReports::reportedOf($db, [$ticket])[$ticket] ?? null,
        'rows' => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table(SnapModeration::TABLE)),
    ];

    // == The console: the reported list, Hide ==
    $out['listReported'] = $list('reported');
    $out['hide'] = $hide(ADMIN, $adaPublic, true);
    $out['hideMissing'] = $hide(ADMIN, 999999, true);
    $out['hidden'] = $state();
    $out['reportHidden'] = $report(CY, ADA, $adaPublic);
    $out['listHidden'] = $list('hidden');
    $out['listPublic'] = $list('public');
    $out['threadAfterHide'] = PlayerReports::forTicket($db, $ticket, []);
    // The owner makes it private and public again: still hidden.
    $db->execute("UPDATE {$table} SET public = 0 WHERE id = ?", [$adaPublic]);
    $db->execute("UPDATE {$table} SET public = 1 WHERE id = ?", [$adaPublic]);
    $out['stillHidden'] = $framed(BEA, ADA, $adaPublic);

    // == Show again ==
    $out['unhide'] = $hide(ADMIN, $adaPublic, false);
    $out['shown'] = $state();
    $out['actions'] = $db->rows('SELECT admin_user_id, player_user_id, kind, detail, delivery FROM ' . $db->table(AdminConsole::ACTIONS) . ' ORDER BY id');
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE) . "\n";
