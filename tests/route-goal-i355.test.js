/**
 * I355 (ours): on the last street the route goes on to the vendor or Shrine it was set for: the card names
 * it, the arrow points at it and walks you there, and You Have Arrived! waits until you stand beside it.
 * Run: node --test tests/route-goal-i355.test.js
 */
import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ERRAND_TEXT, GOAL_NEAR_X, besideGoal, findGoal, goalOf, vendorKindOf } from '../public/js/map-errand.js?v=c5c2dc50';
import { hopInReach, mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=7316375b';
import { applyStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';

const PUB = new URL('../public/', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, PUB), 'utf8');
const json = (rel) => JSON.parse(read(rel));

describe('what the route was set for (map-errand.js)', () => {
  const at = (x, y = 0) => ({ x, y, destroyed: false });
  const spirit = (key, x) => ({ classId: `street_spirit_${key}`, state: { vendorKey: key }, sprite: at(x) });

  it('a Street Spirit by the store it keeps, a vendor NPC by its store, a Shrine by its Giant', () => {
    assert.equal(vendorKindOf(spirit('groceries', 1)), 'groceries');
    assert.equal(vendorKindOf({ classId: 'npc_tool_vendor' }), 'tools');
    assert.equal(vendorKindOf({ classId: 'npc_piggy' }), '');
    const mab = { classId: 'npc_shrine_mab', state: { giantId: 'mab' }, sprite: at(10) };
    assert.equal(findGoal({ kind: 'shrine', keys: ['mab'] }, [spirit('groceries', 1), mab]), mab);
    assert.equal(findGoal({ kind: 'shrine', keys: ['pot'] }, [mab]), null);
  });

  it('the nearest of several, and nothing when it has gone', () => {
    const near = spirit('groceries', 100);
    const far = spirit('groceries', 900);
    assert.equal(findGoal({ kind: 'vendor', keys: ['groceries'] }, [far, near], { x: 0, y: 0 }), near);
    assert.equal(findGoal({ kind: 'vendor', keys: ['groceries'] }, [{ ...near, sprite: { destroyed: true } }]), null);
  });

  it('only on the street the leg ends at', () => {
    const goal = { street: 'LAAA', kind: 'vendor', keys: ['groceries'] };
    assert.equal(goalOf({ destination: 'GAAA', goal }), goal);
    assert.equal(goalOf({ destination: 'GBBB', goal }), null);
  });

  it('beside it: near across and on its floor', () => {
    assert.equal(besideGoal(at(500, 100), { x: 500 - GOAL_NEAR_X, y: 100 }), true);
    assert.equal(besideGoal(at(500, 100), { x: 300, y: 100 }), false);
    assert.equal(besideGoal(at(500, 100), { x: 500, y: 700 }), false, 'a floor below is not beside it');
    assert.equal(hopInReach({ kind: 'goal', view: { y: 100 } }, 700), false);
    assert.equal(hopInReach({ kind: 'goal', view: { y: 100 } }, 120), true);
  });
});

describe('the last street (map-routes-feature.js)', () => {
  const INDEX = json('assets/streets/index.json');
  const GRAPH = json('assets/content/signpost-graph.json');
  const byLabel = (name) => Object.keys(INDEX.streets).find((t) => INDEX.streets[t].label === name);
  const HERE = byLabel('Otterlane');
  const THERE = byLabel('Estevan Meadows');
  let engine;
  let vendor;
  beforeEach(() => {
    applyStreetIndex(INDEX);
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(GRAPH);
    mapRoutesFeature._setOneWay(null);
    const data = {};
    vendor = { classId: 'street_spirit_groceries', label: 'Groceries Vendor', state: { vendorKey: 'groceries' }, sprite: { x: 1500, y: 400, destroyed: false } };
    engine = {
      started: true, unlockedAchievements: [], streetTsid: HERE, interactables: [vendor], data, rims: { made: 0, dropped: 0 },
      player: { x: 200, y: 400, onGround: true },
      setData: (k, v) => { data[k] = v; },
      save: () => {},
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      questState: { active: {} },
      query: () => null,
      thingRims: { make: () => { engine.rims.made += 1; return [{}]; }, stale: () => false, drop: () => { engine.rims.dropped += 1; } },
      userWalkGoal: null,
      walkTo: (goal) => { engine.userWalkGoal = { x: goal.x }; return true; },
      endWalk: () => { engine.userWalkGoal = null; },
    };
  });
  after(() => {
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(null);
  });
  const goalAt = () => ({ findNote: 'Groceries Vendor', goal: { kind: 'vendor', keys: ['groceries'], label: 'Groceries Vendor' } });
  const enter = (tsid) => {
    engine.streetTsid = tsid;
    mapRoutesFeature.onStreetEnter({ tsid }, engine);
  };
  let clock = Date.now();
  const tick = () => mapRoutesFeature.onTick(16, (clock += 500), engine);
  const go = () => {
    enter(HERE);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: THERE, goalAt }, engine).ok, true);
    assert.equal(engine.data.routeVia, '', 'the way there first, though a vendor of the kind stands here');
    enter(THERE);
  };

  it('the arrow, the glow and the walk go to the vendor, and standing beside it is the arrival', () => {
    go();
    assert.equal(engine.data.routeStatus, 'arrived');
    assert.equal(engine.data.routeVia, 'goal');
    assert.equal(engine.data.routeGoal, 'Groceries Vendor@1500');
    assert.equal(engine.rims.made, 1);
    mapRoutesFeature._arrowClick(engine);
    assert.equal(engine.userWalkGoal.x, 1500);
    // It wanders: the walk goes after it.
    vendor.sprite.x = 1700;
    tick();
    assert.equal(engine.userWalkGoal.x, 1700);
    assert.equal(mapRoutesFeature._walk().kind, 'goal');
    engine.player.x = 1650;
    tick();
    assert.equal(mapRoutesFeature._walk(), null, 'you stop beside it');
    assert.equal(engine.userWalkGoal, null);
    assert.equal(engine.data.routeGoal, 'Groceries Vendor:met');
    assert.equal(engine.data.routeVia, '');
    assert.equal(engine.rims.dropped, 1);
    // Walking off again does not start it over, and the arrow now closes the route.
    engine.player.x = 100;
    tick();
    assert.equal(engine.data.routeVia, '');
    mapRoutesFeature._arrowClick(engine);
    assert.equal(engine.data.routeActive, '0');
  });

  it('no vendor there: You Have Arrived! as before, and it is led to when it comes', () => {
    engine.interactables = [];
    go();
    assert.equal(engine.data.routeVia, '');
    assert.equal(engine.data.routeStatus, 'arrived');
    engine.interactables = [vendor];
    tick();
    assert.equal(engine.data.routeVia, 'goal');
    engine.interactables = [];
    tick();
    assert.equal(engine.data.routeVia, '', 'and it goes when the vendor goes');
  });

  it('a street with no goal is as it was', () => {
    enter(HERE);
    mapRoutesFeature.mapRoute('set', { to: THERE }, engine);
    enter(THERE);
    assert.equal(engine.data.routeVia, '');
    assert.equal(engine.data.routeGoal, '');
    mapRoutesFeature._arrowClick(engine);
    assert.equal(engine.data.routeActive, '0', 'the arrow closes the route');
  });

  it('a vendor on the street you are on: led to at once, but never in place of a route under way', () => {
    enter(HERE);
    assert.equal(mapRoutesFeature.mapRoute('here', { goalAt }, engine).ok, true);
    assert.equal(engine.data.routeVia, 'goal');
    enter(THERE);
    assert.equal(engine.data.routeActive, '0', 'and it goes when you leave');
    enter(HERE);
    mapRoutesFeature.mapRoute('set', { to: THERE }, engine);
    assert.equal(mapRoutesFeature.mapRoute('here', { goalAt }, engine).ok, false);
    assert.equal(mapRoutesFeature.mapRoute('get', null, engine).destination, THERE);
  });

  it('a home, an instance: no goal', () => {
    go();
    engine.homeContext = () => ({ inHome: true });
    enter(THERE);
    assert.equal(engine.data.routeVia, '');
  });

  it('the Shrine finder and the vendor finder pass it (game.js, vendor-finder-feature.js), and the words are plain', () => {
    const game = read('game.js');
    assert.match(game, /goal: \{ kind: 'shrine', keys: \[row\.id\], label: shrine \}/);
    assert.match(game, /thingRims: \{ make:/);
    assert.equal(ERRAND_TEXT.onStreet, 'On this street');
  });
});
