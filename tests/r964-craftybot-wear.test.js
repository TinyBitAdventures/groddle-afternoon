/**
 * #964 (a): the Crafty Bot wears the tool it holds, as Glitch (npc_crafty_bot.js wearTool 3143-3186): a
 * floor tool wears its own points, the pack's copy is left alone, and a tool worn to 0 stays where it
 * lies, broken; the bot never deletes a tool. Austin 2026-12-04 ("craftywear": as Glitch). Online the owner's
 * floor is shared: the realtime server wears the stack (drops_wear.go ground_wear) and the site keeps its points
 * (LedgerDrop::wear); the client side is in tests/g1316-craftybot-shared-floor.test.js.
 * Run: node --test tests/r964-craftybot-wear.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { getToolCondition } from '../public/js/tools.js?v=efaa113d';

describe('#964 the Crafty Bot wears the tool it holds (npc_crafty_bot.js wearTool 3143-3186)', () => {
  let craftybotFeature;
  let homesFeature;
  before(async () => {
    ({ craftybotFeature } = await import('../public/js/features/craftybot-feature.js?v=b9662a25'));
    ({ homesFeature } = await import('../public/js/features/homes-feature.js?v=27300cfc'));
  });
  const fakeEngine = () => ({
    inv: { ore_grinder: 1 },
    pc: { xp: 0, imagination: 0 },
    toolState: {},
    groundY: 620,
    droppedItems: { version: 1, nextId: 10, streets: {} },
    learnedSkills: [],
    questState: { completed: [] },
    unlockedAchievements: [],
    param: () => null,
    save() {}, refreshPack() {}, refreshHomeScene() {}, droppedItemsChanged() {},
  });

  it('a floor Grinder wears its own points, the pack Grinder does not, and at 0 it stays, broken', () => {
    homesFeature.restore({ decor: { starterKit: true, placed: [] } });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300 });
    const engine = fakeEngine();
    const packBefore = getToolCondition(engine.toolState, 'ore_grinder').remaining;
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'ore_grinder', count: 1, x: 320, y: 620, points: [10] }];
    const world = craftybotFeature._world(engine);
    // #1628 (call 198 B): the pack's Grinder (full) counts beside the floor's, the house's found first.
    assert.equal(world.count('ore_grinder', { toolWear: 21 }), 1, 'the floor Grinder has 10 uses, by its own points: only the pack\'s counts');
    assert.equal(world.count('ore_grinder', { toolWear: 5 }), 2);
    assert.equal(world.find('ore_grinder', { toolWear: 5 }).id, 'world-item-3', 'the house first');
    assert.equal(world.find('ore_grinder', { toolWear: 21 }).id, 'ore_grinder', 'then the pack');
    assert.deepEqual(world.wear('ore_grinder', 4, 'world-item-3'), { broke: false });
    assert.deepEqual(engine.droppedItems.streets.RH_HOME_INT[0].points, [6]);
    assert.equal(getToolCondition(engine.toolState, 'ore_grinder').remaining, packBefore, 'the pack copy does not wear');
    assert.deepEqual(world.wear('ore_grinder', 20, 'world-item-3'), { broke: true });
    const st = engine.droppedItems.streets.RH_HOME_INT[0];
    assert.equal(st.count, 1, 'the broken Grinder stays on the floor');
    assert.deepEqual(st.points, [0]);
    assert.equal(engine.inv.ore_grinder, 1);
    assert.equal(getToolCondition(engine.toolState, 'ore_grinder').remaining, packBefore);
  });

  it('a new floor Grinder (no points yet) starts at its full capacity', () => {
    homesFeature.restore({ decor: { starterKit: true, placed: [] } });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300 });
    const engine = fakeEngine();
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-4', streetTsid: 'RH_HOME_INT', classTsid: 'ore_grinder', count: 1, x: 320, y: 620 }];
    const world = craftybotFeature._world(engine);
    const cap = getToolCondition(null, 'ore_grinder').capacity;
    world.wear('ore_grinder', 7, 'world-item-4');
    assert.deepEqual(engine.droppedItems.streets.RH_HOME_INT[0].points, [cap - 7]);
  });

  it('from the pack the bot wears the pack\'s copy (the tool it holds there)', () => {
    craftybotFeature.restore({ owned: true, where: 'pack' });
    const engine = fakeEngine();
    const before = getToolCondition(engine.toolState, 'ore_grinder').remaining;
    craftybotFeature._world(engine).wear('ore_grinder', 3, 'ore_grinder');
    assert.equal(getToolCondition(engine.toolState, 'ore_grinder').remaining, before - 3);
    assert.equal(engine.inv.ore_grinder, 1);
  });
});

describe('#964 online: the server and the site wear a tool on the owner\'s shared floor', () => {
  let repos;
  let phpMod;
  before(async () => {
    repos = await import('../tools/repos.mjs');
    phpMod = await import('./php.js');
  });

  it('the realtime server takes ground_wear from the owner only, on a tool, only down (drops_wear.go)', (t) => {
    if (!repos.HAS_SERVER) return t.skip('no groddle-afternoon-server checkout');
    const src = readFileSync(repos.serverPath('drops_wear.go'), 'utf8');
    assert.match(src, /owner := dropHomeOwner\(s\.Street\); owner <= 0 \|\| owner != cl\.ID\(\)/);
    assert.match(src, /cls\.Pts <= 0/);
    assert.match(src, /r := max\(0, from-msg\.Wear\)/);
    assert.match(readFileSync(repos.serverPath('drops.go'), 'utf8'), /r\.Handle\("ground_wear", m\.wearFrame\)/);
  });

  it('the site keeps the points: only the owner\'s floor, only down, a moved row is stale (LedgerDrop::mayWear)', (t) => {
    if (!repos.HAS_SITE || !phpMod.HAS_PHP) return t.skip('no site checkout or php');
    const php = (body) => JSON.parse(execFileSync(phpMod.PHP, ['-r', `require ${JSON.stringify(repos.SITE_DIR)} . '/src/LedgerDrop.php'; require ${JSON.stringify(repos.SITE_DIR)} . '/src/HomeKinds.php'; use Groddle\\Minn\\LedgerDrop; echo json_encode(${body});`]).toString());
    const row = (street, points) => `['status' => 'ground', 'street' => '${street}', 'points' => ${points}]`;
    assert.equal(php(`LedgerDrop::mayWear(${row('HOUSE-7', 30)}, 7, 30, 20)`), '');
    assert.equal(php(`LedgerDrop::mayWear(${row('HOUSE-7-1', 'null')}, 7, 100, 93)`), '', 'a new tool, from its capacity');
    assert.equal(php(`LedgerDrop::mayWear(${row('HOME-7', 30)}, 7, 30, 0)`), '', 'the home street, to 0');
    assert.equal(php(`LedgerDrop::mayWear(${row('TOWER-7-2', 30)}, 7, 30, 29)`), '');
    assert.equal(php(`LedgerDrop::mayWear(${row('HOUSE-7', 30)}, 9, 30, 20)`), 'place', 'a visitor');
    assert.equal(php(`LedgerDrop::mayWear(${row('LA5101HF7F429V', 30)}, 7, 30, 20)`), 'place', 'a public street');
    assert.equal(php(`LedgerDrop::mayWear(${row('HOUSE-7', 25)}, 7, 30, 20)`), 'stale');
    assert.equal(php(`LedgerDrop::mayWear(${row('HOUSE-7', 30)}, 7, 30, 30)`), 'bad', 'never up or level');
    assert.equal(php(`LedgerDrop::mayWear(${row('HOUSE-7', 30)}, 7, 30, -1)`), 'bad');
    assert.equal(php(`LedgerDrop::mayWear(['status' => 'taken', 'street' => 'HOUSE-7', 'points' => 30], 7, 30, 20)`), 'gone');
    assert.equal(php(`LedgerDrop::mayWear(null, 7, 30, 20)`), 'gone');
  });
});
