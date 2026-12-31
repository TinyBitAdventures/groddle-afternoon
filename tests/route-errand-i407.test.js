/**
 * I407 (ours): the route card says what the route is for. The vendor finder, the Shrine finder and the
 * Resource Finder write the line, a quest's route reads the quest's name, and the pencil keeps the
 * player's own words with the route.
 * Run: node --test tests/route-errand-i407.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ERRAND_MAX, ERRAND_TEXT, cleanErrand, errandOf, normalizeGoal, withErrand } from '../public/js/map-errand.js?v=cc62870c';
import { addRouteStop, createRouteState, enterStreet, normalizeRouteState, planRoute } from '../public/js/map-routes.js?v=eab08cb5';
import { mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=d68a1588';
import { vendorFinderFeature } from '../public/js/features/vendor-finder-feature.js?v=ad87b204';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=336098c7';
import { applyStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';

const PUB = new URL('../public/', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, PUB), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const CHAIN = { GA: ['GB'], GB: ['GA', 'GC'], GC: ['GB', 'GD'], GD: ['GC'] };

describe('the line itself (map-errand.js)', () => {
  it('is one short plain line', () => {
    assert.equal(cleanErrand('  buy\n5\u0007 oats  \u2014 fast '), 'buy 5 oats - fast');
    assert.equal([...cleanErrand('x'.repeat(200))].length, ERRAND_MAX);
    assert.equal(cleanErrand(null), '');
    assert.equal([...cleanErrand('\u{1F34C}'.repeat(60))].length, ERRAND_MAX, 'never cut inside a character');
  });

  it('is the note, else the name of the quest that set the route, else nothing', () => {
    const name = (id) => ({ q1: 'Legalize It' })[id] || '';
    assert.equal(errandOf({ findNote: 'My words', quest: 'q1' }, name), 'My words');
    assert.equal(errandOf({ quest: 'q1' }, name), 'Legalize It');
    assert.equal(errandOf({ quest: 'q2' }, name), '');
    assert.equal(errandOf(null, name), '');
  });

  it('a changed line drops the icon that went with the old one, and belongs to its own stop', () => {
    const route = { destination: 'GB', findNote: 'Buy 5 Oats', stops: ['GB', 'GC'], stopIndex: 0, stopNotes: { 0: 'Buy 5 Oats', 1: 'Beans' }, goal: { street: 'GB', kind: 'vendor', keys: ['groceries'], label: 'Groceries Vendor', item: 'oats' } };
    const next = withErrand(route, 'See the piggies');
    assert.equal(next.findNote, 'See the piggies');
    assert.deepEqual(next.stopNotes, { 0: 'See the piggies', 1: 'Beans' });
    assert.equal(next.goal.item, undefined);
    assert.equal(route.goal.item, 'oats', 'the old route is not changed in place');
    assert.equal(withErrand(route, '  ').findNote, undefined);
  });
});

describe('kept with the route (map-routes.js)', () => {
  it('a save keeps the line and the goal, and drops a goal that is not on the route or is not clean', () => {
    const goal = { street: 'GC', kind: 'vendor', keys: ['groceries'], label: 'Groceries Vendor', item: 'oats' };
    const seed = { route: { destination: 'GC', path: ['GA', 'GB', 'GC'], findNote: 'Buy 5 Oats', goal } };
    const s = normalizeRouteState(JSON.parse(JSON.stringify(seed)));
    assert.equal(s.route.findNote, 'Buy 5 Oats');
    assert.deepEqual(s.route.goal, goal);
    assert.equal(normalizeRouteState({ route: { ...seed.route, goal: { ...goal, street: 'GX' } } }).route.goal, undefined);
    assert.equal(normalizeGoal({ ...goal, kind: 'fox' }), null);
    assert.equal(normalizeGoal({ ...goal, keys: ['<b>'] }), null);
    assert.equal(normalizeRouteState({ route: { destination: 'GC' } }).route.goal, undefined, 'an older save loads as it was');
  });

  it('each stop has its own line', () => {
    let s = planRoute(createRouteState(), CHAIN, { from: 'GA', to: 'GB' }).state;
    s = { ...s, route: withErrand(s.route, 'First') };
    s = addRouteStop(s, CHAIN, { from: 'GA', to: 'GC', findNote: 'Second' }).state;
    assert.equal(s.route.findNote, 'First');
    s = enterStreet(s, CHAIN, 'GB').state;
    assert.equal(s.route.findNote, 'Second');
  });
});

describe('who writes it (the features)', () => {
  const INDEX = json('assets/streets/index.json');
  const SPIRITLESS = Object.keys(INDEX.streets).find((t) => INDEX.streets[t].label === 'Otterlane');
  let engine;
  before(() => {
    applyStreetIndex(INDEX);
    setStreetEcologyCatalog(json('assets/content/street-ecology.json'));
    vendorFinderFeature._reset();
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(json('assets/content/signpost-graph.json'));
    mapRoutesFeature._setOneWay(null);
    const data = {};
    engine = {
      started: true, unlockedAchievements: [], streetTsid: SPIRITLESS, interactables: [], data, saves: 0,
      player: { x: 0, y: 0 },
      setData: (k, v) => { data[k] = v; },
      save() { engine.saves += 1; },
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      questState: { active: {} },
      query: (hook, ...args) => (hook === 'mapRoute' ? mapRoutesFeature.mapRoute(...args) : null),
      toast: () => {},
      pushActivity: () => {},
    };
  });
  after(() => {
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(null);
    vendorFinderFeature._reset();
    setStreetEcologyCatalog(null);
  });

  it('the vendor finder names the vendor, the Make window what to buy there', () => {
    assert.equal(vendorFinderFeature.vendorFinderFind('groceries', engine).ok, true);
    assert.equal(engine.data.routeErrand, 'Groceries Vendor');
    const sellers = vendorFinderFeature.vendorFinderSellers('oats');
    assert.ok(sellers.length);
    const res = vendorFinderFeature.vendorFinderFind(sellers, engine, { item: 'oats', count: 5, name: 'Oats' });
    assert.match(engine.data.routeErrand, /^Buy 5 Oats, .+ Vendor$/);
    const { goal } = mapRoutesFeature.mapRoute('get', null, engine);
    assert.equal(goal.item, 'oats');
    assert.equal(goal.street, res.route.destination);
    assert.ok(goal.keys.every((k) => sellers.includes(k)));
  });

  it('the player changes it; blank takes it away; a new route starts with its own', () => {
    engine.saves = 0;
    assert.equal(mapRoutesFeature.mapRoute('errand', { text: 'Tea for two' }, engine).errand, 'Tea for two');
    assert.ok(engine.saves > 0);
    assert.equal(mapRoutesFeature.save().route.findNote, 'Tea for two');
    // Planned again on the way (the Settings choice changed): the words stay.
    mapRoutesFeature.mapRoute('setPref', { prefer: 'streets' }, engine);
    assert.equal(engine.data.routeErrand, 'Tea for two');
    assert.ok(mapRoutesFeature.mapRoute('get', null, engine).goal, 'and so does what it is for');
    mapRoutesFeature.mapRoute('errand', { text: '' }, engine);
    assert.equal(engine.data.routeErrand, '');
    mapRoutesFeature.mapRoute('clear', {}, engine);
    assert.equal(mapRoutesFeature.mapRoute('errand', { text: 'No route' }, engine).ok, false, 'never without a route');
  });

  it('the card draws it as text, with a pencil, a short field and Add a note', () => {
    const src = read('js/features/map-routes-feature.js');
    assert.match(src, /g\.errandWords\.textContent = line;/);
    assert.match(src, /maxlength="\$\{ERRAND_MAX\}"/);
    assert.match(src, /:is\(\.route-gps-text,\.route-gps-x,\.route-gps-errand,\.route-gps-errand-form,\.route-gps-nearer\)\{display:none\}/, 'the phone chip hides it');
    for (const line of Object.values(ERRAND_TEXT).filter((t) => typeof t === 'string')) assert.doesNotMatch(line, /[\u2013\u2014]/);
  });
});
