/**
 * Feeling Called Love online (Amorous Philtre, the Rug's Munch). Glitch: "a contagious 10% mood
 * boost" (catalog_buffs.js 709-738); a player with it who bumps one without it passes it on
 * (players/player.js 3168-3172), the giver losing it and the receiver taking the remaining time,
 * with 2 s before a giver can pass and 45 s before a receiver can take it again
 * (players/inc_buffs.js 645-657); the heart is an indicator everyone on the street sees
 * (inc_announcements.js 618-642). The realtime server holds it and decides the touches
 * (groddle-afternoon-server love.go); this checks the page's side in
 * js/features/potions-feature.js, and that solo stays as it was.
 * Run: node --test tests/potions-love-mp.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { potionsFeature, usePotionNow } from '../public/js/features/potions-feature.js?v=919ba7ec';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=cf2b304f';
import { SERVER_DIR, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const LOVE = 'feeling_called_love';

before(async () => { await loadContentCatalogsFromDir(join(root, 'public/assets/content')); });
beforeEach(() => potionsFeature._reset());

function mockClient({ state = 'online', id = 7 } = {}) {
  const listeners = new Map();
  return {
    state,
    me: { id },
    sent: [],
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
      return () => {};
    },
    send(kind, payload = {}) {
      this.sent.push({ t: kind, ...payload });
      return true;
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
}

function rig({ mode = 'multiplayer', client = mockClient(), inv = { potion_amorous_philtre: 1 } } = {}) {
  const buffs = {};
  const engine = {
    mode,
    inv: { ...inv },
    pc: { energy: 50, mood: 50, energyMax: 100, moodMax: 100, imaginationUpgrades: [] },
    player: { x: 500, y: 400, baseScale: 0.5 },
    interactables: [],
    streetTsid: 'GLOVESTREET',
    street: { bounds: { l: 0, t: 0 }, signposts: [] },
    quoinState: { dailyLimit: 100, collectedToday: 0 },
    shrineState: { favor: {}, emblems: {} },
    data: {},
    hasBuff: (id) => Boolean(buffs[id] && buffs[id].expiresAt > Date.now()),
    buffRow: (id) => (buffs[id] && buffs[id].expiresAt > Date.now() ? buffs[id] : null),
    applyBuff(id) { buffs[id] = { classTsid: id, appliedAt: Date.now(), expiresAt: Date.now() + 60_000 }; return { ok: true }; },
    removeBuff(id) { delete buffs[id]; return { ok: true }; },
    achievement() {}, playSound() {}, pushActivity() {}, toast() {}, refreshPack() {}, save() {},
    setData(k, v) { this.data[k] = String(v); },
    param: () => null, floatText() {}, metabolicGate: () => ({ ok: true }), homeContext: () => ({ inHome: false }),
    transientInstance: () => false, inScene: () => false, dropWorldStack() {}, unregister() {},
    query(hook) {
      if (hook === 'realtimeClient') return mode === 'multiplayer' ? client : null;
      return null;
    },
  };
  return { engine, client, buffs };
}

const quaff = (engine) => {
  if (usePotionNow(engine, 'potion_amorous_philtre')) potionsFeature._complete(engine);
};
const loveSets = (c) => c.sent.filter((m) => m.t === 'love_set');

describe('Feeling Called Love online (love.go)', () => {
  it('solo: the quaff is the page\'s alone, as before', () => {
    const { engine, buffs } = rig({ mode: 'solo' });
    quaff(engine);
    assert.ok(buffs[LOVE], 'the buff');
    assert.equal(engine.pc.mood, 60, '+10% of max mood');
  });

  it('online: a connect tells the server our buff (none), and a quaff tells it fresh', () => {
    const { engine, client } = rig();
    potionsFeature.onTick(16, 1000, engine);
    assert.deepEqual(loveSets(client), [{ t: 'love_set', ms: 0 }], 'the page says it knows love frames');
    quaff(engine);
    const fresh = loveSets(client).at(-1);
    assert.equal(fresh.fresh, true);
    assert.ok(fresh.ms > 59_000 && fresh.ms <= 60_000, `ms ${fresh.ms}`);
    assert.equal(engine.data.potionLoveSent, 'on');
  });

  it('a reconnect resends the buff as it stands (not fresh)', () => {
    const { engine, client } = rig();
    potionsFeature.onTick(16, 1000, engine);
    quaff(engine);
    client.sent.length = 0;
    client.emit('state', { state: 'offline' });
    client.emit('state', { state: 'online' });
    const again = loveSets(client);
    assert.equal(again.length, 1);
    assert.ok(again[0].ms > 59_000 && !again[0].fresh);
  });

  it('love_got: the buff with the giver\'s time left and its +10% mood; love_gave takes it away', () => {
    const { engine, client, buffs } = rig({ inv: {} });
    potionsFeature.onTick(16, 1000, engine);
    client.emit('msg:love_got', { from: 9, name: 'Bo', ms: 41_000 });
    assert.ok(buffs[LOVE], 'the buff');
    const left = buffs[LOVE].expiresAt - Date.now();
    assert.ok(left > 40_000 && left <= 41_000, `left ${left}`);
    assert.equal(engine.pc.mood, 60);
    assert.equal(potionsFeature._state().last, 'love:got:9');
    client.sent.length = 0;
    client.emit('msg:love_gave', { to: 11, name: 'Cy' });
    assert.equal(buffs[LOVE], undefined);
    assert.equal(potionsFeature._state().last, 'love:gave:11');
    potionsFeature.onTick(16, 1100, engine);
    assert.equal(loveSets(client).length, 0, 'a given love needs no word back');
  });

  it('a buff that ends early here tells the server', () => {
    const { engine, client } = rig();
    potionsFeature.onTick(16, 1000, engine);
    quaff(engine);
    client.sent.length = 0;
    engine.removeBuff(LOVE);
    potionsFeature.onTick(16, 1100, engine);
    assert.deepEqual(loveSets(client), [{ t: 'love_set', ms: 0 }]);
  });

  it('the others\' hearts: on, off, a player who leaves, and the street\'s list on arrival', () => {
    const { engine, client } = rig();
    potionsFeature.onTick(16, 1000, engine);
    client.emit('msg:love', { id: 9, on: true, ms: 30_000 });
    client.emit('msg:love', { id: 7, on: true, ms: 30_000 }); // our own: the buff draws ours
    assert.equal(engine.data.potionLoveHearts, '9');
    client.emit('msg:love', { id: 9, on: false });
    assert.equal(engine.data.potionLoveHearts, '');
    client.emit('msg:love_state', { street: 'GLOVESTREET', hearts: [{ id: 12, ms: 5000 }, { id: 13, ms: 9000 }] });
    assert.equal(engine.data.potionLoveHearts, '12,13');
    client.emit('left', { id: 12 });
    potionsFeature.onTick(16, 1100, engine);
    assert.equal(engine.data.potionLoveHearts, '13');
    client.emit('msg:love_state', { street: 'GSOMEWHEREELSE', hearts: [{ id: 14, ms: 5000 }] });
    assert.equal(engine.data.potionLoveHearts, '13', 'a list for another street is not this one\'s');
    potionsFeature.onStreetClear(engine);
    assert.deepEqual(potionsFeature._state().hearts, [], 'a new street sends its own list');
  });

  it('the server module and the delivery table know the frames', { skip: skipWithoutServer }, () => {
    const src = readFileSync(join(SERVER_DIR, 'love.go'), 'utf8');
    for (const k of ['love_set', 'love_got', 'love_gave', '"love"', 'love_state']) assert.ok(src.includes(k), k);
    const delivery = readFileSync(join(SERVER_DIR, 'delivery.go'), 'utf8');
    for (const k of ['"love"', '"love_got"', '"love_gave"', '"love_state"']) assert.ok(delivery.includes(k), k);
    assert.ok(existsSync(join(SERVER_DIR, 'love_test.go')));
  });
});
