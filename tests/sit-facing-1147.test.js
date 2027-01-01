/**
 * Report #1147: sitting on stools, benches, sofas and loveseats keeps the Glitch's current facing
 * (Left/Right still stands you up), while chairs and armchairs follow their flip (facingRight)
 * and lying on sofas/loveseats keeps #1145's flip fix intact. Online relays the same facing via
 * seat (side) and move/join (poseOf dir).
 *
 * Run: node --test tests/sit-facing-1147.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { seatFor } from '../public/js/sit-lie.js?v=bcc41322';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=2072b3ab';
import { poseOf } from '../public/js/features/realtime-feature.js?v=f3b0fdd5';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('#1147 directional sitting preserves current facing', () => {
  const stool = { classTsid: 'furniture_stool', upgradeId: '', x: 500, y: 600, facingRight: true };
  const bench = { classTsid: 'furniture_bench', upgradeId: '', x: 500, y: 600, facingRight: true };
  const sofa = { classTsid: 'furniture_sofa', upgradeId: '', x: 500, y: 600, facingRight: true };
  const loveseat = { classTsid: 'furniture_loveseat', upgradeId: '', x: 500, y: 600, facingRight: true };

  it('chairs and armchairs follow their flip even when player faces the other way', () => {
    for (const cls of ['furniture_chair', 'furniture_armchair']) {
      const right = { classTsid: cls, upgradeId: '', x: 500, y: 600, facingRight: true };
      const left = { classTsid: cls, upgradeId: '', x: 500, y: 600, facingRight: false };
      assert.equal(seatFor(right, 'seat_sit', { fromX: 700, fromY: 600, facing: -1 }).facing, 1, `${cls} facingRight true ignores facing -1`);
      assert.equal(seatFor(left, 'seat_sit', { fromX: 300, fromY: 600, facing: 1 }).facing, -1, `${cls} facingRight false ignores facing 1`);
      assert.equal(seatFor(right, 'seat_sit', { fromX: 700, fromY: 600 }).facing, 1);
      assert.equal(seatFor(left, 'seat_sit', { fromX: 300, fromY: 600 }).facing, -1);
    }
  });

  it('stool: standing on stool.x facing right sits facing right, and facing left sits facing left', () => {
    // Stool plat [-27, 20] puts mid at x - 3.5 so fromX (500) > mid: without facing, falls back to -1.
    assert.equal(seatFor(stool, 'seat_sit', { fromX: 500, fromY: 600, facing: 1 }).facing, 1);
    assert.equal(seatFor(stool, 'seat_sit', { fromX: 500, fromY: 600, facing: 1 }).side, 1);
    assert.equal(seatFor(stool, 'seat_sit', { fromX: 400, fromY: 600, facing: -1 }).facing, -1);
    assert.equal(seatFor(stool, 'seat_sit', { fromX: 400, fromY: 600, facing: -1 }).side, -1);
    // Flipped stool also preserves player facing.
    const flipped = { ...stool, facingRight: false };
    assert.equal(seatFor(flipped, 'seat_sit', { fromX: 500, fromY: 600, facing: 1 }).facing, 1);
    assert.equal(seatFor(flipped, 'seat_sit', { fromX: 500, fromY: 600, facing: -1 }).facing, -1);
  });

  it('sofa, loveseat and bench: standing along the piece keeps left or right facing', () => {
    for (const row of [sofa, loveseat, bench]) {
      for (const facingRight of [true, false]) {
        const piece = { ...row, facingRight };
        const atL = seatFor(piece, 'seat_sit', { fromX: 500, fromY: 600, facing: -1 });
        const atR = seatFor(piece, 'seat_sit', { fromX: 500, fromY: 600, facing: 1 });
        assert.equal(atL.facing, -1, `${piece.classTsid} (flip=${facingRight}) keeps facing -1`);
        assert.equal(atL.side, -1, `${piece.classTsid} (flip=${facingRight}) side matches facing -1`);
        assert.equal(atR.facing, 1, `${piece.classTsid} (flip=${facingRight}) keeps facing 1`);
        assert.equal(atR.side, 1, `${piece.classTsid} (flip=${facingRight}) side matches facing 1`);
      }
    }
  });

  it('falls back cleanly when facing is omitted', () => {
    assert.equal(seatFor(sofa, 'seat_sit', { fromX: 300, fromY: 600 }).facing, 1);
    assert.equal(seatFor(sofa, 'seat_sit', { fromX: 700, fromY: 600 }).facing, -1);
    assert.equal(seatFor(stool, 'seat_sit', { fromX: 400, fromY: 600 }).facing, 1);
    assert.equal(seatFor(stool, 'seat_sit', { fromX: 600, fromY: 600 }).facing, -1);
  });

  it('lying on sofas and loveseats ignores player facing and keeps #1145 flip fix intact; on a bed the feet point the way you face (#1541)', () => {
    for (const cls of ['furniture_sofa', 'furniture_loveseat']) {
      const right = { classTsid: cls, upgradeId: '', x: 500, y: 600, facingRight: true };
      const left = { classTsid: cls, upgradeId: '', x: 500, y: 600, facingRight: false };
      assert.equal(seatFor(right, 'seat_lie', { fromX: 500, fromY: 600, facing: -1 }).facing, 1);
      assert.equal(seatFor(right, 'seat_lie', { fromX: 500, fromY: 600, facing: -1 }).side, -1);
      assert.equal(seatFor(left, 'seat_lie', { fromX: 500, fromY: 600, facing: 1 }).facing, -1);
      assert.equal(seatFor(left, 'seat_lie', { fromX: 500, fromY: 600, facing: 1 }).side, 1);
    }
    const bed = { classTsid: 'furniture_bed', upgradeId: '', x: 500, y: 600, facingRight: true };
    assert.equal(seatFor(bed, 'seat_lie', { fromX: 500, fromY: 600, facing: 1 }).facing, 1);
    assert.equal(seatFor(bed, 'seat_nap', { fromX: 500, fromY: 600, facing: -1 }).facing, -1);
  });

  it('seatsFeature passes player.facing and relays matching seat.side and poseOf.dir online', () => {
    class Node {
      constructor() { this.children = []; this.destroyed = false; }
      addChild(c) { this.children.push(c); return c; }
      destroy() { this.destroyed = true; }
    }
    class Graphics extends Node {
      rect() { return this; }
      fill() { return this; }
    }
    const sent = [];
    let seat = null;
    const client = {
      street: 'MPH_7_IN',
      send: (kind, payload) => { sent.push([kind, payload]); return true; },
      on: () => {},
    };
    const engine = {
      mode: 'multiplayer',
      streetTsid: 'MPH_7_IN',
      PIXI: { Container: Node, Graphics },
      entityLayer: new Node(),
      player: { x: 500, y: 600, facing: 'right', glitchState: 'stand' },
      pc: { mood: 10, moodMax: 100 },
      registered: [],
      register(t) { this.registered.push(t); return t; },
      unregister() {},
      data: {},
      setData(k, v) { this.data[k] = v; },
      toast() {},
      save() {},
      updateHud() {},
      homeContext: () => ({ inHome: false }),
      query: (name) => (name === 'realtimeClient' ? client : null),
      seatPlayer(at) {
        seat = { ...at, active: true };
        this.player.x = seat.x;
        this.player.y = seat.y;
        this.player.facing = seat.facing < 0 ? 'left' : 'right';
        this.player.glitchState = seat.pose;
        seatsFeature.seatChanged(seat, engine);
        return true;
      },
      standPlayer(how) {
        if (!seat) return false;
        seat = null;
        this.player.glitchState = 'stand';
        seatsFeature.seatChanged({ active: false, how }, engine);
        return true;
      },
      playerSeat: () => seat,
    };

    const pieces = [
      { item: { id: 1, ...stool } },
      { item: { id: 2, ...sofa } },
      { item: { id: 3, ...bench } },
      { item: { id: 4, ...loveseat } },
      { item: { id: 5, classTsid: 'furniture_chair', upgradeId: '', x: 500, y: 600, facingRight: false } },
    ];
    seatsFeature.restore(null);
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces } }, engine);
    seatsFeature.onTick(16, Date.now(), engine);
    const [stoolTarget, sofaTarget, benchTarget, loveseatTarget, chairTarget] = engine.registered;

    // 1. Stool facing right at stool.x stays facing right and broadcasts side: 1 + dir: 1.
    engine.player.x = 500;
    engine.player.facing = 'right';
    seatsFeature.runVerb(stoolTarget, 'seat_sit', engine);
    assert.equal(engine.playerSeat().facing, 1);
    assert.equal(engine.player.facing, 'right');
    assert.deepEqual(sent.at(-1), ['seat', { f: 'v:7:1', pose: 'sit_chair', side: 1 }]);
    assert.equal(poseOf(engine.player).dir, 1);
    assert.equal(poseOf(engine.player).anim, 'sit_chair');

    // 2. Sofa facing left at sofa.x stays facing left and broadcasts side: -1 + dir: -1.
    engine.standPlayer('walk');
    engine.player.x = 500;
    engine.player.facing = 'left';
    seatsFeature.runVerb(sofaTarget, 'seat_sit', engine);
    assert.equal(engine.playerSeat().facing, -1);
    assert.equal(engine.player.facing, 'left');
    assert.deepEqual(sent.at(-1), ['seat', { f: 'v:7:2', pose: 'sit_sofa', side: -1 }]);
    assert.equal(poseOf(engine.player).dir, -1);
    assert.equal(poseOf(engine.player).anim, 'sit_sofa');

    // 3. Bench and loveseat facing left stay facing left.
    engine.standPlayer('walk');
    engine.player.x = 500;
    engine.player.facing = 'left';
    seatsFeature.runVerb(benchTarget, 'seat_sit', engine);
    assert.equal(engine.playerSeat().facing, -1);
    assert.deepEqual(sent.at(-1), ['seat', { f: 'v:7:3', pose: 'sit_chair', side: -1 }]);
    assert.equal(poseOf(engine.player).dir, -1);

    engine.standPlayer('walk');
    engine.player.x = 500;
    engine.player.facing = 'left';
    seatsFeature.runVerb(loveseatTarget, 'seat_sit', engine);
    assert.equal(engine.playerSeat().facing, -1);
    assert.deepEqual(sent.at(-1), ['seat', { f: 'v:7:4', pose: 'sit_sofa', side: -1 }]);
    assert.equal(poseOf(engine.player).dir, -1);

    // 4. Flipped chair still faces left even when player was facing right.
    engine.standPlayer('walk');
    engine.player.x = 500;
    engine.player.facing = 'right';
    seatsFeature.runVerb(chairTarget, 'seat_sit', engine);
    assert.equal(engine.playerSeat().facing, -1);
    assert.equal(engine.player.facing, 'left');
    assert.deepEqual(sent.at(-1), ['seat', { f: 'v:7:5', pose: 'sit_chair', side: -1 }]);
    assert.equal(poseOf(engine.player).dir, -1);

    seatsFeature.onStreetClear(engine);
  });

  it('Left/Right still stands the Glitch up in game.js', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /else if \(left \|\| right \|\| up \|\| down \|\| avatarWalk(?:\s*\|\|\s*features\.query\('followActive', engine\) === true)?\) standFromSeat\('walk'\);/);
  });
});
