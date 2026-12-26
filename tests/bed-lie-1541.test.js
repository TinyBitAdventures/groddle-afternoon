/**
 * #1541 (Austin's picks, 2026-12-18): which way you lie on a bed and sitting on one.
 * - Pick B: the head on the pillow, the feet toward the way you were facing.
 * - His note: Lie down (or Nap) again while lying there turns you round (as Sit again does sitting,
 *   lane sitflip), with a tip that says so; online the turn reaches the street as a sitflip's does
 *   (the seat message's side, the moves' x and dir).
 * - Pick A: beds offer Sit (the sofa's pose), several side by side; nobody sits while someone lies
 *   there, nobody lies while someone sits (the sofa's rule).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SEAT_CLASSES, SIT_HALF, SIT_LIE_TEXT, pillowFor, seatCommand, seatFor, seatSpan, seatTaken, seatVerbs, spanClear, turnedLie, verbForPose } from '../public/js/sit-lie.js?v=d5104f76';
import { poseOf } from '../public/js/features/realtime-feature.js?v=f4a763f0';

const { seatsFeature } = await import('../public/js/features/seats-feature.js?v=5a6c3c1c');

const STILL = Object.freeze({ onGround: true, climbing: false, water: false, moving: false, acting: false });
const bed = { id: 3, classTsid: 'furniture_bed', upgradeId: '', x: 400, y: 600, facingRight: true };
const sofa = { id: 4, classTsid: 'furniture_sofa', upgradeId: '', x: 900, y: 600, facingRight: true };

function rig() {
  const remotes = new Map();
  class Node { constructor() { this.children = []; this.destroyed = false; this.zIndex = 0; } addChild(c) { this.children.push(c); return c; } destroy() { this.destroyed = true; } }
  class Graphics extends Node { rect() { return this; } fill() { return this; } }
  const handlers = new Map();
  const sent = [];
  const toasts = [];
  const calls = { stand: 0, seat: 0 };
  let seat = null;
  const client = { street: 'MPH_7_IN', send: (kind, payload) => { sent.push([kind, payload]); return true; }, on: (ev, fn) => handlers.set(ev, fn) };
  const engine = {
    mode: 'multiplayer',
    streetTsid: 'MPH_7_IN',
    PIXI: { Container: Node, Graphics },
    entityLayer: new Node(),
    player: { x: 380, y: 600, zIndex: 50, facing: 'right', glitchState: 'stand' },
    pc: { mood: 10, moodMax: 100 },
    registered: [],
    register(t) { this.registered.push(t); return t; },
    unregister() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast(text, ms) { toasts.push([text, ms]); },
    save() {},
    updateHud() {},
    verbInReach: () => true,
    seatBody: () => ({ ...STILL }),
    homeContext: () => ({ inHome: false }),
    // W18: other players' avatars, where they are drawn (seats keep clear of them).
    query: (name, id) => (name === 'realtimeClient' ? client : name === 'remoteAvatar' ? remotes.get(Number(id)) || null : null),
    // As game.js seatPlayer: holds the Glitch at the seat (again, while seated: no getting up).
    seatPlayer(at) {
      calls.seat += 1;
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
      calls.stand += 1;
      seat = null;
      this.player.glitchState = 'stand';
      seatsFeature.seatChanged({ active: false, how }, engine);
      return true;
    },
    turnSeated: () => false,
    playerSeat: () => seat,
  };
  seatsFeature.restore(null);
  seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces: [{ item: { ...bed } }, { item: { ...sofa } }] } }, engine);
  seatsFeature.onTick(16, Date.now(), engine);
  const target = (cls) => engine.registered.find((t) => t.state.itemClass === cls);
  return { engine, sent, toasts, calls, handlers, target, remotes };
}

describe('#1541 which way you lie on a bed (js/sit-lie.js)', () => {
  it('pick B: the head on the pillow, the feet toward the way you were facing, from either side', () => {
    for (const fromX of [200, 700]) {
      const right = seatFor(bed, 'seat_lie', { fromX, facing: 'right' });
      const left = seatFor(bed, 'seat_nap', { fromX, facing: 'left' });
      assert.equal(right.x, Math.round(pillowFor(bed).x));
      assert.equal(left.x, Math.round(pillowFor(bed).x));
      assert.deepEqual([right.facing, right.side], [1, -1], 'feet right, head end left');
      assert.deepEqual([left.facing, left.side], [-1, 1], 'feet left, head end right');
    }
    // A flipped bed: the same, the pillow being the middle either way.
    assert.equal(seatFor({ ...bed, facingRight: false }, 'seat_lie', { fromX: 200, facing: 1 }).facing, 1);
  });

  it('turnedLie: the other way round, a bed on the same pillow, a sofa with the head at its other end; a sitter is not turned', () => {
    const lying = seatFor(bed, 'seat_lie', { fromX: 300, fromY: 600, facing: 1 });
    const turned = turnedLie(bed, lying);
    assert.deepEqual([turned.facing, turned.side, turned.x, turned.pose, turned.standY], [-1, 1, lying.x, 'lie_bed', 600]);
    assert.deepEqual([turnedLie(bed, turned).facing, turnedLie(bed, turned).x], [1, lying.x], 'and back: a toggle');
    const onSofa = seatFor(sofa, 'seat_lie', { fromX: 800, fromY: 600 });
    const sofaTurned = turnedLie(sofa, onSofa);
    assert.equal(sofaTurned.side, -onSofa.side);
    assert.equal(sofaTurned.facing, -onSofa.facing);
    assert.ok(Math.abs(sofaTurned.x - onSofa.x) > 60, 'the head at the other end of the sofa');
    assert.equal(turnedLie(sofa, seatFor(sofa, 'seat_sit', { fromX: 900 })), null);
    assert.equal(verbForPose('furniture_bed', 'nap_bed'), 'seat_nap');
    assert.equal(verbForPose('furniture_bed', 'sit_sofa'), 'seat_sit');
  });

  it('/lie or /nap while lying or napping so on that piece turns round; the other verb changes pose', () => {
    const seats = [{ key: 'h:3', classTsid: 'furniture_bed', dist: 0, inReach: true }];
    assert.deepEqual(seatCommand('lie', { body: STILL, seated: { id: 'h:3', pose: 'lie_bed' }, seats }), { turn: true });
    assert.deepEqual(seatCommand('nap', { body: STILL, seated: { id: 'h:3', pose: 'nap_bed' }, seats }), { turn: true });
    assert.deepEqual(seatCommand('nap', { body: STILL, seated: { id: 'h:3', pose: 'lie_bed' }, seats }), { seat: 'h:3', verbId: 'seat_nap' });
  });
});

describe('#1541 turning round on a bed or sofa (features/seats-feature.js)', () => {
  it('Lie down again lies you the other way round, held in the pose, and the street hears the new side, x and dir', () => {
    const { engine, sent, toasts, calls, target } = rig();
    engine.player.facing = 'right';
    seatsFeature.runVerb(target('furniture_bed'), 'seat_lie', engine);
    const s0 = engine.playerSeat();
    assert.deepEqual([s0.pose, s0.facing], ['lie_bed', 1]);
    // The first lie's tip says how to turn round.
    assert.deepEqual(toasts, [[SIT_LIE_TEXT.lieTip('lie'), 4200]]);
    assert.match(SIT_LIE_TEXT.lieTip('lie'), /Lie down again to turn round/);
    const row = seatsFeature.verbsFor(target('furniture_bed'), engine).find((v) => v.id === 'seat_lie');
    assert.equal(row.enabled, true, 'Lie down open while lying there');
    assert.equal(row.tooltip, SIT_LIE_TEXT.lieTurnTip);
    const stands = calls.stand;
    const before = sent.length;
    seatsFeature.runVerb(target('furniture_bed'), 'seat_lie', engine);
    const s1 = engine.playerSeat();
    assert.equal(calls.stand, stands, 'no getting up');
    assert.deepEqual([s1.pose, s1.facing, s1.side, s1.id], ['lie_bed', -1, 1, 'v:7:3']);
    assert.equal(s1.x, s0.x, 'the head stays on the pillow');
    assert.equal(sent.length, before + 1, 'one seat message, no stand between');
    assert.deepEqual(sent.at(-1), ['seat', { f: 'v:7:3', pose: 'lie_bed', side: 1 }]);
    assert.equal(poseOf(engine.player).dir, -1, 'the moves carry the new dir');
    assert.equal(engine.data.seatTurns, '1');
    seatsFeature.runVerb(target('furniture_bed'), 'seat_lie', engine);
    assert.equal(engine.playerSeat().facing, 1, 'and back');
    seatsFeature.onStreetClear(engine);
  });

  it('Nap again turns a napper; /lie turns a lier on a sofa, head to the other end', () => {
    const { engine, sent, target } = rig();
    engine.player.facing = 'left';
    seatsFeature.runVerb(target('furniture_bed'), 'seat_nap', engine);
    assert.equal(engine.playerSeat().facing, -1);
    seatsFeature.runVerb(target('furniture_bed'), 'seat_nap', engine);
    assert.deepEqual([engine.playerSeat().pose, engine.playerSeat().facing], ['nap_bed', 1]);
    engine.standPlayer('walk');
    engine.player.x = 900;
    seatsFeature.runVerb(target('furniture_sofa'), 'seat_lie', engine);
    const s0 = engine.playerSeat();
    const out = seatsFeature.seatCommand('lie', engine);
    assert.deepEqual([out.ok, out.how], [true, 'turn']);
    const s1 = engine.playerSeat();
    assert.equal(s1.side, -s0.side);
    assert.ok(Math.abs(s1.x - s0.x) > 60, 'the head at the sofa\'s other end');
    assert.deepEqual(sent.at(-1), ['seat', { f: 'v:7:4', pose: 'lie_sofa', side: s1.side }]);
    seatsFeature.onStreetClear(engine);
  });

  it("head to head with another lier, turning round has no room: the row says so and nothing moves", () => {
    const { engine, handlers, toasts, target } = rig();
    engine.player.facing = 'left';
    seatsFeature.runVerb(target('furniture_bed'), 'seat_lie', engine);
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: { f: 'h:3', pose: 'lie_bed', side: -1 } });
    seatsFeature.onTick(16, Date.now(), engine);
    const s0 = engine.playerSeat();
    const row = seatsFeature.verbsFor(target('furniture_bed'), engine).find((v) => v.id === 'seat_lie');
    assert.equal(row.enabled, false);
    assert.equal(row.reason, SIT_LIE_TEXT.noTurn);
    seatsFeature.runVerb(target('furniture_bed'), 'seat_lie', engine);
    assert.deepEqual(engine.playerSeat(), s0);
    assert.deepEqual(toasts.at(-1), [SIT_LIE_TEXT.noTurn, 2400]);
    assert.equal(seatsFeature.seatCommand('lie', engine).line, SIT_LIE_TEXT.noTurn);
    seatsFeature.onStreetClear(engine);
  });
});

describe('#1541 sitting on a bed (pick A)', () => {
  it('a bed offers Sit after Lie down and Nap, in the sofa\'s pose, where you stand, keeping your facing', () => {
    assert.deepEqual(seatVerbs('furniture_bed').map((v) => v.id), ['seat_lie', 'seat_nap', 'seat_sit']);
    assert.equal(SEAT_CLASSES.furniture_bed.verbs.sit, 'sit_sofa');
    const at = seatFor(bed, 'seat_sit', { fromX: 370, fromY: 600, facing: -1 });
    assert.deepEqual([at.pose, at.x, at.facing], ['sit_sofa', 370, -1]);
    assert.ok(at.y < 600, 'on the mattress, over the floor');
  });

  it('W18 (Explainer round 25, pick A): sitting and lying together: only a second lier or a one-person seat is taken; room is seatFor\'s', () => {
    assert.equal(seatTaken('furniture_bed', 'sit', ['sit_sofa', 'sit_sofa']), false);
    assert.equal(seatTaken('furniture_bed', 'sit', ['lie_bed']), false);
    assert.equal(seatTaken('furniture_bed', 'lie', ['sit_sofa']), false);
    assert.equal(seatTaken('furniture_bed', 'nap', ['lie_bed']), false, 'head to head');
    assert.equal(seatTaken('furniture_bed', 'lie', ['lie_bed', 'nap_bed']), true, 'two lying: full');
    assert.equal(seatTaken('furniture_sofa', 'sit', ['lie_sofa']), false);
    assert.equal(seatTaken('furniture_chair', 'sit', ['sit_chair']), true);
    // Where they are decides: a sitter by the pillow, the lier slides toward its feet to clear them.
    const sitter = seatFor(bed, 'seat_sit', { fromX: 300, fromY: 600 });
    const lier = seatFor(bed, 'seat_lie', { fromX: 300, fromY: 600, others: [{ pose: sitter.pose, side: sitter.side, x: sitter.x }] });
    assert.ok(lier, 'room to lie by them');
    assert.ok(spanClear(seatSpan(lier), [seatSpan(sitter)]), `apart: sitter ${sitter.x}, lier ${lier.x}`);
    // Someone lying on the pillow: a sitter keeps clear of them, by the head (the feet take the other half).
    const alone = seatFor(bed, 'seat_lie', { fromX: 300, fromY: 600 });
    const by = seatFor(bed, 'seat_sit', { fromX: 600, fromY: 600, others: [{ pose: alone.pose, side: alone.side, x: alone.x }] });
    assert.ok(by && spanClear(seatSpan(by), [seatSpan(alone)]), `sitter ${by?.x} clear of lier ${alone.x}`);
    // Two sitters never on one spot.
    const first = seatFor(bed, 'seat_sit', { fromX: 380, fromY: 600 });
    const second = seatFor(bed, 'seat_sit', { fromX: 380, fromY: 600, others: [{ pose: first.pose, side: first.side, x: first.x }] });
    assert.ok(Math.abs(second.x - first.x) >= 2 * SIT_HALF, `${first.x} and ${second.x}`);
  });

  it('sitting on a bed: Sit again faces the other way (lane sitflip); the rows say who is there', () => {
    const { engine, handlers, target, remotes } = rig();
    engine.turnSeated = () => {
      const s = engine.playerSeat();
      if (!s) return false;
      return engine.seatPlayer({ ...s, facing: -s.facing, side: -s.facing });
    };
    seatsFeature.runVerb(target('furniture_bed'), 'seat_sit', engine);
    assert.equal(engine.playerSeat().pose, 'sit_sofa');
    const sit = seatsFeature.verbsFor(target('furniture_bed'), engine).find((v) => v.id === 'seat_sit');
    assert.equal(sit.tooltip, SIT_LIE_TEXT.turnTip);
    engine.standPlayer('walk');
    // W18: someone sitting in the middle of the bed: no stretch long enough to lie on, room to sit by them.
    remotes.set(9, { x: 400 });
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: { f: 'h:3', pose: 'sit_sofa', side: 1 } });
    const rows = Object.fromEntries(seatsFeature.verbsFor(target('furniture_bed'), engine).map((v) => [v.id, v.enabled ? 'open' : v.reason]));
    assert.deepEqual(rows, { seat_lie: SIT_LIE_TEXT.taken, seat_nap: SIT_LIE_TEXT.taken, seat_sit: 'open' });
    seatsFeature.runVerb(target('furniture_bed'), 'seat_sit', engine);
    assert.equal(engine.playerSeat()?.pose, 'sit_sofa');
    assert.ok(Math.abs(engine.playerSeat().x - 400) >= 2 * SIT_HALF, `beside them, not on them: ${engine.playerSeat().x}`);
    seatsFeature.runVerb(target('furniture_bed'), 'seat_lie', engine);
    assert.equal(engine.playerSeat()?.pose, 'sit_sofa', 'still sitting: no room to lie');
    // They sit at the end instead: room to lie by them.
    remotes.set(9, { x: 320 });
    const open = Object.fromEntries(seatsFeature.verbsFor(target('furniture_bed'), engine).map((v) => [v.id, v.enabled]));
    assert.equal(open.seat_lie, true);
    seatsFeature.onStreetClear(engine);
  });
});
