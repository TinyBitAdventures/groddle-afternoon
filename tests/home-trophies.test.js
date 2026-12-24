/**
 * Report 99: a trophy can be found and displayed at home through Decorate (js/home-trophies.js,
 * js/home-decor.js). Source: players/inc_furniture.js furniture_migrate_trophies 176-198,
 * items/trophy_*.js verbs.drop 72-100 and canDrop, bag_furniture_sdb.js 631, DecorateModel.as.
 * Source checks skip without the tinyspeck clones beside the game.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TROPHY_DECOR, TROPHY_FIND_TEXT, TROPHY_WHERE_TEXT, trophyGotText, isTrophyDecor, placedTrophies, trophyOfBadge } from '../public/js/home-trophies.js?v=32b2753f';
import {
  createHomeDecorState,
  displayDeposit,
  displayRefusal,
  flipFurniture,
  furnitureDef,
  INTERIOR,
  isFurniture,
  listPlaceable,
  moveFurniture,
  normalizeHomeDecorState,
  pickUpFurniture,
  placeFurniture,
  renderOrder,
  stackSurfaceAt,
  surfaceHeight,
} from '../public/js/home-decor.js?v=31af6a7f';
import { cabinetRefusal } from '../public/js/home-storage.js?v=e347572d';
import { canSellClass } from '../public/js/home-street-mp.js?v=17f66985';
import { filterTiles, furniturePane, trayFilters } from '../public/js/ui/home-builder.js?v=51e69495';
import { hasUpgrades, upgradeVerb } from '../public/js/furniture-upgrades.js?v=1deb2b4f';
import { NO_SLOT_CLASSES } from '../public/js/pack-slots-data.js?v=27047263';
import { layoutPack, takesNoSlot } from '../public/js/pack-slots.js?v=e6d9c845';
import { WORLD_ART } from '../public/js/world-art-list.js?v=31328d91';
import { homeTrophyCount, isTrophyClass } from '../public/js/features/item-verbs-feature.js?v=d13b3853';
import { homesFeature } from '../public/js/features/homes-feature.js?v=d588f952';
import { planStreetTrophies } from '../public/js/street-jobs.js?v=8e4182cf';
import { planEggTrophy } from '../public/js/seasons.js?v=f56d18d5';
import { collectionTrophiesFeature as collection } from '../public/js/features/collection-trophies-feature.js?v=2cee48c8';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=bbd80ba1';
import { applyAchievementProgress, createAchievementState } from '../public/js/achievements.js?v=080a823a';

const here = dirname(fileURLToPath(import.meta.url));
const GS = join(here, '../../glitch-GameServerJS');
const hasGsjs = existsSync(join(GS, 'items/trophy_gem.js'));
const GEM = 'trophy_gem';
/** Round trip as a save does. */
const reload = (decor) => normalizeHomeDecorState(JSON.parse(JSON.stringify(decor)));
/**
 * #1539 (f8fce9ee462): every home has a Light Switch ready in Decorate's tray (js/home-light-switch.js switchesReady),
 * with no pack copy and nothing stored; tests/home-light-switch-1539.test.js checks that. These trophy checks look
 * past it, and `placeable` fails if anything else ever appears unasked.
 */
const LIGHT_SWITCH = 'furniture_light_switch';
const placeable = (decor, inv) => {
  const rows = listPlaceable(decor, inv);
  const sw = rows.filter((r) => r.classTsid === LIGHT_SWITCH);
  assert.ok(sw.length === 1 && !sw[0].packed, 'the Light Switch is ready in the tray, from no pack');
  return rows.filter((r) => r.classTsid !== LIGHT_SWITCH);
};
const copies = (decor, inv, cls) => (inv[cls] || 0) + (decor.storage[cls] || 0) + decor.placed.filter((r) => r.classTsid === cls).length;

// G982: Pot's Cornucopia (ours, the Feast Bringer keepsake) shows the same way; tests/pot-luck-feast.test.js checks it.
const SOURCE_TROPHIES = Object.fromEntries(Object.entries(TROPHY_DECOR).filter(([cls]) => cls !== 'pots_cornucopia'));

describe('the eighteen trophies', () => {
  it('are the original\'s classes, names and words', { skip: !hasGsjs }, () => {
    const classes = readdirSync(join(GS, 'items')).filter((f) => /^trophy_.*\.js$/.test(f) && !/_piece\d|^trophy_base/.test(f)).map((f) => f.replace('.js', ''));
    assert.deepEqual(Object.keys(SOURCE_TROPHIES).sort(), classes.sort());
    for (const cls of classes) {
      const src = readFileSync(join(GS, 'items', `${cls}.js`), 'utf8');
      assert.equal(TROPHY_DECOR[cls].label, /var name_single = "([^"]*)"/.exec(src)[1], cls);
      assert.equal(TROPHY_DECOR[cls].desc, /var description = "((?:[^"\\]|\\.)*)"/.exec(src)[1].replace(/\\"/g, '"'), cls);
    }
  });

  it('each has its own CC0 world frame and tray icon, at the frame\'s size', () => {
    assert.equal(Object.keys(SOURCE_TROPHIES).length, 18);
    for (const [cls, def] of Object.entries(SOURCE_TROPHIES)) {
      assert.deepEqual([def.art.w, def.art.h], WORLD_ART[cls]['1'], cls);
      assert.ok(existsSync(join(here, '../public', def.art.path)), def.art.path);
      assert.ok(existsSync(join(here, '../public/assets/sprites/icons', `${cls}.webp`)), cls);
      assert.equal(isTrophyClass(cls), true);
    }
    assert.equal(isTrophyDecor('trophy_street_creator_wood_piece1'), false);
    assert.equal(furnitureDef('trophy_street_creator_wood_piece1'), null);
    assert.equal(isFurniture('furniture_chair'), true);
  });

  it('every badge that gives one names it; the Badges line has no em-dash', () => {
    assert.equal(trophyOfBadge('collection_gems'), GEM);
    assert.equal(trophyOfBadge('collection_egg_hunter'), 'trophy_egghunt');
    assert.equal(trophyOfBadge('collection_street_creator_wood'), 'trophy_street_creator_wood');
    assert.equal(trophyOfBadge('fine_friend'), null);
    assert.doesNotMatch(TROPHY_FIND_TEXT, /—/);
    // The line giving a trophy says where it went: it never shows in the pack (report 2026-11-08).
    assert.equal(trophyGotText('You got the Gem Trophy!'), `You got the Gem Trophy! ${TROPHY_WHERE_TEXT}`);
    assert.match(TROPHY_WHERE_TEXT, /Decorate/);
    assert.doesNotMatch(TROPHY_WHERE_TEXT, /—|Glitch/);
  });

  it('still takes no pack slot: the Decorate tray is where it shows', () => {
    for (const cls of Object.keys(SOURCE_TROPHIES)) assert.ok(NO_SLOT_CLASSES.has(cls) && takesNoSlot(cls), cls);
    const layout = layoutPack({ [GEM]: 1 }, null, {});
    assert.equal(JSON.stringify(layout).includes(GEM), false);
    assert.equal(furniturePane(GEM), 'trophies');
    const rows = placeable(createHomeDecorState(), { [GEM]: 1, trophy_street_creator_rock: 1 });
    assert.deepEqual(rows.map((r) => r.classTsid).sort(), [GEM, 'trophy_street_creator_rock']);
    assert.deepEqual(trayFilters(rows).map((f) => f.label), ['2 furniture items', '2 trophies']);
    assert.equal(filterTiles(rows, 'trophies').length, 2);
  });
});

describe('placing one and picking it back up', () => {
  it('a save holding a trophy in its pack count places it with no migration, and never has two', () => {
    const decor = createHomeDecorState();
    const inv = { [GEM]: 1 };
    assert.deepEqual(placeable(decor, inv).map((r) => [r.classTsid, r.total]), [[GEM, 1]]);
    const placed = placeFurniture(decor, inv, GEM, { x: 500 });
    assert.equal(placed.ok, true);
    assert.equal(inv[GEM], 0);
    assert.equal(copies(decor, inv, GEM), 1);
    assert.deepEqual(placeable(decor, inv), [], 'none left to place');
    assert.equal(placeFurniture(decor, inv, GEM, { x: 600 }).ok, false);
    // Saved and loaded where it stands.
    const loaded = reload(decor);
    assert.equal(loaded.placed.length, 1);
    assert.equal(loaded.placed[0].classTsid, GEM);
    assert.equal(loaded.placed[0].x, placed.item.x);
    // Picked up: into furniture storage, as a piece of furniture does, and saved there too.
    const up = pickUpFurniture(loaded, loaded.placed[0].id);
    assert.equal(up.ok, true);
    assert.equal(copies(loaded, inv, GEM), 1);
    const again = reload(loaded);
    assert.equal(again.storage[GEM], 1);
    assert.deepEqual(placeable(again, inv).map((r) => [r.classTsid, r.stored, r.packed]), [[GEM, 1, 0]]);
    assert.equal(placeFurniture(again, inv, GEM, { x: 700 }).ok, true);
    assert.equal(copies(again, inv, GEM), 1);
  });

  it('stands on a table under it, and comes back with the table', () => {
    const decor = createHomeDecorState();
    const inv = { furniture_table: 1, [GEM]: 1 };
    const table = placeFurniture(decor, inv, 'furniture_table', { x: 600 });
    const gem = placeFurniture(decor, inv, GEM, { x: 600 });
    assert.equal(gem.item.on, table.item.id);
    assert.ok(gem.item.y < table.item.y);
    const up = pickUpFurniture(decor, table.item.id);
    assert.deepEqual(up.lifted.sort(), ['furniture_table', GEM].sort());
    assert.equal(copies(decor, inv, GEM), 1);
  });

  it('it is no furniture: no price, no style, no flip, nothing rests on it', () => {
    const decor = createHomeDecorState();
    const inv = { [GEM]: 1, furniture_tabledeco: 1 };
    const gem = placeFurniture(decor, inv, GEM, { x: 500 });
    assert.equal(canSellClass(GEM), false);
    assert.equal(hasUpgrades(GEM), false);
    assert.equal(upgradeVerb(gem.item), null);
    assert.equal(flipFurniture(decor, gem.item.id).ok, false);
    const deco = placeFurniture(decor, inv, 'furniture_tabledeco', { x: 500 });
    assert.equal(deco.item.on, null);
  });

  it('a cabinet and a Storage Display Box refuse it (bag_furniture_cabinet.js 440, bag_furniture_sdb.js 631)', () => {
    assert.equal(cabinetRefusal(GEM, { noSlot: NO_SLOT_CLASSES.has(GEM) || isFurniture(GEM) })?.reason, 'cant');
    const box = { id: 1, classTsid: 'bag_furniture_sdb' };
    assert.equal(displayRefusal(box, GEM)?.reason, 'bad_item');
    const decor = createHomeDecorState();
    const inv = { bag_furniture_sdb: 1, [GEM]: 1 };
    const sdb = placeFurniture(decor, inv, 'bag_furniture_sdb', { x: 500 });
    assert.equal(displayDeposit(decor, inv, sdb.item.id, GEM, 1).ok, false);
    assert.equal(inv[GEM], 1);
  });
});

describe('report #203: a trophy on a wall shelf (HandOfDecorator.as 960-965, 2222-2223; items/furniture_shelf.js 387)', () => {
  const shelfTop = (shelf) => shelf.y - surfaceHeight('furniture_shelf', shelf.upgradeId);

  it('goes on the shelf under the pointer, the line ordinary items rest on', () => {
    const decor = createHomeDecorState();
    const inv = { furniture_shelf: 1, [GEM]: 1 };
    const shelf = placeFurniture(decor, inv, 'furniture_shelf', { x: 400, y: 420 }).item;
    const gem = placeFurniture(decor, inv, GEM, { x: 410, y: shelfTop(shelf) - 30 }).item;
    assert.equal(gem.on, shelf.id);
    assert.equal(gem.y, shelfTop(shelf));
    assert.deepEqual(stackSurfaceAt(decor, 410, shelfTop(shelf) - 30), { x: 410, y: gem.y, on: shelf.id }, 'the same rest as a dropped stack');
    // Drawn over the shelf (wall pieces draw before floor-slot pieces).
    const order = renderOrder(decor).map((r) => r.id);
    assert.ok(order.indexOf(gem.id) > order.indexOf(shelf.id));
  });

  it('under the shelf it goes to the table or the floor below the pointer', () => {
    const decor = createHomeDecorState();
    const inv = { furniture_shelf: 1, furniture_table: 1, [GEM]: 2 };
    const shelf = placeFurniture(decor, inv, 'furniture_shelf', { x: 600, y: 380 }).item;
    const table = placeFurniture(decor, inv, 'furniture_table', { x: 600, y: INTERIOR.floorY }).item;
    const tableTop = table.y - surfaceHeight('furniture_table', table.upgradeId);
    assert.ok(tableTop > shelfTop(shelf) + 40, 'the table stands well under the shelf');
    const onTable = placeFurniture(decor, inv, GEM, { x: 600, y: shelf.y + 20 }).item;
    assert.equal(onTable.on, table.id);
    assert.equal(onTable.y, tableTop);
    moveFurniture(decor, onTable.id, { x: 600, y: shelfTop(shelf) - 10 });
    assert.equal(onTable.on, shelf.id, 'moved up onto the shelf');
    moveFurniture(decor, onTable.id, { x: 900, y: 300 });
    assert.equal(onTable.on, null, 'nothing under it: the floor');
    assert.equal(onTable.y, INTERIOR.floorY);
  });

  it('moves with the shelf, comes back with it, and keeps its place through a save', () => {
    const decor = createHomeDecorState();
    const inv = { furniture_shelf: 1, [GEM]: 1 };
    const shelf = placeFurniture(decor, inv, 'furniture_shelf', { x: 400, y: 420 }).item;
    const gem = placeFurniture(decor, inv, GEM, { x: 380, y: shelfTop(shelf) - 5 }).item;
    const again = reload(decor);
    const back = again.placed.find((r) => r.id === gem.id);
    assert.deepEqual({ x: back.x, y: back.y, on: back.on }, { x: gem.x, y: gem.y, on: shelf.id });
    moveFurniture(decor, shelf.id, { x: 520, y: 380 });
    assert.equal(gem.x, 500);
    assert.equal(gem.y, shelfTop(shelf));
    assert.equal(gem.on, shelf.id);
    const up = pickUpFurniture(decor, shelf.id);
    assert.deepEqual(up.lifted.sort(), ['furniture_shelf', GEM].sort());
    assert.equal(copies(decor, inv, GEM), 1);
  });

  it('a Tabletop Decoration rests on a wall shelf (#815, furniture_placed_normally); a small one stays on floor pieces', () => {
    const decor = createHomeDecorState();
    const inv = { furniture_shelf: 1, furniture_tabledeco: 1, furniture_smalltabledeco: 1 };
    const shelf = placeFurniture(decor, inv, 'furniture_shelf', { x: 400, y: 420 }).item;
    const deco = placeFurniture(decor, inv, 'furniture_tabledeco', { x: 400, y: shelfTop(shelf) - 10 }).item;
    assert.equal(deco.on, shelf.id);
    const small = placeFurniture(decor, inv, 'furniture_smalltabledeco', { x: 400, y: shelfTop(shelf) - 10 }).item;
    assert.notEqual(small.on, shelf.id);
  });
});

describe('Humble Bragger (locations/home.js 46-50, trophy_base verbs.drop 94-98)', () => {
  it('counts placed trophies with dropped ones', () => {
    assert.equal(homeTrophyCount({}, 11), 11);
    assert.equal(placedTrophies([{ placed: [{ classTsid: GEM }, { classTsid: 'furniture_chair' }] }, { placed: [{ classTsid: 'trophy_gas' }] }, null]), 2);
  });

  it('the house counts on every floor, the Tower does not, and storage is held but not on show', () => {
    const decor = createHomeDecorState();
    const inv = { [GEM]: 1, trophy_gas: 1, trophy_fruit: 1 };
    placeFurniture(decor, inv, GEM, { x: 500 });
    const upper = createHomeDecorState();
    placeFurniture(upper, inv, 'trophy_gas', { x: 500 });
    const tower = createHomeDecorState();
    placeFurniture(tower, inv, 'trophy_fruit', { x: 500 });
    decor.storage.trophy_spice = 1;
    homesFeature.restore({ decor, floors: { upper: [upper], pending: null }, towerDecor: [tower] }, { param: () => null, setData() {}, inv: {} });
    assert.equal(homesFeature.homeTrophiesPlaced(), 2);
    assert.equal(homesFeature.homeFurnitureHeld(GEM), 1);
    assert.equal(homesFeature.homeFurnitureHeld('trophy_gas'), 1);
    assert.equal(homesFeature.homeFurnitureHeld('trophy_fruit'), 1);
    assert.equal(homesFeature.homeFurnitureHeld('trophy_spice'), 1);
    assert.equal(homesFeature.homeFurnitureHeld('trophy_bubble'), 0);
    homesFeature.restore({}, { param: () => null, setData() {}, inv: {} });
  });
});

describe('a trophy that has left the pack is not given again', () => {
  before(async () => {
    await loadContentCatalogsFromDir(join(here, '../public/assets/content'));
  });
  const engineFor = (held) => {
    const achieve = createAchievementState();
    return {
      started: true,
      inv: {},
      pc: { imaginationUpgrades: [] },
      unlockedAchievements: ['collection_gems'],
      achievement: (c, n = 1) => applyAchievementProgress(achieve, c, n, {}),
      resetAchievementCounter() {},
      pushActivity() {},
      save() {},
      refreshPack() {},
      setData() {},
      param: () => null,
      query: (hook, cls) => (hook === 'homeFurnitureHeld' ? held(cls) : null),
    };
  };

  it('a collection badge: settled once with the trophy in the pack, then placed, then reloaded', () => {
    collection.restore({ given: [] });
    let onShow = 0;
    const engine = engineFor(() => onShow);
    engine.inv[GEM] = 1;
    collection.onTick(16, 1e9, engine);
    assert.deepEqual(collection.save().given, ['collection_gems']);
    assert.equal(engine.inv[GEM], 1);
    engine.inv[GEM] = 0;
    onShow = 1;
    collection.onTick(16, 2e9, engine);
    assert.equal(engine.inv[GEM], 0);
    collection.restore(JSON.parse(JSON.stringify(collection.save())));
    collection.onTick(16, 3e9, engine);
    assert.equal(engine.inv[GEM], 0);
  });

  it('a collection badge with no record yet: one standing in the house settles it without a second', () => {
    collection.restore({ given: [] });
    const engine = engineFor((cls) => (cls === GEM ? 1 : 0));
    collection.onTick(16, 4e9, engine);
    assert.deepEqual(collection.save().given, ['collection_gems']);
    assert.equal(engine.inv[GEM] || 0, 0);
    collection.restore({ given: [] });
  });

  it('Street Creator and Egg Hunter keep their own record, whatever the pack holds', () => {
    assert.deepEqual(planStreetTrophies({ trophiesGranted: ['rock'] }, ['collection_street_creator_rock'], () => 0), []);
    assert.equal(planEggTrophy({ trophyGiven: true }, ['collection_egg_hunter'], () => 0), null);
  });
});

describe('#652: Pot\'s Cornucopia is the size of Glitch\'s Cornucopia of Crops', () => {
  it('drawn at cornucopia_crops\' own size (position w 95, h 82; adjusted_scale 1), not 1.7x', async () => {
    const { WORLD_ART } = await import('../public/js/world-art-list.js?v=31328d91');
    const art = TROPHY_DECOR.pots_cornucopia.art;
    assert.deepEqual([art.w, art.h], WORLD_ART.cornucopia_crops['1']);
    assert.deepEqual(WORLD_ART.pots_cornucopia['1'], WORLD_ART.cornucopia_crops['1']);
    // About twice a music trophy, as in Glitch (trophy_music_d_blue.js position w 50, h 49).
    const music = TROPHY_DECOR.trophy_music_d_blue.art;
    assert.ok(art.w / music.w < 2.1 && art.h / music.h < 1.8, `${art.w}x${art.h} beside ${music.w}x${music.h}`);
  });
});
