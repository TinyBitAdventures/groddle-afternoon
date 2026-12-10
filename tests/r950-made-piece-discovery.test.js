/**
 * #950 (desktop 1440x727, Your House): two never-made furniture pieces made with the Make window open;
 * only one showed the "new item" card. A made Construction Tool piece whose bonus style roll hits
 * (homes-feature.js bonusFurnitureUpgrade, on making_recipe in the same frame as the make) moved the only
 * one from the pack to furniture storage before item-discovery's 250 ms pack scan saw it: no card, no
 * iMG, and the class was never "collected". Glitch paid every class a make created (inc_items.js
 * 602-629 items_added). Austin (12-03): pay it like any make. Also his call: keep the "new item" line on
 * every card when several arrive at once (Glitch showed it only on the top one).
 * Run: node --test tests/r950-made-piece-discovery.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { itemDiscoveryFeature, resetItemDiscoveryForTests } from '../public/js/features/item-discovery-feature.js?v=98f46433';
import { homesFeature } from '../public/js/features/homes-feature.js?v=b9318da9';
import { ensureMakingItems, setRecipeCatalog } from '../public/js/making.js?v=c66d683f';

const root = fileURLToPath(new URL('..', import.meta.url));

function fakeEngine(inv) {
  const calls = { cards: [] };
  const engine = {
    calls, inv, pc: { level: 30, imagination: 0, xp: 0, imaginationUpgrades: ['furnituremaking_bonus_upgrade_1'] },
    streetTsid: 'RH_HOME_INT', started: true,
    param: (k) => (k === 'furnuproll' ? '0' : null),
    query: (hook, ...args) => (hook === 'discoverItem' ? itemDiscoveryFeature.discoverItem(...args) : null),
    homeOwned: () => true,
    setData() {}, updateHud() {}, refreshPack() {}, save() {}, pushActivity() {}, achievement() {},
    showItemDiscovery(rows) { calls.cards.push(rows); },
  };
  return engine;
}

let engine;
before(() => {
  setRecipeCatalog(JSON.parse(readFileSync(`${root}public/assets/content/recipes.json`, 'utf8')));
  ensureMakingItems();
});
beforeEach(() => {
  engine = fakeEngine({ construction_tool: 1 });
  resetItemDiscoveryForTests();
  itemDiscoveryFeature.restore(undefined);
  itemDiscoveryFeature.stampOnce({ playerState: { inventory: { ...engine.inv } } }, engine);
  itemDiscoveryFeature.onTick(0, 0, engine);
  itemDiscoveryFeature.onTick(300, 5000, engine);
});

describe('#950 a made piece the bonus style roll sends to storage', () => {
  it('two pieces made one after the other: both pay iMG, one card with both, the last on top (control)', () => {
    engine.inv.furniture_chair = 1;
    itemDiscoveryFeature.onTick(300, 0, engine);
    engine.inv.furniture_sidetable = 1;
    itemDiscoveryFeature.onTick(300, 0, engine);
    assert.ok(engine.pc.imagination > 0);
    assert.deepEqual(engine.calls.cards.flat().map((r) => r.cls), ['furniture_chair', 'furniture_sidetable']);
  });

  it('the roll hits in the same frame as the make: the piece is still paid, collected and shown', () => {
    engine.inv.furniture_chair = 1;
    homesFeature.onEvent('making_recipe:furniture_chair', 1, engine);
    assert.equal(engine.inv.furniture_chair, 0, 'the roll moved it to furniture storage');
    itemDiscoveryFeature.onTick(300, 0, engine);
    assert.equal(itemDiscoveryFeature.itemSeen('furniture_chair'), true, 'the made piece counts as collected');
    assert.ok(engine.pc.imagination > 0, 'its iMG is paid');
    assert.deepEqual(engine.calls.cards.flat().map((r) => r.cls), ['furniture_chair'], 'and its card shows');
  });

  it('every card of a batch keeps its new line (item-info-window openItem)', () => {
    const src = readFileSync(`${root}public/js/ui/item-info-window.js`, 'utf8');
    const open = src.slice(src.indexOf('function openItem('), src.indexOf('function openTrophy('));
    assert.doesNotMatch(open, /delete e\.discovery/, 'the cards behind Back keep theirs');
    assert.match(open, /if \(discovery\) entry\.discovery = \{ xp:/);
  });
});
