/**
 * #979: the Crafty-bot at home never found what lay inside bags. craftybot-feature locationRows listed the
 * floor's stacks, the Storage Display Boxes and the cabinets' slots, never a bag's contents, and the
 * Fuel Cell search uses the same list.
 * Glitch's bot searched the whole location including bags (npc_crafty_bot.js 1918-1926:
 * container.find_items_including_bags, Storage Display Boxes first), and that search goes into every
 * bag in it (location.js 2133-2189, bag.js 615-668 findItemClass: nested bags, not hidden ones).
 * The remake's stored bags hold no bags (world-items cleanContents, home-storage cleanHeld), so the
 * bags are a dropped bag on the floor and a bag in a cabinet's slot, on every floor of the house.
 * A bag that holds things is not itself an ingredient here (taking it would lose what it holds).
 * Run: node --test tests/craftybot-bags-979.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = join(ROOT, 'public/assets/content/craftybot-specs.json');

const { craftybotFeature } = await import('../public/js/features/craftybot-feature.js?v=12a8aa49');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=1544396c');
const cbMod = await import('../public/js/craftybot.js?v=66088a11');

function fakeEngine(extra = {}) {
  return {
    inv: {},
    pc: { xp: 0, imagination: 0 },
    toolState: {},
    groundY: 620,
    droppedItems: { version: 1, nextId: 10, streets: {} },
    learnedSkills: [],
    questState: { completed: [] },
    unlockedAchievements: [],
    param: () => null,
    save() {},
    refreshPack() {},
    refreshHomeScene() {},
    droppedItemsChanged() {},
    ...extra,
  };
}

describe('#979 the Crafty-bot finds what lies inside bags at home', () => {
  before(() => cbMod.setCraftybotSpecs(JSON.parse(readFileSync(CATALOG, 'utf8')).specs));

  it('Glitch searched inside bags, not hidden ones (the source lines this follows)', () => {
    const bot = readFileSync(join(ROOT, '../glitch-GameServerJS/items/npc_crafty_bot.js'), 'utf8').split('\n');
    assert.match(bot[1920], /container\.find_items_including_bags\(find_item, find_args\)/);
    const bag = readFileSync(join(ROOT, '../glitch-GameServerJS/items/bag.js'), 'utf8');
    assert.match(bag, /if \(it\.is_bag && !it\.isHidden\)\{\n\t\t\t\tvar tmp = items\.concat\(it\.findItemClass\(class_tsid, args\)\);/);
  });

  it('a dropped bag on the floor and a bag in a cabinet: counted, found, taken from', () => {
    const contents = Array(32).fill(null);
    contents[3] = { classTsid: 'bag_generic', count: 1, contents: [{ classTsid: 'milk_butterfly', count: 2 }, { classTsid: 'knife_and_board', count: 1, points: [40] }] };
    homesFeature.restore({ decor: { starterKit: true, placed: [{ id: 9, classTsid: 'bag_furniture_cabinet', x: 700, y: 560, contents }] } });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300 });
    const engine = fakeEngine();
    engine.droppedItems.streets.RH_HOME_INT = [
      { id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'bag_bigger_gray', count: 1, x: 340, y: 620, contents: [{ classTsid: 'milk_butterfly', count: 3 }, { classTsid: 'fuel_cell', count: 1 }] },
    ];
    const world = craftybotFeature._world(engine);
    assert.equal(world.count('milk_butterfly'), 5, 'both bags');
    assert.equal(world.count('knife_and_board', { toolWear: 1 }), 1, 'a tool in a bag, by its own wear');
    assert.equal(world.count('bag_bigger_gray'), 0, 'a bag holding things is not an ingredient');
    // The Cheese Plate job (3 Butterfly Milks and a Knife & Board): nothing missing.
    const seq = cbMod.buildSequence(world, cbMod.craftybotSpec('cheese_plate'), 1);
    const last = seq[seq.length - 1].data;
    assert.deepEqual(last.missing_ingredients, {});
    assert.deepEqual(last.missing_tools, {});
    // The Fuel Cell search reads the same list.
    assert.ok(world.fuelCell(), 'the Fuel Cell in the dropped bag');
    // Nearest first (no Storage Display Box here): the dropped bag at 340.
    const found = world.find('milk_butterfly');
    assert.ok(found, 'found inside a bag');
    assert.equal(world.take(found.id, 'milk_butterfly', 9), 3);
    const floorBag = engine.droppedItems.streets.RH_HOME_INT[0];
    assert.deepEqual(floorBag.contents, [{ classTsid: 'fuel_cell', count: 1 }], 'the bag stays, with the rest inside');
    const next = world.find('milk_butterfly');
    assert.equal(world.take(next.id, 'milk_butterfly', 1), 1);
    const cabBag = homesFeature._state().houseDecor.placed[0].contents[3];
    assert.equal(cabBag.contents[0].count, 1);
    const tool = world.find('knife_and_board', { toolWear: 1 });
    assert.deepEqual(world.wear('knife_and_board', 1, tool.id), { broke: false });
    assert.deepEqual(cabBag.contents[1].points, [39], 'the copy in the bag wears, not the pack tool');
    assert.equal(world.take(next.id, 'milk_butterfly', 5), 1);
    assert.deepEqual(cabBag.contents.map((c) => c.classTsid), ['knife_and_board'], 'emptied rows leave the bag');
  });

  it('Storage Display Boxes first, then the bags', () => {
    homesFeature.restore({ decor: { starterKit: true, placed: [{ id: 7, classTsid: 'bag_furniture_sdb', x: 1200, y: 560, display: { classTsid: 'cherry', count: 2 } }] } });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300 });
    const engine = fakeEngine();
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-5', streetTsid: 'RH_HOME_INT', classTsid: 'bag_generic', count: 1, x: 310, y: 620, contents: [{ classTsid: 'cherry', count: 4 }] }];
    const world = craftybotFeature._world(engine);
    assert.equal(world.count('cherry'), 6);
    assert.equal(world.find('cherry').id, 'sdb:7');
  });

  it('on the home street too, a bag dropped there', () => {
    homesFeature.restore({ decor: { starterKit: true, placed: [] } });
    craftybotFeature.restore({ owned: true, where: 'street', x: 300 });
    const engine = fakeEngine();
    engine.droppedItems.streets.RH_HOME_EXT = [{ id: 'world-item-6', streetTsid: 'RH_HOME_EXT', classTsid: 'bag_generic', count: 1, x: 500, y: 620, contents: [{ classTsid: 'cherry', count: 4 }] }];
    const world = craftybotFeature._world(engine);
    assert.equal(world.count('cherry'), 4);
    assert.equal(world.take(world.find('cherry').id, 'cherry', 2), 2);
    assert.deepEqual(engine.droppedItems.streets.RH_HOME_EXT[0].contents, [{ classTsid: 'cherry', count: 2 }]);
  });
});
