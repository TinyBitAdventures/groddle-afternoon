/**
 * Find Sellers, Towers (Austin 2026-11-29: match Glitch's shops): a Storage Display Box on any floor of
 * a player's Tower sells to every visitor online, as Glitch's Tower was a public home location (GSJS
 * locations/tower.js is_public) where its SDB shops stood (blog 2012-09-04, 2012-11-01; ItemSaleUI.as
 * "at <owner>'s Tower"). The house keeps its own rules (knocks and keys). A piece's id is its room's
 * own, so a Tower box is keyed TOWER_BOX_UID_BASE x (floor + 1) + id at the site (LedgerBoxes::place)
 * and the realtime server (home_boxes.go boxStreet), which tests/find-sellers-site.test.js and the
 * server's TestSDBTowerFloorBoxSellsToEveryVisitorOnThatFloor cover. Here: the game's half.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOWER_BOX_UID_BASE, boxPlaceOf, boxSiteUid } from '../public/js/home-storage.js?v=2365e9e0';
import { homeStorageFeature } from '../public/js/features/home-storage-feature.js?v=677e7616';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('a Tower box\'s uid (js/home-storage.js)', () => {
  it('the house keeps the piece id; floor f is BASE x (f + 1) + id, and back', () => {
    assert.equal(TOWER_BOX_UID_BASE, 1000000);
    assert.equal(boxSiteUid(4), 4);
    assert.equal(boxSiteUid(4, 0), 1000004);
    assert.equal(boxSiteUid(4, 8), 9000004);
    assert.equal(boxSiteUid(4, 9), 0, 'nine floors at most (locations/tower.js MAX_FLOORS)');
    assert.equal(boxSiteUid(0, 1), 0);
    assert.deepEqual(boxPlaceOf(4), { tower: null, apartment: false, treehouse: false, id: 4 });
    assert.deepEqual(boxPlaceOf(3000005), { tower: 2, apartment: false, treehouse: false, id: 5 });
  });
  it('the site and the server read the same number', () => {
    const site = process.env.GRODDLE_SITE_DIR;
    assert.match(read('public/js/home-storage.js'), /export const TOWER_BOX_UID_BASE = 1000000;/);
    if (site) assert.match(readFileSync(`${site}/src/LedgerBoxes.php`, 'utf8'), /public const TOWER_UID_BASE = 1000000;/);
    const server = process.env.GRODDLE_SERVER_DIR;
    if (server) assert.match(readFileSync(`${server}/home_boxes.go`, 'utf8'), /const towerBoxUIDBase = 1000000/);
  });
});

describe('a visitor on a Tower floor sees its boxes at the site\'s price and buys by the Tower uid', () => {
  const data = {};
  const sent = [];
  let engine;
  before(async () => {
    globalThis.document ||= { baseURI: 'https://groddle.localhost/' };
    globalThis.fetch = async (url) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => (String(url).includes('/homes/7/street') ? { boxes: [{ uid: 3000004, class: 'plum', price: 5, stock: 3 }, { uid: 4, class: 'apple', price: 1, stock: 9 }] } : {}) });
    engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'MPH_7_T2',
      inv: {},
      pc: { currants: 100 },
      setData: (k, v) => { data[k] = v; },
      query: (q) => (q === 'realtimeClient' ? { state: 'online', on() {}, send: (t, f) => sent.push([t, f]) } : null),
      homeContext: () => ({ inHome: false }),
    };
    homeStorageFeature.restore(null, engine);
    // neighbours-mp-feature on a Tower floor: the floor's pieces (homes-feature towerFloorScene populate).
    homeStorageFeature.homeStorageVisit({ owner: 7, name: 'Ada', room: 'tower', floor: 2, key: false, spots: { roomX: 0, pieces: [{ item: { id: 4, classTsid: 'bag_furniture_sdb', x: 300, y: 300, display: { classTsid: 'plum', count: 3 } } }] } }, engine);
    await new Promise((r) => setTimeout(r, 20));
    homeStorageFeature.onTick(16, 0, engine);
  });

  it('is a visit there, and the box shows the Tower box\'s stock and price, not the house box with the same id', () => {
    assert.equal(data.hstWhere, 'visit:7');
    assert.equal(data.hstBoxes, '4:plum:3:5:1');
  });

  it('the construction floor and an upper house floor reach no boxes', () => {
    for (const info of [{ room: 'tower', floor: 3, construction: true }, { room: 'interior', floor: 1 }]) {
      homeStorageFeature.homeStorageVisit({ owner: 7, name: 'Ada', key: true, spots: { pieces: [] }, ...info }, engine);
      homeStorageFeature.onTick(16, 0, engine);
      assert.equal(data.hstWhere, '', JSON.stringify(info));
    }
  });

  it('the purchase frame carries the Tower uid, and Tower cabinets stay closed to visitors', () => {
    const src = read('public/js/features/home-storage-feature.js');
    assert.match(src, /const frame = \{ owner: visit\.owner, uid: visitUid\(uid\), op: newOpId\('sdb'\), count: n, price, \.\.\.\(Array\.isArray\(points\) \? \{ points: points\.slice\(0, n\) \} : \{\}\), \.\.\.\(key \? \{ key \} : \{\}\) \};/);
    assert.match(src, /cabinetVerbs\(\{ canOpen: Boolean\(visit\?\.key && visit\.tower == null\) \}\)/);
    // The owner prices, stops and collects a Tower box by its Tower uid.
    assert.match(src, /siteApi\(\)\.price\(ownUid\(row\.id\), price(?:, keep)?(?:, slip)?\)/);
    assert.match(src, /siteApi\(\)\.collect\(ownUid\(row\.id\), op\)/);
  });

  it('a Tower floor hands the storage feature its pieces', () => {
    assert.match(read('public/js/features/neighbours-mp-feature.js'), /else if \(room === 'tower'\) engine\.query\?\.\('homeStorageVisit', \{ owner: visit\.owner, name: visit\.name, room, floor: visit\.floor, construction: visit\.construction, key: visit\.key, spots \}, engine\);/);
    assert.match(read('public/js/features/homes-feature.js'), /return \{ elevator, exit, workbench, (hatch, )?gardens: \[\], pieces, roomX: 0 \};/);
  });
});

describe('Find Sellers\' Visit lands on the Tower floor (features/neighbours-mp-feature.js visitHome)', () => {
  const src = read('public/js/features/neighbours-mp-feature.js');
  it('the visit takes the floor and lands there by the elevator when the Tower has it, else the home street', () => {
    assert.match(src, /visitHome\(id, name, engine, \{ door = '', tower = null(, via = '')?(, fromLot = null)? \} = \{\}\) \{/);
    assert.match(src, /if \(tw\?\.built && tower < \(Number\(tw\.floors\) \|\| 0\)\) await show\('tower', \{ floor: tower, via: tower > 0 \? 'elevator' : '' \}\);\n\s+else await show\('street', \{ through \}\);/);
    // The site's check and the pass come first, as for any visit (blocks, the tutorial).
    const body = src.slice(src.indexOf('async function visitHome('), src.indexOf("await show('tower', { floor: tower"));
    assert.ok(body.indexOf('account.home(ownerId') > 0 && body.indexOf('sendPass()') > body.indexOf('account.home(ownerId'));
  });
});
