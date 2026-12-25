/**
 * W146 (#1833, Dr Flavius on Snowed In's Stool and Chair and Mazza'la Gala's front stool; Austin 2026-12-25): from one
 * seat, a click on another one near by moved you there in one frame. You get up and walk over now, then sit, as from
 * farther away (game.js walkToSeat, a dry run first). A seat no walk from your floor gets to takes you as before.
 * Ours: Glitch had no sitting. Run: node --test tests/seat-to-seat-walk-1833.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { Display } from './fake-scene.js';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=6a08ba68';

const ROOM = JSON.parse(readFileSync(new URL('../public/assets/streets/GA9RLGSQ05F3Q69.json', import.meta.url), 'utf8')); // Snowed In
const CHAIR = 'deco_chair_wooden_ghtest';
const STOOL = 'deco_stool_wooden_ghtest';
const FLOOR = 527;

function engineOn({ reaches = true } = {}) {
  let seat = null;
  const e = {
    mode: 'solo', street: ROOM, streetTsid: ROOM.tsid, streetView: null, entityLayer: new Display(),
    PIXI: { Sprite: Display, Container: Display, Graphics: Display },
    player: { x: 0, y: FLOOR, zIndex: 50, facing: 'right' }, targets: [], toasts: [], walks: [], log: [], userWalkGoal: null,
    setData() {}, toast(t) { e.toasts.push(t); }, homeContext: () => ({ inHome: false }), query: () => null,
    register(t) { e.targets.push(t); return t; }, unregister(t) { e.targets = e.targets.filter((x) => x !== t); },
    seatPlayer: (at) => { seat = { ...at, active: true }; e.log.push(`sit ${at.id}`); seatsFeature.seatChanged(seat, e); return true; },
    standPlayer: (how) => { if (!seat) return false; seat = null; e.log.push(`up ${how}`); seatsFeature.seatChanged({ active: false, how }, e); return true; },
    playerSeat: () => seat, seatBody: () => ({ onGround: true }), verbInReach: () => true,
    // game.js walkToSeat: up by the seat and off on foot, or false with nothing moved.
    walkToSeat: (target, verb, at, go) => {
      if (!reaches) return false;
      e.standPlayer('walk');
      e.userWalkGoal = { kind: 'point', x: at.x };
      e.walks.push({ key: target.state.key, verb: verb.id, ...at, arrive: (x) => { e.player.x = x; e.userWalkGoal = null; go(); } });
      return true;
    },
  };
  seatsFeature.restore(null);
  seatsFeature.onStreetClear(e);
  seatsFeature.onStreetEnter();
  seatsFeature.onTick(16, Date.now(), e);
  return e;
}
const at = (e, cls) => e.targets.find((t) => t.state?.itemClass === cls);

describe('W146 from one seat to another', () => {
  let e;
  beforeEach(() => { e = engineOn(); });

  for (const [from, to] of [[STOOL, CHAIR], [CHAIR, STOOL]]) {
    it(`${from} to ${to}: up, over on foot, and only there sat down`, () => {
      e.player.x = at(e, from).sprite.x;
      seatsFeature.runVerb(at(e, from), 'seat_sit', e);
      const key = at(e, to).state.key;
      seatsFeature.runVerb(at(e, to), 'seat_sit', e);
      assert.equal(e.playerSeat(), null, 'standing, on the way');
      assert.equal(e.walks.length, 1);
      const [w] = e.walks;
      assert.deepEqual([w.key, w.verb, w.footY], [key, 'seat_sit', at(e, to).sprite.y]);
      assert.ok(Math.abs(w.x - at(e, to).sprite.x) < 12, 'to the seat itself');
      w.arrive(w.x - 15);
      assert.equal(e.playerSeat()?.id, key);
      assert.deepEqual(e.log, [`sit ${at(e, from).state.key}`, 'up walk', `sit ${key}`]);
    });
  }

  it('stopped half way (an arrow key): you stand where you stopped, never moved on to the seat', () => {
    seatsFeature.runVerb(at(e, STOOL), 'seat_sit', e);
    seatsFeature.runVerb(at(e, CHAIR), 'seat_sit', e);
    e.walks[0].arrive(e.walks[0].x - 100);
    assert.equal(e.playerSeat(), null);
  });

  it('no walk gets there: the seat takes you as before; standing, no walk is asked for', () => {
    e = engineOn({ reaches: false });
    seatsFeature.runVerb(at(e, STOOL), 'seat_sit', e);
    seatsFeature.runVerb(at(e, CHAIR), 'seat_sit', e);
    assert.equal(e.playerSeat()?.id, at(e, CHAIR).state.key);
    e = engineOn();
    seatsFeature.runVerb(at(e, STOOL), 'seat_sit', e);
    assert.equal(e.walks.length, 0);
    assert.equal(e.playerSeat()?.id, at(e, STOOL).state.key);
  });
});

describe('W146 game.js walkToSeat', () => {
  const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
  const body = game.slice(game.indexOf('function walkToSeat('), game.indexOf('\n}\n', game.indexOf('function walkToSeat(')) + 2);
  /** The function itself, its neighbours in game.js standing in. */
  function plan({ ahead, reach = true, seated = true, walk = true, x = 400 }) {
    const env = { from: null, avatarWalk: null };
    const fn = new Function('env', `const PATH_END_ALLOWANCE = 20; const seat = { active: ${seated}, standX: 100, standY: 500 }; const player = {}; const currentAction = null; const currentStreetTsid = 'S'; let avatarWalk = null;
      const dryRunWalk = (x, from) => { env.from = from; return env.ahead; }; const verbReachFrom = () => env.reach; const setCanvasData = () => {};
      const startUserWalk = () => { if (env.walk) avatarWalk = {}; return env.walk; };
      ${body}
      const out = walkToSeat({ classId: 'home_seat' }, { id: 'seat_sit' }, { x: env.x, footY: 520 }, () => {}); env.avatarWalk = avatarWalk; return out;`);
    Object.assign(env, { ahead, reach, walk, x });
    return { out: fn(env), env };
  }
  it('walks from where the seat stands you, and runs the verb at the end', () => {
    const { out, env } = plan({ ahead: { x: 385, y: 500, end: 'arrived' } });
    assert.equal(out, true);
    assert.deepEqual(env.from, { x: 100, y: 500 });
    assert.equal(env.avatarWalk.verbWalk.verb.id, 'seat_sit');
  });
  it('not for a seat on another floor, behind a wall, out of reach, right here, or when you are not seated', () => {
    for (const no of [{ ahead: { x: 385, y: 760, end: 'arrived' } }, { ahead: { x: 250, y: 500, end: 'wall' } }, { ahead: { x: 385, y: 500, end: 'arrived' }, reach: false }, { ahead: null },
      { ahead: { x: 385, y: 500, end: 'arrived' }, x: 112 }, { ahead: { x: 385, y: 500, end: 'arrived' }, seated: false }, { ahead: { x: 385, y: 500, end: 'arrived' }, walk: false }]) {
      assert.equal(plan(no).out, false, JSON.stringify(no));
      assert.equal(plan(no).env.avatarWalk, null);
    }
  });
});
