/**
 * #935: changing Looks showed "<name> left" then "<name> is here" to everyone on the street. The game
 * sent a new outfit as a second join of the same street (features/realtime-feature.js tick), and the
 * realtime server's join always leaves first (hub.go joinLocked): a "left", every leave hook (a hall
 * line place, a race or Crowns challenge, a Mayhem grace), then "joined". Glitch sent avatar_update to
 * the location (players/inc_avatar.js 704-714; glitch-client NCMsgHandler.as do_AVATAR_UPDATE): the
 * look alone. Now a "look" frame (server hub.go "look", answered to the others as "looked").
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createRealtimeClient } from '../public/js/realtime-client.js?v=d906f154';
import { sendNewLook } from '../public/js/features/realtime-feature.js?v=a0b9a1be';

const flush = () => new Promise((r) => setImmediate(r));

function rig() {
  const made = [];
  class FakeSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      made.push(this);
    }
    send(data) {
      this.sent.push(JSON.parse(data));
    }
    close() {
      this.readyState = 3;
    }
    open() {
      this.readyState = 1;
      this.onopen?.();
    }
    receive(msg) {
      this.onmessage?.({ data: JSON.stringify(msg) });
    }
  }
  const client = createRealtimeClient({
    ticket: async () => ({ ticket: 't', path: '/ws' }),
    baseUri: 'https://groddle.localhost/play/online/',
    WebSocket: FakeSocket,
    setTimeout: () => 0,
    clearTimeout: () => {},
    now: () => 1_000_000,
    random: () => 0.5,
  });
  return { client, last: () => made.at(-1) };
}

async function online(r, hello) {
  r.client.join({ street: 'GHOUSE', x: 100, y: 0, look: { v: 1, vector: { outfit: 'one' } } });
  r.client.start();
  await flush();
  const ws = r.last();
  ws.open();
  ws.receive({ t: 'hello', you: { id: 1, name: 'Ada' }, ...hello });
  ws.receive({ t: 'street', street: 'GHOUSE', players: [{ id: 2, name: 'Bo', x: 0, y: 0, look: { v: 1, vector: { outfit: 'a' } } }] });
  ws.sent.length = 0;
  return ws;
}

describe('#935: a change of outfit is no leave and join', () => {
  it('a new look goes to the street as a look frame, never a second join', async () => {
    const r = rig();
    const ws = await online(r, { look: true });
    const went = sendNewLook(r.client, 'GHOUSE', { x: 100, y: 0, dir: 1, anim: 'stand' }, { v: 1, vector: { outfit: 'two' } });
    assert.equal(went, 'look');
    assert.deepEqual(ws.sent.map((m) => m.t), ['look'], `sent ${JSON.stringify(ws.sent)}: a join tells the street you left and came back`);
    assert.deepEqual(ws.sent[0].look, { v: 1, vector: { outfit: 'two' } });
    // A reconnect's join carries the new look.
    ws.sent.length = 0;
    ws.receive({ t: 'hello', you: { id: 1, name: 'Ada' }, look: true });
    assert.deepEqual(ws.sent.find((m) => m.t === 'join')?.look, { v: 1, vector: { outfit: 'two' } });
  });

  it('someone else\'s new look redraws them where they stand, with no left or joined', async () => {
    const r = rig();
    const ws = await online(r, { look: true });
    const heard = [];
    for (const k of ['looked', 'left', 'joined']) r.client.on(k, (p) => heard.push([k, p]));
    ws.receive({ t: 'looked', id: 2, look: { v: 1, vector: { outfit: 'b' } } });
    ws.receive({ t: 'looked', id: 99, look: { v: 1 } });
    assert.deepEqual(heard.map(([k]) => k), ['looked']);
    assert.deepEqual(heard[0][1].look, { v: 1, vector: { outfit: 'b' } });
    assert.deepEqual(r.client.players.find((p) => p.id === 2).look, { v: 1, vector: { outfit: 'b' } });
    assert.equal(r.client.here, 2);
  });

  it('a server without look frames still gets the join again', async () => {
    const r = rig();
    const ws = await online(r, {});
    assert.equal(sendNewLook(r.client, 'GHOUSE', { x: 100, y: 0, dir: 1, anim: 'stand' }, { v: 1, vector: { outfit: 'two' } }), 'join');
    assert.deepEqual(ws.sent.map((m) => m.t), ['join']);
    assert.equal(r.client.send('look', { look: {} }), false, 'look is a core kind, not a module one');
  });
});
