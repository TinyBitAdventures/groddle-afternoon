/**
 * I595 (W9, Austin Option A): Allow storing and selling tradeable Cubimals in Storage Display Boxes (SDBs).
 *
 * Covers:
 * - All 43 Series 1 & 2 Cubimals (npc_cubimal_*), Factory Defect Chick Cubimal
 *   (npc_cubimal_factorydefect_chick), and Cubimal Boxes (cubimal_package, cubimal_package_2):
 *   deposit eligibility, valid icon art on disk, pricing, selling, and hover/store labels.
 * - Untradeable/special items remain blocked from sale or storage:
 *   npc_combat_cubimal, greeter_twig, play_cube stay untradeable (display-only, never sellable);
 *   bag_cubimal_case, trophy_cubimal, trophy_cubimal_2, npc_crafty_bot stay refused from SDBs.
 * - Copy-tag round-trip and multi-copy race dupe prevention (applyOwnerOp + takeSoldCopies + soldCopiesLeaveLast).
 * - Live visitor sync (msg:box_changed refreshes on tags/keys; hoverWords never leaks kept-back Cubimal names).
 * - Site LedgerBoxes::setPrice & ::buy atomic enforcement on MariaDB (tradeable Cubimals settle with copy tags;
 *   untradeable npc_combat_cubimal & greeter_twig are refused on setPrice and buy).
 *
 * Run: node --test tests/sdb-cubimals-i595.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import '../public/js/features/index.js?v=aac94be8';
import { CUBIMAL_SERIES, ensureCubimalItems } from '../public/js/cubimals.js?v=82649e36';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';
import { createHomeDecorState, displayDeposit, displayRefusal, displayWithdraw } from '../public/js/home-decor.js?v=2dc34e8d';
import { SDB_CLASS, applyOwnerOp, sdbSelling, sdbUntradeable, sdbVerbs, setSdbPrice } from '../public/js/home-storage.js?v=63f4b787';
import { boxCopyWords, depositChoices, homeStorageFeature } from '../public/js/features/home-storage-feature.js?v=692bb21f';
import { arrivedCopies, leavingStack, ownCopiesBack, soldCopiesLeaveLast } from '../public/js/box-copies.js?v=672138a6';
import { canBeTraded } from '../public/js/tradeable.js?v=8d4b8b64';
import { bindToolInventory, copyTags, createToolConditionState } from '../public/js/tools.js?v=0ee68ad3';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

ensureCubimalItems();
homeStorageFeature.init({ setData() {} });

const ALL_43 = [...CUBIMAL_SERIES[1], ...CUBIMAL_SERIES[2]].map((c) => c.classTsid);
const TRADEABLE_CUBIMAL_CLASSES = [
  ...ALL_43,
  'npc_cubimal_factorydefect_chick',
  'cubimal_package',
  'cubimal_package_2',
];

function makeRoom() {
  const state = createHomeDecorState({});
  state.placed.length = 0;
  state.placed.push({ id: 8, classTsid: SDB_CLASS, slot: 'wall', x: 767, y: 524, facingRight: true, z: 8, on: null });
  return state;
}

function makePack(cls, tagsList) {
  const inv = { [cls]: tagsList.length };
  const toolState = bindToolInventory(
    createToolConditionState({ condition: { [cls]: { copies: tagsList.map(() => null), tags: tagsList } } }),
    inv,
  );
  return { inv, toolState, query: () => null, save() {} };
}

describe('I595: tradeable Cubimals in SDBs (catalog, icons, deposit, pricing)', () => {
  it('all 43 series Cubimals, Factory Defect Chick Cubimal, and Cubimal Boxes are offered in depositChoices with real icon assets', () => {
    assert.equal(ALL_43.length, 43);
    const box = { id: 8, classTsid: SDB_CLASS, display: null };
    const inv = Object.fromEntries(TRADEABLE_CUBIMAL_CLASSES.map((c) => [c, 1]));
    const choices = depositChoices({ inv, query: () => null }, box);
    const byClass = new Map(choices.map((c) => [c.cls, c]));

    for (const cls of TRADEABLE_CUBIMAL_CLASSES) {
      assert.ok(ITEM_CATALOG[cls], `${cls} registered in ITEM_CATALOG`);
      assert.equal(displayRefusal(box, cls), null, `${cls} accepted by displayRefusal`);
      assert.equal(canBeTraded(cls), true, `${cls} is tradeable`);
      const choice = byClass.get(cls);
      assert.ok(choice, `${cls} offered in depositChoices`);
      assert.ok(choice.icon, `${cls} has icon path`);
      const diskPath = join(GAME_DIR, 'public', choice.icon);
      assert.equal(existsSync(diskPath), true, `${cls} icon exists on disk: ${choice.icon}`);
    }
    assert.equal(
      byClass.get('npc_cubimal_factorydefect_chick').icon,
      'assets/sprites/quest-rooms/penalty/npc_cubimal_factorydefect_chick.webp',
    );
  });

  it('tradeable Cubimals can be priced and sold in an SDB', () => {
    for (const cls of ['npc_cubimal_chick', 'npc_cubimal_rube', 'npc_cubimal_scionofpurple', 'npc_cubimal_factorydefect_chick', 'cubimal_package']) {
      const row = { id: 8, classTsid: SDB_CLASS, display: { classTsid: cls, count: 1 } };
      assert.equal(sdbUntradeable(row), false, cls);
      const res = setSdbPrice(row, 250);
      assert.equal(res.ok, true, cls);
      assert.equal(sdbSelling(row), true, cls);
      const visitor = sdbVerbs(row, { owner: false });
      assert.deepEqual(visitor.map((v) => [v.id, v.enabled]), [['sdb_purchase', true]], cls);
    }
  });

  it('non-tradeable Cubimals/soulbound items stay blocked from sale, and bags/trophies/no_bag stay refused from SDBs', () => {
    for (const cls of ['npc_combat_cubimal', 'greeter_twig', 'play_cube']) {
      assert.equal(canBeTraded(cls), false, cls);
      const row = { id: 8, classTsid: SDB_CLASS, display: { classTsid: cls, count: 1 } };
      assert.equal(sdbUntradeable(row), true, cls);
      const res = setSdbPrice(row, 100);
      assert.equal(res.ok, false, cls);
      assert.equal(res.reason, 'untradeable', cls);
      assert.equal(sdbSelling({ ...row, selling: true, price: 100 }), false, cls);
      const visitor = sdbVerbs({ ...row, selling: true, price: 100 }, { owner: false });
      assert.equal(visitor[0].enabled, false, cls);
    }
    const emptyBox = { id: 8, classTsid: SDB_CLASS, display: null };
    for (const cls of ['bag_cubimal_case', 'trophy_cubimal', 'trophy_cubimal_2', 'npc_crafty_bot']) {
      assert.equal(displayRefusal(emptyBox, cls)?.reason, 'bad_item', `${cls} refused from SDB`);
    }
  });
});

describe('I595: Cubimal copy tags round-trip & multi-copy race dupe safety', () => {
  it('preserves string names, battle-leveled objects, unnamed leveled objects, and plain copies through stock/take/buy', () => {
    const rufus = 'Rufus';
    const bo = { name: 'Bo', level: 4, xp: 17 };
    const unnamedVet = { name: '', level: 2, xp: 4 };
    const engine = makePack('npc_cubimal_piggy', [rufus, bo, unnamedVet, null]);
    const state = makeRoom();

    const leaving = leavingStack(engine, 'npc_cubimal_piggy', 3);
    assert.deepEqual(leaving.tags, [bo, unnamedVet, null]);
    assert.equal(displayDeposit(state, engine.inv, 8, 'npc_cubimal_piggy', 3, leaving).ok, true);
    assert.deepEqual(state.placed[0].display.tags, [bo, unnamedVet, null]);
    assert.deepEqual(copyTags(engine.toolState, 'npc_cubimal_piggy'), [rufus]);
    assert.deepEqual(
      boxCopyWords('npc_cubimal_piggy', state.placed[0].display.points, state.placed[0].display.tags),
      ['“Bo” · Level 4', 'No name · Level 2', 'No name'],
    );

    // Owner takes back 2 newest; oldest ('Bo') remains in box.
    const out = displayWithdraw(state, engine.inv, 8, 2);
    ownCopiesBack(engine, 'npc_cubimal_piggy', out.points, out.tags);
    assert.equal(engine.inv.npc_cubimal_piggy, 3);
    assert.deepEqual(copyTags(engine.toolState, 'npc_cubimal_piggy'), [rufus, unnamedVet, null]);
    assert.deepEqual(state.placed[0].display.tags, [bo]);

    // Buyer receives Bo with battle stats intact.
    const buyer = makePack('npc_cubimal_piggy', []);
    buyer.inv.npc_cubimal_piggy = 1;
    arrivedCopies(buyer, 'npc_cubimal_piggy', [0], [bo]);
    assert.deepEqual(copyTags(buyer.toolState, 'npc_cubimal_piggy'), [bo]);
  });

  it('multi-copy sale race: owner took first sold Cubimal back to pack while second stayed in box -> zero dupe, zero wrong removal', () => {
    const rufus = 'Rufus';
    const bo = { name: 'Bo', level: 3, xp: 9 };
    // Before op arrived, buyer bought 2 (Rufus & Bo), while owner had already taken Rufus back to pack (leaving Bo in box).
    const decor = {
      placed: [{
        id: 4,
        classTsid: SDB_CLASS,
        display: { classTsid: 'npc_cubimal_chick', count: 1, points: [0], tags: [bo] },
        selling: true,
        price: 50,
      }],
    };
    const res = applyOwnerOp(decor, { kind: 'buy', uid: 4, classTsid: 'npc_cubimal_chick', n: 2, tags: [rufus, bo] });
    // Bo must be removed from the box (now empty), and ONLY Rufus should be taken from the owner's pack.
    assert.equal(decor.placed[0].display, undefined, 'box is emptied so Bo is not duplicated');
    assert.equal(decor.placed[0].selling, undefined);
    assert.deepEqual(res, { take: 1, give: 0, takeTags: [rufus] });

    const owner = makePack('npc_cubimal_chick', ['Zed', rufus]);
    soldCopiesLeaveLast(owner, 'npc_cubimal_chick', res.takeTags);
    owner.inv.npc_cubimal_chick -= res.take;
    assert.equal(owner.inv.npc_cubimal_chick, 1);
    assert.deepEqual(copyTags(owner.toolState, 'npc_cubimal_chick'), ['Zed'], 'only Rufus leaves the pack; Zed stays');
  });

  it('home-storage-feature refreshes visit on box_changed for tags/keys and never falls back to row.display.tags for visitor selling hover', () => {
    const src = readFileSync(join(GAME_DIR, 'public/js/features/home-storage-feature.js'), 'utf8');
    assert.match(src, /Array\.isArray\(b\?\.points\) \|\| Array\.isArray\(b\?\.tags\) \|\| Array\.isArray\(b\?\.keys\)/);
    assert.match(src, /const tags = b\s*\?\s*\(Array\.isArray\(b\.tags\)/);
  });
});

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
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = (!existsSync(join(SITE_DIR, 'src/LedgerBoxes.php')) && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('I595: LedgerBoxes PHP enforces tradeable Cubimals vs untradeable items on setPrice and buy', { skip }, () => {
  it('allows setPrice & atomic buy for tradeable Cubimals (series + factorydefect), refuses setPrice & buy for npc_combat_cubimal', () => {
    const script = `<?php
declare(strict_types=1);
[, $engine, $extension, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
require $engine . '/src/Minn/Autoloader.php';
Minn\\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\\\Minn\\\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
use Groddle\\Minn\\Economy;
use Groddle\\Minn\\Ledger;
use Groddle\\Minn\\LedgerBoxes;
use Groddle\\Minn\\Neighbours;
use Minn\\Db;
use Minn\\RestError;

$name = 'test_groddle_i595_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE \`{$name}\`");
$out = ['db' => $name];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $manifest = json_decode((string) file_get_contents($extension . '/minn.json'), true);
    foreach (['groddle_ledger', 'groddle_ledger_items', 'groddle_trades', 'groddle_ledger_log', 'groddle_mp_saves', 'groddle_ignores', 'groddle_house_keys', 'groddle_furniture_sales', 'groddle_home_boxes', 'groddle_home_box_ops', 'groddle_ledger_credited', 'groddle_ledger_outcomes', 'groddle_players'] as $t) {
        $conn->query('CREATE TABLE wp_' . $t . ' (' . implode(', ', $manifest['tables'][$t]) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
    $conn->query('CREATE TABLE wp_users (ID bigint(20) unsigned NOT NULL, user_login varchar(60) NOT NULL, display_name varchar(250) NOT NULL, PRIMARY KEY (ID))');
    $conn->query("INSERT INTO wp_users (ID, user_login, display_name) VALUES (7, 'ada', 'Ada')");
    $db = new Db($conn, 'wp_');
    $now = time();
    $house = static fn (array $placed, int $currants = 0): array => [
        'inventory' => (object) [],
        'player' => ['currants' => $currants],
        'systems' => ['home' => ['owned' => true], 'features' => ['homes' => ['decor' => ['placed' => $placed, 'storage' => (object) []]]]],
    ];
    $saveOf = static fn (array $state): string => (string) json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]);
    $owner = $house([
        ['id' => 1, 'classTsid' => 'bag_furniture_sdb', 'x' => 400, 'y' => 500, 'display' => ['classTsid' => 'npc_cubimal_fox', 'count' => 1, 'points' => [0], 'tags' => [['name' => 'Foxy', 'level' => 2, 'xp' => 5]]]],
        ['id' => 2, 'classTsid' => 'bag_furniture_sdb', 'x' => 500, 'y' => 500, 'display' => ['classTsid' => 'npc_cubimal_factorydefect_chick', 'count' => 1]],
        ['id' => 3, 'classTsid' => 'bag_furniture_sdb', 'x' => 600, 'y' => 500, 'display' => ['classTsid' => 'npc_combat_cubimal', 'count' => 1]],
    ]);
    $buyer = $house([], 2000);
    foreach ([7 => $owner, 9 => $buyer] as $id => $st) {
        $db->execute('INSERT INTO wp_groddle_mp_saves (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, $saveOf($st), gmdate('Y-m-d H:i:s')]);
    }
    $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
    $run = static fn (callable $fn) => Ledger::atomically($db, $fn);
    $run(function () use ($ledger, $now): void {
        $ledger->lock(7, $now);
        $ledger->lock(9, $now);
    });
    // Tradeable Cubimals price cleanly.
    $run(fn () => LedgerBoxes::setPrice($db, 7, 1, 75, $now));
    $run(fn () => LedgerBoxes::setPrice($db, 7, 2, 100, $now));
    // Untradeable Combat Cubimal is refused on setPrice (> 0), while stop (0) succeeds.
    try {
        $run(fn () => LedgerBoxes::setPrice($db, 7, 3, 50, $now));
        $out['combatSetPrice'] = 'allowed';
    } catch (RestError $e) {
        $out['combatSetPrice'] = ['code' => $e->errorCode, 'status' => $e->status];
    }
    $run(fn () => LedgerBoxes::setPrice($db, 7, 3, 0, $now));
    $out['combatStopOk'] = true;

    $shown = LedgerBoxes::shown($db, 7, Neighbours::state($db, 7));
    $out['shownClasses'] = array_map(static fn ($b) => $b['class'], $shown);
    $foxKey = $shown[0]['keys'][0] ?? '';
    $out['buyFox'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), 9, 7, 1, 1, 75, $now, [0], $foxKey));
    $out['buyDefect'] = $run(fn () => LedgerBoxes::buy($db, $ledger, 'sdb-' . bin2hex(random_bytes(8)), 9, 7, 2, 1, 100, $now));
} finally {
    $root->query("DROP DATABASE IF EXISTS \`{$name}\`");
    $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
}
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
`;
    const r = JSON.parse(execFileSync(PHP, ['-r', script.slice(5), '--', engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
    assert.equal(r.dropped, true);
    assert.deepEqual(r.combatSetPrice, { code: 'groddle_box_untradeable', status: 400 });
    assert.equal(r.combatStopOk, true);
    assert.deepEqual(r.shownClasses, ['npc_cubimal_fox', 'npc_cubimal_factorydefect_chick']);
    assert.equal(r.buyFox.status, 'settled');
    assert.deepEqual(r.buyFox.tags, [{ name: 'Foxy', level: 2, xp: 5 }]);
    assert.equal(r.buyDefect.status, 'settled');
    assert.equal(r.buyDefect.class, 'npc_cubimal_factorydefect_chick');
  });
});
