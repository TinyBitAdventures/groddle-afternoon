/**
 * I572 (W6, G1338, Austin Option A): Crafty Bot reaches the whole house online.
 *
 * Verifies:
 *  1. PHP syntax & route wiring (CraftyStorage.php + HomeStreet.php).
 *  2. Server-side owner-only auth, house-only scope (no other player's house,
 *     Tower, Apartment, Treehouse or Group Hall), atomic deduction, idempotency
 *     replay, concurrent stale-count refusal, and SDB visitor-sale race safety.
 *  3. Client-side craftybot-feature.js online whole-house storage sync, crafting
 *     from cabinets and shared floor drops on OTHER floors, selling-SDB atomic
 *     take, stale-refusal reconciliation, mid-flight cancel safety, and solo/offline
 *     fallback.
 *
 * Run: node --test tests/craftybot-whole-house-i572.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from '../public/js/craftybot.js?v=f710d0e5';
import { craftybotFeature } from '../public/js/features/craftybot-feature.js?v=5295147c';
import { homesFeature } from '../public/js/features/homes-feature.js?v=ddf41a76';
import { HAS_SITE, SITE_DIR, sitePath } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = join(ROOT, 'public/assets/content/craftybot-specs.json');

before(() => {
  C.setCraftybotSpecs(JSON.parse(readFileSync(CATALOG, 'utf8')).specs);
});

/* ------------------------------------------------------------------ */
/* 1. PHP syntax & route wiring                                        */
/* ------------------------------------------------------------------ */

describe('I572 server: PHP syntax and authenticated owner-only routes', () => {
  it('CraftyStorage.php and HomeStreet.php pass php -l', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    for (const file of ['src/CraftyStorage.php', 'src/HomeStreet.php']) {
      const r = spawnSync(PHP, ['-l', sitePath(file)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${file} failed php -l: ${r.stderr || r.stdout}`);
    }
  });

  it('HomeStreet.php registers signed-in owner-only routes with Logins::guard on mutations', (t) => {
    if (!HAS_SITE) return t.skip('no site checkout');
    const src = readFileSync(sitePath('src/HomeStreet.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Get,\s*CraftyStorage::ROUTE_LIST,\s*policy:\s*new Policy\(Access::SignedIn\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post,\s*CraftyStorage::ROUTE_TAKE,\s*policy:\s*new Policy\(Access::SignedIn\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post,\s*CraftyStorage::ROUTE_WEAR,\s*policy:\s*new Policy\(Access::SignedIn\)\)\]/);
    assert.match(src, /function craftyTake[\s\S]*?Logins::guard\(\$request,\s*\$me\)/);
    assert.match(src, /function craftyWear[\s\S]*?Logins::guard\(\$request,\s*\$me\)/);
    assert.match(src, /function craftyStorage[\s\S]*?groddle_crafty_forbidden/);
  });
});

/* ------------------------------------------------------------------ */
/* 2. PHP server-side CraftyStorage logic (auth, scope, atomicity)     */
/* ------------------------------------------------------------------ */

/**
 * Runs an isolated PHP harness against the real CraftyStorage.php, LedgerBoxes.php,
 * LedgerDrop.php, Ledger.php, LedgerMath.php, SaveShape.php, Economy.php, Neighbours.php
 * using an in-memory Minn\Db implementation (tests exact SQL/FOR UPDATE/state mutations
 * without requiring a live MariaDB server).
 */
function runPhpHarness(scenario) {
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

describe('I572 server: CraftyStorage auth, whole-house listing, and atomic anti-dupe transactions', () => {
  it('enforces owner-only house scope and rejects other players, Towers, Halls and public streets', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('pure');
    assert.deepEqual(r.streets, ['HOUSE-7', 'HOUSE-7-1', 'HOUSE-7-2']);
    assert.equal(r.own0, 0);
    assert.equal(r.own1, 1);
    assert.equal(r.own2, 2);
    assert.equal(r.otherHouse, null, 'never another player house');
    assert.equal(r.tower, null, 'never a Tower');
    assert.equal(r.hall, null, 'never a Group Hall');
    assert.equal(r.public, null, 'never a public street');
    assert.deepEqual(r.badOwnerTake, { error: 'forbidden' });
    assert.equal(r.towerUidTake, null, 'Tower/Apartment/Treehouse UIDs rejected');
    assert.deepEqual(r.badOwnerWear, { error: 'forbidden' });
  });

  it('lists all floors of the owner house only, excludes listed furniture & foreign drops, and reconciles pending SDB sales', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('list');
    assert.equal(r.owner, 7);
    assert.equal(r.floors, 3);
    const byId = Object.fromEntries(r.items.map((it) => [it.id, it]));
    // Floor 0 SDB 20 had 5, visitor bought 3 pending -> only 2 available!
    assert.equal(byId['sdb:20'].count, 2);
    assert.equal(byId['sdb:20'].selling, true);
    // Floor 0 cabinet 21
    assert.equal(byId['cab:21:0'].cls, 'plank');
    assert.equal(byId['cab:21:0'].count, 10);
    // Furniture-listed SDB 22 is excluded
    assert.equal(byId['sdb:22'], undefined, 'listed furniture excluded');
    // Floor 1 cabinet 14 & SDB 15 & shared floor drop
    assert.equal(byId['cab:14:0@1'].cls, 'cherry');
    assert.equal(byId['cab:14:0@1'].count, 6);
    assert.equal(byId['cab:14:1@1'].cls, 'ore_grinder');
    assert.deepEqual(byId['cab:14:1@1'].points, [25]);
    assert.equal(byId['sdb:15@1'].cls, 'grain');
    assert.equal(byId['sdb:15@1'].count, 8);
    assert.equal(byId['drop-00000000000000f1'].floor, 1);
    assert.equal(byId['drop-00000000000000f1'].count, 4);
    // Foreign house, Tower and Group Hall drops NEVER appear
    assert.equal(byId['drop-00000000000000b9'], undefined, 'other player house excluded');
    assert.equal(byId['drop-00000000000000e0'], undefined, 'Tower excluded');
    assert.equal(byId['drop-00000000000000e5'], undefined, 'Group Hall excluded');
  });

  it('deducts cabinet atomically with FOR UPDATE, enforces idempotency and refuses concurrent stale takes', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('take_cabinet_and_concurrency');
    assert.equal(r.r1.status, 'settled');
    assert.equal(r.r1.taken, 3);
    assert.equal(r.r1.remaining, 3);
    assert.equal(r.r1Again.status, 'settled');
    assert.equal(r.r1Again.again, true, 'replay returns idempotent result without double deduction');
    assert.equal(r.rStale.status, 'refused');
    assert.equal(r.rStale.why, 'stale', 'concurrent second take with stale expectedCount refused');
    assert.equal(r.rStale.available, 3);
    assert.equal(r.r2.status, 'settled');
    assert.equal(r.r2.taken, 3);
    assert.equal(r.r2.remaining, 0);
    assert.equal(r.rEmpty.status, 'refused');
    assert.equal(r.rEmpty.why, 'gone');
    assert.equal(r.savedSlot, null, 'emptied cabinet slot cleared in stored save');
    assert.equal(r.savedInvCherry, 6, 'holdings conserved in stored save (no loss on client crash)');
    assert.ok(r.forUpdateLocks >= 4, 'FOR UPDATE row locks acquired');
  });

  it('serializes against concurrent visitor SDB purchases and prevents dupes', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('sdb_visitor_race');
    assert.equal(r.rStale.status, 'refused');
    assert.equal(r.rStale.why, 'stale');
    assert.equal(r.rStale.available, 2, 'visitor pending purchase deducted before Crafty Bot take');
    assert.equal(r.rOk.status, 'settled');
    assert.equal(r.rOk.taken, 2);
    assert.equal(r.rOk.remaining, 0);
    assert.equal(r.rawDisplayCount, 3, 'raw save keeps 3 for visitor catchUp so total is exact (3 + 2 = 5)');
    assert.equal(r.boxSelling, 0, 'empty selling SDB stops selling immediately');
    assert.equal(r.rListed.status, 'refused');
    assert.equal(r.rListed.why, 'for_sale');
    assert.ok(r.lockedBoxRow >= 2, 'groddle_home_boxes row locked FOR UPDATE');
  });

  it('takes and wears own upper-floor shared drops and refuses foreign/Tower/Hall drops', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('drop_and_auth');
    assert.equal(r.rOwn.status, 'settled');
    assert.equal(r.rOwn.taken, 3);
    assert.equal(r.rOwn.remaining, 1);
    assert.equal(r.rOwn.op, 'drop-00000000000000f1-t4');
    assert.equal(r.dropRemaining, 1);
    assert.equal(r.ledgerCherry, 14, 'owner ledger credited for 3 taken off shared floor');
    assert.equal(r.rOther.status, 'refused');
    assert.equal(r.rOther.why, 'place');
    assert.equal(r.rTower.status, 'refused');
    assert.equal(r.rTower.why, 'place');
    assert.equal(r.rHall.status, 'refused');
    assert.equal(r.rHall.why, 'place');
    assert.equal(r.wCab.status, 'settled');
    assert.equal(r.wCab.r, 15);
    assert.equal(r.wCab.broke, false);
    assert.equal(r.wDrop.status, 'settled');
    assert.equal(r.wDrop.r, 0);
    assert.equal(r.wDrop.broke, true);
    assert.equal(r.dropToolPoints, 0);
    assert.equal(r.wForeign.status, 'refused');
    assert.equal(r.wForeign.why, 'place');
  });

  it('I755: the Tower by the same tests: built and finished floors only, sales, listings, stale counts, one settle an op', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('tower');
    assert.deepEqual([r.unbuilt[0].floors, r.unbuilt[0].items, r.unbuilt[1].why], [0, [], 'place'], 'no Tower, nothing to take');
    assert.equal(r.list.place, 'tower');
    assert.equal(r.list.floors, 2, 'the floor going up is not one of them');
    const byId = Object.fromEntries(r.list.items.map((it) => [it.id, it]));
    assert.deepEqual(Object.keys(byId).sort(), ['cab:1:0@t0', 'cab:1:0@t1', 'cab:1:1@t0', 'drop-00000000000000e0', 'sdb:2@t0'], 'no house rows, no unfinished floor, no listed box');
    assert.deepEqual([byId['sdb:2@t0'].count, byId['sdb:2@t0'].selling], [2, true], 'less what a visitor bought');
    assert.equal(r.house.place, 'house');
    assert.ok(r.house.items.every((it) => !it.id.includes('@t') && it.id !== 'drop-00000000000000e0'), 'and the house never lists the Tower');
    assert.deepEqual([r.badPlace, r.wrongTag, r.houseWithTowerTag], [null, null, null], 'a request names one building and means it');
    assert.deepEqual([r.cab.status, r.cab.taken, r.cab.remaining], ['settled', 4, 2]);
    assert.equal(r.cabAgain.again, true);
    assert.deepEqual([r.cabStale.why, r.cabStale.available], ['stale', 2]);
    assert.deepEqual([r.boxStale.why, r.boxStale.available], ['stale', 2]);
    assert.deepEqual([r.box.status, r.box.taken, r.box.remaining], ['settled', 2, 0]);
    assert.equal(r.selling, 0, 'sold out: it stops selling');
    assert.equal(r.listed.why, 'for_sale');
    assert.equal(r.unfinished.why, 'place');
    assert.deepEqual([r.drop.status, r.drop.taken, r.drop.remaining], ['settled', 2, 5]);
    assert.equal(r.houseDrop.why, 'place', 'a house floor is not the Tower');
    assert.deepEqual([r.wear.status, r.wear.r], ['settled', 15]);
    // Nothing made, nothing lost: what left the boxes is in the stored pack, and only once.
    assert.deepEqual([r.pack.cherry, r.pack.lemon, r.pack.grain, r.pack.plank], [4, 2, undefined, undefined]);
    assert.deepEqual(r.floor0.map((p) => p.display?.count ?? p.contents[0].count), [2, 3, 4], 'the visitor\'s 3 Lemons wait for the catch-up');
    assert.equal(r.ground.count, 9);
  });

  it('red-team v0.118.0: refuses pending key-holder cabinet put clamp-to-zero dupes and preserves worn tool points on take', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('redteam_v01180_anti_exploit');
    assert.equal(r.rKeyholder.status, 'refused');
    assert.equal(r.rKeyholder.why, 'stale', 'pending key-holder deposit refuses as stale instead of clamping to zero');
    assert.equal(r.rWorn.status, 'settled');
    assert.deepEqual(r.rWorn.points, [25], 'response returns exact taken tool wear');
    assert.equal(r.packGrinderCount, 1);
    assert.deepEqual(r.packGrinderCopies, [25], 'stored save preserves exact 25 wear so reload never repairs tool');
  });
});

/* ------------------------------------------------------------------ */
/* 3. Client-side craftybot-feature.js online whole-house integration  */
/* ------------------------------------------------------------------ */

const flushAsync = () => new Promise((r) => setTimeout(r, 15));

function makeOnlineEngine({ mode = 'multiplayer', applied = new Set() } = {}) {
  const counts = { saves: 0 };
  return {
    mode,
    started: true,
    streetTsid: 'RH_HOME_INT',
    dropTsid: 'RH_HOME_INT',
    inv: {},
    pc: { xp: 0, imagination: 0 },
    toolState: {},
    groundY: 620,
    droppedItems: { version: 1, nextId: 10, streets: {} },
    learnedSkills: [],
    questState: { completed: [] },
    unlockedAchievements: [],
    player: { x: 700, y: 620 },
    param: () => null,
    homeContext: () => ({ inHome: true, owned: true }),
    query(hook, ...args) {
      if (hook === 'ledgerReceipt') {
        if (applied.has(args[0])) return false;
        applied.add(args[0]);
        return true;
      }
      return null;
    },
    collect: () => [],
    save() { counts.saves += 1; },
    refreshPack() {},
    refreshHomeScene() {},
    droppedItemsChanged() {},
    redrawDroppedStacks() {},
    setData() {},
    toast() {},
    pushActivity() {},
    playSound() {},
    floatText() {},
    say() {},
    prompt() {},
    achievement() {},
    _counts: counts,
  };
}

function advanceUntil(botFn, worldFn, from, until, { stepMs = 200, maxMs = 120_000 } = {}) {
  for (let t = from; t <= from + maxMs; t += stepMs) {
    const w = worldFn();
    C.advanceCraftybot(botFn(), t, w);
    w.flush();
    if (until(t)) return t;
  }
  return null;
}

describe('I572 client: online Crafty Bot reaches other rooms atomically', () => {
  const prevDoc = globalThis.document;
  const prevBoot = globalThis.GRODDLE_MP_BOOT;
  const prevFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.document = { baseURI: 'https://groddle.localhost/', hidden: true };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    homesFeature.restore({ decor: { starterKit: true, placed: [] } });
    craftybotFeature._resetRemoteHouse();
  });

  after(() => {
    homesFeature.restore({});
    craftybotFeature._resetRemoteHouse();
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevBoot === undefined) delete globalThis.GRODDLE_MP_BOOT;
    else globalThis.GRODDLE_MP_BOOT = prevBoot;
    if (prevFetch === undefined) delete globalThis.fetch;
    else globalThis.fetch = prevFetch;
  });

  it('crafts an Apple online using Cherries stored in a cabinet on Floor 1 while standing on Floor 0', async () => {
    const serverCab = { count: 6 };
    const calls = [];
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      const body = opts.body ? JSON.parse(opts.body) : null;
      calls.push({ url: u, method: opts.method || 'GET', body });
      if (u.endsWith('/homes/crafty/storage')) {
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({
            owner: 7, floors: 2, version: 5,
            items: serverCab.count > 0 ? [{ kind: 'cab', id: 'cab:14:0@1', floor: 1, pid: 14, slot: 0, cls: 'cherry', count: serverCab.count, x: 500 }] : [],
          }),
        };
      }
      if (u.endsWith('/homes/crafty/take')) {
        assert.equal(body.kind, 'cab');
        assert.equal(body.floor, 1);
        assert.equal(body.pid, 14);
        assert.equal(body.slot, 0);
        assert.equal(body.expectedCount, serverCab.count);
        assert.match(body.op, /^cb-[0-9a-f]{16}$/);
        const taken = Math.min(body.n, serverCab.count);
        serverCab.count -= taken;
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({ status: 'settled', kind: 'cab', id: body.id, cls: body.cls, taken, remaining: serverCab.count }),
        };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    const engine = makeOnlineEngine();
    // Floor 0 has ONLY the Fruit Changing Machine; ZERO Cherries on Floor 0 or in pack!
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'fruit_changing_machine', count: 1, x: 740, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    const bot = () => craftybotFeature._state().bot;
    const world = () => craftybotFeature._world(engine);

    // Before sync: 0 Cherries visible locally.
    assert.equal(world().count('cherry'), 0);
    // Sync whole-house storage online.
    assert.equal(await craftybotFeature._syncHouseStorage(engine, { force: true }), true);
    assert.equal(world().count('cherry'), 6, 'sees Cherries in Floor 1 cabinet');
    assert.equal(world().find('cherry').id, 'cab:14:0@1');

    // Queue 1 Apple -> bot walks to Floor 1 cabinet's x and posts atomic take!
    C.advanceCraftybot(bot(), 2500, world());
    C.setJobTotal(bot(), world(), 'apple', 1);
    const tAsked = advanceUntil(bot, world, 2500, () => Boolean(bot().awaiting), { maxMs: 30_000 });
    assert.ok(tAsked, 'bot walked and issued async atomic server take');
    assert.equal(bot().awaiting.id, 'cab:14:0@1');
    await flushAsync();

    // Server settled 3 Cherries -> held by bot, 3 left in Floor 1 cabinet, 0 leaked to pack.
    assert.equal(serverCab.count, 3);
    assert.equal(bot().queue[0].holder.general.cherry.count, 3);
    assert.equal(engine.inv.cherry, undefined);
    assert.equal(world().count('cherry'), 3);

    // Finish crafting the Apple!
    const tDone = advanceUntil(bot, world, tAsked, () => bot().queue[0].crafted === 1);
    assert.ok(tDone, 'Apple crafted from Floor 1 cabinet Cherries');
    assert.equal(calls.filter((c) => c.url.endsWith('/homes/crafty/take')).length, 1);
  });

  it('fetches a shared floor drop on Floor 2 while owner stands on Floor 0 and records ledgerReceipt', async () => {
    const applied = new Set();
    const DROP_ID = 'drop-00000000000000d2';
    let dropLeft = 3;
    globalThis.fetch = async (url, opts = {}) => {
      const u = String(url);
      const body = opts.body ? JSON.parse(opts.body) : null;
      if (u.endsWith('/homes/crafty/storage')) {
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({
            owner: 7, floors: 3, version: 8,
            items: dropLeft > 0 ? [{ kind: 'drop', id: DROP_ID, floor: 2, street: 'HOUSE-7-2', cls: 'cherry', count: dropLeft, x: 700, y: 620, wear: null }] : [],
          }),
        };
      }
      if (u.endsWith('/homes/crafty/take')) {
        const taken = Math.min(body.n, dropLeft);
        dropLeft -= taken;
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({ status: 'settled', kind: 'drop', op: `${DROP_ID}-t`, id: DROP_ID, cls: 'cherry', taken, remaining: dropLeft }),
        };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    const engine = makeOnlineEngine({ applied });
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'fruit_changing_machine', count: 1, x: 740, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    const bot = () => craftybotFeature._state().bot;
    const world = () => craftybotFeature._world(engine);

    await craftybotFeature._syncHouseStorage(engine, { force: true });
    assert.equal(world().count('cherry'), 3);
    C.advanceCraftybot(bot(), 2500, world());
    C.setJobTotal(bot(), world(), 'apple', 1);
    const tAsked = advanceUntil(bot, world, 2500, () => Boolean(bot().awaiting), { maxMs: 30_000 });
    assert.ok(tAsked);
    await flushAsync();

    assert.ok(applied.has(`${DROP_ID}-t`), 'drop trade receipt recorded once');
    assert.equal(dropLeft, 0);
    assert.ok(advanceUntil(bot, world, tAsked, () => bot().queue[0].crafted === 1));
    assert.equal(engine.inv.cherry, undefined, 'never duplicated into pack');
  });

  it('refuses cleanly on 409 stale when a visitor buys from a selling SDB concurrently (zero dupes)', async () => {
    let takeAttempts = 0;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/homes/crafty/storage')) {
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({
            owner: 7, floors: 1, version: 5,
            items: [{ kind: 'sdb', id: 'sdb:20', floor: 0, pid: 20, cls: 'cherry', count: takeAttempts === 0 ? 5 : 2, x: 700, sdb: true, selling: true }],
          }),
        };
      }
      if (u.endsWith('/homes/crafty/take')) {
        takeAttempts += 1;
        // Visitor just bought 3 of 5 -> server refuses stale with available: 2!
        return {
          ok: false, status: 409, headers: { get: () => null },
          json: async () => ({ status: 'refused', why: 'stale', available: 2 }),
        };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    homesFeature.restore({
      decor: {
        starterKit: true,
        placed: [{ id: 20, classTsid: 'bag_furniture_sdb', x: 700, y: 560, display: { classTsid: 'cherry', count: 5 } }],
      },
    });
    const engine = makeOnlineEngine();
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'fruit_changing_machine', count: 1, x: 740, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    const bot = () => craftybotFeature._state().bot;
    const world = () => craftybotFeature._world(engine);

    await craftybotFeature._syncHouseStorage(engine, { force: true });
    assert.equal(world().count('cherry'), 5);
    C.advanceCraftybot(bot(), 2500, world());
    C.setJobTotal(bot(), world(), 'apple', 1);
    const tAsked = advanceUntil(bot, world, 2500, () => Boolean(bot().awaiting), { maxMs: 30_000 });
    assert.ok(tAsked, 'selling SDB routed through atomic server endpoint even on current floor');
    await flushAsync();

    assert.equal(takeAttempts, 1);
    assert.equal(bot().queue[0].holder.general?.cherry, undefined, 'no phantom cherries held on 409 stale');
    assert.equal(engine.inv.cherry, undefined, 'nothing added to pack');
    assert.equal(craftybotFeature._remoteHouse().items[0].count, 2, 'cached SDB count reconciled to 2');
  });

  it('recovers items into pack if job is removed while atomic server take is in flight (zero loss)', async () => {
    let resolveTake;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/homes/crafty/storage')) {
        return {
          ok: true, status: 200, headers: { get: () => null },
          json: async () => ({
            owner: 7, floors: 2, version: 5,
            items: [{ kind: 'cab', id: 'cab:14:0@1', floor: 1, pid: 14, slot: 0, cls: 'cherry', count: 6, x: 700 }],
          }),
        };
      }
      if (u.endsWith('/homes/crafty/take')) {
        return new Promise((resolve) => {
          resolveTake = () => resolve({
            ok: true, status: 200, headers: { get: () => null },
            json: async () => ({ status: 'settled', kind: 'cab', id: 'cab:14:0@1', cls: 'cherry', taken: 3, remaining: 3 }),
          });
        });
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    const engine = makeOnlineEngine();
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'fruit_changing_machine', count: 1, x: 740, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    const bot = () => craftybotFeature._state().bot;
    const world = () => craftybotFeature._world(engine);

    await craftybotFeature._syncHouseStorage(engine, { force: true });
    C.advanceCraftybot(bot(), 2500, world());
    C.setJobTotal(bot(), world(), 'apple', 1);
    advanceUntil(bot, world, 2500, () => Boolean(bot().awaiting), { maxMs: 30_000 });
    assert.ok(resolveTake, 'server take in flight');

    // Player cancels the job before server responds!
    C.setJobTotal(bot(), world(), 'apple', 0);
    assert.equal(bot().queue.length, 0);
    resolveTake();
    await flushAsync();

    assert.equal(engine.inv.cherry, 3, 'settled items land safely in pack instead of disappearing');
  });

  it('falls back cleanly to local storage in solo mode and when server is unreachable online', async () => {
    let fetchCalls = 0;
    globalThis.fetch = async () => {
      fetchCalls += 1;
      throw new Error('offline');
    };
    homesFeature.restore({
      decor: {
        starterKit: true,
        placed: [{ id: 9, classTsid: 'bag_furniture_cabinet', x: 700, y: 560, contents: [{ classTsid: 'cherry', count: 4 }] }],
      },
    });
    // Solo: zero network calls, local cabinet works.
    const soloEngine = makeOnlineEngine({ mode: 'solo' });
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    assert.equal(await craftybotFeature._syncHouseStorage(soloEngine, { force: true }), false);
    assert.equal(fetchCalls, 0);
    assert.equal(craftybotFeature._world(soloEngine).count('cherry'), 4);

    // Online but server unreachable: falls back cleanly to local cabinet + pack.
    const mpEngine = makeOnlineEngine({ mode: 'multiplayer' });
    mpEngine.inv.cherry = 2;
    assert.equal(await craftybotFeature._syncHouseStorage(mpEngine, { force: true }), false);
    assert.ok(fetchCalls >= 1);
    assert.equal(craftybotFeature._world(mpEngine).count('cherry'), 6, 'local cabinet (4) + pack (2)');
  });
});
