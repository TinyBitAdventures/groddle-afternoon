import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  clearBogApartmentFields,
  normalizeHomeDecorState,
  placementRoom,
  snapPlacement,
} from '../public/js/home-decor.js?v=e68154aa';
import { finderData } from '../public/js/features/item-finder-feature.js?v=00e9c1a8';
import { finderHomeItems, finderItems, finderPlaces } from '../public/js/item-finder.js?v=1f1e64d4';
import { fallCheck, holeUnder } from '../public/js/home-floor-holes.js?v=8091c12f';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE_DIR = join(ROOT, '..', 'groddle-afternoon-site');

describe('#1759: stale bogLayout on a Tower apartment no longer shrinks placement bounds', () => {
  it('normalizeHomeDecorState with bogStyle:false strips stale Bog fields and keeps full Tower bounds [150..900]', () => {
    const contaminated = {
      place: 'apartment',
      wallSegments: 7,
      bogLayout: 'grand',
      bogFixtures: { grand: { door: { x: 520, y: 620 } } },
      bogPodStyles: { lower: { wall: 'yellow_boghouse' } },
      bogHideRugs: true,
      bogHideLights: true,
      bogHideLogs: true,
      placed: [
        { id: 1, classTsid: 'furniture_chair', x: 176, y: 620, slot: 'floor' },
        { id: 2, classTsid: 'furniture_table', x: 520, y: 620, slot: 'floor' },
      ],
    };

    const cleaned = normalizeHomeDecorState(contaminated, { bogStyle: false });
    assert.equal(cleaned.bogLayout, undefined);
    assert.equal(cleaned.bogFixtures, undefined);
    assert.equal(cleaned.bogPodStyles, undefined);
    assert.equal(cleaned.bogHideRugs, undefined);
    assert.equal(cleaned.bogHideLights, undefined);
    assert.equal(cleaned.bogHideLogs, undefined);

    const room = placementRoom(cleaned);
    assert.equal(room.bog, undefined);
    assert.equal(room.start, 150);
    assert.equal(room.end, 900);

    // Mid-room spot (rx=520, where a phantom Bog grand exit door would block [473..597]) stays free
    const mid = snapPlacement(cleaned, 'furniture_chair', { x: 520, y: 620, bogStyle: false });
    assert.ok(mid, 'mid-room placement should succeed');
    assert.equal(mid.x, 520);

    // Left-edge Tower spot (rx=176 -> world x=776, where flask stood) is allowed without Bog pod clamping
    const left = snapPlacement(cleaned, 'furniture_chair', { x: 176, y: 620, bogStyle: false });
    assert.ok(left, 'left-edge placement should succeed');
    assert.ok(left.x <= 190, `expected left-edge placement near 176, got ${left.x}`);
  });

  it('placementRoom(state, false) ignores stale state.bogLayout directly, while bogStyle:null preserves Bog saves', () => {
    const bogSave = normalizeHomeDecorState({
      place: 'apartment',
      wallSegments: 7,
      bogLayout: 'stacked',
    });
    assert.equal(bogSave.bogLayout, 'stacked');
    assert.equal(placementRoom(bogSave).bog, true);

    const forcedTower = placementRoom(bogSave, false);
    assert.equal(forcedTower.bog, undefined);
    assert.equal(forcedTower.start, 150);
    assert.equal(forcedTower.end, 900);

    assert.equal(clearBogApartmentFields(bogSave), true);
    assert.equal(bogSave.bogLayout, undefined);
    assert.equal(clearBogApartmentFields(bogSave), false);
  });
});

describe('#1757: Item Finder lists own floor bags as storage places and searches their labels and contents', () => {
  function mockEngine() {
    const worldRow = {
      id: 'world-item-177',
      streetTsid: 'RH_HOME_INT',
      classTsid: 'bag_generic_gray',
      count: 1,
      x: 2589,
      y: 620,
      sort: 'sort_keys',
      sortNamed: true,
      contents: [
        { classTsid: 'door_key_1', count: 4 },
        { classTsid: 'door_key_2', count: 10 },
      ],
    };
    const looseApple = {
      id: 'world-item-199',
      streetTsid: 'RH_HOME_INT',
      classTsid: 'apple',
      count: 3,
      x: 2200,
      y: 620,
    };
    return {
      packFinderEntries: () => ({ stacks: [], bags: [], rock: [] }),
      droppedItems: { streets: { RH_HOME_INT: [worldRow, looseApple] } },
      query: (name, arg) => {
        if (name === 'homeFinderRooms') {
          return {
            rooms: [{ zone: 'house', floor: 0, label: '', here: true, decor: { placed: [] } }],
            storage: {},
          };
        }
        if (name === 'storageFinderPieces') return [];
        if (name === 'storageFinderFurniture') {
          return Object.keys(arg || {}).map((cls) => ({ cls, label: cls === 'apple' ? 'Apple' : cls, icon: '' }));
        }
        return null;
      },
    };
  }

  it('promotes dropped home bags into places with Sort label, alias, slot count, and indexed contents', () => {
    const data = finderData(mockEngine());

    // Empty query storage list includes the floor bag
    const allPlaces = finderPlaces(data.places, '');
    const keysBag = allPlaces.find((p) => p.kind === 'ground_bag');
    assert.ok(keysBag, 'floor bag should appear in default Finder storage places');
    assert.equal(keysBag.label, 'Keys');
    assert.equal(keysBag.alias, 'Generic Gray Bag');
    assert.equal(keysBag.used, 2);
    assert.equal(keysBag.capacity, 10);
    assert.equal(keysBag.stackId, 'world-item-177');

    // Searching by Sort label "keys" matches the floor bag place
    assert.equal(finderPlaces(data.places, 'keys').some((p) => p.key === keysBag.key), true);
    // Searching by base class name "gray bag" matches via alias
    assert.equal(finderPlaces(data.places, 'gray').some((p) => p.key === keysBag.key), true);

    // Searching by contained item finds keys inside the floor bag
    const keyHits = finderItems(data.stacks, data.places, 'key');
    assert.ok(keyHits.length >= 2, 'should find both door keys inside the dropped bag');
    assert.equal(keyHits[0].hits[0].place.key, keysBag.key);
    assert.equal(keyHits[0].hits[0].place.label, 'Keys');

    // Floor bag is not duplicated in "In your home", while loose non-bag items still appear there
    assert.equal(data.home.some((t) => t.id === 'world-item-177'), false);
    assert.equal(finderHomeItems(data.home, 'apple').length, 1);
  });

  it('game.js offsets home-stack-band slot.y by -furn.y for Bog Apartments', () => {
    const gameSrc = readFileSync(join(ROOT, 'public', 'game.js'), 'utf8');
    assert.match(gameSrc, /slot\.x\s*=\s*-\(Number\(furn\.x\)\s*\|\|\s*0\);\s*\n\s*slot\.y\s*=\s*-\(Number\(furn\.y\)\s*\|\|\s*0\);/);
  });
});

describe('#1761: Appear offline site PHP filters BuddiesOnline and Groups::skills', () => {
  it('BuddiesOnline::shown excludes players with off:true', () => {
    const out = execFileSync('php', ['-r', `
      require ${JSON.stringify(join(SITE_DIR, 'src/BuddiesOnline.php'))};
      $players = [
        ['id' => 10, 'name' => 'Visible', 'street' => 'GLI123', 'off' => false],
        ['id' => 20, 'name' => 'Hidden', 'street' => 'GLI456', 'off' => true],
      ];
      $shown = Groddle\\Minn\\BuddiesOnline::shown($players, 1, [10, 20], []);
      echo json_encode($shown);
    `], { encoding: 'utf8' });
    const rows = JSON.parse(out);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, 10);
    assert.equal(rows[0].name, 'Visible');
  });

  it('Groups::skills and PresenceSetting pass syntax check and guard off/siblings', () => {
    for (const rel of ['src/BuddiesOnline.php', 'src/Groups.php', 'src/PresenceSetting.php']) {
      execFileSync('php', ['-l', join(SITE_DIR, rel)], { stdio: 'pipe' });
    }
    const groupsSrc = readFileSync(join(SITE_DIR, 'src/Groups.php'), 'utf8');
    assert.match(groupsSrc, /\$pid === \$me \|\| empty\(\$p\['off'\]\)/);
    const presenceSrc = readFileSync(join(SITE_DIR, 'src/PresenceSetting.php'), 'utf8');
    assert.match(presenceSrc, /new Logins\(\$this->minn->db\)\)->siblings\(\$me\)/);
  });
});

describe('#1762: Grace-exit when arriving on a floor inside a Shortcut to Urth / Manhole rug', () => {
  it('fallCheck ignores the hole matching ignoreId until stepping clear, then drops normally on return', () => {
    const holes = [
      { id: 42, classTsid: 'furniture_rug', upgradeId: 310, x1: 700, x2: 800 },
      { id: 99, classTsid: 'furniture_rug', upgradeId: 353, x1: 900, x2: 1000 },
    ];
    // Arrived on hole 42 via Door: stepping horizontally out of hole 42 is ignored while ignoreId === 42
    assert.equal(holeUnder(holes, 750)?.id, 42);
    assert.equal(fallCheck({ floor: 2, onGround: true, prevX: 750, x: 754, vx: 4, holes, ignoreId: 42 }), null);
    assert.equal(fallCheck({ floor: 2, onGround: true, prevX: 750, x: 746, vx: -4, holes, ignoreId: 42 }), null);
    // Walking into a DIFFERENT hole (99) still drops even if ignoreId === 42
    assert.equal(fallCheck({ floor: 2, onGround: true, prevX: 896, x: 905, vx: 4, holes, ignoreId: 42 })?.id, 99);
    // Once feet clear hole 42 (ignoreId cleared to null), stepping back onto hole 42 drops as usual
    assert.equal(holeUnder(holes, 810), null);
    assert.equal(fallCheck({ floor: 2, onGround: true, prevX: 804, x: 798, vx: -4, holes, ignoreId: null })?.id, 42);
  });

  it('homes-feature.js tracks holeGraceId on arrival/editing and passes ignoreId to fallCheck', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/homes-feature.js'), 'utf8');
    assert.match(src, /let holeGraceId = null;/);
    assert.match(src, /ignoreId:\s*holeGraceId/);
  });
});
