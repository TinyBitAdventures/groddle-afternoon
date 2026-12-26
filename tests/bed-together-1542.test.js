/**
 * #1542 (a bed in a friend's house, online): two players lying on one bed drew one over the other
 * (the second could lie down on a bed already taken: the click path skipped js/sit-lie.js seatTaken,
 * and the owner's seat key "h:<id>" never matched the visitor's "v:<owner>:<id>"), and a player lying
 * on the bed drew over a player standing on the floor in front of it (your own Glitch always drew at
 * zIndex 50, over every other player). Now a seat piece is taken whoever is on it, by either key,
 * and a Glitch seated or lying on a piece draws under the standing players (over a front piece,
 * still over it).
 *
 * Austin's pick (2026-12-18, #1542 B: "two people, head to head ... both visible", note "maybe add collision
 * detection so they don't overlap?"): a bed long enough holds two lying head to head, each on their own
 * half; on a shorter bed the second has no room. Nobody sits while someone lies there (#1541).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { remoteAvatarZ } from '../public/js/features/realtime-feature.js?v=716ce7c2';
import { PAIR_GAP, PAIR_HEAD, PAIR_TOES_MAX, SIT_LIE_TEXT, bedPair, pillowFor, sameSeatPiece, seatFor, seatLines, seatRun, seatedAvatarZ } from '../public/js/sit-lie.js?v=52b3ba79';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=2441a970';

const { seatsFeature } = await import('../public/js/features/seats-feature.js?v=82b3b52b');

function fakeEngine() {
  class Node { constructor() { this.children = []; this.destroyed = false; this.zIndex = 0; } addChild(c) { this.children.push(c); return c; } destroy() { this.destroyed = true; } }
  class Graphics extends Node { rect() { return this; } fill() { return this; } }
  const handlers = new Map();
  const sent = [];
  const toasts = [];
  let seat = null;
  const remotes = new Map();
  const client = {
    street: 'MPH_7_IN',
    send: (kind, payload) => { sent.push([kind, payload]); return true; },
    on: (ev, fn) => handlers.set(ev, fn),
  };
  const engine = {
    mode: 'multiplayer',
    streetTsid: 'MPH_7_IN',
    PIXI: { Container: Node, Graphics },
    entityLayer: new Node(),
    player: { x: 380, y: 600, zIndex: 50, facing: 'right' },
    pc: { mood: 10, moodMax: 100 },
    registered: [],
    register(t) { this.registered.push(t); return t; },
    unregister() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast(text) { toasts.push(text); },
    save() {},
    updateHud() {},
    verbInReach: () => true,
    seatBody: () => ({ onGround: true }),
    homeContext: () => ({ inHome: false }),
    query: (name, id) => {
      if (name === 'realtimeClient') return client;
      if (name === 'remoteAvatar') return remotes.get(Number(id)) || null;
      return null;
    },
    seatPlayer: (at) => { seat = { ...at, active: true }; seatsFeature.seatChanged(seat, engine); return true; },
    standPlayer: (how) => { if (!seat) return false; seat = null; seatsFeature.seatChanged({ active: false, how }, engine); return true; },
    playerSeat: () => seat,
  };
  const addRemote = (id, order) => {
    const root = new Node();
    root.zIndex = remoteAvatarZ(order);
    remotes.set(id, root);
    return root;
  };
  return { engine, sent, toasts, handlers, addRemote, remotes };
}

const bed = { id: 3, classTsid: 'furniture_bed', upgradeId: '', x: 400, y: 600, facingRight: true, slot: 'floor' };
const visitOf = (pieces) => ({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces } });

describe('#1542 two players and one bed', () => {
  it('a seat key names the same piece for the owner (h:<id>) and a visitor (v:<owner>:<id>)', () => {
    assert.equal(sameSeatPiece('h:3', 'v:7:3'), true);
    assert.equal(sameSeatPiece('v:7:3', 'v:7:3'), true);
    assert.equal(sameSeatPiece('h:3', 'v:7:4'), false);
    assert.equal(sameSeatPiece('s:2', 's:2'), true);
    assert.equal(sameSeatPiece('ground', 'ground'), false, 'the ground is nobody\'s seat piece');
    assert.equal(sameSeatPiece('', ''), false);
  });

  it("W18 (Explainer round 25, pick A): a visitor lies down head to head with the owner on a shorter style too; nobody sits where they would draw over them", () => {
    seatsFeature.restore(null);
    const { engine, handlers, toasts, addRemote } = fakeEngine();
    // Style 3 (156 px of line): before W18 one at full length, not two.
    const row = { ...bed, upgradeId: '3' };
    seatsFeature.homeStorageVisit(visitOf([{ item: row }]), engine);
    seatsFeature.onTick(16, Date.now(), engine);
    // The owner, in their own house, lies on the bed (its key there is h:3), feet to the right, on the pillow.
    const owner = seatFor(row, 'seat_lie', { fromX: 300, feet: 1 });
    addRemote(9, 0).x = owner.x;
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: { f: 'h:3', pose: 'lie_bed', side: owner.side } });
    const [bedTarget] = engine.registered;
    const verbs = seatsFeature.verbsFor(bedTarget, engine);
    const lie = verbs.find((v) => v.id === 'seat_lie');
    const nap = verbs.find((v) => v.id === 'seat_nap');
    const sit = verbs.find((v) => v.id === 'seat_sit');
    assert.equal(lie.enabled, true, 'Lie down: head to head');
    assert.equal(nap.enabled, true, 'Nap: head to head');
    assert.equal(sit.enabled, false, 'no room to sit clear of them on this bed');
    assert.equal(sit.reason, SIT_LIE_TEXT.taken);
    seatsFeature.runVerb(bedTarget, 'seat_sit', engine);
    assert.equal(engine.playerSeat(), null, 'the click seats nobody');
    assert.ok(toasts.includes(SIT_LIE_TEXT.taken));
    seatsFeature.runVerb(bedTarget, 'seat_lie', engine);
    const mine = engine.playerSeat();
    assert.equal(mine?.pose, 'lie_bed');
    assert.equal(mine.side, -owner.side, 'head to head: feet the other way from theirs');
    // Both whole on the bed: heads apart with a gap (no hair over hair), toes at most PAIR_TOES_MAX past its ends.
    const theirs = seatFor(row, 'seat_lie', { fromX: 300, feet: owner.facing, others: [{ pose: mine.pose, side: mine.side }] });
    assert.ok(Math.abs(theirs.x - mine.x) >= 2 * (PAIR_HEAD + PAIR_GAP) - 1, `heads apart: ${mine.x} and ${theirs.x}`);
    seatsFeature.onStreetClear(engine);
  });

  it('two lie head to head on a bed long enough (the base bed): feet opposite ways, heads meeting, never one over the other', () => {
    seatsFeature.restore(null);
    const { engine, handlers } = fakeEngine();
    seatsFeature.homeStorageVisit(visitOf([{ item: { ...bed } }]), engine);
    seatsFeature.onTick(16, Date.now(), engine);
    // The owner lies feet to the right (head end left).
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: { f: 'h:3', pose: 'nap_bed', side: -1 } });
    const [bedTarget] = engine.registered;
    const lie = seatsFeature.verbsFor(bedTarget, engine).find((v) => v.id === 'seat_lie');
    assert.equal(lie.enabled, true, 'room for a second, head to head');
    // You face right too: the free half decides, your feet go left.
    engine.player.facing = 'right';
    seatsFeature.runVerb(bedTarget, 'seat_lie', engine);
    const mine = engine.playerSeat();
    assert.equal(mine?.pose, 'lie_bed');
    assert.equal(mine.side, 1, 'your head end is right: head to head with theirs (left)');
    assert.equal(mine.facing, -1, 'feet left');
    // Where theirs lies (their own client works it out the same way: you are the other).
    const theirs = seatFor(bed, 'seat_nap', { fromX: 600, others: [{ pose: mine.pose, side: mine.side }], feet: 1 });
    assert.ok(theirs, 'they have their half');
    assert.equal(theirs.side, -1);
    assert.ok(theirs.x - mine.x >= 2 * PAIR_HEAD, `heads apart: ${mine.x} and ${theirs.x}`);
    assert.ok(mine.x < 400 && theirs.x > 400, 'each on their own half of the bed (pillow at 400)');
    seatsFeature.onStreetClear(engine);
  });

  it("lying alone on the pillow, your Glitch moves to its half when another lies down beside it, and back when they get up", () => {
    seatsFeature.restore(null);
    const { engine, handlers } = fakeEngine();
    seatsFeature.homeStorageVisit(visitOf([{ item: { ...bed } }]), engine);
    seatsFeature.onTick(16, Date.now(), engine);
    const [bedTarget] = engine.registered;
    engine.player.facing = 'left';
    seatsFeature.runVerb(bedTarget, 'seat_lie', engine);
    const alone = engine.playerSeat();
    assert.equal(alone.x, 400, 'on the pillow (the bed\'s middle)');
    assert.equal(alone.facing, -1, 'feet the way you faced');
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: { f: 'h:3', pose: 'lie_bed', side: -1 } });
    seatsFeature.onTick(16, Date.now(), engine);
    const pair = engine.playerSeat();
    assert.equal(pair.facing, -1, 'still your way round');
    assert.ok(pair.x <= 400 - PAIR_HEAD + 1, `your head moved onto your half: ${pair.x}`);
    seatsFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.playerSeat().x, pair.x, 'and stays there');
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: null });
    seatsFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.playerSeat().x, 400, 'back on the pillow');
    seatsFeature.onStreetClear(engine);
  });

  it('W18: a bed seats several apart; lying keeps clear of them (or there is no room); two lying is full', () => {
    seatsFeature.restore(null);
    const { engine, handlers, addRemote } = fakeEngine();
    seatsFeature.homeStorageVisit(visitOf([{ item: { ...bed } }]), engine);
    seatsFeature.onTick(16, Date.now(), engine);
    const [bedTarget] = engine.registered;
    const state = () => Object.fromEntries(seatsFeature.verbsFor(bedTarget, engine).map((v) => [v.id, v.enabled ? 'open' : v.reason]));
    // Two sitting, one near each end of the base bed (line 299..504): no stretch long enough to lie on between them.
    addRemote(9, 0).x = 320;
    addRemote(10, 1).x = 490;
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: { f: 'h:3', pose: 'sit_sofa', side: 1 } });
    handlers.get('msg:seated')({ t: 'seated', id: 10, seat: { f: 'v:7:3', pose: 'sit_sofa', side: -1 } });
    assert.deepEqual(state(), { seat_lie: SIT_LIE_TEXT.taken, seat_nap: SIT_LIE_TEXT.taken, seat_sit: 'open' }, 'sit between them');
    // One of them gets up: room to lie by the other.
    handlers.get('msg:seated')({ t: 'seated', id: 10, seat: null });
    assert.deepEqual(state(), { seat_lie: 'open', seat_nap: 'open', seat_sit: 'open' });
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: { f: 'h:3', pose: 'lie_bed', side: -1 } });
    handlers.get('msg:seated')({ t: 'seated', id: 10, seat: { f: 'v:7:3', pose: 'lie_bed', side: 1 } });
    assert.deepEqual(state(), { seat_lie: SIT_LIE_TEXT.taken, seat_nap: SIT_LIE_TEXT.taken, seat_sit: SIT_LIE_TEXT.taken }, 'two lying: full');
    assert.equal(seatsFeature.seatCommand('nap', engine).line, SIT_LIE_TEXT.taken);
    seatsFeature.onStreetClear(engine);
  });

  it('bedPair (W18): every bed style holds two head to head, each whole: heads apart, toes at most PAIR_TOES_MAX past the line', () => {
    const ups = Object.keys(FURNITURE_UPGRADES.furniture_bed.upgrades).filter((k) => FURNITURE_UPGRADES.furniture_bed.upgrades[k].visible !== false);
    const twos = [];
    for (const id of ['', ...ups]) {
      for (const facingRight of [true, false]) {
        const row = { classTsid: 'furniture_bed', upgradeId: id, x: 500, y: 600, facingRight };
        const run = seatRun(seatLines(row));
        const left = Math.min(...run.map((l) => l[0]));
        const right = Math.max(...run.map((l) => l[2]));
        const alone = seatFor(row, 'seat_lie', { fromX: 300, facing: 1 });
        const b = seatFor(row, 'seat_lie', { fromX: 300, others: [{ pose: alone.pose, side: alone.side }] });
        // The first moves to its own half (syncBedPair), its feet kept.
        const a = b && seatFor(row, 'seat_lie', { fromX: 300, feet: alone.facing, others: [{ pose: b.pose, side: b.side }] });
        assert.equal(Boolean(b), bedPair(left, right, pillowFor(row).x) != null, `${id}`);
        if (!b) continue;
        if (facingRight) twos.push(id || 'base');
        assert.equal(b.side, -a.side, `${id}: head to head`);
        // Each head's middle PAIR_HEAD + PAIR_GAP from where they meet, both on the line, the bodies on opposite halves.
        const [l, r] = a.x < b.x ? [a, b] : [b, a];
        assert.ok(r.x - l.x >= 2 * (PAIR_HEAD + PAIR_GAP) - 1, `${id}: heads apart`);
        assert.ok(l.x - 82 >= left - PAIR_TOES_MAX - 1 && r.x + 82 <= right + PAIR_TOES_MAX + 1, `${id}: toes near the bed`);
        assert.ok(l.side > 0 && r.side < 0, `${id}: heads toward each other, feet away`);
        assert.ok(l.x > left && r.x < right, `${id}: heads on the line`);
      }
    }
    assert.deepEqual(twos, ['base', ...ups], 'every style');
  });
  it('lying on a bed, your Glitch draws under a player standing in front of it, and back over when you get up', () => {
    seatsFeature.restore(null);
    const { engine, addRemote } = fakeEngine();
    const standing = addRemote(5, 0);
    seatsFeature.homeStorageVisit(visitOf([{ item: { ...bed } }]), engine);
    seatsFeature.onTick(16, Date.now(), engine);
    seatsFeature.runVerb(engine.registered[0], 'seat_lie', engine);
    seatsFeature.onTick(16, Date.now(), engine);
    assert.ok(engine.player.zIndex < standing.zIndex, `lying ${engine.player.zIndex} under standing ${standing.zIndex}`);
    engine.standPlayer('walk');
    seatsFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.player.zIndex, 50, 'up again: over everyone, as Glitch drew you');
    seatsFeature.onStreetClear(engine);
  });

  it("another player lying on a bed draws under a standing player and under you, and comes back when they get up", () => {
    seatsFeature.restore(null);
    const { engine, handlers, addRemote } = fakeEngine();
    const lier = addRemote(9, 0);
    const standing = addRemote(5, 1);
    const lierBase = lier.zIndex;
    seatsFeature.homeStorageVisit(visitOf([{ item: { ...bed } }]), engine);
    seatsFeature.onTick(16, Date.now(), engine);
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: { f: 'h:3', pose: 'lie_bed', side: -1 } });
    seatsFeature.onTick(16, Date.now(), engine);
    assert.ok(lier.zIndex < standing.zIndex && lier.zIndex < engine.player.zIndex, `remote lier ${lier.zIndex}`);
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: null });
    seatsFeature.onTick(16, Date.now(), engine);
    assert.equal(lier.zIndex, lierBase, 'standing again: back to their arrival order');
    seatsFeature.onStreetClear(engine);
  });

  it('on a bed on the front plat (drawn over the avatars) another player lying there is drawn over it too, as you are', () => {
    seatsFeature.restore(null);
    const { engine, handlers, addRemote } = fakeEngine();
    const lier = addRemote(9, 0);
    seatsFeature.homeStorageVisit(visitOf([{ item: { ...bed, plat: 'front' } }]), engine);
    seatsFeature.onTick(16, Date.now(), engine);
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: { f: 'h:3', pose: 'lie_bed', side: -1 } });
    seatsFeature.onTick(16, Date.now(), engine);
    assert.ok(lier.zIndex > 90, `remote lier ${lier.zIndex} over the front furniture (90)`);
    seatsFeature.onStreetClear(engine);
    assert.equal(lier.zIndex, remoteAvatarZ(0), 'a street cleared gives every lifted avatar back');
  });

  it('seatedAvatarZ: seated under standing, yours over theirs, a front piece over its layer, the ground as standing', () => {
    const remote0 = remoteAvatarZ(0);
    const remote7 = remoteAvatarZ(7);
    const mine = seatedAvatarZ({ base: 50, mine: true, pose: 'lie_bed' });
    const theirs = seatedAvatarZ({ base: remote7, pose: 'lie_bed' });
    assert.ok(mine < remote0 && theirs < remote0, 'under every standing player');
    assert.ok(theirs < mine, 'yours over theirs');
    assert.ok(seatedAvatarZ({ base: remote7, pose: 'sit_sofa', front: true }) > 90);
    assert.ok(seatedAvatarZ({ base: 50, mine: true, pose: 'sit_sofa', front: true }) > seatedAvatarZ({ base: remote7, pose: 'sit_sofa', front: true }));
    assert.equal(seatedAvatarZ({ base: 50, mine: true, pose: 'sit_ground' }), 50, 'the ground is where you stand');
    assert.equal(seatedAvatarZ({ base: remote7, pose: '' }), remote7);
  });
});
