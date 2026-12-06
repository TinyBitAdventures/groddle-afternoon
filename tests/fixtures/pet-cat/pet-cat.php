<?php
/**
 * Runs the site repo's staff pet cat rules (groddle-afternoon-site src/PetCat.php: who may keep one, the
 * console's give and take away and its refusal of a player, one per character, the owner's naming and its
 * cleaning, what a visitor sees, the routes' policies) against a throwaway MariaDB database, and prints what
 * happened as JSON (tests/pet-cat.test.js). The database is made here (test_groddle_petcat_<hex>: users,
 * usermeta, the logins, characters and the console's actions from the site's minn.json) and dropped at the
 * end; nothing else is touched.
 *
 *   php tests/fixtures/pet-cat/pet-cat.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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

use Groddle\Minn\AdminConsole;
use Groddle\Minn\Logins;
use Groddle\Minn\PetCat;
use Groddle\Minn\WordFilter;
use Minn\Auth\Capabilities;
use Minn\Db;
use Minn\Http\Route;
use Minn\RestError;

const PREFIX = 'wp_';
const ADMIN = 7;     // an administrator's own account
const ALT = 8;       // an extra character of the administrator's login (a subscriber's role, Logins)
const PLAYER = 9;    // a player
const OTHER = 10;    // another player, a visitor

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_petcat_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach ([Logins::TABLE, AdminConsole::ACTIONS, 'groddle_players'] as $t) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $db = new Db($conn, PREFIX);

    foreach ([ADMIN => ['Zz Admin', 'administrator'], ALT => ['Zz Alt', 'subscriber'], PLAYER => ['Zz Player', 'subscriber'], OTHER => ['Zz Other', 'subscriber']] as $id => [$display, $role]) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_registered, display_name) VALUES (?, ?, ?, ?)', [$id, strtolower(str_replace(' ', '', $display)), '2026-11-01 00:00:00', $display]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize([$role => true])]);
    }
    $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at) VALUES (?, ?, ?)', [ALT, ADMIN, '2026-11-02 00:00:00']);

    $refused = static function (callable $fn): array {
        try {
            $fn();
            return ['refused' => false];
        } catch (RestError $e) {
            return ['refused' => true, 'error' => $e->errorCode, 'status' => $e->status, 'message' => $e->getMessage()];
        }
    };
    $metaRows = static fn (int $id): int => (int) $db->value('SELECT COUNT(*) FROM ' . $db->table('usermeta') . ' WHERE user_id = ? AND meta_key = ?', [$id, PetCat::META]);
    $all = [ADMIN, ALT, PLAYER, OTHER];

    // —— None by default; the console's setting: null for a player ——
    $out['before'] = [ADMIN => PetCat::of($db, ADMIN), PLAYER => PetCat::of($db, PLAYER)];
    $out['setting'] = [ADMIN => PetCat::setting($db, ADMIN), ALT => PetCat::setting($db, ALT), PLAYER => PetCat::setting($db, PLAYER), 0 => PetCat::setting($db, 0)];

    // —— The console gives one to the team; a player refused, a stranger not found ——
    $out['give'] = PetCat::change($db, ADMIN, ADMIN, true);
    $out['giveAlt'] = PetCat::change($db, ADMIN, ALT, true);
    $out['player'] = $refused(static fn () => PetCat::change($db, ADMIN, PLAYER, true));
    $out['playerRows'] = $metaRows(PLAYER);
    $out['nobody'] = $refused(static fn () => PetCat::change($db, ADMIN, 99, true));
    $out['kept'] = array_map('intval', array_keys(PetCat::keptBy($db, $all)));
    $out['settingAfter'] = [ADMIN => PetCat::setting($db, ADMIN), PLAYER => PetCat::setting($db, PLAYER)];

    // —— The owner names it (cleaned as a Heli Kitty's), renames it any time; one cat each ——
    $out['named'] = PetCat::rename($db, ADMIN, 'Mr. Whiskers!! the 3rd');
    $out['long'] = PetCat::rename($db, ADMIN, str_repeat('Ab', 20));
    $out['renamed'] = PetCat::rename($db, ADMIN, 'Biscuit');
    $out['empty'] = $refused(static fn () => PetCat::rename($db, ADMIN, '!!!'));
    $out['afterEmpty'] = PetCat::of($db, ADMIN);
    $out['giveAgain'] = PetCat::change($db, ADMIN, ADMIN, true);
    $out['oneEach'] = ['rows' => $metaRows(ADMIN), 'cat' => PetCat::of($db, ADMIN)];

    // —— Kept: read back on a fresh connection (a reload) ——
    $fresh = new Db(connect($host, $user, $pass, $name), PREFIX);
    $out['reloaded'] = PetCat::of($fresh, ADMIN);

    // —— Nobody else names it: a player keeps none to name, a forged meta row shows nothing ——
    $out['playerNames'] = $refused(static fn () => PetCat::rename($db, PLAYER, 'Mine now'));
    $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [PLAYER, PetCat::META, json_encode(['name' => 'Forged'])]);
    $out['forged'] = ['of' => PetCat::of($db, PLAYER), 'view' => PetCat::view($db, PLAYER, OTHER), 'kept' => array_map('intval', array_keys(PetCat::keptBy($db, [PLAYER]))), 'rename' => $refused(static fn () => PetCat::rename($db, PLAYER, 'Again'))];

    // —— What a visitor sees: the name through the word filter; the owner the name as given ——
    $bad = 'shit kitty';
    $out['filterHas'] = WordFilter::has($bad);
    PetCat::rename($db, ADMIN, $bad);
    $out['ownerView'] = PetCat::view($db, ADMIN, ADMIN);
    $out['visitorView'] = PetCat::view($db, ADMIN, OTHER);
    $out['filtered'] = WordFilter::text($bad);
    $out['noCatView'] = PetCat::view($db, OTHER, ADMIN);
    PetCat::rename($db, ADMIN, 'Biscuit');

    // —— Take it away ——
    $out['takeAlt'] = PetCat::change($db, ADMIN, ALT, false);
    $out['afterTake'] = ['of' => PetCat::of($db, ALT), 'rows' => $metaRows(ALT), 'setting' => PetCat::setting($db, ALT)];
    $out['actions'] = array_map(static fn (array $r): array => ['kind' => (string) $r['kind'], 'player' => (int) $r['player_user_id'], 'detail' => json_decode((string) $r['detail'], true)], $db->rows('SELECT * FROM ' . $db->table(AdminConsole::ACTIONS) . ' ORDER BY id'));

    // —— The sanitizer, as the game's sanitizeKittyName ——
    $out['sanitize'] = array_map([PetCat::class, 'sanitize'], ['Tom & Jerry', '  spaced  ', str_repeat('x', 40), 'Café Noir', 'a<b>c', 42, null]);

    // —— The routes' policies, as the engine's gate judges them (Engine::frontGate) ——
    $caps = Capabilities::fromDb($db);
    foreach (['set', 'show', 'name'] as $m) {
        $route = (new ReflectionMethod(PetCat::class, $m))->getAttributes(Route::class)[0]->newInstance();
        $out['policy'][$m] = ['method' => $route->method->name, 'pattern' => $route->pattern, 'access' => $route->policy?->access->name, 'caps' => $route->policy?->capabilities() ?? []];
    }
    $route = (new ReflectionMethod(PetCat::class, 'set'))->getAttributes(Route::class)[0]->newInstance();
    $gate = static function (int $id) use ($caps, $route): string {
        if ($id === 0) {
            return 'signed out (401)';
        }
        foreach ($route->policy?->capabilities() ?? [] as $cap) {
            if (!$caps->can($id, $cap)) {
                return "{$route->policy->refuse} (403)";
            }
        }
        return 'allowed';
    };
    $out['gate'] = [ADMIN => $gate(ADMIN), ALT => $gate(ALT), PLAYER => $gate(PLAYER), 0 => $gate(0)];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = (int) $root->query("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name = '{$name}'")->fetch_row()[0] === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
