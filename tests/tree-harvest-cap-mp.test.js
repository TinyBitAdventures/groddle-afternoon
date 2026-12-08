/**
 * Austin 2026-12-07: the realtime server keeps each player's harvests of each street tree a game
 * day (groddle-afternoon-server objects_harvests.go, as Glitch's include/trants.js 214-226), and
 * "the server check happens in the background so the game continues to feel fast". Online, a
 * street tree's harvest pays the moment the swing ends, from the page's own count, and the server
 * is asked alongside (street-objects-feature askHarvest). A refusal takes the fruit back (as much
 * as is still in the pack, never below zero), puts the tree's count and fruit to the server's and
 * says the server's line once; a go-ahead changes nothing; no answer keeps the harvest. The
 * street's snapshot says this player's harvests today, so the menu padlocks a tree harvested on
 * another device or before a reload.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyHarvestedToday, gameDayIndex, harvestAnswer, harvestedToday, optimisticHarvest, createStreetCopy, takeObjs } from '../public/js/street-objects.js?v=f865c47d';
import { streetObjectsFeature } from '../public/js/features/street-objects-feature.js?v=16197530';
import { canHarvestTrant, createTrantState, harvestTrant, resolveArborologyPackage } from '../public/js/trants.js?v=cf0fe1a3';
import { addItem } from '../public/js/inventory.js?v=a765eb41';

const ONCE = 'You can only harvest from each tree 1 time per game day.';

function rig({ fruit = 20, harvested = null } = {}) {
  const sent = [];
  const listeners = new Map();
  const client = {
    state: 'online',
    wanted: 'GSTREET',
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
      return () => {};
    },
    send(kind, payload = {}) {
      sent.push({ t: kind, ...payload });
      return true;
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
  const tree = { classId: 'trant_fruit', treeIndex: 0, label: 'Fruit Tree', state: createTrantState('trant_fruit', { maturity: 10, health: 7, fruitCount: fruit }) };
  const engine = {
    mode: 'multiplayer',
    started: true,
    streetTsid: 'GSTREET',
    inv: {},
    pc: { energy: 200, imaginationUpgrades: [] },
    learnedSkills: [],
    interactables: [tree],
    data: {},
    toasts: [],
    activity: [],
    saves: 0,
    verbRuns: 0,
    activeBuffIds: () => [],
    setData(k, v) { this.data[k] = String(v); },
    toast(line) { this.toasts.push(line); },
    pushActivity(line) { this.activity.push(line); },
    playSound() {},
    say() {},
    save() { this.saves += 1; },
    query(hook) {
      if (hook === 'realtimeClient') return client;
      return null;
    },
    // game.js executeVerb: the shared-verb hook first, then content.js's harvest on the tree.
    executeVerb(target, verbId) {
      assert.equal(streetObjectsFeature.runVerbOverride(target, verbId, engine), null, 'the page runs its own harvest');
      engine.verbRuns += 1;
      const r = harvestTrant(target.state, { learned: engine.learnedSkills }, { rng: () => 0.99 });
      if (r.ok) addItem(engine.inv, r.fruitClass, r.amount);
    },
  };
  streetObjectsFeature._reset();
  streetObjectsFeature.onTick(16, 0, engine);
  client.emit('roster', { street: 'GSTREET', players: [] });
  const snap = { t: 'objs', street: 'GSTREET', snap: true, objs: [{ id: 'tree:0', fruit, cap: 98, health: 7, maturity: 10 }] };
  if (harvested) Object.assign(snap, { harvested, harvestDay: gameDayIndex() });
  client.emit('msg:objs', snap);
  streetObjectsFeature.onTick(16, 0, engine);
  return { engine, client, sent, tree };
}

const lastAct = (r) => r.sent.filter((m) => m.t === 'obj_act').at(-1);

describe('a street tree harvest pays at once, the server checks alongside', () => {
  it('the harvest lands the moment the swing ends, and the server is asked with the rank', () => {
    const r = rig();
    assert.equal(streetObjectsFeature.runVerbOverride(r.tree, 'harvest', r.engine), true);
    assert.equal(r.engine.verbRuns, 1, 'paid now, not on the answer');
    assert.equal(r.engine.inv.cherry, 3);
    assert.equal(r.tree.state.harvestsToday, 1);
    assert.equal(r.tree.state.fruitCount, 17);
    const act = lastAct(r);
    assert.equal(act.id, 'tree:0');
    assert.equal(act.verb, 'harvest');
    assert.equal(act.skill, 'no_skill');
  });

  it('a go-ahead changes nothing: no second pay, no take back, no line', () => {
    const r = rig();
    streetObjectsFeature.runVerbOverride(r.tree, 'harvest', r.engine);
    const { req } = lastAct(r);
    r.client.emit('msg:obj_ok', { t: 'obj_ok', req, id: 'tree:0', verb: 'harvest', take: 3, harvests: 1, limit: 1, before: { id: 'tree:0', fruit: 20, cap: 98, health: 7, maturity: 10 }, obj: { id: 'tree:0', fruit: 17, cap: 98, health: 7, maturity: 10 } });
    assert.equal(r.engine.verbRuns, 1);
    assert.equal(r.engine.inv.cherry, 3);
    assert.equal(r.tree.state.harvestsToday, 1);
    assert.equal(r.tree.state.fruitCount, 17);
    assert.deepEqual(r.engine.toasts, []);
    assert.equal(r.engine.data.streetObjectsHarvest, 'tree:0:ok:0:0:1');
  });

  it('a refusal takes the fruit back, puts the tree to the server\'s count and fruit, and says the line once', () => {
    const r = rig();
    streetObjectsFeature.runVerbOverride(r.tree, 'harvest', r.engine);
    const { req } = lastAct(r);
    r.client.emit('msg:obj_no', { t: 'obj_no', req, id: 'tree:0', verb: 'harvest', code: 'daily_limit', message: ONCE, harvests: 1, limit: 1, obj: { id: 'tree:0', fruit: 20, cap: 98, health: 7, maturity: 10 } });
    assert.equal(r.engine.inv.cherry || 0, 0, 'the cherries went back');
    assert.equal(r.tree.state.fruitCount, 20, 'the tree has what the server has');
    assert.equal(r.tree.state.harvestsToday, 1, 'the server\'s count: padlocked for today');
    assert.equal(canHarvestTrant(r.tree.state, resolveArborologyPackage([])).ok, false);
    assert.deepEqual(r.engine.toasts, [ONCE]);
    assert.ok(r.engine.saves >= 1, 'the pack is saved without the fruit');
    assert.equal(r.sent.filter((m) => m.t === 'obj_note').length, 0, 'nothing was kept');
  });

  it('fruit already gone from the pack is not taken below zero; the server\'s log hears of it', () => {
    const r = rig();
    streetObjectsFeature.runVerbOverride(r.tree, 'harvest', r.engine);
    const { req } = lastAct(r);
    r.engine.inv.cherry = 1; // two eaten while the answer was on its way
    r.client.emit('msg:obj_no', { t: 'obj_no', req, id: 'tree:0', verb: 'harvest', code: 'daily_limit', message: ONCE, harvests: 1, limit: 1, obj: { id: 'tree:0', fruit: 20, cap: 98, health: 7, maturity: 10 } });
    assert.equal(r.engine.inv.cherry || 0, 0);
    assert.deepEqual(r.sent.filter((m) => m.t === 'obj_note'), [{ t: 'obj_note', id: 'tree:0', verb: 'harvest', c: 'cherry', n: 2 }]);
    assert.deepEqual(r.engine.toasts, [ONCE]);
  });

  it('the tree bare on the server: the fruit goes back and the count is the one before', () => {
    const r = rig();
    streetObjectsFeature.runVerbOverride(r.tree, 'harvest', r.engine);
    const { req } = lastAct(r);
    r.client.emit('msg:obj_no', { t: 'obj_no', req, id: 'tree:0', verb: 'harvest', code: 'empty', message: "There's nothing to pick, cowboy!", harvests: 0, limit: 1, obj: { id: 'tree:0', fruit: 0, cap: 98, health: 7, maturity: 10 } });
    assert.equal(r.engine.inv.cherry || 0, 0);
    assert.equal(r.tree.state.harvestsToday, 0);
    assert.equal(r.tree.state.fruitCount, 0);
  });

  it('no answer keeps the harvest (the socket dropped)', () => {
    const r = rig();
    streetObjectsFeature.runVerbOverride(r.tree, 'harvest', r.engine);
    r.client.state = 'offline';
    r.client.emit('state', { state: 'offline' });
    assert.equal(r.engine.inv.cherry, 3);
    assert.equal(r.tree.state.harvestsToday, 1);
    assert.deepEqual(r.engine.toasts, [], 'no "did not answer" for a harvest already paid');
  });

  it('a tree this page shows bare asks first, as before', () => {
    const r = rig({ fruit: 0 });
    assert.equal(streetObjectsFeature.runVerbOverride(r.tree, 'harvest', r.engine), true);
    assert.equal(r.engine.verbRuns, 0, 'waits for the server');
    assert.equal(lastAct(r).verb, 'harvest');
  });

  it('after a reload (a cleared count) the snapshot padlocks a tree harvested today', () => {
    const r = rig({ harvested: { 'tree:0': 1 } });
    assert.equal(r.tree.state.harvestsToday, 1);
    assert.equal(streetObjectsFeature.verbRefusedNow(r.tree, 'harvest', r.engine), null, 'the menu says why (content.js canHarvestTrant)');
    assert.equal(streetObjectsFeature.runVerbOverride(r.tree, 'harvest', r.engine), null, 'not asked: the page\'s own limit refuses');
    assert.equal(r.engine.verbRuns, 0);
  });
});

describe('the pure rules', () => {
  it('a count from another game day is not applied', () => {
    const copy = createStreetCopy();
    const now = Date.now();
    takeObjs(copy, { street: 'S', snap: true, objs: [], harvested: { 'tree:3': 2, 'rock:1': 4, 'tree:4': 'x' }, harvestDay: gameDayIndex(now) });
    assert.deepEqual(copy.harvested, { 'tree:3': 2 });
    assert.equal(harvestedToday(copy, 'tree:3', now), 2);
    assert.equal(harvestedToday(copy, 'tree:3', now + 4 * 3600 * 1000), 0);
    const state = { harvestsToday: 3 };
    assert.equal(applyHarvestedToday(state, 2).harvestsToday, 3, 'never fewer than this page counted');
    assert.equal(applyHarvestedToday({ harvestsToday: 0 }, 2).harvestsToday, 2);
  });

  it('a go-ahead for less than the page took gives back the difference', () => {
    const rec = optimisticHarvest('cherry', { inv: 0, fruit: 2, uses: 0 }, { inv: 5, fruit: 0, uses: 1 });
    assert.deepEqual(rec, { fruit: 'cherry', got: 5, base: 2, uses: 0, landed: true });
    assert.deepEqual(harvestAnswer(rec, { take: 1, harvests: 1 }, true, 5), { take: 1, kept: 0, uses: 1 });
    assert.deepEqual(harvestAnswer(rec, { code: 'daily_limit', harvests: 2 }, false, 3), { take: 3, kept: 2, uses: 2 });
    assert.deepEqual(harvestAnswer(rec, { code: 'empty' }, false, 9), { take: 5, kept: 0, uses: 0 }, 'an older server: the count before');
  });
});
