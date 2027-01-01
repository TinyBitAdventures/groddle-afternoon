/**
 * W307: Extra Quarter lot houses (room 1..99, `inLotHome()`, `lotRooms`) expand, un-expand,
 * block Doors (single-floor), drop onto attic/roof, show their own exterior house roof, shift
 * their own stacks/husbandry on back-yard expansion, and bank/refund Wall Segments in LedgerMath.
 *
 * Run: node --test tests/w307-extra-lot-expand-unexpand.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { createHomeDecorState, expandInterior, quoteInteriorUnexpand, recordExpansionPaid, unexpandInterior } from '../public/js/home-decor.js?v=e3a293f4';
import { createFloorsState, expandHouseFloors, floorCount, houseExpandView } from '../public/js/home-floors.js?v=4c920234';
import { homeRoomKey } from '../public/js/home-rooms.js?v=6bb87bd6';
import { homesFeature, enterLotHome } from '../public/js/features/homes-feature.js?v=4321a9af';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const homesSrc = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');

function makeLotTestEngine(extra = {}) {
  const entityLayer = new Display();
  const data = {};
  const toasts = [];
  const activities = [];
  const dropped = extra.dropped || {};
  const slots = extra.slots || {};
  const inv = extra.inv || { wall_segment: 5, furniture_door: 1 };
  const engine = {
    mode: 'solo',
    started: true,
    PIXI: fakePixi,
    entityLayer,
    data,
    inv,
    pc: { currants: 100000, img: 100000 },
    player: { x: 1600, y: 620, visible: true },
    camera: { w: 960, h: 540 },
    worldW: 2400,
    groundY: 620,
    homeContext: () => ({ owned: true, inHome: true, room: 'interior', style: 'meadow', house: { chassis: 'cottage', config: {}, facingRight: true }, lotHouse: null }),
    param: () => null,
    query: () => null,
    register: (t) => t,
    unregister: () => {},
    setData: (k, v) => { data[k] = v; },
    toast: (msg) => { toasts.push(msg); },
    pushActivity: (msg) => { activities.push(msg); },
    playSound: () => {},
    achievement: () => {},
    updateHud: () => {},
    refreshPack: () => {},
    save: () => {},
    refreshHomeScene: () => {},
    droppedItemsChanged: () => { engine._droppedChanged = (engine._droppedChanged || 0) + 1; },
    ownDroppedRows: (tsid) => dropped[tsid] || [],
    streetSlot: (kind, tsid) => slots[`${kind}:${tsid}`] || null,
    homeTravel: async () => {
      const built = homesFeature.homeScene('interior', engine);
      built.spawnTargets();
      built.enter();
      return true;
    },
    _toasts: toasts,
    _activities: activities,
    ...extra,
  };
  return engine;
}

describe('W307: extra Quarter lot houses expand/un-expand, Door blocking, and siblings', () => {
  it('expandInterior + recordExpansionPaid refunds cleanly across 7 -> 6 -> 7 -> 6 and 7 -> 8 -> 7', () => {
    const lotDecor = createHomeDecorState({ yardDoor: true, starterKit: true });
    assert.equal(lotDecor.wallSegments, 7);
    const inv = { wall_segment: 2 };
    // 7 -> 6: starter segment, 0 refund
    assert.equal(unexpandInterior(lotDecor, inv).ok, true);
    assert.deepEqual(inv, { wall_segment: 2 });
    // 6 -> 7: costs 1 Wall Segment, recorded in paid[7]
    assert.equal(expandInterior(lotDecor, inv).ok, true);
    recordExpansionPaid(lotDecor, { wall_segment: 1 });
    assert.equal(inv.wall_segment, 1);
    assert.deepEqual(quoteInteriorUnexpand(lotDecor).items, { wall_segment: 1 });
    // 7 -> 6 again: refunds the Wall Segment paid for segment 7
    assert.equal(unexpandInterior(lotDecor, inv).ok, true);
    assert.equal(inv.wall_segment, 2);
    // 6 -> 7 -> 8 -> 7: refunds 1 Wall Segment
    assert.equal(expandInterior(lotDecor, inv).ok, true);
    recordExpansionPaid(lotDecor, { wall_segment: 1 });
    assert.equal(expandInterior(lotDecor, inv).ok, true);
    recordExpansionPaid(lotDecor, { wall_segment: 1 });
    assert.equal(inv.wall_segment, 0);
    assert.equal(unexpandInterior(lotDecor, inv).ok, true);
    assert.equal(inv.wall_segment, 1);
  });

  it('single-floor houseExpandView ignores starter house upper floors and pending floor projects', () => {
    const starterFloors = createFloorsState();
    starterFloors.upper.push(createHomeDecorState({ wallSegments: 8 }));
    starterFloors.pending = { floor: 3, doorId: 1 };
    assert.equal(floorCount(starterFloors), 2);

    const lotDecor = createHomeDecorState({ wallSegments: 7 });
    const view = houseExpandView(createFloorsState(), lotDecor, { wall_segment: 1 });
    assert.equal(view.ok, true);
    assert.deepEqual(view.rows.map((r) => [r.classTsid, r.count, r.need]), [['wall_segment', 1, 0]]);
  });

  it('entering an extra Quarter lot house blocks Door pack verb and runPackVerb with single-floor text', async () => {
    const savedDoc = globalThis.document;
    const savedPixi = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    globalThis.document = { createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
    try {
      const engine = makeLotTestEngine();
      homesFeature.restore({}, engine);
      const ok = await enterLotHome(engine, { street: 'GQRMM1100BLOCK1', lot: 1105, room: 1, label: '1105 Mien Evoke' });
      assert.equal(ok, true);

      const verbs = homesFeature.packVerbs('furniture_door', engine);
      assert.equal(verbs.length, 1);
      assert.equal(verbs[0].enabled, false);
      assert.match(verbs[0].reason, /single-floor/i);

      const ran = homesFeature.runPackVerb('furniture_door', 'place_furniture', engine);
      assert.equal(ran, false);
      assert.ok(engine._toasts.some((m) => /single-floor/i.test(m)));

      homesFeature.onStreetClear(engine);
    } finally {
      if (savedDoc === undefined) delete globalThis.document;
      else globalThis.document = savedDoc;
      if (savedPixi === undefined) delete globalThis.PIXI;
      else globalThis.PIXI = savedPixi;
    }
  });

  it('homes-feature.js branches on inLotHome() across expand, un-expand, Door checks, attic/roof, houseOnShow, and per-lot yard shift', () => {
    // Expand / un-expand / dialog / banner / stack shift / player nudge
    assert.match(homesSrc, /function expandHouse\(engine\)[\s\S]{0,450}\(inTower\(\) \|\| inLotHome\(\)\) \? expandInterior\(decor, engine\.inv\)/);
    assert.match(homesSrc, /if \(inLotHome\(\)\) recordExpansionPaid\(decor, \{ wall_segment: 1 \}\)/);
    assert.match(homesSrc, /function houseExpandKey\(engine\)[\s\S]{0,200}if \(inLotHome\(\)\) return `lot:\$\{scene\.lotRoom\}:/);
    assert.match(homesSrc, /inLotHome\(\) \? houseExpandView\(createFloorsState\(\), decor, engine\.inv\)/);
    assert.match(homesSrc, /inLotHome\(\)\s*\?\s*\[\[homeRoomKey\('lot', scene\.lotRoom\), roomX0\(\)\]\]/);
    assert.match(homesSrc, /if \(p && \(houseFloorHere\(\) != null \|\| inLotHome\(\)\) && p\.x - roomX0\(\) >= result\.edge\) p\.x -= 150;/);
    // Door blocking + slideDoor/noteDoorPlaced guards
    assert.match(homesSrc, /!\(\(builtToSize\(\) \|\| inLotHome\(\)\) && row\.classTsid === DOOR_CLASS\)/);
    assert.match(homesSrc, /isDoor && inLotHome\(\) \? \{ ok: false, reason: 'lot'/);
    assert.match(homesSrc, /isDoor && houseFloorHere\(\) == null \? moveFurniture\(decor, placing\.moveId, at\)\s*:\s*isDoor \? slideDoor\(/);
    assert.match(homesSrc, /if \(result\.ok && isDoor && houseFloorHere\(\) != null\)\s*\{\s*\/\/ onContainerChanged[\s\S]{0,120}noteDoorPlaced\(/);
    // Siblings: attic/roof drop, camera attic top, houseOnShow, per-lot yard shift
    assert.match(homesSrc, /const houseRoom = \(houseFloorHere\(\) != null \|\| inLotHome\(\)\) \? scene\?\.background\?\.room : null;[\s\S]{0,350}houseRoom \? roofDropSpot\(/);
    assert.match(homesSrc, /function decorAtticTop\(\)\s*\{\s*if \(houseFloorHere\(\) == null && !inLotHome\(\)\) return null;/);
    assert.match(homesSrc, /function houseOnShow\(engine, opts = null\)[\s\S]{0,300}lotRoomFor\(lotRoom\)/);
    assert.match(homesSrc, /function syncLotShift\(engine, room\)[\s\S]{0,350}shiftShownRoom\(engine, homeRoomKey\('lot', room\), dx\)/);
    assert.match(homesSrc, /if \(inLotHome\(\)\) syncLotShift\(engine, scene\.lotRoom\);/);
  });

  it('LedgerMath.php banks homes.lotRooms.<n>.wallSegments in builtCounts, builtBaseline, and built()', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
    const script = `
      require_once $argv[1] . '/src/HomeKinds.php';
      require_once $argv[1] . '/src/Economy.php';
      require_once $argv[1] . '/src/LedgerMath.php';
      use Groddle\\Minn\\LedgerMath;

      $makeSave = static function (int $houseW, array $lots, array $inv = []): array {
        $lotRooms = [];
        foreach ($lots as $room => $w) {
          $lotRooms[(string) $room] = ['layout' => 'house', 'wallSegments' => $w];
        }
        return ['playerState' => json_encode([
          'inventory' => $inv,
          'systems' => ['features' => ['homes' => [
            'decor' => ['layout' => 'house', 'wallSegments' => $houseW],
            'lotRooms' => $lotRooms,
          ]]],
        ])];
      };

      // 1) builtCounts picks up lot:1 and lot:2 alongside house
      $s0 = $makeSave(7, [1 => 9, 2 => 7]);
      $counts = LedgerMath::builtCounts($s0)['counts'];

      // 2) builtBaseline banks pre-existing expanded lot:1 (9 - 7 = 2 wall_segments)
      $base = LedgerMath::builtBaseline($s0, $s0);

      // 3) Expanding a newly created lot:3 from 7 -> 8 (spending 1 wall_segment) banks lot:3|wall_segment = 1
      $sExpand = $makeSave(7, [3 => 8], ['wall_segment' => 4]);
      $view1 = ['items' => ['wall_segment' => 5], 'currants' => 0];
      $hold1 = ['items' => ['wall_segment' => 4], 'currants' => 0];
      $had1 = ['builtn' => ['base' => 1, 'house' => 7], 'built' => []];
      $b1 = LedgerMath::built($view1, $hold1, $sExpand, $had1);

      // 4) Un-expanding lot:3 from 8 -> 7 refunds the banked wall_segment outside the budget
      $sUnexp = $makeSave(7, [3 => 7], ['wall_segment' => 5]);
      $view2 = ['items' => ['wall_segment' => 4], 'currants' => 0];
      $hold2 = ['items' => ['wall_segment' => 5], 'currants' => 0];
      $had2 = ['builtn' => ['base' => 1, 'house' => 7, 'lot:3' => 8], 'built' => ['lot:3|wall_segment' => 1]];
      $b2 = LedgerMath::built($view2, $hold2, $sUnexp, $had2);

      // 5) Un-expanding a never-expanded lot:4 (7 -> 6) gives NO free wall_segment
      $sNever = $makeSave(7, [4 => 6], ['wall_segment' => 1]);
      $view3 = ['items' => [], 'currants' => 0];
      $hold3 = ['items' => ['wall_segment' => 1], 'currants' => 0];
      $b3 = LedgerMath::built($view3, $hold3, $sNever, $had1);

      echo json_encode([
        'counts' => $counts,
        'base' => $base,
        'b1Bank' => $b1['bank'],
        'b1BankedLoss' => $b1['bankedLoss'],
        'b2Goods' => $b2['goods']['items'],
        'b2Bank' => $b2['bank'],
        'b3Goods' => $b3['goods']['items'],
      ]);
    `;
    const out = JSON.parse(execFileSync(PHP, ['-r', script, SITE_DIR], { encoding: 'utf8' }));
    assert.equal(out.counts.house, 7);
    assert.equal(out.counts['lot:1'], 9);
    assert.equal(out.counts['lot:2'], 7);
    assert.ok(out.base.some((r) => r[0] === 'built' && r[1] === 'lot:1|wall_segment' && r[2] === 2), JSON.stringify(out.base));
    assert.equal(out.b1Bank['lot:3|wall_segment'], 1);
    assert.equal(out.b1BankedLoss.wall_segment, 1);
    assert.deepEqual(out.b2Goods, { wall_segment: 1 });
    assert.equal(out.b2Bank['lot:3|wall_segment'], 0);
    assert.deepEqual(out.b3Goods, []);
  });
});
