/**
 * Report #774 (iPhone 402x812): "machines cannot be placed in the backyard of the house, but can be placed on
 * the home street. Is that intentional?" Placing a Fuelmaker at room x -150 (the back yard) said "This
 * Fuelmaker cannot be placed here.": the house's span stopped at its inner walls (js/home-machines.js
 * roomSpan) and the site checked the same (src/HomeMachines.php span).
 *
 * Glitch allowed it: the house was a house-right location whose left edge is minus the yard's width
 * (locations/inc_homes.js homes_rebuild_rooms 520-526), and the stand's only edge rule is 70 px from each end
 * of the location (machine_stand.js canDrop 786). Austin 2026-11-28: allow machines in the back yard, as
 * Glitch, end to end; Glitch's 70 px at the yard's far end; garden plots and yard fixtures not overlapped
 * (Glitch had no rule there, so ours, as a cultivation keeps clear of the way in and of other things); the way
 * into the house kept clear.
 *
 * Run: GRODDLE_SITE_DIR=<site> GRODDLE_SERVER_DIR=<server> node --test tests/report774-yard-machines.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

import * as HM from '../public/js/home-machines.js?v=e219c540';
import { BACK_YARD_OPENING, createBackYardState, cultivate, nudgeCultivation, placementCheck } from '../public/js/home-cultivation.js?v=731b0d05';
import { ASSEMBLY_SKILL } from '../public/js/machines.js?v=ad21af71';
import { MACHINE_ART_SHEETS } from '../public/js/machine-art-sheets.js?v=3d207dc3';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=c84c8710';
import { BACK_YARD_GROUND_Y, homesFeature } from '../public/js/features/homes-feature.js?v=bc2fc103';
import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { HAS_SERVER, HAS_SITE, SITE_DIR, serverPath } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const gsjs = join(root, '..', 'glitch-GameServerJS');
const line = (file, n) => readFileSync(file, 'utf8').split('\n')[n - 1];
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
const rich = { level: 60, imagination: 1e9 };

describe('#774: Glitch\'s back yard was part of the house\'s location', () => {
  it('the house began at minus the yard\'s width, and the stand kept only 70 px from each end', () => {
    assert.match(line(join(gsjs, 'locations/inc_homes.js'), 520), /if \(cfg\.layout == 'house-right'\)\{/);
    assert.match(line(join(gsjs, 'locations/inc_homes.js'), 525), /new_dims\.l = 0 - this\.home_get_yard_size\(\);/);
    assert.match(line(join(gsjs, 'items/machine_stand.js'), 786), /if \(pc\.x <= pc\.location\.geo\.l\+70 \|\| pc\.x >= pc\.location\.geo\.r-70\)\{/);
    assert.equal(HM.MACHINE_EDGE, 70);
  });
});

describe('#774: the ground floor\'s span takes in its back yard', () => {
  const house = HM.roomSpan('house', { wallSegments: 7 }, {});
  it('from the yard\'s far end to the room\'s right wall, the yard and the room each a stretch', () => {
    assert.deepEqual(house, { lo: -750, hi: 7 * 150 - 76, parts: [{ lo: -750, hi: -75 }, { lo: 76, hi: 7 * 150 - 76 }] });
    assert.equal(HM.roomSpan('house', { wallSegments: 7 }, { yardLeft: 3 }).lo, -1200, 'a grown yard');
    assert.deepEqual(HM.roomSpan('house:1', { wallSegments: 7 }, {}), { lo: 76, hi: 7 * 150 - 76 }, 'an upper floor has no yard');
    assert.equal(HM.YARD_WAY_IN, -BACK_YARD_OPENING / 2, 'the yard ends where a cultivation keeps clear of the way in');
  });
  it('the report\'s spot (room x -150) takes a machine', () => {
    assert.equal(HM.placeCheck({ machines: [], rx: -150, span: house, classTsid: 'fuelmaker' }).ok, true);
  });
  it('70 px from the yard\'s far end, as Glitch', () => {
    assert.equal(HM.placeCheck({ machines: [], rx: -680, span: house, classTsid: 'fuelmaker' }).why, 'edge');
    assert.equal(HM.placeCheck({ machines: [], rx: -680, span: house, classTsid: 'fuelmaker' }).msg, 'This Fuelmaker cannot be placed here.');
    assert.equal(HM.placeCheck({ machines: [], rx: -679, span: house, classTsid: 'fuelmaker' }).ok, true);
  });
  it('the way into the house stays clear: 70 px from the yard\'s end there, as from the room\'s wall', () => {
    assert.equal(HM.placeCheck({ machines: [], rx: -146, span: house, classTsid: 'fuelmaker' }).ok, true);
    for (const rx of [-145, -29, 0, 56, 146]) {
      const c = HM.placeCheck({ machines: [], rx, span: house, classTsid: 'fuelmaker' });
      assert.deepEqual([c.why, c.msg], ['door', 'Keep the way into your house clear.'], String(rx));
    }
    assert.equal(HM.placeCheck({ machines: [], rx: 147, span: house, classTsid: 'fuelmaker' }).ok, true, 'indoors as before');
    assert.equal(HM.placeCheck({ machines: [], rx: 904, span: house, classTsid: 'fuelmaker' }).why, 'edge', 'the front door\'s wall as before');
  });
  it('the 200 px counts the yard and the room alike (one location: findCloseStack)', () => {
    assert.equal(HM.placeCheck({ machines: [{ rx: 160 }], rx: -150, span: house, classTsid: 'fuelmaker', from: { rx: -150, dy: 0 } }).ok, true, '310 px');
    assert.equal(HM.placeCheck({ machines: [{ rx: 50 }], rx: -146, span: house, classTsid: 'fuelmaker', from: { rx: -146, dy: 0 } }).why, 'near', '196 px');
  });
  it('never on a garden plot or other cultivation (ours)', () => {
    const blocks = [{ x1: -560, x2: -440, label: 'Patch' }];
    const c = HM.placeCheck({ machines: [], rx: -400, span: house, classTsid: 'woodworker', blocks });
    assert.deepEqual([c.ok, c.why, c.msg], [false, 'overlap', 'Keep it clear of your Patch.']);
    assert.equal(HM.placeCheck({ machines: [], rx: -360, span: house, classTsid: 'woodworker', blocks }).ok, true);
  });
  it('the widest machine fits in MACHINE_HALF either side', () => {
    for (const [cls, s] of Object.entries(MACHINE_ART_SHEETS)) assert.ok(Math.max(s.ax, s.fw - s.ax) <= HM.MACHINE_HALF, cls);
  });
  it('a yard machine stands on the yard\'s ground, the room\'s on the floor', () => {
    assert.equal(HM.YARD_GROUND_Y, BACK_YARD_GROUND_Y);
    assert.deepEqual([HM.machineGroundY('house', -150), HM.machineGroundY('house', 300), HM.machineGroundY('house:1', -150)], [BACK_YARD_GROUND_Y, HM.ROOM_GROUND_Y, HM.ROOM_GROUND_Y]);
  });
  it('a slide goes into the nearer stretch, never onto the way in, nor onto a cultivation', () => {
    assert.deepEqual(HM.moveCheck({ rx: -300, span: house, place: 'house' }), { ok: true, rx: -300 });
    assert.deepEqual(HM.moveCheck({ rx: -50, span: house, place: 'house' }), { ok: true, rx: -75 });
    assert.deepEqual(HM.moveCheck({ rx: 30, span: house, place: 'house' }), { ok: true, rx: 76 });
    assert.deepEqual(HM.moveCheck({ rx: -9000, span: house, place: 'house' }), { ok: true, rx: -750 });
    assert.equal(HM.moveCheck({ rx: -400, span: house, place: 'house', blocks: [{ x1: -560, x2: -440, label: 'Patch' }] }).why, 'overlap');
  });
});

describe('#774: a cultivation in the back yard keeps clear of a machine there (ours)', () => {
  it('cultivating and nudging are refused over a machine, in the yard only', () => {
    const back = createBackYardState({ yardLeft: 2 });
    const machines = [{ rx: -400, half: HM.MACHINE_HALF, label: 'Fuelmaker' }];
    const c = placementCheck(back, 'proto_patch', -420, null, { machines });
    assert.deepEqual([c.ok, c.reason, c.msg], [false, 'machine', 'Keep it clear of your Fuelmaker.']);
    assert.equal(cultivate(back, rich, 'proto_patch', -420, { machines, rng: () => 0 }).ok, false);
    const put = cultivate(back, rich, 'proto_patch', -800, { machines, rng: () => 0 });
    assert.equal(put.ok, true);
    assert.equal(nudgeCultivation(back, put.item.id, -430, ['nudgery_1'], { machines }).reason, 'machine');
    assert.equal(nudgeCultivation(back, put.item.id, -830, ['nudgery_1'], { machines }).ok, true);
  });
});

/** A fake ground floor with a 750 px back yard (homes-feature _state). */
function fakeGround(backCult) {
  return () => ({ scene: { room: 'interior', houseFloor: 0, tower: null, background: { houseX: 750 } }, decor: { wallSegments: 7 }, cult: null, backCult });
}

describe('#774 solo: set down, drawn and kept in the back yard', () => {
  const saved = {};
  const toasts = [];
  let engine;
  let s;
  const realState = homesFeature._state;
  const back = createBackYardState({});

  before(() => {
    for (const k of ['document', 'groddleHomeMachines', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.PIXI = fakePixi;
    cultivate(back, rich, 'proto_patch', -520, { rng: () => 0 });
    homesFeature._state = fakeGround(back);
    engine = {
      mode: 'solo', started: true, PIXI: { Sprite: Display, Graphics: Display }, entityLayer: new Display(), streetTsid: 'RH_HOME_INT', platforms: [],
      inv: { woodworker: 1, fuelmaker: 1, metalmaker: 1 }, learnedSkills: [ASSEMBLY_SKILL], player: { x: 0, y: BACK_YARD_GROUND_Y }, query: () => null, param: () => null, transientInstance: () => false,
      homeContext: () => ({ inHome: true, owned: true }), setData() {}, toast: (t) => toasts.push(t), save() {}, refreshPack() {}, pushActivity() {}, register: (t) => t, unregister() {},
    };
    homeMachinesFeature._reset();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    s = globalThis.groddleHomeMachines;
  });

  after(() => {
    homesFeature._state = realState;
    homeMachinesFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('the report: a Fuelmaker at room x -150 goes down, on the yard\'s ground', () => {
    assert.equal(s.state().where?.place, 'house');
    assert.equal(s.placeAt('fuelmaker', -150), true, toasts.at(-1));
    const m = s.state().machines.find((x) => x.classTsid === 'fuelmaker');
    assert.deepEqual([m.place, m.rx], ['house', -150]);
    assert.deepEqual([s.drawnX(m.id), s.drawnY(m.id)], [600, BACK_YARD_GROUND_Y]);
  });
  it('not on the Patch, nor on the way in', () => {
    assert.equal(s.placeAt('woodworker', -500), undefined);
    assert.equal(toasts.at(-1), 'Keep it clear of your Patch.');
    assert.equal(s.placeAt('woodworker', 20), undefined);
    assert.equal(toasts.at(-1), 'Keep the way into your house clear.');
  });
  it('a cultivation in the yard sees it (homeYardMachines)', () => {
    assert.deepEqual(homeMachinesFeature.homeYardMachines(engine), [{ rx: -150, half: HM.MACHINE_HALF, label: 'Fuelmaker' }]);
  });
  it('slid from the yard into the room, it stands on the floor', () => {
    const id = s.state().machines[0].id;
    assert.equal(s.move(id, 400), true);
    assert.deepEqual([s.state().machines[0].rx, s.drawnY(id)], [400, HM.ROOM_GROUND_Y]);
    assert.equal(s.move(id, -150), true);
    assert.equal(s.drawnY(id), BACK_YARD_GROUND_Y);
  });
  it('a yard grown smaller: a machine past its far end is kept, and drawn at that end', () => {
    const row = s.slice.machines[0];
    row.rx = -1400;
    s.reload(s.slice);
    homeMachinesFeature.onTick(16, Date.now() + 1000, engine);
    const m = s.state().machines[0];
    assert.equal(m.rx, -1400, 'its own place is kept (the yard may grow back)');
    assert.equal(s.drawnX(m.id), 750 - 750 + HM.MACHINE_EDGE, 'drawn at the far end, in reach');
    assert.equal(s.act(0, 'machine_pickup'), true, 'and it can still be picked up');
    assert.equal(s.state().machines.length, 0);
    assert.equal(engine.inv.fuelmaker, 1);
  });
});

describe('#774: the site\'s span takes in the back yard (src/HomeMachines.php)', () => {
  const php = (code) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["HomePool", "HomeKinds", "HomeMachines"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeMachines as H; $R = H::rules(); ${code}`]).toString());
  const save = (yard) => `$s = json_decode('${JSON.stringify({ systems: { features: { homes: { decor: { wallSegments: 7 }, ...(yard ? { backYard: yard } : {}) } } } })}');`;
  it('the ground floor from the yard\'s far end, its stretches the yard and the room', { skip: skipSite }, () => {
    assert.deepEqual(php(`${save(null)} echo json_encode(H::span($R, "house", $s));`), [-750, 974, [[-750, -75], [76, 974]]]);
    assert.deepEqual(php(`${save({ yardLeft: 3 })} echo json_encode(H::span($R, "house", $s));`)[0], -1200);
    assert.deepEqual(php(`${save({ yardLeft: 99 })} echo json_encode(H::span($R, "house", $s));`)[0], -3000, 'held to the most (20 segments)');
    assert.deepEqual(php(`${save({ yardLeft: 'x' })} echo json_encode(H::span($R, "house", $s));`)[0], -750);
  });
  it('places as the game does: the report\'s spot, the far end, the way in', { skip: skipSite }, () => {
    const why = (rx) => php(`${save(null)} echo json_encode(H::placeWhy($R, [], "fuelmaker", ${rx}, H::span($R, "house", $s)));`);
    assert.deepEqual([-150, -680, -679, -146, -145, 0, 146, 147, 904].map(why), [null, 'edge', null, null, 'door', 'door', 'door', null, 'edge']);
    assert.equal(php('echo json_encode(H::TEXT_DOOR);'), HM.HOME_MACHINE_TEXT.placeWayIn);
    assert.match(readFileSync(join(SITE_DIR, 'src/HomeMachines.php'), 'utf8'), /'door' => self::TEXT_DOOR,/);
  });
  it('a slide on the ground floor lands in the yard or the room, never on the way in', { skip: skipSite }, () => {
    const why = (rx) => php(`${save(null)} echo json_encode(H::moveWhy(H::span($R, "house", $s), ${rx}));`);
    assert.deepEqual([-750, -300, -75, -74, 0, 75, 76, 974, 975].map(why), [null, null, null, 'here', 'here', 'here', null, null, 'here']);
  });
  it('the data says where the yard ends (tools/build-home-machines.mjs)', { skip: skipSite }, () => {
    const rooms = JSON.parse(readFileSync(join(SITE_DIR, 'data/home-machines.json'), 'utf8')).rooms;
    assert.deepEqual([rooms.yardStart, rooms.yardMax, rooms.yardWayIn], [5, 20, HM.YARD_WAY_IN]);
  });
});

describe('#774: the realtime server reads where you stand against the line the game sends', () => {
  it('the game sends the line under your feet (the yard\'s ground in the yard), the server subtracts it', { skip: HAS_SERVER ? false : 'no groddle-afternoon-server checkout' }, () => {
    const feat = readFileSync(join(root, 'public/js/features/home-machines-feature.js'), 'utf8');
    assert.match(feat, /const line = groundAt\(feet\);/);
    assert.match(feat, /\{ ox: home\.x0, oy: line \}/);
    const go = readFileSync(serverPath('home_machines.go'), 'utf8');
    assert.match(go, /return &machineFrom\{Rx: int\(math\.Round\(px - \*ox\)\), Dy: int\(math\.Round\(py - \*oy\)\)\}/);
  });
});
