/**
 * Austin's report (2026-11-28): a Butterfly Milker dropped in his house's back yard never collected
 * milk. Only Place here on the home street made a working machine (G697 / #299, 2026-11-13: home
 * street only); anywhere else the machine lay as an inert ground stack. His ruling: "If the backyard
 * collectors worked in Glitch, let's do the same."
 *
 * Glitch (glitch-GameServerJS, CC0):
 * - butterfly_milker.js and meat_collector.js verbs.drop (51-93) is the place: the drop works
 *   anywhere, and inside pc.location.pols_is_pol() (72) it only warns at 5 and 10 copies; elsewhere
 *   "This Butterfly Milker is inoperable. You can use only a Butterfly Milker in a back yard."
 * - locations/inc_pols.js 726-734 pols_is_pol: any owned home location (is_home || home_id), the
 *   house too, and the Tower (locations/tower.js 3-8: is_home, home_id 'tower', isOwnable).
 * - The collectors work on the animals in their own location (butterfly_milker.js 352-380).
 * - "This tool only works in your yard or on your home street." (butterfly_milker.js 488).
 *
 * Here, as Glitch: three home locations, each one herd (herdPlaceOf): the home street; the house,
 * every floor and its back yard (one location in Glitch, inc_homes.js homes_add_floor_at 189-219);
 * the Tower, all its floors (tower.js). Each row keeps its floor and is drawn there only. advanceYard
 * runs every herd (the animal-mood feature leaves them to it, so nothing ticks twice); a Drop there
 * places the machine; a stack dropped there before is placed on load and starts its rounds then
 * (Austin 2026-11-28: no catch-up).
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/home-collectors-everywhere.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import {
  HOUSE_HERD,
  MACHINE_STACK_GAP,
  TOWER_HERD,
  REMOTE_MACHINES,
  STICK_DISTANCE,
  advanceYard,
  convertHomeStacks,
  herdHomeKey,
  herdPlaceOf,
  isHerdHomeKey,
  machineIntervalMs,
  rowFloor,
} from '../public/js/animal-husbandry.js?v=f21d5637';
import { animalHusbandryFeature } from '../public/js/features/animal-husbandry-feature.js?v=e5e55aed';
import { animalMoodFeature } from '../public/js/features/animal-mood-feature.js?v=53324b33';
import { bareBackYardAnswer, normalizeYardView } from '../public/js/yard-verbs-mp.js?v=153b96e1';
import { yardFixtureRows } from '../public/js/yard-fixtures-mp.js?v=779efe3d';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { Display, fakePixi } from './fake-scene.js';
import { HAS_PHP, PHP } from './php.js';

const ROOT = join(import.meta.dirname, '..');
const gsjs = join(ROOT, '..', 'glitch-GameServerJS');
const line = (file, n) => readFileSync(join(gsjs, file), 'utf8').split('\n')[n - 1];
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const MIN = 60 * 1000;
const HERDKEEPING = 'herdkeeping_1';
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

describe('Glitch: the collectors worked in any home location the player owned', () => {
  it('the drop is the place; in a POL it only warns, elsewhere it is inoperable', () => {
    assert.match(line('items/butterfly_milker.js', 51), /^verbs\.drop = \{ \/\/ defined by butterfly_milker/);
    assert.match(line('items/butterfly_milker.js', 72), /if \(pc\.location\.pols_is_pol\(\)\)\{/);
    assert.match(line('items/butterfly_milker.js', 79), /if \(collectors >= 10\)\{/);
    assert.match(line('items/butterfly_milker.js', 87), /This Butterfly Milker is inoperable\. You can use only a Butterfly Milker in a back yard\./);
    assert.match(line('items/meat_collector.js', 72), /if \(pc\.location\.pols_is_pol\(\)\)\{/);
    assert.match(line('items/butterfly_milker.js', 488), /This tool only works in your yard or on your home street\./);
  });
  it('a POL is any owned home location, the Tower too', () => {
    assert.match(line('locations/inc_pols.js', 731), /if \(this\.isOwnable && \(this\.is_home \|\| this\.home_id\)\) return 1;/);
    assert.match(line('locations/tower.js', 4), /this\.is_home = true;/);
    assert.match(line('locations/tower.js', 5), /this\.home_id = 'tower';/);
    assert.match(line('locations/tower.js', 7), /this\.isOwnable = true;/);
  });
  it('the house was one location with its floors in it; a wall at the house kept the yard\'s animals out', () => {
    assert.match(line('locations/inc_homes.js', 1425), /\/\/ wall to stop animals getting into house/);
    assert.match(line('locations/inc_homes.js', 1427), /'item_perm'\s*: -1,/);
  });
});

describe('herdHomeKey: the home location you stand in and own', () => {
  const at = (streetTsid, dropTsid, home) => herdHomeKey({ streetTsid, dropTsid, homeContext: home === undefined ? undefined : () => home });
  const own = { inHome: true, owned: true };
  it('the home street, the house with its back yard, an upper floor, a Tower floor', () => {
    assert.equal(at('RH_HOME_EXT', 'RH_HOME_EXT', own), 'RH_HOME_EXT');
    assert.equal(at('RH_HOME_INT', 'RH_HOME_INT', own), 'RH_HOME_INT');
    assert.equal(at('RH_HOME_INT', 'RH_HOME_FLOOR_1', own), 'RH_HOME_FLOOR_1');
    assert.equal(at('RH_HOME_INT', 'RH_HOME_TOWER_3', own), 'RH_HOME_TOWER_3');
  });
  it('never a street, nor someone else\'s home, nor a home you do not own', () => {
    assert.equal(at('GLI2V0UN7RD1T2J', 'GLI2V0UN7RD1T2J', own), '');
    assert.equal(at('MPH_7', 'MPH_7', { inHome: false, owned: true }), '');
    assert.equal(at('RH_HOME_INT', 'RH_HOME_INT', { inHome: true, owned: false }), '');
    assert.equal(isHerdHomeKey('RH_HOME_TOWER_x'), false);
  });
  it('the house is one herd, every floor and its back yard; the Tower another, every floor', () => {
    assert.deepEqual(herdPlaceOf('RH_HOME_EXT'), { herd: 'RH_HOME_EXT', floor: 0 });
    assert.deepEqual(herdPlaceOf('RH_HOME_INT'), { herd: HOUSE_HERD, floor: 0 });
    assert.deepEqual(herdPlaceOf('RH_HOME_FLOOR_2'), { herd: HOUSE_HERD, floor: 2 });
    assert.deepEqual(herdPlaceOf('RH_HOME_TOWER_0'), { herd: TOWER_HERD, floor: 0 });
    assert.deepEqual(herdPlaceOf('RH_HOME_TOWER_4'), { herd: TOWER_HERD, floor: 4 });
    assert.equal(herdPlaceOf('GLI2V0UN7RD1T2J'), null);
    assert.equal(rowFloor({}), 0, 'a row from before names no floor: the ground floor');
  });
});

describe('a stick or machine dropped at home before is placed on load (convertHomeStacks)', () => {
  const t = 10_000_000;
  it('a machine starts its rounds when it becomes one, however long ago it was dropped (no catch-up); a stack of several stands side by side', () => {
    const rows = [
      { classTsid: 'butterfly_milker', count: 1, x: 300, droppedAt: t - 3 * 24 * 60 * MIN },
      { classTsid: 'meat_collector', count: 2, x: 500, droppedAt: t - 120 * MIN },
      { classTsid: 'piggy_feeder', count: 1, x: 700 },
      { classTsid: 'meat', count: 9, x: 800 },
    ];
    const slot = {};
    const done = convertHomeStacks(rows, slot, { now: t });
    assert.deepEqual(done.map((d) => `${d.classTsid}@${d.x}`), ['butterfly_milker@300', 'meat_collector@500', `meat_collector@${500 + MACHINE_STACK_GAP}`, 'piggy_feeder@700']);
    for (const m of slot.machines) assert.equal(m.nextAt, t + machineIntervalMs(m.classTsid), `${m.classTsid}: its first round a full interval after load`);
    assert.deepEqual(rows.map((r) => r.count), [0, 0, 0, 9], 'only the herd items leave the ground; the meat stays');
    // Days of advancing at load time give it nothing: it was never working.
    const yard = { animals: [{ classId: 'npc_butterfly', state: {} }], machines: slot.machines.filter((m) => m.classTsid === 'butterfly_milker') };
    advanceYard(yard, t);
    assert.equal(yard.machines[0].inside, 0);
    assert.equal(yard.animals[0].state.lifePoints, 400);
  });
  it('a stack upstairs becomes a machine on that floor', () => {
    const slot = {};
    convertHomeStacks([{ classTsid: 'meat_collector', count: 1, x: 200 }], slot, { now: t, floor: 2 });
    assert.equal(slot.machines[0].floor, 2);
    convertHomeStacks([{ classTsid: 'meat_collector', count: 1, x: 200 }], slot, { now: t });
    assert.equal('floor' in slot.machines[1], false, 'the ground floor names none');
  });
  it('a stick needs what Place needs; one that cannot be placed stays a stack', () => {
    const rows = [{ classTsid: 'magic_pig_stick', count: 2, x: 400 }, { classTsid: 'magic_chicken_stick', count: 1, x: 600 }];
    assert.deepEqual(convertHomeStacks(rows.map((r) => ({ ...r })), {}, { learned: [] }), [], 'no Herdkeeping: nothing placed');
    const slot = {};
    const done = convertHomeStacks(rows, slot, { learned: [HERDKEEPING] });
    assert.deepEqual(done.map((d) => d.classTsid), ['magic_pig_stick', 'magic_chicken_stick']);
    assert.deepEqual(slot.sticks, [{ classTsid: 'magic_pig_stick', x: 400, distance: STICK_DISTANCE }, { classTsid: 'magic_chicken_stick', x: 600, distance: STICK_DISTANCE }]);
    assert.equal(rows[0].count, 1, 'the second Pig Stick: one of a kind here, so it stays a stack');
  });
});

/** A fake engine at home: the house's slots, its ground stacks, the pack (fake Pixi: js/textures.js reads globalThis.PIXI). */
globalThis.PIXI ||= fakePixi;
function homeEngine({ streetTsid = 'RH_HOME_INT', dropTsid = streetTsid, owned = true, inv = {}, learned = [HERDKEEPING, 'remoteherdkeeping_1'], world = {}, drops = {} } = {}) {
  const log = [];
  const e = {
    streetTsid,
    dropTsid,
    mode: 'solo',
    started: true,
    street: { tsid: streetTsid },
    worldW: 3000,
    player: { x: 400, y: 680 },
    platforms: [],
    groundY: 680,
    interactables: [],
    inv,
    pc: { energy: 50, mood: 50, imaginationUpgrades: [] },
    learnedSkills: learned,
    droppedItems: { streets: drops },
    homeContext: () => ({ inHome: true, owned }),
    visitedStreets: () => Object.keys(world),
    streetSlot: (id, t = streetTsid) => (((world[t] ||= {}).features ||= {})[id] ||= {}),
    entityLayer: new Display(),
    PIXI: fakePixi,
    register: (t) => { e.interactables.push(t); return t; },
    unregister: (t) => { e.interactables = e.interactables.filter((x) => x !== t); },
    transientInstance: () => false,
    param: () => null,
    toast: (m) => log.push(['toast', m]),
    pushActivity: (m) => log.push(['activity', typeof m === 'string' ? m : m?.base]),
    playSound() {},
    updateHud() {},
    save() {},
    setData() {},
    achievement: (c) => log.push(['event', c]),
    droppedItemsChanged() {},
    say() {},
    log,
    world,
  };
  return e;
}

describe('a Butterfly Milker in the house\'s back yard collects from the Butterfly beside it', () => {
  it('Drop in the house places it working; away from home it stays a stack and says where it works', () => {
    const e = homeEngine({ inv: { butterfly_milker: 2 } });
    const res = animalHusbandryFeature.packDrop('butterfly_milker', null, e);
    assert.deepEqual(res, { ok: true, classTsid: 'butterfly_milker', count: 1, own: true });
    assert.equal(e.inv.butterfly_milker, 1);
    assert.equal(e.world.RH_HOME_INT.features['animal-husbandry'].machines.length, 1);
    const away = homeEngine({ streetTsid: 'GLI2V0UN7RD1T2J', inv: { butterfly_milker: 1 } });
    assert.equal(animalHusbandryFeature.packDrop('butterfly_milker', null, away), null, 'an ordinary drop');
    assert.equal(away.inv.butterfly_milker, 1, 'game.js drops it as a stack');
    assert.deepEqual(away.log.find((l) => l[0] === 'toast'), ['toast', REMOTE_MACHINES.butterfly_milker.inoperable]);
  });

  it('the fifth milker in the house warns, counted over every floor; the Tower counts its own', () => {
    const world = {};
    const ground = homeEngine({ inv: { butterfly_milker: 9 }, world });
    for (let i = 0; i < 4; i += 1) animalHusbandryFeature.packDrop('butterfly_milker', null, ground);
    assert.ok(!ground.log.some((l) => l[0] === 'activity' && /Too many/.test(l[1])));
    const upstairs = homeEngine({ dropTsid: 'RH_HOME_FLOOR_1', inv: { butterfly_milker: 1 }, world });
    animalHusbandryFeature.packDrop('butterfly_milker', null, upstairs);
    assert.ok(upstairs.log.some((l) => l[0] === 'activity' && /^Warning: Too many milkers/.test(l[1])), 'the fifth in the house, upstairs');
    const tower = homeEngine({ dropTsid: 'RH_HOME_TOWER_2', inv: { butterfly_milker: 1 }, world });
    animalHusbandryFeature.packDrop('butterfly_milker', null, tower);
    assert.ok(!tower.log.some((l) => l[0] === 'activity' && /Too many/.test(l[1])), 'the Tower is a location of its own');
    const house = world.RH_HOME_INT.features['animal-husbandry'];
    assert.deepEqual(house.machines.map((m) => rowFloor(m)), [0, 0, 0, 0, 1], 'each keeps its floor');
    assert.deepEqual(house.tower.machines.map((m) => rowFloor(m)), [2]);
  });

  it('a milker upstairs works on every Butterfly in the house, the back yard\'s too; the Tower\'s milker leaves them alone', () => {
    const t = Date.now();
    const world = { RH_HOME_INT: { features: { 'animal-husbandry': {
      animals: [{ id: 'a1', classId: 'npc_butterfly', x: 350, homeX: 350, state: {} }],
      machines: [{ classTsid: 'butterfly_milker', x: 300, inside: 0, nextAt: t - 2 * 24 * MIN - MIN, floor: 1 }],
      tower: { animals: [], machines: [{ classTsid: 'butterfly_milker', x: 300, inside: 0, nextAt: t - 2 * 24 * MIN - MIN, floor: 3 }] },
    } } } };
    const e = homeEngine({ streetTsid: 'RH_HOME_EXT', world });
    animalHusbandryFeature._advanceHomes(e);
    const house = world.RH_HOME_INT.features['animal-husbandry'];
    assert.equal(house.machines[0].inside, 3, 'the upstairs milker milked the back yard\'s Butterfly');
    assert.equal(house.animals[0].state.lifePoints, 397);
    assert.equal(house.tower.machines[0].inside, 0, 'the Tower has no Butterfly');
  });

  it('your animals are drawn on their own floor only: one set free upstairs stays upstairs', () => {
    const world = { RH_HOME_INT: { features: { 'animal-husbandry': { animals: [
      { id: 'a1', classId: 'npc_piggy', x: 300, state: {} },
      { id: 'a2', classId: 'npc_chicken', x: 400, state: {}, floor: 1 },
      { id: 'a3', classId: 'npc_butterfly', x: 500, state: {}, floor: 2 },
    ] } } } };
    const at = (dropTsid) => {
      const e = homeEngine({ dropTsid, world });
      animalHusbandryFeature.onStreetClear();
      animalHusbandryFeature.onStreetEnter(e.street, e);
      return animalHusbandryFeature.pendingTargets(e).map((r) => r.classId);
    };
    assert.deepEqual(at('RH_HOME_INT'), ['npc_piggy'], 'the ground floor and back yard: the row from before, which names no floor');
    assert.deepEqual(at('RH_HOME_FLOOR_1'), ['npc_chicken']);
    assert.deepEqual(at('RH_HOME_FLOOR_2'), ['npc_butterfly']);
    assert.deepEqual(at('RH_HOME_TOWER_1'), [], 'the house\'s animals never show in the Tower');
    const feature = read('public/js/features/animal-husbandry-feature.js');
    assert.match(feature, /for \(const row of onFloor\(engine, s\.animals\)\) buildExtraAnimal\(engine, row\);/);
    assert.match(feature, /\/\/ Set free upstairs, it stays on that floor \(drawn there only\)\.\n\s+\.\.\.\(shown \? floorTag\(engine\) : \{\}\),/);
    // The back yard's animals keep out of the rooms: the house's wall (G1225, inc_homes.js 1425-1431).
    assert.match(feature, /wall: engine\.query\?\.\('homeAnimalWall', engine\) \?\? null,/);
  });

  it('a milker dropped in the back yard before is placed on load, starts then, fills from the Butterfly, the full flag once', () => {
    const t = Date.now();
    const world = { RH_HOME_INT: { features: { 'animal-husbandry': { animals: [{ id: 'a1', classId: 'npc_butterfly', x: 350, homeX: 350, state: {} }] } } } };
    const drops = { RH_HOME_INT: [{ id: 'w1', classTsid: 'butterfly_milker', count: 1, x: 420, y: 680, droppedAt: t - 3 * 24 * MIN - MIN }] };
    // Away from home (on the home street): the house's herd still runs.
    const e = homeEngine({ streetTsid: 'RH_HOME_EXT', world, drops });
    animalHusbandryFeature._advanceHomes(e);
    const house = world.RH_HOME_INT.features['animal-husbandry'];
    assert.deepEqual(house.machines.map((m) => [m.classTsid, m.x, m.inside]), [['butterfly_milker', 420, 0]], 'placed, and nothing for the time it lay there');
    assert.ok(house.machines[0].nextAt >= t + machineIntervalMs('butterfly_milker'));
    assert.equal(drops.RH_HOME_INT, undefined, 'the stack is gone from the ground (pruned), not lost: it is the machine');
    // Three rounds later it has three.
    house.machines[0].nextAt -= 3 * 24 * MIN;
    animalHusbandryFeature._advanceHomes(e);
    assert.equal(house.machines[0].inside, 3);
    assert.equal(house.animals[0].state.lifePoints, 397);
    // Days later it is full: the flag and the toast come once.
    house.machines[0].nextAt -= 200 * 24 * MIN;
    animalHusbandryFeature._advanceHomes(e);
    animalHusbandryFeature._advanceHomes(e);
    assert.equal(house.machines[0].inside, REMOTE_MACHINES.butterfly_milker.capacity);
    assert.equal(e.log.filter((l) => l[0] === 'event' && l[1] === 'butterfly_milker:full').length, 1);
    assert.equal(e.log.filter((l) => l[0] === 'toast' && l[1] === REMOTE_MACHINES.butterfly_milker.fullPrompt).length, 1);
  });

  it('online: a milker you dropped on your own shared floor before is claimed into your save, then placed; someone else\'s stays', () => {
    const claims = [];
    const e = homeEngine({ inv: {} });
    e.mode = 'multiplayer';
    e.collect = (name, tsid) => (name === 'sharedDroppedStacks' && tsid === 'RH_HOME_INT' ? [
      { id: 'dr-0000000000000001', classTsid: 'butterfly_milker', count: 1, x: 420, y: 680, by: { id: 7 } },
      { id: 'dr-0000000000000002', classTsid: 'meat_collector', count: 1, x: 900, y: 620, by: { id: 9 } },
      { id: 'dr-0000000000000003', classTsid: 'meat', count: 4, x: 500, y: 680, by: { id: 7 } },
    ] : []);
    e.query = (name, ...args) => {
      if (name === 'realtimeClient') return { me: { id: 7 } };
      if (name === 'claimSharedStack') {
        claims.push([args[0], args[1]]);
        // The site's answer sets it down in the save, where it lay.
        (e.droppedItems.streets.RH_HOME_INT ||= []).push({ id: 'w9', classTsid: 'butterfly_milker', count: 1, x: args[1].x, y: args[1].y, droppedAt: Date.now() });
        return { ok: true };
      }
      return null;
    };
    animalHusbandryFeature._advanceHomes(e);
    assert.deepEqual(claims, [['dr-0000000000000001', { tsid: 'RH_HOME_INT', x: 420, y: 680, on: null, into: null }]]);
    assert.deepEqual(e.world.RH_HOME_INT.features['animal-husbandry'].machines.map((m) => `${m.classTsid}@${m.x}`), ['butterfly_milker@420']);
    animalHusbandryFeature._advanceHomes(e);
    assert.equal(claims.length, 1, 'asked once');
  });
});

describe('nothing ticks twice: a home herd is advanceYard\'s alone', () => {
  it('the animal-mood feature leaves the house\'s and every home location\'s piggies to advanceYard', () => {
    const mood = read('public/js/features/animal-mood-feature.js');
    assert.match(mood, /\/\/ Ticks that fell due while you were away land at once\. A home location you own runs its own\n[^\n]*\n\s+if \(!herdHomeKey\(engine\)\) \{/);
    assert.match(mood, /function liveTicks\(engine\) \{\n\s+\/\/ A home location's herd is advanceYard's \(see adoptNew\)\.\n\s+if \(herdHomeKey\(engine\)\) return;/);
    assert.equal(typeof animalMoodFeature, 'object');
    const husbandry = read('public/js/features/animal-husbandry-feature.js');
    assert.match(husbandry, /for \(const key of herdPlaces\(engine\)\) advancePlace\(engine, key\);/);
  });
});

describe('visitors in the house see its sticks and machines, as on the home street', () => {
  it('the back yard answer keeps the sticks and machines (they carry no "b:" id)', () => {
    const view = normalizeYardView(bareBackYardAnswer({ place: 'yard', owner: 7, sticks: [{ classTsid: 'magic_butterfly_stick', x: 300 }], machines: [{ classTsid: 'butterfly_milker', x: 420 }], rocks: [], nodes: [], patches: [], mine: {} }));
    assert.deepEqual(yardFixtureRows(view).map((r) => `${r.classTsid}@${r.x}`), ['magic_butterfly_stick@300', 'butterfly_milker@420']);
  });
  it('the site reads them from the house\'s slot', { skip: skipSite }, () => {
    const save = { world: { streets: {
      RH_HOME_EXT: { features: { 'animal-husbandry': { machines: [{ classTsid: 'meat_collector', x: 1500 }] } } },
      RH_HOME_INT: { features: { 'animal-husbandry': { machines: [{ classTsid: 'butterfly_milker', x: 420, inside: 9 }, { classTsid: 'meat_collector', x: 200, floor: 1 }], sticks: [{ classTsid: 'magic_pig_stick', x: 300, distance: 100 }, { classTsid: 'magic_chicken_stick', x: 90, floor: 2 }], tower: { machines: [{ classTsid: 'piggy_feeder', x: 9 }] } } } },
    } } };
    const code = `foreach (['HomePool', 'HomeYard'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeYard as Y;
      $s = json_decode(${JSON.stringify(JSON.stringify(save))});
      $v = Y::backYardView(Y::rules(), $s, [], [], 0);
      echo json_encode(['street' => Y::machineRows($s), 'sticks' => $v['sticks'], 'machines' => $v['machines']]);`;
    const got = JSON.parse(execFileSync(PHP, ['-r', code]).toString());
    assert.deepEqual(got.street, [{ classTsid: 'meat_collector', x: 1500 }], 'the home street\'s, as before');
    assert.deepEqual(got.machines, [{ classTsid: 'butterfly_milker', x: 420 }], 'the house\'s ground floor and back yard (not upstairs, not the Tower); what it holds is not sent');
    assert.deepEqual(got.sticks, [{ classTsid: 'magic_pig_stick', x: 300, distance: 100 }]);
  });
});

// —— The real game, at Austin's desktop size (2880x1920 at scale 1.6: 1800 CSS px wide) ——

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

describe('the real game: the milker in the back yard fills', { skip: !playwright && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let chrome = null;
  let server = null;
  let base = '';
  let save = '';
  const ready = (tab) => tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });

  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'yard collectors test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(ROOT, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    // A real save with a home, standing in the house.
    const ctx = await chrome.browser.newContext({ viewport: { width: 1800, height: 1110 } });
    const tab = await ctx.newPage();
    await tab.goto(`${base}/play/?autostart=1&questoffer=off&homedemo=interior&resetgame=1`);
    await ready(tab);
    await tab.waitForFunction(() => JSON.parse(localStorage.getItem('groddle_player_state_v1') || '{}')?.systems?.home?.room === 'interior', null, { timeout: 30_000 });
    save = await tab.evaluate(() => localStorage.getItem('groddle_player_state_v1'));
    await ctx.close();
  }, { timeout: LOCK_WAIT_MS + 120_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('a Butterfly and a milker dropped in the back yard hours ago: placed on load at 0 of 80, then 1 a round (24 minutes) later', { timeout: 120_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1800, height: 1110 }, deviceScaleFactor: 1.6 });
    try {
      await ctx.addInitScript((s) => {
        if (sessionStorage.getItem('yardcolk-seeded')) return;
        sessionStorage.setItem('yardcolk-seeded', '1');
        const st = JSON.parse(s);
        const inside = (st.world.streets.RH_HOME_INT ||= {});
        inside.features ||= {};
        // The back yard is the house's left part (world x 0 to the house's left wall).
        inside.features['animal-husbandry'] = { seq: 1, animals: [{ id: 'a1', classId: 'npc_butterfly', x: 350, homeX: 350, state: {} }] };
        localStorage.setItem('groddle_player_state_v1', JSON.stringify(st));
        localStorage.setItem('groddle_dropped_items_v1', JSON.stringify({ version: 1, nextId: 2, streets: { RH_HOME_INT: [{ id: 'world-item-1', classTsid: 'butterfly_milker', count: 1, x: 420, y: 680, droppedAt: Date.now() - 3 * 60 * 60_000 }] } }));
        localStorage.setItem('groddle_player_location', JSON.stringify({ tsid: 'RH_HOME_INT', x: 500, y: 680, savedAt: Date.now() }));
      }, save);
      // The page's clock, so a 24-minute round can pass in the test (it runs on as normal until moved on).
      await ctx.clock.install();
      const tab = await ctx.newPage();
      await tab.goto(`${base}/play/?autostart=1&questoffer=off`);
      await ready(tab);
      const milker = () => tab.evaluate(() => (window.groddleQA.snapshot().interactables || []).filter((t) => t.classId === 'butterfly_milker').map((t) => t.label));
      await tab.waitForFunction(() => window.groddleQA?.snapshot?.().street?.tsid === 'RH_HOME_INT', null, { timeout: 20_000 });
      // The milker is drawn as a machine with its count, never as the ground stack it was.
      await tab.waitForFunction(() => (window.groddleQA.snapshot().interactables || []).some((t) => t.classId === 'butterfly_milker' && /\(\d+\/80\)/.test(t.label)), null, { timeout: 15_000 }).catch(() => {});
      assert.deepEqual(await milker(), ['Butterfly Milker (0/80)'], 'placed on load; nothing for the hours it lay there (no catch-up)');
      const left = await tab.evaluate(() => JSON.parse(localStorage.getItem('groddle_dropped_items_v1') || '{}').streets?.RH_HOME_INT || []);
      assert.equal(left.filter((r) => r.classTsid === 'butterfly_milker').length, 0, 'no milker stack left on the ground');
      // One round later, while you stand there, it has milked the Butterfly beside it.
      await tab.clock.fastForward('24:30');
      await tab.waitForFunction(() => (window.groddleQA.snapshot().interactables || []).some((t) => t.label === 'Butterfly Milker (1/80)'), null, { timeout: 20_000 });
      assert.deepEqual(await milker(), ['Butterfly Milker (1/80)'], 'and it fills as the rounds come');
    } finally {
      await ctx.close();
    }
  });
});
