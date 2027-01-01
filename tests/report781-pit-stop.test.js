/**
 * Report #781: Machine Shop Pit Stop never counted. The player took a built machine apart, then
 * assembled it. The quest counts a take-apart only after an assembly in the 2-minute run, as Glitch
 * did (quests/engineering_assemble_machine.js 65-89), but the remake kept the assembled half where
 * the 0/1 row never showed it, the hint gave no order, and a placed machine offered only Pick up
 * (Glitch let you take it apart where it stood: items/fuelmaker.js 46-105, 296-349).
 *
 * Austin 2026-11-28, all three:
 *  1. a placed machine has Disassemble, and Fully disassemble with Master Exploder, where it stands,
 *     as Glitch did: one Disassemble loosens one part, Pick up takes it to the pack (onUninstallPart
 *     createItemFromSource), and the last part off leaves the Machine Stand standing, which is taken
 *     down and then picked up; only its owner or a key-holder gets them, never a visitor;
 *  2. the row shows the assembled half and the hint names the order; A Purple Journey North's munch
 *     (hidden the same way) shows too;
 *  3. the quest audit also feeds an order-gated row in a player's order and flags one that shows
 *     no progress (tests/quest-audit.test.js runs it).
 * Run: node --test tests/report781-pit-stop.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=3a47804e';
import { createQuestState, getQuestProgress, listQuestTracker } from '../public/js/quests.js?v=df9f9583';
import { acceptOffer, routeQuestEvent, PURPLE_JOURNEY_STREETS } from '../public/js/quest-offers.js?v=5b885ded';
import { ARMED_STEPS } from '../public/js/quest-armed.js?v=08dee976';
import { questStep, questProgress } from '../public/js/ui/quest-sheet.js?v=58711285';
import { PIT_STOP_HINT } from '../public/js/machine-rooms.js?v=6bae251e';
import { HOME_MACHINE_TEXT, apartAct, apartFrame, normalizeMachine, placedMachineVerbs } from '../public/js/home-machines.js?v=4bc19c83';
import { MACHINE_APART_SHEETS } from '../public/js/machine-art.js?v=5369b0fa';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { execFileSync } from 'node:child_process';
import { supplyFeature } from '../public/js/features/supply-feature.js?v=1927a78d';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=ff600dc6';
import { homesFeature } from '../public/js/features/homes-feature.js?v=63b1087e';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { createToolConditionState } from '../public/js/tools.js?v=4c56dd02';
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
    assert.equal(r.armed, 'Machine assembled: now take it apart and fold the stand', 'the row said nothing of the assembled half');
    // The Quests sheet's head and the pinned row show it, the bar at half.
    const step = questStep(getQuestProgress(qs, PIT).requirements);
    assert.equal(step.step, ARMED_STEPS[FLAG]);
    assert.equal(step.percent, 50);
    assert.equal(questProgress(getQuestProgress(qs, PIT).requirements), 0.5);
    const tracked = listQuestTracker(qs, 2).find((q) => q.classTsid === PIT).requirements[0];
    assert.equal(tracked.armed, ARMED_STEPS[FLAG]);
    assert.equal(tracked.percent, 50);
    // Then the take-apart, and (Austin 2026-11-29, as Glitch) the fold of the stand finishes it; the half's words go.
    routeQuestEvent(qs, 'machines_disassembled:fuelmaker', 1, { managedOnly: true });
    assert.equal(row(qs, PIT, FLAG).current, 0, 'the last part off is not the end');
    routeQuestEvent(qs, 'machine_stand_folded', 1, { managedOnly: true });
    assert.equal(row(qs, PIT, FLAG).current, 1);
    assert.equal(row(qs, PIT, FLAG).armed, undefined);
  });

  it('the help line names the order', () => {
    assert.match(PIT_STOP_HINT, /^Fold the stand with Disassemble and set it up again with Assemble\. Build a machine on it, take it apart, then fold the stand with Disassemble to finish/);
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

describe('#781 (1): taken apart where it stands, as Glitch did (fuelmaker.js 46-420, machine_stand.js 114-505)', () => {
  const m = normalizeMachine({ id: ID, class: 'fuelmaker', place: 'house', rx: 400, fuel: 80 });
  const ids = (verbs) => verbs.map((v) => `${v.id}${v.enabled === false ? '!' : ''}`);
  const base = { me: 'you', learned: ['engineering_1', 'fuelmaking_1'], now: 1000, energy: 100, upgrades: ['engineering_disassemble_machine'] };
  const verb = (verbs, id) => verbs.find((v) => v.id === id);

  it('the owner or a key-holder: Disassemble (2 s, 1 s with Speedy Assembler) and, with Master Exploder, Fully disassemble (6.6 s)', () => {
    const verbs = placedMachineVerbs(m, { ...base, mayTake: true });
    assert.equal(verb(verbs, 'machine_disassemble').label, 'Disassemble');
    assert.equal(verb(verbs, 'machine_disassemble').tooltip, 'Uninstall the next part. Takes 15 energy');
    assert.equal(verb(verbs, 'machine_disassemble').durationMs, 2000);
    assert.equal(verb(verbs, 'machine_disassemble_full').label, 'Fully disassemble');
    assert.equal(verb(verbs, 'machine_disassemble_full').durationMs, 6600);
    assert.equal(verb(placedMachineVerbs(m, { ...base, mayTake: true, upgrades: ['engineering_reduce_time'] }), 'machine_disassemble').durationMs, 1000);
    assert.equal(verb(placedMachineVerbs(m, { ...base, mayTake: true, upgrades: [] }), 'machine_disassemble_full'), undefined, 'no card, no Fully disassemble (fuelmaker.js:55)');
  });

  it('a visitor gets none of it, whole, part way apart or a stand (fuelmaker.js:322)', () => {
    assert.ok(!ids(placedMachineVerbs(m, { ...base, mayTake: false })).some((v) => /disassemble|pickup/.test(v)));
    assert.deepEqual(placedMachineVerbs({ ...m, step: 3 }, { ...base, mayTake: false }), []);
    assert.deepEqual(placedMachineVerbs({ ...m, loose: true }, { ...base, mayTake: false }), []);
    assert.deepEqual(placedMachineVerbs({ ...m, classTsid: 'machine_stand', step: 1 }, { ...base, mayTake: false }), []);
  });

  it('none in a machine room (isInCraftingAltar 64, 310), none while your own output waits (61-63)', () => {
    const room = normalizeMachine({ id: ID, class: 'fuelmaker', place: 'mr:meadow', rx: 0, fuel: 80 });
    assert.ok(!ids(placedMachineVerbs(room, { ...base, mayTake: true })).some((v) => v.startsWith('machine_disassemble')));
    assert.ok(!ids(placedMachineVerbs({ ...m, waiting: ['you'] }, { ...base, mayTake: true })).some((v) => v.startsWith('machine_disassemble')));
  });

  it('refused without Engineering, while it runs, without more than 15 energy (5 for a pick up)', () => {
    const d = (ctx, row = m) => verb(placedMachineVerbs(row, { ...base, mayTake: true, ...ctx }), 'machine_disassemble');
    assert.equal(d({ learned: [] }).reason, HOME_MACHINE_TEXT.engineering);
    assert.equal(d({}, { ...m, job: { user: 'someone', qty: 1, startedAt: 0, readyAt: 5000 } }).reason, HOME_MACHINE_TEXT.someoneElse);
    assert.equal(d({ energy: 15 }).reason, "You don't have enough energy to do that!");
    assert.equal(d({ energy: 16 }).enabled, true);
    const pick = verb(placedMachineVerbs({ ...m, loose: true }, { ...base, mayTake: true, energy: 5 }), 'machine_part_pickup');
    assert.equal(pick.reason, "You don't have enough energy to do that!");
  });

  it('part way apart it has only those verbs: a loose part Pick up (and Install, lane partsback); no Use, Refuel or whole Pick up', () => {
    assert.deepEqual(ids(placedMachineVerbs({ ...m, loose: true }, { ...base, mayTake: true })), ['machine_part_pickup', 'machine_install']);
    assert.deepEqual(ids(placedMachineVerbs({ ...m, step: 3 }, { ...base, mayTake: true })), ['machine_disassemble', 'machine_place_part!'], 'no Fully disassemble once not assembled (fuelmaker.js:55); Place wants the next part');
    assert.equal(verb(placedMachineVerbs({ ...m, loose: true }, { ...base, mayTake: true }), 'machine_part_pickup').tooltip, 'Pick up the last part. Takes 5 energy');
  });

  it('one part at a time, the stand left standing, then taken down and picked up; each state drawn from its own still', () => {
    const states = MACHINE_APART_SHEETS.fuelmaker.states;
    let row = { ...m, contents: {} };
    const seen = [];
    const got = [];
    let done = '';
    const step = (v) => {
      const r = apartAct(row, v);
      assert.equal(r.ok, true, `${v} on ${row.classTsid}@${row.step}${row.loose ? 'L' : ''}`);
      got.push(...Object.keys(r.items));
      if (r.done) done = r.done;
      row = r.row;
      if (row) seen.push(row.classTsid === 'machine_stand' ? MACHINE_APART_SHEETS.machine_stand.states[apartFrame(row)] : states[apartFrame(row)]);
      return r;
    };
    assert.equal(step('disassemble').energy, 15);
    assert.equal(step('pickup').energy, 5);
    step('disassemble');
    step('pickup');
    step('disassemble');
    assert.equal(done, '', 'counted only when the last part comes off');
    step('pickup');
    assert.equal(done, 'fuelmaker');
    assert.deepEqual(got, ['blockmaker_engine', 'fuelmaker_core', 'fuelmaker_case'], 'the engine end first (getPreviousPartClass)');
    assert.deepEqual({ cls: row.classTsid, step: row.step, fuel: row.fuel }, { cls: 'machine_stand', step: 1, fuel: 0 }, 'the stand stands, assembled; the tank went with the machine');
    assert.equal(apartAct(row, 'pickup').ok, false, '"It is assembled." (machine_stand.js canPickup 837-839)');
    assert.equal(step('disassemble').sound, 'STAND1');
    step('pickup');
    assert.equal(row, null);
    assert.deepEqual(got.at(-1), 'machine_stand');
    assert.deepEqual(seen, ['engine1Hold', 'core2Hold', 'core1Hold', 'case2Hold', 'case1Hold', 'stand2Hold', 'start']);
  });

  it('Fully disassemble: every part at once, the stand left standing', () => {
    const r = apartAct({ ...m, contents: {} }, 'disassemble_full');
    assert.deepEqual(r.items, { fuelmaker_case: 1, fuelmaker_core: 1, blockmaker_engine: 1 });
    assert.equal(r.done, 'fuelmaker');
    assert.equal(r.energy, 15);
    assert.deepEqual([r.row.classTsid, r.row.step], ['machine_stand', 1]);
    assert.equal(apartAct({ ...m, step: 3 }, 'disassemble_full').ok, false, 'an assembled machine only');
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
  const here = () => s.state().machines[0];

  it('a placed Fuelmaker comes apart part by part; the stand stands where it was, then is taken down and picked up', () => {
    addItem(engine.inv, 'fuelmaker', 1);
    assert.equal(s.placeAt('fuelmaker', 500), true);
    const verbs = s.act(0);
    assert.ok(verbs.includes('machine_pickup') && verbs.includes('machine_disassemble') && verbs.includes('machine_disassemble_full'), verbs.join(','));
    const order = [];
    for (let i = 0; i < 3; i++) {
      assert.equal(s.act(0, 'machine_disassemble'), true);
      assert.equal(here().classTsid, 'fuelmaker');
      assert.deepEqual(s.act(0), ['machine_part_pickup', 'machine_install'], 'a loose part: its Pick up, or Install it again');
      assert.equal(s.act(0, 'machine_part_pickup'), true);
      order.push(Object.keys(engine.inv).filter((c) => /_case|_core|_engine/.test(c)).length);
    }
    for (const part of ['fuelmaker_case', 'fuelmaker_core', 'blockmaker_engine']) assert.equal(countItem(engine.inv, part), 1, part);
    assert.deepEqual(order, [1, 2, 3], 'one part each Pick up');
    assert.deepEqual(events, ['machines_disassembled:fuelmaker'], 'counted once, as the last part came off');
    assert.equal(here().classTsid, 'machine_stand', 'the Machine Stand stands where the machine was');
    assert.equal(here().rx, 500);
    assert.equal(countItem(engine.inv, 'machine_stand'), 0);
    assert.equal(engine.pc.energy, 500 - 3 * 15 - 3 * 5, '15 to loosen each part, 5 to pick it up');
    assert.deepEqual(s.act(0), ['machine_disassemble', 'machine_add_component'], 'standing, it is taken down ("It is assembled.") or built on (lane partsback)');
    assert.equal(s.act(0, 'machine_disassemble'), true);
    assert.deepEqual(s.act(0), ['machine_stand_assemble', 'machine_part_pickup'], 'folded: Assemble first, Glitch\'s default (#781 reopened)');
    assert.equal(s.act(0, 'machine_part_pickup'), true);
    assert.equal(countItem(engine.inv, 'machine_stand'), 1);
    assert.equal(s.state().machines.length, 0);
  });

  it('assembled again from the pack, then Fully disassemble on the placed machine, then the stand folded: the quest counts at the fold', () => {
    supplyFeature.runPackVerb('machine_stand', 'assemble:fuelmaker', engine);
    settle();
    assert.equal(row(engine.questState, PIT, FLAG).armed, ARMED_STEPS[FLAG]);
    assert.equal(s.placeAt('fuelmaker', 500), true);
    assert.equal(s.act(0, 'machine_disassemble_full'), true);
    assert.equal(countItem(engine.inv, 'blockmaker_engine'), 1);
    assert.equal(here().classTsid, 'machine_stand', 'the stand stays standing');
    assert.equal(countItem(engine.inv, 'machine_stand'), 0);
    // Austin 2026-11-29: as Glitch, the fold of the stand ends it (machine_stand.js 496-501, 804-809).
    assert.equal(row(engine.questState, PIT, FLAG).current, 0, 'not yet: the stand still stands');
    assert.equal(s.act(0, 'machine_disassemble'), true);
    assert.equal(row(engine.questState, PIT, FLAG).current, 1, 'assembled, taken apart, the stand folded: done');
  });

  it('the save keeps the folded stand', () => {
    const out = homeMachinesFeature.save();
    assert.deepEqual(out.machines.map((r) => [r.classTsid, r.step]), [['machine_stand', 0]]);
  });
});

describe('#781 online: a visitor\'s and a key-holder\'s view of someone\'s placed machine', () => {
  const saved = {};
  const OWNER = 9;
  let engine;
  let handlers;
  let sent;
  let mayTake = false;
  let row = { id: ID, class: 'fuelmaker', place: 'house', rx: 400, fuel: 80 };
  const events = [];
  const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));

  before(() => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'groddleHomeMachines', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const body = path.startsWith(`homes/${OWNER}/machines`)
        ? { now: Date.now(), name: 'Owner', mayTake, machines: [row] }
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
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null, transientInstance: () => false, acting: () => false,
      homeContext: () => ({ inHome: false }), setData() {}, toast() {}, save() {}, refreshPack() {}, pushActivity() {}, updateHud() {}, playSound() {},
      register: (t) => t, unregister() {}, achievement(c) { events.push(c); },
    };
    homeMachinesFeature._reset();
  });

  after(() => {
    homeMachinesFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  const enter = async () => {
    homeMachinesFeature.onStreetClear(engine);
    homeMachinesFeature._reset();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    await wait();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    return globalThis.groddleHomeMachines;
  };

  it('placed machines are seen by visitors; a visitor uses it, never takes it apart, nor touches a stand', async () => {
    let s = await enter();
    assert.equal(s.state().where?.kind, 'visit');
    assert.equal(s.state().machines.length, 1, 'the owner\'s machine is drawn for the visitor');
    const verbs = s.act(0);
    assert.ok(verbs.some((v) => v.startsWith('use')), verbs.join(','));
    assert.ok(!verbs.some((v) => /machine_pickup|machine_disassemble|machine_part_pickup/.test(v)), `a visitor got ${verbs.join(',')}`);
    row = { id: ID, class: 'machine_stand', place: 'house', rx: 400, fuel: 0, step: 1 };
    s = await enter();
    assert.equal(s.state().machines[0].classTsid, 'machine_stand', 'the standing stand is seen');
    assert.deepEqual(s.act(0), []);
  });

  it('a key-holder: the site loosens a part, then its Pick up brings it by the ledger; the last part leaves the stand and counts', async () => {
    mayTake = true;
    row = { id: ID, class: 'fuelmaker', place: 'house', rx: 400, fuel: 80 };
    let s = await enter();
    assert.equal(s.act(0, 'machine_disassemble'), true);
    let ask = sent.at(-1);
    assert.deepEqual([ask.kind, ask.verb, ask.id], ['home_machine', 'disassemble', ID]);
    handlers['msg:home_machine_done']({ req: ask.req, status: 'settled', verb: 'disassemble', owner: OWNER, now: Date.now(), machine: { ...row, loose: true } });
    assert.equal(s.state().machines[0].classTsid, 'fuelmaker');
    assert.equal(engine.pc.energy, 485);
    assert.deepEqual(s.act(0), ['machine_part_pickup', 'machine_install']);
    // Down to the case, loose: its Pick up. The site names who began taking it apart (onDisassemble's disassembler).
    row = { id: ID, class: 'fuelmaker', place: 'house', rx: 400, fuel: 80, step: 2, loose: true, disassembler: 5 };
    s = await enter();
    assert.equal(s.act(0, 'machine_part_pickup'), true);
    ask = sent.at(-1);
    assert.equal(ask.verb, 'pickup');
    handlers['msg:home_machine_done']({ req: ask.req, status: 'settled', verb: 'pickup', owner: OWNER, now: Date.now(),
      machine: { id: ID, class: 'machine_stand', place: 'house', rx: 400, fuel: 0, step: 1 },
      receipt: { op: 'hm-00000000000000e2', got: { items: [{ c: 'fuelmaker_case', n: 1 }], currants: 0 } } });
    assert.equal(countItem(engine.inv, 'fuelmaker_case'), 1, 'the part, by the site\'s receipt');
    assert.equal(s.state().machines[0].classTsid, 'machine_stand', 'the stand stands for everyone');
    assert.deepEqual(events, ['machines_disassembled:fuelmaker']);
    assert.equal(engine.pc.energy, 480);
  });
});

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
describe('#781: the site takes it apart the same way (src/HomeMachines.php)', { skip: skipSite }, () => {
  const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["HomePool", "HomeKinds", "HomeMachines"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeMachines as H; $R = H::rules(); ${body}`], { encoding: 'utf8' }));
  const r0 = `["id"=>"${ID}","owner"=>7,"class"=>"fuelmaker","rx"=>0,"fuel"=>50,"music"=>true,"job"=>null,"contents"=>[],"status"=>"placed","taken_op"=>null,"taker"=>null,"step"=>4,"loose"=>false]`;

  it('apartStep walks the same states as the game\'s apartAct', () => {
    const out = php(`$r = ${r0}; $got = []; $seen = []; foreach (["disassemble","pickup","disassemble","pickup","disassemble","pickup","disassemble","pickup"] as $v) { $s = H::apartStep($R, $r, $v); if ($s === null) { $seen[] = "refused:$v"; break; } [$r, $items] = $s; $got = array_merge($got, array_keys($items)); $seen[] = $r === null ? "gone" : $r["class"] . "@" . $r["step"] . ($r["loose"] ? "L" : ""); } echo json_encode([$got, $seen]);`);
    assert.deepEqual(out[0], ['blockmaker_engine', 'fuelmaker_core', 'fuelmaker_case', 'machine_stand']);
    assert.deepEqual(out[1], ['fuelmaker@4L', 'fuelmaker@3', 'fuelmaker@3L', 'fuelmaker@2', 'fuelmaker@2L', 'machine_stand@1', 'machine_stand@0', 'gone']);
    const full = php(`$s = H::apartStep($R, ${r0}, "disassemble_full"); echo json_encode([$s[0]["class"], $s[0]["step"], $s[1]]);`);
    assert.deepEqual(full, ['machine_stand', 1, { fuelmaker_case: 1, fuelmaker_core: 1, blockmaker_engine: 1 }]);
    assert.equal(php(`$r = ${r0}; $r["class"] = "machine_stand"; $r["step"] = 1; echo json_encode(H::apartStep($R, $r, "pickup"));`), null, 'a standing stand is not picked up');
  });

  it('a row part way apart is not whole: no use, refuel, collect or whole pick up; the view says how far', () => {
    assert.equal(php(`echo json_encode(H::assembled(${r0}));`), true);
    assert.equal(php(`$r = ${r0}; $r["loose"] = true; echo json_encode(H::assembled($r));`), false);
    const v = php(`$r = ${r0}; $r["step"] = 3; echo json_encode(H::view($r));`);
    assert.deepEqual([v.step, v.loose], [3, false]);
  });
});
