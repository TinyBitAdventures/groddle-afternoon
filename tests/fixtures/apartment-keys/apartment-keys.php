<?php
/**
 * Runs the site repo's apartment keys (groddle-afternoon-site src/Neighbours.php
 * grantKey, revokeKey, keyRows, keyIn, dropHomeKeys; src/LedgerBoxes.php a
 * key-holder at a cabinet in the apartment; src/HomeTending.php the balcony's
 * gardens) against a throwaway MariaDB database and prints what happened as JSON
 * (tests/apartment-keys.test.js). The database is made here
 * (test_groddle_aptkeys_<hex>, from the site's minn.json declarations) and dropped
 * at the end; nothing else is touched.
 *
 *   php tests/fixtures/apartment-keys/apartment-keys.php <engine public/minn> <groddle-afternoon-site> run <host> <user> <pass>
 */

declare(strict_types=1);

[, $engine, $extension, $mode, $host, $user, $pass] = $argv;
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

use Groddle\Minn\Economy;
use Groddle\Minn\HomeTending;
use Groddle\Minn\Ledger;
use Groddle\Minn\LedgerBoxes;
use Groddle\Minn\LedgerStarter;
use Groddle\Minn\Neighbours as N;
use Minn\Db;

const PREFIX = 'wp_';
const OWNER = 7;
const APTHOLDER = 9;
const HOUSEHOLDER = 10;
const STRANGER = 11;

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_aptkeys_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE `{$name}`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach (['groddle_ledger', 'groddle_ledger_items', 'groddle_trades', 'groddle_ledger_log', 'groddle_mp_saves', 'groddle_ignores', 'groddle_house_keys', 'groddle_apartment_keys', 'groddle_home_keys', 'groddle_quarter_lots', 'groddle_players', 'groddle_furniture_sales', 'groddle_home_boxes', 'groddle_home_box_ops', 'groddle_ledger_credited', 'groddle_ledger_outcomes'] as $t) {
        $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE ' . PREFIX . 'users (ID bigint(20) unsigned NOT NULL, user_login varchar(60) NOT NULL, display_name varchar(250) NOT NULL, PRIMARY KEY (ID))');
    $db = new Db($conn, PREFIX);
    $now = time();
    $stamp = static fn (int $ago): string => gmdate('Y-m-d H:i:s', $now - $ago);
    foreach ([OWNER => 'Ada', APTHOLDER => 'Bo', HOUSEHOLDER => 'Cy', STRANGER => 'Di'] as $id => $n) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, display_name) VALUES (?, ?, ?)', [$id, "player-{$id}", $n]);
    }

    // —— The owner: a house, and an apartment with a cabinet and a balcony garden ——
    $saveOf = static fn (array $state): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
    $ownerState = [
        'inventory' => (object) [],
        'player' => ['currants' => 0],
        'systems' => ['home' => ['owned' => true], 'features' => ['homes' => [
            'decor' => ['placed' => [['id' => 5, 'classTsid' => 'bag_furniture_cabinet', 'x' => 300, 'y' => 620, 'contents' => [['classTsid' => 'plum', 'count' => 2], null]]], 'storage' => (object) []],
            'apartment' => ['placed' => [['id' => 5, 'classTsid' => 'bag_cabinet_crap_2_3', 'x' => 900, 'y' => 620, 'contents' => [['classTsid' => 'apple', 'count' => 3], null, null]]]],
        ]]],
    ];
    $saves = [OWNER => $ownerState, APTHOLDER => ['inventory' => (object) ['cherry' => 4], 'player' => ['currants' => 0]], HOUSEHOLDER => ['inventory' => (object) [], 'player' => ['currants' => 0]], STRANGER => ['inventory' => (object) [], 'player' => ['currants' => 0]]];
    foreach ($saves as $id => $state) {
        $db->execute('INSERT INTO ' . $db->table('groddle_mp_saves') . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveOf($state), gmdate('Y-m-d H:i:s')]);
    }
    $db->execute('INSERT INTO ' . $db->table('groddle_quarter_lots') . " (street, lot, user_id, claimed_at, kind) VALUES ('GDOBRNDMU2V2Q34', 240, ?, ?, 'apartment')", [OWNER, $stamp(0)]);

    $refusal = static function (callable $fn): ?string {
        try {
            $fn();
            return null;
        } catch (Minn\RestError $e) {
            return $e->errorCode . ': ' . $e->getMessage();
        }
    };

    // —— Keys by place ——
    $out['hasApartment'] = [OWNER => N::hasApartment($db, OWNER), APTHOLDER => N::hasApartment($db, APTHOLDER)];
    $out['grant'] = [
        'apt' => N::grantKey($db, OWNER, APTHOLDER, N::PLACE_APARTMENT, true, $stamp(20)),
        'house' => N::grantKey($db, OWNER, HOUSEHOLDER, N::PLACE_HOUSE, true, $stamp(10)),
        'aptAgain' => N::grantKey($db, OWNER, APTHOLDER, N::PLACE_APARTMENT, true, $stamp(5)),
    ];
    $out['noApartment'] = $refusal(fn () => N::grantKey($db, APTHOLDER, OWNER, N::PLACE_APARTMENT, N::hasApartment($db, APTHOLDER), $stamp(0)));
    $out['badPlace'] = $refusal(fn () => N::keyPlace('attic'));
    $out['places'] = [N::keyPlace(null), N::keyPlace('house'), N::keyPlace('apartment'), N::keyPlace('treehouse:2')];
    $out['keyIn'] = [
        'aptHolderApt' => N::keyIn($db, OWNER, APTHOLDER, N::PLACE_APARTMENT),
        'aptHolderHouse' => N::keyIn($db, OWNER, APTHOLDER, N::PLACE_HOUSE),
        'houseHolderHouse' => N::keyIn($db, OWNER, HOUSEHOLDER, N::PLACE_HOUSE),
        'houseHolderApt' => N::keyIn($db, OWNER, HOUSEHOLDER, N::PLACE_APARTMENT),
    ];
    $out['ownerRows'] = N::keyRows($db, OWNER);
    $out['holderRows'] = N::keyRows($db, APTHOLDER);

    // The limits hold per place (config_prod.js:48-49): a full apartment keyring leaves the house's open.
    for ($i = 0; $i < N::HOUSE_LIMIT - 1; $i++) {
        $db->execute('INSERT INTO ' . N::keysTable($db, N::PLACE_APARTMENT) . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [OWNER, 1000 + $i, $stamp(30)]);
    }
    $out['limits'] = [
        'aptFull' => $refusal(fn () => N::grantKey($db, OWNER, STRANGER, N::PLACE_APARTMENT, true, $stamp(0))),
        'houseOpen' => $refusal(fn () => N::grantKey($db, OWNER, STRANGER, N::PLACE_HOUSE, true, $stamp(0))),
    ];
    N::revokeKey($db, OWNER, STRANGER, N::PLACE_HOUSE);
    $db->execute('DELETE FROM ' . N::keysTable($db, N::PLACE_APARTMENT) . ' WHERE holder_id >= 1000');

    // One keyring for every key (players/inc_acl_keys.js:33 acl_keys_count_received): a holder with 100
    // house keys has no room for an apartment key, and the other way round.
    for ($i = 0; $i < N::PLAYER_LIMIT; $i++) {
        $db->execute('INSERT INTO ' . N::keysTable($db, N::PLACE_HOUSE) . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [2000 + $i, STRANGER, $stamp(30)]);
    }
    $out['ring'] = [
        'count' => N::receivedKeys($db, STRANGER),
        'aptAfterHouses' => $refusal(fn () => N::grantKey($db, OWNER, STRANGER, N::PLACE_APARTMENT, true, $stamp(0))),
    ];
    $db->execute('DELETE FROM ' . N::keysTable($db, N::PLACE_HOUSE) . ' WHERE owner_id >= 2000');
    for ($i = 0; $i < N::PLAYER_LIMIT; $i++) {
        $db->execute('INSERT INTO ' . N::keysTable($db, N::PLACE_APARTMENT) . ' (owner_id, holder_id, granted_at) VALUES (?, ?, ?)', [2000 + $i, STRANGER, $stamp(30)]);
    }
    $out['ring']['houseAfterApts'] = $refusal(fn () => N::grantKey($db, OWNER, STRANGER, N::PLACE_HOUSE, true, $stamp(0)));
    $db->execute('DELETE FROM ' . N::keysTable($db, N::PLACE_APARTMENT) . ' WHERE owner_id >= 2000');
    $out['ring']['roomAgain'] = $refusal(fn () => N::grantKey($db, OWNER, STRANGER, N::PLACE_APARTMENT, true, $stamp(0)));
    N::revokeKey($db, OWNER, STRANGER, N::PLACE_APARTMENT);

    // —— A key-holder at the apartment's cabinet ——
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    $run(function () use ($ledger, $now): void {
        foreach ([OWNER, APTHOLDER, HOUSEHOLDER] as $id) {
            $ledger->lock($id, $now);
        }
    });
    $eco = Economy::shared();
    $pack = LedgerStarter::table();
    $aptUid = LedgerBoxes::apartmentUid(5);
    $op = static fn (): string => 'cab-' . bin2hex(random_bytes(8));
    $out['uids'] = ['apt' => $aptUid, 'place' => LedgerBoxes::place($aptUid), 'house' => LedgerBoxes::place(5)];
    $out['rows'] = [
        'apt' => LedgerBoxes::cabinetRow(N::state($db, OWNER), $aptUid)?->classTsid,
        'house' => LedgerBoxes::cabinetRow(N::state($db, OWNER), 5)?->classTsid,
    ];
    $out['cabinet'] = [
        'aptHolderTakesApt' => $run(fn () => LedgerBoxes::cabinetMove($db, $ledger, $eco, $pack, $op(), APTHOLDER, OWNER, $aptUid, 'take', 0, 'apple', 2, $now)),
        'aptHolderAtHouse' => $run(fn () => LedgerBoxes::cabinetMove($db, $ledger, $eco, $pack, $op(), APTHOLDER, OWNER, 5, 'take', 0, 'plum', 1, $now)),
        'houseHolderAtApt' => $run(fn () => LedgerBoxes::cabinetMove($db, $ledger, $eco, $pack, $op(), HOUSEHOLDER, OWNER, $aptUid, 'take', 0, 'apple', 1, $now)),
        'houseHolderAtHouse' => $run(fn () => LedgerBoxes::cabinetMove($db, $ledger, $eco, $pack, $op(), HOUSEHOLDER, OWNER, 5, 'take', 0, 'plum', 1, $now)),
    ];
    $p = $ledger->peek(APTHOLDER);
    $out['aptHolderApples'] = (int) (((array) ($p['items'] ?? []))['apple'] ?? 0);
    // The owner, offline all along, loads: the take came out of that very cabinet in the apartment.
    $stored = json_decode((string) $db->value('SELECT data FROM ' . $db->table('groddle_mp_saves') . ' WHERE user_id = ?', [OWNER]), true)['entries'];
    $caught = $run(fn () => $ledger->catchUp(OWNER, $stored, $now));
    $state = json_decode($caught['entries']['playerState'], true);
    $out['aptCabinetCaughtUp'] = $state['systems']['features']['homes']['apartment']['placed'][0]['contents'] ?? null;
    $out['houseCabinetCaughtUp'] = $state['systems']['features']['homes']['decor']['placed'][0]['contents'] ?? null;

    // —— The balcony's gardens (HomeTending): the apartment's key tends them, the house's does not ——
    $out['mayTend'] = [
        'balconyAptKey' => HomeTending::mayTend('balcony', false, true),
        'balconyHouseKey' => HomeTending::mayTend('balcony', true, false),
        'backAptKey' => HomeTending::mayTend('back', false, true),
        'backHouseKey' => HomeTending::mayTend('back', true, false),
        'street' => HomeTending::mayTend('street', false, false),
    ];
    $out['act'] = HomeTending::act(['yard' => 'balcony', 'garden' => 'g1', 'plot' => '1-1', 'act' => 'water']);
    $homes = json_decode('{"apartment":{"placed":[],"balcony":{"gardens":{"g1":{"plots":{"1-1":{"state":"clean","wet":false}}}}}}}', false);
    $over = HomeTending::overlay($homes, [['id' => 'tend-1', 'visitor_id' => APTHOLDER, 'yard' => 'balcony', 'garden' => 'g1', 'plot' => '1-1', 'act' => 'water', 'seed' => '', 'at_ms' => $now * 1000]]);
    $out['balconyWatered'] = $over->apartment->balcony->gardens->g1->plots->{'1-1'}->wet ?? null;

    // —— Giving the apartment up clears its keys, the house's stay ——
    $out['dropped'] = N::dropHomeKeys($db, OWNER, N::PLACE_APARTMENT, 0);
    $out['afterGiveUp'] = N::keyRows($db, OWNER);

    // —— A revoke is per place ——
    N::grantKey($db, OWNER, APTHOLDER, N::PLACE_APARTMENT, true, $stamp(0));
    $out['revoke'] = [
        'houseKeyOfAptHolder' => N::revokeKey($db, OWNER, APTHOLDER, N::PLACE_HOUSE),
        'aptKey' => N::revokeKey($db, OWNER, APTHOLDER, N::PLACE_APARTMENT),
        'again' => N::revokeKey($db, OWNER, APTHOLDER, N::PLACE_APARTMENT),
    ];
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS `{$name}`");
    $out['droppedDb'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES);
