/**
 * Report #781 (reopened): a placed machine folded down to its stand, picked up, could never stand on the
 * floor again. The pack Machine Stand had no Place, Drop left a plain floor stack (only "pick up"),
 * Decoration Mode refused it, and the pack menu offered only supply's "Assemble a <machine>" (built in
 * the bag).
 *
 * Glitch (glitch-GameServerJS, CC0), items/machine_stand.js:
 * - place (507-650, machine_part_base): ok_states in_location and in_pack, is_default; for the stand
 *   ("Place on the ground for assembly.", get_tooltip 519-522) it needs Engineering (563-566) and
 *   canDrop (770-794: not within 200 px of a stand or machine, nor 70 px of an end), then takeable_drop:
 *   the real folded stand on the ground;
 * - drop (301-314): conditions {state: null}, so the pack stand has no Drop;
 * - assemble (652-740, is_default, on the ground): stands it up, where parts go on.
 * Here a stand goes down where a machine may stand in your own home (never a machine room, where its
 * Assemble and Pick up are refused), as the owner's row: online the site keeps it and takes it from the
 * owner's ledger; only the owner or a key-holder stands it up or picks it up.
 *
 * Run: node --test tests/report781-stand-place.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=437f0451';
import { createQuestState } from '../public/js/quests.js?v=059b8f90';
import { acceptOffer, routeQuestEvent } from '../public/js/quest-offers.js?v=438a1411';
import { supplyFeature } from '../public/js/features/supply-feature.js?v=0d7b5aff';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=e379c477';
import { homesFeature } from '../public/js/features/homes-feature.js?v=dd398c33';
import { createFeatureHost } from '../public/js/feature-host.js?v=658580e9';
import { HOME_MACHINE_TEXT, MACHINE_ROOM_PLACES, isPlaceableClass, normalizeMachine, placeCheck, placedMachineVerbs } from '../public/js/home-machines.js?v=51d2de2e';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { createToolConditionState } from '../public/js/tools.js?v=b7d8e78e';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const PIT = 'engineering_assemble_machine';
const STAND = 'machine_stand';

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(join(import.meta.dirname, '..', 'public', 'assets', 'content'));
});

const fakeDocument = () => ({ baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null });

describe('#781 reopened: solo, in the house', () => {
  const saved = {};
  const realState = homesFeature._state;
  let engine;
  let s;
  before(() => {
    for (const k of ['document', 'groddleHomeMachines', 'PIXI', 'window']) saved[k] = globalThis[k];
    globalThis.document = fakeDocument();
    globalThis.PIXI = fakePixi;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    homesFeature._state = () => ({ scene: { room: 'interior', houseFloor: 0, tower: null, background: { houseX: 0 } }, decor: { wallSegments: 11 }, cult: null });
    const qs = createQuestState();
    assert.equal(acceptOffer(qs, PIT, { inv: {}, now: Date.now() }).ok, true);
    const layer = new Display();
    layer.toLocal = (p) => ({ x: p.x, y: p.y });
    engine = {
      mode: 'solo', started: true, PIXI: { Sprite: Display, Graphics: Display, Point: class { constructor(x, y) { this.x = x; this.y = y; } } },
      entityLayer: layer, camera: { w: 960 }, streetTsid: 'RH_HOME_INT', platforms: [],
      inv: {}, toolState: createToolConditionState(), questState: qs,
      pc: { energy: 500, level: 20, imaginationUpgrades: [] },
      learnedSkills: ['engineering_1'], player: { x: 0, y: 570 },
      query: (hook, ...args) => (typeof supplyFeature[hook] === 'function' ? supplyFeature[hook](...args) : null),
      param: () => null, transientInstance: () => false, acting: () => false,
      homeContext: () => ({ inHome: true, owned: true }), setData() {}, toast() {}, save() {}, refreshPack() {}, pushActivity() {}, updateHud() {}, playSound() {},
      register: (t) => t, unregister() {},
      achievement(counter, amount = 1) { routeQuestEvent(qs, counter, amount, { managedOnly: true, inv: engine.inv }); },
    };
    supplyFeature._reset();
    supplyFeature.init(engine);
    homeMachinesFeature._reset();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    s = globalThis.groddleHomeMachines;
  });
  after(() => {
    homesFeature._state = realState;
    homeMachinesFeature._reset();
    supplyFeature._reset();
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  });

  it('the player\'s steps: a placed Blockmaker apart, the stand folded (Assemble first, Glitch\'s default), then Pick up', () => {
    addItem(engine.inv, 'blockmaker', 1);
    assert.equal(s.placeAt('blockmaker', 500), true);
    for (let i = 0; i < 3; i++) { s.act(0, 'machine_disassemble'); s.act(0, 'machine_part_pickup'); }
    assert.deepEqual(s.act(0), ['machine_disassemble', 'machine_add_component']);
    s.act(0, 'machine_disassemble');
    assert.deepEqual(s.act(0), ['machine_stand_assemble', 'machine_part_pickup'], 'folded: Assemble (is_default) before Pick up');
    s.act(0, 'machine_part_pickup');
    assert.equal(countItem(engine.inv, STAND), 1);
    assert.equal(s.state().machines.length, 0);
  });

  it('the pack stand has Place (machine_stand.js place, in_pack, is_default): the first row, before supply\'s Assemble a <machine>', () => {
    const rows = homeMachinesFeature.packVerbs(STAND, engine);
    assert.deepEqual(rows.map((v) => [v.id, v.label, v.enabled, v.tooltip, v.first]), [['machine_place', 'Place', true, 'Place on the ground for assembly.', true]]);
    for (const c of ['metalmaker_mechanism', 'metalmaker_tooler', 'blockmaker_engine']) addItem(engine.inv, c, 1);
    const host = createFeatureHost([supplyFeature, homeMachinesFeature]);
    const ids = host.packVerbs(STAND, engine).map((v) => v.id);
    assert.ok(ids.some((id) => id.startsWith('assemble:')), `supply's bag rows are still there: ${ids}`);
    assert.equal(ids[0], 'machine_place', `Place first: ${ids}`);
    assert.equal(homeMachinesFeature.packOwnDrop(STAND), true, 'no Drop row (machine_stand.js drop 301-314: state null)');
    assert.equal(homeMachinesFeature.packOwnDrop('blockmaker'), null, 'a machine keeps its Drop (which places it)');
  });

  it('without Engineering Place is greyed with the source\'s words, and refused', () => {
    engine.learnedSkills = [];
    const [row] = homeMachinesFeature.packVerbs(STAND, engine);
    assert.deepEqual([row.enabled, row.reason], [false, HOME_MACHINE_TEXT.engineering]);
    assert.ok(!s.placeAt(STAND, 500));
    assert.equal(countItem(engine.inv, STAND), 1);
    engine.learnedSkills = ['engineering_1'];
  });

  it('Place sets the real stand down folded where canDrop allows, Assemble first; Assemble stands it up', () => {
    const check = placeCheck({ machines: [], rx: 500, classTsid: STAND });
    assert.equal(check.ok, true, `placeCheck: ${check.msg}`);
    assert.equal(isPlaceableClass(STAND), true);
    assert.equal(placeCheck({ machines: [], rx: 500, classTsid: 'still' }).ok, false);
    assert.equal(homeMachinesFeature.runPackVerb(STAND, 'machine_place', engine), true);
    assert.equal(countItem(engine.inv, STAND), 0, 'out of the pack');
    const m = s.state().machines[0];
    assert.deepEqual([m.classTsid, m.step, m.fuel, m.rx], [STAND, 0, 0, 500]);
    assert.deepEqual(s.act(0), ['machine_stand_assemble', 'machine_part_pickup']);
    assert.equal(s.act(0, 'machine_stand_assemble'), true);
    assert.equal(s.state().machines[0].step, 1, 'standing');
    assert.deepEqual(s.act(0), ['machine_disassemble', 'machine_add_component']);
    const slice = homeMachinesFeature.save();
    assert.equal(slice.machines[0].classTsid, STAND);
    assert.equal(normalizeMachine(slice.machines[0]).step, 1);
  });

  it('another stand within 200 px is refused with canDrop\'s words; further off, Drop (or a Decoration Mode drag) is a placed stand, never a floor stack', () => {
    addItem(engine.inv, STAND, 1);
    assert.ok(!s.placeAt(STAND, 600), "100 px from the first");
    assert.equal(countItem(engine.inv, STAND), 1);
    engine.player.x = 900;
    const res = homeMachinesFeature.packDrop(STAND, { x: 900, y: 570 }, engine);
    assert.deepEqual(res, { ok: true, classTsid: STAND, count: 1, own: true });
    assert.equal(countItem(engine.inv, STAND), 0);
    assert.deepEqual(s.state().machines.map((m) => [m.classTsid, m.step, m.rx]), [[STAND, 1, 500], [STAND, 0, 900]]);
  });

  it('only at home: in a Community Machine Room Place is greyed and refused, and Drop leaves no stack', () => {
    addItem(engine.inv, STAND, 1);
    const roomTsid = Object.keys(MACHINE_ROOM_PLACES)[0];
    engine.streetTsid = roomTsid;
    homeMachinesFeature.onTick(16, Date.now(), engine);
    const [row] = homeMachinesFeature.packVerbs(STAND, engine);
    assert.deepEqual([row.enabled, row.reason], [false, HOME_MACHINE_TEXT.standHome]);
    assert.equal(homeMachinesFeature.packDrop(STAND, { x: 0, y: 570 }, engine).ok, false);
    assert.equal(countItem(engine.inv, STAND), 1);
    engine.streetTsid = 'RH_HOME_INT';
    homeMachinesFeature.onTick(16, Date.now(), engine);
  });
});

describe('#781 reopened: a visitor gets no verbs on a placed stand (house lock)', () => {
  it('folded or standing, nothing without mayTake', () => {
    for (const step of [0, 1]) {
      const m = normalizeMachine({ id: 'hm-00000000000000c1', classTsid: STAND, place: 'house', rx: 300, step });
      assert.deepEqual(placedMachineVerbs(m, { mayTake: false, learned: ['engineering_1'], energy: 500 }), []);
      assert.ok(placedMachineVerbs(m, { mayTake: true, learned: ['engineering_1'], energy: 500 }).length > 0);
    }
  });
});

describe('#781 reopened: online, the site keeps the stand and takes it from the ledger', () => {
  const saved = {};
  const realState = homesFeature._state;
  const OWNER = 5;
  const ID = 'hm-00000000000000e7';
  let engine;
  let handlers;
  let sent;
  const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));
  const applied = new Set();

  before(() => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'groddleHomeMachines', 'PIXI', 'window']) saved[k] = globalThis[k];
    globalThis.document = fakeDocument();
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.fetch = () => Promise.resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ now: Date.now(), name: 'Me', mayTake: true, machines: [], placed: [], taken: [] }) });
    homesFeature._state = () => ({ scene: { room: 'interior', houseFloor: 0, tower: null, background: { houseX: 0 } }, decor: { wallSegments: 11 }, cult: null });
    handlers = {};
    sent = [];
    const client = { state: 'online', me: { id: OWNER, name: 'Me' }, on(kind, fn) { handlers[kind] = fn; return () => {}; }, send(kind, payload) { sent.push({ kind, ...payload }); return true; }, join() {} };
    engine = {
      mode: 'multiplayer', started: true, PIXI: { Sprite: Display, Graphics: Display },
      entityLayer: new Display(), streetTsid: 'RH_HOME_INT', platforms: [],
      inv: { [STAND]: 1 }, toolState: createToolConditionState(), questState: createQuestState(),
      pc: { energy: 500, level: 20, imaginationUpgrades: [] },
      learnedSkills: ['engineering_1'], player: { x: 500, y: 570 },
      // The ledger slice applies a receipt once (trade-feature ledgerReceipt).
      query: (hook, op) => (hook === 'realtimeClient' ? client : hook === 'ledgerReceipt' ? (applied.has(op) ? false : (applied.add(op), true)) : null),
      param: () => null, transientInstance: () => false, acting: () => false,
      homeContext: () => ({ inHome: true, owned: true }), setData() {}, toast() {}, save() {}, refreshPack() {}, pushActivity() {}, updateHud() {}, playSound() {},
      register: (t) => t, unregister() {}, achievement() {},
    };
    homeMachinesFeature._reset();
  });
  after(() => {
    homesFeature._state = realState;
    homeMachinesFeature._reset();
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  });

  it('Place sends the stand (no tank); the site\'s receipt takes it from the pack once; it stands folded, Assemble first', async () => {
    homeMachinesFeature.onTick(16, Date.now(), engine);
    await wait();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    assert.equal(homeMachinesFeature.runPackVerb(STAND, 'machine_place', engine), true);
    const ask = sent.at(-1);
    assert.deepEqual([ask.kind, ask.verb, ask.class, ask.owner, 'fuel' in ask], ['home_machine', 'place', STAND, OWNER, false]);
    assert.equal(countItem(engine.inv, STAND), 1, 'nothing leaves before the site answers');
    const machine = { id: ID, owner: OWNER, class: STAND, place: 'house', rx: ask.rx, fuel: 0, music: true, job: null, waiting: [], step: 0, loose: false };
    const receipt = { op: ID, gave: { items: [{ c: STAND, n: 1 }], currants: 0 } };
    handlers['msg:home_machine_done']({ req: ask.req, status: 'settled', verb: 'place', op: ID, owner: OWNER, now: Date.now(), machine, receipt });
    assert.equal(countItem(engine.inv, STAND), 0, 'the receipt took it from the pack');
    handlers['msg:home_machine_done']({ req: ask.req, status: 'settled', verb: 'place', op: ID, owner: OWNER, now: Date.now(), machine, receipt });
    assert.equal(countItem(engine.inv, STAND), 0, 'once');
    const s = globalThis.groddleHomeMachines;
    assert.deepEqual(s.state().machines.map((m) => [m.classTsid, m.step]), [[STAND, 0]]);
    assert.deepEqual(s.act(0), ['machine_stand_assemble', 'machine_part_pickup']);
  });
});

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
describe('#781 reopened: the site accepts a stand where a machine may stand (src/HomeMachines.php)', { skip: skipSite }, () => {
  const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["HomePool", "HomeKinds", "HomeMachines"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeMachines as H; $R = H::rules(); ${body}`], { encoding: 'utf8' }));

  it('placeWhy takes machine_stand as a machine (data/home-machines.json stand), and the same canDrop', () => {
    assert.deepEqual(php('echo json_encode([H::placeWhy($R, [], "machine_stand", 300, [-500, 900]), H::placeWhy($R, [["rx" => 400]], "machine_stand", 300, [-500, 900]), H::placeWhy($R, [], "machine_stands", 300), H::label($R, "machine_stand")]);'),
      [null, 'near', 'class', 'Machine Stand']);
  });

  it('placeStart: the stand folded, no tank, taken from the ledger; refused in a machine room and without Engineering; a machine as before', () => {
    assert.deepEqual(php('echo json_encode([H::placeStart($R, "machine_stand", "house", 50, true), H::placeStart($R, "machine_stand", "mr:meadow", null, true), H::placeStart($R, "machine_stand", "street", null, false), H::placeStart($R, "fuelmaker", "house", 80, true), H::placeStart($R, "fuelmaker", "street", null, false)]);'),
      [{ step: 0, fuel: 0, spend: { machine_stand: 1 } }, { why: 'room' }, { why: 'engineering' }, { step: 4, fuel: 80, spend: [] }, { step: 4, fuel: 50, spend: [] }]);
  });

  it('the placed stand is a row like a folded one: view says step 0, and Pick up gives the stand back', () => {
    const row = '["id" => "hm-00000000000000e7", "owner" => 5, "class" => "machine_stand", "place" => "house", "rx" => 300, "fuel" => 0, "music" => true, "job" => null, "contents" => [], "status" => "placed", "step" => 0, "loose" => false]';
    const out = php(`$r = ${row}; $v = H::view($r); $p = H::apartStep($R, $r, "pickup", 5); echo json_encode([$v["step"], $v["class"], $p[0], $p[1]]);`);
    assert.deepEqual(out, [0, STAND, null, { machine_stand: 1 }]);
  });
});
