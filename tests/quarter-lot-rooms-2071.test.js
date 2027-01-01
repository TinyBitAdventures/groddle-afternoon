/**
 * #2071 (Austin 2026-12-29 Option B): true independent multi-room Quarter lots (room 0 = starter house,
 * room 1..99 = independent lot:1..99 houses) + multi-apartment / multi-treehouse isolation regressions.
 *
 * Run: node --test tests/quarter-lot-rooms-2071.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
const pixiBefore = globalThis.PIXI;
const docBefore = globalThis.document;
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const R = await import('../public/js/home-rooms.js?v=6bb87bd6');
const { homesFeature, treehouseGiveBack } = await import('../public/js/features/homes-feature.js?v=5bb76b20');
const { quarterFeature, _resetQuarter, _quarterState } = await import('../public/js/features/quarter-feature.js?v=af92fe79');
const { abodeSlotSummary, QUARTER_TSID } = await import('../public/js/quarter.js?v=8c1ffb3d');
const { homeSaleLines } = await import('../public/js/home-sale.js?v=6590b348');
const { buybackPut, buybackTake, homeBuybackSnapshot, normalizeBuyback } = await import('../public/js/home-buyback.js?v=d956cd18');
const { boxPlaceOf, boxSiteUid } = await import('../public/js/home-storage.js?v=2365e9e0');
const { isHouseAtticStack, ledgerFloorOf } = await import('../public/js/drops-mp.js?v=d721ef72');
const { depleteCultivation, restoreJobId } = await import('../public/js/home-cultivation.js?v=422d45e7');
const N = await import('../public/js/neighbours-mp.js?v=65a7165f');
const mb = await import('../public/js/features/moving-box-feature.js?v=96945dcd');

const root = join(import.meta.dirname, '..');
const streetJson = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));

after(() => {
  globalThis.PIXI = pixiBefore;
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function homeEngine() {
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    setData() {},
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    player: { x: 0, y: 620 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { return t; },
    unregister() {},
    query(hook, ...args) {
      if (hook === 'movingBoxPack') return mb.movingBoxFeature.movingBoxPack(args[0], base);
      return null;
    },
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    droppedItems: { version: 1, nextId: 10, streets: {} },
    droppedItemsChanged() {},
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

const chair = (id = 1, x = 400) => ({ id, classTsid: 'furniture_chair', slot: 'floor', x, y: 620, upgradeId: '' });

beforeEach(() => {
  _resetQuarter();
  mb._resetMovingBox();
  R.setHomeRoomNo('apartment', 0);
  R.setHomeRoomNo('treehouse', 0);
  R.setHomeRoomNo('lot', 1);
  homesFeature.restore(undefined, homeEngine());
});

describe('#2071: independent multi-room Quarter lots (game client)', () => {
  it('room 0 keeps starter house untouched while room 1 has independent interior, yard, exterior style, drops, attic and cabinets', () => {
    const engine = homeEngine();
    homesFeature.restore({
      decor: {
        placed: [chair(1, 300)],
        storage: { furniture_chair: 1 },
      },
      lotRooms: {
        1: {
          placed: [chair(5, 700), { id: 6, classTsid: 'bag_furniture_cabinet', slot: 'floor', x: 500, y: 620, contents: [{ classTsid: 'apple', count: 4 }] }],
          wall: 'color_brick',
          house: { chassis: 'frog', config: { roof: 2 }, facingRight: false },
          lotHouse: { sprite: 'door_asset_house_large_02' },
          yardStyle: 'meadows_int_default__high',
          yard: { items: [{ id: 1, protoClass: 'proto_patch', rx: 100 }] },
        },
      },
    }, engine);

    const st = homesFeature._state();
    assert.deepEqual(st.houseDecor.placed.map((p) => p.id), [1]);
    assert.deepEqual(st.roomParts('lot', 1)?.decor?.placed.map((p) => p.id), [5, 6]);
    assert.equal(st.lotRooms.get(1)?.house?.chassis, 'frog');
    assert.equal(st.lotRooms.get(1)?.house?.facingRight, false);
    assert.equal(st.lotRooms.get(1)?.lotHouse?.sprite, 'door_asset_house_large_02');
    assert.equal(st.lotRooms.get(1)?.yardStyle, 'meadows_int_default__high');

    // Keys, floors, attic and cabinets are completely distinct from upper house floors (HOUSE_7_1 / 1M..9M).
    assert.equal(N.homeStreetFor(7, 'lot', 1), 'LOT_7_1');
    assert.equal(N.homeStreetFor(7, 'interior', 1), 'HOUSE_7_1');
    assert.deepEqual(ledgerFloorOf('LOT-7-1'), { owner: 7, room: 'lot', floor: 1 });
    assert.deepEqual(ledgerFloorOf('HOUSE-7-1'), { owner: 7, room: 'interior', floor: 1 });
    assert.equal(isHouseAtticStack('LOT_7_1', 200, 100), true);
    assert.equal(isHouseAtticStack('LOT_7_1', 200, 600), false);
    assert.equal(boxSiteUid(6, null, { place: 'lot:1' }), 401000006);
    assert.equal(boxSiteUid(6, null, { lot: true, room: 1 }), 401000006);
    assert.deepEqual(boxPlaceOf(401000006), { tower: null, apartment: false, treehouse: false, lot: true, room: 1, id: 6 });

    // Back yard cultivation restore job id for lot room 1 does not collide with starter house back yard.
    assert.equal(restoreJobId({ id: 2, cycle: 1 }, { yard: 'back', homeRoom: 0 }), 'home-proto-back-2-1');
    assert.equal(restoreJobId({ id: 2, cycle: 1 }, { yard: 'back', homeRoom: 1 }), 'home-proto-lot1-2-1');

    // Selling room 1 packs ONLY room 1 into Furniture tab + Moving Box; starter house stays untouched.
    engine.droppedItems.streets = {
      RH_HOME_INT: [{ id: 's0', classTsid: 'plank', count: 2, x: 300, y: 620 }],
      RH_HOME_LOT_1: [{ id: 's1', classTsid: 'cherry', count: 5, x: 300, y: 620 }],
    };
    const res = homesFeature.homeLotGiveBack(engine, { room: 1, street: QUARTER_TSID, lot: 1265, keep: { street: QUARTER_TSID, lot: 1265, settings: { name: 'Second Home' } } });
    assert.equal(res.pieces, 2);
    assert.deepEqual(st.houseDecor.placed.map((p) => p.id), [1], 'starter house untouched');
    assert.equal(st.houseDecor.storage.furniture_chair, 2, 'room 1 chair returned to Furniture tab');
    assert.equal(st.lotRooms.has(1), false, 'room 1 cleared');
    assert.ok(engine.droppedItems.streets.RH_HOME_INT, 'starter house floor drops untouched');
    assert.equal(engine.droppedItems.streets.RH_HOME_LOT_1, undefined, 'room 1 floor drops packed');
    const packed = mb._movingBoxState().boxes.flatMap((b) => b.items).map((i) => [i.classTsid, i.count]);
    assert.deepEqual(packed.sort(), [['apple', 4], ['cherry', 5]]);

    // Sale copy for room 1 describes packing the house, while room 0 describes keeping starter house untouched.
    const lines0 = homeSaleLines('lot', { room: 0 }).join(' ');
    const lines1 = homeSaleLines('lot', { room: 1 }).join(' ');
    assert.match(lines0, /Your home street and your house are not touched/);
    assert.match(lines1, /Moving Box/);
    assert.doesNotMatch(lines1, /[—–]/);
  });

  it('abodeSlotSummary counts starter house + extra Quarter lots (room > 0) + estates without double-counting room 0', () => {
    assert.equal(abodeSlotSummary(['lot'], 0).counts.lot, 1, '1st lot (room 0) uses starter house slot');
    assert.equal(abodeSlotSummary([{ kind: 'lot', room: 0 }, { kind: 'lot', room: 1 }], 1).counts.lot, 2, '2 lots = 2 houses');
    assert.equal(abodeSlotSummary([{ kind: 'lot', room: 1 }], 1).counts.lot, 2, 'starter house + room 1 lot = 2 houses even after selling room 0');
    assert.equal(abodeSlotSummary([{ kind: 'lot', room: 0 }, { kind: 'lot', room: 1 }, { kind: 'model', room: 1 }], 2).counts.lot, 3);
  });
});

describe('Part 1: apartment & treehouse multi-room isolation regressions', () => {
  it('room 0 yardTsid stays explicit (_0) so placeKey never bleeds into an active room 1', () => {
    R.setHomeRoomNo('apartment', 1);
    R.setHomeRoomNo('treehouse', 1);
    assert.equal(R.placeKey('RH_HOME_APT_0'), 'RH_HOME_APT');
    assert.equal(R.placeKey('RH_HOME_APT'), 'RH_HOME_APT_1');
    assert.equal(R.placeKey('RH_HOME_TREE_0'), 'RH_HOME_TREE');
    assert.equal(R.placeKey('RH_HOME_TREE'), 'RH_HOME_TREE_1');
  });

  it('apartmentGiveBack and treehouseGiveBack dryRun do not mutate the active room', () => {
    const engine = homeEngine();
    homesFeature.restore({
      decor: { storage: {} },
      apartment: { placed: [chair(1)] },
      apartmentRooms: { 1: { placed: [chair(5)] } },
      treehouse: { placed: [chair(2)] },
      treehouseRooms: { 1: { placed: [chair(8)] } },
    }, engine);
    assert.equal(R.homeRoomNo('apartment'), 0);
    assert.equal(R.homeRoomNo('treehouse'), 0);

    homesFeature.homeApartmentGiveBack(engine, { room: 1, dryRun: true });
    assert.equal(R.homeRoomNo('apartment'), 0, 'apt room 0 stayed active after dryRun on room 1');
    assert.deepEqual(homesFeature._state().aptDecor.placed.map((p) => p.id), [1]);

    treehouseGiveBack(engine, { room: 1, dryRun: true });
    assert.equal(R.homeRoomNo('treehouse'), 0, 'treehouse room 0 stayed active after dryRun on room 1');
    assert.deepEqual(homesFeature._state().treeDecor.placed.map((p) => p.id), [2]);
  });

  it('selling two apartments or two treehouses in one day keeps both buyback snapshots independently', () => {
    const now = 5_000_000;
    const mk = (kind, street, lot, x) => homeBuybackSnapshot({ kind, street, lot, at: now, room: { placed: [chair(1, x)] } });
    let all = {};
    all = buybackPut(all, 'apartment', mk('apartment', 'GDOBRNDMU2V2Q34', 240, 200));
    all = buybackPut(all, 'apartment', mk('apartment', 'GDOBRNDMU2V2Q34', 210, 800));
    all = buybackPut(all, 'treehouse', mk('treehouse', 'GTRDW1100BLOCK1', 1105, 300));
    all = buybackPut(all, 'treehouse', mk('treehouse', 'GTRDW1100BLOCK1', 1115, 900));
    all = normalizeBuyback(all, now + 10);

    const a240 = buybackTake(all, 'apartment', { street: 'GDOBRNDMU2V2Q34', lot: 240 });
    assert.equal(a240.snap?.room?.pieces?.[0]?.x, 200);
    const a210 = buybackTake(a240.rest, 'apartment', { street: 'GDOBRNDMU2V2Q34', lot: 210 });
    assert.equal(a210.snap?.room?.pieces?.[0]?.x, 800);
    const t1115 = buybackTake(a210.rest, 'treehouse', { street: 'GTRDW1100BLOCK1', lot: 1115 });
    assert.equal(t1115.snap?.room?.pieces?.[0]?.x, 900);
    const t1105 = buybackTake(t1115.rest, 'treehouse', { street: 'GTRDW1100BLOCK1', lot: 1105 });
    assert.equal(t1105.snap?.room?.pieces?.[0]?.x, 300);
  });

  it('forgetInside(owner, place) clears only that place proof without wiping other rooms', () => {
    const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 600;
    const proof = (at) => `${b64({ k: 'house_in', o: 7, exp, at })}.${b64(at)}`;
    N.forgetInside(7);
    N.rememberInside(7, proof('house'));
    N.rememberInside(7, proof('apartment'));
    N.rememberInside(7, proof('apartment:1'));
    N.rememberInside(7, proof('lot:1'));
    N.forgetInside(7, 'apartment');
    const now = Date.now();
    assert.equal(N.insideProof(7, now, 'apartment'), '', 'cleared target place only');
    assert.ok(N.insideProof(7, now, 'house'), 'house proof kept');
    assert.ok(N.insideProof(7, now, 'apartment:1'), 'apartment:1 proof kept');
    assert.ok(N.insideProof(7, now, 'lot:1'), 'lot:1 proof kept');
    N.forgetInside(7);
  });

  it('boxPlaceOf rejects piece ID 0 in every room band', () => {
    for (const uid of [100000000, 101000000, 200000000, 301000000, 401000000]) {
      assert.equal(boxPlaceOf(uid).id, -1, `uid ${uid} must be refused`);
    }
  });

  it('depleteCultivation keys its restore job by room (homeRoom)', () => {
    const state = {
      yard: 'balcony',
      homeRoom: 2,
      gardens: {},
      items: [{ id: 4, protoClass: 'proto_patch', rx: 0, usesLeft: 1, maxUses: 5, cycle: 1 }],
    };
    const res = depleteCultivation(state, 4, { uses: 1 });
    assert.equal(res?.jobId, 'home-proto-apt2-4-2');
  });
});

const skipSite = (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip();
const LOAD = `define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });`;
const runPhp = (body, input = null) => JSON.parse(execFileSync(PHP, ['-r', `${LOAD} use Groddle\\Minn\\{Quarter, Neighbours, HomeYard}; $in = json_decode(stream_get_contents(STDIN), true); ${body}`], { input: JSON.stringify(input) }).toString());

describe('#2071: site PHP migration, per-lot house/style & slotSummary', { skip: skipSite }, () => {
  it('flask scenario: first Quarter lot stays room 0, second Quarter lot migrates to room 1', () => {
    const rows = [
      { user_id: 608, kind: 'lot', street: 'GQRME1200BLOCK1', lot: 1215, claimed_at: '2026-12-20 10:00:00', room: 0 },
      { user_id: 608, kind: 'lot', street: 'GQRMM1200BLOCK1', lot: 1265, claimed_at: '2026-12-29 14:00:00', room: 0 },
    ];
    const plan = runPhp('echo json_encode(Quarter::roomPlan($in));', rows);
    assert.deepEqual(plan, [{ street: 'GQRMM1200BLOCK1', lot: 1265, room: 1 }]);
  });

  it('Neighbours::homeHouse and homeStyle read room 0 from starter house and room >= 1 from lotRooms', () => {
    const state = {
      systems: {
        home: {
          style: 'meadow',
          house: { chassis: 'meadow', config: { roof: 1 }, facingRight: true },
        },
        features: {
          homes: {
            lotRooms: {
              1: { house: { chassis: 'frog', config: { door: 1 }, facingRight: false }, style: 'firebog' },
              2: { house: { chassis: 'creepy', config: { door: 2 }, facingRight: true }, style: 'uralia' },
            },
          },
        },
      },
    };
    const r = runPhp('$s = json_decode(json_encode($in)); echo json_encode([Neighbours::homeHouse($s, 0)["chassis"] ?? null, Neighbours::homeStyle($s, 0), Neighbours::homeHouse($s, 1)["chassis"] ?? null, Neighbours::homeStyle($s, 1), Neighbours::homeHouse($s, 2)["chassis"] ?? null, Neighbours::homeStyle($s, 2)]);', state);
    assert.deepEqual(r, ['meadow', 'meadow', 'frog', 'firebog', 'creepy', 'uralia']);
  });

  it('Quarter::slotSummary counts 1 starter + extra lots (room > 0) + models', () => {
    const r = runPhp('echo json_encode([Quarter::slotSummary([["kind" => "lot", "room" => 0]], 0)["counts"]["lot"], Quarter::slotSummary([["kind" => "lot", "room" => 0], ["kind" => "lot", "room" => 1]], 1)["counts"]["lot"], Quarter::slotSummary([["kind" => "lot", "room" => 1]], 1)["counts"]["lot"]]);');
    assert.deepEqual(r, [1, 2, 2]);
  });
});
