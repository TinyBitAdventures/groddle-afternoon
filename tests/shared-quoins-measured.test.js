/**
 * #885 follow-up: online, a street the Eleven snaps measured showed only the first eight of its
 * quoins. features/shared-quoins-feature.js showed the server's spots up to engine.population.quoins,
 * the planner's count (eight outdoors), while the street's layout, solo's and the server's alike
 * (js/quoins.js streetQuoinPoints, tools/build-realtime-quoins.mjs), has every measured spot: Hechey
 * Track, the fresh multiplayer start, has 36. 169 measured streets had more than eight (1,531 quoins
 * hidden online). Now the feature shows as many as the street's own layout has
 * (engine.naturalQuoinCount, game.js spawnQuoins), so online shows what solo shows. The server sends
 * every spot (quoins.go sync); the daily caps are the server's own and apply as before.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { sharedQuoinsFeature } from '../public/js/features/shared-quoins-feature.js?v=3436ced8';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=b8ea30df';
import { ecologyForStreet, populationForStreet, setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=80f4f96c';
import { streetQuoinLayout } from '../tools/build-realtime-quoins.mjs';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const HECHEY = 'GLI2V0UN7RD1T2J';

function fakeClient() {
  const listeners = new Map();
  return {
    state: 'online',
    street: '',
    me: { id: 1, name: 'Ada' },
    sent: [],
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type).delete(fn);
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
    send(kind, payload) {
      this.sent.push({ t: kind, ...payload });
      return true;
    },
  };
}

function fakeEngine(client, { population, naturalQuoinCount }) {
  const engine = {
    mode: 'multiplayer',
    started: true,
    player: { x: 100, y: 828 },
    streetTsid: HECHEY,
    population,
    naturalQuoinCount,
    pc: { currants: 10 },
    quoinState: { collectedToday: 0, dailyLimit: 100, multiplier: 1 },
    quoins: [],
    data: {},
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    setData(k, v) { engine.data[k] = String(v); },
    playSound() {},
    pushActivity() {},
    updateHud() {},
    query(hook) { return hook === 'realtimeClient' ? client : null; },
    spawnQuoin(spot, typeId, opts) {
      const q = { x: spot.x, y: spot.y, typeId, naturalQuoinIndex: opts.naturalQuoinIndex, visible: true };
      engine.quoins.push(q);
      return q;
    },
    takeQuoin(q) {
      const at = engine.quoins.indexOf(q);
      if (at < 0) return false;
      engine.quoins.splice(at, 1);
      return true;
    },
    grantQuoin(q) { return engine.takeQuoin(q); },
  };
  return engine;
}

describe('#885 follow-up: online shows every quoin the street\'s layout has', () => {
  it('Hechey Track online shows all 36 measured spots the server sends, not the planner\'s eight', { skip: skipWithoutServer }, async () => {
    setZoneStreetsShown(false);
    const index = JSON.parse(read('public/assets/streets/index.json'));
    applyStreetIndex(index);
    const ecology = JSON.parse(read('public/assets/content/street-ecology.json'));
    setStreetEcologyCatalog(ecology);
    assert.equal(index.default, HECHEY);
    const data = await loadStreetDataFromFs(HECHEY, join(root, 'public/assets/streets'));
    const population = populationForStreet(HECHEY, ecologyForStreet(HECHEY), { starter: true });
    const layout = streetQuoinLayout(data, { starter: true });
    assert.equal(population.quoins, 8, 'the planner\'s count');
    assert.equal(layout.length, 36, 'the street\'s layout: its 2012 file\'s 36');

    // What the server sends on arrival (quoins.go sync: every spot of data/quoins.json, none gone).
    const shipped = JSON.parse(readFileSync(serverPath('data/quoins.json'), 'utf8')).streets[HECHEY];
    assert.equal(shipped.length, 36);
    const sync = { t: 'quoins', street: HECHEY, shared: true, gone: [], quoins: shipped.map(([x, y, type, cls], i) => ({ i, x, y, type, class: cls })) };

    const client = fakeClient();
    const engine = fakeEngine(client, { population, naturalQuoinCount: () => layout.length });
    // game.js spawned the street's natural quoins (spawnQuoins) before the features' onStreetEnter.
    layout.forEach(([x, y, type], i) => engine.quoins.push({ x, y, typeId: type, naturalQuoinIndex: i, visible: true }));
    sharedQuoinsFeature.attach?.(engine, client);
    sharedQuoinsFeature.onStreetEnter({}, engine);
    client.street = HECHEY;
    client.emit('roster', { street: HECHEY, players: [] });
    client.emit('msg:quoins', sync);
    sharedQuoinsFeature.onTick(16, 0, engine);
    const shown = engine.quoins.filter((q) => q.sharedQuoin);
    assert.equal(shown.length, 36, `${shown.length} of 36 shown online`);
    assert.deepEqual(shown.map((q) => q.naturalQuoinIndex).sort((a, b) => a - b), [...Array(36).keys()]);

    // One that comes back after a grab shows too, past the planner's eight.
    const q30 = shown.find((q) => q.naturalQuoinIndex === 30);
    client.emit('msg:quoin_taken', { street: HECHEY, i: 30, id: 2, name: 'Bo', type: shipped[30][2], amount: 1 });
    sharedQuoinsFeature.onTick(16, 0, engine);
    client.emit('msg:quoin_back', { street: HECHEY, i: 30 });
    sharedQuoinsFeature.onTick(16, 0, engine);
    assert.ok(q30 && engine.quoins.some((q) => q.naturalQuoinIndex === 30 && q.sharedQuoin), 'quoin 30 back');
    sharedQuoinsFeature.detach?.(engine);
  });

  it('game.js counts the street\'s own layout for the feature (spawnQuoins\' points)', () => {
    const game = read('public/game.js');
    assert.match(game, /naturalQuoinCount: \(\) => \(naturalQuoins\.tsid && naturalQuoins\.tsid === currentStreetTsid \? naturalQuoins\.points\.length : null\)/);
    assert.doesNotMatch(read('public/js/features/shared-quoins-feature.js'), /Number\(engine\.population\.quoins\) : (spots\.size|Infinity)/);
  });
});
