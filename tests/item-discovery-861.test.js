/**
 * #861: "whenever we got an item we'd never had before, there was a little woohoo sound and its
 * card flashed up. it came with some IMG." GSJS players/inc_items.js items_added 602-629: the first
 * of a class pays config.qurazy_rewards[level-1] iMG (mood bonus on) and sends get_item_info with
 * is_new and DISCOVER_USEFUL_NEW_ITEM; on newbie_island without Encyclopeddling an activity line;
 * suppress_discovery / no_discovery_dialog pay without the card. Austin 2026-12-01: count what each
 * player holds now as already seen.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  DISCOVERY_TEXT,
  NO_DISCOVERY_DIALOG,
  discoveryActivity,
  discoveryOutcome,
  discoveryXp,
  heldItemClasses,
  newClassesIn,
  normalizeDiscoveryState,
} from '../public/js/item-discovery.js?v=08946965';
import { HOME_KINDS, ROOM_KINDS } from '../public/js/home-kinds.js?v=e545624e';
import { itemDiscoveryFeature, resetItemDiscoveryForTests, scanForDiscoveries } from '../public/js/features/item-discovery-feature.js?v=299ac89f';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(`${root}${p}`, 'utf8');

function fakeEngine({ inv = {}, level = 1, street = 'GA5101HF7F429V5', tutorial = false, upgrades = [] } = {}) {
  const calls = { cards: [], activity: [], saves: 0 };
  return {
    calls,
    inv,
    pc: { level, imagination: 0, xp: 0, imaginationUpgrades: upgrades },
    streetTsid: street,
    started: true,
    param: () => null,
    query: (hook) => (hook === 'tutorialRunning' && tutorial ? true : null),
    setData() {},
    updateHud() {},
    refreshPack() {},
    save() { calls.saves += 1; },
    pushActivity(msg) { calls.activity.push(msg); },
    showItemDiscovery(rows) { calls.cards.push(rows); },
  };
}

function start(engine, slice = undefined) {
  resetItemDiscoveryForTests();
  itemDiscoveryFeature.restore(slice);
  itemDiscoveryFeature.stampOnce({ playerState: { inventory: { ...engine.inv } } }, engine);
  // The first load's window (before the start and 2 s after it) ends.
  itemDiscoveryFeature.onTick(0, 0, engine);
  itemDiscoveryFeature.onTick(300, 5000, engine);
}

describe('#861 discovering a useful new item: the rules (items_added 602-629)', () => {
  it('pays the Qurazy table for the level (config_base.js 263-324)', () => {
    assert.equal(discoveryXp(1), 10);
    assert.equal(discoveryXp(12), 75);
    assert.equal(discoveryXp(60), 915);
  });

  it('a card after the intro; nothing paid mid-intro off the island', () => {
    assert.deepEqual(discoveryOutcome('pickle', { level: 3 }), { pay: 20, show: 'card' });
    assert.deepEqual(discoveryOutcome('pickle', { introDone: false }), { pay: 0, show: 'none' });
  });

  it('Gentle Island: an activity line without Encyclopeddling, the card with it', () => {
    assert.deepEqual(discoveryOutcome('pickle', { introDone: false, onIsland: true }), { pay: 10, show: 'activity' });
    assert.deepEqual(discoveryOutcome('pickle', { introDone: false, onIsland: true, encyclopeddling: true }), { pay: 10, show: 'card' });
    assert.deepEqual(discoveryActivity('Pickle', 10), { base: `Pickle! ${DISCOVERY_TEXT.activity}`, effects: { xp: 10 } });
  });

  it('no_discovery_dialog and suppress_discovery pay the iMG but show no card', () => {
    assert.ok(NO_DISCOVERY_DIALOG.includes('faded_heart'));
    assert.deepEqual(discoveryOutcome('faded_heart'), { pay: 10, show: 'none' });
    assert.deepEqual(discoveryOutcome('wine_of_the_dead'), { pay: 10, show: 'none' });
    assert.deepEqual(discoveryOutcome('snail', { suppressed: true }), { pay: 10, show: 'none' });
  });

  it('only classes held above zero and not yet seen are new', () => {
    assert.deepEqual(newClassesIn({ apple: 2, grain: 0, pickle: 1 }, ['apple']), ['pickle']);
  });
});

describe('#861 seeding: what a save holds counts as seen (Austin 2026-12-01)', () => {
  it('reads the pack, house storage, furniture, cabinets, dropped stacks and gifts', () => {
    const held = heldItemClasses({
      playerState: {
        inventory: { apple: 3, grain: 0 },
        systems: {
          features: {
            homes: {
              decor: {
                storage: { furniture_chair: 1 },
                placed: [{ classTsid: 'furniture_cabinet', contents: [{ classTsid: 'cherry', count: 4 }], display: { classTsid: 'plank', count: 2 } }],
              },
            },
            gifts: { boxes: [{ items: [{ c: 'bun', n: 1 }] }] },
          },
        },
      },
      droppedItems: { streets: { HOME_1: [{ classTsid: 'meat', count: 5 }] } },
    });
    assert.deepEqual(held, ['apple', 'bag_gift_box', 'bun', 'cherry', 'furniture_cabinet', 'furniture_chair', 'meat', 'plank']);
  });

  it('reads every home a player has: each apartment, treehouse and model home, furniture and cabinets alike', () => {
    const room = (n) => ({ storage: { [`furniture_stored_${n}`]: 1 }, placed: [{ classTsid: `furniture_placed_${n}`, contents: [{ classTsid: `kept_${n}`, count: 1 }] }] });
    const homes = { decor: room('house') };
    const names = ['house'];
    for (const kind of ROOM_KINDS) {
      const { saved, savedRooms } = HOME_KINDS[kind];
      if (saved) { homes[saved] = room(kind); names.push(kind); }
      homes[savedRooms] = { 1: room(`${kind}_1`), 2: room(`${kind}_2`) };
      names.push(`${kind}_1`, `${kind}_2`);
    }
    const held = heldItemClasses({ playerState: { systems: { features: { homes } } } });
    assert.deepEqual(held, names.flatMap((n) => [`furniture_stored_${n}`, `furniture_placed_${n}`, `kept_${n}`]).sort());
    assert.deepEqual(heldItemClasses({ playerState: { systems: { features: { homes: { treehouseRooms: { 1: null, 2: 'x' }, modelRooms: [] } } } } }), [], 'a broken row is no room');
  });

  it('a save from before the record gets no card for anything it already holds', () => {
    const engine = fakeEngine({ inv: { apple: 3, cherry: 1 } });
    start(engine);
    assert.deepEqual(scanForDiscoveries(engine), []);
    assert.equal(engine.calls.cards.length, 0);
    assert.equal(engine.pc.imagination, 0);
  });

  it('what the first load hands over as the game starts is held, not found (the solo kit\'s bags)', () => {
    const engine = fakeEngine({ inv: { apple: 3 } });
    resetItemDiscoveryForTests();
    itemDiscoveryFeature.restore(undefined);
    itemDiscoveryFeature.stampOnce({ playerState: { inventory: { ...engine.inv } } }, engine);
    engine.inv.bag_bigger = 3;
    itemDiscoveryFeature.onTick(300, 1000, engine);
    itemDiscoveryFeature.onTick(300, 2500, engine);
    itemDiscoveryFeature.onTick(300, 3500, engine);
    assert.equal(engine.calls.cards.length, 0);
    assert.equal(itemDiscoveryFeature.itemSeen('bag_bigger'), true);
    engine.inv.pickle = 1;
    itemDiscoveryFeature.onTick(300, 4000, engine);
    assert.deepEqual(engine.calls.cards, [[{ cls: 'pickle', xp: 10 }]]);
  });

  it('a stamped save keeps its record and is never seeded again', () => {
    const engine = fakeEngine({ inv: { apple: 3, pickle: 1 } });
    resetItemDiscoveryForTests();
    itemDiscoveryFeature.restore({ stamped: true, itemsCollected: ['apple'] });
    itemDiscoveryFeature.stampOnce({ playerState: { inventory: { ...engine.inv } } }, engine);
    // No first-load window for a save already stamped: the Pickle is found at once.
    assert.deepEqual(scanForDiscoveries(engine).map((r) => r.cls), ['pickle']);
    assert.deepEqual(normalizeDiscoveryState(itemDiscoveryFeature.save()), { stamped: true, itemsCollected: ['apple', 'pickle'] });
  });
});

describe('#861 the feature: any path into the pack, once per class', () => {
  let engine;
  beforeEach(() => {
    engine = fakeEngine({ inv: { apple: 1 } });
    start(engine);
  });

  it('a new class pays its iMG and asks for the card once', () => {
    engine.inv.pickle = 1;
    itemDiscoveryFeature.onTick(300, 0, engine);
    assert.deepEqual(engine.calls.cards, [[{ cls: 'pickle', xp: 10 }]]);
    assert.equal(engine.pc.imagination, 10);
    assert.equal(engine.pc.xp, 10);
    // Dropped and picked back up: seen already.
    engine.inv.pickle = 0;
    itemDiscoveryFeature.onTick(300, 0, engine);
    engine.inv.pickle = 1;
    itemDiscoveryFeature.onTick(300, 0, engine);
    assert.equal(engine.calls.cards.length, 1);
    assert.equal(engine.pc.imagination, 10);
  });

  it('several new items at once share one card (the last on top)', () => {
    Object.assign(engine.inv, { pickle: 1, onion: 2, lemon: 1 });
    itemDiscoveryFeature.onTick(300, 0, engine);
    assert.equal(engine.calls.cards.length, 1);
    assert.deepEqual(engine.calls.cards[0].map((r) => r.cls), ['pickle', 'onion', 'lemon']);
    assert.equal(engine.pc.imagination, 30);
  });

  it('the Sloth\'s Snails pay without the card (npc_sloth.js 425)', () => {
    itemDiscoveryFeature.suppressDiscovery('snail');
    engine.inv.snail = 7;
    itemDiscoveryFeature.onTick(300, 0, engine);
    assert.equal(engine.calls.cards.length, 0);
    assert.equal(engine.pc.imagination, 10);
  });

  it('mid-tutorial before the island: counted, nothing paid', () => {
    const e = fakeEngine({ inv: {}, tutorial: true, street: 'NEWXP_NOWHERE' });
    start(e);
    e.inv.pickle = 1;
    itemDiscoveryFeature.onTick(300, 0, e);
    assert.equal(e.calls.cards.length, 0);
    assert.equal(e.calls.activity.length, 0);
    assert.equal(e.pc.imagination, 0);
    assert.equal(itemDiscoveryFeature.itemSeen('pickle'), true);
  });

  it('Gentle Island without Encyclopeddling: the activity line', () => {
    const e = fakeEngine({ inv: {}, tutorial: true, street: 'GA952QGCH3D31E2' });
    start(e);
    e.inv.pickle = 1;
    itemDiscoveryFeature.onTick(300, 0, e);
    assert.equal(e.calls.cards.length, 0);
    assert.equal(e.calls.activity.length, 1);
    assert.match(e.calls.activity[0].base, /! You discovered a useful new item$/);
  });
});

describe('#861 wiring', () => {
  it('the feature is registered and game.js stamps it and shows the card', () => {
    assert.match(read('public/js/features/index.js'), /FEATURES\.push\(itemDiscoveryFeature\)/);
    const game = read('public/game.js');
    assert.match(game, /features\.get\('item-discovery'\)\?\.stampOnce\(heldItemsSnapshot\(\), engine\)/);
    assert.match(game, /showItemDiscovery: \(items\) => showItemDiscovery\(items\)/);
    // The card waits in the screen queue (js/screen-queue.js) and plays the sound as it shows.
    assert.match(game, /for \(const r of rows\) \{\n\s+queueScreen\(\(\) => new Promise\(\(resolve\) => \{/);
    assert.match(game, /playSound\(DISCOVERY_SOUND/);
  });

  it('the Get Info window draws the new line, the slug and the burst', () => {
    const win = read('public/js/ui/item-info-window.js');
    assert.match(win, /DISCOVERY_TEXT\.header/);
    assert.match(win, /item-info-burst/);
    assert.match(win, /data-item-info-xp/);
    assert.equal(DISCOVERY_TEXT.header, 'You discover a useful new item!');
  });
});
