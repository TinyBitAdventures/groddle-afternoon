/**
 * /sit, /lie, /nap, /stand and sitting on the ground (ours, Austin 2026-12-10: "we should add
 * commands like /sit" and "another sit animation? One for sitting on the ground?").
 *
 * The commands pick the nearest free seat in reach, /sit falls back to the ground, and they refuse
 * in the air, on a ladder, in water, moving or mid-action (js/sit-lie.js seatCommand); the ground
 * pose rests its soles and seat on the floor line (js/avatar-poses.js); the slash commands, the
 * /help list and the Encyclopedia's chat commands guide list them.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GROUND_LIE_HALF, GROUND_LIE_POSE, GROUND_LIE_RISE, GROUND_POSE, GROUND_SEAT_ID, SIT_LIE_TEXT, STREET_TABLE_LINES, groundLie, groundSeat, groundSitBlock, lyingOnGround, seatCommand, seatTaken, turnedGroundLie } from '../public/js/sit-lie.js?v=5640dc0e';
import { platformsScreen } from '../public/js/street-model.js?v=f049b36b';
import { POSE_FRAMES, GROUND_SINK, groundRest, solvePose } from '../public/js/avatar-poses.js?v=4606154a';
import { ANIMS, POSE_STATES, SHEET_FRAMES, poseSheetFor } from '../public/js/avatar-anims.js?v=6f84ecbc';
import { decodeAnim, encodeAnim } from '../public/js/realtime-client.js?v=53adae5d';
import { expandRig, mergeIdleRig } from '../public/js/avatar-rig.js?v=c3559f28';
import { SLASH_TEXT, commandHelp, commandHelpLines, slashPlan } from '../public/js/slash-commands.js?v=f015a22c';
import { commandsGuide, guideCommands } from '../tools/encyclopedia/commands.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => readFileSync(join(root, p), 'utf8');

const STILL = Object.freeze({ onGround: true, climbing: false, water: false, moving: false, acting: false });
const seat = (key, classTsid, dist, extra = {}) => ({ key, classTsid, dist, inReach: true, ...extra });

describe('the seat commands pick (js/sit-lie.js seatCommand)', () => {
  it('/sit takes the nearest seat in reach that offers Sit', () => {
    const seats = [
      seat('h:1', 'furniture_chair', 80),
      seat('h:2', 'furniture_sofa', 40),
      seat('h:3', 'furniture_armchair', 10, { inReach: false }),
      seat('h:4', 'furniture_bed', 5, { inReach: false }),
    ];
    assert.deepEqual(seatCommand('sit', { body: STILL, seats }), { seat: 'h:2', verbId: 'seat_sit' });
    // #1541: a bed offers Sit too (the sofa's pose).
    assert.deepEqual(seatCommand('sit', { body: STILL, seats: [...seats.slice(0, 3), seat('h:4', 'furniture_bed', 5)] }), { seat: 'h:4', verbId: 'seat_sit' });
  });

  it('/sit sits on the ground when no seat is in reach, or every one in reach is taken', () => {
    assert.deepEqual(seatCommand('sit', { body: STILL, seats: [] }), { ground: true });
    assert.deepEqual(seatCommand('sit', { body: STILL, seats: [seat('h:1', 'furniture_chair', 400, { inReach: false })] }), { ground: true });
    assert.deepEqual(seatCommand('sit', { body: STILL, seats: [seat('h:1', 'furniture_chair', 20, { taken: { sit: true } })] }), { ground: true });
    // Already on the ground: turns round there (lane sitflip, Austin 2026-12-11).
    assert.deepEqual(seatCommand('sit', { body: STILL, seated: { id: GROUND_SEAT_ID, pose: GROUND_POSE }, seats: [] }), { turn: true });
  });

  it('/lie takes the nearest sofa or bed; /nap only a bed; with none they say so', () => {
    const seats = [seat('h:1', 'furniture_chair', 5), seat('h:2', 'furniture_bed', 90), seat('h:3', 'furniture_loveseat', 60)];
    assert.deepEqual(seatCommand('lie', { body: STILL, seats }), { seat: 'h:3', verbId: 'seat_lie' });
    assert.deepEqual(seatCommand('nap', { body: STILL, seats }), { seat: 'h:2', verbId: 'seat_nap' });
    // I918: with none in reach, /lie lies you on the ground (as /sit sits you there).
    assert.deepEqual(seatCommand('lie', { body: STILL, seats: [seat('h:1', 'furniture_chair', 5)] }), { groundLie: true });
    assert.deepEqual(seatCommand('lie', { body: STILL, seated: { id: GROUND_SEAT_ID, pose: GROUND_LIE_POSE }, seats: [] }), { turn: true });
    assert.deepEqual(seatCommand('sit', { body: STILL, seated: { id: GROUND_SEAT_ID, pose: GROUND_LIE_POSE }, seats: [] }), { ground: true });
    assert.deepEqual(seatCommand('nap', { body: STILL, seated: { id: GROUND_SEAT_ID, pose: GROUND_LIE_POSE }, seats: [] }), { say: SIT_LIE_TEXT.nothingToNap });
    assert.deepEqual(seatCommand('nap', { body: STILL, seats: [seat('h:3', 'furniture_sofa', 5)] }), { say: SIT_LIE_TEXT.nothingToNap });
    // A loveseat too short to lie on is passed over for the next.
    assert.deepEqual(seatCommand('lie', { body: STILL, seats: [seat('h:3', 'furniture_loveseat', 5, { fits: { sit: true, lie: false } }), seat('h:2', 'furniture_bed', 90)] }), { seat: 'h:2', verbId: 'seat_lie' });
  });

  it("a piece another player fills is passed over, and when it is the only one they say it's taken", () => {
    assert.equal(seatTaken('furniture_chair', 'sit', ['sit_chair']), true);
    assert.equal(seatTaken('furniture_sofa', 'sit', ['sit_sofa']), false, 'a sofa seats two');
    // W18 (Explainer round 25, pick A): beside someone stretched out on it, where there is room (seatFor).
    assert.equal(seatTaken('furniture_sofa', 'sit', ['lie_sofa']), false, 'beside someone lying, room permitting');
    // #1542: a bed holds two lying head to head (seatFor says whether it is long enough), nobody past that.
    assert.equal(seatTaken('furniture_bed', 'nap', ['lie_bed']), false);
    assert.equal(seatTaken('furniture_bed', 'nap', ['lie_bed', 'nap_bed']), true);
    assert.equal(seatTaken('furniture_bed', 'nap', []), false);
    const beds = [seat('h:2', 'furniture_bed', 10, { taken: { lie: true, nap: true } }), seat('h:5', 'furniture_bed', 120)];
    assert.deepEqual(seatCommand('nap', { body: STILL, seats: beds }), { seat: 'h:5', verbId: 'seat_nap' });
    assert.deepEqual(seatCommand('nap', { body: STILL, seats: beds.slice(0, 1) }), { say: SIT_LIE_TEXT.taken });
  });

  it('they refuse in the air, on a ladder, in water, moving and mid-action', () => {
    const cases = [
      [{ onGround: false }, SIT_LIE_TEXT.inAir],
      [{ climbing: true, onGround: false }, SIT_LIE_TEXT.ladder],
      [{ water: true }, SIT_LIE_TEXT.water],
      [{ moving: true }, SIT_LIE_TEXT.moving],
      [{ acting: true }, SIT_LIE_TEXT.busy],
    ];
    for (const [body, line] of cases) {
      for (const verb of ['sit', 'lie', 'nap']) {
        assert.deepEqual(seatCommand(verb, { body: { ...STILL, ...body }, seats: [seat('h:2', 'furniture_bed', 5), seat('h:1', 'furniture_chair', 5)] }), { say: line }, `${verb} ${JSON.stringify(body)}`);
      }
      assert.equal(groundSitBlock({ ...STILL, ...body }), line);
    }
    assert.equal(groundSitBlock(STILL), '');
    assert.equal(SIT_LIE_TEXT.busy, SLASH_TEXT.busy, "the game's own busy line");
  });

  it('/stand gets up, and says so when you are standing', () => {
    assert.deepEqual(seatCommand('stand', { seated: { id: 'h:1', pose: 'sit_chair' } }), { stand: true });
    assert.deepEqual(seatCommand('stand', { seated: null }), { say: SIT_LIE_TEXT.standing });
  });

  it('a ground seat is where you stand, facing your way, and getting up leaves you there', () => {
    const g = groundSeat({ x: 512.4, y: 701, facing: -1 });
    assert.equal(g.pose, 'sit_ground');
    assert.equal(g.id, 'ground');
    assert.deepEqual([g.x, g.y, g.facing, g.standX, g.standY, g.jumpY], [512, 701, -1, 512, 701, 700]);
    assert.equal(groundSeat({ x: 0, y: 0 }).facing, 1);
  });
});

describe('lying on the ground (I918, js/sit-lie.js groundLie)', () => {
  const line = (x1, y1, x2, y2, extra = {}) => ({ x1, y1, x2, y2, pcPerm: -1, ...extra });
  const flat = [line(0, 500, 1000, 500)];
  const say = (at) => groundLie(at).say || '';

  it('lies you flat where you stand, the feet the way you faced, and gets you up on the same spot', () => {
    const { seat: s } = groundLie({ x: 400, y: 500, facing: 1, platforms: flat });
    assert.deepEqual([s.pose, s.id, s.y, s.facing, s.side], ['lie_sofa', 'ground', 500, 1, -1]);
    assert.deepEqual([s.standX, s.standY, s.jumpY], [400, 500, 499]);
    assert.ok(s.x < 400, 'the head behind you');
    assert.ok(POSE_STATES.includes(s.pose), 'a pose every game already draws');
    const left = groundLie({ x: 400, y: 500, facing: -1, platforms: flat }).seat;
    assert.deepEqual([left.facing, left.side, left.x], [-1, 1, 800 - s.x]);
    assert.equal(lyingOnGround(s), true);
    assert.equal(lyingOnGround({ id: 'h:1', pose: 'lie_sofa' }), false);
  });

  it('/lie again turns you round on the same stretch, and back', () => {
    const { seat: s } = groundLie({ x: 400, y: 500, facing: 1, platforms: flat });
    const t = turnedGroundLie(s);
    assert.deepEqual(t, groundLie({ x: 400, y: 500, facing: -1, platforms: flat }).seat);
    assert.deepEqual(turnedGroundLie(t), s);
    assert.equal(turnedGroundLie(groundSeat({ x: 1, y: 1 })), null);
  });

  it('says there is no room on a narrow ledge, by its end, at a step, on a slope and at a wall', () => {
    const room = SIT_LIE_TEXT.noGroundRoom;
    const H = GROUND_LIE_HALF;
    assert.equal(say({ x: 50, y: 500, platforms: [line(0, 500, 100, 500)] }), room, 'a ledge narrower than the figure');
    assert.equal(say({ x: H, y: 500, platforms: [line(0, 500, 2 * H, 500)] }), '', 'one just as long');
    assert.equal(say({ x: 990, y: 500, platforms: flat }), room, 'the end of a floor');
    assert.equal(say({ x: 400, y: 500, platforms: [line(0, 500, 430, 500), line(430, 530, 1000, 530)] }), room, 'a step down');
    assert.equal(say({ x: 400, y: 500, platforms: [line(0, 500, 430, 500), line(436, 500, 1000, 500)] }), room, 'a gap');
    assert.equal(say({ x: 400, y: 500, platforms: [line(0, 300, 800, 700)] }), room, 'a slope');
    assert.equal(say({ x: 400, y: 500, platforms: flat, barriers: [{ x: 440, yTop: 300, yBot: 500, fromLeft: true, fromRight: true }] }), room, 'a wall');
    assert.equal(say({ x: 400, y: 200, platforms: flat }), room, 'no floor');
    assert.equal(say({ x: 400, y: 500, platforms: [line(0, 500, 1000, 500, { pcPerm: 1 })] }), room, 'an underside is no floor');
  });

  it('allows a gentle rise, the figure on the middle of it and never under the floor at its head', () => {
    const rise = GROUND_LIE_RISE - 2;
    const at = (x) => 500 - (rise * (x - 400)) / (2 * GROUND_LIE_HALF);
    const platforms = [line(0, at(0), 1000, at(1000))];
    for (const facing of [1, -1]) {
      const { seat: s } = groundLie({ x: 400, y: 500, facing, platforms });
      assert.ok(Math.abs(s.y - 500) <= rise / 2 + 1, `${s.y}`);
      assert.ok(s.y <= at(s.x) + 1, 'not under the floor');
      assert.equal(s.standY, 500, 'up again on your own feet');
    }
  });

  it('never on a table or any other piece of furniture', () => {
    const table = line(100, 420, 700, 420, { furnitureId: 3 });
    assert.equal(say({ x: 400, y: 420, platforms: [...flat, table] }), SIT_LIE_TEXT.onPiece);
    assert.equal(say({ x: 400, y: 500, platforms: [...flat, table] }), '', 'on the floor under it');
    // The party table and its long bench at Mazza'la Gala are street lines, not furniture.
    const street = JSON.parse(src('public/assets/streets/GDOE67MFL6E2FBR.json'));
    const platforms = platformsScreen(street);
    for (const id of STREET_TABLE_LINES) {
      const p = platforms.find((l) => l.id === id);
      assert.ok(p, id);
      assert.equal(say({ x: (p.x1 + p.x2) / 2, y: (p.y1 + p.y2) / 2, platforms }), SIT_LIE_TEXT.onPiece, id);
    }
  });
});

describe('the ground sit pose (js/avatar-poses.js)', () => {
  const A = join(root, 'public/assets/avatar/');
  const rig = mergeIdleRig(expandRig(JSON.parse(readFileSync(A + 'base.json', 'utf8'))), JSON.parse(readFileSync(A + 'base.idle.json', 'utf8')));

  it('has eyes open, half and shut on the sit sheet, as state sit_ground', () => {
    for (const fn of [9011, 9012, 9013]) {
      assert.equal(POSE_FRAMES[fn]?.kind, 'ground', String(fn));
      assert.ok(SHEET_FRAMES.sit.includes(fn), `${fn} on the sit sheet`);
    }
    assert.deepEqual(POSE_FRAMES[9011].pose, POSE_FRAMES[9013].pose);
    assert.ok(POSE_STATES.includes('sit_ground'));
    assert.equal(poseSheetFor('sit_ground'), 'sit');
    assert.deepEqual([...new Set(ANIMS.sit_ground)].sort(), [9011, 9012, 9013]);
  });

  it('rests both soles and the seat on the floor line (the contact point)', () => {
    for (const fn of [9011, 9012, 9013]) {
      const { Q, contact } = solvePose(rig, fn);
      assert.ok(contact.every(Number.isFinite), String(fn));
      assert.equal(contact[0], 0, 'the contact is under the hips');
      const rest = groundRest(rig, fn);
      // The legs' lowest rest point is GROUND_SINK under the line (the drawn soles stop that short
      // of it), the near heel on it and the seat within a few px: nothing floats or sinks.
      assert.ok(Math.abs(Math.max(rest.heelC, rest.heelO, rest.seat) - GROUND_SINK) < 0.01, `${fn} legs on the floor`);
      assert.ok(Math.abs(rest.heelC - GROUND_SINK) < 1.5, `${fn} near heel on the floor (${rest.heelC.toFixed(2)})`);
      // The thighs' rest points sit higher than the drawn trousers' seat (measured on the baked sheet: on the line).
      assert.ok(Math.abs(rest.seat - GROUND_SINK) < 5, `${fn} seat on the floor (${rest.seat.toFixed(2)})`);
      // Legs out in front, the knees a little bent (not folded under like a chair's, not tucked up).
      assert.ok(Q.thC < -95 && Q.thC > -120, 'thighs forward, knees up a little');
      for (const kn of [Q.knC, Q.knO]) assert.ok(kn >= 0 && kn < 40, `knee a little bent (${kn.toFixed(1)})`);
      // tests/sit-lie.test.js draws every pose frame on the default look, these three among them.
    }
  });

  it('travels online as its own anim word, so others see it (an unknown word stands them up)', () => {
    assert.equal(decodeAnim(encodeAnim('sit_ground')), 'sit_ground');
  });
});

describe('the commands in chat, /help and the guide', () => {
  it('/sit, /lie, /nap and /stand go to the seats feature; dead or busy say so', () => {
    for (const [cmd, verb] of [['/sit', 'sit'], ['/lie', 'lie'], ['/nap', 'nap'], ['/stand', 'stand']]) {
      assert.deepEqual(slashPlan(cmd, {}), { command: cmd, seat: verb });
      assert.equal(slashPlan(cmd, { dead: true }).say, SLASH_TEXT.dead);
    }
    assert.equal(slashPlan('/sit', { busy: true }).say, SLASH_TEXT.busy);
    assert.deepEqual(slashPlan('/stand', { busy: true }), { command: '/stand', seat: 'stand' }, 'you can always get up');
    const feature = src('public/js/features/slash-commands-feature.js');
    assert.match(feature, /engine\.query\?\.\('seatCommand', plan\.seat, engine\)/);
  });

  it('the /help list and the chat commands guide list them', () => {
    const listed = commandHelp().map(([c]) => c);
    for (const cmd of ['/sit', '/lie', '/nap', '/stand']) {
      assert.ok(listed.includes(cmd), `${cmd} in /help`);
      assert.ok(commandHelpLines().some((l) => l.startsWith(`${cmd}  `)), `${cmd} in the chat lines`);
      assert.ok(guideCommands().some(([c]) => c === cmd), `${cmd} in the guide`);
      assert.ok(commandsGuide().parts.some((p) => p.h === cmd), `${cmd} has its own part`);
    }
    const page = src('public/encyclopedia/how/chat-commands/index.html');
    for (const cmd of ['/sit', '/lie', '/nap', '/stand']) assert.match(page, new RegExp(`<h2 id="how-\\d+">${cmd}</h2>`), `${cmd} on the built page`);
    assert.ok(page.includes('you sit down on the ground right where you are'));
  });
});

describe('the seats feature runs the commands (features/seats-feature.js seatCommand)', async () => {
  const { seatsFeature } = await import('../public/js/features/seats-feature.js?v=45ab30dc');

  function fakeEngine(body = STILL, { reach = () => true } = {}) {
    class Node { constructor() { this.children = []; this.destroyed = false; } addChild(c) { this.children.push(c); return c; } destroy() { this.destroyed = true; } }
    class Graphics extends Node { rect() { return this; } fill() { return this; } }
    let held = null;
    const seated = [];
    const engine = {
      mode: 'solo',
      streetTsid: 'MPH_7_IN',
      PIXI: { Container: Node, Graphics },
      entityLayer: new Node(),
      player: { x: 380, y: 600, facing: 'left', onGround: true },
      registered: [],
      register(t) { this.registered.push(t); return t; },
      unregister() {},
      data: {},
      setData(k, v) { this.data[k] = v; },
      toast() {},
      save() {},
      homeContext: () => ({ inHome: false }),
      query: () => null,
      seatBody: () => body,
      verbInReach: (t, verbId) => reach(t, verbId),
      seatPlayer: (at) => { held = { ...at }; seated.push(at); return true; },
      standPlayer: () => { if (!held) return false; held = null; return true; },
      playerSeat: () => held,
    };
    return { engine, seated };
  }

  it('sits you on the ground where you stand with no seat about, facing your way', () => {
    const { engine, seated } = fakeEngine();
    seatsFeature.onStreetClear(engine);
    const out = seatsFeature.seatCommand('sit', engine);
    assert.equal(out.ok, true);
    assert.equal(out.how, 'ground');
    assert.equal(seated.length, 1);
    assert.deepEqual([seated[0].pose, seated[0].id, seated[0].x, seated[0].y, seated[0].facing], ['sit_ground', 'ground', 380, 600, -1]);
    assert.equal(engine.data.seatCommand, 'sit:ground');
    assert.equal(seatsFeature.seatCommand('stand', engine).how, 'stand');
    assert.equal(engine.playerSeat(), null);
  });

  it('chooses the chair in reach over the ground; a bed for /nap', () => {
    const { engine, seated } = fakeEngine();
    const chair = { id: 1, classTsid: 'furniture_chair', upgradeId: '', x: 300, y: 600, facingRight: true };
    // #1541: the bed offers Sit too; it stands past the chair here, so the chair is the nearer.
    const bed = { id: 3, classTsid: 'furniture_bed', upgradeId: '', x: 760, y: 600, facingRight: true };
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces: [{ item: chair }, { item: bed }] } }, { ...engine, mode: 'multiplayer' });
    engine.mode = 'multiplayer';
    engine.query = () => null;
    seatsFeature.onTick(16, Date.now(), engine);
    assert.equal(seatsFeature.seatCommand('sit', engine).how, 'seat:v:7:1');
    assert.equal(seated.at(-1).pose, 'sit_chair');
    assert.equal(seatsFeature.seatCommand('nap', engine).how, 'seat:v:7:3');
    assert.equal(seated.at(-1).pose, 'nap_bed');
    seatsFeature.onStreetClear(engine);
  });

  it('refuses kindly on a ladder or moving, and seats nobody', () => {
    for (const [body, line] of [[{ ...STILL, climbing: true, onGround: false }, SIT_LIE_TEXT.ladder], [{ ...STILL, moving: true }, SIT_LIE_TEXT.moving], [{ ...STILL, onGround: false }, SIT_LIE_TEXT.inAir]]) {
      const { engine, seated } = fakeEngine(body);
      const out = seatsFeature.seatCommand('sit', engine);
      assert.deepEqual([out.ok, out.line], [false, line]);
      assert.equal(seated.length, 0);
    }
  });
});
