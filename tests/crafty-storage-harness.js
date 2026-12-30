/** The Crafty Bot storage site code against an in-memory database: shared by the I572 and I919 tests. */
import { execFileSync } from 'node:child_process';
import { SITE_DIR } from '../tools/repos.mjs';
import { PHP } from './php.js';

/**
 * Runs an isolated PHP harness against the real CraftyStorage.php, LedgerBoxes.php,
 * LedgerDrop.php, Ledger.php, LedgerMath.php, SaveShape.php, Economy.php, Neighbours.php
 * using an in-memory Minn\Db implementation (tests exact SQL/FOR UPDATE/state mutations
 * without requiring a live MariaDB server).
 */
export function runPhpHarness(scenario) {
  const phpCode = `<?php
declare(strict_types=1);

namespace Minn {
    class RestError extends \\RuntimeException {
        public function __construct(public readonly string $errorCode, string $message, public readonly int $status = 400, public readonly array $data = []) {
            parent::__construct($message, $status);
        }
    }
    class Json {
        public static function encode(mixed $v): string {
            return (string) json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        }
        public static function decode(string $raw, mixed $or = null): mixed {
            $v = json_decode($raw, true);
            return json_last_error() === JSON_ERROR_NONE ? $v : $or;
        }
    }
    class Db {
        public array $saves = [];
        public array $drops = [];
        public array $boxes = [];
        public array $boxOps = [];
        public array $trades = [];
        public array $furniture = [];
        /** The homes with rooms each owner holds: 'owner|kind|room'. */
        public array $homes = [];
        public array $credited = [];
        public array $ledger = [];
        public array $ledgerItems = [];
        public array $logs = [];
        public array $locks = [];

        public function table(string $name): string { return 'wp_' . $name; }
        public function transaction(callable $work): mixed { return $work(); }

        public function value(string $sql, array $args = []): mixed {
            $r = $this->row($sql, $args);
            if ($r === null) return null;
            return array_values($r)[0] ?? null;
        }

        public function row(string $sql, array $args = []): ?array {
            $all = $this->rows($sql, $args);
            return $all[0] ?? null;
        }

        public function rows(string $sql, array $args = []): array {
            if (str_contains($sql, 'FOR UPDATE')) {
                $this->locks[] = $sql;
            }
            if (str_contains($sql, 'wp_groddle_mp_saves')) {
                $uid = (int) ($args[0] ?? 0);
                return isset($this->saves[$uid]) ? [$this->saves[$uid]] : [];
            }
            if (str_contains($sql, 'wp_groddle_drops')) {
                if (str_contains($sql, 'WHERE id = ?')) {
                    $id = (string) ($args[0] ?? '');
                    return isset($this->drops[$id]) ? [$this->drops[$id]] : [];
                }
                if (str_contains($sql, 'street IN')) {
                    $out = [];
                    foreach ($this->drops as $r) {
                        if (($r['status'] ?? '') === 'ground' && in_array($r['street'], $args, true)) {
                            $out[] = $r;
                        }
                    }
                    return $out;
                }
            }
            if (str_contains($sql, 'wp_groddle_quarter_lots')) {
                return in_array(implode('|', $args), $this->homes, true) ? [['1' => 1]] : [];
            }
            if (str_contains($sql, 'wp_groddle_furniture')) {
                $owner = (int) ($args[0] ?? 0);
                $uid = count($args) > 1 ? (int) $args[1] : null;
                $out = [];
                foreach ($this->furniture as $f) {
                    if ((int) $f['owner_id'] === $owner && ($f['status'] ?? '') === 'listed' && ($uid === null || (int) $f['uid'] === $uid)) {
                        $out[] = $f;
                    }
                }
                return $out;
            }
            if (str_contains($sql, 'wp_groddle_home_box_ops')) {
                $owner = (int) ($args[0] ?? 0);
                $uid = count($args) > 1 ? (int) $args[1] : null;
                $out = [];
                foreach ($this->boxOps as $o) {
                    $trade = $this->trades[$o['op'] . '-o'] ?? null;
                    if ((int) $o['owner_id'] === $owner && ($uid === null || (int) $o['uid'] === $uid)
                        && $trade !== null && ($trade['status'] ?? '') === 'settled' && ($trade['a_applied_at'] ?? null) === null) {
                        $out[] = $o;
                    }
                }
                return $out;
            }
            if (str_contains($sql, 'wp_groddle_home_boxes')) {
                $owner = (int) ($args[0] ?? 0);
                $uid = count($args) > 1 ? (int) $args[1] : null;
                $out = [];
                foreach ($this->boxes as $b) {
                    if ((int) $b['owner_id'] !== $owner) continue;
                    if ($uid !== null && (int) $b['uid'] !== $uid) continue;
                    if (str_contains($sql, 'selling = 1') && ((int) $b['selling'] !== 1 || (int) $b['price'] <= 0)) continue;
                    $out[] = $b;
                }
                return $out;
            }
            if (str_contains($sql, 'wp_groddle_ledger_credited')) {
                [$uid, $kind, $ref] = [$args[0] ?? 0, $args[1] ?? '', $args[2] ?? ''];
                $k = $uid . '|' . $kind . '|' . $ref;
                return isset($this->credited[$k]) ? [$this->credited[$k]] : [];
            }
            if (str_contains($sql, 'wp_groddle_ledger_items')) {
                $uid = (int) ($args[0] ?? 0);
                $cls = count($args) > 1 ? (string) $args[1] : null;
                $out = [];
                foreach ($this->ledgerItems[$uid] ?? [] as $c => $n) {
                    if ($cls === null || $c === $cls) {
                        $out[] = str_starts_with($sql, 'SELECT count FROM') ? ['count' => $n] : ['class_tsid' => $c, 'count' => $n];
                    }
                }
                return $out;
            }
            if (str_contains($sql, 'wp_groddle_ledger ')) {
                $uid = (int) ($args[0] ?? 0);
                return isset($this->ledger[$uid]) ? [$this->ledger[$uid]] : [];
            }
            if (str_contains($sql, 'wp_groddle_trades')) {
                $id = (string) ($args[0] ?? '');
                return isset($this->trades[$id]) ? [$this->trades[$id]] : [];
            }
            return [];
        }

        public function execute(string $sql, array $args = []): int {
            if (str_starts_with($sql, 'UPDATE wp_groddle_mp_saves')) {
                $uid = (int) $args[count($args) - 1];
                $this->saves[$uid]['data'] = $args[0];
                $this->saves[$uid]['version'] = ((int) $this->saves[$uid]['version']) + 1;
                $this->saves[$uid]['updated_at'] = $args[1];
                return 1;
            }
            if (str_starts_with($sql, 'INSERT INTO wp_groddle_ledger_credited')) {
                $k = $args[0] . '|' . $args[1] . '|' . $args[2];
                $this->credited[$k] = ['user_id' => $args[0], 'kind' => $args[1], 'ref' => $args[2], 'n' => $args[3], 'at' => $args[4]];
                return 1;
            }
            if (str_starts_with($sql, 'INSERT INTO wp_groddle_ledger_log')) {
                $this->logs[] = $args;
                return 1;
            }
            if (str_starts_with($sql, 'UPDATE wp_groddle_home_boxes SET selling = 0')) {
                $owner = (int) $args[1];
                $uid = (int) $args[2];
                foreach ($this->boxes as &$b) {
                    if ((int) $b['owner_id'] === $owner && (int) $b['uid'] === $uid) $b['selling'] = 0;
                }
                return 1;
            }
            if (str_starts_with($sql, 'UPDATE wp_groddle_drops SET count = ? WHERE id = ?')) {
                $this->drops[$args[1]]['count'] = (int) $args[0];
                return 1;
            }
            if (str_starts_with($sql, 'UPDATE wp_groddle_drops SET status = ')) {
                $id = (string) $args[3];
                $this->drops[$id]['status'] = 'taken';
                $this->drops[$id]['taker_id'] = (int) $args[0];
                $this->drops[$id]['why'] = (string) $args[1];
                return 1;
            }
            if (str_starts_with($sql, 'UPDATE wp_groddle_drops SET points = ? WHERE id = ?')) {
                $this->drops[$args[1]]['points'] = (int) $args[0];
                return 1;
            }
            if (str_contains($sql, 'INTO wp_groddle_trades')) {
                $this->trades[$args[0]] = ['trade_id' => $args[0], 'status' => 'settled', 'a_id' => $args[1], 'a_gave' => $args[2], 'b_gave' => $args[3], 'a_applied_at' => null];
                return 1;
            }
            if (str_starts_with($sql, 'INSERT IGNORE INTO wp_groddle_ledger ')) {
                $uid = (int) $args[0];
                if (!isset($this->ledger[$uid])) {
                    $this->ledger[$uid] = ['currants' => (int) $args[1], 'budget' => (float) $args[2], 'budget_at' => (int) $args[3], 'seeded' => (string) $args[4]];
                }
                return 1;
            }
            if (str_starts_with($sql, 'UPDATE wp_groddle_ledger ')) {
                return 1;
            }
            if (str_starts_with($sql, 'INSERT INTO wp_groddle_ledger_items')) {
                $this->ledgerItems[(int) $args[0]][(string) $args[1]] = (int) $args[2];
                return 1;
            }
            if (str_starts_with($sql, 'DELETE FROM wp_groddle_ledger_items')) {
                unset($this->ledgerItems[(int) $args[0]][(string) $args[1]]);
                return 1;
            }
            return 0;
        }
    }
}

namespace {
    $site = ${JSON.stringify(SITE_DIR)};
    spl_autoload_register(static function (string $class) use ($site): void {
        $prefix = 'Groddle\\\\Minn\\\\';
        if (str_starts_with($class, $prefix)) {
            $file = $site . '/src/' . substr($class, strlen($prefix)) . '.php';
            if (is_file($file)) require $file;
        }
    });

    use Groddle\\Minn\\CraftyStorage;
    use Groddle\\Minn\\Economy;
    use Groddle\\Minn\\Ledger;
    use Groddle\\Minn\\SaveShape;
    use Minn\\Db;

    $makeSave = static function (array $playerState): string {
        return SaveShape::encode([
            'kind' => SaveShape::MULTIPLAYER,
            'format' => SaveShape::FORMAT,
            'entries' => ['playerState' => json_encode($playerState, JSON_UNESCAPED_SLASHES)],
        ]);
    };

    $seedDb = static function () use ($makeSave): Db {
        $db = new Db();
        $player7 = [
            'inventory' => ['apple' => 0],
            'systems' => ['home' => ['owned' => true], 'features' => ['homes' => [
                'decor' => ['starterKit' => true, 'placed' => [
                    ['id' => 20, 'classTsid' => 'bag_furniture_sdb', 'x' => 300, 'y' => 560, 'display' => ['classTsid' => 'cherry', 'count' => 5]],
                    ['id' => 21, 'classTsid' => 'bag_furniture_cabinet', 'x' => 450, 'y' => 560, 'contents' => [
                        ['classTsid' => 'plank', 'count' => 10],
                    ]],
                    ['id' => 22, 'classTsid' => 'bag_furniture_sdb', 'x' => 600, 'y' => 560, 'display' => ['classTsid' => 'lemon', 'count' => 4]],
                ]],
                'floors' => ['upper' => [
                    ['placed' => [
                        ['id' => 14, 'classTsid' => 'bag_furniture_cabinet', 'x' => 500, 'y' => 560, 'contents' => [
                            ['classTsid' => 'cherry', 'count' => 6],
                            ['classTsid' => 'ore_grinder', 'count' => 1, 'points' => [25]],
                        ]],
                        ['id' => 15, 'classTsid' => 'bag_furniture_sdb', 'x' => 700, 'y' => 560, 'display' => ['classTsid' => 'grain', 'count' => 8]],
                    ]],
                    ['placed' => []],
                ]],
            ]]],
        ];
        $db->saves[7] = ['user_id' => 7, 'version' => 10, 'data' => $makeSave($player7), 'updated_at' => '2026-12-20 00:00:00'];
        $db->ledger[7] = ['currants' => 100, 'budget' => 5000.0, 'budget_at' => 1766188800, 'seeded' => 'migrated'];
        $db->ledgerItems[7] = ['cherry' => 11, 'plank' => 10, 'grain' => 8, 'lemon' => 4];
        $db->boxes[] = ['owner_id' => 7, 'uid' => 20, 'class_tsid' => 'cherry', 'price' => 10, 'selling' => 1, 'income' => 0, 'keep_back' => 0];
        // Furniture listing for SDB 22 (listed for sale as furniture -> must be excluded!)
        $db->furniture[] = ['owner_id' => 7, 'uid' => 22, 'status' => 'listed'];
        // Shared floor drops: floor 1 own house, floor 2 own house, OTHER player's house (9), Tower, Group Hall!
        $db->drops['drop-00000000000000f1'] = ['id' => 'drop-00000000000000f1', 'dropper_id' => 7, 'street' => 'HOUSE-7-1', 'x' => 220, 'y' => 620, 'class_tsid' => 'cherry', 'count' => 4, 'points' => null, 'tag' => null, 'status' => 'ground', 'taker_id' => 0, 'gen' => 0];
        $db->drops['drop-00000000000000f2'] = ['id' => 'drop-00000000000000f2', 'dropper_id' => 7, 'street' => 'HOUSE-7-1', 'x' => 300, 'y' => 620, 'class_tsid' => 'ore_grinder', 'count' => 1, 'points' => 30, 'tag' => null, 'status' => 'ground', 'taker_id' => 0, 'gen' => 0];
        $db->drops['drop-00000000000000b9'] = ['id' => 'drop-00000000000000b9', 'dropper_id' => 9, 'street' => 'HOUSE-9', 'x' => 200, 'y' => 620, 'class_tsid' => 'cherry', 'count' => 9, 'points' => null, 'tag' => null, 'status' => 'ground', 'taker_id' => 0, 'gen' => 0];
        $db->drops['drop-00000000000000e0'] = ['id' => 'drop-00000000000000e0', 'dropper_id' => 7, 'street' => 'TOWER-7-0', 'x' => 200, 'y' => 620, 'class_tsid' => 'cherry', 'count' => 7, 'points' => null, 'tag' => null, 'status' => 'ground', 'taker_id' => 0, 'gen' => 0];
        $db->drops['drop-00000000000000e5'] = ['id' => 'drop-00000000000000e5', 'dropper_id' => 7, 'street' => 'HALL-5', 'x' => 200, 'y' => 620, 'class_tsid' => 'cherry', 'count' => 6, 'points' => null, 'tag' => null, 'status' => 'ground', 'taker_id' => 0, 'gen' => 0];
        return $db;
    };

    $scenario = ${JSON.stringify(scenario)};
    $db = $seedDb();
    $ledger = new Ledger($db, Economy::shared(), 60.0, 50000.0);
    $now = 1766188900;

    if ($scenario === 'pure') {
        echo json_encode([
            'streets' => CraftyStorage::houseStreets(7, 3),
            'own0' => CraftyStorage::floorOfStreet('HOUSE-7', 7),
            'own1' => CraftyStorage::floorOfStreet('HOUSE-7-1', 7),
            'own2' => CraftyStorage::floorOfStreet('HOUSE-7-2', 7),
            'otherHouse' => CraftyStorage::floorOfStreet('HOUSE-9', 7),
            'tower' => CraftyStorage::floorOfStreet('TOWER-7-0', 7),
            'hall' => CraftyStorage::floorOfStreet('HALL-5', 7),
            'public' => CraftyStorage::floorOfStreet('LA5101HF7F429V', 7),
            'badOwnerTake' => CraftyStorage::parseTake(['owner' => 9, 'op' => 'cb-0000000000000001', 'kind' => 'cab', 'id' => 'cab:14:0@1', 'cls' => 'cherry', 'n' => 1, 'floor' => 1, 'pid' => 14, 'slot' => 0], 7),
            'towerUidTake' => CraftyStorage::parseTake(['op' => 'cb-0000000000000001', 'kind' => 'sdb', 'id' => 'sdb:1000001', 'cls' => 'cherry', 'n' => 1, 'floor' => 0, 'pid' => 1000001], 7),
            'badOwnerWear' => CraftyStorage::parseWear(['owner' => 9, 'kind' => 'drop', 'id' => 'drop-00000000000000f2', 'cls' => 'ore_grinder', 'wear' => 5, 'floor' => 1], 7),
        ]);
    } elseif ($scenario === 'list') {
        // Add a pending visitor sale of 3 cherries on SDB 20!
        $db->boxOps[] = ['op' => 'sdb-00000000000000a1', 'owner_id' => 7, 'uid' => 20, 'kind' => 'buy', 'class_tsid' => 'cherry', 'n' => 3, 'slot' => -1, 'tags' => null];
        $db->trades['sdb-00000000000000a1-o'] = ['trade_id' => 'sdb-00000000000000a1-o', 'status' => 'settled', 'a_applied_at' => null];
        echo json_encode(CraftyStorage::listStorage($db, 7));
    } elseif ($scenario === 'take_cabinet_and_concurrency') {
        $req1 = CraftyStorage::parseTake(['op' => 'cb-0000000000000001', 'kind' => 'cab', 'id' => 'cab:14:0@1', 'cls' => 'cherry', 'n' => 3, 'floor' => 1, 'pid' => 14, 'slot' => 0, 'expectedCount' => 6], 7);
        $r1 = CraftyStorage::take($db, $ledger, 7, $req1, $now);
        // Exact replay of same op -> idempotent, no second deduction!
        $r1Again = CraftyStorage::take($db, $ledger, 7, $req1, $now);
        // Concurrent second tab with stale expectedCount=6 -> refused!
        $reqStale = CraftyStorage::parseTake(['op' => 'cb-0000000000000002', 'kind' => 'cab', 'id' => 'cab:14:0@1', 'cls' => 'cherry', 'n' => 3, 'floor' => 1, 'pid' => 14, 'slot' => 0, 'expectedCount' => 6], 7);
        $rStale = CraftyStorage::take($db, $ledger, 7, $reqStale, $now);
        // Fresh second take with updated expectedCount=3 -> takes remaining 3!
        $req2 = CraftyStorage::parseTake(['op' => 'cb-0000000000000003', 'kind' => 'cab', 'id' => 'cab:14:0@1', 'cls' => 'cherry', 'n' => 3, 'floor' => 1, 'pid' => 14, 'slot' => 0, 'expectedCount' => 3], 7);
        $r2 = CraftyStorage::take($db, $ledger, 7, $req2, $now);
        // Third take when empty -> refused gone!
        $reqEmpty = CraftyStorage::parseTake(['op' => 'cb-0000000000000004', 'kind' => 'cab', 'id' => 'cab:14:0@1', 'cls' => 'cherry', 'n' => 1, 'floor' => 1, 'pid' => 14, 'slot' => 0], 7);
        $rEmpty = CraftyStorage::take($db, $ledger, 7, $reqEmpty, $now);
        $savedState = json_decode(SaveShape::decode($db->saves[7]['data'])->entries->playerState, true);
        echo json_encode([
            'r1' => $r1, 'r1Again' => $r1Again, 'rStale' => $rStale, 'r2' => $r2, 'rEmpty' => $rEmpty,
            'savedSlot' => $savedState['systems']['features']['homes']['floors']['upper'][0]['placed'][0]['contents'][0],
            'savedInvCherry' => $savedState['inventory']['cherry'] ?? 0,
            'forUpdateLocks' => count($db->locks),
        ]);
    } elseif ($scenario === 'sdb_visitor_race') {
        // Visitor bought 3 of 5 cherries from SDB 20 (pending unapplied op).
        $db->boxOps[] = ['op' => 'sdb-00000000000000a1', 'owner_id' => 7, 'uid' => 20, 'kind' => 'buy', 'class_tsid' => 'cherry', 'n' => 3, 'slot' => -1, 'tags' => null];
        $db->trades['sdb-00000000000000a1-o'] = ['trade_id' => 'sdb-00000000000000a1-o', 'status' => 'settled', 'a_applied_at' => null];
        // Crafty Bot thinks SDB still has 5 -> refused stale with available=2!
        $reqStale = CraftyStorage::parseTake(['op' => 'cb-0000000000000010', 'kind' => 'sdb', 'id' => 'sdb:20', 'cls' => 'cherry', 'n' => 3, 'floor' => 0, 'pid' => 20, 'expectedCount' => 5], 7);
        $rStale = CraftyStorage::take($db, $ledger, 7, $reqStale, $now);
        // Crafty Bot retries knowing 2 are left -> succeeds, raw save keeps 3 for visitor's pending catchUp, selling flips to 0!
        $reqOk = CraftyStorage::parseTake(['op' => 'cb-0000000000000011', 'kind' => 'sdb', 'id' => 'sdb:20', 'cls' => 'cherry', 'n' => 2, 'floor' => 0, 'pid' => 20, 'expectedCount' => 2], 7);
        $rOk = CraftyStorage::take($db, $ledger, 7, $reqOk, $now);
        // Furniture-listed SDB 22 -> refused for_sale!
        $reqListed = CraftyStorage::parseTake(['op' => 'cb-0000000000000012', 'kind' => 'sdb', 'id' => 'sdb:22', 'cls' => 'lemon', 'n' => 1, 'floor' => 0, 'pid' => 22], 7);
        $rListed = CraftyStorage::take($db, $ledger, 7, $reqListed, $now);
        $savedState = json_decode(SaveShape::decode($db->saves[7]['data'])->entries->playerState, true);
        echo json_encode([
            'rStale' => $rStale, 'rOk' => $rOk, 'rListed' => $rListed,
            'rawDisplayCount' => $savedState['systems']['features']['homes']['decor']['placed'][0]['display']['count'] ?? 0,
            'boxSelling' => $db->boxes[0]['selling'],
            'lockedBoxRow' => count(array_filter($db->locks, static fn ($s) => str_contains($s, 'wp_groddle_home_boxes'))),
        ]);
    } elseif ($scenario === 'make_from_boxes') {
        // I919: a make takes from a box that is not for sale (15, upstairs, 8 Grain) and never from one that is (20, 5 Cherries).
        $ask = static fn (array $b): ?array => CraftyStorage::parseTake($b, 7);
        $sell = ['kind' => 'sdb', 'id' => 'sdb:20', 'cls' => 'cherry', 'n' => 2, 'floor' => 0, 'pid' => 20, 'expectedCount' => 5];
        $box = ['kind' => 'sdb', 'id' => 'sdb:15@1', 'cls' => 'grain', 'n' => 3, 'floor' => 1, 'pid' => 15, 'expectedCount' => 8, 'unsold' => true];
        $out = [
            'selling' => CraftyStorage::take($db, $ledger, 7, $ask(['op' => 'cb-0000000000000201', 'unsold' => true] + $sell), $now),
            'bot' => CraftyStorage::take($db, $ledger, 7, $ask(['op' => 'cb-0000000000000202'] + $sell), $now),
            'first' => CraftyStorage::take($db, $ledger, 7, $ask(['op' => 'cb-0000000000000203'] + $box), $now),
            'again' => CraftyStorage::take($db, $ledger, 7, $ask(['op' => 'cb-0000000000000203'] + $box), $now),
            'stale' => CraftyStorage::take($db, $ledger, 7, $ask(['op' => 'cb-0000000000000204'] + $box), $now),
            'other' => $ask(['op' => 'cb-0000000000000205', 'owner' => 9] + $box),
        ];
        $saved = json_decode(SaveShape::decode($db->saves[7]['data'])->entries->playerState, true);
        $out['pack'] = $saved['inventory'];
        $out['left'] = $saved['systems']['features']['homes']['floors']['upper'][0]['placed'][1]['display']['count'];
        echo json_encode($out);
    } elseif ($scenario === 'make_from_rooms') {
        // I919: a display box in each of the owner's other homes. Piece 1 has the same number in every one of them, and in the house.
        $box = static fn (string $cls, int $n, array $more = []): array => ['placed' => [
            ['id' => 1, 'classTsid' => 'bag_furniture_sdb', 'x' => 300, 'y' => 560, 'display' => ['classTsid' => $cls, 'count' => $n]] + $more,
            ['id' => 2, 'classTsid' => 'bag_furniture_cabinet', 'x' => 500, 'y' => 560, 'contents' => [['classTsid' => $cls, 'count' => 9]]],
        ]];
        $db->saves[7]['data'] = $makeSave(['inventory' => ['grain' => 1], 'systems' => ['home' => ['owned' => true], 'features' => ['homes' => [
            'decor' => ['starterKit' => true] + $box('grain', 50),
            'apartment' => $box('grain', 8), 'apartmentRooms' => ['1' => $box('grain', 7)],
            'treehouse' => $box('grain', 6), 'treehouseRooms' => ['2' => $box('grain', 5, ['selling' => true, 'price' => 9])],
            'modelRooms' => ['1' => $box('grain', 4), '2' => $box('grain', 3)],
        ]]]]);
        // The house's own piece 1 is up for sale, by price: nothing to do with the others.
        $db->boxes = [['owner_id' => 7, 'uid' => 1, 'class_tsid' => 'grain', 'price' => 10, 'selling' => 1, 'income' => 0, 'keep_back' => 0]];
        // Model home 2 was given up; another player holds an apartment too.
        $db->homes = ['7|apartment|0', '7|apartment|1', '7|treehouse|0', '7|treehouse|2', '7|model|1', '9|apartment|0'];
        $n = 300;
        $ask = static function (string $place, int $has, array $more = []) use (&$n): ?array {
            $n++;
            return CraftyStorage::parseTake($more + ['op' => 'cb-0000000000000' . $n, 'kind' => 'sdb', 'id' => "sdb:1@{$place}", 'place' => $place, 'cls' => 'grain', 'n' => 2, 'floor' => 0, 'pid' => 1, 'expectedCount' => $has, 'unsold' => true], 7);
        };
        $take = static fn (string $place, int $has, array $more = []): array => CraftyStorage::take($db, $ledger, 7, $ask($place, $has, $more), $now);
        $out = ['took' => []];
        foreach (['apartment' => 8, 'apartment:1' => 7, 'treehouse' => 6, 'model:1' => 4] as $place => $has) {
            $out['took'][$place] = $take($place, $has);
        }
        $out['again'] = $take('apartment', 8, ['op' => 'cb-0000000000000301']);
        $out['stale'] = $take('apartment', 8);
        $out['selling'] = $take('treehouse:2', 5);
        $out['notHeld'] = $take('model:2', 3);
        $out['neverUsed'] = $take('apartment:3', 3);
        $db->homes[] = '7|apartment|3';
        $out['empty'] = $take('apartment:3', 3);
        $out['bad'] = [
            'plainBag' => $ask('apartment', 9, ['kind' => 'cabbag', 'id' => 'cabbag:2:0:0@apartment', 'pid' => 2, 'slot' => 0, 'bagIndex' => 0]),
            'bot' => $ask('apartment', 6, ['unsold' => false]),
            'upstairs' => $ask('apartment', 6, ['floor' => 1]),
            'wrongId' => $ask('apartment:1', 5, ['id' => 'sdb:1@apartment']),
            'noSuchHome' => $ask('model', 4),
            'hall' => $ask('hall:1', 4),
            'other' => $ask('apartment', 6, ['owner' => 9]),
        ];
        $saved = json_decode(SaveShape::decode($db->saves[7]['data'])->entries->playerState, true);
        $homes = $saved['systems']['features']['homes'];
        $left = static fn (array $room): int => $room['placed'][0]['display']['count'];
        $out['pack'] = $saved['inventory'];
        $out['left'] = [$left($homes['decor']), $left($homes['apartment']), $left($homes['apartmentRooms']['1']), $left($homes['treehouse']), $left($homes['treehouseRooms']['2']), $left($homes['modelRooms']['1']), $left($homes['modelRooms']['2'])];
        $out['houseBox'] = $db->boxes[0]['selling'];
        echo json_encode($out);
    } elseif ($scenario === 'cook_from_rooms') {
        // I1277: a Refrigerator in each of the owner's other homes, and a plain cabinet beside it.
        $room = static fn (int $n): array => ['placed' => [
            ['id' => 1, 'classTsid' => 'bag_furniture_refrigerator', 'x' => 300, 'y' => 560, 'contents' => [null, ['classTsid' => 'grain', 'count' => $n]]],
            ['id' => 2, 'classTsid' => 'bag_furniture_cabinet', 'x' => 500, 'y' => 560, 'contents' => [null, ['classTsid' => 'grain', 'count' => 9]]],
        ]];
        $db->saves[7]['data'] = $makeSave(['inventory' => ['grain' => 1], 'systems' => ['home' => ['owned' => true], 'features' => ['homes' => [
            'apartment' => $room(8), 'treehouseRooms' => ['2' => $room(7)], 'modelRooms' => ['1' => $room(6)], 'lotRooms' => ['1' => $room(5)], 'apartmentRooms' => ['1' => $room(4)],
        ]]]]);
        $db->homes = ['7|apartment|0', '7|treehouse|2', '7|model|1', '7|lot|1'];
        $n = 400;
        $ask = static function (string $place, int $has, array $more = []) use (&$n): ?array {
            $n++;
            $pid = $more['pid'] ?? 1;
            return CraftyStorage::parseTake($more + ['op' => 'cb-0000000000000' . $n, 'kind' => 'cab', 'id' => "cab:{$pid}:1@{$place}", 'place' => $place, 'cls' => 'grain', 'n' => 2, 'floor' => 0, 'pid' => $pid, 'slot' => 1, 'expectedCount' => $has], 7);
        };
        $take = static fn (string $place, int $has, array $more = []): array => CraftyStorage::take($db, $ledger, 7, $ask($place, $has, $more), $now);
        $out = ['took' => []];
        foreach (['apartment' => 8, 'treehouse:2' => 7, 'model:1' => 6, 'lot:1' => 5] as $place => $has) {
            $out['took'][$place] = $take($place, $has);
        }
        $out['again'] = $take('apartment', 8, ['op' => 'cb-0000000000000401']);
        $out['stale'] = $take('apartment', 8);
        $out['cabinet'] = $take('apartment', 9, ['pid' => 2]);
        $out['notHeld'] = $take('apartment:1', 4);
        $out['other'] = $ask('apartment', 6, ['owner' => 9]);
        // Someone with the apartment's key takes 5 of its 6 before this save has heard of it, then the owner cooks.
        $uid = \\Groddle\\Minn\\HomeKinds::boxOf('apartment', 0, 1);
        $op = static function (string $id, string $kind, int $uid, int $count) use ($db): void {
            $db->boxOps[] = ['op' => $id, 'owner_id' => 7, 'actor_id' => 9, 'uid' => $uid, 'kind' => $kind, 'class_tsid' => 'grain', 'n' => $count, 'price' => 0, 'slot' => 1, 'created_at' => '2026-12-20 12:00:00'];
            $db->trades[$id . '-o'] = ['status' => 'settled', 'a_applied_at' => null];
        };
        $op('cab-0000000000000001', 'take', $uid, 5);
        $out['keyTook'] = $take('apartment', 6);
        $out['keyTookThen'] = $take('apartment', 1);
        // And one puts 3 into the estate's.
        $op('cab-0000000000000002', 'put', \\Groddle\\Minn\\HomeKinds::boxOf('model', 1, 1), 3);
        $out['keyPut'] = $take('model:1', 4);
        $saved = json_decode(SaveShape::decode($db->saves[7]['data'])->entries->playerState, true);
        $homes = $saved['systems']['features']['homes'];
        $left = static fn (array $room, int $i = 0): int => $room['placed'][$i]['contents'][1]['count'] ?? 0;
        $out['pack'] = $saved['inventory']['grain'];
        $out['left'] = [$left($homes['apartment']), $left($homes['treehouseRooms']['2']), $left($homes['modelRooms']['1']), $left($homes['lotRooms']['1']), $left($homes['apartment'], 1)];
        echo json_encode($out);
    } elseif ($scenario === 'make_from_cabinets') {
        // I1324: two cabinets in the house (one switched on), and one on and one off in an apartment.
        $cab = static fn (int $id, int $count, array $more = [], array $slot = []): array => ['id' => $id, 'classTsid' => 'bag_furniture_cabinet', 'x' => 300, 'y' => 560, 'contents' => [null, ['classTsid' => 'grain', 'count' => $count] + $slot]] + $more;
        $on = ['making' => true];
        $db->saves[7]['data'] = $makeSave(['inventory' => ['grain' => 1], 'systems' => ['home' => ['owned' => true], 'features' => ['homes' => [
            'decor' => ['placed' => [$cab(1, 8, $on), $cab(2, 9), $cab(3, 7, ['making' => 1]), $cab(4, 6, $on, ['tags' => [['name' => 'Mine']]]), $cab(5, 5, $on, ['contents' => [['classTsid' => 'grain', 'count' => 2]]])]],
            'apartment' => ['placed' => [$cab(1, 8, $on), $cab(2, 9)]],
        ]]]]);
        $db->homes = ['7|apartment|0'];
        $n = 500;
        $take = static function (string $place, int $pid, int $has, array $more = []) use (&$n, $db, $ledger, $now): array {
            $n++;
            $at = $place === 'house' ? '' : "@{$place}";
            $req = CraftyStorage::parseTake($more + ['op' => 'cb-0000000000000' . $n, 'kind' => 'cab', 'id' => "cab:{$pid}:1{$at}", 'cls' => 'grain', 'n' => 2, 'floor' => 0, 'pid' => $pid, 'slot' => 1, 'expectedCount' => $has, 'making' => true] + ($at === '' ? [] : ['place' => $place]), 7);
            return $req === null ? ['why' => 'bad'] : CraftyStorage::take($db, $ledger, 7, $req, $now);
        };
        $out = ['on' => $take('house', 1, 8), 'room' => $take('apartment', 1, 8)];
        $out['again'] = $take('house', 1, 8, ['op' => 'cb-0000000000000501']);
        $out['stale'] = $take('house', 1, 8);
        $out['off'] = [$take('house', 2, 9)['why'], $take('house', 3, 7)['why'], $take('apartment', 2, 9)['why']];
        $out['kept'] = [$take('house', 4, 6)['why'], $take('house', 5, 5)['why']];
        $out['bot'] = $take('house', 2, 9, ['making' => false])['status'];
        $uid = \\Groddle\\Minn\\HomeKinds::boxOf('apartment', 0, 1);
        $db->boxOps[] = ['op' => 'cab-0000000000000001', 'owner_id' => 7, 'actor_id' => 9, 'uid' => $uid, 'kind' => 'take', 'class_tsid' => 'grain', 'n' => 5, 'price' => 0, 'slot' => 1, 'created_at' => '2026-12-20 12:00:00'];
        $db->trades['cab-0000000000000001-o'] = ['status' => 'settled', 'a_applied_at' => null];
        $out['keyTook'] = $take('apartment', 1, 6);
        $saved = json_decode(SaveShape::decode($db->saves[7]['data'])->entries->playerState, true);
        $homes = $saved['systems']['features']['homes'];
        $out['pack'] = $saved['inventory']['grain'];
        $out['left'] = array_map(static fn (array $p): int => $p['contents'][1]['count'], [...$homes['decor']['placed'], ...$homes['apartment']['placed']]);
        $out['switch'] = $homes['decor']['placed'][0]['making'];
        echo json_encode($out);
    } elseif ($scenario === 'drop_and_auth') {
        // Owner takes 3 of 4 from own Floor 1 shared drop.
        $reqOwn = CraftyStorage::parseTake(['op' => 'cb-0000000000000020', 'kind' => 'drop', 'id' => 'drop-00000000000000f1', 'cls' => 'cherry', 'n' => 3, 'floor' => 1, 'expectedCount' => 4], 7);
        $rOwn = CraftyStorage::take($db, $ledger, 7, $reqOwn, $now);
        // Owner tries to steal from player 9's house drop -> refused place!
        $reqOther = CraftyStorage::parseTake(['op' => 'cb-0000000000000021', 'kind' => 'drop', 'id' => 'drop-00000000000000b9', 'cls' => 'cherry', 'n' => 1, 'floor' => 0], 7);
        $rOther = CraftyStorage::take($db, $ledger, 7, $reqOther, $now);
        // Owner tries to pull from Tower drop -> refused place!
        $reqTower = CraftyStorage::parseTake(['op' => 'cb-0000000000000022', 'kind' => 'drop', 'id' => 'drop-00000000000000e0', 'cls' => 'cherry', 'n' => 1, 'floor' => 0], 7);
        $rTower = CraftyStorage::take($db, $ledger, 7, $reqTower, $now);
        // Owner tries to pull from Group Hall drop -> refused place!
        $reqHall = CraftyStorage::parseTake(['op' => 'cb-0000000000000023', 'kind' => 'drop', 'id' => 'drop-00000000000000e5', 'cls' => 'cherry', 'n' => 1, 'floor' => 0], 7);
        $rHall = CraftyStorage::take($db, $ledger, 7, $reqHall, $now);
        // Wear tools on floor 1 (cabinet + shared floor drop).
        $wCab = CraftyStorage::wear($db, $ledger, 7, CraftyStorage::parseWear(['kind' => 'cab', 'id' => 'cab:14:1@1', 'cls' => 'ore_grinder', 'wear' => 10, 'floor' => 1, 'pid' => 14, 'slot' => 1], 7), $now);
        $wDrop = CraftyStorage::wear($db, $ledger, 7, CraftyStorage::parseWear(['kind' => 'drop', 'id' => 'drop-00000000000000f2', 'cls' => 'ore_grinder', 'wear' => 30, 'floor' => 1], 7), $now);
        $wForeign = CraftyStorage::wear($db, $ledger, 7, CraftyStorage::parseWear(['kind' => 'drop', 'id' => 'drop-00000000000000b9', 'cls' => 'cherry', 'wear' => 1, 'floor' => 0], 7), $now);
        echo json_encode([
            'rOwn' => $rOwn, 'rOther' => $rOther, 'rTower' => $rTower, 'rHall' => $rHall,
            'dropRemaining' => $db->drops['drop-00000000000000f1']['count'],
            'ledgerCherry' => $db->ledgerItems[7]['cherry'],
            'wCab' => $wCab, 'wDrop' => $wDrop, 'wForeign' => $wForeign,
            'dropToolPoints' => $db->drops['drop-00000000000000f2']['points'],
        ]);
    } elseif ($scenario === 'tower') {
        // I755: the same tests on the floors of the owner's Tower, and nothing of it before it is built.
        $piece = static fn (int $id, string $cls, array $more): array => ['id' => $id, 'classTsid' => $cls, 'x' => 100 * $id, 'y' => 560] + $more;
        $towered = static function (array $tower) use ($makeSave, $piece): string {
            return $makeSave([
                'inventory' => ['apple' => 0],
                'systems' => ['home' => ['owned' => true], 'features' => ['home-tower' => $tower, 'homes' => [
                    'decor' => ['starterKit' => true, 'placed' => [$piece(1, 'bag_furniture_cabinet', ['contents' => [['classTsid' => 'plank', 'count' => 9]]])]],
                    'towerDecor' => [
                        ['placed' => [
                            $piece(1, 'bag_furniture_cabinet', ['contents' => [['classTsid' => 'cherry', 'count' => 6], ['classTsid' => 'ore_grinder', 'count' => 1, 'points' => [25]]]]),
                            $piece(2, 'bag_furniture_sdb', ['display' => ['classTsid' => 'lemon', 'count' => 5]]),
                            $piece(3, 'bag_furniture_sdb', ['display' => ['classTsid' => 'grain', 'count' => 4]]),
                        ]],
                        ['placed' => [$piece(1, 'bag_furniture_cabinet', ['contents' => [['classTsid' => 'grain', 'count' => 2]]])]],
                        ['placed' => [$piece(1, 'bag_furniture_cabinet', ['contents' => [['classTsid' => 'plank', 'count' => 3]]])]],
                    ],
                ]]],
            ]);
        };
        $take = static fn (array $b): ?array => ($req = CraftyStorage::parseTake($b + ['n' => 1], 7)) === null ? null : CraftyStorage::take($db, $ledger, 7, $req, $now);
        // Two finished floors; a third is still going up.
        $db->saves[7]['data'] = $towered(['built' => false, 'floors' => 2]);
        $unbuilt = [CraftyStorage::listStorage($db, 7, 'tower'), $take(['op' => 'cb-0000000000000100', 'place' => 'tower', 'kind' => 'cab', 'id' => 'cab:1:0@t0', 'cls' => 'cherry', 'floor' => 0, 'pid' => 1, 'slot' => 0])];
        $db->saves[7]['data'] = $towered(['built' => true, 'floors' => 2, 'expanding' => true]);
        $db->ledgerItems[7] = ['cherry' => 6, 'lemon' => 5, 'grain' => 6, 'plank' => 12, 'ore_grinder' => 1];
        // A visitor has bought 3 of the 5 Lemons on floor 0 (its uid there: 1000002); the box beside it is up for sale as furniture.
        $db->boxes = [['owner_id' => 7, 'uid' => 1000002, 'class_tsid' => 'lemon', 'price' => 10, 'selling' => 1, 'income' => 0, 'keep_back' => 0]];
        $db->boxOps[] = ['op' => 'sdb-00000000000000b1', 'owner_id' => 7, 'uid' => 1000002, 'kind' => 'buy', 'class_tsid' => 'lemon', 'n' => 3, 'slot' => -1, 'tags' => null];
        $db->trades['sdb-00000000000000b1-o'] = ['trade_id' => 'sdb-00000000000000b1-o', 'status' => 'settled', 'a_applied_at' => null];
        $db->furniture = [['owner_id' => 7, 'uid' => 1000003, 'status' => 'listed']];
        $list = CraftyStorage::listStorage($db, 7, 'tower');
        $house = CraftyStorage::listStorage($db, 7);
        $cab = ['place' => 'tower', 'kind' => 'cab', 'id' => 'cab:1:0@t0', 'cls' => 'cherry', 'n' => 4, 'floor' => 0, 'pid' => 1, 'slot' => 0, 'expectedCount' => 6];
        $box = ['place' => 'tower', 'kind' => 'sdb', 'id' => 'sdb:2@t0', 'cls' => 'lemon', 'n' => 2, 'floor' => 0, 'pid' => 2];
        $out = [
            'unbuilt' => $unbuilt, 'list' => $list, 'house' => $house,
            'badPlace' => CraftyStorage::parseTake(['op' => 'cb-0000000000000101', 'place' => 'apartment', 'n' => 1] + $cab, 7),
            'wrongTag' => CraftyStorage::parseTake(['op' => 'cb-0000000000000101', 'id' => 'cab:1:0'] + $cab, 7),
            'houseWithTowerTag' => CraftyStorage::parseTake(['op' => 'cb-0000000000000101', 'place' => 'house'] + $cab, 7),
            'cab' => $take(['op' => 'cb-0000000000000102'] + $cab),
            'cabAgain' => $take(['op' => 'cb-0000000000000102'] + $cab),
            'cabStale' => $take(['op' => 'cb-0000000000000103'] + $cab),
            'boxStale' => $take(['op' => 'cb-0000000000000104', 'expectedCount' => 5] + $box),
            'box' => $take(['op' => 'cb-0000000000000105', 'expectedCount' => 2] + $box),
            'listed' => $take(['op' => 'cb-0000000000000106', 'place' => 'tower', 'kind' => 'sdb', 'id' => 'sdb:3@t0', 'cls' => 'grain', 'floor' => 0, 'pid' => 3]),
            'unfinished' => $take(['op' => 'cb-0000000000000107', 'place' => 'tower', 'kind' => 'cab', 'id' => 'cab:1:0@t2', 'cls' => 'plank', 'floor' => 2, 'pid' => 1, 'slot' => 0]),
            'drop' => $take(['op' => 'cb-0000000000000108', 'place' => 'tower', 'kind' => 'drop', 'id' => 'drop-00000000000000e0', 'cls' => 'cherry', 'n' => 2, 'floor' => 0, 'expectedCount' => 7]),
            'houseDrop' => $take(['op' => 'cb-0000000000000109', 'place' => 'tower', 'kind' => 'drop', 'id' => 'drop-00000000000000f1', 'cls' => 'cherry', 'floor' => 1]),
            'wear' => CraftyStorage::wear($db, $ledger, 7, CraftyStorage::parseWear(['place' => 'tower', 'kind' => 'cab', 'id' => 'cab:1:1@t0', 'cls' => 'ore_grinder', 'wear' => 10, 'floor' => 0, 'pid' => 1, 'slot' => 1], 7), $now),
        ];
        $saved = json_decode(SaveShape::decode($db->saves[7]['data'])->entries->playerState, true);
        $out['pack'] = $saved['inventory'];
        $out['floor0'] = $saved['systems']['features']['homes']['towerDecor'][0]['placed'];
        $out['ground'] = $saved['systems']['features']['homes']['decor']['placed'][0]['contents'][0];
        $out['selling'] = $db->boxes[0]['selling'];
        echo json_encode($out);
    } elseif ($scenario === 'redteam_v01180_anti_exploit') {
        // 1. Key-holder pending cabinet deposit (+3 on rawCount 10 -> effective 13): must refuse as stale (never clamp to 0 & dupe on catchUp).
        $db->boxOps[] = ['op' => 'cab-kh-put-1', 'owner_id' => 7, 'uid' => 21, 'kind' => 'put', 'slot' => 0, 'class_tsid' => 'plank', 'n' => 3, 'points' => null, 'tag' => null, 'created_at' => '2026-12-20 12:00:00'];
        $db->trades['cab-kh-put-1-o'] = ['status' => 'settled', 'a_applied_at' => null];
        $rKeyholder = CraftyStorage::take($db, $ledger, 7, CraftyStorage::parseTake(['op' => 'cb-0000000000000030', 'kind' => 'cab', 'id' => 'cab:21:0', 'cls' => 'plank', 'n' => 13, 'floor' => 0, 'pid' => 21, 'slot' => 0], 7), $now);

        // 2. Taking a worn tool (ore_grinder at points [25]) from Floor 1 cabinet must preserve its wear [25] in state.systems.tools.condition instead of repairing to 100% on reload.
        $rWorn = CraftyStorage::take($db, $ledger, 7, CraftyStorage::parseTake(['op' => 'cb-0000000000000031', 'kind' => 'cab', 'id' => 'cab:14:1@1', 'cls' => 'ore_grinder', 'n' => 1, 'floor' => 1, 'pid' => 14, 'slot' => 1], 7), $now);
        $savedState = json_decode(SaveShape::decode($db->saves[7]['data'])->entries->playerState, true);
        echo json_encode([
            'rKeyholder' => $rKeyholder,
            'rWorn' => $rWorn,
            'packGrinderCopies' => $savedState['systems']['tools']['condition']['ore_grinder']['copies'] ?? null,
            'packGrinderCount' => $savedState['inventory']['ore_grinder'] ?? 0,
        ]);
    }
}
`;
  const out = execFileSync(PHP, [], { input: phpCode, encoding: 'utf8' });
  return JSON.parse(out.trim());
}
