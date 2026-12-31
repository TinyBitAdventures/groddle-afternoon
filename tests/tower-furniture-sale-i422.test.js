/**
 * I422 (locations/tower.js is_home): selling placed furniture from any built floor of your Tower.
 *
 * Covers:
 * - Pure Tower sale UID encoding/decoding (js/home-street-mp.js saleSiteUid / salePlaceOf) matching
 *   PHP LedgerFurniture::TOWER_UID_BASE and Go homes_street.go.
 * - PHP LedgerFurniture::place, streetOf, placed (house ground floor, built Tower floor, unbuilt Tower,
 *   out-of-range floor) and LedgerFurniture::catchUp (removes sold item from exact Tower floor only,
 *   clears rider `on`, leaves house ground floor and other Tower floors untouched) without requiring DB.
 * - Full real MariaDB end-to-end test via fixtures/furniture-sales/tower-sales.php (when MariaDB + Minn
 *   Engine are available): setting/editing/clearing price on a Tower floor, visitor buying on that exact
 *   floor, catchUp, pile collection, and refusals (wrong floor, house vs tower, no street, self-buy, stale
 *   price, non-empty SDB at list time and after fill, unsellable door, unbuilt floor, double-buy).
 * - Client home-street-mp-feature.js, neighbours-mp-feature.js, and homes-feature.js wiring & session behavior.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/tower-furniture-sale-i422.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import {
  TOWER_SALE_FLOORS,
  TOWER_SALE_UID_BASE,
  normalizeListings,
  salePlaceOf,
  saleSiteUid,
  saleVerbs,
} from '../public/js/home-street-mp.js?v=68210889';
import { HAS_PHP, PHP } from './php.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const hasPhpMysqli = HAS_PHP && spawnSync(PHP, ['-r', 'exit(function_exists("mysqli_report") ? 0 : 1);']).status === 0;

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
const reachable = db && hasPhpMysqli && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipWithoutSite
  || (!hasPhpMysqli && 'no php with mysqli')
  || (!existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('I422: Tower furniture sale UID encoding (js/home-street-mp.js)', () => {
  it('encodes house ground floor as id and Tower floor f as TOWER_SALE_UID_BASE * (f + 1) + id', () => {
    assert.equal(TOWER_SALE_UID_BASE, 1000000);
    assert.equal(TOWER_SALE_FLOORS, 9);
    assert.equal(saleSiteUid(4), 4);
    assert.equal(saleSiteUid(4, null), 4);
    assert.equal(saleSiteUid(4, 0), 1000004);
    assert.equal(saleSiteUid(4, 2), 3000004);
    assert.equal(saleSiteUid(4, 8), 9000004);
    assert.equal(saleSiteUid(4, 9), 0, 'floor 9 is past MAX_FLOORS');
    assert.equal(saleSiteUid(4, -1), 0);
    assert.equal(saleSiteUid(0, 0), 0);
    assert.equal(saleSiteUid(1000000, 0), 0);
  });

  it('decodes house and Tower sale UIDs cleanly and rejects invalid values', () => {
    assert.deepEqual(salePlaceOf(4), { tower: null, id: 4 });
    assert.deepEqual(salePlaceOf(1000004), { tower: 0, id: 4 });
    assert.deepEqual(salePlaceOf(3000004), { tower: 2, id: 4 });
    assert.deepEqual(salePlaceOf(9000004), { tower: 8, id: 4 });
    assert.deepEqual(salePlaceOf(1000000), { tower: null, id: 0 });
    assert.deepEqual(salePlaceOf(10000001), { tower: null, id: 0 });
    assert.deepEqual(salePlaceOf(0), { tower: null, id: 0 });
    assert.deepEqual(salePlaceOf(-5), { tower: null, id: 0 });
  });

  it('normalizeListings keeps house and Tower floor listings distinct for the same local piece id', () => {
    const listed = normalizeListings([
      { op: 'furn-0000000000000001', uid: 4, class: 'furniture_chair', price: 100 },
      { op: 'furn-0000000000000002', uid: 1000004, class: 'furniture_chair', price: 250 },
      { op: 'furn-0000000000000003', uid: 3000004, class: 'furniture_table', price: 750 },
    ]);
    assert.equal(listed.size, 3);
    assert.equal(listed.get(4)?.price, 100);
    assert.equal(listed.get(1000004)?.price, 250);
    assert.equal(listed.get(3000004)?.price, 750);
  });

  it('saleVerbs gives owner set/edit/clear verbs and visitor buy verb, disabling non-empty storage', () => {
    assert.deepEqual(saleVerbs({ owner: true, listing: null, full: false }).map((v) => [v.id, v.enabled]), [['furn_set_price', true]]);
    assert.deepEqual(saleVerbs({ owner: true, listing: null, full: true }).map((v) => [v.id, v.enabled]), [['furn_set_price', false]]);
    assert.deepEqual(saleVerbs({ owner: true, listing: { price: 500 }, full: false }).map((v) => v.id), ['furn_edit_price', 'furn_dont_sell']);
    assert.deepEqual(saleVerbs({ owner: false, listing: { price: 500 } }).map((v) => v.id), ['furn_buy']);
    assert.deepEqual(saleVerbs({ owner: false, listing: null }), []);
  });
});

describe('I422: PHP LedgerFurniture pure helpers and catchUp (no DB required)', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
  const runPhp = (body) => {
    const code = `
      namespace Minn {
        class Db {
          public array $saleRow = [];
          public function table(string $t): string { return 'wp_' . $t; }
          public function row(string $sql, array $params = []): ?array { return $this->saleRow ?: null; }
        }
      }
      namespace {
        foreach (['Economy', 'LedgerMath', 'LedgerFurniture'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
        use Groddle\\Minn\\LedgerFurniture;
        ${body}
      }`;
    return JSON.parse(String(execFileSync(PHP, ['-r', code])));
  };

  it('place(), towerUid(), and streetOf() match canonical HOUSE_<owner> and TOWER_<owner>_<floor> keys', () => {
    const got = runPhp(`
      echo json_encode([
        'base' => LedgerFurniture::TOWER_UID_BASE,
        'floors' => LedgerFurniture::TOWER_FLOORS,
        'housePlace' => LedgerFurniture::place(4),
        'tower0Place' => LedgerFurniture::place(LedgerFurniture::towerUid(0, 4)),
        'tower2Place' => LedgerFurniture::place(LedgerFurniture::towerUid(2, 4)),
        'tower8Place' => LedgerFurniture::place(LedgerFurniture::towerUid(8, 4)),
        'badFloor9' => LedgerFurniture::place(10000004),
        'badZeroId' => LedgerFurniture::place(1000000),
        'houseStreet' => LedgerFurniture::streetOf(7, 4),
        'tower2Street' => LedgerFurniture::streetOf(7, 3000004),
        'badStreet' => LedgerFurniture::streetOf(7, 10000004),
      ]);
    `);
    assert.equal(got.base, 1000000);
    assert.equal(got.floors, 9);
    assert.deepEqual(got.housePlace, { tower: null, id: 4 });
    assert.deepEqual(got.tower0Place, { tower: 0, id: 4 });
    assert.deepEqual(got.tower2Place, { tower: 2, id: 4 });
    assert.deepEqual(got.tower8Place, { tower: 8, id: 4 });
    assert.equal(got.badFloor9, null);
    assert.equal(got.badZeroId, null);
    assert.equal(got.houseStreet, 'HOUSE_7');
    assert.equal(got.tower2Street, 'TOWER_7_2');
    assert.equal(got.badStreet, null);
  });

  it('placed() finds pieces on built Tower floors and refuses unbuilt Towers or unbuilt floors', () => {
    const got = runPhp(`
      $built = json_decode(json_encode([
        'systems' => ['features' => [
          'home-tower' => ['built' => true, 'floors' => 3],
          'homes' => [
            'decor' => ['placed' => [['id' => 4, 'classTsid' => 'furniture_chair']]],
            'towerDecor' => [
              ['placed' => [['id' => 4, 'classTsid' => 'furniture_bed']]],
              ['placed' => []],
              ['placed' => [['id' => 4, 'classTsid' => 'furniture_table']]],
              ['placed' => [['id' => 4, 'classTsid' => 'furniture_sofa']]],
            ],
          ],
        ]],
      ]));
      $unbuilt = json_decode(json_encode([
        'systems' => ['features' => [
          'home-tower' => ['built' => false, 'floors' => 2],
          'homes' => [
            'towerDecor' => [['placed' => [['id' => 4, 'classTsid' => 'furniture_bed']]]],
          ],
        ]],
      ]));
      echo json_encode([
        'house' => LedgerFurniture::placed($built, 4)?->classTsid,
        'tower0' => LedgerFurniture::placed($built, 1000004)?->classTsid,
        'tower2' => LedgerFurniture::placed($built, 3000004)?->classTsid,
        'tower3Unbuilt' => LedgerFurniture::placed($built, 4000004)?->classTsid,
        'unbuiltTower' => LedgerFurniture::placed($unbuilt, 1000004)?->classTsid,
      ]);
    `);
    assert.equal(got.house, 'furniture_chair');
    assert.equal(got.tower0, 'furniture_bed');
    assert.equal(got.tower2, 'furniture_table');
    assert.equal(got.tower3Unbuilt, null);
    assert.equal(got.unbuiltTower, null);
  });

  it('catchUp() removes sold piece ONLY from the exact Tower floor and clears riders on that floor', () => {
    const got = runPhp(`
      $db = new \\Minn\\Db();
      $db->saleRow = ['uid' => 3000004, 'class_tsid' => 'furniture_table'];
      $state = [
        'inventory' => (object) [],
        'systems' => ['features' => [
          'home-tower' => ['built' => true, 'floors' => 3],
          'homes' => [
            'decor' => ['placed' => [
              ['id' => 4, 'classTsid' => 'furniture_table'],
              ['id' => 9, 'classTsid' => 'furniture_tablelamp', 'on' => 4],
            ]],
            'towerDecor' => [
              ['placed' => [
                ['id' => 4, 'classTsid' => 'furniture_table'],
                ['id' => 5, 'classTsid' => 'furniture_tablelamp', 'on' => 4],
              ]],
              ['placed' => []],
              ['placed' => [
                ['id' => 4, 'classTsid' => 'furniture_table'],
                ['id' => 5, 'classTsid' => 'furniture_tablelamp', 'on' => 4],
              ]],
            ],
          ],
        ]],
      ];
      $entries = ['playerState' => json_encode($state)];
      $out = LedgerFurniture::catchUp($db, $entries, 7, [
        'trade' => 'furn-0123456789abcdef-o',
        'gave' => ['items' => ['furniture_table' => 1], 'currants' => 0],
        'got' => ['items' => [], 'currants' => 0],
      ]);
      $after = json_decode($out['playerState'], true);
      echo json_encode([
        'house' => $after['systems']['features']['homes']['decor']['placed'],
        'tower0' => $after['systems']['features']['homes']['towerDecor'][0]['placed'],
        'tower2' => $after['systems']['features']['homes']['towerDecor'][2]['placed'],
        'applied' => $after['systems']['features']['trade']['applied'],
      ]);
    `);
    assert.deepEqual(got.house.map((p) => p.id), [4, 9], 'ground floor untouched');
    assert.equal(got.house[1].on, 4, 'ground floor rider untouched');
    assert.deepEqual(got.tower0.map((p) => p.id), [4, 5], 'Tower floor 0 untouched');
    assert.equal(got.tower0[1].on, 4, 'Tower floor 0 rider untouched');
    assert.deepEqual(got.tower2, [{ id: 5, classTsid: 'furniture_tablelamp', on: null }], 'only Tower floor 2 piece 4 removed and its rider set down');
    assert.deepEqual(got.applied, ['furn-0123456789abcdef-o']);
  });
});

describe('I422: Client Tower furniture sales wiring (home-street-mp-feature, neighbours-mp-feature, homes-feature)', () => {
  it('neighbours-mp-feature notifies homeStreetVisit on Tower floors while keeping homeStorageVisit', () => {
    const src = read('public/js/features/neighbours-mp-feature.js');
    assert.match(src, /else if \(room === 'tower'\) engine\.query\?\.\('homeStorageVisit', \{ owner: visit\.owner, name: visit\.name, room, floor: visit\.floor, construction: visit\.construction, key: visit\.key, spots \}, engine\);/);
    assert.match(src, /if \(room === 'tower'\) engine\.query\?\.\('homeStreetVisit', \{ owner: visit\.owner, name: visit\.name, room, floor: visit\.floor, construction: visit\.construction, key: visit\.key, view: visit\.view, built, spots \}, engine\);/);
  });

  it('home-street-mp-feature enables owner & visitor sales, price tags, piles, and saleLock on built Tower floors', () => {
    const src = read('public/js/features/home-street-mp-feature.js');
    assert.match(src, /if \(scene\.room === 'interior' && !scene\.construction && Number\.isInteger\(scene\.tower\) && scene\.tower >= 0\) return 'tower';/);
    assert.match(src, /const siteUid = saleSiteUid\(row\.uid, tower\);/);
    assert.match(src, /if \(salePlaceOf\(pile\.uid\)\.tower !== tower\) continue;/);
    assert.match(src, /const place = salePlaceOf\(pile\.uid\);\s*const room = place\.tower != null \? st\?\.towerDecor\?\.\[place\.tower\] \|\| null : decor;/);
    assert.match(src, /if \(visit\.room === 'tower'\) \{\s*if \(visit\.construction\) return;\s*drawSales\(/);
    assert.match(src, /const siteUid = e\.siteUid \|\| e\.uid;\s*const answer = price > 0 \? await site\.price\(siteUid, price\) : await site\.dontSell\(siteUid\);/);
    assert.match(src, /const here = visit\?\.room === 'tower' \? place\.tower === visit\.floor : visit\?\.room === 'interior' && !visit\.floor && place\.tower === null;/);
  });

  it('homes-feature checks furnitureSaleLock on built Tower floors for pickup and style upgrades', () => {
    const src = read('public/js/features/homes-feature.js');
    const matches = src.match(/houseFloorHere\(\) === 0 \|\| \(inTower\(\) && !scene\?\.construction\) \? engine\.query\?\.\('furnitureSaleLock'/g) || [];
    assert.equal(matches.length, 4, 'upgradeButtons, styleHeld (Mass Change Style), runFurnitureAction pickup, and pieceStyleRow all lock Tower sales');
  });
});

describe('I422: Real MariaDB end-to-end Tower furniture sale flow (LedgerFurniture.php)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/furniture-sales/tower-sales.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran cleanly on a throwaway database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_tower_furn_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('refuses pricing non-empty containers, unsellable doors, and unbuilt Tower floors', () => {
    assert.equal(r.priceNonEmpty.http, 400);
    assert.equal(r.priceNonEmpty.code, 'groddle_sale_empty');
    assert.equal(r.priceDoor.http, 400);
    assert.equal(r.priceDoor.code, 'groddle_sale_cant');
    assert.equal(r.priceUnbuiltFloor.http, 404);
    assert.equal(r.priceUnbuiltFloor.code, 'groddle_sale_here');
  });

  it('prices and edits pieces on both house ground floor and Tower floor without colliding', () => {
    assert.equal(r.priceHouse.http, 200);
    assert.equal(r.priceTower.http, 200);
    assert.equal(r.priceTowerEdit.http, 200);
    assert.equal(r.priceTowerEmptySdb.http, 200);
    assert.deepEqual(r.listedUids, [4, 3000004, 3000007]);
  });

  it('refuses wrong floor, away buyer, self-buy, stale price, and filled container at buy time', () => {
    assert.deepEqual([r.buyWrongTowerFloor.http, r.buyWrongTowerFloor.why], [409, 'away']);
    assert.deepEqual([r.buyFromHouse.http, r.buyFromHouse.why], [409, 'away']);
    assert.deepEqual([r.buyNoStreet.http, r.buyNoStreet.why], [409, 'away']);
    assert.deepEqual([r.buyHouseFromTower.http, r.buyHouseFromTower.why], [409, 'away']);
    assert.deepEqual([r.buyStalePrice.http, r.buyStalePrice.why], [409, 'price']);
    assert.deepEqual([r.buySelf.http, r.buySelf.why], [409, 'own']);
    assert.deepEqual([r.buyFilledSdb.http, r.buyFilledSdb.why], [409, 'empty']);
  });

  it('settles atomically on exact Tower floor, prevents double-buy, catches up exact floor only, and pays out pile', () => {
    assert.equal(r.buyTowerOk.http, 200);
    assert.equal(r.buyTowerOk.status, 'settled');
    assert.equal(r.buyTowerOk.uid, 3000004);
    assert.equal(r.buyTowerOk.class, 'furniture_table');
    assert.equal(r.buyTowerOk.price, 750);
    assert.equal(r.buyTowerOk.x, 420);
    assert.deepEqual([r.buyTowerDoubleOther.http, r.buyTowerDoubleOther.why], [409, 'gone']);
    assert.equal(r.buyTowerRetrySame.status, 'settled');
    assert.equal(r.visitorAfter.currants, 4250);
    assert.equal(r.visitorAfter.items.furniture_table, 1);

    // catchUp touched ONLY Tower floor 2
    assert.equal(r.catchUpChanged, true);
    assert.deepEqual(r.catchUpHouseIds, [4]);
    assert.deepEqual(r.catchUpTower0Ids, [4]);
    assert.deepEqual(r.catchUpTower2Ids, [5, 6, 7, 8]);
    assert.equal(r.catchUpLampOn, null);
    assert.equal(r.catchUpApplied.length, 1);

    // Pile carries Tower uid & x, collects currants, and DELETE clears house listing
    assert.equal(r.piles.length, 1);
    assert.equal(r.piles[0].uid, 3000004);
    assert.equal(r.piles[0].x, 420);
    assert.equal(r.collect.status, 'collected');
    assert.equal(r.ownerCurrantsAfter, 750);
    assert.deepEqual(r.dontSellHouse, [3000007]);
  });
});
