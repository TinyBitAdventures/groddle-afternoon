/**
 * Sitting, lying down and napping on home furniture (ours: ideas I353, I241). The poses
 * (js/avatar-poses.js, the sit/lie/nap sheets), the verbs and seat lines (js/sit-lie.js), the
 * getting-up paths in game.js, the online pose words (js/realtime-client.js) and the nap's cap.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { POSE_FRAMES, isPoseFrame, solvePose, posedDrawList } from '../public/js/avatar-poses.js?v=4606154a';
import { ANIMS, DEMAND_SHEETS, POSE_SHEETS, POSE_STATES, SHEET_FRAMES, animForState, idleSheetFor, poseSheetFor } from '../public/js/avatar-anims.js?v=6f84ecbc';
import { VECTOR_AVATAR } from '../public/js/avatar-vector-sheets.js?v=79e10294';
import { decodeAnim, encodeAnim } from '../public/js/realtime-client.js?v=bdc5789c';
import { expandRig, mergeIdleRig, mergeIdleArticle, slotAssignments, lookMatrices } from '../public/js/avatar-rig.js?v=c3559f28';
import { CORE_FRAMES, IDLE_FRAMES } from '../public/js/avatar-anims.js?v=6f84ecbc';
import { expandCatalog, resolveLook } from '../public/js/avatar-looks.js?v=7acfdd8b';
import { poseAnchor, sheetLayout } from '../public/js/avatar-compositor.js?v=86ded78d';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=73f8e49c';
import {
  LIE_LENGTH, NAP_DAY_CAP, NAP_EVERY_MS, SEAT_CLASSES, hasSeat, lineYAt, lyingPose, napStep, normalizeNapState, poseFor,
  NO_PILLOW_BEDS, SIT_LIE_TEXT, pillowFor, seatFor, seatLines, seatMoved, seatRun, seatVerbs,
} from '../public/js/sit-lie.js?v=0ef2f910';
import { DECO_SEATS, MAP_SEATS } from '../public/js/deco-seats.js?v=04999961';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => readFileSync(join(root, p), 'utf8');

function defaultPrep() {
  const A = join(root, 'public/assets/avatar/');
  const J = (f) => JSON.parse(readFileSync(A + f, 'utf8'));
  const rig = mergeIdleRig(expandRig(J('base.json')), J('base.idle.json'));
  const catalog = expandCatalog(J('catalog.json'));
  const look = resolveLook(catalog.defaultLook, catalog);
  const articles = new Map();
  for (const [type, a] of Object.entries(look.outfit)) {
    if (a?.name && a.name !== 'none') articles.set(a.name, mergeIdleArticle(J(`articles/${type}/${a.name}.json`), J(`articles/${type}/${a.name}.idle.json`), CORE_FRAMES.length, IDLE_FRAMES.length));
  }
  const shapes = new Map([['base', rig.shapes]]);
  for (const [n, d] of articles) shapes.set(n, d.shapes);
  return { rig, idleReady: true, look: { assign: slotAssignments(look.outfit, {}), articles, matrices: lookMatrices(look), face: look.face || {} }, shapeOf: (s, id) => shapes.get(s)?.[id] };
}

describe('pose sheets (ours: Glitch had no sit or lie pose)', () => {
  it('every pose frame sits in one pose sheet, and the default look ships each sheet at 1x and 3x', () => {
    const listed = POSE_SHEETS.flatMap((s) => SHEET_FRAMES[s]);
    assert.deepEqual([...listed].sort(), Object.keys(POSE_FRAMES).map(Number).sort());
    for (const fn of listed) assert.ok(isPoseFrame(fn), String(fn));
    for (const name of POSE_SHEETS) {
      const def = VECTOR_AVATAR.sheets[name];
      assert.ok(def, name);
      assert.equal(def.cells ?? def.frames?.length ?? SHEET_FRAMES[name].length, SHEET_FRAMES[name].length, name);
      assert.ok(DEMAND_SHEETS.includes(name), `${name} loads on demand`);
    }
  });

  it('each pose state loops in its own sheet; waking from a nap plays once', () => {
    for (const st of POSE_STATES.filter((p) => p !== 'dance')) { // I1332: the walk's sheet (tests/dance-i1332.test.js)
      assert.ok(ANIMS[st]?.length, st);
      assert.equal(idleSheetFor(st), poseSheetFor(st), st);
      assert.ok(animForState(st).loop, st);
      for (const ref of ANIMS[st]) assert.ok(SHEET_FRAMES[poseSheetFor(st)].includes(typeof ref === 'number' ? ref : ref.frame ?? ref[0]), `${st} frame in its sheet`);
    }
    assert.equal(animForState('nap_wake').loop, false);
  });

  it("puts each pose's contact (the seat, or a lier's head end) on the look's standing-feet anchor", () => {
    const prep = defaultPrep();
    const anchor = poseAnchor(prep);
    for (const fn of Object.keys(POSE_FRAMES).map(Number)) {
      const { contact } = solvePose(prep.rig, fn);
      assert.ok(contact.every(Number.isFinite), String(fn));
      const list = posedDrawList(prep.rig, prep.look, fn, anchor);
      assert.ok(list.length > 10, `${fn} draws`);
    }
    // The pose sheets fit their cells: a sitter is shorter than a stander, a lier wider.
    const base = sheetLayout(prep, 'base');
    assert.ok(sheetLayout(prep, 'sit').fh < base.fh);
    assert.ok(sheetLayout(prep, 'lie').fw > base.fw);
  });

  it('pose states travel online as their own anim words (an unknown word would stand them up)', () => {
    for (const st of [...POSE_STATES, 'nap_wake']) assert.equal(decodeAnim(encodeAnim(st)), st, st);
    assert.equal(decodeAnim('sit_throne'), 'stand');
  });
});

describe('verbs on home furniture', () => {
  it('chairs, stools, benches: Sit; sofas: Sit, Lie down; beds: Lie down, Nap, Sit (#1541); armchairs: Sit', () => {
    const verbs = (c) => seatVerbs(c).map((v) => v.label).join(',');
    assert.equal(verbs('furniture_chair'), 'Sit');
    assert.equal(verbs('furniture_stool'), 'Sit');
    assert.equal(verbs('furniture_bench'), 'Sit');
    assert.equal(verbs('furniture_armchair'), 'Sit');
    assert.equal(verbs('furniture_sofa'), 'Sit,Lie down');
    assert.equal(verbs('furniture_loveseat'), 'Sit,Lie down');
    assert.equal(verbs('furniture_bed'), 'Lie down,Nap,Sit');
    assert.equal(poseFor('furniture_bed', 'seat_sit'), 'sit_sofa');
    assert.deepEqual(seatVerbs('furniture_table'), []);
    assert.equal(poseFor('furniture_bed', 'seat_nap'), 'nap_bed');
    assert.equal(poseFor('furniture_chair', 'seat_nap'), null);
  });

  it('every visible style of every seat class has a seat line to use, without a hand-set number', () => {
    const missing = [];
    for (const cls of Object.keys(SEAT_CLASSES)) {
      // #1186: a subway bench brings its own line (row.lines; tests/subway-ride-1186.test.js), no furniture plats.
      if (cls === 'subway_bench') continue;
      // Lane decoseats: a street seat deco brings its own line too (tests/deco-seats-decoseats.test.js).
      if (DECO_SEATS[cls] || Object.values(MAP_SEATS).includes(cls)) continue; // and a map's own (tests/map-seats.test.js)
      const ups = FURNITURE_UPGRADES[cls]?.upgrades || {};
      for (const id of ['', ...Object.keys(ups)]) {
        if (id && ups[id].visible === false) continue;
        const row = { classTsid: cls, upgradeId: id, x: 500, y: 600 };
        for (const v of seatVerbs(cls)) if (!seatFor(row, v.id, { fromX: 400, fromY: 600 })) missing.push(`${cls}:${id}:${v.id}`);
      }
    }
    assert.deepEqual(missing, []);
  });

  it('sits a chair in its middle on its seat line, facing the way the chair faces', () => {
    const row = { classTsid: 'furniture_chair', upgradeId: '', x: 300, y: 600, facingRight: false };
    const at = seatFor(row, 'seat_sit', { x0: 100, fromX: 350, fromY: 600 });
    const [line] = seatLines(row, 100);
    assert.equal(at.x, Math.round((line[0] + line[2]) / 2));
    assert.equal(at.y, Math.round(lineYAt([line], at.x)));
    assert.equal(at.facing, -1);
    assert.equal(at.jumpY, at.y - 1);
  });

  it("takes a chair's seat, not its back, when the back is the wider line (Metal Coffee Chair, style 104)", () => {
    const lines = seatLines({ classTsid: 'furniture_chair', upgradeId: '104', x: 0, y: 0 });
    assert.equal(lines.length, 2);
    const run = seatRun(lines);
    assert.equal(run.length, 1);
    assert.ok(run[0][1] > -50, 'the seat, not the back up at -74');
  });

  it('sits along a sofa where you stand, kept off its ends', () => {
    const row = { classTsid: 'furniture_sofa', upgradeId: '', x: 500, y: 600 };
    const [line] = seatLines(row);
    assert.equal(seatFor(row, 'seat_sit', { fromX: 470 }).x, 470);
    assert.ok(seatFor(row, 'seat_sit', { fromX: 0 }).x > line[0]);
    assert.ok(seatFor(row, 'seat_sit', { fromX: 2000 }).x < line[2]);
  });

  it("puts a lier's head on the bed's pillow whichever side they came from, the feet the way they faced (#1541)", () => {
    const row = { classTsid: 'furniture_bed', upgradeId: '', x: 500, y: 600 };
    // #1541 (Austin's pick B): the feet point the way you were facing; with no facing given, away from where you came from.
    const facingLeft = seatFor(row, 'seat_lie', { fromX: 300, facing: -1 });
    const fromRight = seatFor(row, 'seat_nap', { fromX: 800 });
    // The base bed's pillow is at the art's middle (back): the head goes there.
    for (const at of [facingLeft, fromRight]) {
      assert.equal(at.x, Math.round(pillowFor(row).x));
      assert.equal(at.x, 500);
      assert.equal(at.side, 1);
      assert.equal(at.facing, -1);
      assert.ok(at.standX < at.x, 'getting up by the body, not the head');
    }
    assert.ok(lyingPose(fromRight.pose));
    for (const at of [seatFor(row, 'seat_lie', { fromX: 800, facing: 1 }), seatFor(row, 'seat_lie', { fromX: 300 }), seatFor({ ...row, facingRight: false }, 'seat_lie', { fromX: 300 })]) {
      assert.equal(at.x, 500);
      assert.equal(at.side, -1);
      assert.equal(at.facing, 1);
      assert.ok(at.standX > at.x);
    }
    // #1145: a sofa follows its flip (facingRight) like a bed, whichever side you walked from.
    const sofa = { classTsid: 'furniture_sofa', upgradeId: '', x: 500, y: 600, facingRight: true };
    assert.equal(seatFor(sofa, 'seat_lie', { fromX: 300 }).side, -1);
    assert.equal(seatFor(sofa, 'seat_lie', { fromX: 800 }).side, -1);
    const flippedSofa = { ...sofa, facingRight: false };
    assert.equal(seatFor(flippedSofa, 'seat_lie', { fromX: 300 }).side, 1);
    assert.equal(seatFor(flippedSofa, 'seat_lie', { fromX: 800 }).side, 1);
  });

  it("keeps every visible bed's lier on its seat line, head at the pillow or as near as the feet allow", () => {
    const ups = FURNITURE_UPGRADES.furniture_bed.upgrades;
    for (const id of ['', ...Object.keys(ups).filter((k) => ups[k].visible !== false)]) {
      for (const facingRight of [true, false]) {
        const row = { classTsid: 'furniture_bed', upgradeId: id, x: 500, y: 600, facingRight };
        const run = seatRun(seatLines(row));
        const left = Math.min(...run.map((l) => l[0]));
        const right = Math.max(...run.map((l) => l[2]));
        for (const facing of [-1, 1]) {
          const at = seatFor(row, 'seat_nap', { fromX: 0, facing });
          assert.ok(at.x > left && at.x < right, `${id}: head on the line`);
          assert.equal(at.side, -facing, `${id}: feet the way you faced (#1541)`);
          if (!NO_PILLOW_BEDS.includes(id) && right - left > 200) assert.ok(Math.abs(at.x - pillowFor(row).x) <= 2, `${id}: on the pillow`);
        }
      }
    }
  });

  it('a seat with no lines offers nothing; #1881 Lab sofas 577 (including angled ends) and 406 are sittable', () => {
    assert.equal(hasSeat({ classTsid: 'subway_bench', lines: [] }), false);
    assert.equal(hasSeat({ classTsid: 'furniture_sofa', upgradeId: '' }), true);
    assert.equal(hasSeat({ classTsid: 'furniture_sofa', upgradeId: '406' }), true);
    assert.equal(hasSeat({ classTsid: 'furniture_sofa', upgradeId: '577' }), true);
    const longSofa = { classTsid: 'furniture_sofa', upgradeId: '577', x: 600, y: 620, facingRight: true };
    const leftEnd = seatFor(longSofa, 'seat_sit', { fromX: 340, facing: 1 });
    const mid = seatFor(longSofa, 'seat_sit', { fromX: 600, facing: 1 });
    const rightEnd = seatFor(longSofa, 'seat_sit', { fromX: 860, facing: -1 });
    assert.ok(leftEnd.x < 414 && leftEnd.y > mid.y, 'left angled end sits forward of flat middle');
    assert.equal(mid.y, 620 - 73, 'flat middle cushion height');
    assert.ok(rightEnd.x > 786 && rightEnd.y > mid.y, 'right angled end sits forward of flat middle');
    assert.equal(leftEnd.y, rightEnd.y, 'left and right angled ends are symmetric');
    const lie = seatFor(longSofa, 'seat_lie', { fromX: 600, facing: 1 });
    assert.ok(lie && lie.y === 620 - 73, 'lying down on long sofa lands on the flat middle');
    const octo = seatFor({ classTsid: 'furniture_sofa', upgradeId: '406', x: 400, y: 620, facingRight: true }, 'seat_sit', { fromX: 400, facing: 1 });
    assert.equal(octo.y, 620 - 50, 'Octopus Sofa Base 406 is sittable');
  });

  it('notices the piece moving, flipping, restyling or going', () => {
    const was = { classTsid: 'furniture_sofa', upgradeId: '', x: 10, y: 600, facingRight: true };
    assert.equal(seatMoved(was, { ...was }), false);
    assert.equal(seatMoved(was, { ...was, x: 11 }), true);
    assert.equal(seatMoved(was, { ...was, facingRight: false }), true);
    assert.equal(seatMoved(was, { ...was, upgradeId: '526' }), true);
    assert.equal(seatMoved(was, null), true);
  });
});

describe('the nap', () => {
  it('gives +1 mood every 10 s napping, at most 30 a game day, nothing awake', () => {
    let st = normalizeNapState(null);
    let got = 0;
    for (let i = 0; i < 400; i += 1) {
      const r = napStep(st, { day: 'd1', dtMs: 1000, napping: true });
      st = r.state;
      got += r.mood;
    }
    assert.equal(got, NAP_DAY_CAP);
    const awake = napStep(normalizeNapState(null), { day: 'd1', dtMs: NAP_EVERY_MS * 3, napping: false });
    assert.equal(awake.mood, 0);
    const nextDay = napStep(st, { day: 'd2', dtMs: NAP_EVERY_MS, napping: true });
    assert.equal(nextDay.mood, 1);
    assert.equal(normalizeNapState({ day: 'd1', got: 99 }).got, NAP_DAY_CAP);
  });
});

describe('getting up (game.js)', () => {
  const game = src('public/game.js');
  it('a jump hops straight out from just over the seat line', () => {
    assert.match(game, /if \(seat\.active\) \{\s*if \(jumpRequested\) \{\s*standFromSeat\('jump'\);/);
    assert.match(game, /if \(how === 'jump'\) \{\s*player\.x = seat\.standX;\s*player\.y = seat\.jumpY;/);
  });
  it('walking keys, a click walk, travel and a door stand you up', () => {
    assert.match(game, /else if \(left \|\| right \|\| up \|\| down \|\| avatarWalk(?:\s*\|\|\s*features\.query\('followActive', engine\) === true)?\) standFromSeat\('walk'\);/);
    assert.match(game, /if \(seat\.active\) standFromSeat\('walk'\);/);
    assert.match(game, /if \(!keepWindows\) standFromSeat\('travel'\);/);
  });
  it('asks the features before a glow, in reach and under the pointer', () => {
    assert.match(game, /inReach: inGlowReach\(hoverTarget\) \}\) && !glowHeld\(target\);/);
    assert.match(game, /\.filter\(\(t\) => rimParts\(t\)\.length > 0 && !glowHeld\(t\)\);/);
    assert.match(game, /function glowHeld\(target\) \{\s*return features\.held\('glowHeld', target, engine\);/);
  });
  it('physics waits while seated, and the pose sheets load like the idles', () => {
    assert.match(game, /\} else if \(seat\.active\) \{\s*holdSeated\(dt\);/);
    assert.match(game, /!DEMAND_SHEETS\.includes\(name\)/);
  });
});

describe('the seats feature (features/seats-feature.js)', async () => {
  const { seatsFeature } = await import('../public/js/features/seats-feature.js?v=005d1776');
  const index = src('public/js/features/index.js');

  function fakeEngine() {
    class Node { constructor() { this.children = []; this.destroyed = false; } addChild(c) { this.children.push(c); return c; } destroy() { this.destroyed = true; } }
    class Graphics extends Node { rect() { return this; } fill() { return this; } }
    const handlers = new Map();
    const sent = [];
    let seat = null;
    const stood = [];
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
      player: { x: 380, y: 600 },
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
      seatPlayer: (at) => { seat = { ...at, active: true }; seatsFeature.seatChanged(seat, engine); return true; },
      standPlayer: (how) => { if (!seat) return false; seat = null; stood.push(how); seatsFeature.seatChanged({ active: false, how }, engine); return true; },
      playerSeat: () => seat,
    };
    return { engine, sent, stood, handlers };
  }

  const bed = { id: 3, classTsid: 'furniture_bed', upgradeId: '', x: 400, y: 600, facingRight: true };
  const sofa = { id: 4, classTsid: 'furniture_sofa', upgradeId: '', x: 700, y: 600 };

  it('is registered once', () => {
    assert.equal(index.split('seats-feature.js').length, 2);
  });

  it("puts the verbs on a visited room's seat pieces, seats you, and tells the street once", () => {
    const { engine, sent } = fakeEngine();
    seatsFeature.restore(null);
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 100, pieces: [{ item: bed }, { item: sofa }, { item: { id: 5, classTsid: 'furniture_table', x: 900, y: 600 } }] } }, engine);
    seatsFeature.onTick(16, Date.now(), engine);
    assert.deepEqual(engine.registered.map((t) => t.state.itemClass), ['furniture_bed', 'furniture_sofa']);
    const bedTarget = engine.registered[0];
    assert.deepEqual(seatsFeature.verbsFor(bedTarget, engine).map((v) => v.id), ['seat_lie', 'seat_nap', 'seat_sit']);
    assert.equal(seatsFeature.runVerb(bedTarget, 'seat_nap', engine), true);
    const s = engine.playerSeat();
    assert.equal(s.pose, 'nap_bed');
    assert.equal(s.id, 'v:7:3');
    // #1541: walked up from the left (no facing set), the feet point on to the right: the head end is left.
    assert.deepEqual(sent, [['seat', { f: 'v:7:3', pose: 'nap_bed', side: -1 }]]);
    seatsFeature.onTick(16, Date.now(), engine);
    assert.equal(sent.length, 1, 'not sent again');
    assert.equal(seatsFeature.verbsFor(bedTarget, engine)[0].id, 'seat_stand');
    seatsFeature.runVerb(bedTarget, 'seat_stand', engine);
    assert.deepEqual(sent[1], ['seat', { pose: '' }]);
    seatsFeature.onStreetClear(engine);
  });

  it('I918: /lie with nothing to lie on lies you on the ground, tells the street, turns you round, and a jump gets you up', () => {
    const { engine, sent, stood } = fakeEngine();
    Object.assign(engine, { streetTsid: 'GOPEN', seatBody: () => ({ onGround: true }), platforms: [{ x1: 0, y1: 600, x2: 900, y2: 600, pcPerm: -1 }], barriers: [] });
    seatsFeature.restore(null);
    const told = [];
    engine.toast = (t) => told.push(t);
    assert.deepEqual(seatsFeature.seatCommand('lie', engine), { ok: true, how: 'ground', line: '' });
    const s = engine.playerSeat();
    assert.deepEqual([s.id, s.pose, s.standX, s.standY], ['ground', 'lie_sofa', 380, 600]);
    assert.deepEqual(sent, [['seat', { f: 'ground', pose: 'lie_sofa', side: s.side }]]);
    assert.deepEqual(told, ['Jump or walk off to get up. Type /lie again to turn round.']);
    assert.deepEqual(seatsFeature.seatCommand('lie', engine), { ok: true, how: 'turn', line: '' });
    assert.equal(sent.at(-1)[1].side, -s.side);
    assert.equal(told.length, 1, 'told once');
    // Nobody on the ground rests: the hour's energy loss goes on (features/energy-decay-feature.js).
    assert.equal(engine.data.napEnergy, undefined);
    assert.deepEqual(seatsFeature.seatCommand('stand', engine), { ok: true, how: 'stand', line: '' });
    assert.deepEqual(stood, ['walk']);
    // A ledge, and a Rook's knock down: the line says why, and nothing moves.
    engine.platforms = [{ x1: 340, y1: 600, x2: 420, y2: 600, pcPerm: -1 }];
    assert.deepEqual(seatsFeature.seatCommand('lie', engine), { ok: false, how: 'refused', line: SIT_LIE_TEXT.noGroundRoom });
    const query = engine.query;
    engine.query = (name) => (name === 'avatarHeld' ? true : query(name));
    for (const verb of ['sit', 'lie', 'stand']) assert.deepEqual(seatsFeature.seatCommand(verb, engine), { ok: false, how: 'refused', line: SIT_LIE_TEXT.busy });
    assert.equal(engine.playerSeat(), null);
    seatsFeature.onStreetClear(engine);
  });

  it('stands the sitter up first when the piece moves or goes', () => {
    const { engine, stood } = fakeEngine();
    const pieces = [{ item: { ...sofa } }];
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces } }, engine);
    seatsFeature.onTick(16, Date.now(), engine);
    seatsFeature.runVerb(engine.registered[0], 'seat_lie', engine);
    assert.equal(engine.playerSeat().pose, 'lie_sofa');
    seatsFeature.onTick(16, Date.now(), engine);
    assert.deepEqual(stood, []);
    pieces[0].item.x += 40;
    seatsFeature.onTick(16, Date.now(), engine);
    assert.deepEqual(stood, ['moved']);
    seatsFeature.onStreetClear(engine);
  });

  it('holds back every seat\'s glow while you sit, lie or nap, and gives it back when you get up (Austin 2026-12-09)', () => {
    const { engine } = fakeEngine();
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces: [{ item: bed }, { item: sofa }] } }, engine);
    seatsFeature.onTick(16, Date.now(), engine);
    const [bedTarget, sofaTarget] = engine.registered;
    const other = { classId: 'npc_piggy' };
    assert.equal(seatsFeature.glowHeld(bedTarget, engine), false, 'standing: seats glow');
    seatsFeature.runVerb(bedTarget, 'seat_lie', engine);
    assert.equal(seatsFeature.glowHeld(bedTarget, engine), true, 'not the piece you are on');
    assert.equal(seatsFeature.glowHeld(sofaTarget, engine), true, 'nor a seat nearby');
    assert.equal(seatsFeature.glowHeld(other, engine), false, 'anything else glows as ever');
    engine.standPlayer('walk');
    assert.equal(seatsFeature.glowHeld(sofaTarget, engine), false, 'up again: the glow is back');
    seatsFeature.onStreetClear(engine);
  });

  it('naps mood in, capped, only while napping', () => {
    const { engine } = fakeEngine();
    seatsFeature.restore(null);
    seatsFeature.homeStorageVisit({ owner: 7, name: 'Host', room: 'interior', floor: 0, spots: { roomX: 0, pieces: [{ item: bed }] } }, engine);
    seatsFeature.onTick(16, Date.now(), engine);
    seatsFeature.runVerb(engine.registered[0], 'seat_lie', engine);
    const now = Date.now();
    for (let i = 0; i < 30; i += 1) seatsFeature.onTick(1000, now, engine);
    assert.equal(engine.pc.mood, 10, 'lying is no nap');
    seatsFeature.runVerb(engine.registered[0], 'seat_nap', engine);
    for (let i = 0; i < 1000; i += 1) seatsFeature.onTick(1000, now, engine);
    assert.equal(engine.pc.mood, 10 + NAP_DAY_CAP);
    assert.deepEqual(seatsFeature.save().nap.got, NAP_DAY_CAP);
    seatsFeature.onStreetClear(engine);
    seatsFeature.restore(null);
  });

  it("shows other players' seats from the server's seated and seats", () => {
    const { engine, handlers } = fakeEngine();
    seatsFeature.onTick(16, Date.now(), engine);
    handlers.get('msg:seats')({ t: 'seats', seats: [{ id: 9, f: 'h:2', pose: 'sit_sofa', side: 1 }] });
    handlers.get('msg:seated')({ t: 'seated', id: 11, seat: { f: 'h:3', pose: 'nap_bed', side: -1 } });
    assert.equal(engine.data.remoteSeats, '9:sit_sofa:h:2,11:nap_bed:h:3');
    handlers.get('msg:seated')({ t: 'seated', id: 9, seat: null });
    assert.equal(engine.data.remoteSeats, '11:nap_bed:h:3');
  });
});
