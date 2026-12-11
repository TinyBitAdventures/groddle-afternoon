/**
 * Report #1093 (Chakra Phool Herb Gardens): three things a public garden did to a quick gardener.
 * 1. A wet plot on a street bed refused water: it takes water again once an hour of its watering is
 *    gone, as a home bed does and Glitch did (GardenView.as 540-543); the server (gardens.go
 *    needsWater) and the site (HomeTending.php needsWater) have their own tests.
 * 2. A plant waited on a save and the ledger before anything showed: the seed is drawn at once
 *    (dimmed), nothing leaves the pack before the server's yes, and a refusal puts the plot back
 *    with the server's line.
 * 3. A click during the plant bar, or a second seed while the first is asked, was dropped without a
 *    word: Glitch's "Slow down!" (GardenManager.as 109-113). A seed dropped just off a plot finds it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  GARDEN_HOUR_MS,
  GARDEN_SLOW_DOWN_LINE,
  GARDEN_WATER_MS,
  createGarden,
  plantPlot,
  plotNeedsWater,
  waterPlot,
} from '../public/js/garden.js?v=1e5887ed';
import { SHARED_GARDEN_STREETS } from '../public/js/shared-gardens.js?v=0b0c834b';
import { sharedGardensFeature } from '../public/js/features/shared-gardens-feature.js?v=8cba2720';
import { DROP_SNAP_PX, dropPlot } from '../public/js/features/garden-guano-feature.js?v=5437b7ad';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const CHAKRA = 'GA95U14319524O9';
const tick = () => new Promise((res) => setTimeout(res, 0));

describe('#1093 (1): a wet public plot takes water again once an hour is gone', () => {
  const now = 10_000_000;
  const plot = { state: 'seeds', seed: 'herb_seed_rubeweed', wet: true, wetAt: now - (GARDEN_WATER_MS - 10 * 60_000), wetPace: 10 };

  it('home bed: a plot with 10 min of water left takes water (GardenView.as 540-543)', () => {
    assert.equal(plotNeedsWater(plot, now, { shared: false }), true);
  });

  it('every shared street bed: the same plot takes water too; one watered a minute ago does not', () => {
    assert.equal(SHARED_GARDEN_STREETS.length, 10);
    for (const street of SHARED_GARDEN_STREETS) {
      const garden = { shared: true, street };
      assert.equal(plotNeedsWater(plot, now, garden), true, street);
      assert.equal(plotNeedsWater({ ...plot, wetAt: now - 60_000 }, now, garden), false, street);
    }
    assert.equal(plotNeedsWater({ ...plot, wetAt: now - GARDEN_HOUR_MS - 1 }, now, { shared: true }), true);
  });

  it('the page asks the server to water a wet shared plot past its hour, and draws it wet at once', (t) => {
    t.mock.method(Math, 'random', () => 0.01);
    const r = rig();
    snap(r, { 'herb:1-1': { state: 'seeds', seed: 'herb_seed_rubeweed', wet: true, wetAt: Date.now() - GARDEN_HOUR_MS - 5000, stageAt: Date.now() - 1000, pace: 10, wetPace: 10 } });
    assert.equal(sharedGardensFeature.runVerbOverride(r.plot('1-1'), 'water', r.engine), true);
    const ask = r.sent.at(-1);
    assert.equal(ask.t, 'garden_act');
    assert.equal(ask.verb, 'water');
    assert.ok(r.bed.plots['1-1'].pending, 'drawn before the answer');
    assert.ok(Date.now() - r.bed.plots['1-1'].wetAt < 1000);
  });
});

describe('#1093 (2): a plant is drawn at once and rolled back on a refusal', () => {
  it('the seed shows in the plot at once, dimmed, with the pack untouched', () => {
    const r = rig();
    snap(r, {});
    assert.equal(sharedGardensFeature.runVerbOverride(r.plot('1-1'), 'plant', r.engine), true);
    const ask = r.sent.at(-1);
    assert.deepEqual([ask.t, ask.verb, ask.id, ask.seed], ['garden_act', 'plant', 'herb:1-1', 'herb_seed_rubeweed'], 'asked at once, no save first');
    assert.equal(r.saves, 0, 'no save before the plant');
    assert.equal(r.bed.plots['1-1'].state, 'seeds');
    assert.equal(r.bed.plots['1-1'].seed, 'herb_seed_rubeweed');
    assert.equal(r.bed.plots['1-1'].pending, true);
    assert.equal(r.engine.data.sharedGardensPending, 'herb:1-1');
    assert.equal(r.engine.inv.herb_seed_rubeweed, 3, 'no seed is spent before the server says yes');
    // Another player's change to another plot leaves the drawn seed where it is.
    r.client.emit('msg:gardens', { t: 'gardens', street: CHAKRA, now: Date.now(), plots: { 'herb:2-1': { state: 'dirty' } } });
    assert.equal(r.bed.plots['1-1'].state, 'seeds');
    // The yes: the seed leaves the pack once, the plot is the server's (not dimmed).
    r.client.emit('msg:garden_ok', { req: ask.req, id: 'herb:1-1', verb: 'plant', now: Date.now(), before: { 'herb:1-1': { state: 'clean' } }, plots: { 'herb:1-1': { state: 'seeds', seed: 'herb_seed_rubeweed', stageAt: Date.now(), pace: 10 } }, use: { op: 'use-0000000000000101', c: 'herb_seed_rubeweed', n: 1, spent: true } });
    assert.equal(r.engine.inv.herb_seed_rubeweed, 2);
    assert.equal(r.bed.plots['1-1'].state, 'seeds');
    assert.equal(r.bed.plots['1-1'].pending, undefined);
    assert.equal(r.engine.data.sharedGardensPending, '');
  });

  it('a refused plant puts the plot back as the server has it, with its one line, and spends nothing', () => {
    const r = rig();
    snap(r, {});
    sharedGardensFeature.runVerbOverride(r.plot('1-1'), 'plant', r.engine);
    const ask = r.sent.at(-1);
    assert.equal(r.bed.plots['1-1'].state, 'seeds');
    r.client.emit('msg:garden_no', { req: ask.req, id: 'herb:1-1', verb: 'plant', code: 'not_clean', message: 'Oops. You need to clean that plot first.', now: Date.now(), plots: { 'herb:1-1': { state: 'dirty' } } });
    assert.equal(r.bed.plots['1-1'].state, 'dirty', 'rolled back to the server\'s plot');
    assert.equal(r.bed.plots['1-1'].pending, undefined);
    assert.deepEqual(r.engine.toasts, ['Oops. You need to clean that plot first.']);
    assert.deepEqual(r.sounds, ['CLICK_FAILURE']);
    assert.equal(r.engine.data.sharedGardensRolledBack, 'herb:1-1');
    assert.equal(r.engine.inv.herb_seed_rubeweed, 3);
    assert.ok(r.redraws > 0);
  });

  it('a seed the ledger has not heard of yet (no_item): the save goes, then one more ask; a second no_item rolls back', async () => {
    const r = rig();
    snap(r, {});
    sharedGardensFeature.runVerbOverride(r.plot('1-1'), 'plant', r.engine);
    const first = r.sent.at(-1);
    r.client.emit('msg:garden_no', { req: first.req, id: 'herb:1-1', verb: 'plant', code: 'no_item', message: "Oops. You don't have that seed!", now: Date.now(), plots: { 'herb:1-1': { state: 'clean' } } });
    assert.equal(r.bed.plots['1-1'].state, 'seeds', 'still drawn while the save goes');
    await tick();
    await tick();
    assert.equal(r.saves, 1);
    const again = r.sent.at(-1);
    assert.equal(again.verb, 'plant');
    assert.notEqual(again.req, first.req);
    assert.deepEqual(r.engine.toasts, []);
    r.client.emit('msg:garden_no', { req: again.req, id: 'herb:1-1', verb: 'plant', code: 'no_item', message: "Oops. You don't have that seed!", now: Date.now(), plots: { 'herb:1-1': { state: 'clean' } } });
    assert.equal(r.bed.plots['1-1'].state, 'clean');
    assert.deepEqual(r.engine.toasts, ["Oops. You don't have that seed!"]);
    assert.equal(r.sent.filter((m) => m.t === 'garden_act').length, 2, 'only one retry');
  });

  it('a socket that goes away takes the drawn seed back off the plot', () => {
    const r = rig();
    snap(r, {});
    sharedGardensFeature.runVerbOverride(r.plot('1-1'), 'plant', r.engine);
    assert.equal(r.bed.plots['1-1'].state, 'seeds');
    r.client.state = 'reconnecting';
    r.client.emit('state', { state: 'reconnecting' });
    assert.equal(r.bed.plots['1-1'].state, 'clean');
  });
});

describe('#1093 (3): Slow down! (GardenManager.as 109-113)', () => {
  it('a second seed while the first is asked says Slow down, before its bar and after it, and asks nothing', () => {
    const r = rig();
    snap(r, {});
    sharedGardensFeature.runVerbOverride(r.plot('1-1'), 'plant', r.engine);
    const n = r.sent.length;
    assert.equal(sharedGardensFeature.verbRefusedNow(r.plot('2-1'), 'plant:herb_seed_rubeweed', r.engine), GARDEN_SLOW_DOWN_LINE);
    assert.equal(sharedGardensFeature.runVerbOverride(r.plot('2-1'), 'plant', r.engine), true);
    assert.equal(r.sent.length, n, 'nothing asked');
    assert.equal(r.engine.toasts.at(-1), GARDEN_SLOW_DOWN_LINE);
    assert.deepEqual(r.sounds, ['CLICK_FAILURE']);
    assert.equal(r.bed.plots['2-1'].state, 'clean');
    // A pick or a hoe meanwhile is not held up.
    assert.equal(sharedGardensFeature.verbRefusedNow(r.plot('2-1'), 'harvest', r.engine), null);
    // Once answered, the next seed goes.
    const ask = r.sent.at(-1);
    r.client.emit('msg:garden_ok', { req: ask.req, id: 'herb:1-1', verb: 'plant', now: Date.now(), before: { 'herb:1-1': { state: 'clean' } }, plots: { 'herb:1-1': { state: 'seeds', seed: 'herb_seed_rubeweed', stageAt: Date.now() } }, use: { op: 'use-0000000000000201', c: 'herb_seed_rubeweed', n: 1, spent: true } });
    assert.equal(sharedGardensFeature.verbRefusedNow(r.plot('2-1'), 'plant:herb_seed_rubeweed', r.engine), null);
    sharedGardensFeature.runVerbOverride(r.plot('2-1'), 'plant', r.engine);
    assert.equal(r.sent.at(-1).id, 'herb:2-1');
    assert.equal(r.bed.plots['2-1'].state, 'seeds');
  });

  it('a click on a plot during the plant bar says Slow down with CLICK_FAILURE (game.js clickGardenPlot)', () => {
    const game = read('public/game.js');
    const click = game.slice(game.indexOf('function clickGardenPlot('), game.indexOf('function gardenSlowDown('));
    assert.match(click, /if \(currentAction\) \{\n\s*gardenSlowDown\(target\);\n\s*return;\n\s*\}/);
    assert.doesNotMatch(click, /if \(!target \|\| currentAction\) return;/, 'never dropped without a word');
    const slow = game.slice(game.indexOf('function gardenSlowDown('), game.indexOf('const gardenTendStickNext'));
    assert.match(slow, /playSound\('CLICK_FAILURE'/);
    assert.match(slow, /toast\(GARDEN_SLOW_DOWN_LINE/);
    assert.match(slow, /pushActivity\(GARDEN_SLOW_DOWN_LINE\)/);
    // A seed dropped (or a menu verb chosen) on a plot during the bar says so too.
    const begin = game.slice(game.indexOf('function beginVerbAction('), game.indexOf('function cancelCurrentAction('));
    assert.match(begin, /if \(currentAction\) \{\n[^\n]*\n\s*if \(target\.classId === 'garden_plot' \|\| target\.classId === 'garden_new'\) gardenSlowDown\(target\);\n\s*return false;/);
    assert.equal(GARDEN_SLOW_DOWN_LINE, 'Slow down! Gardening is a leisure activity.');
  });

  it(`a seed dropped within ${DROP_SNAP_PX} px of a plot's base finds it; one further off finds nothing`, () => {
    const plot = (key, x) => ({ classId: 'garden_plot', state: { plotKey: key }, sprite: { x, y: 200, _gardenHitW: 40, _gardenHitH: 20, _gardenBaseH: 20 } });
    const plots = [plot('1-1', 100), plot('2-1', 160)];
    assert.equal(dropPlot(plots, 100, 190)?.state.plotKey, '1-1', 'on the plot');
    assert.equal(dropPlot(plots, 124, 190)?.state.plotKey, '1-1', 'just right of 1-1');
    assert.equal(dropPlot(plots, 136, 190)?.state.plotKey, '2-1', 'just left of 2-1');
    assert.equal(dropPlot(plots, 100, 205)?.state.plotKey, '1-1', 'just under its front edge');
    assert.equal(dropPlot(plots, 100, 200 + DROP_SNAP_PX + 2), null);
    assert.equal(dropPlot(plots, 300, 190), null);
  });
});

/** A fake engine on Chakra Phool with a 3 by 2 herb bed, three seeds and a fake realtime client. */
function rig() {
  const sent = [];
  const sounds = [];
  const listeners = new Map();
  const client = {
    state: 'online',
    street: CHAKRA,
    me: { id: 7 },
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    send(kind, payload = {}) {
      sent.push({ t: kind, ...payload });
      return true;
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
  const world = { [CHAKRA]: { gardens: {} } };
  const out = { sent, sounds, client, saves: 0, redraws: 0 };
  const engine = {
    mode: 'multiplayer',
    started: true,
    streetTsid: CHAKRA,
    inv: { herb_seed_rubeweed: 3, watering_can: 1, hoe: 1 },
    pc: { energy: 500, mood: 50, imaginationUpgrades: [] },
    learnedSkills: [],
    toolState: null,
    interactables: [],
    data: {},
    toasts: [],
    setData(k, v) { this.data[k] = String(v); },
    toast(line) { this.toasts.push(line); },
    pushActivity() {},
    playSound(name) { sounds.push(name); },
    refreshGarden() { out.redraws += 1; },
    refreshPack() {},
    save() { out.saves += 1; },
    visitedStreets: () => Object.keys(world),
    streetWorld: (tsid) => world[tsid] || (world[tsid] = { gardens: {} }),
    query(hook) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') return true;
      return null;
    },
    executeVerb(target, verbId) {
      assert.equal(sharedGardensFeature.runVerbOverride(target, verbId, engine), null, 'the granted run goes through');
      const grant = sharedGardensFeature.sharedVerbGrant(target, verbId);
      const rolls = [...(grant?.rolls || [])];
      const opts = { inv: engine.inv, learned: [], upgrades: [], rng: () => (rolls.length ? rolls.shift() : 0.99) };
      const g = target.state.garden;
      if (verbId === 'plant') plantPlot(g, target.state.plotKey, engine.inv, engine.pc, undefined, opts);
      if (verbId === 'water') waterPlot(g, target.state.plotKey, engine.pc, opts);
    },
  };
  sharedGardensFeature._reset();
  sharedGardensFeature.restore(undefined, engine);
  sharedGardensFeature.onTick(16, 0, engine);
  const bed = sharedGardensFeature.sharedGardenFor('herb', { cols: 3, rows: 2 }, engine) || createGarden({ cols: 3, rows: 2, gardenType: 'herb' });
  const bedT = { classId: 'garden_new', state: { garden: bed, plotTargets: [] } };
  for (const key of Object.keys(bed.plots)) {
    bedT.state.plotTargets.push({ classId: 'garden_plot', state: { garden: bed, plotKey: key, plot: bed.plots[key], gardenEntity: bedT } });
  }
  engine.interactables = [bedT, ...bedT.state.plotTargets];
  const plot = (key) => {
    const t = bedT.state.plotTargets.find((p) => p.state.plotKey === key);
    t.state.plot = t.state.garden.plots[key];
    return t;
  };
  return Object.assign(out, { engine, world, bed, bedT, plot });
}

function snap(r, plots) {
  r.client.emit('msg:gardens', { t: 'gardens', street: CHAKRA, snap: true, now: Date.now(), lock: 60000, plots });
}
