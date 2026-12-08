<?php
/**
 * Stuck presses (I390, report #1087): runs the site repo's stuck routes (groddle-afternoon-site src/StuckPresses.php,
 * src/StuckPictures.php) against a throwaway MariaDB database with made-up characters and prints what each step
 * answered as JSON (tests/stuck-report-i390.test.js): a press with its picture and context, the day's limit, a
 * refused picture, the console's spots and the press list /groddle-check reads, and who may see a picture. The
 * database (test_groddle_stuck_<hex>) is made here and dropped at the end.
 *
 *   php tests/fixtures/stuck/stuck.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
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
use Groddle\Minn\StuckPictures;
use Groddle\Minn\StuckPresses;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Fake;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Http\RouteMiss;
use Minn\RestError;

const PREFIX = 'wp_';
const ADMIN = 1;   // an administrator
const ADA = 970;   // presses eleven times on one spot
const BO = 971;    // presses once on the same spot, once elsewhere

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$jpeg = static function (int $w, int $h): string {
    $im = imagecreatetruecolor($w, $h);
    for ($x = 0; $x < $w; $x += 8) {
        imagefilledrectangle($im, $x, 0, $x + 7, $h - 1, (int) imagecolorallocate($im, ($x * 7) % 256, ($x * 3) % 256, 120));
    }
    ob_start();
    imagejpeg($im, null, 70);
    return (string) ob_get_clean();
};

$name = 'test_groddle_stuck_' . bin2hex(random_bytes(4));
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
    foreach ([ADMIN => 'Zz Admin', ADA => 'Zz Ada', BO => 'Zz Bo'] as $id => $character) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", gmdate('Y-m-d H:i:s', $now), "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$id === ADMIN ? 'administrator' : 'subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $character, strtolower($character), gmdate('Y-m-d H:i:s', $now)]);
    }

    $caps = Capabilities::fromDb($db);
    $server = new Fake(['*' => ['status' => 'sent']]);
    $request = static fn (Method $method, string $path, mixed $body = null, array $query = []): Request => new Request($method, $path, $query, [], [], $body === null ? '' : (string) json_encode($body), true, 'groddle.test');
    $seams = static fn (int $who, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($who, $caps, '', 'token-' . $who), $server->http());
    $answer = static function (Closure $call): array {
        try {
            $r = $call();
            return ['status' => $r->status, 'body' => json_decode($r->body, true)];
        } catch (RestError $e) {
            return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
        }
    };
    $body = static fn (float $x, float $y, array $over = []): array => $over + [
        'plan' => 'arrival',
        'context' => ['street' => 'GHVP7QOKT403F5Q', 'streetName' => 'Purplysa', 'x' => (string) round($x), 'y' => (string) round($y), 'build' => 'v0.99.0', 'screen' => '1486x933', 'agent' => 'Zz Browser', 'chat' => 'never kept', 'errors' => []],
        'stuck' => [
            'x' => $x, 'y' => $y, 'vx' => -4.5, 'vy' => -0.25, 'onGround' => false, 'gravity' => -0.1, 'physics' => ['gravity'],
            'under' => ['id' => 'pad_floor_7450', 'y' => 520.5, 'dy' => 191.27, 'perm' => -1],
            'trail' => [['t' => -500, 'x' => 640, 'y' => 329.2, 'vx' => -4.5, 'vy' => 0, 'g' => false], ['t' => -250, 'x' => 626.5, 'y' => 329.2, 'vx' => 0, 'vy' => 0, 'g' => false], ['t' => 0, 'x' => 'not a number', 'y' => 1]],
            'im' => 'never kept', 'others' => [['id' => 5]],
        ],
    ];
    $press = static function (int $who, array $b) use ($request, $answer, $seams): array {
        $r = $request(Method::Post, '/groddle/v1/stuck', $b);
        return $answer(static fn () => (new StuckPresses($seams($who, $r)))->press($r));
    };

    // == Presses ==
    $out['first'] = $press(ADA, $body(626.5, 329.23, ['picture' => base64_encode($jpeg(320, 200))]));
    $out['firstRow'] = $db->row('SELECT player_user_id, street, street_name, x, y, spot_x, spot_y, plan, width, height, LENGTH(picture) AS bytes, context FROM ' . $db->table(StuckPresses::TABLE) . ' WHERE id = ?', [$out['first']['body']['id']]);
    $out['badPlan'] = $press(ADA, $body(1, 1, ['plan' => 'anywhere']));
    $out['badPicture'] = $press(BO, $body(650, 350, ['picture' => 'not a jpeg']));
    $out['badPictureRow'] = $db->row('SELECT width, picture IS NULL AS none FROM ' . $db->table(StuckPresses::TABLE) . ' WHERE id = ?', [$out['badPicture']['body']['id'] ?? 0]);
    $out['bo2'] = $press(BO, $body(-1210, 40, ['plan' => 'quest-room']));
    for ($i = 0; $i < 9; $i++) {
        $out['ada'][] = $press(ADA, $body(610 + $i, 320))['status'];
    }
    $out['eleventh'] = $press(ADA, $body(612, 320));
    // A day later the limit has room again: the presses are dated back a day.
    $db->execute('UPDATE ' . $db->table(StuckPresses::TABLE) . ' SET created_at = ? WHERE player_user_id = ? AND id <= ?', [gmdate('Y-m-d H:i:s', $now - 86400 - 60), ADA, $out['first']['body']['id']]);
    $out['afterDay'] = $press(ADA, $body(605, 330))['status'];

    // == The console's Stuck tab and /groddle-check ==
    $admin = static function (string $what, array $query = []) use ($request, $answer, $seams): array {
        $r = $request(Method::Get, $what === 'spots' ? '/groddle/v1/admin/stuck' : '/groddle/v1/admin/stuck/presses', null, $query);
        return $answer(static fn () => $what === 'spots' ? (new StuckPresses($seams(ADMIN, $r)))->spots($r) : (new StuckPresses($seams(ADMIN, $r)))->presses($r));
    };
    $out['spots'] = $admin('spots', ['days' => '7']);
    $out['presses'] = $admin('presses', ['after' => '0']);
    $out['pressesAfter'] = $admin('presses', ['after' => (string) $out['bo2']['body']['id']]);
    $out['pressesBad'] = $admin('presses', ['after' => '-1']);

    // == Pictures: administrators only ==
    $picture = static function (int $who, int $id) use ($request, $seams): array {
        $r = $request(Method::Get, "/stuck-pictures/{$id}");
        try {
            $res = (new StuckPictures($seams($who, $r)))->picture($r, (string) $id);
            return ['status' => $res->status, 'type' => $res->headers['Content-Type'] ?? '', 'cache' => $res->headers['Cache-Control'] ?? '', 'jpeg' => str_starts_with($res->body, "\xFF\xD8\xFF")];
        } catch (RouteMiss) {
            return ['status' => 404];
        }
    };
    $first = (int) $out['first']['body']['id'];
    $out['picture'] = [
        'admin' => $picture(ADMIN, $first),
        'own player' => $picture(ADA, $first),
        'other player' => $picture(BO, $first),
        'signed out' => $picture(0, $first),
        'no picture' => $picture(ADMIN, (int) ($out['badPicture']['body']['id'] ?? 0)),
    ];
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), "\n";
