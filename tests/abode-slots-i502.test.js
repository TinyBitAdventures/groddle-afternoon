/**
 * I502 (Austin Option A + Dec 20 Note): Hard-earned extra abode slots (+1 and +2 additional homes of any kind).
 *
 * Tests:
 * 1. Pure PHP rules (Quarter::slotSummary, unlockCall, judgeClaim, lookRequest, PlayerHomes::found multi-abode).
 * 2. Pure JS rules & quest catalog (abodeSlotSummary, judgeClaim with bonusRemaining, real_estate_deed_1 & 2).
 * 3. Real MariaDB end-to-end test:
 *    - Idempotent migration dropping UNIQUE (user_id, kind) -> non-unique KEY & creating groddle_abode_unlocks.
 *    - Base 1+1+1 works, 2nd apartment refused when bonusUnlocked = 0.
 *    - Tier 1 unlock refused without quest real_estate_deed_1, level < 25, or < 25,000 currants.
 *    - Tier 1 unlock succeeds atomically, idempotent on replay with same op, enables 2nd apartment while keeping
 *      base Quarter lot + treehouse free, refuses 3rd apartment.
 *    - Tier 2 unlock requires Tier 1 + quest real_estate_deed_2 + level 35+ + 75,000 currants -> +2 more (+3 total = 6 abodes).
 *    - Exact (street, lot) release when holding multiple of same kind (refuses "which" if omitted), refunds 80% of
 *      that exact abode's paid price, keeps apartment keys while another apartment remains, frees bonus slot again.
 *    - Exact (street, lot) customization via POST /groddle/v1/quarter/look.
 *    - PlayerHomes::claims & found list all abodes of a multi-abode owner.
 * 4. Client data hooks (quarter-feature.js abodeHoldings, abodeSlots, unlockAbodeSlot, multi-abode claim/release).
 *
 * Run: node --test tests/abode-slots-i502.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { Display, fakePixi } from './fake-scene.js';
import {
  ABODE_BASE_SLOTS,
  abodeSlotSummary,
  judgeClaim,
  normalizeLots,
  QUARTER_TSID,
} from '../public/js/quarter.js?v=d5034035';
import {
  ABODE_DEED_TIERS,
  REAL_ESTATE_DEED_1,
  REAL_ESTATE_DEED_2,
  withAbodeDeedQuests,
} from '../public/js/abode-deed-quests.js?v=0d391900';
import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=eb639b49';
import {
  quarterFeature,
  getAbodeHoldings,
  getAbodeSlots,
  unlockAbodeSlot,
  _quarterState,
  _resetQuarter,
} from '../public/js/features/quarter-feature.js?v=17a9e009';

const root = join(import.meta.dirname, '..');
const skipSite = (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip();
const php = (classes, body) => JSON.parse(
  execFileSync(PHP, ['-r', `foreach (${JSON.stringify(classes)} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; ${body}`]).toString()
);
const quarter = (body) => php(['Neighbours', 'Quarter'], `use Groddle\\Minn\\Quarter; ${body}`);

describe('I502 pure rules: slot accounting, unlock validation, and quests', () => {
  it('JS abodeSlotSummary: base 1+1+1 and bonus slots of any kind', () => {
    assert.deepEqual(ABODE_BASE_SLOTS, { lot: 1, apartment: 1, treehouse: 1 });
    const empty = abodeSlotSummary([], 0);
    assert.equal(empty.bonusUnlocked, 0);
    assert.equal(empty.bonusUsed, 0);
    assert.equal(empty.bonusRemaining, 0);
    assert.equal(empty.totalHeld, 1);
    assert.equal(empty.totalCapacity, 3);
    assert.deepEqual(empty.counts, { lot: 1, apartment: 0, treehouse: 0 });
    assert.deepEqual(empty.canClaim, { lot: true, apartment: true, treehouse: true, model: false });

    // 1 apartment + 0 bonus -> cannot claim 2nd apartment, can still claim 1st Quarter lot & treehouse (not estate without extra slot)
    const oneApt = abodeSlotSummary([{ kind: 'apartment' }], 0);
    assert.deepEqual(oneApt.canClaim, { lot: true, apartment: false, treehouse: true, model: false });

    // Tier 1 (+1 bonus): 2 apartments uses the 1 bonus slot, base 1st Quarter lot + treehouse stay free!
    const twoApts = abodeSlotSummary([{ kind: 'apartment' }, { kind: 'apartment' }], 1);
    assert.equal(twoApts.bonusUsed, 1);
    assert.equal(twoApts.bonusRemaining, 0);
    assert.equal(twoApts.totalHeld, 3);
    assert.equal(twoApts.totalCapacity, 4);
    assert.deepEqual(twoApts.canClaim, { lot: true, apartment: false, treehouse: true, model: false });

    // Tier 1 + Tier 2 (+3 bonus = 6 total): 2 lots + 2 apartments + 2 treehouses uses all 3 bonus slots
    const sixHomes = abodeSlotSummary([
      { kind: 'lot' }, { kind: 'lot' },
      { kind: 'apartment' }, { kind: 'apartment' },
      { kind: 'treehouse' }, { kind: 'treehouse' },
    ], 3);
    assert.equal(sixHomes.totalHeld, 6);
    assert.equal(sixHomes.totalCapacity, 6);
    assert.equal(sixHomes.bonusUsed, 3);
    assert.equal(sixHomes.bonusRemaining, 0);
    assert.deepEqual(sixHomes.canClaim, { lot: false, apartment: false, treehouse: false, model: false });

    // Starter house + 1 estate + 1 apartment + 1 treehouse with +3 bonus = 4 of 6 (2 houses, 1 extra slot used, 2 free)
    const withEstate = abodeSlotSummary([
      { kind: 'model' }, { kind: 'apartment' }, { kind: 'treehouse' },
    ], 3);
    assert.deepEqual(withEstate.counts, { lot: 2, apartment: 1, treehouse: 1 });
    assert.equal(withEstate.totalHeld, 4);
    assert.equal(withEstate.totalCapacity, 6);
    assert.equal(withEstate.bonusUsed, 1);
    assert.equal(withEstate.bonusRemaining, 2);
    assert.deepEqual(withEstate.canClaim, { lot: true, apartment: true, treehouse: true, model: true });
  });

  it('JS judgeClaim respects bonusRemaining while keeping default single-lot refusal', () => {
    const lots = normalizeLots([{ lot: 1105, owner: { id: 7, name: 'Ada' } }]);
    assert.equal(judgeClaim({ lots, me: 7, lot: 1115 }), 'have');
    assert.equal(judgeClaim({ lots, me: 7, lot: 1115, bonusRemaining: 0 }), 'have');
    assert.equal(judgeClaim({ lots, me: 7, lot: 1115, bonusRemaining: 1 }), null);
    assert.equal(judgeClaim({ lots, me: 7, lot: 1115, bonusRemaining: 1, currants: 100, price: 4000 }), 'currants');
  });

  it('real_estate_deed_1 & real_estate_deed_2 are defined and merged into the quest catalog', async () => {
    assert.equal(ABODE_DEED_TIERS.length, 2);
    assert.equal(ABODE_DEED_TIERS[0].price, 25000);
    assert.equal(ABODE_DEED_TIERS[0].slots, 1);
    assert.equal(ABODE_DEED_TIERS[1].price, 75000);
    assert.equal(ABODE_DEED_TIERS[1].slots, 2);

    const merged = withAbodeDeedQuests({});
    assert.equal(merged[REAL_ESTATE_DEED_1].title, 'A Second Key');
    assert.equal(merged[REAL_ESTATE_DEED_2].title, 'Master of Many Doors');
    assert.deepEqual(merged[REAL_ESTATE_DEED_2].prereqQuests, [REAL_ESTATE_DEED_1]);

    resetContentCatalogs();
    const cat = await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
    assert.ok(cat.quests[REAL_ESTATE_DEED_1], 'real_estate_deed_1 registered in catalog');
    assert.ok(cat.quests[REAL_ESTATE_DEED_2], 'real_estate_deed_2 registered in catalog');
    resetContentCatalogs();
  });

  it('PHP Quarter::slotSummary, unlockCall, and lookRequest with optional street+lot', { skip: skipSite }, () => {
    const out = quarter(`
      $s0 = Quarter::slotSummary([['kind' => 'apartment']], 0);
      $s1 = Quarter::slotSummary([['kind' => 'apartment'], ['kind' => 'apartment']], 1);
      $s2 = Quarter::slotSummary([['kind' => 'apartment'], ['kind' => 'apartment'], ['kind' => 'lot'], ['kind' => 'treehouse']], 3);
      $uOk = Quarter::unlockCall(['tier' => 1, 'op' => 'deed-0123456789abcdef']);
      $uBadTier = Quarter::unlockCall(['tier' => 3, 'op' => 'deed-0123456789abcdef']);
      $uBadOp = Quarter::unlockCall(['tier' => 1, 'op' => 'quarter-0123456789abcdef']);
      $lookExact = Quarter::lookRequest(['kind' => 'apartment', 'street' => 'GAPTTEST000FLR1', 'lot' => 120, 'showName' => false]);
      $lookBad = Quarter::lookRequest(['kind' => 'apartment', 'street' => 'bad', 'lot' => 120, 'showName' => false]);
      echo json_encode(compact('s0', 's1', 's2', 'uOk', 'uBadTier', 'uBadOp', 'lookExact', 'lookBad'));
    `);
    assert.deepEqual(out.s0.canClaim, { lot: true, apartment: false, treehouse: true, model: false });
    assert.equal(out.s1.bonusUsed, 1);
    assert.equal(out.s1.bonusRemaining, 0);
    assert.deepEqual(out.s1.canClaim, { lot: true, apartment: false, treehouse: true, model: false });
    assert.equal(out.s2.bonusUnlocked, 3);
    assert.equal(out.s2.bonusUsed, 1);
    assert.equal(out.s2.bonusRemaining, 2);
    assert.equal(out.s2.totalCapacity, 6);
    assert.deepEqual(out.s2.canClaim, { lot: true, apartment: true, treehouse: true, model: true });
    assert.deepEqual(out.uOk, { tier: 1, op: 'deed-0123456789abcdef' });
    assert.equal(out.uBadTier, null);
    assert.equal(out.uBadOp, null);
    assert.equal(out.lookExact.street, 'GAPTTEST000FLR1');
    assert.equal(out.lookExact.lot, 120);
    assert.deepEqual(out.lookExact.change, { show_name: 0 });
    assert.equal(out.lookBad.change, null);
  });
});

// —— Real MariaDB end-to-end test ——
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipSite
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const LOT_BLOCK = 'GQRTEST1100BLK1';
const APT_FLOOR = 'GAPTTEST000FLR1';
const TREE_BLOCK = 'GTRDW1100BLOCK1';
const STREETS = {
  [LOT_BLOCK]: {
    label: 'Test Quarter, 1100 block',
    quarter: {
      style: 'quarter',
      price: 4000,
      lots: [
        { lot: 1105, x: 100, y: 0, sprite: 'door_asset_house_medium_01' },
        { lot: 1115, x: 400, y: 0, sprite: 'door_asset_house_medium_02' },
        { lot: 1125, x: 700, y: 0, sprite: 'door_asset_house_medium_03' },
      ],
    },
  },
  [APT_FLOOR]: {
    label: 'Test Towers, floor 1',
    quarter: {
      style: 'apartment',
      price: 1500,
      lots: [
        { lot: 110, x: 100, y: 0, sprite: 'door_asset_apartment_pol', price: 1500 },
        { lot: 120, x: 200, y: 0, sprite: 'door_asset_apartment_pol', price: 2500 },
        { lot: 130, x: 300, y: 0, sprite: 'door_asset_apartment_pol', price: 1500 },
        { lot: 140, x: 400, y: 0, sprite: 'door_asset_apartment_pol', price: 1500 },
      ],
    },
  },
  [TREE_BLOCK]: {
    label: 'Doon Way Treehouses, 1100 block',
    quarter: {
      style: 'treehouse',
      price: 2000,
      lots: [
        { lot: 1105, x: 100, y: 0, sprite: 'door_asset_treehouse_01', style: 'gf01' },
        { lot: 1115, x: 400, y: 0, sprite: 'door_asset_treehouse_02', style: 'gf02' },
      ],
    },
  },
};

const FIXTURE = String.raw`<?php
declare(strict_types=1);
[, $engine, $extension, $public, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('a', 48));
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
use Groddle\Minn\Economy;
use Groddle\Minn\HomesMap;
use Groddle\Minn\Ledger;
use Groddle\Minn\MultiplayerSave;
use Groddle\Minn\Neighbours;
use Groddle\Minn\PlayerHomes;
use Groddle\Minn\Quarter;
use Groddle\Minn\ServiceCall;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\RestError;
use Minn\Runtime\DbDelta;

const PREFIX = 'wp_';
const LOT_BLOCK = '${LOT_BLOCK}';
const APT_FLOOR = '${APT_FLOOR}';
const TREE_BLOCK = '${TREE_BLOCK}';

function connect(string $host, string $user, string $pass, ?string $db = null): mysqli
{
    $m = new mysqli($host, $user, $pass, $db ?? '');
    $m->set_charset('utf8mb4');
    return $m;
}

$name = 'test_groddle_abodes_' . bin2hex(random_bytes(4));
$root = connect($host, $user, $pass);
$root->query("CREATE DATABASE ` + '`{$name}`' + String.raw`");
$out = ['db' => $name];
try {
    $conn = connect($host, $user, $pass, $name);
    $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db = new Db($conn, PREFIX);
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements[PREFIX . $tn] = 'CREATE TABLE IF NOT EXISTS ' . PREFIX . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    // Verify pre-migration state starts with UNIQUE user_kind from minn.json
    $tLots = $db->table(Quarter::TABLE);
    $out['beforeUnique'] = (int) $db->value("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = 'user_kind' AND NON_UNIQUE = 0", [$tLots]);

    $now = time();
    $at = static fn (int $t): string => gmdate('Y-m-d H:i:s', $t);
    $savePlayer = static function (int $id, string $char, int $currants, int $level, array $completedQuests) use ($db, $at, $now): void {
        $state = [
            'inventory' => (object) [],
            'player' => ['currants' => $currants, 'level' => $level],
            'systems' => [
                'home' => ['owned' => true, 'style' => 'meadow'],
                'quests' => ['active' => (object) [], 'completed' => $completedQuests],
                'features' => ['homes' => (object) []],
            ],
        ];
        if ($db->value('SELECT ID FROM ' . $db->table('users') . ' WHERE ID = ?', [$id]) === null) {
            $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?, ?)', [$id, "player-{$id}", '$P$none', "p{$id}@groddle.test", $at($now - 86400), "player-{$id}"]);
            $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, PREFIX . 'capabilities', serialize(['subscriber' => true])]);
            $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $at($now - 86400)]);
            $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
                [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now)]);
        } else {
            $db->execute('UPDATE ' . $db->table(MultiplayerSave::TABLE) . ' SET data = ?, version = version + 1, updated_at = ? WHERE user_id = ?',
                [json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $at($now), $id]);
        }
    };

    // Player 7 (Ada): starts at level 24, 150,000 currants, NO deed quests yet
    $savePlayer(7, 'Zz Ada', 150000, 24, []);
    // Player 8 (Bo): has real_estate_deed_1 & level 25, but only 10,000 currants (cannot afford 25,000!)
    $savePlayer(8, 'Zz Bo', 10000, 25, ['real_estate_deed_1']);
    // Player 9 (Cy): has real_estate_deed_2 & level 40 & 100,000 currants, but NOT Tier 1 unlocked!
    $savePlayer(9, 'Zz Cy', 100000, 40, ['real_estate_deed_1', 'real_estate_deed_2']);

    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    Ledger::atomically($db, function () use ($ledger, $now): void {
        $ledger->lock(7, $now);
        $ledger->lock(8, $now);
        $ledger->lock(9, $now);
    });
    $purse = static fn (int $id): int => (int) ($ledger->peek($id)['currants'] ?? -1);

    $caps = Capabilities::fromDb($db);
    $seams = static fn (int $as, Request $r): Seams => new Seams($db, $site, $r, Reader::forUser($as, $caps, '', $as > 0 ? 'token-' . $as : ''));
    $postSigned = static function (string $route, array $body) use ($seams): array {
        $json = (string) json_encode($body);
        $sig = ServiceCall::sign('POST', $route, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
        $r = new Request(Method::Post, $route, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
        $q = new Quarter($seams(0, $r));
        try {
            $res = $route === Quarter::CLAIM ? $q->claimRoute($r) : ($route === Quarter::RELEASE ? $q->releaseRoute($r) : $q->lotsRoute($r));
            $a = json_decode($res->body, true);
            unset($a['lots']);
            return ['http' => $res->status] + $a;
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $claim = static fn (string $op, string $street, int $lot, int $id = 7): array => $postSigned(Quarter::CLAIM, ['op' => $op, 'id' => $id, 'street' => $street, 'lot' => $lot]);
    $release = static fn (string $op, array $extra = [], int $id = 7): array => $postSigned(Quarter::RELEASE, ['op' => $op, 'id' => $id] + $extra);
    $unlock = static function (int $as, int $tier, string $op) use ($seams): array {
        $json = (string) json_encode(['tier' => $tier, 'op' => $op]);
        $r = new Request(Method::Post, Quarter::UNLOCK_ROUTE, [], [], [], $json, true, 'groddle.test');
        try {
            $res = (new Quarter($seams($as, $r)))->unlockRoute($r);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $look = static function (int $as, array $body) use ($seams): array {
        $r = new Request(Method::Post, '/groddle/v1/quarter/look', [], [], [], (string) json_encode($body), true, 'groddle.test');
        try {
            $res = (new Quarter($seams($as, $r)))->look($r);
            return ['http' => $res->status] + json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
        }
    };
    $block = static function (int $as, string $street) use ($seams): array {
        $r = new Request(Method::Get, '/groddle/v1/quarter/' . $street, [], [], [], '', true, 'groddle.test');
        return json_decode((new Quarter($seams($as, $r)))->block($r, $street)->body, true);
    };

    // 1. Trigger migration & verify schema
    $out['baseApt1'] = $claim('quarter-0000000000000001', APT_FLOOR, 110);
    $out['afterUnique'] = (int) $db->value("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = 'user_kind' AND NON_UNIQUE = 0", [$tLots]);
    $out['afterNonUnique'] = (int) $db->value("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = 'user_kind' AND NON_UNIQUE = 1", [$tLots]);
    $out['unlocksTable'] = (int) $db->value("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", [$db->table(Quarter::UNLOCKS)]);
    // Second apartment refused when bonusUnlocked == 0
    $out['apt2RefusedNoBonus'] = $claim('quarter-0000000000000002', APT_FLOOR, 120);

    // 2. Tier 1 unlock refusals: missing quest, low level, insufficient currants
    $out['t1NoQuest'] = $unlock(7, 1, 'deed-0000000000000001');
    $savePlayer(7, 'Zz Ada', 150000, 24, ['real_estate_deed_1']);
    $out['t1LowLevel'] = $unlock(7, 1, 'deed-0000000000000002');
    $out['t1NoCurrantsBo'] = $unlock(8, 1, 'deed-0000000000000003');
    // Tier 2 without Tier 1 refused (Cy)
    $out['t2NoPrereqCy'] = $unlock(9, 2, 'deed-0000000000000004');

    // 3. Tier 1 unlock succeeds for Ada (level 25 + quest + 25,000 currants), idempotent on replay!
    $savePlayer(7, 'Zz Ada', 150000, 25, ['real_estate_deed_1']);
    $purseBeforeT1 = $purse(7);
    $out['t1Settled'] = $unlock(7, 1, 'deed-0000000000000010');
    $out['purseAfterT1'] = $purse(7);
    $out['purseDeltaT1'] = $purseBeforeT1 - $out['purseAfterT1'];
    $out['t1ReplaySameOp'] = $unlock(7, 1, 'deed-0000000000000010');
    $out['purseAfterT1Replay'] = $purse(7);
    $out['t1DiffOpRefused'] = $unlock(7, 1, 'deed-0000000000000011');

    // 4. With Tier 1 (+1 bonus): Ada claims 2nd apartment (120, price 2500), keeps base lot + treehouse free, refuses 3rd apt
    $out['apt2Settled'] = $claim('quarter-0000000000000003', APT_FLOOR, 120);
    $out['apt3Refused'] = $claim('quarter-0000000000000004', APT_FLOOR, 130);
    $out['baseLot1'] = $claim('quarter-0000000000000005', LOT_BLOCK, 1105);
    $out['baseTree1'] = $claim('quarter-0000000000000006', TREE_BLOCK, 1105);
    $out['lot2Refused'] = $claim('quarter-0000000000000007', LOT_BLOCK, 1115);

    // Block answer carries backward-compat mine/held + new holdings/slots
    $b1 = $block(7, APT_FLOOR);
    $out['blockAfterT1'] = ['mine' => $b1['mine'], 'held' => $b1['held'], 'holdings' => $b1['holdings'], 'slots' => $b1['slots']];

    // Exact (street, lot) look customization only updates apartment 120, leaving 110 shown
    $out['lookApt120'] = $look(7, ['kind' => 'apartment', 'street' => APT_FLOOR, 'lot' => 120, 'showName' => false]);
    $b1AfterLook = $block(7, APT_FLOOR);
    $out['holdingsAfterLook'] = $b1AfterLook['holdings'];

    // 5. Tier 2 unlock: refused without quest real_estate_deed_2, then succeeds with level 35 + quest + 75,000 currants!
    $out['t2NoQuest'] = $unlock(7, 2, 'deed-0000000000000020');
    $savePlayer(7, 'Zz Ada', 150000, 35, ['real_estate_deed_1', 'real_estate_deed_2']);
    $purseBeforeT2 = $purse(7);
    $out['t2Settled'] = $unlock(7, 2, 'deed-0000000000000021');
    $out['purseDeltaT2'] = $purseBeforeT2 - $purse(7);

    // Now bonusUnlocked == 3 (total capacity 6): claim 2nd lot + 2nd treehouse (total 6 abodes!), 7th refused!
    $out['lot2Settled'] = $claim('quarter-0000000000000008', LOT_BLOCK, 1115);
    $out['tree2Settled'] = $claim('quarter-0000000000000009', TREE_BLOCK, 1115);
    $out['abode7Refused'] = $claim('quarter-000000000000000a', APT_FLOOR, 130);
    $b6 = $block(7, LOT_BLOCK);
    $out['slotsAt6'] = $b6['slots'];

    // PlayerHomes returns ALL 6 abodes (owner sees hidden 120 too, visitor sees 5)
    $files = [];
    $index = [];
    foreach (glob($public . '/assets/streets/*.json') as $f) {
        $tsid = basename($f, '.json');
        $files['assets/streets/' . $tsid . '.json'] = json_decode((string) file_get_contents($f), true);
        $index[$tsid] = ['label' => $files['assets/streets/' . $tsid . '.json']['label'], 'file' => 'assets/streets/' . $tsid . '.json'];
    }
    $places = HomesMap::placesFrom($index, static fn (string $f): mixed => $files[$f] ?? null);
    $claims = PlayerHomes::claims($db, 7);
    $out['playerHomesClaimsCount'] = count($claims);
    $out['playerHomesOwnerCount'] = count(PlayerHomes::found($places, $claims, true));
    $out['playerHomesVisitorCount'] = count(PlayerHomes::found($places, $claims, false));

    // 6. Exact (street, lot) release when holding 2 apartments:
    // Give Cy an apartment key first to verify keys are NOT dropped while another apartment remains!
    Neighbours::grantKey($db, 7, 9, Neighbours::PLACE_APARTMENT, true, $at($now));
    $out['releaseWhich'] = $release('quarter-00000000000000b1', ['kind' => 'apartment']);
    $purseBeforeRel = $purse(7);
    // Release apartment 120 (paid 2500 -> 80% refund = 2000!)
    $out['releaseApt120'] = $release('quarter-00000000000000b2', ['kind' => 'apartment', 'street' => APT_FLOOR, 'lot' => 120]);
    $out['purseRefundApt120'] = $purse(7) - $purseBeforeRel;
    $out['aptKeysStillKept'] = Neighbours::keyIn($db, 7, 9, Neighbours::PLACE_APARTMENT);
    // Releasing freed the bonus slot -> Ada can now claim apartment 130!
    $out['apt3AfterFree'] = $claim('quarter-000000000000000b', APT_FLOOR, 130);

    echo json_encode($out, JSON_UNESCAPED_SLASHES), "\n";
} finally {
    $root->query("DROP DATABASE IF EXISTS ` + '`{$name}`' + String.raw`");
}
`;

describe('I502 MariaDB end-to-end: migration, deeds, multi-abode claims, look & exact release', { skip: skipDb }, () => {
  let tmp;
  let out;
  before(() => {
    tmp = mkdtempSync(join(tmpdir(), 'groddle-abode-i502-'));
    mkdirSync(join(tmp, 'public/assets/streets'), { recursive: true });
    for (const [tsid, street] of Object.entries(STREETS)) {
      writeFileSync(join(tmp, 'public/assets/streets', `${tsid}.json`), JSON.stringify(street));
    }
    const fixtureFile = join(tmp, 'fixture.php');
    writeFileSync(fixtureFile, FIXTURE);
    const res = spawnSync(PHP, [...phpArgs, fixtureFile, engineDir, SITE_DIR, join(tmp, 'public'), db.host, db.user, db.pass], { encoding: 'utf8' });
    if (res.status !== 0) throw new Error(`PHP fixture failed (${res.status}):\nSTDOUT: ${res.stdout}\nSTDERR: ${res.stderr}`);
    out = JSON.parse(res.stdout);
  });
  after(() => { if (tmp) rmSync(tmp, { recursive: true, force: true }); });

  it('migrate() safely converts UNIQUE user_kind to non-unique KEY and creates groddle_abode_unlocks', () => {
    assert.equal(out.beforeUnique, 2, 'started with UNIQUE (user_id, kind) across 2 columns from minn.json');
    assert.equal(out.afterUnique, 0, 'UNIQUE user_kind dropped');
    assert.equal(out.afterNonUnique, 2, 'non-unique KEY user_kind (user_id, kind) present');
    assert.equal(out.unlocksTable, 1, 'groddle_abode_unlocks table created');
  });

  it('base 1+1+1 works and 2nd apartment is refused when bonusUnlocked = 0', () => {
    assert.equal(out.baseApt1.status, 'settled');
    assert.equal(out.baseApt1.currants, 1500);
    assert.equal(out.apt2RefusedNoBonus.status, 'refused');
    assert.equal(out.apt2RefusedNoBonus.why, 'have');
  });

  it('Tier 1 unlock enforces quest real_estate_deed_1, level >= 25, and 25,000 currants', () => {
    assert.equal(out.t1NoQuest.http, 409);
    assert.equal(out.t1NoQuest.why, 'quest');
    assert.equal(out.t1LowLevel.http, 409);
    assert.equal(out.t1LowLevel.why, 'level');
    assert.equal(out.t1NoCurrantsBo.http, 409);
    assert.equal(out.t1NoCurrantsBo.why, 'currants');
    assert.equal(out.t2NoPrereqCy.http, 409);
    assert.equal(out.t2NoPrereqCy.why, 'prereq');
  });

  it('Tier 1 unlock settles atomically, is idempotent on replay, and enables 2nd apartment + base lot + base treehouse', () => {
    assert.equal(out.t1Settled.http, 200);
    assert.equal(out.t1Settled.status, 'settled');
    assert.equal(out.t1Settled.slotsAdded, 1);
    assert.equal(out.t1Settled.currants, 25000);
    assert.equal(out.purseDeltaT1, 25000);
    // The answer holds the slots as bought, not as they were before (W143: Your places kept offering the deed).
    assert.equal(out.t1Settled.slots.bonusUnlocked, 1);
    assert.equal(out.t1Settled.slots.totalCapacity, 4);
    assert.deepEqual(out.t1Settled.slots.tiers.map((t) => t.unlocked), [true, false]);
    // Replay with same op does not double-charge
    assert.equal(out.t1ReplaySameOp.http, 200);
    assert.equal(out.t1ReplaySameOp.already, true);
    assert.equal(out.purseAfterT1Replay, out.purseAfterT1);
    // Different op for already unlocked tier refused
    assert.equal(out.t1DiffOpRefused.http, 409);
    assert.equal(out.t1DiffOpRefused.why, 'already');

    // 2nd apartment succeeds, 3rd refused, base lot & treehouse still free!
    assert.equal(out.apt2Settled.status, 'settled');
    assert.equal(out.apt2Settled.currants, 2500);
    assert.equal(out.apt3Refused.status, 'refused');
    assert.equal(out.apt3Refused.why, 'have');
    assert.equal(out.baseLot1.status, 'settled');
    assert.equal(out.baseTree1.status, 'settled');
    assert.equal(out.lot2Refused.status, 'refused');
    assert.equal(out.lot2Refused.why, 'have');

    // GET /quarter/{street} carries holdings + slots alongside backward-compatible mine + held
    assert.equal(out.blockAfterT1.holdings.length, 4);
    assert.equal(out.blockAfterT1.slots.bonusUnlocked, 1);
    assert.equal(out.blockAfterT1.slots.bonusUsed, 1);
    assert.equal(out.blockAfterT1.slots.bonusRemaining, 0);
    assert.ok(out.blockAfterT1.mine && out.blockAfterT1.held.apartment && out.blockAfterT1.held.lot && out.blockAfterT1.held.treehouse);
  });

  it('POST /quarter/look targets exact (street, lot) when holding multiple of the same kind', () => {
    assert.equal(out.lookApt120.http, 200);
    assert.equal(out.lookApt120.lot, 120);
    assert.equal(out.lookApt120.showName, false);
    const apt110 = out.holdingsAfterLook.find((h) => h.kind === 'apartment' && h.lot === 110);
    const apt120 = out.holdingsAfterLook.find((h) => h.kind === 'apartment' && h.lot === 120);
    assert.equal(apt110.showName, true, 'sibling apartment 110 stayed shown');
    assert.equal(apt120.showName, false, 'targeted apartment 120 hidden');
  });

  it('Tier 2 unlocks +2 more slots (+3 total = 6 total abodes) and PlayerHomes lists all 6', () => {
    assert.equal(out.t2NoQuest.http, 409);
    assert.equal(out.t2NoQuest.why, 'quest');
    assert.equal(out.t2Settled.http, 200);
    assert.equal(out.t2Settled.slotsAdded, 2);
    assert.equal(out.t2Settled.currants, 75000);
    assert.equal(out.purseDeltaT2, 75000);
    assert.equal(out.t2Settled.slots.bonusUnlocked, 3);
    assert.equal(out.t2Settled.slots.totalCapacity, 6);
    assert.deepEqual(out.t2Settled.slots.tiers.map((t) => t.unlocked), [true, true]);

    assert.equal(out.lot2Settled.status, 'settled');
    assert.equal(out.tree2Settled.status, 'settled');
    assert.equal(out.abode7Refused.status, 'refused');
    assert.equal(out.abode7Refused.why, 'have');
    assert.equal(out.slotsAt6.totalHeld, 6);
    assert.equal(out.slotsAt6.totalCapacity, 6);
    assert.equal(out.slotsAt6.bonusUnlocked, 3);
    assert.equal(out.slotsAt6.bonusUsed, 3);
    assert.equal(out.slotsAt6.bonusRemaining, 0);

    assert.equal(out.playerHomesClaimsCount, 6);
    assert.equal(out.playerHomesOwnerCount, 6);
    assert.equal(out.playerHomesVisitorCount, 5, 'hidden apartment 120 excluded for visitors');
  });

  it('exact (street, lot) release refunds 80% of that exact abode, keeps keys, and frees the bonus slot', () => {
    assert.equal(out.releaseWhich.status, 'refused');
    assert.equal(out.releaseWhich.why, 'which');
    assert.equal(out.releaseApt120.status, 'settled');
    assert.equal(out.releaseApt120.lot, 120);
    assert.equal(out.releaseApt120.currants, 2000, '80% of 2,500 paid for apartment 120');
    assert.equal(out.purseRefundApt120, 2000);
    assert.equal(out.aptKeysStillKept, true, 'apartment keys preserved while apartment 110 remains');
    assert.equal(out.apt3AfterFree.status, 'settled', 'freed bonus slot lets player claim apartment 130');
  });
});

// —— Client data hooks in quarter-feature.js ——
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
const block = JSON.parse(readFileSync(join(root, `public/assets/streets/${QUARTER_TSID}.json`), 'utf8'));

describe('I502 client data hooks (quarter-feature.js)', () => {
  let savedPixi;
  before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
  after(() => { globalThis.PIXI = savedPixi; });
  beforeEach(() => _resetQuarter());

  it('solo unlockAbodeSlot enforces quest + level + currants, enables claiming 2nd Quarter lot, and exposes holdings + slots', async () => {
    const targets = new Set();
    const toasts = [];
    const engine = {
      mode: 'solo',
      started: true,
      PIXI: testPixi,
      entityLayer: new Display(),
      streetTsid: QUARTER_TSID,
      street: block,
      pc: { name: 'Ada', currants: 50000, level: 25, quests: { completed: [] } },
      setData() {},
      param: () => null,
      save() {},
      updateHud() {},
      toast: (t) => toasts.push(t),
      pushActivity() {},
      homeContext: () => ({ owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false } }),
      register(t) { targets.add(t); return t; },
      unregister(t) { targets.delete(t); },
      query: () => null,
    };
    const lotTarget = (lot) => [...targets].find((t) => t.quarterLot === lot);

    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(block, engine);
    quarterFeature.runVerb(lotTarget(1105), 'quarter_claim', engine);
    assert.equal(getAbodeHoldings(engine).length, 1);
    assert.equal(getAbodeSlots(engine).bonusRemaining, 0);
    // 2nd lot blocked before unlock
    assert.equal(quarterFeature.verbsFor(lotTarget(1115), engine)[0].enabled, false);

    // Unlock refused without quest
    const rNoQuest = await unlockAbodeSlot(engine, 1);
    assert.equal(rNoQuest.ok, false);
    assert.equal(rNoQuest.why, 'quest');

    // Complete quest -> unlock Tier 1 succeeds!
    engine.pc.quests.completed.push(REAL_ESTATE_DEED_1);
    const rOk = await unlockAbodeSlot(engine, 1);
    assert.equal(rOk.ok, true);
    assert.equal(rOk.slotsAdded, 1);
    assert.equal(rOk.slots.bonusUnlocked, 1);
    assert.equal(rOk.slots.bonusRemaining, 1);
    assert.equal(engine.pc.currants, 50000 - 4000 - 25000);

    // 2nd lot on same block is now enabled and claimable!
    assert.equal(quarterFeature.verbsFor(lotTarget(1115), engine)[0].enabled, true);
    quarterFeature.runVerb(lotTarget(1115), 'quarter_claim', engine);
    assert.equal(getAbodeHoldings(engine).length, 2);
    assert.equal(getAbodeSlots(engine).bonusUsed, 1);
    assert.equal(getAbodeSlots(engine).bonusRemaining, 0);
    // 3rd lot blocked again
    assert.equal(quarterFeature.verbsFor(lotTarget(1125), engine)[0].enabled, false);

    // Releasing exact lot 1115 leaves lot 1105 intact and frees the bonus slot!
    quarterFeature.runVerb(lotTarget(1115), 'quarter_release', engine);
    assert.equal(getAbodeHoldings(engine).length, 1);
    assert.equal(getAbodeHoldings(engine)[0].lot, 1105);
    assert.equal(getAbodeSlots(engine).bonusRemaining, 1);
    assert.equal(quarterFeature.abodeSlots(engine).bonusUnlocked, 1);
    assert.equal(_quarterState().slice.lot.lot, 1105);
  });
});
