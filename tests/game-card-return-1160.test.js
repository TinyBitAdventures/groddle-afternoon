/**
 * #1160 (root R78): leaving a game card's trip (a Ticket to Paradise course) put the player on Hechey
 * Track. The way out cleared the run before the trip home, so for a frame the page's street
 * (PARADISE_<course>) looked public and the realtime tick asked the server to join it; the server's
 * street gate refused it as unknown, and the refusal's way back had no street (entering Paradise had
 * sent a leave, and leave() forgot the street), so it fell to the starter street after the trip home
 * had landed. Glitch saved the place you came from (players/inc_instances.js 85) and sent you back
 * there (172).
 *
 *  (a) the join guard (js/shared-street.js joinableStreet / sharedStreet) never names a one-player
 *      instance's id, and takes every id the server knows;
 *  (b) a leave keeps the street to return to (js/realtime-client.js), so a refused join goes back;
 *  (c) the Paradise way out, run in its order against a real client, sends no PARADISE_ join;
 *  (d) each one-player instance's way out holds the instance until the trip home lands
 *      (js/instance-holds.js createInstanceTripHold, game.js holdInstanceUntilHome).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as sharedStreetModule from '../public/js/shared-street.js?v=db8ffbbe';
import * as instanceHolds from '../public/js/instance-holds.js?v=42271e32';
import { createRealtimeClient } from '../public/js/realtime-client.js?v=bc203f39';
import { streetRefused } from '../public/js/features/realtime-feature.js?v=9d5ca39b';
import { loadStreetIndexObject, resolveIndexTsid, STREET_INDEX } from '../public/js/street-loader.js?v=d2ec8002';
import { streetIdsData } from '../tools/build-realtime-street-ids.mjs';
import { GREEDY_STREET_ID } from '../public/js/greedy-street-spirit.js?v=b0ce2437';
import { SUMMERS_DAY_BONUS_ID } from '../public/js/summers-day.js?v=25cfadf3';
import { ROOK_MUSEUM_STREET_ID } from '../public/js/rook-museum.js?v=cc091e1c';
import { FOUR_LETTER_ROOM_ID } from '../public/js/four-letter-quest.js?v=1f99ccdd';
import { LEGALIZE_BACK_ALLEY_TSID } from '../public/js/legalize-it.js?v=873e24c1';
import { ROOK_WOODS_STREET_ID } from '../public/js/rook-woods.js?v=3ec8f1fc';

const root = join(import.meta.dirname, '..');
loadStreetIndexObject(JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')));
const streetExists = (t) => Boolean(resolveIndexTsid(t));
const { joinableStreet, sharedStreet } = sharedStreetModule;

const CEBARKUL = 'GIF12PMQ5121D68'; // Cebarkul, where the repro started
const SOLO_INSTANCES = [
  'PARADISE_RADIAL_HEIGHTS',
  'PARADISE_STARLIT_NIGHT',
  'PARADISE_CLOUD_RINGS',
  SUMMERS_DAY_BONUS_ID,
  GREEDY_STREET_ID,
  ROOK_MUSEUM_STREET_ID,
  FOUR_LETTER_ROOM_ID,
  LEGALIZE_BACK_ALLEY_TSID,
  ROOK_WOODS_STREET_ID,
];

/** A page's engine: the street it stands on, and whether a feature holds it as an instance. */
function pageEngine(streetTsid, { transient = false, own = null } = {}) {
  return {
    player: { x: 100, y: -200 },
    streetTsid,
    streetExists,
    transientInstance: () => transient,
    homeContext: () => ({ inHome: false }),
    query: (h) => (h === 'realtimeStreet' ? own : null),
  };
}

describe('#1160 (a): a join never names a one-player instance', () => {
  it('refuses each solo instance id the server cannot know', () => {
    assert.equal(typeof joinableStreet, 'function', 'js/shared-street.js joinableStreet');
    for (const id of SOLO_INSTANCES) {
      assert.equal(joinableStreet(id, { streetExists }), false, id);
      // Its run already cleared (the instance check false): still never named.
      assert.equal(sharedStreet(pageEngine(id)), '', id);
    }
  });

  it('takes every id the server knows: the street index, home scenes, homes, halls and the instances it mints', () => {
    assert.equal(typeof joinableStreet, 'function', 'js/shared-street.js joinableStreet');
    const ids = Object.keys(streetIdsData().ids);
    assert.ok(ids.length > 1400, 'the street ids list');
    const minted = ['PARTY_ABC123', 'RACE_0123456789ABCDEF', 'CROWNS_7F3A', 'MAYHEM_12', 'TRAIN_0123456789ABCDEF'];
    for (const id of [...ids, ...minted]) assert.equal(joinableStreet(id, { streetExists }), true, id);
    assert.equal(sharedStreet(pageEngine(CEBARKUL)), CEBARKUL);
    assert.equal(sharedStreet(pageEngine('GIFBDAYPARTY001', { own: 'PARTY_ABC123' })), 'PARTY_ABC123');
  });
});

/** Minimal fake WebSocket for driving a real createRealtimeClient. */
async function onlineClient(me = { id: 5, name: 'Ada' }) {
  const sockets = [];
  class FakeWS {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      sockets.push(this);
    }
    send(raw) { this.sent.push(JSON.parse(raw)); }
    close(code = 1000) {
      this.readyState = 3;
      this.onclose?.({ code, reason: '' });
    }
    open() {
      this.readyState = 1;
      this.onopen?.();
    }
    recv(msg) { this.onmessage?.({ data: JSON.stringify(msg) }); }
  }
  FakeWS.OPEN = 1;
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
  return { client, ws };
}

/** features/realtime-feature.js session.tick's street step: join the shared street, else leave. */
function tickStreet(engine, client) {
  const street = sharedStreet(engine);
  if (street !== client.wanted) {
    if (street) client.join({ street, x: engine.player.x, y: engine.player.y });
    else client.leave();
  }
}

const refusalEngine = (known) => {
  const entered = [];
  return {
    entered,
    streetExists: (t) => known.includes(t),
    enter(tsid, opts) { entered.push([tsid, opts]); return Promise.resolve(true); },
    toast() {},
    pushActivity() {},
  };
};

describe('#1160 (b): a leave keeps the street to return to', () => {
  it('a join refused after a leave goes back to the street left from, not Hechey Track', async () => {
    const { client, ws } = await onlineClient();
    client.join({ street: CEBARKUL, x: 1, y: 2 });
    ws.recv({ t: 'street', street: CEBARKUL, players: [] });
    client.leave();
    assert.equal(client.street, '');
    assert.equal(client.lastStreet, CEBARKUL, 'the street left from');
    const engine = refusalEngine([CEBARKUL]);
    let back = '';
    client.on('error', ({ code, message }) => {
      if (code === 'street_unavailable') back = streetRefused(engine, client, message, new Set());
    });
    client.join({ street: 'GA93VBH3H3D38HF', x: 1, y: 2 });
    ws.recv({ t: 'error', code: 'street_unavailable', message: 'Your teleportation target is unavailable.' });
    assert.equal(back, CEBARKUL);
    assert.notEqual(back, STREET_INDEX.default);
    assert.deepEqual(engine.entered, [[CEBARKUL, { quiet: true, bypassFeatureGates: true }]]);
  });
});

describe('#1160 (c): the Paradise way out sends no PARADISE_ join', () => {
  it('in returnFromParadise\'s order: run cleared, then the trip home, then home', async () => {
    const { client, ws } = await onlineClient();
    const engine = pageEngine(CEBARKUL);
    tickStreet(engine, client);
    ws.recv({ t: 'street', street: CEBARKUL, players: [] });
    // Activate the ticket: the course is a one-player instance, held while the run is on.
    engine.streetTsid = 'PARADISE_RADIAL_HEIGHTS';
    engine.transientInstance = () => true;
    tickStreet(engine, client);
    // Leave and Back to Ur: the run clears (paradiseRun = null) before the trip home starts, and
    // the page still stands on the course for the trip's first frames.
    engine.transientInstance = () => false;
    tickStreet(engine, client);
    tickStreet(engine, client);
    // The trip home lands.
    engine.streetTsid = CEBARKUL;
    tickStreet(engine, client);
    const joins = ws.sent.filter((m) => m.t === 'join').map((m) => m.street);
    assert.deepEqual(joins.filter((s) => s.startsWith('PARADISE_')), [], 'no join for the course');
    assert.deepEqual(joins, [CEBARKUL, CEBARKUL]);
    assert.equal(client.wanted, CEBARKUL);
  });

  it('the realtime tick names its street through sharedStreet', () => {
    const src = readFileSync(join(root, 'public/js/features/realtime-feature.js'), 'utf8');
    assert.match(src, /const street = sharedStreet\(engine\);\n\s+if \(street !== client\.wanted\) \{\n\s+engine\.query\?\.\('buddyLeftSaid'\);\n\s+if \(street\) \{/);
  });
});

describe('#1160 (d): a one-player instance stays held until the trip home lands', () => {
  it('createInstanceTripHold holds the street the trip starts on, until the page leaves it', async () => {
    assert.equal(typeof instanceHolds.createInstanceTripHold, 'function', 'js/instance-holds.js createInstanceTripHold');
    let street = 'GHVJQH26ERF3VMJ';
    const hold = instanceHolds.createInstanceTripHold(() => street);
    assert.equal(hold.held(), false);
    let landed;
    const trip = hold.hold(() => new Promise((resolve) => { landed = resolve; }));
    assert.equal(hold.held(), true, 'held on the way out');
    street = CEBARKUL;
    assert.equal(hold.held(), false, 'the trip landed');
    landed(true);
    assert.equal(await trip, true);
    // A trip that failed: the page still on the instance, the hold ends when the trip settles.
    street = 'GHVJQH26ERF3VMJ';
    await assert.rejects(hold.hold(async () => { throw new Error('no street'); }));
    assert.equal(hold.held(), false);
  });

  it("each way out runs its trip home under the hold, and the hold counts as an instance", () => {
    const src = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.ok(/transientInstance: \(\) => anyTransientInstance\(\) \|\| instanceTripHeld\(\)/.test(src), 'engine.transientInstance counts the trip hold');
    for (const name of [
      'returnFromParadise',
      'leaveHogHaulRace',
      'leaveFourLetterQuest',
      'leaveLegalizeIt',
      'returnFromWinterWalk',
      'returnFromSummersDay',
      'returnFromRookWoods',
      'returnFromRookMuseum',
      'returnFromDeEmbiggenify',
    ]) {
      const at = src.indexOf(`async function ${name}(`);
      assert.ok(at > 0, name);
      const body = src.slice(at, src.indexOf('\n}\n', at));
      assert.match(body, /await holdInstanceUntilHome\(\(\) => /, `${name}: the trip home under the hold`);
      assert.doesNotMatch(body.replace(/holdInstanceUntilHome\(\(\) => [^]*?\)\);/, ''), /await enterStreet(WithTransition)?\(/, `${name}: no trip outside the hold`);
    }
    // Storyland already ends its run only once you have arrived (R46).
    const greedy = src.slice(src.indexOf('async function returnFromGreedyStreetSpirit('));
    assert.ok(greedy.indexOf('await enterStreetWithTransition(destination.tsid') < greedy.indexOf('greedyStreetState = null;'));
    const qi = readFileSync(join(root, 'public/js/features/quest-instances-feature.js'), 'utf8');
    assert.match(qi, /engine\.holdInstanceUntilHome\(trip\)/, 'a quest room on its own street, held on the way out');
  });
});
