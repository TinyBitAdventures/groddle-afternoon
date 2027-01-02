/**
 * #1911 (ours, Austin 2026-12-27: "offers to update to shortest new route"): a route to the nearest vendor or
 * Shrine keeps its street after a teleport, and its card offers a nearer one; nothing changes until asked.
 * Run: node --test tests/route-nearer-1911.test.js
 */
import { after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ERRAND_TEXT, goalElsewhere, normalizeGoal } from '../public/js/map-errand.js?v=8262edbc';
import { mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=00305956';
import { vendorFinderFeature } from '../public/js/features/vendor-finder-feature.js?v=5ace0aad';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=70b96171';
import { applyStreetIndex } from '../public/js/street-loader.js?v=59ab0eb2';

const json = (rel) => JSON.parse(readFileSync(new URL(`../public/${rel}`, import.meta.url), 'utf8'));
const INDEX = json('assets/streets/index.json');
const GRAPH = json('assets/content/signpost-graph.json');
const ECOLOGY = json('assets/content/street-ecology.json');

describe('the errand that moves (map-errand.js goalElsewhere)', () => {
  const kinds = [{ key: 'groceries', label: 'Groceries Vendor', streets: ['GAAA'] }, { key: 'produce', label: 'Produce Vendor', streets: ['GBBB'] }];
  const goal = { street: 'GAAA', kind: 'vendor', keys: ['groceries'], any: ['groceries', 'produce'], label: 'Groceries Vendor', item: 'oats', met: true };
  it('names the vendor that stands there, and keeps the rest', () => {
    assert.deepEqual(goalElsewhere(goal, 'Buy 5 Oats, Groceries Vendor', kinds, 'LBBB'), {
      findNote: 'Buy 5 Oats, Produce Vendor',
      goal: { street: 'LBBB', kind: 'vendor', keys: ['produce'], any: ['groceries', 'produce'], label: 'Produce Vendor', item: 'oats' },
    });
    assert.equal(goalElsewhere(goal, 'for Ada', kinds, 'GBBB').findNote, 'for Ada', "the player's own words stay");
    assert.equal(goalElsewhere(goal, '', kinds, 'GCCC'), null);
  });
  it('the kinds asked for are saved with the route', () => {
    assert.deepEqual(normalizeGoal(goal).any, ['groceries', 'produce']);
    assert.equal(normalizeGoal({ ...goal, any: undefined }).any, undefined);
  });
  it('plain words', () => {
    assert.equal(ERRAND_TEXT.nearer('Otterlane', 1), 'There is one nearer: Otterlane, 1 street away');
    assert.equal(ERRAND_TEXT.nearer('Otterlane', 3), 'There is one nearer: Otterlane, 3 streets away');
    assert.equal(ERRAND_TEXT.nearer('Otterlane', 0), 'There is one on this street');
  });
});

describe('the offer (map-routes-feature.js)', () => {
  let engine;
  let data;
  const query = (name, ...args) => {
    if (name === 'mapRoute') return mapRoutesFeature.mapRoute(...args);
    if (name === 'routeGoalKinds') return vendorFinderFeature.routeGoalKinds(...args);
    return null;
  };
  const enter = (tsid) => {
    engine.streetTsid = tsid;
    mapRoutesFeature.onStreetEnter({ tsid }, engine);
  };
  const route = () => mapRoutesFeature.mapRoute('get', null, engine);
  const hops = (to) => mapRoutesFeature.mapRoute('find', { to }, engine)?.hops;
  beforeEach(() => {
    applyStreetIndex(INDEX);
    setStreetEcologyCatalog(ECOLOGY);
    vendorFinderFeature._reset();
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(GRAPH);
    mapRoutesFeature._setOneWay(null);
    data = {};
    engine = {
      started: true, unlockedAchievements: [], streetTsid: '', interactables: [], data, saves: 0,
      player: { x: 200, y: 400, onGround: true }, setData: (k, v) => { data[k] = v; }, save: () => { engine.saves += 1; }, toast: () => {},
      homeContext: () => ({ inHome: false }), transientInstance: () => false, questState: { active: {} }, query,
      thingRims: { make: () => [{}], stale: () => false, drop: () => {} }, walkTo: () => true, endWalk: () => {},
    };
  });
  after(() => {
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(null);
    setStreetEcologyCatalog(null);
  });

  /** Two groceries streets, each the nearest from its own neighbour: { from, near } and { away, other }. */
  function pair() {
    const kind = vendorFinderFeature.routeGoalKinds({ kind: 'vendor', keys: ['groceries'] })[0];
    const starts = [];
    for (const t of Object.keys(GRAPH.streets || GRAPH)) {
      if (kind.streets.includes(t)) continue;
      engine.streetTsid = t;
      const f = mapRoutesFeature.mapRoute('find', { to: kind.streets }, engine);
      if (f?.hops === 1) starts.push({ from: t, near: f.destination });
      const far = starts.find((s) => s.near !== starts[0].near);
      if (far) {
        engine.streetTsid = far.from;
        if (hops([starts[0].near]) > 4) return { a: starts[0], b: far };
        starts.splice(starts.indexOf(far), 1);
      }
    }
    throw new Error('no pair');
  }

  it('a teleport nearer to another one: the route stays, the card offers it, and pressing takes it', () => {
    const { a, b } = pair();
    enter(a.from);
    vendorFinderFeature.vendorFinderFind('groceries', engine);
    assert.equal(route().destination, a.near);
    assert.equal(data.routeNearer, '', 'nothing nearer than the nearest');
    enter(b.from);
    assert.equal(route().destination, a.near, 'never changed by itself');
    assert.equal(data.routeNearer, `${b.near}:1`);
    assert.equal(mapRoutesFeature._takeNearer(engine).ok, true);
    assert.equal(route().destination, b.near);
    assert.equal(route().goal.street, b.near);
    assert.deepEqual(route().goal.keys, ['groceries']);
    assert.equal(route().findNote, 'Groceries Vendor');
    assert.equal(data.routeNearer, '', 'and the offer goes');
  });

  it('landing on a street with one: it is offered here', () => {
    const { a, b } = pair();
    enter(a.from);
    vendorFinderFeature.vendorFinderFind('groceries', engine);
    engine.interactables = [{ classId: 'street_spirit_groceries', label: 'Groceries Vendor', state: { vendorKey: 'groceries' }, sprite: { x: 900, y: 400 } }];
    enter(b.near);
    assert.equal(data.routeNearer, `${b.near}:0`);
    assert.equal(mapRoutesFeature._takeNearer(engine).ok, true);
    assert.equal(data.routeVia, 'goal', 'the card leads to it on this street');
    // It has not come yet: the route you had is kept.
    engine.interactables = [];
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(GRAPH);
    enter(a.from);
    vendorFinderFeature.vendorFinderFind('groceries', engine);
    enter(b.near);
    assert.equal(mapRoutesFeature._takeNearer(engine).ok, false);
    assert.equal(route().destination, a.near);
  });

  it('a Shrine too, from the streets game.js names; a route to a street alone is never offered another', () => {
    const { a, b } = pair();
    engine.shrineStreets = (giant) => (giant === 'cosma' ? [a.near, b.near] : []);
    enter(a.from);
    const goalAt = () => ({ findNote: 'Shrine to Cosma', goal: { kind: 'shrine', keys: ['cosma'], label: 'Shrine to Cosma' } });
    mapRoutesFeature.mapRoute('set', { to: engine.shrineStreets('cosma'), goalAt }, engine);
    enter(b.from);
    assert.equal(data.routeNearer, `${b.near}:1`);
    enter(a.from);
    mapRoutesFeature.mapRoute('set', { to: a.near }, engine);
    enter(b.from);
    assert.equal(data.routeNearer, '');
  });

  it('no offer at home', () => {
    const { a, b } = pair();
    enter(a.from);
    vendorFinderFeature.vendorFinderFind('groceries', engine);
    engine.homeContext = () => ({ inHome: true });
    enter(b.from);
    assert.equal(data.routeNearer, '');
  });
});
