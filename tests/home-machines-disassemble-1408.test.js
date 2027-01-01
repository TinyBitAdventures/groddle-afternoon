/**
 * #1408 (Yen: disassembling a Metal Machine lost 2 Metal Machine parts):
 * - 1a: LedgerMath::built() + check() credits machine parts bought from a Hardware Vendor and
 *   assembled in the same save write (net item loss 0, covered by currant/item spend or budget),
 *   without double-dipping spend or allowing forged machines.
 * - 1b: LedgerMath::builtCounts() / heldMachines() counts machines in cabinets, SDBs, home
 *   storage, Moving Boxes, Gift Boxes and dropped bags (not only playerState.inventory).
 * - 2a: HomeMachines::backing() does not falsely mark a freshly-built machine unbacked just
 *   because another copy of the same class exists in pack/storage, while still blocking dupes.
 * - 2b: HomeMachines::snapshotLegacy() includes machines stored in cabinets/SDBs/bags/Moving Boxes.
 * - 3a: home-machines-feature.js never announces "You picked up a ..." when the server receipt
 *   granted 0 items.
 * - 3b: Disassembling into a full/nearly-full pack shows a clear notice that the parts went to
 *   the Magic Rock and will return as soon as bag space is freed.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/home-machines-disassemble-1408.test.js
 */
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=74726342';
import { createToolConditionState } from '../public/js/tools.js?v=b7d8e78e';
import { createQuestState } from '../public/js/quests.js?v=da7c6d4b';
import { countItem } from '../public/js/inventory.js?v=f2b875a0';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const skipPhp = skipWithoutSite || !HAS_PHP;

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

const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

function runLedgerCheck(input) {
  const code = `
    foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    use Groddle\\Minn\\{Economy, LedgerMath};
    $in = json_decode(stream_get_contents(STDIN), true);
    $e = Economy::shared();
    $ledger = ['items' => (array) ($in['ledger']['items'] ?? []), 'currants' => (int) ($in['ledger']['currants'] ?? 0)];
    $credited = (array) ($in['credited'] ?? ['base' => ['base' => 1], 'mark' => ['base' => 1, 'base905' => 1], 'level' => ['level' => 1], 'builtn' => ['base' => 1]]);
    $budget = (float) ($in['budget'] ?? 0.0);
    $out = [];
    foreach ($in['writes'] as $w) {
      $entries = [];
      if (isset($w['playerState'])) $entries['playerState'] = json_encode($w['playerState']);
      if (isset($w['droppedItems'])) $entries['droppedItems'] = json_encode($w['droppedItems']);
      $c = LedgerMath::check($ledger, $credited, [], $entries, $budget, 50000.0, $e, null, fn () => 0, 1765000000);
      $ledger = $c['after'];
      $budget = (float) $c['reconciled']['budget'];
      foreach ($c['rows'] as [$kind, $ref, $n]) {
        $credited[$kind][$ref] = $n;
      }
      $out[] = [
        'after' => $ledger,
        'clamped' => $c['reconciled']['clamped'],
        'budget' => $budget,
        'built' => $credited['built'] ?? [],
        'builtn' => $credited['builtn'] ?? [],
        'spent' => $c['reconciled']['spent'],
      ];
    }
    echo json_encode($out);
  `;
  const raw = execFileSync(PHP, ['-r', code], { input: JSON.stringify(input) });
  return JSON.parse(String(raw), (k, v) => ((k === 'items' || k === 'built' || k === 'spent') && Array.isArray(v) && !v.length ? {} : v));
}

function runPhp(code, input = {}) {
  const full = `
    foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    use Groddle\\Minn\\{Economy, LedgerMath};
    $in = json_decode(stream_get_contents(STDIN), true);
    ${code}
  `;
  return JSON.parse(String(execFileSync(PHP, ['-r', full], { input: JSON.stringify(input) })));
}

const makeState = (inv = {}, currants = 0, extraFeatures = {}) => ({
  player: { currants, level: 1, xp: 0 },
  inventory: inv,
  systems: {
    features: {
      homes: { decor: { wallSegments: 7, placed: [], storage: {} }, floors: { upper: [], links: [] } },
      ...extraFeatures,
    },
  },
});

describe('#1408 (1a): LedgerMath::built credits vendor-bought machine parts without double-dipping', { skip: skipPhp }, () => {
  const metalParts = { machine_stand: 1, blockmaker_engine: 1, metalmaker_mechanism: 1, metalmaker_tooler: 1 };

  it('Yen flow: buys 2 Metal Machine parts with currants and assembles before a save flush; all 4 parts bank and return on disassembly', () => {
    const r = runLedgerCheck({
      ledger: { items: { machine_stand: 1, blockmaker_engine: 1 }, currants: 5000 },
      budget: 0,
      writes: [
        // Bought mechanism (1350c) + tooler (1750c) = 3100c and assembled metalmaker in same write.
        { playerState: makeState({ metalmaker: 1 }, 1900) },
        // Later disassembled metalmaker: all 4 parts return outside the budget with 0 clamping.
        { playerState: makeState(metalParts, 1900) },
      ],
    });
    assert.deepEqual(r[0].clamped, { items: {}, currants: 0 });
    assert.deepEqual(r[0].built, {
      'm:metalmaker|blockmaker_engine': 1,
      'm:metalmaker|machine_stand': 1,
      'm:metalmaker|metalmaker_mechanism': 1,
      'm:metalmaker|metalmaker_tooler': 1,
    });
    assert.equal(r[0].budget, 0);
    assert.deepEqual(r[1].clamped, { items: {}, currants: 0 });
    assert.deepEqual(r[1].after.items, metalParts);
    assert.equal(r[1].budget, 0);
  });

  it('buying all 4 parts at best-haggled price (5,490c) and assembling in one write banks all 4 parts at 0 budget', () => {
    const r = runLedgerCheck({
      ledger: { items: {}, currants: 5490 },
      budget: 0,
      writes: [
        { playerState: makeState({ metalmaker: 1 }, 0) },
        { playerState: makeState(metalParts, 0) },
      ],
    });
    assert.deepEqual(r[0].built, {
      'm:metalmaker|blockmaker_engine': 1,
      'm:metalmaker|machine_stand': 1,
      'm:metalmaker|metalmaker_mechanism': 1,
      'm:metalmaker|metalmaker_tooler': 1,
    });
    assert.deepEqual(r[1].clamped, { items: {}, currants: 0 });
    assert.deepEqual(r[1].after.items, metalParts);
  });

  it('selling timed-input items to fund vendor parts scales down POOL spent so inputs are not double-counted', () => {
    // 700 planks (C2 vendor sell value sv=4 -> 2800c) sold to buy mechanism (1215) + tooler (1575) = 2790c;
    // 10c left -> floor(700 * 10/2800) = 2 planks left in spent.
    const r = runLedgerCheck({
      ledger: { items: { plank: 700, machine_stand: 1, blockmaker_engine: 1 }, currants: 0 },
      budget: 0,
      writes: [
        { playerState: makeState({ metalmaker: 1 }, 0) },
      ],
    });
    assert.deepEqual(r[0].built, {
      'm:metalmaker|blockmaker_engine': 1,
      'm:metalmaker|machine_stand': 1,
      'm:metalmaker|metalmaker_mechanism': 1,
      'm:metalmaker|metalmaker_tooler': 1,
    });
    assert.equal(r[0].spent.plank, 2);
  });

  it('anti-double-dip: currant spend already consumed by forged items cannot also bank machine parts', () => {
    // Starts with 3100c, budget 0. Spends 3100c on forged apples (v=5 -> 620 apples = 3100c) AND forges a metalmaker.
    const r = runLedgerCheck({
      ledger: { items: {}, currants: 3100 },
      budget: 0,
      writes: [
        { playerState: makeState({ apple: 620, metalmaker: 1 }, 0) },
      ],
    });
    assert.deepEqual(r[0].built, {}, 'currants were already spent on apples, so nothing banks for metalmaker');
  });

  it('anti-double-dip: item losses banked into BUILT cannot also fund unrelated forged items', () => {
    // Loses blockmaker_engine (v=2250) into metalmaker AND forges 450 apples (2250c) with budget 0.
    const r = runLedgerCheck({
      ledger: { items: { blockmaker_engine: 1 }, currants: 0 },
      budget: 0,
      writes: [
        { playerState: makeState({ metalmaker: 1, apple: 450 }, 0) },
      ],
    });
    assert.deepEqual(r[0].built, { 'm:metalmaker|blockmaker_engine': 1 });
    assert.equal(r[0].clamped.items.apple, 450, 'banked engine cannot also pay for forged apples');
  });

  it('forged machine with 0 spend and 0 budget banks nothing', () => {
    const r = runLedgerCheck({
      ledger: { items: {}, currants: 0 },
      budget: 0,
      writes: [
        { playerState: makeState({ metalmaker: 1 }, 0) },
      ],
    });
    assert.deepEqual(r[0].built, {});
  });
});

describe('#1408 (1b): LedgerMath::builtCounts counts machines in cabinets, SDBs, Moving Boxes and dropped bags', { skip: skipPhp }, () => {
  it('counts machines across pack, home storage, cabinets, nested cabinet bags, SDBs, Moving Boxes and dropped bags', () => {
    const state = makeState({ metalmaker: 1 }, 0, {
      homes: {
        decor: {
          wallSegments: 7,
          storage: { blockmaker: 1 },
          placed: [
            { classTsid: 'furniture_cabinet', contents: [{ classTsid: 'metalmaker', count: 1 }, { classTsid: 'bag_generic', count: 1, contents: [{ classTsid: 'fuelmaker', count: 1 }] }] },
            { classTsid: 'furniture_sdb', display: { classTsid: 'woodworker', count: 2 } },
          ],
        },
        floors: { upper: [], links: [] },
      },
      'moving-box': {
        boxes: [
          { items: [{ classTsid: 'metalmaker', count: 1 }, { classTsid: 'bag_generic', count: 1, contents: [{ classTsid: 'blockmaker', count: 1 }] }], furniture: {} },
        ],
      },
    });
    const dropped = {
      streets: {
        POL_1: [
          { id: 'b1', classTsid: 'bag_generic', count: 1, contents: [{ classTsid: 'fuelmaker', count: 1 }] },
        ],
      },
    };
    const res = runPhp(`
      $entries = ['playerState' => json_encode($in['state']), 'droppedItems' => json_encode($in['dropped'])];
      echo json_encode(['held' => LedgerMath::heldMachines($entries), 'builtCounts' => LedgerMath::builtCounts($entries)['counts'], 'baseline' => LedgerMath::builtBaseline($entries, $entries)]);
    `, { state, dropped });
    assert.deepEqual(res.held, { blockmaker: 2, fuelmaker: 2, metalmaker: 3, woodworker: 2 });
    assert.equal(res.builtCounts['m:metalmaker'], 3);
    assert.equal(res.builtCounts['m:blockmaker'], 2);
    assert.equal(res.builtCounts['m:fuelmaker'], 2);
    assert.equal(res.builtCounts['m:woodworker'], 2);
    const mechRow = res.baseline.find(([k, ref]) => k === 'built' && ref === 'm:metalmaker|metalmaker_mechanism');
    assert.deepEqual(mechRow, ['built', 'm:metalmaker|metalmaker_mechanism', 3]);
  });

  it('moving a machine into a cabinet and back into the pack keeps builtCounts and BUILT intact', () => {
    const cabinetWith = {
      homes: {
        decor: {
          wallSegments: 7,
          storage: {},
          placed: [{ classTsid: 'furniture_cabinet', contents: [{ classTsid: 'metalmaker', count: 1 }] }],
        },
        floors: { upper: [], links: [] },
      },
    };
    const r = runLedgerCheck({
      ledger: { items: { machine_stand: 1, blockmaker_engine: 1, metalmaker_mechanism: 1, metalmaker_tooler: 1 }, currants: 0 },
      budget: 0,
      writes: [
        { playerState: makeState({ metalmaker: 1 }, 0) },
        { playerState: makeState({}, 0, cabinetWith) },
        { playerState: makeState({ metalmaker: 1 }, 0) },
      ],
    });
    assert.equal(r[0].builtn['m:metalmaker'], 1);
    assert.equal(r[1].builtn['m:metalmaker'], 1, 'stored in cabinet still counts as 1');
    assert.equal(r[2].builtn['m:metalmaker'], 1, 'taken back from cabinet still counts as 1');
    assert.equal(r[2].built['m:metalmaker|metalmaker_mechanism'], 1);
    assert.equal(r[2].built['m:metalmaker|metalmaker_tooler'], 1);
  });
});

describe('#1408 (2a & 2b): HomeMachines::backing and snapshotLegacy on MariaDB', { skip: skipDb }, () => {
  let r;
  before(() => {
    const phpScript = `
      define('ABSPATH', sys_get_temp_dir() . '/');
      define('MINN_ENGINE_DIR', $argv[1]);
      define('GRODDLE_REALTIME_SECRET', str_repeat('k', 48));
      require $argv[1] . '/src/Minn/Autoloader.php';
      Minn\\Autoloader::register();
      spl_autoload_register(static function (string $class) use ($argv): void {
        $prefix = 'Groddle\\\\Minn\\\\';
        if (str_starts_with($class, $prefix) && is_file($file = $argv[2] . '/src/' . substr($class, strlen($prefix)) . '.php')) {
          require $file;
        }
      });
      mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
      use Groddle\\Minn\\{Economy, HomeMachines, Ledger, LedgerMath, MultiplayerSave, ServiceCall};
      use Minn\\Auth\\Capabilities;
      use Minn\\Content\\{Reader, Site};
      use Minn\\Db;
      use Minn\\Extension\\Seams;
      use Minn\\Http\\{Method, Request};

      const PREFIX = 'wp_';
      $name = 'test_groddle_1408_' . bin2hex(random_bytes(4));
      $root = new mysqli($argv[3], $argv[4], $argv[5]);
      $root->set_charset('utf8mb4');
      $root->query("CREATE DATABASE \`{$name}\`");
      $out = ['db' => $name];
      try {
        $conn = new mysqli($argv[3], $argv[4], $argv[5], $name);
        $conn->set_charset('utf8mb4');
        $manifest = json_decode((string) file_get_contents($argv[2] . '/minn.json'), true);
        foreach ($manifest['tables'] as $t => $cols) {
          $conn->query('CREATE TABLE ' . PREFIX . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        }
        $conn->query('CREATE TABLE ' . PREFIX . "options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $conn->query('CREATE TABLE ' . PREFIX . 'usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $conn->query('CREATE TABLE ' . PREFIX . "users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        $db = new Db($conn, PREFIX);
        $site = new Site($db);
        $site->setOption('home', 'https://groddle.test');
        $now = time();
        $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
        $caps = Capabilities::fromDb($db);
        $seams = static fn (int $as, Request $req): Seams => new Seams($db, $site, $req, Reader::forUser($as, $caps, '', $as > 0 ? 'tok-' . $as : ''));
        $op = static fn (): string => 'hm-' . bin2hex(random_bytes(8));
        $act = static function (array $body) use ($seams): array {
          $json = (string) json_encode($body);
          $sig = ServiceCall::sign('POST', HomeMachines::ROUTE, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
          $req = new Request(Method::Post, HomeMachines::ROUTE, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
          $res = (new HomeMachines($seams(0, $req)))->act($req);
          return ['http' => $res->status] + json_decode($res->body, true);
        };
        $store = static function (int $u, array $state, ?array $dropped = null) use ($db, $now): void {
          $entries = ['playerState' => json_encode($state)];
          if ($dropped !== null) $entries['droppedItems'] = json_encode($dropped);
          $db->execute('REPLACE INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)',
            [$u, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => $entries]), gmdate('Y-m-d H:i:s', $now)]);
        };
        $baseState = static fn (array $inv, array $features = []): array => [
          'inventory' => (object) $inv,
          'player' => ['currants' => 0, 'imaginationUpgrades' => ['engineering_disassemble_machine']],
          'systems' => [
            'home' => ['owned' => true],
            'skills' => ['learned' => ['engineering_1', 'metalwork_1', 'fuelmaking_1']],
            'features' => $features + [
              'homes' => ['decor' => ['wallSegments' => 7, 'placed' => [], 'storage' => (object) []], 'floors' => ['upper' => [], 'links' => []]],
            ],
          ],
        ];
        $apart = static function (int $u, string $id) use ($act, $op): array {
          $got = [];
          foreach ([['disassemble_full', ['force' => true]], ['disassemble', []], ['pickup', []]] as [$v, $more]) {
            $res = $act(['op' => $op(), 'owner' => $u, 'actor' => $u, 'place' => 'street', 'verb' => $v, 'id' => $id] + $more);
            foreach ($res['receipt']['got']['items'] ?? [] as $it) {
              $got[$it['c']] = ($got[$it['c']] ?? 0) + $it['n'];
            }
          }
          ksort($got);
          return $got;
        };

        $mparts = ['machine_stand' => 1, 'blockmaker_engine' => 1, 'metalmaker_mechanism' => 1, 'metalmaker_tooler' => 1];

        // 2a: Player 7 holds 1 metalmaker in pack AND 4 parts in stored save + ledger; builds 2nd metalmaker and places before save flush.
        $u1 = 7;
        $store($u1, $baseState(['metalmaker' => 1] + $mparts));
        Ledger::atomically($db, fn () => $ledger->lock($u1, $now));
        $db->execute('UPDATE ' . $db->table(Ledger::TABLE) . ' SET budget = 0, budget_at = ? WHERE user_id = ?', [$now + 3600, $u1]);
        $p1 = $act(['op' => $op(), 'owner' => $u1, 'actor' => $u1, 'place' => 'street', 'verb' => 'place', 'class' => 'metalmaker', 'rx' => 300, 'fuel' => 50]);
        $out['p1LedgerAfterPlace'] = (object) $ledger->peek($u1)['items'];
        // Placing another copy right away when ledger is now empty must be unbacked (no dupe!).
        $p1Dup = $act(['op' => $op(), 'owner' => $u1, 'actor' => $u1, 'place' => 'street', 'verb' => 'place', 'class' => 'metalmaker', 'rx' => 700, 'fuel' => 50]);
        $out['p1Apart'] = (object) $apart($u1, $p1['machine']['id']);
        $out['p1DupApart'] = (object) $apart($u1, $p1Dup['machine']['id']);
        $out['p1LedgerAfterApart'] = (object) $ledger->peek($u1)['items'];

        // 2a (placedSame >= held): Player 8 has 1 metalmaker in stored save (backed by BUILT), places 1st, then has parts in ledger (no parts in stored save) and places 2nd.
        $u2 = 8;
        $store($u2, $baseState(['metalmaker' => 1]));
        Ledger::atomically($db, fn () => $ledger->lock($u2, $now));
        $ct = $db->table(Ledger::CREDITED);
        $it = $db->table(Ledger::ITEMS);
        foreach ($mparts as $c => $n) {
          $db->execute("INSERT INTO {$ct} (user_id, kind, ref, n, at) VALUES (?, 'built', ?, ?, ?)", [$u2, 'm:metalmaker|' . $c, $n, gmdate('Y-m-d H:i:s', $now)]);
          $db->execute("REPLACE INTO {$it} (user_id, class_tsid, count) VALUES (?, ?, ?)", [$u2, $c, $n]);
        }
        $p2a = $act(['op' => $op(), 'owner' => $u2, 'actor' => $u2, 'place' => 'street', 'verb' => 'place', 'class' => 'metalmaker', 'rx' => 300, 'fuel' => 50]);
        $p2b = $act(['op' => $op(), 'owner' => $u2, 'actor' => $u2, 'place' => 'street', 'verb' => 'place', 'class' => 'metalmaker', 'rx' => 700, 'fuel' => 50]);
        $out['p2bLedgerAfterPlace'] = (object) $ledger->peek($u2)['items'];
        $out['p2aApart'] = (object) $apart($u2, $p2a['machine']['id']);
        $out['p2bApart'] = (object) $apart($u2, $p2b['machine']['id']);

        // 2b: Player 9 has legacy machines stored in cabinet, SDB, Moving Box, and dropped bag (0 in pack).
        $u3 = 9;
        $store($u3, $baseState([], [
          'homes' => [
            'decor' => [
              'wallSegments' => 7,
              'storage' => (object) [],
              'placed' => [
                ['classTsid' => 'furniture_cabinet', 'contents' => [['classTsid' => 'metalmaker', 'count' => 1]]],
                ['classTsid' => 'furniture_sdb', 'display' => ['classTsid' => 'metalmaker', 'count' => 1]],
              ],
            ],
            'floors' => ['upper' => [], 'links' => []],
          ],
          'moving-box' => ['boxes' => [['items' => [['classTsid' => 'fuelmaker', 'count' => 1]], 'furniture' => (object) []]]],
        ]), [
          'streets' => ['POL_9' => [['id' => 'bag1', 'classTsid' => 'bag_generic', 'count' => 1, 'contents' => [['classTsid' => 'fuelmaker', 'count' => 1]]]]],
        ]);
        Ledger::atomically($db, fn () => $ledger->lock($u3, $now));
        $db->execute('UPDATE ' . $db->table(Ledger::TABLE) . ' SET budget = 0, budget_at = ? WHERE user_id = ?', [$now + 3600, $u3]);
        $out['snapshot'] = HomeMachines::snapshotLegacy($db);
        $out['legacy9'] = (object) array_column($db->rows("SELECT ref, n FROM {$ct} WHERE user_id = ? AND kind = ? ORDER BY ref", [$u3, HomeMachines::LEGACY]), 'n', 'ref');
        // Place one metalmaker taken out of cabinet before save flush: legacyOnce fires and disassembly returns all 4 parts!
        $p3 = $act(['op' => $op(), 'owner' => $u3, 'actor' => $u3, 'place' => 'street', 'verb' => 'place', 'class' => 'metalmaker', 'rx' => 300, 'fuel' => 50]);
        $out['p3Apart'] = (object) $apart($u3, $p3['machine']['id']);

        // N3 (#1408): Pick up a placed machine whole (status = 'taken') -> save BEFORE HomeMachines::mine() ->
        // verify 0 earning budget is drained and BUILT is banked ONCE (not 2), even after HomeMachines::mine() runs!
        $u4 = 10;
        $store($u4, $baseState(['metalmaker' => 1]));
        Ledger::atomically($db, fn () => $ledger->lock($u4, $now));
        $db->execute('UPDATE ' . $db->table(Ledger::TABLE) . ' SET budget = 10000, budget_at = ? WHERE user_id = ?', [$now, $u4]);
        foreach ($mparts as $c => $n) {
          $db->execute("INSERT INTO {$ct} (user_id, kind, ref, n, at) VALUES (?, 'built', ?, ?, ?)", [$u4, 'm:metalmaker|' . $c, $n, gmdate('Y-m-d H:i:s', $now)]);
        }
        $db->execute("INSERT INTO {$ct} (user_id, kind, ref, n, at) VALUES (?, 'builtn', 'base', 1, ?), (?, 'builtn', 'm:metalmaker', 1, ?), (?, 'builtn', 'house', 7, ?), (?, 'builtn', 'floors', 1, ?)",
          [$u4, gmdate('Y-m-d H:i:s', $now), $u4, gmdate('Y-m-d H:i:s', $now), $u4, gmdate('Y-m-d H:i:s', $now), $u4, gmdate('Y-m-d H:i:s', $now)]);
        $db->execute("INSERT INTO {$ct} (user_id, kind, ref, n, at) VALUES (?, 'base', 'base', 1, ?), (?, 'mark', 'base', 1, ?), (?, 'mark', 'base905', 1, ?), (?, 'level', 'level', 1, ?)",
          [$u4, gmdate('Y-m-d H:i:s', $now), $u4, gmdate('Y-m-d H:i:s', $now), $u4, gmdate('Y-m-d H:i:s', $now), $u4, gmdate('Y-m-d H:i:s', $now)]);
        // 1. Place the backed metalmaker on the home street (consumes BUILT -> 0) and flush save without it.
        $p4 = $act(['op' => $op(), 'owner' => $u4, 'actor' => $u4, 'place' => 'street', 'verb' => 'place', 'class' => 'metalmaker', 'rx' => 300, 'fuel' => 50]);
        $afterPlaceState = $baseState([], ['home-machines' => ['placed' => [$p4['machine']['id']], 'taken' => []]]);
        Ledger::atomically($db, fn () => $ledger->write($u4, ['playerState' => json_encode($afterPlaceState)], $now + 1));
        $store($u4, $afterPlaceState);
        // 2. Pick it up whole (sets groddle_home_machines.status = 'taken').
        $takeOp = $op();
        $t4 = $act(['op' => $takeOp, 'owner' => $u4, 'actor' => $u4, 'place' => 'street', 'verb' => 'take', 'id' => $p4['machine']['id']]);
        // 3. Client adds machine to inventory + takeOp to slice.taken and saves BEFORE HomeMachines::mine()!
        $afterTakeState = $baseState(['metalmaker' => 1], ['home-machines' => ['placed' => [], 'taken' => [$takeOp]]]);
        $budgetBeforeSave = (float) $ledger->peek($u4)['budget'];
        $w4 = Ledger::atomically($db, fn () => $ledger->write($u4, ['playerState' => json_encode($afterTakeState)], $now + 2));
        $store($u4, $afterTakeState);
        $budgetAfterSave = (float) $ledger->peek($u4)['budget'];
        $builtAfterSave = array_column($db->rows("SELECT ref, n FROM {$ct} WHERE user_id = ? AND kind = 'built' ORDER BY ref", [$u4]), 'n', 'ref');
        // 4. Now HomeMachines::mine() runs as it normally does on the next sync.
        $mineReq = new Request(Method::Get, HomeMachines::ROUTE, [], [], [], '', true, 'groddle.test');
        $mineRes = (new HomeMachines($seams($u4, $mineReq)))->mine($mineReq);
        $builtAfterMine = array_column($db->rows("SELECT ref, n FROM {$ct} WHERE user_id = ? AND kind = 'built' ORDER BY ref", [$u4]), 'n', 'ref');
        // 5. Finally, player disassembles the picked-up metalmaker in pack: all 4 parts return with 0 budget drained!
        $afterDisState = $baseState($mparts, ['home-machines' => ['placed' => [], 'taken' => [$takeOp]]]);
        $w4Dis = Ledger::atomically($db, fn () => $ledger->write($u4, ['playerState' => json_encode($afterDisState)], $now + 3));
        $out['n3'] = [
          'takeStatus' => $t4['status'],
          'budgetBefore' => $budgetBeforeSave,
          'budgetAfter' => $budgetAfterSave,
          'clampedAfterSave' => $w4['clamped'],
          'builtAfterSave' => $builtAfterSave,
          'mineHttp' => $mineRes->status,
          'mineBody' => json_decode($mineRes->body, true),
          'builtAfterMine' => $builtAfterMine,
          'disClamped' => $w4Dis['clamped'],
          'disLedger' => (object) $ledger->peek($u4)['items'],
          'budgetAfterDis' => (float) $ledger->peek($u4)['budget'],
        ];

        // N3 edge case: Pick up an UNBACKED machine whole -> save BEFORE mine() -> 0 budget drained & BUILT stays 0!
        $u5 = 11;
        $store($u5, $baseState([]));
        Ledger::atomically($db, fn () => $ledger->lock($u5, $now));
        $db->execute('UPDATE ' . $db->table(Ledger::TABLE) . ' SET budget = 10000, budget_at = ? WHERE user_id = ?', [$now, $u5]);
        $db->execute("INSERT INTO {$ct} (user_id, kind, ref, n, at) VALUES (?, 'builtn', 'base', 1, ?), (?, 'builtn', 'house', 7, ?), (?, 'builtn', 'floors', 1, ?), (?, 'base', 'base', 1, ?), (?, 'mark', 'base', 1, ?), (?, 'mark', 'base905', 1, ?), (?, 'level', 'level', 1, ?)",
          [$u5, gmdate('Y-m-d H:i:s', $now), $u5, gmdate('Y-m-d H:i:s', $now), $u5, gmdate('Y-m-d H:i:s', $now), $u5, gmdate('Y-m-d H:i:s', $now), $u5, gmdate('Y-m-d H:i:s', $now), $u5, gmdate('Y-m-d H:i:s', $now), $u5, gmdate('Y-m-d H:i:s', $now)]);
        $p5 = $act(['op' => $op(), 'owner' => $u5, 'actor' => $u5, 'place' => 'street', 'verb' => 'place', 'class' => 'metalmaker', 'rx' => 300, 'fuel' => 50]);
        $takeOp5 = $op();
        $act(['op' => $takeOp5, 'owner' => $u5, 'actor' => $u5, 'place' => 'street', 'verb' => 'take', 'id' => $p5['machine']['id']]);
        $afterTake5 = $baseState(['metalmaker' => 1], ['home-machines' => ['placed' => [], 'taken' => [$takeOp5]]]);
        Ledger::atomically($db, fn () => $ledger->write($u5, ['playerState' => json_encode($afterTake5)], $now + 2));
        $out['n3Unbacked'] = [
          'budgetAfter' => (float) $ledger->peek($u5)['budget'],
          'built' => (object) array_column($db->rows("SELECT ref, n FROM {$ct} WHERE user_id = ? AND kind = 'built' ORDER BY ref", [$u5]), 'n', 'ref'),
        ];
      } catch (Throwable $e) {
        $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
      } finally {
        $root->query("DROP DATABASE IF EXISTS \`{$name}\`");
        $out['dropped'] = $root->query("SHOW DATABASES LIKE '{$name}'")->num_rows === 0;
      }
      echo json_encode($out);
    `;
    r = JSON.parse(String(execFileSync(PHP, ['-r', phpScript, engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 })));
  });

  const mset = { blockmaker_engine: 1, machine_stand: 1, metalmaker_mechanism: 1, metalmaker_tooler: 1 };

  it('ran cleanly on throwaway database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('2a: placing a freshly-built machine while holding another copy in pack draws parts from ledger once, never dupes', () => {
    assert.deepEqual(r.p1LedgerAfterPlace, {});
    assert.deepEqual(r.p1Apart, mset);
    assert.deepEqual(r.p1DupApart, {});
    assert.deepEqual(r.p1LedgerAfterApart, mset);
  });

  it('2a: placing a 2nd freshly-built machine after 1st stored copy is already placed draws from ledger', () => {
    assert.deepEqual(r.p2bLedgerAfterPlace, {});
    assert.deepEqual(r.p2aApart, mset);
    assert.deepEqual(r.p2bApart, mset);
  });

  it('2b: snapshotLegacy counts machines in cabinets, SDBs, Moving Boxes and dropped bags, and legacyOnce backs them', () => {
    assert.deepEqual(r.legacy9, { '*': 0, fuelmaker: 2, metalmaker: 2 });
    assert.deepEqual(r.p3Apart, mset);
  });

  it('N3 (#1408): picking up a placed machine whole and saving before HomeMachines::mine drains 0 budget and banks BUILT exactly once', () => {
    const n3 = r.n3;
    const expectedBuilt = {
      'm:metalmaker|blockmaker_engine': 1,
      'm:metalmaker|machine_stand': 1,
      'm:metalmaker|metalmaker_mechanism': 1,
      'm:metalmaker|metalmaker_tooler': 1,
    };
    assert.equal(n3.takeStatus, 'settled');
    assert.equal(n3.budgetBefore, 10000);
    assert.equal(n3.budgetAfter, 10000, '0 earning budget drained when saving picked-up machine before mine()');
    assert.deepEqual(n3.builtAfterSave, expectedBuilt, 'BUILT banked exactly once on save');
    assert.equal(n3.mineHttp, 200);
    assert.deepEqual(n3.mineBody.taken, [], 'taken row already settled and deleted');
    assert.deepEqual(n3.builtAfterMine, expectedBuilt, 'HomeMachines::mine() does NOT double-bank BUILT to 2');
    assert.deepEqual(n3.disClamped, { items: [], currants: 0 });
    assert.deepEqual(n3.disLedger, mset, 'disassembling in pack returns all 4 parts');
    assert.equal(n3.budgetAfterDis, 10000, 'disassembly spends 0 budget');
  });

  it('N3 (#1408): picking up an unbacked machine whole and saving drains 0 budget and keeps BUILT at 0', () => {
    assert.equal(r.n3Unbacked.budgetAfter, 10000);
    assert.deepEqual(r.n3Unbacked.built, {});
  });
});

describe('#1408 (3a & 3b): home-machines-feature disassembly feedback and Magic Rock overflow notice', () => {
  const ID = 'hm-0000000000001408';
  const OWNER = 12;
  const saved = {};
  let engine;
  let handlers;
  let sent;
  let toasts;
  let activities;
  let rockState;
  let flushes;
  let row;
  const wait = (ms = 5) => new Promise((res) => setTimeout(res, ms));

  before(() => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'groddleHomeMachines', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    row = { id: ID, class: 'metalmaker', place: 'house', rx: 400, fuel: 50, step: 4, loose: true };
    globalThis.fetch = (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const body = path.startsWith(`homes/${OWNER}/machines`)
        ? { now: Date.now(), name: 'Yen', mayTake: true, machines: [row] }
        : path.startsWith('machine-rooms/')
          ? { now: Date.now(), machines: [] }
          : { placed: [], taken: [] };
      return Promise.resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => body });
    };
  });

  after(() => {
    homeMachinesFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  async function bootOnline(initialRow, inv = {}, upgrades = [], streetTsid = `MPH_${OWNER}_IN`) {
    row = { ...initialRow };
    handlers = {};
    sent = [];
    toasts = [];
    activities = [];
    rockState = {};
    flushes = 0;
    const seenOps = new Set();
    const client = {
      state: 'online',
      me: { id: OWNER, name: 'Yen' },
      on(kind, fn) { handlers[kind] = fn; return () => {}; },
      send(kind, payload) { sent.push({ kind, ...payload }); return true; },
    };
    const saveStore = {
      flush() { flushes += 1; return Promise.resolve(); },
    };
    engine = {
      mode: 'multiplayer', started: true, PIXI: { Sprite: Display, Graphics: Display },
      entityLayer: new Display(), streetTsid, platforms: [],
      player: { x: 400, y: 0 },
      inv: { ...inv }, toolState: createToolConditionState(), questState: createQuestState(),
      pc: { energy: 500, level: 20, imaginationUpgrades: upgrades },
      learnedSkills: ['engineering_1', 'metalwork_1'],
      query(hook, arg) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'saveStore') return saveStore;
        if (hook === 'packLayout') return { rock: { ...rockState } };
        if (hook === 'ledgerReceipt') {
          if (seenOps.has(arg)) return false;
          seenOps.add(arg);
          return true;
        }
        return null;
      },
      param: () => null, transientInstance: () => false, acting: () => false,
      homeContext: () => ({ inHome: true, owned: true }),
      setData() {},
      toast(msg, ms) { toasts.push({ msg, ms }); },
      save() {}, refreshPack() {},
      pushActivity(msg) { activities.push(msg); },
      updateHud() {}, playSound() {},
      register: (t) => t, unregister() {}, achievement() {},
    };
    homeMachinesFeature._reset();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    await wait();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    return globalThis.groddleHomeMachines;
  }

  it('3a: never claims "You picked up a ..." when server returns no receipt or empty receipt.got.items', async () => {
    const s = await bootOnline({ id: ID, class: 'metalmaker', place: 'house', rx: 400, fuel: 50, step: 3, loose: true });
    assert.equal(s.act(0, 'machine_part_pickup'), true);
    const ask1 = sent.at(-1);
    // Unbacked loose part: server returns settled with NO receipt.
    handlers['msg:home_machine_done']({
      req: ask1.req, status: 'settled', verb: 'pickup', owner: OWNER, now: Date.now(),
      machine: { id: ID, class: 'metalmaker', place: 'house', rx: 400, fuel: 50, step: 2, loose: false },
    });
    assert.equal(countItem(engine.inv, 'metalmaker_tooler'), 0);
    assert.deepEqual(toasts, [], 'no false "You picked up" toast when server gave no receipt');
    assert.deepEqual(activities, [], 'no false "You picked up" activity line when server gave no receipt');

    // Unbacked folded stand: server returns receipt with EMPTY got.items.
    const s2 = await bootOnline({ id: ID, class: 'machine_stand', place: 'house', rx: 400, fuel: 0, step: 0, loose: false });
    assert.equal(s2.act(0, 'machine_part_pickup'), true);
    const ask2 = sent.at(-1);
    handlers['msg:home_machine_done']({
      req: ask2.req, status: 'settled', verb: 'pickup', owner: OWNER, now: Date.now(),
      machine: null, gone: ID,
      receipt: { op: 'hm-00000000000000a1', got: { items: [], currants: 0 } },
    });
    assert.equal(countItem(engine.inv, 'machine_stand'), 0);
    assert.deepEqual(toasts, [], 'no false "You picked up" toast when receipt.got.items is empty');
    assert.deepEqual(activities, [], 'no false "You picked up" activity line when receipt.got.items is empty');
  });

  it('3a: announces the part normally when the server receipt grants it into a pack with space', async () => {
    const s = await bootOnline({ id: ID, class: 'metalmaker', place: 'house', rx: 400, fuel: 50, step: 3, loose: true });
    assert.equal(s.act(0, 'machine_part_pickup'), true);
    const ask = sent.at(-1);
    handlers['msg:home_machine_done']({
      req: ask.req, status: 'settled', verb: 'pickup', owner: OWNER, now: Date.now(),
      machine: { id: ID, class: 'metalmaker', place: 'house', rx: 400, fuel: 50, step: 2, loose: false },
      receipt: { op: 'hm-00000000000000a2', got: { items: [{ c: 'metalmaker_tooler', n: 1 }], currants: 0 } },
    });
    assert.equal(countItem(engine.inv, 'metalmaker_tooler'), 1);
    assert.equal(toasts.at(-1)?.msg, 'You picked up a Metal Machine Tooler');
    assert.equal(activities.at(-1), 'You picked up a Metal Machine Tooler');
  });

  it('3b: full-pack pickup shows a clear Magic Rock notice explaining parts will return when bag space is freed', async () => {
    const s = await bootOnline({ id: ID, class: 'metalmaker', place: 'house', rx: 400, fuel: 50, step: 3, loose: true });
    // Simulate bags-feature moving newly added metalmaker_tooler into bags.rock on refreshPack.
    engine.refreshPack = () => {
      if (countItem(engine.inv, 'metalmaker_tooler') > 0) rockState.metalmaker_tooler = 1;
    };
    assert.equal(s.act(0, 'machine_part_pickup'), true);
    const ask = sent.at(-1);
    handlers['msg:home_machine_done']({
      req: ask.req, status: 'settled', verb: 'pickup', owner: OWNER, now: Date.now(),
      machine: { id: ID, class: 'metalmaker', place: 'house', rx: 400, fuel: 50, step: 2, loose: false },
      receipt: { op: 'hm-00000000000000a3', got: { items: [{ c: 'metalmaker_tooler', n: 1 }], currants: 0 } },
    });
    assert.equal(countItem(engine.inv, 'metalmaker_tooler'), 1);
    assert.match(toasts.at(-1)?.msg || '', /Metal Machine Tooler.*Magic Rock.*free up bag space/i);
    assert.match(activities.at(-1) || '', /Metal Machine Tooler.*Magic Rock.*free up bag space/i);
  });

  it('3b: full/nearly-full pack disassemble_full announces the overflowed parts went to the Magic Rock', async () => {
    const s = await bootOnline(
      { id: ID, class: 'metalmaker', place: 'house', rx: 400, fuel: 50, step: 4, loose: false },
      {},
      ['engineering_disassemble_machine'],
    );
    // Simulate 1 free slot (blockmaker_engine fits in pack, mechanism + tooler overflow to Magic Rock).
    engine.refreshPack = () => {
      if (countItem(engine.inv, 'metalmaker_mechanism') > 0) rockState.metalmaker_mechanism = 1;
      if (countItem(engine.inv, 'metalmaker_tooler') > 0) rockState.metalmaker_tooler = 1;
    };
    assert.equal(s.act(0, 'machine_disassemble_full'), true);
    const ask = sent.at(-1);
    handlers['msg:home_machine_done']({
      req: ask.req, status: 'settled', verb: 'disassemble_full', owner: OWNER, now: Date.now(),
      machine: { id: ID, class: 'machine_stand', place: 'house', rx: 400, fuel: 0, step: 1, loose: false },
      receipt: {
        op: 'hm-00000000000000a4',
        got: {
          items: [
            { c: 'metalmaker_mechanism', n: 1 },
            { c: 'metalmaker_tooler', n: 1 },
            { c: 'blockmaker_engine', n: 1 },
          ],
          currants: 0,
        },
      },
    });
    assert.ok(activities.includes('You took the Metal Machine apart.'));
    assert.match(toasts.at(-1)?.msg || '', /Metal Machine Mechanism and Metal Machine Tooler.*Magic Rock.*free up bag space/i);
  });

  it('placeFromPack flushes saveStore before sending place online so freshly-built machines bank first', async () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'public', 'js', 'features', 'home-machines-feature.js'), 'utf8');
    const placeBlock = src.slice(src.indexOf('function placeFromPack('), src.indexOf('function canSlide('));
    assert.match(placeBlock, /const f = saveStore\?\.flush\?\.\(\);[\s\S]*if \(f\?\.then\) \{[\s\S]*f\.then\(go, go\);/);
    const s = await bootOnline(
      { id: ID, class: 'metalmaker', place: 'mr:besara', rx: 400, fuel: 50, step: 4, loose: false },
      { metalmaker: 1 },
      [],
      'GA9MU59GB792T80',
    );
    engine.player.x = s.home.x0 + 450;
    engine.player.y = 620; // on the room's floor (W312: from far over it the spacing rule did not count; the Forest room is full)
    assert.equal(s.place('metalmaker'), true);
    await wait();
    assert.equal(sent.at(-1)?.verb, 'place');
    assert.equal(sent.at(-1)?.class, 'metalmaker');
  });
});
