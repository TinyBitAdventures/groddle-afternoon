/**
 * Lane tphard (Austin 2026-12-09: "Players shouldn't be able to use the teleport command to teleport
 * where the game wouldn't normally let them. The one exception being administrators."): the realtime
 * server takes a join only to a street the game shares (groddle-afternoon-server streetgate.go), from
 * data/streets.json, which tools/build-realtime-streets.mjs writes from the game's own street index
 * and the places it never shares. A refused join ("street_unavailable") takes the player back to the
 * street the server last had them on (features/realtime-feature.js streetRefused).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';
import { refusedCounts, streetsData } from '../tools/build-realtime-streets.mjs';
import { streetIdsData } from '../tools/build-realtime-street-ids.mjs';
import { PRIVATE_STREETS } from '../public/js/private-streets.js?v=e0a38930';
import { ROOM_STREETS } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';
import { createRealtimeClient } from '../public/js/realtime-client.js?v=29e11115';
import { streetRefused } from '../public/js/features/realtime-feature.js?v=17160567';
import { homesFeature } from '../public/js/features/homes-feature.js?v=b757a89c';
import { HOME_APARTMENT_TSID, HOME_INTERIOR_TSID, HOME_STREET_TSID, HOME_TREEHOUSE_TSID } from '../public/js/homes.js?v=42f864ac';
import { STREET_INDEX } from '../public/js/street-loader.js?v=d2ec8002';

const root = join(import.meta.dirname, '..');

describe('the streets the realtime server lets a game stand on (streetgate.go)', () => {
  const data = streetsData();

  it("holds the game's whole street index, and refuses only the places the game never shares", () => {
    const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8'));
    assert.equal(data.streets.length, Object.keys(index.streets).length);
    assert.deepEqual(refusedCounts(data), { template: 44, quest: 5, held: 0, lab: 3, lab_home: 2 });
    for (const t of PRIVATE_STREETS) assert.equal(data.refused[t], 'template', t);
    for (const list of Object.values(ROOM_STREETS)) for (const t of list) assert.equal(data.refused[t], 'quest', t);
    assert.equal(data.refused.GHFQOLEIHN63P27, 'template', 'a Paradise course is held as an instance');
    // Never refused: the starter street, a street still being built (Middle Arbor), a hall street, a
    // quarter block; the Party Space templates are the server's own rule (a party with its space running).
    for (const t of ['GLI2V0UN7RD1T2J', 'GCR101UN0NJ1QPQ', 'GA947SLPDPB22IF', 'GHALLROOM00692', 'GQRMM1100BLOCK1', 'GDOBUP8IR8E2IPH']) {
      assert.ok(data.streets.includes(t), t);
      assert.equal(data.refused[t], undefined, t);
    }
  });

  it('is current in the realtime server repo', { skip: skipWithoutServer }, () => {
    assert.equal(readFileSync(serverPath('data', 'streets.json'), 'utf8'), `${JSON.stringify(data)}\n`, 'run node tools/build-realtime-streets.mjs');
    assert.match(readFileSync(serverPath('streetgate.go'), 'utf8'), /\/\/go:embed data\/streets\.json/);
    const ids = streetIdsData(data);
    assert.equal(readFileSync(serverPath('testdata', 'game-street-ids.json'), 'utf8'), `${JSON.stringify(ids)}\n`, 'run node tools/build-realtime-street-ids.mjs');
  });
});

/** Minimal fake WebSocket for driving a real createRealtimeClient in tests. */
function makeFakeSocket() {
  const sockets = [];
  class FakeWS {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      sockets.push(this);
    }
    send(raw) { this.sent.push(JSON.parse(raw)); }
    close(code = 1000, reason = '') {
      this.readyState = 3;
      this.onclose?.({ code, reason });
    }
    open() {
      this.readyState = 1;
      this.onopen?.();
    }
    recv(msg) {
      this.onmessage?.({ data: JSON.stringify(msg) });
    }
  }
  FakeWS.OPEN = 1;
  return { FakeWS, sockets };
}

async function onlineClientOn(street, me = { id: 5, name: 'Ada' }) {
  const { FakeWS, sockets } = makeFakeSocket();
  const client = createRealtimeClient({
    ticket: async () => ({ ticket: 'tok', path: '/ws' }),
    baseUri: 'https://groddle.localhost/play/online/',
    WebSocket: FakeWS,
    setTimeout: () => 1,
    clearTimeout: () => {},
  });
  client.start();
  await Promise.resolve();
  await Promise.resolve();
  const ws = sockets[0];
  ws.open();
  ws.recv({ t: 'hello', you: me, look: true });
  client.join({ street, x: 100, y: 500, dir: 1, anim: 'stand' });
  ws.recv({ t: 'street', street, players: [] });
  return { client, ws };
}

describe('a refused street takes you back (features/realtime-feature.js streetRefused)', () => {
  const fakeEngine = (known, extra = {}) => {
    const log = { entered: [], toasts: [], activity: [] };
    return {
      log,
      streetExists: (t) => known.includes(t),
      enter(tsid, opts) { log.entered.push([tsid, opts]); return Promise.resolve(true); },
      toast(t) { log.toasts.push(t); },
      pushActivity(t) { log.activity.push(t); },
      ...extra,
    };
  };

  it('to the street the server last had you on, with the words, once per street asked for', () => {
    const engine = fakeEngine(['GLI3272LOTD1B1F']);
    const client = { wanted: 'GA93VBH3H3D38HF', street: 'GLI3272LOTD1B1F' };
    const seen = new Set();
    assert.equal(streetRefused(engine, client, 'Your teleportation target is unavailable.', seen), 'GLI3272LOTD1B1F');
    assert.deepEqual(engine.log.entered, [['GLI3272LOTD1B1F', { quiet: true, bypassFeatureGates: true }]]);
    assert.deepEqual(engine.log.toasts, ['Your teleportation target is unavailable.']);
    assert.equal(streetRefused(engine, client, '', seen), '', 'no bounce back and forth');
    assert.equal(engine.log.entered.length, 1);
  });

  it('refused from a street with a real client (after sendJoin cleared client.street) goes back to that street, not Hechey Track', async () => {
    const { client, ws } = await onlineClientOn('GLI3272LOTD1B1F');
    const engine = fakeEngine(['GLI3272LOTD1B1F']);
    const seen = new Set();
    let got = '';
    client.on('error', ({ code, message }) => {
      if (code === 'street_unavailable') got = streetRefused(engine, client, message, seen);
    });
    client.join({ street: 'GA93VBH3H3D38HF', x: 100, y: 500, dir: 1, anim: 'stand' });
    assert.equal(client.street, '', 'sendJoin clears client.street while awaiting the new street');
    ws.recv({ t: 'error', code: 'street_unavailable', message: 'Your teleportation target is unavailable.' });
    assert.equal(got, 'GLI3272LOTD1B1F');
    assert.deepEqual(engine.log.entered, [['GLI3272LOTD1B1F', { quiet: true, bypassFeatureGates: true }]]);
  });

  it('refused from your own home puts you back in that home place, not on Hechey Track', async () => {
    const ownHomes = [HOME_STREET_TSID, HOME_INTERIOR_TSID, HOME_APARTMENT_TSID, HOME_TREEHOUSE_TSID];
    const cases = [
      ['HOME_5', HOME_STREET_TSID, {}],
      ['HOUSE_5', HOME_INTERIOR_TSID, { homeFloor: 0 }],
      ['HOUSE_5_2', HOME_INTERIOR_TSID, { homeFloor: 2 }],
      ['TOWER_5_3', HOME_INTERIOR_TSID, { towerFloor: 3 }],
      ['APT_5', HOME_APARTMENT_TSID, {}],
      ['TREE_5', HOME_TREEHOUSE_TSID, {}],
    ];
    for (const [serverStreet, wantTsid, wantOpts] of cases) {
      const { client, ws } = await onlineClientOn(serverStreet, { id: 5, name: 'Ada' });
      const engine = fakeEngine(ownHomes);
      let got = '';
      client.on('error', ({ code, message }) => {
        if (code === 'street_unavailable') got = streetRefused(engine, client, message, new Set());
      });
      client.join({ street: 'GA93VBH3H3D38HF', x: 100, y: 500, dir: 1, anim: 'stand' });
      ws.recv({ t: 'error', code: 'street_unavailable', message: 'Your teleportation target is unavailable.' });
      assert.equal(got, wantTsid, `${serverStreet} should return to ${wantTsid}`);
      assert.deepEqual(engine.log.entered, [[wantTsid, { quiet: true, bypassFeatureGates: true, ...wantOpts }]], serverStreet);
    }
  });

  it("refused from someone else's home uses sceneReturnTo, or falls back to the starter street", async () => {
    const { client, ws } = await onlineClientOn('HOME_9', { id: 5, name: 'Ada' });
    const engine = fakeEngine([HOME_STREET_TSID, 'GLI3272LOTD1B1F'], { sceneReturnTo: { tsid: 'GLI3272LOTD1B1F' } });
    let got = '';
    client.on('error', ({ code, message }) => {
      if (code === 'street_unavailable') got = streetRefused(engine, client, message, new Set());
    });
    client.join({ street: 'GA93VBH3H3D38HF', x: 100, y: 500, dir: 1, anim: 'stand' });
    ws.recv({ t: 'error', code: 'street_unavailable', message: 'Your teleportation target is unavailable.' });
    assert.equal(got, 'GLI3272LOTD1B1F');
  });

  it('refused from a hall room or Bureaucratic Hall returns to its street, not Hechey Track', async () => {
    for (const [from, want] of [['HALLCLUB_692', 'GA51318ODPB2UF7'], ['HALL_LDOCV86VHCD245F', 'GA5I10NJDL52TKD']]) {
      const { client, ws } = await onlineClientOn(from, { id: 5, name: 'Ada' });
      const engine = fakeEngine([want]);
      let got = '';
      client.on('error', ({ code, message }) => {
        if (code === 'street_unavailable') got = streetRefused(engine, client, message, new Set());
      });
      client.join({ street: 'GA93VBH3H3D38HF', x: 100, y: 500, dir: 1, anim: 'stand' });
      ws.recv({ t: 'error', code: 'street_unavailable', message: 'Your teleportation target is unavailable.' });
      assert.equal(got, want, from);
    }
  });

  it('to the starter street when the server had you on none the game knows', () => {
    const engine = fakeEngine([]);
    assert.equal(streetRefused(engine, { wanted: 'GIFII3UBRFB3KBE', street: '' }), STREET_INDEX.default);
    assert.equal(streetRefused(engine, { wanted: 'GA93VBH3H3D38HF', street: 'HOME_5' }), STREET_INDEX.default);
    assert.equal(streetRefused(engine, { wanted: '', street: '' }), '', 'nothing asked, nothing done');
  });

  it("is the game's answer to the server's street_unavailable and guards engine.enter's home branch", () => {
    const src = readFileSync(join(root, 'public/js/features/realtime-feature.js'), 'utf8');
    assert.match(src, /code === 'street_unavailable'\) \{\n\s+if \(streetRefused\(engine, client, message, refusedStreets\)\)/);
    const gameSrc = readFileSync(join(root, 'public/game.js'), 'utf8');
    const branch = gameSrc.slice(gameSrc.indexOf('async enter(tsid, opts = {})'), gameSrc.indexOf('async enter(tsid, opts = {})') + 1400);
    assert.match(branch, /if \(!homeState\.owned\) return false;/, 'home branch of engine.enter requires an owned home');
    assert.match(branch, /features\.query\('prepareHomePlace', tsid, opts, engine\) === false/, 'home branch prepares the requested home room');
  });

  it('homesFeature.prepareHomePlace restores apartment/treehouse after leaving and clears them for house', () => {
    assert.equal(typeof homesFeature.prepareHomePlace, 'function');
    const aptSpot = { street: 'GDOBRNDMU2V2Q34', lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };
    const treeSpot = { street: 'GQRTH1000BLOCK1', x: 520, label: 'Doon Way Treehouses' };
    const stubEngine = {
      homeContext: () => ({ owned: true, inHome: false }),
      query: (name) => (name === 'apartmentShortcut' ? aptSpot : name === 'treehouseDoorSpot' ? treeSpot : null),
    };
    assert.equal(homesFeature.prepareHomePlace(HOME_APARTMENT_TSID, {}, stubEngine), true);
    assert.equal(homesFeature.homeRoomLabel('interior'), '240 Gregarious Towers');
    assert.equal(homesFeature.prepareHomePlace(HOME_TREEHOUSE_TSID, {}, stubEngine), true);
    assert.equal(homesFeature.homeRoomLabel('interior'), 'Your Treehouse');
    assert.equal(homesFeature.prepareHomePlace(HOME_INTERIOR_TSID, { homeFloor: 0 }, stubEngine), true);
    assert.equal(homesFeature.homeRoomLabel('interior'), null);
  });
});
