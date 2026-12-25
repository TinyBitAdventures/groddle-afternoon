/**
 * Lane hallseats (Austin 2026-12-11, two polish asks on the Hall Room):
 * 1. "Move cabinet back to the wall.": the group cabinet stands against the back wall as a house's Cabinet
 *    does (its bookshelf plat, home-decor.js restY), drawn behind the furniture and the avatars, still used
 *    from the walk line in front of it (the cabinet's own tests: tests/hall-lobby-hallobby.test.js).
 * 2. "Ability to sit in seat and bench.": the Hall Room's seats (a chair placed from a home, the hall's own
 *    Hall Bench) offer Sit as in a house (js/sit-lie.js, features/seats-feature.js), for members and
 *    open-house visitors alike, without Decorate's rights; online the seat goes out in the same `seat`
 *    message (the realtime server's seats.go takes any street, the Hall Room's too), and several sit on one
 *    bench side by side.
 *
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -- node --test tests/hall-seats-hallseats.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

import { Display, chain, fakePixi } from './fake-scene.js';
import { hallRoomTsid } from '../public/js/group-hall-social.js?v=b2750b0a';
import { hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { HALL_FURNITURE_DECOR } from '../public/js/group-hall-furniture.js?v=efc6c979';
import { setHallDemo } from '../public/js/hall-demo.js?v=56eaa7e6';
import { SEAT_CLASSES, hasSeat, seatCommand, seatFor, seatTaken, seatVerbs } from '../public/js/sit-lie.js?v=b25f6e31';
import { groupHallSocialFeature as F, hallSocialApi, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=83b90317';
import { enterHall, groupHallStreetFeature as S, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=30787974';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=bf6fa4bd';

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const JOB = '692';
const HALL = HALL_STREET_JOBS[JOB];
const ROOM = hallRoomTsid(JOB);
const BENCH = 'hall_furniture_bench';

describe('hallseats: the Hall Bench is a seat (pure)', () => {
  it('Sit, as a house Bench: its seat line is its own (the made art has no source plats), the top board\'s middle', () => {
    assert.deepEqual(SEAT_CLASSES[BENCH], SEAT_CLASSES.furniture_bench, 'the same verbs and kind as a house Bench');
    assert.deepEqual(seatVerbs(BENCH).map((v) => v.id), ['seat_sit']);
    const row = { id: 6, classTsid: BENCH, x: 530, y: 640 };
    assert.equal(hasSeat(row), true);
    const at = seatFor(row, 'seat_sit', { fromX: 480, fromY: 620, facing: 1 });
    assert.equal(at.pose, 'sit_chair');
    assert.equal(at.y, 640 - HALL_FURNITURE_DECOR[BENCH].surface, 'on the board, where tabletop things rest');
    assert.equal(at.x, 480, 'where you came up to it, as on a house bench');
    assert.deepEqual([at.lineLeft, at.lineRight], [530 - 124, 530 + 124], 'in from its ends');
    assert.equal(seatFor(row, 'seat_lie', { fromX: 480, fromY: 620 }), null, 'a bench offers no Lie down, as a house Bench');
  });

  it('several sit on one bench side by side; a chair holds one', () => {
    assert.equal(seatTaken(BENCH, 'sit', ['sit_chair']), false);
    assert.equal(seatTaken(BENCH, 'sit', ['sit_chair', 'sit_chair']), false);
    assert.equal(seatTaken('furniture_chair', 'sit', ['sit_chair']), true);
    const seats = [{ key: 'g:692:6', classTsid: BENCH, dist: 10, inReach: true, fits: { sit: true }, taken: { sit: seatTaken(BENCH, 'sit', ['sit_chair']) } }];
    assert.deepEqual(seatCommand('sit', { seated: null, body: { onGround: true }, seats }), { seat: 'g:692:6', verbId: 'seat_sit' }, '/sit takes the bench beside someone');
  });

  it('the hall\'s other pieces are no seats', () => {
    for (const cls of Object.keys(HALL_FURNITURE_DECOR)) if (cls !== BENCH) assert.equal(hasSeat({ classTsid: cls, x: 0, y: 0 }), false, cls);
  });
});

/* ------------------------------------------------------------------ */
/* The features in the hall demo's room (Node)                         */
/* ------------------------------------------------------------------ */

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

const saved = {};
before(() => {
  for (const k of ['document', 'fetch', 'Image', 'PIXI']) saved[k] = globalThis[k];
  globalThis.PIXI = testPixi;
  globalThis.Image = class { set src(_u) {} addEventListener() {} };
  globalThis.document = { baseURI: 'https://groddle.localhost/play/', createElement: () => chain, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: chain, body: chain };
  globalThis.fetch = async (url) => {
    const path = String(url).replace(/^https?:\/\/[^/]+\/play\//, '').replace(/\?.*$/, '');
    const file = new URL(`../public/${path}`, import.meta.url);
    if (!existsSync(file)) return { ok: false, status: 404, headers: { get: () => null }, json: async () => null };
    const body = readFileSync(file, 'utf8');
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(body), text: async () => body };
  };
  setHallFeatures(true);
});
after(() => {
  setHallDemo(null);
  resetHallSocial();
  resetGroupHallStreet();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

/**
 * A page on the hall demo at the lot street, the features answering as the feature host has them (the
 * seats feature first, as features/index.js lists it), with a realtime client once its mode is multiplayer.
 */
function demoEngine() {
  const gatedF = hallGatedFeature(F);
  const gatedS = hallGatedFeature(S);
  const sent = [];
  const client = { street: '', send: (kind, payload) => { sent.push([kind, payload]); return true; }, on() {} };
  let seat = null;
  const e = {
    mode: 'solo',
    streetTsid: HALL.lot,
    PIXI: testPixi,
    entityLayer: new Display(),
    inv: {},
    pc: { currants: 0, mood: 10, moodMax: 100 },
    player: { x: 0, y: 0 },
    scenes: [],
    targets: [],
    toasts: [],
    sent,
    setData() {},
    toast(t) { e.toasts.push(t); },
    pushActivity() {},
    playSound() {},
    snapCamera() {},
    save() {},
    updateHud() {},
    homeContext: () => ({ inHome: false }),
    query(hook, ...args) {
      if (hook === 'realtimeClient') return e.mode === 'multiplayer' ? client : null;
      if (hook === 'groupHallOwner') return args[0] === JOB ? { owned: true, group: { id: 1, name: 'Zebra Club' } } : null;
      if (hook === 'groupHallLotSpot') return args[0] === JOB ? { x: 3250, y: 914 } : null;
      for (const f of [seatsFeature, gatedF, gatedS]) {
        if (typeof f[hook] !== 'function') continue;
        const v = f[hook](...args);
        if (v != null) return v;
      }
      return null;
    },
    enterScene(scene) { e.scenes.push(scene); e.streetTsid = scene.tsid; client.street = scene.tsid; e.targets = []; e.player.x = scene.spawn.x; e.player.y = scene.spawn.y; seatsFeature.onStreetClear(e); },
    register(t) { e.targets.push(t); return t; },
    unregister(t) { e.targets = e.targets.filter((x) => x !== t); },
    async enter() { return true; },
    travel() { return true; },
    seatPlayer: (at) => { seat = { ...at, active: true }; seatsFeature.seatChanged(seat, e); return true; },
    standPlayer: (how) => { if (!seat) return false; seat = null; seatsFeature.seatChanged({ active: false, how }, e); return true; },
    playerSeat: () => seat,
    seatBody: () => ({ onGround: true }),
    verbInReach: () => true,
  };
  return e;
}
const seatTargets = (e) => e.targets.filter((t) => t.classId === 'home_seat');
const seatOf = (e, cls) => seatTargets(e).find((t) => t.state.itemClass === cls);

async function inRoom(query) {
  setHallDemo(query);
  const e = demoEngine();
  if (/hallrole=visitor/.test(query)) F.onStreetEnter({ tsid: HALL.lot }, e); // the open house, as the server says
  assert.equal(enterHall(e, JOB), true, e.toasts.join(' / '));
  await wait();
  assert.equal(e.streetTsid, ROOM, e.toasts.join(' / '));
  seatsFeature.onTick(16, Date.now(), e);
  return e;
}

describe('hallseats: Sit in the Hall Room', () => {
  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
    seatsFeature.restore(null);
  });

  it('a member: the chair and the Hall Bench offer Sit (the other pieces nothing), and you sit on them', async () => {
    const e = await inRoom('?halldemo=built');
    assert.deepEqual(seatTargets(e).map((t) => [t.state.key, t.state.itemClass]).sort(), [['g:692:5', 'furniture_chair'], ['g:692:6', BENCH]]);
    const chair = seatOf(e, 'furniture_chair');
    const bench = seatOf(e, BENCH);
    assert.equal(chair.subtitle, "Zebra Club's", 'the hall\'s, as a visited room\'s pieces are its owner\'s');
    assert.deepEqual(seatsFeature.verbsFor(chair, e).map((v) => v.id), ['seat_sit']);
    assert.deepEqual(seatsFeature.verbsFor(bench, e).map((v) => v.id), ['seat_sit']);
    e.player.x = 500;
    assert.equal(seatsFeature.runVerb(bench, 'seat_sit', e), true);
    const s = e.playerSeat();
    assert.equal(s.id, 'g:692:6');
    assert.equal(s.pose, 'sit_chair');
    assert.equal(s.x, 500, 'where you came up to it');
    assert.equal(s.standY, 620, 'up again on the walk line');
    assert.deepEqual(seatsFeature.verbsFor(bench, e).map((v) => v.id), ['seat_stand', 'seat_sit'], 'Get up while you sit');
    seatsFeature.runVerb(bench, 'seat_stand', e);
    assert.equal(e.playerSeat(), null);
    seatsFeature.runVerb(chair, 'seat_sit', e);
    assert.equal(e.playerSeat()?.id, 'g:692:5');
  });

  it('an open-house visitor sits too, without Decorate', async () => {
    const e = await inRoom('?halldemo=built&hallrole=visitor');
    const bench = seatOf(e, BENCH);
    assert.ok(bench, 'the bench offers Sit to a visitor');
    seatsFeature.runVerb(bench, 'seat_sit', e);
    assert.equal(e.playerSeat()?.id, 'g:692:6');
    assert.equal(await hallSocialApi(e).place('furniture_chair'), false, 'and still may not decorate');
  });

  it('online: the seat goes to the room in the seat message, as in a house', async () => {
    const e = await inRoom('?halldemo=built');
    e.mode = 'multiplayer'; // the demo's site answers solo pages only: online from here
    seatsFeature.runVerb(seatOf(e, BENCH), 'seat_sit', e);
    seatsFeature.onTick(16, Date.now(), e);
    const seats = e.sent.filter(([k]) => k === 'seat');
    assert.equal(seats.length, 1);
    assert.deepEqual(seats[0][1], { f: 'g:692:6', pose: 'sit_chair', side: e.playerSeat().side });
    assert.match(seats[0][1].f, /^[A-Za-z0-9:_-]{1,48}$/, 'a key seats.go takes');
    e.standPlayer('walk');
    assert.deepEqual(e.sent.filter(([k]) => k === 'seat').at(-1)[1], { pose: '' }, 'and up again');
  });

  it('while the Decorate window is open the seats are held (the pieces are being moved); back after', async () => {
    const e = await inRoom('?halldemo=built');
    assert.equal(seatTargets(e).length, 2);
    hallSocialApi(e).decorate();
    seatsFeature.onTick(16, Date.now(), e);
    assert.equal(seatTargets(e).length, 0, 'none while decorating');
    resetHallSocial(); // closes the window
    seatsFeature.onTick(16, Date.now(), e);
    assert.equal(seatTargets(e).length, 2, 'back when the window closes');
  });

  it('out of the room, its seats go', async () => {
    const e = await inRoom('?halldemo=built');
    e.streetTsid = HALL.lot;
    seatsFeature.onTick(16, Date.now(), e);
    assert.equal(seatTargets(e).length, 0);
  });
});

describe('hallseats: on a bench in front of the walk line you sit on it, not behind it', () => {
  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
    seatsFeature.restore(null);
  });

  it('the demo\'s Hall Bench stands on the front plat (drawn over the avatars): seated, your Glitch draws just over it; up again, back at its own depth', async () => {
    const e = await inRoom('?halldemo=built');
    e.player.zIndex = 50; // game.js makePlayer
    const front = e.entityLayer.children.find((c) => c.label === 'home-furniture-front');
    seatsFeature.runVerb(seatOf(e, 'furniture_chair'), 'seat_sit', e);
    // #1542: seated on a piece by the wall, under the players standing in front of it (remoteAvatarZ 49 up).
    assert.ok(e.player.zIndex < 49, `a chair by the wall: under the standing players (${e.player.zIndex})`);
    e.standPlayer('walk');
    seatsFeature.runVerb(seatOf(e, BENCH), 'seat_sit', e);
    assert.ok(e.player.zIndex > front.zIndex, `over the front furniture (${e.player.zIndex} > ${front.zIndex})`);
    e.standPlayer('walk');
    assert.equal(e.player.zIndex, 50, 'back where it was');
  });
});
