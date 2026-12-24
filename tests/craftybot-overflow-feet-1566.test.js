/**
 * #1566 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 1: "Drop at feet, as Glitch"): what
 * the Crafty Bot hands into the pack and the pack can't carry lands on the ground at the player's feet.
 * Until now it went to the magic rock (js/pack-slots.js: the rock holds what doesn't fit and gives it
 * back as room frees), so a bot working from the pack filled the Elemental Pouch again after every make.
 *
 * Glitch: craftDropItems (npc_crafty_bot.js 1098-1148) put what a pack bot held back with
 * container.createItem (1139), and the player's createItem (players/inc_items.js 275-290) left what
 * addItemStack could not take at this.x, this.y - 29 on the location; Collect's
 * distributeCraftedItems (1506-1520) used createItemFromSource (inc_items.js 521-560), the same rule.
 *
 * Online the drop is the player's Drop (drops-mp-feature sharedDrop: the realtime server's ground_drop,
 * the site's LedgerDrop): the pack gives the units up only on the server's answer; elsewhere they go
 * down as the player's own stack, the pack and the ground saved together. Nowhere to set them down,
 * they stay in the pack (the magic rock), so nothing is lost and nothing is made twice.
 * Run: node --test tests/craftybot-overflow-feet-1566.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = join(ROOT, 'public/assets/content/craftybot-specs.json');

const { craftybotFeature, overflowToFeet } = await import('../public/js/features/craftybot-feature.js?v=74bd5d43');
const cbMod = await import('../public/js/craftybot.js?v=6db47606');

/** A pack with `room[cls]` free units of each class (bags-feature packRoom), recording what it was asked. */
function fakeEngine({ room = {}, shared = null, inv = {}, player = { x: 900, y: 640 }, street = 'LA_TEST', dropOk = true } = {}) {
  const calls = { shared: [], own: [], saved: 0, activity: [] };
  const engine = {
    inv: { ...inv },
    pc: { xp: 0, imagination: 0 },
    toolState: {},
    groundY: 620,
    droppedItems: { version: 1, nextId: 10, streets: {} },
    learnedSkills: [],
    questState: { completed: [] },
    unlockedAchievements: [],
    player,
    streetTsid: street,
    param: () => null,
    save() {},
    refreshPack() {},
    refreshHomeScene() {},
    droppedItemsChanged() { calls.saved += 1; },
    pushActivity(line) { calls.activity.push(line); },
    query(hook, ...args) {
      if (hook === 'packRoom') {
        const [cls, n] = args;
        return Math.min(n, room[cls] ?? n);
      }
      if (hook === 'sharedDrop') {
        calls.shared.push(args[0]);
        return shared;
      }
      return null;
    },
    dropWorldStack(cls, n, x, y, points, tags, opts) {
      calls.own.push({ cls, n, x, y, merge: opts?.merge });
      return dropOk ? { ok: true, count: n } : { ok: false };
    },
  };
  return { engine, calls };
}

describe('#1566 the Crafty Bot\'s overflow lands at the player\'s feet', () => {
  before(() => cbMod.setCraftybotSpecs(JSON.parse(readFileSync(CATALOG, 'utf8')).specs));

  it('Glitch: a pack bot put back what it held with createItem, whose remainder went down at the player', () => {
    const bot = readFileSync(join(ROOT, '../glitch-GameServerJS/items/npc_crafty_bot.js'), 'utf8').split('\n');
    assert.match(bot[1138], /container\.createItem\(i, this\.queue\[this\.active_queue_index\]\.holder\['general'\]\[i\]\['count'\], false\);/);
    assert.match(bot[1514], /this\.owner\.createItemFromSource\(class_tsid, item_count, this, false\);/);
    const items = readFileSync(join(ROOT, '../glitch-GameServerJS/players/inc_items.js'), 'utf8').split('\n');
    assert.match(items[285], /remaining = this\.location\.createItem\(class_id, remaining, this\.x, this\.y-29, 100, this, props\);/);
  });

  it('a pack bot\'s leftover elements: what the pouch holds stays, the rest goes down at the feet (solo)', () => {
    craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
    const { engine, calls } = fakeEngine({ room: { element_red: 5 }, inv: { element_red: 4995 } });
    const world = craftybotFeature._world(engine);
    world.drop('element_red', 19, 0);
    // Held in the pack until the flush decides where the overflow goes.
    assert.equal(engine.inv.element_red, 4995 + 19);
    world.flush();
    assert.equal(engine.inv.element_red, 5000, 'the pouch is full, and no more');
    assert.deepEqual(calls.own, [{ cls: 'element_red', n: 14, x: 900, y: 640 - 29, merge: true }]);
    assert.equal(calls.saved, 1, 'the pack and the ground are saved together');
    assert.equal(calls.activity.length, 1);
    assert.match(calls.activity[0], /14 Red Elements/);
    assert.doesNotMatch(calls.activity[0], /[—–]/);
  });

  it('nothing over the cap: nothing goes down, nothing is said', () => {
    craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
    const { engine, calls } = fakeEngine({ room: { element_red: 100 } });
    const world = craftybotFeature._world(engine);
    world.drop('element_red', 19, 0);
    world.flush();
    assert.equal(engine.inv.element_red, 19);
    assert.deepEqual(calls.own, []);
    assert.deepEqual(calls.shared, []);
    assert.deepEqual(calls.activity, []);
  });

  it('many steps in one catch-up make one pile per class', () => {
    craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
    const { engine, calls } = fakeEngine({ room: { element_red: 0, element_blue: 0 } });
    const world = craftybotFeature._world(engine);
    world.drop('element_red', 19, 0);
    world.drop('element_red', 15, 0);
    world.drop('element_blue', 3, 0);
    world.flush();
    assert.deepEqual(calls.own.map((c) => [c.cls, c.n]), [['element_red', 34], ['element_blue', 3]]);
    assert.equal(engine.inv.element_red, 0);
    assert.equal(engine.inv.element_blue, 0);
  });

  it('Collect: what the pack can\'t carry goes down at the feet too', () => {
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300 });
    const { engine, calls } = fakeEngine({ room: { apple: 2 } });
    const world = craftybotFeature._world(engine);
    world.give('apple', 3);
    world.flush();
    assert.equal(engine.inv.apple, 2);
    assert.deepEqual(calls.own.map((c) => [c.cls, c.n]), [['apple', 1]]);
  });

  it('online: the server\'s drop takes it; the pack keeps it until the answer, so it can\'t also stay', () => {
    craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
    const { engine, calls } = fakeEngine({ room: { element_green: 0 }, shared: true });
    const world = craftybotFeature._world(engine);
    world.drop('element_green', 7, 0);
    world.flush();
    assert.deepEqual(calls.shared, [{ classTsid: 'element_green', count: 7, x: 900, y: 611, copy: null }]);
    assert.deepEqual(calls.own, [], 'not dropped twice');
    assert.equal(engine.inv.element_green, 7, 'the pack gives them up on the server\'s answer (drops-mp-feature apply)');
    assert.deepEqual(calls.activity, [], 'the server\'s answer says so, once');
  });

  it('nowhere to set it down: it stays in the pack (the magic rock), nothing lost', () => {
    craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
    for (const opts of [{ player: null }, { street: '' }, { dropOk: false }]) {
      const { engine, calls } = fakeEngine({ room: { element_red: 0 }, ...opts });
      const world = craftybotFeature._world(engine);
      world.drop('element_red', 12, 0);
      world.flush();
      assert.equal(engine.inv.element_red, 12, JSON.stringify(opts));
      assert.deepEqual(calls.activity, [], JSON.stringify(opts));
    }
  });

  it('a second flush drops nothing again (no repeat of the same overflow)', () => {
    craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
    const { engine, calls } = fakeEngine({ room: { element_red: 0 } });
    const world = craftybotFeature._world(engine);
    world.drop('element_red', 10, 0);
    world.flush();
    world.flush();
    assert.equal(calls.own.length, 1);
    assert.equal(engine.inv.element_red, 0);
  });

  it('overflowToFeet never sends more than the pack holds', () => {
    const { engine, calls } = fakeEngine({ inv: { element_red: 3 }, shared: true });
    assert.deepEqual(overflowToFeet(engine, 'element_red', 10), { count: 3, shared: true });
    assert.equal(calls.shared[0].count, 3);
    const none = fakeEngine({ inv: {} });
    assert.deepEqual(overflowToFeet(none.engine, 'element_red', 10), { count: 0, shared: false });
    assert.deepEqual(none.calls.shared, []);
  });

  it('the bot in the house still turns its leftover elements into iMG (craftDropItems 1130-1133)', () => {
    const src = readFileSync(join(ROOT, 'public/js/craftybot.js'), 'utf8');
    assert.ok(src.includes('if (world.inLocation && ELEMENT_SET.has(cls)) {\n        world.imagination?.(h.count / 20);'));
  });
});
