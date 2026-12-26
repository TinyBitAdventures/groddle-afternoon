/**
 * Report #1384 (R31/R57): online midair drop snapped to ground when the jump-apex
 * `move` frame was held back by MOVE_EVERY_MS (100 ms) throttling.
 *
 * Matching Flash TSMainView.as:548 (`stopAvatar(..., and_send_movexy=true)`):
 * - realtime-client.js `move(..., { force: true })` / `flushMove()` sends the
 *   player's current pose immediately without waiting for MOVE_EVERY_MS.
 * - game.js flushes the pose right when the pack popover opens (freezing the
 *   avatar mid-jump) AND right before sending an online midair drop (`!player.onGround`)
 *   so drops.go `NearRecentPos` / `dropFloatAt` always sees the exact jump-apex (x, y).
 *
 * Run: node --test tests/midair-drop-mp-1384.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MOVE_EVERY_MS, createRealtimeClient } from '../public/js/realtime-client.js?v=fd0f7a47';
import { realtimeFeature } from '../public/js/features/realtime-feature.js?v=f4a763f0';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const flush = () => new Promise((r) => setImmediate(r));

function fakeTime(start = 1_000_000) {
  let t = start;
  let seq = 0;
  const timers = new Map();
  return {
    now: () => t,
    setTimeout: (fn, ms) => {
      const id = ++seq;
      timers.set(id, { at: t + Math.max(0, ms), fn });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        t = Math.max(t, due[1].at);
        due[1].fn();
        await flush();
      }
      t = end;
      await flush();
    },
  };
}

function fakeSockets() {
  const made = [];
  class FakeSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      made.push(this);
    }
    send(data) {
      if (this.readyState !== 1) throw new Error('not open');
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
  return { WebSocket: FakeSocket, last: () => made[made.length - 1] };
}

async function onlineOnStreet(street = 'GIF12PMQ5121D68', startPose = { x: 500, y: 600, dir: 1, anim: 'stand' }) {
  const time = fakeTime();
  const sockets = fakeSockets();
  const client = createRealtimeClient({
    ticket: async () => ({ ticket: 't1', path: '/ws' }),
    baseUri: 'https://groddle.localhost/play/online/',
    WebSocket: sockets.WebSocket,
    setTimeout: time.setTimeout,
    clearTimeout: time.clearTimeout,
    now: time.now,
    random: () => 0.5,
  });
  client.join({ street, ...startPose });
  client.start();
  await flush();
  const ws = sockets.last();
  ws.open();
  ws.receive({ t: 'hello', you: { id: 7, name: 'flask' } });
  ws.receive({ t: 'street', street, players: [] });
  return { time, ws, client };
}

describe('#1384 realtime-client immediate move flush', () => {
  it('move(..., { force: true }) and move({ ..., force: true }) bypass MOVE_EVERY_MS and cancel stale timers', async () => {
    const { time, ws, client } = await onlineOnStreet();
    const moves = () => ws.sent.filter((m) => m.t === 'move');

    // Ground move right after join window opens.
    await time.advance(MOVE_EVERY_MS);
    assert.equal(client.move({ x: 500, y: 600, dir: 1, anim: 'walk2x' }), true);
    assert.equal(moves().length, 1);

    // Mid-jump rising inside MOVE_EVERY_MS: held back by throttle.
    await time.advance(30);
    assert.equal(client.move({ x: 500, y: 510, dir: 1, anim: 'lift' }), false);
    assert.equal(moves().length, 1, 'normal frame is throttled inside MOVE_EVERY_MS');

    // Pack popover opens at jump apex 20 ms later (still inside MOVE_EVERY_MS): forced flush sends immediately.
    await time.advance(20);
    assert.equal(client.move({ x: 500, y: 420, dir: 1, anim: 'lift' }, { force: true }), true);
    assert.equal(moves().length, 2, 'forced move goes out immediately without waiting for MOVE_EVERY_MS');
    assert.deepEqual(moves()[1], { t: 'move', x: 500, y: 420, dir: 1, anim: 'lift' });

    // Advancing past the original MOVE_EVERY_MS window must NOT emit the superseded y=510 pose.
    await time.advance(MOVE_EVERY_MS * 2);
    assert.equal(moves().length, 2, 'superseded throttled pose was cancelled cleanly');

    // Inline force flag on the pose object works identically and avoids duplicate sends for the same pose.
    assert.equal(client.move({ x: 500, y: 420, dir: 1, anim: 'lift', force: true }), false, 'same pose is not duplicated');
    await time.advance(10);
    assert.equal(client.move({ x: 500, y: 410, dir: 1, anim: 'lift', force: true }), true);
    assert.deepEqual(moves()[2], { t: 'move', x: 500, y: 410, dir: 1, anim: 'lift' });
  });

  it('flushMove() flushes a queued pose or a given pose immediately, and precedes ground_drop on the wire', async () => {
    const { time, ws, client } = await onlineOnStreet();
    await time.advance(MOVE_EVERY_MS);
    client.move({ x: 640, y: 600, dir: 1, anim: 'walk1x' });

    // Jump upward inside MOVE_EVERY_MS: queued as pendingMove.
    await time.advance(35);
    assert.equal(client.move({ x: 640, y: 460, dir: 1, anim: 'lift' }), false);

    // Flushing with no args sends the queued pendingMove immediately.
    assert.equal(client.flushMove(), true);
    assert.deepEqual(ws.sent.at(-1), { t: 'move', x: 640, y: 460, dir: 1, anim: 'lift' });

    // Apex reached 15 ms later right before a midair ground_drop: flushMove(pose) sends move before ground_drop.
    await time.advance(15);
    assert.equal(client.flushMove({ x: 640, y: 430, dir: 1, anim: 'lift' }), true);
    assert.equal(client.send('ground_drop', { ref: 'd1', item: { c: 'npc_cubimal_fox', n: 1 }, x: 640, y: 410 }), true);

    const tail = ws.sent.slice(-2);
    assert.equal(tail[0].t, 'move');
    assert.equal(tail[0].y, 430);
    assert.equal(tail[1].t, 'ground_drop');
    assert.equal(tail[1].y, 410);
  });

  it('flushMove() returns false when off-street or offline', async () => {
    const { client } = await onlineOnStreet();
    client.leave();
    assert.equal(client.flushMove({ x: 100, y: 200 }), false);
    assert.equal(client.move({ x: 100, y: 200 }, { force: true }), false);
  });
});

describe('#1384 pack popover open and midair drop wiring', () => {
  const game = read('public/game.js');
  const rtFeature = read('public/js/features/realtime-feature.js');

  const body = (src, name) => {
    const at = src.indexOf(`function ${name}(`);
    assert.ok(at >= 0, name);
    return src.slice(at, src.indexOf('\n}\n', at));
  };

  it('realtimeFeature exposes realtimeFlushMove and uses client.move(poseOf(player), { force: true })', () => {
    assert.equal(typeof realtimeFeature.realtimeFlushMove, 'function');
    assert.equal(realtimeFeature.realtimeFlushMove({}), null, 'no-op in solo / before session');
    assert.match(rtFeature, /flushMove\(player = engine\.player\)\s*\{[\s\S]{0,240}client\.move\(poseOf\(player\), \{ force: true \}\)/);
    assert.match(rtFeature, /realtimeFlushMove\(engine\)\s*\{[\s\S]{0,120}session\.flushMove\(engine\?\.player\)/);
  });

  it('game.js flushes move immediately when opening the pack popover (TSMainView.as:548)', () => {
    const src = body(game, 'renderPackPopover');
    assert.match(src, /const opening = pop\.hidden;\s*\n\s*if \(opening\) closeWorldMenusForPack\(\);\s*\n\s*pop\.hidden = false;[\s\S]{0,360}if \(opening && player\) features\.query\('realtimeFlushMove', engine\);/);
  });

  it('game.js flushes midair pose right before sending an online shared drop in dropPackItem and dropPackStackAt', () => {
    const dropItem = body(game, 'dropPackItem');
    const flushAt = dropItem.indexOf("if (ownOn == null && !player.onGround) features.query('realtimeFlushMove', engine);");
    const shareAt = dropItem.indexOf("features.query('sharedDrop'");
    assert.ok(flushAt > 0, 'dropPackItem flushes midair pose');
    assert.ok(shareAt > flushAt, 'flush happens before sharedDrop');

    const atIdx = game.indexOf('dropPackStackAt(');
    assert.ok(atIdx > 0);
    const dropStackAt = game.slice(atIdx, game.indexOf('  takeDroppedStack(', atIdx));
    const stackFlushAt = dropStackAt.indexOf("if (floor && player && !player.onGround) features.query('realtimeFlushMove', engine);");
    const floorShareAt = dropStackAt.indexOf('packToSharedFloor(');
    assert.ok(stackFlushAt > 0, 'dropPackStackAt flushes midair pose');
    assert.ok(floorShareAt > stackFlushAt, 'flush happens before packToSharedFloor');
  });
});
