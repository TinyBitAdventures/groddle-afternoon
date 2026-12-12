<?php
/**
 * Runs the site repo's Patch Hoodie rules (groddle-afternoon-site src/PatchHoodie.php: who wears it and who is
 * on the team for /code, the console's switch and its refusal of a player, its route's policy) against a
 * throwaway MariaDB database, and prints what happened as JSON (tests/patch-hoodie-devlook.test.js). The
 * database is made here (test_groddle_hoodie_<hex>: users, usermeta, the logins and the console's actions
 * from the site's minn.json) and dropped at the end; nothing else is touched.
 *
 *   php tests/fixtures/patch-hoodie/patch-hoodie.php <engine public/minn> <groddle-afternoon-site> <host> <user> <pass>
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
use Groddle\Minn\PatchHoodie;
use Minn\Auth\Capabilities;
use Minn\Db;
use Minn\Http\Route;
use Minn\RestError;

const PREFIX = 'wp_';
const ADMIN = 7;     // an administrator's own account
const ALT = 8;       // an extra character of the administrator's login (a subscriber's role, Logins)
const PLAYER = 9;    // a player
const OTHER = 10;    // another player

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_hoodie_' . bin2hex(random_bytes(4));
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
    // ALT is an extra character of the administrator's login: on the team (Team), as a ban treats it.
    $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at) VALUES (?, ?, ?)', [ALT, ADMIN, '2026-11-02 00:00:00']);

    $all = [ADMIN, ALT, PLAYER, OTHER];
    $keys = static fn (array $m): array => array_map('intval', array_keys($m));
    // —— On by default for the team; a player never ——
    $out['byDefault'] = $keys(PatchHoodie::of($db, $all));
    $out['team'] = [ADMIN => PatchHoodie::team($db, ADMIN), ALT => PatchHoodie::team($db, ALT), PLAYER => PatchHoodie::team($db, PLAYER), 0 => PatchHoodie::team($db, 0)];
    $out['setting'] = [ADMIN => PatchHoodie::setting($db, ADMIN), ALT => PatchHoodie::setting($db, ALT), PLAYER => PatchHoodie::setting($db, PLAYER), 0 => PatchHoodie::setting($db, 0)];

    // —— The console's switch: off, then on again; a player refused, a stranger not found ——
    $out['off'] = PatchHoodie::change($db, ADMIN, ADMIN, false);
    $out['afterOff'] = $keys(PatchHoodie::of($db, $all));
    $out['wearsAfterOff'] = [ADMIN => PatchHoodie::wears($db, ADMIN), ALT => PatchHoodie::wears($db, ALT)];
    $out['teamAfterOff'] = PatchHoodie::team($db, ADMIN);
    $out['on'] = PatchHoodie::change($db, ADMIN, ADMIN, true);
    $out['afterOn'] = $keys(PatchHoodie::of($db, $all));
    $refused = static function (callable $fn): array {
        try {
            $fn();
            return ['refused' => false];
        } catch (RestError $e) {
            return ['refused' => true, 'error' => $e->errorCode, 'status' => $e->status, 'message' => $e->getMessage()];
        }
    };
    $out['player'] = $refused(static fn () => PatchHoodie::change($db, ADMIN, PLAYER, true));
    $out['playerMeta'] = $db->value('SELECT meta_value FROM ' . $db->table('usermeta') . ' WHERE user_id = ? AND meta_key = ?', [PLAYER, PatchHoodie::META]);
    $out['playerAfter'] = $keys(PatchHoodie::of($db, [PLAYER]));
    $out['nobody'] = $refused(static fn () => PatchHoodie::change($db, ADMIN, 99, true));
    $out['actions'] = array_map(static fn (array $r): array => ['kind' => (string) $r['kind'], 'admin' => (int) $r['admin_user_id'], 'player' => (int) $r['player_user_id'], 'detail' => json_decode((string) $r['detail'], true)], $db->rows('SELECT * FROM ' . $db->table(AdminConsole::ACTIONS) . ' ORDER BY id'));

    // —— The route's policy, as the engine's gate judges it (Engine::frontGate) ——
    $route = (new ReflectionMethod(PatchHoodie::class, 'set'))->getAttributes(Route::class)[0]->newInstance();
    $policy = ['method' => $route->method->name, 'pattern' => $route->pattern, 'access' => $route->policy?->access->name, 'caps' => $route->policy?->capabilities() ?? [], 'public' => $route->policy?->isPublic() ?? true, 'refuse' => $route->policy?->refuse];
    $caps = Capabilities::fromDb($db);
    $gate = static function (int $id) use ($caps, $policy): string {
        if ($policy['public']) {
            return 'open';
        }
        if ($id === 0) {
            return 'signed out (401)';
        }
        foreach ($policy['caps'] as $cap) {
            if (!$caps->can($id, $cap)) {
                return "{$policy['refuse']} (403)";
            }
        }
        return 'allowed';
    };
    $out['policy'] = $policy;
    $out['gate'] = [ADMIN => $gate(ADMIN), ALT => $gate(ALT), PLAYER => $gate(PLAYER), 0 => $gate(0)];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['dropped'] = (int) $root->query("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name = '{$name}'")->fetch_row()[0] === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
