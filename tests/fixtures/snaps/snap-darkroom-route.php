<?php
/**
 * Runs the site repo's Crop and Darkroom routes (groddle-afternoon-site src/Snaps.php save with `edit`
 * and `original`, edit, and src/PlayerPages.php 'original'; idea I342) against a throwaway MariaDB
 * database and prints what they answered as JSON (tests/snapframe-342.test.js). The database
 * (test_groddle_darkroom_<hex>) is made here and dropped at the end. The players are made-up fixtures.
 *
 *   php tests/fixtures/snaps/snap-darkroom-route.php <engine public/minn> <groddle-afternoon-site> <game public/> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $game, $host, $user, $pass] = $argv;
$webroot = sys_get_temp_dir() . '/groddle-darkroom-test-' . bin2hex(random_bytes(4));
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

use Groddle\Minn\Characters;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\PlayerPages;
use Groddle\Minn\Snaps;
use Groddle\Minn\StaticRoot;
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
const ADA = 940;   // owns the basic filter pack
const BEA = 941;   // another player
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

/** A made-up picture w x h as JPEG bytes (stripes, so it is not blank). */
function jpeg(int $w, int $h, int $tone): string
{
    $img = imagecreatetruecolor($w, $h);
    for ($y = 0; $y < $h; $y += 20) {
        imagefilledrectangle($img, 0, $y, $w - 1, $y + 19, (int) imagecolorallocate($img, ($y * 3 + $tone) % 256, $tone, 200));
    }
    ob_start();
    imagejpeg($img, null, 85);
    return (string) ob_get_clean();
}

$name = 'test_groddle_darkroom_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name, 'gd' => function_exists('imagecreatetruecolor')];
try {
    $conn = connect($host, $user, $pass, $name);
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
    $site->setOption('groddle_static_root', rtrim($game, '/'));
    $site->setOption(Snaps::SEALED_OPTION, '1');
    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);

    $person = static function (int $id, string $character, array $upgrades) use ($db, $at, $now): void {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), $at($now - 86400)]);
        $state = ['player' => ['level' => 7, 'imaginationUpgrades' => $upgrades]];
        $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
    };
    $person(ADA, 'Zz Dark Ada', ['snapshotting', 'snapshottery_basic_filter_pack']);
    $person(BEA, 'Zz Dark Bea', ['snapshotting']);

    $caps = Capabilities::fromDb($db);
    $request = static fn (Method $method, string $path, array $body = []): Request => new Request($method, $path, [], [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            $body = json_decode($r->body, true);
            return ['status' => $r->status, 'body' => is_array($body) ? $body : null, 'bytes' => is_array($body) ? 0 : strlen($r->body), 'cache' => $r->headers['Cache-Control'] ?? ''];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode];
        } catch (RouteMiss) {
            return ['status' => 404, 'code' => 'route_miss'];
        }
    };
    $table = $db->table(Snaps::TABLE);
    $row = static fn (int $id): ?array => $db->row("SELECT id, user_id, file, caption, width, height, public, hidden, original, recipe, edited_at FROM {$table} WHERE id = ?", [$id]);
    $dir = Snaps::dir();
    // The site keeps one Snap every SNAP_GAP seconds and one change every EDIT_GAP: each step is moved back in time.
    $age = static function () use ($db, $table, $at, $now): void {
        $db->execute("UPDATE {$table} SET created_at = ?, edited_at = IF(edited_at IS NULL, NULL, ?)", [$at($now - 3600), $at($now - 3600)]);
    };
    $save = static function (int $as, array $body) use ($request, $seams, $answer, $age): array {
        $r = $request(Method::Post, '/groddle/v1/snaps', $body + ['caption' => 'A made-up view', 'street' => STREET, 'x' => 10, 'y' => -20]);
        $a = $answer(static fn (): Response => (new Snaps($seams($as, $r)))->save($r));
        $age();
        return $a;
    };
    $edit = static function (int $as, int $id, array $body) use ($request, $seams, $answer, $age): array {
        $r = $request(Method::Post, "/groddle/v1/snaps/{$id}/edit", $body);
        $a = $answer(static fn (): Response => (new Snaps($seams($as, $r)))->edit($r, (string) $id));
        $age();
        return $a;
    };
    $picture = static function (int $as, int $owner, int $id, string $kind) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, "/players/{$owner}/snaps/{$id}/{$kind}");
        return $answer(static fn (): Response => (new PlayerPages($seams($as, $r), StaticRoot::fromSite($seams($as, $r))))->snapPicture($r, (string) $owner, (string) $id, $kind));
    };
    $framed = static function (int $as, int $owner, int $id) use ($request, $seams, $answer): array {
        $r = $request(Method::Get, "/groddle/v1/snaps/framed/{$owner}/{$id}");
        return $answer(static fn (): Response => (new Snaps($seams($as, $r)))->framed($r, (string) $owner, (string) $id));
    };
    $snapOf = static fn (array $a, int $id): ?array => array_values(array_filter($a['body']['snaps'] ?? [], static fn (array $s): bool => $s['id'] === $id))[0] ?? null;
    $exists = static fn (string $file): bool => $file !== '' && is_file("{$dir}/{$file}");

    if (!$out['gd']) {
        throw new RuntimeException('no GD');
    }
    $taken = base64_encode(jpeg(960, 600, 40));
    $cropped = base64_encode(jpeg(494, 240, 90));

    // == Save: a cropped Snap with its recipe keeps the picture as taken ==
    $a = $save(ADA, ['image' => $cropped, 'original' => $taken, 'edit' => ['c' => [0.1, 0.2, 0.5146, 0.4], 'f' => 'boost_filter', 'a' => 0.8]]);
    $cropId = (int) ($a['body']['snap']['id'] ?? 0);
    $r1 = $row($cropId);
    $out['saveCropped'] = [
        'status' => $a['status'], 'code' => $a['code'] ?? null,
        'size' => [$r1['width'] ?? 0, $r1['height'] ?? 0],
        'originalKept' => $exists((string) ($r1['original'] ?? '')),
        'originalSize' => $exists((string) ($r1['original'] ?? '')) ? array_slice(getimagesize("{$dir}/{$r1['original']}"), 0, 2) : null,
        'recipe' => json_decode((string) ($r1['recipe'] ?? ''), true),
        'snap' => $snapOf($a, $cropId),
    ];
    // == Save: nothing changed (a recipe, no original sent) and an older game's save (no recipe) ==
    $a = $save(ADA, ['image' => $taken, 'edit' => ['c' => null, 'f' => '', 'a' => 1]]);
    $plainId = (int) ($a['body']['snap']['id'] ?? 0);
    $out['savePlain'] = ['status' => $a['status'], 'row' => $row($plainId), 'snap' => $snapOf($a, $plainId)];
    $a = $save(ADA, ['image' => $taken]);
    $oldId = (int) ($a['body']['snap']['id'] ?? 0);
    $out['saveOld'] = ['status' => $a['status'], 'row' => $row($oldId), 'snap' => $snapOf($a, $oldId)];
    // == Save: an original sent without a change is not kept; a filter from a pack you have not got is refused ==
    $a = $save(ADA, ['image' => $taken, 'original' => $taken, 'edit' => ['c' => null, 'f' => '']]);
    $out['saveNoChangeOriginal'] = ['status' => $a['status'], 'original' => $row((int) ($a['body']['snap']['id'] ?? 0))['original'] ?? null];
    $a = $save(BEA, ['image' => $cropped, 'original' => $taken, 'edit' => ['c' => null, 'f' => 'boost_filter', 'a' => 1]]);
    $out['saveNotOwnedFilter'] = ['status' => $a['status'], 'code' => $a['code'] ?? null];
    $a = $save(ADA, ['image' => $cropped, 'edit' => ['c' => [0.9, 0, 0.5, 1], 'f' => '']]);
    $out['saveBadCrop'] = ['status' => $a['status'], 'code' => $a['code'] ?? null];

    // == The picture as taken answers its owner only ==
    $out['originalRoute'] = [
        'owner' => $picture(ADA, ADA, $cropId, 'original'),
        'other' => $picture(BEA, ADA, $cropId, 'original'),
        'signedOut' => $picture(0, ADA, $cropId, 'original'),
    ];
    $db->execute("UPDATE {$table} SET public = 1 WHERE id = ?", [$cropId]);
    $out['originalRoute']['otherWhenPublic'] = $picture(BEA, ADA, $cropId, 'original');
    $out['originalRoute']['picturePublic'] = $picture(BEA, ADA, $cropId, 'picture')['status'];

    // == Edit: the caption alone, through the word filter ==
    $framedBefore = $framed(BEA, ADA, $cropId);
    $a = $edit(ADA, $cropId, ['caption' => 'Oh fuck, a rock!']);
    $out['editCaption'] = ['status' => $a['status'], 'row' => $row($cropId), 'snap' => $snapOf($a, $cropId)];
    // == Edit: a new picture from the picture as taken (the original stays; the old picture goes) ==
    $before = $row($cropId);
    $a = $edit(ADA, $cropId, ['image' => base64_encode(jpeg(700, 340, 150)), 'edit' => ['c' => [0, 0, 0.729, 0.5667], 'f' => '', 'a' => 1]]);
    $after = $row($cropId);
    $out['editPicture'] = [
        'status' => $a['status'], 'code' => $a['code'] ?? null,
        'size' => [$after['width'] ?? 0, $after['height'] ?? 0],
        'originalSame' => ($after['original'] ?? '') === ($before['original'] ?? '-'),
        'originalKept' => $exists((string) ($after['original'] ?? '')),
        'oldGone' => !$exists((string) $before['file']) && !$exists(Snaps::smallName((string) $before['file'])),
        'newKept' => $exists((string) $after['file']),
        'recipe' => json_decode((string) ($after['recipe'] ?? ''), true),
        'public' => (int) $after['public'],
        'snap' => $snapOf($a, $cropId),
    ];
    // Frames showing it: the framed route's picture is the new version.
    $out['framed'] = ['before' => $framedBefore['body']['snap'] ?? null, 'after' => $framed(BEA, ADA, $cropId)['body']['snap'] ?? null];

    // == Edit: an unchanged Snap of the Darkroom's time keeps its picture as the original ==
    $before = $row($plainId);
    $a = $edit(ADA, $plainId, ['image' => base64_encode(jpeg(640, 400, 60)), 'edit' => ['c' => null, 'f' => 'bw_fitler', 'a' => 0.5]]);
    $after = $row($plainId);
    $out['editPlain'] = ['status' => $a['status'], 'oldIsOriginal' => ($after['original'] ?? '') === $before['file'] && $exists((string) $after['original']), 'recipe' => json_decode((string) $after['recipe'], true), 'snap' => $snapOf($a, $plainId)];
    // == Edit: an older Snap has no original: its picture is simply replaced ==
    $before = $row($oldId);
    $a = $edit(ADA, $oldId, ['image' => base64_encode(jpeg(640, 400, 70)), 'edit' => ['c' => [0, 0, 0.6667, 0.6667], 'f' => '']]);
    $after = $row($oldId);
    $out['editOld'] = ['status' => $a['status'], 'original' => $after['original'], 'recipe' => $after['recipe'], 'oldGone' => !$exists((string) $before['file']), 'snap' => $snapOf($a, $oldId)];

    // == Refused: a filter you have not got, someone else's Snap, nothing to change ==
    $before = $row($cropId);
    $a = $edit(ADA, $cropId, ['image' => base64_encode(jpeg(640, 400, 80)), 'edit' => ['c' => null, 'f' => 'piggy_filter', 'a' => 1]]);
    $out['editNotOwnedFilter'] = ['status' => $a['status'], 'code' => $a['code'] ?? null, 'unchanged' => $row($cropId) == $before];
    $a = $edit(BEA, $cropId, ['caption' => 'mine now']);
    $out['editOthers'] = ['status' => $a['status'], 'code' => $a['code'] ?? null, 'caption' => $row($cropId)['caption']];
    $a = $edit(ADA, $cropId, []);
    $out['editNothing'] = ['status' => $a['status'], 'code' => $a['code'] ?? null];

    // == Hidden by moderators: never edited, and it stays hidden ==
    $db->execute("UPDATE {$table} SET hidden = 1, hidden_by = 1, hidden_at = ? WHERE id = ?", [$at($now), $cropId]);
    $before = $row($cropId);
    $a = $edit(ADA, $cropId, ['caption' => 'Look again']);
    $b = $edit(ADA, $cropId, ['image' => base64_encode(jpeg(640, 400, 90)), 'edit' => ['c' => null, 'f' => '']]);
    $out['editHidden'] = ['caption' => ['status' => $a['status'], 'code' => $a['code'] ?? null], 'picture' => ['status' => $b['status'], 'code' => $b['code'] ?? null], 'unchanged' => $row($cropId) == $before, 'hidden' => (int) $row($cropId)['hidden'], 'framed' => $framed(BEA, ADA, $cropId)['body']['snap'] ?? 'none'];

    // == Delete takes the picture as taken too; originals never count as Snaps ==
    $keep = (string) $row($plainId)['original'];
    $r = $request(Method::Delete, "/groddle/v1/snaps/{$plainId}");
    $d = $answer(static fn (): Response => (new Snaps($seams(ADA, $r)))->remove($r, (string) $plainId));
    $out['delete'] = ['status' => $d['status'], 'originalGone' => !$exists($keep), 'count' => count($d['body']['snaps'] ?? []), 'max' => $d['body']['max'] ?? null];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
    rmtree($webroot);
}
echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n";
