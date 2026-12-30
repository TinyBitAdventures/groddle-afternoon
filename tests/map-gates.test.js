/**
 * COMMUNITY MAPS: a map's entrance on a street of Ur and the way back out (public/js/map-gates.js,
 * features/map-gate-feature.js, js/builder/editor-entrance.js). The site's half: tests/map-propose-ur-site.test.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { gateHref, gatesFrom, gateWayBack, loadMapGates, markGateReturn, takeGateReturn, wayOutsFrom, _forgetMapGates } from '../public/js/map-gates.js?v=062d4ccd';
import { mapGateFeature, MAP_GATE_CLASS, MAP_WAY_OUT_CLASS } from '../public/js/features/map-gate-feature.js?v=ef99ca71';
import { entranceArt, groundAt } from '../public/js/builder/editor-entrance.js?v=f257135a';
import { mapVisitParams } from '../public/js/map-visit.js?v=258d6ccd';
import { setCommunityMap } from '../public/js/community-map.js?v=d452f4a4';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SHA = 'ab'.repeat(32);
const gate = { map: 'm7-abc123', title: 'Mossy Hollow', author: 'Zz', tsid: 'GLI23FELDHD1O3C', x: -108, y: -104, w: 500, h: 300, flip: false, art: `/maps-art/m7-abc123/${SHA}` };

describe('entrances in Ur (js/map-gates.js)', () => {
  it('only well-formed entrances are drawn, each with the map\'s own picture from the art route', () => {
    assert.deepEqual(gatesFrom({ gates: [gate] }), [gate]);
    const bad = [{ ...gate, art: 'https://elsewhere.example/x.png' }, { ...gate, art: `/maps-art/../${SHA}` }, { ...gate, map: 'javascript:1' }, { ...gate, tsid: 'x' }, { ...gate, x: '5' }, { ...gate, w: 5000 }, null, 7];
    assert.deepEqual(gatesFrom({ gates: bad }), []);
    assert.deepEqual(gatesFrom(null), []);
  });
  it('are asked for once a page; a site that does not answer has none, and is asked again on the next street', async () => {
    _forgetMapGates();
    let n = 0;
    const ok = async () => { n += 1; return { ok: true, json: async () => ({ gates: [gate] }) }; };
    const opts = { baseUri: 'https://groddle.test/' };
    assert.deepEqual(await loadMapGates({ ...opts, fetch: async () => { throw new Error('down'); } }), []);
    assert.equal((await loadMapGates({ ...opts, fetch: ok })).length, 1);
    await loadMapGates({ ...opts, fetch: ok });
    assert.equal(n, 1);
    _forgetMapGates();
  });
  it('Enter opens the map as a visit, online or solo, and the address says which street to come back to', () => {
    const online = new URL(gateHref(gate, 'multiplayer'), 'https://groddle.test');
    assert.deepEqual(mapVisitParams(online.search), { kind: 'mapdraft', map: 'm7-abc123' });
    assert.deepEqual(gateWayBack(online.search), { tsid: gate.tsid, href: '/play/online/' });
    const solo = new URL(gateHref(gate, 'solo'), 'https://groddle.test');
    assert.equal(mapVisitParams(solo.search), null, 'no online character is asked for');
    assert.deepEqual(gateWayBack(solo.search), { tsid: gate.tsid, href: '/play/?autostart=1' });
    // Nothing in an address picks where the way back goes: a street of Ur, and one of two pages of the game.
    for (const q of ['?mapdraft=m7-abc123&as=online&gate=//evil.example', '?mapdraft=m7-abc123&as=evil&gate=GLI23FELDHD1O3C', '?gate=GLI23FELDHD1O3C&as=online', '?mapdraft=m7-abc123']) assert.equal(gateWayBack(q), null, q);
  });
  it('coming back starts straight in, once and only right away', () => {
    const kept = new Map();
    const store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
    assert.equal(takeGateReturn({ store }), false);
    markGateReturn({ store, now: 1000 });
    assert.equal(takeGateReturn({ store, now: 5000 }), true);
    assert.equal(takeGateReturn({ store, now: 5000 }), false);
    markGateReturn({ store, now: 1000 });
    assert.equal(takeGateReturn({ store, now: 100_000 }), false);
    assert.match(read('public/game.js'), /if \(takeGateReturn\(\) \|\| new URLSearchParams\(location\.search\)\.has\('autostart'\)\) beginGame\(\);/);
  });
  it('the way out is the maker\'s spot, held to a sensible size', () => {
    assert.deepEqual(wayOutsFrom({ wayOuts: { GZA: { x: 700, y: 910, w: 9999, h: 1 }, GZB: { x: 'a', y: 1 } } }), { GZA: { x: 700, y: 910, w: 600, h: 40 } });
    assert.deepEqual(wayOutsFrom({}), {});
  });
});

describe('the feature', () => {
  it('has one verb each way, Enter and Leave, and says where Leave goes', () => {
    assert.deepEqual(mapGateFeature.verbsFor({ classId: MAP_GATE_CLASS }).map((v) => v.label), ['Enter']);
    setCommunityMap({ kind: 'mapdraft', id: 'm7-abc123', tsids: ['GZA'], gate: { tsid: gate.tsid, label: 'Middle Valley Clearing', hubId: '56', href: '/play/online/' } });
    try {
      const [leave] = mapGateFeature.verbsFor({ classId: MAP_WAY_OUT_CLASS });
      assert.deepEqual([leave.label, leave.tooltip], ['Leave', 'Back to Middle Valley Clearing']);
    } finally { setCommunityMap(null); }
    setCommunityMap({ kind: 'mapdraft', id: 'm7-abc123', tsids: ['GZA'], back: '/creations/' });
    try {
      const [leave] = mapGateFeature.verbsFor({ classId: MAP_WAY_OUT_CLASS });
      assert.deepEqual([leave.label, leave.tooltip], ['Leave', 'Back to creations']);
    } finally { setCommunityMap(null); }
    assert.deepEqual(mapGateFeature.verbsFor({ classId: 'npc_piggy' }), []);
  });
  it('the game is saved before Enter goes anywhere, and a save that fails goes nowhere', () => {
    const f = read('public/js/features/map-gate-feature.js');
    const enter = f.slice(f.indexOf('async function enter('), f.indexOf('function leave('));
    assert.match(enter, /await saveThenReload\(\{[\s\S]*reload: \(\) => globalThis\.location\.assign\(gateHref\(/);
    assert.equal((enter.match(/location/g) || []).length, 1);
  });
  it('a solo visit reads the player\'s own save through and writes only to the copy (js/practice-mode.js)', () => {
    const make = (search) => {
      const store = (init) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, m }; };
      const real = store({ 'groddle.player': 'mine' });
      const w = { location: { search }, localStorage: real, sessionStorage: store({ 'groddle-practice:map:groddle.player': 'an old visit' }) };
      const doc = { documentElement: { dataset: {} }, body: null, addEventListener() {} };
      new Function('window', 'document', 'location', 'history', read('public/js/practice-mode.js'))(w, doc, w.location, {});
      return { w, real };
    };
    const { w, real } = make('?mapdraft=m7-abc123&as=solo&gate=GLI23FELDHD1O3C');
    assert.equal(w.localStorage.getItem('groddle.player'), 'mine');
    w.localStorage.setItem('groddle.player', 'changed in the map');
    assert.equal(w.localStorage.getItem('groddle.player'), 'changed in the map');
    assert.equal(real.getItem('groddle.player'), 'mine');
    w.localStorage.removeItem('groddle.player');
    assert.equal(w.localStorage.getItem('groddle.player'), null);
    assert.equal(real.getItem('groddle.player'), 'mine');
    assert.equal(make('?mapdraft=m7-abc123').w.localStorage.getItem('groddle.player'), null, 'a plain map play starts fresh, as before');
  });
});

describe('the map maker\'s Entrance window', () => {
  it('finds the maker\'s picture and the ground it stands on', () => {
    const art = { origin: 'player', w: 1000, h: 600 };
    assert.deepEqual(entranceArt({ gz_u7_zoo_entrance: art }), { name: 'gz_u7_zoo_entrance', w: 500, h: 300 });
    assert.equal(entranceArt({ gz_u7_entrance_hall: art, gz_entrance: art, gz_u7_entrance: { ...art, origin: 'new' } }), null);
    const floors = [{ x1: 0, y1: -100, x2: 100, y2: -80 }, { x1: 200, y1: -60, x2: 100, y2: -80 }, { x1: 0, y1: -400, x2: 200, y2: -400 }];
    assert.deepEqual([groundAt(floors, 50), groundAt(floors, 150), groundAt(floors, 900)], [-90, -70, 0]);
  });
});
