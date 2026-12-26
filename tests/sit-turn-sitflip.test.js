/**
 * Lane sitflip (ours, Austin 2026-12-11): Sit while sitting turns the Glitch to face the other way,
 * like a toggle, and it stays seated. Every seat class (js/sit-lie.js SEAT_CLASSES) and the ground:
 * the Sit row stays open while you sit there with the tip "Face the other way", choosing it turns
 * you on the same spot with no getting up (engine.turnSeated), /sit does the same, and the seat's
 * own facing rule (#1147) reads the new facing afterwards. Online the seat message's side and the
 * moves' dir carry the turn. Lie down and Nap are unchanged.
 *
 * Run: node --test tests/sit-turn-sitflip.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as sitLie from '../public/js/sit-lie.js?v=e2310781';
import { DECO_SEATS, MAP_SEATS } from '../public/js/deco-seats.js?v=2a25a695';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=c503709d';
import { poseOf } from '../public/js/features/realtime-feature.js?v=5b48efce';

const { GROUND_POSE, GROUND_SEAT_ID, SEAT_CLASSES, SIT_LIE_TEXT, groundSeat, seatCommand, seatFor } = sitLie;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => readFileSync(join(root, p), 'utf8');
const STILL = Object.freeze({ onGround: true, climbing: false, water: false, moving: false, acting: false });

describe('sitflip: the pure rules (js/sit-lie.js)', () => {
  it('turnedSeat faces a sitter the other way on the same spot; lying and napping are not turned', () => {
    assert.equal(typeof sitLie.turnedSeat, 'function');
    const on = groundSeat({ x: 300, y: 500, facing: 1 });
    const t = sitLie.turnedSeat(on);
    assert.equal(t.facing, -1);
    assert.equal(t.side, -1);
    for (const k of ['pose', 'id', 'x', 'y', 'standX', 'standY', 'jumpY']) assert.equal(t[k], on[k], k);
    assert.equal(sitLie.turnedSeat(t).facing, 1, 'a toggle: twice is back');
    assert.equal(sitLie.turnedSeat({ pose: 'lie_sofa', facing: 1, side: -1 }), null);
    assert.equal(sitLie.turnedSeat({ pose: 'nap_bed', facing: -1, side: 1 }), null);
    assert.equal(SIT_LIE_TEXT.turnTip, 'Face the other way');
  });

  it('/sit while sitting turns round, on every seat class and the ground', () => {
    const poses = new Set([GROUND_POSE, ...Object.values(SEAT_CLASSES).map((d) => d.verbs.sit).filter(Boolean)]);
    for (const pose of poses) {
      assert.deepEqual(seatCommand('sit', { body: STILL, seated: { id: pose === GROUND_POSE ? GROUND_SEAT_ID : 'h:1', pose }, seats: [{ key: 'h:1', classTsid: 'furniture_sofa', dist: 10, inReach: true }] }), { turn: true }, pose);
    }
    // Lying, /sit sits up as before; standing, /sit sits down as before.
    assert.deepEqual(seatCommand('sit', { body: STILL, seated: { id: 'h:1', pose: 'lie_sofa' }, seats: [{ key: 'h:1', classTsid: 'furniture_sofa', dist: 10, inReach: true }] }), { seat: 'h:1', verbId: 'seat_sit' });
    assert.deepEqual(seatCommand('sit', { body: STILL, seats: [] }), { ground: true });
    // #1541 (Austin 2026-12-18): /lie on the sofa you lie on turns you round there, as /sit does sitting.
    assert.deepEqual(seatCommand('lie', { body: STILL, seated: { id: 'h:1', pose: 'lie_sofa' }, seats: [{ key: 'h:1', classTsid: 'furniture_sofa', dist: 10, inReach: true }] }), { turn: true });
  });

  it('game.js turns the held seat in place and offers engine.turnSeated', () => {
    const g = src('public/game.js');
    assert.match(g, /function turnInSeat\(\)/);
    assert.match(g, /turnSeated: \(\) => turnInSeat\(\)/);
    const body = g.slice(g.indexOf('function turnInSeat()'), g.indexOf('function standFromSeat'));
    assert.ok(!/standFromSeat\(|seatPlayer\(/.test(body), 'no stand-up and no new seat');
    assert.match(body, /features\.collect\('seatChanged'/);
  });
});

describe('sitflip: the seat menu and the online turn (features/seats-feature.js)', () => {
  class Node {
    constructor() { this.children = []; this.destroyed = false; }
    addChild(c) { this.children.push(c); return c; }
    destroy() { this.destroyed = true; }
  }
  class Graphics extends Node {
    rect() { return this; }
    fill() { return this; }
  }

  function rig() {
    const sent = [];
    const calls = { stand: 0, turn: 0 };
    let seat = null;
    const client = { street: 'MPH_7_IN', send: (kind, payload) => { sent.push([kind, payload]); return true; }, on: () => {} };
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
      verbInReach: () => true,
      seatBody: () => ({ ...STILL }),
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
        calls.stand += 1;
        seat = null;
        this.player.glitchState = 'stand';
        seatsFeature.seatChanged({ active: false, how }, engine);
        return true;
      },
      // As game.js turnInSeat: js/sit-lie.js turnedSeat on the held seat.
      turnSeated() {
        const t = seat && sitLie.turnedSeat?.(seat);
        if (!t) return false;
        calls.turn += 1;
        seat = { ...t, active: true };
        this.player.facing = seat.facing < 0 ? 'left' : 'right';
        seatsFeature.seatChanged({ ...seat, turned: true }, engine);
        return true;
      },
      playerSeat: () => seat,
    };
    return { engine, sent, calls, client };
  }

  const at = (cls, id, extra = {}) => ({ item: { id, classTsid: cls, upgradeId: '', x: 500, y: 600, facingRight: true, ...extra } });

  it('on every furniture seat: Sit stays open with "Face the other way", turns round in place, and goes online', () => {
    const { engine, sent, calls } = rig();
    // Street seat decos (lane decoseats) turn round too: tests/deco-seats-decoseats.test.js.
    const classes = Object.keys(SEAT_CLASSES).filter((c) => SEAT_CLASSES[c].verbs.sit && c !== 'subway_bench' && !DECO_SEATS[c] && !Object.values(MAP_SEATS).includes(c));
    const pieces = classes.map((c, i) => at(c, i + 1, { x: 500 + i * 400 }));
    seatsFeature.restore(null);
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces } }, engine);
    seatsFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.registered.length, classes.length);
    classes.forEach((cls, i) => {
      const target = engine.registered[i];
      const key = `v:7:${i + 1}`;
      engine.standPlayer('walk');
      engine.player.x = 500 + i * 400;
      engine.player.facing = 'right';
      seatsFeature.runVerb(target, 'seat_sit', engine);
      const s0 = engine.playerSeat();
      assert.ok(s0, cls);
      const rows = seatsFeature.verbsFor(target, engine);
      const sit = rows.find((r) => r.id === 'seat_sit');
      assert.equal(sit.enabled, true, `${cls}: Sit unlocked while seated`);
      assert.equal(sit.tooltip, 'Face the other way', cls);
      assert.equal(rows[0].id, 'seat_stand', `${cls}: Get up still first`);
      const standsBefore = calls.stand;
      seatsFeature.runVerb(target, 'seat_sit', engine);
      const s1 = engine.playerSeat();
      assert.equal(calls.stand, standsBefore, `${cls}: no stand-up`);
      assert.equal(s1.facing, -s0.facing, `${cls}: turned`);
      assert.equal(s1.side, s1.facing, cls);
      for (const k of ['pose', 'id', 'x', 'y', 'standX', 'standY']) assert.equal(s1[k], s0[k], `${cls} keeps ${k}`);
      assert.equal(engine.player.facing, s1.facing < 0 ? 'left' : 'right');
      assert.deepEqual(sent.at(-1), ['seat', { f: key, pose: s0.pose, side: s1.facing }], `${cls}: the street hears the new side`);
      assert.equal(poseOf(engine.player).dir, s1.facing, `${cls}: moves carry the new dir`);
      // And back again: a toggle.
      seatsFeature.runVerb(target, 'seat_sit', engine);
      assert.equal(engine.playerSeat().facing, s0.facing, `${cls}: toggles back`);
    });
    seatsFeature.onStreetClear(engine);
  });

  it('a sofa: after a turn, Lie down then Sit reads the new facing (#1147), and Lie down turns you round there (#1541)', () => {
    const { engine, calls } = rig();
    seatsFeature.restore(null);
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces: [at('furniture_sofa', 1)] } }, engine);
    seatsFeature.onTick(16, Date.now(), engine);
    const [sofa] = engine.registered;
    engine.player.x = 500;
    engine.player.facing = 'right';
    seatsFeature.runVerb(sofa, 'seat_sit', engine);
    assert.equal(engine.playerSeat().facing, 1);
    seatsFeature.runVerb(sofa, 'seat_sit', engine);
    assert.equal(engine.playerSeat().facing, -1);
    assert.equal(calls.turn, 1);
    // Lying: the Lie down row stays open and turns you round (#1541); Sit sits up (no sit turn) facing the way you now face.
    seatsFeature.runVerb(sofa, 'seat_lie', engine);
    assert.equal(engine.playerSeat().pose, 'lie_sofa');
    const lie = seatsFeature.verbsFor(sofa, engine).find((r) => r.id === 'seat_lie');
    assert.equal(lie.enabled, true, 'Lie down open while lying');
    assert.equal(lie.tooltip, SIT_LIE_TEXT.lieTurnTip);
    // Lying set facing by the head end (#1145): sit back up keeps that facing (the #1147 rule).
    const lieFacing = engine.playerSeat().facing;
    seatsFeature.runVerb(sofa, 'seat_sit', engine);
    assert.equal(engine.playerSeat().pose, 'sit_sofa');
    assert.equal(engine.playerSeat().facing, lieFacing);
    assert.equal(calls.turn, 1, 'sitting up from lying is not a turn');
    seatsFeature.onStreetClear(engine);
  });

  it('the subway bench and the ground turn too, and /sit does it', () => {
    const { engine, sent, calls } = rig();
    seatsFeature.restore(null);
    // The ground: /sit, then /sit again turns, then /sit again turns back.
    engine.streetTsid = 'LA5101HF7F429V5';
    engine.player.x = 900;
    engine.player.y = 400;
    engine.player.facing = 'left';
    seatsFeature.onTick(16, Date.now(), engine);
    let out = seatsFeature.seatCommand('sit', engine);
    assert.equal(out.how, 'ground');
    assert.equal(engine.playerSeat().facing, -1);
    out = seatsFeature.seatCommand('sit', engine);
    assert.deepEqual(out, { ok: true, how: 'turn', line: '' });
    assert.equal(engine.playerSeat().pose, GROUND_POSE);
    assert.equal(engine.playerSeat().facing, 1);
    assert.equal(engine.playerSeat().x, 900);
    assert.equal(calls.stand, 0);
    assert.deepEqual(sent.at(-1), ['seat', { f: GROUND_SEAT_ID, pose: GROUND_POSE, side: 1 }]);
    assert.equal(engine.data.seatCommand, 'sit:turn');
    seatsFeature.seatCommand('stand', engine);
    // The subway bench: a seat row of its own lines.
    const bench = { classTsid: 'subway_bench', id: 1, x: 300, y: 600, lines: [[200, 560, 400, 560]] };
    const s = seatFor(bench, 'seat_sit', { fromX: 300, fromY: 600, facing: 1 });
    assert.equal(sitLie.turnedSeat(s).facing, -1);
    assert.equal(sitLie.turnedSeat(s).x, s.x);
    // The hall bench offers Sit as every chair does.
    assert.equal(SEAT_CLASSES.hall_furniture_bench.verbs.sit, 'sit_chair');
    seatsFeature.onStreetClear(engine);
  });

  it('the slash help says so', () => {
    assert.match(src('public/js/slash-commands.js'), /'\/sit': '[^']*Already sitting: face the other way\.'/);
  });
});
