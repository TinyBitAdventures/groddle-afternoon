/**
 * Report #781: Machine Shop Pit Stop never counted. The player took a built machine apart, then
 * assembled it. The quest counts a take-apart only after an assembly in the 2-minute run, as Glitch
 * did (quests/engineering_assemble_machine.js 65-89), but the remake kept the assembled half where
 * the 0/1 row never showed it, the hint gave no order, and a placed machine offered only Pick up
 * (Glitch let you take it apart where it stood: items/fuelmaker.js 46-105, 296-349).
 *
 * Austin 2026-11-28, all three:
 *  1. a placed machine has Disassemble, and Fully disassemble with Master Exploder, where it stands,
 *     with the source's names and conditions; the parts land in the pack (onUninstallPart
 *     createItemFromSource); only its owner or a key-holder gets them, never a visitor;
 *  2. the row shows the assembled half and the hint names the order; A Purple Journey North's munch
 *     (hidden the same way) shows too;
 *  3. the quest audit also feeds an order-gated row in a player's order and flags one that shows
 *     no progress (tests/quest-audit.test.js runs it).
 * Run: node --test tests/report781-pit-stop.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=b0f96eae';
import { createQuestState, getQuestProgress, listQuestTracker } from '../public/js/quests.js?v=ffdab7d9';
import { acceptOffer, routeQuestEvent, PURPLE_JOURNEY_STREETS } from '../public/js/quest-offers.js?v=f4906188';
import { ARMED_STEPS } from '../public/js/quest-armed.js?v=5b9f0aa4';
import { questStep, questProgress } from '../public/js/ui/quest-sheet.js?v=26a25738';
import { PIT_STOP_HINT } from '../public/js/machine-rooms.js?v=df4ab767';
import { HOME_MACHINE_TEXT, normalizeMachine, placedMachineVerbs } from '../public/js/home-machines.js?v=8c460f21';
import { supplyFeature } from '../public/js/features/supply-feature.js?v=bfccf969';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=a449d2bd';
import { homesFeature } from '../public/js/features/homes-feature.js?v=790ef596';
import { addItem, countItem } from '../public/js/inventory.js?v=3be7988a';
import { createToolConditionState } from '../public/js/tools.js?v=4156bba8';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const PIT = 'engineering_assemble_machine';
const FLAG = 'machine_shop_pit_stop_complete';
const PURPLE = 'purple_journey_north';
const ID = 'hm-00000000000000f1';

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(join(import.meta.dirname, '..', 'public', 'assets', 'content'));
});

const row = (qs, quest, name) => getQuestProgress(qs, quest).requirements.find((r) => r.name === name);

describe('#781 (2): the row shows the assembled half; the hint names the order', () => {
  it('a take-apart first, then an assembly: still Glitch\'s 0/1, but the row says the machine is assembled', () => {
    const qs = createQuestState();
    assert.equal(acceptOffer(qs, PIT, { inv: {}, now: 1 }).ok, true);
    routeQuestEvent(qs, 'machines_disassembled:fuelmaker', 1, { managedOnly: true });
    assert.equal(row(qs, PIT, FLAG).armed, undefined, 'a take-apart alone arms nothing (onDisassembled: no machine_data)');
    routeQuestEvent(qs, 'machines_assembled:fuelmaker', 1, { managedOnly: true });
    const r = row(qs, PIT, FLAG);
    assert.equal(r.current, 0, 'the order Glitch counted');
    assert.equal(r.armed, 'Machine assembled: now take it apart', 'the row said nothing of the assembled half');
    // The Quests sheet's head and the pinned row show it, the bar at half.
    const step = questStep(getQuestProgress(qs, PIT).requirements);
    assert.equal(step.step, ARMED_STEPS[FLAG]);
    assert.equal(step.percent, 50);
    assert.equal(questProgress(getQuestProgress(qs, PIT).requirements), 0.5);
    const tracked = listQuestTracker(qs, 2).find((q) => q.classTsid === PIT).requirements[0];
    assert.equal(tracked.armed, ARMED_STEPS[FLAG]);
    assert.equal(tracked.percent, 50);
    // Then the take-apart finishes it, and the half's words go.
    routeQuestEvent(qs, 'machines_disassembled:fuelmaker', 1, { managedOnly: true });
    assert.equal(row(qs, PIT, FLAG).current, 1);
    assert.equal(row(qs, PIT, FLAG).armed, undefined);
  });

  it('the help line names the order', () => {
    assert.match(PIT_STOP_HINT, /^Assemble a machine first, then take it apart/);
    assert.match(PIT_STOP_HINT, /taken apart where it stands/);
    assert.doesNotMatch(PIT_STOP_HINT, /—|–/);
  });

  it('A Purple Journey North: a munch in Aranna shows until the purple wears off (catalog_buffs.js 1942)', () => {
    const qs = createQuestState();
    assert.equal(acceptOffer(qs, PURPLE, { inv: {}, now: 1 }).ok, true);
    routeQuestEvent(qs, 'purple_flower:use', 1, { managedOnly: true, streetTsid: 'GLI2V0UN7RD1T2J' });
    assert.equal(row(qs, PURPLE, 'purple_journey_munch').armed, undefined, 'a munch outside Aranna is no first half');
    routeQuestEvent(qs, 'purple_flower:use', 1, { managedOnly: true, streetTsid: PURPLE_JOURNEY_STREETS[0] });
    assert.equal(row(qs, PURPLE, 'purple_journey_munch').armed, 'Munched in Aranna: it counts when the purple wears off');
    routeQuestEvent(qs, 'buff_expired:purple_flower', 1, { managedOnly: true });
    assert.equal(row(qs, PURPLE, 'purple_journey_munch').current, 1);
  });
});

describe('#781 (1): Disassemble on a placed machine (fuelmaker.js 46-105, 296-349)', () => {
  const m = normalizeMachine({ id: ID, class: 'fuelmaker', place: 'house', rx: 400, fuel: 80 });
  const apart = { one: { ok: true, energy: 45 }, full: { ok: true, energy: 15 } };
  const ids = (verbs) => verbs.map((v) => `${v.id}${v.enabled === false ? '!' : ''}`);
  const base = { me: 'you', learned: ['engineering_1', 'fuelmaking_1'], now: 1000 };

  it('the owner or a key-holder gets Disassemble, and Fully disassemble with Master Exploder, by the source\'s names', () => {
    const verbs = placedMachineVerbs(m, { ...base, mayTake: true, apart });
    assert.ok(ids(verbs).includes('machine_disassemble'));
    assert.ok(ids(verbs).includes('machine_disassemble_full'));
    assert.equal(verbs.find((v) => v.id === 'machine_disassemble').label, 'Disassemble');
    assert.equal(verbs.find((v) => v.id === 'machine_disassemble_full').label, 'Fully disassemble');
    assert.ok(!ids(placedMachineVerbs(m, { ...base, mayTake: true, apart: { one: apart.one, full: null } })).some((v) => v.startsWith('machine_disassemble_full')), 'no card, no Fully disassemble (fuelmaker.js:55)');
  });

  it('a visitor gets neither (only the owner or a key-holder, fuelmaker.js:322)', () => {
    const verbs = ids(placedMachineVerbs(m, { ...base, mayTake: false, apart }));
    assert.ok(!verbs.some((v) => v.startsWith('machine_disassemble')), verbs.join(','));
  });

  it('none in a machine room (isInCraftingAltar 64, 310), none while your own output waits (61-63)', () => {
    const room = normalizeMachine({ id: ID, class: 'fuelmaker', place: 'mr:meadow', rx: 0, fuel: 80 });
    assert.ok(!ids(placedMachineVerbs(room, { ...base, mayTake: true, apart })).some((v) => v.startsWith('machine_disassemble')));
    const waiting = { ...m, waiting: ['you'] };
    assert.ok(!ids(placedMachineVerbs(waiting, { ...base, mayTake: true, apart })).some((v) => v.startsWith('machine_disassemble')));
  });

  it('refused without Engineering, while it runs, without the energy', () => {
    const find = (verbs) => verbs.find((v) => v.id === 'machine_disassemble');
    assert.equal(find(placedMachineVerbs(m, { ...base, learned: [], mayTake: true, apart })).reason, HOME_MACHINE_TEXT.engineering);
    const running = { ...m, job: { user: 'someone', qty: 1, startedAt: 0, readyAt: 5000 } };
    assert.equal(find(placedMachineVerbs(running, { ...base, mayTake: true, apart })).reason, HOME_MACHINE_TEXT.someoneElse);
    const tired = { one: { ok: false, msg: "You don't have enough energy to do that!" }, full: null };
    assert.equal(find(placedMachineVerbs(m, { ...base, mayTake: true, apart: tired })).reason, "You don't have enough energy to do that!");
  });
});

describe('#781: through the real features, solo, in the house', () => {
  const saved = {};
  const realState = homesFeature._state;
  let engine;
  let s;
  const events = [];

  before(() => {
    for (const k of ['document', 'groddleHomeMachines', 'PIXI', 'window']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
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
      pc: { energy: 500, level: 20, imaginationUpgrades: ['engineering_disassemble_machine'] },
      learnedSkills: ['engineering_1', 'fuelmaking_1'],
      player: { x: 0, y: 570 },
      // engine.query: features.query, here the supply feature's hooks.
      query: (hook, ...args) => (typeof supplyFeature[hook] === 'function' ? supplyFeature[hook](...args) : null),
      param: () => null, transientInstance: () => false, acting: () => false,
      homeContext: () => ({ inHome: true, owned: true }), setData() {}, toast() {}, save() {}, refreshPack() {}, pushActivity() {}, updateHud() {}, playSound() {},
      register: (t) => t, unregister() {},
      achievement(counter, amount = 1) {
        events.push(counter);
        routeQuestEvent(qs, counter, amount, { managedOnly: true, inv: engine.inv });
      },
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
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  const settle = () => supplyFeature.onTick(16, Infinity, engine);

  it('a placed Fuelmaker: Disassemble where it stands puts the parts (and the stand) in the pack, and the take-apart counts', () => {
    addItem(engine.inv, 'fuelmaker', 1);
    assert.equal(s.placeAt('fuelmaker', 500), true);
    assert.equal(countItem(engine.inv, 'fuelmaker'), 0);
    const verbs = s.act(0);
    assert.ok(verbs.includes('machine_pickup'), verbs.join(','));
    assert.ok(verbs.includes('machine_disassemble'), `a placed machine offered ${verbs.join(',')}`);
    assert.ok(verbs.includes('machine_disassemble_full'), verbs.join(','));
    assert.equal(s.act(0, 'machine_disassemble'), true);
    assert.equal(s.state().machines.length, 0, 'off the floor');
    assert.equal(supplyFeature._state().work?.kind, 'disassemble', 'taking it apart');
    settle();
    for (const part of ['machine_stand', 'fuelmaker_case', 'fuelmaker_core', 'blockmaker_engine']) assert.equal(countItem(engine.inv, part), 1, part);
    assert.equal(countItem(engine.inv, 'fuelmaker'), 0);
    assert.deepEqual(events, ['machines_disassembled:fuelmaker']);
    assert.equal(engine.pc.energy, 500 - 45, '15 energy for each part (fuelmaker.js:332)');
  });

  it('then the player assembles it: the row shows the assembled half; Fully disassemble on the placed machine finishes it', () => {
    supplyFeature.runPackVerb('machine_stand', 'assemble:fuelmaker', engine);
    settle();
    assert.equal(row(engine.questState, PIT, FLAG).armed, ARMED_STEPS[FLAG]);
    assert.equal(s.placeAt('fuelmaker', 500), true);
    assert.equal(s.act(0, 'machine_disassemble_full'), true);
    settle();
    assert.equal(row(engine.questState, PIT, FLAG).current, 1, 'assembled, then taken apart where it stood: done');
    assert.equal(countItem(engine.inv, 'blockmaker_engine'), 1);
  });
});

describe('#781 online: a visitor\'s and a key-holder\'s view of someone\'s placed machine', () => {
  const saved = {};
  const OWNER = 9;
  let engine;
  let handlers;
  let sent;
  let mayTake = false;
  const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));

  before(() => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'groddleHomeMachines', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const body = path.startsWith(`homes/${OWNER}/machines`)
        ? { now: Date.now(), name: 'Owner', mayTake, machines: [{ id: ID, class: 'fuelmaker', place: 'house', rx: 400, fuel: 80 }] }
        : { placed: [], taken: [] };
      return Promise.resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => body });
    };
    handlers = {};
    sent = [];
    const client = { state: 'online', me: { id: 5, name: 'Bo' }, on(kind, fn) { handlers[kind] = fn; return () => {}; }, send(kind, payload) { sent.push({ kind, ...payload }); return true; } };
    engine = {
      mode: 'multiplayer', started: true, PIXI: { Sprite: Display, Graphics: Display },
      entityLayer: new Display(), streetTsid: `MPH_${OWNER}_IN`, platforms: [],
      inv: {}, toolState: createToolConditionState(), questState: createQuestState(),
      pc: { energy: 500, level: 20, imaginationUpgrades: [] },
      learnedSkills: ['engineering_1', 'fuelmaking_1'],
      query: (hook, ...args) => (hook === 'realtimeClient' ? client : typeof supplyFeature[hook] === 'function' ? supplyFeature[hook](...args) : null),
      param: () => null, transientInstance: () => false, acting: () => false,
      homeContext: () => ({ inHome: false }), setData() {}, toast() {}, save() {}, refreshPack() {}, pushActivity() {}, updateHud() {}, playSound() {},
      register: (t) => t, unregister() {}, achievement() {},
    };
    supplyFeature._reset();
    supplyFeature.init(engine);
    homeMachinesFeature._reset();
  });

  after(() => {
    homeMachinesFeature._reset();
    supplyFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('placed machines are seen by visitors; a visitor gets Use and Refuel, never Pick up or Disassemble', async () => {
    homeMachinesFeature.onTick(16, Date.now(), engine);
    await wait();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    const s = globalThis.groddleHomeMachines;
    assert.equal(s.state().where?.kind, 'visit');
    assert.equal(s.state().machines.length, 1, 'the owner\'s machine is drawn for the visitor');
    const verbs = s.act(0);
    assert.ok(verbs.some((v) => v.startsWith('use')), verbs.join(','));
    assert.ok(!verbs.some((v) => /machine_pickup|machine_disassemble/.test(v)), `a visitor got ${verbs.join(',')}`);
  });

  it('a key-holder takes it apart: the site\'s take, then the parts in their own pack', async () => {
    mayTake = true;
    homeMachinesFeature.onStreetClear(engine);
    homeMachinesFeature._reset();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    await wait();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    const s = globalThis.groddleHomeMachines;
    assert.ok(s.act(0).includes('machine_disassemble'));
    assert.equal(s.act(0, 'machine_disassemble'), true);
    const ask = sent.find((m) => m.kind === 'home_machine' && m.verb === 'take');
    assert.ok(ask, 'the take goes to the realtime server');
    assert.equal(ask.id, ID);
    assert.equal(ask.apart, undefined, 'the server is asked for a take as Pick up asks');
    handlers['msg:home_machine_done']({ req: ask.req, status: 'settled', verb: 'take', owner: OWNER, now: Date.now(), gone: ID, taken: { op: 'hm-00000000000000e1', class: 'fuelmaker', fuel: 80 } });
    await wait();
    assert.equal(supplyFeature._state().work?.kind, 'disassemble', 'taken apart once it came back');
    supplyFeature.onTick(16, Infinity, engine);
    for (const part of ['machine_stand', 'fuelmaker_case', 'fuelmaker_core', 'blockmaker_engine']) assert.equal(countItem(engine.inv, part), 1, part);
    assert.equal(countItem(engine.inv, 'fuelmaker'), 0);
  });
});
