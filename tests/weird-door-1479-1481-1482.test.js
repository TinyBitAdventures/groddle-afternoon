/**
 * #1479, #1481, #1482: Testers' Lab Weird Door fixes.
 *
 * - #1482 (Fix A): deadEndRun returns 'weird-room' inside a Weird Door room so dead-ends-feature
 *   does not spawn a redundant, flip-flopping wooden EXIT arrow on top of the Lab HUD's Return to Lab.
 * - #1479 (Fix B): When entering Institute of Ocular Testing (GNV1T7PCUM53T25) via Weird Door,
 *   wall_1323994553586 (one-way pc_perm: 1 barrier at x=715) is bypassed via ignoreStreetWalls
 *   without mutating GNV1T7PCUM53T25.json or removing the wall during Vision Quest.
 * - #1481 / #1482 (Fix C): Weird Door room descriptions and modal strings accurately describe the
 *   four rooms (no false "unlinked" or "zero-inbound" claims, no em-dashes or en-dashes).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  TESTER_LAB_ALL_WEIRD_ROOMS,
  TESTER_LAB_OLD_GRODDLE_VAULT,
  TESTER_LAB_TSID,
  TESTER_LAB_WEIRD_ROOMS,
  WEIRD_ROOM_IGNORED_WALLS,
} from '../public/js/tester-lab.js?v=2c033b96';
import { availableHubStreets, hasNoWayIn } from '../public/js/exploration.js?v=a3d4c57f';
import {
  enterWeirdRoom,
  leaveTesterLab,
  returnFromWeirdRoom,
  testerLabFeature,
} from '../public/js/features/tester-lab-feature.js?v=42e3a469';
import { deadEndActive } from '../public/js/features/dead-ends-feature.js?v=dae0baa7';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { barriersScreen, blockBarrierCrossing, worldToScreen } from '../public/js/street-model.js?v=4ded635c';

const root = join(import.meta.dirname, '..');
const OCULAR_TSID = 'GNV1T7PCUM53T25';
const UNNNN_TSID = 'GIFPV9EMLT72DP4';

function makeEngine({ streetTsid = TESTER_LAB_TSID, tier = 4 } = {}) {
  const host = createFeatureHost([testerLabFeature]);
  const engine = {
    mode: 'solo',
    streetTsid,
    instanceHold: null,
    param: (k) => (k === 'qa' ? 'testerlab' : k === 'labtier' ? String(tier) : null),
    query: (hook, ...args) => host.query(hook, ...args),
    transientInstance: () => Boolean(engine.instanceHold),
    toast() {},
    pushActivity() {},
    playSound() {},
    setData() {},
    save() {},
    async enter(tsid) {
      this.streetTsid = tsid;
      return true;
    },
  };
  return engine;
}

describe('#1482 Fix A: deadEndRun suppresses redundant EXIT arrow in Weird Door rooms', () => {
  it('returns tester-lab in Lab, weird-room in Weird Door, and null outside', async () => {
    testerLabFeature._reset();
    const engine = makeEngine({ streetTsid: TESTER_LAB_TSID, tier: 4 });

    assert.equal(testerLabFeature.deadEndRun(engine), 'tester-lab');
    assert.equal(deadEndActive(engine), 'tester-lab');

    for (const rm of TESTER_LAB_WEIRD_ROOMS) {
      const ok = await enterWeirdRoom(engine, rm.tsid);
      assert.equal(ok, true, `entered weird room ${rm.tsid}`);
      assert.equal(testerLabFeature.deadEndRun(engine), 'weird-room', `deadEndRun active in ${rm.tsid}`);
      assert.equal(deadEndActive(engine), 'weird-room', `deadEndActive suppresses EXIT in ${rm.tsid}`);
      await returnFromWeirdRoom(engine);
      assert.equal(testerLabFeature.deadEndRun(engine), 'tester-lab');
    }

    // Leaving the Lab clears Weird Door state: a non-Lab visit to a dead-end room still gets EXIT.
    await leaveTesterLab(engine);
    engine.streetTsid = OCULAR_TSID;
    assert.equal(testerLabFeature.deadEndRun(engine), null);
    assert.equal(deadEndActive(engine), '');
  });
});

describe('#1479 Fix B: Ocular Lab one-way wall bypassed only in Weird Door, preserved for Vision Quest', () => {
  const ocularJson = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${OCULAR_TSID}.json`), 'utf8'));

  it('keeps GNV1T7PCUM53T25.json intact with wall_1323994553586', () => {
    const trap = (ocularJson.barriers || []).find((b) => b.id === 'wall_1323994553586');
    const rightWall = (ocularJson.barriers || []).find((b) => b.id === 'wall_1323993084886');
    assert.ok(trap, 'GNV1T7PCUM53T25.json still has wall_1323994553586');
    assert.equal(trap.pc_perm, 1);
    assert.equal(trap.x, 715);
    assert.ok(rightWall, 'GNV1T7PCUM53T25.json still has right boundary wall_1323993084886');
  });

  it('ignores wall_1323994553586 during Weird Door visits and lets player cross freely both ways', async () => {
    testerLabFeature._reset();
    const engine = makeEngine({ streetTsid: TESTER_LAB_TSID, tier: 4 });

    // Enter Ocular Lab via Weird Door
    assert.equal(await enterWeirdRoom(engine, OCULAR_TSID), true);
    const ignored = testerLabFeature.ignoreStreetWalls(ocularJson, engine);
    assert.ok(ignored && ignored.has('wall_1323994553586'));
    assert.equal(ignored.has('wall_1323993084886'), false);
    assert.equal(WEIRD_ROOM_IGNORED_WALLS[OCULAR_TSID].has('wall_1323994553586'), true);

    const allBarriers = barriersScreen(ocularJson);
    const weirdBarriers = allBarriers.filter((b) => !ignored.has(b.id));
    assert.equal(allBarriers.length, 2);
    assert.equal(weirdBarriers.length, 1);
    assert.equal(weirdBarriers[0].id, 'wall_1323993084886');

    const landingRight = worldToScreen(ocularJson, 1000, -220);
    const pastWallLeft = worldToScreen(ocularJson, 500, -220);

    // Without filtering (Vision Quest): walking left from x=1000 to x=500 is blocked at x=715!
    const blockedX = blockBarrierCrossing(allBarriers, landingRight.x, pastWallLeft.x, landingRight.y, 80);
    assert.ok(blockedX > pastWallLeft.x + 100, 'raw barriers block walking left past wall_1323994553586');

    // With Weird Door filtering: walking left from x=1000 to x=500 passes freely!
    const freeX = blockBarrierCrossing(weirdBarriers, landingRight.x, pastWallLeft.x, landingRight.y, 80);
    assert.equal(freeX, pastWallLeft.x, 'Weird Door visit crosses x=715 freely');

    // Right-edge boundary (x=1379) still blocks walking off the right edge.
    const pastRight = worldToScreen(ocularJson, 1450, -220);
    const rightClamped = blockBarrierCrossing(weirdBarriers, landingRight.x, pastRight.x, landingRight.y, 80);
    assert.ok(rightClamped < pastRight.x - 50, 'right boundary wall_1323993084886 still active');

    // Vision Quest guard: if a quest instance hold is active, wall is NOT ignored even if weirdRoomFromLab was set.
    engine.instanceHold = 'quest-instances';
    assert.equal(testerLabFeature.ignoreStreetWalls(ocularJson, engine), null);

    // After returning to Lab and visiting Ocular Lab outside Weird Door (Vision Quest): wall is NOT ignored.
    engine.instanceHold = null;
    await returnFromWeirdRoom(engine);
    engine.streetTsid = OCULAR_TSID;
    assert.equal(testerLabFeature.ignoreStreetWalls(ocularJson, engine), null);
  });

  it('game.js filters street barriers and walls via ignoreStreetWalls without mutating street data', () => {
    const gameSrc = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(gameSrc, /function activeStreetBarriers\(street = currentStreet\)/);
    assert.match(gameSrc, /features\.query\('ignoreStreetWalls', street, engine\)/);
    assert.match(gameSrc, /barriers: activeStreetBarriers\(currentStreet\)/);
    assert.match(gameSrc, /stepOpts\.barriers = activeStreetBarriers\(currentStreet\)/);
    assert.match(gameSrc, /features\.query\('ignoreStreetWalls', data, engine\)/);
  });
});

describe('#1481 & #1482 Fix C: Accurate Weird Door copy (no unlinked/zero-inbound claims, no em/en dashes)', () => {
  it('keeps all 4 Weird Door TSIDs intact with accurate descriptions', () => {
    const tsids = TESTER_LAB_WEIRD_ROOMS.map((r) => r.tsid);
    assert.deepEqual(tsids, [
      'GNV1T7PCUM53T25',
      'GA9L33D5CNE3I0J',
      'GA96OS42D6F3M9P',
      'GIFPV9EMLT72DP4',
    ]);

    const ocular = TESTER_LAB_WEIRD_ROOMS.find((r) => r.tsid === OCULAR_TSID);
    const unnnn = TESTER_LAB_WEIRD_ROOMS.find((r) => r.tsid === UNNNN_TSID);
    assert.match(ocular.desc, /Vision Quest/i);
    assert.match(unnnn.desc, /Jethimadh Tower/i);
    assert.match(unnnn.desc, /Stoot/i);

    for (const rm of TESTER_LAB_ALL_WEIRD_ROOMS) {
      assert.doesNotMatch(rm.desc, /unlinked|zero-inbound|zero public map|no signposts/i, `accurate copy for ${rm.name}`);
      assert.doesNotMatch(rm.desc, /[—–]/, `no em/en-dash in ${rm.name}`);
      assert.doesNotMatch(rm.name, /[—–]/, `no em/en-dash in title ${rm.name}`);
    }
  });

  it('#1501: Old Groddle Vault streets suppress EXIT arrows, stay out of Completist/Exploration counts, and never pollute the public Map', async () => {
    testerLabFeature._reset();
    const engine = makeEngine({ streetTsid: TESTER_LAB_TSID, tier: 4 });
    const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;

    assert.equal(TESTER_LAB_OLD_GRODDLE_VAULT.length, 16);
    for (const rm of TESTER_LAB_OLD_GRODDLE_VAULT) {
      assert.equal(hasNoWayIn(rm.tsid, index[rm.tsid]?.hubId), true, `${rm.tsid} stays marked no-way-in`);
      assert.equal(await enterWeirdRoom(engine, rm.tsid), true);
      assert.equal(testerLabFeature.deadEndRun(engine), 'weird-room', `deadEndRun suppresses EXIT in ${rm.tsid}`);
      assert.equal(deadEndActive(engine), 'weird-room');
      assert.equal(testerLabFeature.skipStreetVisit(rm.tsid, engine), true, `skipStreetVisit guards ${rm.tsid}`);
      await returnFromWeirdRoom(engine);
    }

    assert.deepEqual(availableHubStreets('28', index), []);
    assert.equal(availableHubStreets('27', index).includes('GM4103L52ID23'), false);

    const gameSrc = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(gameSrc, /if \(hasNoWayIn\(tsid, meta\.hubId\) \|\| features\.query\('skipStreetVisit', tsid, engine\)\) return \[\];/);
  });

  it('tester-lab-feature.js Weird Door modal copy avoids unlinked/zero-inbound claims and em/en dashes', () => {
    const src = readFileSync(join(root, 'public/js/features/tester-lab-feature.js'), 'utf8');
    const start = src.indexOf("title: 'Prototype Teleporter & Weird Door'");
    const end = src.indexOf("note(engine, 'modal:teleporter')", start);
    assert.ok(start > 0 && end > start, 'found Weird Door teleporter modal block');
    const modalSrc = src.slice(start, end);
    assert.doesNotMatch(modalSrc, /unlinked|zero-inbound/i);
    assert.doesNotMatch(modalSrc, /[—–]/);
  });
});
